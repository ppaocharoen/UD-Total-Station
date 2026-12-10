"""แผงมองทะลุได้บนรูปด้าน (ก้อน 4b-2 · ต้นฉบับ ท12 · Earth 10 ธ.ค. 2569)

แผงแบ่งเป็น 2 ส่วน: เนื้อทึบ (บัง) + ช่องว่าง (มองทะลุ — ของข้างหลังเขียนเป็นเส้นบางสี 8 ใน hidden.visible)
- บล็อกช่องลม (ผนังชนิด block ที่ป้ายวัสดุเป็น "ช่องลม" / ช่องเปิด look.style vent_block)
  ช่อง cell 0.20 เรียงจากต้นแนวผนัง เศษที่เหลือเป็นขอบทึบ · ช่องในร่น 0.03 = ช่องว่าง · ต้นฉบับ A$Cbe45ca76: ขอบนอก+ขอบใน สี 15 · กากบาท HIDDEN3 สี 8
- ระแนง (ป้ายวัสดุ "ระแนง… b×b… @p")  คานบน/ล่างสูง b ยาวเต็มแผง + ซี่ตั้งกว้าง b ทุก p เริ่มที่ b · ซี่: กรอบ สี 15 + ANSI31 0.1 สี 252
- แผงเหล็กกล่องเฉียง (งานผิวผนัง "แผงเหล็กกล่อง W×D… @p … เฉียง 45°")  กล่องหมุน 45° เห็น 2 หน้า กว้าง D·sin45 (ซ้าย) + W·cos45 (ขวา)
  ทุก p จัดกลางแผง · ต้นฉบับ: กรอบ 2 หน้า สี 15
"""
import math, re
from shapely.geometry import box as sbox
from shapely.ops import unary_union

VENT_IN = 0.03


def _legend(m, mark):
    return (((m.get('drawing') or {}).get('legend') or {}).get('wall') or {}).get(str(mark)) or ''


def wall_kind(m, w):
    """ผนัง → (ชนิดแผง, ค่า) หรือ None"""
    leg = _legend(m, w.get('mark'))
    if w.get('kind') == 'block' and 'ช่องลม' in leg: return ('vent', dict(cell=0.2))
    if 'ระแนง' in leg:
        g = re.search(r'(\d+)\s*[xX×]\s*(\d+)\s*[xX×][\d.]+\s*มม\.?\s*@\s*([\d.]+)', leg)
        b, p = (float(g.group(1)) / 1000, float(g.group(3))) if g else (0.025, 0.05)
        return ('slat', dict(b=b, p=p))
    for f in m.get('finishes', []):
        if f.get('wall') == w['id'] and 'แผงเหล็กกล่อง' in (f.get('spec') or '') and 'เฉียง' in f['spec']:
            g = re.search(r'(\d+)\s*[xX×]\s*(\d+)\s*[xX×][\d.]+\s*มม\.?\s*@\s*([\d.]+)', f['spec'])
            W, D, p = (float(g.group(1)) / 1000, float(g.group(2)) / 1000, float(g.group(3))) if g else (0.075, 0.038, 0.10)
            a = re.search(r'เฉียง\s*(\d+)', f['spec']); ang = math.radians(float(a.group(1)) if a else 45)
            return ('louver', dict(a=D * math.sin(ang), b=W * math.cos(ang), p=p))
    return None


def opening_kind(ty):
    look = (ty or {}).get('look') or {}
    if look.get('style') == 'vent_block': return ('vent', dict(cell=look.get('cell', 0.2)))
    return None


def split(kind, prm, u0, z0, u1, z1, from_left=True):
    """แผง (u0..u1 × z0..z1) → (เนื้อทึบ, ช่องว่าง, รายการชิ้นสำหรับเขียน [(ชนิด, กล่อง)])"""
    L, H = u1 - u0, z1 - z0
    S = lambda s: u0 + s if from_left else u1 - s          # ระยะจากต้นแนว → u
    rect = lambda sa, sb, za, zb: sbox(min(S(sa), S(sb)), za, max(S(sa), S(sb)), zb)
    full = sbox(u0, z0, u1, z1); holes = []; parts = []
    if kind == 'vent':
        c = prm['cell']; nx, ny = int(L / c + 1e-6), int(H / c + 1e-6)
        zz0 = z0 + (H - ny * c) / 2                         # เศษแนวตั้งแบ่งบน/ล่าง · เศษแนวนอนอยู่ปลายแนว (ต้นฉบับ: ขอบ 0.10 ด้านปลาย)
        for i in range(nx):
            for j in range(ny):
                cb = rect(i * c, (i + 1) * c, zz0 + j * c, zz0 + (j + 1) * c)
                x0, y0, x1, y1 = cb.bounds
                ib = (x0 + VENT_IN, y0 + VENT_IN, x1 - VENT_IN, y1 - VENT_IN)
                holes.append(sbox(*ib)); parts.append(('vent_cell', (x0, y0, x1, y1), ib))
    elif kind == 'slat':
        b, p = prm['b'], prm['p']
        parts += [('rail', (u0, z1 - b, u1, z1)), ('rail', (u0, z0, u1, z0 + b))]
        s = b
        while s + b <= L + 1e-6:
            parts.append(('slat', rect(s, s + b, z0 + b, z1 - b).bounds)); s += p
        solid = unary_union([sbox(*q[1]) for q in parts])
        return solid, full.difference(solid), parts
    elif kind == 'louver':
        a, b, p = prm['a'], prm['b'], prm['p']; w = a + b
        n = int((L - w) / p + 1e-6) + 1; off = (L - (n - 1) * p - w) / 2
        for i in range(n):
            s = off + i * p
            ra, rb = rect(s, s + a, z0, z1), rect(s + a, s + w, z0, z1)
            parts += [('box_face', ra.bounds), ('box_face', rb.bounds)]
        solid = unary_union([sbox(*q[1]) for q in parts])
        return solid, full.difference(solid), parts
    hole = unary_union(holes) if holes else sbox(0, 0, 0, 0)
    return full.difference(hole), hole, parts

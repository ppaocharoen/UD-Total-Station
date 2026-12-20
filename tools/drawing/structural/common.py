"""ส่วนร่วมแบบโครงสร้าง: เลเยอร์ S- · เปลี่ยนชั้น A- → S- · กองเสาที่ตำแหน่งเดียวกัน (ตอม่อ + เสา) · ชื่อแบบเสา · วางกรอบ"""
import re
from common.core import INNER, FRAME_W, FRAME_H

# เลเยอร์ S- (สีตามต้นฉบับ ท12 S.2.01 · พิมพ์ UDM A2R: 1 = 0.13 · 3 = 0.35 · 5 = 0.50 · 7 = 0.25 · 8 = 0.15 เทา · 9 = 0.13 เทา)
S_LAYERS = {
    'S-FNDN': (7, 'Continuous'),        # ขอบฐานราก (A_Wall_line 7)
    'S-REBR': (8, 'HIDDEN3'),           # ตะแกรงเหล็กในแปลน (ชั้น 8 สี 8 HIDDEN3 ltscale 0.25 ที่ 1:50)
    'S-COLS': (5, 'Continuous'),        # เสาที่ต่อขึ้น (COL 5) · ตอม่อใส่สี 3 รายชิ้น (COLM 3)
    'S-CONC-HATC': (8, 'Continuous'),   # แรเงาตอม่อ 45° (L-SURFACE DRAIN 8)
    'S-ANNO-TEXT': (7, 'Continuous'), 'S-ANNO-DIMS': (1, 'Continuous'), 'S-ANNO-TITL': (3, 'Continuous'), 'S-ANNO-SYMB': (15, 'Continuous'),
    'S-BEAM': (7, 'Continuous'),       # ขอบคาน (CPAC-Purlin 7) · แรเงาคาน SOLID สี 252 รายชิ้น
    'S-SLAB': (1, 'HIDDEN2'),          # กากบาทแผ่นพื้น (S_LINE_02 HIDDEN2 · ภายใน สี 1 · ทางเดินนอก สี 8) · ขอบพื้นนอกสี 15 รายชิ้น
    'S-BEAM-MARK': (15, 'HIDDEN2'),    # เส้นแสดงช่วงคาน (วงเล็บ) S_LINE_02 สี 15
    'S-STRS': (7, 'Continuous'), 'S-WALL': (7, 'Continuous'), 'S-STEL': (7, 'Continuous'),
}


def setup(doc):
    for n, (col, lt) in S_LAYERS.items():
        if n not in doc.layers: doc.layers.add(n, color=col, linetype=lt if lt in doc.linetypes else 'Continuous')


def to_s(doc):
    """ชั้น A-xxx ที่โมดูลร่วม (กริด มิติ ชื่อรูป) เขียน → S-xxx สี/ชนิดเส้นเดิม (มาตรฐาน M6 หมวด 6: คำอธิบายนำหน้าด้วยหมวด)"""
    def ren(e):
        try: lay = e.dxf.layer
        except Exception: return
        if not lay.startswith('A-'): return
        new = 'S-' + lay[2:]
        if new not in doc.layers:
            src = doc.layers.get(lay)
            doc.layers.add(new, color=src.dxf.color, linetype=src.dxf.linetype)
        e.dxf.layer = new
    for e in doc.modelspace(): ren(e)
    for b in doc.blocks:
        if b.name.startswith('*D'):
            for e in b: ren(e)


def stacks(m, tol=1e-4):
    """กองเสาตั้งตรงที่ตำแหน่งเดียวกัน {(x, y): [member…] เรียงล่าง→บน} (เฉพาะ type column)"""
    nd = {n['id']: n for n in m.get('nodes', [])}; out = {}
    for x in m.get('members', []):
        if x['type'] != 'column': continue
        i, j = nd.get(x['i']), nd.get(x['j'])
        if not i or not j or abs(i['x'] - j['x']) > tol or abs(i['y'] - j['y']) > tol: continue
        key = (round(i['x'], 4), round(i['y'], 4))
        out.setdefault(key, []).append((min(i['z'], j['z']), max(i['z'], j['z']), x))
    return {k: sorted(v, key=lambda t: t[0]) for k, v in out.items()}


def _sig(m, stack):
    """ลายเซ็นแบบเสา = ลำดับ (หน้าตัด, เหล็กหลัก, ปลอก) ล่าง→บน · ช่วงติดกันที่เหมือนกันรวมเป็นช่วงเดียว"""
    dm = (m.get('design') or {}).get('members') or {}; out = []
    for _, _, x in stack:
        rb = (dm.get(x['id']) or {}).get('rebar') or {}
        s = (x['section'], tuple(rb.get('main') or ()), tuple(rb.get('stirrup') or ()))
        if not out or out[-1] != s: out.append(s)
    return tuple(out)


def col_marks(m):
    """ชื่อแบบเสาต่อกอง {(x, y): 'C1'}
    1) drawing.struct.col_marks {member id: ชื่อ} (แก้ต่อโครงการ)  2) mark ในโมเดลที่มีเลข (เช่น 'C1(ตอม่อ)' → C1)
    3) จัดกลุ่มตามลายเซ็น · กองที่ลายเซ็นเป็นส่วนล่างของแบบที่มีอยู่ (ตอม่ออย่างเดียว ไม่มีเสาต่อขึ้น) ใช้ชื่อแบบนั้น (ต้นฉบับ ท12 S.2.01: 2A 3A = C1)"""
    ov = ((m.get('drawing') or {}).get('struct') or {}).get('col_marks') or {}
    st = stacks(m); out, sigs = {}, {}
    for key, s in st.items():
        name = next((ov[x['id']] for _, _, x in s if x['id'] in ov), None)
        if not name:
            for _, _, x in s:
                r = re.match(r'^([A-Z]+\d+)', x.get('mark') or '')
                if r: name = r.group(1); break
        if name: out[key] = name; sigs.setdefault(_sig(m, s), name)
    n = 1
    for key, s in sorted(st.items(), key=lambda kv: (-len(_sig(m, kv[1])), kv[0])):
        if key in out: continue
        g = _sig(m, s)
        name = sigs.get(g) or next((v for k, v in sigs.items() if k[:len(g)] == g), None)
        if not name:
            while f'C{n}' in sigs.values(): n += 1
            name = f'C{n}'; sigs[g] = name
        out[key] = name
    return out


def layout(c, bb, bottom_mm=37.4, dx_mm=1.1, dy_mm=0.0):
    """วางกรอบ A3: รูป (bb = กรอบรวมกริด หัวกริด มิติ) กลางแนวนอนในกรอบ · แนวตั้งกลางระหว่างขอบบนพื้นที่เขียนกับ bottom_mm เหนือขอบล่างกรอบ
    (ต้นฉบับ ท12 S.2.01 วัดจาก PDF: กลางแนวนอน 209 มม. ≈ กลางกรอบ · กลางแนวตั้ง ≈ ซ้อน PDF ต้นฉบับ 150 dpi ตรง < 1 มม.) · ไม่มีตารางวัสดุ ไม่มีทิศรูปด้าน"""
    k = c.k; s = c.scale / 100
    cx, cy = (bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2
    ox = cx - (INNER[0] + INNER[2]) / 2 * s + dx_mm * k
    oy = cy - (bottom_mm * k + INNER[3] * s) / 2 + dy_mm * k
    fr = ox + FRAME_W * s
    c.lay = dict(s=s, ox=ox, oy=oy, xr=ox + INNER[2] * s, xl=ox + INNER[2] * s, yb=oy + INNER[1] * s, yt=oy + INNER[3] * s,
                 fr=fr, ft=oy + FRAME_H * s, uy=oy + 37.1 * k, tx=fr - 45.9 * k, ty=oy + 38.9 * k, ybot=float('-inf'))


def title(c, sheet_no, text, uy=None, frame=True):
    """ชื่อรูปแบบโครงสร้าง (บล็อกชื่อรูปต้นฉบับ ท12 S.2.01–S.2.05 · *U396) + กรอบ A3
    เส้นใต้สี 1 ยาวคงที่ 55.9 มม. ปลายขวาห่างขอบขวากรอบ 26.3 มม. · ชื่อสี 4 สูง 3.1 มม. ชิดขวา (ปลายเส้น − 0.7) ฐานเหนือเส้น 1.5 มม.
    "มาตราส่วน" สี 2 สูง 1.9 มม. ชิดซ้ายต้นเส้น · "1 : 50" ชิดขวาที่ปลายเส้น − 18.4 มม. · ฐานใต้เส้น 4.0 มม."""
    from common.frame import frame_block
    k, L, T = c.k, c.lay, c.T
    x1 = L['fr'] - 26.3 * k; x0 = x1 - 55.9 * k; uy = L['uy'] if uy is None else uy
    c.msp.add_lwpolyline([(x0, uy), (x1, uy)], dxfattribs={'layer': 'S-ANNO-TITL', 'color': 1})
    T(text, (x1 - 0.7 * k, uy + 1.5 * k), h=3.1 * k, layer='S-ANNO-TITL', align='BOTTOM_RIGHT').dxf.color = 4
    T('มาตราส่วน', (x0, uy - 4.0 * k), h=1.9 * k, layer='S-ANNO-TITL', align='BOTTOM_LEFT').dxf.color = 2
    T(f'1 : {c.scale}', (x1 - 18.4 * k, uy - 4.0 * k), h=1.9 * k, layer='S-ANNO-TITL', align='BOTTOM_RIGHT').dxf.color = 2
    if frame: frame_block(c, sheet_no)

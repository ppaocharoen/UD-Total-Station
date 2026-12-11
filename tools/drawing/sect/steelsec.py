"""หน้าตัดเหล็กรูปพรรณที่ถูกตัดในรูปตัด — วาดตามรูปหน้าตัดจริงแทนกล่องสี่เหลี่ยม (Earth 11 ธ.ค. 2569 "รูปตัด 2C ประกบควรเขียนแบบต้นฉบับ")
ต้นฉบับ ท12 (SEC B / SEC E): C = บล็อก *U73 (C-100x50x20x2.3 เอว + ปีก + ขอบพับ) · 2C ประกบ = C สองตัวหันปากชนกัน (เอวอยู่นอก — กล่องปิด
ตรงกับ sap_export "ปากชนปาก") · กล่อง [] (แป) = กรอบนอก + กรอบใน (หนา t) + กากบาท (บล็อก A$Ca5bb89f0 / A$Cdb70e4a3)
ทิศปาก C: member.open_dir (+X/−X/+Y/−Y) ตามมุมมอง · ไม่มี → หันเข้ากลางอาคาร"""
import re

LAYER = 'A-SECT-CUT'


def _dims(sec):
    d = sec.get('dims') or {}; h, b = d.get('h', sec.get('h', 0.1)), d.get('b', sec.get('b', 0.05)); t = d.get('t', 0.002); c = d.get('c', 0.0)
    m = re.match(r'(2?)C(\d+)x(\d+)x(\d+)x([\d.]+)', sec.get('id', ''))
    if m: h, b, c, t = int(m.group(2)) / 1000, int(m.group(3)) / 1000, int(m.group(4)) / 1000, float(m.group(5)) / 1000
    return h, b, c, t


def kind(sec):
    """'C' | '2C' | 'BOX' | None"""
    if not sec or sec.get('kind') != 'cold_formed': return None
    sid = sec.get('id', '')
    if re.match(r'2C\d', sid): return '2C'
    if sec.get('shape') in ('lipped_C', 'C') or re.match(r'C\d', sid): return 'C'
    if sec.get('shape') == 'box': return 'BOX'
    return None


def _c(x0, y0, h, b, c, t, s):
    """C ปากหันทาง s (+1 = +u) · เอวที่ x0 · ท้องที่ y0 → วงรอบปิด"""
    P = [(0, 0), (b, 0), (b, c), (b - t, c), (b - t, t), (t, t), (t, h - t), (b - t, h - t), (b - t, h - c), (b, h - c), (b, h), (0, h)]
    return [(x0 + s * x, y0 + y) for x, y in P]


def draw(c, f, sec, open_u):
    """f = Face ที่ถูกตัด (ใช้ศูนย์กลาง) · open_u = ทิศปาก C ตามแกน u (±1) → จำนวนเส้นที่เขียน"""
    k = kind(sec)
    u0, z0, u1, z1 = f.poly.bounds; uc, zc = (u0 + u1) / 2, (z0 + z1) / 2
    h, b, cc, t = _dims(sec); at = {'layer': LAYER}; n = 0
    if k == 'C':
        x0 = uc - open_u * b / 2
        c.msp.add_lwpolyline(_c(x0, zc - h / 2, h, b, cc, t, open_u), close=True, dxfattribs=at); n += 1
    elif k == '2C':
        for s in (1, -1):                              # ปากชนปาก: เอวซ้ายที่ uc − b ปากหัน +u · เอวขวาที่ uc + b ปากหัน −u
            c.msp.add_lwpolyline(_c(uc - s * b, zc - h / 2, h, b, cc, t, s), close=True, dxfattribs=at); n += 1
    elif k == 'BOX':
        w, hh = (b, h) if abs((u1 - u0) - b) <= abs((u1 - u0) - h) else (h, b)
        a, d = (uc - w / 2, zc - hh / 2), (uc + w / 2, zc + hh / 2)
        c.msp.add_lwpolyline([a, (d[0], a[1]), d, (a[0], d[1])], close=True, dxfattribs=at)
        c.msp.add_lwpolyline([(a[0] + t, a[1] + t), (d[0] - t, a[1] + t), (d[0] - t, d[1] - t), (a[0] + t, d[1] - t)], close=True, dxfattribs=at)
        c.msp.add_line(a, d, dxfattribs=at); c.msp.add_line((a[0], d[1]), (d[0], a[1]), dxfattribs=at); n += 4
    return n


def open_u(c, mem, uc):
    """ทิศปาก C ในแกน u"""
    od = (mem or {}).get('open_dir')
    if od in ('+X', '-X', '+Y', '-Y'):
        vx, vy = {'+X': (1, 0), '-X': (-1, 0), '+Y': (0, 1), '-Y': (0, -1)}[od]
        du = c.V.u(vx, vy) - c.V.u(0, 0)
        if abs(du) > 0.5: return 1 if du > 0 else -1
    mid = (c.bbox[0] + c.bbox[2]) / 2
    return 1 if uc < mid else -1

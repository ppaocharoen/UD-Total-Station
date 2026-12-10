"""โครงสร้างที่รูปด้านไม่เขียนแต่รูปตัดต้องเห็น (ก้อน 5a) — ต้นฉบับ ท12 A.4.01–06
- คานคอดิน (tie_beam): node z = หลังคาน · ลึก h ลงล่าง · กว้าง b
- ตอม่อ/เสาใต้ผิวพื้น (column ส่วน z < ผิวพื้น) · ฐานแผ่ (supports spread: b × d × h ท้อง bottom) + ทรายรองพื้น/คอนกรีตหยาบ (sand / lean)
- จันทัน (rafter) แป (purlin): กล่องตามแกน — รูปด้านไม่เขียนเพราะอยู่หลังเชิงชาย แต่รูปตัดเห็นหน้าตัด/ด้านข้างใต้แผ่นหลังคา
ผิวที่อยู่ใต้ดิน (z < 0) และไม่ถูกตัด: sect/cut เขียนเป็นเส้นประ · ตอม่อ ฐานราก = เส้นประเสมอแม้ระนาบผ่าน (ต้นฉบับ ท12)
พื้นวางบนดิน: แผ่น + ผิวสำเร็จ (ไม่เขียนทราย/คอนกรีตหยาบ — แรเงาดินต่อใต้แผ่น)"""
from elev.solids import prism, box3


def _sq(x, y, b, d):
    return [(x - b / 2, y - d / 2), (x + b / 2, y - d / 2), (x + b / 2, y + d / 2), (x - b / 2, y + d / 2)]


def _ramp_z(sl, pts):
    rp = sl.get('ramp')
    if not rp: return sl['top']
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]; x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys); d = rp.get('dir', '+X')
    def z(x, y):
        t = {'+X': (x - x0) / ((x1 - x0) or 1), '-X': (x1 - x) / ((x1 - x0) or 1), '+Y': (y - y0) / ((y1 - y0) or 1), '-Y': (y1 - y) / ((y1 - y0) or 1)}.get(d, 1)
        return rp['low'] + (rp['high'] - rp['low']) * max(0.0, min(1.0, t))
    return [z(*p) for p in pts]


def slabs(V, m, out):
    """พื้นวางบนดิน: แผ่น คสล. (top − t … top) + ทรายรองพื้น + คอนกรีตหยาบ ใต้แผ่น + ผิวพื้นสำเร็จ finish_t บนแผ่น (งานถังบำบัดไม่เขียน)"""
    for sl in m.get('slabs', []):
        if sl.get('work') == 'septic' or not sl.get('polygon'): continue
        pts = [tuple(p[:2]) for p in sl['polygon']]; zt = _ramp_z(sl, pts); t = sl.get('t', 0.1)
        L = lambda dz: [z + dz for z in zt] if isinstance(zt, list) else zt + dz
        prism(V, pts, L(-t), zt, 'slab', out, top=bool(sl.get('ramp')), src=sl['id'])
        ft = sl.get('finish_t') or 0
        if ft > 0: prism(V, pts, zt, L(ft), 'finish', out, top=bool(sl.get('ramp')), src=sl['id'] + ':finish')
        # ทราย/คอนกรีตหยาบใต้แผ่นไม่เขียน (ต้นฉบับ ท12: แรเงาดินต่อใต้แผ่นพื้นเลย)


def build(V, m, out):
    slabs(V, m, out)
    N = {n['id']: n for n in m.get('nodes', [])}; S = {s['id']: s for s in m.get('sections', [])}
    for x in m.get('members', []):
        i, j = N.get(x.get('i')), N.get(x.get('j'))
        if not i or not j: continue
        s = S.get(x.get('section'), {}); b, h = s.get('b', 0.1), s.get('h', 0.1); ty = x.get('type')
        if ty == 'tie_beam':
            zt = i['z']; a, c = (i['x'], i['y'], zt - h / 2), (j['x'], j['y'], zt - h / 2)
            box3(V, a, c, b, h, 'sbeam', out, src=x['id'])
        elif ty == 'column' and abs(i['x'] - j['x']) < 1e-6 and abs(i['y'] - j['y']) < 1e-6:
            z0, z1 = sorted((i['z'], j['z']))
            if z1 <= 0.2 + 1e-6:                              # ตอม่อ (ใต้คาน) — ในดิน: เส้นประเสมอ ไม่ทำหน้าตัด (ต้นฉบับ ท12)
                k0 = len(out); prism(V, _sq(i['x'], i['y'], b, h), z0, z1, 'pedestal', out, top=False, src=x['id'])
                for f in out[k0:]: f.cut = False
        elif ty in ('rafter', 'purlin'):
            box3(V, (i['x'], i['y'], i['z']), (j['x'], j['y'], j['z']), b, h, 'roofframe', out, layer='A-ELEV-STEL', src=x['id'])
    for f in m.get('supports', []):
        n = N.get(f.get('node'))
        if not n or f.get('kind') != 'spread': continue
        zb = f.get('bottom', n['z'] - f.get('h', 0.25)); b, d = f.get('b', 1.0), f.get('d', 1.0)
        k0 = len(out); prism(V, _sq(n['x'], n['y'], b, d), zb, zb + f.get('h', 0.25), 'footing', out, top=False, src=f['id'])
        for fc in out[k0:]: fc.cut = False                # ฐานรากในดิน: เส้นประเสมอ (ต้นฉบับ ท12 ไม่แรเงา ไม่เขียนทราย/คอนกรีตหยาบ)

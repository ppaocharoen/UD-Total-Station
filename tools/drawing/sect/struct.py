"""โครงสร้างที่รูปด้านไม่เขียนแต่รูปตัดต้องเห็น (ก้อน 5a) — ต้นฉบับ ท12 A.4.01–06
- คานคอดิน (tie_beam): node z = หลังคาน · ลึก h ลงล่าง · กว้าง b
- ตอม่อ/เสาใต้ผิวพื้น (column ส่วน z < ผิวพื้น) · ฐานแผ่ (supports spread: b × d × h ท้อง bottom) + ทรายรองพื้น/คอนกรีตหยาบ (sand / lean)
- จันทัน (rafter) แป (purlin): กล่องตามแกน — รูปด้านไม่เขียนเพราะอยู่หลังเชิงชาย แต่รูปตัดเห็นหน้าตัด/ด้านข้างใต้แผ่นหลังคา
ผิวที่อยู่ใต้ดิน (z < 0) และไม่ถูกตัด: sect/cut เขียนเป็นเส้นประ (ต้นฉบับ: ฐานรากหลังระนาบเป็นเส้นประในดิน)"""
from elev.solids import prism, box3


def _sq(x, y, b, d):
    return [(x - b / 2, y - d / 2), (x + b / 2, y - d / 2), (x + b / 2, y + d / 2), (x - b / 2, y + d / 2)]


def build(V, m, out):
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
            if z1 <= 0.2 + 1e-6:                              # ตอม่อ/โคนเสาใต้ผิวพื้น (ส่วนบนเขียนโดย elev.solids.members)
                prism(V, _sq(i['x'], i['y'], b, h), z0, z1, 'pedestal', out, top=False, src=x['id'])
        elif ty in ('rafter', 'purlin'):
            box3(V, (i['x'], i['y'], i['z']), (j['x'], j['y'], j['z']), b, h, 'roofframe', out, layer='A-ELEV-STEL', src=x['id'])
    for f in m.get('supports', []):
        n = N.get(f.get('node'))
        if not n or f.get('kind') != 'spread': continue
        zb = f.get('bottom', n['z'] - f.get('h', 0.25)); b, d = f.get('b', 1.0), f.get('d', 1.0)
        prism(V, _sq(n['x'], n['y'], b, d), zb, zb + f.get('h', 0.25), 'footing', out, top=False, src=f['id'])
        z = zb
        for k, cls in (('lean', 'lean'), ('sand', 'sand')):
            t = f.get(k) or 0
            if t > 0: prism(V, _sq(n['x'], n['y'], b + 0.1, d + 0.1), z - t, z, cls, out, top=False, src=f['id'] + ':' + k); z -= t

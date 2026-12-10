"""โครงสร้างที่รูปด้านไม่เขียนแต่รูปตัดต้องเห็น (ก้อน 5a–5b) — ต้นฉบับ ท12 A.4.01–06
- คานคอดิน (tie_beam): node z = หลังคาน · ลึก h ลงล่าง · กว้าง b
- ตอม่อ/เสาใต้ผิวพื้น (column ส่วน z < ผิวพื้น) · ฐานแผ่ (supports spread: b × d × h ท้อง bottom)
- จันทัน (rafter) แป (purlin): กล่องตามแกน — รูปด้านไม่เขียนเพราะอยู่หลังเชิงชาย แต่รูปตัดเห็นหน้าตัด/ด้านข้างใต้แผ่นหลังคา
- พื้นวางบนดิน: แผ่น + ผิวสำเร็จ finish_t · ใต้แผ่น: คอนกรีตหยาบ (lean) ชิดท้องแผ่น แล้วทราย (sand) ใต้ลงไป ตามค่าในโมเดลรายแผ่น
  (Earth 11 ธ.ค. 2569: "เขียนตามโมเดลทุกแผ่นที่มี" — ไม่ใช่ทุกพื้นจะมีทราย/คอนกรีตหยาบ แล้วแต่กรณี)
- กล่องทางลาด (แผ่นบนที่มีแผ่นล่างรองอยู่ใต้ + ช่องว่างระหว่าง): sand ของแผ่นบน = ทรายอัดในกล่อง (ไม่ใช่ใต้แผ่น)
  → ทรงตันทรายในกล่อง cls 'sand_box' (บังของข้างหลัง ไม่เขียนเส้นเอง) · box_groups(): ชิ้นที่หล่อเป็นเนื้อเดียว (แผ่นบน แผ่นล่าง ผนัง RW คัน) ให้ sect/cut รวมขอบหน้าตัด
- ฝ้า (finishes ceiling ทั้งในอาคารและชายคา): แผ่นหนา 0.006 ตามระดับ/ความลาดในโมเดล · หน้าตัด = แถบทึบสี 250 (ต้นฉบับ SEC A CROSS สี 250)
ผิวที่อยู่ใต้ดิน (z < 0) และไม่ถูกตัด: sect/cut เขียนเป็นเส้นประ · ตอม่อ ฐานราก = เส้นประเสมอแม้ระนาบผ่าน (ต้นฉบับ ท12)"""
from shapely.geometry import Polygon, LineString
from elev.solids import prism, box3

CEIL_T = 0.006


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


def _slab_z(sl, pts):
    """z ผิวบนรายจุด (ทางลาดคิดจากกรอบของแผ่นเอง)"""
    zt = _ramp_z(sl, [tuple(p[:2]) for p in sl['polygon']])
    if not isinstance(zt, list): return [zt] * len(pts)
    rp = sl['ramp']; P = [tuple(p[:2]) for p in sl['polygon']]
    xs = [p[0] for p in P]; ys = [p[1] for p in P]; x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys); d = rp.get('dir', '+X')
    out = []
    for x, y in pts:
        t = {'+X': (x - x0) / ((x1 - x0) or 1), '-X': (x1 - x) / ((x1 - x0) or 1), '+Y': (y - y0) / ((y1 - y0) or 1), '-Y': (y1 - y) / ((y1 - y0) or 1)}.get(d, 1)
        out.append(rp['low'] + (rp['high'] - rp['low']) * max(0.0, min(1.0, t)))
    return out


def _boxes(m):
    """กล่อง: [(แผ่นบน, แผ่นล่าง, รูปทับกัน)] — แผ่นบนมี sand และมีแผ่นล่างใต้ (ท้องแผ่นบน > หลังแผ่นล่าง)"""
    S = [s for s in m.get('slabs', []) if s.get('polygon') and s.get('work') != 'septic']
    out = []
    for T in S:
        if not (T.get('sand') or 0) > 0: continue
        PT = Polygon([p[:2] for p in T['polygon']]).buffer(0)
        zt = _slab_z(T, [tuple(p[:2]) for p in T['polygon']])
        for B in S:
            if B is T or B.get('ramp'): continue
            PB = Polygon([p[:2] for p in B['polygon']]).buffer(0)
            ov = PT.intersection(PB)
            if ov.area < 1e-4 or B['top'] > max(zt) - T.get('t', 0.1) - 0.01: continue
            out.append((T, B, ov))
    return out


def box_groups(m):
    """src → เลขกล่อง: แผ่นบน (+ผิว) แผ่นล่าง ผนัง/คันที่อยู่ในกรอบกล่อง (หล่อเป็นเนื้อเดียว — ต้นฉบับ SEC A ขอบหน้าตัดเส้นเดียว)"""
    bx = _boxes(m); grp = {}; foot = {}
    for T, B, ov in bx:
        g = grp.get(T['id'], grp.get(B['id']))
        if g is None: g = len(set(grp.values()))
        for s_ in (T['id'], T['id'] + ':finish', B['id']): grp[s_] = g
        foot[g] = foot[g].union(ov) if g in foot else ov
    for w in m.get('walls', []):
        p = w.get('path') or []
        if len(p) < 2 or not (w.get('kind') in ('rc', 'other') or w.get('attached')): continue
        ln = LineString([tuple(q[:2]) for q in p])
        for g, F in foot.items():
            if F.buffer(0.06).contains(ln): grp[w['id']] = g; break
    return grp


def slabs(V, m, out):
    """พื้นวางบนดิน: แผ่น คสล. (top − t … top) + ผิวพื้นสำเร็จ finish_t + คอนกรีตหยาบ/ทรายใต้แผ่น (ตามโมเดล) + ทรายในกล่องทางลาด (งานถังบำบัดไม่เขียน)"""
    tops = {}
    for T, B, ov in _boxes(m): tops.setdefault(T['id'], []).append((B, ov))
    for sl in m.get('slabs', []):
        if sl.get('work') == 'septic' or not sl.get('polygon'): continue
        pts = [tuple(p[:2]) for p in sl['polygon']]; zt = _ramp_z(sl, pts); t = sl.get('t', 0.1)
        L = lambda dz: [z + dz for z in zt] if isinstance(zt, list) else zt + dz
        prism(V, pts, L(-t), zt, 'slab', out, top=bool(sl.get('ramp')), src=sl['id'])
        ft = sl.get('finish_t') or 0
        if ft > 0: prism(V, pts, zt, L(ft), 'finish', out, top=bool(sl.get('ramp')), src=sl['id'] + ':finish')
        if sl['id'] in tops:                          # ทรายอัดในกล่อง: หลังแผ่นล่าง → ท้องแผ่นบน (บังของข้างหลัง ไม่เขียนเส้น)
            for B, ov in tops[sl['id']]:
                for pg in getattr(ov, 'geoms', [ov]):
                    if pg.geom_type != 'Polygon': continue
                    P = list(pg.exterior.coords)[:-1]
                    zb = [B['top']] * len(P); zs = [max(z - t, B['top']) for z in _slab_z(sl, P)]
                    prism(V, P, zb, zs, 'sand_box', out, top=False, lines=False, src=sl['id'] + ':fill')
            continue
        zb = L(-t); lean, sand = sl.get('lean') or 0, sl.get('sand') or 0
        for cls, th in (('lean', lean), ('sand', sand)):     # ชั้นใต้แผ่น — เก็บเฉพาะหน้าตัด (อยู่ในดิน ไม่ต้องมีเส้นข้างหลัง)
            if th <= 0: continue
            zn = [z - th for z in zb] if isinstance(zb, list) else zb - th
            k0 = len(out); prism(V, pts, zn, zb, cls, out, top=False, src=sl['id'] + ':' + cls)
            out[k0:] = [f for f in out[k0:] if f.cut]
            zb = zn


def ceilings(V, m, out):
    """ฝ้า (ในอาคาร + ชายคา) หนา CEIL_T ตาม z/slope ในโมเดล — ผิวล่างบังของข้างหลัง · หน้าตัดที่ระนาบ = แถบทึบ (sect/cut)"""
    for f in m.get('finishes', []):
        if f.get('kind') != 'ceiling': continue
        sl = f.get('slope') or {}; z0 = f.get('z', 0.0)
        def zc(x, y):
            if not sl: return z0
            t = (y if sl.get('axis', 'Y') == 'Y' else x) - sl.get('at', 0.0)
            return sl.get('z', z0) + sl.get('dz', 0.0) * t
        for x0, y0, x1, y1 in f.get('rects') or []:
            pts = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
            zt = [zc(*p) for p in pts]
            k0 = len(out)
            prism(V, pts, [z - CEIL_T for z in zt], zt, 'ceiling', out, top=False, bottom=True, src=f['id'], layer='A-ELEV-ROOF', color=15)
            out[k0:] = [x for x in out[k0:] if x.cut or x.part == 'bottom']


def post(V, m, out):
    """หน้าตัดชิ้นในกล่องทางลาด: ไม่เขียนเส้นขอบรายชิ้น (sect/cut เขียนขอบรวมเส้นเดียว — หล่อเป็นเนื้อเดียว ต้นฉบับ SEC A)"""
    grp = box_groups(m)
    for f in out:
        if f.cut and f.src in grp: f.lines = False


def build(V, m, out):
    slabs(V, m, out); ceilings(V, m, out)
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

"""โครงสร้างที่รูปด้านไม่เขียนแต่รูปตัดต้องเห็น (ก้อน 5a–5b) — ต้นฉบับ ท12 A.4.01–06
- คานคอดิน (tie_beam): node z = หลังคาน · ลึก h ลงล่าง · กว้าง b
- ตอม่อ/เสาใต้ผิวพื้น (column ส่วน z < ผิวพื้น) · ฐานแผ่ (supports spread: b × d × h ท้อง bottom)
- ทับหลัง/คานเอ็น (lintel): เขียนเฉพาะตัวที่ถูกตัด หน้าตัดแรเงา คสล. · ข้างหลังไม่เขียน — ตัวที่วางบนยอดแผง/ผนัง = ผิวต่อจากแผง (Earth 11 ธ.ค. 2569 รอบ 2 ตามต้นฉบับ)
- ตอม่อ: ยอดยกถึงท้องคานคอดินที่วาด (คานเลื่อนขึ้นตามผิวพื้น)
- จันทัน (rafter) แป (purlin): กล่องตามแกน — รูปด้านไม่เขียนเพราะอยู่หลังเชิงชาย แต่รูปตัดเห็นหน้าตัด/ด้านข้างใต้แผ่นหลังคา
- คานคอดิน (Earth 11 ธ.ค. 2569 ตามต้นฉบับ): หลังคานที่วาด = ผิวพื้นสำเร็จของห้องที่ต่ำกว่า (ห้อง = พื้นในกรอบเสาอาคาร
  ทางเดินรอบอาคารไม่นับ) ลึก h เท่าเดิมเลื่อนทั้งคาน — คานไม่โผล่ในห้องที่เตี้ยกว่า · แก้เฉพาะตอนวาด ค่าในโมเดลคงเดิม
- พื้นวางบนดิน: แผ่น + ผิวสำเร็จ finish_t = แถบเดียว (Earth 11 ธ.ค. 2569 — เดิมแยกแถบผิวดูเหมือนรองอีกชั้น) · รางพื้น (use ขึ้นต้น "ราง")
  ท้องแผ่นเสมอแผ่นข้างเคียง ทรายเรียบ · ขอบพับลง edge_thicken (คางหมู d w_top w_bot ตามด้าน sides) · ใต้แผ่น: คอนกรีตหยาบ (lean) ชิดท้องแผ่น แล้วทราย (sand) ใต้ลงไป ตามค่าในโมเดลรายแผ่น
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


def _gutter_bottom(m, sl):
    """รางพื้น (use ขึ้นต้น "ราง"): ท้องแผ่นที่วาด = ท้องแผ่นข้างเคียงที่ชิดกัน (สูงสุด) — ทรายใต้รางเรียบเท่าข้างเคียง (Earth 11 ธ.ค. 2569)"""
    if not str(sl.get('use') or '').startswith('ราง') or sl.get('ramp'): return None
    P = Polygon([p[:2] for p in sl['polygon']]).buffer(0); best = None
    for o in m.get('slabs', []):
        if o is sl or o.get('ramp') or o.get('work') == 'septic' or not o.get('polygon'): continue
        if str(o.get('use') or '').startswith('ราง'): continue
        if Polygon([q[:2] for q in o['polygon']]).buffer(0).distance(P) > 0.01: continue
        zb = o['top'] - o.get('t', 0.1)
        if zb > sl['top'] - sl.get('t', 0.1) and (best is None or zb > best): best = zb
    return best


def _edge_strips(sl):
    """ขอบพับลง edge_thicken {d, w_top, w_bot, sides}: แถบตามด้าน (กว้าง w_bot ลึก d เต็ม) + แถบลาด (w_bot → w_top ลึก d → 0)
    คืน [(จุดในแปลน 4 จุด, ระดับล่างรายจุด)] ใต้ท้องแผ่น"""
    et = sl.get('edge_thicken') or {}
    if not et.get('sides') or not et.get('d'): return []
    P = [tuple(p[:2]) for p in sl['polygon']]; PG = Polygon(P).buffer(0); n = len(P)
    zb = sl['top'] - sl.get('t', 0.1); d, wt, wb = et['d'], et.get('w_top', 0.0), et.get('w_bot', 0.0); out = []
    for i in et['sides']:
        a, b = P[i % n], P[(i + 1) % n]
        L = ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5
        if L < 1e-6: continue
        nx, ny = -(b[1] - a[1]) / L, (b[0] - a[0]) / L
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        if not PG.contains(Polygon([(mx + nx * 0.01, my + ny * 0.01), (mx + nx * 0.01 + 1e-4, my + ny * 0.01), (mx + nx * 0.01, my + ny * 0.01 + 1e-4)]).centroid): nx, ny = -nx, -ny
        off = lambda q, w: (q[0] + nx * w, q[1] + ny * w)
        if wb > 1e-6: out.append(([a, b, off(b, wb), off(a, wb)], [zb - d] * 4))
        if wt > wb + 1e-6: out.append(([off(a, wb), off(b, wb), off(b, wt), off(a, wt)], [zb - d, zb - d, zb, zb]))
    return out


def slabs(V, m, out):
    """พื้นวางบนดิน: แผ่น คสล. + ผิวพื้นสำเร็จ finish_t เป็นแถบเดียว + ขอบพับลง + คอนกรีตหยาบ/ทรายใต้แผ่น (ตามโมเดล) + ทรายในกล่องทางลาด (งานถังบำบัดไม่เขียน)"""
    tops = {}
    for T, B, ov in _boxes(m): tops.setdefault(T['id'], []).append((B, ov))
    for sl in m.get('slabs', []):
        if sl.get('work') == 'septic' or not sl.get('polygon'): continue
        pts = [tuple(p[:2]) for p in sl['polygon']]; zt = _ramp_z(sl, pts); t = sl.get('t', 0.1)
        L = lambda dz: [z + dz for z in zt] if isinstance(zt, list) else zt + dz
        ft = sl.get('finish_t') or 0
        gb = _gutter_bottom(m, sl)
        if gb is not None: t = sl['top'] - gb
        prism(V, pts, L(-t), L(ft), 'slab', out, top=bool(sl.get('ramp')), src=sl['id'])
        for P4, zz in _edge_strips(sl):
            k0 = len(out); prism(V, P4, zz, [sl['top'] - t] * 4, 'slab', out, top=False, src=sl['id'])
            out[k0:] = [f for f in out[k0:] if f.cut]   # ขอบพับอยู่ในดิน — เก็บเฉพาะหน้าตัด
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


_FP = {}


def footprint(m):
    """กรอบอาคาร = เปลือกนูนของเสา (member column) — พื้นนอกกรอบ (ทางเดินรอบอาคาร ทางลาด) ไม่นับเป็นห้อง"""
    k = id(m)
    if k not in _FP:
        from shapely.geometry import MultiPoint
        N = {n['id']: n for n in m.get('nodes', [])}
        P = [(N[x['i']]['x'], N[x['i']]['y']) for x in m.get('members', []) if x.get('type') == 'column' and x.get('i') in N]
        _FP[k] = MultiPoint(P).convex_hull if len(P) >= 3 else None
    return _FP[k]


def floor_at(m, x, y):
    """ผิวพื้นสำเร็จสูงสุดที่จุด (top + finish_t · ทางลาดคิดตามจุด) หรือ None · รางพื้นไม่นับเป็นพื้นห้อง"""
    from shapely.geometry import Point
    best = None; pt = Point(x, y)
    for sl in m.get('slabs', []):
        if sl.get('work') == 'septic' or not sl.get('polygon') or str(sl.get('use') or '').startswith('ราง'): continue
        if not Polygon([p[:2] for p in sl['polygon']]).buffer(0).contains(pt): continue
        z = _slab_z(sl, [(x, y)])[0] + (sl.get('finish_t') or 0)
        if best is None or z > best: best = z
    return best


def beam_top(m, i, j, b, z0):
    """หลังคานคอดินที่วาด = ผิวพื้นต่ำสุดของห้องสองข้าง (จุดในกรอบอาคาร) ตามแนวคาน 5 จุด — ไม่มีห้องข้างใด → ค่าโมเดล"""
    fp = footprint(m)
    if fp is None: return z0
    dx, dy = j['x'] - i['x'], j['y'] - i['y']; L = (dx * dx + dy * dy) ** 0.5
    if L < 1e-6: return z0
    nx, ny = -dy / L, dx / L; off = b / 2 + 0.06; zs = []
    from shapely.geometry import Point
    inner = fp.buffer(-1e-3)
    for k in range(5):
        t = (k + 0.5) / 5; px, py = i['x'] + dx * t, i['y'] + dy * t
        for sg in (1, -1):
            qx, qy = px + nx * off * sg, py + ny * off * sg
            if not inner.contains(Point(qx, qy)): continue
            z = floor_at(m, qx, qy)
            if z is not None: zs.append(z)
    return min(zs) if zs else z0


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


def _soffits(m, N, S):
    """ท้องคานคอดินที่วาด (หลังคานเลื่อนตาม beam_top) ที่ปลายคานแต่ละจุด {(x, y): ท้องต่ำสุด} — ตอม่อยกยอดถึงท้องคาน (Earth 11 ธ.ค. 2569)"""
    out = {}
    for x in m.get('members', []):
        if x.get('type') != 'tie_beam': continue
        i, j = N.get(x.get('i')), N.get(x.get('j'))
        if not i or not j: continue
        s = S.get(x.get('section'), {}); b, h = s.get('b', 0.1), s.get('h', 0.1)
        zb = beam_top(m, i, j, b, i['z']) - h
        for n in (i, j):
            k = (round(n['x'], 3), round(n['y'], 3)); out[k] = min(out.get(k, zb), zb)
    return out


def _capped(m, N, x, zb):
    """ผนัง/แผงที่ทับหลังวางบนยอด (ยอดผนัง = ท้องทับหลัง ±2 ซม. · แนวทับกัน ≥ ครึ่งความยาวทับหลัง) หรือ None"""
    i, j = N[x['i']], N[x['j']]
    ln = LineString([(i['x'], i['y']), (j['x'], j['y'])])
    if ln.length < 1e-6: return None
    for w in m.get('walls', []):
        p = w.get('path') or []
        if len(p) < 2 or not w.get('t') or abs((w.get('top') or 0) - zb) > 0.02: continue
        if LineString([tuple(q[:2]) for q in p]).buffer(0.03).intersection(ln).length >= 0.5 * ln.length: return w
    return None


def _free_post(m, n):
    """เสาเอ็นที่จุด (x, y) ไม่อยู่ในเนื้อผนังก่อ (brick/block/rc)"""
    from shapely.geometry import Point
    pt = Point(n['x'], n['y'])
    for w in m.get('walls', []):
        p = w.get('path') or []
        if len(p) < 2 or w.get('kind') == 'other' or not w.get('t'): continue
        if LineString([tuple(q[:2]) for q in p]).buffer(w['t'] / 2 + 0.01).contains(pt): return False
    return True


def build(V, m, out):
    slabs(V, m, out); ceilings(V, m, out)
    N = {n['id']: n for n in m.get('nodes', [])}; S = {s['id']: s for s in m.get('sections', [])}
    soff = _soffits(m, N, S)
    for x in m.get('members', []):
        i, j = N.get(x.get('i')), N.get(x.get('j'))
        if not i or not j: continue
        s = S.get(x.get('section'), {}); b, h = s.get('b', 0.1), s.get('h', 0.1); ty = x.get('type')
        if ty == 'tie_beam':
            zt = beam_top(m, i, j, b, i['z']); a, c = (i['x'], i['y'], zt - h / 2), (j['x'], j['y'], zt - h / 2)
            box3(V, a, c, b, h, 'sbeam', out, src=x['id'])
        elif ty == 'column' and abs(i['x'] - j['x']) < 1e-6 and abs(i['y'] - j['y']) < 1e-6:
            z0, z1 = sorted((i['z'], j['z']))
            if z1 <= 0.2 + 1e-6:                              # ตอม่อ (ใต้คาน) — ในดิน: เส้นประเสมอ ไม่ทำหน้าตัด (ต้นฉบับ ท12)
                zs = soff.get((round(i['x'], 3), round(i['y'], 3)))
                if zs is not None and z1 < zs and z0 < zs: z1 = zs   # ยอดตอม่อชนท้องคานที่วาด (คานเลื่อนขึ้นตามผิวพื้น — Earth 11 ธ.ค. 2569)
                k0 = len(out); prism(V, _sq(i['x'], i['y'], b, h), z0, z1, 'pedestal', out, top=False, src=x['id'])
                for f in out[k0:]: f.cut = False
        elif ty == 'lintel':                          # ทับหลัง/คานเอ็น (node z = หลัง) — Earth 11 ธ.ค. 2569 (รอบ 2) ตามต้นฉบับ: เขียนเฉพาะตัวที่ถูกตัด (แรเงา คสล.)
            zt = i['z']; a, c = (i['x'], i['y'], zt - h / 2), (j['x'], j['y'], zt - h / 2)
            tmp = []; box3(V, a, c, b - 0.004, h, 'lintel', tmp, src=x['id'])
            if any(f.cut for f in tmp): out += tmp
            else:                                     # ข้างหลัง: ไม่เขียน · ทับหลังที่วางบนยอดแผง/ผนัง (เหนือประตูหน้าห้องส้วม) = ผิวต่อจากแผงเรียบเสมอ ไม่มีรอยต่อ (ต้นฉบับ A.4.04)
                w = _capped(m, N, x, zt - h)
                if w is not None: box3(V, a, c, w['t'] if w.get('kind') == 'other' else max(w['t'], b), h, 'wall', out, src=w['id'])   # บนแผงบาง (other): หนาเท่าแผง ผิวระนาบเดียวไม่มีรอยต่อ
        elif ty == 'stiffener' and _free_post(m, i):  # เสาเอ็นที่ไม่อยู่ในผนังก่อ (ข้างวงกบหน้าห้องส้วม) = ผิวผนังที่มองเห็น (ต้นฉบับ A.4.04 หน้าห้องส้วมต่อเนื่อง)
            z0, z1 = sorted((i['z'], j['z']))
            prism(V, _sq(i['x'], i['y'], b, h), z0, z1, 'wall', out, top=False, src=x['id'])
        elif ty in ('rafter', 'purlin'):
            box3(V, (i['x'], i['y'], i['z']), (j['x'], j['y'], j['z']), b, h, 'roofframe', out, layer='A-ELEV-STEL', src=x['id'])
    for f in m.get('supports', []):
        n = N.get(f.get('node'))
        if not n or f.get('kind') != 'spread': continue
        zb = f.get('bottom', n['z'] - f.get('h', 0.25)); b, d = f.get('b', 1.0), f.get('d', 1.0)
        k0 = len(out); prism(V, _sq(n['x'], n['y'], b, d), zb, zb + f.get('h', 0.25), 'footing', out, top=False, src=f['id'])
        for fc in out[k0:]: fc.cut = False                # ฐานรากในดิน: เส้นประเสมอ (ต้นฉบับ ท12 ไม่แรเงา ไม่เขียนทราย/คอนกรีตหยาบ)

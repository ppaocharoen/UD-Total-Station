# Step 3 เหล็กเสริม — อาคารเรียนอนุบาล ท11 · python3 build3.py <step2.bm.json> <ออก.bm.json>
# แผ่น: S.3.01 ตารางคาน เสา ฐานราก F1 · S.3.02 พื้น S1–S3 GS PS ทางลาด บันได · S.0.02 เหล็กข้างคานลึก · S.0.03 เพลทดั้ง
import json, math, sys, datetime
from shapely.geometry import Polygon, LineString
FD, AS = 'from_drawing', 'assumed'; C = .025
m = json.load(open(sys.argv[1])); N = {n['id']: n for n in m['nodes']}; SC = {s['id']: s for s in m['sections']}
D = m['design'] = {k: {} for k in ('members', 'supports', 'slabs', 'walls', 'plates', 'stairs')}
r3 = lambda v: round(v + 0.0, 3)
def xb(label, dia, a, b, n=1, step=None, kind=None):
    d = {'label': label, 'dia': dia, 'a': [r3(v) for v in a], 'b': [r3(v) for v in b]}
    if n > 1: d.update(n=n, step=[round(v, 4) for v in step])
    if kind: d['kind'] = kind
    return d
def put(sec, i, rb, src, note='', st=FD): D[sec][i] = dict({'rebar': rb, 'status': st, 'src': src}, **({'note': note} if note else {}))
# ---------------------------------------------------------------- ฐานราก F1
for s in m['supports']:
    n = N[s['node']]; x, y, zt, zb = n['x'], n['y'], n['z'], s['bottom']; h = .35 - C; p = 2 * h / 6; ex = []; z1 = zt - .035; zl = z1 - .55
    for ax in 'xy':
        P = (lambda u, v, z: (x + u, y + v, z)) if ax == 'x' else (lambda u, v, z: (x + v, y + u, z)); st = (0, p, 0) if ax == 'x' else (p, 0, 0)
        ex.append(xb(f'ตะแกรงบน แนว {ax}', 16, P(-h, -h, z1), P(h, -h, z1), 7, st))
        for sg in (-1, 1):
            ex.append(xb('ตะแกรงบน ปลายงอลง', 16, P(sg * h, -h, z1), P(sg * h, -h, zl), 7, st)); ex.append(xb('ตะแกรงบน ปลายงอลง', 16, P(sg * h, -h, zl), P(sg * (h - .05), -h, zl), 7, st))
    for a, b in ((-.08, -.08), (.08, -.08)): ex.append(xb('เหล็กเดือยหัวเข็ม', 16, (x + a, y + b, -.85), (x + a, y + b, -.60), 2, (0, .16, 0)))
    put('supports', s['id'], {'bars_x': [7, 12], 'bars_y': [7, 12], 'rings': [1, 12], 'dowel': [6, 16, .52], 'extra_bars': ex}, 'S.3.01 แบบขยายฐานราก F1: บน 7-DB16 ล่าง 7-DB12 สองทาง · DB12 รัดรอบ',
        'ตะแกรงบน DB16 ปลายงอลงเท่าความหนาฐาน 0.60 ต่อปลาย (หลักเกณฑ์ของ Earth) · เหล็กตอม่อ 6-DB16 ฝังในฐาน 0.385 + ขางอ 0.135 วัดจากรูป แบบไม่เขียนระยะทาบ · เดือยหัวเข็ม DB16 ยาว 0.25 แบบไม่บอกจำนวน ใช้ 4 เส้น')
# ---------------------------------------------------------------- เสา
for x in m['members']:
    if x['type'] == 'column':
        if x['id'].startswith('PD-'): put('members', x['id'], {'main': [6, 16], 'stirrup': [6, .20]}, 'S.3.01 C1 ฐานราก–ใต้พื้นชั้น 1: 6-DB16 · RB6@0.20')
        else: put('members', x['id'], {'main': [4, 16], 'stirrup': [6, .15]}, 'S.3.01 C1 พื้นชั้น 1–หลังคา: 4-DB16 · RB6@0.15')
# ---------------------------------------------------------------- คาน: (กลาง บน, ล่าง) · ปลาย สลับกัน · ส่วนเกินเป็นเหล็กเสริม
BT = {'GB1': (12, 2, 4), 'B1': (12, 2, 3), 'B2': (12, 2, 4), 'B3': (16, 2, 5), 'B4': (12, 2, 5), 'B5': (16, 2, 4), 'B6': (16, 3, 5), 'B7': (16, 2, 3), 'B8': (16, 2, 5), 'B9': (16, 3, 6), 'B10': (16, 4, 5), 'B11': (16, 2, 4), 'RB1': (16, 2, 4), 'RB2': (16, 3, 5), 'RB3': (16, 2, 2)}
CANT = {"B6'", "RB2'"}
for x in m['members']:
    if x['type'] not in ('beam', 'tie_beam'): continue
    if x['id'].startswith('BE-'): continue
    k = x['mark'].rstrip("'"); d, a, b = BT[k]; I = N[x['i']]; J = N[x['j']]
    cant = False          # GL 11 / I มีเสา และ GL 14 / D–E คานต่อเนื่อง จึงไม่มีช่วงยื่น
    if cant: rb = {'top': [b, d], 'bot': [a, d]}
    else:
        rb = {'top': [a, d], 'bot': [a, d]}
        if b > a: rb.update(extra_top=[b - a, d], extra_bot=[b - a, d])
    rb['stirrup'] = [6, {'B9': .20, 'B10': .125}.get(k, .15)]
    if k == 'B9': rb['double_stirrup'] = True
    if k in ('B8', 'B9'): rb['side'] = [2, 12]
    put('members', x['id'], rb, f'S.3.01 ตารางคาน {k}' + (' หน้าตัดช่วงยื่น' if cant else '') + (' · S.0.02 เหล็กข้างคานลึกเกิน 0.60' if 'side' in rb else ''), f'กลางช่วง บน {a} ล่าง {b} · ปลายช่วง บน {b} ล่าง {a} DB{d}' if not cant else '', AS if x['status'] == AS else FD)
# ---------------------------------------------------------------- พื้น
B = [(N[x['i']], N[x['j']], SC[x['section']], x) for x in m['members'] if x['type'] in ('beam', 'tie_beam')]
def edge_beam(s, side):   # ความลึกคานที่ขอบ (x0 x1 y0 y1)
    P = Polygon(s['polygon']); x0, y0, x1, y1 = P.bounds; H = side[0] == 'y'; c = {'x0': x0, 'x1': x1, 'y0': y0, 'y1': y1}[side]; mid = (x0 + x1) / 2 if H else (y0 + y1) / 2; best = 0
    for i, j, sc, x in B:
        if abs(i['z'] - s['top']) > .11: continue
        u, v = ('x', 'y') if H else ('y', 'x')
        if i[v] == j[v] and abs(i[v] - c) < .16 and min(i[u], j[u]) - .11 <= mid <= max(i[u], j[u]) + .11: best = max(best, sc['h'])
    return best
SP = {'S1': (.165, .33, .20), 'S2': (.25, .50, .25), 'S3': (.14, .28, .165)}
cast = [s for s in m['slabs'] if s['kind'] == 'cast' and s['id'].startswith(('S-T', 'S-SH', 'S-BR'))]; nohook = []
for s in cast:
    k = next(k for k in SP if f'พื้น {k}' in s['note']); sb, se, sl = SP[k]; x0, y0, x1, y1 = Polygon(s['polygon']).bounds; Lx, Ly = x1 - x0, y1 - y0; t = s['t']
    ax = 'x' if Lx < Ly - 1e-6 else 'y'; Ls, Lp = (Lx, Ly) if ax == 'x' else (Ly, Lx); ends = []; ex = []; zt = s['top'] - C - .005
    for q in (0, 1):
        side = ax + str(q); c = {'x0': x0, 'x1': x1, 'y0': y0, 'y1': y1}[side]; nb = None
        for o in cast:
            a0, b0, a1, b1 = Polygon(o['polygon']).bounds
            if o is not s and abs(o['top'] - s['top']) < .02 and abs(({'x0': a1, 'x1': a0, 'y0': b1, 'y1': b0}[side]) - c) < .02 and (min(b1, y1) - max(b0, y0) if ax == 'x' else min(a1, x1) - max(a0, x0)) > .5: nb = a1 - a0 if ax == 'x' else b1 - b0
        dep = edge_beam(s, side)
        if nb: ends.append({'c': 1, 'ext': r3(.25 * nb)}); hk = 0; far = .25 * nb
        else:
            hk = dep / 2 if dep else t - 2 * C; far = 0; ends.append({'c': 0, 'hook': r3(hk)})
            if not dep: nohook.append((s['id'], side))
        sg = 1 if q == 0 else -1; L = .25 * Ls; n = math.floor(Lp / se) + 1; P = (lambda u, v, z: (u, v, z)) if ax == 'x' else (lambda u, v, z: (v, u, z)); v0 = (y0 if ax == 'x' else x0) + .05; st = P(0, (Lp - .1) / max(n - 1, 1), 0)
        ex.append(xb('เหล็กบนเสริมพิเศษ', 9, P(c - sg * far, v0, zt), P(c + sg * L, v0, zt), n, st))
        if hk: ex.append(xb('เหล็กบนเสริมพิเศษ งอลงคาน', 9, P(c, v0, zt), P(c, v0, zt - hk), n, st))
        nd = math.floor(L / sl) + 1; ex.append(xb('เหล็กรองใต้เหล็กบน', 9, P(c + sg * .03, v0 - .05, zt - .009), P(c + sg * .03, v0 - .05 + Lp, zt - .009), nd, P(sg * sl, 0, 0)))
    if s['id'] == 'S-T07':   # แนวคาน D แบ่งพื้นเป็น 2 ช่วง: เหล็กบนพาดคาน
        n = math.floor(Lx / se) + 1; ex.append(xb('เหล็กบนพาดคาน GL D', 9, (x0 + .05, 8.7 - .55, zt), (x0 + .05, 8.7 + .55, zt), n, ((Lx - .1) / (n - 1), 0, 0)))
    oth = 'y' if ax == 'x' else 'x'
    put('slabs', s['id'], {'mesh_xy': {ax: [9, sb], oth: [9, sl]}, 'detail': {'style': 'bent', 'k': .2, 'inc': r3((t - 2 * C) * (2 ** .5 - 1)), ax: ends}, 'extra_bars': ex}, f'S.3.02 แบบขยายพื้น {k}', f'ด้านสั้น RB9@{sb} คอม้าเส้นเว้นเส้น ดัดที่ L/5 ยื่น L/4 · เสริมบน RB9@{se} ยาว L/4 · ด้านยาว RB9@{sl}')
print('ขอบพื้นไม่พบคาน', nohook)
HB = [(i, j, sc) for i, j, sc, x in B if i['y'] == j['y'] and abs(i['z'] - .9) < .01]; tot = 0
for s in m['slabs']:
    i = s['id']
    if s['kind'] == 'precast':
        P = Polygon(s['polygon']).buffer(1e-6); y0, y1 = P.bounds[1], P.bounds[3]; ex = []; z = s['top'] - .02
        for a, b, sc in HB:
            for sg in (-1, 1):   # แผ่นอยู่ด้านนี้ของคาน
                g = LineString([(a['x'], a['y'] + sg * .3), (b['x'], b['y'] + sg * .3)]).intersection(P)
                if g.is_empty or g.length < .3: continue
                X0, X1 = g.bounds[0], g.bounds[2]; n = math.floor((X1 - X0) / .30) + 1; tot += n; o = (X1 - X0 - (n - 1) * .30) / 2; yb = a['y'] - sg * .05
                ex += [xb('เหล็กเสริมพิเศษเหนือคาน', 6, (X0 + o, yb, z), (X0 + o, yb + sg * .60, z), n, (.30, 0, 0)), xb('เหล็กเสริมพิเศษ งอลงคาน', 6, (X0 + o, yb, z), (X0 + o, yb, z - .30), n, (.30, 0, 0))]
        put('slabs', i, {'mesh': [6, .15, 1], 'extra_bars': ex}, 'S.3.02 แบบขยายพื้นสำเร็จรูป: RB6@0.15# ในคอนกรีตทับหน้า · RB6@0.30 เสริมพิเศษเหนือคาน')
    elif i.startswith('S-WT') and i != 'S-WT4': put('slabs', i, {'mesh': [9, .15, 1], 'bend': {'L': .19, 'sides': [0, 1, 2, 3]}}, 'S.3.02 แบบขยายพื้น GS: RB9@0.15# ปลายงอลงขอบ', 'ความยาวงอ 0.19 วัดจากรูป')
    elif i.startswith('S-ST1'): put('slabs', i, {'mesh': [9, .20, 1]}, 'S.3.02 แบบโครงสร้างบันได ST-01: RB9@0.20 สองทาง')
# ทางลาด: ล่าง DB12@0.25 ตามยาว + Ø9@0.17 ขวาง · บน DB12@0.125 สองทางที่คาน
for grp, zones, bt in ((['S-RP1-L1', 'S-RP1-1', 'S-RP1-L2', 'S-RP1-2', 'S-RP1-L3'], ((30.9, 32.4), (36.0, 38.9), (42.3, 43.9)), .40), (['S-RP2-L1', 'S-RP2-1', 'S-RP2-L2', 'S-RP2-2', 'S-WT4'], ((30.9, 32.4), (36.0, 38.9), (42.3, 43.7)), .40)):
    for i in grp:
        s = next(q for q in m['slabs'] if q['id'] == i); x0, y0, x1, y1 = Polygon(s['polygon']).bounds; rp = s.get('ramp'); ex = []
        zf = lambda x: (rp['high'] + (rp['low'] - rp['high']) * (x - x0) / (x1 - x0) if rp else s['top']) - C - .006
        for a, b in zones:
            u, v = max(a, x0), min(b, x1)
            if v - u < .05: continue
            ny = math.floor((y1 - y0) / .125) + 1; ex.append(xb('เหล็กบนตามยาว DB12@0.125', 12, (u, y0, zf(u)), (v, y0, zf(v)), ny, (0, (y1 - y0) / (ny - 1), 0)))
            nx = math.floor((v - u) / .125) + 1; dx = (v - u) / max(nx - 1, 1); ex.append(xb('เหล็กบนตามขวาง DB12@0.125', 12, (u, y0 + C, zf(u) - .012), (u, y1 - C, zf(u) - .012), nx, (dx, 0, zf(u + dx) - zf(u))))
            for e in (a, b):
                if e in (30.9, 43.9, 43.7) and x0 - 1e-6 <= e <= x1 + 1e-6: xx = e + (.03 if e < 31 else -.03); ex.append(xb('เหล็กบนงอลงคาน', 12, (xx, y0, zf(e)), (xx, y0, zf(e) - .33), ny, (0, (y1 - y0) / (ny - 1), 0)))
        put('slabs', i, {'mesh_xy': {'x': [12, .25], 'y': [9, .17]}, 'extra_bars': ex}, 'S.3.02 แบบโครงสร้างทางลาด', '**มาร์ก:** แบบเขียน DB9@0.17 ซึ่งไม่มีขนาดนี้ในท้องตลาด ใช้ RB9')
# ---------------------------------------------------------------- บันได
for s in m['stairs']:
    f = s['flights'][0]; W, H, Lh = f['width'], f['top'] - f['bottom'], f['risers'] * f['going']; Li = math.hypot(Lh, H); ltop = {'ST-02': .60}.get(s['id'], .45); ex = []; X, Y = f['start']
    dx, dy = {'+X': (1, 0), '-X': (-1, 0), '+Y': (0, 1), '-Y': (0, -1)}[f['dir']]; wx, wy = -dy, dx   # ความกว้างไปทางซ้ายของทิศขึ้น
    def cross(lb, d, z): a = (X + dx * d + wx * C, Y + dy * d + wy * C, z); ex.append(xb(lb, 9, a, (a[0] + wx * (W - 2 * C), a[1] + wy * (W - 2 * C), z), f['risers'] - (lb == 'เหล็กมุมในขั้น'), (dx * f['going'], dy * f['going'], H / f['risers'])))
    cross('เหล็กมุมในขั้น', f['going'] + .03, f['bottom'] + H / f['risers'] - .035)
    if s['id'] == 'ST-02': cross('เหล็กกลางลูกนอน', f['going'] / 2, f['bottom'] + H / f['risers'] - .035)
    D['stairs'][s['id']] = {'main_bar': [9, .20], 'dist_bar': [9, .20], 'step_bar': [9, .20], 'nose_bar': [9], 'top_bar': {'k': round(ltop / Li, 3), 'hook': [.20, .25]}, 'waist': f['waist'], 'extra_bars': ex, 'status': FD, 'src': f"S.3.02 แบบโครงสร้างบันได {s['id']}: RB9@0.20 ทุกเส้น · RB9 ทุกมุมขั้น", 'note': f'เหล็กบนสองปลายยาว {ltop:.2f} ตามแบบ'}
# ---------------------------------------------------------------- เพลทโคนดั้ง
for x in m['members']:
    if x['type'] == 'steel_column' and N[x['i']]['z'] == 4.4: D['plates'][x['i']] = {'plate': [200, 200, 9], 'bolts': [4, 12, 30], 'status': FD, 'src': 'S.0.03 แบบขยายเหล็กดั้ง: Plate 200×200×9 + Anchor bolt 4-Ø12 ยาว 0.30'}
m['meta']['stage'] = 3; m.pop('quantities', None); m.pop('qty_calc', None)
m['history'].append({'at': datetime.date.today().isoformat(), 'by': 'Claude', 'sections': ['design'], 'note': 'Step 3 เหล็กเสริม อ่านจากแบบ S.3.01–S.3.02 REV090969'})
json.dump(m, open(sys.argv[2], 'w'), ensure_ascii=False, separators=(',', ':')); print({k: len(v) for k, v in D.items()}, 'เหล็กพิเศษเหนือคาน PS', tot)

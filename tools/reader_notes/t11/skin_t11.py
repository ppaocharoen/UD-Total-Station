"""ผิวผนังผืนเดียวสำหรับภาพ 3 มิติ: รวมผนัง เสา คาน เสาเอ็น ทับหลัง ขอบพื้น เป็นก้อนเดียว ตัดช่องเปิด แล้วเก็บเฉพาะผิวนอกสุด
ทำทีละชั้นความสูง (footprint) → รวมผิวระนาบเดียวกัน จึงไม่มีเส้นรอยต่อโครงสร้างบนผนัง · ยอดผนังจั่วตัดตามแนวลาดจริง"""
import collections, math
import shapely
from shapely.geometry import Polygon, LineString, box
from shapely.ops import unary_union
from shapely.geometry.polygon import orient
TK, GAP, T15 = .010, .02, math.tan(math.radians(15))
roof = lambda y: (4.32 + (y + 1.5) * T15 if y <= 11 else 8.67 - (y - 9.5) * T15) - .12
def parts(g): return [q for q in getattr(g, 'geoms', [g]) if q.geom_type == 'Polygon' and q.area > 1e-5]
def strip(a, b, t):
    L = math.hypot(b[0] - a[0], b[1] - a[1]); n = (-(b[1] - a[1]) / L * t / 2, (b[0] - a[0]) / L * t / 2)
    return Polygon([(a[0] + n[0], a[1] + n[1]), (b[0] + n[0], b[1] + n[1]), (b[0] - n[0], b[1] - n[1]), (a[0] - n[0], a[1] - n[1])])
def faces(p):
    """ผืนง่ายส่งทั้งผืน · ผืนซับซ้อนแบ่งสามเหลี่ยมที่จุดชนจุด (กันรอยร้าวเป็นจุดประตามรอยต่อ)"""
    if not p.interiors and len(p.exterior.coords) <= 5: return [list(orient(p).exterior.coords)[:-1]]
    return [list(orient(t).exterior.coords)[:-1] for t in shapely.constrained_delaunay_triangles(p).geoms if t.area > 1e-6]
def shell(solids, cuts, zlo, slabs=None):
    """solids [(polygon, z0, z1)] · cuts [(polygon, z0, z1)] → ผืน [[x, y, z]…]"""
    zs = sorted({round(z, 3) for _, a, b in solids + cuts for z in (a, b) if z > zlo} | {zlo}); planes = collections.defaultdict(list); prev = Polygon(); out = []; flat = []
    for z0, z1 in list(zip(zs, zs[1:])) + [(zs[-1], None)]:
        cur = Polygon()
        if z1 is not None:
            c = (z0 + z1) / 2; cur = unary_union([s for s, a, b in solids if a < c < b]).buffer(GAP, join_style=2).buffer(TK - GAP, join_style=2)
            k = [s for s, a, b in cuts if a < c < b]
            if k: cur = cur.difference(unary_union(k))
            cur = cur.simplify(.0005)
            for q in parts(cur):
                for r in [orient(q).exterior, *orient(q).interiors]:
                    cs = list(r.coords)
                    for a, b in zip(cs, cs[1:]):
                        L = math.hypot(b[0] - a[0], b[1] - a[1])
                        if L < 1e-4: continue
                        u = (round((b[0] - a[0]) / L, 4) + 0., round((b[1] - a[1]) / L, 4) + 0.); s = a[0] * u[0] + a[1] * u[1]; planes[u, round((a[0] * u[1] - a[1] * u[0]) * 500) / 500].append(box(s, z0, s + L, z1))
        if z0 > zlo + 1e-6 and z0 < 4.39:
            for g, up in ((prev.difference(cur), True), (cur.difference(prev), False)):
                if slabs is not None and z0 < 1.02: g = g.difference(slabs)
                for q in parts(g.buffer(-.0008, join_style=2).buffer(.0008, join_style=2)): flat.append((q, z0, up))
        prev = cur
    for (u, d), rs in planes.items():
        g = unary_union([r.buffer(1e-5, join_style=2) for r in rs]).simplify(.0003); y = -d * u[0] if abs(u[0]) > .99 else None
        if g.bounds[3] > 4.45:       # เหนือคานหลังคา: ตัดตามแนวลาด
            if y is not None: lim = box(-99, -99, 99, max(4.4, roof(y)))
            else:                    # แนว ±Y: s = ±y
                k = 1 if u[1] > 0 else -1; lim = unary_union([Polygon([(k * a, -99), (k * b, -99), (k * b, roof(b - 1e-6)), (k * a, roof(a + 1e-6))]) for a, b in ((-3, 11), (11, 30))])
            g = g.intersection(lim)
        for q in parts(g):
            out += [[[round(s * u[0] + d * u[1], 3), round(s * u[1] - d * u[0], 3), round(z, 3)] for s, z in f] for f in faces(q)]
    for q, z, up in flat:
        out += [[[round(x, 3), round(y, 3), round(z, 3)] for x, y in (f if up else f[::-1])] for f in faces(q)]
    return out
def build(m, ids, dc):
    N = {n['id']: n for n in m['nodes']}; S = {s['id']: s for s in m['sections']}; T = m['opening_types']; sol = []; cut = []; items = []; walls = {}
    rk = lambda w: 9.0 if w['id'].startswith(('GB-1S', 'GB-1N', 'GB-14S', 'GB-14N', 'GB-3-', 'GB-11-')) else w['top']
    ext = lambda a, b, e=.1: [(p[0] + k * e * (b[0] - a[0]) / math.dist(a, b), p[1] + k * e * (b[1] - a[1]) / math.dist(a, b)) for p, k in ((a, -1), (b, 1))]
    for w in m['walls']:
        if w['id'].startswith('SK-RP2-S'): ids[w['id']] = None; continue      # อิฐใต้ทางลาด 02 วาดเป็นผืนเอียงตามท้องคานขอบ
        if w['id'] == 'CL-E' or w['kind'] == 'other' or 'rise' in w or len(w['path']) != 2: continue
        sol.append((strip(*(ext(*w['path']) if w['id'].startswith('SK') else w['path']), w['t']), .9 if abs(w['bottom'] - 1) < .001 else w['bottom'], rk(w)))      # ผนังบนพื้น +1.00 ลงถึงหลังคาน +0.90 ปิดร่องที่ขอบพื้น
        ids[w['id']] = None; walls[w['id']] = w
    for o in m['openings']:
        w = walls.get(o['wall'])
        if not w: continue
        t = T[o['type']]; a, b = w['path']; L = math.dist(a, b); u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); p = [(a[0] + u[0] * s, a[1] + u[1] * s) for s in (o['at'] - t['w'] / 2, o['at'] + t['w'] / 2)]; z = w['bottom'] + t.get('sill', 0)
        cut.append((strip(*p, w['t'] + .05), z, z + t['h']))
    cor = unary_union([strip(*ext(*w['path']), w['t']) for w in walls.values()])
    W = lambda v: .20 if abs(v - .25) < 1e-6 else v         # ตอม่อ/คานกว้าง 0.25 พ้นผิวผนังข้างละ 2.5 ซม. ในภาพวาดเสมอผนัง
    for q in m['members']:
        if q['type'] == 'rafter': ids[q['id']] = None           # จันทันอยู่เหนือฝ้าทั้งหมด ปลายจันทันเคยโผล่เป็นรอยบนเชิงชาย
        if q['type'] not in ('column', 'beam', 'tie_beam', 'stiffener', 'lintel') or S[q['section']]['kind'] != 'rc_rect': continue
        a, b = N[q['i']], N[q['j']]; s = S[q['section']]
        if max(a['z'], b['z']) <= -.03: continue
        ids[q['id']] = None
        b_, h_ = W(s['b']), W(s['h'])
        if q['type'] in ('column', 'stiffener'):
            g = box(a['x'] - b_ / 2, a['y'] - h_ / 2, a['x'] + b_ / 2, a['y'] + h_ / 2)
            if q['type'] == 'stiffener' and (k := g.intersection(cor)).area >= .45 * g.area: g = k      # เสาเอ็นที่ล้นหน้าผนัง วาดเสมอผนัง
            for g in parts(g): sol.append((g, min(a['z'], b['z']), max(a['z'], b['z'])))
        elif abs(a['z'] - b['z']) >= 1e-3: ids[q['id']] = None if q['id'].startswith('BE-') else 'plinth'
        else: sol.append((strip(*(ext((a['x'], a['y']), (b['x'], b['y'])) if 'beam' in q['type'] and not q['id'].startswith(('G-ST', 'BE-', 'B6-ST', 'B7-RP')) else ((a['x'], a['y']), (b['x'], b['y']))), b_), a['z'] - s['h'], a['z']))
    ex = {f['member'] for f in m['finishes'] if f['kind'] == 'struct'}; sl = [s for s in m['slabs'] if s['id'] in ex and not s.get('ramp')]
    for s in sl: sol.append((Polygon(s['polygon']), s['top'] - s['t'], s['top']))
    fl = unary_union([Polygon(s['polygon']).buffer(.0) for s in m['slabs'] if not s.get('ramp') and s['top'] > .3])
    items += [dict(m='body', poly=p) for p in shell(sol, cut, -.04, fl)]
    for f in m['finishes']:
        if f['kind'] == 'wall' and 'กระเบื้อง' not in f['spec'] or f['kind'] == 'struct': ids[f['id']] = None
        if f['kind'] != 'struct': continue
        for c in f.get('faces') or []:
            if 'กระเบื้อง' not in c.get('spec', '') or len(c['p']) != 2: continue
            (a, b), n = c['p'], c['n']; L = math.dist(a, b); u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
            if u[0] * n[1] - u[1] * n[0] > 0: a, b, u = b, a, (-u[0], -u[1])
            a, b = [(p[0] + n[0] * .012 + k * u[0] * .012, p[1] + n[1] * .012 + k * u[1] * .012) for p, k in ((a, -1), (b, 1))]
            items.append(dict(m='wtile', poly=[[round(v, 3) for v in q] for q in ((*a, c['z'][0]), (*b, c['z'][0]), (*b, c['z'][1]), (*a, c['z'][1]))]))
    for y, z0, pr in ((-1.6, -.04, ((30.9, .5), (32.4, .5), (36, .3), (37.5, .3), (40.5, .1))), (4.9, .4, ((30.9, 1.1), (32.4, 1.1), (36, .9), (37.5, .9), (42.3, .5)))):
        for (a, za), (b, zb) in zip(pr, pr[1:]): items.append(dict(m='body', poly=[[a, y - .016, z0], [b, y - .016, z0], [b, y - .016, zb], [a, y - .016, za]]))      # หน้าข้างทางลาด: คัน คานขอบ อิฐ ฉาบเรียบเป็นผืนเดียว
    for x in (0, 58.8): sol_x = [(box(x - .1, 21.6, x + .1, 21.8), 4.4, 9.0)]; items += [dict(m='body', poly=p) for p in shell(sol_x, [], 4.4)]      # ปลายผนังจั่วหุ้มเสาเหล็กแนว H
    G = collections.defaultdict(list)                       # แผงคอมโพสิตยอดเอียง
    for w in m['walls']:
        if w['id'].startswith('DC-') and w['top'] > 4.45: G[dc(w['id'][3:])].append((strip(*w['path'], w['t']), w['bottom'], 9.0)); ids[w['id']] = None
    for k, s in G.items(): items += [dict(m=k, poly=p) for p in shell(s, [], 3.9)]
    return items

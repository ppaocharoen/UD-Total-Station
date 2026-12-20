"""S.2.02 แปลนคาน เสา พื้น — ลอกจากต้นฉบับ ท12 (20 ธ.ค. 2569)

ของในแปลน (ค่าจากโมเดล):
- คานคอดิน (members type tie_beam): รูปตีน = แกนชิ้น ± b/2 ปลายเหลี่ยม (ต่อกันที่จุดตัด) · แรเงา SOLID สี 252 (ยกเว้นในเสา) · ขอบสี 7 (S-BEAM)
- เสาที่ต่อขึ้นผ่านระดับคาน: สี่เหลี่ยมสี 5 (S-COLS) ไม่แรเงา · กองที่มีแต่ตอม่อ (ไม่มีเสาต่อขึ้น): ตอม่อเส้นประ HIDDEN2 สี 8
- แผ่นพื้น (slabs ไม่รวมงานถังบำบัด): ชิ้นพื้น = พื้นรวม − คาน − เสา − กล่องทางลาด · กากบาทมุมถึงมุมของกรอบชิ้น HIDDEN2 (ltscale 28k)
  ภายในแนวคาน สี 1 · ทางเดินนอกแนวคาน สี 8 แบ่งเท่าตามยาวช่องละไม่เกิน 5.5 ม. (ต้นฉบับ: ด้านหลัง 13.0 → 3 ช่อง · ด้านข้าง 6.0 → 2)
  ป้ายพื้น = วงกลม r 2.73 มม. สี 15 + wipeout + mark (GS) สี 3 สูง 2 มม. กลางกรอบชิ้น · ขอบนอกพื้นรวมสี 15
- ทางลาด (slab มี ramp + ชานพักระดับเดียวกันที่ติดกัน · กล่อง = slab ที่ครอบ): ขอบกล่องสี 7 + ผนังกล่อง/คัน (walls ในกล่อง) สี 7
  กากบาทสี 1 ในทางลาด/ชานพัก (หักผนัง) ไม่มีป้าย GS · "RAMP" สี 3 + "SLOPE" สี 15 + เครื่องหมายลาด (หัวที่ปลายต่ำ) · มิติใต้กล่อง ทางลาด/ชานพัก
- ป้ายคาน (mark ในโมเดล B1 B2) สี 4 สูง 2 มม. ต่อ "ช่วง" = ชิ้นต่อกันแนวเดียว mark เดียวกัน ไม่ข้ามเสา
  ช่วงที่ผ่านจุดต่อคาน (หลายชิ้น) มีเส้นแสดงช่วง (วงเล็บ) HIDDEN2 สี 15 ห่างผิวคาน 2.5 มม. ปลายเฉียง 45° ถึงผิวเสา/คานที่รองรับ ป้ายกลางเส้น (เว้นเส้น)
  ชิ้นเดียว: ป้ายนอน ห่างผิว — แนวนอนศูนย์ป้าย 2.5 มม. จากผิว · แนวตั้ง ขอบป้าย 1 มม. จากผิว
  ฝั่ง: คานขอบอาคาร → ด้านนอกก่อน · คานใน แนวนอน ล่าง→บน · แนวตั้ง ขวา→ซ้าย · หลบวงกลม GS ป้ายอื่น คาน เสา (เลื่อนตามช่วงได้)
- มิติ: กริด 2 แถว (sgrid) + แถวแกนคาน/ขอบพื้น ด้านบน (เหนือปลายกริด 6.7 มม.) ด้านขวา (9.1 มม.) · ด้านซ้ายเฉพาะช่วงขอบพื้น (7.9 มม.)
  จุดที่แกนคานใช้หัวจุด ขอบพื้นใช้ขีด · เส้นแกนคานที่ไม่ใช่กริด HIDDEN สี 8 จากปลายคาน − 0.45 ถึงปลายกริดด้านมิติ (แกนที่คานแตะกริดขอบ/ขอบพื้น ลากเต็ม)"""
import math
from collections import defaultdict
from shapely.geometry import LineString, Polygon, Point, box as sbox, MultiPolygon
from shapely.ops import unary_union
from common.core import text_w
from .common import stacks

GS_R_MM, LBL_MM, BRK_MM = 2.73, 2.0, 2.5
X_LTS, AX_LTS = 28, 14             # ltscale × k (HIDDEN2 กากบาท/วงเล็บ · HIDDEN แกนคาน)
EXT_SPLIT = 5.5
TOL = 1e-4


def polys(g):
    if g.is_empty: return []
    return [g] if g.geom_type == 'Polygon' else [q for q in getattr(g, 'geoms', []) if q.geom_type == 'Polygon']


def model(m):
    nd = {n['id']: n for n in m.get('nodes', [])}; secs = {s['id']: s for s in m.get('sections', [])}
    bm = []
    for x in m.get('members', []):
        if x['type'] != 'tie_beam': continue
        i, j = nd[x['i']], nd[x['j']]; b = secs.get(x['section'], {}).get('b', 0.2)
        ln = LineString([(i['x'], i['y']), (j['x'], j['y'])])
        bm.append(dict(x=x, p=(i['x'], i['y']), q=(j['x'], j['y']), z=max(i['z'], j['z']), b=b, mark=x.get('mark') or '', geo=ln.buffer(b / 2, cap_style=3, join_style=2)))
    zb = max((b['z'] for b in bm), default=0.2)
    cols, peds = [], []
    for (x, y), st in stacks(m).items():
        up = [mm for z0, z1, mm in st if z0 <= zb + 0.05 and z1 > zb + 0.05]
        s = secs.get((up[0] if up else st[0][2])['section'], {}); hb, hd = s.get('b', 0.2) / 2, s.get('h', 0.2) / 2
        (cols if up else peds).append(sbox(x - hb, y - hd, x + hb, y + hd))
    return bm, cols, peds


def slab_groups(m):
    sl = [s for s in m.get('slabs', []) if s.get('polygon') and s.get('work') != 'septic' and s.get('kind', 'ground') == 'ground']
    ramp = [s for s in sl if s.get('ramp')]; r0 = list(ramp)
    rpoly = unary_union([Polygon(s['polygon']) for s in ramp]) if ramp else Polygon()
    for s in sl:   # ชานพักระดับเดียวกับปลายสูงที่ติดทางลาด
        if s in r0 or not r0: continue
        if any(abs(s['top'] - r['ramp']['high']) < 1e-3 for r in r0) and Polygon(s['polygon']).distance(rpoly) < 1e-3: ramp.append(s)
    rp = unary_union([Polygon(s['polygon']) for s in ramp]) if ramp else Polygon()
    box = [s for s in sl if s not in ramp and not rp.is_empty and Polygon(s['polygon']).buffer(0.06).contains(rp.buffer(-0.01))]
    rest = [s for s in sl if s not in ramp and s not in box]
    return rest, ramp, box


def draw(c):
    msp, k, m = c.msp, c.k, c.m
    bm, cols, peds = model(m); c.beams = bm
    B = unary_union([b['geo'] for b in bm]); C = unary_union(cols) if cols else Polygon()
    rest, ramp, box = slab_groups(m)
    boxg = unary_union([Polygon(s['polygon']) for s in box] + [Polygon(s['polygon']) for s in ramp]) if (box or ramp) else Polygon()
    # --- คาน ---
    for g in polys(B.difference(C)):
        h = msp.add_hatch(color=252, dxfattribs={'layer': 'S-BEAM'}); h.set_solid_fill(color=252)
        h.paths.add_polyline_path(list(g.exterior.coords)[:-1], is_closed=True)
        for r in g.interiors: h.paths.add_polyline_path(list(r.coords)[:-1], is_closed=True)
    BC = B.union(C)
    edge = BC.boundary.difference(C.buffer(1e-4)) if not C.is_empty else BC.boundary
    for ln in getattr(edge, 'geoms', [edge]):
        if ln.length > 1e-4: c.L(list(ln.coords), 'S-BEAM')
    for q in cols: c.L(list(q.exterior.coords)[:-1], 'S-COLS', close=True)
    for q in peds: c.L(list(q.exterior.coords)[:-1], 'S-COLS', close=True, color=8, linetype='HIDDEN2', ltscale=6 * k)
    # --- พื้น ---
    hull = Polygon(max(polys(B), key=lambda g: g.area).exterior) if not B.is_empty else Polygon()
    allsl = unary_union([Polygon(s['polygon']) for s in rest])
    hin = hull.buffer(1e-3)
    pieces = [g for g in polys(allsl.difference(BC).difference(boxg)) if hin.contains(g.representative_point())]
    for s_ in rest:   # ทางเดินนอกแนวคาน: แยกตามแผ่นในโมเดล (วงรอบอาคารรวมกันจะเป็นชิ้นเดียว)
        pieces += [g for g in polys(Polygon(s_['polygon']).difference(BC).difference(boxg)) if not hin.contains(g.representative_point())]
    gs, xs = [], []
    mark_at = lambda pt: next((s.get('mark') or '' for s in rest if Polygon(s['polygon']).buffer(1e-3).contains(pt)), '')
    for g in pieces:
        if g.area < 0.05: continue
        x0, y0, x1, y1 = g.bounds
        inside = hull.buffer(1e-3).contains(g.representative_point())
        cuts = [(x0, y0, x1, y1)]
        if not inside:
            L, W = max(x1 - x0, y1 - y0), min(x1 - x0, y1 - y0); n = max(1, math.ceil(L / EXT_SPLIT - 1e-9))
            if x1 - x0 >= y1 - y0: cuts = [(x0 + (x1 - x0) * i / n, y0, x0 + (x1 - x0) * (i + 1) / n, y1) for i in range(n)]
            else: cuts = [(x0, y0 + (y1 - y0) * i / n, x1, y0 + (y1 - y0) * (i + 1) / n) for i in range(n)]
        for a in cuts:
            xs.append((a, 1 if inside else 8))
            ctr = Point((a[0] + a[2]) / 2, (a[1] + a[3]) / 2)
            gs.append((ctr, mark_at(ctr) or mark_at(g.representative_point()) or 'GS'))
    for s in ramp:   # ทางลาด/ชานพัก: กรอบในผนังกล่อง
        xs.append((inner_rect(m, s, boxg), 1))
    lts = X_LTS * k
    for (x0, y0, x1, y1), col in xs:
        A = dict(color=col, linetype='HIDDEN2', ltscale=lts)
        c.L([(x0, y0), (x1, y1)], 'S-SLAB', **A); c.L([(x0, y1), (x1, y0)], 'S-SLAB', **A)
    outer = unary_union([allsl, boxg, B])
    for g in polys(outer): c.L(list(g.exterior.coords)[:-1], 'S-SLAB', close=True, color=15, linetype='Continuous')
    c.gs_geo = []
    r = GS_R_MM * k
    for ctr, mk in gs:
        from common.core import wipeout
        wipeout(msp, [(ctr.x + r * math.cos(t * math.pi / 16), ctr.y + r * math.sin(t * math.pi / 16)) for t in range(32)], 'S-ANNO-SYMB')
        msp.add_circle((ctr.x, ctr.y), r, dxfattribs={'layer': 'S-ANNO-SYMB', 'color': 15})
        c.T(mk, (ctr.x, ctr.y), h=LBL_MM * k, layer='S-ANNO-TEXT', style=f'1-{c.scale}').dxf.color = 3
        c.gs_geo.append(ctr.buffer(r + 0.5 * k))
    # --- ทางลาด ---
    c.ramp_box = None
    if box or ramp:
        bx = unary_union([Polygon(s['polygon']) for s in box]) if box else boxg
        for g in polys(bx): c.L(list(g.exterior.coords)[:-1], 'S-SLAB', close=True, color=7, linetype='Continuous')
        inn = unary_union([sbox(*inner_rect(m, s, boxg)) for s in ramp])
        for g in polys(inn): c.L(list(g.exterior.coords)[:-1], 'S-SLAB', close=True, color=7, linetype='Continuous')
        c.ramp_box = boxg.bounds; ramp_note(c, ramp)
    c.info['beams'] = len(bm); c.info['cols'] = len(cols); c.info['peds_only'] = len(peds); c.info['panels'] = len(xs); c.info['gs'] = len(gs)
    labels(c, bm, B, unary_union(cols + peds) if (cols or peds) else Polygon(), hull)   # ตอม่อรับคานด้วย (ต้นฉบับ แถว A ป้ายแยก 3 ช่วง)


def inner_rect(m, s, boxg):
    """กรอบในของแผ่นทางลาด/ชานพัก = ขอบแผ่นหดถึงผิวในผนังกล่อง/คันที่ขนานขอบนั้น (ต้นฉบับ S.2.02: กรอบในเส้นทึบ + กากบาท)"""
    x0, y0, x1, y1 = Polygon(s['polygon']).bounds; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    for w in m.get('walls', []):
        p = w.get('path') or []
        if len(p) < 2 or not w.get('t'): continue
        g = LineString(p).buffer(w['t'] / 2, cap_style=2, join_style=2)
        if not boxg.buffer(1e-3).contains(g): continue
        a, b = p[0], p[-1]; t2 = w['t'] / 2
        if abs(a[1] - b[1]) < TOL and min(a[0], b[0]) < x1 - 1e-3 and max(a[0], b[0]) > x0 + 1e-3:
            if a[1] < cy: y0 = max(y0, a[1] + t2)
            else: y1 = min(y1, a[1] - t2)
        elif abs(a[0] - b[0]) < TOL and min(a[1], b[1]) < y1 - 1e-3 and max(a[1], b[1]) > y0 + 1e-3 and x0 - 1e-3 <= a[0] <= x1 + 1e-3:
            if a[0] < cx: x0 = max(x0, a[0] + t2)
            else: x1 = min(x1, a[0] - t2)
    return (x0, y0, x1, y1)


def ramp_walls(m, boxg):
    out = []
    for w in m.get('walls', []):
        p = w.get('path') or []
        if len(p) < 2 or not w.get('t'): continue
        g = LineString(p).buffer(w['t'] / 2, cap_style=2, join_style=2)
        if boxg.buffer(1e-3).contains(g): out.append(g)
    return unary_union(out) if out else Polygon()


def ramp_note(c, ramp):
    """RAMP + SLOPE + เครื่องหมายลาด (ต้นฉบับ ท12 S.2.02: ชั้น 15 · ตำแหน่งสัมพัทธ์จากศูนย์ช่องทางลาด)"""
    k = c.k; s50 = c.scale / 50
    r = next((s for s in ramp if s.get('ramp')), None)
    if not r: return
    x0, y0, x1, y1 = inner_rect(c.m, r, sbox(*c.ramp_box)); cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    e = c.T('RAMP', (cx, cy + 0.005 * s50), h=LBL_MM * k, layer='S-ANNO-TEXT', style=f'1-{c.scale}'); e.dxf.color = 3
    e = c.T('SLOPE', (cx - 0.15 * s50, cy - 0.204 * s50), h=1.65 * k, layer='S-ANNO-TEXT', align='LEFT', style=f'1-{c.scale}'); e.dxf.color = 15
    mir = -1 if r['ramp'].get('dir', '+X') in ('-X', '-Y') else 1      # หัวเฉียงที่ปลายต่ำ (ต้นฉบับ +X: หัวซ้าย)
    pts = [(cx + px * mir * s50, cy + py * s50) for px, py in ((0.373, -0.251), (-0.374, -0.251), (-0.253, -0.144), (-0.236, -0.163), (-0.348, -0.251))]
    c.L(pts, 'S-ANNO-TEXT', color=15)


def runs(bm, C):
    """ช่วงคาน: ชิ้นแนวเดียว mark เดียวกัน ต่อปลายกัน ไม่ข้ามเสา → [{mark, horiz, axis, a, b, segs, b}]"""
    key = lambda b: ('h', round(b['p'][1], 4)) if abs(b['p'][1] - b['q'][1]) < TOL else ('v', round(b['p'][0], 4)) if abs(b['p'][0] - b['q'][0]) < TOL else None
    grp = defaultdict(list)
    for b in bm:
        kk = key(b)
        if kk: grp[(kk, b['mark'])].append(b)
    out = []
    for ((hv, ax), mk), lst in grp.items():
        iv = sorted((min(p, q), max(p, q), b) for b in lst for p, q in [((b['p'][0], b['q'][0]) if hv == 'h' else (b['p'][1], b['q'][1]))])
        cur = None
        for a0, a1, b in iv:
            pt = Point((a0, ax) if hv == 'h' else (ax, a0))
            atcol = not C.is_empty and C.buffer(1e-3).contains(pt)
            if cur and abs(a0 - cur['b']) < 1e-3 and not atcol: cur['b'] = a1; cur['segs'] += 1
            else:
                if cur: out.append(cur)
                cur = dict(mark=mk, horiz=hv == 'h', axis=ax, a=a0, b=a1, segs=1, w=b['b'])
        if cur: out.append(cur)
    return out


def labels(c, bm, B, C, hull):
    msp, k = c.msp, c.k; h = LBL_MM * k; off = BRK_MM * k
    obst = [g for g in c.gs_geo] + [B.buffer(-1e-4)] + ([C] if not C.is_empty else []) + ([sbox(*c.ramp_box)] if c.ramp_box else [])
    hb = hull.boundary
    placed = 0; brk = 0
    for r in sorted(runs(bm, C), key=lambda r: -(r['b'] - r['a'])):
        w2 = r['w'] / 2; tw = text_w(r['mark'], h)
        # ขอบเขตช่วง: ผิวเสา/คานที่รองรับที่ปลาย
        def face(v, sgn):
            pt = Point((v, r['axis']) if r['horiz'] else (r['axis'], v))
            sup = [g for g in polys(C) if g.buffer(1e-3).contains(pt)] or [bb['geo'] for bb in bm if bb['geo'].buffer(1e-3).contains(pt) and (abs(bb['p'][1] - bb['q'][1]) < TOL) != r['horiz']]
            if not sup: return v
            g = unary_union(sup); x0, y0, x1, y1 = g.bounds
            return (x1 if sgn > 0 else x0) if r['horiz'] else (y1 if sgn > 0 else y0)
        fa, fb = face(r['a'], 1), face(r['b'], -1)
        perim = hb.distance(Point((r['a'] + r['b']) / 2, r['axis']) if r['horiz'] else Point(r['axis'], (r['a'] + r['b']) / 2)) < r['w']
        outside = None
        if perim:
            t = Point(((r['a'] + r['b']) / 2, r['axis'] + 0.5)) if r['horiz'] else Point((r['axis'] + 0.5, (r['a'] + r['b']) / 2))
            outside = -1 if hull.contains(t) else 1
        if outside: sides = [outside, -outside]
        else:   # คานใน: ฝั่งที่ว่างกว่า (ระยะจากผิวถึงคานถัดไปที่กลางช่วง) · เท่ากัน แนวนอนล่างก่อน แนวตั้งขวาก่อน
            mid = (fa + fb) / 2; Bo = B.difference(unary_union([bb['geo'] for bb in bm if (r['horiz'] and abs(bb['p'][1] - r['axis']) < TOL and abs(bb['q'][1] - r['axis']) < TOL) or (not r['horiz'] and abs(bb['p'][0] - r['axis']) < TOL and abs(bb['q'][0] - r['axis']) < TOL)]).buffer(1e-4))
            def free(sd):
                o = r['axis'] + sd * w2; ray = LineString([(mid, o), (mid, o + sd * 20)] if r['horiz'] else [(o, mid), (o + sd * 20, mid)])
                hit = ray.intersection(Bo)
                return 20 if hit.is_empty else Point((mid, o) if r['horiz'] else (o, mid)).distance(hit)
            pref = [-1, 1] if r['horiz'] else [1, -1]
            sides = sorted(pref, key=lambda sd: -round(free(sd), 2))
        bracket = r['segs'] > 1
        best = None
        L = fb - fa; mids = [0.5] + [0.5 + d * s_ for d in (0.1, 0.2, 0.3, 0.4) for s_ in (1, -1)]
        for sd in sides:
            for f in mids:
                t = fa + L * f
                if r['horiz']:
                    cy = r['axis'] + sd * (w2 + off); cx = t
                    rect = sbox(cx - tw / 2, cy - h * 0.6, cx + tw / 2, cy + h * 0.6)
                else:
                    if bracket: cx = r['axis'] + sd * (w2 + off)
                    else: cx = r['axis'] + sd * (w2 + 1.0 * k + tw / 2)
                    cy = t; rect = sbox(cx - tw / 2, cy - h * 0.6, cx + tw / 2, cy + h * 0.6)
                bad = sum(rect.intersection(o).area for o in obst)
                if best is None or bad < best[0] - 1e-12: best = (bad, sd, cx, cy, rect)
                if bad == 0: break
            if best[0] == 0: break
        _, sd, cx, cy, rect = best
        e = c.T(r['mark'], (cx, cy), h=h, layer='S-ANNO-TEXT', style=f'1-{c.scale}'); e.dxf.color = 4
        obst.append(rect.buffer(0.5 * k)); placed += 1
        if bracket:
            brk += 1; o = w2 + off; gap = tw / 2 + 0.8 * k
            if r['horiz']:
                y0, y1 = r['axis'] + sd * w2, r['axis'] + sd * o; tc = cx
                P = lambda u, yy: (u, yy)
            else:
                y0, y1 = r['axis'] + sd * w2, r['axis'] + sd * o; tc = cy
                P = lambda u, yy: (yy, u)
            A = dict(linetype='HIDDEN2', ltscale=X_LTS * k)
            c.L([P(fa, y0), P(fa + off, y1), P(tc - gap, y1)], 'S-BEAM-MARK', **A)
            c.L([P(tc + gap, y1), P(fb - off, y1), P(fb, y0)], 'S-BEAM-MARK', **A)
    c.info['beam_labels'] = placed; c.info['beam_brackets'] = brk


def axes(c):
    """แกนคาน/ขอบพื้น สำหรับมิติ: x (บน) y (ขวา) · คืน (xs, ys, xedge, yedge)"""
    bm = c.beams
    xs = {round(b['p'][0], 4) for b in bm if abs(b['p'][0] - b['q'][0]) < TOL}
    ys = {round(b['p'][1], 4) for b in bm if abs(b['p'][1] - b['q'][1]) < TOL}
    e = c.slab_ext
    return sorted(xs | {round(e[0], 4), round(e[2], 4)}), sorted(ys | {round(e[1], 4), round(e[3], 4)}), (round(e[0], 4), round(e[2], 4)), (round(e[1], 4), round(e[3], 4))


def dims(c):
    """แถวแกนคาน/ขอบพื้น + เส้นแกน + มิติทางลาด (เรียกหลัง sgrid.dims)"""
    msp, k, P, E = c.msp, c.k, c.P, c.sgrid_E; n = 0
    dot = 'UD-DIM-DOT' if 'UD-DIM-DOT' in c.doc.blocks else None
    tick = c.doc.dimstyles.get(c.dimname).dxf.dimblk
    xs, ys, xe, ye = axes(c)
    gx = [g['coord'] for g in P.gx]; gy = [g['coord'] for g in P.gy]
    def dim(a, b, base, p0, horiz, ends):
        ov = {'dimsah': 1, 'dimblk1': ends[0], 'dimblk2': ends[1], 'dimexo': 0}
        if horiz: d = msp.add_linear_dim(base=(a, base), p1=(a, p0), p2=(b, p0), dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
        else: d = msp.add_linear_dim(base=(base, a), p1=(p0, a), p2=(p0, b), angle=90, dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
        d.render()
    endb = lambda v, edges: tick if v in edges else (dot or tick)
    top = E['top'] + 6.7 * k
    for a, b in zip(xs, xs[1:]): dim(a, b, top, E['top'], True, (endb(a, xe), endb(b, xe))); n += 1
    right = E['right'] + 9.1 * k
    for a, b in zip(ys, ys[1:]): dim(a, b, right, E['right'], False, (endb(a, ye), endb(b, ye))); n += 1
    left = E['left'] - 7.9 * k
    for a, b in ((ys[0], min(gy)), (max(gy), ys[-1])):
        if b - a > 1e-3: dim(a, b, left, E['left'], False, (endb(a, ye), endb(b, ye))); n += 1
    # เส้นแกน (ไม่ใช่กริด) HIDDEN สี 8
    A = {'layer': 'A-GRID', 'linetype': 'HIDDEN', 'color': 8, 'ltscale': AX_LTS * k}
    hb = [b for b in c.beams if abs(b['p'][1] - b['q'][1]) < TOL]; vb = [b for b in c.beams if abs(b['p'][0] - b['q'][0]) < TOL]
    for x in xs:
        if any(abs(x - g) < 1e-3 for g in gx): continue
        if x in xe: y0 = E['bottom']
        else:
            on = [min(b['p'][1], b['q'][1]) for b in vb if abs(b['p'][0] - x) < 1e-3]
            y0 = E['bottom'] if any(abs(v - min(gy)) < 1e-3 for v in on) else min(on) - 0.45
        msp.add_line((x, y0), (x, E['top']), dxfattribs=A)
    for y in ys:
        if any(abs(y - g) < 1e-3 for g in gy): continue
        if y in ye: x0 = E['left']
        else:
            on = [min(b['p'][0], b['q'][0]) for b in hb if abs(b['p'][1] - y) < 1e-3]
            x0 = E['left'] if any(abs(v - min(gx)) < 1e-3 for v in on) else min(on) - 0.45
        msp.add_line((x0, y), (E['right'], y), dxfattribs=A)
    # มิติทางลาด ใต้กล่อง 15.9 มม.
    if c.ramp_box:
        x0, y0, x1, y1 = c.ramp_box
        cuts = sorted({round(x0, 4), round(x1, 4)} | {round(v, 4) for s in slab_groups(c.m)[1] for v in (Polygon(s['polygon']).bounds[0], Polygon(s['polygon']).bounds[2])})
        for a, b in zip(cuts, cuts[1:]):
            d = msp.add_linear_dim(base=(a, y0 - 15.9 * k), p1=(a, y0), p2=(b, y0), dimstyle=c.dimname, dxfattribs={'layer': 'S-ANNO-DIMS'}); d.render(); n += 1
    c.info['axis_dims'] = n


def extent(m):
    rest, ramp, box = slab_groups(m)
    g = unary_union([Polygon(s['polygon']) for s in rest + ramp + box])
    bm, cols, _ = model(m)
    g = unary_union([g] + [b['geo'] for b in bm])
    return None if g.is_empty else g.bounds

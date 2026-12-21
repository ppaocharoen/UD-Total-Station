"""ผังอ้างอิงรหัสชิ้น REF.01–REF.04 (ก้อน 3 · 21 ธ.ค. 2569) — ดู refplan/__init__.py"""
import math, re
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union
from common.core import wipeout
from structural.common import stacks
from structural import found as s_found, beams as s_beams
from .place import Placer

SHEETS = {
    'REF.01': 'ผังอ้างอิงรหัส ฐานราก ตอม่อ เสา',
    'REF.02': 'ผังอ้างอิงรหัส คานคอดิน',
    'REF.03': 'ผังอ้างอิงรหัส ผืนพื้น',
    'REF.04': 'ผังอ้างอิงรหัส ผนัง',
}
TOL = 1e-3


def septic(o):
    return o.get('work') == 'septic'


def extent(m):
    """ขอบรูปเดียวกันทุกแผ่น (ซ้อนกันได้) = พื้น + คาน + ฐานราก + ผนัง ไม่รวมงานถังบำบัด"""
    g = [Polygon(s['polygon']) for s in m.get('slabs', []) if s.get('polygon') and not septic(s)]
    g += [b['geo'] for b in s_beams.model(m)[0]]
    g += [sbox(f['x'] - f['b'] / 2, f['y'] - f['d'] / 2, f['x'] + f['b'] / 2, f['y'] + f['d'] / 2) for f in s_found.footings(m)]
    g += [LineString(w['path']).buffer(w['t'] / 2) for w in m.get('walls', []) if len(w.get('path') or []) > 1 and w.get('t') and not septic(w)]
    u = unary_union(g)
    return None if u.is_empty else u.bounds


def placer(c, ext):
    k = c.k
    return Placer(c, (ext[0] - 24 * k, ext[1] - 24 * k, ext[2] + 24 * k, ext[3] + 24 * k))


def context_cols(c, color=8):
    """เสา/ตอม่อที่ระดับคาน เป็นสี่เหลี่ยมอ้างอิง (ไม่มีป้าย)"""
    _, cols, peds = s_beams.model(c.m)
    for q in cols + peds: c.L(list(q.exterior.coords)[:-1], 'S-COLS', close=True, color=color)
    return cols + peds


# ---------- REF.01 ฐานราก ตอม่อ เสา ----------
def ref01(c, P):
    m, k = c.m, c.k
    secs = {s['id']: s for s in m.get('sections', [])}
    st = stacks(m); fs = s_found.footings(m)
    for f in fs:
        x, y, hb, hd = f['x'], f['y'], f['b'] / 2, f['d'] / 2
        g = sbox(x - hb, y - hd, x + hb, y + hd)
        c.L(list(g.exterior.coords)[:-1], 'S-FNDN', close=True)
        P.hard.append(g.exterior.buffer(0.2 * k))
    n_col = 0
    for (x, y), s in sorted(st.items()):
        z0 = s[0][2]; sc = secs.get(z0['section'], {}); pb, pd = sc.get('b', 0.3) / 2, sc.get('h', 0.3) / 2
        ped = sbox(x - pb, y - pd, x + pb, y + pd)
        h = c.msp.add_hatch(color=8, dxfattribs={'layer': 'S-CONC-HATC'}); h.set_pattern_fill('ANSI31', color=8, scale=0.3 * c.scale / 50)
        h.paths.add_polyline_path(list(ped.exterior.coords)[:-1], is_closed=True)
        c.L(list(ped.exterior.coords)[:-1], 'S-COLS', close=True, color=3)
        for _, _, x_ in s[1:]:
            sc = secs.get(x_['section'], {}); cb, cd = sc.get('b', 0.2) / 2, sc.get('h', 0.2) / 2
            c.L([(x - cb, y - cd), (x + cb, y - cd), (x + cb, y + cd), (x - cb, y + cd)], 'S-COLS', close=True)
        P.hard.append(ped)
    # ป้ายฐานราก: ในฐาน ใต้ตอม่อ
    for f in fs:
        x, y, hd = f['x'], f['y'], f['d'] / 2
        lo = y - hd + (P.h + 2.2 * k)
        P.put([f['s']['id']], [(x, lo), (x, y + hd - P.h - 2.2 * k)], target=Point(x, y - hd))
    # ป้ายกองเสา: บน→ล่าง (เสา · เสาช่วงต่อ · ตอม่อ) นอกฐานด้านขวาบน/ซ้ายบน
    fb = {(round(f['x'], 3), round(f['y'], 3)): f for f in fs}
    for (x, y), s in sorted(st.items()):
        ids = [x_['id'] for _, _, x_ in reversed(s)]
        f = fb.get((round(x, 3), round(y, 3)))
        hb, hd = (f['b'] / 2, f['d'] / 2) if f else (0.15, 0.15)
        w, hh = P.size(ids)
        g = 1.5 * k
        cands = [(x + sx * (hb + g + w / 2), y + sy * (hd - hh / 2)) for sy in (1, -1) for sx in (1, -1)]
        cands += [(x + sx * (hb - w / 2), y + sy * (hd + g + hh / 2)) for sy in (1, -1) for sx in (1, -1)]
        P.put(ids, cands, target=Point(x, y)); n_col += 1
    c.info.update(footings=len(fs), col_stacks=n_col, col_ids=sum(len(s) for s in st.values()))


# ---------- REF.02 คานคอดิน ----------
def ref02(c, P):
    bm, cols, peds = s_beams.model(c.m)
    B = unary_union([b['geo'] for b in bm]); C = unary_union(cols + peds) if (cols or peds) else Polygon()
    for g in s_beams.polys(B.difference(C)):
        h = c.msp.add_hatch(color=252, dxfattribs={'layer': 'S-BEAM'}); h.set_solid_fill(color=252)
        h.paths.add_polyline_path(list(g.exterior.coords)[:-1], is_closed=True)
        for r in g.interiors: h.paths.add_polyline_path(list(r.coords)[:-1], is_closed=True)
    BC = B.union(C)
    edge = BC.boundary.difference(C.buffer(1e-4)) if not C.is_empty else BC.boundary
    for ln in getattr(edge, 'geoms', [edge]):
        if ln.length > 1e-4: c.L(list(ln.coords), 'S-BEAM')
    for q in cols + peds: c.L(list(q.exterior.coords)[:-1], 'S-COLS', close=True)
    P.hard.append(C)
    # รอยต่อชิ้น: ขีดสั้นขวางคานที่ปลายชิ้น (ไม่อยู่ในเสา) ให้เห็นว่าชิ้นหนึ่งจบตรงไหน
    ends = {}
    for b in bm:
        for p in (b['p'], b['q']): ends.setdefault((round(p[0], 3), round(p[1], 3)), []).append(b)
    for (x, y), lst in ends.items():
        if not C.is_empty and C.buffer(1e-3).contains(Point(x, y)): continue
        for b in lst:
            hz = abs(b['p'][1] - b['q'][1]) < TOL; w2 = b['b'] / 2
            c.L([(x, y - w2), (x, y + w2)] if hz else [(x - w2, y), (x + w2, y)], 'S-BEAM', color=7)
    # ป้าย: กลางชิ้น บนแนวคาน (ข้อความในแถบคาน) → ข้างคาน → เส้นชี้
    for b in sorted(bm, key=lambda b: math.dist(b['p'], b['q'])):
        hz = abs(b['p'][1] - b['q'][1]) < TOL
        a = LineString([b['p'], b['q']]); seg = a.difference(C) if not C.is_empty else a
        mid = (seg if seg.geom_type == 'LineString' else max(seg.geoms, key=lambda g: g.length)).interpolate(0.5, normalized=True)
        off = b['b'] / 2 + P.h / 2 + 1.3 * c.k
        cands = [(mid.x, mid.y)] + ([(mid.x, mid.y - off), (mid.x, mid.y + off)] if hz else [(mid.x + off, mid.y), (mid.x - off, mid.y)])
        P.put([b['x']['id']], cands, target=a, rot=0 if hz else 1)
    c.info.update(beams=len(bm))


# ---------- REF.03 ผืนพื้น ----------
def ref03(c, P):
    m, k = c.m, c.k
    bm, cols, peds = s_beams.model(m)
    for b in bm:   # คานคอดินจาง ๆ เป็นตัวอ้างอิง
        c.L(list(b['geo'].exterior.coords)[:-1], 'S-BEAM', close=True, color=9)
    sl = [s for s in m.get('slabs', []) if s.get('polygon') and not septic(s)]
    pg = {s['id']: Polygon(s['polygon']) for s in sl}
    for s in sorted(sl, key=lambda s: -pg[s['id']].area):
        c.L(s['polygon'], 'S-SLAB', close=True, color=5 if s.get('ramp') else 3, linetype='Continuous')
    # ซ้อนกัน (รางตื้นในพื้นห้อง · พื้นรองกล่องทางลาดใต้ทางลาด): ป้ายผืนใหญ่วางในส่วนที่ไม่มีผืนเล็กทับ
    for s in sorted(sl, key=lambda s: pg[s['id']].area):
        g = pg[s['id']]
        inner = [pg[o['id']] for o in sl if o is not s and pg[o['id']].area < g.area and g.buffer(1e-3).contains(pg[o['id']].buffer(-1e-3))]
        free = g.difference(unary_union(inner)) if inner else g
        free_in = free.buffer(-(P.h * 0.8 + 1.0 * k))
        cands = []
        for q in sorted(s_beams.polys(free_in), key=lambda q: -q.area):
            pt = q.representative_point() if q.area > 0 else q.centroid
            try:
                from shapely.ops import polylabel
                pt = polylabel(q, tolerance=0.01)
            except Exception: pass
            cands.append((pt.x, pt.y))
        w, hh = P.size([s['id']])
        wide = (g.bounds[2] - g.bounds[0]) < (g.bounds[3] - g.bounds[1]) and (g.bounds[2] - g.bounds[0]) < w + 2 * k
        tgt = free.representative_point() if not free.is_empty else g.representative_point()
        P.put([s['id']], cands, target=tgt, rot=1 if wide and cands else 0, soft=[q.buffer(0) for q in ()])
    c.info.update(slabs=len(sl), slabs_septic=sum(1 for s in m.get('slabs', []) if septic(s)))


# ---------- REF.04 ผนัง ----------
def _axis(w):
    p = w['path']; return LineString(p)


def wall_groups(m):
    """ผนังที่แนวเดียวกันซ้อนกัน (ฐานก่อ+บล็อกช่องลม · ผนัง+ระแนงบน · คันทางลาด+ผนังกันดิน) → 1 ป้าย เรียงล่าง→บน"""
    ws = [w for w in m.get('walls', []) if len(w.get('path') or []) > 1 and w.get('t') and not septic(w)]
    groups = []
    for w in sorted(ws, key=lambda w: (w.get('bottom', 0), w.get('top', 0))):
        a = _axis(w)
        for g in groups:
            b = _axis(g[0])
            if a.hausdorff_distance(b) < 0.08 and min(a.length, b.length) / max(a.length, b.length) > 0.75:
                g.append(w); break
        else: groups.append([w])
    return groups


def qty_alias(m):
    """ผนังที่หน้าคำนวณปริมาณไม่ได้คิดด้วยรหัสผนัง → ข้อความในวงเล็บ (Earth 22 ธ.ค. 2569 "เอาตามแนะนำ")
    - คิดผ่านรหัสผิว (finishes[].wall = ผนังนี้ และรหัสผิวอยู่ใน calc): ระแนง SL-B3 → RL-B3 · คัน K-R → WF-K-R-L/R
    - แผงที่มีแต่ช่องเปิด (ฉาก F-1 = ประตูห้องส้วม): "ประตู DR1" (นับเป็นชุดในแถวประตู ไม่มีสูตร)"""
    calc = {k for it in (m.get('quantities') or {}).get('items', []) for k in (it.get('calc') or {})}
    out = {}
    for w in m.get('walls', []):
        if w['id'] in calc: continue
        fs = [f['id'] for f in m.get('finishes', []) if f.get('wall') == w['id'] and f['id'] in calc]
        if fs:
            pre = {f.rsplit('-', 1)[0] for f in fs}
            out[w['id']] = (pre.pop() + '-' + '/'.join(f.rsplit('-', 1)[1] for f in fs)) if len(pre) == 1 and len(fs) > 1 else '/'.join(fs)
            continue
        op = sorted({o['type'] for o in m.get('openings', []) if o.get('wall') == w['id']})
        if op and w.get('kind') == 'other': out[w['id']] = 'ประตู ' + '/'.join(op)
    return out


def ref04(c, P):
    m, k = c.m, c.k
    cols = context_cols(c)
    P.hard += [q for q in cols]
    groups = wall_groups(m); alias = qty_alias(m)
    full, rest = [], []
    for g in groups:
        for w in g:
            poly = _axis(w).buffer(w['t'] / 2, cap_style=2, join_style=2)
            (full if w['kind'] in ('brick_mon', 'block', 'rc') and w['top'] - w['bottom'] >= 1.5 else rest).append((w, poly))
    for w, poly in full:
        h = c.msp.add_hatch(color=252, dxfattribs={'layer': 'S-WALL'}); h.set_solid_fill(color=252)
        h.paths.add_polyline_path(list(poly.exterior.coords)[:-1], is_closed=True)
        c.L(list(poly.exterior.coords)[:-1], 'S-WALL', close=True)
    for w, poly in rest:   # ผนังเตี้ย / ผนังกันดิน / แผงระแนง ฉากกั้น: เส้นอย่างเดียว (ผนังใต้ผิวพื้น = เส้นประ)
        A = dict(color=8, linetype='HIDDEN2', ltscale=6 * k) if w.get('top', 1) <= 0.15 and w['kind'] == 'rc' else dict(color=1)
        c.L(list(poly.exterior.coords)[:-1], 'S-WALL', close=True, **A)
    P.hard += [poly for _, poly in full + rest]
    for g in sorted(groups, key=lambda g: _axis(g[0]).length):
        a = _axis(g[0]); t = max(w['t'] for w in g)
        txt = ' / '.join(w['id'] + (f' ({alias[w["id"]]})' if w['id'] in alias else '') for w in g)
        p0, p1 = a.coords[0], a.coords[-1]
        hz = abs(p1[0] - p0[0]) >= abs(p1[1] - p0[1])
        off = t / 2 + P.h * 0.5 + 0.9 * k
        cands = []
        if P.size([txt])[0] > a.length * 1.1: fs = ()     # ป้ายยาวกว่าผนัง → ชิดผนังแล้วไม่รู้ว่าของชิ้นไหน: ใช้เส้นชี้
        else: fs = (0.5, 0.35, 0.65, 0.2, 0.8)
        for f in fs:
            q = a.interpolate(f, normalized=True)
            cands += [(q.x, q.y - off), (q.x, q.y + off)] if hz else [(q.x + off, q.y), (q.x - off, q.y)]
        P.put([txt], cands, target=a, rot=0 if hz else 1)
    c.info.update(walls=sum(len(g) for g in groups), wall_labels=len(groups), qty_alias=alias,
                  walls_septic=sum(1 for w in m.get('walls', []) if septic(w)))


DRAW = {'REF.01': ref01, 'REF.02': ref02, 'REF.03': ref03, 'REF.04': ref04}


def note(c, P, sheet_no):
    """หมายเหตุมุมล่างซ้ายของรูป"""
    k = c.k; m = c.m
    lines = ['หมายเหตุ: รหัสในผังนี้ = รหัสชิ้นในรายการคำนวณปริมาณงาน (ใช้ไล่กลับว่าปริมาณมาจากชิ้นไหน)']
    sep = sorted({o['id'] for key in ('walls', 'slabs') for o in m.get(key, []) if septic(o)})
    if sheet_no in ('REF.03', 'REF.04') and sep: lines.append('งานถังบำบัด (' + ' '.join(sep) + ') ไม่อยู่ในผังนี้ ดูตำแหน่งในแบบสุขาภิบาล')
    if sheet_no == 'REF.01': lines.append('ป้ายกองเสาเรียงบนลงล่าง: เสา · เสาช่วงต่อใต้พื้น (…j) · ตอม่อ (PD-)')
    if sheet_no == 'REF.04':
        lines.append('ผนังแนวเดียวกันที่ซ้อนกันเขียนป้ายเดียว เรียงล่าง / บน · พื้นทึบ = ผนังเต็มความสูง · เส้นอย่างเดียว = ผนังเตี้ย แผง ฉากกั้น · เส้นประ = ผนังกันดินใต้ผิวพื้น')
        lines.append('(วงเล็บ) = รหัสที่ใช้ในรายการคำนวณปริมาณแทนรหัสผนัง (ระแนง แผงเหล็ก ผิวคันทางลาด) · ประตู = นับเป็นชุดในแถวประตู')
    L = c.lay; x0 = L['ox'] + 12 * k; y = L['oy'] + (25.5 + 4.0 * (len(lines) - 1)) * k
    for i, t in enumerate(lines):
        e = c.T(t, (x0, y - i * 4.0 * k), h=2.0 * k, layer='S-ANNO-TEXT', align='MIDDLE_LEFT', style=f'1-{c.scale}'); e.dxf.color = 7

"""แปลนระบบสุขาภิบาล: SN.2.01 น้ำเสีย (soil + waste + ถังบำบัด) · SN.2.02 น้ำดี (cw + ถังเก็บน้ำ ปั๊ม ประตูน้ำ จุดจ่ายน้ำ)

ท่อวาดตามโมเดล (mep.plumbing.pipes ฉายลงแปลน — Earth 21 ธ.ค. 2569) · ลักษณะเส้น/สัญลักษณ์/ปากกาตามต้นฉบับ ท12
- ท่อ 4" เส้นกว้าง 0.03 ม. สี 5 · ท่อ ≤ 3" เส้นประ สี 4 (รวมท่อโสโครก 2" จากโถปัสสาวะ) · จุดท่อดิ่ง = วงกลม r 0.05 / 0.025
- ลูกศรทิศน้ำกลางช่วง (pts เรียงจากสุขภัณฑ์ → ปลายน้ำ) · ท่อต่างระบบตัดกัน = ท่อเล็กโค้งข้าม r 0.125 · จุดลดขนาด = สามเหลี่ยม
- ท่อดิ่งล้วนที่ปลายล่างอยู่เหนือพื้น (ท่อทิ้งอ่างลงพื้น) ไม่เขียน
- ป้ายท่อ: แนวตรงต่อเนื่องยาว ≥ 0.9 ม. ละ 1 ป้าย (ยาวเกิน 6 ม. เพิ่ม) · แนวขนานชิดกันขนาดเดียวกันรวมป้ายเดียว · หาที่ว่างเอง ไม่ทับของอื่น
- drawing.sanitary (แก้ต่อโครงการ): notes [ข้อความ] · labels {ปิด: [ข้อความป้ายที่ไม่เขียน]}"""
import math, re
from collections import defaultdict
from shapely.geometry import LineString, Point, Polygon, box, MultiLineString
from shapely.ops import unary_union, linemerge
from common.core import text_w, wipeout, LINE_PITCH

TH = 2.0                              # มม.
BIG = 3.0                             # นิ้ว: เกินนี้ = เส้นหนา


def inch(d):
    s = re.sub(r'["”]', '', str(d)).strip(); a = 0.0
    for p in s.split():
        n = p.split('/'); a += float(n[0]) / float(n[1]) if len(n) == 2 else float(p)
    return a


def flat(pts):
    """ฉายลงแปลน ตัดจุดซ้ำ"""
    out = []
    for q in pts:
        p = (round(q[0], 4), round(q[1], 4))
        if not out or math.dist(out[-1], p) > 1e-3: out.append(p)
    return out


def pipes(m, systems):
    out = []
    lv = min([f['xyz'][2] for f in m['mep']['plumbing'].get('fixtures', []) if f['type'] in ('WC', 'FD')] or [0.0])
    for q in m['mep']['plumbing'].get('pipes', []):
        if q['system'] not in systems: continue
        xy = flat(q['pts'])
        drop = any(math.dist(a[:2], b[:2]) < 1e-3 and abs(a[2] - b[2]) > 0.05 for a, b in zip(q['pts'], q['pts'][1:]))
        if len(xy) < 2 and min(p[2] for p in q['pts']) > lv - 0.2: continue   # ทิ้งลงพื้นเหนือพื้น ไม่ใช่ท่อใต้พื้น
        out.append(dict(q, xy=xy, inch=inch(q['dia']), drop=drop))
    return out


def under(q):
    """ช่วงท่อใต้พื้นของท่อระบาย (หลังจุดท่อดิ่งสุดท้าย) — ช่วงหักเข้าผนัง/ลงข้างคานไม่เขียน เขียนเป็นวงกลมที่ท่อดิ่ง"""
    p = q['pts']; i = 0
    for n, (a, b) in enumerate(zip(p, p[1:])):
        if math.dist(a[:2], b[:2]) < 1e-3 and a[2] - b[2] > 0.05: i = n + 1
    return flat(p[i:]), (p[i][:2] if i else None)


# ---------------- เส้นท่อ ----------------
def arrow(c, tip, u, col):
    """ลูกศรทิศน้ำ (LEADER Specdot 0.06 ม.: ก้าน 0.127 หัวสองขีด)"""
    x, y = tip; ux, uy = u; s = 0.06 * c.scale / 50
    for v in (0.75, -0.75): c.msp.add_line((x, y), (x - s * ux - s * v * -uy, y - s * uy - s * v * ux), dxfattribs={'layer': 'SN-FLOW', 'color': col})
    for v in (0.55, -0.55): c.msp.add_line((x - s * .18 * ux, y - s * .18 * uy), (x - s * 1.12 * ux - s * v * -uy, y - s * 1.12 * uy - s * v * ux), dxfattribs={'layer': 'SN-FLOW', 'color': col})
    c.msp.add_line((x, y), (x - 0.127 * c.scale / 50 * ux, y - 0.127 * c.scale / 50 * uy), dxfattribs={'layer': 'SN-FLOW', 'color': col})


def draw_drain(c, ps):
    msp = c.msp; f = c.scale / 50; lts = 0.8 * f
    geo = []
    for q in ps:
        q['big'] = q['inch'] > BIG
        if q['at'] is None and q['drop']: q['at'] = q['xy'][0]
    big = unary_union([LineString(q['line']) for q in ps if q['big'] and len(q['line']) > 1] or [Point(1e6, 1e6)])
    small_other = [q for q in ps if not q['big'] and len(q['line']) > 1]
    n_hop = 0
    for q in ps:
        L = q['line']; col = 5 if q['big'] else 4
        lay = 'SN-SW' if q['big'] else 'SN-WW'
        if q['at'] is not None: msp.add_circle(q['at'], (0.05 if q['big'] else 0.025) * f, dxfattribs={'layer': lay, 'color': col, 'linetype': 'Continuous'})
        if len(L) < 2: continue
        if q['big']:
            c.L(L, lay, const_width=0.03 * f); geo.append(LineString(L).buffer(0.03)); continue
        ln = LineString(L); hops = []                 # ท่อเล็กโค้งข้ามท่ออื่นที่ตัดกัน (ไม่ใช่จุดบรรจบ)
        others = [big] + [LineString(o['line']) for o in small_other if o['system'] != q['system'] and q['system'] == 'waste']
        for o in others:
            x = ln.intersection(o)
            for p in getattr(x, 'geoms', [x]):
                if p.is_empty or p.geom_type != 'Point' or min(p.distance(Point(v)) for v in L) < 0.16 * f + 0.0: continue
                hops.append(ln.project(p))
        r = 0.125 * f; cur = 0.0; segs = []
        for d in sorted(hops):
            segs.append((cur, d - r)); a, b = ln.interpolate(d - r), ln.interpolate(d + r)
            msp.add_lwpolyline([(a.x, a.y, 0, 0, 1.0), (b.x, b.y, 0, 0, 0)], dxfattribs={'layer': lay, 'ltscale': 0.5 * f}); cur = d + r; n_hop += 1
        segs.append((cur, ln.length))
        from shapely.ops import substring
        for a, b in segs:
            if b - a > 1e-3: msp.add_lwpolyline(list(substring(ln, a, b).coords), dxfattribs={'layer': lay, 'ltscale': lts, 'flags': 128})
        geo.append(ln.buffer(0.03))
    # ลูกศรทิศน้ำ: ช่วงตรง ≥ 0.35 ม. · ระยะห่าง ~1.4 ม. · จุดบรรจบแบ่งช่วง
    n = 0
    joints = [Point(q['line'][-1]) for q in ps if len(q['line']) > 1]
    for q in ps:
        for a, b in zip(q['line'], q['line'][1:]):
            Ls = math.dist(a, b); u = ((b[0] - a[0]) / Ls, (b[1] - a[1]) / Ls); sg = LineString([a, b])
            cuts = sorted({0.0, Ls} | {round(sg.project(j), 3) for j in joints if sg.distance(j) < 0.02 and 0.2 < sg.project(j) < Ls - 0.2})
            for s0, s1 in zip(cuts, cuts[1:]):
                if s1 - s0 < 0.35: continue
                m_ = max(1, int((s1 - s0) // 1.6))
                for i in range(m_):
                    t = s0 + (s1 - s0) * (i + 1) / (m_ + 1) + 0.06 * f
                    if s1 - s0 < 0.7: t = s0 + (s1 - s0) * 0.5 + 0.06 * f
                    arrow(c, (a[0] + u[0] * t, a[1] + u[1] * t), u, 6 if q['big'] else 4); n += 1
    # จุดลดขนาด (ท่อเล็กเข้าต้นท่อใหญ่)
    for q in small_other:
        if q['system'] == 'soil' and Point(q['line'][-1]).distance(big) < 0.03 and len(q['line']) > 1:
            (x0, y0), (x1, y1) = q['line'][-2:]; Ls = math.dist((x0, y0), (x1, y1)); u = ((x1 - x0) / Ls, (y1 - y0) / Ls)
            tx, ty = x1 - 0.12 * f * u[0], y1 - 0.12 * f * u[1]; h = 0.0375 * f; w = 0.079 * f
            bx, by = tx - w * u[0], ty - w * u[1]
            c.L([(bx - h * -u[1], by - h * u[0]), (tx, ty), (bx + h * -u[1], by + h * u[0])], 'SN-FLOW', close=True, color=7)
            c.L([(tx - h * -u[1], ty - h * u[0]), (tx + h * -u[1], ty + h * u[0])], 'SN-FLOW', color=7)
    c.info.update(arrows=n, hops=n_hop)
    return unary_union(geo)


def brk(c, at, u):
    """ปลายท่อต่อออกนอกแบบ: เส้นตัวเอสขวางท่อ (SPLINE ต้นฉบับกว้าง 0.377 สูง 0.116)"""
    f = c.scale / 50; n = (-u[1], u[0]); w = 0.188 * f
    a = (at[0] - n[0] * w, at[1] - n[1] * w); b = (at[0] + n[0] * w, at[1] + n[1] * w)
    c.msp.add_lwpolyline([(*a, 0, 0, 0.42), (*at, 0, 0, -0.42), (*b, 0, 0, 0)], dxfattribs={'layer': 'SN-FIXT', 'color': 15})


def outlets(ps):
    """ปลายท่อที่ไม่บรรจบท่ออื่นและไม่เข้าถัง → [(จุด, ทิศ, ท่อ)]"""
    out = []
    for q in ps:
        L = q['line']
        if len(L) < 2 or q.get('flex_end'): continue
        e = Point(L[-1])
        if any(o is not q and len(o['line']) > 1 and LineString(o['line']).distance(e) < 0.03 for o in ps): continue
        a, b = L[-2:]; d = math.dist(a, b); out.append((b, ((b[0] - a[0]) / d, (b[1] - a[1]) / d), q))
    return out


# ---------------- อุปกรณ์ ----------------
def septic(c, ps):
    geo = []
    for e in c.m['mep']['plumbing'].get('equipment', []):
        if e['kind'] != 'septic_tank': continue
        x, y = e['xyz'][:2]; D = e['dims'][0]
        near = [p for q in ps for p in (q['line'][0], q['line'][-1]) if len(q['line']) > 1 and math.dist(p, (x, y)) < D]
        vert = sum(abs(p[1] - y) > abs(p[0] - x) for p in near) > len(near) / 2
        c.msp.add_blockref('UD-SN-SEPTIC', (x, y), dxfattribs={'layer': 'SN-TANK', 'xscale': D, 'yscale': D, 'rotation': 90 if vert else 0})
        pit = e.get('pit') or {}; a, b = (pit.get('a', 1.7)) / 2, (pit.get('b', 1.7)) / 2
        c.L([(x - a, y - b), (x + a, y - b), (x + a, y + b), (x - a, y + b)], 'SN-TANK', close=True, linetype='HIDDEN', ltscale=c.scale / 100)
        geo.append(box(x - a, y - b, x + a, y + b)); e['_box'] = geo[-1]
    return unary_union(geo) if geo else Polygon()


def valve(c, at, u, col=7, s=1.0):
    f = c.scale / 50 * s; n = (-u[1], u[0]); P = lambda a, b: (at[0] + a * f * u[0] + b * f * n[0], at[1] + a * f * u[1] + b * f * n[1])
    for q in ([P(-.1, .057), P(-.1, -.057), P(0, 0)], [P(.1, .057), P(.1, -.057), P(0, 0)]): c.L(q, 'SN-FIXT', close=True, color=col, linetype='Continuous')
    for x in (-.148, .148): c.L([P(x, -.035), P(x, .035)], 'SN-FIXT', color=col)


def pump(c, at, s=1.0, col=(7, 15)):
    f = c.scale / 50 * s; r = 0.215 * f; x, y = at
    c.L([(x - r, y - r), (x + r, y - r), (x + r, y + r), (x - r, y + r)], 'SN-FIXT', close=True, color=col[0])
    c.msp.add_circle(at, r, dxfattribs={'layer': 'SN-FIXT', 'color': col[1]})
    c.T('PUMP', at, h=0.09 * f, layer='SN-FIXT').dxf.color = 15


def tap(c, at, u):
    """จุดจ่ายน้ำ (บล็อก hhhh ต้นฉบับ) ที่ผิวผนัง หันตาม u"""
    f = c.scale / 50; n = (-u[1], u[0]); P = lambda a, b: (at[0] + a * f * u[0] + b * f * n[0], at[1] + a * f * u[1] + b * f * n[1])
    A = dict(layer='SN-FIXT')
    c.msp.add_circle(P(.033, 0), .032 * f, dxfattribs=dict(A, linetype='Continuous'))
    c.L([P(.065, 0), P(.161, 0)], 'SN-FIXT'); c.L([P(.085, -.016), P(.085, .016)], 'SN-FIXT')
    for s in (-.05, .05): c.L([P(.017, s), P(.049, s)], 'SN-FIXT')
    return box(*unary_union([Point(P(0, 0)), Point(P(.161, 0))]).buffer(.05 * f).bounds)


def draw_cw(c, ps, mask=None):
    """ท่อน้ำดี + จุดจ่าย: เส้นซ้อนกันในแปลนรวมเป็นเส้นเดียว · จุดจ่าย = ปลายท่อ 1/2 นิ้ว"""
    msp = c.msp; f = c.scale / 50; geo = []; segs = []
    for q in ps:
        q['line'] = q['xy']
        if len(q['xy']) < 2: continue
        segs += [LineString([a, b]) for a, b in zip(q['xy'], q['xy'][1:])]
    u = unary_union(segs)
    if mask is not None and not mask.is_empty: u = u.difference(mask)
    u = linemerge(u) if u.geom_type == 'MultiLineString' else u
    for g in getattr(u, 'geoms', [u]):
        msp.add_lwpolyline(list(g.coords), dxfattribs={'layer': 'SN-CW', 'ltscale': (0.3 if g.length > 0.4 else 0.2) * f, 'flags': 128}); geo.append(g.buffer(0.03))
    n = 0
    for q in ps:
        if not q.get('serves') or q['inch'] >= 1 or len(q['xy']) < 2: continue
        a, b = q['xy'][-2:]; d = math.dist(a, b); geo.append(tap(c, b, ((b[0] - a[0]) / d, (b[1] - a[1]) / d))); n += 1
    c.info['taps'] = n
    return unary_union(geo)


def cw_equip(c, ps):
    geo = []; lines = [LineString(q['xy']) for q in ps if len(q['xy']) > 1]
    pm = None
    for e in c.m['mep']['plumbing'].get('equipment', []):
        x, y = e['xyz'][:2]; k_ = e['kind']
        if k_ == 'water_tank':
            D = e['dims'][0]; c.msp.add_blockref('UD-SN-TANK', (x, y), dxfattribs={'layer': 'SN-TANK', 'xscale': D, 'yscale': D})
            e['_box'] = Point(x, y).buffer(D / 2)
        elif k_ == 'pump': pump(c, (x, y)); e['_box'] = box(x - .22, y - .22, x + .22, y + .22); pm = e
        elif k_ == 'gate_valve':
            ln = min(lines, key=lambda l: l.distance(Point(x, y))); s = ln.project(Point(x, y)); a, b = ln.interpolate(max(s - .05, 0)), ln.interpolate(min(s + .05, ln.length)); d = a.distance(b) or 1
            valve(c, (x, y), ((b.x - a.x) / d, (b.y - a.y) / d)); e['_box'] = Point(x, y).buffer(.15)
        else: continue
        geo.append(e['_box'])
    # ข้อลดก่อนเข้าปั๊ม (ท่อใหญ่ต่อเข้าปั๊ม)
    for q in ps:
        if pm and q['inch'] >= 1.5 and len(q['xy']) > 1:
            b = min((q['xy'][0], q['xy'][-1]), key=lambda p: math.dist(p, pm['xyz'][:2])); a = q['xy'][0] if b == q['xy'][-1] else q['xy'][-1]
            d = math.dist(a, b); u = ((b[0] - a[0]) / d, (b[1] - a[1]) / d); f = c.scale / 50
            t = (b[0] - u[0] * .50 * f, b[1] - u[1] * .50 * f); w, h = .079 * f, .0375 * f
            c.L([(t[0] - w * u[0] - h * -u[1], t[1] - w * u[1] - h * u[0]), t, (t[0] - w * u[0] + h * -u[1], t[1] - w * u[1] + h * u[0])], 'SN-FIXT', close=True)
            c.L([(t[0] - h * -u[1], t[1] - h * u[0]), (t[0] + h * -u[1], t[1] + h * u[0])], 'SN-FIXT')
    return unary_union(geo) if geo else Polygon()


# ---------------- ป้าย ----------------
def runs(ps):
    """แนวตรงต่อเนื่องของท่อระบบ/ขนาดเดียวกัน [(system, dia, LineString)] ยาว ≥ 0.9 ม. (แนวขนานใกล้กัน ≤ 1.0 ม. ที่ทับช่วงกัน ≥ 70% รวมเป็นแนวเดียว)"""
    grp = defaultdict(list)
    for q in ps:
        for a, b in zip(q['line'], q['line'][1:]): grp[(q['system'], q['dia'])].append((a, b))
    out = []
    for (sy, dia), sg in grp.items():
        ln = defaultdict(list)
        for a, b in sg:
            if math.dist(a, b) < 0.05: continue
            if abs(a[1] - b[1]) < 0.02: ln[('h', round(a[1], 2))].append((min(a[0], b[0]), max(a[0], b[0])))
            elif abs(a[0] - b[0]) < 0.02: ln[('v', round(a[0], 2))].append((min(a[1], b[1]), max(a[1], b[1])))
        R = []
        for (o, v), iv in ln.items():
            iv.sort(); cur = list(iv[0]); acc = []
            for a, b in iv[1:]:
                if a <= cur[1] + 0.35: cur[1] = max(cur[1], b)
                else: acc.append(cur); cur = [a, b]
            acc.append(cur); R += [(o, v, a, b) for a, b in acc if b - a >= 0.9]
        R.sort(key=lambda r: r[2] - r[3]); keep = []
        for r in R:
            if any(o == r[0] and abs(v - r[1]) <= 1.0 and min(b, r[3]) - max(a, r[2]) >= 0.7 * (r[3] - r[2]) and (r[3] - r[2]) < 1.3 for o, v, a, b in keep): continue
            keep.append(r)
        out += [(sy, dia) + r for r in keep]
    return out


class Placer:
    """วางข้อความ + เส้นชี้ในที่ว่าง: คะแนน = ระยะ + ทับผนัง/สุขภัณฑ์/ท่อของเส้นชี้ · ข้อความห้ามทับของแข็ง"""
    def __init__(self, c, hard, soft, zone):
        self.c, self.hard, self.soft, self.zone, self.txt = c, [hard], soft, zone, []
        self.boxes = Polygon(); self.leads = []

    def put(self, lines, tips, h=TH, side=None, dist=(4, 6, 8, 10, 13, 16, 20), head='dot', own=None, run=2.5, slant=False, below=None, col=2):
        k = self.c.k; pitch = LINE_PITCH * h; w = max(text_w(t, h * k) for t in lines) * 1.06; H = (h * 1.25 + (len(lines) - 1) * pitch)
        hard = unary_union(self.hard + self.txt); best = None
        for tip, nrms in tips:
            for (nx, ny) in nrms:
                for d in dist:
                    for sg in (1, -1):
                        if nx and sg != (1 if nx > 0 else -1): continue
                        if ny: el = (tip[0] + (0.28 * d * k * sg if slant else 0), tip[1] + ny * d * k); pts = [tip, el, (el[0] + sg * run * k, el[1])]
                        else: pts = [tip, (tip[0] + nx * d * k, tip[1])]; el = pts[-1]
                        ex, ey = pts[-1]; x0 = ex + sg * 0.8 * k if sg > 0 else ex - 0.8 * k - w
                        b = box(x0, ey - (len(lines) - 1) * pitch * k - 1.4 * k, x0 + w, ey + h * 1.6 * k)
                        if not self.zone.contains(b) or b.buffer(0.5 * k).intersects(hard): continue
                        L = LineString(pts); s = d + 0.3 * L.length / k * 0
                        if any(L.intersects(t) for t in self.txt) or any(b.intersects(q) for q in self.leads): continue
                        x = L.intersection(self.soft); s += 1.2 * x.length / k
                        for g in self.leads: s += 25 * L.intersects(g)
                        if own is not None: s += 9 * (0 if L.intersection(own).is_empty else len(getattr(L.intersection(own.difference(Point(tip).buffer(1.2 * k))), 'geoms', [1])) if not L.intersection(own.difference(Point(tip).buffer(1.2 * k))).is_empty else 0)
                        if below is not None and b.intersects(below): s += 6
                        if best is None or s < best[0]: best = (s, pts, b, sg, x0)
        if best is None: self.c.info.setdefault('no_room', []).append(lines[0]); return None
        s, pts, b, sg, x0 = best
        self.c.L(pts, 'SN-ANNO-LEAD', linetype='Continuous')
        if head == 'dot':
            r = 0.38 * k; x, y = pts[0]; q = self.c.msp.add_hatch(color=1, dxfattribs={'layer': 'SN-ANNO-LEAD'}); q.paths.add_polyline_path([(x - r, y - r), (x + r, y - r), (x + r, y + r), (x - r, y + r)], is_closed=True)
        else:
            (x, y), (x2, y2) = pts[:2]; d = math.dist(pts[0], pts[1]); u = ((x - x2) / d, (y - y2) / d); s_ = 2.0 * k
            for v in (.5, -.5): self.c.L([(x, y), (x - s_ * u[0] - s_ * v * -u[1], y - s_ * u[1] - s_ * v * u[0])], 'SN-ANNO-LEAD', linetype='Continuous')
        for i, t in enumerate(lines):
            e = self.c.T(t, (x0 if sg > 0 else x0 + w, pts[-1][1] - 0.7 * k - i * pitch * k), h=h * k, layer='SN-ANNO-TEXT', align='BOTTOM_LEFT' if sg > 0 else 'BOTTOM_RIGHT')
            e.dxf.color = col
        self.txt.append(b); self.leads.append(LineString(pts)); return b


SYS = {'soil': 'S', 'waste': 'W', 'cw': 'CW'}


def pipe_labels(c, P, ps, own):
    n = 0; cut = ((c.m.get('drawing') or {}).get('sanitary') or {}).get('no_labels') or []
    for sy, dia, o, v, a, b in sorted(runs(ps), key=lambda r: (-(r[5] - r[4]))):
        t = f'({SYS[sy]}) PVC Ø{inch_txt(dia)}' if sy != 'cw' else f'ท่อน้ำดี (CW) PVC Ø{inch_txt(dia)}'
        if t in cut: continue
        m_ = 1 + int((b - a) // 6.0)
        for i in range(m_):
            lo, hi = a + (b - a) * i / m_, a + (b - a) * (i + 1) / m_
            tips = []
            for fr in (.5, .35, .65, .22, .78, .12, .88, .17, .05, .95):
                s = lo + (hi - lo) * fr
                tips.append(((s, v), [(0, 1), (0, -1)]) if o == 'h' else ((v, s), [(1, 0), (-1, 0)]))
            ok = P.put([t], tips, own=own)
            if ok is None and sy == 'cw': c.info['no_room'].pop(); ok = P.put([f'CW Ø{inch_txt(dia)}'], tips, own=own)   # ที่ไม่พอ → ป้ายย่อ
            n += ok is not None
    c.info['pipe_labels'] = n


def inch_txt(d): return re.sub(r'["”\s]+$', '', str(d)) + '"'


# ---------------- ตารางสัญลักษณ์ ----------------
TW, C1 = 84.0, 18.1                 # กว้างตาราง · คอลัมน์สัญลักษณ์ (มม. · ต้นฉบับ 4.2 × 5.91 ม. ที่ 1:50)
R_HEAD, R_SUB, R1, R2, R3 = 9.9, 8.3, 8.34, 16.7, 16.7


def brand(e):
    r = re.search(r'ยี่ห้อ\s*(.+?หรือเทียบเท่า)', e.get('note') or '')
    return ('ยี่ห้อ ' + re.sub(r'\s*,\s*', ', ', r.group(1))) if r else None


def legend_rows(m):
    p = m['mep']['plumbing']; ps = p.get('pipes', []); eq = p.get('equipment', []); rows = []
    d = lambda sy, f: sorted({inch_txt(q['dia']) for q in ps if q['system'] in sy and f(inch(q['dia']))}, key=lambda s: -inch(s))
    if any(q['system'] == 'cw' for q in ps):
        br = d(('cw',), lambda i: i < 1); rows.append(('cw', [f'ท่อน้ำประปา PVC Ø1"' + (f' , ต่อเข้าสุขภัณฑ์ Ø{br[0]}' if br else '')]))
    sm = d(('waste',), lambda i: i <= BIG); lg = d(('soil',), lambda i: i > BIG)
    if sm: rows.append(('w', [f'ท่อระบายน้ำทิ้ง PVC Ø{sm[0]}']))
    if lg: rows.append(('s', [f'ท่อโสโครก PVC Ø{lg[0]}']))
    g = [e for e in eq if e['kind'] == 'gate_valve']
    if g: rows.append(('v', [f'ประตูน้ำ ขนาด {inch_txt(g[0]["size"])}']))
    for k_, nm in (('septic_tank', 'ถังบำบัดน้ำเสีย'), ('water_tank', 'ถังเก็บน้ำ'), ('pump', 'ปั๊มน้ำ')):
        e = next((x for x in eq if x['kind'] == k_), None)
        if e:
            sz = e['size'].split(' รุ่น')[0]
            rows.append((k_, [f'{nm}{"" if nm == "ปั๊มน้ำ" else " "}{sz}'] + ([brand(e)] if brand(e) else [])))
    return rows


def legend(c, ybot):
    k = c.k; T = c.T; L = c.lay; x1 = L['fr']; x0 = x1 - TW * k; xm = x0 + C1 * k; f = c.scale / 50
    rows = legend_rows(c.m); H = [R1 if s in ('cw', 'w', 's', 'v') else R2 for s, _ in rows]
    ytop = ybot + (R_HEAD + R_SUB + sum(H)) * k; y = ytop
    wipeout(c.msp, [(x0, ybot), (x1, ybot), (x1, ytop), (x0, ytop)], 'SN-ANNO-TABL')
    c.L([(x0, ybot), (x1, ybot), (x1, ytop), (x0, ytop)], 'SN-ANNO-TABL', close=True, color=2)
    T('รายการประกอบแบบสุขาภิบาล', ((x0 + x1) / 2, y - R_HEAD / 2 * k), h=3.0 * k, layer='SN-ANNO-TABL').dxf.color = 3; y -= R_HEAD * k
    c.L([(x0, y), (x1, y)], 'SN-ANNO-TABL'); c.L([(xm, y), (xm, ybot)], 'SN-ANNO-TABL')
    T('สัญลักษณ์', ((x0 + xm) / 2, y - R_SUB / 2 * k), layer='SN-ANNO-TABL').dxf.color = 7
    T('รายละเอียด', ((xm + x1) / 2, y - R_SUB / 2 * k), layer='SN-ANNO-TABL').dxf.color = 7; y -= R_SUB * k
    for (s, tx), h in zip(rows, H):
        c.L([(x0, y), (x1, y)], 'SN-ANNO-TABL'); cy = y - h / 2 * k; cx = (x0 + xm) / 2; a, b = x0 + 1.3 * k, xm - 1.3 * k
        if s == 'cw': c.L([(a, cy - 1.0 * k), (b, cy - 1.0 * k)], 'SN-CW', ltscale=0.3 * f); T('CW Ø1"', (cx, cy + 1.2 * k), h=1.6 * k, layer='SN-ANNO-TABL').dxf.color = 2
        if s == 'w': c.L([(a, cy - 1.0 * k), (b, cy - 1.0 * k)], 'SN-WW', ltscale=0.8 * f); T('W ' + tx[0].split()[-1], (cx, cy + 1.2 * k), h=1.6 * k, layer='SN-ANNO-TABL').dxf.color = 2
        if s == 's': c.L([(a, cy - 1.0 * k), (b, cy - 1.0 * k)], 'SN-SW', const_width=0.03 * f); T('S ' + tx[0].split()[-1], (cx, cy + 1.2 * k), h=1.6 * k, layer='SN-ANNO-TABL').dxf.color = 2
        if s == 'v':
            c.L([(a, cy), (cx - .148 * f, cy)], 'SN-CW', ltscale=0.3 * f); c.L([(cx + .148 * f, cy), (b, cy)], 'SN-CW', ltscale=0.3 * f); valve(c, (cx, cy), (1, 0))
        if s == 'septic_tank': c.msp.add_blockref('UD-SN-SEPTIC', (cx, cy), dxfattribs={'layer': 'SN-TANK', 'xscale': 10 * k, 'yscale': 10 * k}); c.L([(cx - 5.7 * k, cy - 5.7 * k), (cx + 5.7 * k, cy - 5.7 * k), (cx + 5.7 * k, cy + 5.7 * k), (cx - 5.7 * k, cy + 5.7 * k)], 'SN-TANK', close=True)
        if s == 'water_tank': c.msp.add_blockref('UD-SN-TANK', (cx, cy), dxfattribs={'layer': 'SN-TANK', 'xscale': 10 * k, 'yscale': 10 * k})
        if s == 'pump':
            pump(c, (cx, cy), s=0.5)
            for sg in (-1, 1): c.L([(cx + sg * .1075 * f, cy), (cx + sg * (C1 / 2 - 1.3) * k, cy)], 'SN-CW', ltscale=0.15 * f); valve(c, (cx + sg * 4.8 * k, cy), (1, 0), s=0.5)
        n = len(tx); ph = LINE_PITCH * TH * k
        for i, t in enumerate(tx):
            e = T(t, (xm + 2.0 * k, cy + (n - 1) / 2 * ph - i * ph), layer='SN-ANNO-TABL', align='MIDDLE_LEFT'); e.dxf.color = 2
            w = text_w(t, TH * k)
            if w > (x1 - xm) - 4 * k: e.dxf.width = max(0.8, ((x1 - xm) - 4 * k) / w)
        y -= h * k
    c.info['legend'] = [s for s, _ in rows]
    return box(x0, ybot, x1, ytop)


NOTE = ['ตำแหน่งของอาคารห้องน้ำ ถังน้ำดี ถังบำบัด ท่อระบายน้ำ', 'สามารถปรับเปลี่ยนได้ตามความเหมาะสมตามสภาพหน้างานจริง']


def note(c, xr):
    k = c.k; ls = ((c.m.get('drawing') or {}).get('sanitary') or {}).get('notes') or NOTE
    w = max(text_w(t, TH * k) for t in ls); x = xr - 6 * k - w; y = c.lay['uy'] + 1.0 * k
    c.T('หมายเหตุ :', (x, y), h=TH * k, layer='SN-ANNO-TEXT', align='BOTTOM_LEFT').dxf.color = 2
    for i, t in enumerate(ls, 1): c.T(t, (x, y - i * LINE_PITCH * TH * k), h=TH * k, layer='SN-ANNO-TEXT', align='BOTTOM_LEFT').dxf.color = 2
    return box(x, y - 3 * LINE_PITCH * TH * k, x + w, y + 3 * k)


# ---------------- แผ่น ----------------
def draw(c, kind):
    """kind 'waste' = SN.2.01 · 'cw' = SN.2.02 → คืน None เมื่อโมเดลไม่มีท่อระบบนั้น"""
    from . import common as sc
    k = c.k; m = c.m
    ps = pipes(m, ('soil', 'waste') if kind == 'waste' else ('cw',))
    if not ps: return None
    sc.background(c, beams=kind == 'cw')
    x0, y0, x1, y1 = c.x0, c.y0, c.x1, c.y1
    if kind == 'waste':
        from common.core import FRAME_H
        lim = y0 + (FRAME_H * 10 - 46.9 - 2.5 - 28.6) * k          # ยอดท่อสูงสุดที่ยังวางแถวมิติ + หัวกริดในกรอบได้
        for q in ps: q['line'], q['at'] = under(q)
        n_cut = 0
        for _, _, q in outlets(ps):
            L = LineString(q['line'])
            if L.bounds[3] > lim:
                g = L.intersection(box(-1e4, -1e4, 1e4, lim)); g = max(getattr(g, 'geoms', [g]), key=lambda t: t.length)
                q['line'] = [tuple(p) for p in g.coords]; q['cut'] = True; n_cut += 1
        if n_cut: c.info['outlets_cut'] = n_cut                    # ปลายที่ต่อออกนอกแบบ เขียนสั้นกว่าโมเดล (มีเส้นตัดจบ)
        own = draw_drain(c, ps); eq = septic(c, ps); outs = outlets(ps)
    else:
        eq = cw_equip(c, ps)
        own = draw_cw(c, ps, unary_union([e['_box'] for e in m['mep']['plumbing'].get('equipment', []) if '_box' in e and e['kind'] in ('pump', 'water_tank')] or [Polygon()]))
        ends = [(q['xy'][0], q['xy'][1], q) for q in ps if not q.get('serves') and len(q['xy']) > 1]
        outs = []                                      # ต้นท่อประธาน = ปลายที่ไม่ต่อท่ออื่น/อุปกรณ์
        for a, b, q in ends + [(q['xy'][-1], q['xy'][-2], q) for _, _, q in ends]:
            if any(o is not q and len(o['xy']) > 1 and LineString(o['xy']).distance(Point(a)) < 0.03 for o in ps): continue
            if not eq.is_empty and eq.distance(Point(a)) < 0.25: continue
            if a == q['xy'][-1] and len(q['xy']) > 1 and any(True for o in ps if o.get('serves') and Point(o['xy'][0]).distance(Point(a)) < 0.05): continue
            d = math.dist(a, b); outs.append((a, ((a[0] - b[0]) / d, (a[1] - b[1]) / d), q))
    for at, u, q in outs: brk(c, at, u)
    body = unary_union([own, eq, box(x0, y0, x1, y1)]); B = body.bounds
    return dict(ps=ps, own=own, eq=eq, outs=outs, B=B)


def annotate(c, kind, r):
    from . import common as sc
    k = c.k; B = r['B']; m = c.m
    ramp_y = B[1]; c.x_right = c.x1
    hard = unary_union([c.bg_solid, c.bg_fx, r['own'], r['eq']] + [s for s in c.swings])
    hard = unary_union([hard] + [LineString([(g['coord'], B[3] + 0.8 * k), (g['coord'], B[3] + 12 * k)]).buffer(0.4 * k) for g in c.P.gx] if kind == 'waste' else [hard])
    zone = box(B[0] - 45 * k, B[1], B[2] + 45 * k, B[3] + 30 * k)
    P = Placer(c, hard, c.bg_solid, zone)
    outs = r['outs']
    if kind == 'waste':
        grp = []
        for at, u, q in sorted(outs, key=lambda o: o[0][0]):   # ปลายท่อใกล้กัน ≤ 2.5 ม. ใช้ป้ายร่วม
            if grp and at[0] - grp[-1][-1][0] < 2.5: grp[-1].append(at)
            else: grp.append([at])
        for g in grp:
            top = max(g, key=lambda p: p[1]); bx = P.put(['ต่อเข้ากับระบบระบายน้ำ', 'ภายในโครงการ'], [(max(g, key=lambda p: p[0]), [(0, 1)])], dist=(6, 9, 12, 16), own=r['own'], slant=True, run=5)
            if bx is not None and len(g) > 1:
                e = P.leads[-1].coords[1]
                for p in g:
                    if p != max(g, key=lambda p: p[0]): c.L([p, (p[0] + 0.28 * (e[1] - p[1]), e[1]), e], 'SN-ANNO-LEAD', linetype='Continuous'); P.leads.append(LineString([p, (p[0] + 0.28 * (e[1] - p[1]), e[1]), e]))
        for e in m['mep']['plumbing']['equipment']:
            if e['kind'] == 'septic_tank':
                x, y = e['xyz'][:2]; R = e['dims'][0] / 2; tips = [((x + sx * R * .75, y + sy * R * .55), [(0, sy), (sx, 0)]) for sx, sy in ((1, 1), (-1, 1), (1, -1), (-1, -1))]
                P.put(['ถังบำบัดน้ำเสีย', 'ขนาด ' + e['size'].split(' รุ่น')[0]], tips, dist=(9, 12, 15, 18, 22), head='arrow', own=r['own'], slant=True)
    else:
        for at, u, q in outs: P.put(['ต่อกับท่อเมนประปาภายในโครงการ'], [(at, [(0, 1)])], dist=(8, 11, 14), slant=True, own=r['own'], run=5)
        for e in m['mep']['plumbing']['equipment']:
            x, y = e['xyz'][:2]
            if e['kind'] == 'water_tank': P.put(['ถังเก็บน้ำ ' + e['size']], [((x, y + e['dims'][0] * .4), [(0, 1)])], dist=(14, 18, 22), slant=True, own=r['own'], run=5)
            if e['kind'] == 'pump': P.put(['ปั๊มน้ำ' + e['size']], [((x, y + .12), [(0, 1)])], dist=(8, 11, 14, 18), slant=True, own=r['own'], run=5)
        for q in r['ps']:
            if q['inch'] >= 1.5 and len(q['xy']) > 1:
                a, b = q['xy'][0], q['xy'][-1]; P.put([f'ท่อน้ำดี (CW) PVC Ø{inch_txt(q["dia"])} (ต่อข้อลดเข้าปั๊ม PVC Ø1")'], [((a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t), [(0, 1), (0, -1)]) for t in (.4, .25, .1)], dist=(11, 14, 18, 22), slant=True, own=r['own'], run=5)
                q['line'] = q['xy'][:1]                    # ติดป้ายแล้ว
    pipe_labels(c, P, [q for q in r['ps']], r['own'])
    T = unary_union(P.txt + P.leads + [box(*B)]).bounds
    return T

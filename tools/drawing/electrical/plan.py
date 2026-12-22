"""E.2.01 แปลนระบบไฟฟ้าและแสงสว่าง (mep.electrical · ต้นฉบับ ท12 หน้า 30)

เส้นสายเลือกต่อโครงการ `drawing.electrical.wiring` (Earth 21 ธ.ค. 2569):
- 'conduit' (ค่าตั้งต้น) แนวท่อร้อยสาย + กล่องต่อสายตามโมเดล · สวิตช์และโคมมีอักษร a b c บอกว่าคุมกัน
- 'control' เส้นโยงสวิตช์ → โคมแบบต้นฉบับ (หักฉากมุมมน / โคมถึงโคมเป็นเส้นโค้ง) หาแนวเอง ไม่ใช่แนวท่อ
drawing.electrical อื่น: notes [[บรรทัด, …], …] แทนหมายเหตุ · circuits false = ไม่ใส่ตารางวงจร · main_breaker "ข้อความ"
สายเมน: ป้ายขนาดที่แผงเท่านั้น ไม่วาดแนว (Earth 21 ธ.ค. 2569)"""
import math, re
from collections import defaultdict
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union, linemerge
from shapely.affinity import rotate
from common.core import text_w, wipeout, wrap, LINE_PITCH
from sanitary.plan import Placer, TH, TW, C1, R_HEAD, R_SUB
from . import common as ec


def cfg(m): return (m.get('drawing') or {}).get('electrical') or {}
def E(m): return m['mep']['electrical']
def kind(m, p): return E(m)['point_types'][p['type']]['kind']
def watt(m, p): return E(m)['point_types'][p['type']].get('watt')
def udir(p): a = math.radians(p.get('rot') or 0); return (round(math.cos(a), 6), round(math.sin(a), 6))


def height(c, p):
    """ความสูงจากพื้นหน้าจุดติดตั้ง (ม.)"""
    d = udir(p); z = c.P.floor_z(p['xyz'][0] + 0.2 * d[0], p['xyz'][1] + 0.2 * d[1])
    return None if z == float('-inf') else round(p['xyz'][2] - z, 2)


def letters(m):
    """สวิตช์ที่คุมโคม → อักษร a b c … (เรียงตามเลขสวิตช์)"""
    n = 0; out = {}
    for p in E(m)['points']:
        if kind(m, p) == 'switch' and p.get('controls'):
            out[p['id']] = chr(97 + n % 26) + (str(n // 26) if n >= 26 else ''); n += 1
    return out


# ---------------- สัญลักษณ์ ----------------
def spread(ps, gap):
    """สัญลักษณ์บนผนังเดียวกันที่ชิดกว่า gap → ถ่างออกตามแนวผนัง (สมมาตร) · คืน {id: ศูนย์ตามแนวผนัง}"""
    s = sorted(ps, key=lambda q: q[1]); v = [q[1] for q in s]
    for _ in range(200):
        mv = 0
        for i in range(len(v) - 1):
            d = gap - (v[i + 1] - v[i])
            if d > 1e-5: v[i] -= d / 2; v[i + 1] += d / 2; mv = 1
        if not mv: break
    return {q[0]: x for q, x in zip(s, v)}


def symbols(c):
    """วาดสัญลักษณ์ทุกจุด · คืน {id: dict(p, kind, geo, c=(x, y), u)}"""
    m, msp = c.m, c.msp; f = c.scale / 50; S = {}
    wallpts = defaultdict(list)
    for p in E(m)['points']:
        if kind(m, p) != 'switch': continue
        u = udir(p); t = (-u[1], u[0]); x, y = p['xyz'][:2]
        wallpts[(u, round((x * u[0] + y * u[1]) / 0.05))].append((p['id'], x * t[0] + y * t[1]))
    pos = {}
    for (u, _), ps in wallpts.items(): pos.update(spread(ps, ec.SW_GAP * f))
    for p in E(m)['points']:
        x, y = p['xyz'][:2]; k_ = kind(m, p); u = udir(p); ang = math.radians(p.get('rot') or 0)
        if k_ == 'light':
            L = E(m)['point_types'][p['type']]['dims'][0]; r = ec.lamp(c, (x, y), ang, L); S[p['id']] = dict(p=p, kind=k_, geo=Polygon(r), c=(x, y), u=u, L=L)
        elif k_ == 'lamp':
            msp.add_blockref('UD-E-WALL', (x, y), dxfattribs={'layer': 'E-LITE', 'color': 7, 'xscale': f, 'yscale': f, 'rotation': (p.get('rot') or 0) + 90})
            q = (x + 0.153 * f * u[0], y + 0.153 * f * u[1]); S[p['id']] = dict(p=p, kind=k_, geo=Point(x + .147 * f * u[0], y + .147 * f * u[1]).buffer(.15 * f, cap_style=3), c=q, u=u)
        elif k_ == 'switch':
            t = (-u[1], u[0]); s = pos[p['id']]; n = x * u[0] + y * u[1] + ec.SW_OFF * f; q = (n * u[0] + s * t[0], n * u[1] + s * t[1])
            wipeout(msp, list(Point(q).buffer(ec.SW_R * f, 6).exterior.coords), 'E-SWCH')
            msp.add_blockref('UD-E-SW', q, dxfattribs={'layer': 'E-SWCH', 'xscale': f, 'yscale': f}); S[p['id']] = dict(p=p, kind=k_, geo=Point(q).buffer(ec.SW_R * f), c=q, u=u)
        elif k_ == 'outlet':
            q = (x + .102 * f * u[0], y + .102 * f * u[1]); g = Point(q).buffer(.088 * f, cap_style=3)
            msp.add_blockref('UD-E-OUT', (x, y), dxfattribs={'layer': 'E-POWR', 'xscale': f, 'yscale': f, 'rotation': p.get('rot') or 0}); S[p['id']] = dict(p=p, kind=k_, geo=g, c=q, u=u)
    for p in E(m).get('panels', []):
        u = udir(p); x, y = p['xyz'][:2]; o = (p['dims'][1] / 2) * 0 + 0.033 * f + (ec.LC_H if abs(u[1]) > .5 else ec.LC_W) / 2 * f
        q = (x + o * u[0], y + o * u[1]); w, h = ec.LC_W / 2 * f, ec.LC_H / 2 * f; g = box(q[0] - w, q[1] - h, q[0] + w, q[1] + h)
        wipeout(msp, list(g.exterior.coords)[:-1], 'E-PANL'); msp.add_blockref('UD-E-LC', q, dxfattribs={'layer': 'E-PANL', 'xscale': f, 'yscale': f})
        c.T(p['id'], (q[0] - w * .52, q[1] + h * .38), h=0.11 * f, layer='E-PANL'); S[p['id']] = dict(p=p, kind='panel', geo=g, c=q, u=u)
    gw = (E(m).get('service') or {}).get('ground_wire')
    if gw:                                                      # หลักดิน = ปลายสายต่อหลักดิน
        x, y = gw['pts'][-1][:2]; msp.add_blockref('UD-E-GND', (x, y), dxfattribs={'layer': 'E-PANL', 'xscale': f, 'yscale': f})
        S['GND'] = dict(p=gw, kind='ground', geo=box(x - .09 * f, y - .19 * f, x + .09 * f, y + .045 * f), c=(x, y), u=(0, 1))
    return S


# ---------------- เส้นสาย: ท่อตามโมเดล ----------------
def conduits(c, S):
    """ฉายท่อร้อยสายลงแปลน (รวมเส้นซ้อน) + ขีดเชื่อมเข้าสัญลักษณ์ที่ผนัง + กล่องต่อสาย (เฉพาะที่ไม่อยู่ในโคม)"""
    m, msp = c.m, c.msp; f = c.scale / 50; segs = []
    for q in E(m).get('conduits', []):
        xy = [tuple(round(v, 3) for v in p[:2]) for p in q['pts']]
        segs += [LineString([a, b]) for a, b in zip(xy, xy[1:]) if math.dist(a, b) > 1e-3]
    for s in S.values():                                        # จุดฝังผนัง: ปลายท่ออยู่ในผนัง สัญลักษณ์อยู่หน้าผนัง
        if s['kind'] in ('switch', 'outlet', 'panel'):
            x, y = s['p']['xyz'][:2]; u = s['u']; a = (x - .03 * u[0], y - .03 * u[1]); d = abs((s['c'][0] - a[0]) * u[0] + (s['c'][1] - a[1]) * u[1])
            b = (s['c'][0] - d * u[0], s['c'][1] - d * u[1]); segs += [LineString(v) for v in ((a, b), (b, s['c'])) if math.dist(*v) > 1e-3]
    mask = unary_union([s['geo'] for s in S.values()])
    g = unary_union(segs).difference(mask); g = linemerge(g) if g.geom_type == 'MultiLineString' else g
    n = 0; own = []
    for ln in getattr(g, 'geoms', [g]):
        if ln.length < 0.012: continue
        msp.add_lwpolyline(list(ln.coords), dxfattribs={'layer': 'E-COND', 'ltscale': (ec.LTS if ln.length > .35 else .08) * f, 'flags': 128}); n += 1; own.append(ln)
    nb = 0
    for b in E(m).get('boxes', []):
        if b['kind'] == 'lamp': continue
        x, y = b['xyz'][:2]; h = .035 * f
        if any(Point(x, y).distance(Point(o)) < 2 * h for o in own if isinstance(o, tuple)): continue
        r = [(x - h, y - h), (x + h, y - h), (x + h, y + h), (x - h, y + h)]; wipeout(msp, r, 'E-COND'); c.L(r, 'E-COND', close=True, linetype='Continuous'); own.append(Polygon(r)); nb += 1
    c.info.update(conduit_lines=n, boxes=nb)
    return unary_union(own)


# ---------------- เส้นสาย: โยงสวิตช์ → โคม ----------------
def fillet(pts, r):
    """เส้นหักฉาก → (x, y, bulge) มุมมนรัศมี r"""
    out = [(*pts[0], 0.0)]
    for a, p, b in zip(pts, pts[1:], pts[2:]):
        la, lb = math.dist(a, p), math.dist(p, b); q = min(r, la / 2, lb / 2)
        ua = ((a[0] - p[0]) / la, (a[1] - p[1]) / la); ub = ((b[0] - p[0]) / lb, (b[1] - p[1]) / lb)
        cr = ua[0] * ub[1] - ua[1] * ub[0]
        if abs(cr) < 1e-6: continue
        out += [(p[0] + q * ua[0], p[1] + q * ua[1], (-1 if cr > 0 else 1) * 0.41421), (p[0] + q * ub[0], p[1] + q * ub[1], 0.0)]
    return out + [(*pts[-1], 0.0)]


def ports(s):
    """จุดต่อของโคม [(จุด, ทิศออก)]"""
    x, y = s['c']; u = s['u']
    if s['kind'] == 'lamp': return [((x, y), u), ((x, y), (-u[1], u[0])), ((x, y), (u[1], -u[0]))]
    n = (-u[1], u[0]); h = s['L'] / 2; w = .025
    return [((x + h * u[0], y + h * u[1]), u), ((x - h * u[0], y - h * u[1]), (-u[0], -u[1])),
            ((x + w * n[0], y + w * n[1]), n), ((x - w * n[0], y - w * n[1]), (-n[0], -n[1]))]


def arc(a, b, bul, n=24):
    if abs(bul) < 1e-6: return [a, b]
    d = math.dist(a, b); th = 4 * math.atan(bul); R = d / (2 * math.sin(abs(th) / 2)); mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    ux, uy = (b[0] - a[0]) / d, (b[1] - a[1]) / d; hh = R * math.cos(abs(th) / 2) * (1 if bul > 0 else -1); cx, cy = mx - uy * hh, my + ux * hh
    a0 = math.atan2(a[1] - cy, a[0] - cx); return [(cx + R * math.cos(a0 + th * i / n), cy + R * math.sin(a0 + th * i / n)) for i in range(n + 1)]


def controls(c, S):
    msp = c.msp; f = c.scale / 50; from ezdxf.math import Vec2
    solid = c.bg_solid; fx = c.bg_fx; allsym = unary_union([s['geo'] for s in S.values()]); own = []; n = 0
    limit = box(c.x0 - 0.1, c.y0 - 0.1, c.x1 + 0.1, c.y1 + 0.1)
    def cost(pts, skip, bends=0):
        ln = LineString(pts); s = ln.length + 0.5 * bends
        others = allsym.difference(skip)
        s += 30 * ln.buffer(.03 * f).intersection(others).area / (.06 * f) + 6 * (ln.buffer(.05 * f).intersects(others))
        s += 2.5 * ln.intersection(solid).length + 0.8 * ln.intersection(fx).length + 20 * ln.difference(limit).length
        for o in own:
            x = ln.intersection(o)
            if not x.is_empty: s += 1.6 * len(getattr(x, 'geoms', [x]))
            s += 6 * ln.intersection(o.buffer(.07 * f)).length
        return s
    def put(pts, bul=None):
        nonlocal n
        A = {'layer': 'E-CTRL', 'ltscale': ec.LTS * f, 'flags': 128}
        if bul is None: v = [(x, y, 0, 0, b) for x, y, b in fillet(pts, .15 * f)]; msp.add_lwpolyline(v, dxfattribs=A)
        else: msp.add_lwpolyline([(*pts[0], 0, 0, bul), (*pts[-1], 0, 0, 0)], dxfattribs=A)
        own.append(LineString(pts)); n += 1
    jobs = [s for s in S.values() if s['kind'] == 'switch' and s['p'].get('controls')]
    dist0 = lambda s: min(math.dist(s['c'], S[i]['c']) for i in s['p']['controls'] if i in S)
    for s in sorted(jobs, key=dist0):
        todo = [i for i in s['p']['controls'] if i in S]; r = ec.SW_R * f; best = None; x, y = s['c']
        for i in todo:
            t = S[i]; skip = unary_union([s['geo'], t['geo']]).buffer(.02)
            for (p, d) in ports(t):
                for sd in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    if sd[0] * s['u'][0] + sd[1] * s['u'][1] < -.5: back = 1.2    # ออกเข้าหาผนังที่ติดอยู่
                    else: back = 0
                    a = (x + r * sd[0], y + r * sd[1]); C = []
                    if sd[0]:
                        if d[1]: C.append([a, (p[0], a[1]), p])
                        else: C += [[a, (v, a[1]), (v, p[1]), p] for v in [a[0] + sd[0] * w * f for w in (.2, .3, .45, .6, .8, 1.0, 1.3, 1.6)] + [p[0] + d[0] * w * f for w in (.15, .25, .4)]]
                    else:
                        if d[0]: C.append([a, (a[0], p[1]), p])
                        else: C += [[a, (a[0], v), (p[0], v), p] for v in [a[1] + sd[1] * w * f for w in (.2, .3, .45, .6, .8, 1.0, 1.3, 1.6)] + [p[1] + d[1] * w * f for w in (.15, .25, .4)]]
                        if d[0]: C += [[a, (a[0], v), (p[0] + d[0] * w, v), (p[0] + d[0] * w, p[1]), p] for v in (a[1] + sd[1] * .25 * f, a[1] + sd[1] * .5 * f) for w in (.15 * f, .3 * f)]
                    if sd[0] and d[0]: C += [[a, (a[0] + sd[0] * w, a[1]), (a[0] + sd[0] * w, v), (p[0] + d[0] * .2 * f, v), (p[0] + d[0] * .2 * f, p[1]), p] for w in (.2 * f, .4 * f) for v in (p[1] - .25 * f, p[1] + .25 * f)]
                    for q in C:
                        q = [q[0]] + [b for a_, b in zip(q, q[1:]) if math.dist(a_, b) > 1e-3]
                        if len(q) < 2 or (q[1][0] - q[0][0]) * sd[0] + (q[1][1] - q[0][1]) * sd[1] <= 0: continue
                        if (q[-2][0] - p[0]) * d[0] + (q[-2][1] - p[1]) * d[1] <= 1e-6: continue        # เข้าโคมจากด้านนอก
                        if any((b[0] - a_[0]) * (e[0] - b[0]) + (b[1] - a_[1]) * (e[1] - b[1]) < -1e-6 for a_, b, e in zip(q, q[1:], q[2:])): continue
                        k = cost(q, skip, len(q) - 2) + back + 0.4 * (t['kind'] == 'light' and abs(d[0] * t['u'][0] + d[1] * t['u'][1]) < .5)
                        if best is None or k < best[0]: best = (k, q, i)
        if best is None: c.info.setdefault('no_wire', []).append(s['p']['id']); continue
        put(best[1]); done = [best[2]]; todo.remove(best[2])
        while todo:                                             # โคมถึงโคม: เส้นโค้งเดียว
            best = None
            for j in done:
                for i in todo:
                    skip = unary_union([S[i]['geo'], S[j]['geo']]).buffer(.02)
                    for a, da in ports(S[j]):
                        for b, db in ports(S[i]):
                            for bul in (.12, -.12, .2, -.2, .3, -.3, .42, -.42):
                                q = arc(a, b, bul); v0 = (q[1][0] - q[0][0], q[1][1] - q[0][1]); v1 = (q[-2][0] - q[-1][0], q[-2][1] - q[-1][1])
                                if v0[0] * da[0] + v0[1] * da[1] <= 0 or v1[0] * db[0] + v1[1] * db[1] <= 0: continue
                                k = cost(q, skip) + 2 * abs(bul) + 5 * math.dist(S[i]['c'], S[j]['c'])
                                if best is None or k < best[0]: best = (k, q, i, bul)
            if best is None: c.info.setdefault('no_wire', []).append(todo[0]); break
            put(best[1], best[3]); done.append(best[2]); todo.remove(best[2])
    c.info['control_lines'] = n
    return unary_union([o.buffer(.001) for o in own]) if own else Polygon()


# ---------------- ป้าย ----------------
class Texts:
    """วางข้อความชิดสัญลักษณ์: ห้ามทับเส้นสาย สัญลักษณ์ ข้อความอื่น · เลี่ยงผนัง/สุขภัณฑ์ · บังพื้นหลังใต้ข้อความ"""
    def __init__(self, c, wires, sym):
        self.c = c; self.hard = [wires.buffer(.8 * c.k), sym.buffer(.3 * c.k)]; self.out = []

    def put(self, t, cand, h=TH, rot=0, layer='SN-ANNO-TEXT'):
        """cand = [(x, y กลางข้อความ, คะแนนโทษ)]"""
        c = self.c; k = c.k; w = text_w(t, h * k) * .9; H = h * 1.25 * k; best = None; hard = unary_union(self.hard + self.out)
        for x, y, pen in cand:
            b = box(x - w / 2, y - H / 2, x + w / 2, y + H / 2); b = rotate(b, rot, origin=(x, y)) if rot else b
            s = pen + 40 * b.intersection(c.bg_solid).area / b.area + 6 * b.intersection(c.bg_fx).area / b.area
            if b.intersects(hard): s += 1000
            if best is None or s < best[0]: best = (s, b, x, y)
        s, b, x, y = best
        if s >= 1000: c.info.setdefault('no_room', []).append(t)
        wipeout(c.msp, list(b.exterior.coords)[:-1], layer)
        e = c.T(t, (x, y), h=h * k, layer=layer, rot=rot); e.dxf.color = 2; e.dxf.width = .9; self.out.append(b)


def labels(c, S, X, mode):
    m = c.m; k = c.k; L = letters(m) if mode == 'conduit' else {}
    for s in S.values():                                        # อักษรที่สวิตช์ก่อน (ที่แคบสุด)
        if s['kind'] == 'switch' and s['p']['id'] in L:
            x, y = s['c']; r = ec.SW_R * c.scale / 50 + 1.1 * k; u = s['u']
            X.put(L[s['p']['id']], [(x + r * a, y + r * b, 0 if (a, b) == u else 1 + abs(a - u[0]) + abs(b - u[1])) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1), (.75, .75), (-.75, .75), (.75, -.75), (-.75, -.75))], h=1.8)
    grp = defaultdict(list)
    for s in S.values():
        if s['kind'] == 'outlet': grp[(s['p']['circuit'], s['u'], height(c, s['p']), round((s['c'][0] * s['u'][0] + s['c'][1] * s['u'][1]) / .1))].append(s)
    for (ct, u, hz, _), g in grp.items():                       # เต้ารับ: กลุ่มเดียวกันป้ายเดียว
        x = sum(s['c'][0] for s in g) / len(g); y = sum(s['c'][1] for s in g) / len(g)
        t = ('PUMP' if 'PUMP' in g[0]['p']['id'].upper() else f'+{hz:.2f}') + f' ({ct})'; w = text_w(t, TH * k) * .9; o = .1 * c.scale / 50
        X.put(t, [(x + a * (o + (1.2 + d) * k + w / 2), y + b, d + (0 if a * u[0] > 0 else 1.5)) for d in (0, 1, 2, 4) for a in (1, -1) for b in (0, .03, -.03)]
              + [(x + dx, y + a * (o + (2.2 + d) * k), 4 + d) for d in (0, 1, 2) for a in (1, -1) for dx in (0, w / 2, -w / 2)])
    for s in S.values():
        p = s['p']; tag = f' ({L[p["switch"]]})' if p.get('switch') in L else ''
        if s['kind'] == 'light':
            u, (x, y) = s['u'], s['c']; rot = 90 if abs(u[1]) > .5 else 0; t = f'LED {watt(m, p):g}W.{tag}'; a = (0, 1) if rot else (1, 0); n = (-1, 0) if rot else (0, 1)
            C = [(x + a[0] * v + n[0] * q, y + a[1] * v + n[1] * q, abs(v) * 3 + (0 if q > 0 else 1.5) + (abs(q) / k - 2) * .5) for v in (0, .1, -.1, .2, -.2, .3, -.3, .42, -.42, .55, -.55) for q in (2.0 * k, -2.0 * k, 3.0 * k, -3.0 * k)]
            X.put(t, C, rot=rot)
        elif s['kind'] == 'lamp':
            x, y = s['c']; t = 'WALL LED' + tag; w = text_w(t, TH * k) * .9; f = c.scale / 50
            X.put(t, [(x, y - .27 * f, 0), (x, y - .32 * f, .5), (x + .2 * f + w / 2, y, 1), (x - .2 * f - w / 2, y, 1), (x + .2 * f + w / 2, y - .12 * f, 1.2), (x - .2 * f - w / 2, y - .12 * f, 1.2), (x, y + .3 * f, 3)])


def ground_label(c, S, X):
    """ป้ายหลักดิน + สายต่อหลักดิน (ไม่วาดแนว เหมือนสายเมน)"""
    s = S.get('GND')
    if not s: return
    k = c.k; e = E(c.m); (x, y), g = s['c'], s['p']; rod = re.sub(r'\s*พร้อมหัวต่อ', '', e['service'].get('ground_rod') or '').replace('แท่งกราวด์ ', 'หลักดิน Ø')
    rod = [q.strip() for q in re.split(r'\s(?=หุ้มทองแดง|ชุบทองแดง)', rod)]   # ชนิดผิวแท่ง (Earth 22 ธ.ค. 2569: หุ้มทองแดง) แยกบรรทัด
    L = [*rod, f'สายต่อหลักดิน {e["wire_type"]} {g["size"]:g} ตร.มม. จากตู้ {e["panels"][0]["id"]}']
    for i, t in enumerate(L):
        w = text_w(t, TH * k) * .9; dy = -.07 * c.scale / 50 + (len(L) - 1.5 - i) * LINE_PITCH * TH * k
        X.put(t, [(x + a * ((2.4 + d) * k + w / 2), y + dy, d + (0 if a > 0 else 3)) for a in (1, -1) for d in (0, 2, 5)])


def panel_label(c, S, X, wires):
    """ป้ายสายเมนที่แผง (ไม่วาดแนว)"""
    sv = E(c.m).get('service')
    if not sv: return
    cd = re.sub(r'\s*สีขาว\s*', ' Ø', sv['conduit']); wt = E(c.m)['wire_type']; sz = f'{sv["conductors"]}x{sv["wire_size"]:g} ตร.มม.'
    V = [['สายเมน ' + wt, f'{sz} ท่อ {cd}'], ['สายเมน ' + wt, sz, 'ท่อ ' + cd]]             # ที่แคบ → 3 บรรทัด
    for s in S.values():
        if s['kind'] != 'panel': continue
        x0, y0, x1, y1 = s['geo'].bounds; hard = unary_union([c.bg_solid, wires.buffer(.3 * c.k)] + X.hard + X.out)
        P = Placer(c, hard, c.bg_solid, box(c.x0, c.y0, c.x1, c.y1))
        tips = [((x, y1), [(0, 1)]) for x in (x1 - .06, (x0 + x1) / 2, x0 + .06)] + [((x1, (y0 + y1) / 2), [(1, 0)]), ((x0, (y0 + y1) / 2), [(-1, 0)])]
        keep = list(c.info.get('no_room', []))
        for t, run in [(t, r) for t in V for r in (2, 5, 8, 11, 14)]:
            ok = P.put(t, tips, dist=(3, 4, 5, 6, 8, 10, 13, 16), own=wires, run=run); c.info['no_room'] = keep if ok else keep + [t[0]]
            if ok: break
        if not c.info['no_room']: c.info.pop('no_room')
        for b in P.txt: X.out.append(b)


# ---------------- ตารางสัญลักษณ์ + วงจร + หมายเหตุ ----------------
def legend_rows(c, mode):
    m = c.m; e = E(m); used = {p['type'] for p in e['points']}; out = []
    one = lambda t: next(p for p in e['points'] if p['type'] == t)
    order = {'switch': 0, 'outlet': 1, 'light': 2, 'lamp': 3}
    for t, d in sorted(e['point_types'].items(), key=lambda q: order.get(q[1]['kind'], 9)):
        if t not in used: continue
        s = d['desc']
        if d['kind'] == 'switch': s = f'{re.sub(r"สูงจากพื้น.*", "", s).strip()} สูงจากพื้น {height(c, one(t)):.2f} ม.'
        out.append((d['kind'], t, s))
    for p in e.get('panels', []):
        hz = height(c, p); out.append(('panel', p['id'], f'{p.get("desc") or "แผงควบคุมไฟฟ้า (Load center)"}|สูงจากพื้น {hz:.2f} ม.'))
    cd = re.sub(r'\s+(?=[\d/]+")', ' Ø', e['conduit'])
    if mode == 'conduit':
        out.append(('conduit', '', f'สาย {e["wire_type"]} ร้อยท่อ {cd}|(ระบบไฟฟ้าแสงสว่าง เดินเหนือฝ้าเพดาน)|(สวิตช์และเต้ารับ เดินฝังท่อในผนัง)'))
        if any(b['kind'] != 'lamp' for b in e.get('boxes', [])): out.append(('box', '', 'กล่องพักสาย เหนือฝ้าเพดาน'))
    else: out.append(('control', '', f'สาย {e["wire_type"]} ร้อยท่อ {cd}|(เส้นแสดงการควบคุมของสวิตช์ ไม่ใช่แนวเดินท่อ)|(แสงสว่างเดินเหนือฝ้า สวิตช์และเต้ารับฝังในผนัง)'))
    return out


def cell(c, t, x0, x1, y, h=TH, align='MIDDLE_LEFT', col=2, pad=1.5):
    k = c.k; x = {'MIDDLE_LEFT': x0 + pad * k, 'MIDDLE_CENTER': (x0 + x1) / 2}[align]
    e = c.T(t, (x, y), h=h * k, layer='SN-ANNO-TABL', align=align); e.dxf.color = col; w = text_w(t, h * k); room = x1 - x0 - 1.6 * pad * k
    if w > room:
        e.dxf.width = max(.75, room / w)
        if room / w < .75: c.info.setdefault('cell_over', []).append(t)


def legend(c, ytop, mode):
    k = c.k; f = c.scale / 50; x1 = c.lay['fr']; x0 = x1 - TW * k; xm = x0 + C1 * k; A = 'SN-ANNO-TABL'; PH = LINE_PITCH * TH
    rows = []
    for s, t, tx in legend_rows(c, mode):
        ls = [q for p in tx.split('|') for q in (wrap(p, TH * .9 * k, (x1 - xm) - 3.4 * k) if s not in ('conduit', 'control') else [p])]; rows.append((s, t, ls, max(8.34, len(ls) * PH + 2.6)))
    y = ytop - (R_HEAD + R_SUB) * k
    cell(c, 'รายการประกอบแบบไฟฟ้า', x0, x1, ytop - R_HEAD / 2 * k, h=3.0, align='MIDDLE_CENTER', col=3)
    c.L([(x0, ytop - R_HEAD * k), (x1, ytop - R_HEAD * k)], A)
    cell(c, 'สัญลักษณ์', x0, xm, y + R_SUB / 2 * k, align='MIDDLE_CENTER', col=7, pad=.5); cell(c, 'รายละเอียด', xm, x1, y + R_SUB / 2 * k, align='MIDDLE_CENTER', col=7)
    for s, t, ls, h in rows:
        c.L([(x0, y), (x1, y)], A); cy = y - h / 2 * k; cx = (x0 + xm) / 2; a, b = x0 + 1.6 * k, xm - 1.6 * k
        if s == 'switch': c.msp.add_blockref('UD-E-SW', (cx, cy), dxfattribs={'layer': 'E-SWCH', 'xscale': 1.4 * f, 'yscale': 1.4 * f})
        if s == 'outlet': c.msp.add_blockref('UD-E-OUT', (cx - .14 * f, cy), dxfattribs={'layer': 'E-POWR', 'xscale': 1.4 * f, 'yscale': 1.4 * f})
        if s == 'light':
            w = E(c.m)['point_types'][t]['watt']; ec.lamp(c, (cx, cy - 1.3 * k), 0, (14.5 if w >= 18 else 11) * k); e = c.T(f'LED {w:g}W.', (cx, cy + 1.3 * k), h=1.6 * k, layer=A); e.dxf.color = 2
        if s == 'lamp': c.msp.add_blockref('UD-E-WALL', (cx, cy + .13 * f), dxfattribs={'layer': 'E-LITE', 'color': 7, 'xscale': .9 * f, 'yscale': .9 * f})
        if s == 'panel': c.msp.add_blockref('UD-E-LC', (cx, cy), dxfattribs={'layer': 'E-PANL', 'xscale': f, 'yscale': f}); c.T(t, (cx - .138 * f, cy + .043 * f), h=.11 * f, layer='E-PANL')
        if s in ('conduit', 'control'): c.L([(a, cy), (b, cy)], 'E-COND' if s == 'conduit' else 'E-CTRL', ltscale=ec.LTS * f)
        if s == 'box': q = .035 * f; c.L([(a, cy), (cx - q, cy)], 'E-COND', ltscale=ec.LTS * f / 2); c.L([(cx + q, cy), (b, cy)], 'E-COND', ltscale=ec.LTS * f / 2); c.L([(cx - q, cy - q), (cx + q, cy - q), (cx + q, cy + q), (cx - q, cy + q)], 'E-COND', close=True, linetype='Continuous')
        for i, q in enumerate(ls): cell(c, q, xm, x1, cy + ((len(ls) - 1) / 2 - i) * PH * k)
        y -= h * k
    c.L([(xm, ytop - R_HEAD * k), (xm, y)], A); c.L([(x0, y), (x1, y), (x1, ytop), (x0, ytop)], A, close=True, color=2)
    c.info['legend'] = [r[0] for r in rows]
    return y


OUTLET_W, LAMP_W = 180, 10              # โหลดสมมติเมื่อโมเดลไม่มีค่า: เต้ารับต่อจุด · โคมกิ่งต่อชุด (แทนได้ที่ drawing.electrical.loads {outlet, lamp})
def loads(m):
    """โหลดต่อวงจร (วัตต์) → ({id วงจร: วัตต์ | None ถ้าไม่รู้}, ชนิดที่ใช้ค่าสมมติ {outlet|lamp: วัตต์})"""
    asm = {'outlet': OUTLET_W, 'lamp': LAMP_W, **(cfg(m).get('loads') or {})}; used = {}; out = {}
    pump = [re.search(r'([\d,]+)\s*วัตต์', q.get('size') or '') for q in (m['mep'].get('plumbing') or {}).get('equipment', []) if q['kind'] == 'pump']
    pump = sum(float(q[1].replace(',', '')) for q in pump) if pump and all(pump) else None
    for q in E(m).get('circuits', []):
        w = 0
        for p in E(m)['points']:
            if p['circuit'] != q['id'] or kind(m, p) == 'switch': continue
            k_ = kind(m, p); v = watt(m, p)
            if v is None and 'PUMP' in p['id'].upper(): v = pump
            elif v is None and k_ in asm: v = used[k_] = asm[k_]
            w = None if w is None or v is None else w + v
        out[q['id']] = w
    return out, used


COLS = [(7.4, 'วงจร'), (17.0, 'รายการ'), (28.6, 'เบรกเกอร์'), (12.5, 'โหลด (W)'), (18.5, 'สาย (ตร.มม.)')]   # มม.
MAIN_W = 51.0                          # ช่องเมนเบรกเกอร์ (ที่เหลือ = โหลดรวม)
def circuits(c, ytop):
    """ตารางวงจรย่อ (Earth 21 ธ.ค. 2569): วงจรในโมเดล + ช่องว่าง + เมนเบรกเกอร์ (ไม่มีค่าในโมเดล → ให้วิศวกรไฟฟ้ากำหนด)"""
    m = c.m; e = E(m); k = c.k; x1 = c.lay['fr']; x0 = x1 - TW * k; A = 'SN-ANNO-TABL'; y = ytop; H, HL = 7.0, 8.4; W, _ = loads(m)
    if not e.get('circuits') or cfg(m).get('circuits') is False: return ytop
    for pn in e.get('panels', []):
        cs = [q for q in e['circuits'] if q['panel'] == pn['id']]; top = y
        cell(c, f'ตารางวงจรไฟฟ้า ตู้ {pn["id"]} ({pn.get("phase", 1)} เฟส {pn["ways"]} ช่อง)', x0, x1, y - HL / 2 * k, h=2.4, align='MIDDLE_CENTER', col=3); y -= HL * k; ytab = y
        def row(v, col=2, al=None):
            nonlocal y
            c.L([(x0, y), (x1, y)], A); x = x0
            for (w, _), t in zip(COLS, v): cell(c, t, x, x + w * k, y - H / 2 * k, col=col, align=al or 'MIDDLE_CENTER', pad=.8); x += w * k
            y -= H * k
        row([t for _, t in COLS], col=7)
        for q in cs:
            pts = [p for p in e['points'] if p['circuit'] == q['id']]; ty = [kind(m, p) for p in pts]
            nl = sum(t in ('light', 'lamp') for t in ty); no = ty.count('outlet')
            d = f'โคม {nl} ชุด' if nl else ('เต้ารับปั๊มน้ำ' if any('PUMP' in p['id'].upper() for p in pts) else 'เต้ารับ') + (f' {no} จุด' if no > 1 else '')
            w = f'{q["conductors"]}x{q["wire_size"]:g}' + (f' + G {q["ground_size"]:g}' if q.get('ground') else '')
            row([q['id'], d, q['breaker'], '-' if W[q['id']] is None else f'{W[q["id"]]:,.0f}', w])
        fr = pn['ways'] - len(cs)
        if fr > 0: row(['-', 'ช่องว่าง' if any('RCBO' in (q.get('breaker') or '').upper() for q in cs) else f'ช่องว่าง {fr} ช่อง', '-', '-', '-'])   # RCBO บางรุ่นกิน 2 ช่อง → ไม่ระบุจำนวน
        if fr < 0: c.info['panel_over'] = -fr
        x = x0
        for w, _ in COLS[:-1]: x += w * k; c.L([(x, ytab), (x, y)], A)
        tot = [W[q['id']] for q in cs]; c.info['load_w'] = None if None in tot else sum(tot)
        xm = x0 + MAIN_W * k; c.L([(x0, y), (x1, y)], A); c.L([(xm, y), (xm, y - H * k)], A)
        cell(c, 'เมนเบรกเกอร์ : ' + (cfg(m).get('main_breaker') or pn.get('main') or 'ให้วิศวกรไฟฟ้ากำหนด'), x0, xm, y - H / 2 * k)
        cell(c, 'โหลดรวม ' + ('ข้อมูลไม่ครบ' if None in tot else f'{sum(tot):,.0f} วัตต์'), xm, x1, y - H / 2 * k); y -= H * k
        c.L([(x0, y), (x1, y), (x1, top), (x0, top)], A, close=True, color=2)
    c.info['circuits'] = len(e['circuits'])
    return y


def notes(c, ytop, mode):
    cd = re.sub(r'\s+(?=[\d/]+")', ' Ø', E(c.m)['conduit'])
    big = sorted({q['conduit'] for q in E(c.m).get('conduits', []) if q.get('conduit')})   # ท่อที่สายเกินพิกัดท่อปกติ
    big = ' (สายเกิน 5 เส้น Ø' + re.search(r'[\d/ ]+"', big[-1])[0].strip() + ')' if big else ''
    used = loads(c.m)[1] if E(c.m).get('circuits') and cfg(c.m).get('circuits') is not False else {}
    est = [t for q, t in (('outlet', 'เต้ารับ {:g} W/จุด'), ('lamp', 'โคมกิ่ง {:g} W/ชุด')) if q in used for t in [t.format(used[q])]]
    N = cfg(c.m).get('notes') or [
        [f'งานไฟฟ้าเดินสายร้อยท่อ {cd}' + big, 'แสงสว่างเดินเหนือฝ้าเพดาน สวิตช์และเต้ารับ', 'ฝังท่อและบล็อกในผนัง โดยเลือกชนิดภายหลัง'],
        ['ระดับและตำแหน่งการติดตั้งเป็นเพียงแนวทางเบื้องต้น', 'สามารถปรับระยะได้ตามความเหมาะสม', 'หรือตามสภาพหน้างานจริง'],
        ['วัสดุและอุปกรณ์ที่มีมาตรฐานผลิตภัณฑ์อุตสาหกรรม (มอก.)', 'กำหนดแล้ว ให้เป็นไปตาม มอก. นั้น']] + ([['โหลดประมาณ : ' + ' '.join(est)]] if est else []) + (
        [['อักษร a, b, c ที่สวิตช์และโคม หมายถึง สวิตช์ควบคุมโคม', 'ที่มีอักษรเดียวกัน']] if mode == 'conduit' else [])
    k = c.k; x = c.lay['fr'] - TW * k + 1.0 * k; y = ytop - 4.5 * k; P = LINE_PITCH * TH * k
    c.T('หมายเหตุ :', (x, y), layer='SN-ANNO-TEXT', align='MIDDLE_LEFT').dxf.color = 2
    for g in N:
        for i, t in enumerate(g):
            y -= P
            if i == 0: c.T('-', (x, y), layer='SN-ANNO-TEXT', align='MIDDLE_LEFT').dxf.color = 2
            e = c.T(t, (x + 3 * k, y), layer='SN-ANNO-TEXT', align='MIDDLE_LEFT'); e.dxf.color = 2; w = text_w(t, TH * k)
            if w > (TW - 5) * k: e.dxf.width = (TW - 5) * k / w
    return y - 2 * k


# ---------------- แผ่น ----------------
def draw(c):
    from sanitary import common as sc
    mode = cfg(c.m).get('wiring') or 'conduit'
    if mode not in ('conduit', 'control'): raise SystemExit(f'drawing.electrical.wiring = {mode!r} ไม่รู้จัก (conduit | control)')
    if mode == 'conduit' and not E(c.m).get('conduits'): raise SystemExit("โมเดลไม่มีแนวท่อร้อยสาย (mep.electrical.conduits) — ทำ Step 5 ให้ครบ หรือตั้ง drawing.electrical.wiring = 'control'")
    pl = c.m['mep'].get('plumbing') or {}; fx = pl.get('fixtures')
    if fx: pl['fixtures'] = [q for q in fx if q['type'] != 'FD']                   # ตะแกรงน้ำทิ้งไม่อยู่ในแบบไฟฟ้า (ต้นฉบับ)
    try: sc.background(c)
    finally:
        if fx: pl['fixtures'] = fx
    for e in list(c.msp.query('*[layer=="A-DRAN"]')): c.msp.delete_entity(e)      # รางตื้นไม่อยู่ในแบบไฟฟ้า (ต้นฉบับ)
    S = symbols(c); sym = unary_union([s['geo'] for s in S.values()])
    wires = conduits(c, S) if mode == 'conduit' else controls(c, S)
    X = Texts(c, wires, sym); labels(c, S, X, mode); ground_label(c, S, X); panel_label(c, S, X, wires)
    c.info.update(wiring=mode, points=sum(s['kind'] not in ('panel', 'ground') for s in S.values()))
    return mode, unary_union([box(c.x0, c.y0, c.x1, c.y1), sym, wires] + X.out).bounds

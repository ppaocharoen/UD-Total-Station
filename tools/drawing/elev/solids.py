"""ผิวที่หันหาผู้มอง (ก้อน 4a) — ทุกชิ้นในโมเดลเป็นทรงตัน แล้วเก็บเฉพาะผิวที่หันหาผู้มอง (ผิวขนานแนวมอง = เส้น ไม่เก็บ)

Face = รูปหลายเหลี่ยมบนแผ่น (u, v) + ความลึก d (ใกล้สุดของผิว) + กลุ่ม (cls) + เลเยอร์/สี
- ผนัง: path × t × bottom..top หักช่องเปิด (ซุ้มโค้ง AR = สี่เหลี่ยม + ครึ่งวงกลมรัศมี w/2 บนยอด)
  ช่องเปิดชนิด door / vent / glass_block → แผ่นปิดช่อง (ทึบ) ที่แนวกลางผนัง · opening = โล่งมองทะลุ
- เสา (column / steel_column) · โครงถัก (truss_chord / truss_web) · อะเสเหล็ก (steel_beam): กล่องตามแกน (b × h ของหน้าตัด)
  ชิ้นยาวที่ความลึกเปลี่ยนมาก (วิ่งเข้าหาผู้มอง) ตัดเป็นท่อน ≤ 0.30 ม. ให้ลำดับบังถูก
  ไม่เขียน: จันทัน แป (อยู่หลังเชิงชาย) · คานคอดิน ตอม่อ (ใต้ดิน/ใต้ผิว) · เสาเอ็น ทับหลัง (อยู่ในผนัง)
- พื้น (finishes floor): ทรงตันจาก ±0.00 ถึงผิวพื้น (ทางลาดเอียงตาม ramp) · เคาน์เตอร์: แผ่นหนา 0.10 ใต้ผิว z
- หลังคา: ขอบ roofs[].outline ผิวเอียงตาม eave/pitch/low หนา 0.01 (ท้องหลังคาบังอย่างเดียว ไม่เขียนเส้น)
- งานผิวแบบแถบ (finishes place shape strip เช่น เชิงชาย ครอบ): กล่องตามแนว segs กว้าง w สูง h (ศูนย์กลางที่ z ของ seg)
"""
import math
from shapely.geometry import Polygon, Point, box as sbox
from . import screens
from shapely.ops import unary_union
from shapely import affinity

SPLIT = 0.30          # ท่อนกล่องที่วิ่งเข้าหาผู้มอง
ROOF_T = 0.01
COUNTER_T = 0.10
STEEL = ('truss_chord', 'truss_web', 'steel_beam', 'steel_column')
INFILL = ('door', 'vent', 'glass_block', 'window', 'block')


class Face:
    __slots__ = ('poly', 'd', 'cls', 'layer', 'color', 'lines', 'src', 'outline', 'part', 'vis', 'screen', 'detail')

    def __init__(self, poly, d, cls, layer='A-ELEV', color=None, lines=True, src='', outline=None, part='side', screen=None, detail=None):
        self.poly, self.d, self.cls, self.layer, self.color, self.lines, self.src = poly, d, cls, layer, color, lines, src
        self.part = part              # 'side' ผิวข้าง/ผิวตั้ง · 'top' ผิวบน (พื้นเอียง หลังคา) · 'bottom' ผิวล่าง (ก้อน 4b เลือกลาย)
        self.vis = None               # พื้นที่ที่มองเห็น (hidden.visible เติมให้)
        self.screen = screen          # 'hole' = ช่องว่างของแผงมองทะลุ (ไม่บัง · ของข้างหลังเป็นเส้นบาง) — ก้อน 4b-2
        self.detail = detail          # แผงมองทะลุ: dict(kind, parts, rect) ให้ elev/patterns เขียนชิ้น
        self.outline = outline        # ท่อนที่ตัดจากผิวใหญ่: เขียนเฉพาะขอบที่อยู่บนขอบผิวเดิม (ไม่มีรอยตัดท่อน)


def _valid(pg):
    if pg.is_empty or pg.area < 1e-7: return None
    return pg if pg.is_valid else pg.buffer(0)


def _ccw(pts):
    a = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1]))
    return pts if a > 0 else pts[::-1]


def prism(V, pts, zb, zt, cls, out, top=True, bottom=False, holes=None, **kw):
    """ทรงตันฐานรูปหลายเหลี่ยม pts · zb/zt = ค่าเดียวหรือรายจุด · holes(i) → รูบนผิวข้างที่ i (พิกัด u, v) หรือ None"""
    pts = [tuple(p[:2]) for p in pts]
    if pts[0] == pts[-1]: pts = pts[:-1]
    n = len(pts)
    zb = zb if isinstance(zb, (list, tuple)) else [zb] * n
    zt = zt if isinstance(zt, (list, tuple)) else [zt] * n
    if sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1])) < 0:
        pts, zb, zt = pts[::-1], zb[::-1], zt[::-1]
    for i in range(n):
        p, q = pts[i], pts[(i + 1) % n]
        nx, ny = q[1] - p[1], -(q[0] - p[0])                       # ตั้งฉากออกนอก (CCW)
        if not V.faces_viewer(nx, ny): continue
        up, uq = V.u(*p), V.u(*q)
        if abs(up - uq) < 1e-6: continue
        j = (i + 1) % n
        pg = Polygon([(up, zb[i]), (uq, zb[j]), (uq, zt[j]), (up, zt[i])])
        if holes:
            h = holes(i)
            if h is not None and not h.is_empty: pg = pg.difference(h)
        pg = _valid(pg)
        if pg is not None: out.append(Face(pg, min(V.d(*p), V.d(*q)), cls, **kw))
    for zz, sgn, want, part in ((zt, 1, top, 'top'), (zb, -1, bottom, 'bottom')):
        if not want: continue
        # ระนาบผ่าน 3 จุด → เวกเตอร์ตั้งฉาก (Newell)
        nx = ny = nz = 0.0
        P3 = [(p[0], p[1], z) for p, z in zip(pts, zz)]
        for a, b in zip(P3, P3[1:] + P3[:1]):
            nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1])
        nx, ny, nz = nx * sgn, ny * sgn, nz * sgn
        if abs(nx) + abs(ny) < 1e-9 or not V.faces_viewer(nx, ny, nz): continue
        sloped_face(V, P3, cls, out, part=part, **kw)


def sloped_face(V, P3, cls, out, **kw):
    """ผิวเอียง (หลังคา ท้องหลังคา ทางลาด): ตัดเป็นแถบตามความลึกทุก SPLIT ให้แต่ละแถบมีความลึกของตัวเอง"""
    if len(P3) < 3 or abs(P3[0][2] - P3[1][2]) < 0 : return
    # ระนาบ z = a·x + b·y + c จาก 3 จุดที่ไม่อยู่แนวเดียวกัน
    import itertools
    best = None
    for p, q, r in itertools.combinations(P3, 3):
        det = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])
        if best is None or abs(det) > abs(best[0]): best = (det, p, q, r)
    det, p, q, r = best
    if abs(det) < 1e-9: return
    a = ((q[2] - p[2]) * (r[1] - p[1]) - (r[2] - p[2]) * (q[1] - p[1])) / det
    b = ((q[0] - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (q[2] - p[2])) / det
    c = p[2] - a * p[0] - b * p[1]
    plan = Polygon([(x, y) for x, y, _ in P3])
    if not plan.is_valid: plan = plan.buffer(0)
    ds = [V.d(x, y) for x, y, _ in P3]; d0, d1 = min(ds), max(ds)
    k = max(1, int(math.ceil((d1 - d0) / SPLIT)))
    full = _valid(Polygon([(V.u(x, y), z) for x, y, z in P3]))
    if full is None: return
    if k == 1: out.append(Face(full, d0, cls, **kw)); return
    ol = full.boundary.buffer(1e-4)
    # แถบความลึก: ในแปลน d = x·lx + y·ly ระหว่าง t0..t1 → ตัดด้วยสี่เหลี่ยมใหญ่หมุนตามทิศมอง
    big = 1e3
    for i in range(k):
        t0, t1 = d0 + (d1 - d0) * i / k, d0 + (d1 - d0) * (i + 1) / k
        band = Polygon([(V.lx * t0 + V.ly * s_, V.ly * t0 - V.lx * s_) for s_ in (-big, big)] +
                       [(V.lx * t1 + V.ly * s_, V.ly * t1 - V.lx * s_) for s_ in (big, -big)])
        g = plan.intersection(band)
        for pg in ([g] if g.geom_type == 'Polygon' else [x for x in getattr(g, 'geoms', []) if x.geom_type == 'Polygon']):
            if pg.area < 1e-8: continue
            pp = _valid(Polygon([(V.u(x, y), a * x + b * y + c) for x, y in pg.exterior.coords]))
            if pp is not None: out.append(Face(pp, t0, cls, outline=ol, **kw))


def box3(V, a, b, bw, bh, cls, out, **kw):
    """กล่องตามแกน a→b (3 มิติ) กว้าง bw (แนวราบตั้งฉากแกน) สูง bh (ตั้งฉากในระนาบตั้ง) · ตัดท่อนตามความลึก"""
    ax, ay, az = a; bx, by, bz = b
    ex, ey, ez = bx - ax, by - ay, bz - az; L = math.sqrt(ex * ex + ey * ey + ez * ez)
    if L < 1e-6: return
    ex, ey, ez = ex / L, ey / L, ez / L
    wx, wy, wz = (ey, -ex, 0.0) if abs(ez) < 0.999 else (1.0, 0.0, 0.0)
    wn = math.sqrt(wx * wx + wy * wy) or 1; wx, wy = wx / wn, wy / wn
    nx, ny, nz = wy * ez - wz * ey, wz * ex - wx * ez, wx * ey - wy * ex   # n = w × e (ขึ้น)
    dd = abs(V.d(ex, ey)) * L
    k = max(1, int(math.ceil(dd / SPLIT)))
    def corners(c0, c1):
        return [(c[0] + wx * sw * bw / 2 + nx * sn * bh / 2, c[1] + wy * sw * bw / 2 + ny * sn * bh / 2, c[2] + wz * sw * bw / 2 + nz * sn * bh / 2)
                for c in (c0, c1) for sw in (-1, 1) for sn in (-1, 1)]
    quads = ((0, 1, 3, 2), (4, 6, 7, 5), (0, 2, 6, 4), (1, 5, 7, 3), (0, 4, 5, 1), (2, 3, 7, 6))
    full = corners(a, b); OL = {}
    if k > 1:
        for qi, q in enumerate(quads):
            pg = _valid(Polygon([(V.u(full[i][0], full[i][1]), full[i][2]) for i in q]))
            if pg is not None: OL[qi] = pg.boundary.buffer(1e-4)
    for s in range(k):
        t0, t1 = s / k, (s + 1) / k
        c0 = (ax + ex * L * t0, ay + ey * L * t0, az + ez * L * t0); c1 = (ax + ex * L * t1, ay + ey * L * t1, az + ez * L * t1)
        cs = corners(c0, c1)
        # 6 ผิว (ดัชนีมุม: c0 = 0..3, c1 = 4..7 · (sw, sn) = (−,−) (−,+) (+,−) (+,+))
        for qi, q in enumerate(quads):
            P = [cs[i] for i in q]
            mx = sum(p[0] for p in P) / 4; my = sum(p[1] for p in P) / 4
            cx = sum(p[0] for p in cs) / 8; cy = sum(p[1] for p in cs) / 8
            # ตั้งฉาก: Newell
            fx = fy = fz = 0.0
            for p1, p2 in zip(P, P[1:] + P[:1]):
                fx += (p1[1] - p2[1]) * (p1[2] + p2[2]); fy += (p1[2] - p2[2]) * (p1[0] + p2[0]); fz += (p1[0] - p2[0]) * (p1[1] + p2[1])
            cz = sum(p[2] for p in cs) / 8; mz = sum(p[2] for p in P) / 4
            if fx * (mx - cx) + fy * (my - cy) + fz * (mz - cz) < 0: fx, fy, fz = -fx, -fy, -fz   # ให้ชี้ออกนอก
            if not V.faces_viewer(fx, fy, fz): continue
            pg = _valid(Polygon([(V.u(p[0], p[1]), p[2]) for p in P]))
            if pg is not None: out.append(Face(pg, min(V.d(p[0], p[1]) for p in P), cls, outline=OL.get(qi), **kw))


def _arch(u0, u1, z0, z1):
    """ช่องซุ้มโค้ง: สี่เหลี่ยม u0..u1 × z0..z1 + ครึ่งวงกลมบนยอด"""
    r = (u1 - u0) / 2
    return unary_union([sbox(u0, z0, u1, z1), Point((u0 + u1) / 2, z1).buffer(r, 32)])


def walls(V, m, out):
    ot = m.get('opening_types') or {}
    byw = {}
    for o in m.get('openings', []): byw.setdefault(o['wall'], []).append(o)
    for w in m.get('walls', []):
        p = w.get('path') or []
        if len(p) < 2 or not w.get('t') or w.get('top', 0) <= 0.001: continue
        if w.get('top', 0) <= 0 or w.get('kind') in ('retaining_rc',) and w.get('top', 0) <= 0.05: continue
        t = w['t']; zb, zt = max(w['bottom'], 0.0), w['top']
        if zt - zb < 0.005: continue
        sk = screens.wall_kind(m, w)
        if sk:                                          # แผงมองทะลุ (บล็อกช่องลม ระแนง แผงเหล็กเฉียง) — ก้อน 4b-2
            screen_wall(V, w, sk, zb, zt, out); continue
        L0 = 0.0
        for (ax, ay), (bx, by) in zip(p, p[1:]):
            L = math.hypot(bx - ax, by - ay)
            if L < 1e-6: continue
            ux, uy = (bx - ax) / L, (by - ay) / L; nx, ny = -uy, ux
            rect = [(ax + nx * t / 2, ay + ny * t / 2), (ax - nx * t / 2, ay - ny * t / 2), (bx - nx * t / 2, by - ny * t / 2), (bx + nx * t / 2, by + ny * t / 2)]
            ops = []
            for o in byw.get(w['id'], []):
                ty = ot.get(o['type'])
                if not ty: continue
                s0, s1 = o['at'] - ty['w'] / 2 - L0, o['at'] + ty['w'] / 2 - L0
                if s1 <= 0 or s0 >= L: continue
                z0 = w['bottom'] + (ty.get('sill') or 0); z1 = z0 + ty['h']
                ops.append((o, ty, max(s0, 0), min(s1, L), z0, z1))

            def holes(i, ops=ops, ax=ax, ay=ay, ux=ux, uy=uy):
                if not ops: return None
                hs = []
                for o, ty, s0, s1, z0, z1 in ops:
                    u0, u1 = sorted((V.u(ax + ux * s0, ay + uy * s0), V.u(ax + ux * s1, ay + uy * s1)))
                    if u1 - u0 < 1e-6: continue
                    hs.append(_arch(u0, u1, z0, z1) if ty.get('shape') == 'arch' else sbox(u0, z0, u1, z1))
                return unary_union(hs) if hs else None
            prism(V, rect, zb, zt, 'wall', out, top=False, holes=holes, src=w['id'])
            for o, ty, s0, s1, z0, z1 in ops:              # แผ่นปิดช่อง (ประตู บล็อก) ที่แนวกลางผนัง
                if ty.get('kind') not in INFILL: continue
                u0, u1 = sorted((V.u(ax + ux * s0, ay + uy * s0), V.u(ax + ux * s1, ay + uy * s1)))
                if u1 - u0 < 1e-6: continue
                dm = V.d(ax + ux * (s0 + s1) / 2, ay + uy * (s0 + s1) / 2)
                sk = screens.opening_kind(ty)
                if sk:
                    fl = V.u(ax + ux * s0, ay + uy * s0) <= V.u(ax + ux * s1, ay + uy * s1)
                    screen_faces(sk, u0, z0, u1, z1, dm, fl, o['id'], out); continue
                out.append(Face(sbox(u0, z0, u1, z1), dm, 'infill_' + ty['kind'], src=o['id']))
            L0 += L


def screen_faces(sk, u0, z0, u1, z1, d, from_left, src, out):
    solid, hole, parts = screens.split(sk[0], sk[1], u0, z0, u1, z1, from_left)
    det = dict(kind=sk[0], parts=parts, rect=(u0, z0, u1, z1))
    if not solid.is_empty: out.append(Face(solid, d, 'screen', lines=False, src=src, detail=det))
    if not hole.is_empty: out.append(Face(hole, d, 'screen_hole', lines=False, src=src, screen='hole'))


def screen_wall(V, w, sk, zb, zt, out):
    """ผนังแผงมองทะลุ: เขียนเฉพาะผิวด้านที่หันหาผู้มอง (ผิวปลายบางไม่เขียน)"""
    t = w['t']; p = w['path']
    for (ax, ay), (bx, by) in zip(p, p[1:]):
        L = math.hypot(bx - ax, by - ay)
        if L < 1e-6: continue
        ux, uy = (bx - ax) / L, (by - ay) / L
        for sg in (1, -1):
            nx, ny = -uy * sg, ux * sg
            if not V.faces_viewer(nx, ny): continue
            pa, pb = (ax + nx * t / 2, ay + ny * t / 2), (bx + nx * t / 2, by + ny * t / 2)
            ua, ub = V.u(*pa), V.u(*pb)
            if abs(ua - ub) < 1e-6: continue
            screen_faces(sk, min(ua, ub), zb, max(ua, ub), zt, min(V.d(*pa), V.d(*pb)), ua < ub, w['id'], out)


def members(V, m, out):
    N = {n['id']: n for n in m.get('nodes', [])}; S = {s['id']: s for s in m.get('sections', [])}
    for x in m.get('members', []):
        ty = x.get('type')
        if ty not in ('column',) + STEEL: continue
        i, j = N.get(x['i']), N.get(x['j'])
        if not i or not j: continue
        if max(i['z'], j['z']) <= 0.0: continue                       # ใต้ดิน (ตอม่อ)
        s = S.get(x['section'], {}); b, h = s.get('b', 0.1), s.get('h', 0.1)
        a = (i['x'], i['y'], max(i['z'], 0.0)); c = (j['x'], j['y'], max(j['z'], 0.0))
        if ty == 'column' or ty == 'steel_column':
            if abs(i['x'] - j['x']) < 1e-6 and abs(i['y'] - j['y']) < 1e-6:
                z0, z1 = sorted((a[2], c[2]))
                prism(V, [(i['x'] - b / 2, i['y'] - h / 2), (i['x'] + b / 2, i['y'] - h / 2), (i['x'] + b / 2, i['y'] + h / 2), (i['x'] - b / 2, i['y'] + h / 2)],
                      z0, z1, 'column' if ty == 'column' else 'steel', out, top=False, src=x['id'],
                      **({} if ty == 'column' else dict(layer='A-ELEV-STEL')))
                continue
        box3(V, a, c, b, h, 'steel', out, layer='A-ELEV-STEL', src=x['id'])


def floors(V, m, out):
    for f in m.get('finishes', []):
        if f.get('kind') != 'floor' or not f.get('polygon'): continue
        pts = [tuple(p[:2]) for p in f['polygon']]; z = f.get('z', 0.0)
        rp = f.get('ramp'); zt = z
        if rp:
            x0, y0, x1, y1 = Polygon(pts).bounds; d = rp.get('dir', '+X')
            def zr(x, y):
                t = {'+X': (x - x0) / (x1 - x0), '-X': (x1 - x) / (x1 - x0), '+Y': (y - y0) / (y1 - y0), '-Y': (y1 - y) / (y1 - y0)}.get(d, 1)
                return rp['low'] + (rp['high'] - rp['low']) * max(0, min(1, t))
            zt = [zr(*p) for p in pts]
        if (max(zt) if isinstance(zt, list) else zt) <= 0.001: continue
        prism(V, pts, 0.0, zt, 'floor', out, top=bool(rp), src=f['id'])


def counters(V, m, out):
    for c in m.get('finishes', []):
        if c.get('kind') != 'counter': continue
        z = c.get('z', 0.9)
        shapes = [[(r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3])] for r in c.get('rects', [])]
        if c.get('polygon'): shapes.append([tuple(p[:2]) for p in c['polygon']])
        for pts in shapes: prism(V, pts, z - COUNTER_T, z, 'counter', out, top=False, src=c['id'])


def roof_z(r):
    """ผิวแผ่นหลังคา z(x, y) — เพิง (form shed): ขอบต่ำ = eave ด้าน low · ลาด pitch°"""
    xs = [p[0] for p in r['outline']]; ys = [p[1] for p in r['outline']]
    s = math.tan(math.radians(r.get('pitch', 0))); e = r.get('eave', 3.0); lo = r.get('low')
    f = {'y2': lambda x, y: e + (max(ys) - y) * s, 'y1': lambda x, y: e + (y - min(ys)) * s,
         'x2': lambda x, y: e + (max(xs) - x) * s, 'x1': lambda x, y: e + (x - min(xs)) * s}.get(lo)
    return f or (lambda x, y: e)


def roofs(V, m, out):
    for r in m.get('roofs', []):
        if not r.get('outline'): continue
        zf = roof_z(r); pts = [tuple(p[:2]) for p in r['outline']]
        zt = [zf(*p) for p in pts]; zb = [z - ROOF_T for z in zt]
        prism(V, pts, zb, zt, 'roof', out, top=True, layer='A-ELEV-ROOF', src=r['id'])
        prism(V, pts, zb, zt, 'roof_soffit', out, top=False, bottom=True, layer='A-ELEV-ROOF', lines=False, src=r['id'] + ':soffit')


def strips(V, m, out):
    """งานผิวแบบแถบ (place shape strip): เชิงชาย ครอบ — กล่องตาม segs"""
    for f in m.get('finishes', []):
        for pc in f.get('place') or []:
            if pc.get('shape') != 'strip': continue
            w, h = pc.get('w', 0.02), pc.get('h', 0.02)
            for a, b in pc.get('segs') or []:
                if len(a) < 3: continue
                box3(V, tuple(a), tuple(b), w, h, 'trim', out, layer='A-ELEV-ROOF', src=f['id'])


PANEL_KINDS = (('กระจกเงา', 'mirror', 'A-ELEV-DOOR'),)      # ก้อน 4b-1 · ป้าย (4b-3) เพิ่มทีหลัง
PANEL_T = 0.005


def panel_rect(V, pc):
    """แผ่นติดผนัง (place shape panel: xyz = กลางแผ่น · rot = ทิศที่หน้าแผ่นหัน ° · w × h) → (u0, z0, u1, z1, d) หรือ None ถ้าไม่หันหาผู้มอง"""
    x, y, z = pc['xyz']; r = math.radians(pc.get('rot', 0))
    nx, ny = math.cos(r), math.sin(r)
    if not V.faces_viewer(nx, ny): return None
    tx, ty = -ny, nx; w, h = pc.get('w', 0.5), pc.get('h', 0.5)
    ua, ub = sorted((V.u(x - tx * w / 2, y - ty * w / 2), V.u(x + tx * w / 2, y + ty * w / 2)))
    return ua, z - h / 2, ub, z + h / 2, V.d(x + nx * PANEL_T, y + ny * PANEL_T)


def panels(V, m, out):
    """แผ่นติดผนัง (กระจกเงา) — ผิวบาง ๆ หน้าผนัง ไม่เขียนเส้นเอง (elev/patterns วาดกรอบ+ลาย ตัดตามส่วนที่มองเห็น)"""
    for f in m.get('finishes', []):
        k = next((x for x in PANEL_KINDS if x[0] in (f.get('spec') or '')), None)
        if not k: continue
        for i, pc in enumerate(f.get('place') or []):
            if pc.get('shape') != 'panel': continue
            r = panel_rect(V, pc)
            if r is None or r[2] - r[0] < 1e-6: continue
            out.append(Face(sbox(r[0], r[1], r[2], r[3]), r[4], k[1], layer=k[2], lines=False, src=f'{f["id"]}#{i}'))


def mouldings(V, m, out):
    """บัวซุ้มโค้ง (place shape arch_moulding · ก้อน 4b-3): แถบกว้าง w ห่างขอบช่อง gap ยื่นจากผิวผนัง d · ขาลงถึงท้องช่อง"""
    ot = m.get('opening_types') or {}; W = {w['id']: w for w in m.get('walls', [])}
    O = {o['id']: o for o in m.get('openings', [])}
    for f in m.get('finishes', []):
        for pc in f.get('place') or []:
            if pc.get('shape') != 'arch_moulding': continue
            w, o = W.get(pc.get('wall')), O.get(pc.get('opening'))
            ty = ot.get(o['type']) if o else None
            if not w or not ty: continue
            t = w['t']; L0 = 0.0; p = w['path']
            for (ax, ay), (bx, by) in zip(p, p[1:]):
                L = math.hypot(bx - ax, by - ay); s0 = o['at'] - ty['w'] / 2 - L0; s1 = s0 + ty['w']; L0 += L
                if s0 < -1e-6 or s1 > L + 1e-6: continue
                ux, uy = (bx - ax) / L, (by - ay) / L
                nx, ny = (-uy, ux) if pc.get('side', 'L') == 'L' else (uy, -ux)
                if not V.faces_viewer(nx, ny): continue
                g, bw, md = pc.get('gap', 0.1), pc.get('w', 0.1), pc.get('d', 0.05)
                ua, ub = sorted((V.u(ax + ux * s0, ay + uy * s0), V.u(ax + ux * s1, ay + uy * s1)))
                z0 = w['bottom'] + (ty.get('sill') or 0); z1 = z0 + ty['h']
                a = _arch(ua, ub, z0, z1) if ty.get('shape') == 'arch' else sbox(ua, z0, ub, z1)
                band = a.buffer(g + bw, 32).difference(a.buffer(g, 32)).intersection(sbox(ua - 1, z0, ub + 1, z1 + 2))
                if not pc.get('legs', True): band = band.intersection(sbox(ua - 1, z1, ub + 1, z1 + 2))
                pm = (ax + ux * (s0 + s1) / 2 + nx * (t / 2 + md), ay + uy * (s0 + s1) / 2 + ny * (t / 2 + md))
                pg = _valid(band)
                if pg is not None: out.append(Face(pg, V.d(*pm), 'moulding', src=f['id']))


def build(V, m):
    out = []
    mouldings(V, m, out)
    walls(V, m, out); members(V, m, out); floors(V, m, out); counters(V, m, out); roofs(V, m, out); strips(V, m, out); panels(V, m, out)
    return out

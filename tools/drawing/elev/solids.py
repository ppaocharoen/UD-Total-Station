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
from shapely.geometry import Polygon, Point, LineString, box as sbox
from . import screens
from shapely.ops import unary_union
from shapely import affinity

SPLIT = 0.30          # ท่อนกล่องที่วิ่งเข้าหาผู้มอง
ROOF_T = 0.03          # ความหนาแผ่นหลังคาที่เห็นบนรูปด้าน = ความสูงลอนแผ่น (ต้นฉบับ ท12 แถบแผ่น 0.03 ใต้ครอบ · Earth 10 ธ.ค. 2569)
COUNTER_T = 0.10
STEEL = ('truss_chord', 'truss_web', 'steel_beam', 'steel_column')
INFILL = ('door', 'vent', 'glass_block', 'window', 'block')
DOOR_LEAF_T = 0.035     # บานประตูที่ถูกตัดในรูปตัด (หนา)


from shapely import set_precision


class Face:
    __slots__ = ('poly', 'd', 'cls', 'layer', 'color', 'lines', 'src', 'outline', 'part', 'vis', 'screen', 'detail', 'hid', 'fin', 'cut')

    def __init__(self, poly, d, cls, layer='A-ELEV', color=None, lines=True, src='', outline=None, part='side', screen=None, detail=None, fin=None):
        poly = set_precision(poly, 1e-7) or poly                     # ปัดพิกัด (−4.1000000000000005 → −4.1) ให้ผิวที่ต่อกันรวมผืนสนิท ไม่เหลือรอยต่อ (เสา|ผนังหลัง รอบ 4)
        self.poly, self.d, self.cls, self.layer, self.color, self.lines, self.src = poly, d, cls, layer, color, lines, src
        self.fin = fin                # ป้ายผิวผนัง (mark) — ผนังระนาบเดียวกันที่ป้ายต่างกันไม่รวมผืน เห็นรอยต่อเต็มแนว (Earth 10 ธ.ค. 2569 รอบ 3)
        self.part = part              # 'side' ผิวข้าง/ผิวตั้ง · 'top' ผิวบน (พื้นเอียง หลังคา) · 'bottom' ผิวล่าง (ก้อน 4b เลือกลาย)
        self.vis = None               # พื้นที่ที่มองเห็น (hidden.visible เติมให้)
        self.screen = screen          # 'hole' = ช่องว่างของแผงมองทะลุ (ไม่บัง · ของข้างหลังเป็นเส้นบาง) — ก้อน 4b-2
        self.detail = detail          # แผงมองทะลุ: dict(kind, parts, rect) ให้ elev/patterns เขียนชิ้น
        self.outline = outline        # ท่อนที่ตัดจากผิวใหญ่: เขียนเฉพาะขอบที่อยู่บนขอบผิวเดิม (ไม่มีรอยตัดท่อน)
        self.cut = False              # รูปตัด (ก้อน 5): ผิวที่อยู่บนระนาบตัด = หน้าตัด (sect/ เขียนเส้นหนา + แรเงา)
        self.hid = None               # เส้นที่เขียนเป็นเส้นประเมื่อถูกบัง (ผิวทางลาด/ชานพักหลังคัน — ต้นฉบับ ท12 · Earth 10 ธ.ค. 2569)


# ---------- รูปตัด (ก้อน 5 · sect/) ----------
# CLIP = (lx, ly, d0): เก็บเฉพาะส่วนที่ความลึก d = x·lx + y·ly ≥ d0 (เลยแนวตัดไปทางทิศมอง) — ทรงตันถูกตัดด้วยระนาบ
# ผิวใหม่ที่เกิดบนระนาบ = หน้าตัด (Face.cut) · ผิวแบนที่ไม่ผ่าน prism/box3 กรองทิ้งท้าย build ถ้าอยู่หน้าระนาบ
CLIP = None
CUT_TOL = 1e-6


def _dist(p):
    lx, ly, d0 = CLIP
    return p[0] * lx + p[1] * ly - d0


def _clip_poly(pts, zb, zt):
    """ตัดรูปหลายเหลี่ยมในแปลน (+ z ล่าง/บนรายจุด) ด้วยระนาบตัด (Sutherland–Hodgman ระนาบเดียว)"""
    if CLIP is None: return pts, zb, zt
    n = len(pts); P, B, T = [], [], []
    for i in range(n):
        j = (i + 1) % n; dp, dq = _dist(pts[i]), _dist(pts[j])
        if dp >= -CUT_TOL: P.append(pts[i]); B.append(zb[i]); T.append(zt[i])
        if (dp > CUT_TOL and dq < -CUT_TOL) or (dp < -CUT_TOL and dq > CUT_TOL):
            t = dp / (dp - dq)
            P.append((pts[i][0] + (pts[j][0] - pts[i][0]) * t, pts[i][1] + (pts[j][1] - pts[i][1]) * t))
            B.append(zb[i] + (zb[j] - zb[i]) * t); T.append(zt[i] + (zt[j] - zt[i]) * t)
    return P, B, T


def _valid(pg):
    if pg.is_empty or pg.area < 1e-7: return None
    return pg if pg.is_valid else pg.buffer(0)


def _ccw(pts):
    a = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1]))
    return pts if a > 0 else pts[::-1]


def side_mark(V, mark, nx, ny):
    """รูปตัด/รูปด้านแบบขยาย (มีระนาบตัด): ป้ายผิวด้านที่หันหาผู้มอง: mark "ซ้าย|ขวา" ตามทิศแนวผนัง (ซ้าย = ด้านตั้งฉาก (nx, ny)) — ผนังระนาบเดียวกันที่ผิวด้านที่เห็นเหมือนกัน
    รวมผืน ไม่มีรอยต่อ (ต้นฉบับ ท12 A.6.05 T.2 W-B4|W-B6 ด้านในผิว 2 ทั้งคู่ · ด้านนอก 1 | 1+4 ยังเห็นรอยต่อ — Earth 17 ธ.ค. 2569)"""
    if CLIP is None or not mark or '|' not in mark: return mark          # รูปด้าน A.3 คงกติกาเดิม (mark ทั้งสองด้าน · Earth ผ่าน 10 ธ.ค. 2569)
    a, b = mark.split('|', 1)
    if V.faces_viewer(nx, ny): return a
    if V.faces_viewer(-nx, -ny): return b
    return mark


def prism(V, pts, zb, zt, cls, out, top=True, bottom=False, holes=None, sides=True, hid=False, **kw):
    """ทรงตันฐานรูปหลายเหลี่ยม pts · zb/zt = ค่าเดียวหรือรายจุด · holes(i) → รูบนผิวข้างที่ i (พิกัด u, v) หรือ None"""
    pts = [tuple(p[:2]) for p in pts]
    if pts[0] == pts[-1]: pts = pts[:-1]
    n = len(pts)
    zb = zb if isinstance(zb, (list, tuple)) else [zb] * n
    zt = zt if isinstance(zt, (list, tuple)) else [zt] * n
    if sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1])) < 0:
        pts, zb, zt = pts[::-1], zb[::-1], zt[::-1]
    if CLIP is not None:
        pts, zb, zt = _clip_poly(pts, zb, zt); n = len(pts)
        if n < 3: return
    for i in range(n if sides else 0):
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
        if pg is not None:
            fc = Face(pg, min(V.d(*p), V.d(*q)), cls, **kw); out.append(fc)
            if CLIP is not None and abs(_dist(p)) < 1e-5 and abs(_dist(q)) < 1e-5: fc.cut = True
            if hid: fc.hid = LineString([(up, zt[i]), (uq, zt[j])])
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


def box3(V, a, b, bw, bh, cls, out, top_color=None, roll=0.0, **kw):
    """กล่องตามแกน a→b (3 มิติ) กว้าง bw (แนวราบตั้งฉากแกน) สูง bh (ตั้งฉากในระนาบตั้ง) · ตัดท่อนตามความลึก
    top_color: สีของผิวด้านบน (ผิวบนครอบที่เห็นเอียงจากด้านชายคาต่ำ = สีผิวบนหลังคา)"""
    if CLIP is not None:                             # รูปตัด: ตัดแกนชิ้นที่ระนาบ (ปลายบนระนาบ = หน้าตัด)
        da, db = _dist(a), _dist(b)
        if da < -CUT_TOL and db < -CUT_TOL: return
        if da < -CUT_TOL or db < -CUT_TOL:
            t = da / (da - db); x = tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
            a, b = (x, b) if da < 0 else (a, x)
    ax, ay, az = a; bx, by, bz = b
    ex, ey, ez = bx - ax, by - ay, bz - az; L = math.sqrt(ex * ex + ey * ey + ez * ez)
    if L < 1e-6: return
    ex, ey, ez = ex / L, ey / L, ez / L
    wx, wy, wz = (ey, -ex, 0.0) if abs(ez) < 0.999 else (1.0, 0.0, 0.0)
    wn = math.sqrt(wx * wx + wy * wy) or 1; wx, wy = wx / wn, wy / wn
    nx, ny, nz = wy * ez - wz * ey, wz * ex - wx * ez, wx * ey - wy * ex   # n = w × e (ขึ้น)
    if roll:                                         # หมุนหน้าตัดรอบแกน (place.roll องศา · ทิศเดียวกับ 3D boxBetween angleDeg) — แผ่นครอบวางตามลาด
        cr, sr = math.cos(math.radians(roll)), math.sin(math.radians(roll))
        (wx, wy, wz), (nx, ny, nz) = (cr * wx - sr * nx, cr * wy - sr * ny, cr * wz - sr * nz), (sr * wx + cr * nx, sr * wy + cr * ny, sr * wz + cr * nz)
    dd = abs(V.d(ex, ey)) * L
    k = max(1, int(math.ceil(dd / SPLIT)))
    def corners(c0, c1):
        return [(c[0] + wx * sw * bw / 2 + nx * sn * bh / 2, c[1] + wy * sw * bw / 2 + ny * sn * bh / 2, c[2] + wz * sw * bw / 2 + nz * sn * bh / 2)
                for c in (c0, c1) for sw in (-1, 1) for sn in (-1, 1)]
    quads = ((0, 1, 3, 2), (4, 6, 7, 5), (0, 2, 6, 4), (1, 5, 7, 3), (0, 4, 5, 1), (2, 3, 7, 6))
    full = corners(a, b); OL = {}
    if k > 1:
        for qi, q in enumerate(quads):
            if qi < 2: continue                      # ผิวปลาย (ไม่ถูกตัดท่อน) ไม่ต้องมีเส้นรอบเดิม → รวมผืนกับชิ้นที่ชนได้ (มุมอะเสเหล็ก)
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
            if pg is None: continue
            kk = kw
            if top_color is not None and fz > 0.7 * math.sqrt(fx * fx + fy * fy + fz * fz): kk = dict(kw, color=top_color)
            fc = Face(pg, min(V.d(p[0], p[1]) for p in P), cls, outline=OL.get(qi), **kk); out.append(fc)
            if CLIP is not None and qi < 2 and abs(_dist((sum(p[0] for p in P) / 4, sum(p[1] for p in P) / 4))) < 1e-4: fc.cut = True


def _arch(u0, u1, z0, z1):
    """ช่องซุ้มโค้ง: สี่เหลี่ยม u0..u1 × z0..z1 + ครึ่งวงกลมบนยอด"""
    r = (u1 - u0) / 2
    return unary_union([sbox(u0, z0, u1, z1), Point((u0 + u1) / 2, z1).buffer(r, 32)])


def _cross_op(ax, ay, ux, uy, L, ops):
    """ช่องเปิดที่ระนาบตัดผ่าน (รูปตัด) → (o, ty, s0, s1, z0, z1, s ที่ตัด) หรือ None"""
    da, db = _dist((ax, ay)), _dist((ax + ux * L, ay + uy * L))
    if (da > CUT_TOL) == (db > CUT_TOL) or abs(da - db) < 1e-12: return None
    sc = L * da / (da - db)
    for o, ty, s0, s1, z0, z1 in ops:
        if s0 + 1e-6 < sc < s1 - 1e-6: return (o, ty, s0, s1, z0, z1, sc)
    return None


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
        mid = ((p[0][0] + p[-1][0]) / 2, (p[0][1] + p[-1][1]) / 2)
        zs = floor_surface(m, *mid)
        if zs is not None and zt + (w.get('rise') or 0) / 2 <= zs - 1e-3 and not w.get('attached') and CLIP is None: continue      # ผนังใต้ผิวพื้น (ผนังโครงทางลาด RW) ไม่เห็นในรูปด้าน · รูปตัดเห็นหน้าตัด (กล่องทางลาด 5b-2)
        rise = w.get('rise') or 0.0; Ltot = sum(math.hypot(b_[0] - a_[0], b_[1] - a_[1]) for a_, b_ in zip(p, p[1:])) or 1.0
        wcls = 'curb' if w.get('attached') else 'wall'
        sk = screens.wall_kind(m, w)
        if sk:                                          # แผงมองทะลุ (บล็อกช่องลม ระแนง แผงเหล็กเฉียง) — ก้อน 4b-2
            screen_wall(V, w, sk, zb, zt, out); continue
        L0 = 0.0
        for (ax, ay), (bx, by) in zip(p, p[1:]):
            L = math.hypot(bx - ax, by - ay)
            if L < 1e-6: continue
            ux, uy = (bx - ax) / L, (by - ay) / L; nx, ny = -uy, ux
            zfs = [floor_top(m, (ax + bx) / 2 + nx * sg * (t / 2 + 0.02), (ay + by) / 2 + ny * sg * (t / 2 + 0.02)) for sg in (1, -1)]
            zfs = [z for z in zfs if z is not None]
            zbs = zb if CLIP is not None else max([zb] + [z for z in zfs if z < zt])    # รูปตัด: ผนังลงถึงหลังคาน (ไม่มีแถบขอบพื้น) · โคนผนังใต้ผิวพื้นสำเร็จ (บนคาน) อยู่ในแถบขอบพื้น — รูปด้านเริ่มผนังที่ผิวพื้น (ต้นฉบับ ท12)
            rect = [(ax + nx * t / 2, ay + ny * t / 2), (ax - nx * t / 2, ay - ny * t / 2), (bx - nx * t / 2, by - ny * t / 2), (bx + nx * t / 2, by + ny * t / 2)]
            fin = side_mark(V, w.get('mark'), nx, ny)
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
            if zbs > 1e-3 and not w.get('attached') and CLIP is None:   # ใต้ผนังถึงผิวพื้น = แถบขอบพื้น (หน้าคานเสมอผนัง — ต้นฉบับ ท12) · รูปตัดมีคานจริงจาก sect/struct (Earth 11 ธ.ค. 2569)
                prism(V, rect, 0.0, zbs, 'floor', out, top=False, src=w['id'] + ':base')
            if rise:                                         # ผนังลาด (คันทางลาด rise) — ท้อง/ยอดเพิ่มตามระยะตามแนว
                r0, r1 = rise * L0 / Ltot, rise * (L0 + L) / Ltot
                prism(V, rect, [zbs + r0, zbs + r0, zbs + r1, zbs + r1], [zt + r0, zt + r0, zt + r1, zt + r1], wcls, out, top=True, src=w['id'], fin=fin)   # ยอดคันลาดหันหาผู้มองด้านข้าง (รอบ 4)
            else:
                xop = _cross_op(ax, ay, ux, uy, L, ops) if CLIP is not None else None
                if xop is None:
                    prism(V, rect, zbs, zt, wcls, out, top=False, holes=holes, src=w['id'], fin=fin)
                else:                                        # รูปตัดผ่านช่องเปิด: แยกผนังรอบช่อง → หน้าตัดเว้นช่อง (ต้นฉบับ ท12 A.4.01 ประตู B · A.4.04 บล็อกแก้วกริด 4 — 5c-3)
                    o, ty, s0, s1, z0, z1, sc = xop
                    def rs(a, b):
                        return [(ax + ux * a + nx * t / 2, ay + uy * a + ny * t / 2), (ax + ux * a - nx * t / 2, ay + uy * a - ny * t / 2),
                                (ax + ux * b - nx * t / 2, ay + uy * b - ny * t / 2), (ax + ux * b + nx * t / 2, ay + uy * b + ny * t / 2)]
                    for a, b, za, zc in ((0, s0, zbs, zt), (s1, L, zbs, zt), (s0, s1, zbs, z0), (s0, s1, z1, zt)):
                        if b - a > 1e-6 and zc - za > 1e-6: prism(V, rs(a, b), za, zc, wcls, out, top=False, holes=holes, src=w['id'], fin=fin)
                    if ty.get('kind') in INFILL and ty.get('kind') != 'door':   # บล็อกแก้ว/ช่องลมที่ถูกตัด = หน้าตัดเต็มหนาผนัง (เส้นรอยต่อก้อน: sect/cut)
                        px, py = ax + ux * sc, ay + uy * sc
                        ua, ub = sorted((V.u(px + nx * t / 2, py + ny * t / 2), V.u(px - nx * t / 2, py - ny * t / 2)))
                        fc = Face(sbox(ua, z0, ub, z1), V.d(px, py), 'cut_infill', src=o['id'], detail=dict(kind=(ty.get('look') or {}).get('style') or ty['kind'], cell=(ty.get('look') or {}).get('cell') or 0.2))
                        fc.cut = True; out.append(fc)
                    lk = ty.get('look') or {}
                    if ty.get('kind') == 'door' and lk.get('style') != 'slide_hung':   # ประตูบานเปิดที่ถูกตัด: บานปิดกลางผนัง + วงกบบน (ต้นฉบับ ท12 A.4.01 หน้าห้องส้วม · Earth 11 ธ.ค. 2569)
                        px, py = ax + ux * sc, ay + uy * sc; uc = V.u(px, py); fr = lk.get('frame') or 0.05
                        lw = min(DOOR_LEAF_T, t) / 2; lh = (lk.get('leaf') or [0, z1 - z0 - fr])[1]
                        zl0 = max(z0, z1 - fr - lh)
                        for src_, zz0, zz1, hw in ((o['id'], zl0, z1 - fr, lw), (o['id'] + ':head', z1 - fr, z1, t / 2)):
                            if zz1 - zz0 < 1e-4: continue
                            fc = Face(sbox(uc - hw, zz0, uc + hw, zz1), V.d(px, py), 'door_leaf', src=src_, layer='A-ELEV-DOOR'); fc.cut = True; out.append(fc)
                    ops = [q for q in ops if q[0] is not o]
            for o, ty, s0, s1, z0, z1 in ops:              # แผ่นปิดช่อง (ประตู บล็อก) ที่แนวกลางผนัง
                u0, u1 = sorted((V.u(ax + ux * s0, ay + uy * s0), V.u(ax + ux * s1, ay + uy * s1)))
                if u1 - u0 < 1e-6: continue
                dm = V.d(ax + ux * (s0 + s1) / 2, ay + uy * (s0 + s1) / 2)
                if ty.get('kind') == 'opening':            # ช่องโล่ง: ของที่มองผ่านช่องเขียนเส้นบางสี 8 ไม่ใส่ลาย (ต้นฉบับ ท12 A.3.03 · Earth 10 ธ.ค. 2569 ภาพ 9)
                    hz = _arch(u0, u1, z0, z1) if ty.get('shape') == 'arch' else sbox(u0, z0, u1, z1)
                    out.append(Face(hz, dm - t / 2 - 1e-3, 'open_hole', lines=False, src=o['id'], screen='hole')); continue
                if ty.get('kind') not in INFILL: continue
                sk = screens.opening_kind(ty)
                if sk:
                    fl = V.u(ax + ux * s0, ay + uy * s0) <= V.u(ax + ux * s1, ay + uy * s1)
                    screen_faces(sk, u0, z0, u1, z1, dm, fl, o['id'], out); continue
                out.append(Face(sbox(u0, z0, u1, z1), dm, 'infill_' + ty['kind'], src=o['id']))
            L0 += L


HUNG = dict(gap=0.01, leaf=0.04, track_d=0.06, track_h=0.10, over=0.05)   # บานเลื่อนรางแขวนมองด้านข้าง


def hung_doors(V, m, out):
    """บานเลื่อนรางแขวน (look.style slide_hung · look.hang = ด้าน L/R ของผนัง) มองด้านข้าง: บาน (ตำแหน่งปิด) + รางแขวน ยื่นจากผิวผนัง
    เฉพาะผนังที่เห็นสัน (ผนังตั้งฉากรูปด้าน) — มองตรงหน้าเขียนโดย elev/fixtures.doors (Earth 10 ธ.ค. 2569 รอบ 3)"""
    ot = m.get('opening_types') or {}; W = {w['id']: w for w in m.get('walls', [])}
    for o in m.get('openings', []):
        ty = ot.get(o['type']) or {}; lk = ty.get('look') or {}
        if lk.get('style') != 'slide_hung' or lk.get('hang') not in ('L', 'R'): continue
        w = W.get(o['wall']); p = (w or {}).get('path') or []
        if len(p) != 2: continue
        (ax, ay), (bx, by) = p[0][:2], p[1][:2]; L = math.hypot(bx - ax, by - ay)
        if L < 1e-6: continue
        ux, uy = (bx - ax) / L, (by - ay) / L
        nx, ny = (uy, -ux) if lk['hang'] == 'R' else (-uy, ux)
        side = abs(nx * V.lx + ny * V.ly) <= 0.3                       # เห็นสัน (มองด้านข้าง)
        pw, ph = lk.get('panel') or [ty['w'], ty['h']]
        z0 = w['bottom'] + (ty.get('sill') or 0); H = z0 + ph
        s_lo, s_hi = o['at'] - ty['w'] / 2, L - (o['at'] + ty['w'] / 2)
        if s_lo >= s_hi: t0, t1 = max(0.0, o['at'] - ty['w'] / 2 - min(s_lo, ty['w'] - 0.1)), o['at'] + ty['w'] / 2 + HUNG['over']
        else: t0, t1 = o['at'] - ty['w'] / 2 - HUNG['over'], min(L, o['at'] + ty['w'] / 2 + min(s_hi, ty['w'] - 0.1))
        f0 = w['t'] / 2
        def rect(s0, s1, o0, o1):
            return [(ax + ux * s0 + nx * (f0 + o0), ay + uy * s0 + ny * (f0 + o0)), (ax + ux * s1 + nx * (f0 + o0), ay + uy * s1 + ny * (f0 + o0)),
                    (ax + ux * s1 + nx * (f0 + o1), ay + uy * s1 + ny * (f0 + o1)), (ax + ux * s0 + nx * (f0 + o1), ay + uy * s0 + ny * (f0 + o1))]
        g = HUNG['gap']
        if not side:                                                     # มองตรงหน้า: รางเป็นชิ้นทึบบังขอบช่องผนังข้างหลัง (เส้นรางเขียนโดย fixtures.doors) — รอบ 4
            prism(V, rect(t0, t1, 0.0, HUNG['track_d']), H, H + HUNG['track_h'], 'door_track', out, top=False, lines=False, layer='A-ELEV-DOOR', src=o['id'] + ':track')
            continue
        prism(V, rect(o['at'] - pw / 2, o['at'] + pw / 2, g, g + HUNG['leaf']), z0, H, 'door_leaf', out, top=False, layer='A-ELEV-DOOR', src=o['id'])
        prism(V, rect(t0, t1, 0.0, HUNG['track_d']), H, H + HUNG['track_h'], 'door_leaf', out, top=False, layer='A-ELEV-DOOR', src=o['id'] + ':track')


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
        if CLIP is not None:                         # รูปตัด: แผงที่ระนาบตัดผ่าน → หน้าตัดความหนาแผง (ระแนง · ต้นฉบับ ท12 A.4.01/02 · Earth 11 ธ.ค. 2569 5d)
            da, db = _dist((ax, ay)), _dist((bx, by))
            if (da > CUT_TOL and db < -CUT_TOL) or (da < -CUT_TOL and db > CUT_TOL):
                f_ = da / (da - db); px, py = ax + (bx - ax) * f_, ay + (by - ay) * f_
                us = [V.u(px - uy * t / 2, py + ux * t / 2), V.u(px + uy * t / 2, py - ux * t / 2)]
                if abs(us[1] - us[0]) > 1e-6:
                    fc = Face(sbox(min(us), zb, max(us), zt), V.d(px, py), 'cut_infill', src=w['id']); fc.cut = True; out.append(fc)
        for sg in (1, -1):
            nx, ny = -uy * sg, ux * sg
            if not V.faces_viewer(nx, ny): continue
            pa, pb = (ax + nx * t / 2, ay + ny * t / 2), (bx + nx * t / 2, by + ny * t / 2)
            ua, ub = V.u(*pa), V.u(*pb)
            if abs(ua - ub) < 1e-6: continue
            screen_faces(sk, min(ua, ub), zb, max(ua, ub), zt, min(V.d(*pa), V.d(*pb)), ua < ub, w['id'], out)


def floor_top(m, x, y):
    """ผิวพื้นสำเร็จสูงสุดที่จุด (x, y) (ไม่นับทางลาด) — None ถ้าไม่มีพื้น"""
    zs = [f.get('z', 0.0) for f in m.get('finishes', []) if f.get('kind') == 'floor' and f.get('polygon') and not f.get('ramp')
          and Polygon([tuple(p[:2]) for p in f['polygon']]).buffer(1e-6).contains(Point(x, y))]
    return max(zs) if zs else None


def _post_flush(x, n, b, N, m):
    """รูปตัด: ดั้งที่ปลายอะเส → เลื่อนตามแนวอะเสให้ผิวนอกดั้งเสมอปลายอะเส (เฉพาะแบบ · โมเดล/SAP คงแกนเดิม — Earth 11 ธ.ค. 2569 รูปตัด E)"""
    if 'ดั้ง' not in (x.get('note') or '') + (x.get('mark') or ''): return 0.0, 0.0
    for y in m.get('members', []):
        if y.get('type') != 'steel_beam': continue
        p, q = N.get(y['i']), N.get(y['j'])
        if not p or not q or abs(p['z'] - q['z']) > 0.05 or abs(p['z'] - n['z']) > 0.15: continue
        L = math.hypot(q['x'] - p['x'], q['y'] - p['y'])
        if L < 1e-6: continue
        ux, uy = (q['x'] - p['x']) / L, (q['y'] - p['y']) / L
        rx, ry = n['x'] - p['x'], n['y'] - p['y']
        if abs(rx * uy - ry * ux) > 0.03: continue                     # ไม่อยู่บนแนวอะเส
        t = rx * ux + ry * uy
        for t_end, sg in ((0.0, 1), (L, -1)):
            gap = (t - t_end) * sg - b / 2                             # ระยะผิวนอกดั้งถึงปลายอะเส
            if -1e-6 < gap < b:
                return -sg * gap * ux, -sg * gap * uy
    return 0.0, 0.0


def members(V, m, out):
    """เสา คสล. เริ่มที่ผิวพื้นสำเร็จตรงเสา (ส่วนล่างเป็นคาน/ตอม่อ อยู่ในแถบขอบพื้น — ต้นฉบับ ท12 เสาเริ่ม +0.25 · Earth 10 ธ.ค. 2569)"""
    N = {n['id']: n for n in m.get('nodes', [])}; S = {s['id']: s for s in m.get('sections', [])}
    ends = [(N[y[k]], y) for y in m.get('members', []) if y.get('type') in STEEL for k in ('i', 'j') if y.get(k) in N]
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
                if ty == 'steel_column' and CLIP is not None:
                    dx, dy = _post_flush(x, i, b, N, m)
                    if dx or dy: i = dict(i, x=i['x'] + dx, y=i['y'] + dy)
                if ty == 'column':
                    zf = floor_top(m, i['x'], i['y']) if CLIP is None else None    # รูปตัด: เสาเต็มความสูงตามโมเดล (ส่วนใต้พื้นเห็นในรูปตัด)
                    rc = [(i['x'] - b / 2, i['y'] - h / 2), (i['x'] + b / 2, i['y'] - h / 2), (i['x'] + b / 2, i['y'] + h / 2), (i['x'] - b / 2, i['y'] + h / 2)]
                    if zf is not None and z0 < zf:                           # ท่อนใต้ผิวพื้น = แถบขอบพื้น (หน้าคาน) — ไม่โผล่ใต้แถบพื้น
                        prism(V, rc, z0, min(z1, zf), 'floor', out, top=False, src=x['id'] + ':base')
                    if zf is not None and z1 <= zf + 1e-6: continue
                    if zf is not None and z0 < zf: z0 = zf
                prism(V, [(i['x'] - b / 2, i['y'] - h / 2), (i['x'] + b / 2, i['y'] - h / 2), (i['x'] + b / 2, i['y'] + h / 2), (i['x'] - b / 2, i['y'] + h / 2)],
                      z0, z1, 'column' if ty == 'column' else 'steel', out, top=False, src=x['id'],
                      **({} if ty == 'column' else dict(layer='A-ELEV-STEL')))
                continue
        ea, eb = _st_ext(ends, x, N, S)
        L3 = math.dist(a, c)
        if L3 > 1e-6:
            e = [(c[k] - a[k]) / L3 for k in range(3)]
            a = tuple(a[k] - e[k] * ea for k in range(3)); c = tuple(c[k] + e[k] * eb for k in range(3))
        box3(V, a, c, b, h, 'steel', out, layer='A-ELEV-STEL', src=x['id'])


def _st_ext(ends, x, N, S):
    """ปลายเหล็กรูปพรรณที่ชนชิ้นอื่น (ปลายห่าง ≤ 2 ซม. ไม่ต่อแนวเดียวกัน): ยืดครึ่งขนาดชิ้นที่ชน — ปลายเสมอ ไม่เป็นขยัก
    กติกาเดียวกับ 3D (lib/viewer3d.js stExt) · แสดงผลเท่านั้น SAP ยังลงศูนย์ (Earth 10 ธ.ค. 2569)"""
    i, j = N[x['i']], N[x['j']]
    L = math.dist((i['x'], i['y'], i['z']), (j['x'], j['y'], j['z'])) or 1.0
    d = ((j['x'] - i['x']) / L, (j['y'] - i['y']) / L, (j['z'] - i['z']) / L)
    if 0.1 < abs(d[2]) < 0.9: return 0.0, 0.0           # ค้ำเฉียง (web) ไม่ยืด — ไม่โผล่หน้าท่อนตั้ง/คอร์ด
    def ext(n):
        best = 0.0
        for q, y in ends:
            if y is x or math.dist((q['x'], q['y'], q['z']), (n['x'], n['y'], n['z'])) >= 0.02: continue
            p, r = N[y['i']], N[y['j']]; Ly = math.dist((p['x'], p['y'], p['z']), (r['x'], r['y'], r['z'])) or 1.0
            e = ((r['x'] - p['x']) / Ly, (r['y'] - p['y']) / Ly, (r['z'] - p['z']) / Ly)
            if abs(sum(a * b for a, b in zip(d, e))) > 0.5: continue
            dm = S.get(y['section'], {}); dims = dm.get('dims') or dm
            yv, xv = abs(e[2]) > 0.9, abs(d[2]) > 0.9
            best = max(best, ((dims.get('h') if xv else (max(dims.get('b', 0), dims.get('h', 0)) if yv else dims.get('b'))) or 0) / 2)
        return best
    return ext(i), ext(j)



WALK_Z, C_WALK = 0.10, 2      # พื้นระดับดิน (ทางเดินรอบอาคาร ≤ +0.10) ขอบเส้นหนาสี 4 (ต้นฉบับ Floor_line · Earth 10 ธ.ค. 2569)


def floor_surface(m, x, y):
    """ผิวพื้นสำเร็จสูงสุดที่จุด (x, y) รวมทางลาด (ผิวเอียง)"""
    best = None
    for f in m.get('finishes', []):
        if f.get('kind') != 'floor' or not f.get('polygon'): continue
        pg = Polygon([tuple(p[:2]) for p in f['polygon']])
        if not pg.buffer(1e-6).contains(Point(x, y)): continue
        z = f.get('z', 0.0); rp = f.get('ramp')
        if rp:
            x0, y0, x1, y1 = pg.bounds
            t = {'+X': (x - x0) / (x1 - x0), '-X': (x1 - x) / (x1 - x0), '+Y': (y - y0) / (y1 - y0), '-Y': (y1 - y) / (y1 - y0)}.get(rp.get('dir', '+X'), 1)
            z = rp['low'] + (rp['high'] - rp['low']) * max(0, min(1, t))
        best = z if best is None else max(best, z)
    return best


def curb_points(m):
    """จุดกลางคันที่หล่อติดพื้น (ผนัง attached) — พื้นที่มีคันเป็นเนื้อเดียวกับคัน ไม่มีรอยต่อบนรูปด้าน"""
    out = []
    for w in m.get('walls', []):
        if not w.get('attached'): continue
        p = w.get('path') or []
        for a, b in zip(p, p[1:]): out.append(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2))
    return out


def floors(V, m, out):
    curbs = curb_points(m)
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
        low = (max(zt) if isinstance(zt, list) else zt) <= WALK_Z and not rp
        pg = Polygon(pts).buffer(0.06)
        curbed = any(pg.contains(Point(*c)) for c in curbs)
        prism(V, pts, 0.0, zt, 'floor_c' if curbed else 'floor', out, top=bool(rp), hid=curbed, src=f['id'], **(dict(color=C_WALK) if low else {}))


def counters(V, m, out):
    for c in m.get('finishes', []):
        if c.get('kind') != 'counter': continue
        z = c.get('z', 0.9)
        shapes = [[(r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3])] for r in c.get('rects', [])]
        if c.get('polygon'): shapes.append([tuple(p[:2]) for p in c['polygon']])
        tt = c.get('tile_t', 0.0)
        zb = z - tt - COUNTER_T                                        # tile_t: ชั้นแกรนิตโต้บนแผ่น คสล. (z = ผิวสำเร็จ · Earth 14 ธ.ค. 2569)
        for pts in shapes: prism(V, pts, zb, z, 'counter', out, top=False, src=c['id'])
        for r in c.get('thru', []):                                    # แผ่นต่อทะลุผนัง (ไม่มีผิว · A.6.04 ท12)
            prism(V, [(r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3])], zb, z - tt, 'counter', out, top=False, src=c['id'] + ':thru')


def roof_z(r):
    """ผิวแผ่นหลังคา z(x, y) — เพิง (form shed): ขอบต่ำ = eave ด้าน low · ลาด pitch°"""
    xs = [p[0] for p in r['outline']]; ys = [p[1] for p in r['outline']]
    s = math.tan(math.radians(r.get('pitch', 0))); e = r.get('eave', 3.0); lo = r.get('low')
    f = {'y2': lambda x, y: e + (max(ys) - y) * s, 'y1': lambda x, y: e + (y - min(ys)) * s,
         'x2': lambda x, y: e + (max(xs) - x) * s, 'x1': lambda x, y: e + (x - min(xs)) * s}.get(lo)
    return f or (lambda x, y: e)


# สีเส้นหลังคาตามชิ้น (ต้นฉบับ ท12 A.3.01–04 · Earth 10 ธ.ค. 2569 "ครอบ/เชิงชายควรเห็นแบบต้นฉบับ")
#   ขอบแผ่นหลังคา (แถบความหนาแผ่น) + ครอบ = สี 4 (0.45) · ผิวบนแผ่นที่มองเห็น (ด้านชายคาต่ำ) = สี 2
#   เชิงชายแนวนอนขนานระนาบรูป = สี 2 · เชิงชายลาดขนานระนาบรูป (ข้างจั่วในรูปด้านข้าง) = สี 3
#   ชิ้นที่วิ่งเข้าหาผู้มอง (เห็นปลาย) และชิ้นด้านไกลที่โผล่ใต้ชายคา = สี 15
C_EDGE, C_TOP, C_FA, C_FA_SLOPE, C_FAR = 2, 2, 2, 2, 15     # หลังคาหน้าสุด = เส้นอาคารระนาบหน้า (สี 2) — Earth 10 ธ.ค. 2569 รอบ 3
FAR = 0.5


def roofs(V, m, out):
    for r in m.get('roofs', []):
        if not r.get('outline'): continue
        zf = roof_z(r); pts = [tuple(p[:2]) for p in r['outline']]
        zt = [zf(*p) for p in pts]; zb = [z - ROOF_T for z in zt]
        if CLIP is not None:                  # รูปตัด: แผ่นวางบนหลังแป — ระดับโมเดล (หลังแป) = ท้องแผ่น แถบลอนสูงขึ้น ROOF_T (ต้นฉบับ ท12 แบบขยายชายคา A.4.01/02 · Earth 12 ธ.ค. 2569)
            pts = _eave_overhang(r, pts, m); zt = [zf(*p) for p in pts]
            zb, zt = zt, [z + ROOF_T for z in zt]
        prism(V, pts, zb, zt, 'roof', out, top=False, layer='A-ELEV-ROOF', color=C_EDGE, src=r['id'])
        prism(V, pts, zb, zt, 'roof', out, top=True, sides=False, layer='A-ELEV-ROOF', color=C_TOP, src=r['id'])
        prism(V, pts, zb, zt, 'roof_soffit', out, top=False, bottom=True, sides=False, layer='A-ELEV-ROOF', lines=False, src=r['id'] + ':soffit')


SHEET_OVER = 0.01      # รูปตัด: ชายคาต่ำ แผ่นยื่นพ้นผิวนอกเชิงชาย (ต้นฉบับ ท12 A.4.02 แบบขยายชายคาต่ำ)


def _eave_overhang(r, pts, m):
    """รูปตัด: ขอบต่ำของหลังคาเพิง (roofs[].low) เลื่อนออกเท่าความหนาเชิงชาย + SHEET_OVER — เฉพาะแบบ (โมเดลคงขอบเดิม)"""
    low = r.get('low')
    if r.get('form') != 'shed' or not low: return pts
    fa = [pc.get('w', 0.02) for f in m.get('finishes', []) if 'เชิงชาย' in (f.get('spec') or '') for pc in f.get('place') or [] if pc.get('shape') == 'strip']
    if not fa: return pts
    ax = 0 if low[0] == 'x' else 1; vs = [p[ax] for p in pts]
    edge, sg = (min(vs), -1) if low[1] == '1' else (max(vs), 1)
    dv = sg * (max(fa) + SHEET_OVER)
    return [tuple(v + (dv if (i == ax and abs(p[ax] - edge) < 1e-6) else 0) for i, v in enumerate(p)) for p in pts]


def strips(V, m, out):
    """งานผิวแบบแถบ (place shape strip): เชิงชาย ครอบ — กล่องตาม segs ตามโมเดล · สีตามชิ้น (C_*)"""
    roof_d = [V.d(*p[:2]) for r in m.get('roofs', []) for p in (r.get('outline') or [])]
    dmin = min(roof_d) if roof_d else 0.0
    for f in m.get('finishes', []):
        spec = f.get('spec') or ''
        cap, fa = 'ครอบ' in spec, 'เชิงชาย' in spec
        for pc in f.get('place') or []:
            if pc.get('shape') != 'strip': continue
            w, h = pc.get('w', 0.02), pc.get('h', 0.02)
            for a, b in pc.get('segs') or []:
                if len(a) < 3: continue
                a, b, hh = list(a), list(b), h
                L = math.hypot(b[0] - a[0], b[1] - a[1])
                along = L > 1e-6 and abs(V.d(b[0] - a[0], b[1] - a[1])) / L > 0.7          # วิ่งเข้าหาผู้มอง
                far = not along and (V.d(*a[:2]) + V.d(*b[:2])) / 2 > dmin + FAR
                if cap: col = C_FAR if far else C_EDGE       # ครอบ: ชิ้นหน้า/ข้างรวมผืนเดียวกัน (สีเดียวกัน)
                elif along or far: col = C_FAR
                elif fa: col = C_FA_SLOPE if abs(b[2] - a[2]) > 0.02 else C_FA
                else: col = None
                box3(V, tuple(a), tuple(b), w, hh, 'trim', out, layer='A-ELEV-ROOF', color=col, src=f['id'], top_color=(C_TOP if cap and col == C_EDGE else None), roll=pc.get('roll') or 0.0)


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
                # ตามโมเดล 3D (lib/viewer3d.js arch_moulding): วงแหวนครึ่งวงศูนย์กลางที่หัวช่อง (กลางช่อง · ท้องผนัง + sill + h)
                # รัศมีใน w/2 + gap รัศมีนอก + w · ขาลงถึงท้องผนัง (legs) — ไม่ขึ้นกับรูปช่อง (Earth 11 ธ.ค. 2569: บัวโค้งในรูปตัด E ผิด)
                zs = w['bottom'] + (ty.get('sill') or 0) + ty['h']; uc = (ua + ub) / 2; r0 = ty['w'] / 2 + g; r1 = r0 + bw
                band = Point(uc, zs).buffer(r1, 64).difference(Point(uc, zs).buffer(r0, 64)).intersection(sbox(uc - r1 - 1, zs, uc + r1 + 1, zs + r1 + 1))
                if pc.get('legs', True):
                    band = unary_union([band, sbox(uc - r1, w['bottom'], uc - r0, zs), sbox(uc + r0, w['bottom'], uc + r1, zs)])
                pm = (ax + ux * (s0 + s1) / 2 + nx * (t / 2 + md), ay + uy * (s0 + s1) / 2 + ny * (t / 2 + md))
                pg = _valid(band)
                if pg is not None: out.append(Face(pg, V.d(*pm), 'moulding', src=f['id']))


RAIL_DIA = 0.032      # ท่อราวจับมาตรฐาน (place.dia_mm · 3D viewer ใช้ 32 มม. เป็นค่าเริ่ม)
RAIL_NEAR = 1.0       # ราวที่ห่างระนาบหน้าไม่เกินนี้ = สี 15 (ต้นฉบับ ท12 SEC A: ราวพับใกล้สี 15 · ราว L/ตรงที่ผนังไกลสี 146 ตามเลเยอร์)


def rails(V, m, out):
    """ราวจับ (finishes place shape rail · 5b-2): ท่อทรงตันตามแนว segs หน้าตัด dia_mm (ค่าเริ่ม 32 มม.) — ลบเส้นบัง/ตัดที่ระนาบ/สีตามระยะโดยเครื่องผิว
    ใช้ได้ทุกมุมมอง (ราวพับ U ตั้ง ราว L ราว T ราวตรง ราวทางลาด) โดยไม่ต้องมีบล็อกรายชนิด (Earth 11 ธ.ค. 2569)"""
    for f in m.get('finishes', []):
        for pc in f.get('place') or []:
            if pc.get('shape') != 'rail': continue
            dia = (pc.get('dia_mm') or RAIL_DIA * 1000) / 1000
            for seg in pc.get('segs') or []:
                for a, b in zip(seg, seg[1:]):
                    if len(a) < 3 or len(b) < 3: continue
                    box3(V, tuple(a), tuple(b), dia, dia, 'rail', out, layer='A-ELEV-FIXT', src=f['id'])


def eave_ceilings(V, m, out):
    """ฝ้าชายคา (finishes ceiling spec 'ชายคา') — ท้องชายคาบังของหลังชายคา (เชิงชายด้านไกล แป) แบบต้นฉบับ ท12 · ฝ้าในอาคารไม่ใส่ (ทรัสในแนวผนังต้องเห็น)"""
    for f in m.get('finishes', []):
        if f.get('kind') != 'ceiling' or 'ชายคา' not in (f.get('spec') or ''): continue
        sl = f.get('slope') or {}; z0 = f.get('z', 0.0)
        def zc(x, y):
            if not sl: return z0
            t = (y if sl.get('axis', 'Y') == 'Y' else x) - sl.get('at', 0.0)
            return sl.get('z', z0) + sl.get('dz', 0.0) * t
        for x0, y0, x1, y1 in f.get('rects') or []:
            pts = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
            zt = [zc(*p) for p in pts]
            prism(V, pts, [z - 0.006 for z in zt], zt, 'ceiling', out, top=False, bottom=True, sides=False, src=f['id'], layer='A-ELEV-ROOF', color=15)


# น้ำหนักเส้นตามระยะลึก (ต้นฉบับ ท12: ระนาบหน้าสุดสี 2 · ถอยเข้าไปสี 15 · ไกล/มองทะลุสี 8 — Earth 10 ธ.ค. 2569)
TIER_CLS = ('wall', 'column', 'curb', 'floor', 'floor_c', 'counter', 'moulding', 'steel', 'lintel')
TIER_NEAR, TIER_MID = 0.15, 2.0


def front_depth(faces):
    """ระนาบหน้าอาคาร = ระนาบผนัง/เสาที่ใกล้สุดซึ่งมีพื้นที่รวม ≥ FRONT_AREA (ไม่นับครีบ/ผนังยื่นเล็ก ๆ)"""
    A = {}
    for f in faces:
        if f.cls in ('wall', 'column'): A[round(f.d, 2)] = A.get(round(f.d, 2), 0) + f.poly.area
    if not A: return None
    big = [d for d, a in A.items() if a >= FRONT_AREA]
    return min(big) if big else min(A)


FRONT_AREA = 2.0


def tiers(out):
    d0 = front_depth(out)
    if d0 is None: return
    for f in out:
        if f.cls == 'rail' and f.color is None:
            if f.d - d0 <= RAIL_NEAR: f.color = 15
            continue
        if f.cls == 'roofframe' and f.color is None and not f.cut:   # รูปตัด: จันทัน/แปข้างหลัง (ต้นฉบับ ท12 SEC A/B/F จันทันสี 7 · 5d แก้6 Earth 12 ธ.ค. 2569)
            f.color = 7 if f.d - d0 <= TIER_MID else 8
            continue
        if f.cls not in TIER_CLS or f.color is not None: continue
        if f.cls in ('floor', 'floor_c', 'curb') and not f.src.endswith(':base'): continue   # พื้น ทางลาด คัน = เส้นอาคารหน้าสุด (ต้นฉบับ ท12 · Earth 10 ธ.ค. 2569 รอบ 3)
        r = f.d - d0
        if f.cls == 'steel': f.color = 8 if r > TIER_MID else None
        elif r > TIER_MID: f.color = 8
        elif r > TIER_NEAR: f.color = 15


POST = []             # รูปตัด: ปรับผิวหลังสร้างครบ f(V, m, out) (sect/struct.post — หน้าตัดกล่องทางลาดไม่เขียนเส้นรอยต่อภายใน)
EXTRA = []            # รูปตัด (ก้อน 5): ตัวสร้างผิวเพิ่ม f(V, m, out) — โครงสร้างใต้พื้น/หลังคาที่รูปด้านไม่เขียน (sect/struct)


def build(V, m):
    out = []
    for fn in EXTRA: fn(V, m, out)
    mouldings(V, m, out)
    walls(V, m, out); hung_doors(V, m, out); members(V, m, out)
    if CLIP is None: floors(V, m, out)               # รูปตัด: พื้นจาก slabs จริง (sect/struct) แทนทรงตันผิวพื้น
    counters(V, m, out); roofs(V, m, out); strips(V, m, out); panels(V, m, out); rails(V, m, out)
    if CLIP is None: eave_ceilings(V, m, out)        # รูปตัด: ฝ้าทั้งหมด (ในอาคาร + ชายคา) จาก sect/struct.ceilings
    if CLIP is not None:                             # ผิวแบนที่ไม่ผ่านการตัด (แผ่นปิดช่อง แผง กระจก บัว) หน้าระนาบตัด → ทิ้ง
        lx, ly, d0 = CLIP; out[:] = [f for f in out if f.d >= d0 - 1e-6 or f.cut]   # หน้าตัดชิ้นลาด (จันทัน) ตั้งฉากแกนชิ้น มุมเลยระนาบเล็กน้อย — เก็บ (รูปตัด E · Earth 11 ธ.ค. 2569)
    for fn in POST: fn(V, m, out)
    tiers(out)
    return out

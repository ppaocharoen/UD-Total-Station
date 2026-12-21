"""S.3.01 แบบขยายฐานราก (TOP VIEW + SECTION VIEW 1:20 ต่อแบบฐาน) + แบบขยายแผ่นเหล็กหัวเสา 1:10 — ลอกจากต้นฉบับ ท12 (20 ธ.ค. 2569)

ค่าทั้งหมดจากโมเดล (สเปกในแบบ ไม่ใช้ผลออกแบบเว็บ):
- ฐาน: supports[kind spread] b d h bottom sand lean · design.supports[].soil_qa (หมายเหตุดิน · อยู่ใน design ไม่กระทบ hash ผลวิเคราะห์) · แบบละ 1 รูป (ฐานแรกของ mark เรียงตามชื่อ) · รองรับ 2 แบบต่อแผ่น (ต้นฉบับ F1 F2)
- เหล็กฐาน: design.supports[].rebar bars_x/bars_y [n, Ø] · rings [n, Ø] (RB รัดรอบ) · dowel [n, Ø, L] + dowel_lap dowel_leg (Earth 20 ธ.ค.: ขาเดือยตามโมเดล)
  ป้ายระยะ @ = (กว้าง − 2×0.05) / (n − 1) ปัดขึ้นทีละ 0.05 (Earth 20 ธ.ค.: F1 0.1375 → @0.15 ตามต้นฉบับ)
- ตอม่อ: เสาล่างสุดในกองที่ศูนย์ฐาน (หน้าตัด + design.members rebar main/stirrup — ปลอกตามโมเดล Earth 20 ธ.ค.) · ระดับดิน = levels GL (z 0)
- แผ่นเหล็กหัวเสา: design.plates (plate [B, L, t มม.] · bolts [n, Ø มม., ยาว ซม.]) แผ่นแรก · เสาใต้แผ่น = เสา คสล. ที่โหนด · เสาเหล็กบนแผ่น = steel_column ที่โหนด
พิกัดบนแผ่น = มม. จากมุมล่างซ้ายกรอบ (วัดจาก DXF ต้นฉบับ S.3.01 · กรอบที่ (1200.5517 + 0.1697, 1442.2057 + 0.212) ม.)
"""
import math
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from common.core import text_w, wipeout
from .notes import values as _s101


def cover(m):
    """ระยะหุ้มชุดเดียวกับ S.1.01 (drawing.struct.s101.cover ทับค่าเริ่มต้น)"""
    return _s101(m)[0]['cover']


COVER_PLAN = 0.05        # ตะแกรงในแปลน (เหมือน S.2.01)
COVER_BOT = 0.075        # หุ้มล่าง/ข้างในรูปตัด
COVER_COL = 0.05         # ตอม่อ: ผิว → ขอบนอกปลอก (ค่าจริงจาก drawing.struct.s101.cover.pedestal — ให้ตรง S.1.01 · Earth 21 ธ.ค. 2569)
PED_ABOVE_GL = 0.144     # ตอม่อในรูปตัดโผล่เหนือดิน (ต้นฉบับ 7.2 มม. ที่ 1:20)
BOLT_EDGE = 0.035        # J-Bolt ห่างขอบแผ่น (ต้นฉบับ)
# ตำแหน่งรูป (มม. บนแผ่น): ศูนย์ TOP VIEW · แนวศูนย์ SECTION + ระดับดิน · ชื่อรูป
VIEWS = [dict(top=(76.86, 228.36), sec_x=76.86, gl=166.4, title_x=51.91, top_lbl=185.67),
         dict(top=(223.94, 228.36), sec_x=223.94, gl=166.4, title_x=198.99, top_lbl=195.67)]
SEC_LBL_Y, TITLE_UY = 56.27, 38.99
PLATE = dict(plan=(328.0, 244.4), side_x=328.0, col_top=205.8, title_x=309.95, title_uy=150.39)
TH = 2.0                 # ความสูงข้อความ มม.
# เหล็กเสริมแบบเดียวทั้งแผ่น (Earth 20 ธ.ค.) — ตั้งได้ที่ drawing.struct.rebar_style:
#   'outline' = มีมิติ: ขอบเหล็กกว้างเท่าขนาดจริง ปลายมน สี 7 · หน้าตัด = วงกลมกลวงเท่าขนาดจริง (ค่าเริ่มต้น — Earth ขอลอง)
#   'line'    = เส้นเดียว สี 3 (0.35) · หน้าตัด = จุดทึบ
REBAR_STYLE = 'outline'
REBAR_COL = 7
LINE_PAD = 0.2           # เส้นใต้ชื่อรูปเลยท้ายชื่อ (ต้นฉบับ F1 −0.4 · แผ่นเหล็ก +0.9)


def ceil05(v): return math.ceil(round(v / 0.05, 6)) * 0.05


def types(m):
    """[(mark, support, rebar, pedestal dict)] แบบละ 1 ฐาน"""
    from .common import stacks
    nd = {n['id']: n for n in m.get('nodes', [])}; ds = (m.get('design') or {}).get('supports') or {}
    dm = (m.get('design') or {}).get('members') or {}; secs = {s['id']: s for s in m.get('sections', [])}
    st = stacks(m); out = {}
    for s in m.get('supports', []):
        if s.get('kind') != 'spread' or s.get('node') not in nd: continue
        mk = s.get('mark') or s['id']
        if mk in out: continue
        n = nd[s['node']]; key = min(st, key=lambda q: math.hypot(q[0] - n['x'], q[1] - n['y'])) if st else None
        ped = None
        if key and math.hypot(key[0] - n['x'], key[1] - n['y']) < 1e-3:
            z0, z1, x = st[key][0]; sc = secs.get(x['section'], {})
            ped = dict(b=sc.get('b', 0.3), h=sc.get('h', 0.3), rb=(dm.get(x['id']) or {}).get('rebar') or {}, mark=x.get('mark'))
        rb = dict((ds.get(s['id']) or {}).get('rebar') or {}); rb['soil_qa'] = (ds.get(s['id']) or {}).get('soil_qa')
        out[mk] = (mk, s, rb, ped)
    return [out[k] for k in sorted(out)]


class Pen:
    """วาดเป็น มม. บนแผ่น → พิกัดแบบ (1:20 → 0.02 ม./มม.)"""
    def __init__(self, c): self.c, self.k = c, c.k
    def P(self, x, y): return (x * self.k, y * self.k)
    def L(self, pts, layer='S-FNDN', close=False, **a):
        a.setdefault('linetype', 'Continuous')
        return self.c.L([self.P(*p) for p in pts], layer, close=close, **a)
    def poly(self, g, layer='S-REBR', **a):
        for q in getattr(g, 'geoms', [g]):
            if q.is_empty: continue
            if q.geom_type == 'Polygon':
                self.L(list(q.exterior.coords)[:-1], layer, close=True, **a)
                for r_ in q.interiors: self.L(list(r_.coords)[:-1], layer, close=True, **a)
            elif q.geom_type == 'LineString': self.L(list(q.coords), layer, **a)
    def T(self, txt, at, h=TH, align='MIDDLE_LEFT', color=2, layer='S-ANNO-TEXT', rot=0):
        e = self.c.T(txt, self.P(*at), h=h * self.k, layer=layer, align=align, rot=rot); e.dxf.color = color; return e
    def circle(self, ctr, r, layer='S-REBR', color=7):
        self.c.msp.add_circle(self.P(*ctr), r * self.k, dxfattribs={'layer': layer, 'color': color})
    def dot(self, ctr, d_mm, f, color=None):
        """หน้าตัดเหล็ก: outline = วงกลมกลวงเท่าขนาดจริง · line = จุดทึบ (ไม่เล็กกว่า 0.3 มม.)"""
        color = REBAR_COL if color is None else color
        r = max(d_mm / 1000 / 2 * f, 0.3); self.circle(ctr, r, color=color)
        if REBAR_STYLE == 'outline': return
        h = self.c.msp.add_hatch(color=color, dxfattribs={'layer': 'S-REBR'}); h.set_solid_fill(color=color)
        h.paths.add_polyline_path([self.P(ctr[0] + r * math.cos(t * math.pi / 12), ctr[1] + r * math.sin(t * math.pi / 12)) for t in range(24)], is_closed=True)
    def dim(self, p1, p2, base, angle=0, text='<>', override=None):
        d = self.c.msp.add_linear_dim(base=self.P(*base), p1=self.P(*p1), p2=self.P(*p2), angle=angle, text=text, override=override,
                                      dimstyle=self.c.dimname, dxfattribs={'layer': 'S-ANNO-DIMS'}); d.render()
    def arrow(self, tip, frm, solid=True):
        """หัวลูกศรที่ tip ชี้จาก frm (ต้นฉบับ SPEC_D สี 1: ยาว 2.0 กว้าง 1.0 มม.)"""
        dx, dy = tip[0] - frm[0], tip[1] - frm[1]; L = math.hypot(dx, dy) or 1; ux, uy = dx / L, dy / L
        a, b = (tip[0] - ux * 2.0 - uy * 0.5, tip[1] - uy * 2.0 + ux * 0.5), (tip[0] - ux * 2.0 + uy * 0.5, tip[1] - uy * 2.0 - ux * 0.5)
        if solid: self.c.msp.add_solid([self.P(*tip), self.P(*a), self.P(*b)], dxfattribs={'layer': 'S-ANNO-TEXT', 'color': 1})
        else: self.L([a, tip, b], 'S-ANNO-TEXT', close=True, color=1)
    def tick(self, at):
        self.L([(at[0] - 0.75, at[1] - 1.0), (at[0] + 0.75, at[1] + 1.0)], 'S-ANNO-TEXT', color=1)
    def leader(self, pts, text, tx, **kw):
        self.L(pts, 'S-ANNO-TEXT', color=1)
        if isinstance(text, str): text = [text]
        ph = kw.get('h', 2.0) * 2.6   # ระยะบรรทัด 2.6h (common.core.LINE_PITCH · Earth 21 ธ.ค. 2569)
        y = pts[-1][1] + 1.6 + (len(text) - 1) * ph
        for ln in text: self.T(ln, (tx, y), align='MIDDLE_LEFT', **kw); y -= ph


MIN_W = 0.5              # เหล็กเล็ก (RB6 = 0.3 มม. ที่ 1:20) วาดกว้างอย่างน้อย 0.5 มม. ให้เห็นสองเส้น (Earth 20 ธ.ค.)
GAP = 0.25               # ช่องเว้นรอบเหล็กที่อยู่หน้า/บน (มม.)


def bar(cl, d_mm, f, cap=1):
    """เส้นเหล็ก (เส้นศูนย์ มม. แผ่น): outline = รูปทรงกว้างเท่าขนาดจริง (≥ MIN_W) ปลายมน · line = เส้นศูนย์"""
    if REBAR_STYLE == 'outline': return LineString(cl).buffer(max(d_mm / 1000 * f, MIN_W) / 2, cap_style=cap, join_style=1, resolution=8)
    return LineString(cl)


def dotg(ctr, d_mm, f):
    """หน้าตัดเหล็ก = วงกลมเท่าขนาดจริง (≥ 0.3 มม. รัศมี)"""
    return Point(ctr).buffer(max(d_mm / 1000 / 2 * f, 0.3), resolution=8)


HID_MIN = 1.5            # ช่วงที่ถูกบังสั้นกว่านี้ (ลอดใต้เหล็กที่ตัดผ่าน) ไม่วาด · ยาวกว่า = เส้นประ (มม.)


def layered(p, items, opaque=None, hidden=True):
    """กติกาเส้นเหล็ก (Earth 20 ธ.ค. รอบ 2): items เรียงหน้า/บน → หลัง/ล่าง [(geom, color)]
    วาดเฉพาะ "ขอบ" ของเหล็ก — ส่วนขอบที่อยู่ใต้/หลังเหล็กชิ้นหน้า (หรือในคอนกรีตทึบ opaque เช่น ตอม่อใน TOP VIEW):
    สั้น < HID_MIN = ไม่วาด (อ่านว่าลอดใต้ ไม่ปิดปลาย → ยังเป็นชิ้นเดียว) · ยาว = เส้นประ HIDDEN2 สี 8
    hidden=False: ส่วนที่ถูกบังไม่วาดเลย (ขอปลอกพันมุม — Earth 21 ธ.ค.)"""
    from shapely.ops import linemerge
    front = opaque if (opaque is not None and not opaque.is_empty) else None
    for g, col in items:
        if g is None or g.is_empty: continue
        edge = g.boundary
        if front is None: p.poly(edge, 'S-REBR', color=col)
        else:
            p.poly(edge.difference(front), 'S-REBR', color=col)
            hid = edge.intersection(front)
            hid = linemerge(hid) if hid.geom_type == 'MultiLineString' else hid
            for q in getattr(hid, 'geoms', [hid]):
                if hidden and q.geom_type == 'LineString' and q.length >= HID_MIN:
                    p.L(list(q.coords), 'S-REBR', color=8, linetype='HIDDEN2', ltscale=3 * p.k)
        front = g if front is None else front.union(g)


def geo(s, rb, ped, f=50.0):
    """ตำแหน่งเหล็กฐาน (มม. แผ่น · x จากศูนย์ฐาน · y จากท้องฐาน) — เหล็กแตะกันพอดี ไม่จมกัน (Earth 20 ธ.ค. รอบ 2)
    ตะแกรงล่าง bars_x → ตะแกรงบน bars_y วางบน → ขาเดือยวางบนตะแกรงบน → เหล็กยืนตอม่อวางบนขาเดือย
    ปลายตะแกรงงอขึ้นแล้วขอ 180° เข้าด้านในคล้องเหล็กรัดรอบ (ต้นฉบับ)"""
    w = lambda d: max(d / 1000 * f, MIN_W)
    c = COVER_BOT * f; B = s['b'] / 2 * f; H = s['h'] * f
    dmat = (rb.get('bars_x') or [0, 12])[1]; dper = (rb.get('bars_y') or [0, 12])[1]; dr = (rb.get('rings') or [0, 9])[1]
    g = dict(c=c, dmat=dmat, dper=dper, dr=dr)
    g['y_mat'] = c + w(dmat) / 2
    g['y_dot'] = c + w(dmat) + w(dper) / 2
    g['x_v'] = B - c - w(dmat) / 2
    g['R'] = (w(dmat) + w(dr)) / 2
    g['x_r'] = g['x_v'] - g['R']
    g['y_r'] = H - c - w(dmat) / 2 - g['R']
    g['tail'] = 3 * w(dmat)
    g['x_dot0'] = g['x_v'] - w(dmat) / 2 - w(dper) / 2
    if ped:
        pb = ped['b'] / 2 * f; dm_ = (ped['rb'].get('main') or [0, 16])[1]; dw = rb.get('dowel') or [0, 16, 0]; dd = dw[1]
        g['pb'] = pb; g['dm'] = dm_; g['dd'] = dd
        st_ = ped['rb'].get('stirrup'); g['xm'] = pb - COVER_COL * f - (w(st_[0]) if st_ else 0) - w(dm_) / 2   # หุ้มวัดถึงผิวเหล็กนอกสุด (ปลอก)
        g['xd'] = g['xm'] - (w(dm_) + w(dd)) / 2
        g['y_leg'] = c + w(dmat) + w(dper) + w(dd) / 2
        lim = g['x_v'] - w(dmat) / 2 - w(dd) / 2 - 0.2
        want = pb + (rb.get('dowel_leg') or 0) * f
        g['leg_end'] = min(want, lim); g['leg_cut'] = want > lim + 1e-6
        g['y_main0'] = g['y_leg'] + w(dd) / 2 + w(dm_) / 2
    return g


def mat_bar(g):
    """ตะแกรงล่างในรูปตัด: ขอ 180° ทั้งสองปลาย (เส้นศูนย์ · x จากศูนย์ y จากท้องฐาน)"""
    R, xv, xr, yr, ym = g['R'], g['x_v'], g['x_r'], g['y_r'], g['y_mat']
    def hook(sx):
        arc = [(sx * (xr + R * math.cos(t * math.pi / 12)), yr + R * math.sin(t * math.pi / 12)) for t in range(13)]
        return arc + [(sx * (xr - R), yr - g['tail'])]
    return list(reversed(hook(-1))) + [(-xv, ym), (xv, ym)] + hook(1)


# ---------------- TOP VIEW ----------------
def top_view(p, v, mk, s, rb, ped):
    f = 50.0                                     # ม. → มม. แผ่น (1:20)
    cx, cy = v['top']; hb, hd = s['b'] / 2 * f, s['d'] / 2 * f
    x0, x1, y0, y1 = cx - hb, cx + hb, cy - hd, cy + hd
    p.L([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 'S-FNDN', close=True, color=3)   # คอนกรีตสี 3 (0.35)
    G_ = geo(s, rb, ped, f)
    ext = G_['x_v'] + max(G_['dmat'] / 1000 * f, MIN_W) / 2      # ปลายตะแกรงในแปลน = ผิวนอกขางอ (เท่ารูปตัด)
    eyx = ext - hb + hd
    ix0, ix1, iy0, iy1 = cx - ext, cx + ext, cy - eyx, cy + eyx
    nx = (rb.get('bars_x') or [0, 0])[0]; ny = (rb.get('bars_y') or [0, 0])[0]
    dx_ = (rb.get('bars_x') or [0, 12])[1]; dy_ = (rb.get('bars_y') or [0, 12])[1]
    wx, wy = max(dx_ / 1000 * f, MIN_W), max(dy_ / 1000 * f, MIN_W)
    low = unary_union([bar([(ix0, iy0 + wx / 2 + (iy1 - iy0 - wx) * i / max(nx - 1, 1)), (ix1, iy0 + wx / 2 + (iy1 - iy0 - wx) * i / max(nx - 1, 1))], dx_, f, cap=2) for i in range(nx)])   # bars_x ชั้นล่าง
    up = unary_union([bar([(ix0 + wy / 2 + (ix1 - ix0 - wy) * i / max(ny - 1, 1), iy0), (ix0 + wy / 2 + (ix1 - ix0 - wy) * i / max(ny - 1, 1), iy1)], dy_, f, cap=2) for i in range(ny)])    # bars_y ชั้นบน
    ring = rb.get('rings'); rg = None
    if ring:                                     # RB รัดรอบ: ในขอปลายตะแกรง (ศูนย์ที่ x_r เท่ารูปตัด) — อยู่บนสุด
        e_ = G_['x_r']; ey = e_ - hb + hd
        rg = bar([(cx - e_, cy - ey), (cx + e_, cy - ey), (cx + e_, cy + ey), (cx - e_, cy + ey), (cx - e_, cy - ey)], ring[1], f)
    legs = None; dots_ = []; H = None
    if ped:
        pb, ph = ped['b'] / 2 * f, ped['h'] / 2 * f
        H = box(cx - pb, cy - ph, cx + pb, cy + ph)
        dw = rb.get('dowel')
        if dw:
            n, d_mm = dw[0], dw[1]; lg = []
            for sx, sy in [(-1, -1), (1, -1), (1, 1), (-1, 1)][:int(n)]:
                q = (cx + sx * G_['xd'], cy + sy * G_['xd']); dots_.append(dotg(q, d_mm, f))
                e = (G_['leg_end'] - G_['xd']) * 0.7071 * math.sqrt(2) * 0.7071   # ยาวเท่าขาในรูปตัด ตามแนวทแยง (ฉายแต่ละแกน = L/√2)
                lg.append(bar([q, (q[0] + sx * e, q[1] + sy * e)], d_mm, f))
            legs = unary_union(lg) if lg else None
        pts = [(cx - pb, cy - ph), (cx + pb, cy - ph), (cx + pb, cy + ph), (cx - pb, cy + ph)]
        h = p.c.msp.add_hatch(color=8, dxfattribs={'layer': 'S-CONC-HATC'})
        h.set_pattern_fill('ANSI31', color=8, scale=1.0)
        sp = 0.015 * (p.c.scale / 50)            # ระยะแรเงาบนแผ่นเท่า S.2.01
        h.set_pattern_definition([[45, (0, 0), (-sp / math.sqrt(2), sp / math.sqrt(2)), []]])
        h.paths.add_polyline_path([p.P(*q) for q in pts], is_closed=True)
        p.L(pts, 'S-COLS', close=True, color=3)
    # บน → ล่าง: รัดรอบ (ในขอ ระดับบนสุด) → ขาเดือย (วางบนตะแกรงบน) → ตะแกรงบน → ตะแกรงล่าง · ใต้ตอม่อ (ทึบ) = เส้นประ
    layered(p, [(rg, REBAR_COL), (legs, REBAR_COL), (up, REBAR_COL), (low, REBAR_COL)], opaque=H)
    for g in dots_: p.poly(g, 'S-REBR', color=REBAR_COL)   # เดือยในตอม่อ = หน้าตัด (ตอม่อถูกตัดใน TOP VIEW)
    if ped:
        # ป้ายตอม่อ (ต้นฉบับ: ชี้จุดในตอม่อ หักขึ้น แล้วแนวนอนไปข้อความขวาฐาน)
        tx = x1 + 8.65; ty = cy + 17.47
        tip = (cx + 3.5, cy + 0.0)
        p.leader([tip, (cx + 7.0, ty - 1.6), (tx - 1.5, ty - 1.6)], f"เสาตอม่อ {ped['b']:.2f}x{ped['h']:.2f} ม.", tx)
        p.arrow(tip, (cx + 7.0, ty - 1.6), solid=False)
    # เครื่องหมายแนวตัด (ต้นฉบับ: เส้นนอนสั้น + ขีดตั้ง + ลิ่มทึบชี้ขึ้น = ทิศมอง) — ซ้ายวางนอกมิติทั้งสองแถว ไม่ให้เส้นผ่านป้ายมิติ · ขวา 8.5 มม. ตามต้นฉบับ
    for side in (-1, 1):
        xe = (x0 if side < 0 else x1); xo = xe + side * (22.0 if side < 0 else 8.5); xi = xo - side * 4.0 if side < 0 else xe - side * 3.5; yl = cy - 1.9
        p.L([(xi, yl), (xo, yl), (xo, yl + 1.5)], 'S-ANNO-SYMB', color=7)
        p.c.msp.add_solid([p.P(xo - 0.45, yl + 1.5), p.P(xo + 0.45, yl + 1.5), p.P(xo, yl + 8.5)], dxfattribs={'layer': 'S-ANNO-SYMB', 'color': 7})
    # มิติ: ขอบฐาน (ซ้าย 12.5 · บน 7.0) + ตะแกรง (ใน: ตั้งห่างขอบซ้าย 7.0 · นอนห่างขอบล่าง 7.5) ป้าย n-DB Ø @s
    p.dim((x0, y0), (x0, y1), (x0 - 13.5, cy), angle=90)
    p.dim((x0, y1), (x1, y1), (cx, y1 + 7.0))
    for key, lo, hi, n, along in (('bars_y', ix0, ix1, ny, 'x'), ('bars_x', iy0, iy1, nx, 'y')):
        if not n: continue
        dia = (rb.get(key) or [0, 0])[1]; span = (hi - lo) / f
        txt = f"{n}-DB {dia}mm. @{ceil05(span / max(n - 1, 1)):.2f}"
        # มิติตะแกรงวางนอกฐาน (ต้นฉบับวางในฐาน ป้ายทับเส้นตะแกรง/ชนกันใน F2 — Earth 20 ธ.ค.: ตัวหนังสือห้ามทับแบบ/ทับกันเอง)
        if along == 'x': p.dim((ix0, y0), (ix1, y0), (cx, y0 - 7.0), text=txt)
        else: p.dim((x0, iy0), (x0, iy1), (x0 - 6.0, cy), angle=90, text=txt)
    ly = y0 - 16.5                               # ป้าย TOP VIEW ใต้มิติตะแกรง (ทุกแบบเท่ากัน)
    p.T('TOP VIEW', (cx, ly), h=3.0, align='MIDDLE_CENTER', color=7)
    box_(p, 'TOP VIEW', (cx, ly))


def box_(p, txt, at):
    """กรอบข้อความ TOP VIEW / SECTION VIEW (ต้นฉบับ: กรอบสี่เหลี่ยมรอบป้าย)"""
    w = text_w(txt, 3.0) / 1.0 + 3.0; h = 5.6
    p.L([(at[0] - w / 2, at[1] - h / 2), (at[0] + w / 2, at[1] - h / 2), (at[0] + w / 2, at[1] + h / 2), (at[0] - w / 2, at[1] + h / 2)], 'S-ANNO-TEXT', close=True, color=7)


# ---------------- SECTION VIEW ----------------
def section(p, v, mk, s, rb, ped, gl_z=0.0):
    f = 50.0; cx = v['sec_x']; G = v['gl']
    Y = lambda z: G + (z - gl_z) * f
    ftop = s['bottom'] + s['h']; zb = s['bottom']; zl = zb - (s.get('lean') or 0); zs = zl - (s.get('sand') or 0)
    hb = s['b'] / 2 * f; x0, x1 = cx - hb, cx + hb
    pb = (ped['b'] if ped else 0.3) / 2 * f
    # ฐาน + ตอม่อ (รูปเดียวกัน) · คอนกรีตหยาบ · ทราย
    ytop_ped = Y(gl_z + PED_ABOVE_GL)
    outline = [(x0, Y(zb)), (x1, Y(zb)), (x1, Y(ftop)), (cx + pb, Y(ftop)), (cx + pb, ytop_ped), (cx - pb, ytop_ped), (cx - pb, Y(ftop)), (x0, Y(ftop))]
    p.L(outline, 'S-FNDN', close=True, color=3)   # คอนกรีตที่ตัดสี 3 (0.35)
    _break(p, cx, ytop_ped, pb + 0.7)
    for za, zb_, pat, col in ((zb, zl, None, 8), (zl, zs, 'AR-SAND', 252)):   # คอนกรีตหยาบไม่แรเงา (ต้นฉบับ)
        if za - zb_ < 1e-4: continue
        pts = [(x0, Y(zb_)), (x1, Y(zb_)), (x1, Y(za)), (x0, Y(za))]
        p.L(pts, 'S-FNDN', close=True, color=7)
        if not pat: continue
        h = p.c.msp.add_hatch(color=col, dxfattribs={'layer': 'S-CONC-HATC'})
        from ezdxf.tools import pattern as _pat
        h.set_pattern_fill(pat, color=col, scale=0.012 * p.c.scale / 20, definition=_pat.IMPERIAL_PATTERN[pat])
        h.paths.add_polyline_path([p.P(*q) for q in pts], is_closed=True)
    # ดิน: เส้นระดับดิน + ครึ่งวงกลมแรเงาดินสองข้างตอม่อ (ต้นฉบับ r 9.8 มม.)
    gx0, gx1 = x0 - 23.0, x1 + 31.5
    p.L([(gx0, G), (cx - pb, G)], 'S-FNDN', color=7); p.L([(cx + pb, G), (gx1, G)], 'S-FNDN', color=7)
    for ccx in (cx - pb - 11.3, cx + pb + 11.3):
        arc = [(ccx + 9.8 * math.cos(math.pi + t * math.pi / 24), G + 9.8 * math.sin(math.pi + t * math.pi / 24)) for t in range(25)]
        p.L(arc, 'S-FNDN', color=8)
        h = p.c.msp.add_hatch(color=252, dxfattribs={'layer': 'S-CONC-HATC'})
        from ezdxf.tools import pattern as _pat
        h.set_pattern_fill('EARTH', color=252, scale=0.32 * p.c.scale / 20, angle=45, definition=_pat.IMPERIAL_PATTERN['EARTH'])   # อ่อนตามต้นฉบับ (L-SURFACE DRAIN สี 252 · ห่างกว่ารูปตัดทางลาด 2 เท่า — Earth 20 ธ.ค.)
        h.paths.add_polyline_path([p.P(*q) for q in arc], is_closed=True)
    # ระดับดิน: สามเหลี่ยม + ±0.00 ระดับพื้นดิน
    lx = x1 + 4.5
    p.L([(lx, G), (lx - 1.0, G + 1.6), (lx + 1.0, G + 1.6)], 'S-ANNO-SYMB', close=True, color=7)
    p.T('±0.00', (lx + 1.0, G + 1.2), h=1.64, align='BOTTOM_LEFT'); p.T('ระดับพื้นดิน', (lx + 11.9, G + 1.2), h=1.7, align='BOTTOM_LEFT')
    # ---- เหล็ก (กติกาเส้น Earth 20 ธ.ค. รอบ 2 · ตำแหน่งจาก geo(): แตะกันพอดี ไม่จมกัน) ----
    G_ = geo(s, rb, ped, f); yB = Y(zb); W = lambda d: max(d / 1000 * f, MIN_W)
    T_ = lambda pts: [(cx + x, yB + y) for x, y in pts]
    dmat, dper, ny = G_['dmat'], G_['dper'], (rb.get('bars_y') or [0])[0]
    mat = bar(T_(mat_bar(G_)), dmat, f)
    dots = [(cx - G_['x_dot0'] + 2 * G_['x_dot0'] * i / max(ny - 1, 1), yB + G_['y_dot']) for i in range(ny)]
    ytop_in = yB + G_['y_r']
    bends = [bar([(x_, dots[0][1]), (x_, ytop_in)], dper, f, cap=2) for x_, _ in dots[1:-1]]
    ring = rb.get('rings'); ring_pts = [(cx - G_['x_r'], ytop_in), (cx + G_['x_r'], ytop_in)] if ring else []
    cut = unary_union([dotg(q, dper, f) for q in dots] + [dotg(q, G_['dr'], f) for q in ring_pts])
    mains = ties = dows = None; leg = 0; xd = 0; lap = 0; dd = 16
    if ped:
        xm, xd, dm_, dd = G_['xm'], G_['xd'], G_['dm'], G_['dd']
        mains = unary_union([bar([(cx + sx * xm, ytop_ped), (cx + sx * xm, yB + G_['y_main0'])], dm_, f) for sx in (-1, 1)])
        st = ped['rb'].get('stirrup')
        if st:                                   # ปลอก: อ้อมนอกเหล็กยืนเต็มกว้าง (ขาด้านไกล อยู่หลังเหล็กยืน)
            ds_, sp = st[0], st[1] * f; xo = xm + (W(dm_) + W(ds_)) / 2; y = Y(ftop) + 0.05 * f; tl = []
            while y < ytop_ped - 0.5:
                tl.append(bar([(cx - xo, y), (cx + xo, y)], ds_, f)); y += sp
            yt_ = Y(ftop) - COVER_BOT * f - W(ds_) / 2
            tl.append(bar([(cx - xo, yt_), (cx + xo, yt_)], ds_, f))   # ปลอกในฐาน (ต้นฉบับ)
            ties = unary_union(tl)
        if rb.get('dowel'):
            lap = (rb.get('dowel_lap') or 0) * f; leg = G_['leg_end'] - G_['pb']
            dows = unary_union([bar([(cx + sx * xd, Y(ftop) + lap), (cx + sx * xd, yB + G_['y_leg']), (cx + sx * G_['leg_end'], yB + G_['y_leg'])], dd, f) for sx in (-1, 1)])
            if G_['leg_cut']: p.c.info.setdefault('dowel_leg_cut', []).append(f"{mk} {leg / f:.3f}")
    far_ring = bar(ring_pts, G_['dr'], f) if ring_pts else None
    # หน้า → หลัง: หน้าตัด (ตะแกรงบน รัดรอบ) → ตะแกรงล่างในระนาบ → เหล็กยืน → เดือย → ปลอก (ขาด้านไกล) → รัดรอบด้านไกล → ปลายงอด้านไกล
    layered(p, [(cut, REBAR_COL), (mat, REBAR_COL), (mains, REBAR_COL), (dows, REBAR_COL), (ties, REBAR_COL),
                (far_ring, 8), (unary_union(bends) if bends else None, 8)])
    yb_line = yB + G_['y_mat'] + W(dmat) / 2
    if ped and rb.get('dowel'):
        dw = rb['dowel']
        # ป้าย DOWEL BAR: เส้นนอนผ่านเดือยทั้งสอง + ขีด (ต้นฉบับ)
        yl = Y(ftop) + lap * 0.75
        lines_ = ['DOWEL BAR', f'{dw[0]}-DB {dd}mm.', f"(ทาบ {rb.get('dowel_lap', 0):.2f} ม.)"]   # สั้นลงให้พอที่ว่างระหว่างมิติกับตอม่อเมื่อระยะบรรทัด 2.6h (21 ธ.ค. 2569)
        xl_ = min(cx - 35.2, cx - pb - 2.5 - max(text_w(l, TH) for l in lines_))   # ไม่ทับตอม่อ (ระยะบรรทัด 2.6h)
        for i, ln in enumerate(lines_): p.T(ln, (xl_, yl + 5.2 - i * 5.2), align='MIDDLE_LEFT')
        xs_ = xl_ + text_w(lines_[1], TH) * 0.9 + 1.0   # เส้นชี้ต่อท้ายบรรทัด "4-DB 16mm." (ต้นฉบับ: เริ่มท้ายข้อความ)
        p.L([(xs_, yl), (cx + xd + 0.5, yl)], 'S-ANNO-TEXT', color=1)
        for sx in (-1, 1): p.tick((cx + sx * xd, yl))
        if leg: p.dim((cx - pb - leg, Y(ftop) + 2.0), (cx - pb, Y(ftop) + 2.0), (cx - pb - leg / 2, Y(ftop) + 8.5))
    # ---- ป้ายชี้ขวา (ต้นฉบับ: x = ขอบขวาฐาน + 7.5) ----
    tx = x1 + 7.5; ft = Y(ftop)
    nper = (rb.get('bars_y') or [0])[0]; nmat = (rb.get('bars_x') or [0])[0]
    span = s['b'] - 2 * COVER_PLAN
    if dots:
        d0 = dots[min(len(dots) - 1, len(dots) // 2 + 1)]; p.circle(d0, 1.75, layer='S-ANNO-TEXT', color=1)
        ty = ft + 24.75; e = (d0[0] + (ty - d0[1]) * 0.27, ty)
        p.leader([(d0[0] + (e[0] - d0[0]) * 1.75 / math.hypot(e[0] - d0[0], e[1] - d0[1]), d0[1] + 1.75 * (e[1] - d0[1]) / math.hypot(e[0] - d0[0], e[1] - d0[1])), e, (tx - 1.0, ty)],
                 f"{nper}-DB {dper}มม. @{ceil05(span / max(nper - 1, 1)):.2f} ม.", tx)
    if nmat:
        q = (cx + (x1 - cx) * 0.45, yb_line - dmat / 1000 / 2 * f); ty = ft + 16.37; e = (q[0] + (ty - q[1]) * 0.27, ty)
        p.tick(q); p.leader([q, e, (tx - 1.0, ty)], f"{nmat}-DB {dmat}มม. @{ceil05(span / max(nmat - 1, 1)):.2f} ม.", tx)
    if ring_pts:
        q = ring_pts[1]; p.circle(q, 1.75, layer='S-ANNO-TEXT', color=1); ty = ft + 10.29
        q2 = (q[0] - 7.0, ring_pts[0][1]); p.tick(q2)
        e1 = (q[0] + 0.3 * (ty - q[1]) * 0.27 + 2.5, ty); e2 = (q2[0] + (ty - q2[1]) * 0.27, ty)
        p.L([(q[0] + 0.6, q[1] + 1.65), e1], 'S-ANNO-TEXT', color=1); p.leader([q2, e2, (tx - 1.0, ty)], f"RB {ring[1]}mm.(รัดรอบ)", tx)
    if ped:
        ty = ft + 41.9; tip = (cx + pb, ty - 1.6)
        p.leader([tip, (tx - 1.0, ty - 1.6)], f"เสาตอม่อ {ped['b']:.2f}x{ped['h']:.2f} ม.", tx + 1.2); p.arrow(tip, (tx, ty - 1.6), solid=False)
    if s.get('lean'):
        ya = (Y(zb) + Y(zl)) / 2 + 0.0; xa = x1 - 3.5; yh = Y(zs) - 2.0
        p.L([(xa, Y(zl) + 0.6), (xa, yh), (tx - 1.0, yh)], 'S-ANNO-TEXT', color=1); p.arrow((xa, Y(zl) + 0.6 + 1.6), (xa, yh)); p.T('คอนกรีตหยาบ', (tx, yh + 2.5))
    if s.get('sand'):
        xa = x1 - 8.5; yh = Y(zs) - 10.5; ym = (Y(zl) + Y(zs)) / 2
        p.L([(xa, ym), (xa, yh), (tx - 1.0, yh)], 'S-ANNO-TEXT', color=1); p.arrow((xa, ym + 1.6), (xa, yh)); p.T('ทรายหยาบอัดแน่น', (tx, yh + 3.6))
    # ---- มิติซ้าย: ต่อเนื่อง (ดิน → หลังฐาน → ท้องฐาน → คอนกรีตหยาบ → ทราย) + รวม ----
    chain = [gl_z, ftop, zb] + ([zl] if s.get('lean') else []) + ([zs] if s.get('sand') else [])
    xc = min(x0 - 10.6, cx - 38.5); xt = xc - 5.0          # ต้นฉบับ: F1 ห่างศูนย์ 38.5 (= ขอบ − 10.6) · F2 ห่างศูนย์เท่ากัน
    for a, b in zip(chain, chain[1:]):
        if (a - b) * f > 5.5: p.dim((x0, Y(b)), (x0, Y(a)), (xc, (Y(a) + Y(b)) / 2), angle=90); continue
        d_ = p.c.msp.add_linear_dim(base=p.P(xc, (Y(a) + Y(b)) / 2), p1=p.P(x0, Y(b)), p2=p.P(x0, Y(a)), angle=90, dimstyle=p.c.dimname,
                                    override={'dimtxt': 1e-4}, dxfattribs={'layer': 'S-ANNO-DIMS'}); d_.render()
        blk = d_.dimension.get_geometry_block()
        for e_ in list(blk):
            if e_.dxftype() in ('MTEXT', 'TEXT'): blk.delete_entity(e_)   # ช่วงสั้น: ป้ายแนวนอนขวาเส้นมิติ (ต้นฉบับ 0.05 0.10)
        p.T(f'{a - b:.2f}', (xc + 0.5, (Y(a) + Y(b)) / 2 - (0.9 if b == chain[-1] else -0.4)), align='MIDDLE_LEFT', color=3)
    p.dim((x0, Y(chain[-1])), (x0, Y(chain[0])), (xt, (Y(chain[0]) + Y(chain[-1])) / 2), angle=90)
    p.dim((x0, Y(zs)), (x1, Y(zs)), (cx, Y(zs) - 17.5), text=f"{s['b']:.2f}x{s['d']:.2f}")
    # หมายเหตุดิน
    qa = s.get('soil_qa') or rb.get('soil_qa')
    if qa:
        p.T('หมายเหตุ :  ดินรับน้ำหนักแบกทานได้', (x1 - 0.4, Y(zs) - 26.3), align='MIDDLE_LEFT', color=1)
        p.T(f"ไม่น้อยกว่า {qa:g} ตัน/ตร.ม", (x1 + 9.6, Y(zs) - 31.5), align='MIDDLE_LEFT', color=1)
    p.T('SECTION VIEW', (cx, SEC_LBL_Y), h=3.0, align='MIDDLE_CENTER', color=7); box_(p, 'SECTION VIEW', (cx, SEC_LBL_Y))


def _break(p, cx, y, hw, layer='S-FNDN'):
    """เส้นตัดจบ (break): เส้นนอนกว้างกว่าชิ้น + หยัก S กลาง (ต้นฉบับ)"""
    p.L([(cx - hw, y), (cx - 0.8, y)], layer, color=7); p.L([(cx + 0.8, y), (cx + hw, y)], layer, color=7)
    s = [(cx - 0.8, y), (cx - 0.3, y - 0.2), (cx - 0.1, y - 1.3), (cx + 0.1, y + 1.3), (cx + 0.3, y + 0.2), (cx + 0.8, y)]
    p.L(s, layer, color=7)


# ---------------- แผ่นเหล็กหัวเสา 1:10 ----------------
def plate_detail(p, m):
    pl = (m.get('design') or {}).get('plates') or {}
    if not pl: return None
    secs = {s['id']: s for s in m.get('sections', [])}; nd = {n['id']: n for n in m.get('nodes', [])}
    def steel_on(nid):                           # เหล็กที่วางบนแผ่น (ต้นฉบับวาดหน้าตัด 2C ตั้งบนแผ่น): ผ่านจุดแผ่นในแปลน ±0.06 · ศูนย์สูงกว่าแผ่น 0–0.15 ม.
        q = nd.get(nid)
        if not q: return None
        for x in m.get('members', []):
            if x['type'] not in ('steel_column', 'steel_beam'): continue
            a, b = nd[x['i']], nd[x['j']]
            if LineString([(a['x'], a['y']), (b['x'], b['y'])] if (a['x'], a['y']) != (b['x'], b['y']) else [(a['x'], a['y']), (a['x'] + 1e-9, a['y'])]).distance(Point(q['x'], q['y'])) > 0.06: continue
            if -1e-3 <= min(a['z'], b['z']) - q['z'] < 0.15: return secs.get(x['section'])
    nid = next((k_ for k_ in pl if steel_on(k_)), next(iter(pl)))   # แผ่นที่มีเสาเหล็กตั้ง (ต้นฉบับวาดเสาเหล็ก 2C บนแผ่น)
    d = pl[nid]; stl = steel_on(nid)
    B, Lp, t = [v / 1000 for v in d['plate']]; nb, db, lb = d.get('bolts') or [4, 10, 30]
    col = next((secs.get(x['section']) for x in m.get('members', []) if x['type'] == 'column' and nid in (x['i'], x['j'])), None)
    f = 100.0                                   # 1:10 บนแผ่น 1:20 → มม. แผ่น = ม. × 100
    cx, cy = PLATE['plan']; hb, hl = B / 2 * f, Lp / 2 * f
    p.L([(cx - hb, cy - hl), (cx + hb, cy - hl), (cx + hb, cy + hl), (cx - hb, cy + hl)], 'S-STEL', close=True, color=7)
    e = BOLT_EDGE * f
    bx = [(cx - hb + e, cy - hl + e), (cx + hb - e, cy - hl + e), (cx + hb - e, cy + hl - e), (cx - hb + e, cy + hl - e)][:int(nb)]
    for q in bx:
        p.circle(q, db / 1000 * f * 0.87, layer='S-STEL', color=7); p.circle(q, db / 1000 * f * 0.55, layer='S-STEL', color=7); p.circle(q, db / 1000 / 2 * f * 0.63, layer='S-STEL', color=7)
    if stl:                                      # 2C ประกบ: กรอบ 2b × h + เส้นกลาง
        two = str(stl.get('id', '')).startswith('2C'); sw = stl.get('b', 0.1) / 2 * f;   # b ในโมเดล = กว้างรวม (2C ประกบ 0.10)
        sh = stl.get('h', 0.1) / 2 * f
        p.L([(cx - sw, cy - sh), (cx + sw, cy - sh), (cx + sw, cy + sh), (cx - sw, cy + sh)], 'S-STEL', close=True, color=7)
        if two: p.L([(cx, cy - sh), (cx, cy + sh)], 'S-STEL', color=7)
    p.dim((cx - hb, cy - hl), (cx - hb, cy + hl), (cx - hb - 8.5, cy), angle=90, text=f'{B:.2f}')
    p.dim((cx - hb, cy + hl), (cx + hb, cy + hl), (cx, cy + hl + 6.3), text=f'{Lp:.2f}')
    # รูปด้าน: เสา คสล. ใต้แผ่น (ตัดจบล่าง) · แผ่น · เสาเหล็กบน (ตัดจบบน) · J-Bolt
    sx = PLATE['side_x']; yt = PLATE['col_top']; cw = (col.get('b', 0.2) if col else B) / 2 * f
    yb = yt - 35.4; tt = max(t * f, 0.9)
    p.L([(sx - cw, yb), (sx - cw, yt), (sx + cw, yt), (sx + cw, yb)], 'S-COLS', color=7); _break(p, sx, yb, cw + 3.0, 'S-COLS')
    p.L([(sx - hb, yt), (sx + hb, yt), (sx + hb, yt + tt), (sx - hb, yt + tt)], 'S-STEL', close=True, color=7)
    if stl:
        sw = stl.get('b', 0.1) / 2 * f; ys = yt + tt + 17.1
        p.L([(sx - sw, yt + tt), (sx - sw, ys)], 'S-STEL', color=7); p.L([(sx + sw, yt + tt), (sx + sw, ys)], 'S-STEL', color=7); _break(p, sx, ys, sw + 2.5, 'S-STEL')
    r = db / 1000 / 2 * f; Lb = lb / 100 * f; hk = 1.9
    for k_, xb in enumerate((sx - hb + e, sx + hb - e)):
        top = yt + tt + 0.8; bot = top - Lb; inw = 1 if k_ == 0 else -1
        p.L([(xb - r, top), (xb - r, bot + hk)], 'S-STEL', color=7); p.L([(xb + r, top), (xb + r, bot + hk)], 'S-STEL', color=7)
        p.L([(xb - r * 1.6, top - 0.5), (xb + r * 1.6, top - 0.5), (xb + r * 1.6, top + 0.4), (xb - r * 1.6, top + 0.4)], 'S-STEL', close=True, color=7)   # น็อต
        yy = top - 1.0
        while yy > top - 7.5: p.L([(xb - r, yy), (xb + r, yy)], 'S-STEL', color=7); yy -= 0.25   # เกลียว
        cxh = xb + inw * hk
        for rr in (hk - r, hk + r):
            arc = [(cxh + inw * -1 * rr * math.cos(a_ * math.pi / 16), bot + hk - rr * math.sin(a_ * math.pi / 16)) for a_ in range(17)]
            p.L(arc, 'S-STEL', color=7)
        p.L([(cxh + inw * (hk - r), bot + hk), (cxh + inw * (hk - r), bot + hk + 3.4)], 'S-STEL', color=7)
        p.L([(cxh + inw * (hk + r), bot + hk), (cxh + inw * (hk + r), bot + hk + 3.4)], 'S-STEL', color=7)
        p.L([(cxh + inw * (hk - r), bot + hk + 3.4), (cxh + inw * (hk + r), bot + hk + 3.4)], 'S-STEL', color=7)
    tx = sx + hb + 9.3
    tip = (sx + hb - 0.6, yt + tt / 2); ty = yt + 9.1
    p.leader([tip, (sx + hb + 1.5, ty), (tx - 1.0, ty)], f"Plate {d['plate'][0]:g}x{d['plate'][1]:g}x{d['plate'][2]:g} มม", tx); p.tick(tip)
    xb = sx + hb - e + r; tip2 = (xb, yt - 16.0); ty2 = yt - 1.0
    p.leader([tip2, (sx + hb + 1.5, ty2), (tx - 1.0, ty2)], ['J-Bolt ชุบกัลวาไนซ์', f'{db:g}x{lb * 10:g} มม'], tx); p.tick(tip2)
    return nid


def title(p, x0, uy, text, scale_txt):
    """ชื่อรูปแบบขยาย (ต้นฉบับ S.3.01: ชื่อชิดซ้าย x0 + 2.49 สูง 3.1 สี 4 · เส้นใต้สี 1 ยาวตามชื่อ · มาตราส่วน ใต้เส้น 4.0 · 1 : n ที่ +24.64)"""
    from common.core import text_w as tw_
    k = p.k; w = tw_(text, 3.1) + 2.49 + LINE_PAD
    p.c.msp.add_line(p.P(x0, uy), p.P(x0 + max(w, 49.89), uy), dxfattribs={'layer': 'S-ANNO-TITL', 'color': 1})
    p.T(text, (x0 + 2.49, uy + 2.5), h=3.1, align='LEFT', color=4, layer='S-ANNO-TITL')
    p.T('มาตราส่วน', (x0, uy - 4.0), h=1.9, align='MIDDLE_LEFT', color=2, layer='S-ANNO-TITL')
    p.T(scale_txt, (x0 + 24.64, uy - 4.0), h=1.9, align='MIDDLE_LEFT', color=2, layer='S-ANNO-TITL')


def draw(c):
    global REBAR_STYLE, REBAR_COL, COVER_COL
    p = Pen(c); m = c.m
    COVER_COL = cover(m)['pedestal']
    REBAR_STYLE = (((m.get('drawing') or {}).get('struct') or {}).get('rebar_style')) or 'outline'
    REBAR_COL = 7 if REBAR_STYLE == 'outline' else 3
    gl = next((l['z'] for l in m.get('levels', []) if l.get('name') == 'GL'), 0.0)
    ts = types(m)
    if len(ts) > len(VIEWS): c.info['warn'] = f'ฐาน {len(ts)} แบบ — แผ่นนี้วางได้ {len(VIEWS)} แบบ (เกินไม่วาด)'
    for v, (mk, s, rb, ped) in zip(VIEWS, ts):
        top_view(p, v, mk, s, rb, ped)
        section(p, v, mk, s, rb, ped, gl)
        title(p, v['title_x'], TITLE_UY, f'แบบขยายฐานราก {mk}', f'1 : {c.scale}')
    c.info['footing_types'] = [t[0] for t in ts[:len(VIEWS)]]
    c.info['plate'] = plate_detail(p, m)
    if c.info['plate']: title(p, PLATE['title_x'], PLATE['title_uy'], 'แบบขยายแผ่นเหล็กหัวเสา', f'1 : {c.scale // 2}')
    return ts[:len(VIEWS)]

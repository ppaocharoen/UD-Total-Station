"""ก้อน 7: A.7.01 แบบขยายประตู (แปลน + รูปด้าน + ตาราง 1:25) + แบบขยายสัญลักษณ์ห้องน้ำ D.1–D.3 (1:15) — สกิล dw-detail
ต้นฉบับ ท12 PDF หน้า 22 · พิกัดบนแผ่น = มม. จากจุดตั้งกรอบ (ค่าตำแหน่งต่อโครงการเก็บใน drawing.details[A.7.01])

details[] = {sheet, title, title_mm, doors: [{type, no, panel [x0, x1], x_mm, no_mm, level_mm}],
             signs: [{finish, label, block, size, at_mm}], sign_scale, sign_titles: [{title, labels, at_mm, co_mm}], sign_notes}
- รูปทรงประตูจาก opening_types[type] (w h look) · ข้อความตาราง = opening_types[type].schedule [[หัวข้อ, ข้อความ], ...]
- swing (DR1): วงกบ frame · บาน leaf · เว้นใต้บาน = h − frame − leaf_h (กากบาท HIDDEN2) · สามเหลี่ยมเปิดชี้บานพับ (ขวา) · มือจับ handle_z
- slide_hung (DR2): ช่อง w (หน้าเสา–หน้าเสา) · บาน panel · ที่เก็บบาน park · รางบน panel_h → h · ลูกฟัก panes (ล่าง→บน) · ป้าย D.3 = finishes ป้ายคนพิการ (z − พื้น)
"""
import math
from ezdxf.math import Vec2
from shapely.geometry import Point, Polygon
from common.core import *
from ezdxf.tools.pattern import IMPERIAL_PATTERN as _PAT   # ลายตามต้นฉบับ (นิยามนิ้ว · สเกลเดียวกับ DXF ต้นฉบับ)

BASE_Y = 92.08        # ระดับพื้นรูปด้าน (มม.) · เส้นพื้นสี 3 พาดทั้งสองช่อง
PLAN_Y = 238.08       # ผิวนอกผนังในแปลน (มม.)
TABLE = dict(top=81.79, bot=25.79, row=8.0, sep=30.0, lab_dx=3.42, txt_dx=5.42, base_dy=5.29, frame_top=273.47)
NO_Y, NO_R = 86.8, 2.745   # วงกลมเลขประตู (บล็อก SYMB_DOO 0.375)
LEVEL_TEXT = 'ระดับพื้นภายในห้องน้ำ'
L_DOOR = {'layer': 'A-ELEV-DOOR', 'color': 15}
L_THIN = {'layer': 'A-ELEV-DOOR', 'color': 8}


class _S:
    """พิกัดแผ่น: P(มม.) และ ม.(มาตราส่วน 1:25 → 1 ม. = 40 มม.)"""
    def __init__(self, c): self.c = c; self.k = c.k
    def P(self, x, y): return (self.c.lay['ox'] + x * self.k, self.c.lay['oy'] + y * self.k)
    def M(self, x0mm, y0mm, u, z, f=1.0): return self.P(x0mm + u * 40 * f, y0mm + z * 40 * f)


def _rect(msp, a, b, att):
    (x0, y0), (x1, y1) = a, b
    return msp.add_lwpolyline([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], close=True, dxfattribs=att)


def _dim(c, p1, p2, base, vert, lfac=1.0):
    ov = {'dimsah': 1}
    if lfac != 1.0: ov['dimlfac'] = lfac
    if vert: d = c.msp.add_linear_dim(base=(base, p1[1]), p1=p1, p2=p2, angle=90, dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
    else: d = c.msp.add_linear_dim(base=(p1[0], base), p1=p1, p2=p2, dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
    d.render(); return 1


def _slide_arrow(c, S, x0mm, ymm, side=1):
    """ลูกศรทิศบานเลื่อน (ต้นฉบับ ท12 ชั้น DIM สี 1 · เส้นต่อเนื่องเส้นเดียว 6 จุด): ก้าน 14.874 มม. ชี้ไปทางที่เก็บบาน (−x)
    หัวสี่เหลี่ยมด้านขนาน: ปลาย → (1.525, 1.525) → (4.415, 1.525) → ย้อน (2.88, 1.525) → ลงก้าน (1.355, 0) · side = ด้านของหัว (+1 บน รูปด้าน / −1 ล่าง แปลน)"""
    pts = [(14.874, 0), (0, 0), (1.525, 1.525), (4.415, 1.525), (2.88, 1.525), (1.355, 0)]
    c.msp.add_lwpolyline([S.P(x0mm + u, ymm + side * v) for u, v in pts], dxfattribs={'layer': 'A-ANNO-SPEC', 'color': 1})


def _floor_z(m, xy):
    """ระดับพื้นที่ประตู/ป้าย (ผืนพื้นที่ใกล้จุดภายใน 0.3 ม. สูงสุด)"""
    zs = [f.get('z', 0) for f in m.get('finishes', []) if f.get('kind') == 'floor' and f.get('polygon') and Polygon(f['polygon']).distance(Point(xy)) < 0.3]
    return max(zs) if zs else 0.0


# ---------------- ประตูบานเปิด ----------------
def swing(c, S, ot, d):
    k, msp = c.k, c.msp; x0 = d['x_mm']; y0 = BASE_Y
    W, H = ot['w'], ot['h']; lk = ot.get('look') or {}; fr = lk.get('frame', 0.05); lw, lh = lk.get('leaf', [W - 2 * fr, H - 0.15])
    gap = H - fr - lh; hz = lk.get('handle_z', 1.0)
    E = lambda u, z: S.M(x0, y0, u, z)
    msp.add_lwpolyline([E(0, 0), E(0, H), E(W, H), E(W, 0)], dxfattribs={'layer': 'A-ELEV-WALL', 'color': 2})     # ขอบช่อง สี 2
    msp.add_lwpolyline([E(W, gap), E(W, H), E(0, H), E(0, gap), E(fr, gap), E(fr, H - fr), E(W - fr, H - fr), E(W - fr, gap)], dxfattribs=L_DOOR)
    for u in (0, W): msp.add_line(E(u, 0), E(u, gap), dxfattribs=L_DOOR)
    msp.add_line(E(W, gap), E(W - fr, gap), dxfattribs=L_DOOR)
    _rect(msp, E(fr, gap), E(W - fr, gap + lh), L_DOOR)                                               # บาน
    msp.add_lwpolyline([E(fr, gap + lh), E(W - fr, gap + lh / 2), E(fr, gap)], dxfattribs={'layer': 'A-ELEV-DOOR', 'color': 8, 'linetype': 'CENTER2', 'ltscale': 0.3})   # ยอดชี้บานพับขวา
    for a, b in ((E(0, gap), E(W, 0)), (E(0, 0), E(W, gap))):
        msp.add_line(a, b, dxfattribs={'layer': 'A-ELEV-DOOR', 'color': 1, 'linetype': 'HIDDEN2', 'ltscale': 1.0})
    _rect(msp, E(fr, hz + 0.0045), E(fr + 0.0705, hz + 0.0478), L_DOOR)                              # มือจับ (แผ่น + ก้าน)
    _rect(msp, E(fr + 0.0408, hz + 0.068), E(fr + 0.063, hz + 0.249), L_DOOR)
    n = 0
    n += _dim(c, E(0, H), E(W, H), S.P(0, y0 + (H + 0.563) * 40)[1], False)
    n += _dim(c, E(fr, H - fr), E(W - fr, H - fr), S.P(0, y0 + (H + 0.363) * 40)[1], False)
    xl1, xl2 = S.P(x0 - 9.4, 0)[0], S.P(x0 - 16.4, 0)[0]
    n += _dim(c, E(0, 0), E(0, gap), xl1, True); n += _dim(c, E(0, gap), E(0, gap + lh), xl1, True)
    n += _dim(c, E(0, 0), E(0, H), xl2, True)
    # แปลน: วงกบลึก 0.10 (ความหนาผนัง) · บานเปิดออก +y ชิดวงกบขวา · เส้นวงเปิด HIDDEN3 สี 1
    t = 0.10; Pp = lambda u, v: S.M(x0, PLAN_Y, u, v)
    A = {'layer': 'A-DOOR', 'color': 7}
    _rect(msp, Pp(0, 0), Pp(fr, t), A); _rect(msp, Pp(W - fr, 0), Pp(W, t), A)
    _rect(msp, Pp(W - fr - 0.04, t - 0.01), Pp(W - fr, t - 0.01 + lw), A)
    ctr = Pp(W - fr, t / 2); r = lw * 40 * k
    msp.add_arc(ctr, r, 90, 180, dxfattribs={'layer': 'A-DOOR', 'color': 1, 'linetype': 'HIDDEN3', 'ltscale': 0.6})
    n += _dim(c, Pp(0, 0), Pp(0, t), S.P(x0 - 11.6, 0)[0], True)
    return n


# ---------------- ประตูบานเลื่อนรางแขวน ----------------
def slide(c, S, ot, d, m):
    k, msp = c.k, c.msp; x0 = d['x_mm']; y0 = BASE_Y
    lk = ot.get('look') or {}; W, H = ot['w'], ot['h']; pw, ph = lk.get('panel', [W, H - 0.1]); park = lk.get('park', pw - 0.10)
    st = 0.05; fr = 0.07
    P1 = 0.0; P0 = P1 - park; P3 = P1 + st + W; P2 = P3 - st
    E = lambda u, z: S.M(x0, y0, u, z)
    # รูปด้าน: ราง (กล่อง ph→H) · เส้นวงกบขวาเต็มสูง · บาน + กรอบใน 0.07 · ลูกฟักคั่นที่รอยต่อ panes · กระจกฝ้า = ประกาย 3 เส้น · มือจับ · ลูกศรเลื่อน
    msp.add_line(E(P3, ph), E(P0, ph), dxfattribs=L_DOOR); msp.add_line(E(P3, H), E(P0, H), dxfattribs=L_DOOR)
    msp.add_line(E(P0, H), E(P0, ph), dxfattribs=L_DOOR); msp.add_line(E(P3, 0), E(P3, H), dxfattribs=L_DOOR)
    _rect(msp, E(P1, 0), E(P2, ph), L_DOOR); msp.add_line(E(P2, 0), E(P3, 0), dxfattribs=L_DOOR)
    _rect(msp, E(P1 + fr, fr), E(P2 - fr, ph - fr), L_DOOR)
    panes = lk.get('panes') or [ph]; bs = [0.0]
    for p in panes: bs.append(bs[-1] + p)
    rails = [(b - fr / 2, b + fr / 2) for b in bs[1:-1]]
    for a, b in rails: _rect(msp, E(P1 + fr, a), E(P2 - fr, b), L_DOOR)
    edges = [fr] + [v for ab in rails for v in ab] + [ph - fr]
    cx = (P1 + P2) / 2
    for i in range(0, len(edges), 2):
        za, zb = edges[i], edges[i + 1]
        # กระจกฝ้า: ต้นฉบับ AR-SAND 0.002 ถี่จนไม่พิมพ์ (PDF ขาว) → ไม่ใส่ลาย มีแต่ประกาย
        cz = (za + zb) / 2 + 0.03; cmm = S.M(x0, y0, cx, cz)
        for (ax, ay), (bx, by) in (((-4.07, -4.65), (4.07, 4.66)), ((-2.61, -0.76), (0.08, 2.15)), ((-0.21, -3.02), (2.27, -0.26))):
            msp.add_line((cmm[0] + ax * k, cmm[1] + ay * k), (cmm[0] + bx * k, cmm[1] + by * k), dxfattribs=L_THIN)
    hz = lk.get('handle_z', 1.01)
    _rect(msp, E(P2 - 0.0478, hz - 0.2), E(P2 - 0.0178, hz + 0.2), L_DOOR)
    _slide_arrow(c, S, x0 + 14.56, y0 + (rails[0][0] + 0.1053 if rails else 0.5873) * 40)
    # ป้าย D.3 บนบาน (finishes ป้ายคนพิการ · z จากพื้นที่ประตู)
    sg = None
    for f in m.get('finishes', []):
        if 'ป้ายสัญลักษณ์' in (f.get('spec') or '') and 'พิการ' in f['spec'] and f.get('place'):
            pl = f['place'][0]; zf = _floor_z(m, pl['xyz'][:2]); sg = pl['xyz'][2] - zf
    if sg is not None:
        msp.add_blockref('UD-EL-SIGN-ACC', E(cx, sg), dxfattribs={'layer': 'A-ELEV-SIGN'})
    n = 0
    n += _dim(c, E(P0, H), E(P3, H), S.P(0, y0 + (H + 0.613) * 40)[1], False)
    n += _dim(c, E(P1, ph), E(P2, ph), S.P(0, y0 + (H + 0.413) * 40)[1], False)
    xr1, xr2 = S.M(x0, 0, P3, 0)[0] + 12.1 * k, S.M(x0, 0, P3, 0)[0] + 18.21 * k
    n += _dim(c, E(P3, ph), E(P3, H), xr1, True); n += _dim(c, E(P3, 0), E(P3, ph), xr1, True)
    n += _dim(c, E(P3, 0), E(P3, H), xr2, True)
    # แปลน: ผนัง 0.10 (ฉาบ 0.02 + อิฐ ANSI31) ซ้ายช่อง · เสาเอ็น 0.10 สามต้น · บานปิดนอกผิว −0.05 · ตัวหยุดบาน · บานเก็บเส้นประ · ลูกศร
    t = 0.10; Pp = lambda u, v: S.M(x0, PLAN_Y, u, v)
    C8 = {'layer': 'A-WALL', 'color': 8}
    for u0 in (P0 - 0.10, P1 - st, P3):
        wp = [Pp(u0, 0), Pp(u0 + 0.10, 0), Pp(u0 + 0.10, t), Pp(u0, t)]
        wipeout(msp, wp, 'A-WALL-MASK'); msp.add_lwpolyline(wp, close=True, dxfattribs={'layer': 'A-COLS', 'color': 8})
    for v in (0, 0.02, 0.08, t): msp.add_line(Pp(P0, v), Pp(P1 - st, v), dxfattribs=C8)
    h = msp.add_hatch(color=8, dxfattribs={'layer': 'A-WALL'}); h.set_pattern_fill('ANSI31', color=8, scale=0.4, angle=180, definition=_PAT['ANSI31'])
    h.paths.add_polyline_path([Pp(P0, 0.02), Pp(P1 - st, 0.02), Pp(P1 - st, 0.08), Pp(P0, 0.08)], is_closed=True)
    A = {'layer': 'A-DOOR', 'color': 7}
    _rect(msp, Pp(P1, -st), Pp(P2, 0), A)
    _rect(msp, Pp(P1 + st, 0), Pp(P1 + 2 * st, t), A)
    _rect(msp, Pp(P2, -st), Pp(P3, t), A)
    msp.add_lwpolyline([Pp(P0 + pw, 0), Pp(P0, 0), Pp(P0, -st), Pp(P0 + pw, -st)], dxfattribs={'layer': 'A-DOOR', 'color': 1, 'linetype': 'HIDDEN3', 'ltscale': 0.6})
    _slide_arrow(c, S, x0 + 14.56, PLAN_Y - 5.0, side=-1)
    n += _dim(c, Pp(P1 + st, t), Pp(P3, t), S.P(0, PLAN_Y + 22.6)[1], False)
    n += _dim(c, Pp(P1 + 2 * st, t), Pp(P2, t), S.P(0, PLAN_Y + 14.3)[1], False)
    yb = S.P(0, PLAN_Y - 17.88)[1]
    n += _dim(c, Pp(P0, -st), Pp(P1, -st), yb, False); n += _dim(c, Pp(P1, -st), Pp(P2, -st), yb, False)
    return n, sg


# ---------------- ช่อง + ตาราง ----------------
def panel(c, S, ot, d):
    """กรอบช่อง (DW สี 2) · แถวเลข (วงกลมเลข) · ตาราง แถวละ 8 มม. (เส้น 250) · ▽ ระดับพื้นภายในห้องน้ำ"""
    msp, k = c.msp, c.k; x0, x1 = d['panel']; T_ = TABLE
    B = {'layer': 'A-ANNO-TABL', 'color': 2}
    msp.add_lwpolyline([S.P(x0, T_['bot']), S.P(x1, T_['bot']), S.P(x1, T_['frame_top']), S.P(x0, T_['frame_top'])], close=True, dxfattribs=B)
    msp.add_line(S.P(x0, T_['top']), S.P(x1, T_['top']), dxfattribs=B)
    msp.add_line(S.P(x0 + T_['sep'], T_['top']), S.P(x0 + T_['sep'], T_['bot']), dxfattribs=B)
    msp.add_line(S.P(x0, BASE_Y), S.P(x1, BASE_Y), dxfattribs={'layer': 'A-ELEV-GRND', 'color': 3})
    rows = ot.get('schedule') or []
    nrow = int(round((T_['top'] - T_['bot']) / T_['row']))
    for i in range(1, nrow): msp.add_line(S.P(x0, T_['top'] - i * T_['row']), S.P(x1, T_['top'] - i * T_['row']), dxfattribs={'layer': 'A-ANNO-TABL', 'color': 250})
    for i, (lab, txt) in enumerate(rows[:nrow]):
        y = T_['top'] - i * T_['row'] - T_['base_dy']
        if lab: c.T(lab, S.P(x0 + T_['lab_dx'], y), h=2.0 * k, layer='A-ANNO-TEXT', align='LEFT')
        if txt: c.T(txt, S.P(x0 + T_['sep'] + T_['txt_dx'], y), h=2.0 * k, layer='A-ANNO-TEXT', align='LEFT')
    ctr = S.P(d['no_mm'], NO_Y)
    msp.add_circle(ctr, NO_R * k, dxfattribs={'layer': 'A-ANNO-DOOR', 'color': 9})
    c.T(str(d['no']), ctr, h=2.0 * k, layer='A-ANNO-DOOR')
    lx = d['level_mm']
    msp.add_lwpolyline([S.P(lx, BASE_Y), S.P(lx - 1.32, BASE_Y + 2.29), S.P(lx + 1.32, BASE_Y + 2.29)], close=True, dxfattribs={'layer': 'A-ANNO-LEVL', 'color': 15})
    e = c.T(LEVEL_TEXT, S.P(lx + 2.47, BASE_Y + 1.32), h=1.8 * k, layer='A-ANNO-LEVL', align='LEFT'); e.dxf.color = 15
    return len(rows) > nrow


# ---------------- ป้าย D.1–D.3 ----------------
def signs(c, S, det):
    """บล็อกป้ายจากคลัง (ขนาดจริง กลางป้าย) ที่มาตราส่วน sign_scale · มิติกว้าง (บน +10.53 มม.) สูง (ซ้าย −8.7 มม.) dimlfac · ป้ายชี้ 2 เส้น"""
    msp, k = c.msp, c.k; f = 25 / det.get('sign_scale', 15); n = 0
    notes = det.get('sign_notes') or []
    for sg in det.get('signs') or []:
        cx, cy = sg['at_mm']; a = sg['size']; hm = a * 40 * f / 2               # ครึ่งขนาด (มม.)
        msp.add_blockref(sg['block'], S.P(cx, cy), dxfattribs={'layer': 'A-ELEV-DOOR', 'xscale': f, 'yscale': f})   # แบบขยายป้าย: สี 15 ตามต้นฉบับ (S Man/S Women ชั้น door-win)
        n += _dim(c, S.P(cx - hm, cy + hm), S.P(cx + hm, cy + hm), S.P(0, cy + hm + 10.53)[1], False, lfac=1 / f)
        n += _dim(c, S.P(cx - hm, cy - hm), S.P(cx - hm, cy + hm), S.P(cx - hm - 8.7, 0)[0], True, lfac=1 / f)
        big = a >= 0.4
        legs = ([(2.35, -0.42), (4.53, 7.73)], [(12.53, -9.14), (14.71, -1.32)]) if big else ([(2.12, -0.83), (4.3, 7.32)], [(8.06, -8.46), (10.25, -1.4)])
        for txt, (tip, el) in zip(notes, legs):
            T0 = S.P(cx + tip[0], cy + tip[1]); E0 = S.P(cx + el[0], cy + el[1]); E1 = S.P(338.05, cy + el[1])
            A = {'layer': 'A-ANNO-SPEC', 'color': 1}
            msp.add_line(T0, E0, dxfattribs=A); msp.add_line(E0, E1, dxfattribs=A)
            d_ = (Vec2(E0) - Vec2(T0)).normalize(); nr = d_.orthogonal(); b = Vec2(T0) + d_ * (2.66 * k)
            msp.add_solid([T0, tuple(b + nr * 0.46 * k), tuple(b - nr * 0.46 * k)], dxfattribs=A)
            e = c.T(txt, (E1[0] + 1.0 * k, E1[1] + 0.19 * k), h=2.0 * k, layer='A-ANNO-SPEC', align='LEFT'); e.dxf.color = 2
    return n


def _title(c, S, at_mm, text, scale, labels=(), co_mm=None, sheet=''):
    """ชื่อรูป (เส้นใต้สี 1 · ชื่อ 3.1 มม. สี 4 · มาตราส่วน 1.9 มม. สี 2) + ป้ายอ้าง UD-CALLOUT ต่อท้าย (ห่าง 14.15 มม.)"""
    from common.core import add_attr
    k, msp = c.k, c.msp; ux, uy = S.P(*at_mm)
    x_end = S.P(co_mm, 0)[0] if co_mm else ux + max(36.46 * k, text_w(text, 3.1 * k) + 4 * k)
    msp.add_line((ux, uy), (x_end, uy), dxfattribs={'layer': 'A-ANNO-TITL', 'color': 1})
    c.T(text, (ux, uy + 2.5 * k), h=3.1 * k, layer='A-ANNO-TITL', align='LEFT').dxf.color = 4
    c.T('มาตราส่วน', (ux, uy - 4.0 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_LEFT').dxf.color = 2
    c.T(f'1 : {scale}', (ux + 24.64 * k, uy - 4.0 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_LEFT').dxf.color = 2
    sb = 10 * k
    for i, lb in enumerate(labels):
        bx = x_end + i * 14.15 * k
        ins = msp.add_blockref('UD-CALLOUT', (bx, uy), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': sb, 'yscale': sb})
        add_attr(msp, ins, 'NO', lb, (bx + 0.651 * sb, uy + 0.232 * sb), 0.23 * sb, color=4)
        add_attr(msp, ins, 'SH', sheet, (bx + 0.656 * sb, uy - 0.240 * sb), 0.19 * sb, color=2)


# ---------------- แผ่น ----------------
def draw(doc, m, scale=25, sheet_no='A.7.01'):
    from common import frame
    from detail import disroom as D
    sym_lib(doc)
    det = D.detail_of(m, sheet_no)
    if det is None: raise SystemExit(f'ไม่มี drawing.details แผ่น {sheet_no}')
    c = Ctx(doc, m, scale, extent=(0, 0, 1, 1))
    c.lay = dict(s=c.scale / 100, ox=0.0, oy=0.0)
    frame.frame_block(c, sheet_no, frame.ORIG_MM_FIX)
    S = _S(c); ots = m.get('opening_types') or {}; info = dict(doors={}, overflow=[])
    for d in det.get('doors') or []:
        ot = ots[d['type']]; st = (ot.get('look') or {}).get('style')
        if st == 'swing': n = swing(c, S, ot, d); info['doors'][d['type']] = dict(style=st, dims=n)
        elif st == 'slide_hung':
            n, sg = slide(c, S, ot, d, m); info['doors'][d['type']] = dict(style=st, dims=n, sign_z=None if sg is None else round(sg, 3))
        else: raise SystemExit(f'ยังไม่รองรับประตูแบบ {st} ({d["type"]})')
        if panel(c, S, ot, d): info['overflow'].append(d['type'])
        info['doors'][d['type']]['rows'] = len(ot.get('schedule') or [])
    info['sign_dims'] = signs(c, S, det)
    sc = det.get('sign_scale', 15)
    for t in det.get('sign_titles') or []: _title(c, S, t['at_mm'], t['title'], sc, t.get('labels') or (), t.get('co_mm'), sheet_no)
    _title(c, S, det.get('title_mm') or (269.47, 30.64), det.get('title') or 'แบบขยายประตู', c.scale)
    return dict(scale=c.scale, frame=c.info.pop('frame'), **c.info, **info)

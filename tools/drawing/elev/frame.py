"""ตำแหน่งกรอบ A3 + ชื่อรูป (role title / frame · ก้อน 4a) — ต้นฉบับ ท12 A.3.01–04 (มม. บนกระดาษ)
- กลุ่มรูป = เส้นพื้นดิน ซ้าย → ปลายข้อความระดับ ขวา · ล่าง = หัวกริด (GL − 63.2 มม.) · บน = ยอดหลังคา + 30 มม. (ที่ป้ายชี้)
  วางกลางพื้นที่เขียนในกรอบ (เหนือแถบรายละเอียดล่าง)
- คอลัมน์ระดับห่างขอบขวาอาคาร (รวมชายคา) 44 มม. ถ้าพอ (รูปด้านแคบ · ต้นฉบับด้าน 2/4) ไม่พอ 22 มม. (ด้านยาว 1/3)
- ชื่อรูป: เส้นใต้ สี 1 ยาว 36.46 มม. เริ่ม +3.62 มม. จากแถวมิติระดับ ที่ GL − 50 มม. (แนวเดียวกับมิติรวมล่าง)
  "รูปด้าน" สูง 3.1 มม. สี 4 ชิดซ้ายเหนือเส้น 2.5 มม. · "มาตราส่วน" / "1 : 50" สูง 1.9 มม. สี 2 ใต้เส้น 4 มม. (มาตราส่วนที่ +24.64 มม.)
  ต่อท้ายด้วยสัญลักษณ์รูปด้าน (หกเหลี่ยม + หลังคาสามเหลี่ยม สี 11) เลขรูปด้านสูง 3.1 มม. สี 5 · เลขแผ่นสูง 1.9 มม. สี 2
- รูปตัด (sym='sect' · ก้อน 5c-5 · ต้นฉบับ Sym_Ele A.4.01–06 · Earth 11 ธ.ค. 2569): วงกลม r 5.32 มม. สี 11 สัมผัสปลายเส้นใต้ + เส้นผ่านศูนย์กลาง สี 11
  + สามเหลี่ยม 45° สี 7 ยอดสูง 7.80 มม. ฐานกว้าง ±7.97 (ขาเลยเส้นกลาง 0.32 มม.) + ขีดข้าง 5.32→8.37 มม. + แรเงา ANSI31 สี 252 ในสามเหลี่ยมนอกวงกลม
  อักษรแนวตัด สูง 3.1 มม. สี 5 / เลขแผ่น 1.9 มม. สี 2 ห่างเส้นกลาง ±2.28 มม.
"""
from common.core import FRAME_W, FRAME_H, INNER, text_w

ROLES = ('title', 'frame')
GAP_MM = (44.0, 22.0)
BOT_MM, TOP_MM = 63.2, 30.0
COL_W_MM = 16.84 + 43.1 + 2.0          # คอลัมน์ระดับ: แถวมิติ → ปลายเส้นป้าย (ข้อความยาวคิดตอนวาด)


def layout(c, label_w, top_mm=TOP_MM, left_min=None):
    """→ c.lay (ox oy s) + c.level_x (แนวมิติระดับ) · label_w = ความยาวข้อความระดับยาวสุด (ม.)"""
    k = c.k; s = c.scale / 100
    u0, _, u1, vtop = c.bbox; ge = 4.44 * k
    w_in = (INNER[2] - INNER[0]) * s; h_in = (INNER[3] - INNER[1]) * s
    right_of = lambda gap: u1 + gap * k + max(COL_W_MM * k, (16.84 + 13.34) * k + label_w)
    gap = next((g for g in GAP_MM if (right_of(g) - (u0 - ge)) <= w_in - 2 * 40 * k), GAP_MM[-1])
    left, right = u0 - ge, right_of(gap)
    if left_min is not None:                                       # รูปตัด: ข้อความป้ายชี้ทางซ้ายต้องอยู่ในกรอบ (ไม่ดันคอลัมน์ระดับหลุดขวา)
        left = max(min(left, left_min - 5 * k), right - (w_in - 4 * k))
    bot, top = -BOT_MM * k, vtop + top_mm * k
    ox = (left + right) / 2 - (INNER[0] + INNER[2]) / 2 * s
    oy = (bot + top) / 2 - (INNER[1] + INNER[3]) / 2 * s
    c.lay = dict(s=s, ox=ox, oy=oy, xl=ox + INNER[0] * s, xr=ox + INNER[2] * s, fr=ox + FRAME_W * s, ft=oy + FRAME_H * s)
    c.level_x = u1 + gap * k
    c.info['level_gap_mm'] = gap
    return c.lay


def title(c, num, sheet_no, text='รูปด้าน', sym='elev'):
    k, msp, T = c.k, c.msp, c.T
    ux = c.level_x + 3.62 * k; uy = -50.0 * k; uw = 36.46 * k
    A = {'layer': 'A-ANNO-TITL'}
    msp.add_line((ux, uy), (ux + uw, uy), dxfattribs={**A, 'color': 1})
    e = T(text, (ux, uy + 2.5 * k), h=3.1 * k, layer='A-ANNO-TITL', align='LEFT'); e.dxf.color = 4
    e = T('มาตราส่วน', (ux, uy - 4.0 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_LEFT'); e.dxf.color = 2
    e = T(f'1 : {c.scale}', (ux + 24.64 * k, uy - 4.0 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_LEFT'); e.dxf.color = 2
    if sym == 'sect': return _sect_sym(c, ux + uw, uy, num, sheet_no)
    # สัญลักษณ์รูปด้าน (Sym_Ele_Em ต้นฉบับ): หลังคาสามเหลี่ยมกว้าง 16.46 สูง 8.22 มม. + หกเหลี่ยมกว้าง 11.6 สูง 10.04 มม.
    x0 = ux + uw; cx = x0 + 8.23 * k
    msp.add_lwpolyline([(x0, uy), (cx, uy + 8.22 * k), (x0 + 16.46 * k, uy)], dxfattribs={**A, 'color': 11})
    hx, hy = 5.8 * k, 5.02 * k
    msp.add_lwpolyline([(cx - hx, uy), (cx - hx / 2, uy + hy), (cx + hx / 2, uy + hy), (cx + hx, uy), (cx + hx / 2, uy - hy), (cx - hx / 2, uy - hy)], close=True, dxfattribs={**A, 'color': 11})
    msp.add_line((cx - hx, uy), (cx + hx, uy), dxfattribs={**A, 'color': 11})
    e = T(str(num), (cx, uy + 2.4 * k), h=3.1 * k, layer='A-ANNO-TITL', align='MIDDLE_CENTER'); e.dxf.color = 5
    e = T(sheet_no, (cx, uy - 2.4 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_CENTER'); e.dxf.color = 2


def _sect_sym(c, x0, uy, num, sheet_no):
    """สัญลักษณ์ชื่อรูปตัด (Sym_Ele ต้นฉบับ ท12 · มม. บนกระดาษ จากศูนย์วงกลม)"""
    k, msp, T = c.k, c.msp, c.T
    r = 5.32; cx = x0 + r * k
    P = lambda pts: [(cx + x * k, uy + y * k) for x, y in pts]
    A = {'layer': 'A-ANNO-TITL'}
    h = msp.add_hatch(color=252, dxfattribs=A)
    h.paths.add_polyline_path([(cx + 5.321 * k, uy, 0), (cx + 7.652 * k, uy, 0), (cx + 3.893 * k, uy + 3.759 * k, 0), (cx, uy + 7.652 * k, 0),
                               (cx - 3.893 * k, uy + 3.759 * k, 0), (cx - 7.652 * k, uy, 0), (cx - 5.321 * k, uy, -1.0)], is_closed=True)
    d = 0.0896 * k
    h.set_pattern_fill('ANSI31', color=252, definition=[[45.0, (0.0, 0.0), (-d, d), []]])
    msp.add_circle((cx, uy), r * k, dxfattribs={**A, 'color': 11})
    msp.add_line(*P([(-5.357, 0), (5.357, 0)]), dxfattribs={**A, 'color': 11})
    for sx in (1, -1):
        msp.add_lwpolyline(P([(-0.153 * sx, 7.805), (3.893 * sx, 3.759), (7.970 * sx, -0.318)]), dxfattribs={**A, 'color': 7})
        msp.add_line(*P([(5.321 * sx, 0), (8.365 * sx, 0)]), dxfattribs={**A, 'color': 7})
    e = T(str(num), (cx, uy + 2.28 * k), h=3.1 * k, layer='A-ANNO-TITL', align='MIDDLE_CENTER'); e.dxf.color = 5
    e = T(sheet_no, (cx, uy - 2.28 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_CENTER'); e.dxf.color = 2

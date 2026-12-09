"""กริด + มิติล่าง + หัวกริด (role grid / grid_tag / dims · ก้อน 4a) — ต้นฉบับ ท12 A.3.01–04 (มม. บนกระดาษ)
- เส้นกริด CENTER2 สี 8 จาก GL − 34.12 มม. ถึงยอดหลังคา + 11.6 มม. · เฉพาะกริดที่ขนานแนวมอง (ด้านหน้า/หลัง = กริดตัวเลข · ข้าง = ตัวอักษร)
- แถวมิติ 1 (GL − 46 มม.): ชายคา | ช่วงกริด | ชายคา · จุดที่กริด = วงกลม (UD-DIM-DOT) · ปลายชายคา = ขีด (เส้นช่วยจากผิวดิน)
- แถวมิติ 2 (GL − 50 มม.): กริดแรก–สุดท้าย (เส้นช่วยเริ่ม GL − 42.1 มม.)
- หัวกริด UD-GRID-TAG ห้อยลง (ปลายขีดที่ GL − 52.68 มม. · วงกลมใต้ขีด) ชื่อ ATTRIB สี 5 ตั้งตรง
"""
from common.core import add_attr

ROLES = ('grid', 'grid_tag', 'dims')
BOT_MM, TOP_MM = 34.12, 11.6
ROW1_MM, ROW2_MM, ROW2_EXT_MM, TAG_MM = 46.0, 50.0, 42.1, 52.68


def dim(c, p1, p2, base, vert=False, dot1=False, dot2=False):
    msp = c.msp; dflt = msp.doc.dimstyles.get(c.dimname).dxf.dimblk
    dot = 'UD-DIM-DOT' if 'UD-DIM-DOT' in msp.doc.blocks else dflt
    ov = {'dimsah': 1, 'dimblk1': dot if dot1 else dflt, 'dimblk2': dot if dot2 else dflt}
    if vert: d_ = msp.add_linear_dim(base=(base, p1[1]), p1=p1, p2=p2, angle=90, dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
    else: d_ = msp.add_linear_dim(base=(p1[0], base), p1=p1, p2=p2, dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
    d_.render(); return d_


def grids(c):
    """กริดที่เห็นในรูปด้านนี้ → [(u, ชื่อ)] เรียงซ้าย→ขวา"""
    V = c.V; out = []
    for g in c.m.get('grids', []):
        if g['axis'] == 'X' and abs(V.ly) > 0.5: out.append((V.u(g['coord'], 0), g['name']))
        if g['axis'] == 'Y' and abs(V.lx) > 0.5: out.append((V.u(0, g['coord']), g['name']))
    return sorted(out)


def draw(c):
    k, msp = c.k, c.msp
    gs = grids(c); c.grid_u = gs
    vtop = c.bbox[3] + TOP_MM * k
    for u, name in gs:
        msp.add_lwpolyline([(u, -BOT_MM * k), (u, vtop)], dxfattribs={'layer': 'A-GRID'})
        tag(c, name, (u, -TAG_MM * k))
    if not gs: return
    ru0, ru1 = c.roof_u if getattr(c, 'roof_u', None) else (c.bbox[0], c.bbox[2])
    y1 = -ROW1_MM * k; gb = -BOT_MM * k
    if ru0 < gs[0][0] - 0.05: dim(c, (ru0, 0.0), (gs[0][0], gb), y1, dot2=True)
    for (a, _), (b, _) in zip(gs, gs[1:]): dim(c, (a, gb), (b, gb), y1, dot1=True, dot2=True)
    if ru1 > gs[-1][0] + 0.05: dim(c, (gs[-1][0], gb), (ru1, 0.0), y1, dot1=True)
    if len(gs) > 1: dim(c, (gs[0][0], -ROW2_EXT_MM * k), (gs[-1][0], -ROW2_EXT_MM * k), -ROW2_MM * k, dot1=True, dot2=True)


def tag(c, name, at):
    msp, k = c.msp, c.k; sb = 10 * k
    ins = msp.add_blockref('UD-GRID-TAG', at, dxfattribs={'layer': 'A-GRID-IDEN', 'xscale': sb, 'yscale': sb, 'rotation': 180})
    add_attr(msp, ins, 'N', name, (at[0], at[1] - 0.682 * sb), 0.31 * sb, color=5)

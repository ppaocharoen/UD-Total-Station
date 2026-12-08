"""ก้อน 3: ผนังตัด/แรเงา · ผนังเตี้ย · เสา/เสาเอ็น · บล็อกช่องลม/บล็อกแก้ว · wipeout (role wall / wall_hatch / wall_mask / column / column_tie)

ลอกวิธีเขียนจากต้นฉบับ ท12 (A.2.01 · ตรวจเทียบ 6 ธ.ค. 2569)
- ผนังตัด: เส้นขอบผิว สี 2 (0.20) · เส้นฉาบ สี 8 (0.15 เทา) ห่างผิวเข้าไป 0.02 · แรเงา ANSI31 สี 8 ระยะ 1 มม. บนกระดาษ เฉพาะเนื้ออิฐระหว่างเส้นฉาบ
- ผนังบล็อกช่องลม (kind block) / ช่องบล็อกช่องลม: ไม่มีเส้นขอบ/แรเงา — ก้อนละ 0.20 ม. กรอบคู่ (ในเยื้อง 0.025) สี 15 (0.18 เทา) + กากบาทในกรอบใน สี 8
- ช่องบล็อกแก้ว: ผนังต่อเนื่อง ก้อนละ 0.20 ม. ผิวแก้วคู่ สี 15 + รอยต่อ/แนวกลาง สี 8 (A-GLAZ)
- เสาเอ็น: wipeout ใต้ (A-WALL-MASK สี 250) แล้วเส้นขอบ สี 7 · เสาโครงสร้าง สี 5 (0.50) ไม่แรเงา
- บัวปูนปั้นขาซุ้มโค้ง (finishes place shape arch_moulding): สี่เหลี่ยม w×d ด้านที่ระบุ ห่างขอบช่อง gap สี 3
- ผนัง kind other (แผงเหล็กกล่อง ฯลฯ) ไม่เขียนเป็นผนัง — ไปอยู่โมดูลพื้น/ตะแกรง
"""
from common.core import *

ROLES = ('wall', 'wall_hatch', 'wall_mask', 'column', 'column_tie')
PLASTER = 0.02          # เส้นฉาบห่างผิว (ต้นฉบับ ท12)
CELL = 0.20             # ก้อนบล็อก
C_PLASTER, C_BLOCK, C_MOULD = 8, 15, 3


def geometry(c):
    """รูปทรงผนัง/เสา → c.cut c.low c.holes c.ops c.cols c.colu c.wall (สิ่งกีดขวาง) c.wall_draw c.hatchable c.blocks c.lowu"""
    P, m = c.P, c.m
    c.cut, c.low, c.holes, c.ops = P.walls()
    c.cols = P.columns(); c.colu = unary_union([b for _, b in c.cols]) if c.cols else None
    c.colu_main = unary_union([b for x, b in c.cols if x['type'] in ('column', 'steel_column')]) if c.cols else None
    def body(sel, cols=c.colu):
        g = unary_union([p for w, p in c.cut if sel(w)])
        if c.holes is not None: g = g.difference(c.holes)
        if cols is not None: g = g.difference(cols)
        return g
    c.wall = body(lambda w: True)
    c.wall_draw = body(lambda w: w['kind'] not in ('block', 'other'), c.colu_main)   # เส้นผิวผ่านใต้เสาเอ็น (บังด้วย wipeout — ต้นฉบับ)
    # แรเงา/เส้นฉาบต่อเนื่องผ่านเสาเอ็น แล้วบังด้วย wipeout ใต้เสาเอ็น (วิธีต้นฉบับ — ข้อ 6: เดิมหักเสาเอ็นออกจนเนื้ออิฐเป็นตัว U)
    c.hatchable = body(lambda w: w['kind'] in ('brick_mon', 'brick'), c.colu_main)
    c.thick = [LineString(w['path']) for w, _ in c.cut if w['kind'] in ('brick_mon', 'brick') and w['t'] >= 0.19]
    c.blocks = body(lambda w: w['kind'] == 'block')
    lowu = unary_union([p for _, p in c.low])
    if not lowu.is_empty: lowu = lowu.difference(c.wall).difference(counter_area(m))   # ผนังเตี้ยใต้แผ่นเคาน์เตอร์ถูกบัง (Earth 6 ธ.ค. 2569)
    c.lowu = lowu
    # ผนังเตี้ยที่วาดเส้น (A-ELEV): ไม่รวม (ก) ฐานใต้ผนัง/แผงที่ตัด (ยอดฐาน = ตีนผนังบน แนวเดียวกัน — ต้นฉบับไม่เขียน เช่น ฐานใต้แผงเหล็กกล่อง/ช่องลม)
    # (ข) คันขอบ kind other (floors วาดสี 1 เอง) (ค) เศษบางที่เหลือจากการหักเคาน์เตอร์ (เส้นซ้อนหน้าเคาน์เตอร์ — ข้อ floor_edge 8 ธ.ค. 2569)
    def _base(w):
        lw = LineString(w['path'])
        return any(abs(cw['bottom'] - w['top']) < 0.011 and LineString(cw['path']).distance(lw) < 0.06
                   and LineString(cw['path']).buffer(0.06).intersection(lw).length > 0.3 for cw, _ in c.cut)
    ld = unary_union([p for w, p in c.low if w.get('kind') != 'other' and not _base(w)])
    if not ld.is_empty: ld = ld.difference(c.wall).difference(counter_area(m))
    c.lowu_draw = unary_union([q for q in polys(ld) if q.area > 1e-3 and q.buffer(-0.01).area > 0]) if not ld.is_empty else ld


def _core(g, thick=()):
    """เนื้ออิฐระหว่างเส้นฉาบ: ผิวหดเข้า 0.02 · ผนังหนา ≥ 0.20 แยก 2 แผ่นที่แนวกลาง เว้น 0.04 (ต้นฉบับ W-1A/W-4A)"""
    core = g.buffer(-PLASTER, join_style=2)
    if thick: core = core.difference(unary_union([ln.buffer(PLASTER, cap_style=2) for ln in thick]))
    return core


def _unit_axes(d):
    """ช่องบล็อก → (จุดเริ่ม, ทิศตามผนัง u, ทิศตั้งฉาก n, ยาว, ความหนา)"""
    return d['c0'], d['u'], d['n'], (d['c1'] - d['c0']).magnitude, d['w']['t']


def _vent_units(c, a, u, n, L, t, layer='A-WALL'):
    k = 0; ht = t / 2
    while (k + 1) * CELL <= L + 1e-6:
        s = a + u * (k * CELL)
        for i0, i1 in ((0, CELL), (0.025, CELL - 0.025)):
            c.L([s + u * i0 + n * ht, s + u * i1 + n * ht, s + u * i1 - n * ht, s + u * i0 - n * ht], layer, close=True, color=C_BLOCK)
        i0, i1 = 0.025, CELL - 0.025                     # กากบาทในช่องลม สี 8 (ต้นฉบับ ข้อ 5)
        c.L([s + u * i0 + n * ht, s + u * i1 - n * ht, s + u * i0 - n * ht, s + u * i1 + n * ht], 'A-FLOR', color=C_PLASTER,
            linetype='HIDDEN2', ltscale=6 * c.k)   # ต้นฉบับอยู่ชั้น Floor_line เส้น HIDDEN2 ltscale 0.3 ที่ 1:50
        k += 1
    return k


def _glass_units(c, a, u, n, L):
    k = 0
    while (k + 1) * CELL <= L + 1e-6:
        s = a + u * (k * CELL)
        P_ = lambda along, off: s + u * along + n * off
        for off in (0.04, 0.032, -0.032, -0.04):          # ผิวแก้ว 2 ชั้นต่อด้าน
            c.msp.add_line(P_(0.005, off), P_(CELL - 0.005, off), dxfattribs={'layer': 'A-GLAZ', 'color': C_BLOCK})
        for off in (-0.002, 0.001):                       # แนวกลางก้อน
            c.msp.add_line(P_(0.011, off), P_(CELL - 0.011, off), dxfattribs={'layer': 'A-GLAZ', 'color': C_PLASTER})
        for j0 in (0.005, CELL - 0.011):                  # รอยต่อปูนทึบ
            h = c.msp.add_hatch(color=C_PLASTER, dxfattribs={'layer': 'A-GLAZ'})
            h.paths.add_polyline_path([P_(j0, -0.032), P_(j0 + 0.006, -0.032), P_(j0 + 0.006, 0.032), P_(j0, 0.032)], is_closed=True)
        k += 1
    return k


def draw(c):
    msp, k = c.msp, c.k
    # 1) ผิวผนังตัด สี 2 (ตามเลเยอร์)
    for pg in polys(c.wall_draw):
        msp.add_lwpolyline(list(pg.exterior.coords), close=True, dxfattribs={'layer': 'A-WALL'})
        for ring in pg.interiors: msp.add_lwpolyline(list(ring.coords), close=True, dxfattribs={'layer': 'A-WALL'})
    # 2) แรเงาเนื้ออิฐ + เส้นฉาบ สี 8 (hatch ต้องตั้งสี BYLAYER — ezdxf ใส่สี 7 ให้เอง = ดำหนัก · ข้อ 3)
    core = _core(c.hatchable, c.thick)
    for pg in polys(core):
        h = msp.add_hatch(color=256, dxfattribs={'layer': 'A-WALL-HATC'}); h.set_pattern_fill('ANSI31', scale=1.0 * k / 3.175, angle=90, color=256)   # เส้นเอียง \ ตามต้นฉบับ
        h.paths.add_polyline_path(list(pg.exterior.coords), is_closed=True)
        for ring in pg.interiors: h.paths.add_polyline_path(list(ring.coords), is_closed=True)
        for ring in [pg.exterior] + list(pg.interiors):
            msp.add_lwpolyline(list(ring.coords), close=True, dxfattribs={'layer': 'A-WALL', 'color': C_PLASTER})
    # 3) ผนังบล็อกช่องลม (ทั้งแผง) + ช่องบล็อกช่องลม/บล็อกแก้วในผนัง — ผนังต่อเนื่องมีลายก้อน (ข้อ 4–5)
    nb = 0
    for pg in polys(c.blocks):
        mrr = pg.minimum_rotated_rectangle; pts = list(mrr.exterior.coords)[:4]
        p0, p1, p2 = Vec2(pts[0]), Vec2(pts[1]), Vec2(pts[2]); e0, e1 = p1 - p0, p2 - p1
        if e0.magnitude >= e1.magnitude: ul, tl, a = e0, e1, p0 + e1 / 2      # แนวยาว = ทิศผนัง · เริ่มที่กลางความหนา
        else: ul, tl, a = e1, -e0, p1 - e0 / 2
        u = ul.normalize(); n = tl.normalize()
        if (u.x < -1e-9) or (abs(u.x) < 1e-9 and u.y < 0): a, u = a + ul, -u   # เริ่มจากปลายที่ x/y น้อย
        nb += _vent_units(c, a, u, n, ul.magnitude, tl.magnitude)
    for d in c.ops:
        st = (d['t'].get('look') or {}).get('style')
        if not d['cutting'] or st not in ('vent_block', 'glass_block'): continue
        a, u, n, L, t = _unit_axes(d)
        nb += _vent_units(c, a, u, n, L, t) if st == 'vent_block' else _glass_units(c, a, u, n, L)
    c.info['block_units'] = nb
    # 4) บัวปูนปั้นขาซุ้มโค้ง
    _mouldings(c)
    # 5) ผนังต่ำกว่าระนาบตัด
    for pg in polys(c.lowu_draw): msp.add_lwpolyline(list(pg.exterior.coords), close=True, dxfattribs={'layer': 'A-ELEV'})


def _mouldings(c):
    ops = {d['o'].get('id'): d for d in c.ops}
    for f in c.m.get('finishes', []):
        for pl in f.get('place') or []:
            if pl.get('shape') != 'arch_moulding' or pl.get('opening') not in ops: continue
            d = ops[pl['opening']]; t = d['w']['t']; w_, dd, gap = pl.get('w', 0.1), pl.get('d', 0.05), pl.get('gap', 0.1)
            nrm = d['n'] if pl.get('side', 'L') == 'L' else -d['n']; face = nrm * (t / 2)
            for end, sg in ((d['c0'], -1), (d['c1'], 1)):
                p0 = end + d['u'] * (sg * gap) + face; p1 = end + d['u'] * (sg * (gap + w_)) + face
                c.L([p0, p1, p1 + nrm * dd, p0 + nrm * dd], 'A-WALL', close=True, color=C_MOULD)


def draw_columns(c):
    """เสาเอ็น: wipeout ใต้ (บังเส้นฉาบ/แรเงา · ข้อ 8) แล้วเส้นขอบ · เสาโครงสร้างหนาสุด ไม่แรเงา (Earth 4 ธ.ค. 2569)"""
    for x, b in c.cols:
        tie = x['type'] not in ('column', 'steel_column')
        if tie: wipeout(c.msp, list(b.exterior.coords)[:-1], 'A-WALL-MASK')
        c.msp.add_lwpolyline(list(b.exterior.coords), close=True, dxfattribs={'layer': 'A-COLS-TIE' if tie else 'A-COLS'})

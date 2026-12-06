"""ก้อน 3: ผนังตัด/แรเงา · ผนังเตี้ย · เสา/เสาเอ็น (role wall / wall_hatch / wall_mask / column / column_tie)"""
from .core import *

ROLES = ('wall', 'wall_hatch', 'wall_mask', 'column', 'column_tie')


def geometry(c):
    """รูปทรงผนัง/เสา → c.cut c.low c.holes c.ops c.cols c.colu c.wall c.hatchable c.lowu (ใช้ร่วมกับโมดูลอื่น)"""
    P, m = c.P, c.m
    c.cut, c.low, c.holes, c.ops = P.walls()
    c.cols = P.columns(); c.colu = unary_union([b for _, b in c.cols]) if c.cols else None
    wall = unary_union([p for _, p in c.cut])
    if c.holes is not None: wall = wall.difference(c.holes)
    if c.colu is not None: wall = wall.difference(c.colu)
    hatchable = unary_union([p for w, p in c.cut if w['kind'] in ('brick_mon', 'block', 'brick')])
    if c.holes is not None: hatchable = hatchable.difference(c.holes)
    if c.colu is not None: hatchable = hatchable.difference(c.colu)
    c.wall, c.hatchable = wall, hatchable
    lowu = unary_union([p for _, p in c.low])
    if not lowu.is_empty: lowu = lowu.difference(wall).difference(counter_area(m))   # ผนังเตี้ยใต้แผ่นเคาน์เตอร์ถูกบัง (Earth 6 ธ.ค. 2569)
    c.lowu = lowu


def draw(c):
    msp, k = c.msp, c.k
    for pg in polys(c.wall):
        msp.add_lwpolyline(list(pg.exterior.coords), close=True, dxfattribs={'layer': 'A-WALL'})
        for ring in pg.interiors: msp.add_lwpolyline(list(ring.coords), close=True, dxfattribs={'layer': 'A-WALL'})
    for pg in polys(c.hatchable):
        h = msp.add_hatch(dxfattribs={'layer': 'A-WALL-HATC'}); h.set_pattern_fill('ANSI31', scale=0.75 * k / 3.175)   # แรเงาถี่ 0.75 มม. บนกระดาษ (ตามแบบ ท12)
        h.paths.add_polyline_path(list(pg.exterior.coords), is_closed=True)
        for ring in pg.interiors: h.paths.add_polyline_path(list(ring.coords), is_closed=True)
    for pg in polys(c.lowu): msp.add_lwpolyline(list(pg.exterior.coords), close=True, dxfattribs={'layer': 'A-ELEV'})


def draw_columns(c):
    for x, b in c.cols:   # เสาโครงสร้าง (ตัด) หนาสุด ไม่แรเงา · เสาเอ็นบางกว่า (Earth 4 ธ.ค. 2569)
        c.msp.add_lwpolyline(list(b.exterior.coords), close=True, dxfattribs={'layer': 'A-COLS' if x['type'] in ('column', 'steel_column') else 'A-COLS-TIE'})

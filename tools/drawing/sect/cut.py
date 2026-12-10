"""หน้าตัด + ของใต้ดิน (ก้อน 5a) — ต้นฉบับ ท12 A.4.01–06
- หน้าตัด (Face.cut): ขอบ A-SECT-CUT สี 1 · แรเงา: ผนังก่อ PLAST 0.2 สี 8 (WALL-HACTH) · คสล. (เสา ตอม่อ คาน ฐาน พื้น) AR-CONC 0.01 สี 252 (WA-Column_Hatch)
  ทราย AR-SAND สี 8 · คอนกรีตหยาบ AR-CONC สี 8
- เส้นที่มองเห็นใต้ ±0.00 ที่ไม่ใช่หน้าตัด (ฐานราก คาน หลังระนาบ) = เส้นประ A-SECT-BGND (อยู่ในดิน)"""
from shapely.geometry import box as sbox
from shapely.ops import unary_union
from elev import hidden

HATCH = {'wall': ('PLAST', 0.2 / 50, 8), 'curb': ('PLAST', 0.2 / 50, 8),
         'column': ('AR-CONC', 0.01 / 50, 252), 'pedestal': ('AR-CONC', 0.01 / 50, 252), 'sbeam': ('AR-CONC', 0.01 / 50, 252),
         'footing': ('AR-CONC', 0.01 / 50, 252), 'floor': ('AR-CONC', 0.01 / 50, 252), 'floor_c': ('AR-CONC', 0.01 / 50, 252),
         'counter': ('AR-CONC', 0.01 / 50, 252), 'lean': ('AR-CONC', 0.02 / 50, 8), 'sand': ('AR-SAND', 0.02 / 50, 8)}
BIG = 1e3


def split_ground(c):
    """c.vis: เส้นใต้ ±0.00 → เส้นประในดิน (ยกเว้นเส้นหน้าตัด — เขียนแยกใน draw)"""
    below = sbox(-BIG, -BIG, BIG, -1e-4); out = []
    for layer, color, cls, g in c.vis:
        lo = g.intersection(below); hi = g.difference(below)
        if not hi.is_empty: out.append((layer, color, cls, hi))
        if not lo.is_empty: out.append(('A-SECT-BGND', None, cls, lo))
    c.vis = out


def draw(c):
    cuts = [f for f in c.faces if f.cut]
    by = {}
    for f in cuts: by.setdefault(f.cls, []).append(f.poly)
    n = 0
    for cls, ps in by.items():
        g = unary_union(ps)
        for pg in getattr(g, 'geoms', [g]):
            if pg.geom_type != 'Polygon' or pg.area < 1e-6: continue
            for ring in [pg.exterior] + list(pg.interiors):
                c.msp.add_lwpolyline(list(ring.coords), close=True, dxfattribs={'layer': 'A-SECT-CUT'}); n += 1
            h = HATCH.get(cls)
            if h:
                ht = c.msp.add_hatch(color=h[2], dxfattribs={'layer': 'A-SECT-HATC'})
                ht.set_pattern_fill(h[0], scale=h[1] * c.scale)
                ht.paths.add_polyline_path(list(pg.exterior.coords), is_closed=True)
                for r in pg.interiors: ht.paths.add_polyline_path(list(r.coords), is_closed=True)
    c.info['cut_polys'] = n

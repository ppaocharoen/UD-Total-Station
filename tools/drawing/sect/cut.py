"""หน้าตัด + ของใต้ดิน (ก้อน 5a) — ต้นฉบับ ท12 A.4.01–06
- หน้าตัด (Face.cut): ขอบ A-SECT-CUT สี 1 · แรเงา: ผนังก่อ PLAST 0.2 สี 8 (WALL-HACTH) · คสล. (เสา ตอม่อ คาน ฐาน พื้น) AR-CONC 0.01 สี 252 (WA-Column_Hatch)
  ทราย AR-SAND สี 8 · คอนกรีตหยาบ AR-CONC สี 8
- เส้นที่มองเห็นใต้ ±0.00 ที่ไม่ใช่หน้าตัด (ฐานราก คาน หลังระนาบ) = เส้นประ A-SECT-BGND (อยู่ในดิน)"""
from shapely.geometry import box as sbox
from shapely.ops import unary_union
from ezdxf.tools import pattern as _pat
from elev import hidden

# (ลาย, สเกล, สี) — สเกลตามต้นฉบับ (บล็อก SEC เขียนหน่วยเมตรเท่าจริง เหมือนแบบเรา → ใช้ค่าเดิม) · นิยามลาย IMPERIAL ของ ezdxf
HATCH = {'wall': ('PLAST', 0.2, 8), 'curb': ('PLAST', 0.2, 8),
         'column': ('AR-CONC', 0.01, 252), 'pedestal': ('AR-CONC', 0.01, 252), 'sbeam': ('AR-CONC', 0.01, 252),
         'footing': ('AR-CONC', 0.01, 252), 'floor': ('AR-CONC', 0.01, 252), 'floor_c': ('AR-CONC', 0.01, 252),
         'counter': ('AR-CONC', 0.01, 252), 'slab': ('AR-CONC', 0.01, 252), 'lean': ('AR-CONC', 0.02, 8), 'sand': ('AR-SAND', 0.02, 8)}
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
                ht.set_pattern_fill(h[0], color=h[2], scale=h[1], definition=_pat.IMPERIAL_PATTERN[h[0]])
                ht.paths.add_polyline_path(list(pg.exterior.coords), is_closed=True)
                for r in pg.interiors: ht.paths.add_polyline_path(list(r.coords), is_closed=True)
    c.info['cut_polys'] = n


# ดินใต้ ±0.00 (ต้นฉบับ ท12 บล็อก SEC A ชั้น L-SURFACE DRAIN สี 8: เส้น 45°/135° ประ 2.5/−1.25 · ลึก 1.25 ม. ใต้ระดับดิน)
SOIL_D = 1.25
SOIL_DEF = [[45.0, (0.0, 0.0), (0.3314563036811942, 0.5524271728019903), [2.5, -1.25]],
            [135.0, (0.0, 0.0), (0.3314563036811942, -0.5524271728019903), [2.5, -1.25]]]


def ground(c):
    """เส้นดิน A-ELEV-GRND (หักส่วนที่ทับหน้าตัด — ใต้อาคารเป็นทราย/พื้น ไม่ใช่ดินเปิด) + แรเงาดินถึง −1.25 หักหน้าตัด"""
    from elev.outline import GROUND_EXT_MM
    from shapely.geometry import LineString
    u0, _, u1, _ = c.bbox; ex = GROUND_EXT_MM * c.k
    cuts = unary_union([f.poly for f in c.faces if f.cut]).buffer(1e-4)
    gl = LineString([(u0 - ex, 0.0), (u1 + ex, 0.0)]).difference(cuts)
    for seg in getattr(gl, 'geoms', [gl]):
        if seg.length > 1e-4: c.msp.add_lwpolyline(list(seg.coords), dxfattribs={'layer': 'A-ELEV-GRND'})
    soil = sbox(u0 - ex, -SOIL_D, u1 + ex, 0.0).difference(cuts)
    for pg in getattr(soil, 'geoms', [soil]):
        if pg.geom_type != 'Polygon' or pg.area < 1e-4: continue
        ht = c.msp.add_hatch(color=8, dxfattribs={'layer': 'A-SECT-HATC'})
        ht.set_pattern_fill('_USER', color=8, scale=1.0, definition=SOIL_DEF)
        ht.paths.add_polyline_path(list(pg.exterior.coords), is_closed=True)
        for r in pg.interiors: ht.paths.add_polyline_path(list(r.coords), is_closed=True)

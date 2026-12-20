"""หน้าตัด + ของใต้ดิน (ก้อน 5a) — ต้นฉบับ ท12 A.4.01–06
- หน้าตัด (Face.cut): ขอบ A-SECT-CUT สี 1 · แรเงา: ผนังก่อ PLAST 0.2 สี 8 (WALL-HACTH) · คสล. (เสา ตอม่อ คาน ฐาน พื้น) AR-CONC 0.01 สี 252 (WA-Column_Hatch)
  ทราย AR-SAND สี 8 · คอนกรีตหยาบ AR-CONC สี 8
- เส้นที่มองเห็นใต้ ±0.00 ที่ไม่ใช่หน้าตัด (ฐานราก คาน หลังระนาบ) = เส้นประ A-SECT-BGND (อยู่ในดิน)
- 5b-2: กล่องทางลาด (sect/struct.box_groups) รวมขอบหน้าตัดเป็นเส้นเดียว แรเงา คสล. · ทรายในกล่อง AR-SAND (ไม่มีขอบเอง — ขอบในของกล่อง)
  ชั้นใต้แผ่น (คอนกรีตหยาบ ทราย): หักส่วนที่ทับหน้าตัด คสล. (คาน ตอม่อ) · ขอบบางสี 8 บน A-SECT-HATC (ต้นฉบับ SEC A ชั้น hatch)
  ฝ้า: แถบทึบสี 250 ไม่มีขอบ (ต้นฉบับ SEC A CROSS 0.001 สี 250) · ราวจับ: ขอบอย่างเดียว"""
import math
from shapely.geometry import box as sbox
from shapely.ops import unary_union
from ezdxf.tools import pattern as _pat
from elev import hidden

# (ลาย, สเกล, สี) — สเกลตามต้นฉบับ (บล็อก SEC เขียนหน่วยเมตรเท่าจริง เหมือนแบบเรา → ใช้ค่าเดิม) · นิยามลาย IMPERIAL ของ ezdxf
HATCH = {'wall': ('PLAST', 0.2, 8), 'curb': ('PLAST', 0.2, 8),
         'column': ('AR-CONC', 0.01, 252), 'pedestal': ('AR-CONC', 0.01, 252), 'sbeam': ('AR-CONC', 0.01, 252),
         'footing': ('AR-CONC', 0.01, 252), 'lintel': ('AR-CONC', 0.01, 252), 'floor': ('AR-CONC', 0.01, 252), 'floor_c': ('AR-CONC', 0.01, 252),
         'counter': ('AR-CONC', 0.01, 252), 'counter_tile': ('AR-SAND', 0.004, 252), 'slab': ('AR-CONC', 0.01, 252), 'lean': ('AR-CONC', 0.02, 8), 'sand': ('AR-SAND', 0.02, 8), 'sand_box': ('AR-SAND', 0.02, 8),
         'box': ('AR-CONC', 0.01, 252), 'ceiling': ('SOLID', 0, 250)}
LAYERS_UNDER = ('lean', 'sand', 'sand_box')      # ชั้นทราย/คอนกรีตหยาบ — หักหน้าตัด คสล. ออก
NO_EDGE = ('sand_box', 'ceiling')
# น้ำหนักเส้นขอบหน้าตัด (วัดจาก PDF ต้นฉบับ ท12 A.4.03: คาน/พื้น/เสา คสล. ≈ 0.30 มม. · คานเอ็น ≈ 0.21 · ผนังก่อ ≈ 0.17 — Earth 11 ธ.ค. 2569)
# สี → ปากกา UDM_A2R.ctb: 7 = 0.25 · 2 = 0.20 · 11 = 0.18
EDGE_COLOR = {'counter_tile': 7, 'wall': 11, 'curb': 11, 'cut_infill': 11, 'lintel': 2, 'roof': 7}   # แผ่นหลังคาที่ถูกตัด = สี 7 (ต้นฉบับ ท12 ชั้น R-rooftile สี 7 ทุกแผ่น · 5d แก้6)
RC_EDGE = 7


LAV_CT_HOLE = (0.37, 0.12, 0.53)   # ช่องอ่างวางบนเคาน์เตอร์ (กว้าง · ระยะจากผิวผนังหลัง เริ่ม–จบ) = ช่องในบล็อกแปลน UD-FX-LAV-CT + ร่น 0.05 (ต้นฉบับ ท12 A.6.04: 0.12 / 0.41 / 0.07)
LAV_CT_LIP = 0.07      # ขอบหน้าช่องอ่างถึงขอบเคาน์เตอร์ (ต้นฉบับ A.6.04 เคาน์เตอร์ลึก 0.60: 0.12 + 0.41 + 0.07)
LAV_CT_FRONT = 0.03    # หน้าอ่าง (มองข้าง) ร่นจากขอบเคาน์เตอร์อย่างน้อย (ต้นฉบับ A.6.04 เคาน์เตอร์ใน ลึก 0.50: หน้าอ่าง 0.469)
K1_ON_LAV = 0.055      # ก๊อกบนอ่างวางบนเคาน์เตอร์ (มองข้าง): หลังก๊อกห่างหลังอ่าง (ต้นฉบับ A.6.04 ทั้งสองฝั่ง 2.19 มม. ที่ 1:25)


def counter_depth(m, f):
    """ความลึกเคาน์เตอร์จากจุดวางอ่าง (ผิวผนังหลัง) ตามทิศหน้าอ่าง — None ถ้าไม่อยู่บนเคาน์เตอร์ใดในโมเดล"""
    from shapely.geometry import Point, Polygon
    x, y, _ = f['xyz']; r = math.radians(f['rot']); nx, ny = math.cos(r), math.sin(r)
    for ct in m.get('finishes', []):
        if ct.get('kind') != 'counter': continue
        g = unary_union([sbox(*q) for q in ct.get('rects', [])] + ([Polygon(ct['polygon'])] if ct.get('polygon') else []))
        if g.is_empty or not g.buffer(0.05).contains(Point(x, y)): continue
        pts = list(g.exterior.coords) if g.geom_type == 'Polygon' else [q for pg in g.geoms for q in pg.exterior.coords]
        return max((px - x) * nx + (py - y) * ny for px, py in pts)
    return None


def lav_hole_ab(m, f):
    """ช่องอ่าง (เริ่ม, จบ) จากผิวผนังหลัง — จบไม่เกินลึกเคาน์เตอร์ − LAV_CT_LIP (เคาน์เตอร์ตื้นกว่า 0.60 · Earth 20 ธ.ค. 2569 "ตำแหน่งอ่าง")"""
    _, a, b = LAV_CT_HOLE
    D = counter_depth(m, f)
    if D is not None: b = max(a + 0.10, min(b, D - LAV_CT_LIP))
    return a, b


def lav_side_back(m, f, W):
    """หลังอ่าง (มองข้าง กว้าง W) จากผิวผนังหลัง: กลางอ่างตรงกลางช่อง แต่หน้าอ่างไม่เกินขอบเคาน์เตอร์ − LAV_CT_FRONT"""
    a, b = lav_hole_ab(m, f); back = (a + b) / 2 - W / 2
    D = counter_depth(m, f)
    if D is not None: back = max(0.0, min(back, D - LAV_CT_FRONT - W))
    return back


def lav_holes(c):
    """ช่องอ่างในแผ่นเคาน์เตอร์ ตามอ่างชนิดวางบนเคาน์เตอร์ในโมเดล — เฉพาะอ่างที่ระนาบตัดผ่าน → แถบ u (สูงไม่จำกัด) หรือ None"""
    from elev import solids
    if solids.CLIP is None: return None
    from shapely.geometry import Polygon, LineString
    lx, ly, d0 = solids.CLIP; V = c.V
    pl = (c.m.get('mep') or {}).get('plumbing') or {}; T = pl.get('fixture_types') or {}
    w = LAV_CT_HOLE[0]; out = []
    for f in pl.get('fixtures', []):
        t = T.get(f.get('type')) or {}
        if t.get('kind') != 'lavatory' or t.get('mount') != 'counter' or 'rot' not in f: continue
        a, b = lav_hole_ab(c.m, f)
        x, y, _ = f['xyz']; r = math.radians(f['rot']); nx, ny = math.cos(r), math.sin(r); tx, ty = -ny, nx
        P = lambda s_, d_: (x + tx * s_ + nx * d_, y + ty * s_ + ny * d_)
        hole = Polygon([P(-w / 2, a), P(w / 2, a), P(w / 2, b), P(-w / 2, b)])
        # เส้นระนาบตัด: x·lx + y·ly = d0
        if abs(lx) > abs(ly): L = LineString([((d0 - ly * yy) / lx, yy) for yy in (-1e3, 1e3)])
        else: L = LineString([(xx, (d0 - lx * xx) / ly) for xx in (-1e3, 1e3)])
        g = hole.intersection(L)
        if g.is_empty or g.length < 1e-6: continue
        us = sorted(V.u(*q) for q in g.coords)
        out.append(sbox(us[0], -BIG, us[-1], BIG))
    return unary_union(out) if out else None


def edge_color(cls):
    if cls.startswith('box'): return RC_EDGE
    if cls in EDGE_COLOR: return EDGE_COLOR[cls]
    if cls in HATCH and HATCH[cls][0] == 'AR-CONC': return RC_EDGE
    return None
BIG = 1e3


def split_ground(c):
    """c.vis: เส้นใต้ ±0.00 → เส้นประในดิน (ยกเว้นเส้นหน้าตัด — เขียนแยกใน draw)"""
    below = sbox(-BIG, -BIG, BIG, -1e-4); out = []
    for layer, color, cls, g in c.vis:
        lo = g.intersection(below); hi = g.difference(below)
        if not hi.is_empty: out.append((layer, color, cls, hi))
        if not lo.is_empty: out.append(('A-SECT-BGND', None, cls, lo))
    c.vis = out


def _hatch(c, pg, h):
    ht = c.msp.add_hatch(color=h[2], dxfattribs={'layer': 'A-SECT-HATC'})
    if h[0] == 'SOLID': ht.set_solid_fill(color=h[2])
    else: ht.set_pattern_fill(h[0], color=h[2], scale=h[1], definition=_pat.IMPERIAL_PATTERN[h[0]])
    ht.paths.add_polyline_path(list(pg.exterior.coords), is_closed=True)
    for r in pg.interiors: ht.paths.add_polyline_path(list(r.coords), is_closed=True)


def draw(c):
    from sect.struct import box_groups
    grp = box_groups(c.m)
    cuts = [f for f in c.faces if f.cut]
    from sect import steelsec                         # เหล็กรูปพรรณที่ถูกตัด: วาดรูปหน้าตัดจริง (C / 2C ปากชนปาก / กล่อง + กากบาท) — Earth 11 ธ.ค. 2569
    S = {x['id']: x for x in c.m.get('sections', [])}; M = {x['id']: x for x in c.m.get('members', [])}
    prof = [f for f in cuts if f.cls in ('steel', 'roofframe') and steelsec.kind(S.get((M.get(f.src) or {}).get('section'))) and f.poly.area > 1e-6]
    for f in prof:
        mem = M[f.src]; uc = (f.poly.bounds[0] + f.poly.bounds[2]) / 2
        steelsec.draw(c, f, S[mem['section']], steelsec.open_u(c, mem, uc))
    cuts = [f for f in cuts if f not in prof]
    from sect import eavetrim                         # ครอบ/เชิงชายที่ถูกตัด: รูปทรงตามต้นฉบับ (Earth 11 ธ.ค. 2569)
    done = eavetrim.draw(c, cuts); cuts = [f for f in cuts if f not in done]
    by = {}
    TT = {x['id']: (x.get('z', 0.9), x.get('tile_t', 0.0)) for x in c.m.get('finishes', []) if x.get('kind') == 'counter' and x.get('tile_t')}
    for f in list(cuts):                              # เคาน์เตอร์มีชั้นผิว (tile_t): แยกหน้าตัดแผ่น คสล. / แกรนิตโต้ (ต้นฉบับ ท12 A.6.04 · Earth 14 ธ.ค. 2569)
        if f.cls == 'counter' and f.src in TT:
            zt, tt = TT[f.src]; u0, _, u1, _ = f.poly.bounds
            top = f.poly.intersection(sbox(u0 - 1, zt - tt, u1 + 1, zt + 1))
            if not top.is_empty and top.area > 1e-8: by.setdefault('counter_tile', []).append(top)
            f.poly = f.poly.difference(sbox(u0 - 1, zt - tt, u1 + 1, zt + 1))
    lh = lav_holes(c)
    if lh:                                            # ช่องอ่างวางบนเคาน์เตอร์ที่ระนาบตัดผ่าน (ต้นฉบับ ท12 A.6.04 รูปตัด X · Earth 17 ธ.ค. 2569 "คิดจากอ่างในโมเดลอัตโนมัติ")
        for f in cuts:
            if f.cls == 'counter' and not f.poly.is_empty: f.poly = f.poly.difference(lh)
        if 'counter_tile' in by: by['counter_tile'] = [g for g in (p.difference(lh) for p in by['counter_tile']) if not g.is_empty]
    c.info['lav_holes'] = [tuple(round(v, 3) for v in g.bounds[::2]) for g in getattr(lh, 'geoms', [lh])] if lh else []
    for f in cuts:
        if f.poly.is_empty: continue
        g = grp.get(f.src)
        by.setdefault(f'box{g}' if g is not None and f.cls not in LAYERS_UNDER else f.cls, []).append(f.poly)
    for bk, ks in (('sbeam', ('slab', 'wall', 'curb')), ('lintel', ('wall',)), ('counter', ('wall',))):   # คานคอดิน/ทับหลังเต็มรูป แผ่นพื้น/ผนังชนข้างคาน หรือพาดเหนือหลังคาน (ต้นฉบับ ท12 · Earth 11 ธ.ค. 2569)
        if bk not in by: continue
        B = unary_union(by[bk]).buffer(1e-6)
        for k in ks:
            if k in by: by[k] = [g for g in (p.difference(B) for p in by[k]) if not g.is_empty]
    if 'wall' in by and 'slab' in by and 'sbeam' in by:   # ผนังวางบนคานคอดิน: แผ่นพื้นชนผิวผนัง ไม่สอดเข้าใต้ผนังเหนือหลังคาน (ต้นฉบับ ท12 A.6.04 รูปตัด X · Earth 17 ธ.ค. 2569 "พื้นจมเข้าผนัง")
        B = unary_union(by['sbeam'])
        strips = []
        for p in by['wall']:
            u0, zb_, u1, zt_ = p.bounds
            under = B.intersection(sbox(u0 + 1e-4, zb_ - 0.02, u1 - 1e-4, zb_ + 1e-4))
            if under.is_empty or under.area < 1e-8: continue
            bu0, _, bu1, btop = under.bounds
            if bu0 > u0 + 1e-3 or bu1 < u1 - 1e-3: continue            # คานรับไม่เต็มหนาผนัง → ไม่ใช่ผนังบนคาน
            strips.append(sbox(u0, btop - 1e-6, u1, zt_))
        if strips:
            W_ = unary_union(strips)
            by['slab'] = [g for g in (p.difference(W_) for p in by['slab']) if not g.is_empty and g.area > 1e-7]
    if 'wall' in by and 'slab' in by:            # ผนังก่อบนพื้น: ฐานผนังในโมเดล = หลังพื้นโครงสร้าง (ต่ำกว่าผิวสำเร็จ) แต่แบบวาดแผ่น+ผิวสำเร็จแถบเดียว → ผนังเริ่มที่ผิวพื้น (ต้นฉบับ ท12 A.4.02 · Earth 12 ธ.ค. 2569 "ผนังจมพื้น")
        S = unary_union(by['slab']).buffer(1e-6)
        by['wall'] = [g for g in (p.difference(S) for p in by['wall']) if not g.is_empty and g.area > 1e-7]
    solid = unary_union([p for k, ps in by.items() if k not in LAYERS_UNDER and k not in ('ceiling', 'rail') for p in ps]).buffer(1e-5)
    taken = solid
    n = 0
    for cls in sorted(by, key=lambda k: (k in LAYERS_UNDER, LAYERS_UNDER.index(k) if k in LAYERS_UNDER else 0)):
        g = unary_union([p.buffer(1e-5) for p in by[cls]] if cls.startswith('box') else by[cls])
        if cls in LAYERS_UNDER:
            g = g.difference(taken); taken = taken.union(g)
        h = HATCH.get('box' if cls.startswith('box') else cls)
        for pg in getattr(g, 'geoms', [g]):
            if pg.geom_type != 'Polygon' or pg.area < 1e-6: continue
            if cls.startswith('box'): pg = pg.simplify(1e-5)
            if cls not in NO_EDGE:
                at = {'layer': 'A-SECT-HATC', 'color': 8} if cls in LAYERS_UNDER else {'layer': 'A-SECT-CUT'}
                if cls not in LAYERS_UNDER and edge_color(cls): at['color'] = edge_color(cls)
                for ring in [pg.exterior] + list(pg.interiors):
                    c.msp.add_lwpolyline(list(ring.coords), close=True, dxfattribs=at); n += 1
            if h: _hatch(c, pg, h)
    for f in cuts:                                    # บล็อกแก้ว/ช่องลมที่ถูกตัด: รอยต่อก้อนทุก cell + ผิวก้อนร่นจากขอบ (ต้นฉบับ ท12 A.4.04 กริด 4 — 5c-3)
        if f.cls != 'cut_infill' or not f.detail: continue
        u0, z0, u1, z1 = f.poly.bounds; cell = f.detail.get('cell') or 0.2; ins = min(0.02, (u1 - u0) / 5)
        at = {'layer': 'A-SECT-HATC', 'color': 8}
        z = z0 + cell
        while z < z1 - 1e-3:
            c.msp.add_line((u0, z), (u1, z), dxfattribs=at); z += cell
        for uu in (u0 + ins, u1 - ins): c.msp.add_line((uu, z0), (uu, z1), dxfattribs=at)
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

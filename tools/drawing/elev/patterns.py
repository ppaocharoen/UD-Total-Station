"""ลายวัสดุบนรูปด้าน (ก้อน 4b-1 · ต้นฉบับ ท12 A.3.01–04 · Earth 10 ธ.ค. 2569)

ลายทุกชนิดคัดลอกนิยามเส้นจาก HATCH ในต้นฉบับ (ขนาดจริงเป็นเมตร ไม่ขึ้นกับมาตราส่วน) แล้วตัดตามส่วนที่มองเห็นของผิว (Face.vis)
- อิฐโชว์ลาย (ป้ายวัสดุผนัง 4 / สเปก "อิฐ…โชว์ลาย")   BLOCWALL 0.15 สี 252 · แผ่น 0.144×0.069 รอยต่อ 6 มม. เริ่มแนวที่ท้องผิว
- ทรายล้าง (ป้าย 6 / สเปก "ทรายล้าง")                 ผิวตั้ง: AR-SAND 0.002 สี 251 · ผิวบนเอียง (ทางลาดมองจากด้านข้าง): เส้น ±10° @0.05 สี 8 แบ่งครึ่ง (ก้างปลา)
- กระจกเงา (place panel สเปก "กระจกเงา")                กรอบนอก สี 146 + กรอบใน (ร่น 2 มม.) สี 250 + AR-RROOF 0.02 / 45° สี 252
- บล็อกแก้ว (opening look.style glass_block)           ช่อง cell: ขอบ สี 8 · ขอบใน (ร่น 5 มม.) สี 1 · มุมหักฉาก 2 มุม สี 8 · GOST_WOOD 0.02 / 315° สี 252
- ผิวบนหลังคาเมทัลชีท (มองเห็นจากฝั่งชายคาต่ำ)        เส้นลอนตั้งคู่ ห่าง 0.0635 ทุก 0.1905 สี 252 (ANSI32 ของต้นฉบับ)
ทุกชิ้นอยู่เลเยอร์ A-ELEV-PATT (ลาย) / A-ELEV-DOOR (กรอบกระจกเงา) / A-GLAZ (ช่องบล็อกแก้ว)
"""
import re
from shapely.geometry import Polygon, MultiPolygon, box as sbox
from shapely.ops import unary_union

MIN_A = 1e-5

# นิยามเส้นลาย [มุม, จุดฐาน (สัมพัทธ์), ระยะเลื่อน (พิกัดโลก), เส้นประ] — ค่าที่เก็บใน HATCH ต้นฉบับ (ปรับสเกลแล้ว)
PAT = {
    'BLOCWALL': dict(scale=0.15, angle=0, color=252, lines=[
        (0.0, (0.0, 0.0), (0.075, 0.075), [0.144, -0.006]), (0.0, (0.0, 0.069), (0.075, 0.075), [0.144, -0.006]),
        (90.0, (0.0, 0.0), (-0.075, 0.075), [0.069, -0.081]), (90.0, (-0.006, 0.0), (-0.075, 0.075), [0.069, -0.081])]),
    'AR-SAND': dict(scale=0.002, angle=0, color=251, lines=[
        (37.5, (0.0, 0.0), (-0.0032, 0.09788), [0.0, -0.07722, 0.0, -0.08636, 0.0, -0.08255]),
        (7.5, (0.0, 0.0), (0.0899, 0.14337), [0.0, -0.04166, 0.0, -0.0696, 0.0, -0.02667]),
        (327.5, (-0.06248, 0.0), (0.1582, 0.00029), [0.0, -0.0254, 0.0, -0.09144, 0.0, -0.11938]),
        (317.5, (-0.06248, 0.0), (0.15271, 0.04459), [0.0, -0.0127, 0.0, -0.05994, 0.0, -0.06858])]),
    'SLOPE_L': dict(name='_USER', scale=0.05, angle=10, color=8, lines=[(10.0, (0.0, 0.0), (-0.00868, 0.04924), [])]),
    'SLOPE_R': dict(name='_USER', scale=0.05, angle=350, color=8, lines=[(350.0, (0.0, 0.0), (0.00868, 0.04924), [])]),
    'AR-RROOF': dict(scale=0.02, angle=45, color=252, lines=[      # จุดฐานสัมพัทธ์มุมล่างซ้ายกระจก (ต้นฉบับ *U174)
        (45.0, (0.75, 0.55), (0.43105, 1.14947), [7.62, -1.016, 2.54, -0.508]),
        (45.0, (1.04814, 1.20735), (-0.83696, 0.11854), [1.524, -0.16764, 3.048, -0.381]),
        (45.0, (0.62428, 1.03493), (1.62722, 2.10856), [4.064, -0.7112, 2.032, -0.508])]),
    'GOST_WOOD': dict(scale=0.02, angle=315, color=252, lines=[    # จุดฐานสัมพัทธ์มุมล่างซ้ายช่อง 0.20 (ต้นฉบับ G block)
        (45.0, (0.1, 0.1), (0.08485, -0.08485), [0.2, -0.04]),
        (45.0, (0.1, 0.04343), (0.08485, -0.08485), [0.12, -0.03, 0.06, -0.03]),
        (45.0, (0.08586, -0.02728), (0.08485, -0.08485), [0.2, -0.04])]),
    'SLAT': dict(name='ANSI31', scale=0.1, angle=0, color=252, lines=[(45.0, (0.0, 0.0), (-0.00884, 0.00884), [])]),   # ซี่ระแนง (ต้นฉบับ WA-Column_Hatch)
    'RIBS': dict(name='ANSI32', scale=0.02, angle=45, color=252, lines=[
        (90.0, (0.0, 0.0), (-0.1905, 0.0), []), (90.0, (0.0635, 0.0635), (-0.1905, 0.0), [])]),
}


def legend_tag(m, spec, tag=None):
    """ป้ายวัสดุผนัง → ชนิดลาย · ใช้ป้าย (drawing.legend.wall) ก่อน แล้วค่อยดูคำในสเปก (ใช้กับโครงการอื่นที่ป้ายเลขไม่ตรง ท12)"""
    leg = ((m.get('drawing') or {}).get('legend') or {}).get('wall') or {}
    text = ' '.join(x for x in (leg.get(str(tag)) if tag is not None else '', spec or '') if x)
    if 'โชว์ลาย' in text and 'อิฐ' in text: return 'brick'
    if 'ทรายล้าง' in text: return 'sand'
    return None


def _polys(g):
    if g is None or g.is_empty: return []
    if g.geom_type == 'Polygon': return [g] if g.area > MIN_A else []
    return [p for p in getattr(g, 'geoms', []) if p.geom_type == 'Polygon' and p.area > MIN_A]


def hatch(c, region, key, anchor, layer='A-ELEV-PATT'):
    """ใส่ลาย key ในพื้นที่ region (shapely) · anchor = จุดอ้างอิงจุดฐานลาย (u, v)"""
    P = PAT[key]; n = 0
    ax, ay = anchor
    lines = [[a, (ax + b[0], ay + b[1]), o, d] for a, b, o, d in P['lines']]
    for pg in _polys(region):
        pg = pg.simplify(1e-5)
        if pg.is_empty or pg.area < MIN_A: continue
        h = c.msp.add_hatch(color=P['color'], dxfattribs={'layer': layer})
        h.set_pattern_fill(P.get('name', key), color=P['color'], scale=P['scale'], angle=P['angle'], definition=[[0, (0, 0), (0, 1), []]])
        h.set_pattern_definition(lines, factor=1.0, angle=0.0)     # เส้นตามต้นฉบับ (ปรับสเกล/มุมแล้ว)
        h.paths.add_polyline_path(list(pg.exterior.coords)[:-1], is_closed=True, flags=1)
        for r in pg.interiors: h.paths.add_polyline_path(list(r.coords)[:-1], is_closed=True, flags=0)
        n += 1
    return n


def _rect_lines(c, region, rect, color, layer):
    """เส้นกรอบสี่เหลี่ยม rect ตัดตามส่วนที่มองเห็น"""
    from . import hidden
    edge = sbox(*rect).exterior.intersection(region.buffer(1e-4))
    n = 0
    for seg in hidden.segments(edge):
        c.msp.add_lwpolyline(seg, dxfattribs={'layer': layer, 'color': color}); n += 1
    return n


def _vis(faces):
    return unary_union([f.vis for f in faces if f.vis is not None and not f.vis.is_empty]) if faces else None


# ---------- งานผิวผนัง (finishes wall) ----------
def finish_regions(c):
    """ผิวผนังรายด้านที่มองเห็นบนรูปด้านนี้ → [(finish, พื้นที่ที่เห็น (shapely), u ซ้าย, z ฐาน, ความลึก d)] — ใช้ทั้งลาย (ที่นี่) และป้ายวัสดุ (elev/tags)"""
    import math
    m, V = c.m, c.V
    W = {w['id']: w for w in m.get('walls', [])}
    byw = {}
    for f in c.faces:
        if f.cls in ('wall', 'curb') and f.vis is not None: byw.setdefault(f.src, []).append(f)
    out = []
    for fin in m.get('finishes', []):
        if fin.get('kind') != 'wall': continue
        w = W.get(fin.get('wall')); fs = byw.get(fin.get('wall'))
        if not w or not fs: continue
        if fin.get('faces') or fin.get('side') not in ('L', 'R'):      # ผิวปลายผนัง (E) / ผิวบน (T): faces = [{p: [2 จุด], n, z}] — 10 ธ.ค. 2569
            for fc in fin.get('faces') or []:
                nn = fc.get('n') or [0, 0]
                if len(nn) > 2 and abs(nn[2]) > 0.5: continue
                if len(fc.get('p') or []) < 2 or not V.faces_viewer(nn[0], nn[1]): continue
                (x0, y0), (x1, y1) = fc['p'][0][:2], fc['p'][1][:2]
                dd = V.d((x0 + x1) / 2, (y0 + y1) / 2)
                vis = _vis([f for f in fs if abs(f.d - dd) < 2e-3])
                if vis is None or vis.is_empty: continue
                ua, ub = sorted((V.u(x0, y0), V.u(x1, y1))); z0, z1 = fc.get('z') or [w.get('bottom', 0), w.get('top', 0)]
                reg = vis.intersection(sbox(ua, z0, ub, z1))
                if not reg.is_empty and reg.area > 1e-6: out.append((fin, reg, ua, z0, dd))
            continue
        t = w.get('t', 0.1); zb = max(w.get('bottom', 0), 0); zt = w.get('top', zb)
        u_lo, u_hi = (fin.get('u') or [0, 1e9])[:2]
        sgn = 1 if fin.get('side', 'L') == 'L' else -1
        if fin.get('height'):                     # ความสูงผิววัดจากพื้นสำเร็จด้านนั้น (takeoff = ยาว × สูง · note "+0.25…+3.30") ไม่ใช่จากฐานผนัง — Earth 12 ธ.ค. 2569 "ลายผนังไม่สุด"
            zf = _side_floor(m, w, fin, sgn, t)
            if zf is not None and zf > zb: zb = zf
            zt = min(zt, zb + fin['height'])
        L0 = 0.0; p = w['path']
        for (ax, ay), (bx, by) in zip(p, p[1:]):
            L = math.hypot(bx - ax, by - ay)
            if L < 1e-6: continue
            ux, uy = (bx - ax) / L, (by - ay) / L; nx, ny = -uy * sgn, ux * sgn      # ด้าน L = ซ้ายมือแนว path
            s0, s1 = max(u_lo - L0, 0), min(u_hi - L0, L)
            L0 += L
            if s1 - s0 < 1e-6 or not V.faces_viewer(nx, ny): continue
            fx0, fy0 = ax + ux * s0 + nx * t / 2, ay + uy * s0 + ny * t / 2
            fx1, fy1 = ax + ux * s1 + nx * t / 2, ay + uy * s1 + ny * t / 2
            dside = min(V.d(fx0, fy0), V.d(fx1, fy1))
            mine = [f for f in fs if abs(f.d - dside) < 2e-3]
            vis = _vis(mine)
            if vis is None or vis.is_empty: continue
            ua, ub = sorted((V.u(fx0, fy0), V.u(fx1, fy1)))
            rise = w.get('rise') or 0
            reg = vis.intersection(sbox(ua, zb, ub, zt + rise))
            if not reg.is_empty: out.append((fin, reg, ua, zb, dside))
    return out


def _side_floor(m, w, fin, sgn, t):
    """ผิวพื้นสำเร็จด้านผิวของผนัง (กลางช่วง u ของผิว ห่างผิว 0.05) หรือ None"""
    import math
    from sect.struct import floor_at
    p = w.get('path') or []
    u_lo, u_hi = (fin.get('u') or [0, 1e9])[:2]
    L0 = 0.0; um = None
    tot = sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(p, p[1:]))
    um = (max(u_lo, 0) + min(u_hi, tot)) / 2
    for (ax, ay), (bx, by) in zip([q[:2] for q in p], [q[:2] for q in p[1:]]):
        L = math.hypot(bx - ax, by - ay)
        if L < 1e-6: continue
        if um <= L0 + L + 1e-9:
            s = um - L0; ux, uy = (bx - ax) / L, (by - ay) / L; nx, ny = -uy * sgn, ux * sgn
            return floor_at(m, ax + ux * s + nx * (t / 2 + 0.05), ay + uy * s + ny * (t / 2 + 0.05))
        L0 += L
    return None


def wall_finishes(c):
    n = 0; regs = finish_regions(c)
    for fin, reg, ua, zb, _ in regs:
        key = legend_tag(c.m, fin.get('spec'), fin.get('tag'))
        if key is not None: n += hatch(c, reg, 'BLOCWALL' if key == 'brick' else 'AR-SAND', (ua, zb))
    c.info['elev_fin_edges'] = finish_edges(c, regs)
    return n


def finish_edges(c, regs):
    """รอยต่อวัสดุผิวบนระนาบเดียวกัน (อิฐโชว์ 4 ต่อผนังฉาบ 1 ฯลฯ) = เส้นขอบ (ต้นฉบับ ท12 กรอบ Wall-A · Earth 10 ธ.ค. 2569 'เส้นขอบอาคารยังไม่มี')
    สีตามระยะลึกเดียวกับผิวผนัง (solids.tiers)"""
    from . import hidden
    from .solids import front_depth
    d0 = front_depth(c.faces) or 0.0
    n = 0
    for i, (f1, r1, _, _, d1) in enumerate(regs):
        for f2, r2, _, _, d2 in regs[i + 1:]:
            if abs(d1 - d2) > 2e-3 or (f1.get('tag'), f1.get('spec')) == (f2.get('tag'), f2.get('spec')): continue
            g = r1.buffer(0).boundary.intersection(r2.buffer(2e-4))
            if g.is_empty or g.length < 0.05: continue
            r = d1 - d0; col = 8 if r > 2.0 else 15 if r > 0.15 + 0.005 else 256
            for seg in hidden.segments(g):
                c.msp.add_lwpolyline(seg, dxfattribs={'layer': 'A-ELEV-WALL', 'color': col}); n += 1
    return n


# ---------- พื้น (ทางลาด ชานพัก ผิวทรายล้าง) ----------
def floor_finishes(c):
    m = c.m; n = 0
    F = {f['id']: f for f in m.get('finishes', []) if f.get('kind') == 'floor'}
    by = {}
    for f in c.faces:
        if f.cls not in ('floor', 'floor_c') or f.vis is None or f.vis.is_empty: continue
        fin = F.get(f.src)
        if not fin or legend_tag(m, fin.get('spec')) != 'sand': continue
        by.setdefault((f.src, f.part == 'top'), []).append(f)
    for (src, top), fs in by.items():
        vis = _vis(fs)
        if vis is None or vis.is_empty: continue
        u0, v0, u1, v1 = vis.bounds
        if top:                                               # ผิวบนเอียงมองเฉียง: ก้างปลา ±10° แบ่งครึ่ง (ต้นฉบับ A.3.02)
            um = (u0 + u1) / 2
            n += hatch(c, vis.intersection(sbox(u0 - 1, v0 - 1, um, v1 + 1)), 'SLOPE_L', (um, v0))   # สองซีกเริ่มลายที่สันเดียวกัน → เส้นชนกันเป็นก้างปลา (รอบ 4)
            n += hatch(c, vis.intersection(sbox(um, v0 - 1, u1 + 1, v1 + 1)), 'SLOPE_R', (um, v0))
        else:
            n += hatch(c, vis, 'AR-SAND', (u0, v0))
    return n


# ---------- กระจกเงา ----------
def mirrors(c):
    n = 0
    for f in c.faces:
        if f.cls != 'mirror' or f.vis is None or f.vis.is_empty: continue
        u0, v0, u1, v1 = f.poly.bounds
        n += _rect_lines(c, f.vis, (u0, v0, u1, v1), 146, 'A-ELEV-DOOR')
        n += _rect_lines(c, f.vis, (u0 + 0.002, v0 + 0.002, u1 - 0.002, v1 - 0.002), 250, 'A-ELEV-DOOR')
        n += hatch(c, f.vis.intersection(sbox(u0 + 0.002, v0 + 0.002, u1 - 0.002, v1 - 0.002)), 'AR-RROOF', (u0, v0))
    return n


# ---------- บล็อกแก้ว ----------
def glass_blocks(c):
    m = c.m; ot = m.get('opening_types') or {}; n = 0
    O = {o['id']: o for o in m.get('openings', [])}
    for f in c.faces:
        if not f.cls.startswith('infill_') or f.vis is None or f.vis.is_empty: continue
        o = O.get(f.src); ty = ot.get(o['type']) if o else None
        look = (ty or {}).get('look') or {}
        if look.get('style') != 'glass_block': continue
        cell = look.get('cell', 0.2); u0, v0, u1, v1 = f.poly.bounds
        nx, ny = max(1, round((u1 - u0) / cell)), max(1, round((v1 - v0) / cell))
        cw, ch = (u1 - u0) / nx, (v1 - v0) / ny
        for i in range(nx):
            for j in range(ny):
                x0, y0 = u0 + i * cw, v0 + j * ch; x1, y1 = x0 + cw, y0 + ch
                vis = f.vis.intersection(sbox(x0, y0, x1, y1))
                if vis.is_empty or vis.area < MIN_A: continue
                n += _rect_lines(c, vis, (x0, y0, x1, y1), 8, 'A-GLAZ')
                n += _rect_lines(c, vis, (x0 + 0.005, y0 + 0.005, x1 - 0.005, y1 - 0.005), 1, 'A-GLAZ')
                k = cw / 0.2
                for pts in ([(x0 + 0.1 * k, y0 + 0.18 * k), (x0 + 0.035 * k, y0 + 0.18 * k), (x0 + 0.02 * k, y0 + 0.165 * k), (x0 + 0.02 * k, y0 + 0.1 * k)],
                            [(x0 + 0.1 * k, y0 + 0.02 * k), (x0 + 0.165 * k, y0 + 0.02 * k), (x0 + 0.18 * k, y0 + 0.035 * k), (x0 + 0.18 * k, y0 + 0.1 * k)]):
                    from . import hidden
                    from shapely.geometry import LineString
                    for seg in hidden.segments(LineString(pts).intersection(vis.buffer(1e-4))):
                        c.msp.add_lwpolyline(seg, dxfattribs={'layer': 'A-GLAZ', 'color': 8}); n += 1
                n += hatch(c, vis.intersection(sbox(x0 + 0.005, y0 + 0.005, x1 - 0.005, y1 - 0.005)), 'GOST_WOOD', (x0, y0))
    return n


# ---------- ผิวบนหลังคาเมทัลชีท ----------
def roof_ribs(c):
    m = c.m; R = {r['id']: r for r in m.get('roofs', [])}; n = 0
    by = {}
    for f in c.faces:                                         # ผิวบนหลังคาถูกตัดเป็นแถบตามความลึก → รวมต่อหลังคาก่อนใส่ลาย (ไม่มีรอยต่อ)
        if f.cls == 'roof' and f.part == 'top' and f.vis is not None and not f.vis.is_empty: by.setdefault(f.src, []).append(f)
    for src, fs in by.items():
        r = R.get(src) or {}
        if not re.search(r'เมทัลชีท|metal|ลอน', str(r.get('cover') or r.get('spec') or r.get('material') or 'เมทัลชีท')): continue
        n += hatch(c, _vis(fs), 'RIBS', (min(f.poly.bounds[0] for f in fs), 0.0))
    return n


# ---------- แผงมองทะลุ (ก้อน 4b-2) ----------
def _seg_lines(c, pts, vis, layer, color, ltscale=None):
    from . import hidden
    from shapely.geometry import LineString
    n = 0
    at = {'layer': layer, 'color': color}
    if ltscale: at['ltscale'] = ltscale
    for seg in hidden.segments(LineString(pts).intersection(vis.buffer(1e-4))):
        c.msp.add_lwpolyline(seg, dxfattribs=at); n += 1
    return n


def screens(c):
    """บล็อกช่องลม ระแนง แผงเหล็กเฉียง: ขอบแผง (เส้นผนัง) + ชิ้นตามต้นฉบับ ตัดตามส่วนที่มองเห็นของแผง"""
    from .solids import front_depth, TIER_MID
    n = 0
    holes = {}
    d0 = front_depth(c.faces)
    for f in c.faces:
        if f.screen == 'hole' and f.vis is not None: holes.setdefault(f.src, []).append(f)
    for f in c.faces:
        if f.cls != 'screen' or f.detail is None or f.vis is None: continue
        hv = _vis(holes.get(f.src, []))
        vis = f.vis if hv is None or hv.is_empty else unary_union([f.vis, hv])
        if vis.is_empty: continue
        det = f.detail
        far = (d0 is not None and f.d - d0 > TIER_MID       # แผงไกลที่ถูกผนังหน้าบังเกินครึ่ง (เห็นผ่านช่องโล่งเหนือผนัง เช่น ระแนงด้านหน้าใน A.3.03):
               and f.vis.area < 0.5 * f.poly.area)           # เส้นเทาบางสี 8 ไม่แรเงา — Earth 10 ธ.ค. 2569 · แผงไกลที่เห็นเต็ม (ระแนง 7 ใน A.3.02) คงเดิม
        if far:
            n += _rect_lines(c, vis, det['rect'], 8, 'A-ELEV-PATT')
            for it in det['parts']:
                n += _rect_lines(c, vis, it[2] if it[0] == 'vent_cell' else it[1], 8, 'A-ELEV-PATT')
            continue
        n += _rect_lines(c, vis, det['rect'], 256, 'A-ELEV-WALL')            # ขอบแผง
        for it in det['parts']:
            k, b = it[0], it[1]
            if k == 'vent_cell':
                ib = it[2]
                n += _rect_lines(c, vis, b, 15, 'A-ELEV-PATT') + _rect_lines(c, vis, ib, 15, 'A-ELEV-PATT')
                x0, y0, x1, y1 = ib
                ls = 6 * c.k                                     # กากบาทช่องลม HIDDEN3 ltscale 0.3 ที่ 1:50 ตามต้นฉบับ (บล็อก A$Cbe45ca76) — 4d 10 ธ.ค. 2569
                n += _seg_lines(c, [(x0, y0), (x1, y1)], vis, 'A-ELEV-OPEN', 256, ls) + _seg_lines(c, [(x0, y1), (x1, y0)], vis, 'A-ELEV-OPEN', 256, ls)
            elif k in ('rail', 'slat', 'box_face'):
                n += _rect_lines(c, vis, b, 15, 'A-ELEV-PATT')
                if k == 'slat': n += hatch(c, vis.intersection(sbox(*b)), 'SLAT', (b[0], b[1]))
    return n


def draw(c):
    c.info['elev_patt'] = dict(wall=wall_finishes(c), floor=floor_finishes(c), mirror=mirrors(c), glass=glass_blocks(c), roof=roof_ribs(c),
                               screen=screens(c))

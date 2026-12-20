"""ป้ายห้องบนรูปตัด (role room_tag · ก้อน 5c-2 · ต้นฉบับ ท12 A.4.01–06 บล็อก A$C19F80C8E · Earth 11 ธ.ค. 2569)

บล็อก UD-RM-TAG-SEC: กรอบรหัสพื้น F (0.316 สี 11) + ระดับทางขวา + ชื่อห้องด้านบน · (0,0) = มุมล่างซ้ายกรอบ F วางบนผิวพื้น
กติกาอัตโนมัติ
- ห้อง = ผิวพื้น (finishes kind floor + polygon + room) ที่ระนาบตัดผ่าน → ช่วง u ของแนวตัดบนผืน · ชื่อเดียวกันที่ติดกัน (ห่าง ≤ 0.30) รวมช่วง
- ช่วงแคบกว่าป้าย (รางน้ำ ฯลฯ) ไม่ใส่ · รหัสพื้น = common.core.floor_codes · ระดับ = z ผิวพื้น (ทางลาด = ระดับสูงสุด)
- โซนย่อยที่ไม่มีในโมเดล (drawing.room_tags.add {name, at}) ใส่เมื่อผืนพื้นที่จุดนั้นถูกตัด ที่ u ของจุด
- จุดวาง: กลางช่วงก่อน แล้วเลื่อนซ้าย/ขวาในช่วงจนไม่ทับสุขภัณฑ์/ข้อความ/ป้ายอื่น
แก้ต่อโครงการ: drawing.sect_room_tags = {แผ่น: {at: [[u มุมล่างซ้าย, ชื่อ, รหัสพื้น, ระดับ, (ยก ม.)], …]}} (แทนอัตโนมัติทั้งแผ่น · z = ผิวพื้นที่ u กลางป้าย + ยก)
"""
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union

W, H, CX, NAME_Y = 1.271, 0.781, 0.621, 0.581
MIN_GAP = 0.30
MIN_OUT = 0.20          # ป้ายทางเดิน (ตำแหน่งต่อโครงการ) ห่างขอบอาคารอย่างน้อย (ต้นฉบับ A.4.06 ≈ 0.22)
OUT_GAP = 0.30          # ป้ายทางเดินรอบอาคาร ห่างผิวนอกผนัง/เสาริม (ต้นฉบับ ท12 A.4.05 ≈ 0.35)


def _plane_line(c):
    from elev import solids
    lx, ly, d0 = solids.CLIP
    # ระนาบตัดในแปลน: x·lx + y·ly = d0 → เส้นตรง (ยาวมาก)
    px, py = lx * d0, ly * d0; tx, ty = -ly, lx; B = 1e3
    return LineString([(px - tx * B, py - ty * B), (px + tx * B, py + ty * B)])


def spans(c):
    """→ [(u0, u1, ชื่อ, รหัส, ระดับ, z)] ช่วงพื้นที่ถูกตัด (รวมชื่อเดียวกันที่ติดกัน)"""
    from common.core import floor_codes
    m = c.m; V = c.V; codes = floor_codes(m); ln = _plane_line(c); out = []
    for f in m.get('finishes', []):
        if f.get('kind') != 'floor' or not f.get('polygon') or not f.get('room'): continue
        pg = Polygon([p[:2] for p in f['polygon']]).buffer(0)
        g = pg.intersection(ln)
        for s in getattr(g, 'geoms', [g]):
            if s.is_empty or s.geom_type != 'LineString': continue
            us = sorted(V.u(*p) for p in s.coords)
            z = f.get('z', 0.0)
            out.append([us[0], us[-1], f['room'], codes.get(f['spec'], ''), f"{'+' if z >= 0 else ''}{z:.2f}", z])
    out.sort()
    merged = []
    for s in out:
        if merged and merged[-1][2] == s[2] and s[0] - merged[-1][1] <= MIN_GAP: merged[-1][1] = max(merged[-1][1], s[1]); continue
        merged.append(s)
    return [tuple(s) for s in merged]


def _obst(c):
    """ข้อความ/บล็อก + สุขภัณฑ์ + เส้นมิติ/เส้นช่วย (5d แก้6: เส้นมิติ 2.35 ผ่านกรอบ F2 A.4.01) + หน้าตัดผนัง/เสา (ป้าย +0.25 ชนผนังกริด B)"""
    from elev.notes import _obstacles
    gs = [_obstacles(c)] + [h for _, h in getattr(c, 'fx_all', []) if h is not None]
    skip = getattr(c, 'h0', None) or ()
    for e in c.msp.query('DIMENSION'):
        if e.dxf.handle in skip: continue
        blk = e.get_geometry_block()
        for x in blk or []:
            if x.dxftype() == 'LINE': gs.append(LineString([(x.dxf.start.x, x.dxf.start.y), (x.dxf.end.x, x.dxf.end.y)]))
    gs += [f.poly for f in c.faces if f.cut and f.cls in ('wall', 'column', 'curb', 'lintel', 'cut_infill', 'door_leaf')]
    return unary_union(gs)


def _name_x(c, x, name, al):
    """ซ้ายสุดของชื่อห้อง · al 'C' กลางบล็อก · 'L' ชิดซ้ายบล็อก (ทางเดินขวาอาคาร) · 'R' ชิดขวาบล็อก (ทางเดินซ้ายอาคาร)"""
    from common.core import text_w
    s = c.scale / 100; tw = text_w(name, 0.2 * s)
    if al == 'L' and tw > W * s: return x, tw
    if al == 'R' and tw > W * s: return x + W * s - tw, tw
    return x + CX * s - tw / 2, tw


def _rect(c, x, z, name, al='C'):
    s = c.scale / 100; nx, tw = _name_x(c, x, name, al)
    return sbox(min(x, nx), z, max(x + W * s, nx + tw), z + (NAME_Y + 0.2) * s)


def _envelope(c):
    """ช่วง u ของผนัง/เสาที่สูงเกิน 1 ม. (ขอบอาคาร) → (ub0, ub1) | (None, None)"""
    bs = [f.vis.bounds for f in c.faces if f.cls in ('wall', 'column') and f.vis is not None and not f.vis.is_empty and f.vis.bounds[3] - f.vis.bounds[1] > 1.0]
    return (min(b[0] for b in bs), max(b[2] for b in bs)) if bs else (None, None)


def _free(c, x, z, n, al, obst, placed, lim=0.6):
    """ตำแหน่งที่ไม่ทับ ใกล้ x ที่สุด (ทีละ 5 ซม. ซ้าย/ขวา ไม่เกิน lim) — ไม่มี → x"""
    for k in range(0, int(lim / 0.05) + 1):
        for sg in ((1,) if k == 0 else (1, -1)):
            xx = x + sg * k * 0.05; r = _rect(c, xx, z, n, al)
            r = sbox(r.bounds[0], r.bounds[1] + 0.03, r.bounds[2], r.bounds[3])    # ขอบล่างแตะผิวพื้น (เส้นช่วยมิติ/ผิวพื้น) ไม่นับ
            if not r.intersects(obst) and not any(r.intersects(p) for p in placed): return xx
    return x


def draw(c, sheet_no):
    """ป้ายห้อง · ทางเดินนอกอาคาร: ชื่อยาวกว่าบล็อกชิดขอบบล็อกด้านอาคาร ยื่นออกนอก (ต้นฉบับ ท12 ทุกแผ่น · 5d แก้6)
    · ตำแหน่งต่อโครงการ (at) = ตำแหน่งตั้งต้น เลื่อนได้ ≤ 0.60 ม. เมื่อทับเส้นมิติ/หน้าตัดผนัง/ข้อความ (5d แก้6: 2.35 ผ่าน F2 A.4.01)"""
    from common.core import add_attr
    s = c.scale / 100; m = c.m
    ov = (((m.get('drawing') or {}).get('sect_room_tags') or {}).get(sheet_no)) or {}
    sp = spans(c); tags = []; obst = _obst(c); placed = []
    ub0, ub1 = _envelope(c)
    def align(u0, u1):
        if ub0 is None: return 'C'
        if u1 <= ub0 + 0.1: return 'R'
        if u0 >= ub1 - 0.1: return 'L'
        return 'C'
    if ov.get('at') is not None:
        for row in ov['at']:
            u, name, code, lev = row[:4]; dz = row[4] if len(row) > 4 else 0.0    # ตัวที่ 5 = ยกป้ายเหนือผิวพื้น (ม.) — แบบขยาย 1:25 ต้นฉบับยกป้าย ~2 มม.
            uc = u + CX * s
            z = next((x[5] for x in sp if x[0] - 0.05 <= uc <= x[1] + 0.05), None)
            if z is None: z = float(lev.replace('+', '')) if lev else 0.0
            z += dz
            al = align(u, u + W * s)
            if al == 'L': u = max(u, ub1 + MIN_OUT)              # ทางเดินนอกอาคาร: บล็อกห่างเสา/ผนังริม ≥ MIN_OUT (รูปตัด F ตามโมเดล ขอบอาคารต่างจากต้นฉบับ)
            if al == 'R': u = min(u, ub0 - MIN_OUT - W * s)
            x = _free(c, u, z, name, al, obst, placed)
            placed.append(_rect(c, x, z, name, al)); tags.append((x, z, name, code, lev, al))
    else:
        items = [(u0, u1, n, cd, lv, z) for u0, u1, n, cd, lv, z in sp if u1 - u0 >= W * s]
        for a in ((m.get('drawing') or {}).get('room_tags') or {}).get('add') or []:     # โซนย่อย
            u = c.V.u(*a['at'][:2]); host = next((x for x in sp if x[0] <= u <= x[1]), None)
            if host: items.append((u - W * s / 2, u + W * s / 2, a['name'], host[3], host[4], host[5]))
        for u0, u1, n, cd, lv, z in items:
            al = align(u0, u1)
            if al != 'C':                                        # ทางเดินรอบอาคาร: บล็อกห่างผิวนอกผนัง/เสาริม OUT_GAP
                x0 = ub0 - OUT_GAP - W * s if al == 'R' else ub1 + OUT_GAP
                best = _free(c, x0, z, n, al, obst, placed, 1.0)
                placed.append(_rect(c, best, z, n, al)); tags.append((best, z, n, cd, lv, al)); continue
            mid = (u0 + u1) / 2 - CX * s; best = None
            for k in range(0, 41):
                for sg in ((1,) if k == 0 else (-1, 1)):
                    x = mid + sg * k * 0.05
                    if x < u0 - 0.05 or x + W * s > u1 + 0.05: continue
                    r = _rect(c, x, z, n)
                    if not r.intersects(obst) and not any(r.intersects(p) for p in placed): best = x; break
                if best is not None: break
            if best is None: best = mid
            placed.append(_rect(c, best, z, n)); tags.append((best, z, n, cd, lv, 'C'))
    for x, z, n, cd, lv, al in tags:
        ins = c.msp.add_blockref('UD-RM-TAG-SEC', (x, z), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': s, 'yscale': s})
        nx, tw = _name_x(c, x, n, al)
        add_attr(c.msp, ins, 'NAME', n, (nx + tw / 2, z + NAME_Y * s), 0.2 * s, color=7, align='CENTER')
        add_attr(c.msp, ins, 'F', cd, (x + 0.157 * s, z + 0.164 * s), 0.18 * s, color=7)
        add_attr(c.msp, ins, 'LEV', lv, (x + 0.93 * s, z + 0.163 * s), 0.18 * s, color=7)
    c.info['sect_rooms'] = [t[2] for t in tags]
    return len(tags)

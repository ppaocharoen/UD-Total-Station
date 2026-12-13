"""ป้ายวัสดุผนัง + วงกลมเลขประตูบนรูปตัด (role wall_tag / door_tag · ก้อน 5c-3 · ต้นฉบับ ท12 A.4.01–06 · Earth 11 ธ.ค. 2569)

บล็อก UD-WALL-TAG เดียวกับแปลน/รูปด้าน (ต้นฉบับ A$C73884B84 สเกล 0.5 ที่ 1:50) · ยอดชี้เข้าผิว · เลขตั้งตรง · A-ANNO-SYMB
1. ผนังที่ถูกตัด: ติดทั้ง 2 หน้าตัด ยอดชี้เข้าผิวผนัง (แนวนอน) · เลขตามผิวด้านนั้น (finishes ด้าน L/R ที่ครอบจุดตัด)
   - ฐานป้าย = พื้นห้องด้านนั้น + 1.00 (ต้นฉบับ A.4.02–04: 1.198 ที่พื้น +0.20)
   - หน้าตัดที่ช่องเปิดแบ่งเป็นท่อน / ผิวหลายแถบตามความสูง → ท่อนละป้าย · ท่อนที่ไม่ครอบแถว +1.00 วางกลางท่อน
   - ชนข้อความ/ป้ายอื่น → เลื่อนขึ้น/ลงในท่อน (ทับสุขภัณฑ์ได้ ป้ายมี wipeout)
   - แผง/ช่องที่มีเลขในชื่อ "(n)" (บล็อกแก้ว 5 · บล็อกช่องลม 3 · ระแนง 7) ที่ถูกตัด = ด้านนอกอาคารด้านเดียว (เหมือนแปลน)
   - ผนังฐานใต้แผง (elev.tags.stacked) และผนังเตี้ยที่ยอดต่ำกว่าแถว +1.00 (ใต้เคาน์เตอร์ คันทางลาด) ไม่ติด (เหมือนแปลน · ต้นฉบับ A.4.02)
   - ระนาบผ่านช่องโล่ง (kind opening): ติดที่วงกบช่องข้างหลังเหมือนผนังตัด (ต้นฉบับ A.4.06 กริด C)
2. ผนังข้างหลัง: กติการูปด้าน (elev/tags) ยอดชี้ขึ้น · แถว = พื้นห้องที่เขตนั้น + 1.45 (ต้นฉบับ A.4.03–04: 1.644 ที่พื้น +0.20)
3. วงกลมเลขประตู: ประตูที่มองเห็น ≥ 60% กลางบาน (elev.notes.door_tags เดียวกับรูปด้าน)
   + ประตูที่ระนาบตัดผ่าน: ข้างหน้าตัดด้านนอกอาคาร กลางความสูงช่อง (ต้นฉบับ A.4.01 ประตู 2 ผนัง B)
แก้ต่อโครงการ: drawing.sect_tags = {แผ่น: {remove: [[เลข, u, z]], add: [[เลข, u, z, ทิศ]]}}
  ทิศ 'up' (ค่าเริ่ม · u = กลางป้าย z = ฐาน) · 'L' / 'R' = ยอดชี้ไปทาง −u / +u (u = ยอดที่ผิวผนัง z = ฐานป้าย)
  remove จับป้ายเลขเดียวกันที่จุดอ้างอิงห่าง ≤ 0.30 ม.
"""
from shapely.geometry import box as sbox, LineString, Point, Polygon
from shapely.ops import unary_union

CUT_ROW = 1.00
BACK_ROW = 1.45
NEAR = 0.30
DEBUG = False
MIN_SEG = 0.20            # ท่อนหน้าตัดสั้นกว่าป้าย (0.199 ที่ 1:50) ไม่ติด


def _floor_at(sp, u, side, default):
    """z ผิวพื้นห้องที่ u (side ±1 = มองไปทาง +u/−u จากผิวผนัง)"""
    q = u + side * 0.05
    for u0, u1, *_, z in sp:
        if u0 - 1e-6 <= q <= u1 + 1e-6: return z
    return default


def _interior(m):
    return unary_union([sbox(*r) for f in m.get('finishes', []) if f.get('kind') == 'ceiling' and (f.get('room') or '') != 'ชายคา' for r in f.get('rects', [])])


def cut_items(c, sp, main_z, rows=None):
    """→ [(เลข, u ผิว, ทิศยอด ±1, z0, z1 ท่อน, z เป้า[, soft])] ป้ายผนังที่ถูกตัด · soft = วางไม่ได้โดยไม่ทับ → ไม่ติด"""
    import math
    from elev.tags import stacked, _code_wall, PAT
    from sect.rooms import _plane_line
    m, V = c.m, c.V
    ln = _plane_line(c); inside = _interior(m)
    base = stacked(m, c.P.cut)
    OT = m.get('opening_types') or {}
    O = {o['id']: o for o in m.get('openings', []) if o.get('id')}
    cut = {}
    for f in c.faces:
        if f.cut and (f.cls == 'wall' or (f.cls == 'cut_infill' and f.src not in O)): cut.setdefault(f.src, []).append(f.poly)   # + หน้าตัดแผง (ระแนง) ที่ระนาบผ่าน
    coded = {}                                         # ช่องเปิดมีเลขที่ถูกตัด: id ผนัง → [(เลข, หน้าตัดช่อง)]
    for f in c.faces:
        if f.cut and f.cls == 'cut_infill' and f.src in O:
            r = PAT.search((OT.get(O[f.src]['type']) or {}).get('desc') or '')
            if r: coded.setdefault(O[f.src]['wall'], []).append((r.group(1), f.poly))
    fins = {}
    for fin in m.get('finishes', []):
        if fin.get('kind') == 'wall' and fin.get('side') in ('L', 'R') and fin.get('tag'): fins.setdefault(fin['wall'], []).append(fin)
    out = []

    def emit(code, uf, dn, z0, z1, fz, *soft):
        """rows (แบบขยาย A.6.02): หลายแถว → ป้ายต่อแถวที่ท่อนครอบ · ไม่ครอบเลย = 1 ป้ายกลางท่อน"""
        if rows is None: out.append((code, uf, dn, z0, z1, fz + CUT_ROW) + tuple(soft)); return
        zs = [zt for zt in rows(fz, z0, z1) if z0 + 0.01 <= zt <= z1 - 0.01]
        for zt in zs or [(z0 + z1) / 2]: out.append((code, uf, dn, z0, z1, zt) + tuple(soft))
    for w in m.get('walls', []):
        p = w.get('path') or []
        if len(p) < 2 or w['id'] in base: continue
        G = unary_union(cut.get(w['id'], []) + [g for _, g in coded.get(w['id'], [])])
        hit = LineString(p).intersection(ln)
        if hit.is_empty: continue
        P = hit if hit.geom_type == 'Point' else hit.centroid
        # ระยะตามแนวผนัง + ทิศตั้งฉากด้าน L ของท่อนที่ตัด
        s = 0.0; nL = None
        for (ax, ay), (bx, by) in zip(p, p[1:]):
            L = math.hypot(bx - ax, by - ay)
            if L < 1e-9: continue
            if LineString([(ax, ay), (bx, by)]).distance(P) < 1e-6:
                s += math.hypot(P.x - ax, P.y - ay); nL = (-(by - ay) / L, (bx - ax) / L); break
            s += L
        if nL is None: continue
        t = w.get('t', 0.1)
        for o in m.get('openings', []):                # ระนาบผ่านช่องโล่ง (kind opening): ติดป้ายที่วงกบช่องข้างหลัง เหมือนผนังตัด (ต้นฉบับ A.4.06 กริด C)
            ty = OT.get(o.get('type')) or {}
            if o.get('wall') != w['id'] or ty.get('kind') != 'opening' or not ty.get('w'): continue
            if not (o['at'] - ty['w'] / 2 < s < o['at'] + ty['w'] / 2): continue
            z0 = w.get('bottom', 0) + (o.get('sill') if o.get('sill') is not None else (ty.get('sill') or 0)); z1 = z0 + ty.get('h', 0)
            ua, ub = sorted((V.u(P.x + nL[0] * t / 2, P.y + nL[1] * t / 2), V.u(P.x - nL[0] * t / 2, P.y - nL[1] * t / 2)))
            G = unary_union([G, sbox(ua, z0, ub, z1)])
        if G.is_empty: continue
        u0, _, u1, _ = G.bounds
        code_w = _code_wall(w) if w['id'] not in fins else None      # ผนังที่มีผิวรายด้าน (W-B1 "2|1+4") ใช้ผิว ไม่ใช่เลขแผง
        # ป้ายทั้ง 2 หน้าแถวเดียวกัน = พื้นด้านที่สูงกว่า + 1.00 (ต้นฉบับ: ผนังนอก ด้านทางเดิน +0.05 ก็อยู่ 1.198 เท่าด้านใน)
        fz = max(_floor_at(sp, u0, -1, main_z), _floor_at(sp, u1, 1, main_z))
        if w.get('top', 0) + (w.get('rise') or 0) < fz + CUT_ROW: continue      # ผนังเตี้ย (ใต้เคาน์เตอร์ คันทางลาด) ไม่ติด — เหมือนแปลน · ต้นฉบับ A.4.02
        for side in ('L', 'R'):
            sg = 1 if side == 'L' else -1
            nx, ny = nL[0] * sg, nL[1] * sg
            du = V.u(P.x + nx, P.y + ny) - V.u(P.x, P.y)
            if abs(du) < 1e-6: continue
            d = 1 if du > 0 else -1                     # ผิวด้านนี้อยู่ทาง +u (d=1) → ยอดชี้ −u
            uf = u1 if d > 0 else u0
            outside = not inside.contains(Point(P.x + nx * (t / 2 + 0.3), P.y + ny * (t / 2 + 0.3)))
            col = G.intersection(LineString([(uf - d * 1e-3, -50), (uf - d * 1e-3, 50)]))
            segs = sorted((min(g.coords[0][1], g.coords[-1][1]), max(g.coords[0][1], g.coords[-1][1]))
                          for g in getattr(col, 'geoms', [col]) if g.geom_type == 'LineString')
            if code_w:                                   # แผงมีเลข (ระแนง ช่องลม): ติดทั้ง 2 ด้าน · ด้านในไม่มีที่ (ชนตัวเลขมิติ) → ตัดทิ้ง (ต้นฉบับ A.4.01 ระแนง 2 ด้าน · A.4.02 ด้านเดียว · Earth 11 ธ.ค. 2569 5d)
                for z0, z1 in segs: emit(code_w, uf, -d, z0, z1, fz, not outside)
                continue
            bands = []
            for fin in fins.get(w['id'], []):
                if fin['side'] != side: continue
                a, b = (fin.get('u') or [0, 1e9])[:2]
                if not (a - 1e-6 <= s <= b + 1e-6): continue
                zb = max(w.get('bottom', 0), 0); zt = w.get('top', zb)
                if fin.get('height'): zt = min(zt, zb + fin['height'])
                bands.append((str(fin['tag']), zb, zt))
            holes = []
            for code, g in coded.get(w['id'], []):
                gz0, gz1 = g.bounds[1], g.bounds[3]; holes.append((gz0, gz1))
                if outside: emit(code, uf, -d, gz0, gz1, fz)
            for z0, z1 in segs:
                for code, zb, zt in bands:
                    a, b = max(z0, zb), min(z1, zt)
                    # ตัดช่วงช่องมีเลขออก (หน้าตัดช่องรวมใน G แล้ว)
                    parts = [(a, b)]
                    for h0, h1 in holes:
                        parts = [q for x, y in parts for q in ((x, min(y, h0)), (max(x, h1), y)) if q[1] - q[0] > 1e-3]
                    for a2, b2 in parts:
                        a2 = max(a2, fz)                       # ใต้ผิวพื้นห้องไม่ติด (โคนผนังบนคาน ใต้ธรณีประตู)
                        if b2 - a2 >= MIN_SEG: emit(code, uf, -d, a2, b2, fz)
    return out


def cut_doors(c):
    """ประตูที่ระนาบตัดผ่าน → วงกลมเลขแบบประตูข้างหน้าตัดด้านนอกอาคาร กลางความสูงช่อง (ต้นฉบับ ท12 A.4.01 ประตู 2 ที่ผนัง B)"""
    import math
    from plan.doors import door_no
    from sect.rooms import _plane_line
    m, V, k = c.m, c.V, c.k; r = 1.83 * k; ln = _plane_line(c); inside = _interior(m); n = 0; obst = None
    W = {w['id']: w for w in m.get('walls', [])}; OT = m.get('opening_types') or {}
    for o in m.get('openings', []):
        ty = OT.get(o.get('type')) or {}; w = W.get(o.get('wall'))
        if ty.get('kind') != 'door' or not w or len(w.get('path') or []) != 2: continue
        (ax, ay), (bx, by) = w['path'][0][:2], w['path'][1][:2]; L = math.hypot(bx - ax, by - ay)
        if L < 1e-9: continue
        hit = LineString([(ax, ay), (bx, by)]).intersection(ln)
        if hit.is_empty or hit.geom_type != 'Point': continue
        sc = math.hypot(hit.x - ax, hit.y - ay)
        if not (o['at'] - ty['w'] / 2 < sc < o['at'] + ty['w'] / 2): continue
        nx, ny = -(by - ay) / L, (bx - ax) / L; t = w.get('t', 0.1)
        if inside.contains(Point(hit.x + nx * (t / 2 + 0.3), hit.y + ny * (t / 2 + 0.3))): nx, ny = -nx, -ny     # ด้านนอก
        du = V.u(hit.x + nx, hit.y + ny) - V.u(hit.x, hit.y)
        if abs(du) < 1e-6: continue
        sg = 1 if du > 0 else -1
        z0 = w.get('bottom', 0) + (o.get('sill') if o.get('sill') is not None else (ty.get('sill') or 0))
        uh, zc = V.u(hit.x, hit.y), z0 + ty.get('h', 0) / 2
        if obst is None:                                 # + บล็อกแก้ว/ช่องลมข้างหลัง (5d แก้6: เลข 1 A.4.02 ทับบล็อกแก้ว)
            obst = unary_union([_text_obst(c)] + [f.vis for f in c.faces if f.cls.startswith('infill_') and f.cls != 'infill_door' and f.vis is not None and not f.vis.is_empty])
        cand = [(uh + s_ * (t / 2 + r + 0.05), zc) for s_ in (sg, -sg)]      # ชนตัวเลขมิติ/ข้อความ → ย้ายไปอีกด้านของหน้าตัด (ต้นฉบับ A.4.02 เลข 1 อยู่ฝั่งห้องส้วม ไม่ทับ 2.40)
        at = next((p for p in cand if not Point(p).buffer(r * 1.2).intersects(obst)), cand[0])
        c.msp.add_circle(at, r, dxfattribs={'layer': 'A-ANNO-DOOR', 'color': 9})
        c.T(door_no(o['type']), at, h=1.8 * k, layer='A-ANNO-DOOR'); n += 1
    return n


def upper(c, row_of, obst, S, H, pad):
    """ป้ายผนังข้างหลังเพิ่มในแถบที่เห็นเหนือของที่บังแถว (Earth 11 ธ.ค. 2569 5d "ยึดตามต้นฉบับ")
    ก. เขตผิวที่ถูกแผงกั้นห้องส้วมข้างหน้าแบ่งที่แถวเป็น ≥ 2 ท่อน และมีแถบต่อเนื่องเหนือแผง → 1 ป้ายกลางแถบ เหนือแผงที่ใกล้กลางแถบสุด
       (ต้นฉบับ A.4.03 เลข 2 ที่ 3.13 / 8.66 z 2.84 · A.4.01 4.44 z 2.90)
    ข. ช่องเปิดมีเลข (บล็อกแก้ว 5) ในผนังข้างหลัง → ป้ายผิวผนังเหนือช่องแต่ละช่อง กลางแถบระหว่างหลังช่องกับยอดผิว (ต้นฉบับ A.4.02 เลข 2 ที่ −3.75 / −2.61 z 2.57)
    แถบต้องสูง ≥ ป้าย + ระยะเผื่อ และไม่ทับของอื่น"""
    from elev import tags as e_tags
    from shapely.geometry import Polygon
    R = e_tags.regions(c); out = []
    rect = lambda cx, zb: sbox(cx - S / 2, zb, cx + S / 2, zb + H)
    ok = lambda r, comp: comp.buffer(1e-4).contains(r) and not r.buffer(pad).intersects(obst)
    coded = []
    for f in c.faces:
        if f.cls.startswith('infill_') and f.cls != 'infill_door' and f.vis is not None and not f.vis.is_empty:
            O = {o['id']: o for o in c.m.get('openings', []) if o.get('id')}; OT = c.m.get('opening_types') or {}
            o = O.get(f.src); r = e_tags.PAT.search(((OT.get(o['type']) or {}).get('desc') or '') if o else '')
            if r: coded.append(f.poly.bounds)
    for code, comps in sorted(R.items()):
        for comp in comps:
            u0, v0, u1, v1 = comp.bounds
            row = row_of(comp)
            # ข. เหนือช่องมีเลข
            for a, zb_, b, zt_ in coded:
                if not (u0 - 1e-6 <= a and b <= u1 + 1e-6) or not Polygon(comp.exterior).buffer(1e-4).contains(sbox(a, zb_, b, zt_)): continue
                col = comp.intersection(LineString([((a + b) / 2, zt_ + 1e-4), ((a + b) / 2, v1 + 1)]))
                g = next((g for g in getattr(col, 'geoms', [col]) if g.geom_type == 'LineString' and not g.is_empty and min(p[1] for p in g.coords) <= zt_ + 0.01), None)
                if g is None: continue
                top = max(p[1] for p in g.coords)
                if top - zt_ < H + 2 * pad: continue
                cx, z = (a + b) / 2, (zt_ + top) / 2 - H / 2
                if ok(rect(cx, z), comp): out.append((code, cx, z)); obst = obst.union(rect(cx, z).buffer(pad))
            # ก. แถวถูกแบ่งเป็นท่อน → แถบต่อเนื่องเหนือของบัง
            band = comp.intersection(sbox(u0 - 1, row, u1 + 1, row + H))
            pcs = sorted((p for p in e_tags._polys(band) if p.bounds[2] - p.bounds[0] >= S), key=lambda p: p.bounds[0])
            if len(pcs) < 2: continue
            a, b = pcs[0].bounds[0], pcs[-1].bounds[2]
            zlo = None; z = v1 - 0.01
            while z > row + H:
                seg = comp.intersection(LineString([(a - 0.01, z), (b + 0.01, z)]))
                if seg.geom_type == 'LineString' and seg.length >= b - a - 0.02: zlo = z; z -= 0.02
                else: break
            if zlo is None or v1 - zlo < H + 2 * pad: continue
            if any(t[0] == code and a <= t[1] <= b and t[2] >= zlo - 1e-6 for t in out): continue
            zb = (zlo + v1) / 2 - H / 2; mid = (a + b) / 2
            splits = sorted(((p.bounds[2] + q.bounds[0]) / 2 for p, q in zip(pcs, pcs[1:])), key=lambda x: (abs(x - mid), x))
            for cx in splits:
                if ok(rect(cx, zb), comp): out.append((code, cx, zb)); obst = obst.union(rect(cx, zb).buffer(pad)); break
    return out


def _text_obst(c, symb=True):
    """กรอบข้อความ (TEXT MTEXT ตัวเลขมิติ) + ป้าย A-ANNO-SYMB + วงกลมประตู ที่วาดแล้ว → shapely"""
    from ezdxf import bbox as zbb
    gs = []
    for e in c.msp:
        t = e.dxftype()
        ents = [v for v in e.virtual_entities() if v.dxftype() in ('TEXT', 'MTEXT')] if t == 'DIMENSION' else \
            [e] if t in ('TEXT', 'MTEXT') or (symb and t == 'INSERT' and e.dxf.layer == 'A-ANNO-SYMB') or (t == 'CIRCLE' and e.dxf.layer == 'A-ANNO-DOOR') else []
        for v in ents:
            try:
                b = zbb.extents([v], fast=True)
                if b.has_data: gs.append(sbox(b.extmin.x, b.extmin.y, b.extmax.x, b.extmax.y))
            except Exception: pass
    return unary_union(gs) if gs else Point(0, 0).buffer(0)


def _side_box(u, dirn, zb, S, H):
    """กรอบป้ายที่ยอดอยู่ที่ผิว u ชี้ไปทาง dirn (±1) ฐานป้ายที่ z = zb"""
    return sbox(min(u, u - dirn * H), zb, max(u, u - dirn * H), zb + S)


def draw(c, sheet_no, rows=None, back_row=None):
    """rows(fz, z0, z1) → [z ฐานป้าย] แถวป้ายผนังตัด (ค่าเริ่ม พื้น + 1.00) · back_row = ระยะแถวผนังหลังจากพื้น (ค่าเริ่ม 1.45)"""
    from plan.tags import wall_tag_block
    from elev import tags as e_tags
    from elev.notes import door_tags
    from sect.rooms import spans
    k = c.k; S = 0.398 * 10 * k; H = S * 0.866; pad = 0.6 * k
    sp = spans(c)
    lens = {}
    for u0, u1, *_, z in sp: lens[z] = lens.get(z, 0) + u1 - u0
    main_z = max(lens, key=lens.get) if lens else 0.0
    c.info['door_tags'] = door_tags(c, {}) + cut_doors(c)
    # ของที่ห้ามทับ: ข้อความ ป้ายที่วางแล้ว (ป้ายห้อง ป้ายฝ้า) วงกลมประตู — ไม่รวมบล็อกสุขภัณฑ์ (ทับได้ ป้ายมี wipeout)
    obst = _text_obst(c)
    todo = []; placed = []
    for code, uf, dirn, z0, z1, zt, *soft in cut_items(c, sp, main_z, rows):
        lo, hi = z0 + 0.01, z1 - S - 0.01
        ok = lambda z: not _side_box(uf, dirn, z, S, H).buffer(pad).intersects(obst)
        if hi < lo: zb = (z0 + z1) / 2 - S / 2
        else:
            zb = zt if lo <= zt <= hi else (z0 + z1) / 2 - S / 2
            zb = min(max(zb, lo), hi)
            if not ok(zb):
                st = S / 4; cand = [zb + sg * i * st for i in range(1, 40) for sg in (1, -1)]
                zb = next((z for z in cand if lo <= z <= hi and ok(z)), zb)
        if soft and soft[0]:                       # ด้านในของแผงมีเลข: ชนของอื่น (ไม่นับป้ายคู่หลังชนหลังอีกด้านของแผง) → ไม่ติด
            mate = [b for cd, uu, b in placed if cd == code and abs(uu - uf) < 0.06]
            ob2 = obst.difference(unary_union([b.buffer(pad + 1e-6) for b in mate])) if mate else obst
            if _side_box(uf, dirn, zb, S, H).buffer(pad).intersects(ob2):
                if DEBUG: print('soft drop', code, uf, zb)
                continue
        placed.append((code, uf, _side_box(uf, dirn, zb, S, H)))
        todo.append([code, uf, zb, 'L' if dirn < 0 else 'R'])
        obst = obst.union(_side_box(uf, dirn, zb, S, H).buffer(pad))
    # ผนังข้างหลัง (กติการูปด้าน) แถว = พื้นห้อง + 1.45
    def row_of(comp):
        u = (comp.bounds[0] + comp.bounds[2]) / 2
        return _floor_at(sp, u, 0, main_z) + (BACK_ROW if back_row is None else back_row)
    have = {t[0] for t in todo}
    back = e_tags.draw(c, sheet_no, row_of=row_of, extra_obst=obst, emit=False)
    have |= {t[0] for t in back if t[2] >= _floor_at(sp, t[1], 0, main_z) + 0.6}
    for code, cx, zb in back:
        if zb < _floor_at(sp, cx, 0, main_z) + 0.6 and code in have: continue     # ป้ายรอบเก็บตก (กลางผนังเตี้ย/ฐาน) ของเลขที่มีป้ายอื่นแล้ว → ไม่ติด (ต้นฉบับ ท12 A.4.02/05/06 · Earth 11 ธ.ค. 2569 5d)
        todo.append([code, cx, zb, 'up'])
        obst = obst.union(sbox(cx - S / 2 - pad, zb - pad, cx + S / 2 + pad, zb + H + pad))
    for code, cx, zb in upper(c, row_of, obst, S, H, pad):
        todo.append([code, cx, zb, 'up'])
    auto = len(todo)
    cfg = (((c.m.get('drawing') or {}).get('sect_tags') or {}).get(sheet_no)) or {}
    for code, u, z in cfg.get('remove') or []:
        hit = [t for t in todo if t[0] == str(code) and abs(t[1] - u) <= NEAR and abs(t[2] - z) <= NEAR]
        if hit: todo.remove(min(hit, key=lambda t: abs(t[1] - u) + abs(t[2] - z)))
    for a in cfg.get('add') or []:
        todo.append([str(a[0]), a[1], a[2], a[3] if len(a) > 3 else 'up'])
    c.tag_geo = []
    for code, u, zb, dn in todo:
        if dn == 'up':
            wall_tag_block(c.msp, (u, zb + H), (0, -1), code, k)
            c.tag_geo.append(sbox(u - S / 2, zb, u + S / 2, zb + H))
        else:
            sgn = -1 if dn == 'L' else 1               # ยอดชี้ −u → ตัวป้ายอยู่ทาง +u
            wall_tag_block(c.msp, (u, zb + S / 2), (-sgn, 0), code, k)
            c.tag_geo.append(_side_box(u, sgn, zb, S, H))
    c.info['sect_tags'] = dict(auto=auto, n=len(todo), tags=[f'{t[0]}{t[3][0]}@{t[1]:.2f},{t[2]:.2f}' for t in todo])
    return todo

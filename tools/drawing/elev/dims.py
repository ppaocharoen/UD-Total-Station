"""มิติย่อยบนรูปด้าน (role dims · ก้อน 4c-4 · ต้นฉบับ ท12 A.3.01–04 · Earth 10 ธ.ค. 2569 "อัตโนมัติ + ท12 แก้ให้ตรงต้นฉบับทุกเส้น")

กติกาอัตโนมัติ (งานใหม่ที่ไม่มีแบบตัวอย่าง)
- ของ = แผง/ช่องบนผิวที่ไม่เต็มผนัง: แผงมองทะลุ (บล็อกช่องลม ระแนง แผงเหล็ก) · ช่องบล็อก (บล็อกแก้ว ช่องบล็อกช่องลม) · ช่องโล่งที่มีคำ "โล่ง"
  ประตู/หน้าต่างไม่ใส่มิติ (ต้นฉบับ)
- แนวตั้ง: มิติต่อช่วง ระดับอ้างล่าง → ใต้ของ → บนของ → ระดับอ้างบน (ระดับอ้าง = levels ในโมเดลที่ใกล้ที่สุดใต้/เหนือของ)
  ห่างขอบของ 8.8 มม. ทางด้านที่ใกล้ขอบอาคาร
- แนวนอน: ขอบของทุกชิ้นบนรูปด้าน เรียงเป็นมิติต่อช่วงแถวเดียว ใต้พื้นดิน 7.6 มม. (ต้นฉบับ A.3.04)
แก้ต่อโครงการ: drawing.elev_dims = {แผ่น: {remove: [มิติ], add: [มิติ]}} · มิติ = [u1, z1, u2, z2, แนวเส้นมิติ, "h"|"v", "dot"?]
  (จุดวัด 2 จุด · แนวเส้นมิติ = z ของเส้นมิตินอน / u ของเส้นมิติตั้ง · "dot" = หัวจุดกลมที่ปลายบนเส้นกริด แบบมิติกริด)
  remove จับมิติแนวเดียวกันที่จุดวัดห่าง ≤ 0.06 ม.
"""
from shapely.geometry import box as sbox, LineString

ROLES = ('dims',)
OFF_MM = 8.8
HROW_MM = -7.6
MIN = 0.02


def features(c):
    """→ [(u0, z0, u1, z1)] ของที่ใส่มิติ"""
    fs = []
    for f in c.faces:
        if f.vis is None or f.vis.is_empty: continue
        if f.cls == 'screen' and f.detail: b = f.detail['rect']
        elif f.cls.startswith('infill_') and f.cls != 'infill_door': b = f.poly.bounds
        else: continue
        if f.vis.area < 0.2 * (b[2] - b[0]) * (b[3] - b[1]): continue
        fs.append(tuple(b))
    for _, pg, txt in getattr(c, 'open_regs', []):
        if txt and pg.bounds[3] - pg.bounds[1] >= 0.30: fs.append(pg.bounds)
    out = []
    for b in sorted(fs):
        if not any(abs(b[0] - o[0]) < MIN and abs(b[2] - o[2]) < MIN and abs(b[1] - o[1]) < MIN and abs(b[3] - o[3]) < MIN for o in out): out.append(b)
    return out


def auto(c):
    k = c.k; zs = sorted({round(L.get('z', 0), 3) for L in c.m.get('levels') or []} | {0.0})
    ux0, _, ux1, _ = c.bbox; mid = (ux0 + ux1) / 2
    out = []
    fs = features(c)
    for u0, z0, u1, z1 in fs:
        lo = max([z for z in zs if z <= z0 - MIN] or [0.0]); hi = min([z for z in zs if z >= z1 + MIN] or [z1])
        pts = []
        for z in (lo, z0, z1, hi):
            if not pts or z - pts[-1] >= MIN: pts.append(z)
        left = (u0 + u1) / 2 < mid
        uu = u0 if left else u1; base = uu + (-1 if left else 1) * OFF_MM * k
        for a, b in zip(pts, pts[1:]): out.append([uu, a, uu, b, base, 'v'])
    if fs:
        us = sorted({round(x, 3) for b in fs for x in (b[0], b[2])})
        for a, b in zip(us, us[1:]):
            if b - a >= MIN: out.append([a, 0.0, b, 0.0, HROW_MM * k, 'h'])
    return out


def _same(a, b, tol=0.06):
    if a[5] != b[5]: return False
    pa = sorted([(a[0], a[1]), (a[2], a[3])]); pb = sorted([(b[0], b[1]), (b[2], b[3])])
    return all(abs(p[0] - q[0]) <= tol and abs(p[1] - q[1]) <= tol for p, q in zip(pa, pb))


def draw(c, sheet_no, auto_fn=None, key='elev_dims'):
    """auto_fn(c) → มิติอัตโนมัติ (รูปตัด: sect/dims.auto) · key = ชื่อรายการแก้ต่อโครงการใน drawing (รูปตัด sect_dims)"""
    from .grid import dim
    auto_fn = auto_fn or auto
    ds = auto_fn(c); na = len(ds)
    cfg = (((c.m.get('drawing') or {}).get(key) or {}).get(sheet_no)) or {}
    if cfg.get('auto') is False: ds = []          # ปิดมิติอัตโนมัติทั้งแผ่น (ใช้รายการ add ตามต้นฉบับทั้งหมด)
    for r in cfg.get('remove') or []:
        hit = next((d for d in ds if _same(d, r)), None)
        if hit: ds.remove(hit)
    ds += [list(r) for r in cfg.get('add') or []]
    vals = []; made = []
    for d in ds:
        u1, z1, u2, z2, base, o = d[:6]; dot = len(d) > 6 and d[6] == 'dot'
        if (o == 'h' and u1 > u2) or (o == 'v' and z1 > z2): u1, z1, u2, z2 = u2, z2, u1, z1   # ทิศซ้าย→ขวา/ล่าง→บน: ตัวเลขอยู่เหนือ/ซ้ายเส้นเสมอ
        on_g = lambda u: dot and any(abs(u - g) < 0.01 for g, _ in getattr(c, 'grid_u', []))         # "dot": หัวจุดกลมเฉพาะปลายที่อยู่บนเส้นกริด (ต้นฉบับ 1-50CA)
        dd = dim(c, (u1, z1), (u2, z2), base, vert=(o == 'v'), dot1=on_g(u1), dot2=on_g(u2))
        vals.append(round(dd.dimension.get_measurement(), 2))
        made.append((dd.dimension, (u1, z1, u2, z2, base, o)))
    nm = 0
    for dm, g in made:
        nm += _move_narrow(c, dm, g, [x[1] for x in made], lambda d_: _obstacles(c, {d_}))
    c.info['elev_dim_moved'] = nm
    c.info[key] = dict(auto=na, n=len(ds), vals=vals, auto_defs=[[round(v, 3) if isinstance(v, float) else v for v in d] for d in auto_fn(c)])
    return ds


# ตัวเลขมิติช่วงแคบ (ต้นฉบับ ท12 A.3.01 · Earth 10 ธ.ค. 2569 ภาพ 3 + รอบ 2 "เส้นระยะที่ชี้ออกมา บางอันยังไปทับอย่างอื่น")
#   ช่วงสั้นกว่า 0.7 × ความยาวตัวเลข → ลองวาง 3 แบบตามลำดับ เลือกแบบแรกที่ไม่ทับเส้นรูป มิติอื่น ข้อความ:
#   (ก) นอกขีดปลายฝั่งว่าง บนเส้นมิติที่ต่อยาวออก (ต้นฉบับ 0.10 แถวบน)
#   (ข) เส้นชี้เยื้องเข้าหาช่วงข้างเคียงที่ยาวกว่า: กลางช่วง → เฉียงออก 3.5 มม. / ตามแนว 1.04 มม. → ขีดใต้ยาวเท่าตัวเลข · ตัวเลขห่าง 2 มม.
#   (ค) แบบ (ข) เยื้องอีกทาง · ทับทุกแบบ → เลือกแบบที่ทับน้อยสุด
NARROW_K, LEAD_OUT_MM, LEAD_ALONG_MM, TEXT_OFF_MM, OUT_GAP_MM = 0.7, 3.5, 1.04, 2.0, 1.0
LEAD_DOWN_MM = 5.6     # (ง)(จ) ต้นฉบับ A.4.05: เส้นขีดใต้ต่ำกว่าเส้นมิติ 5.6 มม. ตัวเลขอยู่ระหว่าง
IGNORE_LAYERS = ('A-GRID', 'A-ELEV-PATT', 'A-ANNO-LEVL', 'DEFPOINTS')


def _obstacles(c, skip):
    """เส้นและกรอบข้อความบนแผ่น (ยกเว้นมิติตัวเอง เส้นกริด/ระดับ ลาย) → STRtree"""
    from shapely.strtree import STRtree
    from shapely.geometry import box as sbox2
    from ezdxf import bbox as ebb, path as epath
    gs = []
    def add(e):
        t = e.dxftype()
        if e.dxf.layer in IGNORE_LAYERS or t in ('HATCH', 'WIPEOUT', 'SOLID', 'POINT'): return
        if t in ('TEXT', 'MTEXT', 'INSERT'):
            b = ebb.extents([e])
            if b.has_data: gs.append(sbox2(b.extmin.x, b.extmin.y, b.extmax.x, b.extmax.y))
            return
        try:
            pts = [(v.x, v.y) for v in epath.make_path(e).flattening(0.005)]
            if len(pts) > 1: gs.append(LineString(pts))
        except Exception: pass
    for e in c.msp:
        if e in skip: continue
        if e.dxftype() == 'DIMENSION':
            blk = e.get_geometry_block()
            if blk is not None:
                for x in blk:
                    if x.dxftype() in ('LINE', 'MTEXT', 'TEXT', 'LWPOLYLINE'): add(x)
            continue
        add(e)
    return STRtree(gs), gs


def _hits(tree, gs, geoms):
    n = 0
    for g in geoms:
        for i in tree.query(g):
            if gs[i].intersects(g): n += 1
    return n


def _move_narrow(c, dm, g, all_g, obst=None):
    from common.core import text_w
    from shapely.geometry import box as sbox2
    u1, z1, u2, z2, base, o = g; v = o == 'v'
    span = abs(z2 - z1) if v else abs(u2 - u1)
    blk = dm.get_geometry_block()
    mt = next((e for e in blk if e.dxftype() == 'MTEXT'), None)
    if mt is None: return 0
    txt = mt.plain_text(); h = mt.dxf.char_height; tw = text_w(txt, h)
    if span >= NARROW_K * tw: return 0
    a, b = sorted(((z1, z2) if v else (u1, u2)))
    mid = (a + b) / 2
    best, along = -1, 1                 # ทางเยื้อง: เข้าหาช่วงข้างเคียง (แนวเดียวกัน ต่อปลายกัน) ที่ยาวที่สุด
    nb = {1: False, -1: False}
    for q in all_g:
        if q is g or q[5] != o or abs(q[4] - base) > 1e-6: continue
        qa, qb = (q[1], q[3]) if v else (q[0], q[2]); qa, qb = min(qa, qb), max(qa, qb)
        for end, sgn in ((b, 1), (a, -1)):
            if (abs(qa - end) < 1e-3 and sgn > 0) or (abs(qb - end) < 1e-3 and sgn < 0):
                nb[sgn] = True
                if qb - qa > best: best, along = qb - qa, sgn
    k = c.k; out = -1 if v else 1                       # ด้านตัวเลข: ซ้ายของเส้นมิติตั้ง / เหนือเส้นมิตินอน
    P = (lambda t, n: (base + n, t)) if v else (lambda t, n: (t, base + n))     # (ตามแนว, ออกข้าง) → (u, z)
    def tbox(tc_along, tc_out):
        cu, cz = P(tc_along, tc_out)
        return sbox2(cu - h / 2, cz - tw / 2, cu + h / 2, cz + tw / 2) if v else sbox2(cu - tw / 2, cz - h / 2, cu + tw / 2, cz + h / 2)
    cands = []
    from . import solids as _sol
    if v and _sol.CLIP is not None and span >= 1.2 * h:   # รูปตัด: มิติตั้งช่วงแคบ ตัวเลขนอนข้างเส้นมิติ กลางช่วง (ต้นฉบับ ท12 A.4.02 0.20 ใต้อะเส · 5d แก้6) · ตัวเลขต้องสูงไม่เกินช่วง (0.05 ทางเดินคงแบบเดิม)
        for sd in (1, -1):
            cu, cz = base + sd * (tw / 2 + 0.8 * k), mid
            cands.append(('side', None, [], sbox2(cu - tw / 2, cz - h / 2, cu + tw / 2, cz + h / 2), (cu, cz)))
    for sg in (s_ for s_ in (1, -1) if not nb[s_]):     # (ก) นอกขีดปลายฝั่งที่ไม่มีมิติต่อ
        e0 = b if sg > 0 else a; t0 = e0 + sg * OUT_GAP_MM * k
        tc = (t0 + sg * tw / 2, out * (0.6 * h + 0.5 * k))
        cands.append(('out', tc, [P(e0, 0), P(t0 + sg * tw, 0)], tbox(*tc)))
    for sg in (along, -along):                            # (ข) (ค) เส้นชี้
        p1 = (mid + sg * LEAD_ALONG_MM * k, out * LEAD_OUT_MM * k); p2 = (p1[0] + sg * tw, p1[1])
        tc = (p1[0] + sg * tw / 2, p1[1] + out * TEXT_OFF_MM * k)
        cands.append(('lead', tc, [P(mid, 0), P(*p1), P(*p2)], tbox(*tc)))
    for sg in ((along, -along) if _sol.CLIP is not None else ()):   # (ง) (จ) เฉพาะรูปตัด (รูปด้าน A.3 ผ่านแล้ว ไม่เปลี่ยน) เส้นชี้ลงอีกฝั่งของเส้นมิติ (ต้นฉบับ ท12 A.4.05 0.10 ใต้ 0.50 · 5d แก้6) — ใช้เมื่อฝั่งตัวเลขทับมากกว่า
        p1 = (mid + sg * LEAD_ALONG_MM * k, -out * LEAD_DOWN_MM * k); p2 = (p1[0] + sg * tw, p1[1])
        tc = (p1[0] + sg * tw / 2, p1[1] + out * TEXT_OFF_MM * k)
        cands.append(('lead', tc, [P(mid, 0), P(*p1), P(*p2)], tbox(*tc)))
    tree, gs = obst(dm)
    scored = []
    for i, (kind, tc, pl, tb, *_) in enumerate(cands):
        geo = [tb, LineString(pl[1:] if kind == 'lead' else pl).buffer(0.2 * k) if kind == 'lead' else tb]
        scored.append((_hits(tree, gs, geo), i))
    _, bi = min(scored)
    kind, tc, pl, tb, *xy = cands[bi]
    col = c.doc.dimstyles.get(dm.dxf.dimstyle).dxf.get('dimclrd', 0) or 0
    for p, q in zip(pl, pl[1:]): blk.add_line(p, q, dxfattribs={'layer': '0', 'color': col})
    cu, cz = xy[0] if kind == 'side' else P(*tc)
    if kind == 'side': mt.dxf.rotation = 0
    mt.dxf.insert = (cu, cz, 0); mt.dxf.attachment_point = 5
    dm.dxf.text_midpoint = (cu, cz, 0)
    return 1

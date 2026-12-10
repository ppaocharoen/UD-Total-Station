"""ป้ายวัสดุผนังบนรูปด้าน (role wall_tag · ก้อน 4c-1 · ต้นฉบับ ท12 A.3.01–04 · Earth 10 ธ.ค. 2569)

บล็อก UD-WALL-TAG เดียวกับแปลน (กว้าง 0.398 สูง 0.344 ที่ 1:100) ยอดชี้ขึ้น เลขตั้งตรง · เลเยอร์ A-ANNO-SYMB
เลขวัสดุมาจาก
- ผิวผนังรายด้าน finishes[kind wall].tag — เฉพาะส่วนที่มองเห็น (patterns.finish_regions)
- แผงที่มีเลขในหมายเหตุ/เครื่องหมายผนัง "(n)" (บล็อกช่องลม 3 · ระแนง 7) — กรอบแผง
- ช่องเปิดที่มีเลขใน desc ของชนิด "(n)" (บล็อกแก้ว 5 · ช่องบล็อกช่องลม 3) — กรอบช่อง
กติกาวาง (Earth 10 ธ.ค. 2569 "กติกาอัตโนมัติ + ท12 ปรับให้ตรงต้นฉบับ")
1. เขต = ส่วนที่เห็นของผิวรายการเดียว (finish / แผง / ช่อง) ท่อนที่ห่าง ≤ 3 ซม. รวมกัน → ป้ายละ 1 ตัว (ไม่รวมข้ามรายการ)
2. เขตที่ผ่านแถว +1.50 (ฐานสามเหลี่ยม สูงจากพื้นดิน · ต้นฉบับวางแถวนี้ทุกด้าน): วางกึ่งกลางท่อนที่กว้างสุดของแถว
   ช่องเปิด/ช่องโล่งในผิวแบ่งแถวเป็นหลายท่อน → ท่อนละป้าย (ต้นฉบับ A.3.04 ผนังระหว่างบล็อกแก้ว)
3. กึ่งกลางแถวมีของบัง (กระจกเงา ป้ายสัญลักษณ์ เคาน์เตอร์ + 0.30 เหนือแผ่น สุขภัณฑ์ ประตู ป้ายอื่น): วางเหนือและใต้ของชิ้นนั้น
   กลางช่องว่างแต่ละด้าน (ต้นฉบับ: เสาอิฐโชว์ลายที่มีป้ายห้องน้ำ · ผนังหลังกระจกเงา/ใต้เคาน์เตอร์) — ไม่มีที่ → เลื่อนตามแถว
4. เขตที่ไม่ผ่านแถว (แถบระแนง คันทางลาด): กลางเขต (เขตเตี้ยกว่าป้ายวางทับได้ · ป้ายมี wipeout)
แก้ต่อโครงการ: drawing.elev_tags = {แผ่น: {remove: [[เลข, u, z]], add: [[เลข, u, z]]}} — u = กลางป้าย z = ฐานป้าย (ม.)
  remove จับป้ายเลขเดียวกันที่กลางห่าง ≤ 0.30 ม.
"""
import re
from shapely.geometry import box as sbox, LineString
from shapely.ops import unary_union

ROLES = ('wall_tag',)
ROW = 1.50
MERGE = 0.03
MIN_A = 0.01
PAD_MM = 0.6
PAT = re.compile(r'\((\d{1,2})\)')
OBST_LAYERS = ('A-ELEV-FIXT', 'A-ELEV-SIGN', 'A-ANNO-SPEC')
OBST_CLS = ('mirror', 'counter', 'infill_door', 'door')
ABOVE_COUNTER = 0.30


def _polys(g):
    if g is None or g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [p for p in getattr(g, 'geoms', []) if p.geom_type == 'Polygon']


def _code_wall(w):
    if not w: return None
    r = PAT.search(w.get('note') or '') or (PAT.fullmatch(f"({w.get('mark')})") if w.get('mark') else None)
    return r.group(1) if r else None


def stacked(m, cut=1.2):
    """ผนังเตี้ย (ยอดต่ำกว่าระนาบตัดแปลน) ที่มีผนัง/แผงอื่นตั้งบนแนวเดียวกัน (ฐานก่อใต้บล็อกช่องลม/แผงเหล็ก) — ไม่ติดป้าย (เหมือนแปลน · ต้นฉบับ ท12)"""
    out = set()
    ws = [w for w in m.get('walls', []) if len(w.get('path') or []) > 1]
    for w in ws:
        if w['top'] >= cut: continue
        lw = LineString(w['path'])
        for v in ws:
            if v is not w and abs(v['bottom'] - w['top']) < 0.02 and LineString(v['path']).buffer(0.06).contains(lw): out.add(w['id']); break
    return out


def through(c):
    """ช่องที่มองทะลุ → [(รูปหลายเหลี่ยม, ความลึกของช่อง)] — ผิวที่ลึกกว่าช่องและเห็นผ่านช่องไม่ติดป้าย (ต้นฉบับ ท12)
    ช่องโล่ง (openmark) · ช่องเปิดทุกชนิดในผนัง (ประตู ซุ้ม ช่องบล็อก) · กรอบแผงมองทะลุ"""
    import math
    m, V = c.m, c.V; out = [(pg, -1e9) for _, pg, _ in getattr(c, 'open_regs', [])]
    W = {w['id']: w for w in m.get('walls', [])}; OT = m.get('opening_types') or {}
    for o in m.get('openings', []):
        w = W.get(o.get('wall')); ty = OT.get(o.get('type')) or {}
        if not w or len(w.get('path') or []) < 2 or not ty.get('w'): continue
        ln = LineString(w['path']); a = ln.interpolate(max(o['at'] - ty['w'] / 2, 0)); b = ln.interpolate(min(o['at'] + ty['w'] / 2, ln.length))
        z0 = w.get('bottom', 0) + (o.get('sill') if o.get('sill') is not None else (ty.get('sill') or 0)); z1 = z0 + ty.get('h', 0)
        ua, ub = sorted((V.u(a.x, a.y), V.u(b.x, b.y)))
        if ub - ua < 1e-3: continue
        d = min(V.d(a.x, a.y), V.d(b.x, b.y)) - w.get('t', 0.1) / 2
        from . import solids
        if solids.CLIP is not None and d + w.get('t', 0.1) < solids.CLIP[2] - 1e-6: continue     # รูปตัด: ช่องที่อยู่หน้าระนาบตัด (ถูกตัดทิ้ง) ไม่ใช่ช่องมองทะลุ
        out.append((sbox(ua, z0, ub, z1), d + w.get('t', 0.1)))
    for f in c.faces:
        if f.cls == 'screen' and f.detail: out.append((sbox(*f.detail['rect']), f.d))
    return out


def regions(c):
    """→ {เลข: [shapely]} ส่วนที่มองเห็นบนรูปด้านนี้ · 1 เขตต่อผิวรายการเดียว (finish / แผง / ช่อง) — ไม่รวมข้ามรายการ
    (ผิวปลายผนังแคบ ๆ ต่อผิวหน้าหลายชิ้นเป็นผืนเดียว แต่ต้นฉบับติดป้ายแยกตามชิ้น)"""
    from .patterns import finish_regions
    m = c.m; by = {}
    W = {w['id']: w for w in m.get('walls', [])}
    base = stacked(m, c.P.cut)
    TH = through(c)
    def cut(reg, d):
        hs = [pg for pg, dd in TH if dd < d - 0.01]
        return reg.difference(unary_union(hs)) if hs else reg
    for fin, reg, _, _, d in finish_regions(c):
        if fin.get('tag') and fin.get('wall') not in base: by.setdefault((str(fin['tag']), fin['id']), []).append(cut(reg, d))
    O = {o['id']: o for o in m.get('openings', []) if o.get('id')}
    OT = m.get('opening_types') or {}
    holes = {}
    for f in c.faces:
        if f.screen == 'hole' and f.vis is not None and not f.vis.is_empty: holes.setdefault(f.src, []).append(f.vis)
    for f in c.faces:
        if f.vis is None or f.vis.is_empty: continue
        if f.cls == 'screen' and f.detail:
            code = _code_wall(W.get(f.src))
            if not code and f.src in O:                # ช่องบล็อกช่องลมในผนัง (VB1) = แผงของช่องเปิด
                r = PAT.search((OT.get(O[f.src]['type']) or {}).get('desc') or ''); code = r.group(1) if r else None
            if not code: continue
            v = unary_union([f.vis] + holes.get(f.src, []))
            by.setdefault((code, f.src), []).append(cut(sbox(*f.detail['rect']).intersection(v.envelope), f.d))
        elif f.cls.startswith('infill_') and f.cls != 'infill_door':
            o = O.get(f.src); ty = OT.get(o['type']) if o else None
            r = PAT.search((ty or {}).get('desc') or '')
            if r: by.setdefault((r.group(1), f.src), []).append(cut(f.vis.envelope, f.d))
    out = {}
    for (code, _), regs in by.items():
        u = unary_union([r.buffer(MERGE, join_style=2) for r in regs]).buffer(-MERGE, join_style=2)
        out.setdefault(code, []).extend(p for p in _polys(u) if p.area >= MIN_A)
    return out


def obstacles(c):
    from ezdxf import bbox as zbb
    gs = [f.vis for f in c.faces if f.cls in OBST_CLS and f.vis is not None and not f.vis.is_empty]
    for f in c.faces:                         # เหนือแผ่นเคาน์เตอร์ (ที่ตั้งอ่าง/ก๊อก) — ไม่ขึ้นกับว่ามีบล็อกสุขภัณฑ์หรือไม่
        if f.cls == 'counter' and f.vis is not None and not f.vis.is_empty:
            u0, _, u1, v1 = f.vis.bounds; gs.append(sbox(u0, v1, u1, v1 + ABOVE_COUNTER))
    for e in c.msp.query('*'):
        if e.dxf.layer not in OBST_LAYERS: continue
        try:
            b = zbb.extents([e], fast=True)
            if b.has_data: gs.append(sbox(b.extmin.x, b.extmin.y, b.extmax.x, b.extmax.y))
        except Exception: pass
    return unary_union(gs) if gs else sbox(0, 0, 0, 0).buffer(0)


def place(comp, obst, S, H, pad, last=False, gaps=None, ROW=ROW):
    """→ [(u กลาง, z ฐาน)] ตามกติกา 2–4
    รูในเขต: ช่องเปิด/ช่องโล่ง (gaps) = เว้นจริง แบ่งแถวเป็นท่อน · ของที่อยู่หน้าผิว (กระจกเงา ป้าย) = ของบัง"""
    from shapely.geometry import Polygon
    fill = Polygon(comp.exterior)
    hole = fill.difference(comp)
    if not hole.is_empty:
        gp = hole.intersection(gaps) if gaps is not None and not gaps.is_empty else Polygon()
        ob = hole.difference(gp) if not gp.is_empty else hole
        if not ob.is_empty: obst = unary_union([obst, ob])
        comp = fill.difference(gp) if not gp.is_empty else fill
        if comp.geom_type != 'Polygon': comp = max(_polys(comp), key=lambda p: p.area)
    else: comp = fill
    rect = lambda cx, zb: sbox(cx - S / 2, zb, cx + S / 2, zb + H)
    inside = comp.buffer(1e-4)
    ok = lambda r, strict=True: (inside.contains(r) if strict else True) and not r.intersects(obst)
    u0, v0, u1, v1 = comp.bounds
    band = comp.intersection(sbox(u0 - 1, ROW, u1 + 1, ROW + H))
    pieces = [p for p in _polys(band) if p.bounds[2] - p.bounds[0] >= S + 2 * pad]
    if pieces and v0 <= ROW + 1e-6 and v1 >= ROW + H - 1e-6:
        if len(pieces) > 1:                                   # ช่องเปิดแบ่งแถว → ท่อนละป้าย (ต้นฉบับ A.3.04 ผนังระหว่างบล็อกแก้ว)
            res = []
            for pc in pieces:
                x = (pc.bounds[0] + pc.bounds[2]) / 2
                if ok(rect(x, ROW)): res.append((x, ROW))
            if res: return res
        pc = max(pieces, key=lambda p: p.bounds[2] - p.bounds[0])
        a, b = pc.bounds[0], pc.bounds[2]; cx = (a + b) / 2
        if ok(rect(cx, ROW)): return [(cx, ROW)]
        # ของบังกลางแถว → เหนือ/ใต้ของชิ้นนั้น
        col = comp.intersection(LineString([(cx, v0 - 1), (cx, v1 + 1)]))
        seg = next((g for g in ([col] if col.geom_type == 'LineString' else list(getattr(col, 'geoms', [])))
                    if g.geom_type == 'LineString' and min(g.coords[0][1], g.coords[-1][1]) <= ROW + H / 2 <= max(g.coords[0][1], g.coords[-1][1])), None)
        if seg is not None:
            lo, hi = sorted((seg.coords[0][1], seg.coords[-1][1]))
            blk = [p for p in _polys(obst.intersection(sbox(cx - S / 2, lo, cx + S / 2, hi))) if p.intersects(rect(cx, ROW))]
            if blk:
                blo = min(p.bounds[1] for p in blk); bhi = max(p.bounds[3] for p in blk)
                strip = obst.intersection(sbox(cx - S / 2, lo, cx + S / 2, hi))
                res = []
                for za, zb_ in ((bhi, hi), (lo, blo)):           # เหนือ แล้ว ใต้
                    # ช่องว่างต่อจากชิ้นที่บัง ถึงของชิ้นถัดไป
                    others = [p for p in _polys(strip) if (p.bounds[1] >= za - 1e-6 and p.bounds[3] <= zb_ + 1e-6)]
                    if za == bhi: zb_ = min([zb_] + [p.bounds[1] for p in others if p.bounds[1] > za + 1e-6])
                    else: za = max([za] + [p.bounds[3] for p in others if p.bounds[3] < zb_ - 1e-6])
                    if zb_ - za >= H + 2 * pad:
                        z = (za + zb_) / 2 - H / 2
                        if ok(rect(cx, z)): res.append((cx, z))
                if res: return res
        # เลื่อนตามแถว
        st = S / 4; n = int((b - a) / st) + 1
        for i in range(1, n):
            for s in (1, -1):
                x = cx + s * i * st
                if a + S / 2 <= x <= b - S / 2 and ok(rect(x, ROW)): return [(x, ROW)]
    cx, cz = (u0 + u1) / 2, (v0 + v1) / 2
    if v1 - v0 >= H and u1 - u0 >= S + 2 * pad and ok(rect(cx, cz - H / 2)): return [(cx, cz - H / 2)]
    if last and ok(rect(cx, cz - H / 2), strict=False): return [(cx, cz - H / 2)]
    return []


def draw(c, sheet_no, row_of=None, extra_obst=None, emit=True):
    """row_of(comp) → z ฐานแถว (รูปตัด: พื้นห้อง + 1.45 · ค่าเริ่ม ROW 1.50 จากพื้นดิน = รูปด้าน)
    emit=False (รูปตัด): คืนรายการอัตโนมัติ [เลข, u กลาง, z ฐาน] ไม่เขียน ไม่ใช้ drawing.elev_tags — sect/tags รวมกับป้ายผนังตัดแล้วเขียนเอง"""
    from plan.tags import wall_tag_block
    k = c.k; S = 0.398 * 10 * k; H = S * 0.866; pad = PAD_MM * k
    obst = obstacles(c)
    if extra_obst is not None and not extra_obst.is_empty: obst = unary_union([obst, extra_obst])
    todo = []
    R = regions(c)
    gaps = unary_union([pg for pg, _ in through(c)])
    for last in (False, True):            # รอบ 2: เลขที่ยังไม่มีป้ายเลย วางกลางเขตใหญ่สุดแม้เขตเตี้ยกว่าป้าย (คันทางลาด 6)
        for code, comps in sorted(R.items()):
            if last and any(t[0] == code for t in todo): continue
            for comp in sorted(comps, key=lambda p: -p.area if last else p.bounds[0]):
                got = place(comp, obst, S, H, pad, last, gaps, **({'ROW': row_of(comp)} if row_of else {}))
                for cx, zb in got:
                    todo.append([code, cx, zb])
                    obst = unary_union([obst, sbox(cx - S / 2 - pad, zb - pad, cx + S / 2 + pad, zb + H + pad)])
                if last and got: break
    if not emit: return todo
    auto = len(todo)
    cfg = (((c.m.get('drawing') or {}).get('elev_tags') or {}).get(sheet_no)) or {}
    for code, u, z in cfg.get('remove') or []:
        hit = [t for t in todo if t[0] == str(code) and abs(t[1] - u) <= 0.30 and abs(t[2] - z) <= 0.30]
        if hit: todo.remove(min(hit, key=lambda t: abs(t[1] - u) + abs(t[2] - z)))
    for code, u, z in cfg.get('add') or []: todo.append([str(code), u, z])
    c.tag_geo = []
    for code, cx, zb in todo:
        wall_tag_block(c.msp, (cx, zb + H), (0, -1), code, k)
        c.tag_geo.append(sbox(cx - S / 2, zb, cx + S / 2, zb + H))
    c.info['elev_tags'] = dict(auto=auto, n=len(todo), tags=[f'{t[0]}@{t[1]:.2f},{t[2]:.2f}' for t in todo])
    return todo

"""คำอธิบายรูปตัดแบบขยายห้องเดียว (A.6.02 รูปตัด X/Y · ต้นฉบับ ท12 PDF หน้า 18 · Earth 13 ธ.ค. 2569)

ทำในพิกัดรูปตัด (u, z) ก่อนย้ายลงแผ่น · มาตราส่วน 1:25 · ระยะบนกระดาษเป็น มม. (× k)
ของในห้อง = สุขภัณฑ์ (mep.plumbing.fixtures) + ราวจับ/กระจก (finishes "(RAL.x)" "(M.x)") ที่อยู่หลังระนาบตัดทั้งชิ้น
  (ชิ้นที่ระนาบตัดผ่าน = ถูกตัด ไม่ติดรหัส ไม่วัด · ต้นฉบับรูปตัด X ไม่มี RAL.4)

1. รหัสสุขภัณฑ์ (labels): ข้อความ 2.8 มม. สี 4 กลาง · ตำแหน่งตามชนิด (ต้นฉบับ) แล้วเลื่อนหลบข้อความที่วางแล้ว
   WC กลางบล็อก พื้น+0.53 · CS เหนือหัวฉีด · LAV ใต้ขอบอ่าง · K ขวาบนก๊อก · RAL เหนือท่อบน (ราวตั้ง = ขวาบน)
   กระจกเห็นหน้า = รหัสเหนือขอบล่าง + "MIRROR" กลางบาน · เห็นสัน = รหัสข้างสันฝั่งห้อง กลางความสูง
2. มิติล่าง (ใต้ท้องคาน z0): แถวย่อยอ่าง ±(ถึงจุดข้างเคียง) 6.6 มม. · แถวจุด 11.1 · ผิว–ผิว 17.2 · กริด–กริด 22.8 + หัวกริด
   - แถวจุด = จุดบนผนังที่มอง (detail.disroom.wall_points ด้านเดียวกับแปลน) เฉพาะผนังที่มีสุขภัณฑ์ (ราวอย่างเดียว ไม่ทำ · ต้นฉบับ Y)
   - กริดในห้อง → ลูกโซ่ ผิว–กริด–ผิว ที่แถวผิว + ผิว–ผิว ที่แถวกริด (ต้นฉบับ Y 0.50/1.50 + 2.00)
   - เส้นกริด CENTER2 ผ่านรูปตัดจากใต้แถวกริด ถึงยอดผนัง + 9.7 มม.
3. มิติความสูง (นอกผิวนอกผนังตัด เริ่ม 7 มม. ห่างคอลัมน์ละ 4 มม.) แยกซ้าย/ขวาตามตำแหน่งของ (กลางห้องพอดี = ฝั่งที่มีอ่าง)
   - คอลัมน์ใน: ของรายชิ้นวัดจากพื้น (หัวฉีด · ท่อบนของราวนอน) ไม่ซ้ำค่ากันและไม่ซ้ำจุดในลูกโซ่
   - ลูกโซ่ (ฝั่งอ่าง): พื้น → ขอบอ่าง → ล่างกระจก → บนกระจก → ยอดผนัง (Earth 13 ธ.ค. 2569: ต่อถึงยอดผนังทั้ง 2 รูป)
   - รวม พื้น → ยอดผนัง: ฝั่งที่ไม่มีลูกโซ่ และผนังตัดทึบตลอดความสูง (ต้นฉบับ X ซ้าย 3.05 · Y ซ้ายมีประตู/ระแนง ไม่ใส่)
   - กระจกเห็นหน้า: ความกว้างเหนือขอบบน 6.9 มม. · แผงมีเลข (ระแนง) ในผนังตัด: บนยอดผนัง 9.7 มม. ผิวนอก–ปลายแผง–ผิวใน
     + ความสูงแผงข้างปลายแผง 12.3 มม.
"""
import math
from shapely.geometry import box as sbox, Point, LineString
from shapely.ops import unary_union
from common.core import text_w, add_attr

H_MM = 2.8                       # ความสูงรหัส (ต้นฉบับ MTEXT 0.07 ที่ 1:25)
MIRROR_MM = 2.0
LAB_C = 4
ROW_MM = dict(sub=6.6, main=11.1, face=17.2, grid=22.8)
GRID_TAG_MM = 24.5
GRID_TOP_MM = 9.7
COL0_MM, COL_STEP_MM = 7.0, 4.0
MIRROR_W_MM = 6.9
PANEL_TOP_MM, PANEL_H_MM = 9.7, 12.3
WC_Z = 0.53
WC_Z_SIDE = 0.31                 # มองข้าง: บนตัวโถ (ต้นฉบับ Y 0.559)
import os
DEBUG = bool(os.environ.get('SA_DEBUG'))


def _ahead(sec, x, y):
    """ระยะจากระนาบตัดไปทางที่มอง (> 0 = เห็น)"""
    lx, ly = sec['look']
    return ((x - sec['at']) * lx) if sec['axis'] == 'x' else ((y - sec['at']) * ly)


def visible_items(c, sec, inner):
    """→ [dict(code, kind, u, z, pts)] ของในห้องที่อยู่หลังระนาบทั้งชิ้น"""
    from detail.fixplan import items
    V = c.V; x0, y0, x1, y1 = inner
    inb = lambda x, y: x0 - 0.06 <= x <= x1 + 0.06 and y0 - 0.06 <= y <= y1 + 0.06
    out = []
    for it in items(c.m):
        for f in it.get('fx', []):
            x, y, z = f['xyz']
            if inb(x, y) and _ahead(sec, x, y) > 0.02:
                out.append(dict(code=it['code'], kind=it['kind'], mount=it.get('mount'), id=f.get('id'), u=V.u(x, y), z=z, rot=f.get('rot'), pts=[(V.u(x, y), z)]))
        fin = it.get('fin')
        if not fin: continue
        for pc in fin.get('place', []):
            if pc.get('shape') == 'panel':
                x, y, z = pc['xyz']
                if not inb(x, y) or _ahead(sec, x, y) <= 0.02: continue
                n = (math.cos(math.radians(pc.get('rot', 0))), math.sin(math.radians(pc.get('rot', 0))))
                face = abs(n[0] * V.lx + n[1] * V.ly) > 0.7
                w, h = pc.get('w', 0.8), pc.get('h', 1.0)
                u = V.u(x, y)
                out.append(dict(code=it['code'], kind=it['kind'], u=u, z=z, face=face, w=w, h=h,
                                pts=[(u - w / 2, z - h / 2), (u + w / 2, z + h / 2)] if face else [(u, z - h / 2), (u, z + h / 2)]))
            for seg in pc.get('segs', []):
                if not all(inb(q[0], q[1]) for q in seg) or min(_ahead(sec, q[0], q[1]) for q in seg) <= 0.0: continue
                pts = [(V.u(q[0], q[1]), q[2]) for q in seg]
                hz = [q[2] for a_, q in zip(seg, seg[1:]) if abs(a_[2] - q[2]) < 1e-3 and math.dist(a_[:2], q[:2]) > 0.05 for _ in (0,)]
                out.append(dict(code=it['code'], kind=it['kind'], one=(fin.get('qty') or 1) == 1, pts=pts, hz=hz, u=sum(p[0] for p in pts) / len(pts), z=max(p[1] for p in pts)))
    # ราวจับหลายท่อนของรหัสเดียวกันที่ต่อกัน → ชิ้นเดียว
    rails, rest = [r for r in out if r['kind'] == 'rail'], [r for r in out if r['kind'] != 'rail']
    merged = []
    for r in rails:
        m_ = next((q for q in merged if q['code'] == r['code'] and r['one'] and any(math.dist(a, b) < 0.02 for a in q['pts'] for b in r['pts'])), None)
        if m_: m_['pts'] += r['pts']; m_['hz'] += r['hz']; m_['z'] = max(m_['z'], r['z']); m_['u'] = sum(p[0] for p in m_['pts']) / len(m_['pts'])
        else: merged.append(dict(r))
    return rest + merged


def _block_bb(c, u, z, tol=0.02):
    """bbox บล็อกสุขภัณฑ์ที่วางที่ (u, z) (A-ELEV-FIXT)"""
    from ezdxf import bbox as zbb
    for e in c.msp.query('INSERT[layer=="A-ELEV-FIXT"]'):
        p = e.dxf.insert
        if abs(p.x - u) < tol and abs(p.y - z) < tol:
            b = zbb.extents([e], fast=True)
            if b.has_data: return (b.extmin.x, b.extmin.y, b.extmax.x, b.extmax.y)
    return None


def labels(c, its, floor_z):
    from common.sections import text_boxes
    k = c.k; h = H_MM * k; pad = 0.6 * k
    used = [text_boxes(c.msp, k)] if True else []
    obst = unary_union([b for b in used if b is not None and not b.is_empty]) if used else Point(0, 0).buffer(0)
    placed = []

    def box(p, t, hh=h):
        w = text_w(t, hh) * 0.9
        return sbox(p[0] - w / 2 - pad, p[1] - hh / 2 - pad, p[0] + w / 2 + pad, p[1] + hh / 2 + pad)

    def put(t, cands, hh=h, color=LAB_C):
        free = lambda p: not box(p, t, hh).intersects(obst) and not any(box(p, t, hh).intersects(q) for q in placed)
        if DEBUG: print('put', t, [(round(q[0],2), round(q[1],2), box(q, t, hh).intersects(obst), [i for i, b in enumerate(placed) if box(q, t, hh).intersects(b)]) for q in cands], obst.bounds if not obst.is_empty else None)
        p = next((q for q in cands if free(q)), None)
        if p is None:
            base = cands[0]
            p = next((q for q in ((base[0] + r * math.cos(a), base[1] + r * math.sin(a)) for r in (0.08, 0.14, 0.20, 0.28) for a in [i * math.pi / 6 for i in range(12)]) if free(q)), base)
        placed.append(box(p, t, hh))
        e = c.T(t, p, h=hh, layer='A-ANNO-TEXT', align='MIDDLE_CENTER'); e.dxf.color = color
        try: e.dxf.width = 0.9
        except Exception: pass
        return p

    order = {'mirror': 0, 'wc': 1, 'lavatory': 2, 'spray': 3, 'faucet': 4, 'rail': 5}
    seen = set(); n = 0
    for it in sorted(its, key=lambda r: (order.get(r['kind'], 9), r['u'])):
        kd, t = it['kind'], it['code']; u, z = it['u'], it['z']
        fd = next((d for d in getattr(c, 'fx_drawn', []) if d['id'] == it.get('id')), None) if it.get('id') else None
        bb = fd['bb'] if fd else None
        if kd in ('wc', 'spray', 'lavatory', 'faucet', 'urinal') and bb is None:                # ไม่ได้เขียน = ถูกบังทั้งชิ้น (CS หลังโถส้วมในรูปตัด Y)
            it['hidden'] = True; continue
        side = bool(fd and fd['side'])                                                          # มองข้าง
        if kd == 'wc':
            cu = (bb[0] + bb[2]) / 2 if bb else u; zw = floor_z + (WC_Z_SIDE if side else WC_Z)
            put(t, [(cu, zw), (cu, zw + 0.08), (cu, zw - 0.08)])
        elif kd == 'spray':
            top = bb[3] if bb else z
            put(t, [(u, top + 0.08), (u + 0.12, top + 0.08), (u, top + 0.16)])
        elif kd == 'lavatory':
            cu = (bb[0] + bb[2]) / 2 if bb else u
            put(t, [(cu, z - 0.08), (cu, z - 0.14), (cu - 0.1, z - 0.08)])
        elif kd == 'faucet':
            if it.get('mount') == 'wall': continue
            top = bb[3] if bb else z + 0.15; r_ = bb[2] if bb else u + 0.05; l_ = bb[0] if bb else u - 0.05
            tw = text_w(t, h) * 0.9
            cand = [(r_ + tw / 2 + 0.03, top - h), ((l_ + r_) / 2, top + 0.08), (l_ - tw / 2 - 0.03, top - h / 2)]
            put(t, [cand[1], cand[2], cand[0]] if side else cand)
        elif kd == 'mirror':
            if it.get('face'):
                put(t, [(u, z - it['h'] / 2 + 0.16)])
                put('MIRROR', [(u, z)], hh=MIRROR_MM * k, color=15)
            else:
                mu = (c.ui[0] + c.ui[1]) / 2; sg = -1 if u > mu else 1
                tw = text_w(t, h) * 0.9
                put(t, [(u + sg * (tw / 2 + 0.06), z), (u + sg * (tw / 2 + 0.06), z + 0.1)])
        elif kd == 'rail':
            us = [p[0] for p in it['pts']]; zs = [p[1] for p in it['pts']]
            ztop = max(zs); tw = text_w(t, h) * 0.9
            near_wall = min(abs(u - c.ui[0]), abs(u - c.ui[1])) < 0.12
            vert = max(us) - min(us) < 0.05 and max(zs) - min(zs) > 0.25 and near_wall      # ราวตั้งชิดผนังตัด (RAL.1 รูปตัด X): ข้างยอด ฝั่งห้อง
            if vert:
                sg = 1 if u < (c.ui[0] + c.ui[1]) / 2 else -1
                cand = [(u + sg * (tw / 2 + 0.1), ztop + 0.06), (u, ztop + 0.06 + h / 2), (u - sg * (tw / 2 + 0.1), ztop + 0.06)]
            else:
                cu = (min(us) + max(us)) / 2
                cand = [(cu, ztop + 0.06 + h / 2), (cu - 0.15, ztop + 0.06 + h / 2), (cu + 0.15, ztop + 0.06 + h / 2),
                        (min(us) - tw / 2 - 0.06, ztop), (max(us) + tw / 2 + 0.06, ztop), (cu, min(zs) - 0.06 - h / 2)]
            put(t, cand)
        else: continue
        n += 1
    c.lab_geo = placed
    return n


# ---------------- มิติ ----------------
def _hdim(c, a, b, zline, dot_a=False, dot_b=False, za=None, zb=None):
    from elev.grid import dim
    return dim(c, (a, zline if za is None else za), (b, zline if zb is None else zb), zline, dot1=dot_a, dot2=dot_b)


def _vchain(c, ucol, zs, uext=None, dots=()):
    from elev.grid import dim
    zs = sorted(set(round(z, 3) for z in zs)); n = 0
    for a, b in zip(zs, zs[1:]):
        if b - a < 1e-3: continue
        p = uext if uext is not None else ucol
        dim(c, (p, a), (p, b), ucol, vert=True, dot1=a in dots, dot2=b in dots); n += 1
    return n


def dims(c, det, sec, its, inner, floor_z, wall_top, plan_pts, fx_side=None):
    """มิติรูปตัด (ดูหัวไฟล์) → จำนวนมิติ"""
    from elev.grid import tag
    k = c.k; z0 = c.win[1]; uo0, uo1 = c.uo; ui0, ui1 = c.ui; n = 0
    V = c.V; fx_side = fx_side or {}
    # ด้านผนังที่มอง (ด้านแปลนเดียวกับ wall_points)
    lx, ly = sec['look']
    side = 'top' if ly > 0.5 else 'bottom' if ly < -0.5 else 'right' if lx > 0.5 else 'left'
    main, sub = plan_pts.get(side, ([], []))
    has_fx = bool(sub) or bool(fx_side.get(side))           # ผนังที่มองมีสุขภัณฑ์ (ราวอย่างเดียว ไม่ทำแถวจุด · ต้นฉบับ Y)
    tf = lambda v: V.u(v, 0) if side in ('top', 'bottom') else V.u(0, v)          # ค่าแปลน (x หรือ y) → u
    main = sorted(tf(v) for v in main); sub = sorted(tf(v) for v in sub)
    zr = {kk: z0 - mm * k for kk, mm in ROW_MM.items()}
    gs = [(V.u(g['coord'], 0) if side in ('top', 'bottom') else V.u(0, g['coord']), g['name'])
          for g in c.m.get('grids', []) if (g['axis'] == 'X') == (side in ('top', 'bottom'))]
    gs = sorted((u, nm) for u, nm in gs if c.win[0] - 1e-3 <= u <= c.win[2] + 1e-3)
    zfx = floor_z
    if has_fx and (main or sub):
        ml = [ui0] + main + [ui1]
        if sub:
            for v in sub:
                a = max([p for p in ml if p < v - 1e-3], default=ui0); b = min([p for p in ml if p > v + 1e-3], default=ui1)
                n += _hdim(c, a, v, zr['sub'], dot_a=a in main, dot_b=True, za=zr['sub'], zb=zfx) is not None
                n += _hdim(c, v, b, zr['sub'], dot_a=True, dot_b=b in main, za=zfx, zb=zr['sub']) is not None
        pts = sorted(set(ml + sub))
        pts = sorted(set(ml))
        for a, b in zip(pts, pts[1:]):
            n += _hdim(c, a, b, zr['main'], dot_a=a in main, dot_b=b in main, za=(z0 if a in (ui0, ui1) else zfx), zb=(z0 if b in (ui0, ui1) else zfx)) is not None
    inside_g = [u for u, _ in gs if ui0 + 1e-3 < u < ui1 - 1e-3]
    if inside_g:
        pts = sorted([ui0, ui1] + inside_g)
        for a, b in zip(pts, pts[1:]):
            n += _hdim(c, a, b, zr['face'], dot_a=a in inside_g, dot_b=b in inside_g, za=z0, zb=z0) is not None
        n += _hdim(c, ui0, ui1, zr['grid'], za=z0, zb=z0) is not None
    else:
        n += _hdim(c, ui0, ui1, zr['face'], za=z0, zb=z0) is not None
        if len(gs) > 1:
            for (a, _), (b, _) in zip(gs, gs[1:]): n += _hdim(c, a, b, zr['grid'], dot_a=True, dot_b=True, za=z0, zb=z0) is not None
    # เส้นกริด + หัวกริด
    for u, nm in gs:
        c.msp.add_lwpolyline([(u, zr['grid'] + 0.9 * k), (u, wall_top + GRID_TOP_MM * k)], dxfattribs={'layer': 'A-GRID'})
        tag(c, nm, (u, z0 - GRID_TAG_MM * k))
    # ---- ความสูง ----
    mu = (ui0 + ui1) / 2
    lav = [it for it in its if it['kind'] == 'lavatory']
    mir = [it for it in its if it['kind'] == 'mirror']
    chain_side = None
    if lav: chain_side = 1 if lav[0]['u'] > mu else -1
    elif mir: chain_side = 1 if mir[0]['u'] > mu else -1
    chain = [floor_z]
    if lav: chain.append(lav[0]['z'])
    if mir: chain += [mir[0]['z'] - mir[0]['h'] / 2, mir[0]['z'] + mir[0]['h'] / 2]
    chain.append(wall_top)
    chain_r = set(round(z, 3) for z in chain)
    cols = {-1: [], 1: []}
    for it in sorted(its, key=lambda r: r['u']):
        sd = (1 if it['u'] > mu + 1e-3 else -1 if it['u'] < mu - 1e-3 else (chain_side or 1))
        if it.get('hidden'): continue
        if it['kind'] == 'spray': zz = it['z']; up = it['u']
        elif it['kind'] == 'rail':
            top = max(it['hz']) if it['hz'] else min(p[1] for p in it['pts'])     # ท่อนอนบนสุด (3 มิติ) · ราวตั้งล้วน = ปลายล่าง
            zz = top; up = min(it['pts'], key=lambda p: abs(p[1] - top))[0]
        else: continue
        if round(zz, 3) in chain_r and sd == chain_side: continue
        if any(abs(zz - q[0]) < 1e-3 for q in cols[sd]): continue
        cols[sd].append((zz, up))
    for sd in (-1, 1):
        face = uo1 if sd > 0 else uo0
        col = 0
        for zz, up in sorted(cols[sd], key=lambda q: q[0]):
            uc = face + sd * (COL0_MM + col * COL_STEP_MM) * k; col += 1
            from elev.grid import dim
            dim(c, (uc, floor_z), (up, zz), uc, vert=True); n += 1
        uc = face + sd * (COL0_MM + col * COL_STEP_MM) * k
        if chain_side == sd:
            n += _vchain(c, uc, chain); col += 1
        elif _solid_cut(c, sd, floor_z, wall_top):
            n += _vchain(c, uc, [floor_z, wall_top]); col += 1
    # ---- กระจกเห็นหน้า: ความกว้าง ----
    for it in mir:
        if it.get('face'):
            zt = it['z'] + it['h'] / 2
            n += _hdim(c, it['u'] - it['w'] / 2, it['u'] + it['w'] / 2, zt + MIRROR_W_MM * k, za=zt, zb=zt) is not None
    n += panel_dims(c, floor_z, wall_top)
    return n


def _cut_polys(c, cls):
    return [f.poly for f in c.faces if f.cut and f.cls in cls]


def _solid_cut(c, sd, floor_z, wall_top):
    """ผนังตัดฝั่ง sd ทึบตลอดพื้น → ยอดผนัง (ไม่มีช่องเปิด/แผง)"""
    uo = c.uo[1] if sd > 0 else c.uo[0]
    W = unary_union(_cut_polys(c, ('wall', 'column', 'lintel')))
    ln = LineString([(uo - sd * 0.03, floor_z + 0.01), (uo - sd * 0.03, wall_top - 0.01)])
    return W.buffer(1e-4).contains(ln)


def panel_dims(c, floor_z, wall_top):
    """แผงมีเลข (ระแนง ฯลฯ) ที่ถูกตัดในผนังห้อง: ผิวนอก–ปลายแผง–ผิวใน เหนือยอดผนัง + ความสูงแผง"""
    from elev.grid import dim
    k = c.k; n = 0
    P = [f.poly for f in c.faces if f.cut and f.cls == 'cut_infill']
    for g in P:
        a, zb, b, zt = g.bounds
        if b - a < 0.15 or zt - zb < 0.15: continue
        if abs(zt - wall_top) > 0.05: continue
        if a <= c.uo[0] + 0.05:
            outer, inner, end = c.uo[0], c.ui[0], b
        elif b >= c.uo[1] - 0.05:
            outer, inner, end = c.uo[1], c.ui[1], a
        else: continue
        zl = wall_top + PANEL_TOP_MM * k
        pts = sorted((outer, end, c.ui[1] if outer == c.uo[0] else c.ui[0]))
        for p, q in zip(pts, pts[1:]): dim(c, (p, wall_top), (q, wall_top), zl); n += 1
        uc = end + (1 if outer == c.uo[0] else -1) * PANEL_H_MM * k
        dim(c, (end, zb), (end, zt), uc, vert=True); n += 1
    return n


class isolate:
    """ระหว่างวางคำอธิบายรูปตัด (พิกัด u,z ทับพิกัดแปลน) เลื่อนของอื่นในแผ่นออกไปไกล → ตัวหลบชนเห็นเฉพาะของในรูปตัด"""
    FAR = 100000.0

    def __init__(self, msp, keep):
        self.msp, self.keep = msp, set(keep)

    def _move(self, d):
        for e in self.msp:
            if e.dxf.handle in self.keep: continue
            try: e.translate(d, 0, 0)
            except Exception: pass

    def __enter__(self):
        self.moved = [e.dxf.handle for e in self.msp if e.dxf.handle not in self.keep]
        self._move(self.FAR); return self

    def __exit__(self, *a):
        hs = set(self.moved)
        for e in self.msp:
            if e.dxf.handle in hs:
                try: e.translate(-self.FAR, 0, 0)
                except Exception: pass

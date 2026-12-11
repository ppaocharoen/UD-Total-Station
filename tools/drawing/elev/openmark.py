"""เครื่องหมายช่องโล่งบนรูปด้าน (ก้อน 4b-2 · ต้นฉบับ ท12 A.3.02–04 · Earth 10 ธ.ค. 2569)

กากบาทเส้นประ (A-ELEV-OPEN · HIDDEN3 สี 8) ทับส่วนที่มองเห็นของช่อง + คำว่า "โล่ง" (สูง 2 มม. สี 1) — ของข้างหลังยังเขียนตามโมเดล
- ช่องเปิดชนิด opening ที่ไม่ใช่ซุ้มโค้ง (OP1)
- ช่องระหว่างยอดผนังภายนอกกับท้องอะเส (คานเหล็กที่วิ่งตามแนวผนัง ห่างไม่เกิน 0.30 ม.) — เสาที่ยื่นพ้นผนังตัดช่องเป็นท่อน
- ช่องใต้เคาน์เตอร์ (ท้องแผ่นเคาน์เตอร์ ถึงยอดผนังเตี้ยข้างใต้) — ไม่มีคำ "โล่ง"
- รายการต่อโครงการ drawing.elev_open [{look, u: [u0, u1], z: [z0, z1 | [z1 ซ้าย, z1 ขวา]], text}] (เช่น ทางเดินเปิดด้านข้าง ท12)
คำ "โล่ง": ช่องที่สูง ≥ 0.30 ม. · ช่องจากผนังเดียวกันที่ระดับเท่ากันใส่คำเดียวที่ท่อนกว้างสุด
"""
import math
from shapely.geometry import Polygon, LineString, box as sbox
from shapely.ops import unary_union
from . import hidden

TEXT_MIN_H = 0.30
MIN_A = 0.005
BEAM_GAP = 0.30


def _nearer(c, d):
    fs = [f.poly for f in c.faces if f.d < d - 1e-3 and f.screen != 'hole']
    return unary_union(fs) if fs else Polygon()


def _pieces(g):
    if g.is_empty: return []
    gs = [g] if g.geom_type == 'Polygon' else [x for x in getattr(g, 'geoms', []) if x.geom_type == 'Polygon']
    return [p for p in gs if p.area > MIN_A]


def _cross(c, pg):
    x0, y0, x1, y1 = pg.bounds; n = 0
    for a, b in (((x0, y0), (x1, y1)), ((x0, y1), (x1, y0))):
        for seg in hidden.segments(LineString([a, b]).intersection(pg.buffer(1e-4))):
            c.msp.add_lwpolyline(seg, dxfattribs={'layer': 'A-ELEV-OPEN'}); n += 1
    return n


def regions(c):
    """→ [(กลุ่ม, รูปหลายเหลี่ยม, ใส่คำ?)]"""
    m, V = c.m, c.V
    ot = m.get('opening_types') or {}
    N = {n['id']: n for n in m.get('nodes', [])}; S = {s['id']: s for s in m.get('sections', [])}
    beams = []
    for x in m.get('members', []):
        if x.get('type') != 'steel_beam': continue
        i, j = N.get(x['i']), N.get(x['j'])
        if not i or not j: continue
        h = (S.get(x['section']) or {}).get('h', 0.1)
        beams.append((LineString([(i['x'], i['y']), (j['x'], j['y'])]), min(i['z'], j['z']) - h / 2))
    out = []
    ex0, ey0, ex1, ey1 = c.P.extent(); cx, cy = (ex0 + ex1) / 2, (ey0 + ey1) / 2     # กลางอาคาร (แยกผิวนอก/ใน)
    byw = {}
    for o in m.get('openings', []): byw.setdefault(o['wall'], []).append(o)
    from . import solids
    clip = solids.CLIP                                     # รูปตัด: ผนังทุกผนังที่อยู่เลยระนาบตัด ผิวด้านที่หันหาผู้มอง (ภายในก็ได้ — ต้นฉบับ A.4.03/04 · Earth 11 ธ.ค. 2569)
    for w in m.get('walls', []):
        p = w.get('path') or []
        if len(p) < 2 or not w.get('t'): continue
        t = w['t']; L0 = 0.0
        for (ax, ay), (bx, by) in zip(p, p[1:]):
            L = math.hypot(bx - ax, by - ay)
            if L < 1e-6: continue
            ux, uy = (bx - ax) / L, (by - ay) / L
            side = next(((-uy * s, ux * s) for s in (1, -1) if V.faces_viewer(-uy * s, ux * s)), None)
            mx, my = (ax + bx) / 2, (ay + by) / 2
            if clip is not None:
                if side is None or min(V.d(ax + side[0] * t / 2, ay + side[1] * t / 2), V.d(bx + side[0] * t / 2, by + side[1] * t / 2)) < clip[2] - 1e-6:
                    L0 += L; continue                               # ผนังที่ถูกตัด/อยู่หน้าระนาบ ไม่นับ
            elif side is None or not w.get('exterior') or side[0] * (mx - cx) + side[1] * (my - cy) <= 0:
                L0 += L; continue                                   # เฉพาะผนังภายนอก ผิวด้านนอกที่หันหาผู้มอง
            nx, ny = side
            pu = lambda s: V.u(ax + ux * s + nx * t / 2, ay + uy * s + ny * t / 2)
            d = min(V.d(ax + nx * t / 2, ay + ny * t / 2), V.d(bx + nx * t / 2, by + ny * t / 2))
            near = None
            for o in byw.get(w['id'], []):                       # (ก) ช่องเปิดชนิด opening
                ty = ot.get(o['type']) or {}
                if ty.get('kind') != 'opening' or ty.get('shape') == 'arch': continue
                s0, s1 = o['at'] - ty['w'] / 2 - L0, o['at'] + ty['w'] / 2 - L0
                if s1 <= 0 or s0 >= L: continue
                z0 = w['bottom'] + (ty.get('sill') or 0); z1 = z0 + ty['h']
                ua, ub = sorted((pu(max(s0, 0)), pu(min(s1, L))))
                near = _nearer(c, d) if near is None else near
                for pg in _pieces(sbox(ua, z0, ub, z1).difference(near)): out.append((o['id'], pg, True))
            if w.get('kind') != 'retaining_rc':                       # (ข) ช่องเหนือยอดผนังใต้อะเส
                seg = LineString([(ax, ay), (bx, by)]); top = None
                for bl, zs in beams:
                    if bl.distance(seg) <= BEAM_GAP and bl.buffer(BEAM_GAP).intersection(seg).length > 0.5 * L and zs > w['top'] + 0.05:
                        top = zs if top is None else min(top, zs)
                if top is not None and clip is not None and w['top'] - (w.get('bottom') or 0) < 1.5: top = None   # รูปตัด: ผนังเตี้ย (ใต้เคาน์เตอร์) ไม่ใช่ช่องเหนือผนัง
                if top is not None and clip is not None:          # รูปตัด: อะเสวางบนยอดผนังพอดี / แผงอื่นตั้งบนยอดผนัง (ระแนง) → ไม่ใช่ช่องโล่ง (Earth 11 ธ.ค. 2569)
                    if any(zs <= w['top'] + 0.05 and bl.buffer(BEAM_GAP).intersection(seg).length > 0.5 * L for bl, zs in beams): top = None
                    elif any(o is not w and abs((o.get('bottom') or 0) - w['top']) < 0.02 and len(o.get('path') or []) >= 2
                             and LineString([tuple(q[:2]) for q in o['path']]).buffer(0.03).intersection(seg).length > 0.5 * L for o in m.get('walls', [])): top = None
                if top is not None:
                    ua, ub = sorted((pu(0), pu(L)))
                    near = _nearer(c, d) if near is None else near
                    for pg in _pieces(sbox(ua, w['top'], ub, top).difference(near)): out.append((w['id'] + ':top', pg, True))
            L0 += L
    if clip is not None:                                    # รูปตัด: ช่องที่เห็นผ่านช่องโล่งที่ใกล้กว่า ไม่ซ้ำ (ซุ้มทางเข้า → ช่องผนังหลัง · รูปตัด E)
        keep = []
        for g, pg, t in sorted(out, key=lambda r: -r[1].area):     # ช่องที่เห็นผ่าน (ไกล) ถูกบังเหลือแค่ในกรอบช่องใกล้ → เล็กกว่าเสมอ
            if any(q.buffer(1e-3).contains(pg) or q.intersection(pg).area > 0.8 * pg.area for _, q, _ in keep): continue
            keep.append((g, pg, t))
        out = keep
    # (ค) ใต้เคาน์เตอร์
    W = m.get('walls', []); under = {}
    for cf in c.faces:
        if cf.cls != 'counter' or cf.part != 'side': continue
        fin = next((f for f in m.get('finishes', []) if f['id'] == cf.src), None)
        if not fin: continue
        shp = [sbox(*r) for r in fin.get('rects', [])] + ([Polygon([tuple(q[:2]) for q in fin['polygon']])] if fin.get('polygon') else [])
        cp = unary_union(shp)
        u0, v0, u1, v1 = cf.poly.bounds
        lows = [x['top'] for x in W if x.get('top', 0) < v0 - 0.05 and len(x.get('path') or []) >= 2 and LineString(x['path']).intersects(cp.buffer(0.05))]
        if not lows: continue
        zb = max(lows)
        under.setdefault(cf.src, []).append(sbox(u0, zb, u1, v0).difference(_nearer(c, cf.d)))
    for src, gs in under.items():                              # ผิวหน้า + ผิวมุมเฉียงของเคาน์เตอร์เดียวกัน = ช่องเดียว
        for q in _pieces(unary_union(gs).buffer(1e-4).buffer(-1e-4)): out.append((src + ':under', q, False))
    # (ง) รายการต่อโครงการ
    look = [round(c.V.lx, 6), round(c.V.ly, 6)]
    for e in ((m.get('drawing') or {}).get('elev_open') or []):
        if [round(v, 6) for v in e.get('look', [])] != look: continue
        (u0, u1), (z0, z1) = e['u'], e['z']
        zl, zr = (z1, z1) if not isinstance(z1, (list, tuple)) else z1
        out.append((e.get('id', 'add'), Polygon([(u0, z0), (u1, z0), (u1, zr), (u0, zl)]), e.get('text', True)))
    return out


def draw(c):
    rs = regions(c); n = 0; th = 2.0 * c.k
    c.open_regs = rs                       # ป้ายวัสดุ (elev/tags) ไม่วางของที่เห็นผ่านช่องโล่ง
    for _, pg, _t in rs: n += _cross(c, pg)
    grp = {}
    for g, pg, txt in rs:
        if not txt: continue
        x0, y0, x1, y1 = pg.bounds
        if y1 - y0 < TEXT_MIN_H: continue
        k = (g, round(y0, 2), round(y1, 2))
        if k not in grp or (x1 - x0) > (grp[k].bounds[2] - grp[k].bounds[0]): grp[k] = pg
    for pg in grp.values():
        pt = pg.representative_point() if not pg.centroid.within(pg) else pg.centroid
        e = c.msp.add_text('โล่ง', height=th, dxfattribs={'layer': 'A-ANNO-SPEC', 'style': f'1-{c.scale}', 'color': 1})
        e.set_placement((pt.x, pt.y), align=__import__('ezdxf').enums.TextEntityAlignment.MIDDLE_CENTER)
    c.info['elev_open'] = dict(regions=len(rs), text=len(grp))

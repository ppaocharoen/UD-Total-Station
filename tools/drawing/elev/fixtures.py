"""ของที่มองเห็นบนรูปด้าน (ก้อน 4b-3 · ต้นฉบับ ท12 A.3.01–04 · Earth 10 ธ.ค. 2569)

- ป้ายสัญลักษณ์ (finishes place panel สเปก "ป้ายสัญลักษณ์"): บล็อก UD-EL-SIGN-M/F/ACC (ud_symbols · ต้นฉบับ S Man / S Women / ป้ายคนพิการ)
  เลือกจากป้ายชื่อแผ่น (label): "หญิง" → F · "พิการ" → ACC · "ชาย" → M · วางกลางแผ่น เลเยอร์ A-ELEV-SIGN
- สุขภัณฑ์ (mep.plumbing.fixtures): บล็อกรูปด้านจาก _claude_kb/drawing/ud_fixtures_t12 (มียี่ห้อ ไม่อยู่ใน repo)
  F = สุขภัณฑ์หันหาผู้มอง · S = มองด้านข้าง (บล็อกชี้ −u · หันอีกทาง xscale −1) · ก๊อกอ่าง (K1) ใช้ทิศของอ่างที่ใกล้สุด
  ไม่มีบล็อก (ไม่ได้ตั้ง UD_KB_DRAWING) → ข้ามสุขภัณฑ์ (info.elev_fx.kb = False)
- ประตู (opening_types look): บานเลื่อนรางแขวน (slide_hung) — บาน + วงกบใน 0.07 + ตัวแบ่งช่อง 0.07 + มือจับ 0.03×0.40 + รางแขวน 0.10
  (ยาวเลยบานด้านเก็บบาน = ด้านที่มีผนังยาวกว่า) + ขีดกระจกฝ้า สี 8 ในช่องกระจก · บานเปิด (swing): บาน + มือจับ
การบัง: วางเมื่อพื้นที่ของชิ้นมองเห็น ≥ 60% (ผิวที่ใกล้กว่าบัง) · ประตูตัดเส้นตามส่วนที่มองเห็นของช่อง
  ส่วนของบล็อกที่ถูกผิวใกล้กว่าบัง (ท้องอ่างหลังหน้าเคาน์เตอร์) ตัดทิ้ง — ระเบิดบล็อกเป็นเส้นแล้วตัด (Earth 10 ธ.ค. 2569 ภาพ 2)
- อ่างวางบนเคาน์เตอร์มองด้านข้าง (ไม่มีบล็อก S): โครงข้างอ่าง สูง 0.09 ลึก 0.43 เว้นผนัง 0.05 มุมหน้าบนมน (ต้นฉบับ A.3.02/04)
- ท่อที่มองเห็น (mep pipes exposed เช่น ท่อน้ำทิ้งใต้อ่าง): แถบกว้างเท่า ⌀ภายนอก สี 146 ตัดตามผิวที่ใกล้กว่า (ต้นฉบับ WC-OUT)
- ประตูเลื่อน: ลูกศรครึ่งหัวชี้ทางเก็บบาน ยาว 0.37 สูง 0.587 จากใต้บาน หัวเฉียง 0.04 (ต้นฉบับ ท12 A.3.01 สี 1 · Earth 10 ธ.ค. 2569 ภาพ 4)
"""
import math, os
from shapely.geometry import LineString, Polygon, box as sbox
from shapely.ops import unary_union
from . import hidden

VIS_MIN = 0.6
FX_BLOCKS = {'LAV2': {'F': 'UD-FXE-LAV-CT-F'}, 'K1': {'F': 'UD-FXE-K1-F', 'S': 'UD-FXE-K1-S'}, 'K2': {'F': 'UD-FXE-K2-F'},
             # ก้อน 5b (รูปตัดเห็นสุขภัณฑ์ภายใน · ต้นฉบับ ท12 Sec C/SEC A/B/Sec 6)
             'WC': {'F': 'UD-FXE-WC-F', 'S': 'UD-FXE-WC-S'}, 'UR': {'F': 'UD-FXE-UR-F', 'S': 'UD-FXE-UR-S'}, 'CS': {'F': 'UD-FXE-CS-F'},
             'LAV1': {'S': 'UD-FXE-LAV-WH-S', 'F': 'UD-FXE-LAV-WH-F'}}
SIGN = (('หญิง', 'UD-EL-SIGN-F'), ('พิการ', 'UD-EL-SIGN-ACC'), ('ชาย', 'UD-EL-SIGN-M'))
DOOR = dict(frame=0.07, rail=0.07, handle=(0.03, 0.40, 0.812), track=0.10, over=0.05)
SLIDE = dict(len=0.372, z=0.587, head=0.038)          # ลูกศรบานเลื่อน (ต้นฉบับ ท12 A.3.01)


def _tb(c, f):
    """บล็อกตามชนิด · รูปตัด: อ่างวางบนเคาน์เตอร์มองด้านข้างใช้บล็อกอ่างด้านข้างเดียวกับอ่างแขวน (ต้นฉบับ SEC B A$C97952319 (0,0) = หลังเคาน์เตอร์ที่ผิวผนัง
    · Earth 11 ธ.ค. 2569 "อ่างมาไม่ครบ") — รูปด้านคงโครงข้างอ่างเดิม (lav_side)"""
    from . import solids
    tb = FX_BLOCKS.get(f.get('type'))
    if solids.CLIP is not None and str(f.get('type', '')).startswith('LAV') and not (tb or {}).get('S'):
        t = ((c.m.get('mep') or {}).get('plumbing', {}).get('fixture_types') or {}).get(f.get('type'), {})
        if t.get('kind') == 'lavatory': tb = dict(tb or {}, S='UD-FXE-LAV-WH-S', S_dz=LAV_CT_RIM if t.get('mount') == 'counter' else 0.0)
    return tb


def _before(c, x, y):
    """รูปตัด (ก้อน 5): จุดอยู่หน้าระนาบตัด (elev.solids.CLIP) → ไม่เขียน"""
    from . import solids
    return solids.CLIP is not None and solids._dist((x, y)) < 0


def _cover(c, d, skip=()):
    fs = [f.poly for f in c.faces if f.d < d - 1e-3 and f.screen != 'hole' and f.cls not in skip]
    return unary_union(fs) if fs else None


def _frac(c, d, bb, skip=()):
    b = sbox(*bb); cv = _cover(c, d, skip)
    if cv is None or cv.is_empty: return 1.0
    return 1 - b.intersection(cv).area / max(b.area, 1e-9)


def _ins(c, name, at, layer, xs=1.0, cover=None):
    """วางบล็อก · cover = พื้นที่ที่ถูกผิวใกล้กว่าบัง → ถ้าทับบล็อก ระเบิดเป็นเส้นแล้วตัดส่วนที่ถูกบังทิ้ง"""
    ref = c.msp.add_blockref(name, at, dxfattribs={'layer': layer, 'xscale': xs})
    if cover is None or cover.is_empty: return ref
    from ezdxf import bbox as ebb, path as epath
    b = ebb.extents([ref])
    if not b.has_data or not sbox(b.extmin.x, b.extmin.y, b.extmax.x, b.extmax.y).intersects(cover): return ref
    cv = cover.buffer(1e-4)
    for e in ref.virtual_entities():
        t = e.dxftype()
        if t in ('HATCH', 'WIPEOUT', 'SOLID'):
            eb = ebb.extents([e])
            if eb.has_data and not sbox(eb.extmin.x, eb.extmin.y, eb.extmax.x, eb.extmax.y).intersects(cv): c.msp.add_entity(e)
            continue
        if e.dxf.layer.upper() == 'DEFPOINTS': continue
        try: pts = [(v.x, v.y) for v in epath.make_path(e).flattening(0.002)]
        except Exception: continue
        if len(pts) < 2: continue
        col = e.dxf.get('color', 256); col = 256 if col in (0, 256) else col
        for seg in hidden.segments(LineString(pts).difference(cv)):
            c.msp.add_lwpolyline(seg, dxfattribs={'layer': layer, 'color': col})
    ref.destroy() if hasattr(ref, 'destroy') else c.msp.delete_entity(ref)
    return None


def signs(c, sym):
    from .solids import panel_rect
    n = 0
    for f in c.m.get('finishes', []):
        if 'ป้ายสัญลักษณ์' not in (f.get('spec') or ''): continue
        for pc in f.get('place') or []:
            if pc.get('shape') != 'panel': continue
            if pc.get('xyz') and _before(c, *pc['xyz'][:2]): continue
            r = panel_rect(c.V, pc)
            if r is None: continue
            name = next((b for k, b in SIGN if k in (pc.get('label') or '')), None) or next((b for k, b in SIGN if k in f['spec']), None)
            if not name or name not in sym: continue
            if _frac(c, r[4], r[:4]) < VIS_MIN: continue
            _ins(c, name, ((r[0] + r[2]) / 2, (r[1] + r[3]) / 2), 'A-ELEV-SIGN'); n += 1
    return n


def _hull(c, name, at, xs):
    """เส้นรอบนอกของบล็อก (convex hull) — ใช้บังของที่อยู่หลังบล็อก (ฐานก๊อกจมในอ่าง)"""
    from ezdxf import path as epath
    from shapely.geometry import MultiPoint
    pts = []
    for e in c.doc.blocks.get(name):
        if e.dxftype() in ('HATCH', 'WIPEOUT', 'TEXT', 'MTEXT') or e.dxf.layer.upper() == 'DEFPOINTS': continue
        try: pts += [(at[0] + v.x * xs, at[1] + v.y) for v in epath.make_path(e).flattening(0.002)]
        except Exception: pass
    return MultiPoint(pts).convex_hull if len(pts) > 2 else None


def _fxcover(c, d):
    """ผิวที่ใกล้กว่า + สุขภัณฑ์ที่วางแล้วซึ่งอยู่หน้ากว่า"""
    cv = _cover(c, d)
    hs = [h for dd, h in getattr(c, 'fx_hulls', []) if dd < d - 1e-3 and h is not None]
    if hs: cv = unary_union(([cv] if cv is not None else []) + hs)
    return cv


def fixtures(c, lib, lav=True):
    """lav=True: อ่างก่อน (เก็บเส้นรอบนอกไว้บัง) · lav=False: ก๊อกและอื่น ๆ ตัดส่วนที่อ่างบัง (Earth 10 ธ.ค. 2569 ฐานก๊อกจมในอ่าง)"""
    V = c.V; n = 0
    if not hasattr(c, 'fx_hulls'): c.fx_hulls = []
    fx = (c.m.get('mep') or {}).get('plumbing', {}).get('fixtures') or []
    lavs = [f for f in fx if f.get('type', '').startswith('LAV') and 'rot' in f]
    for f in fx:
        tb = _tb(c, f)
        if not tb or f.get('type', '').startswith('LAV') != lav: continue
        x, y, z = f['xyz']
        if _before(c, x, y): continue                       # รูปตัด: อยู่หน้าระนาบตัด
        rot = f.get('rot')
        if rot is None:                                        # ก๊อกอ่าง: ทิศของอ่างที่ใกล้สุด
            near = min(lavs, key=lambda l: math.hypot(l['xyz'][0] - x, l['xyz'][1] - y), default=None)
            if near is None or math.hypot(near['xyz'][0] - x, near['xyz'][1] - y) > 0.4: continue
            rot = near['rot']
            nt = ((c.m.get('mep') or {}).get('plumbing', {}).get('fixture_types') or {}).get(near.get('type'), {})
            if nt.get('kind') == 'lavatory' and nt.get('mount') != 'counter': z = z + K1_WH_DZ   # ก๊อกบนอ่างแขวน: ฐานก๊อกบนดาดฟ้าอ่าง (Earth 20 ธ.ค. 2569 รอบ 2 "ก๊อกลอย")
            ct_side = nt.get('kind') == 'lavatory' and nt.get('mount') == 'counter' and (_tb(c, near) or {}).get('S_dz')
        else: ct_side = False
        nx, ny = math.cos(math.radians(rot)), math.sin(math.radians(rot))
        face = -(nx * V.lx + ny * V.ly)                         # 1 = หันหาผู้มอง
        if face > 0.7: kind, xs = 'F', 1.0
        elif abs(face) < 0.3: kind, xs = 'S', (-1.0 if V.u(nx, ny) > 0 else 1.0)
        else: continue
        name = tb.get(kind)
        if not name or name not in lib: continue
        if kind == 'S': z = z + (tb.get('S_dz') or 0.0)
        bb = lib[name].get('bb') or [-0.2, -0.1, 0.2, 0.2]
        if kind == 'S' and tb.get('S_dz') and lav:           # อ่างวางบนเคาน์เตอร์มองข้าง: กลางบล็อกตรงกลางช่องอ่าง (ต้นฉบับ ท12 A.6.04 sec Sin · Earth 17 ธ.ค. 2569)
            from sect.cut import lav_side_back                 # + หน้าอ่างไม่เลยขอบเคาน์เตอร์ตื้น (Earth 20 ธ.ค. 2569 "ตำแหน่งอ่าง")
            sh = lav_side_back(c.m, f, bb[2] - bb[0]) + bb[2]
            x, y = x + nx * sh, y + ny * sh
        if kind == 'S' and ct_side:                            # ก๊อกบนอ่างวางบนเคาน์เตอร์มองข้าง: วางบนดาดฟ้าหลังอ่าง ไม่ใช้จุดก๊อกในแปลน (Earth 20 ธ.ค. 2569 "ตำแหน่งก๊อก")
            from sect.cut import lav_side_back, K1_ON_LAV
            lb = lib.get((_tb(c, near) or {}).get('S'), {}).get('bb') or [-0.43, -0.168, 0.02, 0.0]
            sh = lav_side_back(c.m, near, lb[2] - lb[0]) + K1_ON_LAV + bb[2]
            x, y = near['xyz'][0] + nx * sh, near['xyz'][1] + ny * sh
        u = V.u(x, y)
        ub = sorted((u + bb[0] * xs, u + bb[2] * xs))
        if _frac(c, V.d(x, y), (ub[0], z + bb[1], ub[1], z + bb[3]), skip=('counter',)) < VIS_MIN: continue   # อ่างวางบนเคาน์เตอร์ (ฝังขอบล่าง)
        dx = V.d(x, y)
        if lav: dx -= LAV_SIDE['depth'] / 2 + 0.05            # อ่าง: ความลึกที่กลางอ่าง (หน้าก๊อก)
        _ins(c, name, (u, z), 'A-ELEV-FIXT', xs, cover=_fxcover(c, dx - 0.02 if lav else dx)); n += 1
        c.fx_drawn.append(dict(id=f.get('id'), u=u, z=z, bb=(ub[0], z + bb[1], ub[1], z + bb[3]), side=kind == 'S'))   # แบบขยาย A.6.02: รหัสสุขภัณฑ์ในรูปตัด
        hl = _hull(c, name, (u, z), xs)
        if lav: c.fx_hulls.append((dx, hl))
        c.fx_all.append((dx, hl))
    return n


def rails(c):
    """เส้นราวจับ (cls rail จากเครื่องผิว — ผนัง/ของที่เป็นทรงตันบังแล้ว) หักส่วนที่สุขภัณฑ์ที่อยู่หน้ากว่าบัง (บล็อกไม่ใช่ทรงตัน · 5b-2)"""
    fs = [f for f in c.faces if f.cls == 'rail']
    n = 0
    for layer, color, cls, geom in c.vis:
        if cls != 'rail': continue
        for f in fs:
            g = geom.intersection(f.poly.buffer(1e-4))
            if g.is_empty: continue
            hs = [h for dd, h in getattr(c, 'fx_all', []) if h is not None and dd < f.d - 1e-3]
            if hs: g = g.difference(unary_union(hs))
            geom = geom.difference(f.poly.buffer(1e-4))
            for seg in hidden.segments(g):
                e = c.msp.add_lwpolyline(seg, dxfattribs={'layer': 'A-ELEV-FIXT'})
                if color is not None: e.dxf.color = color
                n += 1
    return n


LAV_SIDE = dict(gap=0.0, depth=0.43, h=0.09, r=0.005)        # ชิดผนัง (Earth 10 ธ.ค. 2569)
K1_WH_DZ = -0.10     # ก๊อกบนอ่างแขวน C014: บล็อกก๊อกตั้งที่ขอบบนอ่าง ฐานบล็อกสูง +0.077 → ฐานก๊อกต่ำกว่าขอบบนอ่าง 0.023 (ต้นฉบับ Sec WC hadicap: F C014 ขอบบน 1385.957 · ฐานก๊อก 1385.934)
LAV_CT_RIM = 0.09     # อ่างวางบนเคาน์เตอร์: ขอบบนอ่างสูงกว่าหลังเคาน์เตอร์ (ต้นฉบับ SEC B บล็อก A$C97952319 วางที่หลังเคาน์เตอร์)


def lav_side(c):
    """อ่างวางบนเคาน์เตอร์มองด้านข้าง (บล็อก S ไม่มีในคลัง) — โครงข้างอ่างตามต้นฉบับ A.3.02/04"""
    V = c.V; n = 0; pl = (c.m.get('mep') or {}).get('plumbing', {}); seen = set()
    ft = pl.get('fixture_types') or {}
    # ใกล้ก่อน: อ่างซ้อนแนวเดียวกันเก็บใบที่ใกล้ (ใบไกลถูกบัง) — A.3.04 อ่างหาย (Earth 10 ธ.ค. 2569 รอบ 3)
    for f in sorted(pl.get('fixtures') or [], key=lambda f: V.d(*f['xyz'][:2]) if f.get('xyz') else 0):
        t = ft.get(f.get('type'), {})
        if t.get('kind') != 'lavatory' or t.get('mount') != 'counter' or 'rot' not in f: continue
        if (_tb(c, f) or {}).get('S'): continue
        nx, ny = math.cos(math.radians(f['rot'])), math.sin(math.radians(f['rot']))
        if abs(nx * V.lx + ny * V.ly) > 0.3: continue                 # เฉพาะมุมข้าง
        x, y, z = f['xyz']; g, D, h, r = LAV_SIDE['gap'], LAV_SIDE['depth'], LAV_SIDE['h'], LAV_SIDE['r']
        if _before(c, x, y): continue
        ua, ub = V.u(x + nx * g, y + ny * g), V.u(x + nx * (g + D), y + ny * (g + D))
        sg = 1 if ub > ua else -1
        pts = [(ua, z), (ub, z), (ub, z + h - r), (ub - sg * r, z + h), (ua, z + h)]
        key = tuple((round(a, 3), round(b, 3)) for a, b in pts)
        if key in seen: continue                                       # อ่างที่ซ้อนแนวเดียวกันมองด้านข้าง
        seen.add(key)
        cv = _cover(c, V.d(x, y) - 0.02)
        g_ = LineString(pts) if cv is None else LineString(pts).difference(cv.buffer(1e-4))
        if not hasattr(c, 'fx_hulls'): c.fx_hulls = []
        c.fx_hulls.append((V.d(x, y) - 0.03, Polygon(pts)))          # บังฐานก๊อกด้านข้าง
        for seg in hidden.segments(g_): c.msp.add_lwpolyline(seg, dxfattribs={'layer': 'A-ELEV-FIXT'}); n += 1
    return n


OD = {'1/2"': 0.022, '3/4"': 0.026, '1"': 0.034, '1 1/4"': 0.042, '1 1/2"': 0.048, '2"': 0.060, '2 1/2"': 0.076, '3"': 0.089, '4"': 0.114}


def pipes(c):
    """ท่อที่โผล่ให้เห็น (pipes exposed) — แถบกว้าง ⌀ภายนอก ตัดตามผิวที่ใกล้กว่า (ต้นฉบับ ท่อน้ำทิ้งใต้อ่าง WC-OUT สี 146)"""
    V = c.V; n = 0
    for p in ((c.m.get('mep') or {}).get('plumbing', {}).get('pipes') or []):
        if not p.get('exposed'): continue
        r = OD.get(p.get('dia'), 0.05) / 2; pts = p.get('pts') or []
        for a, b in zip(pts, pts[1:]):
            if _before(c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2): continue
            ua, ub = V.u(a[0], a[1]), V.u(b[0], b[1]); d = min(V.d(a[0], a[1]), V.d(b[0], b[1]))
            L = math.hypot(ub - ua, b[2] - a[2])
            if L < 1e-6: continue
            ex, ez = (ub - ua) / L, (b[2] - a[2]) / L; ox, oz = -ez * r, ex * r
            band = Polygon([(ua + ox, a[2] + oz), (ub + ox, b[2] + oz), (ub - ox, b[2] - oz), (ua - ox, a[2] - oz)])
            cv = _cover(c, d - r)
            vis = band if cv is None else band.difference(cv)
            if vis.is_empty or vis.area < 1e-6: continue
            for seg in hidden.segments(band.boundary.intersection(vis.buffer(1e-5))):
                c.msp.add_lwpolyline(seg, dxfattribs={'layer': 'A-ELEV-FIXT'}); n += 1
    return n


def _lines(c, pts, vis, color=256, close=False):
    g = LineString(pts + ([pts[0]] if close else [])).intersection(vis.buffer(1e-4)); n = 0
    for seg in hidden.segments(g):
        c.msp.add_lwpolyline(seg, dxfattribs={'layer': 'A-ELEV-DOOR', 'color': color}); n += 1
    return n


def _lines_lt(c, pts, vis, linetype=None, close=False):
    g = LineString(pts + ([pts[0]] if close else [])).intersection(vis.buffer(1e-4)); n = 0
    at = {'layer': 'A-ELEV-DOOR'}
    if linetype: at.update(linetype=linetype, ltscale=c.scale / 100 / 2)
    for seg in hidden.segments(g):
        c.msp.add_lwpolyline(seg, dxfattribs=at); n += 1
    return n


SWING = dict(handle=(0.025, 0.15), handle_z=1.0, x_step=0.25)   # มือจับ (กว้าง สูง) ที่ระดับ handle_z จากพื้น · ช่องใต้บานกากบาทช่วงละ ~0.25 (ต้นฉบับ A.4.04)


def swing_marks(c, o, ty, look, leaf, zf, W):
    """ประตูบานเปิดมองตรงหน้า (ต้นฉบับ ท12 A.4.04): เส้นทางเปิด 2 เส้นจากมุมฝั่งมือจับถึงกลางขอบฝั่งบานพับ
    (เปิดออกจากผู้มอง = เส้นประ · เปิดเข้าหา = เส้นเต็ม) + มือจับฝั่งเปิด + กากบาทช่องใต้บาน · ต้องรู้ฝั่งบานพับ (drawing.openings hinge/side)"""
    V = c.V; pl = ((c.m.get('drawing') or {}).get('openings') or {}).get(o['id']) or o.get('plan') or {}
    hinge = pl.get('hinge', 'end' if look.get('handle_at') == 'start' else 'start' if look.get('handle_at') else None)
    w = W.get(o['wall']); p = (w or {}).get('path') or []
    if hinge is None or len(p) < 2: return []
    L0 = 0.0
    for a, b in zip(p, p[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L0 - 1e-6 <= o['at'] <= L0 + L + 1e-6: break
        L0 += L
    ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L; s = o['at'] - L0 + (ty['w'] / 2 if hinge == 'end' else -ty['w'] / 2)
    uh = V.u(a[0] + ux * s, a[1] + uy * s)
    nx, ny = -uy * pl.get('side', 1), ux * pl.get('side', 1)                 # ทิศบานเปิด (แปลน plan/doors: n × side)
    away = nx * V.lx + ny * V.ly > 0
    u0, z0, u1, z1 = leaf; hu, lu = (u1, u0) if abs(uh - u1) < abs(uh - u0) else (u0, u1)
    lt = 'HIDDEN2' if away else None; out = []
    zm = (z0 + z1) / 2
    out.append(([(lu, z1), (hu, zm), (lu, z0)], lt))
    hw, hh = SWING['handle']; sg = 1 if hu > lu else -1; hx = lu + sg * 0.04
    hz = zf + SWING['handle_z']
    out.append(([(hx, hz - hh / 2), (hx + sg * hw, hz - hh / 2), (hx + sg * hw, hz + hh / 2), (hx, hz + hh / 2), (hx, hz - hh / 2)], None))
    if z0 - zf > 0.02:                                                     # ช่องใต้บาน: กากบาทเดียวเต็มช่อง + วงกบข้างลงถึงพื้น (ต้นฉบับ A.4.04 · Earth 11 ธ.ค. 2569 "กากบาทเดียว ลากวงกบลงมาให้สุด")
        out.append(([(u0, zf), (u1, z0)], None)); out.append(([(u0, z0), (u1, zf)], None))
        out.append(([(u0, zf), (u0, z0)], None)); out.append(([(u1, zf), (u1, z0)], None))
    return out


def doors(c):
    m, V = c.m, c.V; ot = m.get('opening_types') or {}; n = 0
    W = {w['id']: w for w in m.get('walls', [])}
    for f in c.faces:
        if f.cls != 'infill_door' or f.vis is None or f.vis.is_empty: continue
        o = next((x for x in m.get('openings', []) if x['id'] == f.src), None)
        ty = ot.get(o['type']) if o else None; look = (ty or {}).get('look') or {}
        if not ty: continue
        u0, z0, u1, z1 = f.poly.bounds; H = z0 + (look.get('panel') or look.get('leaf') or [0, ty['h']])[1]
        vis = f.vis.buffer(1e-4)
        if look.get('style') == 'slide_hung':
            w = W.get(o['wall']); p = w['path']; L = sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(p, p[1:]))
            s_lo, s_hi = o['at'] - ty['w'] / 2, L - (o['at'] + ty['w'] / 2)     # ผนังเหลือฝั่งต้น/ปลายแนว
            u_start = V.u(*p[0][:2]); left_is_start = abs(u_start - u0) < abs(u_start - u1)
            stack_left = (s_lo >= s_hi) == left_is_start
            reach = max(s_lo, s_hi); fr, rl = DOOR['frame'], DOOR['rail']
            tr0, tr1 = (u0 - min(reach, u1 - u0 - 0.1), u1 + DOOR['over']) if stack_left else (u0 - DOOR['over'], u1 + min(reach, u1 - u0 - 0.1))
            trk = sbox(tr0, H, tr1, H + DOOR['track'])
            cv = _cover(c, f.d - w.get('t', 0.1) / 2 - 0.02, skip=('door_track',))                          # รางแขวนเลยช่องไปหน้าผนัง: มองเห็นเว้นแต่ถูกของที่ใกล้กว่าบัง
            vis = unary_union([vis, trk if cv is None else trk.difference(cv)])
            n += _lines(c, [(tr0, H), (tr1, H), (tr1, H + DOOR['track']), (tr0, H + DOOR['track'])], vis, close=True)
            n += _lines(c, [(u0, z0), (u1, z0), (u1, H), (u0, H)], vis, close=True)
            iu0, iu1, iz0, iz1 = u0 + fr, u1 - fr, z0 + fr, H - fr
            n += _lines(c, [(iu0, iz0), (iu1, iz0), (iu1, iz1), (iu0, iz1)], vis, close=True)
            pn = look.get('panes') or [1, 1, 1, 1]; k = max(1, len(pn))
            if abs(sum(pn) - (H - z0)) < 0.02:                  # ลูกฟักตามโมเดล (ล่าง→บน · รอยต่อ = กลางคั่น) — Earth 20 ธ.ค. 2569 แบ่งตาม A.7.01
                cum = [z0 + sum(pn[:i]) for i in range(1, k)]
            else:                                               # ไม่ระบุ/รวมไม่เท่าบาน → แบ่งเท่ากัน
                ph = (iz1 - iz0 - (k - 1) * rl) / k; cum = [iz0 + i * ph + (i - 0.5) * rl for i in range(1, k)]
            rls = [(zc - rl / 2, zc + rl / 2) for zc in cum]
            for za, zb in rls:
                n += _lines(c, [(iu0, za), (iu1, za), (iu1, zb), (iu0, zb)], vis, close=True)
            edges = [iz0] + [v for ab in rls for v in ab] + [iz1]
            glass = k - 1 if 'ทึบ' in (ty.get('desc') or '') else k
            for i in range(glass):                              # ขีดกระจกฝ้า (ต้นฉบับ: เส้นยาว 1 + สั้น 2 · สี 8)
                cu = (iu0 + iu1) / 2; cz = (edges[2 * i] + edges[2 * i + 1]) / 2
                for (a, b) in (((-0.101, -0.117), (0.102, 0.116)), ((-0.065, -0.020), (0.002, 0.053)), ((-0.005, -0.076), (0.057, -0.007))):
                    n += _lines(c, [(cu + a[0], cz + a[1]), (cu + b[0], cz + b[1])], vis, color=8)
            au = (iu0 + iu1) / 2; az = z0 + SLIDE['z']; L2 = SLIDE['len'] / 2; sg = -1 if stack_left else 1     # ลูกศรทางเลื่อนเปิด (ชี้ด้านเก็บบาน)
            tip = (au + sg * L2, az); hd = SLIDE['head']                                   # หัวสี่เหลี่ยมด้านขนาน 6 จุดตามต้นฉบับ (เหมือนแปลน A.2.01)
            ap = [(au - sg * L2, az), tip, (tip[0] - sg * hd, az + hd), (tip[0] - sg * 0.110, az + hd),
                  (tip[0] - sg * 0.072, az + hd), (tip[0] - sg * 0.034, az)]
            if vis.buffer(1e-4).contains(LineString(ap)):     # เส้นย้อนทับตัวเอง: ตัดด้วย shapely แล้วเพี้ยน → มองเห็นทั้งตัวเขียนเส้นเดียว
                c.msp.add_lwpolyline(ap, dxfattribs={'layer': 'A-ELEV-DOOR', 'color': 1}); n += 1
            else:
                n += _lines(c, ap, vis, color=1)
            hw, hh, hz = DOOR['handle']                         # มือจับที่ขอบนำ (ฝั่งตรงข้ามที่เก็บบาน)
            hu0 = u1 - fr + (fr - hw) / 2 if stack_left else u0 + (fr - hw) / 2
            n += _lines(c, [(hu0, z0 + hz), (hu0 + hw, z0 + hz), (hu0 + hw, z0 + hz + hh), (hu0, z0 + hz + hh)], vis, close=True)
        elif look.get('style') == 'swing':
            lw = (look.get('leaf') or [u1 - u0 - 0.1, ty['h'] - 0.1]); fr = look.get('frame', 0.05)
            zl0 = max(z0, z0 + ty['h'] - fr - lw[1]); zl1 = zl0 + lw[1]          # บานลอยเหนือพื้น (เว้นใต้บาน) ใต้วงกบบน
            n += _lines(c, [(u0 + fr, zl0), (u1 - fr, zl0), (u1 - fr, zl1), (u0 + fr, zl1)], vis, close=True)
            sw = swing_marks(c, o, ty, look, (u0 + fr, zl0, u1 - fr, zl1), z0, W)
            if sw:                                                               # Earth 11 ธ.ค. 2569 รูปตัด D: เส้นทางเปิด มือจับ ช่องใต้บาน ตามต้นฉบับ A.4.04
                for pts, ltp in sw: n += _lines_lt(c, pts, vis, ltp)
    return n


def draw(c):
    from common.core import sym_lib, load_lib
    sym = sym_lib(c.doc)
    kb = os.environ.get('UD_KB_DRAWING')
    lib = load_lib(c.doc, 'ud_fixtures_t12', kb) if kb and os.path.exists(os.path.join(kb, 'ud_fixtures_t12.dxf')) else {}
    c.fx_hulls = []; c.fx_all = []; c.fx_drawn = []
    nl = fixtures(c, lib, lav=True); ls = lav_side(c)
    c.info['elev_fx'] = dict(sign=signs(c, sym), fixture=nl + fixtures(c, lib, lav=False), lav_side=ls, pipe=pipes(c), door=doors(c), kb=bool(lib))
    from . import solids as _sol
    if _sol.CLIP is not None:                       # รูปตัด: ราวจับแบบต้นฉบับ (มุมโค้ง หน้าแปลน แผ่นยึดราวพับ · sect/rails — Earth 11 ธ.ค. 2569)
        from sect import rails as s_rails
        c.info['elev_fx']['rail'] = s_rails.draw(c)
    else: c.info['elev_fx']['rail'] = rails(c)

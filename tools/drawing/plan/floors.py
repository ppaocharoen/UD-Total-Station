"""ก้อน 5: ขอบพื้น · ลายพื้น · ทางลาด · ราง · ตะแกรง (role floor_edge / floor_hatch / drain)"""
import os, re, json, math
import ezdxf
from ezdxf.math import Vec2
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union
from .core import *

def floor_edges(m):
    """เส้นขอบพื้น (ก้อน 2c รอบ 3 · Earth 6 ธ.ค. 2569): ขอบผืนพื้นทุกผืนจาก finishes พื้น ยกเว้นขอบที่ติดผืนอื่นระดับเท่ากัน
    (ขอบนอกทางเดิน · ขอบทางลาด/ชานพัก · ธรณีที่ระดับต่างกัน) — ส่วนที่อยู่ใต้ผนัง/เสา/เคาน์เตอร์ ตัดทีหลัง"""
    fl = [(Polygon(f['polygon']), round(f.get('z', 0), 3), bool(f.get('ramp'))) for f in m.get('finishes', []) if f.get('kind') == 'floor' and f.get('polygon')]
    out = []
    for i, (pg, z, rp) in enumerate(fl):
        same = unary_union([q for j, (q, z2, rp2) in enumerate(fl) if j != i and not rp and not rp2 and abs(z2 - z) < 1e-3])
        b = pg.exterior
        if not same.is_empty: b = b.difference(same.buffer(0.16))   # ผืนระดับเท่ากันที่ห่างกันแค่แนวผนังกั้น (≤ 0.15) ถือว่าต่อกัน
        if not b.is_empty: out.append(b)
    return unary_union(out) if out else None


def ramp_info(m):
    """ทางลาด: (polygon, ทิศขึ้น Vec2, ข้อความความชัน) จาก finishes พื้น 'ทางลาด' + ชานพักที่ติดกัน + หมายเหตุ 1:xx ในพื้นโครงสร้าง"""
    out = []
    fl = [f for f in m.get('finishes', []) if f.get('kind') == 'floor' and f.get('polygon')]
    for f in fl:
        rn = f.get('room') or ''
        if 'ทางลาด' not in rn or 'ชานพัก' in rn: continue
        pg = Polygon(f['polygon']); c = pg.centroid
        land = [Polygon(g['polygon']) for g in fl if 'ชานพัก' in (g.get('room') or '') and Polygon(g['polygon']).buffer(0.02).intersects(pg)]
        if land: d = Vec2(land[0].centroid.x - c.x, land[0].centroid.y - c.y)
        else: d = Vec2(1, 0)
        d = Vec2(1 if d.x > 0 else -1, 0) if abs(d.x) >= abs(d.y) else Vec2(0, 1 if d.y > 0 else -1)
        ratio = None
        for sl in m.get('slabs', []):
            if sl.get('polygon') and Polygon(sl['polygon']).buffer(0.01).contains(pg.buffer(-0.05)):
                r_ = re.search(r'1\s*:\s*(\d+)', (sl.get('note') or '') + ' ' + (sl.get('src') or ''))
                if r_: ratio = r_.group(1); break
        out.append((pg, d, f'ลาดขึ้น 1:{ratio}' if ratio else 'ลาดขึ้น'))
    return out


def rm_slope(doc):
    """บล็อก UD-RM-SLOPE: คำ SLOPE สี 2 สูง 0.19 (0.095 ที่ 1:50) จุดวาง = กลางล่างข้อความ (ต้นฉบับ ท12 ชั้น text_s)"""
    if 'UD-RM-SLOPE' in doc.blocks: return
    b = doc.blocks.new('UD-RM-SLOPE')
    b.add_text('SLOPE', height=0.19, dxfattribs={'style': 'Cordia', 'color': 2, 'layer': '0'}).set_placement((0, 0), align=ezdxf.enums.TextEntityAlignment.BOTTOM_CENTER)


def draw_ramps(msp, T, m, k, obst):
    """ทางลาด (ลอกต้นฉบับ ท12 · ข้อ 18): เส้นกลาง สี 1 + บั้งเต็มความกว้าง (ขอบ → เส้นกลาง) ห่าง 0.30 สี 8 (A-FLOR)
    · บั้งและลูกศรชี้ไปทางปลายต่ำ ตามต้นฉบับ (Earth 6 ธ.ค. 2569) · ข้อความ 'ลาดขึ้น 1:12' คงของเรา · คืน obst"""
    for pg, d, txt in ramp_info(m):
        x0_, y0_, x1_, y1_ = pg.bounds; n = Vec2(-d.y, d.x)
        along = (x1_ - x0_) if d.x else (y1_ - y0_); across = (y1_ - y0_) if d.x else (x1_ - x0_)
        start = Vec2(x0_ if d.x > 0 else x1_, (y0_ + y1_) / 2) if d.x else Vec2((x0_ + x1_) / 2, y0_ if d.y > 0 else y1_)
        hw = across / 2; depth = 0.6 * hw; step = 0.30
        msp.add_line(tuple(start), tuple(start + d * along), dxfattribs={'layer': 'A-FLOR', 'color': 1})
        clip = pg.buffer(1e-4)
        hi = start + d * along; i = 0                       # เริ่มจากปลายสูง ยอดบั้งชี้ลง (−d)
        while i * step < along - 1e-6:
            b0 = hi - d * (i * step)
            for sg in (1, -1):
                ln = LineString([tuple(b0 + n * (hw * sg)), tuple(b0 - d * depth)]).intersection(clip)
                if not ln.is_empty and ln.length > 0.01: msp.add_line(ln.coords[0], ln.coords[-1], dxfattribs={'layer': 'A-FLOR', 'color': 8})
            i += 1
        c = start + d * (along / 2); L = min(along * 0.6, 1.4)
        a0, a1 = c + d * (L / 2), c - d * (L / 2)           # หัวลูกศรที่ปลายต่ำ (ต้นฉบับ)
        # ลูกศร SLOPE (ต้นฉบับ ท12 บล็อก SYM RM): เส้นสี 15 + หัวบั้งโปร่ง (ลึก 1.74k กว้าง 3.84k หนา 0.54k) + คำ SLOPE เหนือเส้น — ก้อนลูกศรชี้ 6 ธ.ค. 2569
        msp.add_line(tuple(a0), tuple(a1), dxfattribs={'layer': 'A-FLOR', 'color': 15})
        hd, hw_, th = 1.74 * k, 1.92 * k, 0.54 * k
        msp.add_lwpolyline([tuple(a1 + d * hd - n * hw_), tuple(a1 + d * th - n * 0), tuple(a1 + d * hd + n * hw_), tuple(a1 + d * (hd - th) + n * hw_),
                            tuple(a1 + d * 0), tuple(a1 + d * (hd - th) - n * hw_)], close=True, dxfattribs={'layer': 'A-FLOR', 'color': 15})
        rm_slope(msp.doc)
        sp = c + n * 1.7 * k if d.x else c - n * 1.7 * k
        msp.add_blockref('UD-RM-SLOPE', tuple(sp), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': 10 * k, 'yscale': 10 * k, 'rotation': 0 if d.x else 90})
        rot = 0 if d.x else 90
        tp = c - n * 3.0 * k if d.x else c + n * 3.0 * k          # ใต้เส้นกลาง (ต้นฉบับ)
        T(txt, tuple(tp), h=2 * k, rot=rot)
        obst = obst.union(LineString([tuple(a0), tuple(a1)]).buffer(1.5 * k)).union(Point_(*tp).buffer(8 * k))
    return obst


ROLES = ('floor_edge', 'floor_hatch', 'drain', 'access')


def _ramp_polys(m):
    return [Polygon(f['polygon']) for f in m.get('finishes', []) if f.get('kind') == 'floor' and f.get('polygon') and 'ทางลาด' in (f.get('room') or '')]


def draw_edges(c):
    """ขอบพื้น A-FLOR สี 8 บาง (ข้อ 17 · ต้นฉบับ Floor_line) · ตัดส่วนใต้ผนัง/เสา/ผนังเตี้ย/เคาน์เตอร์
    ทางลาด/ชานพัก + คันขอบ (ผนัง kind other ต่ำกว่าระนาบตัดที่ติดทางลาด) = เส้นขอบ สี 1 (ข้อ 18 — ไม่ใช่ผนัง ไม่ติดป้ายผนัง)"""
    m = c.m; rp = _ramp_polys(m)
    curbs = [LineString(w['path']).buffer(w['t'] / 2, cap_style=2, join_style=2) for w in m.get('walls', [])
             if w.get('kind') == 'other' and len(w.get('path') or []) > 1 and w['top'] < c.P.cut and any(LineString(w['path']).buffer(0.06).intersects(q) for q in rp)]
    special = unary_union(rp + curbs) if (rp or curbs) else Polygon()
    fe = floor_edges(m)
    if fe is not None:
        mask = unary_union([c.wall, c.colu if c.colu is not None else Polygon(), c.lowu if not c.lowu.is_empty else Polygon(), counter_area(m)])
        fe = fe.difference(mask.buffer(0.005))
        if not special.is_empty: fe = fe.difference(unary_union([q.exterior for q in polys(unary_union(rp + curbs))] + [q.exterior for q in rp]).buffer(0.005))
        for g in getattr(fe, 'geoms', [fe]):
            if g.length > 0.03: c.msp.add_lwpolyline(list(g.coords), dxfattribs={'layer': 'A-FLOR'})
    for q in rp + [g for g in polys(unary_union(curbs))] if curbs else rp:
        c.msp.add_lwpolyline(list(q.exterior.coords), close=True, dxfattribs={'layer': 'A-FLOR', 'color': 1})
    c.curbs = curbs


def _tile_origin(c, f):
    """จุดตั้งแนวกระเบื้อง: drawing.tile_origin {id ผืนพื้น: [x, y]} หรือ [x, y] ทั้งแผ่น · ไม่มี = มุมซ้ายล่างของผืน
    (ต้นฉบับ ท12 ตั้งต่อห้องที่ผิวผนังกลาง/แนวหน้าห้องส้วม เช่น ชาย 5.30,4.10 · หญิง 5.40,4.10 · คนพิการ 6.40,3.00 · ทางเข้า 5.40,−0.10)"""
    o = (c.m.get('drawing') or {}).get('tile_origin')
    if isinstance(o, dict) and f['id'] in o: return tuple(o[f['id']])
    if isinstance(o, list): return tuple(o)
    b = Polygon(f['polygon']).bounds
    return (b[0], b[1])


def draw_patterns(c):
    """ลายพื้น A-FLOR-PATT สี 252 (ข้อ 16 · ต้นฉบับ hatch foor): กระเบื้อง = ตาราง 0.30×0.30 (_USER) ทุกผืนที่ spec มี 'กระเบื้อง'
    · ทรายล้าง = AR-SAND สเกล 0.05 · หักผนัง/เสา/ผนังเตี้ย/เคาน์เตอร์/คันขอบ — ไม่หักสุขภัณฑ์ (ต้นฉบับปูต่อใต้ชักโครก/โถปัสสาวะ)
    · ผืนซ้อนกัน (โซนย่อยในห้อง) ใช้ลายของผืนที่มาก่อน · จุดตั้งตารางต่อผืน (_tile_origin)"""
    m = c.m
    cut = unary_union([c.wall, c.colu if c.colu is not None else Polygon(), c.lowu if not c.lowu.is_empty else Polygon(), counter_area(m),
                       unary_union(getattr(c, 'curbs', None) or [Polygon()]), unary_union([p for _, p in c.cut])])
    groups = {}
    for f in m.get('finishes', []):
        if f.get('kind') != 'floor' or not f.get('polygon'): continue
        sp = f.get('spec') or ''
        key = ('tile', _tile_origin(c, f)) if 'กระเบื้อง' in sp else ('sand', None) if 'ทรายล้าง' in sp else None
        if key: groups.setdefault(key, []).append(Polygon(f['polygon']))
    n = 0; done = Polygon()
    for (kind, org), pgs in groups.items():
        reg = unary_union(pgs).difference(cut).difference(done); done = done.union(unary_union(pgs))
        for pg in polys(reg):
            if pg.area < 0.005: continue
            h = c.msp.add_hatch(color=256, dxfattribs={'layer': 'A-FLOR-PATT'})
            if kind == 'tile':
                h.set_pattern_fill('_USER', color=256, scale=1.0, definition=[[0.0, org, (0.0, 0.3), []], [90.0, org, (-0.3, 0.0), []]])
            else:
                h.set_pattern_fill('AR-SAND', color=256, scale=0.05)
            h.paths.add_polyline_path(list(pg.exterior.coords), is_closed=True)
            for ring in pg.interiors: h.paths.add_polyline_path(list(ring.coords), is_closed=True)
            n += 1
    c.info['floor_hatches'] = n


def draw_trench(c):
    """รางตื้นหน้าห้องส้วม (finishes 'รางตื้น … กว้าง x' ไม่มีพิกัด · ข้อ 12): ในโมเดล โซน '(ห้องส้วม)' เว้นแถบรางไว้ (รอยบาก)
    → ราง = กรอบสี่เหลี่ยมของโซน − โซน ส่วนที่ด้านแคบ ≈ กว้างราง (±0.03) (ต้นฉบับ ท12: สี่เหลี่ยมสี 1 y 3.95–4.10) → A-DRAN"""
    m = c.m; n = 0
    ch = [f for f in m.get('finishes', []) if 'รางตื้น' in (f.get('spec') or '') and re.search(r'กว้าง\s*([\d.]+)', f.get('spec') or '')]
    if not ch: return
    wdt = float(re.search(r'กว้าง\s*([\d.]+)', ch[0]['spec']).group(1))
    for z in m.get('finishes', []):
        if z.get('kind') != 'floor' or not z.get('polygon') or '(' not in (z.get('room') or ''): continue
        zp = Polygon(z['polygon']); notch = sbox(*zp.bounds).difference(zp)
        for g in polys(notch):
            x0, y0, x1, y1 = g.bounds; narrow = min(x1 - x0, y1 - y0)
            if abs(narrow - wdt) <= 0.03 and max(x1 - x0, y1 - y0) > 0.5:
                c.msp.add_lwpolyline(list(g.exterior.coords), close=True, dxfattribs={'layer': 'A-DRAN'}); n += 1
    c.info['trench'] = n


def draw_grate(c):
    """แผงเหล็กกล่องติดตั้งเฉียง 45° (ผนัง kind other ที่หมายเหตุมี 'แผง' · ข้อ 19 · ต้นฉบับ P1): ชิ้น 0.075×0.038 หมุน 45° ห่าง 0.10 สี 15 (A-ACCS)"""
    n = 0
    for w in c.m.get('walls', []):
        nt = w.get('note') or ''
        if w.get('kind') != 'other' or 'แผง' not in nt or not re.search(r'เฉียง|45', nt) or len(w.get('path') or []) < 2: continue
        if not (w['bottom'] < c.P.cut < w['top']): continue
        a, b = Vec2(w['path'][0]), Vec2(w['path'][-1]); L = (b - a).magnitude; u = (b - a) / L; nn = u.orthogonal()
        r_r = re.search(r'@\s*([\d.]+)', w.get('note') or ''); sp = float(r_r.group(1)) if r_r else 0.10
        d1 = (u + nn).normalize(); d2 = (u - nn).normalize()
        i = 0
        while i * sp + 0.08 <= L + 1e-6:
            cc = a + u * (i * sp + 0.04)
            pts = [cc - d1 * 0.0375 - d2 * 0.019, cc + d1 * 0.0375 - d2 * 0.019, cc + d1 * 0.0375 + d2 * 0.019, cc - d1 * 0.0375 + d2 * 0.019]
            c.L(pts, 'A-ACCS', close=True, color=15); i += 1; n += 1
    c.info['grate'] = n


def draw_ramp_step(c):
    c.obst = draw_ramps(c.msp, c.T, c.m, c.k, c.obst)
    c.info['ramps'] = len(ramp_info(c.m))

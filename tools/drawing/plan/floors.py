"""ก้อน 5: ขอบพื้น · ลายพื้น · ทางลาด · ราง · ตะแกรง (role floor_edge / floor_hatch / drain)"""
import os, re, json, math
import ezdxf
from ezdxf.math import Vec2
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union
from common.core import *
from ezdxf.tools import pattern as _pat

def floor_edges(m, split=False):
    """เส้นขอบพื้น (ก้อน 2c รอบ 3 · Earth 6 ธ.ค. 2569): ขอบผืนพื้นทุกผืนจาก finishes พื้น ยกเว้นขอบที่ติดผืนอื่นระดับเท่ากัน
    (ขอบนอกทางเดิน · ขอบทางลาด/ชานพัก · ธรณีที่ระดับต่างกัน) — ส่วนที่อยู่ใต้ผนัง/เสา/เคาน์เตอร์ ตัดทีหลัง
    · ผืนระดับเท่ากันที่ห่างกันแค่แนวผนังกั้น (≤ 0.15) ถือว่าต่อกัน แต่ขอบนอกของกลุ่ม (เช่น มุมทางเดินรอบอาคาร) ไม่ถูกกิน
    · split=True → (ขอบต่างระดับ = ติดผืนอื่น → สี 1, ขอบนอกสุด = ไม่มีผืนใดอยู่ถัดไป → สี 8) ตามต้นฉบับ ท12 Floor_line"""
    fl = [(Polygon(f['polygon']), round(f.get('z', 0), 3), bool(f.get('ramp'))) for f in m.get('finishes', []) if f.get('kind') == 'floor' and f.get('polygon')]
    out = []
    for i, (pg, z, rp) in enumerate(fl):
        sl = [q for j, (q, z2, rp2) in enumerate(fl) if j != i and not rp and not rp2 and abs(z2 - z) < 1e-3]
        b = pg.exterior
        if sl:
            same = unary_union(sl)
            grp = unary_union(sl + [pg]).buffer(0.08, join_style=2).buffer(-0.08, join_style=2)
            b = b.difference(same.buffer(0.16).difference(grp.boundary.buffer(0.02)))
        if not b.is_empty: out.append(b)
    if not out: return (None, None) if split else None
    allb = unary_union(out)
    if not split: return allb
    others = unary_union([q for q, _, _ in fl])
    near = unary_union([q.buffer(0.16) for q, _, _ in fl])          # ขอบที่มีผืนอื่นอยู่ถัดไป (ภายใน 0.16)
    inner, outer = [], []
    for g in getattr(allb, 'geoms', [allb]):
        for a, b_ in zip(list(g.coords)[:-1], list(g.coords)[1:]):
            sg = LineString([a, b_])
            if sg.length < 1e-6: continue
            mid = sg.interpolate(0.5, normalized=True); d = Vec2(b_[0] - a[0], b_[1] - a[1]).normalize(); nv = Vec2(-d.y, d.x)
            hits = sum(1 for sgn in (1, -1) if others.buffer(-1e-6).intersects(Point(mid.x + nv.x * 0.08 * sgn, mid.y + nv.y * 0.08 * sgn))
                       or others.distance(Point(mid.x + nv.x * 0.16 * sgn, mid.y + nv.y * 0.16 * sgn)) < 1e-6)
            (inner if hits >= 2 else outer).append(sg)
    inner = [g for sg in inner for g in (lambda r: r if isinstance(r, list) else [r])(_threshold_face(m, sg))]
    inner = [g for g in inner if g.length > 0.03]        # เศษสั้นที่เหลือจากการย้ายไปผิวผนัง/เสา
    U = lambda L: linemerge_(L)
    return U(inner), U(outer)


def _rank(room):
    """ลำดับเจ้าของธรณี: ทางเดินรอบอาคาร 0 < ทางเข้า 1 < ห้อง 2"""
    room = room or ''
    return 0 if 'ทางเดิน' in room else 1 if 'ทางเข้า' in room else 2


def _threshold_face(m, sg):
    """ขอบต่างระดับที่ช่องเปิดอยู่บนแนวกลางผนัง → ย้ายไปผิวผนังฝั่งพื้นลำดับต่ำกว่า (ธรณีเป็นของห้อง)
    ต้นฉบับ ท12 (ภาพ 1 Earth 8 ธ.ค. 2569): โซนปัสสาวะ↔ทางเดิน เส้นที่ผิวนอก 5.90 · ห้องน้ำ↔ทางเข้า ที่ผิว 1.40 · ทางเข้า↔ทางเดิน ที่ผิวนอก −0.10"""
    a, b = Vec2(sg.coords[0]), Vec2(sg.coords[-1]); d = (b - a).normalize(); nv = Vec2(-d.y, d.x); mid = (a + b) / 2
    fl = [(Polygon(f['polygon']), f.get('room')) for f in m.get('finishes', []) if f.get('kind') == 'floor' and f.get('polygon')]
    for w in m.get('walls', []):
        p = w.get('path') or []
        if len(p) < 2 or w.get('kind') == 'other': continue
        for q0, q1 in zip(p, p[1:]):
            wl = LineString([q0, q1]); wd = (Vec2(q1) - Vec2(q0)).normalize()
            if abs(wd.dot(d)) < 0.999 or wl.distance(Point(*mid)) > 1e-3: continue
            ht = w['t'] / 2
            side = {}
            for sgn in (1, -1):
                pt = Point(*(mid + nv * (ht + 0.03) * sgn))
                side[sgn] = next((_rank(r) for pg, r in fl if pg.contains(pt)), None)
            if None in side.values() or side[1] == side[-1]: return sg
            sgn = 1 if side[1] < side[-1] else -1
            off = nv * ht * sgn
            solid = _solid(m)                          # เฉพาะช่วงที่ไม่มีผนังทึบ (ช่องเปิด/ช่องว่างระหว่างผนัง) — ใต้ผนังทึบคงไว้ให้หน้ากากตัด
            keep = sg.intersection(solid.buffer(1e-4)); gap = sg.difference(solid.buffer(1e-4))
            parts = [g for g in getattr(keep, 'geoms', [keep]) if not g.is_empty and g.geom_type == 'LineString']
            for g in getattr(gap, 'geoms', [gap]):
                if g.is_empty or g.geom_type != 'LineString': continue
                sr = next((r_ for r_ in _sills(m) if r_.buffer(1e-3).contains(g.interpolate(0.5, normalized=True))), None)
                if sr is not None:                     # ช่องมีขอบล่าง (บล็อกช่องลม/บล็อกแก้ว): กรอบผนังใต้ช่อง (ต้นฉบับ ท12)
                    parts.append(LineString(list(sr.exterior.coords))); continue
                q = list(g.coords); parts.append(LineString([tuple(Vec2(q[0]) + off), tuple(Vec2(q[-1]) + off)]))
            return parts
    # ไม่มีผนัง: ขอบอยู่ในแนวเสา (ทางเข้าด้านข้าง) → ผิวเสาฝั่งพื้นลำดับต่ำกว่า (ต้นฉบับ: ขอบทางเข้า x −0.10 / 10.90)
    ext = LineString([tuple(a - d * 0.15), tuple(b + d * 0.15)])
    cols = [bx for _, bx in Plan(m).columns() if bx.intersects(ext)]
    if cols:
        side = {}
        for sgn in (1, -1):
            pt = Point(*(mid + nv * 0.15 * sgn))
            side[sgn] = next((_rank(r) for pg, r in fl if pg.contains(pt)), None)
        if None not in side.values() and side[1] != side[-1]:
            sgn = 1 if side[1] < side[-1] else -1
            far = max(((Vec2(q) - a).dot(nv) * sgn for bx in cols for q in bx.exterior.coords), default=0)
            if 0 < far < 0.2:
                off = nv * far * sgn
                return LineString([tuple(a + off), tuple(b + off)])
    return sg


_SILLS = {}
def _sills(m):
    """กรอบผนังใต้ช่องที่มีขอบล่างสูงกว่าพื้น (sill > 0.1) ที่ระนาบตัดผ่านช่อง"""
    k = id(m)
    if k not in _SILLS:
        _SILLS[k] = [Polygon([tuple(d['c0'] + d['n'] * d['w']['t'] / 2), tuple(d['c1'] + d['n'] * d['w']['t'] / 2), tuple(d['c1'] - d['n'] * d['w']['t'] / 2), tuple(d['c0'] - d['n'] * d['w']['t'] / 2)])
                     for d in Plan(m).walls()[3] if d['cutting'] and (d['t'].get('sill') or 0) > 0.1]
    return _SILLS[k]


_SOLID = {}
def _solid(m):
    k = id(m)
    if k not in _SOLID:
        P = Plan(m); cut, low, holes = P.walls()[:3]
        g = unary_union([pg for _, pg in cut] + [pg for _, pg in low])
        if holes is not None: g = g.difference(holes)
        _SOLID[k] = unary_union([g] + [b for _, b in P.columns()])                 # ผนังทึบ (หักช่องเปิดแล้ว) + ผนังเตี้ย + เสา/เสาเอ็น
    return _SOLID[k]


def linemerge_(L):
    from shapely.ops import linemerge
    if not L: return None
    g = linemerge(unary_union(L))
    return g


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
    b.add_text('SLOPE', height=0.19, dxfattribs={'style': 'Cordia', 'color': 2, 'layer': '0', 'width': 0.9}).set_placement((0, 0), align=ezdxf.enums.TextEntityAlignment.BOTTOM_CENTER)


def draw_ramps(msp, T, m, k, obst, tag_at=None):
    """ทางลาด (ลอกต้นฉบับ ท12 · ข้อ 18): พื้นที่ = ผืนทางลาด − คันขอบ · เส้นกลาง สี 1 + บั้ง = hatch _USER 2 ผืน (ครึ่งบน/ครึ่งล่าง)
    เส้นเอียง ±60° จากแนวลาด ระยะ 0.25 สี 8 (A-FLOR · ต้นฉบับ Floor_line) ยอดบั้งชี้ไปปลายสูง เริ่มที่ขอบปลายสูง
    · ลูกศร SLOPE ชี้ปลายต่ำ (Earth 6 ธ.ค. 2569) · ข้อความ 'ลาดขึ้น 1:12' คงของเรา · คืน obst"""
    for pg0, d, txt in ramp_info(m):
        cu = _curbs(m, [pg0])
        pg = pg0.difference(unary_union(cu)) if cu else pg0
        pg = max(polys(pg), key=lambda q: q.area) if not pg.is_empty else pg0
        x0_, y0_, x1_, y1_ = pg.bounds; n = Vec2(-d.y, d.x)
        along = (x1_ - x0_) if d.x else (y1_ - y0_)
        start = Vec2(x0_ if d.x > 0 else x1_, (y0_ + y1_) / 2) if d.x else Vec2((x0_ + x1_) / 2, y0_ if d.y > 0 else y1_)
        hi = start + d * along
        msp.add_lwpolyline([tuple(start), tuple(hi)], dxfattribs={'layer': 'A-FLOR', 'color': 1})
        # ข้อ 5 ผู้ตรวจแยก (8 ธ.ค. 2569): SLOPE เหนือเส้นกลาง · F3 กลางใต้ SLOPE (ต้นฉบับ ห่างเส้นกลาง 4.4 มม.) · 'ลาดขึ้น 1:12' เหนือ SLOPE
        #   บั้ง (hatch) เว้นช่องรอบข้อความทั้งสาม — ไม่วิ่งผ่านตัวหนังสือ
        c = start + d * (along / 2)
        up = n if d.x else -n                                # ทิศ "บน" ของข้อความ (ทางลาดแนวตั้ง: ข้อความหมุน 90°)
        side = Vec2(1, 0) if d.x else Vec2(0, 1)              # ทิศตามบรรทัด
        sp = c + up * 1.7 * k; fp = c - up * 4.4 * k; tp = c + up * 6.0 * k
        def rect(ctr, hw, hh):
            return Polygon([tuple(ctr - side * hw - up * hh), tuple(ctr + side * hw - up * hh), tuple(ctr + side * hw + up * hh), tuple(ctr - side * hw + up * hh)])
        holes = unary_union([rect(sp + up * 1.1 * k, text_w('SLOPE', 1.9 * k) * 0.9 / 2 + 0.8 * k, 1.5 * k), rect(fp, 2.3 * k, 2.3 * k),
                             rect(tp, text_w(txt, 2 * k) / 2 + 0.8 * k, 1.7 * k)])
        cl = LineString([tuple(start - d), tuple(hi + d)])
        for sgn in (1, -1):                                  # ครึ่งฝั่ง +n / −n
            half = [q for q in polys(pg.difference(cl.buffer(1e-6, single_sided=False))) if q.centroid.distance(Point(*(start + n * sgn))) < q.centroid.distance(Point(*(start - n * sgn)))]
            if not half: continue
            dv = d * math.cos(math.radians(60)) - n * (math.sin(math.radians(60)) * sgn)   # ทิศเส้น: จากยอดบนเส้นกลางถอยหลังออกไปหาขอบ → กลับทิศ
            dv = -dv
            ang = math.degrees(math.atan2(dv.y, dv.x)) % 180
            th = math.radians(ang); off = (-math.sin(th), math.cos(th))
            h = msp.add_hatch(color=8, dxfattribs={'layer': 'A-FLOR'})
            h.set_pattern_fill('_USER', color=8, scale=0.25, definition=[[ang, (hi.x / 0.25, hi.y / 0.25), off, []]])
            for q0 in half:
                for q in polys(q0.difference(holes)):
                    h.paths.add_polyline_path(list(q.exterior.coords), is_closed=True)
                    for r_ in q.interiors: h.paths.add_polyline_path(list(r_.coords), is_closed=True)
        L = min(along * 0.6, 1.4)
        a0, a1 = c + d * (L / 2), c - d * (L / 2)           # หัวลูกศรที่ปลายต่ำ (ต้นฉบับ)
        # ลูกศร SLOPE (ต้นฉบับ ท12 บล็อก SYM RM): เส้นสี 15 + หัวบั้งโปร่ง (ลึก 1.74k กว้าง 3.84k หนา 0.54k) + คำ SLOPE เหนือเส้น — ก้อนลูกศรชี้ 6 ธ.ค. 2569
        msp.add_line(tuple(a0), tuple(a1), dxfattribs={'layer': 'A-FLOR', 'color': 15})
        hd, hw_, th = 1.74 * k, 1.92 * k, 0.54 * k
        msp.add_lwpolyline([tuple(a1 + d * hd - n * hw_), tuple(a1 + d * th - n * 0), tuple(a1 + d * hd + n * hw_), tuple(a1 + d * (hd - th) + n * hw_),
                            tuple(a1 + d * 0), tuple(a1 + d * (hd - th) - n * hw_)], close=True, dxfattribs={'layer': 'A-FLOR', 'color': 15})
        rm_slope(msp.doc)
        msp.add_blockref('UD-RM-SLOPE', tuple(sp), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': 10 * k, 'yscale': 10 * k, 'rotation': 0 if d.x else 90})
        rot = 0 if d.x else 90
        T(txt, tuple(tp), h=2 * k, rot=rot)
        if tag_at is not None: tag_at.append(tuple(fp))
        obst = obst.union(LineString([tuple(a0), tuple(a1)]).buffer(1.5 * k)).union(Point_(*tp).buffer(5 * k))
    return obst


ROLES = ('floor_edge', 'floor_hatch', 'drain', 'access')


def _ramp_polys(m):
    return [Polygon(f['polygon']) for f in m.get('finishes', []) if f.get('kind') == 'floor' and f.get('polygon') and 'ทางลาด' in (f.get('room') or '')]


def _curbs(m, rp, cut_z=None):
    """คันขอบข้างทางลาด/ชานพัก = ผนัง kind other ที่ติดผืนทางลาด (ต่ำกว่าระนาบตัด) → รูปทรงหน้าตัดแปลน"""
    return [LineString(w['path']).buffer(w['t'] / 2, cap_style=2, join_style=2) for w in m.get('walls', [])
            if w.get('kind') == 'other' and len(w.get('path') or []) > 1 and (cut_z is None or w['top'] < cut_z)
            and any(LineString(w['path']).buffer(0.06).intersects(q) for q in rp)]


def draw_edges(c):
    """ขอบพื้น A-FLOR (ข้อ 17 · ต้นฉบับ Floor_line): ขอบต่างระดับ สี 1 · ขอบนอกสุด (รอบทางเดิน) สี 8 — ตัดส่วนใต้ผนัง/เสา/ผนังเตี้ย/เคาน์เตอร์
    (เส้นที่ทับผิวผนังพอดีคงไว้ เช่น ขอบหน้าอาคารใต้ฐานแผงเหล็ก — ต้นฉบับลากต่อเนื่อง)
    ทางลาด/ชานพัก: ขอบผืน (หักคันขอบ) + ขอบคันขอบแยกต่อผืน สี 1 (ข้อ 18 — ไม่ใช่ผนัง ไม่ติดป้ายผนัง)"""
    m = c.m; rp = _ramp_polys(m)
    curbs = _curbs(m, rp, c.P.cut)
    cu = unary_union(curbs) if curbs else Polygon()
    inner, outer = floor_edges(m, split=True)
    mask = unary_union([c.wall, c.colu if c.colu is not None else Polygon(), getattr(c, 'lowu_draw', c.lowu) if not c.lowu.is_empty else Polygon(), counter_area(m)])
    mask = mask.buffer(-0.005, join_style=2)
    spec = unary_union(rp).buffer(0.005, join_style=2) if rp else Polygon()
    for g0, col in ((inner, 1), (outer, 8)):
        if g0 is None: continue
        g0 = g0.difference(mask).difference(spec)
        for g in getattr(g0, 'geoms', [g0]):
            if g.geom_type == 'LineString' and g.length > 0.03: c.msp.add_lwpolyline(list(g.coords), dxfattribs={'layer': 'A-FLOR', 'color': col})
    for q in rp:
        for part in polys(q.difference(cu)) + polys(q.intersection(cu)):
            if part.area > 1e-4: c.msp.add_lwpolyline(list(part.exterior.coords), close=True, dxfattribs={'layer': 'A-FLOR', 'color': 1})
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
    door_fr = unary_union([p for w, p in c.cut if w.get('kind') == 'other' and 'ช่องประตู' in (w.get('note') or '')])   # วงกบหน้าห้องส้วม: ต้นฉบับปูลายผ่าน
    wall_h = c.wall.difference(door_fr) if not door_fr.is_empty else c.wall
    cut = unary_union([wall_h, c.colu if c.colu is not None else Polygon(), c.lowu if not c.lowu.is_empty else Polygon(), counter_area(m),
                       unary_union(getattr(c, 'curbs', None) or [Polygon()]), unary_union([p for w, p in c.cut if not (w.get("kind") == "other" and "ช่องประตู" in (w.get("note") or ""))])])
    groups = {}
    for f in m.get('finishes', []):
        if f.get('kind') != 'floor' or not f.get('polygon'): continue
        sp = f.get('spec') or ''
        key = ('tile', _tile_origin(c, f)) if 'กระเบื้อง' in sp else ('sand', f['id']) if 'ทรายล้าง' in sp else None   # ทรายล้างแยกผืน (ทางลาด/ชานพัก — ต้นฉบับ)
        if key: groups.setdefault(key, []).append(Polygon(f['polygon']))
    n = 0; done = Polygon()
    for (kind, org), pgs in groups.items():
        # ปิดร่องแคบ ≤ 0.16 ระหว่างผืนกลุ่มเดียวกัน (รางตื้นหน้าห้องส้วมที่โมเดลเว้นไว้ — ต้นฉบับปูลายผ่านราง) แล้วค่อยหักผนัง
        gp = unary_union(pgs).buffer(0.08, join_style=2).buffer(-0.08, join_style=2) if kind == 'tile' else unary_union(pgs)
        reg = gp.difference(cut).difference(done); done = done.union(gp)
        for pg in polys(reg):
            if pg.area < 0.005: continue
            h = c.msp.add_hatch(color=256, dxfattribs={'layer': 'A-FLOR-PATT'})
            if kind == 'tile':
                # สเกล 0.30 เก็บในตัว hatch (ต้นฉบับ _USER@0.3 — แก้ใน AutoCAD แล้วไม่เพี้ยน) · ezdxf คูณสเกลเข้าจุดฐานด้วย จึงหารไว้ก่อน
                h.set_pattern_fill('_USER', color=256, scale=0.3, definition=[[0.0, (org[0] / 0.3, org[1] / 0.3), (0.0, 1.0), []], [90.0, (org[0] / 0.3, org[1] / 0.3), (-1.0, 0.0), []]])
            else:
                # AR-SAND นิยามหน่วยนิ้ว (acad.pat) × 0.05 = จุดห่าง ~0.1 ม. ตามต้นฉบับ (ค่าตั้งต้น ezdxf เป็น ISO มม. → ห่าง 2.4 ม. = บั๊กเดิม)
                h.set_pattern_fill('AR-SAND', color=256, scale=0.05, definition=_pat.IMPERIAL_PATTERN['AR-SAND'])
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
    c.ramp_tag_at = []
    c.obst = draw_ramps(c.msp, c.T, c.m, c.k, c.obst, tag_at=c.ramp_tag_at)
    c.info['ramps'] = len(ramp_info(c.m))

"""ก้อน 6: สุขภัณฑ์ · เคาน์เตอร์ · ราวจับ · วงหมุนรถเข็น (role fixture / access)"""
import os, re, json, math
import ezdxf
from ezdxf.math import Vec2
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union
from common.core import *

def _ell(c, ax, ay, n=24, a0=0, a1=360):
    return [(c[0] + ax * math.cos(math.radians(a0 + (a1 - a0) * i / n)), c[1] + ay * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def fixture_shapes(kind, mount=None):
    """สัญลักษณ์สุขภัณฑ์ 2D (พิกัดเฉพาะที่ ม.): x = ข้าง · y = ออกจากผนังไปด้านหน้า · (0,0) = กลางหลังชิดผิวผนัง
    คืน [(จุด, ปิด?)] — ขนาดตามสุขภัณฑ์ทั่วไป (วาดเรียบ ๆ เอง · Earth 4 ธ.ค. 2569)"""
    if kind == 'wc':          # หม้อน้ำ + โถรี + ช่องนั่ง
        return [([(-0.22, 0), (0.22, 0), (0.22, 0.18), (-0.22, 0.18)], True),
                (_ell((0, 0.43), 0.18, 0.26, 32, 0, 360), True), (_ell((0, 0.45), 0.11, 0.17, 24), True)]
    if kind == 'urinal':      # โถปัสสาวะแขวนผนัง
        return [([(-0.18, 0), (0.18, 0), (0.18, 0.10)] + _ell((0, 0.10), 0.18, 0.18, 16, 0, 180)[1:] + [(-0.18, 0)], True),
                (_ell((0, 0.11), 0.11, 0.10, 16, 0, 360), True)]
    if kind == 'lavatory' and mount == 'counter':   # อ่างฝังเคาน์เตอร์
        return [([(-0.21, 0.07), (0.21, 0.07), (0.21, 0.45), (-0.21, 0.45)], True), (_ell((0, 0.26), 0.16, 0.12, 24), True)]
    if kind == 'lavatory':    # อ่างแขวนผนัง
        return [([(-0.25, 0), (0.25, 0), (0.25, 0.42), (-0.25, 0.42)], True), (_ell((0, 0.23), 0.18, 0.13, 24), True)]
    if kind == 'floor_drain':
        return [(_ell((0, 0), 0.06, 0.06, 16), True), (_ell((0, 0), 0.035, 0.035, 12), True)]
    return []


FIXT_BLOCK = {('wc', None): 'UD-FX-WC', ('urinal', None): 'UD-FX-UR', ('lavatory', 'counter'): 'UD-FX-LAV-CT', ('lavatory', None): 'UD-FX-LAV-WH',
              ('spray', None): 'UD-FX-CS', ('faucet', None): 'UD-FX-K1', ('faucet', 'wall'): 'UD-FX-K2', ('floor_drain', None): 'UD-FX-FD'}   # 4 ตัวหลัง: ก้อนสุขภัณฑ์ 6 ธ.ค. 2569 (ต้นฉบับ ท12 วาดในแปลน 1:50)
FIXT_SETBACK = {}                      # ระยะเว้นจากผนัง ต่อบล็อก (json 'setback' · คลังฟรี wash-7 = 0.05 · ต้นฉบับ ท12 = 0) — ก้อน 2c
FIXT_COLOR = 146                       # สีสุขภัณฑ์ตามต้นฉบับ ท12 (เลเยอร์ WC-OUTL สี 146 = 0.09 เทา ใน A2R) — ก้อน 2c


def fixture_blocks(doc):
    """บล็อกสุขภัณฑ์ ud_fixtures.dxf — ก้อน 2c: บล็อกจากต้นฉบับ ท12 (COTTO WC · U2-P · อ่าง) แทนคลังฟรี (Earth 6 ธ.ค. 2569)
    คืน {ชื่อบล็อก: (กว้าง, ลึก)} · ไม่มีไฟล์คลัง → {} (ใช้สัญลักษณ์วาดเอง)"""
    kb = os.environ.get('UD_KB_DRAWING')     # บล็อกสุขภัณฑ์จากแบบหน่วยงาน (มียี่ห้อ) เก็บใน _claude_kb/drawing — Earth 6 ธ.ค. 2569
    info = load_lib(doc, 'ud_fixtures_t12', kb) if kb and os.path.exists(os.path.join(kb, 'ud_fixtures_t12.dxf')) else {}
    if not info: info = load_lib(doc, 'ud_fixtures')   # สำรอง: คลังฟรี BLOCKS.dwg ใน repo
    FIXT_SETBACK.clear()
    FIXT_SETBACK.update({b: v.get('setback', 0.05 if b == 'UD-FX-LAV-CT' and 'BLOCKS' in v.get('src', '') else 0.0) for b, v in info.items()})
    return {b: (v['w'], v['d']) for b, v in info.items()}


FAUCET_ON_LAV = 0.06                   # ก๊อกบนอ่าง: จุดวางห่างหลังอ่าง (รูก๊อกบล็อกอ่าง ท12 0.12 − ฐานก๊อกในบล็อก 0.06) · None = ตามโมเดล
COUNTER_COLOR = 15                     # ขอบแผ่นเคาน์เตอร์ (ต้นฉบับ ท12 ชั้น WALL สี 15 · 0.05)
GB_D, GB_FL, GB_FT, GB_R = 0.032, 0.062, 0.012, 0.025   # ราวจับ: ท่อ Ø · หน้าแปลนกว้าง × หนา · รัศมีดัด (แนวศูนย์กลาง · ต้นฉบับ ท12)


def fillet(path, r, n=6):
    """มุมโค้งรัศมี r ที่จุดหักของแนว (ท่อดัด)"""
    out = [path[0]]
    for a, b, c in zip(path, path[1:], path[2:]):
        u, v = (a - b), (c - b)
        if u.magnitude < 1e-9 or v.magnitude < 1e-9: out.append(b); continue
        u, v = u.normalize(), v.normalize(); cs = max(-1.0, min(1.0, u.dot(v))); th = math.acos(cs)
        if th < 1e-3 or th > math.pi - 1e-3: out.append(b); continue
        t = r / math.tan(th / 2); t = min(t, (a - b).magnitude * 0.49, (c - b).magnitude * 0.49)
        p0, p1 = b + u * t, b + v * t; bis = (u + v).normalize(); ctr = b + bis * (t * math.tan(th / 2) / math.sin(th / 2))
        a0, a1 = math.atan2(p0.y - ctr.y, p0.x - ctr.x), math.atan2(p1.y - ctr.y, p1.x - ctr.x)
        da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi; R_ = (p0 - ctr).magnitude
        out += [Vec2(ctr.x + R_ * math.cos(a0 + da * k / n), ctr.y + R_ * math.sin(a0 + da * k / n)) for k in range(n + 1)]
    out.append(path[-1])
    return [tuple(v) for v in out]


def grab_bar(msp, pts, wallgeo, used, reach=0.12):
    """ราวจับในแปลน: แนวศูนย์กลาง pts (จากโมเดล) → ปลายที่ห่างผิวผนัง ≤ reach หักเข้าผนัง (ตั้งฉากกับท่อนปลาย · โค้ง) + หน้าแปลนที่ผิวผนัง
    ปลายที่ชนจุดหักของราวอื่น (used) ร่นเข้า 0.07 ให้พ้นกัน (ต้นฉบับ ท12 ราวตรงคู่มุมห้อง) · เส้นคู่ = ขอบท่อ (buffer ปลายตัด มุมโค้ง)"""
    from shapely.geometry import LineString as LS, Point as Pt
    face = wallgeo.boundary
    path = [Vec2(p) for p in pts]; ends = []
    for i, j in ((0, 1), (-1, -2)):
        p, d = path[i], (path[i] - path[j]).normalize()
        if any((p - u).magnitude < 0.05 for u in used): p = p - d * 0.07; path[i] = p
        best = None
        for n in (Vec2(-d.y, d.x), Vec2(d.y, -d.x)):          # ยิงตั้งฉากทั้งสองข้าง หาผิวผนังที่ใกล้สุด
            hit = LS([tuple(p), tuple(p + n * reach)]).intersection(face)
            if hit.is_empty: continue
            q = min([Vec2(g.x, g.y) for g in getattr(hit, 'geoms', [hit]) if g.geom_type == 'Point'], key=lambda v: (v - p).magnitude, default=None)
            if q is not None and (best is None or (q - p).magnitude < (best - p).magnitude): best = q
        if best is not None and not wallgeo.contains(Pt(p.x, p.y)):
            ends.append((best, p)); used.append(Vec2(pts[i]))
            if i == 0: path.insert(0, best)
            else: path.append(best)
    line = LS(fillet(path, GB_R))
    if line.length < 1e-3: return []
    sk = line.buffer(GB_D / 2, cap_style=2, join_style=1, resolution=8)
    out = [sk]
    for g in polys(sk):
        msp.add_lwpolyline(list(g.exterior.coords), close=True, dxfattribs={'layer': 'A-FIXT', 'color': FIXT_COLOR})   # สี 146 เส้นบาง (ต้นฉบับ · ภาพ 2 Earth 8 ธ.ค. 2569)
    for q, p in ends:                          # หน้าแปลน: สี่เหลี่ยมแนบผิวผนัง
        n = (p - q).normalize(); t = Vec2(-n.y, n.x)
        fl = [q + t * (GB_FL / 2), q - t * (GB_FL / 2), q - t * (GB_FL / 2) + n * GB_FT, q + t * (GB_FL / 2) + n * GB_FT]
        msp.add_lwpolyline([tuple(v) for v in fl], close=True, dxfattribs={'layer': 'A-FIXT', 'color': FIXT_COLOR})
        out.append(Polygon([tuple(v) for v in fl]))
    return out


def fold_bar(msp, pts):
    """ราวจับแบบพับได้ (ภาพ 2 Earth 8 ธ.ค. 2569 · ต้นฉบับ ท12 RAL.2): ในแปลนเขียนในท่าพับขึ้น = ท่อเดี่ยวตั้งฉากผนังกลางระหว่างขาราว
    ยื่นจากผิวผนัง = ระยะราว + 0.054 (หัวบานพับ) · กล่องบานพับ 3 ช่อง (กว้าง 0.115 × 0.038 ห่างผนัง 0.051) · หน้าแปลนคู่ 0.062×0.012 ที่ ±0.038
    · ขีดขวางท่อห่างปลาย 0.094 · สี 146 — pts = แนวราว U จากโมเดล (ผนัง → ยื่น → ขวาง → ผนัง)"""
    P = [Vec2(p) for p in pts]
    a, b = P[0], P[-1]; c = (a + b) / 2                       # กลางขาราวที่ผิวผนัง (U ตั้ง: a = b)
    F = (P[1] - P[0]).normalize(); T = Vec2(-F.y, F.x); L = (P[1] - P[0]).magnitude
    A = {'layer': 'A-FIXT', 'color': FIXT_COLOR}
    W = lambda pts_, close=False: msp.add_lwpolyline([tuple(v) for v in pts_], close=close, dxfattribs=A)
    at = lambda u, v: c + T * u + F * v                       # u ตามผนัง · v ออกจากผนัง
    tip = L + 0.054; r = GB_D / 2
    for u in (-r, r): W([at(u, 0.089), at(u, tip)]); W([at(u, 0.012), at(u, 0.051)])
    W([at(-r, tip), at(r, tip)]); W([at(-r, tip - 0.094), at(r, tip - 0.094)])
    for u0, u1 in ((-0.0575, -0.019), (-0.019, 0.019), (0.019, 0.0575)): W([at(u0, 0.051), at(u1, 0.051), at(u1, 0.089), at(u0, 0.089)], True)
    for u in (-0.054, -0.022, 0.022, 0.054): W([at(u, 0.012), at(u, 0.051)])
    for uc in (-0.038, 0.038): W([at(uc - 0.031, 0), at(uc + 0.031, 0), at(uc + 0.031, 0.012), at(uc - 0.031, 0.012)], True)
    return [Polygon([tuple(at(-0.06, 0)), tuple(at(0.06, 0)), tuple(at(0.06, tip)), tuple(at(-0.06, tip))])]


def draw_mirrors(msp, m, wallgeo, t1=0.025, t2=0.005):
    """กระจกเงา (finishes spec มี "กระจกเงา" · place panel xyz/w/rot): แถบ t1 + t2 จากผิวผนังเข้าห้อง (ต้นฉบับ ท12 · สี 146)"""
    from shapely.geometry import Point as Pt
    from shapely.ops import nearest_points
    n = 0
    for a in m.get('finishes', []):
        if 'กระจกเงา' not in (a.get('spec') or ''): continue
        for pc in a.get('place', []):
            if pc.get('shape') != 'panel' or pc.get('rot') is None: continue
            F = Vec2.from_deg_angle(pc['rot']); R = Vec2(F.y, -F.x); c = Vec2(pc['xyz'][0], pc['xyz'][1])
            # ผิวผนังด้านหลังกระจก: จุดบนผิวที่ใกล้ที่สุดในแนว −F
            q = nearest_points(wallgeo.boundary, Pt(c.x, c.y))[0]; c = c - F * F.dot(c - Vec2(q.x, q.y))
            hw = pc['w'] / 2
            for d0, d1 in ((0, t1), (t1, t1 + t2)):
                msp.add_lwpolyline([tuple(c + R * x + F * y) for x, y in ((-hw, d0), (hw, d0), (hw, d1), (-hw, d1))], close=True,
                                   dxfattribs={'layer': 'A-FIXT', 'color': FIXT_COLOR})
            n += 1
    return n


def bname_fd_missing(lib): return 'UD-FX-FD' not in lib


def draw_fixtures(msp, m, wallgeo):
    """สุขภัณฑ์ (mep.plumbing.fixtures) + เคาน์เตอร์ + ราวจับ + วงหมุนรถเข็น Ø1.50 ห้องคนพิการ → เลเยอร์ A-FIXT
    คืน (พื้นที่สุขภัณฑ์สำหรับหลบข้อความ, ข้อมูลสรุป)"""
    from shapely.ops import polylabel
    pl = m.get('mep', {}).get('plumbing', {}) or {}; types = pl.get('fixture_types', {}) or {}
    foot, n, info = [], 0, {}
    L = lambda pts, close: msp.add_lwpolyline(pts, close=close, dxfattribs={'layer': 'A-FIXT'})
    LC = lambda pts: msp.add_lwpolyline(pts, close=True, dxfattribs={'layer': 'A-FIXT', 'color': COUNTER_COLOR})   # เคาน์เตอร์สี 15 บาง (ต้นฉบับ WALL สี 15)
    lib = fixture_blocks(msp.doc); ctr = counter_area(m); info['under_counter'] = []
    from shapely.geometry import Point as _Pt
    for f in pl.get('fixtures', []):
        t = types.get(f['type'], {}); kind = t.get('kind', '')
        if kind in FIXT_SKIP and FIXT_BLOCK.get((kind, t.get('mount'))) not in lib and FIXT_BLOCK.get((kind, None)) not in lib: continue   # ไม่มีบล็อก (คลังฟรี) → ไม่เขียน
        if kind == 'floor_drain' and ctr.buffer(0.01).contains(_Pt(f['xyz'][0], f['xyz'][1])):   # ตะแกรงพื้นใต้เคาน์เตอร์: วาดเทาตามต้นฉบับ ท12 (Earth 6 ธ.ค. 2569 รอบ 2 · เดิมไม่วาด)
            info['under_counter'].append(f['id'])
            if bname_fd_missing(lib): continue                 # คลังฟรีไม่มีบล็อกเทา → ไม่วาด (เส้นทึบจะดูเหมือนอยู่บนเคาน์เตอร์)
        bname = FIXT_BLOCK.get((kind, t.get('mount') if kind in ('lavatory', 'faucet') else None)) or FIXT_BLOCK.get((kind, None))
        sh = None if bname in lib else fixture_shapes(kind, t.get('mount'))
        if not sh and bname not in lib: continue
        o = Vec2(f['xyz'][0], f['xyz'][1]); rot = f.get('rot')
        if rot is None and kind == 'faucet':          # ก๊อกบนอ่าง: หันตามอ่างที่ใกล้ที่สุด
            lv = [g for g in pl.get('fixtures', []) if types.get(g['type'], {}).get('kind') == 'lavatory' and g.get('rot') is not None]
            g = min(lv, key=lambda g: (g['xyz'][0] - o.x) ** 2 + (g['xyz'][1] - o.y) ** 2, default=None)
            if g is not None and math.hypot(g['xyz'][0] - o.x, g['xyz'][1] - o.y) < 0.4:
                rot = g['rot']
                if 'UD-FX-K1' in lib and FIXT_BLOCK.get((types[g['type']]['kind'], types[g['type']].get('mount'))) in lib:   # ก๊อกวางที่รูก๊อกของบล็อกอ่าง (ต้นฉบับ ท12)
                    gF = Vec2.from_deg_angle(rot); q = Vec2(g['xyz'][0], g['xyz'][1]); o = q + gF * (gF.dot(o - q) if FAUCET_ON_LAV is None else FAUCET_ON_LAV)
        if rot is None and kind == 'floor_drain': rot = -90   # วางไม่หมุน
        if rot is None: F, R = Vec2(0, 1), Vec2(1, 0)
        else:
            F = Vec2.from_deg_angle(rot); R = Vec2(F.y, -F.x)
            from shapely.geometry import Point
            for _ in range(80 if kind not in ('faucet', 'floor_drain') else 0):                       # เลื่อนออกจากเนื้อผนังให้หลังสุขภัณฑ์ชิดผิวผนัง
                if not wallgeo.contains(Point(o.x, o.y)): break
                o = o + F * 0.005
        if bname in lib:                              # บล็อกจากคลัง ud_fixtures.dxf: (0,0) = กลางหลัง หันหน้า −Y
            o = o + F * FIXT_SETBACK.get(bname, 0.0)
            msp.add_blockref(bname, tuple(o), dxfattribs={'layer': 'A-FIXT', 'color': FIXT_COLOR, 'rotation': (rot if rot is not None else -90) + 90})
            w, dd = lib[bname]; foot.append(Polygon([tuple(o + R * x + F * y) for x, y in ((-w / 2, 0), (w / 2, 0), (w / 2, dd), (-w / 2, dd))]))
        else:
            for pts, close in sh:
                L([tuple(o + R * x + F * y) for x, y in pts], close)
            foot.append(Polygon([tuple(o + R * x + F * y) for pts, _ in sh for x, y in pts]).convex_hull)
        n += 1
    info['fixtures'] = n
    ct = 0
    for c in m.get('finishes', []):            # เคาน์เตอร์: เส้นขอบแผ่นบน (ต่ำกว่าระนาบตัด)
        if c.get('kind') != 'counter': continue
        for r_ in c.get('rects', []): LC([(r_[0], r_[1]), (r_[2], r_[1]), (r_[2], r_[3]), (r_[0], r_[3])]); foot.append(sbox(*r_).exterior.buffer(0.01)); ct += 1
        if c.get('polygon'): LC([tuple(p) for p in c['polygon']]); foot.append(Polygon(c['polygon']).exterior.buffer(0.01)); ct += 1
    info['counters'] = ct
    info['mirrors'] = draw_mirrors(msp, m, wallgeo)
    gb = 0; used = []
    for a in m.get('finishes', []):            # ราวจับ: ท่อ Ø0.032 เส้นคู่ + ปลายหักเข้าผนัง + หน้าแปลน (ต้นฉบับ ท12)
        if not re.search(r'ราวจับ', a.get('spec', '')): continue
        for pc in a.get('place', []):
            for seg in pc.get('segs', []):
                pts = []
                for q in seg:
                    if not pts or abs(pts[-1][0] - q[0]) + abs(pts[-1][1] - q[1]) > 1e-4: pts.append((q[0], q[1]))
                if len(pts) < 2: continue
                if 'พับ' in a.get('spec', '') and len(pts) >= 3:     # U นอน (4 จุดในแปลน) หรือ U ตั้ง (3 จุด ผนัง → ยื่น → ผนัง · Earth 11 ธ.ค. 2569)
                    es = fold_bar(msp, pts); foot += es; gb += 1; continue
                es = grab_bar(msp, pts, wallgeo, used); foot += es; gb += bool(es)
    info['grab_bars'] = gb
    tc, tcg = [], []
    for fl in m.get('finishes', []):           # วงหมุนรถเข็น Ø1.50 (กฎกระทรวงสิ่งอำนวยความสะดวกฯ) — Earth 5 ธ.ค. 2569
        if fl.get('kind') != 'floor' or 'คนพิการ' not in (fl.get('room') or '') or not fl.get('polygon'): continue
        free = Polygon(fl['polygon']).buffer(-0.05)
        for g in foot: free = free.difference(g)
        if free.is_empty: continue
        big = max(polys(free), key=lambda q: q.area); c = polylabel(big, tolerance=0.005)
        c = _fit_in_room(c, Polygon(fl['polygon']), wallgeo, 0.75)   # วงต้องไม่ชนผนัง (Earth 20 ธ.ค. 2569 รอบ 2 · ต้นฉบับ A.6.02 วงชิดผนังแต่ไม่ทับ)
        _turn_circle(msp, (c.x, c.y), 0.75, wallgeo)   # ต้นฉบับ: ชั้น 8 HIDDEN2
        tc.append(dict(room=fl['room'], center=(round(c.x, 3), round(c.y, 3)), clear=round(big.exterior.distance(c), 3)))
        tcg.append(Point_(c.x, c.y).buffer(0.75).exterior.buffer(0.01))
    info['turning_circles'] = tc
    return unary_union(foot) if foot else None, info, unary_union(tcg) if tcg else None



ROLES = ('fixture', 'access')


def draw(c):
    allwall = unary_union([p for _, p in c.cut] + [p for _, p in c.low])
    c.fx_geo, fx_info, c.tc_geo = draw_fixtures(c.msp, c.m, allwall)
    c.info.update(fx_info)


def _fit_in_room(c, floor, wallgeo, r):
    """ศูนย์วงหมุน: ถ้าวงล้นเข้าผนัง/เสา → เลื่อนไปจุดที่ใกล้ที่สุดซึ่งวงทั้งวงอยู่ในห้อง (ทับสุขภัณฑ์/ราวได้ ตามต้นฉบับ ท12)"""
    from shapely.geometry import Point
    from shapely.ops import nearest_points
    room = floor.difference(wallgeo) if wallgeo is not None else floor
    ok = room.buffer(-(r + 0.002), 64)
    if ok.is_empty or ok.contains(c): return c
    return nearest_points(ok, c)[0]


def _turn_circle(msp, c, r, wallgeo):
    """วงหมุนรถเข็น: ส่วนที่เข้าไปในผนัง/เสาไม่วาด (Earth 20 ธ.ค. 2569 "เส้นวงรถเข็นทะลุกำแพง") · ไม่ชนผนัง = วงกลมเดิม"""
    import math
    from shapely.geometry import Point
    A = {'layer': 'A-ACCS', 'linetype': 'HIDDEN'}
    ring = Point(*c).buffer(r, 720).exterior
    if wallgeo is None or not ring.intersects(wallgeo):
        msp.add_circle(c, r, dxfattribs=A); return 0
    out = ring.difference(wallgeo)
    ang = lambda p: math.degrees(math.atan2(p[1] - c[1], p[0] - c[0])) % 360
    n = 0
    for g in getattr(out, 'geoms', [out]):
        if g.is_empty or g.length < 0.01: continue
        cs = list(g.coords); a0, a1, am = ang(cs[0]), ang(cs[-1]), ang(cs[len(cs) // 2])
        if not ((am - a0) % 360 < (a1 - a0) % 360): a0, a1 = a1, a0      # ทวนเข็มจาก a0 ถึง a1 ต้องผ่านจุดกลาง
        msp.add_arc(c, r, a0, a1, dxfattribs=A); n += 1
    return n

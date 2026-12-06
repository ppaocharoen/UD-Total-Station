"""ก้อน 6: สุขภัณฑ์ · เคาน์เตอร์ · ราวจับ · วงหมุนรถเข็น (role fixture / access)"""
import os, re, json, math
import ezdxf
from ezdxf.math import Vec2
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union
from .core import *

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


FIXT_BLOCK = {('wc', None): 'UD-FX-WC', ('urinal', None): 'UD-FX-UR', ('lavatory', 'counter'): 'UD-FX-LAV-CT', ('lavatory', None): 'UD-FX-LAV-WH'}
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


def draw_fixtures(msp, m, wallgeo):
    """สุขภัณฑ์ (mep.plumbing.fixtures) + เคาน์เตอร์ + ราวจับ + วงหมุนรถเข็น Ø1.50 ห้องคนพิการ → เลเยอร์ A-FIXT
    คืน (พื้นที่สุขภัณฑ์สำหรับหลบข้อความ, ข้อมูลสรุป)"""
    from shapely.ops import polylabel
    pl = m.get('mep', {}).get('plumbing', {}) or {}; types = pl.get('fixture_types', {}) or {}
    foot, n, info = [], 0, {}
    L = lambda pts, close: msp.add_lwpolyline(pts, close=close, dxfattribs={'layer': 'A-FIXT'})
    lib = fixture_blocks(msp.doc); ctr = counter_area(m); info['under_counter'] = []
    from shapely.geometry import Point as _Pt
    for f in pl.get('fixtures', []):
        t = types.get(f['type'], {}); kind = t.get('kind', '')
        if kind in FIXT_SKIP: continue
        if kind == 'floor_drain' and ctr.buffer(0.01).contains(_Pt(f['xyz'][0], f['xyz'][1])):   # ตะแกรงพื้นใต้เคาน์เตอร์ถูกบัง (Earth 6 ธ.ค. 2569)
            info['under_counter'].append(f['id']); continue
        bname = FIXT_BLOCK.get((kind, t.get('mount') if kind == 'lavatory' else None)) or FIXT_BLOCK.get((kind, None))
        sh = None if bname in lib else fixture_shapes(kind, t.get('mount'))
        if not sh and bname not in lib: continue
        o = Vec2(f['xyz'][0], f['xyz'][1]); rot = f.get('rot')
        if rot is None: F, R = Vec2(0, 1), Vec2(1, 0)
        else:
            F = Vec2.from_deg_angle(rot); R = Vec2(F.y, -F.x)
            from shapely.geometry import Point
            for _ in range(80):                       # เลื่อนออกจากเนื้อผนังให้หลังสุขภัณฑ์ชิดผิวผนัง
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
        for r_ in c.get('rects', []): L([(r_[0], r_[1]), (r_[2], r_[1]), (r_[2], r_[3]), (r_[0], r_[3])], True); foot.append(sbox(*r_).exterior.buffer(0.01)); ct += 1
        if c.get('polygon'): L([tuple(p) for p in c['polygon']], True); foot.append(Polygon(c['polygon']).exterior.buffer(0.01)); ct += 1
    info['counters'] = ct
    gb = 0
    for a in m.get('finishes', []):            # ราวจับ: ภาพฉายแนวนอน เยื้องจากผิวผนัง 0.04
        if not re.search(r'ราวจับ', a.get('spec', '')): continue
        for pc in a.get('place', []):
            for seg in pc.get('segs', []):
                pts = []
                for q in seg:
                    if not pts or abs(pts[-1][0] - q[0]) + abs(pts[-1][1] - q[1]) > 1e-4: pts.append((q[0], q[1]))
                if len(pts) < 2: continue
                ls = LineString(pts); cands = [ls.offset_curve(0.04), ls.offset_curve(-0.04)]
                best = min(cands, key=lambda g: g.intersection(wallgeo).length)
                L(list(best.coords), False); foot.append(best.buffer(0.02)); gb += 1
    info['grab_bars'] = gb
    tc, tcg = [], []
    for fl in m.get('finishes', []):           # วงหมุนรถเข็น Ø1.50 (กฎกระทรวงสิ่งอำนวยความสะดวกฯ) — Earth 5 ธ.ค. 2569
        if fl.get('kind') != 'floor' or 'คนพิการ' not in (fl.get('room') or '') or not fl.get('polygon'): continue
        free = Polygon(fl['polygon']).buffer(-0.05)
        for g in foot: free = free.difference(g)
        if free.is_empty: continue
        big = max(polys(free), key=lambda q: q.area); c = polylabel(big, tolerance=0.005)
        msp.add_circle((c.x, c.y), 0.75, dxfattribs={'layer': 'A-ACCS', 'linetype': 'HIDDEN'})   # ต้นฉบับ: ชั้น 8 HIDDEN2
        tc.append(dict(room=fl['room'], center=(round(c.x, 3), round(c.y, 3)), clear=round(big.exterior.distance(c), 3)))
        tcg.append(Point_(c.x, c.y).buffer(0.75).exterior.buffer(0.01))
    info['turning_circles'] = tc
    return unary_union(foot) if foot else None, info, unary_union(tcg) if tcg else None



ROLES = ('fixture', 'access')


def draw(c):
    allwall = unary_union([p for _, p in c.cut] + [p for _, p in c.low])
    c.fx_geo, fx_info, c.tc_geo = draw_fixtures(c.msp, c.m, allwall)
    c.info.update(fx_info)

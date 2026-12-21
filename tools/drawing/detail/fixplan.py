"""ก้อน 6a: A.6.03 แปลนตำแหน่งสุขภัณฑ์ (ต้นฉบับ ท12 PDF หน้า 19 · DXF กรอบ 1:50) — สกิล dw-detail

ใช้รูปทรงจากโมดูลแปลน (plan/) ชุดเดียวกับ A.2.01 แต่:
- เฉพาะภายในอาคาร: ไม่เขียนทางเดินรอบอาคาร ทางลาด ชานพัก และผนัง/คันขอบนอกกรอบผนังอาคาร (ต้นฉบับมีทางเดินแต่ตารางทับ — เอาออกเพื่อให้ตารางวางข้างรูปได้ที่ 1:50)
- ไม่มี: ลายพื้น ป้ายห้อง ป้ายผนัง ป้ายชี้ แนวตัด เลขประตู เส้นฉาย ตารางวัสดุ
- มี: รหัสสุขภัณฑ์ (WC. LAV.1 K.1 …) สี 4 สูง 2 มม. กลางข้อความ · มิติตำแหน่งสุขภัณฑ์ · มิติกริดบน/ซ้าย · ลูกศร SLOPE 1:100 · ตารางรายการประกอบแบบ

กติกา (วัดจากต้นฉบับ A.6.03)
- รหัส: WC ห่างหลัง 0.46 · CS 0.28 · UR 0.46 · อ่างบนเคาน์เตอร์ 0.72 × ความลึกเคาน์เตอร์ · อ่างแขวน 0.36 · ก๊อกอ่าง K.1 ที่ตัวก๊อก
  · ก๊อกผนัง K.2 หน้า 0.14 ข้าง 0.13 (ฝั่งห่างผนัง) · ตะแกรง FD. แนวทแยง 0.17 ฝั่งโล่ง · กระจกเงา M.x แถวเดียวกับ K.1 (ห่างผนัง 0.10) เลื่อนหาช่องว่างใกล้กลางบาน
  · ราวจับ RAL.x ข้างช่วงราว ห่าง 0.06 ฝั่งห้อง (ช่วงละ 1 ป้าย)
- มิติ: ห้องส้วมแถวผนังนอก = แถว 1 CS→WC→ผิวห้องฝั่งตรงข้าม (จุดกลมที่ศูนย์สุขภัณฑ์) ห่างผิวผนังนอก 5.1 มม. · แถว 2 ความกว้างสุทธิห้อง +6.7 มม.
  · แถวสุขภัณฑ์ชนิดเดียวกันตามผนัง (โถปัสสาวะ ≥ 2) = ผิวผนังปลายห้อง → ศูนย์ → ศูนย์ (คู่หันหน้าเข้าหากันเลือกแถวผนังนอก)
  · เคาน์เตอร์ = ปลาย → ศูนย์อ่าง → ปลาย ห่างขอบหน้าเคาน์เตอร์ 6 มม. · อ่าง ≥ 3 เพิ่มแถวยาวรวม +5.2 มม.
  · ก๊อกผนังในอาคาร = ผิวผนังตั้งฉากใกล้สุด → ก๊อก เส้นมิติห่างก๊อก 0.375 ไปทางหน้า
  · ห้องที่มีแบบขยายของตัวเอง (drawing.details[].floor เช่น ห้องน้ำคนพิการ A.6.02) — มีรหัส ไม่มีมิติ ไม่มีลูกศร SLOPE
- ลูกศร SLOPE 1:100 (สี 1): ห้องเปียกละ 1 ลูก (ผืนพื้นหักผนังเต็มแนว = ห้องส้วมแยกกัน) ชี้หาตะแกรง/รางใกล้สุด
  · ชี้ตั้งฉากรางพอดี → เอียง 22.5° ไปทางตะแกรงของรางที่อยู่ห่างกลางอาคารกว่า (ต้นฉบับ: ส้วมชายเอียงซ้าย หญิงเอียงขวา)
  · แก้ต่อโครงการ drawing.fixplan.slopes [[x, y, องศา]] = กลางลูกศร + ทิศลาดลง · ห้องที่มีจุดในรายการใช้ตามรายการแทนอัตโนมัติ
  · เป้า = ตะแกรงในห้อง (ไม่นับตะแกรงใต้เคาน์เตอร์) → ไม่มี = รางหรือตะแกรงใกล้สุด
- ภาพพื้นหลัง (Earth 13 ธ.ค. 2569 · วัดเส้นต่อเส้นจาก DXF ต้นฉบับ): ขอบพื้นจากโมเดลเต็มแล้วตัดนอกกรอบผนัง (detail_edges — ธรณีที่ผิวผนังแบบ A.2.01)
  · ปากกา bg_pens: ขอบผนังตัด 8 · ขอบพื้นนอก 8 · ที่เหลือของตัวอาคาร 146 (เสา เสาเอ็น ประตู ราง กระจก บล็อก ราวจับ เคาน์เตอร์ ธรณี) — ใช้ซ้ำกับแบบขยายอื่น
- ตาราง "รายการประกอบแบบ" ขวาบน กว้าง 120.9 มม. (เลข 8.6 · สัญลักษณ์ 15.0) หัว 7.64 แถว 5.55 มม. · ข้อความสั้น = คำอธิบายก่อน "ยี่ห้อ"
  แก้ต่อโครงการ drawing.fixplan.table {รหัส: ข้อความ} · หมายเหตุท้ายตาราง drawing.fixplan.note
"""
import math, re
from ezdxf.math import Vec2
from shapely.geometry import Point, LineString, Polygon, box as sbox
from shapely.ops import unary_union, polylabel
from common.core import *
from common import grid
from plan import walls, doors, fixtures, floors
from plan.dims import chain, pairs, EXT_DIM_MM

ROLES = ('fix_label', 'fix_dims', 'slope', 'fix_table')
TXT_C = 4                     # รหัสสุขภัณฑ์ สี 4 (ต้นฉบับ MTEXT ตัวอักษร)
ROW1_MM, ROW_GAP_MM = 5.1, 6.7
CNT_ROW_MM, CNT_TOT_MM = 6.0, 5.2
KIND_ORDER = ['wc', 'lavatory', 'faucet', 'urinal', 'spray', 'mirror', 'floor_drain', 'rail']
NOTE = 'หมายเหตุ : ดูรายละเอียดแผ่นรายการสุขภัณฑ์และอุปกรณ์ในห้องน้ำเพิ่มเติม'


# ---------------- โมเดลเฉพาะภายในอาคาร ----------------
def interior_model(m):
    P = Plan(m)
    tall = [w for w in m.get('walls', []) if len(w.get('path') or []) > 1 and w.get('top', 0) >= P.cut and w['bottom'] < P.cut]
    xs = [q[0] for w in tall for q in w['path']]; ys = [q[1] for w in tall for q in w['path']]
    bx = sbox(min(xs) - 0.11, min(ys) - 0.11, max(xs) + 0.11, max(ys) + 0.11)
    m2 = dict(m)
    m2['finishes'] = [f for f in m.get('finishes', []) if not (f.get('kind') == 'floor' and f.get('polygon') and not bx.contains(Polygon(f['polygon']).representative_point()))]
    m2['walls'] = [w for w in m.get('walls', []) if not w.get('path') or bx.contains(LineString(w['path']).interpolate(0.5, normalized=True))]
    inner = unary_union([Polygon(f['polygon']) for f in m2['finishes'] if f.get('kind') == 'floor' and f.get('polygon')])
    return m2, inner


def fx_code(key):
    r = re.match(r'^([A-Z]+)(\d*)$', key)
    return f'{r.group(1)}.{r.group(2)}' if r and r.group(2) else f'{key}.'


def items(m):
    """รายการสัญลักษณ์: [{code kind desc pts}] — สุขภัณฑ์จาก fixture_types · กระจก/ราวจับจาก finishes (รหัสในวงเล็บ spec)"""
    pl = (m.get('mep') or {}).get('plumbing') or {}; types = pl.get('fixture_types') or {}
    out = {}
    for f in pl.get('fixtures', []):
        t = types.get(f['type'], {}); code = fx_code(f['type'])
        it = out.setdefault(code, dict(code=code, kind=t.get('kind', ''), mount=t.get('mount'), desc=t.get('desc', ''), fx=[]))
        it['fx'].append(f)
    for a in m.get('finishes', []):
        r = re.search(r'\(([A-Z]+\.\d+)\)\s*$', a.get('spec') or '')
        if not r: continue
        kind = 'mirror' if 'กระจก' in a['spec'] else 'rail' if 'ราวจับ' in a['spec'] else None
        if not kind: continue
        out.setdefault(r.group(1), dict(code=r.group(1), kind=kind, desc=a['spec'][:r.start()].strip(), fin=a))
    def key(it):
        k = KIND_ORDER.index(it['kind']) if it['kind'] in KIND_ORDER else 99
        n = re.sub(r'\D', '', it['code']); return (k, int(n) if n else 0, it['code'])
    return sorted(out.values(), key=key)


def short_desc(it, ov):
    if it['code'] in ov: return ov[it['code']]
    d = re.split(r'\s+ยี่ห้อ\s', it['desc'] or '')[0].strip()
    return re.sub(r'\s*\((?:[A-Z]+\.\d+(?:\s*/\s*[A-Z.\d]+)*)\)\s*$', '', d)


# ---------------- ช่วยรูปทรง ----------------
def _F(rot): return Vec2.from_deg_angle(rot) if rot is not None else Vec2(0, 1)


def text_box(at, txt, h, pad):
    w = text_w(txt, h) / 2 + pad; hh = h / 2 + pad
    return sbox(at[0] - w, at[1] - hh, at[0] + w, at[1] + hh)


def cells(c):
    """ห้อง/ช่อง: ผืนพื้นภายใน − รอยผนังเต็มแนว (ไม่หักช่องประตู → ห้องส้วมแยกกัน) → [(ผืน, ชิ้น)]"""
    wl = unary_union([LineString(w['path']).buffer(w['t'] / 2, cap_style=2, join_style=2) for w in c.m.get('walls', [])
                      if len(w.get('path') or []) > 1 and w.get('t') and w['bottom'] < c.P.cut < w['top']]).buffer(0.06, join_style=2)   # ปิดช่องเล็ก ≤ 0.12 (ช่องข้างวงกบห้องส้วม)
    out = []
    for f in c.P.floors():
        g = Polygon(f['polygon']).difference(wl)
        for q in polys(g):
            if q.area > 0.3: out.append((f, q.buffer(0.06, join_style=2).intersection(Polygon(f['polygon']))))
    return out


def span(q, o, F, d=0.3):
    """ช่วงของชิ้นห้อง q ตามแนวผนัง ที่เส้นขนานผนังห่างหลังสุขภัณฑ์ d (ไม่ใช้ bounds — มุมห้องที่เว้าทำให้เกิน)"""
    U = Vec2(F.y, -F.x); p = o + F * d
    seg = LineString([tuple(p - U * 30), tuple(p + U * 30)]).intersection(q)
    parts = [g for g in getattr(seg, 'geoms', [seg]) if g.length > 0]
    part = min(parts, key=lambda g: g.distance(Point(p.x, p.y)), default=None)
    if part is None: return None
    ax = 0 if abs(U.x) > 0.9 else 1
    vs = [xy[ax] for xy in part.coords]; return min(vs), max(vs)


def detail_floors(m):
    return {d.get('floor') for d in ((m.get('drawing') or {}).get('details') or []) if d.get('floor')}


# ---------------- ภาพพื้นหลัง: ขอบพื้น + ปากกา ----------------
def detail_edges(c, m_full):
    """ขอบพื้นแบบขยาย (Earth 13 ธ.ค. 2569 · ต้นฉบับ ท12 A.6.03): คำนวณจากโมเดลเต็ม (มีทางเดิน) ให้ธรณีย้ายไปผิวผนังตามกติกา A.2.01
    (ช่องโล่งโซนปัสสาวะที่ผิวนอก 5.90 · ทางเข้าที่ผิวนอก −0.10 / 10.90 · แนว B ลากตลอด) แล้วทิ้งเส้นนอกกรอบผนังอาคาร (ขอบทางเดิน/ทางลาด)
    · สี: ขอบนอก 8 · ธรณีต่างระดับ 146 (A.2.01 ใช้ 1)"""
    P = Plan(m_full)
    tall = [w for w in m_full.get('walls', []) if len(w.get('path') or []) > 1 and w.get('top', 0) >= P.cut and w['bottom'] < P.cut]
    xs = [q[0] for w in tall for q in w['path']]; ys = [q[1] for w in tall for q in w['path']]
    clip = sbox(min(xs) - 0.11, min(ys) - 0.11, max(xs) + 0.11, max(ys) + 0.11)
    inner, outer = floors.floor_edges(m_full, split=True)
    mask = unary_union([c.wall, c.colu if c.colu is not None else Polygon(), getattr(c, 'lowu_draw', c.lowu) if not c.lowu.is_empty else Polygon(), counter_area(c.m)])
    mask = mask.buffer(-0.005, join_style=2)
    n = 0
    for g0, col in ((inner, BG_THIN), (outer, 8)):
        if g0 is None: continue
        g0 = g0.intersection(clip).difference(mask)
        for g in getattr(g0, 'geoms', [g0]):
            if g.geom_type == 'LineString' and g.length > 0.03:
                c.msp.add_lwpolyline(list(g.coords), dxfattribs={'layer': 'A-FLOR', 'color': col}); n += 1
    c.info['floor_edges'] = n


BG_THIN = 146
BG_KEEP = {'A-WALL': {2: 8, 8: 8}, 'A-FLOR': {8: 8}, 'A-GRID': None, 'A-WALL-HATC': None, 'A-WALL-MASK': None}
BG_LAYERS = ('A-WALL', 'A-COLS', 'A-COLS-TIE', 'A-DOOR', 'A-GLAZ', 'A-ACCS', 'A-DRAN', 'A-ELEV', 'A-FIXT', 'A-FLOR')


def bg_pens(c, before):
    """ปากกาภาพพื้นหลังของแบบขยาย (Earth 13 ธ.ค. 2569 · วัดจาก DXF ต้นฉบับ ท12 A.6.03 เทียบเส้นต่อเส้น):
    ขอบผนังตัด สี 8 (0.15) · ขอบพื้นนอก 8 · ที่เหลือของตัวอาคาร (เสา เสาเอ็น ประตู ราง กระจก บล็อก ราวจับ เคาน์เตอร์ ผนังเตี้ย ธรณี) สี 146 (0.09)
    · ลายผนัง กริด wipeout และลาย (HATCH) คงเดิม · คำอธิบาย/มิติ/รหัส/ตาราง วาดทีหลัง ไม่โดน"""
    lay = {l.dxf.name: l.dxf.color for l in c.doc.layers}
    for e in c.msp:
        if e.dxf.handle in before or e.dxftype() in ('HATCH', 'WIPEOUT'): continue
        L = e.dxf.layer
        if L not in BG_LAYERS: continue
        col = e.dxf.color if e.dxf.color not in (0, 256) else abs(lay.get(L, 7))
        keep = BG_KEEP.get(L) or {}
        e.dxf.color = keep.get(col, BG_THIN)


# ---------------- รหัสสุขภัณฑ์ ----------------
def labels(c):
    k = c.k; h = getattr(c, 'lab_h_mm', 2.0) * k; pad = 0.4 * k
    detail = getattr(c, 'lab_detail', False)        # A.6.02 1:25: ราวตั้งฉากผนัง = ปลายอิสระก่อน · FD ขวาก่อน (ต้นฉบับ)
    obst = unary_union([c.wall] + ([c.lowu] if not c.lowu.is_empty else []))
    used = []; c.lab_geo = []
    ctr = [(a, Polygon(a['polygon']) if a.get('polygon') else unary_union([sbox(*r) for r in a.get('rects', [])])) for a in c.m.get('finishes', []) if a.get('kind') == 'counter']
    solid = unary_union([obst] + [g for _, g in ctr] + ([c.fx_geo] if c.fx_geo is not None else []))

    def put(txt, cands, score=None):
        free = lambda p: not text_box(p, txt, h, pad).intersects(obst) and not any(text_box(p, txt, h, pad).intersects(u) for u in used)
        ok = [p for p in cands if free(p)]
        if score and ok: ok = sorted(ok, key=score)
        if not ok:                                   # สำรอง: วงรอบจุดแรกห่างออกไปทีละขั้น
            base = Vec2(cands[0])
            ok = [p for p in (tuple(base + Vec2.from_deg_angle(a) * r) for r in (0.16, 0.24, 0.32, 0.42) for a in range(0, 360, 30)) if free(p)]
        p = ok[0] if ok else cands[0]
        b = text_box(p, txt, h, pad); used.append(b); c.lab_geo.append(b)
        e = c.T(txt, (p[0], p[1]), h=h, layer='A-ANNO-TEXT'); e.dxf.color = TXT_C
        return p

    def ring(o, r, first=None):
        dirs = [Vec2.from_deg_angle(a) for a in range(0, 360, 45)]
        if first is not None: dirs.sort(key=lambda d: -d.dot(first))
        return [tuple(o + d * r) for d in dirs]

    def clear(p): return -solid.distance(Point(p))

    its = items(c.m); K1 = []
    for it in its:
        kind = it['kind']
        for f in it.get('fx', []):
            o = Vec2(f['xyz'][0], f['xyz'][1]); F = _F(f.get('rot'))
            if kind == 'wc': put(it['code'], [tuple(o + F * 0.46)] + ring(o + F * 0.46, 0.12, F))
            elif kind == 'spray': put(it['code'], [tuple(o + F * 0.28)] + ring(o + F * 0.28, 0.12, F))
            elif kind == 'urinal': put(it['code'], [tuple(o + F * 0.46)] + ring(o + F * 0.46, 0.12, F))
            elif kind == 'lavatory':
                on = next((g for _, g in ctr if g.buffer(0.03).contains(Point(o.x, o.y))), None)
                if on is not None:
                    ray = LineString([tuple(o), tuple(o + F * 2)]).intersection(on.buffer(0.001))
                    dep = ray.length if not ray.is_empty else 0.5
                    d = 0.72 * dep
                else: d = 0.36
                put(it['code'], [tuple(o + F * d)] + ring(o + F * d, 0.12, F))
            elif kind == 'faucet' and it.get('mount') != 'wall':
                p = put(it['code'], [tuple(o)] + ring(o, 0.15)); K1.append((o, p))
            elif kind == 'faucet':
                if not c.bx_in.contains(Point(o.x, o.y)): continue      # ก๊อกนอกอาคาร (ต้นฉบับไม่ติดรหัส)
                R = Vec2(F.y, -F.x)
                put(it['code'], [tuple(o + F * 0.14 + R * 0.13), tuple(o + F * 0.14 - R * 0.13)] + ring(o, 0.19, F), score=clear)
            elif kind == 'floor_drain':
                cand = ring(o, 0.17)
                if detail: put(it['code'], [tuple(o + Vec2(1, 0) * 0.17), tuple(o + Vec2(-1, 0) * 0.17)] + cand); continue
                put(it['code'], [p for p in cand if abs(p[0] - o.x) > 0.05 and abs(p[1] - o.y) > 0.05] + cand, score=clear)
        if kind == 'mirror':
            for pc in it['fin'].get('place', []):
                if pc.get('shape') != 'panel': continue
                q = Vec2(pc['xyz'][0], pc['xyz'][1]); n = Vec2.from_deg_angle(pc.get('rot', 0))   # rot = ทิศหน้ากระจก (90 = +Y)
                if c.wall.contains(Point(*(q + n * 0.06))): n = -n          # หน้ากระจกหันเข้าห้อง
                U = Vec2(-n.y, n.x); w = pc.get('w', 1.0)
                ss = sorted({round(s * 0.025, 3) for s in range(-int(w / 0.05) - 8, int(w / 0.05) + 9)}, key=abs)
                put(it['code'], [tuple(q + n * 0.10 + U * s) for s in ss])
        elif kind == 'rail':
            segs = set()
            for pc in it['fin'].get('place', []):
                for seg in pc.get('segs', []):
                    pts = [(round(q[0], 3), round(q[1], 3)) for q in seg]
                    for a, b in zip(pts, pts[1:]):
                        if math.dist(a, b) >= 0.3: segs.add(tuple(sorted((a, b))))
            for a, b in sorted(segs):
                A, B = Vec2(a), Vec2(b); U = (B - A).normalize(); N = Vec2(-U.y, U.x); mid = (A + B) / 2
                tw = text_w(it['code'], h)
                off = lambda nn: 0.06 + (tw / 2 if abs(nn.x) > abs(nn.y) else h / 2)
                cand = []
                for nn in (N, -N):
                    if not c.wall.buffer(0.02).contains(Point(*(mid + nn * 0.08))): cand += [tuple(mid + nn * off(nn) + U * s) for s in (0, -0.1, 0.1, -0.2, 0.2)]
                ends = [tuple(E + U * sg * (0.06 + (h / 2 if abs(U.y) > abs(U.x) else tw / 2))) for E, sg in ((A, -1), (B, 1))]
                if detail:
                    free = [e for e, E in zip(ends, (A, B)) if not c.wall.buffer(0.06).contains(Point(*E))]
                    perp = c.wall.distance(Point(*mid)) > 0.15         # ราวตั้งฉากผนัง (กลางราวห่างผนัง) — ราวเลียบผนังที่ปลายชนมุมไม่นับ
                    if perp and len(free) == 1: cand = free + cand     # ใต้ปลายอิสระ (ต้นฉบับ RAL.2 RAL.3)
                    room = getattr(c, 'room', None)                    # ฝั่งในห้องเท่านั้น (ผนังมีหน้าต่าง = รูในเส้นผนัง → ด้านนอกผ่านเช็คผนัง)
                    if room is not None: cand = [q for q in cand if room.contains(Point(*q))] or cand
                put(it['code'], cand + ends)
    c.lab_used = used
    c.info['fix_labels'] = len(used)
    return its


# ---------------- มิติ ----------------
def dims(c):
    k, m = c.k, c.m
    pl = (m.get('mep') or {}).get('plumbing') or {}; types = pl.get('fixture_types') or {}
    fx = pl.get('fixtures', [])
    kind = lambda f: types.get(f['type'], {}).get('kind', '')
    skip = [Polygon(f['polygon']) for f in c.P.floors() if f['id'] in detail_floors(m)]
    inskip = lambda p: any(g.buffer(0.02).contains(Point(p[0], p[1])) for g in skip)
    cl = cells(c)
    def cell_at(p): return next((q for _, q in cl if q.buffer(0.03).contains(Point(p[0], p[1]))), None)
    edge = dict(top=c.y1, bottom=c.y0, left=c.x0, right=c.x1)
    rows = {s: [] for s in edge}                     # side → [mm ที่ใช้แล้ว]
    n = 0
    def side_of(B, o):
        """ด้านอาคารที่ผนังหลังสุขภัณฑ์ (ทิศ B) เป็นผนังนอก → ชื่อด้าน หรือ None"""
        if abs(B.y) > 0.9:
            s = 'top' if B.y > 0 else 'bottom'
            return s if abs(edge[s] - o[1]) < 0.3 else None
        if abs(B.x) > 0.9:
            s = 'right' if B.x > 0 else 'left'
            return s if abs(edge[s] - o[0]) < 0.3 else None
    def row(side, pts, dots, mm):
        nonlocal n
        horiz = side in ('top', 'bottom'); out = 1 if side in ('top', 'right') else -1
        base = edge[side] + out * mm * k
        n += chain(c, pairs(sorted(pts)), base, horiz, -out, False, mm * k, dots=True, dot_at=dots)
        rows[side].append(mm)
    # (1) ห้องส้วม: WC + CS ผนังหลังเป็นผนังนอก
    done = set()
    for w in [f for f in fx if kind(f) == 'wc' and not inskip(f['xyz'])]:
        o = Vec2(w['xyz'][0], w['xyz'][1]); F = _F(w.get('rot')); side = side_of(-F, o)
        cs = next((s for s in fx if kind(s) == 'spray' and math.dist(s['xyz'][:2], w['xyz'][:2]) < 0.6), None)
        q = cell_at(tuple(o + F * 0.4))
        if side is None or q is None: continue
        ax = 0 if side in ('top', 'bottom') else 1
        sp = span(q, o, F)
        if sp is None: continue
        lo, hi = sp
        u = o[ax]
        if cs is not None:
            cu = cs['xyz'][ax]; far = hi if cu < u else lo
            row(side, [cu, u, far], [cu, u], ROW1_MM)
        row(side, [lo, hi], [], ROW1_MM + ROW_GAP_MM); done.add(w['id'])
    # (2) แถวสุขภัณฑ์ชนิดเดียวกันตามผนัง (โถปัสสาวะ)
    groups = {}
    for f in fx:
        if kind(f) != 'urinal' or inskip(f['xyz']): continue
        F = _F(f.get('rot')); ax = 0 if abs(F.x) > 0.9 else 1
        groups.setdefault((ax, round(f['xyz'][ax], 2), round(f.get('rot') or 0)), []).append(f)
    pick = []
    for key, g in groups.items():
        if len(g) < 2: continue
        F = _F(g[0].get('rot')); side = side_of(-F, g[0]['xyz'])
        if side: pick.append((side, g))
    for side, g in pick:
        ax = 0 if side in ('top', 'bottom') else 1
        us = sorted(f['xyz'][ax] for f in g)
        o0 = Vec2(g[0]['xyz'][0], g[0]['xyz'][1]); F0 = _F(g[0].get('rot'))
        q = cell_at(tuple(o0 + F0 * 0.4))
        sp = span(q, o0, F0) if q is not None else None
        if sp is None: continue
        lo, hi = sp
        end = hi if hi - us[-1] < us[0] - lo else lo
        row(side, sorted(us + [end]), us, ROW1_MM)
    # (3) เคาน์เตอร์
    for a in m.get('finishes', []):
        if a.get('kind') != 'counter': continue
        g = Polygon(a['polygon']) if a.get('polygon') else unary_union([sbox(*r) for r in a.get('rects', [])])
        lv = [f for f in fx if kind(f) == 'lavatory' and g.buffer(0.03).contains(Point(f['xyz'][0], f['xyz'][1]))]
        if not lv or inskip(lv[0]['xyz']): continue
        F = _F(lv[0].get('rot')); b = g.bounds
        horiz = abs(F.y) > 0.9; ax = 0 if horiz else 1
        lo, hi = (b[0], b[2]) if horiz else (b[1], b[3])
        front = (b[3] if F.y > 0 else b[1]) if horiz else (b[2] if F.x > 0 else b[0])
        sg = (1 if (F.y if horiz else F.x) > 0 else -1)
        us = sorted(f['xyz'][ax] for f in lv)
        base = front + sg * CNT_ROW_MM * k
        n += chain(c, pairs([lo] + us + [hi]), base, horiz, -sg, False, CNT_ROW_MM * k, dots=True, dot_at=us)
        if len(us) >= 3:
            n += chain(c, [(lo, hi)], base + sg * CNT_TOT_MM * k, horiz, -sg, False, (CNT_ROW_MM + CNT_TOT_MM) * k, dots=False)
    # (4) ก๊อกผนังในอาคาร
    for f in fx:
        t = types.get(f['type'], {})
        if t.get('kind') != 'faucet' or t.get('mount') != 'wall' or inskip(f['xyz']): continue
        o = Vec2(f['xyz'][0], f['xyz'][1]); F = _F(f.get('rot'))
        if not c.bx_in.contains(Point(o.x, o.y)): continue
        U = Vec2(F.y, -F.x); best = None
        for sg in (1, -1):
            ray = LineString([tuple(o + F * 0.06), tuple(o + F * 0.06 + U * sg * 3)])
            hit = ray.intersection(c.wall)
            if hit.is_empty: continue
            d = ray.coords[0]; dist = Point(d).distance(hit)
            if best is None or dist < best[0]: best = (dist, sg)
        if best is None: continue
        dist, sg = best; ax = 1 if abs(U.y) > 0.9 else 0
        mp = o + F * 0.06; a_, b_ = mp[ax], (mp + U * sg * dist)[ax]
        base = (o + F * 0.375)[1 - ax]
        n += chain(c, [tuple(sorted((a_, b_)))], base, ax == 0, 1 if F[1 - ax] < 0 else -1, True, (0.375 - 0.06) * k / k, dots=False)
    # (5) กริด บน/ซ้าย หลังแถวสุขภัณฑ์
    gx = [g['coord'] for g in c.P.gx]; gy = [g['coord'] for g in c.P.gy]
    tot = {}
    for side, gs in (('top', gx), ('left', gy)):
        mm = max([10.8 if side == 'top' else 18.8] + [r + 8.0 for r in rows[side]])
        horiz = side == 'top'; out = 1 if side == 'top' else -1
        base = edge[side] + out * mm * k
        n += chain(c, pairs(gs), base, horiz, -out, False, EXT_DIM_MM * k, dots=True)
        n += chain(c, [(min(gs), max(gs))], base + out * 4 * k, horiz, -out, False, EXT_DIM_MM * k, dots=True)
        tot[side] = mm + 4
    c.ext = (max(tot.values()) + 5.9) * k
    c.info['fix_dims'] = n; c.info['dim_rows'] = {s: r for s, r in rows.items() if r}


# ---------------- ลูกศร SLOPE ----------------
def slopes(c):
    k, m = c.k, c.m
    pl = (m.get('mep') or {}).get('plumbing') or {}; types = pl.get('fixture_types') or {}
    ctr = counter_area(m)
    fds = [Vec2(f['xyz'][0], f['xyz'][1]) for f in pl.get('fixtures', []) if types.get(f['type'], {}).get('kind') == 'floor_drain'
           and not ctr.buffer(0.01).contains(Point(f['xyz'][0], f['xyz'][1]))]          # ตะแกรงใต้เคาน์เตอร์ไม่ใช่เป้าลาดพื้น
    guts = [Polygon(s['polygon']) for s in m.get('slabs', []) if (s.get('use') or '').startswith('ราง') and s.get('polygon')]
    det = detail_floors(m); cx = (c.x0 + c.x1) / 2
    fp = unary_union([ctr] + ([c.fx_geo] if c.fx_geo is not None else []) + list(getattr(c, 'lab_geo', [])))
    arrows = []; cl = cells(c)
    for f, q in cl:
        if (f['id'] in det and f['id'] not in getattr(c, 'slope_rooms', ())) or not re.search(r'ห้องน้ำ|ส้วม', f.get('room') or ''): continue
        free = q.buffer(-0.12).difference(fp.buffer(0.08))
        if free.is_empty: continue
        big = max(polys(free), key=lambda g: g.area)
        if big.area < 0.05: continue
        p = polylabel(big, tolerance=0.01); P0 = Vec2(p.x, p.y)
        inside = [d for d in fds if q.contains(Point(d.x, d.y))]
        if inside: tgt = min(inside, key=lambda d: (d - P0).magnitude); D = (tgt - P0).normalize()
        else:
            cand = [(g.exterior.distance(Point(p.x, p.y)), g) for g in guts] + [((d - P0).magnitude, d) for d in fds]
            if not cand: continue
            dist, g = min(cand, key=lambda t: t[0])
            if isinstance(g, Polygon):
                from shapely.ops import nearest_points
                nq = nearest_points(Point(p.x, p.y), g)[1]; D = (Vec2(nq.x, nq.y) - P0).normalize()
                if min(abs(D.x), abs(D.y)) < 0.09:            # ตั้งฉากราง: เอียงไปทางตะแกรงปลายรางที่ห่างกลางอาคารกว่า
                    on = [d for d in fds if g.buffer(0.05).contains(Point(d.x, d.y))]
                    if on:
                        fd = max(on, key=lambda d: abs(d.x - cx))
                        v = fd - P0; sg = 1 if D.x * v.y - D.y * v.x > 0 else -1
                        D = D.rotate_deg(22.5 * sg)
            else: D = (g - P0).normalize()
        arrows.append((P0, D, q))
    ov = ((m.get('drawing') or {}).get('fixplan') or {}).get('slopes') or []
    for x, y, deg in ov:                             # แก้ต่อโครงการ: ห้องที่มีจุดนี้ใช้ลูกศรตามรายการแทนอัตโนมัติ (หลายลูกต่อห้องได้)
        q = next((g for _, g in cl if g.contains(Point(x, y))), None)
        arrows = [a for a in arrows if a[2] is None or a[2] is not q]
    arrows += [(Vec2(x, y), Vec2.from_deg_angle(deg), None) for x, y, deg in ov]
    L = 14.3 * k
    for P0, D, _ in arrows:
        tail, tip = P0 - D * L / 2, P0 + D * L / 2; Nn = Vec2(-D.y, D.x)
        c.msp.add_lwpolyline([tuple(tail), tuple(tip)], dxfattribs={'layer': 'A-ANNO-SYMB', 'color': 1})
        c.msp.add_lwpolyline([tuple(tip), tuple(tip - D * 1.6 * k + Nn * 0.5 * k), tuple(tip - D * 1.5 * k + Nn * 0.2 * k)], close=True, dxfattribs={'layer': 'A-ANNO-SYMB', 'color': 1})
        rd = D if D.x > 1e-6 or (abs(D.x) <= 1e-6 and D.y > 0) else -D          # อ่านซ้าย → ขวา
        start = tail if rd is D else tip
        nn = Vec2(-rd.y, rd.x)
        e = c.msp.add_text('SLOPE 1:100', height=1.22 * k, rotation=rd.angle_deg, dxfattribs={'layer': 'A-ANNO-SYMB', 'style': f'1-{c.scale}', 'color': 1})
        e.set_placement(tuple(start + rd * 0.6 * k + nn * 0.6 * k), align=ezdxf.enums.TextEntityAlignment.BOTTOM_LEFT)
    c.info['slopes'] = len(arrows)


# ---------------- ตาราง ----------------
TB_W, TB_NUM, TB_CODE, TB_HEAD, TB_ROW = 120.9, 8.6, 15.0, 7.64, 5.55


def table(c, its, x1, ytop, head=True, blank=0):
    """blank = แถวว่างต่อท้ายรายการ (A.6.02 ต้นฉบับ 1 แถว)"""
    k, msp = c.k, c.msp; fp = ((c.m.get('drawing') or {}).get('fixplan') or {})
    ov = fp.get('table') or {}
    x0 = x1 - TB_W * k; xa = x0 + TB_NUM * k; xb = xa + TB_CODE * k
    T = lambda txt, at, h, col, align='BOTTOM_LEFT': setattr(c.T(txt, at, h=h, layer='A-ANNO-TABL', align=align).dxf, 'color', col)
    if head: T('รายการประกอบแบบ', ((x0 + x1) / 2, ytop + 5.0 * k), 4.0 * k, 4, 'BOTTOM_CENTER')   # A.6.02 ไม่มีหัวตาราง (ต้นฉบับ)
    yh = ytop - TB_HEAD * k
    T('สัญลักษณ์', ((x0 + xb) / 2, (ytop + yh) / 2), 2.6 * k, 4, 'MIDDLE_CENTER'); T('รายการ', ((xb + x1) / 2, (ytop + yh) / 2), 2.6 * k, 4, 'MIDDLE_CENTER')
    y = yh; tw = (x1 - xb) - 3.0 * k
    for i, it in enumerate(its, 1):
        lines = wrap(short_desc(it, ov), 2.0 * k, tw) or ['']
        rh = TB_ROW * k + (len(lines) - 1) * 5.2 * k; yb = y - rh
        T(f'{i}.', (x0 + 1.7 * k, yb + 1.7 * k + (len(lines) - 1) * 5.2 * k), 2.0 * k, 2)
        T(it['code'], ((xa + xb) / 2, yb + 1.7 * k + (len(lines) - 1) * 5.2 * k), 2.0 * k, 2, 'BOTTOM_CENTER')
        for j, ln in enumerate(lines): T(ln, (xb + 1.46 * k, yb + 1.7 * k + (len(lines) - 1 - j) * 5.2 * k), 2.0 * k, 2)
        if i < len(its) + blank: msp.add_line((x0, yb), (x1, yb), dxfattribs={'layer': 'A-ANNO-TABL', 'color': 8})
        y = yb
    for i in range(blank):
        y -= TB_ROW * k
        if i < blank - 1: msp.add_line((x0, y), (x1, y), dxfattribs={'layer': 'A-ANNO-TABL', 'color': 8})
    yi = y
    msp.add_line((x0, yi), (x1, yi), dxfattribs={'layer': 'A-ANNO-TABL', 'color': 15})
    T(fp.get('note', NOTE), (x0 + 6.4 * k, yi - TB_ROW * k + 1.5 * k), 1.8 * k, 1)
    y = yi - 2 * TB_ROW * k
    msp.add_line((x0, yi - TB_ROW * k), (x1, yi - TB_ROW * k), dxfattribs={'layer': 'A-ANNO-TABL', 'color': 8})
    w = 0.35 * k                                 # เส้นกรอบหนา 0.35 มม. (ต้นฉบับ const width 0.0176 ที่ 1:50)
    msp.add_lwpolyline([(x0, ytop), (x1, ytop), (x1, y), (x0, y)], close=True, dxfattribs={'layer': 'A-ANNO-TABL', 'color': 15, 'const_width': w})
    msp.add_lwpolyline([(x0, yh), (x1, yh)], dxfattribs={'layer': 'A-ANNO-TABL', 'color': 15, 'const_width': w})
    msp.add_lwpolyline([(xa, yh), (xa, yi)], dxfattribs={'layer': 'A-ANNO-TABL', 'color': 15})
    msp.add_lwpolyline([(xb, ytop), (xb, yi)], dxfattribs={'layer': 'A-ANNO-TABL', 'color': 15})
    c.info['table_rows'] = len(its)
    return y


# ---------------- แผ่น ----------------
def layout(c, tb_mm):
    """รูปกลางพื้นที่ซ้ายของตาราง (เหมือน frame.layout แต่คอลัมน์ขวากว้างตามตาราง)"""
    k = c.k; s = c.scale / 100; LW = (tb_mm + 4) * k
    gx_min, gx_max = c.x0 - c.ext - c.r - 6 * k, c.x1 + 6 * k
    gy_min, gy_max = c.y0 - 12 * k, c.y1 + c.ext + c.r + 6 * k
    ox = (gx_min + gx_max) / 2 - (INNER[0] * s + INNER[2] * s - LW) / 2; oy = (gy_min + gy_max) / 2 - (INNER[1] + INNER[3]) / 2 * s
    fr = ox + FRAME_W * s
    c.lay = dict(s=s, ox=ox, oy=oy, xr=ox + INNER[2] * s, xl=ox + INNER[2] * s - LW, yb=oy + INNER[1] * s, yt=oy + INNER[3] * s,
                 fr=fr, ft=oy + FRAME_H * s, uy=oy + 37.1 * k)
    c.lay['tx'] = fr - 45.9 * k; c.lay['ty'] = c.lay['uy'] + 1.8 * k; c.lay['ybot'] = c.lay['uy']   # ไม่มีทิศรูปด้าน
    c.info['fits'] = gx_min >= ox + INNER[0] * s and gx_max <= c.lay['xl'] and gy_min >= c.lay['yb'] and gy_max <= c.lay['yt']


def fix_scale(m):
    from common.core import SCALES
    m2, _ = interior_model(m); P = Plan(m2); x0, y0, x1, y1 = P.extent()
    for s in SCALES:
        k = s / 1000
        need_w = (x1 - x0) + (34 + 4.5 * 2 + 6) * k + (TB_W + 4) * k     # ซ้าย: แถวมิติกริด + หัวกริด · ขวา 6 มม. · ตาราง
        need_h = (y1 - y0) + (40 + 4.5 + 6 + 12) * k + 40 * k
        if need_w <= (INNER[2] - INNER[0]) * s / 100 and need_h <= (INNER[3] - INNER[1]) * s / 100: return s
    return 100


def draw(doc, m, scale=None, sheet_no='A.6.03', title='แปลนตำแหน่งสุขภัณฑ์'):
    from common import frame
    sym_lib(doc)
    m2, bx = interior_model(m)
    c = Ctx(doc, m2, scale or fix_scale(m)); c.bx_in = bx; c.no_door_tags = True
    walls.geometry(c)
    dims(c)                                        # ตั้ง c.ext (หัวกริดนอกแถวมิติ)
    grid.draw(c)
    h0 = {e.dxf.handle for e in c.msp}
    walls.draw(c)
    detail_edges(c, m)
    walls.draw_columns(c)
    doors.draw(c)
    fixtures.draw(c)
    floors.draw_trench(c); floors.draw_grate(c)
    bg_pens(c, h0)
    its = labels(c)
    slopes(c)
    layout(c, TB_W)
    table(c, its, c.lay['fr'], c.lay['ft'] - 38.2 * c.k)
    frame.finish(c, sheet_no, title)
    return dict(scale=c.scale, frame=c.info.pop('frame'), **c.info)

"""ก้อน 6c: A.6.04 แบบขยายเคาน์เตอร์ แปลน + รูปตัด 1:25 (ต้นฉบับ ท12 PDF หน้า 20) — สกิล dw-detail

drawing.details[] = {sheet, title, counters: [id เคาน์เตอร์], win: [x0, y0, x1, y1] กรอบตัดแปลน,
                     sections: [{id, axis, at, look, jog: [[แนวหัก, at ท่อนที่ 2]]}], room_tags: [{at: [x, y]}]}
- แปลน: โมดูล plan/ ทั้งอาคารแล้วตัดกรอบ win (เส้นประ HIDDEN2 ตามต้นฉบับ) · รหัสสุขภัณฑ์ 2.8 มม. · ป้ายห้องตามจุดในโมเดล
  · ป้ายผนังในกรอบ · กริดที่ผ่านกรอบ · มิติ (บน = เคาน์เตอร์ใน · ล่าง = เคาน์เตอร์นอก · ข้าง = ลึก/มุมเฉียง)
  · แนวตัดหักมุม (หัวทั้งสองปลาย) · สัญลักษณ์รูปด้าน T.1/T.2 → แผ่นรูปด้านเคาน์เตอร์ (drawing.callouts)
- รูปตัด: ระนาบตัด sect/ ที่ at (ท่อนหักใช้ระนาบเดียว เมื่อไม่มีชิ้นใดอยู่ระหว่างสองระนาบ — ตรวจใน info) · กรอบตัดเส้นประ
  · เหล็กเคาน์เตอร์จากสเปก "(RB6 @0.15 / RB9 @0.15)": เส้นหลักงอขอปลายหน้า ลงคานใต้แผ่นในผนังโอบเหล็กล่าง · เหล็กกระจายเป็นจุด @
  · ป้ายชี้ (กระจก · เหล็ก · ผิวเคาน์เตอร์ · ท่อน้ำทิ้ง) · มิติสูง/กว้าง · ระดับพื้นสองฝั่ง · ป้ายผนัง
"""
import math, re
from ezdxf.math import Vec2
from shapely.geometry import Point, Polygon, LineString, box as sbox
from shapely.ops import unary_union
from common.core import *
from common import clipwin
from detail import disroom as D

PLAN_AT_MM = (40.69, 172.34)       # มุมล่างซ้ายกรอบตัดแปลน (มม. จากจุดตั้งกรอบ · ต้นฉบับ ท12 A.6.04)
SECT_AT_MM = (263.53, 107.22)      # (หน้าเคาน์เตอร์ใน, พื้นฝั่งใน) ของรูปตัด
TABLE_MM = (168.06, 106.09)        # มุมขวาบนตาราง (มีหัว "รายการประกอบแบบ")
TITLE_AT_MM = {'plan': (60.66, 131.45), 'X': (262.33, 63.93)}   # เทียบ PDF ต้นฉบับ (ทุกค่า −4.35/−0.58 มม. จากพิกัด DXF ต้นฉบับ)
SECT_MARGIN = (0.158, 0.20)        # กรอบรูปตัดยื่นพ้นหน้าเคาน์เตอร์ ฝั่งใน / ฝั่งนอก (ต้นฉบับ)
SECT_Z = (-0.137, 0.10)            # กรอบรูปตัด: ต่ำกว่าพื้นฝั่งใน · สูงกว่ายอดผนัง
MIRROR_T = 0.006                   # กระจกเงาในรูปตัด (ต้นฉบับ ~6 มม.)
COVER, HOOK_R, HOOK_L, DOT_R = 0.029, 0.009, 0.027, 0.003    # เหล็กเคาน์เตอร์ (ต้นฉบับ: ระยะหุ้มบน 0.029 · ขอรัศมี 0.009 ยาวกลับ 0.027 · จุด Ø 0.006)
BAR_C, DOT_C, LEAD_C, NOTE_C = 3, 4, 11, 2
BIG_U = 1e3


def counters_of(m, det):
    ids = det.get('counters') or []
    return [f for f in m.get('finishes', []) if f.get('kind') == 'counter' and f['id'] in ids]


def shape(f):
    g = [sbox(*r) for r in f.get('rects', [])] + ([Polygon(f['polygon'])] if f.get('polygon') else [])
    return unary_union(g)


# ---------------- แปลน ----------------
def plan_dims(c, det, win, cts):
    """มิติแปลน: บน (เคาน์เตอร์ติดผนังด้าน +y) = ปลาย–ศูนย์อ่าง–ปลาย / รวม + ผนังปลาย · ล่าง (ด้าน −y) = ปลาย–ศูนย์อ่าง–มุมเฉียง–ปลาย / รวม + ถึงช่องเปิดถัดไป
    · ข้างขวา: ลึกเคาน์เตอร์ (บน) · ลึก + มุมเฉียง (ล่าง) — ต้นฉบับ ท12 A.6.04"""
    from plan.dims import chain, pairs
    k = c.k; wx0, wy0, wx1, wy1 = win; n = 0
    pl = (c.m.get('mep') or {}).get('plumbing') or {}
    T_ = {kk: v for kk, v in (pl.get('fixture_types') or {}).items()}
    lavs = [f for f in pl.get('fixtures', []) if (T_.get(f['type']) or {}).get('kind') == 'lavatory']
    def row(segs, base, horiz, inward, dots=()):
        nonlocal n
        n += chain(c, segs, base, horiz, inward, False, 0.0, dots=True, dot_at=[])   # ต้นฉบับ: ขีดเฉียงทุกจุด (ไม่มีจุดกลมที่ศูนย์อ่าง)
    by = sorted(cts, key=lambda f: -shape(f).centroid.y)
    top, bot = by[0], by[-1]
    # บน
    g = shape(top); x0, y0, x1, y1 = g.bounds
    lx = sorted(round(f['xyz'][0], 3) for f in lavs if g.buffer(0.02).contains(Point(f['xyz'][:2])))
    ew = _end_wall(c.m, x1, y0, y1)
    r1 = wy1 + 12.4 * k; r2 = wy1 + 16.8 * k
    row(pairs([x0] + lx + [x1]), r1, True, -1, lx)
    row([(x0, x1)] + ([(x1, ew)] if ew else []), r2, True, -1)
    c.dim_top = r2
    row([(y0, y1)], wx1 + 8.0 * k, False, -1)
    # ล่าง
    g = shape(bot); x0, y0, x1, y1 = g.bounds
    lx = sorted(round(f['xyz'][0], 3) for f in lavs if g.buffer(0.02).contains(Point(f['xyz'][:2])))
    pts = list(g.exterior.coords) if g.geom_type == 'Polygon' else []
    front = [p for p in pts if abs(p[1] - y0) < 1e-3]
    xf = max(p[0] for p in front) if front else x1                 # ปลายหน้าเคาน์เตอร์ (ก่อนมุมเฉียง)
    xs = [x0] + lx + ([xf] if xf < x1 - 1e-3 else []) + [x1]
    row(pairs(xs), wy0 - 8.9 * k, True, 1, lx)
    nxt = _next_edge(c.m, x1, y1, wx1) or next(iter((det.get('dims') or {}).get('bottom_next') or []), None)   # ต่อโครงการ: จุดถัดไปที่ไม่มีในโมเดล (ท12 ปลายอิฐโชว์ลาย 9.50)
    row([(x0, x1)] + ([(x1, nxt)] if nxt else []), wy0 - 12.9 * k, True, 1)
    c.dim_bot = wy0 - 12.9 * k
    side = [p for p in pts if abs(p[0] - x1) < 1e-3]
    yc = min((p[1] for p in side), default=y0)                      # จุดเริ่มมุมเฉียงด้านข้าง
    ux = x1 + 0.30
    row(pairs(sorted({y0, yc, y1})), ux, False, -1)
    row([(y0, y1)], ux + 0.10, False, -1)
    c.info['plan_dims'] = n


def _end_wall(m, x, ya, yb):
    """ผนังตั้งที่ปลายเคาน์เตอร์ (ผิวใน = x) → ผิวนอก"""
    for w in m.get('walls', []):
        p = w.get('path') or []
        if len(p) == 2 and abs(p[0][0] - p[1][0]) < 1e-3 and abs(p[0][0] - w['t'] / 2 - x) < 0.02 and min(p[0][1], p[1][1]) < yb and max(p[0][1], p[1][1]) > ya:
            return round(p[0][0] + w['t'] / 2, 3)
    return None


def _next_edge(m, x, y, xmax):
    """ขอบช่องเปิด/ลายผนังถัดไปบนแนวผนังหลังเคาน์เตอร์ (ต้นฉบับ: ปลายเคาน์เตอร์นอก → ปลายผนังอิฐโชว์ลาย 1.20)"""
    best = None
    for o in m.get('openings', []):
        w = next((w for w in m.get('walls', []) if w['id'] == o.get('wall')), None)
        if not w or len(w.get('path') or []) != 2: continue
        (ax, ay), (bx, by) = w['path']
        if abs(ay - by) > 1e-3 or abs(ay - y) > 0.12: continue
        for v in (ax + o.get('offset', o.get('x', 0)),):
            if x + 0.05 < v < xmax and (best is None or v < best): best = v
    return round(best, 3) if best else None


def room_tag_at(c, at):
    """ป้ายห้อง (UD-RM-TAG) ที่จุดในโมเดล — ตามต้นฉบับ (ห้องน้ำหญิง นอกกรอบตัด · ทางเข้า ในกรอบ)"""
    from plan.tags import RM_W, RM_H
    m, k = c.m, c.k
    codes = floor_codes(m); q = Point(*at)
    fl = [(Polygon(f['polygon']), f) for f in c.P.floors()]
    hit = [x for x in fl if x[0].buffer(0.05).contains(q)]
    if not hit:     # จุดนอกผืนพื้น (ป้ายวางนอกกรอบ) → ผืนที่ใกล้สุด
        hit = [min(fl, key=lambda x: x[0].distance(q))]
    g, f = min(hit, key=lambda x: x[0].area)
    cl = next((cc['id'] for cc in m.get('finishes', []) if cc.get('kind') == 'ceiling' and any(r[0] <= at[0] <= r[2] and r[1] <= at[1] <= r[3] for r in cc.get('rects', [])) and cc.get('room') != 'ชายคา'), '-')
    sb = 10 * k; z = f.get('z', 0)
    c.msp.add_blockref('UD-RM-TAG', (at[0] - RM_W * sb / 2, at[1] - RM_H * sb / 2), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': sb, 'yscale': sb}).add_auto_attribs(
        {'NAME': f.get('room') or '', 'F': codes.get(f['spec'], ''), 'LEV': f"{'+' if z >= 0 else ''}{z:.2f}", 'C': cl})


def annotate_plan(c, det, win):
    from detail import fixplan
    from plan import tags
    k = c.k; W = sbox(*win); c.bx_in = W
    h0 = {e.dxf.handle for e in c.msp}
    c.obst = unary_union([c.wall, c.lowu if not c.lowu.is_empty else c.wall] + ([c.colu] if c.colu is not None else []) + c.swings + c.door_tags + ([c.fx_geo] if c.fx_geo is not None else []))
    c.lab_h_mm, c.lab_detail = 2.8, True
    fixplan.labels(c)
    tags.wall_tag_step(c)
    new = {e.dxf.handle for e in c.msp} - h0
    c.info['anno_clip'] = clipwin.clip(c.msp, new, W.buffer(-0.01))
    for rt in det.get('room_tags') or []: room_tag_at(c, rt['at'])


def draw_jog_section(c, det, sec, win):
    """แนวตัดหักมุม (ต้นฉบับ ท12 A.6.04): เส้น PHANTOM ต่อเนื่อง + หัววงกลมทั้งสองปลาย (เยื้องไปทางทิศมอง)"""
    k = c.k; sb = 10 * k; look = Vec2(sec['look']).normalize()
    jog = (sec.get('jog') or [[None, sec['at']]])[0]
    y_top = win[3] + 28.9 * k; y_bot = win[1] - 22.5 * k
    if sec['axis'] == 'x':
        split, at2 = jog
        a_lo, a_hi = (sec['at'], at2) if split is not None else (sec['at'], sec['at'])
        pts = [(a_lo, y_bot), (a_lo, split), (a_hi, split), (a_hi, y_top)] if split is not None else [(a_lo, y_bot), (a_lo, y_top)]
    else:
        raise SystemExit('แนวตัดหักมุมรองรับเฉพาะแนวตั้ง (axis x)')
    c.msp.add_lwpolyline(pts, dxfattribs={'layer': 'A-ANNO-SECT', 'ltscale': sb})
    for end in (Vec2(pts[0]), Vec2(pts[-1])):
        c.msp.add_line(tuple(end), tuple(end + look * (0.368 * sb)), dxfattribs={'layer': 'A-ANNO-SECT', 'linetype': 'Continuous'})
        hc = end + look * (0.9 * sb)
        ins = c.msp.add_blockref('UD-SEC-V', tuple(hc), dxfattribs={'layer': 'A-ANNO-SECT', 'color': 5, 'linetype': 'Continuous', 'xscale': sb * (1 if look.x >= 0 else -1), 'yscale': sb})
        add_attr(c.msp, ins, 'ID', sec['id'], tuple(hc + Vec2(0, 0.228 * sb)), 0.31 * sb, color=5)
        add_attr(c.msp, ins, 'SHEET', det['sheet'], tuple(hc - Vec2(0, 0.228 * sb)), 0.19 * sb, color=2)
    c.info['sect_line'] = [tuple(round(v, 3) for v in p) for p in pts]


def elev_sym(c, at, num, sheet, down=False):
    """สัญลักษณ์รูปด้าน (Sym_Ele_Em ต้นฉบับ): หกเหลี่ยม + สามเหลี่ยมชี้ทิศมอง (แรเงา) · at = ศูนย์หกเหลี่ยม · down = ชี้ลง"""
    k, msp = c.k, c.msp; cx, cy = at; s = -1 if down else 1
    A = {'layer': 'A-ANNO-TITL'}
    hx, hy = 5.8 * k, 5.02 * k; tw, th = 8.23 * k, 8.22 * k
    tri = [(cx - tw, cy), (cx, cy + s * th), (cx + tw, cy)]
    hexa = [(cx - hx, cy), (cx - hx / 2, cy + hy), (cx + hx / 2, cy + hy), (cx + hx, cy), (cx + hx / 2, cy - hy), (cx - hx / 2, cy - hy)]
    g = Polygon(tri).difference(Polygon(hexa))
    for pg in polys(g):
        h = msp.add_hatch(color=252, dxfattribs=A)
        h.paths.add_polyline_path(list(pg.exterior.coords), is_closed=True)
        d = 0.0896 * k
        h.set_pattern_fill('ANSI31', color=252, definition=[[45.0, (0.0, 0.0), (-d, d), []]])
    msp.add_lwpolyline(tri, dxfattribs={**A, 'color': 7})
    msp.add_lwpolyline(hexa, close=True, dxfattribs={**A, 'color': 11})
    msp.add_line((cx - hx, cy), (cx + hx, cy), dxfattribs={**A, 'color': 11})
    e = c.T(str(num), (cx, cy + 2.4 * k), h=3.1 * k, layer='A-ANNO-TITL', align='MIDDLE_CENTER'); e.dxf.color = 5
    e = c.T(sheet, (cx, cy - 2.4 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_CENTER'); e.dxf.color = 2


def callout_syms(c, det, cts):
    """T.1/T.2 (drawing.callouts ที่ชี้เคาน์เตอร์ในแผ่นนี้): เคาน์เตอร์ด้าน +y → สัญลักษณ์เหนือกรอบชี้ลง · ด้าน −y → ใต้กรอบชี้ขึ้น
    (ต้นฉบับ: ข้างหัวแนวตัด ห่าง 0.55 ม. ไปทาง +x)"""
    cos = [co for co in ((c.m.get('drawing') or {}).get('callouts') or []) if (co.get('target') or {}).get('finish') in {f['id'] for f in cts}]
    ymid = sum(shape(f).centroid.y for f in cts) / max(1, len(cts)); out = []
    xs = c.info.get('sect_line') or [(0, 0)]
    for co in cos:
        f = next(f for f in cts if f['id'] == co['target']['finish'])
        up = shape(f).centroid.y > ymid
        p = xs[-1] if up else xs[0]
        at = (p[0] + 0.855, p[1] - 0.012) if up else (p[0] + 0.902, p[1] + 0.004)
        elev_sym(c, at, co['id'], co.get('sheet', ''), down=up); out.append(co['id'])
    return out


def draw_plan_title(c, det, sheet_no, nums):
    """ชื่อแปลน + สัญลักษณ์รหัสต่อท้าย — details[].plan_id (รหัสแปลนต่างจากรูปด้าน T.1/T.2 ใน A.6.05 · ผลตรวจแบบ A-05)
    ไม่ระบุ = สัญลักษณ์รูปด้านเรียงกัน (ต้นฉบับ: T.1 T.2 เลขแผ่นนี้ ซ้ำกับ A.6.05)"""
    k = c.k; ux = c.lay['ox'] + TITLE_AT_MM['plan'][0] * k; uy = c.lay['oy'] + TITLE_AT_MM['plan'][1] * k
    text = (det.get('title') or 'เคาน์เตอร์').replace('–', '-')   # cordia.shx ไม่มี en dash
    tw = text_w(text, 3.1 * k)
    x_sym = ux + max(tw + 6.0 * k, 36.46 * k) + 8.23 * k
    uw = (x_sym - ux) + 14.2 * k * max(0, len(nums) - 1) + 8.23 * k
    c.msp.add_line((ux, uy), (ux + uw, uy), dxfattribs={'layer': 'A-ANNO-TITL', 'color': 1})
    c.T(text, (ux, uy + 2.5 * k), h=3.1 * k, layer='A-ANNO-TITL', align='LEFT').dxf.color = 4
    c.T('มาตราส่วน', (ux, uy - 4.0 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_LEFT').dxf.color = 2
    c.T(f'1 : {c.scale}', (ux + 24.64 * k, uy - 4.0 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_LEFT').dxf.color = 2
    for i, n_ in enumerate(nums): elev_sym(c, (x_sym + i * 14.2 * k, uy), n_, sheet_no)


# ---------------- รูปตัด ----------------
def spec_bars(spec):
    """'(RB6 @0.15 / RB9 @0.15)' → [(6, 0.15), (9, 0.15)] (เล็ก = เหล็กกระจาย · ใหญ่ = เหล็กหลัก)"""
    return sorted((int(a), float(b)) for a, b in re.findall(r'RB\s*(\d+)\s*@\s*([\d.]+)', spec or ''))


def counter_notes(m, cts):
    """ข้อความป้ายชี้จากโมเดล (ถ้อยคำตามต้นฉบับ ท12)"""
    sp = (cts[0].get('spec') or '') if cts else ''
    out = {}
    mr = next((a for a in m.get('finishes', []) if 'กระจกเงา' in (a.get('spec') or '')), None)
    if mr:
        t = re.sub(r'\s*\d+(\.\d+)?\s*[xX×]\s*\d+(\.\d+)?\s*ม\.?', '', mr['spec']); t = re.sub(r'\s*\([^)]*\)\s*$', '', t).strip()
        if 'หนา' not in t: t = re.sub(r'\s+(\d+\s*มม\.)', r'หนา \1', t, count=1)
        out['mirror'] = [t, '(ขนาดตามแบบ)']
    for d, s in spec_bars(sp): out.setdefault('bars', []).append(f'RB {d} มม. @ {s:.2f}ม.')
    fin = re.search(r'(กรุ[^()]+)', sp)
    if fin: out['finish'] = 'เคาน์เตอร์' + fin.group(1).strip() + (f' หนา {cts[0]["tile_t"]:.2f} ม.' if cts[0].get('tile_t') else '')   # ผิว 0.02 = ส่วนต่างระหว่างหลังแผ่น คสล. กับความสูงรวมในมิติ (ผลตรวจแบบ A-06)
    lt = next((t for t in ((m.get('mep') or {}).get('plumbing') or {}).get('fixture_types', {}).values() if t.get('kind') == 'lavatory' and t.get('mount') == 'counter'), None)
    mm = re.search(r'ท่อน้ำทิ้ง\s*(PVC)\s*([\d/]+")', (lt or {}).get('desc', ''))
    if mm: out['waste'] = f'ท่อ {mm.group(1)} ขนาด {mm.group(2)}'
    return out


def slab_profile(c, cts, sec):
    """เคาน์เตอร์ตามแนวตัด (พิกัด u): [(u_หน้า, u_ผนัง, ฝั่ง)] + ช่วงผนัง + ระดับแผ่น"""
    V = c.V; at = sec['at']
    L = LineString([(at, -100), (at, 100)]) if sec['axis'] == 'x' else LineString([(-100, at), (100, at)])
    segs = []
    for f in cts:
        g = shape(f).intersection(L)
        if g.is_empty: continue
        us = sorted(V.u(*p) for p in g.coords)
        zt = f.get('z', 0.9); tt = f.get('tile_t', 0.0)
        segs.append(dict(id=f['id'], u0=us[0], u1=us[-1], zt=zt - tt, zf=zt, zb=zt - tt - 0.10))
    return sorted(segs, key=lambda s: s['u0'])


def cut_mirrors(c, m, sec, rng=None):
    """กระจกเงาติดผนังที่ระนาบตัดผ่าน (หันข้างให้ผู้มอง): แผ่นบาง MIRROR_T หน้าผิวผนัง สี 146 (ต้นฉบับ ท12 A.6.04 WC-OUTL) → [(u0, z0, u1, z1)]"""
    V = c.V; at = sec['at']; out = []
    for f in m.get('finishes', []):
        if 'กระจกเงา' not in (f.get('spec') or ''): continue
        for pc in f.get('place') or []:
            if pc.get('shape') != 'panel': continue
            x, y, z = pc['xyz']; r = math.radians(pc.get('rot', 0)); nx, ny = math.cos(r), math.sin(r)
            tx, ty = -ny, nx; w, h = pc.get('w', 0.5), pc.get('h', 0.5)
            if sec['axis'] == 'x':
                if abs(tx) < 0.9 or not (min(x - w / 2, x + w / 2) < at < max(x - w / 2, x + w / 2)): continue
            else:
                if abs(ty) < 0.9 or not (min(y - w / 2, y + w / 2) < at < max(y - w / 2, y + w / 2)): continue
            p0 = (at, y) if sec['axis'] == 'x' else (x, at)
            ua = V.u(*p0); ub = V.u(p0[0] + nx * MIRROR_T, p0[1] + ny * MIRROR_T)
            # จุดวางอยู่หน้าผนัง (กลางความหนากระจก) → แผ่นจากผิวผนังออกมา
            uw = V.u(p0[0] - nx * MIRROR_T / 2, p0[1] - ny * MIRROR_T / 2); ue = V.u(p0[0] + nx * MIRROR_T / 2, p0[1] + ny * MIRROR_T / 2)
            b = (min(uw, ue), z - h / 2, max(uw, ue), z + h / 2)
            if rng and not (rng[0] - 1e-3 <= (b[0] + b[2]) / 2 <= rng[1] + 1e-3): continue
            c.msp.add_lwpolyline([(b[0], b[1]), (b[2], b[1]), (b[2], b[3]), (b[0], b[3])], close=True, dxfattribs={'layer': 'A-SECT-CUT', 'color': 146})
            out.append(b)
    return out


def draw_bars(c, segs, wall_u, lint):
    """เหล็กเคาน์เตอร์ (ต้นฉบับ ท12 A.6.04) ต่อชิ้นแผ่นตามแนวตัด (ช่องอ่างแบ่งแผ่นเป็นชิ้นหน้า/ชิ้นหลัง):
    · เส้นหลักใต้ผิวบน COVER · ปลายหน้าเคาน์เตอร์งอขอ 180° · ชิ้นติดผนัง: เข้าผนังแล้วลงคานใต้แผ่น โอบเหล็กล่างคาน
    · เหล็กกระจาย = จุด ที่ขอ/มุมคาน และ @ ระยะจากมุมคานไปทางหน้า + จุดที่ปลายชิ้น (ต้นฉบับ 0.02 จากขอบช่องอ่าง) · เหล็กล่างคาน 2 จุด"""
    msp = c.msp; A = lambda col: {'layer': 'A-SECT-CUT', 'color': col}; n = 0; r = HOOK_R
    wu0, wu1 = wall_u
    dots = []
    lb = lint[1] if lint else None
    for s in segs:
        zbar = s['zt'] - COVER
        inner = s['u1'] <= wu0 + 1e-3             # อยู่ซ้ายผนัง
        sg = 1 if inner else -1                    # ทิศจากหน้าเคาน์เตอร์เข้าผนัง
        ufront = s['u0'] if inner else s['u1']
        for p0, p1 in s['pieces']:
            a, b = (p0, p1) if inner else (p1, p0)                     # a = ปลายฝั่งหน้า · b = ปลายฝั่งผนัง
            at_front = abs(a - ufront) < 1e-3; at_wall = abs(b - (wu0 if inner else wu1)) < 0.02 or (inner and b >= wu0 - 1e-3) or (not inner and b <= wu1 + 1e-3)
            pts = []
            if at_front:
                uf = a + sg * 0.025
                pts += [(uf + sg * HOOK_L, zbar - 2 * r), (uf + sg * r, zbar - 2 * r), (uf, zbar - r), (uf + sg * r, zbar)]
                dots.append((uf, zbar - r)); start = uf
            else:
                pts += [(a, zbar)]; start = a
            if at_wall and lint:
                ud = (wu0 + 0.034) if inner else (wu1 - 0.035)          # ขาลงคาน (ต้นฉบับ 0.034/0.035 จากผิวผนัง)
                ub = ud - sg * r; zl = lb + 0.039
                pts += [(ud - sg * r, zbar), (ud, zbar - r), (ud, zl), (ub, zl - r), (ub - sg * r, zl), (ub - sg * r, zl + 0.035)]
                dots += [(ub, zl), (ub, zbar - r)]
                corner = ub
            elif at_wall:
                pts += [((wu0 + wu1) / 2, zbar)]; corner = wu0 if inner else wu1
            else:
                pts += [(b, zbar)]; corner = None
            msp.add_lwpolyline(pts, dxfattribs=A(BAR_C)); n += 1
            if corner is not None:
                sp = s.get('spacing', 0.15); u = corner - sg * sp; last = corner
                while (u - start) * sg > 0.015:
                    dots.append((u, zbar - r)); last = u; u -= sg * sp
                if not at_front and abs(last - (a + sg * 0.02)) > 0.05: dots.append((a + sg * 0.02, zbar - r))
    for u, z in dots: msp.add_circle((u, z), DOT_R, dxfattribs=A(DOT_C))
    return n, len(dots)


def leader(c, tip, elbow, text_at, lines, align_right=False):
    """ป้ายชี้: หัวลูกศรทึบที่ tip → เส้นเฉียง → เส้นนอน → ข้อความ (สี 11 / ข้อความสี 2 สูง 2 มม. wf 0.9)"""
    k, msp = c.k, c.msp; A = {'layer': 'A-ANNO-SPEC', 'color': LEAD_C}
    tips = tip if isinstance(tip, list) else [tip]
    for tp in tips:
        msp.add_line(tp, elbow, dxfattribs=A)
        d = Vec2(elbow) - Vec2(tp); d = d.normalize() if d.magnitude > 1e-9 else Vec2(1, 0); nrm = d.orthogonal()
        al, aw = 2.5 * k, 0.45 * k
        p0 = Vec2(tp); b = p0 + d * al
        h = msp.add_hatch(color=LEAD_C, dxfattribs={'layer': 'A-ANNO-SPEC'}); h.paths.add_polyline_path([tuple(p0), tuple(b + nrm * aw), tuple(b - nrm * aw)], is_closed=True)
    msp.add_line(elbow, text_at, dxfattribs=A)
    for i, t in enumerate(lines):
        e = c.T(t, (text_at[0] + (-0.8 if align_right else 0.8) * k, text_at[1] - i * 2.6 * 2.0 * k + 0.6 * k), h=2.0 * k, layer='A-ANNO-SPEC', align='BOTTOM_RIGHT' if align_right else 'BOTTOM_LEFT')
        e.dxf.color = NOTE_C
        try: e.dxf.width = 0.9
        except Exception: pass


def level_mark(c, u, z, text, right, ap_off=1.8):
    """เครื่องหมายระดับพื้นข้างรูปตัด (ต้นฉบับ ท12 A.6.04: ข้อความสูง 2.1 มม. + ▽ กว้าง 2.6 สูง 2.3 มม. + เส้นใต้)
    ap_off = ระยะ ▽ จากปลายเส้นด้านรูป (มม.) — ถอยมากขึ้นเมื่อปลายเส้นอยู่ชิดข้อความมิติ"""
    k, msp = c.k, c.msp; A = {'layer': 'A-ANNO-LEVL'}; H = 2.1 * k; tw_, th_ = 1.3 * k, 2.3 * k
    tw = text_w(text, H) * 0.9
    if right:
        x0 = u; ap = x0 + ap_off * k; tx = ap + tw_ + 1.0 * k; x1 = tx + tw + 0.5 * k
        e = c.T(text, (tx, z + 0.6 * k), h=H, layer='A-ANNO-LEVL', align='LEFT')
    else:
        x1 = u; ap = x1 - ap_off * k; tx = ap - tw_ - 1.0 * k; x0 = tx - tw - 0.5 * k
        e = c.T(text, (tx, z + 0.6 * k), h=H, layer='A-ANNO-LEVL', align='RIGHT')
    e.dxf.color = 2
    try: e.dxf.width = 0.9
    except Exception: pass
    msp.add_line((x0, z), (x1, z), dxfattribs={**A, 'color': 2})
    msp.add_lwpolyline([(ap, z), (ap + tw_, z + th_), (ap - tw_, z + th_)], close=True, dxfattribs={**A, 'color': 3})


def _parts(sec):
    """แนวตัดหักมุม → [(sec ของท่อน, ฝั่ง)] · ท่อนแรก = ฝั่งพิกัดต่ำกว่าแนวหัก (at) · ท่อนสอง = ฝั่งสูงกว่า (at2)"""
    jog = (sec.get('jog') or [None])[0]
    if not jog: return [(sec, None)]
    split, at2 = jog
    return [(dict(sec, at=sec['at']), ('lo', split)), (dict(sec, at=at2), ('hi', split))]


def draw_section(doc, m, det, sec, cts, frame_xy):
    """รูปตัดเคาน์เตอร์: ทีละท่อนของแนวตัด (หักมุม = ระนาบตัดคนละตำแหน่ง แต่ละท่อนวาดเฉพาะฝั่งของตัวเอง
    · รอยต่อย้ายไปที่ผิวผนังที่แนวหักผ่าน ไม่ให้เกิดเส้นกลางผนัง) แล้วเติมเหล็ก มิติ ป้ายชี้ ป้ายผนังบนรูปรวม"""
    from sect.view import clipping
    from sect import struct as s_struct, cut as s_cut, doors as s_doors
    from elev import solids as e_solids, outline as e_outline, patterns as e_patt, openmark as e_open, fixtures as e_fx
    P = []
    for sp, side in _parts(sec):
        with clipping(sp):
            e_solids.EXTRA[:] = [s_struct.build]; e_solids.POST[:] = [s_struct.post]
            cp = Ctx(doc, m, 25, extent=(0, 0, 1, 1))
            try: e_outline.compute(cp, sp['look'])
            finally: e_solids.EXTRA[:] = []; e_solids.POST[:] = []
            e_outline.roof_u(cp); s_cut.split_ground(cp)
        P.append((sp, side, cp, slab_profile(cp, cts, sp)))
    c = P[-1][2]; V = c.V
    # ช่วง u ของแต่ละท่อน
    rng = [(-BIG_U, BIG_U)] * len(P)
    if len(P) == 2:
        split = P[0][1][1]
        uj = V.u(sec['at'], split) if sec['axis'] == 'x' else V.u(split, sec['at'])
        ulo = V.u(sec['at'], split - 0.01) if sec['axis'] == 'x' else V.u(split - 0.01, sec['at'])
        sg = 1 if ulo > uj else -1                                  # ทิศ u ของฝั่ง lo
        wf = [f.poly.bounds for f in P[1][2].faces if f.cut and f.cls == 'wall' and f.poly.bounds[0] - 1e-6 <= uj <= f.poly.bounds[2] + 1e-6 and f.poly.bounds[3] > 1.0]
        us = (max(b[2] for b in wf) if sg > 0 else min(b[0] for b in wf)) if wf else uj    # ผิวผนังฝั่ง lo
        rng = [(us, BIG_U), (-BIG_U, us)] if sg > 0 else [(-BIG_U, us), (us, BIG_U)]
    inr = lambda u, r: r[0] - 1e-3 <= u <= r[1] + 1e-3
    segs = sorted([s for (_, _, _, ss), r in zip(P, rng) for s in ss if inr((s['u0'] + s['u1']) / 2, r)], key=lambda s: s['u0'])
    if not segs: raise SystemExit(f'แนวตัด {sec["id"]} ไม่ผ่านเคาน์เตอร์ {[f["id"] for f in cts]}')
    sp_ = spec_bars(cts[0].get('spec'))
    for s in segs: s['spacing'] = sp_[0][1] if sp_ else 0.15
    ua, ub = segs[0]['u0'], segs[-1]['u1']
    fl = _floor_z(m, sec, segs)
    z_in = fl[0]; wt = D._wall_top(m, _box(c, segs, sec))
    u0, u1 = ua - SECT_MARGIN[0], ub + SECT_MARGIN[1]; z0, z1 = z_in + SECT_Z[0], wt + SECT_Z[1]
    h0 = {e.dxf.handle for e in c.msp}
    faces, fxd, mirrors, clip_n, holes = [], [], [], [], []
    for (sp, side, cp, _), r in zip(P, rng):
        with clipping(sp):
            cp.win = (u0, z0, u1, z1)
            hp = {e.dxf.handle for e in cp.msp}
            e_outline.draw(cp); e_patt.draw(cp); e_open.draw(cp); e_fx.draw(cp)
            s_doors.draw(cp)
            s_cut.draw(cp)
            for e in [e for e in cp.msp if e.dxf.handle not in hp and e.dxf.layer == 'A-SECT-BGND']: cp.msp.delete_entity(e)
            new = {e.dxf.handle for e in cp.msp} - hp
            clip_n.append(clipwin.clip(cp.msp, new, sbox(max(u0, r[0]), z0, min(u1, r[1]), z1)))
            holes += cp.info.get('lav_holes', [])
            faces += [f for f in cp.faces if inr((f.poly.bounds[0] + f.poly.bounds[2]) / 2, r)] if True else []
            fxd += [d for d in getattr(cp, 'fx_drawn', []) if d.get('bb') and inr((d['bb'][0] + d['bb'][2]) / 2, r)]
            mirrors += cut_mirrors(cp, m, sp, r)
    c.faces, c.fx_drawn, c.mirrors, c.win = faces, fxd, mirrors, (u0, z0, u1, z1)
    c.info['clip'] = clip_n; c.info['lav_holes'] = holes
    c.msp.add_lwpolyline([(u0, z0), (u1, z0), (u1, z1), (u0, z1)], close=True, dxfattribs={'layer': 'A-ANNO-DIMS', 'linetype': 'HIDDEN2', 'ltscale': c.scale / 100})
    c.info['pens'] = D.sect_pens(c, h0)
    from ezdxf import bbox as _bb0
    zlo = min(s_['zb'] for s_ in segs) - 1e-3; zhi = max(s_['zf'] for s_ in segs) + 1e-3; n7 = 0
    for e in c.msp.query('LWPOLYLINE[layer=="A-SECT-CUT"]'):        # ขอบหน้าตัดแผ่นเคาน์เตอร์ + ผิว = สี 7 (ต้นฉบับ ท12 A.6.04 ชั้น 0 สี 7 · ไม่ใช่ 3 แบบพื้น/คาน)
        if e.dxf.handle in h0 or e.dxf.color != 3: continue
        b = _bb0.extents([e], fast=True)
        if b.has_data and b.extmin.y >= zlo and b.extmax.y <= zhi and b.extmin.x >= ua - 1e-3 and b.extmax.x <= ub + 1e-3: e.dxf.color = 7; n7 += 1
    c.info['counter_pen7'] = n7
    cutw = [f.poly for f in c.faces if f.cut and f.cls == 'wall' and f.poly.bounds[2] > segs[0]['u1'] - 1e-3 and f.poly.bounds[0] < segs[-1]['u0'] + 1e-3]
    wall_u = (segs[0]['u1'], segs[-1]['u0']) if len(segs) > 1 else (segs[0]['u1'], segs[0]['u1'] + 0.10)
    lint = next(((f.poly.bounds[1], f.poly.bounds[1]) for f in c.faces if f.cut and f.cls == 'lintel' and wall_u[0] - 1e-3 <= f.poly.bounds[0] and f.poly.bounds[2] <= wall_u[1] + 1e-3), None)
    for s in segs:                                                   # ชิ้นแผ่นตามแนวตัด (ช่องอ่างแบ่งแผ่น)
        g = unary_union([f.poly for f in c.faces if f.cut and f.cls == 'counter' and f.poly.bounds[0] >= s['u0'] - 1e-3 and f.poly.bounds[2] <= s['u1'] + 1e-3])
        s['pieces'] = sorted((round(q.bounds[0], 4), round(q.bounds[2], 4)) for q in polys(g)) or [(s['u0'], s['u1'])]
    nb, nd = draw_bars(c, segs, wall_u, lint)
    c.info['bars'] = dict(lines=nb, dots=nd, lintel=bool(lint), walls=len(cutw), pieces=[s['pieces'] for s in segs])
    c.info['dims'] = sect_dims(c, segs, wall_u, fl, wt, lint)
    c.info['notes'] = sect_notes(c, m, cts, segs, wall_u, fl, wt)
    for (z, txt), right in zip(((fl[0], _lev_text(m, sec, segs, 0)), (fl[1], _lev_text(m, sec, segs, 1))), (False, True)):
        level_mark(c, (ua - 36.0 * c.k) if not right else (ub + 24.4 * c.k), z, txt, right)   # ต้นฉบับ: ซ้ายจบก่อนหน้าเคาน์เตอร์ใน 36 มม. · ขวาเริ่มหลังหน้าเคาน์เตอร์นอก 24.4 มม.
    c.info['low_tags'] = low_wall_tags(c, segs, fl)
    h_t = {e.dxf.handle for e in c.msp}
    with clipping(P[-1][0]):
        c.info['tags'] = sect_tags(c, det, sec, fl, wt, segs, wall_u)
    Wn = sbox(u0, z0, u1, z1)
    from ezdxf import bbox as _bb
    out_ = [e for e in c.msp if e.dxf.handle not in h_t and not (lambda b: b.has_data and Wn.contains(sbox(b.extmin.x, b.extmin.y, b.extmax.x, b.extmax.y)))(_bb.extents([e], fast=True))]
    for e in out_: c.msp.delete_entity(e)
    c.info['tags_out'] = len(out_)
    new = {e.dxf.handle for e in c.msp} - h0
    dx = frame_xy[0] + SECT_AT_MM[0] * c.k - ua; dy = frame_xy[1] + SECT_AT_MM[1] * c.k - z_in
    bad = 0
    for e in c.msp:
        if e.dxf.handle in new:
            try: e.translate(dx, dy, 0)
            except Exception: bad += 1
    c.info['translate_fail'] = bad; c.info['win'] = [round(v, 3) for v in c.win]
    return c


def _box(c, segs, sec):
    V = c.V; at = sec['at']
    ys = [-segs[0]['u0'], -segs[-1]['u1']] if sec['look'][0] > 0 else [segs[0]['u0'], segs[-1]['u1']]
    return (at - 0.05, min(ys), at + 0.05, max(ys))


def _floor_at(m, x, y):
    q = Point(x, y); best = None
    for f in m.get('finishes', []):
        if f.get('kind') != 'floor' or not f.get('polygon'): continue
        g = Polygon(f['polygon'])
        if g.buffer(1e-6).contains(q) and (best is None or g.area < best[0]): best = (g.area, f)
    return best[1] if best else None


def _xy(sec, u):
    return (sec['at'], -u) if sec['look'][0] > 0 else (sec['at'], u)


def _floor_z(m, sec, segs):
    """ระดับพื้นใต้เคาน์เตอร์ฝั่งซ้าย/ขวาของรูปตัด"""
    a = _floor_at(m, *_xy(sec, (segs[0]['u0'] + segs[0]['u1']) / 2)); b = _floor_at(m, *_xy(sec, (segs[-1]['u0'] + segs[-1]['u1']) / 2))
    return ((a or {}).get('z', 0.0), (b or {}).get('z', 0.0))


def _lev_text(m, sec, segs, i):
    s = segs[0] if i == 0 else segs[-1]
    f = _floor_at(m, *_xy(sec, (s['u0'] + s['u1']) / 2)) or {}
    z = f.get('z', 0.0); room = re.sub(r'(ห้องน้ำ)(ชาย|หญิง)$', r'\1', f.get('room') or '')
    room = {'ทางเข้า': 'ภายนอก'}.get(room, room)
    v = f"{'+' if z >= 0 else ''}{z:.2f}"
    return f'ระดับพื้น{room} {v}' if i == 0 else f'{v} ระดับพื้น{room}'


def sect_dims(c, segs, wall_u, fl, wt, lint):
    """มิติรูปตัด (ต้นฉบับ ท12 A.6.04):
    ซ้าย: พื้น→ยอดผนังเตี้ย→ท้องแผ่น→หลังแผ่น · พื้น→ผิวเคาน์เตอร์ · พื้น→ขอบอ่าง→ล่างกระจก→บนกระจก→ยอดผนัง→ยอดระแนง + รวม
    ขวา: พื้น→ยอดผนังเตี้ย→ท้องแผ่น→หลังแผ่น · พื้น→ขอบอ่าง
    ล่าง: ผนังเตี้ย / ช่องใต้เคาน์เตอร์ (+ รวม) ทั้งสองฝั่ง · บน: หน้า→ขอบอ่าง→หลังอ่าง→ผิวผนัง (ฝั่งใน) · ผิวผนัง→หน้า (ฝั่งนอก)"""
    from elev.grid import dim
    k = c.k; n = 0
    def v(u, zs, base):
        nonlocal n
        zs = sorted(set(round(z, 4) for z in zs))
        for a, b in zip(zs, zs[1:]):
            if b - a > 1e-3: dim(c, (u, a), (u, b), base, vert=True); n += 1
    def h(pts, zline, zref):
        nonlocal n
        pts = sorted(set(round(p, 4) for p in pts))
        for a, b in zip(pts, pts[1:]):
            if b - a > 1e-3: dim(c, (a, zref), (b, zref), zline); n += 1
    kw = [f.poly.bounds for f in c.faces if f.cut and f.cls == 'wall' and f.poly.bounds[3] < 0.7 and f.poly.bounds[2] - f.poly.bounds[0] < 0.2]
    kw_top = lambda s: max((b[3] for b in kw if s['u0'] - 1e-3 <= b[0] and b[2] <= s['u1'] + 1e-3), default=None)
    lav = [d for d in getattr(c, 'fx_drawn', []) if d.get('bb') and 'LAV' in (d.get('id') or '')]
    rim = max((d['bb'][3] for d in lav), default=None)
    mir = getattr(c, 'mirrors', [])
    s0, s1 = segs[0], segs[-1]
    inw = [f.poly.bounds for f in c.faces if f.cut and f.poly.bounds[0] >= wall_u[0] - 0.02 and f.poly.bounds[2] <= wall_u[1] + 0.02]
    wtop = max((f.poly.bounds[3] for f in c.faces if f.cut and f.cls == 'wall' and f.poly.bounds[0] >= wall_u[0] - 0.02 and f.poly.bounds[2] <= wall_u[1] + 0.02), default=wt)
    louv = max((b[3] for b, f in zip(inw, [f for f in c.faces if f.cut and f.poly.bounds[0] >= wall_u[0] - 0.02 and f.poly.bounds[2] <= wall_u[1] + 0.02]) if f.cls in ('wall', 'cut_infill', 'lintel')), default=wtop)   # ยอดผนัง → ยอดระแนง/ช่องโล่ง (ต้นฉบับ 0.34 + 0.70)
    ul = s0['u0']
    # ซ้าย
    zl = [fl[0], kw_top(s0) or fl[0], s0['zb'], s0['zt']]
    v(ul, zl, ul - 20.3 * k)
    v(ul, [fl[0], s0['zf']], ul - 24.3 * k)
    zc = [fl[0]] + ([rim] if rim else []) + ([min(b[1] for b in mir), max(b[3] for b in mir)] if mir else []) + [wtop, louv]
    v(ul, zc, ul - 28.3 * k)
    dim(c, (ul - 28.3 * k, fl[0]), (ul - 28.3 * k, louv), ul - 34.0 * k, vert=True); n += 1
    # ขวา
    ur = s1['u1']
    v(ur, [fl[1], kw_top(s1) or fl[1], s1['zb'], s1['zt']], ur + 19.0 * k)
    if rim: v(ur, [fl[1], rim], ur + 23.0 * k)
    # ล่าง
    for s, fz in ((s0, fl[0]), (s1, fl[1])):
        kb = [b for b in kw if s['u0'] - 1e-3 <= b[0] and b[2] <= s['u1'] + 1e-3]
        pts = [s['u0'], s['u1']] + [x for b in kb for x in (b[0], b[2])]
        h(pts, fl[0] - 24.0 * k, fz)
        h([s['u0'], s['u1']], fl[0] - 28.0 * k, fz)
    # บน (เหนือขอบอ่าง)
    zt = (max(d['bb'][3] for d in lav) if lav else s0['zf'] + 0.2) + 0.13
    for s in (s0, s1):                                   # ชิ้นแผ่น (ช่องอ่าง) — ต้นฉบับ 0.07 / 0.41 / 0.12 · ฝั่งไม่มีช่อง = ลึกเคาน์เตอร์
        h([s['u0'], s['u1']] + [x for p in s.get('pieces', []) for x in p], zt, s['zf'])
    return n


def sect_notes(c, m, cts, segs, wall_u, fl, wt):
    """ป้ายชี้ข้างขวารูปตัด (คอลัมน์ข้อความ ห่างหน้าเคาน์เตอร์นอก 0.272 ม.) + ท่อน้ำทิ้งซ้าย/ขวาใต้พื้น"""
    k = c.k; nt = counter_notes(m, cts); s0, s1 = segs[0], segs[-1]
    tx = s1['u1'] + 0.272; zt = s0['zf']; n = 0
    mir = getattr(c, 'mirrors', [])
    if nt.get('mirror') and mir:
        zr = zt + 1.207
        tips = [((b[0] + b[2]) / 2, zr - 0.33) for b in mir]
        leader(c, tips, (tx - 0.65, zr), (tx, zr), nt['mirror']); n += 1
    rows = [zt + 0.808, zt + 0.65]
    zbar = s1['zt'] - COVER - HOOK_R
    for i, t in enumerate(nt.get('bars', [])[:2]):
        z = rows[i]
        if i == 0: tip = (s1['u0'] + (s1['u1'] - s1['u0']) * 0.5, zbar)          # เหล็กกระจาย (จุด)
        else: tip = (s1['u0'] + (s1['u1'] - s1['u0']) * 0.85, s1['zt'] - COVER)   # เหล็กหลัก
        el = (tx - 0.26, z)                                                 # ต้นฉบับ: เส้นนอนจากข้อความ ~10 มม. แล้วเฉียงลงเป้า
        leader(c, tip, el, (tx, z), [t]); n += 1
    if nt.get('finish'):
        z = zt + 0.405; tip = (s1['u1'] - 0.01, s1['zf'] - 0.005); el = (tx - 0.26, z)
        leader(c, tip, el, (tx, z), [nt['finish']]); n += 1
    if nt.get('waste'):
        lav = [d['bb'] for d in getattr(c, 'fx_drawn', []) if d.get('bb') and 'LAV' in (d.get('id') or '')]
        for s, fz, right in ((s0, fl[0], False), (s1, fl[1], True)):
            b = next((b for b in lav if s['u0'] - 0.05 <= (b[0] + b[2]) / 2 <= s['u1'] + 0.05), None)
            if not b: continue
            tip = ((b[0] + b[2]) / 2, fz + 0.30); z = fl[0] - 0.217
            el = (tip[0] + (0.27 if right else -0.27) * (z - tip[1]) * (-1), z)
            leader(c, tip, el, (tx if right else s0['u0'] - SECT_MARGIN[0] - 0.02, z), [nt['waste']], align_right=not right); n += 1
    return n


def low_wall_tags(c, segs, fl):
    """ป้ายผนังเตี้ยหน้าเคาน์เตอร์ที่ถูกตัด: ผิวฝั่งหน้า (ฝั่งห้อง) สูงพื้น + 0.063 (ต้นฉบับ ท12 A.6.04)"""
    from plan.tags import wall_tag_block
    tag = {}
    for f in c.m.get('finishes', []):
        if f.get('kind') == 'wall' and f.get('side') in ('L', 'R') and f.get('tag'): tag.setdefault(f['wall'], f['tag'])
    n = 0
    for s, fz in ((segs[0], fl[0]), (segs[-1], fl[1])):
        kw = [f for f in c.faces if f.cut and f.cls == 'wall' and f.poly.bounds[3] < 0.7 and s['u0'] - 1e-3 <= f.poly.bounds[0] and f.poly.bounds[2] <= s['u1'] + 1e-3]
        for f in kw:
            if f.src not in tag: continue
            b = f.poly.bounds
            left = abs(b[0] - s['u0']) < abs(b[2] - s['u1'])         # ผนังอยู่ฝั่งซ้ายของเคาน์เตอร์ → ป้ายด้านซ้าย
            apex = (b[0], fz + 0.063) if left else (b[2], fz + 0.063)
            wall_tag_block(c.msp, apex, (-1, 0) if left else (1, 0), tag[f.src], c.k); n += 1
    return n


def sect_tags(c, det, sec, fl, wt, segs, wall_u):
    """ป้ายผนังในรูปตัด: ผนังตัด 2 หน้า (sect/tags) แถว ใต้เคาน์เตอร์ / เหนือเคาน์เตอร์ / สูง (ต้นฉบับ พื้น+0.27 · +0.79 · +2.15) · ผนังเตี้ย = พื้น+0.06"""
    from sect import tags as s_tags
    rows = lambda fz, a, b: [] if b < 0.7 else [fz + 0.27, fz + 0.79, fz + 2.15]   # ผนังเตี้ย: low_wall_tags
    try:
        todo = s_tags.draw(c, f"{det['sheet']}{sec['id']}", rows=rows, back_row=None)
        return len(todo)
    except Exception as ex:
        return f'ป้ายผนังไม่สำเร็จ: {ex}'


# ---------------- แผ่น ----------------
def draw(doc, m, scale=25, sheet_no='A.6.04'):
    from common import frame
    from detail import fixplan
    sym_lib(doc)
    det = D.detail_of(m, sheet_no)
    if det is None: raise SystemExit(f'ไม่มี drawing.details แผ่น {sheet_no}')
    cts = counters_of(m, det)
    if not cts: raise SystemExit(f'drawing.details {sheet_no}: ไม่มีเคาน์เตอร์ {det.get("counters")}')
    win = tuple(det['win'])
    c = Ctx(doc, m, scale, extent=win)
    D.draw_plan(c, det, win)
    fr = [e for e in c.msp.query('LWPOLYLINE[layer=="A-ANNO-DIMS"]')][-1]          # กรอบตัด: เส้นประ (ต้นฉบับ DIM HIDDEN2)
    fr.dxf.linetype = 'HIDDEN2'; fr.dxf.ltscale = c.scale / 100; fr.dxf.color = 256
    plan_dims(c, det, win, cts)
    c.dim_left = win[0] - 5.2 * c.k + 3.0 * c.k
    D.draw_grid(c, win)
    annotate_plan(c, det, win)
    c.lay = dict(s=c.scale / 100, ox=win[0] - PLAN_AT_MM[0] * c.k, oy=win[1] - PLAN_AT_MM[1] * c.k)
    frame.frame_block(c, sheet_no)
    fxy = (c.lay['ox'], c.lay['oy'])
    secs = det.get('sections') or []
    for sec in secs: draw_jog_section(c, det, sec, win)
    nums = callout_syms(c, det, cts)
    draw_plan_title(c, det, sheet_no, [det['plan_id']] if det.get('plan_id') else sorted(nums))
    its = D.room_items(m, sbox(*win).bounds)
    fixplan.table(c, its, fxy[0] + TABLE_MM[0] * c.k, fxy[1] + TABLE_MM[1] * c.k, head=True, blank=1)
    for sec in secs:
        cs = draw_section(doc, m, det, dict(sec, sheet=sheet_no), cts, fxy)
        D.draw_title(c, TITLE_AT_MM[sec['id']], 'รูปตัด', sec['id'], sheet_no)
        c.info[f'sect_{sec["id"]}'] = {k_: v for k_, v in cs.info.items() if k_ in ('clip', 'translate_fail', 'bars', 'dims', 'notes', 'tags', 'win', 'pens')}
    return dict(scale=c.scale, frame=c.info.pop('frame'), **c.info)

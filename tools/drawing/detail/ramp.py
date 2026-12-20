"""ก้อน 6f: A.5.01 แบบขยายทางลาด แปลน 1:25 + รูปตัด X 1:25 + รูปตัด Y 1:10 (ต้นฉบับ ท12 PDF หน้า 16) — สกิล dw-detail

drawing.details[] = {sheet, title, ramp: id พื้นทางลาด (finishes floor), win: [x0, y0, x1, y1] กรอบตัดแปลน,
                     sections: [{id, axis, at, look, scale, line: [หัว, ท้าย], gap: [a, b]}],
                     room_tags: [{at: [x, y]}], note: {to: [x, y], at: [x, y]}}
- แปลน: โมดูล plan/ ทั้งอาคารแล้วตัดกรอบ win (เส้น DIM สี 1 ตามต้นฉบับ) · บั้งทางลาด + SLOPE (floors) · ป้าย F ทางลาด/ชานพัก
  · ป้ายห้องตามจุดในโมเดล (นอกกรอบได้) · ป้ายผนังในกรอบ · มิติ ล่าง (ทางลาด–ชานพัก–คัน / รวม) ขวา (คัน–ช่องทาง / รวม)
  · ป้ายชี้ "ทางลาด" + สเปกพื้น · แนวตัด X/Y (ช่วงเว้นตามต้นฉบับ) · ตารางวัสดุเฉพาะรหัสของทางลาด
- ไม่มีกริด (ต้นฉบับ A.5.01)
"""
import math, re
from ezdxf.math import Vec2
from shapely.geometry import Point, Polygon, LineString, box as sbox
from shapely.ops import unary_union
from common.core import *
from common import clipwin
from detail import disroom as D

PLAN_AT_MM = (52.6, 191.6)          # มุมล่างซ้ายกรอบตัดแปลน (มม. จากจุดตั้งกรอบ · ต้นฉบับ ท12 A.5.01)
TITLE_AT_MM = {'plan': (112.52, 159.74), 'X': (113.25, 49.81), 'Y': (294.17, 49.81)}   # จุดเริ่มเส้นใต้ชื่อรูป (บล็อก *U791 / *U229 ต้นฉบับ)
LEGEND_MM = (273.77, 351.26, 243.51)  # ตารางวัสดุ: ซ้าย ขวา บน (ต้นฉบับ: กล่องพื้นกับผนังห่างกัน 3.0 มม.)
DIM_ROWS = dict(bot=(9.0, 14.5), right=(18.5, 24.0))   # แถวมิติห่างกรอบตัด (มม.) แถวย่อย / รวม
LEAD_C, NOTE_C = 1, 2
BIG_ = 1e3


def ramp_of(m, det):
    fl = {f['id']: f for f in m.get('finishes', []) if f.get('kind') == 'floor' and f.get('polygon')}
    r = fl.get(det.get('ramp')) or next((f for f in fl.values() if 'ทางลาด' in (f.get('room') or '') and 'ชานพัก' not in (f.get('room') or '')), None)
    if r is None: raise SystemExit('ไม่มีพื้นทางลาดในโมเดล (finishes floor ห้อง "ทางลาด")')
    pg = Polygon(r['polygon'])
    land = [f for f in fl.values() if 'ชานพัก' in (f.get('room') or '') and Polygon(f['polygon']).buffer(0.02).intersects(pg)]
    return r, land


def curbs_of(m, g):
    """คันขอบรอบทางลาด/ชานพัก (walls kind other ทับผืน) → [(wall, polygon)]"""
    out = []
    for w in m.get('walls', []):
        if w.get('kind') != 'other' or len(w.get('path') or []) != 2: continue
        ln = LineString(w['path'])
        if g.buffer(0.01).contains(ln): out.append((w, ln.buffer(w['t'] / 2, cap_style=2)))
    return out


def ramp_codes(m, r, land):
    """รหัสตารางวัสดุของแผ่น: พื้นทางลาด/ชานพัก + ป้ายผนังของคัน (finishes wall ห้องทางลาด)"""
    codes = floor_codes(m)
    fl = {codes.get(f['spec']) for f in [r] + land} - {None}
    rooms = {f.get('room') for f in [r] + land}
    wl = {str(f['tag']) for f in m.get('finishes', []) if f.get('kind') == 'wall' and f.get('tag') and f.get('room') in rooms}
    wl |= {str(f2['tag']) for a in m.get('finishes', []) if a.get('kind') == 'struct' and a.get('room') in rooms for f2 in a.get('faces', []) if f2.get('tag')}
    return {'floor': fl, 'wall': wl}


# ---------------- แปลน ----------------
def plan_dims(c, det, win, r, land):
    """มิติแปลน (ต้นฉบับ ท12 A.5.01): ล่าง = ต้นทางลาด → ชานพัก → ผิวในคันปลาย → ปลาย / รวม · ขวา = ผิวนอกคัน → ผิวในคัน → ขอบใน / รวม"""
    from plan.dims import chain, pairs
    k = c.k; n = 0
    g = unary_union([Polygon(f['polygon']) for f in [r] + land]); x0, y0, x1, y1 = g.bounds
    cu = curbs_of(c.m, g)
    gr = Polygon(r['polygon']).bounds
    xs = {x0, x1, gr[0], gr[2]} | {round(b.bounds[0], 4) for w, b in cu if b.bounds[3] - b.bounds[1] > b.bounds[2] - b.bounds[0]}
    ys = {y0, y1} | {round(b.bounds[3], 4) for w, b in cu if b.bounds[2] - b.bounds[0] > b.bounds[3] - b.bounds[1]}
    xs = sorted(v for v in xs if x0 - 1e-6 <= v <= x1 + 1e-6); ys = sorted(v for v in ys if y0 - 1e-6 <= v <= y1 + 1e-6)
    rb1, rb2 = (win[1] - v * k for v in DIM_ROWS['bot']); rr1, rr2 = (win[2] + v * k for v in DIM_ROWS['right'])
    n += chain(c, pairs(xs), rb1, True, 1, False, (y0 - rb1) - 1.5 * k, dots=False, dot_at=[])
    n += chain(c, [(x0, x1)], rb2, True, 1, False, (y0 - rb2) - 1.5 * k, dots=False, dot_at=[])
    n += chain(c, pairs(ys), rr1, False, -1, False, (rr1 - x1) - 1.5 * k, dots=False, dot_at=[])
    n += chain(c, [(y0, y1)], rr2, False, -1, False, (rr2 - x1) - 1.5 * k, dots=False, dot_at=[])
    c.info['plan_dims'] = n
    return xs, ys


def leader(c, tip, elbow, text_at, text, right=True):
    """ป้ายชี้แปลน (ต้นฉบับ A.5.01 ชั้น DIM สี 1): หัวลูกศรทึบยาว 2.5 มม. → เส้นเฉียง → เส้นนอน → ข้อความสี 2 สูง 2 มม. (ท้ายเส้นนอน)"""
    k, msp = c.k, c.msp; A = {'layer': 'A-ANNO-SPEC', 'color': LEAD_C}
    msp.add_line(tip, elbow, dxfattribs=A); msp.add_line(elbow, text_at, dxfattribs=A)
    d = (Vec2(elbow) - Vec2(tip)).normalize(); nrm = d.orthogonal(); p0 = Vec2(tip); b = p0 + d * (2.5 * k)
    h = msp.add_hatch(color=LEAD_C, dxfattribs={'layer': 'A-ANNO-SPEC'}); h.paths.add_polyline_path([tuple(p0), tuple(b + nrm * 0.45 * k), tuple(b - nrm * 0.45 * k)], is_closed=True)
    e = c.T(text, (text_at[0] - 0.8 * k, text_at[1]), h=2.0 * k, layer='A-ANNO-SPEC', align='MIDDLE_RIGHT' if right else 'MIDDLE_LEFT')
    e.dxf.color = NOTE_C


def ramp_note(c, det, r, win):
    """ป้ายชี้ "ทางลาด" + สเปกพื้น (ต้นฉบับ: ทางลาดพื้นผิวทรายล้าง) · ตำแหน่ง drawing.details[].note {to, at} หรือ อัตโนมัติ (ใต้กรอบ ซ้าย)"""
    nt = det.get('note') or {}
    pg = Polygon(r['polygon']); x0, y0, x1, y1 = pg.bounds
    tip = tuple(nt.get('to') or (x0 + 0.43 * (x1 - x0), y0 + 0.30 * (y1 - y0)))
    at = tuple(nt.get('at') or (x0 + 0.18 * (x1 - x0), win[1] - 24.0 * c.k))
    el = (at[0] + 8.2 * c.k, at[1])
    text = ('ทางลาด' + r['spec']) if not (r.get('spec') or '').startswith('ทางลาด') else r['spec']
    leader(c, tip, el, at, text)
    return text


def annotate_plan(c, det, win, r, land):
    from plan import tags, floors
    k = c.k; W = sbox(*win)
    h0 = {e.dxf.handle for e in c.msp}
    c.obst = unary_union([c.wall, c.lowu if not c.lowu.is_empty else c.wall] + ([c.colu] if c.colu is not None else []) + c.swings + c.door_tags + ([c.fx_geo] if c.fx_geo is not None else []))
    floors.draw_ramp_step(c)
    codes = floor_codes(c.m); obst = c.obst
    for f in [r] + land:
        z = f.get('z', 0); lev = f"{'+' if z >= 0 else ''}{z:.2f}" if 'ชานพัก' in (f.get('room') or '') else None
        obst = obst.union(tags.ramp_tag(c, Polygon(f['polygon']), codes.get(f['spec'], ''), lev, obst))
    c.obst = obst
    tags.wall_tag_step(c)
    new = {e.dxf.handle for e in c.msp} - h0
    c.info['anno_clip'] = clipwin.clip(c.msp, new, W.buffer(-0.01))
    from detail.counter import room_tag_at
    for rt in det.get('room_tags') or []: room_tag_at(c, rt['at'])
    curb_tags(c, r, land)
    c.info['note'] = ramp_note(c, det, r, win)


def curb_tags(c, r, land):
    """ป้ายผนังของคันขอบ (A.2.01 ซ่อนไว้ · ต้นฉบับ A.5.01 มี): กลางผิวนอกคันแต่ละตัว ยอดชี้เข้าผิว ตัวป้ายอยู่นอกทางลาด"""
    from plan.tags import wall_tag_block
    g = unary_union([Polygon(f['polygon']) for f in [r] + land]); ctr = g.centroid; n = 0
    tag = {}
    for f in c.m.get('finishes', []):
        if f.get('kind') == 'wall' and f.get('tag'): tag.setdefault(f['wall'], f['tag'])
    for w, b in curbs_of(c.m, g):
        if w['id'] not in tag: continue
        (ax, ay), (bx, by) = w['path']; d = Vec2(bx - ax, by - ay).normalize(); nr = d.orthogonal()
        mid = Vec2((ax + bx) / 2, (ay + by) / 2)
        if (mid - Vec2(ctr.x, ctr.y)).dot(nr) < 0: nr = -nr
        apex = mid + nr * (w['t'] / 2)
        if g.exterior.distance(Point(apex.x, apex.y)) > 0.01: continue        # ผิวนอกต้องเป็นขอบทางลาด
        wall_tag_block(c.msp, tuple(apex), tuple(nr), tag[w['id']], c.k); n += 1
    c.info['curb_tags'] = n


def section_lines(c, det, win, r, land):
    """แนวตัด X/Y (common.sections.draw_section2 · สัญลักษณ์ตามต้นฉบับ) · line = [หัว, ท้าย] ตามแนวแกน · gap = ช่วงเว้นกลางทางลาด"""
    from common.sections import draw_section2
    k = c.k; g = unary_union([Polygon(f['polygon']) for f in [r] + land]); bx = g.bounds
    for sec in det.get('sections') or []:
        sec = dict(sec, sheet=det['sheet'])
        if sec['axis'] == 'y':
            a, b = sec.get('line') or (win[0] - 0.63, win[2] + 0.83)
            head, tail = (a, sec['at']), (b, sec['at'])
        else:
            a, b = sec.get('line') or (win[3] + 0.35, win[1] - 0.54)
            head, tail = (sec['at'], a), (sec['at'], b)
        draw_section2(c.msp, c.T, k, sec, head, tail, wb=bx, min_span=0.5, gap=sec.get('gap'))


def draw_plan_part(doc, m, det, scale):
    from common import frame
    r, land = ramp_of(m, det)
    win = tuple(det['win'])
    c = Ctx(doc, m, scale, extent=win)
    D.draw_plan(c, det, win)
    annotate_plan(c, det, win, r, land)
    plan_dims(c, det, win, r, land)
    c.lay = dict(s=c.scale / 100, ox=win[0] - PLAN_AT_MM[0] * c.k, oy=win[1] - PLAN_AT_MM[1] * c.k)
    frame.frame_block(c, det['sheet'], frame.ORIG_MM_FIX)
    section_lines(c, det, win, r, land)
    D.draw_title(c, TITLE_AT_MM['plan'], det.get('title') or 'แบบขยายทางลาด', None, det['sheet'])
    L0, L1, LT = LEGEND_MM
    frame.draw_legend(c.msp, c.T, c.k, m, c.lay['ox'] + L0 * c.k, c.lay['ox'] + L1 * c.k, c.lay['oy'] + LT * c.k, only=ramp_codes(m, r, land), gap=3.0, row0=7.0)
    return c, r, land


# ---------------- รูปตัด X (1:25) / Y (1:10) ----------------
SECT_AT_MM = {'X': (60.6, 103.0), 'Y': (280.9, 106.6)}   # จุด (u ต้นทางลาด/ผิวนอกคัน, z ±0.00) บนแผ่น (มม. จากจุดตั้งกรอบ · ต้นฉบับ ท12 A.5.01)
SECT_PAD = dict(lo=0.57, hi=0.35, below=0.43, above=0.11)  # กรอบรูปตัดพ้นทางลาด: ฝั่งต้นทาง / ปลาย / ใต้ ±0.00 / เหนือยอดคัน (ต้นฉบับ X: 2.43–6.95 · −0.43)
SOIL = {25: ('EARTH', 0.2, 45.0), 10: ('ANSI37', 1.6, 0.0)}   # ดินใต้รูปตัด (ต้นฉบับ X: EARTH 45° สี 252 ระยะเส้น ~0.05 ม. = นิยามนิ้ว 0.25 × 0.2)
LAYER_TEXT = {'lean': 'คอนกรีตหยาบ', 'sand': 'ทรายหยาบอัดแน่น', 'sand_box': 'ทรายหยาบบดอัดแน่น'}   # ถ้อยคำตามต้นฉบับ ท12 A.5.01


def _area(r, land): return unary_union([Polygon(f['polygon']) for f in [r] + land])


def _depth_filter(dmax):
    """รูปตัดทางลาด: ไม่เห็นของที่ลึกเลยขอบทางลาด (ตัวอาคาร/พื้นทางเข้า — ต้นฉบับ A.5.01 เขียนเฉพาะทางลาด)"""
    from elev import solids
    orig = solids.build
    def build(V, m):
        return [f for f in orig(V, m) if f.cut or f.d <= dmax + 1e-6]
    return orig, build


def _soil(cp, win, cuts):
    """ดินใต้ ±0.00 ในกรอบ หักหน้าตัด (ต้นฉบับ: EARTH 45° สี 252 · ชั้น L-SURFACE DRAIN)"""
    u0, z0, u1, z1 = win
    g = sbox(u0, z0, u1, 0.0).difference(unary_union([f.poly for f in cuts]).buffer(1e-4) if cuts else Polygon())
    from ezdxf.tools import pattern as _pat
    name, sc, ang = SOIL.get(cp.scale, SOIL[25]); n = 0
    for pg in polys(g):
        if pg.area < 1e-4: continue
        h = cp.msp.add_hatch(color=252, dxfattribs={'layer': 'A-SECT-HATC'})
        h.set_pattern_fill(name, color=252, scale=sc, angle=ang, definition=_pat.IMPERIAL_PATTERN[name])
        h.paths.add_polyline_path(list(pg.exterior.coords), is_closed=True)
        for rr in pg.interiors: h.paths.add_polyline_path(list(rr.coords), is_closed=True)
        n += 1
    return n


def _layers(cp):
    """หน้าตัดชั้นใต้กล่อง/ในกล่อง → {cls: [bounds]} (sect/cut cls lean / sand / sand_box)"""
    out = {}
    for f in cp.faces:
        if f.cut and f.cls in LAYER_TEXT: out.setdefault(f.cls, []).append(f.poly)
    return {k_: unary_union(v) for k_, v in out.items()}


def _leader(cp, tip, pts, text, right):
    """ป้ายชี้ชั้นวัสดุ (ต้นฉบับ A.5.01 ชั้น SPEC_D สี 1): หัวลูกศรทึบ 2.0 มม. ที่ tip → เส้นหักตาม pts → ข้อความสี 2 สูง 1.6 มม. ต่อท้าย"""
    k, msp = cp.k, cp.msp; A = {'layer': 'A-ANNO-SPEC', 'color': LEAD_C}
    P = [tip] + list(pts)
    for a, b in zip(P, P[1:]): msp.add_line(a, b, dxfattribs=A)
    d = (Vec2(P[1]) - Vec2(P[0])).normalize(); nrm = d.orthogonal(); p0 = Vec2(tip); bb = p0 + d * (2.0 * k)
    h = msp.add_hatch(color=LEAD_C, dxfattribs={'layer': 'A-ANNO-SPEC'}); h.paths.add_polyline_path([tuple(p0), tuple(bb + nrm * 0.32 * k), tuple(bb - nrm * 0.32 * k)], is_closed=True)
    end = P[-1]
    e = cp.T(text, (end[0] + (0.8 if right else -0.8) * k, end[1]), h=1.6 * k, layer='A-ANNO-SPEC', align='MIDDLE_LEFT' if right else 'MIDDLE_RIGHT')
    e.dxf.color = NOTE_C


def _room_tags(cp, det, sec):
    """ป้ายห้องรูปตัด (sect/rooms) · ตำแหน่ง/ชื่อต่อโครงการ = sections[].room_tags [[u มุมล่างซ้าย, ชื่อ, รหัส, ระดับ]]"""
    from sect import rooms
    key = f"{det['sheet']}{sec['id']}"
    dr = cp.m.setdefault('drawing', {}); srt = dr.setdefault('sect_room_tags', {})
    had = key in srt
    if sec.get('room_tags') is not None: srt[key] = {'at': sec['room_tags']}
    try: return rooms.draw(cp, key)
    finally:
        if not had: srt.pop(key, None)


def draw_section(doc, m, det, sec, r, land, c):
    """รูปตัดทางลาด: ระนาบตัด sect/ (ไม่เห็นของเลยขอบทางลาด) ที่มาตราส่วนของรูป (Y 1:10) → ดิน ป้ายห้อง ป้ายชี้ชั้นวัสดุ ข้อความทราย
    แล้วย้าย+ขยาย (25/มาตราส่วน) ไปตำแหน่งบนแผ่น · มิติเขียนหลังย้าย (DIMENSION ใช้ dimlfac) → คืน info"""
    from ezdxf.math import Matrix44
    from sect.view import clipping
    from sect import struct as s_struct, cut as s_cut, doors as s_doors, tags as s_tags
    from elev import solids as e_solids, outline as e_outline, patterns as e_patt, openmark as e_open, fixtures as e_fx
    sc = sec.get('scale', 25); f_ = 25 / sc
    A = _area(r, land); look = Vec2(sec['look']).normalize()
    dmax = max(x * look.x + y * look.y for x, y in A.exterior.coords)
    info = {}
    with clipping(sec):
        orig, build = _depth_filter(dmax)
        e_solids.EXTRA[:] = [s_struct.build]; e_solids.POST[:] = [s_struct.post]; e_solids.build = build
        cp = Ctx(doc, m, sc, extent=(0, 0, 1, 1))
        try: e_outline.compute(cp, sec['look'])
        finally: e_solids.EXTRA[:] = []; e_solids.POST[:] = []; e_solids.build = orig
        e_outline.roof_u(cp); s_cut.split_ground(cp)
        V = cp.V
        us = [V.u(x, y) for x, y in A.exterior.coords]; ua, ub = min(us), max(us)
        lo_first = V.u(*Polygon(r['polygon']).centroid.coords[0]) < V.u(*unary_union([Polygon(f['polygon']) for f in land]).centroid.coords[0]) if land else True
        pl, ph = (SECT_PAD['lo'], SECT_PAD['hi']) if lo_first else (SECT_PAD['hi'], SECT_PAD['lo'])
        top = max([w['top'] for w, _ in curbs_of(m, A)] + [f.get('z', 0) for f in [r] + land])     # ยอดคัน (ไม่เอาหลังคา/อาคาร)
        win = tuple(sec.get('win') or (ua - pl, -SECT_PAD['below'], ub + ph, top + SECT_PAD['above']))
        cp.win = win
        h0 = {e.dxf.handle for e in cp.msp}
        e_outline.draw(cp); e_patt.draw(cp)                       # ไม่มีสุขภัณฑ์/ประตู (ไม่ผ่านความลึกจำกัด)
        s_cut.draw(cp)
        for e in [e for e in cp.msp if e.dxf.handle not in h0 and e.dxf.layer == 'A-SECT-BGND']: cp.msp.delete_entity(e)
        cuts = [f for f in cp.faces if f.cut]
        info['soil'] = _soil(cp, win, cuts)
        new = {e.dxf.handle for e in cp.msp} - h0
        info['clip'] = clipwin.clip(cp.msp, new, sbox(*win))
        info['pens'] = D.sect_pens(cp, h0)
        # ---- คำอธิบาย (พิกัดรูปตัด · ขนาดตามมาตราส่วนของรูป) ----
        k = cp.k; LY = _layers(cp); dims = []
        if 'sand_box' in LY:
            sb_ = max(polys(LY['sand_box']), key=lambda q: q.area); pt = sb_.representative_point() if sec['axis'] == 'x' else None
            bx = sb_.bounds
            tx_ = ((bx[0] + bx[2]) / 2 + (0.35 * (bx[2] - bx[0]) if sec['axis'] == 'y' else 0), (bx[1] + bx[3]) / 2 if sec['axis'] == 'x' else bx[1] + 0.35 * (bx[3] - bx[1]))
            if sec['axis'] == 'y':                                   # ทรายในกล่องตามแนวลาด: ข้อความในช่วงสูงสุดของลิ่มทราย (ต้นฉบับ X: ใต้ชานพัก)
                tx_ = (bx[2] - 0.55 * (bx[2] - bx[0]) * 0.45, bx[1] + 0.45 * (bx[3] - bx[1]))
            cp.T(LAYER_TEXT['sand_box'], tx_, h=2.0 * k, layer='A-ANNO-SPEC').dxf.color = 1
        right = sec['axis'] == 'y'                                   # X: ป้ายชี้ชั้นใต้กล่องทางขวา (ปลายชานพัก) · Y: ทางซ้าย (ผิวนอกคัน)
        def _under_box(g):                                           # ชั้นใต้กล่องทางลาด (ไม่เอาชั้นใต้พื้นทางเดินข้างเคียง)
            ps = [q for q in polys(g.intersection(sbox(ua, -BIG_, ub, BIG_))) if q.area > 1e-6]
            return max(ps, key=lambda q: q.intersection(sbox(ua, -BIG_, ub, BIG_)).area) if ps else None
        under = [(cl, _under_box(LY[cl])) for cl in ('lean', 'sand') if cl in LY]
        under = [(cl, g) for cl, g in under if g is not None]
        for i, (cl, g) in enumerate(under):
            b = g.bounds; zc = (b[1] + b[3]) / 2
            if right:
                zb0 = under[0][1].bounds[1]                          # ต้นฉบับ: เส้นลงถึง ล่างคอนกรีตหยาบ −0.147 / −0.315 แล้วไปขวาถึงปลาย + 0.13
                ue = b[2] - 0.067 - 0.10 * i; tip = (ue, zc); el = (ue, zb0 - 0.147 - 0.168 * i); end = (ub + 0.132, el[1])
                _leader(cp, tip, [el, end], LAYER_TEXT[cl], True)
            else:
                tip = (b[0] + 0.025, zc); end = (b[0] - 0.156, zc)
                _leader(cp, tip, [end], LAYER_TEXT[cl], False)
        cp.h0 = h0                                                   # ป้ายห้องหลบเฉพาะของในรูปตัดนี้ (ไม่นับสัญลักษณ์แนวตัดของแปลนที่พิกัดซ้อน)
        info['room_tags'] = _room_tags(cp, det, sec)
        if sec['axis'] == 'y': info['slope'] = _slope_mark(cp, r)
        info['wall_tags'] = _sect_wall_tags(cp, det, sec, A, ua, ub)
        if sec['axis'] == 'x': info['levels'] = _levels_y(cp, r, land, ua, win)
        new = {e.dxf.handle for e in cp.msp} - h0
    # ---- ย้าย + ขยาย ----
    k25 = c.k; ox, oy = c.lay['ox'], c.lay['oy']
    uref = ua if sec['axis'] == 'y' else ua                         # X: ต้นทางลาด · Y: ผิวนอกคัน (u ต่ำสุดของพื้นที่ทางลาด)
    tx, ty = ox + SECT_AT_MM[sec['id']][0] * k25, oy + SECT_AT_MM[sec['id']][1] * k25
    M = Matrix44.chain(Matrix44.translate(-uref, 0, 0), Matrix44.scale(f_, f_, f_), Matrix44.translate(tx, ty, 0))
    bad = 0
    for e in cp.msp:
        if e.dxf.handle not in new: continue
        try:
            e.transform(M)
            if f_ != 1 and e.dxf.hasattr('ltscale'): e.dxf.ltscale = e.dxf.ltscale * f_
        except Exception: bad += 1
    S = lambda u, z: (tx + (u - uref) * f_, ty + z * f_)
    info['translate_fail'] = bad; info['win'] = [round(v, 3) for v in win]; info['dmax'] = round(dmax, 3)
    cp.S, cp.f, cp.uref, cp.ua, cp.ub = S, f_, uref, ua, ub
    return cp, info


def _slope_mark(cp, r):
    """SLOPE บนผิวทางลาดในรูปตัดตามยาว (ต้นฉบับ A.5.01 X: เส้นขนานผิว 0.019 เหนือผิว ช่วง 43–66% ของความยาว · ครึ่งลูกศรที่ปลายต่ำ · คำ SLOPE เหนือเส้น)"""
    V = cp.V; pg = Polygon(r['polygon']); x0, y0, x1, y1 = pg.bounds
    lo = _ramp_low(cp.m, r); hi = r.get('z', 0)
    ua_, ub_ = sorted((V.u(x0, y0), V.u(x1, y0))) if (x1 - x0) >= (y1 - y0) else sorted((V.u(x0, y0), V.u(x0, y1)))
    L = ub_ - ua_; zt = lambda u: lo + (hi - lo) * (u - ua_) / L
    a, b = ua_ + 0.428 * L, ua_ + 0.661 * L; off = 0.019; k = cp.k
    ang = math.atan2(hi - lo, L); A = {'layer': 'A-ANNO-SPEC', 'color': 1}
    pa, pb = Vec2(a, zt(a) + off), Vec2(b, zt(b) + off)
    cp.msp.add_line(tuple(pa), tuple(pb), dxfattribs=A)
    d = (pb - pa).normalize(); n_ = d.orthogonal()
    cp.msp.add_line(tuple(pa), tuple(pa + d * (1.6 * k) + n_ * (0.5 * k)), dxfattribs=A)
    mid = (pa + pb) / 2 + n_ * (0.8 * k)
    e = cp.T('SLOPE', tuple(mid), h=1.9 * k, layer='A-ANNO-SPEC', align='BOTTOM_CENTER', rot=math.degrees(ang)); e.dxf.color = 2
    return 1


def _levels_y(cp, r, land, ua, win):
    """รูปตัดขวาง (ต้นฉบับ Y): เส้นดิน ±0.00 ซ้ายกล่อง + ระดับชานพัก / ระดับพื้น ทางซ้าย (เส้นจบห่างผิวนอก 0.203 ม.)"""
    from detail.counter import level_mark
    cp.msp.add_lwpolyline([(win[0], 0.0), (ua, 0.0)], dxfattribs={'layer': 'A-ELEV-GRND'})
    zl = max(f.get('z', 0) for f in land) if land else r.get('z', 0)
    lv = lambda z: f"{'+' if z > 0 else ('±' if abs(z) < 1e-9 else '')}{z:.2f}"
    # ▽ ถอยจากปลายเส้น 4.8 มม. (เดิม 1.8) ให้พ้นตัวเลขมิติแนวตั้ง 0.10/0.25 ที่วางชิดปลายเส้น (Earth 20 ธ.ค. 2569 ข้อ 3)
    level_mark(cp, ua - 0.203, zl, f'ระดับชานพัก {lv(zl)}', False, ap_off=4.8)
    level_mark(cp, ua - 0.203, 0.0, f'ระดับพื้น {lv(0.0)}', False, ap_off=4.8)
    return 2


def _sect_wall_tags(cp, det, sec, A, ua, ub):
    """ป้ายผนัง (คัน/กล่อง ผิวทรายล้าง): Y = ผิวนอกกล่องที่ถูกตัด กลางช่วง ±0.00→ผิวชานพัก (ต้นฉบับ: ป้าย 6 ที่ผิวนอกคัน z 0.13)"""
    if sec['axis'] != 'x': return 0
    from plan.tags import wall_tag_block
    tg = next((str(f2['tag']) for a in cp.m.get('finishes', []) if a.get('kind') == 'struct' for f2 in a.get('faces', []) if f2.get('tag') and a.get('room') in ('ทางลาด', 'ชานพักทางลาด')), None)
    if tg is None:
        tg = next((str(f['tag']) for f in cp.m.get('finishes', []) if f.get('kind') == 'wall' and f.get('room') == 'ทางลาด' and f.get('tag')), None)
    if tg is None: return 0
    wall_tag_block(cp.msp, (ua, 0.13), (-1, 0), tg, cp.k)
    return 1


def sect_dims(c, cp, sec, r, land):
    """มิติรูปตัด (ต้นฉบับ ท12 A.5.01) — เขียนบนแผ่น (พิกัดแผ่น) ด้วยรูปแบบมิติ 1:25 + dimlfac = 1/ขยาย
    X: ล่าง ต้นทางลาด→ชานพัก→ผิวในคัน→ปลาย / รวม · ซ้าย ±0.00→ทางเดิน→ชานพัก · ขวา ±0.00→ชานพัก→ยอดคัน
    Y: บน ผิวนอก→ผิวในคัน→ผิวนอกกล่องด้านอาคาร / รวม · ซ้าย ±0.00→ชานพัก→ยอดคัน"""
    S, f_ = cp.S, cp.f; k = c.k; n = 0
    def dim(p1, p2, base, vert, ext=None):
        nonlocal n
        a, b = S(*p1), S(*p2)
        if ext is not None:                                         # เส้นต่อสั้น: จุดวัดเลื่อนมาที่ ext (พิกัดแผ่น) ตามแนวเดิม ไม่ลากผ่านป้ายห้อง (ต้นฉบับ A.5.01 X)
            a, b = ((ext, a[1]), (ext, b[1])) if vert else ((a[0], ext), (b[0], ext))
        ov = {'dimsah': 1, 'dimlfac': 1 / f_}
        if vert: d_ = c.msp.add_linear_dim(base=(base, a[1]), p1=a, p2=b, angle=90, dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
        else: d_ = c.msp.add_linear_dim(base=(a[0], base), p1=a, p2=b, dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
        d_.render(); n += 1
    A = _area(r, land); g = A.bounds
    zl = max(f.get('z', 0) for f in land) if land else r.get('z', 0)
    curbs = curbs_of(c.m, A); ctop = max((w['top'] for w, _ in curbs), default=zl)
    if sec['axis'] == 'y':
        rb = Polygon(r['polygon']).bounds; z0r = min(f.get('z', 0) for f in [r]) - (zl - 0.05) * 0 if False else _ramp_low(c.m, r)
        xs = sorted({g[0], rb[2], g[2]} | {round(b.bounds[0], 4) for w, b in curbs if b.bounds[3] - b.bounds[1] > b.bounds[2] - b.bounds[0]})
        zrow1 = S(0, 0)[1] - 27.2 * k; zrow2 = zrow1 - 5.5 * k
        for a_, b_ in zip(xs, xs[1:]): dim((a_, z0r if a_ <= rb[0] + 1e-6 else zl), (b_, zl), zrow1, False)
        dim((xs[0], z0r), (xs[-1], zl), zrow2, False)
        ul = S(xs[0], 0)[0]
        ex = ul - 30.3 * k + 4.0 * k                                # ปลายเส้นต่อ 4 มม. ขวาแถวใน (ต้นฉบับ: เส้นต่อสั้น ป้ายทางเดินไม่ถูกเส้นพาด — Earth 20 ธ.ค. 2569 ข้อ 3)
        dim((xs[0], 0.0), (xs[0], z0r), ul - 30.3 * k, True, ext=ex); dim((xs[0], z0r), (xs[0], zl), ul - 38.2 * k, True, ext=ex)
        ur = S(xs[-1], 0)[0]
        dim((xs[-1], 0.0), (xs[-1], zl), ur + 17.1 * k, True); dim((xs[-1], zl), (xs[-1], ctop), ur + 17.1 * k, True)
    else:
        lo, hi = cp.ua, cp.ub                                       # ผิวนอกคัน → ขอบด้านอาคาร
        cin = [b.bounds for w, b in curbs if b.bounds[2] - b.bounds[0] > b.bounds[3] - b.bounds[1]]
        ins_ = max((bb[3] for bb in cin), default=lo)               # ผิวในคันนอก (y)
        pts = sorted({lo, ins_ if look_u(cp, ins_) is None else lo + (ins_ - g[1]), hi})
        ztop = S(0, ctop)[1] + 17.5 * k
        for a_, b_ in zip(pts, pts[1:]): dim((a_, ctop), (b_, zl), ztop, False)
        dim((pts[0], ctop), (pts[-1], zl), ztop + 6.9 * k, False)
        ul = S(lo, 0)[0]
        dim((lo, 0.0), (lo, zl), ul - 16.0 * k, True); dim((lo, zl), (lo, ctop), ul - 16.0 * k, True)
    return n


def look_u(cp, y): return None


def _ramp_low(m, r):
    """ระดับผิวต้นทางลาด (ผิวทางเดินที่ติดต้นทางลาด · ต้นฉบับ +0.05)"""
    pg = Polygon(r['polygon'])
    lows = [f.get('z', 0) for f in m.get('finishes', []) if f.get('kind') == 'floor' and f.get('polygon') and f is not r and 'ชานพัก' not in (f.get('room') or '')
            and Polygon(f['polygon']).buffer(0.02).intersects(pg) and f.get('z', 0) < r.get('z', 0)]
    return max(lows) if lows else 0.0


def _title_scale(c, at_mm, sc):
    """ชื่อรูปที่มาตราส่วนต่างจากแผ่น: แก้ข้อความ '1 : 25' ล่าสุดของชื่อรูปนี้"""
    ux = c.lay['ox'] + at_mm[0] * c.k
    for e in reversed(list(c.msp.query('TEXT[layer=="A-ANNO-TITL"]'))):
        if e.dxf.text == f'1 : {c.scale}' and abs(e.dxf.insert.x - (ux + 24.64 * c.k)) < 1e-3:
            e.dxf.text = f'1 : {sc}'; return


# ---------------- แผ่น ----------------
def draw(doc, m, scale=25, sheet_no='A.5.01'):
    sym_lib(doc)
    det = D.detail_of(m, sheet_no)
    if det is None: raise SystemExit(f'ไม่มี drawing.details แผ่น {sheet_no}')
    c, r, land = draw_plan_part(doc, m, det, scale)
    for sec in det.get('sections') or []:
        cp, inf = draw_section(doc, m, det, dict(sec, sheet=sheet_no), r, land, c)
        inf['dims'] = sect_dims(c, cp, sec, r, land)
        D.draw_title(c, TITLE_AT_MM[sec['id']], 'รูปตัด', sec['id'], sheet_no)
        if sec.get('scale', 25) != c.scale: _title_scale(c, TITLE_AT_MM[sec['id']], sec['scale'])
        c.info[f'sect_{sec["id"]}'] = inf
    return dict(scale=c.scale, frame=c.info.pop('frame'), **c.info)

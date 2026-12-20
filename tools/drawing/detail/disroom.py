"""ก้อน 6b: A.6.02 แบบขยายห้องน้ำคนพิการ 1:25 (ต้นฉบับ ท12 PDF หน้า 18) — สกิล dw-detail

แผ่นเดียว มาตราส่วนเดียว: แปลน (ซ้ายบน) + ตารางรายการ (ใต้แปลน) + รูปตัด X (กลาง) + รูปตัด Y (ขวา)
drawing.details[] = {sheet, floor, title, sections: [{id, axis, at, look}], margin}
- แปลน: วาดด้วยโมดูล plan/ แบบ A.2.01 แล้วตัดด้วยกรอบสี่เหลี่ยมห่างผิวนอกผนังห้อง margin (ต้นฉบับ 0.20 · กรอบเส้น DIM สี 1)
  ผนัง/เสาข้างเคียงขาดตามกรอบ · บล็อก/ข้อความ เก็บเฉพาะที่จุดวางอยู่ในกรอบ (common/clipwin)
- แนวตัด: เก็บในโมเดล (ต้นฉบับ ท12: X แนวนอน y 1.716 มองขึ้น · Y แนวตั้ง x 6.133 มองซ้าย) — ไม่มีค่า = อัตโนมัติ
  (X กลางห้องมองผนังที่มีสุขภัณฑ์มากสุด · Y ตั้งฉาก)
"""
import math
from ezdxf.math import Vec2
from shapely.geometry import Point, Polygon, LineString, box as sbox
from shapely.ops import unary_union
from common.core import *
from common import clipwin
from plan import walls, doors, fixtures, floors

ROLES = ('detail_plan', 'detail_sect', 'detail_table')
MARGIN = 0.20
PLAN_AT_MM = (35.28, 131.96)        # มุมล่างซ้ายกรอบตัดแปลน จากจุดตั้งกรอบแผ่น (มม. กระดาษ · ต้นฉบับ ท12 A.6.02)


def detail_of(m, sheet_no):
    return next((d for d in ((m.get('drawing') or {}).get('details') or []) if d.get('sheet') == sheet_no), None)


def room_box(m, det):
    """ผิวนอกผนังรอบห้อง: แต่ละด้านของผืนพื้นห้อง หาผนังที่ทับขอบด้านนั้น (ช่วงกลาง ไม่นับมุม) → ผิวนอกสุด"""
    P = Plan(m)
    fl = next((f for f in P.floors() if f['id'] == det['floor']), None)
    if fl is None: raise SystemExit(f'ไม่มีพื้น {det["floor"]} สำหรับแบบขยาย {det["sheet"]}')
    g = Polygon(fl['polygon']); x0, y0, x1, y1 = g.bounds
    tall = [w for w in m.get('walls', []) if len(w.get('path') or []) > 1 and w.get('t') and w['bottom'] < P.cut < w.get('top', 0)]
    mx, my = (x1 - x0) * 0.3, (y1 - y0) * 0.3
    def pieces(horiz):
        out = []
        for w in tall:
            for p, q in zip(w['path'], w['path'][1:]):
                if (abs(p[1] - q[1]) < 1e-3) == horiz and math.dist(p, q) > 1e-3:
                    out.append(LineString([p, q]).buffer(w['t'] / 2, cap_style=2, join_style=2))
        return unary_union(out)
    H, V = pieces(True), pieces(False)
    def face(wl, strip, i, dflt):
        h = wl.intersection(strip)
        return h.bounds[i] if not h.is_empty else dflt
    L = sbox(x0 - 0.4, y0 + my, x0 + 0.3, y1 - my); B = sbox(x0 + mx, y0 - 0.4, x1 - mx, y0 + 0.3)
    R = sbox(x1 - 0.3, y0 + my, x1 + 0.4, y1 - my); T = sbox(x0 + mx, y1 - 0.3, x1 - mx, y1 + 0.4)
    ob = (face(V, L, 0, x0), face(H, B, 1, y0), face(V, R, 2, x1), face(H, T, 3, y1))           # ผิวนอก (ผนังขนานด้านนั้นเท่านั้น)
    ib = (face(V, L, 2, x0), face(H, B, 3, y0), face(V, R, 0, x1), face(H, T, 1, y1))           # ผิวใน
    return g, tuple(round(v, 3) for v in ob), tuple(round(v, 3) for v in ib)


def auto_sections(m, det, inner):
    """X: แนวนอนกลางห้อง มองผนังที่มีสุขภัณฑ์มากสุด (ขึ้น/ลง) · Y: แนวตั้งกลางห้อง มองซ้าย"""
    x0, y0, x1, y1 = inner
    pl = (m.get('mep') or {}).get('plumbing') or {}
    fx = [f for f in pl.get('fixtures', []) if x0 <= f['xyz'][0] <= x1 and y0 <= f['xyz'][1] <= y1]
    up = sum(1 for f in fx if f['xyz'][1] > (y0 + y1) / 2)
    return [dict(id='X', axis='y', at=round((y0 + y1) / 2, 3), look=[0, 1 if up >= len(fx) - up else -1]),
            dict(id='Y', axis='x', at=round((x0 + x1) / 2, 3), look=[-1, 0])]


def inner_faces(c, g):
    """ผิวในห้อง = ผืนพื้น − ผนัง (ชิ้นใหญ่สุด) → bounds"""
    rest = g.difference(c.wall)
    q = max(polys(rest), key=lambda p: p.area) if not rest.is_empty else g
    return tuple(round(v, 3) for v in q.bounds)


# ---------------- แปลน ----------------
def draw_plan(c, det, win):
    """รูปทรงแปลน (ภาพเต็มอาคาร) แล้วตัดด้วยกรอบ win"""
    h0 = {e.dxf.handle for e in c.msp}
    walls.geometry(c); walls.draw(c)
    floors.draw_edges(c)
    walls.draw_columns(c)
    doors.draw(c)
    fixtures.draw(c)
    floors.draw_patterns(c); floors.draw_trench(c); floors.draw_grate(c)
    new = {e.dxf.handle for e in c.msp} - h0
    c.info['plan_clip'] = clipwin.clip(c.msp, new, sbox(*win))
    x0, y0, x1, y1 = win                                  # กรอบตัด: เส้น DIM สี 1 (ต้นฉบับ)
    c.msp.add_lwpolyline([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], close=True, dxfattribs={'layer': 'A-ANNO-DIMS', 'color': 1})


def draw_grid(c, win):
    """กริดที่ผ่านกรอบ: เส้น CENTER2 ยื่นนอกกรอบ + หัวกริด บน/ซ้าย (ต้นฉบับ A.6.02: 2 3 บน · B ซ้าย)"""
    from common.grid import tag
    k, msp = c.k, c.msp; x0, y0, x1, y1 = win
    blk = 'UD-GRID-TAG' in c.doc.blocks
    gx = [g for g in c.P.gx if x0 < g['coord'] < x1]; gy = [g for g in c.P.gy if y0 < g['coord'] < y1]
    top = c.dim_top + 3.0 * k; left = c.dim_left - 3.0 * k
    for g in gx:
        msp.add_line((g['coord'], y0 - 10 * k), (g['coord'], top), dxfattribs={'layer': 'A-GRID'})
        tag(c, g['name'], (g['coord'], top), 0, blk)
    for g in gy:
        msp.add_line((left, g['coord']), (x1 + 10 * k, g['coord']), dxfattribs={'layer': 'A-GRID'})
        tag(c, g['name'], (left, g['coord']), 90, blk)
    return gx, gy


def draw(doc, m, scale=25, sheet_no='A.6.02', title=None):
    from common import frame
    sym_lib(doc)
    det = detail_of(m, sheet_no)
    if det is None: raise SystemExit(f'ไม่มี drawing.details แผ่น {sheet_no}')
    g, ob, inner = room_box(m, det)
    mg = det.get('margin', MARGIN)
    win = (ob[0] - mg, ob[1] - mg, ob[2] + mg, ob[3] + mg)
    c = Ctx(doc, m, scale, extent=win)
    c.room = g; c.ob = ob
    draw_plan(c, det, win)
    far = plan_dims(c, inner, win, det)
    c.dim_top = win[3] + (far.get('top', 10) + 4.0) * c.k; c.dim_left = win[0] - (far.get('left', 10) + 4.0) * c.k
    draw_grid(c, win)
    annotate(c, det, win, inner)
    s = c.scale / 100
    c.lay = dict(s=s, ox=win[0] - PLAN_AT_MM[0] * c.k, oy=win[1] - PLAN_AT_MM[1] * c.k)
    frame.frame_block(c, sheet_no, frame.ORIG_MM_FIX)
    fxy = (c.lay['ox'], c.lay['oy'])
    draw_title(c, TITLE_AT_MM['plan'], det.get('title') or 'แบบขยาย', None, sheet_no)
    from detail import fixplan
    its = room_items(m, inner)
    fixplan.table(c, its, fxy[0] + TABLE_MM[0] * c.k, fxy[1] + TABLE_MM[1] * c.k, head=False, blank=1)
    for sec in det.get('sections') or auto_sections(m, det, inner):
        cs = draw_section(doc, m, det, sec, ob, inner, fxy, (c.plan_pts, c.plan_fx))
        draw_title(c, TITLE_AT_MM[sec['id']], 'รูปตัด', sec['id'], sheet_no)
        c.info[f'sect_{sec["id"]}'] = dict(win=[round(v, 3) for v in cs.win], **{k_: v for k_, v in cs.info.items() if k_ in ('clip', 'translate_fail', 'sect_anno', 'labels', 'sect_tags')})
    return dict(scale=c.scale, frame=c.info.pop('frame'), **c.info)


def annotate(c, det, win, inner):
    """คำอธิบายแปลน: รหัสสุขภัณฑ์ (A.6.03) · ป้ายห้อง · ป้ายผนัง · เลขประตู · SLOPE · แนวตัด X/Y — วาดทั้งอาคารแล้วตัดด้วยกรอบ"""
    from detail import fixplan
    from plan import tags
    from common.sections import draw_section2, text_boxes
    k = c.k; W = sbox(*win)
    c.bx_in = W
    h0 = {e.dxf.handle for e in c.msp}
    c.obst = unary_union([c.wall, c.lowu if not c.lowu.is_empty else c.wall] + ([c.colu] if c.colu is not None else []) + c.swings + c.door_tags + ([c.fx_geo] if c.fx_geo is not None else []))
    c.lab_h_mm, c.lab_detail = 2.8, True             # ต้นฉบับ A.6.02 รหัส 0.07 ม. (2.8 มม.)
    fixplan.labels(c)
    c.slope_rooms = {det['floor']}; fixplan.slopes(c)
    h1 = {e.dxf.handle for e in c.msp}
    tags.room_tags(c)
    c.rt_handles = {e.dxf.handle for e in c.msp} - h1
    tags.wall_tag_step(c)
    new = {e.dxf.handle for e in c.msp} - h0
    IN = sbox(*inner).buffer(0.02, join_style=2)
    doorish = {e.dxf.handle for e in c.msp if e.dxf.handle in new and e.dxf.layer == 'A-ANNO-DOOR'}
    c.info['anno_clip'] = clipwin.clip(c.msp, new - doorish, IN)          # คำอธิบายเฉพาะในห้อง (ต้นฉบับ: ไม่มีป้ายของห้องข้างเคียง)
    clipwin.clip(c.msp, doorish, W)                                       # เลขประตูของห้อง (นอกผนัง ในกรอบ)
    center_wall_tag(c, inner)
    av = text_boxes(c.msp, k)
    sb = 10 * k; x0, y0, x1, y1 = inner
    for sec in det.get('sections') or auto_sections(c.m, det, inner):
        sec = dict(sec, sheet=det['sheet'])
        if sec['axis'] == 'y':
            head = (c.dim_left - 0.682 * sb, sec['at']); tail = (win[2] + 7.8 * k, sec['at'])
            wb = (x0, y0, x1, y1)
        else:
            head = (sec['at'], c.dim_top + 0.682 * sb); tail = (sec['at'], win[1] - 5.8 * k)
            wb = (x0, y0, x1, y1)
        draw_section2(c.msp, c.T, k, sec, head, tail, wb=wb, avoid=av, min_span=0.5)
    c.info['detail_secs'] = det.get('sections') or auto_sections(c.m, det, inner)


CENTER_TAG = 2.0                     # ป้ายผนังกลางห้อง ×2 ของป้ายแปลน (ต้นฉบับ A.6.02: △2 ใหญ่กลางวงหมุน)


def center_wall_tag(c, inner):
    """ผิวผนังในห้องวัสดุเดียวกันหมด → ลบป้ายรายผิว วางป้ายเดียวกลางห้อง (ต้นฉบับ ท12 A.6.02) · ต่างกัน = คงป้ายรายผิว"""
    IN = sbox(*inner).buffer(0.02, join_style=2)
    tags = [e for e in c.msp.query('INSERT[name=="UD-WALL-TAG"]') if IN.contains(Point(e.dxf.insert.x, e.dxf.insert.y))]
    nums = {a.dxf.text for e in tags for a in e.attribs if a.dxf.tag == 'N'}
    if len(nums) != 1: return
    for e in tags: c.msp.delete_entity(e)
    tc = (c.info.get('turning_circles') or [{}])[0].get('center')
    x0, y0, x1, y1 = inner
    cx, cy = (tc[0], tc[1] + 0.20) if tc else ((x0 + x1) / 2, (y0 + y1) / 2)
    sb = 10 * c.k * CENTER_TAG
    ins = c.msp.add_blockref('UD-WALL-TAG', (cx, cy + 0.6 * sb), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': sb, 'yscale': sb})
    add_attr(c.msp, ins, 'N', nums.pop(), (cx, cy + 0.6 * sb - 0.204 * sb), 0.18 * sb)
    c.info['center_tag'] = (round(cx, 3), round(cy, 3))
    # ป้ายห้องใต้ป้ายผนังกลาง (ต้นฉบับ: ชื่อห้อง/รหัสพื้น ต่ำกว่าศูนย์วงหมุน ~0.35–0.45)
    from ezdxf import bbox as _bb
    rt = [e for e in c.msp if e.dxf.handle in getattr(c, 'rt_handles', ())]
    b = _bb.extents(rt) if rt else None
    if b is not None and b.has_data:
        tx = cx - (b.extmin.x + b.extmax.x) / 2; ty = (cy - 0.20 - 0.30) - b.extmax.y
        for e in rt:
            try: e.translate(tx, ty, 0)
            except Exception: pass


# ---------------- มิติแปลน (ต้นฉบับ ท12 A.6.02 · มม. จากขอบกรอบตัด) ----------------
ROW_MM = dict(sub=3.9, main=8.4, face=14.4, grid=20.1, side_main=4.0, side_grid=10.3, plain=3.5)
NEAR_FACE = 0.10                    # จุดราวจับห่างผิวผนัง < 0.10 ไม่ใส่ (ปลายราวชิดมุม · ต้นฉบับ RAL.4 ที่ 1.06 ไม่มีมิติ)


def wall_points(c, inner):
    """จุดมิติต่อด้านห้อง {side: (main, sub)} — main = สุขภัณฑ์ (WC CS UR) + ราวจับ (ปลายราวขนานผนัง / จุดยึดราวตั้งฉากผนัง)
    · sub = อ่างล้างหน้า (แถวย่อยในสุด ระหว่างจุด main ข้างเคียง · ต้นฉบับ 0.45/0.45)"""
    from detail.fixplan import items
    x0, y0, x1, y1 = inner
    side_of = lambda x, y: min((('left', abs(x - x0)), ('right', abs(x - x1)), ('bottom', abs(y - y0)), ('top', abs(y - y1))), key=lambda t: t[1])
    out = {s: ([], []) for s in ('top', 'bottom', 'left', 'right')}; c.fx_pts = {}
    inside = lambda x, y: x0 - 0.05 <= x <= x1 + 0.05 and y0 - 0.05 <= y <= y1 + 0.05
    for it in items(c.m):
        if it['kind'] in ('wc', 'spray', 'urinal', 'lavatory'):
            for f in it.get('fx', []):
                x, y = f['xyz'][:2]
                if not inside(x, y): continue
                s, d = side_of(x, y)
                if d > 0.35: continue
                v = x if s in ('top', 'bottom') else y
                out[s][1 if it['kind'] == 'lavatory' else 0].append(round(v, 3)); c.fx_pts.setdefault(s, set()).add(round(v, 3))
        elif it['kind'] == 'rail':
            fins = [a for a in c.m.get('finishes', []) if (a.get('spec') or '').rstrip().endswith(f"({it['code']})")]
            for pc in [p for a in fins for p in a.get('place', [])]:
                for seg in pc.get('segs', []):
                    pts = [(q[0], q[1]) for q in seg]
                    if not all(inside(*p) for p in pts): continue
                    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
                    if max(xs) - min(xs) < 1e-3 and max(ys) - min(ys) < 1e-3: continue
                    vert = max(xs) - min(xs) < 1e-3
                    par = (('left', abs(xs[0] - x0)), ('right', abs(xs[0] - x1))) if vert else (('bottom', abs(ys[0] - y0)), ('top', abs(ys[0] - y1)))
                    s, d = min(par, key=lambda t: t[1])
                    along_wall = d < 0.15                                    # ราวขนานผนัง (ห่างผิว ≤ 0.15) · ไม่งั้น = ราวตั้งฉาก ยึดผนังที่ปลายใกล้สุด
                    if not along_wall: s, d = side_of(*min(pts, key=lambda p: side_of(*p)[1]))
                    if along_wall: vs = [ys[0], ys[-1]] if vert else [xs[0], xs[-1]]
                    else: vs = [xs[0]] if vert else [ys[0]]           # ราวตั้งฉากผนัง: จุดยึด
                    lo, hi = (y0, y1) if s in ('left', 'right') else (x0, x1)
                    out[s][0].extend(round(v, 3) for v in vs if min(abs(v - lo), abs(v - hi)) >= NEAR_FACE)
    for s in out:
        main, sub = out[s]; out[s] = (sorted(set(main)), sorted(set(sub)))
    return out


def plan_dims(c, inner, win, det):
    from plan.dims import chain, pairs
    k = c.k; x0, y0, x1, y1 = inner; wx0, wy0, wx1, wy1 = win
    ov = det.get('dims') or {}
    pts = wall_points(c, inner); fxv = c.fx_pts
    c.plan_pts = pts
    for s, vs in (ov.get('add') or {}).items(): pts[s] = (sorted(set(pts[s][0] + vs)), pts[s][1])
    for s, vs in (ov.get('remove') or {}).items(): pts[s] = ([v for v in pts[s][0] if all(abs(v - r) > 1e-3 for r in vs)], pts[s][1])
    c.plan_pts = {k_: (list(a), list(b)) for k_, (a, b) in pts.items()}
    c.plan_fx = {k_: sorted(v) for k_, v in fxv.items()}
    edge = dict(top=wy1, bottom=wy0, left=wx0, right=wx1); face = dict(top=y1, bottom=y0, left=x0, right=x1)
    lohi = dict(top=(x0, x1), bottom=(x0, x1), left=(y0, y1), right=(y0, y1))
    out_ = dict(top=1, right=1, bottom=-1, left=-1)
    gx = [g['coord'] for g in c.P.gx if wx0 < g['coord'] < wx1]; gy = [g['coord'] for g in c.P.gy if wy0 < g['coord'] < wy1]
    n = 0; far = {}
    def row(s, segs, mm, dots=()):
        nonlocal n
        horiz = s in ('top', 'bottom'); o = out_[s]; base = edge[s] + o * mm * k
        n += chain(c, segs, base, horiz, -o, False, abs(base - face[s]), dots=True, dot_at=list(dots))
        far[s] = max(far.get(s, 0), mm)
    for s in ('top', 'bottom', 'left', 'right'):
        main, sub = pts[s]; lo, hi = lohi[s]; horiz = s in ('top', 'bottom')
        gs = gx if horiz else gy
        fx_on = any(True for it in sub) or any(v in fxv.get(s, ()) for v in main)
        if main and not fx_on and len(main) < 2: main = []          # ด้านที่มีแต่ราวจับ ต้องมี ≥ 2 จุด (ต้นฉบับ: ผนังล่างไม่มีมิติราว)
        ml = [lo] + main + [hi]
        if main:
            if sub:
                segs = []
                for v in sub:
                    a = max([p for p in ml if p < v], default=lo); b = min([p for p in ml if p > v], default=hi)
                    segs += [(a, v), (v, b)]
                row(s, segs, ROW_MM['sub'] if horiz else ROW_MM['side_main'] - 2, main + sub)
            row(s, pairs(ml), ROW_MM['main'] if (horiz and s == 'top') or sub else ROW_MM['side_main'], main)
        inside_g = [g for g in gs if lo + 1e-3 < g < hi - 1e-3]
        if inside_g and main: row(s, pairs(sorted([lo, hi] + inside_g)), ROW_MM['side_grid'] if main else ROW_MM['plain'], inside_g)
        elif main and gs: row(s, [(lo, hi)], ROW_MM['face']); row(s, pairs(sorted(gs)), ROW_MM['grid'], gs)
        elif main: row(s, [(lo, hi)], ROW_MM['face'])
        elif s != 'bottom' and not (ov.get('skip') or []).count(s): row(s, [(lo, hi)], ROW_MM['plain'])
    for a, b, s, mm in ov.get('extra') or []:          # มิติเพิ่มต่อโครงการ [a, b, ด้าน, มม.] (ต้นฉบับ: ล่าง 0.10 ผิวผนัง → ปลายราว)
        row(s, [(a, b)], mm)
    c.info['plan_dims'] = n
    return far


TITLE_AT_MM = {'plan': (60.46, 115.24), 'X': (194.59, 51.0), 'Y': (312.55, 51.0)}   # จุดเริ่มเส้นใต้ชื่อรูป (มม. จากจุดตั้งกรอบ · ต้นฉบับ ท12 A.6.02 บล็อกชื่อ *U536/*U229: ซ้าย −0.14 · ล่าง +4.64 · แปลนเดิม 64.4,125.4 ชิดกรอบ — Earth 20 ธ.ค. 2569)
TABLE_MM = (151.18, 107.08)          # มุมขวาบนตาราง (ต้นฉบับ: ใต้ชื่อแปลน ไม่มีหัว "รายการประกอบแบบ" · pen_compare 14 ธ.ค. 2569)


def draw_title(c, at_mm, text, num, sheet_no):
    """ชื่อรูป: เส้นใต้ สี 1 · ชื่อ 3.1 มม. สี 4 · มาตราส่วน 1.9 มม. สี 2 · รูปตัด = สัญลักษณ์วงกลม+สามเหลี่ยม (elev.frame._sect_sym)"""
    from elev.frame import _sect_sym
    k, msp = c.k, c.msp; ux = c.lay['ox'] + at_mm[0] * k; uy = c.lay['oy'] + at_mm[1] * k
    uw = max(36.46 * k, text_w(text, 3.1 * k) + 4 * k)
    msp.add_line((ux, uy), (ux + uw, uy), dxfattribs={'layer': 'A-ANNO-TITL', 'color': 1})
    c.T(text, (ux, uy + 2.5 * k), h=3.1 * k, layer='A-ANNO-TITL', align='LEFT').dxf.color = 4
    c.T('มาตราส่วน', (ux, uy - 4.0 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_LEFT').dxf.color = 2
    c.T(f'1 : {c.scale}', (ux + 24.64 * k, uy - 4.0 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_LEFT').dxf.color = 2
    if num: _sect_sym(c, ux + uw, uy, num, sheet_no)


def room_items(m, inner):
    """รายการในตาราง: สุขภัณฑ์/ก๊อก/ตะแกรงในห้อง + กระจก/ราวจับที่ติดในห้อง (ลำดับตาม fixplan.items)"""
    from detail.fixplan import items
    B = sbox(*inner).buffer(0.08)
    out = []
    for it in items(m):
        if it.get('fx'): ok = any(B.contains(Point(f['xyz'][0], f['xyz'][1])) for f in it['fx'])
        else:
            fins = [a for a in m.get('finishes', []) if (a.get('spec') or '').rstrip().endswith(f"({it['code']})")]
            pts = [(p['xyz'][0], p['xyz'][1]) for a in fins for p in a.get('place', []) if p.get('xyz')]
            pts += [(q[0], q[1]) for a in fins for p in a.get('place', []) for sg in p.get('segs', []) for q in sg]
            ok = any(B.contains(Point(*p)) for p in pts)
        if ok: out.append(it)
    return out


# ---------------- รูปตัด X / Y ----------------
# ตำแหน่งบนแผ่น (ต้นฉบับ ท12 A.6.02): จุด (u, z) = (0, 0) ของรูปตัด ห่างจุดตั้งกรอบ (มม. กระดาษ)
SECT_AT_MM = {'X': (4.36, 109.92), 'Y': (260.64, 109.92)}
STUB = 0.20                          # พื้นยื่นพ้นผิวนอกผนังห้อง (ต้นฉบับ ~0.20)


def _beam_soffit(m, ob):
    import re as _re
    N = {n['id']: n for n in m.get('nodes', [])}; S = {s['id']: s for s in m.get('sections', [])}
    box = sbox(*ob).buffer(0.15); z = None
    for b in m.get('members', []):
        i, j = N.get(b.get('i')), N.get(b.get('j'))
        if not i or not j or max(i['z'], j['z']) > 1.0 or abs(i['z'] - j['z']) > 1e-3: continue
        if not LineString([(i['x'], i['y']), (j['x'], j['y'])]).intersects(box): continue
        sid = b.get('section') or ''; r = _re.search(r'(\d+)x(\d+)', sid)
        d = (S.get(sid) or {}).get('h') or (int(r.group(2)) / 100 if r else 0.4)
        zz = i['z'] - d; z = zz if z is None else min(z, zz)
    return z if z is not None else -0.25


def _wall_top(m, ob):
    box = sbox(*ob).buffer(0.05)
    tops = [w.get('top', 0) for w in m.get('walls', []) if len(w.get('path') or []) > 1 and LineString(w['path']).intersects(box)]
    return max(tops) if tops else 3.0


def draw_section(doc, m, det, sec, ob, inner, frame_xy, plan_pts=None):
    """รูปตัดห้องเดียว: ระนาบตัด (sect/) + กรอบหน้าต่าง u = ผิวนอกห้อง ± STUB · z = ท้องคานคอดิน → ยอดผนัง (ไม่มีอะเส/หลังคา/ฝ้า/ดิน)
    แล้วย้ายไปตำแหน่งบนแผ่น · คืน Ctx (พิกัดแผ่น: ox oy)"""
    from sect.view import clipping
    from sect import struct as s_struct, cut as s_cut, doors as s_doors
    from elev import solids as e_solids, outline as e_outline, patterns as e_patt, openmark as e_open, fixtures as e_fx
    with clipping(sec):
        e_solids.EXTRA[:] = [s_struct.build]; e_solids.POST[:] = [s_struct.post]
        c = Ctx(doc, m, 25, extent=(0, 0, 1, 1))
        try: e_outline.compute(c, sec['look'])
        finally: e_solids.EXTRA[:] = []; e_solids.POST[:] = []
        e_outline.roof_u(c); s_cut.split_ground(c)
        V = c.V
        us = [V.u(x, y) for x in (ob[0], ob[2]) for y in (ob[1], ob[3])]
        uin = [V.u(x, y) for x in (inner[0], inner[2]) for y in (inner[1], inner[3])]
        u0, u1 = min(us) - STUB, max(us) + STUB
        z0, z1 = _beam_soffit(m, ob), _wall_top(m, ob)
        c.win = (u0, z0, u1, z1); c.uo = (min(us), max(us)); c.ui = (min(uin), max(uin)); c.plan_pts, c.plan_fx = plan_pts or ({}, {})
        h0 = {e.dxf.handle for e in c.msp}
        e_outline.draw(c)
        e_patt.draw(c)
        e_open.draw(c)
        e_fx.draw(c)
        c.info['sect_doors'] = s_doors.draw(c)
        seen = {e.dxf.handle for e in c.msp} - h0
        s_cut.draw(c)
        cut = {e.dxf.handle for e in c.msp} - h0 - seen
        for e in [e for e in c.msp if e.dxf.handle in seen | cut and e.dxf.layer == 'A-SECT-BGND']: c.msp.delete_entity(e)   # ของใต้ดินไม่ถูกตัด (เส้นประ) ไม่เขียน
        seen = {e.dxf.handle for e in c.msp} & seen; cut = {e.dxf.handle for e in c.msp} & cut
        c.info['clip'] = clipwin.clip(c.msp, seen, sbox(c.uo[0], z0, c.uo[1], z1 + 1e-4))     # ของที่มองเห็น: ภายในผิวนอกผนังห้อง
        clipwin.clip(c.msp, cut, sbox(u0, z0, u1, z1 + 1e-4))                                  # หน้าตัด: พื้น/คาน ยื่นพ้นผนัง STUB (ต้นฉบับ)
        top_line(c, z1)
        c.info['pens'] = sect_pens(c, h0)
        annotate_section(c, det, sec, inner, z1, h0)
        new = {e.dxf.handle for e in c.msp} - h0
    dx = frame_xy[0] + SECT_AT_MM[sec['id']][0] * c.k; dy = frame_xy[1] + SECT_AT_MM[sec['id']][1] * c.k
    bad = 0
    for e in c.msp:
        if e.dxf.handle in new:
            try: e.translate(dx, dy, 0)
            except Exception: bad += 1
    c.dx, c.dy = dx, dy; c.info['translate_fail'] = bad
    return c


TAG_LOW, TAG_TOP = 0.035, 0.54          # แถวป้ายผนังตัด: ฐานป้าย = พื้น + 0.035 · ยอดผนัง − 0.54 (ต้นฉบับ A.6.02 ป้ายที่ 0.335 / 2.811)
BACK_ROW_D, BACK_TOP = 1.40, 0.55       # ป้ายผนังหลัง: พื้น + 1.40 (ต้นฉบับ 1.735) + แถวบน ยอดผนัง − 0.55 (ต้นฉบับ 2.83 / 2.90)


def top_line(c, z1):
    """เส้นยอดผนังหลัง: ระหว่างผิวในผนังตัดสองข้าง (ต้นฉบับมีเส้นนอนที่ยอดผนัง · ของเราตกขอบกรอบตัด)"""
    c.msp.add_line((c.ui[0], z1), (c.ui[1], z1), dxfattribs={'layer': 'A-ELEV-OUTL', 'color': 2})   # ต้นฉบับ WALL สี 1/2


def annotate_section(c, det, sec, inner, wall_top, h0):
    """คำอธิบายรูปตัด X/Y (detail/sectanno): รหัสสุขภัณฑ์ ป้ายห้อง ป้ายผนัง วงกลมเลขประตู มิติ"""
    from detail import sectanno as SA
    from sect import rooms as s_rooms, tags as s_tags
    from plan.tags import wall_tag_block
    keep = {e.dxf.handle for e in c.msp} - h0
    sheet = f"{det['sheet']}{sec['id']}"
    u0, z0, u1, z1 = c.win
    with SA.isolate(c.msp, keep):
        sp = s_rooms.spans(c); mu = (c.ui[0] + c.ui[1]) / 2
        floor_z = next((s[5] for s in sp if s[0] - 1e-3 <= mu <= s[1] + 1e-3), 0.0)
        its = SA.visible_items(c, sec, inner)
        hA = {e.dxf.handle for e in c.msp}
        c.info['labels'] = SA.labels(c, its, floor_z)
        hB = {e.dxf.handle for e in c.msp}
        s_rooms.draw(c, sheet)
        top = wall_top - TAG_TOP
        # ท่อนผนังตัดครึ่งบนที่วางแถวบนไม่ได้ (ระหว่างประตูกับระแนง) → แถวบนทุกผนังเลื่อนมากลางท่อนนั้น (ต้นฉบับ Y ป้าย 2.368 ทั้งสองผนัง)
        mz = (floor_z + wall_top) / 2; S = 0.398 * 10 * c.k
        for code, uf, dn, za, zb_, zt, *soft in s_tags.cut_items(c, sp, floor_z, lambda fz, a, b: [fz + TAG_LOW, top]):
            if not (u0 <= uf <= u1) or soft: continue
            if za > mz and not (za + 0.01 <= top <= zb_ - S - 0.01): top = (za + zb_) / 2 - S / 2
        rows = lambda fz, a, b: [fz + TAG_LOW, top]
        hT = {e.dxf.handle for e in c.msp}
        todo = s_tags.draw(c, sheet, rows=rows, back_row=BACK_ROW_D)
        tag_ents = [e for e in c.msp.query('INSERT[name=="UD-WALL-TAG"]') if e.dxf.handle not in hT]
        main_back = None
        if len(tag_ents) == len(todo):
            ups = [t for t in todo if t[3] == 'up' and c.ui[0] <= t[1] <= c.ui[1]]
            from collections import Counter
            main_back = Counter(t[0] for t in ups).most_common(1)[0][0] if ups else None
            kill = []
            for t, e in zip(todo, tag_ents):
                if t[3] == 'up' and t[0] == main_back and c.ui[0] <= t[1] <= c.ui[1]: kill.append(e)         # ผนังหลังผิวหลัก: วางใหม่ 2 ป้าย (กลาง + บน)
                elif t[3] != 'up' and c.uo[0] < t[1] + (0.05 if t[3] == 'L' else -0.05) < c.uo[1] \
                        and any(q[3] == 'up' and q[0] == t[0] and abs(q[1] - t[1]) < 0.4 and abs(q[2] - t[2]) < 0.4 for q in todo):
                    kill.append(e)                                                                        # ด้านในแผงมีเลขที่มีป้ายบนแผงแล้ว (ต้นฉบับ Y ระแนง 7)
            for e in kill: c.msp.delete_entity(e)
        # ป้าย/ข้อความนอกกรอบรูปตัด (ห้องข้างเคียงทั้งอาคาร) ทิ้ง
        W = sbox(u0 - 1e-3, z0, u1 + 1e-3, z1 + 0.05)
        drop = 0
        for e in [e for e in c.msp if e.dxf.handle not in hB]:
            t = e.dxftype()
            if t in ('INSERT', 'TEXT', 'MTEXT', 'CIRCLE'):
                p = e.dxf.center if t == 'CIRCLE' else e.dxf.insert
                if not W.contains(Point(p.x, p.y)): c.msp.delete_entity(e); drop += 1
        # ป้ายผนังหลัง: แถวกลาง (พื้น + 1.40) + แถวบน (ยอดผนัง − 0.55) ใกล้กลางห้องที่ว่าง (ต้นฉบับ X 4.99/5.38 · Y 1.97/2.26)
        if main_back:
            k = c.k; H = S * 0.866
            for zb in (floor_z + BACK_ROW_D, wall_top - BACK_TOP):
                obst = s_tags._text_obst(c)
                cand = sorted((mu + s_ * 0.05 for s_ in range(-14, 15)), key=lambda x: abs(x - mu))
                cx = next((x for x in cand if not sbox(x - S / 2, zb, x + S / 2, zb + H).buffer(0.6 * k).intersects(obst)), mu)
                wall_tag_block(c.msp, (cx, zb + H), (0, -1), main_back, k)
        c.info['sect_anno'] = dict(items=[f"{i['code']}@{i['u']:.2f}" for i in its], drop=drop,
                                   dims=SA.dims(c, det, sec, its, inner, floor_z, wall_top, c.plan_pts, c.plan_fx))


# ปากการูปตัดแบบขยาย 1:25 (pen_compare กับต้นฉบับ ท12 A.6.02 · 14 ธ.ค. 2569) — รูปตัด A.4 1:50 คงเดิม
SECT_PENS = {('A-SECT-CUT', 7): 3,        # ขอบพื้น/คาน/ตอม่อที่ถูกตัด → Floor_line / COLM สี 3 (0.35)
             ('A-SECT-CUT', 11): 2,       # หน้าตัดผนัง → WALL สี 2 (0.20)
             ('A-ELEV-WALL', 253): 1,     # ขอบผนังที่มองเห็น → WALL สี 1
             ('A-ELEV-PATT', 15): 1}      # ลายบล็อกในผนัง → wall3 สี 1


def sect_pens(c, h0):
    lay = {l.dxf.name: l.color for l in c.doc.layers}; n = 0
    for e in c.msp:
        if e.dxf.handle in h0: continue
        L = e.dxf.layer; col = e.dxf.color if e.dxf.color not in (0, 256) else abs(lay.get(L, 7))
        to = SECT_PENS.get((L, col))
        if to is not None: e.dxf.color = to; n += 1
    return n

"""แบบขยายในแผ่นรูปตัด (role detail · ก้อน 5c-5 · ต้นฉบับ ท12 A.4.01/A.4.02 · Earth 11 ธ.ค. 2569 เลือกทำใน 5c-5)

1) แบบขยายชายคา (ต้นฉบับ A.4.01 ชายคาสูง · A.4.02 ชายคาต่ำ)
- แผ่นที่วาด: รูปตัดที่เห็นลาดหลังคา (แนวตัดตั้งฉากแนวสันหลังคาเพิง) · ชายคาด้านซ้ายของรูป · สภาพชายคา (สูง/ต่ำ) ละ 1 ครั้ง
  แผ่นแรกตามลำดับเลขแผ่น (A.4.06 ชายคาสูงซ้ำ A.4.01 → ไม่วาด ตรงต้นฉบับ)
- กรอบอ้าง: แปดเหลี่ยมเส้นประ 10 × 10 มม. ตัดมุม 1.5 มม. กลางที่ผิวนอกเชิงชาย + 0.13 ม. เข้าใน · กลางความสูงเชิงชาย + 0.035 ม.
- กรอบขยาย ×5 (1:10): 50 × 50 มม. ตัดมุม 7.5 มม. ขอบขวาห่างผิวนอกเชิงชาย 24 มม. ขอบบนต่ำกว่าท้องเชิงชาย 8 มม.
  เส้นประเชื่อมมุมตัดล่างซ้ายของกรอบอ้างกับมุมตัดบนขวาของกรอบขยาย · เส้นประ HIDDEN2 สี 8
- ของในกรอบขยาย = เส้น/แรเงาของรูปตัดนี้ในกรอบอ้าง (ไม่รวมป้าย ข้อความ กริด ระดับ) ขยาย ×5 ตัดตามแปดเหลี่ยม · แรเงาคงระยะบนกระดาษ
- ป้ายชี้ (ของที่ถูกตัด ยกเว้นโครงเหล็ก · ข้อความชิดซ้ายที่คอลัมน์ ห่างกรอบขยาย 36 มม. (ต้นฉบับ 30 — เผื่อข้อความ PDF) · เส้นใต้บรรทัดแรก): ของที่อยู่ในกรอบอ้าง
  หลังคา (สเปกถึงก่อนวงเล็บ) · โครงเหล็ก "โครงสร้างหลังคาดูแบบวิศวกรรม" · ครอบ · เชิงชาย · ฝ้า (ตัดบรรทัดกว้าง 28 มม.)
  แถว = ระดับเป้า (เส้นนอน) เรียงบน→ล่าง ห่างอย่างน้อย 9 มม. (ป้ายหลายบรรทัด เว้นตามจำนวนบรรทัด)
2) แบบขยายรูปตัดรางตื้น มาตราส่วน 1:10 (ต้นฉบับ A.4.01 มุมล่างซ้าย)
- แผ่นที่วาด: แผ่นแรกที่แนวตัดผ่านราง (slabs use ขึ้นต้น "ราง") · ขนาดจาก finishes สเปกราง (กว้าง/ลึก) + ผิวพื้นจาก slab.finish_t
- จุดอ้าง O = ผิวในรางด้านซ้ายที่ระดับผิวพื้น: คอลัมน์ข้อความ + 53.8 มม. (ต้นฉบับ) · ต่ำกว่าพื้นดิน 35.6 มม.
- กระเบื้อง 0.01 + ปูนข้างราง 0.02 (ต้นฉบับ) · ขอบคิ้วอลูมิเนียมมุมบน · ท่อระบายเส้นประ ⌀0.05 + กรวย + สัญลักษณ์ตัดท่อ
  มิติ 0.15 / 0.06 (dimlfac 0.2) · สัญลักษณ์ระดับ "พื้น<ห้อง>" · ป้ายชี้ 3 ป้าย · ชื่อรูป "แบบขยายรูปตัด<ราง>" + มาตราส่วน 1 : 10
แก้ต่อโครงการ: drawing.sect_details = {แผ่น: {eave: true|false, gutter: true|false}} (ไม่ระบุ = อัตโนมัติ)
"""
import math, re
import ezdxf
from ezdxf import path as zpath
from shapely.geometry import Polygon, LineString, MultiLineString
from shapely.ops import unary_union

ROLES = ('detail',)
SRC_MM, SRC_CH_MM, ZOOM = 10.0, 1.5, 5.0
IN_RIGHT_MM, IN_TOP_MM, COL_MM = 24.0, 8.0, 36.0
ROW_GAP_MM, TXT_DY_MM, H_MM, WF = 9.0, 1.75, 2.0, 0.9
from common.core import LINE_PITCH
LINE_MM = H_MM * LINE_PITCH       # 5.2 (เดิม 4.2 · Earth 21 ธ.ค. 2569)
SKIP_LAYERS = ('A-ANNO', 'A-GRID', 'FLAME3', 'DEFPOINTS', 'A-WALL-MASK')
STRUCT_TXT = 'โครงสร้างหลังคาดูแบบวิศวกรรม'


def _cfg(c, sheet_no):
    return (((c.m.get('drawing') or {}).get('sect_details') or {}).get(sheet_no)) or {}


# ---------- เลือกแผ่น ----------
def _left_eave(m, sec):
    """สภาพชายคาด้านซ้ายของรูปตัด: 'high' / 'low' / None (รูปนี้ไม่เห็นลาดหลังคา) — หลังคาเพิง roofs[].low = x1/x2/y1/y2"""
    from elev.view import View
    rs = [r for r in m.get('roofs', []) if r.get('form') == 'shed' and r.get('low')]
    if not rs: return None
    r = rs[0]; ax = r['low'][0]; xs = [p[0] for p in r['outline']]; ys = [p[1] for p in r['outline']]
    if ax == sec['axis']: return None                         # แนวตัดขนานลาด → เห็นหลังคาแบน
    V = View(sec['look'])
    lo_pt = ((min(xs) if r['low'] == 'x1' else max(xs)), 0) if ax == 'x' else (0, (min(ys) if r['low'] == 'y1' else max(ys)))
    hi_pt = ((max(xs) if r['low'] == 'x1' else min(xs)), 0) if ax == 'x' else (0, (max(ys) if r['low'] == 'y1' else min(ys)))
    return 'low' if V.u(*lo_pt) < V.u(*hi_pt) else 'high'


def want_eave(c, sheet_no):
    cf = _cfg(c, sheet_no).get('eave')
    if cf is not None: return bool(cf)
    secs = sorted((c.m.get('drawing') or {}).get('sections') or [], key=lambda s: s['sheet'])
    me = next((s for s in secs if s['sheet'] == sheet_no), None)
    cond = _left_eave(c.m, me) if me else None
    if cond is None: return False
    for s in secs:
        if s['sheet'] >= sheet_no: break
        cf = _cfg(c, s['sheet']).get('eave')
        if cf is False: continue
        if _left_eave(c.m, s) == cond: return False
    return True


def _gutters(c):
    return _gutters_m(c.m)


def _gutters_m(m):
    return [sl for sl in m.get('slabs', []) if (sl.get('use') or '').startswith('ราง')]


def _cut_ids(c):
    return {f.src for f in c.faces if f.cut}


def want_gutter(c, sheet_no):
    cf = _cfg(c, sheet_no).get('gutter')
    if cf is not None: return bool(cf)
    secs = sorted((c.m.get('drawing') or {}).get('sections') or [], key=lambda s: s['sheet'])
    ids = {g['id'] for g in _gutters(c)}
    if not ids or not (ids & _cut_ids(c)): return False
    for s in secs:                                              # แผ่นก่อนหน้าที่ระนาบผ่านราง (คิดจากแนวตัด: ระนาบตัดผ่านรูปพื้นราง)
        if s['sheet'] >= sheet_no: break
        if _gutter_cut_by(c.m, s) and _cfg(c, s['sheet']).get('gutter') is not False: return False
    return True


def _gutter_cut_by(m, sec):
    for g in _gutters_m(m):
        xs = [p[0] for p in g['polygon']]; ys = [p[1] for p in g['polygon']]
        lo, hi = (min(xs), max(xs)) if sec['axis'] == 'x' else (min(ys), max(ys))
        if lo < sec['at'] < hi: return True
    return False


# ---------- วางแผน (ก่อนจัดกรอบ) ----------
def _fascia(c):
    fid = next((f['id'] for f in c.m.get('finishes', []) if 'เชิงชาย' in (f.get('spec') or '')), None)
    fs = [f for f in c.faces if fid and f.src == fid and f.cut and f.vis is not None and not f.vis.is_empty]
    return min(fs, key=lambda f: f.vis.bounds[0]).vis.bounds if fs else None


def plan(c, sheet_no):
    """→ dict(eave, gutter, xcol) · xcol = ซ้ายสุดของข้อความ (ส่งให้ elev/frame.layout)"""
    k = c.k; out = dict(eave=None, gutter=False, xcol=None)
    fb = _fascia(c)
    if fb and want_eave(c, sheet_no):
        u_out, z0, _, z1 = fb
        sc = (u_out + 0.13, (z0 + z1) / 2 + 0.035)
        s = SRC_MM * k * ZOOM
        ic = (u_out - IN_RIGHT_MM * k - s / 2, z0 - IN_TOP_MM * k - s / 2)
        out['eave'] = dict(sc=sc, ic=ic, xin=u_out - 0.035)      # xin ≈ ผิวนอกปีกครอบ (เลยเชิงชาย)
    out['gutter'] = want_gutter(c, sheet_no)
    if out['eave'] or out['gutter']:
        left = fb[0] if fb else c.bbox[0]
        out['xcol'] = left - (IN_RIGHT_MM + SRC_MM * ZOOM + COL_MM) * k
    return out


# ---------- เรขาคณิตช่วย ----------
def octagon(cx, cy, half, ch):
    return [(cx - half + ch, cy - half), (cx + half - ch, cy - half), (cx + half, cy - half + ch), (cx + half, cy + half - ch),
            (cx + half - ch, cy + half), (cx - half + ch, cy + half), (cx - half, cy + half - ch), (cx - half, cy - half + ch)]


def _lines(g):
    if g.is_empty: return []
    if g.geom_type == 'LineString': return [list(g.coords)]
    if g.geom_type in ('MultiLineString', 'GeometryCollection'): return [l for x in g.geoms for l in _lines(x)]
    return []


def _polys(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [p for x in getattr(g, 'geoms', []) for p in _polys(x)]


def _copy_zoom(c, src_oct, sc, ic, ents):
    """คัดลอกเส้น/แรเงาในกรอบอ้าง → ขยาย ZOOM รอบ sc ไปวางที่ ic (ตัดตามกรอบ)"""
    msp = c.msp; clip = Polygon(src_oct); n = 0
    T = lambda p: (ic[0] + ZOOM * (p[0] - sc[0]), ic[1] + ZOOM * (p[1] - sc[1]))
    cb = clip.bounds

    def attrs(e):
        a = {'layer': e.dxf.layer}
        for key in ('color', 'linetype', 'lineweight'):
            if e.dxf.hasattr(key): a[key] = e.dxf.get(key)
        return a

    def one(e, a=None):
        nonlocal n
        t = e.dxftype(); a = a or attrs(e)
        if t == 'INSERT':
            for v in e.virtual_entities(): one(v, {**attrs(v), 'layer': e.dxf.layer} if v.dxf.layer == '0' else None)
            return
        if t == 'HATCH':
            try: ps = [Polygon([(v.x, v.y) for v in p.flattening(0.002)]) for p in zpath.from_hatch(e)]
            except Exception: return
            ps = [p.buffer(0) for p in ps if len(p.exterior.coords) > 3]
            if not ps: return
            ps.sort(key=lambda p: -p.area); g = ps[0]
            for p in ps[1:]: g = g.difference(p) if g.contains(p) else g.union(p)
            for q in _polys(g.intersection(clip)):
                if q.area < 1e-8: continue
                h = msp.add_hatch(color=e.dxf.color, dxfattribs={'layer': e.dxf.layer})
                h.paths.add_polyline_path([T(p) for p in q.exterior.coords[:-1]], is_closed=True)
                for r in q.interiors: h.paths.add_polyline_path([T(p) for p in r.coords[:-1]], is_closed=True)
                if e.dxf.solid_fill: h.set_solid_fill(color=e.dxf.color)
                elif e.pattern:
                    h.set_pattern_fill(e.dxf.pattern_name, color=e.dxf.color, angle=0, scale=1,
                                       definition=[[l.angle, tuple(l.base_point), tuple(l.offset), list(l.dash_length_items)] for l in e.pattern.lines])
                n += 1
            return
        if t not in ('LINE', 'LWPOLYLINE', 'POLYLINE', 'CIRCLE', 'ARC', 'ELLIPSE', 'SPLINE', 'SOLID'): return
        try: p = zpath.make_path(e)
        except Exception: return
        pts = [(v.x, v.y) for v in p.flattening(0.002)]
        if len(pts) < 2: return
        if t == 'SOLID': return
        g = LineString(pts)
        if not g.intersects(clip): return
        for l in _lines(g.intersection(clip)):
            if len(l) >= 2: msp.add_lwpolyline([T(q) for q in l], dxfattribs=a); n += 1

    for e in ents:
        if e.dxf.layer.startswith(SKIP_LAYERS) or e.dxftype() in ('TEXT', 'MTEXT', 'DIMENSION', 'WIPEOUT'): continue
        if e.dxftype() == 'INSERT' and (e.dxf.name.startswith('UD-A3') or e.dxf.name.startswith('UD-')): continue
        try:
            from ezdxf import bbox as zbb
            b = zbb.extents([e], fast=True)
            if not b.has_data or b.extmin.x > cb[2] or b.extmax.x < cb[0] or b.extmin.y > cb[3] or b.extmax.y < cb[1]: continue
        except Exception: continue
        one(e)
    return n


def _arrow(msp, t, e, k, A):
    dx, dy = t[0] - e[0], t[1] - e[1]; L = math.hypot(dx, dy) or 1; dx, dy = dx / L, dy / L; ox, oy = -dy, dx
    msp.add_solid([t, (t[0] - dx * 2 * k + ox * 0.5 * k, t[1] - dy * 2 * k + oy * 0.5 * k), (t[0] - dx * 2 * k - ox * 0.5 * k, t[1] - dy * 2 * k - oy * 0.5 * k)], dxfattribs=A)


def _text(c, s, x, y, align='MIDDLE_LEFT', h=H_MM, color=2, wipe=True):
    from common.core import text_w, wipeout
    k = c.k; hh = h * k; tw = text_w(s, hh * WF)
    x0 = x if align.endswith('LEFT') else x - tw
    if wipe:
        p = 0.4 * hh
        wipeout(c.msp, [(x0 - p, y - 0.95 * hh), (x0 + tw + p, y - 0.95 * hh), (x0 + tw + p, y + 0.95 * hh), (x0 - p, y + 0.95 * hh)], 'A-ANNO-TEXT')
    c.msp.add_text(s, height=hh, dxfattribs={'layer': 'A-ANNO-TEXT', 'style': 'Cordia', 'color': color, 'width': WF}).set_placement(
        (x, y), align=ezdxf.enums.TextEntityAlignment[align])
    return tw


def _note(c, pts, lines, xtxt):
    """เส้นชี้ (หัวลูกศรที่ pts[0]) + ข้อความชิดซ้ายที่ xtxt บนเส้นนอนสุดท้าย (บรรทัดถัดไปลงทีละ 4.2 มม.)"""
    k = c.k; A = {'layer': 'A-ANNO-TEXT', 'color': 11}
    c.msp.add_lwpolyline(pts, dxfattribs=A)
    _arrow(c.msp, pts[0], pts[1], k, A)
    row = pts[-1][1]
    for i, l in enumerate(lines): _text(c, l, xtxt, row + TXT_DY_MM * k - i * LINE_MM * k)


# ---------- 1) ชายคา ----------
NOTE_W_MM = 40.0
BEND_MM = 3.0        # จุดหักเส้นชี้ในแบบขยายชายคา: ซ้ายของชิ้นงานซ้ายสุด (ผิวนอกครอบ) ในกรอบขยาย


def phrase_wrap(t, h, width):
    """ตัดบรรทัดทีละวลี: คำที่ขึ้นต้นด้วยตัวเลข/อังกฤษ/@ และหน่วยหลังตัวเลข ติดคำก่อนหน้า
    (ต้นฉบับ ฝ้า: "ฝ้าสมาร์ทบอร์ด หนา 6มม." / "ฉาบเรียบรอยต่อทาสี" / "โครงคร่าว C-Line @0.40 ม." / "เว้นรอยต่อยาแนวด้วยซิลิโคน")"""
    from common.core import text_w
    ph = []
    for tok in t.split():
        if ph and (not ('\u0e00' <= tok[0] <= '\u0e7f') or ph[-1][-1].isdigit()): ph[-1] += ' ' + tok
        else: ph.append(tok)
    lines = []
    for p in ph:
        if lines and text_w(lines[-1] + ' ' + p, h) <= width: lines[-1] += ' ' + p
        else: lines.append(p)
    return lines
def _eave_items(c, src):
    """ของที่ชี้ในกรอบอ้าง → [(z เป้า, u เป้า, ข้อความ)] (พิกัดรูปตัด)"""
    from roof.marks import spec_text
    from common.core import wrap
    m = c.m; k = c.k; clip = Polygon(src); out = []

    def reg(pred, cut=True):
        gs = [f.vis.intersection(clip) for f in c.faces if f.vis is not None and not f.vis.is_empty and pred(f) and (f.cut or not cut) and f.vis.intersects(clip)]
        g = unary_union([x for x in gs if not x.is_empty]) if gs else None
        return g if g is not None and not g.is_empty and g.area > 1e-7 else None
    fin = {f['id']: f for f in m.get('finishes', [])}
    for r in m.get('roofs', []):
        g = reg(lambda f, r=r: f.cls == 'roof' and f.src == r['id'])
        if g:
            t = spec_text(m, r); t = t[:t.find('(')].strip() if '(' in t else t
            out.append((g, [t], 1))
    steel = {x['id'] for x in m.get('members', []) if x.get('type') in ('rafter', 'purlin', 'steel_beam', 'truss_chord', 'truss_web')}
    g = reg(lambda f: f.src in steel, cut=False)
    if g: out.append((g, [STRUCT_TXT], 0))
    for fid, f in fin.items():
        sp = f.get('spec') or ''
        if f.get('kind') == 'other' and re.search(r'ครอบ|เชิงชาย', sp):
            g = reg(lambda x, fid=fid: x.src == fid or x.src.startswith(fid + '#'))
            if g: out.append((g, [sp], 2 if 'ครอบ' in sp else 3))
        if f.get('kind') == 'ceiling':
            g = reg(lambda x, fid=fid: x.cls == 'ceiling' and x.src.split(':')[0] == fid)
            if g:
                a, _, b = sp.partition(' ')
                if b.startswith(a[:3]): sp = b                     # "ฝ้าชายคา ฝ้าสมาร์ทบอร์ด…" → ตัดชื่อเรียกนำหน้า (ต้นฉบับขึ้นต้นที่วัสดุ)
                out.append((g, sp, 4))
    ce = [o for o in out if o[2] == 4]                          # ฝ้าหลายชนิดในกรอบ (CL1-E = "ฝ้าชายคา " + สเปก CL1) → ป้ายเดียว สเปกสั้นสุดที่อยู่ในสเปกอื่น
    if ce:
        sp = min((o[1] for o in ce), key=len)
        if all(sp in o[1] for o in ce):
            out = [o for o in out if o[2] != 4] + [(unary_union([o[0] for o in ce]), sp, 4)]
        out = [(g, phrase_wrap(t, H_MM * k * WF, NOTE_W_MM * k) if isinstance(t, str) else t, o) for g, t, o in out]
    res = []
    for g, lines, order in out:                                 # เป้า = ค่อนไปทางข้อความ (35% จากซ้ายของเขต) กลางความหนาตรงนั้น
        u0, _, u1, _ = g.bounds; p = None
        for fr in ((0.6, 0.5, 0.75) if order == 2 else (0.35, 0.5, 0.2, 0.65)):
            col = g.intersection(LineString([(u0 + fr * (u1 - u0), -1e3), (u0 + fr * (u1 - u0), 1e3)]))
            if col.is_empty: continue
            if order == 2:                                      # ครอบ: ชี้ที่ผิวบนแผ่นพับ (กล่องโมเดลเป็นช่องว่างในรูปทรงต้นฉบับ)
                from shapely.geometry import Point
                b = col.bounds; p = Point(b[0], b[3])
            else: p = col.centroid
            break
        p = p or g.representative_point()
        res.append((p.y, p.x, lines, order))
    return res


def draw_eave(c, info, ents):
    k, msp = c.k, c.msp; sc, ic = info['sc'], info['ic']
    hs = SRC_MM * k / 2; hi = hs * ZOOM
    src = octagon(*sc, hs, SRC_CH_MM * k); ins = octagon(*ic, hi, SRC_CH_MM * k * ZOOM)
    n = _copy_zoom(c, src, sc, ic, ents)
    D = {'layer': 'A-ANNO-SYMB', 'color': 8, 'linetype': 'HIDDEN2', 'ltscale': c.scale / 100}
    msp.add_lwpolyline(src, close=True, dxfattribs=D)
    msp.add_lwpolyline(ins, close=True, dxfattribs=D)
    msp.add_line(src[7], ins[4], dxfattribs=D)                 # มุมตัดล่างซ้ายกรอบอ้าง ↔ มุมตัดบนขวากรอบขยาย (ต้นฉบับ A.4.01)
    msp.add_line(src[0], ins[3], dxfattribs=D)
    # ป้ายชี้
    items = _eave_items(c, src)
    T = lambda u, z: (ic[0] + ZOOM * (u - sc[0]), ic[1] + ZOOM * (z - sc[1]))
    # จัดป้ายชี้ (Earth 11 ธ.ค. 2569 "จัดให้สวยงาม" ตามต้นฉบับ A.4.01): แถวห่างเท่ากัน รวมกลุ่มรอบระดับเป้า (กลางกลุ่ม = ค่ากลางระดับเป้า)
    # เส้นใต้ข้อความยาวถึงจุดหักร่วม (ซ้ายของชิ้นงานในกรอบ BEND_MM) แล้วเส้นตรงถึงเป้า · สลับลำดับแถวจนเส้นชี้ไม่ตัดกัน
    tg = sorted([(T(u, z), lines, o) for z, u, lines, o in items], key=lambda t: -t[0][1])
    xcol = ic[0] - hi - COL_MM * k
    xb = min([t[0][0] for t in tg] + [ic[0]]) - BEND_MM * k
    if info.get('xin') is not None: xb = min(xb, T(info['xin'], 0)[0] - BEND_MM * k)
    gaps = [max(ROW_GAP_MM, len(t[1]) * LINE_MM + 4.8) * k for t in tg]

    def rows_of(order):
        g = [gaps[i] for i in order]; tot = sum(g[:-1]); zs = sorted(t[0][1] for t in tg); mid = zs[len(zs) // 2]
        top = mid + tot / 2; out = []; z = top
        for k_, i in enumerate(order): out.append(z); z -= g[k_]
        return out

    def cross(a, b):
        from shapely.geometry import LineString as LS
        return LS(a).crosses(LS(b))
    order = list(range(len(tg)))
    for _ in range(len(tg) ** 2):
        R = rows_of(order); segs = [[(xb, R[k_]), tg[i][0]] for k_, i in enumerate(order)]
        sw = next((k_ for k_ in range(len(order) - 1) if cross(segs[k_], segs[k_ + 1])), None)
        if sw is None: break
        order[sw], order[sw + 1] = order[sw + 1], order[sw]
    R = rows_of(order)
    for k_, i in enumerate(order):
        (tu, tz), lines, o = tg[i]; row = R[k_]
        pts = [(tu, tz), (xb, row), (xcol, row)] if abs(row - tz) > 1e-6 or abs(tu - xb) > 1e-6 else [(tu, tz), (xcol, row)]
        _note(c, pts, lines, xcol)
    return dict(lines=n, notes=len(tg))


# ---------- 2) รางตื้น 1:10 ----------
def draw_gutter(c, xcol):
    from common.core import text_w
    k, msp = c.k, c.msp; m = c.m; Z = ZOOM
    fin = next((f for f in m.get('finishes', []) if (f.get('spec') or '').startswith('ราง')), None)
    lip = next((f for f in m.get('finishes', []) if 'ขอบคิ้ว' in (f.get('spec') or '')), None)
    sp = fin['spec'] if fin else 'ราง'
    W = float((re.search(r'กว้าง\s*([\d.]+)', sp) or [0, 0.15])[1]); D = float((re.search(r'ลึก\s*([\d.]+)', sp) or [0, 0.06])[1])
    g0 = _gutters(c)[0]; F = g0.get('finish_t', 0.05)
    TILE, SIDE, E = 0.01, 0.03, 0.14
    ox, oz = xcol + 53.8 * k, -35.6 * k
    P = lambda x, z: (ox + Z * x, oz + Z * z)
    L = lambda pts, **a: msp.add_lwpolyline([P(*p) for p in pts], dxfattribs={'layer': 'A-SECT-CUT', **a})
    xl, xr = -TILE - E, W + TILE + E
    # คอนกรีต (หลังพื้นโครงสร้าง) + แรเงา
    conc = [(xl, -F), (-SIDE, -F), (-SIDE, -D - F), (W + SIDE, -D - F), (W + SIDE, -F), (xr, -F)]
    L(conc, color=2)
    hb = -D - F - 0.05
    h = msp.add_hatch(color=252, dxfattribs={'layer': 'A-SECT-HATC'})
    h.paths.add_polyline_path([P(*p) for p in conc + [(xr, hb), (xl, hb)]], is_closed=True)
    h.set_pattern_fill('ANSI31', color=252, scale=1.5 * k / 3.175)
    # ผิวพื้น + กระเบื้อง
    L([(xl, 0), (-TILE, 0)], color=2); L([(W + TILE, 0), (xr, 0)], color=2)
    L([(xl, -TILE), (-TILE, -TILE), (-TILE, -D - TILE), (W + TILE, -D - TILE), (W + TILE, -TILE), (xr, -TILE)], color=15)
    L([(0, -TILE), (0, -D), (W, -D), (W, -TILE)], color=2)
    tile = Polygon([(xl, 0), (-TILE, 0), (-TILE, -D - TILE), (W + TILE, -D - TILE), (W + TILE, 0), (xr, 0), (xr, -TILE), (W, -TILE), (W, -D), (0, -D), (0, -TILE), (xl, -TILE)])
    h = msp.add_hatch(color=252, dxfattribs={'layer': 'A-SECT-HATC'})
    h.paths.add_polyline_path([P(*p) for p in tile.exterior.coords[:-1]], is_closed=True)
    h.set_pattern_fill('ANSI31', color=252, scale=0.5 * k / 3.175)
    # ขอบคิ้วอลูมิเนียม (มุมบนราง) — ต้นฉบับ: กว้างเท่ากระเบื้อง สูง 0.01 ปลายมน
    for sx, x0 in ((1, -TILE), (-1, W + TILE)):
        pts = [P(x0, -TILE), P(x0, 0), P(x0 + sx * 0.002, 0), P(x0 + sx * TILE, -0.008), P(x0 + sx * TILE, -TILE)]
        e = msp.add_lwpolyline([(*pts[0], 0), (*pts[1], 0), (*pts[2], -0.4142 * sx), (*pts[3], 0), (*pts[4], 0)], format='xyb', close=True, dxfattribs={'layer': 'A-SECT-CUT', 'color': 2})
    # ท่อระบาย + กรวย + สัญลักษณ์ตัดท่อ
    xc = W / 2; zf = -D - 0.0152; zb = -D - 0.11
    Hd = {'layer': 'A-SECT-CUT', 'color': 8, 'linetype': 'HIDDEN2', 'ltscale': c.scale / 100 / 2}
    for s in (-1, 1):
        msp.add_line(P(xc + s * 0.025, zf), P(xc + s * 0.025, zb), dxfattribs=Hd)
        msp.add_lwpolyline([P(xc + s * 0.045, -D), P(xc + s * 0.025, zf), P(xc, zf)], dxfattribs=Hd)
    br = [(-0.0443, 0, 0), (-0.0144, 0, -0.6751), (-0.0151, -0.015, 0), (0.0149, 0.015, 0.6622), (0.0143, 0, 0), (0.0448, 0, 0)]
    msp.add_lwpolyline([(*P(xc + x, zb + z), b) for x, z, b in br], format='xyb', dxfattribs={'layer': 'A-SECT-CUT', 'color': 8})
    # มิติ
    from elev.grid import dim
    dflt = msp.doc.dimstyles.get(c.dimname).dxf.dimblk
    d1 = msp.add_linear_dim(base=(0, oz + 18.9 * k), p1=P(0, -TILE), p2=P(W, -TILE), dimstyle=c.dimname, override={'dimlfac': 1 / Z}, dxfattribs={'layer': 'A-ANNO-DIMS'}); d1.render()
    d2 = msp.add_linear_dim(base=(P(xl, 0)[0] - 10.8 * k, 0), p1=P(xl, 0), p2=P(xl, -D), angle=90, dimstyle=c.dimname, override={'dimlfac': 1 / Z}, dxfattribs={'layer': 'A-ANNO-DIMS'}); d2.render()
    # สัญลักษณ์ระดับ + ข้อความ
    tx = W + TILE + 0.0753
    tri = [P(tx - 0.01434, 0.02484), P(tx + 0.01434, 0.02484), P(tx, 0)]
    h = msp.add_hatch(color=252, dxfattribs={'layer': 'A-ANNO-LEVL'}); h.paths.add_polyline_path(tri, is_closed=True); h.set_solid_fill(color=252)
    msp.add_lwpolyline(tri, close=True, dxfattribs={'layer': 'A-ANNO-LEVL', 'color': 15})
    rooms = (fin or {}).get('room') or ''
    nm = [r.strip() for r in rooms.split('/') if r.strip()]
    pre = nm[0] if nm else ''
    for r in nm[1:]:
        i = 0
        while i < min(len(pre), len(r)) and pre[i] == r[i]: i += 1
        pre = pre[:i]
    _text(c, 'พื้น' + (pre.strip() or 'ห้อง'), tri[0][0] + 0.24 * k, tri[0][1] + 1.6 * k, h=1.9, color=15, wipe=False)
    # ป้ายชี้
    word = sp.split()[0]
    t1 = re.sub(r'\s*(กว้าง|ลึก)\s*[\d.]+\s*ม\.', '', sp).strip()
    _note(c, [P(xc, -D), P(xc, 0.1245), (xcol, P(0, 0.1245)[1])], [t1], xcol)
    if lip:
        a = P(-TILE + 0.006, 0); b = (a[0], oz + 6.92 * k); e0 = P(xl, 0)[0] - 8.0 * k
        A = {'layer': 'A-ANNO-TEXT', 'color': 11}
        msp.add_lwpolyline([a, b, (e0, b[1])], dxfattribs=A); _arrow(msp, a, b, k, A)
        _text(c, lip['spec'], e0 - 0.6 * k, b[1], align='MIDDLE_RIGHT')
    _note(c, [P(xc - 0.015, -0.1613), (xcol, P(0, -0.1613)[1])], ['แนวท่อระบายน้ำพร้อมตะแกรงดักกลิ่น'], xcol)
    # ชื่อรูป
    title = 'แบบขยายรูปตัด' + word
    ux = ox - 18.06 * k; uy = oz - 30.6 * k
    tw = text_w(title, 3.1 * k)
    uw = max(36.46 * k, tw + 3 * k)
    msp.add_line((ux, uy), (ux + uw, uy), dxfattribs={'layer': 'A-ANNO-TITL', 'color': 1})
    e = c.T(title, (ux, uy + 2.5 * k), h=3.1 * k, layer='A-ANNO-TITL', align='LEFT'); e.dxf.color = 4
    e = c.T('มาตราส่วน', (ux, uy - 4.0 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_LEFT'); e.dxf.color = 2
    e = c.T(f'1 : {round(c.scale / Z)}', (ux + 24.64 * k, uy - 4.0 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_LEFT'); e.dxf.color = 2
    return dict(W=W, D=D)


def draw(c, sheet_no, pl):
    if not pl or not (pl['eave'] or pl['gutter']): return {}
    ents = list(c.msp)                                          # รูปตัดที่วาดแล้ว (ก่อนเพิ่มแบบขยาย)
    out = {}
    if pl['eave']: out['eave'] = draw_eave(c, pl['eave'], ents)
    if pl['gutter']: out['gutter'] = draw_gutter(c, pl['xcol'])
    c.info['details'] = out
    return out

"""ส่วนร่วมแบบสุขาภิบาล: เลเยอร์ SN- · ภาพพื้นหลังแปลน · กริด/มิติ · วางกรอบ · ชื่อรูป (วัดจาก PDF/DXF ต้นฉบับ ท12 SN.2.01 SN.2.02)"""
from shapely.geometry import Polygon
from shapely.ops import unary_union
from common.core import INNER, FRAME_W, FRAME_H, text_w, load_lib
from structural import sgrid

# สีตามต้นฉบับ (A2R: 1 = 0.13 · 2 = 0.20 · 4 = 0.45 · 5 = 0.50 · 7 = 0.25 · 8 = 0.15 เทา)
SN_LAYERS = {
    'SN-CW': (7, 'DIVIDE2'),           # ท่อน้ำดี (WC01 สี 7 DIVIDE2 ltscale 0.3)
    'SN-SW': (5, 'Continuous'),        # ท่อโสโครก 4" (SN04 สี 5 · เส้นกว้าง 0.03 ม.)
    'SN-WW': (4, 'HIDDEN3'),           # ท่อน้ำทิ้ง / ท่อ 2" (SN02 สี 4 HIDDEN3 ltscale 0.8)
    'SN-FLOW': (4, 'Continuous'),      # ลูกศรทิศน้ำ (S-ANNO-SYMB_1 · น้ำทิ้ง 4 · โสโครก 6)
    'SN-FIXT': (2, 'Continuous'),      # จุดจ่ายน้ำ (WC. สี 2) · ประตูน้ำ ปั๊ม สี 7
    'SN-TANK': (8, 'Continuous'),      # ถังบำบัด ถังเก็บน้ำ (บล็อกมีสีรายชิ้น)
    'SN-ANNO-TEXT': (2, 'Continuous'), 'SN-ANNO-LEAD': (1, 'Continuous'), 'SN-ANNO-TABL': (1, 'Continuous'), 'SN-ANNO-TITL': (3, 'Continuous'),
}
LTYPES = {'DIVIDE2': [0.625, 0.25, -0.125, 0.0, -0.125, 0.0, -0.125], 'HIDDEN3': [0.1875, 0.125, -0.0625]}


def setup(doc):
    load_lib(doc, 'ud_sn_symbols')
    for n, p in LTYPES.items():
        if n not in doc.linetypes: doc.linetypes.add(n, pattern=p, description=n)
    for n, (col, lt) in SN_LAYERS.items():
        if n not in doc.layers: doc.layers.add(n, color=col, linetype=lt)


def to_sn(doc, s_too=False):
    """กริด/มิติที่โมดูลร่วมเขียนบนชั้น A-GRID* A-ANNO* → SN- · ภาพพื้นหลังอาคารคงชั้น A- (ปิดทั้งชุดได้)"""
    def ren(e):
        try: lay = e.dxf.layer
        except Exception: return
        if not lay.startswith(('A-GRID', 'A-ANNO')) and not (s_too and lay.startswith('S-')): return
        new = 'SN-' + lay[2:]   # S-xxx = เครื่องมือแบบขยายที่ใช้ร่วมกับหมวดโครงสร้าง
        if new not in doc.layers:
            s = doc.layers.get(lay); doc.layers.add(new, color=s.dxf.color, linetype=s.dxf.linetype)
        e.dxf.layer = new
    for e in doc.modelspace(): ren(e)
    for b in doc.blocks:
        if b.name.startswith('*D'):
            for e in b: ren(e)


# ---------------- ภาพพื้นหลัง ----------------
BG = {'A-WALL': 8, 'A-WALL-HATC': 8, 'A-COLS': 8, 'A-COLS-TIE': 8, 'A-FLOR': 8, 'A-STRS': 8}   # ที่เหลือ 252


def background(c, beams=False):
    """แปลนพื้นจาง (ผนัง เสา ประตู สุขภัณฑ์ ขอบพื้น ทางลาด) · beams = คานคอดินทึบสีเทา (SN.2.02 ต้นฉบับ — ท่อน้ำดีเดินเลียบคาน)"""
    from plan import walls, doors, floors, fixtures
    if beams:
        from structural import beams as sb
        nd = {n['id']: n for n in c.m.get('nodes', [])}; secs = {s['id']: s for s in c.m.get('sections', [])}; g = []
        from shapely.geometry import LineString
        for x in c.m.get('members', []):
            if x['type'] != 'tie_beam': continue
            i, j = nd[x['i']], nd[x['j']]
            g.append(LineString([(i['x'], i['y']), (j['x'], j['y'])]).buffer(secs.get(x['section'], {}).get('b', 0.2) / 2, cap_style=3))
        for q in sb.polys(unary_union(g)):
            h = c.msp.add_hatch(color=252, dxfattribs={'layer': 'A-HIDN'})
            h.paths.add_polyline_path([p[:2] for p in q.exterior.coords[:-1]], is_closed=True, flags=1)
            for r in q.interiors: h.paths.add_polyline_path([p[:2] for p in r.coords[:-1]], is_closed=True, flags=16)
    h0 = {e.dxf.handle for e in c.msp}
    c.no_door_tags = True
    walls.geometry(c); walls.draw(c); floors.draw_edges(c); walls.draw_columns(c); doors.draw(c); fixtures.draw(c)
    floors.draw_trench(c); floors.draw_grate(c)
    for e in list(c.msp):
        if e.dxf.handle in h0 or e.dxftype() == 'WIPEOUT': continue
        if e.dxf.layer.startswith('A-ANNO'): c.msp.delete_entity(e); continue
        e.dxf.color = BG.get(e.dxf.layer, 252 if e.dxftype() == 'HATCH' else 9)
    parts = [c.wall] + ([c.lowu] if not c.lowu.is_empty else []) + ([c.colu] if c.colu is not None else [])
    c.bg_solid = unary_union(parts)
    c.bg_fx = c.fx_geo if getattr(c, 'fx_geo', None) is not None else Polygon()


# ---------------- กริด ----------------
def grid(c, top, left):
    """หัวกริด + มิติ 2 แถว (ต้นฉบับ: ไม่มีเส้นกริดผ่านแปลน มีแต่เส้นช่วยสั้นใต้แถวมิติ 10 มม.) · top/left = พิกัดแถวมิติใน"""
    k = c.k; c.sgrid_E = dict(top=top - sgrid.ROW1_MM * k, left=left + sgrid.ROW1_MM * k)
    sgrid.dims(c)
    from common.grid import tag
    tb = top + (sgrid.ROW_MM + sgrid.TAG_MM) * k; lb = left - (sgrid.ROW_MM + sgrid.TAG_MM) * k
    for g in c.P.gx: tag(c, g['name'], (g['coord'], tb), 0, 'UD-GRID-TAG' in c.doc.blocks)
    for g in c.P.gy: tag(c, g['name'], (lb, g['coord']), 90, 'UD-GRID-TAG' in c.doc.blocks)
    rr = (0.682 + 0.372) * 10 * k
    return lb - rr, tb + rr


# ---------------- กรอบ + ชื่อรูป ----------------
def layout(c, right, ybot, table_w, left):
    """right = ขอบขวาของแปลน (ห่างตาราง 3 มม.) · ybot = ขอบล่างของแปลน (เหนือเส้นใต้ชื่อรูป 9.8 มม.) · left = ซ้ายสุดของรูป (หัวกริด)"""
    k = c.k; s = c.scale / 100
    fr = right + (3 + table_w) * k                  # ตารางชิดขอบขวากรอบ (ต้นฉบับ SN.2.02)
    ox = fr - FRAME_W * s
    room = left - (ox + 2 * k)
    if room < 0: c.info['tight_mm'] = round(room / k, 1)
    elif room > 6 * k: ox += (room - 3 * k) / 2; fr = ox + FRAME_W * s      # เหลือที่ → ขยับแปลนเข้ากลาง
    oy = ybot - (9.8 + 37.1) * k
    c.lay = dict(s=s, ox=ox, oy=oy, fr=fr, ft=oy + FRAME_H * s, uy=oy + 37.1 * k, xr=ox + INNER[2] * s, xl=fr - table_w * k)


def title(c, sheet_no, text, uy=None, frame=True, x1=None, scale=None):
    """ชื่อรูปตามต้นฉบับ SN: เส้นใต้สี 1 ปลายขวาห่างขอบกรอบ 26.3 มม. ยาว ≥ 55.9 หรือตามชื่อ · ชื่อสี 4 สูง 3.1 ชิดขวา · มาตราส่วนที่ต้นเส้น"""
    from common.frame import frame_block
    k, L, T = c.k, c.lay, c.T
    x1 = L['fr'] - 26.3 * k if x1 is None else x1; x0 = x1 - max(55.9 * k, text_w(text, 3.1 * k) + 1.4 * k); uy = L['uy'] if uy is None else uy
    c.msp.add_lwpolyline([(x0, uy), (x1, uy)], dxfattribs={'layer': 'SN-ANNO-TITL', 'color': 1})
    T(text, (x1 - 0.7 * k, uy + 1.5 * k), h=3.1 * k, layer='SN-ANNO-TITL', align='BOTTOM_RIGHT').dxf.color = 4
    T('มาตราส่วน', (x0, uy - 4.0 * k), h=1.9 * k, layer='SN-ANNO-TITL', align='BOTTOM_LEFT').dxf.color = 2
    T(scale or f'1 : {c.scale}', (x0 + 37.4 * k, uy - 4.0 * k), h=1.9 * k, layer='SN-ANNO-TITL', align='BOTTOM_RIGHT').dxf.color = 2
    if frame: frame_block(c, sheet_no)
    return x0

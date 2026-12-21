"""S.3.02 แบบขยายเสา (ตาราง C 1:20) · แบบขยายคาน (ตาราง B 1:20) · แบบขยายทางลาด 1:10 · แบบขยายพื้น GS ภายใน/ภายนอก 1:15
— ลอกตำแหน่งจากต้นฉบับ ท12 S.3.02 (PDF หน้า 29 · DXF กรอบที่ (1209.9511, 1442.4177) ม. สเกล 0.02 ม./มม.) · 21 ธ.ค. 2569

ค่าทั้งหมดจากโมเดล (สเปกในแบบ ไม่ใช้ผลออกแบบเว็บ):
- ตารางเสา: กองเสาแบบละ 1 กอง (col_marks) · ช่วงล่าง→บนที่ลายเซ็นต่างกัน (หน้าตัด main stirrup) · แถวบนสุด = ช่วงบน
  ป้ายระดับซ้าย drawing.struct.col_table_labels [ล่าง, …, บน] (ค่าเริ่มต้น ตอม่อ / พื้นชั้น 1 / อะเส)
- ตารางคาน: tie_beam ต่อ mark (B1 B2 …) · หน้าตัด + design.members top/bot/stirrup
- ทางลาด: ตัดตามขวางที่ชานพัก (พื้น S-LAND ที่ไม่มี ramp) · ผนัง RW · พื้นล่าง (sand lean) · คัน K · ผิว finish_t
  เหล็ก = design.slabs[พื้นล่าง].rebar.extra_bars (วง RB ในระนาบ y-z ที่สถานีใกล้กลางชานพัก + เหล็กตามยาวเป็นหน้าตัด) · wire mesh พื้นบน
- GS ภายใน: พื้น ground ที่มี wire_mesh แรก · คาน B1 สองข้าง (Earth 21 ธ.ค.) · ร่อง 0.01
- GS ภายนอก: พื้น ground ที่มี edge_thicken แรก + คานคอดินที่ชิด · mesh [Ø, @, ชั้น] + bend L
ป้ายเหล็กแบบเดียวทั้งแผ่น (Earth 21 ธ.ค.): "4-DB 16mm." · "RB 6mm.@0.20 m."
"""
import math
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from common.core import text_w, wipeout
from . import fdetail as FD
from .fdetail import Pen, bar, dotg, layered, title, MIN_W, TH

COVER = 0.03             # กล่องทางลาด + พื้น GS: ผิวคอนกรีต → เหล็กนอกสุด (ม.) · คาน/เสา/ตอม่อใช้ FD.cover(m) = S.1.01 (Earth 21 ธ.ค. 2569)
CONC = 3                 # คอนกรีตที่ถูกตัด สี 3 (0.35)
LEAD = 1                 # เส้นชี้ สี 1
TABLE_C = 1              # เส้นตาราง สี 1 (ต้นฉบับ titlebox สี 1)

# ---- ตำแหน่งบนแผ่น (มม. จากมุมล่างซ้ายกรอบ · วัดจากต้นฉบับ) ----
COL_T = dict(x=(43.80, 63.80, 151.20), top=264.43, row=36.37, band=9.15, sq_r=97.08, txt_x=103.63, title=(89.27, 171.96))
BEAM_T = dict(x=(43.80, 63.80, 132.17), top=137.46, row=36.36, sec_l=80.02, txt_x=94.45, title=(69.70, 34.27))
RAMP = dict(x0=219.80, g=214.09, f=100.0, title=(189.34, 167.10))
GSI = dict(lb=197.29, top=140.26, f=200 / 3, slab_w=1.568, title=(189.34, 96.30))
GSO = dict(x0=220.00, top=74.25, f=200 / 3, slab_w=1.078, title=(189.34, 34.27))
HOOK_MIN = 0.05          # ขอปลอกยื่นอย่างน้อย (ม.)
JOINT = 0.01             # ร่องรอบพื้น GS (ต้นฉบับ 0.01)


def fmt_bar(n, d):  return f"{n}-DB {d}mm."
def fmt_st(d, s, rb='RB'): return f"{rb} {d}mm.@{s:.2f} m."


def W(d_mm, f): return max(d_mm / 1000 * f, MIN_W)


# ---------------- หน้าตัดคาน/เสา (ใช้ร่วม) ----------------
def rc_section(p, x0, y0, b, h, f, stirrup, bars, cov=None):
    """หน้าตัด คสล. มุมล่างซ้าย (x0, y0) มม. แผ่น · stirrup (Ø, @) · bars = [(n, Ø, 'top'|'bot'|'ring')]
    ปลอกขอบนอกห่างผิว cov (ไม่ระบุ = หุ้มคาน/เสา S.1.01) มุมมนเท่าเหล็กหลัก · เหล็กหลักแตะในมุมปลอก (กติกา S.3.01: แตะกันพอดี)"""
    B, H = b * f, h * f
    p.L([(x0, y0), (x0 + B, y0), (x0 + B, y0 + H), (x0, y0 + H)], 'S-BEAM', close=True, color=CONC)
    ds = stirrup[0] if stirrup else 6
    dm = max((d for _, d, _ in bars), default=16)
    ws, wm = W(ds, f), W(dm, f)
    rc = wm / 2 + ws / 2                         # รัศมีมุมปลอก (เส้นศูนย์) = เหล็กหลักแตะด้านใน
    a = (FD.cover(p.c.m)['other'] if cov is None else cov) * f + ws / 2                       # เส้นศูนย์ปลอกห่างผิว
    core = box(x0 + a + rc, y0 + a + rc, x0 + B - a - rc, y0 + H - a - rc)
    st = core.buffer(rc + ws / 2, resolution=8).difference(core.buffer(rc - ws / 2, resolution=8))
    xl, xr, yb, yt = x0 + a + rc, x0 + B - a - rc, y0 + a + rc, y0 + H - a - rc
    if stirrup:                                  # ขอ 135° ที่มุมบนซ้าย ยื่น 6d ≥ 0.05 ม. (Earth 21 ธ.ค. · วาดในแบบอย่างเดียว ไม่แตะปริมาณ)
        ext = max(6 * ds / 1000, HOOK_MIN) * f; k_ = math.sqrt(0.5); hk = []
        for t0, t1, sg in ((90, 225, 1), (180, 45, -1)):
            arc = [(xl + rc * math.cos(math.radians(t0 + (t1 - t0) * i / 8)), yt + rc * math.sin(math.radians(t0 + (t1 - t0) * i / 8))) for i in range(9)]
            hk.append(bar(arc + [(arc[-1][0] + ext * k_, arc[-1][1] - ext * k_)], ds, f))
    pts = []
    for n, d, where in bars:
        if where == 'top': pts += [(xl + (xr - xl) * i / max(n - 1, 1), yt) for i in range(n)]
        elif where == 'bot': pts += [(xl + (xr - xl) * i / max(n - 1, 1), yb) for i in range(n)]
        else:                                    # รอบเสา: มุม 4 + กลางด้าน (8 = มุม + กลางด้านละ 1)
            per = {4: 1, 8: 2, 12: 3, 16: 4}.get(n, max(1, n // 4))
            ring = [(xl, yb), (xr, yb), (xr, yt), (xl, yt)]
            for k in range(4):
                q0, q1 = ring[k], ring[(k + 1) % 4]
                for i in range(per): pts.append((q0[0] + (q1[0] - q0[0]) * i / per, q0[1] + (q1[1] - q0[1]) * i / per))
    dots = unary_union([dotg(q, dm, f) for q in pts]) if pts else None
    if stirrup:   # หน้า → หลัง: เหล็กหลัก → ปลอก (มุมต่อเนื่อง) → ขอปลายขาบน → ขอปลายขาซ้าย · หางขอเริ่มที่ขอบในปลอก · ส่วนที่ถูกบังไม่วาด (Earth 21 ธ.ค. รอบ 2)
        layered(p, [(dots, FD.REBAR_COL), (st, FD.REBAR_COL), (hk[0], FD.REBAR_COL), (hk[1], FD.REBAR_COL)], hidden=False)
    else: layered(p, [(dots, FD.REBAR_COL), (st, FD.REBAR_COL)])
    return dict(x0=x0, y0=y0, B=B, H=H, pts=pts, yt=yt, yb=yb)


def dims_bh(p, s, b, h, left_off, top_off):
    p.dim((s['x0'], s['y0'] + s['H']), (s['x0'] + s['B'], s['y0'] + s['H']), (s['x0'] + s['B'] / 2, s['y0'] + s['H'] + top_off), text=f'{b:.2f}')
    p.dim((s['x0'], s['y0']), (s['x0'], s['y0'] + s['H']), (s['x0'] - left_off, s['y0'] + s['H'] / 2), angle=90, text=f'{h:.2f}')


# ---------------- ตารางเสา ----------------
def col_types(m):
    """[(mark, [(section, rebar) ล่าง→บน ช่วงที่ต่างกัน])] แบบละกองแรก"""
    from .common import stacks, col_marks
    st = stacks(m); mk = col_marks(m); dm = (m.get('design') or {}).get('members') or {}
    secs = {s['id']: s for s in m.get('sections', [])}; out = {}
    for key in sorted(st, key=lambda k: (-len(st[k]), k)):
        name = mk.get(key)
        if not name or name in out: continue
        segs = []
        for _, _, x in st[key]:
            rb = (dm.get(x['id']) or {}).get('rebar') or {}; sc = secs.get(x['section'], {})
            sig = (x['section'], tuple(rb.get('main') or ()), tuple(rb.get('stirrup') or ()))
            if not segs or segs[-1][0] != sig: segs.append((sig, sc, rb))
        out[name] = [(sc, rb) for _, sc, rb in segs]
    return sorted(out.items())


def col_table(p, m, name, segs):
    f = 50.0; T = COL_T; xs = T['x']; n = len(segs)
    labels = ((m.get('drawing') or {}).get('struct') or {}).get('col_table_labels') or (['ตอม่อ'] + ['พื้นชั้น 1'] * (n - 1) + ['อะเส'])
    top = T['top']; bot = top - n * T['row']
    for i in range(n + 1):                       # เส้นนอน
        y = top - i * T['row']; p.L([(xs[0], y), (xs[2], y)], 'S-ANNO-TEXT', color=TABLE_C)
    p.L([(xs[1], bot - T['band']), (xs[2], bot - T['band'])], 'S-ANNO-TEXT', color=TABLE_C)
    p.L([(xs[0], top), (xs[0], bot)], 'S-ANNO-TEXT', color=TABLE_C)
    for x in xs[1:]: p.L([(x, top), (x, bot - T['band'])], 'S-ANNO-TEXT', color=TABLE_C)
    p.T(name, ((xs[1] + xs[2]) / 2, bot - T['band'] / 2), h=3.0, align='MIDDLE_CENTER', color=3)
    for i, (sc, rb) in enumerate(reversed(segs)):   # แถวบน = ช่วงบนสุด
        rt = top - i * T['row']; rbm = rt - T['row']; k = n - 1 - i
        # ซ้าย: ระดับบน/ล่าง + ลูกศรขึ้น (ต้นฉบับ)
        lx = (xs[0] + xs[1]) / 2
        p.T(labels[k + 1] if k + 1 < len(labels) else '', (lx, rt - 4.1), align='BOTTOM_CENTER', color=2)
        p.T(labels[k] if k < len(labels) else '', (lx, rbm + 2.12), align='BOTTOM_CENTER', color=2)
        y0, y1 = rbm + 8.52, rt - 10.0
        p.L([(lx, y0), (lx, y1)], 'S-ANNO-TEXT', color=LEAD)
        for dy in (0.0, 1.11):
            p.L([(lx - 2.98, y1 - 3.15 + dy), (lx - 2.98, y1 - 1.73 + dy), (lx, y1 + dy), (lx + 2.98, y1 - 1.73 + dy), (lx + 2.98, y1 - 3.15 + dy)], 'S-ANNO-TEXT', color=LEAD)
        b, h = sc.get('b', 0.2), sc.get('h', 0.2); main = rb.get('main') or [4, 16]; stp = rb.get('stirrup') or [6, 0.2]
        cy = rbm + 14.2 + max(0, 0.20 - h) * f / 2
        s = rc_section(p, T['sq_r'] - b * f, cy - h * f / 2 + 0.0, b, h, f, stp, [(main[0], main[1], 'ring')],
                       cov=FD.cover(m)['pedestal'] if k == 0 and n > 1 else None)   # ช่วงล่างสุด = ตอม่อ
        dims_bh(p, s, b, h, 8.71, 7.65)
        p.T(fmt_bar(*main), (T['txt_x'], cy + 2.0), align='BOTTOM_LEFT')
        p.T(fmt_st(stp[0], stp[1]), (T['txt_x'], cy - 3.7), align='BOTTOM_LEFT')
    title(p, *T['title'], 'แบบขยายเสา', '1 : 20')


# ---------------- ตารางคาน ----------------
def beam_types(m):
    dm = (m.get('design') or {}).get('members') or {}; secs = {s['id']: s for s in m.get('sections', [])}; out = {}
    for x in m.get('members', []):
        if x.get('type') not in ('tie_beam', 'beam') or not x.get('mark') or x['mark'] in out: continue
        out[x['mark']] = (secs.get(x['section'], {}), (dm.get(x['id']) or {}).get('rebar') or {}, x)
    return dict(sorted(out.items()))


def beam_table(p, m, types):
    f = 50.0; T = BEAM_T; xs = T['x']; n = len(types); top = T['top']; bot = top - n * T['row']
    for i in range(n + 1): p.L([(xs[0], top - i * T['row']), (xs[2], top - i * T['row'])], 'S-ANNO-TEXT', color=TABLE_C)
    for x in xs: p.L([(x, top), (x, bot)], 'S-ANNO-TEXT', color=TABLE_C)
    for i, (mk, (sc, rb, _)) in enumerate(types.items()):
        rt = top - i * T['row']; rbm = rt - T['row']
        p.T(mk, ((xs[0] + xs[1]) / 2, rbm + T['row'] / 2 + 0.9), h=4.0, align='MIDDLE_CENTER', color=3)
        b, h = sc.get('b', 0.2), sc.get('h', 0.4); tp = rb.get('top') or [2, 16]; bt = rb.get('bot') or [2, 16]; stp = rb.get('stirrup') or [6, 0.15]
        s = rc_section(p, T['sec_l'], rbm + 2.81, b, h, f, stp, [(tp[0], tp[1], 'top'), (bt[0], bt[1], 'bot')])
        dims_bh(p, s, b, h, 8.17, 8.14)
        tx = s['x0'] + s['B'] + 4.43
        p.T(fmt_bar(*tp), (tx, s['y0'] + s['H'] - 2.55), align='BOTTOM_LEFT')
        p.T(fmt_st(stp[0], stp[1]), (tx, s['y0'] + s['H'] / 2), align='BOTTOM_LEFT')
        p.T(fmt_bar(*bt), (tx, s['y0'] + 1.5), align='BOTTOM_LEFT')
    title(p, *T['title'], 'แบบขยายคาน', '1 : 20')


# ---------------- เครื่องมือรูปตัด ----------------
def hatch(p, pts, pat, col, scale, angle=0, layer='S-CONC-HATC'):
    from ezdxf.tools import pattern as _pat
    h = p.c.msp.add_hatch(color=col, dxfattribs={'layer': layer})
    if pat == 'ANSI31':
        h.set_pattern_fill('ANSI31', color=col, scale=1.0)
        sp = scale; h.set_pattern_definition([[45, (0, 0), (-sp / math.sqrt(2), sp / math.sqrt(2)), []]])
    else: h.set_pattern_fill(pat, color=col, scale=scale, angle=angle, definition=_pat.IMPERIAL_PATTERN[pat])
    for poly in (pts if isinstance(pts[0][0], (list, tuple)) else [pts]):
        h.paths.add_polyline_path([p.P(*q) for q in poly], is_closed=True)


def sand(p, pts):  hatch(p, pts, 'AR-SAND', 252, 0.012 * p.c.scale / 20)
def soil(p, pts):  hatch(p, pts, 'EARTH', 252, 0.32 * p.c.scale / 20, angle=45)


def chain_v(p, x_ref, xd, zs, Y, f, side=-1, off=0.5):
    """มิติต่อเนื่องแนวตั้ง zs (บน→ล่าง) · ช่วงสั้น (< 5.5 มม.) เขียนค่าข้างเส้นมิติ (แบบ S.3.01)"""
    for a, b in zip(zs, zs[1:]):
        ya, yb = Y(a), Y(b); t = f'{a - b:.2f}'
        if ya - yb > 5.5: p.dim((x_ref, yb), (x_ref, ya), (xd, (ya + yb) / 2), angle=90, text=t); continue
        d_ = p.c.msp.add_linear_dim(base=p.P(xd, (ya + yb) / 2), p1=p.P(x_ref, yb), p2=p.P(x_ref, ya), angle=90, dimstyle=p.c.dimname,
                                    override={'dimtxt': 1e-4}, dxfattribs={'layer': 'S-ANNO-DIMS'}); d_.render()
        blk = d_.dimension.get_geometry_block()
        for e_ in list(blk):
            if e_.dxftype() in ('MTEXT', 'TEXT'): blk.delete_entity(e_)
        p.T(t, (xd + side * off, (ya + yb) / 2), align='MIDDLE_RIGHT' if side < 0 else 'MIDDLE_LEFT', color=3)


def chain_h(p, y_ref, yd, xs, f):
    """มิติต่อเนื่องแนวนอน (มม. แผ่น xs ซ้าย→ขวา) · ช่วงสั้นเขียนค่าเหนือ-ซ้ายพร้อมเส้นชี้ (ต้นฉบับ 0.05)"""
    for a, b in zip(xs, xs[1:]):
        t = f'{(b - a) / f:.2f}'
        if b - a > 6.0: p.dim((a, y_ref), (b, y_ref), ((a + b) / 2, yd), text=t); continue
        d_ = p.c.msp.add_linear_dim(base=p.P((a + b) / 2, yd), p1=p.P(a, y_ref), p2=p.P(b, y_ref), dimstyle=p.c.dimname,
                                    override={'dimtxt': 1e-4}, dxfattribs={'layer': 'S-ANNO-DIMS'}); d_.render()
        blk = d_.dimension.get_geometry_block()
        for e_ in list(blk):
            if e_.dxftype() in ('MTEXT', 'TEXT'): blk.delete_entity(e_)
        e = ((a + b) / 2 + 1.0, yd + 3.5)
        p.L([((a + b) / 2, yd), e, (e[0] + 4.0, e[1])], 'S-ANNO-TEXT', color=LEAD)
        p.T(t, (e[0] + 0.5, e[1] + 0.4), align='BOTTOM_LEFT', color=3)


def short_v(p, x, ya, yb, t):
    """มิติแนวตั้งช่วงสั้น (เช่น ลึก mesh 0.05): เส้นมิติไม่มีค่า + ค่าเหนือผิวพร้อมเส้นชี้ (ต้นฉบับ GS ภายใน)"""
    d_ = p.c.msp.add_linear_dim(base=p.P(x, (ya + yb) / 2), p1=p.P(x, yb), p2=p.P(x, ya), angle=90, dimstyle=p.c.dimname,
                                override={'dimtxt': 1e-4}, dxfattribs={'layer': 'S-ANNO-DIMS'}); d_.render()
    blk = d_.dimension.get_geometry_block()
    for e_ in list(blk):
        if e_.dxftype() in ('MTEXT', 'TEXT'): blk.delete_entity(e_)
    e = (x + 1.2, ya + 4.5); p.L([(x, ya + 1.5), e, (e[0] + 4.5, e[1])], 'S-ANNO-TEXT', color=LEAD)
    p.T(t, (e[0] + 0.4, e[1] + 0.4), align='BOTTOM_LEFT', color=3)


def level_mark(p, x, y, z_txt, desc, x1):
    p.L([(x - 1.5, y), (x1, y)], 'S-ANNO-SYMB', color=2)
    p.L([(x, y), (x - 0.77, y + 1.33), (x + 0.77, y + 1.33)], 'S-ANNO-SYMB', close=True, color=3)
    p.T(z_txt, (x + 1.5, y + 0.95), h=1.64, align='BOTTOM_LEFT'); p.T(desc, (x + 10.9, y + 0.95), h=1.7, align='BOTTOM_LEFT')


def leader_r(p, tip, elbow, tx, text, circle=False):
    """เส้นชี้: จุด → หัก → แนวนอนไปข้อความ (ขวา)"""
    if circle: p.circle(tip, 1.75, layer='S-ANNO-TEXT', color=LEAD)
    p.L([tip, elbow, (tx - 1.0, elbow[1])], 'S-ANNO-TEXT', color=LEAD)
    p.T(text, (tx, elbow[1] + 0.6), align='BOTTOM_LEFT')


def leader_l(p, tip, elbow, tx, text, circle=False):
    """เส้นชี้ไปข้อความทางซ้าย (ข้อความชิดขวาที่ tx)"""
    if circle: p.circle(tip, 1.75, layer='S-ANNO-TEXT', color=LEAD)
    p.L([tip, elbow, (tx + 1.0, elbow[1])], 'S-ANNO-TEXT', color=LEAD)
    p.T(text, (tx, elbow[1] + 0.6), align='BOTTOM_RIGHT')


def joint_dim(p, xa, xb, y, tx_dir=1):
    """มิติร่อง 0.01 เหนือรอยต่อ + เส้นชี้ป้าย (ต้นฉบับ)"""
    d_ = p.c.msp.add_linear_dim(base=p.P((xa + xb) / 2, y), p1=p.P(xa, y - 6.4), p2=p.P(xb, y - 6.4), dimstyle=p.c.dimname,
                                override={'dimtxt': 1e-4}, dxfattribs={'layer': 'S-ANNO-DIMS'}); d_.render()
    blk = d_.dimension.get_geometry_block()
    for e_ in list(blk):
        if e_.dxftype() in ('MTEXT', 'TEXT'): blk.delete_entity(e_)
    e = ((xa + xb) / 2 + tx_dir * 1.0, y + 3.5)
    p.L([((xa + xb) / 2, y), e, (e[0] + tx_dir * 5.0, e[1])], 'S-ANNO-TEXT', color=LEAD)
    p.T(f'{JOINT:.2f}', (e[0] + tx_dir * 0.5, e[1] + 0.4), align='BOTTOM_LEFT' if tx_dir > 0 else 'BOTTOM_RIGHT', color=3)


def break_v(p, x, y0, y1, ymid):
    """เส้นตัดจบแนวตั้ง (หยักกลาง) — ต้นฉบับ"""
    p.L([(x, y1), (x, ymid + 1.25)], 'S-FNDN', color=7); p.L([(x, ymid - 1.25), (x, y0)], 'S-FNDN', color=7)
    p.L([(x, ymid + 1.25), (x - 1.25, ymid), (x + 1.25, ymid), (x, ymid - 1.25)], 'S-FNDN', color=7)


def break_h(p, y, x0, x1, xmid):
    p.L([(x0, y), (xmid - 1.25, y)], 'S-FNDN', color=7); p.L([(xmid + 1.25, y), (x1, y)], 'S-FNDN', color=7)
    p.L([(xmid - 1.25, y), (xmid, y - 1.25), (xmid, y + 1.25), (xmid + 1.25, y)], 'S-FNDN', color=7)


# ---------------- ทางลาด ----------------
def ramp_parts(m):
    sl = {s['id']: s for s in m.get('slabs', [])}; ds = (m.get('design') or {}).get('slabs') or {}
    land = next((s for s in m.get('slabs', []) if s.get('kind') == 'ground' and 'ชานพัก' in (s.get('use') or '') and not s.get('ramp')), None)
    if not land: return None
    lp = Polygon(land['polygon'])
    base = next((s for s in m.get('slabs', []) if s is not land and Polygon(s.get('polygon') or [(0, 0), (0, 0), (0, 0)]).buffer(1e-3).contains(lp.centroid)
                 and s.get('top', 9) < land['top'] - 0.1 and 'กล่องทางลาด' in (s.get('use') or '')), None)
    return land, base, ds


def ramp_detail(p, m):
    rp = ramp_parts(m)
    if not rp: return None
    land, base, ds = rp
    f = RAMP['f']; X0, G = RAMP['x0'], RAMP['g']
    lp = Polygon(land['polygon']); x0, y0, x1, y1 = lp.bounds
    xc = (x0 + x1) / 2
    yb = y1                                       # ขอบพื้นบนด้านอาคาร (ผิวคานคอดิน)
    U = lambda y: X0 + (yb - y) * f; Y = lambda z: G + z * f
    walls = [w for w in m.get('walls', []) if w.get('mark') == 'RW' and len(w.get('path') or []) == 2
             and min(w['path'][0][0], w['path'][1][0]) - 1e-6 <= xc <= max(w['path'][0][0], w['path'][1][0]) + 1e-6 and abs(w['path'][0][1] - w['path'][1][1]) < 1e-6]
    curbs = [w for w in m.get('walls', []) if w.get('kind') == 'other' and len(w.get('path') or []) == 2 and abs(w['path'][0][1] - w['path'][1][1]) < 1e-6
             and min(w['path'][0][0], w['path'][1][0]) - 1e-6 <= xc <= max(w['path'][0][0], w['path'][1][0]) + 1e-6 and lp.buffer(0.01).intersects(LineString(w['path']))]
    zt = land['top']; zs_ = zt - land['t']; fin = land.get('finish_t') or 0.0
    shapes = [box(U(y1), Y(zs_), U(y0), Y(zt))]
    for w in walls:
        yc = w['path'][0][1]; t = w.get('t', 0.1)
        shapes.append(box(U(yc + t / 2), Y(w.get('bottom', 0)), U(yc - t / 2), Y(zs_) + 0.01))
    for w in curbs:
        yc = w['path'][0][1]; t = w.get('t', 0.1)
        shapes.append(box(U(yc + t / 2), Y(zt) - 0.01, U(yc - t / 2), Y(w['top'])))
    bx0 = by0 = None
    if base:
        _, by0_, _, by1_ = Polygon(base['polygon']).bounds
        zb = base['top']; shapes.append(box(U(by1_), Y(zb - base['t']), U(by0_), Y(zb) + 0.01))
        bx0, bx1 = U(by1_), U(by0_)
    conc = unary_union(shapes).simplify(0.01)
    p.poly(conc.boundary, 'S-FNDN', color=CONC)
    # ผิวทรายล้าง (finish_t) ระหว่างผิวอาคารกับคัน
    xcurb = min((U(w['path'][0][1] + w.get('t', 0.1) / 2) for w in curbs), default=U(y0))
    if fin: p.L([(U(y1), Y(zt + fin)), (xcurb, Y(zt + fin))], 'S-FNDN', color=7); p.L([(U(y1), Y(zt)), (U(y1), Y(zt + fin))], 'S-FNDN', color=7)
    # ทรายในกล่อง
    wi = sorted(walls, key=lambda w: -w['path'][0][1])
    if len(wi) >= 2:
        xa = U(wi[0]['path'][0][1] - wi[0].get('t', 0.1) / 2); xb = U(wi[-1]['path'][0][1] + wi[-1].get('t', 0.1) / 2)
        za = base['top'] if base else 0.0
        sand(p, [(xa, Y(za)), (xb, Y(za)), (xb, Y(zs_)), (xa, Y(zs_))])
        p.T('ทรายหยาบบดอัดแน่น', ((xa + xb) / 2, (Y(za) + Y(zs_)) / 2), h=2.5, align='MIDDLE_CENTER', color=LEAD)
    # คอนกรีตหยาบ ทราย ใต้พื้นล่าง
    zbot = (base['top'] - base['t']) if base else 0.0; layers = []
    if base:
        z = zbot
        for k_, nm in (('lean', 'คอนกรีตหยาบ'), ('sand', 'ทรายหยาบอัดแน่น')):
            t = base.get(k_) or 0
            if not t: continue
            pts = [(bx0, Y(z - t)), (bx1, Y(z - t)), (bx1, Y(z)), (bx0, Y(z))]
            p.L(pts, 'S-FNDN', close=True, color=8)
            if k_ == 'sand': sand(p, pts)
            layers.append((nm, z - t / 2)); z -= t
        zbot = z
    # อาคาร (ต้นฉบับ: บล็อกแรเงาซ้ายพร้อมเส้นตัดจบ) — ยอด = หลังคานคอดินที่ชิด + ผิว 0.05
    gb = _beam_at(m, (xc, yb - 1e-3))
    ztop_b = (gb[1] + 0.05) if gb else zt + fin
    xl = X0 - 28.22; yl = Y(zbot) - 1.3
    p.L([(xl, Y(ztop_b)), (X0, Y(ztop_b)), (X0, yl)], 'S-FNDN', color=7)
    hatch(p, [(xl, yl), (X0, yl), (X0, Y(ztop_b)), (xl, Y(ztop_b))], 'ANSI31', 8, 0.03 * p.c.scale / 50 * 2)
    break_v(p, xl, yl - 2.0, Y(ztop_b) + 2.0, G - 0.15)
    break_h(p, yl, xl - 2.26, X0 + 2.26, (xl + X0) / 2)
    tw = text_w('อ า ค า ร', 2.5); tcx = (xl + X0) / 2 + 3.4
    wipeout(p.c.msp, [p.P(tcx - tw / 2 - 0.8, G - 1.9), p.P(tcx + tw / 2 + 0.8, G - 1.9), p.P(tcx + tw / 2 + 0.8, G + 1.9), p.P(tcx - tw / 2 - 0.8, G + 1.9)], 'S-ANNO-TEXT')
    p.T('อ า ค า ร', (tcx, G), h=2.5, align='MIDDLE_CENTER', color=LEAD)
    # ดิน
    xr = U(y0); gx1 = xr + 25.8
    p.L([(xr, G), (gx1, G)], 'S-FNDN', color=5)
    ys = Y(zbot)
    soil(p, [(bx0 if bx0 else X0, ys), (xr, ys), (xr, G), (gx1, G), (gx1, ys - 8.0), (bx0 if bx0 else X0, ys - 8.0)])
    p.T('ดินถมบดอัดแน่น', ((X0 + xr) / 2 - 12.0, ys - 4.0), align='MIDDLE_CENTER')
    # ระดับ
    lx = xr + 27.7
    level_mark(p, lx, Y(zt + fin), f'+{zt + fin:.2f}', 'ระดับพื้นทางลาด', lx + 32.0)
    level_mark(p, lx, G, '±0.00', 'ระดับพื้นดิน', lx + 27.0)
    for nm, zm in layers:
        p.L([(xr + 0.6, Y(zm)), (xr + 23.0, Y(zm))], 'S-ANNO-TEXT', color=LEAD); p.arrow((xr + 0.6, Y(zm)), (xr + 5.0, Y(zm)), solid=False)
        p.T(nm, (xr + 24.3, Y(zm) + 0.2), align='MIDDLE_LEFT')
    # ---- เหล็ก ----
    rb = (ds.get(base['id']) or {}).get('rebar') if base else None
    ytop_ = Y(max([zt + fin] + [w['top'] for w in curbs]))
    info = dict(ring_clamped=[])  # ชื่อเดิม: เหล็กที่หุ้มไม่พอ
    rings, longs = _ramp_bars(rb, xc)
    ztop_conc = zt
    geoms = []; dots = []
    for lbl, pts, dia in rings:
        out_ = [q for q in pts if not conc.buffer(-0.015 * f).contains(Point(U(q[1]), Y(q[2])))]   # ตรวจระยะหุ้ม ≥ 0.015 (เหล็กโผล่ผิว → แจ้ง)
        if out_: info['ring_clamped'].append(f'{lbl} {out_[0]}')
        cl_ = [(U(q[1]), Y(q[2])) for q in pts]
        if 'ตามขวาง' in lbl: cl_ = hook180(cl_, W(dia, f))   # ขอ 180° สองปลาย — วาดในแบบ (ปริมาณคิดยาวตรง)
        geoms.append((lbl, bar(cl_, dia, f), dia, pts))
    for lbl, (yq, zq), dia in longs: dots.append((lbl, (U(yq), Y(zq)), dia))
    # wire mesh พื้นบน: วางบนวงใน (ชิดใต้เหล็กบนของวงนอก)
    wm = ((ds.get(land['id']) or {}).get('rebar') or {}).get('wire_mesh')
    mesh = None
    if wm:
        dw, sp = _wm(wm)
        zm = ztop_conc - COVER - 0.0045 - dw / 2000 - 0.0005   # ใต้ขาบนเหล็ก C ที่หุ้ม COVER (ต้นฉบับ: mesh ใต้เหล็กบน)
        if len(wi) >= 2:                           # ระหว่างผิวในผนัง (ภายในกรงเหล็ก C · ไม่ชนเหล็ก C ในและเหล็กตามยาวผนัง)
            xa_, xb_ = U(wi[0]['path'][0][1] - wi[0].get('t', 0.1) / 2), U(wi[-1]['path'][0][1] + wi[-1].get('t', 0.1) / 2)
        else: xa_, xb_ = U(y1) + 3.0, xcurb - 3.0
        mesh = (bar([(xa_, Y(zm)), (xb_, Y(zm))], dw, f, cap=2), [(xa_ + i * sp * f, Y(zm) - W(dw, f)) for i in range(int((xb_ - xa_) / (sp * f)) + 1)], dw, sp, zm)
    items = [(unary_union([dotg(q, d, f) for _, q, d in dots]) if dots else None, FD.REBAR_COL)]   # หน้า → หลัง: เหล็กตามยาว (ตัด) → เหล็ก C → mesh (ใต้ขาบน)
    for lbl, g, d, _ in geoms: items.append((g, FD.REBAR_COL))
    if mesh: items.append((unary_union([dotg(q, mesh[2], f) for q in mesh[1]] + [mesh[0]]), FD.REBAR_COL))
    layered(p, items)
    # ป้ายเหล็ก (ต้นฉบับ: วงนอก/ใน ชี้จากซ้ายบน · RB12 ชี้ขวาล่าง · mesh ชี้ขวาบน)
    tx_l = X0 - 0.5 - 25.0
    fam = {}                                     # ป้ายละครอบครัว (นอก / ใน) ชี้ขาตั้งซ้ายสุด (ต้นฉบับ: 2 ป้าย RB9 ชี้จากซ้ายบน)
    for lbl, g, d, pts in geoms:
        if d != 9: continue
        key = 'ใน' if 'ใน' in lbl.replace('ฝั่ง', '') and 'นอก' not in lbl else 'นอก'
        xs_ = min(U(q_[1]) for q_ in pts)
        if key not in fam or xs_ < fam[key][0]: fam[key] = (xs_, lbl, d, pts)
    ymid = (Y(zs_) + Y(base['top'] if base else 0.0)) / 2
    for k_, key in enumerate(sorted(fam, key=lambda k: fam[k][0])):
        xs_, lbl, d, pts = fam[key]
        sv = max(zip(pts, pts[1:]), key=lambda ab: abs(ab[0][2] - ab[1][2]) if abs(ab[0][1] - ab[1][1]) < 1e-6 else 0)   # ขาตั้งยาวสุด
        tip = (U(sv[0][1]), ymid + 1.5 - 3.0 * k_)
        ty = RAMP['g'] + 42.3 - 7.7 * k_
        p.tick(tip); p.L([tip, (X0 - 10.0 - 3.0 * k_, ty), (tx_l + 1.0, ty)], 'S-ANNO-TEXT', color=LEAD)
        p.T(fmt_st(d, _spacing(rb, lbl)), (tx_l, ty + 0.6), align='BOTTOM_RIGHT')
    if dots:
        sl = [t for t in dots if 'พื้นล่าง' in t[0]] or dots
        lbl, q, d = sl[1] if len(sl) > 2 else sl[-1]
        ty = q[1] - 25.5; tx = xr + 8.0
        p.circle(q, 1.75, layer='S-ANNO-TEXT', color=LEAD)
        p.L([(q[0] + 0.5, q[1] - 1.7), (q[0] + 6.0, ty), (tx - 1.0, ty)], 'S-ANNO-TEXT', color=LEAD)
        wl = [t for t in dots if 'ผนัง' in t[0]]
        if wl:                                   # เหล็กตามยาวผนัง: วงกลมที่จุดล่างผนังนอก → รวมเส้นชี้ป้ายเดียวกัน
            qw = max((t[1] for t in wl), key=lambda v: (v[0], -v[1]))
            p.circle(qw, 1.75, layer='S-ANNO-TEXT', color=LEAD)
            p.L([(qw[0] - 0.3, qw[1] - 1.73), (q[0] + 6.0, ty)], 'S-ANNO-TEXT', color=LEAD)
        tr = next((g for g in geoms if 'ตามขวาง' in g[0]), None)   # ตะแกรงสองทาง: ขีดบนเหล็กตามขวางด้วย (ต้นฉบับ)
        if tr:
            yb_ = Y(tr[3][0][2]); q2 = (q[0] - 5.0, yb_); p.tick(q2)
            p.L([q2, (q[0] + 6.0, ty)], 'S-ANNO-TEXT', color=LEAD)
        p.T(fmt_st(d, _spacing(rb, lbl)), (tx, ty + 0.6), align='BOTTOM_LEFT')
    if mesh:
        q = mesh[1][0]; q = (q[0], Y(mesh[4]))
        ty = ytop_ + 4.0; tx = q[0] + 9.0
        p.circle(q, 1.75, layer='S-ANNO-TEXT', color=LEAD)
        p.L([(q[0] + 0.4, q[1] + 1.7), (q[0] + 6.5, ty), (tx - 1.0, ty)], 'S-ANNO-TEXT', color=LEAD)
        p.T(f'WIRE MESH Ø{mesh[2]:g}mm.@{mesh[3]:.2f} m.#', (tx, ty + 0.6), align='BOTTOM_LEFT')
    # ---- มิติ ----
    xs = [X0]
    if wi: xs += [U(wi[0]['path'][0][1] + wi[0].get('t', 0.1) / 2), U(wi[0]['path'][0][1] - wi[0].get('t', 0.1) / 2),
                  U(wi[-1]['path'][0][1] + wi[-1].get('t', 0.1) / 2), U(wi[-1]['path'][0][1] - wi[-1].get('t', 0.1) / 2)]
    xs = sorted(set(round(v, 4) for v in xs))
    ytop = Y(max([zt + fin] + [w['top'] for w in curbs]))
    chain_h(p, ytop + 7.5, ytop + 10.8, xs, f)
    p.dim((xs[0], ytop + 7.5), (xs[-1], ytop + 7.5), ((xs[0] + xs[-1]) / 2, ytop + 18.8), text=f'{(xs[-1] - xs[0]) / f:.2f}')
    zl = [zt + fin, zt, zs_, base['top'] if base else 0.0]
    if base: zl += [base['top'] - base['t']] + ([base['top'] - base['t'] - base['lean']] if base.get('lean') else []) + ([zbot] if base.get('sand') else [])
    chain_v(p, X0 - 2.0, X0 - 36.0, zl, Y, f)
    xrd = xr + 24.3
    if curbs:
        ct = max(w['top'] for w in curbs)
        chain_v(p, xr + 1.5, xrd, [ct, zt + fin, 0.0], Y, f, side=1)
        p.T('(หรือ VARIES ตามทางลาด)', (xrd + 4.8, (Y(zt + fin) + G) / 2 + 2.0), align='BOTTOM_LEFT', color=2)
    title(p, *RAMP['title'], 'แบบขยายทางลาด (RAMP)', '1 : 10')
    return info


def hook180(cl, w):
    """ต่อขอ 180° ขึ้นด้านบนที่สองปลายเส้นนอน (ต้นฉบับ: ขอวนขึ้นแล้วหางกลับเข้าใน)"""
    a, b = cl[0], cl[-1]; R = w
    def hk(p, out):
        c = (p[0], p[1] + R)
        arc = [(c[0] + out * R * math.sin(t * math.pi / 8), c[1] - R * math.cos(t * math.pi / 8)) for t in range(9)]
        return arc + [(p[0] - out * 2.5 * R, p[1] + 2 * R)]
    out = 1 if b[0] > a[0] else -1
    return list(reversed(hk(a, -out))) + cl[1:-1] + hk(b, out)


def _wm(s):
    """'WM-4@0.20' → (4, 0.20)"""
    import re
    r = re.match(r'WM-?(\d+(?:\.\d+)?)@(\d+(?:\.\d+)?)', str(s))
    return (float(r.group(1)), float(r.group(2))) if r else (4.0, 0.2)


def _spacing(rb, lbl):
    import re
    r = re.search(r'@\s*(\d+\.\d+)', lbl or ''); return float(r.group(1)) if r else 0.2


def _ramp_bars(rb, xc):
    """เหล็กในระนาบ y-z (a.x == b.x) ที่สถานีใกล้ xc → ต่อท่อนที่ปลายชนกันเป็นเส้น [(label, [(x,y,z)…], Ø)]
    · เหล็กตามยาว (ข้ามสถานี) → [(label, (y, z), Ø)]"""
    if not rb: return [], []
    eb = rb.get('extra_bars') or []
    st = sorted({round(e['a'][0], 4) for e in eb if abs(e['a'][0] - e['b'][0]) < 1e-6})
    if not st: return [], []
    x = min(st, key=lambda v: (abs(v - xc), v))
    segs = [e for e in eb if abs(e['a'][0] - x) < 1e-6 and abs(e['b'][0] - x) < 1e-6]
    out = []; used = [False] * len(segs)
    near = lambda p, q: math.dist(p, q) < 1e-4
    for i, e in enumerate(segs):
        if used[i]: continue
        used[i] = True; pts = [tuple(e['a']), tuple(e['b'])]; grow = True
        while grow:
            grow = False
            for j, g in enumerate(segs):
                if used[j] or g['label'] != e['label']: continue
                a_, b_ = tuple(g['a']), tuple(g['b'])
                if near(pts[-1], a_): pts.append(b_)
                elif near(pts[-1], b_): pts.append(a_)
                elif near(pts[0], b_): pts.insert(0, a_)
                elif near(pts[0], a_): pts.insert(0, b_)
                else: continue
                used[j] = True; grow = True
        out.append((e['label'], pts, e['dia']))
    def at_x(e):                                 # ตำแหน่ง (y, z) ที่สถานี x (เหล็กลาดตามทางลาด)
        t = (x - e['a'][0]) / (e['b'][0] - e['a'][0])
        return (e['a'][1] + t * (e['b'][1] - e['a'][1]), e['a'][2] + t * (e['b'][2] - e['a'][2]))
    seen = set(); longs = []
    for e in eb:
        if abs(e['a'][0] - e['b'][0]) > 1e-6 and min(e['a'][0], e['b'][0]) - 1e-6 <= x <= max(e['a'][0], e['b'][0]) + 1e-6:
            q = at_x(e); k_ = (round(q[0], 4), round(q[1], 4))
            if k_ in seen: continue                 # จุดต่อท่อนที่หักพอดีสถานี
            seen.add(k_); longs.append((e['label'], q, e['dia']))
    return out, longs


def _beam_at(m, xy):
    """คานคอดินที่ใกล้จุด (แปลน) → (member, z หลังคาน, section)"""
    nd = {n['id']: n for n in m.get('nodes', [])}; secs = {s['id']: s for s in m.get('sections', [])}; best = None
    for x in m.get('members', []):
        if x.get('type') != 'tie_beam': continue
        a, b = nd[x['i']], nd[x['j']]; d = LineString([(a['x'], a['y']), (b['x'], b['y'])]).distance(Point(xy))
        if best is None or d < best[0]: best = (d, x, max(a['z'], b['z']), secs.get(x['section'], {}))
    return best[1:] if best else None


# ---------------- พื้น GS ----------------
def gs_slabs(m):
    ds = (m.get('design') or {}).get('slabs') or {}
    inn = next((s for s in m.get('slabs', []) if s.get('kind') == 'ground' and (ds.get(s['id']) or {}).get('rebar', {}).get('wire_mesh')
                and not s.get('edge_thicken') and 'ทางลาด' not in (s.get('use') or '') and 'ชานพัก' not in (s.get('use') or '')), None)
    out = next((s for s in m.get('slabs', []) if s.get('kind') == 'ground' and s.get('edge_thicken')), None)
    return inn, out, ds


def beam_in_sec(p, x0, ztop, Y, f, sc, rb):
    b, h = sc.get('b', 0.2), sc.get('h', 0.4); tp = rb.get('top') or [2, 16]; bt = rb.get('bot') or [2, 16]
    return rc_section(p, x0, Y(ztop - h), b, h, f, rb.get('stirrup') or [6, 0.15], [(tp[0], tp[1], 'top'), (bt[0], bt[1], 'bot')])


def gs_inside(p, m, s, ds, btype):
    f = GSI['f']; zt = s['top']; t = s['t']; sd = s.get('sand') or 0
    Y = lambda z: GSI['top'] + (z - zt) * f
    sc, rb, _ = btype; bw = sc.get('b', 0.2) * f; h = sc.get('h', 0.4)
    xl = GSI['lb']; xs0 = xl + bw + JOINT * f; xs1 = xs0 + GSI['slab_w'] * f; xr = xs1 + JOINT * f
    beam_in_sec(p, xl, zt, Y, f, sc, rb); beam_in_sec(p, xr, zt, Y, f, sc, rb)
    p.L([(xs0, Y(zt - t)), (xs1, Y(zt - t)), (xs1, Y(zt)), (xs0, Y(zt))], 'S-SLAB', close=True, color=CONC, linetype='Continuous')
    for xa, xb in ((xl + bw, xs0), (xs1, xr)): p.L([(xa, Y(zt - t)), (xa, Y(zt)), (xb, Y(zt)), (xb, Y(zt - t))], 'S-FNDN', color=8)
    zb = zt - t
    if sd:
        pts = [(xl + bw, Y(zb - sd)), (xr, Y(zb - sd)), (xr, Y(zb)), (xl + bw, Y(zb))]
        p.L(pts, 'S-FNDN', close=True, color=8); sand(p, pts)
        p.T(f'ทรายหยาบบดอัดแน่น หนา {sd * 100:g} ซม.', ((xs0 + xs1) / 2, Y(zb - sd / 2)), h=2.5, align='MIDDLE_CENTER', color=LEAD)
    yb_ = Y(zt - h)
    soil(p, [(xl + bw, yb_), (xr, yb_), (xr, Y(zb - sd)), (xl + bw, Y(zb - sd))])
    p.L([(xl + bw, yb_), (xr, yb_)], 'S-FNDN', color=8)
    p.T('ดินถมบดอัดแน่น', ((xs0 + xs1) / 2, (yb_ + Y(zb - sd)) / 2), h=2.5, align='MIDDLE_CENTER', color=LEAD)
    # wire mesh: ลึก 0.05 จากผิว (ต้นฉบับ)
    dw, sp = _wm((ds.get(s['id']) or {}).get('rebar', {}).get('wire_mesh'))
    zm = zt - 0.05; xa, xb = xs0 + 0.035 * f, xs1 - 0.035 * f
    n = int(round((xb - xa) / (sp * f))) ; dots = [(xa + i * (xb - xa) / max(n, 1), Y(zm) - W(dw, f)) for i in range(n + 1)]
    layered(p, [(unary_union([bar([(xa, Y(zm)), (xb, Y(zm))], dw, f)] + [dotg(q, dw, f) for q in dots]), FD.REBAR_COL)])
    q = dots[2] if len(dots) > 2 else dots[0]
    p.circle(q, 1.75, layer='S-ANNO-TEXT', color=LEAD)
    e = (q[0] + 5.0, Y(zt) + 11.9); p.L([(q[0] + 0.55, q[1] + 1.66), e, (e[0] + 8.0, e[1])], 'S-ANNO-TEXT', color=LEAD)
    p.T(f'WIRE MESH Ø{dw:g}mm.@{sp:.2f} m.#', (e[0] + 9.0, e[1] + 0.6), align='BOTTOM_LEFT')
    # มิติ: หนา (ซ้าย) · ลึก mesh · ร่อง
    p.dim((xl, Y(zt - t)), (xl, Y(zt)), (xl - 8.2, (Y(zt) + Y(zt - t)) / 2), angle=90, text=f'{t:.2f}')
    short_v(p, xa + 7.0, Y(zt), Y(zm), f'{zt - zm:.2f}')
    joint_dim(p, xl + bw, xs0, Y(zt) + 6.4)
    # หมายเหตุร่อง (ต้นฉบับ: ชี้รอยต่อขวา)
    tip = (xs1 + JOINT * f / 2, Y(zt - t / 2)); e = (tip[0] - 7.9, yb_ - 7.0)   # บรรทัดบนพ้นขอบล่างลายดิน
    p.L([tip, e, (e[0] - 8.0, e[1])], 'S-ANNO-TEXT', color=LEAD); p.arrow(tip, (tip[0] - 0.8, tip[1] - 2.4), solid=False)
    tx = e[0] - 9.0
    p.T('เซาะร่องกว้าง 1-2.5 ซม.', (tx, e[1] + 0.8), align='BOTTOM_RIGHT'); p.T('ยาแนววัสดุกันซึมและยืดหยุ่น', (tx, e[1] - 4.4), align='BOTTOM_RIGHT')
    title(p, *GSI['title'], 'แบบขยายพื้น GS (ภายใน)', '1 : 15')


def gs_outside(p, m, s, ds):
    f = GSO['f']; zt = s['top']; t = s['t']; sd = s.get('sand') or 0; et = s['edge_thicken']
    Y = lambda z: GSO['top'] + (z - zt) * f
    pg = Polygon(s['polygon']); cx, cy = pg.centroid.x, pg.centroid.y
    # คานที่ชิดด้านใน (ฝั่งตรงข้ามขอบพับ) — หาคานคอดินใกล้ศูนย์พื้นที่สุดที่หลังสูงกว่าพื้น
    bm = _beam_at(m, (cx, pg.bounds[3]))
    gb, zbt, sc = bm if bm else (None, zt + 0.15, {'b': 0.2, 'h': 0.4})
    rbb = ((m.get('design') or {}).get('members') or {}).get(gb['id'], {}).get('rebar', {}) if gb else {}
    x0 = GSO['x0']; xs1 = x0 + GSO['slab_w'] * f; xb = xs1 + JOINT * f
    beam_in_sec(p, xb, zbt, Y, f, sc, rbb)
    zb = zt - t; d = et.get('d', 0.12); wt, wb = et.get('w_top', 0.2) * f, et.get('w_bot', 0.1) * f
    outline = [(x0, Y(zt)), (xs1, Y(zt)), (xs1, Y(zb)), (x0 + wt, Y(zb)), (x0 + wb, Y(zb - d)), (x0, Y(zb - d))]
    p.L(outline, 'S-SLAB', close=True, color=CONC, linetype='Continuous')
    p.L([(xs1, Y(zt)), (xs1, Y(zb))], 'S-FNDN', color=8)
    if sd:
        pts = [(x0 + wt, Y(zb)), (xb, Y(zb)), (xb, Y(zb - sd)), (x0 + wt + (wb - wt) * sd / d if sd < d else x0 + wb, Y(zb - sd))]
        sand(p, pts); p.L(pts[1:], 'S-FNDN', color=8)
        xm_ = x0 + wt + (wb - wt) * min(sd / 2, d) / d
        p.T(f'ทรายหยาบบดอัดแน่น หนา {sd * 100:g} ซม.', ((xm_ + xb) / 2, Y(zb - sd / 2)), h=2.0, align='MIDDLE_CENTER', color=LEAD)
    ybot = Y(zbt - sc.get('h', 0.4))
    zsb = min(zb - sd, zb - d)
    ysoil = min(ybot, Y(zsb) - 9.0)
    soil(p, [(x0, Y(zb - d)), (x0 + wb, Y(zb - d)), (x0 + wt + (wb - wt) * min(sd, d) / d, Y(zb - min(sd, d))), (xb, Y(zb - sd)), (xb, ysoil), (x0, ysoil)])
    p.T('ดินถมบดอัดแน่น', ((x0 + xb) / 2 + 3.0, (ysoil + Y(zsb)) / 2), h=2.5, align='MIDDLE_CENTER', color=LEAD)
    # เหล็ก: ชั้นเดียว ระยะหุ้มบน 0.04 · งอลงในขอบพับยาว L (ต้นฉบับ)
    rb = (ds.get(s['id']) or {}).get('rebar') or {}; me = rb.get('mesh') or [6, 0.25, 1]; dm_, sp = me[0], me[1]
    L = ((rb.get('bend') or {}).get('L') or 0.0)
    zr = zt - 0.04; xa = x0 + COVER * f + W(dm_, f) / 2; xe = xs1 - COVER * f
    cl = ([(xa, Y(zr - L))] if L else []) + [(xa, Y(zr)), (xe, Y(zr))]
    w_ = W(dm_, f); dots = []; xq = xa + w_                 # เหล็กขนานขอบ @sp เริ่มที่มุมงอ (ตามที่โมเดลนับ floor(W/@)+1 เส้น — Earth 21 ธ.ค.)
    while xq <= xe - w_ / 2 + 1e-6: dots.append((xq, Y(zr) - w_)); xq += sp * f
    if L and (rb.get('bend') or {}).get('edge_bars'):         # เหล็กตามยาวขอบที่ปลายล่างขางอ (ต้นฉบับ)
        dots.append((xa + w_, Y(zr - L) + w_))
    layered(p, [(unary_union([dotg(q, dm_, f) for q in dots]), FD.REBAR_COL), (bar(cl, dm_, f), FD.REBAR_COL)])
    q = dots[len(dots) // 2 - 1] if len(dots) > 2 else (xa, Y(zr))
    p.circle(q, 1.75, layer='S-ANNO-TEXT', color=LEAD)
    e = (q[0] - 4.1, Y(zt) + 9.45); p.L([(q[0] - 0.55, q[1] + 1.66), e, (e[0] - 8.0, e[1])], 'S-ANNO-TEXT', color=LEAD)
    p.T(fmt_st(dm_, sp), (e[0] - 9.0, e[1] + 0.6), align='BOTTOM_RIGHT')
    # มิติ ซ้าย: หนา + ขอบพับ
    chain_v(p, x0 - 1.5, x0 - 12.5, [zt, zb, zb - d], Y, f)
    joint_dim(p, xs1, xb, Y(zbt) + 6.4, tx_dir=-1)
    tip = (xs1 + JOINT * f / 2, Y(zb) + 1.0); e = (tip[0], min(ybot, ysoil) - 5.0)
    p.L([tip, e, (e[0] + 4.0, e[1])], 'S-ANNO-TEXT', color=LEAD); p.arrow(tip, (tip[0], tip[1] - 2.4), solid=False)
    p.T('เซาะร่องกว้าง 1-2.5 ซม.', (e[0] + 5.0, e[1] + 0.8), align='BOTTOM_LEFT'); p.T('ยาแนววัสดุกันซึมและยืดหยุ่น', (e[0] + 5.0, e[1] - 4.4), align='BOTTOM_LEFT')
    title(p, *GSO['title'], 'แบบขยายพื้น GS (ภายนอก)', '1 : 15')


def draw(c):
    p = Pen(c); m = c.m
    FD.REBAR_STYLE = (((m.get('drawing') or {}).get('struct') or {}).get('rebar_style')) or 'outline'
    FD.REBAR_COL = 7 if FD.REBAR_STYLE == 'outline' else 3
    info = {}
    ct = col_types(m)
    if ct:
        name, segs = ct[0]; col_table(p, m, name, segs); info['col_types'] = [n for n, _ in ct]
        if len(ct) > 1: info['warn_cols'] = f'เสา {len(ct)} แบบ — แผ่นนี้วาดแบบแรก ({name})'
    bt = beam_types(m)
    if bt: beam_table(p, m, dict(list(bt.items())[:2])); info['beam_types'] = list(bt)[:2]
    r = ramp_detail(p, m)
    if r is not None: info['ramp'] = True; info.update({k: v for k, v in r.items() if v})
    inn, out, ds = gs_slabs(m)
    if inn and bt: gs_inside(p, m, inn, ds, bt[sorted(bt)[0]]); info['gs_in'] = inn['id']
    if out: gs_outside(p, m, out, ds); info['gs_out'] = out['id']
    return info

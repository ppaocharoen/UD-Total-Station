"""S.3.03 แบบมาตรฐานเสาเอ็น ทับหลัง คานเอ็น (M6 · Earth 21 ธ.ค. 2569: "ลองใส่มาดูก่อน" · ไม่มีในต้นฉบับ ท12)

กติกา = มาตรฐานเสาเอ็น-ทับหลัง A-19 / A-20 (Earth 4 พ.ย. 2569 · สกิล bm-reader-step2 · ตัวสร้างชิ้นในโมเดล tools/reader_notes/th12/step2/build2.py)
1. รูปด้านผนังตัวอย่าง 1:50 (ไม่ใช่ผนังจริง): เสาเอ็นปลายผนัง/ข้างช่องเปิด/ห่างไม่เกิน 2.00 · ทับหลังและคานเอ็นใต้ช่องยาวตลอดผนัง ·
   คานเอ็นกลางความสูง (ผนังสูง ≥ 3.00) · คานเอ็นยอดผนัง · เหล็กกันร้าว RB9 ยาว 0.40 ที่มุมช่อง
2. รูปขยายการยึดเสาเอ็น 1:20: ฝังในคานคอดิน/คานเอ็นยอดผนัง (งอฉาก) · หนวดกุ้ง RB6 ยาว 0.30 · ปลอก RB9 @0.20
3. หน้าตัด 1:5 ต่อชนิดหน้าตัด+จำนวนเหล็กในโมเดล (เสาเอ็นในแปลน มีผนังสองข้าง · ทับหลัง/คานเอ็นมีผนังบน-ล่าง) · 2 เส้น = ปลอกลูกโซ่ (วงรีรอบเหล็ก) · 4 เส้น = ปลอกสี่เหลี่ยม
4. คานเอ็นใต้เคาน์เตอร์ (LC) 1:10: ตัดผ่านผนังใต้แผ่นเคาน์เตอร์ที่ทะลุผนัง (finishes counter thru · ระดับตามโมเดล)
5. ตารางชนิด (รหัสนำหน้า id ในโมเดล) ขนาด เหล็ก จำนวน ยาวรวม

เหล็กเสาเอ็น/ทับหลังอยู่ในหมายเหตุสมาชิก (โมเดลไม่มีสเปกใน design · คิดปริมาณเป็นเมตร) · ระยะหุ้มส่วนที่ไม่ติดดิน = drawing.struct.s101.cover.other (S.1.01)
พิกัดบนแผ่น = มม. จากมุมล่างซ้ายกรอบ (กรอบ 1:20 · Pen ของ fdetail)
"""
import math, re
from collections import Counter, defaultdict
from shapely.geometry import LineString, Point, box
from shapely.ops import unary_union
from common.core import wrap, wipeout
from . import fdetail as FD
from .fdetail import Pen, bar, dotg, layered, title, MIN_W
from .sdetail import hatch, chain_h, chain_v, break_h, break_v, fmt_st, rc_section
from . import sdetail as SD

NAMES = {'ST': 'เสาเอ็น', 'SA': 'เสาเอ็นข้างช่องเปิด', 'SE': 'เสาเอ็นปลายผนัง', 'SM': 'เสาเอ็นกลางผนัง',
         'LT': 'ทับหลัง', 'LD': 'ทับหลังหัวประตู', 'LS': 'คานเอ็นใต้ช่องเปิด', 'LH': 'คานเอ็นกลางความสูง',
         'LW': 'คานเอ็นยอดผนัง', 'LC': 'คานเอ็นใต้เคาน์เตอร์'}
ORDER = list(NAMES)
LEAD = 1
TXT = 2                      # สีข้อความ (ตาม S.3.01/S.3.02)
CONC_C = 3                   # ขอบคอนกรีตที่ถูกตัด
WALL_C = 2                   # ขอบผนังก่อ
STD = dict(spacing=2.00, long_wall=3.00, high_wall=3.00, whisker=(6, 0.30, 0.40, 0.50), crack=(9, 0.40))

# ---- ตำแหน่งบนแผ่น (มม.) ----
ELEV = dict(x0=60.0, gb_top=186.0, f=20.0, title=(44.0, 160.0))
CONN = dict(x0=64.0, y_gb=74.0, f=50.0, title=(44.0, 38.99))
NOTE = dict(x=134.0, top=140.0, w=68.0)
SECT = dict(y=243.0, f=200.0, x0=214.0, gap=4.0, stub=0.04, title=(214.0, 198.0))
LCD = dict(cx=232.0, z0=0.55, z1=1.10, y0=128.0, f=100.0, title=(214.0, 116.0))
TABLE = dict(x=(216.0, 230.0, 268.0, 286.0, 335.0, 352.0, 372.0), top=100.0, row=5.6)


def _len(nd, x): i, j = nd[x['i']], nd[x['j']]; return math.dist((i['x'], i['y'], i['z']), (j['x'], j['y'], j['z']))


def _rebar(note):
    a = re.search(r'(\d+)-RB ?(\d+)', note or ''); b = re.search(r'RB ?(\d+) ?@ ?([0-9.]+)', note or '')
    return (int(a.group(1)), int(a.group(2)), int(b.group(1)), float(b.group(2))) if a and b else None


def groups(m):
    """[(prefix, ชื่อ, หน้าตัด dict, (n, Ø, Øปลอก, @), จำนวน, ยาวรวม, ตั้ง?)] เรียงตาม ORDER — เหล็กจากหมายเหตุ (ไม่มี → เหล็กที่พบมากสุดของหน้าตัดเดียวกัน)"""
    nd = {n['id']: n for n in m.get('nodes', [])}; secs = {s['id']: s for s in m.get('sections', [])}
    mem = [x for x in m.get('members', []) if x['type'] in ('stiffener', 'lintel')]
    by_sec = defaultdict(Counter)
    for x in mem:
        r = _rebar(x.get('note'))
        if r: by_sec[x['section']][r] += 1
    g = defaultdict(list)
    for x in mem:
        pre = re.match(r'^([A-Z]+)', x['id']).group(1)
        g[(pre, x['section'])].append(x)
    out = []
    for (pre, sid), xs in g.items():
        rs = Counter(r for r in (_rebar(x.get('note')) for x in xs) if r)
        r = rs.most_common(1)[0][0] if rs else (by_sec[sid].most_common(1)[0][0] if by_sec[sid] else None)
        name = NAMES.get(pre) or xs[0].get('mark') or pre
        out.append(dict(pre=pre, name=name, sec=secs.get(sid, {}), rb=r, n=len(xs), L=sum(_len(nd, x) for x in xs),
                        vert=xs[0]['type'] == 'stiffener', ids=[x['id'] for x in xs]))
    return sorted(out, key=lambda d: (ORDER.index(d['pre']) if d['pre'] in ORDER else 99, d['sec'].get('b', 0) * d['sec'].get('h', 0)))


def _lbl(rb, short=False):
    n, d, sd, ss = rb
    return (f'{n}-RB {d}mm.', fmt_st(sd, ss))


def _note_lines(p, x, y, lines, h=2.0, pitch=3.4, color=TXT, width=None):
    for ln in lines:
        for w_ in (wrap(ln, h, width) if width else [ln]):
            p.T(w_, (x, y), h=h, align='BOTTOM_LEFT', color=color); y -= pitch
    return y


def _leader(p, tip, elbow, tx, text, left=False):
    p.L([tip, elbow, (tx + (1.0 if left else -1.0), elbow[1])], 'S-ANNO-TEXT', color=LEAD)
    p.T(text, (tx, elbow[1] + 0.6), align='BOTTOM_RIGHT' if left else 'BOTTOM_LEFT', color=TXT)


# ---------------- 1. รูปด้านผนังตัวอย่าง ----------------
def elevation(p, rb):
    E = ELEV; f = E['f']; x0, yb = E['x0'], E['gb_top']
    X = lambda u: x0 + u * f; Y = lambda z: yb + z * f
    L, H, tb = 7.00, 3.20, 0.10
    door = (0.80, 1.70, 0.0, 2.10); win = (3.40, 4.60, 0.90, 2.10)
    st = [(0.0, 0.10), (0.70, 0.80), (1.70, 1.80), (3.30, 3.40), (4.60, 4.70), (5.75, 5.85), (6.90, 7.00)]
    rc = [box(X(a), Y(0), X(b), Y(H)) for a, b in st]
    rc.append(box(X(0), Y(H - tb), X(L), Y(H)))                               # คานเอ็นยอดผนัง
    rc.append(box(X(0), Y(2.10), X(L), Y(2.10 + tb)))                        # ทับหลังยาวตลอดผนัง (หัวประตู = หัวหน้าต่าง)
    for a, b in ((0.0, door[0]), (door[1], L)): rc.append(box(X(a), Y(0.90 - tb), X(b), Y(0.90)))   # คานเอ็นใต้ช่อง (เว้นช่องประตู)
    for a, b in ((0.0, door[0]), (door[1], win[0]), (win[1], L)): rc.append(box(X(a), Y(1.55), X(b), Y(1.65)))   # กลางความสูง (เว้นช่องเปิด)
    holes = [box(X(o[0]), Y(o[2]), X(o[1]), Y(o[3])) for o in (door, win)]
    rcu = unary_union(rc).difference(unary_union(holes))
    # คานคอดิน
    gb = [(X(-0.10), Y(-0.40)), (X(L + 0.10), Y(-0.40)), (X(L + 0.10), Y(0)), (X(-0.10), Y(0))]
    p.L(gb, 'S-BEAM', close=True, color=7)
    wall = box(X(0), Y(0), X(L), Y(H)).difference(unary_union(holes))
    p.poly(wall, 'S-WALL', color=WALL_C)
    for q in getattr(rcu, 'geoms', [rcu]):
        pts = list(q.exterior.coords)[:-1]
        hatch(p, [pts] + [list(r.coords)[:-1] for r in q.interiors], 'ANSI31', 8, 0.9 * p.k)
    p.poly(rcu, 'S-BEAM', color=7)
    # ประตู/หน้าต่าง (เส้นบาง + กากบาทหน้าต่าง)
    for o, nm in ((door, 'ช่องประตู'), (win, 'ช่องหน้าต่าง')):
        p.L([(X(o[0]), Y(o[2])), (X(o[1]), Y(o[2])), (X(o[1]), Y(o[3])), (X(o[0]), Y(o[3]))], 'S-WALL', close=True, color=8)
        p.L([(X(o[0]), Y(o[2])), (X(o[1]), Y(o[3]))], 'S-WALL', color=8, linetype='HIDDEN2', ltscale=3 * p.k)
        p.L([(X(o[1]), Y(o[2])), (X(o[0]), Y(o[3]))], 'S-WALL', color=8, linetype='HIDDEN2', ltscale=3 * p.k)
        wx = (X(o[0]) + X(o[1])) / 2; wy = (Y(o[2]) + Y(o[3])) / 2
        from common.core import text_w as _tw
        wipeout(p.c.msp, [p.P(wx - _tw(nm, 1.9) / 2 - 0.6, wy - 1.6), p.P(wx + _tw(nm, 1.9) / 2 + 0.6, wy - 1.6), p.P(wx + _tw(nm, 1.9) / 2 + 0.6, wy + 1.6), p.P(wx - _tw(nm, 1.9) / 2 - 0.6, wy + 1.6)], 'S-ANNO-TEXT')
        p.T(nm, (wx, wy), h=1.9, align='MIDDLE_CENTER', color=TXT)
    # เหล็กกันร้าว RB9 ยาว 0.40 เฉียง 45° ออกจากมุมช่อง
    cl = STD['crack'][1] * f / math.sqrt(2); cr = []
    for o in (door, win):
        corners = [(o[0], o[3], -1, 1), (o[1], o[3], 1, 1)] + ([(o[0], o[2], -1, -1), (o[1], o[2], 1, -1)] if o[2] > 0 else [])
        for u, z, sx, sy in corners:
            a = (X(u) + sx * 0.8, Y(z) + sy * 0.8); b = (a[0] + sx * cl, a[1] + sy * cl)
            p.L([a, b], 'S-REBR', color=3); cr.append((a, b))
    # ป้าย
    lab_y = Y(H) + 6.0; lx = X(-0.6)
    _leader(p, (X(0.05), Y(2.70)), (lx, Y(2.70)), lx - 1.0, 'เสาเอ็นปลายผนัง', left=True)
    _leader(p, (X(0.40), Y(2.15)), (lx, Y(2.15) + 0.5), lx - 1.0, 'ทับหลัง ยาวตลอดผนัง', left=True)
    _leader(p, (X(0.40), Y(1.60)), (lx, Y(1.60) + 1.0), lx - 1.0, 'คานเอ็นกลางความสูง', left=True)
    p.T('(ผนังสูงตั้งแต่ 3.00 ม.)', (lx - 1.0, Y(1.60) + 1.0 - 2.8), align='BOTTOM_RIGHT', color=TXT)
    _leader(p, (X(0.40), Y(0.85)), (lx, Y(0.85) - 1.0), lx - 1.0, 'คานเอ็นใต้ช่องเปิด', left=True)
    _leader(p, (X(0.75), Y(0.35)), (lx, Y(0.35) - 4.0), lx - 1.0, 'เสาเอ็นข้างช่องเปิด', left=True)
    _leader(p, (X(-0.05), Y(-0.20)), (lx, Y(-0.20) - 5.5), lx - 1.0, 'คานคอดิน', left=True)
    _leader(p, (X(0.90), Y(H - 0.05)), (X(0.90) + 4, lab_y), X(0.90) + 5.0, 'คานเอ็นยอดผนัง')
    a, b = cr[2]   # มุมบนซ้ายหน้าต่าง
    _leader(p, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), (X(2.45), lab_y + 4.5), X(2.45) + 1.0, f'เหล็กกันร้าว RB {STD["crack"][0]}mm. ยาว {STD["crack"][1]:.2f} m.')
    _leader(p, (X(5.80), Y(2.70)), (X(5.20), lab_y), X(5.20) + 1.0, 'เสาเอ็นกลางผนัง')
    # มิติ: ระยะเสาเอ็นช่วงผนังทึบ (ไม่เกิน 2.00) · ความสูงด้านขวา
    yd = Y(-0.40) - 6.0
    for a_, b_ in ((4.65, 5.80), (5.80, 6.95)):
        p.dim((X(a_), Y(-0.40)), (X(b_), Y(-0.40)), ((X(a_) + X(b_)) / 2, yd), text='≤ 2.00'.replace('≤ ', 'ไม่เกิน '))
    chain_v(p, X(L), X(L) + 6.0, [H, 2.20, 0.90, 0.0], Y, f, side=1)
    return None


# ---------------- 2. รูปขยายการยึดเสาเอ็น ----------------
def connection(p, rb, gb_rb, cover):
    C = CONN; f = C['f']; n, d, sd, ss = rb; xc = C['x0'] + 0.60 * f
    z_cut0, z_cut1 = 0.60, 2.70   # ช่วงที่ตัดทิ้ง (เส้นหยัก)
    def Y(z):
        if z <= z_cut0: return C['y_gb'] + z * f
        if z >= z_cut1: return C['y_gb'] + z_cut0 * f + 6.0 + (z - z_cut1) * f
        return None
    H, tb, gh = 3.20, 0.10, 0.40
    xl, xr = C['x0'], C['x0'] + 1.20 * f
    # คานคอดิน + ผนัง + เสาเอ็น + คานเอ็นยอด (เส้นขอบ)
    p.L([(xl - 3, Y(0) - gh * f), (xr + 3, Y(0) - gh * f), (xr + 3, Y(0)), (xl - 3, Y(0))], 'S-BEAM', close=True, color=CONC_C)
    yb0, yb1 = Y(z_cut0), Y(z_cut1)
    for xa, xb in ((xl, xc - 0.05 * f), (xc + 0.05 * f, xr)):
        p.L([(xa, Y(0)), (xa, yb0)], 'S-WALL', color=WALL_C) if xa == xl else None
        p.L([(xb, Y(0)), (xb, yb0)], 'S-WALL', color=WALL_C) if xb == xr else None
    p.L([(xc - 0.05 * f, Y(0)), (xc - 0.05 * f, yb0)], 'S-BEAM', color=CONC_C); p.L([(xc + 0.05 * f, Y(0)), (xc + 0.05 * f, yb0)], 'S-BEAM', color=CONC_C)
    p.L([(xc - 0.05 * f, yb1), (xc - 0.05 * f, Y(H - tb))], 'S-BEAM', color=CONC_C); p.L([(xc + 0.05 * f, yb1), (xc + 0.05 * f, Y(H - tb))], 'S-BEAM', color=CONC_C)
    p.L([(xl, Y(H)), (xr, Y(H)), (xr, Y(H - tb)), (xl, Y(H - tb))], 'S-BEAM', close=True, color=CONC_C)
    for x_ in (xl, xr): p.L([(x_, yb1), (x_, Y(H - tb))], 'S-WALL', color=WALL_C)
    break_h(p, yb0, xl - 3, xr + 3, xc - 0.30 * f); break_h(p, yb1, xl - 3, xr + 3, xc - 0.30 * f)
    p.L([(xl, Y(0)), (xl, yb0)], 'S-WALL', color=WALL_C); p.L([(xr, Y(0)), (xr, yb0)], 'S-WALL', color=WALL_C)
    # เหล็กเสาเอ็น 2 เส้น (มองตามแนวผนัง เห็นทั้งสองเส้น) — ฝังลงคานคอดินงอฉากที่ระดับเหล็กล่างคาน · บนงอฉากในคานเอ็นยอดผนัง
    a = (cover + sd / 1000 + d / 2000) * f; xs = (xc - 0.05 * f + a, xc + 0.05 * f - a)
    zb = -gh + cover + 0.016 + d / 2000; zt = H - cover - sd / 1000 - d / 2000
    hook = 0.10 * f; items = []
    for i, x_ in enumerate(xs):
        sx = -1 if i == 0 else 1
        lo = [(x_ + sx * hook, Y(zb)), (x_, Y(zb)), (x_, yb0 + 1.0)]
        hi = [(x_, yb1 - 1.0), (x_, Y(zt)), (x_ + sx * hook * 1.5, Y(zt))]
        items += [bar(lo, d, f), bar(hi, d, f)]
    # ปลอก RB9 @0.20 (มองข้าง = เส้นนอน)
    ties = []
    z = 0.10
    while z < H - tb - 0.05:
        if Y(z) is not None: ties.append(bar([(xc - 0.05 * f + cover * f, Y(z)), (xc + 0.05 * f - cover * f, Y(z))], sd, f))
        z = round(z + ss, 3)
    # หนวดกุ้ง RB6 ยาว 0.30 @0.50 สองข้าง
    wd, wl, _, ws = STD['whisker']; wh = []
    z = 0.25
    while z < H - tb - 0.1:
        if Y(z) is not None:
            wh.append(bar([(xc - 0.05 * f - wl * f, Y(z)), (xc + 0.05 * f + wl * f, Y(z))], wd, f))
        z = round(z + ws, 3)
    # เหล็กคานคอดิน (บน/ล่าง เส้นยาว) + คานเอ็นยอด 2 เส้น (เห็นเป็นเส้นเดียวซ้อน)
    gd = (gb_rb or {}).get('top', [2, 16])[1]
    gbar = [bar([(xl - 3, Y(0) - (cover + 0.006 + gd / 2000) * f), (xr + 3, Y(0) - (cover + 0.006 + gd / 2000) * f)], gd, f),
            bar([(xl - 3, Y(-gh) + (cover + 0.006 + gd / 2000) * f), (xr + 3, Y(-gh) + (cover + 0.006 + gd / 2000) * f)], gd, f)]
    tbar = [bar([(xl, Y(H) - 0.05 * f), (xr, Y(H) - 0.05 * f)], d, f)]
    layered(p, [(unary_union(items), FD.REBAR_COL), (unary_union(ties), FD.REBAR_COL), (unary_union(wh), FD.REBAR_COL),
                (unary_union(tbar), FD.REBAR_COL), (unary_union(gbar), 8)])
    # ป้าย (ซ้ายทั้งหมด — ขวาเป็นหมายเหตุ)
    tx = xl - 8.0; ex = xl - 6.0
    _leader(p, (xl + 4, Y(H - 0.05)), (ex, Y(H) + 4), tx, f'คานเอ็นยอดผนัง {n}-RB {d}mm.', left=True)
    _leader(p, (xs[0] - hook, Y(zt)), (ex, Y(H) - 3), tx, 'ฝังในคานเอ็นยอดผนัง งอฉาก', left=True)
    _leader(p, (xs[0], Y(z_cut1 + 0.15)), (ex, Y(z_cut1 + 0.15)), tx, f'เสาเอ็น {n}-RB {d}mm.', left=True)
    _leader(p, (xs[0], Y(0.50)), (ex, Y(0.50)), tx, fmt_st(sd, ss), left=True)
    _leader(p, (xc - 0.05 * f - wl * f * 0.6, Y(0.25)), (ex, Y(0.25)), tx, f'หนวดกุ้ง RB {wd}mm. ยาว {wl:.2f} m.', left=True)
    p.T('(ระยะห่างดูหมายเหตุข้อ 6)', (tx, Y(0.25) - 2.8), align='BOTTOM_RIGHT', color=TXT)
    _leader(p, (xs[0] - hook / 2, Y(zb)), (ex, Y(-0.22)), tx, 'ฝังในคานคอดิน งอฉาก', left=True)
    _leader(p, (xl - 1.5, Y(-0.10)), (ex, Y(-0.05)), tx, 'คานคอดิน ดูแบบขยาย S.3.02', left=True)
    return dict(xs=xs)


# ---------------- 3. หน้าตัด ----------------
def chain_section(p, cx, cy, along, thick, n, d, sd, ss, f, cover, vertical, sides=(-1, 1), stub=0.04):
    """หน้าตัด 1 ชิ้น · vertical = เสาเอ็นในแปลน (along = แนวผนัง แนวนอน · ผนังต่อซ้าย/ขวาตาม sides)
    ไม่ vertical = ทับหลัง/คานเอ็นในรูปตัด (thick แนวนอน · along แนวตั้ง · ผนังต่อบน/ล่างตาม sides — ว่าง = ไม่มี)
    2 เส้น = ปลอกลูกโซ่ (วงรีรอบเหล็กตามด้านยาว) · 4 เส้น = ปลอกสี่เหลี่ยม (sdetail.rc_section)"""
    W_, H_ = (along * f, thick * f) if vertical else (thick * f, along * f)
    x0, y0 = cx - W_ / 2, cy - H_ / 2; ext = stub * f
    for sg in sides:
        if vertical:
            xa = x0 if sg < 0 else x0 + W_; xb = xa + sg * ext; ya, yb_ = y0, y0 + H_
            p.L([(xa, ya), (xb, ya)], 'S-WALL', color=WALL_C); p.L([(xa, yb_), (xb, yb_)], 'S-WALL', color=WALL_C)
            break_v(p, xb, ya - 1.0, yb_ + 1.0, cy)
        else:
            ya = y0 if sg < 0 else y0 + H_; yb_ = ya + sg * ext
            p.L([(x0, ya), (x0, yb_)], 'S-WALL', color=WALL_C); p.L([(x0 + W_, ya), (x0 + W_, yb_)], 'S-WALL', color=WALL_C)
            break_h(p, yb_, x0 - 1.0, x0 + W_ + 1.0, cx)
    if n >= 4:
        old = SD.COVER; SD.COVER = cover
        rc_section(p, x0, y0, W_ / f, H_ / f, f, (sd, ss), [(n, d, 'ring')]); SD.COVER = old
        return dict(x0=x0, y0=y0, W=W_, H=H_)
    p.L([(x0, y0), (x0 + W_, y0), (x0 + W_, y0 + H_), (x0, y0 + H_)], 'S-BEAM', close=True, color=CONC_C)
    ws, wm = max(sd / 1000 * f, MIN_W), max(d / 1000 * f, MIN_W)
    a = cover * f + ws + wm / 2                  # ศูนย์เหล็กห่างผิวตามด้านยาว
    if W_ >= H_: c1, c2 = (x0 + a, cy), (x0 + W_ - a, cy)
    else: c1, c2 = (cx, y0 + a), (cx, y0 + H_ - a)
    rc_ = wm / 2 + ws / 2; seg = LineString([c1, c2])
    tie = seg.buffer(rc_ + ws / 2, resolution=12).difference(seg.buffer(rc_ - ws / 2, resolution=12))
    layered(p, [(unary_union([dotg(c1, d, f), dotg(c2, d, f)]), FD.REBAR_COL), (tie, FD.REBAR_COL)])
    return dict(x0=x0, y0=y0, W=W_, H=H_)


def sections(p, gs, cover):
    """หน้าตัดต่อชนิด (ขนาด + เหล็ก + ตั้ง/นอน) เรียงซ้าย→ขวา: เสาเอ็นในแปลน (ผนังสองข้าง · 4 เส้น = ปลายผนังหนา ผนังข้างเดียว) · ทับหลัง/คานเอ็น (ผนังบน/ล่าง)"""
    S = SECT; f = S['f']; ext = S['stub'] * f; x = S['x0']; kinds = []
    for g in gs:
        if not g['rb']: continue
        key = (g['sec'].get('b'), g['sec'].get('h'), g['rb'], g['vert'])
        k = next((k_ for k_ in kinds if k_[0] == key), None)
        if k: k[1].append(g['pre'])
        else: kinds.append((key, [g['pre']]))
    out = []
    for (b, h, rb, vert), codes in kinds:
        n, d, sd, ss = rb
        if vert:
            end = n >= 4
            along, thick = (min(b, h), max(b, h)) if end else (max(b, h), min(b, h))
            sides = (1,) if end else (-1, 1)
            wd = along * f; lft = 6.0 + (0 if end else ext); rgt = ext + 2.0
        else:
            along, thick, sides = h, b, (-1, 1); wd = thick * f; lft, rgt = 6.0, 2.0
        cx = x + lft + wd / 2
        s = chain_section(p, cx, S['y'], along, thick, n, d, sd, ss, f, cover, vert, sides, S['stub'])
        p.dim((s['x0'], s['y0'] + s['H']), (s['x0'] + s['W'], s['y0'] + s['H']), (cx, s['y0'] + s['H'] + (5.0 if vert else ext + 4.0)), text=f'{s["W"] / f:.2f}')
        xd = s['x0'] - lft + 1.0
        p.dim((s['x0'], s['y0']), (s['x0'], s['y0'] + s['H']), (xd, s['y0'] + s['H'] / 2), angle=90, text=f'{s["H"] / f:.2f}')
        lo = min(s['y0'], S['y'] - (0 if vert else (s['H'] / 2 + ext)))
        _note_lines(p, x + 1.0, lo - 6.0, ['เสาเอ็น' if vert else 'ทับหลัง / คานเอ็น', ' '.join(codes), f'{n}-RB {d}mm.', fmt_st(sd, ss)], h=1.9, pitch=3.0)
        out.append(dict(codes=codes, x=(x, x + lft + wd + rgt)))
        x += lft + wd + rgt + S['gap']
    title(p, *S['title'], 'แบบขยายหน้าตัดเสาเอ็น ทับหลัง คานเอ็น', '1 : 5')
    return out


# ---------------- 4. คานเอ็นใต้เคาน์เตอร์ ----------------
def counter_beam(p, m, g, cover):
    nd = {n['id']: n for n in m.get('nodes', [])}
    mem = [x for x in m.get('members', []) if x['id'] in g['ids']]
    if not mem: return None
    x0_ = min(min(nd[x['i']]['x'], nd[x['j']]['x']) for x in mem); x1_ = max(max(nd[x['i']]['x'], nd[x['j']]['x']) for x in mem)
    zt = nd[mem[0]['i']]['z']; yw = nd[mem[0]['i']]['y']
    wall = next((w for w in m.get('walls', []) if abs(w['path'][0][1] - yw) < 1e-3 and abs(w['path'][1][1] - yw) < 1e-3
                 and min(w['path'][0][0], w['path'][1][0]) <= x0_ + 1e-3 <= max(w['path'][0][0], w['path'][1][0])), None)
    t = (wall or {}).get('t', 0.10)
    ys = []; top = None; tile = 0.0
    for c_ in m.get('finishes', []):
        if c_.get('kind') != 'counter': continue
        for r in c_.get('rects', []) + c_.get('thru', []):
            if r[0] < x1_ - 1e-3 and r[2] > x0_ + 1e-3: ys += [r[1], r[3]]; top = c_.get('z'); tile = c_.get('tile_t', 0.0)
    if not ys or top is None: return None
    D = LCD; f = D['f']; b, h = g['sec'].get('b', 0.10), g['sec'].get('h', 0.10)
    X = lambda y: D['cx'] + (y - yw) * f; Y = lambda z: D['y0'] + (z - D['z0']) * f
    ylo, yhi = max(min(ys), yw - 0.35), min(max(ys), yw + 0.35)
    cut = [y_ for y_, v in ((ylo, min(ys)), (yhi, max(ys))) if abs(y_ - v) > 1e-6]   # ปลายที่ตัดทิ้ง (เส้นหยัก) · ปลายจริง = ขอบแผ่น
    st, sb = top - tile, top - tile - 0.10   # แผ่น คสล. หนา 0.10 (finishes spec) ใต้ผิวแกรนิตโต้
    z_top_w = min((wall or {}).get('top', D['z1']), D['z1'])
    # ผนังล่าง/บน
    for zz in ((D['z0'], zt - h), (top, z_top_w)):
        for s_ in (-1, 1): p.L([(X(yw + s_ * t / 2), Y(zz[0])), (X(yw + s_ * t / 2), Y(zz[1]))], 'S-WALL', color=WALL_C)
    break_h(p, Y(D['z0']), X(yw - t / 2) - 2, X(yw + t / 2) + 2, X(yw)); break_h(p, Y(z_top_w), X(yw - t / 2) - 2, X(yw + t / 2) + 2, X(yw))
    # แผ่นเคาน์เตอร์ (ผิว + แผ่น) ตัดจบด้วยเส้นหยัก
    p.L([(X(ylo), Y(sb)), (X(yhi), Y(sb))], 'S-SLAB', color=CONC_C, linetype='Continuous')
    p.L([(X(ylo), Y(st)), (X(yhi), Y(st))], 'S-SLAB', color=CONC_C, linetype='Continuous')
    p.L([(X(ylo), Y(top)), (X(yhi), Y(top))], 'S-SLAB', color=8, linetype='Continuous')
    for y_ in (ylo, yhi):
        if y_ in cut: break_v(p, X(y_), Y(sb) - 1.0, Y(top) + 1.0, Y((sb + top) / 2))
        else: p.L([(X(y_), Y(sb)), (X(y_), Y(top))], 'S-SLAB', color=CONC_C, linetype='Continuous')
    s = chain_section(p, X(yw), Y(zt - h / 2), h, b, g['rb'][0], g['rb'][1], g['rb'][2], g['rb'][3], f, cover, False, ())
    level = lambda z, txt: (p.L([(X(yhi) + 2, Y(z)), (X(yhi) + 14, Y(z))], 'S-ANNO-SYMB', color=2),
                            p.L([(X(yhi) + 4, Y(z)), (X(yhi) + 3.23, Y(z) + 1.33), (X(yhi) + 4.77, Y(z) + 1.33)], 'S-ANNO-SYMB', close=True, color=3),
                            p.T(txt, (X(yhi) + 6, Y(z) + 0.6), h=1.7, align='BOTTOM_LEFT'))
    level(top, f'+{top:.2f}'); level(zt, f'+{zt:.2f}')
    tx = X(yhi) + 18.0
    _leader(p, (X(yw) + 1.5, Y(zt - h / 2)), (tx - 2, Y(zt - h / 2) - 2), tx, f'คานเอ็นใต้เคาน์เตอร์ {b:.2f}x{h:.2f} m.')
    p.T(f'{g["rb"][0]}-RB {g["rb"][1]}mm.  {fmt_st(g["rb"][2], g["rb"][3])}', (tx, Y(zt - h / 2) - 5.4), align='BOTTOM_LEFT', color=TXT)
    _leader(p, (X(ylo) + 8, Y((sb + st) / 2)), (tx - 2, Y(top) + 6), tx, 'แผ่นเคาน์เตอร์ ค.ส.ล. ดูแบบขยาย A.6.04')
    _leader(p, (X(yw + t / 2), Y(D['z0'] + 0.05)), (tx - 2, Y(D['z0'] + 0.02)), tx, f'ผนังก่อ {wall["id"] if wall else ""}'.strip())
    title(p, *D['title'], 'แบบขยายคานเอ็นใต้เคาน์เตอร์ ' + g['pre'], '1 : 10')
    return dict(x=(x0_, x1_), top=top, zt=zt)


# ---------------- 5. ตาราง ----------------
def table(p, gs):
    T = TABLE; xs = T['x']; rows = [('รหัส', 'ชนิด', 'ขนาด (ม.)', 'เหล็กเสริม', 'จำนวน', 'ยาวรวม (ม.)')]
    for g in gs:
        b, h = g['sec'].get('b', 0), g['sec'].get('h', 0)
        rb = f'{g["rb"][0]}-RB{g["rb"][1]} ปลอก RB{g["rb"][2]}@{g["rb"][3]:.2f}' if g['rb'] else '-'
        rows.append((g['pre'], g['name'], f'{b:.2f}x{h:.2f}', rb, str(g['n']), f'{g["L"]:.2f}'))
    top = T['top']; bot = top - len(rows) * T['row']
    for i in range(len(rows) + 1): p.L([(xs[0], top - i * T['row']), (xs[-1], top - i * T['row'])], 'S-ANNO-TEXT', color=1)
    for x in xs: p.L([(x, top), (x, bot)], 'S-ANNO-TEXT', color=1)
    for i, r in enumerate(rows):
        y = top - (i + 0.5) * T['row']
        for j, txt in enumerate(r):
            p.T(txt, ((xs[j] + xs[j + 1]) / 2, y), h=1.9, align='MIDDLE_CENTER', color=4 if i == 0 else TXT)
    p.T('ตารางเสาเอ็น ทับหลัง คานเอ็น (จำนวนตามโมเดล)', (xs[0], top + 2.5), h=2.4, align='BOTTOM_LEFT', color=4)
    return len(rows) - 1


def draw(c):
    p = Pen(c); m = c.m
    FD.REBAR_STYLE = (((m.get('drawing') or {}).get('struct') or {}).get('rebar_style')) or 'outline'
    FD.REBAR_COL = 7 if FD.REBAR_STYLE == 'outline' else 3
    gs = groups(m)
    if not gs: return None
    cover = ((((m.get('drawing') or {}).get('struct') or {}).get('s101') or {}).get('cover') or {}).get('other', 0.025)
    rb0 = next((g['rb'] for g in gs if g['rb'] and g['rb'][0] == 2), None) or next(g['rb'] for g in gs if g['rb'])
    elevation(p, rb0)
    title(p, *ELEV['title'], 'รูปด้านผนังแสดงตำแหน่งเสาเอ็น ทับหลัง คานเอ็น', '1 : 50')
    gb = next((((m.get('design') or {}).get('members') or {}).get(x['id']) or {} for x in m.get('members', []) if x['type'] == 'tie_beam'), {})
    connection(p, rb0, gb.get('rebar'), cover)
    title(p, *CONN['title'], 'แบบขยายการยึดเสาเอ็น', '1 : 20')
    big = next((g['rb'] for g in gs if g['rb'] and g['rb'][0] >= 4), None)
    notes = [f'1. เสาเอ็น ทับหลัง และคานเอ็น หนาเท่าผนัง เสริมเหล็ก {rb0[0]}-RB {rb0[1]} มม. ปลอกลูกโซ่ RB {rb0[2]} มม. @{rb0[3]:.2f} ม.'
             + (f' ผนังหนาตั้งแต่ 0.20 ม. เสริม {big[0]}-RB {big[1]} มม. ปลอก RB {big[2]} มม. @{big[3]:.2f} ม.' if big else ''),
             '2. ให้มีเสาเอ็นที่ปลายผนังที่ไม่ชนเสา และข้างช่องเปิดทั้งสองข้าง',
             f'3. ผนังยาวตั้งแต่ {STD["long_wall"]:.2f} ม. ให้มีเสาเอ็นห่างกันไม่เกิน {STD["spacing"]:.2f} ม.',
             '4. ทับหลังและคานเอ็นใต้ช่องเปิด ยาวตลอดผนังจากเสาถึงเสา',
             f'5. ทุกผนังก่อให้มีคานเอ็นยอดผนัง ผนังสูงตั้งแต่ {STD["high_wall"]:.2f} ม. ให้มีคานเอ็นกลางความสูงผนัง',
             f'6. หนวดกุ้ง RB {STD["whisker"][0]} มม. ยาว {STD["whisker"][1]:.2f} ม. ฝังในเสาและเสาเอ็น @{STD["whisker"][3]:.2f} ม. (ผนังอิฐ) @{STD["whisker"][2]:.2f} ม. (ผนังบล็อก)',
             f'7. เหล็กกันร้าว RB {STD["crack"][0]} มม. ยาว {STD["crack"][1]:.2f} ม. ที่มุมช่องเปิดทุกมุม',
             '8. ระยะหุ้มคอนกรีตและระยะทาบ ดูรายการประกอบแบบโครงสร้าง S.1.01']
    p.T('หมายเหตุ', (NOTE['x'], NOTE['top']), h=2.4, align='BOTTOM_LEFT', color=4)
    y = NOTE['top'] - 4.0
    for ln in notes:
        ws = wrap(ln, 1.9, NOTE['w'] - 3.0)
        for k, w_ in enumerate(ws):
            p.T(w_, (NOTE['x'] + (0 if k == 0 else 3.0), y), h=1.9, align='BOTTOM_LEFT', color=TXT); y -= 3.6
    secs = sections(p, gs, cover)
    lc = next((g for g in gs if g['pre'] == 'LC' and g['rb']), None)
    lci = counter_beam(p, m, lc, cover) if lc else None
    nrow = table(p, gs)
    return dict(types=[g['pre'] for g in gs], sections=[s['codes'] for s in secs], counter=bool(lci), rows=nrow, notes_bottom=round(y, 1))

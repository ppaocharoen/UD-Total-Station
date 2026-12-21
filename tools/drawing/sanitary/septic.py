"""SN.3.01 แบบขยายถังบำบัดน้ำเสีย (1:20 ตามขนาดจริงของรุ่นที่เลือก) — ต้นฉบับ ท12 SN.3.01 ไม่มีมาตราส่วน

Earth 21 ธ.ค. 2569: ไม่มีบ่อซึม · ตารางรุ่นแรเงาเฉพาะแถวที่เลือก (KS-2000 (S),(F))
- ซ้าย: ตารางขนาดถัง + หมายเหตุ + ขยายพื้นรับน้ำหนักถัง · กลาง/ขวา: PLAN + SECTION
- ค่าจากโมเดล: equipment septic_tank (dims size pit) · พื้นรองถัง/ค.ส.ล.รัดฝา/อิฐรอบปากถัง (slabs walls work 'septic') · เหล็ก design.slabs mesh
- ตาราง: H ih Oh Od A (ช่อง B C D E ของต้นฉบับตัดออก — แบบไม่มีรูปที่อ่านค่าได้: ต้นฉบับเขียนโซ่มิติ C+B+B+C = A แต่ 0.425+0.85+0.85+0.425 ≠ 1.70)
พิกัดบนแผ่น = มม. จากมุมล่างซ้ายกรอบ (Pen ของ structural/fdetail)"""
import re
from shapely.ops import unary_union
from common.core import wrap, text_w
from structural import fdetail as FD
from structural.fdetail import Pen, bar, dotg, layered, TH
from structural.sdetail import hatch, sand, soil, chain_v, leader_l, leader_r, W
from structural.sdetail import hook180

F = 50.0                                        # 1:20 → มม./ม.
HEAD = ['รุ่น', 'H', 'ih', 'Oh', 'Od', 'A']
ROWS = [('KS-1200 (G)', 1300, 1050, 990, 830, 1000), ('KS-1200 (S),(F)', 1670, 1410, 1350, 1210, 1400),
        ('KS-1600 (G)', 1300, 1050, 990, 830, 1000), ('KS-1600 (S),(F)', 1490, 1240, 1180, 1430, 1600),
        ('KS-1800 (G)', 1300, 1050, 990, 830, 1000), ('KS-1800 (S),(F)', 1570, 1310, 1250, 1390, 1650),
        ('KS-2000 (G)', 1400, 1150, 1090, 1000, 1200), ('KS-2000 (S),(F)', 1670, 1410, 1350, 1460, 1700),
        ('KS-3000 (G)', 1470, 1170, 1110, 1090, 1300), ('KS-3000 (S),(F)', 1880, 1600, 1540, 1700, 1900),
        ('KS-4000 (G)', 1670, 1410, 1350, 1210, 1400), ('KS-4000 (S),(F)', 1910, 1650, 1590, 1850, 2090),
        ('KS-5000 (G)', 1490, 1240, 1180, 1430, 1600), ('KS-5000 (S),(F)', 2190, 1930, 1870, 1920, 2170),
        ('KS-6000 (G)', 1670, 1410, 1350, 1460, 1700), ('KS-6000 (S),(F)', 2330, 1990, 1930, 2100, 2300)]
TB = dict(x=8.0, top=262.0, w=(31, 14, 14, 14, 14, 14), h=5.9, hh=7.0)
PLAN_C = (193.0, 172.0)
SEC = dict(cx=326.0, g=230.0)
SLAB = dict(x=30.0, top=78.0)


def tank(m):
    p = m['mep']['plumbing']; e = next((x for x in p.get('equipment', []) if x['kind'] == 'septic_tank'), None)
    if not e: return None
    x, y = e['xyz'][:2]; near = lambda s: abs(sum(q[0] for q in s['polygon']) / len(s['polygon']) - x) < .3 and abs(sum(q[1] for q in s['polygon']) / len(s['polygon']) - y) < .3
    sl = sorted((s for s in m.get('slabs', []) if s.get('work') == 'septic' and near(s)), key=lambda s: s['top'])
    if len(sl) < 2: return None
    cap = sl[2] if len(sl) > 2 else None; sl = sl[:2]           # ค.ส.ล.รัดปากบ่อบนอิฐ (วงแหวน · Earth 21 ธ.ค. 2569)
    wl = next((w for w in m.get('walls', []) if w.get('work') == 'septic' and abs(sum(q[0] for q in w['path']) / len(w['path']) - x) < .3), None)
    ds = (m.get('design') or {}).get('slabs') or {}
    mesh = lambda s: ((ds.get(s['id']) or {}).get('rebar') or {}).get('mesh') or [9, 0.2, 1]
    r = re.search(r'รุ่น\s*(\S+)\s*(\([^ ]*)', e['size']); model = f'{r.group(1)} {r.group(2)}' if r else ''
    row = next((q for q in ROWS if q[0] == model), None)
    H = sl[-1]['top'] - sl[0]['top']; A = (e.get('pit') or {}).get('a', 1.7)
    op = max((max(p_[0] for p_ in o) - min(p_[0] for p_ in o) for o in [q.get('polygon', q) if isinstance(q, dict) else q for q in (sl[-1].get('openings') or sl[-1].get('holes') or [])] if o), default=0.6)
    n = sum(1 for q in p['equipment'] if q['kind'] == 'septic_tank')
    tops = sorted({round(-s['top'], 3) for s in m['slabs'] if s.get('work') == 'septic' and s['t'] <= 0.12})
    return dict(e=e, base=sl[0], ring=sl[-1], cap=cap, wall=wl, mesh_b=mesh(sl[0]), mesh_r=mesh(sl[-1]), model=model, row=row, H=H, A=A, Od=e['dims'][0], op=op, n=n, collar=tops)


def table(p, t):
    x, y = TB['x'], TB['top']; w = TB['w']; X = [x]
    for v in w: X.append(X[-1] + v)
    A_ = dict(layer='S-ANNO-TEXT')
    n = len(ROWS); yb = y - 2 * TB['hh'] - n * TB['h']
    p.L([(X[0], y), (X[-1], y), (X[-1], yb), (X[0], yb)], close=True, color=2, **A_)
    p.T('รุ่น', ((X[0] + X[1]) / 2, y - TB['hh']), align='MIDDLE_CENTER', color=7)
    p.T('ขนาดและระดับต่าง ๆ (มม.)', ((X[1] + X[-1]) / 2, y - TB['hh'] / 2), align='MIDDLE_CENTER', color=7)
    p.L([(X[1], y - TB['hh']), (X[-1], y - TB['hh'])], color=1, **A_)
    for i, h in enumerate(HEAD[1:], 1): p.T(h, ((X[i] + X[i + 1]) / 2, y - 1.5 * TB['hh']), align='MIDDLE_CENTER', color=7)
    y0 = y - 2 * TB['hh']; p.L([(X[0], y0), (X[-1], y0)], color=2, **A_)
    p.L([(X[1], y), (X[1], yb)], color=1, **A_)
    for i in range(2, len(X) - 1): p.L([(X[i], y - TB['hh']), (X[i], yb)], color=8, **A_)
    for r, q in enumerate(ROWS):
        ya = y0 - r * TB['h']; cy = ya - TB['h'] / 2
        if r and r % 2 == 0: p.L([(X[0], ya), (X[-1], ya)], color=1, **A_)
        sel = q is t['row']
        if sel:
            hatch(p, [(X[0], ya), (X[-1], ya), (X[-1], ya - TB['h']), (X[0], ya - TB['h'])], 'ANSI31', 252, 1.4 * p.k, layer='S-CONC-HATC')
            p.L([(X[0], ya), (X[-1], ya), (X[-1], ya - TB['h']), (X[0], ya - TB['h'])], close=True, color=3, **A_)
            ax = X[-1]; p.L([(ax + 1, cy), (ax + 4, cy + 2.4), (ax + 4, cy + 1.2), (ax + 8, cy + 1.2), (ax + 8, cy - 1.2), (ax + 4, cy - 1.2), (ax + 4, cy - 2.4)], close=True, color=2, **A_)
            p.T('เลือกใช้ขนาดนี้', (ax + 9.5, cy), color=2)
        p.T(q[0], (X[0] + 2, cy), h=1.8, color=7 if sel else 2)
        for i, v in enumerate(q[1:], 1): p.T(f'{v:,}'.replace(',', ''), ((X[i] + X[i + 1]) / 2, cy), h=1.8, align='MIDDLE_CENTER', color=7 if sel else 2)
    return yb


def mesh_bar(p, xa, xb, y, d, sp, gaps=()):
    """ตะแกรงชั้นเดียวในรูปตัด: เส้นในระนาบ (ขอ 180° สองปลาย) + หน้าตัดเหล็กขวางวางบน @sp"""
    w = W(d, F); n = max(1, int(round((xb - xa - 2 * w) / (sp * F)))); xs = [xa + 1.6 * w + i * (xb - xa - 3.2 * w) / n for i in range(n + 1)]
    dots = unary_union([dotg((x, y + w), d, F) for x in xs])
    layered(p, [(dots, FD.REBAR_COL), (bar(hook180([(xa + w, y), (xb - w, y)], w), d, F), FD.REBAR_COL)], hidden=False)
    return xs, w


def plan(p, t):
    cx, cy = PLAN_C; a = t['A'] / 2 * F
    p.L([(cx - a, cy - a), (cx + a, cy - a), (cx + a, cy + a), (cx - a, cy + a)], 'S-FNDN', close=True, color=7)
    p.c.msp.add_blockref('UD-SN-SEPTIC', p.P(cx, cy), dxfattribs={'layer': 'SN-TANK', 'xscale': t['Od'] * F * p.k, 'yscale': t['Od'] * F * p.k})
    for s in (-1, 1):                              # ท่อเข้า-ออก + ทิศ
        x0, x1 = cx + s * t['Od'] * .511 * F, cx + s * (a + 9)
        for d in (-2.75, 2.75): p.L([(x0, cy + d), (x1, cy + d)], 'S-FNDN', color=8)
        p.L([(x1, cy - 3.6), (x1 + .8, cy - 1.2), (x1 - .8, cy + 1.2), (x1, cy + 3.6)], 'S-FNDN', color=8)
        b = x1 + (-13 if s < 0 else 3); p.L([(b, cy + .9), (b + 6, cy + .9), (b + 6, cy + 2.1), (b + 10, cy), (b + 6, cy - 2.1), (b + 6, cy - .9), (b, cy - .9)], 'S-ANNO-TEXT', close=True, color=1)
    p.T('INLET', (cx - a - 9, cy + 5.5), h=1.8, align='MIDDLE_CENTER'); p.T('OUTLET', (cx + a + 9, cy + 5.5), h=1.8, align='MIDDLE_CENTER')
    p.dim((cx - a, cy - a), (cx + a, cy - a), (cx, cy - a - 9), text=f"A x A = {t['A']:.2f} x {t['A']:.2f}")
    r = t['Od'] / 2 * F; p.dim((cx - r, cy), (cx + r, cy), (cx, cy + a + 8), text=f"Od = {t['Od']:.2f}")
    p.T('PLAN', (cx, cy - a - 19), h=3.0, align='MIDDLE_CENTER', color=7); FD.box_(p, 'PLAN', (cx, cy - a - 19))


def section(p, t):
    cx, G = SEC['cx'], SEC['g']; b, r = t['base'], t['ring']; a = t['A'] / 2 * F; Y = lambda z: G + z * F
    zr, zb = r['top'], b['top']; o = t['op'] / 2 * F; row = t['row']; ih, oh = (row[2] / 1000, row[3] / 1000) if row else (None, None)
    zl = zb - b['t']; ln, sd = b.get('lean') or 0, b.get('sand') or 0
    # ทรายถมรอบถัง · พื้นรอง · คอนกรีตหยาบ ทราย
    ztop_f = zr - r['t']
    sand(p, [(cx - a, Y(zb)), (cx + a, Y(zb)), (cx + a, Y(ztop_f)), (cx - a, Y(ztop_f))])
    p.L([(cx - a, Y(zb)), (cx - a, Y(ztop_f))], 'S-FNDN', color=8); p.L([(cx + a, Y(zb)), (cx + a, Y(ztop_f))], 'S-FNDN', color=8)
    # ตัวถัง: wipeout ตามผิวนอก แล้ววางบล็อก
    import math
    from common.core import wipeout
    R = t['Od'] / 2 * F; hB = 1.31 / 1.588 * t['H'] * F
    pts = [(cx + R * math.cos(q * math.pi / 24), Y(zb) + hB / 2 * (1 + math.sin(q * math.pi / 24))) for q in range(48)]
    wipeout(p.c.msp, [p.P(*q) for q in pts], 'SN-TANK')
    wipeout(p.c.msp, [p.P(cx - .30 * R / .5 * .55, Y(ztop_f)), p.P(cx + .30 * R / .5 * .55, Y(ztop_f)), p.P(cx + .62 * R, Y(zb) + hB * .86), p.P(cx - .62 * R, Y(zb) + hB * .86)], 'SN-TANK')
    for s, h in ((-1, ih), (1, oh)):
        if h: wipeout(p.c.msp, [p.P(cx + s * .5 * R, Y(zb + h)), p.P(cx + s * 1.96 * R, Y(zb + h)), p.P(cx + s * 1.96 * R, Y(zb + h + .088)), p.P(cx + s * .5 * R, Y(zb + h + .088))], 'SN-TANK')
    p.c.msp.add_blockref('UD-SN-SEPSECT', p.P(cx, Y(zb)), dxfattribs={'layer': 'SN-TANK', 'xscale': t['Od'] * F * p.k, 'yscale': t['H'] * F * p.k})
    for z0, z1, col in ((zl, zb, 3), (zl - ln, zl, 8), (zl - ln - sd, zl - ln, 8)):
        if abs(z1 - z0) > 1e-6: p.L([(cx - a, Y(z0)), (cx + a, Y(z0)), (cx + a, Y(z1)), (cx - a, Y(z1))], 'S-FNDN', close=True, color=col)
    if sd: sand(p, [(cx - a, Y(zl - ln - sd)), (cx + a, Y(zl - ln - sd)), (cx + a, Y(zl - ln)), (cx - a, Y(zl - ln))])
    zs = zl - ln - sd; soil(p, [(cx - a - 12, Y(zs) - 5), (cx + a + 12, Y(zs) - 5), (cx + a + 12, Y(zs)), (cx - a - 12, Y(zs))]); p.L([(cx - a - 12, Y(zs)), (cx + a + 12, Y(zs))], 'S-FNDN', color=7)
    d, sp = t['mesh_b'][:2]; _, w = mesh_bar(p, cx - a + 1.6, cx + a - 1.6, Y(zl) + .05 * F, d, sp); yb_ = Y(zl) + .05 * F
    # ค.ส.ล.รัดฝา + เหล็ก · อิฐรอบปากถัง · ฝา
    for s in (-1, 1):
        x0, x1 = sorted((cx + s * o, cx + s * a)); q = [(x0, Y(zr - r['t'])), (x1, Y(zr - r['t'])), (x1, Y(zr)), (x0, Y(zr))]
        wipeout(p.c.msp, [p.P(*v) for v in q], 'S-FNDN'); p.L(q, 'S-FNDN', close=True, color=3)
        d2, sp2 = t['mesh_r'][:2]; mesh_bar(p, x0 + 1.2, x1 - 1.6, Y(zr - r['t']) + .035 * F, d2, sp2)
        if t['wall']:
            tw = t['wall']['t'] * F; xi, xo = cx + s * o, cx + s * (o + tw); xa, xb = sorted((xi, xo)); zw = t['wall']['top']
            p.L([(xa, Y(zr)), (xb, Y(zr)), (xb, Y(zw)), (xa, Y(zw))], 'S-WALL', close=True, color=7); n = max(1, int(round((zw - zr) / .075)))
            for i in range(1, n): p.L([(xa, Y(zr + (zw - zr) * i / n)), (xb, Y(zr + (zw - zr) * i / n))], 'S-WALL', color=8)
            g0, g1 = sorted((xo, cx + s * (a + 16))); p.L([(g0, G), (g1, G)], 'S-FNDN', color=7)
            soil(p, [(g0, G - 5), (g1, G - 5), (g1, G), (g0, G)])
    if t['cap']:                                   # วงแหวน ค.ส.ล. บนอิฐ: เหล็กวง 2 เส้น (หน้าตัด) บนเหล็กตามขวาง
        cp = t['cap']; wc = (max(q[0] for q in cp['polygon']) - min(q[0] for q in cp['polygon'])) / 2 * F; cv = .025 * F
        for s in (-1, 1):
            xa, xb = sorted((cx + s * o, cx + s * wc)); z0, z1 = Y(cp['top'] - cp['t']), Y(cp['top'])
            p.L([(xa, z0), (xb, z0), (xb, z1), (xa, z1)], 'S-FNDN', close=True, color=3)
            w = W(9, F); yb = z0 + cv + w / 2
            dots = unary_union([dotg((x, yb + w), 9, F) for x in (xa + cv + w / 2 + .15, xb - cv - w / 2 - .15)])
            layered(p, [(dots, FD.REBAR_COL), (bar([(xa + cv + w / 2, yb), (xb - cv - w / 2, yb)], 9, F), FD.REBAR_COL)], hidden=False)
        leader_l(p, (cx - wc + 1.6, G - 1.5), (cx - o - 9, G + 24.5), cx - o - 20, f"ค.ส.ล.รัดปากบ่อ {cp['t']:.2f}x{(wc - o) / F:.2f} ม. RB 9 มม. @0.20 ม. #")
    p.L([(cx - o, G - 1.0), (cx + o, G - 1.0), (cx + o, G), (cx - o, G)], 'S-FNDN', close=True, color=7)      # ฝาถัง
    # ระดับดิน
    gx = cx - a - 14; p.L([(gx, G), (gx - .9, G + 1.6), (gx + .9, G + 1.6)], 'S-ANNO-SYMB', close=True, color=2); p.T('ระดับดิน', (gx + 2.2, G + .8), align='BOTTOM_LEFT')
    # มิติ
    xl, xr = cx - a, cx + a
    if ih: p.dim((xl - 1, Y(zb)), (xl - 1, Y(zb + ih)), (xl - 22, Y(zb + ih / 2)), angle=90, text=f'ih = {ih:.2f}')
    if oh: p.dim((xr + 1, Y(zb)), (xr + 1, Y(zb + oh)), (xr + 21, Y(zb + oh / 2)), angle=90, text=f'Oh = {oh:.2f}')
    p.dim((xr + 1, Y(zb)), (xr + 1, Y(zr)), (xr + 29, Y((zb + zr) / 2)), angle=90, text=f"H = {t['H']:.2f}")
    chain_v(p, xr + 1, xr + 9, [zb, zl], Y, F, side=1)      # คอนกรีตหยาบ/ทราย ดูรูปขยายพื้น
    v = p.c.msp.add_linear_dim(base=p.P(xr + 29, G - 3), p1=p.P(xr + 1, Y(zr)), p2=p.P(xr + 1, G), angle=90, text='VARIES', dimstyle=p.c.dimname, dxfattribs={'layer': 'S-ANNO-DIMS'}); v.render()
    p.dim((xl, Y(zs) - 5), (xr, Y(zs) - 5), (cx, Y(zs) - 15), text=f"A = {t['A']:.2f}")
    rr = t['Od'] / 2 * F; p.dim((cx - o, G), (cx + o, G), (cx, G + 7), text=f"Ø{t['op']:.2f}")
    # ป้าย
    p.T('ST', (cx, Y(zb) + .38 * F), h=3.0, align='MIDDLE_CENTER', color=7)
    leader_r(p, (cx + 8, G - .5), (cx + 16, G + 18.0), cx + 24, 'ฝาถัง (NYLON) SURFACE COVER')
    if t['wall']: leader_r(p, (cx + o + .05 * F, Y((zr + t['wall']['top']) / 2)), (cx + o + 12, G + 11), cx + o + 19, 'ก่ออิฐมอญโดยรอบ'); p.T('กรณีฝาถังต่ำกว่าระดับดิน', (cx + o + 19, G + 11.6 - 2.6 * TH), align='BOTTOM_LEFT')
    leader_l(p, (cx - o - .22 * F, Y(zr) - r['t'] * F * .5), (cx - o - 14, G + 11), cx - o - 20, f"ค.ส.ล.รัดฝาถัง หนา {r['t']:.2f} ม.")
    leader_l(p, (cx - o - .12 * F, Y(zr - r['t']) + .035 * F), (cx - o - 9, G + 17.5), cx - o - 20, f'RB {d2} มม. @{sp2:.2f} ม. #')
    leader_l(p, (xl + 5, Y(zb) + .3 * F), (xl - 6, Y(zb) - 12), xl - 14, 'ทรายหยาบ')
    leader_l(p, (xl + 14, yb_), (xl - 4, Y(zb) - 22), xl - 14, f'RB {d} มม. @{sp:.2f} ม. #')
    p.T('INLET', (cx - 1.96 * rr, Y(zb + (ih or 1.4)) + 6.5), h=1.8, align='BOTTOM_LEFT'); p.T('OUTLET', (cx + 1.42 * rr, Y(zb + (oh or 1.35)) + 6.5), h=1.8, align='BOTTOM_LEFT')
    p.T('SECTION', (cx, Y(zs) - 24), h=3.0, align='MIDDLE_CENTER', color=7); FD.box_(p, 'SECTION', (cx, Y(zs) - 24))
    return dict(y=Y)


def slab(p, t):
    x0, yt = SLAB['x'], SLAB['top']; w = t['A'] * F; b = t['base']; T_, ln, sd = b['t'], b.get('lean') or 0, b.get('sand') or 0
    Y = lambda z: yt + z * F
    for z0, z1, col in ((-T_, 0, 3), (-T_ - ln, -T_, 8), (-T_ - ln - sd, -T_ - ln, 8)):
        if z1 - z0 > 1e-6: p.L([(x0, Y(z0)), (x0 + w, Y(z0)), (x0 + w, Y(z1)), (x0, Y(z1))], 'S-FNDN', close=True, color=col)
    zs = -T_ - ln - sd
    if sd: sand(p, [(x0, Y(zs)), (x0 + w, Y(zs)), (x0 + w, Y(-T_ - ln)), (x0, Y(-T_ - ln))])
    soil(p, [(x0 - 4, Y(zs) - 5), (x0 + w + 4, Y(zs) - 5), (x0 + w + 4, Y(zs)), (x0 - 4, Y(zs))])
    d, sp = t['mesh_b'][:2]; y = Y(-T_) + .05 * F; xs, ww = mesh_bar(p, x0 + 1.6, x0 + w - 1.6, y, d, sp)
    p.L([(xs[3], y + ww), (xs[3] + 4, Y(0) + 7), (xs[3] + 6 + text_w(f'RB {d} มม. @{sp:.2f} ม. # (ตะแกรงสองทาง)', TH), Y(0) + 7)], 'S-ANNO-TEXT', color=1); p.L([(xs[3] + 7, y), (xs[3] + 9, Y(0) + 7)], 'S-ANNO-TEXT', color=1)
    p.T(f'RB {d} มม. @{sp:.2f} ม. # (ตะแกรงสองทาง)', (xs[3] + 6, Y(0) + 7.6), align='BOTTOM_LEFT')
    chain_v(p, x0 - 1, x0 - 9, [0, -T_, -T_ - ln, zs], Y, F, off=4.2)
    leader_r(p, (x0 + w - 6, Y(-T_ - ln / 2)), (x0 + w + 6, Y(-.02)), x0 + w + 10, 'คอนกรีตหยาบ')
    leader_r(p, (x0 + w - 10, Y(-T_ - ln - sd / 2)), (x0 + w + 6, Y(-T_ - ln - sd / 2)), x0 + w + 10, 'ทรายหยาบ')
    p.dim((x0, Y(zs) - 5), (x0 + w, Y(zs) - 5), (x0 + w / 2, Y(zs) - 12), text=f"A = {t['A']:.2f}")


def notes(p, t, y):
    from .plan import brand
    b = (brand(t['e']) or 'ยี่ห้อที่ได้มาตรฐาน').replace('ยี่ห้อ ', '')
    ls = [f"ใช้ถังรุ่น {t['model']} ขนาด {t['e']['size'].split(' รุ่น')[0]} จำนวน {t['n']} ชุด", 'ท่อเข้า-ออก ขนาด 100 มม. ต่อด้วยข้อต่ออ่อน (FLEX 100)',
          f'ถังบำบัดใช้ของ {b} สามารถปรับเปลี่ยนได้ตามหน้างาน โดยผู้รับจ้างต้องนำรูปแบบและมาตรฐานมาให้ช่างผู้ควบคุมงานและผู้ออกแบบตรวจสอบ ก่อนทำการติดตั้ง']
    ls = ((p.c.m.get('drawing') or {}).get('sanitary') or {}).get('septic_notes') or ls
    p.T('หมายเหตุ', (TB['x'], y), h=2.2, align='BOTTOM_LEFT', color=4)
    for k, s in enumerate(ls, 1):
        for j, q in enumerate(wrap(s, 1.9, 122.0)):
            y -= 2.6 * 1.9
            if j == 0: p.T(f'{k}.', (TB['x'], y), h=1.9, align='BOTTOM_LEFT')
            p.T(q, (TB['x'] + 4.5, y), h=1.9, align='BOTTOM_LEFT')
    return y


def draw(c):
    t = tank(c.m)
    if not t: return None
    p = Pen(c); FD.REBAR_STYLE = 'outline'; FD.REBAR_COL = 7
    yb = table(p, t); y = notes(p, t, yb - 7.5)
    plan(p, t); section(p, t); slab(p, t)
    return dict(tank=t['model'], row=bool(t['row']), notes_bottom=round(y, 1), H=round(t['H'], 3))

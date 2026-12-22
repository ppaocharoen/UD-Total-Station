"""ก้อน 6e: A.6.01 รายการสุขภัณฑ์ + มาตรฐานการติดตั้ง 1:25 (ต้นฉบับ ท12 PDF หน้า 17) — สกิล dw-detail

แผ่นเดียว มาตราส่วนเดียว (Earth 13/20 ธ.ค. 2569):
1. ตาราง "รายการสุขภัณฑ์และอุปกรณ์ในห้องน้ำ" (ซ้ายบน · 6e-1) — สร้างจากโมเดลทั้งหมด
   · รายการ/ลำดับ = fixplan.items (fixture_types + finishes ที่ spec ลงท้าย (RAL.n)/(M.n)) · รหัสแบบเดียวกับ A.6.02/A.6.03 (K.2 · M.1)
   · สุขภัณฑ์: desc ตัด "พร้อม … และ …" เป็นบรรทัดย่อย = ชื่อของประกอบ + ชื่อหลัก + ยี่ห้อของรายการหลัก + รุ่น
     (ต้นฉบับ: "ท่อน้ำทิ้งอ่างล้างหน้า ยี่ห้อ … หรือเทียบเท่ารุ่น CT6809(HM)") · ของประกอบไม่มีรุ่น → ข้อความเดิมต่อท้ายชื่อ
   · ข้อความ "หรือเทียบเท่ารุ่น" ไม่เว้นวรรค (ต้นฉบับ)
   · ราวจับ: spec (ตัดรหัสวงเล็บ) + finishes[].product (ยี่ห้อ/รุ่น — แยกฟิลด์ ไม่แตะ spec ที่ BOQ/golden ใช้)
   · กระจก: ข้อความสั้นจาก drawing.fixplan.table (เหมือน A.6.03) ถ้ามี
   · หมายเหตุท้ายตาราง = drawing.details[A.6.01].note (ค่าเริ่มต้นตามต้นฉบับ)
2. มาตรฐานการติดตั้งสุขภัณฑ์ (ซ้ายล่าง · 6e-2) — ค่ามาตรฐานใน drawing.details[A.6.01].standard (ค่าเริ่มต้นตามต้นฉบับ · เตือนถ้าโมเดลต่าง)
3. รูปด้านห้องน้ำคนพิการ 3 รูป (ขวา · 6e-3) — ตำแหน่ง/มิติจากโมเดล
พิกัดบนแผ่น = มม. จากจุดตั้งกรอบ (ต้นฉบับ: กรอบ Plot Area มุมล่างซ้าย + (0.107, 0.249) ม. แบบเดียวกับ A.6.02)
"""
import re
from common.core import *
from detail import disroom as D
from detail import fixplan as FP

ROLES = ('detail_table',)
# ตาราง (ต้นฉบับ ท12 A.6.01 บล็อก A$C9946fea0 สเกล 0.5 · มม. จากจุดตั้งกรอบ)
TB = dict(x0=14.5, x1=203.8, top=259.0, head=7.65, row=5.55, num=8.56, code=17.86, pad=3.4,
          title_at=(50.2, 264.0), title_h=4.0)
SQUEEZE = 0.85          # บีบความกว้างตัวอักษรได้ถึงเท่านี้ก่อนตัดบรรทัด
NOTE = 'ตำแหน่ง FLOOR DRAIN สามารถปรับเปลี่ยนตำแหน่งได้ตามความเหมาะสมดูรายละเอียดตามแบบวิศวกรรมสุขาภิบาลและงานระบบ'


def _brand(d):
    r = re.search(r'(ยี่ห้อ\s.+?หรือเทียบเท่า)', d or '')
    return r.group(1) if r else ''


def _noun(d):
    """ชื่อหลักสั้นสำหรับบรรทัดของประกอบ: คำแรก ตัดตั้งแต่ "ชนิด" (อ่างล้างหน้าชนิดแขวนผนัง → อ่างล้างหน้า)"""
    w = (d or '').split()[0] if (d or '').split() else ''
    return re.sub(r'(ชาย|หญิง)$', '', re.split(r'ชนิด|พร้อม', w)[0])   # ต้นฉบับ "ฟลัชวาล์วโถปัสสาวะ" (ไม่มี ชาย · ให้พอดีบรรทัด)


def lines_of(it, ov):
    """บรรทัดของรายการ (บรรทัดแรก = รายการหลัก · ต่อไป = ของประกอบ)"""
    d = (it.get('desc') or '').strip()
    if it['kind'] == 'mirror':
        return [ov.get(it['code']) or FP.short_desc(it, {})]
    if it['kind'] == 'rail':
        prod = ((it.get('fin') or {}).get('product') or '').strip()
        return [re.sub(r'\s*\([A-Z]+\.\d+\)\s*$', '', d) + (f' {prod}' if prod else '')]
    main, _, acc = d.partition(' พร้อม')
    if not acc or not re.search(r'[A-Z0-9]', acc): return [d]       # "พร้อมหม้อน้ำ" ในชื่อ (โถส้วม) ไม่ใช่ของประกอบ
    out = [main.strip()]; br = _brand(main); nn = _noun(main)
    for p in re.split(r'\s+และ', acc):
        p = p.strip(); w = p.split(None, 1)
        name, rest = (w[0], w[1] if len(w) > 1 else '')
        if re.fullmatch(r'[A-Z0-9][A-Z0-9()\-\.]*', rest): out.append(f'{name}{nn} {br} รุ่น {rest}'.replace('  ', ' '))
        else: out.append(f'{name}{nn} {rest}'.strip())
    return out


def table(c, its, fxy, note):
    k, msp = c.k, c.msp; ov = ((c.m.get('drawing') or {}).get('fixplan') or {}).get('table') or {}
    X = lambda mm: fxy[0] + mm * k
    Y = lambda mm: fxy[1] + mm * k
    x0, x1 = X(TB['x0']), X(TB['x1']); xa = X(TB['x0'] + TB['num']); xb = xa + TB['code'] * k
    ytop = Y(TB['top']); yh = ytop - TB['head'] * k; R = TB['row'] * k
    A = {'layer': 'A-ANNO-TABL'}

    def T(txt, at, h, col, align='LEFT', width=1.0):
        e = c.T(txt, at, h=h * k, layer='A-ANNO-TABL', align=align); e.dxf.color = col
        if width < 1.0: e.dxf.width = e.dxf.get('width', 1.0) * width

    T('รายการสุขภัณฑ์และอุปกรณ์ในห้องน้ำ', (X(TB['title_at'][0]), Y(TB['title_at'][1])), TB['title_h'], 4)
    T('สัญลักษณ์', ((x0 + xb) / 2, (ytop + yh) / 2), 2.6, 4, 'MIDDLE_CENTER')
    T('รายการ', ((xb + x1) / 2, (ytop + yh) / 2), 2.6, 4, 'MIDDLE_CENTER')
    y = yh; tw = (x1 - xb) - 1.0 * k; avail = tw - TB['pad'] * k; rows = []      # ต้นฉบับข้อความยาวเกือบชนขอบขวา (ไม่ตัดบรรทัด)
    for i, it in enumerate(its, 1):
        ls = []
        for ln in lines_of(it, ov):
            ln = ln.replace('เทียบเท่า รุ่น', 'เทียบเท่ารุ่น').replace('⌀ ', '%%C').replace('⌀', '%%C')
            # เกินช่องไม่มาก → บีบตัวอักษรให้จบในบรรทัดเดียว (ตารางไม่ยาวลงไปทับรูปมาตรฐานการติดตั้ง)
            ls += [ln] if text_w(ln, 2.0 * k) * SQUEEZE <= avail else wrap(ln, 2.0 * k, avail) or ['']   # ⌀ → %%C (ต้นฉบับ · ฟอนต์ไม่มี ⌀)
        for j, ln in enumerate(ls):
            yb = y - R
            if j == 0:
                T(f'{i}.', (x0 + 3.2 * k, yb + 1.7 * k), 2.0, 2)
                T(it['code'], ((xa + xb) / 2, yb + 1.7 * k), 2.0, 2, 'CENTER')
            T(ln, (xb + TB['pad'] * k, yb + 1.7 * k), 2.0, 2, width=min(1.0, avail / max(text_w(ln, 2.0 * k), 1e-6)))
            msp.add_line((x0 if j == len(ls) - 1 else xb, yb), (x1, yb), dxfattribs=dict(A, color=8))   # บรรทัดย่อย: เส้นเฉพาะช่องรายการ
            y = yb
        rows.append((it['code'], ls))
    yi = y
    T(note, (x0 + 11.9 * k, yi - R + 1.4 * k), 1.8, 1)
    yend = yi - R
    w = 0.35 * k
    msp.add_lwpolyline([(x0, ytop), (x1, ytop), (x1, yend), (x0, yend)], close=True, dxfattribs=dict(A, color=15, const_width=w))
    msp.add_lwpolyline([(x0, yh), (x1, yh)], dxfattribs=dict(A, color=15, const_width=w))
    msp.add_line((xa, yh), (xa, yi), dxfattribs=dict(A, color=15))
    msp.add_line((xb, ytop), (xb, yi), dxfattribs=dict(A, color=15))
    c.info['table'] = [f'{cd}:{len(ls)}' for cd, ls in rows]
    c.info['table_bottom_mm'] = round((yend - fxy[1]) / k, 2)
    return rows


# ---------------- 6e-2 มาตรฐานการติดตั้งสุขภัณฑ์ ----------------
# ค่ามาตรฐาน (ม. จากพื้น) — ค่าเริ่มต้นตามต้นฉบับ ท12 · แก้ได้ที่ drawing.details[A.6.01].standard (Earth 20 ธ.ค. 2569)
STD = dict(lav_rim=0.80, counter_t=0.20, mirror_gap=0.20, mirror_h=1.10, cs=0.50, k2=0.50, ur=0.60)
UR_LIP = 0.60          # ขอบหน้าโถปัสสาวะในบล็อก UD-FXE-UR-S เหนือจุดวาง (ต้นฉบับ U2-S วางที่พื้น มิติ 0.60)
CS_HOOK = 0.30         # ที่แขวนสายฉีดชำระในบล็อก UD-FXE-CS-F เหนือจุดวาง (Sec C: จุดวาง 0.20 · ที่แขวน 0.50)
# รูปแบบ (ต้นฉบับ บล็อก A$C028051C3 · มม. จากจุดตั้งกรอบ · 1:25) — O = มุมในซ้ายที่พื้น
STD_O = (31.5, 40.5)
STD_W, STD_WALL, STD_BASE = 4.025, 0.175, 0.2975          # ช่องใน · ผนังข้าง · แถบพื้นล่าง (ม.)
STD_U = dict(ct=(0.15, 1.15), lav=0.65, cs=1.90, cs_dim=1.785, wc=2.2475, k2=2.9025, ur_dim=3.76)
STD_COL = dict(lav=1.3125, top=1.47, cs=1.6825, k2=3.085, ur=3.575)
STD_TITLE = (77.8, 32.2)


def standard_check(m, std):
    """ค่าในโมเดลที่ต่างจากค่ามาตรฐาน → [ข้อความเตือน] (ความสูงจากพื้นที่จุดวาง)"""
    from shapely.geometry import Polygon, Point
    pl = (m.get('mep') or {}).get('plumbing') or {}; ft = pl.get('fixture_types') or {}
    fls = [(Polygon(g['polygon']), g.get('z', 0)) for g in m.get('finishes', []) if g.get('kind') == 'floor' and g.get('polygon') and not g.get('ramp')]
    def floor(x, y):          # พื้นที่ใกล้จุดวางที่สุด (ก๊อกติดผนังด้านนอก: พื้นทางเดิน ไม่ใช่ห้องน้ำหลังผนัง)
        c = [(pg.distance(Point(x, y)), z) for pg, z in fls if pg.distance(Point(x, y)) <= 0.06]
        return min(c)[1] if c else None
    got = {}
    for f in pl.get('fixtures') or []:
        x, y, z = f['xyz']; fl = floor(x, y)
        if fl is None: continue
        t = ft.get(f['type'], {}); kd = t.get('kind')
        if kd == 'spray' and f.get('hook_z') is not None: got.setdefault('cs', set()).add(round(f['hook_z'] - fl, 3))
        elif kd == 'faucet' and t.get('mount') == 'wall': got.setdefault('k2', set()).add(round(z - fl, 3))
        elif kd == 'urinal': got.setdefault('ur', set()).add(round(z - fl + UR_LIP, 3))
        elif kd == 'lavatory' and t.get('mount') != 'counter': got.setdefault('lav_rim', set()).add(round(z - fl, 3))
    for a in m.get('finishes', []):
        if not re.search(r'\(M\.\d+\)\s*$', a.get('spec') or ''): continue
        for pc in a.get('place') or []:
            x, y, zc = pc['xyz']; h = pc.get('h') or 0
            lav = [f for f in pl.get('fixtures') or [] if ft.get(f['type'], {}).get('kind') == 'lavatory' and ft.get(f['type'], {}).get('mount') != 'counter'
                   and abs(f['xyz'][0] - x) + abs(f['xyz'][1] - y) < 0.3]
            if lav:
                got.setdefault('mirror_gap', set()).add(round(zc - h / 2 - lav[0]['xyz'][2], 3))
                got.setdefault('mirror_h', set()).add(round(h, 3))
    warn = []
    for key, vals in got.items():
        bad = sorted(v for v in vals if abs(v - std[key]) > 0.005)
        if bad: warn.append(f'{key}: มาตรฐาน {std[key]:.2f} · โมเดล {", ".join(f"{v:.2f}" for v in bad)}')
    return warn


def standard(c, m, fxy, det):
    k, msp = c.k, c.msp
    std = dict(STD, **(det.get('standard') or {}))
    ox, oz = fxy[0] + STD_O[0] * k, fxy[1] + STD_O[1] * k
    P = lambda u, z: (ox + u, oz + z)
    W = {'layer': 'A-ELEV-WALL', 'color': 2}
    rim = std['lav_rim']; mb = rim + std['mirror_gap']; mt = mb + std['mirror_h']
    t, b, Wd = STD_WALL, STD_BASE, STD_W
    msp.add_lwpolyline([P(0, mt), P(-t, mt), P(-t, -b), P(Wd + t, -b), P(Wd + t, mt), P(Wd, mt), P(Wd, 0), P(0, 0)], close=True, dxfattribs=W)
    import os
    kb = os.environ.get('UD_KB_DRAWING')
    if kb and os.path.exists(os.path.join(kb, 'ud_fixtures_t12.dxf')): load_lib(c.doc, 'ud_fixtures_t12', kb)
    def ins(name, u, z, xs=1.0):
        if name in c.doc.blocks: msp.add_blockref(name, P(u, z), dxfattribs={'layer': 'A-ELEV-FIXT', 'xscale': xs}); return True
        return False
    # เคาน์เตอร์ (กล่อง) — ส่วนที่อ่างบังไม่เขียน
    u0, u1 = STD_U['ct']
    from shapely.geometry import LineString, box as sbox
    hull = sbox(*P(STD_U['lav'] - 0.275, rim - 0.342), *P(STD_U['lav'] + 0.275, rim))
    box_ = LineString([P(u0, rim), P(u1, rim), P(u1, rim - std['counter_t']), P(u0, rim - std['counter_t']), P(u0, rim)])
    from elev import hidden
    for sg in hidden.segments(box_.difference(hull)): msp.add_lwpolyline(sg, dxfattribs=W)
    msp.add_lwpolyline([P(u0, mb), P(u1, mb), P(u1, mt), P(u0, mt)], close=True, dxfattribs=W)    # กระจก
    cu, cz = (u0 + u1) / 2 + 0.05, (mb + mt) / 2 - 0.015
    for d in (-0.04, 0.0):
        msp.add_line(P(cu + d - 0.03, cz - 0.03), P(cu + d + 0.03, cz + 0.03), dxfattribs={'layer': 'A-ELEV-PATT', 'color': 2})
    ins('UD-FXE-LAV-WH-F', STD_U['lav'], rim)
    from elev.fixtures import K1_WH_DZ
    ins('UD-FXE-K1-F', STD_U['lav'], rim + K1_WH_DZ)
    ins('UD-FXE-CS-F', STD_U['cs'], std['cs'] - CS_HOOK)
    ins('UD-FXE-WC-F', STD_U['wc'], 0.0)
    ins('UD-FXE-K2-F', STD_U['k2'], std['k2'])
    ins('UD-FXE-UR-S', Wd - 0.024, std['ur'] - UR_LIP)
    # ป้ายรหัส (สี 5 สูง 1.9 มม. · ตำแหน่งสัมพัทธ์ตามต้นฉบับ)
    def tag(txt, u, z): c.T(txt, P(u, z), h=1.9 * k, layer='A-ANNO-TEXT', align='LEFT').dxf.color = 5
    tag('LAV.', 0.5775, rim - 0.1525); tag('K.1', 0.515, rim + 0.08); tag('M.', 0.575, mb + 0.63)
    tag('WC.', 2.205, 0.265); tag('CS.', 1.8275, std['cs'] + 0.115); tag('K.2', 2.9625, std['k2'] + 0.1075); tag('UR.', 3.6775, std['ur'] + 0.255)
    from elev.grid import dim
    def V(u, z1, z2, col):
        dim(c, P(u, z1), P(u, z2), ox + col, vert=True)
    V(u1, 0, rim, STD_COL['lav']); V(u1, rim, mb, STD_COL['lav']); V(u1, mb, mt, STD_COL['lav'])
    V(1.3375, 0, mt, STD_COL['top'])
    V(STD_U['cs_dim'], 0, std['cs'], STD_COL['cs'])
    V(STD_U['k2'], 0, std['k2'], STD_COL['k2'])
    V(STD_U['ur_dim'], 0, std['ur'], STD_COL['ur'])
    c.T('มาตรฐานการติดตั้งสุขภัณฑ์', (fxy[0] + STD_TITLE[0] * k, fxy[1] + STD_TITLE[1] * k), h=3.0 * k, layer='A-ANNO-TITL', align='LEFT').dxf.color = 4
    w = standard_check(m, std)
    c.info['standard'] = dict(values=std, warn=w)


# ---------------- 6e-3 รูปด้านห้องน้ำคนพิการ 3 รูป ----------------
# ระนาบตัด sect/ (แบบ A.6.05) ตัดกรอบเฉพาะส่วน · ตำแหน่ง/มิติจากโมเดล · ตำแหน่งบนแผ่นตามต้นฉบับ (จุดยึด = ผิวผนัง ที่ระดับพื้น)
VIEW_AT_MM = {'wc_front': (223.8, 188.6), 'wc_side': (364.4, 188.6), 'lav_front': (318.3, 60.6)}
VIEW_TITLE_MM = {'wc_front': (234.0, 169.5, 'รูปด้านหน้า'), 'wc_side': (332.3, 169.5, 'รูปด้านข้าง'), 'lav_front': (284.6, 37.9, 'รูปด้านหน้า')}
WALL_NOTE_Z = 1.27          # ป้าย "แนวผนัง" เหนือพื้น (ต้นฉบับ)


def acc_room(m):
    """ห้องน้ำคนพิการ (drawing.details A.6.02) → ค่าจากโมเดลที่รูปด้านใช้"""
    from shapely.geometry import box as sbox, Point
    det2 = D.detail_of(m, 'A.6.02')
    if det2 is None: return None
    g, ob, ib = D.room_box(m, det2)
    fz = next((f.get('z', 0) for f in m.get('finishes', []) if f.get('id') == det2['floor']), 0.0)
    B = sbox(*ib).buffer(0.1)
    pl = (m.get('mep') or {}).get('plumbing') or {}; ft = pl.get('fixture_types') or {}
    fx = [f for f in pl.get('fixtures') or [] if B.contains(Point(f['xyz'][0], f['xyz'][1]))]
    kind = lambda f: ft.get(f['type'], {}).get('kind')
    wc = next((f for f in fx if kind(f) == 'wc'), None)
    lav = next((f for f in fx if kind(f) == 'lavatory'), None)
    rails = {}
    for a in m.get('finishes', []):
        sp = a.get('spec') or ''
        if 'ราวจับ' not in sp: continue
        key = 'fold' if 'พับ' in sp else 'T' if 'รูปตัว T' in sp else 'L' if 'รูปตัว L' in sp else None
        if not key: continue
        pts = [q for pc in a.get('place') or [] for sg in pc.get('segs') or [] for q in sg]
        if pts and B.contains(Point(pts[0][0], pts[0][1])): rails[key] = dict(fin=a, pts=pts)
    mir = None
    if lav:
        for a in m.get('finishes', []):
            if not re.search(r'\(M\.\d+\)\s*$', a.get('spec') or ''): continue
            for pc in a.get('place') or []:
                if abs(pc['xyz'][0] - lav['xyz'][0]) + abs(pc['xyz'][1] - lav['xyz'][1]) < 0.3:
                    mir = dict(fin=a, x0=pc['xyz'][0] - pc['w'] / 2, x1=pc['xyz'][0] + pc['w'] / 2, z0=pc['xyz'][2] - pc['h'] / 2, z1=pc['xyz'][2] + pc['h'] / 2)
    if not (wc and lav and {'L', 'fold', 'T'} <= set(rails)): return None
    L = rails['L']['pts']; Fd = rails['fold']['pts']; T = rails['T']['pts']
    zt = max(q[2] for q in L); zh = min(q[2] for q in L)
    Lv = next(q for q in L if abs(q[2] - zt) < 1e-6)                     # ปลายช่วงตั้ง
    Le = max(L, key=lambda q: abs(q[1] - Lv[1]))                         # ปลายช่วงนอนอีกด้าน
    return dict(det=det2, ob=ob, ib=ib, fz=fz, wc=wc, lav=lav, mir=mir, rails=rails,
                L=dict(x=L[0][0], zh=zh, zt=zt, yv=Lv[1], ye=Le[1]),
                F=dict(x=Fd[0][0], top=max(q[2] for q in Fd), tip=min(q[1] for q in Fd)),
                T=dict(x=T[0][0], zh=max(q[2] for q in T)))


def _rail_note(fin):
    sp = fin.get('spec') or ''
    dia = 32
    l2 = 'แบบพับได้' if 'พับ' in sp else 'รูปตัว T' if 'รูปตัว T' in sp else None
    return ['ราวจับสเตนเลส %%C ' + f'{dia}มม.'] + ([l2] if l2 else [])


def _floor_sym(c, u, z):
    k = c.k
    c.msp.add_lwpolyline([(u, z), (u + 1.7 * k, z + 3.0 * k), (u - 1.7 * k, z + 3.0 * k)], close=True, dxfattribs={'layer': 'A-ANNO-SYMB', 'color': 15})
    c.T('ระดับพื้นห้องน้ำ', (u + 3.5 * k, z + 1.5 * k), h=2.0 * k, layer='A-ANNO-TEXT', align='LEFT').dxf.color = 2


def _view(doc, m, R, vid, fxy):
    from sect.view import clipping
    from sect import struct as s_struct, cut as s_cut, doors as s_doors
    from elev import solids as e_solids, outline as e_outline, patterns as e_patt, openmark as e_open, fixtures as e_fx
    from elev.grid import dim
    from elev import notes as EN
    from common import clipwin
    from shapely.geometry import box as sbox
    secX = next(s for s in R['det'].get('sections') or [] if s['id'] == 'X')
    ob, ib, fz = R['ob'], R['ib'], R['fz']
    if vid == 'wc_side':
        at = (R['F']['x'] + R['lav']['xyz'][0] - 0.275) / 2
        sec = dict(id='S', axis='x', at=at, look=[-1, 0] if R['wc']['xyz'][0] - ib[0] < ib[2] - R['wc']['xyz'][0] else [1, 0])
    else:
        sec = dict(id='F', axis=secX['axis'], at=secX['at'], look=secX['look'])
    with clipping(sec):
        e_solids.EXTRA[:] = [s_struct.build]; e_solids.POST[:] = [s_struct.post]
        c = Ctx(doc, m, 25, extent=(0, 0, 1, 1))
        try: e_outline.compute(c, sec['look'])
        finally: e_solids.EXTRA[:] = []; e_solids.POST[:] = []
        e_outline.roof_u(c); s_cut.split_ground(c)
        V = c.V; U = lambda x, y: V.u(x, y)
        if vid == 'wc_front':
            xr = R['F']['x'] + 0.25
            if R['mir']: xr = min(xr, R['mir']['x0'] - 0.01)        # ไม่เห็นกระจกเหนืออ่าง (ต้นฉบับ)
            us = (U(ob[0] + 0.005, 0), U(xr, 0)); ztop = fz + 1.30; anc = U(ib[0], 0)
        elif vid == 'lav_front':
            us = (U(R['F']['x'] - 0.25, 0), U(ob[2] - 0.005, 0)); ztop = (R['mir']['z1'] if R['mir'] else fz + 2.10) + 0.30; anc = U(ib[2], 0)
        else:
            us = (U(sec['at'], R['L']['yv'] - 0.15), U(sec['at'], ib[3])); ztop = fz + 1.30; anc = U(sec['at'], ib[3])   # −0.15: ไม่เห็นปลายราว RAL.4 ผนังเดียวกัน (ต้นฉบับ)
        u0, u1 = sorted(us)
        c.win = (u0, fz, u1, ztop)
        h0 = {e.dxf.handle for e in c.msp}
        e_outline.draw(c); e_patt.draw(c); e_open.draw(c); e_fx.draw(c)
        s_doors.draw(c); s_cut.draw(c)
        for e in [e for e in c.msp if e.dxf.handle not in h0 and e.dxf.layer == 'A-SECT-BGND']: c.msp.delete_entity(e)
        new = {e.dxf.handle for e in c.msp} - h0
        c.info['clip'] = clipwin.clip(c.msp, new, sbox(u0, fz - 1e-4, u1, ztop + 1e-4))
        D.sect_pens(c, h0)
        k = c.k; n_dim = 0
        def Dv(u, z1, z2, col):
            nonlocal n_dim
            if abs(z2 - z1) > 1e-3: dim(c, (u, z1), (u, z2), col, vert=True); n_dim += 1
        def Dh(u1_, u2_, z, row, d1=False, d2=False):
            nonlocal n_dim
            if abs(u2_ - u1_) > 1e-3: dim(c, (u1_, z), (u2_, z), row, dot1=d1, dot2=d2); n_dim += 1
        def note(lines, tip, row, side, end):
            n = dict(key=lines[0], lines=lines, kind='leader'); EN.render(c, EN.geom(c, n, [tip], row, side, end), n)
        sg = 1 if anc >= u0 + (u1 - u0) / 2 else -1        # ผนังอยู่ขวา (+1) / ซ้าย (−1) ของรูป
        A = {'layer': 'A-ELEV-WALL', 'color': 7}
        if vid == 'wc_front':
            L, F = R['L'], R['F']; uL, uW, uF, uw = U(L['x'], 0), U(R['wc']['xyz'][0], 0), U(F['x'], 0), anc
            Dh(uw, uW, fz, fz - 0.2425, d2=True); Dh(uW, uF, fz, fz - 0.2425, d1=True, d2=True)
            Dv(uL, fz, L['zh'], uw - 0.23); Dv(uL, L['zh'], L['zt'], uw - 0.23); Dv(uw - 0.23, fz, L['zt'], uw - 0.3125)
            Dh(uw, uL, L['zt'], fz + 1.4325)
            Dv(uF, fz, F['top'], uF + 0.455)
            note(['แนวผนัง'], (uw, fz + WALL_NOTE_Z), fz + WALL_NOTE_Z, 1, uw + 0.285)
            note(['ราวจับ', 'สแตนเลส %%C 32มม.'], (uL + 0.02, (L['zh'] + L['zt']) / 2), fz + 1.12, 1, uw + 0.3125)
            note(_rail_note(R['rails']['fold']['fin']), (uF, F['top'] - 0.25), fz + 0.89, 1, uF + 0.19)
            _floor_sym(c, uw + 0.7275, fz)
        elif vid == 'wc_side':
            L, F = R['L'], R['F']; uw = anc
            uLv, uLe, uFt = U(sec['at'], L['yv']), U(sec['at'], L['ye']), U(sec['at'], F['tip'])
            Dh(uFt, uw, F['top'], fz + 0.9375); Dh(uLv, uw, L['zt'], fz + 1.155, d1=True)
            Dv(uLv, fz, L['zt'], uLv - 0.1275)
            Dv(uw, fz, F['top'], uw + 0.275)
            Dh(uLv, uLe, fz, fz - 0.2425, d1=True, d2=True); Dh(uLe, uw, fz, fz - 0.2425, d1=True)
            c.msp.add_lwpolyline([(u0 - 0.40, fz), (uw, fz), (uw, fz + 1.33)], dxfattribs=A)   # เส้นพื้นยาวถึงสัญลักษณ์ระดับ + แนวผนัง (ต้นฉบับ)
            note(['แนวผนัง'], (uw, fz + WALL_NOTE_Z), fz + WALL_NOTE_Z, 1, uw + 0.22)
            note(['ราวจับ', 'สแตนเลส %%C 32มม.'], (uLv, L['zh'] + 0.12), fz + 1.29, -1, uLv - 0.32)
            note(_rail_note(R['rails']['fold']['fin']), (uFt + 0.45, F['top'] - 0.06), fz + 0.87, 1, uw + 0.22)
            _floor_sym(c, uw - 1.7525, fz)
        else:
            F, T, lav, mr = R['F'], R['T'], R['lav'], R['mir']; uw = anc
            uF, uLa, uT = U(F['x'], 0), U(lav['xyz'][0], 0), U(T['x'], 0)
            rim = lav['xyz'][2]
            Dh(uF, uLa, fz, fz - 0.19, d1=True, d2=True); Dh(uLa, uT, fz, fz - 0.19, d1=True, d2=True); Dh(uT, uw, fz, fz - 0.19, d1=True)
            Dh(uF, uT, fz, fz - 0.365, d1=True, d2=True)
            Dv(uT, fz, T['zh'], uw + 0.315)
            col = uw + 0.4725
            Dv(uLa, fz, rim, col)
            if mr:
                Dv(U(mr['x1'], 0), rim, mr['z0'], col); Dv(U(mr['x1'], 0), mr['z0'], mr['z1'], col)
                Dh(U(mr['x0'], 0), U(mr['x1'], 0), mr['z1'], mr['z1'] + 0.335)
                mu = U((mr['x0'] + mr['x1']) / 2, 0)
                note([re.split(r'\s+\d', mr['fin']['spec'])[0]], (mu + 0.1 * -sg, (mr['z0'] + mr['z1']) / 2 - 0.15), fz + 1.705, -sg, uF - 0.30 * sg)
            t = ((m.get('mep') or {}).get('plumbing') or {}).get('fixture_types', {}).get(lav['type'], {}).get('desc', '')
            nm = t.split()[0] if t else 'อ่างล้างหน้า'
            a_, b_ = (nm.split('ชนิด', 1) + [''])[:2]
            note([a_, 'ชนิด' + b_.replace('ผนัง', '')] if b_ else [a_], (uLa - 0.1 * sg, rim - 0.06), fz + 1.20, -sg, uF - 0.30 * sg)
            note(_rail_note(R['rails']['fold']['fin']), (uF, F['top'] - 0.05), fz + 0.835, -sg, uF - 0.30 * sg)
            note(_rail_note(R['rails']['T']['fin']), (uT + 0.02 * sg, T['zh'] - 0.17), fz + 0.74, sg, uw + 0.62 * sg)
            _floor_sym(c, uw - 0.89 * sg, fz)
        new = {e.dxf.handle for e in c.msp} - h0
    ax, ay = VIEW_AT_MM[vid]
    dx = fxy[0] + ax * c.k - anc; dy = fxy[1] + ay * c.k - fz
    bad = 0
    for e in c.msp:
        if e.dxf.handle in new:
            try: e.translate(dx, dy, 0)
            except Exception: bad += 1
    return dict(win=[round(v, 3) for v in c.win], dims=n_dim, clip=c.info.get('clip'), translate_fail=bad)


def views(doc, c, m, fxy, det, sheet_no):
    R = acc_room(m)
    if R is None: c.info['views'] = 'ไม่มีห้องน้ำคนพิการ (A.6.02) หรือราว L/พับ/T ไม่ครบ — ข้าม'; return
    out = {}
    for vid in ('wc_front', 'wc_side', 'lav_front'):
        out[vid] = _view(doc, m, R, vid, fxy)
        tx, ty, tt = VIEW_TITLE_MM[vid]
        c.T(tt, (fxy[0] + tx * c.k, fxy[1] + ty * c.k), h=3.0 * c.k, layer='A-ANNO-TITL', align='LEFT').dxf.color = 4
    c.info['views'] = out


def draw(doc, m, scale=25, sheet_no='A.6.01'):
    from common import frame
    sym_lib(doc)
    det = D.detail_of(m, sheet_no) or {}
    c = Ctx(doc, m, scale, extent=(0, 0, 1, 1))
    c.lay = dict(s=c.scale / 100, ox=0.0, oy=0.0)
    frame.frame_block(c, sheet_no, frame.ORIG_MM_FIX)
    fxy = (c.lay['ox'], c.lay['oy'])
    table(c, FP.items(m), fxy, det.get('note') or NOTE)
    standard(c, m, fxy, det)
    views(doc, c, m, fxy, det, sheet_no)
    return dict(scale=c.scale, frame=c.info.pop('frame', None), **c.info)

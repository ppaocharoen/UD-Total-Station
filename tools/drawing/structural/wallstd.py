"""S.3.03 แบบมาตรฐานการเสริมเสาเอ็น / คานทับหลัง (M6 · ไม่มีในต้นฉบับ ท12)

Earth 21 ธ.ค. 2569 (รอบ 2): เอาหน้าตัด/คานใต้เคาน์เตอร์/ตาราง/รูปด้านตัวอย่าง/รูปการยึดออก → แบบมาตรฐาน 8 แบบตามรูปแนบของ Earth
(ระยะระหว่างเสา ค.ส.ล. < 3.00 / 3.00–6.00 · ประตู หน้าต่าง ผนังทึบ BAY WINDOW หน้าต่างห้องน้ำ) + หมายเหตุ (ขนาด/เหล็กจากโมเดล = RB9 ไม่ใช่ RB6 ของรูปแนบ)
- ไม่ใช้ขีดยาว – (cordia.shx ไม่มี) · แบบละช่อง 3x3 (ช่องที่ 9 = หมายเหตุ) ไม่มีเส้นแบ่งแถว (Earth: เส้นเกิน) · ใต้ชื่อแบบ NOT TO SCALE (รูปแนบเขียน 1:10 ซึ่งไม่ตรง)
- ชิ้น ค.ส.ล. แรเงา ANSI31 สี 8 ขอบสี 7 · ผนังก่อขอบสี 2 · แนวก่ออิฐยัด 45° = แถบ ANSI37
- เหล็กเสาเอ็น/ทับหลังอยู่ในหมายเหตุสมาชิก (โมเดลไม่มีสเปกใน design) · groups() ใช้สรุปขนาด/เหล็กที่ใช้จริง
พิกัดบนแผ่น = มม. จากมุมล่างซ้ายกรอบ (กรอบ 1:20 · Pen ของ fdetail)
"""
import math, re
from collections import Counter, defaultdict
from shapely.geometry import box
from shapely.ops import unary_union
from common.core import wrap
from .fdetail import Pen
from .sdetail import hatch, break_h

NAMES = {'ST': 'เสาเอ็น', 'SA': 'เสาเอ็นข้างช่องเปิด', 'SE': 'เสาเอ็นปลายผนัง', 'SM': 'เสาเอ็นกลางผนัง',
         'LT': 'ทับหลัง', 'LD': 'ทับหลังหัวประตู', 'LS': 'คานเอ็นใต้ช่องเปิด', 'LH': 'คานเอ็นกลางความสูง',
         'LW': 'คานเอ็นยอดผนัง', 'LC': 'คานเอ็นใต้เคาน์เตอร์'}
ORDER = list(NAMES)
LEAD = 1
TXT = 2                      # สีข้อความ (ตาม S.3.01/S.3.02)
WALL_C = 2                   # ขอบผนังก่อ
STD = dict(spacing=2.00, long_wall=3.00, high_wall=3.00, whisker=(6, 0.30, 0.40, 0.50), crack=(9, 0.40))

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




# ---------------- แบบมาตรฐาน 8 แบบ (รูปแนบ Earth 21 ธ.ค.) ----------------
COLS = (8.0, 139.0, 270.0)            # มุมซ้ายช่อง (มม.)
ROWS = (272.0, 190.0, 108.0)          # ขอบบนช่อง
WX, FLOOR, WH, BAND, BEAM, COLW, T = 22.0, 56.0, 36.0, 1.6, 4.0, 2.5, 1.4   # ผนังเริ่ม · พื้นต่ำกว่าขอบบน · สูงผนัง · แถบอิฐยัด · คาน · เสา · เสาเอ็น
LABEL_DX = 10.0                       # ป้ายห่างเสาขวา
PITCH = 2.6                           # ระยะบรรทัด / ความสูงตัวอักษร (Thai cordia.shx มีสระบน-ล่าง · เท่า S.1.01 วัดจาก A.0.01 ต้นฉบับ)

# ชิ้นเสาเอ็น/ทับหลังต่อแบบ (หน่วย: u = สัดส่วนความกว้างผนัง · v = สัดส่วนความสูงผนัง)
# ('v', u, v0, v1) เสาเอ็นตั้งศูนย์กลาง u · ('h', v, u0, u1) ทับหลัง/คานเอ็นศูนย์กลาง v · ('door'|'win'|'pane', u0, u1, v0, v1)
TYPES = [
    dict(n=1, W=40, span='3.00-6.00 m.', note='ช่องเปิดเป็นประตู (ระยะห่าง 3.00-6.00 ม.)',
         parts=[('door', 0.24, 0.76, 0.0, 0.64), ('v', 0.24, 0.0, 0.64), ('v', 0.76, 0.0, 0.64), ('h', 0.66, 0.0, 1.0)]),
    dict(n=2, W=28, span='< 3.00 m.', note='ช่องเปิดเป็นประตู (ระยะห่าง < 3.00 ม.)',
         parts=[('door', 0.20, 0.66, 0.0, 0.64), ('v', 0.20, 0.0, 0.64), ('v', 0.66, 0.0, 0.64), ('h', 0.66, 0.0, 1.0)]),
    dict(n=3, W=40, span='3.00-6.00 m.', note='ช่องเปิดเป็นหน้าต่าง (ระยะห่าง 3.00-6.00 ม.)',
         parts=[('win', 0.24, 0.76, 0.34, 0.64), ('v', 0.24, 0.0, 0.64), ('v', 0.76, 0.0, 0.64), ('h', 0.66, 0.0, 1.0), ('h', 0.32, 0.24, 0.76)]),
    dict(n=4, W=28, span='< 3.00 m.', note='ช่องเปิดเป็นหน้าต่าง (ระยะห่าง < 3.00 ม.)',
         parts=[('win', 0.22, 0.78, 0.34, 0.64), ('v', 0.22, 0.32, 0.66), ('v', 0.78, 0.32, 0.66), ('h', 0.66, 0.0, 1.0), ('h', 0.32, 0.0, 1.0)]),
    dict(n=5, W=40, span='3.00-6.00 m.', note='กรณีเป็นผนังทึบ (ระยะห่าง 3.00-6.00 ม.)',
         parts=[('v', 0.5, 0.0, 1.0), ('h', 0.45, 0.0, 1.0)]),
    dict(n=6, W=28, span='< 3.00 m.', note='กรณีเป็นผนังทึบ (ระยะห่าง < 3.00 ม.)',
         parts=[('h', 0.45, 0.0, 1.0)]),
    dict(n=7, W=40, span='VARIED', note='กรณีเป็น BAY WINDOW ชั้นล่าง ให้เทเสาเอ็นฝังพุกรองวงกบทุกตัว และเทเสาเอ็นทับหลังตามช่องว่างของกรอบหน้าต่าง',
         parts=[('pane', 0.03, 0.25, 0.04, 0.82), ('pane', 0.25, 0.50, 0.04, 0.82), ('pane', 0.50, 0.75, 0.04, 0.82), ('pane', 0.75, 0.97, 0.04, 0.82),
                ('v', 0.03, 0.0, 0.84), ('v', 0.25, 0.0, 0.84), ('v', 0.50, 0.0, 0.84), ('v', 0.75, 0.0, 0.84), ('v', 0.97, 0.0, 0.84),
                ('h', 0.84, 0.0, 1.0), ('h', 0.02, 0.0, 1.0)]),
    dict(n=8, W=22, span='1.50-3.00 m.', note='กรณีเป็นหน้าต่างบานกระทุ้งห้องน้ำ ให้ทำเสาเอ็นทับหลังทั้งบนและล่างของวงกบ',
         parts=[('win', 0.28, 0.72, 0.62, 0.80), ('v', 0.28, 0.60, 0.82), ('v', 0.72, 0.60, 0.82), ('h', 0.82, 0.0, 1.0), ('h', 0.60, 0.0, 1.0)]),
]


def _T(p, txt, xy, h=1.9, align='BOTTOM_LEFT', color=TXT):
    p.T(txt, xy, h=h, align=align, color=color)


def _lead(p, pts, tx, ty, text):
    p.L(list(pts) + [(tx - 0.8, ty)], 'S-ANNO-TEXT', color=LEAD)
    _T(p, text, (tx, ty + 0.5))


def panel(p, t, ox, oy):
    """แบบที่ n หนึ่งช่อง — ผนังระหว่างเสา ค.ส.ล. สองต้น · คาน/อะเสบน · ชิ้นเสาเอ็นทับหลังแรเงา"""
    W = t['W']; xl = ox + WX + COLW; xr = xl + W; yf = oy - FLOOR; yt = yf + WH
    yb0, yb1 = yt + BAND, yt + BAND + BEAM; ytop = yb1 + 4.0
    U = lambda u: xl + u * W; V = lambda v: yf + v * WH
    # พื้นล่าง/บน · เสา ค.ส.ล. · คาน · แถบอิฐยัด 45° · ผนัง
    lab_x = xr + COLW + LABEL_DX
    p.L([(xl - COLW - 6, yf), (lab_x + 36, yf)], 'S-SLAB', color=7)
    p.L([(xl - COLW - 6, yb1), (lab_x + 36, yb1)], 'S-SLAB', color=7)
    for x0 in (xl - COLW, xr):
        p.L([(x0, yf), (x0, ytop)], 'S-COLS', color=7); p.L([(x0 + COLW, yf), (x0 + COLW, ytop)], 'S-COLS', color=7)
    break_h(p, ytop, xl - COLW - 1.5, xr + COLW + 1.5, (xl + xr) / 2)
    p.L([(xl, yb0), (xr, yb0), (xr, yb1), (xl, yb1)], 'S-BEAM', close=True, color=7)
    p.L([(xl, yt), (xr, yt), (xr, yb0), (xl, yb0)], 'S-WALL', close=True, color=7)
    hatch(p, [(xl, yt), (xr, yt), (xr, yb0), (xl, yb0)], 'ANSI37', 8, 0.08 * p.c.scale / 20)
    p.L([(xl, yf), (xr, yf), (xr, yt), (xl, yt)], 'S-WALL', close=True, color=WALL_C)
    # ช่องเปิด
    for q in t['parts']:
        if q[0] in ('door', 'win', 'pane'):
            _, u0, u1, v0, v1 = q
            x0, x1 = U(u0) + T / 2, U(u1) - T / 2; y0 = V(v0) + (T / 2 if v0 > 0 else 0); y1 = V(v1) - T / 2
            p.L([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 'S-WALL', close=True, color=7)
            if q[0] == 'pane':
                p.L([(x0, y0), (x1, y1)], 'S-WALL', color=8); p.L([(x1, y0), (x0, y1)], 'S-WALL', color=8)
            else:
                xm, ym = (x0 + x1) / 2, (y0 + y1) / 2
                p.L([(xm, y0), (x1, ym), (xm, y1), (x0, ym)], 'S-WALL', close=True, color=8)
    # ชิ้นเสาเอ็น/ทับหลัง (union แรเงา)
    rc = []
    for q in t['parts']:
        if q[0] == 'v': rc.append(box(U(q[1]) - T / 2, V(q[2]), U(q[1]) + T / 2, V(q[3]) + (T / 2 if q[3] < 1 else 0)))
        if q[0] == 'h': rc.append(box(U(q[2]), V(q[1]) - T / 2, U(q[3]), V(q[1]) + T / 2))
    rcu = unary_union(rc).intersection(box(xl, yf, xr, yt))
    for g in getattr(rcu, 'geoms', [rcu]):
        hatch(p, [list(g.exterior.coords)[:-1]] + [list(r.coords)[:-1] for r in g.interiors], 'ANSI31', 8, 0.35 * p.k)
    p.poly(rcu, 'S-BEAM', color=7)
    # ป้าย (ขวา)
    _lead(p, [((xl + xr) / 2 - 4, yb1 - 1.0), (lab_x - 4, oy - 2.0)], lab_x, oy - 2.0, 'คาน ค.ส.ล. หรือ อะเส')
    _lead(p, [((xl + xr) / 2 + 2, yt + BAND / 2), (lab_x - 4, oy - 7.2)], lab_x, oy - 7.2, 'แนวก่ออิฐยัด 45 องศา')
    _T(p, 'พื้นชั้นบน , อะเสเหล็ก', (lab_x, yb1 + 0.6))
    _lead(p, [(xr + COLW, yt - 4), (lab_x - 1.5, yt - 4)], lab_x, yt - 4, 'เสา ค.ส.ล.')
    vs = [q for q in t['parts'] if q[0] == 'v']; hs = [q for q in t['parts'] if q[0] == 'h']
    ly = yt - 11.0
    tips = []
    if vs: q = max(vs, key=lambda q: q[1]); tips.append((U(q[1]) + T / 2, V((q[2] + q[3]) / 2)))
    if hs: q = max(hs, key=lambda q: q[1]); tips.append((U(q[3]) - 3.0, V(q[1])))
    for tp in tips: p.L([tp, (lab_x - 5, ly)], 'S-ANNO-TEXT', color=LEAD)
    p.L([(lab_x - 5, ly), (lab_x - 0.8, ly)], 'S-ANNO-TEXT', color=LEAD)
    _T(p, 'เสาเอ็นทับหลัง', (lab_x, ly + 0.5))
    _T(p, 'พื้นชั้นล่าง , พื้นชั้นบน', (lab_x, yf + 0.6))
    # มิติ: สูง (ซ้าย) · ระยะระหว่างศูนย์เสา (ล่าง) + หัวกริด
    p.dim((xl - COLW, yf), (xl - COLW, yt), (ox + 6.0, (yf + yt) / 2), angle=90, text='3.10-3.20 m.')
    xa, xb = xl - COLW / 2, xr + COLW / 2
    p.dim((xa, yf), (xb, yf), ((xa + xb) / 2, yf - 4.5), text=t['span'])
    for x_ in (xa, xb):
        p.L([(x_, yf), (x_, yf - 7.5)], 'S-GRID', color=8)
        p.circle((x_, yf - 9.0), 1.5, layer='S-GRID-IDEN', color=7)
        p.L([(x_ - 0.8, yf - 9.8), (x_ + 0.8, yf - 8.2)], 'S-GRID-IDEN', color=7); p.L([(x_ - 0.8, yf - 8.2), (x_ + 0.8, yf - 9.8)], 'S-GRID-IDEN', color=7)
    # หมายเหตุประจำแบบ (ขวาล่าง) + ชื่อแบบ (ใต้รูป)
    ny = yf - 6.0
    _T(p, 'หมายเหตุ', (lab_x - 4, ny), h=2.0, color=4)
    nw = 128 - (lab_x - 4 - ox); lns = wrap(t['note'], 1.8, nw)
    if len(lns) > 1 and ' (' in t['note']:       # ยาวเกิน → ตัดก่อนวงเล็บ ไม่ให้ "ม.)" ตกบรรทัดเดี่ยว (21 ธ.ค. 2569)
        a_, b_ = t['note'].split(' (', 1); lns = wrap(a_, 1.8, nw) + wrap('(' + b_, 1.8, nw)
    for ln in lns:
        ny -= PITCH * 1.8; _T(p, ln, (lab_x - 4, ny), h=1.8)
    cx = (xa + xb) / 2
    _T(p, f'แบบที่ {t["n"]}', (cx, yf - 17.0), h=2.6, align='BOTTOM_CENTER', color=4)
    p.L([(cx - 11, yf - 17.8), (cx + 11, yf - 17.8)], 'S-ANNO-TITL', color=3)
    _T(p, 'NOT TO SCALE', (cx, yf - 22.0), h=1.7, align='BOTTOM_CENTER')


def notes(m, gs):
    """หมายเหตุรวม — ขนาด/เหล็กจากโมเดล (Earth: ตามโมเดล RB9) + ข้อความอื่นจากรูปแนบ"""
    rb = Counter(g['rb'] for g in gs for _ in range(g['n']) if g['rb'] and g['rb'][0] == 2).most_common(1)
    big = next((g['rb'] for g in gs if g['rb'] and g['rb'][0] >= 4), None)
    sz = Counter(f'{g["sec"].get("b", 0):.2f}x{g["sec"].get("h", 0):.2f}' for g in gs for _ in range(g['n'])).most_common(1)
    out = ['ให้ดำเนินการทำเสาเอ็นทับหลังตามรูปแบบที่ 1-8 ตำแหน่งตามแบบแปลน']
    if rb:
        n, d, sd, ss = rb[0][0]
        s = f'เสาเอ็นทับหลังหนาเท่าผนัง ขนาด {sz[0][0]} ม. เสริมเหล็ก {n}-RB {d} มม. เหล็กลูกโซ่ RB {sd} มม. @{ss:.2f} ม.'
        if big: s += f' ผนังหนาตั้งแต่ 0.20 ม. เสริม {big[0]}-RB {big[1]} มม. ปลอก RB {big[2]} มม. @{big[3]:.2f} ม.'
        out.append(s)
    out += ['เหล็กยืนหรือเหล็กแกนฝังในคอนกรีตไม่น้อยกว่า 0.05 ม. หากเจาะภายหลังให้ใช้ EPOXY',
            'พุกไม้ที่ฝังรองรับวงกบต้องเป็นไม้เนื้อแข็งเท่านั้น',
            f'หนวดกุ้ง RB {STD["whisker"][0]} มม. ยาว {STD["whisker"][1]:.2f} ม. ฝังในเสาและเสาเอ็น @{STD["whisker"][3]:.2f} ม. (ผนังอิฐ) @{STD["whisker"][2]:.2f} ม. (ผนังบล็อก)',
            f'เหล็กกันร้าว RB {STD["crack"][0]} มม. ยาว {STD["crack"][1]:.2f} ม. ที่มุมช่องเปิดทุกมุม',
            'ต้องทิ้งผนังก่ออิฐไว้อย่างน้อย 2 วัน จึงจะก่ออิฐยัด 45 องศาได้',
            'ผนังที่ยอดไม่ชนคานหรืออะเส ให้ทำคานเอ็นยอดผนังตลอดแนว',   # Earth 21 ธ.ค. 2569
            'ระยะหุ้มคอนกรีตและระยะทาบ ดูรายการประกอบแบบโครงสร้าง S.1.01']
    return out


def draw(c):
    p = Pen(c); m = c.m
    gs = groups(m)
    if not gs: return None
    for i, t in enumerate(TYPES): panel(p, t, COLS[i % 3], ROWS[i // 3])
    # ช่องที่ 9: หมายเหตุรวม
    x, y = COLS[2] + 4.0, ROWS[2] - 4.0
    _T(p, 'หมายเหตุ', (x, y), h=2.4, color=4); y -= 1.2
    lines = notes(m, gs)
    for k, ln in enumerate(lines, 1):
        for j, w_ in enumerate(wrap(ln, 1.9, 118.0)):
            y -= PITCH * 1.9; _T(p, (f'{k}. ' if j == 0 else '    ') + w_, (x, y))
    return dict(types=len(TYPES), notes=len(lines), notes_bottom=round(y, 1),
                rebar=[g['rb'] for g in gs][:1])

"""S.2.03–S.2.05 แปลนโครงหลังคาเหล็ก + แบบขยายโครง TRUSS — ลอกจากต้นฉบับ ท12 (20 ธ.ค. 2569)

ค่าจากโมเดล: steel_beam / steel_column / truss_chord / truss_web / rafter / purlin (mark ในโมเดล · แปไม่มี mark → เลขถัดไป)
- ชิ้นในแปลน = สี่เหลี่ยมตามแนวแกน กว้าง = b หน้าตัด (2C มีเส้นประกบกลาง) + wipeout ใต้ชิ้น
- ระดับ: "ล่าง" = อะเสที่ z ต่ำสุด + คอร์ดล่าง truss · "บน" = อะเส z สูงกว่า + คอร์ดบน
  S.2.03 แปลนอะเส: ชิ้นล่างสี 15 + ดั้ง (CX) วงกลมเส้นประ HIDDEN3 สี 1 r 0.20 แรเงา 45° สี 8 + หน้าตัดดั้ง
  S.2.04 แปลนอะเสรับโครงหลังคา: ชิ้นล่างสี 8 · ชิ้นบนสี 2 + แบบขยายโครง TRUSS ใต้แปลน (ฉายแนวแกน x-z · สี 2)
  S.2.05 แปลนโครงสร้างหลังคา: อะเส/truss สี 252 · จันทันสี 15 · แปสี 7 HIDDEN3
- เครื่องหมาย "+" สี 5 ยาว 4 มม. ที่เสา คสล. ที่ขึ้นถึงอะเส · ขอบหลังคา HIDDEN3 สี 1 + "แนวหลังคา" สี 8 กลางขอบด้านนอก
- ป้าย: วงกลม (r 2.73 มม.) + เส้นชี้สี 11 เฉียง (6.96, 10.74 มม.) + เส้นนอน 4 มม. จากจุดบนชิ้นที่ 0.45 ของความยาว (เลี่ยงเส้นกริด)
  ขึ้นบน ยกเว้นชิ้นแนวกริดล่างสุดลงล่าง · ชิ้นทางขวาสุดชี้ไปซ้าย · จันทัน = เส้นนอนผ่านทุกตัว + ขีดเฉียง · แป = เส้นชี้รวมเข้าป้ายเดียว (กลุ่มละ ≤ 6)
- ตารางรายการโครงสร้างเหล็ก (ต้นฉบับเขียน "รายการวัสดุพื้น" = ผิด) ขวาของแปลน: กรอบ 82.5 มม. หัว 10.1 แถวละ 9 มม. วงกลม r 3.37 มม.
  ข้อความ: drawing.struct.steel_legend {mark: ข้อความ} > สร้างจากชนิด + หน้าตัด + ระยะ (roofs[].rafter/purlin.spacing)"""
import math, re
from collections import defaultdict
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union
from common.core import text_w, wipeout
from .common import stacks

R_MM, LEG_R_MM = 2.73, 3.37
LEAD = (6.96, 10.74, 4.0)        # เส้นชี้ dx dy นอน (มม.)
TYPE_TH = {'steel_column': 'ดั้งเหล็ก', 'truss_chord': 'โครง TRUSS', 'steel_beam': 'อะเสเหล็ก', 'rafter': 'จันทันเหล็ก', 'purlin': 'แปเหล็กกล่อง'}
ORDER = ('steel_column', 'truss_chord', 'steel_beam', 'rafter', 'purlin')


def data(m):
    nd = {n['id']: n for n in m.get('nodes', [])}; secs = {s['id']: s for s in m.get('sections', [])}
    out = []
    for x in m.get('members', []):
        if x['type'] not in ('steel_beam', 'steel_column', 'truss_chord', 'truss_web', 'rafter', 'purlin'): continue
        i, j = nd[x['i']], nd[x['j']]
        out.append(dict(x=x, t=x['type'], p=(i['x'], i['y'], i['z']), q=(j['x'], j['y'], j['z']), s=secs.get(x['section'], {}), mark=x.get('mark')))
    nums = [int(o['mark']) for o in out if str(o['mark'] or '').isdigit()]
    nxt = (max(nums) + 1) if nums else 1
    for o in out:   # แปไม่มี mark → เลขถัดไป (ต้นฉบับ ท12: 4)
        if not o['mark'] and o['t'] == 'purlin': o['mark'] = str(nxt)
    return out


def levels(ms):
    bz = [min(o['p'][2], o['q'][2]) for o in ms if o['t'] == 'steel_beam']
    z0 = min(bz) if bz else 0
    low = [o for o in ms if (o['t'] == 'steel_beam' and abs(o['p'][2] - z0) < 0.05) or (o['t'] == 'truss_chord' and abs(o['p'][2] - o['q'][2]) < 1e-3 and min(o['p'][2], o['q'][2]) <= z0 + 0.05)]
    high = [o for o in ms if o['t'] in ('steel_beam', 'truss_chord') and o not in low]
    return low, high


def merge(ms):
    """ชิ้นต่อกันแนวเดียว (คอร์ด truss แบ่งท่อน) → เส้นเดียว: [(mark, p, q, sec, t)]"""
    g = defaultdict(list)
    for o in ms:
        hz = abs(o['p'][1] - o['q'][1]) < 1e-4
        g[(o['mark'], o['x']['section'], hz, round(o['p'][1] if hz else o['p'][0], 4))].append(o)
    out = []
    for (mk, sec, hz, ax), lst in g.items():
        iv = sorted((min(a, b), max(a, b)) for o in lst for a, b in [((o['p'][0], o['q'][0]) if hz else (o['p'][1], o['q'][1]))])
        cur = None
        for a, b in iv:
            if cur and a <= cur[1] + 1e-3: cur[1] = max(cur[1], b)
            else:
                if cur: out.append((mk, cur, hz, ax, lst[0]))
                cur = [a, b]
        if cur: out.append((mk, cur, hz, ax, lst[0]))
    return [dict(mark=mk, p=(a, ax) if hz else (ax, a), q=(b, ax) if hz else (ax, b), o=o) for mk, (a, b), hz, ax, o in out]


def foot(p, q, w):
    return LineString([p[:2], q[:2]]).buffer(w / 2, cap_style=2, join_style=2)


def draw_member(c, p, q, sec, color, lt='Continuous', mask=True, layer='S-STEL'):
    w = sec.get('b', 0.05); g = foot(p, q, w)
    if g.is_empty: return g
    pts = list(g.exterior.coords)[:-1]
    if mask: wipeout(c.msp, pts, layer)
    A = dict(color=color, linetype=lt)
    if lt != 'Continuous': A['ltscale'] = 6 * c.k
    c.L(pts, layer, close=True, **A)
    if str(sec.get('id', '')).startswith('2C'): c.L([p[:2], q[:2]], layer, **A)   # 2C ประกบคู่: เส้นกลาง
    return g


def bubble(c, txt, ctr, r_mm=R_MM, h_mm=2.0):
    k = c.k; r = r_mm * k
    wipeout(c.msp, [(ctr[0] + r * math.cos(t * math.pi / 16), ctr[1] + r * math.sin(t * math.pi / 16)) for t in range(32)], 'S-ANNO-SYMB')
    c.msp.add_circle(ctr, r, dxfattribs={'layer': 'S-ANNO-SYMB', 'color': 15})
    c.T(txt, ctr, h=h_mm * k, layer='S-ANNO-TEXT', style=f'1-{c.scale}').dxf.color = 3


def leader(c, pts):
    from ezdxf.math import Vec2
    k = c.k
    c.L(pts, 'S-ANNO-TEXT', color=11)
    t, e = Vec2(pts[0]), Vec2(pts[1]); dv = (t - e).normalize(); ov = dv.orthogonal()
    c.msp.add_solid([tuple(t), tuple(t - dv * 2.0 * k + ov * 0.5 * k), tuple(t - dv * 2.0 * k - ov * 0.5 * k)], dxfattribs={'layer': 'S-ANNO-TEXT', 'color': 11})


def tag(c, mark, at, dx=1, dy=1):
    """ป้ายวงกลม + เส้นชี้ (ต้นฉบับ SPEC_D)"""
    k = c.k; a, b, l = LEAD
    e = (at[0] + dx * a * k, at[1] + dy * b * k); f = (e[0] + dx * l * k, e[1])
    leader(c, [at, e, f]); bubble(c, mark, (f[0] + dx * R_MM * k, f[1]))


def anchor(c, mm, f=0.45):
    """จุดบนชิ้นที่สัดส่วน f เลี่ยงเส้นกริด ≥ 0.25"""
    gx = [g['coord'] for g in c.P.gx]; gy = [g['coord'] for g in c.P.gy]
    (x0, y0), (x1, y1) = mm['p'][:2], mm['q'][:2]
    for d in (0, 0.06, -0.06, 0.12, -0.12, 0.18, -0.18):
        t = f + d; x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
        hz = abs(y1 - y0) < 1e-4
        if all(abs((x if hz else y) - g) > 0.25 for g in (gx if hz else gy)): return (x, y)
    return (x0 + (x1 - x0) * f, y0 + (y1 - y0) * f)


def ref_note(c, mm, txt):
    """ป้ายชี้ข้อความ (ไม่มีวงกลมเบอร์) — เลื่อนจุดชี้ให้ข้อความไม่พาดเส้นกริด"""
    k = c.k; a, b, l = LEAD; h = 2.0 * k; w = text_w(txt, h); gx = [g['coord'] for g in c.P.gx]
    for f in (0.45, 0.35, 0.25, 0.2, 0.6, 0.7):
        at = anchor(c, mm, f); dx, dy = tag_dir(c, at)
        e = (at[0] + dx * a * k, at[1] + dy * b * k); q = (e[0] + dx * l * k, e[1]); tx = q[0] + dx * 1.0 * k
        lo, hi = sorted((at[0], tx + dx * w))
        if not any(lo - k < g < hi + k for g in gx if abs(g - at[0]) > 0.15): break
    leader(c, [at, e, q])
    c.T(txt, (tx, q[1]), h=h, layer='S-ANNO-TEXT', align='MIDDLE_LEFT' if dx > 0 else 'MIDDLE_RIGHT', style=f'1-{c.scale}').dxf.color = 2


def tag_dir(c, at):
    gx = [g['coord'] for g in c.P.gx]; gy = [g['coord'] for g in c.P.gy]
    return (-1 if at[0] > max(gx) - 0.5 else 1), (-1 if at[1] <= min(gy) + 0.01 else 1)


def roof_outline(c):
    k = c.k
    for r in c.m.get('roofs', []):
        pts = [tuple(p[:2]) for p in r.get('outline') or []]
        if len(pts) < 3: continue
        c.L(pts, 'S-STEL', close=True, color=1, linetype='HIDDEN3', ltscale=6 * k)
        for a, b in zip(pts, pts[1:] + pts[:1]):
            mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2; ln = math.hypot(b[0] - a[0], b[1] - a[1])
            ux, uy = (b[0] - a[0]) / ln, (b[1] - a[1]) / ln; nx, ny = uy, -ux       # CCW → นอก = ขวามือ
            if sum((p_[0] - pts[0][0]) * 0 for p_ in pts) == 0 and Polygon(pts).contains(Point(mx + nx * 0.1, my + ny * 0.1)): nx, ny = -nx, -ny
            rot = 90 if abs(ux) < 0.5 else 0
            off = 2.2 * k
            e = c.T('แนวหลังคา', (mx + nx * off, my + ny * off), h=2.0 * k, layer='S-ANNO-TEXT', rot=rot, style=f'1-{c.scale}'); e.dxf.color = 8


def col_marks(c, ztop):
    k = c.k; n = 0
    for (x, y), st in stacks(c.m).items():
        if max(z1 for _, z1, _ in st) < ztop - 0.3: continue
        h = 2.0 * k
        c.L([(x - h, y), (x + h, y)], 'S-COLS'); c.L([(x, y - h), (x, y + h)], 'S-COLS'); n += 1
    c.info['col_marks'] = n


LEG_AT_MM = (320.6, 241.3)        # มุมซ้ายบนตาราง จากมุมซ้ายล่างกรอบ (มม. · ต้นฉบับ S.2.03–S.2.05 ตำแหน่งเดียวกันทุกแผ่น)


def legend(c, ms):
    """ตารางรายการโครงสร้างเหล็ก — ตำแหน่งคงที่ในกรอบ (เรียกหลังจัดกรอบ)"""
    k, m = c.k, c.m; ov = ((m.get('drawing') or {}).get('struct') or {}).get('steel_legend') or {}
    rf = (m.get('roofs') or [{}])[0]
    rows = {}
    for t in ORDER:
        for o in ms:
            if o['t'] != t or not o['mark'] or o['mark'] in rows: continue
            sec = o['s'].get('id') or o['x']['section']
            r_ = re.match(r'^(2?C|BOX)(.*)$', sec)
            st = (f"{r_.group(1)} - {r_.group(2)} มม." if r_.group(1) != 'BOX' else f"{r_.group(2)} มม.") if r_ else sec
            if t == 'truss_chord': txt = f"{TYPE_TH[t]} รับจันทัน (ดูแบบขยายแผ่นที่ {c.truss_sheet})"
            elif t == 'rafter': txt = f"{TYPE_TH[t]} {st} @{(rf.get('rafter') or {}).get('spacing', 0):.2f} ม."
            elif t == 'purlin': txt = f"{TYPE_TH[t]} {st} @{(rf.get('purlin') or {}).get('spacing', 0):.2f} ม."
            else: txt = f"{TYPE_TH[t]} {st}"
            rows[o['mark']] = ov.get(o['mark'], txt)
    x0 = c.lay['ox'] + LEG_AT_MM[0] * k; x1 = x0 + 82.5 * k; yt = c.lay['oy'] + LEG_AT_MM[1] * k
    hb = yt - 10.1 * k; yb = hb - (6.1 + 9.0 * (len(rows) - 1) + 7.8) * k
    c.L([(x0, hb), (x1, hb), (x1, yt), (x0, yt)], 'S-ANNO-TEXT', close=True, color=1)
    c.L([(x0, yb), (x1, yb), (x1, hb), (x0, hb)], 'S-ANNO-TEXT', close=True, color=1)
    c.T('รายการโครงสร้างเหล็ก', ((x0 + x1) / 2, (yt + hb) / 2), h=3.0 * k, layer='S-ANNO-TEXT', style=f'1-{c.scale}').dxf.color = 3
    y = hb - 6.1 * k
    for mk, txt in rows.items():
        bubble(c, mk, (x0 + 6.5 * k, y), r_mm=LEG_R_MM, h_mm=2.47)
        e = c.T(txt, (x0 + 12.6 * k, y), h=2.0 * k, layer='S-ANNO-TEXT', align='MIDDLE_LEFT', style=f'1-{c.scale}'); e.dxf.color = 7
        w = text_w(txt, 2.0 * k); room = 82.5 * k - 14.1 * k
        if w > room: e.dxf.width = max(0.7, room / w)   # ยาวเกินกรอบ → บีบความกว้าง (ต้นฉบับล้นกรอบ)
        y -= 9.0 * k
    c.info['legend'] = list(rows)
    return (x0, yb, x1, yt)


def legend_right(c):
    """ขอบขวาตาราง (ก่อนจัดกรอบ · ใช้รวมในกรอบรูป) = กริดขวาสุด + 30.6 + 82.5 มม."""
    return max(g['coord'] for g in c.P.gx) + (30.6 + 82.5) * c.k


def cx_symbol(c, o):
    """ดั้ง: วงกลมเส้นประ r 0.20 + แรเงา 45° + หน้าตัด"""
    k = c.k; x, y = o['p'][0], o['p'][1]; r = 0.2 * c.scale / 50
    h = c.msp.add_hatch(color=8, dxfattribs={'layer': 'S-CONC-HATC'})
    h.set_pattern_fill('ANSI31', color=8, scale=1.0)
    h.set_pattern_definition([[45, (0, 0), (-0.02 / math.sqrt(2), 0.02 / math.sqrt(2)), []]])
    h.paths.add_polyline_path([(x + r * math.cos(t * math.pi / 24), y + r * math.sin(t * math.pi / 24)) for t in range(48)], is_closed=True)
    c.msp.add_circle((x, y), r, dxfattribs={'layer': 'S-STEL', 'color': 1, 'linetype': 'HIDDEN3', 'ltscale': 6 * k})
    b = o['s'].get('b', 0.1) / 2; hh = o['s'].get('h', 0.1) / 2
    pts = [(x - b, y - hh), (x + b, y - hh), (x + b, y + hh), (x - b, y + hh)]
    wipeout(c.msp, pts, 'S-STEL'); c.L(pts, 'S-STEL', close=True, color=15)
    if str(o['s'].get('id', '')).startswith('2C'): c.L([(x, y - hh), (x, y + hh)], 'S-STEL', color=15)


def plan_203(c):
    ms = data(c.m); low, high = levels(ms); c.steel = ms
    roof_outline(c)
    for mm in merge(low): draw_member(c, mm['p'], mm['q'], mm['o']['s'], 15)
    posts = [o for o in ms if o['t'] == 'steel_column']
    for o in posts: cx_symbol(c, o)
    col_marks(c, min(o['p'][2] for o in low) if low else 0)
    n = 0
    for mm in merge(low):
        at = anchor(c, mm); tag(c, mm['mark'], at, *tag_dir(c, at)); n += 1
    for o in posts:
        at = (o['p'][0], o['p'][1]); dx, dy = tag_dir(c, at)
        tag(c, o['mark'], at, dx, 1); n += 1
    c.info['tags'] = n


def plan_204(c):
    ms = data(c.m); low, high = levels(ms); c.steel = ms
    roof_outline(c)
    for mm in merge(low): draw_member(c, mm['p'], mm['q'], mm['o']['s'], 8)
    for mm in merge(high): draw_member(c, mm['p'], mm['q'], mm['o']['s'], 2)
    col_marks(c, min(o['p'][2] for o in low) if low else 0)
    n = 0
    for mm in merge(high):
        at = anchor(c, mm, 0.44); tag(c, mm['mark'], at, *tag_dir(c, at)); n += 1
    # อะเสชิ้นล่างในแผ่นนี้เป็นเส้นอ้างอิง (ชิ้นเดียวกับ S.2.03) → เขียนอ้างแผ่น ไม่ติดเบอร์ซ้ำ กันนับเป็นอะเสอีกชั้น (Earth 22 ธ.ค. 2569)
    # ข้าม truss และชิ้นที่ถูกชิ้นบนทับในแปลน
    over = unary_union([foot(mm['p'], mm['q'], mm['o']['s'].get('b', 0.05)) for mm in merge(high)]); nr = 0
    for mm in merge(low):
        f = foot(mm['p'], mm['q'], mm['o']['s'].get('b', 0.05))
        if mm['o']['t'] != 'steel_beam' or f.intersection(over).area > 0.5 * f.area: continue
        ref_note(c, mm, 'อะเสตาม S.2.03'); nr += 1
    c.info['ref_notes'] = nr
    c.info['tags'] = n


def plan_205(c):
    ms = data(c.m); low, high = levels(ms); c.steel = ms; k = c.k
    roof_outline(c)
    for mm in merge(low + high): draw_member(c, mm['p'], mm['q'], mm['o']['s'], 252)
    raf = merge([o for o in ms if o['t'] == 'rafter']); pur = merge([o for o in ms if o['t'] == 'purlin'])
    for mm in raf: draw_member(c, mm['p'], mm['q'], mm['o']['s'], 15)
    for mm in pur: draw_member(c, mm['p'], mm['q'], mm['o']['s'], 7, lt='HIDDEN3')
    col_marks(c, min(o['p'][2] for o in low) if low else 0)
    rf = (c.m.get('roofs') or [{}])[0]; ol = rf.get('outline') or []
    xr = max(p[0] for p in ol); y0 = min(p[1] for p in ol); y1 = max(p[1] for p in ol)
    n = 0
    if raf:   # จันทัน: เส้นนอนผ่านทุกตัว + ขีดเฉียงจากจันทัน
        ys = sorted(mm['p'][1] for mm in pur)
        tgt = y0 + 0.3 * (y1 - y0)
        gaps = [(a, b) for a, b in zip(ys, ys[1:])] or [(y0, y1)]
        a, b = min(gaps, key=lambda g: abs((g[0] + g[1]) / 2 - tgt)); yy = (a + b) / 2 - 0.07 * c.scale / 50
        xs = sorted(mm['p'][0] for mm in raf)
        for x in xs: leader(c, [(x, yy), (x + 0.092 * c.scale / 50, yy + 0.148 * c.scale / 50)])
        yl = yy + 0.148 * c.scale / 50; xe = xr + 0.387 * c.scale / 50
        c.L([(xs[0] + 0.092 * c.scale / 50, yl), (xe, yl)], 'S-ANNO-TEXT', color=11)
        bubble(c, raf[0]['mark'], (xe + R_MM * k, yl)); n += 1
    if pur:   # แป: แบ่งกลุ่มเหนือ/ใต้เส้นจันทัน (กลุ่มละ ≤ 6) · เส้นชี้รวมเข้าป้ายที่กลางช่องใต้ค่ากลางกลุ่ม (ต้นฉบับ: 3 ล่าง 6 บน)
        ys = sorted(pur, key=lambda mm: mm['p'][1]); yr = yy if raf else -1e9
        grp = []
        for part in ([mm for mm in ys if mm['p'][1] < yr], [mm for mm in ys if mm['p'][1] >= yr]):
            if not part: continue
            ng = math.ceil(len(part) / 6); size = math.ceil(len(part) / ng)
            grp += [part[i * size:(i + 1) * size] for i in range(ng)]
        xa = xr - 0.575 * c.scale / 50; xb = xr - 0.227 * c.scale / 50; xe = xr + 0.387 * c.scale / 50
        for g in grp:
            v = [mm['p'][1] for mm in g]; i = max(0, (len(v) - 1) // 2 - 1)
            yb = (v[i] + v[i + 1]) / 2 if len(v) > 1 else v[0]
            for mm in g: leader(c, [(xa, mm['p'][1]), (xb, yb)])
            c.L([(xb, yb), (xe, yb)], 'S-ANNO-TEXT', color=11)
            bubble(c, g[0]['mark'], (xe + R_MM * k, yb)); n += 1
    c.info['tags'] = n


def truss_elev(c, y_top):
    """แบบขยายโครง TRUSS (ฉาย x-z) ใต้แปลน: ยอดคอร์ดบนที่ y_top · สี 2 · ป้ายหน้าตัด + มิติช่วง (nEQ = L) + สูง"""
    k = c.k; ms = [o for o in c.steel if o['t'] in ('truss_chord', 'truss_web')]
    if not ms: return None
    zt = max(max(o['p'][2], o['q'][2]) + o['s'].get('h', 0.075) / 2 for o in ms)
    zb = min(min(o['p'][2], o['q'][2]) - o['s'].get('h', 0.075) / 2 for o in ms)
    Y = lambda z: y_top - (zt - z)
    ch = [o for o in ms if o['t'] == 'truss_chord']; wb = [o for o in ms if o['t'] == 'truss_web']
    # มุมเสมอ: เสาปลาย (เว็บดิ่งที่ปลายคอร์ดล่าง) → คอร์ดล่างยืดถึงผิวนอกเสา · เว็บอื่นตัดเฉพาะในกรอบ truss
    bx = [v for o in ch if abs(o['p'][2] - o['q'][2]) < 1e-3 and min(o['p'][2], o['q'][2]) < zt - 0.1 for v in (o['p'][0], o['q'][0])]
    bx0, bx1 = (min(bx), max(bx)) if bx else (None, None)
    post = lambda o: abs(o['p'][0] - o['q'][0]) < 1e-3 and bx and min(abs(o['p'][0] - bx0), abs(o['p'][0] - bx1)) < 1e-3
    hw = {round(o['p'][0], 4): o['s'].get('b', o['s'].get('h', 0.075)) / 2 for o in wb if post(o)}
    def ext(o):
        p, q = [o['p'][0], o['p'][2]], [o['q'][0], o['q'][2]]
        if abs(p[1] - q[1]) < 1e-3 and min(p[1], q[1]) < zt - 0.1:
            for e in (p, q):
                w = hw.get(round(e[0], 4), 0)
                if w and abs(e[0] - bx0) < 1e-3: e[0] -= w
                if w and abs(e[0] - bx1) < 1e-3: e[0] += w
        return foot((p[0], Y(p[1])), (q[0], Y(q[1])), o['s'].get('h', 0.075))
    chg = unary_union([ext(o) for o in ch])
    for g in getattr(chg, 'geoms', [chg]): c.L(list(g.exterior.coords)[:-1], 'S-STEL', close=True, color=2)
    pg = unary_union([foot((o['p'][0], Y(o['p'][2])), (o['q'][0], Y(o['q'][2])), 2 * hw[round(o['p'][0], 4)]) for o in wb if post(o)])
    env = sbox(bx0 - hw.get(round(bx0, 4), 0), Y(zb), bx1 + hw.get(round(bx1, 4), 0), Y(zt)) if bx else None
    for o in wb:
        g = foot((o['p'][0], Y(o['p'][2])), (o['q'][0], Y(o['q'][2])), o['s'].get('h', 0.038)).difference(chg)
        if not post(o):
            if not pg.is_empty: g = g.difference(pg)
            if env is not None: g = g.intersection(env)
        for q in getattr(g, 'geoms', [g]):
            if q.is_empty or q.geom_type != 'Polygon' or q.area < 1e-6: continue
            c.L(list(q.exterior.coords)[:-1], 'S-STEL', close=True, color=2)
    x0 = min(min(o['p'][0], o['q'][0]) for o in ch); x1 = max(max(o['p'][0], o['q'][0]) for o in ch)
    yt, yb = Y(zt), Y(zb)
    # มิติบน: ชายคา + ช่วงกริด "nEQ = L" (n = ช่องตามจุดต่อคอร์ดล่าง)
    gx = sorted(g['coord'] for g in c.P.gx); nodes = sorted({round(v, 4) for o in wb for v in (o['p'][0], o['q'][0])})
    cuts = [x0] * (x0 < gx[0] - 0.05) + gx + [x1] * (x1 > gx[-1] + 0.05)
    base = yt + 9.0 * k
    for a, b in zip(cuts, cuts[1:]):
        n = len([v for v in nodes if a - 1e-3 <= v <= b + 1e-3]) - 1
        txt = f'{n}EQ = {b - a:.2f}' if a in gx and b in gx and n > 1 else None
        d = c.msp.add_linear_dim(base=(a, base), p1=(a, yt), p2=(b, yt), dimstyle=c.dimname, text=txt or '<>', dxfattribs={'layer': 'S-ANNO-DIMS'}); d.render()
    d = c.msp.add_linear_dim(base=(x0 - 7 * k, yb), p1=(x0, yb), p2=(x0, yt), angle=90, dimstyle=c.dimname, dxfattribs={'layer': 'S-ANNO-DIMS'}); d.render()
    # ป้ายหน้าตัดครบทุกส่วน (ผลตรวจรอบ 1.1 S-05): คอร์ดบน · คอร์ดล่าง+ตั้งริมซ้าย · ตั้งและค้ำที่เหลือ · ตั้งริมขวา
    def name(o):
        r_ = re.match(r'^BOX(\d+)x(\d+)x([\d.]+)$', o['s'].get('id', '') or o['x']['section'])
        return f'เหล็กกล่อง {r_.group(1)}x{r_.group(2)}x{r_.group(3)} มม.' if r_ else (o['s'].get('name') or o['x']['section'])
    h = 2.0 * k; n = 0; g1 = 1.0 * k; ylab = yb - 6 * k
    mid = lambda o: ((o['p'][0] + o['q'][0]) / 2, Y((o['p'][2] + o['q'][2]) / 2))
    is_low = lambda o: abs(o['p'][2] - o['q'][2]) < 1e-3 and min(o['p'][2], o['q'][2]) < zt - 0.1
    top = [o for o in ch if not is_low(o)]; low = [o for o in ch if is_low(o)]
    ends = sorted((o for o in wb if post(o)), key=lambda o: o['p'][0]); rest = [o for o in wb if not post(o)]

    def label(txt, x, y, tips, right=False):
        for t in tips: leader(c, [t, (x + (g1 if right else -g1), y)])
        e = c.T(txt, (x, y), h=h, layer='S-ANNO-TEXT', align='MIDDLE_RIGHT' if right else 'MIDDLE_LEFT', style=f'1-{c.scale}'); e.dxf.color = 2
        return 1

    if top: n += label('คอร์ดบน ' + name(top[0]), gx[0] + 1.2, yt + 4.5 * k, [(gx[0] + 0.5, yt - top[0]['s'].get('h', 0.075) / 2)])
    if low:
        same = bool(ends) and ends[0]['x']['section'] == low[0]['x']['section']
        x = bx0 + 9.0 * k
        n += label(('คอร์ดล่างและตั้งริม ' if same else 'คอร์ดล่าง ') + name(low[0]), x, ylab,
                   [(x + 3.0 * k, yb + low[0]['s'].get('h', 0.075) / 2)] + ([mid(ends[0])] if same else []))
    if rest:
        sec = max({o['x']['section'] for o in rest}, key=lambda q: sum(o['x']['section'] == q for o in rest))
        lst = [o for o in rest if o['x']['section'] == sec]; x = bx0 + 0.41 * (bx1 - bx0) if bx else gx[0] + 1.2
        tips = [min(q, key=lambda o: abs(mid(o)[0] - x + 6 * k)) for q in ([o for o in lst if abs(o['p'][0] - o['q'][0]) < 1e-3], [o for o in lst if abs(o['p'][0] - o['q'][0]) >= 1e-3]) if q]
        n += label('ตั้งและค้ำที่เหลือ ' + name(lst[0]), x, ylab, [mid(o) for o in tips])
    if ends: n += label('ตั้งริม ' + name(ends[-1]), bx1 - 5.0 * k, ylab, [mid(ends[-1])], right=True)
    c.info['truss'] = dict(members=len(ms), labels=n)
    return (x0 - 12 * k, yb - 10 * k, x1, base + 4 * k)

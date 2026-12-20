"""S.2.01 แปลนฐานราก เสาตอม่อ — ลอกจากต้นฉบับ ท12 (20 ธ.ค. 2569)

- ฐานแผ่ (supports kind spread): ขอบ S-FNDN สี 7 · ตะแกรงเหล็ก S-REBR สี 8 HIDDEN3 (ltscale 5k) ตามสเปก design.supports[].rebar
  bars_x/bars_y [จำนวน, ขนาด]: เส้นริมทั้งสองข้างเป็นกรอบสี่เหลี่ยมที่ระยะหุ้ม COVER 0.05 · เส้นในแบ่งเท่า (ต้นฉบับ F1 9 เส้น = กรอบ + 7)
- ตอม่อ (เสาล่างสุดในกอง): ขอบสี 3 + แรเงา 45° สี 8 ถี่ 0.015 (S-CONC-HATC) · เสาที่ต่อขึ้น (หน้าตัดอื่นในกอง) S-COLS สี 5 — ไม่มีเสาต่อขึ้น = ตอม่อแรเงาอย่างเดียว
- ป้าย "<ฐาน>,<เสา>" (เช่น F1,C1) สี 3 สูง 2 มม. มุมซ้ายบนข้อความ: ใต้-ขวาของตอม่อ (ห่างขอบตอม่อ 0.18 มม. · ไม่ล้นขอบฐาน 1.4 มม.) บนข้อความเหนือขอบล่างฐาน 4.6 มม.
- มิติขนาดฐาน: แบบละ 1 ฐาน (คอลัมน์ซ้ายสุด) ด้านซ้าย + ด้านบน/ล่างที่ว่างกว่า (เท่ากันเลือกบน · ไม่ซ้ำช่องกับแบบอื่น) ห่างขอบฐาน 8.9 มม. เส้นช่วย HIDDEN2"""
import math
from shapely.geometry import box as sbox
from common.core import text_w
from .common import stacks, col_marks

COVER = 0.05
HATCH_SP = 0.015                     # แรเงาตอม่อ (ระยะจริง · ต้นฉบับ _USER 0.01 × บล็อก 1.5)
LBL_GAP_MM, LBL_EDGE_MM, LBL_TOP_MM = 0.18, 1.4, 4.6
DIM_MM = 8.9


def footings(m):
    nd = {n['id']: n for n in m.get('nodes', [])}; ds = (m.get('design') or {}).get('supports') or {}; out = []
    for s in m.get('supports', []):
        if s.get('kind') != 'spread' or s.get('node') not in nd: continue
        n = nd[s['node']]
        out.append(dict(s=s, x=n['x'], y=n['y'], b=s['b'], d=s['d'], rb=(ds.get(s['id']) or {}).get('rebar') or {}))
    return out


def extent(m):
    fs = footings(m)
    if not fs: return None
    return (min(f['x'] - f['b'] / 2 for f in fs), min(f['y'] - f['d'] / 2 for f in fs), max(f['x'] + f['b'] / 2 for f in fs), max(f['y'] + f['d'] / 2 for f in fs))


def draw(c):
    msp, k, m = c.msp, c.k, c.m
    secs = {s['id']: s for s in m.get('sections', [])}
    st = stacks(m); marks = col_marks(m)
    lts = 5 * k; th = 2.0 * k; ts = f'1-{c.scale}'
    fs = footings(m); c.footings = fs
    for f in fs:
        x, y, hb, hd = f['x'], f['y'], f['b'] / 2, f['d'] / 2
        c.L([(x - hb, y - hd), (x + hb, y - hd), (x + hb, y + hd), (x - hb, y + hd)], 'S-FNDN', close=True)
        # ตะแกรง: bars_x = เหล็กวางแนว x (เรียงตาม y) · bars_y = แนว y (เรียงตาม x)
        ix0, ix1, iy0, iy1 = x - hb + COVER, x + hb - COVER, y - hd + COVER, y + hd - COVER
        A = dict(linetype='HIDDEN3', ltscale=lts)
        if f['rb'].get('bars_x') or f['rb'].get('bars_y'):
            c.L([(ix0, iy0), (ix1, iy0), (ix1, iy1), (ix0, iy1)], 'S-REBR', close=True, **A)
        nx = (f['rb'].get('bars_x') or [0])[0]; ny = (f['rb'].get('bars_y') or [0])[0]
        for i in range(1, nx - 1):
            yy = iy0 + (iy1 - iy0) * i / (nx - 1); c.L([(ix0, yy), (ix1, yy)], 'S-REBR', **A)
        for i in range(1, ny - 1):
            xx = ix0 + (ix1 - ix0) * i / (ny - 1); c.L([(xx, iy0), (xx, iy1)], 'S-REBR', **A)
        # ตอม่อ + เสาต่อขึ้น
        key = min(st, key=lambda q: math.hypot(q[0] - x, q[1] - y)) if st else None
        ph = 0
        if key and math.hypot(key[0] - x, key[1] - y) < 1e-3:
            s0 = st[key]; sec0 = secs.get(s0[0][2]['section'], {}); pb, pd = sec0.get('b', 0.3) / 2, sec0.get('h', 0.3) / 2; ph = pb
            pts = [(x - pb, y - pd), (x + pb, y - pd), (x + pb, y + pd), (x - pb, y + pd)]
            h = msp.add_hatch(color=8, dxfattribs={'layer': 'S-CONC-HATC'})
            h.set_pattern_fill('ANSI31', color=8, scale=1.0)
            h.set_pattern_definition([[45, (0, 0), (-HATCH_SP / math.sqrt(2), HATCH_SP / math.sqrt(2)), []]])
            h.paths.add_polyline_path(pts, is_closed=True)
            c.L(pts, 'S-COLS', close=True, color=3)
            seen = {s0[0][2]['section']}
            for _, _, x_ in s0[1:]:
                if x_['section'] in seen: continue
                seen.add(x_['section']); sc = secs.get(x_['section'], {}); cb, cd = sc.get('b', 0.2) / 2, sc.get('h', 0.2) / 2
                c.L([(x - cb, y - cd), (x + cb, y - cd), (x + cb, y + cd), (x - cb, y + cd)], 'S-COLS', close=True)
        lab = f"{f['s'].get('mark') or f['s']['id']}" + (f",{marks[key]}" if key in marks else '')
        w = text_w(lab, th)
        lx = x + min(ph + LBL_GAP_MM * k, hb - LBL_EDGE_MM * k - w)
        e = c.T(lab, (lx, y - hd + LBL_TOP_MM * k), h=th, layer='S-ANNO-TEXT', align='TOP_LEFT', style=ts); e.dxf.color = 3
    c.info['footings'] = len(fs); c.info['col_marks'] = sorted(set(marks.values()))
    dims(c, fs)


def dims(c, fs):
    msp, k = c.msp, c.k; E = c.sgrid_E; n = 0
    ov = {'dimltex1': 'HIDDEN2', 'dimltex2': 'HIDDEN2'} if 'HIDDEN2' in c.doc.linetypes else {}
    used = set()
    for mark in sorted({f['s'].get('mark') for f in fs}, key=str):
        grp = [f for f in fs if f['s'].get('mark') == mark]
        xmin = min(f['x'] for f in grp); col = [f for f in grp if abs(f['x'] - xmin) < 1e-3]
        best = None
        for f in col:
            y0, y1 = f['y'] - f['d'] / 2, f['y'] + f['d'] / 2
            above = min([g['y'] - g['d'] / 2 for g in fs if g['y'] - g['d'] / 2 > y1 + 1e-3 and abs(g['x'] - f['x']) < (g['b'] + f['b']) / 2] + [E['top']]) - y1
            below = y0 - max([g['y'] + g['d'] / 2 for g in fs if g['y'] + g['d'] / 2 < y0 - 1e-3 and abs(g['x'] - f['x']) < (g['b'] + f['b']) / 2] + [E['bottom']])
            for side, gap, gid in (('top', above, (f['x'], round(y1, 3), 'up')), ('bottom', below, (f['x'], round(y0, 3), 'dn'))):
                if gap < (DIM_MM + 4) * k: continue
                pair = frozenset([round(y1 if side == 'top' else y0 - gap, 3), round(y1 + gap if side == 'top' else y0, 3)])
                if pair in used: continue
                cand = (gap + (1e-6 if side == 'top' else 0), f, side, pair)
                if best is None or cand[0] > best[0] + 1e-9: best = cand
        if not best: continue
        _, f, side, pair = best; used.add(pair)
        x, y, hb, hd = f['x'], f['y'], f['b'] / 2, f['d'] / 2
        yb = y + hd + DIM_MM * k if side == 'top' else y - hd - DIM_MM * k
        d = msp.add_linear_dim(base=(x, yb), p1=(x - hb, y + hd if side == 'top' else y - hd), p2=(x + hb, y + hd if side == 'top' else y - hd), dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'S-ANNO-DIMS'}); d.render()
        xb = x - hb - DIM_MM * k
        d = msp.add_linear_dim(base=(xb, y), p1=(x - hb, y - hd), p2=(x - hb, y + hd), angle=90, dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'S-ANNO-DIMS'}); d.render()
        n += 2
    c.info['footing_dims'] = n

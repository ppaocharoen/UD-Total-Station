"""ก้อน 2: กริด + หัวกริด + เส้นฉาย (role grid / grid_tag) — ลอกจากต้นฉบับ ท12 A.2.01 (ก้อนกริด 6 ธ.ค. 2569)

- เส้นกริด CENTER2 (A-GRID สี 8) หยุดก่อนแถวมิติ: ยื่นจากขอบอาคาร (รวมชายคา) บน 11 · ซ้าย 11 · ล่าง 6 · ขวา 13.6 มม. (วัดจากต้นฉบับ)
- หัวกริด = บล็อก UD-GRID-TAG (วงกลม r 0.186 ที่ 1:50 + ขีดสั้น สี 11 · ชื่อ ATTRIB สี 5 สูง 0.155) นอกแถวมิติ
  ปลายขีดห่างขอบอาคาร EXT_MM − 3.1 มม. · หัวซ้ายหมุน 90° · ตัวอักษรตั้งตรง
- เส้นฉาย HIDDEN สี 8 (A-GRID): จุดมิติที่ไม่ใช่กริด (c.dim_pts จาก dims.py) ลากจากผิวนอกผนังด้านนั้นถึงปลายเส้นกริด
  + ขอบชายคา (เมื่อหลังคายื่นเกินผนัง > 0.05) ลากเต็มยาวเท่าเส้นกริด · ด้านที่ไม่มีมิติไม่มีเส้นฉาย (Earth 6 ธ.ค. 2569)
"""
from collections import Counter
from shapely.geometry import LineString, box
from .core import *

ROLES = ('grid', 'grid_tag')
END_MM = {'top': 11.0, 'left': 11.0, 'bottom': 6.0, 'right': 13.6}   # ปลายเส้นกริดห่างขอบอาคาร (มม. บนกระดาษ · ต้นฉบับ ท12)
TAG_IN_MM = 3.1                                                     # ปลายขีดหัวกริดเข้ามาจาก EXT_MM


def ends(c):
    k = c.k
    return dict(top=c.y1 + END_MM['top'] * k, bottom=c.y0 - END_MM['bottom'] * k, left=c.x0 - END_MM['left'] * k, right=c.x1 + END_MM['right'] * k)


def draw(c):
    msp, k, P = c.msp, c.k, c.P; E = ends(c)
    blk = 'UD-GRID-TAG' in c.doc.blocks
    base = c.ext - TAG_IN_MM * k
    for g in P.gx:
        x = g['coord']; msp.add_line((x, E['bottom']), (x, E['top']), dxfattribs={'layer': 'A-GRID'})
        tag(c, g['name'], (x, c.y1 + base), 0, blk)
    for g in P.gy:
        y = g['coord']; msp.add_line((E['left'], y), (E['right'], y), dxfattribs={'layer': 'A-GRID'})
        tag(c, g['name'], (c.x0 - base, y), 90, blk)


def tag(c, name, at, rot, blk):
    msp, k = c.msp, c.k; sb = 10 * k
    if not blk:                                                     # ไม่มีคลังสัญลักษณ์ → วงกลมธรรมดา
        cc = (at[0], at[1] + c.r) if rot == 0 else (at[0] - c.r, at[1])
        msp.add_circle(cc, c.r, dxfattribs={'layer': 'A-GRID-IDEN'}); c.T(name, cc, h=3 * k, layer='A-GRID-IDEN'); return
    ins = msp.add_blockref('UD-GRID-TAG', at, dxfattribs={'layer': 'A-GRID-IDEN', 'xscale': sb, 'yscale': sb, 'rotation': rot})
    d = 0.682 * sb; cc = (at[0], at[1] + d) if rot == 0 else (at[0] - d, at[1])
    add_attr(msp, ins, 'N', name, cc, 0.31 * sb, color=5)


def draw_proj(c):
    """เส้นฉาย (เรียกหลัง dims.draw)"""
    msp, P = c.msp, c.P; E = ends(c)
    pts = getattr(c, 'dim_pts', {}) or {}
    gx = [g['coord'] for g in P.gx]; gy = [g['coord'] for g in P.gy]
    body = c.wall
    wb = body.bounds if not body.is_empty else (c.x0, c.y0, c.x1, c.y1)
    A = {'layer': 'A-GRID', 'linetype': 'HIDDEN', 'color': 8}
    n = 0
    eave = {s: v for s, v, w in (('top', c.y1, wb[3]), ('bottom', c.y0, wb[1]), ('left', c.x0, wb[0]), ('right', c.x1, wb[2])) if abs(v - w) > 0.05}
    BAND = 0.35                                                      # ผนังนอกด้านนั้น = ผนังที่อยู่ในแถบนี้จากขอบผนังรวม
    for side, vs in pts.items():
        horiz = side in ('top', 'bottom'); gs = gx if horiz else gy
        face = {'top': wb[3], 'bottom': wb[1], 'left': wb[0], 'right': wb[2]}[side]
        out = 1 if side in ('top', 'right') else -1
        lo, hi = (c.x0, c.x1) if horiz else (c.y0, c.y1)
        got, miss = [], []
        for v in vs:
            if any(abs(v - g) < 1e-3 for g in gs): continue
            if abs(v - lo) < 1e-3 or abs(v - hi) < 1e-3: continue      # ขอบชายคา: วาดเต็มเส้นข้างล่าง
            ln = LineString([(v, wb[1] - 1), (v, wb[3] + 1)] if horiz else [(wb[0] - 1, v), (wb[2] + 1, v)])
            band = (box(v - 1e-3, face - BAND, v + 1e-3, face + 1) if (horiz and out > 0) else
                    box(v - 1e-3, face - 1, v + 1e-3, face + BAND) if horiz else
                    box(face - BAND, v - 1e-3, face + 1, v + 1e-3) if out > 0 else box(face - 1, v - 1e-3, face + BAND, v + 1e-3))
            hit = ln.intersection(body).intersection(band)
            if hit.is_empty: miss.append(v); continue                  # ตรงช่องเปิดในผนังนอก → ผิวผนังนอกแนวเดียวกัน (ข้างล่าง)
            b = hit.bounds; got.append((v, round({'top': b[3], 'bottom': b[1], 'left': b[0], 'right': b[2]}[side], 3)))
        if got:
            common = Counter(f for _, f in got).most_common(1)[0][0]
            got += [(v, common) for v in miss]
        for v, s0 in got:
            p0, p1 = ((v, s0), (v, E[side])) if horiz else ((s0, v), (E[side], v))
            msp.add_line(p0, p1, dxfattribs=A); n += 1
    for side, v in eave.items():
        if side in ('top', 'bottom'): msp.add_line((E['left'], v), (E['right'], v), dxfattribs=A)
        else: msp.add_line((v, E['bottom']), (v, E['top']), dxfattribs=A)
        n += 1
    c.info['grid_proj'] = n

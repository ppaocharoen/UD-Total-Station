"""ก้อน 7: เส้นบอกระยะ (role dims · รายการ 20–22)

กติกาตามต้นฉบับ ท12 A.2.01 (วัด 6 ธ.ค. 2569 · Earth เลือก "ตามต้นฉบับตรงตัว" + "กติกาอัตโนมัติ + รายการแก้ต่อโครงการ")
ด้านยาวของอาคาร (บน/ล่าง เมื่ออาคารกว้างกว่าลึก) มีแถวละเอียด · ด้านแคบ (ซ้าย/ขวา) ไม่มี
แถวเรียงจากในสุดออกนอก ห่างกัน 4 มม. บนกระดาษ (ต้นฉบับ 0.20 ม. ที่ 1:50):
  บน   : ความหนาผนังกั้น (0.10 แยกแถว) → ละเอียด → แบ่งห้อง → กริด + ชายคา → รวม
  ซ้าย : แบ่งห้อง + ชายคา (ไม่มีแถวแบ่งห้อง → ชายคาอยู่แถวกริด) → กริด → รวม
  ล่าง : ละเอียด → ทางลาดรวมชานพัก
  ขวา  : ไม่มี
แถวละเอียด = กริดแรก–สุดท้าย + วงกบช่องเปิด + ผิวผนังกั้นที่มาชนขอบ + ปลายผนังที่เปิดโล่ง + ปลายทางลาด/ชานพัก
  · ไม่เอาปลายผนังที่หยุดชนเสา/กริด (ห่างกริด ≤ 0.15) และรอยต่อผนังแนวเดียวกัน · ปลายทางลาด/ชานพักใกล้กริด ≤ 0.15 ใช้กริด
  · ผนังกั้นที่มีกริดอยู่กลางเนื้อผนัง (ผนังบนกริด) ไม่นับ
แถวแบ่งห้อง = เฉพาะช่วงกริดที่ถูกขอบห้อง (ผืนพื้นต่างกัน) แบ่ง · แก้ต่อโครงการ drawing.dims.split {top|left: [พิกัด]}
ภายในอาคาร (อัตโนมัติ): เคาน์เตอร์ = ความยาว (หน้าเคาน์เตอร์ห่าง 6 มม.) + ความลึกที่ปลายซึ่งชนผนังสั้น (นอกผนัง 6 มม.)
  แก้ต่อโครงการ drawing.dims.add / remove = [[x1, y1, x2, y2], …] (แนวนอน y1 = y2 = ตำแหน่งเส้นมิติ · แนวตั้ง x1 = x2)
รูปแบบ: เส้นช่วย CENTER2 สี 9 (dimltex) · ตัวเลขกึ่งกลางเหนือเส้น (ช่วงแคบในแถวความหนาก็กึ่งกลาง ตามต้นฉบับ)
"""
import os, re, json, math
import ezdxf
from ezdxf.math import Vec2
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union
from common.core import *

ROLES = ('dims',)

EXT_DIM_MM = 7.8                                          # จุดวัดแถวนอกอาคารห่างเส้นมิติ (เส้นช่วยยาว ~0.37 ม. ที่ 1:50 · ต้นฉบับ ท12)
ROW_MM = 4.0                                              # ระยะห่างแถว (มม. บนกระดาษ)
FIRST_MM = {'top': 10.8, 'bottom': 13.4, 'left': 18.8, 'right': 10.8}   # แถวในสุดห่างขอบอาคาร (ต้นฉบับ ท12)
SNAP = 0.15                                               # ปลายผนัง/ทางลาดที่ห่างกริดไม่เกินนี้ → ใช้กริด
CNT_MM = 6.0                                              # มิติความลึกเคาน์เตอร์ห่างผิวผนัง (ไม่มีปลายผนัง/วงกบใกล้ ๆ)
CNT_L_MM = 7.25                                           # มิติความยาวเคาน์เตอร์ห่างหน้าเคาน์เตอร์ (ต้นฉบับ ท12 0.363 ม. ที่ 1:50 — พ้นป้ายผนังกลางผนัง · Earth 8 ธ.ค. 2569)


def _walls(m, P):
    return [w for w in m.get('walls', []) if len(w.get('path') or []) > 1 and w.get('top', 0) > 0.01 and w.get('kind') != 'rc' and w['bottom'] < P.cut]


def _edge(m, P, side):
    ax = 0 if side in ('top', 'bottom') else 1; ox = 1 - ax
    tall = [w for w in _walls(m, P) if w['top'] >= P.cut]
    if not tall: return None
    vals = [q[ox] for w in tall for q in w['path']]
    return max(vals) if side in ('top', 'right') else min(vals)


def _grids(P, horiz):
    return [g['coord'] for g in (P.gx if horiz else P.gy)]


def edge_dims(m, P, side, band=0.35):
    """จุดแถวละเอียดของด้าน side → (pts, thick) · pts = พิกัดตามแนวขอบ (เรียง) · thick = [(a, b)] ความหนาผนังกั้น"""
    horiz = side in ('top', 'bottom'); ax = 0 if horiz else 1; ox = 1 - ax
    edge = _edge(m, P, side)
    gs = _grids(P, horiz)
    if edge is None or not gs: return [], []
    near = lambda v: abs(v - edge) <= band
    near_g = lambda v: any(abs(v - g) <= SNAP + 1e-6 for g in gs)
    walls = _walls(m, P); otype = m.get('opening_types') or {}
    par = [w for w in walls if abs(w['path'][0][ox] - w['path'][-1][ox]) < 1e-6 and near(w['path'][0][ox])]
    mid = lambda w: (w['path'][0][ax] + w['path'][-1][ax]) / 2
    def joint(w, v):                                      # รอยต่อ: ผนังแนวเดียวกันอีกช่วงต่อออกไปอีกฝั่งของจุดนี้
        return any(w2 is not w and any(abs(q[ax] - v) < 1e-3 for q in (w2['path'][0], w2['path'][-1])) and (mid(w2) - v) * (mid(w) - v) < 0 for w2 in par)
    pts, keep, thick = list(gs[:1] + gs[-1:]), set(), []
    for w in par:                                         # ผนังตามแนวขอบ: ปลายที่เปิดโล่ง + วงกบช่องเปิด
        a, b = w['path'][0], w['path'][-1]
        for v in (a[ax], b[ax]):
            if joint(w, v) or near_g(v): continue   # รอยต่อแนวเดียวกัน / ชนเสา-กริด
            pts.append(v)
        L = math.hypot(b[0] - a[0], b[1] - a[1]); d = (b[ax] - a[ax]) / L if L else 0
        for o in m.get('openings', []):
            if o['wall'] == w['id'] and o['type'] in otype:
                hw = otype[o['type']]['w'] / 2; js = [a[ax] + d * (o['at'] - hw), a[ax] + d * (o['at'] + hw)]
                pts += js; keep.update(round(v, 4) for v in js)
    for w in walls:                                       # ผนังกั้นตั้งฉากที่มาชนขอบ (เต็มความสูง)
        a, b = w['path'][0], w['path'][-1]
        if abs(a[ax] - b[ax]) > 1e-6 or w['top'] < P.cut or not (near(a[ox]) or near(b[ox])): continue
        lo, hi = a[ax] - w['t'] / 2, a[ax] + w['t'] / 2
        if any(lo + 1e-3 < g < hi - 1e-3 for g in gs): continue    # ผนังบนกริด
        pts += [lo, hi]; keep.update((round(lo, 4), round(hi, 4))); thick.append((round(lo, 4), round(hi, 4)))
    for lo_, hi_ in ramp_spans(m, side, edge):            # ทางลาด/ชานพัก
        pts += [snap(lo_, gs), snap(hi_, gs)]
    g0, g1 = min(gs), max(gs)
    pts = sorted(round(v, 4) for v in pts if g0 - 1e-6 <= v <= g1 + 1e-6)
    out = []
    for v in pts:                                         # ตัดช่วงจิ๋ว (< 0.08) — เก็บจุดกริด/ผิวผนังกั้น/วงกบไว้
        if not out or v - out[-1] >= 0.08: out.append(v)
        elif any(abs(v - g) < 1e-6 for g in gs) or (v in keep and out[-1] not in keep): out[-1] = v
    thick = sorted({t for t in thick if g0 - 1e-6 <= t[0] and t[1] <= g1 + 1e-6 and t[0] in out and t[1] in out})
    return out, thick


def snap(v, gs):
    g = min(gs, key=lambda g: abs(g - v))
    return g if abs(g - v) <= SNAP + 1e-6 else v


def ramp_spans(m, side, edge, reach=1.3):
    """ช่วงทางลาด/ชานพัก (ผืนพื้นชื่อมี "ทางลาด") ที่อยู่ติดด้านนั้น → [(ต้น, ปลาย)] ตามแนวขอบ"""
    horiz = side in ('top', 'bottom'); ax = 0 if horiz else 1; ox = 1 - ax
    out = []
    for fl in m.get('finishes', []):
        if fl.get('kind') == 'floor' and fl.get('polygon') and re.search('ทางลาด', fl.get('room') or ''):
            xs = [q[ax] for q in fl['polygon']]; ys = [q[ox] for q in fl['polygon']]
            if min(abs(v - edge) for v in ys) <= reach: out.append((min(xs), max(xs)))
    return out


def detail_dim_points(m, P, side, band=0.35):
    """(ชื่อเดิม ให้เทส/สคริปต์) จุดแถวละเอียด — รวมผิวผนังกั้นทั้งสองข้าง"""
    return edge_dims(m, P, side, band)[0]


def room_splits(m, P, side, depth=(0.30, 0.60)):
    """จุดแบ่งห้องตามแนวขอบ: ขอบผืนพื้น (ห้อง) ในแถบ depth เข้าไปจากขอบ ที่ไม่ใกล้กริด · drawing.dims.split[side] แทนได้"""
    ov = ((m.get('drawing') or {}).get('dims') or {}).get('split') or {}
    if side in ov: return sorted(ov[side])
    horiz = side in ('top', 'bottom'); ax = 0 if horiz else 1
    edge = _edge(m, P, side); gs = _grids(P, horiz)
    if edge is None or not gs: return []
    sgn = -1 if side in ('top', 'right') else 1
    a, b = sorted((edge + sgn * depth[0], edge + sgn * depth[1]))
    strip = sbox(-1e3, a, 1e3, b) if horiz else sbox(a, -1e3, b, 1e3)
    bnds = []
    for fl in P.floors():
        if re.search('ทางเดินรอบ|ทางลาด|ชานพัก', fl.get('room') or ''): continue
        g = Polygon(fl['polygon']).buffer(0).intersection(strip)
        for p in polys(g):
            if p.area < 1e-4: continue
            bb = p.bounds; bnds += [bb[ax], bb[ax + 2]]
    lo, hi = min(gs), max(gs)
    return sorted({round(v, 4) for v in bnds if lo + SNAP < v < hi - SNAP and not any(abs(v - g) <= SNAP for g in gs)})


def _jamb(m, walls, line_v, ax, face, s, reach=0.8):
    """ปลายผนัง/วงกบช่องเปิดบนผนังแนว line_v (ตั้งฉากกับผนังสั้น) ที่ถัดจากผิว face ไปทาง s ไม่เกิน reach → พิกัด หรือ None
    (ต้นฉบับ ท12: มิติความลึกเคาน์เตอร์ 0.60 วางที่ปลายผนังหน้าอาคาร/วงกบ — ป้ายผนังอยู่กลางผนังได้ · Earth 8 ธ.ค. 2569)"""
    ots = m.get('opening_types') or {}
    best = None
    for w in walls:
        a, b = w['path'][0], w['path'][-1]
        if abs(a[1 - ax] - b[1 - ax]) > 1e-6 or abs(a[1 - ax] - line_v) > w['t'] / 2 + 0.06: continue
        lo, hi = sorted((a[ax], b[ax]))
        if not (lo - 0.01 <= face <= hi + 0.01): continue
        pts = [lo, hi]
        for o in m.get('openings', []):
            if o.get('wall') != w['id']: continue
            ow = (ots.get(o['type']) or {}).get('w')
            if not ow: continue
            c = (a[ax] + (b[ax] - a[ax]) / max(abs(b[ax] - a[ax]), 1e-9) * o['at'])
            pts += [c - ow / 2, c + ow / 2]
        for v in pts:
            d = (v - face) * s
            if 0.15 < d <= reach and (best is None or d < (best - face) * s): best = v
    return best


def counter_dims(m, P):
    """มิติเคาน์เตอร์อัตโนมัติ → [((x1, y1), (x2, y2))] · ความยาวที่หน้าเคาน์เตอร์ · ความลึกที่ปลายซึ่งชนผนังสั้นตั้งฉาก (วัดนอกผนัง)"""
    out = []
    walls = _walls(m, P)
    for f in m.get('finishes', []):
        if f.get('kind') != 'counter': continue
        shapes = [Polygon(f['polygon'])] if f.get('polygon') else [sbox(*r) for r in f.get('rects') or []]
        for g in shapes:
            x0, y0, x1, y1 = g.bounds
            horiz = (x1 - x0) >= (y1 - y0)
            # ด้านหลังเคาน์เตอร์ = ด้านที่ใกล้ผนังขนานมากกว่า → หน้า = ด้านตรงข้าม
            def wall_d(v, ax):                                 # ผนังเต็มความสูงขนานกับเคาน์เตอร์ที่ทับช่วงเคาน์เตอร์
                lo, hi = (x0, x1) if ax == 0 else (y0, y1)
                ds = [abs(w['path'][0][1 - ax] - v) for w in walls if abs(w['path'][0][1 - ax] - w['path'][-1][1 - ax]) < 1e-6 and w['top'] >= P.cut
                      and min(max(w['path'][0][ax], w['path'][-1][ax]), hi) - max(min(w['path'][0][ax], w['path'][-1][ax]), lo) > 0.10]
                return min(ds) if ds else 9
            if horiz:
                front_hi = wall_d(y0, 0) <= wall_d(y1, 0)      # หลังติดผนังล่าง → หน้าอยู่บน
                out.append(('L', (x0, y1 if front_hi else y0), (x1, y1 if front_hi else y0), +1 if front_hi else -1))
                for xe, s in ((x0, -1), (x1, +1)):             # ปลายชนผนังสั้นตั้งฉาก
                    for w in walls:
                        a, b = w['path'][0], w['path'][-1]
                        if abs(a[0] - b[0]) < 1e-6 and abs(a[0] - xe) <= w['t'] / 2 + 0.06 and min(a[1], b[1]) <= y0 + 0.05 and max(a[1], b[1]) >= y1 - 0.05:
                            fx = a[0] + s * w['t'] / 2
                            out.append(('D', (fx, y0), (fx, y1), s, _jamb(m, walls, y0 if front_hi else y1, 0, fx, s))); break
            else:
                front_hi = wall_d(x0, 1) <= wall_d(x1, 1)
                out.append(('L', (x1 if front_hi else x0, y0), (x1 if front_hi else x0, y1), +1 if front_hi else -1))
                for ye, s in ((y0, -1), (y1, +1)):
                    for w in walls:
                        a, b = w['path'][0], w['path'][-1]
                        if abs(a[1] - b[1]) < 1e-6 and abs(a[1] - ye) <= w['t'] / 2 + 0.06 and min(a[0], b[0]) <= x0 + 0.05 and max(a[0], b[0]) >= x1 - 0.05:
                            fy = a[1] + s * w['t'] / 2
                            out.append(('D', (x0, fy), (x1, fy), s, _jamb(m, walls, x0 if front_hi else x1, 1, fy, s))); break
    return out


def interior_dims(m, P, k):
    """มิติภายใน = อัตโนมัติ (เคาน์เตอร์) − drawing.dims.remove + drawing.dims.add → [((x1, y1), (x2, y2), ระยะจุดวัด)] เส้นมิติจริง"""
    segs = []
    for kind, p1, p2, s, *jb in counter_dims(m, P):
        off = (CNT_L_MM if kind == 'L' else CNT_MM) * k * s   # จุดวัด = ขอบเคาน์เตอร์/ผิวผนัง → เส้นช่วยยาว
        if jb and jb[0] is not None:                      # ความลึกที่ปลาย: เส้นมิติไปอยู่ปลายผนัง/วงกบถัดไป (ต้นฉบับ ท12)
            off = jb[0] - (p1[0] if abs(p1[0] - p2[0]) < 1e-6 else p1[1])
        if abs(p1[1] - p2[1]) < 1e-6: segs.append(((p1[0], p1[1] + off), (p2[0], p2[1] + off), -off))   # แนวนอน
        else: segs.append(((p1[0] + off, p1[1]), (p2[0] + off, p2[1]), -off))                          # แนวตั้ง
    ov = (m.get('drawing') or {}).get('dims') or {}
    def same(s, r):
        (a1, a2), (b1, b2) = s[:2], ((r[0], r[1]), (r[2], r[3]))
        h1, h2 = abs(a1[1] - a2[1]) < 1e-6, abs(b1[1] - b2[1]) < 1e-6
        if h1 != h2: return False
        i, j = (0, 1) if h1 else (1, 0)
        return (abs(sorted((a1[i], a2[i]))[0] - sorted((b1[i], b2[i]))[0]) < 0.02 and abs(sorted((a1[i], a2[i]))[1] - sorted((b1[i], b2[i]))[1]) < 0.02
                and abs(a1[j] - b1[j]) < 0.30)
    segs = [s for s in segs if not any(same(s, r) for r in ov.get('remove') or [])]
    segs += [((r[0], r[1]), (r[2], r[3]), 0.0) for r in ov.get('add') or []]
    return segs


def chain(c, segs, base, horiz, inward=-1, center=False, ext=0.0, dots=True, dot_at=None):
    """แถวมิติจากช่วง [(a, b)] (ช่วงไม่ต่อกันได้) · center=True ตัวเลขกึ่งกลางเสมอ (แถวความหนาผนัง ตามต้นฉบับ)
    · ext = จุดวัดห่างเส้นมิติไปทาง inward (ม.) → ความยาวเส้นช่วย
    · ช่วงแคบกว่าตัวเลขในแถวอื่น: ตัวเลขไว้ใต้เส้นมิติฝั่งอาคาร + ขีดเส้นใต้ · inward = ทิศเข้าหาอาคาร (บน −1 · ล่าง +1 · ซ้าย +1)"""
    msp, k = c.msp, c.k
    gset = [g['coord'] for g in (c.P.gx if horiz else c.P.gy)] if dot_at is None else list(dot_at)   # dot_at: จุดใส่จุดกลม (แบบขยาย: ศูนย์สุขภัณฑ์)
    tw = text_w('0.00', 2 * k) + 1.5 * k; prev_up = False
    dot = 'UD-DIM-DOT' if dots and 'UD-DIM-DOT' in msp.doc.blocks else None   # มิติภายในอาคาร: ขีดเฉียงเสมอ แม้ตรงแนวกริด (ต้นฉบับ ท12 · ข้อ 8 ผู้ตรวจแยก 8 ธ.ค. 2569)
    dflt = msp.doc.dimstyles.get(c.dimname).dxf.dimblk
    n = 0
    for a, b in sorted(set((round(a, 4), round(b, 4)) for a, b in segs)):
        if b - a < 1e-3: continue
        loc = None
        if b - a < tw and not center:
            lift = (3.4 if not prev_up else 6.4) * k * inward; prev_up = not prev_up
            cc = (a + b) / 2; ty_ = base + lift
            loc = (cc, ty_) if horiz else (ty_, cc)
            ul = ty_ - 1.3 * k if horiz else ty_ + 1.3 * k
            hw = text_w('0.00', 2 * k) / 2 + 0.5 * k
            msp.add_line(((cc - hw, ul) if horiz else (ul, cc - hw)), ((cc + hw, ul) if horiz else (ul, cc + hw)), dxfattribs={'layer': 'A-ANNO-DIMS'})
        else: prev_up = False
        if b - a < tw and center:                         # ช่วงแคบ: ขีดต่อเส้นมิตินอกเส้นช่วย 1.5–3 มม. (ต้นฉบับ ท12 · หัวขีดอยู่นอก)
            for p_, q_ in ((a - 1.5 * k, a - 3 * k), (b + 1.5 * k, b + 3 * k)):
                msp.add_line(((p_, base) if horiz else (base, p_)), ((q_, base) if horiz else (base, q_)), dxfattribs={'layer': 'A-ANNO-DIMS'})
            ty_ = base - inward * 2.0 * k                 # ศูนย์ตัวเลขห่างเส้นมิติ 2 มม. (ต้นฉบับ 0.10 ที่ 1:50) — ไม่ชนแถวถัดไป (ภาพ 2 Earth 8 ธ.ค. 2569)
            loc = ((a + b) / 2, ty_) if horiz else (ty_, (a + b) / 2)
        ov = {'dimsah': 1, 'dimblk1': dot if dot and any(abs(a - g) < 1e-4 for g in gset) else dflt,
              'dimblk2': dot if dot and any(abs(b - g) < 1e-4 for g in gset) else dflt}
        pb = base + inward * ext
        if horiz: d_ = msp.add_linear_dim(base=(a, base), p1=(a, pb), p2=(b, pb), location=loc, dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
        else: d_ = msp.add_linear_dim(base=(base, a), p1=(pb, a), p2=(pb, b), angle=90, location=loc, dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
        d_.render(); n += 1
    return n


def pairs(pts): return list(zip(pts, pts[1:]))


def split_bays(gs, splits):
    """ช่วงกริดที่ถูกแบ่ง → ช่วงย่อย (เฉพาะช่วงที่มีจุดแบ่ง)"""
    out = []
    for g0, g1 in pairs(sorted(gs)):
        inn = [v for v in splits if g0 < v < g1]
        if inn: out += pairs([g0] + inn + [g1])
    return out


def draw(c):
    m, P, k = c.m, c.P, c.k
    x0, y0, x1, y1 = c.x0, c.y0, c.x1, c.y1
    gxs, gys = _grids(P, True), _grids(P, False)
    long_h = (x1 - x0) >= (y1 - y0)                       # ด้านยาว = บน/ล่าง
    rows = {}                                             # side → [(segs, center)] เรียงในสุด → นอกสุด
    for side in ('top', 'bottom', 'left', 'right'):
        horiz = side in ('top', 'bottom'); gs = gxs if horiz else gys
        lo_e, hi_e = (x0, x1) if horiz else (y0, y1)
        is_long = horiz == long_h; R = []
        if is_long:
            pts, thick = edge_dims(m, P, side)
            if thick: R.append((thick, True))
            det = [s for s in pairs(pts) if s not in thick]
            if len(det) > 1 or (det and det[0] != (min(gs), max(gs))): R.append((det, False))
        if side in ('top', 'left'):
            sp = split_bays(gs, room_splits(m, P, side))
            oh = [(lo_e, min(gs))] * (lo_e < min(gs) - 0.05) + [(max(gs), hi_e)] * (hi_e > max(gs) + 0.05)   # ชายคา
            if not is_long and sp: R.append((oh + sp, False)); oh = []
            elif sp: R.append((sp, False))
            R.append((oh + pairs(gs), False)); R.append(([(min(gs), max(gs))], False))
        elif is_long:                                     # ด้านยาวฝั่งไม่มีแถวกริด: แถวทางลาดรวมชานพัก
            edge = _edge(m, P, side); rs = ramp_spans(m, side, edge) if edge is not None else []
            if rs: R.append(([(snap(min(a for a, _ in rs), gs), snap(max(b for _, b in rs), gs))], False))
        rows[side] = R
    # จุดมิติต่อด้าน (ก้อนกริด 6 ธ.ค. 2569): grid.draw_proj ลากเส้นฉาย HIDDEN จากผิวอาคารถึงปลายเส้นกริด
    c.dim_pts = {side: sorted(set(round(v, 4) for segs, _ in R for ab in segs for v in ab)) for side, R in rows.items()}
    n = 0
    for side, R in rows.items():
        horiz = side in ('top', 'bottom'); out = 1 if side in ('top', 'right') else -1
        edge = (y1 if side == 'top' else y0) if horiz else (x1 if side == 'right' else x0)
        for i, (segs, center) in enumerate(R):
            base = edge + out * (FIRST_MM[side] + i * ROW_MM) * k
            n += chain(c, segs, base, horiz, -out, center, EXT_DIM_MM * k, dots=not center)   # แถวความหนาผนัง: ขีดเฉียงแม้ตรงกริด (ต้นฉบับ)
    before = len(c.msp)
    for p1, p2, e in interior_dims(m, P, k):              # ภายในอาคาร: e = จุดวัด − เส้นมิติ (เคาน์เตอร์ = ที่ขอบเคาน์เตอร์/ผิวผนัง)
        if abs(p1[1] - p2[1]) < 1e-6: n += chain(c, [tuple(sorted((p1[0], p2[0])))], p1[1], True, +1, True, e, dots=False)
        else: n += chain(c, [tuple(sorted((p1[1], p2[1])))], p1[0], False, +1, True, e, dots=False)
    c.info['dims'] = n
    # มิติภายในเป็นสิ่งกีดขวางของป้ายห้อง/ป้ายผนัง (ก้อนป้าย 6 ธ.ค. 2569: ป้ายทางเข้าทับเลข 1.20 · ป้ายผนังทับ 0.60)
    from ezdxf import bbox as _bb
    from shapely.geometry import LineString as _L, box as _B
    from shapely.ops import unary_union as _U
    g, gl = [], []
    for e in list(c.msp)[before:]:
        if e.dxftype() != 'DIMENSION': continue
        for v in e.virtual_entities():
            if v.dxftype() == 'LINE': gl.append(_L([(v.dxf.start.x, v.dxf.start.y), (v.dxf.end.x, v.dxf.end.y)]).buffer(0.5 * k))
            elif v.dxftype() in ('MTEXT', 'TEXT'):
                b = _bb.extents([v])
                if b.has_data: g.append(_B(b.extmin.x, b.extmin.y, b.extmax.x, b.extmax.y).buffer(0.5 * k))
    c.dim_geo = _U(g + gl) if g or gl else None      # drawdxf รวมเข้า c.obst ก่อนวางคำอธิบาย
    c.dim_lines = _U(gl) if gl else None             # เส้นมิติ/เส้นช่วย/ขีด: ป้ายผนังทับได้ (wipeout · ต้นฉบับ ท12)
    c.dim_text = _U(g) if g else None                # ตัวเลขมิติภายใน: ห้ามทับ

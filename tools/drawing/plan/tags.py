"""ก้อน 8: ป้ายห้อง + ป้ายวัสดุผนัง (role room_tag / wall_tag)"""
import os, re, json, math
import ezdxf
from ezdxf.math import Vec2
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union
from common.core import *

RM_W, RM_WS, RM_H, RM_NAME = 2.277, 1.521, 0.428, 0.641   # ป้ายย่อ (F|ระดับ) กว้าง 1.521 · บล็อกป้ายห้อง UD-RM-TAG (ต้นฉบับ ท12 ที่ 1:100) — ก้อน 2c


def tag_box(room, k, compact=False):
    """กรอบป้ายห้องเทียบจุดวาง (= กลางกรอบ F|ระดับ|C) (x0, x1, y0, y1): เต็ม = ชื่อ + กรอบ · ย่อ = กรอบอย่างเดียว"""
    s = 10 * k; hw = RM_W * s / 2; hh = RM_H * s / 2
    if compact: return -RM_WS * s / 2 - 0.3 * k, RM_WS * s / 2 + 0.3 * k, -hh - 0.3 * k, hh + 0.3 * k   # ป้ายย่อ UD-RM-TAG-S
    tw = text_w(room, 0.2 * s)
    return -max(tw / 2, hw) - 0.3 * k, max(tw / 2, hw) + 0.3 * k, -hh - 0.3 * k, (RM_NAME - RM_H / 2) * s + 2.4 * k


def tag_rect(pt, bb, rot):
    x0, x1, y0, y1 = bb
    return sbox(pt[0] + x0, pt[1] + y0, pt[0] + x1, pt[1] + y1) if not rot else sbox(pt[0] - y1, pt[1] + x0, pt[0] - y0, pt[1] + x1)


def place_tag(pg, obst, room, k, rot, small=False, center=None):
    """หาจุดวางป้ายห้องไม่ให้ทับผนัง/เสา/วงเปิดประตู/ป้ายอื่น (Earth 4 ธ.ค. 2569: ตัวหนังสือห้ามซ้อน)
    ลำดับ: ป้ายเต็มในห้อง → ป้ายย่อ (ไม่มีชื่อ/ฝ้า) ในห้อง → ป้ายเต็มรอบห้อง 1 ม. · คืน (จุด, ย่อ?) หรือ (None, False)"""
    from shapely.geometry import Point
    inner = pg.buffer(-0.03); obs = obst.buffer(1.5 * k)   # เว้นห่างเส้น 1.5 มม.
    c = center if center is not None else (pg.representative_point() if not rot else Point(pg.centroid.x, pg.centroid.y))
    bx0, by0, bx1, by1 = pg.bounds; st = 0.05
    def grid(m):
        xs = [bx0 - m + i * st for i in range(int((bx1 - bx0 + 2 * m) / st) + 1)]; ys = [by0 - m + j * st for j in range(int((by1 - by0 + 2 * m) / st) + 1)]
        return sorted(((x, y) for x in xs for y in ys), key=lambda q: (q[0] - c.x) ** 2 + (q[1] - c.y) ** 2)
    order = ((True, 0, True), (False, 0, True), (False, 1.0, False)) if small else ((False, 0, True), (True, 0, True), (False, 1.0, False))
    for compact, margin, inside in order:   # ห้องเล็ก (< 1.5 ตร.ม. เช่นชานพักทางลาด): ป้ายย่อก่อน ตามต้นฉบับ ท12 — เหลือที่ให้ป้ายผนัง
        bb = tag_box(room, k, compact)
        for q in grid(margin):
            r = tag_rect(q, bb, rot)
            if (inner.contains(r) if inside else True) and not r.intersects(obs): return Point(*q), compact
    return None, False


def tag_tri(apex, nrm, u, s):
    """สามเหลี่ยมป้ายผนัง: ยอดอยู่ที่ apex ชี้เข้าผนัง ฐานห่างออกไปตามทิศ nrm"""
    hT = s * 0.866; b = apex + nrm * hT
    return [tuple(apex), tuple(b + u * (s / 2)), tuple(b - u * (s / 2))]


def wall_tag_block(msp, apex, nrm, num, k):
    """ป้ายผนัง = บล็อก UD-WALL-TAG (ต้นฉบับ ท12: สามเหลี่ยม + wipeout) ยอดที่ apex ชี้เข้าผนัง ตัวอยู่ทาง nrm · เลขตั้งตรง — ก้อน 2c"""
    sb = 10 * k; nrm = Vec2(nrm).normalize()
    ins = msp.add_blockref('UD-WALL-TAG', tuple(apex), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': sb, 'yscale': sb, 'rotation': math.degrees(math.atan2(nrm.y, nrm.x)) + 90})
    add_attr(msp, ins, 'N', str(num), tuple(Vec2(apex) + nrm * (0.204 * sb)), 0.18 * sb)
    return ins


def tri_pts(cx, cy, s):
    hT = s * 0.866
    return [(cx - s / 2, cy - hT / 2), (cx + s / 2, cy - hT / 2), (cx, cy + hT / 2)]


def wall_tags(msp, T, m, P, k, obst, info_hidden=None, drawn=None, soft=None, hard_base=None, cols=None, main_cols=None, dim_lines=None, dim_text=None):
    """ป้ายวัสดุผนัง (สามเหลี่ยมเลข ยอดชี้เข้าผนัง) — **เฉพาะผิวที่เห็นในแปลน** (Earth 6 ธ.ค. 2569)
    - ผิวผนัง finishes ด้าน L/R: วางได้เฉพาะช่วงที่เป็นผนังทึบที่วาดในแปลน (`drawn` = ผนังตัด ∪ ผนังเตี้ย)
      ไม่วางตรงช่องเปิด/ผนังเหนือช่องเปิด/ผนังเหนือระนาบตัด/ผนังเตี้ยใต้เคาน์เตอร์ · ยอดสามเหลี่ยมต้องชี้ถึงผิวนั้นจริง
    - ผิวต่อเนื่องแนวเดียวกัน เลขเดียวกัน ห้องเดียวกัน (ข้ามเสา/ผนังหลายท่อน) = 1 ป้าย (ไม่ถี่)
    - ช่องบล็อก (3 บล็อกช่องลม · 5 บล็อกแก้ว) ติดที่ช่องนั้นด้านนอกอาคาร · ช่องเลขเดียวกันติดกันในผนังเดียว = 1 ป้าย
    คืน (obst ใหม่, จำนวน, รายการที่หาที่ว่างไม่ได้)"""
    from shapely.geometry import Point
    info_hidden = [] if info_hidden is None else info_hidden
    S = 0.398 * 10 * k; gap = 1.0 * k   # ขนาดบล็อก UD-WALL-TAG ต้นฉบับ ท12 (กว้าง 0.398 สูง 0.344 ที่ 1:100) — ก้อน 2c
    walls = {w['id']: w for w in m.get('walls', [])}
    interior = unary_union([sbox(*r_) for c in m.get('finishes', []) if c.get('kind') == 'ceiling' and (c.get('room') or '') != 'ชายคา' for r_ in c.get('rects', [])])
    counters = unary_union([sbox(*r_) for c in m.get('finishes', []) if c.get('kind') == 'counter' for r_ in c.get('rects', [])] + [Polygon(c['polygon']) for c in m.get('finishes', []) if c.get('kind') == 'counter' and c.get('polygon')]).buffer(0.02)
    drawn = drawn if drawn is not None else Polygon()
    hidden = []
    # ผนังเตี้ยที่มีผนัง/แผงอื่นตั้งอยู่บนแนวเดียวกัน (ฐานก่อใต้บล็อกช่องลม/แผงเหล็ก) — ในแปลนไม่ติดป้าย (Earth 6 ธ.ค. 2569)
    stacked = set()
    for w in m.get('walls', []):
        if len(w.get('path') or []) < 2 or w['top'] >= P.cut: continue
        lw = LineString(w['path'])
        for v in m.get('walls', []):
            if v is not w and len(v.get('path') or []) > 1 and abs(v['bottom'] - w['top']) < 0.02 and LineString(v['path']).buffer(0.06).contains(lw): stacked.add(w['id']); break

    def frame(w, side, mid_u=None):
        a, b = Vec2(w['path'][0]), Vec2(w['path'][-1]); Lw = (b - a).magnitude
        u = (b - a) / Lw; nrm = u.orthogonal()
        if side == 'R': nrm = -nrm
        elif side == 'OUT':
            mid = a + u * (mid_u if mid_u is not None else Lw / 2)
            if not interior.is_empty and interior.contains(Point(*(mid + nrm * 0.3))): nrm = -nrm
        return a, u, nrm, Lw

    # 1) ผิวผนัง: ป้ายคู่หน้า–หลัง (ก้อนป้าย 6 ธ.ค. 2569 · ตามต้นฉบับ ท12)
    #    ผนังแนวเดียวกัน (ข้ามเสา) = 1 แนว · แบ่งช่วงที่ (ก) ผนังอื่นมาชนผิวด้านใดด้านหนึ่ง (ข) ห้อง/พื้นเปลี่ยนด้านใดด้านหนึ่ง
    #    (ค) ช่องเปิด/ผนังไม่ได้ตัด (ง) เลขผิวเปลี่ยน → แต่ละช่วงติดป้ายทั้งสองด้าน ตรงข้ามกัน
    flr = [(Polygon(fl['polygon']), fl.get('room') or '') for fl in m.get('finishes', []) if fl.get('kind') == 'floor' and fl.get('polygon')]
    def room_at(q):
        for pg, rm in flr:
            if pg.contains(Point(q.x, q.y)): return rm
        return None
    solid = unary_union([drawn] + ([cols] if cols is not None else []))
    part = unary_union([LineString(w['path']).buffer(w['t'] / 2, cap_style=2) for w in m.get('walls', [])
                        if len(w.get('path') or []) > 1 and w['bottom'] < P.cut and w.get('kind') != 'other' and LineString(w['path']).length >= 1.0]).intersection(drawn.buffer(0.01))
    lines = {}   # (dx dy ศูนย์กลาง t) → [{s0 s1 wid sides{+1/-1: [(s0 s1 tag room)]}}]
    for f in m.get('finishes', []):
        if f.get('kind') != 'wall' or f.get('side') not in ('L', 'R') or not f.get('tag') or not f.get('u'): continue
        w = walls.get(f['wall'])
        if not w or len(w.get('path') or []) < 2 or w['bottom'] >= P.cut: continue          # เหนือระนาบตัด (ระแนง)
        if w.get('kind') == 'other' and w['top'] < P.cut: hidden.append(f"{f['wall']}:{f['side']}:{f['tag']}(คันขอบ)"); continue   # คันขอบทางลาด ไม่ติดป้าย (ข้อ 18 · ต้นฉบับ)
        if w['top'] < P.cut and LineString(w['path']).within(counters):                       # ใต้แผ่นเคาน์เตอร์ → รูปด้าน
            hidden.append(f"{f['wall']}:{f['side']}:{f['tag']}"); continue
        if w['top'] < P.cut and w['id'] in stacked:                                            # ฐานก่อใต้ผนัง/แผงอื่น → รูปด้าน
            hidden.append(f"{f['wall']}:{f['side']}:{f['tag']}(ฐาน)"); continue
        a, uw, nrm, Lw = frame(w, f['side'])
        if Lw < 1e-6: continue
        d = uw if (uw.x > 1e-6 or (abs(uw.x) <= 1e-6 and uw.y > 0)) else -uw      # ทิศแนวผนังมาตรฐาน
        n0 = d.orthogonal(); sg = 1 if nrm.dot(n0) > 0 else -1
        key = (round(d.x, 3), round(d.y, 3), round(a.dot(n0), 2), round(w['t'], 3))
        p0, p1 = (a + uw * f['u'][0]).dot(d), (a + uw * f['u'][1]).dot(d)
        lines.setdefault(key, []).append((min(p0, p1), max(p0, p1), sg, str(f['tag']), f.get('room'), f['wall']))
    todo = []
    for (dx, dy, c0, tw), lst in lines.items():
        d = Vec2(dx, dy); n0 = d.orthogonal()
        lst.sort()
        chains = []                                                    # ผนังแนวเดียวกันที่ต่อกัน (ข้ามเสา ≤ 0.35)
        for x in lst:
            if chains and x[0] - chains[-1][1] <= 0.35: chains[-1][1] = max(chains[-1][1], x[1]); chains[-1][2].append(x)
            else: chains.append([x[0], x[1], [x]])
        for g0, g1, items in chains:
            P_ = lambda s, sg, dd: d * s + n0 * (c0 + sg * (tw / 2 + dd))
            def has(s, sg):                                             # เลขผิวด้าน sg ที่ s
                for x in items:
                    if x[2] == sg and x[0] - 1e-6 <= s <= x[1] + 1e-6: return x
                return None
            lastr = {}
            def side_q(s, sg):
                x = has(s, sg)
                r_ = room_at(P_(s, sg, 0.3))
                if r_ is None: r_ = lastr.get(sg)        # แถบไม่มีพื้น (ใต้วงกบหน้าห้องส้วม) = ห้องเดิม
                lastr[sg] = r_
                return (x[3] if x else None,
                        not any(drawn.contains(Point(*P_(s, sg, dd))) for dd in (0.08, 0.2)),        # ผนังอื่นชนผิวนี้
                        not any(part.contains(Point(*P_(s, sg, dd))) for dd in (0.08, 0.2)),         # ผนังกั้นยาว ≥ 1 ม. ชนผิวนี้
                        r_)
            # ห้องเปลี่ยนโดยไม่มีผนังกั้นตรงนั้น (เช่น ทางเดิน → ห้องส้วม ที่แนววงกบ) แบ่งผิวอีกด้านด้วยเสมอ
            # ห้องเปลี่ยนที่ผนังกั้น (W-MF ชนผนังหลังห้องคนพิการ) ไม่แบ่งผิวอีกด้าน (ยกเว้นผิวนอกอาคาร/ที่เสา — กติกาผนังกั้นยาว)
            brk = {}
            for sg_ in (1, -1):
                lastr.clear(); prev, out_ = None, []
                ss = [g0 + i * 0.02 for i in range(int((g1 - g0) / 0.02) + 1)]
                for sv in ss:
                    r_ = side_q(sv, sg_)[3]
                    if prev is not None and r_ != prev and not any(not side_q(sv + dv, sg_)[1] for dv in (-0.16, -0.08, 0, 0.08, 0.16)):
                        out_.append(sv)
                    prev = r_
                brk[sg_] = out_
            def state(s, sg):
                # ผิวด้าน sg แบ่งที่: ผนังไม่ได้ตัด/ช่องเปิด · เลข/ผนังชน/ห้อง ของตัวเอง · ห้องอีกด้านเปลี่ยนโดยไม่มีผนัง
                # · ผนังกั้นยาว (≥ 1 ม.) ชนอีกด้าน: แบ่งเมื่อผิวนี้เป็นผิวนอกอาคาร หรือชนที่เสาโครงสร้าง (ต้นฉบับ ท12: ผนังนอกแนว C
                #   แบ่งตามห้องส้วม · ผนังหลังห้องคนพิการด้านในไม่แบ่งตาม W-MF · ผนังห้องคนพิการด้านในแบ่งที่เสาแนว B)
                # ผนังสั้น (ปลายเคาน์เตอร์ W-B1R) และเลขผิวที่เปลี่ยนของอีกด้าน ไม่แบ่ง
                me, ot = side_q(s, sg), side_q(s, -sg)
                ctr = Point(*(d * s + n0 * c0))
                at_col = main_cols is not None and main_cols.contains(ctr)     # เสาโครงสร้าง (ไม่นับเสาเอ็น)
                outside = interior.is_empty or not interior.contains(Point(*P_(s, sg, 0.3)))
                return (solid.contains(ctr), me, ot[2] if (outside or at_col) else True, sum(1 for b_ in brk[-sg] if b_ <= s))
            for sg in (1, -1):
                lastr.clear()
                segs, st, cur = [], None, None
                sv = g0
                while sv <= g1 + 1e-9:
                    k_ = state(sv, sg)
                    if k_ != cur:
                        b_ = sv
                        if cur is not None:              # ขอบช่วงละเอียดถึง 1 มม. (เดิมคลาดไปทางเดียว 2 ซม. — ป้ายไม่ตรงกลางห้อง)
                            keep = dict(lastr); lo_, hi_ = sv - 0.02, sv
                            for _ in range(5):
                                md = (lo_ + hi_) / 2
                                if state(md, sg) == cur: lo_ = md
                                else: hi_ = md
                            lastr.clear(); lastr.update(keep); b_ = round(hi_, 3)
                            segs.append((st, b_, cur))
                        st, cur = b_, k_
                    sv += 0.02
                segs.append((st, g1, cur))
                # ผิวเสาที่ต่อจากผิวผนัง (ไม่มีเลขผิว แต่เห็นเป็นผิวเดียวกัน ≤ 0.35) นับรวมกับช่วงผนังข้างเคียง — ป้ายอยู่กลางห้อง (ต้นฉบับ ท12)
                segs = [list(q) for q in segs]
                for i_ in range(len(segs) - 1, 0, -1):          # เศษช่วง < 5 มม. จากการหาขอบ = ช่วงก่อนหน้า
                    if segs[i_][1] - segs[i_][0] < 0.005: segs[i_ - 1][1] = segs[i_][1]; del segs[i_]
                if segs and segs[0][1] - segs[0][0] < 0.005 and len(segs) > 1: segs[1][0] = segs[0][0]; del segs[0]
                # ปลายแนวผนังที่ไปจบในเสา: ต่อช่วงผ่านเสาไปถึงผนังตั้งฉาก (มุมห้อง) — ต้นฉบับ ท12 วางป้ายกลางห้องระหว่างผนัง ไม่สนเสาที่ยื่น
                if cols is not None:
                    for q, e_, st_ in ((segs[0], 0, -1), (segs[-1], 1, 1)):
                        sol_, (tg_, fr_, _, _) = q[2][0], q[2][1]
                        if not (sol_ and tg_ and fr_): continue
                        v = q[e_]
                        for _ in range(70):
                            nv = v + st_ * 0.005
                            if not cols.contains(Point(*(d * nv + n0 * c0))) or any(drawn.contains(Point(*P_(nv, sg, dd_))) for dd_ in (0.003, 0.15)): break   # ถึงผิวผนังตั้งฉาก (เสาที่ยื่นเข้าห้องไม่นับ — ป้ายกลางห้องตามต้นฉบับ)
                            v = nv
                        q[e_] = v
                for i_, q in enumerate(segs):
                    (sol_, (tg_, fr_, _, _), *_), L_ = q[2], q[1] - q[0]
                    if not sol_ or tg_ or not fr_ or L_ > 0.35 or cols is None or not cols.contains(Point(*(d * ((q[0] + q[1]) / 2) + n0 * c0))): continue
                    for j_ in (i_ - 1, i_ + 1):
                        if 0 <= j_ < len(segs) and segs[j_][2][0] and segs[j_][2][1][0] and segs[j_][2][1][1] and segs[j_][1] - segs[j_][0] > 0.15:
                            if j_ < i_: segs[j_][1] = q[1]
                            else: segs[j_][0] = q[0]
                            break
                for s0, s1, (sol, (tag, free_, _, rm), *_) in segs:
                    if not sol or not tag or not free_ or s1 - s0 <= 0.15: continue     # ช่องเปิด / ช่วงสั้น
                    x = has((s0 + s1) / 2, sg) or max((y for y in items if y[2] == sg and y[3] == tag), key=lambda y: min(y[1], s1) - max(y[0], s0), default=None)
                    if x is None: continue
                    nrm = n0 * sg
                    todo.append(dict(tag=tag, room=x[4], wid=x[5], nrm=nrm, u=Vec2(-nrm.y, nrm.x), s0=None, s1=None, d=d,
                                     a0=s0, a1=s1, face=sg * c0 + tw / 2, kind='face', line=(dx, dy, c0, g0), side=sg))
    # ช่วงบนแกน u ของแต่ละป้าย (u = nrm หมุน 90° · อาจกลับทิศกับ d)
    for t in todo:
        if t.get('kind') == 'face':
            q0, q1 = (t['d'] * t['a0']).dot(t['u']), (t['d'] * t['a1']).dot(t['u'])
            t['s0'], t['s1'] = min(q0, q1), max(q0, q1)
    # 1b) สันปลายผนัง (ผิว E) ที่หันไปห้องอื่นจากผิวสองข้างของผนัง — สันผนังกั้นห้องส้วมหันเข้าทางเดิน (ต้นฉบับ ท12)
    for f in m.get('finishes', []):
        if f.get('kind') != 'wall' or f.get('side') != 'E' or not f.get('tag'): continue
        w = walls.get(f['wall'])
        if not w or len(w.get('path') or []) < 2: continue
        a, uw, nrm_w, Lw = frame(w, 'L'); mid = a + uw * (Lw / 2)
        side_rooms = {room_at(mid + nrm_w * (w['t'] / 2 + 0.3)), room_at(mid - nrm_w * (w['t'] / 2 + 0.3))}
        for fc in f.get('faces', []):
            z0, z1 = (fc.get('z') or [w['bottom'], w['top']])[:2]
            if not (z0 < P.cut < z1): continue
            p0, p1 = Vec2(fc['p'][0]), Vec2(fc['p'][1]); nrm = Vec2(fc['n']).normalize()
            if abs(nrm.dot(uw)) < 0.9: continue                    # เฉพาะสันปลาย (หันตามแนวผนัง)
            rm = room_at((p0 + p1) / 2 + nrm * 0.3)
            if rm is None or rm in side_rooms: continue
            mid = (p0 + p1) / 2
            if solid.contains(Point(*(mid - nrm * 0.005))): off = 0.0     # หลังผิวปลายในโมเดลมีผนัง/เสาเอ็นที่วาด → ยอดแตะผิวโมเดลพอดี
            else:                                                       # ปลายที่วาดไม่ตรงผิวโมเดล: ไล่จากในเนื้อผนังออกไป หยุดที่ช่องว่างแรก แล้วละเอียดถึง 1 มม.
                off = None
                for i in range(-30, 31):
                    if drawn.contains(Point(*(mid + nrm * (i * 0.01 - 0.005)))): off = i * 0.01
                    elif off is not None and i * 0.01 > 0: break
                if off is None: off = 0.0
                else:
                    lo_, hi_ = off - 0.005, off + 0.005
                    for _ in range(12):
                        md = (lo_ + hi_) / 2
                        if drawn.contains(Point(*(mid + nrm * md))): lo_ = md
                        else: hi_ = md
                    off = lo_
            p0, p1 = p0 + nrm * off, p1 + nrm * off
            u = Vec2(-nrm.y, nrm.x); q0, q1 = p0.dot(u), p1.dot(u)
            todo.append(dict(tag=str(f['tag']), room=rm, wid=w['id'] + ':E', nrm=nrm, u=u, s0=min(q0, q1), s1=max(q0, q1), face=p0.dot(nrm), kind='end'))
    # 2) ช่องบล็อก (เลขใน desc) ด้านนอก · ช่องเลขเดียวกันติดกันในผนังเดียว = 1 ป้าย
    pat = re.compile(r'\((\d{1,2})\)')
    tagged_w = {x.split('+')[0] for t in todo for x in t['wid'].split('+')}
    ops = {}
    for o in m.get('openings', []):
        ty = (m.get('opening_types') or {}).get(o['type']) or {}
        r = pat.search(ty.get('desc') or '') if ty.get('kind') in ('window', 'vent') else None
        if r and o['wall'] in walls: ops.setdefault((o['wall'], r.group(1)), []).append([o['at'] - ty['w'] / 2, o['at'] + ty['w'] / 2])
    for w in m.get('walls', []):            # ผนังที่มีเลขในหมายเหตุแต่ไม่มีผิวรายด้าน (บล็อกช่องลม 3)
        r = pat.search(w.get('note') or '') if w['id'] not in tagged_w and len(w.get('path') or []) > 1 else None
        if r and w['bottom'] < P.cut: ops.setdefault((w['id'], r.group(1)), []).append([0, LineString(w['path']).length])
    for (wid, tag), us in ops.items():
        w = walls[wid]
        a_, uw_, n_, _ = frame(w, 'L')
        def touch(v):   # ผนังอื่นมาชนผิวด้านใดด้านหนึ่งที่ระยะ v บนผนัง → แยกป้าย (บล็อกแก้ว 5 สองช่องแยกด้วย W-F1 · ต้นฉบับ ท12)
            return any(drawn.contains(Point(*(a_ + uw_ * v + n_ * sg * (w['t'] / 2 + dd)))) for sg in (1, -1) for dd in (0.08, 0.2))
        us.sort(); cur = us[0]; grp = []
        for x in us[1:]:
            if x[0] - cur[1] <= 0.6 and not any(touch(cur[1] + (x[0] - cur[1]) * i / 10) for i in range(11)): cur = [cur[0], max(cur[1], x[1])]
            else: grp.append(cur); cur = x
        grp.append(cur)
        for g in grp:
            a, uw, nrm, Lw = frame(w, 'OUT', (g[0] + g[1]) / 2)
            u = Vec2(-nrm.y, nrm.x); p0, p1 = (a + uw * g[0]).dot(u), (a + uw * g[1]).dot(u)
            todo.append(dict(tag=tag, wid=wid, nrm=nrm, u=u, s0=min(p0, p1), s1=max(p0, p1), face=(a + nrm * (w['t'] / 2)).dot(nrm), kind='opening'))

    # 3) ของเหนือระนาบตัดที่มีเลขในตารางวัสดุ (ระแนง 7) — เส้นประ A-HIDN + ป้ายด้านห้องที่ระบุ (Earth 6 ธ.ค. 2569)
    floors = {}
    for fl in m.get('finishes', []):
        if fl.get('kind') == 'floor' and fl.get('polygon'): floors.setdefault(fl.get('room'), []).append(Polygon(fl['polygon']))
    above_room = {f['wall']: f.get('room') for f in m.get('finishes', []) if f.get('kind') == 'other' and f.get('wall') and pat.search(f.get('spec') or '')}
    abv = {}
    for w in m.get('walls', []):
        r = pat.fullmatch(f"({w.get('mark')})") if w.get('mark') else None
        if not r or len(w.get('path') or []) < 2 or w['bottom'] < P.cut: continue
        ln = LineString(w['path']); vis = ln.difference(drawn.buffer(0.01))
        for g in ([vis] if vis.geom_type == 'LineString' else list(getattr(vis, 'geoms', []))):
            if g.length > 0.05: msp.add_line(g.coords[0], g.coords[-1], dxfattribs={'layer': 'A-HIDN'})
        a, uw, nrm, Lw = frame(w, 'L')
        room = above_room.get(w['id']); rp = unary_union(floors.get(room, [])) if room else None
        if rp is not None and not rp.is_empty and not rp.contains(Point(*(a + uw * (Lw / 2) + nrm * 0.3))): nrm = -nrm
        elif rp is None: a, uw, nrm, Lw = frame(w, 'OUT')
        u = Vec2(-nrm.y, nrm.x); p0, p1 = a.dot(u), (a + uw * Lw).dot(u); off = (a + nrm * (w['t'] / 2)).dot(nrm)
        abv.setdefault((r.group(1), room, round(nrm.x, 3), round(nrm.y, 3), round(off, 2)), []).append([min(p0, p1), max(p0, p1), w['id'], nrm, u, off])
    for (tag, room, *_), lst in abv.items():
        lst.sort(key=lambda x: x[0]); cur = list(lst[0])
        for x in lst[1:]:
            if x[0] - cur[1] <= 0.35: cur[1] = max(cur[1], x[1]); cur[2] += '+' + x[2]
            else: todo.append(dict(tag=tag, room=room, wid=cur[2], nrm=cur[3], u=cur[4], s0=cur[0], s1=cur[1], face=cur[5], kind='above')); cur = list(x)
        todo.append(dict(tag=tag, room=room, wid=cur[2], nrm=cur[3], u=cur[4], s0=cur[0], s1=cur[1], face=cur[5], kind='above'))

    # ── วางป้าย (Earth 8 ธ.ค. 2569 · ตามต้นฉบับ ท12 · ใช้ทุกโครงการ) ──
    # (1) ยอดสามเหลี่ยมแตะผิวผนังพอดี  (2) ตำแหน่งตั้งต้น = กลางช่วงผิวที่มองเห็น (ระหว่างผนังชน/ช่องเปิด)
    # (3) สองด้านของผนังต่างด้านต่างอยู่กลางช่วงตัวเอง (ช่วงเท่ากัน = ตรงกัน) · ผิวช่วงสั้นเลขซ้ำในแนวเดียวกันใช้ป้ายช่วงยาว
    # (4) ทับสุขภัณฑ์/วงเปิดประตูได้ (ป้ายมี wipeout) — หลบเฉพาะข้อความ มิติ ป้ายอื่น ผนัง เสา โดยเลื่อนตามแนวผนัง
    n, miss, placed = 0, [], []
    for t in todo:
        t['sm'] = (t['s0'] + t['s1']) / 2
    # ป้ายสองด้านของผนัง: ต่างด้านต่างอยู่กลางช่วงผิวของตัวเอง (ต้นฉบับ ท12 · Earth 8 ธ.ค. 2569 รอบ 2) — ช่วงเท่ากันก็ตรงกันเอง
    faces = [t for t in todo if t.get('kind') == 'face']
    # ผิวช่วงสั้น (≤ 0.30) ที่ติดผิวเลขอื่น และแนว/ด้านเดียวกันมีช่วงเลขเดียวกันที่ยาวกว่า → ใช้ป้ายของช่วงยาว (ต้นฉบับ ท12 ผนังหน้าอาคาร)
    for t in faces:
        L_ = t['a1'] - t['a0']
        same_ln = [o for o in faces if o is not t and o['line'] == t['line'] and o['side'] == t['side']]
        if (L_ <= 0.30 and any(o['tag'] == t['tag'] and o['a1'] - o['a0'] > L_ + 1e-6 for o in same_ln)
                and any(o['tag'] != t['tag'] and (abs(o['a0'] - t['a1']) <= 0.02 or abs(o['a1'] - t['a0']) <= 0.02) for o in same_ln)):   # ติดผิวเลขอื่น (ป้าย 4 ผนังหน้า)
            t['skip'] = True; hidden.append(f"{t['wid']}:{t['tag']}(ใช้ป้ายช่วงยาว)")
    # ผิวช่วงสั้น (≤ 0.30) ที่มุม: ผนังตั้งฉากข้างกันมีป้ายเลขเดียวกัน ห้องเดียวกัน ช่วงยาวกว่า ภายใน 0.5 ม. → ใช้ป้ายนั้น (ต้นฉบับ ท12 มุมทางเข้า)
    ap = lambda t: t['u'] * t['sm'] + t['nrm'] * t['face']
    for t in faces:
        L_ = t['a1'] - t['a0']
        if t.get('skip') or L_ > 0.30: continue
        if any(o is not t and not o.get('skip') and o['tag'] == t['tag'] and o.get('room') == t.get('room') and abs(o['nrm'].dot(t['nrm'])) < 0.1
               and o['a1'] - o['a0'] > L_ and (ap(o) - ap(t)).magnitude < 0.5 for o in faces):
            t['skip'] = True; hidden.append(f"{t['wid']}:{t['tag']}(ใช้ป้ายมุม)")
    todo = [t for t in todo if not t.get('skip')]
    # ช่วงสองด้านแทบเท่ากัน (ปลายต่างกัน ≤ 0.12) → ป้ายตรงกัน: ผนังนอกตามกลางช่วงด้านห้อง · ในทั้งคู่ตามช่วงที่ยาวกว่า
    # (ต้นฉบับ ท12: ผนังหลังห้องส้วม นอก 4.30–5.35 ตามใน 4.30–5.30 = 4.80 · W-DL 1.60–3.00/3.10 = 2.35 · ช่วงต่างกันมากต่างคนต่างกลาง)
    fl = [t for t in todo if t.get('kind') == 'face']
    for t in fl:
        if 'pa' in t: continue
        for o in fl:
            if o is t or 'pa' in o or o['line'] != t['line'] or o['side'] == t['side']: continue
            if abs(o['a0'] - t['a0']) <= 0.12 and abs(o['a1'] - t['a1']) <= 0.12:
                ins = [z for z in (t, o) if not interior.is_empty and interior.contains(Point(*(z['u'] * ((z['s0'] + z['s1']) / 2) + z['nrm'] * (z['face'] + 0.3))))]
                ref = ins[0] if len(ins) == 1 else max((t, o), key=lambda z: z['a1'] - z['a0'])
                pa = (ref['a0'] + ref['a1']) / 2
                for z in (t, o): z['pa'] = pa; z['sm'] = (z['d'] * pa).dot(z['u'])
                break

    dim_text = dim_text if dim_text is not None else Polygon()
    hard_all = obst.difference(soft).union(hard_base) if (soft is not None and hard_base is not None) else (obst.difference(soft) if soft is not None else obst)
    def tri_at(t, s, extra=0.0):
        P0 = t['u'] * s + t['nrm'] * t['face']
        tp = tag_tri(P0 + t['nrm'] * extra, t['nrm'], t['u'], S)
        return tp, Polygon(tp)
    def visible(t, s):
        if t['kind'] in ('opening', 'above'): return True
        q = t['u'] * s + t['nrm'] * (t['face'] - 0.02)
        return solid.contains(Point(q.x, q.y))        # ยอดต้องชี้ถึงผิวผนังทึบ/เสาเอ็นที่เห็นในแปลน
    def cands(t):
        sm = t['sm']; half = S / 2 + 0.02
        lo, hi = t['s0'] + 0.01, t['s1'] - 0.01
        inner = lambda v: t['s0'] + half <= v <= t['s1'] - half
        c_ = sorted({round(min(max(sm + d_ * 0.01 * sg, lo), hi), 4) for d_ in range(0, 1000) for sg in (1, -1)}, key=lambda v: (not inner(v), abs(v - sm)))
        return [s for s in c_ if visible(t, s)]
    def free(r_, ob):
        return not r_.buffer(-0.2 * k).intersects(ob)   # ยอดแตะผิวผนังได้ (หด 0.2 มม. ก่อนเทียบ)
    def commit(t, tp, r_):
        nonlocal obst, hard_all, n
        placed.append((t['tag'], t.get('room'), r_))
        wall_tag_block(msp, Vec2(tp[0]), t['nrm'], t['tag'], k)
        g = r_.buffer(0.3 * k); obst = obst.union(g); hard_all = hard_all.union(g); n += 1

    todo.sort(key=lambda t: (t['kind'] == 'above', -(t['s1'] - t['s0']) if t['kind'] == 'above' else min(t['s1'] - t['s0'], 1.0)))   # ช่วงสั้น (ที่วางน้อย) ก่อน
    for t in todo:
        if t['kind'] == 'above':
            if not cands(t): hidden.append(f"{t['wid']}:{t['tag']}(ไม่เห็น)")
            continue        # ระแนงเหนือระนาบตัด: เส้นประอย่างเดียว ไม่ติดป้าย 7 (Earth 6 ธ.ค. 2569 รอบ 6)
        ct = cands(t)
        if not ct:
            hidden.append(f"{t['wid']}:{t['tag']}(ไม่เห็น)"); continue
        pos = None
        # เลื่อนตามแนวผนัง · ที่แคบจริง: ยอมทับเส้นมิติ → ถอยห่างผิว
        lad = [(hard_all, 0.0)]
        if dim_lines is not None:     # เส้นมิติ/เส้นช่วย/ขีด: ป้ายทับได้ (wipeout · ต้นฉบับ ท12 ป้าย W-DL ทับขีดมิติ 2.70) — ตัวเลขมิติยังห้ามทับ
            lad = [(hard_all.difference(dim_lines.buffer(0.005)).union(hard_base if hard_base is not None else Polygon()).union(dim_text) , 0.0)] + lad
        lad += [(hard_all, e_) for e_ in (1.5 * k, 3 * k)]
        for ob, ex in lad:
            for s in ct:
                tp, r_ = tri_at(t, s, ex)
                if free(r_, ob): pos = (tp, r_); break
            if pos: break
        if not pos:
            near = [q for q in placed if q[0] == t['tag'] and q[1] == t.get('room') and q[2].distance(Point(*(t['u'] * t['sm'] + t['nrm'] * t['face']))) < 0.5]
            if near: hidden.append(f"{t['wid']}:{t['tag']}(ใช้ป้ายข้างเคียง)"); continue   # ผิวสั้นติดกับผิวที่มีป้ายเลขเดียวกันแล้ว
            miss.append(f"{t['wid']}:{t['tag']}"); continue
        commit(t, pos[0], pos[1])
    info_hidden[:] = hidden
    return obst, n, miss


ROLES = ('room_tag', 'wall_tag')


LONG_ROOM = 8.0   # ห้อง/พื้นยาว ≥ 8 ม. ติดป้าย 2 ตัว (ครึ่งละตัว) — ทางเดินรอบอาคาร 13 ม. · ทางเข้า 10.9 ม. ต้นฉบับ ท12 (Earth 6 ธ.ค. 2569)


def rm_tag_f(doc):
    """บล็อก UD-RM-TAG-F: รหัสพื้นในกรอบ 0.316 (สี 11) + ระดับใต้กรอบ (สี 2) — ป้ายทางลาด/ชานพัก ต้นฉบับ ท12 (บล็อก SYM RM) · หน่วยที่ 1:100"""
    if 'UD-RM-TAG-F' in doc.blocks: return
    b = doc.blocks.new('UD-RM-TAG-F'); h = 0.158
    b.add_lwpolyline([(h, h), (-h, h), (-h, -h), (h, -h)], close=True, dxfattribs={'layer': '0', 'color': 11})
    for tag, at, col in (('F', (0, 0), 7), ('LEV', (-0.06, -0.41), 2)):
        d = b.add_attdef(tag, at, dxfattribs={'height': 0.18, 'style': 'Cordia', 'color': col, 'layer': '0'})
        d.set_placement(at, align=ezdxf.enums.TextEntityAlignment.MIDDLE_CENTER)


def ramp_tag(c, pg, code, lev, obst):
    """ทางลาด/ชานพัก (ต้นฉบับ ท12): รหัสพื้นในกรอบสี่เหลี่ยมเล็ก สี 11 · ชานพักมีระดับ (สี 2) ใต้กรอบ · ทางลาดไม่มีระดับ
    (ต้นฉบับมีคำ SLOPE + ลูกศรด้วย — ของเราใช้ 'ลาดขึ้น 1:12' ของ floors ตามที่ Earth ให้คงไว้) · คืนรูปที่ใช้ (กันทับ)"""
    msp, k = c.msp, c.k; sb = 10 * k
    rm_tag_f(c.doc)
    bw = 0.316 * sb
    def shape(q):
        g = sbox(q.x - bw / 2, q.y - bw / 2, q.x + bw / 2, q.y + bw / 2)
        if lev: g = g.union(sbox(q.x - 0.4 * sb, q.y - 0.53 * sb, q.x + 0.28 * sb, q.y - 0.29 * sb))
        return g
    inner = pg.buffer(-0.05); ob = obst.buffer(1.0 * k); ctr = pg.centroid
    bx0, by0, bx1, by1 = pg.bounds; st = 0.05
    pts = sorted((Point(bx0 + i * st, by0 + j * st) for i in range(int((bx1 - bx0) / st) + 1) for j in range(int((by1 - by0) / st) + 1)),
                 key=lambda q: q.distance(ctr))
    pref = [Point(*a) for a in getattr(c, 'ramp_tag_at', []) or [] if pg.contains(Point(*a))]   # ทางลาด: จุดที่ floors เว้นไว้ใต้ SLOPE (ข้อ 5)
    q = pref[0] if pref and not lev else \
        next((q for q in pts if inner.contains(shape(q)) and not shape(q).intersects(ob)), None) or next((q for q in pts if inner.contains(shape(q))), ctr)
    ins = msp.add_blockref('UD-RM-TAG-F', (q.x, q.y), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': sb, 'yscale': sb})
    ins.add_auto_attribs({'F': code, 'LEV': lev or ''})
    if not lev: ins.delete_attrib('LEV', ignore=True)
    return shape(q)


def room_tags(c):
    """ป้ายห้อง: ชื่อ + [รหัสพื้น] +ระดับ + (รหัสฝ้า) = บล็อก UD-RM-TAG (ต้นฉบับ ท12)
    - ห้องยาว ≥ LONG_ROOM: 2 ป้าย ครึ่งละตัว · ทางลาด/ชานพัก: ramp_tag (ไม่ใช่ป้ายห้อง)
    - drawing.room_tags.add = [{name, at: [x, y]}] ป้ายโซนย่อยที่ไม่มีในโมเดล (โซนปัสสาวะชาย) · รหัส/ระดับ/ฝ้าตามพื้นที่จุดนั้น (Earth 6 ธ.ค. 2569)
    - หาที่วาง: เว้นแถบ 0.25 ม. จากผิวผนังก่อน (ที่ของป้ายผนัง) แล้วจึงยอมชิด"""
    msp, m, k, P = c.msp, c.m, c.k, c.P; x0, y0, x1, y1 = c.x0, c.y0, c.x1, c.y1
    codes = floor_codes(m); cl = [f for f in m.get('finishes', []) if f.get('kind') == 'ceiling']
    def ceil_code(pt):
        for cc in cl:
            for r_ in cc.get('rects', []):
                if r_[0] - 1e-6 <= pt.x <= r_[2] + 1e-6 and r_[1] - 1e-6 <= pt.y <= r_[3] + 1e-6:
                    return '-' if (cc.get('room') or '') == 'ชายคา' else cc['id']   # ฝ้าชายคา: ทางเดินใช้ (−) ตามแบบ ท12
        return '-'
    seen = set()
    _sl = [(LineString([(sc['at'], y0 - 1), (sc['at'], y1 + 1)]) if sc['axis'] == 'x' else LineString([(x0 - 1, sc['at']), (x1 + 1, sc['at'])])).buffer(1.0 * k) for sc in c.secs]
    secg = unary_union(_sl) if _sl else None
    dimband = unary_union([sbox(x0 - 1e3, y1 + 4 * k, x1 + 1e3, y1 + 1e3), sbox(x0 - 1e3, y0 - 1e3, x0 - 4 * k, y1 + 1e3),
                           sbox(x0 - 1e3, y0 - 1e3, x1 + 1e3, y0 - 4 * k)])
    wband = unary_union([c.wall] + ([c.lowu] if not c.lowu.is_empty else [])).buffer(0.25)
    obst = c.obst
    lev_of = lambda f: f"{'+' if f.get('z', 0) >= 0 else ''}{f.get('z', 0):.2f}"
    jobs = []      # (พื้นที่วาง, ชื่อ, finish พื้น, จุดเริ่มค้น)
    for f in sorted(P.floors(), key=lambda f: Polygon(f['polygon']).area):
        room = f.get('room') or ''
        if '(' in room: continue
        pg = Polygon(f['polygon'])
        if 'ทางลาด' in room or 'ชานพัก' in room:
            g = ramp_tag(c, pg, codes.get(f['spec'], ''), lev_of(f) if 'ชานพัก' in room else None, obst)
            obst = obst.union(g); continue
        if pg.area < 0.8: continue
        pt = pg.representative_point(); key = (room, round(pt.x), round(pt.y))
        if key in seen: continue
        seen.add(key)
        bx0, by0, bx1, by1 = pg.bounds
        if max(bx1 - bx0, by1 - by0) >= LONG_ROOM:
            if bx1 - bx0 >= by1 - by0: hs = [sbox(bx0, by0, (bx0 + bx1) / 2, by1), sbox((bx0 + bx1) / 2, by0, bx1, by1)]
            else: hs = [sbox(bx0, by0, bx1, (by0 + by1) / 2), sbox(bx0, (by0 + by1) / 2, bx1, by1)]
            for h in hs:
                part = pg.intersection(h)
                part = max(polys(part), key=lambda g: g.area) if not part.is_empty else None
                if part is not None: jobs.append((part, room, f, None, pg))
        else: jobs.append((pg, room, f, None, pg))
    fl_all = [(Polygon(f['polygon']), f) for f in P.floors()]
    for a in ((m.get('drawing') or {}).get('room_tags') or {}).get('add', []):
        q0 = Point(*a['at'])
        hit = [(g, f) for g, f in fl_all if g.buffer(1e-6).contains(q0)]
        if not hit: continue
        g, f = min(hit, key=lambda x: x[0].area)
        jobs.append((g, a['name'], f, q0, g))
    for pg, room, f, ctr, whole in jobs:
        x_0, y_0, x_1, y_1 = pg.bounds; rot = 90 if (y_1 - y_0) > 1.8 * (x_1 - x_0) else 0
        ob_rm = obst.union(dimband)
        small = whole.area < 1.5
        fits = lambda q_, c_: q_ is not None and pg.buffer(-0.025).contains(tag_rect((q_.x, q_.y), tag_box(room, k, c_), rot))
        good = lambda q_, c_: fits(q_, c_) and (small or not c_)       # ห้องปกติ: ต้องได้ป้ายเต็ม
        q = None
        LL = getattr(c, 'lead_lines', None)
        tries = ([ob_rm.union(wband)] if not small else []) + [ob_rm]
        if LL is not None: tries = [t_.union(LL) for t_ in tries] + [ob_rm]     # หลบเส้นชี้ก่อน · ที่แคบจริงคร่อมเส้นชี้ได้
        for ob_ in tries:      # เว้นแถบป้ายผนังก่อน
            q, compact = place_tag(pg, ob_.union(secg) if secg is not None else ob_, room, k, rot, small, ctr)
            if secg is not None and not good(q, compact):          # ข้ามเส้นแนวตัดได้ (ต้นฉบับ ท12: ป้ายทางเข้าคร่อมแนวตัด)
                q2, c2 = place_tag(pg, ob_, room, k, rot, small, ctr)
                if q2 is not None and (q is None or good(q2, c2) or (not fits(q, compact) and pg.distance(q2) < pg.distance(q) - 1e-6)): q, compact = q2, c2
            if good(q, compact): break
        if not small and not good(q, compact) and c.fx_geo is not None:      # ที่แคบ: ป้ายเต็มทับเส้นสุขภัณฑ์ได้ ดีกว่าป้ายย่อที่ไม่มีชื่อ
            hard_ = obst.difference(c.fx_geo).union(unary_union([c.wall] + ([c.colu] if c.colu is not None else []))).union(dimband)
            q3, c3 = place_tag(pg, hard_, room, k, rot, small, ctr)
            if good(q3, c3): q, compact = q3, c3
        pt = q or ctr or pg.representative_point()
        obst = obst.union(tag_rect((pt.x, pt.y), tag_box(room, k, compact), rot))
        loc = (lambda dx, dy: (pt.x + dx, pt.y + dy)) if not rot else (lambda dx, dy: (pt.x - dy, pt.y + dx))
        code = codes.get(f['spec'], ''); lev = lev_of(f)
        sb = 10 * k
        if compact:
            msp.add_blockref('UD-RM-TAG-S', loc(-RM_WS * sb / 2, -RM_H * sb / 2), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': sb, 'yscale': sb, 'rotation': rot}).add_auto_attribs({'F': code, 'LEV': lev})
        else:
            msp.add_blockref('UD-RM-TAG', loc(-RM_W * sb / 2, -RM_H * sb / 2), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': sb, 'yscale': sb, 'rotation': rot}).add_auto_attribs(
                {'NAME': room, 'F': code, 'LEV': lev, 'C': ceil_code(pt)})
    c.obst = obst


def wall_tag_step(c):
    """ป้ายวัสดุผนัง — ป้ายห้องข้ามเส้นวงหมุนได้ (ตามแบบ ท12) แต่ป้ายผนังหลบ"""
    if c.tc_geo is not None: c.obst = c.obst.union(c.tc_geo)
    tag_hidden = []
    lw = [c.lowu] if not c.lowu.is_empty else []
    soft = unary_union(c.swings + [g for g in (c.fx_geo, c.tc_geo) if g is not None])   # สุขภัณฑ์/วงเปิดประตู/วงหมุน: ป้ายผนังทับได้ (wipeout) — Earth 8 ธ.ค. 2569
    hard_base = unary_union([c.wall] + lw + ([c.colu] if c.colu is not None else []))
    c.obst, ntag, miss = wall_tags(c.msp, c.T, c.m, c.P, c.k, c.obst, tag_hidden, drawn=unary_union([c.wall] + lw), soft=soft, hard_base=hard_base, cols=c.colu,
                                   main_cols=unary_union([b for x, b in c.cols if x['type'] in ('column', 'steel_column')]) if c.cols else None,
                                   dim_lines=getattr(c, 'dim_lines', None), dim_text=getattr(c, 'dim_text', None))
    c.info.update(wall_tags=ntag, tag_miss=miss, tag_hidden=tag_hidden)

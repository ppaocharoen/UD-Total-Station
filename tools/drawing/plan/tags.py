"""ก้อน 8: ป้ายห้อง + ป้ายวัสดุผนัง (role room_tag / wall_tag)"""
import os, re, json, math
import ezdxf
from ezdxf.math import Vec2
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union
from .core import *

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


def place_tag(pg, obst, room, k, rot, small=False):
    """หาจุดวางป้ายห้องไม่ให้ทับผนัง/เสา/วงเปิดประตู/ป้ายอื่น (Earth 4 ธ.ค. 2569: ตัวหนังสือห้ามซ้อน)
    ลำดับ: ป้ายเต็มในห้อง → ป้ายย่อ (ไม่มีชื่อ/ฝ้า) ในห้อง → ป้ายเต็มรอบห้อง 1 ม. · คืน (จุด, ย่อ?) หรือ (None, False)"""
    from shapely.geometry import Point
    inner = pg.buffer(-0.03); obs = obst.buffer(1.5 * k)   # เว้นห่างเส้น 1.5 มม.
    c = pg.representative_point() if not rot else Point(pg.centroid.x, pg.centroid.y)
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


def wall_tags(msp, T, m, P, k, obst, info_hidden=None, drawn=None, soft=None, hard_base=None):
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

    # 1) ผิวผนัง → ช่วงบนแนวผิว (พิกัดโลก) แล้วรวมช่วงแนวเดียวกัน
    runs = {}   # (เลข ห้อง ทิศผิว ระยะผิว) → [(ปลาย 1, ปลาย 2, -, nrm, wid)]
    for f in m.get('finishes', []):
        if f.get('kind') != 'wall' or f.get('side') not in ('L', 'R') or not f.get('tag') or not f.get('u'): continue
        w = walls.get(f['wall'])
        if not w or len(w.get('path') or []) < 2 or w['bottom'] >= P.cut: continue          # เหนือระนาบตัด (ระแนง)
        if w.get('kind') == 'other' and w['top'] < P.cut: hidden.append(f"{f['wall']}:{f['side']}:{f['tag']}(คันขอบ)"); continue   # คันขอบทางลาด ไม่ติดป้าย (ข้อ 18 · ต้นฉบับ)
        if w['top'] < P.cut and LineString(w['path']).within(counters):                       # ใต้แผ่นเคาน์เตอร์ → รูปด้าน
            hidden.append(f"{f['wall']}:{f['side']}:{f['tag']}"); continue
        if w['top'] < P.cut and w['id'] in stacked:                                            # ฐานก่อใต้ผนัง/แผงอื่น → รูปด้าน
            hidden.append(f"{f['wall']}:{f['side']}:{f['tag']}(ฐาน)"); continue
        a, u, nrm, Lw = frame(w, f['side'])
        if Lw < 1e-6: continue
        face = a + nrm * (w['t'] / 2)                       # จุดบนผิวที่ u = 0
        off = round(face.dot(nrm), 2)
        key = (str(f['tag']), f.get('room'), round(nrm.x, 3), round(nrm.y, 3), off)
        runs.setdefault(key, []).append((a + u * f['u'][0], a + u * f['u'][1], None, nrm, f['wall']))   # ปลายช่วงในพิกัดโลก
    todo = []
    for (tag, room, nx, ny, off), lst in runs.items():
        nrm = lst[0][3]; u = Vec2(-nrm.y, nrm.x)          # u ทิศเดียวกันทั้งกลุ่ม (หมุนจาก nrm)
        spans = sorted([min(x[0].dot(u), x[1].dot(u)), max(x[0].dot(u), x[1].dot(u)), x[4]] for x in lst)
        cur = list(spans[0])
        def free(sv):   # หน้าผิว 0.08 / 0.20 ม. ไม่ติดผนังกั้นตั้งฉาก (ผนังกั้นห้องส้วม ฯลฯ — บางท่อนเริ่มถัดจากเสา)
            return not any(drawn.contains(Point(*(u * sv + nrm * (off + dd)))) for dd in (0.08, 0.2))
        merged = []
        for sp in spans:
            if merged and sp[0] - merged[-1][1] <= 0.35: merged[-1][1] = max(merged[-1][1], sp[1]); merged[-1][2] += '+' + sp[2]
            else: merged.append(list(sp))
        for g0, g1, wid in merged:     # ตัดช่วงที่ผนังกั้นตั้งฉากมาชน → แต่ละห้องย่อย 1 ป้าย
            sv, st = g0, None
            while sv <= g1 + 1e-9:
                if free(sv):
                    st = sv if st is None else st
                elif st is not None:
                    if sv - st > 0.1: todo.append(dict(tag=tag, room=room, wid=wid, nrm=nrm, u=u, s0=st, s1=sv, face=off, kind='face'))
                    st = None
                sv += 0.02
            if st is not None and g1 - st > 0.1: todo.append(dict(tag=tag, room=room, wid=wid, nrm=nrm, u=u, s0=st, s1=g1, face=off, kind='face'))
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
        us.sort(); cur = us[0]; grp = []
        for x in us[1:]:
            if x[0] - cur[1] <= 0.6: cur = [cur[0], max(cur[1], x[1])]
            else: grp.append(cur); cur = x
        grp.append(cur)
        w = walls[wid]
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

    n, miss, placed = 0, [], []
    todo.sort(key=lambda t: (t['kind'] == 'above', -(t['s1'] - t['s0'])) if t['kind'] == 'above' else (False, 0))

    for t in todo:
        nrm, u = t['nrm'], t['u']; face = t['face']
        P0 = lambda s: u * s + nrm * face                  # จุดบนผิว
        def visible(s):
            q = P0(s) - nrm * 0.02
            if t['kind'] in ('opening', 'above'): return True
            return drawn.contains(Point(q.x, q.y))
        sm = (t['s0'] + t['s1']) / 2; half = S / 2 + 0.02
        # ยอดอยู่ตรงไหนก็ได้บนช่วงผิว (ฐานยื่นเลยปลายได้ถ้าผิวสั้น) · เริ่มจากกลาง เว้นปลาย half ถ้ายาวพอ
        lo, hi = t['s0'] + 0.01, t['s1'] - 0.01
        inner = lambda v: t['s0'] + half <= v <= t['s1'] - half
        cand = sorted({min(max(sm + d * 0.01 * sg, lo), hi) for d in range(0, 1000) for sg in (1, -1)}, key=lambda v: (not inner(v), abs(v - sm)))
        cand = [s for s in cand if visible(s)]          # ยอดต้องชี้ถึงผิวผนังทึบที่เห็นในแปลน
        if not cand:
            hidden.append(f"{t['wid']}:{t['tag']}(ไม่เห็น)"); continue
        if t['kind'] == 'above': continue   # ระแนงเหนือระนาบตัด: เส้นประอย่างเดียว ไม่ติดป้าย 7 (Earth 6 ธ.ค. 2569 รอบ 6)
        if t['kind'] == 'above' and any(q[0] == t['tag'] and q[1] == t.get('room') and q[2].distance(Point(*P0(sm))) < 1.5 for q in placed):
            hidden.append(f"{t['wid']}:{t['tag']}(ใช้ป้ายข้างเคียง)"); continue   # แผงระแนงต่อเนื่องกัน = ป้ายเดียว
        pos = None
        hard = None
        # ลำดับ: ไม่ทับอะไร ชิดผนัง → ถอยห่างได้ถึง 5 มม. → ที่แคบจริง: ยอมทับเส้นสุขภัณฑ์/วงเปิดประตู (ไม่ทับข้อความ/ผนัง/เสา)
        for mode, extra in [('obst', e_) for e_ in (0, 1.5 * k, 3 * k, 5 * k)] + [('soft', e_) for e_ in (0, 1.5 * k)]:
            if mode == 'soft':
                if soft is None: break
                if hard is None: hard = obst.difference(soft).union(hard_base) if hard_base is not None else obst.difference(soft)
            ob = obst if mode == 'obst' else hard
            for s in cand:
                tp = tag_tri(P0(s) + nrm * (gap + extra), nrm, u, S); r_ = Polygon(tp)
                if not r_.intersects(ob): pos = (tp, r_); break
            if pos: break
        if not pos:
            near = [q for q in placed if q[0] == t['tag'] and q[1] == t.get('room') and q[2].distance(Point(*P0(sm))) < (1.5 if t['kind'] == 'above' else 0.5)]
            if near: hidden.append(f"{t['wid']}:{t['tag']}(ใช้ป้ายข้างเคียง)"); continue   # ผิวสั้นติดกับผิวที่มีป้ายเลขเดียวกันแล้ว
            miss.append(f"{t['wid']}:{t['tag']}"); continue
        tp, r_ = pos
        placed.append((t['tag'], t.get('room'), Polygon(tp)))
        wall_tag_block(msp, Vec2(tp[0]), nrm, t['tag'], k)
        obst = obst.union(r_.buffer(0.3 * k)); n += 1
    info_hidden[:] = hidden
    return obst, n, miss


ROLES = ('room_tag', 'wall_tag')


def room_tags(c):
    """ป้ายห้อง: ชื่อ + [รหัสพื้น] +ระดับ + (รหัสฝ้า) = บล็อก UD-RM-TAG (ต้นฉบับ ท12)"""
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
    obst = c.obst
    for f in sorted(P.floors(), key=lambda f: Polygon(f['polygon']).area):
        room = f.get('room') or ''
        if '(' in room: continue
        pg = Polygon(f['polygon'])
        if pg.area < 0.8: continue
        pt = pg.representative_point(); key = (room, round(pt.x), round(pt.y))
        if key in seen: continue
        seen.add(key)
        x_0, y_0, x_1, y_1 = pg.bounds; rot = 90 if (y_1 - y_0) > 1.8 * (x_1 - x_0) else 0
        ob_rm = obst.union(dimband)
        q, compact = place_tag(pg, ob_rm.union(secg) if secg is not None else ob_rm, room, k, rot, pg.area < 1.5)
        fits = lambda q_, c_: q_ is not None and pg.buffer(-0.025).contains(tag_rect((q_.x, q_.y), tag_box(room, k, c_), rot))
        if secg is not None and not fits(q, compact):
            q2, c2 = place_tag(pg, ob_rm, room, k, rot, pg.area < 1.5)
            if q2 is not None and (q is None or fits(q2, c2) or pg.distance(q2) < pg.distance(q) - 1e-6): q, compact = q2, c2
        pt = q or pt
        obst = obst.union(tag_rect((pt.x, pt.y), tag_box(room, k, compact), rot))
        loc = (lambda dx, dy: (pt.x + dx, pt.y + dy)) if not rot else (lambda dx, dy: (pt.x - dy, pt.y + dx))
        code = codes.get(f['spec'], ''); lev = f"{'+' if f.get('z', 0) >= 0 else ''}{f.get('z', 0):.2f}"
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
    soft = unary_union(c.swings + [g for g in (c.fx_geo, c.tc_geo) if g is not None])
    hard_base = unary_union([c.wall] + lw + ([c.colu] if c.colu is not None else []))
    c.obst, ntag, miss = wall_tags(c.msp, c.T, c.m, c.P, c.k, c.obst, tag_hidden, drawn=unary_union([c.wall] + lw), soft=soft, hard_base=hard_base)
    c.info.update(wall_tags=ntag, tag_miss=miss, tag_hidden=tag_hidden)

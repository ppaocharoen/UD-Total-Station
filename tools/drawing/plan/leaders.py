"""ก้อน 9: ลูกศรชี้ (role leader)"""
from common.core import LINE_PITCH
import os, re, json, math
import ezdxf
from ezdxf.math import Vec2
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union
from shapely.affinity import translate
from common.core import *

def leader_notes(m):
    """ป้ายชี้ของประกอบที่ไม่มีเลขในตารางวัสดุ: drawing.notes (แก้ทับ) > finishes kind other ที่ผูกผนัง/ช่องเปิดและไม่มี (เลข)
    คืน [(ข้อความ, [จุดเป้า (x, y), …])] — หลายเป้า = ข้อความเดียวหลายลูกศร (ต้นฉบับ ท12: บัวซุ้มชี้ขาซ้าย/ขวา)
    · ของที่ตั้งบนฐานก่อ (ผนังอื่นใต้แนวเดียวกัน) ต่อท้าย "ก่ออิฐสูง xx ซม." (ต้นฉบับเขียนไว้ที่แผงเหล็กกล่อง)"""
    out = _leader_notes(m)
    rep = (m.get('drawing') or {}).get('note_replace') or []   # แก้ถ้อยคำเฉพาะในแบบ [[เดิม, ใหม่]] (Earth 8 ธ.ค. 2569: ตัด "ขาลงถึงพื้น" — ดูรูปด้านแทน)
    for a, b in rep: out = [(re.sub(r'\s{2,}', ' ', t.replace(a, b)).strip(), g) for t, g in out]
    return out


def _leader_notes(m):
    ov = (m.get('drawing') or {}).get('notes')
    if ov is not None: return [(n['text'], [tuple(p) for p in (n['at'] if isinstance(n['at'][0], (list, tuple)) else [n['at']])]) for n in ov]
    walls = {w['id']: w for w in m.get('walls', [])}; out = []
    ops = {o['id']: o for o in m.get('openings', []) if o.get('id')}
    def base_of(w):
        for v in m.get('walls', []):
            if v is not w and len(v.get('path') or []) > 1 and abs(v['top'] - w['bottom']) < 0.02 and v.get('kind') != 'other' \
                    and LineString(v['path']).buffer(0.06).contains(LineString(w['path'])):
                return v
    for f in m.get('finishes', []):
        if f.get('kind') != 'other' or re.search(r'\(\d{1,2}\)', f.get('spec') or '') or 'ราวจับ' in (f.get('spec') or ''): continue
        txt = f['spec']
        if f.get('wall') in walls and len(walls[f['wall']].get('path') or []) > 1:
            w = walls[f['wall']]; q = LineString(w['path']).interpolate(0.5, normalized=True)
            bw = base_of(w)
            if bw is not None: txt += f" ก่ออิฐสูง {round((bw['top'] - bw['bottom']) * 100):g} ซม."
            out.append((txt, [(q.x, q.y)])); continue
        pl = [p_ for p_ in f.get('place') or [] if p_.get('opening') in ops]
        if pl:                                   # บัวซุ้ม: ชี้ขาทั้งสองข้างของแต่ละซุ้ม ด้านที่ติด (side) · 1 ข้อความต่อซุ้ม
            for p_ in pl:
                o = ops[p_['opening']]; w = walls.get(o['wall']); ty = (m.get('opening_types') or {}).get(o['type']) or {}
                if not w: continue
                a, b_ = Vec2(w['path'][0]), Vec2(w['path'][-1]); u = (b_ - a).normalize(); nrm = u.orthogonal() * (-1 if p_.get('side') == 'R' else 1)
                off = ty.get('w', 0) / 2 + p_.get('gap', 0) + p_.get('w', 0) / 2
                fc = a + u * o['at'] + nrm * (w['t'] / 2 + p_.get('d', 0))
                out.append((txt, [tuple(fc - u * off), tuple(fc + u * off)]))
            continue
        for oid in re.findall(r'[A-Z]-[A-Z0-9]+-[A-Z]+\d*', f.get('note') or ''):
            o = ops.get(oid)
            if o and o['wall'] in walls:
                w = walls[o['wall']]; a, b_ = Vec2(w['path'][0]), Vec2(w['path'][-1]); q = a + (b_ - a).normalize() * o['at']
                out.append((txt, [(q.x, q.y)]))
    return out


WF = 0.9
LEAD_DY = 5.25   # ระยะดิ่งขั้นต่ำจากเป้าถึงเส้นนอน (มม. บนกระดาษ)


def _text_mask(msp, lines, x_t, ly, lead, h, sg):
    """WIPEOUT ใต้ข้อความชี้ (กติกา: ตัวหนังสือห้ามทับเส้น) — วาดหลังกริด/มิติ ข้อความ plotpdf วาดทับทีหลังเสมอ"""
    from common.core import text_w, wipeout
    w = max(text_w(l, h * WF) for l in lines); p = 0.4 * h
    x0, x1 = (x_t - p, x_t + w + p) if sg > 0 else (x_t - w - p, x_t + p)
    y0, y1 = ly - (len(lines) - 1) * lead - 0.95 * h, ly + 0.95 * h
    wipeout(msp, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 'A-ANNO-TEXT')


def draw_leaders(msp, T, m, k, obst, ext_box, keep=None, walls=None, xmax=None, pref=None, secob=None, out_geo=None, xmin=None):
    """ป้ายชี้ (ต้นฉบับ ท12): เป้า → เส้นเฉียงชัน (dx = 0.27·dy) → เส้นนอนร่วม → ข้อความสี 2 สูง 2 มม. กึ่งกลางที่เส้นนอน
    ข้อความอยู่ปลายเส้นนอน (ซ้าย = ชิดขวา) · ตัดบรรทัดยาวก่อน · วางนอกที่กีดขวาง · คืนจำนวน"""
    n = 0; h = 2.0 * k; lead = LINE_PITCH * h; placed_boxes = Polygon()   # ระยะบรรทัดเผื่อสระบน/ล่าง Cordia
    region = sbox(xmin if xmin is not None else ext_box[0] - 2 * k, ext_box[1] - 2 * k, xmax if xmax is not None else ext_box[2] + 30 * k, ext_box[3] + 2 * k)
    for txt, tgts in leader_notes(m):
        best = None
        cx = sum(t[0] for t in tgts) / len(tgts); cy = sum(t[1] for t in tgts) / len(tgts)
        dys = [0.075 * j for j in range(-36, 37) if j] + [5.3 * k, -5.3 * k]   # + ระยะดิ่งแบบต้นฉบับพอดี
        cands = sorted(((sg, 0.1 * i, dy_) for sg in (1, -1) for i in range(1, 49) for dy_ in dys),
                       key=lambda t: math.hypot(t[1], t[2] * (1.5 if t[2] < 0 else 4.5)))   # เส้นนอนอยู่ใต้เป้าก่อน (ต้นฉบับ ท12 ทุกป้ายชี้ลง)
        # ลำดับ: นอกอาคาร (เส้นชี้ ≤ 3.5 ม.) → ในห้องใกล้ของ (≤ 2.5 ม. · คร่อมเส้นแนวตัดได้ถ้าจำเป็น) → ที่ไหนก็ได้ (Earth 6 ธ.ค. 2569: เลือกตำแหน่งที่เหมาะสม)
        base = [(st_, cl_) for st_, cl_ in (((True, True), (False, True), (False, False)) if walls is not None else ((False, True), (False, False)))]
        stages = [(st_, cl_, True, True, 3.5) for st_, cl_ in base]
        if pref is not None: stages += [(False, True, False, True, 2.5), (False, True, False, False, 2.5)]
        stages += [(st_, cl_, True, True, 1e9) for st_, cl_ in base] + ([(False, False, False, False, 1e9)] if pref is not None else [])
        stages = [st_ + (False,) for st_ in stages] + [st_ + (True,) for st_ in stages]   # 3 บรรทัด (ตัด 32 มม.) เป็นทางสุดท้าย — ต้นฉบับเขียนบรรทัดยาวนอกอาคาร (ผู้ตรวจแยก 8 ธ.ค. 2569)
        for strict, clean, outside, use_sec, maxlen, narrow in stages:
            ob_all = unary_union([obst] + ([pref] if (pref is not None and outside) else []) + ([secob] if (secob is not None and use_sec) else []))
            WR = [(wm, wrap(txt, h * WF, wm * k)) for wm in ((80, 60, 45, 32) if narrow else (80, 60, 45))]
            for sg, gap, dy in cands:
                ly = cy + dy
                if min(abs(ly - t[1]) for t in tgts) < LEAD_DY * k: continue   # เส้นเฉียงต้องยาวพอ (ต้นฉบับ ท12: ลง 0.264 ที่ 1:50 = 5.3 มม. · ภาพ 3 Earth 8 ธ.ค. 2569)
                elb = [Vec2(t[0] + sg * min(0.27 * abs(ly - t[1]), 0.12), ly) for t in tgts]   # เฉียงชันแบบต้นฉบับ · ลงยาวไม่เฉียงเกิน 0.12
                xe = (max(e.x for e in elb) if sg > 0 else min(e.x for e in elb)) + sg * gap
                segs = [LineString([t, tuple(e)]) for t, e in zip(tgts, elb)] + [LineString([(min(e.x for e in elb + [Vec2(xe, ly)]), ly), (max(e.x for e in elb + [Vec2(xe, ly)]), ly)])]
                if strict and any(sg_.difference(unary_union([Point_(*t).buffer(0.6) for t in tgts])).intersects(walls) for sg_ in segs): continue
                if max(g.length for g in segs) > maxlen: continue
                for wrap_mm, lines in WR:
                    w = max(text_w(l, h * WF) for l in lines) + 1 * k; hh = len(lines) * lead
                    bx0 = xe + 0.5 * k if sg > 0 else xe - 0.5 * k - w
                    box = sbox(bx0, ly + lead / 2 - hh, bx0 + w, ly + lead / 2).buffer(0.8 * k, join_style=2)   # เส้นนอนอยู่ที่บรรทัดแรก (ต้นฉบับ)
                    near = unary_union([Point_(*t).buffer(0.6) for t in tgts])
                    if box.within(region) and not box.intersects(ob_all) and not any(g.buffer(0.3 * k).intersects(placed_boxes) for g in segs) \
                            and not (clean and any(g.difference(near).intersects(obst) for g in segs)):
                        best = (sg, ly, elb, xe, box, lines); break
                if best: break
            if best: break
        if not best: continue
        sg, ly, elb, xe, box, lines = best
        for _ in range(6):     # เลื่อนข้อความออกตามเส้นนอนได้อีกถึง 0.30 ม. ถ้ายังว่าง — เหลือที่ให้ป้ายห้องที่วางทีหลัง
            b2 = translate(box, xoff=sg * 0.05)
            if b2.within(region) and not b2.intersects(ob_all) and not b2.intersects(placed_boxes): box = b2; xe += sg * 0.05
            else: break
        for t, e in zip(tgts, elb):
            msp.add_lwpolyline([t, tuple(e), (xe, ly)], dxfattribs={'layer': 'A-ANNO-TEXT', 'color': 11})   # เส้นชี้บาง 0.18 + หัวลูกศรทึบ (ต้นฉบับ: LEADER สี 11)
            dv = (Vec2(t) - e).normalize(); ov_ = dv.orthogonal()
            msp.add_solid([t, tuple(Vec2(t) - dv * 2.0 * k + ov_ * 0.5 * k), tuple(Vec2(t) - dv * 2.0 * k - ov_ * 0.5 * k)], dxfattribs={'layer': 'A-ANNO-TEXT', 'color': 11})
        x_t = box.bounds[0] if sg > 0 else box.bounds[2]
        _text_mask(msp, lines, x_t, ly, lead, h, sg)   # บังเส้นบาง (กริด/เส้นช่วยมิติ) ที่พาดใต้ตัวหนังสือ — 4d 10 ธ.ค. 2569
        for i, l in enumerate(lines):
            yy = ly - i * lead
            msp.add_text(l, height=h, dxfattribs={'layer': 'A-ANNO-TEXT', 'style': 'Cordia', 'color': 2, 'width': WF}).set_placement(
                (x_t, yy), align=ezdxf.enums.TextEntityAlignment.MIDDLE_LEFT if sg > 0 else ezdxf.enums.TextEntityAlignment.MIDDLE_RIGHT)
        obst = obst.union(box); placed_boxes = placed_boxes.union(box); n += 1
        if out_geo is not None: out_geo.append((box, [LineString([t, tuple(e), (xe, ly)]).buffer(0.6 * k) for t, e in zip(tgts, elb)]))
    return n



ROLES = ('leader',)
WF = 0.9   # width factor ข้อความชี้ (ต้นฉบับ ท12 MTEXT \\W0.9 · ข้อ 3 ผู้ตรวจแยก 8 ธ.ค. 2569)


def _left_margin(c):
    """ขอบซ้ายนอกอาคาร (แถวมิติ/หัวกริด/หัวแนวตัด): ข้อความป้ายชี้วางคร่อม "เส้น" มิติ/กริดได้ แต่ไม่ทับตัวเลขมิติ หัวกริด หัวแนวตัด
    (ต้นฉบับ ท12: บัวปูนปั้นฝั่งซ้ายเขียนในขอบซ้าย เส้นนอนผ่านแถวมิติ — มุมหน้าซ้าย 8 ธ.ค. 2569)"""
    from ezdxf import bbox as _bb
    k = c.k; xm = c.x0 - 3 * k; g = []
    for e in c.msp:
        t = e.dxftype()
        ents = [v for v in e.virtual_entities() if v.dxftype() in ('TEXT', 'MTEXT')] if t == 'DIMENSION' else [e] if t in ('TEXT', 'MTEXT', 'INSERT', 'CIRCLE') else []
        for v in ents:
            b = _bb.extents([v])
            if b.has_data and b.extmin.x < xm: g.append(sbox(b.extmin.x, b.extmin.y, b.extmax.x, b.extmax.y).buffer(1.0 * k))
    for sec in getattr(c, 'secs', []):            # หัวแนวตัดแนวนอน (วาดทีหลัง — ตำแหน่งตาม sections.draw)
        if sec['axis'] != 'x':
            hd = Vec2(c.x0 - c.ext - c.r - 4.5 * k, sec['at']); lk = Vec2(sec.get('look', [0, 1])).normalize()
            g.append(LineString([tuple(hd - lk * 1 * k), tuple(hd + lk * 15 * k)]).buffer(7 * k))
    return unary_union(g) if g else Polygon()


def draw(c):
    """ป้ายชี้ของประกอบ — อยู่ในพื้นที่รูป ไม่ล้นเข้าคอลัมน์ตาราง (ต้องเรียกหลัง frame.layout + frame.legend)"""
    k = c.k; x0, y0, x1, y1 = c.x0, c.y0, c.x1, c.y1; xl, xr, yb, yt = c.lay['xl'], c.lay['xr'], c.lay['yb'], c.lay['yt']
    ybot, ty = c.lay['ybot'], c.lay['ty']
    lob = [c.obst, unary_union([sbox(xl - 3 * k, ybot - 3 * k, xl + 1e3, yt + 1), sbox(xl - 3 * k, yb - 1, xl + 1e3, c.lay['uy'] + 7 * k),          # คอลัมน์ตาราง + ชื่อรูป (ใต้ตารางวางได้)
                                 sbox(c.lay['tx'] - 14 * k, c.lay['uy'] + 11.5 * k, c.lay['tx'] + 14 * k, c.lay['uy'] + 44.5 * k)]),   # ทิศรูปด้าน (ข้างๆ วางได้ เหมือนต้นฉบับ ท12)
           sbox(x0 - 1e3, y1 + 4 * k, x1 + 1e3, y1 + 25 * k), _left_margin(c),
           sbox(x0 - 1e3, y0 - 12 * k, x1 + 1e3, y0 - 4 * k)]
    tw_ = [w for w in c.m.get('walls', []) if len(w.get('path') or []) > 1 and w['top'] >= c.P.cut and w['bottom'] < c.P.cut]
    pref = sbox(*unary_union([LineString(w['path']) for w in tw_]).bounds).buffer(0.05) if tw_ else None   # ข้อความชี้อยู่นอกตัวอาคารก่อน (ตามแบบ ท12)
    sob = []
    for sec in c.secs:
        sob.append((LineString([(sec['at'], -1e3), (sec['at'], 1e3)]) if sec['axis'] == 'x' else LineString([(-1e3, sec['at']), (1e3, sec['at'])])).buffer(1.5 * k))
        tl = Vec2(sec['at'], y0 - 23.2 * k) if sec['axis'] == 'x' else Vec2(x1 + 10 * k, sec['at']); lk = Vec2(sec.get('look', [0, 1])).normalize()   # ท้ายแนวตัด (ตาม sections.draw)
        lob.append(LineString([tuple(tl - lk * 1 * k), tuple(tl + lk * 12.5 * k)]).buffer(2.5 * k))
    fl_r = [Polygon(f['polygon']) for f in c.m.get('finishes', []) if f.get('kind') == 'floor' and f.get('polygon') and ('ทางลาด' in (f.get('room') or '') or 'ชานพัก' in (f.get('room') or ''))]
    lob += fl_r                                      # ข้อความไม่ทับลายทางลาด/ชานพัก
    geo = []
    c.info['leaders'] = draw_leaders(c.msp, c.T, c.m, k, unary_union(lob), (x0, y0, x1, y1), keep=c.obst, walls=c.wall, xmax=xr - 2 * k, pref=pref,
                                     secob=unary_union(sob) if sob else None, out_geo=geo,
                                     xmin=c.lay['ox'] + INNER[0] * c.lay['s'] + 3 * k)
    if geo: c.obst = c.obst.union(unary_union([b for b, _ in geo]))   # ป้ายห้อง/ป้ายผนังวางหลังป้ายชี้ — หลบข้อความ (ก้อนลูกศรชี้ 6 ธ.ค. 2569)
    c.lead_lines = unary_union([g for _, ls in geo for g in ls]) if geo else None   # เส้นชี้: ป้ายห้องหลบก่อน ที่แคบจริงคร่อมได้

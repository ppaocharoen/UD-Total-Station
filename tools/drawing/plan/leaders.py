"""ก้อน 9: ลูกศรชี้ (role leader)"""
import os, re, json, math
import ezdxf
from ezdxf.math import Vec2
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union
from .core import *

def leader_notes(m):
    """ป้ายชี้ของประกอบที่ไม่มีเลขในตารางวัสดุ: drawing.notes (แก้ทับ) > finishes kind other ที่ผูกผนัง/ช่องเปิดและไม่มี (เลข)
    คืน [(ข้อความ, จุดเป้า (x, y))]"""
    ov = (m.get('drawing') or {}).get('notes')
    if ov is not None: return [(n['text'], tuple(n['at'])) for n in ov]
    walls = {w['id']: w for w in m.get('walls', [])}; out = []
    ops = {o['id']: o for o in m.get('openings', []) if o.get('id')}
    for f in m.get('finishes', []):
        if f.get('kind') != 'other' or re.search(r'\(\d{1,2}\)', f.get('spec') or '') or 'ราวจับ' in (f.get('spec') or ''): continue
        tgt = None
        if f.get('wall') in walls and len(walls[f['wall']].get('path') or []) > 1:
            q = LineString(walls[f['wall']]['path']).interpolate(0.5, normalized=True); tgt = (q.x, q.y)
        else:
            for oid in re.findall(r'[A-Z]-[A-Z0-9]+-[A-Z]+\d*', f.get('note') or ''):
                o = ops.get(oid)
                if o and o['wall'] in walls:
                    w = walls[o['wall']]; a, b = Vec2(w['path'][0]), Vec2(w['path'][-1]); q = a + (b - a).normalize() * o['at']
                    out.append((f['spec'], (q.x, q.y)))   # ทุกช่องที่หมายเหตุอ้าง (บัวซุ้มซ้าย/ขวา)
        if tgt: out.append((f['spec'], tgt))
    return out


def draw_leaders(msp, T, m, k, obst, ext_box, keep=None, walls=None, xmax=None):
    """ป้ายชี้: เส้นชี้จากของ → เส้นนอน + ข้อความ (ตัดบรรทัด 45 มม.) วางนอกที่กีดขวาง · คืนจำนวน"""
    n = 0; h = 1.8 * k; placed_boxes = Polygon()   # ตัวอักษรป้ายชี้ 1.8 มม. (ต้นฉบับ ท12)
    region = sbox(ext_box[0] - 2 * k, ext_box[1] - 2 * k, xmax if xmax is not None else ext_box[2] + 30 * k, ext_box[3] + 2 * k)   # ขวาเลยขอบอาคารได้ถึงคอลัมน์ตาราง (ต้นฉบับวางข้อความแผงเหล็กกล่องทางขวา)   # อยู่ในขอบรูป ไม่ล้นไปแถวมิติ/ขอบกระดาษ
    for txt, tgt in leader_notes(m):
        best = None
        cands = sorted(((0.2 * i, 0.15 * j) for i in range(-20, 21) if abs(i) >= 2 for j in range(-17, 18)), key=lambda t: math.hypot(t[0], t[1] * 1.5))
        for strict, clean in (((True, True), (False, True), (False, False)) if walls is not None else ((False, True), (False, False))):   # รอบแรก: เส้นชี้ไม่ข้ามผนังตัด/ไม่ผ่านป้าย → ค่อยผ่อน
            WR = [(wm, wrap(txt, h, wm * k)) for wm in (60, 45, 32, 24)]   # บรรทัดยาวก่อน (ต้นฉบับเขียนป้ายชี้ 1–2 บรรทัด) · ที่ใกล้เป้าก่อน
            for dx, dy in cands:
                for wrap_mm, lines in WR:
                    w = max(text_w(l, h) for l in lines) + 2 * k; hh = len(lines) * 2.25 * h
                    land = Vec2(tgt[0] + dx, tgt[1] + dy)
                    bx0 = land.x if dx > 0 else land.x - w; box = sbox(bx0, land.y - 0.6 * k, bx0 + w, land.y + hh)
                    seg = LineString([tgt, tuple(land)])
                    if strict and seg.difference(Point_(*tgt).buffer(0.6)).intersects(walls): continue   # ข้ามผนังใกล้เป้า (≤ 0.6 ม.) ได้
                    if box.within(region) and not box.intersects(obst) and not seg.buffer(0.3 * k).intersects(placed_boxes) and not (clean and seg.difference(Point_(*tgt).buffer(0.6)).intersects(obst)):   # เส้นชี้ไม่ผ่านป้าย/ข้อความ
                        best = (land, dx, box); break
                if best: break
            if best: break
        if not best: continue
        land, dx, box = best
        end = Vec2(box.bounds[2], land.y) if dx > 0 else Vec2(box.bounds[0], land.y)
        msp.add_lwpolyline([tgt, tuple(land), tuple(end)], dxfattribs={'layer': 'A-ANNO-TEXT', 'color': 11})   # เส้นชี้บาง 0.18 + หัวลูกศรทึบ (ต้นฉบับ: LEADER)
        dv = (Vec2(tgt) - land).normalize(); ov_ = dv.orthogonal()
        msp.add_solid([tgt, tuple(Vec2(tgt) - dv * 2.0 * k + ov_ * 0.5 * k), tuple(Vec2(tgt) - dv * 2.0 * k - ov_ * 0.5 * k)], dxfattribs={'layer': 'A-ANNO-TEXT', 'color': 11})
        for i, l in enumerate(lines):
            T(l, (box.bounds[0] + 1 * k, land.y + 1.4 * k + (len(lines) - 1 - i) * 2.25 * h), h=h, align='BOTTOM_LEFT')
        obst = obst.union(box); placed_boxes = placed_boxes.union(box); n += 1
    return n



ROLES = ('leader',)


def draw(c):
    """ป้ายชี้ของประกอบ — อยู่ในพื้นที่รูป ไม่ล้นเข้าคอลัมน์ตาราง (ต้องเรียกหลัง frame.layout + frame.legend)"""
    k = c.k; x0, y0, x1, y1 = c.x0, c.y0, c.x1, c.y1; xl, xr, yb, yt = c.lay['xl'], c.lay['xr'], c.lay['yb'], c.lay['yt']
    ybot, ty = c.lay['ybot'], c.lay['ty']
    lob = [c.obst, unary_union([sbox(xl - 3 * k, ybot - 3 * k, xl + 1e3, yt + 1), sbox(xl - 3 * k, yb - 1, xl + 1e3, ty + 36 * k + 18 * k)]),   # คอลัมน์ตาราง (ใต้ตาราง–เหนือทิศรูปด้าน วางได้)
           sbox(x0 - 1e3, y1 + 4 * k, x1 + 1e3, y1 + 25 * k), sbox(x0 - 25 * k, y0 - 1e3, x0 - 4 * k, y1 + 1e3),
           sbox(x0 - 1e3, y0 - 12 * k, x1 + 1e3, y0 - 4 * k)]
    tw_ = [w for w in c.m.get('walls', []) if len(w.get('path') or []) > 1 and w['top'] >= c.P.cut and w['bottom'] < c.P.cut]
    if tw_: lob.append(sbox(*unary_union([LineString(w['path']) for w in tw_]).bounds).buffer(0.1))   # ข้อความชี้อยู่นอกตัวอาคาร (ตามแบบ ท12)
    for sec in c.secs:
        lob.append((LineString([(sec['at'], -1e3), (sec['at'], 1e3)]) if sec['axis'] == 'x' else LineString([(-1e3, sec['at']), (1e3, sec['at'])])).buffer(1.5 * k))
        tl = Vec2(sec['at'], y0 - 14 * k) if sec['axis'] == 'x' else Vec2(x1 + 4 * k, sec['at']); lk = Vec2(sec.get('look', [0, 1])).normalize()
        lob.append(LineString([tuple(tl - lk * 1 * k), tuple(tl + lk * 12.5 * k)]).buffer(2.5 * k))
    c.info['leaders'] = draw_leaders(c.msp, c.T, c.m, k, unary_union(lob), (x0, y0, x1, y1), keep=c.obst, walls=c.wall, xmax=xr - 2 * k)

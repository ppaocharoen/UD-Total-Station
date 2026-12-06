"""ก้อน 7: เส้นบอกระยะ (role dims)"""
import os, re, json, math
import ezdxf
from ezdxf.math import Vec2
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union
from .core import *

def detail_dim_points(m, P, side, band=0.35):
    """จุดมิติแถวละเอียด (แถวในสุด ตามแบบ ท12): ปลายผนัง/ช่องเปิดตามแนวขอบด้านนั้น + ผิวผนังตั้งฉากที่มาชนผนังขอบ
    + ขอบทางลาด/ชานพักที่ติดด้านนั้น · side = top|bottom|left|right · คืนพิกัดตามแนวขอบ (x สำหรับบน/ล่าง · y สำหรับซ้าย/ขวา)"""
    horiz = side in ('top', 'bottom')
    ax = 0 if horiz else 1; ox = 1 - ax
    walls = [w for w in m.get('walls', []) if len(w.get('path') or []) > 1 and w.get('top', 0) > 0.01 and w.get('kind') != 'rc' and w['bottom'] < P.cut]
    tall = [w for w in walls if w['top'] >= P.cut]          # ขอบอาคาร = ผนังเต็มความสูง (ไม่นับคันทางลาด/ฐานเตี้ย)
    if not tall: return []
    def lim(w): return [q[ox] for q in w['path']]
    edge = max(max(lim(w)) for w in tall) if side in ('top', 'right') else min(min(lim(w)) for w in tall)
    near = lambda v: abs(v - edge) <= band
    pts = []
    otype = m.get('opening_types') or {}
    for w in walls:
        a, b = w['path'][0], w['path'][-1]
        par = abs(a[ox] - b[ox]) < 1e-6
        if par and near(a[ox]):                       # ผนังตามแนวขอบ: ปลายผนัง + วงกบช่องเปิด
            pts += [a[ax], b[ax]]
            L = math.hypot(b[0] - a[0], b[1] - a[1]); d = (b[ax] - a[ax]) / L if L else 0
            for o in m.get('openings', []):
                if o['wall'] == w['id'] and o['type'] in otype:
                    hw = otype[o['type']]['w'] / 2; pts += [a[ax] + d * (o['at'] - hw), a[ax] + d * (o['at'] + hw)]
        elif not par and abs(a[ax] - b[ax]) < 1e-6 and (near(a[ox]) or near(b[ox])) and w.get('top', 0) >= P.cut:
            pts += [a[ax] - w['t'] / 2, a[ax] + w['t'] / 2]   # ผนังตั้งฉากที่ชนผนังขอบ (ผนังกั้นห้อง)
    for fl in m.get('finishes', []):                  # ทางลาด/ชานพักที่ติดด้านนี้
        if fl.get('kind') == 'floor' and fl.get('polygon') and re.search('ทางลาด', fl.get('room') or ''):
            xs = [q[ax] for q in fl['polygon']]; ys = [q[ox] for q in fl['polygon']]
            if min(abs(v - edge) for v in ys) <= 1.3: pts += [min(xs), max(xs)]
    gs = [g['coord'] for g in (P.gx if horiz else P.gy)]
    if gs: pts += [min(gs), max(gs)]                  # เริ่ม/จบที่กริดแรก–สุดท้าย (ตามแบบ ท12)
    lo_, hi_ = (min(gs), max(gs)) if gs else (-1e9, 1e9)
    pts = [v for v in pts if lo_ - 1e-6 <= v <= hi_ + 1e-6]
    out = []
    for v in sorted(pts):                             # ตัดช่วงจิ๋ว (< 0.08) ที่เกิดจากเสา/รอยต่อ — เก็บความหนาผนัง 0.10 ไว้
        if not out or v - out[-1] >= 0.08: out.append(round(v, 4))
        elif any(abs(v - g) < 1e-6 for g in gs): out[-1] = round(v, 4)
    return out



ROLES = ('dims',)


def chain(c, pts, base, horiz, inward=-1):
    """แถวมิติ · ช่วงแคบกว่าตัวเลข (เช่น ผนัง 0.10): ตัวเลขไว้ใต้เส้นมิติฝั่งอาคาร + ขีดเส้นใต้ (ตามต้นฉบับ ท12)
    inward = ทิศเข้าหาอาคารตามแนวตั้งฉากแถว (บน −1 · ล่าง +1 · ซ้าย +1)"""
    msp, k = c.msp, c.k
    gxs = [g['coord'] for g in c.P.gx]; gys = [g['coord'] for g in c.P.gy]
    pts = sorted(set(round(p, 4) for p in pts))
    tw = text_w('0.00', 2 * k) + 1.5 * k; prev_up = False
    for a, b in zip(pts, pts[1:]):
        if b - a < 1e-3: continue
        loc = None
        if b - a < tw:
            lift = (3.4 if not prev_up else 6.4) * k * inward; prev_up = not prev_up
            cc = (a + b) / 2; ty_ = base + lift
            loc = (cc, ty_) if horiz else (ty_, cc)
            ul = ty_ - 1.3 * k if horiz else ty_ + 1.3 * k
            hw = text_w('0.00', 2 * k) / 2 + 0.5 * k
            msp.add_line(((cc - hw, ul) if horiz else (ul, cc - hw)), ((cc + hw, ul) if horiz else (ul, cc + hw)), dxfattribs={'layer': 'A-ANNO-DIMS'})
        else: prev_up = False
        gset = gxs if horiz else gys; dot = 'UD-DIM-DOT' if 'UD-DIM-DOT' in msp.doc.blocks else None
        dflt = msp.doc.dimstyles.get(c.dimname).dxf.dimblk
        ov = {'dimsah': 1, 'dimblk1': dot if dot and any(abs(a - g) < 1e-4 for g in gset) else dflt,
              'dimblk2': dot if dot and any(abs(b - g) < 1e-4 for g in gset) else dflt}
        if horiz: d_ = msp.add_linear_dim(base=(a, base), p1=(a, base), p2=(b, base), location=loc, dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
        else: d_ = msp.add_linear_dim(base=(base, a), p1=(base, a), p2=(base, b), angle=90, location=loc, dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
        d_.render()


def draw(c):
    """แถว 1 (ในสุด) = ผนัง/ช่องเปิด/ผนังกั้นตามแนวขอบ · แถว 2 = ขอบอาคาร+กริด · แถว 3 = กริดแรก–สุดท้าย · ล่าง = แถวละเอียด"""
    m, P, k = c.m, c.P, c.k; x0, y0, x1, y1 = c.x0, c.y0, c.x1, c.y1
    gx0, gx1 = P.gx[0]['coord'], P.gx[-1]['coord']; gy0, gy1 = P.gy[0]['coord'], P.gy[-1]['coord']
    dt = detail_dim_points(m, P, 'top'); dl = detail_dim_points(m, P, 'left'); db = detail_dim_points(m, P, 'bottom')
    if len(dt) > 1: chain(c, dt, y1 + 8 * k, True, -1)
    if len(dl) > 1: chain(c, dl, x0 - 8 * k, False, +1)
    if len(db) > 1: chain(c, db, y0 - 8 * k, True, +1)
    chain(c, [x0] + [g['coord'] for g in P.gx] + [x1], y1 + 15 * k, True); chain(c, [gx0, gx1], y1 + 22 * k, True)
    chain(c, [y0] + [g['coord'] for g in P.gy] + [y1], x0 - 15 * k, False); chain(c, [gy0, gy1], x0 - 22 * k, False)

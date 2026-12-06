"""ก้อน 5: ขอบพื้น · ลายพื้น · ทางลาด · ราง · ตะแกรง (role floor_edge / floor_hatch / drain)"""
import os, re, json, math
import ezdxf
from ezdxf.math import Vec2
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union
from .core import *

def floor_edges(m):
    """เส้นขอบพื้น (ก้อน 2c รอบ 3 · Earth 6 ธ.ค. 2569): ขอบผืนพื้นทุกผืนจาก finishes พื้น ยกเว้นขอบที่ติดผืนอื่นระดับเท่ากัน
    (ขอบนอกทางเดิน · ขอบทางลาด/ชานพัก · ธรณีที่ระดับต่างกัน) — ส่วนที่อยู่ใต้ผนัง/เสา/เคาน์เตอร์ ตัดทีหลัง"""
    fl = [(Polygon(f['polygon']), round(f.get('z', 0), 3), bool(f.get('ramp'))) for f in m.get('finishes', []) if f.get('kind') == 'floor' and f.get('polygon')]
    out = []
    for i, (pg, z, rp) in enumerate(fl):
        same = unary_union([q for j, (q, z2, rp2) in enumerate(fl) if j != i and not rp and not rp2 and abs(z2 - z) < 1e-3])
        b = pg.exterior
        if not same.is_empty: b = b.difference(same.buffer(0.16))   # ผืนระดับเท่ากันที่ห่างกันแค่แนวผนังกั้น (≤ 0.15) ถือว่าต่อกัน
        if not b.is_empty: out.append(b)
    return unary_union(out) if out else None


def ramp_info(m):
    """ทางลาด: (polygon, ทิศขึ้น Vec2, ข้อความความชัน) จาก finishes พื้น 'ทางลาด' + ชานพักที่ติดกัน + หมายเหตุ 1:xx ในพื้นโครงสร้าง"""
    out = []
    fl = [f for f in m.get('finishes', []) if f.get('kind') == 'floor' and f.get('polygon')]
    for f in fl:
        rn = f.get('room') or ''
        if 'ทางลาด' not in rn or 'ชานพัก' in rn: continue
        pg = Polygon(f['polygon']); c = pg.centroid
        land = [Polygon(g['polygon']) for g in fl if 'ชานพัก' in (g.get('room') or '') and Polygon(g['polygon']).buffer(0.02).intersects(pg)]
        if land: d = Vec2(land[0].centroid.x - c.x, land[0].centroid.y - c.y)
        else: d = Vec2(1, 0)
        d = Vec2(1 if d.x > 0 else -1, 0) if abs(d.x) >= abs(d.y) else Vec2(0, 1 if d.y > 0 else -1)
        ratio = None
        for sl in m.get('slabs', []):
            if sl.get('polygon') and Polygon(sl['polygon']).buffer(0.01).contains(pg.buffer(-0.05)):
                r_ = re.search(r'1\s*:\s*(\d+)', (sl.get('note') or '') + ' ' + (sl.get('src') or ''))
                if r_: ratio = r_.group(1); break
        out.append((pg, d, f'ลาดขึ้น 1:{ratio}' if ratio else 'ลาดขึ้น'))
    return out


def draw_ramps(msp, T, m, k, obst):
    """ทางลาด: บั้ง (>>>) ชี้ทางขึ้น เลเยอร์ A-PATT + ลูกศรขึ้น + ข้อความ 'ลาดขึ้น 1:12' (Earth 5 ธ.ค. 2569) · คืน obst"""
    for pg, d, txt in ramp_info(m):
        x0_, y0_, x1_, y1_ = pg.bounds; n = Vec2(-d.y, d.x)
        along = (x1_ - x0_) if d.x else (y1_ - y0_); across = (y1_ - y0_) if d.x else (x1_ - x0_)
        start = Vec2(x0_ if d.x > 0 else x1_, (y0_ + y1_) / 2) if d.x else Vec2((x0_ + x1_) / 2, y0_ if d.y > 0 else y1_)
        hw = across / 2 - 0.08; depth = min(0.25, hw * 0.6); step = 0.30
        i = 1
        while i * step + depth < along - 0.05:
            tip = start + d * (i * step + depth)
            msp.add_lwpolyline([tuple(tip - d * depth + n * hw), tuple(tip), tuple(tip - d * depth - n * hw)], dxfattribs={'layer': 'A-PATT'})
            i += 1
        # ลูกศร + ข้อความ กลางทางลาด (ข้อความเหนือเส้นลูกศร)
        c = start + d * (along / 2); L = min(along * 0.6, 1.4)
        a0, a1 = c - d * (L / 2), c + d * (L / 2)
        msp.add_line(tuple(a0), tuple(a1), dxfattribs={'layer': 'A-ANNO-SYMB'})
        ah = 2.5 * k
        msp.add_solid([tuple(a1), tuple(a1 - d * ah + n * ah * 0.4), tuple(a1 - d * ah - n * ah * 0.4)], dxfattribs={'layer': 'A-ANNO-SYMB'})
        rot = 0 if d.x else 90
        tp = c + n * 2.2 * k if d.x else c - n * 2.2 * k
        T(txt, tuple(tp), h=2 * k, rot=rot)
        obst = obst.union(LineString([tuple(a0), tuple(a1)]).buffer(1.5 * k)).union(Point_(*tp).buffer(8 * k))
    return obst



ROLES = ('floor_edge', 'floor_hatch', 'drain')


def draw_edges(c):
    """ขอบพื้น A-FLOR · ตัดส่วนใต้ผนัง/เสา/ผนังเตี้ย/เคาน์เตอร์"""
    fe = floor_edges(c.m)
    if fe is None: return
    mask = unary_union([c.wall, c.colu if c.colu is not None else Polygon(), c.lowu if not c.lowu.is_empty else Polygon(), counter_area(c.m)])
    fe = fe.difference(mask.buffer(0.005))
    for g in getattr(fe, 'geoms', [fe]):
        if g.length > 0.03: c.msp.add_lwpolyline(list(g.coords), dxfattribs={'layer': 'A-FLOR'})


def draw_ramp_step(c):
    c.obst = draw_ramps(c.msp, c.T, c.m, c.k, c.obst)
    c.info['ramps'] = len(ramp_info(c.m))

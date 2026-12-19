"""ก้อน 10: แนวตัด + ทิศรูปด้าน (role section / elev_key)"""
import os, re, json, math
import ezdxf
from ezdxf.math import Vec2
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union
from .core import *

def draw_section(msp, T, k, sec, ext_box):
    """แนวตัด: เส้นประ PHANTOM (A-ANNO-SECT) ข้ามรูป + วงกลมชื่อรูปตัด/เลขแผ่น ปลายทั้งสองข้าง + สามเหลี่ยมทิศมอง"""
    x0_, y0_, x1_, y1_ = ext_box; r = 4.5 * k
    look = Vec2(sec.get('look', [0, 1]))
    if sec['axis'] == 'x':
        a, b = Vec2(sec['at'], y0_), Vec2(sec['at'], y1_)
    else:
        a, b = Vec2(x0_, sec['at']), Vec2(x1_, sec['at'])
    msp.add_line(tuple(a), tuple(b), dxfattribs={'layer': 'A-ANNO-SECT'})
    u = (b - a).normalize()
    for end, out in ((a, -u), (b, u)):
        c = end + out * r
        msp.add_circle(tuple(c), r, dxfattribs={'layer': 'A-ANNO-SECT', 'linetype': 'Continuous'})
        msp.add_line(tuple(c - Vec2(r, 0)), tuple(c + Vec2(r, 0)), dxfattribs={'layer': 'A-ANNO-SECT', 'linetype': 'Continuous'})
        tri = [tuple(c + look * (r * 1.7)), tuple(c + look.orthogonal() * r * 0.95 + look * 0.0), tuple(c - look.orthogonal() * r * 0.95)]
        msp.add_solid(tri, dxfattribs={'layer': 'A-ANNO-SECT'})
        msp.add_circle(tuple(c), r, dxfattribs={'layer': 'A-ANNO-SECT', 'linetype': 'Continuous'})
        T(sec['id'], tuple(c + Vec2(0, r * 0.42)), h=3 * k, layer='A-ANNO-SECT')
        T(sec.get('sheet', ''), tuple(c - Vec2(0, r * 0.45)), h=1.8 * k, layer='A-ANNO-SECT')


def default_elevations():
    # ตามชุด ท12 ฉบับจริง: รูปด้านละแผ่น A.3.01–A.3.04 · look = ทิศมอง · ผู้มองอยู่ฝั่งตรงข้าม (หกเหลี่ยม)
    # 1 มองจากหน้า (แถว A) · 2 มองจากฝั่งกริด 1 (ซ้ายแปลน) · 3 มองจากหลัง · 4 มองจากฝั่งกริด 4
    # Earth 9 ธ.ค. 2569: ตามต้นฉบับทั้งผังทิศและแผ่น A.3.02/A.3.04 (เดิม 2 อยู่ขวา — สลับกับเนื้อหาแผ่นต้นฉบับ)
    return [dict(id='1', look=[0, 1], sheet='A.3.01'), dict(id='2', look=[1, 0], sheet='A.3.02'),
            dict(id='3', look=[0, -1], sheet='A.3.03'), dict(id='4', look=[-1, 0], sheet='A.3.04')]


def draw_elev_key(msp, T, k, c, elevs):
    """ทิศทางการมองรูปด้าน = บล็อก UD-ELEV-KEY (ต้นฉบับ ท12): หกเหลี่ยม 4 ด้าน = ฝั่งผู้มอง · เลขรูปด้าน + เลขแผ่น — ก้อน 2c"""
    sb = 9 * k; vals = {}                            # ต้นฉบับวางสเกล 0.45 ที่ 1:50 (ก้อนแนวตัด 6 ธ.ค. 2569)
    for e in elevs:
        lk = Vec2(e['look']); v = -lk                    # ผู้มองอยู่ฝั่งตรงข้ามทิศมอง
        side = ('R' if v.x > 0 else 'L') if abs(v.x) > abs(v.y) else ('T' if v.y > 0 else 'B')
        vals['N' + side] = e['id']; vals['S' + side] = e.get('sheet', '')
    for sd in 'TBLR': vals.setdefault('N' + sd, ''); vals.setdefault('S' + sd, '')
    msp.add_blockref('UD-ELEV-KEY', tuple(c), dxfattribs={'layer': 'A-ANNO-SYMB', 'color': 2, 'xscale': sb, 'yscale': sb}).add_auto_attribs(vals)   # ชื่อ/เลขแผ่น BYBLOCK → สี 2 · เลขรูปด้านสี 3



SEC_R, SEC_STUB = 0.532, 0.836   # หัวแนวตัด UD-SEC-HEAD (ต้นฉบับ ท12 sec_sym_h ที่ 1:100): รัศมีวงกลม · ปลายขีดข้าง


def draw_section2(msp, T, k, sec, head, tail, r=None, wb=None, avoid=None, min_span=3.0, gap=None):
    """แนวตัด (ลอกจากต้นฉบับ ท12 · ก้อน 2c): หัว = บล็อก UD-SEC-HEAD/V วางข้างแนวเส้น (เยื้องไปทางทิศมอง 0.9×สเกล) + ขอเกี่ยวสั้นจากเส้นเข้าวงกลม
    เส้น PHANTOM สี 3 (0.35) ltscale = มาตราส่วน/100 · ช่วงกลางอาคารเว้นไว้ (ตามต้นฉบับ: เส้นเข้าไป ~28% จากฝั่งหัว และ ~22% จากฝั่งท้าย)
    ท้าย = บล็อก UD-SEC-END (ขีด + ธงครึ่งลูกศรแรเงา ชี้ทิศมอง หันเข้าหัว)
    head = ปลายเส้นฝั่งหัว (จุดหักขอ) · tail = ปลายเส้นฝั่งท้าย · wb = ขอบเขตผนังอาคาร (x0, y0, x1, y1)"""
    head, tail = Vec2(head), Vec2(tail); look = Vec2(sec.get('look', [0, 1])).normalize()
    sb = 10 * k; u = (tail - head).normalize(); L = (tail - head).magnitude
    A = lambda: {'layer': 'A-ANNO-SECT', 'ltscale': sb}
    segs = [(0.0, L)]
    if wb is not None:
        lo, hi = ((wb[0], wb[2]) if abs(u.x) >= abs(u.y) else (wb[1], wb[3]))
        p0 = (Vec2(lo, lo) - head).dot(u) if False else ((lo - head.x) / u.x if abs(u.x) >= abs(u.y) else (lo - head.y) / u.y)
        p1 = (hi - head.x) / u.x if abs(u.x) >= abs(u.y) else (hi - head.y) / u.y
        a_, b_ = min(p0, p1), max(p0, p1); span = b_ - a_
        if span > min_span: segs = [(0.0, a_ + 0.28 * span), (b_ + 0.15, L)]   # ท่อนท้ายเริ่มนอกอาคาร (Earth 6 ธ.ค.: เส้นแนวตัด A โผล่ที่ประตูห้องคนพิการ)
        if avoid is not None and not avoid.is_empty and len(segs) == 2:
            # ข้อ 4 ผู้ตรวจแยก (8 ธ.ค. 2569): ปลายเส้นด้านในหยุดก่อนชนข้อความ/ป้ายแรก 1 มม. (ต้นฉบับ ท12 แนว E หยุดก่อน "ทางเข้า")
            def hits(s0, s1):
                g = LineString([tuple(head + u * s0), tuple(head + u * s1)]).intersection(avoid)
                if g.is_empty: return []
                pts = [Vec2(q) for gg in getattr(g, 'geoms', [g]) for q in gg.coords]
                return sorted((p - head).dot(u) for p in pts)
            (h0, h1), (t0, t1) = segs
            hh = hits(a_, h1)
            if hh: h1 = max(a_ + 0.05, hh[0] - 1 * k)
            tt = hits(t0, t1 - 15 * k)
            if tt: t0 = tt[-1] + 1 * k
            segs = [(h0, h1), (t0, t1)]
    if gap is not None:                                   # ช่วงเว้นตามพิกัดจริงบนแนวเส้น (แบบขยาย A.5.01: ต่อโครงการ drawing.details[].sections[].gap)
        g0, g1 = sorted(((v - (head.x if abs(u.x) >= abs(u.y) else head.y)) / (u.x if abs(u.x) >= abs(u.y) else u.y)) for v in gap)
        segs = [(0.0, g0), (g1, L)]
    for s0, s1 in segs:
        msp.add_line(tuple(head + u * s0), tuple(head + u * s1), dxfattribs=A())
    hc = head + look * (0.9 * sb)                         # ศูนย์วงกลมหัว (ต้นฉบับ: ขอยาว 0.368 + รัศมี 0.532 ที่ 1:100)
    msp.add_line(tuple(head), tuple(head + look * (0.368 * sb)), dxfattribs={'layer': 'A-ANNO-SECT', 'linetype': 'Continuous'})
    if abs(u.x) >= abs(u.y): hb, hx, hy = 'UD-SEC-HEAD', sb, sb * (1 if look.y >= 0 else -1)
    else: hb, hx, hy = 'UD-SEC-V', sb * (1 if look.x >= 0 else -1), sb
    ins = msp.add_blockref(hb, tuple(hc), dxfattribs={'layer': 'A-ANNO-SECT', 'color': 5, 'linetype': 'Continuous', 'xscale': hx, 'yscale': hy})
    add_attr(msp, ins, 'ID', sec['id'], tuple(hc + Vec2(0, 0.228 * sb)), 0.31 * sb, color=5)   # สี 5 ตามต้นฉบับ
    add_attr(msp, ins, 'SHEET', sec.get('sheet', ''), tuple(hc - Vec2(0, 0.228 * sb)), 0.19 * sb, color=2)
    ang = math.degrees(math.atan2(look.y, look.x)) - 90
    ex = Vec2.from_deg_angle(ang)                    # +x ของบล็อกหลังหมุน — ธงต้องหันเข้าหาหัว
    xs = sb if ex.dot(head - tail) > 0 else -sb
    msp.add_blockref('UD-SEC-END', tuple(tail), dxfattribs={'layer': 'A-ANNO-SECT', 'color': 5, 'linetype': 'Continuous', 'xscale': xs, 'yscale': sb, 'rotation': ang})



def text_boxes(msp, k):
    """กรอบข้อความ/ป้ายที่เส้นแนวตัดต้องหลบ: ป้ายห้อง ป้ายผนัง SLOPE (A-ANNO-SYMB) + ข้อความชี้/ประตู (A-ANNO-TEXT/DOOR) · ขยาย 0.5 มม."""
    from ezdxf import bbox as _bb
    g = []
    for e in msp:
        t = e.dxftype(); lay = e.dxf.layer
        if (t == 'INSERT' and lay == 'A-ANNO-SYMB' and e.dxf.name != 'UD-ELEV-KEY') or (t == 'TEXT' and lay in ('A-ANNO-TEXT', 'A-ANNO-DOOR')):
            b = _bb.extents([e])
            if b.has_data: g.append(sbox(b.extmin.x, b.extmin.y, b.extmax.x, b.extmax.y).buffer(0.5 * k))
    return unary_union(g) if g else None


ROLES = ('section', 'elev_key')


def draw(c):
    """แนวตัด (drawing.sections) — หัวนอกหัวกริด 4.5 มม. แล้วเยื้องข้างเส้นตามทิศมอง · ท้ายนอกแถวมิติ ล่าง 23.2 / ขวา 10 มม. จากขอบอาคาร (ต้นฉบับ ท12 · ก้อนแนวตัด 6 ธ.ค. 2569)"""
    k = c.k; av = text_boxes(c.msp, k)
    for sec in c.secs:
        if sec['axis'] == 'x': draw_section2(c.msp, c.T, k, sec, (sec['at'], c.y1 + c.ext + c.r + 4.5 * k), (sec['at'], c.y0 - 23.2 * k), wb=c.wall.bounds, avoid=av)
        else: draw_section2(c.msp, c.T, k, sec, (c.x0 - c.ext - c.r - 4.5 * k, sec['at']), (c.x1 + 10 * k, sec['at']), wb=c.wall.bounds, avoid=av)
    c.info['sections'] = len(c.secs)

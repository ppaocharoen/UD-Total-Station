"""แปลนหลังคา: ขอบหลังคา + ครอบ + ขอบแผ่น + มุมเฉียง + ลายลอน (role roof / roof_patt) — ต้นฉบับ ท12 A.2.02 (9 ธ.ค. 2569)

- ขอบหลังคา (roofs[].outline) A-ROOF สี 7
- ครอบ (finishes spec มี "ครอบ" · place strip segs ทับขอบหลังคา) → ขอบด้านนั้นมีแถบ CAP_W 0.28 (เส้นใน สี 7)
  + ขอบแผ่น เยื้องเข้าอีก SHEET_GAP 0.027 (สี 15) · ด้านที่ไม่มีครอบ (ขอบต่ำ) ขอบแผ่น = ขอบหลังคา
- มุมที่ครอบสองด้านมาชนกัน: เส้นเฉียงสี 1 จากมุมนอกถึงมุมขอบแผ่น
- ลายลอน: HATCH สี 252 ในขอบแผ่น เส้นคู่ตามแนวลาด (ทิศน้ำไหล) ระยะลอน 0.1905 คู่ห่าง 0.0635 (ระยะจริง ไม่ขึ้นกับมาตราส่วน)
  แก้ต่อโครงการ drawing.roof.rib = [ระยะลอน, ระยะคู่]
"""
import math
from ezdxf.math import Vec2
from shapely.geometry import Polygon, LineString, Point
from shapely.ops import unary_union

ROLES = ('roof', 'roof_patt')
CAP_W, SHEET_GAP = 0.28, 0.027
RIB = (0.1905, 0.0635)
C_EDGE, C_SHEET, C_MITER, C_PATT = 7, 15, 1, 252


def low_dir(r):
    """ทิศน้ำไหล (ขอบต่ำ) ของหลังคาเพิง: low x1/x2/y1/y2 → เวกเตอร์ · ไม่รู้ = None"""
    return {'y2': Vec2(0, 1), 'y1': Vec2(0, -1), 'x2': Vec2(1, 0), 'x1': Vec2(-1, 0)}.get(r.get('low'))


def ccw(pts):
    a = sum(p.x * q.y - q.x * p.y for p, q in zip(pts, pts[1:] + pts[:1]))
    return pts if a > 0 else pts[::-1]


def cap_segs(m):
    out = []
    for f in m.get('finishes', []):
        if 'ครอบ' not in (f.get('spec') or ''): continue
        for pc in f.get('place') or []:
            for s in pc.get('segs') or []:
                out.append(LineString([tuple(s[0][:2]), tuple(s[1][:2])]))
    return out


def capped_edges(pts, caps, tol=0.05):
    """ขอบที่มีครอบทับ (ปลายทั้งสองของแถบครอบอยู่บนขอบ และยาว ≥ ครึ่งขอบ)"""
    flags = []
    for p, q in zip(pts, pts[1:] + pts[:1]):
        e = LineString([tuple(p), tuple(q)])
        flags.append(any(e.distance(Point(s.coords[0])) < tol and e.distance(Point(s.coords[-1])) < tol
                         and s.length >= 0.5 * e.length for s in caps))
    return flags


def inset(pts, d):
    """เยื้องขอบ i เข้าใน d[i] (รูปนูน CCW) → จุดยอดใหม่"""
    n = len(pts); lines = []
    for i in range(n):
        p, q = pts[i], pts[(i + 1) % n]; u = (q - p).normalize(); nn = Vec2(-u.y, u.x)
        lines.append((p + nn * d[i], u))
    out = []
    for i in range(n):
        (p1, u1), (p2, u2) = lines[i - 1], lines[i]
        den = u1.x * u2.y - u1.y * u2.x
        if abs(den) < 1e-9: out.append(p2); continue
        t = ((p2.x - p1.x) * u2.y - (p2.y - p1.y) * u2.x) / den
        out.append(p1 + u1 * t)
    return out


def roofs(m):
    """[(roof, จุดยอด CCW, ขอบมีครอบ)]"""
    caps = cap_segs(m); out = []
    for r in m.get('roofs', []):
        pts = ccw([Vec2(p[:2]) for p in r.get('outline') or []])
        if len(pts) >= 3: out.append((r, pts, capped_edges(pts, caps)))
    return out


def extent(m):
    g = unary_union([Polygon([tuple(p) for p in pts]) for _, pts, _ in roofs(m)])
    return None if g.is_empty else g.bounds


def draw(c):
    msp = c.msp; cfg = (c.m.get('drawing') or {}).get('roof') or {}
    pitch, gap = cfg.get('rib') or RIB
    c.roof_geo = []; c.sheet_geo = []; n_cap = 0
    for r, pts, cap in roofs(c.m):
        L = lambda P, col: msp.add_lwpolyline([tuple(p) for p in P], close=True, dxfattribs={'layer': 'A-ROOF', 'color': col})
        L(pts, C_EDGE)
        sheet = pts
        if any(cap):
            band = inset(pts, [CAP_W if f else 0 for f in cap]); sheet = inset(pts, [CAP_W + SHEET_GAP if f else 0 for f in cap])
            L(band, C_EDGE); L(sheet, C_SHEET); n_cap += sum(cap)
            for i in range(len(pts)):                       # มุมที่ครอบสองด้านชนกัน → เส้นเฉียง
                if cap[i - 1] and cap[i]:
                    msp.add_line(tuple(pts[i]), tuple(sheet[i]), dxfattribs={'layer': 'A-ROOF', 'color': C_MITER})
        ld = low_dir(r) or Vec2(0, 1)
        a = math.degrees(math.atan2(ld.y, ld.x)) % 180; perp = Vec2(-math.sin(math.radians(a)), math.cos(math.radians(a)))
        h = msp.add_hatch(color=C_PATT, dxfattribs={'layer': 'A-PATT'})
        h.set_pattern_fill('ANSI32', color=C_PATT, scale=1.0)
        off = perp * pitch; b2 = -perp * gap
        h.set_pattern_definition([[a, (0, 0), (off.x, off.y), []], [a, (b2.x, b2.y), (off.x, off.y), []]])
        h.paths.add_polyline_path([tuple(p) for p in sheet], is_closed=True)
        c.roof_geo.append(Polygon([tuple(p) for p in pts])); c.sheet_geo.append((r, sheet, ld))
    c.info['roofs'] = len(c.roof_geo); c.info['caps'] = n_cap

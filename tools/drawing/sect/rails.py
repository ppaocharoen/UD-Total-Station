"""ราวจับในรูปตัด — รูปแบบตามต้นฉบับ ท12 A.4.01 (Earth 11 ธ.ค. 2569 "ลอกรูปราวจับจากต้นฉบับ")

ต้นฉบับวาดราวเป็นท่อเส้นคู่ มุมพับโค้ง ปลายที่ยึดผนังเป็นวงกลม (หน้าแปลนมองตรง) · ราวพับ = ตัว U ปลายโค้ง + แผ่นยึดผนังสี่เหลี่ยม
เดิม (5b-2) วาดจากขอบกล่อง box3 ของเครื่องผิว → มุมเหลี่ยม ไม่มีหน้าแปลน
กติกา (ใช้กับทุกรูปตัด · ทุกราวใน finishes place shape rail)
- แนวราว (segs) ฉายลง (u, z) · ส่วนที่อยู่หน้าระนาบตัดทิ้ง · จุดที่ระนาบตัดผ่านท่อ = วงกลมหน้าตัด Ø ท่อ
- มุมพับ: โค้งรัศมี min(BEND, ครึ่งท่อนสั้น) · ท่อนที่ตั้งฉากกับระนาบภาพ (ยาวในภาพ < Ø) ไม่วาดเป็นท่อ
- ปลายราว: หน้าแปลนวงกลม Ø FLANGE (ราวพับไม่มี — ใช้แผ่นยึด PLATE ที่ปลายขาทั้งสองแทน)
- เส้นที่มองเห็น = ส่วนที่อยู่ในเขตที่เครื่องผิวบอกว่าราวมองเห็น (Face rail vis) ขยาย VIS_PAD · หักสุขภัณฑ์ที่อยู่หน้ากว่า (c.fx_all)
- สี: ตามเครื่องผิว (ใกล้ระนาบหน้า ≤ RAIL_NEAR = 15 · ไกล = ตามเลเยอร์) · เลเยอร์ A-ELEV-FIXT
"""
import math
from shapely.geometry import LineString, Point, box as sbox
from shapely.ops import unary_union

BEND = 0.06          # รัศมีโค้งมุมพับ (แนวศูนย์กลาง)
FLANGE = 0.07        # Ø หน้าแปลน (ต้นฉบับ ≈ 0.07)
PLATE = (0.03, 0.08) # แผ่นยึดราวพับ หนา × ยื่นเลยขาบน/ล่าง
# ราวพับมองตรง (ตัว U ตั้งฉากกับระนาบภาพ · ต้นฉบับ ท12 A.6.02 รูปตัด X RAL.2 · Earth 20 ธ.ค. 2569 "เส้นมาไม่ครบ"):
# ท่อตั้งปลายล่างมน (ขาบน → ขาล่าง) + แผ่นยึดแนวนอนที่ขาบน กว้าง FRONT_PLATE[0] สูง [1] ศูนย์เหนือขาบน FRONT_DZ + วงกลมน็อต 2 วง ห่างกลาง ±FRONT_BOLT[0] Ø [1]
FRONT_PLATE, FRONT_DZ, FRONT_BOLT = (0.12, 0.04), 0.025, (0.04, 0.045)
VIS_PAD = 0.04
ARC_N = 8


def _fillet(pts, R):
    """เส้นศูนย์กลาง (u, z) → ใส่โค้งที่มุม"""
    if len(pts) < 3: return pts
    out = [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        v1 = (a[0] - b[0], a[1] - b[1]); v2 = (c[0] - b[0], c[1] - b[1])
        l1, l2 = math.hypot(*v1), math.hypot(*v2)
        if l1 < 1e-6 or l2 < 1e-6: out.append(b); continue
        u1, u2 = (v1[0] / l1, v1[1] / l1), (v2[0] / l2, v2[1] / l2)
        cosang = max(-1.0, min(1.0, u1[0] * u2[0] + u1[1] * u2[1]))
        ang = math.acos(cosang)
        if ang < 1e-3 or abs(ang - math.pi) < 1e-3: out.append(b); continue
        r = min(R, 0.5 * min(l1, l2) * math.tan(ang / 2))
        t = r / math.tan(ang / 2)
        p1 = (b[0] + u1[0] * t, b[1] + u1[1] * t); p2 = (b[0] + u2[0] * t, b[1] + u2[1] * t)
        bis = (u1[0] + u2[0], u1[1] + u2[1]); bl = math.hypot(*bis)
        cen = (b[0] + bis[0] / bl * r / math.sin(ang / 2), b[1] + bis[1] / bl * r / math.sin(ang / 2))
        a1 = math.atan2(p1[1] - cen[1], p1[0] - cen[0]); a2 = math.atan2(p2[1] - cen[1], p2[0] - cen[0])
        da = (a2 - a1 + math.pi) % (2 * math.pi) - math.pi
        out += [(cen[0] + r * math.cos(a1 + da * i / ARC_N), cen[1] + r * math.sin(a1 + da * i / ARC_N)) for i in range(ARC_N + 1)]
    out.append(pts[-1])
    return out


def _chains(c):
    """→ [(รายการ finish, เส้นศูนย์กลาง (u, z) ที่อยู่เลยระนาบ, จุดตัดระนาบ, ความลึกเฉลี่ย, ราวพับ?)]"""
    from elev import solids
    V = c.V; out = []
    clip = solids.CLIP
    for f in c.m.get('finishes', []):
        for pc in f.get('place') or []:
            if pc.get('shape') != 'rail': continue
            dia = (pc.get('dia_mm') or solids.RAIL_DIA * 1000) / 1000
            fold = 'พับ' in (f.get('spec') or '')
            for seg in pc.get('segs') or []:
                P = [tuple(p) for p in seg if len(p) >= 3]
                # ตัดส่วนหน้าระนาบ
                runs, cur, cuts = [], [], []
                def dd(p): return (p[0] * clip[0] + p[1] * clip[1] - clip[2]) if clip else 1.0
                for i, p in enumerate(P):
                    if i:
                        q = P[i - 1]; a, b = dd(q), dd(p)
                        if (a >= 0) != (b >= 0):
                            t = a / (a - b); x = tuple(q[k] + (p[k] - q[k]) * t for k in range(3))
                            cuts.append((V.u(x[0], x[1]), x[2]))
                            if a >= 0: cur.append(x); runs.append(cur); cur = []
                            else: cur = [x]
                    if dd(p) >= 0: cur.append(p)
                if cur: runs.append(cur)
                for r in runs:
                    uv = [(V.u(p[0], p[1]), p[2]) for p in r]
                    # ท่อนที่ตั้งฉากกับภาพ (ยาวในภาพ < Ø) ยุบเป็นจุด
                    q = [uv[0]]
                    for p in uv[1:]:
                        if math.hypot(p[0] - q[-1][0], p[1] - q[-1][1]) >= dia: q.append(p)
                    d = sum(V.d(p[0], p[1]) for p in r) / len(r)
                    endon = fold and len(q) == 2 and len(q) < len(uv) and abs(q[0][0] - q[1][0]) < 1e-3     # ราวพับมองตรง: ขายื่นตั้งฉากภาพ เหลือท่อนตั้ง
                    out.append(dict(fin=f, pts=q, dia=dia, fold=fold, d=d, cut=False, endon=endon))
                for u, z in cuts: out.append(dict(fin=f, pts=[(u, z)], dia=dia, fold=fold, d=0.0, cut=True))
    return out


def draw(c):
    """เขียนราวจับรูปตัด → จำนวนเส้น"""
    fs = [f for f in c.faces if f.cls == 'rail']
    vis = unary_union([f.vis.buffer(VIS_PAD) for f in fs if f.vis is not None and not f.vis.is_empty] +
                      [f.poly.buffer(VIS_PAD) for f in fs if f.cut]) if fs else None
    color = {}
    for f in fs: color.setdefault(f.src, f.color)
    n = 0
    for ch in _chains(c):
        if vis is None or vis.is_empty: break
        r = ch['dia'] / 2; pts = ch['pts']; geoms = []
        if ch.get('endon'):
            u = pts[0][0]; lo, hi = sorted((pts[0][1], pts[1][1])); zc = hi + FRONT_DZ
            pl = sbox(u - FRONT_PLATE[0] / 2, zc - FRONT_PLATE[1] / 2, u + FRONT_PLATE[0] / 2, zc + FRONT_PLATE[1] / 2)
            bar = LineString([(u, lo), (u, zc)]).buffer(r, cap_style=1).difference(pl)
            geoms += [g.exterior for g in getattr(bar, 'geoms', [bar]) if not g.is_empty]
            geoms.append(pl.exterior)
            geoms += [Point(u + sx * FRONT_BOLT[0], zc).buffer(FRONT_BOLT[1] / 2, 24).exterior for sx in (-1, 1)]
        elif ch['cut'] or len(pts) == 1:
            geoms.append(Point(pts[0]).buffer(r if ch['cut'] else FLANGE / 2, 24).exterior)
        else:
            cl = LineString(_fillet(pts, BEND))
            tube = cl.buffer(r, cap_style=2, join_style=1)
            geoms.append(tube.exterior); geoms += list(tube.interiors)
            if ch['fold']:                                           # แผ่นยึดราวพับ ที่ปลายขาทั้งสอง (ต้นฉบับ SEC A)
                a, b = pts[0], pts[-1]
                if abs(a[0] - b[0]) < 1e-3 or abs(a[1] - b[1]) < 1e-3:
                    vert = abs(a[0] - b[0]) < 1e-3
                    (lo, hi) = sorted((a[1], b[1])) if vert else sorted((a[0], b[0]))
                    t, ext = PLATE
                    dx = pts[1][0] - a[0]; dz = pts[1][1] - a[1]          # ทิศขาออกจากผนัง → แผ่นอยู่หลังปลายขา
                    if vert:
                        s = -1 if dx > 0 else 1
                        geoms.append(sbox(min(a[0], a[0] + s * t), lo - ext, max(a[0], a[0] + s * t), hi + ext).exterior)
                    else:
                        s = -1 if dz > 0 else 1
                        geoms.append(sbox(lo - ext, min(a[1], a[1] + s * t), hi + ext, max(a[1], a[1] + s * t)).exterior)
            else:
                for e in (pts[0], pts[-1]): geoms.append(Point(e).buffer(FLANGE / 2, 24).exterior)
        hs = [h for dd, h in getattr(c, 'fx_all', []) if h is not None and dd < ch['d'] - 1e-3] if not ch['cut'] else []
        vv = vis.union(pl.buffer(FRONT_BOLT[0] + FRONT_BOLT[1])) if ch.get('endon') and vis.intersects(bar.buffer(VIS_PAD)) else vis   # แผ่นยึด/น็อตอยู่ที่ผนัง เห็นพร้อมท่อ
        mask = vv.difference(unary_union(hs)) if hs else vv
        col = color.get(ch['fin']['id'])
        if hs and unary_union(geoms).buffer(r).intersects(unary_union(hs)): col = None     # มีสุขภัณฑ์อยู่หน้าราว → สีตามเลเยอร์เท่าสุขภัณฑ์ (ไม่ดูเหมือนราวอยู่หน้า · Earth 11 ธ.ค. 2569)
        from elev import hidden
        for g in geoms:
            v = g.intersection(mask)
            for seg in hidden.segments(v):
                e = c.msp.add_lwpolyline(seg, dxfattribs={'layer': 'A-ELEV-FIXT'})
                if col is not None: e.dxf.color = col
                n += 1
    return n

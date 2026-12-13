"""ตัดของที่วาดแล้วด้วยกรอบหน้าต่าง (ก้อน 6b แบบขยาย · ต้นฉบับ ท12 A.6.02)
ใช้กับแปลนห้องเดียว (กรอบสี่เหลี่ยมห่างผิวนอกห้อง) และรูปตัดห้องเดียว (ข้าง/ยอดผนัง/ท้องคาน)

- เส้น (LINE LWPOLYLINE POLYLINE ARC CIRCLE ELLIPSE SPLINE): แปลงเป็นเส้นหักแล้วตัด → LWPOLYLINE ชั้น/สี/ชนิดเส้น/น้ำหนักเดิม
  (เส้นที่อยู่ในกรอบทั้งเส้นคงเดิม ไม่แปลง)
- HATCH / WIPEOUT / SOLID: ขอบเป็นรูปปิด ตัดด้วยกรอบ → สร้างใหม่ลายเดิม (ทั้งหมดในกรอบคงเดิม)
- INSERT TEXT MTEXT DIMENSION POINT: เก็บถ้าจุดวางอยู่ในกรอบ (บล็อกสุขภัณฑ์/ป้าย ไม่ถูกผ่าครึ่ง)
"""
from ezdxf import path as epath
from shapely.geometry import LineString, Polygon, Point, box as sbox

KEEP_ATTR = ('layer', 'color', 'linetype', 'lineweight', 'ltscale', 'true_color')


def _attrs(e):
    d = {}
    for a in KEEP_ATTR:
        if e.dxf.hasattr(a): d[a] = e.dxf.get(a)
    return d


def _lines(g):
    if g.is_empty: return []
    if g.geom_type == 'LineString': return [g]
    return [q for q in getattr(g, 'geoms', []) if q.geom_type == 'LineString' and q.length > 1e-6]


def _polys(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [q for q in getattr(g, 'geoms', []) if q.geom_type == 'Polygon' and q.area > 1e-9]


def clip(msp, handles, win, tol=0.002):
    """ตัดเอนทิตีที่ handle อยู่ใน handles ด้วย win (shapely Polygon) → (เก็บ, ตัด, ลบ)"""
    inner = win.buffer(1e-6)
    ents = [e for e in msp if e.dxf.handle in handles]
    n_keep = n_cut = n_del = 0
    for e in ents:
        t = e.dxftype()
        if t in ('INSERT', 'TEXT', 'MTEXT', 'POINT', 'DIMENSION'):
            p = e.dxf.insert if t != 'POINT' and t != 'DIMENSION' else (e.dxf.location if t == 'POINT' else e.dxf.defpoint)
            if inner.contains(Point(p.x, p.y)): n_keep += 1
            else: msp.delete_entity(e); n_del += 1
            continue
        if t in ('HATCH', 'WIPEOUT', 'SOLID'):
            try:
                if t == 'HATCH':
                    paths = [Polygon([(v.x, v.y) for v in pp.flattening(tol)]) for pp in epath.from_hatch(e)]
                    paths = [p for p in paths if p.is_valid and p.area > 1e-9]
                elif t == 'WIPEOUT':
                    paths = [Polygon([(v.x, v.y) for v in e.boundary_path_wcs()])]
                else:
                    v = [e.dxf.vtx0, e.dxf.vtx1, e.dxf.vtx3, e.dxf.vtx2]; paths = [Polygon([(q.x, q.y) for q in v])]
            except Exception:
                n_keep += 1; continue
            if paths and all(inner.contains(p) for p in paths): n_keep += 1; continue
            if not paths or not any(p.intersects(win) for p in paths): msp.delete_entity(e); n_del += 1; continue
            if t == 'HATCH':
                # รูปเจาะ (เกาะ) คงไว้: ใช้ even-odd ของขอบทั้งหมดหลังตัด
                new = []
                for p in paths:
                    for q in _polys(p.intersection(win)): new.append(list(q.exterior.coords))
                for pp in list(e.paths): pass
                e.paths.clear()
                for ring in new: e.paths.add_polyline_path([(x, y) for x, y in ring[:-1]], is_closed=True)
            elif t == 'WIPEOUT':
                q = _polys(paths[0].intersection(win))
                if q: e.set_masking_area([(x, y) for x, y in q[0].exterior.coords[:-1]])
                else: msp.delete_entity(e); n_del += 1; continue
            else:
                msp.delete_entity(e); n_del += 1; continue
            n_cut += 1; continue
        try:
            pts = [(v.x, v.y) for v in epath.make_path(e).flattening(tol)]
        except Exception:
            n_keep += 1; continue
        if len(pts) < 2: n_keep += 1; continue
        ls = LineString(pts)
        if inner.contains(ls): n_keep += 1; continue
        parts = _lines(ls.intersection(win))
        A = _attrs(e)
        if t == 'LWPOLYLINE' and e.dxf.hasattr('const_width'): A['const_width'] = e.dxf.const_width
        msp.delete_entity(e)
        if not parts: n_del += 1; continue
        for g in parts: msp.add_lwpolyline(list(g.coords), dxfattribs=A)
        n_cut += 1
    return n_keep, n_cut, n_del


def rect(x0, y0, x1, y1): return sbox(x0, y0, x1, y1)

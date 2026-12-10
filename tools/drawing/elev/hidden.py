"""ลบเส้นที่ถูกบัง (ก้อน 4a): เรียงผิวจากใกล้ไปไกล (painter กลับด้าน)
ผิวที่ความลึกเท่ากัน (±1 มม.) และกลุ่มเดียวกัน (ผนัง+เสา = 'mass') รวมเป็นผืนเดียวก่อน → ไม่มีรอยต่อระหว่างผนังกับเสาที่ผิวเสมอกัน
เส้นที่เขียน = ขอบผืน − พื้นที่ที่ผิวใกล้กว่าบังไว้แล้ว (บัฟเฟอร์ 0.1 มม. ตัดเส้นซ้อนทับขอบ)
f.vis = พื้นที่ส่วนที่มองเห็นของแต่ละผิว (ก้อน 4b ใช้ใส่ลายวัสดุ)"""
from shapely.geometry import LineString, MultiLineString
from shapely.ops import unary_union, linemerge

MERGE = {'wall': 'mass', 'column': 'mass'}
TOL_D = 1e-3


BEHIND = ('A-ELEV-PATT', 8, 'behind')     # ของที่มองผ่านช่องว่างของแผงมองทะลุ: เส้นบางสี 8 (Earth 10 ธ.ค. 2569)


def visible(faces):
    """→ [(layer, color, cls, geometry เส้น)]
    ผิว screen='hole' (ช่องว่างของแผงมองทะลุ) ไม่บัง แต่เก็บเป็นเขต "มองผ่าน" — เส้นของผิวที่ไกลกว่าในเขตนี้เขียนเป็นเส้นบาง (BEHIND)
    และพื้นที่ลายวัสดุของผิวไกล (f.vis) หักเขตนี้ออก (ไม่ใส่ลายหลังแผง)"""
    fs = sorted(faces, key=lambda f: (round(f.d, 4), 0 if f.lines else 1))
    groups = []
    for f in fs:
        g = groups[-1] if groups else None
        key = (MERGE.get(f.cls, f.cls), f.layer, f.lines, id(f.outline) if f.outline is not None else None, f.screen)
        if g and abs(g['d'] - f.d) <= TOL_D and g['key'] == key: g['f'].append(f)
        else: groups.append(dict(d=f.d, key=key, f=[f]))
    covered = None; seen = None; out = []
    for g in groups:
        poly = unary_union([f.poly for f in g['f']])
        if poly.is_empty: continue
        for f in g['f']:                                   # ก้อน 4b: พื้นที่ที่มองเห็นจริงของผิว (ใส่ลายวัสดุ)
            v = f.poly if covered is None else f.poly.difference(covered)
            f.vis = v if seen is None else v.difference(seen)
        if g['key'][4] == 'hole':                          # ช่องว่างแผงมองทะลุ
            h = poly if covered is None else poly.difference(covered)
            seen = h if seen is None else seen.union(h)
            continue
        if g['key'][2]:
            edge = poly.boundary
            ol = g['f'][0].outline
            if ol is not None: edge = edge.intersection(ol)
            if covered is not None: edge = edge.difference(covered.buffer(1e-4))
            if not edge.is_empty:
                f0 = g['f'][0]
                if seen is not None and not seen.is_empty:
                    sb = seen.buffer(1e-4)
                    inn, edge = edge.intersection(sb), edge.difference(sb)
                    if not inn.is_empty: out.append(BEHIND + (inn,))
                if not edge.is_empty: out.append((f0.layer, f0.color, f0.cls, edge))
        covered = poly if covered is None else covered.union(poly)
    return out, covered


def segments(geom):
    """เส้น shapely → รายการพิกัดเส้นต่อเนื่อง"""
    if geom.is_empty: return []
    if geom.geom_type == 'LineString': gs = [geom]
    elif geom.geom_type == 'MultiLineString': gs = list(geom.geoms)
    elif hasattr(geom, 'geoms'): gs = [g for g in geom.geoms if g.geom_type in ('LineString', 'MultiLineString')]
    else: gs = []
    flat = []
    for g in gs:
        flat += list(g.geoms) if g.geom_type == 'MultiLineString' else [g]
    if not flat: return []
    mg = linemerge(flat)
    mg = list(mg.geoms) if mg.geom_type == 'MultiLineString' else [mg]
    return [list(l.coords) for l in mg if l.length > 1e-4]

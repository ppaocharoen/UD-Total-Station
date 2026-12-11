"""ลบเส้นที่ถูกบัง (ก้อน 4a): เรียงผิวจากใกล้ไปไกล (painter กลับด้าน)
ผิวที่ความลึกเท่ากัน (±1 มม.) และกลุ่มเดียวกัน (ผนัง+เสา = 'mass') รวมเป็นผืนเดียวก่อน → ไม่มีรอยต่อระหว่างผนังกับเสาที่ผิวเสมอกัน
เส้นที่เขียน = ขอบผืน − พื้นที่ที่ผิวใกล้กว่าบังไว้แล้ว (บัฟเฟอร์ 0.1 มม. ตัดเส้นซ้อนทับขอบ)
f.vis = พื้นที่ส่วนที่มองเห็นของแต่ละผิว (ก้อน 4b ใช้ใส่ลายวัสดุ)"""
from shapely.geometry import LineString, MultiLineString
from shapely.ops import unary_union, linemerge

MERGE = {'wall': 'mass', 'column': 'mass', 'curb': 'curbed', 'floor_c': 'curbed'}   # คันทางลาดหล่อติดพื้น = เนื้อเดียว
TOL_D = 1e-3


BEHIND = ('A-ELEV-PATT', 8, 'behind')
HIDN = ('A-HIDN', None, 'hidden')       # ผิวทางลาด/ชานพักหลังคัน: เส้นประ (ต้นฉบับ ท12 A.3.01)     # ของที่มองผ่านช่องว่างของแผงมองทะลุ: เส้นบางสี 8 (Earth 10 ธ.ค. 2569)


def visible(faces):
    """→ [(layer, color, cls, geometry เส้น)]
    ผิว screen='hole' (ช่องว่างของแผงมองทะลุ) ไม่บัง แต่เก็บเป็นเขต "มองผ่าน" — เส้นของผิวที่ไกลกว่าในเขตนี้เขียนเป็นเส้นบาง (BEHIND)
    และพื้นที่ลายวัสดุของผิวไกล (f.vis) หักเขตนี้ออก (ไม่ใส่ลายหลังแผง)"""
    # ความลึกเท่ากัน: พื้นมาก่อน (แถบขอบพื้น/คานบังโคนผนัง-เสาที่ผิวเสมอกัน ต้นฉบับ ท12 เส้นพื้นต่อเนื่อง — Earth 10 ธ.ค. 2569 ภาพ 5/10)
    fs = sorted(faces, key=lambda f: (round(f.d, 3), 0 if f.lines else 1, 0 if f.cls in ('floor', 'floor_c', 'curb') else 1))
    groups = []
    for f in fs:
        key = (MERGE.get(f.cls, f.cls), f.layer, f.lines, id(f.outline) if f.outline is not None else None, f.screen, f.color,
               id(f) if f.cls == 'counter' else None)      # หน้าเคาน์เตอร์ (หน้าตรง/มุมเฉียง) ไม่รวมผืน — เห็นรอยต่อมุมแบบต้นฉบับ
        g = None                                           # กลุ่มเดียวกันที่ความลึกเท่ากัน แม้มีผิวกลุ่มอื่นคั่นในลำดับ (แถบฐานสี 8 คั่นคัน|ชานพัก — รอบ 4)
        for h in reversed(groups):
            if abs(h['d'] - f.d) > TOL_D: break
            if h['key'] == key: g = h; break
        if g: g['f'].append(f)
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
            cf = [f.poly for f in g['f'] if f.cut and f.cls not in ('rail', 'ceiling')]
            if cf:                                         # รูปตัด: ขอบหน้าตัดเขียนโดย sect/ (หักคาน รวมกล่อง ครอบ/เชิงชาย) — ไม่เขียนซ้ำเป็นเส้นของที่เห็น
                nc = [f.poly for f in g['f'] if not (f.cut and f.cls not in ('rail', 'ceiling'))]
                edge = (unary_union(nc).boundary if nc else edge.intersection(edge.envelope.buffer(-1e9))).difference(unary_union(cf).buffer(1e-4))
            ol = g['f'][0].outline
            if ol is not None: edge = edge.intersection(ol)
            sm = _seams(g['f'])                            # รอยต่อผนังป้ายผิวต่างกันในผืนเดียวกัน (อิฐโชว์ | ฉาบ) — Earth 10 ธ.ค. 2569 รอบ 4
            if sm is not None: edge = edge.union(sm)
            if covered is not None: edge = edge.difference(covered.buffer(1e-4))
            if not edge.is_empty:
                f0 = g['f'][0]
                if seen is not None and not seen.is_empty:
                    sb = seen.buffer(-1e-4)                # ในช่องเท่านั้น — เส้นบนขอบช่อง (วงกบช่องโล่ง) ยังเป็นเส้นปกติ (ต้นฉบับ ท12 A.3.03 · รอบ 4)
                    inn = edge.intersection(sb) if not sb.is_empty else sb
                    if not inn.is_empty: edge = edge.difference(sb)
                    if not inn.is_empty: out.append(BEHIND + (inn,))
                if not edge.is_empty: out.append((f0.layer, f0.color, f0.cls, edge))
        hs = [f.hid for f in g['f'] if f.hid is not None]
        cov2 = poly if covered is None else covered.union(poly)
        if hs:                                             # ส่วนที่อยู่ในเนื้อที่บังแล้ว (ไม่อยู่บนเส้นขอบที่เขียน) → เส้นประ
            own = poly if covered is None else poly.difference(covered)      # เฉพาะส่วนที่อยู่ในเนื้อผืนเดียวกัน (คันที่หล่อติด) และมองเห็น
            hl = unary_union(hs).intersection(own.buffer(1e-5)).difference(own.boundary.buffer(2e-4))
            if not hl.is_empty: out.append(HIDN + (hl,))
        covered = cov2
    return out, covered



def _seams(fs):
    """ผิวในผืนเดียวกันที่ fin (ป้ายผิว) ต่างกันทั้งคู่ → เส้นรอยต่อ · เสา/ผิวที่ไม่มี fin ไม่นับ (รวมผืนกับผนังได้)"""
    by = {}
    for f in fs:
        if getattr(f, 'fin', None): by.setdefault(f.fin, []).append(f.poly)
    if len(by) < 2: return None
    U = {k: unary_union(v).buffer(0) for k, v in by.items()}; ks = list(U); out = []
    for i in range(len(ks)):
        for j in range(i + 1, len(ks)):
            g = U[ks[i]].boundary.intersection(U[ks[j]].buffer(1e-5))
            g = g.intersection(U[ks[j]].boundary.buffer(1e-5))
            if not g.is_empty and g.length > 1e-3: out.append(g)
    return unary_union(out) if out else None

def merge_straight(geoms, tol=1e-3):
    """รวมเส้นตรงที่อยู่แนวเดียวกันและต่อกัน/ซ้อนกัน (ห่าง ≤ tol) เป็นเส้นเดียว — ผิวที่ถูกตัดเป็นท่อนตามความลึก
    (ชายคา/ครอบที่วิ่งเข้าหาผู้มอง) ไม่ออกมาเป็นเส้นสั้นต่อกันเป็นขั้นบันได (Earth 10 ธ.ค. 2569 ภาพ 1/8) → MultiLineString"""
    import math
    segs = []
    for g in geoms:
        for pts in segments(g):
            segs += [(pts[i], pts[i + 1]) for i in range(len(pts) - 1) if math.dist(pts[i], pts[i + 1]) > 1e-6]
    bins = {}
    for a, b in segs:
        ang = math.atan2(b[1] - a[1], b[0] - a[0]) % math.pi
        if ang > math.pi - 1e-4: ang = 0.0
        ux, uy = math.cos(ang), math.sin(ang)
        off = -a[0] * uy + a[1] * ux
        t0, t1 = sorted((a[0] * ux + a[1] * uy, b[0] * ux + b[1] * uy))
        key = (round(ang, 3), round(off / tol))
        bins.setdefault(key, []).append((t0, t1, ang, off))
    lines = []
    for iv in bins.values():
        iv.sort()
        cur = list(iv[0])
        for t0, t1, ang, off in iv[1:] + [(None,) * 4]:
            if t0 is not None and t0 <= cur[1] + tol: cur[1] = max(cur[1], t1); continue
            a0, b0, ang0, off0 = cur
            ux, uy = math.cos(ang0), math.sin(ang0)
            lines.append(LineString([(a0 * ux - off0 * uy, a0 * uy + off0 * ux), (b0 * ux - off0 * uy, b0 * uy + off0 * ux)]))
            if t0 is not None: cur = [t0, t1, ang, off]
    return MultiLineString(lines) if lines else MultiLineString()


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

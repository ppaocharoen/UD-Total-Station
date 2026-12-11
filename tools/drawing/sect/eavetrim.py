"""ครอบ + เชิงชายที่ถูกตัดในรูปตัด — วาดรูปทรงตามต้นฉบับแทนกล่องจากโมเดล 3D (Earth 11 ธ.ค. 2569 "ขยายครอบหน้าผิด · ปรับรูปทรงเชิงชายตามต้นฉบับ")
ต้นฉบับ ท12 SEC A: ครอบ = บล็อก A$Cbf483d8a (แผ่นพับเส้นเดียว: ปลายในหยดน้ำ 0.027 × 0.0225 · ผิวบนตามลาด · ปีกพับลง · ขอบพับปลาย)
· เชิงชาย 8" = บล็อก A$Ca8a170d2 (แผ่นหนา ลบมุมล่างด้านนอก ครึ่งความหนา × 0.10 ความสูง · แรเงา ANSI31 สี 252)
ขนาด/ตำแหน่งตามโมเดล (finishes place strip — Earth 10 ธ.ค. 2569: ครอบกว้าง 0.28 สูงกว่าผิวแผ่น 0.042 ปีกพับ 0.10 ขอบพับปลาย 0.03)
เส้นของชิ้นเดียวกันที่อยู่หลังหน้าตัด (ขอบกล่องซ้อนแนวเดียวกัน) ลบออก"""
from shapely.geometry import box as sbox
from shapely.ops import unary_union
from ezdxf.tools import pattern as _pat

DRIP = (0.027, 0.0225)
FA_HATCH = ('ANSI31', 0.004, 252)
FA_EDGE = 7                      # UDM_A2R.ctb 0.25 ดำ
NEAR = 0.012                     # เขตตัดเศษเส้นข้างหลังรอบเชิงชาย/ครอบที่ถูกตัด (ม.)


def _ids(m):
    cap = {f['id'] for f in m.get('finishes', []) if 'ครอบ' in (f.get('spec') or '') and any(p.get('shape') == 'strip' for p in f.get('place') or [])}
    fa = {f['id'] for f in m.get('finishes', []) if 'เชิงชาย' in (f.get('spec') or '') and any(p.get('shape') == 'strip' for p in f.get('place') or [])}
    return cap, fa


def _clusters(polys):
    """แยกกลุ่มตามระยะ (ชายคาซ้าย/ขวา)"""
    out = []
    for p in polys:
        for g in out:
            if g['geom'].distance(p) < 0.05: g['ps'].append(p); g['geom'] = g['geom'].union(p); break
        else: out.append(dict(ps=[p], geom=p))
    return out


def _cap_dims(m, cap):
    """ขนาดครอบจากโมเดล: (สูงกว่าผิวแผ่น, ปีกพับ, ขอบพับปลาย, ระยะผิวในปีก→ผิวในขอบพับ)"""
    for f in m.get('finishes', []):
        if f.get('id') not in cap: continue
        ps = [pc for pc in f.get('place') or [] if pc.get('shape') == 'strip']
        top = max(ps, key=lambda pc: pc.get('w', 0)); legs = sorted([pc for pc in ps if pc.get('w', 0) < 0.05], key=lambda pc: -pc.get('h', 0))   # ปีก/ขอบพับ = แถบบาง (แผ่นบนกว้าง 0.28 มีทั้งด้านหน้าและข้างจั่ว)
        if len(legs) < 2: return None
        def side(pc):                                                    # ระยะแกนชิ้นข้างจั่ว (พิกัดคงที่ของ seg ที่วิ่งตามลาด)
            for a, b in pc.get('segs') or []:
                if abs(a[0] - b[0]) < 1e-6: return a[0], pc.get('w', 0)
                if abs(a[1] - b[1]) < 1e-6: return a[1], pc.get('w', 0)
        (x1, w1), (x2, w2) = side(legs[0]), side(legs[1])
        gap = abs((x1 + (w1 / 2 if x2 > x1 else -w1 / 2)) - (x2 + (w2 / 2 if x2 > x1 else -w2 / 2)))
        return top.get('h', 0.042), legs[0].get('h', 0.10), legs[1].get('h', 0.03), gap
    return None


def _barge_end(c, cuts, cap, fa_geom, out_left):
    """ชายคาต่ำ: ปลายครอบข้างจั่วที่อยู่หลังระนาบ เขียนรูปครอบเส้นเทา (ต้นฉบับ ท12 A.4.02 แบบขยายชายคาต่ำ · Earth 12 ธ.ค. 2569)
    ขอบพับปลายอยู่ที่ปลายแผ่น · ปีกพับห่างออกไปเท่าระยะในโมเดล · ผิวบน = ผิวแผ่น (รูปตัด) + (ครอบสูงกว่าผิวแผ่น − ROOF_T)"""
    from elev.solids import ROOF_T
    d = _cap_dims(c.m, cap)
    if not d or not any(f.src in cap and not f.cut for f in c.faces): return
    hc, hl, hf, gap = d
    sh = [f.poly for f in cuts if f.cls == 'roof' and f.poly.distance(fa_geom) < 0.05]
    if not sh: return
    pts = [p for g in sh for p in g.exterior.coords]
    us = min(u for u, _ in pts) if out_left else max(u for u, _ in pts)
    zt = max(z for u, z in pts if abs(u - us) < 0.005) + hc - ROOF_T
    ul = us - gap if out_left else us + gap
    c.msp.add_lwpolyline([(us, zt), (ul, zt), (ul, zt - hl), (us, zt - hl), (us, zt - hl - hf)], dxfattribs={'layer': 'A-ELEV-ROOF', 'color': 15})


def draw(c, cuts):
    """cuts = หน้าตัดทั้งหมด → คืนหน้าตัดที่วาดแล้ว (ให้ sect/cut ข้าม)"""
    cap, fa = _ids(c.m)
    if not cap and not fa: return []
    used = [f for f in cuts if f.cls == 'trim' and (f.src in cap or f.src in fa)]
    if not used: return []
    mid = (c.bbox[0] + c.bbox[2]) / 2; at = {'layer': 'A-SECT-CUT'}
    region = unary_union([f.poly for f in used]).buffer(0.004)
    for g in _clusters([f.poly for f in used if f.src in fa]):          # เชิงชาย
        u0, z0, u1, z1 = g['geom'].bounds; out_left = (u0 + u1) / 2 < mid
        uo, ui = (u0, u1) if out_left else (u1, u0); s = 1 if out_left else -1
        t = abs(u1 - u0); h = z1 - z0
        P = [(uo, z1), (ui, z1), (ui, z0), (uo + s * t / 2, z0), (uo, z0 + 0.1 * h)]
        c.msp.add_lwpolyline(P, close=True, dxfattribs=dict(at, color=FA_EDGE))   # ขอบเชิงชายเส้นหนา (ต้นฉบับ · แรเงาเทาไม่กลบขอบ — Earth 11 ธ.ค. 2569 "เส้นขอบเชิงชายหาย")
        ht = c.msp.add_hatch(color=FA_HATCH[2], dxfattribs={'layer': 'A-SECT-HATC'})
        ht.set_pattern_fill(FA_HATCH[0], color=FA_HATCH[2], scale=FA_HATCH[1], definition=_pat.IMPERIAL_PATTERN[FA_HATCH[0]])
        ht.paths.add_polyline_path(P, is_closed=True)
    capg = unary_union([f.poly for f in used if f.src in cap]) if any(f.src in cap for f in used) else None
    for g in _clusters([f.poly for f in used if f.src in fa]):          # ชายคาต่ำ (เชิงชายถูกตัด ไม่มีครอบถูกตัด)
        if capg is not None and capg.distance(g['geom']) < 0.05: continue
        _barge_end(c, cuts, cap, g['geom'], (g['geom'].bounds[0] + g['geom'].bounds[2]) / 2 < mid)
    for g in _clusters([f.poly for f in used if f.src in cap]):         # ครอบ
        ps = sorted(g['ps'], key=lambda p: -(p.bounds[2] - p.bounds[0]))
        top = ps[0]; legs = sorted(ps[1:], key=lambda p: -(p.bounds[3] - p.bounds[1]))
        u0, _, u1, _ = top.bounds; out_left = (u0 + u1) / 2 < mid
        s = 1 if out_left else -1
        pts = list(top.exterior.coords)[:-1]
        def zat(u):                                                      # ผิวบนของแผ่นครอบที่ u (ขอบบน ประมาณเชิงเส้นระหว่างปลายสองข้าง)
            za = max(pz for pu, pz in pts if abs(pu - u0) < 0.01); zb = max(pz for pu, pz in pts if abs(pu - u1) < 0.01)
            return za + (zb - za) * (u - u0) / ((u1 - u0) or 1)
        uo, ui = (u0, u1) if out_left else (u1, u0)
        # เส้นเดี่ยวของครอบวางที่ผิวด้านเชิงชายของปีก (ต้นฉบับ ท12 A.4.01: ปีกห่างผิวนอกเชิงชาย 0.0125 · ขอบพับปลายแนบผิวเชิงชาย — Earth 12 ธ.ค. 2569 "ครอบต้องแนบเชิงชาย")
        ul = (legs[0].bounds[2] if out_left else legs[0].bounds[0]) if legs else uo
        P = [(ui + s * DRIP[0], zat(ui) - DRIP[1]), (ui, zat(ui)), (ul, zat(ul))]
        if legs:
            L = legs[0].bounds; P.append((ul, L[1]))
            if len(legs) > 1:
                R = legs[1].bounds; ur = R[2] if out_left else R[0]
                P += [(ur, L[1]), (ur, R[1])]
        c.msp.add_lwpolyline(P, dxfattribs=dict(at, color=4))
    gone = 0                                                              # เส้นขอบกล่องชิ้นเดียวกันข้างหลัง (ซ้อนแนวหน้าตัด)
    from shapely.geometry import LineString
    for e in list(c.msp.query('LWPOLYLINE[layer=="A-ELEV-ROOF"]')):
        pts = [(p[0], p[1]) for p in e.get_points('xy')]
        if len(pts) >= 2 and region.contains(LineString(pts)): c.msp.delete_entity(e); gone += 1
    # เศษเส้นของข้างหลังชิดเชิงชาย/ครอบที่ถูกตัด (ปลายครอบข้างจั่ว ปลายจันทันเหลื่อมผิวในเชิงชาย) → แบบขยายเห็นเป็นเส้นเกิน (Earth 12 ธ.ค. 2569)
    zone = unary_union([f.poly.buffer(NEAR) for f in used] + [sbox(*f.poly.bounds).buffer(NEAR) for f in used if f.src in fa])
    clipped = 0
    for e in list(c.msp.query('LWPOLYLINE[layer=="A-ELEV-ROOF" | layer=="A-ELEV-STEL"]')):
        pts = [(p[0], p[1]) for p in e.get_points('xy')]
        if len(pts) < 2: continue
        g = LineString(pts)                                              # เศษ = ยาวในเขตเกินครึ่ง (เส้นยาวที่มาชนเชิงชาย เช่น จันทัน คงไว้)
        if g.intersects(zone) and g.intersection(zone).length > 0.5 * g.length: c.msp.delete_entity(e); clipped += 1
    c.info['eave_trim'] = dict(cuts=len(used), removed=gone, clipped=clipped)
    return used

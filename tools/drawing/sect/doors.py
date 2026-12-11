"""บานเลื่อนรางแขวนมองด้านข้างในรูปตัด — รายละเอียดกรอบบานตามต้นฉบับ ท12 A.4.01 (บล็อก A$Ce2e9a733 · Earth 11 ธ.ค. 2569 "ประตูพิการ")

ต้นฉบับ: บานหนา 0.05 ขอบนอก + คิ้วกรอบขวางสูง 0.07 ที่ขอบล่าง/รอยแบ่งช่อง/ขอบบน (สี 2) + เส้นกระจกคู่กลางบาน (สี 1) ระหว่างคิ้ว
ช่องตามโมเดล opening_types.look.panes (ล่าง → บน) · ใช้กับบานที่เครื่องผิวสร้าง (elev/solids.hung_doors door_leaf src = id ช่อง)
"""
from shapely.geometry import box as sbox, LineString
from shapely.ops import unary_union

RAIL_H = 0.07
GLASS = 0.006


def draw(c):
    from elev import hidden
    m = c.m; OT = m.get('opening_types') or {}; O = {o['id']: o for o in m.get('openings', []) if o.get('id')}
    W = {w['id']: w for w in m.get('walls', [])}; n = 0
    for f in c.faces:
        if f.cls != 'door_leaf' or f.src not in O: continue
        o = O[f.src]; ty = OT.get(o['type']) or {}; lk = ty.get('look') or {}
        if lk.get('style') != 'slide_hung' or not lk.get('panes'): continue
        mask = f.poly.buffer(1e-4) if f.cut else (f.vis.buffer(1e-4) if f.vis is not None and not f.vis.is_empty else None)
        if mask is None or mask.is_empty: continue
        u0, z0, u1, z1 = f.poly.bounds
        if u1 - u0 > 0.15: continue                                  # มองตรงหน้า (ไม่ใช่ด้านข้าง) — ข้าม
        zs = [z0]
        for p in lk['panes'][:-1]: zs.append(zs[-1] + p)
        geo = []
        rails = [(z0, z0 + RAIL_H)] + [(z - RAIL_H / 2, z + RAIL_H / 2) for z in zs[1:]] + [(z1 - RAIL_H, z1)]
        for a, b in rails: geo.append(('r', sbox(u0, a, u1, b).exterior))
        uc = (u0 + u1) / 2
        for (a0, a1), (b0, b1) in zip(rails, rails[1:]):
            for du in (-GLASS / 2, GLASS / 2): geo.append(('g', LineString([(uc + du, a1), (uc + du, b0)])))
        for k, g in geo:
            for seg in hidden.segments(g.intersection(mask)):
                e = c.msp.add_lwpolyline(seg, dxfattribs={'layer': 'A-ELEV-DOOR', 'color': 2 if k == 'r' else 1}); n += 1
    return n

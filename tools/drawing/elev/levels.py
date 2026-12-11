"""คอลัมน์ระดับด้านขวารูปด้าน + เส้นระดับ (role level · ก้อน 4a) — ต้นฉบับ ท12 A.3.01–04 (วัดที่ 1:50 · ระยะบนกระดาษ มม.)

ระดับที่แสดง (Earth 9 ธ.ค. 2569 "ตามแนะนำ"): พื้นดิน ±0.00 + พื้นห้องหลัก (Plan.floor) + อะเส (levels ที่ desc/ชื่อมี "อะเส"/EAVE)
  + หลังโครงหลังคา (ระดับสูงสุดในโมเดลที่ไม่เกินผิวหลังคา) · แก้ต่อโครงการ drawing.elev_levels = {add: [ชื่อ], remove: [ชื่อ], labels: {ชื่อ: ข้อความ}}
ข้อความ = desc ของระดับ ตัดค่าระดับนำหน้าและวงเล็บท้าย · ไม่ขึ้นต้นด้วย "ระดับ" → "ระดับพื้นภายในอาคาร" (ท12 แก้เป็น "ระดับพื้นภายในห้องน้ำ" ใน labels)
รูปแบบ (ต้นฉบับ):
- เส้นระดับ CENTER2 สี 8 (A-GRID) ยาวเต็มพื้นที่เขียนในกรอบ (ซ้าย–ขวากรอบ) ทุกระดับที่แสดง
- มิติแนวตั้ง: แถวต่อช่วงระหว่างระดับ (เส้นช่วยเริ่มก่อนเส้นมิติ 6.14 มม.) + แถวรวม ±0.00–บนสุด ห่างออกไป 4 มม.
  (ต้นฉบับมีมิติรวม 3.70 ซ้ำอีกเส้นที่ +15.2 มม. — ไม่เขียนซ้ำ)
- เส้นต่อ สี 1 จาก +9.8 มม. ถึงหัวป้าย +16.84 มม. · ป้ายระดับ: เส้นนอน สี 2 ยาว 43.1 มม. · สามเหลี่ยมสี 3 ยอดชี้ลงแตะเส้น ที่ +2.1 มม.
  สูง 1.48 กว้าง 1.7 มม. · ค่าระดับ สูง 1.82 มม. ที่ +3.34 มม. · คำอธิบาย สูง 1.7 มม. ที่ +13.34 มม. (ฐานตัวอักษรเหนือเส้น 0.48 มม. · สี 2)
"""
import re
from common.core import Plan, text_w

ROLES = ('level',)
CHAIN_EXT_MM = 6.14
TOTAL_MM = 4.0
LEAD_MM = (9.82, 16.84)
H_MM = 43.1


def pick(m):
    """→ [(z, ค่า, ข้อความ)] เรียงจากล่างขึ้นบน"""
    cfg = (m.get('drawing') or {}).get('elev_levels') or {}
    lv = m.get('levels') or []
    P = Plan(m)
    roof_top = max([max(r.get('eave', 0), r.get('eave', 0)) for r in m.get('roofs', [])] + [0])
    try:
        from .solids import roof_z
        roof_top = max([max(roof_z(r)(*p[:2]) for p in r['outline']) for r in m.get('roofs', []) if r.get('outline')] + [roof_top])
    except Exception: pass
    want = set()
    for L in lv:
        z = L.get('z', 0); txt = (L.get('desc') or '') + ' ' + L.get('name', '')
        if abs(z) < 1e-6: want.add(L['name'])
        if abs(z - P.floor) < 1e-6: want.add(L['name'])
        if 'อะเส' in txt or L.get('name', '').upper() == 'EAVE': want.add(L['name'])
    below = [L for L in lv if L.get('z', 0) <= roof_top + 1e-6 and L.get('z', 0) > 0]
    if below: want.add(max(below, key=lambda L: L['z'])['name'])
    want |= set(cfg.get('add') or []); want -= set(cfg.get('remove') or [])
    out = []
    for L in sorted((L for L in lv if L['name'] in want), key=lambda L: L['z']):
        z = L['z']; lab = (cfg.get('labels') or {}).get(L['name'])
        if not lab:
            d = re.sub(r'^[±+\-]?\s*\d+(?:\.\d+)?\s*', '', (L.get('desc') or '').strip())
            d = re.sub(r'\s*\([^)]*\)\s*$', '', d).strip()
            lab = d if d.startswith('ระดับ') else 'ระดับพื้นภายในอาคาร'
        val = '%%P0.00' if abs(z) < 1e-6 else f'{z:+.2f}'
        out.append((z, val, lab))
    return out


def draw_lines(c, x0, x1):
    for z, _, _ in c.levels:
        c.msp.add_lwpolyline([(x0, z), (x1, z)], dxfattribs={'layer': 'A-GRID'})


OUTER_MM = (6.36, 15.24)     # รูปตัด: มิติรวมเส้นที่ 2 (ต้นฉบับ ท12 A.4.01–06 ทุกแผ่น: จุดวัด/แนวเส้นห่างแถวต่อช่วง 6.36 / 15.24 มม.)


def draw(c, xline, outer=False):
    """xline = แนวเส้นมิติแถวต่อช่วง (ม.) · คืนขอบขวาของคอลัมน์
    outer = รูปตัด: มิติรวมล่างสุด→บนสุดอีกเส้นถัดออกไป (ต้นฉบับ ท12 A.4.01–06 · Earth 11 ธ.ค. 2569 "มิติความสูงรวม ±0.00 → +3.70 ทุกแผ่น")"""
    from .grid import dim
    k, msp, T = c.k, c.msp, c.T
    zs = [z for z, _, _ in c.levels]
    for a, b in zip(zs, zs[1:]):
        dim(c, (xline - CHAIN_EXT_MM * k, a), (xline - CHAIN_EXT_MM * k, b), xline, vert=True)
    if len(zs) > 1:
        dim(c, (xline, zs[0]), (xline, zs[-1]), xline + TOTAL_MM * k, vert=True)
        if outer: dim(c, (xline + OUTER_MM[0] * k, zs[0]), (xline + OUTER_MM[0] * k, zs[-1]), xline + OUTER_MM[1] * k, vert=True)
    hx = xline + LEAD_MM[1] * k; right = hx + H_MM * k
    A = {'layer': 'A-ANNO-LEVL'}
    for z, val, lab in c.levels:
        msp.add_line((xline + LEAD_MM[0] * k, z), (hx, z), dxfattribs={**A, 'color': 1})
        msp.add_line((hx, z), (right, z), dxfattribs={**A, 'color': 2})
        tx = hx + 2.1 * k
        msp.add_lwpolyline([(tx, z), (tx + 0.85 * k, z + 1.48 * k), (tx - 0.85 * k, z + 1.48 * k)], close=True, dxfattribs={**A, 'color': 3})
        e = T(val, (hx + 3.34 * k, z + 0.48 * k), h=1.82 * k, layer='A-ANNO-LEVL', align='LEFT'); e.dxf.color = 2
        e = T(lab, (hx + 13.34 * k, z + 0.48 * k), h=1.7 * k, layer='A-ANNO-LEVL', align='LEFT'); e.dxf.color = 2
        right = max(right, hx + 13.34 * k + text_w(lab, 1.7 * k))
    c.info['levels'] = [v for _, v, _ in c.levels]
    return right

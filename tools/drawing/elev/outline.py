"""เส้นรูปทรงรูปด้าน (role elev / roof / ground · ก้อน 4a) — ต้นฉบับ ท12 A.3.01–04
- ผิวที่มองเห็น (solids → hidden): ผนัง เสา พื้น เคาน์เตอร์ A-ELEV-WALL สี 2 (0.20) · หลังคา เชิงชาย ครอบ A-ELEV-ROOF สี 15 (0.18 เทาเข้ม)
  · โครงเหล็ก (โครงถัก อะเส) A-ELEV-STEL สี 15 · แผ่นปิดช่อง (ประตู บล็อก) ชั้นเดียวกับผนัง (ลาย/รายละเอียดอยู่ก้อน 4b)
- เส้นพื้นดิน ±0.00 A-ELEV-GRND สี 5 (0.50) เลยขอบอาคาร/ชายคาข้างละ 4.4 มม. (ต้นฉบับ 0.222 ม. ที่ 1:50)
"""
from . import solids, hidden
from .view import View

ROLES = ('elev', 'roof', 'truss', 'ground')
GROUND_EXT_MM = 4.44
LAYER_OF = {'A-ELEV': 'A-ELEV-WALL'}


def compute(c, look):
    """โมเดล → ผิว → เส้นที่มองเห็น · เก็บ c.V c.faces c.vis c.cover c.bbox (u0, v0, u1, v1)"""
    c.V = V = View(look)
    c.faces = solids.build(V, c.m)
    c.vis, c.cover = hidden.visible(c.faces)
    b = c.cover.bounds if c.cover is not None else (0, 0, 1, 1)
    c.bbox = (b[0], 0.0, b[2], b[3])
    return c.bbox


# รูปตัด: เส้นของที่มองเห็นข้างหลัง (ไม่ถูกตัด) บางกว่ารูปด้าน — วัดจาก PDF ต้นฉบับ ท12 A.4.03: ขอบผนัง/ช่อง ≈ 0.09 มม. ดำ · เสา ≈ 0.13 มม. เทา (Earth 11 ธ.ค. 2569)
SECT_SEEN = {'column': 8}
SECT_SEEN_DEFAULT = 253          # UDM_A2R.ctb สี 253 = 0.09 ดำ


def draw(c):
    n = 0
    by = {}
    sect = solids.CLIP is not None
    for layer, color, cls, geom in c.vis:
        if cls == 'rail': continue                 # ราวจับ: เขียนหลังสุขภัณฑ์ (elev/fixtures.rails — สุขภัณฑ์ที่อยู่หน้ากว่าบัง)
        if sect and LAYER_OF.get(layer, layer) == 'A-ELEV-WALL': color = SECT_SEEN.get(cls, SECT_SEEN_DEFAULT)
        by.setdefault((LAYER_OF.get(layer, layer), color), []).append(geom)
    for (lay, color), gs in by.items():
        for seg in hidden.segments(hidden.merge_straight(gs)):
            e = c.msp.add_lwpolyline(seg, dxfattribs={'layer': lay})
            if color is not None: e.dxf.color = color
            n += 1
    c.info['elev_lines'] = n


def ground(c):
    """เส้นพื้นดิน — เขียนหลังเส้นระดับ (เส้นหนาทับเส้นประ ±0.00 ไม่เป็นลายขาด ๆ · Earth 10 ธ.ค. 2569 ภาพ 5)"""
    u0, _, u1, _ = c.bbox; ex = GROUND_EXT_MM * c.k
    c.msp.add_lwpolyline([(u0 - ex, 0.0), (u1 + ex, 0.0)], dxfattribs={'layer': 'A-ELEV-GRND'})


def roof_u(c):
    us = [c.V.u(*p[:2]) for r in c.m.get('roofs', []) for p in (r.get('outline') or [])]
    c.roof_u = (min(us), max(us)) if us else None
    return c.roof_u

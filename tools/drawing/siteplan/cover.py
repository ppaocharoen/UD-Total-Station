"""ปก (ไม่มีเลขแผ่น) — ตามหน้า 1 ต้นฉบับ ท12 · ดู siteplan/__init__.py

ตำแหน่ง/ขนาดวัดจาก DXF ต้นฉบับ (ปก ท12 พื้นที่พิมพ์ 891.06–920.76 × 1378.5–1399.5 = A3 ที่ 1:70.7) แปลงเป็นกรอบเรา (สเกล 1 = 1:100 ·
มุมกรอบ = 0,0 · พื้นที่พิมพ์ −0.85…41.15 × −1.05…28.65 เท่ากรอบแผ่นอื่น) — กรอบปก = เส้นขอบรอบเดียว สี 6 ขนาดเท่ากรอบนอก UD-A3-FRAME
ข้อความ cordia.shx wf 0.95 กลางกระดาษ: หน่วยงาน 3 บรรทัด สี 3 สูง 5.97 มม. · ชื่อโครงการ 2 บรรทัด สี 10 สูง 7.89 มม. · สถานที่ก่อสร้าง สี 3 สูง 5.97 มม.
ตราเทศบาล = บล็อกตราในกรอบหน่วยงาน (A$C00651211) ขยายเป็น Ø 48.5 มม. ศูนย์สูงจากขอบล่าง 247 มม."""
from common.core import FRAME_W, FRAME_H, setup

ROLES = {'FLAME3': 'กรอบ ตรา ข้อความปก'}
SEAL = 'A$C00651211'            # ตราเทศบาลในแม่แบบกรอบ (บล็อกเดียวกับต้นฉบับ A$C2397003d)
SEAL_D, SEAL_C = 0.7817, (0.44024, -0.46549)   # Ø ที่สเกล 1 · ศูนย์ตราเทียบจุดวาง (วัดจากแม่แบบ)
CX = FRAME_W / 2
# (y ฐานบรรทัด, สูง, สี) — วัดจากต้นฉบับ
AGENCY = [(19.033, 0.597, 3), (16.984, 0.597, 3), (15.288, 0.597, 3)]
PROJECT = [(10.069, 0.789, 10), (8.019, 0.789, 10)]
SITE = [(4.257, 0.597, 3), (2.389, 0.597, 3)]
SEAL_AT, SEAL_DIA = (CX, 24.73), 4.85


def cover_block(doc):
    if 'UD-A3-COVER' in doc.blocks: return
    b = doc.blocks.new('UD-A3-COVER')
    b.add_lwpolyline([(0, 0), (FRAME_W, 0), (FRAME_W, FRAME_H), (0, FRAME_H)], close=True, dxfattribs={'layer': '0', 'color': 6})


def draw(doc, m, ox=0.0, oy=0.0):
    setup(doc, 100)
    cover_block(doc)
    msp = doc.modelspace()
    d = m.get('drawing') or {}; cv = d.get('cover') or {}
    proj = cv.get('project') or ['โครงการ' + ((d.get('sheet') or {}).get('project') or [''])[0]] + ((d.get('sheet') or {}).get('project') or [])[1:]
    msp.add_blockref('UD-A3-COVER', (ox, oy), dxfattribs={'layer': 'FLAME3'})
    msp.add_blockref('UD-A3-PLOT', (ox, oy), dxfattribs={'layer': 'DEFPOINTS'})
    k = SEAL_DIA / SEAL_D
    msp.add_blockref(SEAL, (ox + SEAL_AT[0] - SEAL_C[0] * k, oy + SEAL_AT[1] - SEAL_C[1] * k), dxfattribs={'xscale': k, 'yscale': k, 'layer': 'FLAME3'})

    def T(txt, y, h, color):
        if not txt: return
        e = msp.add_text(txt, height=h, dxfattribs={'layer': 'FLAME3', 'style': '1-100', 'color': color, 'width': 0.95})
        e.set_placement((ox + CX, oy + y), align=__import__('ezdxf').enums.TextEntityAlignment.BOTTOM_CENTER)
    for t, (y, h, c) in zip(cv.get('agency') or ['ส่วนควบคุมการก่อสร้าง', 'สำนักช่าง', 'เทศบาลนครอุดรธานี'], AGENCY): T(t, y, h, c)
    for t, (y, h, c) in zip(proj, PROJECT): T(t, y, h, c)
    for t, (y, h, c) in zip([cv.get('site_label', 'สถานที่ก่อสร้าง'), cv.get('site', '')], SITE): T(t, y, h, c)
    return dict(frame=(ox, oy, FRAME_W, FRAME_H), lines=len(proj))

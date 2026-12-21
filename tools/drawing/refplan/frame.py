"""กรอบเรียบของผังอ้างอิง (Earth 22 ธ.ค. 2569: "เปลี่ยนเป็นกรอบเรียบที่บ่งบอกว่าใช้สำหรับคำนวณปริมาณ มันจะสับสนกับแบบจริง")

บล็อก `UD-QTY-FRAME` ขนาดเท่า UD-A3-FRAME (สเกล 1 = 1:100 · plotpdf พิมพ์หน้าละกรอบเหมือนกัน) — ไม่มีตราหน่วยงาน ไม่มีช่องผู้ลงนาม
แถบล่างสูง 2.21 (เท่ากรอบหน่วยงาน · พื้นที่วางรูปเดิม): [เอกสารประกอบรายการคำนวณปริมาณงาน / ไม่ใช่แบบก่อสร้าง] [โครงการ] [ชื่อแผ่น] [แผ่น REF.0x จาก n]
มุมขวาบน: กล่อง "ใช้ประกอบการคำนวณปริมาณงานเท่านั้น · ห้ามใช้ก่อสร้าง" """
from common.core import FRAME_W, FRAME_H

NAME = 'UD-QTY-FRAME'
X_IN0, Y_IN0, X_IN1, Y_IN1, STRIP = 0.142, 0.139, 40.218, 27.44, 2.21
COLS = (13.2, 27.0, 36.2)          # เส้นแบ่งช่องในแถบล่าง (พิกัดบล็อก)


def block(doc):
    if NAME in doc.blocks: return
    b = doc.blocks.new(NAME)
    A = {'layer': 'FLAME3'}
    b.add_lwpolyline([(0, 0), (FRAME_W, 0), (FRAME_W, FRAME_H), (0, FRAME_H)], close=True, dxfattribs={**A, 'color': 7})
    b.add_lwpolyline([(X_IN0, Y_IN0), (X_IN1, Y_IN0), (X_IN1, Y_IN1), (X_IN0, Y_IN1)], close=True, dxfattribs={**A, 'color': 5})
    b.add_line((X_IN0, STRIP), (X_IN1, STRIP), dxfattribs={**A, 'color': 5})
    for x in COLS: b.add_line((x, Y_IN0), (x, STRIP), dxfattribs={**A, 'color': 7})


def draw(c, sheet_no, title, total=4):
    """กรอบ + ข้อความในแถบล่าง ที่ c.lay (ox oy จาก structural.common.layout) · ข้อความอยู่ใน modelspace (plotpdf วาดข้อความทีหลัง)"""
    doc, msp, L = c.doc, c.msp, c.lay
    block(doc)
    s, ox, oy = L['s'], L['ox'], L['oy']
    msp.add_blockref(NAME, (ox, oy), dxfattribs={'xscale': s, 'yscale': s, 'layer': 'FLAME3'})
    cs = f'1-{c.scale}'
    def T(txt, x, y, h, align='MIDDLE_LEFT', color=7, bold=False):
        e = c.T(txt, (ox + x * s, oy + y * s), h=h * s, layer='FLAME3', style=cs, align=align); e.dxf.color = color
        if bold: e.dxf.lineweight = 50
        return e
    mid = (Y_IN0 + STRIP) / 2
    T('เอกสารประกอบรายการคำนวณปริมาณงาน', 0.45, mid + 0.42, 0.28, color=7, bold=True)
    T('ใช้ไล่ตำแหน่งรหัสชิ้นในรายการคำนวณ · ไม่ใช่แบบก่อสร้าง', 0.45, mid - 0.42, 0.22, color=7)
    sh = (c.m.get('drawing') or {}).get('sheet') or c.m.get('meta', {}).get('sheet') or {}
    T('โครงการ', COLS[0] + 0.25, STRIP - 0.32, 0.17)
    pj = sh.get('project') or [c.m.get('meta', {}).get('name', '')]
    for i, line in enumerate(pj[:2]):
        T(line, (COLS[0] + COLS[1]) / 2, mid + (0.25 - 0.55 * i if len(pj) > 1 else -0.1), 0.2, align='MIDDLE_CENTER')
    T('ชื่อแผ่น', COLS[1] + 0.25, STRIP - 0.32, 0.17)
    T(title, (COLS[1] + COLS[2]) / 2, mid - 0.15, 0.24, align='MIDDLE_CENTER', bold=True)
    T('แผ่น', COLS[2] + 0.25, STRIP - 0.32, 0.17)
    T(sheet_no, (COLS[2] + X_IN1) / 2, mid - 0.05, 0.3, align='MIDDLE_CENTER', color=3, bold=True)
    T(f'จาก {total} แผ่น', (COLS[2] + X_IN1) / 2, Y_IN0 + 0.3, 0.17, align='MIDDLE_CENTER')
    # มุมขวาบน
    x1, y1 = X_IN1 - 0.3, Y_IN1 - 0.3; w, h = 11.0, 0.9
    msp.add_lwpolyline([(ox + (x1 - w) * s, oy + (y1 - h) * s), (ox + x1 * s, oy + (y1 - h) * s), (ox + x1 * s, oy + y1 * s), (ox + (x1 - w) * s, oy + y1 * s)],
                       close=True, dxfattribs={'layer': 'FLAME3', 'color': 5})
    T('ใช้ประกอบการคำนวณปริมาณงานเท่านั้น · ห้ามใช้ก่อสร้าง', x1 - w / 2, y1 - h / 2, 0.22, align='MIDDLE_CENTER', bold=True)
    c.info['frame'] = (ox, oy, FRAME_W * s, FRAME_H * s)

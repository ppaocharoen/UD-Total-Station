"""ส่วนร่วมแบบไฟฟ้า: เลเยอร์ E- · บล็อกสัญลักษณ์ (รูปทรงวัดจากบล็อกใน DXF ต้นฉบับ ท12 E.2.01 — ไม่มียี่ห้อ จึงสร้างในโค้ด)"""
from sanitary import common as sc

# สีตามต้นฉบับ (A2R: 1 = 0.13 · 2 = 0.20 · 7 = 0.25 · 15 = 0.18)
E_LAYERS = {
    'E-LITE': (2, 'Continuous'),       # โคม (C-FLUORESCENT · ขอบสี 2 ในสี 1) · โคมกิ่งสี 7
    'E-SWCH': (15, 'Continuous'),      # สวิตช์ (SWICH สี 15)
    'E-POWR': (7, 'Continuous'),       # เต้ารับ (SWICH-1 สี 7)
    'E-PANL': (7, 'Continuous'),       # แผงควบคุม (LOADCENTER สี 7 · แรเงา 252)
    'E-COND': (7, 'CENTER2'),          # แนวท่อร้อยสายตามโมเดล + กล่องต่อสาย (ต้นฉบับไม่มี · หนา 0.25 ให้เด่นกว่าพื้นหลัง)
    'E-CTRL': (30, 'CENTER2'),         # เส้นโยงสวิตช์-โคม (EL_wire สี 30 CENTER2 ltscale 0.2)
}
LTS = 0.2                              # ltscale เส้น CENTER2 ที่ 1:50
SW_R, SW_OFF, SW_GAP = 0.0837, 0.10, 0.187   # รัศมีวงสวิตช์ · ระยะศูนย์จากผิวผนัง · ระยะห่างศูนย์น้อยสุดเมื่ออยู่ติดกัน (ม. ที่ 1:50)
LC_W, LC_H = 0.5325, 0.2285            # แผง LC (บล็อกต้นฉบับ × 0.64)


def setup(doc):
    sc.setup(doc)
    for n, (col, lt) in E_LAYERS.items():
        if n not in doc.layers: doc.layers.add(n, color=col, linetype=lt)
    def blk(name):
        return None if name in doc.blocks else doc.blocks.new(name)
    A = {'layer': '0', 'color': 0}
    b = blk('UD-E-SW')                 # วงกลม S (ศูนย์กลางวง)
    if b is not None:
        b.add_circle((0, 0), SW_R, dxfattribs=A)
        b.add_text('S', height=0.1, dxfattribs={**A, 'style': 'Cordia' if 'Cordia' in doc.styles else 'Standard'}).set_placement((0, 0), align=_mid())
    b = blk('UD-E-OUT')                # เต้ารับมีฝาปิดกันน้ำ: เส้นผนัง + วงกลม + ขา 2 เส้น + กรอบ (0,0 = ผิวผนัง ยื่น +X)
    if b is not None:
        s = 0.8
        for y in (0.042, -0.040): b.add_line((0, y * s), (0.255 * s, y * s), dxfattribs=A)
        b.add_circle((0.128 * s, 0), 0.0926 * s, dxfattribs=A)
        b.add_line((0, 0.093 * s), (0, -0.093 * s), dxfattribs=A)
        b.add_lwpolyline([(0.017, -0.085), (0.187, -0.085), (0.187, 0.085), (0.017, 0.085)], close=True, dxfattribs={'layer': '0', 'color': 1})
    b = blk('UD-E-WALL')               # โคมกิ่งติดผนัง (0,0 = ผิวผนัง ยื่น −Y)
    if b is not None:
        b.add_lwpolyline([(-0.1, -0.025), (0.1, -0.025), (0.1, 0), (-0.1, 0)], close=True, dxfattribs=A)
        b.add_line((0, -0.025), (0, -0.153), dxfattribs=A); b.add_circle((0, -0.153), 0.087, dxfattribs=A)
        for x in (0.141, -0.141): b.add_line((0, -0.153), (x, -0.295), dxfattribs=A)
    b = blk('UD-E-GND')                # หลักดิน: วงกลม + ขีดลงดิน 3 เส้น (0,0 = ศูนย์แท่ง)
    if b is not None:
        b.add_circle((0, 0), 0.045, dxfattribs=A); b.add_line((0, -0.045), (0, -0.12), dxfattribs=A)
        for y, w in ((-0.12, 0.09), (-0.155, 0.055), (-0.19, 0.02)): b.add_line((-w, y), (w, y), dxfattribs=A)
    b = blk('UD-E-LC')                 # แผงควบคุม (0,0 = กลางแผง)
    if b is not None:
        w, h = LC_W / 2, LC_H / 2
        t = b.add_hatch(color=252, dxfattribs={'layer': '0'}); t.paths.add_polyline_path([(-w, -h), (w, -h), (w, h)], is_closed=True)
        b.add_line((-w, -h), (w, h), dxfattribs=A); b.add_lwpolyline([(-w, -h), (w, -h), (w, h), (-w, h)], close=True, dxfattribs=A)


def _mid():
    from ezdxf.enums import TextEntityAlignment
    return TextEntityAlignment.MIDDLE_CENTER


def lamp(c, at, ang, L, layer='E-LITE'):
    """โคมหลอด LED (บล็อก A$C59DC7984): กรอบ L × 0.05 สี 2 · หลอดเส้นประสี 1 · ขั้วสองปลาย · บังของข้างใต้"""
    import math
    from common.core import wipeout
    f = c.scale / 50; w = 0.05 * f; u = (math.cos(ang), math.sin(ang)); n = (-u[1], u[0]); h = L / 2
    P = lambda a, b: (at[0] + a * u[0] + b * n[0], at[1] + a * u[1] + b * n[1])
    R = lambda a0, a1, b0, b1: [P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)]
    wipeout(c.msp, R(-h, h, -w / 2, w / 2), layer)
    c.L(R(-h, h, -w / 2, w / 2), layer, close=True, color=2)
    c.L(R(-h + w / 2, h - w / 2, -w / 4, w / 4), layer, close=True, color=1, linetype='HIDDEN', ltscale=0.5 * f)
    for s in (-1, 1): c.L([P(s * (h - w / 2), -w / 2), P(s * (h - w / 2), w / 2)], layer, color=1)
    return R(-h, h, -w / 2, w / 2)


def to_e(doc):
    """กริด/มิติ (A-) + เครื่องมือหมวด SN ที่ใช้ร่วม (SN-) → E- · ภาพพื้นหลังอาคารคงชั้น A-"""
    def new(lay):
        if lay.startswith(('A-GRID', 'A-ANNO')): n = 'E-' + lay[2:]
        elif lay.startswith('SN-'): n = 'E-' + lay[3:]
        else: return None
        if n not in doc.layers:
            s = doc.layers.get(lay); doc.layers.add(n, color=s.dxf.color, linetype=s.dxf.linetype)
        return n
    def ren(e):
        lay = e.dxf.layer if e.dxf.hasattr('layer') else '0'; n = new(lay)
        if n: e.dxf.layer = n
        for a in getattr(e, 'attribs', []):
            q = new(a.dxf.layer)
            if q: a.dxf.layer = q
    for e in doc.modelspace(): ren(e)
    for b in doc.blocks:
        if b.name.startswith('*D'):
            for e in b: ren(e)
    for n in [l.dxf.name for l in doc.layers if l.dxf.name.startswith('SN-')]: doc.layers.remove(n)
    for n in [b.name for b in doc.blocks if b.name.startswith('UD-SN-')]: doc.blocks.delete_block(n, safe=False)

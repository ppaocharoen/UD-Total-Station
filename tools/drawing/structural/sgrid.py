"""แปลนโครงสร้าง: เส้นกริด + หัวกริด + มิติกริด 2 แถว (บน/ซ้าย) — ลอกจากต้นฉบับ ท12 S.2.01 (20 ธ.ค. 2569)

ระยะวัดจากกริดนอกสุด (มม. บนกระดาษ · ต้นฉบับ 1:50):
- ปลายเส้นกริด: บน/ซ้าย 33.0 · ล่าง 28.0 · ขวา 35.6 — ถ้าของในแปลน (ฐานราก ขอบพื้นทางเดิน) ยื่นเกินกริด ปลายเลยของนั้นอย่างน้อย บน/ซ้าย 10 · ล่าง 6 · ขวา 13 (S.2.02 ทางเดินยื่น 1.10)
- มิติแถวใน (ช่วงกริด) ห่างปลายเส้นกริด 11.9 · แถวนอก (กริดแรก–สุดท้าย) +4.0 · เส้นช่วยเริ่มเลยปลายกริด 1.5 (แถวนอกเริ่มใต้แถวนอก 7.4) ปลายเลยเส้นมิติ 1.0
- หัวกริด: ฐานขีด = แถวนอก + 2.7 (บล็อก UD-GRID-TAG เดียวกับแปลนพื้น)"""
from common.grid import tag

END_MM = {'top': (33.0, 10.0), 'left': (33.0, 10.0), 'bottom': (28.0, 6.0), 'right': (35.6, 13.0)}
ROW1_MM, ROW_MM, EXO_MM, OUT_EXT_MM, TAG_MM = 11.9, 4.0, 1.5, 7.4, 2.7


def ends(c, ext):
    """ปลายเส้นกริดแต่ละด้าน (พิกัดโลก) · ext = กรอบของในแปลน (x0, y0, x1, y1)"""
    k, P = c.k, c.P
    gx = [g['coord'] for g in P.gx]; gy = [g['coord'] for g in P.gy]
    e = END_MM
    return dict(top=max(max(gy) + e['top'][0] * k, ext[3] + e['top'][1] * k), bottom=min(min(gy) - e['bottom'][0] * k, ext[1] - e['bottom'][1] * k),
                left=min(min(gx) - e['left'][0] * k, ext[0] - e['left'][1] * k), right=max(max(gx) + e['right'][0] * k, ext[2] + e['right'][1] * k))


def draw(c, ext):
    """เส้นกริด + หัวกริด · คืน กรอบรวม (x0, y0, x1, y1) สำหรับวางกรอบแผ่น"""
    msp, k, P = c.msp, c.k, c.P; E = ends(c, ext); c.sgrid_E = E
    blk = 'UD-GRID-TAG' in c.doc.blocks
    tb = E['top'] + (ROW1_MM + ROW_MM + TAG_MM) * k; lb = E['left'] - (ROW1_MM + ROW_MM + TAG_MM) * k
    for g in P.gx:
        msp.add_line((g['coord'], E['bottom']), (g['coord'], E['top']), dxfattribs={'layer': 'A-GRID'})
        tag(c, g['name'], (g['coord'], tb), 0, blk)
    for g in P.gy:
        msp.add_line((E['left'], g['coord']), (E['right'], g['coord']), dxfattribs={'layer': 'A-GRID'})
        tag(c, g['name'], (lb, g['coord']), 90, blk)
    rr = (0.682 + 0.372) * 10 * k                   # ขีด + วงกลมหัวกริด (สเกลบล็อก 10k)
    return (lb - rr, E['bottom'], E['right'], tb + rr)


def dims(c, edges=None):
    """มิติกริด 2 แถว บน + ซ้าย (หัวจุดที่กริด UD-DIM-DOT) · edges = (x0, y0, x1, y1) ขอบหลังคา → เพิ่มช่วงชายคาในแถวใน (หัวขีด · S.2.03–S.2.05)"""
    msp, k, P, E = c.msp, c.k, c.P, c.sgrid_E; n = 0
    dot = 'UD-DIM-DOT' if 'UD-DIM-DOT' in c.doc.blocks else c.doc.dimstyles.get(c.dimname).dxf.dimblk
    for side in ('top', 'left'):
        horiz = side == 'top'; out = 1 if horiz else -1
        gs = sorted(g['coord'] for g in (P.gx if horiz else P.gy))
        if len(gs) < 2: continue
        e0 = E[side]
        row1 = list(zip(gs, gs[1:]))
        if edges:
            lo, hi = (edges[0], edges[2]) if horiz else (edges[1], edges[3])
            row1 = [(lo, gs[0])] * (lo < gs[0] - 0.05) + row1 + [(gs[-1], hi)] * (hi > gs[-1] + 0.05)
        tick = c.doc.dimstyles.get(c.dimname).dxf.dimblk
        for i, segs in enumerate((row1, [(gs[0], gs[-1])] if len(gs) > 2 else [])):
            base = e0 + out * (ROW1_MM + i * ROW_MM) * k
            p0 = e0 + out * EXO_MM * k if i == 0 else base - out * OUT_EXT_MM * k
            for a, b in segs:
                ov = {'dimsah': 1, 'dimblk1': dot if any(abs(a - g) < 1e-4 for g in gs) else tick, 'dimblk2': dot if any(abs(b - g) < 1e-4 for g in gs) else tick, 'dimexo': 0}
                if horiz: d = msp.add_linear_dim(base=(a, base), p1=(a, p0), p2=(b, p0), dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
                else: d = msp.add_linear_dim(base=(base, a), p1=(p0, a), p2=(p0, b), angle=90, dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
                d.render(); n += 1
    c.info['grid_dims'] = n

"""แปลนหลังคา: มิติ 2 แถว บน + ซ้าย (role dims) — ต้นฉบับ ท12 A.2.02 (9 ธ.ค. 2569)
- แถวใน (ห่างขอบหลังคา 22.9 มม.) = ชายคา + ช่วงกริด · แถวนอก (+4 มม.) = กริดแรก–สุดท้าย
- เส้นช่วยที่กริด: ตามปลายเส้นกริด (แถวใน) / ยาว 7.9 มม. (แถวนอก) · ปลายกริด = จุด (UD-DIM-DOT)
- ปลายชายคา: ขีดเฉียง + เส้นช่วย HIDDEN2 สี 9 จากขอบหลังคา (เว้น 1.5 มม.) ถึงเลยเส้นมิติ 1 มม. (ปิดเส้นช่วยของมิติ)"""
from common.grid import ends

ROLES = ('dims',)
FIRST_MM, ROW_MM, OUT_EXT_MM = 22.88, 4.0, 7.92


def draw(c):
    msp, k, P = c.msp, c.k, c.P; E = ends(c); n = 0
    dot = 'UD-DIM-DOT' if 'UD-DIM-DOT' in c.doc.blocks else None
    dflt = c.doc.dimstyles.get(c.dimname).dxf.dimblk
    for side in ('top', 'left'):
        horiz = side == 'top'
        gs = sorted(g['coord'] for g in (P.gx if horiz else P.gy))
        if not gs: continue
        lo, hi = (c.x0, c.x1) if horiz else (c.y0, c.y1); edge = c.y1 if horiz else c.x0; out = 1 if horiz else -1
        row1 = [(lo, gs[0])] * (lo < gs[0] - 0.05) + list(zip(gs, gs[1:])) + [(gs[-1], hi)] * (hi > gs[-1] + 0.05)
        rows = [(row1, abs(edge + out * FIRST_MM * k - (E['top'] if horiz else E['left']))), ([(gs[0], gs[-1])], OUT_EXT_MM * k)]
        for i, (segs, ext) in enumerate(rows):
            base = edge + out * (FIRST_MM + i * ROW_MM) * k
            for a, b in segs:
                ga, gb = any(abs(a - g) < 1e-4 for g in gs), any(abs(b - g) < 1e-4 for g in gs)
                ov = {'dimsah': 1, 'dimblk1': dot if dot and ga else dflt, 'dimblk2': dot if dot and gb else dflt, 'dimse1': 0 if ga else 1, 'dimse2': 0 if gb else 1}
                pb = base - out * ext
                if horiz: d = msp.add_linear_dim(base=(a, base), p1=(a, pb), p2=(b, pb), dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
                else: d = msp.add_linear_dim(base=(base, a), p1=(pb, a), p2=(pb, b), angle=90, dimstyle=c.dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
                d.render(); n += 1
                for v, g in ((a, ga), (b, gb)):                     # เส้นช่วยปลายชายคา
                    if g: continue
                    p0, p1 = edge + out * 1.5 * k, base + out * 1.0 * k
                    msp.add_line(*(((v, p0), (v, p1)) if horiz else ((p0, v), (p1, v))), dxfattribs={'layer': 'A-ANNO-DIMS', 'color': 9, 'linetype': 'HIDDEN2'})
    c.info['dims'] = n

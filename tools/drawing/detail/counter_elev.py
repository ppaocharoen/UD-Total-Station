"""ก้อน 6d: A.6.05 รูปด้านเคาน์เตอร์ T.1 / T.2 1:25 (ต้นฉบับ ท12 PDF หน้า 21) — สกิล dw-detail

drawing.details[] = {sheet: 'A.6.05', counters: [...], elevs: [{id, axis, at, look, x: [x0, x1], title}]}
- รูปด้านเคาน์เตอร์ = ระนาบตัด sect/ ที่ตำแหน่งสัญลักษณ์ T.n บนแปลน A.6.04 (Earth 17 ธ.ค. 2569) มองไปทางเคาน์เตอร์
  · ของที่ถูกตัดแรเงาหน้าตัด · ของหลังระนาบฉายเป็นรูปด้าน (ลบเส้นบัง · ลายวัสดุ elev/patterns)
  · กรอบ: u ตาม x ของ elev · z = พื้นฝั่งเคาน์เตอร์ − ELEV_Z[0] → ยอดผนัง + ELEV_Z[1] · กรอบเส้นประ HIDDEN2
- ร่าง 1 (6d-1): เรขาคณิต + กรอบ + ชื่อรูป · คำอธิบาย (กากบาทใต้เคาน์เตอร์ กระจก MIRROR ก๊อก ท่อ PVC มิติ ป้าย) ก้อนถัดไป
"""
from shapely.geometry import box as sbox
from common.core import *
from common import clipwin
from detail import disroom as D
from detail import counter as CT

ELEV_AT_MM = {'T.1': (37.35, 109.7), 'T.2': (232.45, 107.9)}    # (ขอบซ้ายกรอบ, ระดับพื้นฝั่งเคาน์เตอร์) จากจุดตั้งกรอบแผ่น · วัดจาก PDF ต้นฉบับ − (8.35, 9.9) มม. (ร่าง: ยังไม่เทียบ DXF)
TITLE_AT_MM = {'T.1': (50.55, 63.5), 'T.2': (266.45, 63.5)}
ELEV_Z = (0.05, 0.10)                                           # กรอบ: ต่ำกว่าพื้นฝั่งเคาน์เตอร์ · สูงกว่ายอดผนัง


def _floor_z(m, cts, look):
    """ระดับพื้นฝั่งที่ผู้มองยืน (หน้าเคาน์เตอร์)"""
    g = CT.shape(cts[0]); c = g.centroid; x0, y0, x1, y1 = g.bounds
    q = (c.x, y0 - 0.05) if look[1] > 0 else (c.x, y1 + 0.05)
    f = CT._floor_at(m, *q)
    return (f or {}).get('z', 0.0)


def draw_elev(doc, m, det, ev, cts, frame_xy):
    from sect.view import clipping
    from sect import struct as s_struct, cut as s_cut, doors as s_doors
    from elev import solids as e_solids, outline as e_outline, patterns as e_patt, openmark as e_open, fixtures as e_fx
    sec = dict(id=ev['id'], axis=ev['axis'], at=ev['at'], look=ev['look'])
    with clipping(sec):
        e_solids.EXTRA[:] = [s_struct.build]; e_solids.POST[:] = [s_struct.post]
        c = Ctx(doc, m, 25, extent=(0, 0, 1, 1))
        try: e_outline.compute(c, sec['look'])
        finally: e_solids.EXTRA[:] = []; e_solids.POST[:] = []
        e_outline.roof_u(c); s_cut.split_ground(c)
        V = c.V
        us = sorted(V.u(x, ev['at']) for x in ev['x'])
        fz = _floor_z(m, cts, ev['look'])
        ob = (min(ev['x']), min(ev['at'], 1.45), max(ev['x']), max(ev['at'], 1.45))
        wt = D._wall_top(m, (ob[0], 1.40, ob[2], 1.50))
        u0, u1 = us; z0, z1 = fz - ELEV_Z[0], wt + ELEV_Z[1]
        c.win = (u0, z0, u1, z1)
        h0 = {e.dxf.handle for e in c.msp}
        e_outline.draw(c); e_patt.draw(c); e_open.draw(c); e_fx.draw(c)
        c.info['doors'] = s_doors.draw(c)
        s_cut.draw(c)
        for e in [e for e in c.msp if e.dxf.handle not in h0 and e.dxf.layer == 'A-SECT-BGND']: c.msp.delete_entity(e)
        new = {e.dxf.handle for e in c.msp} - h0
        c.info['clip'] = clipwin.clip(c.msp, new, sbox(u0, z0, u1, z1 + 1e-4))
        c.msp.add_lwpolyline([(u0, z0), (u1, z0), (u1, z1), (u0, z1)], close=True,
                             dxfattribs={'layer': 'A-ANNO-DIMS', 'linetype': 'HIDDEN2', 'ltscale': c.scale / 100})
        c.info['pens'] = D.sect_pens(c, h0)
        new = {e.dxf.handle for e in c.msp} - h0
    ax, ay = ELEV_AT_MM[ev['id']]
    dx = frame_xy[0] + ax * c.k - u0; dy = frame_xy[1] + ay * c.k - fz
    bad = 0
    for e in c.msp:
        if e.dxf.handle in new:
            try: e.translate(dx, dy, 0)
            except Exception: bad += 1
    c.info.update(translate_fail=bad, win=[round(v, 3) for v in c.win], floor=fz, wall_top=wt)
    return c


def draw(doc, m, scale=25, sheet_no='A.6.05'):
    from common import frame
    sym_lib(doc)
    det = D.detail_of(m, sheet_no)
    if det is None: raise SystemExit(f'ไม่มี drawing.details แผ่น {sheet_no}')
    c = Ctx(doc, m, scale, extent=(0, 0, 1, 1))
    c.lay = dict(s=c.scale / 100, ox=0.0, oy=0.0)
    frame.frame_block(c, sheet_no)
    fxy = (c.lay['ox'], c.lay['oy'])
    out = {}
    for ev in det.get('elevs') or []:
        cts = [f for f in m.get('finishes', []) if f['id'] == ev['counter']]
        if not cts: raise SystemExit(f'{sheet_no} {ev["id"]}: ไม่มีเคาน์เตอร์ {ev["counter"]}')
        ce = draw_elev(doc, m, det, ev, cts, fxy)
        title_elev(c, TITLE_AT_MM[ev['id']], ev['title'], ev['id'], sheet_no)
        out[ev['id']] = {k_: v for k_, v in ce.info.items() if k_ in ('clip', 'translate_fail', 'win', 'pens', 'floor', 'wall_top', 'doors')}
    return dict(scale=c.scale, frame=c.info.pop('frame', None), **out)


def title_elev(c, at_mm, text, num, sheet_no):
    """ชื่อรูปด้าน: เส้นใต้ สี 1 · ชื่อ 3.1 มม. สี 4 · มาตราส่วน · สัญลักษณ์รูปด้านหกเหลี่ยม (ชี้ขึ้น) ต่อท้าย"""
    k = c.k; ux = c.lay['ox'] + at_mm[0] * k; uy = c.lay['oy'] + at_mm[1] * k
    uw = max(36.46 * k, text_w(text, 3.1 * k) + 6.0 * k)
    c.msp.add_line((ux, uy), (ux + uw + 8.23 * k, uy), dxfattribs={'layer': 'A-ANNO-TITL', 'color': 1})
    c.T(text, (ux, uy + 2.5 * k), h=3.1 * k, layer='A-ANNO-TITL', align='LEFT').dxf.color = 4
    c.T('มาตราส่วน', (ux, uy - 4.0 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_LEFT').dxf.color = 2
    c.T(f'1 : {c.scale}', (ux + 24.64 * k, uy - 4.0 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_LEFT').dxf.color = 2
    CT.elev_sym(c, (ux + uw + 8.23 * k, uy), num, sheet_no)

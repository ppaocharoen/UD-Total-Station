"""ก้อน 6d: A.6.05 รูปด้านเคาน์เตอร์ T.1 / T.2 1:25 (ต้นฉบับ ท12 PDF หน้า 21) — สกิล dw-detail

drawing.details[] = {sheet: 'A.6.05', counters: [...], elevs: [{id, axis, at, look, x: [x0, x1], title}]}
- รูปด้านเคาน์เตอร์ = ระนาบตัด sect/ ที่ตำแหน่งสัญลักษณ์ T.n บนแปลน A.6.04 (Earth 17 ธ.ค. 2569) มองไปทางเคาน์เตอร์
  · ของที่ถูกตัดแรเงาหน้าตัด · ของหลังระนาบฉายเป็นรูปด้าน (ลบเส้นบัง · ลายวัสดุ elev/patterns)
  · กรอบ: u ตาม x ของ elev · z = พื้นฝั่งเคาน์เตอร์ − ELEV_Z[0] → ยอดผนัง + ELEV_Z[1] · กรอบเส้นประ HIDDEN2
- คำอธิบาย (6d-2): _items ของจากโมเดล · elev_dims (คอลัมน์ COL_M จากปลายเคาน์เตอร์ · ล่าง BOT_Z) · elev_tags (finish_regions
  + elevs[].tags {add, remove} · add 4 ค่า = ป้ายผนังตัด [เลข, x, z, L|R]) · elev_notes (MIRROR · ท่อ PVC · callout · ป้ายชี้บัว
  notes.moulding {finish, z, row, end} ปลายลูกศร = กลางแถบบัวที่ z — Earth 20 ธ.ค. 2569) · ปากกา ELEV_PENS หลัง sect_pens
"""
import re
from shapely.geometry import box as sbox
from shapely.ops import unary_union
from ezdxf.math import Vec2
from common.core import *
from common import clipwin
from detail import disroom as D
from detail import counter as CT

ELEV_AT_MM = {'T.1': (39.26, 109.24), 'T.2': (230.39, 107.24)}  # (ขอบซ้ายกรอบ, ระดับพื้นฝั่งเคาน์เตอร์) จากจุดตั้งกรอบแผ่น · เทียบจุด DIMENSION ต้นฉบับ (ปลายเคาน์เตอร์/พื้น · shift 1111.5815 1391.2611)
TITLE_AT_MM = {'T.1': (50.55, 63.5), 'T.2': (266.45, 63.5)}
ELEV_Z = (0.05, 0.10)
# ปากการูปด้านเคาน์เตอร์ (pen_compare กับต้นฉบับ ท12 A.6.05 · 17 ธ.ค. 2569) — หลัง sect_pens · ครั้งเดียวต่อเส้น
ELEV_PENS = {('A-ELEV-WALL', 1): 2,       # ขอบผนังที่มองเห็น → Wall-A / WALL สี 2 (0.20)
             ('A-ELEV-WALL', 2): 15,      # ขอบผนังสี 2 เดิม → wall3 สี 15
             ('A-ELEV-WALL', 15): 2,
             ('A-ELEV-WALL', 8): 1,
             ('A-ELEV-PATT', 8): 15}                                           # กรอบ: ต่ำกว่าพื้นฝั่งเคาน์เตอร์ · สูงกว่ายอดผนัง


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
        c.info['pens'] = D.sect_pens(c, h0) + elev_pens(c, h0)
        it = _items(c, m, ev, cts, fz)
        c.info['dims'] = elev_dims(c, ev, it)
        c.info['tags'] = [f'{t[0]}@{t[1]:.2f},{t[2]:.2f}' for t in elev_tags(c, ev, it)]
        c.info['notes'] = elev_notes(c, m, ev, it, cts)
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
        out[ev['id']] = {k_: v for k_, v in ce.info.items() if k_ in ('clip', 'translate_fail', 'win', 'pens', 'floor', 'wall_top', 'doors', 'dims', 'tags', 'notes')}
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


# ---------------- 6d-2 คำอธิบายรูปด้านเคาน์เตอร์ (ต้นฉบับ ท12 A.6.05 · Earth 17 ธ.ค. 2569) ----------------
COL_M = (0.4225, 0.5225, 0.6225)   # คอลัมน์มิติแนวตั้งห่างปลายเคาน์เตอร์ (ใน / กลาง / รวม) — ฝั่งที่ปลายเคาน์เตอร์ใกล้ขอบกรอบกว่า (ต้นฉบับ DIMENSION)
BOT_Z = (-0.312, -0.412)           # แถวมิติล่าง: ระดับเดียวกันทั้งสองรูป (ต้นฉบับ T.1 พื้น +0.25 −0.562 · T.2 พื้น +0.20 −0.512)
TOP_ROW = 0.201                    # แถวมิติบน = ยอดแผงระแนง + 0.201 (ช่วงแผงระแนง + next)
MIR_ROW, FAU_ROW = 0.20, 0.10       # แถวมิติกระจก = บนกระจก + 0.20 · แถวศูนย์ก๊อก = ล่างกระจก + 0.10 (ต้นฉบับ 2.457 / 1.262)
SIGN_ROW, SIGN_COL = 0.159, 0.216    # มิติป้าย: แถวบนป้าย + 0.155 · คอลัมน์ขวาป้าย + 0.22
PVC_ROW, PVC_TXT = 0.22, 0.62       # ป้ายชี้ท่อ: เส้นนอนใต้พื้น 0.22 · ปลายข้อความห่างท่อแรก 0.62
MIRROR_H, MIRROR_C = 2.0, 15         # คำ MIRROR (มม. · สีต้นฉบับ)


def _mm(c, v): return v * c.k


def _items(c, m, ev, cts, fz):
    """ของบนรูปด้าน (พิกัด u, z ท้องถิ่น) จากโมเดล"""
    from elev.solids import panel_rect
    from elev.fixtures import _frac
    V = c.V; u0w, z0w, u1w, z1w = c.win
    vis = lambda f: f.vis is not None and not f.vis.is_empty
    ct = [f for f in c.faces if f.cls == 'counter' and not f.cut and (f.src or '').split(':')[0] == ev['counter'] and vis(f)]
    if not ct: raise SystemExit(f'{ev["id"]}: มองไม่เห็นเคาน์เตอร์ {ev["counter"]}')
    cb = [f.vis.bounds for f in ct]
    it = dict(uL=min(b[0] for b in cb), uR=max(b[2] for b in cb), ct_bot=min(b[1] for b in cb), ct_top=max(b[3] for b in cb), fz=fz)
    kw = [f.vis.bounds for f in c.faces if f.cls == 'wall' and (f.src or '').startswith('KW') and vis(f) and f.vis.bounds[2] > it['uL'] + 1e-3 and f.vis.bounds[0] < it['uR'] - 1e-3]
    it['kw_top'] = max((b[3] for b in kw), default=None)
    it['kw_u'] = sorted({round(x, 4) for b in kw for x in (b[0], b[2]) if it['uL'] - 1e-3 <= x <= it['uR'] + 1e-3})
    sc = [f.poly.bounds for f in c.faces if f.cls == 'screen' and f.poly.bounds[2] > it['uL'] and f.poly.bounds[0] < it['uR'] and f.d < 1e9]
    sc = [b for b in sc if b[1] > it['ct_top']]
    it['scr'] = (min(b[0] for b in sc), min(b[1] for b in sc), max(b[2] for b in sc), max(b[3] for b in sc)) if sc else None
    def panels(word):
        out = []
        for f in m.get('finishes', []):
            if word not in (f.get('spec') or ''): continue
            for pc in f.get('place') or []:
                if pc.get('shape') != 'panel': continue
                r = panel_rect(V, pc)
                if r is None or r[2] <= u0w or r[0] >= u1w or _frac(c, r[4], r[:4]) < 0.6: continue
                out.append(r[:4])
        return out
    mir = [r for r in panels('กระจกเงา') if r[0] < it['uR'] and r[2] > it['uL']]
    it['mir'] = mir[0] if mir else None
    sg = panels('ป้ายสัญลักษณ์')
    it['sign'] = sg[0] if sg else None
    it['fau'] = sorted(d['u'] for d in getattr(c, 'fx_drawn', []) if (d.get('id') or '').startswith('K1') and it['uL'] < d['u'] < it['uR'])
    # ท่อน้ำทิ้งใต้อ่างของเคาน์เตอร์นี้ (mep)
    pl = (m.get('mep') or {}).get('plumbing') or {}
    from shapely.geometry import Point
    import math
    sh = CT.shape(cts[0])
    lavs = {f['id'] for f in pl.get('fixtures', []) if f.get('type', '').startswith('LAV') and 'rot' in f      # อ่างของเคาน์เตอร์นี้: จุดอ่าง + 0.30 ตามทิศอ่าง อยู่ในเคาน์เตอร์
            and sh.contains(Point(f['xyz'][0] + 0.3 * math.cos(math.radians(f['rot'])), f['xyz'][1] + 0.3 * math.sin(math.radians(f['rot']))))}
    def _rise(p):                                   # ท่อดิ่งใต้อ่าง: ท่อนแรกแนวดิ่ง ปลายบนถึงท้องเคาน์เตอร์
        a, b = p['pts'][0], p['pts'][1]
        return abs(a[0] - b[0]) < 1e-3 and abs(a[1] - b[1]) < 1e-3 and max(a[2], b[2]) >= it['ct_bot'] - 0.05
    it['pipes'] = sorted(V.u(*p['pts'][0][:2]) for p in pl.get('pipes', []) if p.get('system') == 'waste' and set(p.get('serves') or []) & lavs
                         and _rise(p) and it['uL'] < V.u(*p['pts'][0][:2]) < it['uR'])
    # ผนังส่วนที่ติดกระจก: ขอบผืนผนังที่เห็นที่กลางกระจก ตัดด้วยช่วงเคาน์เตอร์
    if it['mir']:
        zc = (it['mir'][1] + it['mir'][3]) / 2
        from shapely.geometry import LineString
        g = unary_union([f.vis for f in c.faces if f.cls == 'wall' and vis(f)]).intersection(LineString([(it['uL'] - 1, zc), (it['uR'] + 1, zc)]))
        seg = next((s for s in getattr(g, 'geoms', [g]) if not s.is_empty and s.bounds[0] <= (it['mir'][0] + it['mir'][2]) / 2 <= s.bounds[2]), None)
        it['mir_ends'] = (max(it['uL'], seg.bounds[0]), min(it['uR'], seg.bounds[2])) if seg is not None else (it['uL'], it['uR'])
    return it


def elev_dims(c, ev, it):
    from elev.grid import dim
    k = c.k; u0w, z0w, u1w, z1w = c.win; n = 0
    cfg = ev.get('dims') or {}
    nxt = [c.V.u(x, ev['at']) for x in cfg.get('next') or []]
    def v(u, zs, base):
        nonlocal n
        zs = sorted({round(z, 4) for z in zs if z is not None})
        for a, b in zip(zs, zs[1:]):
            if b - a > 1e-3: dim(c, (u, a), (u, b), base, vert=True); n += 1
    def h(us, z, base, dots=()):
        nonlocal n
        us = sorted({round(x, 4) for x in us if x is not None})
        for a, b in zip(us, us[1:]):
            if b - a > 1e-3: dim(c, (a, z), (b, z), base, dot1=a in dots, dot2=b in dots); n += 1
    left = (it['uL'] - u0w) <= (u1w - it['uR'])
    ue = it['uL'] if left else it['uR']
    sg = -1 if left else 1; ef = u0w if left else u1w
    cols = [ue + sg * d for d in COL_M]
    fz, scr, mir = it['fz'], it['scr'], it['mir']
    v(ue, [fz, it['kw_top'], it['ct_bot'], it['ct_top']], cols[0])
    v(ue, [fz, it['ct_top']] + ([mir[1], mir[3]] if mir else []) + ([scr[1], scr[3]] if scr else []), cols[1])
    v(ue, [fz, scr[3] if scr else z1w], cols[2])
    if cfg.get('top') and scr:
        h([scr[0], scr[2]] + nxt, scr[3], scr[3] + TOP_ROW)
    if mir:
        a, b = it['mir_ends']
        h([a, b, mir[0], mir[2]], mir[3], mir[3] + MIR_ROW)
        if it['fau']:
            fr = [round(x, 4) for x in it['fau']]
            h([a, b] + it['fau'], mir[1], mir[1] + FAU_ROW, dots=fr)
    sgn = it.get('sign')
    if sgn:
        near = min((it['uR'], it['uL']), key=lambda x: min(abs(x - sgn[0]), abs(x - sgn[2])))
        h([near, sgn[0], sgn[2]], sgn[3], sgn[3] + SIGN_ROW)
        v(sgn[2], [fz, sgn[1], sgn[3]], sgn[2] + SIGN_COL)
    # ล่าง: ปลายเคาน์เตอร์ + ผนังเตี้ย + next + ผนังบางระหว่าง next กับปลายเคาน์เตอร์
    thin = []
    for x in nxt:
        lo, hi = sorted((x, it['uL'] if abs(x - it['uL']) < abs(x - it['uR']) else it['uR']))
        thin += [b for f in c.faces if f.cls == 'wall' and f.vis is not None and not f.vis.is_empty
                 for b in [f.vis.bounds] if b[2] - b[0] < 0.2 and lo - 1e-3 <= b[0] and b[2] <= hi + 1e-3 and b[3] > it['ct_top']]
    r1 = [it['uL'], it['uR']] + it['kw_u'] + nxt + [x for b in thin for x in (b[0], b[2])]
    h(r1, fz, BOT_Z[0])
    if len({round(x, 3) for x in r1 if it['uL'] - 1e-3 <= x <= it['uR'] + 1e-3}) > 2:
        h([it['uL'], it['uR']], fz, BOT_Z[1])
    return n


def elev_tags(c, ev, it):
    """ป้ายผิว △: ผิวที่เห็น (elev/patterns.finish_regions) หักของบัง (กระจก ป้าย เคาน์เตอร์ แผง สุขภัณฑ์) → ชิ้นละ 1 ป้าย
    ที่แถวกลางแถบที่ใกล้กลางชิ้นสุด (แถบ: แผงระแนง · เหนือกระจก · ระหว่างเคาน์เตอร์–กระจก · ใต้เคาน์เตอร์ · ผนังเตี้ย) + แก้ต่อแผ่น ev.tags {add, remove}"""
    from elev.patterns import finish_regions
    from plan.tags import wall_tag_block
    from shapely.geometry import LineString
    k = c.k; S = 0.398 * 10 * k; H = S * 0.866
    W = sbox(*c.win)
    mir, sgn, scr = it['mir'], it.get('sign'), it['scr']
    obst = [sbox(*b) for b in (mir, sgn) if b] + [f.vis for f in c.faces if f.cls in ('counter', 'screen') and f.vis is not None and not f.vis.is_empty]
    obst += [h for _, h in getattr(c, 'fx_all', []) if h is not None]
    OB = unary_union(obst).buffer(0.02) if obst else None
    bands = []
    if scr: bands.append((scr[1], scr[3]))
    if mir and scr: bands.append((mir[3], scr[1]))
    if mir: bands.append((it['ct_top'], mir[1]))
    if it['kw_top']: bands += [(it['kw_top'], it['ct_bot']), (it['fz'], it['kw_top'])]
    rows = [(a + b) / 2 - H / 2 for a, b in bands]
    todo = []
    for fin, reg, *_ in finish_regions(c):
        g = reg.intersection(W)
        if OB is not None: g = g.difference(OB)
        for pg in getattr(g, 'geoms', [g]):
            if pg.is_empty or pg.area < 0.02: continue
            cz = pg.centroid.y
            for zb in sorted(rows, key=lambda z: abs(z + H / 2 - cz)):
                ln = pg.intersection(LineString([(pg.bounds[0] - 1, zb + H / 2), (pg.bounds[2] + 1, zb + H / 2)]))
                seg = max((s for s in getattr(ln, 'geoms', [ln]) if not s.is_empty), key=lambda s: s.length, default=None)
                if seg is None or seg.length < S * 1.4: continue
                cx = (seg.bounds[0] + seg.bounds[2]) / 2
                if not pg.buffer(1e-6).contains(sbox(cx - S / 2, zb, cx + S / 2, zb + H)): continue
                todo.append([str(fin.get('tag')), cx, zb]); break
    # แผงระแนง (7) ฯลฯ: ผิว other ที่มี (เลข) ในสเปก
    if scr:
        code = next((re.search(r'\((\d{1,2})\)', f.get('spec') or '').group(1) for f in c.m.get('finishes', [])
                     if f.get('kind') == 'other' and re.search(r'ระแนง.*\((\d{1,2})\)', f.get('spec') or '')), None) or '7'
        cx = (max(scr[0], it['uL']) + min(scr[2], it['uR'])) / 2
        todo.append([code, cx, rows[0]])
    cfg = ev.get('tags') or {}
    for code, u, z in cfg.get('remove') or []:
        hit = [t for t in todo if t[0] == str(code) and abs(t[1] - c.V.u(u, ev['at'])) <= 0.3 and abs(t[2] - z) <= 0.3]
        if hit: todo.remove(min(hit, key=lambda t: abs(t[1] - c.V.u(u, ev['at'])) + abs(t[2] - z)))
    side = []
    for a in cfg.get('add') or []:
        if len(a) > 3: side.append([str(a[0]), c.V.u(a[1], ev['at']), a[2], a[3]])     # ป้ายผนังตัด: [เลข, x ผิวผนัง, z กลางป้าย, 'L'|'R' = ป้ายอยู่ซ้าย/ขวาผิว (u)]
        else: todo.append([str(a[0]), c.V.u(a[1], ev['at']), a[2]])
    for code, cx, zb in todo: wall_tag_block(c.msp, (cx, zb + H), (0, -1), code, k)
    for code, uf, zc, sd in side:
        wall_tag_block(c.msp, (uf, zc), (-1, 0) if sd == 'L' else (1, 0), code, k); todo.append([code, uf, zc])
    return todo


def elev_notes(c, m, ev, it, cts):
    """MIRROR · ป้ายชี้ท่อ PVC (ข้อความซ้าย เส้นนอนใต้พื้น เส้นเฉียงขึ้นท่อแต่ละเส้น) · callout ป้ายสัญลักษณ์ · ป้ายชี้บัว"""
    from elev import notes as EN
    k = c.k; out = []
    mir = it['mir']
    if mir:
        e = c.T('MIRROR', ((mir[0] + mir[2]) / 2, (mir[1] + mir[3]) / 2), h=_mm(c, MIRROR_H), layer='A-ANNO-TEXT', align='MIDDLE_CENTER'); e.dxf.color = MIRROR_C
        out.append('MIRROR')
    nt = CT.counter_notes(m, cts)
    if nt.get('waste') and it['pipes']:
        A = {'layer': 'A-ANNO-SPEC', 'color': CT.LEAD_C}
        zl = it['fz'] - PVC_ROW; zt = ((it['kw_top'] or it['fz']) + it['ct_bot']) / 2
        els = [p - 0.16 for p in it['pipes']]
        tx = min(it['pipes']) - PVC_TXT
        c.msp.add_line((tx, zl), (max(els), zl), dxfattribs=A)
        for p, el in zip(it['pipes'], els):
            c.msp.add_line((el, zl), (p, zt), dxfattribs=A)
            d = Vec2(p - el, zt - zl).normalize(); nrm = d.orthogonal(); tip = Vec2(p, zt); b = tip - d * 2.5 * k
            hh = c.msp.add_hatch(color=CT.LEAD_C, dxfattribs={'layer': 'A-ANNO-SPEC'})
            hh.paths.add_polyline_path([tuple(tip), tuple(b + nrm * 0.45 * k), tuple(b - nrm * 0.45 * k)], is_closed=True)
        e = c.T(nt['waste'], (tx - 0.8 * k, zl + 0.6 * k), h=2.0 * k, layer='A-ANNO-SPEC', align='BOTTOM_RIGHT'); e.dxf.color = CT.NOTE_C
        try: e.dxf.width = 0.9
        except Exception: pass
        out.append(f'PVC×{len(it["pipes"])}')
    cfg = ev.get('notes') or {}
    sgn = it.get('sign')
    if sgn:
        co = next((x for x in ((m.get('drawing') or {}).get('callouts') or []) if (x.get('target') or {}).get('finish') == 'AC-S12'
                   and _sign_idx(m, c, x) ), None)
        if co:
            n = dict(key=co['id'], lines=co.get('text', '').split('\n'), kind='callout', co=(co['id'], co.get('sheet', '')))
            o = cfg.get(co['id']) or {}
            tip = (sgn[0] + (sgn[2] - sgn[0]) * 0.87, (sgn[1] + sgn[3]) / 2 + 0.05)
            row = o.get('row', sgn[3] + 0.067)
            end = c.V.u(o['end'], ev['at']) if o.get('end') is not None else c.win[2] + 0.215
            EN.render(c, EN.geom(c, n, [tip], row, 1, end), n); out.append(co['id'])
    o = cfg.get('moulding')
    if o:
        fin = next((f for f in m.get('finishes', []) if f.get('id') == o['finish']), None)
        reg = EN._vis_of(c, o['finish'])
        if fin and reg is not None:
            reg = reg.intersection(sbox(*c.win))
            if not reg.is_empty:
                z = o['z']; from shapely.geometry import LineString
                ln = reg.intersection(LineString([(c.win[0], z), (c.win[2], z)]))
                if not ln.is_empty:
                    sg = min((g for g in getattr(ln, 'geoms', [ln]) if not g.is_empty), key=lambda g: g.bounds[0])
                    tip = ((sg.bounds[0] + sg.bounds[2]) / 2, z)          # กลางแถบบัว (ต้นฉบับ x 9.54 · ไม่ชี้ที่ขอบอิฐ — Earth 20 ธ.ค. 2569 "เส้นลูกศรเกิน")
                    lines = _note_lines(fin['spec'])
                    n = dict(key=o['finish'], lines=lines, kind='leader')
                    EN.render(c, EN.geom(c, n, [tip], o['row'], 1, c.win[2] + o.get('end', 0.40)), n); out.append(o['finish'])
    return out


def _sign_idx(m, c, co):
    from elev.notes import _panel_vis
    r = _panel_vis(c, 'AC-S12', (co.get('target') or {}).get('place'))
    return r is not None and not r.intersection(sbox(*c.win)).is_empty


def _note_lines(spec):
    """บัวปูนปั้น 5x10 ซม. โค้งเหนือประตู ขาลงถึงพื้น → 2 บรรทัดตามต้นฉบับ (ตัดคำ 'ขาลงถึงพื้น' ตาม drawing.note_replace)"""
    t = spec.replace('ขาลงถึงพื้น', '').strip()
    i = t.find(' ซม.')
    return [t[:i + 4].strip(), t[i + 4:].strip()] if i > 0 else [t]


def elev_pens(c, h0):
    lay = {l.dxf.name: l.color for l in c.doc.layers}; n = 0
    for e in c.msp:
        if e.dxf.handle in h0: continue
        L = e.dxf.layer; col = e.dxf.color if e.dxf.color not in (0, 256) else abs(lay.get(L, 7))
        to = ELEV_PENS.get((L, col))
        if to is not None: e.dxf.color = to; n += 1
    return n

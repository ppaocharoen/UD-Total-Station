"""ป้ายชี้ + ป้ายอ้างแบบขยาย + ป้ายเลขประตู บนรูปด้าน (role leader / callout · ก้อน 4c-2/4c-3 · ต้นฉบับ ท12 A.3.01–04 · Earth 10 ธ.ค. 2569)

รูปแบบ (ต้นฉบับ · มม. บนกระดาษ)
- เส้นชี้: หัวลูกศรทึบที่เป้า → เส้นเฉียงชัน dx = 0.268·dy (15°) ไปทางด้านข้อความ → เส้นนอนที่แถว · สี 11 A-ANNO-TEXT
- แถว: เหนือหลังคา +14.7 / +25.5 มม. จากยอดรูป · ใต้พื้นดิน −9.9 / −26.8 มม. (ข้อความไม่ทับรูปอาคาร)
- ป้ายชี้ธรรมดา: เส้นนอนจบก่อนข้อความ 1.4 มม. · ข้อความ Cordia สูง 2 มม. สี 2 กว้าง 0.9 วางบนแถว บรรทัดถัดไปลงทีละ 4.2 มม. (ต้นฉบับ 3.33 แต่ฟอนต์ที่พิมพ์สระบนชนเส้นขีดเส้นใต้)
  เป้าหลายจุด (ข้อความเดียว) เส้นนอนทุกเส้นจบที่จุดเดียวกัน
- ป้ายอ้างแบบขยาย (drawing.callouts): บล็อก UD-CALLOUT (วงกลม + เส้นนอนผ่านกลาง · รหัสบน แผ่นล่าง) ที่ปลายเส้นเฉียง
  ข้อความชิดซ้ายถัดวงกลม 1.1 มม. · เส้นนอนขีดใต้บรรทัดแรกเลยข้อความ 1.1 มม. · อยู่แผ่นแรกที่มองเห็นเป้า (หรือ elev ที่ระบุ)
- ป้ายเลขประตู: วงกลม r 1.83 มม. สี 9 + เลขแบบประตู สูง 1.8 มม. (เหมือนแปลน) กลางบานประตูที่เห็นจากภายนอก (≥ 60%)
ของที่ชี้ (อัตโนมัติ)
- ครอบ/เชิงชาย (finishes kind other ที่มี place strip บนหลังคา) ทุกด้านที่เห็น — แถวบน (เชิงชายแถวล่าง ครอบแถวบน ปลายเส้นนอนตรงกัน)
- สเปกแผ่นหลังคา (roof.marks.spec_text) เมื่อเห็นผิวบนหลังคา (ด้านชายคาต่ำ) — ข้อความ 2 บรรทัด
- แผงมองทะลุที่มีป้ายชี้ในแปลน (plan.leaders.leader_notes ที่ผูกผนังชนิด other) เมื่อเห็นแผง ≥ 0.5 ตร.ม. — แถวล่าง
ตำแหน่งอัตโนมัติ: ลองเป้าจากกลางเขตออกไป · แถวใกล้เป้าก่อน · ข้อความไปทางขวาก่อน · ต้องอยู่ในกรอบ ไม่ทับข้อความ/ป้ายอื่น ไม่เข้าคอลัมน์ระดับ
แก้ต่อโครงการ: drawing.elev_notes = {แผ่น: {คีย์: {to: [[u, z], …], row: z, side: ±1, end: u ปลายเส้นนอน (ป้ายชี้ธรรมดา)}}} (ท12 ตรงต้นฉบับ)
  คีย์ = id ของ finishes (ครอบ RF-CAP …) · "roof:<id หลังคา>" · รหัส callout (D.1) · "door:<id ช่องเปิด>" ({at: [u, z]}) · ค่า null = ไม่เขียน
"""
import math, re
import ezdxf
from shapely.geometry import box as sbox, LineString, Point
from shapely.ops import unary_union

ROLES = ('leader', 'callout', 'door_tag')
SLOPE = 0.268
TOP_MM = (14.72, 25.48)
BOT_MM = (-9.94, -26.76)
H_MM, WF, TXT_DY_MM = 2.0, 0.9, 1.75
from common.core import LINE_PITCH
LEAD_MM = H_MM * LINE_PITCH        # 5.2 (เดิม 4.2 = 2.1h ตามต้นฉบับ ท12 · Earth 21 ธ.ค. 2569 ให้ห่างขึ้น)
GAP_LEAD_MM, GAP_CO_MM, HLEN_MM = 1.4, 1.12, 7.8
CO_W, CO_R = 1.286, 0.543            # บล็อก UD-CALLOUT (หน่วยบล็อก · สเกล 10k)


def _polys(g):
    if g is None or g.is_empty: return []
    return [g] if g.geom_type == 'Polygon' else [p for p in getattr(g, 'geoms', []) if p.geom_type == 'Polygon']


def _vis_of(c, fid):
    gs = [f.vis for f in c.faces if f.vis is not None and not f.vis.is_empty and (f.src == fid or f.src.startswith(fid + '#'))]
    return unary_union(gs) if gs else None


def _panel_vis(c, fid, idx):
    """แผ่นป้ายบนผนัง (place panel) — กรอบที่มองเห็น ≥ 60% (เหมือน elev/fixtures)"""
    from .solids import panel_rect
    from .fixtures import _frac
    fin = next((f for f in c.m.get('finishes', []) if f.get('id') == fid), None)
    if not fin: return None
    pcs = [p for p in fin.get('place') or [] if p.get('shape') == 'panel']
    out = []
    for i, pc in enumerate(pcs):
        if idx is not None and i != idx: continue
        r = panel_rect(c.V, pc)
        if r is None or r[2] - r[0] < 1e-6 or _frac(c, r[4], r[:4]) < 0.6: continue
        out.append(sbox(*r[:4]))
    return unary_union(out) if out else None


def _mid_z(reg, u):
    col = reg.intersection(LineString([(u, -1e3), (u, 1e3)]))
    if col.is_empty: return None
    zs = [z for g in ([col] if col.geom_type == 'LineString' else list(getattr(col, 'geoms', []))) for z in (g.coords[0][1], g.coords[-1][1])]
    return (min(zs) + max(zs)) / 2


def _cands(reg, n=9):
    """จุดเป้าบนเขต: กลางก่อน แล้วออกไปสองข้าง"""
    u0, _, u1, _ = reg.bounds; out = []
    for j in sorted(range(-n, n + 1), key=abs):
        u = (u0 + u1) / 2 + j * (u1 - u0) / (2 * n + 2)
        z = _mid_z(reg, u)
        if z is not None: out.append((u, z))
    return out


def collect(c, sheet_no):
    """→ [dict(key, lines, kind, co, reg, band)] ของที่ต้องชี้บนรูปด้านนี้ (ยังไม่วาง)"""
    from roof.marks import spec_text
    m = c.m; out = []
    # 1) ครอบ / เชิงชาย
    for f in m.get('finishes', []):
        if f.get('kind') != 'other' or not any(p.get('shape') == 'strip' for p in f.get('place') or []): continue
        if not re.search(r'ครอบ|เชิงชาย', f.get('spec') or ''): continue
        reg = _vis_of(c, f['id'])
        if reg is not None and reg.area > 1e-4: out.append(dict(key=f['id'], lines=[f['spec']], kind='leader', reg=reg, band='top',
                                                                 order=0 if 'ครอบ' in f['spec'] else 1))
    # 2) สเปกแผ่นหลังคา (เห็นผิวบน)
    for r in m.get('roofs', []):
        reg = unary_union([f.vis for f in c.faces if f.cls == 'roof' and f.src == r['id'] and f.part == 'top' and f.vis is not None and not f.vis.is_empty] or [Point(0, 0).buffer(0)])
        if reg.area > 0.5:
            t = spec_text(m, r); i = t.find('(')
            lines = [t[:i].strip(), t[i:].strip()] if i > 0 else [t]
            out.append(dict(key='roof:' + r['id'], lines=lines, kind='leader', reg=reg, band='top', order=2))
    # 3) แผงมองทะลุ (ป้ายชี้ในแปลน)
    W = {w['id']: w for w in m.get('walls', [])}
    for f in m.get('finishes', []):
        w = W.get(f.get('wall'))
        if f.get('kind') != 'other' or not w or w.get('kind') != 'other' or re.search(r'\(\d{1,2}\)', f.get('spec') or ''): continue
        reg = unary_union([g.vis for g in c.faces if g.cls == 'screen' and g.src == w['id'] and g.vis is not None and not g.vis.is_empty] or [Point(0, 0).buffer(0)])
        if reg.area < 0.5: continue
        from plan.leaders import leader_notes
        txt = next((t for t, _ in leader_notes(m) if t.startswith(f['spec'])), f['spec'])
        out.append(dict(key=f['id'], lines=_wrap2(txt), kind='leader', reg=reg.envelope, band='bot', order=3))
    # 4) ป้ายอ้างแบบขยาย
    for co in ((m.get('drawing') or {}).get('callouts') or []):
        reg = _target(c, co.get('target') or {})
        if reg is None or reg.area < 1e-4: continue
        if co.get('elev') and sheet_no not in co['elev']: continue
        if not co.get('elev') and not _first_sheet(c, co, sheet_no): continue
        out.append(dict(key=co['id'], lines=co.get('text', '').split('\n'), kind='callout', co=(co['id'], co.get('sheet', '')), reg=reg, band='bot', order=4))
    return sorted(out, key=lambda n: n['order'])


def _wrap2(t):
    """ข้อความยาว → 2 บรรทัด ตัดที่ช่องว่างใกล้กลางที่สุด (ต้นฉบับแผงเหล็กกล่อง)"""
    if len(t) < 34 or ' ' not in t: return [t]
    sp = [i for i, ch in enumerate(t) if ch == ' ']
    i = min(sp, key=lambda i: abs(i - len(t) / 2))
    return [t[:i].strip(), t[i + 1:].strip()]


def _target(c, tg):
    if tg.get('finish'):
        fin = next((f for f in c.m.get('finishes', []) if f.get('id') == tg['finish']), None)
        if fin and any(p.get('shape') == 'panel' for p in fin.get('place') or []):
            return _panel_vis(c, tg['finish'], tg.get('place'))
        return _vis_of(c, tg['finish'])
    return None


def _first_sheet(c, co, sheet_no):
    """callout ไม่ระบุ elev → เขียนแผ่นแรก (เลขน้อยสุด) ที่เห็นเป้า — คิดจากแผ่นก่อนหน้าแบบเบา ๆ"""
    from common.sections import default_elevations
    from .view import View
    from . import solids, hidden
    elevs = (c.m.get('drawing') or {}).get('elevations') or default_elevations()
    for e in sorted(elevs, key=lambda e: e['sheet']):
        if e['sheet'] >= sheet_no: return e['sheet'] == sheet_no
        V0, F0 = c.V, c.faces
        try:
            c.V = View(e['look']); c.faces = solids.build(c.V, c.m); hidden.visible(c.faces)
            reg = _target(c, co.get('target') or {})
        finally: c.V, c.faces = V0, F0
        if reg is not None and reg.area >= 1e-4: return False
    return True


# ---------- เรขาคณิต ----------
def pair_key(n):
    return n['key'] if n.get('order') == 1 else None


def geom(c, n, to, row, side, end=None):
    """→ dict(lines เส้นชี้ [[p…]], arrows, text [(ข้อความ, x, y, align)], block (x, y) | None, box shapely)"""
    from common.core import text_w
    k = c.k; h = H_MM * k
    diag = [(u + side * SLOPE * abs(row - z), row) for u, z in to]
    tw = max(text_w(l, h * WF) for l in n['lines']) if n['lines'] else 0
    nl = len(n['lines']); ty = [row + TXT_DY_MM * k - i * LEAD_MM * k for i in range(nl)]
    out = dict(polys=[], block=None, text=[], side=side, row=row, end=None)
    if n['kind'] == 'callout':
        xe = diag[0][0] if end is None else end; bw = CO_W * 10 * k        # end = ขอบบล็อกด้านเส้นชี้ (รูปตัด A.4.02: เส้นนอนยาวออกนอกอาคารก่อนถึงวงกลม)
        bx = xe if side > 0 else xe - bw
        x_t0 = xe + side * (bw + GAP_CO_MM * k)
        x_far = x_t0 + side * (tw + GAP_CO_MM * k)
        out['polys'] = [[to[0], diag[0], (x_far, row)]]
        out['block'] = (bx, row)
        tx = x_t0 if side > 0 else x_t0 - tw
        out['text'] = [(l, tx, y) for l, y in zip(n['lines'], ty)]
        lo, hi = sorted((xe, x_far))
    else:
        ends = [d[0] for d in diag]
        xh = end if end is not None else ((max(ends) if side > 0 else min(ends)) + side * HLEN_MM * k)
        out['polys'] = [[t, d, (xh, row)] for t, d in zip(to, diag)]; out['end'] = xh
        x_t = xh + side * GAP_LEAD_MM * k
        tx = x_t if side > 0 else x_t - tw
        out['text'] = [(l, tx, y) for l, y in zip(n['lines'], ty)]
        lo, hi = min(ends + [xh, tx]), max(ends + [xh, tx + tw])
    out['box'] = sbox(lo - 0.5 * k, min(ty) - h, hi + 0.5 * k, row + TXT_DY_MM * k + h)
    out['lead'] = unary_union([LineString(p) for p in out['polys']])
    return out


def render(c, g, n):
    from common.core import add_attr
    k, msp = c.k, c.msp; A = {'layer': 'A-ANNO-TEXT', 'color': 11}
    for p in g['polys']:
        msp.add_lwpolyline(p, dxfattribs=A)
        t, e = p[0], p[1]; dx, dy = t[0] - e[0], t[1] - e[1]; L = math.hypot(dx, dy) or 1; dx, dy = dx / L, dy / L; ox, oy = -dy, dx
        msp.add_solid([t, (t[0] - dx * 2 * k + ox * 0.5 * k, t[1] - dy * 2 * k + oy * 0.5 * k), (t[0] - dx * 2 * k - ox * 0.5 * k, t[1] - dy * 2 * k - oy * 0.5 * k)], dxfattribs=A)
    if g['block']:
        sb = 10 * k; bx, by = g['block']
        ins = msp.add_blockref('UD-CALLOUT', (bx, by), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': sb, 'yscale': sb})
        add_attr(msp, ins, 'NO', n['co'][0], (bx + 0.651 * sb, by + 0.232 * sb), 0.23 * sb, color=4)
        add_attr(msp, ins, 'SH', n['co'][1], (bx + 0.656 * sb, by - 0.240 * sb), 0.19 * sb, color=2)
    if g['text']:                                  # บังเส้นบางที่พาดใต้ตัวหนังสือ (กติกา: ตัวหนังสือห้ามทับเส้น) — 4d 10 ธ.ค. 2569
        from common.core import text_w, wipeout
        h = H_MM * k; p = 0.4 * h; xs = [x for _, x, _ in g['text']]; ys = [y for _, _, y in g['text']]
        x1 = max(x + text_w(l, h * WF) for l, x, _ in g['text'])
        wipeout(msp, [(min(xs) - p, min(ys) - 0.95 * h), (x1 + p, min(ys) - 0.95 * h), (x1 + p, max(ys) + 0.95 * h), (min(xs) - p, max(ys) + 0.95 * h)], 'A-ANNO-TEXT')
    for l, x, y in g['text']:
        msp.add_text(l, height=H_MM * k, dxfattribs={'layer': 'A-ANNO-TEXT', 'style': 'Cordia', 'color': 2, 'width': WF}).set_placement(
            (x, y), align=ezdxf.enums.TextEntityAlignment.MIDDLE_LEFT)


def _obstacles(c):
    """ข้อความ/บล็อกที่วางแล้ว (ป้าย ระดับ กริด มิติ) — ป้ายชี้ห้ามทับ"""
    from ezdxf import bbox as zbb
    gs = []; skip = getattr(c, 'h0', None) or ()               # h0 = ของเดิมใน msp ก่อนวาดรูปนี้ (แบบขยายวาดหลายรูปทับพิกัดกัน → ไม่นับ)
    for e in c.msp:
        if e.dxf.handle in skip: continue
        t = e.dxftype()
        ents = [v for v in e.virtual_entities() if v.dxftype() in ('TEXT', 'MTEXT')] if t == 'DIMENSION' else [e] if t in ('TEXT', 'MTEXT', 'INSERT') else []
        for v in ents:
            if t == 'INSERT' and v.dxf.name.startswith('UD-A3'): continue
            try:
                b = zbb.extents([v], fast=True)
                if b.has_data: gs.append(sbox(b.extmin.x, b.extmin.y, b.extmax.x, b.extmax.y))
            except Exception: pass
    return unary_union(gs) if gs else Point(0, 0).buffer(0)


def draw(c, sheet_no):
    k = c.k; vtop = c.bbox[3]
    rows = dict(top=[vtop + r * k for r in TOP_MM], bot=[r * k for r in BOT_MM])
    cfg = (((c.m.get('drawing') or {}).get('elev_notes') or {}).get(sheet_no)) or {}
    frame = sbox(c.lay['xl'] + 3 * k, -40 * k, c.level_x - 4 * k, c.lay['ft'] - 3 * k)     # ใต้ = เหนือแถวมิติกริด (−46 มม.)
    obst = _obstacles(c); placed = []; leads = []; info = []; pair = None
    for n in collect(c, sheet_no):
        ov = cfg.get(n['key'], 0)
        if ov is None: continue
        g = None
        if ov:
            g = geom(c, n, [tuple(p) for p in ov['to']], ov['row'], ov.get('side', 1), ov.get('end'))
        else:
            other = 'top' if n['band'] == 'bot' else 'bot'
            rws = rows[n['band']] + rows[other]                  # แถวของตัวเองก่อน แล้วอีกฝั่ง (ต้นฉบับ D.3 ขึ้นแถวบน)
            if n['order'] == 0: rws = rows['top'][::-1]           # ครอบ = แถวบนสุด เชิงชายแถวล่าง (ต้นฉบับ)
            if n['key'] != pair_key(n) or pair is None: sides = (1, -1)
            else: sides = (pair[0],)
            for (u, z) in _cands(n['reg']):
                for row in rws:
                    if pair is not None and pair_key(n) == n['key'] and row == pair[2]: continue
                    for side in sides:
                        end = pair[1] if (pair is not None and pair_key(n) == n['key']) else None
                        if end is not None and (end - u) * side < SLOPE * abs(row - z) + 2 * k: continue
                        gg = geom(c, n, [(u, z)], row, side, end)
                        if gg['box'].within(frame) and not gg['box'].intersects(obst) and not any(gg['box'].intersects(p) for p in placed) \
                                and not any(gg['lead'].intersects(l) for l in leads) and not any(gg['box'].intersects(l) for l in leads):
                            g = gg; break
                    if g: break
                if g: break
        if g is None: info.append(f"{n['key']}:ไม่มีที่"); continue
        render(c, g, n); placed.append(g['box']); leads.append(g['lead']); info.append(n['key'])
        if n['order'] == 0 and not ov: pair = (g['side'], g['end'], g['row'])    # ครอบวางแล้ว → เชิงชายข้างเดียวกัน ปลายเส้นนอนตรงกัน แถวอื่น
    c.info['elev_notes'] = info
    c.info['door_tags'] = door_tags(c, cfg)
    return info


def door_tags(c, cfg):
    """ป้ายเลขแบบประตูที่เห็นจากภายนอก (กลางบาน)"""
    from plan.doors import door_no
    k, msp = c.k, c.msp; r = 1.83 * k; n = 0
    O = {o['id']: o for o in c.m.get('openings', []) if o.get('id')}
    OT = c.m.get('opening_types') or {}
    for f in c.faces:
        if f.cls != 'infill_door' or f.vis is None or f.vis.is_empty or f.vis.area < 0.6 * f.poly.area: continue
        o = O.get(f.src); ty = OT.get(o['type']) if o else None
        if not ty or ty.get('kind') != 'door': continue
        ov = cfg.get('door:' + f.src, 0)
        if ov is None: continue
        if ov: at = tuple(ov['at'])
        else:
            u0, v0, u1, v1 = f.vis.bounds; at = ((u0 + u1) / 2, (v0 + v1) / 2)
        msp.add_circle(at, r, dxfattribs={'layer': 'A-ANNO-DOOR', 'color': 9})
        c.T(door_no(o['type']), at, h=1.8 * k, layer='A-ANNO-DOOR')
        n += 1
    return n

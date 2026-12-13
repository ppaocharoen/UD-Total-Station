"""ก้อน 4: ประตู/หน้าต่าง/บานเลื่อน + ป้ายประตู (role door_window / door_tag)

ลอกวิธีเขียนจากต้นฉบับ ท12 (A.2.01 · ตรวจเทียบ 6 ธ.ค. 2569)
- บานเปิด: วงกบ 2 ข้าง = สี่เหลี่ยม (กว้างวงกบ × ลึก ≥ 0.10) สี 4 (0.45) · บาน = สี่เหลี่ยมหนา 0.04 ยาวเท่าบาน สี 15 (0.18 เทา)
  ชิดวงกบฝั่งบานพับ · วงเปิด = โค้งเส้นประบาง HIDDEN3 สี 8 จากแนวผนังถึงปลายบาน (ข้อ 9)
- บานเลื่อน: วงกบ สี 4 (วงกบไกลยื่นถึงผิวนอกบาน) · บานปิด = สี่เหลี่ยมหนา 0.05 จากเลยวงกบฝั่งเก็บ 0.05 ถึงผิวในวงกบไกล วางนอกแนวผนัง ด้านนอกห้อง สี 15
  · ตำแหน่งเก็บบาน = สี่เหลี่ยมเส้นประ สี 8 ทางด้านที่มีผนังทึบยาวกว่า · ลูกศรทิศเลื่อน สี 1 (ข้อ 10)
  · ลูกศร: กลางบาน ห่างผิวบาน 0.075 ก้าน 0.372 หัวครึ่งเดียว (ขีด 0.038 @45° ฝั่งห่างผนัง) ตามต้นฉบับ (Earth 9 ธ.ค. 2569)
  · ด้านบาน: drawing.openings[id].side (1 = ซ้ายของทิศ path ผนัง · −1 = ขวา) ไม่มี = ฝั่งที่ไม่ใช่ห้องในอาคาร (ฝ้าที่ไม่ใช่ชายคา)
- ป้ายประตู: วงกลม r 1.83 มม. สี 9 + เลขแบบประตู (เลขใน id แบบ เช่น DR1 → 1) สูง 1.8 มม. A-ANNO-DOOR (ข้อ 11)
  ที่กลางช่อง ด้านวงเปิด (บานเปิด) / ด้านห้อง (บานเลื่อน)
- หน้าต่าง/ช่องอื่น: เส้นคู่ + ปลายช่อง (เดิม) · บล็อกช่องลม/บล็อกแก้ว → โมดูลผนัง
"""
from common.core import *

ROLES = ('door_window', 'door_tag')
C_FRAME, C_LEAF, C_SWING, C_ARROW = 4, 15, 8, 1


def _rect(c, p, u, n, a0, a1, b0, b1, layer='A-DOOR', **at):
    """สี่เหลี่ยมในพิกัด (u ตามผนัง, n ตั้งฉาก) จากจุด p"""
    return c.L([p + u * a0 + n * b0, p + u * a1 + n * b0, p + u * a1 + n * b1, p + u * a0 + n * b1], layer, close=True, **at)


def _interior(m):
    return unary_union([sbox(*r_) for f in m.get('finishes', []) if f.get('kind') == 'ceiling' and (f.get('room') or '') != 'ชายคา' for r_ in f.get('rects', [])])


def door_no(type_id):
    r = re.search(r'(\d+)', type_id or '')
    return r.group(1) if r else type_id


def draw(c):
    msp, k, m = c.msp, c.k, c.m
    c.tags = {}; c.swings = []; c.door_tags = []
    plan = (m.get('drawing') or {}).get('openings') or {}
    inside = _interior(m)
    lts = 12 * k                                         # HIDDEN3 ltscale 0.6 ที่ 1:50 (ต้นฉบับ)
    for d in c.ops:
        o, t, w, u, n, c0, c1 = d['o'], d['t'], d['w'], d['u'], d['n'], d['c0'], d['c1']
        look = t.get('look') or {}; st = look.get('style', ''); kind = t.get('kind')
        if not d['cutting']: continue
        if st in ('vent_block', 'glass_block'): c.tags.setdefault(o['type'], []).append(d); continue   # ผนังมีลายก้อน → โมดูลผนัง (ข้อ 4)
        hw = w['t'] / 2; pl = plan.get(o.get('id')) or o.get('plan') or {}
        mid = (c0 + c1) / 2; Wd = (c1 - c0).magnitude
        if kind == 'door' and st == 'swing':
            fr = look.get('frame', 0.05); dep = max(w['t'], 0.10) / 2
            for e0, sg in ((c0, 1), (c1, -1)):           # วงกบ
                _rect(c, e0, u * sg, n, 0, fr, -dep, dep, color=C_FRAME)
            hinge_end = pl.get('hinge', 'end' if look.get('handle_at') == 'start' else 'start'); side = pl.get('side', 1)
            uh = -u if hinge_end == 'end' else u          # จากบานพับเข้าหาช่อง
            hp = (c1 if hinge_end == 'end' else c0) + uh * fr   # ผิวในวงกบฝั่งบานพับ
            nn = n * side; leaf = (look.get('leaf') or [Wd - 2 * fr])[0]
            piv = hp + nn * 0.04                          # ต้นฉบับ: บานเริ่มเลยแนวกลางผนัง 0.04
            _rect(c, piv, uh, nn, 0, 0.04, 0, leaf, color=C_LEAF)   # บาน (หนา 0.04 ชิดวงกบ)
            tip = piv + nn * leaf
            a_w = math.degrees(math.atan2(uh.y, uh.x)); a_l = math.degrees(math.atan2(nn.y, nn.x))
            a0, a1 = (a_w, a_l) if (a_l - a_w) % 360 < 180 else (a_l, a_w)
            msp.add_arc(piv, leaf, a0, a1, dxfattribs={'layer': 'A-DOOR', 'color': C_SWING, 'linetype': 'HIDDEN3', 'ltscale': lts})
            c.swings.append(Polygon([tuple(piv)] + [tuple(piv + Vec2.from_deg_angle(a0 + (a1 - a0) * i / 8) * leaf) for i in range(9)]))
            tag_at = mid + nn * (hw + 0.105)
        elif kind == 'door':                              # บานเลื่อน
            side = pl.get('side')
            if side is None:
                p_l = mid + n * 0.4; side = -1 if (not inside.is_empty and inside.contains(Point(p_l.x, p_l.y))) else 1
            nn = n * side; th = 0.05
            # ทิศเก็บบาน: ด้านที่ผนังทึบยาวกว่า
            a, b = Vec2(w['path'][0]), Vec2(w['path'][-1]); s0 = (c0 - a).dot(u); s1 = (b - c1).dot(u)
            store_c0 = s0 >= s1; ud = -u if store_c0 else u
            near, far = (c0, c1) if store_c0 else (c1, c0)          # near = วงกบฝั่งเก็บบาน
            pw = (look.get('panel') or [Wd])[0]
            _rect(c, near, -ud, n, 0, 0.05, -hw, hw, color=C_FRAME)
            _rect(c, far, ud, n, 0, 0.05, -hw * side, (hw + th) * side, color=C_FRAME)   # วงกบไกลยื่นถึงผิวนอกบาน (ต้นฉบับ)
            _rect(c, near, -ud, nn, -0.05, Wd - 0.05, hw, hw + th, color=C_LEAF)            # บานปิด: เลยวงกบใกล้ 0.05 ถึงผิวในวงกบไกล
            _rect(c, near, ud, nn, -0.05, pw - 0.05, hw, hw + th, layer='A-FLOR', color=C_SWING, linetype='HIDDEN3', ltscale=lts)   # ตำแหน่งเก็บบาน
            # ลูกศรทิศเลื่อน (ต้นฉบับ ท12 · Earth 9 ธ.ค. 2569): กลางบาน ห่างผิวบาน 0.075 · ก้าน 0.372
            # หัวครึ่งเดียวเส้นคู่ ขีด 0.038 @45° ไปฝั่งห่างผนัง + ขาต่อท้ายถึง 0.110 จากปลาย (เส้นต่อเนื่องเส้นเดียวตามต้นฉบับ)
            ac = near - ud * (Wd / 2 - 0.05) + nn * (hw + th + 0.075)
            tip = ac + ud * 0.186; bk = -ud
            c.L([tip + bk * 0.372, tip, tip + bk * 0.038 + nn * 0.038, tip + bk * 0.110 + nn * 0.038,
                 tip + bk * 0.072 + nn * 0.038, tip + bk * 0.034], 'A-DOOR', color=C_ARROW)
            tag_at = mid - nn * (hw + 0.03)
        elif kind in ('window', 'vent'):
            for f in (-0.33, 0.33):
                msp.add_line(c0 + n * (w['t'] * f), c1 + n * (w['t'] * f), dxfattribs={'layer': 'A-DOOR'})
            for cc in (c0, c1): msp.add_line(cc + n * hw, cc - n * hw, dxfattribs={'layer': 'A-DOOR'})
            tag_at = None
        else: tag_at = None
        if kind == 'door' and tag_at is not None and not getattr(c, 'no_door_tags', False):   # แบบขยาย (A.6.03) ไม่มีเลขประตู
            r = 1.83 * k
            msp.add_circle(tuple(tag_at), r, dxfattribs={'layer': 'A-ANNO-DOOR', 'color': 9})
            c.T(door_no(o['type']), tuple(tag_at), h=1.8 * k, layer='A-ANNO-DOOR')
            c.door_tags.append(Point(tag_at.x, tag_at.y).buffer(r))
        c.tags.setdefault(o['type'], []).append(d)
    c.info['door_tags'] = len(c.door_tags)

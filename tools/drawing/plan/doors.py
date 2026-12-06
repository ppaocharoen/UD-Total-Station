"""ก้อน 4: ประตู/หน้าต่าง/บล็อก/บานเลื่อน + ป้ายประตู (role door_window / door_tag)"""
from .core import *

ROLES = ('door_window', 'door_tag')


def draw(c):
    msp, k, m = c.msp, c.k, c.m
    c.tags = {}; c.swings = []
    for d in c.ops:
        o, t, w, u, n, c0, c1 = d['o'], d['t'], d['w'], d['u'], d['n'], d['c0'], d['c1']
        st = (t.get('look') or {}).get('style', ''); kind = t.get('kind')
        if not d['cutting']: continue
        if st in ('vent_block', 'glass_block'): c.tags.setdefault(o['type'], []).append(d); continue   # ผนังมีลายก้อน → โมดูลผนัง (ข้อ 4)
        hw = w['t'] / 2
        if kind == 'door' and st == 'swing':
            pl = (m.get('drawing', {}).get('openings', {}) or {}).get(o['id']) or o.get('plan') or {}; hinge_end = pl.get('hinge', 'end' if (t.get('look') or {}).get('handle_at') == 'start' else 'start'); side = pl.get('side', 1)
            hp, fp = (c1, c0) if hinge_end == 'end' else (c0, c1)
            leaf = (fp - hp).magnitude; nn = n * side
            tip = hp + nn * leaf
            msp.add_line(hp + nn * hw, tip + nn * hw, dxfattribs={'layer': 'A-DOOR'})
            ang0 = math.degrees(math.atan2((fp - hp).y, (fp - hp).x)); ang1 = math.degrees(math.atan2(nn.y, nn.x))
            a0, a1 = (ang0, ang1) if (ang1 - ang0) % 360 < 180 else (ang1, ang0)
            msp.add_arc(hp + nn * hw, leaf, a0, a1, dxfattribs={'layer': 'A-DOOR', 'linetype': 'HIDDEN', 'ltscale': k * 8})
            c_ = hp + nn * hw; c.swings.append(Polygon([c_] + [c_ + Vec2.from_deg_angle(a0 + (a1 - a0) * i / 8) * leaf for i in range(9)]))
        elif kind == 'door':   # บานเลื่อน
            off = n * (hw + 0.03)
            msp.add_line(c0 + off, c1 + off, dxfattribs={'layer': 'A-DOOR'}); msp.add_line(c0 + off * 1.6, c1 + off * 1.6, dxfattribs={'layer': 'A-DOOR'})
        elif kind in ('window', 'vent'):
            for f in (-0.33, 0.33):
                msp.add_line(c0 + n * (w['t'] * f), c1 + n * (w['t'] * f), dxfattribs={'layer': 'A-DOOR'})
            for cc in (c0, c1): msp.add_line(cc + n * hw, cc - n * hw, dxfattribs={'layer': 'A-DOOR'})
        c.tags.setdefault(o['type'], []).append(d)

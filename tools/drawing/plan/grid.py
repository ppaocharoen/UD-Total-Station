"""ก้อน 2: กริด + หัวกริด + เส้นฉาย (role grid / grid_tag)"""
from .core import *

ROLES = ('grid', 'grid_tag')


def draw(c):
    msp, k, P, T = c.msp, c.k, c.P, c.T
    for g in P.gx:
        x = g['coord']; msp.add_line((x, c.y0 - 12 * k), (x, c.y1 + c.ext), dxfattribs={'layer': 'A-GRID'})
        msp.add_circle((x, c.y1 + c.ext + c.r), c.r, dxfattribs={'layer': 'A-GRID-IDEN'}); T(g['name'], (x, c.y1 + c.ext + c.r), h=3 * k, layer='A-GRID-IDEN')
    for g in P.gy:
        y = g['coord']; msp.add_line((c.x0 - c.ext, y), (c.x1 + 6 * k, y), dxfattribs={'layer': 'A-GRID'})
        msp.add_circle((c.x0 - c.ext - c.r, y), c.r, dxfattribs={'layer': 'A-GRID-IDEN'}); T(g['name'], (c.x0 - c.ext - c.r, y), h=3 * k, layer='A-GRID-IDEN')

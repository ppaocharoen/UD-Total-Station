"""รูปตัด = รูปด้านที่ตัดทิ้งทุกอย่างหน้าระนาบตัด (ก้อน 5a)
drawing.sections[]: axis 'x' → ระนาบ x = at · axis 'y' → ระนาบ y = at · look = ทิศมอง (ผู้มองยืนบนแนวตัด หันไปทาง look)
ระนาบตัดในพิกัดความลึก: d0 = at·lx (axis x) / at·ly (axis y) — เก็บส่วนที่ d ≥ d0"""
from contextlib import contextmanager
from elev import solids


def clip_of(sec):
    lx, ly = sec.get('look', [0, 1])
    n = (lx * lx + ly * ly) ** 0.5; lx, ly = lx / n, ly / n
    d0 = sec['at'] * (lx if sec['axis'] == 'x' else ly)
    return (lx, ly, d0)


@contextmanager
def clipping(sec):
    old = solids.CLIP; solids.CLIP = clip_of(sec)
    try: yield solids.CLIP
    finally: solids.CLIP = old

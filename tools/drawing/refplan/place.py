"""วางป้ายรหัสชิ้นไม่ให้ทับกัน (ผังอ้างอิง ก้อน 3)

ป้าย = ข้อความ 1 บรรทัดขึ้นไป · กรอบ = สี่เหลี่ยมรอบข้อความ (+ ขอบ PAD) · มี WIPEOUT ใต้ข้อความ (บังเส้นกริด/เส้นประ)
ลำดับหาที่: ตำแหน่งที่ผู้เรียกเสนอ (ชิดชิ้น ไม่มีเส้นชี้) → วงรอบชิ้นห่างขึ้นทีละขั้น + เส้นชี้จากชิ้นถึงขอบป้าย
ห้ามทับ: ป้ายที่วางแล้ว · สิ่งกีดขวางที่ผู้เรียกให้ (ผนัง เสา) · เส้นชี้ห้ามผ่านป้ายอื่น · ต้องอยู่ในขอบรูป"""
import math
from shapely.geometry import LineString, Point, box as sbox
from common.core import text_w, wipeout

TXT_MM = 1.8          # ตัวอักษรรหัส 1.8 มม. (ตัวเลขแบบทั่วไป 2.0 — ผังนี้แน่นกว่า)
PITCH = 1.6           # บรรทัดซ้อน × h
PAD_MM = 0.5


class Placer:
    def __init__(self, c, bounds, layer='S-ANNO-TEXT', color=3):
        self.c, self.k = c, c.k
        self.h = TXT_MM * c.k
        self.bounds = sbox(*bounds)
        self.layer, self.color = layer, color
        self.boxes = []        # กรอบป้ายที่วางแล้ว
        self.hard = []         # สิ่งกีดขวางห้ามทับ (ผนัง เสา)
        self.lines = []        # เส้นชี้ที่วางแล้ว
        self.stat = dict(direct=0, leader=0, forced=0)

    def size(self, lines, rot=0):
        w = max(text_w(t, self.h) for t in lines); hh = self.h * (1 + PITCH * (len(lines) - 1))
        return (hh, w) if rot else (w, hh)

    def rect(self, cx, cy, w, hh):
        p = PAD_MM * self.k
        return sbox(cx - w / 2 - p, cy - hh / 2 - p, cx + w / 2 + p, cy + hh / 2 + p)

    def bad(self, r, soft=()):
        if not self.bounds.contains(r): return 1e9
        s = sum(r.intersection(b).area for b in self.boxes) * 100 + sum(r.intersection(b).area for b in self.hard) * 10
        s += sum(r.intersection(b).area for b in soft)
        s += sum(1 for ln in self.lines if ln.intersects(r)) * 1e-3
        return s

    def put(self, lines, cands, target=None, rot=0, soft=(), ring=True, color=None):
        """cands = [(cx, cy)] ที่เสนอ (ชิดชิ้น) · target = จุด/รูปทรงชิ้นสำหรับเส้นชี้ · คืน (cx, cy, leader?)"""
        w, hh = self.size(lines, rot)
        best = (float('inf'), None, None, None, False, rot)
        for cx, cy in cands:
            r = self.rect(cx, cy, w, hh); b = self.bad(r, soft)
            if best is None or b < best[0]: best = (b, cx, cy, r, False, rot)
            if b == 0: break
        if best[0] > 0 and ring and target is not None:
            # เส้นชี้: ข้อความนอนเสมอ วงรอบจากชิ้น 4–30 มม.
            w0, h0 = self.size(lines, 0)
            tp = target.centroid if not isinstance(target, Point) else target
            for rmm in (4, 6, 8, 10, 13, 16, 20, 25, 30):
                rr = rmm * self.k
                for i in range(24):
                    a = math.pi * 2 * i / 24
                    cx, cy = tp.x + rr * math.cos(a), tp.y + rr * math.sin(a)
                    r = self.rect(cx, cy, w0, h0)
                    ln = LineString([target.interpolate(target.project(Point(cx, cy))) if target.geom_type == 'LineString' else tp, self._edge(r, tp)])
                    b = self.bad(r, soft) + sum(1 for bx in self.boxes if ln.crosses(bx) or ln.within(bx)) * 1.0
                    if b < best[0] - 1e-12: best = (b, cx, cy, r, ln, 0)
                    if b == 0: break
                if best[0] == 0: break
        if best[1] is None:   # ไม่มีที่เสนอและไม่มีเส้นชี้: วางที่ชิ้น
            tp = target.centroid; best = (1e9, tp.x, tp.y, self.rect(tp.x, tp.y, w, hh), False, rot)
        b, cx, cy, r, ln, rt = best
        self.draw(lines, cx, cy, rt, color)
        self.boxes.append(r)
        if ln:
            self.c.L(list(ln.coords), self.layer, color=8)
            self.c.msp.add_circle(ln.coords[0], 0.35 * self.k, dxfattribs={'layer': self.layer, 'color': 8})
            self.lines.append(ln); self.stat['leader'] += 1
        else: self.stat['direct'] += 1
        if b > 1e-9: self.stat['forced'] += 1
        return cx, cy, bool(ln)

    @staticmethod
    def _edge(r, p):
        """จุดบนขอบป้ายที่ใกล้ชิ้น"""
        b = r.exterior
        return b.interpolate(b.project(p))

    def draw(self, lines, cx, cy, rot=0, color=None):
        c, h = self.c, self.h
        w, hh = self.size(lines, rot); p = PAD_MM * self.k * 0.6
        wipeout(c.msp, [(cx - w / 2 - p, cy - hh / 2 - p), (cx + w / 2 + p, cy - hh / 2 - p), (cx + w / 2 + p, cy + hh / 2 + p), (cx - w / 2 - p, cy + hh / 2 + p)], self.layer)
        n = len(lines)
        for i, t in enumerate(lines):
            off = (i - (n - 1) / 2) * h * PITCH
            at = (cx + off, cy) if rot else (cx, cy - off)
            e = c.T(t, at, h=h, layer=self.layer, style=f'1-{c.scale}', rot=90 if rot else 0)
            e.dxf.color = color or self.color

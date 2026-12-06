"""เขียนแบบ DXF จากโมเดล .bm.json ตามมาตรฐานเขียนแบบ M6 (เอกสาร "มาตรฐานเขียนแบบ M6" ในโปรเจกต์ · Earth 4 ธ.ค. 2569)
แผ่นแรก: A.2.01 แปลนพื้น (ก้อน 1: กริด มิติ ผนังตัด เสา ช่องเปิด ป้ายห้อง ชื่อรูป กรอบ A3
  · ก้อน 2a: สุขภัณฑ์/เคาน์เตอร์/ราวจับ/วงหมุนรถเข็น Ø1.50 · ป้ายวัสดุผนังสามเหลี่ยม · ตารางรายการวัสดุ พื้น/ผนัง/ฝ้า คอลัมน์ขวา + ชื่อรูปใต้ตาราง)

กติกา
- Model space หน่วยเมตร · กรอบ A3 (UD-A3-FRAME) ย่อขยายตามมาตราส่วน: สเกลบล็อก = มาตราส่วน/100
- มาตราส่วน: ไม่เล็กกว่า 1:100 เลือกใหญ่สุดที่พอใน A3 (1:50 → 1:75 → 1:100) — Earth 4 ธ.ค. 2569
- ชื่อโครงการ/ผู้ลงนาม: drawing.sheet ในโมเดล (หรือ --sheet <ไฟล์>) — ถาม Earth ทุกโครงการ · ไม่มี = ช่องว่าง
- ทิศเปิดประตู: drawing.openings[id] = {hinge, side} (ไม่อยู่ในแฮชโมเดล)
- ข้อความตารางวัสดุ: drawing.legend {floor|wall|ceiling: {รหัส: ข้อความ}} แก้ทับ · ไม่มี = spec ในโมเดล (Earth 5 ธ.ค. 2569)
- เลเยอร์/สี ตามตาราง LAYERS (พิมพ์ด้วย UDM A2R.ctb: น้ำหนักเส้นตามสี)

ใช้: python3 drawdxf.py <model.bm.json> <out.dxf> [--sheet <โครงการ.sheet.json>] [--scale 50|75|100]
"""
import sys, os, re, json, math, argparse
import ezdxf
from ezdxf.math import Vec2
from shapely.geometry import LineString, Polygon, box as sbox
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
TEMPLATE = os.path.join(HERE, 'ud_a3_template.dxf')

# ---------- มาตรฐาน ----------
LAYERS = {   # ชื่อ: (สี, ชนิดเส้น) — สีเลือกให้พิมพ์ด้วย UDM A2R.ctb (A3 · Earth 4 ธ.ค. 2569) ได้น้ำหนักเส้นตามแบบ ท12 ฉบับจริง
    # A2R: 1 = 0.13 · 2 = 0.20 · 3 = 0.35 · 4 = 0.45 · 5 = 0.50 · 6 = 0.65 · 7 = 0.25 · 8 = 0.15 เทา · 9 = 0.13 เทา
    'A-GRID': (8, 'CENTER2'), 'A-GRID-IDEN': (7, 'Continuous'), 'A-WALL': (2, 'Continuous'), 'A-WALL-HATC': (8, 'Continuous'),
    'A-COLS': (5, 'Continuous'), 'A-COLS-TIE': (7, 'Continuous'), 'A-DOOR': (2, 'Continuous'), 'A-FLOR': (3, 'Continuous'), 'A-ELEV': (8, 'Continuous'),
    'A-STRS': (3, 'Continuous'), 'A-ROOF': (1, 'Continuous'), 'A-CLNG': (8, 'Continuous'), 'A-FIXT': (1, 'Continuous'),
    'A-HIDN': (8, 'HIDDEN'), 'A-PATT': (8, 'Continuous'),
    'A-ANNO-TEXT': (7, 'Continuous'), 'A-ANNO-SPEC': (1, 'Continuous'), 'A-ANNO-DIMS': (1, 'Continuous'), 'A-ANNO-LEVL': (2, 'Continuous'),
    'A-ANNO-SYMB': (1, 'Continuous'), 'A-ANNO-SECT': (3, 'PHANTOM'), 'A-ANNO-TITL': (3, 'Continuous'), 'A-ANNO-TABL': (1, 'Continuous'),
    'FLAME3': (7, 'Continuous'), 'DEFPOINTS': (7, 'Continuous'),
}
SCALES = (50, 75, 100)            # ไม่เล็กกว่า 1:100 · เลือกใหญ่สุดที่พอ
FRAME_W, FRAME_H = 40.305, 27.578  # UD-A3-FRAME ที่สเกล 1 (= 1:100)
STRIP_H = 2.21                     # แถบรายละเอียดล่าง (ที่ 1:100)
TXT_MM = 2.0                       # ตัวอักษรทั่วไป 2 มม. บนกระดาษ
# ช่องชื่อในกรอบ (พิกัดในบล็อกที่ 1:100 · จากกรอบ ท12) — meta.sheet.signers[role] = [ชื่อ, ...]
SLOTS = {
    'architect': [(12.76, 1.928), (12.76, 1.52)], 'surveyor': [(12.76, 1.116), (12.76, 0.71)], 'drafter': [(12.751, 0.223)],
    'engineer': [(18.252, 1.918), (18.252, 1.494), (18.252, 1.07)], 'elec_engineer': [(18.26, 0.676)],
    'head_civil': [(22.41, 1.40)], 'head_arch': [(22.41, 0.35)], 'dir_control': [(26.97, 1.40)], 'dir_tech': [(26.953, 0.35)],
    'clerk': [(31.0, 1.40)], 'mayor': [(34.824, 0.624)],
}
PROJECT_CENTER = (8.205, [1.143, 0.597])   # ชื่อโครงการ 2 บรรทัด จัดกลาง
SHEETNO_AT = (39.45, 1.55)                 # ช่องแผ่นที่ (มุมขวาล่าง)


def setup(doc, scale):
    if 'PHANTOM' in doc.linetypes and next((t.value for t in doc.linetypes.get('PHANTOM').pattern_tags.tags if t.code == 40), 0) != 2.5:
        try: doc.linetypes.remove('PHANTOM')
        except Exception: pass
    if 'PHANTOM' not in doc.linetypes:   # ตามต้นฉบับ ท12 (ยาว 2.5 · ใช้ ltscale = มาตราส่วน/100 บนเส้น) — ก้อน 2c
        doc.linetypes.add('PHANTOM', pattern=[2.5, 1.25, -0.25, 0.25, -0.25, 0.25, -0.25], description='Phantom ______  __  __  ______')
    for n, (c, lt) in LAYERS.items():
        if lt not in doc.linetypes:
            try: doc.linetypes.add(lt, pattern={'CENTER2': [0.75, 0.5, -0.125, 0.0625, -0.125], 'HIDDEN': [0.375, 0.25, -0.125], 'PHANTOM': [1.25, 0.625, -0.125, 0.125, -0.125, 0.125, -0.125]}.get(lt, [0.0]))
            except Exception: lt = 'Continuous'
        if n in doc.layers: doc.layers.get(n).dxf.color = c
        else: doc.layers.add(n, color=c, linetype=lt)
    for s, h in ((50, 0.10), (75, 0.15), (100, 0.20)):   # สไตล์ตัวอักษรตามมาตราส่วน (cordia.shx · 2 มม.)
        if f'1-{s}' not in doc.styles: doc.styles.add(f'1-{s}', font='cordia.shx')
    if 'HEAD' not in doc.styles: doc.styles.add('HEAD', font='upcdl.ttf')
    if 'TITLE' not in doc.styles: doc.styles.add('TITLE', font='upcfb.ttf')   # ตัวหนา: ชื่อโครงการ/ชื่อรูป (ตามต้นฉบับ ท12)
    name = f'1-{scale}AA'
    if name not in doc.dimstyles:
        ds = doc.dimstyles.new(name)
        ds.dxf.dimscale = scale / 100; ds.dxf.dimtxt = 0.20; ds.dxf.dimasz = 0.15; ds.dxf.dimexe = 0.10; ds.dxf.dimexo = 0.10
        ds.dxf.dimgap = 0.05; ds.dxf.dimdec = 2; ds.dxf.dimdsep = 46; ds.dxf.dimtad = 1; ds.dxf.dimtih = 0; ds.dxf.dimtoh = 0; ds.dxf.dimtxsty = f'1-{scale}'
        ds.dxf.dimclrd = 1; ds.dxf.dimclre = 9; ds.dxf.dimclrt = 3; ds.dxf.dimzin = 0; ds.dxf.dimtix = 0   # สีตามต้นฉบับ ท12 (1-50AA) — ก้อน 2c
        ds.dxf.dimexo = 0.15; ds.dxf.dimgap = 0.10; ds.dxf.dimtofl = 1
        tick = 'UD-DIM-TICK' if 'UD-DIM-TICK' in doc.blocks else 'ARCHTICK'
        ds.dxf.dimblk = tick; ds.dxf.dimblk1 = tick; ds.dxf.dimblk2 = tick
    return name


class Plan:
    """แปลนพื้น: ตัดที่พื้นสำเร็จหลัก + 1.00 ม."""
    def __init__(self, m):
        self.m = m
        self.nodes = {n['id']: n for n in m.get('nodes', [])}
        self.secs = {s['id']: s for s in m.get('sections', [])}
        fl = sorted(f.get('z', 0) for f in m.get('finishes', []) if f.get('kind') == 'floor')
        self.floor = fl[len(fl) // 2] if fl else 0.2
        self.cut = self.floor + 1.0
        self.gx = sorted((g for g in m.get('grids', []) if g['axis'] == 'X'), key=lambda g: g['coord'])
        self.gy = sorted((g for g in m.get('grids', []) if g['axis'] == 'Y'), key=lambda g: g['coord'])

    def floor_z(self, x, y):
        """ระดับผิวพื้นสูงสุดที่จุด (x, y) จาก finishes พื้น (ทางลาดเอียงตาม ramp low→high) · ไม่มี → −inf"""
        best = float('-inf')
        for f in self.m.get('finishes', []):
            if f.get('kind') != 'floor' or not f.get('polygon'): continue
            pg = Polygon(f['polygon'])
            if not pg.buffer(0.06).contains(Point_(x, y)): continue
            z = f.get('z', 0); rp = f.get('ramp')
            if rp:
                x0_, y0_, x1_, y1_ = pg.bounds; d = rp.get('dir', '+X')
                t = {'+X': (x - x0_) / (x1_ - x0_), '-X': (x1_ - x) / (x1_ - x0_), '+Y': (y - y0_) / (y1_ - y0_), '-Y': (y1_ - y) / (y1_ - y0_)}.get(d, 1)
                z = rp['low'] + (rp['high'] - rp['low']) * max(0, min(1, t))
            best = max(best, z)
        return best

    def walls(self):
        """ผนังถูกตัด (โพลิกอนหลังหักช่องเปิด) · ผนังต่ำกว่าระนาบตัด (เส้นเห็น)"""
        ot = self.m.get('opening_types', {}); byw = {}
        for o in self.m.get('openings', []): byw.setdefault(o['wall'], []).append(o)
        cut, low, holes, ops = [], [], [], []
        for w in self.m.get('walls', []):
            p = w.get('path') or []
            if len(p) < 2 or not w.get('t'): continue
            ls = LineString(p); poly = ls.buffer(w['t'] / 2, cap_style=2, join_style=2)
            if w['bottom'] < self.cut < w['top']:
                cut.append((w, poly))
                for o in byw.get(w['id'], []):
                    t = ot.get(o['type']); a, b = Vec2(p[0]), Vec2(p[1]); L = (b - a).magnitude
                    if not t or L <= 0: continue
                    z0 = w['bottom'] + (t.get('sill') or 0); z1 = z0 + t['h']
                    u = (b - a) / L; n = u.orthogonal()
                    c0, c1 = a + u * (o['at'] - t['w'] / 2), a + u * (o['at'] + t['w'] / 2)
                    hole = Polygon([c0 + n * (w['t'] / 2 + 0.01), c1 + n * (w['t'] / 2 + 0.01), c1 - n * (w['t'] / 2 + 0.01), c0 - n * (w['t'] / 2 + 0.01)])
                    if z0 < self.cut < z1: holes.append(hole)
                    ops.append(dict(o=o, t=t, w=w, a=a, u=u, n=n, c0=c0, c1=c1, cutting=z0 < self.cut < z1))
            elif w['top'] <= self.cut and w['top'] - w['bottom'] > 0.02 and w['top'] > 0.01:
                mid = ls.interpolate(0.5, normalized=True)
                if self.floor_z(mid.x, mid.y) >= w['top'] + (w.get('rise') or 0) / 2 - 1e-3: continue   # อยู่ใต้พื้น (เช่น ผนังกันดิน RW ใต้ทางลาด) — มองไม่เห็นในแปลน (Earth 6 ธ.ค. 2569)
                low.append((w, poly))
        return cut, low, unary_union(holes) if holes else None, ops

    def columns(self):
        out = []
        for x in self.m.get('members', []):
            if x['type'] not in ('column', 'stiffener', 'steel_column'): continue
            i, j = self.nodes.get(x['i']), self.nodes.get(x['j'])
            if not i or not j or abs(i['x'] - j['x']) > 1e-6 or abs(i['y'] - j['y']) > 1e-6: continue   # เฉพาะตั้งตรง
            if not (min(i['z'], j['z']) < self.cut < max(i['z'], j['z'])): continue
            s = self.secs.get(x['section'], {}); b, h = s.get('b', 0.2), s.get('h', 0.2)
            out.append((x, sbox(i['x'] - b / 2, i['y'] - h / 2, i['x'] + b / 2, i['y'] + h / 2)))
        return out

    def floors(self):
        return [f for f in self.m.get('finishes', []) if f.get('kind') == 'floor' and f.get('polygon')]

    def extent(self):
        geo = [Polygon(f['polygon']) for f in self.floors()] + [LineString(w['path']).buffer(w['t'] / 2) for w in self.m.get('walls', []) if len(w.get('path') or []) > 1 and w.get('top', 1) > 0.01]   # ใต้ดิน (ปากถังบำบัด) ไม่อยู่ในแปลนพื้น
        return unary_union(geo).bounds


RM_W, RM_WS, RM_H, RM_NAME = 2.277, 1.521, 0.428, 0.641   # ป้ายย่อ (F|ระดับ) กว้าง 1.521 · บล็อกป้ายห้อง UD-RM-TAG (ต้นฉบับ ท12 ที่ 1:100) — ก้อน 2c


def tag_box(room, k, compact=False):
    """กรอบป้ายห้องเทียบจุดวาง (= กลางกรอบ F|ระดับ|C) (x0, x1, y0, y1): เต็ม = ชื่อ + กรอบ · ย่อ = กรอบอย่างเดียว"""
    s = 10 * k; hw = RM_W * s / 2; hh = RM_H * s / 2
    if compact: return -RM_WS * s / 2 - 0.3 * k, RM_WS * s / 2 + 0.3 * k, -hh - 0.3 * k, hh + 0.3 * k   # ป้ายย่อ UD-RM-TAG-S
    tw = text_w(room, 0.2 * s)
    return -max(tw / 2, hw) - 0.3 * k, max(tw / 2, hw) + 0.3 * k, -hh - 0.3 * k, (RM_NAME - RM_H / 2) * s + 2.4 * k


def tag_rect(pt, bb, rot):
    x0, x1, y0, y1 = bb
    return sbox(pt[0] + x0, pt[1] + y0, pt[0] + x1, pt[1] + y1) if not rot else sbox(pt[0] - y1, pt[1] + x0, pt[0] - y0, pt[1] + x1)


def place_tag(pg, obst, room, k, rot, small=False):
    """หาจุดวางป้ายห้องไม่ให้ทับผนัง/เสา/วงเปิดประตู/ป้ายอื่น (Earth 4 ธ.ค. 2569: ตัวหนังสือห้ามซ้อน)
    ลำดับ: ป้ายเต็มในห้อง → ป้ายย่อ (ไม่มีชื่อ/ฝ้า) ในห้อง → ป้ายเต็มรอบห้อง 1 ม. · คืน (จุด, ย่อ?) หรือ (None, False)"""
    from shapely.geometry import Point
    inner = pg.buffer(-0.03); obs = obst.buffer(1.5 * k)   # เว้นห่างเส้น 1.5 มม.
    c = pg.representative_point() if not rot else Point(pg.centroid.x, pg.centroid.y)
    bx0, by0, bx1, by1 = pg.bounds; st = 0.05
    def grid(m):
        xs = [bx0 - m + i * st for i in range(int((bx1 - bx0 + 2 * m) / st) + 1)]; ys = [by0 - m + j * st for j in range(int((by1 - by0 + 2 * m) / st) + 1)]
        return sorted(((x, y) for x in xs for y in ys), key=lambda q: (q[0] - c.x) ** 2 + (q[1] - c.y) ** 2)
    order = ((True, 0, True), (False, 0, True), (False, 1.0, False)) if small else ((False, 0, True), (True, 0, True), (False, 1.0, False))
    for compact, margin, inside in order:   # ห้องเล็ก (< 1.5 ตร.ม. เช่นชานพักทางลาด): ป้ายย่อก่อน ตามต้นฉบับ ท12 — เหลือที่ให้ป้ายผนัง
        bb = tag_box(room, k, compact)
        for q in grid(margin):
            r = tag_rect(q, bb, rot)
            if (inner.contains(r) if inside else True) and not r.intersects(obs): return Point(*q), compact
    return None, False


def floor_codes(m):
    """รหัสวัสดุพื้น F1.. : ตามที่แบบเขียน (src "รายการวัสดุพื้น F2") ไม่มี = เรียงตามลำดับพบ"""
    import re
    codes, nxt = {}, 1
    for f in m.get('finishes', []):
        if f.get('kind') != 'floor': continue
        r = re.search(r'วัสดุพื้น\s*(F\d+)', f.get('src', ''))
        if r: codes.setdefault(f['spec'], r.group(1))
    used = {int(v[1:]) for v in codes.values()}
    for f in m.get('finishes', []):
        if f.get('kind') == 'floor' and f['spec'] not in codes:
            while nxt in used: nxt += 1
            codes[f['spec']] = f'F{nxt}'; used.add(nxt)
    return codes


# ---------- ก้อน 2a: สุขภัณฑ์ · ป้ายวัสดุผนัง · ตารางรายการวัสดุ (Earth 5 ธ.ค. 2569) ----------
FIXT_SKIP = {'faucet', 'spray'}       # ก๊อก/สายชำระ ไม่เขียนในแปลน 1:50 (ไปอยู่แปลนขยาย A.6)
LEGEND_MM = 78                        # ความกว้างคอลัมน์ตารางรายการวัสดุ ด้านขวาแผ่น (มม. บนกระดาษ)
EXT_MM = 30                           # หัวกริดห่างขอบอาคาร (มิติ 3 แถว: 8 / 15 / 22 มม.)
SEC_MM = 11                           # แถววงกลมแนวตัด นอกหัวกริด
INNER = (0.142, 2.21, 40.218, 27.44)  # พื้นที่เขียนในกรอบ A3 (ซ้าย ล่าง=ขอบบนแถบรายละเอียด ขวา บน) ที่สเกลบล็อก 1


def _ell(c, ax, ay, n=24, a0=0, a1=360):
    return [(c[0] + ax * math.cos(math.radians(a0 + (a1 - a0) * i / n)), c[1] + ay * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def fixture_shapes(kind, mount=None):
    """สัญลักษณ์สุขภัณฑ์ 2D (พิกัดเฉพาะที่ ม.): x = ข้าง · y = ออกจากผนังไปด้านหน้า · (0,0) = กลางหลังชิดผิวผนัง
    คืน [(จุด, ปิด?)] — ขนาดตามสุขภัณฑ์ทั่วไป (วาดเรียบ ๆ เอง · Earth 4 ธ.ค. 2569)"""
    if kind == 'wc':          # หม้อน้ำ + โถรี + ช่องนั่ง
        return [([(-0.22, 0), (0.22, 0), (0.22, 0.18), (-0.22, 0.18)], True),
                (_ell((0, 0.43), 0.18, 0.26, 32, 0, 360), True), (_ell((0, 0.45), 0.11, 0.17, 24), True)]
    if kind == 'urinal':      # โถปัสสาวะแขวนผนัง
        return [([(-0.18, 0), (0.18, 0), (0.18, 0.10)] + _ell((0, 0.10), 0.18, 0.18, 16, 0, 180)[1:] + [(-0.18, 0)], True),
                (_ell((0, 0.11), 0.11, 0.10, 16, 0, 360), True)]
    if kind == 'lavatory' and mount == 'counter':   # อ่างฝังเคาน์เตอร์
        return [([(-0.21, 0.07), (0.21, 0.07), (0.21, 0.45), (-0.21, 0.45)], True), (_ell((0, 0.26), 0.16, 0.12, 24), True)]
    if kind == 'lavatory':    # อ่างแขวนผนัง
        return [([(-0.25, 0), (0.25, 0), (0.25, 0.42), (-0.25, 0.42)], True), (_ell((0, 0.23), 0.18, 0.13, 24), True)]
    if kind == 'floor_drain':
        return [(_ell((0, 0), 0.06, 0.06, 16), True), (_ell((0, 0), 0.035, 0.035, 12), True)]
    return []


FIXT_BLOCK = {('wc', None): 'UD-FX-WC', ('urinal', None): 'UD-FX-UR', ('lavatory', 'counter'): 'UD-FX-LAV-CT', ('lavatory', None): 'UD-FX-LAV-WH'}
FIXT_SETBACK = {}                      # ระยะเว้นจากผนัง ต่อบล็อก (json 'setback' · คลังฟรี wash-7 = 0.05 · ต้นฉบับ ท12 = 0) — ก้อน 2c
FIXT_COLOR = 146                       # สีสุขภัณฑ์ตามต้นฉบับ ท12 (เลเยอร์ WC-OUTL สี 146 = 0.09 เทา ใน A2R) — ก้อน 2c


def load_lib(doc, base, folder=HERE):
    """นำเข้าบล็อกจาก <folder>/<base>.dxf + <base>.json (คลังสไตล์ ท12 · make_t12style.py) · คืน meta หรือ {}"""
    path = os.path.join(folder, base + '.dxf'); meta = os.path.join(folder, base + '.json')
    if not os.path.exists(path): return {}
    info = json.load(open(meta, encoding='utf-8'))
    need = [b for b in info if b not in doc.blocks]
    if need:
        from ezdxf.addons import Importer
        imp = Importer(ezdxf.readfile(path), doc); imp.import_blocks(need); imp.finalize()
    return info


def fixture_blocks(doc):
    """บล็อกสุขภัณฑ์ ud_fixtures.dxf — ก้อน 2c: บล็อกจากต้นฉบับ ท12 (COTTO WC · U2-P · อ่าง) แทนคลังฟรี (Earth 6 ธ.ค. 2569)
    คืน {ชื่อบล็อก: (กว้าง, ลึก)} · ไม่มีไฟล์คลัง → {} (ใช้สัญลักษณ์วาดเอง)"""
    kb = os.environ.get('UD_KB_DRAWING')     # บล็อกสุขภัณฑ์จากแบบหน่วยงาน (มียี่ห้อ) เก็บใน _claude_kb/drawing — Earth 6 ธ.ค. 2569
    info = load_lib(doc, 'ud_fixtures_t12', kb) if kb and os.path.exists(os.path.join(kb, 'ud_fixtures_t12.dxf')) else {}
    if not info: info = load_lib(doc, 'ud_fixtures')   # สำรอง: คลังฟรี BLOCKS.dwg ใน repo
    FIXT_SETBACK.clear()
    FIXT_SETBACK.update({b: v.get('setback', 0.05 if b == 'UD-FX-LAV-CT' and 'BLOCKS' in v.get('src', '') else 0.0) for b, v in info.items()})
    return {b: (v['w'], v['d']) for b, v in info.items()}


def sym_lib(doc):
    """บล็อกสัญลักษณ์ ud_symbols.dxf (แนวตัด ทิศรูปด้าน ป้ายห้อง ป้ายผนัง จากต้นฉบับ ท12) — ก้อน 2c"""
    return load_lib(doc, 'ud_symbols')


def add_attr(msp, ins, tag, text, at, h, color=7, rot=0, align='MIDDLE_CENTER'):
    """ATTRIB ตั้งตรง (หมุน rot) ที่พิกัดโลก — ใช้กับบล็อกที่หมุน แต่ตัวอักษรต้องอ่านตรง (ตามแบบ ท12)"""
    a = ins.add_attrib(tag, text, at, dxfattribs={'height': h, 'style': 'Cordia', 'color': color, 'rotation': rot, 'layer': ins.dxf.layer})
    a.set_placement(at, align=ezdxf.enums.TextEntityAlignment[align])
    return a


def floor_edges(m):
    """เส้นขอบพื้น (ก้อน 2c รอบ 3 · Earth 6 ธ.ค. 2569): ขอบผืนพื้นทุกผืนจาก finishes พื้น ยกเว้นขอบที่ติดผืนอื่นระดับเท่ากัน
    (ขอบนอกทางเดิน · ขอบทางลาด/ชานพัก · ธรณีที่ระดับต่างกัน) — ส่วนที่อยู่ใต้ผนัง/เสา/เคาน์เตอร์ ตัดทีหลัง"""
    fl = [(Polygon(f['polygon']), round(f.get('z', 0), 3), bool(f.get('ramp'))) for f in m.get('finishes', []) if f.get('kind') == 'floor' and f.get('polygon')]
    out = []
    for i, (pg, z, rp) in enumerate(fl):
        same = unary_union([q for j, (q, z2, rp2) in enumerate(fl) if j != i and not rp and not rp2 and abs(z2 - z) < 1e-3])
        b = pg.exterior
        if not same.is_empty: b = b.difference(same.buffer(0.16))   # ผืนระดับเท่ากันที่ห่างกันแค่แนวผนังกั้น (≤ 0.15) ถือว่าต่อกัน
        if not b.is_empty: out.append(b)
    return unary_union(out) if out else None


def counter_area(m):
    """พื้นที่แผ่นเคาน์เตอร์ (มองจากบน บังทุกอย่างที่ต่ำกว่า: ผนังเตี้ย ตะแกรงพื้น)"""
    from shapely.geometry import Polygon as _Pg
    g = [sbox(*r_) for c in m.get('finishes', []) if c.get('kind') == 'counter' for r_ in c.get('rects', [])]
    g += [_Pg(c['polygon']) for c in m.get('finishes', []) if c.get('kind') == 'counter' and c.get('polygon')]
    return unary_union(g) if g else _Pg()


def draw_fixtures(msp, m, wallgeo):
    """สุขภัณฑ์ (mep.plumbing.fixtures) + เคาน์เตอร์ + ราวจับ + วงหมุนรถเข็น Ø1.50 ห้องคนพิการ → เลเยอร์ A-FIXT
    คืน (พื้นที่สุขภัณฑ์สำหรับหลบข้อความ, ข้อมูลสรุป)"""
    from shapely.ops import polylabel
    pl = m.get('mep', {}).get('plumbing', {}) or {}; types = pl.get('fixture_types', {}) or {}
    foot, n, info = [], 0, {}
    L = lambda pts, close: msp.add_lwpolyline(pts, close=close, dxfattribs={'layer': 'A-FIXT'})
    lib = fixture_blocks(msp.doc); ctr = counter_area(m); info['under_counter'] = []
    from shapely.geometry import Point as _Pt
    for f in pl.get('fixtures', []):
        t = types.get(f['type'], {}); kind = t.get('kind', '')
        if kind in FIXT_SKIP: continue
        if kind == 'floor_drain' and ctr.buffer(0.01).contains(_Pt(f['xyz'][0], f['xyz'][1])):   # ตะแกรงพื้นใต้เคาน์เตอร์ถูกบัง (Earth 6 ธ.ค. 2569)
            info['under_counter'].append(f['id']); continue
        bname = FIXT_BLOCK.get((kind, t.get('mount') if kind == 'lavatory' else None)) or FIXT_BLOCK.get((kind, None))
        sh = None if bname in lib else fixture_shapes(kind, t.get('mount'))
        if not sh and bname not in lib: continue
        o = Vec2(f['xyz'][0], f['xyz'][1]); rot = f.get('rot')
        if rot is None: F, R = Vec2(0, 1), Vec2(1, 0)
        else:
            F = Vec2.from_deg_angle(rot); R = Vec2(F.y, -F.x)
            from shapely.geometry import Point
            for _ in range(80):                       # เลื่อนออกจากเนื้อผนังให้หลังสุขภัณฑ์ชิดผิวผนัง
                if not wallgeo.contains(Point(o.x, o.y)): break
                o = o + F * 0.005
        if bname in lib:                              # บล็อกจากคลัง ud_fixtures.dxf: (0,0) = กลางหลัง หันหน้า −Y
            o = o + F * FIXT_SETBACK.get(bname, 0.0)
            msp.add_blockref(bname, tuple(o), dxfattribs={'layer': 'A-FIXT', 'color': FIXT_COLOR, 'rotation': (rot if rot is not None else -90) + 90})
            w, dd = lib[bname]; foot.append(Polygon([tuple(o + R * x + F * y) for x, y in ((-w / 2, 0), (w / 2, 0), (w / 2, dd), (-w / 2, dd))]))
        else:
            for pts, close in sh:
                L([tuple(o + R * x + F * y) for x, y in pts], close)
            foot.append(Polygon([tuple(o + R * x + F * y) for pts, _ in sh for x, y in pts]).convex_hull)
        n += 1
    info['fixtures'] = n
    ct = 0
    for c in m.get('finishes', []):            # เคาน์เตอร์: เส้นขอบแผ่นบน (ต่ำกว่าระนาบตัด)
        if c.get('kind') != 'counter': continue
        for r_ in c.get('rects', []): L([(r_[0], r_[1]), (r_[2], r_[1]), (r_[2], r_[3]), (r_[0], r_[3])], True); foot.append(sbox(*r_).exterior.buffer(0.01)); ct += 1
        if c.get('polygon'): L([tuple(p) for p in c['polygon']], True); foot.append(Polygon(c['polygon']).exterior.buffer(0.01)); ct += 1
    info['counters'] = ct
    gb = 0
    for a in m.get('finishes', []):            # ราวจับ: ภาพฉายแนวนอน เยื้องจากผิวผนัง 0.04
        if not re.search(r'ราวจับ', a.get('spec', '')): continue
        for pc in a.get('place', []):
            for seg in pc.get('segs', []):
                pts = []
                for q in seg:
                    if not pts or abs(pts[-1][0] - q[0]) + abs(pts[-1][1] - q[1]) > 1e-4: pts.append((q[0], q[1]))
                if len(pts) < 2: continue
                ls = LineString(pts); cands = [ls.offset_curve(0.04), ls.offset_curve(-0.04)]
                best = min(cands, key=lambda g: g.intersection(wallgeo).length)
                L(list(best.coords), False); foot.append(best.buffer(0.02)); gb += 1
    info['grab_bars'] = gb
    tc, tcg = [], []
    for fl in m.get('finishes', []):           # วงหมุนรถเข็น Ø1.50 (กฎกระทรวงสิ่งอำนวยความสะดวกฯ) — Earth 5 ธ.ค. 2569
        if fl.get('kind') != 'floor' or 'คนพิการ' not in (fl.get('room') or '') or not fl.get('polygon'): continue
        free = Polygon(fl['polygon']).buffer(-0.05)
        for g in foot: free = free.difference(g)
        if free.is_empty: continue
        big = max(polys(free), key=lambda q: q.area); c = polylabel(big, tolerance=0.005)
        msp.add_circle((c.x, c.y), 0.75, dxfattribs={'layer': 'A-FIXT', 'linetype': 'HIDDEN'})
        tc.append(dict(room=fl['room'], center=(round(c.x, 3), round(c.y, 3)), clear=round(big.exterior.distance(c), 3)))
        tcg.append(Point_(c.x, c.y).buffer(0.75).exterior.buffer(0.01))
    info['turning_circles'] = tc
    return unary_union(foot) if foot else None, info, unary_union(tcg) if tcg else None


def Point_(x, y):
    from shapely.geometry import Point
    return Point(x, y)


def polys(g): return [g] if g.geom_type == 'Polygon' else [q for q in getattr(g, 'geoms', []) if q.geom_type == 'Polygon']


def legend_items(m):
    """ข้อความตารางรายการวัสดุ: drawing.legend (แก้ทับ) > spec ในโมเดล (Earth 5 ธ.ค. 2569)
    คืน {'floor': [(รหัส, ข้อความ)], 'wall': [(เลข, ข้อความ)], 'ceiling': [(รหัส, ข้อความ)]}"""
    ov = (m.get('drawing') or {}).get('legend') or {}
    fl = {}
    for spec, code in floor_codes(m).items(): fl.setdefault(code, spec)
    wl = {}
    for f in m.get('finishes', []):
        if f.get('kind') == 'wall' and f.get('tag'): wl.setdefault(str(f['tag']), f['spec'])
    pat = re.compile(r'^(.*?)\s*\((\d{1,2})\)')
    for f in m.get('finishes', []):            # เช่น ระแนงเหล็กกล่อง ... (7)
        r = pat.match(f.get('spec') or '')
        if r: wl.setdefault(r.group(2), r.group(1).strip())
    for w in m.get('walls', []):               # เช่น ผนังบล็อกช่องลม (3)
        r = pat.match(w.get('note') or '')
        if r: wl.setdefault(r.group(2), r.group(1).strip())
    for t in (m.get('opening_types') or {}).values():   # ช่องบล็อกแก้วใส (5) → ผนังบล็อกแก้วใส
        r = pat.match(t.get('desc') or '')
        if r: wl.setdefault(r.group(2), re.sub(r'^ช่อง', 'ผนัง', r.group(1).strip()))
    cl = {}
    for c in m.get('finishes', []):
        if c.get('kind') != 'ceiling': continue
        code = re.match(r'^([A-Z]+\d+)', c['id']); code = code.group(1) if code else c['id']
        if c['spec'] not in cl.values(): cl.setdefault(code, c['spec'])
    out = {}
    for key, d in (('floor', fl), ('wall', wl), ('ceiling', cl)):
        d = dict(d); d.update({str(k): v for k, v in (ov.get(key) or {}).items()})
        out[key] = sorted(d.items(), key=lambda kv: (re.sub(r'\d', '', kv[0]), int(re.sub(r'\D', '', kv[0]) or 0)))
    return out


def text_w(t, h):
    """ความกว้างโดยประมาณของข้อความ (สระบน/ล่าง วรรณยุกต์ไม่กินที่) — ใช้ตัดบรรทัด"""
    # ก้อน 2c รอบ 2: ขนาดตาม cordia.shx ในแบบ ท12 ฉบับจริง (อักษรไทย ~0.96 h · ตัวเลข/ละติน ~0.8 h)
    return sum(0 if ('ั' == ch or 'ิ' <= ch <= 'ฺ' or '็' <= ch <= '๎') else (0.45 if ch == ' ' else 0.96 if '\u0e00' <= ch <= '\u0e7f' else 0.8) for ch in t) * h


def wrap(t, h, width):
    lines, cur = [], ''
    for tok in re.split(r'(\s+)', t):
        if text_w(cur + tok, h) <= width or not cur.strip(): cur += tok
        else: lines.append(cur.strip()); cur = tok.lstrip()
        while text_w(cur, h) > width:            # คำยาวไม่มีช่องว่าง: ตัดตามตัวอักษร (ไม่แยกสระ/วรรณยุกต์ออกจากพยัญชนะ)
            i = len(cur)
            while i > 1 and text_w(cur[:i], h) > width: i -= 1
            while i > 1 and text_w(cur[i], h) == 0: i -= 1
            lines.append(cur[:i]); cur = cur[i:]
    if cur.strip(): lines.append(cur.strip())
    return lines


def tag_tri(apex, nrm, u, s):
    """สามเหลี่ยมป้ายผนัง: ยอดอยู่ที่ apex ชี้เข้าผนัง ฐานห่างออกไปตามทิศ nrm"""
    hT = s * 0.866; b = apex + nrm * hT
    return [tuple(apex), tuple(b + u * (s / 2)), tuple(b - u * (s / 2))]


def wall_tag_block(msp, apex, nrm, num, k):
    """ป้ายผนัง = บล็อก UD-WALL-TAG (ต้นฉบับ ท12: สามเหลี่ยม + wipeout) ยอดที่ apex ชี้เข้าผนัง ตัวอยู่ทาง nrm · เลขตั้งตรง — ก้อน 2c"""
    sb = 10 * k; nrm = Vec2(nrm).normalize()
    ins = msp.add_blockref('UD-WALL-TAG', tuple(apex), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': sb, 'yscale': sb, 'rotation': math.degrees(math.atan2(nrm.y, nrm.x)) + 90})
    add_attr(msp, ins, 'N', str(num), tuple(Vec2(apex) + nrm * (0.204 * sb)), 0.18 * sb)
    return ins


def tri_pts(cx, cy, s):
    hT = s * 0.866
    return [(cx - s / 2, cy - hT / 2), (cx + s / 2, cy - hT / 2), (cx, cy + hT / 2)]


def draw_legend(msp, T, k, m, x0, x1, ytop):
    """ตารางรายการวัสดุพื้น / ผนัง / ฝ้าเพดาน (ตามแบบ ท12) ในคอลัมน์ขวา · คืน y ล่างสุดที่ใช้
    ก้อน 2c รอบ 2: ขนาดตามต้นฉบับ — หัวตาราง 3 มม. · รายการ 2 มม. บรรทัดห่าง 4.5 มม. · กรอบ F 6×6 · สามเหลี่ยม ×1.4 · วงรี 8×4"""
    items = legend_items(m)
    hH, hI = 3.0 * k, 2.0 * k; lead = 2.25 * hI; pad = 2 * k
    xs = x0 + pad; xt = xs + 11 * k; tw = x1 - xt - pad
    Ln = lambda a, b: msp.add_line(a, b, dxfattribs={'layer': 'A-ANNO-TABL'})
    y = ytop
    for key, head in (('floor', 'รายการวัสดุพื้น'), ('wall', 'รายการวัสดุผนัง'), ('ceiling', 'รายการวัสดุฝ้าเพดาน')):
        rows = items.get(key) or []
        if not rows: continue
        Ln((x0, y), (x1, y)); T(head, ((x0 + x1) / 2, y - 5.5 * k), h=hH, layer='A-ANNO-TABL'); y -= 11 * k
        Ln((x0, y), (x1, y)); y -= 4.5 * k
        for code, txt in rows:
            lines = wrap(txt, hI, tw); cy = y - hI / 2; sx = xs + 4.5 * k
            if key == 'floor':
                msp.add_lwpolyline([(sx - 3 * k, cy - 3 * k), (sx + 3 * k, cy - 3 * k), (sx + 3 * k, cy + 3 * k), (sx - 3 * k, cy + 3 * k)], close=True, dxfattribs={'layer': 'A-ANNO-SYMB', 'color': 9})
                T(code, (sx, cy), h=2 * k, layer='A-ANNO-TABL')
            elif key == 'wall':
                sb = 14 * k   # ×1.4 ของป้ายในแปลน (ตามต้นฉบับ)
                ins = msp.add_blockref('UD-WALL-TAG', (sx, cy + 0.344 * sb / 2), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': sb, 'yscale': sb})
                add_attr(msp, ins, 'N', str(code), (sx, cy + 0.344 * sb / 2 - 0.204 * sb), 0.18 * sb * 0.8)
            else:
                msp.add_ellipse((sx, cy), major_axis=(4 * k, 0), ratio=0.5, dxfattribs={'layer': 'A-ANNO-SYMB'})
                T(code, (sx, cy), h=1.8 * k, layer='A-ANNO-TABL')
            for i, ln in enumerate(lines): T(ln, (xt, cy - i * lead), h=hI, layer='A-ANNO-TABL', align='MIDDLE_LEFT')
            y -= max(len(lines) - 1, 0) * lead + 7.5 * k
        y -= 0.5 * k
    Ln((x0, y), (x1, y))
    return y


def wall_tags(msp, T, m, P, k, obst, info_hidden=None, drawn=None, soft=None, hard_base=None):
    """ป้ายวัสดุผนัง (สามเหลี่ยมเลข ยอดชี้เข้าผนัง) — **เฉพาะผิวที่เห็นในแปลน** (Earth 6 ธ.ค. 2569)
    - ผิวผนัง finishes ด้าน L/R: วางได้เฉพาะช่วงที่เป็นผนังทึบที่วาดในแปลน (`drawn` = ผนังตัด ∪ ผนังเตี้ย)
      ไม่วางตรงช่องเปิด/ผนังเหนือช่องเปิด/ผนังเหนือระนาบตัด/ผนังเตี้ยใต้เคาน์เตอร์ · ยอดสามเหลี่ยมต้องชี้ถึงผิวนั้นจริง
    - ผิวต่อเนื่องแนวเดียวกัน เลขเดียวกัน ห้องเดียวกัน (ข้ามเสา/ผนังหลายท่อน) = 1 ป้าย (ไม่ถี่)
    - ช่องบล็อก (3 บล็อกช่องลม · 5 บล็อกแก้ว) ติดที่ช่องนั้นด้านนอกอาคาร · ช่องเลขเดียวกันติดกันในผนังเดียว = 1 ป้าย
    คืน (obst ใหม่, จำนวน, รายการที่หาที่ว่างไม่ได้)"""
    from shapely.geometry import Point
    info_hidden = [] if info_hidden is None else info_hidden
    S = 0.398 * 10 * k; gap = 1.0 * k   # ขนาดบล็อก UD-WALL-TAG ต้นฉบับ ท12 (กว้าง 0.398 สูง 0.344 ที่ 1:100) — ก้อน 2c
    walls = {w['id']: w for w in m.get('walls', [])}
    interior = unary_union([sbox(*r_) for c in m.get('finishes', []) if c.get('kind') == 'ceiling' and (c.get('room') or '') != 'ชายคา' for r_ in c.get('rects', [])])
    counters = unary_union([sbox(*r_) for c in m.get('finishes', []) if c.get('kind') == 'counter' for r_ in c.get('rects', [])] + [Polygon(c['polygon']) for c in m.get('finishes', []) if c.get('kind') == 'counter' and c.get('polygon')]).buffer(0.02)
    drawn = drawn if drawn is not None else Polygon()
    hidden = []
    # ผนังเตี้ยที่มีผนัง/แผงอื่นตั้งอยู่บนแนวเดียวกัน (ฐานก่อใต้บล็อกช่องลม/แผงเหล็ก) — ในแปลนไม่ติดป้าย (Earth 6 ธ.ค. 2569)
    stacked = set()
    for w in m.get('walls', []):
        if len(w.get('path') or []) < 2 or w['top'] >= P.cut: continue
        lw = LineString(w['path'])
        for v in m.get('walls', []):
            if v is not w and len(v.get('path') or []) > 1 and abs(v['bottom'] - w['top']) < 0.02 and LineString(v['path']).buffer(0.06).contains(lw): stacked.add(w['id']); break

    def frame(w, side, mid_u=None):
        a, b = Vec2(w['path'][0]), Vec2(w['path'][-1]); Lw = (b - a).magnitude
        u = (b - a) / Lw; nrm = u.orthogonal()
        if side == 'R': nrm = -nrm
        elif side == 'OUT':
            mid = a + u * (mid_u if mid_u is not None else Lw / 2)
            if not interior.is_empty and interior.contains(Point(*(mid + nrm * 0.3))): nrm = -nrm
        return a, u, nrm, Lw

    # 1) ผิวผนัง → ช่วงบนแนวผิว (พิกัดโลก) แล้วรวมช่วงแนวเดียวกัน
    runs = {}   # (เลข ห้อง ทิศผิว ระยะผิว) → [(ปลาย 1, ปลาย 2, -, nrm, wid)]
    for f in m.get('finishes', []):
        if f.get('kind') != 'wall' or f.get('side') not in ('L', 'R') or not f.get('tag') or not f.get('u'): continue
        w = walls.get(f['wall'])
        if not w or len(w.get('path') or []) < 2 or w['bottom'] >= P.cut: continue          # เหนือระนาบตัด (ระแนง)
        if w['top'] < P.cut and LineString(w['path']).within(counters):                       # ใต้แผ่นเคาน์เตอร์ → รูปด้าน
            hidden.append(f"{f['wall']}:{f['side']}:{f['tag']}"); continue
        if w['top'] < P.cut and w['id'] in stacked:                                            # ฐานก่อใต้ผนัง/แผงอื่น → รูปด้าน
            hidden.append(f"{f['wall']}:{f['side']}:{f['tag']}(ฐาน)"); continue
        a, u, nrm, Lw = frame(w, f['side'])
        if Lw < 1e-6: continue
        face = a + nrm * (w['t'] / 2)                       # จุดบนผิวที่ u = 0
        off = round(face.dot(nrm), 2)
        key = (str(f['tag']), f.get('room'), round(nrm.x, 3), round(nrm.y, 3), off)
        runs.setdefault(key, []).append((a + u * f['u'][0], a + u * f['u'][1], None, nrm, f['wall']))   # ปลายช่วงในพิกัดโลก
    todo = []
    for (tag, room, nx, ny, off), lst in runs.items():
        nrm = lst[0][3]; u = Vec2(-nrm.y, nrm.x)          # u ทิศเดียวกันทั้งกลุ่ม (หมุนจาก nrm)
        spans = sorted([min(x[0].dot(u), x[1].dot(u)), max(x[0].dot(u), x[1].dot(u)), x[4]] for x in lst)
        cur = list(spans[0])
        def free(sv):   # หน้าผิว 0.08 / 0.20 ม. ไม่ติดผนังกั้นตั้งฉาก (ผนังกั้นห้องส้วม ฯลฯ — บางท่อนเริ่มถัดจากเสา)
            return not any(drawn.contains(Point(*(u * sv + nrm * (off + dd)))) for dd in (0.08, 0.2))
        merged = []
        for sp in spans:
            if merged and sp[0] - merged[-1][1] <= 0.35: merged[-1][1] = max(merged[-1][1], sp[1]); merged[-1][2] += '+' + sp[2]
            else: merged.append(list(sp))
        for g0, g1, wid in merged:     # ตัดช่วงที่ผนังกั้นตั้งฉากมาชน → แต่ละห้องย่อย 1 ป้าย
            sv, st = g0, None
            while sv <= g1 + 1e-9:
                if free(sv):
                    st = sv if st is None else st
                elif st is not None:
                    if sv - st > 0.1: todo.append(dict(tag=tag, room=room, wid=wid, nrm=nrm, u=u, s0=st, s1=sv, face=off, kind='face'))
                    st = None
                sv += 0.02
            if st is not None and g1 - st > 0.1: todo.append(dict(tag=tag, room=room, wid=wid, nrm=nrm, u=u, s0=st, s1=g1, face=off, kind='face'))
    # 2) ช่องบล็อก (เลขใน desc) ด้านนอก · ช่องเลขเดียวกันติดกันในผนังเดียว = 1 ป้าย
    pat = re.compile(r'\((\d{1,2})\)')
    tagged_w = {x.split('+')[0] for t in todo for x in t['wid'].split('+')}
    ops = {}
    for o in m.get('openings', []):
        ty = (m.get('opening_types') or {}).get(o['type']) or {}
        r = pat.search(ty.get('desc') or '') if ty.get('kind') in ('window', 'vent') else None
        if r and o['wall'] in walls: ops.setdefault((o['wall'], r.group(1)), []).append([o['at'] - ty['w'] / 2, o['at'] + ty['w'] / 2])
    for w in m.get('walls', []):            # ผนังที่มีเลขในหมายเหตุแต่ไม่มีผิวรายด้าน (บล็อกช่องลม 3)
        r = pat.search(w.get('note') or '') if w['id'] not in tagged_w and len(w.get('path') or []) > 1 else None
        if r and w['bottom'] < P.cut: ops.setdefault((w['id'], r.group(1)), []).append([0, LineString(w['path']).length])
    for (wid, tag), us in ops.items():
        us.sort(); cur = us[0]; grp = []
        for x in us[1:]:
            if x[0] - cur[1] <= 0.6: cur = [cur[0], max(cur[1], x[1])]
            else: grp.append(cur); cur = x
        grp.append(cur)
        w = walls[wid]
        for g in grp:
            a, uw, nrm, Lw = frame(w, 'OUT', (g[0] + g[1]) / 2)
            u = Vec2(-nrm.y, nrm.x); p0, p1 = (a + uw * g[0]).dot(u), (a + uw * g[1]).dot(u)
            todo.append(dict(tag=tag, wid=wid, nrm=nrm, u=u, s0=min(p0, p1), s1=max(p0, p1), face=(a + nrm * (w['t'] / 2)).dot(nrm), kind='opening'))

    # 3) ของเหนือระนาบตัดที่มีเลขในตารางวัสดุ (ระแนง 7) — เส้นประ A-HIDN + ป้ายด้านห้องที่ระบุ (Earth 6 ธ.ค. 2569)
    floors = {}
    for fl in m.get('finishes', []):
        if fl.get('kind') == 'floor' and fl.get('polygon'): floors.setdefault(fl.get('room'), []).append(Polygon(fl['polygon']))
    above_room = {f['wall']: f.get('room') for f in m.get('finishes', []) if f.get('kind') == 'other' and f.get('wall') and pat.search(f.get('spec') or '')}
    abv = {}
    for w in m.get('walls', []):
        r = pat.fullmatch(f"({w.get('mark')})") if w.get('mark') else None
        if not r or len(w.get('path') or []) < 2 or w['bottom'] < P.cut: continue
        ln = LineString(w['path']); vis = ln.difference(drawn.buffer(0.01))
        for g in ([vis] if vis.geom_type == 'LineString' else list(getattr(vis, 'geoms', []))):
            if g.length > 0.05: msp.add_line(g.coords[0], g.coords[-1], dxfattribs={'layer': 'A-HIDN'})
        a, uw, nrm, Lw = frame(w, 'L')
        room = above_room.get(w['id']); rp = unary_union(floors.get(room, [])) if room else None
        if rp is not None and not rp.is_empty and not rp.contains(Point(*(a + uw * (Lw / 2) + nrm * 0.3))): nrm = -nrm
        elif rp is None: a, uw, nrm, Lw = frame(w, 'OUT')
        u = Vec2(-nrm.y, nrm.x); p0, p1 = a.dot(u), (a + uw * Lw).dot(u); off = (a + nrm * (w['t'] / 2)).dot(nrm)
        abv.setdefault((r.group(1), room, round(nrm.x, 3), round(nrm.y, 3), round(off, 2)), []).append([min(p0, p1), max(p0, p1), w['id'], nrm, u, off])
    for (tag, room, *_), lst in abv.items():
        lst.sort(key=lambda x: x[0]); cur = list(lst[0])
        for x in lst[1:]:
            if x[0] - cur[1] <= 0.35: cur[1] = max(cur[1], x[1]); cur[2] += '+' + x[2]
            else: todo.append(dict(tag=tag, room=room, wid=cur[2], nrm=cur[3], u=cur[4], s0=cur[0], s1=cur[1], face=cur[5], kind='above')); cur = list(x)
        todo.append(dict(tag=tag, room=room, wid=cur[2], nrm=cur[3], u=cur[4], s0=cur[0], s1=cur[1], face=cur[5], kind='above'))

    n, miss, placed = 0, [], []
    todo.sort(key=lambda t: (t['kind'] == 'above', -(t['s1'] - t['s0'])) if t['kind'] == 'above' else (False, 0))

    for t in todo:
        nrm, u = t['nrm'], t['u']; face = t['face']
        P0 = lambda s: u * s + nrm * face                  # จุดบนผิว
        def visible(s):
            q = P0(s) - nrm * 0.02
            if t['kind'] in ('opening', 'above'): return True
            return drawn.contains(Point(q.x, q.y))
        sm = (t['s0'] + t['s1']) / 2; half = S / 2 + 0.02
        # ยอดอยู่ตรงไหนก็ได้บนช่วงผิว (ฐานยื่นเลยปลายได้ถ้าผิวสั้น) · เริ่มจากกลาง เว้นปลาย half ถ้ายาวพอ
        lo, hi = t['s0'] + 0.01, t['s1'] - 0.01
        inner = lambda v: t['s0'] + half <= v <= t['s1'] - half
        cand = sorted({min(max(sm + d * 0.01 * sg, lo), hi) for d in range(0, 1000) for sg in (1, -1)}, key=lambda v: (not inner(v), abs(v - sm)))
        cand = [s for s in cand if visible(s)]          # ยอดต้องชี้ถึงผิวผนังทึบที่เห็นในแปลน
        if not cand:
            hidden.append(f"{t['wid']}:{t['tag']}(ไม่เห็น)"); continue
        if t['kind'] == 'above': continue   # ระแนงเหนือระนาบตัด: เส้นประอย่างเดียว ไม่ติดป้าย 7 (Earth 6 ธ.ค. 2569 รอบ 6)
        if t['kind'] == 'above' and any(q[0] == t['tag'] and q[1] == t.get('room') and q[2].distance(Point(*P0(sm))) < 1.5 for q in placed):
            hidden.append(f"{t['wid']}:{t['tag']}(ใช้ป้ายข้างเคียง)"); continue   # แผงระแนงต่อเนื่องกัน = ป้ายเดียว
        pos = None
        hard = None
        # ลำดับ: ไม่ทับอะไร ชิดผนัง → ถอยห่างได้ถึง 5 มม. → ที่แคบจริง: ยอมทับเส้นสุขภัณฑ์/วงเปิดประตู (ไม่ทับข้อความ/ผนัง/เสา)
        for mode, extra in [('obst', e_) for e_ in (0, 1.5 * k, 3 * k, 5 * k)] + [('soft', e_) for e_ in (0, 1.5 * k)]:
            if mode == 'soft':
                if soft is None: break
                if hard is None: hard = obst.difference(soft).union(hard_base) if hard_base is not None else obst.difference(soft)
            ob = obst if mode == 'obst' else hard
            for s in cand:
                tp = tag_tri(P0(s) + nrm * (gap + extra), nrm, u, S); r_ = Polygon(tp)
                if not r_.intersects(ob): pos = (tp, r_); break
            if pos: break
        if not pos:
            near = [q for q in placed if q[0] == t['tag'] and q[1] == t.get('room') and q[2].distance(Point(*P0(sm))) < (1.5 if t['kind'] == 'above' else 0.5)]
            if near: hidden.append(f"{t['wid']}:{t['tag']}(ใช้ป้ายข้างเคียง)"); continue   # ผิวสั้นติดกับผิวที่มีป้ายเลขเดียวกันแล้ว
            miss.append(f"{t['wid']}:{t['tag']}"); continue
        tp, r_ = pos
        placed.append((t['tag'], t.get('room'), Polygon(tp)))
        wall_tag_block(msp, Vec2(tp[0]), nrm, t['tag'], k)
        obst = obst.union(r_.buffer(0.3 * k)); n += 1
    info_hidden[:] = hidden
    return obst, n, miss
# ---------- ก้อน 2b: มิติแถวละเอียด · ทางลาด · แนวตัด · ทิศมองรูปด้าน · ป้ายชี้ (Earth 6 ธ.ค. 2569) ----------
def detail_dim_points(m, P, side, band=0.35):
    """จุดมิติแถวละเอียด (แถวในสุด ตามแบบ ท12): ปลายผนัง/ช่องเปิดตามแนวขอบด้านนั้น + ผิวผนังตั้งฉากที่มาชนผนังขอบ
    + ขอบทางลาด/ชานพักที่ติดด้านนั้น · side = top|bottom|left|right · คืนพิกัดตามแนวขอบ (x สำหรับบน/ล่าง · y สำหรับซ้าย/ขวา)"""
    horiz = side in ('top', 'bottom')
    ax = 0 if horiz else 1; ox = 1 - ax
    walls = [w for w in m.get('walls', []) if len(w.get('path') or []) > 1 and w.get('top', 0) > 0.01 and w.get('kind') != 'rc' and w['bottom'] < P.cut]
    tall = [w for w in walls if w['top'] >= P.cut]          # ขอบอาคาร = ผนังเต็มความสูง (ไม่นับคันทางลาด/ฐานเตี้ย)
    if not tall: return []
    def lim(w): return [q[ox] for q in w['path']]
    edge = max(max(lim(w)) for w in tall) if side in ('top', 'right') else min(min(lim(w)) for w in tall)
    near = lambda v: abs(v - edge) <= band
    pts = []
    otype = m.get('opening_types') or {}
    for w in walls:
        a, b = w['path'][0], w['path'][-1]
        par = abs(a[ox] - b[ox]) < 1e-6
        if par and near(a[ox]):                       # ผนังตามแนวขอบ: ปลายผนัง + วงกบช่องเปิด
            pts += [a[ax], b[ax]]
            L = math.hypot(b[0] - a[0], b[1] - a[1]); d = (b[ax] - a[ax]) / L if L else 0
            for o in m.get('openings', []):
                if o['wall'] == w['id'] and o['type'] in otype:
                    hw = otype[o['type']]['w'] / 2; pts += [a[ax] + d * (o['at'] - hw), a[ax] + d * (o['at'] + hw)]
        elif not par and abs(a[ax] - b[ax]) < 1e-6 and (near(a[ox]) or near(b[ox])) and w.get('top', 0) >= P.cut:
            pts += [a[ax] - w['t'] / 2, a[ax] + w['t'] / 2]   # ผนังตั้งฉากที่ชนผนังขอบ (ผนังกั้นห้อง)
    for fl in m.get('finishes', []):                  # ทางลาด/ชานพักที่ติดด้านนี้
        if fl.get('kind') == 'floor' and fl.get('polygon') and re.search('ทางลาด', fl.get('room') or ''):
            xs = [q[ax] for q in fl['polygon']]; ys = [q[ox] for q in fl['polygon']]
            if min(abs(v - edge) for v in ys) <= 1.3: pts += [min(xs), max(xs)]
    gs = [g['coord'] for g in (P.gx if horiz else P.gy)]
    if gs: pts += [min(gs), max(gs)]                  # เริ่ม/จบที่กริดแรก–สุดท้าย (ตามแบบ ท12)
    lo_, hi_ = (min(gs), max(gs)) if gs else (-1e9, 1e9)
    pts = [v for v in pts if lo_ - 1e-6 <= v <= hi_ + 1e-6]
    out = []
    for v in sorted(pts):                             # ตัดช่วงจิ๋ว (< 0.08) ที่เกิดจากเสา/รอยต่อ — เก็บความหนาผนัง 0.10 ไว้
        if not out or v - out[-1] >= 0.08: out.append(round(v, 4))
        elif any(abs(v - g) < 1e-6 for g in gs): out[-1] = round(v, 4)
    return out


def ramp_info(m):
    """ทางลาด: (polygon, ทิศขึ้น Vec2, ข้อความความชัน) จาก finishes พื้น 'ทางลาด' + ชานพักที่ติดกัน + หมายเหตุ 1:xx ในพื้นโครงสร้าง"""
    out = []
    fl = [f for f in m.get('finishes', []) if f.get('kind') == 'floor' and f.get('polygon')]
    for f in fl:
        rn = f.get('room') or ''
        if 'ทางลาด' not in rn or 'ชานพัก' in rn: continue
        pg = Polygon(f['polygon']); c = pg.centroid
        land = [Polygon(g['polygon']) for g in fl if 'ชานพัก' in (g.get('room') or '') and Polygon(g['polygon']).buffer(0.02).intersects(pg)]
        if land: d = Vec2(land[0].centroid.x - c.x, land[0].centroid.y - c.y)
        else: d = Vec2(1, 0)
        d = Vec2(1 if d.x > 0 else -1, 0) if abs(d.x) >= abs(d.y) else Vec2(0, 1 if d.y > 0 else -1)
        ratio = None
        for sl in m.get('slabs', []):
            if sl.get('polygon') and Polygon(sl['polygon']).buffer(0.01).contains(pg.buffer(-0.05)):
                r_ = re.search(r'1\s*:\s*(\d+)', (sl.get('note') or '') + ' ' + (sl.get('src') or ''))
                if r_: ratio = r_.group(1); break
        out.append((pg, d, f'ลาดขึ้น 1:{ratio}' if ratio else 'ลาดขึ้น'))
    return out


def draw_ramps(msp, T, m, k, obst):
    """ทางลาด: บั้ง (>>>) ชี้ทางขึ้น เลเยอร์ A-PATT + ลูกศรขึ้น + ข้อความ 'ลาดขึ้น 1:12' (Earth 5 ธ.ค. 2569) · คืน obst"""
    for pg, d, txt in ramp_info(m):
        x0_, y0_, x1_, y1_ = pg.bounds; n = Vec2(-d.y, d.x)
        along = (x1_ - x0_) if d.x else (y1_ - y0_); across = (y1_ - y0_) if d.x else (x1_ - x0_)
        start = Vec2(x0_ if d.x > 0 else x1_, (y0_ + y1_) / 2) if d.x else Vec2((x0_ + x1_) / 2, y0_ if d.y > 0 else y1_)
        hw = across / 2 - 0.08; depth = min(0.25, hw * 0.6); step = 0.30
        i = 1
        while i * step + depth < along - 0.05:
            tip = start + d * (i * step + depth)
            msp.add_lwpolyline([tuple(tip - d * depth + n * hw), tuple(tip), tuple(tip - d * depth - n * hw)], dxfattribs={'layer': 'A-PATT'})
            i += 1
        # ลูกศร + ข้อความ กลางทางลาด (ข้อความเหนือเส้นลูกศร)
        c = start + d * (along / 2); L = min(along * 0.6, 1.4)
        a0, a1 = c - d * (L / 2), c + d * (L / 2)
        msp.add_line(tuple(a0), tuple(a1), dxfattribs={'layer': 'A-ANNO-SYMB'})
        ah = 2.5 * k
        msp.add_solid([tuple(a1), tuple(a1 - d * ah + n * ah * 0.4), tuple(a1 - d * ah - n * ah * 0.4)], dxfattribs={'layer': 'A-ANNO-SYMB'})
        rot = 0 if d.x else 90
        tp = c + n * 2.2 * k if d.x else c - n * 2.2 * k
        T(txt, tuple(tp), h=2 * k, rot=rot)
        obst = obst.union(LineString([tuple(a0), tuple(a1)]).buffer(1.5 * k)).union(Point_(*tp).buffer(8 * k))
    return obst


def draw_section(msp, T, k, sec, ext_box):
    """แนวตัด: เส้นประ PHANTOM (A-ANNO-SECT) ข้ามรูป + วงกลมชื่อรูปตัด/เลขแผ่น ปลายทั้งสองข้าง + สามเหลี่ยมทิศมอง"""
    x0_, y0_, x1_, y1_ = ext_box; r = 4.5 * k
    look = Vec2(sec.get('look', [0, 1]))
    if sec['axis'] == 'x':
        a, b = Vec2(sec['at'], y0_), Vec2(sec['at'], y1_)
    else:
        a, b = Vec2(x0_, sec['at']), Vec2(x1_, sec['at'])
    msp.add_line(tuple(a), tuple(b), dxfattribs={'layer': 'A-ANNO-SECT'})
    u = (b - a).normalize()
    for end, out in ((a, -u), (b, u)):
        c = end + out * r
        msp.add_circle(tuple(c), r, dxfattribs={'layer': 'A-ANNO-SECT', 'linetype': 'Continuous'})
        msp.add_line(tuple(c - Vec2(r, 0)), tuple(c + Vec2(r, 0)), dxfattribs={'layer': 'A-ANNO-SECT', 'linetype': 'Continuous'})
        tri = [tuple(c + look * (r * 1.7)), tuple(c + look.orthogonal() * r * 0.95 + look * 0.0), tuple(c - look.orthogonal() * r * 0.95)]
        msp.add_solid(tri, dxfattribs={'layer': 'A-ANNO-SECT'})
        msp.add_circle(tuple(c), r, dxfattribs={'layer': 'A-ANNO-SECT', 'linetype': 'Continuous'})
        T(sec['id'], tuple(c + Vec2(0, r * 0.42)), h=3 * k, layer='A-ANNO-SECT')
        T(sec.get('sheet', ''), tuple(c - Vec2(0, r * 0.45)), h=1.8 * k, layer='A-ANNO-SECT')


def default_elevations():
    # ตามชุด ท12 ฉบับจริง: รูปด้านละแผ่น A.3.01–A.3.04 (1 หน้า · 2 ขวา · 3 หลัง · 4 ซ้าย)
    return [dict(id='1', look=[0, 1], sheet='A.3.01'), dict(id='2', look=[-1, 0], sheet='A.3.02'),
            dict(id='3', look=[0, -1], sheet='A.3.03'), dict(id='4', look=[1, 0], sheet='A.3.04')]


def draw_elev_key(msp, T, k, c, elevs):
    """ทิศทางการมองรูปด้าน = บล็อก UD-ELEV-KEY (ต้นฉบับ ท12): หกเหลี่ยม 4 ด้าน = ฝั่งผู้มอง · เลขรูปด้าน + เลขแผ่น — ก้อน 2c"""
    sb = 10 * k; vals = {}
    for e in elevs:
        lk = Vec2(e['look']); v = -lk                    # ผู้มองอยู่ฝั่งตรงข้ามทิศมอง
        side = ('R' if v.x > 0 else 'L') if abs(v.x) > abs(v.y) else ('T' if v.y > 0 else 'B')
        vals['N' + side] = e['id']; vals['S' + side] = e.get('sheet', '')
    for sd in 'TBLR': vals.setdefault('N' + sd, ''); vals.setdefault('S' + sd, '')
    msp.add_blockref('UD-ELEV-KEY', tuple(c), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': sb, 'yscale': sb}).add_auto_attribs(vals)


def leader_notes(m):
    """ป้ายชี้ของประกอบที่ไม่มีเลขในตารางวัสดุ: drawing.notes (แก้ทับ) > finishes kind other ที่ผูกผนัง/ช่องเปิดและไม่มี (เลข)
    คืน [(ข้อความ, จุดเป้า (x, y))]"""
    ov = (m.get('drawing') or {}).get('notes')
    if ov is not None: return [(n['text'], tuple(n['at'])) for n in ov]
    walls = {w['id']: w for w in m.get('walls', [])}; out = []
    ops = {o['id']: o for o in m.get('openings', []) if o.get('id')}
    for f in m.get('finishes', []):
        if f.get('kind') != 'other' or re.search(r'\(\d{1,2}\)', f.get('spec') or '') or 'ราวจับ' in (f.get('spec') or ''): continue
        tgt = None
        if f.get('wall') in walls and len(walls[f['wall']].get('path') or []) > 1:
            q = LineString(walls[f['wall']]['path']).interpolate(0.5, normalized=True); tgt = (q.x, q.y)
        else:
            for oid in re.findall(r'[A-Z]-[A-Z0-9]+-[A-Z]+\d*', f.get('note') or ''):
                o = ops.get(oid)
                if o and o['wall'] in walls:
                    w = walls[o['wall']]; a, b = Vec2(w['path'][0]), Vec2(w['path'][-1]); q = a + (b - a).normalize() * o['at']
                    out.append((f['spec'], (q.x, q.y)))   # ทุกช่องที่หมายเหตุอ้าง (บัวซุ้มซ้าย/ขวา)
        if tgt: out.append((f['spec'], tgt))
    return out


SEC_R, SEC_STUB = 0.532, 0.836   # หัวแนวตัด UD-SEC-HEAD (ต้นฉบับ ท12 sec_sym_h ที่ 1:100): รัศมีวงกลม · ปลายขีดข้าง


def draw_section2(msp, T, k, sec, head, tail, r=None, wb=None):
    """แนวตัด (ลอกจากต้นฉบับ ท12 · ก้อน 2c): หัว = บล็อก UD-SEC-HEAD/V วางข้างแนวเส้น (เยื้องไปทางทิศมอง 0.9×สเกล) + ขอเกี่ยวสั้นจากเส้นเข้าวงกลม
    เส้น PHANTOM สี 3 (0.35) ltscale = มาตราส่วน/100 · ช่วงกลางอาคารเว้นไว้ (ตามต้นฉบับ: เส้นเข้าไป ~28% จากฝั่งหัว และ ~22% จากฝั่งท้าย)
    ท้าย = บล็อก UD-SEC-END (ขีด + ธงครึ่งลูกศรแรเงา ชี้ทิศมอง หันเข้าหัว)
    head = ปลายเส้นฝั่งหัว (จุดหักขอ) · tail = ปลายเส้นฝั่งท้าย · wb = ขอบเขตผนังอาคาร (x0, y0, x1, y1)"""
    head, tail = Vec2(head), Vec2(tail); look = Vec2(sec.get('look', [0, 1])).normalize()
    sb = 10 * k; u = (tail - head).normalize(); L = (tail - head).magnitude
    A = lambda: {'layer': 'A-ANNO-SECT', 'ltscale': sb}
    segs = [(0.0, L)]
    if wb is not None:
        lo, hi = ((wb[0], wb[2]) if abs(u.x) >= abs(u.y) else (wb[1], wb[3]))
        p0 = (Vec2(lo, lo) - head).dot(u) if False else ((lo - head.x) / u.x if abs(u.x) >= abs(u.y) else (lo - head.y) / u.y)
        p1 = (hi - head.x) / u.x if abs(u.x) >= abs(u.y) else (hi - head.y) / u.y
        a_, b_ = min(p0, p1), max(p0, p1); span = b_ - a_
        if span > 3.0: segs = [(0.0, a_ + 0.28 * span), (b_ + 0.15, L)]   # ท่อนท้ายเริ่มนอกอาคาร (Earth 6 ธ.ค.: เส้นแนวตัด A โผล่ที่ประตูห้องคนพิการ)
    for s0, s1 in segs:
        msp.add_line(tuple(head + u * s0), tuple(head + u * s1), dxfattribs=A())
    hc = head + look * (0.9 * sb)                         # ศูนย์วงกลมหัว (ต้นฉบับ: ขอยาว 0.368 + รัศมี 0.532 ที่ 1:100)
    msp.add_line(tuple(head), tuple(head + look * (0.368 * sb)), dxfattribs={'layer': 'A-ANNO-SECT', 'linetype': 'Continuous'})
    if abs(u.x) >= abs(u.y): hb, hx, hy = 'UD-SEC-HEAD', sb, sb * (1 if look.y >= 0 else -1)
    else: hb, hx, hy = 'UD-SEC-V', sb * (1 if look.x >= 0 else -1), sb
    ins = msp.add_blockref(hb, tuple(hc), dxfattribs={'layer': 'A-ANNO-SECT', 'color': 5, 'linetype': 'Continuous', 'xscale': hx, 'yscale': hy})
    add_attr(msp, ins, 'ID', sec['id'], tuple(hc + Vec2(0, 0.228 * sb)), 0.31 * sb, color=3)
    add_attr(msp, ins, 'SHEET', sec.get('sheet', ''), tuple(hc - Vec2(0, 0.228 * sb)), 0.19 * sb, color=2)
    ang = math.degrees(math.atan2(look.y, look.x)) - 90
    ex = Vec2.from_deg_angle(ang)                    # +x ของบล็อกหลังหมุน — ธงต้องหันเข้าหาหัว
    xs = sb if ex.dot(head - tail) > 0 else -sb
    msp.add_blockref('UD-SEC-END', tuple(tail), dxfattribs={'layer': 'A-ANNO-SECT', 'color': 5, 'linetype': 'Continuous', 'xscale': xs, 'yscale': sb, 'rotation': ang})


def draw_leaders(msp, T, m, k, obst, ext_box, keep=None, walls=None, xmax=None):
    """ป้ายชี้: เส้นชี้จากของ → เส้นนอน + ข้อความ (ตัดบรรทัด 45 มม.) วางนอกที่กีดขวาง · คืนจำนวน"""
    n = 0; h = 1.8 * k; placed_boxes = Polygon()   # ตัวอักษรป้ายชี้ 1.8 มม. (ต้นฉบับ ท12)
    region = sbox(ext_box[0] - 2 * k, ext_box[1] - 2 * k, xmax if xmax is not None else ext_box[2] + 30 * k, ext_box[3] + 2 * k)   # ขวาเลยขอบอาคารได้ถึงคอลัมน์ตาราง (ต้นฉบับวางข้อความแผงเหล็กกล่องทางขวา)   # อยู่ในขอบรูป ไม่ล้นไปแถวมิติ/ขอบกระดาษ
    for txt, tgt in leader_notes(m):
        best = None
        cands = sorted(((0.2 * i, 0.15 * j) for i in range(-20, 21) if abs(i) >= 2 for j in range(-17, 18)), key=lambda t: math.hypot(t[0], t[1] * 1.5))
        for strict, clean in (((True, True), (False, True), (False, False)) if walls is not None else ((False, True), (False, False))):   # รอบแรก: เส้นชี้ไม่ข้ามผนังตัด/ไม่ผ่านป้าย → ค่อยผ่อน
            WR = [(wm, wrap(txt, h, wm * k)) for wm in (60, 45, 32, 24)]   # บรรทัดยาวก่อน (ต้นฉบับเขียนป้ายชี้ 1–2 บรรทัด) · ที่ใกล้เป้าก่อน
            for dx, dy in cands:
                for wrap_mm, lines in WR:
                    w = max(text_w(l, h) for l in lines) + 2 * k; hh = len(lines) * 2.25 * h
                    land = Vec2(tgt[0] + dx, tgt[1] + dy)
                    bx0 = land.x if dx > 0 else land.x - w; box = sbox(bx0, land.y - 0.6 * k, bx0 + w, land.y + hh)
                    seg = LineString([tgt, tuple(land)])
                    if strict and seg.difference(Point_(*tgt).buffer(0.6)).intersects(walls): continue   # ข้ามผนังใกล้เป้า (≤ 0.6 ม.) ได้
                    if box.within(region) and not box.intersects(obst) and not seg.buffer(0.3 * k).intersects(placed_boxes) and not (clean and seg.difference(Point_(*tgt).buffer(0.6)).intersects(obst)):   # เส้นชี้ไม่ผ่านป้าย/ข้อความ
                        best = (land, dx, box); break
                if best: break
            if best: break
        if not best: continue
        land, dx, box = best
        end = Vec2(box.bounds[2], land.y) if dx > 0 else Vec2(box.bounds[0], land.y)
        msp.add_lwpolyline([tgt, tuple(land), tuple(end)], dxfattribs={'layer': 'A-ANNO-TEXT', 'color': 11})   # เส้นชี้บาง 0.18 + หัวลูกศรทึบ (ต้นฉบับ: LEADER)
        dv = (Vec2(tgt) - land).normalize(); ov_ = dv.orthogonal()
        msp.add_solid([tgt, tuple(Vec2(tgt) - dv * 2.0 * k + ov_ * 0.5 * k), tuple(Vec2(tgt) - dv * 2.0 * k - ov_ * 0.5 * k)], dxfattribs={'layer': 'A-ANNO-TEXT', 'color': 11})
        for i, l in enumerate(lines):
            T(l, (box.bounds[0] + 1 * k, land.y + 1.4 * k + (len(lines) - 1 - i) * 2.25 * h), h=h, align='BOTTOM_LEFT')
        obst = obst.union(box); placed_boxes = placed_boxes.union(box); n += 1
    return n


def draw_plan(doc, m, scale=None, sheet_no='A.2.01', title='แปลนพื้น'):
    msp = doc.modelspace(); P = Plan(m)
    sym_lib(doc)                           # ก้อน 2c: บล็อกสัญลักษณ์จากต้นฉบับ ท12
    x0, y0, x1, y1 = P.extent()
    # มาตราส่วน: ใหญ่สุดที่พอ (เผื่อมิติ/หัวกริด 30 มม. รอบ + ชื่อรูป 20 มม. + แถบล่าง)
    if scale is None:
        for s in SCALES:   # คอลัมน์ขวา = ตารางรายการวัสดุ + ชื่อรูป (ตามแบบ ท12) · ซ้าย/บน: มิติ+หัวกริด
            k = s / 1000; need_w = (x1 - x0) + (EXT_MM + 4.5 + 6 + 5.5 + 2 + 10) * k;   # ซ้าย: มิติ+หัวกริด+หัวแนวตัด · ขวา: ท้ายแนวตัด 10 มม. (ตามต้นฉบับ)
            need_h = (y1 - y0) + (EXT_MM + 4.5 + 6 + 5.5 + 2 + 20) * k
            if need_w <= (INNER[2] - INNER[0]) * s / 100 - LEGEND_MM * k - 2 * k and need_h <= (INNER[3] - INNER[1]) * s / 100 - 2 * 4 * k: scale = s; break
        scale = scale or 100
    k = scale / 1000                       # มม.บนกระดาษ → ม.
    dimname = setup(doc, scale); ts = f'1-{scale}'; th = TXT_MM * k
    T = lambda txt, at, h=th, layer='A-ANNO-TEXT', align='MIDDLE_CENTER', style=ts, rot=0: msp.add_text(txt, height=h, rotation=rot, dxfattribs={'layer': layer, 'style': style}).set_placement(at, align=ezdxf.enums.TextEntityAlignment[align])

    # --- กริด + หัวกริด (บน/ซ้าย) ---
    gx0, gx1 = P.gx[0]['coord'], P.gx[-1]['coord']; gy0, gy1 = P.gy[0]['coord'], P.gy[-1]['coord']
    ext = EXT_MM * k; r = 4.5 * k
    for g in P.gx:
        c = g['coord']; msp.add_line((c, y0 - 12 * k), (c, y1 + ext), dxfattribs={'layer': 'A-GRID'})
        msp.add_circle((c, y1 + ext + r), r, dxfattribs={'layer': 'A-GRID-IDEN'}); T(g['name'], (c, y1 + ext + r), h=3 * k, layer='A-GRID-IDEN')
    for g in P.gy:
        c = g['coord']; msp.add_line((x0 - ext, c), (x1 + 6 * k, c), dxfattribs={'layer': 'A-GRID'})
        msp.add_circle((x0 - ext - r, c), r, dxfattribs={'layer': 'A-GRID-IDEN'}); T(g['name'], (x0 - ext - r, c), h=3 * k, layer='A-GRID-IDEN')

    # --- มิติ: แถวใน = ขอบอาคาร/กริด · แถวนอก = กริดแรก–กริดสุดท้าย (บน + ซ้าย) ---
    gxs = [g['coord'] for g in P.gx]; gys = [g['coord'] for g in P.gy]
    def chain(pts, base, horiz, inward=-1):
        """แถวมิติ · ช่วงแคบกว่าตัวเลข (เช่น ผนัง 0.10): ตัวเลขไว้ใต้เส้นมิติฝั่งอาคาร + ขีดเส้นใต้ (ตามต้นฉบับ ท12) ไม่ยกขึ้นไปทับแถวนอก
        inward = ทิศเข้าหาอาคารตามแนวตั้งฉากแถว (บน −1 · ล่าง +1 · ซ้าย +1)"""
        pts = sorted(set(round(p, 4) for p in pts))
        tw = text_w('0.00', 2 * k) + 1.5 * k; prev_up = False
        for a, b in zip(pts, pts[1:]):
            if b - a < 1e-3: continue
            loc = None
            if b - a < tw:
                lift = (3.4 if not prev_up else 6.4) * k * inward; prev_up = not prev_up
                c = (a + b) / 2; ty_ = base + lift
                loc = (c, ty_) if horiz else (ty_, c)
                ul = ty_ - 1.3 * k if horiz else ty_ + 1.3 * k          # ขีดเส้นใต้ตัวเลข (ตัวเลขแนวตั้งหมุน 90°: เส้นใต้อยู่ฝั่ง +x)
                hw = text_w('0.00', 2 * k) / 2 + 0.5 * k
                msp.add_line(((c - hw, ul) if horiz else (ul, c - hw)), ((c + hw, ul) if horiz else (ul, c + hw)), dxfattribs={'layer': 'A-ANNO-DIMS'})
            else: prev_up = False
            # ปลายที่เส้นกริด = วงกลม (ต้นฉบับ ท12 สไตล์ 1-50CA) · ปลายอื่น = ขีดเฉียง
            gset = gxs if horiz else gys; dot = 'UD-DIM-DOT' if 'UD-DIM-DOT' in msp.doc.blocks else None
            ov = {'dimsah': 1, 'dimblk1': dot if dot and any(abs(a - g) < 1e-4 for g in gset) else msp.doc.dimstyles.get(dimname).dxf.dimblk,
                  'dimblk2': dot if dot and any(abs(b - g) < 1e-4 for g in gset) else msp.doc.dimstyles.get(dimname).dxf.dimblk}
            if horiz: d_ = msp.add_linear_dim(base=(a, base), p1=(a, base), p2=(b, base), location=loc, dimstyle=dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
            else: d_ = msp.add_linear_dim(base=(base, a), p1=(base, a), p2=(base, b), angle=90, location=loc, dimstyle=dimname, override=ov, dxfattribs={'layer': 'A-ANNO-DIMS'})
            d_.render()
    # แถว 1 (ในสุด) = ผนัง/ช่องเปิด/ผนังกั้นตามแนวขอบ (ก้อน 2b) · แถว 2 = ขอบอาคาร+กริด · แถว 3 = กริดแรก–สุดท้าย · ล่าง = แถวละเอียด
    dt = detail_dim_points(m, P, 'top'); dl = detail_dim_points(m, P, 'left'); db = detail_dim_points(m, P, 'bottom')
    if len(dt) > 1: chain(dt, y1 + 8 * k, True, -1)
    if len(dl) > 1: chain(dl, x0 - 8 * k, False, +1)
    if len(db) > 1: chain(db, y0 - 8 * k, True, +1)
    chain([x0] + [g['coord'] for g in P.gx] + [x1], y1 + 15 * k, True); chain([gx0, gx1], y1 + 22 * k, True)
    chain([y0] + [g['coord'] for g in P.gy] + [y1], x0 - 15 * k, False); chain([gy0, gy1], x0 - 22 * k, False)

    # --- ผนัง: ตัด (เส้นหนา + แรเงา) / ต่ำกว่าระนาบตัด (เส้นเห็น) ---
    cut, low, holes, ops = P.walls()
    cols = P.columns(); colu = unary_union([b for _, b in cols]) if cols else None
    wall = unary_union([p for _, p in cut])
    if holes is not None: wall = wall.difference(holes)
    if colu is not None: wall = wall.difference(colu)
    hatchable = unary_union([p for w, p in cut if w['kind'] in ('brick_mon', 'block', 'brick')])
    if holes is not None: hatchable = hatchable.difference(holes)
    if colu is not None: hatchable = hatchable.difference(colu)
    for pg in polys(wall):
        msp.add_lwpolyline(list(pg.exterior.coords), close=True, dxfattribs={'layer': 'A-WALL'})
        for ring in pg.interiors: msp.add_lwpolyline(list(ring.coords), close=True, dxfattribs={'layer': 'A-WALL'})
    for pg in polys(hatchable):
        h = msp.add_hatch(dxfattribs={'layer': 'A-WALL-HATC'}); h.set_pattern_fill('ANSI31', scale=0.75 * k / 3.175)   # แรเงาถี่ 0.75 มม. บนกระดาษ (ตามแบบ ท12)
        h.paths.add_polyline_path(list(pg.exterior.coords), is_closed=True)
        for ring in pg.interiors: h.paths.add_polyline_path(list(ring.coords), is_closed=True)
    lowu = unary_union([p for _, p in low])
    if not lowu.is_empty:
        lowu = lowu.difference(wall).difference(counter_area(m))   # ผนังเตี้ยใต้แผ่นเคาน์เตอร์ถูกบัง ไม่เห็นในแปลน (Earth 6 ธ.ค. 2569)
        for pg in polys(lowu): msp.add_lwpolyline(list(pg.exterior.coords), close=True, dxfattribs={'layer': 'A-ELEV'})

    # --- ขอบพื้น (A-FLOR) · ตัดส่วนใต้ผนัง/เสา/ผนังเตี้ย/เคาน์เตอร์ ---
    fe = floor_edges(m)
    if fe is not None:
        mask = unary_union([wall, colu if colu is not None else Polygon(), lowu if not lowu.is_empty else Polygon(), counter_area(m)])
        fe = fe.difference(mask.buffer(0.005))
        for g in getattr(fe, 'geoms', [fe]):
            if g.length > 0.03: msp.add_lwpolyline(list(g.coords), dxfattribs={'layer': 'A-FLOR'})

    # --- เสา/เสาเอ็น ---
    for x, b in cols:
        # น้ำหนักเส้นตามแบบ ท12: เสาโครงสร้าง (ตัด) หนาสุด ไม่แรเงา · เสาเอ็นบางกว่า · ผนังบาง + แรเงาเทาถี่ (Earth 4 ธ.ค. 2569)
        msp.add_lwpolyline(list(b.exterior.coords), close=True, dxfattribs={'layer': 'A-COLS' if x['type'] in ('column', 'steel_column') else 'A-COLS-TIE'})

    # --- ช่องเปิด: ประตูบานเปิด (บาน + วงเปิด) · บานเลื่อน · หน้าต่าง/บล็อก (เส้นคู่) · ช่องโล่งไม่มีสัญลักษณ์ ---
    tags = {}; swings = []
    for d in ops:
        o, t, w, u, n, c0, c1 = d['o'], d['t'], d['w'], d['u'], d['n'], d['c0'], d['c1']
        st = (t.get('look') or {}).get('style', ''); kind = t.get('kind')
        if not d['cutting']: continue
        hw = w['t'] / 2
        if kind == 'door' and st == 'swing':
            pl = (m.get('drawing', {}).get('openings', {}) or {}).get(o['id']) or o.get('plan') or {}; hinge_end = pl.get('hinge', 'end' if (t.get('look') or {}).get('handle_at') == 'start' else 'start'); side = pl.get('side', 1)
            hp, fp = (c1, c0) if hinge_end == 'end' else (c0, c1)
            leaf = (fp - hp).magnitude; nn = n * side
            tip = hp + nn * leaf
            msp.add_line(hp + nn * hw, tip + nn * hw, dxfattribs={'layer': 'A-DOOR'})
            ang0 = math.degrees(math.atan2((fp - hp).y, (fp - hp).x)); ang1 = math.degrees(math.atan2(nn.y, nn.x))
            a0, a1 = (ang0, ang1) if (ang1 - ang0) % 360 < 180 else (ang1, ang0)
            msp.add_arc(hp + nn * hw, leaf, a0, a1, dxfattribs={'layer': 'A-DOOR', 'linetype': 'HIDDEN', 'ltscale': k * 8})   # วงเปิดเส้นประ (ตามแบบ ท12)
            c_ = hp + nn * hw; swings.append(Polygon([c_] + [c_ + Vec2.from_deg_angle(a0 + (a1 - a0) * i / 8) * leaf for i in range(9)]))
        elif kind == 'door':   # บานเลื่อน: บานขนานผนัง เยื้องผิวผนัง
            off = n * (hw + 0.03)
            msp.add_line(c0 + off, c1 + off, dxfattribs={'layer': 'A-DOOR'}); msp.add_line(c0 + off * 1.6, c1 + off * 1.6, dxfattribs={'layer': 'A-DOOR'})
        elif kind in ('window', 'vent'):
            for f in (-0.33, 0.33):
                msp.add_line(c0 + n * (w['t'] * f), c1 + n * (w['t'] * f), dxfattribs={'layer': 'A-DOOR'})
            for c in (c0, c1): msp.add_line(c + n * hw, c - n * hw, dxfattribs={'layer': 'A-DOOR'})
        tags.setdefault(o['type'], []).append(d)

    # --- ป้ายห้อง: ชื่อ + [รหัสพื้น] +ระดับ + (รหัสฝ้า) ---
    codes = floor_codes(m); cl = [f for f in m.get('finishes', []) if f.get('kind') == 'ceiling']
    def ceil_code(pt):
        for c in cl:
            for r_ in c.get('rects', []):
                if r_[0] - 1e-6 <= pt.x <= r_[2] + 1e-6 and r_[1] - 1e-6 <= pt.y <= r_[3] + 1e-6:
                    return '-' if (c.get('room') or '') == 'ชายคา' else c['id']   # ฝ้าชายคา: ป้ายห้องทางเดินใช้ (−) ตามแบบ ท12
        return '-'
    seen = set()
    # --- สุขภัณฑ์ / เคาน์เตอร์ / ราวจับ / วงหมุนรถเข็น (ก้อน 2a) — วาดก่อนป้ายห้องให้ป้ายหลบ ---
    allwall = unary_union([p for _, p in cut] + [p for _, p in low])
    fx_geo, fx_info, tc_geo = draw_fixtures(msp, m, allwall)
    obst = unary_union([wall, lowu if not lowu.is_empty else wall] + ([colu] if colu is not None else []) + swings + ([fx_geo] if fx_geo is not None else []))
    obst = draw_ramps(msp, T, m, k, obst)   # ทางลาด: บั้ง + ลูกศรขึ้น + 1:12 (ก้อน 2b) — ก่อนป้ายห้องให้ป้ายหลบ
    _sl = [(LineString([(sc['at'], y0 - 1), (sc['at'], y1 + 1)]) if sc['axis'] == 'x' else LineString([(x0 - 1, sc['at']), (x1 + 1, sc['at'])])).buffer(1.0 * k)
           for sc in ((m.get('drawing') or {}).get('sections') or [])]
    secg = unary_union(_sl) if _sl else None   # ป้ายห้องไม่ทับเส้นแนวตัด (ก้อน 2c)
    dimband = unary_union([sbox(x0 - 1e3, y1 + 4 * k, x1 + 1e3, y1 + 1e3), sbox(x0 - 1e3, y0 - 1e3, x0 - 4 * k, y1 + 1e3),
                           sbox(x0 - 1e3, y0 - 1e3, x1 + 1e3, y0 - 4 * k)])   # แถวมิติ/หัวกริด บน ซ้าย ล่าง — ป้ายห้องไม่ล้นไปทับ
    for f in sorted(P.floors(), key=lambda f: Polygon(f['polygon']).area):   # ห้องเล็กเลือกที่วางป้ายก่อน
        room = f.get('room') or ''
        if '(' in room: continue              # โซนย่อย (ห้องส้วม) ไม่ติดป้าย — แบบต้นฉบับไม่ติด
        pg = Polygon(f['polygon'])
        if pg.area < 0.8: continue
        pt = pg.representative_point(); key = (room, round(pt.x), round(pt.y))
        if key in seen: continue
        seen.add(key)
        x_0, y_0, x_1, y_1 = pg.bounds; rot = 90 if (y_1 - y_0) > 1.8 * (x_1 - x_0) else 0   # ห้องแคบแนวตั้ง: ป้ายหมุน 90°
        ob_rm = obst.union(dimband)
        q, compact = place_tag(pg, ob_rm.union(secg) if secg is not None else ob_rm, room, k, rot, pg.area < 1.5)
        fits = lambda q_, c_: q_ is not None and pg.buffer(-0.025).contains(tag_rect((q_.x, q_.y), tag_box(room, k, c_), rot))
        if secg is not None and not fits(q, compact):   # ห้องแคบที่แนวตัดผ่าน (ทางลาด/ชานพัก): ยอมทับเส้นแนวตัด ดีกว่าป้ายล้นออกนอกห้อง
            q2, c2 = place_tag(pg, ob_rm, room, k, rot, pg.area < 1.5)
            if q2 is not None and (q is None or fits(q2, c2) or pg.distance(q2) < pg.distance(q) - 1e-6): q, compact = q2, c2
        pt = q or pt
        obst = obst.union(tag_rect((pt.x, pt.y), tag_box(room, k, compact), rot))   # ป้ายที่วางแล้วเป็นสิ่งกีดขวางของป้ายถัดไป
        loc = (lambda dx, dy: (pt.x + dx, pt.y + dy)) if not rot else (lambda dx, dy: (pt.x - dy, pt.y + dx))
        code = codes.get(f['spec'], ''); lev = f"{'+' if f.get('z', 0) >= 0 else ''}{f.get('z', 0):.2f}"
        # ป้ายห้อง = บล็อก UD-RM-TAG จากต้นฉบับ ท12 (ชื่อห้องบน · กรอบ F | ระดับ | วงรีฝ้า) — ก้อน 2c
        sb = 10 * k
        if compact:   # ป้ายย่อ: F | ระดับ (ห้องแคบ — ตามที่ต้นฉบับเขียนที่ชานพักทางลาด)
            msp.add_blockref('UD-RM-TAG-S', loc(-RM_WS * sb / 2, -RM_H * sb / 2), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': sb, 'yscale': sb, 'rotation': rot}).add_auto_attribs({'F': code, 'LEV': lev})
        else:
            msp.add_blockref('UD-RM-TAG', loc(-RM_W * sb / 2, -RM_H * sb / 2), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': sb, 'yscale': sb, 'rotation': rot}).add_auto_attribs(
                {'NAME': room, 'F': code, 'LEV': lev, 'C': ceil_code(pt)})

    # --- ป้ายวัสดุผนัง (สามเหลี่ยมเลข) — ป้ายห้องข้ามเส้นวงหมุนได้ (ตามแบบ ท12) แต่ป้ายผนังหลบ ---
    if tc_geo is not None: obst = obst.union(tc_geo)
    tag_hidden = []
    soft = unary_union(swings + [g for g in (fx_geo, tc_geo) if g is not None])
    hard_base = unary_union([wall] + ([lowu] if not lowu.is_empty else []) + ([colu] if colu is not None else []))
    obst, ntag, miss = wall_tags(msp, T, m, P, k, obst, tag_hidden, drawn=unary_union([wall] + ([lowu] if not lowu.is_empty else [])), soft=soft, hard_base=hard_base)

    # --- แนวตัด (drawing.sections) — วงกลมด้านบน/ซ้ายนอกหัวกริด · ปลายอีกด้านขีด+ลูกศร (ตามแบบ ท12) ---
    secs = (m.get('drawing') or {}).get('sections') or []
    rh = SEC_R * 10 * k
    for sec in secs:
        # หัวแนวตัดอยู่แถวเดียวกับหัวกริด เลยออกไป 6 มม. แล้วเยื้องข้างเส้นตามทิศมอง (ตามต้นฉบับ ท12)
        if sec['axis'] == 'x': draw_section2(msp, T, k, sec, (sec['at'], y1 + ext + r + 6 * k), (sec['at'], y0 - 14 * k), wb=wall.bounds)
        else: draw_section2(msp, T, k, sec, (x0 - ext - r - 6 * k, sec['at']), (x1 + 4 * k, sec['at']), wb=wall.bounds)

    # --- กรอบ A3: รูปอยู่กลางพื้นที่ซ้าย · คอลัมน์ขวา = ตารางรายการวัสดุ + ชื่อรูป (ตามแบบ ท12) ---
    s = scale / 100; FW, FH = FRAME_W * s, FRAME_H * s; LW = LEGEND_MM * k
    gx_min, gx_max = x0 - ext - r - 6 * k - 5.5 * k - 4 * k, x1 + 6 * k; gy_min, gy_max = y0 - 20 * k, y1 + ext + r + 6 * k + 5.5 * k + 2 * k
    ox = (gx_min + gx_max) / 2 - (INNER[0] * s + INNER[2] * s - LW) / 2; oy = (gy_min + gy_max) / 2 - (INNER[1] + INNER[3]) / 2 * s
    xr, xl, yb, yt = ox + INNER[2] * s, ox + INNER[2] * s - LW, oy + INNER[1] * s, oy + INNER[3] * s
    # --- ป้ายชี้ของประกอบ (leader) — อยู่ในพื้นที่รูป ไม่ล้นเข้าคอลัมน์ตาราง ---
    lob = [obst, sbox(xl - 3 * k, yb - 1, xl + 1e3, yt + 1),                      # คอลัมน์ตาราง
           sbox(x0 - 1e3, y1 + 4 * k, x1 + 1e3, y1 + 25 * k), sbox(x0 - 25 * k, y0 - 1e3, x0 - 4 * k, y1 + 1e3),   # แถวมิติบน/ซ้าย
           sbox(x0 - 1e3, y0 - 12 * k, x1 + 1e3, y0 - 4 * k)]                                                    # แถวมิติล่าง
    tw_ = [w for w in m.get('walls', []) if len(w.get('path') or []) > 1 and w['top'] >= P.cut and w['bottom'] < P.cut]
    if tw_: lob.append(sbox(*unary_union([LineString(w['path']) for w in tw_]).bounds).buffer(0.1))      # ข้อความชี้อยู่นอกตัวอาคาร (ตามแบบ ท12)
    for sec in secs:
        lob.append((LineString([(sec['at'], -1e3), (sec['at'], 1e3)]) if sec['axis'] == 'x' else LineString([(-1e3, sec['at']), (1e3, sec['at'])])).buffer(1.5 * k))
        tl = Vec2(sec['at'], y0 - 14 * k) if sec['axis'] == 'x' else Vec2(x1 + 4 * k, sec['at']); lk = Vec2(sec.get('look', [0, 1])).normalize()
        lob.append(LineString([tuple(tl - lk * 1 * k), tuple(tl + lk * 12.5 * k)]).buffer(2.5 * k))   # ธงท้ายแนวตัด
    ybot = draw_legend(msp, T, k, m, xl, xr, yt - 6 * k)
    tx, ty = (xl + xr) / 2, yb + 13 * k
    msp.add_line((xl, ybot), (xl, yt), dxfattribs={'layer': 'A-ANNO-TABL'})   # เส้นขอบซ้ายตารางเฉพาะช่วงตาราง (ต้นฉบับไม่มีเส้นแบ่งเต็มความสูง)
    lob[1] = unary_union([sbox(xl - 3 * k, ybot - 3 * k, xl + 1e3, yt + 1), sbox(xl - 3 * k, yb - 1, xl + 1e3, ty + 36 * k + 18 * k)])   # ใต้ตาราง–เหนือทิศรูปด้าน วางป้ายชี้ได้ (ต้นฉบับ)
    nlead = draw_leaders(msp, T, m, k, unary_union(lob), (x0, y0, x1, y1), keep=obst, walls=wall, xmax=xr - 2 * k)
    elevs = (m.get('drawing') or {}).get('elevations') or default_elevations()
    ekey_y = ty + 36 * k                     # บล็อก UD-ELEV-KEY: บน +14 มม. · ชื่อใต้ −20 มม. จากศูนย์ (ที่ 1:100 ×10)
    if ybot > ekey_y + 16 * k: draw_elev_key(msp, T, k, (tx, ekey_y), elevs)
    # ชื่อรูป (ตามต้นฉบับ ท12): ตัวหนา ขีดเส้นใต้เท่าความยาวชื่อ · "มาตราส่วน" ชิดซ้าย "1 : 50" ชิดขวา ใต้เส้น
    tw_t = max(text_w(title, 5.5 * k) * 0.62, 36 * k); tl = tx - tw_t / 2
    T(title, (tl, ty), h=5.5 * k, layer='A-ANNO-TITL', style='TITLE', align='LEFT'); msp.add_line((tl, ty - 1.8 * k), (tl + tw_t, ty - 1.8 * k), dxfattribs={'layer': 'A-ANNO-TITL'})
    T('มาตราส่วน', (tl, ty - 6.5 * k), h=3 * k, layer='A-ANNO-TITL', style='TITLE', align='LEFT'); T(f'1 : {scale}', (tl + tw_t, ty - 6.5 * k), h=3 * k, layer='A-ANNO-TITL', style='TITLE', align='RIGHT')
    msp.add_blockref('UD-A3-FRAME', (ox, oy), dxfattribs={'xscale': s, 'yscale': s, 'layer': 'FLAME3'})
    msp.add_blockref('UD-A3-PLOT', (ox, oy), dxfattribs={'xscale': s, 'yscale': s, 'layer': 'DEFPOINTS'})
    sh = (m.get('drawing') or {}).get('sheet') or m.get('meta', {}).get('sheet') or {}
    FT = lambda txt, at, h, style='HEAD', align='LEFT': T(txt, (ox + at[0] * s, oy + at[1] * s), h=h * s, layer='FLAME3', style=style, align=align)
    proj = sh.get('project') or []
    for line, y in zip(proj, PROJECT_CENTER[1]): FT(line, (PROJECT_CENTER[0], y), 0.21, style='TITLE', align='MIDDLE_CENTER')   # ตัวหนาขนาดเท่าชื่อส่วนราชการ (ต้นฉบับ)
    for role, pts in SLOTS.items():
        for name, at in zip(sh.get('signers', {}).get(role, []) or [], pts): FT(name, at, 0.175)
    FT(sheet_no, SHEETNO_AT, 0.22, align='MIDDLE_CENTER')
    return dict(scale=scale, frame=(ox, oy, FW, FH), cut=P.cut, openings=len(ops), cols=len(cols), walls_cut=len(cut), wall_tags=ntag, tag_miss=miss, tag_hidden=tag_hidden, legend_fits=ybot > ty + 64 * k, sections=len(secs), leaders=nlead, ramps=len(ramp_info(m)), **fx_info)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('model'); ap.add_argument('out'); ap.add_argument('--scale', type=int); ap.add_argument('--sheet', help='ไฟล์ชื่อโครงการ/ผู้ลงนาม (.sheet.json) — แทน meta.sheet')
    a = ap.parse_args()
    m = json.load(open(a.model, encoding='utf-8'))
    if a.sheet: m.setdefault('drawing', {})['sheet'] = json.load(open(a.sheet, encoding='utf-8'))
    doc = ezdxf.readfile(TEMPLATE)
    info = draw_plan(doc, m, a.scale)
    doc.saveas(a.out)
    print(json.dumps(info, ensure_ascii=False))


if __name__ == '__main__':
    main()

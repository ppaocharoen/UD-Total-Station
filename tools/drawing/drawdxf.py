"""เขียนแบบ DXF จากโมเดล .bm.json ตามมาตรฐานเขียนแบบ M6 (เอกสาร "มาตรฐานเขียนแบบ M6" ในโปรเจกต์ · Earth 4 ธ.ค. 2569)
แผ่นแรก: A.2.01 แปลนพื้น (ก้อน 1: กริด มิติ ผนังตัด เสา ช่องเปิด ป้ายห้อง ชื่อรูป กรอบ A3)

กติกา
- Model space หน่วยเมตร · กรอบ A3 (UD-A3-FRAME) ย่อขยายตามมาตราส่วน: สเกลบล็อก = มาตราส่วน/100
- มาตราส่วน: ไม่เล็กกว่า 1:100 เลือกใหญ่สุดที่พอใน A3 (1:50 → 1:75 → 1:100) — Earth 4 ธ.ค. 2569
- ชื่อโครงการ/ผู้ลงนาม: drawing.sheet ในโมเดล (หรือ --sheet <ไฟล์>) — ถาม Earth ทุกโครงการ · ไม่มี = ช่องว่าง
- ทิศเปิดประตู: drawing.openings[id] = {hinge, side} (ไม่อยู่ในแฮชโมเดล)
- เลเยอร์/สี ตามตาราง LAYERS (พิมพ์ด้วย UDM A2R.ctb: น้ำหนักเส้นตามสี)

ใช้: python3 drawdxf.py <model.bm.json> <out.dxf> [--sheet <โครงการ.sheet.json>] [--scale 50|75|100]
"""
import sys, os, json, math, argparse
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
    'A-ANNO-SYMB': (1, 'Continuous'), 'A-ANNO-SECT': (6, 'PHANTOM'), 'A-ANNO-TITL': (3, 'Continuous'), 'A-ANNO-TABL': (1, 'Continuous'),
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
    for n, (c, lt) in LAYERS.items():
        if lt not in doc.linetypes:
            try: doc.linetypes.add(lt, pattern={'CENTER2': [0.75, 0.5, -0.125, 0.0625, -0.125], 'HIDDEN': [0.375, 0.25, -0.125], 'PHANTOM': [1.25, 0.625, -0.125, 0.125, -0.125, 0.125, -0.125]}.get(lt, [0.0]))
            except Exception: lt = 'Continuous'
        if n in doc.layers: doc.layers.get(n).dxf.color = c
        else: doc.layers.add(n, color=c, linetype=lt)
    for s, h in ((50, 0.10), (75, 0.15), (100, 0.20)):   # สไตล์ตัวอักษรตามมาตราส่วน (cordia.shx · 2 มม.)
        if f'1-{s}' not in doc.styles: doc.styles.add(f'1-{s}', font='cordia.shx')
    if 'HEAD' not in doc.styles: doc.styles.add('HEAD', font='upcdl.ttf')
    name = f'1-{scale}AA'
    if name not in doc.dimstyles:
        ds = doc.dimstyles.new(name)
        ds.dxf.dimscale = scale / 100; ds.dxf.dimtxt = 0.20; ds.dxf.dimasz = 0.15; ds.dxf.dimexe = 0.10; ds.dxf.dimexo = 0.10
        ds.dxf.dimgap = 0.05; ds.dxf.dimdec = 2; ds.dxf.dimdsep = 46; ds.dxf.dimtad = 1; ds.dxf.dimtih = 0; ds.dxf.dimtoh = 0; ds.dxf.dimtxsty = f'1-{scale}'
        ds.dxf.dimclrd = 1; ds.dxf.dimclre = 1; ds.dxf.dimclrt = 7; ds.dxf.dimzin = 0; ds.dxf.dimtix = 0
        ds.dxf.dimblk = 'ARCHTICK'; ds.dxf.dimblk1 = 'ARCHTICK'; ds.dxf.dimblk2 = 'ARCHTICK'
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


def tag_box(room, k, compact=False):
    """กรอบป้ายห้องเทียบจุดวาง (x0, x1, y0, y1): เต็ม = ชื่อ + [รหัส] ระดับ (ฝ้า) · ย่อ = [รหัส] ระดับ"""
    if compact: return -9.5 * k, 10.5 * k, -2.6 * k, 1.2 * k
    tw = max(len(room) * 1.45 * k, 27 * k)
    return -max(tw / 2, 9 * k), max(tw / 2, 18.5 * k), -2.6 * k, 5.0 * k


def tag_rect(pt, bb, rot):
    x0, x1, y0, y1 = bb
    return sbox(pt[0] + x0, pt[1] + y0, pt[0] + x1, pt[1] + y1) if not rot else sbox(pt[0] - y1, pt[1] + x0, pt[0] - y0, pt[1] + x1)


def place_tag(pg, obst, room, k, rot):
    """หาจุดวางป้ายห้องไม่ให้ทับผนัง/เสา/วงเปิดประตู/ป้ายอื่น (Earth 4 ธ.ค. 2569: ตัวหนังสือห้ามซ้อน)
    ลำดับ: ป้ายเต็มในห้อง → ป้ายย่อ (ไม่มีชื่อ/ฝ้า) ในห้อง → ป้ายเต็มรอบห้อง 1 ม. · คืน (จุด, ย่อ?) หรือ (None, False)"""
    from shapely.geometry import Point
    inner = pg.buffer(-0.03); obs = obst.buffer(1.5 * k)   # เว้นห่างเส้น 1.5 มม.
    c = pg.representative_point() if not rot else Point(pg.centroid.x, pg.centroid.y)
    bx0, by0, bx1, by1 = pg.bounds; st = 0.05
    def grid(m):
        xs = [bx0 - m + i * st for i in range(int((bx1 - bx0 + 2 * m) / st) + 1)]; ys = [by0 - m + j * st for j in range(int((by1 - by0 + 2 * m) / st) + 1)]
        return sorted(((x, y) for x in xs for y in ys), key=lambda q: (q[0] - c.x) ** 2 + (q[1] - c.y) ** 2)
    for compact, margin, inside in ((False, 0, True), (True, 0, True), (False, 1.0, False)):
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


def draw_plan(doc, m, scale=None, sheet_no='A.2.01', title='แปลนพื้น'):
    msp = doc.modelspace(); P = Plan(m)
    x0, y0, x1, y1 = P.extent()
    # มาตราส่วน: ใหญ่สุดที่พอ (เผื่อมิติ/หัวกริด 30 มม. รอบ + ชื่อรูป 20 มม. + แถบล่าง)
    if scale is None:
        for s in SCALES:
            k = s / 1000; need_w = (x1 - x0) + 47 * k; need_h = (y1 - y0) + (37 + 24) * k   # ซ้าย: มิติ+หัวกริด · บน: มิติ+หัวกริด · ล่าง: ชื่อรูป
            if need_w <= FRAME_W * s / 100 - 2 * 8 * k and need_h <= (FRAME_H - STRIP_H) * s / 100 - 2 * 6 * k: scale = s; break
        scale = scale or 100
    k = scale / 1000                       # มม.บนกระดาษ → ม.
    dimname = setup(doc, scale); ts = f'1-{scale}'; th = TXT_MM * k
    T = lambda txt, at, h=th, layer='A-ANNO-TEXT', align='MIDDLE_CENTER', style=ts, rot=0: msp.add_text(txt, height=h, rotation=rot, dxfattribs={'layer': layer, 'style': style}).set_placement(at, align=ezdxf.enums.TextEntityAlignment[align])

    # --- กริด + หัวกริด (บน/ซ้าย) ---
    gx0, gx1 = P.gx[0]['coord'], P.gx[-1]['coord']; gy0, gy1 = P.gy[0]['coord'], P.gy[-1]['coord']
    ext = 26 * k; r = 4.5 * k
    for g in P.gx:
        c = g['coord']; msp.add_line((c, y0 - 6 * k), (c, y1 + ext), dxfattribs={'layer': 'A-GRID'})
        msp.add_circle((c, y1 + ext + r), r, dxfattribs={'layer': 'A-GRID-IDEN'}); T(g['name'], (c, y1 + ext + r), h=3 * k, layer='A-GRID-IDEN')
    for g in P.gy:
        c = g['coord']; msp.add_line((x0 - ext, c), (x1 + 6 * k, c), dxfattribs={'layer': 'A-GRID'})
        msp.add_circle((x0 - ext - r, c), r, dxfattribs={'layer': 'A-GRID-IDEN'}); T(g['name'], (x0 - ext - r, c), h=3 * k, layer='A-GRID-IDEN')

    # --- มิติ: แถวใน = ขอบอาคาร/กริด · แถวนอก = กริดแรก–กริดสุดท้าย (บน + ซ้าย) ---
    def chain(pts, base, horiz):
        pts = sorted(set(round(p, 4) for p in pts))
        for a, b in zip(pts, pts[1:]):
            if b - a < 1e-3: continue
            if horiz: msp.add_linear_dim(base=(a, base), p1=(a, base), p2=(b, base), dimstyle=dimname, dxfattribs={'layer': 'A-ANNO-DIMS'}).render()
            else: msp.add_linear_dim(base=(base, a), p1=(base, a), p2=(base, b), angle=90, dimstyle=dimname, dxfattribs={'layer': 'A-ANNO-DIMS'}).render()
    chain([x0] + [g['coord'] for g in P.gx] + [x1], y1 + 8 * k, True); chain([gx0, gx1], y1 + 15 * k, True)
    chain([y0] + [g['coord'] for g in P.gy] + [y1], x0 - 8 * k, False); chain([gy0, gy1], x0 - 15 * k, False)

    # --- ผนัง: ตัด (เส้นหนา + แรเงา) / ต่ำกว่าระนาบตัด (เส้นเห็น) ---
    cut, low, holes, ops = P.walls()
    cols = P.columns(); colu = unary_union([b for _, b in cols]) if cols else None
    wall = unary_union([p for _, p in cut])
    if holes is not None: wall = wall.difference(holes)
    if colu is not None: wall = wall.difference(colu)
    hatchable = unary_union([p for w, p in cut if w['kind'] in ('brick_mon', 'block', 'brick')])
    if holes is not None: hatchable = hatchable.difference(holes)
    if colu is not None: hatchable = hatchable.difference(colu)
    def polys(g): return [g] if g.geom_type == 'Polygon' else [q for q in getattr(g, 'geoms', []) if q.geom_type == 'Polygon']
    for pg in polys(wall):
        msp.add_lwpolyline(list(pg.exterior.coords), close=True, dxfattribs={'layer': 'A-WALL'})
        for ring in pg.interiors: msp.add_lwpolyline(list(ring.coords), close=True, dxfattribs={'layer': 'A-WALL'})
    for pg in polys(hatchable):
        h = msp.add_hatch(dxfattribs={'layer': 'A-WALL-HATC'}); h.set_pattern_fill('ANSI31', scale=0.75 * k / 3.175)   # แรเงาถี่ 0.75 มม. บนกระดาษ (ตามแบบ ท12)
        h.paths.add_polyline_path(list(pg.exterior.coords), is_closed=True)
        for ring in pg.interiors: h.paths.add_polyline_path(list(ring.coords), is_closed=True)
    lowu = unary_union([p for _, p in low])
    if not lowu.is_empty:
        lowu = lowu.difference(wall)
        for pg in polys(lowu): msp.add_lwpolyline(list(pg.exterior.coords), close=True, dxfattribs={'layer': 'A-ELEV'})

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
    obst = unary_union([wall, lowu if not lowu.is_empty else wall] + ([colu] if colu is not None else []) + swings)
    for f in sorted(P.floors(), key=lambda f: Polygon(f['polygon']).area):   # ห้องเล็กเลือกที่วางป้ายก่อน
        room = f.get('room') or ''
        if '(' in room: continue              # โซนย่อย (ห้องส้วม) ไม่ติดป้าย — แบบต้นฉบับไม่ติด
        pg = Polygon(f['polygon'])
        if pg.area < 0.8: continue
        pt = pg.representative_point(); key = (room, round(pt.x), round(pt.y))
        if key in seen: continue
        seen.add(key)
        x_0, y_0, x_1, y_1 = pg.bounds; rot = 90 if (y_1 - y_0) > 1.8 * (x_1 - x_0) else 0   # ห้องแคบแนวตั้ง: ป้ายหมุน 90°
        q, compact = place_tag(pg, obst, room, k, rot); pt = q or pt
        obst = obst.union(tag_rect((pt.x, pt.y), tag_box(room, k, compact), rot))   # ป้ายที่วางแล้วเป็นสิ่งกีดขวางของป้ายถัดไป
        loc = (lambda dx, dy: (pt.x + dx, pt.y + dy)) if not rot else (lambda dx, dy: (pt.x - dy, pt.y + dx))
        if not compact: T(room, loc(0, 3.2 * k), h=2.5 * k, rot=rot)
        code = codes.get(f['spec'], ''); lev = f"{'+' if f.get('z', 0) >= 0 else ''}{f.get('z', 0):.2f}"
        bw = 6 * k; bx = -9 * k
        msp.add_lwpolyline([loc(bx, -2.2 * k), loc(bx + bw, -2.2 * k), loc(bx + bw, 0.8 * k), loc(bx, 0.8 * k)], close=True, dxfattribs={'layer': 'A-ANNO-SYMB'})
        T(code, loc(bx + bw / 2, -0.7 * k), h=2 * k, rot=rot); T(lev, loc(bx + bw + 6.5 * k, -0.7 * k), h=2 * k, layer='A-ANNO-LEVL', rot=rot)
        if not compact:
            cc = ceil_code(pt); msp.add_ellipse(loc(bx + bw + 15 * k, -0.7 * k), major_axis=(3.2 * k, 0) if not rot else (0, 3.2 * k), ratio=0.5, dxfattribs={'layer': 'A-ANNO-SYMB'})
            T(cc, loc(bx + bw + 15 * k, -0.7 * k), h=1.8 * k, rot=rot)

    # --- ชื่อรูป ---
    tx, ty = (x0 + x1) / 2, y0 - 16 * k
    T(title, (tx, ty), h=5 * k, layer='A-ANNO-TITL', style='HEAD'); msp.add_line((tx - 30 * k, ty - 3.2 * k), (tx + 30 * k, ty - 3.2 * k), dxfattribs={'layer': 'A-ANNO-TITL'})
    T(f'มาตราส่วน  1 : {scale}', (tx, ty - 6 * k), h=2.5 * k, layer='A-ANNO-TITL')

    # --- กรอบ A3: วางให้รูปอยู่กลางพื้นที่เหนือแถบล่าง ---
    s = scale / 100; FW, FH, SH = FRAME_W * s, FRAME_H * s, STRIP_H * s
    gx_min, gx_max = x0 - ext - 2 * r - 6 * k, x1 + 6 * k; gy_min, gy_max = ty - 9 * k, y1 + ext + 2 * r
    ox = (gx_min + gx_max) / 2 - FW / 2; oy = (gy_min + gy_max) / 2 - (FH + SH) / 2
    msp.add_blockref('UD-A3-FRAME', (ox, oy), dxfattribs={'xscale': s, 'yscale': s, 'layer': 'FLAME3'})
    msp.add_blockref('UD-A3-PLOT', (ox, oy), dxfattribs={'xscale': s, 'yscale': s, 'layer': 'DEFPOINTS'})
    sh = (m.get('drawing') or {}).get('sheet') or m.get('meta', {}).get('sheet') or {}
    FT = lambda txt, at, h, style='HEAD', align='LEFT': T(txt, (ox + at[0] * s, oy + at[1] * s), h=h * s, layer='FLAME3', style=style, align=align)
    proj = sh.get('project') or []
    for line, y in zip(proj, PROJECT_CENTER[1]): FT(line, (PROJECT_CENTER[0], y), 0.18, style='HEAD', align='MIDDLE_CENTER')
    for role, pts in SLOTS.items():
        for name, at in zip(sh.get('signers', {}).get(role, []) or [], pts): FT(name, at, 0.175)
    FT(sheet_no, SHEETNO_AT, 0.22, align='MIDDLE_CENTER')
    return dict(scale=scale, frame=(ox, oy, FW, FH), cut=P.cut, openings=len(ops), cols=len(cols), walls_cut=len(cut))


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

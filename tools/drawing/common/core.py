"""แกนกลางเขียนแบบ: มาตรฐานชั้น/สไตล์ · รูปทรงแปลนจากโมเดล (Plan) · ข้อมูลกลาง Ctx · ตัวช่วยข้อความ/บล็อก"""
import os, re, json, math
import ezdxf
from ezdxf.math import Vec2
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEMPLATE = os.path.join(HERE, 'ud_a3_template.dxf')

# ---------- มาตรฐาน ----------
LAYERS = {   # ชื่อ: (สี, ชนิดเส้น) — สีเลือกให้พิมพ์ด้วย UDM A2R.ctb (A3 · Earth 4 ธ.ค. 2569) ได้น้ำหนักเส้นตามแบบ ท12 ฉบับจริง
    # A2R: 1 = 0.13 · 2 = 0.20 · 3 = 0.35 · 4 = 0.45 · 5 = 0.50 · 6 = 0.65 · 7 = 0.25 · 8 = 0.15 เทา · 9 = 0.13 เทา
    'A-GRID': (8, 'CENTER2'), 'A-GRID-IDEN': (7, 'Continuous'), 'A-WALL': (2, 'Continuous'), 'A-WALL-HATC': (8, 'Continuous'),
    'A-COLS': (5, 'Continuous'), 'A-COLS-TIE': (7, 'Continuous'), 'A-DOOR': (2, 'Continuous'), 'A-FLOR': (8, 'Continuous'), 'A-ELEV': (8, 'Continuous'),
    'A-STRS': (3, 'Continuous'), 'A-ROOF': (1, 'Continuous'), 'A-CLNG': (8, 'Continuous'), 'A-FIXT': (1, 'Continuous'),
    'A-HIDN': (8, 'HIDDEN'), 'A-PATT': (8, 'Continuous'),
    'A-ANNO-TEXT': (7, 'Continuous'), 'A-ANNO-SPEC': (1, 'Continuous'), 'A-ANNO-DIMS': (1, 'Continuous'), 'A-ANNO-LEVL': (2, 'Continuous'),
    'A-ANNO-SYMB': (1, 'Continuous'), 'A-ANNO-SECT': (3, 'PHANTOM'), 'A-ANNO-TITL': (3, 'Continuous'), 'A-ANNO-TABL': (1, 'Continuous'),
    'FLAME3': (7, 'Continuous'), 'DEFPOINTS': (7, 'Continuous'),
    # เพิ่ม 6 ธ.ค. 2569 (แยกโมดูล · สีตามต้นฉบับ ท12 · Earth อนุมัติ): wipeout ใต้เสาเอ็น/ป้ายผนัง (Wall-H 250) · ลายกระเบื้อง/ทรายล้าง (hatch foor 252)
    # รางตื้นหน้าห้องส้วม (สี 1) · วงหมุนรถเข็น/แผงเหล็กกล่อง 45° (ชั้น 8 · ชิ้นแผง สี 15 ตาม P1) · ป้ายประตู (SYMB_DOO 7 วงกลมสี 9)
    'A-WALL-MASK': (250, 'Continuous'), 'A-FLOR-PATT': (252, 'Continuous'), 'A-DRAN': (1, 'Continuous'), 'A-ACCS': (8, 'Continuous'),
    'A-ANNO-DOOR': (7, 'Continuous'), 'A-GLAZ': (8, 'Continuous'),
    # รูปด้าน (ก้อน 4 · 9 ธ.ค. 2569 · สีตามต้นฉบับ ท12 A.3.xx): ผนัง/พื้น สี 2 (0.20) · หลังคา เชิงชาย ครอบ โครงเหล็ก สี 15 (0.18 เทาเข้ม) · พื้นดิน สี 5 (0.50)
    'A-ELEV-WALL': (2, 'Continuous'), 'A-ELEV-ROOF': (15, 'Continuous'), 'A-ELEV-STEL': (15, 'Continuous'), 'A-ELEV-GRND': (5, 'Continuous'),   # A-GLAZ = บล็อกแก้ว (ชิ้นสี 15/8 ตามต้นฉบับ A_DW_line)
    # รูปด้าน ก้อน 4b (10 ธ.ค. 2569 · Earth อนุมัติ): ลายผิว 252 · กากบาทช่องโล่ง HIDDEN3 สี 8 · สุขภัณฑ์ 146 · ประตู/กระจกเงา 15 · ป้าย 7
    # (ชิ้นในแต่ละเลเยอร์ใส่สีรายชิ้นตามต้นฉบับได้ เช่น กรอบกระจกเงา 146/250)
    'A-SECT-CUT': (1, 'Continuous'), 'A-SECT-HATC': (252, 'Continuous'), 'A-SECT-BGND': (8, 'HIDDEN'),   # รูปตัด ก้อน 5: หน้าตัด (ต้นฉบับ ท12 wall3/Floor_line สี 1) · แรเงาหน้าตัด · ของใต้ดินที่ไม่ถูกตัด (เส้นประ)
    'A-ELEV-PATT': (252, 'Continuous'), 'A-ELEV-OPEN': (8, 'HIDDEN3'), 'A-ELEV-FIXT': (146, 'Continuous'), 'A-ELEV-DOOR': (15, 'Continuous'),
    'A-ELEV-SIGN': (1, 'Continuous'),            # ป้ายสัญลักษณ์ห้องน้ำ สี 1 (0.13) ตามต้นฉบับ (เลเยอร์ DIM) — Earth 10 ธ.ค. 2569 ภาพ 7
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
PROJECT_CENTER = (8.205, [1.24, 0.685])   # ชื่อโครงการ 2 บรรทัด จัดกลาง
SHEETNO_AT = (39.584, 1.584)                 # ช่องแผ่นที่ (มุมขวาล่าง)


def setup(doc, scale):
    if 'PHANTOM' in doc.linetypes and next((t.value for t in doc.linetypes.get('PHANTOM').pattern_tags.tags if t.code == 40), 0) != 2.5:
        try: doc.linetypes.remove('PHANTOM')
        except Exception: pass
    if 'PHANTOM' not in doc.linetypes:   # ตามต้นฉบับ ท12 (ยาว 2.5 · ใช้ ltscale = มาตราส่วน/100 บนเส้น) — ก้อน 2c
        doc.linetypes.add('PHANTOM', pattern=[2.5, 1.25, -0.25, 0.25, -0.25, 0.25, -0.25], description='Phantom ______  __  __  ______')
    for n, (c, lt) in LAYERS.items():
        if lt not in doc.linetypes:
            try: doc.linetypes.add(lt, pattern={'CENTER2': [0.75, 0.5, -0.125, 0.0625, -0.125], 'HIDDEN': [0.375, 0.25, -0.125], 'PHANTOM': [1.25, 0.625, -0.125, 0.125, -0.125, 0.125, -0.125],
                                                      'HIDDEN3': [0.1875, 0.125, -0.0625]}.get(lt, [0.0]))
            except Exception: lt = 'Continuous'
        if n in doc.layers: doc.layers.get(n).dxf.color = c
        else: doc.layers.add(n, color=c, linetype=lt)
    if 'HIDDEN3' not in doc.linetypes: doc.linetypes.add('HIDDEN3', pattern=[0.1875, 0.125, -0.0625], description='Hidden (.5x) __ __ __')   # วงเปิดประตู (ต้นฉบับ ท12)
    if 'HIDDEN2' not in doc.linetypes: doc.linetypes.add('HIDDEN2', pattern=[0.1875, 0.125, -0.0625], description='Hidden (.5x) _ _ _ _')   # กากบาทช่องลม (ต้นฉบับ ท12 Floor_line)
    for s, h in ((10, 0.02), (20, 0.04), (25, 0.05), (50, 0.10), (75, 0.15), (100, 0.20)):   # สไตล์ตัวอักษรตามมาตราส่วน (cordia.shx · 2 มม.) · 1:25 แบบขยาย (ก้อน 6b) · 1:10 รูปตัดทางลาด (6f) · 1:20 แบบขยายฐานราก S.3.01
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
        if 'CENTER2' in doc.linetypes: ds.dxf.dimltex1 = 'CENTER2'; ds.dxf.dimltex2 = 'CENTER2'   # เส้นช่วยตามต้นฉบับ ท12 (1-50CA)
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
FIXT_SKIP = {'faucet', 'spray'}       # ก๊อก/สายชำระ: เขียนเมื่อมีบล็อก (ต้นฉบับ ท12 · _claude_kb) · คลังฟรีไม่มี → ไม่เขียน
LEGEND_MM = 78                        # ความกว้างคอลัมน์ตารางรายการวัสดุ ด้านขวาแผ่น (มม. บนกระดาษ)
EXT_MM = 32.7                         # หัวกริดห่างขอบอาคาร (ต้นฉบับ ท12 · มิติด้านบน 5 แถว 10.8–26.8 มม.)
SEC_MM = 11                           # แถววงกลมแนวตัด นอกหัวกริด
INNER = (0.142, 2.21, 40.218, 27.44)  # พื้นที่เขียนในกรอบ A3 (ซ้าย ล่าง=ขอบบนแถบรายละเอียด ขวา บน) ที่สเกลบล็อก 1


def load_lib(doc, base, folder=HERE):
    """นำเข้าบล็อกจาก <folder>/<base>.dxf + <base>.json (คลังสไตล์ ท12 · make_t12style.py) · คืน meta หรือ {}"""
    path = os.path.join(folder, base + '.dxf'); meta = os.path.join(folder, base + '.json')
    if not os.path.exists(path): return {}
    info = json.load(open(meta, encoding='utf-8'))
    need = [b for b in info if b not in doc.blocks]
    if need:
        from ezdxf.addons import Importer
        src = ezdxf.readfile(path)
        imp = Importer(src, doc); imp.import_blocks(need); imp.finalize()
        for b in need:   # Importer ทิ้ง WIPEOUT — ใส่คืนไว้ก่อนเส้นอื่น (บังของข้างใต้ เช่นแรเงาผนังใต้ป้ายผนัง · ก้อนป้าย 6 ธ.ค. 2569)
            wos = [e for e in src.blocks.get(b) if e.dxftype() == 'WIPEOUT'] if b in src.blocks else []
            blk = doc.blocks.get(b)
            if not wos or blk is None or any(e.dxftype() == 'WIPEOUT' for e in blk): continue
            rest = list(blk)
            for e in rest: blk.unlink_entity(e)
            for w in wos:
                n = blk.add_wipeout([(v.x, v.y) for v in w.boundary_path_wcs()])
                n.dxf.layer = w.dxf.layer; n.dxf.color = w.dxf.get('color', 256)
            for e in rest: blk.add_entity(e)
    return info


def sym_lib(doc):
    """บล็อกสัญลักษณ์ ud_symbols.dxf (แนวตัด ทิศรูปด้าน ป้ายห้อง ป้ายผนัง จากต้นฉบับ ท12) — ก้อน 2c"""
    return load_lib(doc, 'ud_symbols')


def add_attr(msp, ins, tag, text, at, h, color=7, rot=0, align='MIDDLE_CENTER'):
    """ATTRIB ตั้งตรง (หมุน rot) ที่พิกัดโลก — ใช้กับบล็อกที่หมุน แต่ตัวอักษรต้องอ่านตรง (ตามแบบ ท12)"""
    a = ins.add_attrib(tag, text, at, dxfattribs={'height': h, 'style': 'Cordia', 'color': color, 'rotation': rot, 'layer': ins.dxf.layer})
    a.set_placement(at, align=ezdxf.enums.TextEntityAlignment[align])
    return a


def counter_area(m):
    """พื้นที่แผ่นเคาน์เตอร์ (มองจากบน บังทุกอย่างที่ต่ำกว่า: ผนังเตี้ย ตะแกรงพื้น)"""
    from shapely.geometry import Polygon as _Pg
    g = [sbox(*r_) for c in m.get('finishes', []) if c.get('kind') == 'counter' for r_ in c.get('rects', [])]
    g += [_Pg(c['polygon']) for c in m.get('finishes', []) if c.get('kind') == 'counter' and c.get('polygon')]
    return unary_union(g) if g else _Pg()


def Point_(x, y):
    from shapely.geometry import Point
    return Point(x, y)


def polys(g): return [g] if g.geom_type == 'Polygon' else [q for q in getattr(g, 'geoms', []) if q.geom_type == 'Polygon']


LINE_PITCH = 2.6   # ระยะบรรทัดข้อความหลายบรรทัด / ความสูงตัวอักษร (Earth 21 ธ.ค. 2569: "ซ้อนกัน" ที่ 1.7–2.1h · cordia.shx มีสระบน-ล่าง
                   # · ค่าวัดจาก A.0.01 ต้นฉบับ ท12) — ใช้ทุกแผ่น: ป้ายลูกศรชี้ หมายเหตุ ข้อความซ้อนบรรทัด (ไม่รวมชื่อรูป/มาตราส่วน หัวแนวตัด คู่ระดับ)


def text_w(t, h):
    """ความกว้างข้อความ cordia.shx (width factor 1) — ตารางความกว้างจริงจากไฟล์ shx (plan/shx_metrics · 8 ธ.ค. 2569)
    สระบน/ล่าง วรรณยุกต์กว้าง 0 · ตัวที่ไม่มีในตาราง 0.8 h · ข้อความ wf ≠ 1 ให้ส่ง h × wf"""
    from .shx_metrics import ADV
    return sum(ADV.get(ord(ch) if ch != '\x00' else 32, 0.8) for ch in t) * h


THAI_MARKS = set('\u0e31\u0e34\u0e35\u0e36\u0e37\u0e38\u0e39\u0e3a\u0e47\u0e48\u0e49\u0e4a\u0e4b\u0e4c\u0e4d\u0e4e\u0e33')   # สระบน/ล่าง ำ/ล่าง วรรณยุกต์ — ห้ามขึ้นบรรทัดใหม่ก่อน


def wrap(t, h, width):
    """ตัดบรรทัดที่ช่องว่าง · ตัวเลขกับหน่วยตามหลัง (6 มม. · @0.05 ม.) ไม่แยกบรรทัด (ผู้ตรวจแยก 8 ธ.ค. 2569)"""
    t = re.sub(r'(\d) (?=(?:ม|มม|ซม|ตร\.ม)\.?(?:\s|$))', '\\1\x00', t)
    return [l.replace('\x00', ' ') for l in _wrap(t, h, width)]


def _wrap(t, h, width):
    lines, cur = [], ''
    for tok in re.split(r'([ \t\n]+)', t):
        if text_w(cur + tok, h) <= width or not cur.strip(): cur += tok
        else: lines.append(cur.strip()); cur = tok.lstrip()
        while text_w(cur, h) > width:            # คำยาวไม่มีช่องว่าง: ตัดตามตัวอักษร (ไม่แยกสระ/วรรณยุกต์ออกจากพยัญชนะ)
            i = len(cur)
            while i > 1 and text_w(cur[:i], h) > width: i -= 1
            while i > 1 and cur[i] in THAI_MARKS: i -= 1
            lines.append(cur[:i]); cur = cur[i:]
    if cur.strip(): lines.append(cur.strip())
    return lines



class Ctx:
    """ข้อมูลกลางที่ทุกโมดูลใช้ร่วมกัน (M6 แยกโมดูล · 6 ธ.ค. 2569)
    - อ่าน: doc msp m P scale k T (ฟังก์ชันเขียนข้อความ) x0 y0 x1 y1 (ขอบอาคาร) ext r (หัวกริด)
    - รูปทรงที่โมดูลก่อนหน้าสร้าง: cut low holes ops cols colu wall hatchable lowu swings fx_geo tc_geo
    - obst = สิ่งกีดขวางสะสม (โมดูลวาดแล้ว union เพิ่ม ให้โมดูลถัดไปหลบ) · info = ผลสรุปส่งออก"""
    def __init__(self, doc, m, scale, extent=None):
        self.doc, self.m, self.scale = doc, m, scale
        self.msp = doc.modelspace(); self.P = Plan(m)
        self.k = k = scale / 1000
        self.dimname = setup(doc, scale); ts = f'1-{scale}'; th = TXT_MM * k; msp = self.msp
        self.T = lambda txt, at, h=th, layer='A-ANNO-TEXT', align='MIDDLE_CENTER', style=ts, rot=0: msp.add_text(txt, height=h, rotation=rot, dxfattribs={'layer': layer, 'style': style}).set_placement(at, align=ezdxf.enums.TextEntityAlignment[align])
        self.x0, self.y0, self.x1, self.y1 = extent or self.P.extent()   # แปลนหลังคา: ขอบหลังคา (roof/)
        self.ext = EXT_MM * k; self.r = 4.5 * k
        self.secs = (m.get('drawing') or {}).get('sections') or []
        self.obst = Polygon(); self.info = {}

    def L(self, pts, layer, close=False, **at):
        return self.msp.add_lwpolyline([tuple(p) for p in pts], close=close, dxfattribs={'layer': layer, **at})


def pick_scale(P):
    """มาตราส่วนใหญ่สุดที่พอ A3 (เผื่อมิติ/หัวกริด 30 มม. รอบ + ชื่อรูป + แถบล่าง) — คอลัมน์ขวา = ตาราง"""
    x0, y0, x1, y1 = P.extent()
    for s in SCALES:
        k = s / 1000; need_w = (x1 - x0) + (EXT_MM + 4.5 + 6 + 5.5 + 2 + 10) * k
        need_h = (y1 - y0) + (EXT_MM + 4.5 + 6 + 5.5 + 2 + 20) * k
        if need_w <= (INNER[2] - INNER[0]) * s / 100 - LEGEND_MM * k - 2 * k and need_h <= (INNER[3] - INNER[1]) * s / 100 - 2 * 4 * k: return s
    return 100


def wipeout(msp, pts, layer):
    """WIPEOUT บนเลเยอร์ที่กำหนด (ezdxf add_wipeout ไม่รับ layer ใน dxfattribs — ตั้งทีหลัง)"""
    w = msp.add_wipeout([tuple(p)[:2] for p in pts]); w.dxf.layer = layer
    return w

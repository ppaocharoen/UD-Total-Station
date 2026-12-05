"""ทดสอบเขียนแบบ M6 ก้อน 1–2a (แปลนพื้น ท12): มาตราส่วน เลเยอร์ จำนวนชิ้น กรอบ/ชื่อผู้ลงนาม + plot PDF ได้"""
import collections, os, sys, json, tempfile, subprocess
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = os.path.join(R, 'tools', 'drawing')
sys.path.insert(0, D)
import ezdxf, drawdxf
fails = 0
def check(name, ok, info=''):
    global fails
    if not ok: fails += 1; print('FAIL', name, info)
m = json.load(open(os.path.join(R, 'examples/t12/t12.bm.json'), encoding='utf-8'))
doc = ezdxf.readfile(drawdxf.TEMPLATE); info = drawdxf.draw_plan(doc, m)
msp = doc.modelspace()
check('ท12 เลือก 1:50 (ไม่เล็กกว่า 1:100 ใหญ่สุดที่พอ A3)', info['scale'] == 50, info)
check('ระนาบตัด = พื้น +0.20 + 1.00', abs(info['cut'] - 1.2) < 1e-9, info)
arcs = [e for e in msp.query('ARC[layer=="A-DOOR"]')]
check('ประตูบานเปิด DR1 8 บาน มีวงเปิด', len(arcs) == 8, len(arcs))
a1 = min(arcs, key=lambda a: a.dxf.center.x)   # F-1 path x 2.2→3.0 · บานพับขวา (ปลาย path) เปิดเข้าห้องส้วม (+y) — Earth 4 ธ.ค.
check('ห้องส้วม บานพับขวา เปิดเข้า', abs(a1.dxf.center.x - 3.0) < 0.05 and a1.dxf.center.y > 4.15, (a1.dxf.center, a1.dxf.start_angle, a1.dxf.end_angle))
from shapely.geometry import box as _b
P = drawdxf.Plan(m); cut, low, holes, ops = P.walls()
from shapely.ops import unary_union as _u
wl = _u([p for _, p in cut]).difference(holes) if holes is not None else _u([p for _, p in cut])
tags = [e for e in msp.query('TEXT[layer=="A-ANNO-TEXT"]') if e.dxf.height > 0.12]
hit = [e.dxf.text for e in tags if wl.contains(__import__('shapely.geometry', fromlist=['Point']).Point(e.dxf.insert.x, e.dxf.insert.y))]
check('ชื่อห้องไม่ทับผนัง', not hit, hit)
# ตัวหนังสือห้ามซ้อนกัน (Earth 4 ธ.ค. 2569): กรอบข้อความบนแปลน (ไม่รวมกรอบแผ่น/มิติ) ต้องไม่ทับกันเอง และไม่ทับผนังตัด
from ezdxf import bbox as _bb
rects = []
for e in msp.query('TEXT'):
    if e.dxf.layer in ('FLAME3',) or e.dxf.layer.startswith('A-GRID'): continue
    b = _bb.extents([e]); rects.append((e.dxf.text, _b(b.extmin.x + 0.005, b.extmin.y + 0.005, b.extmax.x - 0.005, b.extmax.y - 0.005)))
over = [(a[0], c[0]) for i, a in enumerate(rects) for c in rects[i + 1:] if a[1].intersects(c[1])]
check('ข้อความบนแปลนไม่ซ้อนกัน', not over, over[:6])
onwall = [t for t, r in rects if r.intersects(wl)]
check('ข้อความไม่ทับผนังตัด', not onwall, onwall)
fr = list(msp.query('INSERT[name=="UD-A3-FRAME"]'))
check('กรอบ A3 1 แผ่น สเกล 0.5', len(fr) == 1 and abs(fr[0].dxf.xscale - 0.5) < 1e-9)
txt = [e.dxf.text for e in msp.query('TEXT')]
check('ชื่อผู้ลงนาม + เลขแผ่น + ชื่อรูป', 'นายพชรพล เผ่าเจริญ' in txt and 'A.2.01' in txt and 'แปลนพื้น' in txt and 'มาตราส่วน  1 : 50' in txt)
check('ป้ายห้องรหัสพื้นตามแบบ F1/F2/F3', {'F1', 'F2', 'F3'} <= set(txt))
lay = {e.dxf.layer for e in msp}
check('ใช้เฉพาะเลเยอร์มาตรฐาน', lay <= set(drawdxf.LAYERS), lay - set(drawdxf.LAYERS))
for g in m['grids']: check(f'หัวกริด {g["name"]}', g['name'] in txt)

# --- ก้อน 2a (Earth 5 ธ.ค. 2569): สุขภัณฑ์ · ป้ายวัสดุผนัง · ตารางรายการวัสดุ ---
check('สุขภัณฑ์ในแปลน 31 ชิ้น (ไม่รวมก๊อก/สายชำระ · ตะแกรงพื้นใต้เคาน์เตอร์ 4 ถูกบัง)', info['fixtures'] == 31 and len(info['under_counter']) == 4, (info['fixtures'], info['under_counter']))
_ctr = drawdxf.counter_area(m).buffer(-0.02)
_low = [e for e in msp.query('LWPOLYLINE[layer=="A-ELEV"]') if _ctr.contains(drawdxf.Polygon([p[:2] for p in e.get_points()]).centroid)] if not _ctr.is_empty else []
check('ไม่มีเส้นผนังเตี้ยใต้แผ่นเคาน์เตอร์', not _low, len(_low))
check('เคาน์เตอร์ 4 · ราวจับ 5 เส้น', info['counters'] == 4 and info['grab_bars'] == 5, (info['counters'], info['grab_bars']))
tc = info['turning_circles']
check('วงหมุนรถเข็น Ø1.50 ห้องคนพิการ 1 วง', len(tc) == 1 and len(list(msp.query('CIRCLE[layer=="A-FIXT"]'))) == 1, tc)
check('ป้ายวัสดุผนังครบทุกผิวที่เห็น (หาที่ไม่ได้ 0) · 65–80 ป้าย', 65 <= info['wall_tags'] <= 80 and not info['tag_miss'], (info['wall_tags'], info['tag_miss']))
hid = info['tag_hidden']
check('ผนังเตี้ยใต้เคาน์เตอร์ไม่ติดป้าย 12 ด้าน', sum(1 for t in hid if t.startswith('KW-')) == 12, hid)
check('ฐานก่อใต้บล็อกช่องลม/แผงเหล็ก ไม่ติดป้าย (W-A1B W-A2B)', {t.split(':')[0] for t in hid if '(ฐาน)' in t} == {'W-A1B', 'W-A2B'}, hid)
txt5 = [e for e in msp.query('TEXT[layer=="A-ANNO-TEXT"]') if e.dxf.text == '5']
check('บล็อกแก้ว 2 ช่องติดกันผนังกริด 4 = ป้าย 5 อันเดียว', len(txt5) == 1, len(txt5))
txt7 = [e for e in msp.query('TEXT[layer=="A-ANNO-TEXT"]') if e.dxf.text == '7']
check('ระแนง 7 เหนือระนาบตัด: เส้นประ A-HIDN อย่างเดียว ไม่ติดป้าย (Earth 6 ธ.ค. รอบ 6)', len(txt7) == 0 and len(list(msp.query('LINE[layer=="A-HIDN"]'))) >= 1, len(txt7))
from ezdxf.math import Vec2
_tri_c = [Vec2(*list(e.get_points())[0][:2]) for e in msp.query('LWPOLYLINE[layer=="A-ANNO-SYMB"]') if len(e) == 3]
check('ห้องส้วม 8 ห้อง ผนังหลังมีป้าย 2 ทุกห้อง', all(any(abs(p.y - 5.73) < 0.08 and x0 < p.x < x0 + 1.1 for p in _tri_c) for x0 in (2.05, 3.15, 4.25, 5.35, 6.45, 7.55, 8.65, 9.75)))
from ezdxf.math import Vec2
tris = [e for e in msp.query('LWPOLYLINE[layer=="A-ANNO-SYMB"]') if len(e) == 3]
from shapely.geometry import LineString as _LS, Point as _P
from shapely.ops import unary_union as _uu
_wl = _uu([_LS(w['path']) for w in m['walls'] if len(w.get('path') or []) > 1 and not w['id'].startswith('KW-')])   # KW = ผนังเตี้ยใต้เคาน์เตอร์ (ไม่วาด)
def apex_in(e):
    pts = [Vec2(p[:2]) for p in e.get_points()]; ap = pts[0]; bc = (pts[1] + pts[2]) / 2
    return _wl.distance(_P(ap.x, ap.y)) < _wl.distance(_P(bc.x, bc.y))
_xmax = max(q[0] for w in m['walls'] if w.get('path') for q in w['path']) + 0.6
tris = [e for e in tris if _wl.distance(_P(*list(e.get_points())[0][:2])) < 1.0 and list(e.get_points())[0][0] < _xmax]   # ตัดสามเหลี่ยมในตารางรายการวัสดุ
check('สามเหลี่ยมป้ายผนัง ยอดชี้เข้าผนัง (ยอดใกล้ผนังกว่าฐาน) ทุกป้าย', all(apex_in(e) for e in tris) and len(tris) == info['wall_tags'], (len(tris), info['wall_tags']))
_dr = drawdxf  # ยอดต้องแตะผิวผนังที่วาด (ห่าง ≤ 2 มม.)
check('ยอดสามเหลี่ยมชี้ถึงผนังจริง (ห่างแนวผนังไม่เกิน ครึ่งหนา + 1 + 5 มม. บนกระดาษ)', all(_wl.distance(_P(*list(e.get_points())[0][:2])) <= 0.11 + 0.26 for e in tris))
ins = collections.Counter(e.dxf.name for e in msp.query('INSERT[layer=="A-FIXT"]'))
check('สุขภัณฑ์ใช้บล็อกคลัง ud_fixtures (WC 9 UR 6 อ่างเคาน์เตอร์ 10 อ่างแขวน 1)', ins == {'UD-FX-WC': 9, 'UD-FX-UR': 6, 'UD-FX-LAV-CT': 10, 'UD-FX-LAV-WH': 1}, ins)
tagn = {e.dxf.text for e in msp.query('TEXT[layer=="A-ANNO-TEXT"]') if len(e.dxf.text) == 1}
check('ป้ายผนังเลข 1 2 3 4 5 6 อยู่ในแปลน', {'1', '2', '3', '4', '5', '6'} <= tagn, tagn)
leg = [e.dxf.text for e in msp.query('TEXT[layer=="A-ANNO-TABL"]')]
check('ตารางรายการวัสดุ 3 หมวด', all(h in leg for h in ('รายการวัสดุพื้น', 'รายการวัสดุผนัง', 'รายการวัสดุฝ้าเพดาน')), leg[:5])
check('ข้อความตารางตาม drawing.legend (ถ้อยคำฉบับจริง)', 'ผนังก่ออิฐมอญแดง ฉาบเรียบทาสี' in leg and 'CL1' in leg and 'C1' not in leg, leg)
check('ตารางพอในคอลัมน์ (ไม่ทับชื่อรูป)', info['legend_fits'])
li = drawdxf.legend_items({'finishes': m['finishes'], 'walls': m['walls'], 'opening_types': m['opening_types']})
check('ไม่มี drawing.legend → ใช้ spec โมเดล (1..7)', [c for c, _ in li['wall']] == ['1', '2', '3', '4', '5', '6', '7'] and li['wall'][4][1] == 'ผนังบล็อกแก้วใส', li['wall'])
check('ตัดบรรทัดไทย (สระ/วรรณยุกต์ไม่แยก)', all(not l[0] in 'ัิีึืุู่้๊๋็์' for l in drawdxf.wrap('ฝ้าสมาร์ทบอร์ดหนาหกมิลลิเมตรฉาบเรียบรอยต่อทาสีน้ำ', 0.1, 1.0)))
# --- ก้อน 2b ---
check('ยังได้มาตราส่วน 1:50 หลังเพิ่มแนวตัด/มิติ 3 แถว', info['scale'] == 50, info['scale'])
check('แนวตัด A–F 6 เส้น (drawing.sections) เลขแผ่น A.4.01–06', info['sections'] == 6 and {e.dxf.text for e in msp.query('TEXT[layer=="A-ANNO-SECT"]')} >= {'A', 'B', 'C', 'D', 'E', 'F', 'A.4.01', 'A.4.06'})
dimtxt = [e for e in msp.query('DIMENSION[layer=="A-ANNO-DIMS"]')]
check('มิติ: แถวละเอียดบน/ซ้าย/ล่าง (> 40 มิติ)', len(dimtxt) > 40, len(dimtxt))
dt = drawdxf.detail_dim_points(m, drawdxf.Plan(m), 'top')
check('มิติแถวละเอียดบน: ห้องส้วม 1.00 + ผนังกั้น 0.10 (ตามฉบับจริง)', sum(1 for a, b in zip(dt, dt[1:]) if abs(b - a - 1.0) < 0.011) >= 4 and sum(1 for a, b in zip(dt, dt[1:]) if abs(b - a - 0.1) < 0.011) >= 6, dt)
check('ทางลาด: ลาดขึ้น 1:12 ชี้ +X', info['ramps'] == 1 and any(e.dxf.text == 'ลาดขึ้น 1:12' for e in msp.query('TEXT')) and drawdxf.ramp_info(m)[0][1].x == 1)
check('ป้ายชี้ 3 (บัวซุ้มซ้าย/ขวา + แผงเหล็กกล่อง)', info['leaders'] == 3, info['leaders'])
check('สัญลักษณ์ทิศรูปด้าน 1–4', any(e.dxf.text == 'ทิศทางรูปด้าน' for e in msp.query('TEXT')))

with tempfile.TemporaryDirectory() as td:
    p = os.path.join(td, 'p.dxf'); doc.saveas(p)
    r = subprocess.run([sys.executable, os.path.join(D, 'plotpdf.py'), p, os.path.join(td, 'p.pdf')], capture_output=True, text=True)
    check('plot PDF A3', r.returncode == 0 and os.path.getsize(os.path.join(td, 'p.pdf')) > 10000, r.stderr[-300:])
    import pymupdf
    pt = pymupdf.open(os.path.join(td, 'p.pdf'))[0].get_text()
    # ข้อความไทยวาดด้วย HarfBuzz (วรรณยุกต์ซ้อนสระบนถูกต้อง เช่น พื้น น้ำ) → อยู่ใน PDF เป็นข้อความจริง ไม่ใช่เส้น
    check('PDF มีข้อความไทยจริง (วาดด้วย HarfBuzz)', 'ทางเดินรอบอาคาร' in pt and 'มาตราส่วน' in pt and 'แปลน' in pt, pt[:200])   # คำที่มีวรรณยุกต์ซ้อน glyph ถูกรวม คัดลอกข้อความออกมาอาจเพี้ยน (ภาพถูกต้อง)
print('test_drawdxf:', 'ผ่าน' if not fails else f'ไม่ผ่าน {fails}'); sys.exit(1 if fails else 0)

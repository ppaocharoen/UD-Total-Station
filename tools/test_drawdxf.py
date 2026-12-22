"""ทดสอบเขียนแบบ M6 ก้อน 1–5c (แปลนพื้น หลังคา รูปด้าน รูปตัด ท12): มาตราส่วน เลเยอร์ จำนวนชิ้น กรอบ/ชื่อผู้ลงนาม + plot PDF ได้"""
import collections, os, sys, json, tempfile, subprocess
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = os.path.join(R, 'tools', 'drawing')
sys.path.insert(0, D)
import ezdxf, drawdxf
from ezdxf.math import Vec2 as Vec2_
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
ATT = [a for i in msp.query('INSERT') for a in i.attribs]   # ก้อน 2c: ป้าย/สัญลักษณ์เป็นบล็อก + ATTRIB (ต้นฉบับ ท12)
tags = [a for a in ATT if a.dxf.tag == 'NAME' and a.dxf.text]
hit = [e.dxf.text for e in tags if wl.contains(__import__('shapely.geometry', fromlist=['Point']).Point(e.dxf.insert.x, e.dxf.insert.y))]
check('ชื่อห้องไม่ทับผนัง', not hit, hit)
# ตัวหนังสือห้ามซ้อนกัน (Earth 4 ธ.ค. 2569): กรอบข้อความบนแปลน (ไม่รวมกรอบแผ่น/มิติ) ต้องไม่ทับกันเอง และไม่ทับผนังตัด
from ezdxf import bbox as _bb
rects = []
for e in list(msp.query('TEXT')) + [a for a in ATT if a.dxf.text]:
    if e.dxf.layer in ('FLAME3',) or e.dxf.layer.startswith('A-GRID'): continue
    b = _bb.extents([e]); rects.append((e.dxf.text, _b(b.extmin.x + 0.005, b.extmin.y + 0.005, b.extmax.x - 0.005, b.extmax.y - 0.005)))
over = [(a[0], c[0]) for i, a in enumerate(rects) for c in rects[i + 1:] if a[1].intersects(c[1])]
check('ข้อความบนแปลนไม่ซ้อนกัน', not over, over[:6])
onwall = [t for t, r in rects if r.intersects(wl)]
check('ข้อความไม่ทับผนังตัด', not onwall, onwall)
fr = list(msp.query('INSERT[name=="UD-A3-FRAME"]'))
check('กรอบ A3 1 แผ่น สเกล 0.5', len(fr) == 1 and abs(fr[0].dxf.xscale - 0.5) < 1e-9)
txt = [e.dxf.text for e in msp.query('TEXT')] + [a.dxf.text for a in ATT]
check('ชื่อผู้ลงนาม + เลขแผ่น + ชื่อรูป', 'นายพชรพล เผ่าเจริญ' in txt and 'A.2.01' in txt and 'แปลนพื้น' in txt and 'มาตราส่วน' in txt and '1 : 50' in txt)
check('ป้ายห้องรหัสพื้นตามแบบ F1/F2/F3', {'F1', 'F2', 'F3'} <= set(txt))
lay = {e.dxf.layer for e in msp}
check('ใช้เฉพาะเลเยอร์มาตรฐาน', lay <= set(drawdxf.LAYERS), lay - set(drawdxf.LAYERS))
for g in m['grids']: check(f'หัวกริด {g["name"]}', g['name'] in txt)

# --- ก้อน 2a (Earth 5 ธ.ค. 2569): สุขภัณฑ์ · ป้ายวัสดุผนัง · ตารางรายการวัสดุ ---
check('สุขภัณฑ์ในแปลน 31 ชิ้น (คลังฟรี · ตะแกรงใต้เคาน์เตอร์ 4 ไม่วาด) / 58 (บล็อก ท12: + ก๊อก/สายชำระ 23 + ตะแกรงใต้เคาน์เตอร์เทา 4)', info['fixtures'] in (31, 58) and len(info['under_counter']) == 4, (info['fixtures'], info['under_counter']))
_ctr = drawdxf.counter_area(m).buffer(-0.02)
_low = [e for e in msp.query('LWPOLYLINE[layer=="A-ELEV"]') if _ctr.contains(drawdxf.Polygon([p[:2] for p in e.get_points()]).centroid)] if not _ctr.is_empty else []
check('ไม่มีเส้นผนังเตี้ยใต้แผ่นเคาน์เตอร์', not _low, len(_low))
check('เคาน์เตอร์ 4 · ราวจับ 5 เส้น', info['counters'] == 4 and info['grab_bars'] == 5, (info['counters'], info['grab_bars']))
tc = info['turning_circles']
_tcs = list(msp.query('CIRCLE[layer=="A-ACCS"]')) + list(msp.query('ARC[layer=="A-ACCS"]'))
check('วงหมุนรถเข็น Ø1.50 ห้องคนพิการ 1 วง (A-ACCS · ส่วนในผนังไม่วาด = ARC)', len(tc) == 1 and len(_tcs) >= 1 and all(abs(e.dxf.radius - 0.75) < 1e-6 for e in _tcs)
      and len({(round(e.dxf.center.x, 3), round(e.dxf.center.y, 3)) for e in _tcs}) == 1, (tc, len(_tcs)))
check('ป้ายวัสดุผนังครบทุกผิวที่เห็น (หาที่ไม่ได้ 0) · 92–102 ป้าย (ป้ายคู่หน้า–หลัง ต้นฉบับ 97 ในแปลน)', 92 <= info['wall_tags'] <= 102 and not info['tag_miss'], (info['wall_tags'], info['tag_miss']))
hid = info['tag_hidden']
check('ผนังเตี้ยใต้เคาน์เตอร์ไม่ติดป้าย 12 ด้าน', sum(1 for t in hid if t.startswith('KW-')) == 12, hid)
check('ฐานก่อใต้บล็อกช่องลม/แผงเหล็ก ไม่ติดป้าย (W-A1B W-A2B)', {t.split(':')[0] for t in hid if '(ฐาน)' in t} == {'W-A1B', 'W-A2B'}, hid)
import math
WT = [i for i in msp.query('INSERT[name=="UD-WALL-TAG"]')]
_xmax0 = max(q[0] for w in m['walls'] if w.get('path') for q in w['path']) + 0.6
WTP = [i for i in WT if i.dxf.insert.x < _xmax0]                 # ป้ายในแปลน (ไม่รวมตาราง)
wnum = lambda i: next((a.dxf.text for a in i.attribs if a.dxf.tag == 'N'), '')
txt5 = [i for i in WTP if wnum(i) == '5']
check('บล็อกแก้ว 2 ช่องผนังกริด 4 แยกด้วยผนัง W-F1 ด้านใน = ป้าย 5 สองอัน (ต้นฉบับ ท12)', len(txt5) == 2, len(txt5))
# ก้อนป้าย (6 ธ.ค. 2569): ป้ายคู่หน้า–หลัง · สันปลายผนังกั้นห้องส้วม · ห้องยาว 2 ป้าย · ป้ายโซนย่อย · ทางลาด F ในกรอบ
_n1 = [i for i in WTP if wnum(i) == '1' and i.dxf.insert.y > 5.899]     # ยอดแตะผิวนอก y 5.90 พอดี (8 ธ.ค. 2569)
check('ผนังนอกแนว C ป้าย 1 ตรงห้องส้วม/โซนปัสสาวะ 10 ป้าย', len(_n1) == 10, len(_n1))

# ป้ายผนังตามต้นฉบับ (Earth 8 ธ.ค. 2569): ยอดแตะผิวผนัง · ผนังหลังห้องส้วมอยู่กลางห้อง (ทับโถได้) · สองด้านแนวเดียวกัน
from shapely.geometry import Point as _Pt, LineString as _LS
from shapely.ops import unary_union as _UU
_wl = _UU([_LS(w['path']).buffer(w['t'] / 2, cap_style=2) for w in m['walls'] if len(w.get('path') or []) > 1]).boundary
_gap = [round(_wl.distance(_Pt(i.dxf.insert.x, i.dxf.insert.y)), 4) for i in WTP]
check('ยอดป้ายผนังแตะผิวผนัง (≤ 2 มม. จริง) ≥ 90%', sum(g <= 0.002 for g in _gap) >= 0.9 * len(_gap), sorted(_gap)[-10:])
_back = sorted(round(i.dxf.insert.x, 2) for i in WTP if wnum(i) == '2' and abs(i.dxf.insert.y - 5.80) < 0.002)
check('ผนังหลังห้องส้วมชาย ป้าย 2 กลางห้อง 2.60/3.70 (ต้นฉบับ)', 2.6 in _back and 3.7 in _back, _back)
_out = sorted(round(i.dxf.insert.x, 2) for i in WTP if wnum(i) == '1' and abs(i.dxf.insert.y - 5.90) < 0.002)
check('ป้ายนอกผนังแนว C ตรงกับป้ายในห้องส้วม (สองด้านแนวเดียวกัน)', all(x in _out for x in _back if 2.0 < x < 6.4), (_out, _back))
_end = [i for i in WTP if wnum(i) == '2' and abs(i.dxf.insert.y - 4.1) < 0.08 and any(abs(i.dxf.insert.x - x_) < 0.03 for x_ in (3.15, 4.25, 6.45, 7.55, 8.65, 9.75))]
check('สันปลายผนังกั้นห้องส้วม 6 ป้าย (y 4.10)', len(_end) == 6, len(_end))
_rt = [a.dxf.text for i in msp.query('INSERT[name=="UD-RM-TAG"]') for a in i.attribs if a.dxf.tag == 'NAME']
check('ป้ายห้อง: ทางเดินรอบอาคาร 6 · ทางเข้า 2 · โซนปัสสาวะชาย 1', (_rt.count('ทางเดินรอบอาคาร'), _rt.count('ทางเข้า'), _rt.count('โซนปัสสาวะชาย')) == (6, 2, 1), _rt)
_rf = [{a.dxf.tag: a.dxf.text for a in i.attribs} for i in msp.query('INSERT[name=="UD-RM-TAG-F"]')]
check('ทางลาด/ชานพัก: F3 ในกรอบ 2 ป้าย (ชานพักมี +0.25)', sorted(str(x.get('LEV')) for x in _rf) == ['+0.25', 'None'] and all(x['F'] == 'F3' for x in _rf), _rf)
_wo = [e for e in doc.blocks.get('UD-WALL-TAG') if e.dxftype() == 'WIPEOUT']
check('ป้ายผนังมี WIPEOUT ใต้สามเหลี่ยม (นำเข้าบล็อกไม่ทิ้ง)', len(_wo) == 1, len(_wo))
txt7 = [i for i in WTP if wnum(i) == '7']
check('ระแนง 7 เหนือระนาบตัด: เส้นประ A-HIDN อย่างเดียว ไม่ติดป้าย (Earth 6 ธ.ค. รอบ 6)', len(txt7) == 0 and len(list(msp.query('LINE[layer=="A-HIDN"]'))) >= 1, len(txt7))
from ezdxf.math import Vec2
_tri_c = [Vec2(i.dxf.insert.x, i.dxf.insert.y) for i in WTP if wnum(i) == '2']
check('ห้องส้วม 8 ห้อง ผนังหลังมีป้าย 2 ทุกห้อง', all(any(abs(p.y - 5.73) < 0.08 and x0 < p.x < x0 + 1.1 for p in _tri_c) for x0 in (2.05, 3.15, 4.25, 5.35, 6.45, 7.55, 8.65, 9.75)))
from ezdxf.math import Vec2
from shapely.geometry import LineString as _LS, Point as _P
from shapely.ops import unary_union as _uu
_wl = _uu([_LS(w['path']) for w in m['walls'] if len(w.get('path') or []) > 1 and not w['id'].startswith('KW-')])   # KW = ผนังเตี้ยใต้เคาน์เตอร์ (ไม่วาด)
def apex_in(i):   # บล็อก UD-WALL-TAG: ยอด = จุดวาง · ตัวอยู่ทาง (มุมหมุน − 90°)
    ap = Vec2(i.dxf.insert.x, i.dxf.insert.y); bc = ap + Vec2.from_deg_angle(i.dxf.rotation - 90) * (0.344 * i.dxf.xscale)
    ip = ap - (bc - ap).normalize() * 0.06          # เลยยอดเข้าไปทางผนัง ต้องใกล้ผนังกว่ายอด (ผนังสองแนวห่างเท่ากันที่มุมก็ใช้ได้)
    return _wl.distance(_P(ap.x, ap.y)) < _wl.distance(_P(bc.x, bc.y)) or _wl.distance(_P(ip.x, ip.y)) < _wl.distance(_P(ap.x, ap.y))
tris = [i for i in WTP if _wl.distance(_P(i.dxf.insert.x, i.dxf.insert.y)) < 1.0]
check('สามเหลี่ยมป้ายผนัง ยอดชี้เข้าผนัง (ยอดใกล้ผนังกว่าฐาน) ทุกป้าย', all(apex_in(e) for e in tris) and len(tris) == info['wall_tags'], (len(tris), info['wall_tags']))
_dr = drawdxf  # ยอดต้องแตะผิวผนังที่วาด (ห่าง ≤ 2 มม.)
check('ยอดสามเหลี่ยมชี้ถึงผนังจริง (ห่างแนวผนังไม่เกิน ครึ่งหนา + 1 + 5 มม. บนกระดาษ)', all(_wl.distance(_P(i.dxf.insert.x, i.dxf.insert.y)) <= 0.11 + 0.26 for i in tris))
ins = collections.Counter(e.dxf.name for e in msp.query('INSERT[layer=="A-FIXT"]'))
check('สุขภัณฑ์ใช้บล็อกคลัง ud_fixtures (WC 9 UR 6 อ่างเคาน์เตอร์ 10 อ่างแขวน 1)', {k: v for k, v in ins.items() if k not in ('UD-FX-CS', 'UD-FX-K1', 'UD-FX-K2')} | {'UD-FX-FD': 0} == {'UD-FX-WC': 9, 'UD-FX-UR': 6, 'UD-FX-LAV-CT': 10, 'UD-FX-LAV-WH': 1, 'UD-FX-FD': 0}, ins)
tagn = {wnum(i) for i in WTP}
check('ป้ายผนังเลข 1–5 อยู่ในแปลน · 6 (คันขอบทางลาด) ไม่ติด (ต้นฉบับ ท12 · ข้อ 18)', {'1', '2', '3', '4', '5'} <= tagn and '6' not in tagn, tagn)
check('แยกโมดูล: บล็อกแก้ว/ช่องลม 18 ก้อน · ป้ายประตู 9 · แผงเฉียง 15 · รางตื้น 2', (info.get('block_units'), info.get('door_tags'), info.get('grate'), info.get('trench')) == (18, 9, 15, 2),
      (info.get('block_units'), info.get('door_tags'), info.get('grate'), info.get('trench')))
check('แรเงาผนังสี BYLAYER (ไม่ดำ)', all(h.dxf.color == 256 for h in msp.query('HATCH[layer=="A-WALL-HATC"]')))
check('wipeout ใต้เสาเอ็นทุกต้น', len(list(msp.query('WIPEOUT[layer=="A-WALL-MASK"]'))) == len(list(msp.query('LWPOLYLINE[layer=="A-COLS-TIE"]'))))
leg = [e.dxf.text for e in msp.query('TEXT[layer=="A-ANNO-TABL"]')]
check('ตารางรายการวัสดุ 3 หมวด', all(h in leg for h in ('รายการวัสดุพื้น', 'รายการวัสดุผนัง', 'รายการวัสดุฝ้าเพดาน')), leg[:5])
check('ข้อความตารางตาม drawing.legend (ถ้อยคำฉบับจริง)', 'ผนังก่ออิฐมอญแดง ฉาบเรียบทาสี' in leg and 'CL1' in leg and 'C1' not in leg, leg)
check('ตารางพอในคอลัมน์ (ไม่ทับชื่อรูป)', info['legend_fits'])
li = drawdxf.legend_items({'finishes': m['finishes'], 'walls': m['walls'], 'opening_types': m['opening_types']})
check('ไม่มี drawing.legend → ใช้ spec โมเดล (1..7)', [c for c, _ in li['wall']] == ['1', '2', '3', '4', '5', '6', '7'] and li['wall'][4][1] == 'ผนังบล็อกแก้วใส', li['wall'])
check('ตัดบรรทัดไทย (สระ/วรรณยุกต์ไม่แยก)', all(not l[0] in 'ัิีึืุู่้๊๋็์' for l in drawdxf.wrap('ฝ้าสมาร์ทบอร์ดหนาหกมิลลิเมตรฉาบเรียบรอยต่อทาสีน้ำ', 0.1, 1.0)))
# --- ก้อน 2b ---
check('ยังได้มาตราส่วน 1:50 หลังเพิ่มแนวตัด/มิติ 3 แถว', info['scale'] == 50, info['scale'])
check('แนวตัด A–F 6 เส้น (drawing.sections) เลขแผ่น A.4.01–06', info['sections'] == 6 and {a.dxf.text for i in msp.query('INSERT[layer=="A-ANNO-SECT"]') for a in i.attribs} >= {'A', 'B', 'C', 'D', 'E', 'F', 'A.4.01', 'A.4.06'})
dimtxt = [e for e in msp.query('DIMENSION[layer=="A-ANNO-DIMS"]')]
check('มิติ: แถวละเอียดบน/ซ้าย/ล่าง (> 40 มิติ)', len(dimtxt) > 40, len(dimtxt))
dt = drawdxf.detail_dim_points(m, drawdxf.Plan(m), 'top')
check('มิติแถวละเอียดบน: ห้องส้วม 1.00 + ผนังกั้น 0.10 (ตามฉบับจริง)', sum(1 for a, b in zip(dt, dt[1:]) if abs(b - a - 1.0) < 0.011) >= 4 and sum(1 for a, b in zip(dt, dt[1:]) if abs(b - a - 0.1) < 0.011) >= 6, dt)
check('ทางลาด: ลาดขึ้น 1:12 ชี้ +X', info['ramps'] == 1 and any(e.dxf.text == 'ลาดขึ้น 1:12' for e in msp.query('TEXT')) and drawdxf.ramp_info(m)[0][1].x == 1)
check('ป้ายชี้ 3 (บัวซุ้มซ้าย/ขวา + แผงเหล็กกล่อง)', info['leaders'] == 3, info['leaders'])
ek = list(msp.query('INSERT[name=="UD-ELEV-KEY"]'))
eka = {a.dxf.tag: a.dxf.text for a in ek[0].attribs} if ek else {}
check('สัญลักษณ์ทิศรูปด้าน 1–4 (บล็อกต้นฉบับ · หกเหลี่ยม = ฝั่งผู้มอง)', len(ek) == 1 and eka.get('NB') == '1' and eka.get('SB') == 'A.3.01' and eka.get('NL') == '2' and eka.get('NT') == '3' and eka.get('NR') == '4', eka)   # Earth 9 ธ.ค. 2569: 2 = มองจากฝั่งกริด 1 ตามต้นฉบับ
# --- ก้อน 2c (Earth 6 ธ.ค. 2569): ลอกสัญลักษณ์/เส้น/บล็อกจากต้นฉบับ ท12 ---
sl = [e for e in msp.query('LINE[layer=="A-ANNO-SECT"]') if e.dxf.get('linetype', 'BYLAYER') != 'Continuous']   # ไม่นับขอเกี่ยวเข้าหัว
check('เส้นแนวตัด สี 3 (0.35) PHANTOM ltscale 0.5 ตามต้นฉบับ', len(sl) == 12 and doc.layers.get('A-ANNO-SECT').color == 3 and all(abs(e.dxf.ltscale - 0.5) < 1e-9 for e in sl), len(sl))
check('PHANTOM ตามต้นฉบับ (ยาว 2.5)', next(t.value for t in doc.linetypes.get('PHANTOM').pattern_tags.tags if t.code == 40) == 2.5)
hb = collections.Counter(i.dxf.name for i in msp.query('INSERT[layer=="A-ANNO-SECT"]'))
check('หัวแนวตัด UD-SEC-HEAD 3 (C D E) · UD-SEC-V 3 (A B F) · ท้าย 6', hb == {'UD-SEC-HEAD': 3, 'UD-SEC-V': 3, 'UD-SEC-END': 6}, hb)
dsec = next(x for x in m['drawing']['sections'] if x['id'] == 'D')
check('แนวตัด D ผ่านห้องน้ำคนพิการ (y 0.95–3.05) ตัดชักโครก/อ่าง', 0.95 < dsec['at'] < 3.05 and dsec['axis'] == 'y', dsec)
check('ป้ายห้อง = บล็อก UD-RM-TAG (+ ย่อ UD-RM-TAG-S ห้องเล็ก)', len(list(msp.query('INSERT[name=="UD-RM-TAG"]'))) >= 8, collections.Counter(i.dxf.name for i in msp.query('INSERT')))
check('ป้ายผนัง = บล็อก UD-WALL-TAG ครบ (+ 7 ในตาราง)', len(WTP) == info['wall_tags'] and len(WT) == info['wall_tags'] + 7, (len(WTP), len(WT)))
fxc = {i.dxf.color for i in msp.query('INSERT[layer=="A-FIXT"]')}
check('สุขภัณฑ์สี 146 (0.09 เทา) ตามต้นฉบับ', fxc == {146}, fxc)
_kb = os.environ.get('UD_KB_DRAWING')
if _kb and os.path.exists(os.path.join(_kb, 'ud_fixtures_t12.json')):   # บล็อกต้นฉบับ ท12 (มียี่ห้อ) อยู่ใน _claude_kb ไม่อยู่ใน repo
    check('บล็อกสุขภัณฑ์จากต้นฉบับ ท12 (COTTO/U2-P) จาก _claude_kb', 'U2-P' in json.load(open(os.path.join(_kb, 'ud_fixtures_t12.json'), encoding='utf-8'))['UD-FX-UR']['src'])
check('ใน repo ไม่มีบล็อกยี่ห้อจากแบบหน่วยงาน (ใช้คลังฟรีสำรอง)', 'BLOCKS' in json.load(open(os.path.join(D, 'ud_fixtures.json'), encoding='utf-8'))['UD-FX-UR']['src'])
from plan.leaders import leader_notes as _ln
_nt = _ln(m)
check('ป้ายชี้มีหัวลูกศรทุกเป้า (บัวซุ้มชี้ขาซ้าย/ขวา = 2 ลูกศร/ซุ้ม · ต้นฉบับ LEADER)', info['leaders'] == len(_nt) and len(list(msp.query('SOLID[layer=="A-ANNO-TEXT"]'))) == sum(len(t) for _, t in _nt) == 5, (info['leaders'], len(_nt)))
check('ข้อความป้ายชี้สี 2 สูง 2 มม. · แผงเหล็กกล่องต่อท้ายก่ออิฐสูง 10 ซม.', all(e.dxf.color == 2 for e in msp.query('TEXT[layer=="A-ANNO-TEXT"]') if 'ลาด' not in e.dxf.text) and any('ก่ออิฐสูง 10 ซม.' in t for t, _ in _nt))
check('ทางลาด: คำ SLOPE + ลาดขึ้น 1:12 ครบทั้งสอง', len(list(msp.query('INSERT[name=="UD-RM-SLOPE"]'))) == 1 and any('ลาดขึ้น' in e.dxf.text for e in msp.query('TEXT')))
check('หัวมิติ: ขีด UD-DIM-TICK · ที่เส้นกริด วงกลม UD-DIM-DOT', 'UD-DIM-TICK' in doc.blocks and 'UD-DIM-DOT' in doc.blocks and doc.dimstyles.get('1-50AA').dxf.dimblk == 'UD-DIM-TICK')
check('แนวตัดเว้นช่วงกลางอาคาร (2 ท่อนต่อเส้น ตามต้นฉบับ)', len(sl) == 12, len(sl))
# --- ก้อน 2c รอบ 3 (Earth 6 ธ.ค. 2569) ---
_P_ = __import__('shapely.geometry', fromlist=['Point']).Point
_el = [e for e in msp.query('LWPOLYLINE[layer=="A-ELEV"]')]
check('ผนังกันดิน RW ใต้ทางลาดไม่เขียน (อยู่ใต้พื้น)', not any(min(p_[1] for p_ in e.get_points()) > -0.3 and max(p_[1] for p_ in e.get_points()) < -0.1 for e in _el))
from shapely.geometry import LineString
_fe = _u([LineString([p_[:2] for p_ in e.get_points()]) for e in msp.query('LWPOLYLINE[layer=="A-FLOR"]')])
check('เส้นขอบพื้น: ขอบนอกทางเดิน + ขอบทางลาด (บน/ซ้าย) + แนวแบ่งทางลาด/ชานพัก', all(_fe.distance(_P_(*q)) < 0.02 for q in [(-1.1, 2.0), (3.0, -0.6), (4.2, -0.1), (5.4, -0.6), (11.9, 2.0)]), _fe.length)
check('ไม่มีขอบพื้นซ้อนแนวหน้าห้องส้วม (ระดับเท่ากัน)', _fe.distance(_P_(3.0, 4.02)) > 0.05)
_bot = min(q[1] for w in m['walls'] if w.get('path') for q in w['path'])
check('ท่อนท้ายแนวตัดแนวตั้งเริ่มนอกอาคาร (ไม่โผล่ที่ประตูห้องคนพิการ)', all(max(e.dxf.start.y, e.dxf.end.y) < -0.1 or min(e.dxf.start.y, e.dxf.end.y) > 2.0 for e in sl if abs(e.dxf.start.x - e.dxf.end.x) < 1e-6))
if _kb and os.path.exists(os.path.join(_kb, 'ud_fixtures_t12.dxf')):
    _fd = ezdxf.readfile(os.path.join(_kb, 'ud_fixtures_t12.dxf'))
    check('สุขภัณฑ์ทุกบล็อกเส้น BYBLOCK (อ่างไม่หนากว่าตัวอื่น)', all(e.dxf.get('color', 256) == 0 and e.dxf.get('lineweight', -1) in (-2,) for b in ('UD-FX-WC', 'UD-FX-UR', 'UD-FX-LAV-CT', 'UD-FX-LAV-WH') for e in _fd.blocks.get(b) if e.dxftype() != 'WIPEOUT'))

# ผู้ตรวจแยก A.2.01 (8 ธ.ค. 2569)
_k = info['scale'] / 1000
_tab = min(min(x for x, *_ in e.get_points()) for e in msp.query('LWPOLYLINE[layer=="A-ANNO-TABL"]'))
_tail = max(e.dxf.insert.x for e in msp.query('INSERT[name=="UD-SEC-END"]'))
check('ข้อ 1: ปลายแนวตัดขวาห่างตารางวัสดุ ≥ 3 มม.', _tab - _tail >= 3 * _k - 1e-6, (_tab, _tail))
_tx = [e for e in msp.query('INSERT[name=="UD-RM-TAG"]') if any(a.dxf.text == 'ทางเข้า' for a in e.attribs)]
from ezdxf import bbox as _bbx
_tb = [_b(*_bbx.extents([e]).extmin.vec2, *_bbx.extents([e]).extmax.vec2) for e in _tx]
_sl = [e for e in msp.query('LINE[layer=="A-ANNO-SECT"]') if e.dxf.get('linetype', 'BYLAYER') != 'Continuous']
from shapely.geometry import LineString as _LS
check('ข้อ 4: เส้นแนวตัดไม่ผ่านป้ายห้อง "ทางเข้า"', _tb and not any(_LS([e.dxf.start.vec2, e.dxf.end.vec2]).intersects(t) for e in _sl for t in _tb), len(_tb))
_vx = [e for e in msp.query('LWPOLYLINE[layer=="A-FLOR"]') if e.dxf.get('linetype', '') == 'HIDDEN2' and len(e) == 4]
_ok7 = bool(_vx)
for e in _vx:
    p_ = [Vec2_(q[:2]) for q in e.get_points()]
    _ok7 &= (p_[2] - p_[0]).magnitude < (p_[3] - p_[0]).magnitude   # จุด 1 กับ 3 อยู่ตำแหน่ง a เดียวกัน (ต่างกันแค่บน/ล่าง) — แบบเดิม ▷ จุด 1 กับ 4
check('ข้อ 7: กากบาทช่องลม (a,บน)→(b,ล่าง)→(a,ล่าง)→(b,บน)', _ok7, len(_vx))
_f3 = [e for e in msp.query('INSERT[name=="UD-RM-TAG-F"]') if any(a.dxf.text == 'F3' and a.dxf.tag == 'F' for a in e.attribs) and not any(a.dxf.tag == 'LEV' for a in e.attribs)]
_sp = list(msp.query('INSERT[name=="UD-RM-SLOPE"]'))
check('ข้อ 5: F3 ทางลาดอยู่ใต้ SLOPE กลางทางลาด', _f3 and _sp and abs(_f3[0].dxf.insert.x - _sp[0].dxf.insert.x) < 1e-6 and _f3[0].dxf.insert.y < _sp[0].dxf.insert.y, (len(_f3), len(_sp)))
_pn = [e for e in msp.query('TEXT[layer=="FLAME3"]') if 'ห้องสุขา' in e.dxf.text]
check('ข้อ 6: ชื่อโครงการตัวหนา (lineweight 0.50) · ป้ายชี้ width 0.9', _pn and _pn[0].dxf.lineweight == 50 and all(abs(e.dxf.width - 0.9) < 1e-9 for e in msp.query('TEXT[layer=="A-ANNO-TEXT"]') if e.dxf.color == 2))

# ภาพ Earth 8 ธ.ค. 2569 (รอบ 2)
_fe = [e for e in msp.query('LWPOLYLINE[layer=="A-FLOR"]') if e.dxf.color == 1]
_fy = [round(q[1], 3) for e in _fe for q in e.get_points() if 0.4 < q[0] < 1.6]
check('ภาพ 1: ขอบต่างระดับที่ช่องเปิดอยู่ผิวผนังฝั่งทางเดิน/ทางเข้า (5.90 · 1.40) ไม่ใช่แนวกลางผนัง', 5.9 in _fy and 1.4 in _fy and 5.85 not in _fy and 1.45 not in _fy, sorted(set(_fy)))
_d10 = [e for e in msp.query('DIMENSION') if abs(e.get_measurement() - 0.1) < 1e-6 and abs(e.dxf.defpoint.y - 7.44) < 0.02]
_tt = [list(doc.blocks.get(e.dxf.geometry).query('MTEXT'))[0].dxf.insert.y - e.dxf.defpoint.y for e in _d10]
check('ภาพ 2: ตัวเลข 0.10 ห่างเส้นมิติ 2 มม. (ไม่ชนแถวถัดไป)', _tt and all(abs(v - 2.0 * _k) < 1e-3 for v in _tt), _tt[:3])
check('ภาพ 5: ป้ายชี้บัวตัด "ขาลงถึงพื้น" (drawing.note_replace)', not any('ขาลงถึงพื้น' in e.dxf.text for e in msp.query('TEXT')) and any('โค้งเหนือประตู' in e.dxf.text for e in msp.query('TEXT')))

with tempfile.TemporaryDirectory() as td:
    p = os.path.join(td, 'p.dxf'); doc.saveas(p)
    r = subprocess.run([sys.executable, os.path.join(D, 'plotpdf.py'), p, os.path.join(td, 'p.pdf')], capture_output=True, text=True)
    check('plot PDF A3', r.returncode == 0 and os.path.getsize(os.path.join(td, 'p.pdf')) > 10000, r.stderr[-300:])
    import pymupdf
    pt = pymupdf.open(os.path.join(td, 'p.pdf'))[0].get_text()
    import re as _re
    sys.path.insert(0, D); import plotpdf as _pp
    _m = _re.search(r'texts (\d+) (\w+)', r.stdout); _nt = int(_m.group(1)) if _m else 0
    if _m and _m.group(2) == 'shaped' and _pp.font_reg().face('cordia'):   # ไม่มีฟอนต์ไทยเลย (ไม่ตั้ง UD_FONT_DIR) → ข้ามส่วนข้อความ
        # ข้อความวาดเป็นเส้นโครงร่าง (HarfBuzz · 8 ธ.ค. 2569 ผู้ตรวจแยก ข้อ 2/6) — วรรณยุกต์บนสระบนใช้ glyph ยกสูง (พื้น)
        _S = _pp.shaper(_pp.font_reg().face('cordia')); _g = [g for g, *_ in _S.run('พื้น')[0]]
        check('PDF ข้อความวาดเป็นเส้น ≥ 100 ชิ้น + วรรณยุกต์ซ้อนสระบนจัดตำแหน่ง', _nt >= 100 and 'uni0E49' not in _g, f'{_nt} {_g}')
        _F = _pp.shx_font('cordia.shx')
        if _F is not None:   # ส/ศ ใน cordia.shx: ส่วนโค้งตอนยกปากกาต้องถูกวาด (ไม่งั้น ส กลายเป็น ล · ภาพ 5)
            _len = lambda ch: sum(len(list(sp.flattening(1))) for sp in _F.render_text(ch).sub_paths())
            check('ภาพ 5: ส วาดหัวครบ (ไม่เหมือน ล)', _len('ส') > _len('ล'))
        if _F is not None:   # มี cordia.shx (_claude_kb/fonts/CAD Fonts) → ตารางความกว้าง text_w ต้องตรงกับไฟล์จริง
            _t = 'ระแนงเหล็กกล่องขนาด 25x25x1.0 มม. @0.05 ม.'
            check('text_w ตรงความกว้าง cordia.shx จริง', abs(drawdxf.text_w(_t, 1) - _F.render_text(_t).end.x / _F.above) < 0.05)
        check('ความกว้างตัวไทยบีบเท่า cordia.shx (0.89) และตาราง width factor 0.9', abs(_pp.SHX_X['th'] - 0.89) < 1e-9 and any(abs(e.dxf.get('width', 1) - 0.9) < 1e-9 for e in doc.modelspace().query('TEXT[layer=="A-ANNO-TABL"]')))
    elif _m and _m.group(2) == 'htmlbox' and _pp.font_reg().face('cordia'):
        check('PDF มีข้อความไทยจริง (วาดด้วย HarfBuzz)', 'ทางเดินรอบอาคาร' in pt and 'มาตราส่วน' in pt and 'แปลน' in pt, pt[:200])
# --- ก้อนสุขภัณฑ์ (6 ธ.ค. 2569 · ตามต้นฉบับ ท12) ---
_fxb = collections.Counter(i.dxf.name for i in msp.query('INSERT[layer=="A-FIXT"]'))
if _kb and os.path.exists(os.path.join(_kb, 'ud_fixtures_t12.json')) and 'UD-FX-CS' in json.load(open(os.path.join(_kb, 'ud_fixtures_t12.json'), encoding='utf-8')):
    check('สายฉีดชำระ 9 · ก๊อกอ่าง 11 · ก๊อกผนัง 3 · ตะแกรงพื้น 9 (ใต้เคาน์เตอร์เทาตามต้นฉบับ)', (_fxb['UD-FX-CS'], _fxb['UD-FX-K1'], _fxb['UD-FX-K2'], _fxb['UD-FX-FD']) == (9, 11, 3, 9), _fxb)
check('เคาน์เตอร์สี 15 (เส้นบาง ตามต้นฉบับ)', {e.dxf.color for e in msp.query('LWPOLYLINE[layer=="A-FIXT"]') if len(e) in (4, 5, 6) and e.closed and abs(e.dxf.color - 15) < 1} == {15})
check('กระจกเงา 5 บาน (แถบ 0.025 + 0.005 จากผิวผนัง)', info['mirrors'] == 5, info.get('mirrors'))
check('ราวจับ: ท่อคู่ + ปลายหักเข้าผนังมีหน้าแปลน (5 ราว · หน้าแปลน 6 + ราวพับ 2)', info['grab_bars'] == 5 and sum(1 for e in msp.query('LWPOLYLINE[layer=="A-FIXT"]') if len(e) == 4 and e.closed and 0.0007 < abs(__import__('shapely.geometry', fromlist=['Polygon']).Polygon([v[:2] for v in e.get_points()]).area) < 0.0008) == 8, info['grab_bars'])
_gb = [e for e in msp.query('LWPOLYLINE[layer=="A-FIXT"]') if e.dxf.color == 1]
check('ภาพ 2: ราวจับสี 146 เส้นบาง (ไม่ใช่สีเลเยอร์ 1)', not _gb, len(_gb))
# --- ก้อนระยะ (6 ธ.ค. 2569 · ตามต้นฉบับ ท12) ---
from plan import dims as _dm
_pts, _th = _dm.edge_dims(m, drawdxf.Plan(m), 'top')
check('มิติบน: ความหนาผนังกั้น 0.10 แยกแถว 8 ตัว · แถวละเอียด 0.50/1.00/0.50/1.00×8 (ไม่เอาปลายผนังชนเสา)', len(_th) == 8 and [round(b - a, 2) for a, b in zip(_pts, _pts[1:]) if (a, b) not in _th] == [0.5, 1.0, 0.5] + [1.0] * 8, (_th, _pts))
_pb = _dm.detail_dim_points(m, drawdxf.Plan(m), 'bottom')
check('มิติล่าง: ปลายผนังเปิดโล่ง + ทางลาด/ชานพัก ใช้กริด 3 (0–1.60–3.00–5.40–6.50–9.x–10.80)', _pb[:5] == [0.0, 1.6, 3.0, 5.4, 6.5] and _pb[-1] == 10.8, _pb)
check('มิติทั้งแผ่น 56 ตัว (= ต้นฉบับ A.2.01 55 + 0.30 มุมหน้าซ้ายที่ต้นฉบับวางชั้น Floor_line) · เส้นช่วย CENTER2', len(dimtxt) == 56 and doc.dimstyles.get('1-50AA').dxf.dimltex1 == 'CENTER2', len(dimtxt))
check('แยกห้อง/เคาน์เตอร์: drawing.dims (split บน 2.00 ซ้าย 3.10 · add 9 · remove 2)', m['drawing']['dims']['split'] == {'top': [2.0], 'left': [3.1]} and len(m['drawing']['dims']['add']) == 9)
from shapely.geometry import Polygon
# --- ก้อนพื้น (Earth 8 ธ.ค. 2569): ขอบพื้น/ลายพื้น/ทางลาด ตามต้นฉบับ ท12 ---
_fe = list(msp.query('LWPOLYLINE[layer=="A-FLOR"]'))
check('ขอบพื้น: ขอบต่างระดับ สี 1 · ขอบนอกทางเดิน สี 8', any(e.dxf.color == 1 for e in _fe) and any(e.dxf.color == 8 and len(e) >= 4 for e in _fe))
_sand = [h for h in msp.query('HATCH[layer=="A-FLOR-PATT"]') if h.dxf.pattern_name == 'AR-SAND']
check('ทรายล้าง AR-SAND แยกผืนทางลาด/ชานพัก · นิยามหน่วยนิ้ว × 0.05 (จุดห่าง < 0.2 ม.)', len(_sand) == 2 and all(abs(h.pattern.lines[0].offset[1]) < 0.2 for h in _sand), [(h.pattern.lines[0].offset) for h in _sand])
_tile = [h for h in msp.query('HATCH[layer=="A-FLOR-PATT"]') if h.dxf.pattern_name == '_USER']
check('กระเบื้อง _USER เก็บสเกล 0.30 = ระยะลาย 0.30', _tile and all(abs(h.dxf.pattern_scale - 0.3) < 1e-6 and abs(abs(h.pattern.lines[0].offset[1]) - 0.3) < 1e-6 for h in _tile))
_rh = [h for h in msp.query('HATCH[layer=="A-FLOR"]') if h.dxf.pattern_name == '_USER']
check('บั้งทางลาด = hatch 2 ผืน ±60° ระยะ 0.25', len(_rh) == 2 and sorted(round(h.pattern.lines[0].angle) for h in _rh) == [60, 120], [h.pattern.lines[0].angle for h in _rh])
check('ไม่มีเส้นผนังเตี้ยหน้าเคาน์เตอร์/ฐานใต้แผง (A-ELEV)', not any(Polygon([tuple(p[:2]) for p in e.get_points()]).area < 1e-3 for e in msp.query('LWPOLYLINE[layer=="A-ELEV"]')))

# --- ก้อน 3 A.2.02 แปลนหลังคา (9 ธ.ค. 2569 · ต้นฉบับ ท12) ---
rdoc = ezdxf.readfile(drawdxf.TEMPLATE); rinfo = drawdxf.draw_roof(rdoc, m); rmsp = rdoc.modelspace()
check('หลังคา: 1:50 เท่าแปลนพื้น · หลังคา 1 · ครอบ 3 ด้าน · เสา 10 · มิติ 11 · SLOPE 3 · สเปก 2 จุด · ป้ายครอบ · แนวตัด 6',
      (rinfo['scale'], rinfo['roofs'], rinfo['caps'], rinfo['col_marks'], rinfo['dims'], rinfo['slopes'], rinfo['roof_notes'], rinfo['cap_leader'], rinfo['sections']) == (50, 1, 3, 10, 11, 3, 2, 1, 6), rinfo)
_rl = sorted(tuple(round(v, 3) for v in e.get_points()[0][:2]) for e in rmsp.query('LWPOLYLINE[layer=="A-ROOF"]'))
check('หลังคา: ขอบ −1.10 · ครอบ 0.28 · ขอบแผ่น 0.307 (ต้นฉบับ)', [-1.1, -0.82, -0.793] == sorted({p[0] for p in _rl}), _rl)
check('หลังคา: มุมเฉียง 2 มุม (ครอบชนกัน)', len(rmsp.query('LINE[layer=="A-ROOF"]')) == 2)
_rh = [h for h in rmsp.query('HATCH[layer=="A-PATT"]')]
check('หลังคา: ลายลอนเส้นคู่ตามทางลาด ระยะ 0.1905', len(_rh) == 1 and abs(_rh[0].pattern.lines[0].angle - 90) < 1e-6 and abs(abs(_rh[0].pattern.lines[0].offset[0]) - 0.1905) < 1e-6)
_dt = sorted(d.get_measurement() for d in rmsp.query('DIMENSION'))
check('หลังคา: มิติ 1.10×4 · 4.20 2.30 4.30 4.30 1.50 · 10.80 5.80', [round(v, 2) for v in _dt] == [1.1, 1.1, 1.1, 1.1, 1.5, 2.3, 4.2, 4.3, 4.3, 5.8, 10.8], _dt)
_rr = []
for e in rmsp.query('TEXT'):
    if e.dxf.layer == 'FLAME3' or e.dxf.layer.startswith('A-GRID'): continue
    b = _bb.extents([e]); _rr.append((e.dxf.text, _b(b.extmin.x + 0.005, b.extmin.y + 0.005, b.extmax.x - 0.005, b.extmax.y - 0.005)))
_ov = [(a[0], c[0]) for i, a in enumerate(_rr) for c in _rr[i + 1:] if a[1].intersects(c[1])]
check('หลังคา: ข้อความไม่ซ้อนกัน', not _ov, _ov)

# --- ก้อน 4a A.3.01–04 รูปด้าน (9 ธ.ค. 2569 · ต้นฉบับ ท12) ---
for _sh, _look, _gap, _grids in (('A.3.01', [0, 1], 22.0, ['1', '2', '3', '4']), ('A.3.02', [1, 0], 44.0, ['C', 'B', 'A']),
                                  ('A.3.03', [0, -1], 22.0, ['4', '3', '2', '1']), ('A.3.04', [-1, 0], 44.0, ['A', 'B', 'C'])):
    edoc = ezdxf.readfile(drawdxf.TEMPLATE); einfo = drawdxf.draw_elev(edoc, m, sheet_no=_sh); emsp = edoc.modelspace()
    _tags = [a.dxf.text for i_ in sorted(emsp.query('INSERT[name=="UD-GRID-TAG"]'), key=lambda i_: i_.dxf.insert.x) for a in i_.attribs]
    check(f'{_sh}: 1:50 · ทิศมอง {_look} · คอลัมน์ระดับห่าง {_gap} มม. · กริด {_grids} · ระดับ 4 · มีเส้นรูปทรง',
          (einfo['scale'], einfo['look'], einfo['level_gap_mm'], _tags, len(einfo['levels'])) == (50, _look, _gap, _grids, 4) and einfo['elev_lines'] > 30, (einfo, _tags))
    _ov = [d for d in emsp.query('DIMENSION') if d.dxf.layer != 'A-ANNO-DIMS']
    check(f'{_sh}: ป้ายระดับ ±0.00/+0.20/+3.30/+3.70 · มิติ 0.20 3.10 0.40 รวม 3.70 (คอลัมน์ระดับ = มิติขวาสุด)', einfo['levels'] == ['%%P0.00', '+0.20', '+3.30', '+3.70']
          and [round(v, 2) for v in sorted(d.get_measurement() for d in emsp.query('DIMENSION') if abs(d.dxf.angle - 90) < 1 and d.dxf.defpoint.x >= max(e_.dxf.defpoint.x for e_ in emsp.query('DIMENSION')) - 0.6)] == [0.2, 0.4, 3.1, 3.7])
    # ก้อน 4b-1 ลายวัสดุ (10 ธ.ค. 2569): อิฐโชว์ลาย 4 · ทรายล้าง · กระจกเงา · บล็อกแก้ว · ลอนหลังคา
    _h = collections.Counter(h.dxf.pattern_name for h in emsp.query('HATCH[layer=="A-ELEV-PATT"]'))
    _want = {'A.3.01': {'BLOCWALL': 2, 'AR-RROOF': 2}, 'A.3.02': {'_USER': 2}, 'A.3.03': {'ANSI32': 1}, 'A.3.04': {'GOST_WOOD': 63}}[_sh]
    # ก้อน 4b-2 แผงมองทะลุ + ช่องโล่ง (10 ธ.ค. 2569): ซี่ระแนง ANSI31 · คำ "โล่ง" ต่อด้าน (ต้นฉบับ A.3.02–04 ด้านละ 2)
    _w2 = {'A.3.01': (112, 0, 2), 'A.3.02': (None, 2, 3), 'A.3.03': (None, 2, 5), 'A.3.04': (None, 2, 3)}[_sh]
    _eo = einfo.get('elev_open') or {}
    check(f'{_sh}: ระแนง {_w2[0]} ซี่ · คำโล่ง {_w2[1]} · ช่องโล่ง {_w2[2]}', (_w2[0] is None or _h.get('ANSI31') == _w2[0]) and _eo.get('text') == _w2[1] and _eo.get('regions') == _w2[2], (dict(_h), _eo))
    # ก้อน 4b-3 ของที่มองเห็น (10 ธ.ค. 2569): ป้ายชาย/หญิง/คนพิการ · ประตู DR2 · สุขภัณฑ์รูปด้าน (เฉพาะเมื่อมีคลังบล็อก _claude_kb)
    _fx = einfo.get('elev_fx') or {}
    _sg = sorted(i.dxf.name for i in emsp.query('INSERT[layer=="A-ELEV-SIGN"]'))
    _fxw = {'A.3.01': 8, 'A.3.02': 3, 'A.3.03': 0, 'A.3.04': 2}[_sh] if _fx.get('kb') else 0
    check(f'{_sh}: ป้าย {3 if _sh == "A.3.01" else 0} · ประตู · สุขภัณฑ์ {_fxw}', _sg == (['UD-EL-SIGN-ACC', 'UD-EL-SIGN-F', 'UD-EL-SIGN-M'] if _sh == 'A.3.01' else [])
          and (_fx.get('door', 0) > 10) == (_sh == 'A.3.01') and _fx.get('fixture') == _fxw, (_sg, _fx))
    check(f'{_sh}: ลายวัสดุ {_want}', all(_h.get(k) == v for k, v in _want.items()) and (_sh != 'A.3.01' or _h.get('AR-SAND', 0) >= 2), dict(_h))
    # ก้อน 4c-1 ป้ายวัสดุ (10 ธ.ค. 2569): กติกาอัตโนมัติ + drawing.elev_tags ปรับตรงต้นฉบับ (ด้าน 1–4 = 15/6/4/8 ป้าย)
    _wt = collections.Counter(a.dxf.text for i_ in emsp.query('INSERT[name=="UD-WALL-TAG"]') for a in i_.attribs)
    _wtw = {'A.3.01': {'1': 6, '3': 1, '4': 4, '6': 1, '7': 3}, 'A.3.02': {'1': 4, '3': 1, '7': 1}, 'A.3.03': {'1': 4}, 'A.3.04': {'1': 5, '5': 2, '7': 1}}[_sh]
    _wta = {'A.3.01': 15, 'A.3.02': 7, 'A.3.03': 5, 'A.3.04': 9}[_sh]   # รอบ 4: รางบานเลื่อนทึบ (+1 ด้าน 1 ลบด้วย elev_tags) · เสา|ผนังหลังรวมผืน (−1 ด้าน 3)
    # ก้อน 4c-2/3 ป้ายชี้ + callout + ป้ายประตู (10 ธ.ค. 2569 · ต้นฉบับ ท12)
    _nw = {'A.3.01': ['RF-CAP', 'RF-FA', 'RL-A2', 'D.1', 'D.2', 'D.3', 'T.1', 'R.1'], 'A.3.02': ['RF-CAP', 'RF-FA'], 'A.3.03': ['RF-CAP', 'RF-FA', 'roof:R1'], 'A.3.04': ['RF-CAP', 'RF-FA']}[_sh]
    _co = sorted(a.dxf.text for i_ in emsp.query('INSERT[name=="UD-CALLOUT"]') for a in i_.attribs if a.dxf.tag == 'NO')
    check(f'{_sh}: ป้ายชี้ {_nw} · callout {len(_co)} · ป้ายประตู {int(_sh == "A.3.01")}', einfo.get('elev_notes') == _nw and _co == sorted(x for x in _nw if '.' in x)
          and einfo.get('door_tags') == int(_sh == 'A.3.01'), (einfo.get('elev_notes'), _co, einfo.get('door_tags')))
    # ก้อน 4c-4 มิติย่อย (10 ธ.ค. 2569): อัตโนมัติ + drawing.elev_dims ท12 ตรง DIMENSION ต้นฉบับทุกเส้น
    _dw = {'A.3.01': [0.1, 0.1, 0.1, 0.1, 0.15, 0.7, 1.2, 1.4, 1.5, 1.5, 2.8, 2.95, 3.6], 'A.3.02': [0.25, 0.4, 0.5, 0.7, 0.8, 1.8, 2.35, 2.8],
           'A.3.03': [0.3, 0.4, 0.5, 1.0, 2.6], 'A.3.04': [0.35, 0.4, 0.4, 0.4, 0.5, 0.6, 0.8, 0.8, 0.95, 1.8, 1.9, 2.35, 2.6]}[_sh]
    _ed = einfo.get('elev_dims') or {}
    check(f'{_sh}: มิติย่อย {len(_dw)} เส้นตามต้นฉบับ', sorted(_ed.get('vals') or []) == _dw and _ed.get('auto', 0) > 0, _ed.get('vals'))
    check(f'{_sh}: ป้ายวัสดุ {dict(_wtw)} (อัตโนมัติ {_wta})', dict(_wt) == _wtw and (einfo.get('elev_tags') or {}).get('auto') == _wta, (dict(_wt), einfo.get('elev_tags')))

# ก้อน 5c-5 รูปตัด (11 ธ.ค. 2569): สัญลักษณ์ชื่อรูปตัด สามเหลี่ยม+วงกลม · callout T.1/T.2 (A.6.05 แผ่นเดียวกับรูปด้าน · Earth 22 ธ.ค. 2569) · ดูแบบขยายรางตื้น · แบบขยายชายคา/รางตื้น 1:10
_cow = {'A.4.01': [], 'A.4.02': ['T.1', 'T.2'], 'A.4.03': [], 'A.4.04': [], 'A.4.05': ['T.1'], 'A.4.06': []}
_dtw = {'A.4.01': ['eave', 'gutter'], 'A.4.02': ['eave'], 'A.4.03': [], 'A.4.04': [], 'A.4.05': [], 'A.4.06': []}
for _sh in sorted(_cow):
    sdoc = ezdxf.readfile(drawdxf.TEMPLATE); sinfo = drawdxf.PAGES[_sh](sdoc, m); smsp = sdoc.modelspace()
    _tc = list(smsp.query('CIRCLE[layer=="A-ANNO-TITL"]')); _th = list(smsp.query('HATCH[layer=="A-ANNO-TITL"]'))
    _tt = sorted(t.dxf.text for t in smsp.query('TEXT[layer=="A-ANNO-TITL"]') if t.dxf.color in (2, 5) and t.dxf.text.startswith(('A', 'B', 'C', 'D', 'E', 'F')))
    check(f'{_sh}: สัญลักษณ์รูปตัด วงกลม 1 + แรเงา 1 + {_tt}', len(_tc) == 1 and len(_th) == 1 and _sh in _tt, (len(_tc), len(_th), _tt))
    _co = sorted((a.dxf.text for i_ in smsp.query('INSERT[name=="UD-CALLOUT"]') for a in i_.attribs if a.dxf.tag in ('NO', 'SH')))
    check(f'{_sh}: callout {_cow[_sh]} อ้าง A.6.05', _co == sorted(_cow[_sh] + ['A.6.05'] * len(_cow[_sh])), _co)
    if _sh == 'A.4.03':                                  # โซ่มิติกริด 1–2 รวมได้ 4.20 (ผลตรวจแบบ A-07)
        _r = sorted((round(min(d.dxf.defpoint2.x, d.dxf.defpoint3.x), 3), round(d.get_measurement(), 3)) for d in smsp.query('DIMENSION') if abs(d.dxf.angle) < 1)
        check('A.4.03: มิติผนังกั้น 0.10 ในโซ่มิติล่าง', any(abs(v - 0.10) < 1e-3 for _, v in _r), _r)
        _fl = [e.dxf.text for e in sdoc.blocks['UD-A3-FRAME'] if e.dxftype() == 'TEXT']
        check('กรอบ: sheet.hide เอาช่องวิศวกรไฟฟ้าออก (Earth 22 ธ.ค. 2569)', 'วิศวกรไฟฟ้า' not in _fl and 'วิศวกร' in _fl, _fl)
    _gr = [x for x in sinfo.get('sect_notes') or [] if x.startswith('gutter:')]
    check(f'{_sh}: ดูแบบขยายรางตื้น', _gr == (['gutter:S-GUT-F'] if _sh in ('A.4.01', 'A.4.02') else []), sinfo.get('sect_notes'))
    check(f'{_sh}: แบบขยาย {_dtw[_sh]}', sorted(sinfo.get('details') or {}) == _dtw[_sh], sinfo.get('details'))


# ก้อน 6a แบบขยาย A.6.03 แปลนตำแหน่งสุขภัณฑ์ (13 ธ.ค. 2569 · ต้นฉบับ ท12 PDF หน้า 19)
fdoc = ezdxf.readfile(drawdxf.TEMPLATE); finfo = drawdxf.PAGES['A.6.03'](fdoc, m); fmsp = fdoc.modelspace()
check('A.6.03: มาตราส่วน 1:50 พอดีกรอบ · ตาราง 15 แถว · ลูกศร SLOPE 11', (finfo['scale'], finfo['fits'], finfo['table_rows'], finfo['slopes']) == (50, True, 15, 11), (finfo['scale'], finfo['fits'], finfo['table_rows'], finfo['slopes']))
_lab = collections.Counter(t.dxf.text for t in fmsp.query('TEXT[layer=="A-ANNO-TEXT"]') if t.dxf.color == 4)
check('A.6.03: รหัสสุขภัณฑ์ครบ (K.2 นอกอาคารไม่ติด)', all(_lab[k_] == v_ for k_, v_ in {'WC.': 9, 'CS.': 9, 'UR.': 6, 'LAV.2': 10, 'LAV.1': 1, 'K.1': 11, 'K.2': 2, 'FD.': 9, 'M.1': 1, 'M.2': 2, 'M.3': 2, 'RAL.1': 1, 'RAL.2': 1, 'RAL.3': 1, 'RAL.4': 2}.items()), dict(_lab))
_dv = collections.Counter(round(d.get_measurement(), 2) for d in fmsp.query('DIMENSION'))
check('A.6.03: มิติห้องส้วม 8×(1.00 0.35 0.50) · โถปัสสาวะ 0.80×2 · ก๊อกผนัง 0.50×2 · กริด', _dv[1.0] == 8 and _dv[0.35] == 8 and _dv[0.8] >= 2 + 2 * 2 + 2 and _dv[10.8] == 1 and _dv[5.8] == 1 and _dv[2.7] == 2, dict(_dv))
check('A.6.03: ไม่มีเลขประตู/ป้ายห้อง/ป้ายผนัง/แนวตัด', not list(fmsp.query('INSERT[name=="UD-RM-TAG"]')) and not list(fmsp.query('INSERT[name=="UD-WALL-TAG"]')) and not list(fmsp.query('INSERT[layer=="A-ANNO-SECT"]')) and finfo['door_tags'] == 0)

# ก้อน 6c แบบขยาย A.6.04 เคาน์เตอร์ แปลน+รูปตัด 1:25 (14–17 ธ.ค. 2569 · ต้นฉบับ ท12 PDF หน้า 20)
cdoc = ezdxf.readfile(drawdxf.TEMPLATE); cinfo = drawdxf.PAGES['A.6.04'](cdoc, m); cmsp = cdoc.modelspace(); _cx = cinfo['sect_X']
_cd = collections.Counter(round(d.get_measurement(), 2) for d in cmsp.query('DIMENSION'))
_ct = collections.Counter(e.dxf.text for e in cmsp.query('TEXT'))
check('A.6.04: แปลนใช้รหัส T.3 ไม่ซ้ำรูปด้าน T.1/T.2 · ผิวเคาน์เตอร์หนา 0.02 (ผลตรวจแบบ A-05 A-06)', _ct['T.3'] == 1 and any('แกรนิตโต้ หนา 0.02 ม.' in t for t in _ct), '')
check('A.6.04: 1:25 · ตาราง 5 แถว · แนวตัดหักมุม 4 จุด · T.1/T.2', cinfo['scale'] == 25 and cinfo['table_rows'] == 5 and len(cinfo['sect_line']) == 4 and (_ct['T.1'], _ct['T.2']) == (1, 1), (cinfo['table_rows'], cinfo['sect_line']))
check('A.6.04: มิติแปลน 2.70/1.80/1.20/0.60/0.35/0.15 · รูปตัดช่องอ่าง 0.07/0.41/0.12 · 0.71 · 3.10', all(_cd[v] >= 1 for v in (2.7, 1.8, 1.2, 0.6, 0.35, 0.15, 0.07, 0.41, 0.12, 0.71, 3.1)), dict(_cd))
check('A.6.04: รูปตัดเหล็ก (คานใต้แผ่น · ชิ้นแผ่นฝั่งในแบ่งด้วยช่องอ่าง) · ป้ายชี้ ≥ 5 (ไม่มี KB: ท่อน้ำทิ้งไม่มีอ่างให้ชี้) · ย้ายครบ', _cx['bars']['lintel'] and len(_cx['bars']['pieces'][0]) == 2 and _cx['notes'] >= (5 if os.environ.get('UD_KB_DRAWING') else 4) and _cx['translate_fail'] == 0, _cx['bars'])

# ก้อน 6d A.6.05 รูปด้านเคาน์เตอร์ T.1/T.2 1:25 (17 ธ.ค. 2569 · ต้นฉบับ ท12 PDF หน้า 21)
edoc = ezdxf.readfile(drawdxf.TEMPLATE); einfo = drawdxf.PAGES['A.6.05'](edoc, m); emsp = edoc.modelspace()
_ed = collections.Counter(round(d.get_measurement(), 2) for d in emsp.query('DIMENSION'))
check('A.6.05: T.1/T.2 1:25 · ย้ายครบ · ระดับพื้น +0.25/+0.20', einfo['scale'] == 25 and all(einfo[t]['translate_fail'] == 0 for t in ('T.1', 'T.2')) and (einfo['T.1']['floor'], einfo['T.2']['floor']) == (0.25, 0.2), {t: einfo[t]['floor'] for t in ('T.1', 'T.2')})
check('A.6.05: มิติ 3.05/3.10 · 1.80/1.65/1.20/1.70 · 1.50/2.20 · 2.70 · 0.66/0.71 · ป้าย 1.25', all(_ed[v] >= 1 for v in (3.05, 3.1, 1.8, 1.65, 1.2, 1.7, 1.5, 2.2, 2.7, 0.66, 0.71, 1.25)), dict(_ed))
check('A.6.05: MIRROR ×2 · callout D.2 · บัว · ท่อ PVC 2+3 (มี KB)', sum(1 for e in emsp.query('TEXT') if e.dxf.text == 'MIRROR') == 2 and 'D.2' in einfo['T.1']['notes'] and 'AC-MD' in einfo['T.1']['notes']
      and (not os.environ.get('UD_KB_DRAWING') or ('PVC×2' in einfo['T.1']['notes'] and 'PVC×3' in einfo['T.2']['notes'])), (einfo['T.1']['notes'], einfo['T.2']['notes']))
check('A.6.05: ป้ายผิว T.1 (7 · 4×2 · 1×4) · T.2 ผนังตัด 6', (sorted(t.split('@')[0] for t in einfo['T.1']['tags']) == ['1', '1', '1', '1', '4', '4', '7'] or not os.environ.get('UD_KB_DRAWING') and len(einfo['T.1']['tags']) >= 6) and len(einfo['T.2']['tags']) >= 17, (einfo['T.1']['tags'], len(einfo['T.2']['tags'])))

# ก้อน 6e A.6.01 รายการสุขภัณฑ์ + มาตรฐานการติดตั้ง + รูปด้านห้องน้ำคนพิการ (20 ธ.ค. 2569 · ต้นฉบับ ท12 PDF หน้า 17)
adoc = ezdxf.readfile(drawdxf.TEMPLATE); ainfo = drawdxf.PAGES['A.6.01'](adoc, m); amsp = adoc.modelspace()
check('A.6.01: ตาราง 15 รายการ (LAV.1 2 · LAV.2 2 · UR. 3 · FD. RAL. บีบให้จบ 1 บรรทัด) · ขอบล่าง 140.4 มม. ตามต้นฉบับ ไม่ทับรูปมาตรฐานการติดตั้ง', len(ainfo['table']) == 15 and {'LAV.1:2', 'LAV.2:2', 'UR.:3', 'FD.:1', 'RAL.1:1', 'RAL.2:1', 'RAL.3:1', 'RAL.4:1'} <= set(ainfo['table']) and abs(ainfo['table_bottom_mm'] - 140.35) < 0.05, (ainfo['table'], ainfo['table_bottom_mm']))
check('A.6.01: มาตรฐานติดตั้งตรงโมเดล (ไม่มีคำเตือน)', ainfo['standard']['warn'] == [], ainfo['standard'])
_ad = collections.Counter(round(d.get_measurement(), 2) for d in amsp.query('DIMENSION'))
check('A.6.01: รูปด้านคนพิการ 3 รูป · มิติ 0.50/0.55/0.95/0.45/0.90/0.15/1.10', isinstance(ainfo['views'], dict) and len(ainfo['views']) == 3
      and all(_ad[v_] >= 1 for v_ in (0.55, 0.95, 0.45, 0.9, 0.15, 1.1)) and _ad[0.5] >= 4, dict(_ad))

# ก้อน 6f A.5.01 แบบขยายทางลาด แปลน + รูปตัด X 1:25 / Y 1:10 (20 ธ.ค. 2569 · ต้นฉบับ ท12 PDF หน้า 16)
rdoc = ezdxf.readfile(drawdxf.TEMPLATE); rinfo = drawdxf.PAGES['A.5.01'](rdoc, m); rmsp = rdoc.modelspace()
def _dv(d):
    ov = d.get_dim_style().dxf.get('dimlfac', 1.0)
    try: ov = d.override().get('dimlfac', ov)
    except Exception: pass
    return round(d.get_measurement() * ov, 2)
_rd = collections.Counter(_dv(d) for d in rmsp.query('DIMENSION'))
check('A.5.01: แปลน มิติ 7 · ป้ายคัน 3 · ป้ายชี้ทางลาด', rinfo['plan_dims'] == 7 and rinfo['curb_tags'] == 3 and rinfo['note'] == 'ทางลาดพื้นผิวทรายล้าง', (rinfo['plan_dims'], rinfo['curb_tags'], rinfo['note']))
check('A.5.01: รูปตัด X (มิติ 8 · ป้ายห้อง 2 · SLOPE · ไม่เห็นอาคาร dmax −0.1) · Y 1:10 (มิติ 5 · ป้ายห้อง 1 · ระดับ 2 · ป้าย 6)',
      rinfo['sect_X']['dims'] == 8 and rinfo['sect_X']['room_tags'] == 2 and rinfo['sect_X'].get('slope') == 1 and rinfo['sect_X']['dmax'] == -0.1
      and rinfo['sect_Y']['dims'] == 5 and rinfo['sect_Y']['room_tags'] == 1 and rinfo['sect_Y'].get('levels') == 2 and rinfo['sect_Y']['wall_tags'] == 1
      and rinfo['sect_X']['translate_fail'] == 0 and rinfo['sect_Y']['translate_fail'] == 0, {k_: rinfo[k_] for k_ in ('sect_X', 'sect_Y')})
check('A.5.01: ค่ามิติตามต้นฉบับ (Y ใช้ dimlfac 0.4)', all(_rd[v_] >= 1 for v_ in (2.4, 1.1, 0.1, 3.6, 0.9, 1.0, 0.05, 0.2, 0.25)) and _rd[2.5] == 0, dict(_rd))
check('A.6.01: RAL.3 สูง 0.70 (Earth 20 ธ.ค. 2569)', _ad[0.7] >= 1, dict(_ad))

# ก้อน 7 A.7.01 แบบขยายประตู + ป้าย D.1–D.3 (20 ธ.ค. 2569 · ต้นฉบับ ท12 PDF หน้า 22)
ddoc = ezdxf.readfile(drawdxf.TEMPLATE); dinfo = drawdxf.PAGES['A.7.01'](ddoc, m); dmsp = ddoc.modelspace()
_dd = collections.Counter(_dv(d) for d in dmsp.query('DIMENSION'))
check('A.7.01: ประตู 1 บานเปิด (มิติ 6 ตาราง 6 แถว) · ประตู 2 บานเลื่อน (มิติ 9 ตาราง 7 แถว · ป้าย D.3 สูง 1.737 จากพื้น ตามต้นฉบับ)',
      dinfo['doors']['DR1'] == {'style': 'swing', 'dims': 6, 'rows': 6} and dinfo['doors']['DR2']['dims'] == 9 and dinfo['doors']['DR2']['rows'] == 7
      and dinfo['doors']['DR2']['sign_z'] == 1.737 and dinfo['overflow'] == [], dinfo['doors'])
check('A.7.01: ค่ามิติ (ประตู + ป้าย 1:15 dimlfac)', all(_dd[v_] >= 1 for v_ in (0.8, 0.7, 2.15, 2.0, 0.1, 2.1, 1.1, 1.0, 0.95)) and _dd[0.5] == 4 and _dd[0.3] == 2, dict(_dd))
check('A.7.01: กรอบเลื่อนตามจุดตั้งกรอบต้นฉบับ (align_point)', abs(dinfo['frame'][0] - 0.0984) < 1e-3 and abs(dinfo['frame'][1] - 0.01668) < 1e-3, dinfo['frame'])

# แบบโครงสร้าง S.2.01 แปลนฐานราก เสาตอม่อ (20 ธ.ค. 2569 · ต้นฉบับ ท12 PDF หน้า 23 · ซ้อนภาพตรง < 0.5 มม.)
sdoc = ezdxf.readfile(drawdxf.TEMPLATE); sinfo = drawdxf.PAGES['S.2.01'](sdoc, m); smsp = sdoc.modelspace()
_sd = collections.Counter(round(d.get_measurement(), 2) for d in smsp.query('DIMENSION'))
_st = collections.Counter(e.dxf.text for e in smsp.query('TEXT[layer=="S-ANNO-TEXT"]'))
check('S.2.01: ฐาน 12 · ป้าย F1,C1 ×8 F2,C1 ×4 (ตอม่ออย่างเดียว 2A 3A = C1)', sinfo['footings'] == 12 and _st == {'F1,C1': 8, 'F2,C1': 4}, (sinfo, dict(_st)))
check('S.2.01: มิติกริด 7 + ขนาดฐาน 4', sinfo['grid_dims'] == 7 and sinfo['footing_dims'] == 4 and _sd[1.2] == 2 and _sd[0.9] == 2 and _sd[10.8] == 1, dict(_sd))
_sl = {e.dxf.layer for e in smsp}
check('S.2.01: ไม่มีชั้น A- (เปลี่ยนเป็น S-)', not any(l.startswith('A-') for l in _sl) and {'S-FNDN', 'S-REBR', 'S-COLS', 'S-CONC-HATC', 'S-GRID'} <= _sl, sorted(_sl))
_rb = [e for e in smsp.query('LWPOLYLINE[layer=="S-REBR"]')]
check('S.2.01: ตะแกรง F1 9 เส้น (กรอบ + 7×2) F2 5 เส้น (กรอบ + 3×2)', len(_rb) == 8 * 15 + 4 * 7, len(_rb))

# S.2.02 แปลนคาน เสา พื้น (20 ธ.ค. 2569 · ต้นฉบับ ท12 PDF หน้า 24: ป้าย GS 27 · ป้ายคาน 29)
bdoc = ezdxf.readfile(drawdxf.TEMPLATE); binfo = drawdxf.PAGES['S.2.02'](bdoc, m); bmsp = bdoc.modelspace()
_bt = collections.Counter(e.dxf.text for e in bmsp.query('TEXT[layer=="S-ANNO-TEXT"]'))
check('S.2.02: คาน 55 · เสา 10 · ตอม่อเปล่า 2 · ป้าย GS 27 ป้ายคาน 29 · RAMP', binfo['beams'] == 55 and binfo['cols'] == 10 and binfo['peds_only'] == 2
      and _bt['GS'] == 27 and _bt['B1'] + _bt['B2'] == 29 and _bt['RAMP'] == 1, (binfo, dict(_bt)))
_bd = collections.Counter(round(d.get_measurement(), 2) for d in bmsp.query('DIMENSION'))
check('S.2.02: มิติแกนคาน/ทางลาด (2.40 1.20 · ขอบทางเดิน 1.10)', _bd[2.4] == 1 and _bd[1.2] == 1 and _bd[1.1] >= 8 and binfo['axis_dims'] == 23, dict(_bd))
_bl = {e.dxf.layer for e in bmsp}
check('S.2.02: ไม่มีชั้น A-', not any(l.startswith('A-') for l in _bl), sorted(_bl))

# S.2.03–S.2.05 แปลนโครงหลังคาเหล็ก + แบบขยาย TRUSS (20 ธ.ค. 2569 · ต้นฉบับ ท12 PDF หน้า 25–27)
_si = {}
for _p in ('S.2.03', 'S.2.04', 'S.2.05'):
    _d = ezdxf.readfile(drawdxf.TEMPLATE); _si[_p] = (drawdxf.PAGES[_p](_d, m), _d.modelspace())
check('S.2.03: ป้าย 9 (อะเส 4 + T1 + ดั้ง 4) · + เสา 10 · ตาราง 6 แถว', _si['S.2.03'][0]['tags'] == 9 and _si['S.2.03'][0]['col_marks'] == 10 and _si['S.2.03'][0]['legend'] == ['CX', 'T1', '1', '2', '3', '4'], _si['S.2.03'][0])
check('S.2.04: ป้ายเบอร์ 2 (อะเสบน 1 + T1) + อ้าง S.2.03 3 จุด (อะเสล่าง C 1 4) · truss 32 ชิ้น · ชื่อรูป 2', _si['S.2.04'][0]['tags'] == 2 and _si['S.2.04'][0]['ref_notes'] == 3 and _si['S.2.04'][0]['truss']['members'] == 32
      and sum(1 for e in _si['S.2.04'][1].query('TEXT[layer=="S-ANNO-TITL"]') if e.dxf.color == 4) == 2, _si['S.2.04'][0])
_td = collections.Counter(d.dxf.text for d in _si['S.2.04'][1].query('DIMENSION'))
check('S.2.04: มิติ truss 4EQ = 4.20 / 2EQ = 2.30 / 4EQ = 4.30', all(_td[t_] == 1 for t_ in ('4EQ = 4.20', '2EQ = 2.30', '4EQ = 4.30')), dict(_td))
_tl = [e.dxf.text for e in _si['S.2.04'][1].query('TEXT[layer=="S-ANNO-TEXT"]') if 'เหล็กกล่อง' in e.dxf.text and 'แป' not in e.dxf.text]
check('S.2.04: ป้ายขนาด truss ครบ (คอร์ดบน/ล่าง ตั้งริม 75x75x3.2 · ที่เหลือ 38x38x1.6)', sorted(_tl) == sorted([
    'คอร์ดบน เหล็กกล่อง 75x75x3.2 มม.', 'คอร์ดล่างและตั้งริม เหล็กกล่อง 75x75x3.2 มม.', 'ตั้งริม เหล็กกล่อง 75x75x3.2 มม.', 'ตั้งและค้ำที่เหลือ เหล็กกล่อง 38x38x1.6 มม.']), _tl)
check('S.2.05: ป้าย 3 (จันทัน 1 + แป 2 กลุ่ม)', _si['S.2.05'][0]['tags'] == 3, _si['S.2.05'][0])
check('S.2.03–05: ไม่มีชั้น A-', not any(e.dxf.layer.startswith('A-') for _, ms_ in _si.values() for e in ms_), '')

# S.2.04 มุม truss เสมอ (Earth 20 ธ.ค. 2569): คอร์ดล่างยืดถึงผิวนอกเสาปลาย · ไม่มีเส้น truss เลยผิวนอกเสาปลาย
_tp = [p_ for e in _si['S.2.04'][1].query('LWPOLYLINE[layer=="S-STEL"]') if e.dxf.color == 2 for p_ in e.get_points('xy')]
_bot = min(y for _, y in _tp); _botx = [x for x, y in _tp if abs(y - _bot) < 1e-6]
check('S.2.04: มุม truss เสมอ — ขอบล่างคอร์ดล่าง −0.0375 … 10.8375', abs(min(_botx) + 0.0375) < 1e-6 and abs(max(_botx) - 10.8375) < 1e-6, (min(_botx), max(_botx)))

# S.3.01 แบบขยายฐานราก F1 F2 + แผ่นเหล็กหัวเสา (20 ธ.ค. 2569 · ต้นฉบับ ท12 PDF หน้า 28)
_d = ezdxf.readfile(drawdxf.TEMPLATE); _fi = drawdxf.PAGES['S.3.01'](_d, m); _fm = _d.modelspace()
_ft = collections.Counter(e.dxf.text for e in _fm.query('TEXT'))
_fd = collections.Counter(d.dxf.text for d in _fm.query('DIMENSION'))
check('S.3.01: ฐาน F1 F2 + แผ่นหัวเสา · 1:20', _fi['footing_types'] == ['F1', 'F2'] and _fi['plate'] and _fi['scale'] == 20, _fi)
check('S.3.01: ป้ายตะแกรงปัดขึ้น 0.05 (F1 @0.15 · F2 @0.20)', _ft['9-DB 12มม. @0.15 ม.'] == 2 and _ft['5-DB 12มม. @0.20 ม.'] == 2
      and _fd['9-DB 12mm. @0.15'] == 2 and _fd['5-DB 12mm. @0.20'] == 2, (dict(_ft), dict(_fd)))
check('S.3.01: DOWEL ทาบ 0.65 · หมายเหตุดิน 10 · Plate/J-Bolt', _ft['(ทาบ 0.65 ม.)'] == 2 and _ft['ไม่น้อยกว่า 10 ตัน/ตร.ม'] == 2
      and _ft['Plate 200x200x9 มม'] == 1 and _ft['10x300 มม'] == 1 and _fd['1.20x1.20'] == 1 and _fd['0.90x0.90'] == 1, dict(_ft))
check('S.3.01: ชื่อรูป 3 · มาตราส่วน 1 : 20 ×2 + 1 : 10', sum(1 for e in _fm.query('TEXT[layer=="S-ANNO-TITL"]') if e.dxf.color == 4) == 3
      and _ft['1 : 20'] == 2 and _ft['1 : 10'] == 1, '')
check('S.3.01: ขาเดือยในโมเดลพอดีฐาน (F2 0.20 · Earth 20 ธ.ค.) — ไม่ต้องตัดในแบบ', 'dowel_leg_cut' not in _fi, _fi.get('dowel_leg_cut'))
check('S.3.01: ไม่มีชั้น A-', not any(e.dxf.layer.startswith('A-') for e in _fm), '')

# S.3.02 แบบขยายเสา/คาน 1:20 · ทางลาด 1:10 · พื้น GS ใน/นอก 1:15 (21 ธ.ค. 2569 · ต้นฉบับ ท12 PDF หน้า 29)
_d = ezdxf.readfile(drawdxf.TEMPLATE); _si2 = drawdxf.PAGES['S.3.02'](_d, m); _sm = _d.modelspace()
_st = collections.Counter(e.dxf.text for e in _sm.query('TEXT'))
check('S.3.02: เสา C1 · คาน B1 B2 · ทางลาด · GS ใน/นอก · 1:20', _si2['col_types'] == ['C1'] and _si2['beam_types'] == ['B1', 'B2'] and _si2['ramp']
      and _si2['gs_in'] and _si2['gs_out'] and _si2['scale'] == 20, _si2)
check('S.3.02: ป้ายเหล็กแบบเดียว (4-DB 16mm. · RB 6mm.@0.20 m.) ตามโมเดล', _st['4-DB 16mm.'] == 1 and _st['8-DB 16mm.'] == 1 and _st['RB 6mm.@0.20 m.'] == 1
      and _st['RB 6mm.@0.25 m.'] == 2 and _st['3-DB 16mm.'] == 1 and _st['2-DB 16mm.'] == 3 and _st['RB 6mm.@0.15 m.'] == 2, dict(_st))
check('S.3.02: ป้ายระดับตารางเสา (drawing.struct.col_table_labels)', _st['พื้นห้องน้ำ'] == 2 and _st['อะเส'] == 1 and _st['ตอม่อ'] == 1, '')
check('S.3.02: ทางลาด RB9 ×2 · RB12 · mesh · ระดับ +0.25', _st['RB 9mm.@0.20 m.'] == 2 and _st['RB 12mm.@0.20 m.'] == 1
      and _st['WIRE MESH Ø4mm.@0.20 m.#'] == 2 and _st['+0.25'] == 1, '')
check('S.3.02: เหล็กทางลาดมีระยะหุ้ม (เหล็กรูป C — Earth 21 ธ.ค.)', 'ring_clamped' not in _si2, _si2.get('ring_clamped'))
check('S.3.02: ชื่อรูป 5 · มาตราส่วน 1 : 20 ×2 · 1 : 10 · 1 : 15 ×2', sum(1 for e in _sm.query('TEXT[layer=="S-ANNO-TITL"]') if e.dxf.color == 4) == 5
      and _st['1 : 20'] == 2 and _st['1 : 10'] == 1 and _st['1 : 15'] == 2, '')
check('S.3.02: ไม่มีชั้น A-', not any(e.dxf.layer.startswith('A-') for e in _sm), '')

# ระยะหุ้มในรูป = S.1.01 (Earth 21 ธ.ค. 2569: คาน/เสา 0.025 · ตอม่อ 0.05 วัดถึงขอบนอกปลอก)
from structural import fdetail as _fd, sdetail as _sd
_cv = _fd.cover(m); _g = _fd.geo({'b': 1.2, 'h': 0.25}, {'bars_x': [9, 12], 'bars_y': [9, 12], 'dowel': [4, 16, 0]}, {'b': 0.3, 'rb': {'main': [8, 16], 'stirrup': [6, 0.25]}})
_w = lambda d: max(d / 1000 * 50, _fd.MIN_W)
check('ระยะหุ้มตอม่อ S.3.01 ถึงขอบนอกปลอก = S.1.01 (0.05)', _cv['pedestal'] == 0.05 and abs((_g['pb'] - _g['xm'] - _w(16) / 2 - _w(6)) / 50 - 0.05) < 1e-6, _g)
check('S.3.01/S.3.02 ใช้ค่าหุ้มชุดเดียวกับ S.1.01 (แก้ drawing.struct.s101 แล้วตาม)', _fd.cover({'drawing': {'struct': {'s101': {'cover': {'pedestal': 0.06}}}}}) == dict(_cv, pedestal=0.06), '')

# S.1.01 รายการประกอบแบบโครงสร้าง (21 ธ.ค. 2569 · รูปแบบ A.0.01 ต้นฉบับ ท12 · ค่าจากโมเดล + drawing.struct.s101)
from structural import notes as _nt
from common.core import text_w as _tw
_d = ezdxf.readfile(drawdxf.TEMPLATE); _ni = drawdxf.PAGES['S.1.01'](_d, m); _nm = _d.modelspace()
_nt_all = ' '.join(e.dxf.text for e in _nm.query('TEXT[layer=="S-ANNO-TEXT"]'))
check('S.1.01: 1:50 · 6 หัวข้อ · 1 คอลัมน์ · ไม่มีคำเตือน', _ni['scale'] == 50 and _ni['sections'] == 6 and _ni['columns'] == 1 and not _ni['warnings'], _ni)
check('S.1.01: ค่าจากโมเดล (240 ลูกบาศก์ · 10 ตัน · ทราย 0.10 คอนกรีตหยาบ 0.05 · เดือย 0.65 · เสาเอ็น 2-RB 9 @0.20)',
      all(s in _nt_all for s in ('240 กก./ตร.ซม.', 'ลูกบาศก์ 0.15x0.15x0.15', '10 ตัน/ตร.ม.', 'หนา 0.10 ม.', 'หนา 0.05 ม.', 'ทาบ 0.65 ม.', '2-RB 9 มม.', '@0.20 ม.', 'S.3.03')), '')
check('S.1.01: ค่าที่ Earth กำหนด (SR24 SD40 SSC400 · หุ้ม 0.075/0.05/0.05/0.025 · ทาบ 40/48)',
      all(s in _nt_all for s in ('SR24', 'SD40', 'SSC400', '0.075 ม.', 'รวมคานคอดิน 0.025 ม.', '40 เท่า', '48 เท่า')), '')
check('S.1.01: เหล็กกล่อง STKR400 มอก. 107-2566 + ข้อคลุม มอก. (ผลตรวจรอบ 1.1 S-02)', 'STKR400 ตาม มอก. 107-2566' in _nt_all and 'ให้เป็นไปตามมาตรฐานผลิตภัณฑ์อุตสาหกรรมนั้น' in _nt_all, '')
check('S.1.01: ไม่มีอักขระที่ cordia.shx ไม่มี (× ·)', '×' not in _nt_all and '·' not in _nt_all, '')
_over = [e.dxf.text[:20] for e in _nm.query('TEXT[layer=="S-ANNO-TEXT"]')
         if e.dxf.insert.x + _tw(e.dxf.text, e.dxf.height * e.dxf.width) > _nt.COL_X0 + _nt.COL_W + 1e-6]
check('S.1.01: ข้อความไม่ล้นคอลัมน์', not _over, _over)
_m2 = json.loads(json.dumps(m)); _m2['drawing']['struct']['s101'] = {'cover': {'other': 0.03}, 'sections': None}
check('S.1.01: drawing.struct.s101 แก้ค่าได้', 'รวมคานคอดิน 0.03 ม.' in ' '.join(sum((i for _, i in _nt.sections(_m2)[0]), [])), '')

# A.0.01 รายละเอียดประกอบแบบทั่วไป (22 ธ.ค. 2569 · ต้นฉบับ ท12 แก้ตามที่ Earth เลือกใน docs/a001_conflicts.md · ค่าจากโมเดล)
from general import notes as _gn
_d = ezdxf.readfile(drawdxf.TEMPLATE); _gi = drawdxf.PAGES['A.0.01'](_d, m); _gm = _d.modelspace()
_gt = [e for e in _gm.query('TEXT[layer=="A-ANNO-TEXT"]')]; _ga = ' '.join(e.dxf.text for e in _gt)
check('A.0.01: 1:50 · 14 หัวข้อ · 2 คอลัมน์ · ไม่มีคำเตือน · ไม่มีชั้น S-', _gi['scale'] == 50 and _gi['sections'] == 14 and _gi['columns'] == 2 and not _gi['warnings']
      and not any(e.dxf.layer.startswith('S-') for e in _gm), _gi)
check('A.0.01: ค่าจากโมเดล (240 กก./ตร.ซม. · เสาเอ็น 2-RB 9 @0.20 · หนวดกุ้ง ยาว 0.30 @0.50/@0.40 · ท่อ 4" 2" 1" 1/2" · ถัง 2,000 ลิตร · ปั๊ม 300 วัตต์)',
      all(x in _ga for x in ('240 กก./ตร.ซม.', '2-RB 9 มม.', '@0.20 ม.', 'S.3.03', 'ยาว 0.30 ม. @0.50 ม. (ผนังอิฐ) @0.40 ม. (ผนังบล็อก)', 'โสโครก (ส้วม) PVC 4 นิ้ว',
                              'น้ำทิ้ง PVC 2 นิ้ว', 'สุขภัณฑ์ PVC 1 นิ้ว', 'สุขภัณฑ์ PVC 1/2 นิ้ว', '2,000 ลิตร', '300 วัตต์', 'WAVE, DOS, ADVANCED', 'MAZUMA', 'BLUESCOPE, COOLMATE, BSI', 'AQUA, WAVE, COTTO, DOS')), '')
check('A.0.01: ตามที่ Earth เลือก (เดินลอย · มอก. · อะคริลิก · รองพื้นกันสนิม 1 ทับหน้า 2 · คณะกรรมการตรวจรับพัสดุ · A.6.01) ไม่มีข้อความเดิมที่ตัด',
      all(x in _ga for x in ('เดินลอย', 'E.2.01', 'มาตรฐาน มอก.', 'สีน้ำอะคริลิก', 'รองพื้นกันสนิม 1 ครั้ง', 'ทับหน้า 2 ครั้ง', 'ตรวจรับพัสดุ', 'A.6.01', 'ถังบำบัดน้ำเสีย , หลังคา'))
      and not any(x in _ga for x in ('ฝังดิน', 'PANASONIC', 'พลาสติก', 'ตรวจการจ้าง', 'ตร.ม. (หรือ', 'RB 6 มม. 2 เส้น', '6 นิ้ว', '3/4')), '')
check('A.0.01: ข้อ มอก. คลุมทุกหมวด · สุขาภิบาลอ้างแผ่น SN ไม่อ้างวน (ผลตรวจแบบ S-02 SN-03)', any('มาตรฐานผลิตภัณฑ์อุตสาหกรรมนั้น' in i for s in _gn.sections(m)[0] for i in s[1]) and any('ดูตามแบบ SN.2.01 SN.2.02 และ SN.3.01' in i for s in _gn.sections(m)[0] for i in s[1]), '')
check('A.0.01: ไม่มีอักขระที่ cordia.shx ไม่มี (– × ·)', not any(ch in _ga for ch in '–×·'), '')
_over = [e.dxf.text[:20] for e in _gt if e.dxf.insert.x + _tw(e.dxf.text, e.dxf.height * e.dxf.width) > _nt.COL_X0 + 2 * _nt.COL_W + _nt.GUTTER + 1e-6
         or e.dxf.insert.y < _nt.MIN_Y - 1e-6]
check('A.0.01: ข้อความไม่ล้นคอลัมน์ ไม่ลงแถบชื่อแบบ', not _over, _over)
_m2 = json.loads(json.dumps(m)); _m2['drawing']['a001'] = {'sections': [{'head': 'ทดสอบ', 'items': ['ก'], 'mode': 'plain'}]}
check('A.0.01: drawing.a001.sections แทนข้อความได้', _gn.sections(_m2)[0] == [('ทดสอบ', ['ก'], 'plain')], '')
_m2['drawing']['struct']['s101'] = {'sections': [{'head': 'ทดสอบ', 'items': ['ก', 'ข']}]}
check('S.1.01: drawing.struct.s101.sections แทนข้อความทั้งหมด', _nt.sections(_m2)[0] == [('ทดสอบ', ['ก', 'ข'])], '')
check('S.1.01/A.0.01: โครงสร้างเหล็ก รองพื้น 1 ทับหน้า 2 ตรงกันทุกแผ่น (Earth 22 ธ.ค. 2569)',
      all('รองพื้นกันสนิม 1 ครั้ง' in x_.replace('กันสนิม  1', 'กันสนิม 1') and 'ทับหน้า 2 ครั้ง' in x_ and 'อย่างน้อย 2 ครั้ง' not in x_ for x_ in (
          ' '.join(sum((i_ for h_, i_ in _nt.sections(m)[0] if h_ == 'โครงสร้างเหล็กรูปพรรณ'), [])),
          ' '.join(sum((x_[1] for x_ in _gn.sections(m)[0] if x_[0] == 'โครงสร้างเหล็กรูปพรรณ'), [])))), '')
check('S.1.01: ไม่มีชั้น A-', not any(e.dxf.layer.startswith('A-') for e in _nm), '')

# SN.2.01 SN.2.02 SN.3.01 แบบสุขาภิบาล (21 ธ.ค. 2569 · ท่อตามโมเดล · ต้นฉบับ ท12 PDF หน้า 31–33)
def _sn(pg):
    d = ezdxf.readfile(drawdxf.TEMPLATE); i = drawdxf.PAGES[pg](d, m); return d, i, [e.dxf.text for e in d.modelspace().query('TEXT')]
_d, _i, _t = _sn('SN.2.01'); _ms = _d.modelspace()
check('SN.2.01: ถังบำบัด 2 · วงท่อดิ่งโสโครก 4 นิ้ว = โถส้วม 9 · ท่อโค้งข้าม 2', len(_ms.query('INSERT[name=="UD-SN-SEPTIC"]')) == 3 and len([e for e in _ms.query('CIRCLE') if e.dxf.layer == 'SN-SW']) == 9 and _i['hops'] == 2, _i)
check('SN.2.01: ทุกป้ายหาที่วางได้ · อยู่ในกรอบ', not _i.get('no_room') and _i.get('over_top_mm', 0) <= 0 and 'tight_mm' not in _i, _i)
check('SN.2.01: ป้ายท่อมีครบ 3 ชนิด · ต่อเข้าระบบระบายน้ำ 2 จุด', all(x in _t for x in ('(S) PVC Ø4"', '(S) PVC Ø2"', '(W) PVC Ø2"')) and _t.count('ต่อเข้ากับระบบระบายน้ำ') == 2, _t)
check('SN: ตารางไม่มีท่อซีเมนต์ใยหิน/บ่อพัก · ไม่มี "PCV" (Earth 21 ธ.ค.)', not any(k in ' '.join(_t) for k in ('ซีเมนต์ใยหิน', 'บ่อพัก', 'PCV')) and _i['legend'] == ['cw', 'w', 's', 'v', 'septic_tank', 'water_tank', 'pump'], _i['legend'])
check('SN.2.01: กริด/มิติ/คำอธิบายอยู่ชั้น SN-', not any(e.dxf.layer.startswith(('A-GRID', 'A-ANNO')) for e in _ms), '')
_d, _i, _t = _sn('SN.2.02'); _ms = _d.modelspace()
_nt = sum(1 for q in m['mep']['plumbing']['pipes'] if q['system'] == 'cw' and q['dia'] == '1/2"')
check('SN.2.02: จุดจ่ายน้ำ = ท่อ 1/2 นิ้วในโมเดล · ป้ายหาที่วางได้ · ในกรอบ', _i['taps'] == _nt == 38 and not _i.get('no_room') and _i.get('over_top_mm', 0) <= 0 and 'tight_mm' not in _i, (_nt, _i))
_mx = max(p[1] for e in _ms.query('LWPOLYLINE[layer=="SN-CW"]') for p in e.get_points() if p[0] < 11)
check('SN.2.02: ท่อประธานอยู่ตำแหน่งตามโมเดล (y 5.967 นอกคาน)', any(abs(p[1] - 5.967) < 1e-3 for e in _ms.query('LWPOLYLINE[layer=="SN-CW"]') for p in e.get_points()), _mx)
_d, _i, _t = _sn('SN.3.01'); _tt = ' '.join(_t)
check('SN.3.01: KS-2000 (S),(F) แถวเดียว · H 1.67 · ไม่มีบ่อซึม ไม่มีท่อระบายอากาศ', _i['tank'] == 'KS-2000 (S),(F)' and _i['row'] and _i['H'] == 1.67 and 'บ่อซึม' not in _tt and 'ระบายอากาศ' not in _tt, _i)
check('SN.3.01: ไม่เหลือชั้น S-/A-', not any(e.dxf.layer.startswith(('S-', 'A-')) for e in _d.modelspace()), {e.dxf.layer for e in _d.modelspace()})
for _p in ('SN.2.01', 'SN.2.02', 'SN.3.01'): check(f'{_p}: ไม่มีอักขระที่ cordia.shx ไม่มี (– × ·)', not any(ch in ' '.join(_sn(_p)[2]) for ch in '–×·'), '')

# E.2.01 แปลนระบบไฟฟ้าและแสงสว่าง (Earth 21 ธ.ค. 2569 · เส้นสาย 2 แบบเลือกต่อโครงการ)
def _el(mm):
    d = ezdxf.readfile(drawdxf.TEMPLATE); i = drawdxf.PAGES['E.2.01'](d, mm); return d, i, [e.dxf.text for e in d.modelspace().query('TEXT')]
_m0 = json.dumps(m, default=lambda o: None); _me = json.loads(_m0); _me['drawing']['electrical'] = {'wiring': 'conduit'}; _mc = json.loads(_m0); _mc['drawing']['electrical'] = {'wiring': 'control'}; _np = len(m['mep']['electrical']['points'])
for _w, _mm in (('conduit', _me), ('control', _mc)):
    _d, _i, _t = _el(_mm); _ms = _d.modelspace(); _tt = ' '.join(_t)
    check(f'E.2.01 {_w}: จุดครบตามโมเดล · โคม 18W 12 · 9W 4 · โคมกิ่ง 2 · สวิตช์ 11 · เต้ารับ 5', _i['wiring'] == _w and _i['points'] == _np == 34 and sum(t.startswith('LED 18W.') for t in _t) == 13 and sum(t.startswith('LED 9W.') for t in _t) == 5
          and len(_ms.query('INSERT[name=="UD-E-WALL"]')) == 3 and len(_ms.query('INSERT[name=="UD-E-SW"]')) == 12 and len(_ms.query('INSERT[name=="UD-E-OUT"]')) == 6, _i)
    check(f'E.2.01 {_w}: ป้าย/เส้น/ช่องตารางมีที่ครบ · อยู่ในกรอบ', not any(q in _i for q in ('no_room', 'no_wire', 'cell_over', 'tight_mm', 'over_top_mm', 'panel_over')) and _i['column_room_mm'] > 0, _i)
    check(f'E.2.01 {_w}: ข้อความตามโมเดล (เหนือฝ้า · ไม่มี FLEX) · คำผิดต้นฉบับแก้แล้ว · ตารางวงจร 3 + ช่องว่าง 1 · ป้ายสายเมน', 'เหนือฝ้า' in _tt and not any(q in _tt for q in ('FLEX', 'ใต้ท้องฝ้า', 'สวิท', 'ปลั๊ก')) and all(q in _t for q in ('L1', 'P1', 'P2', 'ช่องว่าง', 'เมนเบรกเกอร์ : MCB 2P 40A 10kA', 'MCB 1P 16A')) and 'สายเมน' in _tt, _t)
    check(f'E.2.01 {_w}: คำอธิบายอยู่ชั้น E- ไม่เหลือ SN- · ไม่มีอักขระที่ cordia.shx ไม่มี', not any(e.dxf.layer.startswith(('SN-', 'A-GRID', 'A-ANNO')) for e in _ms) and not any(l.dxf.name.startswith('SN-') for l in _d.layers) and not any(ch in _tt for ch in '–×·'), '')
    check(f'E.2.01 {_w}: โหลดต่อวงจร/โหลดรวม · บอกค่าสมมติ · หลักดิน+สายต่อหลักดินตามโมเดล', _i['load_w'] == 1292 and all(q in _t for q in ('272', '720', '300', 'โหลดรวม 1,292 วัตต์', 'หลักดิน Ø5/8" ยาว 2.40 ม.', 'หุ้มทองแดงหนาไม่น้อยกว่า 0.25 มม.')) and 'เต้ารับ 180 W/จุด' in _tt and 'สายต่อหลักดิน IEC 01 (THW) 10 ตร.มม.' in _tt and len(_ms.query('INSERT[name=="UD-E-GND"]')) == 1 and _t.count('2x2.5 + G 2.5') == 3 and 'สายเกิน 5 เส้น Ø3/4"' in _tt, _t)
    _nl = lambda q: len(_ms.query(f'LWPOLYLINE[layer=="{q}"]'))
    check(f'E.2.01 {_w}: ชั้นเส้นสายถูกแบบ', (_nl('E-COND') > 20 and _nl('E-CTRL') == 0) if _w == 'conduit' else (_nl('E-COND') == 0 and _i['control_lines'] == 18), (_nl('E-COND'), _nl('E-CTRL')))
_sw = {p['id']: p['controls'] for p in m['mep']['electrical']['points'] if p.get('controls')}
from electrical import plan as _ep
check('E.2.01: ท12 ใช้เส้นโยงสวิตช์-โคม (Earth 22 ธ.ค. 2569)', m['drawing']['electrical']['wiring'] == 'control', '')
_lt = _ep.letters(_me); _d, _i, _t = _el(_me)
check('E.2.01: อักษรคุมครบ 11 สวิตช์ · จำนวนโคมต่ออักษรตรงกับ controls ในโมเดล', len(_lt) == 11 and all(sum(t.endswith(f'({_lt[q]})') for t in _t) == len(v) for q, v in _sw.items()), _lt)
check('E.2.01: ตัวเขียนไม่แก้โมเดล (สุขภัณฑ์ FD คืนครบ)', any(q['type'] == 'FD' for q in _me['mep']['plumbing']['fixtures']), '')

# S.3.03 แบบมาตรฐานการเสริมเสาเอ็น/คานทับหลัง 8 แบบ (Earth 21 ธ.ค. รอบ 2 · รูปแนบ · ค่าเหล็กตามโมเดล RB9)
from structural import wallstd as _ws
_d = ezdxf.readfile(drawdxf.TEMPLATE); _wi = drawdxf.PAGES['S.3.03'](_d, m); _wm = _d.modelspace()
_wt = [e.dxf.text for e in _wm.query('TEXT')]; _wa = ' '.join(_wt)
check('S.3.03: 8 แบบ + หมายเหตุ 9 ข้อ (รวมคานเอ็นยอดผนัง)', _wi['types'] == 8 and _wi['notes'] == 9 and any('คานเอ็นยอดผนังตลอดแนว' in t for t in _wt) and sum(t.startswith('แบบที่ ') for t in _wt) == 8, _wi)
check('S.3.03: เหล็กตามโมเดล (0.10x0.10 · 2-RB 9 มม. · ลูกโซ่ RB 9 มม. @0.20 · 4-RB 9) ไม่ใช้ RB6/0.07 ของรูปแนบ',
      all(k in _wa for k in ('0.10x0.10 ม.', '2-RB 9 มม.', 'RB 9 มม. @0.20 ม.', '4-RB 9 มม.')) and '0.07x0.10' not in _wa and 'RB6 mm' not in _wa, '')
check('S.3.03: ไม่มีหน้าตัด/คานใต้เคาน์เตอร์/ตาราง (Earth ให้เอาออก)', not any(k in _wa for k in ('ตารางเสาเอ็น', 'คานเอ็นใต้เคาน์เตอร์', '+0.79', 'แบบขยายหน้าตัด')), '')
check('S.3.03: ป้ายระดับใช้ได้ทุกอาคาร ไม่อ้างพื้นชั้นบน/ล่าง (S-08)', _wt.count('ระดับพื้น') == 8 and _wt.count('ระดับบนคาน หรือ อะเส') == 8 and 'พื้นชั้น' not in _wa, '')
check('S.3.03: ไม่มีอักขระที่ cordia.shx ไม่มี (– × ·)', not any(ch in _wa for ch in '–×·'), '')
check('S.3.03: ไม่มีบรรทัด "ม.)" เดี่ยว', not any(t.strip() in ('ม.)', '3.00-6.00 ม.)') for t in _wt), '')
_lw = {x['id'] for x in m['members']}
check('ท12: ใต้อะเส RB-B ไม่มีคานเอ็นยอดผนัง (LW-B1 LW-B6) · ผนังอื่นที่ยอด +3.30 ไม่มีอะเสทับยังมี', not _lw & {'LW-B1', 'LW-B6'} and {'LW-B1R', 'LW-B6R', 'LW-DL', 'LW-DR', 'LW-DB', 'LW-MF'} <= _lw, '')
check('S.3.03: ไม่มีชั้น A-', not any(e.dxf.layer.startswith('A-') for e in _wm), '')

# ก้อน 3 ผังอ้างอิงรหัสชิ้น REF.01–04 (21 ธ.ค. 2569): รหัสครบตามรายการคำนวณปริมาณ · ไม่ฝืนวางทับ · ป้ายไม่ซ้อนกัน
_need = {'REF.01': {s_['id'] for s_ in m['supports'] if s_.get('kind') == 'spread'} | {x['id'] for x in m['members'] if x['type'] == 'column'},
         'REF.02': {x['id'] for x in m['members'] if x['type'] == 'tie_beam'},
         'REF.03': {s_['id'] for s_ in m['slabs'] if s_.get('work') != 'septic'},
         'REF.04': {w['id'] for w in m['walls'] if w.get('work') != 'septic'}}
_calc = {k_ for it in m['quantities']['items'] for k_ in (it.get('calc') or {})}
_rs = json.loads(subprocess.check_output(['node', '-e', "const Q=require('./lib/qsheet.js');console.log(JSON.stringify(Q.refSheets(JSON.parse(require('fs').readFileSync('examples/t12/t12.bm.json','utf8')))))"], cwd=R))
for _pg, _ids in _need.items():   # lib/qsheet.js refSheets (ชีตคำนวณปริมาณชี้เลขแผ่น) ต้องตรงกับชิ้นที่ผังแต่ละแผ่นเขียน
    _all = set().union(*_need.values())
    check(f'{_pg}: เลขแผ่นที่ชีตคำนวณปริมาณชี้ (qsheet.refSheets) ตรงกับชิ้นในผัง', {k_ for k_, v_ in _rs.items() if v_ == _pg and k_ in _all} == _ids, sorted({k_ for k_, v_ in _rs.items() if v_ == _pg and k_ in _all} ^ _ids))
for _pg, _ids in _need.items():
    _d = ezdxf.readfile(drawdxf.TEMPLATE); _i = drawdxf.PAGES[_pg](_d, m); _ms = _d.modelspace()
    _tx = [e for e in _ms.query('TEXT') if e.dxf.layer == 'S-ANNO-TEXT']
    _got = {t_.split(' (')[0].strip() for e in _tx for t_ in e.dxf.text.split(' / ')}
    check(f'{_pg}: รหัสชิ้นครบ', _ids <= _got, sorted(_ids - _got))
    check(f'{_pg}: รหัสชิ้นที่หน้าคำนวณปริมาณใช้ (หมวดนี้) อยู่ในผังครบ', (_ids & _calc) <= _got, sorted((_ids & _calc) - _got))
    if _pg == 'REF.04':   # Earth 22 ธ.ค. 2569: ผนังที่คิดปริมาณด้วยรหัสอื่น เติมรหัสนั้นในวงเล็บ
        _al = ' '.join(e.dxf.text for e in _tx)
        check('REF.04: วงเล็บรหัสปริมาณ (ระแนง RL- · แผง RL-A2 · คัน WF-K- · ฉาก = ประตู DR1)', all(t_ in _al for t_ in ('SL-B3 (RL-B3)', 'W-A2S (RL-A2)', 'K-R (WF-K-R-L/R)', 'F-1 (ประตู DR1)')), _i.get('qty_alias'))
    check(f'{_pg}: ไม่มีป้ายที่ฝืนวางทับ', _i['labels']['forced'] == 0, _i['labels'])
    _rc = []
    for e in _tx:
        b_ = _bb.extents([e]); _rc.append((e.dxf.text, _b(b_.extmin.x + 0.005, b_.extmin.y + 0.005, b_.extmax.x - 0.005, b_.extmax.y - 0.005)))
    _ov = [(a_[0], c_[0]) for i_, a_ in enumerate(_rc) for c_ in _rc[i_ + 1:] if a_[1].intersects(c_[1])]
    check(f'{_pg}: ป้ายไม่ซ้อนกัน', not _ov, _ov[:6])
    _fn = [e.dxf.name for e in _ms.query('INSERT') if 'FRAME' in e.dxf.name]
    check(f'{_pg}: กรอบเรียบ UD-QTY-FRAME ไม่ใช่กรอบหน่วยงาน (Earth 22 ธ.ค. 2569) + ป้ายห้ามใช้ก่อสร้าง', _fn == ['UD-QTY-FRAME'] and any('ห้ามใช้ก่อสร้าง' in e.dxf.text for e in _ms.query('TEXT')), _fn)
    check(f'{_pg}: ไม่มีชั้น A- · กรอบ A3 1:50', not any(e.dxf.layer.startswith('A-') for e in _ms) and _i['scale'] == 50, '')

# A.1.01 ผังบริเวณ 1:500 + ปก (22 ธ.ค. 2569 · Earth: รอบข้างยกจากต้นฉบับ อาคารจากโมเดล)
from siteplan import sheet as _sps
_sps.MODEL_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'examples', 't12')
_d = ezdxf.readfile(drawdxf.TEMPLATE); _ai = drawdxf.PAGES['A.1.01'](_d, m); _am = _d.modelspace()
_bgi = list(_am.query('INSERT[name=="UD-SITE-BG"]'))
check('A.1.01: 1:500 · รอบข้างจากต้นฉบับ (บล็อก UD-SITE-BG ที่ 0,0 ชั้น A-SITE)', _ai['scale'] == 500 and _ai['bg'] == 't12_site.dxf' and len(_bgi) == 1
      and tuple(_bgi[0].dxf.insert)[:2] == (0, 0) and _bgi[0].dxf.layer == 'A-SITE' and len(_d.blocks.get('UD-SITE-BG')) > 8000, _ai)
_bgt = ' '.join(e.dxf.text if e.dxftype() == 'TEXT' else e.text for e in _d.blocks.get('UD-SITE-BG') if e.dxftype() in ('TEXT', 'MTEXT'))
check('A.1.01: ข้อความต้นฉบับ (หมายเหตุ ระยะ 4.87/6.53/4.43) · ไม่มีกรอบ/ชื่อรูปเดิม', all(t_ in _bgt for t_ in ('ตำแหน่งที่จะก่อสร้างอาคารห้องน้ำ', 'หมายเหตุ', '4.87', '6.53', '4.43'))
      and 'นายกเทศมนตรี' not in _bgt and 'SCALE' not in _bgt, '')
_aw = [e for e in _am.query('LWPOLYLINE[layer=="A-WALL"]')]
_ax = [p_[0] for e in _aw for p_ in e.get_points('xy')]
check('A.1.01: อาคารจากโมเดล (ผนัง เสา) · ไม่มีเลขประตู', _aw and min(_ax) > -0.2 and max(_ax) < 12.1 and _ai['cols'] > 0 and not list(_am.query('*[layer=="A-ANNO-DOOR"]')), (min(_ax), max(_ax)))
_at = {e.dxf.text for e in _am.query('TEXT')}
check('A.1.01: ชื่อรูป + 1 : 500 + เลขแผ่น · กรอบตามต้นฉบับ', {'ผังบริเวณ โรงเรียนเทศบาล 12', '1 : 500', 'A.1.01'} <= _at and abs(_ai['frame'][0] + 80.553) < 1e-6 and abs(_ai['frame'][2] - 201.525) < 1e-3, _ai['frame'])
_cd = ezdxf.readfile(drawdxf.TEMPLATE); _ci = drawdxf.PAGES['COVER'](_cd, m); _cm = _cd.modelspace()
_ct = [e for e in _cm.query('TEXT')]
check('ปก: กรอบ UD-A3-COVER · ตรา · 7 บรรทัดกลางกระดาษ', len(list(_cm.query('INSERT[name=="UD-A3-COVER"]'))) == 1 and len(list(_cm.query('INSERT[name=="A$C00651211"]'))) == 1
      and len(_ct) == 7 and all(abs(e.dxf.align_point.x - 40.305 / 2) < 1e-6 for e in _ct)
      and [e.dxf.text for e in _ct][3:5] == ['โครงการก่อสร้างห้องสุขา พร้อมติดตั้งระบบบำบัดน้ำเสีย', 'และปรับปรุงภูมิทัศน์'], [e.dxf.text for e in _ct])

print('test_drawdxf:', 'ผ่าน' if not fails else f'ไม่ผ่าน {fails}'); sys.exit(1 if fails else 0)

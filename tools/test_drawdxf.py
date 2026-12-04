"""ทดสอบเขียนแบบ M6 ก้อน 1 (แปลนพื้น ท12): มาตราส่วน เลเยอร์ จำนวนชิ้น กรอบ/ชื่อผู้ลงนาม + plot PDF ได้"""
import os, sys, json, tempfile, subprocess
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
with tempfile.TemporaryDirectory() as td:
    p = os.path.join(td, 'p.dxf'); doc.saveas(p)
    r = subprocess.run([sys.executable, os.path.join(D, 'plotpdf.py'), p, os.path.join(td, 'p.pdf')], capture_output=True, text=True)
    check('plot PDF A3', r.returncode == 0 and os.path.getsize(os.path.join(td, 'p.pdf')) > 10000, r.stderr[-300:])
    import pymupdf
    pt = pymupdf.open(os.path.join(td, 'p.pdf'))[0].get_text()
    # ข้อความไทยวาดด้วย HarfBuzz (วรรณยุกต์ซ้อนสระบนถูกต้อง เช่น พื้น น้ำ) → อยู่ใน PDF เป็นข้อความจริง ไม่ใช่เส้น
    check('PDF มีข้อความไทยจริง (วาดด้วย HarfBuzz)', 'ทางเดินรอบอาคาร' in pt and 'มาตราส่วน' in pt and 'แปลน' in pt, pt[:200])   # คำที่มีวรรณยุกต์ซ้อน glyph ถูกรวม คัดลอกข้อความออกมาอาจเพี้ยน (ภาพถูกต้อง)
print('test_drawdxf:', 'ผ่าน' if not fails else f'ไม่ผ่าน {fails}'); sys.exit(1 if fails else 0)

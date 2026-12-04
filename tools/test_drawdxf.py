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
m['meta']['sheet'] = json.load(open(os.path.join(R, 'examples/t12/t12.sheet.json'), encoding='utf-8'))
doc = ezdxf.readfile(drawdxf.TEMPLATE); info = drawdxf.draw_plan(doc, m)
msp = doc.modelspace()
check('ท12 เลือก 1:50 (ไม่เล็กกว่า 1:100 ใหญ่สุดที่พอ A3)', info['scale'] == 50, info)
check('ระนาบตัด = พื้น +0.20 + 1.00', abs(info['cut'] - 1.2) < 1e-9, info)
arcs = [e for e in msp.query('ARC[layer=="A-DOOR"]')]
check('ประตูบานเปิด DR1 8 บาน มีวงเปิด', len(arcs) == 8, len(arcs))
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
print('test_drawdxf:', 'ผ่าน' if not fails else f'ไม่ผ่าน {fails}'); sys.exit(1 if fails else 0)

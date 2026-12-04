"""สร้างแม่แบบเขียนแบบ ud_a3_template.dxf จาก DXF ต้นแบบของเทศบาล (ห้องน้ำ ท12 · A3 แถบล่าง)
- บล็อก UD-A3-FRAME = กรอบ A3 ย่อให้สเกล 1 = 1:100 (กรอบเดิม × 0.70711) จุดฐาน = มุมล่างซ้ายกรอบ
  ตัดข้อความ "ค่า" (ชื่อโครงการ ชื่อผู้ลงนาม) ออก เหลือแต่หัวช่อง · ตำแหน่งช่องเก็บใน ud_a3_slots.json
- บล็อก UD-A3-PLOT = กรอบพื้นที่พิมพ์ A3 42×29.7 (DEFPOINTS) · ตราเทศบาลติดมาเป็นบล็อกซ้อน
- สไตล์ตัวอักษร/ชนิดเส้นที่ใช้ · ใช้ครั้งเดียว (หรือเมื่อหน่วยงานเปลี่ยนกรอบ)
ใช้: python3 make_template.py <ต้นแบบ.dxf> <ชื่อบล็อกกรอบ>"""
import sys, json, os
import ezdxf
from ezdxf import recover, bbox
from ezdxf.addons import Importer
from ezdxf.math import Matrix44

SRC, BLK = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
K = 0.70710678   # กรอบเดิม 57×39 → A3 1:100 = 40.3×27.6 (คู่กับพื้นที่พิมพ์ 42×29.7 ในไฟล์ต้นแบบ)
# ข้อความ "ค่า" → ช่อง (role) · ตำแหน่ง = จุดแทรกเดิม (ใช้ซ้ำตอนเขียนชื่อต่อโครงการ)
ROLE_BY_LABEL_ROW = {   # หัวช่อง → ชื่อช่องค่า (ค่าอยู่ขวาของหัวช่อง แถวเดียวกัน/แถวล่าง)
    'สถาปนิก': 'architect', 'สำรวจ': 'surveyor', 'เขียนแบบ': 'drafter', 'วิศวกร': 'engineer', 'วิศวกรไฟฟ้า': 'elec_engineer',
    'หน.ฝ่ายวิศวกรรมโยธา': 'head_civil', 'หน.ฝ่ายสถาปัตยกรรม': 'head_arch', 'ผอ.ส่วนควบคุมการก่อสร้าง': 'dir_control', 'ผอ.สำนักช่าง': 'dir_tech',
    'ปลัดเทศบาล': 'clerk', 'อนุมัติ': 'mayor'}
LABELS = set(ROLE_BY_LABEL_ROW) | {'เทศบาลนครอุดรธานี', 'สำนักช่าง', 'ส่วนควบคุมการก่อสร้าง', 'โครงการ', 'จำนวน', 'แบบเลขที่', 'วันที่', 'แผ่นที่', 'นายกเทศมนตรี'}

src, _ = recover.readfile(SRC)
blk = src.blocks[BLK]
ents = list(blk); bb = bbox.extents(ents); o = bb.extmin
doc = ezdxf.new('R2018', setup=True); doc.header['$INSUNITS'] = 6
imp = Importer(src, doc)
imp.import_block(BLK, rename=False); imp.finalize()
fr = doc.blocks[BLK]
labels, values = [], []
for e in list(fr):
    if e.dxftype() == 'TEXT':
        t = e.dxf.text.strip()
        p = e.dxf.insert
        rec = {'text': t, 'x': round((p.x - o.x) * K, 4), 'y': round((p.y - o.y) * K, 4), 'h': round(e.dxf.height * K, 4), 'style': e.dxf.style}
        if t in LABELS: labels.append(rec)
        else: values.append(rec); fr.delete_entity(e)
m = Matrix44.translate(-o.x, -o.y, 0) @ Matrix44.scale(K)
for e in fr:
    e.transform(m)
    # เส้นกรอบสี 2 → สี 5: FSchinUD2.ctb สี 2 = 0.53 หนาเกิน (เส้นกรอบไม่เท่ากัน รอบตรา) · PDF ท12 ฉบับจริงพิมพ์เส้นกรอบ 0.17 มม. ≈ สี 5 (0.18) — Earth 4 ธ.ค. 2569
    if e.dxftype() in ('LINE', 'LWPOLYLINE') and e.dxf.color == 2: e.dxf.color = 5
fr.block.dxf.name  # noqa
# ตรา: เส้นโพลีไลน์ (ต้นไม้กลางตรา) มีความกว้างคงที่ ~0 → AutoCAD/PDF พิมพ์บางกว่าเส้นอื่น ไม่ตาม ctb — ตั้งเป็น 0 ให้ใช้ความหนาตามสีเท่ากันทั้งตรา (Earth 4 ธ.ค. 2569)
for b in doc.blocks:
    for e in b:
        if e.dxftype() == 'LWPOLYLINE' and 0 < (e.dxf.get('const_width') or 0) < 0.01:
            e.dxf.const_width = 0
            with e.points('xyseb') as pts: pts[:] = [(x, y, 0, 0, bg) for x, y, s_, e_, bg in pts]
# ตรา: ลบกรอบสี่เหลี่ยมรอบตรา (โพลีไลน์บน DEFPOINTS ในบล็อกตรา) — Earth 4 ธ.ค. 2569
for b in doc.blocks:
    if b.name.startswith('A$C'):
        for e in list(b):
            if e.dxftype() == 'LWPOLYLINE' and e.dxf.layer.lower() == 'defpoints': b.delete_entity(e)
doc.blocks.rename_block(BLK, 'UD-A3-FRAME')
pa = doc.blocks.new('UD-A3-PLOT')
pa.add_lwpolyline([(-0.85, -1.05), (41.15, -1.05), (41.15, 28.65), (-0.85, 28.65)], close=True, dxfattribs={'layer': 'DEFPOINTS'})
doc.saveas(os.path.join(HERE, 'ud_a3_template.dxf'))
fbb = bbox.extents(list(doc.blocks['UD-A3-FRAME']))
json.dump({'frame_size': [round(fbb.size.x, 3), round(fbb.size.y, 3)], 'scale_note': 'สเกลบล็อก 1 = 1:100 · 1:50 = 0.5',
           'labels': labels, 'source_values': values}, open(os.path.join(HERE, 'ud_a3_slots.json'), 'w'), ensure_ascii=False, indent=1)
print('frame', fbb.extmin, fbb.size, 'labels', len(labels), 'values removed', len(values))
for v in values: print(' ', v)

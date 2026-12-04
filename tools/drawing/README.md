# เขียนแบบ M6 (DXF + PDF จาก .bm.json)

มาตรฐาน: เอกสาร "มาตรฐานเขียนแบบ M6 (4 ธ.ค. 2569)" ในโปรเจกต์ · กรอบ A3 ของเทศบาลนครอุดรธานี · พิมพ์ FSchinUD2.ctb

```bash
pip install --break-system-packages ezdxf shapely pymupdf   # + ฟอนต์ไทย Sarabun สำหรับ PDF (python3 -m ezdxf --fonts หลังติดตั้งฟอนต์)
python3 tools/drawing/drawdxf.py examples/t12/t12.bm.json out.dxf   # กรอบ/ผู้ลงนามจาก drawing.sheet ในโมเดล (หรือ --sheet ไฟล์)
python3 tools/drawing/plotpdf.py out.dxf out.pdf --png out_     # หน้าละกรอบ UD-A3-FRAME
```

| ไฟล์ | หน้าที่ |
|---|---|
| `make_template.py` | ทำ `ud_a3_template.dxf` จาก DXF ต้นแบบหน่วยงาน (กรอบ A3 + ตรา + สไตล์) — ใช้เมื่อหน่วยงานเปลี่ยนกรอบ |
| `ud_a3_template.dxf` | แม่แบบ: บล็อก `UD-A3-FRAME` (สเกล 1 = 1:100) `UD-A3-PLOT` (พื้นที่พิมพ์ A3) |
| `ud_a3_slots.json` | ตำแหน่งหัวช่อง/ค่าเดิมในกรอบ (อ้างอิง) |
| `drawdxf.py` | เขียนแผ่นแบบ (ตอนนี้: A.2.01 แปลนพื้น) |
| `plotpdf.py` | DXF → PDF A3 ขาวดำ น้ำหนักเส้นตาม .ctb (ฟอนต์ไทยแทนด้วย Sarabun) |
| `FSchinUD2.ctb` | pen table หน่วยงาน (สี → ความหนาเส้น) |

ข้อมูลเขียนแบบอยู่ในส่วน `drawing` ของโมเดล (ไม่อยู่ในแฮช แก้แล้วผลวิเคราะห์ไม่เก่า): `drawing.sheet` ชื่อโครงการ/ผู้ลงนาม (ถาม Earth ทุกโครงการ) · `drawing.openings[id] = {hinge: start|end, side: 1|-1}` ทิศเปิดบาน · ช่อง: architect surveyor drafter engineer elec_engineer head_civil head_arch dir_control dir_tech clerk mayor

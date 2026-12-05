# เขียนแบบ M6 (DXF + PDF จาก .bm.json)

มาตรฐาน: เอกสาร "มาตรฐานเขียนแบบ M6 (4 ธ.ค. 2569)" ในโปรเจกต์ · กรอบ A3 ของเทศบาลนครอุดรธานี · พิมพ์ A3 ด้วย UDM_A2R.ctb (A1 = FSchinUD2.ctb)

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
| `drawdxf.py` | เขียนแผ่นแบบ (ตอนนี้: A.2.01 แปลนพื้น — กริด มิติ ผนัง เสา ช่องเปิด ป้ายห้อง สุขภัณฑ์ ป้ายวัสดุผนัง ตารางรายการวัสดุ) |
| `plotpdf.py` | DXF → PDF A3 ขาวดำ น้ำหนักเส้นตาม .ctb (ฟอนต์ไทยแทนด้วย Sarabun) |
| `UDM_A2R.ctb` / `FSchinUD2.ctb` | pen table หน่วยงาน A3 / A1 (สี → ความหนาเส้น) |

ข้อมูลเขียนแบบอยู่ในส่วน `drawing` ของโมเดล (ไม่อยู่ในแฮช แก้แล้วผลวิเคราะห์ไม่เก่า): `drawing.sheet` ชื่อโครงการ/ผู้ลงนาม (ถาม Earth ทุกโครงการ) · `drawing.openings[id] = {hinge: start|end, side: 1|-1}` ทิศเปิดบาน · ช่อง: architect surveyor drafter engineer elec_engineer head_civil head_arch dir_control dir_tech clerk mayor

ก้อน 2a (5 ธ.ค. 2569)
- สุขภัณฑ์จาก `mep.plumbing.fixtures` + `fixture_types[].kind/mount` → สัญลักษณ์ 2D (wc urinal lavatory[counter] floor_drain) เลเยอร์ A-FIXT · หลังชิดผิวผนัง (เลื่อนออกจากเนื้อผนังตามทิศ rot) · ก๊อก/สายชำระไม่เขียน (ไปแปลนขยาย A.6)
- เคาน์เตอร์ = finishes kind counter (rects/polygon) · ราวจับ = finishes ที่ spec มี "ราวจับ" (place.segs ภาพฉาย เยื้องผนัง 0.04) · วงหมุนรถเข็น Ø1.50 เส้นประ ในห้องที่ชื่อมี "คนพิการ" (จุดกว้างสุดหลังหักสุขภัณฑ์ — รายงานระยะว่างใน info)
- ป้ายวัสดุผนัง: finishes ผนังด้าน L/R (tag) รวมช่วงต่อเนื่อง → สามเหลี่ยม 4.2 มม. ชิดผิวผนัง · ผนัง/ช่องที่มี "(เลข)" ในหมายเหตุ/คำอธิบาย (บล็อกช่องลม 3 บล็อกแก้ว 5) ติดด้านนอกอาคาร · หลบทุกอย่าง ไม่มีที่ = ไม่วาง + รายงาน `tag_miss`
- ตารางรายการวัสดุ (คอลัมน์ขวากว้าง 72 มม.) + ชื่อรูปใต้ตาราง · ข้อความ `drawing.legend` แก้ทับ spec โมเดล · ตัดบรรทัดไทยไม่แยกสระ/วรรณยุกต์
- ฟอนต์บนเครื่องคลาวด์ใหม่ (GitHub raw ถูกบล็อก): `npm pack @fontsource/sarabun` แล้วรวมชุด latin+thai ด้วย fontTools.merge → /usr/local/share/fonts/th/Sarabun-Regular.ttf

ก้อน 2a รอบ 2 (6 ธ.ค. 2569 · ตาม Earth)
- **สุขภัณฑ์ใช้บล็อกจากคลังของ Earth** `แบบตัวอย่าง/3. Autocad Blocks Library Free Download/BLOCKS.dwg` → `ud_fixtures.dxf` (+ `ud_fixtures.json` ขนาด/ที่มา) · (0,0) = กลางหลังชิดผนัง หันหน้า −Y · ชั้นในเป็นเลเยอร์ 0 สี BYBLOCK → ได้สี/เส้นของ A-FIXT
  - UD-FX-WC = toilet-1 (0.50×0.65) · UD-FX-UR = urinal-1 (0.40×0.35) · UD-FX-LAV-CT = wash-7 (0.56×0.43 เว้นขอบหลังเคาน์เตอร์ 5 ซม.) · UD-FX-LAV-WH = wash-1 (0.60×0.47)
  - ตะแกรงพื้น ราวจับ วงหมุนรถเข็น ยังวาดเอง (คลังไม่มีแบบที่เหมาะ)
  - แปลง DWG บนคลาวด์: `npm i @mlightcad/libredwg-web` แล้ว `LibreDwg.create(wasmDir).dwg_write_dxf(buf)` (ไม่ต้องให้ Earth save เป็น DXF)
- ป้ายวัสดุผนัง: **ยอดสามเหลี่ยมชี้เข้าผนัง** ฐานอยู่ด้านห้อง · เลขในสามเหลี่ยมตั้งตรง
- ผนังเตี้ยใต้แผ่นเคาน์เตอร์ไม่ติดป้าย (มองไม่เห็นในแปลน → ใส่ในรูปด้าน) รายงานใน `tag_hidden`
- ป้ายต้องครบ: ค้นหาที่วางเลยปลายช่วงได้ถึง 0.6 ม. ห่างผนังได้ถึง 8 มม.

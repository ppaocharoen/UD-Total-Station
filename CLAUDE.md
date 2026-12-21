# UD Total Station — กติกาสำหรับ Claude

เริ่มงานทุกครั้ง: อ่าน `docs/STATUS.md` (สถานะ + งานถัดไป + ข้อตกลง) แล้วอ่านส่วนที่เกี่ยวใน `README.md` · จบงานแต่ละก้อน: แก้ `docs/STATUS.md` ให้ตรงความจริงใน commit เดียวกัน (แชทอื่น/โปรเจคอื่นใช้ไฟล์นี้ต่องาน)

## การทำงานกับ Earth
- คุยภาษาไทย · คุยแนวทางก่อนเขียนโค้ด (หัวข้อที่ STATUS เขียนว่า "ตกลงแล้ว" เริ่มได้เลย)
- ต้องแม่นยำ งานใหญ่แบ่งก้อน · ข้อมูลไม่ครบ/กำกวม/ต้องตัดสินใจ = ถามก่อน ห้ามเดา
- บอกตำแหน่งเป็น ชื่อห้อง ชั้น (ระดับ) แนวกริด เช่น "ห้องพักผ่อน ชั้น 1 (+0.55) GL 2 D–F"
- หาราคา: ไทวัสดุ · Global House · DoHome · HomePro · MegaHome ก่อน · เก็บลิงก์ · ราคารวม VAT ให้ถอด VAT
- repo นี้สาธารณะ: ห้ามใส่ข้อมูลส่วนตัว รหัส อีเมล path ในเครื่อง หรือบล็อกสุขภัณฑ์ที่มียี่ห้อ

## กติกาโค้ด
- โมเดล `examples/t12/t12.bm.json`: แทนเฉพาะบล็อกที่แก้ ห้าม json.dump ทั้งไฟล์ · ห้ามแก้ปริมาณ/รูปทรงโดย Earth ไม่ตกลง
- golden ท12 ต้องผ่าน: ถ้าค่าเปลี่ยนต้องแจ้งและให้ Earth รับรองก่อน ห้ามใช้ `--certify` เอง
- เว็บ = Python: `lib/rebartk.js` `lib/matlib.js` `lib/mepsel.js` ต้องได้ผลและข้อความสูตรตรงกับ `tools/takeoff.py`
- ทุกแถวที่วัดขนาดต้องมีสูตรตามรูปแบบใน `tools/qcalc.py` / `lib/qcalc.js` (เทส `tools/test_qcalc.py`)
- `lib/formxlsx.js` และไฟล์ที่ใช้ร่วมกับ UD Cost Hub: แก้แล้วรัน `tools/check_shared.js` และแจ้ง Earth ว่าต้องแก้อีก repo
- เปลี่ยนสิ่งที่ผู้ใช้เห็น → เพิ่มบรรทัดใน `lib/version.js` (ภาษาผู้ใช้ ไม่มีรายละเอียดภายใน)
- งานที่แก้ `takeoff.py` / `t12.bm.json` / `version.js` ทำทีละเธรด ห้ามขนานกัน · เธรดขนานให้ rebase จาก main ล่าสุดก่อนรวม

## เครื่องและเทส
- `pip install --break-system-packages ezdxf shapely pymupdf uharfbuzz fonttools scipy jsonschema` · `npm i exceljs@4` (นอก repo)
- `git clone --depth 1 https://github.com/ppaocharoen/udmaterial-price` (อ่านอย่างเดียว)
- เทสครบชุด (≈ 6 นาที): `UDMP=<udmaterial-price> PRICING_DIR=<udmaterial-price>/lib EXCELJS=<node_modules/exceljs> UD_FONT_DIR=<fonts> UD_KB_DRAWING=<drawing> bash tools/test_all.sh` ต้องผ่านครบก่อนรวมเข้า main
- `UD_FONT_DIR` = โฟลเดอร์ `fonts` · `UD_KB_DRAWING` = โฟลเดอร์ `drawing` จาก `_claude_kb` ของ Earth (ในโปรเจคแบบใหม่ค้นใต้ `/mnt/project-files`) · ไม่มี = เขียนแบบ/PDF ฟอนต์ไม่ตรง ให้บอก Earth

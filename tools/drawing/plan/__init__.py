"""M6 เขียนแบบแปลนพื้น แยกโมดูล (6 ธ.ค. 2569) — แต่ละโมดูลวาดเฉพาะชั้นของตัวเอง ตรวจแยกด้วย check_sheet --roles <ROLES ของโมดูล>
ลำดับใน drawdxf.draw_plan: grid → dims → walls → floors(ขอบ) → walls(เสา) → doors → fixtures → floors(ทางลาด) → tags(ห้อง) → tags(ผนัง) → sections → frame → leaders → frame(ปิด)"""
MODULES = ('walls', 'doors', 'floors', 'fixtures', 'dims', 'tags', 'leaders')   # ส่วนร่วม (frame grid sections) อยู่ common/

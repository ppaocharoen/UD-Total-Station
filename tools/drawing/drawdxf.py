"""เขียนแบบ DXF จากโมเดล .bm.json ตามมาตรฐานเขียนแบบ M6 (เอกสาร "มาตรฐานเขียนแบบ M6" ในโปรเจกต์ · Earth 4 ธ.ค. 2569)
แผ่นแรก: A.2.01 แปลนพื้น (ก้อน 1: กริด มิติ ผนังตัด เสา ช่องเปิด ป้ายห้อง ชื่อรูป กรอบ A3
  · ก้อน 2a: สุขภัณฑ์/เคาน์เตอร์/ราวจับ/วงหมุนรถเข็น Ø1.50 · ป้ายวัสดุผนังสามเหลี่ยม · ตารางรายการวัสดุ พื้น/ผนัง/ฝ้า คอลัมน์ขวา + ชื่อรูปใต้ตาราง)

กติกา
- Model space หน่วยเมตร · กรอบ A3 (UD-A3-FRAME) ย่อขยายตามมาตราส่วน: สเกลบล็อก = มาตราส่วน/100
- มาตราส่วน: ไม่เล็กกว่า 1:100 เลือกใหญ่สุดที่พอใน A3 (1:50 → 1:75 → 1:100) — Earth 4 ธ.ค. 2569
- ชื่อโครงการ/ผู้ลงนาม: drawing.sheet ในโมเดล (หรือ --sheet <ไฟล์>) — ถาม Earth ทุกโครงการ · ไม่มี = ช่องว่าง
- ทิศเปิดประตู: drawing.openings[id] = {hinge, side} (ไม่อยู่ในแฮชโมเดล)
- ข้อความตารางวัสดุ: drawing.legend {floor|wall|ceiling: {รหัส: ข้อความ}} แก้ทับ · ไม่มี = spec ในโมเดล (Earth 5 ธ.ค. 2569)
- เลเยอร์/สี ตามตาราง LAYERS (พิมพ์ด้วย UDM A2R.ctb: น้ำหนักเส้นตามสี)

ใช้: python3 drawdxf.py <model.bm.json> <out.dxf> [--page A.2.01|A.2.02] [--sheet <โครงการ.sheet.json>] [--scale 50|75|100]

ตัวสั่งงาน (6 ธ.ค. 2569): โค้ดวาดแยกเป็นโมดูลใน plan/ (ดู plan/__init__.py) — ไฟล์นี้เรียงลำดับ + ส่งต่อชื่อเดิมให้เทส
"""
import sys, os, json, argparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ezdxf
from shapely.geometry import LineString, Polygon, box as sbox
from shapely.ops import unary_union
from common.core import *                      # noqa — ชื่อเดิม (LAYERS Plan TEMPLATE counter_area wrap …) ให้เทส/สคริปต์เดิมใช้ได้
from common.core import Ctx, pick_scale
from plan.fixtures import *
from common.frame import legend_items, draw_legend
from plan.tags import *
from plan.dims import detail_dim_points
from plan.floors import floor_edges, ramp_info, draw_ramps
from common.sections import default_elevations, draw_elev_key, draw_section2
from plan.leaders import leader_notes, draw_leaders
from plan import walls, doors, floors, fixtures, dims, tags, leaders
from common import grid, sections, frame
from roof import outline as r_outline, marks as r_marks, dims as r_dims


def draw_plan(doc, m, scale=None, sheet_no='A.2.01', title='แปลนพื้น'):
    sym_lib(doc)                                  # บล็อกสัญลักษณ์จากต้นฉบับ ท12
    c = Ctx(doc, m, scale or pick_scale(Plan(m)))
    # --- รูปทรง ---
    grid.draw(c)
    dims.draw(c)
    walls.geometry(c); walls.draw(c)
    grid.draw_proj(c)                             # เส้นฉายจากจุดมิติ (ต้องมี c.dim_pts + c.wall)
    floors.draw_edges(c)
    walls.draw_columns(c)
    doors.draw(c)
    fixtures.draw(c)
    floors.draw_patterns(c); floors.draw_trench(c); floors.draw_grate(c)
    # สิ่งกีดขวางสำหรับคำอธิบาย: ผนัง ผนังเตี้ย เสา วงเปิดประตู สุขภัณฑ์
    c.obst = unary_union([c.wall, c.lowu if not c.lowu.is_empty else c.wall] + ([c.colu] if c.colu is not None else []) + c.swings + c.door_tags + ([c.fx_geo] if c.fx_geo is not None else []) + ([c.dim_geo] if getattr(c, 'dim_geo', None) is not None else []))
    floors.draw_ramp_step(c)
    # --- คำอธิบาย ---
    # ลำดับ (ก้อนลูกศรชี้ 6 ธ.ค. 2569): ป้ายชี้ (ต้องอยู่ใกล้ของ) → ป้ายห้อง (เว้นแถบป้ายผนัง) → ป้ายผนัง (ผูกกับผิว)
    frame.layout(c); frame.legend(c)
    leaders.draw(c)
    tags.room_tags(c)
    tags.wall_tag_step(c)
    sections.draw(c)
    frame.finish(c, sheet_no, title)
    return dict(scale=c.scale, frame=c.info.pop('frame'), cut=c.P.cut, openings=len(c.ops), cols=len(c.cols), walls_cut=len(c.cut), **c.info)


def draw_roof(doc, m, scale=None, sheet_no='A.2.02', title='แปลนหลังคา'):
    """ก้อน 3: แปลนหลังคา (roof/ · ต้นฉบับ ท12 A.2.02) — มาตราส่วนเท่าแปลนพื้น (เลือกจากรูปทรงอาคารเดียวกัน)"""
    sym_lib(doc)
    ext = r_outline.extent(m)
    if ext is None: raise SystemExit('โมเดลไม่มี roofs[].outline — เขียนแปลนหลังคาไม่ได้')
    c = Ctx(doc, m, scale or pick_scale(Plan(m)), extent=ext)
    c.wall = unary_union([sbox(*ext)])            # ขอบเขตสำหรับเว้นช่วงกลางแนวตัด (= ขอบหลังคา)
    grid.draw(c)
    r_outline.draw(c)
    r_marks.draw_columns(c)
    r_dims.draw(c)
    r_marks.draw_slopes(c); r_marks.draw_spec(c); r_marks.draw_cap_leader(c)
    frame.layout(c); c.lay['ybot'] = c.lay['ft']  # ไม่มีตารางวัสดุ → ทิศรูปด้านวางได้เสมอ
    sections.draw(c)
    frame.finish(c, sheet_no, title)
    return dict(scale=c.scale, frame=c.info.pop('frame'), **c.info)


PAGES = {'A.2.01': draw_plan, 'A.2.02': draw_roof}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('model'); ap.add_argument('out'); ap.add_argument('--scale', type=int); ap.add_argument('--page', default='A.2.01', choices=sorted(PAGES), help='แผ่นที่จะเขียน'); ap.add_argument('--sheet', help='ไฟล์ชื่อโครงการ/ผู้ลงนาม (.sheet.json) — แทน meta.sheet')
    a = ap.parse_args()
    m = json.load(open(a.model, encoding='utf-8'))
    if a.sheet: m.setdefault('drawing', {})['sheet'] = json.load(open(a.sheet, encoding='utf-8'))
    doc = ezdxf.readfile(TEMPLATE)
    info = PAGES[a.page](doc, m, a.scale)
    doc.saveas(a.out)
    print(json.dumps(info, ensure_ascii=False))


if __name__ == '__main__':
    main()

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
from elev import outline as e_outline, levels as e_levels, grid as e_grid, frame as e_frame, patterns as e_patt, openmark as e_open, fixtures as e_fx, tags as e_tags, notes as e_notes, dims as e_dims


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


def elev_scale(m):
    """มาตราส่วนเดียวทุกรูปด้าน: ใหญ่สุดที่รูปด้านกว้างสุดพอ A3 (ไม่เล็กกว่า 1:100)"""
    from elev.view import View
    from elev import solids
    from common.core import INNER, SCALES
    w = h = 0
    for e in ((m.get('drawing') or {}).get('elevations') or default_elevations()):
        V = View(e['look']); us = []; vs = []
        for f in solids.build(V, m):
            b = f.poly.bounds; us += [b[0], b[2]]; vs.append(b[3])
        if us: w = max(w, max(us) - min(us)); h = max(h, max(vs))
    for s in SCALES:
        k = s / 1000
        if w + (8.9 + 22 + 62 + 40) * k <= (INNER[2] - INNER[0]) * s / 100 and h + (63.2 + 30 + 10) * k <= (INNER[3] - INNER[1]) * s / 100: return s
    return 100


def draw_elev(doc, m, scale=None, sheet_no='A.3.01', title='รูปด้าน'):
    """ก้อน 4: รูปด้าน (elev/ · ต้นฉบับ ท12 A.3.01–04) — ด้านละแผ่นตาม drawing.elevations (ค่าตั้งต้น default_elevations)"""
    sym_lib(doc)
    elevs = (m.get('drawing') or {}).get('elevations') or default_elevations()
    e = next((x for x in elevs if x.get('sheet') == sheet_no), None)
    if e is None: raise SystemExit(f'ไม่มีรูปด้านแผ่น {sheet_no} ใน drawing.elevations')
    c = Ctx(doc, m, scale or elev_scale(m), extent=(0, 0, 1, 1))
    bb = e_outline.compute(c, e['look']); e_outline.roof_u(c)
    c.x0, c.y0, c.x1, c.y1 = bb
    c.levels = e_levels.pick(m)
    lw = max([text_w(lab, 1.7 * c.k) for _, _, lab in c.levels] + [0])
    e_frame.layout(c, lw)
    e_outline.draw(c)
    e_patt.draw(c)
    e_open.draw(c)
    e_fx.draw(c)
    e_tags.draw(c, sheet_no)
    e_levels.draw_lines(c, c.lay['xl'], c.lay['xr'])
    e_outline.ground(c)
    e_grid.draw(c)
    e_levels.draw(c, c.level_x)
    e_dims.draw(c, sheet_no)
    e_notes.draw(c, sheet_no)                     # หลังกริด/ระดับ: ข้อความชี้หลบของที่วางแล้ว
    e_frame.title(c, e['id'], sheet_no, title)
    frame.frame_block(c, sheet_no)
    return dict(scale=c.scale, look=e['look'], frame=c.info.pop('frame'), **c.info)


def draw_sect(doc, m, scale=None, sheet_no='A.4.01', title='รูปตัด'):
    """ก้อน 5: รูปตัด (sect/ · ต้นฉบับ ท12 A.4.01–06) — แผ่นละรูปตามแนวตัด drawing.sections"""
    from sect.view import clipping
    from sect import struct as s_struct, cut as s_cut, notes as s_notes, rooms as s_rooms, tags as s_tags, dims as s_dims, details as s_det
    from elev import solids as e_solids
    sym_lib(doc)
    secs = (m.get('drawing') or {}).get('sections') or []
    sec = next((x for x in secs if x.get('sheet') == sheet_no), None)
    if sec is None: raise SystemExit(f'ไม่มีแนวตัดแผ่น {sheet_no} ใน drawing.sections')
    with clipping(sec):
        e_solids.EXTRA[:] = [s_struct.build]; e_solids.POST[:] = [s_struct.post]
        c = Ctx(doc, m, scale or elev_scale(m), extent=(0, 0, 1, 1))
        try: bb = e_outline.compute(c, sec['look'])
        finally: e_solids.EXTRA[:] = []; e_solids.POST[:] = []
        e_outline.roof_u(c); s_cut.split_ground(c)
        c.x0, c.y0, c.x1, c.y1 = bb
        c.levels = e_levels.pick(m)
        lw = max([text_w(lab, 1.7 * c.k) for _, _, lab in c.levels] + [0])
        det = s_det.plan(c, sheet_no)                 # 5c-5 แบบขยายชายคา / รางตื้น 1:10 (คอลัมน์ข้อความซ้าย)
        lm = [x for x in (s_notes.left_extent(c, sheet_no), det['xcol']) if x is not None]
        e_frame.layout(c, lw, s_notes.TOP_RESERVE_MM, min(lm) if lm else None)
        e_outline.draw(c)
        e_patt.draw(c)
        e_open.draw(c)
        e_fx.draw(c)
        s_cut.draw(c)
        from sect import doors as s_doors; c.info['sect_doors'] = s_doors.draw(c)     # บานเลื่อนมองข้าง: คิ้วกรอบ + กระจก (ต้นฉบับ A.4.01)
        e_levels.draw_lines(c, c.lay['xl'], c.lay['xr'])
        s_cut.ground(c)
        e_grid.draw(c)
        e_levels.draw(c, c.level_x, outer=True)       # 5d มิติรวมเส้นที่ 2 (ต้นฉบับทุกแผ่น)
        s_dims.draw(c, sheet_no)                      # 5c-4 มิติความสูงภายใน + มิติย่อยแถวบนกริด
        s_rooms.draw(c, sheet_no)                     # 5c-2 ป้ายห้อง (ชื่อ + รหัสพื้น + ระดับ) ที่ผิวพื้น
        s_notes.draw(c, sheet_no)                     # 5c-1 ป้ายชี้โครงหลังคา + ป้ายฝ้า (หลังกริด/ระดับ: หลบข้อความที่วางแล้ว)
        s_tags.draw(c, sheet_no)                      # 5c-3 ป้ายวัสดุผนัง (ผนังตัด 2 หน้า + ผนังหลัง) + วงกลมเลขประตู
        s_det.draw(c, sheet_no, det)                  # 5c-5 แบบขยาย (คัดลอกเส้นรูปตัดที่วาดแล้ว → ต้องอยู่ท้าย)
        e_frame.title(c, sec['id'], sheet_no, title, sym='sect')     # 5c-5 สามเหลี่ยม+วงกลม (รูปด้านคงหกเหลี่ยม)
        frame.frame_block(c, sheet_no)
    c.info['cut_faces'] = sum(1 for f in c.faces if f.cut)
    return dict(scale=c.scale, look=sec['look'], frame=c.info.pop('frame'), **c.info)


PAGES = {'A.2.01': draw_plan, 'A.2.02': draw_roof}
from detail import fixplan as d_fixplan
PAGES['A.6.03'] = lambda doc, m, scale=None: d_fixplan.draw(doc, m, scale)   # ก้อน 6a แบบขยาย: แปลนตำแหน่งสุขภัณฑ์
from detail import disroom as d_disroom
PAGES['A.6.02'] = lambda doc, m, scale=None: d_disroom.draw(doc, m, scale or 25)   # ก้อน 6b แบบขยายห้องน้ำคนพิการ 1:25
from detail import counter as d_counter
PAGES['A.6.04'] = lambda doc, m, scale=None: d_counter.draw(doc, m, scale or 25)   # ก้อน 6c แบบขยายเคาน์เตอร์ แปลน+รูปตัด 1:25
from detail import counter_elev as d_counter_elev
PAGES['A.6.05'] = lambda doc, m, scale=None: d_counter_elev.draw(doc, m, scale or 25)   # ก้อน 6d รูปด้านเคาน์เตอร์ T.1/T.2 1:25
from detail import mount as d_mount
PAGES['A.6.01'] = lambda doc, m, scale=None: d_mount.draw(doc, m, scale or 25)   # ก้อน 6e รายการสุขภัณฑ์ + มาตรฐานการติดตั้ง 1:25
from detail import ramp as d_ramp
PAGES['A.5.01'] = lambda doc, m, scale=None: d_ramp.draw(doc, m, scale or 25)   # ก้อน 6f แบบขยายทางลาด แปลน + รูปตัด X 1:25 / Y 1:10
from detail import doors as d_doors
PAGES['A.7.01'] = lambda doc, m, scale=None: d_doors.draw(doc, m, scale or 25)   # ก้อน 7 แบบขยายประตู + ป้าย D.1–D.3
for _e in default_elevations(): PAGES[_e['sheet']] = (lambda sh: (lambda doc, m, scale=None: draw_elev(doc, m, scale, sheet_no=sh)))(_e['sheet'])
for _n in range(1, 7): PAGES[f'A.4.0{_n}'] = (lambda sh: (lambda doc, m, scale=None: draw_sect(doc, m, scale, sheet_no=sh)))(f'A.4.0{_n}')


def draw_found(doc, m, scale=None, sheet_no='S.2.01', title='แปลนฐานราก, เสาตอม่อ'):
    """แบบโครงสร้าง S.2.01 (structural/ · ต้นฉบับ ท12) — มาตราส่วนเท่าแปลนพื้น"""
    from structural import common as s_common, sgrid as s_grid, found as s_found
    sym_lib(doc)
    ext = s_found.extent(m)
    if ext is None: raise SystemExit('โมเดลไม่มีฐานแผ่น (supports kind spread) — เขียน S.2.01 ไม่ได้')
    c = Ctx(doc, m, scale or pick_scale(Plan(m)), extent=ext)
    s_common.setup(doc)
    bb = s_grid.draw(c, ext)
    s_found.draw(c)
    s_grid.dims(c)
    s_common.layout(c, bb)
    s_common.title(c, sheet_no, title)
    s_common.to_s(doc)
    return dict(scale=c.scale, frame=c.info.pop('frame'), **c.info)


PAGES['S.2.01'] = draw_found


def draw_beams(doc, m, scale=None, sheet_no='S.2.02', title='แปลนคาน, เสา, พื้น'):
    """แบบโครงสร้าง S.2.02 แปลนคาน เสา พื้น (structural/beams · ต้นฉบับ ท12)"""
    from structural import common as s_common, sgrid as s_grid, beams as s_beams
    sym_lib(doc)
    ext = s_beams.extent(m)
    if ext is None: raise SystemExit('โมเดลไม่มีคานคอดิน/พื้น — เขียน S.2.02 ไม่ได้')
    c = Ctx(doc, m, scale or pick_scale(Plan(m)), extent=ext); c.slab_ext = ext
    s_common.setup(doc)
    bb = s_grid.draw(c, ext)
    s_beams.draw(c)
    s_grid.dims(c)
    s_beams.dims(c)
    s_common.layout(c, bb)
    s_common.title(c, sheet_no, title)
    s_common.to_s(doc)
    return dict(scale=c.scale, frame=c.info.pop('frame'), **c.info)


PAGES['S.2.02'] = draw_beams


def draw_steel(doc, m, scale=None, sheet_no='S.2.03'):
    """แบบโครงสร้าง S.2.03 แปลนอะเส · S.2.04 แปลนอะเสรับโครงหลังคา + แบบขยายโครง TRUSS · S.2.05 แปลนโครงสร้างหลังคา (structural/steel)"""
    from structural import common as s_common, sgrid as s_grid, steel as s_steel
    from roof import outline as r_outline
    sym_lib(doc)
    ext = r_outline.extent(m)
    if ext is None: raise SystemExit('โมเดลไม่มี roofs[].outline — เขียนแปลนโครงหลังคาไม่ได้')
    c = Ctx(doc, m, scale or pick_scale(Plan(m)), extent=ext); c.truss_sheet = 'S.2.04'
    s_common.setup(doc)
    bb = s_grid.draw(c, ext)
    {'S.2.03': s_steel.plan_203, 'S.2.04': s_steel.plan_204, 'S.2.05': s_steel.plan_205}[sheet_no](c)
    s_grid.dims(c, edges=ext)
    bb = (bb[0], bb[1], max(bb[2], s_steel.legend_right(c)), bb[3])   # รวมตารางรายการเหล็ก (ต้นฉบับจัดกลางรวมตาราง)
    tb = None
    if sheet_no == 'S.2.04':
        tb = s_steel.truss_elev(c, ext[1] - 25 * c.k)
        if tb: bb = (min(bb[0], tb[0]), min(bb[1], tb[1]), bb[2], bb[3])
    bb0 = bb
    if tb: bb = (bb[0], bb[1], bb[2], bb0[3])
    s_common.layout(c, bb, dx_mm=-5.7, dy_mm=5.6 if tb else 0)   # ซ้อน PDF ต้นฉบับ S.2.03/S.2.04 (กริด 1 ห่างขอบกรอบ 74 มม.)
    s_steel.legend(c, c.steel)
    titles = {'S.2.03': 'แปลนอะเส', 'S.2.04': 'แปลนอะเสรับโครงหลังคา', 'S.2.05': 'แปลนโครงสร้างหลังคา'}
    if tb:
        s_common.title(c, sheet_no, 'แบบขยายโครง TRUSS ' + next((o['mark'] for o in c.steel if o['t'] == 'truss_chord'), ''), uy=c.lay['uy'] - 4.2 * c.k)   # ซ้อนต้นฉบับ S.2.04
        s_common.title(c, sheet_no, titles[sheet_no], uy=tb[3] + 15.3 * c.k, frame=False)
    else: s_common.title(c, sheet_no, titles[sheet_no])
    s_common.to_s(doc)
    return dict(scale=c.scale, frame=c.info.pop('frame'), **c.info)


for _s in ('S.2.03', 'S.2.04', 'S.2.05'): PAGES[_s] = (lambda sh: (lambda doc, m, scale=None: draw_steel(doc, m, scale, sheet_no=sh)))(_s)


def draw_fdetail(doc, m, scale=None, sheet_no='S.3.01'):
    """แบบโครงสร้าง S.3.01 แบบขยายฐานราก (TOP/SECTION VIEW 1:20) + แผ่นเหล็กหัวเสา 1:10 (structural/fdetail · ต้นฉบับ ท12)"""
    from structural import common as s_common, fdetail as s_fd
    from common import frame
    sym_lib(doc)
    c = Ctx(doc, m, scale or 20, extent=(0, 0, 1, 1))
    c.lay = dict(s=c.scale / 100, ox=0.0, oy=0.0)
    s_common.setup(doc)
    if not s_fd.types(m): raise SystemExit('โมเดลไม่มีฐานแผ่น (supports kind spread) — เขียน S.3.01 ไม่ได้')
    s_fd.draw(c)
    frame.frame_block(c, sheet_no)
    s_common.to_s(doc)
    return dict(scale=c.scale, frame=c.info.pop('frame'), **c.info)


PAGES['S.3.01'] = draw_fdetail


def draw_sdetail(doc, m, scale=None, sheet_no='S.3.02'):
    """แบบโครงสร้าง S.3.02 แบบขยายเสา/คาน 1:20 · ทางลาด 1:10 · พื้น GS ใน/นอก 1:15 (structural/sdetail · ต้นฉบับ ท12)"""
    from structural import common as s_common, sdetail as s_sd
    from common import frame
    sym_lib(doc)
    c = Ctx(doc, m, scale or 20, extent=(0, 0, 1, 1))
    c.lay = dict(s=c.scale / 100, ox=0.0, oy=0.0)
    s_common.setup(doc)
    info = s_sd.draw(c)
    if not info: raise SystemExit('โมเดลไม่มีเสา/คาน/พื้น GS — เขียน S.3.02 ไม่ได้')
    frame.frame_block(c, sheet_no)
    s_common.to_s(doc)
    return dict(scale=c.scale, frame=c.info.pop('frame'), **c.info, **info)


PAGES['S.3.02'] = draw_sdetail


def draw_notes(doc, m, scale=None, sheet_no='S.1.01'):
    """แบบโครงสร้าง S.1.01 รายการประกอบแบบโครงสร้าง (structural/notes · รูปแบบตาม A.0.01 ต้นฉบับ ท12 · กรอบ 1:50)"""
    from structural import common as s_common, notes as s_notes
    from common import frame
    c = Ctx(doc, m, scale or 50, extent=(0, 0, 1, 1))
    c.lay = dict(s=c.scale / 100, ox=0.0, oy=0.0)
    s_common.setup(doc)
    info = s_notes.draw(c, sheet_no)
    frame.frame_block(c, sheet_no)
    s_common.to_s(doc)
    return dict(scale=c.scale, frame=c.info.pop('frame'), **info)


PAGES['S.1.01'] = draw_notes


def draw_general_notes(doc, m, scale=None, sheet_no='A.0.01'):
    """A.0.01 รายละเอียดประกอบแบบทั่วไป (general/notes · ต้นฉบับ ท12 แก้ตาม docs/a001_conflicts.md · รูปแบบเดียวกับ S.1.01 กรอบ 1:50)"""
    from general import notes as g_notes
    from common import frame
    c = Ctx(doc, m, scale or 50, extent=(0, 0, 1, 1))
    c.lay = dict(s=c.scale / 100, ox=0.0, oy=0.0)
    info = g_notes.draw(c, sheet_no)
    frame.frame_block(c, sheet_no)
    return dict(scale=c.scale, frame=c.info.pop('frame'), **info)


PAGES['A.0.01'] = draw_general_notes


def draw_wallstd(doc, m, scale=None, sheet_no='S.3.03'):
    """แบบโครงสร้าง S.3.03 แบบมาตรฐานเสาเอ็น ทับหลัง คานเอ็น (structural/wallstd · มาตรฐาน A-19/A-20 · ไม่มีในต้นฉบับ ท12) — กรอบ 1:20"""
    from structural import common as s_common, wallstd as s_ws
    from common import frame
    sym_lib(doc)
    c = Ctx(doc, m, scale or 20, extent=(0, 0, 1, 1))
    c.lay = dict(s=c.scale / 100, ox=0.0, oy=0.0)
    s_common.setup(doc)
    info = s_ws.draw(c)
    if not info: raise SystemExit('โมเดลไม่มีเสาเอ็น/ทับหลัง (stiffener/lintel) — เขียน S.3.03 ไม่ได้')
    frame.frame_block(c, sheet_no)
    s_common.to_s(doc)
    return dict(scale=c.scale, frame=c.info.pop('frame'), **info)


PAGES['S.3.03'] = draw_wallstd


def draw_sanplan(doc, m, scale=None, sheet_no='SN.2.01'):
    """แบบสุขาภิบาล SN.2.01 น้ำเสีย · SN.2.02 น้ำดี (sanitary/plan · ต้นฉบับ ท12) — มาตราส่วนเท่าแปลนพื้น"""
    from sanitary import common as sn_common, plan as sn_plan
    sym_lib(doc)
    if not ((m.get('mep') or {}).get('plumbing') or {}).get('pipes'): raise SystemExit(f'โมเดลไม่มีท่อสุขาภิบาล (mep.plumbing.pipes) — เขียน {sheet_no} ไม่ได้')
    kind, title = {'SN.2.01': ('waste', 'แปลนระบบสุขาภิบาล (น้ำเสีย)'), 'SN.2.02': ('cw', 'แปลนระบบสุขาภิบาล (น้ำดี)')}[sheet_no]
    c = Ctx(doc, m, scale or pick_scale(Plan(m)))
    sn_common.setup(doc)
    r = sn_plan.draw(c, kind)
    if r is None: raise SystemExit(f'โมเดลไม่มีท่อระบบ {kind} — เขียน {sheet_no} ไม่ได้')
    T = sn_plan.annotate(c, kind, r); k = c.k; B = r['B']
    left, top = sn_common.grid(c, top=(B[3] if kind == 'waste' else T[3]) + 11.4 * k, left=min(T[0], c.x0) - 14 * k)
    sn_common.layout(c, max(c.x1, 0), B[1], sn_plan.TW, left)
    if top > c.lay['ft'] - 2 * k: c.info['over_top_mm'] = round((top - c.lay['ft']) / k, 1)
    sn_plan.legend(c, c.lay['uy'] + (22.6 if kind == 'waste' else 9.6) * k)
    x0 = sn_common.title(c, sheet_no, title)
    if kind == 'waste': sn_plan.note(c, x0)
    sn_common.to_sn(doc)
    return dict(scale=c.scale, frame=c.info.pop('frame'), **c.info)


for _s in ('SN.2.01', 'SN.2.02'): PAGES[_s] = (lambda sh: (lambda doc, m, scale=None: draw_sanplan(doc, m, scale, sheet_no=sh)))(_s)


def draw_septic(doc, m, scale=None, sheet_no='SN.3.01'):
    """แบบสุขาภิบาล SN.3.01 แบบขยายถังบำบัดน้ำเสีย (sanitary/septic) 1:20"""
    from sanitary import common as sn_common, septic as sn_sep
    from structural import common as s_common
    sym_lib(doc)
    c = Ctx(doc, m, scale or 20, extent=(0, 0, 1, 1))
    s_common.setup(doc); sn_common.setup(doc)
    k = c.k; s = c.scale / 100; c.lay = dict(s=s, ox=0.0, oy=0.0, fr=FRAME_W * s, uy=37.1 * k)
    info = sn_sep.draw(c)
    if not info: raise SystemExit('โมเดลไม่มีถังบำบัด (equipment septic_tank + พื้น work septic) — เขียน SN.3.01 ไม่ได้')
    sn_common.title(c, sheet_no, 'แบบขยายถังบำบัดน้ำเสีย')
    sn_common.title(c, sheet_no, 'ขยายพื้นรับน้ำหนักถังบำบัด', x1=(sn_sep.SLAB['x'] + 85) * k, frame=False)
    sn_common.to_sn(doc, s_too=True)
    return dict(scale=c.scale, frame=c.info.pop('frame'), **c.info, **info)


PAGES['SN.3.01'] = draw_septic


def draw_elecplan(doc, m, scale=None, sheet_no='E.2.01'):
    """แบบไฟฟ้า E.2.01 แปลนระบบไฟฟ้าและแสงสว่าง (electrical/plan · ต้นฉบับ ท12) — เส้นสายเลือกที่ drawing.electrical.wiring"""
    from sanitary import common as sn_common, plan as sn_plan
    from electrical import common as e_common, plan as e_plan
    sym_lib(doc)
    if not ((m.get('mep') or {}).get('electrical') or {}).get('points'): raise SystemExit(f'โมเดลไม่มีจุดไฟฟ้า (mep.electrical.points) — เขียน {sheet_no} ไม่ได้')
    c = Ctx(doc, m, scale or pick_scale(Plan(m)))
    e_common.setup(doc)
    mode, B = e_plan.draw(c); k = c.k
    left, top = sn_common.grid(c, top=B[3] + 11.4 * k, left=min(B[0], c.x0) - 14 * k)
    R, yb = max(c.x1, B[2]), min(B[1], c.y0)
    sn_common.layout(c, R, yb, sn_plan.TW, left)
    room = (c.lay['ft'] - 2 * k - top) / k                      # ที่ว่างเหนือหัวกริด → ยกแปลนขึ้นครึ่งหนึ่ง (ไม่เกิน 14 มม.)
    if room > 0: sn_common.layout(c, R, yb - min(room / 2, 14) * k, sn_plan.TW, left)
    if top > c.lay['ft'] - 2 * k: c.info['over_top_mm'] = round((top - c.lay['ft']) / k, 1)
    sn_common.title(c, sheet_no, 'แปลนระบบไฟฟ้าและแสงสว่าง')
    y = e_plan.legend(c, c.lay['ft'] - 6 * k, mode)
    y = e_plan.notes(c, e_plan.circuits(c, y - 4 * k), mode)
    c.info['column_room_mm'] = round((y - c.lay['uy'] - 6 * k) / k, 1)       # ที่ว่างเหนือชื่อรูปหลังวางตาราง + หมายเหตุ (ติดลบ = ชน)
    e_common.to_e(doc)
    return dict(scale=c.scale, frame=c.info.pop('frame'), **c.info)


PAGES['E.2.01'] = draw_elecplan


def draw_ref(doc, m, scale=None, sheet_no='REF.01'):
    """ก้อน 3 ผังอ้างอิงรหัสชิ้น REF.01–REF.04 (refplan/ · รหัส = id ในโมเดล ชุดเดียวกับหน้าคำนวณปริมาณ)"""
    from structural import common as s_common, sgrid as s_grid
    from refplan import sheets as r_sheets
    sym_lib(doc)
    ext = r_sheets.extent(m)
    if ext is None: raise SystemExit('โมเดลไม่มีพื้น/คาน/ฐานราก/ผนัง — เขียนผังอ้างอิงไม่ได้')
    c = Ctx(doc, m, scale or pick_scale(Plan(m)), extent=ext)
    s_common.setup(doc)
    bb = s_grid.draw(c, ext)
    P = r_sheets.placer(c, ext)
    r_sheets.DRAW[sheet_no](c, P)
    s_grid.dims(c)
    s_common.layout(c, bb)
    r_sheets.note(c, P, sheet_no)
    s_common.title(c, sheet_no, r_sheets.SHEETS[sheet_no], frame=False)
    from refplan import frame as r_frame
    r_frame.draw(c, sheet_no, r_sheets.SHEETS[sheet_no], total=len(r_sheets.SHEETS))   # กรอบเรียบ ไม่ใช่กรอบหน่วยงาน (Earth 22 ธ.ค. 2569)
    s_common.to_s(doc)
    c.info.update(labels=P.stat)
    return dict(scale=c.scale, frame=c.info.pop('frame'), **c.info)


for _s in ('REF.01', 'REF.02', 'REF.03', 'REF.04'): PAGES[_s] = (lambda sh: (lambda doc, m, scale=None: draw_ref(doc, m, scale, sheet_no=sh)))(_s)


def draw_site(doc, m, scale=None):
    """A.1.01 ผังบริเวณ 1:500 (siteplan/ · รอบข้างยกจากต้นฉบับ อาคารจากโมเดล — Earth 22 ธ.ค. 2569)"""
    from siteplan import sheet as sp_sheet
    sym_lib(doc)
    return sp_sheet.draw(doc, m, scale)


def draw_cover(doc, m, scale=None):
    """ปก (siteplan/cover · ไม่มีเลขแผ่น)"""
    from siteplan import cover as sp_cover
    return sp_cover.draw(doc, m)


PAGES['A.1.01'] = draw_site
PAGES['COVER'] = draw_cover


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('model'); ap.add_argument('out'); ap.add_argument('--scale', type=int); ap.add_argument('--page', default='A.2.01', choices=sorted(PAGES), help='แผ่นที่จะเขียน'); ap.add_argument('--sheet', help='ไฟล์ชื่อโครงการ/ผู้ลงนาม (.sheet.json) — แทน meta.sheet')
    ap.add_argument('--no-kb', action='store_true', help='ยอมใช้รูปสุขภัณฑ์สำรองเมื่อไม่มีคลังบล็อกต้นฉบับ (UD_KB_DRAWING)')
    ap.add_argument('--wiring', choices=('conduit', 'control'), help='E.2.01: เส้นสายแบบแนวท่อตามโมเดล+อักษรคุม / เส้นโยงสวิตช์-โคม (แทน drawing.electrical.wiring · ถาม Earth ทุกครั้งที่เขียน)')
    a = ap.parse_args()
    m = json.load(open(a.model, encoding='utf-8'))
    from siteplan import sheet as _sp; _sp.MODEL_DIR = os.path.dirname(os.path.abspath(a.model))
    kb = os.environ.get('UD_KB_DRAWING')          # 21 ธ.ค. 2569: ชุดเช้าส่งไปโดยไม่ตั้งค่า → สุขภัณฑ์ผิด/หาย 15 แผ่น จึงหยุดแทนการข้ามเงียบ ๆ
    if a.page.startswith(('A.1.01', 'A.2.01', 'A.3', 'A.4', 'A.6', 'SN.2', 'E.2')) and not a.no_kb and not (kb and os.path.exists(os.path.join(kb, 'ud_fixtures_t12.dxf'))):
        raise SystemExit('หยุด: ไม่พบคลังบล็อกสุขภัณฑ์ — ตั้ง UD_KB_DRAWING=<_claude_kb/drawing> (ตั้งใจใช้รูปสำรองให้ใส่ --no-kb)')
    if a.sheet: m.setdefault('drawing', {})['sheet'] = json.load(open(a.sheet, encoding='utf-8'))
    if a.wiring: m.setdefault('drawing', {}).setdefault('electrical', {})['wiring'] = a.wiring
    doc = ezdxf.readfile(TEMPLATE)
    info = PAGES[a.page](doc, m, a.scale)
    doc.saveas(a.out)
    print(json.dumps(info, ensure_ascii=False))


if __name__ == '__main__':
    main()

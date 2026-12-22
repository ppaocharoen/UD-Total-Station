"""S.1.01 รายการประกอบแบบโครงสร้าง (M6 · Earth 21 ธ.ค. 2569)

รูปแบบตามแผ่น A.0.01 "รายละเอียดประกอบแบบทั่วไป" ต้นฉบับ ท12 (MTEXT เดียว 2 คอลัมน์ วัดจาก DXF):
- กรอบ A3 ที่ 1:50 (สเกลบล็อก 0.5) · ชื่อแผ่นสี 4 สูง 0.18 กลางกรอบ · ข้อความ wf 0.925
- หัวข้อสี 3 สูง 0.11 · เนื้อความสี 1 สูง 0.088 · ข้อย่อยมีเลข: เลขที่ 0.22 ข้อความเริ่ม 0.44 (หัวข้อเยื้องเท่ากันทุกบรรทัด)
- คอลัมน์กว้าง 9.778 ห่างกัน 0.172 สูง 12.067 (ไหลไปคอลัมน์ขวาเมื่อเต็ม) · ระยะบรรทัด 2.6 h (วัดจาก PDF) · เว้น 1 บรรทัดระหว่างหัวข้อ
- ไม่ใช้ × · (cordia.shx ไม่มี) → x และคำเชื่อม
- ตัดบรรทัดด้วยความกว้างจริงของ cordia.shx (common.core.wrap) → ตัวอักษรไม่ล้นคอลัมน์/ไม่ทับกัน

เนื้อหา: สร้างจากค่าในโมเดล (materials C · design.supports · สมาชิกเสาเอ็น) + drawing.struct.s101 (ค่าที่แบบต้นฉบับไม่ระบุ —
ระยะหุ้ม เกรดเหล็ก ระยะทาบ เก็บใน drawing เพื่อไม่ให้ quantities ล้าสมัย) · drawing.struct.s101.sections = [{head, items[]}] แทนข้อความทั้งหมดได้
"""
import re
from common.core import wrap

COL_X0, TOP_Y = 0.260, 13.186          # มุมบนซ้ายข้อความ (ม. จากมุมล่างซ้ายกรอบ ที่ 1:50 · DXF ต้นฉบับ A.0.01)
COL_W, GUTTER, COL_H = 9.778, 0.172, 12.067
MIN_Y = 1.105 + 0.25                   # ฐานบรรทัดล่างสุด: เหนือขอบบนแถบชื่อแบบ (1.105) อย่างน้อย 0.25 (A.0.01 ล้นถึงแถบชื่อ 22 ธ.ค. 2569)
TITLE_AT = (10.077, 13.331)            # ชื่อแผ่น กึ่งกลาง-ฐาน
H_HEAD, H_BODY, H_TITLE, WF = 0.11, 0.088, 0.18, 0.925
NUM_X, IND_X = 0.22, 0.44
PITCH = 2.6                             # ระยะบรรทัด / ความสูงตัวอักษร (วัดจาก PDF ต้นฉบับ A.0.01: เนื้อความ 13 pt = 0.229 ม.)
FIRST = 1.9                             # บรรทัดแรก: ฐานต่ำกว่าขอบบน MTEXT 1.9 h ของหัวข้อ

DEFAULTS = {
    'title': 'รายการประกอบแบบโครงสร้าง',
    'cover': {'footing_bottom': 0.075, 'footing_soil': 0.05, 'pedestal': 0.05, 'other': 0.025},
    'grades': {'RB': 'SR24 ตาม มอก. 20-2559', 'DB': 'SD40 ตาม มอก. 24-2559', 'steel': 'SSC400 ตาม มอก. 1228-2561',
               'box': 'STKR400 ตาม มอก. 107-2566'},
    'lap': {'DB': 40, 'RB': 48},
    'stiffener_sheet': 'S.3.03', 'footing_sheet': 'S.3.01',
}


def _f(v):
    """ระยะ ม. แบบแบบก่อสร้าง: 0.075 · 0.05 · 0.10"""
    s = f'{v:.3f}'.rstrip('0')
    return s + '0' if len(s.split('.')[1]) < 2 else s


def values(m):
    """ค่าที่ใช้เขียน — จากโมเดลก่อน ไม่มีจึงใช้ DEFAULTS · คืน dict + รายการคำเตือน"""
    st = ((m.get('drawing') or {}).get('struct') or {}).get('s101') or {}
    v = {k: (dict(DEFAULTS[k], **(st.get(k) or {})) if isinstance(DEFAULTS[k], dict) else st.get(k, DEFAULTS[k])) for k in DEFAULTS}
    warn = []
    conc = next((x for x in m.get('materials', []) if x.get('kind') == 'concrete'), None)
    v['fc'] = conc.get('fc') if conc else None
    v['specimen'] = (conc or {}).get('specimen', 'cube')
    if not conc: warn.append('โมเดลไม่มีวัสดุคอนกรีต — ไม่เขียนกำลังอัด')
    ds = (m.get('design') or {}).get('supports') or {}
    sp = [s for s in m.get('supports', []) if s.get('kind') == 'spread']
    qa = sorted({(ds.get(s['id']) or {}).get('soil_qa') for s in sp} - {None})
    v['qa'] = qa[0] if qa else None
    if len(qa) > 1: warn.append(f'ค่ารับดินไม่เท่ากันทุกฐาน {qa} — เขียนค่าต่ำสุด')
    v['sand'] = max((s.get('sand') or 0 for s in sp), default=0)
    v['lean'] = max((s.get('lean') or 0 for s in sp), default=0)
    laps = sorted({(ds.get(s['id']) or {}).get('rebar', {}).get('dowel_lap') for s in sp} - {None})
    v['dowel_lap'] = laps[-1] if laps else None
    # เสาเอ็น/ทับหลัง: ขนาดหน้าตัดที่ใช้มากสุด + เหล็กจากหมายเหตุสมาชิก (โมเดลยังไม่มีสเปกใน design)
    secs = {s['id']: s for s in m.get('sections', [])}
    ties = [x for x in m.get('members', []) if x['type'] in ('stiffener', 'lintel')]
    v['ties'] = None
    if ties:
        from collections import Counter
        sid = Counter(x['section'] for x in ties).most_common(1)[0][0]; s = secs.get(sid, {})
        r = next((re.search(r'(\d+)-RB ?(\d+).*?RB ?(\d+) ?@ ?([0-9.]+)', x.get('note') or '') for x in ties if re.search(r'\d+-RB ?\d+', x.get('note') or '')), None)
        v['ties'] = dict(b=s.get('b'), h=s.get('h'), n=r and int(r.group(1)), d=r and int(r.group(2)), sd=r and int(r.group(3)), ss=r and float(r.group(4)))
        if not r: warn.append('ไม่พบเหล็กเสาเอ็น/ทับหลังในหมายเหตุสมาชิก — เขียนเฉพาะขนาด')
    return v, warn


def sections(m):
    """[(หัวข้อ, [ข้อ…])] — drawing.struct.s101.sections แทนทั้งหมดได้"""
    st = ((m.get('drawing') or {}).get('struct') or {}).get('s101') or {}
    if st.get('sections'): return [(s['head'], list(s.get('items') or [])) for s in st['sections']], []
    from general.notes import TIS_NOTE      # ข้อคลุม มอก. ร่วมกับ A.0.01 (import ที่นี่ กันวน: general.notes ใช้โมดูลนี้)
    v, warn = values(m); c, g, lap = v['cover'], v['grades'], v['lap']
    out = [('บททั่วไป', [
        'หน่วยวัดในแบบโครงสร้างเป็นเมตร นอกจากระบุไว้เป็นอย่างอื่น ระยะระหว่างโครงสร้างวัดจากศูนย์กลางถึงศูนย์กลาง',
        'ให้ใช้แบบโครงสร้างร่วมกับแบบสถาปัตยกรรมและรายละเอียดประกอบแบบทั่วไป (A.0.01) หากตัวเลขหรือรายละเอียดขัดแย้งกัน '
        'ให้ผู้รับจ้างแจ้งผู้ควบคุมงานเพื่อแก้ไขให้ถูกต้องก่อนดำเนินการก่อสร้าง',
        TIS_NOTE])]
    conc = []
    if v['fc']:
        spec = 'ลูกบาศก์ 0.15x0.15x0.15 ม.' if v['specimen'] == 'cube' else 'ทรงกระบอก ขนาดเส้นผ่านศูนย์กลาง 0.15 ม. สูง 0.30 ม.'
        conc.append(f'คอนกรีตโครงสร้างต้องมีกำลังอัดประลัยไม่น้อยกว่า {v["fc"]:g} กก./ตร.ซม. ทดสอบจากตัวอย่าง{spec} อายุ 28 วัน')
    conc += ['กรณีใช้คอนกรีตผสมเสร็จ ให้ส่งรายการคำนวณส่วนผสม (Concrete Mix Design) ให้ผู้ว่าจ้างเห็นชอบก่อนดำเนินการ',
             'การเทคอนกรีตต้องใช้เครื่องเขย่าคอนกรีตหรือกระทุ้งให้คอนกรีตแน่นตัว เมื่อถอดแบบแล้วต้องบ่มคอนกรีตให้ถูกต้องตามหลักวิชาการ']
    out.append(('คอนกรีต', conc))
    rb = [f'เหล็กเส้นกลม (RB) ชั้นคุณภาพ {g["RB"]} และเหล็กข้ออ้อย (DB) ชั้นคุณภาพ {g["DB"]}',
          f'ระยะหุ้มคอนกรีต (วัดถึงผิวเหล็กนอกสุด) ใต้ฐานราก {_f(c["footing_bottom"])} ม.  ผิวอื่นของฐานรากที่สัมผัสดิน {_f(c["footing_soil"])} ม.  '
          f'ตอม่อ {_f(c["pedestal"])} ม. และส่วนอื่นที่ไม่สัมผัสดิน รวมคานคอดิน {_f(c["other"])} ม.',
          f'ระยะทาบเหล็ก เหล็กข้ออ้อยไม่น้อยกว่า {lap["DB"]} เท่า และเหล็กเส้นกลมไม่น้อยกว่า {lap["RB"]} เท่าของขนาดเส้นผ่านศูนย์กลาง'
          + (f' ส่วนเหล็กเดือยตอม่อทาบ {_f(v["dowel_lap"])} ม.' if v['dowel_lap'] else ''),
          'ปลายเหล็กเส้นกลมงอขอ 180° ส่วนเหล็กปลอกงอขอ 135° ยาวต่อจากส่วนโค้ง 6 เท่าของขนาดเส้นผ่านศูนย์กลาง และไม่น้อยกว่า 0.05 ม.']
    out.append(('เหล็กเสริม', rb))
    fd = []
    if v['qa']:
        fd.append(f'ฐานรากเป็นฐานแผ่วางบนดิน ออกแบบให้ดินรับน้ำหนักปลอดภัยได้ไม่น้อยกว่า {v["qa"]:g} ตัน/ตร.ม. '
                  'หากดินที่หน้างานรับน้ำหนักได้น้อยกว่านี้ ให้แจ้งวิศวกรผู้ออกแบบก่อนดำเนินการ')
    if v['sand'] or v['lean']:
        p = ([f'ทรายหยาบอัดแน่นหนา {_f(v["sand"])} ม.'] if v['sand'] else []) + ([f'คอนกรีตหยาบหนา {_f(v["lean"])} ม.'] if v['lean'] else [])
        fd.append('รองใต้ฐานรากด้วย' + ' และ'.join(p))
    fd.append(f'ขนาดฐานรากและเหล็กเสริมดูแบบขยาย {v["footing_sheet"]} การประกอบแบบฐานรากและคานคอดินให้ใช้ไม้แบบหรือแบบเหล็กเท่านั้น '
              'ห้ามใช้ดินหรืออิฐทำเป็นแบบ')
    out.append(('ฐานราก', fd))
    if any(x['type'] in ('rafter', 'purlin', 'truss_chord', 'steel_beam', 'steel_column') for x in m.get('members', [])):
        shape = {s['id']: s.get('shape') for s in m.get('sections', [])}
        box = any(shape.get(x.get('section')) == 'box' for x in m.get('members', []))
        out.append(('โครงสร้างเหล็กรูปพรรณ', [
            f'เหล็กรูปพรรณขึ้นรูปเย็น ชั้นคุณภาพ {g["steel"]} ขนาดและความหนาตามแบบ',
            *([f'เหล็กกล่อง (ท่อเหล็กกล้าคาร์บอนสำหรับงานโครงสร้างทั่วไป) ชั้นคุณภาพ {g["box"]} ขนาดและความหนาตามแบบ'] if box else []),
            'ทาสีรองพื้นกันสนิม 1 ครั้งก่อนติดตั้ง รอยเชื่อมให้เชื่อมเต็มความยาวที่เหล็กทาบกัน '
            'เมื่อเชื่อมเสร็จแล้วให้ทาสีรองพื้นกันสนิมทับรอยเชื่อมอีกครั้ง แล้วทาสีน้ำมันทับหน้า 2 ครั้ง']))
    t = v['ties']
    if t:
        s = f'เสาเอ็น ทับหลัง และคานเอ็นยอดผนัง ค.ส.ล. ขนาด {_f(t["b"])}x{_f(t["h"])} ม.'
        if t['n']: s += f' เสริมเหล็ก {t["n"]}-RB {t["d"]} มม. ปลอกลูกโซ่ RB {t["sd"]} มม. @{_f(t["ss"])} ม.'
        out.append(('เสาเอ็น ทับหลัง คานเอ็นยอดผนัง', [s + f' ดูแบบมาตรฐาน {v["stiffener_sheet"]}']))
    return out, warn


def draw(c, sheet_no='S.1.01', secs=None, title=None, pre='S'):
    """เขียนข้อความลง c.msp (c.lay ox oy = มุมล่างซ้ายกรอบ · s = 0.5) · คืน info
    secs/title/pre ใช้ร่วมกับ A.0.01 (general/notes): secs = [(หัวข้อ, [ข้อ…], แบบ)] แบบ 'num' (ค่าเริ่ม) = ข้อมีเลข ·
    'plain' = ย่อหน้าไม่มีเลข (ข้อที่ขึ้นต้น '- ' = ข้อย่อยมีขีดนำ) · pre = คำนำหน้าชั้น (S- / A-)"""
    L = c.lay; s = L['s'] / 0.5; ox, oy = L['ox'], L['oy']
    m = c.m
    if secs is None: secs, warn = sections(m)
    else: warn = []
    title = title or (((m.get('drawing') or {}).get('struct') or {}).get('s101') or {}).get('title') or DEFAULTS['title']
    style = f'1-{c.scale}'
    P = lambda x, y: (ox + x * s, oy + y * s)

    def put(txt, x, y, h, color):
        e = c.msp.add_text(txt, height=h * s, dxfattribs={'layer': f'{pre}-ANNO-TEXT', 'style': style, 'color': color, 'width': WF})
        e.set_placement(P(x, y), align=__import__('ezdxf').enums.TextEntityAlignment.LEFT)
        return e

    t = c.msp.add_text(title, height=H_TITLE * s, dxfattribs={'layer': f'{pre}-ANNO-TITL', 'style': style, 'color': 4})
    t.set_placement(P(*TITLE_AT), align=__import__('ezdxf').enums.TextEntityAlignment.BOTTOM_CENTER)

    # จัดบรรทัด: (ชนิด, x, ข้อความ, h, สี) — ไหลลงคอลัมน์ (ย้ายทั้งหัวข้อ+บรรทัดแรกไปด้วยกัน)
    lines = []
    for i, sec in enumerate(secs):
        head, items, mode = sec[0], sec[1], (sec[2] if len(sec) > 2 else 'num')
        if i: lines.append(('gap', 0, '', H_BODY, 0))
        lines.append(('head', 0, head, H_HEAD, 3))
        for j, it in enumerate(items, 1):
            mark = f'{j}.' if mode == 'num' else ('-' if it.startswith('- ') else None)
            if mark == '-': it = it[2:]
            x = IND_X if mark else 0.0
            w = wrap(it, H_BODY * WF, COL_W - x)
            for k, ln in enumerate(w):
                if k == 0 and mark: lines.append(('num', NUM_X, mark, H_BODY, 1))
                lines.append(('body', x, ln, H_BODY, 1))
    col, y = 0, TOP_Y; boxes = []
    rows = []
    for kind, x, txt, h, color in lines:
        if kind == 'num': rows.append((kind, x, txt, h, color)); continue
        rows.append((kind, x, txt, h, color, h * PITCH))
    i = 0
    while i < len(rows):
        r = rows[i]
        if r[0] == 'num': i += 1; continue
        need = r[5] + (rows[i + 2][5] if r[0] == 'head' and i + 2 < len(rows) else 0)   # หัวข้อไม่ค้างท้ายคอลัมน์
        if y - need < max(TOP_Y - COL_H, MIN_Y) and col == 0 and y < TOP_Y: col, y = 1, TOP_Y
        if r[0] == 'gap' and y == TOP_Y: i += 1; continue
        y -= (FIRST * r[3] if y == TOP_Y else r[5]); x0 = COL_X0 + col * (COL_W + GUTTER)
        if r[0] != 'gap':
            put(r[2], x0 + r[1], y, r[3], r[4])
            boxes.append((x0 + r[1], y, r[2], r[3]))
        if i > 0 and rows[i - 1][0] == 'num': put(rows[i - 1][2], x0 + rows[i - 1][1], y, rows[i - 1][3], rows[i - 1][4])
        i += 1
    if y < max(TOP_Y - COL_H, MIN_Y) - 1e-6: warn.append('ข้อความเกินความสูงคอลัมน์ขวา — ล้นแถบชื่อแบบ')
    return dict(sections=len(secs), lines=len(boxes), columns=col + 1, bottom=round(y, 3), warnings=warn)

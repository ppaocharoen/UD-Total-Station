"""ก้อน 6e: A.6.01 รายการสุขภัณฑ์ + มาตรฐานการติดตั้ง 1:25 (ต้นฉบับ ท12 PDF หน้า 17) — สกิล dw-detail

แผ่นเดียว มาตราส่วนเดียว (Earth 13/20 ธ.ค. 2569):
1. ตาราง "รายการสุขภัณฑ์และอุปกรณ์ในห้องน้ำ" (ซ้ายบน · 6e-1) — สร้างจากโมเดลทั้งหมด
   · รายการ/ลำดับ = fixplan.items (fixture_types + finishes ที่ spec ลงท้าย (RAL.n)/(M.n)) · รหัสแบบเดียวกับ A.6.02/A.6.03 (K.2 · M.1)
   · สุขภัณฑ์: desc ตัด "พร้อม … และ …" เป็นบรรทัดย่อย = ชื่อของประกอบ + ชื่อหลัก + ยี่ห้อของรายการหลัก + รุ่น
     (ต้นฉบับ: "ท่อน้ำทิ้งอ่างล้างหน้า ยี่ห้อ … หรือเทียบเท่ารุ่น CT6809(HM)") · ของประกอบไม่มีรุ่น → ข้อความเดิมต่อท้ายชื่อ
   · ข้อความ "หรือเทียบเท่ารุ่น" ไม่เว้นวรรค (ต้นฉบับ)
   · ราวจับ: spec (ตัดรหัสวงเล็บ) + finishes[].product (ยี่ห้อ/รุ่น — แยกฟิลด์ ไม่แตะ spec ที่ BOQ/golden ใช้)
   · กระจก: ข้อความสั้นจาก drawing.fixplan.table (เหมือน A.6.03) ถ้ามี
   · หมายเหตุท้ายตาราง = drawing.details[A.6.01].note (ค่าเริ่มต้นตามต้นฉบับ)
2. มาตรฐานการติดตั้งสุขภัณฑ์ (ซ้ายล่าง · 6e-2) — ค่ามาตรฐานใน drawing.details[A.6.01].standard (ค่าเริ่มต้นตามต้นฉบับ · เตือนถ้าโมเดลต่าง)
3. รูปด้านห้องน้ำคนพิการ 3 รูป (ขวา · 6e-3) — ตำแหน่ง/มิติจากโมเดล
พิกัดบนแผ่น = มม. จากจุดตั้งกรอบ (ต้นฉบับ: กรอบ Plot Area มุมล่างซ้าย + (0.107, 0.249) ม. แบบเดียวกับ A.6.02)
"""
import re
from common.core import *
from detail import disroom as D
from detail import fixplan as FP

ROLES = ('detail_table',)
# ตาราง (ต้นฉบับ ท12 A.6.01 บล็อก A$C9946fea0 สเกล 0.5 · มม. จากจุดตั้งกรอบ)
TB = dict(x0=14.5, x1=203.8, top=259.0, head=7.65, row=5.55, num=8.56, code=17.86, pad=3.4,
          title_at=(50.2, 264.0), title_h=4.0)
NOTE = 'ตำแหน่ง FLOOR DRAIN สามารถปรับเปลี่ยนตำแหน่งได้ตามความเหมาะสมดูรายละเอียดตามแบบวิศวกรรมสุขาภิบาลและงานระบบ'


def _brand(d):
    r = re.search(r'(ยี่ห้อ\s.+?หรือเทียบเท่า)', d or '')
    return r.group(1) if r else ''


def _noun(d):
    """ชื่อหลักสั้นสำหรับบรรทัดของประกอบ: คำแรก ตัดตั้งแต่ "ชนิด" (อ่างล้างหน้าชนิดแขวนผนัง → อ่างล้างหน้า)"""
    w = (d or '').split()[0] if (d or '').split() else ''
    return re.sub(r'(ชาย|หญิง)$', '', re.split(r'ชนิด|พร้อม', w)[0])   # ต้นฉบับ "ฟลัชวาล์วโถปัสสาวะ" (ไม่มี ชาย · ให้พอดีบรรทัด)


def lines_of(it, ov):
    """บรรทัดของรายการ (บรรทัดแรก = รายการหลัก · ต่อไป = ของประกอบ)"""
    d = (it.get('desc') or '').strip()
    if it['kind'] == 'mirror':
        return [ov.get(it['code']) or FP.short_desc(it, {})]
    if it['kind'] == 'rail':
        prod = ((it.get('fin') or {}).get('product') or '').strip()
        return [re.sub(r'\s*\([A-Z]+\.\d+\)\s*$', '', d) + (f' {prod}' if prod else '')]
    main, _, acc = d.partition(' พร้อม')
    if not acc or not re.search(r'[A-Z0-9]', acc): return [d]       # "พร้อมหม้อน้ำ" ในชื่อ (โถส้วม) ไม่ใช่ของประกอบ
    out = [main.strip()]; br = _brand(main); nn = _noun(main)
    for p in re.split(r'\s+และ', acc):
        p = p.strip(); w = p.split(None, 1)
        name, rest = (w[0], w[1] if len(w) > 1 else '')
        if re.fullmatch(r'[A-Z0-9][A-Z0-9()\-\.]*', rest): out.append(f'{name}{nn} {br} รุ่น {rest}'.replace('  ', ' '))
        else: out.append(f'{name}{nn} {rest}'.strip())
    return out


def table(c, its, fxy, note):
    k, msp = c.k, c.msp; ov = ((c.m.get('drawing') or {}).get('fixplan') or {}).get('table') or {}
    X = lambda mm: fxy[0] + mm * k
    Y = lambda mm: fxy[1] + mm * k
    x0, x1 = X(TB['x0']), X(TB['x1']); xa = X(TB['x0'] + TB['num']); xb = xa + TB['code'] * k
    ytop = Y(TB['top']); yh = ytop - TB['head'] * k; R = TB['row'] * k
    A = {'layer': 'A-ANNO-TABL'}

    def T(txt, at, h, col, align='LEFT'):
        c.T(txt, at, h=h * k, layer='A-ANNO-TABL', align=align).dxf.color = col

    T('รายการสุขภัณฑ์และอุปกรณ์ในห้องน้ำ', (X(TB['title_at'][0]), Y(TB['title_at'][1])), TB['title_h'], 4)
    T('สัญลักษณ์', ((x0 + xb) / 2, (ytop + yh) / 2), 2.6, 4, 'MIDDLE_CENTER')
    T('รายการ', ((xb + x1) / 2, (ytop + yh) / 2), 2.6, 4, 'MIDDLE_CENTER')
    y = yh; tw = (x1 - xb) - 1.0 * k; rows = []      # ต้นฉบับข้อความยาวเกือบชนขอบขวา (ไม่ตัดบรรทัด)
    for i, it in enumerate(its, 1):
        ls = []
        for ln in lines_of(it, ov): ls += wrap(ln.replace('เทียบเท่า รุ่น', 'เทียบเท่ารุ่น').replace('⌀ ', '%%C').replace('⌀', '%%C'), 2.0 * k, tw - TB['pad'] * k) or ['']   # ⌀ → %%C (ต้นฉบับ · ฟอนต์ไม่มี ⌀)
        for j, ln in enumerate(ls):
            yb = y - R
            if j == 0:
                T(f'{i}.', (x0 + 3.2 * k, yb + 1.7 * k), 2.0, 2)
                T(it['code'], ((xa + xb) / 2, yb + 1.7 * k), 2.0, 2, 'CENTER')
            T(ln, (xb + TB['pad'] * k, yb + 1.7 * k), 2.0, 2)
            msp.add_line((x0 if j == len(ls) - 1 else xb, yb), (x1, yb), dxfattribs=dict(A, color=8))   # บรรทัดย่อย: เส้นเฉพาะช่องรายการ
            y = yb
        rows.append((it['code'], ls))
    yi = y
    T(note, (x0 + 11.9 * k, yi - R + 1.4 * k), 1.8, 1)
    yend = yi - R
    w = 0.35 * k
    msp.add_lwpolyline([(x0, ytop), (x1, ytop), (x1, yend), (x0, yend)], close=True, dxfattribs=dict(A, color=15, const_width=w))
    msp.add_lwpolyline([(x0, yh), (x1, yh)], dxfattribs=dict(A, color=15, const_width=w))
    msp.add_line((xa, yh), (xa, yi), dxfattribs=dict(A, color=15))
    msp.add_line((xb, ytop), (xb, yi), dxfattribs=dict(A, color=15))
    c.info['table'] = [f'{cd}:{len(ls)}' for cd, ls in rows]
    c.info['table_bottom_mm'] = round((yend - fxy[1]) / k, 2)
    return rows


def draw(doc, m, scale=25, sheet_no='A.6.01'):
    from common import frame
    sym_lib(doc)
    det = D.detail_of(m, sheet_no) or {}
    c = Ctx(doc, m, scale, extent=(0, 0, 1, 1))
    c.lay = dict(s=c.scale / 100, ox=0.0, oy=0.0)
    frame.frame_block(c, sheet_no)
    fxy = (c.lay['ox'], c.lay['oy'])
    table(c, FP.items(m), fxy, det.get('note') or NOTE)
    return dict(scale=c.scale, frame=c.info.pop('frame', None), **c.info)

"""ทดสอบรวมแบบทั้งชุด (drawing/plotset.py): ลำดับแผ่นตามต้นฉบับ ท12 · แผ่นที่ขาด · ผังอ้างอิงไม่ปนในชุดแบบ · รวม PDF 2 แผ่นจริง"""
import os, sys, json, tempfile, subprocess
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(R, 'tools', 'drawing'))
import drawdxf, plotset, pymupdf
fails = 0
def check(name, ok, info=''):
    global fails
    if not ok: fails += 1; print('FAIL', name, info)
T12 = os.path.join(R, 'examples/t12/t12.bm.json')
spec = json.load(open(os.path.join(R, 'examples/t12/t12.sheets.json'), encoding='utf-8'))
S = spec['sheets']
check('ต้นฉบับ 33 หน้าเรียงต่อกัน', [s['pdf_page'] for s in S] == list(range(1, 34)))
check('เลขแผ่นที่พิมพ์ตรงกับชื่อหน้า', all(s['printed_no'] in (None, s['page']) for s in S))
rows = plotset.sheet_list(drawdxf.PAGES, spec); pg = [r['page'] for r in rows]
check('ลำดับต้นฉบับไม่เปลี่ยน', [p for p in pg if p in {s['page'] for s in S}] == [s['page'] for s in S], pg)
check('S.1.01 ก่อน S.2.01 · S.3.03 หลัง S.3.02', pg.index('S.1.01') + 1 == pg.index('S.2.01') and pg.index('S.3.02') + 1 == pg.index('S.3.03'), pg)
check('ไม่มีผังอ้างอิง REF ในชุดแบบ', not any(p.startswith('REF') for p in pg), pg)
check('ทุกแผ่นที่เขียนได้อยู่ในรายการ (แผ่นใหม่ต้องเพิ่มใน t12.sheets.json)', not [r['page'] for r in rows if r['src'] == 'new'], [r['page'] for r in rows if r['src'] == 'new'])
r2 = plotset.sheet_list({'A.0.01', 'A.2.01', 'A.2.03', 'S.2.01'}, spec); p2 = [r['page'] for r in r2]
check('แผ่นที่เขียนไม่ได้ = ขาด', not next(r for r in r2 if r['page'] == 'A.2.02')['have'])
check('แผ่นใหม่แทรกตามเลข', p2.index('A.2.03') == p2.index('A.2.02') + 1, p2)
check('ไม่มีรายการต้นฉบับ: ปก A S E SN', [r['page'] for r in plotset.sheet_list({'SN.2.01', 'E.2.01', 'S.1.01', 'A.2.01', 'COVER', 'REF.01'})] == ['COVER', 'A.2.01', 'S.1.01', 'E.2.01', 'SN.2.01'])
with tempfile.TemporaryDirectory() as t:
    o = os.path.join(t, 's.pdf')
    r = subprocess.run([sys.executable, os.path.join(R, 'tools/drawing/plotset.py'), T12, o, '--only', 'S.2.01,A.2.02'], capture_output=True, text=True)
    check('รวม 2 แผ่นสำเร็จ', r.returncode == 0 and os.path.exists(o), r.stdout + r.stderr)
    if os.path.exists(o):
        d = pymupdf.open(o)
        check('2 หน้า A3 · สารบัญเรียงตามชุด', len(d) == 2 and [x[1].split()[0] for x in d.get_toc()] == ['A.2.02', 'S.2.01'] and abs(d[0].rect.width - 1190.6) < 2, d.get_toc())
print('test_plotset:', 'ผ่าน' if not fails else f'ไม่ผ่าน {fails}'); sys.exit(1 if fails else 0)

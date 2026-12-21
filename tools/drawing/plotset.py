"""เขียนแบบทั้งชุดจากโมเดล .bm.json → PDF ไฟล์เดียว เรียงแผ่นตามต้นฉบับ + เช็กแผ่นที่ขาด (22 ธ.ค. 2569)

ใช้: UD_KB_DRAWING=… UD_FONT_DIR=… python3 plotset.py <model.bm.json> <out.pdf> [--sheets <x.sheets.json>] [--dxf-dir <โฟลเดอร์>] [--jobs N] [--only A.2.01,S.2.01] [--check]

- ลำดับ: <model>.sheets.json ข้างโมเดล (sheets = ต้นฉบับ · extra = แผ่นที่ชุดเรามีเพิ่ม วางหน้าแผ่น before)
  ไม่มีไฟล์นี้ = ปก แล้ว A S E SN ตามเลขแผ่น
- แผ่นที่ drawdxf.PAGES ยังเขียนไม่ได้ = "ขาด" (รายงาน ไม่หยุด) · แผ่นที่เขียนแล้วผิดพลาด = "เขียนไม่สำเร็จ" และจบด้วยรหัส 1
- REF.* (ผังอ้างอิงปริมาณ ห้ามใช้ก่อสร้าง) ไม่อยู่ในชุดแบบ
- PDF มีสารบัญ (bookmark) เลขแผ่น + ชื่อแผ่น · --check = เช็กรายการแผ่นอย่างเดียว ไม่เขียน
"""
import sys, os, re, json, argparse, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)

GROUPS = ['COVER', 'A', 'S', 'E', 'SN']          # ลำดับหมวดเมื่อไม่มีรายการต้นฉบับ (ตามต้นฉบับ ท12)


def default_key(p):
    g = p.split('.')[0]
    return (GROUPS.index(g) if g in GROUPS else len(GROUPS), p)


def is_set_page(p): return not p.startswith('REF.')


def sheet_list(pages, spec=None):
    """→ [dict(page, title, src: orig|extra|new, have)] เรียงตามชุด · new = เขียนได้แต่ไม่อยู่ในรายการ (ต่อท้ายหมวดเดียวกัน)"""
    pages = {p for p in pages if is_set_page(p)}
    if not spec: return [dict(page=p, title='', src='new', have=True) for p in sorted(pages, key=default_key)]
    out = [dict(page=s['page'], title=s.get('title', ''), src='orig') for s in spec['sheets']]
    at = lambda p: next((i for i, s in enumerate(out) if s['page'] == p), None)
    for e in spec.get('extra') or []:
        i = at(e.get('before')); out.insert(len(out) if i is None else i, dict(page=e['page'], title=e.get('title', ''), src='extra'))
    for p in sorted(pages - {s['page'] for s in out}, key=default_key):
        same = [i for i, s in enumerate(out) if s['page'].split('.')[0] == p.split('.')[0]]
        prev = [i for i in same if out[i]['page'] < p]
        i = prev[-1] + 1 if prev else same[0] if same else len(out)
        out.insert(i, dict(page=p, title='', src='new'))
    for s in out: s['have'] = s['page'] in pages
    dup = {s['page'] for s in out if sum(x['page'] == s['page'] for x in out) > 1}
    if dup: raise SystemExit(f'รายการแผ่นซ้ำ: {sorted(dup)}')
    return out


def make(model, page, dxf, pdf):
    """เขียน 1 แผ่น (คนละโปรเซส: โมดูลวาดเก็บสถานะร่วม) → (จำนวนหน้า, ข้อความผิดพลาด)"""
    for cmd in ([sys.executable, os.path.join(HERE, 'drawdxf.py'), model, dxf, '--page', page], [sys.executable, os.path.join(HERE, 'plotpdf.py'), dxf, pdf]):
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode: return 0, (r.stderr.strip() or r.stdout.strip() or f'รหัส {r.returncode}').splitlines()[-1]
    import pymupdf
    with pymupdf.open(pdf) as d: n = len(d)
    return n, '' if n == 1 else f'ได้ {n} หน้า (ต้อง 1)'


def report(rows):
    SRC = {'orig': 'ต้นฉบับ', 'extra': 'เพิ่มจากต้นฉบับ', 'new': 'ไม่อยู่ในรายการ'}
    for i, s in enumerate(rows, 1):
        st = 'ขาด' if not s['have'] else ('เขียนไม่สำเร็จ: ' + s['err'] if s.get('err') else f"หน้า {s['at']}" if s.get('at') else 'มี')
        print(f"{i:3d}  {s['page']:<8} {SRC[s['src']]:<16} {st:<10} {s['title']}")
    orig = [s for s in rows if s['src'] == 'orig']; miss = [s['page'] for s in orig if not s['have']]; err = [s['page'] for s in rows if s.get('err')]
    if orig: print(f"ต้นฉบับ {len(orig)} แผ่น · เขียนได้ {sum(s['have'] and not s.get('err') for s in orig)} · ขาด {len(miss)}" + (': ' + ', '.join(miss) if miss else ''))
    if err: print(f'เขียนไม่สำเร็จ {len(err)}: ' + ', '.join(err) + ' — PDF ไม่ครบ ห้ามส่ง')
    return miss


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('model'); ap.add_argument('out', nargs='?'); ap.add_argument('--sheets'); ap.add_argument('--dxf-dir')
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2); ap.add_argument('--only'); ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    if not a.out and not a.check: ap.error('ต้องระบุไฟล์ PDF ปลายทาง (หรือ --check)')
    import drawdxf
    sp = a.sheets or re.sub(r'\.bm\.json$', '', a.model) + '.sheets.json'
    if a.sheets and not os.path.exists(sp): ap.error(f'ไม่พบ {sp}')
    spec = json.load(open(sp, encoding='utf-8')) if os.path.exists(sp) else None
    rows = sheet_list(drawdxf.PAGES, spec)
    if a.only:
        want = set(a.only.split(',')); bad = want - {s['page'] for s in rows}
        if bad: ap.error(f'ไม่รู้จักแผ่น {sorted(bad)}')
        rows = [s for s in rows if s['page'] in want]
    if a.check: report(rows); return 0
    import pymupdf
    with tempfile.TemporaryDirectory() as tmp:
        dd = a.dxf_dir or tmp; os.makedirs(dd, exist_ok=True)
        todo = [s for s in rows if s['have']]
        def one(s):
            s['pdf'] = os.path.join(tmp, s['page'] + '.pdf')
            s['n'], s['err'] = make(a.model, s['page'], os.path.join(dd, s['page'] + '.dxf'), s['pdf'])
            print(('เขียนแล้ว ' if not s['err'] else 'ผิดพลาด ') + s['page'], file=sys.stderr, flush=True)
        with ThreadPoolExecutor(max(1, a.jobs)) as ex: list(ex.map(one, todo))
        out = pymupdf.open(); toc = []
        for s in todo:
            if s['err']: continue
            s['at'] = len(out) + 1
            with pymupdf.open(s['pdf']) as d: out.insert_pdf(d)
            toc.append([1, s['title'] if s['page'] == 'COVER' else f"{s['page']} {s['title']}".strip(), s['at']])
        if not len(out): report(rows); return 1
        out.set_toc(toc); out.save(a.out, garbage=4, deflate=True)
    report(rows)
    print(f'{a.out} · {len(out)} หน้า')
    return 1 if any(s.get('err') for s in rows) else 0


if __name__ == '__main__':
    sys.exit(main())

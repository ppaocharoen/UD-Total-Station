#!/usr/bin/env python3
"""ทดสอบหน้าออกแบบในเบราว์เซอร์จริง (M6 ก้อน 5) — เปิด boq/index.html ใน Chrome ด้วย route ของ Playwright (ไม่เปิด http.server)

ใช้:  python3 tools/e2e_design.py [--shots <โฟลเดอร์ภาพ>]
ตรวจ: แผงรายการคำนวณด้านขวา (จอกว้าง) / เต็มจอ (มือถือ) · ◀ ▶ ลูกศร Esc · ไม่มี error ในหน้า
      หน้าออกแบบอย่างง่าย (ไม่มีโมเดล): ร่างไม่บันทึก · โครงการบนคลาวด์ (store จำลอง) · หลังคา จั่ว/ปั้นหยา/เพิง · RC รายชิ้น · พิมพ์
"""
import argparse, json, os, sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser(); ap.add_argument('--shots', default='/tmp/e2e_design'); ap.add_argument('--only', default='')
A = ap.parse_args()
SHOTS = Path(A.shots); SHOTS.mkdir(parents=True, exist_ok=True)
from playwright.sync_api import sync_playwright

# ล็อกอินจำลอง (อนุมัติแล้ว) + ที่เก็บตามบัญชีในหน่วยความจำ (เก็บแยกตาม kind เหมือน Firestore users/{uid}/{kind})
AUTH_STUB = """(function(){ const mem = window.__mem = window.__mem || {};
window.UDAuth = { _s: {ready:true, user:{uid:'t', email:'t@test'}, profile:{name:'ผู้ทดสอบ', position:'วิศวกรโยธา'}, access:{status:'approved', role:'admin'}},
  _fns: [], on(fn){ this._fns.push(fn); fn(Object.assign({}, this._s)); }, state(){ return Object.assign({}, this._s); }, signIn(){}, signOut(){},
  store(kind){ const m = mem[kind] = mem[kind] || {}; return {
    async list(){ return Object.entries(m).map(([id, v]) => Object.assign({ id }, v.meta)); },
    async get(id){ return m[id] ? JSON.parse(m[id].json) : null; },
    async put(id, obj){ const json = JSON.stringify(obj); m[id] = { json, meta: { name: obj.name || '', updatedAt: obj.updatedAt || Date.now(), n: 1, bytes: json.length } }; return 1; },
    async del(id){ delete m[id]; } }; } };
window.dispatchEvent(new Event('udauth-loaded')); })();"""
MATFS_STUB = """window.UDMatFS = { list: async () => [], put: async m => Object.assign({id:'M-t'}, m), del: async () => {}, who: () => ({uid:'t', name:'ผู้ทดสอบ'}) };
window.dispatchEvent(new Event('udmatfs'));"""
CT = {'.js': 'application/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png'}

fails = []
def chk(ok, msg):
    print(('PASS ' if ok else 'FAIL ') + msg)
    if not ok: fails.append(msg)


def open_page(br, w=1440, h=900, auth=True):
    ctx = br.new_context(viewport={'width': w, 'height': h})
    def local(route):
        rel = route.request.url.split('http://ts.test/', 1)[1].split('?')[0]
        if rel.endswith('lib/auth.js'):
            return route.fulfill(status=200, body=AUTH_STUB if auth else 'window.dispatchEvent(new Event("udauth-loaded"));', headers={'content-type': 'application/javascript'})
        if rel.endswith('lib/matfs.js'): return route.fulfill(status=200, body=MATFS_STUB, headers={'content-type': 'application/javascript'})
        f = REPO / rel
        if not f.is_file(): return route.fulfill(status=404, body='')
        route.fulfill(status=200, body=f.read_bytes(), headers={'content-type': CT.get(f.suffix, 'application/octet-stream'), 'cache-control': 'no-store'})
    ctx.route('http://ts.test/**', local)
    ctx.route('https://www.gstatic.com/firebasejs/**', lambda r: r.abort())
    ctx.route('https://ppaocharoen.github.io/**', lambda r: r.abort())
    ctx.route('https://script.google.com/**', lambda r: r.abort())
    ctx.route('https://docs.google.com/**', lambda r: r.abort())
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto('http://ts.test/boq/index.html', wait_until='domcontentloaded', timeout=120000)
    pg.wait_for_function('typeof S !== "undefined" && typeof renderDesign === "function"', timeout=60000)
    return ctx, pg, errs


def go_design(pg):
    pg.evaluate("document.querySelector('.nav-tab[data-tab=design]').click()")
    pg.wait_for_timeout(300)


def test_drawer(br):
    model = (REPO / 'examples/t12/t12.bm.json').read_text(encoding='utf-8')
    ctx, pg, errs = open_page(br)
    pg.evaluate('([m, n]) => loadModel(m, n)', [model, 't12.bm.json'])
    pg.wait_for_timeout(500)
    go_design(pg)
    if pg.evaluate("!!document.querySelector('[data-dmode=model]')"): pg.click('[data-dmode=model]'); pg.wait_for_timeout(300)
    chk(pg.evaluate("!document.querySelector('#dsg-report')"), 'ยังไม่แตะแถว = ไม่มีแผง')
    pg.click('#dsg-body tr[data-bm] td.c-name')
    pg.wait_for_timeout(300)
    st = pg.evaluate("""(() => { const d = document.querySelector('#dsg-report'); if (!d) return null; const r = d.getBoundingClientRect(), cs = getComputedStyle(d);
      return { pos: cs.position, left: r.left, w: r.width, top: r.top, rep: !!d.querySelector('.dsg-rep'), npos: d.querySelector('.dsg-dpos').textContent,
               margin: getComputedStyle(document.querySelector('#page-design')).marginRight, scrollY }; })()""")
    chk(st and st['pos'] == 'fixed' and st['rep'] and st['left'] > 700, f'แตะแถวคาน → แผงขวา fixed มีรายการคำนวณ {st}')
    chk(st and st['margin'] not in ('0px', ''), 'ตารางหดเว้นที่ให้แผง')
    sel0 = pg.evaluate("document.querySelector('#dsg-body tr.row.sel').dataset.bm")
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(300)
    sel1 = pg.evaluate("(document.querySelector('#dsg-body tr.row.sel') || {dataset:{}}).dataset.bm")
    chk(sel1 and sel1 != sel0, f'ลูกศรขวา → ชิ้นถัดไป {sel0} → {sel1}')
    chk(pg.evaluate("document.querySelector('#dsg-report .dsg-dpos').textContent.startsWith('2/')"), 'ตำแหน่ง 2/n')
    pg.click('#dsg-report [data-dnav="-1"]'); pg.wait_for_timeout(300)
    chk(pg.evaluate("document.querySelector('#dsg-body tr.row.sel').dataset.bm") == sel0, 'ปุ่ม ◀ กลับชิ้นเดิม')
    # แก้ค่าในการ์ดเหล็ก (อยู่ในแผง) แล้วแผงยังอยู่
    pg.click('#dsg-body tr[data-sm] td.c-name'); pg.wait_for_timeout(500)
    chk(pg.evaluate("!!document.querySelector('#dsg-report .stl-ov')"), 'แตะชิ้นเหล็ก → แผงแสดงรายการคำนวณเหล็ก')
    pg.screenshot(path=str(SHOTS / 'drawer_wide.png'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    chk(pg.evaluate("!document.querySelector('#dsg-report')"), 'Esc ปิดแผง')
    chk(pg.evaluate("getComputedStyle(document.querySelector('#page-design')).marginRight") == '0px', 'ปิดแผงแล้วตารางกว้างเต็ม')
    chk(not errs, f'ไม่มี error ในหน้า (จอกว้าง) {errs[:3]}')
    ctx.close()
    # มือถือ
    ctx, pg, errs = open_page(br, 390, 844)
    pg.evaluate('([m, n]) => loadModel(m, n)', [model, 't12.bm.json'])
    pg.evaluate("document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === 'page-design')); renderDesign()")
    if pg.evaluate("!!document.querySelector('[data-dmode=model]')"): pg.click('[data-dmode=model]'); pg.wait_for_timeout(300)
    pg.evaluate("document.querySelector('#dsg-body tr[data-bm] td.c-name').click()"); pg.wait_for_timeout(300)
    st = pg.evaluate("(() => { const r = document.querySelector('#dsg-report').getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height, ov: getComputedStyle(document.body).overflow }; })()")
    chk(st['l'] == 0 and st['t'] == 0 and st['w'] >= 389, f'มือถือ → เต็มจอ {st}')
    pg.screenshot(path=str(SHOTS / 'drawer_mobile.png'))
    pg.click('#dsg-report [data-dclose]'); pg.wait_for_timeout(200)
    chk(pg.evaluate("!document.querySelector('#dsg-report') && getComputedStyle(document.body).overflow !== 'hidden'"), 'ปุ่มปิด → กลับหน้าตาราง เลื่อนได้')
    chk(not errs, f'ไม่มี error ในหน้า (มือถือ) {errs[:3]}')
    ctx.close()


def main():
    proxy = os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True,
                               args=['--ignore-certificate-errors', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] + ([f'--proxy-server={proxy}'] if proxy else []))
        tests = {'drawer': test_drawer}
        extra = globals().get('EXTRA_TESTS', {})
        tests.update(extra)
        for k, fn in tests.items():
            if A.only and k not in A.only.split(','): continue
            print('==', k); fn(br)
        br.close()
    print(f'\nรวม: ไม่ผ่าน {len(fails)}')
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()

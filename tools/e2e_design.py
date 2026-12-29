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
            return route.fulfill(status=200, body=AUTH_STUB if auth else AUTH_STUB.replace("user:{uid:'t', email:'t@test'}", 'user:null').replace("access:{status:'approved', role:'admin'}", 'access:null'), headers={'content-type': 'application/javascript'})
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


def tab(pg, k):
    pg.click(f'[data-dtab={k}]'); pg.wait_for_timeout(300)


def open_sec(pg, sel):
    """หมวดที่ผ่านหมดเริ่มต้นแบบพับ (v9.7) — กดหัวหมวดเปิดก่อนแตะแถว เหมือนผู้ใช้"""
    h = pg.locator('#dsg-body .dui-sec.folded', has=pg.locator(sel.replace('#dsg-body ', ''))).locator(':scope > h2')
    if h.count(): h.first.click(position={'x': 6, 'y': 8}); pg.wait_for_timeout(150)
    chk(pg.locator(sel).first.is_visible(), f'กดหัวหมวดแล้วเห็นแถว {sel}')


def test_drawer(br):
    model = (REPO / 'examples/t12/t12.bm.json').read_text(encoding='utf-8')
    ctx, pg, errs = open_page(br)
    pg.evaluate('([m, n]) => loadModel(m, n)', [model, 't12.bm.json'])
    pg.wait_for_timeout(500)
    go_design(pg)
    if pg.evaluate("!!document.querySelector('[data-dmode=model]')"): pg.click('[data-dmode=model]'); pg.wait_for_timeout(300)
    chk(pg.evaluate("!document.querySelector('#dsg-report')"), 'ยังไม่แตะแถว = ไม่มีแผง')
    open_sec(pg, '#dsg-body tr[data-bm]')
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
    chk(pg.evaluate("!document.querySelector('#dsg-body tr[data-sm]') && !!document.querySelector('[data-dtab=rc].on')"), 'แท็บ คสล. (ตั้งต้น) ไม่มีชิ้นเหล็ก')
    tab(pg, 'steel')
    chk(pg.evaluate("!document.querySelector('#dsg-report') && !document.querySelector('#dsg-body tr[data-bm]') && !!document.querySelector('#dsg-body tr[data-sm]') && !!document.querySelector('[data-dc=plateFy]') && !document.querySelector('[data-dc=colCov]')"), 'สลับแท็บเหล็ก → ปิดแผงคาน · มีชิ้นเหล็ก+Fy เพลท ไม่มีเกณฑ์ คสล.')
    pg.screenshot(path=str(SHOTS / 'tab_steel.png'))
    open_sec(pg, '#dsg-body tr[data-sm]')
    pg.click('#dsg-body tr[data-sm] td.c-name'); pg.wait_for_timeout(500)
    chk(pg.evaluate("!!document.querySelector('#dsg-report .stl-ov')"), 'แตะชิ้นเหล็ก → แผงแสดงรายการคำนวณเหล็ก')
    pg.screenshot(path=str(SHOTS / 'drawer_wide.png'))
    # 29 พ.ย. 2569: เลือกหน้าตัดจากรายการ — รายชิ้นในแผง (คิดอัตราส่วนทีละช่วง)
    pg.click('#dsg-report [data-spick^="m:"]'); pg.wait_for_timeout(300)
    pg.wait_for_function("document.querySelector('#dsg-report .stl-pick') && ![...document.querySelectorAll('#dsg-report [data-spr]')].some(c => c.textContent === '…')", timeout=60000)
    chk(pg.evaluate("document.querySelectorAll('#dsg-report .stl-pick .pill').length > 10 && !!document.querySelector('#dsg-report [data-spfam=BOX]')"), 'รายชิ้น: แผงเลือกหน้าตัด คิดอัตราส่วนครบ + เลือกข้ามตระกูลได้')
    pg.screenshot(path=str(SHOTS / 'steel_pick_member.png'))
    pg.click('#dsg-report [data-spfam=BOX]'); pg.wait_for_timeout(300)
    pg.wait_for_function("![...document.querySelectorAll('#dsg-report [data-spr]')].some(c => c.textContent === '…')", timeout=60000)
    nm = pg.evaluate("(() => { const r = [...document.querySelectorAll('#dsg-report .stl-pick tr')].find(t => t.querySelector('.pill.ok')); return r ? r.querySelector('[data-spuse]').dataset.spuse : ''; })()")
    sid = pg.evaluate("document.querySelector('#dsg-report [data-spick^=\"m:\"]').dataset.spick.slice(2)")
    pg.click(f'#dsg-report [data-spuse="{nm}"]'); pg.wait_for_timeout(600)
    chk(nm.startswith('BOX') and pg.evaluate(f"dsgStl().over['{sid}'].sec") == nm and pg.evaluate(f"/{nm}/.test(document.querySelector('#dsg-report .dsg-head').innerText)"), f'ใช้ BOX เบาสุดที่ผ่าน ({nm}) → แทนหน้าตัดชิ้น {sid}')
    pg.evaluate(f"delete dsgStl().over['{sid}']; renderDesign()"); pg.wait_for_timeout(400)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # รายประเภท: แป (9 ชิ้น)
    pg.click('#dsg-body [data-spick="t:purlin"]'); pg.wait_for_timeout(300)
    pg.wait_for_function("document.querySelector('#dsg-body .stl-pickrow') && ![...document.querySelectorAll('#dsg-body .stl-pickrow [data-spr]')].some(c => c.textContent === '…')", timeout=90000)
    chk(pg.evaluate("/ชิ้น|คุม/.test(document.querySelector('#dsg-body .stl-pickrow').innerText)"), 'รายประเภท: แผงเลือกใต้แถวประเภท บอกชิ้นคุม/ชิ้นที่ไม่ผ่าน')
    pg.evaluate("document.querySelector('#dsg-body .stl-pickrow').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200)
    pg.screenshot(path=str(SHOTS / 'steel_pick_type.png'))
    pg.click('#dsg-body .stl-pickrow [data-spick]'); pg.wait_for_timeout(300)
    chk(pg.evaluate("!document.querySelector('#dsg-body .stl-pickrow')"), 'ปุ่ม ✕ ปิดแผงเลือก')
    pg.evaluate("window.print = () => { window.__pr = [...document.querySelectorAll('#dsg-printout .dsg-rep')].map(e => e.innerText.slice(0, 40)) }")
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.click('#dsg-print'); pg.wait_for_timeout(600)
    pr = pg.evaluate("window.__pr") or []
    chk(pr and not any('Beams' in x or 'คาน คสล' in x for x in pr), f'พิมพ์แท็บเหล็ก → ไม่มีคาน คสล. ({len(pr)} หน้า)')
    pg.click('#dsg-print-all'); pg.wait_for_timeout(600)
    chk(len(pg.evaluate("window.__pr") or []) > len(pr), 'พิมพ์ทั้งหมด > พิมพ์แท็บเหล็ก')
    tab(pg, 'rc')
    # ก้อน 7a-3: เสาจากโมเดล → แผนภูมิ P–M พลอตทุกชุดผสม
    if pg.evaluate("!!document.querySelector('#dsg-body tr[data-cl]')"):
        pg.evaluate("document.querySelector('#dsg-body tr[data-cl] td.c-name').click()"); pg.wait_for_timeout(400)
        npm = pg.evaluate("(() => { const s = document.querySelectorAll('#dsg-report svg.rc-pm'); return [s.length, s[0] ? s[0].querySelectorAll('circle.rc-pt, path.rc-pt').length : 0]; })()")
        chk(npm[0] == 2 and npm[1] > 2, f'เสาจากโมเดล → P–M 2 รูป หลายชุดผสม {npm}')
        pg.evaluate("document.querySelector('#dsg-report svg.rc-pm').scrollIntoView()"); pg.wait_for_timeout(200)
        pg.screenshot(path=str(SHOTS / 'model_colpm.png'))
    if pg.evaluate("!!document.querySelector('#dsg-body tr[data-ft]')"):
        pg.evaluate("(() => { const q = document.querySelector('[data-dc=qa]'); q.value = 15000; q.dispatchEvent(new Event('change', { bubbles: true })); })()"); pg.wait_for_timeout(600)
        pg.evaluate("document.querySelector('#dsg-body tr[data-ft] td.c-name').click()"); pg.wait_for_timeout(400)
        nf = pg.evaluate("document.querySelectorAll('#dsg-report svg.rcfig').length")
        chk(nf == 3, f'ฐานจากโมเดล → แปลน + รูปตัด 2 ทิศ ({nf})')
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


def test_simple(br):
    # ไม่ล็อกอิน: ร่างอย่างเดียว
    ctx, pg, errs = open_page(br, auth=False)
    go_design(pg); tab(pg, 'steel')
    html = pg.evaluate("document.querySelector('#dsg-body').innerText")
    chk('ร่าง' in html and pg.evaluate("!document.querySelector('#simp-create') && !!document.querySelector('#simp-in')"), 'ไม่ล็อกอิน → ร่าง มีปุ่มเข้าสู่ระบบ ไม่มีปุ่มสร้างโครงการ')
    chk(pg.evaluate("document.querySelector('[data-dmode=model]').disabled"), 'ไม่มีโมเดล → ปุ่ม "จากโมเดล" ปิด')
    chk(pg.evaluate("document.querySelectorAll('#dsg-body tr[data-sr]').length") == 4, 'จั่วตั้งต้น 4 ชิ้น (แป จันทัน อกไก่ อะเส)')
    for shp in ['gable', 'hip', 'shed']:
        pg.select_option('.simp-roof select[data-rf=shape]', shp); pg.dispatch_event('.simp-roof select[data-rf=shape]', 'change'); pg.wait_for_timeout(300)
        t = pg.evaluate("[...document.querySelectorAll('.simp-roof svg.rfig')].map(s => s.textContent).join(' ')")
        need = ['θ', 'e ', 'L ', 'h ', 'D ', 'Ls ', 'Wd'] + (['ตะเฆ่สัน'] if shp == 'hip' else []) + (['คานบน'] if shp == 'shed' else ['อกไก่'])
        chk(pg.evaluate("document.querySelectorAll('.simp-roof svg.rfig').length") == 2 and all(n in t for n in need), f'รูปตัด + แปลน ({shp}) มีตัวย่อครบ')
    pg.select_option('.simp-roof select[data-rf=shape]', 'gable'); pg.dispatch_event('.simp-roof select[data-rf=shape]', 'change'); pg.wait_for_timeout(300)
    chk(not errs, f'ไม่มี error (ไม่ล็อกอิน) {errs[:3]}')
    ctx.close()
    # ล็อกอิน (อนุมัติ) + ที่เก็บจำลอง
    ctx, pg, errs = open_page(br)
    go_design(pg)
    tab(pg, 'steel'); pg.reload(); pg.wait_for_timeout(800); go_design(pg)
    chk(pg.evaluate("!!document.querySelector('[data-dtab=steel].on')"), 'โหลดหน้าใหม่ → จำแท็บที่เปิดล่าสุด (เหล็ก)')
    def setf(sel, v):
        pg.fill(sel, str(v)); pg.dispatch_event(sel, 'change'); pg.wait_for_timeout(250)
    chk(pg.evaluate("!!document.querySelector('#simp-create')"), 'ล็อกอิน → มีปุ่มสร้างโครงการออกแบบ')
    setf('.simp-roof [data-rf=Wd]', 10); setf('.simp-roof [data-rf=Wu]', 50)
    pg.select_option('.simp-roof select[data-rf=shape]', 'hip'); pg.dispatch_event('.simp-roof select[data-rf=shape]', 'change'); pg.wait_for_timeout(400)
    names = pg.evaluate("[...document.querySelectorAll('#dsg-body tr[data-sr]')].map(t => t.dataset.sr)")
    chk('R1:hip' in names and 'R1:ridge' in names, f'ปั้นหยา → มีตะเฆ่สัน {names}')
    setf('.simp-roof [data-rf=rise]', 1.5)
    deg = pg.evaluate("SIMP.data.roofs[0].deg")
    chk(abs(deg - 20.556) < 0.01 and '20.56' in pg.evaluate("document.querySelector('.simp-roof input.simp-calc').value") and not pg.query_selector('.simp-roof [data-rf=deg]'), f'กำหนดด้วย h: กรอก 1.5 ม. → θ คำนวณ {deg} (ช่อง θ กรอกไม่ได้)')
    setf('.simp-roof [data-rf=L4]', 5)
    chk(pg.evaluate("SIMP.data.roofs[0].rise") == 1.5 and abs(pg.evaluate("SIMP.data.roofs[0].deg") - 16.699) < 0.01, 'แก้ L → คง h คิดมุมใหม่')
    pg.select_option('.simp-roof select[data-rf=slopeBy]', 'deg'); pg.dispatch_event('.simp-roof select[data-rf=slopeBy]', 'change'); pg.wait_for_timeout(300)
    setf('.simp-roof [data-rf=deg]', 20)
    chk(abs(pg.evaluate("RoofSimple.geom(SIMP.data.roofs[0]).rise") - 5 * 0.36397) < 0.001 and not pg.query_selector('.simp-roof [data-rf=rise]'), 'เปลี่ยนเป็นกำหนดด้วย θ → กรอกมุมได้ h คำนวณ')
    setf('.simp-roof [data-rf=L4]', 4)
    # ลมอัตโนมัติ
    ph = lambda k: pg.evaluate(f"document.querySelector('.simp-roof [data-rf={k}]').placeholder")
    pg.select_option('.simp-roof select[data-rw=terrain]', 'B'); pg.dispatch_event('.simp-roof select[data-rw=terrain]', 'change'); pg.wait_for_timeout(300)
    wu_b = float(ph('Wu'))
    pg.select_option('.simp-roof select[data-rw=terrain]', 'A'); pg.dispatch_event('.simp-roof select[data-rw=terrain]', 'change'); pg.wait_for_timeout(300)
    wu_a = float(ph('Wu'))
    chk(wu_b > 0 and abs(wu_a / wu_b - 0.9 / 0.7) < 0.01, f'ลมอัตโนมัติ: เปลี่ยนภูมิประเทศ B→A Wu {wu_b}→{wu_a} (Ce 0.7→0.9)')
    chk(float(ph('WuP')) > wu_a, 'แปลมยก (องค์อาคารย่อย) มากกว่าโครงหลัก')
    pg.select_option('.simp-roof select[data-rw=terrain]', 'B'); pg.dispatch_event('.simp-roof select[data-rw=terrain]', 'change'); pg.wait_for_timeout(300)
    pg.click('#dsg-body tr[data-sr="R1:rafter"] td.c-name'); pg.wait_for_timeout(400)
    chk(pg.evaluate("!!document.querySelector('#dsg-report .dsg-rep') && /จันทัน/.test(document.querySelector('#dsg-report').innerText)"), 'แตะจันทัน → แผงรายการคำนวณ')
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(400)
    chk(pg.evaluate("document.querySelector('#dsg-body tr.row.sel').dataset.sr") == 'R1:hip', 'ลูกศรขวา → ตะเฆ่สัน')
    pg.fill('#dsg-report [data-sq=D]', '80'); pg.dispatch_event('#dsg-report [data-sq=D]', 'change'); pg.wait_for_timeout(400)
    chk(pg.evaluate("/กรอกเอง/.test(document.querySelector('#dsg-report').innerText) && document.querySelector('#dsg-report [data-sq=D]').value === '80'"), 'แก้แรง D ของตะเฆ่ในแผง → ใช้ค่ากรอก แผงยังเปิด')
    pg.screenshot(path=str(SHOTS / 'simple_wide.png'))
    b = pg.query_selector('#dsg-body [data-suse]')
    if b:
        want = b.get_attribute('data-sec'); key = b.get_attribute('data-suse').split(':')[1]; b.click(); pg.wait_for_timeout(400)
        chk(pg.evaluate(f"document.querySelector('#dsg-body [data-rm={key}][data-rk=sec]').value") == want, f'ปุ่ม "ใช้" หน้าตัดเสนอ → {key} = {want}')
    # ช่องเลือกหน้าตัด 2 ขั้น (ตระกูล → ขนาด)
    n_cl = pg.evaluate("document.querySelectorAll('.simp-roof select.simp-size[data-rm=purlin] option').length")
    chk(n_cl == 46, f'แป C-Lip → เห็นทุกขนาด 45 + กรอกเอง ({n_cl})')
    chk(pg.evaluate("[...document.querySelectorAll('.simp-roof select[data-sfam=ridge] option')].some(o => o.value === 'C2' && o.selected)"), 'อกไก่ 2C → ตระกูล 2C ถูกเลือก')
    pg.select_option('.simp-roof select[data-sfam=purlin]', 'BOX'); pg.dispatch_event('.simp-roof select[data-sfam=purlin]', 'change'); pg.wait_for_timeout(400)
    v = pg.evaluate("document.querySelector('.simp-roof select.simp-size[data-rm=purlin]').value")
    chk(v.startswith('BOX'), f'เปลี่ยนตระกูลแปเป็นท่อกล่อง → {v}')
    pg.select_option('.simp-roof select.simp-size[data-rm=purlin]', '__c'); pg.dispatch_event('.simp-roof select.simp-size[data-rm=purlin]', 'change'); pg.wait_for_timeout(400)
    chk(pg.evaluate("!!document.querySelector('.simp-roof input.simp-sec[data-rm=purlin]')"), 'เลือก "กรอกขนาดเอง" → มีช่องพิมพ์')
    setf('.simp-roof input.simp-sec[data-rm=purlin]', 'C100x50x20x1.2')
    chk(pg.evaluate("document.querySelector('.simp-roof select[data-sfam=purlin]').value") == 'CL' and pg.evaluate("document.querySelector('.simp-roof input.simp-sec[data-rm=purlin]').value") == 'C100x50x20x1.2'
        and pg.evaluate("!!document.querySelector('#dsg-body tr[data-sr=\"R1:purlin\"] .pill')"), 'พิมพ์ C100x50x20x1.2 (ไม่มีในตาราง) → ตระกูล C-Lip คำนวณได้')
    pg.select_option('.simp-roof select.simp-size[data-rm=purlin]', 'C100x50x20x2.3'); pg.dispatch_event('.simp-roof select.simp-size[data-rm=purlin]', 'change'); pg.wait_for_timeout(400)
    chk(pg.evaluate("!document.querySelector('.simp-roof input.simp-sec[data-rm=purlin]')"), 'เลือกขนาดจากรายการ → ช่องพิมพ์หาย')
    # สร้างโครงการ → บันทึกคลาวด์
    pg.fill('#simp-newname', 'ทดสอบหลังคา'); pg.click('#simp-create'); pg.wait_for_timeout(600)
    mem = pg.evaluate("Object.values((window.__mem.designs) || {}).map(v => JSON.parse(v.json))")
    chk(len(mem) == 1 and mem[0]['name'] == 'ทดสอบหลังคา' and mem[0]['roofs'][0]['shape'] == 'hip' and mem[0]['roofs'][0]['m']['hip']['q']['D'] == 80, 'สร้างโครงการ → บันทึกร่างทั้งหมดขึ้นคลาวด์')
    setf('.simp-roof [data-rf=Lr]', 30)
    chk('รอบันทึก' in pg.evaluate("document.querySelector('#simp-status').textContent"), 'แก้แล้วขึ้น "รอบันทึก"')
    pg.wait_for_timeout(1700)
    mem = pg.evaluate("Object.values(window.__mem.designs).map(v => JSON.parse(v.json))")
    chk(mem[0]['roofs'][0]['Lr'] == 30 and 'บันทึกขึ้นคลาวด์แล้ว' in pg.evaluate("document.querySelector('#simp-status').textContent"), 'บันทึกเองหลังหยุดแก้ 1.2 วิ')
    pg.select_option('#simp-pick', ''); pg.wait_for_timeout(500)
    chk(pg.evaluate("+document.querySelector('.simp-roof [data-rf=Lr]').value") == 50 and pg.evaluate("!!document.querySelector('#simp-create')"), 'เลือก "ร่าง" → ร่างใหม่ค่าตั้งต้น')
    pid = pg.evaluate("Object.keys(window.__mem.designs)[0]")
    pg.select_option('#simp-pick', pid); pg.wait_for_timeout(500)
    chk(pg.evaluate("+document.querySelector('.simp-roof [data-rf=Lr]').value") == 30 and pg.evaluate("document.querySelector('#simp-name').value") == 'ทดสอบหลังคา', 'เปิดโครงการกลับมาได้ค่าที่บันทึก')
    pg.click('#simp-addroof'); pg.wait_for_timeout(400)
    chk(pg.evaluate("document.querySelectorAll('.simp-roof').length") == 2, 'เพิ่มชุดหลังคาที่ 2')
    pg.click('#simp-del'); pg.wait_for_timeout(200); pg.click('#simp-del2'); pg.wait_for_timeout(500)
    chk(pg.evaluate("Object.keys(window.__mem.designs).length") == 0 and pg.evaluate("!!document.querySelector('#simp-create')"), 'ลบโครงการ (ยืนยัน 2 ขั้น) → กลับเป็นร่าง')
    # พิมพ์ทั้งหมด
    pg.evaluate("window.print = () => { window.__printed = document.querySelectorAll('#dsg-printout .dsg-rep').length }")
    pg.click('#simp-print'); pg.wait_for_timeout(600)
    chk((pg.evaluate("window.__printed") or 0) >= 5, f'พิมพ์ทั้งหมด = ปก + ทุกชิ้น ({pg.evaluate("window.__printed")} หน้า)')
    # มีโมเดล → สลับโหมด
    model = (REPO / 'examples/t12/t12.bm.json').read_text(encoding='utf-8')
    pg.evaluate('([m, n]) => loadModel(m, n)', [model, 't12.bm.json']); pg.wait_for_timeout(400)
    go_design(pg); tab(pg, 'rc')
    chk(pg.evaluate("!!document.querySelector('#dsg-body tr[data-bm]')"), 'เปิดโมเดล → โหมดจากโมเดล')
    pg.click('[data-dmode=simple]'); pg.wait_for_timeout(400); tab(pg, 'steel')
    chk(pg.evaluate("!!document.querySelector('.simp-roof') && !document.querySelector('#dsg-body tr[data-bm]')"), 'สลับเป็นอย่างง่ายได้ทั้งที่มีโมเดล')
    pg.click('[data-dmode=model]'); pg.wait_for_timeout(400)
    chk(not errs, f'ไม่มี error (ล็อกอิน) {errs[:3]}')
    ctx.close()
    ctx, pg, errs = open_page(br, 390, 844); go_design(pg)
    pg.evaluate("document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === 'page-design')); S.dtab = 'steel'; renderDesign()")
    pg.evaluate("document.querySelector('#dsg-body tr[data-sr] td.c-name').click()"); pg.wait_for_timeout(400)
    pg.screenshot(path=str(SHOTS / 'simple_mobile.png'))
    chk(pg.evaluate("document.querySelector('#dsg-report').getBoundingClientRect().width") >= 389, 'มือถือ → รายการคำนวณเต็มจอ')
    chk(not errs, f'ไม่มี error (มือถือ) {errs[:3]}')
    ctx.close()


def test_rc(br):
    ctx, pg, errs = open_page(br); go_design(pg)
    def setf(sel, v):
        pg.fill(sel, str(v)); pg.dispatch_event(sel, 'change'); pg.wait_for_timeout(250)
    for k in ['beams', 'slabs', 'cols', 'foots', 'stairs']:
        pg.click(f'[data-rcadd={k}]'); pg.wait_for_timeout(300)
    chk(pg.evaluate("document.querySelectorAll('#dsg-body tr[data-rc]').length") == 5, 'เพิ่มคาน พื้น เสา ฐาน บันได อย่างละ 1')
    chk(pg.evaluate("/ใส่น้ำหนักบรรทุกจร/.test(document.querySelector('tr[data-rc=\"stairs:ST1\"]').innerText) && document.querySelector('tr[data-rc=\"stairs:ST1\"]').classList.contains('sel')"), 'เพิ่มบันได → เลือกแถวใหม่ บอกให้ใส่ LL')
    setf('tr[data-rc="beams:B1"] [data-rcf=DL]', 1200)
    chk(pg.evaluate("/w = /.test(document.querySelector('#dsg-report').innerText)") and pg.evaluate("/DB|RB/.test(document.querySelector('tr[data-rc=\"beams:B1\"] .dsg-rb').innerText)"), 'คาน w → เหล็กเสริม + แผงแสดงที่มาแรง')
    setf('tr[data-rc="slabs:S1"] [data-rcf=LL]', 200)
    chk(pg.evaluate("/@/.test(document.querySelector('tr[data-rc=\"slabs:S1\"] .dsg-rb').innerText)"), 'พื้นใส่ LL → เหล็ก')
    setf('tr[data-rc="cols:C1"] [data-rcf=P]', 12000)
    setf('.simp-crit [data-scc=qa]', 10000); setf('tr[data-rc="foots:F1"] [data-rcf=P]', 12000)
    setf('tr[data-rc="stairs:ST1"] [data-rcf=LL]', 300)
    n = pg.evaluate("[...document.querySelectorAll('#dsg-body tr[data-rc] .pill')].length")
    chk(n == 5, f'ทุกชิ้นมีผล ผ่าน/ไม่ผ่าน ({n}/5)')
    pg.click('tr[data-rc="foots:F1"] td.c-name', position={'x': 2, 'y': 2}); pg.wait_for_timeout(300)
    chk(pg.evaluate("/Spread footings/.test(document.querySelector('#dsg-report').innerText)"), 'แตะฐานราก → รายการคำนวณฐาน')
    pg.screenshot(path=str(SHOTS / 'rc_wide.png'))
    # ก้อน 7a: เลือกเหล็กเสาเอง + ปลอกซ้อน + รูปหน้าตัด
    pg.check('tr[data-rcp="cols:C1"] [data-rbf=on]'); pg.dispatch_event('tr[data-rcp="cols:C1"] [data-rbf=on]', 'change'); pg.wait_for_timeout(300)
    chk(pg.evaluate("!!document.querySelector('tr[data-rcp=\"cols:C1\"] [data-rbf=nt]') && !!document.querySelector('tr[data-rcp=\"cols:C1\"] svg.rcfig') && !!document.querySelector('#dsg-report svg.rcfig')"), 'ติ๊กเลือกเหล็กเอง → ช่องเลือก + รูปหน้าตัด (แถว + แผงรายการคำนวณ)')
    setf('tr[data-rcp="cols:C1"] [data-rbf=s]', 0.3)
    chk(pg.evaluate("/ระยะปลอกเกิน/.test(document.querySelector('tr[data-rc=\"cols:C1\"]').innerText) && !!document.querySelector('tr[data-rc=\"cols:C1\"] .pill.err')"), 'ระยะปลอกเกิน → ไม่ผ่าน')
    pg.click('tr[data-rcp="cols:C1"] [data-rbuse]'); pg.wait_for_timeout(300)
    chk(pg.evaluate("!!document.querySelector('tr[data-rc=\"cols:C1\"] .pill.ok')"), 'ใช้เหล็กที่แนะนำ → ผ่าน')
    pg.click('tr[data-rc="cols:C1"] td.c-name', position={'x': 2, 'y': 2}); pg.wait_for_timeout(300)
    pg.screenshot(path=str(SHOTS / 'rc_colpick.png'))
    chk(pg.evaluate("document.querySelectorAll('#dsg-report svg.rc-pm').length") == 2, 'รายการคำนวณเสา → แผนภูมิ P–M แกน x และ y')
    pg.evaluate("document.querySelector('#dsg-report svg.rc-pm').scrollIntoView()"); pg.wait_for_timeout(200)
    pg.screenshot(path=str(SHOTS / 'rc_colpm.png'))
    # ก้อน 7b: คาน เลือกเหล็กเอง + รูป
    pg.check('tr[data-rcp="beams:B1"] [data-rbf=on]'); pg.dispatch_event('tr[data-rcp="beams:B1"] [data-rbf=on]', 'change'); pg.wait_for_timeout(300)
    pg.select_option('tr[data-rcp="beams:B1"] [data-rbf="dbl"]', 'end'); pg.wait_for_timeout(300)
    setf('tr[data-rcp="beams:B1"] [data-rbf="de"]', 0.6)
    pg.select_option('tr[data-rcp="beams:B1"] [data-rbf="et:0"]', '1'); pg.wait_for_timeout(300)
    chk(pg.evaluate("document.querySelectorAll('tr[data-rcp=\"beams:B1\"] svg.rcfig').length") == 3, 'คานเลือกเอง → รูปหน้าตัด 2 จุด + รูปตัดตามยาว')
    pg.click('tr[data-rc="beams:B1"] td.c-name', position={'x': 2, 'y': 2}); pg.wait_for_timeout(300)
    chk(pg.evaluate("document.querySelectorAll('#dsg-report svg.rcfig').length") == 3, 'แผงรายการคำนวณคานมีรูป 3 รูป')
    pg.evaluate("document.querySelector('tr[data-rcp=\"beams:B1\"]').scrollIntoView()")
    pg.screenshot(path=str(SHOTS / 'rc_beampick.png'))
    # ก้อน 7c: ฐานแผ่ เลือกเหล็กเอง + ชั้นรอง + แปลน/รูปตัด
    setf('tr[data-rc="foots:F1"] [data-rcf=P]', 6000)
    pg.select_option('tr[data-rcp="foots:F1"] [data-rbf=lean]', '0.1'); pg.wait_for_timeout(300)
    pg.check('tr[data-rcp="foots:F1"] [data-rbf=on]'); pg.dispatch_event('tr[data-rcp="foots:F1"] [data-rbf=on]', 'change'); pg.wait_for_timeout(300)
    chk(pg.evaluate("document.querySelectorAll('tr[data-rcp=\"foots:F1\"] svg.rcfig').length") == 3, 'ฐานเลือกเหล็กเอง → แปลน + รูปตัด 2 ทิศ')
    chk(pg.evaluate("/คอนกรีตหยาบ 10 ซม/.test(document.querySelector('tr[data-rcp=\"foots:F1\"]').textContent)"), 'เลือกคอนกรีตหยาบ 10 ซม. → รูปเปลี่ยนตาม')
    setf('tr[data-rcp="foots:F1"] [data-rbf=sx]', 0.6)
    chk(pg.evaluate("/ไม่ผ่าน/.test(document.querySelector('tr[data-rc=\"foots:F1\"]').innerText) && !!document.querySelector('tr[data-rc=\"foots:F1\"] .pill.err')"), 'เหล็กแนว x ห่างเกิน → ไม่ผ่าน')
    pg.click('tr[data-rcp="foots:F1"] [data-rbuse]'); pg.wait_for_timeout(300)
    chk(pg.evaluate("!!document.querySelector('tr[data-rc=\"foots:F1\"] .pill.ok')"), 'ฐาน: ใช้เหล็กที่แนะนำ → ผ่าน')
    pg.click('tr[data-rc="foots:F1"] td.c-name', position={'x': 2, 'y': 2}); pg.wait_for_timeout(300)
    chk(pg.evaluate("document.querySelectorAll('#dsg-report svg.rcfig').length") == 3, 'รายการคำนวณฐานมีแปลน + รูปตัด 2 ทิศ')
    pg.evaluate("document.querySelector('tr[data-rcp=\"foots:F1\"]').scrollIntoView()")
    pg.screenshot(path=str(SHOTS / 'rc_footpick.png'))
    # ก้อน 7d: พื้น/บันได แบบเหล็ก + เลือกเหล็กเอง
    pg.select_option('tr[data-rcp="slabs:S1"] [data-rbf=style]', 'top'); pg.wait_for_timeout(300)
    chk(pg.evaluate("/เหล็กบนแยก/.test(document.querySelector('tr[data-rc=\"slabs:S1\"] .dsg-rb').innerText)"), 'พื้นเลือกแบบเหล็กบนแยก → ข้อความเหล็กเปลี่ยน')
    pg.check('tr[data-rcp="slabs:S1"] [data-rbf=on]'); pg.dispatch_event('tr[data-rcp="slabs:S1"] [data-rbf=on]', 'change'); pg.wait_for_timeout(300)
    setf('tr[data-rcp="slabs:S1"] [data-rbf=sA]', 0.6)
    chk(pg.evaluate("!!document.querySelector('tr[data-rc=\"slabs:S1\"] .pill.err') && !!document.querySelector('tr[data-rcp=\"slabs:S1\"] [data-rbuse]')"), 'พื้นเลือกเหล็กห่างเกิน → ไม่ผ่าน + ปุ่มแนะนำ')
    pg.click('tr[data-rcp="slabs:S1"] [data-rbuse]'); pg.wait_for_timeout(300)
    chk(pg.evaluate("!!document.querySelector('tr[data-rc=\"slabs:S1\"] .pill.ok')"), 'พื้น: ใช้เหล็กที่แนะนำ → ผ่าน')
    pg.check('tr[data-rcp="stairs:ST1"] [data-rbf=on]'); pg.dispatch_event('tr[data-rcp="stairs:ST1"] [data-rbf=on]', 'change'); pg.wait_for_timeout(300)
    chk(pg.evaluate("!!document.querySelector('tr[data-rc=\"stairs:ST1\"] .pill.ok') && /เหล็กบนสองปลาย/.test(document.querySelector('tr[data-rc=\"stairs:ST1\"] .dsg-rb').innerText)"), 'บันไดเลือกเหล็กเอง (ตามผลระบบ) ผ่าน · มีเหล็กบนสองปลาย')
    chk(pg.evaluate("document.querySelectorAll('tr[data-rcp=\"slabs:S1\"] svg.rcfig').length") == 3, 'พื้นเลือกเหล็กเอง → แปลน + รูปตัด 2 แนว')
    chk(pg.evaluate("document.querySelectorAll('tr[data-rcp=\"stairs:ST1\"] svg.rcfig').length") == 2, 'บันไดเลือกเหล็กเอง → รูปตัดตามยาว + ขวาง')
    pg.evaluate("document.querySelector('tr[data-rcp=\"slabs:S1\"]').scrollIntoView()")
    pg.screenshot(path=str(SHOTS / 'rc_slabpick.png'))
    pg.click('tr[data-rc="stairs:ST1"] td.c-name', position={'x': 2, 'y': 2}); pg.wait_for_timeout(300)
    chk(pg.evaluate("document.querySelectorAll('#dsg-report svg.rcfig').length") == 2, 'รายการคำนวณบันไดมีรูป 2 รูป')
    pg.evaluate("document.querySelector('#dsg-report svg.rcfig').scrollIntoView()"); pg.wait_for_timeout(200)
    pg.screenshot(path=str(SHOTS / 'rc_stairrep.png'))
    chk(pg.evaluate("!!document.querySelector('#dsg-report svg .rc-stp') && document.querySelectorAll('#dsg-report svg .rc-stpd').length > 5 && /เหล็กตามขั้น/.test(document.querySelector('#dsg-report').innerText)"), 'บันได: รูปตัดมีเหล็กตามขั้น + มุมจมูก · รายการคำนวณมีแถวเหล็กตามขั้น')
    # ฐาน: เหล็กรัดรอบ 2 วง
    pg.select_option('tr[data-rcp="foots:F1"] select[data-rbf=rn]', '2'); pg.wait_for_timeout(300)
    pg.click('tr[data-rc="foots:F1"] td.c-name', position={'x': 2, 'y': 2}); pg.wait_for_timeout(300)
    nr = pg.evaluate("[document.querySelectorAll('#dsg-report svg .rc-ring').length, document.querySelectorAll('#dsg-report svg .rc-ringd').length, /2 วง RB9/.test(document.querySelector('#dsg-report').innerText)]")
    chk(nr[0] == 1 and nr[1] == 8 and nr[2], f'ฐาน: รัดรอบ 2 วง → แปลนมีวง · รูปตัด 2 รูป × 4 จุด · รายการคำนวณ {nr}')
    pg.evaluate("document.querySelector('#dsg-report svg.rc-ft').scrollIntoView()"); pg.wait_for_timeout(200)
    pg.screenshot(path=str(SHOTS / 'rc_footring.png'))
    # 29 พ.ย. 2569: เสากรณี 3 (เซได้) — r′ กรอกเอง / ช่วยคิด
    setf('tr[data-rc="cols:C1"] [data-rcf=L]', 4.5); setf('tr[data-rc="cols:C1"] [data-rcf=Mx]', 800)
    pg.select_option('tr[data-rc="cols:C1"] select[data-rcf=case]', '3'); pg.wait_for_timeout(300)
    chk(pg.evaluate("/r′/.test(document.querySelector('tr[data-rc=\"cols:C1\"]').innerText) && !!document.querySelector('tr[data-rrp=\"cols:C1\"] [data-rrf=rT]')"), 'เลือกกรณี 3 → แถว r′ บน/ล่าง + ขอให้ใส่ r′')
    pg.check('tr[data-rrp="cols:C1"] [data-rrf=on]'); pg.dispatch_event('tr[data-rrp="cols:C1"] [data-rrf=on]', 'change'); pg.wait_for_timeout(300)
    pg.click('tr[data-rrp="cols:C1"] [data-rradd="T:b"]'); pg.wait_for_timeout(300)
    k = pg.evaluate("S.simpRc.cols.C1.r.k")
    chk(pg.evaluate("!!document.querySelector('tr[data-rc=\"cols:C1\"] .pill')") and k and abs(k - (0.78 + 0.22 * round((20 * 20 ** 3 / 12 / 450) / (2 * 20 * 40 ** 3 / 12 / 400), 3) / 2)) < 1e-6, f'ช่วยคิด: คาน 2 ตัว 20×40 ยาว 4 ที่ปลายบน · ปลายล่าง 0 → k {k}')
    pg.click('tr[data-rc="cols:C1"] td.c-name', position={'x': 2, 'y': 2}); pg.wait_for_timeout(300)
    chk(pg.evaluate("/k \\(กรณี 3\\)/.test(document.querySelector('#dsg-report').innerText)"), 'รายการคำนวณมีแถว k กรณี 3')
    pg.evaluate("document.querySelector('tr[data-rrp=\"cols:C1\"]').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200)
    pg.screenshot(path=str(SHOTS / 'rc_colcase3.png'))
    pg.click('[data-rcdel="stairs:ST1"]'); pg.wait_for_timeout(300)
    chk(pg.evaluate("document.querySelectorAll('#dsg-body tr[data-rc]').length") == 4, 'ลบบันได')
    # หน้าอย่างง่าย: ฐานเข็ม + กำแพงกันดิน (29 พ.ย. 2569)
    pg.click('[data-rcadd=retains]'); pg.wait_for_timeout(300)
    chk(pg.evaluate("!!document.querySelector('svg.rfig[aria-label=\"ค่าที่กรอก กำแพงกันดิน\"]') && /@/.test(document.querySelector('tr[data-rc=\"retains:RW1\"] .dsg-rb').innerText)"), 'เพิ่มกำแพง → รูปบอกค่ากรอก + เหล็ก (ค่าตั้งต้น)')
    setf('tr[data-rc="retains:RW1"] [data-rcf=hw]', 1)
    chk(pg.evaluate("/hw 1/.test(document.querySelector('svg.rfig[aria-label=\"ค่าที่กรอก กำแพงกันดิน\"]').textContent)"), 'กรอก hw ที่แถวดิน/น้ำ → รูปเปลี่ยนตาม')
    pg.check('tr[data-rcp="retains:RW1"] [data-rbf=on]'); pg.dispatch_event('tr[data-rcp="retains:RW1"] [data-rbf=on]', 'change'); pg.wait_for_timeout(300)
    setf('tr[data-rcp="retains:RW1"] [data-rbf=sH]', 0.45)
    chk(pg.evaluate("!!document.querySelector('tr[data-rc=\"retains:RW1\"] .pill.err') && /เหล็กบนส้น/.test(document.querySelector('tr[data-rc=\"retains:RW1\"]').innerText)"), 'กำแพงเลือกเหล็กบนส้นห่างเกิน → ไม่ผ่าน')
    pg.click('tr[data-rcp="retains:RW1"] [data-rbuse]'); pg.wait_for_timeout(300)
    chk(pg.evaluate("!!document.querySelector('tr[data-rc=\"retains:RW1\"] .pill.ok')"), 'กำแพง: ใช้เหล็กที่แนะนำ → ผ่าน')
    pg.evaluate("document.querySelector('svg.rfig[aria-label=\"ค่าที่กรอก กำแพงกันดิน\"]').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200)
    pg.screenshot(path=str(SHOTS / 'rc_retain_simple.png'))
    pg.click('[data-rcadd=piles]'); pg.wait_for_timeout(300)
    setf('tr[data-rc="piles:FP1"] [data-rcf=cap]', 15000); setf('tr[data-rc="piles:FP1"] [data-rcf=P]', 40000)
    chk(pg.evaluate("/ต้น/.test(document.querySelector('tr[data-rc=\"piles:FP1\"] .dsg-rb').innerText) && !!document.querySelector('svg.rfig[aria-label=\"ค่าที่กรอก ฐานเข็ม\"]')"), 'ฐานเข็ม: ใส่กำลังเข็ม + P → จำนวนเข็ม/เหล็ก + รูปบอกค่ากรอก')
    pg.click('tr[data-rc="piles:FP1"] td.c-name', position={'x': 2, 'y': 2}); pg.wait_for_timeout(300)
    chk(pg.evaluate("/pile footings Design/.test(document.querySelector('#dsg-report').innerText)"), 'แตะฐานเข็ม → รายการคำนวณฐานเข็ม')
    pg.evaluate("document.querySelector('svg.rfig[aria-label=\"ค่าที่กรอก ฐานเข็ม\"]').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200)
    pg.screenshot(path=str(SHOTS / 'rc_pile_simple.png'))
    chk(not errs, f'ไม่มี error (RC) {errs[:3]}')
    ctx.close()


def test_redraw(br):
    """วาดหน้าออกแบบซ้ำต้องไม่ช้าลงเรื่อยๆ (v10.18: el.labels ใน uikit.js ทิ้งรายการสดไว้ วาดรอบที่ 8 ช้ากว่ารอบแรก 10 เท่า)"""
    model = (REPO / 'examples/t12/t12.bm.json').read_text(encoding='utf-8')
    ctx, pg, errs = open_page(br)
    pg.evaluate('([m, n]) => loadModel(m, n)', [model, 't12.bm.json'])
    pg.wait_for_timeout(500); go_design(pg)
    if pg.evaluate("!!document.querySelector('[data-dmode=model]')"): pg.click('[data-dmode=model]')
    ms = []
    for _ in range(9):
        pg.wait_for_timeout(500)   # ให้รอบตั้งชื่อช่องกรอก (a11yPass) ทำงานก่อนวาดใหม่
        ms.append(round(pg.evaluate("(() => { const t = performance.now(); renderDesign(); return performance.now() - t; })()")))
    a, b = sorted(ms[:3])[1], sorted(ms[-3:])[1]
    chk(b < a * 2 + 50, f'วาดซ้ำ 9 รอบ เวลาไม่โตขึ้น {ms} ms')
    pg.wait_for_timeout(500)
    n = pg.evaluate("[...document.querySelectorAll('input:not([type=hidden]), select, textarea')].filter(e => hasLabel(e) !== !!(e.labels && e.labels.length)).length")
    chk(n == 0, f'hasLabel ตรงกับ el.labels ทุกช่องกรอก (ต่าง {n})')
    chk(not errs, f'ไม่มี error ในหน้า (วาดซ้ำ) {errs[:3]}')
    ctx.close()


EXTRA_TESTS = {'redraw': test_redraw, 'simple': test_simple, 'rc': test_rc, 'help': lambda br: test_help(br)}


def test_help(br):
    """ปุ่มคำอธิบาย ⓘ (help.js): จอกว้าง = แผงใกล้ปุ่ม · มือถือ = เต็มจอ · Esc/✕ ปิด · ทุกข้อมีที่มา"""
    ctx, pg, errs = open_page(br, auth=False)
    go_design(pg); tab(pg, 'steel')
    n = pg.evaluate("document.querySelectorAll('#dsg-body [data-help]').length")
    chk(n >= 15, f'หน้าอย่างง่ายมีปุ่ม ⓘ ({n})')
    pg.click('.simp-roof [data-help=wZone]'); pg.wait_for_timeout(200)
    st = pg.evaluate("(() => { const p = document.querySelector('#hp-pop'); if (!p) return null; const r = p.getBoundingClientRect(); return { w: r.width, l: r.left, t: r.top, src: /ที่มา/.test(p.innerText), fig: !!p.querySelector('svg.hp-fig'), sel: document.activeElement && document.activeElement.tagName }; })()")
    chk(st and st['w'] < 420 and st['src'] and st['fig'], f'กด ⓘ โซนลม → แผงเล็ก มีรูปและที่มา {st}')
    pg.evaluate("document.querySelector('#hp-pop').scrollIntoView()")
    pg.screenshot(path=str(SHOTS / 'help_wide.png'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
    chk(pg.evaluate("!document.querySelector('#hp-pop')"), 'Esc ปิดแผงคำอธิบาย')
    bad = pg.evaluate("""(() => { const out = []; for (const b of document.querySelectorAll('#dsg-body [data-help]')) { b.click(); const p = document.querySelector('#hp-pop');
        if (!p || !/ที่มา/.test(p.innerText) || /undefined|NaN/.test(p.innerText)) out.push(b.dataset.help); document.body.click(); } return [...new Set(out)]; })()""")
    chk(not bad, f'ทุกปุ่มเปิดได้ มีที่มา ไม่มี undefined/NaN {bad}')
    chk(not errs, f'ไม่มี error (ⓘ) {errs[:3]}')
    ctx.close()
    ctx, pg, errs = open_page(br, 390, 844, auth=False)
    go_design(pg); tab(pg, 'steel')
    pg.evaluate("document.querySelector('.simp-roof [data-help=wCpi]').click()"); pg.wait_for_timeout(200)
    st = pg.evaluate("(() => { const r = document.querySelector('#hp-pop').getBoundingClientRect(); return [r.left, r.top, r.width]; })()")
    chk(st[0] == 0 and st[1] == 0 and st[2] >= 389, f'มือถือ ⓘ → เต็มจอ {st}')
    pg.screenshot(path=str(SHOTS / 'help_mobile.png'))
    pg.click('#hp-pop [data-hpclose]'); pg.wait_for_timeout(150)
    chk(pg.evaluate("!document.querySelector('#hp-pop')"), 'ปุ่ม ✕ ปิดแผง')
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

#!/usr/bin/env python3
"""ทดสอบโครงการ + ราคาในหน้าต่างเปลี่ยนวัสดุ ในเบราว์เซอร์จริง (ล็อกอินและที่เก็บบัญชีจำลอง ใช้ร่วมกันได้หลายเครื่อง)
ใช้:  python3 tools/e2e_project.py [--shots <โฟลเดอร์ภาพ>] [--project <ไฟล์ .ts-project.json>]"""
import argparse, json, os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
REPO = Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser(); ap.add_argument('--shots', default='/tmp/e2e_project'); ap.add_argument('--project', default=''); A = ap.parse_args()
SHOTS = Path(A.shots); SHOTS.mkdir(parents=True, exist_ok=True)
CT = {'.js': 'application/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg'}
CLOUD = {}   # uid → kind → id → {json, meta} (แทน Firestore)
AUTH = """(function(){ const st = {ready:true, user:__UID__ ? {uid:__UID__, email:'t@test'} : null, profile:{name:'ผู้ทดสอบ'}, access:{status:'approved', role:'admin'}, error:''};
window.UDAuth = { on(fn){ fn(Object.assign({}, st)); }, state(){ return st; }, signIn(){}, signOut(){}, token: async () => '',
 store(kind){ const c = (op, id, v) => window.__cloud(JSON.stringify([__UID__, kind, op, id, v])).then(s => JSON.parse(s)); return {
  list: () => c('list'), get: id => c('get', id), put: (id, o) => c('put', id, o), del: id => c('del', id) }; } };
window.dispatchEvent(new Event('udauth-loaded')); })();"""
fails = []
def chk(ok, msg):
    print(('PASS ' if ok else 'FAIL ') + msg)
    if not ok: fails.append(msg)
def cloud(s):
    u, kind, op, i, v = (json.loads(s) + [None] * 5)[:5]; m = CLOUD.setdefault(u, {}).setdefault(kind, {})
    if op == 'list': r = [dict(x['meta'], id=k) for k, x in m.items()]
    elif op == 'get': r = json.loads(m[i]['json']) if i in m else None
    elif op == 'put': m[i] = {'json': json.dumps(v), 'meta': {'name': v.get('name', ''), 'updatedAt': v['updatedAt'], 'n': 1}}; r = 1
    else: m.pop(i, None); r = None
    return json.dumps(r)
class PC:
    """เครื่องหนึ่งเครื่อง (context แยก = IndexedDB แยก)"""
    def __init__(s, br, uid='u1', w=1440, h=900):
        s.uid = uid; s.ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2); s.errs = []; s.dlg = []; s.accept = True
        s.ctx.expose_function('__cloud', cloud)
        def local(route):
            rel = route.request.url.split('http://ts.test/', 1)[1].split('?')[0]
            if rel == 'lib/auth.js': return route.fulfill(status=200, body=AUTH.replace('__UID__', json.dumps(s.uid)), headers={'content-type': CT['.js']})
            f = REPO / rel
            if rel == 'lib/matfs.js' or not f.is_file(): return route.fulfill(status=404, body='')
            route.fulfill(status=200, body=f.read_bytes(), headers={'content-type': CT.get(f.suffix, 'application/octet-stream')})
        s.ctx.route('http://ts.test/**', local)
        for u in ('https://ppaocharoen.github.io/**', 'https://script.google.com/**', 'https://docs.google.com/**'): s.ctx.route(u, lambda r: r.abort())
        if uid == 'u3d' and os.environ.get('THREE_DIR'):   # ไฟล์รุ่นเดียวกับ CDN (0.128.0)
            for u, f in (('**/three.min.js', 'build/three.min.js'), ('**/OrbitControls.js', 'examples/js/controls/OrbitControls.js')): s.ctx.route(u, (lambda f: lambda r: r.fulfill(status=200, body=(Path(os.environ['THREE_DIR']) / f).read_bytes(), headers={'content-type': 'text/javascript', 'access-control-allow-origin': '*'}))(f))
        s.pg = s.tab()
    def tab(s):
        pg = s.ctx.new_page(); pg.on('pageerror', lambda e: s.errs.append(str(e)))
        def dlg(d): s.dlg.append(d.message); d.accept() if s.accept else d.dismiss()
        pg.on('dialog', dlg); pg.goto('http://ts.test/boq/index.html', wait_until='domcontentloaded'); s.wait(pg); return pg
    def wait(s, pg=None): (pg or s.pg).wait_for_selector('#tp-new', timeout=60000); (pg or s.pg).wait_for_timeout(300)
    def nav(s, sel, pg=None):   # กดแล้วหน้าโหลดใหม่
        pg = pg or s.pg
        with pg.expect_navigation(wait_until='domcontentloaded'): pg.click(sel)
        s.wait(pg)
    def new(s, name): s.pg.fill('#tp-name', name); s.nav('#tp-new')
    def sync(s): s.pg.evaluate('TSProj.sync()'); s.pg.wait_for_timeout(500); s.wait()
    def names(s): return s.pg.evaluate("[...document.querySelectorAll('.tp-list tbody tr td:first-child b')].map(x => x.textContent).sort()")
    def go(s, t): s.pg.click(f'.nav-tab[data-tab={t}]'); s.pg.wait_for_timeout(200)
    def set_loc(s, v, pg=None): (pg or s.pg).evaluate("async v => { S.boq.project.location = v; autosave(); await TSProj.flush(); }", v)
    def loc(s, pg=None): return (pg or s.pg).evaluate('S.boq.project.location || ""')

T12 = (REPO / 'examples/t12/t12.bm.json').read_text(encoding='utf-8')
def load(pc, name, pg=None): (pg or pc.pg).evaluate('async ([m, n]) => { loadModel(m, n); await new Promise(r => setTimeout(r, 50)); await TSProj.flush(); }', [T12, name])

def main(br):
    a = PC(br)
    a.new('โครงการ ก'); chk(a.pg.evaluate("TSProj.active().name") == 'โครงการ ก', 'สร้างแล้วเปิดโครงการให้ทันที')
    load(a, 't12.bm.json'); a.set_loc('ที่ ก')
    a.new('โครงการ ข'); chk(a.pg.evaluate('S.model === null && !S.boq.project.location'), 'โครงการใหม่ว่าง ไม่มีของโครงการเดิมค้าง')
    row = lambda n: f'.tp-list tr:has(b:text-is("{n}"))'
    a.nav(row('โครงการ ก') + ' [data-tp-open]'); chk(a.loc() == 'ที่ ก' and a.pg.evaluate('S.modelName') == 't12.bm.json' and a.pg.evaluate('S.priced.length > 50'), 'สลับกลับ ได้โมเดลและงาน BOQ คืน')
    t0 = a.pg.evaluate('TSProj.active().updatedAt'); 
    for t in ('model', 'design', 'boq', 'qcalc', 'survey', 'plan', 'project'): a.go(t)
    a.pg.wait_for_timeout(2500); a.pg.evaluate('TSProj.flush()')
    chk(a.pg.evaluate('TSProj.active().updatedAt') == t0, 'แค่เปิดดูทุกแท็บ ไม่นับเป็นการแก้')
    # โมเดลอื่นในโครงการ
    a.accept = False; load(a, 'other.bm.json'); chk(a.dlg and a.pg.evaluate('TSProj.active() === null'), 'เปิดโมเดลอื่น กดยกเลิก = ดูนอกโครงการ')
    a.pg.evaluate("S.boq.project.location = 'นอก'; autosave()"); a.pg.wait_for_timeout(700)
    a.nav(row('โครงการ ก') + ' [data-tp-open]'); chk(a.loc() == 'ที่ ก' and a.pg.evaluate('S.modelName') == 't12.bm.json', 'งานนอกโครงการไม่ทับโครงการ')
    a.accept = True; load(a, 't12-r2.bm.json'); a.pg.reload(); a.wait(); chk(a.loc() == 'ที่ ก' and a.pg.evaluate('S.modelName') == 't12-r2.bm.json', 'เปลี่ยนรุ่นโมเดลในโครงการ งาน BOQ อยู่ต่อ')
    # สองแท็บ
    b = a.tab(); a.set_loc('แท็บ 1'); a.set_loc('แท็บ 2', b); b.wait_for_timeout(300)
    chk('สำเนาจากแท็บนี้' in b.evaluate('TSProj.active().name') and b.evaluate('!!TSProj.active().modelRev'), 'สองแท็บแก้โครงการเดียวกัน ไม่ทับกัน'); b.close()
    # ซิงก์ข้ามเครื่อง
    a.sync(); c = PC(br); c.sync(); chk(c.names() == a.names() and len(c.names()) == 3, 'เครื่องที่สองเห็นโครงการครบ')
    c.nav(row('โครงการ ก') + ' [data-tp-open]'); chk(c.loc() == 'แท็บ 1' and c.pg.evaluate('S.model.members.length > 0'), 'เครื่องที่สองเปิดได้พร้อมโมเดล')
    c.set_loc('จาก ค'); c.sync(); a.pg.evaluate('TSProj.sync()'); a.pg.wait_for_timeout(1500); a.wait(); chk(a.loc() == 'จาก ค', 'แก้เครื่องหนึ่ง อีกเครื่องได้ฉบับใหม่')
    c.set_loc('ชน ค'); a.pg.wait_for_timeout(20); a.set_loc('ชน ก'); c.sync(); a.sync(); a.sync(); chk(a.loc() == 'ชน ก' and any('สำรองจากเครื่องอื่น' in n for n in a.names()), 'แก้พร้อมกันสองเครื่อง เก็บไว้ทั้งสองฉบับ')
    a.pg.click(row('โครงการ ข') + ' [data-tp-del]'); a.pg.click('[data-tp-del2]'); a.pg.wait_for_timeout(1000); c.sync(); c.pg.wait_for_timeout(800); c.wait()
    chk('โครงการ ข' not in a.names() and 'โครงการ ข' not in c.names(), 'ลบแล้วหายทั้งสองเครื่อง')
    a.pg.click(row('โครงการ ก') + ' [data-tp-ren]'); a.pg.fill('[data-tp-rn]', 'ก ใหม่'); a.pg.click('[data-tp-rnok]'); a.pg.wait_for_timeout(500); chk('ก ใหม่' in a.names(), 'เปลี่ยนชื่อ')
    # ส่งออก / นำเข้า
    with a.pg.expect_download() as d: a.pg.click(row('ก ใหม่') + ' [data-tp-exp]')
    f = SHOTS / 'x.ts-project.json'; d.value.save_as(f)
    # บัญชีอื่นบนเครื่องเดิม
    a.uid = 'u2'; a.pg.reload(); a.pg.wait_for_timeout(1500); a.wait(); chk(a.names() == [] and a.pg.evaluate('TSProj.active() === null && S.model === null'), 'สลับบัญชี ไม่เห็นโครงการของคนก่อน')
    with a.pg.expect_navigation(wait_until='domcontentloaded'): a.pg.set_input_files('#tp-imp', str(f))
    a.wait(); chk(a.loc() == 'ชน ก' and a.pg.evaluate('!!S.model'), 'นำเข้าไฟล์โครงการได้โมเดลและงานครบ')
    # ไม่ล็อกอิน
    n = PC(br, None); n.new('ในเครื่อง'); n.uid = 'u3'; n.pg.reload(); n.wait(); n.pg.wait_for_timeout(500)
    chk(not CLOUD.get('u3', {}).get('tsprojects'), 'โครงการที่ทำก่อนล็อกอิน ไม่ขึ้นบัญชีเอง'); n.pg.click('[data-tp-claim]'); n.pg.wait_for_timeout(800); chk(len(CLOUD['u3']['tsprojects']) == 1, 'กดเก็บขึ้นบัญชีแล้วขึ้น')
    # ราคาในหน้าต่างเปลี่ยนวัสดุ (เปิดโมเดลก่อน แล้วเก็บเป็นโครงการ)
    n.nav('[data-tp-close]'); n.pg.evaluate('m => loadModel(m, "t12.bm.json")', T12); n.pg.wait_for_timeout(200); n.pg.fill('#tp-name', 'จากโมเดล'); n.nav('#tp-keep')
    chk(n.pg.evaluate("TSProj.active().name + '|' + S.modelName") == 'จากโมเดล|t12.bm.json', 'เปิดโมเดลแล้วกดเก็บเป็นโครงการได้ทันที')
    load(n, 't12.bm.json'); n.pg.evaluate("""() => { const mk = (id, t) => ({ id, name: t, cls: 'roof', kinds: [], cover: 'metal_sheet', spec: t, look: { pat: 'plain', color: '#a33' }, ins: { mode: 'keep' } });
      S.boq.mats = { 'P-1': mk('P-1', 'แผ่นมุง ก'), 'P-2': mk('P-2', 'แผ่นมุง ข') }; mtOpen('R1'); }""")
    pick = lambda i: f'#mt-list .mt-item:has([data-id="{i}"])'
    def fill(i, price, labor):
        n.pg.click(f'[data-mta=cost][data-id="{i}"]'); n.pg.click('[data-mc-a=iadd]')
        for k, v in (('items.0.price', price), ('items.0.use', '2'), ('labor', labor)): n.pg.fill(f'[data-mc-f="{k}"]', v); n.pg.press(f'[data-mc-f="{k}"]', 'Tab')
    fill('P-2', '107', '50'); fill('P-1', '214', '50')
    chk(n.pg.evaluate("[...document.querySelectorAll('#mt-list [data-mta=use]')].map(x => x.dataset.id)") == ['P-2', 'P-1'], 'เรียงตัวเลือกจากถูกไปแพง')
    chk('250.00' in n.pg.inner_text(pick('P-2')) and '450.00' in n.pg.inner_text(pick('P-1')), 'ราคาต่อหน่วยคิดถูก (ถอด VAT + ค่าแรง)')
    roof = "(() => { const r = S.priced.find(x => x.name === 'แผ่นมุง ข'); return r ? [r.mat_unit, r.lab_unit, r.total === BoqCalc.r2(BoqCalc.r2(r.qty * 200) + BoqCalc.r2(r.qty * 50))] : null; })()"
    chk(n.pg.evaluate(roof) is None, 'แค่ดูราคา BOQ ไม่เปลี่ยน')
    n.pg.click('[data-mta=use][data-id="P-2"]'); n.pg.wait_for_timeout(300); chk(n.pg.evaluate(roof) == [200, 50, True] and n.pg.evaluate("S.boq.matsel.piece.R1") == 'P-2', 'เลือกแล้วโมเดลและราคา BOQ เปลี่ยนทันที')
    n.pg.evaluate("mtOpen('R1')"); chk('แพงกว่าที่ใช้อยู่ 200.00' in n.pg.inner_text(pick('P-1')), 'บอกส่วนต่างจากที่ใช้อยู่')
    n.pg.evaluate("(() => { const r = S.priced.find(x => x.name === 'แผ่นมุง ข'); bindSide(r.key, 'lab', { kind: 'manual', price: 70, note: '' }); priceAll(); })()"); chk(n.pg.evaluate(roof)[:2] == [200, 70], 'ผูกราคาเองในแถวทับราคาวัสดุ')
    n.pg.evaluate("TSProj.flush()"); n.pg.wait_for_timeout(300); n.pg.reload(); n.wait(); n.pg.wait_for_timeout(800); chk(n.pg.evaluate(roof)[:2] == [200, 70], 'ราคาวัสดุบันทึกในโครงการ')
    n.pg.evaluate("mtOpen('R1')"); print('เวลาแสดงรายการ (ms):', n.pg.evaluate("(() => { const t = performance.now(); mtRenderList(); return Math.round(performance.now() - t); })()")); n.pg.click('[data-mta=plan]'); n.pg.wait_for_timeout(200); chk(n.pg.evaluate(roof) is None, 'คืนตามแบบ ราคาวัสดุหายจาก BOQ')
    # ภาพหลักฐาน: ไม่มีในเครื่อง → ดึงจากคลังกลาง
    px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    chk(n.pg.evaluate("""async px => { S.boq.surveys = { t: { id: 't', target: 't', name: 'ก', unit: 'ม.', lib: 'k', quotes: [{ id: 'q', price: 1, imgs: ['im1'] }] } };
      Survey.libAll = async () => [{ key: 'k', name: 'ก', unit: 'ม.', imgs: { im1: 'drive1' }, quotes: [] }]; Survey.libImg = async v => v === 'drive1' ? px : null; await restoreImgs(); return S.img.im1 === px && await Survey.imgGet('im1') === px; }""", px), 'ภาพหลักฐานดึงจากคลังกลางเมื่อไม่มีในเครื่อง')
    # มุม "เหมือนจริง" กับ "ส่องข้างใน": ฉากเดียวกัน ชิ้นเดียวกัน ตำแหน่งเดียวกัน (tools/lookcheck.js) · เครื่องที่เข้า CDN ไม่ได้ ตั้ง THREE_DIR=<node_modules/three>
    js = (REPO / 'tools/lookcheck.js').read_text(encoding='utf-8').split('\n', 1)[1]
    v = PC(br, uid='u3d', w=1000, h=700)
    if not v.pg.evaluate("typeof THREE !== 'undefined'"): chk(False, 'หน้า 3D: โหลด three.js ไม่ได้ (ตั้ง THREE_DIR)')
    else:
        for nm, f in (('ท12', 'examples/t12/t12.bm.json'), ('อาคารตัวอย่าง', 'examples/sample-building.bm.json')):
            v.pg.evaluate('([m, k]) => loadModel(m, k)', [(REPO / f).read_text(encoding='utf-8'), nm]); v.go('model'); v.pg.wait_for_function('() => S.viewer && S.viewer.house && S.viewer.house.built', timeout=60000)
            for good, msg in v.pg.evaluate(js)['out']: chk(good, f'{nm}: {msg}')
        chk(not v.errs, f'หน้า 3D ไม่มี error {v.errs[:2]}')
    v.ctx.close()
    if A.project:
        n.go('project')
        with n.pg.expect_navigation(wait_until='domcontentloaded'): n.pg.set_input_files('#tp-imp', A.project)
        n.wait(); n.pg.wait_for_timeout(2500); n.pg.screenshot(path=str(SHOTS / 'project.png'))
        print(n.pg.evaluate("""() => { const o = {}; MatLib.pieces(S.model).forEach(f => { const a = Object.values(mtAll()).filter(m => MatLib.accepts(f, m, S.model)); if (a.length) o[f.type || f.cover || f.kind] = f.id; }); return o; }"""))
        pid = n.pg.evaluate("(MatLib.pieces(S.model).find(f => MatLib.pieceClass(f) === 'roof') || {}).id"); n.pg.evaluate('i => mtOpen(i)', pid); n.pg.wait_for_timeout(300)
        n.pg.screenshot(path=str(SHOTS / 'matcost.png')); n.pg.locator('[data-mta=cost]').first.click(); n.pg.wait_for_timeout(200); n.pg.screenshot(path=str(SHOTS / 'matcost-edit.png')); n.pg.locator('[data-mta=cost]').first.click()
        n.pg.locator('[name=mt-scope][value=type]').check(); n.pg.locator('#mt-list [data-mta=use]').first.click(); n.pg.wait_for_timeout(400); print(n.pg.evaluate("S.priced.filter(r => r.mat_swap).map(r => [r.name, r.qty, r.unit, r.mat_unit, r.lab_unit, r.total])")); n.pg.evaluate('i => mtOpen(i)', pid)
        n.pg.set_viewport_size({'width': 390, 'height': 844}); n.pg.wait_for_timeout(300); n.pg.screenshot(path=str(SHOTS / 'mobile.png'))
    chk(not (a.errs + c.errs + n.errs), 'ไม่มี error ในหน้า ' + ' | '.join((a.errs + c.errs + n.errs)[:3]))

with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'], **({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {})); main(br); br.close()
print(f'\nรวม: {"ผ่านทั้งหมด" if not fails else "ไม่ผ่าน " + str(len(fails))}'); sys.exit(1 if fails else 0)

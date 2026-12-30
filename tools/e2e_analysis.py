#!/usr/bin/env python3
"""ทดสอบแท็บวิเคราะห์โครงสร้างในเบราว์เซอร์จริง: จากโมเดล (ท12) / กำหนดเอง · จอคอม iPad มือถือ · 4 ธีม

ใช้:  python3 tools/e2e_analysis.py [--shots <โฟลเดอร์ภาพ>]
"""
import argparse, json, sys
from pathlib import Path

ap = argparse.ArgumentParser(); ap.add_argument('--shots', default='/tmp/e2e_analysis'); ap.add_argument('--only', default='', help='model,solid,design,loads,slab,roof,custom,grid,edit,wall,foot,steelroof,qty,door,stair,book,sizes (ว่าง = ทั้งหมด)'); A = ap.parse_args()
SHOTS = Path(A.shots); SHOTS.mkdir(parents=True, exist_ok=True)
_argv, sys.argv = sys.argv, sys.argv[:1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from e2e_design import open_page, chk, fails, REPO, sync_playwright   # หน้าและล็อกอินจำลองชุดเดียวกัน
sys.argv = _argv

T12 = (REPO / 'examples/t12/t12.bm.json').read_text(encoding='utf-8')


def go(pg):
    pg.evaluate("document.querySelector('.nav-tab[data-tab=analysis]').click()"); pg.wait_for_selector('#an-body .an-top', timeout=60000); pg.wait_for_timeout(300)


def wide(pg):
    return pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")


def ink(pg):   # จำนวนจุดที่วาดบน canvas
    return pg.evaluate("(()=>{const c=document.querySelector('#an-cv'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;return n})()")


def test_model(br):
    ctx, pg, errs = open_page(br, 1440, 1000)
    before = json.loads(T12)
    pg.evaluate('([m, n]) => loadModel(m, n)', [T12, 't12.bm.json']); pg.wait_for_timeout(500)
    boq0 = pg.evaluate('JSON.stringify(S.boq)'); go(pg)
    chk(pg.locator('.an-kpis b').count() == 4, 'โมเดล: มีสรุป 4 ช่อง')
    chk(ink(pg) > 2000, 'โมเดล: วาดภาพโครงสร้าง')
    pg.click('[data-at=note]'); t = pg.inner_text('#an-tables'); chk('ตรงกับ SAP' in t, 'โมเดล: ตรงกับผล SAP ในโมเดล · ' + t.split('\n')[4][:90])
    chk(pg.evaluate("AN.out.model.sap.d") < 1, 'โมเดล: แรงลงฐานต่างจาก SAP ไม่ถึง 1 กก.')
    pg.click('[data-at=react]'); chk(pg.locator('#an-tables tbody tr').count() == pg.evaluate('AN.out.model.R.supports.length'), 'ตารางแรงลงฐานครบทุกจุด')
    pg.click('[data-at=mem]'); r = pg.locator('#an-tables details[open] tr[data-id]').first; mid = r.get_attribute('data-id'); r.click()
    chk(mid in pg.inner_text('#an-side h3') and pg.locator('#an-side svg').count() == 3, 'กดแถว แสดงชิ้นและแผนภาพ')
    pg.evaluate("window.scrollTo(0,0)"); pg.screenshot(path=str(SHOTS / 'model_desktop.png'))
    for c in ['V2', 'P', 'M2', 'V3', 'T', 'D', '']:
        pg.select_option('#an-comp', c); pg.wait_for_timeout(60)
        if c == 'D': pg.screenshot(path=str(SHOTS / 'model_deflect.png'))
    pg.select_option('#an-comp', 'M3'); pg.select_option('#an-combo', index=1); pg.wait_for_timeout(100); chk('Fz (กก.)' in (pg.click('[data-at=react]') or pg.inner_text('#an-tables')), 'เลือกชุดเดียว ตารางเปลี่ยน')
    pg.evaluate('anPick("");window.scrollTo(0,0)'); b = pg.locator('#an-cv').bounding_box()
    q = pg.evaluate("(()=>{const l=AN.v.lines[0],a=AN.v.pr(l.a),b=AN.v.pr(l.b);return [(a[0]+b[0])/2,(a[1]+b[1])/2]})()"); pg.mouse.click(b['x'] + q[0], b['y'] + q[1]); chk(bool(pg.evaluate('AN.sel')), 'แตะชิ้นในภาพแล้วเลือกได้')
    az = pg.evaluate('AN.v.az'); pg.mouse.move(b['x'] + 200, b['y'] + 300); pg.mouse.down(); pg.mouse.move(b['x'] + 300, b['y'] + 330, steps=4); pg.mouse.up(); chk(pg.evaluate('AN.v.az') != az, 'ลากแล้วหมุน')
    pg.click('[data-av=plan]'); chk(abs(pg.evaluate('AN.v.el') - 1.5708) < 0.01, 'มุมแปลน')
    chk(pg.evaluate('JSON.stringify(S.boq)') == boq0, 'เปิดดูแล้ว BOQ ไม่เปลี่ยน')
    chk(json.loads(pg.evaluate('JSON.stringify(S.model.results)')) == before['results'], 'ผล SAP ในโมเดลไม่ถูกแก้')
    pg.click('[data-av=iso]'); pg.evaluate('AN.v.view("iso")')
    for th in ['dark', 'terminal', 'dos', 'plain']:
        pg.evaluate('t => setTheme(t)', th); go(pg); pg.wait_for_timeout(500); pg.evaluate("window.scrollTo(0,0)"); pg.screenshot(path=str(SHOTS / f'theme_{th}.png'))
    # น้ำหนักหาย = เตือน
    m = json.loads(T12); [m.pop(k, None) for k in ('loads', 'results')]
    pg.evaluate('([m, n]) => loadModel(m, n)', [json.dumps(m), 'noload.bm.json']); pg.wait_for_timeout(500); go(pg); chk('ยังไม่มีน้ำหนักบรรทุก' in pg.inner_text('#an-res'), 'โมเดลไม่มีน้ำหนัก: เตือน')
    chk(not errs, 'โมเดล: ไม่มี error ในหน้า ' + '; '.join(errs)[:200]); ctx.close()


DSG = """(()=>{const o={};for(const k of ['dsgOut','dsgCol','dsgFoot'])for(const [id,r] of Object.entries(S[k]||{}))o[k+id]=[!!(r&&r.ok),JSON.stringify((r&&r.rebar)||null)];return o})()"""


def test_design(br):
    """แท็บออกแบบใช้แรงจากเว็บเมื่อโมเดลไม่มีผล SAP: ผลออกแบบ ท12 ต้องเหมือนตอนใช้ผล SAP"""
    ctx, pg, errs = open_page(br, 1440, 1000)
    def load(m, n):
        pg.evaluate('([m, n]) => loadModel(m, n)', [json.dumps(m), n]); pg.wait_for_timeout(400); pg.evaluate("S.boq.dsg=undefined;dsg().crit.qa=10000;document.querySelector('.nav-tab[data-tab=design]').click()"); pg.wait_for_timeout(1500)
        if pg.evaluate("!!document.querySelector('[data-dmode=model]')"): pg.evaluate("document.querySelector('[data-dmode=model]').click()"); pg.wait_for_timeout(1500)
        return pg.evaluate(DSG), pg.evaluate("dsgSteelRun().members.map(e=>[e.id,e.ok,(e.sug||{}).name||''])"), pg.inner_text('#dsg-body')
    a, sa, ta = load(json.loads(T12), 'sap.bm.json'); chk(pg.evaluate('dsgSrc()') == 'SAP' and 'แรงจากผลวิเคราะห์ SAP' in ta, 'ออกแบบ: มีผล SAP ใช้ผล SAP')
    chk(not pg.evaluate('AN.out.model&&AN.out.model.results'), 'ออกแบบ: มีผล SAP แล้วไม่คำนวณซ้ำ')
    m = json.loads(T12); m.pop('results'); b, sb, tb = load(m, 'web.bm.json')
    chk(pg.evaluate('dsgSrc()') == 'ผลวิเคราะห์ในเว็บ' and 'แรงจากแท็บวิเคราะห์ในเว็บ' in tb, 'ออกแบบ: ไม่มีผล SAP ใช้ผลจากเว็บและบอกที่มา')
    df = [k for k in a if a[k] != b.get(k)]; chk(len(a) > 20 and len(a) == len(b) and not df, f'ออกแบบ: คาน เสา ฐาน {len(a)} ชิ้น ผลเหมือนใช้ผล SAP {df[:4]}'); chk(sa == sb, f'ออกแบบ: ชิ้นเหล็ก {len(sa)} ชิ้น ผลเหมือนใช้ผล SAP')
    chk(pg.evaluate('!S.model.results'), 'ออกแบบ: ผลจากเว็บไม่ถูกเขียนลงโมเดล'); pg.evaluate("window.scrollTo(0,0)"); pg.screenshot(path=str(SHOTS / 'design_web.png'))
    m.pop('loads'); _, _, tc = load(m, 'noload.bm.json'); chk('ยังไม่มีแรงให้ใช้' in tc and 'น้ำหนักบรรทุก' in tc, 'ออกแบบ: ไม่มีน้ำหนัก ไม่เอาผลน้ำหนักตัวเองมาใช้')
    chk(not errs, 'ออกแบบ: ไม่มี error ในหน้า ' + '; '.join(errs)[:200]); ctx.close()


def tab(pg, k):
    if not pg.evaluate("document.querySelector('.an-set').open"): pg.click('.an-set>summary')
    pg.click(f'[data-alt={k}]'); pg.wait_for_timeout(150)


def fill(pg, key, v):
    q = f'[data-al="{key}"]'; pg.fill(q, v); pg.press(q, 'Tab'); pg.wait_for_timeout(500)


def test_loads(br):
    ctx, pg, errs = open_page(br, 1440, 1000)
    pg.evaluate('([m, n]) => loadModel(m, n)', [T12, 't12.bm.json']); pg.wait_for_timeout(500); raw = pg.evaluate('JSON.stringify([S.model.loads,S.model.combos,S.model.materials])'); go(pg)
    chk(pg.evaluate('JSON.stringify([S.model.loads,S.model.combos,S.model.materials])') == raw and not pg.evaluate('!!S.boq.an'), 'น้ำหนัก: เปิดดูแล้วโมเดลไม่เปลี่ยน')
    for k in ['mat', 'pat', 'gen', 'load', 'combo']: tab(pg, k); pg.wait_for_timeout(500 if k == 'gen' else 50); pg.screenshot(path=str(SHOTS / f'set_{k}.png')); chk(wide(pg) <= 1, f'น้ำหนัก: หัวข้อ {k} ไม่ล้นจอ')
    tab(pg, 'gen'); pg.click('#al-gen'); pg.wait_for_timeout(900); chk(not pg.evaluate('alEdited()') and 'สร้างแล้ว' in pg.inner_text('.al-rep'), 'น้ำหนัก: สร้างจากโมเดล ท12 ได้เท่าน้ำหนักเดิม')
    d0 = pg.evaluate("AN.out.model.R.drift('z').d"); tab(pg, 'mat'); fill(pg, 'mat|C|E', '150,000'); chk(pg.evaluate("S.model.materials.find(x=>x.id==='C').E") == 150000 and pg.evaluate("AN.out.model.R.drift('z').d") != d0, 'วัสดุ: แก้ E แล้วคำนวณใหม่')
    chk('แก้จากไฟล์โมเดล' in pg.inner_text('.an-set>summary') and pg.evaluate('dsgSrc()') != 'SAP' and pg.evaluate('S.model.results.stale') is True, 'วัสดุ: ผล SAP เป็นของเก่า ออกแบบใช้แรงจากเว็บ')
    fill(pg, 'mat|C|E', '5'); chk(pg.evaluate("S.model.materials.find(x=>x.id==='C').E") == 150000, 'วัสดุ: ไม่รับ E ที่หน่วยผิด')
    tab(pg, 'pat'); pg.click('[data-aladd=pat]'); pg.wait_for_timeout(500); chk(pg.evaluate("S.model.loads.patterns.some(p=>p.id==='LL'&&p.kind==='live')"), 'กรณี: เพิ่มน้ำหนักจร')
    tab(pg, 'combo'); fill(pg, 'combo|D|f', 'DL + XX'); chk(pg.evaluate("JSON.stringify(S.model.combos.find(c=>c.id==='D').factors)") == '{"DL":1,"SDL":1}', 'ชุดผสม: ไม่รับชื่อที่ไม่มี'); pg.click('#al-std'); pg.wait_for_timeout(500); chk(pg.evaluate("S.model.combos.some(c=>c.id==='D+LL')"), 'ชุดผสม: เติมชุดมาตรฐาน')
    gb = pg.evaluate("S.model.members.find(x=>x.type==='tie_beam').id"); pg.evaluate(f"anPick('{gb}')"); r0 = pg.evaluate("AN.out.model.R.balance.LL.applied[2]")
    pg.select_option('[data-alf=pat]', 'LL'); pg.fill('[data-alf=v]', '500'); pg.press('[data-alf=v]', 'Tab'); pg.click('#al-put'); pg.wait_for_timeout(700); L = pg.evaluate(f"AN.out.model.R.r.frames['{gb}'].L"); chk(abs(pg.evaluate("AN.out.model.R.balance.LL.applied[2]") - r0 + 500 * L) < 0.1, 'น้ำหนักบนชิ้น: แผ่ทั้งชิ้น')
    pg.select_option('[data-alf=kind]', 'point'); pg.wait_for_timeout(100); pg.fill('[data-alf=v]', '1000'); pg.fill('[data-alf=a]', '99'); pg.press('[data-alf=a]', 'Tab'); pg.click('#al-put'); pg.wait_for_timeout(300); chk(pg.evaluate("S.model.loads.member_loads.filter(x=>x.id.startsWith('ML-U')).length") == 1, 'น้ำหนักบนชิ้น: ไม่รับระยะนอกชิ้น')
    pg.fill('[data-alf=v]', '1000'); pg.fill('[data-alf=a]', '0.5'); pg.press('[data-alf=a]', 'Tab'); pg.click('#al-put'); pg.wait_for_timeout(700); chk(pg.evaluate("S.model.loads.member_loads.some(x=>x.kind==='point'&&x.at===0.5&&x.value===1000)"), 'น้ำหนักบนชิ้น: แรงจุด')
    pg.select_option('[data-alf=kind]', 'i'); pg.wait_for_timeout(100); pg.fill('[data-alf=Fx]', '200'); pg.press('[data-alf=Fx]', 'Tab'); pg.click('#al-put'); pg.wait_for_timeout(700); chk(abs(pg.evaluate("AN.out.model.R.balance.LL.applied[0]") - 200) < 0.01, 'น้ำหนักที่จุดต่อ')
    pg.select_option('#an-comp', 'LD'); pg.select_option('#an-combo', '=LL'); y0 = pg.evaluate('scrollY'); pg.wait_for_timeout(200); pg.evaluate("document.querySelector('.an-work').scrollIntoView()"); pg.wait_for_timeout(150); chk('แรงจุดมากสุด 1,000' in pg.inner_text('#an-legend'), 'แสดงน้ำหนักบนภาพ'); pg.screenshot(path=str(SHOTS / 'load_view.png')); pg.select_option('#an-combo', '=SDL'); pg.wait_for_timeout(200); pg.screenshot(path=str(SHOTS / 'load_view_sdl.png'))
    pg.click('#al-same'); n = pg.evaluate('AL.pick.size'); pg.select_option('[data-alf=kind]', 'uniform'); pg.wait_for_timeout(100); pg.fill('[data-alf=v]', '10'); pg.press('[data-alf=v]', 'Tab'); pg.click('#al-put'); pg.wait_for_timeout(700); chk(n > 1 and pg.evaluate("S.model.loads.member_loads.filter(x=>x.value===10).length") == n, f'ใส่พร้อมกัน {n} ชิ้น'); pg.screenshot(path=str(SHOTS / 'load_many.png'))
    pg.evaluate("document.querySelector('.an-set').open||document.querySelector('.an-set>summary').click()"); pg.click('#al-undo'); pg.wait_for_timeout(600); chk(pg.evaluate("S.model.loads.member_loads.filter(x=>x.value===10).length") == 0, 'เลิกทำได้')
    cur = pg.evaluate('JSON.stringify([S.model.loads,S.model.combos,S.model.materials])'); pg.wait_for_timeout(300); pg.evaluate('([m, n]) => loadModel(m, n)', [T12, 't12.bm.json']); pg.wait_for_timeout(500); chk(pg.evaluate('JSON.stringify([S.model.loads,S.model.combos,S.model.materials])') == cur, 'เปิดโมเดลใหม่ ค่าที่แก้กลับมาครบ')
    go(pg); pg.evaluate("document.querySelector('.an-set').open||document.querySelector('.an-set>summary').click()"); pg.click('#al-reset'); pg.click('.ui-dlg [type=submit]'); pg.wait_for_timeout(700); chk(pg.evaluate('JSON.stringify([S.model.loads,S.model.combos,S.model.materials])') == raw and pg.evaluate('dsgSrc()') == 'SAP' and not pg.evaluate('!!S.boq.an'), 'คืนค่าจากไฟล์ครบ กลับไปใช้ผล SAP')
    m = json.loads(T12); [m.pop(k, None) for k in ('loads', 'results', 'combos')]; pg.evaluate('([m, n]) => loadModel(m, n)', [json.dumps(m), 'noload2.bm.json']); pg.wait_for_timeout(500); go(pg); pg.click('#an-goload'); pg.wait_for_timeout(700); pg.check('#al-won'); pg.wait_for_timeout(150); pg.click('#al-gen'); pg.wait_for_timeout(200); chk(not pg.evaluate('alEdited()'), 'ลม: ข้อมูลไม่ครบ ไม่สร้างให้')
    for k, v in [('V50', '25'), ('Iw', '1'), ('cpi_case', '3')]: pg.select_option(f'[data-al="gen|{k}"]', v); pg.wait_for_timeout(120)
    pg.screenshot(path=str(SHOTS / 'gen_wind.png')); pg.click('#al-gen'); pg.wait_for_timeout(1500); chk(pg.evaluate("AN.out.model.R.names.length") == 50 and pg.evaluate("Math.abs(Math.max(...AN.out.model.R.reactions().map(x=>x.max))-" + str(max(v[c][2] for v in json.loads(T12)['results']['reactions'].values() for c in v if c in {x['id'] for x in json.loads(T12)['combos']})) + ")") < 1, 'โมเดลไม่มีน้ำหนัก: สร้างในเว็บแล้วแรงลงฐานตรงกับผล SAP')
    chk(pg.evaluate("dsgSrc()") != 'SAP' and not pg.evaluate("anResultsWhy()"), 'โมเดลไม่มีน้ำหนัก: ออกแบบต่อได้')
    chk(not errs, f'น้ำหนัก: ไม่มี error {errs[:3]}'); ctx.close()
    for w, h, n in [(390, 844, 'phone'), (820, 1180, 'ipad_port'), (1180, 820, 'ipad_land')]:
        ctx, pg, errs = open_page(br, w, h); pg.evaluate('([m, n]) => loadModel(m, n)', [T12, 't12.bm.json']); pg.wait_for_timeout(400); go(pg)
        for k in ['mat', 'pat', 'gen', 'load', 'combo']:
            tab(pg, k); pg.wait_for_timeout(400); chk(wide(pg) <= 1, f'{n}: หัวข้อ {k} ไม่ล้นจอ')
            if k in ('mat', 'gen', 'load'): pg.evaluate("document.querySelector('.an-set').scrollIntoView()"); pg.screenshot(path=str(SHOTS / f'{n}_set_{k}.png'))
        chk(not errs, f'{n}: ไม่มี error {errs[:3]}'); ctx.close()


def floor2():   # ท12 ใส่พื้นลอยจำลองบนคานคอดิน 1 แผ่น กับอีกแผ่นที่ไม่มีคานรับ
    m = json.loads(T12); N = {n['id']: n for n in m['nodes']}; xs, ys = set(), set()
    for x in m['members']:
        if x['type'] == 'tie_beam':
            a, b = N[x['i']], N[x['j']]; z = max(a['z'], b['z']); (xs if abs(a['x'] - b['x']) < .005 else ys).add(round(a['x'] if abs(a['x'] - b['x']) < .005 else a['y'], 3))
    X, Y = [min(xs), max(xs)], [min(ys), max(ys)]; P = lambda x0, x1, y0, y1: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; k = dict(kind='cast', t=.12, top=z, material=m['slabs'][0].get('material'), status='user')
    m['slabs'] += [dict(k, id='SF-1', mark='S1', polygon=P(*X, *Y)), dict(k, id='SF-2', mark='S2', polygon=P(X[1] + 50, X[1] + 53, *Y))]; return json.dumps(m)


def test_slab(br):
    for w, h, n in [(1440, 1000, 'pc'), (390, 844, 'phone'), (820, 1180, 'ipad_port'), (1180, 820, 'ipad_land')]:
        ctx, pg, errs = open_page(br, w, h); pg.evaluate('([m, n]) => loadModel(m, n)', [floor2(), 'floor2.bm.json']); pg.wait_for_timeout(500); go(pg); tab(pg, 'load')
        chk('พื้นชั้นลอย (2 แผ่น)' in pg.inner_text('#al-body') and 'ไม่มีคานรับ' in pg.inner_text('#al-body'), f'พื้น {n}: มีตาราง และบอกแผ่นที่ไม่มีคานรับ'); fill(pg, 'slab|*|live', '200'); fill(pg, 'slab|SF-1|super_dead', '120')
        r = pg.evaluate("(()=>{const o=AN.out.model;return {ll:-o.R.balance.LL.applied[2],a:o.b.slabs['SF-1'].area,c:S.model.combos.some(c=>c.factors.LL===1),v:LoadEdit.slabLoad(S.model,'SF-1','super_dead'),err:o.R.balance.LL.err}})()"); chk(r['a'] > 1 and abs(r['ll'] - 200 * r['a']) < 1 and r['err'] < 1 and r['c'] and r['v'] == 120, f'พื้น {n}: น้ำหนักจรลงคานครบ มีชุดผสม {r}')
        fill(pg, 'slab|SF-1|live', '-5'); chk(pg.evaluate("LoadEdit.slabLoad(S.model,'SF-1','live')") == 200, f'พื้น {n}: ไม่รับค่าติดลบ'); chk(wide(pg) <= 1, f'พื้น {n}: ไม่ล้นจอ')
        pg.evaluate("document.querySelector('.an-set').scrollIntoView()"); pg.wait_for_timeout(4500 if w > 1300 else 200); pg.screenshot(path=str(SHOTS / f'slab_{n}.png'))
        if n == 'pc': pg.select_option('#an-comp', 'LD'); pg.select_option('#an-combo', '=LL'); pg.wait_for_timeout(300); pg.evaluate("document.querySelector('.an-work').scrollIntoView()"); pg.wait_for_timeout(200); pg.screenshot(path=str(SHOTS / 'slab_view.png'))
        chk(not errs, f'พื้น {n}: ไม่มี error {errs[:3]}'); ctx.close()


def test_roof(br):   # ท12 เปลี่ยนเป็นหลังคากำหนดผืนเอง: สร้างน้ำหนักและลมในเว็บ แล้วเทียบแรงแนวดิ่งกับวิธีเดิม
    ctx, pg, errs = open_page(br, 1180, 820); m = json.loads(T12); [m.pop(k, None) for k in ('loads', 'results', 'combos')]; pg.evaluate('([m, n]) => loadModel(m, n)', [T12, 't12.bm.json']); pg.wait_for_timeout(300); go(pg); lr = pg.evaluate("AN.out.model.R.balance.LR.applied[2]")
    r = m['roofs'][0]; r['planes'] = pg.evaluate("RoofPlane.planes(S.model.roofs[0]).map(p=>({pts:p.poly.map(q=>[...q,p.z(...q)])}))"); r['form'] = 'custom'
    pg.evaluate('([m, n]) => loadModel(m, n)', [json.dumps(m), 'planes.bm.json']); pg.wait_for_timeout(500); go(pg); tab(pg, 'gen'); pg.wait_for_timeout(500); pg.check('#al-won'); pg.wait_for_timeout(150)
    for k, v in [('V50', '25'), ('Iw', '1'), ('cpi_case', '2')]: pg.select_option(f'[data-al="gen|{k}"]', v); pg.wait_for_timeout(120)
    pg.click('#al-gen'); pg.wait_for_timeout(2000); q = pg.evaluate("(()=>{const o=AN.out.model;return {lr:o.R.balance.LR.applied[2],n:o.R.names.length,err:Math.max(...Object.values(o.R.balance).map(b=>b.err)),why:anResultsWhy()}})()"); chk(abs(q['lr'] - lr) < 0.01 * abs(lr) and q['n'] == 50 and q['err'] < 1 and not q['why'], f'หลังคาหลายผืน: น้ำหนักจรเท่าวิธีเดิม มีลม 16 กลุ่ม {q} {lr}'); pg.screenshot(path=str(SHOTS / 'roof_gen.png'))
    pg.select_option('#an-comp', 'LD'); w = pg.evaluate("S.model.loads.patterns.find(p=>p.kind==='wind').id"); pg.select_option('#an-combo', '=' + w); pg.wait_for_timeout(300); pg.evaluate("document.querySelector('.an-work').scrollIntoView()"); pg.wait_for_timeout(200); pg.screenshot(path=str(SHOTS / 'roof_wind.png'))
    pg.evaluate(f"alEdit(m=>LoadEdit.dropPattern(m,'{w}'))"); pg.wait_for_timeout(900); chk(pg.evaluate("AN.out.model.R.names.length") == 47 and pg.evaluate("S.model.loads.wind.zones.length") == 15, 'หลังคาหลายผืน: ลบลมหนึ่งกลุ่ม กลุ่มอื่นยังอยู่'); chk(not errs, f'หลังคาหลายผืน: ไม่มี error {errs[:3]}'); ctx.close()


def test_custom(br):
    ctx, pg, errs = open_page(br, 1440, 1100); go(pg)
    chk(pg.is_disabled('[data-am=model]'), 'ไม่มีโมเดล: เปิดที่กำหนดเอง')
    for k in ['frame', 'truss', 'beam']:
        pg.click(f'[data-pk={k}]'); pg.wait_for_timeout(250); chk(pg.locator('.an-kpis').count() == 1 and ink(pg) > 500, f'แบบสำเร็จ {k} คำนวณได้'); pg.evaluate("window.scrollTo(0,0)"); pg.screenshot(path=str(SHOTS / f'custom_{k}.png'))
    keys = pg.evaluate('FramePreset.presets.beam.fields.map(f=>f[0])')
    pg.fill(f'[data-p={keys[0]}]', '4,5,4'); pg.keyboard.press('Tab'); pg.wait_for_timeout(250); chk(pg.evaluate('AN.c.def.frames.length') == 3, 'แก้ช่วงคานแล้วสร้างใหม่ 3 ช่วง')
    pg.fill(f'[data-p={keys[0]}]', '0'); pg.keyboard.press('Tab'); pg.wait_for_timeout(250); chk('กรอกไม่ครบ' in pg.inner_text('#an-body'), 'ช่วงศูนย์: บอกว่ากรอกไม่ครบ')
    pg.fill(f'[data-p={keys[0]}]', '6'); pg.keyboard.press('Tab'); pg.wait_for_timeout(250)
    chk(pg.evaluate("(()=>{const R=anCustom().R,d=R.drift('z');return d.d>1e-4&&Math.abs(d.x-3)<0.3})()"), 'คานช่วงเดียว เคลื่อนที่มากสุดกลางช่วง ไม่ใช่ศูนย์')
    # คานช่วงเดียว: โมเมนต์กลางช่วง = wL²/8
    r = pg.evaluate("(()=>{const o=anCustom(),id=o.b.model.frames[0].id,c=o.R.cases[0],a=o.b.model.selfw;return {M:o.R.diagram(id,c,'M3').reduce((m,p)=>Math.max(m,p.v),0),W:-o.R.balance[c].applied[2]}})()"); chk(abs(r['M'] - r['W'] * 6 / 8) < 0.01 * r['M'], f"คานช่วงเดียว โมเมนต์ {r['M']:.1f} = WL/8 {r['W']*6/8:.1f}")
    pg.click('details[data-k=tables]>summary'); pg.click('details[data-k=loads]>summary'); n = pg.evaluate('AN.c.def.loads.length'); m0 = pg.inner_text('.an-kpis b >> nth=0')
    pg.click('[data-add=loads]'); pg.wait_for_timeout(200); chk(pg.evaluate('AN.c.def.loads.length') == n + 1 and pg.is_visible('[data-add=loads]'), 'เพิ่มแถวน้ำหนัก ตารางยังเปิดอยู่'); chk(pg.inner_text('.an-kpis b >> nth=0') != m0, 'เพิ่มน้ำหนักแล้วผลเปลี่ยน')
    pg.screenshot(path=str(SHOTS / 'custom_tables.png'), full_page=True)
    ed = pg.evaluate('AN.c.edited'); pg.evaluate("['mats','cases','combos'].forEach(k=>document.querySelector(`details[data-k=${k}]`).open=true)"); pg.click('[data-add=mats]'); pg.wait_for_timeout(200); pg.fill('[data-e="mats|0|E"]', '100000'); pg.press('[data-e="mats|0|E"]', 'Tab'); pg.wait_for_timeout(250); pg.evaluate("document.querySelector('details[data-k=secs]').open=true"); d0 = pg.evaluate("anCustom().R.drift('z').d"); pg.select_option('[data-e="secs|0|mat"]', 'MAT1'); pg.wait_for_timeout(300); chk(pg.evaluate("anCustom().R.drift('z').d") > d0 * 1.5, 'กำหนดเอง: E ของวัสดุมีผล')
    pg.fill('[data-e="combos|0|x"]', '1.4 DL + 1.7 LL'); pg.press('[data-e="combos|0|x"]', 'Tab'); pg.wait_for_timeout(300); chk('1.4 DL' in pg.input_value('[data-e="combos|0|x"]') and pg.evaluate('anCustom().b.combos.D.LL') == 1.7, 'กำหนดเอง: แก้ชุดผสม'); pg.screenshot(path=str(SHOTS / 'custom_define.png'), full_page=True); chk(wide(pg) <= 1, 'กำหนดเอง: ไม่ล้นจอ')
    pg.click(f'[data-del="loads|{n}"]'); pg.wait_for_timeout(200); chk(pg.evaluate('AN.c.def.loads.length') == n, 'ลบแถวได้')
    pg.evaluate("AN.c.def.sups=[];anSave();renderAnalysis()"); chk('ยังคำนวณไม่ได้' in pg.inner_text('#an-res'), 'ไม่มีจุดรองรับ: บอกว่าคำนวณไม่ได้')
    pg.evaluate("AN.c.def.name='<img src=x onerror=window.__x=1>';AN.c.def.joints[0].id='<img src=x onerror=window.__x=1>';renderAnalysis()"); pg.wait_for_timeout(200); chk(not pg.evaluate('window.__x'), 'ชื่อแปลก ๆ ไม่ถูกรันเป็นโค้ด')
    chk(not errs, 'กำหนดเอง: ไม่มี error ในหน้า ' + '; '.join(errs)[:200]); ctx.close()


def gm(pg, k, v):
    pg.fill(f'[data-gm={k}]', v); pg.press(f'[data-gm={k}]', 'Tab'); pg.wait_for_timeout(120)


def test_grid(br):
    """กำหนดเอง · อาคาร 3 มิติจากกริด: กรอก สร้าง วิเคราะห์ ออกแบบต่อ · แบบ 2 มิติยังอยู่"""
    ctx, pg, errs = open_page(br, 1440, 1000); go(pg); chk(pg.locator('[data-pk]').count() == 4, 'กริด: แบบ 2 มิติครบ 3 แบบ และอาคาร 3 มิติ')
    pg.click('[data-pk=beam]'); pg.wait_for_timeout(200); d0 = pg.evaluate('JSON.stringify(AN.c)'); pg.click('[data-pk=grid]'); pg.wait_for_timeout(200)
    chk(pg.is_disabled('#gm-go') and 'กำลังอัดคอนกรีต: ยังไม่ได้กรอก' in pg.inner_text('.gm-err'), 'กริด: ไม่เดากำลังคอนกรีต'); pg.screenshot(path=str(SHOTS / 'grid_empty.png'))
    pg.focus('[data-gm=fc]'); pg.keyboard.type('240'); pg.keyboard.press('Tab'); pg.wait_for_timeout(150); chk(pg.evaluate("document.activeElement.dataset.gm") == 'specimen', 'กริด: กด Tab กรอกต่อได้')
    for k, v in [('name', 'อาคารลอง'), ('x', '2@4, 5'), ('y', '4, 3.5'), ('sdl', '120'), ('ll', '200'), ('rsdl', '80'), ('rll', '100')]: gm(pg, k, v)
    chk(pg.locator('.gm-pics svg').count() == 2 and not pg.is_disabled('#gm-go'), 'กริด: กรอกครบ มีภาพและสร้างได้'); pg.screenshot(path=str(SHOTS / 'grid_form.png'), full_page=True)
    pg.click('#gm-go'); pg.wait_for_selector('.an-kpis', timeout=20000); pg.wait_for_timeout(400); chk(pg.evaluate("anMode()==='model'&&S.modelName") == 'อาคารลอง.bm.json' and ink(pg) > 2000, 'กริด: สร้างแล้ววิเคราะห์ทันที')
    chk(abs(pg.evaluate("AN.out.model.R.balance.LL.applied[2]")) == 97.5 * 300, 'กริด: น้ำหนักจรครบ'); pg.evaluate("window.scrollTo(0,0)"); pg.screenshot(path=str(SHOTS / 'grid_model.png'))
    pg.evaluate("document.querySelector('.nav-tab[data-tab=design]').click()"); pg.wait_for_timeout(1500)
    if pg.evaluate("!!document.querySelector('[data-dmode=model]')"): pg.evaluate("document.querySelector('[data-dmode=model]').click()"); pg.wait_for_timeout(1500)
    n = pg.evaluate("[Object.keys(S.dsgOut||{}).length,Object.keys(S.dsgCol||{}).length]"); chk(n[0] > 30 and n[1] > 10 and 'แรงจากแท็บวิเคราะห์ในเว็บ' in pg.inner_text('#dsg-body'), f'กริด: ออกแบบคานและเสาต่อได้ {n}'); pg.screenshot(path=str(SHOTS / 'grid_design.png'))
    for t in ['view3d', 'boq']:
        if pg.locator(f'.nav-tab[data-tab={t}]').count(): pg.evaluate(f"document.querySelector('.nav-tab[data-tab={t}]').click()"); pg.wait_for_timeout(700); pg.screenshot(path=str(SHOTS / f'grid_tab_{t}.png'))
    go(pg); pg.click('[data-am=custom]'); pg.wait_for_timeout(200); pg.click('#gm-go'); pg.wait_for_selector('.ui-dlg [type=submit]'); pg.keyboard.press('Escape'); pg.wait_for_timeout(200); chk(pg.evaluate('S.modelName') == 'อาคารลอง.bm.json', 'กริด: ถามก่อนเปิดแทน')
    pg.click('#gm-go'); pg.click('.ui-dlg [type=submit]'); pg.wait_for_timeout(1200); chk(pg.evaluate('S.modelName') == 'อาคารลอง (2).bm.json', 'กริด: ชื่อไม่ซ้ำของเดิม')
    pg.click('[data-am=custom]'); pg.wait_for_timeout(200); pg.click('[data-pk=beam]'); pg.wait_for_timeout(300); chk(pg.evaluate('JSON.stringify(AN.c)') == d0 and pg.locator('.an-kpis').count() == 1, 'กริด: กลับไปคาน 2 มิติ งานเดิมอยู่')
    pg.click('[data-pk=truss]'); pg.wait_for_timeout(300); chk(pg.evaluate('AN.c.k') == 'truss' and ink(pg) > 500, 'กริด: สลับแบบ 2 มิติได้')
    chk(not errs, f'กริด: ไม่มี error {errs[:3]}'); ctx.close()
    for name, w, h in [('ipad_land', 1180, 820), ('ipad_port', 820, 1180), ('phone', 390, 844)]:
        ctx, pg, errs = open_page(br, w, h); go(pg); pg.click('[data-pk=grid]'); pg.wait_for_timeout(200)
        for k, v in [('fc', '240'), ('sdl', '120'), ('ll', '200'), ('rsdl', '80'), ('rll', '100')]: gm(pg, k, v)
        chk(wide(pg) <= 1, f'{name}: กริด ไม่ล้นจอ ({wide(pg)})'); pg.evaluate("window.scrollTo(0,0)"); pg.screenshot(path=str(SHOTS / f'{name}_grid.png'), full_page=True)
        pg.click('#gm-go'); pg.wait_for_selector('.an-kpis', timeout=20000); pg.wait_for_timeout(300); chk(wide(pg) <= 1 and not errs, f'{name}: สร้างแล้วไม่ล้นจอ ไม่มี error {errs[:3]}'); ctx.close()


def tapn(pg, i, touch=False):   # แตะจุดในภาพ (หน้าจอเลื่อนให้เห็นก่อน)
    pg.evaluate("document.querySelector('#an-cv').scrollIntoView({block:'center'})"); pg.wait_for_timeout(120)
    x, y = pg.evaluate("i=>{const v=AN.v,p=v.pr(v.pts.find(o=>o.id===i).p),b=v.cv.getBoundingClientRect();return [b.left+p[0],b.top+p[1]]}", i); (pg.touchscreen.tap if touch else pg.mouse.click)(x, y); pg.wait_for_timeout(120)


def taps(pg, sel, by='lines'):   # แตะกลางชิ้น / กลางแผ่น
    pg.evaluate("document.querySelector('#an-cv').scrollIntoView({block:'center'})"); pg.wait_for_timeout(120)
    x, y = pg.evaluate("([i,k])=>{const v=AN.v,o=v[k].find(o=>o.id===i),q=k==='lines'?o.a.map((a,j)=>a+(o.b[j]-a)*.37):[0,1,2].map(j=>o.P.reduce((t,p)=>t+p[j],0)/o.P.length),p=v.pr(q),b=v.cv.getBoundingClientRect();return [b.left+p[0],b.top+p[1]]}", [sel, by]); pg.mouse.click(x, y); pg.wait_for_timeout(120)


def gef(pg, k, v):
    pg.fill(f'#an-side [data-ge={k}]', v)


def gb(pg, k):
    pg.click(f'#an-side [data-gb^={k}]'); pg.wait_for_timeout(500)


def build(pg):
    go(pg); pg.click('[data-pk=grid]'); pg.wait_for_timeout(200)
    for k, v in [('fc', '240'), ('sdl', '120'), ('ll', '200'), ('rsdl', '80'), ('rll', '100')]: gm(pg, k, v)
    pg.click('#gm-go'); pg.wait_for_selector('#ge-on', timeout=20000); pg.wait_for_timeout(400)


def test_edit(br):
    """แก้โครงสร้างบนภาพ: เพิ่ม ลบ เปลี่ยนขนาด พื้น จุดรองรับ เลิกทำ เปิดใหม่ · โมเดลที่อ่านจากแบบแก้รูปทรงไม่ได้"""
    ctx, pg, errs = open_page(br, 1440, 1000); build(pg); LL = "AN.out.model.R.balance.LL.applied[2]"; n0 = pg.evaluate('S.model.members.length'); ll0 = pg.evaluate(LL)
    pg.click('#ge-on'); pg.wait_for_timeout(300); chk('แตะจุดสองจุด' in pg.inner_text('#an-side') and pg.evaluate('AN.v.pts.length') == 48, 'แก้: เปิดโหมด เห็นวิธีใช้และจุด'); pg.screenshot(path=str(SHOTS / 'edit_start.png'))
    taps(pg, 'B-2F-A-1'); chk(pg.evaluate('[...GE.pick].join()') == 'B-2F-A-1', 'แก้: แตะคานในภาพ 3 มิติ'); gb(pg, 'floor'); chk(pg.evaluate('GE.pick.size') == 17, 'แก้: เลือกทั้งชั้น')
    gef(pg, 'h', '0.5'); gb(pg, 'size'); chk(pg.evaluate("S.model.members.filter(x=>x.section==='RC-20x50').length") == 17, 'แก้: เปลี่ยนขนาดทั้งชั้น'); pg.evaluate("document.querySelector('#an-side').scrollIntoView({block:'center'})"); pg.screenshot(path=str(SHOTS / 'edit_size.png'))
    pg.select_option('#ge-lv', '2F'); pg.wait_for_timeout(300); taps(pg, 'B-2F-A-1'); gef(pg, 'at', '2'); gb(pg, 'split'); a = pg.evaluate('GE.nodes[0]'); chk(a.startswith('N-U'), 'แก้: เพิ่มจุดกลางคาน')
    taps(pg, 'B-2F-B-1'); gef(pg, 'at', '2'); gb(pg, 'split'); b = pg.evaluate('GE.nodes[0]'); tapn(pg, a); chk('เพิ่มคาน' in pg.inner_text('#an-side') and pg.evaluate('GE.nodes.length') == 2, 'แก้: เลือกสองจุด'); gef(pg, 'b', '0.15'); gef(pg, 'h', '0.3'); gb(pg, 'add')
    chk(pg.evaluate('S.model.members.length') == n0 + 1 and abs(pg.evaluate(LL) - ll0) < 0.1 and pg.evaluate("AN.out.model.b.model.loads.some(l=>l.frame==='B-U1'&&l.case==='LL')"), 'แก้: เพิ่มคานซอย รับน้ำหนักพื้น น้ำหนักรวมเท่าเดิม')
    pg.evaluate("geClear();geShow();geSide()"); taps(pg, 'P-2F-3B', 'areas'); chk(pg.evaluate('[...GE.slabs].join()') == 'P-2F-3B' and pg.input_value('#an-side [data-ge=ll]') == '200', 'แก้: แตะพื้น เห็นค่าเดิม'); pg.evaluate("document.querySelector('.an-work').scrollIntoView()"); pg.screenshot(path=str(SHOTS / 'edit_plan.png'))
    gef(pg, 'll', '300'); gb(pg, 'slab'); chk(abs(pg.evaluate(LL) - ll0) == 1600, 'แก้: น้ำหนักจรเฉพาะแผ่น'); gb(pg, 'delslab'); chk(abs(pg.evaluate(LL) - ll0 - 3200) < 0.1 and pg.evaluate("!S.model.slabs.some(s=>s.id==='P-2F-3B')"), 'แก้: ลบพื้น')
    tapn(pg, 'N-3B-2F'); tapn(pg, 'N-4C-2F'); gef(pg, 't', '0.1'); gb(pg, 'addslab'); chk('P-U1' not in pg.evaluate('S.model.slabs.map(s=>s.id).join()'), 'แก้: พื้นใหม่ต้องกรอกน้ำหนักก่อน'); gef(pg, 'sdl', '0'); gef(pg, 'll', '200'); gb(pg, 'addslab'); chk(abs(pg.evaluate(LL) - ll0) < 0.1 and pg.evaluate('[...GE.slabs].join()') == 'P-U1', 'แก้: เพิ่มพื้นจากมุมตรงข้าม')
    pg.select_option('#ge-lv', 'FOOT'); pg.wait_for_timeout(300); tapn(pg, 'N-1A-FOOT'); pg.select_option('#ge-sup', 'pinned'); pg.wait_for_timeout(500); chk(pg.evaluate("S.model.supports.find(s=>s.node==='N-1A-FOOT').fixity") == 'pinned', 'แก้: จุดรองรับ')
    pg.select_option('#ge-sup', ''); pg.wait_for_timeout(500); chk(pg.evaluate("!S.model.supports.some(s=>s.node==='N-1A-FOOT')"), 'แก้: เอาจุดรองรับออก'); pg.click('#ge-undo'); pg.wait_for_timeout(500); chk(pg.evaluate("S.model.supports.some(s=>s.node==='N-1A-FOOT')"), 'แก้: เลิกทำ')
    pg.select_option('#ge-lv', ''); pg.wait_for_timeout(300); k = pg.evaluate('S.model.members.length'); pg.evaluate("GE.nodes=[];GE.pick=new Set(S.model.members.filter(x=>x.type==='column'&&x.level==='2F').map(x=>x.id));geShow();geSide()"); gb(pg, 'del'); chk(pg.evaluate('S.model.members.length') == k and 'ไม่ต่อถึงฐานราก' in pg.inner_text('#toast'), 'แก้: ไม่ให้ลบจนอาคารลอย')
    pg.evaluate("GE.pick=new Set(['C-2B-GL','C-2B-2F']);geShow();geSide()"); gb(pg, 'del'); chk(pg.evaluate('S.model.supports.length') == 11 and not pg.locator('.ui-dlg[open]').count(), 'แก้: ลบเสากลางถึงฐาน')
    cur = pg.evaluate('JSON.stringify([S.model.members,S.model.nodes,S.model.slabs,S.model.supports].map(A=>A.map(x=>JSON.stringify(x)).sort()))'); fz = pg.evaluate(LL); pg.click('#ge-on'); pg.wait_for_timeout(400); chk(pg.evaluate('AN.comp') == 'M3' and not pg.evaluate('AN.v.pts'), 'แก้: ออกจากโหมด'); pg.wait_for_timeout(500)
    pg.evaluate('([j,n]) => loadModel(j,n)', pg.evaluate('[S.modelJson,S.modelName]')); pg.wait_for_timeout(500); go(pg); chk(pg.evaluate('JSON.stringify([S.model.members,S.model.nodes,S.model.slabs,S.model.supports].map(A=>A.map(x=>JSON.stringify(x)).sort()))') == cur and pg.evaluate(LL) == fz, 'แก้: เปิดใหม่ ที่แก้ไว้ยังอยู่')
    pg.evaluate("document.querySelector('.nav-tab[data-tab=design]').click()"); pg.wait_for_timeout(1500); chk(pg.evaluate("!!(S.dsgOut||{})['B-U1']||Object.keys(S.dsgOut||{}).length>40"), 'แก้: ไปหน้าออกแบบต่อได้')
    go(pg); pg.evaluate("setTheme('dark')"); pg.click('#ge-on'); pg.wait_for_timeout(300); pg.evaluate("document.querySelector('.an-work').scrollIntoView()"); pg.wait_for_timeout(200); pg.screenshot(path=str(SHOTS / 'edit_dark.png'))
    pg.evaluate('([m, n]) => loadModel(m, n)', [T12, 't12.bm.json']); pg.wait_for_timeout(500); go(pg); chk(pg.locator('#ge-on').count() == 0 and not pg.evaluate('AN.v.pts'), 'แก้: โมเดลที่อ่านจากแบบ ไม่มีปุ่มแก้โครงสร้าง')
    chk(not errs, f'แก้: ไม่มี error {errs[:3]}'); ctx.close()
    for name, w, h in [('ipad_land', 1180, 820), ('ipad_port', 820, 1180), ('phone', 390, 844)]:
        ctx, pg, errs = open_page(br, w, h); build(pg); pg.click('#ge-on'); pg.wait_for_timeout(300); pg.select_option('#ge-lv', '2F'); pg.wait_for_timeout(300); tapn(pg, 'N-1A-2F'); tapn(pg, 'N-2B-2F'); pg.wait_for_timeout(2700); b = pg.evaluate("(()=>{const b=document.querySelector('#an-side input').getBoundingClientRect();return [b.top,innerHeight]})()"); chk(0 < b[0] < b[1], f'{name}: แผงแก้อยู่ในจอโดยไม่ต้องเลื่อน {b}')
        chk('เพิ่มพื้นสี่เหลี่ยม' in pg.inner_text('#an-side') and wide(pg) <= 1 and not errs, f'{name}: แตะจุดได้ ไม่ล้นจอ {wide(pg)} {errs[:3]}'); pg.screenshot(path=str(SHOTS / f'{name}_edit.png')); ctx.close()


def test_wall(br):
    """ผนังและลมของอาคารที่สร้างในเว็บ: กรอกตอนสร้าง · แผงผนังและลม · ผนังบนคานที่แตะ · แก้โครงสร้างแล้วลมคิดใหม่"""
    ctx, pg, errs = open_page(br, 1440, 1000); go(pg); pg.click('[data-pk=grid]'); pg.wait_for_timeout(700)
    for k, v in [('x', '3@5'), ('y', '2@5'), ('fc', '240'), ('sdl', '100'), ('ll', '200'), ('rsdl', '50'), ('rll', '100')]: gm(pg, k, v)
    def gs(k, v): pg.select_option(f'[data-gm={k}]', v); pg.wait_for_timeout(200)
    gs('wall', 'other'); chk('น้ำหนักผนัง: ยังไม่ได้กรอก' in pg.inner_text('.gm-err'), 'ผนัง: ไม่เดาน้ำหนักชนิดที่คลังไม่มี'); gs('wall', 'brick_half'); chk('ความหนาผนัง: ยังไม่ได้กรอก' in pg.inner_text('.gm-err') and 'ผิวผนัง' in pg.inner_text('.gm-err'), 'ผนัง: ไม่เดาความหนาและผิว'); gm(pg, 'wallt', '0.1'); gs('wfin', 'pp2'); gs('V50', '27'); chk('สภาพภูมิประเทศ' in pg.inner_text('.gm-err') and pg.is_disabled('#gm-go'), 'ลม: ไม่เดาค่าที่ต้องเลือก')
    gs('V50', '25'); chk(pg.locator('[data-gm=terrain]').count() == 0, 'ลม: V50 25 ใช้ภูมิประเทศ A เอง'); gs('Iw', '1'); gs('cpi', '2'); chk('50,445' in pg.inner_text('.an-edit'), 'ผนัง: น้ำหนักรวมก่อนสร้าง'); pg.evaluate("window.scrollTo(0,0)"); pg.screenshot(path=str(SHOTS / 'wall_form.png'), full_page=True)
    pg.click('#gm-go'); pg.wait_for_selector('#ge-on', timeout=20000); pg.wait_for_timeout(500); NW = "S.model.loads.patterns.filter(p=>p.kind==='wind').length"; chk(pg.evaluate(NW) == 16 and abs(pg.evaluate("AN.out.model.R.balance.WYA1N.applied[1]") + 5749.7) < 1 or abs(pg.evaluate("AN.out.model.R.balance.WYA1N.applied[1]") - 5749.7) < 1, 'ลม: สร้างพร้อมอาคาร แรงรวมถูก')
    pg.evaluate("AL.open=true;AL.tab='gen';renderAnalysis()"); pg.wait_for_timeout(500); t = pg.inner_text('.an-set'); chk('ผนังรอบอาคาร' in t and '10 จาก 10' in t and 'มีลมแล้ว' in t, 'แผง: เห็นผนังและลมที่ใส่ไว้'); pg.screenshot(path=str(SHOTS / 'wall_panel.png'), full_page=True)
    WS = "(S.model.walls||[]).length"; pg.click('#bl-off'); pg.wait_for_timeout(500); chk(pg.evaluate(WS) == 0, 'แผง: เอาผนังออก'); pg.select_option('.an-set [data-bl=kind]', 'brick_half'); pg.wait_for_timeout(200); pg.select_option('.an-set [data-bl=at]', 's0'); pg.wait_for_timeout(200); pg.fill('.an-set [data-bl=t]', '0.1'); pg.press('.an-set [data-bl=t]', 'Tab'); pg.select_option('.an-set [data-bl=fin]', 'p1'); pg.wait_for_timeout(200); pg.click('#bl-put'); pg.wait_for_timeout(600)
    chk(pg.evaluate(WS) == 10 and abs(pg.evaluate("S.model.loads.member_loads.find(x=>x.source==='wall').value[0]") - 180 * 3.1) < .01, 'แผง: ใส่ผนังเฉพาะชั้น')
    pg.click('#bl-nowind'); pg.wait_for_timeout(600); chk(pg.evaluate(NW) == 0, 'แผง: เอาลมออก'); pg.click('#bl-wind'); pg.wait_for_timeout(300); chk(pg.evaluate(NW) in (0, 16), 'แผง: กดคิดลม')
    for k, v in [('V50', '25'), ('Iw', '1'), ('cpi_case', '3')]: pg.select_option(f'.an-set [data-al="gen|{k}"]', v); pg.wait_for_timeout(150)
    pg.click('#bl-wind'); pg.wait_for_timeout(900); chk(pg.evaluate(NW) == 16 and pg.evaluate("S.model.loads.wind.input.cpi_case") == 3, 'แผง: คิดลมใหม่ตามค่าที่เลือก')
    pg.evaluate("AL.open=false;renderAnalysis();anPick('B-2F-B-1')"); pg.wait_for_timeout(400); chk('ผนังบนคานนี้' in pg.inner_text('#an-side') and pg.get_attribute('#an-side [data-bl=h]', 'placeholder') == '2.80', 'คาน: เห็นความสูงถึงท้องคาน'); pg.click('#bl-side-put'); pg.wait_for_timeout(600); chk(pg.evaluate("+(w=>w.top-w.bottom)(BuildWall.of(S.model,'B-2F-B-1')).toFixed(3)") == 2.8, 'คาน: ใส่ผนังภายใน'); pg.evaluate("document.querySelector('.an-work').scrollIntoView()"); pg.screenshot(path=str(SHOTS / 'wall_side.png'))
    pg.evaluate("anPick('C-1A-2F')"); pg.wait_for_timeout(300); chk('ผนังบนคาน' not in pg.inner_text('#an-side') and 'และลม (รวม กก.)' in pg.inner_text('#an-side'), 'เสา: ไม่มีช่องผนัง เห็นแรงลมรวม')
    pg.click('#ge-on'); pg.wait_for_timeout(300); pg.evaluate("GE.pick=new Set(GridEdit.like(S.model,'B-2F-A-1','floor'));geShow();geSide()"); chk('ผนังบนคาน 17 ตัว' in pg.inner_text('#an-side'), 'แก้โครงสร้าง: ใส่ผนังหลายคาน'); gef(pg, 'h', '0.6'); gb(pg, 'size'); chk(abs(pg.evaluate("(w=>w.top-w.bottom)(BuildWall.of(S.model,'GB-GL-A-1'))") - 2.9) < 1e-6 and pg.evaluate(NW) == 16, 'แก้โครงสร้าง: ผนังเตี้ยลงตามคานที่ลึกขึ้น')
    pg.click('#ge-undo'); pg.wait_for_timeout(500); chk(abs(pg.evaluate("(w=>w.top-w.bottom)(BuildWall.of(S.model,'GB-GL-A-1'))") - 3.1) < 1e-6, 'แก้โครงสร้าง: เลิกทำได้'); pg.click('#ge-on'); pg.wait_for_timeout(300)
    cur = pg.evaluate("JSON.stringify([S.model.loads.member_loads.map(x=>JSON.stringify(x)).sort(),S.model.loads.wind])"); pg.evaluate('([j,n]) => loadModel(j,n)', pg.evaluate('[S.modelJson,S.modelName]')); pg.wait_for_timeout(500); go(pg); chk(pg.evaluate("JSON.stringify([S.model.loads.member_loads.map(x=>JSON.stringify(x)).sort(),S.model.loads.wind])") == cur, 'ผนังและลม: เปิดใหม่ค่าเดิม')
    pg.evaluate("document.querySelector('.nav-tab[data-tab=design]').click()"); pg.wait_for_timeout(1800); chk(pg.evaluate("Object.keys(S.dsgOut||{}).length") > 30, 'ผนังและลม: ไปหน้าออกแบบต่อได้')
    go(pg); pg.evaluate("setTheme('dark');AL.open=true;AL.tab='gen';renderAnalysis();window.scrollTo(0,0)"); pg.wait_for_timeout(400); pg.screenshot(path=str(SHOTS / 'wall_dark.png'), full_page=True)
    chk(not errs, f'ผนังและลม: ไม่มี error {errs[:3]}'); ctx.close()
    for name, w, h in [('ipad_land', 1180, 820), ('ipad_port', 820, 1180), ('phone', 390, 844)]:
        ctx, pg, errs = open_page(br, w, h); build(pg); pg.evaluate("AL.open=true;AL.tab='gen';renderAnalysis()"); pg.wait_for_timeout(700); chk(wide(pg) <= 1 and pg.locator('#bl-put').count() == 1, f'{name}: แผงผนังและลม ไม่ล้นจอ {wide(pg)}'); pg.evaluate("document.querySelector('.an-set').scrollIntoView()"); pg.screenshot(path=str(SHOTS / f'{name}_wall.png'))
        pg.evaluate("AL.open=false;renderAnalysis();anPick('B-2F-B-1')"); pg.wait_for_timeout(300); pg.evaluate("document.querySelector('.bl-side').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200); pg.screenshot(path=str(SHOTS / f'{name}_wall_side.png')); chk(wide(pg) <= 1 and not errs, f'{name}: แผงข้าง ไม่ล้นจอ {errs[:3]}'); ctx.close()


def ft(pg, k, v):
    if pg.locator(f'select[data-ft={k}]').count(): pg.select_option(f'[data-ft={k}]', v)
    else: pg.fill(f'[data-ft={k}]', v); pg.press(f'[data-ft={k}]', 'Tab')
    pg.wait_for_timeout(150)


def rf(pg, k, v):   # ช่องกรอกหลังคาเหล็ก
    if pg.evaluate("k=>document.querySelector(`[data-rf=${k}]`).tagName", k) == 'SELECT': pg.select_option(f'[data-rf={k}]', v)
    else: pg.fill(f'[data-rf={k}]', v); pg.press(f'[data-rf={k}]', 'Tab')
    pg.wait_for_timeout(200)


def test_steelroof(br):
    """หลังคาเหล็กของอาคารที่สร้างในเว็บ: ใส่ตอนสร้าง เปลี่ยนเป็นโครงถัก ลมคิดตาม แก้โครงสร้าง เลิกทำ เปิดซ้ำ และตรวจเหล็กในหน้าออกแบบ"""
    ctx, pg, errs = open_page(br, 1440, 1000); go(pg); pg.click('[data-pk=grid]'); pg.wait_for_timeout(500)
    for k, v in [('x', '3@4'), ('y', '2@4'), ('h', '3.2'), ('fc', '240')]: gm(pg, k, v)
    for k, v in [('roof', 'steel'), ('wall', 'brick_half'), ('wfin', 'pp2'), ('V50', '25'), ('Iw', '1'), ('cpi', '2')]: pg.select_option(f'[data-gm={k}]', v); pg.wait_for_timeout(200)
    gm(pg, 'wallt', '0.1')
    chk(pg.is_disabled('#gm-go') and 'ความชัน (องศา): ยังไม่ได้กรอก' in pg.inner_text('.gm-err') and 'ความหนาเมทัลชีท' in pg.inner_text('.gm-err'), 'หลังคาเหล็ก: ไม่เดาความชันและความหนาแผ่น')
    rf(pg, 'pitch', '20'); rf(pg, 'ct', '0.4'); chk(not pg.is_disabled('#gm-go') and 'หลังคาเหล็ก' in pg.inner_text('#an-body'), 'หลังคาเหล็ก: กรอกครบสร้างได้'); pg.screenshot(path=str(SHOTS / 'sr_form.png'), full_page=True)
    pg.click('#gm-go'); pg.wait_for_selector('#ge-on', timeout=20000); pg.wait_for_timeout(500); NS = "S.model.members.filter(x=>x.seat).length"; n0 = pg.evaluate(NS); chk(n0 > 80 and abs(pg.evaluate("AN.out.model.R.balance.LR.applied[2]") + 14 * 10 * 50) < 1 and not pg.evaluate("AN.out.model.b.lost.length"), 'หลังคาเหล็ก: ต่อครบ น้ำหนักจรครบ')
    pg.evaluate("window.scrollTo(0,0)"); pg.screenshot(path=str(SHOTS / 'sr_model.png')); w0 = pg.evaluate("JSON.stringify(S.model.loads.wind.derived)"); chk('"slope"' not in w0 and 'จั่ว' in w0, 'หลังคาเหล็ก: ลมคิดตามหลังคาจั่ว')
    pg.evaluate("AL.open=true;AL.tab='roof';renderAnalysis()"); pg.wait_for_timeout(400); chk(pg.input_value('[data-rf=pitch]') == '20' and 'เหล็กรวม' in pg.inner_text('.an-set'), 'หลังคาเหล็ก: เปิดแผงเห็นค่าเดิมและน้ำหนักเหล็ก'); pg.locator('.an-set').screenshot(path=str(SHOTS / 'sr_panel.png'))
    rf(pg, 'pitch', ''); pg.click('#rf-go'); pg.wait_for_timeout(900); chk('ความชัน' in pg.inner_text('#rf-err') and pg.evaluate(NS) == n0, 'หลังคาเหล็ก: กรอกไม่ครบบอกข้อที่ขาด หลังคาเดิมอยู่')
    rf(pg, 'pitch', '25'); rf(pg, 'sys', 'truss'); chk(pg.locator('[data-rf=chord]').count() == 1, 'หลังคาเหล็ก: เลือกโครงถักแล้วช่องเปลี่ยน'); pg.click('#rf-go'); pg.wait_for_function("S.model.members.some(x=>x.type==='truss_web')", timeout=20000); pg.wait_for_timeout(700)
    chk(pg.evaluate("JSON.stringify(S.model.loads.wind.derived)") != w0 and not pg.evaluate("AN.out.model.b.lost.length"), 'หลังคาเหล็ก: เปลี่ยนเป็นโครงถัก ลมคิดใหม่ให้'); pg.evaluate("window.scrollTo(0,0)"); pg.wait_for_timeout(2500); pg.screenshot(path=str(SHOTS / 'sr_truss.png')); pg.click('#al-undo'); pg.wait_for_timeout(700); chk(pg.evaluate(NS) == n0, 'หลังคาเหล็ก: เลิกทำได้')
    cur = pg.evaluate('JSON.stringify([S.model.roofs,S.model.members.length])'); pg.evaluate('([j,n]) => loadModel(j,n)', pg.evaluate('[S.modelJson,S.modelName]')); pg.wait_for_timeout(500); go(pg); chk(pg.evaluate('JSON.stringify([S.model.roofs,S.model.members.length])') == cur, 'หลังคาเหล็ก: เปิดโมเดลซ้ำยังอยู่')
    pg.evaluate("AL.open=false;renderAnalysis()"); pg.click('#ge-on'); pg.wait_for_timeout(300); chk(not pg.evaluate("AN.v.pts.some(p=>p.id.startsWith('SR-'))"), 'หลังคาเหล็ก: จุดของหลังคาไม่ปนในโหมดแก้')
    pg.evaluate("gePick(S.model.members.find(x=>x.type==='rafter').id,'line')"); pg.wait_for_timeout(200); chk(pg.locator('#rf-open').count() == 1 and pg.locator('#an-side [data-gb=del]').count() == 0, 'หลังคาเหล็ก: แตะชิ้นหลังคา พาไปแผงหลังคา')
    pg.evaluate("geClear();gePick('B-RF-A-1','line')"); gef(pg, 'h', '0.5'); gb(pg, 'size'); chk(pg.evaluate(NS) == n0 and pg.evaluate("S.model.loads.area_loads.some(a=>a.targets.includes('R1'))"), 'หลังคาเหล็ก: แก้คานแล้วหลังคาและน้ำหนักยังอยู่'); pg.click('#ge-on'); pg.wait_for_timeout(300)
    pg.evaluate("AL.open=true;AL.tab='roof';renderAnalysis()"); pg.wait_for_timeout(300); pg.click('#rf-dsg'); pg.wait_for_timeout(2500); t = pg.inner_text('#dsg-body'); chk('ตรวจ 101/101 ชิ้น' in t and 'แรงจากแท็บวิเคราะห์ในเว็บ' in t, 'หลังคาเหล็ก: หน้าออกแบบตรวจเหล็กได้'); pg.screenshot(path=str(SHOTS / 'sr_design.png'))
    pg.evaluate("document.querySelector('.nav-tab[data-tab=model]').click()"); pg.wait_for_timeout(1500); pg.screenshot(path=str(SHOTS / 'sr_3d.png'))
    go(pg); pg.evaluate("setTheme('dark');AL.open=true;AL.tab='roof';renderAnalysis()"); pg.wait_for_timeout(300); pg.locator('.an-set').screenshot(path=str(SHOTS / 'sr_dark.png')); pg.click('#rf-off'); pg.wait_for_timeout(700); chk(pg.evaluate(NS) == 0 and pg.evaluate("!S.model.roofs && !S.model.loads.patterns.some(p=>p.kind==='roof_live')"), 'หลังคาเหล็ก: เอาออกได้')
    chk(not errs, f'หลังคาเหล็ก: ไม่มี error {errs[:3]}'); ctx.close()
    for name, w, h in [('ipad_land', 1180, 820), ('ipad_port', 820, 1180), ('phone', 390, 844)]:
        ctx, pg, errs = open_page(br, w, h); go(pg); pg.click('[data-pk=grid]'); pg.wait_for_timeout(500); gm(pg, 'fc', '240'); gm(pg, 'h', '3.2'); pg.select_option('[data-gm=roof]', 'steel'); pg.wait_for_timeout(200); rf(pg, 'pitch', '20'); rf(pg, 'ct', '0.4'); chk(wide(pg) <= 1, f'{name}: หลังคาเหล็ก ฟอร์มไม่ล้นจอ')
        pg.click('#gm-go'); pg.wait_for_selector('#ge-on', timeout=20000); pg.evaluate("AL.open=true;AL.tab='roof';renderAnalysis()"); pg.wait_for_timeout(400); chk(wide(pg) <= 1 and not errs, f'{name}: หลังคาเหล็ก แผงไม่ล้นจอ ไม่มี error {errs[:3]}'); pg.locator('.an-set').screenshot(path=str(SHOTS / f'{name}_sr.png')); ctx.close()


def test_foot(br):
    """ฐานรากของอาคารที่สร้างในเว็บ: ฐานแผ่ ฐานเข็ม แก้ขนาด เลือกแบบรายจุด เปิดซ้ำ และต่อไปหน้าออกแบบ"""
    ctx, pg, errs = open_page(br, 1440, 1000); go(pg); pg.click('[data-pk=grid]'); pg.wait_for_timeout(500)
    for k, v in [('x', '3@5'), ('y', '2@5'), ('fc', '240'), ('sdl', '100'), ('ll', '200'), ('rsdl', '50'), ('rll', '100')]: gm(pg, k, v)
    for k, v in [('wall', 'brick_half'), ('wfin', 'pp2'), ('V50', '25'), ('Iw', '1'), ('cpi', '2')]: pg.select_option(f'[data-gm={k}]', v); pg.wait_for_timeout(150)
    gm(pg, 'wallt', '0.1')
    pg.click('#gm-go'); pg.wait_for_selector('#ge-on', timeout=20000); pg.wait_for_timeout(500)
    pg.evaluate("AN.tab='react';document.querySelector('details[data-k=tables]')&&(document.querySelector('details[data-k=tables]').open=true);anTables()"); pg.wait_for_timeout(200); pg.evaluate("document.querySelector('#an-foot').click()"); pg.wait_for_timeout(400)
    chk(pg.locator('#ft-go').count() == 1 and pg.input_value('[data-ft=qa]') == '', 'ฐาน: ไปจากตารางแรงลงฐาน และไม่เดากำลังดิน'); chk(pg.evaluate('S.boq.dsg===undefined || !S.boq.dsg.crit.qa'), 'ฐาน: แค่เปิดดูไม่ใส่ค่าให้งาน')
    pg.click('#ft-go'); pg.wait_for_timeout(600); chk('กำลังรับน้ำหนักดิน' in pg.inner_text('body'), 'ฐาน: ไม่กรอกกำลังดินแจ้ง'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    NF = "S.model.supports.filter(s=>s.kind==='spread').length"; ft(pg, 'qa', '10000'); pg.click('#ft-go'); pg.wait_for_function(NF + '===12', timeout=20000); pg.wait_for_timeout(600); t = pg.inner_text('.an-set')
    chk('ฐานราก 12 ฐาน' in t and 'F1' in t and 'ไม่ผ่าน' not in t and pg.locator('.ft-plan rect').count() == 12, 'ฐาน: ฐานแผ่ผ่านทุกฐาน เห็นผัง'); pg.evaluate("document.querySelector('.an-set').scrollIntoView()"); pg.wait_for_timeout(2500); pg.screenshot(path=str(SHOTS / 'foot_spread.png'))
    pg.locator('.an-set').screenshot(path=str(SHOTS / 'foot_panel.png'))
    pg.fill('[data-fz="F1|b"]', '0.6'); pg.press('[data-fz="F1|b"]', 'Tab'); pg.wait_for_timeout(700); chk('ไม่ผ่าน' in pg.inner_text('.an-set') and pg.locator('.ft-plan rect.bad').count() > 0, 'ฐาน: แก้เล็กไป บอกว่าไม่ผ่าน'); pg.click('#al-undo'); pg.wait_for_timeout(700); chk('ไม่ผ่าน' not in pg.inner_text('.an-set'), 'ฐาน: เลิกทำได้')
    cur = pg.evaluate('JSON.stringify(S.model.supports)'); pg.evaluate('([j,n]) => loadModel(j,n)', pg.evaluate('[S.modelJson,S.modelName]')); pg.wait_for_timeout(500); go(pg); chk(pg.evaluate('JSON.stringify(S.model.supports)') == cur, 'ฐาน: เปิดโมเดลซ้ำ ฐานยังอยู่')
    pg.evaluate("AL.open=false;renderAnalysis()"); pg.click('#ge-on'); pg.wait_for_timeout(300); pg.evaluate("GE.nodes=[S.model.supports[0].node];geShow();geSide()"); chk(pg.locator('#ft-mark').count() == 1, 'ฐาน: เลือกแบบฐานรายจุดได้'); pg.select_option('#ft-mark', 'F2'); pg.wait_for_timeout(600); chk(pg.evaluate('S.model.supports[0].mark') == 'F2', 'ฐาน: เปลี่ยนแบบรายจุด'); pg.click('#ge-on'); pg.wait_for_timeout(300)
    pg.evaluate("AL.open=true;AL.tab='foot';renderAnalysis()"); pg.wait_for_timeout(300); pg.evaluate("document.querySelector('#ft-dsg').click()"); pg.wait_for_timeout(2500); r = pg.evaluate("dsgFootList().map(x=>{const r=dsgFootRun(x);return [r.ok,r.need||r.error||'']})"); chk(len(r) == 12 and all(x[0] for x in r), f'ฐาน: หน้าออกแบบได้เหล็กครบ {r[:2]}')
    go(pg); pg.evaluate("AL.open=true;AL.tab='foot';renderAnalysis()"); pg.wait_for_timeout(300); ft(pg, 'kind', 'pile'); pg.click('#ft-go'); pg.wait_for_timeout(500); chk('กำลังเสาเข็ม' in pg.inner_text('body') and pg.evaluate(NF) == 12, 'เข็ม: ไม่กรอกกำลังเข็มแจ้ง'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    for k, v in [('pile', '2'), ('len', '12'), ('cap', '12000')]: ft(pg, k, v)
    pg.click('#ft-go'); pg.wait_for_function("S.model.supports.filter(s=>s.kind==='pile_cap').length===12", timeout=20000); pg.wait_for_timeout(3500); chk('ไม่ผ่าน' not in pg.inner_text('.an-set') and pg.locator('.ft-plan circle').count() == 48, 'เข็ม: ผ่านทุกฐาน เห็นตำแหน่งเข็ม'); pg.locator('.an-set').screenshot(path=str(SHOTS / 'foot_pile.png'))
    r = pg.evaluate("dsgFootList().map(x=>{const r=dsgPileRun(x);return [r.ok,r.need||r.error||'',r.sug||'']})"); chk(len(r) == 12 and all(x[0] and not x[2] for x in r), f'เข็ม: หน้าออกแบบผ่านและขนาดตรงกัน {r[:2]}')
    pg.evaluate("setTheme('dark');renderAnalysis()"); pg.wait_for_timeout(300); pg.locator('.an-set').screenshot(path=str(SHOTS / 'foot_dark.png')); pg.click('#ft-off'); pg.wait_for_timeout(500); chk(pg.evaluate("S.model.supports.every(s=>s.kind==='pin_only')"), 'ฐาน: เอาออกได้')
    chk(not errs, f'ฐาน: ไม่มี error {errs[:3]}'); ctx.close()
    for name, w, h in [('ipad_land', 1180, 820), ('ipad_port', 820, 1180), ('phone', 390, 844)]:
        ctx, pg, errs = open_page(br, w, h); build(pg); pg.evaluate("AL.open=true;AL.tab='foot';renderAnalysis()"); pg.wait_for_timeout(400); ft(pg, 'qa', '10000'); pg.click('#ft-go'); pg.wait_for_function(NF + '>0', timeout=20000); pg.wait_for_timeout(4000)
        pg.evaluate("document.querySelector('.an-set').scrollIntoView()"); pg.wait_for_timeout(200); pg.screenshot(path=str(SHOTS / f'{name}_foot.png')); chk(wide(pg) <= 1 and not errs, f'{name}: หัวข้อฐานราก ไม่ล้นจอ {wide(pg)} {errs[:2]}'); ctx.close()


def test_qty(br):
    """ปริมาณของอาคารที่สร้างในเว็บเข้า BOQ เอง: แก้ขนาด เลิกทำ ฐานราก เหล็กเสริม หลังคาเหล็ก เปิดซ้ำ"""
    Q = "k=>{const r=S.model.quantities.items.find(r=>r.key.startsWith(k));return r?r.qty:0}"; tabto = lambda pg, k: (pg.evaluate("k=>document.querySelector(`.nav-tab[data-tab=${k}]`).click()", k), pg.wait_for_timeout(900))
    ctx, pg, errs = open_page(br, 1440, 1000); build(pg); c0 = pg.evaluate(Q, 'conc_'); t = pg.inner_text('#an-body .bt-box')
    chk(c0 > 10 and 'ยังไม่รวม' in t and 'จุดยังไม่มีขนาด' in t and 'ยังไม่มีเหล็กเสริม' in t, 'ปริมาณ: สร้างแล้วมีปริมาณ บอกส่วนที่ขาด'); b0 = pg.evaluate("JSON.stringify(S.boq)")
    tabto(pg, 'boq'); t = pg.inner_text('#pr1-table'); chk('คอนกรีตโครงสร้าง' in t and 'ไม้แบบ' in t and 'ยังไม่รวม' in pg.inner_text('#page-boq .bt-box'), 'ปริมาณ: ขึ้นใน BOQ'); pg.screenshot(path=str(SHOTS / 'qty_boq.png'))
    tabto(pg, 'qcalc'); t = pg.inner_text('#qc-sum'); chk('รวมตามสูตร' in t and 'ไม่ตรง' not in t, f'ปริมาณ: สูตรรวมตรงกับ BOQ {t[:80]}'); pg.click('#qc-all'); pg.wait_for_timeout(300); pg.screenshot(path=str(SHOTS / 'qty_qcalc.png'))
    tabto(pg, 'project'); chk('ยังไม่ได้ถอดปริมาณ' not in pg.inner_text('#model-check') and 'ตรงกับโมเดล' in pg.inner_text('#model-check'), 'ปริมาณ: หน้าโครงการบอกว่าถอดแล้ว'); pg.locator('#model-check').screenshot(path=str(SHOTS / 'qty_project.png')); tabto(pg, 'plan'); chk(pg.evaluate("JSON.stringify(S.boq)") == b0, 'ปริมาณ: เปิดดูแล้วงานไม่เปลี่ยน')
    go(pg); pg.click('#ge-on'); pg.wait_for_timeout(300); pg.evaluate("geClear();gePick('B-2F-A-1','line')"); gef(pg, 'h', '0.6'); gb(pg, 'size'); c1 = pg.evaluate(Q, 'conc_'); chk(c1 > c0, f'ปริมาณ: คานลึกขึ้น คอนกรีตเพิ่ม {c0} {c1}')
    tabto(pg, 'boq'); chk(pg.evaluate("k=>rows().find(r=>r.key.startsWith(k)).qty", 'conc_') == c1 and pg.evaluate("v=>document.querySelector('#pr1-table tr[data-key^=conc_] [data-qov]').value==String(v)", c1), 'ปริมาณ: ตาราง BOQ เปลี่ยนตาม'); go(pg); pg.evaluate('alUndo()'); pg.wait_for_timeout(500); chk(pg.evaluate(Q, 'conc_') == c0, 'ปริมาณ: เลิกทำแล้วกลับเท่าเดิม')
    pg.evaluate("GE.on&&document.querySelector('#ge-on').click()"); pg.wait_for_timeout(300); pg.click('#an-body .bt-box [data-bt=foot]'); pg.wait_for_timeout(400); chk(pg.locator('#ft-go').count() == 1, 'ปริมาณ: ปุ่มพาไปหาขนาดฐานราก'); ft(pg, 'qa', '10000'); pg.click('#ft-go'); pg.wait_for_function("S.model.supports.every(s=>s.kind==='spread')", timeout=20000); pg.wait_for_timeout(800)
    chk(pg.evaluate(Q, 'excav') > 0 and pg.evaluate(Q, 'lean_conc') > 0 and 'จุดยังไม่มีขนาด' not in pg.inner_text('#an-body .bt-box'), 'ปริมาณ: ใส่ฐานรากแล้วมีงานดินและคอนกรีตหยาบ')
    pg.click('#an-body .bt-box [data-bt=design]'); pg.wait_for_timeout(3000); n0 = pg.evaluate('BuildTakeoff.todo(S.model).bars'); pg.click('#dsg-write'); pg.wait_for_timeout(1500); pg.screenshot(path=str(SHOTS / 'qty_write.png')); ok = pg.locator('.ui-ask .btn.primary, dialog[open] .btn.primary'); ok.count() and ok.first.click(); pg.wait_for_timeout(4000)
    kg = pg.evaluate("S.model.quantities.items.filter(r=>r.group_code==='1.1.9').length"); n1 = pg.evaluate('BuildTakeoff.todo(S.model).bars'); chk(kg > 0 and n1 < n0, f'ปริมาณ: เขียนผลออกแบบแล้วมีเหล็กเสริม {kg} รายการ ขาด {n0} เหลือ {n1}')
    cur = pg.evaluate("JSON.stringify(S.model.quantities.items)"); pg.evaluate('([j,n]) => loadModel(j,n)', pg.evaluate('[S.modelJson,S.modelName]')); pg.wait_for_timeout(2500); chk(pg.evaluate("JSON.stringify(S.model.quantities.items)") == cur, 'ปริมาณ: เปิดโมเดลซ้ำได้เท่าเดิม'); tabto(pg, 'boq'); pg.screenshot(path=str(SHOTS / 'qty_boq_full.png'), full_page=True)
    pg.evaluate("setTheme('dark')"); go(pg); pg.locator('#an-body .bt-box').screenshot(path=str(SHOTS / 'qty_dark.png')); chk(not errs, f'ปริมาณ: ไม่มี error {errs[:3]}'); ctx.close()
    ctx, pg, errs = open_page(br, 1180, 820); go(pg); pg.click('[data-pk=grid]'); pg.wait_for_timeout(300); [gm(pg, k, v) for k, v in [('fc', '240'), ('sdl', '120'), ('ll', '200'), ('rsdl', '80'), ('rll', '100')]]; pg.select_option('[data-gm=slab]', 'precast'); pg.wait_for_timeout(200); pg.click('#gm-go'); pg.wait_for_selector('#ge-on', timeout=20000); pg.wait_for_timeout(400)
    TN = "S.model.quantities.items.find(r=>r.key==='topping').name"; chk('ยังไม่ระบุความหนาคอนกรีตทับหน้า' in pg.inner_text('#an-body .bt-box'), 'พื้นสำเร็จรูป: บอกว่ายังไม่ระบุทับหน้า'); tabto(pg, 'boq'); bx = '#page-boq [data-bttop]'; pg.fill(bx, '0.5'); pg.press(bx, 'Tab'); pg.wait_for_timeout(500); chk('5 ซม.' not in pg.evaluate(TN) and pg.input_value(bx) == '', 'พื้นสำเร็จรูป: หนาเกินพื้นไม่รับ')
    pg.fill(bx, '0.05'); pg.press(bx, 'Tab'); pg.wait_for_timeout(900); chk('หนา 5 ซม.' in pg.evaluate(TN) and 'หนา 5 ซม.' in pg.inner_text('#pr1-table') and pg.input_value(bx) == '0.05', 'พื้นสำเร็จรูป: ใส่ทับหน้าแล้ว BOQ เปลี่ยน'); pg.screenshot(path=str(SHOTS / 'qty_precast.png')); pg.evaluate('alUndo()'); pg.wait_for_timeout(700); chk('หนา 5 ซม.' not in pg.inner_text('#pr1-table') and pg.input_value(bx) == '', 'พื้นสำเร็จรูป: เลิกทำในหน้า BOQ ตารางกลับตาม'); chk(not errs, f'พื้นสำเร็จรูป: ไม่มี error {errs[:3]}'); ctx.close()
    for name, w, h in [('com', 1366, 768), ('ipad_land', 1180, 820), ('ipad_port', 820, 1180), ('phone', 390, 844)]:
        ctx, pg, errs = open_page(br, w, h); go(pg); pg.click('[data-pk=grid]'); pg.wait_for_timeout(500); gm(pg, 'fc', '240'); gm(pg, 'h', '3.2'); pg.select_option('[data-gm=roof]', 'steel'); pg.wait_for_timeout(200); rf(pg, 'pitch', '20'); rf(pg, 'ct', '0.4'); pg.click('#gm-go'); pg.wait_for_selector('#ge-on', timeout=20000); pg.wait_for_timeout(400)
        chk(pg.evaluate(Q, 'steel_') > 0 and pg.evaluate(Q, 'cover_') > 0 and pg.evaluate(Q, 'ridge_cap') > 0, f'{name}: มีเหล็กหลังคา แผ่นมุง ครอบสัน')
        for k in ('analysis', 'boq', 'qcalc', 'project'):
            tabto(pg, k); chk(wide(pg) <= 1, f'{name}: หน้า {k} ไม่ล้นจอ {wide(pg)}'); b = pg.locator(f'#page-{k} .bt-box').first; b.scroll_into_view_if_needed(); pg.wait_for_timeout(150); pg.screenshot(path=str(SHOTS / f'{name}_qty_{k}.png'))
        chk(not errs, f'{name}: ปริมาณ ไม่มี error {errs[:3]}'); ctx.close()


def test_door(br):
    """ผนังจริง ประตู หน้าต่าง: วางด้วยขนาดและระยะ เห็นรูปด้าน น้ำหนัก 3 มิติ BOQ เลิกทำ เปิดซ้ำ"""
    def wu(k, v): pg.fill(f'#an-side [data-wu={k}]', v)
    def ws(k, v): pg.select_option(f'#an-side [data-wu={k}]', v); pg.wait_for_timeout(200)
    def wall(ids, key='brick_half'):
        if len(ids) == 1: pg.evaluate('i=>{GE.on&&geToggle();anPick(i)}', ids[0])
        else: pg.evaluate("I=>{GE.on||geToggle();geClear();GE.pick=new Set(I);geShow();geSide()}", ids)
        pg.wait_for_timeout(300)
    tabto = lambda k: (pg.evaluate("k=>document.querySelector(`.nav-tab[data-tab=${k}]`).click()", k), pg.wait_for_timeout(1200)); Q = "k=>S.model.quantities.items.filter(r=>r.key.startsWith(k)).reduce((s,r)=>s+r.qty,0)"
    KG = "S.model.loads.member_loads.filter(x=>x.source==='wall').reduce((s,x)=>s+x.value[0]*(x.at[1]-x.at[0]),0)"; ctx, pg, errs = open_page(br, 1440, 1000); build(pg); wall(['GB-GL-A-1']); pg.click('#bl-side-put'); pg.wait_for_timeout(300); chk(pg.evaluate("!S.model.walls"), 'ช่องเปิด: ไม่กรอกชนิดผนัง ใส่ไม่ได้')
    pg.select_option('#an-side [data-bl=kind]', 'brick_half'); pg.wait_for_timeout(200); pg.fill('#an-side [data-bl=t]', '0.1'); pg.press('#an-side [data-bl=t]', 'Tab'); pg.select_option('#an-side [data-bl=fin]', 'pp2'); pg.wait_for_timeout(200); pg.click('#bl-side-put'); pg.wait_for_timeout(500); chk(pg.locator('.wu-fig svg').count() == 1 and pg.locator('#wu-put').count() == 1, 'ช่องเปิด: ใส่ผนังแล้วเห็นรูปด้าน'); k0 = pg.evaluate(KG)
    ws('style', 'swing'); wu('w', '0.9'); wu('h', '2.1'); wu('left', '0.5'); chk(pg.locator('.wu-fig .new').count() == 1 and pg.evaluate("!S.model.openings"), 'ช่องเปิด: เห็นเส้นประก่อนวาง งานยังไม่เปลี่ยน'); pg.evaluate("document.querySelector('.wu-open').scrollIntoView()"); pg.screenshot(path=str(SHOTS / 'door_preview.png'))
    wu('left', '9'); chk('เลยขอบผนัง' in pg.inner_text('#wu-pic'), 'ช่องเปิด: บอกเหตุที่วางไม่ได้ทันที'); wu('left', '0.5'); pg.click('#wu-put'); pg.wait_for_timeout(500); chk(pg.evaluate("S.model.openings.length") == 1 and abs(k0 - pg.evaluate(KG) - 180 * .9 * 2.1) < .1, 'ช่องเปิด: วางประตู น้ำหนักหักตามจริง')
    ws('type', ''); ws('kind', 'window'); ws('style', 'slide'); wu('w', '1.2'); wu('h', '1.1'); wu('sill', '0.9'); wu('left', '2'); pg.click('#wu-put'); pg.wait_for_timeout(500); chk(pg.locator('#an-side [data-wum]').count() == 2, 'ช่องเปิด: เห็นรายการสองช่อง'); m = pg.locator('#an-side [data-wum]').nth(1); m.fill('2.2'); m.press('Tab'); pg.wait_for_timeout(500); chk(abs(pg.evaluate("S.model.openings[1].at") - 2.8) < 1e-6, 'ช่องเปิด: แก้ระยะ'); pg.evaluate("document.querySelector('.wu-open').scrollIntoView()"); pg.screenshot(path=str(SHOTS / 'door_two.png'))
    n = pg.evaluate("BuildLoad.storeys(S.model).length"); I = pg.evaluate("BuildLoad.storeys(S.model)[1].beams"); wall(I); pg.click('#bl-side-put'); pg.wait_for_timeout(600); ws('type', 'W1'); wu('n', '2'); pg.click('#wu-put'); pg.wait_for_timeout(600); chk(n > 1 and pg.evaluate("S.model.openings.length") == 2 + 2 * len(I), 'ช่องเปิด: วางหลายผนังพร้อมกัน เว้นเท่ากัน'); pg.evaluate("document.querySelector('.an-work').scrollIntoView()"); pg.screenshot(path=str(SHOTS / 'door_many.png'))
    pg.evaluate('alUndo()'); pg.wait_for_timeout(500); chk(pg.evaluate("S.model.openings.length") == 2, 'ช่องเปิด: เลิกทำ'); wu('n', '2'); chk(pg.locator('.wu-fig .new').count() == 2, 'ช่องเปิด: เห็นเส้นประสองช่อง'); pg.click('#wu-put'); pg.wait_for_timeout(600)
    pg.evaluate("GE.on&&geToggle();AL.open=true;AL.tab='gen';renderAnalysis()"); pg.wait_for_timeout(500); x = pg.locator('.an-set [data-wut="W1|w"]'); x.fill('1.5'); x.press('Tab'); pg.wait_for_timeout(700); chk(pg.evaluate("S.model.opening_types.W1.w") == 1.5, 'ช่องเปิด: แก้ขนาดทั้งแบบ'); pg.locator('.an-set').screenshot(path=str(SHOTS / 'door_panel.png'))
    chk(abs(pg.evaluate(Q, 'open_W1') - (1 + 2 * len(I))) < 1e-9 and pg.evaluate(Q, 'wall_') > 0 and pg.evaluate(Q, 'plaster_') > 0 and pg.evaluate(Q, 'paint_') > 0 and pg.evaluate(Q, 'lintel') > 0, 'ช่องเปิด: ปริมาณผนัง ฉาบ สี ทับหลัง ประตูหน้าต่างครบ')
    tabto('boq'); t = pg.inner_text('#pr1-table'); chk('หน้าต่าง' in t and 'ฉาบ' in t, 'ช่องเปิด: ขึ้นใน BOQ'); pg.locator('#pr1-table').screenshot(path=str(SHOTS / 'door_boq.png')); tabto('qcalc'); t = pg.inner_text('#qc-sum'); chk('ไม่ตรง' not in t, f'ช่องเปิด: สูตรตรงกับ BOQ {t[:80]}')
    tabto('model'); pg.wait_for_timeout(2500); pg.screenshot(path=str(SHOTS / 'door_3d.png')); go(pg); cur = pg.evaluate("JSON.stringify([S.model.walls,S.model.openings,S.model.opening_types])"); pg.evaluate('([j,n]) => loadModel(j,n)', pg.evaluate('[S.modelJson,S.modelName]')); pg.wait_for_timeout(1500); chk(pg.evaluate("JSON.stringify([S.model.walls,S.model.openings,S.model.opening_types])") == cur, 'ช่องเปิด: เปิดซ้ำได้เท่าเดิม'); go(pg)
    b0 = pg.evaluate("JSON.stringify(S.boq)"); wall(['GB-GL-A-1']); chk(pg.evaluate("JSON.stringify(S.boq)") == b0, 'ช่องเปิด: เปิดดูแล้วงานไม่เปลี่ยน'); pg.evaluate("setTheme('dark')"); wall(['GB-GL-A-1']); pg.evaluate("document.querySelector('.wu-open').scrollIntoView()"); pg.wait_for_timeout(200); pg.screenshot(path=str(SHOTS / 'door_dark.png'))
    wall(['B-2F-A-1']); pg.evaluate("GE.on||geToggle();geClear();GE.pick=new Set(['B-2F-A-1']);geShow();geSide()"); gef(pg, 'h', '1.6'); gb(pg, 'size'); t = pg.inner_text('body'); chk('เอาประตูหน้าต่างที่ไม่ลงผนังแล้วออก' in t, 'ช่องเปิด: คานลึกจนช่องไม่ลง บอกและเอาออก'); chk(not errs, f'ช่องเปิด: ไม่มี error {errs[:3]}'); ctx.close()
    for name, w, h in [('com', 1366, 768), ('ipad_land', 1180, 820), ('ipad_port', 820, 1180), ('phone', 390, 844)]:
        ctx, pg, errs = open_page(br, w, h); build(pg); pg.evaluate("alEdit(m=>{const B=BuildLoad.storeys(m)[0].beams;BuildWall.put(m,B,{key:'brick_half',name:'ผนังอิฐ',w:180,t:.1,fin:'pp2'});return BuildWall.place(m,B,{kind:'window',style:'slide',w:1.2,h:1.1,sill:.9},{n:2}).err},'')"); pg.wait_for_timeout(500); wall(['GB-GL-A-1'])
        ws('type', ''); ws('kind', 'door'); ws('style', 'swing2'); chk(wide(pg) <= 1, f'{name}: แผงประตูหน้าต่าง ไม่ล้นจอ {wide(pg)}'); pg.evaluate("document.querySelector('.wu-open').scrollIntoView()"); pg.wait_for_timeout(200); pg.screenshot(path=str(SHOTS / f'{name}_door.png')); pg.evaluate("AL.open=true;AL.tab='gen';renderAnalysis()"); pg.wait_for_timeout(400); chk(wide(pg) <= 1 and not errs, f'{name}: ตารางแบบช่องเปิด ไม่ล้นจอ {errs[:2]}'); pg.evaluate("document.querySelector('.an-set').scrollIntoView()"); pg.screenshot(path=str(SHOTS / f'{name}_door_panel.png')); ctx.close()


def test_stair(br):
    """บันไดหักกลับและช่องในพื้น: เห็นผังก่อนวาง น้ำหนัก กฎหมาย ปริมาณ หน้าออกแบบ เลิกทำ เปิดซ้ำ ลบแล้วคืนพื้น"""
    def su(k, v): pg.fill(f'#an-side [data-su={k}]', v); pg.wait_for_timeout(250)
    def slab(i): pg.evaluate("i=>{geOn()||geToggle();geClear();GE.slabs=new Set([i]);geShow();geSide()}", i); pg.wait_for_timeout(300); (pg.locator('#su-put').count() or pg.locator('#an-side details.su-box').count() == 0 or pg.click('details.su-box>summary')); pg.wait_for_timeout(400)
    def see(): pg.evaluate("document.querySelector('.su-box').scrollIntoView()"); pg.wait_for_timeout(200)
    tabto = lambda k: (pg.evaluate("k=>document.querySelector(`.nav-tab[data-tab=${k}]`).click()", k), pg.wait_for_timeout(1200)); Q = "k=>S.model.quantities.items.filter(r=>r.key.includes(k)).reduce((s,r)=>s+r.qty,0)"
    PICK = "(()=>{const T=S.model.slabs.filter(s=>s.level!=='GL'&&s.kind!=='ground'),z=Math.min(...T.map(s=>s.top));return T.filter(s=>s.top===z).map(s=>[s.id,GridEdit.boxOf(s)]).sort((a,b)=>(b[1][2]-b[1][0])*(b[1][3]-b[1][1])-(a[1][2]-a[1][0])*(a[1][3]-a[1][1]))[0][0]})()"
    ctx, pg, errs = open_page(br, 1440, 1000); build(pg); P = pg.evaluate(PICK); n0 = pg.evaluate("[S.model.slabs.length,S.model.members.length].join()"); b0 = pg.evaluate("JSON.stringify(S.boq)"); slab(P); chk(pg.locator('.su-fig svg').count() == 1, 'บันได: เห็นผังทันที'); chk(pg.evaluate("JSON.stringify(S.boq)") == b0 and pg.evaluate("!(S.model.stairs||[]).length"), 'บันได: ดูผังแล้วงานไม่เปลี่ยน')
    pg.click('#su-put'); pg.wait_for_timeout(400); chk(pg.evaluate("!(S.model.stairs||[]).length"), 'บันได: ไม่กรอกน้ำหนักจร วางไม่ได้'); pg.select_option('#su-bt', 'residential'); pg.wait_for_timeout(300); su('W', '1.00'); see(); pg.screenshot(path=str(SHOTS / 'stair_preview.png')); chk('ผ่าน' in pg.inner_text('#su-pic'), 'บันได: ผ่านเกณฑ์อยู่อาศัย'); pg.select_option('#su-bt', 'public'); pg.wait_for_timeout(300); chk('ไม่ผ่านเกณฑ์' in pg.inner_text('#su-pic'), 'บันได: อาคารอื่นกว้าง 1.00 ไม่ผ่าน'); pg.select_option('#su-bt', 'residential')
    su('going', '0.45'); chk('วางไม่ได้' in pg.inner_text('#su-pic'), 'บันได: ยาวเกิน บอกเหตุ'); su('going', '0.25'); su('sdl', '50'); su('ll', '200'); chk('บางเกินไป' in pg.inner_text('#su-pic'), 'บันได: บอกว่าท้องบันไดบางเกิน'); su('t', '0.20'); chk('ความหนาท้องบันไดพอ' in pg.inner_text('#su-pic'), 'บันได: หนา 0.20 พอ'); see(); pg.screenshot(path=str(SHOTS / 'stair_preview.png')); pg.click('#su-put'); pg.wait_for_timeout(900); chk(pg.evaluate("S.model.stairs.length") == 1 and pg.locator('.su-fig svg').count() >= 1, 'บันได: วางแล้วเห็นผัง'); see(); pg.screenshot(path=str(SHOTS / 'stair_placed.png'))
    chk(pg.evaluate("S.model.loads.member_loads.filter(x=>BuildStair.OWN.test(x.id)).length") >= 9 and pg.evaluate("!anNow().warn.some(x=>/ไม่ต่อ/.test(x))"), 'บันได: น้ำหนักลงคาน'); chk(pg.evaluate(Q, '_stair') > 0, 'บันได: คอนกรีตและไม้แบบเข้าปริมาณ')
    pg.evaluate('alUndo()'); pg.wait_for_timeout(600); chk(pg.evaluate("[S.model.slabs.length,S.model.members.length].join()") == n0 and pg.evaluate("!(S.model.stairs||[]).length"), 'บันได: เลิกทำคืนครบ'); slab(P); pg.click('#su-put'); pg.wait_for_timeout(900)
    tabto('design'); pg.evaluate("S.dmode='model';S.dtab='slab';renderDesign()"); pg.wait_for_timeout(1200); pg.screenshot(path=str(SHOTS / 'stair_design.png'), full_page=True); x = pg.evaluate("dsgStairList().map(x=>{const r=dsgStairRun(x);return [x.id,x.L,r.inp.SDL,r.inp.LL,r.ok]})"); chk(len(x) == 2 and all(i[2] == 50 and i[3] == 200 and i[1] > 3 and i[4] for i in x) and pg.evaluate("dsgBeamList().every(b=>b.auto!==4)"), f'บันได: หน้าออกแบบได้ช่วงและน้ำหนักเอง {x}')
    tabto('model'); pg.wait_for_timeout(2000); pg.screenshot(path=str(SHOTS / 'stair_3d.png')); tabto('qcalc'); t = pg.inner_text('#qc-sum'); chk('ไม่ตรง' not in t, f'บันได: สูตรตรงกับ BOQ {t[:80]}'); tabto('boq'); chk('บันได' in pg.inner_text('#pr1-table'), 'บันได: ขึ้นใน BOQ'); go(pg)
    cur = pg.evaluate("JSON.stringify([S.model.stairs,S.model.loads.member_loads])"); pg.evaluate('([j,n]) => loadModel(j,n)', pg.evaluate('[S.modelJson,S.modelName]')); pg.wait_for_timeout(1500); chk(pg.evaluate("JSON.stringify([S.model.stairs,S.model.loads.member_loads])") == cur, 'บันได: เปิดซ้ำได้เท่าเดิม'); go(pg)
    pg.evaluate("geOn()||geToggle();geClear();geShow();geSide()"); pg.wait_for_timeout(300); chk(pg.locator('.su-list li').count() == 1, 'บันได: มีรายการในแผงข้าง'); pg.locator('#an-side [data-sudel]').first.click(); pg.wait_for_timeout(800); chk(pg.evaluate("[S.model.slabs.length,S.model.members.length].join()") == n0, 'บันได: ลบแล้วคืนพื้นและคาน')
    slab(P); pg.click('[data-sut=hole]'); pg.wait_for_timeout(300); [su(k, v) for k, v in (('w', '1.2'), ('l', '1.5'), ('x', '0'), ('y', '1'))]; chk(pg.locator('.su-fig .b.new').count() >= 2, 'ช่องในพื้น: เห็นคานขอบช่องก่อนเปิด'); see(); pg.screenshot(path=str(SHOTS / 'stair_hole.png')); pg.click('#su-put'); pg.wait_for_timeout(800); chk(pg.locator('#su-close').count() == 1 and pg.evaluate("S.model.slabs.some(s=>s.cut)"), 'ช่องในพื้น: เปิดแล้ว'); pg.click('#su-close'); pg.wait_for_timeout(800); chk(pg.evaluate("[S.model.slabs.length,S.model.members.length].join()") == n0, 'ช่องในพื้น: ปิดคืน')
    pg.evaluate("setTheme('dark')"); slab(P); pg.click('[data-sut=stair]'); pg.wait_for_timeout(400); see(); pg.screenshot(path=str(SHOTS / 'stair_dark.png')); chk(not errs, f'บันได: ไม่มี error {errs[:3]}'); ctx.close()
    for name, w, h in [('com', 1366, 768), ('ipad_land', 1180, 820), ('ipad_port', 820, 1180), ('phone', 390, 844)]:
        ctx, pg, errs = open_page(br, w, h); build(pg); slab(pg.evaluate(PICK)); chk(wide(pg) <= 1 and pg.locator('.su-fig svg').count() == 1, f'{name}: แผงบันได ไม่ล้นจอ {wide(pg)}'); see(); pg.screenshot(path=str(SHOTS / f'{name}_stair.png')); chk(not errs, f'{name}: บันได ไม่มี error {errs[:2]}'); ctx.close()


def test_solid(br):
    """มุมมองขนาดจริง: ครบทุกชิ้น ตำแหน่งตรงกับเส้นแกน แตะเลือก ซ่อน แก้โครงสร้าง จำค่า ธีม และขนาดจอ"""
    SEE = "(()=>{const q=AN.v,l=q.lines.find(x=>x.id===AN.v.shown().find(y=>y.g==='column').id),p=q.pr(l.a.map((v,i)=>(v+l.b[i])/2));return [l.id,...p]})()"
    ctx, pg, errs = open_page(br, 1440, 1000); pg.evaluate('([m, n]) => loadModel(m, n)', [T12, 't12.bm.json']); pg.wait_for_timeout(500); b0 = pg.evaluate('JSON.stringify(S.boq)'); go(pg); a = ink(pg)
    pg.click('[data-av=solid]'); pg.wait_for_timeout(400); chk(ink(pg) > a * 1.5 and pg.get_attribute('[data-av=solid]', 'aria-pressed') == 'true', 'ขนาดจริง: กดแล้วเห็นรูปทรง'); chk(pg.evaluate("(()=>{const s=new Set(AN.v.solid.map(q=>q.id));return AN.v.lines.every(l=>s.has(l.id))&&S.model.supports.filter(q=>q.b).every(q=>s.has('ft:'+q.id))})()"), 'ขนาดจริง: ครบทุกชิ้นและฐานราก')
    pg.select_option('#an-comp', ''); pg.click('[data-av=front]'); pg.wait_for_timeout(200); i, x, y = pg.evaluate(SEE); b = pg.locator('#an-cv').bounding_box(); hit = pg.evaluate('([x,y])=>SolidGL.pick(AN.v,x,y)', [x, y]); chk(hit and pg.evaluate("([a,b])=>{const L=AN.v.lines,p=L.find(q=>q.id===a),r=L.find(q=>q.id===b);return Math.abs(p.a[0]-r.a[0])<.3}", [i, hit]), f'ขนาดจริง: ภาพตรงกับเส้นแกน {i} {hit}')
    pg.mouse.click(b['x'] + x, b['y'] + y); pg.wait_for_timeout(300); chk(pg.evaluate('AN.sel') == hit, 'ขนาดจริง: แตะเนื้อชิ้นแล้วเลือกชิ้นหน้าสุด'); pg.click('[data-av=iso]'); pg.wait_for_timeout(200); pg.screenshot(path=str(SHOTS / 'solid_model.png'))
    n = pg.evaluate('SolidGL.n.tri'); pg.click('[data-ah=purlin]'); pg.wait_for_timeout(300); chk(pg.evaluate('SolidGL.n.tri') < n, 'ขนาดจริง: ซ่อนแปได้'); pg.click('[data-ah=purlin]'); chk(pg.evaluate('JSON.stringify(S.boq)') == b0, 'ขนาดจริง: BOQ ไม่เปลี่ยน')
    for c in ['M3', 'D']: pg.select_option('#an-comp', c); pg.wait_for_timeout(200)
    for th in ['dark', 'terminal', 'dos', 'plain']: pg.evaluate('t => setTheme(t)', th); go(pg); pg.wait_for_timeout(400); chk(ink(pg) > a, f'ขนาดจริง: ธีม {th} จำค่าที่เลือก'); pg.locator('#an-cv').screenshot(path=str(SHOTS / f'solid_{th}.png'))
    pg.click('[data-am=custom]'); pg.wait_for_timeout(200)
    for k in ['beam', 'frame', 'truss']: pg.click(f'[data-pk={k}]'); pg.wait_for_timeout(300); chk(pg.evaluate('AN.v.solid.length===AN.v.lines.length'), f'ขนาดจริง: กำหนดเอง {k}'); pg.locator('.an-stage').screenshot(path=str(SHOTS / f'solid_{k}.png'))
    chk(not errs, f'ขนาดจริง: ไม่มี error {errs[:3]}'); ctx.close(); ctx, pg, errs = open_page(br, 1440, 1000); build(pg); pg.click('[data-av=solid]'); pg.evaluate("geOn()||geToggle()"); pg.wait_for_timeout(300); n = pg.evaluate('SolidGL.n.tri'); pg.select_option('#ge-lv', index=1); pg.wait_for_timeout(400); chk(0 < pg.evaluate('SolidGL.n.tri') < n, 'ขนาดจริง: แก้โครงสร้าง ดูทีละชั้น'); pg.locator('.an-stage').screenshot(path=str(SHOTS / 'solid_edit.png'))
    pg.click('[data-av=solid]'); pg.wait_for_timeout(200); chk(not pg.evaluate('AN.v.solid'), 'ขนาดจริง: กดอีกครั้งกลับเป็นเส้น'); chk(not errs, f'ขนาดจริง: ไม่มี error {errs[:3]}'); ctx.close()
    for name, w, h in [('com', 1366, 768), ('ipad_land', 1180, 820), ('ipad_port', 820, 1180), ('phone', 390, 844)]:
        ctx, pg, errs = open_page(br, w, h); pg.evaluate('([m, n]) => loadModel(m, n)', [T12, 't12.bm.json']); pg.wait_for_timeout(500); go(pg); pg.click('[data-av=solid]'); pg.evaluate("document.querySelector('.an-work').scrollIntoView()"); pg.wait_for_timeout(400); chk(wide(pg) <= 1 and pg.evaluate('SolidGL.n.tri') > 0 and not errs, f'{name}: ขนาดจริง ไม่ล้นจอ {errs[:2]}'); pg.screenshot(path=str(SHOTS / f'{name}_solid.png')); ctx.close()


def book(pg):   # กดพิมพ์เล่มจริง แล้วคืนเนื้อหาที่ส่งไปพิมพ์
    pg.evaluate("window.__pr=0;window.print=()=>{window.__pr=1};0"); pg.click('#bk-go'); pg.wait_for_function('window.__pr', timeout=90000)
    return pg.evaluate("(()=>{const q=s=>[...document.querySelectorAll('#dsg-printout '+s)];return {ch:q('.bk-ch>h2').map(x=>x.textContent),txt:q('.bk')[0].textContent,sum:q('.bk-cover .bk-t tbody tr').map(r=>[...r.cells].map(c=>c.textContent)),rea:q('#bk-6 .bk-t')[0]&&[...q('#bk-6 .bk-t')[0].tBodies[0].rows].map(r=>[...r.cells].map(c=>c.textContent)),rep:q('.bk-det .dsg-rep').length,img:q('.bk-pic img').length,plan:q('.bk-plan').length}})()")


def test_book(br):
    """เล่มรายการคำนวณ: ครบบท ตัวเลขตรงกับผลวิเคราะห์และหน้าออกแบบ งานไม่เปลี่ยน กรณีไม่มีลมหรือฐาน และขนาดจอ"""
    ctx, pg, errs = open_page(br, 1440, 1000); pg.evaluate('([m, n]) => loadModel(m, n)', [T12, 't12.bm.json']); pg.wait_for_timeout(500); go(pg); st = "JSON.stringify([S.boq,S.model])"; b0 = pg.evaluate(st); b = book(pg)
    bad = [w for w in ['ผู้ใช้กรอก', 'ชุดผสม', 'พลอต', 'ให้วิศวกร', 'ในเว็บ', '(แก้ในโมเดล)', '[Ok', '[Fail', 'NaN', 'undefined', 'Infinity', '[object'] if w in b['txt']]; chk(len(b['ch']) == 10 and b['img'] == 1 and b['plan'] == 2 and not bad, f"เล่มจากแบบ: ครบบท ไม่มีข้อความแบบโปรแกรม {len(b['ch'])} {b['plan']} {bad}")
    dia = pg.evaluate("(()=>{let n=0,bad=[];bkWith(()=>dsgBeamList().forEach(x=>{const o=S.dsgOut[x.id],f=o.inp.f,E=anModel().R.env(x.id),h=bkDiagram(x.id,o);n++;const a=[Math.max(0,E.M3.max)-f.Mpos,Math.max(0,-E.M3.min)-f.Mneg,Math.max(E.V2.max,-E.V2.min)-f.V];if(Math.abs(a[0])>=Math.max(1,f.Mpos*.05)||a.slice(1).some(v=>Math.abs(v)>=1)||[f.Mpos,-f.Mneg].some(v=>Math.abs(v)>100&&!h.includes('>'+an0(v)+'<'))||!h.includes('>'+an0(f.V)+'<')&&!h.includes('>'+an0(-f.V)+'<')||/NaN|Infinity/.test(h))bad.push([x.id,...a])}));const D=document.querySelectorAll('.bk-det .bk-dia').length,B=[...document.querySelectorAll('.bk-det .dsg-rep')].filter(q=>q.textContent.includes('การออกแบบคาน คสล.')).length;return [n,bad.slice(0,5),D,B]})()"); chk(dia[0] == 55 and not dia[1] and dia[2] == dia[3] > 0, f'เล่มจากแบบ: BMD SFD ตรงกับแรงที่ใช้ออกแบบทุกคาน {dia}')
    d = pg.evaluate("(()=>{const o={};bkWith(()=>{const c=(L,s)=>[L.filter(x=>s[x.id]&&s[x.id].ok).length,L.filter(x=>s[x.id]&&s[x.id].r&&!s[x.id].ok).length],F=dsgFootList();o.foot=c(F,S.dsgFoot);o.same=FootSize.check(S.model,anResults(),ftCrit()).every(q=>q.ok===S.dsgFoot[q.id].ok);const bad=(k,L,s)=>L.filter(x=>{const q=dsgDrawChk(k,x);return q&&q.chk&&s[x.id]&&q.chk.ok!==s[x.id].ok}).length;o.diff=[bad('beam',dsgBeamList(),S.dsgOut),bad('foot',F,S.dsgFoot)]});return o})()")
    chk(d['foot'] == [10, 2] and d['same'] and d['diff'] == [0, 0], f'เล่มจากแบบ: ฐานรากบทที่ 6 ตรงกับบทที่ 8 และตรงกับการตรวจเหล็กตามแบบ {d}'); chk(['ฐานรากแผ่', '10', '2', '0'] in b['sum'] and 'SAP2000' in b['txt'] and 'การออกแบบฐานรากใช้ 70% ของแรงลม' in b['txt'] and 'เหล็กเสริมตามแบบ' in b['txt'] and pg.evaluate("[...document.querySelectorAll('#bk-6 table')].pop().textContent.includes('1.05')&&[...document.querySelectorAll('#bk-8 table')][0].textContent.includes('1.05ไม่ผ่าน 2')"), 'เล่มจากแบบ: สรุปหน้าปกและที่มาของแรง'); pg.evaluate("window.dispatchEvent(new Event('afterprint'))"); chk(pg.evaluate(st) == b0 and not errs, f'เล่มจากแบบ: งานและโมเดลไม่เปลี่ยน {errs[:3]}'); ctx.close()
    ctx, pg, errs = open_page(br, 1440, 1000); build(pg); st = "JSON.stringify([S.boq,S.model])"; b0 = pg.evaluate(st); b = book(pg)
    chk(len(b['ch']) == 10 and b['ch'][0].startswith('1. ') and b['img'] == 1 and b['plan'] == 3, f"เล่ม: ครบ 10 บท มีภาพและผัง {len(b['ch'])} {b['img']} {b['plan']}"); chk('ยังไม่ได้คิดแรงลม' in b['txt'] and 'ยังไม่ได้ออกแบบฐานราก' in b['txt'], 'เล่ม: บอกว่ายังไม่มีลมและฐานราก'); chk(not any(w in b['txt'] for w in ('NaN', 'undefined', 'Infinity', '[object')), 'เล่ม: ไม่มีค่าเสีย')
    bad = [w for w in ['ผู้ใช้กรอก', 'ชุดผสม', 'พลอต', 'ให้วิศวกร', 'ในเว็บ', '[Ok', '[Fail', 'NaN', 'undefined'] if w in b['txt']]; chk(not bad, f'เล่ม: ไม่มีข้อความแบบโปรแกรม {bad}')
    pg.emulate_media(media='print'); br_ = pg.evaluate("[...document.querySelectorAll('#dsg-printout .bk-det .dsg-rep')].slice(1).map(x=>getComputedStyle(x).breakBefore)"); pg.emulate_media(media='screen'); chk(br_ and all(x == 'page' for x in br_), f'เล่ม: แต่ละแบบขึ้นหน้าใหม่ {len(br_)}')
    want = pg.evaluate("anNow().R.reactions().map(x=>[an0(x.max),x.cmax,an0(x.min),x.cmin,an0(x.H),an0(x.M)])"); chk([r[3:] for r in b['rea']] == want, 'เล่ม: แรงลงฐานตรงกับหน้าวิเคราะห์ทุกจุด')
    d = pg.evaluate("bkWith(()=>[dsgBeamList().filter(x=>S.dsgOut[x.id].ok).length,dsgColList().filter(x=>S.dsgCol[x.id].ok).length])"); chk([int(b['sum'][0][1]), int(b['sum'][1][1])] == d, f'เล่ม: จำนวนที่ผ่านตรงกับหน้าออกแบบ {d}')
    pg.evaluate("window.dispatchEvent(new Event('afterprint'))"); chk(pg.evaluate("!document.querySelector('#dsg-printout').innerHTML&&!document.body.classList.contains('print-dsg')"), 'เล่ม: พิมพ์เสร็จแล้วคืนหน้าจอ'); chk(pg.evaluate(st) == b0, 'เล่ม: งานและโมเดลไม่เปลี่ยน')
    pg.select_option('#bk-all', '1'); n = book(pg)['rep']; chk(n > b['rep'], f"เล่ม: เลือกทุกชิ้นได้ {b['rep']} {n}"); pg.evaluate("window.dispatchEvent(new Event('afterprint'))"); chk(not errs, f'เล่ม: ไม่มี error {errs[:3]}'); ctx.close()
    ctx, pg, errs = open_page(br, 1440, 1000); go(pg); pg.click('[data-pk=grid]'); pg.wait_for_timeout(500)
    for k, v in [('x', '3@4'), ('y', '2@4'), ('fc', '240'), ('sdl', '120'), ('ll', '200')]: gm(pg, k, v)
    for k, v in [('roof', 'steel'), ('wall', 'brick_half'), ('wfin', 'pp2'), ('V50', '25'), ('Iw', '1'), ('cpi', '2')]: pg.select_option(f'[data-gm={k}]', v); pg.wait_for_timeout(150)
    gm(pg, 'wallt', '0.1'); rf(pg, 'pitch', '20'); rf(pg, 'ct', '0.4'); pg.click('#gm-go'); pg.wait_for_selector('#ge-on', timeout=20000); pg.wait_for_timeout(500)
    pg.evaluate("AL.open=true;AL.tab='foot';renderAnalysis()"); pg.wait_for_timeout(300); ft(pg, 'kind', 'pile'); [ft(pg, k, v) for k, v in (('pile', '2'), ('len', '12'), ('cap', '12000'))]; pg.click('#ft-go'); pg.wait_for_function("S.model.supports.every(s=>s.kind==='pile_cap')", timeout=20000); pg.wait_for_timeout(1500)
    pg.evaluate("setTheme('dark')"); go(pg); b = book(pg); chk('หลังคาชัน 20.0°' in b['txt'] and 'แรงลมรวมแต่ละกรณี' in b['txt'] and any(r[0] == 'เหล็กรูปพรรณ' for r in b['sum']) and 'ชั้นคุณภาพเหล็ก' in b['txt'], 'เล่ม: ลม หลังคาเหล็ก และผลตรวจเหล็ก'); chk(any(r[0] == 'ฐานรากเสาเข็ม' and r[1] == '12' for r in b['sum']) and '12,000 กก./ต้น' in b['txt'], 'เล่ม: ฐานรากเสาเข็ม'); chk(not any(w in b['txt'] for w in ('NaN', 'undefined', 'Infinity', '[object')), 'เล่ม: มีลมและหลังคา ไม่มีค่าเสีย')
    pg.pdf(path=str(SHOTS / 'book.pdf'), prefer_css_page_size=True, print_background=True); chk((SHOTS / 'book.pdf').stat().st_size > 1e5, 'เล่ม: ออกเป็น PDF ได้'); chk(not errs, f'เล่ม: ไม่มี error {errs[:3]}'); ctx.close()
    for name, w, h in [('com', 1366, 768), ('ipad_land', 1180, 820), ('ipad_port', 820, 1180), ('phone', 390, 844)]:
        ctx, pg, errs = open_page(br, w, h); build(pg); pg.evaluate("document.querySelector('.bk-box').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200); chk(wide(pg) <= 1 and pg.locator('#bk-go').is_enabled() and not errs, f'{name}: กล่องพิมพ์เล่ม ไม่ล้นจอ {errs[:2]}'); pg.screenshot(path=str(SHOTS / f'{name}_book.png')); ctx.close()


def test_sizes(br):
    for name, w, h in [('ipad_land', 1180, 820), ('ipad_port', 820, 1180), ('phone', 390, 844)]:
        ctx, pg, errs = open_page(br, w, h); pg.evaluate('([m, n]) => loadModel(m, n)', [T12, 't12.bm.json']); pg.wait_for_timeout(400); go(pg)
        chk(wide(pg) <= 1, f'{name}: โมเดล ไม่ล้นจอ ({wide(pg)})'); pg.evaluate("AN.sel=AN.v.lines[40].id;renderAnalysis();window.scrollTo(0,0)"); pg.wait_for_timeout(400); pg.screenshot(path=str(SHOTS / f'{name}_model.png'), full_page=False)
        pg.click('[data-am=custom]'); pg.wait_for_timeout(200); pg.click('[data-pk=frame]'); pg.wait_for_timeout(200); pg.click('details[data-k=tables]>summary'); chk(wide(pg) <= 1, f'{name}: กำหนดเอง ไม่ล้นจอ ({wide(pg)})'); pg.screenshot(path=str(SHOTS / f'{name}_custom.png'), full_page=True)
        chk(not errs, f'{name}: ไม่มี error ' + '; '.join(errs)[:200]); ctx.close()


if __name__ == '__main__':
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path=next(x for x in ('/usr/bin/google-chrome', '/opt/pw-browsers/chromium') if Path(x).exists()), headless=True, args=['--no-sandbox']); [f(br) for k, f in dict(model=test_model, solid=test_solid, design=test_design, loads=test_loads, slab=test_slab, roof=test_roof, custom=test_custom, grid=test_grid, edit=test_edit, wall=test_wall, foot=test_foot, steelroof=test_steelroof, qty=test_qty, door=test_door, stair=test_stair, book=test_book, sizes=test_sizes).items() if not A.only or k in A.only.split(',')]; br.close()
    print('ผ่านทั้งหมด' if not fails else f'ไม่ผ่าน {len(fails)}'); sys.exit(1 if fails else 0)

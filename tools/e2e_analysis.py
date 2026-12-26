#!/usr/bin/env python3
"""ทดสอบแท็บวิเคราะห์โครงสร้างในเบราว์เซอร์จริง: จากโมเดล (ท12) / กำหนดเอง · จอคอม iPad มือถือ · 4 ธีม

ใช้:  python3 tools/e2e_analysis.py [--shots <โฟลเดอร์ภาพ>]
"""
import argparse, json, sys
from pathlib import Path

ap = argparse.ArgumentParser(); ap.add_argument('--shots', default='/tmp/e2e_analysis'); A = ap.parse_args()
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
    pg.click(f'[data-del="loads|{n}"]'); pg.wait_for_timeout(200); chk(pg.evaluate('AN.c.def.loads.length') == n, 'ลบแถวได้')
    pg.evaluate("AN.c.def.sups=[];anSave();renderAnalysis()"); chk('ยังคำนวณไม่ได้' in pg.inner_text('#an-res'), 'ไม่มีจุดรองรับ: บอกว่าคำนวณไม่ได้')
    pg.evaluate("AN.c.def.name='<img src=x onerror=window.__x=1>';AN.c.def.joints[0].id='<img src=x onerror=window.__x=1>';renderAnalysis()"); pg.wait_for_timeout(200); chk(not pg.evaluate('window.__x'), 'ชื่อแปลก ๆ ไม่ถูกรันเป็นโค้ด')
    chk(not errs, 'กำหนดเอง: ไม่มี error ในหน้า ' + '; '.join(errs)[:200]); ctx.close()


def test_sizes(br):
    for name, w, h in [('ipad_land', 1180, 820), ('ipad_port', 820, 1180), ('phone', 390, 844)]:
        ctx, pg, errs = open_page(br, w, h); pg.evaluate('([m, n]) => loadModel(m, n)', [T12, 't12.bm.json']); pg.wait_for_timeout(400); go(pg)
        chk(wide(pg) <= 1, f'{name}: โมเดล ไม่ล้นจอ ({wide(pg)})'); pg.evaluate("AN.sel=AN.v.lines[40].id;renderAnalysis();window.scrollTo(0,0)"); pg.wait_for_timeout(400); pg.screenshot(path=str(SHOTS / f'{name}_model.png'), full_page=False)
        pg.click('[data-am=custom]'); pg.wait_for_timeout(200); pg.click('[data-pk=frame]'); pg.wait_for_timeout(200); pg.click('details[data-k=tables]>summary'); chk(wide(pg) <= 1, f'{name}: กำหนดเอง ไม่ล้นจอ ({wide(pg)})'); pg.screenshot(path=str(SHOTS / f'{name}_custom.png'), full_page=True)
        chk(not errs, f'{name}: ไม่มี error ' + '; '.join(errs)[:200]); ctx.close()


if __name__ == '__main__':
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path=next(x for x in ('/usr/bin/google-chrome', '/opt/pw-browsers/chromium') if Path(x).exists()), headless=True, args=['--no-sandbox']); test_model(br); test_design(br); test_custom(br); test_sizes(br); br.close()
    print('ผ่านทั้งหมด' if not fails else f'ไม่ผ่าน {len(fails)}'); sys.exit(1 if fails else 0)

// M6 ก้อน 7d (29 พ.ย. 2569): รายละเอียดเหล็กพื้น/บันไดจากโมเดล → ถอดปริมาณ (เว็บ = Python)
// โมเดลทดสอบ: ท12 + พื้นหล่อในที่ 2 แผ่นติดกันบนคาน 0.20×0.40 (ขอบบนของแผ่นขวาไม่มีคาน) + บันได 1 ช่วงมีคานรับสองปลาย
const vm = require('vm'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const R = path.join(__dirname, '..') + '/', T = require('../lib/rebartk.js');
let pass = 0, fail = 0;
const check = (name, ok, msg) => { if (ok) pass++; else { fail++; console.log('FAIL', name, msg === undefined ? '' : JSON.stringify(msg)); } };
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const m = JSON.parse(fs.readFileSync(R + 'examples/t12/t12.bm.json', 'utf8'));
const z = 3.3, N = (id, x, y, zz = z) => m.nodes.push({ id, x, y, z: zz }), B = (id, i, j) => m.members.push({ id, type: 'beam', i, j, section: 'RC-20x40', material: 'C' });
N('T-a', 10, 0); N('T-b', 13, 0); N('T-c', 16, 0); N('T-d', 10, 4); N('T-e', 13, 4); N('T-f', 16, 4);
B('TB-1', 'T-a', 'T-b'); B('TB-2', 'T-b', 'T-c'); B('TB-3', 'T-a', 'T-d'); B('TB-4', 'T-b', 'T-e'); B('TB-5', 'T-c', 'T-f'); B('TB-6', 'T-d', 'T-e');   // ไม่มีคาน T-e → T-f
m.slabs.push({ id: 'TS-A', mark: 'S1', kind: 'cast', t: 0.12, top: z, polygon: [[10, 0], [13, 0], [13, 4], [10, 4]] });
m.slabs.push({ id: 'TS-B', mark: 'S1', kind: 'cast', t: 0.12, top: z, polygon: [[13, 0], [16, 0], [16, 4], [13, 4]] });
N('T-s1', 20, -0.2, 0); N('T-s2', 21.2, -0.2, 0); N('T-s3', 20, 2.6, 1.7); N('T-s4', 21.2, 2.6, 1.7);
B('TB-7', 'T-s1', 'T-s2'); B('TB-8', 'T-s3', 'T-s4');
m.stairs = [{ id: 'TST', mark: 'ST1', flights: [{ start: [21.2, 0], dir: '+Y', width: 1.2, bottom: 0, top: 1.7, risers: 10, going: 0.26, waist: 0.15 }] }];

const ctx = { console, Math, JSON, Object, Array, Set, Map, Number, String, isFinite, parseFloat, parseInt, Date, RegExp, Error, Infinity, NaN };
ctx.self = ctx; vm.createContext(ctx);
for (const f of ['lib/version.js', 'lib/rcwsd.js', 'lib/dsggroup.js', 'lib/pilecap.js', 'lib/groundslab.js', 'lib/strapret.js', 'lib/steelconn.js', 'lib/steelsec_data.js', 'lib/steelsec.js', 'lib/steelasd.js', 'lib/steelchk.js', 'boq/rcfig.js'])
  vm.runInContext(fs.readFileSync(R + f, 'utf8'), ctx, { filename: f });
ctx.__model = m;
vm.runInContext(`var S = { model: __model, boq: {} }, __out = { innerHTML: '' }; function $(){ return null } function $$(){return []} function esc(s){return String(s)} function toast(){} function autosave(){}
  var document = { body: { classList: { add(){}, remove(){} } } }; function setTimeout(){}`, ctx);
vm.runInContext(fs.readFileSync(R + 'boq/design.js', 'utf8').replace(/^'use strict';/m, ''), ctx, { filename: 'design.js' });
const run = js => vm.runInContext(js, ctx);
run(`dsg().slabs['TS-A'] = { LL: 300 }; dsg().slabs['TS-B'] = { LL: 300 }; dsg().stairs = { TST: { LL: 300 } };`);
const L = run('dsgSlabList()'), a = L.find(s => s.id === 'TS-A'), b = L.find(s => s.id === 'TS-B');
check('ขอบต่อเนื่อง: A ขวา · B ซ้าย', a.cont.x1 && !a.cont.x0 && b.cont.x0 && !b.cont.x1 && !a.cont.y0 && !a.cont.y1, [a.cont, b.cont]);
check('ช่วงแผ่นข้างเคียง (ตามแนวเหล็กที่ชนขอบ)', near(a.span.x1, 3) && b.span.x0 === 3 && a.span.y0 === null, a.span);
check('ความลึกคานที่ขอบ 0.40 · ขอบบน B ไม่มีคาน', a.beamH.x0 === 0.4 && a.beamH.y1 === 0.4 && b.beamH.y1 === null && b.beamH.y0 === 0.4, [a.beamH, b.beamH]);
check('ค่าตั้งต้นงานใหม่ = เหล็กบนแยก · งานเดิมที่ไม่มีค่านี้ = คอม้า', run('dsg().crit.slabStyle') === 'top' && run(`(() => { const k = S.boq.dsg; S.boq.dsg = { crit: { fy: 4000 } }; const v = dsg().crit.slabStyle; S.boq.dsg = k; return v; })()`) === 'bent');
const on = run(`dsgSlabRun(dsgSlabList().find(s => s.id === 'TS-A'))`), dn = on.rebar.detail;
// Excel: จากขอบคาน Ln/3 (ต่อเนื่อง) Ln/4 (ไม่ต่อเนื่อง) · x: Ln = 3 − 0.20 = 2.80 · y: Ln = 4 − 0.20 = 3.80 · + ครึ่งคาน 0.10
check('A เหล็กบนแยก ยาวจากศูนย์คาน', on.style === 'top' && dn.sup === 1 && near(dn.x[0].len, 0.8) && near(dn.x[1].len, 1.033) && near(dn.y[0].len, 1.05) && near(dn.y[1].len, 1.05) && near(dn.x[0].hook, 0.2) && dn.x[1].hook === undefined, dn);
check('A รายการคำนวณ + รูปบอก Ln/3 Ln/4', (h => /Ln = 2\.80 · Ln\/4 · Ln\/3/.test(h) && /Ln\/3 = 0\.93/.test(h) && /Ln\/4 = 0\.95/.test(h) && !/คอม้า/.test(h) && !/NaN|undefined/.test(h))(run(`slabReport(dsgSlabList().find(s => s.id === 'TS-A'), dsgSlabRun(dsgSlabList().find(s => s.id === 'TS-A')))`)));
run(`dsg().slabs['TS-A'].style = 'bent'; dsg().slabs['TS-B'].style = 'bent'`);
const oa = run(`dsgSlabRun(dsgSlabList().find(s => s.id === 'TS-A'))`), ob = run(`dsgSlabRun(dsgSlabList().find(s => s.id === 'TS-B'))`);
const da = oa.rebar.detail;
check('A เลือกคอม้า · two:4 (ไม่ต่อเนื่อง 3 ด้าน) · detail สองแนว', oa.style === 'bent' && oa.inp.type === 'two:4' && da.style === 'bent' && da.x && da.y && near(da.k, 0.25), [oa.style, oa.inp.type]);
check('A ขอบซ้ายงอ ½ ลึกคาน 0.20 · ขวายื่น k × 3 = 0.75', da.x[0].c === 0 && near(da.x[0].hook, 0.2) && da.x[1].c === 1 && near(da.x[1].ext, 0.75), da.x);
check('ส่วนเพิ่มเอียง = (t − 2·หุ้ม)(√2 − 1)', near(da.inc, Math.round((0.12 - 0.04) * (Math.SQRT2 - 1) * 1000) / 1000), da.inc);
check('B ขอบบนไม่พบคาน → งอเต็มความหนา + เตือน', near(ob.rebar.detail.y[1].hook, 0.08) && ob.nob.includes('y1'), [ob.rebar.detail.y, ob.nob]);
check('การ์ดพื้นเตือนไม่พบคาน', /ไม่พบคานที่ขอบ y1/.test(run(`(() => { S.dsgSlab = { 'TS-B': dsgSlabRun(dsgSlabList().find(s => s.id === 'TS-B')) }; return slabCard(dsgSlabList().filter(s => s.id === 'TS-B')); })()`)));
run(`dsg().slabs['TS-B'].style = 'top'`);
const ot = run(`dsgSlabRun(dsgSlabList().find(s => s.id === 'TS-B'))`);
check('B เลือกเหล็กบนแยก → detail top', ot.style === 'top' && ot.rebar.detail.style === 'top' && near(ot.rebar.detail.y[1].len, (4 - 0.1) / 4) && near(ot.rebar.detail.y[1].hook, 0.08), ot.rebar.detail);
run(`dsg().slabs['TS-B'] = { LL: 300, type: 'cant', Lc: 1.2 }`);
const oc = run(`dsgSlabRun(dsgSlabList().find(s => s.id === 'TS-B'))`);
check('พื้นยื่น: ยึด = ช่วงยื่น 1.2 · งอปลาย t − 2·หุ้ม', oc.rebar.detail.style === 'cant' && near(oc.rebar.detail.anch, 1.2) && near(oc.rebar.detail.down, 0.08) && oc.rebar.detail.dir === 'x', oc.rebar.detail);
check('ตะแกรงสำเร็จรูป → ไม่มี detail', !run(`(() => { dsg().slabs['TS-A'].wm = 4; const o = dsgSlabRun(dsgSlabList().find(s => s.id === 'TS-A')); delete dsg().slabs['TS-A'].wm; return o.rebar.detail; })()`));
const hk = run(`dsgStairHooks(dsgStairList().find(x => x.stair === 'TST'), 0.15, 2)`);
check('บันได: คานรับสองปลาย → งอ 0.20 ทั้งสองปลาย', near(hk.hook[0], 0.2) && near(hk.hook[1], 0.2) && !hk.nob.length, hk);
m.members = m.members.filter(x => x.id !== 'TB-8');
const hk2 = run(`dsgStairHooks(dsgStairList().find(x => x.stair === 'TST'), 0.15, 2)`);
check('บันได: ปลายบนไม่มีคาน → งอ t − 2·หุ้ม 0.11', near(hk2.hook[1], 0.11) && hk2.nob.includes(1), hk2);

// ถอดปริมาณ: เว็บ = Python
m.design.slabs = Object.assign(m.design.slabs || {}, { 'TS-A': { rebar: oa.rebar }, 'TS-B': { rebar: ot.rebar } });
const so = run(`dsgStairRun(dsgStairList().find(x => x.stair === 'TST'))`);
check('บันไดตั้งต้น: เหล็กตามขั้น RB9 @0.20 + มุมจมูก RB9', so.step && so.step.d === 9 && so.step.s === 0.2 && so.step.nd === 9, so.step);
check('SR24 → เขียนชนิด RB ลงโมเดล · SD40 ไม่เขียน', oa.rebar.kind === 'RB' && run(`(() => { const c = dsg().crit, k = [c.slabFy, c.slabDias]; c.slabFy = 4000; c.slabDias = [10, 12]; const o = dsgSlabRun(dsgSlabList().find(s => s.id === 'TS-A')); [c.slabFy, c.slabDias] = k; return o.rebar.kind; })()`) === undefined, oa.rebar);
m.design.stairs = { TST: { kind: 'RB', main_bar: [so.d.dm, so.d.sA], dist_bar: [so.d.dt, so.d.sB], top_bar: { k: 0.25, hook: hk2.hook }, step_bar: [so.step.d, so.step.s], nose_bar: [so.step.nd] } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-')), f = path.join(dir, 'm.bm.json');
fs.writeFileSync(f, JSON.stringify(m));
execFileSync('python3', [path.join(__dirname, 'takeoff.py'), f, '--write'], { stdio: 'pipe' });
const py = JSON.parse(fs.readFileSync(f, 'utf8')).quantities.items.filter(r => r.group_code === '1.1.9'), js = T.compute(m);
const canon = v => JSON.stringify(v, (k, val) => (val && typeof val === 'object' && !Array.isArray(val)) ? Object.fromEntries(Object.keys(val).sort().map(kk => [kk, val[kk]])) : val);
const strip = r => { const x = Object.assign({}, r); delete x.price_ref; return x; };
check('เว็บ = Python จำนวนแถว', py.length === js.length, [py.length, js.length]);
py.forEach((r, i) => check(`เว็บ = Python ${r.key}`, canon(strip(r)) === canon(strip(js[i] || {}))));
const calc = js.flatMap(r => Object.values(r.calc || {}).flat()).join('\n');
check('พื้น/บันได SR24 ไม่มีเหล็กไปลง DB12', (r => !r || !['TS-A', 'TS-B', 'TST'].some(k => r.by_src[k]))(js.find(r => r.key === 'rebar_DB12')) && js.some(r => r.key === 'rebar_RB12' && r.by_src.TST > 0), js.filter(r => /^rebar_/.test(r.key)).map(r => [r.key, ['TS-A', 'TS-B', 'TST'].map(k => r.by_src[k])]));
check('เหล็กตามขั้น 6 เส้น (⌊1.2/0.2⌋+1 แบบเดียวกับเหล็กหลัก) × (1.70 + 2.60) + มุมจมูก 10 ขั้น × 1.15', /TST เหล็กตามขั้น @0\.2: 6 เส้น × \(ตั้ง 1\.7 \+ ราบ 2\.6\) = 25\.8 ม\./.test(calc) && /TST เหล็กมุมจมูก: 10 ขั้น × 1\.15 = /.test(calc), calc.match(/TST เหล็ก(ตามขั้น|มุมจมูก)[^\n]*/g));
check('รูปตัดบันไดมีเหล็กตามขั้น + จุดมุมจมูก 10 จุด', (h => /rc-stp"/.test(h) && (h.match(/rc-stpd/g) || []).length === 10)(run(`stairFigs(dsgStairList().find(x => x.stair === 'TST'), dsgStairRun(dsgStairList().find(x => x.stair === 'TST')))`)));
check('เหล็กรองใต้เหล็กบน B ขอบซ้าย', /แนว x เหล็กรองใต้เหล็กบนขอบ 1: \d+ เส้น × \(4 − 1\.075 − 0\.975\) = /.test(calc), calc.match(/.*เหล็กรอง.*/g));
check('มีแถวคอม้า เหล็กบนแยก และเหล็กบนบันได', /แนว x คอม้า/.test(calc) && /เหล็กบนแยกขอบ/.test(calc) && /TST เหล็กบนปลาย 1/.test(calc) && /กันร้าวใต้เหล็กบน/.test(calc), calc.slice(0, 300));
console.log(`slabdetail: PASS ${pass} · FAIL ${fail}`);
process.exit(fail ? 1 : 0);

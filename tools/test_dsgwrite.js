// 29 พ.ย. 2569: เขียนผลออกแบบฐานแผ่ลงโมเดล (dsgWrite) — งอขึ้น bend_up = t · เหล็กรัดรอบ · คงเหล็กเดือยเดิม · BOQ (RebarTk) คิดครบ
const vm = require('vm'), fs = require('fs'), path = require('path'), R = path.join(__dirname, '..') + '/';
let pass = 0, fail = 0;
const check = (name, ok, msg) => { if (ok) pass++; else { fail++; console.log('FAIL', name, msg === undefined ? '' : JSON.stringify(msg)); } };
const model = JSON.parse(fs.readFileSync(R + 'examples/t12/t12.bm.json', 'utf8'));
const ctx = { console, Math, JSON, Object, Array, Set, Map, Number, String, isFinite, parseFloat, parseInt, Date, RegExp, Error, Infinity, NaN, Promise };
ctx.self = ctx; vm.createContext(ctx);
for (const f of ['lib/version.js', 'lib/rcwsd.js', 'lib/dsggroup.js', 'lib/pilecap.js', 'lib/groundslab.js', 'lib/strapret.js', 'lib/steelconn.js', 'lib/steelsec_data.js', 'lib/steelsec.js', 'lib/steelasd.js', 'lib/steelchk.js', 'lib/rebartk.js', 'boq/rcfig.js'])
  vm.runInContext(fs.readFileSync(R + f, 'utf8'), ctx, { filename: f });
ctx.__model = model;
vm.runInContext(`var S = { model: __model, boq: { project: {} } }, __out = { innerHTML: '' }, __toast = [];
  function $(q){ return null } function $$(){return []} function esc(s){return String(s ?? '')} function toast(t){ __toast.push(t) } function autosave(){}
  var document = { body: { classList: { add(){}, remove(){} } } }; function setTimeout(){}`, ctx);
vm.runInContext(fs.readFileSync(R + 'boq/design.js', 'utf8').replace(/^'use strict';/m, ''), ctx, { filename: 'design.js' });
const run = js => vm.runInContext(js, ctx);

const drawing = JSON.parse(JSON.stringify(model.design));   // เหล็กตามแบบ ท12 (ใช้ทดสอบ 7a-2 ท้ายไฟล์)
for (const e of Object.values(model.design.supports)) e.status = 'computed';   // ส่วนแรก: ทดสอบการเขียนผลออกแบบ (สมมติว่าไม่มีเหล็กตามแบบ)
const before = JSON.parse(JSON.stringify(model.design.supports));
run(`dsg().crit.qa = 15000; var __F = dsgFootList(); S.dsgFoot = {}; __F.forEach(x => { S.dsgFoot[x.id] = dsgFootRun(x); })`);
const F = run('__F'), ok = F.filter(x => ctx.S.dsgFoot[x.id].ok);
check('ท12 มีฐานแผ่ที่ออกแบบผ่าน', ok.length > 0, F.length);
const o0 = ctx.S.dsgFoot[ok[0].id];
check('ผลออกแบบมีเหล็กรัดรอบตั้งต้น 1 วง RB9', o0.ring && o0.ring.n === 1 && o0.ring.d === 9, o0.ring);
check('รายการคำนวณมีแถวเหล็กรัดรอบ + รูปมีวง', /เหล็กรัดรอบ/.test(run(`footReport(__F.find(x => x.id === '${ok[0].id}'), S.dsgFoot['${ok[0].id}'])`)) && /rc-ring"/.test(run(`footFigs(__F.find(x => x.id === '${ok[0].id}'), S.dsgFoot['${ok[0].id}'])`)) && /rc-ringd/.test(run(`footFigs(__F.find(x => x.id === '${ok[0].id}'), S.dsgFoot['${ok[0].id}'])`)));
run(`dsgWrite([], [], [], __F, [], [], [], [])`);
for (const x of ok) {
  const rb = model.design.supports[x.id].rebar, o = ctx.S.dsgFoot[x.id];
  const good = rb.bend_up === Math.round(o.p.t * 1000) / 1000 && JSON.stringify(rb.rings) === '[1,9]' && (!before[x.id] || !before[x.id].rebar.dowel || JSON.stringify(rb.dowel) === JSON.stringify(before[x.id].rebar.dowel));
  if (!good) { check(`เขียน ${x.id}: bend_up = t · rings [1,9] · คงเดือยเดิม`, false, rb); break; }
}
check('เขียนทุกฐาน: bend_up = t · rings [1, RB9] · คงเหล็กเดือยจากแบบ', true);
// BOQ: ฐานหนึ่งตัว คิดงอขึ้น + รัดรอบ + เดือย
const id = ok[0].id, f = (model.supports || []).find(s => s.id === id), rb = model.design.supports[id].rebar, c = 0.075;
const T = ctx.RebarTk.compute(model), rows = (T.calc || T.rows || []);
const txt = JSON.stringify(T).match(new RegExp(`ปลอกรอบ 1 วง × [\\d.]+`, 'g')) || [];
check('ถอดปริมาณคิดเหล็กรัดรอบ (ปลอกรอบ 1 วง × 2(B+D) − 8c)', txt.length >= ok.length, txt.length);
check('ถอดปริมาณคิดหักขึ้น 2×t', new RegExp(`หักขึ้น 2×${rb.bend_up}`).test(JSON.stringify(T)));
// ไม่มีวง
run(`dsg().crit.ftRingN = 0; S.dsgFoot = {}; __F.forEach(x => { S.dsgFoot[x.id] = dsgFootRun(x); }); dsgWrite([], [], [], __F, [], [], [], [])`);
check('ตั้ง "ไม่มี" → ไม่เขียน rings', !model.design.supports[id].rebar.rings);
run(`dsg().crit.ftRingN = 2; dsg().crit.ftRingD = 12; S.dsgFoot = {}; __F.forEach(x => { S.dsgFoot[x.id] = dsgFootRun(x); }); dsgWrite([], [], [], __F, [], [], [], [])`);
check('2 วง DB12 → rings [2, 12]', JSON.stringify(model.design.supports[id].rebar.rings) === '[2,12]');
// ---- 7a-2 ก้อน 1: ลำดับ เลือกเอง > ตามแบบ > ระบบออกแบบ — ชิ้นที่มีเหล็กตามแบบไม่ถูกเขียนทับ (Earth 30 พ.ย. 2569 ข้อ ก)
model.design = JSON.parse(JSON.stringify(drawing));
run(`S.dsgGrp = null; dsg().crit.ftRingN = 1; dsg().crit.ftRingD = 9; S.dsgFoot = {}; __F.forEach(x => { S.dsgFoot[x.id] = dsgFootRun(x); });
  var __C = dsgColList(); S.dsgCol = {}; __C.forEach(x => { S.dsgCol[x.id] = dsgColRun(x); });
  var __B = dsgBeamList(); S.dsgOut = {}; __B.forEach(b => { S.dsgOut[b.id] = dsgRun(b); });
  var __S = dsgSlabList(); S.dsgSlab = {}; __S.forEach(x => { S.dsgSlab[x.id] = dsgSlabRun(x); });
  dsg().applied = { [__C[0].id]: { rebar: { main: [8, 25] }, status: 'computed' } }; __toast.length = 0;
  dsgWrite(__B, __S, __C, __F, [], [], [], [])`);
check('ตามแบบ: ฐาน/เสา/คาน/พื้น ไม่ถูกเขียนทับ', JSON.stringify(model.design) === JSON.stringify(drawing), Object.keys(model.design.members).filter(k => JSON.stringify(model.design.members[k]) !== JSON.stringify(drawing.members[k])).slice(0, 5));
check('ลบผลค้างในเบราว์เซอร์ของชิ้นที่มีเหล็กตามแบบ', !ctx.dsg().applied[run('__C[0].id')]);
check('แจ้งจำนวนชิ้นที่คงเหล็กตามแบบ', /คงเหล็กตามแบบ \d+ ชิ้น/.test(ctx.__toast.join(' ')), ctx.__toast);
const cid = run('__C[0].id'), fid = run('__F[0].id');
const sc = run(`dsgSrcLine('col', __C[0], S.dsgCol['${cid}'])`), sf = run(`dsgSrcLine('foot', __F[0], S.dsgFoot['${fid}'])`);
check('บรรทัด ลง BOQ ของเสา = ตามแบบ + ผลตรวจ', /ลง BOQ: <b>ตามแบบ<\/b>/.test(sc) && /pill (ok|err)">(ไม่)?ผ่าน \d/.test(sc), sc);
check('บรรทัด ลง BOQ ของฐาน = ตามแบบ + ผลตรวจ', /ตามแบบ/.test(sf) && /pill (ok|err)/.test(sf), sf);
const dc = run(`dsgDrawChk('col', __C[0])`);
check('ตรวจเหล็กตามแบบเสาได้ ratio > 0', dc && dc.chk && dc.chk.ratio > 0, dc);
// ฐานไม่มีเหล็กตามแบบ → เขียนผลออกแบบได้ตามเดิม
delete model.design.supports[fid];
run(`dsgWrite([], [], [], __F, [], [], [], [])`);
check('ฐานที่ไม่มีเหล็กตามแบบ → เขียนผลออกแบบ (computed)', (model.design.supports[fid] || {}).status === 'computed', model.design.supports[fid]);
check('ฐานอื่นยังเป็นตามแบบ', Object.keys(drawing.supports).filter(k => k !== fid).every(k => model.design.supports[k].status === 'from_drawing'));
// เปิดโมเดลซ้ำ: ผลที่เคยเขียนทับ (ค้างในเบราว์เซอร์) ไม่ใส่กลับทับเหล็กตามแบบ
model.design = JSON.parse(JSON.stringify(drawing));
run(`dsg().applied = { '${cid}': { rebar: { main: [8, 25] }, status: 'computed' } }; dsg().appliedSup = { '${fid}': { rebar: { bars_x: [9, 20] }, status: 'computed' } }; var __n = dsgOnLoad()`);
check('dsgOnLoad: ไม่ทับเหล็กตามแบบ + ล้างผลค้าง', !run('__n') && JSON.stringify(model.design) === JSON.stringify(drawing) && !ctx.dsg().applied[cid] && !ctx.dsg().appliedSup[fid]);
console.log(`dsgwrite: PASS ${pass} · FAIL ${fail}`);
process.exit(fail ? 1 : 0);

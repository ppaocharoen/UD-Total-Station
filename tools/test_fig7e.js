// ก้อน 7e (29 พ.ย. 2569) รูปขยาย: ฐานเข็ม — เหล็กรัดรอบ 2–9 ต้น (ตั้งต้น 1 วง RB9) · ตะแกรงงอขึ้นเต็มความหนา · รูปแปลน/รูปตัด · เขียนลงโมเดลคงเดือย · BOQ
// ใช้สำเนา ท12 ในหน่วยความจำ เปลี่ยนฐานแผ่เป็นฐานเข็ม 1–9 ต้น (ไม่แตะไฟล์ golden)
const vm = require('vm'), fs = require('fs'), path = require('path'), R = path.join(__dirname, '..') + '/';
let pass = 0, fail = 0;
const check = (name, ok, msg) => { if (ok) pass++; else { fail++; console.log('FAIL', name, msg === undefined ? '' : JSON.stringify(msg)); } };
const model = JSON.parse(fs.readFileSync(R + 'examples/t12/t12.bm.json', 'utf8'));
model.design = model.design || {}; model.design.supports = model.design.supports || {};
const NS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
model.supports.forEach((f, i) => { f.kind = 'pile_cap'; f.piles = { n: NS[i % NS.length], type: 'S-18', length: 12, capacity: 6000 }; });
const dowelId = model.supports[1].id;   // ฐาน 2 ต้น มีเดือยตามแบบ
model.design.supports[dowelId] = { status: 'from_drawing', rebar: { bars_x: [7, 12], bars_y: [7, 12], dowel: [4, 16, 1.1] } };
const ctx = { console, Math, JSON, Object, Array, Set, Map, Number, String, isFinite, parseFloat, parseInt, Date, RegExp, Error, Infinity, NaN, Promise };
ctx.self = ctx; vm.createContext(ctx);
for (const f of ['lib/version.js', 'lib/rcwsd.js', 'lib/dsggroup.js', 'lib/pilecap.js', 'lib/groundslab.js', 'lib/strapret.js', 'lib/rebartk.js', 'boq/rcfig.js'])
  vm.runInContext(fs.readFileSync(R + f, 'utf8'), ctx, { filename: f });
ctx.__model = model;
vm.runInContext(`var S = { model: __model, boq: { project: {} } }; function $(){return null} function $$(){return []} function esc(s){return String(s ?? '')} function toast(){} function autosave(){}
  var document = { body: { classList: { add(){}, remove(){} } } }; function setTimeout(){}`, ctx);
vm.runInContext(fs.readFileSync(R + 'boq/design.js', 'utf8').replace(/^'use strict';/m, ''), ctx, { filename: 'design.js' });
const run = js => vm.runInContext(js, ctx);
const redo = () => run(`S.dsgPile = {}; __P.forEach(x => { S.dsgPile[x.id] = dsgPileRun(x); })`);
run(`dsg().crit.qa = 10000; var __P = dsgFootList().filter(x => x.kind === 'pile_cap');`); redo();
const P = run('__P'), O = id => ctx.S.dsgPile[id];
check('มีฐานเข็มครบ 1–9 ต้น', new Set(P.map(x => O(x.id).r && O(x.id).r.n)).size === 9, P.map(x => O(x.id).r && O(x.id).r.n));
for (const x of P) {
  const o = O(x.id), n = o.r.n, rb = o.rebar;
  if (n === 1) check(`1 ต้น: ปลอกรอบตามชีต 1 Pile + งอขึ้น (${x.id})`, rb.rings[0] === o.r.nRing && rb.bend_up === Math.round(o.p.t * 1000) / 1000, rb);
  else if (n === 3) {
    const L = 3 * (o.r.side - o.r.clip) - 4 * Math.sqrt(3) * o.p.cov / 100;
    const cf = { n: 3, side: o.r.side, height: o.r.height, clip: o.r.clip, cov: o.p.cov };
    check(`3 ต้น: rings [1, 9, ยาวต่อวง] ไม่งอขึ้น (${x.id})`, rb.rings[0] === 1 && rb.rings[1] === 9 && Math.abs(rb.rings[2] - L) < 0.001 && !rb.bend_up, rb);
    check('3 ต้น: สูตรยาวต่อวง = เส้นรอบรูปหดเข้า (RcFig.pcRingLen)', Math.abs(ctx.RcFig.pcRingLen(cf) - L) < 1e-9, [ctx.RcFig.pcRingLen(cf), L]);
  } else check(`${n} ต้น: rings [1, 9] + bend_up = t (${x.id})`, JSON.stringify(rb.rings) === '[1,9]' && rb.bend_up === Math.round(o.p.t * 1000) / 1000, rb);
  const h = run(`pileReport(__P.find(x => x.id === '${x.id}'), S.dsgPile['${x.id}'])`);
  check(`${n} ต้น: รายงานมีแปลน + รูปตัด 2 รูป ไม่มี NaN`, (h.match(/<svg class="rfig/g) || []).length === 3 && !/NaN|undefined/.test(h), (h.match(/NaN|undefined/) || [])[0]);
  check(`${n} ต้น: รูปตัดมีหัวเข็มฝัง 7.5 ซม. + เข็มที่เส้นตัดผ่าน/แถวหลัง`, /หัวเข็มฝัง 7.5 ซม./.test(h) && /rc-pile[cb]/.test(h));
  if ([1, 2, 5, 9].includes(n)) check(`${n} ต้น: เข็มที่เส้นตัดผ่านแรเงา`, /rc-pilec/.test(h));
  if (n > 1) check(`${n} ต้น: รายการคำนวณ + รูปมีเหล็กรัดรอบ`, /เหล็กรัดรอบ/.test(h) && /rc-ring"/.test(h) && /rc-ringd/.test(h));
}
// เขียนลงโมเดล: คงเดือยเดิม · BOQ มีรัดรอบ
run(`S.dsgGrp = null; dsgWrite([], [], [], [], [], [], __P, [])`);
const w = model.design.supports[dowelId].rebar;
check('เขียนลงโมเดล: คงเหล็กเดือยตามแบบ', JSON.stringify(w.dowel) === '[4,16,1.1]', w);
check('เขียนลงโมเดล: rings + bend_up', JSON.stringify(w.rings) === '[1,9]' && w.bend_up > 0, w);
const T = JSON.stringify(ctx.RebarTk.compute(model));
check('BOQ: รัดรอบฐานเข็ม (ปลอกรอบ 1 วง)', (T.match(/ปลอกรอบ 1 วง/g) || []).length >= 7);
const tri = P.find(x => O(x.id).r.n === 3);
check('BOQ: ฐาน 3 ต้นใช้ยาวต่อวงสามเหลี่ยม', T.includes(`ปลอกรอบ 1 วง × ${(Math.round(O(tri.id).rebar.rings[2] * 100) / 100)} ม.`));
// ตั้ง "ไม่มี" / 2 วง DB12
run(`dsg().crit.pcRingN = 0`); redo();
check('ไม่มีรัดรอบ → ไม่เขียน rings (2–9 ต้น)', P.filter(x => O(x.id).r.n > 1).every(x => !O(x.id).rebar.rings));
run(`dsg().crit.pcRingN = 2; dsg().crit.pcRingD = 12`); redo();
const x4 = P.find(x => O(x.id).r.n === 4);
check('2 วง DB12 → rings [2, 12]', JSON.stringify(O(x4.id).rebar.rings) === '[2,12]');
check('2 วง: รูปตัดมีจุดรัดรอบ 4 จุด', (run(`pileFigs(__P.find(x => x.id === '${x4.id}'), S.dsgPile['${x4.id}'])`).split('รูปตัด ก-ก')[1] || '').match(/rc-ringd/g).length === 4);

// ---- พื้นวางบนดิน (ท12 ต้นฉบับ: พื้นบนดินทุกแผ่น)
{
  const m2 = JSON.parse(fs.readFileSync(R + 'examples/t12/t12.bm.json', 'utf8'));
  ctx.S.model = m2; run(`dsgSlabList._B = null; var __G = dsgSlabList().filter(x => x.kind === 'ground'); S.dsgSlab = {}; __G.forEach(x => { S.dsgSlab[x.id] = dsgSlabRun(x); })`);
  const G = run('__G');
  check('ท12 มีพื้นวางบนดิน', G.length > 5, G.length);
  let bad = [];
  for (const x of G) { const h = run(`groundReport(__G.find(x => x.id === '${x.id}'), S.dsgSlab['${x.id}'])`); if ((h.match(/<svg class="rfig/g) || []).length !== 3 || /NaN|undefined/.test(h) || !/ห่างผิวบน 5 ซม./.test(h)) bad.push(x.id); }
  check('พื้นบนดินทุกแผ่น: แปลน + รูปตัด 2 รูป ไม่มี NaN + ตะแกรงห่างผิวบน 5 ซม.', !bad.length, bad);
  const f = run(`groundFigs(__G.find(x => x.id === 'S-WCM'), S.dsgSlab['S-WCM'])`);
  check('S-WCM: พบคานคอดินที่ขอบ + ทรายรอง 10 ซม. จากโมเดล', /คานคอดิน<\/text>/.test(f) && /ทรายรองบดอัด 10 ซม./.test(f) && /ไม่ฝังเข้าคานคอดิน/.test(f));
  const sl = m2.slabs.find(s => s.id === 'S-WCM'); sl.pe_sheet = true; sl.lean = 0.05;
  const f2 = run(`groundFigs(__G.find(x => x.id === 'S-WCM'), S.dsgSlab['S-WCM'])`);
  check('แผ่นพลาสติก + คอนกรีตหยาบเมื่อโมเดลระบุ', /rc-pe/.test(f2) && /คอนกรีตหยาบ 5 ซม./.test(f2) && /แผ่นพลาสติก/.test(f2));
  run(`dsg().slabs['S-WCM'] = { wm: 6 }; S.dsgSlab['S-WCM'] = dsgSlabRun(__G.find(x => x.id === 'S-WCM'))`);
  const f3 = run(`groundFigs(__G.find(x => x.id === 'S-WCM'), S.dsgSlab['S-WCM'])`);
  check('ตะแกรงสำเร็จรูป: ป้าย Ø + เส้นประ', /ตะแกรงสำเร็จรูป Ø6 มม./.test(f3) && /rc-wm/.test(f3), f3.slice(0, 0));
}
// ---- ฐานชิดเขต + คานยึดฐาน (ท12 F2-1A ชิดเขต ยึดกับ F1-1B)
{
  const m3 = JSON.parse(fs.readFileSync(R + 'examples/t12/t12.bm.json', 'utf8'));
  ctx.S.model = m3; ctx.S.boq = { project: {} };
  run(`dsg().crit.qa = 15000; dsg().crit.pcRingN = 1; dsg().crit.pcRingD = 9; var __F = dsgFootList(); dsg().foots['F2-1A'] = { strap: 'F1-1B' };
    S.dsgFoot = {}; __F.forEach(x => { S.dsgFoot[x.id] = dsgFootRun(x); }); S.dsgStrap = {}; var __R = dsgStrapRun(__F.find(x => x.id === 'F2-1A'), __F.find(x => x.id === 'F1-1B'));
    S.dsgStrap['F2-1A'] = __R; S.dsgFoot['F2-1A'] = __R.ext; S.dsgFoot['F1-1B'] = __R.int;`);
  const h = run('strapReport(__R)');
  check('ฐานชิดเขต: แปลน + รูปตัดตามยาว + หน้าตัดคาน ไม่มี NaN', (h.match(/<svg class="rfig/g) || []).length === 3 && !/NaN|undefined/.test(h), (h.match(/.{60}(NaN|undefined)/) || [])[0]);
  check('ฐานชิดเขต: มีแนวเขต + Ld + เหล็กรัดรอบ', /แนวเขตที่ดิน/.test(h) && /Ld /.test(h) && /rc-ring"/.test(h) && /rc-plim/.test(h));
  run(`S.dsgGrp = null; dsgWrite([], [], [], __F.filter(x => x.id === 'F2-1A' || x.id === 'F1-1B'), [], [], [], [])`);
  const re = m3.design.supports['F2-1A'].rebar, ri = m3.design.supports['F1-1B'].rebar, q = ctx.S.dsgStrap['F2-1A'].p;
  check('เขียนลงโมเดล: ฐานชิดเขต bend_up = te + rings (ตรงกับรูป)', re.bend_up === Math.round(q.te * 1000) / 1000 && JSON.stringify(re.rings) === '[1,9]', re);
  check('เขียนลงโมเดล: ฐานใน bend_up = ti + rings', ri.bend_up === Math.round(q.ti * 1000) / 1000 && JSON.stringify(ri.rings) === '[1,9]', ri);
}
console.log(`fig7e: PASS ${pass} · FAIL ${fail}`);
process.exit(fail ? 1 : 0);

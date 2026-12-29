// ก้อน 7e (29 พ.ย. 2569) รูปขยาย: ฐานเข็ม — เหล็กรัดรอบ 2–9 ต้น (ตั้งต้น 1 วง RB9) · ตะแกรงงอขึ้นเต็มความหนา · รูปแปลน/รูปตัด · เขียนลงโมเดลคงเดือย · BOQ
// ใช้สำเนา ท12 ในหน่วยความจำ เปลี่ยนฐานแผ่เป็นฐานเข็ม 1–9 ต้น (ไม่แตะไฟล์ golden)
const vm = require('vm'), fs = require('fs'), path = require('path'), R = path.join(__dirname, '..') + '/';
let pass = 0, fail = 0;
const check = (name, ok, msg) => { if (ok) pass++; else { fail++; console.log('FAIL', name, msg === undefined ? '' : JSON.stringify(msg)); } };
const model = JSON.parse(fs.readFileSync(R + 'examples/t12/t12.bm.json', 'utf8'));
model.design = model.design || {}; model.design.supports = {};   // 7a-2: ฐานที่มีเหล็กตามแบบไม่ถูกเขียนทับ → ทดสอบการเขียนผลออกแบบบนฐานที่ไม่มีเหล็กตามแบบ
const NS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
model.supports.forEach((f, i) => { f.kind = 'pile_cap'; f.piles = { n: NS[i % NS.length], type: 'S-18', length: 12, capacity: 6000 }; });
const dowelId = model.supports[1].id;   // ฐาน 2 ต้น มีเดือยตามแบบ
model.design.supports[dowelId] = { status: 'computed', rebar: { bars_x: [7, 12], bars_y: [7, 12], dowel: [4, 16, 1.1] } };   // ผลเดิมที่มีเดือย (ไม่ใช่ตามแบบ)
const ctx = { console, Math, JSON, Object, Array, Set, Map, Number, String, isFinite, parseFloat, parseInt, Date, RegExp, Error, Infinity, NaN, Promise };
ctx.self = ctx; vm.createContext(ctx);
for (const f of ['lib/version.js', 'lib/rcwsd.js', 'lib/dsggroup.js', 'lib/pilecap.js', 'lib/footsize.js', 'lib/groundslab.js', 'lib/strapret.js', 'lib/qcalc.js', 'lib/rebartk.js', 'boq/rcfig.js'])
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
check('BOQ: รัดรอบฐานเข็ม (ปลอกรอบ 1 วง)', (T.match(/ปลอกรอบ: 1 วง/g) || []).length >= 7);
const tri = P.find(x => O(x.id).r.n === 3);
check('BOQ: ฐาน 3 ต้นใช้ยาวต่อวงสามเหลี่ยม', T.includes(`ปลอกรอบ: 1 วง × ${+O(tri.id).rebar.rings[2].toFixed(4)} = `));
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
// ---- กำแพงกันดิน: ระบายน้ำ (ค่าตั้งต้น Earth) + รูป + เขียนลงโมเดล
{
  const m4 = JSON.parse(fs.readFileSync(R + 'examples/t12/t12.bm.json', 'utf8'));
  ctx.S.model = m4;
  run(`dsg().crit.qa = 15000; dsg().retainsManual = [{ id: 'RW-M1', mark: 'RW-1' }, { id: 'RW-M2', mark: 'RW-2' }];
    dsg().retains = { 'RW-M1': { Df: 0.8 }, 'RW-M2': { H: 2, Hs: 1.8, Lw: 5, B1: 0.5, B2: 1.2, tb: 0.3, tw: 0.2 } };
    var __W = dsgRetainList(); S.dsgRetain = {}; __W.forEach(x => { S.dsgRetain[x.id] = dsgRetainRun(x); });`);
  const d1 = run(`retainDrain(S.dsgRetain['RW-M1'].p, S.dsgRetain['RW-M1'].inp)`), d2 = run(`retainDrain(S.dsgRetain['RW-M2'].p, S.dsgRetain['RW-M2'].inp)`);
  check('กำแพงสูง 3 ม. ยาว 10 (ดินหน้า 0.8): 2 แถวสลับ 5 + 4 รู @2.00 · แถวล่าง 0.15 เหนือดินหน้า', d1.rows === 2 && d1.n1 === 5 && d1.n2 === 4 && Math.abs(d1.z1 - 0.95) < 1e-9 && Math.abs(d1.z2 - 1.95) < 1e-9, d1);
  check('กำแพงสูง 2 ม. (ดินหน้า = หลังฐาน): 1 แถว 2 รู', d2.rows === 1 && d2.n === 2 && Math.abs(d2.z1 - 0.45) < 1e-9, d2);
  check('หินย่อย 3/4" หนา 0.30 สูง Hs − 0.30 − tb', Math.abs(d1.gt - 0.3) < 1e-9 && Math.abs(d1.gh - (3 - 0.3 - 0.4)) < 1e-9, d1);
  const h = run(`retainReport(__W[0], S.dsgRetain['RW-M1'])`);
  check('รายการคำนวณ: หัวข้อระบายน้ำ + รูปตัด + รูปด้าน ไม่มี NaN', /ระบายน้ำหลังกำแพง/.test(h) && (h.match(/<svg class="rfig/g) || []).length === 2 && !/NaN|undefined/.test(h), (h.match(/.{60}(NaN|undefined)/) || [])[0]);
  check('รูปด้าน: วงรูครบ 9 รู', (h.match(/rc-weeph/g) || []).length === 9);
  { const o = run(`S.dsgRetain['RW-M1']`);   // ก้อน C: เหล็กบนส้น
    check('เหล็กบนส้น: มีในรายการคำนวณ + สรุป + รูปตัด (เส้นบนตลอดฐาน)', o.r.sH > 0 && /As บนส้น/.test(h) && /บนส้น .+@/.test(h) && /เหล็กบนวางตรงตลอดฐาน/.test(h), o.r.sH); }
  run(`dsg().retains['RW-M2'].wr = 2; dsg().retains['RW-M2'].gt = 0; S.dsgRetain['RW-M2'] = dsgRetainRun(__W[1])`);
  const d3 = run(`retainDrain(S.dsgRetain['RW-M2'].p, S.dsgRetain['RW-M2'].inp)`);
  check('เลือก 2 แถวเอง + หินหนา 0 = ไม่มีหิน', d3.rows === 2 && d3.gh === 0, d3);
  run(`dsgWrite([], [], [], [], [], [], [], __W)`);
  const rw = (m4.retaining_walls || []).find(w => w.id === 'RW-M1');
  if (ctx.S.dsgRetain['RW-M1'].ok) check('เขียนลงโมเดล: weep n = 9 + gravel t/h + Hs', rw && rw.weep.n === 9 && rw.gravel.t === 0.3 && Math.abs(rw.gravel.h - 2.3) < 1e-9 && rw.Hs === 3, rw);
  const rw2 = (m4.retaining_walls || []).find(w => w.id === 'RW-M2');
  if (ctx.S.dsgRetain['RW-M1'].ok) check('เขียนลงโมเดล: rebar.heel = [dH, sH]', rw.rebar.heel && rw.rebar.heel[1] === ctx.S.dsgRetain['RW-M1'].r.sH, rw.rebar);
  check('เขียนลงโมเดล: ไม่มีหิน → ไม่เขียน gravel', rw2 && !rw2.gravel && rw2.weep.n === d3.n, rw2);
}
console.log(`fig7e: PASS ${pass} · FAIL ${fail}`);
process.exit(fail ? 1 : 0);

// 29 พ.ย. 2569: เขียนผลออกแบบฐานแผ่ลงโมเดล (dsgWrite) — งอขึ้น bend_up = t · เหล็กรัดรอบ · คงเหล็กเดือยเดิม · BOQ (RebarTk) คิดครบ
const vm = require('vm'), fs = require('fs'), path = require('path'), R = path.join(__dirname, '..') + '/';
let pass = 0, fail = 0;
const check = (name, ok, msg) => { if (ok) pass++; else { fail++; console.log('FAIL', name, msg === undefined ? '' : JSON.stringify(msg)); } };
const model = JSON.parse(fs.readFileSync(R + 'examples/t12/t12.bm.json', 'utf8'));
const ctx = { console, Math, JSON, Object, Array, Set, Map, Number, String, isFinite, parseFloat, parseInt, Date, RegExp, Error, Infinity, NaN, Promise };
ctx.self = ctx; vm.createContext(ctx);
for (const f of ['lib/version.js', 'lib/rcwsd.js', 'lib/dsggroup.js', 'lib/pilecap.js', 'lib/footsize.js', 'lib/groundslab.js', 'lib/strapret.js', 'lib/steelconn.js', 'lib/steelsec_data.js', 'lib/steelsec.js', 'lib/steelasd.js', 'lib/steelchk.js', 'lib/qcalc.js', 'lib/rebartk.js', 'boq/rcfig.js'])
  vm.runInContext(fs.readFileSync(R + f, 'utf8'), ctx, { filename: f });
ctx.__model = model;
vm.runInContext(`var S = { model: __model, boq: { project: {} } }, __out = { innerHTML: '' }, __toast = [];
  function $(q){ return null } function $$(){return []} function esc(s){return String(s ?? '')} function toast(t){ __toast.push(t) } function autosave(){} function renderAll(){} function renderClash(){}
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
{   // โมเมนต์ที่ท้องฐาน = M + H·t และแรงถอน ≤ 0.6 × (ฐาน + ดิน) เทียบคิดมือจากแรงปฏิกิริยา
  // แรงลม 70% (มยผ.1311-50 รูป ข.1 ข้อ 5): คิดมือ = ผลรวม ตัวคูณ × แรงรายกรณี กรณีลมคูณ 0.7
  const rr = model.results.reactions, react = (id, tag, k = 0.7) => { const q = rr[model.supports.find(z => z.id === id).node], C = model.combos.find(c => c.id === tag).factors; return [0, 1, 2, 3, 4, 5].map(i => Object.entries(C).reduce((t, [c, f]) => t + q[c][i] * f * (/^W/.test(c) ? k : 1), 0)); };
  const bad = F.filter(x => (x.sets || []).some(s => { const v = react(x.id, s.tag); return Math.abs(s.P - v[2]) > 0.01 || Math.abs(s.Mx - (Math.abs(v[3]) + Math.abs(v[1]) * x.t)) > 0.01 || Math.abs(s.My - (Math.abs(v[4]) + Math.abs(v[0]) * x.t)) > 0.01; }));
  check('โมเมนต์ที่ท้องฐานรวมแรงราบ × ความหนา', F.every(x => (x.sets || []).length) && !bad.length, bad.map(x => x.id));
  const x = F.find(q => q.id === 'F2-4A'), o = ctx.S.dsgFoot[x.id], W = 0.9 * 0.9 * (0.25 * 2400 + (x.Df - 0.25) * 1800);
  check('แรงถอน F2-4A แรงลม 70% ≤ 0.6W → ผ่าน (แรงลมเต็มค่าเกิน)', Math.abs(o.up.W - W) < 0.1 && Math.abs(o.up.T + react(x.id, o.up.tag)[2]) < 0.01 && o.up.T <= 0.6 * W && -react(x.id, o.up.tag, 1)[2] > 0.6 * W && o.ok, [o.up, W]);
  const big = run(`(() => { const x = __F.find(q => q.id === 'F2-4A'); return dsgFootUpAdd(Object.assign({}, x, { uplift: { T: 1500, tag: 'T' } }), { r: {}, ok: true, inp: {} }); })()`); check('แรงถอนเกิน 0.6W → ไม่ผ่าน', !big.ok && /แรงถอน/.test(big.error), big);
  check('ท12 ฐานไม่ผ่านที่ qa 10,000 = F1-2B F1-3B', run(`(() => { const q = dsg().crit.qa; dsg().crit.qa = 10000; const r = dsgFootList().filter(x => !dsgFootRun(x).ok).map(x => x.id).join(); dsg().crit.qa = q; return r; })()`) === 'F1-2B,F1-3B');
}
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
const txt = JSON.stringify(T).match(new RegExp(`ปลอกรอบ: 1 วง × [\\d.]+`, 'g')) || [];
check('ถอดปริมาณคิดเหล็กรัดรอบ (ปลอกรอบ 1 วง × 2(B+D) − 8c)', txt.length >= ok.length, txt.length);
check('ถอดปริมาณคิดหักขึ้น 2×t', new RegExp(`หักขึ้น 2 × ${rb.bend_up}`).test(JSON.stringify(T)));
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
{ // 7a-2 ก้อน 4: ฐานไม่มีเหล็กตามแบบ → เดือยอัตโนมัติจากเหล็กยืนตอม่อ (ขางอ 12Ø + t − หุ้ม + ทาบ max(0.007·fy·Ø, 30 ซม.))
  const fx = run(`__F.find(x => x.id === '${fid}')`), cm = drawing.members[fx.col] && drawing.members[fx.col].rebar.main, dw = model.design.supports[fid].rebar.dowel;
  const db = cm[1] / 10, L = Math.round((12 * db / 100 + fx.t - 0.075 + Math.max(0.007 * 4000 * db, 30) / 100) * 1000) / 1000;
  check('เดือยอัตโนมัติ = จำนวน/ขนาดเหล็กยืนตอม่อ + ยาวตามสูตร', dw && dw[0] === Math.max(4, cm[0]) && dw[1] === Math.max(12, cm[1]) && Math.abs(dw[2] - L) < 1e-9, [dw, cm, L]);
  check('บรรทัดเดือยใต้ฐาน = เขียนไว้แล้ว', /เดือย \d+-/.test(run(`dsgDowelLine(__F.find(x => x.id === '${fid}'))`)));
}
check('ฐานอื่นยังเป็นตามแบบ', Object.keys(drawing.supports).filter(k => k !== fid).every(k => model.design.supports[k].status === 'from_drawing'));
// เปิดโมเดลซ้ำ: ผลที่เคยเขียนทับ (ค้างในเบราว์เซอร์) ไม่ใส่กลับทับเหล็กตามแบบ
model.design = JSON.parse(JSON.stringify(drawing));
run(`dsg().applied = { '${cid}': { rebar: { main: [8, 25] }, status: 'computed' } }; dsg().appliedSup = { '${fid}': { rebar: { bars_x: [9, 20] }, status: 'computed' } }; var __n = dsgOnLoad()`);
check('dsgOnLoad: ไม่ทับเหล็กตามแบบ + ล้างผลค้าง', !run('__n') && JSON.stringify(model.design) === JSON.stringify(drawing) && !ctx.dsg().applied[cid] && !ctx.dsg().appliedSup[fid]);
(async () => {
// ---- 7a-2 ก้อน 2: เลือกเหล็กเองรายชนิด (ทุกชิ้นมีชนิด · แทนตามแบบ · สำรอง/คืนตามแบบ)
model.design = JSON.parse(JSON.stringify(drawing));
const regroup = () => run(`S.dsgFoot = {}; __F.forEach(x => { S.dsgFoot[x.id] = dsgFootRun(x); }); S.dsgCol = {}; __C.forEach(x => { S.dsgCol[x.id] = dsgColRun(x); });
  S.dsgOut = {}; __B.forEach(b => { S.dsgOut[b.id] = dsgRun(b); }); S.dsgPile = {}; dsgGroups(__C, __F, __B, []); dsgApplyPicks();`);
run(`dsg().pick = {}; dsg().appliedPick = {}`); regroup();
const allIds = run(`__B.map(x => x.id).concat(__C.map(x => x.id), __F.map(x => x.id))`);
check('ทุกชิ้นมีชนิด (รวมชิ้นที่ออกแบบไม่ผ่าน)', allIds.every(id => run(`!!dsgGroupOf('${id}')`)), allIds.filter(id => !run(`!!dsgGroupOf('${id}')`)));
const gC = run(`dsgGroupOf('PD-1C')`), kC = run(`dsgPickKey(dsgGroupOf('PD-1C'))`);
check('ตอม่อ PD-1C (ตามแบบไม่ผ่าน) อยู่ในชนิด', !!gC, gC && gC.name);
run(`dsg().pick['${kC}'] = { on: true, kind: 'col', d: 20, nx: 3, ny: 3, dt: 9, s: 0.15, nt: 2 }`); regroup();
const oC = ctx.S.dsgCol['PD-1C'];
check('เลือกเอง: ผลเสาใช้เหล็กที่เลือก (manual, 8-DB20)', oC.manual && oC.d.dMain === 20 && oC.d.nX === 6 && oC.rebar.main[0] === 8, oC.d);
check('เลือกเอง: ตรวจทุกชิ้นในชนิด (pickRes)', Object.keys(run(`dsgGroupOf('PD-1C').pickRes`)).length === run(`dsgGroupOf('PD-1C').ids.length + (dsgGroupOf('PD-1C').extra || []).length`));
check('บรรทัด ลง BOQ = เลือกเอง แทนเหล็กตามแบบ', /เลือกเอง<\/b> \(ชนิด/.test(run(`dsgSrcLine('col', __C.find(x => x.id === 'PD-1C'), S.dsgCol['PD-1C'])`)) && /แทนเหล็กตามแบบ/.test(run(`dsgSrcLine('col', __C.find(x => x.id === 'PD-1C'), S.dsgCol['PD-1C'])`)));
check('รายการคำนวณเสาใช้เหล็กที่เลือก', /DB ?20/.test(run(`colReport(__C.find(x => x.id === 'PD-1C'), S.dsgCol['PD-1C'])`)));
const pickIds = run(`dsgGroupOf('PD-1C').ids.concat(dsgGroupOf('PD-1C').extra || [])`);
await run(`__toast.length = 0; dsgWrite(__B, [], __C, __F, [], [], [], [])`);
const eC = model.design.members['PD-1C'];
check('เขียน: status manual + เหล็กที่เลือก + สำรองเหล็กตามแบบ', eC.status === 'manual' && JSON.stringify(eC.rebar.main) === '[8,20]' && JSON.stringify(eC.rebar.stirrup) === '[9,0.15]' && JSON.stringify(eC.drawing) === JSON.stringify(drawing.members['PD-1C']), eC);
check('เขียน: ปลอก 2 วง → inner_ties 1 วง RB9 ยาวรอบวง 0.3–1.0 ม.', eC.rebar.inner_ties && eC.rebar.inner_ties.length === 1 && eC.rebar.inner_ties[0][0] === 9 && eC.rebar.inner_ties[0][1] > 0.3 && eC.rebar.inner_ties[0][1] < 1, eC.rebar);
check('เขียน: ทุกชิ้นในชนิดเป็นเลือกเอง', pickIds.every(id => model.design.members[id].status === 'manual'));
check('เขียน: ชิ้นอื่นยังตามแบบ', Object.keys(drawing.members).filter(id => !pickIds.includes(id)).every(id => JSON.stringify(model.design.members[id]) === JSON.stringify(drawing.members[id])));
{ // โมเดลที่มีเหล็กเลือกเอง (status manual + drawing + inner_ties) ต้องผ่าน schema/validate.py
  const f = require('path').join(require('os').tmpdir(), 'dsgwrite_manual.bm.json'); require('fs').writeFileSync(f, JSON.stringify(model));
  let out = ''; try { out = require('child_process').execFileSync('python3', [require('path').join(__dirname, 'validate.py'), f], { encoding: 'utf8' }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
  check('validate.py: โมเดลเหล็กเลือกเองผ่าน schema', !/schema design\//.test(out), out.split('\n').filter(l => /schema/.test(l)).slice(0, 3).join(' | '));
}
check('toast แจ้งเหล็กเลือกเอง', /เหล็กเลือกเอง \d+ ชิ้น/.test(ctx.__toast.join(' ')), ctx.__toast);
const T2 = JSON.stringify(ctx.RebarTk.compute(model));
check('BOQ ใช้เหล็กเลือกเอง (เหล็กยืน 8 เส้น)', /เหล็กยืน: 8 เส้น/.test(T2));
check('BOQ คิดปลอกใน', /ปลอกใน: \d+ วง/.test(T2));
check('การ์ดเสา: ชื่อปลอกตามขนาด (ไม่มี "RB 6" แบบเก่า)', !/ปลอก RB \d/.test(run('colCard(__C)')));
// เปิดโมเดลซ้ำจากไฟล์ (ตามแบบ) → ใส่เหล็กเลือกเองกลับ พร้อมสำรองตามแบบ
model.design = JSON.parse(JSON.stringify(drawing));
run('dsgOnLoad()');
check('dsgOnLoad: ใส่เหล็กเลือกเองกลับ + สำรองตามแบบ', model.design.members['PD-1C'].status === 'manual' && JSON.stringify(model.design.members['PD-1C'].drawing) === JSON.stringify(drawing.members['PD-1C']));
// คาน + ฐาน เลือกเอง
const kB = run(`dsgPickKey(dsgGroupOf('GB-25'))`), kF = run(`dsgPickKey(dsgGroupOf(__F[0].id))`), f0 = run('__F[0].id');
run(`dsg().pick['${kB}'] = { on: true, kind: 'beam', top: [3, 16], bot: [3, 16], et: [0, 16], eb: [1, 16], side: [0, 12], st: [6, 0.1, 0.15], dbl: '', de: '' };
  dsg().pick['${kF}'] = { on: true, kind: 'foot', dx: 16, sx: 0.15, dy: 16, sy: 0.15 }`); regroup();
check('คานเลือกเอง: ผลคานใช้เหล็กที่เลือก', ctx.S.dsgOut['GB-25'].manual && JSON.stringify(ctx.S.dsgOut['GB-25'].rebar.bot) === '[3,16]');
check('ฐานเลือกเอง: ผลฐานใช้เหล็กที่เลือก', ctx.S.dsgFoot[f0].manual && ctx.S.dsgFoot[f0].p.dLong === 16);
await run(`dsgWrite(__B, [], __C, __F, [], [], [], [])`);
const eB = model.design.members['GB-25'], eF = model.design.supports[f0];
check('เขียนคาน: manual + ปลอก @0.10/0.15 + เสริมล่าง', eB.status === 'manual' && JSON.stringify(eB.rebar.stirrup) === '[6,0.1,0.15]' && JSON.stringify(eB.rebar.extra_bot) === '[1,16]', eB.rebar);
run(`dsg().pick['${kF}'].dw = 'own'; dsg().pick['${kF}'].dn = 6; dsg().pick['${kF}'].dd = 20; dsg().pick['${kF}'].dl = 1.2`); regroup();
await run(`dsgWrite(__B, [], __C, __F, [], [], [], [])`);
check('เดือยกำหนดเองในชนิดฐาน → [6, 20, 1.2]', JSON.stringify(model.design.supports[f0].rebar.dowel) === '[6,20,1.2]', model.design.supports[f0].rebar.dowel);
check('บรรทัดเดือย = กำหนดเอง', /กำหนดเอง/.test(run(`dsgDowelLine(__F.find(x => x.id === '${f0}'))`)));
run(`dsg().pick['${kF}'].dw = ''`); regroup(); await run(`dsgWrite(__B, [], __C, __F, [], [], [], [])`);
check('เขียนฐาน: manual + DB16 + คงเดือย/งอขึ้น/รัดรอบ', eF.status === 'manual' && eF.rebar.bars_x[1] === 16 && JSON.stringify(eF.rebar.dowel) === JSON.stringify(drawing.supports[f0].rebar.dowel) && eF.rebar.bend_up > 0 && !!eF.rebar.rings, eF.rebar);
// เอาติ๊กออก + เขียนใหม่ → คืนตามแบบ
run(`dsg().pick['${kC}'].on = false; dsg().pick['${kB}'].on = false; dsg().pick['${kF}'].on = false`); regroup();
await run(`__toast.length = 0; dsgWrite(__B, [], __C, __F, [], [], [], [])`);
check('เอาติ๊กออก → คืนเหล็กตามแบบทุกชิ้น', JSON.stringify(model.design.members) === JSON.stringify(drawing.members) && JSON.stringify(model.design.supports) === JSON.stringify(drawing.supports));
check('คืนแล้วล้างเหล็กเลือกเองที่ค้าง', !Object.keys(ctx.dsg().appliedPick).length && /คืนเหล็กตามแบบ/.test(ctx.__toast.join(' ')), ctx.__toast);
// 7a-2 ก้อน 3: พื้น/กำแพง เลือกเหล็กเองรายชิ้น
const slId = model.slabs[0].id; model.slabs[0].kind = 'cast';   // ท12 มีแต่พื้นวางบนดิน → สมมติแผ่นแรกเป็นพื้นหล่อในที่ (สำเนาในหน่วยความจำ)
run(`dsg().slabs['${slId}'] = { LL: 200 }; __S = dsgSlabList(); S.dsgSlab = {}; __S.forEach(x => { S.dsgSlab[x.id] = dsgSlabRun(x); })`);
const sl0 = run(`(__S.find(x => S.dsgSlab[x.id] && S.dsgSlab[x.id].r && x.kind === 'cast' && !(S.dsgSlab[x.id].inp || {}).wm) || {}).id`);
if (sl0) {
  run(`dsg().pickEl = { 'slab|${sl0}': { on: true, dA: 12, sA: 0.15, dB: 9, sB: 0.2 } }; S.dsgSlab['${sl0}'] = dsgSlabRun(__S.find(x => x.id === '${sl0}'))`);
  const os = ctx.S.dsgSlab[sl0];
  check('พื้นเลือกเอง: ผลใช้เหล็กที่เลือก (manual)', os.manual && os.d.dm === 12 && os.d.sA === 0.15, os.d);
  check('พื้นเลือกเอง: แถวเลือก + บรรทัด ลง BOQ', /data-pke="slab\|/.test(run(`slabCard(__S)`)) && /เลือกเอง/.test(run(`dsgSrcLine('slab', __S.find(x => x.id === '${sl0}'), S.dsgSlab['${sl0}'])`)));
  await run(`dsgWrite([], __S, [], [], [], [], [], [])`);
  const es = model.design.slabs[sl0];
  check('เขียนพื้น: manual + สำรองตามแบบ + mesh_xy DB/RB12@0.15', es.status === 'manual' && JSON.stringify(es.drawing) === JSON.stringify(drawing.slabs[sl0]) && JSON.stringify(Object.values(es.rebar.mesh_xy).find(v => v[0] === 12)) === '[12,0.15]', es);
  run(`dsg().pickEl['slab|${sl0}'].on = false; S.dsgSlab['${sl0}'] = dsgSlabRun(__S.find(x => x.id === '${sl0}'))`);
  await run(`dsgWrite([], __S, [], [], [], [], [], [])`);
  check('พื้น: เอาติ๊กออก → คืนตามแบบ', JSON.stringify(model.design.slabs[sl0]) === JSON.stringify(drawing.slabs[sl0]));
} else check('มีพื้นหล่อในที่ให้ทดสอบ', false);
run(`dsg().crit.qa = 15000; dsg().retainsManual = [{ id: 'RW-M1', mark: 'RW-1' }]; dsg().retains = { 'RW-M1': { H: 2, tw: 0.2, tb: 0.25, B1: 0.5, B2: 1.2, Lw: 5 } }; var __W = dsgRetainList(); S.dsgRetain = {}; __W.forEach(x => { S.dsgRetain[x.id] = dsgRetainRun(x); })`);
run(`dsg().pickEl = dsg().pickEl || {}; dsg().pickEl['retain|RW-M1'] = { on: true, dW: 16, sW: 0.2, dB: 16, sB: 0.2, dT: 12, sT: 0.25, dH: 12, sH: 0.2 }; S.dsgRetain['RW-M1'] = dsgRetainRun(__W[0])`);
const ow = ctx.S.dsgRetain['RW-M1'];
check('กำแพงเลือกเอง: ใช้เหล็กที่เลือก (fix)', ow.manual && ow.p.fix && ow.p.dW === 16, ow.p);
check('กำแพงเลือกเอง: มีแถวเลือก', /data-pke="retain\|RW-M1"/.test(run('retainCard(__W)')));
await run(`dsgWrite([], [], [], [], [], [], [], __W)`);
check('เขียนกำแพง: เหล็กผนัง DB16 @0.20', JSON.stringify((model.retaining_walls || [])[0].rebar.wall) === '[16,0.2]', (model.retaining_walls || [])[0]);
// R3 (2 ธ.ค. 2569): กำแพงชีต yut — ชิดเขต L และบนเข็ม
run(`dsg().retainsManual.push({ id: 'RW-M2', mark: 'RW-2' }, { id: 'RW-M3', mark: 'RW-3' });
  Object.assign(dsg().retains, { 'RW-M2': { rwt: 'L', H: 2.3, Hs: 2.3, tw: 0.3, t1: 0.2, tb: 0.3, B2: 1.6, Lw: 8, Df: 0.6 }, 'RW-M3': { rwt: 'pile', H: 3.2, Hs: 3.2, tw: 0.35, t1: 0.15, tb: 0.4, B2: 1.8, Lw: 9.5, cap: 20000, at: 1.5, Df: 0.8, pile: 3, len: 8 } });
  __W = dsgRetainList(); S.dsgRetain = {}; __W.forEach(x => { S.dsgRetain[x.id] = dsgRetainRun(x); })`);
const oL = ctx.S.dsgRetain['RW-M2'], oP = ctx.S.dsgRetain['RW-M3'];
check('กำแพง L: คำนวณชีต yut (มีตรวจ X ≥ B/3)', oL.yut === 'L' && oL.r && oL.r.checks.some(c => c.code === 'x3'), oL.need || oL.error);
check('กำแพงบนเข็ม: แรงในเข็ม + เหล็กด้านดินช่วงบน', oP.yut === 'pile' && oP.r && oP.r.Pmax > 0 && oP.r.bars.M, oP.need || oP.error);
const cardY = run('retainCard(__W)');
check('การ์ด: เลือกชนิด + แถวเสาเข็ม + ไม่มี NaN', /data-wf="rwt"/.test(cardY) && /data-wf="cap"/.test(cardY) && !/NaN|undefined/.test(cardY), (cardY.match(/NaN|undefined/) || [])[0]);
const repP = run(`retainReport(__W[2], S.dsgRetain['RW-M3'])`), repL = run(`retainReport(__W[1], S.dsgRetain['RW-M2'])`);
check('รายการคำนวณ + รูป (เข็ม/ชิดเขต) ไม่มี NaN', /รูปตัดกำแพงกันดินบนเสาเข็ม/.test(repP) && /rc-pilec/.test(repP) && /รูปตัดกำแพงกันดินชิดเขต/.test(repL) && !/NaN|undefined/.test(repP + repL), ((repP + repL).match(/.{40}(NaN|undefined).{20}/) || [])[0]);
run(`dsg().pickEl['retain|RW-M3'] = Object.assign(dsgElPickInit('retain', S.dsgRetain['RW-M3']), { sW: 0.1 }); S.dsgRetain['RW-M3'] = dsgRetainRun(__W[2])`);
check('บนเข็มเลือกเหล็กเอง: ตรวจ fix ระยะ 0.10', ctx.S.dsgRetain['RW-M3'].manual && ctx.S.dsgRetain['RW-M3'].r.bars.W.s === 0.1, ctx.S.dsgRetain['RW-M3'].r.bars.W);
await run(`dsgWrite([], [], [], [], [], [], [], __W)`);
{ const wL = model.retaining_walls.find(w => w.id === 'RW-M2'), wP = model.retaining_walls.find(w => w.id === 'RW-M3');
  check('เขียน L: type/t1/B1 = 0 + เหล็ก 6 ชนิด', wL && wL.type === 'L' && wL.t1 === 0.2 && wL.B1 === 0 && ['wall', 'out', 'horiz', 'heel', 'base', 'temp'].every(k => wL.rebar[k]), wL);
  const lap = Math.max(0.007 * 4000 * wP.rebar.wall[0] / 10, 30) / 100;
  check('เขียนเข็ม: ตัดช่วงล่าง h/2 + ทาบ · ช่วงบนเริ่ม h/2 · เดือย tb − หุ้ม + ฝัง', wP && wP.type === 'pile' && Math.abs(wP.rebar.wall[2] - (1.4 + lap)) < 1e-3 && wP.rebar.mid[2] === 1.4
    && wP.piles.rows === 2 && wP.piles.type === 'I-26' && Math.abs(wP.piles.dowel[2] - (0.4 - 0.075 + Math.max(0.007 * 4000 * 1.2, 30) / 100)) < 1e-3, wP);
  check('v8.25 เขียนเข็ม size + รูระบาย z (วาด 3D)', wP.piles.size > 0 && (!wP.weep || (Array.isArray(wP.weep.z) && wP.weep.z.length === wP.weep.rows)), { piles: wP.piles, weep: wP.weep });
  const pr = ctx.RebarTk.computePiles(model).find(r => r.key === 'pile_I-26_8');
  check('BOQ เข็มกำแพง 2 × (ปัดขึ้น(9.5/1.5) + 1) = 16 ต้น', pr && pr.by_src['RW-M3'] === 16, pr);
  const fs2 = require('fs'), os2 = require('os'), f = path.join(fs2.mkdtempSync(path.join(os2.tmpdir(), 'rwy-')), 'm.bm.json');
  fs2.writeFileSync(f, JSON.stringify(model)); let vok = true; try { require('child_process').execFileSync('python3', [R + 'tools/validate.py', f], { stdio: 'pipe' }); } catch (e) { vok = /ไม่ผ่าน/.test(String(e.stdout)) ? String(e.stdout).split('\n').filter(l => /schema|retaining/.test(l)).join(' ') : true; }
  check('โมเดลที่มีกำแพง yut ผ่าน schema', vok === true || vok === '', vok); }
const gh = run('grpCard()');
check('การ์ดจัดกลุ่มมีปุ่มเลือกเหล็ก + ชิ้นไม่ผ่าน/ไม่มีแรง', /data-pkopen/.test(gh) && !/-Infinity|NaN|undefined/.test(gh), (gh.match(/-Infinity|NaN|undefined/) || [])[0]);
run(`dsg().pickOpen = '${kC}'; dsg().pick['${kC}'].on = true`); regroup();
const ph = run('grpCard()');
check('แถวเลือกเหล็กของชนิด: ช่องเลือก + ผลรายชิ้น', /data-pkg=/.test(ph) && /data-pkf="nx"/.test(ph) && /rc-pickres/.test(ph) && !/NaN|undefined/.test(ph));
console.log(`dsgwrite: PASS ${pass} · FAIL ${fail}`);
process.exit(fail ? 1 : 0);
})();

// M6 ก้อน 5: หน้าออกแบบอย่างง่าย (boq/simple.js) — โหลดใน vm (ไม่มี DOM) แล้วเรียกฟังก์ชันคำนวณ/รายการคำนวณตรง
const vm = require('vm'), fs = require('fs'), path = require('path'), R0 = path.join(__dirname, '..') + '/';
let pass = 0, fail = 0;
const check = (name, ok, msg) => { if (ok) pass++; else { fail++; console.log('FAIL', name, msg === undefined ? '' : JSON.stringify(msg)); } };
const near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;
const ctx = { console, Math, JSON, Object, Array, Set, Map, Number, String, isFinite, parseFloat, parseInt, Date, RegExp, Error, Infinity, NaN };
ctx.self = ctx; vm.createContext(ctx);
for (const f of ['lib/version.js', 'lib/rcwsd.js', 'lib/dsggroup.js', 'lib/pilecap.js', 'lib/groundslab.js', 'lib/strapret.js', 'lib/steelconn.js', 'lib/steelsec_data.js', 'lib/steelsec.js', 'lib/steelasd.js', 'lib/steelchk.js', 'lib/roofsimple.js', 'lib/wind1311_data.js', 'lib/wind1311.js', 'boq/rcfig.js', 'boq/simpfig.js'])
  vm.runInContext(fs.readFileSync(R0 + f, 'utf8'), ctx, { filename: f });
vm.runInContext(`var S = { model: null, boq: {} }, __box = { innerHTML: '' }, __out = { innerHTML: '' };
  function $(q){ return q === '#dsg-printout' ? __out : null } function $$(){return []} function esc(s){return String(s ?? '')} function toast(){} function autosave(){}
  var document = { body: { classList: { add(){}, remove(){}, toggle(){} } }, getElementById(){ return null } }; function setTimeout(){} function clearTimeout(){} var window = { addEventListener(){} };`, ctx);
vm.runInContext(fs.readFileSync(R0 + 'boq/design.js', 'utf8').replace(/^'use strict';/m, ''), ctx, { filename: 'design.js' });
vm.runInContext(fs.readFileSync(R0 + 'boq/simple.js', 'utf8').replace(/^'use strict';/m, ''), ctx, { filename: 'simple.js' });
const run = js => vm.runInContext(js, ctx);
const RS = ctx.RoofSimple;

// จั่ว (ค่าตั้งต้น)
const R = run('simpRoofDef(1)');
check('ค่าตั้งต้นลม: ภูมิประเทศ A (มยผ.1311 ข้อ 2.4.1 V ≤ 25)', R.wind.terrain === 'A');
R.wind.terrain = 'B';   // ทดสอบเดิมด้านล่างคิดที่ภูมิประเทศ B
check('ค่าตั้งต้น: ความชันกำหนดด้วย h 1 ม. → θ = atan(1/4)', R.slopeBy === 'h' && near(R.deg, Math.atan(1 / 4) * 180 / Math.PI, 1e-3), R.deg);
// ลมอัตโนมัติ (ก้อน 6c): โครงหลักจากตาราง ค-3 รวมขอบ E · แปจาก ค-7 โซนขอบ A = D×s
let A = ctx.simpRoofRun(R);
const W0 = ctx.Wind1311.roof(Object.assign({}, R.wind, { shape: 'gable', deg: R.deg, rise: A.g.rise, D: 1, s: 1 }));
check('ลมตั้งต้น = ตาราง ค อัตโนมัติ (จันทันใช้ค่าโครงหลัก แปใช้ค่าองค์อาคารย่อย)', W0.ok && A.res.rafter.p.Wd === W0.main.Wd && A.res.rafter.p.Wu === W0.main.Wu
  && A.res.purlin.p.Wd === W0.purlin.Wd && A.res.purlin.p.Wu === W0.purlin.Wu && W0.purlin.Wu > W0.main.Wu, [W0.main, W0.purlin.Wd, W0.purlin.Wu]);
check('ลม θ ≥ 7° → h = อะเส 3 + h/2 = 3.5 · Ce ภูมิประเทศ B = 0.7', near(W0.h, 3.5) && near(W0.ce, 0.7) && near(W0.k, 0.7));
R.WdP = 40; A = ctx.simpRoofRun(R);
check('พิมพ์ Wd แปทับ → แปใช้ค่าที่พิมพ์ Wu ยังอัตโนมัติ', A.res.purlin.p.Wd === 40 && A.res.purlin.p.Wu === W0.purlin.Wu && A.wsrc.WdP && !A.wsrc.WuP);
R.WdP = '';
R.slopeBy = 'deg'; R.deg = 15; R.Wd = 0; R.Wu = 0;   // ชุดทดสอบเดิม: มุม 15° ไม่มีลม
A = ctx.simpRoofRun(R);
check('จั่ว: ชิ้น = แป จันทัน ตะเฆ่ราง อกไก่ อะเส', JSON.stringify(A.keys) === JSON.stringify(['purlin', 'rafter', 'valley', 'ridge', 'plate']), A.keys);
check('จั่ว: ตะเฆ่รางปิดตั้งต้น → คำนวณ 4 ชิ้น', A.n === 4 && !A.res.valley, A.n);
const raf = A.res.rafter.o;
check('จันทันได้น้ำหนักแปจากหน้าตัดแป', near(A.res.rafter.p.wp, ctx.SteelSec.props('C100x50x20x2.3').w));
check('จันทัน H จากมุม', near(raf.th, 15, 1e-3));
const qR = RS.loadFromRafter(raf, 'ridge'), qP = RS.loadFromRafter(raf, 'plate');
check('อกไก่ q = 2R/D อัตโนมัติ', ['D', 'Lr', 'Wd', 'Wu'].every(c => near(A.res.ridge.p.q[c], qR[c])), A.res.ridge.p.q);
check('อะเส q = R ล่าง/D', ['D', 'Lr'].every(c => near(A.res.plate.p.q[c], qP[c])));
check('อกไก่/อะเส Lb = D', A.res.ridge.p.Lb === 1 && A.res.plate.p.Lb === 1);
check('เตือนยังไม่ใส่ลม', A.warn.some(w => /ลม/.test(w)));
check('ทุกชิ้นมีผล + เสนอหน้าตัด', Object.values(A.res).every(x => x.o.res && x.sug), Object.keys(A.res));
check('แป = RoofSimple.purlin ตรง', near(A.res.purlin.o.ratio, RS.purlin(A.res.purlin.p).ratio));

// ลม + แก้แรงเอง + Lb เอง
R.Wd = 15; R.Wu = 60; R.m.ridge.q = { D: 100 }; R.m.plate.Lb = 0.5;
A = ctx.simpRoofRun(R);
check('ใส่ลมแล้วไม่เตือน', !A.warn.length);
check('แก้ D อกไก่เอง → ใช้ค่ากรอก ส่วนอื่นอัตโนมัติ', A.res.ridge.p.q.D === 100 && A.res.ridge.qSrc.D === 'กรอกเอง' && A.res.ridge.qSrc.Lr === 'อัตโนมัติ' && A.res.ridge.p.q.Wu < 0);
check('Lb อะเสกรอกเอง', A.res.plate.p.Lb === 0.5);
check('ลมยก → จันทันมีแถวปีกล่าง', A.res.rafter.o.res.rows.some(r => r.combo === '.6D+Wu' && /ปีกล่าง/.test(r.LbHow)));
check('8 ชุดผสม', RS.COMBOS.length === 8 && A.res.ridge.o.res.rows.length === 8);

// ปั้นหยา
R.shape = 'hip'; delete R.m.ridge.q; delete R.m.plate.Lb;
A = ctx.simpRoofRun(R);
check('ปั้นหยา: มีตะเฆ่สัน', A.keys.includes('hip') && A.res.hip, A.keys);
const hq = RS.hipLoad(A.res.rafter.o);
check('ตะเฆ่ q = 2R/(D√2)', near(A.res.hip.p.q.Lr, hq.Lr) && near(hq.Lr, 2 * A.res.rafter.o.R.Lr.top / Math.SQRT2, 1e-3));
check('ตะเฆ่ ช่วงราบ = จันทัน×√2', near(A.res.hip.p.L2 + A.res.hip.p.L3, (R.L4 + R.L3) * Math.SQRT2));
check('ตะเฆ่ มุมน้อยกว่าจันทัน', A.res.hip.o.th < 15 && A.res.hip.o.th > 10, A.res.hip.o.th);

// เพิง
R.shape = 'shed'; R.L4 = 6;
A = ctx.simpRoofRun(R);
check('เพิง: ชิ้น = แป จันทัน ตะเฆ่ราง คานบน อะเส (ไม่มีอกไก่/ตะเฆ่สัน)', JSON.stringify(A.keys) === JSON.stringify(['purlin', 'rafter', 'valley', 'high', 'plate']), A.keys);
check('คานบนเพิง q = R บน/D (ข้างเดียว)', near(A.res.high.p.q.Lr, A.res.rafter.o.R.Lr.top / R.D, 1e-3));
check('เพิง จันทันช่วงใน 6 ม. ตามลาด', near(A.res.rafter.o.l, 6 / Math.cos(15 * Math.PI / 180), 1e-3), A.res.rafter.o.l);
R.m.high.on = false;
A = ctx.simpRoofRun(R);
check('ปิดชิ้น → ไม่คำนวณ', !A.res.high && A.n === 3);

// ลม: เพิงชันเกิน 5° ยังไม่รองรับ · ปั้นหยาใช้ตารางเดียวกับจั่ว · โครงการเก่า
{
  const S5 = run('simpRoofDef(2)'); S5.shape = 'shed'; S5.slopeBy = 'deg'; S5.deg = 10; S5.wind.terrain = 'B';
  const A5 = ctx.simpRoofRun(S5);
  const q = ctx.Wind1311.qRef(25), k5 = q * 0.7, Am = 1 * A5.g.slopeLen;   // ชัน ≤ 10° → h = อะเส 3 ม. Ce 0.7
  const cMin = Math.min(...['c1', 'c', 's1', 's', 'r'].map(z => { const P = ctx.Wind1311.FIG_B7.lo[z], t = Math.min(Math.max(Math.log10(Am / P[0][0]) / Math.log10(P[1][0] / P[0][0]), 0), 1); return P[0][1] + (P[1][1] - P[0][1]) * t; }));
  check('เพิงชัน 10° → รูป ข.7 โครงหลัก Wu = q·Ce·(−CpCg min + 2×0.7) ที่ A = D × ยาวลาด (Earth รับค่าแล้ว ไม่เตือน)', near(A5.wMain.Wu, k5 * (-cMin + 1.4), 1e-3) && !A5.warn.some(w => /รอตรวจ/.test(w)), [A5.wMain, k5 * (-cMin + 1.4), A5.warn]);
  check('สูตรรูป ข.7 ตรวจย้อนตาราง ค-7 กลาง A 1: (0.5+1.4)q = 75.7 · (−1.85−1.4)q = −129.5', near((0.5 + 1.4) * q, 75.7, 0.05) && near((-1.85 - 1.4) * q, -129.5, 0.1));
  S5.deg = 35; check('เพิงชันเกิน 30° → กรอกเอง', !ctx.simpRoofRun(S5).wind.ok && ctx.simpRoofRun(S5).wMain.Wu === 0); S5.deg = 10;
  S5.deg = 3; const A3 = ctx.simpRoofRun(S5);
  check('เพิงชัน 3° → ใช้แถว 0–5° (เท่า ท12: Wd 19.53 Wu 94.78 ที่ h 3.468)', A3.wind.ok && A3.warn.some(w => /0–5/.test(w)), A3.warn);
  const t12 = ctx.Wind1311.roof({ shape: 'shed', deg: 2.96, rise: 0.3, Hp: 3.468, V: 25, terrain: 'B', imp: 'normal', cpi: 3, D: 1, s: 1 });
  check('ตรงกับลม ท12 golden (windgen): roof max 19.53 min −94.78', near(t12.main.Wd, 19.53, 1e-6) && near(t12.main.Wu, 94.78, 1e-6), t12.main);
  const old = { id: 'R9', name: 'เก่า', shape: 'gable', L4: 4, L3: 1, deg: 15, D: 1, s: 1, DL: 5, SDL: 0, Lr: 50, Wd: 0, Wu: 0, m: {} };
  run('SIMP.data = simpDef()'); const dd = run('simp()'); dd.roofs = [old]; run('simp()');
  check('โครงการเก่า: ความชันคงตามมุม · ลม 0 → อัตโนมัติ', old.slopeBy === 'deg' && old.deg === 15 && old.Wd === '' && old.Wu === '' && old.wind && old.wind.cpi === 3, old);
}

// รายการคำนวณ + พิมพ์ + หน้าจอ
run('SIMP.data = simpDef()');
const d = run('simp()'); d.roofs[0].shape = 'hip'; d.roofs[0].Wd = 10; d.roofs[0].Wu = 50; d.roofs[0].m.valley.on = true;
run('S.simpOut = {}; simp().roofs.forEach(R => { S.simpOut[R.id] = simpRoofRun(R); })');
const A2 = ctx.S.simpOut.R1;
for (const k of A2.keys) {
  const h = ctx.simpMemReport(d.roofs[0], k, A2.res[k]);
  check(`รายการคำนวณ ${k}`, /dsg-rep/.test(h) && /ชุดตัวคูณน้ำหนักบรรทุก/.test(h) && /การโก่งตัว/.test(h) && /สรุป/.test(h), k);
}
check('รายการคำนวณแป มี sag rod', /Sag rod/.test(ctx.simpMemReport(d.roofs[0], 'purlin', A2.res.purlin)));
check('รายการคำนวณตะเฆ่ มีช่องแก้แรง', /data-sq="D"/.test(ctx.simpMemReport(d.roofs[0], 'hip', A2.res.hip)) && !/data-sq/.test(ctx.simpMemReport(d.roofs[0], 'hip', A2.res.hip, true)));
check('หน้าปก มีสมมติฐาน', /สมมติฐาน/.test(run('simpCover()')));
run(`S.dtab = 'steel'; renderSimple(__box)`);
const html = ctx.__box.innerHTML;
check('หน้าจอ: แถบโหมด + โครงการ (ร่าง) + การ์ดหลังคา', /data-dmode="simple"/.test(html) && /ร่าง/.test(html) && /simp-roof/.test(html) && /ตะเฆ่สัน/.test(html));
check('หน้าจอ: ไม่มีโมเดล → ปุ่มจากโมเดลปิด', /data-dmode="model"[^>]*disabled/.test(html));
run(`SIMP.sel = 'sr:R1:rafter'; renderSimple(__box)`);
check('เลือกแถว → แผงรายการคำนวณ', /id="dsg-report"/.test(ctx.__box.innerHTML) && /จันทัน/.test(ctx.__box.innerHTML));
run('simpPrint()');
check('พิมพ์ชิ้นที่เลือก', (ctx.__out.innerHTML.match(/dsg-rep/g) || []).length === 1);
run(`SIMP.sel = ''; simpPrint('tab')`);
check('พิมพ์ทั้งหมด = ปก + ทุกชิ้น', (ctx.__out.innerHTML.match(/class="card dsg-rep"/g) || []).length === 1 + Object.keys(A2.res).length, (ctx.__out.innerHTML.match(/class="card dsg-rep"/g) || []).length);
// ---------- RC รายชิ้น (ก้อน 5b)
run('SIMP.data = simpDef(); SIMP.sel = ""');
const D2 = run('simp()');
check('เกณฑ์ตั้งต้น f\'c 240 ลูกบาศก์ → 210 ทรงกระบอก', run('simpFcp()') === 210);
const bm = { id: 'B1', mark: 'B1', b: 0.2, h: 0.4, L: 4, type: 1, DL: 800, LL: 400 };
let F = ctx.simpBeamForces(bm);
check('คานช่วงเดียว w = 2400bh + DL + LL', near(F.w, 2400 * 0.08 + 1200) && near(F.f.Mpos, F.w * 16 / 8) && F.f.Mneg === 0 && near(F.f.V, F.w * 2));
F = ctx.simpBeamForces(Object.assign({}, bm, { type: 3 }));
check('คานต่อเนื่องสองปลาย M+ wL²/16 · M− wL²/11', near(F.f.Mpos, F.w * 16 / 16) && near(F.f.Mneg, F.w * 16 / 11));
F = ctx.simpBeamForces(Object.assign({}, bm, { type: 2 }));
check('คานต่อเนื่องปลายเดียว M+ /11 · M− /9 · V 1.15', near(F.f.Mpos, F.w * 16 / 11) && near(F.f.Mneg, F.w * 16 / 9) && near(F.f.V, 1.15 * F.w * 2));
F = ctx.simpBeamForces(Object.assign({}, bm, { type: 4, Mneg: 5000 }));
check('คานยื่น + กรอก M− เอง', F.f.Mneg === 5000 && F.f.Mpos === 0 && near(F.f.V, F.w * 4) && F.own.join() === 'Mneg');
const ob = ctx.simpRcRun('beams', bm);
const crit = run('simpCritOf(4000)'), ref = ctx.RcWsd.beamDesign(ctx.simpBeamForces(bm).f, { b: 0.2, h: 0.4, L: 4, type: 1, cov: 2.5 }, crit, { dias: [12, 16, 20, 25] });
check('คาน = RcWsd.beamDesign ตรง', JSON.stringify(ob.rebar) === JSON.stringify(ref.rebar) && ob.ok === ref.ok, [ob.rebar, ref.rebar]);
check('คาน รายการคำนวณ', /ออกแบบคาน คสล/.test(ctx.simpRcReport('beams', bm, ob)) && /w = /.test(ctx.simpRcReport('beams', bm, ob)));
const sl = { id: 'S1', mark: 'S1', t: 0.1, S: 4, L: 3, type: 'two:3', SDL: 50, LL: '' };
check('พื้นไม่มี LL → ขอ LL', /LL/.test(ctx.simpRcRun('slabs', sl).need));
sl.LL = 200; const os = ctx.simpRcRun('slabs', sl);
check('พื้นสองทาง สลับช่วงสั้น/ยาวเอง', os.p.S === 3 && os.p.L === 4 && os.r && /Two-way/.test(ctx.simpRcReport('slabs', sl, os)));
const osc = ctx.simpRcRun('slabs', { id: 'S2', t: 0.12, S: 1.2, L: 4, type: 'cant', SDL: 50, LL: 300 });
check('พื้นยื่น', osc.r && osc.kind === 'cant', osc.need || osc.error);
const oc = ctx.simpRcRun('cols', { id: 'C1', Bx: 0.2, By: 0.2, L: 3, case: 2, P: 15000, Mx: 500, My: 0 });
check('เสา', oc.r && /ออกแบบเสาปลอกเดี่ยว/.test(ctx.simpRcReport('cols', { id: 'C1', mark: 'C1', Bx: 0.2, By: 0.2, L: 3 }, oc)), oc.need || oc.error);
check('ฐานรากไม่มี qa → ขอ qa', /qa/.test(ctx.simpRcRun('foots', { id: 'F1', Bx: 1, By: 1, t: 0.3, Df: 1.5, bx: 0.2, by: 0.2, P: 15000 }).need));
D2.crit.qa = 10000;
const of = ctx.simpRcRun('foots', { id: 'F1', Bx: 1, By: 1, t: 0.3, Df: 1.5, bx: 0.2, by: 0.2, P: 15000, Mx: 0, My: 0 });
check('ฐานแผ่', of.r && /ออกแบบฐานรากแผ่/.test(ctx.simpRcReport('foots', { id: 'F1', mark: 'F1', Bx: 1, By: 1, t: 0.3, Df: 1.5, bx: 0.2, by: 0.2 }, of)), of.need || of.error);
const of2 = ctx.simpRcRun('foots', { id: 'F2', Bx: 0.6, By: 0.6, t: 0.2, Df: 1.5, bx: 0.2, by: 0.2, P: 30000 });
check('ฐานเล็กเกิน → ไม่ผ่าน + แนะนำขนาด', !of2.ok && /แนะนำ/.test(of2.sug), [of2.error, of2.sug]);
const ost = ctx.simpRcRun('stairs', { id: 'ST1', L: 3, t: 0.15, b: 0.25, h: 0.175, SDL: 0, LL: 300 });
check('บันได', ost.r && /ออกแบบบันได คสล/.test(ctx.simpRcReport('stairs', { id: 'ST1', mark: 'ST1', L: 3, t: 0.15, b: 0.25, h: 0.175 }, ost)), ost.need || ost.error);
D2.rc.beams.push(bm); D2.rc.slabs.push(sl); D2.crit.qa = 10000;
D2.rc.foots.push({ id: 'F1', mark: 'F1', Bx: 1, By: 1, t: 0.3, Df: 1.5, bx: 0.2, by: 0.2, P: 15000 });
run(`S.dtab = 'rc'; renderSimple(__box)`);
check('หน้าจอ RC: การ์ดเกณฑ์ + คาน พื้น เสา ฐาน บันได', ['เกณฑ์ออกแบบ คสล.', 'คาน คสล.', 'พื้น คสล.', 'เสา คสล.', 'ฐานแผ่', 'บันได'].every(t => ctx.__box.innerHTML.includes(t)));
run(`SIMP.sel = 'rc:beams:B1'; renderSimple(__box)`);
check('เลือกคาน → แผงรายการคำนวณคาน', /id="dsg-report"/.test(ctx.__box.innerHTML) && /ออกแบบคาน คสล/.test(ctx.__box.innerHTML));
run(`SIMP.sel = ''; simpPrint('all')`);
const nrep = (ctx.__out.innerHTML.match(/class="card dsg-rep"/g) || []).length;
check('พิมพ์ทั้งหมดรวม คสล.', nrep === 1 + 4 + 3, nrep);
run(`simpPrint('tab')`);
check('แท็บ คสล. พิมพ์เฉพาะ คสล.', (ctx.__out.innerHTML.match(/class="card dsg-rep"/g) || []).length === 3);
run(`S.dtab = 'steel'; renderSimple(__box)`);
check('แท็บเหล็ก: มีหลังคา ไม่มีการ์ด คสล. · ปุ่มแท็บบอกจำนวน', /simp-roof/.test(ctx.__box.innerHTML) && !/เกณฑ์ออกแบบ คสล./.test(ctx.__box.innerHTML) && /data-dtab="rc">คสล. <span class="pill/.test(ctx.__box.innerHTML));
run(`SIMP.sel = 'rc:beams:B1'; renderSimple(__box)`);
check('สลับแท็บ → ปิดรายการคำนวณของอีกแท็บ', run('SIMP.sel') === '' && !/id="dsg-report"[^>]*>[\s\S]*ออกแบบคาน คสล/.test(ctx.__box.innerHTML));
run(`S.dtab = 'rc'`);
D2.roofs = []; run(`renderSimple(__box); simpPrint('all')`);
check('ไม่มีหลังคา (คสล. อย่างเดียว) ได้', (ctx.__out.innerHTML.match(/class="card dsg-rep"/g) || []).length === 3);

// ก้อน 7a: เสา — หน่วย ซม. ถูกต้อง · เลือกเหล็กเอง · ปลอกซ้อน · รูปหน้าตัด
{
  const W = ctx.RcWsd, cc = ctx.simpCritOf(4000), base = { L: 3, Bx: 20, By: 20, cov: 3, P: 15000, Mx: 500, My: 0, case: 2, rT: 0, rB: 0 };
  const ref = W.columnDesign(base, cc, [12, 16, 20]);
  check('7a เสาอย่างง่าย = columnDesign หน่วย ซม. (เดิมส่ง ม.)', oc.d.dMain === ref.dMain && oc.d.nX === ref.nX && near(oc.r.Ag, 400), [oc.r.Ag, oc.d.dMain]);
  check('7a ค่าตั้งต้นปลอก 1 วงพอสำหรับ 4 เส้น', oc.d.nTie === 1 && oc.d.ties.ok);
  const x = { id: 'C2', mark: 'C2', Bx: 0.2, By: 0.2, L: 3, case: 2, P: 15000, Mx: 500, My: 0, rb: { on: true, d: 16, nx: 2, ny: 2, dt: 6, s: 0.15, nt: 1 } };
  let o = ctx.simpRcRun('cols', x);
  check('7a เลือกเอง 4-DB16 ปลอก RB6@0.15 ผ่าน', o.d.manual && o.ok && o.d.dMain === 16 && o.r.checks.some(k => k.code === 'tie' && k.ok) && o.r.checks.some(k => k.code === 'lat'), o.error);
  x.rb.s = 0.25; o = ctx.simpRcRun('cols', x);
  check('7a ระยะปลอกเกิน 16D/ด้านแคบ → ไม่ผ่าน + แนะนำ', !o.ok && /ระยะปลอกเกิน/.test(o.error) && /แนะนำ/.test(o.sug), [o.error, o.sug]);
  x.rb.s = 0.15; x.rb.d = 12; x.Bx = 0.5; x.By = 0.5; x.P = 200000; o = ctx.simpRcRun('cols', x);
  check('7a เหล็กน้อยเกิน (ρ < 1%) → ไม่ผ่าน', !o.ok && /ปริมาณเหล็ก/.test(o.error), o.error);
  x.rb = { on: true, d: 20, nx: 4, ny: 4, dt: 9, s: 0.2, nt: 1 }; o = ctx.simpRcRun('cols', x);
  check('7a 12 เส้น 50×50 ปลอกเดี่ยว → ยึดด้านข้างไม่ครบ', !o.ok && /ยึดด้านข้าง/.test(o.error), o.error);
  x.rb.nt = 3; o = ctx.simpRcRun('cols', x);
  check('7a ปลอก 3 วง → ยึดครบ ผ่าน', o.d.ties.ok && o.d.nTie === 3 && o.d.ties.hoops.length === 3, [o.error, o.d.ties.worst]);
  const rep = ctx.simpRcReport('cols', x, o);
  check('7a รายการคำนวณมีรูปหน้าตัด + ระยะปลอก + การยึดด้านข้าง', /<svg class="rfig rcfig"/.test(rep) && /การยึดด้านข้าง/.test(rep) && /RB9 @0.2 \(3 วง\)/.test(rep), rep.length);
  check('7a รูปมีเหล็ก 12 เส้น ปลอก 3 วง', (rep.match(/class="rc-bar/g) || []).length === 12 && new Set((rep.match(/class="rc-tie" style="[^"]*" d="M[\d.]+ [\d.]+H[^"]*Z?"/g) || [])).size === 3);
  const t2 = W.tieLayout({ Bx: 40, By: 30, cov: 3, dMain: 16, dTie: 6, nX: 8, nY: 4, nTie: 2 });
  check('7a ปลอก 2 วง วางด้านที่ต้องการ (ด้าน Bx 4 เส้น)', t2.hoops[1].dir === 'x' && t2.ok);
  D2.rc.cols.push(x); run(`SIMP.sel = 'rc:cols:C2'; renderSimple(__box)`);
  check('7a หน้าจอ: แถวเลือกเหล็กเอง + ปุ่มใช้เหล็กที่แนะนำ + ช่องติ๊กเหล็กเสา/ฐาน', /data-rcp="cols:C2"/.test(ctx.__box.innerHTML) && /ใช้เหล็กที่แนะนำ/.test(ctx.__box.innerHTML) && /colDias:16/.test(ctx.__box.innerHTML) && /ftDias:12/.test(ctx.__box.innerHTML));
  D2.rc.cols.pop(); run(`SIMP.sel = ''`);
}

// ก้อน 7b: คาน — เลือกเหล็กเอง (เสริมต่างขนาด ข้าง ปลอกปลาย/กลาง ปลอกคู่) + รูปหน้าตัด 2 จุด + รูปตัดตามยาว
{
  const x = { id: 'B9', mark: 'B9', b: 0.2, h: 0.4, L: 4, type: 1, DL: 800, LL: 0 };
  const a = ctx.simpRcRun('beams', x);
  check('7b คานอัตโนมัติผ่าน + รายการคำนวณมีรูป ก-ก ข-ข และรูปตัดตามยาว', a.ok && (() => { const r = ctx.simpRcReport('beams', x, a); return /รูปตัด ก-ก</.test(r) && /ที่ฐานรองรับ/.test(r) && /รูปตัด ข-ข</.test(r) && /rc-wide/.test(r) && /หน่วย ม\./.test(r) && /หุ้ม 2.5 ซม\./.test(r); })(), a.error);
  x.rb = run('simpBeamPickOf')(a.rebar);
  let o = ctx.simpRcRun('beams', x);
  check('7b เลือกเองเท่าที่แนะนำ → ผลเท่ากัน', o.manual && o.ok === a.ok && near(o.ratio, a.ratio, 1e-9), [o.ratio, a.ratio, o.error]);
  x.rb.bot = [2, 12]; x.rb.eb = [1, 16]; o = ctx.simpRcRun('beams', x);
  const mb = o.mid && o.mid.input.tens[0];
  check('7b เสริมล่างคนละขนาด (2-DB12 + 1-DB16) จัดชั้นได้', !/จัดเหล็กไม่ลง/.test(o.error || '') && mb && mb.main.d === 12 && mb.sp.d === 16 && mb.sp.n === 1, [o.error, mb]);
  x.rb.bot = [2, 12]; x.rb.eb = [0, 16]; o = ctx.simpRcRun('beams', x);
  check('7b เหล็กน้อยเกิน → ไม่ผ่าน บอกข้อ + แนะนำ', !o.ok && /ไม่ผ่าน/.test(o.error) && /แนะนำ/.test(o.sug || ''), [o.error, o.sug]);
  x.rb = run('simpBeamPickOf')(a.rebar); x.rb.st = [6, 0.1, 0.3]; o = ctx.simpRcRun('beams', x);
  check('7b ปลอกกลางช่วงต่างระยะ → ตรวจ V/2', o.vmid && near(o.vmid.input.V, o.F.f.V / 2) && o.vmid.input.stir.s === 0.3, o.vmid && o.vmid.input);
  x.rb.dbl = 'end'; x.rb.de = 0.6; x.rb.side = [2, 12]; o = ctx.simpRcRun('beams', x);
  check('7b ปลอกคู่ช่วงหัวเสา: ปลาย 2 ชุด กลาง 1 ชุด · เหล็กข้างใน rebar', o.sup.input.stir.sets === 2 && o.vmid.input.stir.sets === 1 && o.rebar.double_end === 0.6 && o.rebar.side[0] === 2);
  const rep = ctx.simpRcReport('beams', x, o);
  check('7b รูปตัดตามยาว: เสริมบน L/3 = 1.33 · ปลอกช่วงกลาง · ข้าง', /L\/3 = 1.33/.test(rep) && /@0.3/.test(rep) && /2-DB12 เหล็กข้าง/.test(rep) && /rc-side/.test(rep), rep.length);
  x.rb.dbl = 'all'; o = ctx.simpRcRun('beams', x);
  check('7b ปลอกคู่ทั้งตัว: หน้าตัดมีปลอก 2 วง', (ctx.simpRcReport('beams', x, o).match(/class="rc-tie/g) || []).length >= 4);
  D2.rc.beams.push(x); run(`renderSimple(__box)`);
  check('7b หน้าจอ: แถวเลือกเหล็กคาน', /data-rcp="beams:B9"/.test(ctx.__box.innerHTML) && /data-rbf="et:0"/.test(ctx.__box.innerHTML));
  D2.rc.beams.pop();
}
// ก้อน 7d: พื้น/บันได — แบบเหล็ก (เหล็กบนแยก ค่าตั้งต้น / คอม้า) · เลือกเหล็กเอง
{
  const W = ctx.RcWsd, base = { id: 'S7', mark: 'S7', t: 0.1, S: 3, L: 4, type: 'two:5', SDL: 50, LL: 300 };
  const od = ctx.simpRcRun('slabs', base);
  check('7d พื้นค่าตั้งต้น = เหล็กบนแยก · รูปบอก Ln/4 ไม่มีตัวเลขเพราะไม่รู้กว้างคาน', od.style === 'top' && (h => />Ln\/4</.test(h) && !/Ln\/4 =/.test(h) && !/NaN|undefined/.test(h))(run('slabFigs')(ctx.simpRcElem('slabs', base), od)), od.style);
  base.style = 'bent';
  let o = ctx.simpRcRun('slabs', base);
  check('7d พื้นเลือกคอม้า', o.style === 'bent' && o.r.bent && o.r.bent.S !== undefined && /คอม้า/.test(run('slabRbText')(o, 2400)), o.style);
  const ot = ctx.simpRcRun('slabs', Object.assign({}, base, { style: 'top' }));
  check('7d เหล็กบนแยก ระยะกว้างกว่าคอม้า (กรณี 5)', ot.style === 'top' && ot.d.sA >= o.d.sA && /เหล็กบนแยก/.test(run('slabRbText')(ot, 2400)), [ot.d.sA, o.d.sA]);
  check('7d พื้นยื่นไม่มีแบบคอม้า', ctx.simpRcRun('slabs', Object.assign({}, base, { type: 'cant', S: 1.2 })).style === '');
  const x = Object.assign({}, base, { rb: { on: true, dA: o.d.dm, sA: o.d.sA, dB: o.d.dt, sB: o.d.sB } });
  let m = ctx.simpRcRun('slabs', x);
  check('7d เลือกเอง = ผลระบบ ผ่าน', m.d.manual && m.ok && /เหล็กเลือกเอง/.test(m.inp.src), [m.d.manual, m.ok, m.inp.src, m.error]);
  x.rb.sA = 0.3; m = ctx.simpRcRun('slabs', x);
  check('7d เลือกเองห่างเกิน ไม่ผ่าน + แนะนำ', !m.ok && /ห่างเกิน/.test(m.error) && /แนะนำ/.test(m.sug), [m.error, m.sug]);
  check('7d รายการคำนวณพื้นเลือกเอง', /Two-way slab/.test(ctx.simpRcReport('slabs', x, m)) && /คอม้า ขอบไม่ต่อเนื่อง/.test(ctx.simpRcReport('slabs', x, m)));
  const st = { id: 'ST7', mark: 'ST7', L: 3, t: 0.15, b: 0.25, h: 0.175, SDL: 0, LL: 300 };
  const os = ctx.simpRcRun('stairs', st);
  check('7d บันไดมีเหล็กบนสองปลาย', os.ok && /เหล็กบนสองปลาย/.test(ctx.simpRcReport('stairs', st, os)) && /เหล็กบนสองปลาย/.test(ctx.simpRcText('stairs', os)));
  st.rb = { on: true, dA: os.d.dm, sA: 0.5, dB: os.d.dt, sB: os.d.sB };
  const ms = ctx.simpRcRun('stairs', st);
  check('7d บันไดเลือกเองห่างเกิน ไม่ผ่าน', ms.d.manual && !ms.ok && /แนะนำ/.test(ms.sug), ms.error);
  const F = ctx.RcFig, e3 = F.slabEdges('two:3', true), e1 = F.slabEdges('one:2', true), ec = F.slabEdges('cant', true);
  check('7d ขอบจากประเภท: สองทางกรณี 3 = ไม่ต่อเนื่อง ล่าง+ซ้าย', !e3.y0 && !e3.x0 && e3.y1 && e3.x1 && F.slabEdges('two:1').x0 && !Object.values(F.slabEdges('two:5')).some(Boolean));
  check('7d ขอบจากประเภท: ทางเดียวต่อเนื่องปลายเดียว · ยื่น = ซ้าย', e1.x1 && !e1.x0 && ec.x0 && !ec.x1);
  const rep2 = ctx.simpRcReport('slabs', x, ctx.simpRcRun('slabs', x));
  check('7d รายการคำนวณพื้นมีแปลน + รูปตัด 2 แนว', (rep2.match(/<svg class="rfig rcfig/g) || []).length === 3 && /แปลนพื้น/.test(rep2) && /รูปตัด ข-ข/.test(rep2));
  const xc = { id: 'S8', mark: 'S8', t: 0.12, S: 1.2, L: 3, type: 'cant', SDL: 50, LL: 300 }, rc = ctx.simpRcReport('slabs', xc, ctx.simpRcRun('slabs', xc));
  check('7d พื้นยื่น: รูปตัดเหล็กหลักบนยึดเข้าพื้นด้านใน', /ยึดเข้าพื้นด้านใน/.test(rc) && (rc.match(/<svg class="rfig rcfig/g) || []).length === 3);
  const rs = ctx.simpRcReport('stairs', st, ctx.simpRcRun('stairs', Object.assign({}, st, { rb: null })));
  check('7d รายการคำนวณบันไดมีรูปตัดตามยาว + ขวาง', (rs.match(/<svg class="rfig rcfig/g) || []).length === 2 && /รูปตัดขวางบันได/.test(rs));
  check('7d รูปไม่มี NaN/undefined', !/NaN|undefined/.test(rep2 + rc + rs));
  D2.rc.slabs.push(x); D2.rc.stairs.push(st); run(`renderSimple(__box)`);
  const H = ctx.__box.innerHTML;
  check('7d หน้าจอ: แถวพื้น/บันได มีแบบเหล็ก + เลือกเอง', /data-rcp="slabs:S7"/.test(H) && /data-rbf="style"/.test(H) && /data-rcp="stairs:ST7"/.test(H) && /data-rbf="dA"/.test(H) && /data-scc="slabStyle"/.test(H));
  D2.rc.slabs.pop(); D2.rc.stairs.pop();
}

// 29 พ.ย. 2569: กรณีเสา 3–4 (เซได้) ในหน้าอย่างง่าย — r′ กรอกเอง / ช่วยคิดจากคาน-เสาที่ต่อ (สูตรเดียวกับโหมดโมเดล)
{
  const W = ctx.RcWsd, cc = ctx.simpCritOf(4000);
  const x = { id: 'C9', mark: 'C9', Bx: 0.2, By: 0.2, L: 4, case: 3, P: 10000, Mx: 800, My: 0 };
  let o = ctx.simpRcRun('cols', x);
  check('กรณี 3 ไม่มี r′ → ขอให้ใส่', /r′/.test(o.need || ''), o);
  x.rT = 1; x.rB = 0; o = ctx.simpRcRun('cols', x);
  const ref = W.columnCheck(Object.assign({ L: 4, Bx: 20, By: 20, cov: +ctx.simp().crit.colCov, P: 10000, Mx: 800, My: 0, case: 3, rT: 1, rB: 0 }, { dMain: o.d.dMain, nX: o.d.nX, nY: o.d.nY, dTie: o.d.dTie, sTie: o.d.sTie, nTie: o.d.nTie }), cc);
  check('กรณี 3 r′ 1/0 → k = 0.78 + 0.22·0.5 = 0.89 = columnCheck ตรง', o.r.slender && near(o.r.k, 0.89) && near(o.r.R, ref.R), [o.r.k, o.r.R, ref.R]);
  check('รายการคำนวณมีแถว k กรณี 3 พร้อม r′', /k \(กรณี 3\)/.test(ctx.simpRcReport('cols', x, o)) && /r′ = 1.00/.test(ctx.simpRcReport('cols', x, o)));
  x.rh = { on: true, T: [{ t: 'b', b: 0.2, h: 0.4, L: 4 }], B: [] };
  const c = ctx.simpColRCalc(x, 'T');
  check('ช่วยคิด: เสา 20×20 ยาว 4 (33.33) ÷ คาน 20×40 ยาว 4 (266.67) → r′ = 0.125', near(c.ci, 20 * 20 ** 3 / 12 / 400) && near(c.bi, 20 * 40 ** 3 / 12 / 400) && c.r === 0.125, c);
  o = ctx.simpRcRun('cols', x);
  check('ช่วยคิด ปลายบน 0.125 · ปลายล่างไม่มีคาน → ใช้ค่ากรอก 0 → k = 0.79375', near(o.r.k, 0.78 + 0.22 * 0.0625) && o.p.rT === 0.125 && o.p.rB === 0, [o.r.k, o.p.rT, o.p.rB]);
  x.rh.T.push({ t: 'b', b: 0.2, h: 0.4, L: 4 }, { t: 'c', b: 0.2, h: 0.2, L: 3 });
  check('คานสองทิศรวมกัน + เสาต่อ → r′ = (33.33+44.44)/533.33', near(ctx.simpColRCalc(x, 'T').r, Math.round((20 * 8000 / 12 / 400 + 20 * 8000 / 12 / 300) / (2 * 20 * 64000 / 12 / 400) * 1000) / 1000));
  x.rh.T = [{ t: 'b', b: 0.2, h: 0.4, L: 4 }]; x.case = 4; o = ctx.simpRcRun('cols', x);
  check('กรณี 4 ใช้ปลายบน → k = 2(0.78 + 0.22·0.125)', near(o.r.k, 2 * (0.78 + 0.22 * 0.125)), o.r.k);
  x.case = 2; o = ctx.simpRcRun('cols', x);
  check('กรณี 2 ไม่ใช้ r′', o.p.rT === 0 && o.p.rB === 0 && !o.r.k);
  x.case = 3; const D3 = ctx.simp(); D3.rc.cols.push(x); run(`SIMP.sel = 'rc:cols:C9'; renderSimple(__box)`);
  const H = ctx.__box.innerHTML;
  check('หน้าจอ: ตัวเลือกกรณี 3–4 + แถว r′ + ช่วยคิด + ⓘ cR', /<option value="3"/.test(H) && /<option value="4"/.test(H) && /data-rrp="cols:C9"/.test(H) && /data-rradd="T:b"/.test(H) && /data-help="cR"/.test(H) || /data-rrp="cols:C9"/.test(H) && /data-rradd="T:b"/.test(H) && !ctx.Help);
  x.case = 2; run(`renderSimple(__box)`);
  check('กรณี 2 ไม่แสดงแถว r′', !/data-rrp="cols:C9"/.test(ctx.__box.innerHTML));
  D3.rc.cols.pop(); run(`SIMP.sel = ''`);
}
// หน้าอย่างง่าย: ฐานเข็ม + กำแพงกันดิน (29 พ.ย. 2569)
{
  const D = run('simp()'); D.crit.qa = 10000;
  // ฐานเข็ม = ตัวคำนวณเดียวกับโหมดโมเดล
  const xp = { id: 'FP1', mark: 'FP1', n: '', pile: 11, len: 12, cap: 15000, Dn: '', t: 0.5, Df: 1.5, bx: 0.2, by: 0.2, P: 40000, Mx: 0, My: 0 };
  check('ฐานเข็มไม่มีกำลังเข็ม → ขอ', /กำลังเสาเข็ม/.test(ctx.simpRcRun('piles', Object.assign({}, xp, { cap: '' })).need));
  const op = ctx.simpRcRun('piles', xp), C = ctx.simpCritOf(4000);
  const ref = ctx.PileCap.pileCapDesign({ n: 1, cov: +D.crit.ftCov, t: 0.5, Df: 1.5, P: 40000, Mx: 0, My: 0, gamma: +D.crit.gamma, pier: 1, bx: 0.2, by: 0.2, pile: 11, len: 12, fcPile: +D.crit.pileFc || 350, cap: 15000, Dnx: 0, Dny: 0 }, C, { dias: [...new Set((D.crit.ftDias || []).map(Number).concat([20, 25]))].sort((a, b) => a - b), lockN: false });
  check('ฐานเข็มอัตโนมัติ = pileCapDesign (จำนวน เหล็ก ความหนา)', op.r && op.r.n === ref.r.n && op.p.dL === ref.p.dL && op.p.sL === ref.p.sL && op.p.t === ref.p.t && op.ok === ref.ok, [op.need, op.error, op.r && op.r.n, ref.r.n]);
  check('ฐานเข็ม 40 ตัน / 15 ตันต่อต้น → ≥ 3 ต้น', op.r.n >= 3, op.r.n);
  const rep = ctx.simpRcReport('piles', xp, op);
  check('รายการคำนวณฐานเข็ม + รูปขยาย ไม่มี NaN', /ฐานรากเสาเข็ม \d ต้น/.test(rep) && /rcfig|rfig/.test(rep) && !/NaN|undefined/.test(rep), (rep.match(/NaN|undefined.{0,40}/) || [])[0]);
  const op4 = ctx.simpRcRun('piles', Object.assign({}, xp, { n: 4, rb: { rn: 2, rd: 12 } }));
  check('ล็อก 4 ต้น + รัดรอบรายฐาน 2 วง DB12 → rebar.rings', op4.r.n === 4 && op4.rebar.rings[0] === 2 && op4.rebar.rings[1] === 12 && /รัดรอบ 2 วง/.test(ctx.pileRbText(op4, 4000)), op4.rebar);
  const ok4 = op4.auto.p;
  let om = ctx.simpRcRun('piles', Object.assign({}, xp, { n: 4, rb: { on: true, dL: ok4.dL, sL: ok4.sL, dS: ok4.dS, sS: ok4.sS } }));
  check('เลือกเหล็กเอง = เหล็กที่ระบบออกแบบ → ผ่าน', om.d.manual && om.ok === op4.ok && om.r.nL === op4.r.nL, om.error);
  om = ctx.simpRcRun('piles', Object.assign({}, xp, { n: 4, rb: { on: true, dL: 12, sL: 0.45, dS: 12, sS: 0.45 } }));
  check('เลือกเหล็กเองน้อยเกิน → ไม่ผ่าน + แนะนำ', !om.ok && /ไม่ผ่าน/.test(om.error) && /แนะนำ/.test(om.sug), [om.error, om.sug]);
  const o3 = ctx.simpRcRun('piles', Object.assign({}, xp, { n: 3, rb: { on: true, dL: 16, nb: 6 } }));
  check('3 ต้น เลือกเอง: แถบละ 6 เส้น', o3.r && o3.r.n === 3 && o3.r.nL === 6 && o3.rebar.bands[1] === 6, o3.error);
  // กำแพงกันดิน
  const xw = { id: 'RW1', mark: 'RW1', Lw: 10, H: 3, Hs: 3, tw: 0.25, tb: 0.4, B1: 0.8, B2: 1.8, Df: 0.8 };
  const ow = ctx.simpRcRun('retains', xw), inp = ctx.simpRetainInput(xw);
  const Cr = { fcp: ctx.simpFcp(), fs: C.main.fs, fsv: C.stir.fs, k: C.main.k, j: C.main.j, R: C.main.R };
  const rw = ctx.StrapRet.retainDesign(Object.assign({}, inp, { qa: 10000 }), Cr, { dias: [...new Set((D.crit.ftDias || []).map(Number).concat([20, 25]))].sort((a, b) => a - b) });
  check('กำแพงอัตโนมัติ = retainDesign (มีเหล็กบนส้น)', ow.r && ow.r.sW === rw.r.sW && ow.r.sB === rw.r.sB && ow.r.sH === rw.r.sH && ow.r.sH > 0 && ow.ok === rw.ok, [ow.need, ow.error]);
  const wrep = ctx.simpRcReport('retains', xw, ow);
  check('รายการคำนวณกำแพง + ระบายน้ำ + รูป ไม่มี NaN', /[Rr]etaining wall/.test(wrep) && /ระบายน้ำหลังกำแพง/.test(wrep) && !/NaN|undefined/.test(wrep));
  const fr = ctx.simpRetainRbFromAuto(ow.auto);
  let om2 = ctx.simpRcRun('retains', Object.assign({}, xw, { rb: Object.assign({ on: true }, fr) }));
  check('กำแพงเลือกเอง = ที่ระบบออกแบบ → ผ่าน + มีแถวตรวจในรายการคำนวณ', om2.ok === ow.ok && om2.d.manual && /เหล็กเลือกเอง/.test(ctx.simpRcReport('retains', xw, om2)), om2.error);
  om2 = ctx.simpRcRun('retains', Object.assign({}, xw, { rb: Object.assign({ on: true }, fr, { sH: 0.4 }) }));
  check('กำแพงเลือกเหล็กบนส้นห่างเกิน → ไม่ผ่าน "เหล็กบนส้นไม่พอ" + แนะนำ', !om2.ok && /เหล็กบนส้นไม่พอ/.test(om2.error) && /แนะนำ/.test(om2.sug), [om2.error, om2.sug]);
  // หน้าจอ: แถวดิน/น้ำ ระบายน้ำ + รูปบอกค่ากรอก (แถวแรก/แถวที่เลือก)
  D.rc.piles.push(xp); D.rc.retains.push(xw, Object.assign({}, xw, { id: 'RW2', mark: 'RW2' }));
  run(`S.dtab = 'rc'; SIMP.sel = ''; renderSimple(__box)`);
  const h = ctx.__box.innerHTML;
  check('หน้าจอ: การ์ดฐานเข็ม + กำแพงกันดิน', /ฐานรากเสาเข็ม/.test(h) && /กำแพงกันดิน/.test(h) && /data-rcf="rwt"/.test(h) && /data-rcf="gam"/.test(h) && /data-rcf="wr"/.test(h));
  const nF = (h.match(/aria-label="ค่าที่กรอก กำแพงกันดิน"/g) || []).length, nP = (h.match(/aria-label="ค่าที่กรอก ฐานเข็ม"/g) || []).length;
  check('รูปบอกค่ากรอก: แถวแรกของแต่ละชนิด (กำแพง 1 ฐานเข็ม 1)', nF === 1 && nP === 1, [nF, nP]);
  run(`SIMP.sel = 'rc:retains:RW2'; renderSimple(__box)`);
  check('เลือก RW2 → รูปบอกค่าอยู่ใต้ RW2', /ค่าที่กรอก · RW2/.test(ctx.__box.innerHTML) && !/ค่าที่กรอก · RW1/.test(ctx.__box.innerHTML));
  check('เลือกกำแพง → แผงรายการคำนวณ', /[Rr]etaining wall/.test(ctx.__box.innerHTML));
  const fs1 = ctx.SimpFig.retain({ H: 3, Hs: 2.5, tw: 0.25, tb: 0.4, B1: 0.8, B2: 1.8, Df: 0.8, hw: 1, q: 500, beta: 10 }, { z1: 0.95, z2: 1.95, gt: 0.3, gh: 1.8 });
  check('รูปกำแพง: ป้าย H Hs tw tb B1 B2 Df hw q β ครบ', ['H 3', 'Hs 2.5', 'tw 0.25', 'tb 0.4', 'B1 0.8', 'B2 1.8', 'Df 0.8', 'hw 1', 'q 500', 'β 10'].every(t => fs1.includes(t)) && !/NaN/.test(fs1));
  const fp = ctx.SimpFig.pile(ctx.simpPileGeom({ pile: 11, n: '', Dn: '', t: 0.5, Df: 1.5, bx: 0.2, by: 0.2, len: 12 }, null));
  check('รูปฐานเข็มก่อนคำนวณ: อัตโนมัติ (ประมาณ) ไม่มี NaN', /อัตโนมัติ/.test(fp) && /ประมาณ/.test(fp) && /Dn 0.9/.test(fp) && !/NaN/.test(fp));
  run(`SIMP.sel = ''; simpPrint('tab')`);
  check('พิมพ์แท็บ คสล. รวมฐานเข็ม + กำแพง', /ฐานรากเสาเข็ม \d ต้น/.test(ctx.__out.innerHTML) && (ctx.__out.innerHTML.match(/[Rr]etaining wall/g) || []).length >= 2);
  // ชีต yut (2 ธ.ค. 2569): ชิดเขต L + บนเข็ม ในหน้าอย่างง่าย = ตัวคำนวณโหมดโมเดล
  const xL = { id: 'RW3', mark: 'RW3', rwt: 'L', Lw: 8, H: 2.3, Hs: 2.3, tw: 0.3, t1: 0.2, tb: 0.3, B2: 1.6, Df: 0.6 };
  const xP = { id: 'RW4', mark: 'RW4', rwt: 'pile', Lw: 9.5, H: 3.2, Hs: 3.2, tw: 0.35, t1: 0.15, tb: 0.4, B2: 1.8, cap: 20000, at: 1.5, pile: 3, len: 8 };
  const oL = ctx.simpRcRun('retains', xL), oP = ctx.simpRcRun('retains', xP);
  const PL = ctx.dsgYutParams(ctx.simpRetainInput(xL), D.crit), rL = ctx.StrapRet.retainLDesign(PL, Cr, { dias: [...new Set((D.crit.ftDias || []).map(Number).concat([20, 25]))].sort((a, b) => a - b) });
  check('ชิดเขต L = retainLDesign', oL.yut === 'L' && oL.r && oL.r.bars.W.s === rL.r.bars.W.s && near(oL.r.X, rL.r.X), [oL.need, oL.error]);
  check('บนเข็ม: P max + เหล็กช่วงบน', oP.yut === 'pile' && oP.r && oP.r.Pmax > 0 && oP.r.bars.M, [oP.need, oP.error]);
  const rp = ctx.simpRcReport('retains', xP, oP);
  check('รายการคำนวณเข็ม + รูป ไม่มี NaN', /บนเสาเข็ม 2 แถว/.test(rp) && /rc-pilec/.test(rp) && !/NaN|undefined/.test(rp), (rp.match(/.{30}(NaN|undefined).{10}/) || [])[0]);
  const frP = ctx.simpRetainRbFromAuto(oP.auto);
  let oP2 = ctx.simpRcRun('retains', Object.assign({}, xP, { rb: Object.assign({ on: true }, frP) }));
  check('บนเข็มเลือกเหล็กเอง = ที่ระบบออกแบบ → ผล = อัตโนมัติ', oP2.d.manual && oP2.ok === oP.ok, oP2.error);
  oP2 = ctx.simpRcRun('retains', Object.assign({}, xP, { rb: Object.assign({ on: true }, frP, { sW: 0.45 }) }));
  check('บนเข็มเลือกเหล็กด้านดินห่างเกิน → ไม่ผ่าน + แนะนำ', !oP2.ok && /ไม่ผ่าน/.test(oP2.error) && /แนะนำ/.test(oP2.sug), [oP2.error, oP2.sug]);
  D.rc.retains = [xL, Object.assign({}, xP, { rb: Object.assign({ on: true }, frP) })];
  run(`S.dtab = 'rc'; SIMP.sel = 'rc:retains:RW4'; renderSimple(__box)`);
  const hy = ctx.__box.innerHTML;
  check('หน้าจอ yut: เลือกชนิด + t1 + แถวเสาเข็ม + เลือกเหล็ก 7 ชนิด + รูปบอกค่าเข็ม', /data-rcf="t1"/.test(hy) && /data-rcf="cap"/.test(hy) && /data-rbf="dM"/.test(hy) && /รูปตัดกำแพงกันดินบนเสาเข็ม RW4/.test(hy) && !/NaN|undefined/.test(hy), (hy.match(/.{30}(NaN|undefined).{10}/) || [])[0]);
  D.rc.piles = []; D.rc.retains = [];
}
console.log(`simple: PASS ${pass} · FAIL ${fail}`);
process.exit(fail ? 1 : 0);

// M6 ก้อน 4: ออกแบบโครงหลังคาอย่างง่าย (lib/roofsimple.js)
// 1) RoofSimple.excel.* เทียบค่าที่ LibreOffice คำนวณจากชีต RC_Design (tools/roof_cases.json — สร้างด้วย gen_roof_cases.py)
// 2) โหมดใช้จริง: เทียบสูตรปิด (คานช่วงเดียว, AISC case 24 คานยื่น) · ชุดน้ำหนัก · Lb ลมยก · sag rod · ถ่ายน้ำหนักจากจันทัน · เสนอหน้าตัด
const R = require('../lib/roofsimple.js'), ASD = require('../lib/steelasd.js'), Sec = require('../lib/steelsec.js');
const cases = require('./roof_cases.json');
let pass = 0, fail = 0;
const check = (name, ok, msg) => { if (ok) pass++; else { fail++; console.log('FAIL', name, msg === undefined ? '' : JSON.stringify(msg)); } };
const near = (a, b, tol = 1e-6) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const cmp = (tag, got, want) => { for (const k in want) check(`${tag} ${k}`, near(got[k], want[k]), [got[k], want[k]]); };
const Fy = g => (g === 'Fe-24' ? 2400 : 3000);

// ---------------- 1) ตาม Excel ----------------
cases.purlin.forEach(({ in: i, out: o }, n) => {
  const sag = i.G25 === 'Yes';
  const r = R.excel.purlin({ Fy: Fy(i.G21), E: i.G22, DL: i.S21, sw: i.S22, LL: i.S23, WL: i.S24, etc: i.S25, H: i.AE21, L: i.AE22, s: i.AE23, D: i.AE24,
    sag, rows: i.AE37, sec: { Ix: o.AE28, Iy: o.AE29, Sx: o.AE30, Sy: o.AE31, w: o.AE35 }, rodA: o.AE39, FyRod: i.G39 });
  const want = { Wx: o.G28, Wy: o.G29, Mx: o.S27, My: o.S28, Sreq: o.S29, dAy: o.G30, dy: o.S30, dAx: o.G31, dx: o.S31, fb: o.G32 };
  if (sag) Object.assign(want, { T: o.AS17, AsReq: o.AE38 });
  cmp(`Purlin#${n}`, r, want);
});
cases.rafter.forEach(({ in: i, out: o }, n) => {
  const r = R.excel.rafter({ Fy: Fy(i.G21), E: i.G22, DL: i.S21, sw: i.S22, LL: i.S23, WL: i.S24, etc: i.S25, wr: i.S26, H: i.AE21, L3: i.AE22, L4: i.AE23, D: i.AE24, s: i.AE25,
    sec: { Ix: o.AE36, Sx: o.AE38, Sy: o.AE39 } });
  cmp(`Rafter#${n}`, r, { Wx: o.G36, W: o.G37, Mx: o.S35, My: o.S36, Sreq: o.S37, dA: o.G38, dmax: o.S38, fb: o.G39, dx: o.AT48, dt: o.AT49, reac1: o.G44, reac2: o.S44, reac3: o.AE44 });
});
for (const key of ['hip', 'valley']) cases[key].forEach(({ in: i, out: o }, n) => {
  const r = R.excel.hip({ Fy: Fy(i.G21), E: i.G22, wself: i.S21, wt: i.S22, H: i.AE21, L2: i.AE23, L3: i.AE24, nst: i.G38, sec: { Ix: o.AE36, Sx: o.AE38 } });
  cmp(`${key}#${n}`, r, { W: o.G36, Mx: o.S35, Sreq: o.S36, dA: o.G37, dmax: o.S37, dx: o.AT48, dt: o.AT49, Rmax: o.G44, Rmin: o.S44 });
});
for (const key of ['ridge', 'pole']) cases[key].forEach(({ in: i, out: o }, n) => {
  const r = R.excel.beam({ Fy: Fy(i.G21), E: i.G22, wself: i.S21, wt: i.S22, L: i.AE22, nst: i.G35, sec: { Ix: o.AE36 } });
  cmp(`${key}#${n}`, r, { w: o.G36, M: o.S35, Sreq: o.S36, dA: o.G37, d: o.S37, R: o.G39 });
});
const nX = pass;

// ---------------- 2) โหมดใช้จริง ----------------
const E = ASD.material('Fe-24').E;
// คานช่วงเดียว / คานยื่น เทียบสูตรปิด
{
  const s = Sec.props('C100x50x20x2.3'), EI = E * s.Ix;
  let B = R.beamOH(4, 0, () => 100, EI);
  check('beamOH ช่วงเดียว M = wL²/8', near(Math.max(...B.M), 200, 1e-9));
  check('beamOH ช่วงเดียว Δ = 5wL⁴/384EI', near(Math.max(...B.v), 5 * 1 * 400 ** 4 / (384 * EI), 1e-4), [Math.max(...B.v)]);
  const l = 3.2, a = 1.1, w = 70; B = R.beamOH(l, a, () => w, EI);
  const R1 = w / (2 * l) * (l * l - a * a), M1 = w / (8 * l * l) * (l + a) ** 2 * (l - a) ** 2, M2 = w * a * a / 2;
  const tip = w / 100 * a * 100 / (24 * EI) * (4 * (a * 100) ** 2 * l * 100 - (l * 100) ** 3 + 3 * (a * 100) ** 3);
  check('คานยื่น R1 (AISC 24)', near(B.R0, R1, 1e-9));
  check('คานยื่น M1 (AISC 24)', near(Math.max(...B.M), M1, 1e-4), [Math.max(...B.M), M1]);
  check('คานยื่น M2 = wa²/2', near(-Math.min(...B.M), M2, 1e-9));
  check('คานยื่น Δ ปลาย (AISC 24 แก้แล้ว)', near(-B.v[B.v.length - 1], -tip, 1e-3) || near(B.v[B.v.length - 1], -tip, 1e-3), [B.v[B.v.length - 1], tip]);
  check('คานยื่น ช่วงโมเมนต์ลบ = ปลายยื่นถึงจุดดัดกลับ', (sp => sp.length === 1 && sp[0].x1 > l + a - 0.05 && near(sp[0].x0, l * (1 - a * a / (l * l)), 0.02))(require('../lib/roofsimple.js').beamOH && (() => { const sps = []; let st = null; B.M.forEach((m, k) => { if (m < -1e-9) { if (!st) st = { x0: B.x[k] }; st.x1 = B.x[k]; } else if (st) { sps.push(st); st = null; } }); if (st) sps.push(st); return sps; })()));
}
// แป: เทียบมือ
{
  const p = { sec: 'C100x50x20x2.3', slope: 15, D: 4, s: 1, DL: 5, SDL: 10, Lr: 30, Wd: 20, Wu: 50, rows: 1 };
  const r = R.purlin(p), s = Sec.props(p.sec), th = 15 * Math.PI / 180;
  const qD = (15 * 1 + s.w), qn = qD * Math.cos(th) + 30 * Math.cos(th);   // D+Lr
  const row = r.res.rows.find(x => x.combo === 'D+Lr');
  check('แป D+Lr Mx = qn·D²/8', near(row.Mx, qn * 16 / 8, 1e-3), [row.Mx, qn * 2]);
  check('แป D+Lr My = qt·(D/2)²/8', near(row.My, (qD + 30) * Math.sin(th) * 4 / 8, 1e-3));
  check('แป D+Lr Lb = ระยะ sag rod', row.Lb === 2);
  const up = r.res.rows.find(x => x.combo === '.6D+Wu');
  check('แป .6D+Wu: แรงยก Lb ปีกล่าง = ช่วงเต็ม', up.qn < 0 && up.Lb === 4 && /ปีกล่าง/.test(up.LbHow));
  check('แป 8 ชุดน้ำหนัก', r.res.rows.length === 8 && R.COMBOS.length === 8);
  check('แป การโก่ง L/240', near(r.defl.allow, 400 / 240, 1e-3) || near(r.defl.allow, 200 / 240, 1e-3));
  check('แป sag rod 0.33Fu', r.sag && near(r.sag.Ft, 0.33 * 3900, 1e-9));
  check('แป coef 10 ลดโมเมนต์', near(R.purlin(Object.assign({}, p, { coef: 10 })).res.rows[1].Mx, row.Mx * 0.8, 1e-3));
  const n0 = R.purlin(Object.assign({}, p, { rows: 0 }));
  check('แปไม่มี sag rod: My ช่วงเต็ม', near(n0.res.rows[1].My, (qD + 30) * Math.sin(th) * 16 / 8, 1e-3) && !n0.sag);
  check('แป Fe-30 อัตราส่วนน้อยลง', R.purlin(Object.assign({}, p, { mat: 'Fe-30' })).res.ratio < r.res.ratio);
}
// จันทัน → อกไก่ / อะเส / ตะเฆ่
{
  const p = { sec: 'C100x50x20x2.3', H: 1.2, L3: 1, L4: 3.5, D: 1, s: 1, DL: 5, SDL: 10, Lr: 30, Wd: 20, Wu: 60, wp: 4.06 };
  const r = R.rafter(p), s = Sec.props(p.sec);
  const th = Math.atan(1.2 / 4.5), qD = (15 + 4.06 + s.w) * Math.cos(th);
  check('จันทัน qN.D', near(r.qN.D, qD, 1e-9));
  check('จันทัน แรงปฏิกิริยารวม = น้ำหนักรวม', near(r.R.D.top + r.R.D.eave, qD * (r.l + r.a), 1e-4));
  const w = r.res.rows.filter(x => x.combo === 'D+Lr');
  check('จันทัน D+Lr มีแถวโมเมนต์บวก (Lb = ระยะแป) และลบ (ปลายยื่น)', w.length === 2 && w[0].Lb === 1 && /ปีกล่าง/.test(w[1].LbHow), w.map(x => x.LbHow));
  check('จันทัน แรงอัดตามแกนจากแรงขนานหลังคา', w[0].P < 0 && near(w[0].P, -(r.qT.D + r.qT.Lr) * (r.l + r.a), 1e-3));
  const u = r.res.rows.filter(x => x.combo === '.6D+Wu');
  check('จันทัน ลมยก: ช่วงในโมเมนต์ลบ → ปีกล่าง Lb ยาว', u.some(x => /ปีกล่าง/.test(x.LbHow) && x.Lb > r.l * 0.5), u.map(x => [x.Lb, x.LbHow]));
  check('จันทัน การโก่งปลายยื่น 2a/n', r.deflAll.some(d => d.cant && near(d.allow, 2 * r.a * 100 / 240, 1e-3)));
  const qR = R.loadFromRafter(r, 'ridge'), qP = R.loadFromRafter(r, 'plate');
  check('อกไก่ = 2 × ปลายบน / D', near(qR.D, 2 * r.R.D.top / 1, 1e-3) && qR.Wu < 0);
  check('อะเส = ปลายล่าง / D', near(qP.Lr, r.R.Lr.eave, 1e-3));
  const g = R.beam({ kind: 'ridge', sec: '2C100x50x20x2.3', L: 3, q: qR, Lb: 1 });
  const rowG = g.res.rows.find(x => x.combo === 'D+Lr');
  check('อกไก่ M = wL²/8 (รวมน้ำหนักตัวเอง)', near(rowG.Mx, (qR.D + Sec.props('2C100x50x20x2.3').w + qR.Lr) * 9 / 8, 1e-3));
  check('อกไก่ แรงยก Lb ช่วงเต็ม', g.res.rows.find(x => x.combo === '.6D+Wu').Lb === 3);
  const h = R.hip({ sec: 'C100x50x20x2.3', H: 1.2, L2: 1.4, L3: 4.9, q: R.loadFromRafter(r, 'hip'), Lb: 1 });
  check('ตะเฆ่ คำนวณได้ + มีปลายยื่น', h.res && h.a > 1.4 && h.deflAll.some(d => d.cant));
  const sg = R.suggest(R.rafter, p);
  check('เสนอหน้าตัดจันทัน ผ่านจริง', sg && R.rafter(Object.assign({}, p, { sec: sg.name })).ok, sg);
  check('หน้าตัดอ่านไม่ได้ → ไม่ผ่านพร้อมเตือน', (x => !x.ok && x.warn.length)(R.rafter(Object.assign({}, p, { sec: 'XYZ' }))));
}
{ // ก้อน 5: เพิง (คานรับปลายบนข้างเดียว) · ตะเฆ่ปั้นหยา · รูปทรง
  const p = { sec: 'C125x50x20x2.3', mat: 'Fe-24', H: 1.5, L3: 1, L4: 5, D: 1, s: 1, DL: 5, Lr: 50, Wd: 10, Wu: 40, wp: 4.06 };
  const r = R.rafter(p), qH = R.loadFromRafter(r, 'high'), qR = R.loadFromRafter(r, 'ridge');
  check('เพิง: คานบน = ปลายบน 1 ข้าง / D', near(qH.D, r.R.D.top, 1e-3) && near(qH.Lr * 2, qR.Lr, 1e-3));
  const qh = R.hipLoad(r);
  check('ตะเฆ่ปั้นหยา q = 2R/(D√2)', near(qh.D, 2 * r.R.D.top / Math.SQRT2, 1e-3) && qh.Wu < 0);
  const g = R.geom({ shape: 'hip', L4: 4, L3: 1, deg: 20, D: 1.2 });
  check('รูปทรง: H = (L4+L3)·tanθ · rise = L4·tanθ', near(g.H, 5 * Math.tan(20 * Math.PI / 180), 1e-3) && near(g.rise, 4 * Math.tan(20 * Math.PI / 180), 1e-3));
  check('รูปทรง: ตะเฆ่ราบ = จันทัน×√2 · มุมตะเฆ่น้อยกว่า', near(g.hip.L2 + g.hip.L3, 5 * Math.SQRT2, 1e-3) && g.hip.th < 20 && near(Math.tan(g.hip.th * Math.PI / 180), Math.tan(20 * Math.PI / 180) / Math.SQRT2, 1e-3));
  check('รูปทรง: Lb ตะเฆ่ = D√2/cosθh', near(g.hip.Lb, 1.2 * Math.SQRT2 / Math.cos(g.hip.th * Math.PI / 180), 1e-3));
  const gs = R.geom({ shape: 'shed', L4: 6, L3: 0.8, deg: 10 });
  check('เพิง: ไม่มีตะเฆ่ · rafter() ใช้รูปเดียวกันได้', !gs.hip && near(R.rafter(Object.assign({}, p, { H: gs.H, L4: 6, L3: 0.8 })).th, 10, 1e-6));
}
check('NOTES ครบ ≥ 8 ข้อ', R.NOTES.length >= 8);
console.log(`ตาม Excel ${nX} ค่า (${cases.purlin.length + cases.rafter.length + cases.hip.length + cases.valley.length + cases.ridge.length + cases.pole.length} กรณี) · รวม PASS ${pass} · FAIL ${fail}`);
process.exit(fail ? 1 : 0);

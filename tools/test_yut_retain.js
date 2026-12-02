// ทดสอบกำแพงกันดินชีต yut (ชิดเขต รูป L + บนเสาเข็ม) — โหมด excel:true ต้องตรงค่าที่ LibreOffice คำนวณจากชีต (tools/yut_retain_cases.json)
// และโหมดปกติ (สูตรแก้) ต้องต่างจากชีตเฉพาะจุดที่บันทึกไว้ใน NOTES_YUT
const S = require('../lib/strapret.js'), D = require('./yut_retain_cases.json');
let fail = 0, n = 0;
const near = (a, b) => { if (typeof b !== 'number') return true; const d = Math.abs(a - b); return d <= 1e-6 + 1e-4 * Math.abs(b); };
function eq(tag, a, b) { n++; if (!near(a, b)) { fail++; if (fail < 30) console.log('✗', tag, a, '≠', b); } }
const crit = (fcp, fy) => { const fc = 0.375 * fcp, nn = 2100000 / (15210 * Math.sqrt(fcp)), k = 1 / (1 + 0.5 * fy / nn / fc), j = 1 - k / 3; return { fcp, fs: 0.5 * fy, j, k, R: 0.5 * fc * j * k }; };
D.L.forEach((c, i) => {
  const I = c.in, O = c.out, C = crit(I.E33, I.E35);
  const hw = I.K40 === '-' ? 0 : I.K40 === 0 ? I.K13 : I.K13 - I.K40;
  const p = { t1: I.E7, tw: I.D23, h: I.K13, tf: I.K18, C: I.F23, D: I.C17, gam: I.K33, phi: I.K34, q: I.G8, hw, mu: I.K36, qa: I.K37, fy: I.E35,
    dW: I.I78, dZ: I.I82, dO: I.I84, dH: I.C95, dB: I.C99, dT: I.C102, excel: true };
  const r = S.retainLCheck(p, C), t = 'L' + i + ' ';
  const M = { B38: C.k, D38: C.j, F38: C.R, B39: r.vc, K38: r.Ka, K39: r.Kp, E40: r.McW, E41: r.McB, D46: r.W1, D47: r.W2, D48: r.W3, D49: r.W4, D50: r.W5, G47: r.a2, G48: r.a3, G49: r.a4,
    K51: r.MR, D51: r.R, C52: r.Pa, G52: r.Pq, K52: r.Pw, C53: r.Pp, G53: r.Ph, D54: r.FSs, K55: r.Mo, D56: r.FSo, J64: r.X, J65: r.e, J66: r.qmax, J68: r.qmin, J71: r.qmax - r.qA, J72: r.qA,
    J74: r.Mw, J76: r.As1, J77: r.AstW, K78: r.bars.W.sReq, J79: r.Vw, J80: r.vw, J81: r.AsZ, K82: r.bars.Z.sReq, J83: r.AsO, K84: r.bars.O.sReq, D91: r.Vh, H91: r.vh,
    B93: r.Mh, D94: r.AsHreq, I94: r.AstB, E95: r.bars.H.sReq, B97: r.Mb, D98: r.AsBreq, E99: r.bars.B.sReq, D101: r.AsT, E102: r.bars.T.sReq };
  for (const [a, v] of Object.entries(M)) eq(t + a, v, O[a]);
  // โหมดปกติ: น้ำหนักและแรงดันดิน/แรงดันน้ำเท่าชีต · โมเมนต์พลิกต่างเฉพาะแขนน้ำ
  const r2 = S.retainLCheck(Object.assign({}, p, { excel: false }), C);
  eq(t + 'R(แก้)', r2.R, O.D51);
  eq(t + 'Mo(แก้)', r2.Mo, r2.Pa * r2.H / 3 + r2.Pq * r2.H / 2 + r2.Pw * r2.Hw / 3 - r2.Pp * p.D / 3);
  if (hw > 0) { n++; if (!(r2.Mw > r.Mw * 0.999)) { fail++; console.log('✗', t, 'โหมดแก้ต้องรวมน้ำในโมเมนต์ผนัง'); } }
});
D.P.forEach((c, i) => {
  const I = c.in, O = c.out, C = crit(I.D47, I.D49);
  const p = { t1: I.D55, tw: I.D56, tf: I.D57, Bf: I.D58, D: I.D59, h: I.I54, gam: I.I47, phi: I.I48, mu: I.I50, hw: I.I53, safe: I.I58, q: I.I59, fence: I.I60, edge: I.I102, s2: I.D103, at: I.D104, rows: I.I103,
    nd: I.D111, dd: I.G111, fy: I.D49, dW: I.C118, dM: I.C121, dZ: I.C124, dO: I.C127, dB: I.C138, dH: I.C143, dT: I.C148,
    fix: true, sW: I.E119, sM: I.E122, sZ: I.E125, sO: I.E128, sB: I.E139, sH: I.E144, sT: I.E149, excel: true };
  const r = S.retainPileCheck(p, C), t = 'P' + i + ' ';
  const M = { I51: r.Ka, B52: C.k, D52: C.j, B53: C.R, B54: r.vc, D60: r.McW, D61: r.McB, C66: r.W1, C67: r.W2, C68: r.W3, C69: r.W4, C70: r.W5, C71: r.R, I71: r.MR, C73: r.Pa, G73: r.Pq, C74: r.Pw, G74: r.Pp, C75: r.Ph,
    D76: r.FSs, F78: r.Mo, D79: r.FSo, D96: r.MoCG, I93: r.MrCG, I99: r.Mcg, I106: r.Pmax, I107: r.Pmin, D112: r.Tdw, I115: r.Mw, D117: r.As1, I117: r.AstW, E118: r.bars.W.sReq,
    D120: r.AsM, E121: r.bars.M.sReq, D123: r.AsZ, E124: r.bars.Z.sReq, D126: r.AsO, D135: r.Pact, I135: r.Mb, D136: r.dreq, D137: r.AsBreq, I137: r.AstB, E138: r.bars.B.sReq,
    D142: 0.5 * r.AsBreq, E143: r.bars.H.sReq, D147: r.AsT, E148: r.bars.T.sReq, H119: r.bars.W.prov, H122: r.bars.M.prov, H125: r.bars.Z.prov, H128: r.bars.O.prov, H139: r.bars.B.prov, H144: r.bars.H.prov, H149: r.bars.T.prov };
  // ชีต I105 ป้อนเป็นค่าปัด 4 ตำแหน่งของ rows/@ → Pmin เทียบแบบสัมพัทธ์กับ Pmax
  for (const [a, v] of Object.entries(M)) if (a === 'I107') { n++; if (Math.abs(v - O[a]) > 1e-3 * O.I106) { fail++; console.log('✗', t + a, v, O[a]); } } else eq(t + a, v, O[a]);
  // โหมดปกติ: ฐานใต้ผนังทำให้ฐานสมมาตรรอบ C.G. → ผลรวมโมเมนต์ของฐานรอบ C.G. = 0
  const r2 = S.retainPileCheck(Object.assign({}, p, { excel: false }), C);
  eq(t + 'Mcg(แก้)', r2.Mcg, r2.Pa * r2.H / 3 + r2.Pq * r2.H / 2 + r2.Pw * r2.Hw / 3 + r2.W1 * (p.Bf / 2 - p.t1 / 2) + r2.W2 * (p.Bf / 2 - p.t1 - (p.tw - p.t1) / 3) + r2.W3 * (p.Bf / 2 - p.t1 - (p.tw - p.t1) * 2 / 3) - r2.W4 * p.tw / 2 - r2.Pp * p.D / 3);
});
// ออกแบบเอง: ผลต้องตรวจผ่านเมื่อมิติพอ
{ const C = crit(240, 4000);
  const d = S.retainLDesign({ t1: 0.2, tw: 0.3, h: 2.0, tf: 0.3, C: 1.6, D: 0.3, gam: 1800, phi: 30, q: 300, hw: 0, mu: 0.5, qa: 12000, fy: 4000 }, C);
  n++; if (!d.r.bars.W || !(d.r.bars.W.s >= 0.1)) { fail++; console.log('✗ ออกแบบ L ระยะเหล็กผนัง', d.r.bars.W); }
  const fx = S.retainLCheck(Object.assign({}, d.p, { fix: true }, ...Object.entries(d.r.bars).map(([k, b]) => ({ ['s' + k]: b.s }))), C);
  n++; if (fx.checks.filter(c => /^(as|s)[A-Z]$/.test(c.code)).some(c => !c.ok)) { fail++; console.log('✗ ออกแบบ L แล้วตรวจเหล็กไม่ผ่าน', fx.checks.filter(c => !c.ok)); }
  const e = S.retainPileDesign({ t1: 0.15, tw: 0.3, h: 2.5, tf: 0.4, Bf: 1.8, D: 0, gam: 1800, phi: 30, q: 300, hw: 0, mu: 0.5, fence: 1.5, edge: 0.3, s2: 1.2, at: 1, rows: 2, safe: 20000, nd: 4, dd: 12, fy: 4000 }, C);
  n++; if (!e.r.bars.M || !e.ok) { fail++; console.log('✗ ออกแบบเข็ม', e.error); }
}
console.log(fail ? `กำแพงกันดิน yut: ไม่ผ่าน ${fail}/${n}` : `กำแพงกันดิน yut: ผ่าน ${n} รายการ (L ${D.L.length} + เข็ม ${D.P.length} กรณี จากชีต)`);
process.exit(fail ? 1 : 0);

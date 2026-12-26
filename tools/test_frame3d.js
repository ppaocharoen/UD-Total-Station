// แท็บวิเคราะห์โครงสร้าง ก้อน 1: lib/frame3d.js
// 1) สูตรปิด: คานช่วงเดียว คานยื่น คานต่อเนื่อง โครงถัก การปลดแรง น้ำหนักที่จุด วัตถุแข็ง · ความผิดพลาดที่ต้องจับได้
// 2) เทียบผล SAP2000 v23.3.1: อาคารตัวอย่าง (examples/sample-building.s2k) และ ท12 ทุกชุดผสม (ส่งออกใหม่ด้วย sap_export.py เทียบ results ใน t12.bm.json)
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const F3 = require('../lib/frame3d.js'), { read } = require('./s2k_read.js');
let pass = 0, fail = 0;
const check = (name, ok, msg) => { if (ok) pass++; else { fail++; console.log('FAIL', name, msg === undefined ? '' : JSON.stringify(msg)); } };
const near = (name, a, b, tol = 1e-6) => check(name, Number.isFinite(a) && Math.abs(a - b) <= tol * Math.max(1e-3, Math.abs(b)), [a, b]);
const zero = (name, a, tol = 1e-6) => check(name, Math.abs(a) <= tol, a);

// ---------------- 1) สูตรปิด ----------------
const E = 2.04e10, G = E / 2.6, sec = Object.assign(F3.section.rect(0.2, 0.4), { E, G, w: 2400 }), { A, I33: I, I22, J, A2, A3 } = sec, secs = { S: sec };
const FIX = [true, true, true, true, true, true], PIN = [true, true, true, true, false, false], ROL = [false, true, true, false, false, false];
const run = m => { const r = F3.solve(Object.assign({ secs, cases: ['L'] }, m)); if (!r.ok) check('คำนวณได้', false, r.err); return r; };
const L = 6, w = 500, P = 1000;
{ // คานช่วงเดียว น้ำหนักแผ่ + น้ำหนักตัวเอง
  const r = run({ joints: { a: [0, 0, 0], b: [L, 0, 0] }, frames: [{ id: 'B', i: 'a', j: 'b', sec: 'S' }], supports: { a: PIN, b: ROL }, cases: ['L', 'D'], selfw: { D: 1 }, loads: [{ case: 'L', frame: 'B', dir: 'G', a: 0, b: L, wa: w, wb: w }] });
  near('คานช่วงเดียว M = wL²/8', r.force('B', L / 2, 'L')[5], w * L * L / 8); near('V2 ต้นคาน = −wL/2', r.force('B', 0, 'L')[1], -w * L / 2); near('V2 ปลายคาน = +wL/2', r.force('B', L, 'L')[1], w * L / 2);
  near('แรงรองรับ', r.react('a', 'L')[2], w * L / 2); near('น้ำหนักตัวเอง', r.react('b', 'D')[2], A * 2400 * L / 2);
  const mid = r.shape('B', 'L').find(p => Math.abs(p.x - L / 2) < 1e-9);
  near('แอ่นกลางช่วง 5wL⁴/384EI + แรงเฉือน', mid.u[2], -(5 * w * L ** 4 / (384 * E * I) + w * L * L / (8 * G * A2)), 1e-5);
  const s = r.shape('B', 'L'); zero('แอ่นที่ปลายเป็นศูนย์', s[s.length - 1].u[2], 1e-9); zero('สมดุล', r.balance.L.err);
}
{ // คานยื่น น้ำหนักจุดปลาย 2 แกน + บิด + แกน
  const r = run({ joints: { a: [0, 0, 0], b: [0, L, 0] }, frames: [{ id: 'B', i: 'a', j: 'b', sec: 'S' }], supports: { a: FIX }, jloads: [{ case: 'L', joint: 'b', F: [P, 2 * P, -P, 0, 300, 0] }] });
  near('คานยื่น M3 = −PL', r.force('B', 0, 'L')[5], -P * L); near('ดึง P', r.force('B', 1, 'L')[0], 2 * P); near('บิด T', r.force('B', 1, 'L')[3], 300);
  const d = r.disp('b', 'L'); near('แอ่นปลาย PL³/3EI + PL/GA', d[2], -(P * L ** 3 / (3 * E * I) + P * L / (G * A2))); near('แอ่นแกนรอง', d[0], P * L ** 3 / (3 * E * I22) + P * L / (G * A3)); near('ยืด PL/EA', d[1], 2 * P * L / (E * A)); near('มุมบิด TL/GJ', d[4], 300 * L / (G * J));
  const s = r.shape('B', 'L').pop().u; [0, 1, 2].forEach(k => near('รูปแอ่นปลาย = การเคลื่อนที่ของจุด ' + k, s[k], d[k], 1e-6));
}
{ // น้ำหนักสามเหลี่ยมบนคานช่วงเดียว · M สูงสุด wL²/(9√3) ที่ L/√3
  const r = run({ joints: { a: [0, 0, 0], b: [L, 0, 0] }, frames: [{ id: 'B', i: 'a', j: 'b', sec: 'S' }], supports: { a: PIN, b: ROL }, loads: [{ case: 'L', frame: 'B', dir: 'G', a: 0, b: L, wa: 0, wb: w }] });
  near('สามเหลี่ยม M', r.force('B', L / Math.sqrt(3), 'L')[5], w * L * L / (9 * Math.sqrt(3))); near('สามเหลี่ยม R', r.react('b', 'L')[2], w * L / 3);
}
{ // คานต่อเนื่อง 2 ช่วง = ชิ้นเดียวมีจุดรองรับกลาง (แบ่งช่วงเอง) · ช่วงยาวมากให้ผลแรงเฉือนเล็กลง
  const Lg = 40, r = run({ joints: { a: [0, 0, 0], m: [Lg, 0, 0], b: [2 * Lg, 0, 0] }, frames: [{ id: 'B', i: 'a', j: 'b', sec: 'S' }], supports: { a: PIN, m: [false, false, true, false, false, false], b: ROL }, loads: [{ case: 'L', frame: 'B', dir: 'G', a: 0, b: 2 * Lg, wa: w, wb: w }] });
  check('แบ่งช่วงที่จุดกลาง', r.frames.B.seg.length === 2); near('คานต่อเนื่อง M กลาง −wL²/8', r.force('B', Lg, 'L')[5], -w * Lg * Lg / 8, 1e-3); near('R กลาง 1.25wL', r.react('m', 'L')[2], 1.25 * w * Lg, 1e-3);
  near('V2 สองฝั่งจุดรองรับ', r.force('B', Lg, 'L', -1)[1] - r.force('B', Lg, 'L', 1)[1], r.react('m', 'L')[2]);
}
{ // ปลดโมเมนต์สองปลายระหว่างจุดยึดแน่น = คานช่วงเดียว · รูปแอ่นต้องถูกด้วย
  const r = run({ joints: { a: [0, 0, 0], b: [L, 0, 0] }, frames: [{ id: 'B', i: 'a', j: 'b', sec: 'S', rel: { i: ['M3'], j: ['M3'] } }], supports: { a: FIX, b: FIX }, loads: [{ case: 'L', frame: 'B', dir: 'G', a: 0, b: L, wa: w, wb: w }] });
  near('ปลด M3: M กลาง', r.force('B', L / 2, 'L')[5], w * L * L / 8); zero('ปลด M3: M ปลาย', r.force('B', 0, 'L')[5], 1e-6);
  const s = r.shape('B', 'L'), m = s.find(p => Math.abs(p.x - L / 2) < 1e-9); near('ปลด M3: แอ่น', m.u[2], -(5 * w * L ** 4 / (384 * E * I) + w * L * L / (8 * G * A2)), 1e-5); zero('ปลด M3: ปลาย j', s[s.length - 1].u[2], 1e-9);
}
{ // โครงถักสามเหลี่ยม (ปลด M2 M3 ทุกปลาย) น้ำหนัก P ที่ยอด: ล่างดึง P/2 (มุม 45°) เอียงอัด P/√2
  const rel = { i: ['M2', 'M3'], j: ['M2', 'M3'] };
  const r = F3.solve({ secs, cases: ['L'], joints: { a: [0, 0, 0], b: [4, 0, 0], c: [2, 0, 2] }, frames: [['ab', 'a', 'b'], ['ac', 'a', 'c'], ['cb', 'c', 'b']].map(([id, i, j]) => ({ id, i, j, sec: 'S', rel })), supports: { a: [true, true, true, true, true, true], b: [false, true, true, true, true, true], c: [false, true, false, true, true, true] }, jloads: [{ case: 'L', joint: 'c', F: [0, 0, -P, 0, 0, 0] }] });
  check('โครงถักคำนวณได้', r.ok, r.err); near('ท่อนล่างดึง', r.force('ab', 1, 'L')[0], P / 2); near('ท่อนเอียงอัด', r.force('ac', 1, 'L')[0], -P / Math.SQRT2);
}
{ // วัตถุแข็ง: ย้ายแรงผ่านแขน e → คานยื่นรับ P และบิด P·e · แกนเยื้อง (off) ให้แรงแกนคู่ควบ
  const e = 0.3, r = run({ joints: { a: [0, 0, 0], b: [L, 0, 0], c: [L, e, 0] }, frames: [{ id: 'B', i: 'a', j: 'b', sec: 'S' }], supports: { a: FIX }, bodies: [['b', 'c']], jloads: [{ case: 'L', joint: 'c', F: [0, 0, -P, 0, 0, 0] }] });
  near('วัตถุแข็ง: บิด P·e', Math.abs(r.force('B', 1, 'L')[3]), P * e); near('วัตถุแข็ง: จุดตามขยับ', r.disp('c', 'L')[2], r.disp('b', 'L')[2] + e * r.disp('b', 'L')[3]); near('ปฏิกิริยาโมเมนต์', r.react('a', 'L')[3], P * e);
}
{ // หน้าตัด C: น้ำหนักผ่านศูนย์ถ่วงทำให้บิด = P × ระยะถึงศูนย์กลางแรงเฉือน
  const C = Object.assign(F3.section.lippedC(0.1, 0.05, 0.02, 0.0023), { E, G, w: 7850 });
  const r = F3.solve({ secs: { C }, cases: ['L'], joints: { a: [0, 0, 0], b: [2, 0, 0] }, frames: [{ id: 'B', i: 'a', j: 'b', sec: 'C' }], supports: { a: FIX }, jloads: [{ case: 'L', joint: 'b', F: [0, 0, -100, 0, 0, 0] }] });
  near('C บิดจากแรงผ่านศูนย์ถ่วง', Math.abs(r.force('B', 1, 'L')[3]), 100 * C.e3); near('C100 พื้นที่ = SAP', C.A, 5.263e-4, 1e-4); near('C75 พื้นที่ = SAP', F3.section.lippedC(0.075, 0.045, 0.015, 0.0023).A, 4.228e-4, 1e-4);
}
{ // ความผิดพลาดต้องบอก ไม่ใช่ให้ตัวเลขมั่ว
  const base = { secs, cases: ['L'], joints: { a: [0, 0, 0], b: [L, 0, 0] }, frames: [{ id: 'B', i: 'a', j: 'b', sec: 'S' }], supports: { a: FIX }, loads: [] }, bad = (name, x, re) => { const r = F3.solve(Object.assign({}, base, x)); check(name, !r.ok && re.test(r.err.join()), r.err); };
  bad('ไม่มีจุดรองรับ', { supports: {} }, /จุดรองรับ/); bad('ไม่เสถียร', { supports: { a: PIN } }, /ไม่เสถียร/); bad('ชิ้นลอย', { joints: { a: [0, 0, 0], b: [L, 0, 0], c: [0, 5, 0], d: [3, 5, 0] }, frames: [...base.frames, { id: 'X', i: 'c', j: 'd', sec: 'S' }] }, /ไม่เสถียร/);
  bad('ไม่มีหน้าตัด', { frames: [{ id: 'B', i: 'a', j: 'b', sec: 'Z' }] }, /หน้าตัด/); bad('น้ำหนักนอกชิ้น', { loads: [{ case: 'L', frame: 'B', dir: 'G', a: 0, b: 9, wa: 1, wb: 1 }] }, /นอกชิ้น/); bad('ตัวเลขไม่ครบ', { loads: [{ case: 'L', frame: 'B', dir: 'G', a: 0, b: NaN, wa: 1, wb: 1 }] }, /ไม่ครบ/);
}

// ---------------- 2) เทียบ SAP2000 ----------------
function sap(tag, s2k, R, tol) {
  const { model, combos } = read(s2k), t0 = Date.now(), r = F3.solve(model), ms = Date.now() - t0;
  if (!r.ok) return check(tag + ' คำนวณได้', false, r.err);
  model.cases.forEach(c => { combos[c] = combos[c] || { [c]: 1 }; });
  const W = {}, put = (k, d, id) => { const o = W[k] = W[k] || { n: 0, d: 0, id: '' }; o.n++; if (!(d <= o.d)) { o.d = d; o.id = id; } };
  for (const j in R.reactions) for (const c in R.reactions[j]) if (combos[c]) { const v = r.combine(combos[c], k => r.react(j, k)); R.reactions[j][c].forEach((x, k) => put(k < 3 ? 'แรงรองรับ' : 'โมเมนต์รองรับ', Math.abs(v[k] - x), `${j} ${c}`)); }
  for (const j in R.displacements) if (model.joints[j]) for (const c in R.displacements[j]) { const v = r.combine(combos[c], k => r.disp(j, k)); R.displacements[j][c].forEach((x, k) => put('เคลื่อนที่ มม.', Math.abs(v[k] - x) * 1000, `${j} ${c}`)); }
  for (const id in R.members) if (r.frames[id]) F3.COMP.forEach((q, k) => ['max', 'min'].forEach(w2 => {
    const o = R.members[id][q], v = [-1, 1].map(s => Math.abs(r.combine(combos[o['combo_' + w2]], c => r.force(id, o['at_' + w2], c, s))[k] - o[w2]));   // ตรงจุดต่อมีสองค่า ใช้ฝั่งที่ SAP รายงาน
    put(k < 3 ? 'แรงในชิ้น' : 'โมเมนต์ในชิ้น', Math.min(...v), `${id} ${q} ${o['combo_' + w2]}`);
  }));
  for (const k in tol) check(`${tag} ${k} ต่างไม่เกิน ${tol[k]}`, W[k] && W[k].n > 0 && W[k].d <= tol[k], W[k]);
  check(tag + ' สมดุลทุกกรณี', model.cases.every(c => r.balance[c].err < 0.01));
  console.log(`${tag}: ${r.elements} ช่วง ${r.neq} สมการ ${ms} มิลลิวินาที · ` + Object.entries(W).map(([k, o]) => `${k} ต่างสุด ${o.d.toFixed(4)} (${o.n} ค่า)`).join(' · '));
}
const ex = path.join(__dirname, '..', 'examples');
sap('อาคารตัวอย่าง', fs.readFileSync(path.join(ex, 'sample-building.s2k'), 'utf8'), require('./frame3d_sample_sap.json'), { 'แรงรองรับ': 0.2, 'โมเมนต์รองรับ': 0.1, 'เคลื่อนที่ มม.': 0.01, 'แรงในชิ้น': 1, 'โมเมนต์ในชิ้น': 0.1 });
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'f3d-')), 't12.s2k'), t12 = path.join(ex, 't12', 't12.bm.json');
const py = spawnSync('python3', [path.join(__dirname, 'sap_export.py'), t12, '-o', tmp], { encoding: 'utf8' });
check('ส่งออก s2k ท12', fs.existsSync(tmp), py.stderr);
if (fs.existsSync(tmp)) sap('ท12', fs.readFileSync(tmp, 'utf8'), JSON.parse(fs.readFileSync(t12, 'utf8')).results, { 'แรงรองรับ': 0.2, 'โมเมนต์รองรับ': 0.1, 'เคลื่อนที่ มม.': 0.01, 'แรงในชิ้น': 1, 'โมเมนต์ในชิ้น': 0.1 });
fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
console.log(`frame3d: ผ่าน ${pass} · ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);

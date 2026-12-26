// ผลวิเคราะห์จากเว็บในรูปแบบ results (FrameOut.toResults) เทียบผล SAP ของ ท12: แรง จุดต่อ การเคลื่อนที่ และผลตรวจเหล็กทั้งอาคาร · รัน: node tools/test_frameresults.js
const RcWsd = require('../lib/rcwsd.js'); global.RcWsd = global.RcWsd || RcWsd;
const B = require('../lib/bm2frame.js'), O = require('../lib/frameout.js'), K = require('../lib/steelchk.js'), m = require('../examples/t12/t12.bm.json');
let pass = 0, fail = 0;
const ok = (t, c, x) => { if (c) pass++; else { fail++; console.log('FAIL', t, x === undefined ? '' : JSON.stringify(x)); } };
const before = JSON.stringify(m), b = B.build(m), R = O.run(b), w = O.toResults(m, b, R), s = m.results;
const keys = o => Object.keys(o).sort().join(), diff = (a, c) => Math.max(...a.map((v, i) => Math.abs(v - c[i])));
ok('ไม่แก้โมเดล', JSON.stringify(m) === before);
for (const k of ['members', 'reactions', 'by_combo', 'steel_combo', 'frame_joints', 'merged']) ok('รายการครบเท่า SAP: ' + k, keys(w[k]) === keys(s[k]), Object.keys(w[k]).length + '/' + Object.keys(s[k]).length);
ok('ชุดผสมเหมือน SAP', w.cases_used.slice().sort().join() === s.cases_used.slice().sort().join());
ok('จุดต่อตามแนวชิ้นเหมือน SAP', Object.keys(s.frame_joints).every(f => s.frame_joints[f].join() === (w.frame_joints[f] || []).join()), Object.keys(s.frame_joints).filter(f => s.frame_joints[f].join() !== (w.frame_joints[f] || []).join()).slice(0, 3));
// ค่ามากสุด/ต่ำสุดของ SAP: ที่สถานีเดียวกันต้องเท่ากัน · ของเว็บห้ามน้อยกว่า (เว็บหายอดระหว่างสถานีด้วย จึงสูงกว่าได้เล็กน้อย)
let d = 0, less = 0, more = 0; const C = ['P', 'V2', 'V3', 'T', 'M2', 'M3'];
for (const f in s.members) C.forEach((c, q) => ['max', 'min'].forEach(k => {
  const e = s.members[f][c], x = w.members[f][c][k], sg = k === 'max' ? 1 : -1, F = R.combos[e['combo_' + k]];
  d = Math.max(d, Math.min(...[-1, 1].map(sd => Math.abs(Object.keys(F).reduce((a, l) => a + F[l] * R.r.force(f, e['at_' + k], l, sd)[q], 0) - e[k])))); less = Math.max(less, sg * (e[k] - x)); more = Math.max(more, sg * (x - e[k]));
}));
console.log(`ค่ามากสุดในชิ้น: สถานีเดียวกันต่างจาก SAP ไม่เกิน ${d.toFixed(2)} · ยอดระหว่างสถานีสูงกว่า SAP ไม่เกิน ${more.toFixed(1)}`); ok('แรงที่สถานีเดียวกับ SAP < 0.6', d < 0.6, d); ok('ค่ามากสุดของเว็บไม่น้อยกว่า SAP', less < 0.6, less);
d = 0; for (const f in s.by_combo) for (const c in s.by_combo[f]) for (const e of ['i', 'j']) d = Math.max(d, diff(s.by_combo[f][c][e], w.by_combo[f][c][e])); ok('แรงปลายเสารายชุด < 0.6', d < 0.6, d);
d = 0; for (const j in s.reactions) for (const c in s.reactions[j]) d = Math.max(d, diff(s.reactions[j][c], w.reactions[j][c])); ok('แรงลงฐานรายชุด < 0.2', d < 0.2, d);
d = 0; let miss = 0; for (const j in s.displacements) if (!w.displacements[j]) miss++; else for (const c in s.displacements[j]) d = Math.max(d, diff(s.displacements[j][c], w.displacements[j][c])); ok('การเคลื่อนที่ < 0.01 มม. ครบทุกจุด', d < 1e-5 && !miss, [d, miss]);
// ผลปลายทาง: ตรวจเหล็กทั้งอาคารด้วยผลเว็บ = ด้วยผล SAP
const A = K.analyze(m), W = K.analyze(Object.assign({}, m, { results: w })), byId = Object.fromEntries(W.members.map(e => [e.id, e]));
ok('ตรวจเหล็กครบทุกชิ้น', A.members.length === W.members.length && !W.warn.length, W.warn);
let q = 0, qi = '', bad = []; for (const e of A.members) { const x = byId[e.id], v = Math.abs(e.ratio - x.ratio); if (v > q) { q = v; qi = e.id; } if (e.ok !== x.ok || (e.sug || {}).name !== (x.sug || {}).name) bad.push(e.id); }
console.log(`อัตราส่วนเหล็ก ต่างจากใช้ผล SAP ไม่เกิน ${q.toFixed(4)} (${qi})`); ok('อัตราส่วนเหล็กต่าง < 0.01', q < 0.01, [q, qi]); ok('ผ่าน/ไม่ผ่าน และหน้าตัดที่เสนอ เหมือนกันทุกชิ้น', !bad.length, bad);
console.log(`frameresults: ผ่าน ${pass} · ไม่ผ่าน ${fail}`); process.exit(fail ? 1 : 0);

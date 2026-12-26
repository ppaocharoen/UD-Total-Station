// แท็บวิเคราะห์โครงสร้าง ก้อน 2: lib/bm2frame.js ต้องได้โมเดลวิเคราะห์เดียวกับ tools/sap_export.py (จุด ชิ้น หน้าตัด จุดผูก น้ำหนัก ชุดผสม)
// ใช้: node tools/test_bm2frame.js [โมเดล.bm.json ...]   (ไม่ระบุ = ท12 + อาคารตัวอย่าง)
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const B2 = require('../lib/bm2frame.js'), F3 = require('../lib/frame3d.js'), { read } = require('./s2k_read.js');
let pass = 0, fail = 0;
const check = (name, ok, msg) => { if (ok) pass++; else { fail++; console.log('FAIL', name, msg === undefined ? '' : JSON.stringify(msg).slice(0, 600)); } };
const near = (a, b, t = 1e-6) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= t * Math.max(1, Math.abs(b)));
const deep = (a, b, t) => (a && b && typeof a === 'object' && typeof b === 'object') ? Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => deep(a[k], b[k], t)) : near(a, b, t);
const ex = path.join(__dirname, '..', 'examples'), files = process.argv.length > 2 ? process.argv.slice(2) : [path.join(ex, 't12', 't12.bm.json'), path.join(ex, 'sample-building.bm.json')];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b2f-'));
if (process.argv.length <= 2) {   // วัสดุและน้ำหนักที่กรอกเอง: E หน่วยน้ำหนัก ν ตัวคูณน้ำหนักตัวเอง น้ำหนักที่จุด แรงทุกทิศ
  const m = JSON.parse(fs.readFileSync(files[0], 'utf8')), b = m.members.find(x => x.type === 'tie_beam' || x.type === 'beam'), P = 'SDL', f = path.join(dir, 'custom.bm.json');
  for (const x of m.materials) Object.assign(x, x.kind === 'concrete' ? { E: 230000, unit_weight: 2450, nu: 0.18 } : { E: 2.1e6, unit_weight: 7900, nu: 0.28 });
  m.loads.patterns.find(p => p.self_weight).self_weight = 1.1; m.loads.node_loads = [{ id: 'NL-1', pattern: P, node: b.i, force: [100, -50, -300, 20, 30, 5] }];
  m.loads.member_loads.push({ id: 'U1', pattern: P, member: b.id, kind: 'uniform', value: 120, dir: 'gravity' }, { id: 'U2', pattern: P, member: b.id, kind: 'trapezoid', value: [50, 150], at: [0.2, 1.1], dir: 'Y' }, { id: 'U3', pattern: P, member: b.id, kind: 'point', value: 500, at: 0.6, dir: 'local2' });
  fs.writeFileSync(f, JSON.stringify(m)); files.push(f);
}
for (const file of files) {
  const tag = path.basename(file), s2k = path.join(dir, 'm.s2k'), m = JSON.parse(fs.readFileSync(file, 'utf8')), before = JSON.stringify(m);
  const py = spawnSync('python3', [path.join(__dirname, 'sap_export.py'), file, '-o', s2k], { encoding: 'utf8' });
  if (py.status !== 0) { check(tag + ' ส่งออก s2k', false, py.stderr); continue; }
  const ref = read(fs.readFileSync(s2k, 'utf8')), t0 = Date.now(), got = B2.build(m), ms = Date.now() - t0, A = got.model, R = ref.model;
  check(tag + ' ไม่แก้โมเดลต้นทาง', JSON.stringify(m) === before);
  const map = (k, a, b, t) => { const ka = Object.keys(a).sort(), kb = Object.keys(b).sort(); check(`${tag} ${k} ครบ`, ka.join() === kb.join(), [ka.filter(x => !(x in b)).slice(0, 5), kb.filter(x => !(x in a)).slice(0, 5)]); const bad = kb.filter(x => x in a && !deep(a[x], b[x], t)); check(`${tag} ${k} ตรง`, !bad.length, bad.slice(0, 3).map(x => [x, a[x], b[x]])); };
  map('จุด', A.joints, R.joints); map('จุดรองรับ', A.supports, R.supports); map('หน้าตัด', A.secs, R.secs); map('ชุดผสม', got.combos, ref.combos); map('น้ำหนักตัวเอง', A.selfw, R.selfw);
  const fr = q => Object.fromEntries(q.map(f => [f.id, { i: f.i, j: f.j, sec: f.sec, ang: f.ang || 0, off: f.off || [0, 0, 0], rel: f.rel || {} }])); map('ชิ้น', fr(A.frames), fr(R.frames));
  check(tag + ' จุดผูก', JSON.stringify(A.bodies) === JSON.stringify(R.bodies), [A.bodies.length, R.bodies.length]); check(tag + ' กรณี', A.cases.join() === R.cases.join());
  const ld = q => { const o = {}; q.forEach(l => { (o[`${l.case} ${l.frame} ${l.dir} ${l.P !== undefined ? 'P' : 'w'}`] = o[`${l.case} ${l.frame} ${l.dir} ${l.P !== undefined ? 'P' : 'w'}`] || []).push(l.P !== undefined ? [l.a, l.P] : [l.a, l.b, l.wa, l.wb]); }); Object.values(o).forEach(v => v.sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] || 0) - (b[2] || 0))); return o; };
  map('น้ำหนัก', ld(A.loads), ld(R.loads), 2e-5);
  check(tag + ' น้ำหนักที่จุด', deep(A.jloads.map(q => ({ case: q.case, joint: q.joint, F: q.F })).reduce((o, q, i) => Object.assign(o, { [`${i} ${q.case} ${q.joint}`]: q.F }), {}), R.jloads.reduce((o, q, i) => Object.assign(o, { [`${i} ${q.case} ${q.joint}`]: q.F }), {})), [A.jloads, R.jloads]);
  const lost = /ไม่ต่อถึงฐานราก/.test(py.stdout); check(tag + ' ชิ้นลอย', (got.lost.length > 0) === lost, got.lost);
  if (!lost && A.cases.length) { const a = F3.solve(A), b = F3.solve(R); check(tag + ' คำนวณได้', a.ok && b.ok, a.err); if (a.ok && b.ok) { let d = 0; for (const j in A.supports) for (const c of A.cases) a.react(j, c).forEach((v, k) => { d = Math.max(d, Math.abs(v - b.react(j, c)[k])); }); check(tag + ' แรงรองรับตรงกับทาง s2k', d < 0.02, d); } }
  console.log(`${tag}: ${A.frames.length} ชิ้น ${Object.keys(A.joints).length} จุด ${A.loads.length} น้ำหนัก แปลง ${ms} มิลลิวินาที`);
}
fs.rmSync(dir, { recursive: true, force: true });
console.log(`bm2frame: ผ่าน ${pass} · ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);

// หลังคาเหล็กของอาคารที่สร้างในเว็บ (lib/roofbuild.js): น้ำหนักและลมเทียบคิดมือ · เว็บ = ไฟล์ส่ง SAP · validate ผ่าน · แก้โครงสร้างแล้วสร้างใหม่ เอาออกแล้วเหมือนเดิม · รัน: node tools/test_roofbuild.js
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const G = require('../lib/gridmodel.js'), RB = require('../lib/roofbuild.js'), BL = require('../lib/buildload.js'), GE = require('../lib/gridedit.js'), LE = require('../lib/loadedit.js'), B2 = require('../lib/bm2frame.js'), O = require('../lib/frameout.js'), SC = require('../lib/steelchk.js'), { read } = require('./s2k_read.js');
const D = { lib: require('./unit_weights.json'), tables: require('./wind_1311.json') };
let pass = 0, fail = 0; const check = (n, ok, m) => { if (ok) pass++; else { fail++; console.log('FAIL', n, m === undefined ? '' : JSON.stringify(m).slice(0, 600)); } }, near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;
const base = o => { const g = G.build(Object.assign(G.defaults(), { name: 'ทดสอบ', x: '4,4,4', y: '4,4', h: '3.2', fc: 240, roof: 'beam' }, o), D); if (g.err.length) throw new Error(g.err.join()); return g.model; }, clone = o => JSON.parse(JSON.stringify(o));
const total = (w, a, k) => Object.keys(w.model.supports).reduce((t, x) => a.r.react(x, k).slice(0, 3).map((v, i) => v + t[i]), [0, 0, 0]), len = (m, x) => { const N = Object.fromEntries(m.nodes.map(n => [n.id, n])), a = N[x.i], b = N[x.j]; return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); };
const LD = L => JSON.stringify(L.map(l => [l.case, l.frame, l.dir, ...[l.a, l.b, l.wa, l.wb, l.P].map(v => (v === undefined ? null : +(+v).toFixed(2)))]).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)));

// ---------------- รูปแบบต่าง ๆ: ต่อถึงฐานทุกชิ้น น้ำหนักลงฐานครบ เว็บ = ไฟล์ส่ง SAP
const CASES = [['จั่ว สัน X', { pitch: 25 }], ['จั่ว สัน Y ไม่มีเสากลางสัน', { ridge: 'Y', pitch: 15, up: 0.3 }], ['เพิงต่ำฝั่ง A', { form: 'shed', pitch: 4 }], ['เพิงต่ำฝั่งท้าย สัน Y', { form: 'shed', ridge: 'Y', low: '2', pitch: 5 }], ['โครงถัก', { sys: 'truss', pitch: 20 }], ['โครงถักปลายสูง ยกโครง', { sys: 'truss', ridge: 'Y', pitch: 30, heel: 0.3, up: 0.5 }], ['กระเบื้อง มีฝ้า ไม่ยื่น', { pitch: 30, ov: 0, og: 0, cover: 'cpac_tile', cw: 50, ceil: 9.1 }]];
CASES.forEach(([n, o], i) => {
  const m = base({ wall: 'brick_half' }), s = Object.assign({ ct: 0.4 }, o), W0 = total(B2.build(m), O.run(B2.build(m)), 'SDL')[2], DL0 = total(B2.build(m), O.run(B2.build(m)), 'DL')[2], r = RB.apply(m, s, D); check(n + ' สร้างได้', !r.err && !r.warn.length, r); if (r.err) return;
  const w = B2.build(m), a = O.run(w); check(n + ' ต่อถึงฐานทุกชิ้น', a.ok && !w.lost.length && !w.warn.some(x => /ไม่ได้ต่อ|ไม่พบ|ไม่ยื่น/.test(x)), [a.err, w.lost.slice(0, 3), w.warn]); if (!a.ok) return;
  const f = Object.assign(RB.defaults(), s), Lu = f.ridge === 'X' ? 12 : 8, Lv = f.ridge === 'X' ? 8 : 12, Ap = (Lu + 2 * f.og) * (Lv + 2 * f.ov), A = Ap / Math.cos(f.pitch * Math.PI / 180), wt = f.cover === 'metal_sheet' ? 3.14 : 50;
  check(n + ' พื้นที่มุงเทียบมือ', near(r.area, A, 1e-6), [r.area, A]); check(n + ' วัสดุมุงและฝ้าลงฐานครบ', near(total(w, a, 'SDL')[2] - W0, A * wt + Ap * (f.ceil || 0), 0.5), [total(w, a, 'SDL')[2] - W0, A * wt]); check(n + ' น้ำหนักจร 50 ต่อพื้นที่ราบ', near(total(w, a, 'LR')[2], Ap * 50, 0.5), total(w, a, 'LR'));
  check(n + ' น้ำหนักเหล็กลงฐาน', Math.abs(total(w, a, 'DL')[2] - DL0 - r.kg) < 0.05 * r.kg, [total(w, a, 'DL')[2] - DL0, r.kg]);   // ตาราง มอก. คิดมุมโค้ง หน้าตัดในโมเดลต่างได้เล็กน้อย
  check(n + ' ไม่มีชิ้นหลังคาผูกกับคาน คสล. นอกจากที่ดั้ง', w.model.bodies.every(b => b.every(j => !w.model.supports[j])) && Object.keys(w.body).every(j => j.startsWith('SR-N')), Object.keys(w.body).slice(0, 5));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'udrf-')), p = path.join(dir, 'a.bm.json'), k = path.join(dir, 'a.s2k'); if (n !== 'เพิงต่ำฝั่ง A') BL.setWind(m, { V50: 25, terrain: 'A', Iw: 1, cpi_case: 2 }, D.tables); fs.writeFileSync(p, JSON.stringify(m)); const run = q => spawnSync('python3', q, { encoding: 'utf8' });
  const v = run([path.join(__dirname, 'validate.py'), p]); check(n + ' validate', v.status === 0 && !/ERROR/.test(v.stdout), v.stdout.slice(-400) + v.stderr.slice(-300)); const q = run([path.join(__dirname, 'sap_export.py'), p, '-o', k]); check(n + ' ส่งออก SAP', q.status === 0, q.stderr.slice(-400)); if (q.status) return;
  const S = read(fs.readFileSync(k, 'utf8')).model, w2 = B2.build(m), B = q => JSON.stringify(q.bodies.map(b => b.map(j => q.joints[j].map(v => v.toFixed(4)).join()).sort().join('|')).sort());   // เทียบด้วยพิกัด ชื่อจุดที่สร้างปัดเลขต่างกันได้
  check(n + ' เว็บ = ไฟล์ส่ง SAP', S.frames.length === w2.model.frames.length && Object.keys(S.joints).length === Object.keys(w2.model.joints).length && LD(S.loads) === LD(w2.model.loads) && B(S) === B(w2.model), [S.frames.length, w2.model.frames.length, S.loads.length, w2.model.loads.length, S.bodies.length, w2.model.bodies.length]);
});

// ---------------- ลมเทียบคิดมือ (จั่ว สัน X ไม่ยื่น ลม +Y มุมฝั่งกริด 1 แรงดันภายในลบ)
{
  const m = base({ x: '5,5,5,5', y: '4,4' }), pitch = 25; RB.apply(m, { pitch, ct: 0.4, ov: 0, og: 0 }, D); const r = BL.setWind(m, { V50: 25, terrain: 'A', Iw: 1, cpi_case: 2 }, D.tables); check('ลม: คิดได้', !r.err && m.loads.patterns.filter(p => p.kind === 'wind').length === 16, r);
  const d = r.derived, rf = m.roofs[0], tn = Math.tan(pitch * Math.PI / 180), hw = rf.eave, bs = m.loads.wind.basis, C = k => { const P = bs.slope[k]; for (let i = 1; i < P.length; i++) if (pitch <= P[i][0]) return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * (P[i][0] === P[i - 1][0] ? 0 : (pitch - P[i - 1][0]) / (P[i][0] - P[i - 1][0])); return P[P.length - 1][1]; };
  check('ลม: ความสูงอ้างอิง = กึ่งกลางหลังคา', near(d.h, hw + 4 * tn / 2, 0.002), [d.h, hw]); check('ลม: สันตามหลังคา', d.ridge === 'X');
  const y = d.y_E, L = 20, pi = bs.Cgi * bs.Cpi[0], Fy = d.q * ((C('1E') - C('4E')) * y + (C('1') - C('4')) * (L - y)) * hw + d.q * 4 * tn * ((C('2E') - C('3E')) * y + (C('2') - C('3')) * (L - y)), Fz = d.q * 4 * ((C('2E') + C('3E') - 2 * pi) * y + (C('2') + C('3') - 2 * pi) * (L - y));
  const w = B2.build(m), a = O.run(w), z = m.loads.wind.zones.find(q => q.id === 'Y+0N').pattern, R = total(w, a, z); check('ลม: แรงราบรวมเทียบมือ', near(-R[1], Fy, 0.02 * Math.abs(Fy)), [-R[1], Fy]); check('ลม: แรงยกรวมเทียบมือ', near(R[2], Fz, 0.02 * Math.abs(Fz)), [R[2], Fz]);
  const nw = m.combos.filter(c => z in c.factors).length; check('ลม: ชุดผสมครบ', nw === 3, nw);
  const X = m.loads.wind.zones.find(q => q.id === 'X+0N').pattern, Rx = total(w, a, X), ends = d.q * (() => { const e = Math.min(y, 8), H = v => hw + Math.min(v, 8 - v) * tn; let AE = 0; for (let i = 0; i < 8000; i++) { const v = (i + 0.5) * 8 / 8000; if (v <= e) AE += H(v) * 8 / 8000; } const At = 8 * hw + 16 * tn; return AE * (C('1E') - C('4E')) + (At - AE) * (C('1') - C('4')); })(); check('ลม: ลมขนานสัน แรงบนผนังจั่วเทียบมือ', near(-Rx[0], ends, 0.03 * ends), [Rx, ends]);
  RB.clear(m); check('ลม: เอาหลังคาออกแล้วคิดแบบหลังคาแบน', BL.refresh(m) === '' && m.loads.wind.derived.ref.includes('หลังคาแบน'));
}
{ // เพิงไม่เกิน 5° ครึ่งต้นลม 2 ครึ่งท้ายลม 3 · ชันกว่านั้นบอกเหตุผล
  const m = base({ x: '5,5,5,5' }); RB.apply(m, { form: 'shed', pitch: 4, ct: 0.4, ov: 0, og: 0 }, D); const r = BL.setWind(m, { V50: 25, terrain: 'A', Iw: 1, cpi_case: 2 }, D.tables), d = r.derived, b = m.loads.wind.basis, w = B2.build(m), a = O.run(w), y = d.y_E, pi = b.Cgi * b.Cpi[0], c = k => b.perp[k] - pi, Fz = d.q * 4 * ((c('2E') + c('3E')) * y + (c('2') + c('3')) * (20 - y));
  for (const k of ['Y+0N', 'Y-0N']) { const R = total(w, a, m.loads.wind.zones.find(q => q.id === k).pattern); check('ลมเพิง: แรงยกเทียบมือ ' + k, near(R[2], Fz, 0.03 * Math.abs(Fz)), [R[2], Fz]); }
  RB.apply(m, { form: 'shed', pitch: 10, ct: 0.4 }, D); check('ลมเพิงชันเกิน 5°: เอาลมออกพร้อมเหตุผล', /เกิน 5°/.test(BL.refresh(m)) && !m.loads.wind && !m.loads.patterns.some(p => p.kind === 'wind'));
}

// ---------------- แก้โครงสร้าง เอาออก เก็บและเปิดใหม่
{
  const m = base({ V50: 25, Iw: 1, cpi: 2, wall: 'brick_half' }), m0 = clone(m), b0 = LE.capture(m); RB.apply(m, { pitch: 20, ct: 0.4 }, D); BL.refresh(m); const n0 = m.members.length, full = clone(m);
  const d = clone(LE.diff(b0, m)), m2 = clone(m0); LE.apply(m2, LE.capture(m2), d); const srt = q => JSON.stringify(['nodes', 'members', 'sections', 'roofs', 'combos'].map(k => q[k].slice().sort((a, b) => (a.id < b.id ? -1 : 1)))); check('เก็บส่วนต่างแล้วเปิดใหม่ได้เท่าเดิม', srt(m2) === srt(m));
  GE.setSize(m, ['B-RF-A-1'], 0.2, 0.5); check('แก้คานแล้วน้ำหนักหลังคายังอยู่', m.loads.area_loads.some(a => a.targets.includes('R1'))); check('สร้างใหม่ได้เท่าเดิม', RB.refresh(m) === '' && m.members.length === n0 && m.members.filter(x => x.seat).every((x, i) => x.id === full.members.filter(y => y.seat)[i].id));
  GE.remove(m, m.members.filter(x => /^B-RF-2-/.test(x.id)).map(x => x.id)); const r = RB.refresh(m); check('ลบคานขวางหนึ่งแนว อกไก่ยังมีที่รับ', r === '' && !B2.build(m).lost.length, r);
  LE.apply(m, b0, null); check('คืนค่าจากไฟล์: ไม่มีหลังคา', !m.roofs && m.members.length === m0.members.length);
  RB.apply(m, { pitch: 20, ct: 0.4 }, D); BL.refresh(m); RB.clear(m); BL.refresh(m); check('เอาหลังคาออก: ชิ้น น้ำหนัก วัสดุ เท่าก่อนใส่', JSON.stringify([m.nodes, m.members, m.sections, m.materials, m.loads.patterns]) === JSON.stringify([m0.nodes, m0.members, m0.sections, m0.materials, m0.loads.patterns]) && JSON.stringify(m.combos.map(c => c.id).sort()) === JSON.stringify(m0.combos.map(c => c.id).sort()), [m.loads.patterns.map(p => p.id), m.combos.length, m0.combos.length]);
}
{ // อาคารแคบหนึ่งช่วง สันไม่มีเสา ไม่มีคานขวาง → บอกเหตุผล
  const m = base({ x: '4,4', y: '6' }); GE.remove(m, m.members.filter(x => /^B-RF-[123]-/.test(x.id)).map(x => x.id)); const r = RB.apply(m, { pitch: 20, ct: 0.4 }, D); check('ไม่มีคานรับดั้งใต้สัน', r.err && /แนวสัน/.test(r.err[0]), r); check('โครงถักไม่ต้องมีคานขวาง', !RB.apply(m, { pitch: 20, ct: 0.4, sys: 'truss' }, D).err);
}
{ // ค่าที่ต้องกรอกเองและค่าผิด
  const e = o => (RB.apply(base({}), Object.assign({ pitch: 20, ct: 0.4 }, o), D).err || []).join(' | '); check('ไม่เดาความชันและความหนาแผ่น', /ความชัน.*ยังไม่ได้กรอก/.test(e({ pitch: '' })) && /ความหนา.*ยังไม่ได้กรอก/.test(e({ ct: '' }))); check('กระเบื้องต้องกรอกน้ำหนัก', /น้ำหนักวัสดุมุง/.test(e({ cover: 'cpac_tile' })));
  check('โครงถักเตี้ยไป', /เตี้ย/.test(e({ sys: 'truss', pitch: 3, panel: 1 })) || !e({ sys: 'truss', pitch: 3, panel: 1 })); check('ปลายโครงต่ำเกินไป', /ปลายโครงถัก/.test(e({ sys: 'truss', heel: 0.05 }))); check('หน้าตัดที่ยังไม่รองรับ', /แป/.test(e({ purlin: 'WF200x100x5.5x8' }))); check('โครงถักกับเพิง', /จั่วเท่านั้น/.test(e({ form: 'shed', pitch: 4, sys: 'truss' })));
  const g = G.build(Object.assign(G.defaults(), { fc: 240, roof: 'steel', h: '3.2' }), D); check('หน้าสร้างอาคาร: บอกค่าหลังคาที่ขาด', g.err.length === 2 && g.err.every(x => /หลังคาเหล็ก/.test(x)), g.err); const h = G.build(Object.assign(G.defaults(), { fc: 240, roof: 'steel', h: '3.2', rf: { pitch: 20, ct: 0.4 }, V50: 25, Iw: 1, cpi: 1 }), D); check('หน้าสร้างอาคาร: ได้หลังคาและลม', !h.err.length && h.rf.kg > 0 && h.model.loads.wind.derived.ridge === 'X', h.err);
}
{ // หน้าออกแบบตรวจเหล็กได้ทุกชิ้น
  const m = base({}); RB.apply(m, { pitch: 20, ct: 0.4 }, D); const w = B2.build(m), R = O.run(w); m.results = O.toResults(m, w, R); { const c = SC.analyze(m, { suggest: false }), bad = c.members.filter(x => !x.res); check('หน้าออกแบบ: ตรวจได้ทุกชิ้น', c.members.length === m.members.filter(x => x.seat).length && !bad.length, [c.members.length, bad.slice(0, 3).map(x => x.id)]); }
}
console.log(`roofbuild: ผ่าน ${pass} · ไม่ผ่าน ${fail}`); process.exit(fail ? 1 : 0);

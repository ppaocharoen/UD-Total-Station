// แท็บวิเคราะห์โครงสร้าง ก้อน 3: แบบสำเร็จ (lib/framepreset.js) + ผลสำหรับหน้าจอ (lib/frameout.js) เทียบสูตรปิดและวิธีจุดต่อ
const P = require('../lib/framepreset.js'), O = require('../lib/frameout.js');
let pass = 0, fail = 0;
const check = (n, ok, m) => { if (ok) pass++; else { fail++; console.log('FAIL', n, m === undefined ? '' : JSON.stringify(m)); } };
const near = (n, a, b, t = 1e-6) => check(n, Number.isFinite(a) && Math.abs(a - b) <= t * Math.max(1e-3, Math.abs(b)), [a, b]);
const go = (k, p, f) => { const d = Object.assign(P.make(k, Object.assign(P.defaults(k), p)), { self: false }); if (f) f(d); const b = P.toModel(d); check(k + ' ข้อมูลครบ', !b.err.length, b.err); const r = O.run(b); check(k + ' คำนวณได้', r.ok, r.err); return r; };
const w = 900;
{ const r = go('beam', { spans: '6' }), e = r.env('B1'); near('คานช่วงเดียว M', e.M3.max, w * 36 / 8); check('ชุดผสมที่คุม', e.M3.cmax === 'D+L', e.M3); near('แรงเฉือน', e.V2.max, w * 3);
  const R = r.reactions(); check('จุดรองรับจริง 2 จุด', R.length === 2, R); near('แรงลงฐาน', R[0].max, w * 3); near('แรงลงฐานน้อยสุด = คงที่อย่างเดียว', R[0].min, 600 * 3);
  const s = P.secProps({ kind: 'rc', b: 0.2, h: 0.4, fc: 210 }), d = r.defl('B1'); near('แอ่น', d.d, 5 * w * 6 ** 4 / (384 * s.E * s.I33) + w * 36 / (8 * s.G * s.A2), 1e-5); near('ตำแหน่งแอ่นมากสุด', d.x, 3); near('อัตราส่วน L/แอ่น', d.ratio, 6 / d.d); }
{ const r = go('beam', { spans: '4', cr: 1.5 }); near('คานยื่น M ที่จุดรองรับ', r.env('B1').M3.min, -w * 1.5 * 1.5 / 2); near('ปลายยื่นไม่มีโมเมนต์', r.diagram('B2', 'D+L', 'M3').pop().v, 0, 1e-3); }
{ const r = go('frame', { bays: '4 4', stories: '3', wl: 300 }); const S = r.supports.map(j => r.react(j, 'D+L')); near('โครงเสาคาน ΣFz', S.reduce((s, v) => s + v[2], 0), 1200 * 8); near('ΣFx จากลม', r.supports.reduce((s, j) => s + r.react(j, 'WL')[0], 0), -300); check('ลมสองทิศ', r.names.includes('D-W') && r.names.includes('.6D+W')); near('ไม่มีแรงนอกระนาบ', Math.max(...r.supports.map(j => Math.abs(r.react(j, 'D+W')[1]))), 0, 1e-3); }
{ // โครงถักคอร์ดขนาน Pratt: วิธีตัด — คอร์ดล่างกลาง = M/h (คอร์ดเป็นชิ้นต่อเนื่อง ต่างเล็กน้อยจากหมุนทุกปลาย จึงทดสอบแบบหมุนทุกปลายด้วย)
  const q = go('truss', { shape: 'flat', span: 6, height: 1, n: 6, dl: 100, ll: 0 }, d => d.frames.forEach(f => { f.pin = 'ij'; })), M = 100 * 36 / 8;
  near('คอร์ดบนกลาง = −M/h', q.diagram('TC3', 'D', 'P')[0].v, -M); near('คอร์ดล่าง = M(ห่างหนึ่งช่อง)/h', q.diagram('BC3', 'D', 'P')[0].v, 100 * 2 * 4 / 2); near('แรงลงฐาน', q.react('L0', 'D')[2], 300);
  const g = go('truss', { shape: 'gable', wl: 200 }); check('ลมยก = แรงถอน', g.reactions().every(x => x.min < 0), g.reactions()); near('จั่ว แรงลงฐาน', g.react('L0', 'D+L')[2], 160 * 4, 1e-6); }
{ const d = P.make('beam', P.defaults('beam')), b = x => P.toModel(Object.assign(JSON.parse(JSON.stringify(d)), x)).err.join(); check('ไม่มีจุดรองรับ', /จุดรองรับ/.test(b({ sups: [] }))); check('ชื่อหน้าตัดผิด', /ไม่รู้จัก/.test(b({ secs: [{ id: 'B1', kind: 'steel', name: 'XX' }] }))); check('น้ำหนักบนชิ้นที่ไม่มี', /ไม่พบชิ้น/.test(b({ loads: [{ case: 'DL', on: 'ZZ', type: 'w', dir: 'G', v: 1 }] }))); check('ระยะนอกชิ้น', /นอกชิ้น/.test(b({ loads: [{ case: 'DL', on: 'B1', type: 'P', dir: 'G', v: 1, a: 99 }] }))); check('กรอกไม่พอ', P.make('beam', { spans: '', s: {} }) === null); }
['BOX75x75x3.2', 'C100x50x20x2.3', '2C100x50x20x2.3', 'WF200x100x5.5x8', 'PIPE60.5x3.2'].forEach(n => { const s = P.secProps({ kind: 'steel', name: n }); check('หน้าตัดเหล็ก ' + n, s && ['A', 'I33', 'I22', 'J', 'A2', 'A3', 'w'].every(k => s[k] > 0) && s.w > 7000 && s.w < 8600, s); });
{ // ค่าสูงสุดทุกชุดผสมต้องตรงกับไล่ดูทีละชุด (ท12)
  const m = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../examples/t12/t12.bm.json'), 'utf8')), b = require('../lib/bm2frame.js').build(m), t = Date.now(), r = O.run(b); let bad = [];
  for (const id of Object.keys(r.r.frames)) { const e = r.env(id), s = m.results.members[id]; if (s) for (const k in e) { if (e[k].max < s[k].max - 0.6 || e[k].min > s[k].min + 0.6) bad.push([id, k, e[k].max, s[k].max]); } }
  check('ท12 ค่าสูงสุดไม่ต่ำกว่า SAP', !bad.length, bad.slice(0, 4)); console.log('ท12 ค่าสูงสุดทุกชิ้นทุกชุดผสม', Date.now() - t, 'มิลลิวินาที'); }
console.log(`framepreset: ผ่าน ${pass} · ไม่ผ่าน ${fail}`); process.exit(fail ? 1 : 0);

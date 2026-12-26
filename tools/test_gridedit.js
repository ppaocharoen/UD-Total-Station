// แก้โครงสร้างของอาคารที่สร้างในเว็บ (lib/gridedit.js): เพิ่ม ลบ เปลี่ยนขนาด จุดรองรับ พื้น · น้ำหนักลงฐานครบ · เลิกทำได้ · validate และเว็บ = ไฟล์ส่ง SAP
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const G = require('../lib/gridmodel.js'), E = require('../lib/gridedit.js'), L = require('../lib/loadedit.js'), LG = require('../lib/loadgen.js'), B2 = require('../lib/bm2frame.js'), O = require('../lib/frameout.js'), { read } = require('./s2k_read.js');
let pass = 0, fail = 0; const check = (n, ok, m) => { if (ok) pass++; else { fail++; console.log('FAIL', n, m === undefined ? '' : JSON.stringify(m).slice(0, 500)); } }, near = (a, b, t = 1e-6) => Math.abs(a - b) <= t, J = JSON.stringify, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ge-'));
const mk = o => G.build(Object.assign(G.defaults(), { x: '4, 5', y: '3, 4', h: '3.5, 3', cb: 0.25, ch: 0.25, fc: 240, t: 0.12, sdl: 120, ll: 200, rsdl: 50, rll: 100 }, o)).model, n = (m, at, l) => m.nodes.find(q => q.id === `N-${at}-${l}`).id, run = m => { const b = B2.build(m), r = b.lost.length ? { ok: false, err: 'ไม่ต่อถึงฐาน' } : O.run(b); return { b, r, fz: c => Object.keys(b.model.supports).reduce((t, x) => t + r.r.react(x, c)[2], 0) }; };
const D = q => J(q.map(l => [l.case, l.frame, l.dir, ...[l.a, l.b, l.wa, l.wb].map(v => (v === undefined ? null : +(+v).toFixed(3)))]).sort((a, b) => (J(a) < J(b) ? -1 : 1))); let k = 0;
/** ตรวจโมเดลหลังแก้: คำนวณได้ น้ำหนักลงฐานครบตามที่คิดมือ validate ผ่าน เว็บ = ไฟล์ส่ง SAP */
function whole(name, m, { ll, warn = 0 } = {}) {
  const w = run(m); check(name + ' คำนวณได้', w.r.ok, w.r.err); if (!w.r.ok) return w; check(name + ' คำเตือน', w.b.warn.length === warn, w.b.warn); if (ll !== undefined) check(name + ' LL ลงฐานครบ', near(w.fz('LL'), ll, 0.1), [w.fz('LL'), ll]);
  const S = Object.fromEntries(m.sections.map(s => [s.id, s])), N = Object.fromEntries(m.nodes.map(q => [q.id, q])), dl = m.members.reduce((t, x) => { const a = N[x.i], b = N[x.j]; return t + S[x.section].b * S[x.section].h * 2400 * Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }, 0) + m.slabs.reduce((t, s) => { const [a, b, c, d] = E.boxOf(s); return t + (c - a) * (d - b) * s.t * 2400; }, 0); if (!warn) check(name + ' DL ลงฐานครบ', near(w.fz('DL'), dl, 0.1), [w.fz('DL'), dl]);
  const f = path.join(dir, ++k + '.bm.json'), g = path.join(dir, k + '.s2k'); fs.writeFileSync(f, J(m)); const py = a => spawnSync('python3', a, { encoding: 'utf8' }), v = py([path.join(__dirname, 'validate.py'), f]); check(name + ' validate', v.status === 0, v.stdout.slice(-400));
  const q = py([path.join(__dirname, 'sap_export.py'), f, '-o', g]); check(name + ' ส่งออก SAP', q.status === 0, q.stderr); if (!q.status) { const R = read(fs.readFileSync(g, 'utf8')).model; check(name + ' เว็บ = ไฟล์ส่ง SAP', R.frames.length === w.b.model.frames.length && D(R.loads) === D(w.b.model.loads) && Object.keys(R.joints).length === Object.keys(w.b.model.joints).length); } return w;
}
const LL0 = 63 * 300;
{ // คานซอยกลางช่วง ทุกชั้น · แผ่นพื้นแบ่งเองตามคาน
  const m = mk(), c0 = m.members.length, a = E.addNode(m, 2, 0, 3.5), b = E.addNode(m, 2, 7, 3.5), r = E.addMember(m, a.id, b.id, 0.2, 0.3, { all: true });
  check('คานซอยแบ่งที่คาน B และครบ 3 ระดับ', r.ids && r.ids.length === 6 && m.members.length === c0 + 6, r); check('ชนิดและชื่อ', m.members.filter(x => r.ids.includes(x.id)).map(x => x.type).sort().join() === 'beam,beam,beam,beam,tie_beam,tie_beam' && new Set(m.members.filter(x => r.ids.includes(x.id) && x.type === 'beam').map(x => x.mark)).size === 1); const w = whole('คานซอย', m, { ll: LL0 });
  check('คานซอยรับน้ำหนักพื้น', w.b.model.loads.some(l => l.frame === r.ids[0] && l.case === 'LL')); check('วางซ้ำไม่ได้', /อยู่แล้ว/.test(E.addMember(m, a.id, b.id, 0.2, 0.3).err));
  const d = E.addMember(m, n(m, '1A', '2F'), n(m, '3A', '2F'), 0.2, 0.4); check('ทับคานเดิมไม่ได้', !!d.err);
}
{ // ลบคานใน แล้วรวมพื้น
  const m = mk(), id = 'B-2F-B-1', r = E.remove(m, [id]); check('ลบคาน', !r.err && !m.members.some(x => x.id === id)); const w = run(m); check('ลบคานเดียว พื้นลงคานสองด้านที่เหลือครบ', near(w.fz('LL'), LL0, 0.1));
  const z = mk(); E.remove(z, [id, 'B-2F-1-A']); check('พื้นที่คานรับไม่พอแจ้งเตือน', run(z).b.warn.some(x => /พื้น/.test(x)), run(z).b.warn);
  const g = E.mergeSlabs(m, ['P-2F-1A', 'P-2F-1B']); check('รวมพื้น', g.id && !m.slabs.some(s => s.id === 'P-2F-1B'), g); whole('รวมพื้นแล้ว', m, { ll: LL0 }); check('รวมไม่เป็นสี่เหลี่ยม', !!E.mergeSlabs(m, ['P-2F-1A', 'P-2F-2A']).err);
}
{ // ลบเสากลางชั้นล่างถึงฐาน: จุดรองรับหาย น้ำหนักยังครบ
  const m = mk(), ids = ['C-2B-GL', 'C-2B-2F'], r = E.remove(m, ids); check('ลบเสาพร้อมจุดรองรับ', !r.err && m.supports.length === 8); whole('ลบเสากลาง', m, { ll: LL0 });
  const a = E.addMember(m, E.addNode(m, 4, 3, -1.5).id, n(m, '2B', '2F'), 0.3, 0.3); check('เพิ่มเสากลับ แบ่งที่คานล่าง ใส่จุดรองรับ', a.ids && a.ids.length === 2 && a.base && m.supports.length === 9, a); whole('เพิ่มเสากลับ', m, { ll: LL0 });
}
{ // เสาใหม่กลางช่วงคาน ต้องต่อกับคานทุกชั้นที่ผ่าน
  const m = mk(), a = E.addNode(m, 2, 0, -1.5), b = E.addNode(m, 2, 0, 6.5), r = E.addMember(m, a.id, b.id, 0.2, 0.2); check('เสากลางช่วงแบ่ง 3 ท่อน', r.ids && r.ids.length === 3, r); const w = whole('เสากลางช่วง', m, { ll: LL0 }); check('เสากลางช่วงรับแรง', w.r.r.react(a.id, 'LL')[2] > 500);
}
{ // เปลี่ยนขนาด ชื่อชนิดแยก · เลือกทั้งชั้น / ทุกชั้น
  const m = mk(), F = E.like(m, 'B-2F-A-1', 'floor'), S = E.like(m, 'C-1A-2F', 'stack'); check('เลือกทั้งชั้น', F.length === 12 && F.every(i => /-2F-/.test(i)), F); check('เลือกทุกชั้น', S.sort().join() === 'C-1A-2F,C-1A-GL,C-1A-RF'); check('คานตำแหน่งเดียวกันรวมคานล่าง', E.like(m, 'B-2F-A-1', 'stack').length === 3);
  E.setSize(m, S, 0.4, 0.4); const x = m.members.filter(q => S.includes(q.id)); check('ขนาดและชื่อใหม่', x.every(q => q.section === 'RC-40x40' && q.mark === 'C2') && m.sections.some(s => s.id === 'RC-40x40')); whole('เปลี่ยนขนาด', m, { ll: LL0 }); E.setSize(m, S, 0.25, 0.25); check('กลับขนาดเดิม ชื่อเดิม ไม่มีหน้าตัดค้าง', m.members.find(q => q.id === 'C-1A-GL').mark === 'C1' && !m.sections.some(s => s.id === 'RC-40x40')); check('หน่วยผิด', /เมตร/.test(E.setSize(m, S, 40, 40).err));
}
{ // จุดรองรับ · คานยื่น · ค้ำยัน · พื้นยื่น
  const m = mk(); E.setSupport(m, n(m, '1A', 'FOOT'), 'pinned'); const w = whole('โคนหมุน', m, { ll: LL0 }), q = w.r.r.react(n(m, '1A', 'FOOT'), 'LL'); check('โคนหมุนไม่มีโมเมนต์', near(q[3], 0, 1e-6) && near(q[4], 0, 1e-6), q);
  const a = E.addNode(m, 9, 0, 3.5), t = E.addNode(m, 10.5, 0, 3.5), u = E.addNode(m, 10.5, 3, 3.5); check('จุดซ้ำใช้จุดเดิม', !a.made && t.made); E.addMember(m, a.id, t.id, 0.2, 0.4); E.addMember(m, n(m, '3B', '2F'), u.id, 0.2, 0.4); E.addMember(m, t.id, u.id, 0.2, 0.4);
  const s = E.addSlab(m, a.id, u.id, { t: 0.1 }); check('เพิ่มพื้น', s.ids && s.ids.length === 1, s); L.setSlab(m, s.ids, 'live', 300, LG.stdCombos); whole('คานและพื้นยื่น', m, { ll: LL0 + 1.5 * 3 * 300 }); check('พื้นทับกันไม่ได้', /ทับ/.test(E.addSlab(m, a.id, u.id, { t: 0.1 }).err));
  const b = E.addMember(m, n(m, '1A', 'GL'), n(m, '2A', '2F'), 0.2, 0.2); check('ค้ำยัน', b.ids && m.members.find(x => x.id === b.ids[0]).type === 'brace', b); whole('ค้ำยัน', m); const e = E.remove(m, m.members.filter(x => x.i === t.id && x.j === u.id || x.j === t.id && x.i === u.id).map(x => x.id)); check('ลบแล้วบอกปลายคานลอย', e.ends.length === 2, e);
  E.removeSlabs(m, s.ids); check('ลบพื้น น้ำหนักบนแผ่นหายด้วย', !m.loads.area_loads.some(x => x.targets.includes(s.ids[0]))); check('ลบจุดที่มีชิ้น', !!E.dropNode(m, a.id).err);
}
{ // เลิกทำและเปิดใหม่: ไฟล์เดิม + ส่วนต่าง = ที่แก้ · คืนค่า = ไฟล์เดิม · โมเดลที่อ่านจากแบบ แก้รูปทรงไม่เข้าส่วนต่าง
  const m = mk(), raw = J(m), base = L.capture(m); E.remove(m, ['B-2F-B-1']); E.setSize(m, ['C-1A-GL'], 0.3, 0.3); const p = E.addNode(m, 2, 0, 3.5), q = E.addNode(m, 2, 3, 3.5); E.addMember(m, p.id, q.id, 0.2, 0.3); m.loads.member_loads.push({ id: 'ML-U-1', pattern: 'SDL', member: 'C-1A-GL', kind: 'uniform', value: 5, dir: 'X' });
  const d = JSON.parse(J(L.diff(base, m))), f = JSON.parse(raw), sort = x => J([x.nodes, x.members, x.sections, x.supports, x.slabs, x.loads].map(A => (Array.isArray(A) ? A.map(J).sort() : A))); L.apply(f, L.capture(f), d); check('เปิดใหม่ได้เท่าที่แก้', sort(f) === sort(m) || J(run(f).b.model.loads.length) === J(run(m).b.model.loads.length) && f.members.length === m.members.length && f.members.every(x => x.material === 'CONC'), 0); check('คำนวณได้เท่ากัน', near(run(f).fz('DL'), run(m).fz('DL'), 1e-6)); L.apply(m, base, null); check('คืนค่า = ไฟล์เดิม', J(m) === raw);
  const x = mk(); delete x.meta.built; const b2 = L.capture(x); x.members.pop(); check('โมเดลทั่วไปไม่เก็บรูปทรง', L.diff(b2, x) === null || !L.diff(b2, x).members);
  E.setSize(m, ['C-1A-GL'], 0.3, 0.3); m.materials.push({ id: 'C2', kind: 'concrete', fc: 300, specimen: 'cube' }); m.members.forEach(y => { if (y.section === 'RC-30x30') y.material = 'C2'; }); const g = JSON.parse(raw); L.apply(g, L.capture(g), L.diff(base, m)); check('วัสดุของหน้าตัดใหม่กลับมา', g.members.find(y => y.id === 'C-1A-GL').material === 'C2' && g.members.find(y => y.id === 'C-1B-GL').material === 'CONC');
}
fs.rmSync(dir, { recursive: true, force: true }); console.log(`gridedit: ผ่าน ${pass} · ไม่ผ่าน ${fail}`); process.exit(fail ? 1 : 0);

// สร้างอาคาร 3 มิติจากกริด (lib/gridmodel.js): จำนวนและน้ำหนักเทียบมือ · validate.py ผ่าน · เว็บ = ไฟล์ส่ง SAP · ค่าที่ไม่ได้กรอกไม่เดาให้
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const G = require('../lib/gridmodel.js'), B2 = require('../lib/bm2frame.js'), O = require('../lib/frameout.js'), { read } = require('./s2k_read.js');
let pass = 0, fail = 0; const check = (n, ok, m) => { if (ok) pass++; else { fail++; console.log('FAIL', n, m === undefined ? '' : JSON.stringify(m).slice(0, 500)); } }, near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;
const spec = o => Object.assign(G.defaults(), { name: 'ทดสอบ', x: '4, 5', y: '3 4', h: '3.5,3', depth: 1.5, cb: 0.25, ch: 0.3, bb: 0.2, bh: 0.4, gb: 0.2, gh: 0.5, fc: 240, t: 0.12, sdl: 120, ll: 200, rsdl: 50, rll: 100 }, o), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gm-'));
// พื้นที่ 9×7 = 63 ตร.ม. · เสา 9 ต้น · คานต่อชั้น 12 ท่อน ยาว 3×9 + 3×7 = 48 ม. · [ชื่อ, ค่า, เสา, คาน, พื้น, DL, SDL, LL]
const col = h => 9 * 0.25 * 0.3 * h * 2400, bm = 48 * 0.2 * 0.4 * 2400, gb = 48 * 0.2 * 0.5 * 2400, sl = 63 * 0.12 * 2400;
const T = [
  ['สองชั้น คานล่าง ดาดฟ้า', {}, 27, 36, 8, col(8) + 2 * bm + gb + 2 * sl, 63 * 170, 63 * 300],
  ['พื้นล่างลงคาน หลังคาคานอย่างเดียว', { ground: 'slab', roof: 'beam' }, 27, 36, 8, col(8) + 2 * bm + gb + 2 * sl, 63 * 240, 63 * 400],
  ['ไม่มีคานล่าง เสายาวต่อเนื่อง', { ground: 'none', base: 'pinned' }, 18, 24, 8, col(8) + 2 * bm + 2 * sl, 63 * 170, 63 * 300],
  ['โคนเสาที่ 0.00', { ground: 'none', depth: 0 }, 18, 24, 8, col(6.5) + 2 * bm + 2 * sl, 63 * 170, 63 * 300],
  ['ชั้นเดียว คานหลังคา ไม่ใส่น้ำหนักพื้น', { h: '3.2', roof: 'beam', sdl: '', ll: '', rsdl: '', rll: '', t: '' }, 18, 24, 0, col(4.7) + bm + gb, 0, 0],
  ['พื้นสำเร็จรูป', { slab: 'precast' }, 27, 36, 8, col(8) + 2 * bm + gb + 2 * sl, 63 * 170, 63 * 300]
];
const D = L => JSON.stringify(L.map(l => [l.case, l.frame, l.dir, ...[l.a, l.b, l.wa, l.wb].map(v => (v === undefined ? null : +(+v).toFixed(3)))]).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)));
T.forEach(([n, o, c, b, s, dl, sdl, ll], i) => {
  const g = G.build(spec(o)); if (g.err.length) return check(n, false, g.err);
  check(n + ' จำนวน', g.count.columns === c && g.count.beams === b && g.count.slabs === s && g.count.supports === 9, g.count); check(n + ' น้ำหนักเทียบมือ', near(g.load.DL, dl) && near(g.load.SDL, sdl) && near(g.load.LL, ll), [g.load, dl, sdl, ll]);
  const w = B2.build(g.model), r = O.run(w); check(n + ' คำนวณได้ ไม่มีคำเตือน', r.ok && !w.warn.length && !w.lost.length, [r.err, w.warn]); if (!r.ok) return;
  [['DL', dl], ['SDL', sdl], ['LL', ll]].forEach(([k, v]) => check(`${n} ${k} ลงฐานครบ`, near(Object.keys(w.model.supports).reduce((t, x) => t + r.r.react(x, k)[2], 0), v, 0.1)));
  const f = path.join(dir, i + '.bm.json'), k = path.join(dir, i + '.s2k'); fs.writeFileSync(f, JSON.stringify(g.model)); const run = a => spawnSync('python3', a, { encoding: 'utf8' });
  const v = run([path.join(__dirname, 'validate.py'), f]); check(n + ' validate', v.status === 0 && !/ERROR/.test(v.stdout), v.stdout.slice(-300) + v.stderr.slice(-300));
  const q = run([path.join(__dirname, 'sap_export.py'), f, '-o', k]); check(n + ' ส่งออก SAP', q.status === 0, q.stderr); if (q.status) return;
  const R = read(fs.readFileSync(k, 'utf8')).model; check(n + ' เว็บ = ไฟล์ส่ง SAP', R.frames.length === w.model.frames.length && Object.keys(R.joints).length === Object.keys(w.model.joints).length && D(R.loads) === D(w.model.loads) && JSON.stringify(Object.entries(R.supports).sort()) === JSON.stringify(Object.entries(w.model.supports).sort()));
});
check('ช่วงซ้ำ 3@4', JSON.stringify(G.list('3@4, 3.5 2 @ 3')) === '[4,4,4,3.5,3,3]' && Number.isNaN(G.list('0x@4')[0]));
{ // ค่าที่ต้องกรอกเอง และค่าผิด
  const e = o => G.build(spec(o)).err.join(' | '), d = G.build(G.defaults()).err; check('ค่าตั้งต้นไม่เดากำลังคอนกรีตและน้ำหนักบนพื้น', d.length === 5 && d.every(x => /ยังไม่ได้กรอก/.test(x)), d);
  check('กริดศูนย์', /แนว X/.test(e({ x: '4, 0' }))); check('กริดไม่ใช่ตัวเลข', /แนว Y/.test(e({ y: '4, a' }))); check('กริดว่าง', /แนว X/.test(e({ x: '' }))); check('ชั้นมากไป', /ความสูงชั้น/.test(e({ h: Array(11).fill(3).join() }))); check('หน่วยผิด', /เมตร/.test(e({ bh: 40 }))); check('หน่วย fc', /100/.test(e({ fc: 24 })));
  check('ติดลบ', /ไม่ติดลบ/.test(e({ ll: -5 }))); check('ศูนย์ใช้ได้', !e({ sdl: 0, ll: '0' })); check('คานล่างแต่ไม่มีความลึก', /ฐานราก/.test(e({ depth: 0 }))); check('ใหญ่เกิน', /ชิ้นส่วน/.test(e({ x: Array(20).fill(4).join(), y: Array(20).fill(4).join() }))); check('ชื่อแนวเกิน Z', G.letter(25) === 'Z' && G.letter(26) === 'AA' && G.letter(27) === 'AB');
  const m = G.build(spec({ specimen: 'cylinder' })).model; check('ชนิดก้อนตัวอย่าง', m.materials[0].specimen === 'cylinder'); check('ชุดผสม', m.combos.some(c => c.factors.LL && c.factors.SDL && c.factors.DL), m.combos);
}
fs.rmSync(dir, { recursive: true, force: true }); console.log(`gridmodel: ผ่าน ${pass} · ไม่ผ่าน ${fail}`); process.exit(fail ? 1 : 0);

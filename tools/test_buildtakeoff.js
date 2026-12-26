// ถอดปริมาณอาคารที่สร้างในเว็บ (lib/buildtakeoff.js) เทียบ tools/takeoff.py ทุกแถว ทุกข้อความ · เทียบมือ · hash ตรงกับ validate.py
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const G = require('../lib/gridmodel.js'), GE = require('../lib/gridedit.js'), RB = require('../lib/roofbuild.js'), BT = require('../lib/buildtakeoff.js'), Q = require('../lib/qcalc.js');
const D = { lib: JSON.parse(fs.readFileSync(path.join(__dirname, 'unit_weights.json'))), tables: JSON.parse(fs.readFileSync(path.join(__dirname, 'wind_1311.json'))) }, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'btk-'));
let pass = 0, fail = 0; const check = (n, ok, m) => { if (ok) pass++; else { fail++; console.log('FAIL', n, m === undefined ? '' : JSON.stringify(m).slice(0, 900)); } }, near = (a, b, t = 0.006) => Math.abs(a - b) <= t, clone = x => JSON.parse(JSON.stringify(x));
const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x)), strip = r => { const x = Object.assign({}, r); delete x.price_ref; return x; };
const model = o => { const g = G.build(Object.assign(G.defaults(), { x: '4, 5, 3.5', y: '4.5, 3.8', h: '3.5, 3.2', depth: 1.5, cb: 0.2, ch: 0.3, bb: 0.2, bh: 0.4, gb: 0.2, gh: 0.4, fc: 240, t: 0.12, sdl: 100, ll: 200, rsdl: 50, rll: 100 }, o), D); if (g.err.length) throw new Error(g.err.join()); return g.model; };
const foot = (m, o) => { m.supports.forEach((s, i) => Object.assign(s, { kind: 'spread', b: 1.2 + 0.1 * (i % 4), d: 1.4, h: 0.3, bottom: -1.8, material: m.materials[0].id, mark: 'F1' }, o)); return m; };
let k = 0; function cmp(n, m) {
  const f = path.join(dir, `${k++}.bm.json`), py0 = clone(m); delete py0.quantities; fs.writeFileSync(f, JSON.stringify(py0)); execFileSync('python3', [path.join(__dirname, 'takeoff.py'), f, '--write'], { stdio: 'pipe' }); const py = JSON.parse(fs.readFileSync(f, 'utf8')).quantities, w = clone(m); py.notes = py.notes.filter(x => !x.startsWith('เสาเอ็น-ทับหลัง:')); /* อาคารในเว็บไม่มีช่องเปิด ไม่ต้องมีข้อนี้ */ check(n + ' ถอดได้', BT.apply(w, 'test'), BT.why(w)); const q = w.quantities;
  check(n + ' ลำดับแถว', q.items.map(r => r.key).join() === py.items.map(r => r.key).join(), [q.items.map(r => r.key), py.items.map(r => r.key)]); py.items.forEach(r => { const a = q.items.find(x => x.key === r.key) || {}; for (const c of new Set([...Object.keys(r), ...Object.keys(a)])) if (c !== 'price_ref' && canon(a[c]) !== canon(r[c])) check(`${n} ${r.key}.${c}`, false, [a[c], r[c]]); check(`${n} ${r.key}`, canon(strip(a)) === canon(strip(r))); });
  check(n + ' หมายเหตุ', canon(q.notes) === canon(py.notes), [q.notes.filter(x => !py.notes.includes(x)), py.notes.filter(x => !q.notes.includes(x))]); check(n + ' ค่าที่ใช้', canon(q.settings) === canon(py.settings)); check(n + ' ตาราง JSON', canon(clone(q)) === canon(q)); return w;
}
const of = (m, key) => (m.quantities.items.find(r => r.key.startsWith(key)) || {}).qty;

// ---- เทียบมือ: 1 ช่อง 4 × 5 ม. ชั้นเดียว เสา 0.20 × 0.30 คาน 0.20 × 0.40 พื้น 0.12
{
  const m = cmp('ช่องเดียว', foot(model({ x: '4', y: '5', h: '3', depth: 1 }), { b: 1, d: 1, h: 0.2, bottom: -1.2 }));
  const conc = 4 * 0.2 + 4 * 0.2 * 0.3 * 4 + 2 * 0.2 * 0.4 * (3.8 + 4.7) + 2 * 0.2 * 0.28 * (3.8 + 4.7) + 20 * 0.12, fw = 4 * 4 * 0.2 + 4 * 1 * 4 + 2 * (0.8 + 0.2) * 8.5 + 2 * (0.56 + 0.2) * 8.5 + 20 + 18 * 0.12;
  check('คอนกรีตเทียบมือ', near(of(m, 'conc_'), conc), [of(m, 'conc_'), conc]); check('ไม้แบบเทียบมือ', near(of(m, 'formwork'), fw), [of(m, 'formwork'), fw]); check('ขุดดินเทียบมือ', near(of(m, 'excav'), 4 * 1.2 * 1.3), of(m, 'excav')); check('ไม้ค้ำยันปัดเป็นต้น', of(m, 'props') === Math.ceil(1.5 * 17 + 1.5 * 20), of(m, 'props'));
}
// ---- รูปแบบต่าง ๆ เทียบ Python
const rf = o => Object.assign(RB.defaults(), { pitch: 15, ct: 0.4 }, o), one = { x: '3@4', y: '2@4', h: '3.2' };
cmp('ยังไม่มีฐานราก', model()); const a = cmp('สองชั้น', foot(model({ ground: 'slab' }))); cmp('พื้นสำเร็จรูป', foot(model({ slab: 'precast' }))); cmp('ทรงกระบอก', foot(model({ specimen: 'cylinder', fc: 210 }))); cmp('ฐานลึกเกิน 2 ม.', foot(model({ depth: 2.2 }), { bottom: -2.5 })); cmp('ไม่มีคานล่าง', foot(model({ ground: 'none' })));
cmp('ฐานเข็ม', foot(model(), { kind: 'pile_cap', piles: { n: 4, type: 'I-22', length: 12 } })); cmp('ฐานสูงกว่าดิน', foot(model({ depth: 0, ground: 'none' }), { bottom: 0.1 }));
for (const [n, o] of [['จั่ว', {}], ['จั่วแนวสัน Y', { ridge: 'Y', pitch: 30 }], ['โครงถัก', { sys: 'truss' }], ['กระเบื้อง', { cover: 'cpac_tile', cw: 50, pitch: 25 }], ['เพิง X1', { form: 'shed', pitch: 5 }], ['เพิง X2', { form: 'shed', pitch: 5, low: '2' }], ['เพิง Y1', { form: 'shed', pitch: 4, ridge: 'Y' }], ['เพิง Y2', { form: 'shed', pitch: 4, ridge: 'Y', low: '2' }]]) { const s = cmp('หลังคา' + n, foot(model(Object.assign({}, one, { roof: 'steel', rf: rf(o) })))); const kg = s.quantities.items.filter(r => r.key.startsWith('steel_')).reduce((v, r) => v + Object.values(r.by_src).reduce((p, q) => p + q, 0), 0); check(n + ' มีเหล็กและวัสดุมุง', kg > 500 && of(s, 'cover_') > 100, [kg, of(s, 'cover_')]); }
cmp('แผ่นยาวเกิน 15 ม. ต่อทาบ', foot(model({ x: '5@4', y: '5@4', h: '3.2', roof: 'steel', rf: rf({ form: 'shed', pitch: 5 }) })));
{ // แก้โครงสร้าง: คานซอย พื้นสองแผ่น คานลึกขึ้น ลบเสา · มีเหล็กเสริมจากหน้าออกแบบ
  const m = model(), z = 3.5, n = (x, y) => GE.addNode(m, x, y, z).id; const p = n(6.5, 0), q = n(6.5, 4.5); const u = GE.addMember(m, p, q, 0.2, 0.35); check('เพิ่มคานซอย', !u.err, u); GE.setSize(m, ['B-2F-A-1'], 0.25, 0.55); foot(m); const c = m.members.find(x => x.type === 'column'), b = m.members.find(x => x.type === 'beam');
  m.design = { members: { [c.id]: { rebar: { main: [4, 16], stirrup: [6, 0.15] } }, [b.id]: { rebar: { top: [2, 16], bot: [3, 16], stirrup: [9, 0.15, 0.1] } } }, slabs: { [m.slabs[0].id]: { rebar: { mesh_xy: { x: [9, 0.15], y: [9, 0.2] } } } }, supports: { [m.supports[0].id]: { rebar: { bars_x: [7, 12], bars_y: [7, 12] } } } };
  const w = cmp('แก้โครงสร้างและมีเหล็กเสริม', m), t = BT.todo(m); check('มีแถวเหล็กเสริม', w.quantities.items.some(r => r.group_code === '1.1.9')); check('นับชิ้นที่ยังไม่มีเหล็ก', t.bars === m.members.length + m.slabs.length + m.supports.length - 4 && t.foot === 0, t);
  w.quantities.settings.sand_thk = 0.1; BT.apply(w); check('ค่าที่ตั้งไว้ในไฟล์ยังใช้', near(of(w, 'sand_base'), 2 * of(cmp('ซ้ำ', m), 'sand_base'), 0.02));
  const r = clone(m), h = 'B-RF-1-A'; GE.remove(r, [h]); check('ลบคาน ปริมาณลด', of(cmp('ลบคาน', r), 'conc_') < of(cmp('ก่อนลบ', m), 'conc_'));
}
{ // พื้นสำเร็จรูป: t = หนารวม ทับหน้าต้องระบุเอง
  const m = foot(model({ slab: 'precast' })), n = m.slabs.length; check('ทับหน้ายังไม่ระบุ นับครบ', BT.todo(m).top === n && n > 0, BT.todo(m)); m.slabs.forEach(s => { s.topping = 0.05; });
  const r = cmp('พื้นสำเร็จรูประบุทับหน้า', m).quantities.items.find(x => x.key === 'topping'); check('ชื่อแถวตามความหนาทับหน้า', /หนา 5 ซม\./.test(r.name) && BT.todo(m).top === 0, r.name);
}
{ // ค้ำยัน คสล. เตือน · ส่วนที่ถอดไม่ได้ ไม่ทับของเดิม
  const m = foot(model()), g = GE.addMember(m, m.nodes.find(n => n.id === 'N-1A-GL').id, 'N-1B-2F', 0.2, 0.2); check('เพิ่มค้ำยัน', !g.err, g); check('ค้ำยันแจ้งว่าไม่ได้ถอด', BT.todo(cmp('ค้ำยัน', m)).brace > 0 && a.quantities.items.length > 5);
  const w = foot(model()); w.walls = [{ id: 'W1' }]; w.quantities = { items: [{ key: 'x' }] }; check('มีผนัง ไม่ทับปริมาณเดิม', BT.apply(w) === false && w.quantities.items[0].key === 'x' && w.quantities.stale === true && BT.why(w).join() === 'ผนัง');
}
(async () => {   // hash เท่ากับที่ validate.py ตรวจ
  const m = foot(model(Object.assign({}, one, { roof: 'steel', rf: rf({}) }))); BT.apply(m); await BT.hash(m); const f = path.join(dir, 'h.bm.json'); fs.writeFileSync(f, JSON.stringify(m)); const v = execFileSync('python3', [path.join(__dirname, 'validate.py'), f], { encoding: 'utf8' }); check('validate: ปริมาณไม่เก่า', /quantities=ไม่/.test(v) && !/ERROR/.test(v), v.slice(-500)); m.slabs = []; m.members.pop(); fs.writeFileSync(f, JSON.stringify(m)); let o = ''; try { o = execFileSync('python3', [path.join(__dirname, 'validate.py'), f], { encoding: 'utf8' }); } catch (e) { o = e.stdout; } check('แก้หลังถอด validate บอกว่าเก่า', /quantities=ใช่/.test(o), o.slice(-300));
  for (const r of a.quantities.items.filter(r => !Q.COUNT_UNITS.includes(r.unit))) for (const [s, v] of Object.entries(r.by_src)) if (Math.abs(Q.total(r.calc[s]) - v) > Math.max(0.004, 3e-4 * v)) check(`สูตร ${r.key} ${s}`, false, r.calc[s]);
  console.log(`buildtakeoff: ผ่าน ${pass} · ไม่ผ่าน ${fail}`); process.exit(fail ? 1 : 0);
})();

// ผนังบนคานและลมของอาคารที่สร้างในเว็บ (lib/buildload.js): เทียบคิดมือ · เว็บ = ไฟล์ส่ง SAP · แก้โครงสร้างแล้วคิดใหม่ · เกินขอบเขตต้องไม่คิดให้
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const G = require('../lib/gridmodel.js'), GE = require('../lib/gridedit.js'), BL = require('../lib/buildload.js'), LE = require('../lib/loadedit.js'), LG = require('../lib/loadgen.js'), B2 = require('../lib/bm2frame.js'), O = require('../lib/frameout.js'), { read } = require('./s2k_read.js');
const T = JSON.parse(fs.readFileSync(path.join(__dirname, 'wind_1311.json'))), lib = JSON.parse(fs.readFileSync(path.join(__dirname, 'unit_weights.json'))), D = { lib, tables: T };
let pass = 0, fail = 0; const check = (n, ok, m) => { if (ok) pass++; else { fail++; console.log('FAIL', n, m === undefined ? '' : JSON.stringify(m).slice(0, 500)); } }, near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;
const spec = o => Object.assign(G.defaults(), { x: '3@5', y: '2@5', h: '3.5, 3.2', depth: 1.5, bb: 0.2, bh: 0.4, gb: 0.2, gh: 0.4, fc: 240, t: 0.12, sdl: 100, ll: 200, rsdl: 50, rll: 100 }, o), W = { V50: 25, terrain: 'A', Iw: 1, cpi_case: 2 }, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bl-'));
const model = o => { const g = G.build(spec(o), D); if (g.err.length) throw new Error(g.err.join()); return g.model; }, base = (b, r, c) => Object.keys(b.model.supports).reduce((s, k) => { r.r.react(k, c).slice(0, 3).forEach((v, i) => { s[i] += v; }); return s; }, [0, 0, 0]);
/** วิเคราะห์ แล้วเทียบกับไฟล์ที่ส่งเข้า SAP ทุกน้ำหนัก */
const key = L => JSON.stringify(L.map(l => [l.case, l.frame, l.dir, ...[l.a, l.b, l.wa, l.wb].map(v => (v === undefined ? null : +(+v).toFixed(3)))]).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)));
let nf = 0; function solve(n, m) {
  const b = B2.build(m), r = O.run(b); check(n + ' คำนวณได้', r.ok && !b.warn.length && !b.lost.length, [r.err, b.warn, b.lost]);
  const f = path.join(dir, nf++ + '.bm.json'), k = f + '.s2k'; fs.writeFileSync(f, JSON.stringify(m)); const v = spawnSync('python3', [path.join(__dirname, 'validate.py'), f], { encoding: 'utf8' }), q = spawnSync('python3', [path.join(__dirname, 'sap_export.py'), f, '-o', k], { encoding: 'utf8' });
  check(n + ' validate', v.status === 0 && !/ERROR/.test(v.stdout), v.stdout.slice(-300)); check(n + ' ส่งออก SAP', q.status === 0, q.stderr); if (!q.status) { const R = read(fs.readFileSync(k, 'utf8')).model; check(n + ' เว็บ = ไฟล์ส่ง SAP', key(R.loads) === key(b.model.loads), [R.loads.length, b.model.loads.length]); }
  return { b, r, sum: c => base(b, r, c) };
}

// ---- ผนัง: รอบอาคาร 15 × 10 ม. สองชั้น สูงถึงท้องคาน 3.10 และ 2.80 ม.
{
  const m = model(), S = BL.storeys(m); check('ชั้นและคานรอบอาคาร', S.length === 2 && S.every(s => s.beams.length === 10 && s.faces.length === 4), S.map(s => s.beams));
  const r = BL.setWalls(m, S.flatMap(s => s.beams), { name: 'อิฐ', w: 180 }), kg = 50 * 180 * (3.1 + 2.8); check('น้ำหนักผนังเทียบมือ', near(r.kg, kg, 0.1), [r, kg]); const s0 = solve('ผนัง', m); check('ผนังลงฐานครบ', near(s0.sum('SDL')[2], kg + 150 * 150, 1), [s0.sum('SDL')[2], kg + 22500]);
  BL.setWalls(m, S[0].beams, { name: 'อิฐ', w: 180, open: 25 }); check('ใส่ซ้ำแทนของเดิม หักช่องเปิด', m.loads.member_loads.length === 20 && near(m.loads.member_loads.find(x => x.member === S[0].beams[0]).value, 180 * 3.1 * 0.75, 1e-3));
  const top = 'B-RF-A-1'; check('ชั้นบนสุดไม่มีคานตัวบน ต้องกรอกสูงเอง', /กรอกความสูง/.test(BL.setWalls(m, [top], { w: 180 }).err)); check('กรอกความสูงเองได้', near(BL.setWalls(m, [top], { w: 180, h: 1 }).kg, 900, 1e-6));
  const j = JSON.stringify(m.loads.member_loads); for (const o of [{ w: 0 }, { w: NaN }, { w: 180, open: 100 }, { w: 180, h: -1 }]) check('ค่าผิดไม่รับ ' + JSON.stringify(o), !!BL.setWalls(m, S[0].beams, o).err && JSON.stringify(m.loads.member_loads) === j); check('ไม่ใส่ผนังบนเสา', !!BL.setWalls(m, ['C-1A-2F'], { w: 180, h: 2 }).err);
  GE.setSize(m, GE.like(m, 'B-2F-A-1', 'floor'), 0.2, 0.6); BL.refresh(m); check('คานตัวบนลึกขึ้น ผนังเตี้ยลง', near(BL.wallOf(m, S[0].beams[0]).h, 2.9) && near(BL.wallOf(m, top).h, 1));
  BL.setWalls(m, [...S.flatMap(s => s.beams), top], { w: null }); check('เอาผนังออก', !m.loads.member_loads.length);
}
// ---- ลม: 15 × 10 ม. สูง 6.70 · q·Ce = 0.5·1.25/9.81·25²·(0.90 + 0.06·0.7/2) · y = 6 ม.
{
  const q = 0.5 * 1.25 / 9.81 * 625 * (0.9 + 0.06 * 0.35), m = model({ wall: 'brick_half', V50: '25', Iw: '1', cpi: '2' }), P = m.loads.patterns.filter(p => p.kind === 'wind'), s = solve('ลม', m); check('16 กรณี ชุดผสมครบ', P.length === 16 && m.combos.filter(c => P.some(p => p.id in c.factors)).length === 48, [P.length, m.combos.length]);
  const HX = q * 6.7 * (6 * 1.95 + 4 * 1.3), HY = q * 6.7 * (6 * 1.95 + 9 * 1.3), up = cpi => q * (6 * 5 * 3 + 9 * 5 * 2 + 2 * cpi * 150);
  for (const p of P) { const v = s.sum(p.id), X = p.axis === 'X'; check(`${p.id} แรงด้านข้าง`, near(v[X ? 0 : 1], -p.sign * (X ? HX : HY), 1) && near(v[X ? 1 : 0], 0, 1), [v, HX, HY]); check(`${p.id} แรงยก`, near(-v[2], up(p.internal === 'N' ? -0.45 : 0.3), 1), [v, up(-0.45), up(0.3)]); }
  // โมเมนต์พลิกรอบฐานของลมแกน Y (ตั้งฉากด้านยาว): หลังคาครึ่งต้นลมยกมากกว่า
  const w = m.loads.area_loads.filter(a => a.pattern === 'WYA1N').reduce((o, a) => { o[/-1A$|-2A$|-3A$/.test(a.targets[0]) ? 0 : 1] += a.value * 25; return o; }, [0, 0]); check('หลังคาครึ่งต้นลมยกมากกว่า', near(w[0], q * (-(6 * 2 + 9 * 1.3) * 5 - 2 * -0.45 * 75), 1) && near(w[1], q * (-(6 * 1 + 9 * 0.7) * 5 - 2 * -0.45 * 75), 1), w);
  // เทียบตาราง ค (วิธีของหลังคาเดียว ลาดเกือบแบน) แรงผนังรวมลมตั้งฉากสัน
  const t = JSON.parse(JSON.stringify(m)); t.roofs = [{ id: 'R', form: 'gable', ridge: 'X', pitch: 0.01, eave: 6.7, outline: [[0, 0], [15, 0], [15, 10], [0, 10]], cover_spec: 'หนา 0.35 มม.' }]; const g = LG.run(t, { lib, tables: T, wind: W }).loads.wind.zones.filter(z => z.pattern === 'WYA1' && z.on === 'face').reduce((o, z) => o + Math.abs(z.value) * (z.range[1] - z.range[0]) * 6.7, 0); check('ใกล้ตาราง ค ไม่เกิน 3%', g > 0 && Math.abs(g / HY - 1) < 0.03, [g, HY]);
  for (const k of [1, 3]) { const n = model({ V50: '30', terrain: 'B', Iw: '1.15', cpi: String(k) }); check('Cpi กรณี ' + k, BL.windOf(n).zones.length === 16 && near(BL.windOf(n).derived.q, 0.5 * 1.25 / 9.81 * 900 * 0.7 * 1.15, 1e-3)); }
}
// ---- แก้โครงสร้างแล้วคิดใหม่ และเก็บเป็นส่วนต่าง
{
  const m = model({ V50: '25', Iw: '1', cpi: '2' }), b0 = LE.capture(m), n0 = m.loads.member_loads.length; LE.dropPattern(m, 'WX1AN'); LE.renamePattern(m, 'WX1CN', 'ลมก'); check('ลบกรณีลม', !m.loads.area_loads.some(a => a.pattern === 'WX1AN'));
  GE.remove(m, GE.like(m, 'C-4C-RF', 'stack').filter(i => /RF$/.test(i)).concat(['B-RF-C-3', 'B-RF-4-B'])); GE.removeSlabs(m, ['P-RF-3B']); check('คิดใหม่ได้', BL.refresh(m) === ''); const s = solve('ชั้นบนเว้ามุม', m), P = m.loads.patterns.filter(p => p.kind === 'wind'), S = BL.storeys(m);
  check('กรณีที่ลบไม่กลับมา ชื่อที่ตั้งเองอยู่', P.length === 15 && P.some(p => p.id === 'ลมก') && !P.some(p => p.id === 'WX1AN')); check('ชั้นบนเป็นรูปตัว L', S[1].faces.length === 6 && S[0].faces.length === 4, S[1].faces);
  const q = BL.windOf(m).derived.q; check('แรงด้านข้างไม่เปลี่ยนเมื่อเว้ามุม (ความกว้างรวมเท่าเดิม)', near(s.sum('WYA1P')[1], -q * 6.7 * (6 * 1.95 + 9 * 1.3), 1), [s.sum('WYA1P'), q]);
  const A = m.loads.area_loads.filter(a => a.pattern === 'WYA1P'); check('พื้นชั้นล่างที่เปิดออกรับลมด้วย', A.length === 6 && A.some(a => a.targets[0] === 'P-2F-3B') && !A.some(a => a.targets[0] === 'P-2F-1A'), A.map(a => a.targets[0]));
  const d = LE.diff(b0, m), cur = JSON.stringify(m.loads.member_loads.map(x => JSON.stringify(x)).sort()); LE.apply(m, b0, null); check('คืนของเดิม', m.loads.member_loads.length === n0 && BL.windOf(m).zones.length === 16); LE.apply(m, b0, d); check('เก็บและเปิดใหม่ได้', JSON.stringify(m.loads.member_loads.map(x => JSON.stringify(x)).sort()) === cur && BL.windOf(m).zones.length === 15);
}
{ // แนวกริดของมุมต้นลมเปลี่ยน: ชื่อกรณีและชุดผสมตามไป
  const m = model({ V50: '25', Iw: '1', cpi: '2', x: '4@5' }), rm = m.members.filter(x => /-5[A-Z]-|-5-[A-Z]$|-4$/.test(x.id)).map(x => x.id); GE.removeSlabs(m, m.slabs.filter(s => /-4[A-Z]$/.test(s.id)).map(s => s.id)); GE.remove(m, rm); check('คิดใหม่หลังตัดช่วงสุดท้าย', BL.refresh(m) === ''); const P = m.loads.patterns.filter(p => p.kind === 'wind').map(p => p.id);
  check('ชื่อกรณีตามแนวกริดใหม่', P.length === 16 && P.includes('WX4AN') && !P.some(p => /5/.test(p)) && m.combos.every(c => !/W[XY][A-Z]?5/.test(c.id) && Object.keys(c.factors).every(k => m.loads.patterns.some(p => p.id === k))), P); const s = solve('ตัดช่วง', m), q = BL.windOf(m).derived.q; check('แรงเท่าอาคาร 3 ช่วง', near(s.sum('WYA4N')[1], -q * 6.7 * (6 * 1.95 + 9 * 1.3), 1));
}
{ // ไม่มีคานชั้นล่าง: เสายาวต่อเนื่องจากฐานราก แรงลงเฉพาะช่วงเหนือดิน · เสากลับหัว · ไม่มีเสาบนแนวผนัง
  const m = model({ ground: 'none', V50: '25', Iw: '1', cpi: '2' }), q = BL.windOf(m).derived.q, X = m.members.find(x => x.id === 'C-1A-2F'), l = m.loads.member_loads.find(x => x.member === 'C-1A-2F'); check('ลงเฉพาะเหนือดิน', l.kind === 'trapezoid' && l.at[0] === 1.5 && l.at[1] === 5, l); [X.i, X.j] = [X.j, X.i]; BL.refresh(m); check('เสากลับหัว', m.loads.member_loads.find(x => x.member === 'C-1A-2F').at.join() === '0,3.5'); check('แรงครบ', near(solve('ไม่มีคานล่าง', m).sum('WX1AN')[0], -q * 6.7 * (6 * 1.95 + 4 * 1.3), 1)); check('ผนังชั้นล่างไม่มีคานรับ', !BL.storeys(m)[0].beams.length);
  const c = model({ V50: '25', Iw: '1', cpi: '2' }), H = -BL.windOf(c).derived.q * 6.7 * (6 * 1.95 + 4 * 1.3); for (const z of ['2F', 'RF']) for (const y of [0, 5, 10]) GE.addNode(c, 16.5, y, z === '2F' ? 3.5 : 6.7);
  for (const z of [3.5, 6.7]) { const id = (x, y) => c.nodes.find(n => near(n.x, x) && near(n.y, y) && near(n.z, z)).id; for (const y of [0, 5, 10]) GE.addMember(c, id(15, y), id(16.5, y), 0.2, 0.4); for (const y of [0, 5]) GE.addMember(c, id(16.5, y), id(16.5, y + 5), 0.2, 0.4); }
  check('ชั้นบนยื่น คิดใหม่ได้', BL.refresh(c) === ''); { const S = BL.storeys(c); check('ชั้นบนยื่น ผนังชั้นล่างอยู่ตามแนวเสา', S[0].beams.length === 10 && S[0].beams.includes('GB-GL-4-A') && S[1].beams.length === 12 && !S[1].beams.includes('B-2F-4-A'), S.map(s => s.beams)); } const w = BL.calc(c, BL.windOf(c).input, BL.windOf(c).basis); check('แจ้งว่าไม่มีเสาบนแนวผนัง', w.warn.some(t => /ไม่มีเสาบนแนวผนัง/.test(t)), w.warn); check('แรงลมแกน X ครบ', near(solve('ชั้นบนยื่น', c).sum('WX1AN')[0], H, 1));
}
// ---- ขอบเขตและค่าที่ต้องเลือกเอง
check('อาคารสูงกว่าด้านแคบ ไม่คิดให้', /เกินขอบเขต/.test(G.build(spec({ y: '4', h: '3@3.2', V50: '25', Iw: '1', cpi: '2' }), D).err.join())); check('ไม่เดาค่าลม', G.build(spec({ V50: '27' }), D).err.length === 3); check('ผนังชนิดอื่นต้องกรอกน้ำหนัก', /น้ำหนักผนัง: ยังไม่ได้กรอก/.test(G.build(spec({ wall: 'other' }), D).err.join())); check('ตารางยังไม่มา ไม่สร้าง', !!G.build(spec({ wall: 'brick_half' })).err.length);
{ const m = model({ y: '2@4', h: '3.5, 3.2', V50: '25', Iw: '1', cpi: '2' }); GE.removeSlabs(m, m.slabs.filter(s => /B$/.test(s.id)).map(s => s.id)); GE.remove(m, m.members.filter(x => /^C-\dC|C-\d$|-B$/.test(x.id)).map(x => x.id)); const e = BL.refresh(m); check('แก้จนเกินขอบเขต เอาลมออกและบอกเหตุ', /เกินขอบเขต/.test(e) && !m.loads.wind && !m.loads.patterns.some(p => p.kind === 'wind') && !m.loads.member_loads.length && !m.combos.some(c => /W/.test(c.id)), e); }
{ const m = model({ roof: 'beam', rsdl: '', rll: '' }), r = BL.setWind(m, W, T); check('ชั้นบนสุดไม่มีพื้น แจ้งว่าไม่คิดหลังคา', r.warn.some(t => /หลังคาต้องใส่เอง/.test(t)) && !m.loads.area_loads.some(a => /^AL-WD/.test(a.id)), r); BL.setWind(m, null); check('เอาลมออก', !m.loads.wind && !m.loads.member_loads.length && m.loads.patterns.length === 3); }
fs.rmSync(dir, { recursive: true, force: true }); console.log(`buildload: ผ่าน ${pass} · ไม่ผ่าน ${fail}`); process.exit(fail ? 1 : 0);

// ฐานรากของอาคารที่สร้างในเว็บ (lib/footsize.js): เทียบคิดมือ · ผ่านตัวตรวจของหน้าออกแบบ · เขียนลงโมเดลและเก็บส่วนต่างได้
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const G = require('../lib/gridmodel.js'), GE = require('../lib/gridedit.js'), FS = require('../lib/footsize.js'), LE = require('../lib/loadedit.js'), B2 = require('../lib/bm2frame.js'), O = require('../lib/frameout.js'), RC = require('../lib/rcwsd.js'), PC = require('../lib/pilecap.js');
const T = JSON.parse(fs.readFileSync(path.join(__dirname, 'wind_1311.json'))), lib = JSON.parse(fs.readFileSync(path.join(__dirname, 'unit_weights.json'))), D = { lib, tables: T }, TMP = path.join(os.tmpdir(), 'ud-test-footsize.bm.json');
let pass = 0, fail = 0; const check = (n, ok, m) => { if (ok) pass++; else { fail++; console.log('FAIL', n, m === undefined ? '' : JSON.stringify(m).slice(0, 500)); } }, near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;
const c = { F: 0.45, mode: 1, fy: 4000, fyv: 2400, ftCov: 7.5, gamma: 1800, ftDias: [12, 16], pileFc: 350 }, cq = Object.assign({ qa: 10000 }, c), clone = x => JSON.parse(JSON.stringify(x));
const model = o => { const g = G.build(Object.assign(G.defaults(), { x: '3@5', y: '2@5', h: '3.5, 3.2', depth: 1.5, bb: 0.2, bh: 0.4, gb: 0.2, gh: 0.4, fc: 240, t: 0.12, sdl: 100, ll: 200, rsdl: 50, rll: 100 }, o), D); if (g.err.length) throw new Error(g.err.join()); return g.model; };
const solve = m => { const b = B2.build(m); return O.toResults(m, b, O.run(b)); }, SP = { kind: 'spread', qa: 10000, minB: 1, minT: 0.25, groups: 3, c }, PL = { kind: 'pile', pile: 2, len: 12, cap: 12000, minT: 0.4, c };
/** แทนแรงลงฐานด้วยค่าที่กำหนด เพื่อเทียบมือ */
const fake = (m, V) => ({ cases_used: ['A', 'B'], reactions: Object.fromEntries(m.supports.map(s => [s.node, V])) });

// ---- ฐานแผ่: P 20,000 กก. ดิน 10,000 หลังฐานลึก 1.50 → น้ำหนักฐาน+ดิน = 1.5×1800 + t×2400
{
  const m = model({ base: 'pinned' }), V = { A: [0, 0, 20000, 0, 0, 0] }, r = FS.size(m, fake(m, V), SP), z = r.rows[0]; check('แรงเท่ากัน ได้แบบเดียว', r.rows.length === 1 && z.ids.length === 12 && !r.bad.length, r);
  const q = b => 20000 / (b * b) + 2700 + 2400 * z.h; check('ฐานเล็กสุดที่ดินรับได้ (มือ)', q(z.b) <= 10000 && q(z.b - 0.1) > 10000, [z, q(z.b), q(z.b - 0.1)]);
  FS.apply(m, r, SP); const s = m.supports[0], C = FS.check(m, fake(m, V), cq); check('ระดับท้องฐาน', near(s.bottom, -1.5 - z.h) && s.kind === 'spread' && s.mark === 'F1' && s.material === m.members.find(x => x.type === 'column').material, s); check('อัตราใช้กำลังดินเทียบมือ', C.every(x => x.ok && near(x.use, q(z.b) / 10000, 1e-6)), C[0]);
  // โมเมนต์ 2,000 กก.-ม. + แรงราบ 1,000 กก. × หนา
  const V2 = { A: [1000, 0, 20000, 0, 2000, 0] }, y = FS.size(m, fake(m, V2), SP).rows[0], e = b => 20000 / (b * b) + 2700 + 2400 * y.h + 6 * (2000 + 1000 * y.h) / b ** 3; check('รวมโมเมนต์จากแรงราบ', e(y.b) <= 10000 && e(y.b - 0.1) > 10000, [y, e(y.b), e(y.b - 0.1)]);
  // แรงยก 9,000 กก.: 0.6 × B²(t·2400 + 1.5·1800) ≥ 9,000
  const V3 = { A: [0, 0, 5000, 0, 0, 0], B: [0, 0, -9000, 0, 0, 0] }, u = FS.size(m, fake(m, V3), SP).rows[0], w = b => 0.6 * b * b * (2400 * u.h + 2700); check('ขนาดคุมด้วยแรงยก', w(u.b) >= 9000 && w(u.b - 0.1) < 9000, [u, w(u.b)]);
  check('ดินรับไม่พอตั้งแต่แรก บอกเหตุ', /แทบไม่เหลือ/.test(FS.size(m, fake(m, V), Object.assign({}, SP, { qa: 3000 })).err)); check('ไม่กรอกกำลังดิน ไม่เดา', /กำลังรับน้ำหนักดิน/.test(FS.size(m, fake(m, V), Object.assign({}, SP, { qa: NaN })).err)); check('ไม่กรอกกำลังเข็ม ไม่เดา', /กำลังเสาเข็ม/.test(FS.size(m, fake(m, V), Object.assign({}, PL, { cap: NaN })).err));
  check('มีแต่แรงยก แจ้งเป็นรายจุด', FS.size(m, fake(m, { A: [0, 0, -10, 0, 0, 0] }), SP).bad.length === 12);
}
// ---- แรงลม 70% สำหรับฐานราก (มยผ.1311-50 รูป ข.1 ข้อ 5) เทียบมือ
{
  const m = { nodes: [{ id: 'N', x: 0, y: 0, z: 0 }], sections: [], members: [], materials: [], supports: [{ id: 'S', node: 'N' }], loads: { patterns: [{ id: 'DL', kind: 'dead' }, { id: 'LR', kind: 'roof_live' }, { id: 'WX', kind: 'wind' }] }, combos: [{ id: 'D+LR', factors: { DL: 1, LR: 1 } }, { id: 'D+W', factors: { DL: 1, WX: 1 } }, { id: 'D+.75', factors: { DL: 1, LR: 0.75, WX: 0.75 } }] };
  const one = { DL: [10, 0, 5000, 0, 20, 0], LR: [0, 0, 1000, 0, 0, 0], WX: [200, 0, -6000, 0, 400, 0] }, mk = F => [0, 1, 2, 3, 4, 5].map(i => Object.entries(F).reduce((t, [k, f]) => t + one[k][i] * f, 0)), all = Object.assign({}, one, Object.fromEntries(m.combos.map(c => [c.id, mk(c.factors)]))), res = R => ({ reactions: { N: R } });
  const r = FS.react(m, res(all), 'N'); check('ลม 70%: D+W', near(r.R['D+W'][2], 5000 - 4200) && near(r.R['D+W'][0], 150) && near(r.R['D+W'][4], 300) && r.k === 0.7, r); check('ลม 70%: D+.75LR+.75W', near(r.R['D+.75'][2], 5000 + 750 - 0.75 * 0.7 * 6000), r.R['D+.75']); check('ชุดที่ไม่มีลมเท่าเดิม', r.R['D+LR'] === all['D+LR'] && all['D+W'][2] === -1000);
  const L = FS.loads(m, Object.assign({ cases_used: m.combos.map(c => c.id) }, res(all)))[0]; check('ตัวหาขนาดใช้แรงชุดเดียวกัน แรงถอนหายเมื่อลม 70%', !L.up && near(L.sets.find(q => q.tag === 'D+W').P, 800), L);
  const no = Object.assign({}, all); delete no.WX; const f = FS.react(m, res(no), 'N'); check('ไม่มีแรงแยกรายกรณี ใช้เต็มค่า', f.k === 1 && f.R['D+W'][2] === -1000, f);
  const odd = FS.react(m, res(Object.assign({}, all, { 'D+W': [0, 0, -3000, 0, 0, 0] })), 'N'); check('รวมกลับไม่ตรงกับชุด ใช้เต็มค่า', odd.R['D+W'][2] === -3000 && odd.k === 1, odd); check('ไม่มีลม', FS.windK(Object.assign({}, m, { combos: [m.combos[0]] }), res(all)) === 0);
}
// ---- ฐานเข็ม 4 ต้น I-22 ระยะ 0.66: แรงต่อเข็ม = (P + น้ำหนักฐาน + ดิน)/4 + M/(2×0.66)
{
  const m = model({}), V = { A: [0, 0, 30000, 0, 2000, 0] }, r = FS.size(m, fake(m, V), PL), z = r.rows[0]; FS.apply(m, r, PL); const s = m.supports[0], hand = (30000 + s.b * s.d * (s.h * 2400 + 1.5 * 1800)) / 4 + 2000 / (2 * 0.66), C = FS.check(m, fake(m, V), c)[0]; check('แรงต่อเข็มเทียบมือ', z.n === 4 && near(C.q, hand, 1), [z, C, hand]);
  check('ระดับท้องฐานเข็ม', near(s.bottom, -1.5 - s.h) && s.kind === 'pile_cap' && near(Math.abs(s.piles.at[0][0]), 0.33), s);
  const up = FS.size(m, fake(m, { A: [0, 0, 4000, 0, 6000, 0] }), PL).rows[0]; check('บอกแรงดึงในเข็ม', up.up > 0, up);
}
// ---- อาคารจริง ผนัง ลม: ทุกฐานผ่านตัวตรวจเดียวกับหน้าออกแบบ
for (const base of ['fixed', 'pinned']) for (const opt of [SP, Object.assign({}, SP, { groups: 1 }), Object.assign({}, SP, { groups: 0 }), PL]) {
  const m = model({ base, wall: 'brick_half', V50: '25', Iw: '1', cpi: '2' }), res = solve(m), n0 = [base, opt.kind, opt.groups].join(' '), r = FS.size(m, res, opt); check(n0 + ' ได้ครบทุกจุด', !r.err && !r.bad.length && r.rows.reduce((t, x) => t + x.ids.length, 0) === 12 && (!opt.groups || r.rows.length <= opt.groups), r);
  const was = LE.capture(m), src = clone(m), ch = FS.apply(m, r, opt), C = FS.check(m, res, cq); check(n0 + ' ผ่านทุกฐาน', ch.length === 12 && C.every(x => x.ok && x.use <= 1), C.filter(x => !x.ok)); check(n0 + ' ไม่ซ้อนกัน', !FS.overlap(m).length);
  const F = new Map(FS.loads(m, res).map(f => [f.id, f])); check(n0 + ' หน้าออกแบบผ่าน', m.supports.every(s => {
    const f = F.get(s.id), K = RC.criteria({ fcp: f.fcp, F: 0.45, mode: 1, fy: 4000, fyv: 2400 }), p = { cov: 7.5, t: s.h, Df: -s.bottom, gamma: 1800, pier: 1, bx: f.bx, by: f.by, Bx: s.b, By: s.d };
    return s.piles ? PC.pileCapDesignMulti(Object.assign(p, { n: s.piles.n, pile: opt.pile, len: 12, fcPile: 350, cap: 12000 }), f.sets, K, { dias: [12, 16, 20, 25], lockN: true }).ok : RC.footingDesignMulti(Object.assign(p, { qa: 10000 }), f.sets, K, { dias: [12, 16] }).ok;
  }));
  const back = clone(src); LE.apply(back, LE.capture(src), LE.diff(was, m)); check(n0 + ' เก็บและใส่กลับได้', JSON.stringify(back.supports) === JSON.stringify(m.supports)); check(n0 + ' แรงลงฐานไม่เปลี่ยน', JSON.stringify(solve(m).reactions) === JSON.stringify(res.reactions));
  fs.writeFileSync(TMP, JSON.stringify(m)); const v = spawnSync('python3', [path.join(__dirname, 'validate.py'), TMP], { encoding: 'utf8' }); check(n0 + ' validate', v.status === 0 && !/ERROR/.test(v.stdout), v.stdout.slice(-400));
  if (opt.kind === 'pile') {
    check(n0 + ' จำนวนเข็มตามจุดรองรับ', m.supports.every(s => s.piles.n !== 3 && (base === 'pinned' || s.piles.n >= 4) && s.piles.at.length === s.piles.n && s.piles.capacity === 12000), m.supports.map(s => s.piles.n));
    if (base === 'pinned') { m.supports.forEach(s => { s.fixity = 'fixed'; }); check('เข็ม 2 ต้นกับโมเมนต์ ไม่ผ่าน', FS.check(m, solve(m), c).some(x => !x.ok && /โมเมนต์/.test(x.why))); }
  }
}
// ---- แก้เอง · แบบเดียวกัน · ซ้อนกัน · เอาออก
{
  const m = model({}), res = solve(m); FS.apply(m, FS.size(m, res, SP), SP); const n1 = m.supports.filter(s => s.mark === 'F1').length; check('แก้ขนาดทั้งแบบ', !FS.setRow(m, 'F1', { b: 0.6, d: 0.6, h: 0.25 }).err && m.supports.filter(s => s.mark === 'F1').every(s => s.b === 0.6)); check('แก้เล็กไป ตรวจไม่ผ่าน', FS.check(m, res, cq).filter(x => !x.ok).length === n1);
  check('ค่าผิดไม่รับ', !!FS.setRow(m, 'F1', { b: 0, d: 1, h: 0.3 }).err && !!FS.setRow(m, 'F9', { b: 1, d: 1, h: 0.3 }).err); FS.setRow(m, 'F1', { b: 9, d: 1, h: 0.25 }); check('ซ้อนกันแจ้ง', FS.overlap(m).length > 0);
  const id = m.supports[0].id; FS.setMark(m, id, ''); check('เอาฐานออกจุดเดียว', m.supports[0].kind === 'pin_only' && m.supports[0].b === undefined && FS.check(m, res, cq)[0].why === 'ยังไม่มีขนาดฐาน'); FS.setMark(m, id, 'F2'); check('ใช้แบบที่มี', m.supports[0].mark === 'F2' && m.supports[0].b === m.supports.find(s => s.id !== id && s.mark === 'F2').b);
  GE.setSupport(m, m.supports[0].node, 'pinned'); check('เปลี่ยนจุดรองรับ ฐานยังอยู่', m.supports[0].kind === 'spread' && m.supports[0].fixity === 'pinned'); check('เอาออกทั้งหมด', FS.clear(m).length === 12 && JSON.stringify(m.supports[1]) === JSON.stringify(model({}).supports[1]), m.supports[1]);
}
console.log(`footsize: ผ่าน ${pass} · ไม่ผ่าน ${fail}`); process.exit(fail ? 1 : 0);

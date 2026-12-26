// lib/loadgen.js ต้องได้น้ำหนัก ลม และชุดผสมเดียวกับ tools/loadgen.py + tools/windgen.py
// ใช้: node tools/test_loadgen.js [โมเดล.bm.json ...]
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const G = require('../lib/loadgen.js'), ROOT = path.join(__dirname, '..'), J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
let pass = 0, fail = 0;
const check = (name, ok, msg) => { if (ok) pass++; else { fail++; console.log('FAIL', name, msg === undefined ? '' : JSON.stringify(msg).slice(0, 500)); } };
const lib = J(path.join(__dirname, 'unit_weights.json')), tables = J(path.join(__dirname, 'wind_1311.json')), ex = path.join(ROOT, 'examples');
const T12 = J(path.join(ex, 't12', 't12.bm.json')), SB = J(path.join(ex, 'sample-building.bm.json')), clone = o => JSON.parse(JSON.stringify(o));
const PY = `
import json, sys
sys.path.insert(0, sys.argv[1])
import loadgen, windgen
loadgen.KB = windgen.KB = '/nonexistent'
out = []
for m, w in json.load(open(sys.argv[2], encoding='utf-8')):
    g = loadgen.Gen(m, loadgen.load_lib())
    try:
        l, c = g.run(w)
        out.append({'loads': l, 'combos': c, 'notes': g.notes, 'warn': g.warn})
    except SystemExit as e:
        out.append({'err': str(e)})
print(json.dumps(out, ensure_ascii=False))
`;
const W = (V50, terrain, Iw, cpi_case) => ({ V50, terrain, Iw, cpi_case, status: 'user', by: 'ทดสอบ' }), roof = (m, o) => { const c = clone(m); Object.assign(c.roofs[0], o); return c; };
const cases = [['ท12', T12, T12.loads.wind.input], ['ท12 ไม่มีลม', T12, null], ['ท12 ลมกรณี 1', T12, W(27, 'B', 1.15, 1)], ['ท12 ลมกรณี 2', T12, W(30, 'A', 1, 2)], ['อาคารตัวอย่าง', SB, null]];
for (const c of [1, 2, 3]) cases.push([`จั่ว 20° กรณี ${c}`, SB, W(25, 'A', 1, c)]);
cases.push(['จั่ว 12.5°', roof(SB, { pitch: 12.5 }), W(29, 'B', 1, 3)], ['จั่ว 35° สันแกนตรงข้าม', roof(SB, { pitch: 35, ridge: (SB.roofs[0].ridge || 'X') === 'X' ? 'Y' : 'X' }), W(25, 'A', 1, 3)], ['เพิงชัน', roof(T12, { pitch: 9 }), W(25, 'A', 1, 3)], ['หลังคาอื่น', roof(SB, { form: 'custom' }), W(25, 'A', 1, 2)]);
for (const f of process.argv.slice(2)) { const m = J(f); cases.push([path.basename(f), m, null]); }
const tmp = path.join(os.tmpdir(), `lg-${process.pid}.json`); fs.writeFileSync(tmp, JSON.stringify(cases.map(c => [c[1], c[2]])));
const py = spawnSync('python3', ['-c', PY, __dirname, tmp], { encoding: 'utf8', maxBuffer: 1 << 28 }); fs.unlinkSync(tmp); if (py.status !== 0) { console.log(py.stderr); process.exit(1); }
const norm = v => (Array.isArray(v) ? v.map(norm) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, norm(v[k])])) : v), S = v => JSON.stringify(norm(v));
const diff = (a, b, p = '') => { if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = diff(a[k], b[k], p + '/' + k); if (d) return d; } return ''; } return a === b ? '' : `${p}: ${a} ≠ ${b}`; };
JSON.parse(py.stdout).forEach((want, i) => {
  const [name, m, wi] = cases[i], before = JSON.stringify(m); let got; try { got = G.run(m, { lib, tables, wind: wi }); } catch (e) { got = { err: e.message }; }
  check(name + ' ไม่แก้โมเดล', JSON.stringify(m) === before); if (want.err || got.err) return check(name + ' ไม่รองรับเหมือนกัน', !!want.err && !!got.err, [want.err, got.err]);
  for (const k of ['loads', 'combos', 'notes', 'warn']) { const same = S(got[k]) === S(want[k]); check(`${name} ${k}`, same, same ? '' : diff(want[k], got[k])); }
});
const gen = G.run(T12, { lib, tables, wind: T12.loads.wind.input }); check('ท12 ตรงกับน้ำหนักที่อยู่ในโมเดล', S([gen.loads, gen.combos]) === S([T12.loads, T12.combos]));
// น้ำหนักที่คลังไม่มี → ผู้ใช้กรอก
const a = clone(SB); a.walls.forEach(w => { w.kind = 'aac'; }); const g0 = G.run(a, { lib, tables }), key = G.wallKey(a.walls[0]), g1 = G.run(a, { lib, tables, wallW: { [key]: 90 }, roofW: { R1: 5 } });
check('ผนังไม่มีในคลัง: แจ้งและไม่เดา', !g0.loads.member_loads.length && g0.miss.some(x => x.on === 'wall' && x.key === key) && g0.miss.some(x => x.on === 'roof'));
check('กรอกน้ำหนักผนังเอง', g1.loads.member_loads.length > 0 && g1.loads.member_loads.every(x => x.ref.includes('กรอกเอง')) && g1.loads.area_loads.some(x => x.value === 5));
const c = G.stdCombos([{ id: 'DL', kind: 'dead' }, { id: 'LL', kind: 'live' }, { id: 'LR', kind: 'roof_live' }, { id: 'WX', kind: 'wind' }, { id: 'EQ', kind: 'seismic' }]);
check('ชุดผสมมี L Lr W', c.map(x => x.id).join(' ') === 'D D+LL D+LR D+.75LL+.75LR D+WX D+.75LL+.75LR+.75WX .6D+WX', c.map(x => x.id)); check('ไม่รวมแผ่นดินไหวเอง', c.every(x => !('EQ' in x.factors)));
console.log(`loadgen เว็บ=Python: ผ่าน ${pass} · ไม่ผ่าน ${fail}`); process.exit(fail ? 1 : 0);

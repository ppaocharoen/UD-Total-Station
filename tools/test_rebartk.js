// ทดสอบ lib/rebartk.js เทียบกับ tools/takeoff.py แถวต่อแถว — รัน: node tools/test_rebartk.js
const T = require('../lib/rebartk.js'), Q = require('../lib/qcalc.js');
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const base = require('../examples/sample-building.bm.json');
let ok = true, n = 0;
const check = (name, good, extra = '') => { n++; ok = ok && !!good; if (!good) console.log('FAIL ' + name + ' ' + extra); };
const clone = o => JSON.parse(JSON.stringify(o));
const strip = r => { const x = Object.assign({}, r); delete x.price_ref; return x; };
const canon = v => JSON.stringify(v, (k, val) => (val && typeof val === 'object' && !Array.isArray(val)) ? Object.fromEntries(Object.keys(val).sort().map(kk => [kk, val[kk]])) : val);

function viaPython(m) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rbtk-')), f = path.join(dir, 'm.bm.json');
  fs.writeFileSync(f, JSON.stringify(m));
  execFileSync('python3', [path.join(__dirname, 'takeoff.py'), f, '--write'], { stdio: 'pipe' });
  const out = JSON.parse(fs.readFileSync(f, 'utf8'));
  const h = execFileSync('python3', ['-c', `import json,sys;sys.path.insert(0,${JSON.stringify(__dirname)});from validate import canonical_hash;m=json.load(open(${JSON.stringify(f)}));print(canonical_hash(m,["design"]))`]).toString().trim();
  return { rows: out.quantities.items.filter(r => r.group_code === '1.1.9'), piles: out.quantities.items.filter(r => r.group_code === '1.1.5' || r.group_code === '1.1.10' || T.EXTRA_RE.test(r.key)), all: out.quantities.items, q: out.quantities, hash: h };
}
async function cmp(label, m) {
  const py = viaPython(m), js = T.compute(m);
  check(`${label}: จำนวนแถว`, py.rows.length === js.length, `py ${py.rows.length} js ${js.length}`);
  py.rows.forEach((r, i) => {
    const a = canon(strip(r)), b = canon(strip(js[i] || {}));
    check(`${label}: ${r.key}`, a === b, '\n py ' + a.slice(0, 600) + '\n js ' + b.slice(0, 600));
  });
  // สูตรทุกบรรทัดคำนวณซ้ำได้เท่ารายชิ้น (22 ธ.ค. 2569) — ทุกแถวของตัวถอดที่ไม่ใช่งานนับชิ้น
  py.all.filter(r => !Q.COUNT_UNITS.includes(r.unit)).forEach(r => Object.entries(r.by_src || {}).forEach(([s, v]) => {
    const l = (r.calc || {})[s]; if (!l) { if (!r.calc_sum) check(`${label}: ${r.key} ${s} ไม่มีสูตร`, false); return; }
    let t = NaN; try { t = Q.total(l); } catch (e) { t = String(e); }
    if (!(Math.abs(t - v) <= Math.max(0.004, 3e-4 * Math.abs(v)))) check(`${label}: สูตร ${r.key} ${s}`, false, `${t} ≠ ${v} · ${l.join(' | ').slice(0, 300)}`);
  }));
  const jp = T.computePiles(m).concat(T.computePlates(m));
  const order = ['1.1.2', '1.1.4', '1.1.5', '1.1.7', '1.1.10', '1.1.12']; py.piles.sort((a, b) => order.indexOf(a.group_code) - order.indexOf(b.group_code)); jp.push(...T.computeExtras(m)); jp.sort((a, b) => order.indexOf(a.group_code) - order.indexOf(b.group_code));
  check(`${label}: จำนวนแถวเข็ม`, py.piles.length === jp.length, `py ${py.piles.length} js ${jp.length}`);
  py.piles.forEach((r, i) => { const a = canon(strip(r)), b = canon(strip(jp[i] || {})); check(`${label}: ${r.key}`, a === b, '\n py ' + a + '\n js ' + b); });
  // apply บนผล Python ต้องได้ items เท่าเดิม (ยกเว้น src/price_ref คงเดิม)
  const mm = clone(m); mm.quantities = clone(py.q); mm.quantities.items = mm.quantities.items.filter(r => r.group_code !== '1.1.9' && r.group_code !== '1.1.5' && r.group_code !== '1.1.10' && !T.EXTRA_RE.test(r.key));
  T.apply(mm);
  check(`${label}: apply ลำดับแถว`, mm.quantities.items.map(r => r.key).join() === py.all.map(r => r.key).join(), '\n' + mm.quantities.items.map(r => r.key).join() + '\n' + py.all.map(r => r.key).join());
  check(`${label}: hash design ตรง Python`, (await T.designHash(m)) === py.hash, `${await T.designHash(m)} vs ${py.hash}`);
}
(async () => {
  await cmp('ตัวอย่างเดิม', clone(base));
  await cmp('ท12 (ไฟล์ตัวอย่างหลัก)', clone(require('../examples/t12/t12.bm.json')));   // M3: เว็บ (rebartk.js) = takeoff.py บนโมเดลจริง
  // ใส่ผลออกแบบหลายแบบ: เสริมพิเศษ ปลอกคู่ ปลอกระยะต่างกัน พื้นตะแกรง/ตะแกรงสำเร็จรูป ฐานรากใหม่
  const m = clone(base), D = m.design.members;
  const beams = m.members.filter(x => x.type === 'beam' || x.type === 'tie_beam');
  beams.forEach((b, i) => { D[b.id] = { method: 'WSD', rebar: { top: [2, 12 + 4 * (i % 2)], bot: [3, 16], stirrup: [6, 0.175, 0.125], ...(i % 3 === 0 ? { extra_top: [2, 16] } : {}), ...(i % 4 === 1 ? { extra_bot: [1, 20], double_stirrup: true } : {}) }, pass: true, ratio: 0.8123, status: 'computed', src: 'test' }; });
  m.members.filter(x => x.type === 'column').forEach((c, i) => { D[c.id] = { rebar: { main: [4, i % 2 ? 16 : 12], stirrup: [6, 0.15], ...(i === 3 ? { double_stirrup: true } : {}) }, status: 'computed' }; });
  m.design.slabs = { [m.slabs[0].id]: { rebar: { mesh: [9, 0.2, 2] }, status: 'computed' } };
  await cmp('ออกแบบใหม่ + ตะแกรง', m);
  const m2 = clone(m); m2.design.slabs[m.slabs[0].id].rebar = { wire_mesh: 'WM-4@0.20' }; delete m2.design.supports[Object.keys(m2.design.supports)[0]];
  await cmp('ตะแกรงสำเร็จรูป + ฐานไม่มีเหล็ก', m2);
  const m3 = clone(m); m3.design = {}; await cmp('ไม่มี design', m3);
  const m4 = clone(m); m4.design.slabs[m.slabs[0].id].rebar = { mesh_xy: { x: [9, 0.15], y: [12, 0.2] } }; await cmp('พื้นเหล็กสองแนว', m4);
  const m5 = clone(m); m5.design.slabs[m.slabs[0].id].rebar = { mesh_xy: { x: [9, 0.125], y: [9, 0.25], layers: 2 } }; await cmp('พื้นเหล็กสองแนว 2 ชั้น', m5);
  // ก้อน 7d: คอม้า / เหล็กบนแยก / พื้นยื่น (detail จากหน้าออกแบบ)
  const det = { style: 'bent', k: 0.25, inc: 0.033, x: [{ c: 0, hook: 0.2 }, { c: 1, ext: 0.875 }], y: [{ c: 0, hook: 0.08 }, { c: 0, hook: 0.2 }] };
  const m6b = clone(m); m6b.design.slabs[m.slabs[0].id].rebar = { mesh_xy: { x: [9, 0.15], y: [12, 0.2] }, detail: det }; await cmp('พื้นคอม้า', m6b);
  const m6t = clone(m6b); m6t.design.slabs[m.slabs[0].id].rebar.detail = Object.assign({}, det, { style: 'top' }); await cmp('พื้นเหล็กบนแยก', m6t);
  const m6n = clone(m6b); m6n.design.slabs[m.slabs[0].id].rebar.detail = { style: 'top', sup: 1, x: [{ c: 0, len: 0.95, hook: 0.2 }, { c: 1, len: 1.233 }], y: [{ c: 0, len: 1.05, hook: 0.08 }, { c: 1, len: 1.367 }] }; await cmp('พื้นเหล็กบนแยก ตาม Excel', m6n);
  const m6o = clone(m6n); delete m6o.design.slabs[m.slabs[0].id].rebar.detail.y; await cmp('พื้นทางเดียวเหล็กบนแยก', m6o);
  const m6c = clone(m); m6c.design.slabs[m.slabs[0].id].rebar = { mesh_xy: { x: [12, 0.15], y: [9, 0.2] }, detail: { style: 'cant', dir: 'x', anch: 1.2, down: 0.08 } }; await cmp('พื้นยื่น', m6c);
  // ชนิดเหล็กจากหน้าออกแบบ: SR24 Ø12 = RB12 ไม่ใช่ DB12 · ไม่มี kind = เท่าเดิม
  for (const [lb, src] of [['คอม้า', m6b], ['บนแยก', m6n], ['พื้นยื่น', m6c]]) {
    const a = clone(src), sid0 = m.slabs[0].id; a.design.slabs[sid0].rebar.kind = 'RB'; await cmp(`พื้น SR24 ${lb}`, a);
    const q = (mm, k) => { const r = T.compute(mm).find(x => x.key === k); return r && r.by_src[sid0] || 0; };
    check(`พื้น SR24 ${lb}: Ø12 ย้ายจาก DB12 ไป RB12 ครบ`, q(a, 'rebar_DB12') === 0 && q(a, 'rebar_RB12') > 0 && Math.abs(q(a, 'rebar_RB12') - q(src, 'rebar_DB12')) < 1e-9, [q(a, 'rebar_DB12'), q(a, 'rebar_RB12'), q(src, 'rebar_DB12')]);
  }
  { const a = clone(m); a.design.slabs[m.slabs[0].id].rebar = { mesh: [12, 0.2, 2], kind: 'RB' }; await cmp('ตะแกรง Ø12 SR24', a); }
  // 7a-2 ก้อน 5: ปลอกปิดวงในของเสา (ปลอกซ้อน) — ปกติ + ปลอกถี่หัว/โคน
  const m7i = clone(m), cols7 = m7i.members.filter(x => x.type === 'column');
  m7i.design.members[cols7[0].id].rebar = { main: [12, 20], stirrup: [9, 0.15], inner_ties: [[9, 0.62], [9, 0.62]] };
  m7i.design.members[cols7[1].id].rebar = { main: [8, 16], stirrup: [9, 0.2, 0.1, 0.5], inner_ties: [[6, 0.744]] };
  await cmp('ปลอกปิดวงในเสา', m7i);
  check('ปลอกใน: จำนวนวงเท่าปลอกนอก', /ปลอกใน: \d+ วง × 0\.62 = /.test(JSON.stringify(T.compute(m7i))) && /ปลอกใน: \d+ วง × 0\.744 = /.test(JSON.stringify(T.compute(m7i))));
  // ก้อน 7e: เหล็กรัดรอบระบุยาวต่อวง (ฐานเข็ม 3 ต้นสามเหลี่ยม: rings[2])
  const m7r = clone(m), sid = Object.keys(m7r.design.supports)[0]; m7r.design.supports[sid].rebar.rings = [2, 9, 3.241]; await cmp('รัดรอบยาวต่อวงกำหนด', m7r);
  check('rings[2] ใช้ยาวต่อวงตามที่ระบุ', JSON.stringify(T.compute(m7r)).includes('ปลอกรอบ: 2 วง × 3.241 = '));
  {
    const js = T.compute(m6b), r9 = js.find(r => /9/.test(r.key)), base9 = T.compute(m4).find(r => /9/.test(r.key));
    check('คอม้าเพิ่มความยาวเหล็กแนว x', r9 && base9 && r9.qty > base9.qty, [r9 && r9.qty, base9 && base9.qty]);
  }
  const m6 = clone(m), sp = m6.supports;
  sp[0].kind = 'pile_cap'; sp[0].piles = { n: 4, type: 'I-0.22x0.22', length: 21 };
  sp[1].kind = 'pile_cap'; sp[1].piles = { n: 3, type: 'เข็มเจาะ', kind: 'bored', size: 0.35, length: 18, bars: [6, 16], tie: [6, 0.2], dowel: [4, 16, 1.0] };
  sp[2].kind = 'pile_cap'; sp[2].piles = { n: 2, type: 'เข็มเจาะ', kind: 'bored', size: 0.5, length: 21.5 };
  if (sp[3]) { sp[3].kind = 'pile_cap'; sp[3].piles = { n: 3, type: 'เข็มเจาะ', kind: 'bored', size: 0.35, length: 18, bars: [6, 16], tie: [6, 0.2], dowel: [4, 16, 1.0] }; }
  m6.design.supports = m6.design.supports || {}; m6.design.supports[sp[1].id] = { rebar: { bands: [3, 13, 12, 1.96] }, status: 'computed' };
  m6.design.supports[sp[0].id] = { rebar: { bars_x: [5, 12], bars_y: [5, 12], rings: [4, 12] }, status: 'computed' };
  await cmp('ฐานเข็มตอก/เจาะ + แถบ 3 ต้น + ปลอกรอบ', m6);
  const m7 = clone(m6);
  m7.stairs = [{ id: 'ST1', mark: 'ST-1', flights: [{ start: [0, 0], dir: '+X', width: 1.2, bottom: 0, top: 1.6, risers: 9, going: 0.25, waist: 0.15 }, { start: [2.25, 1.3], dir: '-X', width: 1.2, bottom: 1.6, top: 3.2, risers: 9, going: 0.25 }] },
    { id: 'ST2', flights: [{ start: [5, 0], dir: '+Y', width: 1.0, bottom: 0, top: 1.5, risers: 8, going: 0.27 }] }];
  m7.design.stairs = { 'ST1#1': { main_bar: [12, 0.15], dist_bar: [9, 0.2], top_bar: { k: 0.25, hook: [0.2, 0.11] } }, 'ST1#2': { main_bar: [12, 0.125], dist_bar: [9, 0.25] }, ST2: { main_bar: [16, 0.2], top_bar: { k: 0.25, hook: [0.2, 0.2] } } };
  m7.design.plates = { 'N-1': { node: 'N-1', plate: [250, 300, 12], bolts: [4, 16, 33] }, 'N-2': { plate: [250, 300, 12], bolts: [4, 16, 33] }, 'N-3': { plate: [200, 200, 9], bolts: [4, 12, 25] } };
  await cmp('บันได + เพลท/สลัก', m7);
  const m8 = clone(m7); m8.retaining_walls = [{ id: 'RW-1', mark: 'RW-1', length: 12.5, H: 3, tb: 0.4, tw: 0.25, B1: 0.8, B2: 1.8, material: m8.materials.find(x => x.kind === 'concrete').id, rebar: { wall: [16, 0.15], base: [16, 0.2], temp: [12, 0.25] } },
    { id: 'RW-2', material: m8.materials.find(x => x.kind === 'concrete').id, length: 6, H: 2, tb: 0.3, tw: 0.2, B1: 0.5, B2: 1.2, rebar: { wall: [12, 0.2] } }];
  await cmp('กำแพงกันดิน', m8);
  // กำแพงกันดินมีตำแหน่ง/ระดับท้องฐาน (ขุดตื้น/ลึก) + บันไดมีชานพักจากโมเดล + ชานพักจากแท็บออกแบบ + พื้นไม่เอาพลาสติก
  const m9 = clone(m8), GL = (m9.levels.find(l => l.name === 'GL') || { z: 0 }).z;
  Object.assign(m9.retaining_walls[0], { start: [0, -3], dir: '+X', soil: 'left', bottom: GL - 1.2 });
  Object.assign(m9.retaining_walls[1], { start: [0, -6], dir: '+Y', soil: 'right', bottom: GL - 2.6 });
  m9.stairs[0].landings = [{ rect: [2.25, 0, 3.45, 2.5], top: 1.6, t: 0.15 }];
  m9.design.stairs['ST2'].landing = [1.2, 1.0, 0.12]; m9.design.stairs['ST1#1'].waist = 0.17;
  await cmp('กำแพงมีระดับ + ชานพัก', m9);
  // 7e: รูระบายน้ำ + หินกรองหลังผนัง (กำแพงหนึ่งมี อีกกำแพงไม่มีหิน)
  const m9d = clone(m9); Object.assign(m9d.retaining_walls[0], { Hs: 3, weep: { mat: 'PVC ชั้น 8.5', dia: '2"', n: 11, s: 2, rows: 2 }, gravel: { name: 'หินย่อย 3/4"', t: 0.3, h: 2.3 } });
  Object.assign(m9d.retaining_walls[1], { weep: { n: 3 } });
  await cmp('กำแพงมีรูระบายน้ำ + หินกรอง', m9d);
  { const r = T.computeExtras(m9d), w = r.find(x => x.key === 'weep_retain'), gv = r.find(x => x.key === 'gravel_retain');
    check('รูระบายน้ำ: ท่อ = รู × ผนังหนา + เผื่อ 10% · spec ท่อ PVC ระบายน้ำ', w && Math.abs(w.qty_net - (11 * 0.25 + 3 * 0.2)) < 0.01 && w.waste === 0.1 && w.spec && w.spec.t === 'pipe' && w.spec.sys === 'drain', w);
    check('หินกรอง: หนา × สูง × ยาว', gv && Math.abs(gv.qty_net - 0.3 * 2.3 * 12.5) < 0.01, gv); }
  // ก้อน C (29 พ.ย. 2569): เหล็กบนส้นตลอดฐาน + กันร้าวฐานบน+ล่าง
  const m9h = clone(m9d); m9h.retaining_walls[0].rebar = { wall: [16, 0.15], base: [16, 0.2], heel: [12, 0.2], temp: [12, 0.25] };
  await cmp('กำแพงมีเหล็กบนส้น', m9h);
  { const k = (mm, dia) => T.compute(mm).filter(r => r.key === 'rebar_DB' + dia).reduce((a, r) => a + ((r.by_src && (r.by_src.get ? r.by_src.get('RW-1') : r.by_src['RW-1'])) || 0), 0);
    const dk12 = k(m9h, 12) - k(m9d, 12), n = Math.floor(12.5 / 0.2) + 1, nt = Math.floor(2.6 / 0.25) + 1, c = 0.025;   // หุ้มตามค่าตั้งต้น rebartk
    check('เหล็กบนส้น DB12: n × (B − 2c) + กันร้าวชั้นบน (ปัดลง(B/s)+1) × (L − 2c)', Math.abs(dk12 - (n * (2.6 - 2 * c) + nt * (12.5 - 2 * c)) * 0.889) < 0.1, dk12); }
  // กำแพงชีต yut (Earth 2 ธ.ค. 2569): ชิดเขตรูป L ผนังสอบ + บนเข็มตอกมีเดือย + บนเข็มเจาะ
  const m9y = clone(m9h), cid = m9y.materials.find(x => x.kind === 'concrete').id;
  m9y.retaining_walls.push(
    { id: 'RW-L', type: 'L', material: cid, length: 8.3, H: 2.4, tb: 0.3, tw: 0.3, t1: 0.2, B1: 0, B2: 1.6, start: [10, -3], dir: '+X', soil: 'left', bottom: GL - 0.9,
      rebar: { wall: [16, 0.2], out: [12, 0.25], horiz: [12, 0.25], heel: [12, 0.2], base: [12, 0.2], temp: [12, 0.25] } },
    { id: 'RW-P', type: 'pile', material: cid, length: 9.5, H: 3.3, tb: 0.4, tw: 0.35, t1: 0.15, B1: 0, B2: 1.8, bottom: GL - 1.0,
      piles: { type: 'I-0.18x0.18', length: 6, capacity: 15000, rows: 2, s2: 1.2, at: 1.5, edge: 0.3, dowel: [4, 12, 1.2] },
      rebar: { wall: [16, 0.15, 1.9], mid: [12, 0.2, 1.45], out: [12, 0.25], horiz: [12, 0.25], heel: [12, 0.2], base: [16, 0.2], temp: [12, 0.25] } },
    { id: 'RW-B', type: 'pile', material: cid, length: 6, H: 2.5, tb: 0.4, tw: 0.3, B1: 0, B2: 1.5,
      piles: { kind: 'bored', type: 'เข็มเจาะ', size: 0.35, length: 12, rows: 2, s2: 0.9, at: 2, edge: 0.3, bars: [4, 12], tie: [6, 0.2], dowel: [4, 12, 1.0] }, rebar: { wall: [12, 0.2], base: [12, 0.2] } });
  await cmp('กำแพงชีต yut (L + เข็ม)', m9y);
  { const ex = T.computeExtras(m9y), pl = T.computePiles(m9y);
    const conc = ex.filter(r => /^conc_.*_retain$/.test(r.key)).reduce((a, r) => a + (r.by_src.RW_L || r.by_src['RW-L'] || 0), 0);
    check('ผนังสอบ: คอนกรีต = ยาว × (ผนัง h(t1+tw)/2 + ฐาน B·tb)', Math.abs(conc - 8.3 * (2.1 * 0.25 + 1.6 * 0.3)) < 1e-3, conc);
    const fw = ex.find(r => r.key === 'formwork_retain').by_src['RW-L'];
    check('ผนังสอบ: ไม้แบบด้านดินเอียง', Math.abs(fw - (8.3 * (2.1 + Math.hypot(2.1, 0.1) + 0.6) + 2 * (2.1 * 0.25 + 1.6 * 0.3))) < 1e-3, fw);
    const np = pl.find(r => r.key === 'pile_I-0.18x0.18_6');
    check('เข็มกำแพง: 2 แถว × (ปัดขึ้น(9.5/1.5) + 1) = 16 ต้น', np && np.qty === 16 && np.by_src['RW-P'] === 16, np);
    const bp = pl.find(r => /^pile_bored_0.35_12/.test(r.key));
    check('เข็มเจาะกำแพง: 2 × (6/2 + 1) = 8 ต้น · ไม่มีงานตอก', bp && bp.qty === 8 && !(pl.find(r => r.key === 'pile_drive').by_src['RW-B']), bp);
    const rk = (dia) => (T.compute(m9y).find(r => r.key === 'rebar_DB' + dia) || {}).calc || {};
    check('เดือยหัวเข็มตอก 16 ต้น × 4 × 1.20', (rk(12)['RW-P'] || []).some(t => /เหล็กเดือยหัวเข็ม: 16 ต้น × 4 เส้น × 1\.2 =/.test(t)), rk(12)['RW-P']);
    check('เข็มเจาะ: เดือยรวมในราคาต่อต้น (ไม่คิดในหมวดเหล็ก)', !(rk(12)['RW-B'] || []).some(t => /เดือย/.test(t)), rk(12)['RW-B']);
    check('เหล็กด้านดินช่วงล่าง = n × (tb − c + ปลายบน)', (rk(16)['RW-P'] || []).some(t => /ช่วงล่าง\) @0.15: 64 เส้น × \(0.4 − 0.025 \+ 1.9\)/.test(t)), rk(16)['RW-P']); }
  const m10 = clone(m9); m10.slabs.filter(s => s.kind !== 'cast').forEach(s => { s.pe_sheet = true; }); m10.stairs[0].material = m10.materials.find(x => x.kind === 'concrete').id;
  await cmp('แบบระบุพลาสติกรองพื้น + บันไดระบุคอนกรีต', m10);
  // ปลอกถี่หัว-โคนเสา · ปลอกคู่ช่วงหัวเสา · เหล็กเสริมรายการย่อย · ตะแกรง Topping พื้นสำเร็จรูป
  const m11 = clone(m10), cols = m11.members.filter(x => x.type === 'column'), bms = m11.members.filter(x => x.type === 'beam');
  m11.design.members[cols[0].id] = { rebar: { main: [4, 16], stirrup: [9, 0.2, 0.1, 0.5] } };
  if (cols[1]) m11.design.members[cols[1].id] = { rebar: { main: [8, 20], stirrup: [9, 0.25, 0.125, [0.45, 0.85]], double_stirrup: true } };
  m11.design.members[bms[0].id] = { rebar: { top: [3, 25], bot: [3, 25], stirrup: [9, 0.15], double_end: 1.5, extra_bars: [{ label: 'เสริมเหนือคาน', dia: 6, a: [0, 0, 3], b: [2, 0, 3], n: 12, step: [0, 0.2, 0] }] } };
  m11.design.stairs['ST2'].extra_bars = [{ label: 'มุมขั้น', dia: 9, a: [5, 0, 0.1], b: [6, 0, 0.1], n: 8, step: [0, 0.27, 0.19] }];
  m11.slabs[0].kind = 'precast'; m11.slabs[0].topping = 0.05; m11.design.slabs[m11.slabs[0].id] = { rebar: { mesh: [6, 0.2, 1] } };
  await cmp('ปลอกถี่เสา + ปลอกคู่หัวเสา + เหล็กย่อย + Topping', m11);
  check('pyJson เลขยกกำลัง', T.pyJson([1e-5, 1.5e-7, 0.0001, 2.5]) === '[1e-05,1.5e-07,0.0001,2.5]', T.pyJson([1e-5, 1.5e-7, 0.0001, 2.5]));
  console.log((ok ? 'PASS' : 'FAIL') + ` rebartk ${n} ข้อ`);
  process.exit(ok ? 0 : 1);
})();

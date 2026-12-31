// v10.35 (31 ธ.ค. 2569) ผิวผนังผืนเดียวสร้างจากโมเดล (lib/wallskin.js)
const K = require('../lib/wallskin.js'); let pass = 0, fail = 0;
const check = (name, ok, msg) => { if (ok) pass++; else { fail++; console.log('FAIL', name, msg === undefined ? '' : JSON.stringify(msg)); } };
const nrm = q => { const n = [0, 0, 0]; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; n[0] += a[1] * b[2] - a[2] * b[1]; n[1] += a[2] * b[0] - a[0] * b[2]; n[2] += a[0] * b[1] - a[1] * b[0]; }); return n.map(v => v / 2); };
const area = (its, f) => its.reduce((s, t) => { const n = nrm(t.poly), A = Math.hypot(...n); return A > 1e-9 && f(n.map(v => v / A), t.poly) ? s + A : s; }, 0), near = (a, b, e) => Math.abs(a - b) < e;
// ห้อง 4 × 3 ม. ผนัง 10 ซม. สูง 3 ม. เสา 20 × 20 มุม คาน 20 × 40 หน้าต่าง 1 บาน
const C = [[0, 0], [4, 0], [4, 3], [0, 3]], mk = () => ({
  sections: [{ id: 'C', kind: 'rc_rect', b: 0.2, h: 0.2 }, { id: 'P', kind: 'rc_rect', b: 0.25, h: 0.25 }, { id: 'B', kind: 'rc_rect', b: 0.1, h: 0.4 }],
  nodes: C.flatMap(([x, y], i) => [[0, -0.5], [1, 0], [2, 3]].map(([k, z]) => ({ id: `n${i}${k}`, x, y, z }))),
  members: C.flatMap((c, i) => [{ id: 'P' + i, type: 'column', section: 'P', i: `n${i}0`, j: `n${i}1` }, { id: 'C' + i, type: 'column', section: 'C', i: `n${i}1`, j: `n${i}2` }, { id: 'B' + i, type: 'beam', section: 'B', i: `n${i}2`, j: `n${(i + 1) % 4}2` }]),
  walls: C.map((c, i) => ({ id: 'W' + i, kind: 'aac', t: 0.1, path: [c, C[(i + 1) % 4]], bottom: 0, top: 2.6 })), slabs: [], roofs: [], finishes: [{ id: 'F1', kind: 'wall', wall: 'W0', side: 'R', spec: 'ฉาบเรียบทาสี' }, { id: 'F2', kind: 'wall', wall: 'W0', side: 'L', spec: 'กระเบื้อง 30x30' }],
  opening_types: { W1: { kind: 'window', w: 1, h: 1.2, sill: 0.9 } }, openings: [{ id: 'O1', wall: 'W0', type: 'W1', at: 2 }] });
const run = (m, S) => K.apply(m, Object.assign({ skin: { mat: 'body' }, ids: {}, items: [{ m: 'x', box: [0, 0, 0, 1, 1, 1] }] }, S)), m = mk(), keep = JSON.stringify(m), S = run(m), sk = S.items.filter(t => t.poly);
check('ไม่แก้โมเดล', JSON.stringify(m) === keep); check('ของตกแต่งเดิมยังอยู่', S.items[0].box && sk.length > 0);
check('ซ่อนชิ้นที่รวมแล้ว', ['W0', 'C0', 'P0', 'B0', 'F1'].every(k => S.ids[k] === null) && S.ids.F2 === undefined, S.ids);
check('ไม่มีสกินไม่ทำอะไร', K.apply(m, { ids: { a: 1 } }).items === undefined);
const at = (ax, v) => (n, q) => Math.abs(n[ax]) > 0.99 && q.every(p => Math.abs(p[ax] - v) < 1e-3);
check('หน้านอกเสาเรียบถึงดิน ไม่เห็นตอม่อกว้าง', near(area(sk, at(1, -0.11)), 2 * 0.22 * 3.04, 0.01) && Math.min(...sk.flatMap(t => t.poly.map(p => p[1]))) > -0.1101, area(sk, at(1, -0.11)));
check('ช่องหน้าต่างมีขอบสี่ด้าน', near(area(sk, (n, q) => n[2] > 0.99 && q.every(p => near(p[2], 0.9, 2e-3))), 0.12, 0.004) && near(area(sk, (n, q) => n[2] < -0.99 && q.every(p => near(p[2], 2.1, 2e-3))), 0.12, 0.004));
check('หน้าหันออกจากเนื้อ', near(area(sk, at(0, 4.06)), area(sk, (n, q) => n[0] > 0.99 && q.every(p => near(p[0], 4.06, 1e-3))), 1e-6));
const m2 = mk(); m2.openings[0].at = 1; m2.openings.push({ id: 'O2', wall: 'W2', type: 'W1', at: 2 }); const s2 = run(m2).items.filter(t => t.poly), win = n => (k, q) => k[1] * n > 0.99 && q.every(p => Math.abs(p[1] - (n < 0 ? -0.06 : 3.06)) < 2e-3);
check('ย้าย/เพิ่มหน้าต่าง ผิวตามทันที', near(area(sk, win(1)) - area(s2, win(1)), 1.2, 0.01) && near(area(sk, win(-1)), area(s2, win(-1)), 0.01) && sk.some((t, i) => JSON.stringify(t) !== JSON.stringify(s2[i])));
// ยอดผนังตามหลังคา
const m3 = { nodes: [], sections: [], members: [], slabs: [], finishes: [], openings: [], opening_types: {}, roofs: [{ eave: 3, planes: [{ kind: 'cover', pts: [[-1, -1, 3], [5, -1, 3], [5, 5, 6], [-1, 5, 6]] }] }], walls: [{ id: 'G', kind: 'aac', t: 0.1, path: [[0, 0], [0, 4]], bottom: 2, top: 3.5, top_to: 'roof' }] };
const s3 = K.apply(m3, { skin: { mat: 'body', drop: 0.1 }, ids: {} }).items, top = Math.max(...s3.flatMap(t => t.poly.map(p => p[2]))), A3 = area(s3, n => n[0] > 0.99);
check('ยอดผนังเอียงตามหลังคา', near(top, 3 + 5.01 * 0.5 - 0.1, 0.02) && near(A3, 4.02 * (1.4 + 3.4) / 2, 0.03), [top, A3]);
m3.walls[0].kind = 'other'; const s4 = K.apply(m3, { skin: { mat: 'body' }, ids: { G: 'red' } }); check('แผงที่มีวัสดุเองใช้วัสดุนั้น', s4.items.length > 0 && s4.items.every(t => t.m === 'red') && s4.ids.G === null);
// อาคารเอียงแกน 30° ได้พื้นที่เท่าอาคารตรง
const r = Math.PI / 6, rot = ([x, y]) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)], w4 = f => ({ walls: mk().walls.map(w => Object.assign({}, w, { path: w.path.map(f) })), openings: mk().openings, opening_types: mk().opening_types }), a = f => area(K.apply(w4(f), { skin: {} }).items, () => true);
check('อาคารวางเฉียง', near(a(p => p), a(rot), 0.05), [a(p => p), a(rot)]);
console.log(`test_wallskin: ผ่าน ${pass} ไม่ผ่าน ${fail}`); process.exit(fail ? 1 : 0);

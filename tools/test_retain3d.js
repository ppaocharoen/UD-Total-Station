// v8.25 (3 ธ.ค. 2569) 3D กำแพงกันดินแบบใหม่: ผนังสอบ t1→tw · ไม่มีปลายเท้า (L/pile) · เข็ม 2 แถวร่นหัวท้าย = edge (จำนวนตรง BOQ) · ท่อรูระบาย · หินกรอง
// ตรวจรูปทรงจาก BmViewer.retainGeo (ไม่ต้องใช้ three.js · ฉากจริงตรวจด้วยเบราว์เซอร์)
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..') + '/';
let pass = 0, fail = 0;
const check = (name, ok, msg) => { if (ok) pass++; else { fail++; console.log('FAIL', name, msg === undefined ? '' : JSON.stringify(msg)); } };
global.self = global; global.THREE = {};
require(R + 'lib/viewer3d.js'); const RK = require(R + 'lib/rebartk.js');
const V = self.BmViewer, near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const base = { id: 'RW', length: 9.5, H: 3, tb: 0.4, tw: 0.3, t1: 0.2, B1: 0.6, B2: 1.6, start: [2, 1], dir: '+X', soil: 'left', bottom: -1 };
// แบบยื่นเดิม: ผนังตรง tw · ปลายเท้า B1 คงเดิม
{ const g = V.retainGeo(Object.assign({}, base, { type: 'cant' }), 0);
  check('cant: ผนังตรง (t1 ไม่ใช้) + ปลายเท้าคงเดิม', g.t1 === 0.3 && g.B1 === 0.6 && g.piles.length === 0, g); }
// ชิดเขต: ไม่มีปลายเท้า · ผนังสอบ
{ const g = V.retainGeo(Object.assign({}, base, { type: 'L' }), 0);
  check('L: B1 = 0 แม้ข้อมูลมีค่า', g.B1 === 0, g.B1);
  check('L: ผิวด้านดิน = tw ที่หลังฐาน · t1 ที่ยอด · กลาง = เฉลี่ย', near(g.uS(-1 + 0.4), 0.3) && near(g.uS(-1 + 3), 0.2) && near(g.uS(-1 + 1.7), 0.25), [g.uS(-0.6), g.uS(2), g.uS(0.7)]);
  const area = (2.6 * (0.2 + 0.3) / 2 + 1.6 * 0.4) * 9.5;   // = ปริมาตรคอนกรีตใน takeoff (ผนังสอบ + ฐาน)
  check('L: ปริมาตร 3D = takeoff', near(area, 9.5 * ((g.H - g.tb) * (g.t1 + g.tw) / 2 + (g.B1 + g.B2) * g.tb)), area);
  const p = g.at(0.5, 2, 0); check('L: at(u,a) ดินอยู่ซ้ายของ +X = +Y', near(p[0], 4) && near(p[1], 1.5), p); }
// บนเข็ม: จำนวน = BOQ · ตามยาวร่น edge · ตามกว้าง edge / edge + s2
{ const w = Object.assign({}, base, { type: 'pile', piles: { type: 'I-26', length: 8, at: 1.5, rows: 2, edge: 0.3, s2: 1.0, size: 0.26 } });
  const g = V.retainGeo(w, 0), m = { retaining_walls: [w] };
  const boq = (RK.computePiles(m).find(r => r.key === 'pile_I-26_8') || {}).qty;
  check('pile: จำนวนเข็ม 3D = BOQ = 2 × (ปัดขึ้น(9.5/1.5)+1) = 16', g.piles.length === 16 && boq === 16, [g.piles.length, boq]);
  const us = [...new Set(g.piles.map(p => p[0].toFixed(3)))], as = g.piles.slice(0, g.na).map(p => p[1]);
  check('pile: แถวที่ edge 0.30 และ edge+s2 1.30', us.join() === '0.300,1.300', us);
  check('pile: ตามยาวต้นแรก/สุดท้ายร่น 0.30 · ระยะเท่ากัน ≤ @', near(as[0], 0.3) && near(as[as.length - 1], 9.2) && near(g.sa, 8.9 / 7) && g.sa <= 1.5, as);
  check('pile: ขนาดเข็มจาก size', g.pileW === 0.26, g.pileW);
  const g2 = V.retainGeo(Object.assign({}, w, { piles: Object.assign({}, w.piles, { size: undefined, type: 'I-0.18x0.18' }) }), 0);
  check('pile: ไม่มี size → อ่านจากชื่อ 0.18', near(g2.pileW, 0.18), g2.pileW); }
// ท่อรูระบาย: 2 แถวสลับ n1 + (n1−1) · ระดับจาก z
{ const g = V.retainGeo(Object.assign({}, base, { type: 'L', weep: { n: 7, s: 2, rows: 2, dia: '2"', z: [0.55, 1.55] } }), 0);
  const lo = g.weeps.filter(p => near(p[1], -0.45)), hi = g.weeps.filter(p => near(p[1], 0.55));
  check('weep: แถวล่าง 4 แถวบน 3 · สลับ s/2', lo.length === 4 && hi.length === 3 && near(hi[0][0] - lo[0][0], 1), g.weeps);
  check('weep: กึ่งกลางตามยาว off = (9.5 − 3×2)/2', near(lo[0][0], 1.75), lo[0]);
  check('weep: รัศมี 2" = 0.0254 ม.', near(g.weepR, 0.0254), g.weepR);
  const g1 = V.retainGeo(Object.assign({}, base, { weep: { n: 4, s: 2, rows: 1 } }), 0);
  check('weep: ไม่มี z → หลังฐาน + 0.15 · 1 แถว', g1.weeps.length === 4 && g1.weeps.every(p => near(p[1], -1 + 0.55)), g1.weeps); }
// v8.26 เหล็กเสริม 3D: จำนวนเส้นตรง BOQ (rebartk) · ส่วนต่อเส้นตามรูปตัด rcfig
{ const w = Object.assign({}, base, { type: 'pile', piles: { type: 'I-26', length: 8, at: 1.5, rows: 2, edge: 0.3, s2: 1.0, size: 0.26, dowel: [4, 12, 0.6] },
    rebar: { wall: [16, 0.2, 1.8], mid: [12, 0.2, 1.4], out: [12, 0.25], horiz: [12, 0.25], heel: [12, 0.2], base: [16, 0.2], temp: [12, 0.25] } });
  const r = V.retainBars(w, 0, 0.075), cnt = d => r.dm.filter(x => x === d).length;
  // base 48×3 + wall 48×3 = DB16 288 · heel 48 + mid 48 + out 39×2 + horiz 11 + temp 7 + เดือย 16×4 = DB12 256
  check('pile: เส้น DB16 = (ฐานล่าง 48 + ผนังด้านดิน 48) × 3 ช่วง', cnt(16) === 288, cnt(16));
  check('pile: เส้น DB12 = heel 48 + mid 48 + out 39×2 + นอน 11 + กันร้าว 7 + เดือย 64', cnt(12) === 256, cnt(12));
  const wl = r.main.filter((_, i) => r.dm[i] === 16).slice(144, 147);   // ผนังด้านดินเส้นแรก: ช่วงเอียง → ลงในฐาน → งอตามตะแกรงล่าง
  check('pile: เหล็กด้านดินช่วงล่างตัดที่หลังฐาน + 1.80 (ระดับ −1 + 0.4 + 1.8)', near(wl[0][0][2], 1.2) && near(wl[0][1][2], -0.6), wl[0]);
  check('pile: เหล็กด้านดินอยู่ใน (หุ้ม 2.5 ซม. จากผิวเอียง)', near(wl[0][1][1], 1 + 0.3 - 0.025 - 0.008) && wl[0][0][1] < wl[0][1][1], wl[0]);
  const all = r.main.flat().flat(); check('pile: ไม่มี NaN', all.every(Number.isFinite)); }
{ const w = Object.assign({}, base, { type: 'cant', rebar: { wall: [16, 0.15], base: [16, 0.2], heel: [12, 0.2], temp: [12, 0.25] } });
  const r = V.retainBars(w, 0, 0.075), n = d => r.dm.filter(x => x === d).length;
  // wall 64×2 + base 48×3 = DB16 272 · heel 48 + temp (ผนัง 11 + ฐาน 9×2) = DB12 77
  check('cant: DB16 = ผนัง 64×2 + ฐาน 48×3', n(16) === 272, n(16));
  check('cant: DB12 = heel 48 + กันร้าว ผนัง 11 + ฐานบน/ล่าง 9×2', n(12) === 77, n(12));
  const b0 = r.main[0]; check('cant: ตะแกรงล่างเริ่มที่ปลายเท้า −B1 + หุ้ม', near(b0[0][1], 1 - 0.6 + 0.075), b0); }
console.log(`test_retain3d: ผ่าน ${pass} · ไม่ผ่าน ${fail}`); process.exit(fail ? 1 : 0);

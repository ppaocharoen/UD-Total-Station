// ทดสอบแสงตามเวลา: ตำแหน่งดวงอาทิตย์ (เทียบค่าอ้างอิง) + แสงกระจายในห้องจำลอง (เทียบค่าที่รู้คำตอบ)
const S = require('../lib/sunpos.js'), { Vol, half } = require('../lib/lightvol.js');
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; }, near = (a, b, t) => Math.abs(a - b) <= t;
{ const p = S.position('2003-10-17', 12 + 30.5 / 60, { lat: 39.742476, lon: -105.1786, tz: -7 });   // ตัวอย่างในรายงาน NREL SPA (Reda & Andreas): az 194.34 · zenith 50.11
  ok(near(p.az, 194.34, 0.05) && near(p.alt, 39.89, 0.05), `ตำแหน่งดวงอาทิตย์ตรงตัวอย่าง NREL (az ${p.az.toFixed(2)} alt ${p.alt.toFixed(2)})`); }
{ const a = S.riseSet('2026-12-21'), b = S.riseSet('2026-06-21'); ok(near(a.rise, 6.58, 0.05) && near(a.set, 17.65, 0.05) && b.set - b.rise > a.set - a.rise + 1.8, `อุดรธานี 21 ธ.ค. ขึ้น ${a.rise.toFixed(2)} ตก ${a.set.toFixed(2)} · มิ.ย. กลางวันยาวกว่า`); }
{ const v = S.vector({ az: 90, alt: 0 }, 0), w = S.vector({ az: 8.4, alt: 0 }, 278.4); ok(near(v[0], 1, 1e-9) && near(w[0], 1, 1e-9), 'ทิศ: แกน Y = เหนือ → ตะวันออก = +X · ท12 (แกน Y ชี้ 278.4°) → ทิศเหนือ +8.4° = +X'); }
ok(['clear', 'partly', 'overcast'].every(w => { let p = -1; for (let a = 1; a <= 90; a += 5) { const i = S.illuminance(a, w), t = i.sky + i.dn * Math.sin(a * Math.PI / 180); if (t <= p) return false; p = t; } return true; }), 'ความสว่างพื้นราบเพิ่มตามมุมเงยทุกสภาพฟ้า');
ok([1e-5, 0.01, 0.5, 1, 3.3, 100].every(v => { const h = half(v), e = h >> 10, m = h & 1023, r = e ? (1 + m / 1024) * 2 ** (e - 15) : m * 2 ** -24; return near(r, v, v * 0.004 + 6e-8); }), 'แปลงเลขทศนิยม 16 บิตถูก');
const quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d], box = (x0, y0, z0, x1, y1, z1) => [quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]), quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]), quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]),
  quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]), quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]), quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0])].flat();
const mk = (parts, x = {}) => { const tri = new Float32Array(parts.flat()), n = tri.length / 9; return new Vol(Object.assign({ min: [-3, 0, -3], max: [7, 4.5, 8], gl: 0, tri, alb: new Float32Array(n).fill(0.5), lt: new Float32Array(n), budget: 60000 }, x)); };
const room = win => [box(0, 0, 0, 4, 0.2, 5), box(0, 3, 0, 4, 3.2, 5), box(0, 0, 0, 0.2, 3, 5), box(3.8, 0, 0, 4, 3, 5), box(0, 0, 4.8, 4, 3, 5)].concat(win ? [box(0, 0, 0, 1, 3, 0.2), box(3, 0, 0, 4, 3, 0.2), box(0, 0, 0, 4, 1, 0.2), box(0, 2.4, 0, 4, 3, 0.2)] : [box(0, 0, 0, 4, 3, 0.2)]);
const at = (v, r, p) => r.up[v.index(p)], q = { dir: [0, 1, 0], dn: 0, sky: 10, lamp: false };
{ const v = mk([]), r = v.solve(q); ok(near(at(v, r, [2, 1, 2]), 10, 0.05), `ที่โล่งใต้ฟ้า 10 klx อ่านได้ ${at(v, r, [2, 1, 2]).toFixed(2)}`); }
{ const v = mk(room(false)), r = v.solve(q); ok(at(v, r, [2, 1, 2.5]) === 0, 'ห้องปิดทึบ = มืดสนิท (ไม่มีแสงรั่วผ่านผนัง)'); }
{ const v = mk(room(true)), r = v.solve(q), near_ = at(v, r, [2, 1, 1]), deep = at(v, r, [2, 1, 4.2]);
  ok(near_ > 3 * deep && deep > 0.03 && deep < 0.5 && near_ < 5, `ห้องมีหน้าต่างด้านเดียว: ใกล้หน้าต่าง ${(near_ * 1000).toFixed(0)} ลักซ์ · ลึกสุด ${(deep * 1000).toFixed(0)} ลักซ์`);
  const s = v.solve({ dir: [0, 0.6, -0.8], dn: 80, sky: 10 }), away = v.solve({ dir: [0, 0.6, 0.8], dn: 80, sky: 10 });
  ok(at(v, s, [2, 1, 4.2]) > 2 * deep && at(v, away, [2, 1, 4.2]) < at(v, s, [2, 1, 4.2]), 'แดดส่องเข้าหน้าต่าง → ห้องสว่างขึ้นจากแสงสะท้อน มากกว่าแดดอยู่หลังบ้าน');
  const n1 = v.solve({ dir: [0, -0.5, 0.8], dn: 0, sky: 0.0002 }); ok(at(v, n1, [2, 1, 2.5]) < 0.001, 'กลางคืนไม่เปิดไฟ = มืด'); }
{ const v = mk(room(true), { lamps: [{ p: [2, 2.9, 2.5], lm: 1800 }] }), r = v.solve({ dir: [0, -1, 0], dn: 0, sky: 0, lamp: true }), E = at(v, r, [2, 0.85, 2.5]) * 1000, d = 2.9 - 0.85;   // แสงตรง = lm/(π d²)
  ok(E > 1800 / Math.PI / d / d * 0.7 && E < 1800 / Math.PI / d / d * 2, `โคม 1,800 lm ใต้โคม 2 ม. ${E.toFixed(0)} ลักซ์ (แสงตรงอย่างเดียว ${(1800 / Math.PI / d / d).toFixed(0)})`); }
{ const parts = room(true), glass = box(1, 1, 0.05, 3, 2.4, 0.15), tri = new Float32Array(parts.concat([glass]).flat()), k = tri.length / 9, lt = new Float32Array(k); lt.fill(0.8, k - 12);
  const a = mk(parts).solve(q), v = mk([], { tri, alb: new Float32Array(k).fill(0.5), lt }), b = v.solve(q), x = at(v, a, [2, 1, 2]), y = at(v, b, [2, 1, 2]); ok(y < x && y > 0.6 * x, `ใส่กระจก แสงลดเหลือ ${(y / x * 100).toFixed(0)}% ของช่องเปล่า`); }
console.log(bad ? `ไม่ผ่าน ${bad}` : 'ผ่านทั้งหมด'); process.exit(bad ? 1 : 0);

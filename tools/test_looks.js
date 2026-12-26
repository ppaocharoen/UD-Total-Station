/* หน้าตาที่กำหนดในโมเดล (drawing.looks) ↔ คลังวัสดุ และรูปทรงสุขภัณฑ์ (v9.3) — node tools/test_looks.js */
'use strict';
const fs = require('fs'), path = require('path'), M = require('../lib/matlib.js');
const model = JSON.parse(fs.readFileSync(path.join(__dirname, '../examples/t12/t12.bm.json'), 'utf8'));
let bad = 0; const ok = (c, t) => { console.log((c ? 'PASS ' : 'FAIL ') + t); if (!c) bad++; };
const old = JSON.parse(JSON.stringify(model)); delete old.drawing.looks;
const L = model.drawing.looks, types = new Set(M.pieces(model).map(f => f.type));
const specs = new Set(model.finishes.map(f => M.normText(f.spec)));

ok(L.every(e => e.type ? types.has(e.type) : specs.has(M.normText(e.spec))), 'ทุกรายการใน drawing.looks ตรงกับของในโมเดล');
const src = fs.readFileSync(path.join(__dirname, '../lib/fixmesh.js'), 'utf8');
ok(L.filter(e => e.look.shape).every(e => new RegExp('\\b' + e.look.shape + '\\s*:').test(src)), 'ทุกรูปทรงมีใน lib/fixmesh.js');

// คลังเก่า (หน้าตาก่อนกำหนด) → โมเดลมาก่อน และแจ้งว่าคลังไม่ตรง
const lib = M.fromDrawing(old, []).fresh.map((g, i) => Object.assign({}, g.mat, { id: 'm' + i }));
const r = M.fromDrawing(model, lib);
ok(r.fresh.length === 0, 'จับคู่กับคลังเดิมได้ครบ ไม่มีวัสดุซ้ำ');
ok(r.stale.length > 0 && r.stale.every(g => g.ids.length), `คลังไม่ตรงแบบ ${r.stale.length} รายการ`);
const floor = L.find(e => e.look.pat === 'granito' && specs.has(M.normText(e.spec))), ff = model.finishes.find(f => M.normText(f.spec) === M.normText(floor.spec));
ok(r.looks[ff.id] && r.looks[ff.id].color === floor.look.color, 'พื้นใช้สีของโมเดล ไม่ใช่ของคลัง');

// อัปเดตคลังตามที่เสนอ → ตรงกันหมด
const lib2 = lib.map(m => { const g = r.stale.find(x => x.id === m.id); return g ? Object.assign({}, m, { look: g.look }) : m; });
const r2 = M.fromDrawing(model, lib2);
ok(r2.stale.length === 0 && r2.fresh.length === 0, 'อัปเดตแล้วคลังตรงกับแบบ');
ok(M.fromDrawing(old, lib).stale.length === 0, 'โมเดลที่ไม่กำหนดหน้าตา ใช้ของคลังตามเดิม');
console.log(bad ? `ไม่ผ่าน ${bad}` : 'ผ่านทั้งหมด'); process.exit(bad ? 1 : 0);

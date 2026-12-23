// ทดสอบราคาวัสดุ (lib/matcost.js) และกติกาซิงก์โครงการ (lib/projsync.js)
const assert = require('assert'), M = require('../lib/matcost.js'), P = require('../lib/projsync.js');
const near = (a, b) => assert(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
near(M.itemCost({ price: 107, vat: true, per: 2, use: 3 }), 150);
near(M.itemCost({ price: 100, vat: false, per: 2, use: 3 }), 150);
near(M.itemCost({ price: '1,000', per: '', use: 1 }), 1000);   // ไม่กรอกปริมาณต่อหน่วยขาย = 1
const a = { id: 'a', items: [{ price: 10, per: 1, use: 11 }], labor: 76 }, b = { id: 'b', range: [200, 100] };
assert.deepStrictEqual([M.calc(a).mat, M.calc(a).labor, M.calc(a).lo, M.calc(a).hi], [110, 76, 186, 186]);
assert.deepStrictEqual([M.calc(b).lo, M.calc(b).hi, M.calc(b).range], [100, 200, true]);
// ราคาวัสดุที่เลือก → แถว BOQ
const mats = { t: { id: 't', name: 'กระเบื้อง', cls: 'roof', spec: 'หลังคา ก' }, w: { id: 'w', name: 'หน้าต่าง', cls: 'item', spec: 'หน้าต่าง ก' } }, sw = m => [{ id: 'x', mat: m }];
const costs = { t: Object.assign({ unit: 'ตร.ม.' }, a), w: Object.assign({ unit: 'ชุด' }, b) };
const B = M.binds([{ key: 'cover', name: 'หลังคา ก', unit: 'ตร.ม.', mat_swap: sw('t') }, { key: 'insulation', name: 'ฉนวน', unit: 'ตร.ม.', mat_swap: sw('t') }, { key: 'o', name: 'หลังคา ก', unit: 'ตร.ม.' }, { key: 'open~w', name: 'หน้าต่าง ก (W1)', unit: 'ชุด', mat_swap: sw('w') }], mats, costs);
assert.deepStrictEqual(Object.keys(B), ['cover']);   // แถวตาม/แถวที่ไม่ได้เปลี่ยน/ช่วงราคา ไม่ผูก
assert.deepStrictEqual([B.cover.mat.price, B.cover.lab.price], [110, 76]);
assert.deepStrictEqual(Object.keys(M.binds([{ key: 'cover', name: 'หลังคา ก', unit: 'แผ่น', mat_swap: sw('t') }], mats, costs)), []);   // หน่วยไม่ตรง
assert.deepStrictEqual(M.merge(B, { cover: { lab: { kind: 'none' } } }).cover, { mat: B.cover.mat, lab: { kind: 'none' } });   // ผูกเองในแถวมาก่อน ทีละฝั่ง
const act = (l, r, s) => { const x = v => v === undefined ? {} : { p: v }; return P.plan(x(l), x(r), x(s))[0].act; };
assert.strictEqual(act(5, undefined, undefined), 'up');
assert.strictEqual(act(5, undefined, 5), 'delLocal');        // ลบจากเครื่องอื่น
assert.strictEqual(act(6, undefined, 5), 'up');              // ลบจากเครื่องอื่น แต่เครื่องนี้แก้ต่อ → เก็บไว้
assert.strictEqual(act(undefined, 5, undefined), 'down');
assert.strictEqual(act(undefined, 5, 5), 'delRemote');       // ลบในเครื่องนี้
assert.strictEqual(act(undefined, 6, 5), 'down');
assert.strictEqual(act(5, 5, undefined), 'same');
assert.strictEqual(act(6, 5, 5), 'up');
assert.strictEqual(act(5, 6, 5), 'down');
assert.strictEqual(act(7, 6, 5), 'keepLocal');
assert.strictEqual(act(6, 7, 5), 'keepRemote');
console.log('test_matcost: ผ่านทั้งหมด');

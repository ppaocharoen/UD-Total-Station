// ทดสอบเทียบวัสดุ (lib/matcmp.js) และกติกาซิงก์โครงการ (lib/projsync.js)
const assert = require('assert'), M = require('../lib/matcmp.js'), P = require('../lib/projsync.js');
const near = (a, b) => assert(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
near(M.itemCost({ price: 107, vat: true, per: 2, use: 3 }), 150);
near(M.itemCost({ price: 100, vat: false, per: 2, use: 3 }), 150);
near(M.itemCost({ price: '1,000', per: '', use: 1 }), 1000);   // ไม่กรอกปริมาณต่อหน่วยขาย = 1
const a = { id: 'a', items: [{ price: 10, per: 1, use: 11 }], labor: 76 }, b = { id: 'b', range: [200, 100] };
assert.deepStrictEqual([M.calc(a).mat, M.calc(a).labor, M.calc(a).lo, M.calc(a).hi], [110, 76, 186, 186]);
assert.deepStrictEqual([M.calc(b).lo, M.calc(b).hi, M.calc(b).range], [100, 200, true]);
assert.deepStrictEqual(M.total({ groups: [{ pick: 'a', qty: 2, opts: [a] }, { pick: 'b', qty: 1, opts: [b] }, { pick: '', qty: 5, opts: [a] }, { pick: 'a', opts: [a] }] }), { lo: 472, hi: 572, n: 2, wait: 2 });
assert.deepStrictEqual(M.total(null), { lo: 0, hi: 0, n: 0, wait: 0 });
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
console.log('test_matcmp: ผ่านทั้งหมด');

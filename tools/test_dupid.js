// v10.27 (29 ธ.ค. 2569) รหัสซ้ำข้ามหมวด: แตะบันได ST-1 แล้วขึ้นถังบำบัด ST-1 → ชิ้นงานระบบใช้กุญแจ <รหัส>~sys แยกจากชิ้นอาคาร
const fs = require('fs'), path = require('path'), vm = require('vm'), R = path.join(__dirname, '..') + '/';
let pass = 0, fail = 0;
const check = (name, ok, msg) => { if (ok) pass++; else { fail++; console.log('FAIL', name, msg === undefined ? '' : JSON.stringify(msg)); } };
global.self = global; global.THREE = {}; require(R + 'lib/viewer3d.js');
const m = { stairs: [{ id: 'ST-1', flights: [] }], walls: [{ id: 'P-01' }, { id: 'P-02' }], slabs: [{ id: 'S-01' }],
  mep: { plumbing: { equipment: [{ id: 'ST-1', kind: 'septic_tank' }], pipes: [{ id: 'CW-1' }] }, electrical: { points: [{ id: 'P-01' }, { id: 'S-01' }, { id: 'L-1' }] } } };
check('หารหัสซ้ำข้ามหมวด', [...self.BmViewer.dupIds(m)].sort().join() === 'P-01,S-01,ST-1', [...self.BmViewer.dupIds(m)]);
const t12 = JSON.parse(fs.readFileSync(R + 'examples/t12/t12.bm.json', 'utf8'));
check('ท12: W-F1 ผนังกับท่อ', [...self.BmViewer.dupIds(t12)].join() === 'W-F1');
// ส่วนข้อมูลชิ้นใน boq/app.js (ตัดมาเฉพาะช่วงที่ไม่ใช้หน้าเว็บ)
const src = fs.readFileSync(R + 'boq/app.js', 'utf8'), cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
const ctx = { S: { model: m }, BmViewer: self.BmViewer }; vm.createContext(ctx);
vm.runInContext(cut('const SYS_ROW', 'function rebarTxt') + cut('function elemQty', '// ---------------------------------------------------------------- ตำแหน่งตามกริด') + ';this.X={elemIndex,elemQty,rowIds,taskIds}', ctx);
const row = (key, id) => ({ key, name: key, unit: '', total: 10, warns: [], by_src: { [id]: 2 }, from: [id] });
ctx.S.priced = [row('conc_C_stair', 'ST-1'), row('eq_septic_tank', 'ST-1'), row('excav_deep_septic', 'ST-1'), row('wall_aac', 'P-01'), row('pt_PO', 'P-01'), row('wall_aac', 'P-02')];
const ix = ctx.X.elemIndex(), q = k => ctx.X.elemQty(k).rows.map(r => r.key).join();
check('บันไดกับถังแยกกัน', ix['ST-1'].set === 'stairs' && ix['ST-1~sys'].set === 'equipment');
check('ผนังกับเต้ารับแยกกัน', ix['P-01'].set === 'walls' && ix['P-01~sys'].set === 'points' && !ix['P-02~sys']);
check('ปริมาณบันได', q('ST-1') === 'conc_C_stair', q('ST-1')); check('ปริมาณถัง', q('ST-1~sys') === 'eq_septic_tank,excav_deep_septic', q('ST-1~sys'));
check('ปริมาณผนัง/เต้ารับ', q('P-01') === 'wall_aac' && q('P-01~sys') === 'pt_PO' && q('P-02') === 'wall_aac');
check('ไฮไลต์ตามแถว', ctx.X.rowIds(ctx.S.priced[4]).join() === 'P-01~sys' && ctx.X.rowIds(ctx.S.priced[3]).join() === 'P-01');
check('ไฮไลต์ตามงาน', ctx.X.taskIds({ id: 'mep_fix', from: ['S-01', 'L-1'] }).join() === 'S-01~sys,L-1' && ctx.X.taskIds({ id: 'lift:GB', from: ['S-01'] }).join() === 'S-01');
console.log(`${pass} ผ่าน ${fail} ไม่ผ่าน`); process.exit(fail ? 1 : 0);

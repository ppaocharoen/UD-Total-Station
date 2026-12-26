// อาคารที่สร้างในเว็บเทียบกับผล SAP2000 v23.3.1 จริง (ไฟล์ใน tools/sapbuilt/): อาคาร 2 ชั้น คสล. และอาคารเดียวกันแบบหลังคาโครงถักเหล็ก
// M3 ไม่เทียบค่าสูงสุด เพราะ SAP อ่านแรงเป็นระยะ ส่วนเว็บหาจุดสูงสุดจริง · แรงรองรับเทียบทุกกรณีน้ำหนัก แรงในชิ้นเทียบค่ามากสุด/น้อยสุดทุกชุดผสม
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const O = require('../lib/frameout.js'), { read } = require('./s2k_read.js'), dir = path.join(__dirname, 'sapbuilt');
let pass = 0, fail = 0; const check = (n, ok, m) => { if (ok) pass++; else { fail++; console.log('FAIL', n, m === undefined ? '' : JSON.stringify(m).slice(0, 400)); } };
for (const [name, tR, tF, members] of [['web2f_r1', 0.02, 0.02, 88], ['web2f_sr1', 0.03, 0.12, 186]]) {
  const S = JSON.parse(fs.readFileSync(path.join(dir, name + '.sap.json'), 'utf8')), R = O.run(read(zlib.gunzipSync(fs.readFileSync(path.join(dir, name + '.s2k.gz'))).toString('utf8')));
  check(name + ' คำนวณได้', R.ok, R.err); if (!R.ok) continue;
  let n = 0, far = [0]; for (const j in S.reactions) for (const c in S.reactions[j]) R.react(j, c).forEach((v, i) => { const d = Math.abs(v - S.reactions[j][c][i]); n++; if (!(d <= far[0])) far = [d, j, c, i, v, S.reactions[j][c][i]]; });
  check(`${name} แรงรองรับ`, n > 1000 && far[0] <= tR, [n, far]);
  let k = 0, top = [0]; for (const id in S.members) { const E = R.env(id); ['P', 'V2', 'V3', 'T', 'M2'].forEach((q, i) => ['max', 'min'].forEach((e, l) => { const d = Math.abs(E[q][e] - S.members[id][i][l]); k++; if (!(d <= top[0])) top = [d, id, q, e, E[q][e], S.members[id][i][l]]; })); }
  check(`${name} แรงในชิ้น`, k === members * 10 && top[0] <= tF, [k, top]); check(`${name} ชุดผสมครบ`, JSON.stringify(R.names) === JSON.stringify(S.combos), [R.names.length, S.combos.length]);
}
console.log(`sapbuilt: ผ่าน ${pass} · ไม่ผ่าน ${fail}`); process.exit(fail ? 1 : 0);

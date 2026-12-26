#!/usr/bin/env node
/* หมายเหตุบนจอไม่มีบันทึกภายใน และค่าตัวเลขในหมายเหตุไม่หาย (cleanNote ใน boq/app.js) */
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(R, 'boq/app.js'), 'utf8').match(/function cleanNote[\s\S]*?\n}\n/)[0];
const cleanNote = new Function(src + 'return cleanNote;')();
let bad = 0; const chk = (ok, m) => { if (!ok) { bad++; console.log('FAIL ' + m); } };
const eq = (a, b) => chk(cleanNote(a) === b, `${a} → ${cleanNote(a)} (ควรเป็น ${b})`);
eq('สีน้ำมัน 2 เที่ยว (เลือกโดย Earth 18 ต.ค. 2569); ค่าแรง ว480', 'สีน้ำมัน 2 เที่ยว; ค่าแรง ว480');
eq('ใช้สีภายใน — Earth 22 พ.ย. 2569', 'ใช้สีภายใน');
eq('อะเสบน (+3.497) · Earth 11 ธ.ค. 2569: เลื่อนตามอะเส', 'อะเสบน (+3.497) · เลื่อนตามอะเส');
eq('หลัง +3.40 (Earth 5 พ.ย. — เดิมหลังเสมอหัวเสา)', 'หลัง +3.40 (เดิมหลังเสมอหัวเสา)');
eq('ไม่มีบันทึกภายใน ( +0.20 )  คงเดิม', 'ไม่มีบันทึกภายใน ( +0.20 )  คงเดิม');
eq(null, ''); eq(undefined, '');
const seen = new Set(), walk = o => { if (typeof o === 'string') seen.add(o); else if (o && typeof o === 'object') Object.values(o).forEach(walk); };
['examples/t12/t12.bm.json', 'tools/price_map.json'].forEach(f => walk(JSON.parse(fs.readFileSync(path.join(R, f), 'utf8'))));
let n = 0; for (const s of seen) if (/Earth|[Cc]laude/.test(s)) {
  n++; const y = cleanNote(s); chk(!/Earth|[Cc]laude/.test(y), 'ยังเหลือชื่อ: ' + y.slice(0, 80));
  const dec = t => (t.match(/[+−-]?\d+\.\d+/g) || []).join(); chk(dec(s) === dec(y), 'ค่าทศนิยมหาย: ' + s.slice(0, 80));
}
console.log(`หมายเหตุ ${n} ข้อความ · ไม่ผ่าน ${bad}`); process.exit(bad ? 1 : 0);

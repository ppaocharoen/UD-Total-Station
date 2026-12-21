// ทดสอบ lib/qsheet.js — รายการคำนวณปริมาณงาน (ก้อน 2 · 22 ธ.ค. 2569)
//  1) ทุกแถวที่วัดขนาด: ทุกชิ้นอยู่ในกลุ่มเดียว · ทุกบรรทัดคำนวณซ้ำได้เท่าค่า · รวม × เผื่อ = ปริมาณ ปร.4
//  2) ชีต Excel (ต้องมี exceljs: npm i exceljs หรือ EXCELJS=/path): คำนวณทุกสูตรในชีตใหม่ (ตัวคำนวณในไฟล์นี้ ไม่ใช้ค่าที่เก็บไว้) = ปริมาณ ปร.4
//  3) งานนับจำนวนแยกตามห้อง: ผลรวมทุกห้อง = จำนวน ปร.4
//  ท12 ใช้ปริมาณที่บันทึกในโมเดล (= golden) · อาคารตัวอย่างเดิมถอดใหม่ด้วย tools/takeoff.py (ปริมาณที่บันทึกไว้เป็นรุ่นก่อน)
const fs = require('fs'), path = require('path'), cp = require('child_process');
const Q = require('../lib/qcalc.js'), QS = require('../lib/qsheet.js');
let ExcelJS = null; try { ExcelJS = require(process.env.EXCELJS || 'exceljs'); } catch (e) { /* ข้ามข้อ 2 */ }
const ROOT = path.join(__dirname, '..');
let fail = 0, pass = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL ' + msg); } };

function model(rel, fresh) {
  const f = path.join(ROOT, rel), m = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (fresh) {
    const py = 'import json,sys;sys.path.insert(0,sys.argv[1]);import takeoff;m=json.load(open(sys.argv[2],encoding="utf-8"));' +
      'it,_,_=takeoff.run(m,((m.get("quantities") or {}).get("settings")) or None);print(json.dumps(it,ensure_ascii=False))';
    m.quantities = Object.assign({}, m.quantities, { items: JSON.parse(cp.execFileSync('python3', ['-c', py, path.join(ROOT, 'tools'), f], { maxBuffer: 1 << 28 }).toString()) });
  }
  return m;
}

/** ตัวคำนวณสูตร Excel ที่ชีตใช้: ตัวเลข + − × ÷ ( ) ช่อง SUM SUMIF ROUND ROUNDUP PI */
function evaluator(ws) {
  const memo = {};
  const get = ref => {
    if (ref in memo) return memo[ref];
    const c = ws.getCell(ref), v = c.value;
    let out = v && typeof v === 'object' && 'formula' in v ? calc(v.formula) : v;
    return (memo[ref] = out);
  };
  const range = (a, b) => {
    const [, ca, ra] = /^([A-Z]+)(\d+)$/.exec(a), [, cb, rb] = /^([A-Z]+)(\d+)$/.exec(b), out = [];
    for (let r = +ra; r <= +rb; r++) for (let c = ca.charCodeAt(0); c <= cb.charCodeAt(0); c++) out.push(String.fromCharCode(c) + r);
    return out;
  };
  function calc(f) {
    let i = 0;
    const peek = () => f[i], eat = s => { if (f.startsWith(s, i)) { i += s.length; return true; } return false; };
    const args = () => { const a = []; if (eat(')')) return a; do a.push(arg()); while (eat(',')); if (!eat(')')) throw new Error('ขาด ) ใน ' + f); return a; };
    const arg = () => {
      const m = /^([A-Z]+\d+):([A-Z]+\d+)/.exec(f.slice(i)); if (m) { i += m[0].length; return { range: range(m[1], m[2]) }; }
      const s = /^"([^"]*)"/.exec(f.slice(i)); if (s) { i += s[0].length; return { str: s[1] }; }
      return add();
    };
    const num = () => {
      if (eat('-')) return -num();
      if (eat('(')) { const v = add(); if (!eat(')')) throw new Error('ขาด ) ใน ' + f); return v; }
      const fn = /^([A-Z]+)\(/.exec(f.slice(i));
      if (fn) {
        i += fn[0].length; const a = args(), nv = x => typeof x === 'number' ? x : x.range ? x.range.map(get) : x;
        if (fn[1] === 'SUM') return a.map(nv).flat().reduce((s, x) => s + (+x || 0), 0);
        if (fn[1] === 'SUMIF') { const r = a[0].range, c = a[1].str, v = a[2].range; return r.reduce((s, ref, k) => s + (String(get(ref)) === c ? (+get(v[k]) || 0) : 0), 0); }
        if (fn[1] === 'ROUND') { const p = Math.pow(10, a[1]); return Math.round(a[0] * p + Math.sign(a[0]) * 1e-9) / p; }
        if (fn[1] === 'ROUNDUP') { const p = Math.pow(10, a[1]); return Math.ceil(a[0] * p - 1e-9) / p; }
        if (fn[1] === 'PI') return Math.PI;
        throw new Error('ไม่รู้จักฟังก์ชัน ' + fn[1]);
      }
      const c = /^[A-Z]+\d+/.exec(f.slice(i)); if (c) { i += c[0].length; return +get(c[0]) || 0; }
      const n = /^[0-9.]+/.exec(f.slice(i)); if (!n) throw new Error('สูตรผิดรูปแบบที่ ' + i + ': ' + f); i += n[0].length; return +n[0];
    };
    const mul = () => { let v = num(); for (;;) { if (eat('*')) v *= num(); else if (eat('/')) v /= num(); else return v; } };
    const add = () => { let v = mul(); for (;;) { if (peek() === '+') { i++; v += mul(); } else if (peek() === '-') { i++; v -= mul(); } else return v; } };
    const v = add(); if (i !== f.length) throw new Error('สูตรเหลือ: ' + f.slice(i)); return v;
  }
  return { get, calc };
}

async function check(rel, fresh) {
  const m = model(rel, fresh), items = m.quantities.items, TK = QS.build(m, items);
  const measured = items.filter(r => !Q.COUNT_UNITS.includes(r.unit));
  ok(TK.rows.length + TK.skipped.length === measured.length, `${rel}: แถววัดขนาดครบ ${TK.rows.length}/${measured.length}`);
  ok(!TK.skipped.length, `${rel}: ไม่มีแถวที่ไม่มีสูตร (${TK.skipped.map(r => r.key)})`);
  let nline = 0, nlegacy = 0;
  TK.rows.forEach(x => {
    const it = items.find(r => r.key === x.key), ids = x.groups.flatMap(g => g.ids);
    ok(x.ok, `${rel} ${x.key}: รวม × เผื่อ ${x.qty} = ปร.4 ${x.boq}`);
    const want = (it.calc_sum || []).length && !Object.keys(it.calc || {}).length ? 0 : Object.keys(it.by_src || {}).length;   // ลวดผูกเหล็ก: ทั้งแถว ไม่แยกชิ้น
    ok(ids.length === new Set(ids).size && ids.length === want, `${rel} ${x.key}: ทุกชิ้นอยู่ในกลุ่มเดียว ${ids.length}/${Object.keys(it.by_src || {}).length}`);
    x.groups.forEach(g => {
      const want = g.ids.reduce((a, id) => a + (it.by_src[id] || 0), 0), got = g.lines.filter(l => l.unit === x.unit).reduce((a, l) => a + l.v, 0);
      ok(Math.abs(want - got) <= Math.max(0.005, 4e-4 * want), `${rel} ${x.key} ${g.name}: กลุ่มได้ ${got.toFixed(4)} ชิ้นรวม ${want.toFixed(4)}`);
      g.lines.forEach(l => {
        nline++; if (/ระบุในโมเดล/.test(l.label)) nlegacy++;
        const t = Q.line(l.label, l.expr, l.v, l.unit), p = Q.split(t);
        ok(/^[0-9.+\-*/()A-Z,]*$/.test(Q.xl(p.expr)) && Math.abs(Q.value(p.expr) - l.v) <= 1e-6 * Math.max(1, l.v), `${rel} ${x.key}: บรรทัดคำนวณซ้ำได้ ${t}`);
        ok(!/[A-Za-z]/.test(p.expr), `${rel} ${x.key}: นิพจน์ไม่มีอักษรอังกฤษ ${p.expr}`);
      });
    });
  });
  // กลุ่มตามชื่อ (Earth ตกลง): B1 = หน้าตัด × (ผลรวมยาวสุทธิทุกท่อน) บรรทัดเดียว
  if (rel.includes('t12')) {
    const c = TK.rows.find(x => x.key === 'conc_C'), b1 = c.groups.find(g => g.name === 'B1 คานคอดิน');
    ok(b1 && b1.lines.length === 1 && /^0\.2 × \(0\.4 − พื้น 0\.12\) × ยาวสุทธิ \(1\.85 \+ 2\.05 \+/.test(b1.lines[0].expr) && b1.ids.length === 34, 'ท12 คอนกรีต B1 = 0.2 × (0.4 − พื้น 0.12) × ยาวสุทธิ (ผลรวม 34 ท่อน) บรรทัดเดียว');
    const f1 = c.groups.find(g => g.name === 'F1 ฐานราก');
    ok(f1 && f1.lines.length === 1 && f1.lines[0].expr === '8 ชิ้น × 1.2 × 1.2 × หนา 0.25', 'ท12 คอนกรีต F1 = 8 ชิ้น × 1.2 × 1.2 × หนา 0.25');
    const l = TK.rows.find(x => x.key === 'lintel'), st = l.groups.find(g => /^เสาเอ็น 0\.10×0\.10/.test(g.name));
    ok(st && st.lines.every(x => /^(\d+ ชิ้น × )?ยาว [0-9.]+$/.test(x.expr)), 'ท12 เสาเอ็น/ทับหลัง แยกตามชนิดและความยาว (จำนวน × ยาว)');
    // ผูกผังอ้างอิง REF.01–04 (ก้อน 3 · Earth 22 ธ.ค. 2569): รหัสชิ้นบอกเลขแผ่น
    const grp = (key, re) => (TK.rows.find(x => x.key === key) || { groups: [] }).groups.filter(g => g.ids.some(id => re.test(id)));
    const allg = TK.rows.flatMap(x => x.groups), refOf = id => allg.find(g => g.ids.includes(id));
    ok(['GB-01', 'F2-1A', 'PD-1A', 'C-1A', 'S-WCM', 'W-G1', 'RL-B3', 'WF-K-R-L'].every(id => refOf(id) && refOf(id).refs.length) &&
       refOf('GB-01').refs.join() === 'REF.02' && refOf('F2-1A').refs.includes('REF.01') && refOf('S-WCM').refs.includes('REF.03') && refOf('RL-B3').refs.join() === 'REF.04',
       'ท12 กลุ่มที่มีชิ้นในผังอ้างอิงบอกเลขแผ่น (คาน REF.02 · ฐาน/เสา REF.01 · พื้น REF.03 · ผนัง/ระแนง REF.04)');
    const wf = k => (TK.rows.find(x => x.key.startsWith(k)) || { groups: [] }).groups.find(g => g.ids.includes('W-F1'));
    ok(wf('wall_brick_mon') && wf('wall_brick_mon').name === 'ผนัง W-F1' && wf('wall_brick_mon').refs.join() === 'REF.04' && wf('pipe_waste') && wf('pipe_waste').name === 'ท่อ W-F1' && !wf('pipe_waste').refs.length,
       'ท12 รหัสซ้ำ ผนัง W-F1 / ท่อน้ำทิ้ง W-F1: แถวผนังชื่อผนัง (ผัง REF.04) · แถวท่อชื่อท่อ ไม่ชี้ผัง');
    ok(!refOf('S-ST1B') || !refOf('S-ST1B').refs.length, 'ท12 งานถังบำบัดไม่ชี้ผังอ้างอิง');
    ok(QS.refTxt({ refs: ['REF.02'] }) === ' (ผัง REF.02)' && QS.refTxt({ refs: [] }) === '', 'ข้อความเลขแผ่น');
    ok(!nlegacy, `ท12 ไม่มีบรรทัด "ปริมาณที่ระบุในโมเดล" (${nlegacy})`);
  }
  // งานนับจำนวนแยกตามห้อง
  TK.counts.forEach(x => { const s = Object.values(x.by).reduce((a, v) => a + v, 0) + x.all; ok(Math.abs(s - x.qty) < 1e-9 && Object.keys(x.by).every(k => QS.ROOMS.includes(k)), `${rel} นับจำนวน ${x.key}: รวมทุกห้อง ${s} = ${x.qty}`); });
  if (rel.includes('t12')) {
    const by = k => TK.counts.find(x => x.key === k).by;
    ok(by('fx_WC')['ชาย'] === 3 && by('fx_WC')['หญิง'] === 5 && by('fx_WC')['พิการ'] === 1, 'ท12 โถส้วม ชาย 3 หญิง 5 พิการ 1');
    ok(by('fx_UR')['ชาย'] === 6 && by('eq_septic_tank')['นอกอาคาร'] === 2 && by('panel')['ชาย'] === 1, 'ท12 โถปัสสาวะ 6 ห้องชาย · ถังบำบัด 2 นอกอาคาร · ตู้ไฟในห้องน้ำชาย');
  }
  // ชีต Excel: คำนวณสูตรใหม่ทั้งหมด
  if (ExcelJS) {
    const wb = new ExcelJS.Workbook(), ws = QS.addSheet(wb, TK, { name: m.meta && m.meta.name }), E = evaluator(ws);
    const fin = []; let nf = 0, badf = 0;
    ws.eachRow((row, r) => {
      row.eachCell((c, k) => { const v = c.value; if (v && typeof v === 'object' && 'formula' in v) { nf++; const x = E.get(c.address); if (Math.abs(x - v.result) > 1e-6 * Math.max(1, Math.abs(x))) { badf++; if (badf < 5) console.log('   สูตร', c.address, v.formula, x, '≠', v.result); } } });
      if (String(row.getCell(2).value || '').startsWith('ปริมาณที่ใช้ใน ปร.4')) fin.push(E.get('F' + r));
    });
    ok(nf > 100 && !badf, `${rel}: ชีต Excel ${nf} สูตร คำนวณใหม่ได้เท่าค่าในไฟล์ (ต่าง ${badf})`);
    ok(fin.length === TK.rows.length && fin.every((v, i) => Math.abs(v - TK.rows[i].boq) < 0.005), `${rel}: ชีต Excel ปริมาณที่ใช้ใน ปร.4 = ปร.4 ทุกแถว (${fin.length} แถว)`);
    const cs = wb.getWorksheet('งานนับจำนวนแยกตามห้อง'), Ec = evaluator(cs); let nc = 0;
    cs.eachRow((row, r) => { const v = row.getCell(9).value; if (v && v.formula) { nc++; ok(Math.abs(Ec.get('I' + r) - v.result) < 1e-9, `${rel}: ชีตนับจำนวน แถว ${r} รวม = ${v.result}`); } });
    ok(nc === TK.counts.length, `${rel}: ชีตนับจำนวน ${nc} แถว`);
    const buf = await wb.xlsx.writeBuffer(); ok(buf.byteLength > 10000, `${rel}: เขียนไฟล์ได้`);
  }
  console.log(`  ${rel}: ${TK.rows.length} แถววัดขนาด ${nline} บรรทัด (ค่ารายชิ้นจากโมเดล ${nlegacy}) · งานนับ ${TK.counts.length} แถว`);
}

(async () => {
  if (!ExcelJS) console.log('  (ไม่มี exceljs — ข้ามการคำนวณสูตรในชีต Excel)');
  await check('examples/t12/t12.bm.json', false);
  await check('examples/sample-building.bm.json', true);
  console.log(fail ? `ไม่ผ่าน ${fail} ข้อ (ผ่าน ${pass})` : `PASS รายการคำนวณปริมาณ ${pass} ข้อ`);
  process.exit(fail ? 1 : 0);
})();

/* UD Total Station — ราคาต่อหน่วยของวัสดุในหน้าต่าง "เปลี่ยนวัสดุ" (เก็บใน .boq.json `matcost` ไปกับโครงการ)
 * matcost = { [id วัสดุ]: { unit, note, asof, labor, laborSrc, range, items: [{ name, price, vat, unit, per, use, src }] } }
 *   price = ราคาที่พบต่อหน่วยขาย · vat = ราคารวม VAT แล้ว (ถอด ÷1.07) · per = ปริมาณงานต่อหน่วยขาย · use = ใช้ต่อ 1 หน่วยงาน
 *   range = [ต่ำ, สูง] ราคารวมต่อหน่วยงานที่ได้มาเป็นช่วง (ใช้แทน items + labor) — แสดงเทียบอย่างเดียว ไม่ลง BOQ
 * แยกจากตัววัสดุ (mats/คลังกลาง) เพราะราคาเป็นของโครงการ และกฎคลังกลางรับเฉพาะช่องที่กำหนด */
(function (root) {
  const VAT = 1.07;
  const num = v => { const n = typeof v === 'string' ? parseFloat(v.replace(/,/g, '')) : +v; return Number.isFinite(n) ? n : 0; };
  const r2 = v => Math.round((v + 1e-9) * 100) / 100;
  /** ค่าวัสดุของ 1 บรรทัด ต่อ 1 หน่วยงาน ก่อน VAT · ปริมาณต่อหน่วยขายไม่ได้กรอก = 1 */
  const itemCost = it => num(it.price) / (it.vat ? VAT : 1) / (num(it.per) > 0 ? num(it.per) : 1) * num(it.use);
  function calc(o) {
    if (Array.isArray(o.range)) { const lo = num(o.range[0]), hi = num(o.range[1]); return { range: true, mat: null, labor: null, lo: Math.min(lo, hi), hi: Math.max(lo, hi) }; }
    const mat = r2((Array.isArray(o.items) ? o.items : []).reduce((a, it) => a + itemCost(it), 0)), labor = r2(num(o.labor));
    return { range: false, mat, labor, lo: r2(mat + labor), hi: r2(mat + labor) };
  }
  /** แถว BOQ ที่ชื่อ/กุญแจเป็นของวัสดุ m โดยตรง (ไม่ใช่แถวฉาบ/ทาสี/ฉนวนที่เปลี่ยนตาม) */
  const ownRow = (r, m) => !!m && (m.cls === 'item' || String(r.key).includes('~') ? String(r.key).endsWith('~' + m.id) : !!m.spec && r.name === m.spec);
  /** ราคาของวัสดุที่เลือกใน 3D → การผูกแบบกรอกเองของแถวนั้น {key: {mat, lab}} · ช่วงราคา/ยังไม่กรอก/หน่วยไม่ตรง = ไม่ผูก */
  function binds(rows, mats, costs, normUnit) {
    const N = normUnit || (u => String(u || '').trim()), out = {};
    (rows || []).forEach(r => {
      for (const x of r.mat_swap || []) {
        const m = (mats || {})[x.mat], c = (costs || {})[x.mat]; if (!m || !c || !ownRow(r, m) || N(c.unit) !== N(r.unit)) continue;
        const k = calc(c); if (k.range || !(k.lo > 0)) continue;
        const why = 'ราคาวัสดุ ' + m.name + (c.asof ? ' (สืบ ' + c.asof + ')' : '');
        out[r.key] = { mat: k.mat > 0 ? { kind: 'manual', price: k.mat, note: why } : { kind: 'none' }, lab: k.labor > 0 ? { kind: 'manual', price: k.labor, note: c.laborSrc || why } : { kind: 'none' } }; break;
      }
    });
    return out;
  }
  /** ที่ผู้ใช้ผูกเองในแถว (bind) มาก่อนเสมอ ทีละฝั่ง */
  function merge(auto, bind) {
    const out = Object.assign({}, bind || {});
    Object.keys(auto).forEach(k => { out[k] = Object.assign({}, auto[k], out[k] || {}); });
    return out;
  }
  const API = { VAT, num, itemCost, calc, ownRow, binds, merge };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MatCost = API;
})(typeof window !== 'undefined' ? window : globalThis);

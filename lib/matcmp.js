/* UD Total Station — เทียบวัสดุต่อหน่วย (เก็บใน .boq.json `matcmp`)
 * matcmp = { asof, note, groups: [{ id, name, unit, qty, pick, rec, opts: [{ id, name, note, labor, laborSrc, range, items: [{ name, price, vat, unit, per, use, src }] }] }] }
 *   price = ราคาที่พบต่อหน่วยขาย · vat = ราคารวม VAT แล้ว (ถอด ÷1.07) · per = ปริมาณงานต่อหน่วยขาย · use = ใช้ต่อ 1 หน่วยงาน
 *   range = [ต่ำ, สูง] ราคารวมต่อหน่วยงานที่ได้มาเป็นช่วง (ใช้แทน items + labor)
 */
(function (root) {
  const VAT = 1.07;
  const num = v => { const n = typeof v === 'string' ? parseFloat(v.replace(/,/g, '')) : +v; return Number.isFinite(n) ? n : 0; };
  /** ค่าวัสดุของ 1 บรรทัด ต่อ 1 หน่วยงาน ก่อน VAT · ปริมาณต่อหน่วยขายไม่ได้กรอก = 1 */
  const itemCost = it => num(it.price) / (it.vat ? VAT : 1) / (num(it.per) > 0 ? num(it.per) : 1) * num(it.use);
  function calc(o) {
    if (Array.isArray(o.range)) { const lo = num(o.range[0]), hi = num(o.range[1]); return { range: true, mat: null, labor: null, lo: Math.min(lo, hi), hi: Math.max(lo, hi) }; }
    const mat = (o.items || []).reduce((a, it) => a + itemCost(it), 0), labor = num(o.labor);
    return { range: false, mat, labor, lo: mat + labor, hi: mat + labor };
  }
  const picked = g => (g.opts || []).find(o => o.id === g.pick) || null;
  /** รวมเงินของตัวที่เลือก เฉพาะหมวดที่ใส่ปริมาณ */
  function total(mc) {
    let lo = 0, hi = 0, n = 0, wait = 0;
    ((mc && mc.groups) || []).forEach(g => { const o = picked(g), q = num(g.qty); if (!o || !(q > 0)) { wait++; return; } const c = calc(o); lo += c.lo * q; hi += c.hi * q; n++; });
    return { lo, hi, n, wait };
  }
  const API = { VAT, num, itemCost, calc, picked, total };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MatCmp = API;
})(typeof window !== 'undefined' ? window : globalThis);

/*! wind1311.js — แรงลมหลังคาแบบง่าย จากตารางสำเร็จรูป มยผ.1311-50 ภาคผนวก ค (อาคารเตี้ย h ≤ 23 ม.)
 * ใช้ในหน้าออกแบบอย่างง่าย (ตกลงกับ Earth 29 พ.ย. 2569):
 *   โครงหลัก (จันทัน ตะเฆ่ อกไก่ อะเส) — ตาราง ค-1..ค-3 ค่าสูงสุดของทุกโซนหลังคา 2 2E 3 3E ทุก load case ของกรณีแรงดันภายในที่เลือก
 *     (รวมแถบขอบ E เสมอ เพราะจันทันทั้งหลังใช้หน้าตัดเดียว) · Wd = แรงกดมากสุด (ถ้าไม่มีแรงกด = 0) · Wu = แรงดูดมากสุด
 *   แป — ตาราง ค-5..ค-7 (องค์อาคารย่อย) พื้นที่รับลม = D × s · โซน กลาง/ขอบ/มุม (ตั้งต้น ขอบ) · พื้นที่ไม่ตรงแถวใช้แถวที่เล็กกว่า
 *   ตัวคูณ = Ce (ตาราง ค-4 ตามภูมิประเทศและ h) × Iw (ตาราง 2-2 สภาวะกำลัง)
 *   h = ความสูงอะเส (หลังคาชัน < 7°) หรือ ความสูงอะเส + ครึ่งความสูงหลังคา (กึ่งกลางหลังคา)
 *   เพิงแหงนชัน ≤ 5° ใช้แถว 0–5° (หลังคาเกือบแบน)
 *   เพิงแหงนชัน 5°–30° (ก้อน 6d): รูป ข.7 (CpCg ตามพื้นที่รับลม) p = q·Ce·Iw·(CpCg − Cgi·Cpi) · Cgi = 2.0 · q = ½ρV²/g (ρ 1.25)
 *     สูตรนี้ตรวจย้อนกับตาราง ค-7 แล้วตรงทุกหลัก (โซนกลาง A 1 ตร.ม. ค่าบวก 75.7 ค่าลบ −129.5)
 *     โครงหลัก (จันทัน คานบน อะเส) ใช้ค่าสูงสุดทุกโซน ที่พื้นที่รับลมของจันทัน D × ยาวลาด (พื้นที่เล็กสุดของโครงหลัก → ค่าสูงสุด)
 *     แป ใช้พื้นที่ D × s โซน กลาง = r · ขอบ = s, s′ · มุม = c, c′
 *     h: ชัน ≤ 10° = ความสูงชายคาต่ำ (อะเส) · ชัน > 10° = กึ่งกลางหลังคา (ตามรูปประกอบ ข.7)
 */
(function (root, factory) {
  const data = (typeof module === 'object' && module.exports) ? require('./wind1311_data.js') : root.Wind1311Data;
  const api = factory(data);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Wind1311 = api;
})(typeof self !== 'undefined' ? self : this, function (T) {
  'use strict';
  const SLOPE_ROWS = { '0-5': [0, 5], 10: [10, 10], 15: [15, 15], 20: [20, 20], 25: [25, 25], '30-45': [30, 45], 90: [90, 90] };
  const VARIANTS = { 1: [['C1_case1', '']], 2: [['C2_case2', '']], 3: [['C3a_case3_neg', 'ภายในลบ'], ['C3b_case3_pos', 'ภายในบวก']] };
  const COMP = { 1: 'C5_case1', 2: 'C6_case2', 3: 'C7_case3' };
  const CPI_TH = { 1: 'กรณี 1 · Cpi −0.15…0', 2: 'กรณี 2 · Cpi −0.45…+0.3', 3: 'กรณี 3 · Cpi ±0.7' };
  const IMP = { low: ['น้อย', 0.8], normal: ['ปกติ', 1.0], high: ['มาก', 1.15], post: ['สูงมาก', 1.15] };
  const ZONE_TH = { '1_middle': 'กลางหลังคา', '2_edge': 'ขอบหลังคา', '3_corner': 'มุมหลังคา' };
  // ความหมาย load case ตามตาราง (appC_meta.main_load_cases): ค-1/ค-2 lc1,2 ตั้งฉากสัน lc3 ขนานสัน · ค-3a lc1 ตั้งฉาก lc2 ขนาน · ค-3b lc3 ตั้งฉาก lc4 ขนาน
  const LC_TH = { C1_case1: { 1: 'ลมตั้งฉากสัน', 2: 'ลมตั้งฉากสัน (ทางเลือก ชัน ≥ 30°)', 3: 'ลมขนานสัน' }, C2_case2: { 1: 'ลมตั้งฉากสัน', 2: 'ลมตั้งฉากสัน (ทางเลือก ชัน ≥ 30°)', 3: 'ลมขนานสัน' },
    C3a_case3_neg: { 1: 'ลมตั้งฉากสัน', 2: 'ลมขนานสัน' }, C3b_case3_pos: { 3: 'ลมตั้งฉากสัน', 4: 'ลมขนานสัน' } };
  const V50 = [25, 27, 29, 30];
  /** รูป ข.7 (มยผ.1311-50 หน้า 69) อ่านจากกราฟ ภาพ 400 dpi — จุด [พื้นที่ ตร.ม., CpCg] log-linear ระหว่างจุด คงที่นอกช่วง
   *  ค่าบวก "ทุกบริเวณ" · ปัดค่าที่อ่านไปทางปลอดภัย · Earth รับค่าชุดนี้แล้ว 29 พ.ย. 2569 */
  const FIG_B7 = {
    lo: { th: '3° < α ≤ 10°', c1: [[1, -5.0], [10, -3.0]], c: [[1.3, -3.5], [10, -2.5]], s1: [[1.3, -3.0], [10, -2.9]], s: [[2.5, -2.6], [10, -2.5]], r: [[1, -2.0], [10, -2.0]], pos: [[1.4, 0.5], [10, 0.3]] },
    hi: { th: '10° < α ≤ 30°', c1: [[1, -5.5], [10, -2.75]], s: [[1, -3.0], [10, -2.25]], r: [[1, -2.5], [10, -2.0]], pos: [[1, 0.85], [10, 0.45]] }
  };
  const FIG_B7_OK = true;   // Earth รับค่าที่อ่านได้ 29 พ.ย. 2569 (ใกล้เคียงเล่ม)
  const B7_ZONE = { '1_middle': ['r'], '2_edge': ['s', 's1'], '3_corner': ['c', 'c1'] };
  const B7_TH = { r: 'r', s: 's', s1: 's′', c: 'c', c1: 'c′' };
  const CPI = { 1: [-0.15, 0], 2: [-0.45, 0.3], 3: [-0.7, 0.7] }, CGI = 2.0;
  const qRef = V => 0.5 * 1.25 * V * V / 9.81;   // กก./ตร.ม.
  function b7(pts, A) {
    const a = Math.max(A, 1e-6);
    if (a <= pts[0][0]) return pts[0][1];
    for (let k = 1; k < pts.length; k++) if (a <= pts[k][0]) { const t = Math.log10(a / pts[k - 1][0]) / Math.log10(pts[k][0] / pts[k - 1][0]); return pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t; }
    return pts[pts.length - 1][1];
  }
  const r4 = v => Math.round(v * 1e4) / 1e4;

  function interp(x, xs, ys) {
    if (x <= xs[0]) return ys[0];
    for (let k = 1; k < xs.length; k++) if (x <= xs[k]) return xs[k] === xs[k - 1] ? ys[k] : ys[k - 1] + (ys[k] - ys[k - 1]) * (x - xs[k - 1]) / (xs[k] - xs[k - 1]);
    return ys[ys.length - 1];
  }
  /** Ce ตาราง ค-4 (h < 4 ม. ใช้แถว 4 ม.) */
  function ce(h, terrain) {
    const c = T.ce, t = terrain === 'A' ? 'A' : 'B';
    return interp(Math.max(+h || 0, c.h_m[0]), c.h_m, c[t]);
  }
  /** ค่าโซนของ load case ที่ความชัน θ: แถว "all" ค่าคงที่ · แถวตามความชัน interpolate (นอกช่วงของ lc นั้น → ไม่ใช้) */
  function lcValue(rows, slope, zone) {
    if (rows.length === 1 && rows[0].slope === 'all') return rows[0][zone];
    const pts = [];
    rows.forEach(r => { const [lo, hi] = SLOPE_ROWS[r.slope]; pts.push([lo, r[zone]]); if (hi > lo) pts.push([hi, r[zone]]); });
    pts.sort((a, b) => a[0] - b[0]);
    if (slope < pts[0][0] - 1e-9 || slope > pts[pts.length - 1][0] + 1e-9) return null;
    return interp(slope, pts.map(p => p[0]), pts.map(p => p[1]));
  }

  /** ความสูงอ้างอิง h · i: {shape, deg, Hp (ความสูงพื้นดิน→อะเส), rise} */
  function heightOf(i) {
    const Hp = +i.Hp || 0, deg = +i.deg || 0;
    if (deg < 7) return { h: Hp, how: 'ความสูงอะเส (หลังคาชัน < 7°)' };
    return { h: Hp + (+i.rise || 0) / 2, how: 'ความสูงอะเส + h/2 (กึ่งกลางหลังคา)' };
  }

  /**
   * i: {shape, deg, rise, Hp, V, terrain, imp, cpi, D, s, pzone}
   * → {ok, error, h, hHow, ce, Iw, k, main: {Wd, Wu, dWhy, uWhy, rows}, purlin: {Wd, Wu, area, rowArea, zone, table}, warn: []}
   */
  function roof(i) {
    const out = { warn: [] }, V = String(V50.includes(+i.V) ? +i.V : 25), cpi = [1, 2, 3].includes(+i.cpi) ? +i.cpi : 3;
    const deg = +i.deg || 0, shed = i.shape === 'shed';
    if (shed && deg > 30) return Object.assign(out, { ok: false, error: 'หลังคาเพิงชันเกิน 30° — นอกขอบเขตรูป ข.7 ของ มยผ.1311 กรอก Wd/Wu เอง' });
    if (shed && deg > 5) return shedB7(i, out, V, cpi);
    const H = heightOf(i);
    if (H.h > 23) out.warn.push(`h ${r4(H.h)} ม. เกิน 23 ม. — นอกขอบเขตตารางอาคารเตี้ย`);
    const imp = IMP[i.imp] || IMP.normal, Ce = ce(H.h, i.terrain), k = Ce * imp[1];
    const slope = shed ? Math.min(deg, 5) : deg;
    Object.assign(out, { ok: true, V: +V, cpi, terrain: i.terrain === 'A' ? 'A' : 'B', h: r4(H.h), hHow: H.how, ce: r4(Ce), Iw: imp[1], impTh: imp[0], k: r4(k) });
    // โครงหลัก
    const rows = [];
    VARIANTS[cpi].forEach(([tab, note]) => {
      const all = T.main[tab][V], lcs = [...new Set(all.map(r => r.lc))];
      lcs.forEach(lc => {
        const rs = all.filter(r => r.lc === lc);
        ['2', '2E', '3', '3E'].forEach(z => { const v = lcValue(rs, slope, z); if (v !== null && v !== undefined) rows.push({ tab, note, lc, zone: z, base: v, val: r4(v * k) }); });
      });
    });
    const dMax = rows.reduce((b, r) => (r.val > (b ? b.val : 0) ? r : b), null), uMax = rows.reduce((b, r) => (r.val < (b ? b.val : 0) ? r : b), null);
    const why = r => r ? `ตาราง ${r.tab.replace(/_.*/, '').replace('C', 'ค-')}${r.note ? ' ' + r.note : ''} · load case ${r.lc} (${(LC_TH[r.tab] || {})[r.lc] || ''}) · โซน ${r.zone} · ${r.base} × ${r4(k)}` : 'ไม่มีแรงกดในตาราง';
    out.main = { Wd: dMax ? dMax.val : 0, Wu: uMax ? -uMax.val : 0, dWhy: why(dMax), uWhy: why(uMax), rows };
    // แป (องค์อาคารย่อย)
    const area = (+i.D || 0) * (+i.s || 0), band = deg <= 7 ? 'roof_0_7' : deg <= 27 ? 'roof_7_27' : 'roof_27_45';
    const zone = ZONE_TH[i.pzone] ? i.pzone : '2_edge', tabC = COMP[cpi], list = T.comp[tabC][band][zone];
    let row = list[0]; list.forEach(r => { if (r.area_m2 <= area + 1e-9) row = r; });
    const [pos, neg] = row[V];
    out.purlin = { Wd: r4(pos * k), Wu: r4(-neg * k), area: r4(area), rowArea: row.area_m2, zone, zoneTh: ZONE_TH[zone], band: band.replace('roof_', '').replace('_', '–') + '°', table: tabC.replace(/_.*/, '').replace('C', 'ค-'), base: [pos, neg],
      all: Object.keys(ZONE_TH).map(zk => { let rr = T.comp[tabC][band][zk][0]; T.comp[tabC][band][zk].forEach(r => { if (r.area_m2 <= area + 1e-9) rr = r; }); return { zone: zk, th: ZONE_TH[zk], Wd: r4(rr[V][0] * k), Wu: r4(-rr[V][1] * k) }; }) };
    if (shed) out.warn.push('หลังคาเพิงชัน ≤ 5° ใช้แถว 0–5° (หลังคาเกือบแบน) ของตาราง ค');
    return out;
  }

  /** เพิงแหงนชัน 5°–30° จากรูป ข.7 */
  function shedB7(i, out, V, cpi) {
    const deg = +i.deg, Hp = +i.Hp || 0, F = deg <= 10 ? FIG_B7.lo : FIG_B7.hi;
    const h = deg <= 10 ? Hp : Hp + (+i.rise || 0) / 2, hHow = deg <= 10 ? 'ความสูงชายคาต่ำ/อะเส (เพิงชัน ≤ 10° รูป ข.7)' : 'ความสูงอะเส + h/2 (กึ่งกลางหลังคา รูป ข.7)';
    if (h > 23) out.warn.push(`h ${r4(h)} ม. เกิน 23 ม. — นอกขอบเขตอาคารเตี้ย`);
    const imp = IMP[i.imp] || IMP.normal, Ce = ce(h, i.terrain), q = qRef(+V), k = q * Ce * imp[1], [pmin, pmax] = CPI[cpi];
    Object.assign(out, { ok: true, fig: 'ข.7', V: +V, cpi, terrain: i.terrain === 'A' ? 'A' : 'B', h: r4(h), hHow, ce: r4(Ce), Iw: imp[1], impTh: imp[0], q: r4(q), k: r4(k) });
    const zones = Object.keys(B7_TH).filter(z => F[z]);
    const at = (A, zs) => { let u = null; zs.filter(z => F[z]).forEach(z => { const v = b7(F[z], A); if (!u || v < u.v) u = { z, v }; }); return u; };
    const dn = A => r4(k * (b7(F.pos, A) - CGI * pmin)), up = (A, zs) => { const u = at(A, zs); return { val: r4(k * (-u.v + CGI * pmax)), u }; };
    const Am = (+i.D || 0) * (+i.slopeLen || 0), um = up(Am, zones);
    const fmt = v => (Math.round(v * 100) / 100).toString();
    out.main = { Wd: dn(Am), Wu: um.val, area: r4(Am),
      dWhy: `รูป ข.7 (${F.th}) ทุกบริเวณ CpCg +${fmt(b7(F.pos, Am))} − 2.0×(${pmin}) ที่ A ${fmt(Am)} ตร.ม. (D × ยาวลาด) × q ${fmt(q)} × Ce ${fmt(Ce)} × Iw ${imp[1]}`,
      uWhy: `รูป ข.7 โซน ${B7_TH[um.u.z]} CpCg ${fmt(um.u.v)} − 2.0×(+${pmax}) ที่ A ${fmt(Am)} ตร.ม.`, rows: [] };
    const area = (+i.D || 0) * (+i.s || 0), zone = ZONE_TH[i.pzone] ? i.pzone : '2_edge', pu = up(area, B7_ZONE[zone]);
    out.purlin = { Wd: dn(area), Wu: pu.val, area: r4(area), rowArea: r4(area), zone, zoneTh: ZONE_TH[zone], band: F.th, table: 'รูป ข.7', base: [b7(F.pos, area), pu.u.v],
      all: Object.keys(ZONE_TH).map(zk => { const x = up(area, B7_ZONE[zk]); return { zone: zk, th: ZONE_TH[zk], Wd: dn(area), Wu: x.val }; }) };
    if (!FIG_B7_OK) out.warn.push('เพิงชันเกิน 5° ใช้ค่าที่อ่านจากกราฟรูป ข.7 — ยังรอตรวจกับเล่ม');
    return out;
  }

  return { roof, ce, FIG_B7, qRef, heightOf, lcValue, V50, IMP, CPI_TH, ZONE_TH, SRC: T.src };
});

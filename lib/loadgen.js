/* UD Total Station — สร้างน้ำหนักบรรทุกและลมจากโมเดล .bm.json · แท็บวิเคราะห์โครงสร้าง
 * ต้องได้ผลเดียวกับ tools/loadgen.py + tools/windgen.py ทุกค่า (ทดสอบ: node tools/test_loadgen.js) — แก้ที่หนึ่งต้องแก้อีกที่
 * กติกาน้ำหนักและลมอธิบายไว้ในสองไฟล์นั้น
 *
 * run(m, { lib, tables, wind, wallW, roofW }) → { loads, combos, notes, warn, miss }
 *   lib = tools/unit_weights.json · tables = tools/wind_1311.json · wind = { V50, terrain, Iw, cpi_case } หรือ null
 *   เพิ่มจากฝั่ง Python: wallW { ชนิด|หนา: กก./ตร.ม. } และ roofW { หลังคา: กก./ตร.ม. } = น้ำหนักที่ผู้ใช้กรอกเมื่อคลังไม่มี
 *   miss = [{ on: 'wall' | 'roof', key, ids, ... }] วัสดุที่คลังไม่มีน้ำหนัก (ให้ผู้ใช้กรอก ห้ามเดา)
 * stdCombos(patterns) → ชุดผสมหน่วยแรงใช้งาน (WSD) จากชนิดของกรณีน้ำหนัก
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./roofplane.js'));
  else root.LoadGen = factory(root.RoofPlane);
})(typeof self !== 'undefined' ? self : this, function (RoofPlane) {
  'use strict';
  const SKIP = ['stiffener', 'lintel'], rd = (v, n) => { const r = Number(v.toFixed(n)); return r === 0 ? 0 : r; };
  const g = v => String(+(+v).toPrecision(6)), f2 = v => (+v).toFixed(2), byN = (a, b) => a - b;
  const wallKey = w => `${w.kind}|${w.t || ''}`;
  /** ท่อเหล็กกล่อง a×b×t มม. → กก./ม. (ไม่คิดมุมโค้ง) */
  const tubeKgm = (a, b, t) => (2 * (a + b) - 4 * t) * t * 7.85e-3;

  // ------------------------------------------------------------------ หน่วยน้ำหนัก
  function sheetW(r, o) {
    const x = o.txt.match(/(\d+(?:\.\d+)?)\s*มม/);
    if (x) { const t = +x[1]; return [rd(t * 7.85, 4), `เมทัลชีท ${f2(t)} มม. × 7.85 = ${f2(t * 7.85)} กก./ตร.ม.`]; }
    return [null, ''];
  }
  function wallW(m, items, w) {
    if (w.kind === 'brick_mon') { const it = items[(w.t || 0.1) > 0.15 ? 'brick_full' : 'brick_half']; return [it.value, it.name]; }
    if (w.kind === 'block') { const it = items.vent_block; return [it.value, it.name + ' (ค่ามากสุด)']; }
    if (w.kind === 'other') {
      const i = w.id.indexOf('-'), rl = 'RL-' + (i < 0 ? w.id : w.id.slice(i + 1));
      const txt = [w.note || '', w.desc || ''].join(' ') + ' ' + (m.finishes || []).filter(f => f.id === rl).map(f => f.spec || '').join(' ');
      const q = txt.match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*(?:มม\.?)?\s*@\s*(\d+(?:\.\d+)?)/);
      if (q && /เหล็ก/.test(txt)) { const [a, b, t, s] = q.slice(1).map(Number), k = tubeKgm(a, b, t); return [rd(k / s, 3), `แผง/ระแนงเหล็ก ${g(a)}x${g(b)}x${g(t)} @${g(s)} = ${f2(k)} กก./ม. ÷ ${g(s)}`]; }
    }
    return [null, ''];
  }

  // ------------------------------------------------------------------ หลังคา ฝ้า
  function roofLoads(m, lib, items, opt, out) {
    const live = lib.live.roof, cls = (m.finishes || []).filter(f => f.kind === 'ceiling');
    for (const r of m.roofs || []) {
      let [v, why] = sheetW(r, { txt: [r.cover_spec || '', r.note || ''].join(' ') }); const own = opt.roofW[r.id];
      if (own > 0) { v = own; why = `วัสดุมุง ${g(own)} กก./ตร.ม. กรอกเอง`; }
      if (v === null) { out.warn.push(`หลังคา ${r.id}: หาความหนาแผ่นมุงจากข้อความไม่ได้ — ไม่ใส่น้ำหนักแผ่นมุง`); out.miss.push({ on: 'roof', key: r.id, ids: [r.id], what: r.cover_spec || '' }); }
      else out.area.push({ id: `AL-${r.id}-SHEET`, pattern: 'SDL', targets: [r.id], value: v, status: own > 0 ? 'user' : 'computed', ref: own > 0 ? why : why + ' (Earth 22 พ.ย. 2569)' });
      out.area.push({ id: `AL-${r.id}-LR`, pattern: 'LR', targets: [r.id], value: live.value, status: 'computed', ref: live.ref });
      if (r.insulation) out.warn.push(`หลังคา ${r.id} มีฉนวน ${r.insulation} — ยังไม่มีน้ำหนักในคลัง`);
    }
    const it = items.ceiling_smartboard_6; if (!cls.length) return;
    for (const r of m.roofs || []) {
      const xs = r.outline.map(p => p[0]), ys = r.outline.map(p => p[1]), Ao = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)), mine = cls.filter(f => /จันทัน/.test(f.spec || '') || f.frame); let A = 0;
      mine.forEach(f => (f.rects || []).forEach(([x0, y0, x1, y1]) => { A += (x1 - x0) * (y1 - y0); })); if (!mine.length) continue;
      const ids = mine.map(f => f.id).join(', ');
      if (!it || !mine.every(f => (f.spec || '').includes(it.match))) { out.warn.push(`ฝ้า ${ids}: ไม่มีน้ำหนักในคลัง`); continue; }
      if (Math.abs(A - Ao) > 0.02 * Ao) { out.warn.push(`ฝ้าใต้หลังคา ${r.id} คลุม ${f2(A)} จาก ${f2(Ao)} ตร.ม. — รุ่นนี้ลงได้เฉพาะเมื่อคลุมเต็มหลังคา`); continue; }
      out.area.push({ id: `AL-${r.id}-CEIL`, pattern: 'SDL', targets: [r.id], value: it.value, on: 'rafter', per: 'plan', status: 'computed', ref: `${it.name} (${ids}) ${g(it.value)} กก./ตร.ม. ต่อพื้นที่ราบ แขวนใต้จันทัน — Earth 22 พ.ย. 2569` });
    }
  }

  // ------------------------------------------------------------------ ผนัง
  function wallLoads(m, items, opt, out) {
    const N = Object.fromEntries((m.nodes || []).map(n => [n.id, n])), S = Object.fromEntries((m.sections || []).map(s => [s.id, s])), beams = [], ops = {}, ot = m.opening_types || {}, none = [], skip = [], miss = {}; let n = 0;
    for (const x of m.members || []) {
      if (SKIP.includes(x.type)) continue; const a = N[x.i], b = N[x.j], s = S[x.section] || {};
      if (Math.abs(a.z - b.z) > 0.01 || Math.hypot(b.x - a.x, b.y - a.y) < 1e-6 || s.kind !== 'rc_rect') continue; beams.push([x, a, b, s]);
    }
    if (!Array.isArray(ot)) for (const o of m.openings || []) { const t = ot[o.type]; if (t) (ops[o.wall] = ops[o.wall] || []).push([o.at - t.w / 2, o.at + t.w / 2, t.h]); }
    for (const w of m.walls || []) {
      let [gam, why] = wallW(m, items, w), own = false; const key = wallKey(w), u0 = opt.wallW[key];
      if (gam === null && u0 > 0) { gam = u0; why = 'ผนัง (น้ำหนักกรอกเอง)'; own = true; }
      if (gam === null || own) (miss[key] = miss[key] || { on: 'wall', key, kind: w.kind, t: w.t, ids: [], what: w.note || w.desc || '' }).ids.push(w.id);
      if (gam === null) { skip.push(w.id); continue; }
      const H = w.top - w.bottom; if (H <= 0) continue;
      let s0 = 0, hit = false; const P = w.path;
      for (let k = 0; k + 1 < P.length; k++) {
        const p = P[k], q = P[k + 1], Lw = Math.hypot(q[0] - p[0], q[1] - p[1]); if (Lw < 1e-6) continue; const u = [(q[0] - p[0]) / Lw, (q[1] - p[1]) / Lw];
        for (const [x, a, b, s] of beams) {
          if (w.bottom < a.z - 0.06) continue;
          const Lb = Math.hypot(b.x - a.x, b.y - a.y), ub = [(b.x - a.x) / Lb, (b.y - a.y) / Lb]; if (Math.abs(u[0] * ub[1] - u[1] * ub[0]) > 1e-3) continue;
          if (Math.abs((p[0] - a.x) * ub[1] - (p[1] - a.y) * ub[0]) > s.b / 2 + (w.t || 0.1) / 2 + 0.01) continue;
          const tp = (p[0] - a.x) * ub[0] + (p[1] - a.y) * ub[1], tq = (q[0] - a.x) * ub[0] + (q[1] - a.y) * ub[1], lo = Math.max(0, Math.min(tp, tq)), hi = Math.min(Lb, Math.max(tp, tq)); if (hi - lo < 1e-3) continue;
          hit = true; const toB = sw => tp + (tp <= tq ? sw - s0 : -(sw - s0)), cuts = new Set([lo, hi]), O = ops[w.id] || [];
          for (const o of O) for (const sw of [o[0], o[1]]) { const c = toB(sw); if (lo < c && c < hi) cuts.add(c); }
          const C = [...cuts].sort(byN);
          for (let i = 0; i + 1 < C.length; i++) {
            const c0 = C[i], c1 = C[i + 1]; if (c1 - c0 < 1e-3) continue; const mid = (c0 + c1) / 2; let h = H;
            for (const o of O) { const [a0, a1] = [toB(o[0]), toB(o[1])].sort(byN); if (a0 - 1e-6 <= mid && mid <= a1 + 1e-6) h -= Math.min(o[2], H); }
            if (h <= 1e-6) continue; n++;
            const f = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / Lb, val = rd(gam * h, 3);
            out.mem.push({ id: `ML-W-${w.id}-${x.id}-${n}`, pattern: 'SDL', member: x.id, kind: 'trapezoid', value: [val, val], at: [rd(c0 * f, 4), rd(c1 * f, 4)], dir: 'gravity', source: 'wall', src: w.id, status: 'computed', ref: `${why} ${g(gam)} กก./ตร.ม. × สูง ${f2(h)} ม.${h < H - 1e-6 ? ' (หักช่องเปิด)' : ''}` });
          }
        }
        s0 += Lw;
      }
      if (!hit) none.push(w.id);
    }
    out.miss.push(...Object.values(miss));
    if (none.length) out.notes.push('ผนังที่ไม่มีคานรองรับใน SAP (อยู่บนพื้นวางบนดิน ไม่ลง frame): ' + none.join(', '));
    if (skip.length) out.notes.push('ไม่คิดน้ำหนัก (ไม่ใช่ผนังรับน้ำหนัก/ไม่มีในคลัง: วงกบ คัน ผนังทางลาด คสล. บนดิน ฯลฯ): ' + skip.join(', '));
  }

  // ------------------------------------------------------------------ ลม มยผ.1311 ภาคผนวก ค
  const SLOPE = { '0-5': [0, 5], 10: [10, 10], 15: [15, 15], 20: [20, 20], 25: [25, 25], '30-45': [30, 45], 90: [90, 90] };
  const VARIANTS = { 1: [['', 'C1_case1', '1', '3']], 2: [['', 'C2_case2', '1', '3']], 3: [['N', 'C3a_case3_neg', '1', '2'], ['P', 'C3b_case3_pos', '3', '4']] };
  function interp(x, xs, ys) { if (x <= xs[0]) return ys[0]; for (let k = 1; k < xs.length; k++) if (x <= xs[k]) return ys[k - 1] + (ys[k] - ys[k - 1]) * (x - xs[k - 1]) / (xs[k] - xs[k - 1]); return ys[ys.length - 1]; }
  function bySlope(rows, slope, z) {
    const P = []; for (const r of rows) { const [lo, hi] = SLOPE[r.slope]; P.push([lo, r[z]]); if (hi > lo) P.push([hi, r[z]]); } P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return interp(slope, P.map(p => p[0]), P.map(p => p[1]));
  }
  const ridgeAxis = r => (r.form === 'shed' ? (String(r.low || 'y')[0] === 'y' ? 'X' : 'Y') : r.ridge || 'X');
  /** เหตุที่คิดลมอัตโนมัติไม่ได้ ('' = คิดได้) */
  function windWhy(m) {
    const R = m.roofs || []; if (!R.length) return 'โมเดลไม่มีหลังคา คิดลมอัตโนมัติไม่ได้';
    const s = R.find(r => r.form === 'shed' && r.pitch > 5); if (s) return `หลังคาเพิงชัน ${f2(s.pitch)}° เกิน 5° ยังไม่มีกติกาคิดลม`;
    if (many(m)) { const o = R.find(r => !RoofPlane.planes(r).length); if (o) return `หลังคา ${o.id} ไม่มีข้อมูลผืนหลังคา คิดลมอัตโนมัติไม่ได้`; }
    return footprint(m) ? '' : 'ไม่พบเสาตั้งตรงเหนือดินที่ใช้หาขนาดอาคาร';
  }
  /** หลังคาหลายผืน: หลายหลังคา ปั้นหยา หรือกำหนดผืนเอง → แจกลมตามทิศที่ผืนหัน (lib/roofplane.js) */
  const many = m => { const R = m.roofs || []; return R.length > 1 || (R.length === 1 && R[0].form !== 'gable' && R[0].form !== 'shed'); };
  function windPlanes(m, inp, T, out) {
    const PL = m.roofs.flatMap(r => RoofPlane.planes(r)), polys = PL.map(p => p.poly), [x0, x1, y0, y1] = footprint(m, polys), Lx = x1 - x0, Ly = y1 - y0, Ds = Math.min(Lx, Ly), At = PL.reduce((s, p) => s + p.A, 0), slope = PL.reduce((s, p) => s + p.A * p.pitch, 0) / At, Z = PL.flatMap(p => p.poly.map(q => p.z(q[0], q[1]))), lo = Math.min(...Z), hi = Math.max(...Z), [h, hWhy] = slope < 7 ? [lo, 'ระดับชายคา (หลังคาชัน < 7°)'] : [(lo + hi) / 2, 'กึ่งกลางหลังคา'];
    if (h > 23 || h / Ds >= 1) throw new Error(`ลม: สูง ${f2(h)} ม. ด้านแคบ ${f2(Ds)} ม. เกินขอบเขตอาคารเตี้ยของ มยผ.1311 (สูงไม่เกิน 23 ม. และน้อยกว่าด้านแคบ)`);
    const z = Math.max(Math.min(0.10 * Ds, 0.40 * h), Math.max(0.04 * Ds, 1)), yE = Math.max(6, 2 * z), c4 = T.appC_meta.C4_height_factor; if (!Array.isArray(c4[inp.terrain])) throw new Error('ลม: ยังไม่ได้เลือกสภาพภูมิประเทศ');
    const ce = interp(Math.max(h, c4.h_m[0]), c4.h_m, c4[inp.terrain]), k = ce * inp.Iw, q = 0.5 * 1.25 / 9.81 * inp.V50 * inp.V50, B1 = T.B1.fig_B1_main_frame, pB = B1.case1_wind_perpendicular_to_ridge, c2 = B1.case2_wind_parallel_to_ridge_all_slopes, perp = {};
    pB.zones.forEach((zn, i) => { perp[zn] = Object.entries(pB.slope_deg).flatMap(([s, v]) => { const [a, b] = SLOPE[s]; return b > a ? [[a, v[i]], [b, v[i]]] : [[a, v[i]]]; }).sort((a, b) => a[0] - b[0]); });
    const par = Object.fromEntries(c2.zones.map((q_, i) => [q_, c2.values[i]])), gname = (axis, c) => { const g_ = (m.grids || []).find(x => x.axis === axis && Math.abs(x.coord - c) < 0.01); return g_ ? g_.name : axis.toLowerCase() + f2(c); }, F = { X: [x0, x1], Y: [y0, y1] }, pats = [], zones = [], I = T.B1.internal;
    ['N', 'P'].forEach((suf, i) => { for (const wa of ['X', 'Y']) for (const sgn of [1, -1]) for (const c of [0, 1]) {
      const cn = [gname(wa, F[wa][sgn > 0 ? 0 : 1]), gname(wa === 'X' ? 'Y' : 'X', F[wa === 'X' ? 'Y' : 'X'][c])], pid = `W${wa}${cn[0]}${cn[1]}${suf}`;
      pats.push({ id: pid, kind: 'wind', axis: wa, sign: sgn, corner: cn, internal: suf }); zones.push({ id: 'WZ-' + pid, pattern: pid, on: 'planes', axis: wa, sign: sgn, side: c, cpi: I['case' + inp.cpi_case][i] });
    } });
    const derived = { method: 'planes', Ds: rd(Ds, 3), Lx: rd(Lx, 3), Ly: rd(Ly, 3), h: rd(h, 3), h_rule: hWhy, z: rd(z, 3), y_E: rd(yE, 3), Ce_C4: rd(ce, 4), factor: rd(k, 4), q: rd(q * k, 4), Cgi: I.Cgi, slope: rd(slope, 3), faces: F, cp: { perp, par }, ref: 'มยผ.1311-50 รูป ข.1 แจกค่าตามทิศที่ผืนหลังคาหัน' };
    out.notes.push(`ลม: h ${f2(h)} ม. (${hWhy}) · Ds ${f2(Ds)} · y ${f2(yE)} ม. · Iw·q·Ce ${f2(q * k)} กก./ตร.ม.`);
    out.notes.push(`ลม: ${pats.length} กลุ่ม (4 มุมต้นลม × 2 แกน × Cpi) · หลังคา ${PL.length} ผืน รูป ข.1 เป็นของหลังคาจั่ว จึงแจกค่าตามทิศที่แต่ละผืนหัน ให้วิศวกรตรวจ · ใต้ชายคาและส่วนไม่มีผนังล้อมคิดลมดันขึ้น · ฐานรากใช้ 70% ของแรงลม (ข.1)`);
    return { pats, zones, derived };
  }
  function footprint(m, polys) {
    const N = Object.fromEntries((m.nodes || []).map(n => [n.id, n])), xs = [], ys = [];
    for (const x of m.members || []) { if (x.type !== 'column' && x.type !== 'steel_column') continue; const a = N[x.i], b = N[x.j]; if (Math.max(a.z, b.z) > 1 && Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && (!polys || polys.some(p => RoofPlane.near(p, a.x, a.y, 0.05)))) { xs.push(a.x); ys.push(a.y); } }
    return xs.length ? [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] : null;
  }
  function wind(m, inp, T, out) {
    const why = windWhy(m); if (why) throw new Error('ลม: ' + why); if (many(m)) return windPlanes(m, inp, T, out);
    const r = m.roofs[0], slope = r.pitch, [x0, x1, y0, y1] = footprint(m), Lx = x1 - x0, Ly = y1 - y0, Ds = Math.min(Lx, Ly), ox = r.outline.map(p => p[0]), oy = r.outline.map(p => p[1]), ra = ridgeAxis(r);
    let h, hWhy; if (slope < 7) [h, hWhy] = [r.eave, 'ระดับชายคา (หลังคาชัน < 7°)']; else { const hi = r.eave + (ra === 'X' ? Ly : Lx) / (r.form === 'gable' ? 2 : 1) * Math.tan(slope * Math.PI / 180); [h, hWhy] = [(r.eave + hi) / 2, 'กึ่งกลางหลังคา']; }
    if (h > 23 || h / Ds >= 1) throw new Error(`ลม: สูง ${f2(h)} ม. ด้านแคบ ${f2(Ds)} ม. เกินขอบเขตอาคารเตี้ยของตารางภาคผนวก ค (สูงไม่เกิน 23 ม. และน้อยกว่าด้านแคบ)`);
    const z = Math.max(Math.min(0.10 * Ds, 0.40 * h), Math.max(0.04 * Ds, 1)), yE = Math.max(6, 2 * z), c4 = T.appC_meta.C4_height_factor; if (!Array.isArray(c4[inp.terrain])) throw new Error('ลม: ยังไม่ได้เลือกสภาพภูมิประเทศ');
    const ce = interp(Math.max(h, c4.h_m[0]), c4.h_m, c4[inp.terrain]), k = ce * inp.Iw, V = String(Math.trunc(inp.V50)); if (!T.appC.C1_case1[V]) throw new Error(`ลม: ไม่มีความเร็วลม ${V} ในตารางภาคผนวก ค (มี 25 27 29 30)`);
    const B1 = T.B1.fig_B1_main_frame, pB = B1.case1_wind_perpendicular_to_ridge, rowsB = Object.entries(pB.slope_deg).map(([s, v]) => Object.assign({ slope: s }, Object.fromEntries(pB.zones.map((q, i) => [q, v[i]])))), c2 = B1.case2_wind_parallel_to_ridge_all_slopes, par = Object.fromEntries(c2.zones.map((q, i) => [q, c2.values[i]]));
    const share = (zw, zl, perp) => { const a = perp ? bySlope(rowsB, slope, zw) : par[zw], b = perp ? bySlope(rowsB, slope, zl) : par[zl]; return a / (a - b); };
    const gname = (axis, c) => { const q = (m.grids || []).find(x => x.axis === axis && Math.abs(x.coord - c) < 0.01); return q ? q.name : axis.toLowerCase() + f2(c); };
    const ext = { X: [x0, x1, Math.min(...ox), Math.max(...ox)], Y: [y0, y1, Math.min(...oy), Math.max(...oy)] }, pats = [], zones = [];
    for (const [suf, tab, lcA, lcB] of VARIANTS[inp.cpi_case]) for (const wa of ['X', 'Y']) {
      const perp = wa !== ra, ba = wa === 'X' ? 'Y' : 'X', lc = perp ? lcA : lcB, rws = T.appC[tab][V].filter(q => q.load_case === lc);
      if (perp && slope >= 30) out.warn.push('ลม: หลังคาชัน ≥ 30° มี load case ทางเลือก (lc2) — รุ่นนี้ยังไม่ใส่');
      const val = q => (perp ? bySlope(rws, slope, q) : rws[0][q]) * k;
      for (const sgn of [1, -1]) {
        const [a0, a1, ra0, ra1] = ext[wa], [b0, b1, rb0, rb1] = ext[ba], wf = sgn > 0 ? a0 : a1, lf = sgn > 0 ? a1 : a0;
        for (const c of [0, 1]) {
          const cn = [gname(wa, wf), gname(ba, [b0, b1][c])], pid = `W${wa}${cn[0]}${cn[1]}${suf}`;
          pats.push({ id: pid, kind: 'wind', axis: wa, sign: sgn, perp_ridge: perp, corner: cn, internal: suf || '-', table: tab, load_case: lc });
          const rect = ([p0, p1], [q0, q1]) => (wa === 'X' ? [p0, q0, p1, q1] : [q0, p0, q1, p1]);
          const add = (on, zone, v, o) => { if (Math.abs(v) >= 1e-9) zones.push(Object.assign({ id: `WZ-${pid}-${on}-${zone}`, pattern: pid, on, zone, value: rd(v, 3) }, o)); };
          const faces = (zs, rE, rN) => zs.forEach(([zn, zl]) => { const s = share(zn, zl, perp), rg = zn.endsWith('E') ? rE : rN; if (rg[1] <= rg[0] + 1e-6) return; add('face', zn, val(zn) * s, { axis: wa, at: wf, range: rg.slice() }); add('face', zl, -val(zn) * (1 - s), { axis: wa, at: lf, range: rg.slice() }); });
          if (perp) {
            const Eb = c === 0 ? [rb0, b0 + yE] : [b1 - yE, rb1], Nb = c === 0 ? [b0 + yE, rb1] : [rb0, b1 - yE], mid = (a0 + a1) / 2, wh = sgn > 0 ? [ra0, mid] : [mid, ra1], lh = sgn > 0 ? [mid, ra1] : [ra0, mid];
            for (const [zn, half] of [['2', wh], ['3', lh]]) { add('roof', zn + 'E', val(zn + 'E'), { target: r.id, rect: rect(half, Eb) }); if (Nb[1] > Nb[0] + 1e-6) add('roof', zn, val(zn), { target: r.id, rect: rect(half, Nb) }); }
            faces([['1', '4'], ['1E', '4E']], [Math.max(b0, Eb[0]), Math.min(b1, Eb[1])], [Math.max(b0, Nb[0]), Math.min(b1, Nb[1])]);
          } else {
            const Ea = sgn > 0 ? [ra0, a0 + yE] : [a1 - yE, ra1], Na = sgn > 0 ? [a0 + yE, ra1] : [ra0, a1 - yE], mid = (b0 + b1) / 2, ch = c === 0 ? [rb0, mid] : [mid, rb1], oh = c === 0 ? [mid, rb1] : [rb0, mid];
            for (const [zn, half] of [['2', ch], ['3', oh]]) { add('roof', zn + 'E', val(zn + 'E'), { target: r.id, rect: rect(Ea, half) }); if (Na[1] > Na[0] + 1e-6) add('roof', zn, val(zn), { target: r.id, rect: rect(Na, half) }); }
            faces([['5', '6'], ['5E', '6E']], c === 0 ? [b0, Math.min(b1, b0 + yE)] : [Math.max(b0, b1 - yE), b1], c === 0 ? [b0 + yE, b1] : [b0, b1 - yE]);
          }
        }
      }
    }
    const derived = { Ds: rd(Ds, 3), Lx: rd(Lx, 3), Ly: rd(Ly, 3), h: rd(h, 3), h_rule: hWhy, z: rd(z, 3), y_E: rd(yE, 3), Ce_C4: rd(ce, 4), factor: rd(k, 4), ridge: ra, slope, table_V: V, faces: { X: [x0, x1], Y: [y0, y1] }, ref: 'มยผ.1311-50 ภาคผนวก ค ตาราง ค-1..ค-4 + รูป ข.1 (wind_1311.json)' };
    out.notes.push(`ลม: h ${f2(h)} ม. (${hWhy}) · Ds ${f2(Ds)} · z ${f2(z)} · y ${f2(yE)} ม. · ค-4 ${inp.terrain} = ${ce.toFixed(3)} × Iw ${f2(inp.Iw)} → ×${k.toFixed(3)} ของตาราง V${V}`);
    out.notes.push(`ลม: ${pats.length} กลุ่ม (4 มุมต้นลม × ตั้งฉาก/ขนานสัน × Cpi) · ไม่คิดแรงใต้ชายคายื่น · ฐานรากใช้ 70% ของแรงลม (ข.1)`);
    return { pats, zones, derived };
  }

  // ------------------------------------------------------------------ ชุดผสม
  /** WSD: D · D+L · D+Lr · D+.75L+.75Lr · D+W · D+.75(L+Lr)+.75W · .6D+W — แผ่นดินไหวและชนิดอื่นไม่รวม ให้ผู้ใช้เพิ่มเอง */
  function stdCombos(P) {
    const of = (...k) => P.filter(p => k.includes(p.kind)).map(p => p.id), D = of('dead', 'super_dead'), L = of('live'), R = of('roof_live'), W = of('wind'), out = [];
    const fac = (...q) => Object.assign({}, ...q.map(([ids, f]) => Object.fromEntries(ids.map(i => [i, f])))), nm = (ids, f) => ids.map(i => '+' + f + i).join(''), add = (id, factors, ref) => out.push({ id, method: 'WSD', factors, ref });
    if (!D.length) return out;
    add('D', fac([D, 1]), 'น้ำหนักคงที่ (ตรวจแรงปฏิกิริยา)'); if (L.length) add('D' + nm(L, ''), fac([D, 1], [L, 1]), 'WSD D+L'); if (R.length) add('D' + nm(R, ''), fac([D, 1], [R, 1]), 'WSD D+Lr');
    if (L.length && R.length) add('D' + nm(L, '.75') + nm(R, '.75'), fac([D, 1], [L, 0.75], [R, 0.75]), 'WSD D+0.75L+0.75Lr');
    for (const w of W) {
      add('D+' + w, fac([D, 1], [[w], 1]), 'WSD D+W');
      if (L.length || R.length) add('D' + nm(L, '.75') + nm(R, '.75') + '+.75' + w, fac([D, 1], [L, 0.75], [R, 0.75], [[w], 0.75]), `WSD D${L.length ? '+0.75L' : ''}${R.length ? '+0.75Lr' : ''}+0.75W`);
      add('.6D+' + w, fac([D, 0.6], [[w], 1]), 'WSD 0.6D+W');
    }
    return out;
  }

  function run(m, o) {
    const items = Object.fromEntries(o.lib.items.map(x => [x.key, x])), opt = { wallW: o.wallW || {}, roofW: o.roofW || {} }, out = { area: [], mem: [], notes: [], warn: [], miss: [] };
    roofLoads(m, o.lib, items, opt, out); wallLoads(m, items, opt, out);
    const loads = { patterns: [{ id: 'DL', kind: 'dead', self_weight: true }, { id: 'SDL', kind: 'super_dead' }, { id: 'LR', kind: 'roof_live' }], area_loads: out.area, member_loads: out.mem };
    if (o.wind) { const w = wind(m, o.wind, o.tables, out); loads.patterns.push(...w.pats); loads.wind = { input: o.wind, derived: w.derived, zones: w.zones }; }
    else out.notes.push('ยังไม่มีข้อมูลลมของโครงการ (loads.wind.input) — ไม่ใส่ลม');
    return { loads, combos: stdCombos(loads.patterns), notes: out.notes, warn: out.warn, miss: out.miss };
  }
  return { run, stdCombos, windWhy, wallKey };
});

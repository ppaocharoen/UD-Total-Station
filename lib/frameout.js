/* UD Total Station — ผลวิเคราะห์สำหรับหน้าจอ: แรงตามแนวชิ้น ค่าสูงสุดทุกชุดผสม แรงลงฐาน การแอ่นตัว (จาก lib/frame3d.js)
 * run({ model, combos }) → ถ้าไม่ผ่าน { ok: false, err } · ผ่าน = ออบเจกต์ผล (คำนวณค่ารายกรณีครั้งเดียว แล้วรวมเชิงเส้นตามชุดผสม)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./frame3d.js'));
  else root.FrameOut = factory(root.Frame3D);
})(typeof self !== 'undefined' ? self : this, function (F3) {
  'use strict';
  const C = F3.COMP;
  function run(b, opt = {}) {
    const r = F3.solve(b.model); if (!r.ok) return r;
    const combos = Object.keys(b.combos || {}).length ? b.combos : Object.fromEntries(r.cases.map(c => [c, { [c]: 1 }])), names = Object.keys(combos);
    const pick = c => combos[c] || { [c]: 1 }, step = opt.step || 0.25, st = {}, FC = {}, SH = {}, chord = {};
    for (const id in r.frames) st[id] = r.stations(id, step);
    /** แรงของกรณี c ตามสถานี: Float64Array ยาว 6 × จำนวนสถานี */
    const caseF = (id, c) => { const k = id + '\u0001' + c; if (!FC[k]) { const a = FC[k] = new Float64Array(st[id].length * 6); st[id].forEach((s, i) => a.set(r.segForce(s.e, s.sx, c), i * 6)); } return FC[k]; };
    const caseS = (id, c) => { const k = id + '\u0001' + c; return SH[k] || (SH[k] = r.shape(id, c, step)); };
    const sum = (id, c, fn, n) => { const o = new Float64Array(n), f = pick(c); for (const k in f) if (f[k]) { const a = fn(k); for (let i = 0; i < n; i++) o[i] += f[k] * a[i]; } return o; };
    const forces = (id, c) => sum(id, c, k => caseF(id, k), st[id].length * 6);
    /** แผนภาพ [{ x, v }] ของแรง comp (P V2 V3 T M2 M3) */
    const diagram = (id, c, comp) => { const a = forces(id, c), q = C.indexOf(comp); return st[id].map((s, i) => ({ x: s.x, v: a[i * 6 + q] })); };
    /** รูปแอ่น [{ x, u: [ux, uy, uz], d }] · d = ระยะแอ่นตั้งฉากชิ้น เทียบเส้นตรงระหว่างปลายชิ้นหลังเคลื่อนที่ (ม.) */
    const shape = (id, c) => {
      const f = pick(c); let o = null;
      for (const k in f) if (f[k]) { const s = caseS(id, k); if (!o) o = s.map(p => ({ x: p.x, u: [0, 0, 0] })); s.forEach((p, i) => { for (let q = 0; q < 3; q++) o[i].u[q] += f[k] * p.u[q]; }); }
      if (!o) o = caseS(id, r.cases[0]).map(p => ({ x: p.x, u: [0, 0, 0] }));
      const L = r.frames[id].L, a = o[0].u, z = o[o.length - 1].u, e = r.frames[id].R;
      o.forEach(p => { const w = p.u.map((v, q) => v - a[q] - (z[q] - a[q]) * p.x / L), y = [1, 2].map(k => w[0] * e[k][0] + w[1] * e[k][1] + w[2] * e[k][2]); p.d = Math.hypot(y[0], y[1]); });
      return o;
    };
    const ENV = {};
    /** ค่าสูงสุด/ต่ำสุดทุกชุดผสม { P: { max, min, xmax, xmin, cmax, cmin }, … } */
    const env = id => {
      if (ENV[id]) return ENV[id]; const o = ENV[id] = {}; C.forEach(k => { o[k] = { max: -Infinity, min: Infinity }; });
      for (const c of names) { const a = forces(id, c); st[id].forEach((s, i) => C.forEach((k, q) => { const v = a[i * 6 + q], e = o[k]; if (v > e.max) { e.max = v; e.xmax = s.x; e.cmax = c; } if (v < e.min) { e.min = v; e.xmin = s.x; e.cmin = c; } }));
        // ยอดโมเมนต์ระหว่างสถานี: จุดที่แรงเฉือนเป็นศูนย์ (แม่นตรงเมื่อน้ำหนักแผ่สม่ำเสมอ)
        for (const [k, q, h] of [['M3', 5, 1], ['M2', 4, 2]]) for (let i = 0; i + 1 < st[id].length; i++) {
          const dx = st[id][i + 1].x - st[id][i].x, v0 = a[i * 6 + h], v1 = a[i * 6 + 6 + h]; if (dx < 1e-6 || v0 * v1 >= 0) continue;
          const t = v0 / (v0 - v1) * dx, m = a[i * 6 + q] - v0 * t / 2, e = o[k], x = st[id][i].x + t; if (m > e.max) { e.max = m; e.xmax = x; e.cmax = c; } if (m < e.min) { e.min = m; e.xmin = x; e.cmin = c; }
        } }
      return o;
    };
    /** แอ่นมากสุดของชิ้นทุกชุดผสม { d, x, c, ratio: L/d } */
    const defl = id => { if (chord[id]) return chord[id]; let b2 = { d: 0, x: 0, c: names[0] }; for (const c of names) for (const p of shape(id, c)) if (p.d > b2.d) b2 = { d: p.d, x: p.x, c }; return (chord[id] = Object.assign(b2, { ratio: b2.d > 1e-9 ? r.frames[id].L / b2.d : Infinity })); };
    const react = (j, c) => r.combine(pick(c), k => r.react(j, k)) || [0, 0, 0, 0, 0, 0], disp = (j, c) => r.combine(pick(c), k => r.disp(j, k)) || [0, 0, 0, 0, 0, 0];
    const REAL = Object.keys(b.model.supports).filter(j => !(b.model.plane || []).includes(j));   // จุดรองรับจริง (ไม่นับจุดที่ยึดออกนอกระนาบของโครง 2 มิติ)
    /** แรงลงฐานทุกจุด [{ joint, max, cmax, min, cmin, H, cH, M, cM }] (ก. กดลงเป็นบวก) */
    const reactions = () => REAL.map(j => {
      const o = { joint: j, max: -Infinity, min: Infinity, H: 0, M: 0, cH: names[0], cM: names[0] };
      for (const c of names) { const v = react(j, c), H = Math.hypot(v[0], v[1]), M = Math.hypot(v[3], v[4]); if (v[2] > o.max) { o.max = v[2]; o.cmax = c; } if (v[2] < o.min) { o.min = v[2]; o.cmin = c; } if (H > o.H) { o.H = H; o.cH = c; } if (M > o.M) { o.M = M; o.cM = c; } }
      return o;
    });
    /** ตำแหน่งที่เคลื่อนที่มากสุดทุกชุดผสม รวมกลางช่วง { d, id, x, c } · axis: 'z' แนวดิ่ง 'h' แนวราบ */
    const DR = {}, drift = axis => {
      if (DR[axis]) return DR[axis]; let o = { d: 0, id: '', x: 0, c: names[0] };
      for (const id in r.frames) for (const c of names) for (const p of shape(id, c)) { const d = axis === 'z' ? Math.abs(p.u[2]) : Math.hypot(p.u[0], p.u[1]); if (d > o.d + 1e-9) o = { d, id, x: p.x, c }; }
      return (DR[axis] = o);
    };
    /** แผนภาพขอบเขตทุกชุดผสม [{ x, max, min }] */
    const EL = {}, envLine = (id, comp) => { const k = id + '\u0001' + comp; if (EL[k]) return EL[k]; const o = st[id].map(s => ({ x: s.x, max: -Infinity, min: Infinity })); for (const c of names) diagram(id, c, comp).forEach((p, i) => { if (p.v > o[i].max) o[i].max = p.v; if (p.v < o[i].min) o[i].min = p.v; }); return (EL[k] = o); };
    /** ขอบเขต M3 และ V2 แบบละเอียดสำหรับเขียน BMD/SFD: ระหว่างสถานีแรงเฉือนเป็นเส้นตรง โมเมนต์เป็นเส้นโค้งที่มีความชันเท่าแรงเฉือน (dM/dx = −V2) → { M3: [{ x, max, min }], V2: […] } · n = ช่วงย่อยต่อสถานี */
    const fine = (id, n = 10) => {
      const X = []; st[id].forEach((s, i) => { X.push([i, 0, s.x]); const nx = st[id][i + 1]; if (nx && nx.x - s.x > 1e-6) for (let k = 1; k < n; k++) X.push([i, k / n, s.x + (nx.x - s.x) * k / n]); });
      const mk = () => X.map(p => ({ x: p[2], max: -Infinity, min: Infinity })), o = { M3: mk(), V2: mk() }, put = (e, v) => { if (v > e.max) e.max = v; if (v < e.min) e.min = v; };
      for (const c of names) { const a = forces(id, c); X.forEach(([i, t], j) => {
        const m0 = a[i * 6 + 5], v0 = a[i * 6 + 1]; if (!t) { put(o.M3[j], m0); put(o.V2[j], v0); return; }
        const m1 = a[i * 6 + 11], v1 = a[i * 6 + 7], h = st[id][i + 1].x - st[id][i].x, t2 = t * t, t3 = t2 * t;
        put(o.V2[j], v0 + (v1 - v0) * t); put(o.M3[j], (2 * t3 - 3 * t2 + 1) * m0 - (t3 - 2 * t2 + t) * h * v0 + (3 * t2 - 2 * t3) * m1 - (t3 - t2) * h * v1); }); }
      return o;
    };
    return { ok: true, err: [], fine, r, combos, names, cases: r.cases, st, forces, diagram, shape, env, defl, react, disp, reactions, drift, envLine, supports: REAL, balance: r.balance };
  }
  const STEEL = ['steel_column', 'steel_beam', 'rafter', 'purlin', 'ridge', 'hip', 'valley', 'truss_chord', 'truss_web', 'brace', 'sag_rod'];
  const rd = (x, n) => { const v = Math.round(x * 10 ** n) / 10 ** n; return v || 0; };
  /** สถานีวิกฤตของชิ้นเหล็กในชุดเดียว — กติกาเดียวกับ steel_rows ใน tools/sap_results.py · rows = [[x, P, V2, V3, T, M2, M3]] at = ระยะของจุดต่อ */
  function steelRows(rows, at) {
    if (!rows.length) return [];
    const keep = new Set([0, rows.length - 1]), best = fn => { let k = 0; rows.forEach((r, i) => { if (fn(r) > fn(rows[k])) k = i; }); keep.add(k); };
    rows.forEach((r, i) => { if (at.some(a => Math.abs(r[0] - a) < 2e-3)) keep.add(i); });
    const mx = k => Math.max(...rows.map(r => Math.abs(r[k]))) || 1, m2 = mx(5), m3 = mx(6);
    for (const k of [1, 5, 6]) { best(r => r[k]); best(r => -r[k]); }
    for (const k of [2, 3]) best(r => Math.abs(r[k]));
    best(r => Math.abs(r[6]) / m3 + Math.abs(r[5]) / m2);
    const out = [], seen = new Set();
    [...keep].sort((a, b) => a - b).forEach(i => { const o = rows[i].map((v, k) => rd(v, k ? 2 : 4)), key = o.join(); if (!seen.has(key)) { seen.add(key); out.push(o); } });
    return out;
  }
  /** ผลในรูปแบบเดียวกับ results ของ .bm.json (tools/sap_results.py) ให้หน้าออกแบบใช้แทนผล SAP ได้
   * m = โมเดล .bm.json · b = Bm2Frame.build(m) · R = run(b) — ไม่แก้ m */
  function toResults(m, b, R) {
    const type = Object.fromEntries((m.members || []).map(x => [x.id, x.type])), nodes = new Set((m.nodes || []).map(n => n.id)), J = b.model.joints;
    const o = { engine: 'web', stale: false, cases_used: R.names.slice(), members: {}, reactions: {}, by_combo: {}, steel_combo: {}, frame_joints: {}, body: b.body || {}, aux_joints: {}, merged: b.merged || {}, displacements: {} };
    for (const id in R.r.frames) {
      const f = R.r.frames[id], E = R.env(id), e = o.members[id] = {}, js = [f.seg[0].i, ...f.seg.map(s => s.j)], n = R.st[id].length;
      C.forEach(k => { const v = E[k]; e[k] = { max: rd(v.max, 4), min: rd(v.min, 4), at_max: rd(v.xmax, 4), at_min: rd(v.xmin, 4), combo_max: v.cmax, combo_min: v.cmin }; });
      const steel = STEEL.includes(type[id]), col = type[id] === 'column'; if (steel && js.length > 2) o.frame_joints[id] = js; if (!steel && !col) continue;
      const at = js.length > 2 ? [0, ...f.seg.map(s => s.s0 + s.L)] : [];
      for (const c of R.names) {
        const a = R.forces(id, c), row = i => Array.from(a.subarray(i * 6, i * 6 + 6)), end = i => { const v = row(i); return [v[0], v[4], v[5]].map(x => rd(x, 4)); };
        if (col) (o.by_combo[id] = o.by_combo[id] || {})[c] = { i: end(0), j: end(n - 1) };
        else (o.steel_combo[id] = o.steel_combo[id] || {})[c] = steelRows(R.st[id].map((s, i) => [s.x, ...row(i)]), at);
      }
    }
    for (const j of R.supports) { o.reactions[j] = {}; for (const c of new Set([...R.cases, ...R.names])) o.reactions[j][c] = R.react(j, c).map(v => rd(v, 4)); }
    const used = new Set(Object.values(R.r.frames).flatMap(f => f.seg.flatMap(s => [s.i, s.j]))); Object.keys(o.body).forEach(j => used.add(j));
    for (const j of used) { if (!nodes.has(j)) o.aux_joints[j] = J[j].map(v => rd(v, 4)); o.displacements[j] = {}; for (const c of R.names) o.displacements[j][c] = R.disp(j, c).slice(0, 3).map(v => rd(v, 6)); }
    return o;
  }
  return { run, toResults };
});

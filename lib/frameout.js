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
    const JT = [...new Set(Object.values(r.frames).flatMap(f => f.seg.flatMap(e => [e.i, e.j])))];
    /** จุดที่เคลื่อนที่มากสุดทุกชุดผสม { joint, d, c } · axis: 'z' แนวดิ่ง 'h' แนวราบ */
    const DR = {}, drift = axis => { if (DR[axis]) return DR[axis]; let o = { d: 0, joint: '', c: names[0] }; for (const j of JT) { const cs = Object.fromEntries(r.cases.map(k => [k, r.disp(j, k)])); for (const c of names) { const v = r.combine(pick(c), k => cs[k]) || [0, 0, 0], d = axis === 'z' ? Math.abs(v[2]) : Math.hypot(v[0], v[1]); if (d > o.d) o = { joint: j, d, c }; } } return (DR[axis] = o); };
    /** แผนภาพขอบเขตทุกชุดผสม [{ x, max, min }] */
    const EL = {}, envLine = (id, comp) => { const k = id + '\u0001' + comp; if (EL[k]) return EL[k]; const o = st[id].map(s => ({ x: s.x, max: -Infinity, min: Infinity })); for (const c of names) diagram(id, c, comp).forEach((p, i) => { if (p.v > o[i].max) o[i].max = p.v; if (p.v < o[i].min) o[i].min = p.v; }); return (EL[k] = o); };
    return { ok: true, err: [], r, combos, names, cases: r.cases, st, forces, diagram, shape, env, defl, react, disp, reactions, drift, envLine, supports: REAL, balance: r.balance };
  }
  return { run };
});

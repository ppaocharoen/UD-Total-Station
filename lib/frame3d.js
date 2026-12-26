/* UD Total Station — ตัววิเคราะห์โครงข้อแข็ง 3 มิติ (เชิงเส้น ลำดับหนึ่ง) · แท็บวิเคราะห์โครงสร้าง ก้อน 1
 * วิธี: direct stiffness ชิ้นส่วนคาน Timoshenko (คิดการเสียรูปจากแรงเฉือนเหมือน SAP2000) · เมทริกซ์สมมาตรเก็บแบบ skyline แก้ด้วย Cholesky
 * ใช้ในเบราว์เซอร์ได้โดยไม่ต้องมีเซิร์ฟเวอร์ · ทดสอบ: node tools/test_frame3d.js (สูตรปิด + เทียบผล SAP2000 ของ ท12 ทุกชุดผสม)
 *
 * ไม่รวม: P-Delta โครงสร้างไม่เชิงเส้น แผ่นดินไหว การโก่งเดาะ พื้นแผ่น (น้ำหนักพื้นต้องแปลงเป็นน้ำหนักบนคานก่อน)
 *
 * หน่วย: กก., ม. (E, G เป็น กก./ตร.ม.)
 * แกนและเครื่องหมายตาม SAP2000
 *   แกน 1 = i → j · แกน 2 = ในระนาบตั้ง ชี้ขึ้น (ชิ้นตั้งฉากพื้น: แกน 2 = +X) · แกน 3 = 1 × 2 · ang = หมุนแกน 2, 3 รอบแกน 1 (องศา)
 *   P ดึงเป็นบวก · M3 บวก = แอ่นลง (ดึงด้านลบของแกน 2) · dM3/dx = −V2 · dM2/dx = −V3
 *
 * model = {
 *   joints:   { id: [x, y, z] },
 *   secs:     { id: { A, I33, I22, J, A2, A3, E, G, w } }            w = น้ำหนักต่อปริมาตร กก./ลบ.ม.
 *             e3 (ไม่บังคับ) = ระยะจากศูนย์ถ่วงถึงศูนย์กลางแรงเฉือนตามแกน 3 — หน้าตัด C บิดตัวเพราะน้ำหนักผ่านศูนย์ถ่วง (SAP คิดเหมือนกัน)
 *   frames:   [{ id, i, j, sec, ang?, off?: [dx, dy, dz], rel?: { i: ['M3', ...], j: [...] } }]
 *             off = ระยะจากเส้นจุดต่อถึงแกนหน้าตัด (แกนโลก) เช่น คาน คสล. ที่เส้นอยู่หลังคาน = [0, 0, −h/2]
 *   supports: { joint: [ux, uy, uz, rx, ry, rz] }                    true = ยึด
 *   bodies:   [[joint, ...]]                                         จุดที่ขยับไปด้วยกันแบบวัตถุแข็ง
 *   cases:    ['DL', ...]    selfw: { DL: 1 }
 *   loads:    [{ case, frame, dir, a, b, wa, wb } | { case, frame, dir, a, P }]   ระยะ a, b จากปลาย i
 *             dir = 'X' 'Y' 'Z' 'G' (ลง) 'GP' (ลง คิดต่อความยาวราบ) '1' '2' '3' (แกนชิ้น)
 *   jloads:   [{ case, joint, F: [Fx, Fy, Fz, Mx, My, Mz] }]
 * }
 * จุดต่อที่อยู่บนแนวชิ้นส่วน (เยื้องไม่เกิน 1 มม.) ถือว่าต่อกับชิ้นนั้น — แบ่งช่วงให้เองเหมือน auto mesh ของ SAP
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Frame3D = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DOF = ['U1', 'U2', 'U3', 'R1', 'R2', 'R3'], COMP = ['P', 'V2', 'V3', 'T', 'M2', 'M3'];
  const MESH_TOL = 1e-3, PIVOT_TOL = 1e-9;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const unit = a => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };
  const zeros = (r, c) => Array.from({ length: r }, () => new Float64Array(c));
  // Gauss 3 จุด — แม่นตรงสำหรับน้ำหนักเส้นตรง × ฟังก์ชันรูปร่างกำลังสาม
  const GAUSS = [[-Math.sqrt(0.6), 5 / 9], [0, 8 / 9], [Math.sqrt(0.6), 5 / 9]];

  // ------------------------------------------------------------------ ค่าหน้าตัด
  const section = {
    /** คอนกรีตสี่เหลี่ยม b × h (h ตามแกน 2) */
    rect(b, h) {
      const a = Math.max(b, h), c = Math.min(b, h);
      return { A: b * h, I33: b * h ** 3 / 12, I22: h * b ** 3 / 12, J: a * c ** 3 * (1 / 3 - 0.21 * c / a * (1 - c ** 4 / (12 * a ** 4))), A2: b * h * 5 / 6, A3: b * h * 5 / 6 };
    },
    circle(d) {
      const A = Math.PI * d * d / 4, I = Math.PI * d ** 4 / 64;
      return { A, I33: I, I22: I, J: 2 * I, A2: 0.9 * A, A3: 0.9 * A };
    },
    /** กล่อง b × h หนา t (มุมฉาก) */
    box(b, h, t) {
      const bi = b - 2 * t, hi = h - 2 * t;
      return { A: b * h - bi * hi, I33: (b * h ** 3 - bi * hi ** 3) / 12, I22: (h * b ** 3 - hi * bi ** 3) / 12,
        J: 2 * t * (b - t) ** 2 * (h - t) ** 2 / (b + h - 2 * t), A2: 2 * h * t, A3: 2 * b * t };
    },
    /** C มีขอบ h × b × c × t · มุมนอกโค้งรัศมี t (พื้นที่ตรงกับ SAP2000) · เอวอยู่ด้าน +3 ปากหันด้าน −3 เหมือน SAP */
    lippedC(h, b, c, t) {
      const R = [[0, t, -h / 2, h / 2], [t, b, h / 2 - t, h / 2], [t, b, -h / 2, -h / 2 + t]];
      if (c) R.push([b - t, b, h / 2 - c, h / 2 - t], [b - t, b, -h / 2 + t, -h / 2 + c]);
      const n = c ? 4 : 2, k = (1 - Math.PI / 4) * t * t, e = 0.2234 * t;   // เนื้อที่หายไปต่อมุม และระยะจากขอบนอกถึงศูนย์ถ่วงของส่วนนั้น
      const xs = c ? [e, e, b - e, b - e] : [e, e], ar = r => (r[1] - r[0]) * (r[3] - r[2]);
      const A = R.reduce((s, r) => s + ar(r), 0) - n * k;
      const xc = (R.reduce((s, r) => s + ar(r) * (r[0] + r[1]) / 2, 0) - k * xs.reduce((s, x) => s + x, 0)) / A;
      // ศูนย์กลางแรงเฉือนอยู่หลังเอว ระยะ m จากแนวกลางเอว (สูตร AISI หน้าตัด C มีขอบ)
      const p = h - t, q = b - t, r = c ? c - t / 2 : 0;
      const m = q * (3 * p * p * q + r * (6 * p * p - 8 * r * r)) / (p ** 3 + 6 * p * p * q + r * (8 * r * r - 12 * p * r + 6 * p * p));
      return { A, e3: xc - t / 2 + m, I33: R.reduce((s, r) => s + (r[1] - r[0]) * (r[3] ** 3 - r[2] ** 3) / 3, 0) - n * k * (h / 2 - e) ** 2,
        I22: R.reduce((s, r) => s + (r[3] - r[2]) * ((r[1] - xc) ** 3 - (r[0] - xc) ** 3) / 3, 0) - k * xs.reduce((s, x) => s + (x - xc) ** 2, 0),
        J: A * t * t / 3, A2: (h - 2 * t) * t, A3: 2 * (b - 2 * t) * t };
    }
  };

  /** แกนประจำชิ้น [e1, e2, e3] ตามค่าตั้งต้นของ SAP2000 */
  function axes(a, b, ang) {
    const e1 = unit(sub(b, a));
    let e2 = Math.hypot(e1[0], e1[1]) < 1e-3 ? unit(sub([1, 0, 0], e1.map(x => x * e1[0]))) : unit(cross(cross(e1, [0, 0, 1]), e1));
    let e3 = cross(e1, e2);
    if (ang) { const c = Math.cos(ang * Math.PI / 180), s = Math.sin(ang * Math.PI / 180); e2 = e2.map((x, k) => c * x + s * e3[k]); e3 = cross(e1, e2); }
    return [e1, e2, e3];
  }

  /** ฟังก์ชันรูปร่างคาน Timoshenko [v1, θ1, v2, θ2] · ph = 12EI/(G·As·L²) */
  function shape(x, L, ph) {
    const s = x / L, d = 1 / (1 + ph), s2 = s * s, s3 = s2 * s;
    return [d * (1 - 3 * s2 + 2 * s3 + ph * (1 - s)), L * d * (s - 2 * s2 + s3 + ph / 2 * (s - s2)), d * (3 * s2 - 2 * s3 + ph * s), L * d * (-s2 + s3 - ph / 2 * (s - s2))];
  }
  function stiffness(s, L) {
    const k = zeros(12, 12), add = (i, j, v) => { k[i][j] += v; if (i !== j) k[j][i] += v; };
    const ea = s.E * s.A / L, gj = s.G * s.J / L;
    add(0, 0, ea); add(6, 6, ea); add(0, 6, -ea); add(3, 3, gj); add(9, 9, gj); add(3, 9, -gj);
    const bend = (I, ph, v1, r1, v2, r2, sg) => {
      const c = s.E * I / (L ** 3 * (1 + ph));
      add(v1, v1, 12 * c); add(v2, v2, 12 * c); add(v1, v2, -12 * c);
      add(v1, r1, sg * 6 * L * c); add(v1, r2, sg * 6 * L * c); add(v2, r1, -sg * 6 * L * c); add(v2, r2, -sg * 6 * L * c);
      add(r1, r1, (4 + ph) * L * L * c); add(r2, r2, (4 + ph) * L * L * c); add(r1, r2, (2 - ph) * L * L * c);
    };
    const p3 = 12 * s.E * s.I33 / (s.G * s.A2 * L * L), p2 = 12 * s.E * s.I22 / (s.G * s.A3 * L * L);
    bend(s.I33, p3, 1, 5, 7, 11, 1); bend(s.I22, p2, 2, 4, 8, 10, -1);
    return { k, p3, p2 };
  }

  /** ตรวจข้อมูลก่อนคำนวณ → ข้อความผิดพลาด (ว่าง = ผ่าน) */
  function check(m) {
    const err = [], J = m.joints || {}, ids = new Set();
    for (const [id, p] of Object.entries(J)) if (!Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite)) err.push(`จุด ${id}: พิกัดไม่ครบ`);
    if (!(m.frames || []).length) err.push('ยังไม่มีชิ้นส่วน');
    for (const f of m.frames || []) {
      if (ids.has(f.id)) err.push(`ชิ้น ${f.id}: ชื่อซ้ำ`); ids.add(f.id);
      if (!J[f.i] || !J[f.j]) { err.push(`ชิ้น ${f.id}: ไม่พบจุดปลาย`); continue; }
      if (len(sub(J[f.i], J[f.j])) < MESH_TOL) err.push(`ชิ้น ${f.id}: ยาวศูนย์`);
      const s = (m.secs || {})[f.sec];
      if (!s) err.push(`ชิ้น ${f.id}: ไม่พบหน้าตัด ${f.sec}`);
      else for (const k of ['A', 'I33', 'I22', 'J', 'A2', 'A3', 'E', 'G']) if (!(s[k] > 0)) { err.push(`หน้าตัด ${f.sec}: ค่า ${k} ต้องมากกว่าศูนย์`); break; }
      for (const e of ['i', 'j']) for (const c of (f.rel || {})[e] || []) if (!COMP.includes(c)) err.push(`ชิ้น ${f.id}: ไม่รู้จักการปลดแรง ${c}`);
    }
    if (!Object.keys(m.supports || {}).length) err.push('ยังไม่มีจุดรองรับ');
    for (const j in m.supports || {}) if (!J[j]) err.push(`จุดรองรับ ${j}: ไม่พบจุด`);
    const cs = new Set(m.cases || []);
    if (!cs.size) err.push('ยังไม่มีกรณีน้ำหนัก');
    for (const q of m.loads || []) {
      if (!ids.has(q.frame)) err.push(`น้ำหนัก ${q.case}: ไม่พบชิ้น ${q.frame}`);
      if (!cs.has(q.case)) err.push(`น้ำหนักบน ${q.frame}: ไม่พบกรณี ${q.case}`);
      if (!/^(X|Y|Z|G|GP|[123])$/.test(q.dir)) err.push(`น้ำหนักบน ${q.frame}: ไม่รู้จักทิศ ${q.dir}`);
      if (!(q.P !== undefined ? [q.a, q.P] : [q.a, q.b, q.wa, q.wb]).every(Number.isFinite)) err.push(`น้ำหนักบน ${q.frame}: ตัวเลขไม่ครบ`);
    }
    for (const q of m.jloads || []) if (!J[q.joint] || !cs.has(q.case)) err.push(`น้ำหนักที่จุด ${q.joint}: ไม่พบจุดหรือกรณี ${q.case}`);
    return [...new Set(err)];
  }

  function solve(m) {
    const err = check(m);
    if (err.length) return { ok: false, err };
    const J = m.joints, F = {}, els = [], cases = m.cases;
    const used = new Set(); m.frames.forEach(f => { used.add(f.i); used.add(f.j); });
    (m.bodies || []).forEach(b => b.forEach(j => J[j] && used.add(j)));
    Object.keys(m.supports).forEach(j => used.add(j)); (m.jloads || []).forEach(q => used.add(q.joint));

    // ชิ้นส่วน + แบ่งช่วงที่จุดต่อบนแนวชิ้น
    for (const f of m.frames) {
      const a = J[f.i], b = J[f.j], R = axes(a, b, f.ang), L = len(sub(b, a)), at = [[0, f.i], [L, f.j]];
      for (const j in J) {
        if (j === f.i || j === f.j) continue;
        const v = sub(J[j], a), s = dot(v, R[0]);
        if (s > MESH_TOL && s < L - MESH_TOL && len(sub(v, R[0].map(x => x * s))) < MESH_TOL) { at.push([s, j]); used.add(j); }
      }
      at.sort((x, y) => x[0] - y[0]);
      const o = F[f.id] = { id: f.id, i: f.i, j: f.j, L, R, sec: m.secs[f.sec], off: f.off || null, seg: [], q: [] };
      for (let k = 0; k + 1 < at.length; k++) {
        const e = { f: o, s0: at[k][0], L: at[k + 1][0] - at[k][0], i: at[k][1], j: at[k + 1][1], rel: [], fe: {}, end: {}, ul: {} };
        if (k === 0) for (const c of (f.rel || {}).i || []) e.rel.push(COMP.indexOf(c));
        if (k + 2 === at.length) for (const c of (f.rel || {}).j || []) e.rel.push(6 + COMP.indexOf(c));
        o.seg.push(e); els.push(e);
      }
    }
    // น้ำหนัก → แกนประจำชิ้น
    const dirv = (f, d) => d === 'G' ? [0, 0, -1] : d === 'GP' ? [0, 0, -Math.hypot(f.R[0][0], f.R[0][1])] : d === 'X' ? [1, 0, 0] : d === 'Y' ? [0, 1, 0] : d === 'Z' ? [0, 0, 1] : f.R[+d - 1];
    const applied = Object.fromEntries(cases.map(c => [c, [0, 0, 0]]));
    const put = (f, q, dir) => { const g = dirv(f, dir), P = q.P !== undefined ? q.P : (q.wa + q.wb) / 2 * (q.b - q.a); q.v = f.R.map(r => dot(r, g)); f.q.push(q); for (let k = 0; k < 3; k++) applied[q.c][k] += P * g[k]; };
    for (const c in m.selfw || {}) if (applied[c] && m.selfw[c]) for (const f of Object.values(F)) { const w = f.sec.A * (f.sec.w || 0) * m.selfw[c]; if (w) put(f, { c, a: 0, b: f.L, wa: w, wb: w }, 'G'); }
    for (const l of m.loads || []) {
      const f = F[l.frame], tol = 1e-3;
      if (l.a < -tol || (l.P !== undefined ? l.a : l.b) > f.L + tol || (l.P === undefined && l.b < l.a)) return { ok: false, err: [`น้ำหนัก ${l.case} บน ${l.frame}: ตำแหน่งอยู่นอกชิ้น (ยาว ${f.L.toFixed(3)} ม.)`] };
      if (l.P !== undefined) put(f, { c: l.case, a: Math.min(Math.max(l.a, 0), f.L), P: l.P }, l.dir);
      else if (l.b - l.a > 1e-9) put(f, { c: l.case, a: l.a, b: l.b, wa: l.wa, wb: l.wb }, l.dir);
    }
    for (const q of m.jloads || []) for (let k = 0; k < 3; k++) applied[q.case][k] += q.F[k];
    /** แรงย่อยเทียบเท่า [ระยะในช่วง, แรง] ของน้ำหนัก q บนช่วง e จากต้นช่วงถึง x */
    const pieces = (e, q, x) => {
      const X = e.s0 + x;
      if (q.P !== undefined) return q.a >= e.s0 - 1e-9 && q.a < X - 1e-9 ? [[q.a - e.s0, q.P]] : [];
      const A = Math.max(q.a, e.s0), B = Math.min(q.b, X);
      if (B - A < 1e-12) return [];
      return GAUSS.map(([g, w]) => { const y = (A + B) / 2 + g * (B - A) / 2; return [y - e.s0, (q.wa + (q.wb - q.wa) * (y - q.a) / (q.b - q.a)) * w * (B - A) / 2]; });
    };

    // วัตถุแข็ง (union-find) — จุดหลัก = จุดรองรับถ้ามี
    const par = {}, find = x => { while (par[x] !== undefined) x = par[x]; return x; };
    for (const b of m.bodies || []) for (let k = 1; k < b.length; k++) {
      let p = find(b[0]), q = find(b[k]); if (p === q) continue;
      if (m.supports[q]) { if (m.supports[p]) return { ok: false, err: [`จุดรองรับ ${p} และ ${q} ผูกเป็นวัตถุแข็งเดียวกัน`] }; [p, q] = [q, p]; }
      par[q] = p;
    }
    // ลำดับจุด: reverse Cuthill–McKee ให้แถบเมทริกซ์แคบ
    const masters = [...new Set([...used].map(find))], adj = Object.fromEntries(masters.map(x => [x, new Set()]));
    els.forEach(e => { const a = find(e.i), b = find(e.j); if (a !== b) { adj[a].add(b); adj[b].add(a); } });
    const seen = new Set(), order = [], byDeg = (a, b) => adj[a].size - adj[b].size;
    for (const s of masters.slice().sort(byDeg)) {
      if (seen.has(s)) continue; seen.add(s);
      for (let q = [s], h = 0; h < q.length; h++) { order.push(q[h]); [...adj[q[h]]].filter(y => !seen.has(y)).sort(byDeg).forEach(y => { seen.add(y); q.push(y); }); }
    }
    order.reverse();
    const eq = {}, name = []; let n = 0;
    for (const j of order) eq[j] = DOF.map((d, k) => { if ((m.supports[j] || [])[k]) return -1; name.push([j, d]); return n++; });

    // เมทริกซ์ชิ้น + แรงปลายยึด
    for (const e of els) {
      const f = e.f, L = e.L, { k, p3, p2 } = stiffness(f.sec, L);
      for (const q of f.q) {
        const pts = q.P !== undefined ? (q.a >= e.s0 - 1e-9 && (q.a < e.s0 + L - 1e-9 || (e === f.seg[f.seg.length - 1] && q.a <= e.s0 + L + 1e-6)) ? [[Math.min(Math.max(q.a - e.s0, 0), L), q.P]] : []) : pieces(e, q, L);
        if (!pts.length) continue;
        const o = e.fe[q.c] = e.fe[q.c] || new Float64Array(12), v = q.v, mt = f.sec.e3 ? f.sec.e3 * v[1] : 0;
        for (const [x, P] of pts) {
          o[0] += P * v[0] * (1 - x / L); o[6] += P * v[0] * x / L; o[3] += P * mt * (1 - x / L); o[9] += P * mt * x / L;
          let h = shape(x, L, p3); o[1] += P * v[1] * h[0]; o[5] += P * v[1] * h[1]; o[7] += P * v[1] * h[2]; o[11] += P * v[1] * h[3];
          h = shape(x, L, p2); o[2] += P * v[2] * h[0]; o[4] -= P * v[2] * h[1]; o[8] += P * v[2] * h[2]; o[10] -= P * v[2] * h[3];
        }
      }
      // ปลดแรงปลายชิ้น: static condensation ทีละองศาอิสระ (เก็บแถวไว้คืนค่าการเคลื่อนที่ปลายชิ้น)
      e.cond = [];
      for (const r of e.rel) {
        const d = k[r][r];
        if (!(d > 1e-9 * Math.max(...k.map((row, i) => Math.abs(row[i]))))) return { ok: false, err: [`ชิ้น ${f.id}: ปลดแรงมากเกินไป ชิ้นส่วนไม่เสถียร`] };
        const row = Float64Array.from(k[r]), fr = {};
        for (const c in e.fe) { fr[c] = e.fe[c][r]; for (let i = 0; i < 12; i++) e.fe[c][i] -= row[i] / d * fr[c]; e.fe[c][r] = 0; }
        for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) k[i][j] -= row[i] * row[j] / d;
        for (let i = 0; i < 12; i++) k[i][r] = k[r][i] = 0;
        e.cond.push({ r, d, row, fr });
      }
      e.k = k;
      const Q = e.Q = zeros(12, 12);   // การเคลื่อนที่ปลายชิ้น (แกนชิ้น) = Q × การเคลื่อนที่จุดหลัก (แกนโลก)
      [[0, e.i], [6, e.j]].forEach(([o, j]) => {
        const r = sub(J[j], J[find(j)]); if (f.off) for (let c = 0; c < 3; c++) r[c] += f.off[c];
        for (let i = 0; i < 3; i++) { const w = cross(r, f.R[i]); for (let c = 0; c < 3; c++) { Q[o + i][o + c] = Q[o + 3 + i][o + 3 + c] = f.R[i][c]; Q[o + i][o + 3 + c] = w[c]; } }
      });
      if (f.sec.e3) for (const o of [0, 6]) for (let c = 0; c < 12; c++) Q[o + 1][c] -= f.sec.e3 * Q[o + 3][c];   // v ที่ศูนย์กลางแรงเฉือน = v ที่ศูนย์ถ่วง − e3·θ1
      e.eq = [...eq[find(e.i)], ...eq[find(e.j)]];
    }

    // ประกอบ + แยกตัวประกอบ
    const lo = Int32Array.from({ length: n }, (_, i) => i);
    for (const e of els) { const mn = Math.min(...e.eq.filter(i => i >= 0)); for (const i of e.eq) if (i >= 0 && mn < lo[i]) lo[i] = mn; }
    const K = Array.from(lo, (l, i) => new Float64Array(i - l + 1));
    for (const e of els) {
      const kq = zeros(12, 12);
      for (let i = 0; i < 12; i++) for (let k = 0; k < 12; k++) { const a = e.k[i][k]; if (a) for (let j = 0; j < 12; j++) kq[i][j] += a * e.Q[k][j]; }
      for (let i = 0; i < 12; i++) { const I = e.eq[i]; if (I < 0) continue; for (let j = 0; j < 12; j++) { const H = e.eq[j]; if (H < 0 || H > I) continue; let s = 0; for (let k = 0; k < 12; k++) s += e.Q[k][i] * kq[k][j]; K[I][H - lo[I]] += s; } }
    }
    for (let i = 0; i < n; i++) {
      const Ki = K[i], li = lo[i], d0 = Ki[i - li];
      for (let j = li; j <= i; j++) {
        const Kj = K[j], lj = lo[j]; let s = Ki[j - li];
        for (let k = Math.max(li, lj); k < j; k++) s -= Ki[k - li] * Kj[k - lj];
        if (j < i) Ki[j - li] = s / Kj[j - lj];
        else if (!(d0 > 0) || s <= PIVOT_TOL * d0) return { ok: false, unstable: { joint: name[i][0], dof: name[i][1] }, err: [`โครงสร้างไม่เสถียร: จุด ${name[i][0]} ขยับได้โดยไม่มีอะไรรั้ง (${name[i][1]}) ตรวจจุดรองรับ จุดต่อ และการปลดแรง`] };
        else Ki[i - li] = Math.sqrt(s);
      }
    }

    // แก้ทีละกรณี
    const U = {}, jl = {};
    for (const q of m.jloads || []) {
      const p = find(q.joint), r = sub(J[q.joint], J[p]), M = cross(r, q.F), t = (jl[q.case] = jl[q.case] || {})[p] = (jl[q.case][p] || [0, 0, 0, 0, 0, 0]);
      for (let k = 0; k < 6; k++) t[k] += (q.F[k] || 0) + (k > 2 ? M[k - 3] : 0);
    }
    for (const c of cases) {
      const b = new Float64Array(n);
      for (const e of els) { const o = e.fe[c]; if (o) for (let i = 0; i < 12; i++) if (e.eq[i] >= 0) for (let k = 0; k < 12; k++) b[e.eq[i]] += e.Q[k][i] * o[k]; }
      for (const j in jl[c] || {}) eq[j].forEach((I, k) => { if (I >= 0) b[I] += jl[c][j][k]; });
      for (let i = 0; i < n; i++) { let s = b[i]; for (let k = lo[i]; k < i; k++) s -= K[i][k - lo[i]] * b[k]; b[i] = s / K[i][i - lo[i]]; }
      for (let i = n - 1; i >= 0; i--) { b[i] /= K[i][i - lo[i]]; for (let k = lo[i]; k < i; k++) b[k] -= K[i][k - lo[i]] * b[i]; }
      U[c] = b;
      for (const e of els) {
        const u = new Float64Array(12), p = new Float64Array(12);
        for (let i = 0; i < 12; i++) for (let k = 0; k < 12; k++) if (e.eq[k] >= 0) u[i] += e.Q[i][k] * b[e.eq[k]];
        for (let i = 0; i < 12; i++) { for (let k = 0; k < 12; k++) p[i] += e.k[i][k] * u[k]; if (e.fe[c]) p[i] -= e.fe[c][i]; }
        for (let h = e.cond.length - 1; h >= 0; h--) { const z = e.cond[h]; let s = z.fr[c] || 0; for (let i = 0; i < 12; i++) if (i !== z.r) s -= z.row[i] * u[i]; u[z.r] = s / z.d; }
        e.end[c] = p; e.ul[c] = u;
      }
    }

    // ------------------------------------------------ อ่านผล
    /** การเคลื่อนที่ของจุด [ux, uy, uz, rx, ry, rz] แกนโลก */
    const disp = (j, c) => { const p = find(j), q = eq[p].map(I => (I < 0 ? 0 : U[c][I])), w = cross(q.slice(3), sub(J[j], J[p])); return [q[0] + w[0], q[1] + w[1], q[2] + w[2], q[3], q[4], q[5]]; };
    /** แรงปฏิกิริยาที่จุดรองรับ [Fx, Fy, Fz, Mx, My, Mz] แกนโลก */
    const react = (j, c) => {
      const r = [0, 0, 0, 0, 0, 0], t = (jl[c] || {})[j];
      for (const e of els) [[0, e.i], [6, e.j]].forEach(([o, k]) => { if (find(k) === j) for (let a = 0; a < 6; a++) for (let i = 0; i < 12; i++) r[a] += e.Q[i][o + a] * e.end[c][i]; });
      return r.map((v, k) => ((m.supports[j] || [])[k] ? v - (t ? t[k] : 0) : 0));
    };
    /** แรงในช่วง e ที่ระยะ x จากต้นช่วง [P, V2, V3, T, M2, M3] */
    const segForce = (e, x, c) => {
      const E = e.end[c], o = [-E[0], -E[1], -E[2], -E[3], E[4] + E[2] * x, -E[5] + E[1] * x];
      for (const q of e.f.q) if (q.c === c) for (const [y, P] of pieces(e, q, x)) { o[0] -= P * q.v[0]; o[1] -= P * q.v[1]; o[2] -= P * q.v[2]; o[3] -= P * (e.f.sec.e3 || 0) * q.v[1]; o[4] += P * q.v[2] * (x - y); o[5] += P * q.v[1] * (x - y); }
      return o;
    };
    /** แรงที่ระยะ x จากปลาย i · ตรงจุดต่อกลางชิ้นมีสองค่า: side −1 = ก่อนจุดต่อ, 1 = หลังจุดต่อ */
    const force = (id, x, c, side = -1) => {
      const g = F[id].seg; let k = g.findIndex(e => x < e.s0 + e.L - MESH_TOL / 2 || (side < 0 && x <= e.s0 + e.L + MESH_TOL / 2)); if (k < 0) k = g.length - 1;
      return segForce(g[k], Math.min(Math.max(x - g[k].s0, 0), g[k].L), c);
    };
    /** สถานีของชิ้น: ทุกจุดต่อ จุดเปลี่ยนน้ำหนัก และแบ่งช่วงละไม่เกิน step → [{ x, e }] (จุดต่อกลางชิ้นมีสองแถว) */
    const stations = (id, step = 0.25) => {
      const f = F[id], out = [];
      for (const e of f.seg) {
        const cut = [0, e.L]; for (const q of f.q) for (const v of q.P !== undefined ? [q.a] : [q.a, q.b]) { const x = v - e.s0; if (x > 1e-6 && x < e.L - 1e-6) cut.push(x); }
        cut.sort((a, b) => a - b); const xs = [0];
        for (let k = 0; k + 1 < cut.length; k++) { const d = cut[k + 1] - cut[k]; if (d < 1e-6) continue; const p = Math.max(e.L < 2 * step ? 2 : 1, Math.ceil(d / step)); for (let i = 1; i <= p; i++) xs.push(cut[k] + d * i / p); }
        for (const x of xs) out.push({ x: e.s0 + x, e, sx: x });
      }
      return out;
    };
    /** การโก่งตัวตามแนวชิ้น [{ x, u: [ux, uy, uz] }] แกนโลก — อินทิเกรตจาก M/EI และ V/GA (ถูกต้องระหว่างจุดต่อด้วย) */
    const shapeOf = (id, c, step = 0.25) => {
      const f = F[id], s = f.sec, out = [];
      for (const e of f.seg) {
        const n2 = Math.max(4, 2 * Math.ceil(e.L / step)), h = e.L / n2, u = e.ul[c];
        let v = u[1], w = u[2], a = u[0], t3 = u[5], t2 = -u[4], p = segForce(e, 0, c);
        const push = x => out.push({ x: e.s0 + x, u: [0, 1, 2].map(k => a * f.R[0][k] + v * f.R[1][k] + w * f.R[2][k]) });
        push(0);
        for (let i = 1; i <= n2; i++) {   // Simpson ต่อช่วงย่อย
          const md = segForce(e, (i - 0.5) * h, c), q = segForce(e, i * h, c), S = k => (p[k] + 4 * md[k] + q[k]) * h / 6;
          const S1 = k => (p[k] + 2 * md[k]) * h * h / 6;   // ∫(h−x)·f dx
          v += t3 * h + S1(5) / (s.E * s.I33) + S(1) / (s.G * s.A2); w += t2 * h + S1(4) / (s.E * s.I22) + S(2) / (s.G * s.A3);
          t3 += S(5) / (s.E * s.I33); t2 += S(4) / (s.E * s.I22); a += S(0) / (s.E * s.A); p = q; push(i * h);
        }
      }
      return out;
    };
    /** รวมหลายกรณี: factors = { DL: 1, LR: 0.75 } · fn(case) → เวกเตอร์ */
    const combine = (factors, fn) => { let o = null; for (const c in factors) if (factors[c]) { const v = fn(c); o = o ? o.map((x, i) => x + factors[c] * v[i]) : v.map(x => factors[c] * x); } return o; };
    /** ตรวจสมดุล: น้ำหนักที่ใส่ + แรงปฏิกิริยา ควรเป็นศูนย์ */
    const balance = Object.fromEntries(cases.map(c => {
      const r = [0, 0, 0]; for (const j in m.supports) { const v = react(j, c); for (let k = 0; k < 3; k++) r[k] += v[k]; }
      return [c, { applied: applied[c], react: r, err: Math.max(...r.map((v, k) => Math.abs(v + applied[c][k]))) }];
    }));
    return { ok: true, err: [], cases, frames: F, neq: n, elements: els.length, disp, react, force, segForce, stations, shape: shapeOf, combine, balance };
  }

  return { solve, check, section, axes, COMP, DOF };
});

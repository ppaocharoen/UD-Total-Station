/* UD Total Station — กระจายน้ำหนักพื้นลอย (หล่อในที่/สำเร็จรูป) ลงคานรอบแผ่น · ใช้ใน lib/bm2frame.js
 * ต้องได้ผลเดียวกับ tools/slabload.py ทุกค่า (ทดสอบ: node tools/test_slabload.js) — แก้ที่หนึ่งต้องแก้อีกที่
 *
 * กติกา
 *  - แบ่งพื้นเป็นแผ่นย่อยตามแนวคานที่อยู่ใต้พื้น (คานแนวราบ ขนานแกน หลังคานอยู่ต่ำกว่าหลังพื้นไม่เกิน 0.60 ม. หรือสูงกว่าไม่เกิน 0.05 ม.)
 *    ขอบพื้นที่อยู่ใกล้แนวคาน (≤ ครึ่งกว้างคาน + 0.06 ม.) ย้ายมาที่แนวแกนคาน ส่วนที่ยื่นเลยแกนคิดเป็นแถบแผ่บนคานนั้น
 *  - แผ่นมีคานครบ 4 ด้าน ยาว/สั้น ≤ 2 = สองทาง (แบ่งมุม 45°: สามเหลี่ยมลงด้านสั้น คางหมูลงด้านยาว) · > 2 = ทางเดียว ลงคานด้านยาวข้างละครึ่ง
 *  - ระบุทิศช่วง (span_dir) หรือพื้นสำเร็จรูป (ไม่ระบุ = ช่วงสั้น) หรือมีคานเฉพาะสองด้านตรงข้าม = ทางเดียว · มีคานด้านเดียว = พื้นยื่น ลงคานนั้นทั้งหมด (ไม่คิดแรงบิด)
 *  - แผ่นที่ไม่เข้ากติกา ไม่กระจายให้ และแจ้งเหตุผล
 * run(slab, beams) → { loads: [[คาน, s0, s1, w0, w1]], area, why: [ข้อความ] }   beams = [{ id, a, b, w }] · s = ระยะจากปลาย i · w = ความกว้างที่รับ (ม.) → กก./ม. = w × กก./ตร.ม.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SlabLoad = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const EPS = 1e-6, f2 = v => v.toFixed(2);

  function run(s, beams) {
    const out = { loads: [], area: 0, why: [] }, B = [[], []];   // B[0] = คานแนวตั้งในแปลน (x คงที่) · B[1] = แนวนอน (y คงที่)
    for (const q of beams) {
      const { a, b } = q; if (Math.abs(a[2] - b[2]) > 0.01) continue; const z = Math.max(a[2], b[2]); if (z < s.top - 0.6 - EPS || z > s.top + 0.05 + EPS) continue;
      for (const k of [0, 1]) if (Math.abs(a[k] - b[k]) < 0.005 && Math.abs(a[1 - k] - b[1 - k]) > 0.05) B[k].push({ id: q.id, w: q.w, c: (a[k] + b[k]) / 2, p: a[1 - k], lo: Math.min(a[1 - k], b[1 - k]), hi: Math.max(a[1 - k], b[1 - k]), dz: Math.abs(z - s.top) });
    }
    // ---- ขอบพื้น
    let P = s.polygon.map(p => [p[0], p[1]]), V = P.filter((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length]; return Math.hypot(p[0] - a[0], p[1] - a[1]) > EPS && Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > EPS; });
    const n = V.length, E = []; if (n < 4) { out.why.push('รูปพื้นไม่ใช่มุมฉาก'); return out; }
    let A2 = 0; for (let i = 0; i < n; i++) { const p = V[i], q = V[(i + 1) % n]; A2 += p[0] * q[1] - q[0] * p[1]; } const ccw = A2 > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const p = V[i], q = V[(i + 1) % n], k = Math.abs(p[0] - q[0]) < 0.005 ? 0 : Math.abs(p[1] - q[1]) < 0.005 ? 1 : -1; if (k < 0) { out.why.push('รูปพื้นไม่ใช่มุมฉาก'); return out; }
      const c = p[k], lo = Math.min(p[1 - k], q[1 - k]), hi = Math.max(p[1 - k], q[1 - k]), up = q[1 - k] > p[1 - k] ? 1 : -1, outw = (k === 0 ? up : -up) * ccw; let best = null;
      for (const x of B[k]) { const d = Math.abs(x.c - c); if (d <= x.w / 2 + 0.06 + EPS && Math.min(hi, x.hi) - Math.max(lo, x.lo) > 0.1 && (!best || d < best.d - EPS)) best = { d, c: x.c }; }
      E.push({ k, c: best ? best.c : c, strip: best ? Math.max(0, (c - best.c) * outw) : 0 });
    }
    for (let i = 0; i < n; i++) if (E[i].k === E[(i + 1) % n].k) { out.why.push('รูปพื้นไม่ใช่มุมฉาก'); return out; }
    const Q = E.map((e, i) => { const f = E[(i + n - 1) % n]; return e.k === 0 ? [e.c, f.c] : [f.c, e.c]; });   // จุดเริ่มของขอบ i
    const lines = k => { const cs = Q.map(p => p[k]), lo = Math.min(...cs), hi = Math.max(...cs), a = cs.concat(B[k].filter(x => x.c > lo && x.c < hi).map(x => x.c)).sort((x, y) => x - y), o = []; for (const c of a) if (!o.length || c - o[o.length - 1] > 0.03) o.push(c); return o; };
    const X = [lines(0), lines(1)], nx = X[0].length - 1, ny = X[1].length - 1;
    /** คานบนแนว k = c ช่วง lo–hi (ไม่ซ้อนกัน ใกล้หลังพื้นที่สุดก่อน) → [[คาน, จาก, ถึง]] */
    const cover = (k, c, lo, hi) => {
      let free = [[lo, hi]]; const got = []; B[k].filter(x => Math.abs(x.c - c) <= 0.03 + EPS).sort((a, b) => a.dz - b.dz).forEach(x => { const nx2 = []; for (const [a, b] of free) { const u = Math.max(a, x.lo), v = Math.min(b, x.hi); if (v - u < 1e-4) { nx2.push([a, b]); continue; } got.push([x, u, v]); if (u - a > 1e-4) nx2.push([a, u]); if (b - v > 1e-4) nx2.push([v, b]); } free = nx2; });
      return { got: got.sort((a, b) => a[1] - b[1]), ok: got.reduce((t, q) => t + q[2] - q[1], 0) >= 0.95 * (hi - lo) };
    };
    /** ใส่ความกว้างรับ w(t) เส้นตรงเป็นช่วง pts [[t, w]] ลงคานตามแนว */
    const put = (cv, pts) => {
      for (const [x, u, v] of cv.got) for (let i = 0; i + 1 < pts.length; i++) {
        const [t0, w0] = pts[i], [t1, w1] = pts[i + 1], a = Math.max(u, t0), b = Math.min(v, t1); if (b - a < 1e-4) continue; const w = t => w0 + (w1 - w0) * (t - t0) / (t1 - t0); if (w(a) < EPS && w(b) < EPS) continue;
        const sa = Math.abs(a - x.p), sb = Math.abs(b - x.p); out.loads.push(sa <= sb ? [x.id, sa, sb, w(a), w(b)] : [x.id, sb, sa, w(b), w(a)]); out.area += (w(a) + w(b)) / 2 * (b - a);
      }
    };
    E.forEach((e, i) => { if (e.strip < 1e-4) return; const p = Q[i], q = Q[(i + 1) % n], lo = Math.min(p[1 - e.k], q[1 - e.k]), hi = Math.max(p[1 - e.k], q[1 - e.k]); if (hi - lo > 1e-4) put(cover(e.k, e.c, lo, hi), [[lo, e.strip], [hi, e.strip]]); });
    // ---- แผ่นย่อย
    const inside = (x, y) => { let r = false; for (let i = 0; i < n; i++) { const [x0, y0] = Q[i], [x1, y1] = Q[(i + 1) % n]; if ((y0 > y) !== (y1 > y) && x < x0 + (x1 - x0) * (y - y0) / (y1 - y0)) r = !r; } return r; }, seen = {};
    const has = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && inside((X[0][i] + X[0][i + 1]) / 2, (X[1][j] + X[1][j + 1]) / 2);
    for (let j0 = 0; j0 < ny; j0++) for (let i0 = 0; i0 < nx; i0++) {
      if (seen[i0 + ',' + j0] || !has(i0, j0)) continue; const C = [], st = [[i0, j0]]; seen[i0 + ',' + j0] = 1;
      while (st.length) {
        const [i, j] = st.pop(); C.push([i, j]);
        for (const [a, b, k, c, lo, hi] of [[i - 1, j, 0, X[0][i], X[1][j], X[1][j + 1]], [i + 1, j, 0, X[0][i + 1], X[1][j], X[1][j + 1]], [i, j - 1, 1, X[1][j], X[0][i], X[0][i + 1]], [i, j + 1, 1, X[1][j + 1], X[0][i], X[0][i + 1]]]) if (!seen[a + ',' + b] && has(a, b) && !cover(k, c, lo, hi).ok) { seen[a + ',' + b] = 1; st.push([a, b]); }
      }
      const I = C.map(c => c[0]), J = C.map(c => c[1]), i1 = Math.min(...I), i2 = Math.max(...I) + 1, j1 = Math.min(...J), j2 = Math.max(...J) + 1, x0 = X[0][i1], x1 = X[0][i2], y0 = X[1][j1], y1 = X[1][j2], size = `แผ่นขนาด ${f2(x1 - x0)} × ${f2(y1 - y0)} ม.`;
      if (C.length !== (i2 - i1) * (j2 - j1)) { out.why.push(size + ' คานรอบแผ่นไม่ปิดเป็นสี่เหลี่ยม'); continue; }
      panel(x0, x1, y0, y1, size);
    }
    function panel(x0, x1, y0, y1, size) {
      const S = [[cover(0, x0, y0, y1), cover(0, x1, y0, y1)], [cover(1, y0, x0, x1), cover(1, y1, x0, x1)]], L = [x1 - x0, y1 - y0], rng = [[y0, y1], [x0, x1]], both = k => S[k][0].ok && S[k][1].ok;
      const half = k => { for (const q of S[k]) put(q, rng[k].map(t => [t, L[k] / 2])); };   // ช่วงพื้นวิ่งตามแกน k ลงคานสองข้าง
      const k0 = L[0] <= L[1] ? 0 : 1, want = s.span_dir === 'X' ? 0 : s.span_dir === 'Y' ? 1 : s.kind === 'precast' ? k0 : -1;
      if (want >= 0 && both(want)) return half(want);
      if (want < 0 && both(0) && both(1)) {
        if (s.span_dir !== 'two_way' && L[1 - k0] / L[k0] > 2) return half(k0);
        const a = L[k0] / 2; for (const k of [0, 1]) { const [t0, t1] = rng[k], pts = k === k0 ? [[t0, 0], [t0 + a, a], [t1 - a, a], [t1, 0]] : [[t0, 0], [(t0 + t1) / 2, a], [t1, 0]]; for (const q of S[k]) put(q, pts.filter((p, i) => !i || p[0] - pts[i - 1][0] > EPS)); } return;
      }
      if (want < 0 && (both(0) || both(1))) return half(both(0) ? 0 : 1);
      const one = [[0, 0], [0, 1], [1, 0], [1, 1]].filter(([k, i]) => S[k][i].ok);
      if (one.length === 1) { const [k, i] = one[0]; put(S[k][i], rng[k].map(t => [t, L[k]])); out.why.push(size + ' เป็นพื้นยื่น ลงคานด้านเดียว ไม่คิดแรงบิดในคาน'); return; }
      out.why.push(size + (one.length ? ' มีคานรับไม่ครบด้านตามทิศที่พื้นวาง' : ' ไม่มีคานรับ') + ' ยังไม่กระจายน้ำหนัก');
    }
    return out;
  }
  return { run };
});

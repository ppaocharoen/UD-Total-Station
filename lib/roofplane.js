/* UD Total Station — น้ำหนักและลมบนหลังคาหลายผืน (หลังคากำหนดผืนเอง ปั้นหยา หรือมีหลายหลังคา) · ใช้ใน lib/bm2frame.js และ lib/loadgen.js
 * ต้องได้ผลเดียวกับ tools/roofplane.py ทุกค่า (ทดสอบ: node tools/test_roofplane.js) — แก้ที่หนึ่งต้องแก้อีกที่
 *
 * น้ำหนักแผ่: แต่ละผืนลงแป (ถ้ามี) หรือจันทันที่ใกล้ที่สุดในผืนเดียวกัน แบ่งครึ่งระหว่างตัว · ส่วนที่ไม่มีตัวรับถึง (ชายคา ปลายตะเข้) ลงเป็นแรงจุดที่ปลายตัวใกล้สุด
 * ลม มยผ.1311 รูป ข.1 (หน่วยแรง = Iw·q·Ce·(CpCg − Cgi·Cpi)) แจกค่าตามทิศที่ผืนหันหาลม:
 *   ผืนหันเข้าหาลม = โซน 2 · หันหลัง = 3 · หันข้าง = ค่าลมขนานสัน ครึ่งฝั่งมุมต้นลม 2 อีกครึ่ง 3 · แถบ E กว้าง y
 *   ผนังนอกที่หันสวนลม = 1 หันตามลม = 4 ด้านข้าง = 1 ของลมขนานสัน · ลงเสาบนแนวผนังตามครึ่งช่วง
 *   ใต้หลังคาที่ไม่มีผนังล้อม (ชายคา ระเบียง โรงรถ) ใช้แรงดันผนังด้านที่เปิดรับลมดันขึ้น แทนแรงดันภายใน
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RoofPlane = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const byN = (a, b) => a - b, FAR = 1.6;
  const interp = (P, x) => { if (x <= P[0][0]) return P[0][1]; for (let k = 1; k < P.length; k++) if (x <= P[k][0]) return P[k][0] === P[k - 1][0] ? P[k][1] : P[k - 1][1] + (P[k][1] - P[k - 1][1]) * (x - P[k - 1][0]) / (P[k][0] - P[k - 1][0]); return P[P.length - 1][1]; };
  const inside = (p, x, y) => { let r = false; for (let i = 0; i < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length]; if ((y0 > y) !== (y1 > y) && x < x0 + (x1 - x0) * (y - y0) / (y1 - y0)) r = !r; } return r; };
  const near = (p, x, y, t) => inside(p, x, y) || p.some((a, i) => { const b = p[(i + 1) % p.length], L = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, k = L ? Math.min(1, Math.max(0, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / L)) : 0; return Math.hypot(x - a[0] - k * (b[0] - a[0]), y - a[1] - k * (b[1] - a[1])) <= t; });

  /** ผืนของหลังคา → [จุด 3 มิติ] · รูปทรงที่ไม่มีผืนเรียบ = [] */
  function pts(r) {
    if (r.form === 'custom') return (r.planes || []).filter(p => (p.kind || 'cover') === 'cover').map(p => p.pts);
    if (!r.outline || !['gable', 'shed', 'hip', 'flat'].includes(r.form)) return [];
    const X = r.outline.map(p => p[0]), Y = r.outline.map(p => p[1]), sw = (r.form === 'shed' ? String(r.low || 'y2')[0] === 'x' : (r.ridge || 'X') !== 'X'), T = p => (sw ? [p[1], p[0], p[2]] : p), z = r.eave || 0, t = Math.tan((r.pitch || 0) * Math.PI / 180);
    let [x0, x1, y0, y1] = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)]; if (sw) [x0, x1, y0, y1] = [y0, y1, x0, x1];   // หลังสลับแกน สันขนาน X
    const ym = (y0 + y1) / 2, h = (y1 - y0) / 2, zt = z + h * t; let F;
    if (r.form === 'flat') F = [[[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]];
    else if (r.form === 'shed') { const lo = String(r.low || 'y2')[1] === '1', a = lo ? z : z + 2 * h * t, b = lo ? z + 2 * h * t : z; F = [[[x0, y0, a], [x1, y0, a], [x1, y1, b], [x0, y1, b]]]; }
    else if (r.form === 'gable') F = [[[x0, y0, z], [x1, y0, z], [x1, ym, zt], [x0, ym, zt]], [[x1, y1, z], [x0, y1, z], [x0, ym, zt], [x1, ym, zt]]];
    else { let a = x0 + h, b = x1 - h; if (b < a) a = b = (x0 + x1) / 2; F = [[[x0, y0, z], [x1, y0, z], [b, ym, zt], [a, ym, zt]], [[x1, y1, z], [x0, y1, z], [a, ym, zt], [b, ym, zt]], [[x0, y1, z], [x0, y0, z], [a, ym, zt]], [[x1, y0, z], [x1, y1, z], [b, ym, zt]]]; }
    return F.map(f => f.map(T));
  }
  /** ผืนพร้อมทิศลาดลง n (หน่วยในแปลน) ความชัน และสมการระดับ z = g·(x,y) + c */
  function planes(r) {
    const out = []; pts(r).forEach((p, i) => {
      let nx = 0, ny = 0, nz = 0, A = 0; for (let k = 0; k < p.length; k++) { const a = p[k], b = p[(k + 1) % p.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); A += a[0] * b[1] - b[0] * a[1]; }
      A = Math.abs(A) / 2; if (A < 1e-6 || Math.abs(nz) < 1e-9) return; const g = [-nx / nz, -ny / nz], t = Math.hypot(g[0], g[1]), m = p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length, s[2] + q[2] / p.length], [0, 0, 0]);
      out.push({ roof: r.id, i, poly: p.map(q => [q[0], q[1]]), A, t, pitch: Math.atan(t) * 180 / Math.PI, n: t < 0.01 ? [0, 0] : [-g[0] / t, -g[1] / t], z: (x, y) => m[2] + g[0] * (x - m[0]) + g[1] * (y - m[1]) });
    }); return out;
  }
  /** ชิ้นส่วนที่รับผืนนี้ · mem = [{ id, type, a, b }] · want 'rafter' = ข้ามแป → { list: [{ id, s0, s1, c, sa, L }], d } (s ตามแนวชิ้นในแปลน c ตั้งฉาก) */
  function carriers(pl, mem, want) {
    const pick = (type, d) => { const e = [-d[1], d[0]], list = []; for (const x of mem) { if (x.type !== type) continue; const dx = x.b[0] - x.a[0], dy = x.b[1] - x.a[1], Lh = Math.hypot(dx, dy); if (Lh < 0.02 || Math.abs(dx * d[0] + dy * d[1]) < 0.985 * Lh) continue; const mx = (x.a[0] + x.b[0]) / 2, my = (x.a[1] + x.b[1]) / 2; if (!near(pl.poly, mx, my, 0.02) || Math.abs(pl.z(mx, my) - (x.a[2] + x.b[2]) / 2) > 0.6) continue; const sa = x.a[0] * d[0] + x.a[1] * d[1], sb = x.b[0] * d[0] + x.b[1] * d[1]; list.push({ id: x.id, s0: Math.min(sa, sb), s1: Math.max(sa, sb), c: mx * e[0] + my * e[1], sa, L: Math.hypot(dx, dy, x.b[2] - x.a[2]) }); } return { list: list.sort((p, q) => p.c - q.c || p.s0 - q.s0 || (p.id < q.id ? -1 : 1)), d }; };
    const n = pl.n[0] || pl.n[1] ? pl.n : [0, 1], p = want === 'rafter' ? { list: [] } : pick('purlin', [-n[1], n[0]]); return p.list.length ? p : pick('rafter', n);
  }
  /** แบ่งพื้นที่ราบของผืนให้ตัวรับ → { P: [{ k, s0, s1, w0, w1, x, y, end }], far } · k = ลำดับใน list · x,y = กลางพื้นที่ · end = ไม่มีตัวรับถึง ลงปลายที่ใกล้ (ระยะ s) */
  function spread(pl, car) {
    const { list, d } = car, out = { P: [], far: 0 }; if (!list.length) return out; const e = [-d[1], d[0]], V = pl.poly.map(p => [p[0] * d[0] + p[1] * d[1], p[0] * e[0] + p[1] * e[1]]), n = V.length, uniq = A => { const o = []; for (const v of A.sort(byN)) if (!o.length || v - o[o.length - 1] > 1e-6) o.push(v); return o; };
    const E = V.map((p, i) => [p, V[(i + 1) % n]]).filter(([p, q]) => Math.abs(p[0] - q[0]) > 1e-9), at = (g, s) => g[0][1] + (g[1][1] - g[0][1]) * (s - g[0][0]) / (g[1][0] - g[0][0]), lo = Math.min(...V.map(p => p[0])), hi = Math.max(...V.map(p => p[0]));
    const S = uniq([...V.map(p => p[0]), ...list.flatMap(q => [q.s0, q.s1])].filter(v => v >= lo && v <= hi));
    for (let i = 0; i + 1 < S.length; i++) {
      const a = S[i], b = S[i + 1], m = (a + b) / 2; let act = list.map((q, k) => k).filter(k => list[k].s0 <= m && list[k].s1 >= m), end = false;
      if (!act.length) { end = true; const g = list.map(q => Math.max(q.s0 - m, m - q.s1)), g0 = Math.min(...g); act = list.map((q, k) => k).filter(k => g[k] <= g0 + 0.05); }
      const mids = act.slice(1).map((k, j) => (list[act[j]].c + list[k].c) / 2), cut = [a, b]; for (const g of E) for (const c of mids) { const c0 = g[0][1], c1 = g[1][1]; if ((c0 < c) === (c1 < c)) continue; const s = g[0][0] + (g[1][0] - g[0][0]) * (c - c0) / (c1 - c0); if (s > a && s < b) cut.push(s); }
      const U = uniq(cut); for (let j = 0; j + 1 < U.length; j++) {
        const s0 = U[j], s1 = U[j + 1], sm = (s0 + s1) / 2, X = E.filter(g => Math.min(g[0][0], g[1][0]) < sm && Math.max(g[0][0], g[1][0]) > sm).sort((p, q) => at(p, sm) - at(q, sm));
        for (let q = 0; q + 1 < X.length; q += 2) act.forEach((k, t) => {
          const m0 = t ? mids[t - 1] : -Infinity, m1 = t < mids.length ? mids[t] : Infinity, f = s => [Math.max(m0, at(X[q], s)), Math.min(m1, at(X[q + 1], s))], [c0, c1] = f(sm); if (c1 - c0 < 1e-6) return;
          const w = s => { const [p, r] = f(s); return Math.max(0, r - p); }, w0 = w(s0), w1 = w(s1), cm = (c0 + c1) / 2, A = (w0 + w1) / 2 * (s1 - s0); if (Math.abs(cm - list[k].c) > FAR || (end && Math.max(list[k].s0 - sm, sm - list[k].s1) > FAR)) out.far += A;
          out.P.push({ k, s0, s1, w0, w1, x: sm * d[0] + cm * e[0], y: sm * d[1] + cm * e[1], end });
        });
      }
    }
    return out;
  }
  const area = p => (p.w0 + p.w1) / 2 * (p.s1 - p.s0);
  /** น้ำหนักแผ่ q (กก./ตร.ม.) บนหลังคา r · plan = ต่อพื้นที่ราบ → { items, far, A, bare: จำนวนผืนที่ไม่มีตัวรับ } */
  function gravity(r, mem, pattern, q, plan, want) {
    const out = { items: [], far: 0, A: 0, bare: 0 };
    for (const pl of planes(r)) {
      const car = carriers(pl, mem, want), sp = spread(pl, car), k0 = plan ? 1 : Math.hypot(1, pl.t); out.far += sp.far; if (!car.list.length) { out.bare++; continue; } const pt = new Map();
      for (const p of sp.P) {
        const x = car.list[p.k]; out.A += area(p); if (p.end) { const key = p.k + (Math.abs((p.s0 + p.s1) / 2 - x.s0) < Math.abs((p.s0 + p.s1) / 2 - x.s1) ? '|0' : '|1'); pt.set(key, (pt.get(key) || 0) + area(p)); continue; }
        const f = x.L / (x.s1 - x.s0), A = Math.abs(p.s0 - x.sa) * f, B = Math.abs(p.s1 - x.sa) * f, v0 = q * k0 * p.w0 / f, v1 = q * k0 * p.w1 / f; if (B > A ? B - A < 1e-3 : A - B < 1e-3) { const key = p.k + (Math.abs(p.s0 - x.s0) < Math.abs(p.s1 - x.s1) ? '|0' : '|1'); pt.set(key, (pt.get(key) || 0) + area(p)); continue; }
        out.items.push(Object.assign({ pattern, member: x.id, kind: 'trapezoid', dir: 'gravity' }, A < B ? { at: [A, B], value: [v0, v1] } : { at: [B, A], value: [v1, v0] }));
      }
      for (const [key, a] of pt) { const [k, u] = key.split('|'), x = car.list[+k], s = u === '0' ? x.s0 : x.s1; if (a * q * k0 < 0.01) continue; out.items.push({ pattern, member: x.id, kind: 'point', dir: 'gravity', at: Math.abs(s - x.sa) < 1e-6 ? 0 : x.L, value: a * q * k0 }); }
    }
    return out;
  }

  // ------------------------------------------------------------------ ลม
  /** ผนังใต้หลังคา สูง ≥ 1.50 ม. ขนานแกน → [{ k: แกนที่ตั้งฉาก, c, lo, hi }] */
  function walls(m, polys) {
    const o = []; for (const w of m.walls || []) { if (w.top - w.bottom < 1.5) continue; for (let i = 0; i + 1 < w.path.length; i++) { const a = w.path[i], b = w.path[i + 1], k = Math.abs(a[0] - b[0]) < 0.01 ? 0 : Math.abs(a[1] - b[1]) < 0.01 ? 1 : -1; if (k < 0 || Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05 || !polys.some(p => near(p, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.05))) continue; o.push({ k, c: (a[k] + b[k]) / 2, lo: Math.min(a[1 - k], b[1 - k]), hi: Math.max(a[1 - k], b[1 - k]) }); } } return o;
  }
  const DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  /** มีผนังขวางในทิศ d จากจุด (x, y) หรือไม่ ครบ 4 ทิศ */
  const seen = (W, x, y) => DIR.map(d => { const k = d[0] ? 0 : 1, v = [x, y]; return W.some(w => w.k === k && w.lo - 0.01 <= v[1 - k] && w.hi + 0.01 >= v[1 - k] && (w.c - v[k]) * d[k] > 0); });
  /** ผนังที่หันออกข้างนอก ด้านแกน k ฝั่ง sg −1/+1 → [{ c, lo, hi }] · ข้างนอก = จุดห่างผนัง 0.30 ม. ที่ผนังล้อมไม่ครบ 4 ทิศ · ผนังซ้อนชั้นในระยะ 0.30 ม. นับแผ่นนอก */
  function outer(W, k, sg) {
    const w = W.filter(q => q.k === k), cut = [...new Set(W.flatMap(q => (q.k === k ? [q.lo, q.hi] : [q.c])))].sort(byN), o = [];
    for (let i = 0; i + 1 < cut.length; i++) {
      if (cut[i + 1] - cut[i] < 1e-6) continue; const m = (cut[i] + cut[i + 1]) / 2, C = w.filter(q => q.lo < m && q.hi > m).map(q => q.c * sg).sort((a, b) => b - a); let last = Infinity;
      for (const c of C) { if (last - c <= 0.3) continue; last = c; const v = c * sg, p = v + 0.3 * sg; if (seen(W, k ? m : p, k ? p : m).every(Boolean)) continue; const l = o.find(q => Math.abs(q.c - v) < 0.06 && Math.abs(cut[i] - q.hi) < 0.15); if (l) l.hi = cut[i + 1]; else o.push({ c: v, lo: cut[i], hi: cut[i + 1] }); }
    }
    return o;
  }
  /** m = โมเดล · mem = ชิ้นส่วน [{ id, type, a, b }] · W = loads.wind (derived.method = 'planes') → { items, sum: { กรณี: [Fx, Fy, Fz] }, warn }
   *  fc(z, ผืน, [x, y]) = ค่า CpCg บนหลังคาแทนกติกาตามทิศที่ผืนหัน (ใช้เฉพาะในเว็บ: lib/buildload.js) */
  function wind(m, mem, W, fc) {
    const D = W.derived, cp = D.cp, q0 = D.q, yE = D.y_E, B = [D.faces.X, D.faces.Y], out = { items: [], sum: {}, warn: [] }, zs = W.zones.filter(z => z.on === 'planes'); if (!zs.length) return out;
    const PL = (m.roofs || []).flatMap(planes), polys = PL.map(p => p.poly), WL = walls(m, polys), roofZ = (x, y) => PL.reduce((z, p) => (near(p.poly, x, y, 0.02) ? Math.max(z, p.z(x, y)) : z), -Infinity), up = new Set(), add = (z, id, ax, F, L, o) => { out.sum[z.pattern][ax] += F; if (Math.abs(F) >= 0.05) out.items.push(Object.assign({ pattern: z.pattern, member: id, kind: 'uniform', dir: 'XYZ'[ax], value: F / L }, o)); };
    /** อยู่ในแถบ E · v = พิกัด [x,y] · side = วัดจากด้านต้นลม (ไม่ใช่จากมุม) */
    const ez = (z, v, side) => { const a = z.axis === 'X' ? 0 : 1, k = side ? a : 1 - a, lo = side ? z.sign > 0 : z.side === 0; return (lo ? v[k] - B[k][0] : B[k][1] - v[k]) <= yE; };
    const wallC = (z, n, v) => { const a = z.axis === 'X' ? 0 : 1, k = n[a] * z.sign; return Math.abs(k) < 0.5 ? cp.par[ez(z, v, true) ? '1E' : '1'] : interp(cp.perp[(k < 0 ? '1' : '4') + (ez(z, v, false) ? 'E' : '')], D.slope); };   // ผนังหันสวนทิศลม = ต้นลม
    const roofC = fc || ((z, p, v) => { const a = z.axis === 'X' ? 0 : 1, k = p.n[a] * z.sign; if (Math.abs(k) < 0.5) { const b = 1 - a, half = (v[b] < (B[b][0] + B[b][1]) / 2) === (z.side === 0); return cp.par[(half ? '2' : '3') + (ez(z, v, true) ? 'E' : '')]; } return interp(cp.perp[(k < 0 ? '2' : '3') + (ez(z, v, false) ? 'E' : '')], p.pitch); });
    const open = (x, y) => { const h = seen(WL, x, y); return h.every(Boolean) ? null : DIR.filter((d, i) => h[i ^ 1]); };   // ทิศที่ลมปะทะผนังแล้วดันขึ้นใต้หลังคา
    // หลังคา
    let far = 0; for (const p of PL) {
      const car = carriers(p, mem), sp = spread(p, car); far += sp.far; if (!car.list.length) { up.add(p.roof); continue; }
      const cells = []; for (const c of sp.P) { const n = Math.max(1, Math.ceil((c.s1 - c.s0) / 0.25 - 1e-9)); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, w0 = c.w0 + (c.w1 - c.w0) * a, w1 = c.w0 + (c.w1 - c.w0) * b, u = ((a + b) / 2 - 0.5) * (c.s1 - c.s0), v = [c.x + u * car.d[0], c.y + u * car.d[1]]; cells.push([c.k, v, (w0 + w1) / 2 * (c.s1 - c.s0) / n, open(v[0], v[1])]); } }
      for (const z of zs) {
        const F = new Float64Array(car.list.length); for (const [k, v, A, un] of cells) F[k] += (roofC(z, p, v) - (un ? un.reduce((t, n) => Math.max(t, wallC(z, n, v)), 0) : D.Cgi * z.cpi)) * q0 * A;
        out.sum[z.pattern] = out.sum[z.pattern] || [0, 0, 0]; car.list.forEach((x, k) => { if (!F[k]) return; add(z, x.id, 2, -F[k], x.L); for (const a of [0, 1]) if (Math.abs(p.n[a]) > 1e-6) add(z, x.id, a, -F[k] * p.t * p.n[a], x.L); });
      }
    }
    // ผนัง → เสา
    const K = 20, cols = mem.filter(x => (x.type === 'column' || x.type === 'steel_column') && Math.abs(x.a[0] - x.b[0]) < 1e-3 && Math.abs(x.a[1] - x.b[1]) < 1e-3 && Math.min(x.a[2], x.b[2]) >= -0.05).map(x => ({ id: x.id, x: x.a[0], y: x.a[1], z0: Math.min(x.a[2], x.b[2]), z1: Math.max(x.a[2], x.b[2]), L: Math.abs(x.a[2] - x.b[2]), rev: x.a[2] > x.b[2] })).filter(x => x.L > 0.01); let lost = 0;
    for (const k of [0, 1]) for (const sg of [-1, 1]) for (const f of outer(WL, k, sg)) {
      const n = k === 0 ? [sg, 0] : [0, sg], mine = cols.filter(c => Math.abs((k ? c.y : c.x) - f.c) <= 0.25 && (k ? c.x : c.y) >= f.lo - 0.25 && (k ? c.x : c.y) <= f.hi + 0.25).map(c => Object.assign({ v: k ? c.x : c.y }, c)); if (!mine.length) { lost += f.hi - f.lo; continue; }
      const zc = [...new Set(mine.flatMap(c => [c.z0, c.z1]))].sort(byN), Z = [], ns = Math.max(K, Math.ceil((f.hi - f.lo) / 0.1)), dv = (f.hi - f.lo) / ns, sm = []; for (const v of zc) if (!Z.length || v - Z[Z.length - 1] > 0.01) Z.push(v);
      for (let i = 0; i < ns; i++) { const v = f.lo + (i + 0.5) * dv, P = k ? [v, f.c] : [f.c, v]; sm.push({ v, P, zr: roofZ(P[0], P[1]) }); }
      const share = new Map();   // เสา|ช่วงระดับ → [ตัวอย่าง, สูง]
      for (let i = 0; i < Z.length; i++) {
        const top = i + 1 === Z.length, a = Z[i], b = top ? Infinity : Z[i + 1], act = mine.filter(c => (top ? c.z1 >= a - 0.011 : c.z0 <= a + 0.011 && c.z1 >= b - 0.011)); if (!act.length) continue;
        for (const s of sm) { const h = Math.min(b, s.zr) - a; if (!(h > 1e-6)) continue; let best = act[0]; for (const c of act) if (Math.abs(c.v - s.v) < Math.abs(best.v - s.v) - 1e-9) best = c; const key = best.id + '|' + (top ? 'T' : i); if (!share.has(key)) share.set(key, { c: best, top, a, b, S: [] }); share.get(key).S.push([s, h]); }
      }
      for (const z of zs) { out.sum[z.pattern] = out.sum[z.pattern] || [0, 0, 0]; for (const { c, top, a, b, S } of share.values()) {
        let F = 0; for (const [s, h] of S) F -= (wallC(z, n, s.P) - D.Cgi * z.cpi) * q0 * dv * h * sg; if (top) { out.sum[z.pattern][k] += F; if (Math.abs(F) >= 0.05) out.items.push({ pattern: z.pattern, member: c.id, kind: 'point', dir: 'XYZ'[k], at: c.rev ? 0 : c.L, value: F }); continue; }
        const lo = Math.max(0, c.rev ? c.z1 - b : a - c.z0), hi = Math.min(c.L, c.rev ? c.z1 - a : b - c.z0); if (hi - lo < 1e-3) continue; const w = F / (hi - lo); add(z, c.id, k, F, hi - lo, hi - lo > c.L - 0.02 ? {} : { kind: 'trapezoid', at: [lo, hi], value: [w, w] });
      } }
    }
    if (up.size) out.warn.push(`ลม: หลังคา ${[...up].join(', ')} มีผืนที่ไม่พบแปหรือจันทัน`); if (far > 0.05) out.warn.push(`ลม: หลังคา ${far.toFixed(1)} ตร.ม. อยู่ห่างจันทันเกิน ${FAR} ม.`); if (lost > 0.05) out.warn.push(`ลม: ผนังนอกยาวรวม ${lost.toFixed(1)} ม. ไม่มีเสาบนแนวผนัง ไม่ได้ลงแรง`); if (!WL.length) out.warn.push('ลม: ไม่พบผนังใต้หลังคา คิดเฉพาะแรงบนหลังคา');
    return out;
  }
  return { planes, near, carriers, spread, gravity, walls, outer, wind };
});

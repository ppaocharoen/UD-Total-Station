/* ผิวผนังผืนเดียวจากโมเดล (หน้า 3D "เหมือนจริง")
 * รวมผนัง เสา คาน เสาเอ็น ทับหลัง ที่ระนาบเดียวกันเป็นผืนเดียว ตัดช่องเปิด เก็บเฉพาะผิวนอกสุด จึงไม่เห็นเส้นโครงสร้างบนผนัง
 * สร้างใหม่ทุกครั้งจากชิ้นในโมเดล ไม่เก็บผิวไว้ในไฟล์ · เปิดใช้ด้วย drawing.scene.skin = { mat, tile? }
 * ชิ้นที่ scene.ids กำหนดวัสดุหรือ null ไว้แล้ว ไม่รวมในผิว · walls[].top_to = 'roof' ยอดผนังตัดตามแนวหลังคา (ภาพเท่านั้น ปริมาณใช้ top)
 * วิธี: ไล่ทีละระนาบแนวตั้ง แบ่งช่วงตามแนวราบ แล้วเทียบช่วงความสูงของเนื้อด้านในกับด้านนอก */
(function (root) {
  'use strict';
  const TK = 0.010, EPS = 0.003, LAP = 0.0006, TOP = 99, hyp = Math.hypot, r3 = v => Math.round(v * 1000) / 1000;

  function inside(q, x, y) { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const a = q[i], b = q[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  const area = q => q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
  const ccw = q => area(q) < 0 ? q.slice().reverse() : q;
  /** กรอบแถบตรง: แกน a→b กว้างซ้าย l ขวา r ยืดหัวท้าย e0 e1 (ทวนเข็ม) */
  function strip(a, b, l, r, e0, e1) {
    const L = hyp(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1], u[0]], at = (s, d) => [a[0] + u[0] * s + n[0] * d, a[1] + u[1] * s + n[1] * d];
    return [at(-e0, -r), at(L + e1, -r), at(L + e1, l), at(-e0, l)];
  }
  /** ขยายกรอบออกทุกด้าน d (มุมเหลี่ยม) */
  function grow(q, d) {
    q = ccw(q); const n = q.length;
    return q.map((p, i) => { const a = q[(i + n - 1) % n], b = q[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = hyp(...u) || 1, lv = hyp(...v) || 1, m = [u[1] / lu, -u[0] / lu], k = [v[1] / lv, -v[0] / lv], c = 1 + m[0] * k[0] + m[1] * k[1]; return c < 0.05 ? p : [p[0] + d * (m[0] + k[0]) / c, p[1] + d * (m[1] + k[1]) / c]; });
  }
  const bbox = q => { const x = q.map(p => p[0]), y = q.map(p => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
  const join = iv => { iv.sort((a, b) => a[0] - b[0]); const o = []; iv.forEach(([a, b]) => { const z = o[o.length - 1]; if (z && a <= z[1] + 1e-6) z[1] = Math.max(z[1], b); else if (b > a + 1e-6) o.push([a, b]); }); return o; };
  const minus = (iv, cs) => { cs.forEach(([c, d]) => { iv = iv.flatMap(([a, b]) => d <= a || c >= b ? [[a, b]] : [[a, c], [d, b]].filter(x => x[1] > x[0] + 1e-6)); }); return iv; };

  /** ระดับท้องหลังคาที่จุดหนึ่ง (ผืนต่ำสุดที่คลุม) */
  function roofUnder(m, drop) {
    const P = []; (m.roofs || []).forEach(r => (Array.isArray(r.planes) ? r.planes : []).forEach(p => {
      if (p.kind && p.kind !== 'cover' || !p.pts || p.pts.length < 3) return; const [a, b] = p.pts; let c = null, k = 0;
      p.pts.slice(2).forEach(q => { const v = Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])); if (v > k) { k = v; c = q; } }); if (!c || k < 1e-6) return;
      const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; if (Math.abs(n[2]) < 1e-9) return;
      P.push({ q: p.pts.map(t => [t[0], t[1]]), z: (x, y) => a[2] - (n[0] * (x - a[0]) + n[1] * (y - a[1])) / n[2] - drop });
    }));
    const at = (x, y) => P.filter(p => inside(p.q, x, y)).reduce((b, p) => !b || p.z(x, y) < b.z(x, y) ? p : b, null); at.P = P; return at;
  }

  /** ผิวของกองเนื้อ sol [{ q, z0, z1, roof }] หักช่อง cut [{ q, z0, z1 }] → [[[x,y,z], …], …] */
  function shell(sol, cut, o) {
    const zlo = o.zlo, roof = o.roof, out = []; [...sol, ...cut].forEach(s => { s.q = ccw(s.q); s.b = bbox(s.q); });
    const R = (sol.some(s => s.roof) ? roof.P : []).map(p => ({ q: p.q, b: bbox(p.q) })), planes = new Map();
    const add = (q, flip) => q.forEach((a, i) => { let b = q[(i + 1) % q.length]; if (flip) [a, b] = [b, a]; const L = hyp(b[0] - a[0], b[1] - a[1]); if (L < 1e-4) return;
      const u = [Math.round((b[0] - a[0]) / L * 1e4) / 1e4 + 0, Math.round((b[1] - a[1]) / L * 1e4) / 1e4 + 0], d = Math.round((a[0] * u[1] - a[1] * u[0]) * 500) / 500, k = u + '|' + d; let p = planes.get(k); if (!p) planes.set(k, p = { u, d, e: [] }); const s = a[0] * u[0] + a[1] * u[1]; p.e.push([s, s + L]); });
    sol.forEach(s => add(s.q)); cut.forEach(s => add(s.q, true));
    planes.forEach(({ u, d, e }) => {
      const n = [u[1], -u[0]], pt = (s, k) => [s * u[0] + (d + k) * n[0], s * u[1] + (d + k) * n[1]];
      join(e).forEach(([s0, s1]) => {
        const A = pt(s0, 0), B = pt(s1, 0), bb = [Math.min(A[0], B[0]) - 0.01, Math.min(A[1], B[1]) - 0.01, Math.max(A[0], B[0]) + 0.01, Math.max(A[1], B[1]) + 0.01], near = L => L.filter(s => s.b[0] <= bb[2] && s.b[2] >= bb[0] && s.b[1] <= bb[3] && s.b[3] >= bb[1]);
        const S = near(sol), C = near(cut), br = new Set([r5(s0), r5(s1)]);
        [...S, ...C, ...near(R)].forEach(t => { for (const k of [EPS, -EPS]) { const o0 = pt(0, k); t.q.forEach((a, i) => { const b = t.q[(i + 1) % t.q.length], f = p => (p[0] - o0[0]) * n[0] + (p[1] - o0[1]) * n[1], g = p => p[0] * u[0] + p[1] * u[1], fa = f(a), fb = f(b); if ((fa > 0) === (fb > 0)) return; const s = r5(g(a) + (g(b) - g(a)) * fa / (fa - fb)); if (s > s0 && s < s1) br.add(s); }); } });
        const ss = [...br].sort((a, b) => a - b); let open = [];
        const rs = [], keep = r => rs.push(r);   // ซ้อนกันเล็กน้อยเฉพาะขอบที่ต่อกับผืนระนาบเดียวกัน กันรอยร้าวเป็นจุด ไม่ให้ล้นมุมจริง
        const lap = (r, i, k) => rs.some(t => t !== r && Math.abs(t[i ^ 1] - r[i]) < 6e-4 && t[k] < r[k + 1] - 1e-6 && t[k + 1] > r[k] + 1e-6) ? LAP : 0;
        const emit = r => { const [a, b, z0, z1, sl] = r, la = lap(r, 0, 2), lb = lap(r, 1, 2), l0 = lap(r, 2, 0), l1 = lap(r, 3, 0), up = x => sl ? sl.z(...pt(x, -0.02)) : z1; const q = [[a - la, z0 - l0], [b + lb, z0 - l0]]; const ta = Math.min(z1, up(a)), tb = Math.min(z1, up(b));
          if (ta <= z0 && tb <= z0) return; if (tb > z0) q.push([b + lb, tb + (sl ? 0 : l1)]); if (ta > z0) q.push([a - la, ta + (sl ? 0 : l1)]); if (tb <= z0) q[1][0] = a + (b - a) * (ta - z0) / (ta - tb); if (ta <= z0) q[0][0] = a + (b - a) * (z0 - ta) / (tb - ta);
          out.push(q.map(([s, z]) => [...pt(s, 0), z])); };
        for (let i = 0; i + 1 < ss.length; i++) {
          const a = ss[i], b = ss[i + 1]; if (b - a < 4e-4) continue; const m = (a + b) / 2, p = pt(m, -EPS), q = pt(m, EPS), has = (L, x) => L.filter(s => inside(s.q, ...x));
          const zi = has(S, p), fix = s => [Math.max(s.z0, zlo), s.z1], z = L => L.map(fix), inn = minus(join(z(zi)), z(has(C, p))), ext = minus(join(z(has(S, q))), z(has(C, q))), solid = join(z(zi.filter(s => !s.roof)));
          const sl = zi.some(s => s.roof) ? roof(...pt(m, -0.02)) : null, vis = minus(inn, ext).flatMap(([c, d]) => { if (d < TOP) return [[c, d, null]]; const t = Math.max(c, ...solid.map(x => x[1]).filter(x => x < TOP)); return sl ? [[c, t, null], [t, TOP, sl]].filter(x => x[1] > x[0] + 1e-6) : []; }), next = [];
          vis.forEach(([c, d, f]) => { const j = open.findIndex(r => Math.abs(r[1] - a) < 5e-4 && Math.abs(r[2] - c) < 1e-6 && Math.abs(r[3] - d) < 1e-6 && r[4] === f); if (j >= 0) { const r = open.splice(j, 1)[0]; r[1] = b; next.push(r); } else next.push([a, b, c, d, f]); });
          open.forEach(keep); open = next;
        }
        open.forEach(keep); rs.forEach(emit);
      });
    });
    // ผิวราบ: หลังเนื้อที่โผล่ ท้องคาน ขอบล่างและบนของช่องเปิด
    const seen = new Map(), occ = (L, C, x, y, z) => L.some(s => z > s.z0 && z < s.z1 && inside(s.q, x, y)) && !C.some(s => z > s.z0 && z < s.z1 && inside(s.q, x, y));
    const flat = (t, z, up, isCut) => {
      if (z <= zlo + 1e-6 || z >= o.ztop) return; const a = t.q[0], L = t.q.map((p, i) => { const b = t.q[(i + 1) % t.q.length]; return [hyp(b[0] - p[0], b[1] - p[1]), b[0] - p[0], b[1] - p[1]]; }).sort((x, y) => y[0] - x[0])[0], u = [L[1] / L[0], L[2] / L[0]], n = [-u[1], u[0]], loc = p => [(p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1], (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1]], wd = (s, v) => [a[0] + u[0] * s + n[0] * v, a[1] + u[1] * s + n[1] * v];
      const nr = K => K.filter(s => s.b[0] < t.b[2] && s.b[2] > t.b[0] && s.b[1] < t.b[3] && s.b[3] > t.b[1] && s.z0 <= z + 0.01 && s.z1 >= z - 0.01), S = nr(sol), C = nr(cut), F = (o.floors || []).filter(f => z < f.top + 0.02 && f.b[0] < t.b[2] && f.b[2] > t.b[0] && f.b[1] < t.b[3] && f.b[3] > t.b[1]), xs = new Set(), ys = new Set(), lt = t.q.map(loc), lb = bbox(lt), key = z + (up ? '^' : 'v'); let done = seen.get(key); if (!done) seen.set(key, done = []);
      const D = done.filter(s => s.b[0] < t.b[2] && s.b[2] > t.b[0] && s.b[1] < t.b[3] && s.b[3] > t.b[1]); [t, ...S, ...C, ...F, ...D].forEach(s => s.q.forEach(p => { const [x, y] = loc(p); if (x > lb[0] - 1e-6 && x < lb[2] + 1e-6) xs.add(r5(x)); if (y > lb[1] - 1e-6 && y < lb[3] + 1e-6) ys.add(r5(y)); }));
      const X = [...xs].sort((p, q) => p - q), Y = [...ys].sort((p, q) => p - q), h = 0.002, ok = (i, j) => { const x = (X[i] + X[i + 1]) / 2, y = (Y[j] + Y[j + 1]) / 2, w = wd(x, y); return inside(t.q, ...w) && !D.some(s => inside(s.q, ...w)) && !F.some(s => inside(s.q, ...w)) && occ(S, C, ...w, up ? z - h : z + h) && !occ(S, C, ...w, up ? z + h : z - h); }; let open = [];
      const emit = r => { if (r[1] - r[0] < 0.0015 || r[3] - r[2] < 0.0015) return; const q = [wd(r[0], r[2]), wd(r[1], r[2]), wd(r[1], r[3]), wd(r[0], r[3])].map(p => [...p, z]); out.push(up ? q : q.reverse()); };
      for (let i = 0; i + 1 < X.length; i++) { const next = []; if (X[i + 1] - X[i] < 2e-5) continue; for (let j = 0; j + 1 < Y.length; j++) { if (Y[j + 1] - Y[j] < 2e-5 || !ok(i, j)) continue; let k = j; while (k + 2 < Y.length && (Y[k + 2] - Y[k + 1] < 2e-5 || ok(i, k + 1))) k++; const f = open.findIndex(r => r[2] === Y[j] && r[3] === Y[k + 1]); if (f >= 0) { const r = open.splice(f, 1)[0]; r[1] = X[i + 1]; next.push(r); } else next.push([X[i], X[i + 1], Y[j], Y[k + 1]]); j = k; } open.forEach(emit); open = next; }
      open.forEach(emit); done.push(t);
    };
    sol.forEach(s => { flat(s, s.z1, true); flat(s, s.z0, false); }); cut.forEach(s => { flat(s, s.z0, true); flat(s, s.z1, false); });
    return out.map(q => q.map(p => p.map(v => Math.round(v * 1e4) / 1e4)));
  }
  const r5 = v => Math.round(v * 1e5) / 1e5;

  /** เติม S.items และ S.ids จากโมเดล (S เป็นสำเนา) */
  function apply(m, S) {
    const K = S.skin; if (!K) return S; const ids = Object.assign({}, S.ids), items = (S.items || []).slice(), sol = [], cut = [], own = {}, free = id => ids[id] === undefined, roof = roofUnder(m, K.drop === undefined ? 0.12 : K.drop);
    const N = Object.fromEntries((m.nodes || []).map(n => [n.id, n])), SC = Object.fromEntries((m.sections || []).map(s => [s.id, s])), slabs = (m.slabs || []).filter(s => !s.ramp && s.polygon);
    const line = (a, b) => { const L = hyp(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; return { a, b, L, u, n: [-u[1], u[0]] }; };
    const W = (m.walls || []).filter(w => w.path.length === 2 && w.rise === undefined && w.kind !== 'other').map(w => Object.assign(line(...w.path), { w, h: w.t / 2, z0: w.bottom, z1: w.top }));
    // ปลายที่ชนปลายอีกแนว: ยืดปิดมุม
    const corner = (e, p, L) => L.reduce((v, q) => q !== e && Math.abs(e.u[0] * q.u[1] - e.u[1] * q.u[0]) > 0.3 && q.z0 < e.z1 && q.z1 > e.z0 && [q.a, q.b].some(c => hyp(c[0] - p[0], c[1] - p[1]) < 0.011) ? Math.max(v, q.h) : v, 0);
    W.forEach(e => {
      const w = e.w; if (!free(w.id)) return; let z0 = w.bottom; const c = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];
      const on = slabs.find(s => Math.abs(s.top - z0) < 0.002 && [0, e.h + 0.02, -e.h - 0.02, 0.2, -0.2].some(k => inside(s.polygon, c[0] + e.n[0] * k, c[1] + e.n[1] * k))); if (on) z0 -= on.t || 0;   // ผนังตั้งบนพื้น: ปิดขอบพื้นถึงหลังคาน
      own[w.id] = e; sol.push({ q: strip(e.a, e.b, e.h + TK, e.h + TK, corner(e, e.a, W) + TK, corner(e, e.b, W) + TK), z0, z1: w.top_to === 'roof' ? TOP : w.top, roof: w.top_to === 'roof' });
    });
    const M = (m.members || []).filter(q => { const s = SC[q.section], a = N[q.i], b = N[q.j]; return s && s.kind === 'rc_rect' && a && b && ['column', 'beam', 'tie_beam', 'stiffener', 'lintel'].includes(q.type) && free(q.id) && Math.max(a.z, b.z) > S_Z; });
    /** หน้าที่ล้นผิวผนังเล็กน้อย (เสา/คานกว้างกว่าผนัง 2–3 ซม.) วาดเสมอผนัง */
    const flush = (c, n, h, along, half, z0, z1, lim) => { let v = h; W.forEach(e => { if (Math.abs(e.n[0] * n[0] + e.n[1] * n[1]) < 0.999 || e.z0 > z1 + 0.05 || e.z1 < z0 - 0.05) return; const d = (e.a[0] - c[0]) * n[0] + (e.a[1] - c[1]) * n[1] + e.h; if (h - d < 5e-4 || h - d > lim) return; const s = [e.a, e.b].map(p => (p[0] - c[0]) * along[0] + (p[1] - c[1]) * along[1]); if (Math.max(...s) < -half - 0.05 || Math.min(...s) > half + 0.05) return; v = Math.min(v, d); }); return v; };
    const BM = M.filter(q => q.type !== 'column' && q.type !== 'stiffener').map(q => { const a = N[q.i], b = N[q.j], s = SC[q.section]; return Object.assign(line([a.x, a.y], [b.x, b.y]), { id: q.id, type: q.type, h: s.b / 2, z0: a.z - s.h, z1: a.z, tilt: Math.abs(a.z - b.z) >= 1e-3 }); }), JB = BM.filter(e => e.type !== 'lintel');
    const CO = M.filter(q => q.type === 'column').map(q => ({ a: N[q.i], b: N[q.j], s: SC[q.section] })), near2 = (p, r) => hyp(p.x - r.x, p.y - r.y) < 0.005;
    /** ตอม่อที่กว้างกว่าเสาท่อนที่ต่อกันไม่เกิน 3 ซม. วาดเท่าเสา */
    const slim = (q, k) => { const a = N[q.i], v = SC[q.section][k]; return q.type !== 'column' ? v : CO.reduce((r, c) => near2(c.a, a) && c.s[k] < r && v - c.s[k] < 0.062 ? c.s[k] : r, v); };
    M.forEach(q => { if (q.type !== 'column' && q.type !== 'stiffener') return; const a = N[q.i], b = N[q.j], s = { b: slim(q, 'b'), h: slim(q, 'h') }, c = [a.x, a.y], z0 = Math.min(a.z, b.z), z1 = Math.max(a.z, b.z), lim = q.type === 'stiffener' ? 0.06 : 0.031, X = [1, 0], Y = [0, 1], g = (n, h, al, hf) => flush(c, n, h, al, hf, z0, z1, lim) + TK;
      const x1 = g(X, s.b / 2, Y, s.h / 2), x0 = g([-1, 0], s.b / 2, Y, s.h / 2), y1 = g(Y, s.h / 2, X, s.b / 2), y0 = g([0, -1], s.h / 2, X, s.b / 2); ids[q.id] = null; sol.push({ q: [[a.x - x0, a.y - y0], [a.x + x1, a.y - y0], [a.x + x1, a.y + y1], [a.x - x0, a.y + y1]], z0, z1 }); });
    BM.forEach(e => { if (e.tilt) return; ids[e.id] = null; const c = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2], f = n => flush(c, n, e.h, e.u, e.L / 2, e.z0, e.z1, 0.031) + TK, j = e.type === 'lintel' ? () => 0 : p => corner(e, p, JB); sol.push({ q: strip(e.a, e.b, f(e.n), f([-e.n[0], -e.n[1]]), j(e.a) + TK, j(e.b) + TK), z0: e.z0, z1: e.z1 }); });
    const ex = new Set((m.finishes || []).filter(f => f.kind === 'struct').map(f => f.member)); slabs.forEach(s => { if (ex.has(s.id)) sol.push({ q: grow(s.polygon, TK), z0: s.top - s.t, z1: s.top }); });
    (m.openings || []).forEach(o => { const e = own[o.wall], t = (m.opening_types || {})[o.type]; if (!e || !t) return; const at = s => [e.a[0] + e.u[0] * s, e.a[1] + e.u[1] * s], z = e.w.bottom + (t.sill || 0); cut.push({ q: strip(at(o.at - t.w / 2), at(o.at + t.w / 2), e.h + 0.025, e.h + 0.025, 0, 0), z0: z, z1: z + t.h }); });
    Object.keys(own).forEach(id => { ids[id] = null; });
    const eave = (m.roofs || []).map(r => r.eave).filter(v => v > 1), opt = { zlo: K.zlo === undefined ? S_Z : K.zlo, ztop: K.ztop === undefined ? (eave.length ? Math.min(...eave) + 0.05 : TOP) : K.ztop, roof, floors: slabs.filter(s => s.top > 0.3).map(s => ({ q: s.polygon, b: bbox(s.polygon), top: s.top })) };
    shell(sol, cut, opt).forEach(poly => items.push({ m: K.mat || 'body', poly }));
    // แผงที่กำหนดวัสดุไว้และยอดตัดตามหลังคา: ผืนเดียวต่อวัสดุ
    const G = {}; (m.walls || []).forEach(w => { if (w.top_to === 'roof' && ids[w.id] && w.path.length === 2) { const e = { a: w.path[0], b: w.path[1], h: w.t / 2 }; (G[ids[w.id]] = G[ids[w.id]] || []).push({ q: strip(e.a, e.b, e.h + TK, e.h + TK, TK, TK), z0: w.bottom, z1: TOP, roof: true }); ids[w.id] = null; } });
    Object.entries(G).forEach(([k, s]) => shell(s, [], Object.assign({}, opt, { floors: [] })).forEach(poly => items.push({ m: k, poly })));
    (m.finishes || []).forEach(f => {
      const tiled = /กระเบื้อง/.test(f.spec || ''); if (free(f.id) && (f.kind === 'struct' || f.kind === 'wall' && !tiled)) ids[f.id] = null; if (f.kind !== 'struct' || !K.tile) return;
      (f.faces || []).forEach(c => { if (!/กระเบื้อง/.test(c.spec || '') || !c.p || c.p.length !== 2) return; let e = line(...c.p); if (e.u[0] * c.n[1] - e.u[1] * c.n[0] > 0) e = line(c.p[1], c.p[0]); const p = (q, k) => [0, 1].map(i => r3(q[i] + (c.n[i] + k * e.u[i]) * 0.012)), a = p(e.a, -1), b = p(e.b, 1); items.push({ m: K.tile, poly: [[...a, c.z[0]], [...b, c.z[0]], [...b, c.z[1]], [...a, c.z[1]]] }); });
    });
    return Object.assign(S, { ids, items });
  }
  const S_Z = -0.04;
  const API = { apply, shell, roofUnder, strip }; if (typeof module !== 'undefined' && module.exports) module.exports = API; root.WallSkin = API;
})(typeof window !== 'undefined' ? window : globalThis);

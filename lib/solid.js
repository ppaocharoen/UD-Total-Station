/* UD Total Station — รูปทรงตามขนาดหน้าตัดจริงของโครงสร้าง ใช้กับมุมมอง "ขนาดจริง" ในหน้าวิเคราะห์ (วาดด้วย boq/solidgl.js)
 *
 * profile(s)        → { fill: [รูปนูน], edge: [เส้นรอบรูป] } พิกัด [แกน 3, แกน 2] ม. วัดจากแกนชิ้น · null = ไม่รู้ขนาด
 *                     s = หน้าตัดใน .bm.json หรือแถวในตารางหน้าตัดของ "กำหนดเอง"
 * member(l, p)      → { tri, edge } l = { a, b, R, off? } แกนประจำชิ้นชุดเดียวกับตัวคำนวณ (lib/frame3d.js)
 * prism(P, z0, z1)  → แผ่นแนวราบรูปใดก็ได้ (พื้น ฐานราก)
 * foot(s, n)        → ฐานราก (และเข็ม) ของจุดรองรับ s ที่จุด n
 * tri = [จุด, จุด, จุด, ...] ทีละ 3 จุด · edge = [จุด, จุด, ...] ทีละ 2 จุด
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./steelsec.js'));
  else root.Solid = factory(root.SteelSec);
})(typeof self !== 'undefined' ? self : this, function (Sec) {
  'use strict';
  const rect = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], one = P => ({ fill: [P], edge: [P] });
  const ring = (r, n = 20) => Array.from({ length: n }, (_, i) => [r * Math.cos(2 * Math.PI * i / n), r * Math.sin(2 * Math.PI * i / n)]);
  /** ตัว C เอวอยู่ที่ x = 0 ปากหันไปทาง +x · c = 0 ไม่มีขอบ */
  function cee(h, b, c, t) {
    const H = h / 2, k = c > t, fill = [rect(0, t, -H, H), rect(t, b, H - t, H), rect(t, b, -H, -H + t)]; if (k) fill.push(rect(b - t, b, H - c, H - t), rect(b - t, b, -H + t, -H + c));
    return { fill, edge: [k ? [[0, -H], [b, -H], [b, -H + c], [b - t, -H + c], [b - t, -H + t], [t, -H + t], [t, H - t], [b - t, H - t], [b - t, H - c], [b, H - c], [b, H], [0, H]] : [[0, -H], [b, -H], [b, -H + t], [t, -H + t], [t, H - t], [b, H - t], [b, H], [0, H]]] };
  }
  const map = (p, f) => ({ fill: p.fill.map(P => P.map(f)), edge: p.edge.map(P => P.map(f)) }), join = (p, q) => ({ fill: p.fill.concat(q.fill), edge: p.edge.concat(q.edge) });
  const lipped = (h, b, c, t) => { const xc = centre(h, b, c, t); return map(cee(h, b, c, t), ([x, y]) => [xc - x, y]); };   // เอวอยู่ด้าน +3 เหมือนตัวคำนวณ
  const centre = (h, b, c, t) => { const R = cee(h, b, c, t).fill.map(P => [(P[1][0] - P[0][0]) * (P[2][1] - P[1][1]), (P[0][0] + P[1][0]) / 2]); return R.reduce((s, r) => s + r[0] * r[1], 0) / R.reduce((s, r) => s + r[0], 0); };
  const pair = (h, b, c, t) => { const p = map(cee(h, b, c, t), ([x, y]) => [x - b, y]); return join(p, map(p, ([x, y]) => [-x, y])); };   // C 2 ตัวประกบปากชนปาก
  const tube = (b, h, t) => ({ fill: [rect(-b / 2, -b / 2 + t, -h / 2, h / 2), rect(b / 2 - t, b / 2, -h / 2, h / 2), rect(-b / 2 + t, b / 2 - t, h / 2 - t, h / 2), rect(-b / 2 + t, b / 2 - t, -h / 2, -h / 2 + t)], edge: [rect(-b / 2, b / 2, -h / 2, h / 2), rect(-b / 2 + t, b / 2 - t, -h / 2 + t, h / 2 - t)] });
  function wide(h, b, w, f) { const H = h / 2, B = b / 2, W = w / 2; return { fill: [rect(-W, W, -H + f, H - f), rect(-B, B, H - f, H), rect(-B, B, -H, -H + f)], edge: [[[-B, -H], [B, -H], [B, -H + f], [W, -H + f], [W, H - f], [B, H - f], [B, H], [-B, H], [-B, H - f], [-W, H - f], [-W, -H + f], [-B, -H + f]]] }; }
  function byName(name) {
    const p = Sec.props(String(name || '').trim()); if (!p || !(p.H > 0)) return null; const mm = 1e-3, H = p.H * mm, B = (p.B || p.H) * mm, t = (p.t || 0) * mm, w = (p.tw || 0) / 100, f = (p.tf || 0) / 100;
    if (p.fam === 'C2') return pair(H, B, p.C * mm, t); if (p.fam === 'CL') return lipped(H, B, p.C * mm, t); if (p.fam === 'BOX') return tube(B, H, t); if (p.fam === 'WF' || p.fam === 'I') return wide(H, B, w, f);
    if (p.fam === 'PIPE') { const o = ring(H / 2), i = ring(H / 2 - t); return { fill: o.map((q, k) => [q, o[(k + 1) % o.length], i[(k + 1) % o.length], i[k]]), edge: [o, i], round: true }; }
    if (p.fam === 'CH') { const x = p.cx > 0 ? p.cx / 100 : B / 3, h = H / 2; return map({ fill: [rect(0, w, -h, h), rect(w, B, h - f, h), rect(w, B, -h, -h + f)], edge: [[[0, -h], [B, -h], [B, -h + f], [w, -h + f], [w, h - f], [B, h - f], [B, h], [0, h]]] }, ([a, b]) => [x - a, b]); }
    if (p.fam === 'L') { const x = p.cx > 0 ? p.cx / 100 : B / 3.5, y = p.cy > 0 ? p.cy / 100 : H / 3.5; return map({ fill: [rect(0, t, 0, H), rect(t, B, 0, t)], edge: [[[0, 0], [B, 0], [B, t], [t, t], [t, H], [0, H]]] }, ([a, b]) => [a - x, b - y]); }
    return one(rect(-B / 2, B / 2, -H / 2, H / 2));
  }
  function profile(s) {
    if (!s) return null; const d = s.dims || {}, b = +(d.b || s.b), h = +(d.h || s.h), nm = s.name || s.id || '';
    if (s.kind === 'rc_circle') return +s.d > 0 ? Object.assign(one(ring(s.d / 2, 24)), { round: true }) : null;
    if (s.kind === 'rc' || s.kind === 'rc_rect' || s.kind === 'timber') return b > 0 && h > 0 ? one(rect(-b / 2, b / 2, -h / 2, h / 2)) : null;
    const num = String(nm).match(/(\d+(?:\.\d+)?)\s*[xX]\s*(\d+(?:\.\d+)?)\s*[xX]\s*(\d+(?:\.\d+)?)\s*[xX]\s*(\d+(?:\.\d+)?)/), q = num && num.slice(1).map(v => v / 1000);   // ขนาดจากชื่อ เหมือนตัวคำนวณ
    if (q && /^\s*2C/i.test(nm)) return pair(...q); if (s.shape === 'lipped_C' && q) return lipped(...q); if (s.shape === 'box' && b > 0 && h > 0 && +(d.t || s.t) > 0) return tube(b, h, +(d.t || s.t));
    return byName(nm) || (b > 0 && h > 0 ? one(rect(-b / 2, b / 2, -h / 2, h / 2)) : null);
  }
  function member(l, p) {
    const o = l.off || [0, 0, 0], [, e2, e3] = l.R, at = (E, [x, y]) => E.map((v, k) => v + o[k] + y * e2[k] + x * e3[k]), tri = [], edge = [];
    for (const P of p.fill) { const A = P.map(q => at(l.a, q)), B = P.map(q => at(l.b, q)), n = P.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri.push(A[i], A[j], B[j], A[i], B[j], B[i]); } for (let i = 1; i + 1 < n; i++) tri.push(A[0], A[i], A[i + 1], B[0], B[i], B[i + 1]); }
    for (const P of p.edge) { const A = P.map(q => at(l.a, q)), B = P.map(q => at(l.b, q)), n = P.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; edge.push(A[i], A[j], B[i], B[j]); if (!p.round) edge.push(A[i], B[i]); } }
    return { tri, edge };
  }
  /** แบ่งรูปปิดเป็นสามเหลี่ยม (ตัดมุมทีละมุม) */
  function split(P) {
    const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), eq = (p, q) => Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9; let L = P.filter((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9; }); const out = [];
    if (L.reduce((s, p, i) => { const q = L[(i + 1) % L.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) < 0) L = L.slice().reverse();
    while (L.length > 2) {
      let k = L.findIndex((b, i) => { const n = L.length, a = L[(i + n - 1) % n], c = L[(i + 1) % n]; if (cr(a, b, c) <= 1e-12) return false; return !L.some(q => !eq(q, a) && !eq(q, b) && !eq(q, c) && cr(a, b, q) >= 0 && cr(b, c, q) >= 0 && cr(c, a, q) >= 0); });
      if (k < 0) { k = L.findIndex((b, i) => Math.abs(cr(L[(i + L.length - 1) % L.length], b, L[(i + 1) % L.length])) <= 1e-12); if (k < 0) break; L.splice(k, 1); continue; }   // จุดบนเส้นตรงเดียวกัน
      const n = L.length; out.push([L[(k + n - 1) % n], L[k], L[(k + 1) % n]]); L.splice(k, 1);
    }
    return out;
  }
  function prism(P, z0, z1, round) {
    const tri = [], edge = [], n = P.length, u = (p, z) => [p[0], p[1], z]; for (const T of split(P)) tri.push(...T.map(p => u(p, z1)), ...T.map(p => u(p, z0)));
    P.forEach((p, i) => { const q = P[(i + 1) % n]; tri.push(u(p, z0), u(q, z0), u(q, z1), u(p, z0), u(q, z1), u(p, z1)); edge.push(u(p, z0), u(q, z0), u(p, z1), u(q, z1)); if (!round) edge.push(u(p, z0), u(p, z1)); }); return { tri, edge };
  }
  function foot(s, n) {
    if (!n || !(s.b > 0 && s.d > 0 && s.h > 0)) return null; const z = s.bottom === undefined ? n.z - s.h : s.bottom, o = prism(rect(n.x - s.b / 2, n.x + s.b / 2, n.y - s.d / 2, n.y + s.d / 2), z, z + s.h), q = s.piles;
    if (q && q.at && q.size > 0 && q.length > 0) for (const [x, y] of q.at) { const p = prism(ring(q.size / 2, 12).map(([a, b]) => [n.x + x + a, n.y + y + b]), z - q.length, z, true); o.tri.push(...p.tri); o.edge.push(...p.edge); } return o;
  }
  return { profile, member, prism, foot, split };
});

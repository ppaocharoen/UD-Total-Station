/*! qcalc.js — บรรทัดวิธีคิดปริมาณ (calc) รูปแบบเดียวที่คำนวณซ้ำได้ · คู่กับ tools/qcalc.py (ข้อความต้องตรงกันทุกตัวอักษร — ทดสอบใน tools/test_qcalc.py)
 *   [ป้าย: ]นิพจน์ = ค่า หน่วย[ · หมายเหตุ]      เช่น  เหล็กยืน: 4 เส้น × สูง 3.1 = 12.4 ม.
 * นิพจน์: ตัวเลข × / + − ( ) π ปัดขึ้น(…) · คำไทยกำกับตัวเลขได้ (ตัดทิ้งตอนคำนวณ) · ห้ามมีอักษรอังกฤษ (ใส่ในป้าย)
 * แถวเหล็กเสริม: บรรทัดก่อนหน้าเป็นเมตร บรรทัดสุดท้ายป้าย "รวม" แปลงเป็น กก. · calc_sum = บรรทัดระดับแถว (เหล็กรูปพรรณปัดเป็นท่อน · ลวดผูกเหล็ก)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.QCalc = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const COUNT_UNITS = ['ชุด', 'จุด', 'ตัว', 'งาน'];
  const fix = (x, d) => { const p = Math.pow(10, d), v = Math.floor(Math.abs(x) * p + 0.5 + 1e-7) / p; return (x < 0 && v ? '-' : '') + v.toFixed(d); };
  const n = (x, d = 4) => { const s = fix(x, d); return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s; };
  const line = (label, expr, val, unit, note) => (label ? String(label).split(': ').join(' ').split(' = ').join('=') + ': ' : '') + `${expr} = ${n(val, 3)} ${unit}` + (note ? ` · ${note}` : '');
  function split(s) {
    let i = s.indexOf(': '), e = s.indexOf(' = ', i >= 0 ? i : 0);
    if (e < 0) { i = -1; e = s.indexOf(' = '); }
    if (e < 0) throw new Error('ไม่มีเครื่องหมายเท่ากับ: ' + s);
    const rest = s.slice(e + 3), k = rest.indexOf(' · '), a = k < 0 ? rest : rest.slice(0, k), sp = a.indexOf(' ');
    return { label: i >= 0 ? s.slice(0, i) : '', expr: s.slice(i >= 0 ? i + 2 : 0, e), val: +(sp < 0 ? a : a.slice(0, sp)), unit: sp < 0 ? '' : a.slice(sp + 1), note: k < 0 ? '' : rest.slice(k + 3) };
  }
  /** นิพจน์ → สูตร Excel (ไม่มี = นำหน้า) */
  function xl(expr) {
    const t = expr.split('ปัดขึ้น(').join('§(').split('π').join('¶').replace(/[\u0E00-\u0E7F][\u0E00-\u0E7F./]*/g, '').split('×').join('*').split('−').join('-');
    if (!/^[0-9.+\-*/() §¶]*$/.test(t)) throw new Error('นิพจน์มีตัวอักษรที่คำนวณไม่ได้: ' + expr);
    let out = '', st = [];   // CEIL(x) → ROUNDUP(x,0)
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (ch === '§') { out += 'ROUNDUP('; st.push(1); i++; } else if (ch === '(') { out += ch; st.push(0); } else if (ch === ')') { out += st.pop() ? ',0)' : ')'; } else if (ch === '¶') out += 'PI()'; else if (ch !== ' ') out += ch;
    }
    return out;
  }
  /** คำนวณนิพจน์ (ตัวแยกวิเคราะห์เอง ไม่ใช้ eval) */
  function value(expr) {
    const s = xl(expr).split('PI()').join(String(Math.PI)); let i = 0;
    const num = () => {
      if (s[i] === '-') { i++; return -num(); }
      if (s.startsWith('ROUNDUP(', i)) { i += 8; const v = add(); i += 3; return Math.ceil(v - 1e-9); }
      if (s[i] === '(') { i++; const v = add(); i++; return v; }
      const m = /^[0-9.]+/.exec(s.slice(i)); if (!m) throw new Error('นิพจน์ผิดรูปแบบ: ' + expr); i += m[0].length; return +m[0];
    };
    const mul = () => { let v = num(); while (s[i] === '*' || s[i] === '/') { const o = s[i++], w = num(); v = o === '*' ? v * w : v / w; } return v; };
    const add = () => { let v = mul(); while (s[i] === '+' || s[i] === '-') { const o = s[i++], w = mul(); v = o === '+' ? v + w : v - w; } return v; };
    const v = add(); if (i !== s.length) throw new Error('นิพจน์ผิดรูปแบบ: ' + expr); return v;
  }
  function total(lines) { const ps = lines.map(split), last = ps.filter(p => p.label === 'รวม'); return (last.length ? last : ps).reduce((a, p) => a + value(p.expr), 0); }

  // ---------------------------------------------------------------- รูปหลายเหลี่ยม → ผลรวมสี่เหลี่ยม/คางหมู
  function loops(poly) {
    let st = []; const out = [];
    for (const p of poly) { const k = st.findIndex(q => Math.abs(q[0] - p[0]) < 1e-6 && Math.abs(q[1] - p[1]) < 1e-6); if (k >= 0) { out.push(st.slice(k)); st = st.slice(0, k); } st.push(p); }
    out.push(st); return out.filter(l => l.length > 2);
  }
  const signed = l => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + (p[0] * q[1] - q[0] * p[1]); }, 0) / 2;
  function strips(l, a) {
    const b = 1 - a, cs = [];
    l.map(p => p[a]).sort((x, y) => x - y).forEach(v => { if (!cs.length || v - cs[cs.length - 1] > 1e-6) cs.push(v); });
    const out = []; let prev = {};
    for (let c = 0; c + 1 < cs.length; c++) {
      const lo = cs[c], hi = cs[c + 1], mid = (lo + hi) / 2, xs = [];
      l.forEach((p, i) => { const q = l[(i + 1) % l.length]; if ((p[a] < mid) !== (q[a] < mid)) { const at = t => p[b] + (q[b] - p[b]) * (t - p[a]) / (q[a] - p[a]); xs.push([at(mid), at(lo), at(hi)]); } });
      xs.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
      const cur = {};
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const u = xs[i], w = xs[i + 1], key = [n(u[1]), n(u[2]), n(w[1]), n(w[2])].join('|'); let k;
        if (n(u[1]) === n(u[2]) && n(w[1]) === n(w[2]) && prev[key] !== undefined) { k = prev[key]; out[k][2] += hi - lo; } else { k = out.length; out.push([w[1] - u[1], w[2] - u[2], hi - lo]); }
        cur[key] = k;
      }
      prev = cur;
    }
    return out;
  }
  const par = (e, k) => k > 1 ? `(${e})` : e;
  function poly(p) {
    const ls = loops(p).map((l, i) => [l, i]).sort((x, y) => Math.abs(signed(y[0])) - Math.abs(signed(x[0])) || x[1] - y[1]).map(x => x[0]);
    if (!ls.length) return ['0', 1];
    const s0 = signed(ls[0]); let out = '', cnt = 0;
    ls.forEach((l, i) => {
      const A = signed(l); if (Math.abs(A) < 5e-5) return;
      const sx = strips(l, 0), sy = strips(l, 1), st = sx.length < sy.length ? sx : sy; let e, k;
      if (st.length > 6) { e = `รูปหลายเหลี่ยมตามพิกัด ${n(Math.abs(A))}`; k = 1; } else { e = st.map(([w0, w1, h]) => n(w0) === n(w1) ? `${n(w0)} × ${n(h)}` : `(${n(w0)} + ${n(w1)}) / 2 × ${n(h)}`).join(' + '); k = st.length; }
      if (i) { const neg = (A > 0) !== (s0 > 0); out += (neg ? ' − ช่อง ' : ' + ') + (neg && k > 1 ? `(${e})` : e); } else out = e;
      cnt += k;
    });
    return [out, cnt];
  }
  const d2 = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
  function perim(p) {
    const d = p.map((q, i) => n(d2(q, p[(i + 1) % p.length])));
    return d.length === 4 && d[0] === d[2] && d[1] === d[3] ? `2 × (${d[0]} + ${d[1]})` : '(' + d.filter(x => x !== '0').join(' + ') + ')';
  }
  const path = pts => pts.slice(1).map((q, i) => n(Math.hypot(...q.map((v, k) => v - pts[i][k])))).filter(x => x !== '0').join(' + ') || '0';

  // ---------------------------------------------------------------- งานผิว
  function finCands(f, m) {
    const out = [], x = (m.qty_calc || {})[f.id]; if (x) out.push([['', x]]);
    const w = (m.walls || []).find(y => y.id === f.wall), sl = f.slope, rp = f.ramp, ks = [''], OT = m.opening_types || {};
    if (sl && sl.dz) ks.push(` × ตัวคูณแนวเอียง ${n(Math.hypot(1, sl.dz), 6)}`);
    let base = null;
    if (f.rects && f.rects.length) { const r = f.rects.map(v => `${n(Math.abs(v[2] - v[0]))} × ${n(Math.abs(v[3] - v[1]))}`); base = [r.join(' + '), r.length]; }
    else if (f.polygon && f.polygon.length) {
      let [e, k] = poly(f.polygon);
      (f.holes || []).forEach(h => { const [he, hk] = poly(h); e = `${e} − ช่อง ${par(he, hk)}`; k++; });
      base = [e, k];
      if (rp && rp.dir) { const a = rp.dir.includes('X') ? 0 : 1, cs = f.polygon.map(p => p[a]), run = Math.max(...cs) - Math.min(...cs); if (run > 0) ks.push(` × ตัวคูณแนวเอียง ${n(Math.hypot(1, (rp.high - rp.low) / run), 6)}`); }
    }
    if (base) ks.forEach(k => out.push([['', k ? par(...base) + k : base[0]]]));
    if (f.faces && f.faces.length) {
      const ls = f.faces.map(c => ['', `กว้าง ${n(d2(c.p[0], c.p[1]))} × สูง ${n(c.z[1] - c.z[0])}`]);
      (f.heads || []).forEach(h => { const o = (m.openings || []).find(y => y.id === h.opening), t = OT[(o || {}).type]; if (t && w) ls.push(['ท้องหัวช่อง', `${n(t.w)} × หนาผนัง ${n(w.t)}`]); });
      out.push(ls);
    }
    if (f.u && f.u.length && f.height) {
      const lu = `ยาว ${n(f.u[1] - f.u[0])}`, g = `${lu} × สูง ${n(f.height)}`;
      if (w) {
        const ops = [], z0 = w.top - f.height, z1 = w.top;
        (m.openings || []).forEach(o => {
          const t = OT[o.type]; if (o.wall !== w.id || !t) return;
          const b = w.bottom + (o.sill === undefined || o.sill === null ? (t.sill || 0) : o.sill);
          ops.push([Math.min(o.at + t.w / 2, f.u[1]) - Math.max(o.at - t.w / 2, f.u[0]), Math.min(o.at + t.w, f.u[1]) - Math.max(o.at, f.u[0]), Math.min(b + t.h, z1) - Math.max(b, z0), t]);
        });
        for (const k of [0, 1]) { const e = ops.filter(o => o[k] > 1e-6 && o[2] > 1e-6).map(o => ` − ช่องเปิด ${n(o[k])} × ${n(o[2])}`).join(''); if (e) out.push([['', g + e]]); }
        const e = ops.map(o => ` − ช่องเปิด ${n(o[3].w)} × ${n(o[3].h)}`).join(''); if (e) out.push([['', g + e]]);
      }
      out.push([['', g]]);
      if (w) out.push([['', `${lu} × (ข้าง ${n(f.height)} + ครึ่งหลังคัน ${n(w.t)} / 2)`]]);
    }
    if (w) { let L = 0; for (let i = 0; i + 1 < w.path.length; i++) L += d2(w.path[i], w.path[i + 1]); out.push([['', `ยาว ${n(L)} × สูง ${n(f.height || w.top - w.bottom)}`]]); }
    const pts = (f.polygon && f.polygon.length) ? f.polygon : [].concat(...(f.rects || []).map(r => [r.slice(0, 2), r.slice(2)]));
    if (pts.length) { const d = [0, 1].map(a => Math.max(...pts.map(p => p[a])) - Math.min(...pts.map(p => p[a]))); out.push([['', `ยาว ${n(Math.max(...d))}`]]); }
    return out;
  }
  function finLines(f, q, unit, m) {
    for (const c of finCands(f, m)) {
      let v; try { v = c.map(e => value(e[1])); } catch (err) { continue; }
      if (Math.abs(v.reduce((a, x) => a + x, 0) - q) <= (unit === 'ม.' ? 0.0055 : 0.0016)) return c.map((e, i) => line(e[0], e[1], v[i], unit));
    }
    return [line('ปริมาณที่ระบุในโมเดล', n(q), q, unit)];
  }
  /** พื้นที่ฉาบ/ทาสีที่ระบุรายด้านของผนัง → สูตรของผิวแต่ละผืน (pieces ไม่ส่ง = งานผิว counted_by wall ของผนังนี้) */
  function wallSideLines(w, sd, q, m, pieces, what = 'ฉาบ') {
    const ps = pieces || (m.finishes || []).filter(f => f.counted_by === 'wall' && f.wall === w.id), th = { int: 'ภายใน', ext: 'ภายนอก' };
    for (const sel of [ps.filter(f => (f.spec || '').includes(th[sd])), ps]) if (sel.length && Math.abs(sel.reduce((a, f) => a + (f.qty || 0), 0) - q) <= 0.0016) return [].concat(...sel.map(f => finLines(f, f.qty, 'ตร.ม.', m)));
    return [line(`พื้นที่${what}ที่ระบุในโมเดล`, n(q), q, 'ตร.ม.')];
  }
  return { COUNT_UNITS, fix, n, line, split, xl, value, total, poly, par, perim, path, finLines, wallSideLines };
});

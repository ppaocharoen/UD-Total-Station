/* UD Total Station — ภาพโครงสร้างหน้าวิเคราะห์ (canvas 2D ฉายขนาน): หมุน เลื่อน ซูม แตะเลือกชิ้น แผนภาพแรง และรูปแอ่น
   นิ้วเดียว/ลากซ้าย = หมุน (โครง 2 มิติ = เลื่อน) · สองนิ้ว = เลื่อน+ซูม · ล้อ = ซูม · สีมาจากตัวแปรธีม */
'use strict';
class AnView {
  constructor(cv, onPick) {
    this.cv = cv; this.onPick = onPick; this.flat = false; this.lines = []; this.sups = []; this.diag = null; this.def = null; this.sel = ''; this.names = false; this.hide = new Set(); this.az = -0.6; this.el = 0.45; this.c = [0, 0, 0]; this.k = 40; this.ox = 0; this.oy = 0; this.P = new Map(); this.bind();
    this.ro = new ResizeObserver(() => { const w = this.w; this.size(); if (!w && this.w) this.fit(); else this.draw(); }); this.ro.observe(cv);
  }
  destroy() { this.ro.disconnect(); }
  size() { const r = this.cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); this.w = r.width; this.h = r.height; this.cv.width = Math.round(r.width * d); this.cv.height = Math.round(r.height * d); this.d = d; }
  set(o) { Object.assign(this, o); this.draw(); }
  cam() { const { az, el, c, k, ox, oy, dim, w, h } = this; return { az, el, c, k, ox, oy, dim, w, h }; }
  /** มุมมองเดิมหลังคำนวณใหม่ */
  camera(q) { if (!this.w) this.size(); if (!this.w || Math.abs(q.w - this.w) > 2) return this.fit(); const { az, el, c, k, ox, oy, dim } = q; Object.assign(this, { az, el, c, k, ox, oy: oy + (this.h - q.h) / 2, dim }); this.draw(); }
  view(name) { const v = { iso: [-0.6, 0.45], plan: [0, Math.PI / 2], front: [0, 0], side: [Math.PI / 2, 0] }[name]; if (v) [this.az, this.el] = v; this.fit(); }
  axes() { const a = this.az, e = this.el; return [[Math.cos(a), Math.sin(a), 0], [-Math.sin(a) * Math.sin(e), Math.cos(a) * Math.sin(e), Math.cos(e)]]; }
  pr(p) { const [r, u] = this._ax, d = [p[0] - this.c[0], p[1] - this.c[1], p[2] - this.c[2]]; return [this.ox + this.k * (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]), this.oy - this.k * (d[0] * u[0] + d[1] * u[1] + d[2] * u[2])]; }
  shown() { return this.lines.filter(l => !this.hide.has(l.g) && (!this.only || this.only(l))); }
  fit() {
    if (!this.w) this.size(); if (!this.w || !this.lines.length) return this.draw();
    const pts = this.lines.flatMap(l => [l.a, l.b]), mn = [0, 1, 2].map(i => Math.min(...pts.map(p => p[i]))), mx = [0, 1, 2].map(i => Math.max(...pts.map(p => p[i])));
    this.c = mn.map((v, i) => (v + mx[i]) / 2); this.dim = Math.hypot(...mx.map((v, i) => v - mn[i])) || 1; this.k = 1; this.ox = this.oy = 0; this._ax = this.axes();
    const q = pts.map(p => this.pr(p)), x0 = Math.min(...q.map(p => p[0])), x1 = Math.max(...q.map(p => p[0])), y0 = Math.min(...q.map(p => p[1])), y1 = Math.max(...q.map(p => p[1])), m = this.flat ? 48 : 36, pad = this.flat ? 0.24 * this.dim : 0;   // เผื่อที่ให้แผนภาพแรงของโครง 2 มิติ
    this.k = Math.min((this.w - 2 * m) / Math.max(x1 - x0 + pad, 0.5), (this.h - 2 * m) / Math.max(y1 - y0 + pad, 0.5), 400); this.ox = this.w / 2 - this.k * (x0 + x1) / 2; this.oy = this.h / 2 - this.k * (y0 + y1) / 2; this.draw();
  }
  zoom(f, x, y) { const k = Math.min(Math.max(this.k * f, 2), 3000); f = k / this.k; this.k = k; this.ox = x + (this.ox - x) * f; this.oy = y + (this.oy - y) * f; this.draw(); }
  bind() {
    const cv = this.cv, at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; let moved = 0, multi = false;
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); if (!this.P.size) { moved = 0; multi = false; } this.P.set(e.pointerId, at(e)); if (this.P.size > 1) multi = true; };
    cv.onpointermove = e => {
      const p = this.P.get(e.pointerId); if (!p) return; const q = at(e), dx = q[0] - p[0], dy = q[1] - p[1]; moved += Math.abs(dx) + Math.abs(dy);
      if (this.P.size === 2) { const o = [...this.P.entries()].find(([i]) => i !== e.pointerId)[1], d0 = Math.hypot(p[0] - o[0], p[1] - o[1]), d1 = Math.hypot(q[0] - o[0], q[1] - o[1]); this.ox += dx / 2; this.oy += dy / 2; this.P.set(e.pointerId, q); return d0 > 5 ? this.zoom(d1 / d0, (q[0] + o[0]) / 2, (q[1] + o[1]) / 2) : this.draw(); }
      this.P.set(e.pointerId, q); if (moved < 5) return;
      if (this.flat || e.buttons === 2 || e.shiftKey) { this.ox += dx; this.oy += dy; }
      else { const c = this.pr(this.c); this.az -= dx * 0.008; this.el = Math.min(Math.PI / 2, Math.max(-0.3, this.el + dy * 0.008)); this._ax = this.axes(); const n = this.pr(this.c); this.ox += c[0] - n[0]; this.oy += c[1] - n[1]; }
      this.draw();
    };
    const up = e => { const q = this.P.get(e.pointerId); this.P.delete(e.pointerId); if (q && e.type === 'pointerup' && moved < 6 && !multi) this.pick(q, e.pointerType === 'mouse' ? 10 : 22); };
    cv.onpointerup = up; cv.onpointercancel = up; cv.oncontextmenu = e => e.preventDefault();
    cv.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = at(e); this.zoom(Math.exp(-e.deltaY * 0.0015), x, y); }, { passive: false });
    cv.onkeydown = e => { const s = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (s) { e.preventDefault(); this.ox += s[0] * 30; this.oy += s[1] * 30; this.draw(); } else if (e.key === '+' || e.key === '=') this.zoom(1.2, this.w / 2, this.h / 2); else if (e.key === '-') this.zoom(1 / 1.2, this.w / 2, this.h / 2); else if (e.key === '0') this.fit(); };
  }
  pick(q, tol) {
    if (this.pts) {   // โหมดแก้โครงสร้าง: จุดก่อน แล้วชิ้น แล้วพื้น · จุดซ้อนกัน = จุดที่อยู่ใกล้ตา
      const e = this.el, dir = [Math.sin(this.az) * Math.cos(e), -Math.cos(this.az) * Math.cos(e), Math.sin(e)], deep = p => p[0] * dir[0] + p[1] * dir[1] + p[2] * dir[2]; let n = null;
      for (const o of this.pts) { const [x, y] = this.pr(o.p), d = Math.hypot(x - q[0], y - q[1]); if (d < tol && (!n || d < n.d - 2 || d < n.d + 2 && deep(o.p) > n.z)) n = { d, z: deep(o.p), id: o.id }; } if (n) return this.onPick(n.id, 'pt');
    }
    if (this.solid && SolidGL.ok()) { const i = SolidGL.pick(this, q[0], q[1]); if (i) return this.onPick(i); }
    let b = tol, id = ''; for (const l of this.shown()) { const [ax, ay] = this.pr(l.a), [bx, by] = this.pr(l.b), dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? Math.min(1, Math.max(0, ((q[0] - ax) * dx + (q[1] - ay) * dy) / L)) : 0, d = Math.hypot(ax + t * dx - q[0], ay + t * dy - q[1]); if (d < b - 0.01) { b = d; id = l.id; } }
    if (!id) for (const o of this.areas || []) { const P = o.P.map(p => this.pr(p)); let r = false; P.forEach(([x0, y0], i) => { const [x1, y1] = P[(i + 1) % P.length]; if ((y0 > q[1]) !== (y1 > q[1]) && q[0] < x0 + (x1 - x0) * (q[1] - y0) / (y1 - y0)) r = !r; }); if (r) return this.onPick(o.id, 'area'); }
    this.onPick(id);
  }
  draw() { if (this._f) return; this._f = requestAnimationFrame(() => { this._f = 0; this.paint(); }); }
  /** วาดรูปทรงตามขนาดจริง (boq/solidgl.js) → ชิ้นที่วาดแล้ว · null = เครื่องวาดไม่ได้ */
  body(L, col) {
    if (!SolidGL.ok()) return null; const on = new Set(L.map(l => l.id)), I = this.solid, sel = this.many ? [...this.many, ...[...(this.areaSel || [])].map(i => 'sl:' + i)] : [this.sel], key = [I.length, L.length, ...L.map(l => l.id), '|', this.only ? this.onlyKey : '', '|', ...sel, '|', ...Object.values(col)].join();
    if (this._sk !== key || SolidGL.key !== key) { this._sk = key; this._si = I.filter(q => (q.kind === 'slab' || q.kind === 'foot' ? !this.only || this.only({ a: q.at, b: q.at }) : on.has(q.id))); }
    const hit = new Set(sel); SolidGL.load(this._si, key, col, id => hit.has(id)); this.cv.getContext('2d').drawImage(SolidGL.draw(this), 0, 0, this.w, this.h); return new Set(I.filter(q => on.has(q.id)).map(q => q.id));
  }
  paint() {
    if (!this.w) this.size(); if (!this.w) return;
    const g = this.cv.getContext('2d'), css = getComputedStyle(this.cv), v = n => css.getPropertyValue(n).trim(), col = { line: v('--text2'), dim: v('--text3'), sel: v('--amber'), pos: v('--cyan'), neg: v('--red'), sup: v('--green'), text: v('--text'), bg: v('--solid') || v('--bg') };
    g.setTransform(this.d, 0, 0, this.d, 0, 0); g.clearRect(0, 0, this.w, this.h); this._ax = this.axes(); g.lineCap = g.lineJoin = 'round'; g.font = '12px ' + (css.fontFamily || 'sans-serif');
    const L = this.shown(), poly = (P, close) => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (close) g.closePath(); }, D = this.diag, U = this.def, W = this.load, many = this.many, tags = [];
    const add = (a, b, s) => a.map((x, i) => x + b[i] * s), on = (l, x) => l.a.map((q, i) => q + (l.b[i] - q) * x / l.L);
    for (const o of this.areas || []) { const hit = this.areaSel.has(o.id); g.globalAlpha = hit ? 0.4 : 0.1; g.fillStyle = hit ? col.sel : col.sup; poly(o.P.map(p => this.pr(p)), true); g.fill(); }
    g.globalAlpha = U ? 0.45 : 1;
    const body = this.solid && this.body(L, col), bare = body ? L.filter(l => !body.has(l.id)) : L;   // มุมมองขนาดจริง: เหลือเส้นเฉพาะชิ้นที่ไม่รู้ขนาดหน้าตัด
    for (const l of bare) { const hit = many ? many.has(l.id) : l.id === this.sel; g.strokeStyle = hit ? col.sel : (D || U || W) ? col.dim : col.line; g.lineWidth = hit ? 4 : this.flat ? 2.5 : 1.4; poly([this.pr(l.a), this.pr(l.b)]); g.stroke(); }
    g.globalAlpha = 1;
    const base = new Set(body ? this.solid.filter(q => q.kind === 'foot').map(q => q.at.join()) : []);
    for (const s of this.sups) { if (base.has(s.p.join())) continue; if (this.only && !this.only({ a: s.p, b: s.p })) continue; const [x, y] = this.pr(s.p); g.strokeStyle = g.fillStyle = col.sup; g.lineWidth = 1.5; g.beginPath(); if (s.t === 'fix') g.rect(x - 7, y, 14, 6); else if (s.t === 'roll') { g.moveTo(x, y); g.lineTo(x - 7, y + 9); g.lineTo(x + 7, y + 9); g.closePath(); g.moveTo(x - 8, y + 13); g.lineTo(x + 8, y + 13); } else { g.moveTo(x, y); g.lineTo(x - 7, y + 11); g.lineTo(x + 7, y + 11); g.closePath(); } g.stroke(); }
    if (D) {
      const s = D.max > 0 ? D.size * this.dim / D.max : 0;
      for (const l of L) {
        const pts = D.map[l.id]; if (!pts) continue; const ax = l.R[D.axis], one = (k, best) => {
          for (let i = 0; i + 1 < pts.length; i++) {
            const a = pts[i], b = pts[i + 1]; if (b.x - a.x < 1e-9) continue; const va = a[k], vb = b[k], q = [on(l, a.x), add(on(l, a.x), ax, va * s * D.sign), add(on(l, b.x), ax, vb * s * D.sign), on(l, b.x)].map(p => this.pr(p));
            g.fillStyle = g.strokeStyle = va + vb >= 0 ? col.pos : col.neg; g.globalAlpha = 0.22; poly(q, true); g.fill(); g.globalAlpha = 0.9; g.lineWidth = 1.2; poly([q[1], q[2]]); g.stroke();
          }
          g.globalAlpha = 1; if ((this.flat || l.id === this.sel) && D.max > 0) { let m = null; pts.forEach(p => { if (!m || best(p[k], m[k])) m = p; }); if (Math.abs(m[k]) > D.max * 0.02) tags.push([this.pr(add(on(l, m.x), ax, m[k] * s * D.sign)), D.fmt(m[k]), m[k] >= 0 ? col.pos : col.neg]); }
        };
        if (D.env) { one('max', (a, b) => a > b); one('min', (a, b) => a < b); } else one('v', (a, b) => Math.abs(a) > Math.abs(b));
      }
    }
    if (W) {   // น้ำหนักที่ใส่: แถบแผ่กับลูกศรชี้เข้าหาชิ้น ตามทิศแรง
      const ids = new Map(L.map(l => [l.id, l])), sc = W.size * this.dim, arrow = (p, d, h) => { const a = this.pr(add(p, d, -h)), b = this.pr(p), n = Math.hypot(b[0] - a[0], b[1] - a[1]); poly([a, b]); g.stroke(); if (n < 3) return; const u = [(b[0] - a[0]) / n, (b[1] - a[1]) / n], z = Math.min(6, n / 2); poly([[b[0] - u[0] * z - u[1] * z * 0.5, b[1] - u[1] * z + u[0] * z * 0.5], b, [b[0] - u[0] * z + u[1] * z * 0.5, b[1] - u[1] * z - u[0] * z * 0.5]]); g.stroke(); };
      g.strokeStyle = g.fillStyle = col.pos; g.lineWidth = 1.2;
      for (const q of W.dist) { const l = ids.get(q.id), ha = q.wa / W.max * sc, hb = q.wb / W.max * sc, A = on(l, q.a), B = on(l, q.b), n = Math.max(1, Math.min(8, Math.round((q.b - q.a) * this.k / 28))); g.globalAlpha = 0.15; poly([A, add(A, q.d, -ha), add(B, q.d, -hb), B].map(p => this.pr(p)), true); g.fill(); g.globalAlpha = 0.85; poly([add(A, q.d, -ha), add(B, q.d, -hb)].map(p => this.pr(p))); g.stroke(); for (let i = 0; i <= n; i++) arrow(on(l, q.a + (q.b - q.a) * i / n), q.d, ha + (hb - ha) * i / n); if (this.flat || (many ? many.has(q.id) : q.id === this.sel)) tags.push([this.pr(add(on(l, (q.a + q.b) / 2), q.d, -(ha + hb) / 2)), (q.wa === q.wb ? W.fmt(Math.abs(q.wa)) : W.fmt(Math.abs(q.wa)) + '–' + W.fmt(Math.abs(q.wb))) + ' กก./ม.', col.pos]); }
      g.globalAlpha = 1; g.strokeStyle = col.neg; g.lineWidth = 2; for (const q of W.pts) { if (q.F) arrow(q.p, q.d, Math.sign(q.F) * sc * (0.6 + 0.8 * Math.abs(q.F) / W.pmax)); if (q.t || this.flat || W.pts.length <= 12 || q.id === this.sel) tags.push([this.pr(q.F ? add(q.p, q.d, -Math.sign(q.F) * sc * (0.6 + 0.8 * Math.abs(q.F) / W.pmax)) : q.p), q.t || W.fmt(Math.abs(q.F)) + ' กก.', col.neg]); }
    }
    if (U) for (const l of L) { const p = U.map[l.id]; if (!p) continue; g.strokeStyle = l.id === this.sel ? col.sel : col.pos; g.lineWidth = l.id === this.sel ? 3.5 : 2; poly(p.map(q => this.pr(add(on(l, q.x), q.u, U.scale)))); g.stroke(); }
    if (this.names) { g.fillStyle = col.dim; for (const l of L) { const [x, y] = this.pr(on(l, l.L / 2)); g.fillText(l.id, x + 5, y - 5); } }
    if (this.grid) { g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col.text; g.font = '600 13px ' + (css.fontFamily || 'sans-serif'); for (const [t, a, b] of this.grid) { const p = this.pr(a), q = this.pr(b), n = Math.hypot(p[0] - q[0], p[1] - q[1]); if (n > 20) g.fillText(t, p[0] + (p[0] - q[0]) / n * 22, p[1] + (p[1] - q[1]) / n * 22); } g.textAlign = 'left'; g.font = '12px ' + (css.fontFamily || 'sans-serif'); }
    if (this.pts) for (const o of this.pts) { const [x, y] = this.pr(o.p), i = this.ptSel.indexOf(o.id); g.beginPath(); g.arc(x, y, i < 0 ? 3.5 : 7, 0, 7); g.fillStyle = i < 0 ? col.bg : col.sel; g.strokeStyle = i < 0 ? col.pos : col.text; g.lineWidth = 1.5; g.fill(); g.stroke(); }
    const box = []; g.textBaseline = 'middle';
    for (const [p, t, c] of tags) { const w = g.measureText(t).width, x = Math.min(Math.max(p[0] + 5, 3), this.w - w - 5); let y = Math.min(Math.max(p[1], 10), this.h - 10); if (box.some(b => x < b[0] + b[2] && x + w > b[0] && Math.abs(y - b[1]) < 14)) y += 15; if (box.some(b => x < b[0] + b[2] && x + w > b[0] && Math.abs(y - b[1]) < 14)) continue; box.push([x, y, w]); g.fillStyle = col.bg; g.globalAlpha = 0.85; g.fillRect(x - 3, y - 8, w + 6, 16); g.globalAlpha = 1; g.fillStyle = c; g.fillText(t, x, y); }
    g.textBaseline = 'alphabetic';
  }
}

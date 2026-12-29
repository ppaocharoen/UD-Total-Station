/* UD Total Station — หาขนาดฐานรากจากแรงลงฐานทุกชุดผสม ของอาคารที่สร้างในเว็บ (meta.built) · แท็บวิเคราะห์โครงสร้าง
 * ตรวจด้วยตัวเดียวกับหน้าออกแบบ (RcWsd.footingDesignMulti / PileCap.pileCapDesignMulti) แล้วเขียนขนาดลง supports ของโมเดล
 *
 * react(m, res, node)    แรงปฏิกิริยาที่ใช้กับฐานราก รายชุด (แรงลม 70%) → { R: { ชุด: [6 ค่า] }, k } · windK(m, res) ทั้งอาคาร
 * loads(m, res)          แรงของแต่ละจุดรองรับ → [{ id, node, x, y, z, bx, by, mat, fcp, pinned, sets: [{ P, Mx, My, Hx, Hy, tag }], up }]
 * size(m, res, opt)      opt = { kind: 'spread', qa, depth, minB, minT, groups, c } หรือ { kind: 'pile', pile, len, cap, depth, minT, c }
 *                        c = เกณฑ์ของหน้าออกแบบ → { err } หรือ { rows: [{ mark, ids, b, d, h, n, … }], bad: [{ id, why }] }
 * apply(m, r, opt)       เขียนผลลง supports → รายการ id ที่ขนาดเปลี่ยน
 * check(m, res, c)       ตรวจฐานที่มีอยู่กับแรงปัจจุบัน → [{ id, mark, ok, why, use, P }]
 * overlap(m)             ฐานที่ซ้อนกัน → [[id, id]] · setRow(m, mark, size) แก้ขนาดเอง · setMark(m, id, mark) ใช้ฐานแบบเดียวกับแบบอื่น
 *
 * ระดับ: จุดรองรับ = หลังฐาน · ท้องฐาน = หลังฐาน − หนา · Df = ระดับดิน − ท้องฐาน (ฐานหนาขึ้น Df ลึกขึ้นตาม)
 * โมเมนต์ที่ท้องฐานแผ่ = โมเมนต์ที่โคนเสา + แรงราบ × ความหนา · แรงยก: 0.6 × (น้ำหนักฐาน + ดินบนฐาน) ต้องไม่น้อยกว่าแรงยก
 * แรงลม (Earth เลือก 29 ธ.ค. 2569): มยผ.1311-50 คำอธิบายประกอบรูปที่ ข.1 ข้อ 5 ออกแบบฐานรากใช้ 70% ของแรงลม ยกเว้นส่วนยึดโครงอาคารกับฐานราก
 *   เสาและตอม่อจึงใช้แรงลมเต็มค่าเหมือนเดิม · ผลที่ไม่มีแรงแยกรายกรณี หรือรวมกลับแล้วไม่ตรงกับชุด ใช้แรงลมเต็มค่า (ไม่ลดโดยไม่มีหลักฐาน)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rcwsd.js'), require('./pilecap.js'));
  else root.FootSize = factory(root.RcWsd, root.PileCap);
})(typeof self !== 'undefined' ? self : this, function (RcWsd, PileCap) {
  'use strict';
  const rd = (v, n) => Number(v.toFixed(n)), up05 = v => rd(Math.ceil(v / 0.05 - 1e-6) * 0.05, 2), MAXB = 6, MAXT = 1.5, RC = 2400;
  const isFoot = s => s.kind === 'spread' || s.kind === 'pile_cap';
  const gl = m => ((m.levels || []).find(l => l.name === 'GL') || { z: 0 }).z;

  const WIND = 0.7;
  /** k = 0.7 ลดแรงลมแล้วทุกชุดที่มีลม · 1 = มีชุดที่ยังใช้แรงลมเต็มค่า · 0 = ไม่มีชุดที่มีลม */
  function react(m, res, node) {
    const rr = (res.reactions || {})[node]; if (!rr) return { R: null, k: 0 };
    const W = new Set((((m.loads || {}).patterns) || []).filter(p => p.kind === 'wind').map(p => p.id)), R = Object.assign({}, rr); let k = 0;
    for (const c of m.combos || []) {
      const v = rr[c.id], F = Object.entries(c.factors || {}).filter(([, f]) => +f), w = F.filter(([p]) => W.has(p)); if (!v || !w.length) continue;
      const sum = L => [0, 1, 2, 3, 4, 5].map(i => L.reduce((s, [p, f]) => s + (+rr[p][i] || 0) * f, 0)), full = F.every(([p]) => rr[p]) ? sum(F) : null;
      if (!full || full.some((q, i) => Math.abs(q - (+v[i] || 0)) > Math.max(1, Math.abs(q) * 1e-3))) { k = 1; continue; }
      const q = sum(w); R[c.id] = v.map((a, i) => (+a || 0) - (1 - WIND) * q[i]); if (!k) k = WIND;
    }
    return { R, k };
  }
  const windK = (m, res) => (m.supports || []).reduce((k, s) => Math.max(k, react(m, res, s.node).k), 0);

  function loads(m, res) {
    const N = new Map(m.nodes.map(n => [n.id, n])), S = new Map(m.sections.map(s => [s.id, s])), M = new Map((m.materials || []).map(x => [x.id, x])), use = new Set(res.cases_used || m.combos.map(c => c.id));
    return m.supports.map(s => {
      const n = N.get(s.node), col = m.members.find(x => x.type === 'column' && (x.i === s.node || x.j === s.node)), sec = col && S.get(col.section), rr = react(m, res, s.node).R, sets = []; let up = null;
      if (rr) for (const [tag, v] of Object.entries(rr)) {
        if (!use.has(tag)) continue; const q = { P: v[2], Mx: Math.abs(v[3]), My: Math.abs(v[4]), Hx: Math.abs(v[0]), Hy: Math.abs(v[1]), tag };
        if (q.P > 0) sets.push(q); else if (q.P < 0 && (!up || -q.P > up.T)) up = { T: -q.P, tag };
      }
      const mat = col && col.material; return { id: s.id, node: s.node, x: n.x, y: n.y, z: n.z, col: !!sec, bx: sec ? sec.b : 0, by: sec ? sec.h : 0, mat, fcp: mat ? RcWsd.fcCyl(M.get(mat) || {}) : 0, pinned: s.fixity === 'pinned', sets, up };
    });
  }
  const critOf = (f, c) => RcWsd.criteria({ fcp: f.fcp, F: +c.F, mode: +c.mode, fy: +c.fy, fyv: +c.fyv });
  const maxP = f => Math.max(0, ...f.sets.map(s => s.P));
  const noCol = f => (!f.col ? 'ไม่มีเสาคอนกรีตบนฐานนี้' : !f.sets.length && !f.up ? 'ไม่มีแรงลงฐาน' : !f.sets.length ? 'มีแต่แรงยกทุกชุด' : '');

  // ------------------------------------------------------------------ ฐานแผ่
  /** ตรวจฐานแผ่ขนาดหนึ่งกับจุดรองรับหนึ่งจุด */
  function spread(f, z, o) {
    const c = o.c, Df = o.G - f.z + z.h, W = z.b * z.d * (z.h * RC + (Df - z.h) * +c.gamma);
    if (f.up && 0.6 * W < f.up.T) return { ok: false, why: `แรงยก ${Math.round(f.up.T).toLocaleString('en-US')} กก. (${f.up.tag}) มากกว่า 0.6 × น้ำหนักฐานและดิน`, grow: 'b', use: f.up.T / (0.6 * W) };
    const sets = f.sets.map(s => ({ P: s.P, Mx: s.Mx + s.Hy * z.h, My: s.My + s.Hx * z.h, tag: s.tag }));
    const p = { cov: +c.ftCov, t: z.h, Bx: z.b, By: z.d, Df, qa: o.qa, gamma: +c.gamma, pier: 1, bx: f.bx, by: f.by }, d = RcWsd.footingDesignMulti(p, sets, critOf(f, c), { dias: c.ftDias.map(Number) });
    const q = sets.reduce((a, s) => { const w = (s.P + W) / (z.b * z.d), e = w + Math.max(6 * s.Mx / (z.b * z.d * z.d), 6 * s.My / (z.d * z.b * z.b)); return e > a.q ? { q: e, tag: s.tag } : a; }, { q: 0, tag: '' });
    return { ok: d.ok, why: d.error || '', grow: /บาง/.test(d.error || '') ? 'h' : 'b', use: q.q / o.qa, q: q.q, tag: q.tag, d };
  }
  /** ฐานจัตุรัสเล็กสุดที่ผ่านทุกจุดในกลุ่ม เริ่มจากกว้าง b0 หนา t0 */
  function fitSpread(F, o, b0, t0) {
    const all = (b, h) => { for (const f of F) { const r = spread(f, { b, d: b, h }, o); if (!r.ok) return r; } return null; }; let last = null;
    const col = Math.max(...F.map(f => Math.max(f.bx, f.by))); b0 = Math.max(b0, Math.ceil((col + 0.2) * 10 - 1e-6) / 10);
    for (let b = rd(b0, 2); b <= MAXB + 1e-9; b = rd(b + 0.1, 2)) for (let h = up05(t0); h <= MAXT + 1e-9; h = rd(h + 0.05, 2)) { last = all(b, h); if (!last) return { b, d: b, h }; if (last.grow === 'b') break; }
    return { err: last && last.why ? last.why : 'หาขนาดไม่ได้' };
  }
  /** แบ่งเป็นไม่เกิน k กลุ่มตามความกว้าง ให้คอนกรีตรวมน้อยสุด */
  function split(L, k) {
    const n = L.length, vol = (i, j) => { let b = 0, h = 0; for (let q = i; q < j; q++) { b = Math.max(b, L[q].b); h = Math.max(h, L[q].h); } return b * b * h * (j - i); };
    const best = [[0]], cut = [[]]; for (let g = 1; g <= k; g++) { best[g] = []; cut[g] = []; for (let j = 1; j <= n; j++) { best[g][j] = Infinity; for (let i = g - 1; i < j; i++) { const p = best[g - 1][i]; if (p === undefined || p === Infinity) continue; const v = p + vol(i, j); if (v < best[g][j] - 1e-9) { best[g][j] = v; cut[g][j] = i; } } } }
    let g = 1; for (let q = 2; q <= Math.min(k, n); q++) if (best[q][n] < best[g][n] - 1e-9) g = q;
    const out = []; for (let j = n; g > 0; g--) { const i = cut[g][j]; out.unshift(L.slice(i, j)); j = i; } return out;
  }

  // ------------------------------------------------------------------ ฐานเสาเข็ม
  const still = f => f.sets.every(s => s.Mx < 1 && s.My < 1);
  /** จำนวนเข็มที่ลองได้: 1–2 ต้นรับโมเมนต์ไม่ได้ (2 ต้นรับได้แนวเดียว) · ไม่ใช้ 3 ต้น เพราะฐานสามเหลี่ยมยังเก็บรูปทรงในโมเดลไม่ได้ */
  const counts = F => (F.every(still) ? [1, 2, 4, 5, 6, 7, 8, 9] : [4, 5, 6, 7, 8, 9]);
  /** ออกแบบฐานเข็ม n ต้น หนาอย่างน้อย t (b, d ใช้กับ 1–2 ต้น) */
  function pile(f, z, o, fixed) {
    const c = o.c, dias = [...new Set(c.ftDias.map(Number).concat([20, 25]))].sort((a, b) => a - b), pl = PileCap.pileOf(o.pile); let t = z.h, d = null;
    for (let i = 0; i < 12; i++) {   // ฐานหนาขึ้น ท้องฐานลึกขึ้น คิดซ้ำจนความหนานิ่ง
      const p = { n: z.n, cov: +c.ftCov, t, Df: o.G - f.z + t, gamma: +c.gamma, pier: 1, bx: f.bx, by: f.by, pile: o.pile, len: o.len, fcPile: +c.pileFc || 350, cap: o.cap };
      if (z.n <= 2) { const e = Math.ceil((pl.w * 2.6 + +c.ftCov * 2 / 100) * 10 - 1e-6) / 10; p.By = Math.max(z.d || 0, e); p.Bx = z.n === 1 ? Math.max(z.b || 0, e) : 0; }
      const h = s => (still(f) ? 0 : s) * t, sets = f.sets.map(s => ({ P: s.P, Mx: s.Mx + h(s.Hy), My: s.My + h(s.Hx), tag: s.tag }));
      d = PileCap.pileCapDesignMulti(p, sets, critOf(f, c), { dias, lockN: true, resize: !fixed }); if (fixed || Math.abs(d.p.t - t) < 1e-6) break; t = d.p.t;
    }
    const W = d.r.area * (t * RC + (o.G - f.z) * +c.gamma), up = Math.max(d.tension ? d.tension.T : 0, f.up ? (f.up.T - 0.6 * W) / z.n : 0), H = Math.max(...d.r.all.map(r => r.Hmax)), at = d.r.all.findIndex(r => r.Hmax === H);
    return { ok: d.ok, why: d.error || '', b: d.r.Bx, d: d.r.By, h: t, n: z.n, up, use: H / d.r.cap, cap: d.r.cap, q: H, tag: f.sets[at].tag, des: d };
  }
  function fitPile(F, o, ns, t0) {
    let why = ''; for (const n of ns) {
      let h = up05(t0), ok = false, R; for (let i = 0; i < 12; i++) { R = F.map(f => pile(f, { n, h }, o)); const bad = R.find(r => !r.ok); if (bad) { why = bad.why; break; } const m = Math.max(...R.map(r => r.h)); if (m < h + 1e-6) { ok = true; break; } h = m; }
      if (ok && h <= MAXT) return { n, b: R[0].b, d: R[0].d, h, up: Math.max(...R.map(r => r.up)) };
    }
    return { err: why || 'เข็ม 9 ต้นยังรับไม่ได้' };
  }

  // ------------------------------------------------------------------ หาขนาด
  function base(m, opt) {
    const num = (v, a, b, t) => (v > a - 1e-9 && v <= b ? '' : t), P = opt.kind === 'pile';
    const e = [P ? num(opt.cap, 500, 1e6, 'กำลังเสาเข็มปลอดภัย: กรอกเป็นกิโลกรัมต่อต้น ตามผลสำรวจดินหรือผลทดสอบ') : num(opt.qa, 500, 1e5, 'กำลังรับน้ำหนักดินปลอดภัย: กรอกเป็นกิโลกรัมต่อตารางเมตร ตามผลสำรวจดินหรือค่าที่วิศวกรกำหนด'),
      P ? num(opt.len, 1, 80, 'ความยาวเสาเข็ม: กรอกเป็นเมตร') : num(opt.minB, 0.4, MAXB, 'กว้างอย่างน้อย: กรอก 0.40 ถึง 6 ม.'), P && !PileCap.PILES.some(p => p.id === +opt.pile) ? 'เลือกชนิดเสาเข็ม' : '', num(opt.minT, 0.15, MAXT, 'หนาอย่างน้อย: กรอก 0.15 ถึง 1.50 ม.')].filter(Boolean);
    return e.length ? { err: e.join('\n') } : { o: Object.assign({}, opt, { G: gl(m) }) };
  }
  function size(m, res, opt) {
    const q = base(m, opt); if (q.err) return q; const o = q.o, bad = [], L = [], P = o.kind === 'pile', all = loads(m, res);
    if (!P) { const dp = Math.max(...all.map(f => o.G - f.z)), own = dp * +o.c.gamma + o.minT * RC; if (own >= 0.9 * o.qa) return { err: `น้ำหนักดินลึก ${dp.toFixed(2)} ม. และตัวฐานเองหนัก ${Math.round(own).toLocaleString('en-US')} กก./ตร.ม. แทบไม่เหลือกำลังดินไว้รับอาคาร (กำลังดิน ${Math.round(o.qa).toLocaleString('en-US')} กก./ตร.ม.)\nตรวจว่าหน่วยเป็นกิโลกรัมต่อตารางเมตร หรือใช้ฐานเสาเข็ม` }; }
    const F = all.filter(f => { const w = noCol(f) || (o.G - f.z < -1e-6 ? 'หลังฐานอยู่เหนือระดับดิน' : ''); if (w) bad.push({ id: f.id, why: w }); return !w; });
    for (const f of F) { const r = P ? fitPile([f], o, counts([f]), o.minT) : fitSpread([f], o, o.minB, o.minT); if (r.err) bad.push({ id: f.id, why: r.err }); else L.push(Object.assign({ f }, r)); }
    let rows = []; const mk = (g, r) => Object.assign({}, r, { ids: g.map(x => x.f.id), P: Math.max(...g.map(x => maxP(x.f))) });
    if (P) { for (const n of [...new Set(L.map(x => x.n))].sort((a, b) => a - b)) { const g = L.filter(x => x.n === n), r = fitPile(g.map(x => x.f), o, [n], Math.max(...g.map(x => x.h))); if (r.err) g.forEach(x => rows.push(mk([x], x))); else rows.push(mk(g, r)); } } else if (L.length) {
      L.sort((a, b) => a.b - b.b || a.h - b.h); for (const g of split(L, o.groups || L.length)) { const r = fitSpread(g.map(x => x.f), o, g[g.length - 1].b, o.minT); if (r.err) g.forEach(x => rows.push(mk([x], x))); else rows.push(mk(g, r)); }
      const by = new Map(); rows.forEach(r => { const k = r.b + '|' + r.h, a = by.get(k); if (a) { a.ids.push(...r.ids); a.P = Math.max(a.P, r.P); } else by.set(k, r); }); rows = [...by.values()];
    }
    rows.forEach((r, i) => { r.mark = 'F' + (i + 1); delete r.f; }); return { rows, bad };
  }
  const SIZE = s => JSON.stringify([s.kind, s.b, s.d, s.h, s.bottom, s.piles, s.material]);
  function put(m, s, z, piles) {
    const n = m.nodes.find(q => q.id === s.node), col = m.members.find(x => x.type === 'column' && (x.i === s.node || x.j === s.node)); s.kind = piles ? 'pile_cap' : 'spread'; Object.assign(s, { mark: z.mark, b: rd(z.b, 3), d: rd(z.d, 3), h: rd(z.h, 3), bottom: rd(n.z - z.h, 4), status: 'user' });
    if (col && col.material) s.material = col.material; if (piles) s.piles = JSON.parse(JSON.stringify(piles)); else delete s.piles;
  }
  function apply(m, r, opt) {
    const was = new Map(m.supports.map(s => [s.id, SIZE(s)])), pl = PileCap.pileOf(opt.pile);
    m.supports = m.supports.map(s => { const z = r.rows.find(q => q.ids.includes(s.id)); s = Object.assign({}, s); if (z) put(m, s, z, opt.kind === 'pile' ? { n: z.n, type: pl.name, size: pl.w, length: opt.len, capacity: opt.cap, kind: pl.kind, at: PileCap.layout(z.n, rd(3 * pl.w, 3), rd(3 * pl.w, 3)).map(p => p.map(v => rd(v, 3))) } : null); else if (isFoot(s)) strip(s); return s; });
    return m.supports.filter(s => was.get(s.id) !== SIZE(s)).map(s => s.id);
  }
  function strip(s) { s.kind = 'pin_only'; ['mark', 'b', 'd', 'h', 'bottom', 'piles', 'material'].forEach(k => delete s[k]); }
  /** เอาฐานออกทั้งหมด เหลือจุดรองรับ */
  function clear(m) { const ids = m.supports.filter(isFoot).map(s => s.id); m.supports = m.supports.map(s => { s = Object.assign({}, s); if (isFoot(s)) strip(s); return s; }); return ids; }
  function check(m, res, c) {
    const F = new Map(loads(m, res).map(f => [f.id, f])), G = gl(m); return m.supports.map(s => {
      const f = F.get(s.id), o = { G, c, qa: +c.qa }, e = { id: s.id, mark: s.mark || '', foot: isFoot(s), P: maxP(f), up: 0 }; if (!e.foot) return Object.assign(e, { ok: false, why: 'ยังไม่มีขนาดฐาน' }); const w = noCol(f); if (w) return Object.assign(e, { ok: false, why: w });
      if (s.kind === 'spread') { if (!(o.qa > 0)) return Object.assign(e, { ok: false, why: 'ยังไม่ได้กรอกกำลังรับน้ำหนักดิน' }); const r = spread(f, s, o); return Object.assign(e, { ok: r.ok, why: r.why, use: r.use, q: r.q, tag: r.tag, up: f.up ? f.up.T : 0 }); }
      const p = s.piles || {}, pl = PileCap.PILES.find(q => q.name === p.type); if (!pl || !(p.capacity > 0)) return Object.assign(e, { ok: false, why: 'ข้อมูลเสาเข็มไม่ครบ' });
      if (p.n <= 2 && !still(f)) return Object.assign(e, { ok: false, why: `มีโมเมนต์ที่โคนเสา ฐานเข็ม ${p.n} ต้นรับไม่ได้` });
      const r = pile(f, { n: p.n, h: s.h, b: s.b, d: s.d }, Object.assign(o, { pile: pl.id, len: p.length, cap: p.capacity }), true); return Object.assign(e, { ok: r.ok, why: r.why, use: r.use, q: r.q, tag: r.tag, up: r.up });
    });
  }
  function overlap(m) {
    const N = new Map(m.nodes.map(n => [n.id, n])), F = m.supports.filter(isFoot).map(s => ({ s, n: N.get(s.node) })), out = [];
    for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) { const a = F[i], b = F[j]; if (Math.abs(a.n.x - b.n.x) < (a.s.b + b.s.b) / 2 - 0.005 && Math.abs(a.n.y - b.n.y) < (a.s.d + b.s.d) / 2 - 0.005 && a.s.bottom < b.n.z && b.s.bottom < a.n.z) out.push([a.s.id, b.s.id]); } return out;
  }
  /** แก้ขนาดฐานแผ่ทั้งแบบ */
  function setRow(m, mark, z) {
    const S = m.supports.filter(s => s.mark === mark && s.kind === 'spread'); if (!S.length) return { err: 'ไม่พบฐานแบบ ' + mark }; for (const [k, t] of [['b', 'กว้าง X'], ['d', 'กว้าง Y'], ['h', 'หนา']]) if (!(z[k] >= (k === 'h' ? 0.1 : 0.3) && z[k] <= 10)) return { err: `${t}: กรอกเป็นเมตร` };
    const ids = new Set(S.map(s => s.id)); m.supports = m.supports.map(s => { if (!ids.has(s.id)) return s; s = Object.assign({}, s); put(m, s, Object.assign({ mark }, z), null); return s; }); return { ids: [...ids] };
  }
  /** ให้จุดรองรับนี้ใช้ฐานแบบ mark ที่มีอยู่แล้ว · '' = เอาฐานออก */
  function setMark(m, id, mark) {
    const a = m.supports.find(s => isFoot(s) && s.mark === mark); if (mark && !a) return { err: 'ไม่พบฐานแบบ ' + mark }; m.supports = m.supports.map(s => { if (s.id !== id) return s; s = Object.assign({}, s); if (mark) put(m, s, a, a.piles); else strip(s); return s; }); return { ids: [id] };
  }
  return { react, windK, loads, size, apply, clear, check, overlap, setRow, setMark, spread, pile, isFoot };
});

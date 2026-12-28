/* UD Total Station — บันได คสล. หักกลับมีชานพัก และช่องเปิดในพื้น ของอาคารที่สร้างในเว็บ (meta.built) · แท็บวิเคราะห์โครงสร้าง
 *
 * open(m, พื้น, { x0, y0, x1, y1 }, { b, h })  เปิดช่อง (ม. ตามพิกัดอาคาร = แนวแกนคานขอบช่อง) ใส่คานขอบช่อง แบ่งพื้นที่เหลือเป็นสี่เหลี่ยม → { parts } หรือ { err }
 * close(m, พื้น)  ปิดช่องที่เปิดด้วย open คืนพื้นแผ่นเดิม → {} หรือ { err }
 * place(m, พื้นที่บันไดขึ้นถึง, o)  o = { far: 'x0'|'x1'|'y0'|'y1' ด้านชานพัก, side: 'lo'|'hi' ชิดด้านพิกัดน้อย/มาก, turn: ช่วงแรกอยู่ด้านใน, W กว้าง, rise ลูกตั้งไม่เกิน, going, gap, D ชานพักลึก (ว่าง = W),
 *          t ท้องบันได, b, h คานขอบช่อง, lb, lh คานชานพัก, sdl, ll, all: ตั้งแต่ชั้นล่างถึงพื้นนี้ } → { ids, ground: ตีนบันไดอยู่บนดิน } หรือ { err }
 * remove(m, บันได)  ลบบันไดชุดนั้นทุกชั้น เอาคานออก และคืนพื้น → { kept: พื้นรอบช่องถูกแก้ไปแล้ว จึงเหลือช่องไว้ } หรือ { err }
 * refresh(m)  หลังแก้โครงสร้าง: คิดน้ำหนักใหม่ → '' หรือข้อความบันไดที่ต้องเอาออกเพราะไม่มีคานรับแล้ว
 *
 * บันได: สองช่วงขั้นเท่ากัน ชานพักอยู่กลางความสูง · แต่ละช่วงรวมชานพักเป็นแผ่นพับพาดจากคานขอบช่องถึงคานชานพัก (flights[].span = ระยะแกนถึงแกน)
 * น้ำหนัก: แรงปฏิกิริยาของแผ่นพับช่วงเดียว ลงคานเป็นน้ำหนักแผ่ตามความกว้างบันได · น้ำหนักตัวเอง = γ·t·√(ลูกตั้ง²+ลูกนอน²)/ลูกนอน + ½·ลูกตั้ง·γ (เหมือน slabStair ใน lib/rcwsd.js) ชานพัก = γ·t
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./loadedit.js'), require('./loadgen.js'), require('./gridedit.js'), require('./buildwall.js'));
  else root.BuildStair = factory(root.LoadEdit, root.LoadGen, root.GridEdit, root.BuildWall);
})(typeof self !== 'undefined' ? self : this, function (LoadEdit, LoadGen, GridEdit, BuildWall) {
  'use strict';
  const TOL = 0.005, THIN = 0.5, near = (a, b) => Math.abs(a - b) < TOL, rd = (v, n = 4) => { const r = Number(v.toFixed(n)); return r === 0 ? 0 : r; }, f2 = v => v.toFixed(2), clone = o => JSON.parse(JSON.stringify(o));
  const boxOf = s => { const b = GridEdit.boxOf(s); return { lo: [b[0], b[1]], hi: [b[2], b[3]] }; }, poly = (lo, hi) => [[lo[0], lo[1]], [hi[0], lo[1]], [hi[0], hi[1]], [lo[0], hi[1]]], sameBox = (a, b) => [0, 1].every(k => near(a.lo[k], b.lo[k]) && near(a.hi[k], b.hi[k]));
  const kinds = ['super_dead', 'live'], OWN = /^ML-ST-/;

  /** คานแนวราบที่วิ่งตามแกน k บนแนว c ระดับ z ในช่วง lo–hi → [{ id, a, b, flip, w, i0 }] เรียงตามแนว */
  function lineOf(m, k, c, z) {
    const N = new Map(m.nodes.map(n => [n.id, [n.x, n.y, n.z]])), S = new Map(m.sections.map(s => [s.id, s])), out = [];
    for (const x of m.members) { if (!['beam', 'tie_beam'].includes(x.type)) continue; const p = N.get(x.i), q = N.get(x.j); if (!near(p[2], z) || !near(q[2], z) || !near(p[1 - k], c) || !near(q[1 - k], c)) continue; const s = S.get(x.section) || {}; out.push({ id: x.id, a: Math.min(p[k], q[k]), b: Math.max(p[k], q[k]), flip: p[k] > q[k], w: s.b || 0, h: s.h || 0 }); }
    return out.sort((p, q) => p.a - q.a);
  }
  /** คานในแนวนี้คลุมช่วง lo–hi ครบไหม → ท่อนที่คลุม หรือ null */
  function cover(m, k, c, z, lo, hi) { const L = lineOf(m, k, c, z).filter(q => q.b > lo + TOL && q.a < hi - TOL); let at = lo; for (const q of L) { if (q.a > at + TOL) return null; at = Math.max(at, q.b); } return at > hi - TOL && L.length ? L : null; }
  const wide = L => Math.max(...L.map(q => q.w)), pt = (k, u, v) => (k ? [v, u] : [u, v]);   // u ตามแกน k
  /** เพิ่มคานตามแกน k บนแนว c ช่วง lo–hi · มีอยู่แล้ว = ใช้ตัวเดิม */
  function beam(m, k, c, z, lo, hi, b, h) {
    if (cover(m, k, c, z, lo, hi)) return { ids: [] }; const p = pt(k, lo, c), q = pt(k, hi, c), A = GridEdit.addNode(m, p[0], p[1], z), B = GridEdit.addNode(m, q[0], q[1], z); return GridEdit.addMember(m, A.id, B.id, b, h);
  }

  // ------------------------------------------------------------------ ช่องในพื้น
  /** H = ช่อง { lo, hi } แนวแกนคาน · r = แกนที่คานขอบช่องตัวเต็มแผ่นวางตั้งฉาก */
  function cut(m, id, H, r, b, h) {
    const s = m.slabs.find(q => q.id === id); if (!s) return { err: 'ไม่พบพื้นแผ่นนี้' }; if (s.kind === 'ground') return { err: 'พื้นวางบนดินไม่ต้องเปิดช่อง' }; const P = boxOf(s), t = 1 - r, z = s.top;
    if (s.polygon.length !== 4) return { err: 'เปิดช่องได้เฉพาะพื้นสี่เหลี่ยม' }; if (cutOf(m, id) || stairOf(m, id).length) return { err: `พื้น ${id} อยู่ติดช่องเปิดหรือบันไดเดิม ปิดช่องเดิมก่อน หรือเลือกแผ่นอื่น` }; for (const k of [0, 1]) if (H.lo[k] < P.lo[k] - TOL || H.hi[k] > P.hi[k] + TOL || H.hi[k] - H.lo[k] < 0.3) return { err: 'ช่องต้องอยู่ในแผ่นพื้น และกว้างอย่างน้อย 0.30 ม.' };
    for (const k of [0, 1]) for (const e of ['lo', 'hi']) if (!cover(m, k, P[e][1 - k], z, P.lo[k], P.hi[k])) return { err: `พื้น ${id} ไม่มีคานรับครบสี่ด้าน เพิ่มคานก่อนเปิดช่อง` };
    const beams = [], add = (...a) => { const q = beam(m, ...a, b, h); if (q.err) return q.err; beams.push(...q.ids); return ''; }, inn = (k, e) => !near(H[e][k], P[e][k]); let e = '';
    for (const w of ['lo', 'hi']) if (inn(r, w)) e = e || add(t, H[w][r], z, P.lo[t], P.hi[t]); for (const w of ['lo', 'hi']) if (inn(t, w)) e = e || add(r, H[w][t], z, H.lo[r], H.hi[r]); if (e) return { err: e };
    const box = (a, b0, c, d) => { const lo = [], hi = []; lo[r] = a; hi[r] = b0; lo[t] = c; hi[t] = d; return { lo, hi }; }, B = []; if (inn(r, 'lo')) B.push(box(P.lo[r], H.lo[r], P.lo[t], P.hi[t])); if (inn(t, 'lo')) B.push(box(H.lo[r], H.hi[r], P.lo[t], H.lo[t])); if (inn(t, 'hi')) B.push(box(H.lo[r], H.hi[r], H.hi[t], P.hi[t])); if (inn(r, 'hi')) B.push(box(H.hi[r], P.hi[r], P.lo[t], P.hi[t]));
    const V = kinds.map(k => LoadEdit.slabLoad(m, id, k)), rec = { slab: clone(s), loads: V, beams, parts: [], hole: { lo: H.lo.map(v => rd(v)), hi: H.hi.map(v => rd(v)) } }, made = []; delete rec.slab.cut;
    B.forEach((q, i) => { const o = Object.assign(clone(rec.slab), { id: i ? LoadEdit.newId(m.slabs.concat(made), 'P-U') : id, polygon: poly(q.lo.map(v => rd(v)), q.hi.map(v => rd(v))), status: 'user' }); made.push(o); rec.parts.push(o.id); });
    m.slabs = m.slabs.flatMap(q => (q.id === id ? made : [q])); if (made.length) kinds.forEach((k, i) => { if (V[i] !== null) LoadEdit.setSlab(m, rec.parts, k, V[i], LoadGen.stdCombos); }); else dropTargets(m, [id]); return { rec };
  }
  const dropTargets = (m, ids) => { const S = new Set(ids), L = m.loads || {}; if (L.area_loads) L.area_loads = L.area_loads.map(a => (a.targets.some(t => S.has(t)) ? Object.assign({}, a, { targets: a.targets.filter(t => !S.has(t)) }) : a)).filter(a => a.targets.length); };
  function uncut(m, rec) {
    const T = new Map(m.slabs.map(s => [s.id, s])), P = rec.parts.map(i => T.get(i)), id = rec.slab.id, A = s => { const b = boxOf(s); return (b.hi[0] - b.lo[0]) * (b.hi[1] - b.lo[1]); }, H = rec.hole;
    if (P.some(s => !s) || (!P.length && T.has(id)) || Math.abs(P.reduce((t, s) => t + A(s), 0) + (H.hi[0] - H.lo[0]) * (H.hi[1] - H.lo[1]) - A(rec.slab)) > 0.01) return { err: 'พื้นรอบช่องถูกแก้ไปแล้ว จึงคืนแผ่นเดิมให้ไม่ได้ ใช้เลิกทำ หรือลบและวาดพื้นใหม่' };
    const f = P[0], V = f ? kinds.map(k => LoadEdit.slabLoad(m, f.id, k)) : rec.loads, s = Object.assign(clone(f || rec.slab), { id, polygon: rec.slab.polygon }); delete s.cut; m.slabs = m.slabs.filter(q => !rec.parts.includes(q.id)).concat([s]); dropTargets(m, rec.parts);
    kinds.forEach((k, i) => { if (V[i] !== null) LoadEdit.setSlab(m, [id], k, V[i], LoadGen.stdCombos); }); return dropBeams(m, rec.beams);
  }
  /** ลบคานที่เพิ่มไว้ พร้อมจุดกลางชั้นหรือนอกแนวกริดที่ไม่มีใครใช้แล้ว */
  function dropBeams(m, ids) {
    const S = new Set(ids), L = m.members.filter(x => S.has(x.id)), at = new Set(L.flatMap(x => [x.i, x.j])); if (!L.length) return {}; const r = GridEdit.remove(m, L.map(x => x.id)); if (r.err) return r;
    const used = new Set(m.members.flatMap(x => [x.i, x.j])); m.nodes = m.nodes.filter(n => used.has(n.id) || !at.has(n.id) || m.levels.some(l => near(l.z, n.z))); return {};
  }
  const badBeam = (b, h, t) => (!(b >= 0.1 && b <= 1 && h >= 0.1 && h <= 2) ? `${t}: ใส่ความกว้างและความลึกเป็นเมตร เช่น 0.20 และ 0.40` : '');

  function open(m, id, q, { b, h }) {
    const e = badBeam(b, h, 'คานขอบช่อง'); if (e) return { err: e }; const s = m.slabs.find(x => x.id === id); if (!s) return { err: 'ไม่พบพื้นแผ่นนี้' }; if (![q.x0, q.y0, q.x1, q.y1].every(Number.isFinite)) return { err: 'กรอกขนาดและระยะของช่องให้ครบ' };
    const P = boxOf(s), H = { lo: [q.x0, q.y0], hi: [q.x1, q.y1] }; for (const k of [0, 1]) for (const w of ['lo', 'hi']) { const d = Math.abs(H[w][k] - P[w][k]); if (d > TOL && d < b + 0.1) return { err: `ช่องชิดขอบพื้นเกินไป เว้นอย่างน้อย ${f2(b + 0.1)} ม. หรือให้ชิดแนวคานพอดี (0)` }; }
    if (sameBox(P, H)) return { err: 'ช่องเต็มแผ่นพอดี ให้ลบพื้นแผ่นนี้แทน' }; const r = P.hi[0] - P.lo[0] >= P.hi[1] - P.lo[1] ? 0 : 1, c = cut(m, id, H, r, b, h); if (c.err) return c; const f = m.slabs.find(x => x.id === c.rec.parts[0]); f.cut = c.rec; return { parts: c.rec.parts };
  }
  /** ช่องเปิดที่แผ่นนี้เป็นส่วนหนึ่ง → แผ่นที่เก็บข้อมูลช่อง */
  const cutOf = (m, id) => m.slabs.find(s => s.cut && s.cut.parts.includes(id)) || null;
  function close(m, id) { const s = cutOf(m, id); return s ? uncut(m, s.cut) : { err: 'แผ่นนี้ไม่มีช่องที่เปิดไว้' }; }

  // ------------------------------------------------------------------ บันได
  /** ขนาดเสาครึ่งหนึ่งตามแกน k ที่จุด p ผ่านระดับ z0–z1 · ไม่มีเสา = null */
  function colAt(m, p, z0, z1, k) {
    const N = new Map(m.nodes.map(n => [n.id, n])), S = new Map(m.sections.map(s => [s.id, s])); let at = z0, half = 0; const C = m.members.filter(x => x.type === 'column').map(x => ({ a: N.get(x.i), b: N.get(x.j), s: S.get(x.section) || {} })).filter(c => near(c.a.x, p[0]) && near(c.a.y, p[1]) && near(c.b.x, p[0]) && near(c.b.y, p[1])).map(c => ({ lo: Math.min(c.a.z, c.b.z), hi: Math.max(c.a.z, c.b.z), h: (k ? c.s.h : c.s.b) / 2 || 0 })).sort((x, y) => x.lo - y.lo);
    for (const c of C) if (c.lo <= at + TOL && c.hi > at + TOL) { at = c.hi; half = Math.max(half, c.h); } return at >= z1 - TOL ? half : null;
  }
  const NUM = [['W', 'ความกว้างบันได', 0.6, 4], ['rise', 'ลูกตั้งไม่เกิน', 0.1, 0.25], ['going', 'ลูกนอน', 0.2, 0.45], ['gap', 'ช่องว่างระหว่างช่วง', 0, 0.5], ['t', 'ความหนาท้องบันได', 0.08, 0.5], ['sdl', 'วัสดุปูบันได', 0, 1000], ['ll', 'น้ำหนักจรบันได', 0, 2000]];
  function place(m, id, o) {
    for (const [k, t, a, b] of NUM) if (!(o[k] >= a && o[k] <= b)) return { err: `${t}: ${Number.isFinite(o[k]) ? `ใส่ ${a} ถึง ${b}` : 'ยังไม่ได้กรอก' + (a ? '' : ' (ไม่มีให้ใส่ 0)')}` }; const e0 = badBeam(o.b, o.h, 'คานขอบช่อง') || badBeam(o.lb, o.lh, 'คานชานพัก'); if (e0) return { err: e0 }; if (o.D !== undefined && !(o.D >= o.W - 1e-9)) return { err: `ชานพักลึก: ต้องไม่น้อยกว่าความกว้างบันได ${f2(o.W)} ม.` };
    const s = m.slabs.find(q => q.id === id); if (!s) return { err: 'ไม่พบพื้นแผ่นนี้' }; if (s.kind === 'ground' || s.polygon.length !== 4) return { err: 'เลือกพื้นสี่เหลี่ยมที่วางบนคาน' }; const P = boxOf(s), Z = m.levels.filter(l => l.name !== 'FOOT').map(l => l.z).sort((a, b) => a - b), top = Z.findIndex(z => near(z, s.top)); if (top < 1) return { err: 'เลือกพื้นชั้นบนที่บันไดจะขึ้นไปถึง' };
    const F = []; for (let i = o.all ? 1 : top; i <= top; i++) { const q = i === top ? s : m.slabs.find(x => x.kind !== 'ground' && near(x.top, Z[i]) && x.polygon.length === 4 && sameBox(boxOf(x), P)); if (!q) return { err: `ระดับ +${f2(Z[i])} ไม่มีพื้นขนาดเดียวกันตรงนี้ เลือกทำทีละชั้นแทน` }; F.push({ slab: q.id, z0: Z[i - 1], z1: Z[i] }); }
    const r = o.far[0] === 'x' ? 0 : 1, t = 1 - r, sg = o.far[1] === '1' ? 1 : -1, far = sg > 0 ? P.hi[r] : P.lo[r], nr = sg > 0 ? P.lo[r] : P.hi[r], len = P.hi[r] - P.lo[r], wid = P.hi[t] - P.lo[t], sd = o.side === 'hi' ? -1 : 1, s0 = o.side === 'hi' ? P.hi[t] : P.lo[t], s1 = o.side === 'hi' ? P.lo[t] : P.hi[t];
    // ---- ระยะที่คานและเสากินที่
    const corner = (a, b) => (r ? [b, a] : [a, b]); let bf = o.lb, bn = 0, os = 0, ot = 0;
    for (const f of F) for (const z of [f.z0, f.z1]) { const g = (k, c, a, b) => cover(m, k, c, z, a, b); const A = g(t, far, P.lo[t], P.hi[t]), B = g(t, nr, P.lo[t], P.hi[t]), C = g(r, s0, P.lo[r], P.hi[r]), E = g(r, s1, P.lo[r], P.hi[r]); if (z === f.z1 && !(A && B && C && E)) return { err: `พื้น ${f.slab} ไม่มีคานรับครบสี่ด้าน เพิ่มคานก่อน` }; bf = Math.max(bf, A ? wide(A) : 0); bn = Math.max(bn, B ? wide(B) : 0); os = Math.max(os, C ? wide(C) / 2 : 0); ot = Math.max(ot, E ? wide(E) / 2 : 0); }
    for (const f of F) for (const [a, must] of [[far, true], [nr, false]]) for (const [c, w] of [[s0, 0], [s1, 1]]) { const h = colAt(m, corner(a, c), f.z0, f.z1, t); if (h === null && must) return { err: 'ด้านชานพักต้องมีเสาที่มุมแผ่นทั้งสองข้าง เพื่อรับคานชานพัก เลือกด้านอื่น' }; if (w) ot = Math.max(ot, h || 0); else os = Math.max(os, h || 0); }
    for (const f of F) { f.n = 2 * Math.ceil((f.z1 - f.z0) / o.rise / 2 - 1e-9); f.L = f.n / 2 * o.going; } const Lm = Math.max(...F.map(f => f.L)), ww = 2 * o.W + o.gap, D = o.D === undefined ? o.W : o.D;
    if (ww > wid - os - ot + 1e-6) return { err: `แผ่นนี้กว้างใช้ได้ ${f2(wid - os - ot)} ม. บันไดสองช่วงต้องการ ${f2(ww)} ม. ลดความกว้างบันไดหรือเลือกแผ่นอื่น` }; const free = len - bf / 2 - bn / 2; if (Lm + D > free + 1e-6) return { err: `แผ่นนี้ยาวใช้ได้ ${f2(free)} ม. บันไดกับชานพักต้องการ ${f2(Lm + D)} ม. (ขั้น ${f2(Lm)} + ชานพัก ${f2(D)}) เลือกด้านชานพักอื่นหรือแผ่นที่ยาวกว่า` };
    // ---- คานขอบช่อง: ห่างคานเดิมไม่ถึง 0.50 ม. ใช้คานเดิม (ชานพักหรือช่องกว้างขึ้นแทน)
    const cA = bf / 2 + Lm + D + o.b / 2, own = len - cA >= THIN, a0 = own ? cA : len, bA = own ? o.b : bn, face = a0 - bA / 2, cs = os + ww + o.b / 2, sc = wid - cs >= THIN ? cs : wid, at = d => far - sg * d, lat = d => s0 + sd * d, H = { lo: [], hi: [] };
    H.lo[r] = Math.min(far, at(a0)); H.hi[r] = Math.max(far, at(a0)); H.lo[t] = Math.min(s0, lat(sc)); H.hi[t] = Math.max(s0, lat(sc));
    let ground = false; const grp = LoadEdit.newId((m.stairs || []).map(q => ({ id: (q.gen || {}).group })), 'G'), ids = [], conc = (m.members[0] || {}).material, dir = (k, v) => (v > 0 ? '+' : '-') + 'XY'[k];
    for (const f of F) {
      const C = cut(m, f.slab, H, r, o.b, o.h); if (C.err) return C; const extra = [], zm = rd((f.z0 + f.z1) / 2);
      if (!cover(m, t, at(a0), f.z0, H.lo[t], H.hi[t])) {   // ตีนบันไดชั้นล่าง: มีคานชั้นล่างก็เพิ่มคานรับ ไม่มีก็วางบนดิน
        const L = [P.lo[t], P.hi[t]].map(c => cover(m, r, c, f.z0, P.lo[r], P.hi[r])); if (L.every(Boolean)) { const q = L[0][0], x = beam(m, t, at(a0), f.z0, P.lo[t], P.hi[t], q.w, q.h); if (x.err) return x; extra.push(...x.ids); } else ground = true;
      }
      const LB = beam(m, t, far, zm, P.lo[t], P.hi[t], o.lb, o.lh); if (LB.err) return LB; extra.push(...LB.ids);
      // ผนังที่อยู่ใต้คานชานพัก: เตี้ยลงถึงท้องคาน แล้วใส่ผนังแบบเดียวกันบนคานชานพักต่อขึ้นไป
      const below = lineOf(m, t, far, f.z0).map(q => BuildWall.of(m, q.id)).find(Boolean); if (below && below.gen.auto && LB.ids.length) { const g = below.gen, x = BuildWall.put(m, LB.ids, { key: g.key, name: g.name, w: g.w, t: below.t, fin: BuildWall.finOf(below) }); if (x.err) return x; }
      const Dl = face - bf / 2 - f.L, R = (f.z1 - f.z0) / f.n, q1 = o.turn ? os + o.W + o.gap : os, q2 = o.turn ? os : os + o.W + o.gap;
      const flight = (v, up, z0, z1) => { const d = up ? sg : -sg, a = up ? face : face - f.L, n = r ? [-d, 0] : [0, d], e = [lat(v), lat(v + o.W)].sort((x, y) => x - y), c = n[t] > 0 ? e[0] : e[1], p = []; p[r] = rd(at(a)); p[t] = rd(c); return { start: p, dir: dir(r, d), width: o.W, bottom: rd(z0), top: rd(z1), risers: f.n / 2, going: o.going, waist: o.t, span: rd(a0) }; };
      const rect = (() => { const a = [at(bf / 2), at(bf / 2 + Dl)].sort((x, y) => x - y), b = [lat(os), lat(os + ww)].sort((x, y) => x - y), p = []; p[r] = a[0]; p[t] = b[0]; p[2 + r] = a[1]; p[2 + t] = b[1]; return p.map(v => rd(v)); })();
      const sid = LoadEdit.newId(m.stairs, 'ST'); m.stairs = (m.stairs || []).concat([{ id: sid, mark: sid, material: conc, status: 'user', flights: [flight(q1, true, f.z0, zm), flight(q2, false, zm, f.z1)], landings: [{ rect, top: zm, t: o.t }],
        gen: { group: grp, o: clone(o), cut: C.rec, beams: extra, sdl: o.sdl, ll: o.ll, R: rd(R), run: { k: t, a: rd(at(a0)), b: far, e: bA / 2, L: f.L, D: Dl, S: a0, z: [f.z0, zm, f.z1], q: [q1, q2].map(v => [lat(v), lat(v + o.W)].sort((x, y) => x - y).map(x => rd(x))) } } }]); ids.push(sid);
    }
    const e = loads(m); return e.length ? { err: e[0][1] } : { ids, ground };
  }

  /** น้ำหนักบันไดลงคานใหม่ทั้งหมด → [[บันได, เหตุที่ลงไม่ได้]] */
  function loads(m) {
    const T = (m.stairs || []).filter(s => s.gen), L = m.loads = m.loads || {}, bad = []; L.member_loads = (L.member_loads || []).filter(x => !OWN.test(x.id)); if (!T.length) return bad;
    LoadEdit.setSlab(m, [], 'super_dead', 0, LoadGen.stdCombos); if (T.some(s => s.gen.ll > 0)) LoadEdit.setSlab(m, [], 'live', 0, LoadGen.stdCombos); const pat = k => (L.patterns.find(p => p.kind === k) || {}).id, M = new Map((m.materials || []).map(x => [x.id, x]));
    for (const s of T) {
      const g = s.gen, u = g.run, w = +(M.get(s.material) || {}).unit_weight || 2400, f = s.flights[0], R = (f.top - f.bottom) / f.risers, t = f.waist, kl = (f.width + g.o.gap / 2) / f.width, out = []; let n = 0, why = '';
      const react = (qf, ql) => { const A = qf * u.L, B = ql * kl * u.D, b = (A * (u.e + u.L / 2) + B * (u.e + u.L + u.D / 2)) / u.S; return [A + B - b, b]; };   // [คานขอบช่อง, คานชานพัก] กก./ม.
      const put = (c, z, [lo, hi], v, p, ref) => { if (!(v > 0)) return; const C = cover(m, u.k, c, z, lo, hi); if (!C) { why = why || `ไม่มีคานรับที่ระดับ ${z < 0 ? '−' : '+'}${f2(Math.abs(z))}`; return; } for (const q of C) { const a = Math.max(lo, q.a) - q.a, b = Math.min(hi, q.b) - q.a, at = q.flip ? [q.b - q.a - b, q.b - q.a - a] : [a, b]; out.push({ id: `ML-ST-${s.id}-${++n}`, pattern: p, member: q.id, kind: 'trapezoid', value: [rd(v, 3), rd(v, 3)], at: at.map(x => rd(x)), dir: 'gravity', source: 'slab', src: s.id, status: 'computed', ref }); } };
      for (const [k, qf, ql, tx] of [['dead', w * (t * Math.hypot(R, f.going) / f.going + R / 2), w * t, 'น้ำหนักตัวเอง'], ['super_dead', g.sdl, g.sdl, 'วัสดุปู'], ['live', g.ll, g.ll, 'น้ำหนักจร']]) {
        const [a, b] = react(qf, ql), p = pat(k), ref = `บันได ${s.mark || s.id} ${tx}`; if (u.z[0] > TOL || cover(m, u.k, u.a, u.z[0], ...u.q[0])) put(u.a, u.z[0], u.q[0], a, p, ref + ' ช่วงล่าง'); put(u.b, u.z[1], u.q[0], b, p, ref + ' ช่วงล่าง'); put(u.b, u.z[1], u.q[1], b, p, ref + ' ช่วงบน'); put(u.a, u.z[2], u.q[1], a, p, ref + ' ช่วงบน');
      }
      if (why) bad.push([s.id, why]); else L.member_loads.push(...out);
    }
    return bad;
  }
  function remove(m, id) {
    const s = (m.stairs || []).find(q => q.id === id); if (!s || !s.gen) return { err: 'ไม่พบบันไดนี้' }; const G = m.stairs.filter(q => q.gen && q.gen.group === s.gen.group).reverse(); m.stairs = m.stairs.filter(q => !G.includes(q));
    let kept = false; for (const q of G) { if (uncut(m, q.gen.cut).err) kept = true; const d = dropBeams(m, q.gen.beams); if (d.err) return d; } loads(m); if (!m.stairs.length) delete m.stairs; return { kept };
  }
  /** บันไดที่ช่องของมันมีแผ่นพื้นนี้อยู่รอบ */
  const stairOf = (m, id) => (m.stairs || []).filter(s => s.gen && s.gen.cut.parts.includes(id));
  function refresh(m) {
    if (!(m.stairs || []).some(s => s.gen)) return ''; const b = loads(m); if (!b.length) return ''; const S = new Set(b.map(x => x[0])); for (const s of m.stairs) if (S.has(s.id)) { const f = m.slabs.find(q => q.id === s.gen.cut.parts[0]); if (f) f.cut = Object.assign({}, s.gen.cut, { beams: s.gen.cut.beams.concat(s.gen.beams) }); } m.stairs = m.stairs.filter(s => !S.has(s.id)); if (!m.stairs.length) delete m.stairs; loads(m); return b.map(x => `${x[0]}: ${x[1]}`).join('\n');
  }
  return { open, close, cutOf, place, remove, stairOf, refresh, OWN };
});

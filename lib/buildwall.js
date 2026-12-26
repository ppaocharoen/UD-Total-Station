/* UD Total Station — ผนังจริง ประตู หน้าต่าง ของอาคารที่สร้างในเว็บ (meta.built) · แท็บวิเคราะห์โครงสร้าง
 * ผนังหนึ่งผืนต่อคานหนึ่งตัว: walls[] id 'W-<คาน>' on_member = คาน · แนวผนัง = ช่วงโล่งระหว่างหน้าเสา ขอบซ้าย = ปลายกริดน้อย
 * ค่าที่กรอกอยู่ใน walls[].gen = { key: ชนิด, name, w: กก./ตร.ม., auto: สูงถึงท้องคานตัวบน } · รูปทรงและน้ำหนักคิดจากคานทุกครั้ง
 *
 * put(m, คาน[], { key, name, w, t, fin, h })  h ว่าง = ถึงท้องคานตัวบน · ผนังเดิมเปลี่ยนชนิด ช่องเปิดคงอยู่ → { n, kg } หรือ { err }
 * off(m, คาน[]) · of(m, คาน) → ผนัง หรือ null
 * place(m, คาน[], { type } หรือ { kind, style, w, h, sill, desc }, { n, left })  left = ขอบซ้ายผนังถึงขอบซ้ายช่อง ว่าง = เว้นเท่ากัน → { n, type } หรือ { err }
 * move(m, ช่อง, left) · remove(m, ช่อง[]) · resize(m, แบบ, { w, h, sill, desc }) → {} หรือ { err }
 * area(m, ผนัง) → { L, H, gross, open, net }
 * refresh(m)  หลังแก้โครงสร้าง → '' หรือข้อความช่องที่ต้องเอาออกเพราะไม่ลงผนังแล้ว
 *
 * น้ำหนัก: แผ่บางช่วงบนคาน ตัดช่วงตามช่องเปิด รวม = พื้นที่สุทธิ × กก./ตร.ม. (วิธีเดียวกับ lib/loadgen.js)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./loadedit.js'), require('./loadgen.js'), require('./buildload.js'));
  else root.BuildWall = factory(root.LoadEdit, root.LoadGen, root.BuildLoad);
})(typeof self !== 'undefined' ? self : this, function (LoadEdit, LoadGen, BuildLoad) {
  'use strict';
  const EPS = 1e-6, TOL = 0.01, rd = (v, n) => { const r = Number(v.toFixed(n)); return r === 0 ? 0 : r; }, f2 = v => v.toFixed(2), near = (a, b) => Math.abs(a - b) < TOL;
  const KIND = { brick_half: ['brick_mon'], brick_full: ['brick_mon_full'], aac: ['aac'], block: ['block'], vent_block: ['block', { pattern: 'vent_block' }], gypsum: ['gypsum'], other: ['other'] };
  /** ชนิดที่คลังน้ำหนักมีค่า นอกนั้นผู้ใช้กรอกน้ำหนักเอง */
  const LIB = new Set(['brick_half', 'brick_full', 'vent_block']);
  /** ผิวผนัง: [จำนวนด้าน, ฉาบ, ทาสี] */
  const FIN = { pp2: [2, true, true], pp1: [1, true, true], p2: [2, true, false], p1: [1, true, false], c2: [2, false, true], c1: [1, false, true], none: [0, false, false] };
  const finOf = w => Object.keys(FIN).find(k => FIN[k][0] === w.finish_sides && FIN[k][1] === !!w.plaster && FIN[k][2] === !!w.paint) || 'none';
  const OPEN = { door: ['D', 'ประตู'], window: ['W', 'หน้าต่าง'], opening: ['O', 'ช่องโล่ง'] }, STYLE = { swing: 'บานเปิดเดี่ยว', swing2: 'บานเปิดคู่', slide: 'บานเลื่อน', glass: 'กระจกติดตาย' };
  const wid = b => 'W-' + b, LD = 'ML-W-', of = (m, b) => (m.walls || []).find(w => w.on_member === b && w.gen) || null, opsOf = (m, id) => (m.openings || []).filter(o => o.wall === id);

  /** แนวผนังและระดับจากคาน → { path, bottom, L, mid: ช่วงที่เสากลางคานกินที่ } หรือ null */
  function line(m, id) {
    const x = m.members.find(q => q.id === id), N = new Map(m.nodes.map(n => [n.id, n])); if (!x || !['beam', 'tie_beam'].includes(x.type)) return null;
    let a = N.get(x.i), b = N.get(x.j); const k = near(a.x, b.x) ? 'y' : near(a.y, b.y) ? 'x' : ''; if (!k || !near(a.z, b.z)) return null; if (a[k] > b[k]) [a, b] = [b, a];
    const S = new Map(m.sections.map(s => [s.id, s])), o = k === 'x' ? 'y' : 'x', cols = [];
    for (const c of m.members) { if (c.type !== 'column') continue; const p = N.get(c.i), q = N.get(c.j), s = S.get(c.section) || {}; if (!near(p[o], a[o]) || p[k] < a[k] - TOL || p[k] > b[k] + TOL || Math.min(p.z, q.z) > a.z + TOL || Math.max(p.z, q.z) < a.z + TOL) continue; cols.push([p[k], (k === 'x' ? s.b : s.h) / 2 || 0]); }
    const half = v => Math.max(0, ...cols.filter(c => near(c[0], v)).map(c => c[1])), lo = a[k] + half(a[k]), hi = b[k] - half(b[k]), pt = v => (k === 'x' ? [rd(v, 4), a.y] : [a.x, rd(v, 4)]); if (hi - lo < 0.05) return null;
    return { path: [pt(lo), pt(hi)], bottom: a.z, L: hi - lo, off: lo - a[k], flip: N.get(x.i)[k] > a[k] + TOL, full: b[k] - a[k], mid: cols.filter(c => c[0] > lo + TOL && c[0] < hi - TOL).map(c => [c[0] - c[1] - lo, c[0] + c[1] - lo]) };
  }
  const len = w => Math.hypot(w.path[1][0] - w.path[0][0], w.path[1][1] - w.path[0][1]);
  /** ช่องทุกช่องลงผนังได้ไหม → '' หรือเหตุ (ช่องแรกที่ไม่ได้) พร้อม id */
  function bad(m, w, ops) {
    const T = m.opening_types || {}, L = len(w), H = w.top - w.bottom, g = line(m, w.on_member), R = [];
    for (const o of ops) {
      const t = T[o.type]; if (!t) return { id: o.id, why: 'ไม่มีแบบช่องเปิดนี้' }; const a = o.at - t.w / 2, b = o.at + t.w / 2, z0 = t.sill || 0, z1 = z0 + t.h, n = `${o.type} กว้าง ${f2(t.w)} สูง ${f2(t.h)} ม.`;
      if (a < -EPS || b > L + 1e-4) return { id: o.id, why: `${n} เลยขอบผนัง (ผนังโล่งยาว ${f2(L)} ม.)` }; if (z1 > H + EPS) return { id: o.id, why: `${n}${z0 ? ` ขอบล่าง ${f2(z0)} ม.` : ''} สูงเกินผนัง (สูง ${f2(H)} ม.)` };
      if (g && g.mid.some(c => a < c[1] - EPS && b > c[0] + EPS)) return { id: o.id, why: `${n} ทับเสา` }; const q = R.find(r => a < r[1] - EPS && b > r[0] + EPS && z0 < r[3] - EPS && z1 > r[2] + EPS); if (q) return { id: o.id, why: `${n} ทับกับช่องอื่นบนผนังเดียวกัน` }; R.push([a, b, z0, z1]);
    }
    return null;
  }
  function area(m, w) { const T = m.opening_types || {}, L = len(w), H = w.top - w.bottom, open = opsOf(m, w.id).reduce((s, o) => s + T[o.type].w * T[o.type].h, 0); return { L, H, gross: L * H, open, net: L * H - open }; }

  /** น้ำหนักของผนังทุกผืนใหม่ทั้งหมด (น้ำหนักผนังแบบเดิมที่มีแต่น้ำหนักไม่แตะ) → กก. ต่อผนัง */
  function loads(m) {
    const W = (m.walls || []).filter(w => w.gen), L = m.loads = m.loads || {}, own = x => x.source === 'wall' && x.src && !x.wall, T = m.opening_types || {}, kg = new Map(); L.member_loads = (L.member_loads || []).filter(x => !own(x)); if (!W.length) return kg;
    LoadEdit.setSlab(m, [], 'super_dead', 0, LoadGen.stdCombos); const pat = L.patterns.find(p => p.kind === 'super_dead').id;
    for (const w of W) {
      const g = line(m, w.on_member), H = w.top - w.bottom, O = opsOf(m, w.id).map(o => [o.at - T[o.type].w / 2, o.at + T[o.type].w / 2, T[o.type].h]), C = [0, g.L, ...O.flatMap(o => [Math.max(0, o[0]), Math.min(g.L, o[1])])].sort((a, b) => a - b); let n = 0, sum = 0;
      for (let i = 0; i + 1 < C.length; i++) {
        const a = C[i], b = C[i + 1]; if (b - a < 1e-3) continue; const v = (a + b) / 2, h = O.reduce((s, o) => (v > o[0] && v < o[1] ? s - o[2] : s), H); if (h < 1e-6) continue; const val = rd(w.gen.w * h, 3), p = g.off + a, q = g.off + b, at = g.flip ? [g.full - q, g.full - p] : [p, q];
        L.member_loads.push({ id: `${LD}${w.id}-${++n}`, pattern: pat, member: w.on_member, kind: 'trapezoid', value: [val, val], at: at.map(x => rd(x, 4)), dir: 'gravity', source: 'wall', src: w.id, status: 'computed', ref: `${w.gen.name} ${+w.gen.w} กก./ตร.ม. × สูง ${f2(h)} ม.${h < H - EPS ? ' (หักช่องเปิด)' : ''}` }); sum += val * (b - a);
      }
      kg.set(w.id, sum);
    }
    return kg;
  }

  const outer = m => new Set(BuildLoad.storeys(m).flatMap(s => s.beams));
  function put(m, ids, o) {
    const K = KIND[o.key], F = FIN[o.fin]; if (!K) return { err: 'เลือกชนิดผนังก่อน' }; if (!(o.w > 0) || o.w > 2000) return { err: 'น้ำหนักผนัง: ใส่เป็นตัวเลขมากกว่าศูนย์ (กก./ตร.ม.)' }; if (!(o.t >= 0.03 && o.t <= 0.5)) return { err: 'ความหนาผนัง: ใส่ 0.03 ถึง 0.50 ม.' }; if (!F) return { err: 'เลือกผิวผนังก่อน' };
    if (o.h !== undefined && !(o.h > 0.1 && o.h < 20)) return { err: 'ความสูงผนัง: ใส่เป็นเมตร มากกว่า 0.10' };
    const out = outer(m), made = []; for (const b of ids) {
      const g = line(m, b); if (!g) return { err: `ใส่ผนังบน ${b} ไม่ได้ ต้องเป็นคานแนวราบที่ขนานกริดและมีช่วงโล่งระหว่างเสา` }; const h = o.h === undefined ? BuildLoad.clearH(m, b) : o.h; if (h === null) return { err: `ไม่มีคานด้านบนของ ${b} ให้คิดความสูง กรอกความสูงผนังเอง` };
      const w = Object.assign({ id: wid(b), kind: K[0], t: o.t, path: g.path, bottom: g.bottom, top: rd(g.bottom + h, 3), on_member: b, finish_sides: F[0], plaster: F[1], paint: F[2], exterior: out.has(b), status: 'user', gen: Object.assign({ key: o.key, name: o.name || 'ผนัง', w: o.w }, o.h === undefined ? { auto: true } : {}) }, K[1] ? { look: Object.assign({}, K[1]) } : {});
      const e = bad(m, w, opsOf(m, w.id)); if (e) return { err: `ผนังบนคาน ${b}: ช่องเปิด ${e.why}` }; made.push(w);
    }
    const S = new Set(made.map(w => w.id)), old = new Set(ids.map(b => LD + b)); m.walls = (m.walls || []).filter(w => !S.has(w.id)).concat(made); m.loads = m.loads || {}; m.loads.member_loads = (m.loads.member_loads || []).filter(x => !old.has(x.id));   // แทนผนังแบบเดิมที่มีแต่น้ำหนัก
    const kg = loads(m); return { n: made.length, kg: made.reduce((s, w) => s + (kg.get(w.id) || 0), 0) };
  }
  /** แบบช่องเปิดที่ไม่มีใครใช้แล้วเอาออก */
  function tidy(m) { const U = new Set((m.openings || []).map(o => o.type)); if (m.opening_types) { m.opening_types = Object.fromEntries(Object.entries(m.opening_types).filter(([k]) => U.has(k))); if (!Object.keys(m.opening_types).length) delete m.opening_types; } for (const k of ['walls', 'openings']) if (m[k] && !m[k].length) delete m[k]; }
  function off(m, ids) {
    const S = new Set(ids.map(wid)), old = new Set(ids.map(b => LD + b)); m.walls = (m.walls || []).filter(w => !S.has(w.id)); m.openings = (m.openings || []).filter(o => !S.has(o.wall)); if (m.loads) m.loads.member_loads = (m.loads.member_loads || []).filter(x => !old.has(x.id)); loads(m); tidy(m); return {};
  }

  // ------------------------------------------------------------------ ประตู หน้าต่าง
  function spec(o) {
    const K = OPEN[o.kind]; if (!K) return { err: 'เลือกชนิดช่องเปิดก่อน' }; const sill = o.sill === undefined ? 0 : o.sill; if (!(o.w >= 0.2 && o.w <= 12)) return { err: 'ความกว้างช่อง: ใส่ 0.20 ถึง 12 ม.' }; if (!(o.h >= 0.2 && o.h <= 8)) return { err: 'ความสูงช่อง: ใส่ 0.20 ถึง 8 ม.' }; if (!(sill >= 0 && sill < 8)) return { err: 'ขอบล่างช่อง: ใส่ตั้งแต่ 0 ม.' };
    if (o.kind !== 'opening' && !STYLE[o.style]) return { err: 'เลือกแบบบานก่อน' }; const t = { w: o.w, h: o.h, kind: o.kind, desc: String(o.desc || '').trim() || K[1] + (o.kind === 'opening' ? '' : STYLE[o.style]) }; if (sill > 0) t.sill = sill; if (o.kind !== 'opening') t.look = { style: o.style }; return { t };
  }
  function place(m, ids, type, { n = 1, left } = {}) {
    if (!(Number.isInteger(n) && n >= 1 && n <= 30)) return { err: 'จำนวนช่อง: ใส่เป็นจำนวนเต็ม 1 ถึง 30' }; if (left !== undefined && !(left >= 0)) return { err: 'ระยะจากขอบซ้าย: ใส่ตั้งแต่ 0 ม.' }; if (left !== undefined && n > 1) return { err: 'วางหลายช่องพร้อมกันใช้แบบเว้นเท่ากัน ให้เว้นระยะจากขอบซ้ายว่างไว้' };
    const W = ids.map(b => of(m, b)), T = Object.assign({}, m.opening_types); if (!W.length || W.some(w => !w)) return { err: 'ใส่ผนังบนคานก่อน แล้วค่อยวางช่องเปิด' }; let id = type.type;
    if (id) { if (!T[id]) return { err: 'ไม่มีแบบช่องเปิดนี้' }; } else { const s = spec(type); if (s.err) return s; const J = JSON.stringify, same = Object.keys(T).find(k => J(T[k]) === J(s.t)); if (same) id = same; else { const P = OPEN[s.t.kind][0]; let i = 1; while (T[P + i]) i++; id = P + i; T[id] = s.t; } }
    const t = T[id], O = (m.openings || []).slice(), was = m.opening_types; m.opening_types = T;
    for (const w of W) {
      const L = len(w), gap = (L - n * t.w) / (n + 1), old = O.filter(o => o.wall === w.id), add = []; if (left === undefined && gap < -EPS) { restore(); return { err: `ผนังบนคาน ${w.on_member} โล่งยาว ${f2(L)} ม. วาง ${id} กว้าง ${f2(t.w)} ม. ${n} ช่องไม่พอ` }; }
      for (let i = 0; i < n; i++) add.push({ id: LoadEdit.newId(O.concat(add), `${w.id}-${id}-`), type: id, wall: w.id, at: rd(left === undefined ? gap + t.w / 2 + i * (t.w + gap) : left + t.w / 2, 3), status: 'user' });
      const e = bad(m, w, old.concat(add)); if (e) { restore(); return { err: `ผนังบนคาน ${w.on_member}: ${e.why}` }; } O.push(...add);
    }
    m.openings = O; loads(m); return { n: n * W.length, type: id };
    function restore() { if (was) m.opening_types = was; else delete m.opening_types; }
  }
  function move(m, id, left) {
    const o = (m.openings || []).find(q => q.id === id); if (!o) return { err: 'ไม่พบช่องเปิดนี้' }; if (!(left >= 0)) return { err: 'ระยะจากขอบซ้าย: ใส่ตั้งแต่ 0 ม.' }; const w = m.walls.find(q => q.id === o.wall), x = Object.assign({}, o, { at: rd(left + m.opening_types[o.type].w / 2, 3) }), e = bad(m, w, opsOf(m, w.id).map(q => (q.id === id ? x : q))); if (e) return { err: e.why };
    m.openings = m.openings.map(q => (q.id === id ? x : q)); loads(m); return {};
  }
  function remove(m, ids) { const S = new Set(ids); m.openings = (m.openings || []).filter(o => !S.has(o.id)); loads(m); tidy(m); return {}; }
  /** เปลี่ยนขนาดทั้งแบบ: ช่องคงกึ่งกลางเดิม */
  function resize(m, id, o) {
    const t0 = (m.opening_types || {})[id]; if (!t0) return { err: 'ไม่มีแบบช่องเปิดนี้' }; const s = spec(Object.assign({ kind: t0.kind, style: (t0.look || {}).style, w: t0.w, h: t0.h, sill: t0.sill, desc: t0.desc }, o)); if (s.err) return s;
    const was = m.opening_types; m.opening_types = Object.assign({}, was, { [id]: s.t }); for (const w of m.walls || []) { const e = bad(m, w, opsOf(m, w.id)); if (e) { m.opening_types = was; return { err: `ผนังบนคาน ${w.on_member}: ${e.why}` }; } } loads(m); return {};
  }

  function refresh(m) {
    if (!(m.walls || []).some(w => w.gen)) return ''; const out = outer(m), lost = [];
    m.walls = m.walls.map(w => { if (!w.gen) return w; const g = line(m, w.on_member); if (!g) return null; const h = w.gen.auto ? BuildLoad.clearH(m, w.on_member) : null; return Object.assign({}, w, { path: g.path, bottom: g.bottom, top: rd(g.bottom + (h === null ? w.top - w.bottom : h), 3), exterior: out.has(w.on_member) }); }).filter(Boolean);
    const ids = new Set(m.walls.map(w => w.id)); m.openings = (m.openings || []).filter(o => ids.has(o.wall));
    for (const w of m.walls) for (let e; w.gen && (e = bad(m, w, opsOf(m, w.id)));) { m.openings = m.openings.filter(o => o.id !== e.id); lost.push(`คาน ${w.on_member}: ${e.why}`); }
    loads(m); tidy(m); return lost.length ? lost.slice(0, 4).join('\n') + (lost.length > 4 ? `\nและอีก ${lost.length - 4} ช่อง` : '') : '';
  }
  return { KIND, LIB, FIN, OPEN, STYLE, finOf, put, off, of, opsOf, place, move, remove, resize, area, line, refresh };
});

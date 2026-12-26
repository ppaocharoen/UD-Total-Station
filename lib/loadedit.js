/* UD Total Station — แก้วัสดุ น้ำหนัก และชุดผสมของโมเดลในเว็บ (แบบ Define / Assign ของ SAP) · แท็บวิเคราะห์โครงสร้าง
 * ไฟล์โมเดลเดิมไม่ถูกเขียนทับ: เก็บเฉพาะส่วนที่ต่างจากไฟล์ (delta) ไว้กับงาน แล้วใส่กลับตอนเปิดโมเดล
 *
 * capture(m) → base   สำเนาส่วนที่แก้ได้ ก่อนแก้
 * diff(base, m) → delta หรือ null · apply(m, base, delta) = ตั้งโมเดลเป็นไฟล์เดิม + delta (delta null = คืนของเดิม)
 *   delta = { materials|patterns|area_loads|member_loads|node_loads|combos: { set: [รายการที่เพิ่มหรือแก้], del: [id] }, wind, secMat: { หน้าตัด: วัสดุ } }
 *   อาคารที่สร้างในเว็บ (meta.built) มี nodes|sections|members|supports|slabs|roofs|walls|openings และ openTypes (แบบประตูหน้าต่างทั้งชุด) ด้วย
 * merge(m, gen, { replaceAll }) ใส่น้ำหนักที่สร้างอัตโนมัติ (lib/loadgen.js) โดยเก็บน้ำหนักที่ผู้ใช้ใส่เอง
 * parseCombo('DL + 0.75 LR', ids) → { f } หรือ { err } · fmtCombo(factors) → ข้อความ
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LoadEdit = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LISTS = ['patterns', 'area_loads', 'member_loads', 'node_loads'], KEYS = ['materials', ...LISTS, 'combos'], GEO = ['nodes', 'sections', 'members', 'supports', 'slabs', 'roofs', 'walls', 'openings', 'stairs'], clone = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o))), J = JSON.stringify;
  /** อาคารที่สร้างในเว็บ แก้รูปทรงได้ (lib/gridedit.js) · โมเดลอื่นเก็บเฉพาะวัสดุและน้ำหนัก */
  const keys = m => (m.meta && m.meta.built ? KEYS.concat(GEO) : KEYS);
  const get = (m, k) => (LISTS.includes(k) ? (m.loads || {})[k] : m[k]);
  const secMat = m => { const o = {}; for (const x of m.members || []) if (o[x.section] === undefined) o[x.section] = x.material || ''; return o; };
  const qtyKey = m => J([(m.materials || []).map(x => [x.id, x.kind, x.fc, x.specimen, x.fy, x.grade]), secMat(m)]);

  function capture(m) {
    const b = { lists: {}, hasLoads: !!m.loads, wind: clone((m.loads || {}).wind), openTypes: clone(m.opening_types), mat: new Map(), secMat: secMat(m), qty: qtyKey(m), resStale: m.results && m.results.stale, qStale: m.quantities && m.quantities.stale };
    keys(m).forEach(k => { b.lists[k] = clone(get(m, k)); }); (m.members || []).forEach(x => b.mat.set(x.id, x.material)); return b;
  }
  function diff(base, m) {
    const d = {}; let any = false;
    for (const k of keys(m)) {
      const A = base.lists[k] || [], B = get(m, k) || [], a = new Map(A.map(x => [x.id, J(x)])), ids = new Set(B.map(x => x.id)), set = B.filter(x => a.get(x.id) !== J(x)), del = A.filter(x => !ids.has(x.id)).map(x => x.id);
      if (set.length || del.length) { d[k] = { set: clone(set), del }; any = true; }
    }
    const w = (m.loads || {}).wind; if (J(w) !== J(base.wind)) { d.wind = w ? clone(w) : null; any = true; }
    if (m.meta && m.meta.built && J(m.opening_types) !== J(base.openTypes)) { d.openTypes = m.opening_types ? clone(m.opening_types) : null; any = true; }
    const s = secMat(m), ch = Object.keys(s).filter(k => s[k] !== base.secMat[k]); if (ch.length) { d.secMat = Object.fromEntries(ch.map(k => [k, s[k]])); any = true; }
    return any ? d : null;
  }
  function apply(m, base, d) {
    d = d || {}; const L = base.hasLoads || LISTS.some(k => d[k]) || d.wind ? (m.loads = m.loads || {}) : null; if (!L) delete m.loads;
    for (const k of keys(m)) {
      if (LISTS.includes(k) && !L) continue; const o = LISTS.includes(k) ? L : m, q = d[k]; if (!base.lists[k] && !(q && q.set && q.set.length)) { delete o[k]; continue; }
      const del = new Set((q && q.del) || []), set = new Map(((q && q.set) || []).map(x => [x.id, x])), out = (base.lists[k] || []).filter(x => !del.has(x.id)).map(x => { const n = set.get(x.id); if (n) set.delete(x.id); return clone(n || x); }); out.push(...clone([...set.values()])); o[k] = out;
    }
    if (L) { const w = d.wind !== undefined ? d.wind : base.wind; if (w) L.wind = clone(w); else delete L.wind; }
    if (m.meta && m.meta.built) { const t = d.openTypes !== undefined ? d.openTypes : base.openTypes; if (t) m.opening_types = clone(t); else delete m.opening_types; }
    const sm = d.secMat || {}, ok = new Set((m.materials || []).map(x => x.id)); (m.members || []).forEach(x => { const v = sm[x.section] && ok.has(sm[x.section]) ? sm[x.section] : base.mat.has(x.id) ? base.mat.get(x.id) : x.material; if (v === undefined) delete x.material; else x.material = v; });
    return mark(m, base);
  }
  /** ผล SAP และปริมาณในไฟล์ยังเป็นของค่าเดิมไหม · คืน true = มีการแก้ */
  function mark(m, base) {
    const ed = !!diff(base, m), put = (o, was, on) => { if (!o) return; if (on || was) o.stale = true; else if (was === undefined) delete o.stale; else o.stale = was; };
    put(m.results, base.resStale, ed); put(m.quantities, base.qStale, qtyKey(m) !== base.qty); return ed;
  }

  // ------------------------------------------------------------------ สร้างอัตโนมัติ
  const AUTO = /^(AL-.+-(SHEET|LR|CEIL)|ML-W-.+)$/, USER = /^(ML|NL|AL)-U-/;
  const autoKinds = ['super_dead', 'roof_live'];
  const floats = m => new Set((m.slabs || []).filter(s => s.kind !== 'ground').map(s => s.id));   // พื้นลอย
  /** น้ำหนักบนพื้นแผ่นนี้ รวมทุกกรณีของชนิดนั้น (กก./ตร.ม.) · null = ไม่ได้ใส่ */
  function slabLoad(m, id, kind) {
    const L = m.loads || {}, k = new Set((L.patterns || []).filter(p => p.kind === kind).map(p => p.id)), A = (L.area_loads || []).filter(a => k.has(a.pattern) && a.targets.includes(id)); return A.length ? A.reduce((t, a) => t + +a.value, 0) : null;
  }
  /** ใส่น้ำหนักบนพื้นลอย ids แทนค่าเดิมของชนิดนั้น (super_dead / live) · v = null ลบ · ยังไม่มีกรณีน้ำหนักก็สร้างให้ และเติมลงชุดผสม */
  function setSlab(m, ids, kind, v, std) {
    const L = m.loads = m.loads || {}, P = L.patterns = L.patterns || [], C = m.combos = m.combos || [], S = new Set(ids), of = q => P.find(p => p.kind === q), was = P.length, k = new Set(P.filter(p => p.kind === kind).map(p => p.id));
    L.area_loads = (L.area_loads || []).map(a => (k.has(a.pattern) && a.targets.some(t => S.has(t)) ? Object.assign({}, a, { targets: a.targets.filter(t => !S.has(t)) }) : a)).filter(a => a.targets.length); if (v === null) return;
    const free = q => (P.some(p => p.id === q) ? newId(P, q) : q);
    if (!P.some(p => p.self_weight)) { const d = of('dead'); if (d) d.self_weight = true; else P.unshift({ id: free('DL'), kind: 'dead', self_weight: true }); }
    if (!of(kind)) { const id = free(kind === 'live' ? 'LL' : 'SDL'), dead = P.filter(p => p.kind === 'dead' || p.kind === 'super_dead').map(p => p.id); P.push({ id, kind }); if (kind === 'super_dead') for (const c of C) { const d = dead.find(i => i in c.factors); if (d) c.factors[id] = c.factors[d]; } }
    const pat = of(kind).id; for (const id of ids) L.area_loads.push({ id: `AL-U-${id}-${kind === 'live' ? 'LL' : 'SDL'}`, pattern: pat, targets: [id], value: v, status: 'user' });
    if (P.length > was) { const had = new Set(C.map(c => c.id)); std(P).forEach(c => { if (!had.has(c.id)) C.push(c); }); }
  }
  /** น้ำหนักหลังคา/ผนังที่มีอยู่แต่ไม่ได้มาจากการสร้างอัตโนมัติ (สร้างทับ = นับซ้ำ) */
  function foreign(m) {
    const L = m.loads || {}, k = new Set((L.patterns || []).filter(p => autoKinds.includes(p.kind)).map(p => p.id)); const up = floats(m); return [...(L.area_loads || []).filter(x => !(x.targets || []).some(t => up.has(t))), ...(L.member_loads || [])].filter(x => k.has(x.pattern) && !AUTO.test(x.id) && !USER.test(x.id));
  }
  const windIds = L => new Set((L.patterns || []).filter(p => p.kind === 'wind' && ((L.wind || {}).zones || []).some(z => z.pattern === p.id)).map(p => p.id));
  /** gen = ผลของ LoadGen.run · wind: 'keep' = ไม่แตะลมเดิม · std = LoadGen.stdCombos */
  function merge(m, gen, { replaceAll = false, wind = 'set', std }) {
    const L = m.loads = m.loads || {}, G = gen.loads, P = L.patterns = L.patterns || [], map = {}, drop = new Set(replaceAll ? foreign(m).map(x => x.id) : []);
    for (const p of G.patterns.filter(q => q.kind !== 'wind')) { const e = P.find(x => x.id === p.id) || P.find(x => x.kind === p.kind); if (e) map[p.id] = e.id; else { const q = clone(p); if (q.self_weight && P.some(x => x.self_weight)) delete q.self_weight; P.push(q); map[p.id] = p.id; } }
    const to = x => Object.assign(clone(x), { pattern: map[x.pattern] || x.pattern }), swap = (old, neu) => { const N = new Map(neu.map(x => [x.id, to(x)])), out = []; for (const x of old || []) { if (N.has(x.id)) { out.push(N.get(x.id)); N.delete(x.id); } else if (!AUTO.test(x.id) && !drop.has(x.id)) out.push(x); } return out.concat([...N.values()]); };
    L.area_loads = swap(L.area_loads, G.area_loads); L.member_loads = swap(L.member_loads, G.member_loads); let gone = new Set();
    if (wind !== 'keep') {
      const old = windIds(L), now = G.patterns.filter(p => p.kind === 'wind'), ids = new Set(now.map(p => p.id)); gone = new Set([...old].filter(i => !ids.has(i)));
      now.forEach(p => { const i = P.findIndex(x => x.id === p.id); if (i < 0) P.push(clone(p)); else P[i] = Object.assign(clone(p), P[i].self_weight ? { self_weight: P[i].self_weight } : {}); });
      for (const i of gone) dropPattern(m, i); if (G.wind) L.wind = clone(G.wind); else if (old.size) delete L.wind;
    }
    const C = m.combos = m.combos || [], had = new Set(C.map(c => c.id)); std(L.patterns).forEach(c => { if (!had.has(c.id)) C.push(c); });
    return m;
  }
  /** ลบกรณีน้ำหนัก พร้อมน้ำหนักในกรณีนั้นและตัวคูณในชุดผสม (ชุดลมที่ลบกรณีลมแล้วเหลือแต่น้ำหนักแนวดิ่ง ลบทั้งชุด) */
  function dropPattern(m, id) {
    const L = m.loads || {}, p = (L.patterns || []).find(x => x.id === id), side = p && ['wind', 'seismic'].includes(p.kind);
    for (const k of ['area_loads', 'member_loads', 'node_loads']) if (L[k]) L[k] = L[k].filter(x => x.pattern !== id);
    if (L.patterns) L.patterns = L.patterns.filter(x => x.id !== id);
    if (L.wind && L.wind.zones) { L.wind.zones = L.wind.zones.filter(z => z.pattern !== id); if (!L.wind.zones.length) delete L.wind; }
    if (m.combos) m.combos = m.combos.filter(c => { if (!(id in c.factors)) return true; if (side) return false; delete c.factors[id]; return Object.keys(c.factors).length; });
  }
  function renamePattern(m, a, b) {
    const L = m.loads; L.patterns.find(x => x.id === a).id = b; for (const k of ['area_loads', 'member_loads', 'node_loads']) (L[k] || []).forEach(x => { if (x.pattern === a) x.pattern = b; }); ((L.wind || {}).zones || []).forEach(z => { if (z.pattern === a) z.pattern = b; });
    (m.combos || []).forEach(c => { if (a in c.factors) c.factors = Object.fromEntries(Object.entries(c.factors).map(([k, v]) => [k === a ? b : k, v])); });
  }

  // ------------------------------------------------------------------ ชุดผสมเป็นข้อความ
  const fmtCombo = f => Object.entries(f).map(([k, v], i) => `${i ? (v < 0 ? ' − ' : ' + ') : v < 0 ? '−' : ''}${Math.abs(v) === 1 ? '' : +Math.abs(v).toPrecision(6) + ' '}${k}`).join('');
  function parseCombo(txt, ids) {
    const I = ids.slice().sort((a, b) => b.length - a.length), f = {}; let s = String(txt || '').trim(), first = true; if (!s) return { err: 'ยังไม่ใส่กรณีน้ำหนัก' };
    while (s) {
      const g = s.match(/^([+\-−])\s*/); if (!g && !first) return { err: `อ่านไม่ออกที่ "${s.slice(0, 20)}" ใส่ + หรือ − คั่นระหว่างกรณี` }; const sg = g && g[1] !== '+' ? -1 : 1; if (g) s = s.slice(g[0].length);
      const id = () => I.find(q => s.startsWith(q) && !/^[^\s+\-−]/.test(s.slice(q.length))); let k = 1, q = id();
      if (!q) { const n = s.match(/^(\d+\.?\d*|\.\d+)\s*[*×x]?\s*/); if (n) { k = +n[1]; s = s.slice(n[0].length); q = id(); } }
      if (!q) return { err: `ไม่พบกรณีน้ำหนัก "${(s.match(/^[^\s+]+/) || [s])[0].slice(0, 20)}"` }; if (q in f) return { err: `ใส่ ${q} ซ้ำ` }; if (!k) return { err: `ตัวคูณของ ${q} เป็นศูนย์` };
      f[q] = sg * k; s = s.slice(q.length).trim(); first = false;
    }
    return { f };
  }
  const newId = (list, p) => { let n = 1; const S = new Set((list || []).map(x => x.id)); while (S.has(p + n)) n++; return p + n; };
  /** เหตุที่ใช้ชื่อนี้ไม่ได้ ('' = ใช้ได้) */
  const badId = (id, others) => (!id ? 'ยังไม่ใส่ชื่อ' : /\s/.test(id) ? 'ชื่อต้องไม่มีช่องว่าง' : /^[+\-−\d.]/.test(id) ? 'ชื่อต้องไม่ขึ้นต้นด้วยตัวเลขหรือเครื่องหมาย' : others.includes(id) ? `มีชื่อ ${id} แล้ว` : '');
  return { capture, diff, apply, mark, merge, foreign, slabLoad, setSlab, dropPattern, renamePattern, fmtCombo, parseCombo, newId, badId, secMat };
});

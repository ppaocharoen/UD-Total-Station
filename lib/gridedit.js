/* UD Total Station — แก้โครงสร้างของอาคารที่สร้างในเว็บ (meta.built) · แท็บวิเคราะห์ โหมด "แก้โครงสร้าง"
 * ทุกฟังก์ชันแก้ m ตรง ๆ แล้วคืน { err } หรือผล · การเก็บและเลิกทำอยู่ที่ lib/loadedit.js (เก็บเฉพาะส่วนต่างจากไฟล์)
 *
 * addNode(m, x, y, z)                  จุดใหม่ (มีอยู่แล้วคืนจุดเดิม) → { id, made }
 * addMember(m, a, b, bw, h, { all })   ชิ้นระหว่างสองจุด: ดิ่ง = เสา ราบ = คาน เอียง = ค้ำยัน · แบ่งท่อนที่จุดและคานที่ตัดผ่าน · all = คานตำแหน่งเดียวกันทุกชั้นที่มีคาน → { ids, base: ใส่จุดรองรับให้ด้วย }
 * setSize(m, ids, bw, h) · remove(m, ids) → { ends: ปลายคานที่ไม่มีอะไรรองรับหลังลบ }
 * setSupport(m, node, 'fixed' | 'pinned' | '') · dropNode(m, node)
 * addSlab(m, a, b, { t, kind, all }) สี่เหลี่ยมจากมุมตรงข้าม → { ids } · setSlab(m, ids, { t, kind }) · removeSlabs(m, ids) · mergeSlabs(m, ids) → { id }
 * like(m, id, 'floor' | 'stack') → [id]  ชนิดเดียวกันทั้งชั้น / ตำแหน่งเดียวกันทุกชั้น
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./loadedit.js'));
  else root.GridEdit = factory(root.LoadEdit);
})(typeof self !== 'undefined' ? self : this, function (LoadEdit) {
  'use strict';
  const TOL = 0.005, r3 = v => Math.round(v * 1000) / 1000, near = (a, b) => Math.abs(a - b) < TOL, user = { status: 'user' }, same = (p, q) => near(p.x, q.x) && near(p.y, q.y) && near(p.z, q.z);
  const nodeMap = m => new Map(m.nodes.map(n => [n.id, n])), BEAM = new Set(['beam', 'tie_beam']);
  const levelAt = (m, z) => m.levels.find(l => near(l.z, z)), fmt = v => v.toFixed(2);

  function addNode(m, x, y, z) {
    if (![x, y, z].every(Number.isFinite)) return { err: 'ใส่ตำแหน่งเป็นตัวเลข' }; const p = { x: r3(x), y: r3(y), z: r3(z) }, old = m.nodes.find(n => same(n, p)); if (old) return { id: old.id, made: false };
    const id = LoadEdit.newId(m.nodes, 'N-U'), l = levelAt(m, p.z); m.nodes.push(Object.assign({ id }, p, l ? { level: l.name } : {})); return { id, made: true };
  }
  /** ระยะตามแนว a→b ของจุด p (0–1) ถ้าอยู่บนแนว · ไม่อยู่ = null */
  function on(a, b, p) { const d = [b.x - a.x, b.y - a.y, b.z - a.z], L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, t = ((p.x - a.x) * d[0] + (p.y - a.y) * d[1] + (p.z - a.z) * d[2]) / L2, e = TOL / Math.sqrt(L2); if (t < -e || t > 1 + e) return null; return Math.hypot(a.x + t * d[0] - p.x, a.y + t * d[1] - p.y, a.z + t * d[2] - p.z) < TOL ? t : null; }
  /** จุดตัดกลางช่วงของชิ้นในระดับเดียวกัน */
  function cross(a, b, c, d) { const u = [b.x - a.x, b.y - a.y], v = [d.x - c.x, d.y - c.y], k = u[0] * v[1] - u[1] * v[0]; if (Math.abs(k) < 1e-9) return null; const w = [c.x - a.x, c.y - a.y], t = (w[0] * v[1] - w[1] * v[0]) / k, s = (w[0] * u[1] - w[1] * u[0]) / k; return t > -1e-6 && t < 1 + 1e-6 && s > -1e-6 && s < 1 + 1e-6 ? { x: a.x + t * u[0], y: a.y + t * u[1], z: a.z } : null; }

  function sizeOk(b, h) { return !(b > 0 && h > 0) ? 'ใส่ขนาดมากกว่าศูนย์' : b > 3 || h > 3 ? 'ขนาดมากกว่า 3 ม. ตรวจหน่วย (ใส่เป็นเมตร)' : ''; }
  function section(m, b, h) { const old = m.sections.find(s => s.kind === 'rc_rect' && near(s.b, b) && near(s.h, h)); if (old) return old.id; let id = `RC-${r3(b * 100)}x${r3(h * 100)}`; if (m.sections.some(s => s.id === id)) id = LoadEdit.newId(m.sections, id + '-'); m.sections.push(Object.assign({ id, kind: 'rc_rect', b, h }, user)); return id; }
  /** ชื่อชนิด: ชนิดและหน้าตัดเดียวกันใช้ชื่อเดิม ไม่มีก็ตั้งเลขถัดไป */
  function markFor(m, type, sec, skip) {
    const q = m.members.find(x => x.type === type && x.section === sec && x.mark && !skip.has(x.id)); if (q) return q.mark;
    const P = { column: 'C', beam: 'B', tie_beam: 'GB', brace: 'BR' }[type] || 'M', used = new Set(m.members.filter(x => !skip.has(x.id)).map(x => x.mark)); let n = 1; while (used.has(P + n)) n++; return P + n;
  }
  const material = m => (m.members[0] || {}).material || (m.materials.find(x => x.kind === 'concrete') || {}).id;

  function one(m, A, B, sec, mat) {
    const N = nodeMap(m); let a = N.get(A), b = N.get(B); const flat = near(a.z, b.z), vert = near(a.x, b.x) && near(a.y, b.y); if (vert && a.z > b.z) [a, b] = [b, a];
    if (flat) for (const x of m.members) { const c = N.get(x.i), d = N.get(x.j); if (!near(c.z, a.z) || !near(d.z, a.z)) continue; const p = cross(a, b, c, d); if (p) addNode(m, p.x, p.y, p.z); }
    if (vert) for (const x of m.members) { const c = N.get(x.i), d = N.get(x.j), z = c.z; if (near(z, d.z) && z > a.z && z < b.z && on(c, d, { x: a.x, y: a.y, z }) !== null) addNode(m, a.x, a.y, z); }
    const cut = m.nodes.map(n => [on(a, b, n), n]).filter(q => q[0] !== null).sort((p, q) => p[0] - q[0]).map(q => q[1]), M = nodeMap(m), ids = [];
    const low = flat && (levelAt(m, a.z) || {}).name === 'GL', type = vert ? 'column' : flat ? (low ? 'tie_beam' : 'beam') : 'brace';
    for (let i = 0; i + 1 < cut.length; i++) {
      const p = cut[i], q = cut[i + 1], mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: (p.z + q.z) / 2 }; if (m.members.some(x => { const c = M.get(x.i), d = M.get(x.j); return on(c, d, mid) !== null && on(c, d, p) !== null && on(c, d, q) !== null; })) continue;
      const l = levelAt(m, q.z), id = LoadEdit.newId(m.members, { column: 'C', beam: 'B', tie_beam: 'GB', brace: 'BR' }[type] + '-U'); m.members.push(Object.assign({ id, mark: markFor(m, type, sec, new Set()), type, i: p.id, j: q.id, section: sec, material: mat }, l ? { level: l.name } : {}, user)); ids.push(id);
    }
    return ids;
  }
  function addMember(m, a, b, bw, h, { all = false } = {}) {
    const N = nodeMap(m), p = N.get(a), q = N.get(b), e = sizeOk(bw, h); if (!p || !q || same(p, q)) return { err: 'เลือกจุดสองจุด' }; if (e) return { err: e };
    const mat = material(m), sec = section(m, bw, h), ids = one(m, a, b, sec, mat);
    if (all && near(p.z, q.z)) for (const z of beamLevels(m)) if (!near(z, p.z)) ids.push(...one(m, addNode(m, p.x, p.y, z).id, addNode(m, q.x, q.y, z).id, sec, mat));
    if (!ids.length) return { err: 'ตำแหน่งนี้มีชิ้นส่วนอยู่แล้ว' };
    const low = p.z < q.z ? p : q, z0 = Math.min(...m.levels.map(l => l.z)); let base = false;   // เสาถึงระดับฐาน: ใส่จุดรองรับแบบเดียวกับเสาอื่น
    if (near(p.x, q.x) && near(p.y, q.y) && near(low.z, z0) && !m.supports.some(s => s.node === low.id)) { const pin = m.supports.filter(s => s.fixity === 'pinned').length; base = !setSupport(m, low.id, pin * 2 > m.supports.length ? 'pinned' : 'fixed').err; }
    return { ids, base };
  }
  /** ระดับที่มีคาน */
  function beamLevels(m) { const N = nodeMap(m), Z = []; m.members.forEach(x => { if (!BEAM.has(x.type)) return; const z = N.get(x.i).z; if (!Z.some(v => near(v, z))) Z.push(z); }); return Z.sort((a, b) => a - b); }

  function setSize(m, ids, b, h) {
    const e = sizeOk(b, h); if (e) return { err: e }; const S = new Set(ids), sec = section(m, b, h), types = {};
    for (const x of m.members) if (S.has(x.id) && x.section !== sec) { types[x.type] = types[x.type] || markFor(m, x.type, sec, S); x.section = sec; x.mark = types[x.type]; x.status = 'user'; } return prune(m), {};
  }
  /** เก็บกวาดของที่ไม่มีใครใช้: หน้าตัด และน้ำหนักที่ชี้ไปชิ้น จุด แผ่นที่ไม่มีแล้ว */
  function prune(m) {
    const M = new Set(m.members.map(x => x.id)), N = new Set(m.nodes.map(x => x.id)), P = new Set([...m.slabs, ...(m.roofs || [])].map(x => x.id)), used = new Set(m.members.map(x => x.section)), L = m.loads || {}; m.sections = m.sections.filter(s => used.has(s.id));
    if (L.member_loads) L.member_loads = L.member_loads.filter(x => M.has(x.member)); if (L.node_loads) L.node_loads = L.node_loads.filter(x => N.has(x.node)); if (L.area_loads) L.area_loads = L.area_loads.map(a => (a.targets.every(t => P.has(t)) ? a : Object.assign({}, a, { targets: a.targets.filter(t => P.has(t)) }))).filter(a => a.targets.length);
  }
  /** ปลายคานที่ลอย: ต่อกับชิ้นเดียว ไม่มีจุดรองรับ และไม่วางบนชิ้นอื่น */
  function freeEnds(m) {
    const N = nodeMap(m), n = {}, S = new Set(m.supports.map(s => s.node)); m.members.forEach(x => [x.i, x.j].forEach(k => { n[k] = (n[k] || 0) + 1; }));
    return m.members.filter(x => x.type !== 'column').flatMap(x => [x.i, x.j].filter(k => n[k] === 1 && !S.has(k) && !m.members.some(y => y !== x && on(N.get(y.i), N.get(y.j), N.get(k)) !== null)).map(k => x.id + '|' + k));
  }
  function remove(m, ids) {
    const S = new Set(ids), was = new Set(freeEnds(m)), gone = new Set(m.members.filter(x => S.has(x.id)).flatMap(x => [x.i, x.j])); m.members = m.members.filter(x => !S.has(x.id)); if (!m.members.length) return { err: 'ลบทั้งหมดไม่ได้ ต้องเหลือชิ้นส่วนอย่างน้อยหนึ่งชิ้น' };
    const used = new Set(m.members.flatMap(x => [x.i, x.j])); m.supports = m.supports.filter(s => used.has(s.node)); const GP = n => m.grids.some(g => g.axis === 'X' && near(g.coord, n.x)) && m.grids.some(g => g.axis === 'Y' && near(g.coord, n.y));
    m.nodes = m.nodes.filter(n => used.has(n.id) || !gone.has(n.id) || GP(n)); prune(m); return { ends: [...new Set(freeEnds(m).filter(k => !was.has(k)).map(k => k.split('|')[0]))] };   // จุดบนกริดเก็บไว้ให้วาดใหม่ได้
  }
  function setSupport(m, node, kind) {
    const i = m.supports.findIndex(s => s.node === node); if (!kind) { if (i >= 0) m.supports.splice(i, 1); return m.supports.length ? {} : { err: 'ต้องมีจุดรองรับอย่างน้อยหนึ่งจุด' }; }
    if (!m.members.some(x => x.i === node || x.j === node)) return { err: 'จุดนี้ยังไม่มีชิ้นส่วน เพิ่มเสาหรือคานก่อน' };
    if (i >= 0) m.supports[i] = Object.assign({}, m.supports[i], { fixity: kind }); else m.supports.push(Object.assign({ id: LoadEdit.newId(m.supports, 'S-U'), node, kind: 'pin_only', fixity: kind }, user)); return {};
  }
  function dropNode(m, node) { if (m.members.some(x => x.i === node || x.j === node)) return { err: 'มีชิ้นส่วนต่อกับจุดนี้อยู่ ลบชิ้นส่วนก่อน' }; m.nodes = m.nodes.filter(n => n.id !== node); prune(m); return {}; }

  // ------------------------------------------------------------------ พื้น
  const boxOf = s => { const X = s.polygon.map(p => p[0]), Y = s.polygon.map(p => p[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; }, rect = ([a, b, c, d]) => [[a, b], [c, b], [c, d], [a, d]], areaOf = s => Math.abs(s.polygon.reduce((t, p, i) => { const q = s.polygon[(i + 1) % s.polygon.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  const thick = t => (!(t > 0) ? 'ใส่ความหนาพื้นมากกว่าศูนย์' : t > 1 ? 'พื้นหนาเกิน 1 ม. ตรวจหน่วย (ใส่เป็นเมตร)' : '');
  function addSlab(m, a, b, { t, kind = 'cast', all = false }) {
    const N = nodeMap(m), p = N.get(a), q = N.get(b), e = thick(t); if (!p || !q || !near(p.z, q.z) || near(p.x, q.x) || near(p.y, q.y)) return { err: 'เลือกจุดมุมตรงข้ามของพื้น ในชั้นเดียวกัน' }; if (e) return { err: e };
    const B = [Math.min(p.x, q.x), Math.min(p.y, q.y), Math.max(p.x, q.x), Math.max(p.y, q.y)], ids = [];
    for (const z of all ? beamLevels(m) : [p.z]) {
      if (m.slabs.some(s => { if (!near(s.top, z)) return false; const c = boxOf(s); return Math.min(B[2], c[2]) - Math.max(B[0], c[0]) > TOL && Math.min(B[3], c[3]) - Math.max(B[1], c[1]) > TOL; })) { if (all) continue; return { err: 'ทับกับพื้นที่มีอยู่ ลบแผ่นเดิมก่อน' }; }
      const l = levelAt(m, z), fl = m.levels.filter(o => o.name !== 'FOOT').sort((x, y) => x.z - y.z).indexOf(l), id = LoadEdit.newId(m.slabs, 'P-U'); m.slabs.push(Object.assign({ id, mark: 'S', kind, t, top: z, polygon: rect(B), material: material(m) }, l ? { level: l.name } : {}, fl >= 0 ? { storey: fl + 1 } : {}, user)); ids.push(id);
    }
    return ids.length ? { ids } : { err: 'ทุกชั้นมีพื้นตรงนี้อยู่แล้ว' };
  }
  function setSlab(m, ids, o) { if (o.t !== undefined) { const e = thick(o.t); if (e) return { err: e }; } const S = new Set(ids); m.slabs = m.slabs.map(s => (S.has(s.id) ? Object.assign({}, s, o, user) : s)); return {}; }
  function removeSlabs(m, ids) { const S = new Set(ids); m.slabs = m.slabs.filter(s => !S.has(s.id)); prune(m); return {}; }
  /** รวมแผ่นที่ต่อกันเป็นสี่เหลี่ยมพอดี · น้ำหนักบนแผ่นต้องเท่ากัน */
  function mergeSlabs(m, ids) {
    const L = m.slabs.filter(s => ids.includes(s.id)), f = L[0]; if (L.length < 2) return { err: 'เลือกพื้นอย่างน้อยสองแผ่น' }; if (L.some(s => !near(s.top, f.top) || !near(s.t, f.t) || s.kind !== f.kind)) return { err: 'ต้องอยู่ชั้นเดียวกัน หนาและชนิดเดียวกัน' };
    const b = L.map(boxOf), B = [Math.min(...b.map(x => x[0])), Math.min(...b.map(x => x[1])), Math.max(...b.map(x => x[2])), Math.max(...b.map(x => x[3]))]; if (Math.abs((B[2] - B[0]) * (B[3] - B[1]) - L.reduce((t, s) => t + areaOf(s), 0)) > 1e-3) return { err: 'แผ่นที่เลือกต่อกันแล้วไม่เป็นสี่เหลี่ยม' };
    const q = s => JSON.stringify(['super_dead', 'live'].map(k => LoadEdit.slabLoad(m, s.id, k) || 0)); if (L.some(s => q(s) !== q(f))) return { err: 'น้ำหนักบนแต่ละแผ่นไม่เท่ากัน ตั้งให้เท่ากันก่อนรวม' };
    f.polygon = rect(B); f.status = 'user'; removeSlabs(m, L.slice(1).map(s => s.id)); return { id: f.id };
  }
  function like(m, id, how) {
    const N = nodeMap(m), x = m.members.find(q => q.id === id); if (!x) return []; const P = q => [N.get(q.i), N.get(q.j)], top = q => Math.max(...P(q).map(p => p.z)), key = q => P(q).map(p => `${fmt(p.x)},${fmt(p.y)}`).sort().join('|');
    return m.members.filter(q => (how === 'floor' ? q.type === x.type && near(top(q), top(x)) : (q.type === x.type || BEAM.has(q.type) && BEAM.has(x.type)) && key(q) === key(x))).map(q => q.id);
  }
  return { addNode, addMember, setSize, remove, setSupport, dropNode, addSlab, setSlab, removeSlabs, mergeSlabs, like, beamLevels, freeEnds, boxOf };
});

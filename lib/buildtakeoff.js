/* UD Total Station — ถอดปริมาณอาคารที่สร้างในเว็บ (meta.built) โดยไม่ต้องรัน Python · วิธีและข้อความสูตรตรงกับ tools/takeoff.py ทุกแถว
 * why(m)          ส่วนในโมเดลที่ตัวนี้ถอดไม่ได้ (ผนัง งานผิว งานระบบ …) → [ข้อความ] · ว่าง = ถอดได้ครบ
 * compute(m)      → { items, notes, settings } ทุกหมวด รวมเหล็กเสริมและเสาเข็ม (lib/rebartk.js)
 * apply(m, by)    เขียนผลลง m.quantities → true · ถอดไม่ได้ (why ไม่ว่าง) = ไม่แตะรายการเดิม ตั้งว่าเก่า → false
 * hash(m)         เติม base_hash / design_hash ให้ tools/validate.py ตรวจว่าปริมาณตรงโมเดล (Promise)
 * todo(m)         → { wload: คานที่มีแต่น้ำหนักผนัง, wother: ผนังชนิดอื่นที่ไม่มีรายการ, top: พื้นสำเร็จรูปที่ยังไม่ระบุความหนาคอนกรีตทับหน้า, bars: ชิ้น คสล. ที่ยังไม่มีเหล็กเสริม (ไม่นับพื้นสำเร็จรูป), foot: จุดรองรับที่ยังไม่มีฐานราก, brace: ค้ำยัน คสล. ที่ไม่ได้ถอด }
 *
 * ผนัง (lib/buildwall.js): งานก่อ ฉาบ ทาสี ประตูหน้าต่าง เสาเอ็นทับหลังรอบช่องเปิด
 * ที่ถอด: ฐานราก (ขุด ทราย คอนกรีตหยาบ คอนกรีต ไม้แบบ เข็ม) เสา คาน พื้น เหล็กรูปพรรณ สีกันสนิม วัสดุมุงและครอบสัน (จั่ว เพิง)
 * แก้กติกาใน takeoff.py ต้องแก้ที่นี่ด้วย · เทส tools/test_buildtakeoff.js เทียบแถวต่อแถว
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./qcalc.js'), require('./rebartk.js'));
  else root.BuildTakeoff = factory(root.QCalc, root.RebarTk);
})(typeof self !== 'undefined' ? self : this, function (Q, R) {
  'use strict';
  const { r2, g, f2, rnd4, pySum, polyArea, liftOf, slabTaskOf, GROUP_ORDER, SRC } = R.kit, N = Q.n, LN = Q.line;
  const DEF = { cover: 0.025, lean_thk: 0.05, sand_thk: 0.05, sand_waste: 0.25, excav_waste: 0.30, excav_deep: 2.0, excav_deep_margin: 0.50, tie_wire_per_ton: 30.0, props_per_m_beam: 1.5, props_per_m2_slab: 1.5, steel_piece_len: 6.0, lintel_extra: 0.30,
    pipe_waste: 0.10, branch_conduit_waste: 0.15, branch_wire_waste: 0.15, misc_conduit_pct: 0.15, misc_wire_pct: 0.05, pipe_test: false, drain_run_depth: 0.30, cw_run_depth: 0.20 };
  const GROUPS = { '1.1.2': 'งานขุดดิน', '1.1.4': 'งานวัสดุรองฐานราก', '1.1.7': 'งานไม้แบบหล่อคอนกรีต', '1.1.12': 'งานคอนกรีต', '1.1.16': 'งานพื้นคอนกรีตสำเร็จรูป', '1.1.19': 'งานโครงหลังคา', '1.2.1': 'งานหลังคา', '1.2.3': 'งานผนัง', '1.2.4': 'งานฉาบปูน', '1.2.6': 'งานประตู-หน้าต่าง', '1.2.7': 'งานทาสี' };
  const COVER = { metal_sheet: 'เมทัลชีท', cpac_tile: 'กระเบื้องคอนกรีต', ceramic_tile: 'กระเบื้องเซรามิก', fibre_cement: 'กระเบื้องไฟเบอร์ซีเมนต์ลอนคู่', shingle: 'แผ่นชิงเกิ้ล', upvc: 'UPVC', polycarbonate: 'โพลีคาร์บอเนต' };
  const WALL = { brick_mon: 'ผนังก่ออิฐมอญครึ่งแผ่น', brick_mon_full: 'ผนังก่ออิฐมอญเต็มแผ่น', aac: 'ผนังก่ออิฐมวลเบา', block: 'ผนังก่อคอนกรีตบล็อก', block_07: 'ผนังก่อคอนกรีตบล็อก 7 ซม.', gypsum: 'ผนังเบายิปซัมบอร์ด' }, PATT = { vent_block: 'ผนังบล็อกช่องลม' }, MASON = new Set(['brick_mon', 'brick_mon_full', 'aac', 'block', 'block_07']);
  const LINTEL = 'เสาเอ็น-ทับหลัง: คิดเฉพาะรอบช่องเปิด (ทับหลัง+ธรณี ยาว w+2×0.30 และเสาเอ็น 2 ข้างสูง h) ยังไม่รวมเสาเอ็นกลางผนัง/ปลายผนัง';
  const FORM = 'ไม้แบบหล่อคอนกรีต', PROP = 'ไม้ค้ำยัน (ยูคาลิปตัส Ø3" ยาว 3 ม.)', d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), rcRect = s => (s || {}).kind === 'rc_rect';
  const FOOT = new Set(['spread', 'pile_cap']), BEAM = new Set(['beam', 'tie_beam']), STEEL = new Set(['steel', 'cold_formed']), RCM = new Set(['column', 'beam', 'tie_beam']);
  const geom = m => { const T = new Map((m.nodes || []).map(n => [n.id, [n.x, n.y, n.z]])); return x => [T.get(x.i), T.get(x.j)]; };

  function why(m) {
    const o = [], has = (k, t) => { if ((m[k] || []).length) o.push(t); }; const own = new Set((m.walls || []).filter(w => w.gen && w.on_member && !w.rise && !w.plaster_area && !w.paint_area && (WALL[w.kind] || w.kind === 'other')).map(w => w.id)); if ((m.walls || []).some(w => !own.has(w.id))) o.push('ผนังที่ไม่ได้สร้างในเว็บ'); if ((m.openings || []).some(x => !own.has(x.wall) || ((m.opening_types || {})[x.type] || {}).shape === 'arch')) o.push('ประตูหน้าต่างที่ไม่ได้สร้างในเว็บ'); has('finishes', 'งานผิว'); has('demolition', 'งานรื้อถอน'); if ((m.stairs || []).some(s => !s.gen)) o.push('บันไดที่ไม่ได้สร้างในเว็บ'); if (m.mep && Object.keys(m.mep).length) o.push('งานระบบ');
    if ((m.roofs || []).some(r => !['gable', 'shed', 'flat'].includes(r.form) || r.insulation || ['purlin', 'rafter'].some(k => r[k] && !(m.members || []).some(x => x.type === k)))) o.push('หลังคาที่ไม่ได้สร้างในเว็บ');
    if ((m.members || []).some(x => ['lintel', 'stiffener'].includes(x.type))) o.push('ทับหลังและเสาเอ็น'); if ((m.slabs || []).some(s => s.work || s.edge_thicken || s.lean)) o.push('พื้นแบบพิเศษ'); return o;
  }
  function todo(m) {
    const S = new Map((m.sections || []).map(s => [s.id, s])), D = m.design || {}, no = (k, id) => !Object.keys((((D[k] || {})[id]) || {}).rebar || {}).length, rc = (m.members || []).filter(x => rcRect(S.get(x.section)));
    return { wload: ((m.loads || {}).member_loads || []).filter(x => x.wall).length, wother: (m.walls || []).filter(w => w.kind === 'other').length, top: (m.slabs || []).filter(s => s.kind === 'precast' && s.topping === undefined).length, bars: rc.filter(x => RCM.has(x.type) && no('members', x.id)).length + (m.slabs || []).filter(s => s.kind !== 'precast' && no('slabs', s.id)).length + (m.supports || []).filter(s => FOOT.has(s.kind) && no('supports', s.id)).length, foot: (m.supports || []).filter(s => !FOOT.has(s.kind)).length, stair: (m.stairs || []).reduce((n, s) => n + s.flights.filter((f, k) => !((D.stairs || {})[s.flights.length > 1 ? `${s.id}#${k + 1}` : s.id] || {}).main_bar).length, 0), brace: rc.filter(x => !RCM.has(x.type)).length };
  }

  // ---- หลังคา: พิกัด [x, สูง, y] ลำดับจุดตาม tools/roofgeom.py (ขอบแรก = ชายคา)
  function planesOf(rf) {
    const xs = rf.outline.map(p => p[0]), ys = rf.outline.map(p => p[1]), x1 = Math.min(...xs), x2 = Math.max(...xs), a = Math.min(...ys), b = Math.max(...ys), y0 = rf.eave, t = Math.tan((rf.pitch || 0) * (Math.PI / 180)), L = x2 - x1, D = b - a;
    if (rf.form === 'flat') return [[[x1, y0, a], [x2, y0, a], [x2, y0, b], [x1, y0, b]]];
    if (rf.form === 'shed') {
      const low = rf.low || 'y1', h = y0 + (low[0] === 'y' ? D : L) * t;
      return [{ y1: [[x1, y0, a], [x2, y0, a], [x2, h, b], [x1, h, b]], y2: [[x2, y0, b], [x1, y0, b], [x1, h, a], [x2, h, a]], x1: [[x1, y0, b], [x1, y0, a], [x2, h, a], [x2, h, b]], x2: [[x2, y0, a], [x2, y0, b], [x1, h, b], [x1, h, a]] }[low]];
    }
    if ((rf.ridge || (L >= D ? 'X' : 'Y')) === 'X') { const h = D / 2, c = a + h, y = y0 + h * t; return [[[x1, y0, a], [x2, y0, a], [x2, y, c], [x1, y, c]], [[x2, y0, b], [x1, y0, b], [x1, y, c], [x2, y, c]]]; }
    const h = L / 2, c = x1 + h, y = y0 + h * t; return [[[x1, y0, b], [x1, y0, a], [c, y, a], [c, y, b]], [[x2, y0, a], [x2, y0, b], [c, y, b], [c, y, a]]];
  }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
  const area3 = P => { let s = [0, 0, 0]; P.forEach((p, i) => { const c = cross(p, P[(i + 1) % P.length]); s = [s[0] + c[0], s[1] + c[1], s[2] + c[2]]; }); return 0.5 * len(s); };
  function sheetLayout(P, sh) {   // = takeoff.py sheet_layout
    const n = cross(sub(P[1], P[0]), sub(P[2], P[0])), h = Math.hypot(n[0], n[1]), span = a => Math.max(...a) - Math.min(...a); let w, ln;
    if (h < 1e-9) [w, ln] = [span(P.map(p => p[0])), span(P.map(p => p[1]))].sort((x, y) => x - y);
    else { const u = [-n[1] / h, n[0] / h, 0], L = len(n), v = cross(n.map(c => c / L), u), on = k => span(P.map(p => p[0] * k[0] + p[1] * k[1] + p[2] * k[2])); w = on(u); ln = on(v); }
    return [Math.ceil(w / sh.cover - 1e-6), ln, Math.max(1, Math.ceil(ln / sh.max_len - 1e-6))];
  }
  function perimTx(sec) {   // = takeoff.py _steel_perim (นิพจน์รอบรูปสำหรับทาสี)
    const sh = sec.shape, d = sec.dims || {}, head0 = String(sec.name || '').split(' ')[0], pair = /^\s*2\s*C\s*-?/.exec(head0), head = pair ? head0.slice(pair[0].length) : head0, v = (head.match(/[\d.]+/g) || []).map(x => N(+x / 1000, 6)), k = v.length;
    if (pair && k >= 2) return `2 × (${v[0]} + 2 × ${v[1]})`; if (sh === 'lipped_C' && k >= 3) return `2 × (${v[0]} + 2 × ${v[1]} + 2 × ${v[2]})`; if (sh === 'C' && k >= 2) return `2 × (${v[0]} + 2 × ${v[1]})`;
    if ((sh === 'H' || sh === 'I') && k >= 2) return `(2 × ${v[0]} + 4 × ${v[1]})`; if ((sh === 'box' || sh === 'angle') && k >= 2) return `2 × (${v[0]} + ${v[1]})`; if (sh === 'pipe' && k) return `π × ${v[0]}`; if (d.h && d.b) return `2 × (${N(d.h, 6)} + ${N(d.b, 6)})`; return null;
  }
  const inPoly = (p, P) => { let c = false; P.forEach(([x1, y1], i) => { const [x2, y2] = P[(i + 1) % P.length]; if ((y1 > p[1]) !== (y2 > p[1]) && p[0] < (x2 - x1) * (p[1] - y1) / (y2 - y1) + x1) c = !c; }); return c; };
  const onPoly = (p, P) => inPoly(p, P) || P.some((a, i) => { const b = P[(i + 1) % P.length], L = d2(a, b); if (L < 1e-9) return false; const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L); return t >= -1e-9 && t <= 1 + 1e-9 && Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / L <= 0.02; });

  function compute(m) {
    const st = Object.assign({}, DEF, (m.quantities || {}).settings || {}), S = new Map((m.sections || []).map(s => [s.id, s])), M = new Map((m.materials || []).map(x => [x.id, x])), nodes = Object.fromEntries((m.nodes || []).map(n => [n.id, n])), levels = new Map((m.levels || []).map(l => [l.name, l.z])), GL = levels.has('GL') ? levels.get('GL') : 0;
    const G = geom(m), D = m.design || {}, rebarOf = (k, id) => (((D[k] || {})[id]) || {}).rebar || {}, items = new Map(), notes = [], note = t => { if (!notes.includes(t)) notes.push(t); }, lift = x => liftOf(m, x, nodes, levels), members = m.members || [];
    function add(code, key, name, unit, qty, src, task, calc, o = {}) {
      let it = items.get(code + '|' + key); if (!it) { items.set(code + '|' + key, it = { key, code, name, unit, net: 0, waste: o.waste || 0, count: !!o.count, from: [], task, note: o.note, parts: new Map(), by: new Map(), calc: {} }); if (key.startsWith('conc_')) { const c = M.get(key.slice(5)); if (c && c.fc) it.spec = { t: 'conc', fc: c.fc, specimen: c.specimen || 'cube' }; } }
      it.net += qty; if (!it.by.has(src)) it.from.push(src); it.by.set(src, (it.by.get(src) || 0) + qty); if (calc) (it.calc[src] = it.calc[src] || []).push(...[].concat(calc)); if (!it.parts.has(task)) it.parts.set(task, { q: 0, from: [] }); const p = it.parts.get(task); p.q += qty; if (!p.from.includes(src)) p.from.push(src); return it;
    }
    const concrete = (mat, qty, src, task, calc) => { const c = M.get(mat) || {}; add('1.1.12', `conc_${mat}`, c.fc ? `คอนกรีตโครงสร้าง f'c ${g(c.fc)} ksc (${c.specimen === 'cylinder' ? 'ทรงกระบอก' : 'ลูกบาศก์'})` : 'คอนกรีตโครงสร้าง', 'ลบ.ม.', qty, src, task, calc); };
    const form = (qty, src, task, tx) => add('1.1.7', 'formwork', FORM, 'ตร.ม.', qty, src, task, LN('', tx, qty, 'ตร.ม.')), props = (qty, src, task, tx) => add('1.1.7', 'props', PROP, 'ต้น', qty, src, task, LN('', tx, qty, 'ต้น'), { count: true });

    // ฐานราก
    const cols = members.filter(x => x.type === 'column'), at = new Map(), ck = (x, y) => x.toFixed(3) + '|' + y.toFixed(3); cols.forEach(c => { const p = G(c)[0], k = ck(p[0], p[1]); if (!at.has(k)) at.set(k, []); at.get(k).push(c); });
    let back = 0, dflt = false;
    for (const f of m.supports || []) {
      if (!FOOT.has(f.kind)) continue; const { b, d, h, id } = f, sand = f.sand === undefined ? st.sand_thk : f.sand, lean = f.lean === undefined ? st.lean_thk : f.lean, deep = GL - f.bottom, T = 'footing'; if (f.sand === undefined || f.lean === undefined) dflt = true;
      if (deep <= 0) { note(`ฐานราก ${id}: ท้องฐานรากอยู่สูงกว่า GL ไม่คิดงานขุด`); continue; } let all;
      if (deep <= st.excav_deep) { const v = b * d * deep; all = v * (1 + st.excav_waste); add('1.1.2', 'excav', 'งานขุดดินฐานรากและถมคืน (ลึกไม่เกิน 2.00 ม.)', 'ลบ.ม.', v, id, T, LN('', `กว้าง ${N(b)} × ยาว ${N(d)} × ลึก ${N(deep)}`, v, 'ลบ.ม.'), { waste: st.excav_waste, note: 'ว480 ข้อ 1.3 ขุดหลุมแล้วถมกลับ รวมถมคืนในรายการเดียว' }); }
      else { const g0 = st.excav_deep_margin, z = deep + sand + lean, v = all = (b + 2 * g0) * (d + 2 * g0) * z; add('1.1.2', 'excav_deep', 'งานขุดดินฐานรากและถมคืน (ลึกเกิน 2.00 ม.)', 'ลบ.ม.', v, id, T, LN('', `(กว้าง ${N(b)} + 2 × ${N(g0)}) × (ยาว ${N(d)} + 2 × ${N(g0)}) × ลึกรวมชั้นรอง ${N(z)}`, v, 'ลบ.ม.')); note(`ฐานราก ${id} ขุดลึก ${f2(deep)} ม. เกิน 2 ม. — พิจารณาค่าใช้จ่ายพิเศษระบบป้องกันดินพัง (ปร.3)`); }
      const n = nodes[f.node], V = b * d * h; let pier = 0; if (n) for (const c of at.get(ck(n.x, n.y)) || []) { const [p, q] = G(c), lo = Math.min(p[2], q[2]), hi = Math.min(Math.max(p[2], q[2]), GL), s = S.get(c.section); if (hi > lo) pier += s.b * s.h * (hi - lo); } back += Math.max(all - V - pier, 0);
      const flat = t => `${N(b)} × ${N(d)} × หนา ${N(t)}`; add('1.1.4', 'sand_base', 'ทรายรองใต้ฐานราก (บดอัดแรงคน)', 'ลบ.ม.', b * d * sand, id, T, LN('', flat(sand), b * d * sand, 'ลบ.ม.'), { waste: st.sand_waste }); add('1.1.12', 'lean_conc', 'คอนกรีตหยาบรองใต้ฐานราก (1:3:5)', 'ลบ.ม.', b * d * lean, id, T, LN('', flat(lean), b * d * lean, 'ลบ.ม.'));
      concrete(f.material, V, id, T, LN('', flat(h), V, 'ลบ.ม.')); form(2 * (b + d) * h, id, T, `รอบรูป 2 × (${N(b)} + ${N(d)}) × หนา ${N(h)}`); if (!Object.keys(rebarOf('supports', id)).length) note(`ฐานราก ${id}: ยังไม่มีเหล็กเสริมใน design — ไม่ได้คิดเหล็ก`);
    }
    if (!(m.supports || []).length) note('ไม่มีฐานราก (supports) ในโมเดล'); else if (back) note(`ปริมาณถมคืน (ข้อมูล) ${f2(back)} ลบ.ม. — ไม่แยกรายการ เพราะค่าแรง ว480 ข้อ 1.3 รวมขุดและถมกลับแล้ว`);
    if (dflt) note(`ทรายรอง ${g(st.sand_thk * 100)} ซม. และคอนกรีตหยาบ ${g(st.lean_thk * 100)} ซม. ใต้ฐานราก เป็นค่าตั้งต้น (ฐานรากที่แบบไม่ระบุ)`);

    // เสา
    for (const x of cols) { const s = S.get(x.section); if (!rcRect(s)) continue; const [p, q] = G(x), H = Math.abs(q[2] - p[2]), { b, h } = s, v = b * h * H; concrete(x.material, v, x.id, lift(x), LN('', `${N(b)} × ${N(h)} × สูง ${N(H)}`, v, 'ลบ.ม.')); form(2 * (b + h) * H, x.id, lift(x), `2 × (${N(b)} + ${N(h)}) × สูง ${N(H)}`); if (!Object.keys(rebarOf('members', x.id)).length) note(`เสา ${x.id}: ยังไม่มีเหล็กเสริม`); }
    // คาน: ช่วงสุทธิระหว่างหน้าเสา หักพื้นที่หล่อทับ
    const half = (p, u) => Math.max(0, ...(at.get(ck(p[0], p[1])) || []).map(c => S.get(c.section)).filter(rcRect).map(s => Math.abs(u[0]) * s.b / 2 + Math.abs(u[1]) * s.h / 2));
    for (const x of members) {
      const s = S.get(x.section); if (!BEAM.has(x.type) || !rcRect(s)) continue; const [p, q] = G(x), Lc = d3(p, q); if (Lc < 1e-6) continue; const u = [(q[0] - p[0]) / Lc, (q[1] - p[1]) / Lc], Ln = Math.max(Lc - half(p, u) - half(q, u), 0), { b, h } = s, top = Math.max(p[2], q[2]), mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const sl = (m.slabs || []).find(z => (z.kind === 'cast' || z.kind === 'ground') && Math.abs(z.top - top) <= 0.02 && onPoly(mid, z.polygon)), hc = h - (sl ? sl.t : 0), he = sl ? `(${N(h)} − พื้น ${N(sl.t)})` : N(h), T = lift(x), v = b * hc * Ln;
      concrete(x.material, v, x.id, T, LN('', `${N(b)} × ${he} × ยาวสุทธิ ${N(Ln)}`, v, 'ลบ.ม.', `ศูนย์–ศูนย์ ${N(Lc)}` + (Lc - Ln > 1e-6 ? ' หักครึ่งเสา' : ''))); form((2 * hc + b) * Ln, x.id, T, `(ข้าง 2 × ${he} + ท้อง ${N(b)}) × ยาวสุทธิ ${N(Ln)}`);
      if (x.type === 'beam') props(st.props_per_m_beam * Ln, x.id, T, `${N(st.props_per_m_beam)} ต้น/ม. × ยาวสุทธิ ${N(Ln)}`); if (!Object.keys(rebarOf('members', x.id)).length) note(`คาน ${x.id}: ยังไม่มีเหล็กเสริม`);
    }
    note('เหล็กยืนคานวัดศูนย์ถึงศูนย์ ไม่รวมระยะทาบและงอขอ; ปลอกวัดเส้นรอบรูป 2(b+h) − 8×ระยะหุ้ม ไม่รวมขอ');
    // พื้น
    for (const s of m.slabs || []) {
      const P = s.polygon, A = polyArea(P), pe = Q.poly(P), ae = Q.par(...pe), T = slabTaskOf(m, s), per = pySum(P.map((p, i) => d2(p, P[(i + 1) % P.length]))), area = LN('', pe[0], A, 'ตร.ม.');
      if (s.kind === 'precast') { const tp = s.topping === undefined ? s.t : s.topping; add('1.1.16', 'precast_slab', 'พื้นคอนกรีตสำเร็จรูป', 'ตร.ม.', A, s.id, T, area); add('1.1.16', 'topping', `คอนกรีตทับหน้าพื้นสำเร็จรูป หนา ${g(tp * 100)} ซม.`, 'ตร.ม.', A, s.id, T, area); }
      else {
        concrete(s.material, A * s.t, s.id, T, LN('', `${ae} × หนา ${N(s.t)}`, A * s.t, 'ลบ.ม.'));
        if (s.kind === 'cast') { form(A + per * s.t, s.id, T, `ท้องพื้น ${pe[0]} + ขอบ ${Q.perim(P)} × ${N(s.t)}`); props(st.props_per_m2_slab * A, s.id, T, `${N(st.props_per_m2_slab)} ต้น/ตร.ม. × ${ae}`); }
        else { const z = s.sand === undefined ? st.sand_thk : s.sand; if (z > 0) add('1.1.4', 'sand_slab', 'ทรายรองพื้นวางบนดิน (บดอัดแรงคน)', 'ลบ.ม.', A * z, s.id, T, LN('', `${ae} × หนา ${N(z)}`, A * z, 'ลบ.ม.'), { waste: st.sand_waste }); }
      }
      const rb = rebarOf('slabs', s.id); if (!rb.mesh && !rb.mesh_xy && !rb.wire_mesh && !rb.extra_bars) note(`พื้น ${s.id}: ยังไม่มีเหล็กเสริม`);
    }
    // ผนัง: ก่อ ฉาบ ทาสี · หักเสาที่อยู่บนแนวผนังและช่องเปิด
    const OT = m.opening_types || {}, opW = new Map(); for (const o of m.openings || []) { if (!opW.has(o.wall)) opW.set(o.wall, []); opW.get(o.wall).push(o); }
    const wallT = {};   // หนาไม่เท่ากัน = คนละแถว ความหนาแรกใช้ key เดิม (ตรง takeoff.py)
    for (const w of m.walls || []) {
      const [a, b] = w.path, L = d2(a, b), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], H = w.top - w.bottom, O = (opW.get(w.id) || []).filter(o => OT[o.type]); let ded = 0;
      for (const cs of at.values()) {
        const p = G(cs[0])[0], x = +p[0].toFixed(3), y = +p[1].toFixed(3), t = (x - a[0]) * u[0] + (y - a[1]) * u[1], off = Math.abs((x - a[0]) * u[1] - (y - a[1]) * u[0]); if (off > w.t / 2 + 0.15 || t < -1e-6 || t > L + 1e-6) continue;
        if (!cs.some(c => { const [i, j] = G(c); return Math.min(i[2], j[2]) < w.top && Math.max(i[2], j[2]) > w.bottom; })) continue; const hf = half([x, y], u); ded += hf * (t < hf + 1e-6 || t > L - hf - 1e-6 ? 1 : 2);
      }
      const gross = Math.max(L - ded, 0) * H, opens = O.reduce((s, o) => s + OT[o.type].w * OT[o.type].h, 0), net = Math.max(gross - opens, 0), ope = O.map(o => ` − ช่องเปิด ${N(OT[o.type].w)} × ${N(OT[o.type].h)}`).join(''), nete = L > ded && gross > opens ? `${ded ? `(ยาว ${N(L)} − หักเสา ${N(ded)})` : `ยาว ${N(L)}`} × สูง ${N(H)}${ope}` : '0', netp = ope ? `(${nete})` : nete; if (w.kind === 'other') continue;
      const pt = (w.look || {}).pattern, [wk0, wn] = PATT[pt] ? [`wall_${pt}`, PATT[pt]] : [`wall_${w.kind}`, WALL[w.kind]], one = LN('', nete, net, 'ตร.ม.'), many = n => LN('', `${netp} × ${n} ด้าน`, net * n, 'ตร.ม.'); if (!(wk0 in wallT)) wallT[wk0] = w.t; const wk = !w.kind.startsWith('brick_mon') && Math.abs(wallT[wk0] - w.t) > 1e-6 ? `${wk0}_t${g(w.t * 100)}` : wk0; add('1.2.3', wk, `${wn} หนา ${g(w.t * 100)} ซม.`, 'ตร.ม.', net, w.id, 'wall', one);
      const sides = w.finish_sides === undefined ? 2 : w.finish_sides, ext = w.exterior && sides >= 1 ? 1 : 0, pk = w.kind === 'aac' ? 'aac' : 'brick', aac = pk === 'aac' ? ' (อิฐมวลเบา)' : '', pl = (sd, nm, q, c) => { add('1.2.4', `plaster_${sd}_${pk}`, `ฉาบปูนเรียบผนัง${nm}${aac}`, 'ตร.ม.', q, w.id, 'plaster', c).spec = { t: 'plaster', side: sd, wall: w.kind }; };
      if (w.plaster && sides) { if (sides - ext) pl('int', 'ภายใน', net * (sides - ext), many(sides - ext)); if (ext) pl('ext', 'ภายนอก', net, one); }
      if (w.paint && sides) { if (w.exterior) add('1.2.7', 'paint_ext', 'ทาสีน้ำอะคริลิกภายนอก', 'ตร.ม.', net, w.id, 'paint', one); if (w.exterior ? sides === 2 : true) add('1.2.7', 'paint_int', 'ทาสีน้ำอะคริลิกภายใน', 'ตร.ม.', w.exterior ? net : net * sides, w.id, 'paint', w.exterior ? one : many(sides)); }
      for (const o of O) { const t = OT[o.type], ex = st.lintel_extra, two = (t.sill || 0) > 0; if (!MASON.has(w.kind)) continue; const run = (t.w + 2 * ex) * (two ? 2 : 1) + 2 * t.h, it = add('1.2.3', 'lintel', 'เสาเอ็น-ทับหลัง คสล. รอบช่องเปิด', 'ม.', run, o.id, 'wall', LN('', `ทับหลัง${two ? 'และธรณี 2 ×' : ''} (${N(t.w)} + 2 × ${N(ex)}) + เสาเอ็น 2 × ${N(t.h)}`, run, 'ม.')); if (!it.spec) it.spec = { t: 'lintel', wall: w.kind, wt: w.t }; }
    }
    for (const o of m.openings || []) { const t = OT[o.type]; if (t && t.kind !== 'opening') add('1.2.6', `open_${o.type}`, `${t.desc === undefined ? o.type : t.desc} (${o.type} ${g(t.w)}×${g(t.h)} ม.)`, 'ชุด', 1, o.id, 'opening', null, { count: true }).spec = { t: 'opening', kind: t.kind || '', w: t.w, h: t.h, desc: t.desc || '' }; }
    const out = []; for (const it of items.values()) out.push(row(it)); roofs(out); if ((m.walls || []).length) note(LINTEL);
    const idx = r => { const i = GROUP_ORDER.indexOf(r.group_code); return i < 0 ? 99 : i; }; out.sort((a, b) => idx(a) - idx(b)); return { items: out, notes, settings: st };

    function row(it) {
      const q = it.net * (1 + it.waste), qty = it.count ? (Math.abs(q - Math.round(q)) < 1e-6 ? Math.round(q) : Math.ceil(q - 1e-9)) : r2(q), r = { key: it.key, group_code: it.code, group: GROUPS[it.code], name: it.name, unit: it.unit, qty, qty_net: r2(it.net), waste: it.waste, waste_included: !!it.waste, from: it.from, task: it.task, status: 'computed', src: SRC };
      if (it.note) r.note = it.note; r.by_src = Object.fromEntries([...it.by].filter(([, v]) => v).map(([k, v]) => [k, rnd4(v)])); if (Object.keys(it.calc).length) r.calc = it.calc; if (it.sum) r.calc_sum = it.sum; if (it.spec) r.spec = it.spec; if (it.pieces !== undefined) r.pieces = undefined;
      const parts = [...it.parts].sort((a, b) => b[1].q - a[1].q), tot = parts.reduce((a, [, v]) => a + v.q, 0); if (tot > 0) { r.by_task = Object.fromEntries(parts.map(([k, v]) => [k, { share: rnd4(v.q / tot), from: v.from }])); r.task = parts[0][0]; } delete r.pieces; return r;
    }
    // เหล็กรูปพรรณ สีกันสนิม และวัสดุมุง
    function roofs(rows) {
      const len0 = new Map(); for (const x of members) { if (!STEEL.has((S.get(x.section) || {}).kind)) continue; const [p, q] = G(x), L = d3(p, q); if (!len0.has(x.section)) len0.set(x.section, new Map()); len0.get(x.section).set(x.id, L); }
      const own = new Map(), R0 = (key, name, unit, qty, src, calc, o) => { let it = own.get(key); if (!it) own.set(key, it = Object.assign({ key, code: '1.2.1', name, unit, net: 0, waste: 0, from: [], task: 'roof_cover', parts: new Map([['roof_cover', { q: 0, from: [] }]]), by: new Map(), calc: {} }, o)); it.net += qty; it.from.push(src); it.by.set(src, qty); it.calc[src] = [].concat(calc); const p = it.parts.get('roof_cover'); p.q += qty; p.from.push(src); return it; };
      for (const rf of m.roofs || []) {
        const P = planesOf(rf), A = P.reduce((a, p) => a + area3(p), 0), cs = String(rf.cover_spec || '').trim();
        const lines = P.map((p, i) => { const a = area3(p), F = p.map(q => [q[0], q[2]]), h = polyArea(F), k = h > 1e-9 ? a / h : 0, [e, c] = Q.poly(F), lb = P.length > 1 ? `ระนาบ ${i + 1}` : ''; return !k ? LN(lb, N(a), a, 'ตร.ม.') : Math.abs(k - 1) < 1e-9 ? LN(lb, e, a, 'ตร.ม.') : LN(lb, `${Q.par(e, c)} × ตัวคูณความลาด ${N(k, 6)}`, a, 'ตร.ม.', `ลาด ${N(Math.acos(Math.min(1, 1 / k)) * 180 / Math.PI, 2)}°`); });
        const it = R0(`cover_${rf.cover}` + (cs ? `_${cs}` : ''), cs || `วัสดุมุงหลังคา ${COVER[rf.cover] || rf.cover}`, 'ตร.ม.', A, rf.id, lines, { waste: 0.03 }); it.note = it.note || 'พื้นที่ตามแนวลาด; ถ้าคิดเป็นแผ่นให้แปลงตามคู่มือผู้ผลิตแล้วเผื่อ 3%/5%'; it.spec = { t: 'cover', cover: rf.cover, form: rf.form }; if (cs) it.spec.desc = cs;
        if (rf.cover === 'metal_sheet') { const sh = Object.assign({ cover: 0.76, max_len: 15 }, rf.sheet || {}), y = P.map(p => sheetLayout(p, sh)); it.spec.sheet = { cover: sh.cover, max_len: sh.max_len, n: y.reduce((a, l) => a + l[0], 0), len: +f2(Math.max(...y.map(l => l[1]))), rows: Math.max(...y.map(l => l[2])) };
          it.note = `พื้นที่ตามแนวลาด · แผ่นลอนหน้ากว้างปิดจริง ${f2(sh.cover)} ม. (ซ้อนทับ 1 ลอน) วางยาวตามแนวลาด: ` + y.map(l => `${l[0]} แผ่น × ${f2(l[1] / l[2])} ม.` + (l[2] > 1 ? ` × ${l[2]} ช่วง (ยาวเกิน ${sh.max_len.toFixed(0)} ม. ต่อทาบ)` : '')).join(' + '); }
        if (P.length === 2 && rf.pitch > 0) { const L = len(sub(P[0][2], P[0][3])); R0('ridge_cap', 'ครอบสันหลังคา', 'ม.', L, rf.id, LN('', `ยาวรวมตามแนว ${N(L)}`, L, 'ม.'), { waste: 0.03 }).spec = { t: 'ridge', cover: rf.cover }; }
        note(`หลังคา ${rf.id}: พื้นที่ตามแนวลาด ${f2(A)} ตร.ม. (ข้อมูล ไม่คิดเงิน)`);
      }
      const pl = st.steel_piece_len, frame = (key, name, unit, qty, from, by, calc, o) => row(Object.assign({ key, code: '1.1.19', name, unit, net: qty, waste: 0, from, task: 'roof_frame', parts: new Map([['roof_frame', { q: qty, from }]]), by, calc }, o)); let paint = 0; const src = [], pb = new Map(), pc = {}, unk = [];
      for (const [sid, mem] of len0) {
        const s = S.get(sid), L = [...mem.values()].reduce((a, v) => a + v, 0), w = 0.03, n = Math.ceil(+(L * (1 + w) / pl).toFixed(6)), kg = n * pl * s.kg_m, ids = [...mem.keys()], by = new Map(ids.map(k => [k, mem.get(k) * s.kg_m]));
        rows.push(frame(`steel_${sid}`, `เหล็กรูปพรรณ ${s.name || sid} (${g(s.kg_m)} กก./ม.)`, 'กก.', kg, ids, by, Object.fromEntries(ids.map(k => [k, [LN('', `${N(s.kg_m)} กก./ม. × ยาว ${N(mem.get(k))}`, by.get(k), 'กก.')]])), { note: `ยาวรวม ${f2(L)} ม. เผื่อ ${g(w * 100)}% = ${n} ท่อน × ${g(pl)} ม.`, sum: [LN('ปัดเป็นท่อนเต็ม', `ปัดขึ้น(ยาวรวม ${N(L)} × ${N(1 + w)} / ท่อนละ ${N(pl)}) × ${N(pl)} × ${N(s.kg_m)} กก./ม.`, kg, 'กก.', `เผื่อ ${g(w * 100)}% = ${n} ท่อน`)] }));
        const tx = perimTx(s); if (tx === null) { unk.push(sid); continue; } const per = Q.value(tx); paint += per * L; src.push(...ids); for (const k of ids) { pb.set(k, (pb.get(k) || 0) + per * mem.get(k)); (pc[k] = pc[k] || []).push(LN('', `รอบรูป ${tx} × ยาว ${N(mem.get(k))}`, per * mem.get(k), 'ตร.ม.')); }
      }
      if (paint) rows.push(frame('paint_rust', (((m.steel_paint || {}).spec) || '').trim() || 'ทาสีกันสนิมโครงเหล็ก', 'ตร.ม.', paint, src, pb, pc, { note: 'เส้นรอบรูปหน้าตัด × ความยาวจริง; เหล็กรีดเย็นนับผิว 2 ด้าน' })); if (unk.length) note('ทาสีกันสนิม: ยังไม่รู้เส้นรอบรูปหน้าตัด ' + unk.join(', '));
      own.forEach(it => rows.push(row(it)));
    }
  }
  function apply(m, by) {
    const old = m.quantities; if (why(m).length) { if (old) old.stale = true; return false; }
    const r = compute(m); m.quantities = { stale: false, generated_by: by || 'web', settings: r.settings, notes: r.notes, items: r.items, routes: [] }; R.apply(m, by); return true;
  }
  const BASE = ['grids', 'levels', 'materials', 'sections', 'nodes', 'members', 'supports', 'slabs', 'walls', 'opening_types', 'openings', 'roofs', 'stairs', 'finishes', 'mep', 'demolition'];
  async function hash(m) { const q = m.quantities; if (!q) return; const b = {}; BASE.forEach(k => { b[k] = m[k] === undefined ? null : m[k]; }); const h = await R.sha16(R.pyJson(b)), d = await R.designHash(m); if (m.quantities === q) { q.base_hash = h; q.design_hash = d; } }
  return { why, todo, compute, apply, hash };
});

/*! qsheet.js — รายการคำนวณปริมาณงาน (ก้อน 2): จัดกลุ่มสูตรรายชิ้น (items[].calc) ตามชื่อในแบบ → บรรทัดที่คำนวณซ้ำได้ + สูตร Excel จริง
 *  ใช้ทั้งหน้าในเว็บ (boq/app.js) และชีต "รายการคำนวณปริมาณงาน" ในไฟล์ ปร. (addSheet · ไม่แก้ formxlsx.js ที่ใช้ร่วมกับ Cost Hub)
 *  การจัดกลุ่ม (Earth ตกลง 22 ธ.ค. 2569): คาน/เสา/ฐานราก/เหล็กรูปพรรณตามชื่อ (mark) · ผนังและผิวผนังตามรหัสผนัง · พื้น ฝ้าตามห้อง
 *    เสาเอ็น/ทับหลังตามชนิดและความยาว · ท่อ/สายไฟแยกแนวท่อ/วงจร · งานนับชิ้น (ชุด จุด ตัว งาน) ไม่ใส่หน้าสูตร
 *  ในกลุ่ม: บรรทัดที่ต่างกันแค่ตัวเลขเดียว (เช่น ความยาว) รวมเป็น ตัวร่วม × (ก + ข + …) — ตรวจด้วยการคำนวณซ้ำทุกครั้ง ไม่ตรง = แยกบรรทัด
 *  ต้องมี QCalc (lib/qcalc.js)
 */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./qcalc.js') : root.QCalc);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.QSheet = api;
})(typeof self !== 'undefined' ? self : this, function (Q) {
  'use strict';
  const NUM = /\d+(?:\.\d+)?/g;
  const TYPE_TH = { column: 'เสา', tie_beam: 'คานคอดิน', beam: 'คาน', steel_column: 'ดั้งเหล็ก', truss_chord: 'โครง TRUSS', truss_web: 'โครง TRUSS',
    steel_beam: 'อะเสเหล็ก', rafter: 'จันทันเหล็ก', purlin: 'แปเหล็กกล่อง', lintel: 'ทับหลัง', stiffener: 'เสาเอ็น' };
  const STEEL = ['steel_column', 'truss_chord', 'truss_web', 'steel_beam', 'rafter', 'purlin'];
  const close = (a, b) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));
  const natCmp = (a, b) => String(a).localeCompare(String(b), 'th', { numeric: true });
  const dim = v => Q.fix(v, 2);

  // ---------------------------------------------------------------- ชื่อกลุ่มของแต่ละชิ้น (ชื่อตามแบบ — ตารางชื่อเสนอ Earth 22 ธ.ค. 2569)
  /** {id: {g: คีย์กลุ่ม, name: ชื่อที่แสดง, mode: 'factor' | 'count', ord}} */
  /*  mep = true: ท่อ/ท่อร้อยสายทับรหัสชิ้นอาคารที่ซ้ำกัน (ท12 ท่อน้ำทิ้ง W-F1 กับผนัง W-F1) — แถวงานระบบใช้ชุดนี้ แถวอื่นใช้ชุดปกติ (ชิ้นอาคารก่อน) */
  function groupsOf(m, mep) {
    const out = {}, nd = {}, secs = {};
    (m.nodes || []).forEach(n => { nd[n.id] = n; });
    (m.sections || []).forEach(s => { secs[s.id] = s; });
    const ms = m.members || [], set = (id, g, name, mode, ord) => { out[id] = { g, name, mode: mode || 'factor', ord: ord || 0 }; };
    // เสา: ชื่อตามกองเสาที่ตำแหน่งเดียวกัน (mark ที่มีเลข เช่น 'C1(ตอม่อ)' → C1) — เหมือน tools/drawing/structural/common.py col_marks ข้อ 2
    const xy = x => { const n = nd[x.i] || {}; return `${Q.fix(n.x || 0, 3)},${Q.fix(n.y || 0, 3)}`; }, colName = {};
    ms.forEach(x => { if (x.type !== 'column') return; const r = /^([A-Z]+\d+)/.exec(x.mark || ''); if (r && !colName[xy(x)]) colName[xy(x)] = r[1]; });
    const nums = ms.filter(x => STEEL.includes(x.type) && /^\d+$/.test(x.mark || '')).map(x => +x.mark), nxt = String(nums.length ? Math.max(...nums) + 1 : 1);
    ms.forEach(x => {
      const t = x.type, mk = x.mark || '', sc = secs[x.section] || {};
      if (t === 'column') {
        const nm = colName[xy(x)] || mk || x.id, ped = /ตอม่อ/.test(mk);
        set(x.id, 'C:' + nm + (ped ? ':p' : ''), `${nm} ${ped ? 'ตอม่อ' : 'เสา'}`, 'factor', 2);
      } else if (t === 'tie_beam' || t === 'beam') set(x.id, 'B:' + (mk || x.id), `${mk || x.id} ${TYPE_TH[t]}`, 'factor', 3);
      else if (t === 'lintel' || t === 'stiffener') {
        const kind = mk && /[\u0E00-\u0E7F]/.test(mk) ? mk : TYPE_TH[t], sz = sc.b && sc.h ? ` ${dim(sc.b)}×${dim(sc.h)}` : '';
        set(x.id, 'L:' + kind + sz, kind + sz, 'count', 6);
      } else if (STEEL.includes(t)) { const k = mk || (t === 'purlin' ? nxt : x.id); set(x.id, 'T:' + k, `${k} ${TYPE_TH[t]}`, 'factor', 7); }
      else set(x.id, 'M:' + (mk || x.id), mk || x.id, 'factor', 9);
    });
    (m.supports || []).forEach(s => set(s.id, 'F:' + (s.mark || s.id), `${s.mark || s.id} ฐานราก`, 'factor', 1));
    (m.slabs || []).forEach(s => set(s.id, 'S:' + s.id, `${s.mark || 'พื้น'} ${s.use || s.id}`, 'factor', 4));
    (m.walls || []).forEach(w => set(w.id, 'W:' + w.id, `ผนัง ${w.id}`, 'factor', 5));
    const mem = {}; ms.forEach(x => { mem[x.id] = x; });
    (m.finishes || []).forEach(f => {
      if (f.wall && out[f.wall]) set(f.id, out[f.wall].g, out[f.wall].name, 'factor', 5);
      else if (f.member && out[f.member]) { const o = out[f.member]; set(f.id, o.g, o.name, o.mode, o.ord); }
      else if (f.room && f.kind !== 'counter') set(f.id, 'R:' + f.room, f.room, 'factor', 8);
      else set(f.id, 'X:' + f.id, f.id, 'factor', 9);
    });
    const mp = m.mep || {}, el = mp.electrical || {}, setM = (id, ...a) => { if (mep || !out[id]) set(id, ...a); };
    ((mp.plumbing || {}).pipes || []).forEach(p => setM(p.id, 'P:' + p.id, `ท่อ ${p.id}`, 'factor', 10));
    (el.conduits || []).forEach(c => setM(c.id, 'E:' + (c.circuit || c.id), c.circuit ? `วงจร ${c.circuit}` : c.id, 'factor', 11));
    return out;
  }

  // ---------------------------------------------------------------- รวมบรรทัดในกลุ่ม
  const skel = e => e.replace(NUM, '#'), nums = e => e.match(NUM) || [];
  function put(e, ns) { let i = 0; return e.replace(NUM, () => ns[i++]); }
  /** บรรทัดเดียวกันซ้ำ k ชิ้น → "k ชิ้น × นิพจน์" (วงเล็บเมื่อจำเป็น) */
  function times(k, expr, v) {
    if (k === 1) return expr;
    const a = `${k} ชิ้น × ${expr}`; try { if (close(Q.value(a), k * v)) return a; } catch (e) { /* */ }
    return `${k} ชิ้น × (${expr})`;
  }
  /** รายการ [{expr, v, id}] โครงเดียวกัน → [{expr, v, ids}] */
  function merge(es, mode) {
    if (es.length === 1) return [{ expr: es[0].expr, v: es[0].v, ids: [es[0].id] }];
    const N = es.map(e => nums(e.expr)), D = N[0].map((_, i) => i).filter(i => N.some(n => n[i] !== N[0][i]));
    const dedupe = list => {
      const out = [], at = {};
      list.forEach(e => { if (at[e.expr] === undefined) { at[e.expr] = out.length; out.push({ expr: e.expr, v: e.v, k: 0, ids: [] }); } const o = out[at[e.expr]]; o.k++; o.ids.push(e.id); });
      return out.map(o => ({ expr: times(o.k, o.expr, o.v), v: o.k * o.v, ids: o.ids }));
    };
    if (!D.length || mode === 'count') return dedupe(es);
    let p = D[0];
    if (D.length > 1) {   // เลือกตำแหน่งที่ค่าหลากที่สุด แล้วแบ่งกลุ่มย่อยตามตำแหน่งอื่น
      p = D.reduce((b, i) => new Set(N.map(n => n[i])).size > new Set(N.map(n => n[b])).size ? i : b, D[0]);
      const sub = {}, ord = [];
      es.forEach((e, j) => { const k = N[j].filter((_, i) => i !== p).join('|'); if (!sub[k]) { sub[k] = []; ord.push(k); } sub[k].push(e); });
      if (ord.length > 1) return [].concat(...ord.map(k => merge(sub[k], mode)));
    }
    const ns = N[0].slice(); ns[p] = '(' + N.map(n => n[p]).join(' + ') + ')';
    const expr = put(es[0].expr, ns), v = es.reduce((a, e) => a + e.v, 0);
    try { if (close(Q.value(expr), v)) return [{ expr, v, ids: es.map(e => e.id) }]; } catch (e) { /* */ }
    return dedupe(es);
  }
  /** บรรทัดของชิ้นในกลุ่ม → บรรทัดรวม: [{label, expr, v, unit, ids, sum?}] (sum = บรรทัด "รวม" เหล็กเสริม: นิพจน์ใช้ผลรวมบรรทัดเมตรก่อนหน้า) */
  function groupLines(pieces, mode) {
    const plain = [], kg = [], at = {};
    let rebar = null;
    pieces.forEach(({ id, lines }) => {
      lines.forEach(s => {
        const p = Q.split(s);
        if (p.label === 'รวม') { rebar = rebar || { p, ids: [] }; rebar.ids.push(id); return; }
        const k = p.label + '\u0001' + skel(p.expr) + '\u0001' + p.unit;
        if (at[k] === undefined) { at[k] = plain.length; plain.push({ label: p.label, unit: p.unit, es: [] }); }
        plain[at[k]].es.push({ expr: p.expr, v: Q.value(p.expr), id });
      });
    });
    const out = [];
    plain.forEach(b => merge(b.es, mode).forEach(x => out.push({ label: b.label, expr: x.expr, v: x.v, unit: b.unit, ids: x.ids })));
    if (rebar) {   // รวม: ยาว L × (d × d / 162) กก./ม.
      const L = out.reduce((a, x) => a + x.v, 0), r = /^(.*?)([0-9.]+)( × .*)$/.exec(rebar.p.expr);
      const expr = r ? r[1] + Q.n(L) + r[3] : rebar.p.expr, k = r ? Q.value('1' + r[3]) : 0;
      kg.push({ label: 'รวม', expr, v: L * k, unit: rebar.p.unit, ids: rebar.ids, sum: { k, tail: r ? r[3] : '' } });
    }
    return out.concat(kg);
  }

  // ---------------------------------------------------------------- ผังอ้างอิงรหัสชิ้น (tools/drawing/refplan · ก้อน 3)
  /** {id ชิ้น: เลขแผ่น REF.0x} — กติกาเดียวกับ refplan/sheets.py: ฐานแผ่น+เสาทั้งกอง REF.01 · คานคอดิน REF.02 · พื้น REF.03 · ผนัง REF.04 (ไม่รวมงานถังบำบัด)
   *  ผิวที่ผูกชิ้น (finishes[].wall / .member) ใช้แผ่นของชิ้นนั้น เช่น ระแนง RL-B3 → ผนัง SL-B3 → REF.04 (Earth 22 ธ.ค. 2569 ผูกชีตกับเลขแผ่น) */
  function refSheets(m) {
    const out = {}, sep = o => o && o.work === 'septic';
    (m.supports || []).forEach(s => { if (s.kind === 'spread') out[s.id] = 'REF.01'; });
    (m.members || []).forEach(x => { if (x.type === 'column') out[x.id] = 'REF.01'; else if (x.type === 'tie_beam') out[x.id] = 'REF.02'; });
    (m.slabs || []).forEach(s => { if (s.polygon && !sep(s)) out[s.id] = 'REF.03'; });
    (m.walls || []).forEach(w => { if ((w.path || []).length > 1 && w.t && !sep(w)) out[w.id] = 'REF.04'; });
    (m.finishes || []).forEach(f => { const t = out[f.wall] || out[f.member]; if (t && !out[f.id]) out[f.id] = t; });
    return out;
  }

  // ---------------------------------------------------------------- ทั้งชุด
  /** rows: แถว BOQ (quantities.items หรือแถวที่ผูกราคาแล้ว) → {rows:[…], counts:[แถวนับชิ้น], skipped:[แถวที่ไม่มีสูตร]} */
  function build(m, rows) {
    const G0 = groupsOf(m), GM = groupsOf(m, true), RS = refSheets(m), out = [], counts = [], skipped = [];
    const MEP_ROW = /^(pipe|fit|sup|conduit|wire|ground|rack)(_|$)/;   // แถวงานระบบ: รหัสเป็นท่อ/วงจร ไม่ใช่ชิ้นอาคาร (ไม่ชี้ผังอ้างอิง)
    (rows || []).forEach(r => {
      if (Q.COUNT_UNITS.includes(r.unit)) { counts.push(r); return; }
      const bs = r.by_src || {}, calc = r.calc || {}, cs = (r.calc_sum || []).length && !Object.keys(calc).length;   // ลวดผูกเหล็ก: คิดจากยอดเหล็กทั้งแถว ไม่แยกชิ้น
      const ids = cs ? [] : Object.keys(bs);
      if (!ids.length && !(r.calc_sum || []).length) { skipped.push(r); return; }
      const gs = {}, order = [], mepRow = MEP_ROW.test(r.key || ''), G = mepRow ? GM : G0;
      ids.forEach(id => {
        const g = G[id] || { g: 'X:' + id, name: id, mode: 'factor', ord: 9 };
        if (!gs[g.g]) { gs[g.g] = { key: g.g, name: g.name, ord: g.ord, mode: g.mode, pieces: [] }; order.push(g.g); }
        let ls = calc[id] || [];
        if (ls.length) { try { if (Math.abs(Q.total(ls) - bs[id]) > Math.max(0.004, 3e-4 * Math.abs(bs[id]))) ls = []; } catch (e) { ls = []; } }   // สูตรรุ่นเก่า/ไม่ครบ → ใช้ค่ารายชิ้น
        if (!ls.length) ls = [Q.line('ปริมาณที่ระบุในโมเดล', Q.n(bs[id]), bs[id], r.unit)];
        gs[g.g].pieces.push({ id, lines: ls });
      });
      const groups = order.map(k => gs[k]).sort((a, b) => a.ord - b.ord || natCmp(a.name, b.name)).map(g => ({
        key: g.key, name: g.name, ids: g.pieces.map(p => p.id), lines: groupLines(g.pieces, g.mode),
        refs: mepRow ? [] : [...new Set(g.pieces.map(p => RS[p.id]).filter(Boolean))].sort() }));
      const net = groups.reduce((a, g) => a + g.lines.filter(l => l.unit === r.unit).reduce((b, l) => b + l.v, 0), 0);
      const w = +r.waste || 0, sum = (r.calc_sum || []).map(s => { const p = Q.split(s); return { label: p.label, expr: p.expr, v: Q.value(p.expr), unit: p.unit, note: p.note }; });
      const ceil = r.unit === 'ต้น';   // นับต้น (ค้ำยัน) ปัดขึ้นเป็นจำนวนเต็ม — เหมือน tools/takeoff.py
      const qty = sum.length ? Q.value(Q.fix(sum.reduce((a, x) => a + x.v, 0), 2)) : ceil ? Math.ceil(+Q.fix(net * (1 + w), 3) - 1e-9) : Q.value(Q.fix(net * (1 + w), 2));
      const boq = r.qty_ov ? +r.qty_take : +r.qty;   // ผู้ใช้แก้ปริมาณเองในเว็บ → เทียบกับปริมาณจากตัวถอด และแจ้งค่าที่แก้
      out.push({ key: r.key, code: r.group_code, group: r.group, name: r.name, unit: r.unit, waste: w, net, qty, boq, ok: Math.abs(qty - boq) < 0.005, ov: r.qty_ov ? +r.qty : null, ceil, groups, sum });
    });
    return { rows: out, counts: countTable(m, counts), skipped };
  }

  // ---------------------------------------------------------------- งานนับชิ้น: ตารางเดียวแยกตามห้อง (ใช้เดินนับหน้างาน)
  const ROOMS = ['ชาย', 'หญิง', 'พิการ', 'ทางเข้า', 'นอกอาคาร'];
  /** ชื่อห้อง/ข้อความตำแหน่ง → คอลัมน์ (ไม่รู้ = null) */
  function roomCol(t) {
    t = String(t || '');
    if (/พิการ/.test(t)) return 'พิการ';
    if (/หญิง/.test(t) && !/ชาย/.test(t)) return 'หญิง';
    if (/ชาย/.test(t) && !/หญิง/.test(t)) return 'ชาย';
    if (/ทางเข้า|โถง/.test(t)) return 'ทางเข้า';
    if (/ทางเดิน|ทางลาด|ชานพัก|ภายนอก|นอกอาคาร/.test(t)) return 'นอกอาคาร';
    return null;
  }
  function inPoly(p, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; }
    return c;
  }
  function segDist(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
  /** ตำแหน่งในแปลน → คอลัมน์ห้อง: อยู่ในผืนพื้นห้องใด (ผิวพื้นที่มี room) · ไม่อยู่ = ผืนที่ใกล้สุดไม่เกิน 0.30 ม. · ไม่มี = นอกอาคาร */
  function locate(m) {
    const fl = (m.finishes || []).filter(f => f.kind === 'floor' && f.room && (f.polygon || []).length > 2).map(f => ({ poly: f.polygon, col: roomCol(f.room) || 'นอกอาคาร' }));
    const edge = (p, f) => Math.min(...f.poly.map((a, i) => segDist(p, a, f.poly[(i + 1) % f.poly.length])));
    return (p, hint) => {   // hint = ข้อความห้องในโมเดล ใช้ตัดสินเฉพาะจุดที่อยู่บนเส้นแบ่งห้องพอดี
      const hit = fl.find(f => inPoly(p, f.poly) && edge(p, f) > 1e-6); if (hit) return hit.col;
      const near = fl.map(f => [edge(p, f), f.col]).filter(x => x[0] < 0.3).sort((a, b) => a[0] - b[0]);
      if (!near.length) return 'นอกอาคาร';
      const tie = near.filter(x => x[0] - near[0][0] < 0.01).map(x => x[1]), h = roomCol(String(hint || '').split(/ \(| GL |—/)[0]);
      return h && tie.includes(h) ? h : near[0][1];
    };
  }
  /** {id: [[คอลัมน์, จำนวน] …]} ของชิ้นที่นับได้ในโมเดล */
  function placesOf(m) {
    const at = locate(m), out = {}, nd = {}, mep = m.mep || {}, pl = mep.plumbing || {}, el = mep.electrical || {};
    (m.nodes || []).forEach(n => { nd[n.id] = n; });
    const PRI = { 'ชาย': 0, 'หญิง': 0, 'พิการ': 0, 'ทางเข้า': 1, 'นอกอาคาร': 2 };
    const pt = (x, hint) => at(x, hint);   // ตำแหน่งจริงก่อน (ข้อความห้องในโมเดลยาว อาจเอ่ยถึงห้องข้างเคียง)
    [].concat(pl.fixtures || [], pl.equipment || [], el.points || [], el.panels || [], el.boxes || []).forEach(x => { if (x.xyz) out[x.id] = [[pt(x.xyz, x.room), 1]]; else if (roomCol(x.room)) out[x.id] = [[roomCol(x.room), 1]]; });
    (m.nodes || []).forEach(n => { if (!out[n.id]) out[n.id] = [[at([n.x, n.y]), 1]]; });
    const OT = m.opening_types || {}, W = {}; (m.walls || []).forEach(w => { W[w.id] = w; });
    (m.openings || []).forEach(o => {   // ช่องเปิดอยู่บนแนวผนัง: ดูสองข้างผนัง ห้องน้ำ > ทางเข้า > นอกอาคาร
      const w = W[o.wall], t = OT[o.type] || {}; if (!w) return;
      let s = o.at + (t.w || 0) / 2, p = null;
      for (let i = 0; i + 1 < w.path.length && !p; i++) { const a = w.path[i], b = w.path[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s <= L + 1e-9 || i + 2 === w.path.length) { const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], c = [a[0] + u[0] * s, a[1] + u[1] * s], h = (w.t || 0.1) / 2 + 0.15; p = [[c[0] - u[1] * h, c[1] + u[0] * h], [c[0] + u[1] * h, c[1] - u[0] * h]]; } else s -= L; }
      if (p) out[o.id] = [[p.map(at).sort((a, b) => PRI[a] - PRI[b])[0], 1]];
    });
    (m.finishes || []).forEach(f => {
      if ((f.place || []).length) { const c = {}; f.place.forEach(q => { const k = q.xyz ? pt(q.xyz) : (roomCol(f.room) || 'นอกอาคาร'); c[k] = (c[k] || 0) + 1; }); out[f.id] = Object.entries(c); }
      else if (roomCol(f.room)) out[f.id] = [[roomCol(f.room), 1]];
    });
    return out;
  }
  /** แถวนับชิ้น → [{key, name, unit, qty, by:{ห้อง: จำนวน}, all: จำนวนที่ไม่แยกห้อง, note}] · จำนวนรายชิ้นจาก by_src (เช่น J-Bolt 4 ตัวต่อเพลท) */
  function countTable(m, rows) {
    const P = placesOf(m);
    return (rows || []).map(r => {
      const bs = r.by_src || {}, ids = Object.keys(bs).length ? Object.keys(bs) : (r.from || []), by = {}; let all = 0;
      ids.forEach(id => {
        const n = bs[id] !== undefined ? +bs[id] : 1, pl = P[id];
        if (!pl) { all += n; return; }
        const tot = pl.reduce((a, x) => a + x[1], 0);
        pl.forEach(([c, k]) => { by[c] = (by[c] || 0) + n * k / tot; });
      });
      const got = Object.values(by).reduce((a, x) => a + x, 0) + all;
      if (!ids.length) all = +r.qty;
      else if (Math.abs(got - r.qty) > 1e-6) all += +r.qty - got;   // ส่วนที่ไม่ได้มาจากชิ้นในโมเดล
      return { key: r.key, code: r.group_code, name: r.name, unit: r.unit, qty: +r.qty, by, all: Math.abs(all) < 1e-9 ? 0 : all };
    });
  }

  // ---------------------------------------------------------------- ชีต Excel (สูตรจริง)
  /** สูตร Excel ของบรรทัด calc_sum: ยาวรวม/เหล็ก <ค่า> ที่ตรงกับยอดในชีต → อ้างช่อง */
  function sumFormula(x, row, netCell, netOf) {
    let e = x.expr, ev = x.expr;
    const kgm = /× ([0-9.]+) กก\.\/ม\./.exec(e);
    e = e.replace(/ยาวรวม ([0-9.]+)/, (s, v) => {   // ยาวรวม = รวมสุทธิ (กก.) ÷ กก./ม. (ความยาวรายชิ้นปัด 4 ตำแหน่ง → ยอมต่าง 5 มม. ถ้าผลเท่าเดิม)
      if (!kgm || Math.abs(+v - row.net / +kgm[1]) > 0.005) return s;
      const t = x.expr.replace(s, Q.fix(row.net / +kgm[1], 9));
      if (!close(Q.value(t), x.v)) return s;
      ev = t; return `ยาวรวม §${netCell}/${kgm[1]}§`;
    });
    e = e.replace(/^(.*?)เหล็ก ([0-9.]+)/, (s, a, v) => { const c = netOf(x.label, +v); if (!c) return s; ev = ev.replace(/เหล็ก [0-9.]+/, 'เหล็ก ' + Q.fix(c.net, 9)); return `${a}เหล็ก §${c.cell}§`; });
    const parts = e.split('ปัดขึ้น(').join('¤(').split('§'); let f = '';
    parts.forEach((p, i) => { f += i % 2 ? '(' + p + ')' : p.replace(/[\u0E00-\u0E7F][\u0E00-\u0E7F./]*/g, ''); });
    return { f: parts.length > 1 ? toXl(f) : Q.xl(x.expr), v: Q.value(ev) };
  }
  function toXl(t) {   // ข้อความที่มีอ้างช่องแล้ว (ตัดคำไทยแล้ว) → สูตร
    let out = '', st = [];
    t = t.split('×').join('*').split('−').join('-').split('π').join('PI()');
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (ch === '¤') { out += 'ROUNDUP('; st.push(1); i++; } else if (ch === '(') { out += ch; st.push(0); } else if (ch === ')') out += st.pop() ? ',0)' : ')'; else if (ch !== ' ') out += ch;
    }
    return out;
  }
  /** เพิ่มชีต "รายการคำนวณปริมาณงาน" ลง workbook (ExcelJS) · TK = build(…) · P = ข้อมูลโครงการ {name} */
  function addSheet(wb, TK, P, o = {}) {
    const name = o.name || 'รายการคำนวณปริมาณงาน', old = wb.getWorksheet(name); if (old) wb.removeWorksheet(old.id);
    const ws = wb.addWorksheet(name, { views: [{ showGridLines: false, state: 'frozen', ySplit: 5 }],
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.24, right: 0.24, top: 0.75, bottom: 0.75, header: 0.31, footer: 0.31 } } });
    ws.pageSetup.printTitlesRow = '4:5';
    ws.headerFooter.oddFooter = '&Cหน้า &P / &N';
    const W = [6, 30, 26, 62, 13, 13, 8]; W.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    const FN = 'TH Sarabun New', B = { style: 'thin' }, BD = { top: B, left: B, bottom: B, right: B }, L = W.length;
    const GREY = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } }, GREY2 = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE7E6E6' } };
    const N3 = '#,##0.000', N2 = '#,##0.00';
    let r = 1;
    const cell = (c, v, s = {}) => {
      const x = ws.getRow(r).getCell(c);
      x.font = { name: FN, size: s.size || 13, bold: !!s.bold, color: s.color ? { argb: s.color } : undefined };
      x.alignment = { horizontal: s.al || 'left', vertical: 'top', wrapText: s.wrap !== false, indent: s.indent || 0 };
      if (s.border !== false) x.border = BD;
      if (s.fill) x.fill = s.fill;
      if (v !== undefined && v !== null && v !== '') x.value = v;
      if (s.fmt) x.numFmt = s.fmt;
      return x;
    };
    const blank = (from, s) => { for (let c = from; c <= L; c++) if (!ws.getRow(r).getCell(c).border) cell(c, null, s); };
    const fx = (f, v) => ({ formula: f, result: v });
    const height = (...ts) => { ws.getRow(r).height = 19.5 * Math.max(1, ...ts.map(([t, cap]) => Math.ceil(String(t || '').length / cap))); };
    const A = c => `E${c}`;

    cell(1, 'รายการคำนวณปริมาณงาน', { bold: true, size: 18, al: 'center', border: false }); ws.mergeCells(r, 1, r, L); ws.getRow(r).height = 27; r++;
    cell(1, P && P.name || '', { bold: true, size: 14, al: 'center', border: false }); ws.mergeCells(r, 1, r, L); r++;
    cell(1, 'วัดตามแบบ ไม่คิดระยะทาบ · ช่องปริมาณเป็นสูตร กดดูได้ · ปริมาณที่ใช้ = ผลรวมสุทธิ × (1 + % เผื่อ) ปัดทศนิยม 2 ตำแหน่ง = ปริมาณในแบบ ปร.4 · เหล็กเสริม กก./ม. = d × d / 162 · รหัสชิ้นดูได้ในโมเดล 3D และผังอ้างอิง REF.01–REF.04 (เลขแผ่นในวงเล็บท้ายรหัส)',
      { al: 'center', border: false, size: 12 }); ws.mergeCells(r, 1, r, L); ws.getRow(r).height = 36; r++;
    ['ลำดับ', 'รายการ / กลุ่มตามแบบ', 'รหัสชิ้นในโมเดล (แผ่นผังอ้างอิง)', 'วิธีคิด', 'ปริมาณ', 'รวมกลุ่ม', 'หน่วย'].forEach((t, i) => cell(i + 1, t, { bold: true, al: 'center', fill: GREY2 }));
    ws.getRow(r).height = 19.5; r++;
    ws.getRow(r).height = 4; r++;
    const netCells = {};
    TK.rows.forEach((x, i) => {
      cell(1, i + 1, { al: 'center', bold: true, fill: GREY }); cell(2, `${x.code || ''} ${x.name}`, { bold: true, fill: GREY }); ws.mergeCells(r, 2, r, 4); blank(5, { fill: GREY });
      height([x.name, 110]); r++;
      const r0 = r;
      x.groups.forEach(g => {
        const multi = g.lines.length > 1, ids = g.ids.join(', ') + refTxt(g);
        if (multi) { cell(1, null); cell(2, g.name, { bold: true, indent: 1 }); cell(3, ids, { size: 11 }); cell(4, null); cell(5, null); cell(6, null); cell(7, x.unit, { al: 'center' }); height([ids, 24], [g.name, 24]); }
        const hr = r; if (multi) r++;
        const l0 = r, mcells = [];
        g.lines.forEach(l => {
          const lid = multi && l.ids.length !== g.ids.length ? l.ids.join(', ') : (multi ? '' : ids);
          const txt = Q.line(l.label, l.expr, l.v, l.unit);
          cell(1, null); cell(2, multi ? '' : g.name, { bold: !multi, indent: multi ? 2 : 1 }); cell(3, lid, { size: 11 }); cell(4, txt, { size: 12 });
          const f = l.sum ? `SUM(${mcells.join(',')})*${Q.xl('1' + l.sum.tail).slice(2)}` : Q.xl(l.expr);
          cell(5, fx(f, l.v), { al: 'right', fmt: N3 }); cell(6, null); cell(7, l.unit, { al: 'center' });
          if (!l.sum && l.unit !== x.unit) mcells.push(A(r));
          height([txt, 60], [lid, 24], [multi ? '' : g.name, 24]); r++;
        });
        if (multi) { const v = g.lines.filter(l => l.unit === x.unit).reduce((a, l) => a + l.v, 0); const rr = r; r = hr; cell(6, fx(`SUMIF(G${l0}:G${rr - 1},"${x.unit}",E${l0}:E${rr - 1})`, v), { al: 'right', fmt: N3, bold: true }); r = rr; }
      });
      const r1 = r - 1;
      const sumRow = (t, f, v, s = {}) => { cell(1, null); cell(2, t, Object.assign({ al: 'right' }, s)); ws.mergeCells(r, 2, r, 4); cell(5, null); cell(6, fx(f, v), Object.assign({ al: 'right', fmt: s.fmt || N3 }, s)); cell(7, x.unit, { al: 'center' }); r++; return r - 1; };
      const nr = x.groups.length ? sumRow('รวมสุทธิ', `SUMIF(G${r0}:G${r1},"${x.unit}",E${r0}:E${r1})`, x.net, { bold: true }) : r - 1;
      if (x.groups.length) netCells[x.key] = `F${nr}`;
      if (x.sum.length) {
        const sr = [];
        x.sum.forEach(s => {
          const sf = sumFormula(s, x, `F${nr}`, (lb, v) => { const k = Object.keys(netCells).find(k => k.replace(/^rebar_/, '').split('_')[0] === lb && (x.key.endsWith('_septic') === k.endsWith('_septic'))); const row = k && TK.rows.find(y => y.key === k); return row && Math.abs(row.net - v) < 1e-3 ? { cell: netCells[k], net: row.net } : null; });
          const t = Q.line(s.label, s.expr, s.v, s.unit, s.note);
          cell(1, null); cell(2, null); cell(3, null); cell(4, t, { size: 12 }); cell(5, fx(sf.f, sf.v), { al: 'right', fmt: N3 }); cell(6, null); cell(7, s.unit, { al: 'center' }); height([t, 60]); sr.push(A(r)); r++;
        });
        sumRow('ปริมาณที่ใช้ใน ปร.4', `ROUND(SUM(${sr.join(',')}),2)`, x.qty, { bold: true, fmt: N2 });
      } else {
        if (x.waste) sumRow(`เผื่อ ${Q.n(x.waste * 100)}%`, `F${nr}*${Q.n(x.waste)}`, x.net * x.waste);
        const gross = x.waste ? `F${nr}*(1+${Q.n(x.waste)})` : `F${nr}`;
        sumRow('ปริมาณที่ใช้ใน ปร.4' + (x.ceil ? ' (ปัดขึ้นเป็นจำนวนเต็ม)' : ''), x.ceil ? `ROUNDUP(ROUND(${gross},3),0)` : `ROUND(${gross},2)`, x.qty, { bold: true, fmt: N2 });
      }
      if (!x.ok) { cell(1, null); cell(2, `ไม่ตรงกับจำนวนใน ปร.4 (${Q.fix(x.boq, 2)} ${x.unit}) — โมเดลถอดปริมาณด้วยรุ่นก่อน ให้ถอดปริมาณใหม่`, { color: 'FFC00000', al: 'right' }); ws.mergeCells(r, 2, r, L); r++; }
      if (x.ov !== null && x.ov !== undefined) { cell(1, null); cell(2, `ปริมาณใน ปร.4 แก้เองเป็น ${Q.fix(x.ov, 2)} ${x.unit} (สูตรข้างบนคือปริมาณตามแบบ)`, { color: 'FFC00000', al: 'right' }); ws.mergeCells(r, 2, r, L); r++; }
      ws.getRow(r).height = 6; r++;
    });
    if ((TK.counts || []).length) countSheet(wb, TK.counts, P);
    return ws;
  }
  /** ชีต "งานนับจำนวนแยกตามห้อง": รายการ × ชาย หญิง พิการ ทางเข้า นอกอาคาร (ทั้งระบบ) รวม — รวม = สูตร SUM */
  function countSheet(wb, C, P) {
    const name = 'งานนับจำนวนแยกตามห้อง', old = wb.getWorksheet(name); if (old) wb.removeWorksheet(old.id);
    const ws = wb.addWorksheet(name, { views: [{ showGridLines: false, state: 'frozen', ySplit: 4 }],
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.24, right: 0.24, top: 0.75, bottom: 0.75, header: 0.31, footer: 0.31 } } });
    ws.pageSetup.printTitlesRow = '4:4'; ws.headerFooter.oddFooter = '&Cหน้า &P / &N';
    const H = ['ลำดับ', 'รายการ'].concat(ROOMS.map(k => k === 'ชาย' || k === 'หญิง' ? 'ห้องน้ำ' + k : k === 'พิการ' ? 'ห้องน้ำคนพิการ' : k), ['ทั้งระบบ (ไม่แยกห้อง)', 'รวม', 'หน่วย']);
    const W = [6, 60, 10, 10, 10, 10, 10, 12, 10, 8]; W.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    const FN = 'TH Sarabun New', B = { style: 'thin' }, BD = { top: B, left: B, bottom: B, right: B }, GREY2 = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE7E6E6' } };
    let r = 1;
    const cell = (c, v, s = {}) => { const x = ws.getRow(r).getCell(c); x.font = { name: FN, size: s.size || 13, bold: !!s.bold }; x.alignment = { horizontal: s.al || 'left', vertical: 'top', wrapText: true }; if (s.border !== false) x.border = BD; if (s.fill) x.fill = s.fill; if (v !== null && v !== undefined && v !== '') x.value = v; if (s.fmt) x.numFmt = s.fmt; };
    cell(1, 'งานนับจำนวน แยกตามห้อง (ใช้เดินนับหน้างาน)', { bold: true, size: 18, al: 'center', border: false }); ws.mergeCells(r, 1, r, H.length); ws.getRow(r).height = 27; r++;
    cell(1, P && P.name || '', { bold: true, size: 14, al: 'center', border: false }); ws.mergeCells(r, 1, r, H.length); r++;
    cell(1, 'ห้องตามตำแหน่งชิ้นในโมเดลบนแปลนพื้น · ชิ้นบนแนวผนัง (ประตู ช่องเปิด) นับเข้าห้องน้ำก่อนทางเข้า/นอกอาคาร · รวม = จำนวนในแบบ ปร.4', { al: 'center', border: false, size: 12 }); ws.mergeCells(r, 1, r, H.length); r++;
    H.forEach((t, i) => cell(i + 1, t, { bold: true, al: 'center', fill: GREY2 })); ws.getRow(r).height = 52; r++;
    C.forEach((x, i) => {
      cell(1, i + 1, { al: 'center' }); cell(2, `${x.code || ''} ${x.name}`);
      ROOMS.forEach((k, j) => cell(3 + j, x.by[k] ? x.by[k] : null, { al: 'right', fmt: '#,##0.##' }));
      cell(3 + ROOMS.length, x.all || null, { al: 'right', fmt: '#,##0.##' });
      cell(4 + ROOMS.length, { formula: `SUM(C${r}:${String.fromCharCode(66 + ROOMS.length + 1)}${r})`, result: x.qty }, { al: 'right', fmt: '#,##0.##', bold: true });
      cell(5 + ROOMS.length, x.unit, { al: 'center' });
      ws.getRow(r).height = 19.5 * Math.max(1, Math.ceil(String(x.name).length / 62)); r++;
    });
    return ws;
  }
  /** ข้อความเลขแผ่นผังอ้างอิงต่อท้ายรหัสชิ้นของกลุ่ม: " (ผัง REF.02)" */
  function refTxt(g) { return (g.refs || []).length ? ` (ผัง ${g.refs.join(', ')})` : ''; }
  return { ROOMS, groupsOf, groupLines, build, addSheet, refSheets, refTxt, sumFormula, roomCol, placesOf, countTable };
});

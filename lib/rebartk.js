/*! rebartk.js — ถอดปริมาณเหล็กเสริม (หมวด 1.1.9) ในเว็บ ด้วยวิธีเดียวกับ tools/takeoff.py ทุกบรรทัด
 * ใช้หลังเขียนผลออกแบบลง design ของโมเดล เพื่อให้ ปร.1 อัปเดตทันทีโดยไม่ต้องรัน Python
 * ส่วนที่คิด: ฐานราก (bars_x/bars_y/bands/rings) · บันได · เพลทและสลัก (1.1.10) · เข็ม (1.1.5) · เสา (main/stirrup) · คาน (top/bot/side/extra/stirrup) · พื้น (mesh/wire_mesh) · ลวดผูกเหล็ก
 * ชุดทดสอบ tools/test_rebartk.js เทียบผลกับ takeoff.py แถวต่อแถว
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports, api = factory(node ? require('./qcalc.js') : root.QCalc);
  if (node) module.exports = api; else root.RebarTk = api;
})(typeof self !== 'undefined' ? self : this, function (Q) {
  'use strict';
  const N = Q.n, LN = Q.line;   // บรรทัดวิธีคิดที่คำนวณซ้ำได้ (= tools/qcalc.py)
  const barLn = (label, n, ln, bu = 0) => LN(label, `${N(n)} เส้น × ` + (bu ? `(${N(ln)} + หักขึ้น 2 × ${N(bu)})` : N(ln)), n * (ln + 2 * bu), 'ม.');
  /** ตัวคูณท้ายสูตรตะแกรง (= takeoff.py fill_tx) */
  const fillTx = (s, layers, Lx, Ly, fill) => (layers !== 1 ? ` × ${N(layers)} ชั้น` : '') + (Math.abs(fill - 1) > 1e-9 ? ` × พื้นที่จริง ${Q.par(...Q.poly(s.polygon))} / (${N(Lx)} × ${N(Ly)})` : '');
  const GROUP = '1.1.9', GROUP_NAME = 'งานเหล็กเสริมคอนกรีต';
  const GROUP_ORDER = ['1.1.0', '1.1.2', '1.1.3', '1.1.4', '1.1.5', '1.1.7', '1.1.9', '1.1.10', '1.1.12', '1.1.16', '1.1.19', '1.2.1', '1.2.2', '1.2.3', '1.2.4', '1.2.5', '1.2.6', '1.2.7', '1.3', '1.4'];
  const REBAR_WASTE = { 6: 0.05, 9: 0.07, 10: 0.07, 12: 0.09, 15: 0.11, 16: 0.11, 19: 0.13, 20: 0.13, 22: 0.15, 25: 0.15, 28: 0.15, 32: 0.15 };
  const RB_SIZES = new Set([6, 9]);
  const DEF = { cover: 0.025, tie_wire_per_ton: 30.0, excav_deep: 2.0 };
  const SRC = 'tools/takeoff.py (หลักเกณฑ์อาคาร 2569)';
  const kgm = d => d * d / 162.0;
  const r2 = x => Math.sign(x) * Math.floor(Math.abs(x) * 100 + 0.5 + 1e-9) / 100;   // = takeoff.r2
  const rnd4 = x => +x.toFixed(4);
  const g = x => String(parseFloat((+x).toPrecision(6)));   // Python "{:g}"
  /** Python "{:.2f}": ค่าที่อยู่กึ่งกลางพอดีในเลขฐานสอง (เช่น 28.125) ปัดเลขคู่ — toFixed ปัดขึ้น (พบ 29 พ.ย. 2569 กับบันไดเหล็กบน) */
  const f2 = x => {
    x = +x; if (!Number.isFinite(x)) return x.toFixed(2);
    if (/\.\d\d50*$/.test(Math.abs(x).toFixed(40))) { const n = Math.floor(Math.abs(x) * 100), r = (n % 2 ? n + 1 : n) / 100; return (x < 0 ? -r : r).toFixed(2); }   // กึ่งกลางพอดี → เลขคู่
    return x.toFixed(2);
  };
  const pyRound = x => { const f = Math.floor(x), d = x - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : (f % 2 === 0 ? f : f + 1); };
  const dist = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  /** ผลรวมแบบ Python 3.12+ sum() (Neumaier — ชดเชยเศษ) ให้ผลตรง takeoff.py ทุกบิต (เช่น พื้นที่ 15.825000000000001 → "15.83") */
  const pySum = xs => { let s = 0, c = 0; for (const x of xs) { const t = s + x; c += Math.abs(s) >= Math.abs(x) ? (s - t) + x : (x - t) + s; s = t; } return s + c; };
  const polyArea = P => Math.abs(pySum(P.map((p, i) => { const q = P[(i + 1) % P.length]; return p[0] * q[1] - q[0] * p[1]; }))) / 2;

  const levelOf = (levels, z) => { let lv = '?', bd = Infinity; for (const [k, zz] of levels) { const d = Math.abs(zz - z); if (d < bd) { bd = d; lv = k; } } return lv; };
  /** ส่วนของบันได (= takeoff.py _stairs): ช่วงพื้นเอียงตามลำดับ แล้วชานพัก (จากโมเดล หรือ design.stairs[ช่วง].landing ถ้าโมเดลไม่มี) */
  function stairParts(sx, design, levels) {
    const fl = sx.flights || [], dz = design.stairs || {}, out = [];
    const fids = fl.map((f, k) => fl.length === 1 ? sx.id : `${sx.id}#${k + 1}`);
    fl.forEach((f, k) => {
      const d = dz[fids[k]] || {}, W = f.width, H = f.top - f.bottom, Lh = f.risers * f.going, Li = Math.hypot(Lh, H);
      out.push({ kind: 'flight', fid: fids[k], d, W, H, Lh, Li, n: f.risers, t: d.waist || f.waist || 0.15, lt: 'lift:' + levelOf(levels, f.top) });
    });
    const L0 = sx.landings || [];
    L0.forEach((ld, j) => {
      const [x1, y1, x2, y2] = ld.rect, dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1);
      let k = fl.findIndex(f => Math.abs(f.top - ld.top) <= 0.02); if (k < 0) k = fl.findIndex(f => Math.abs(f.bottom - ld.top) <= 0.02);
      const xdir = k >= 0 && ['+X', '-X'].includes(fl[k].dir);
      out.push({ kind: 'landing', lbl: `ชานพัก ${j + 1}`, d: k >= 0 ? (dz[fids[k]] || {}) : {}, al: xdir ? dx : dy, wd: xdir ? dy : dx, t: ld.t, lt: 'lift:' + levelOf(levels, ld.top) });
    });
    if (!L0.length) fl.forEach((f, k) => { const ln = (dz[fids[k]] || {}).landing; if (ln) out.push({ kind: 'landing', lbl: `ชานพัก ${fids[k]}`, d: dz[fids[k]] || {}, al: ln[0], wd: ln[1], t: ln[2], lt: 'lift:' + levelOf(levels, f.top) }); });
    return out;
  }
  function compute(m) {
    const st = Object.assign({}, DEF, ((m.quantities || {}).settings) || {});
    const nodes = Object.fromEntries((m.nodes || []).map(n => [n.id, n])), secs = Object.fromEntries((m.sections || []).map(s => [s.id, s]));
    const levels = new Map(); (m.levels || []).forEach(l => levels.set(l.name, l.z));
    const GL = levels.has('GL') ? levels.get('GL') : 0.0, design = m.design || {};
    const rebarLen = new Map(), rebarCalc = new Map(), srcTask = new Map(), items = new Map();
    const rebarOf = (part, id) => (((design[part] || {})[id]) || {}).rebar || {};
    const geom = x => { const a = nodes[x.i], b = nodes[x.j]; return [[a.x, a.y, a.z], [b.x, b.y, b.z]]; };
    const lift = x => {
      let lv = x.level;
      if (!lv) {
        const a = nodes[x.i], b = nodes[x.j], n = b.z > a.z ? b : a;
        lv = n.level;
        if (!lv) { let best = null, bd = Infinity; for (const [k, z] of levels) { const d = Math.abs(z - n.z); if (d < bd) { bd = d; best = k; } } lv = best === null ? '?' : best; }
      }
      return 'lift:' + lv;
    };
    const slabTask = s => slabTaskOf(m, s);
    const setTask = (src, task) => { if (src && task && !srcTask.has(src)) srcTask.set(src, task); };
    let elKind;   // ชนิดเหล็กของแผ่นพื้นที่กำลังถอด (design.slabs[].rebar.kind จากหน้าออกแบบ เช่น SR24 Ø12 = RB12)
    const rebar = (mid, dia, length, calc, kind = elKind) => {   // kind: 'RB'/'DB' เมื่อแบบระบุต่างจากค่าตั้งต้น (เช่น RB12) → คีย์ 'RB12'
      if (!(length > 0)) return null;
      const d0 = pyRound(dia), d = (!kind || kind === (RB_SIZES.has(d0) ? 'RB' : 'DB')) ? d0 : kind + d0;
      if (!rebarLen.has(d)) rebarLen.set(d, new Map());
      const per = rebarLen.get(d); per.set(mid, (per.get(mid) || 0) + length);
      if (calc) { const k = d + '|' + mid; if (!rebarCalc.has(k)) rebarCalc.set(k, []); rebarCalc.get(k).push(...[].concat(calc)); }
      return d;
    };
    const add = (key, name, unit, qty, src, task, note, calc) => {
      let it = items.get(key);
      if (!it) items.set(key, it = { key, name, unit, qty_net: 0, waste: 0, from: [], task, note, parts: new Map(), by_src: new Map() });
      it.qty_net += qty;
      if (src && !it.from.includes(src)) it.from.push(src);
      if (src) it.by_src.set(src, (it.by_src.get(src) || 0) + qty);
      if (src && calc) { it.calc = it.calc || {}; (it.calc[src] = it.calc[src] || []).push(calc); }
      const t = task || 'other'; if (!it.parts.has(t)) it.parts.set(t, { q: 0, from: [] });
      const pt = it.parts.get(t); pt.q += qty; if (src && !pt.from.includes(src)) pt.from.push(src);
      setTask(src, task);
      return it;
    };
    // ฐานราก
    const columns = (m.members || []).filter(x => x.type === 'column'), colAt = new Map();
    const ck = (x, y) => Math.round(x * 1000) / 1000 + ',' + Math.round(y * 1000) / 1000;
    columns.forEach(c => { const [p] = geom(c), k = ck(p[0], p[1]); if (!colAt.has(k)) colAt.set(k, []); colAt.get(k).push(c); });
    const c = st.cover;
    for (const f of m.supports || []) {
      if (!['spread', 'pile_cap'].includes(f.kind)) continue;
      if (GL - f.bottom <= 0) continue;
      setTask(f.id, 'footing');
      const rb = rebarOf('supports', f.id);
      const bu = rb.bend_up || 0;   // ปลายตะแกรงหักขึ้นสองด้าน
      if (rb.bars_x) { const [n, dia] = rb.bars_x; rebar(f.id, dia, n * (f.b - 2 * c + 2 * bu), barLn('แนว x', n, f.b - 2 * c, bu)); }
      if (rb.bars_y) { const [n, dia] = rb.bars_y; rebar(f.id, dia, n * (f.d - 2 * c + 2 * bu), barLn('แนว y', n, f.d - 2 * c, bu)); }
      if (rb.dowel) { const [n, dia, ln] = rb.dowel; rebar(f.id, dia, n * ln, LN('เหล็กเดือย', `${N(n)} เส้น × ${N(ln)}`, n * ln, 'ม.')); }
      if (rb.rings) { const k = Math.trunc(rb.rings[0]), dia = rb.rings[1], per = +rb.rings[2] > 0 ? +rb.rings[2] : 2 * (f.b + f.d) - 8 * c; rebar(f.id, dia, k * per, LN('ปลอกรอบ', `${k} วง × ${N(per)}`, k * per, 'ม.')); }   // rings[2] = ยาวต่อวง (ฐานเข็ม 3 ต้น สามเหลี่ยม)
      if (rb.bands) { const k = Math.trunc(rb.bands[0]), n = Math.trunc(rb.bands[1]), dia = rb.bands[2], ln = rb.bands[3]; rebar(f.id, dia, k * n * ln, LN('แถบเหล็กเหนือหัวเข็ม', `${k} แถบ × ${n} เส้น × ${N(ln)}`, k * n * ln, 'ม.')); }
    }
    // เสา
    for (const x of columns) {
      const sec = secs[x.section] || {}; if (sec.kind !== 'rc_rect') continue;
      const [p, q] = geom(x), H = Math.abs(q[2] - p[2]), b = sec.b, h = sec.h;
      setTask(x.id, lift(x));
      const rb = rebarOf('members', x.id);
      if (rb.main) { const [n, dia] = rb.main; rebar(x.id, dia, n * H, LN('เหล็กยืน', `${N(n)} เส้น × ${N(H)}`, n * H, 'ม.')); }
      if (rb.stirrup) {
        const st = rb.stirrup, dia = st[0], sp = st[1], per = 2 * (b + h) - 8 * c, k2 = rb.double_stirrup ? 2 : 1, kt = k2 === 2 ? 'ปลอกคู่ 2 × ' : '';
        let cnt;
        if (st.length > 3 && st[2]) {   // ปลอกถี่ช่วงหัว-โคนเสา [Ø, ระยะกลาง, ระยะถี่, lo | [โคน, หัว]]
          const se = st[2], lo = Array.isArray(st[3]) ? st[3] : [st[3], st[3]], lb = Math.min(lo[0], H / 2), lt = Math.min(lo[1], H / 2);
          cnt = Math.floor(lb / se) + Math.floor(lt / se) + Math.max(Math.ceil((H - lb - lt) / sp) - 1, 0) + 2;
          rebar(x.id, dia, cnt * per * k2, LN(`ปลอก @${N(se)} ช่วงโคน ${N(lb)} + หัว ${N(lt)} ม. @${N(sp)} ช่วงกลาง`, `${kt}${cnt} วง × ${N(per)}`, cnt * per * k2, 'ม.'));
        } else {
          cnt = Math.floor(H / sp) + 1;
          rebar(x.id, dia, cnt * per * k2, LN(`ปลอก @${N(sp)}`, `${kt}${cnt} วง × ${N(per)}`, cnt * per * k2, 'ม.'));
        }
        for (const it of rb.inner_ties || []) {   // 7a-2 ก้อน 5: ปลอกปิดวงใน (ปลอกซ้อน) [ขนาด, ยาวรอบวง ม. ไม่รวมขอ] จำนวนวงเท่าปลอกนอก
          const d2 = it[0], p2 = it[1]; rebar(x.id, d2, cnt * p2, LN('ปลอกใน', `${cnt} วง × ${N(p2)}`, cnt * p2, 'ม.'));
        }
      }
    }
    // คาน
    const colHalf = (xy, u) => {
      let best = 0.0;
      for (const cc of colAt.get(ck(xy[0], xy[1])) || []) { const s = secs[cc.section] || {}; if (s.kind === 'rc_rect') best = Math.max(best, Math.abs(u[0]) * s.b / 2 + Math.abs(u[1]) * s.h / 2); }
      return best;
    };
    const explicitLintel = (m.members || []).some(y => y.type === 'stiffener' || y.type === 'lintel');   // เสาเอ็น/ทับหลังเป็นชิ้น → คิดเป็นเมตร (วัสดุมวลรวม) ไม่ถอดคอนกรีต/เหล็ก เหมือน takeoff.py
    const bendAt = new Map(), r3k = v => v.map(z => (Math.round(z * 1000) / 1000).toFixed(3)).join(',');
    for (const y of m.members || []) {
      if (y.type !== 'beam' && y.type !== 'tie_beam') continue;
      const [a, b] = geom(y), L = dist(a, b); if (L < 1e-6) continue;
      const d = [0, 1, 2].map(i => (b[i] - a[i]) / L);
      for (const [pt, dd] of [[a, d], [b, d.map(v => -v)]]) { const k = r3k(pt); if (!bendAt.has(k)) bendAt.set(k, []); bendAt.get(k).push([y.id, dd]); }
    }
    const freeEnds = (x, p, q) => {
      const L = dist(p, q), d = [0, 1, 2].map(i => (q[i] - p[i]) / L); let n = 0;
      for (const [pt, away] of [[p, d], [q, d.map(v => -v)]]) {
        const os = (bendAt.get(r3k(pt)) || []).filter(([id]) => id !== x.id);
        if (!os.some(([, dd]) => away[0] * dd[0] + away[1] * dd[1] + away[2] * dd[2] < -0.99)) n++;
      }
      return n;
    };
    for (const x of m.members || []) {
      if (!['beam', 'tie_beam', 'lintel'].includes(x.type) || (x.type === 'lintel' && explicitLintel)) continue;
      const sec = secs[x.section] || {}; if (sec.kind !== 'rc_rect') continue;
      const [p, q] = geom(x), Lc = dist(p, q); if (Lc < 1e-6) continue;
      const u = [(q[0] - p[0]) / Lc, (q[1] - p[1]) / Lc], Ln = Math.max(Lc - colHalf(p, u) - colHalf(q, u), 0), b = sec.b, h = sec.h;
      setTask(x.id, lift(x));
      const rb = rebarOf('members', x.id), TH = { top: 'บน', bot: 'ล่าง', side: 'ข้าง' };
      for (const k of ['top', 'bot', 'side']) if (rb[k]) { const [n, dia] = rb[k]; rebar(x.id, dia, n * Lc, LN('เหล็ก' + TH[k], `${N(n)} เส้น × ${N(Lc)}`, n * Lc, 'ม.')); }
      const ne_ = freeEnds(x, p, q);   // ปลายที่ไม่มีคานแนวเดียวกันต่อ: งอบนลง/ล่างขึ้น ชนกันกลางความลึก (= takeoff.py)
      if (ne_) { const hk = Math.max(h - 2 * c, 0) / 2; for (const k of ['top', 'bot']) if (rb[k]) { const [n, dia] = rb[k]; rebar(x.id, dia, n * ne_ * hk, LN(`งอปลาย${k === 'top' ? 'บนลง' : 'ล่างขึ้น'}`, `${ne_} ปลาย × ${N(n)} เส้น × ${N(hk)}`, n * ne_ * hk, 'ม.', 'ชนกันกลางความลึก')); } }
      if (rb.extra_top) { const [n, dia] = rb.extra_top; rebar(x.id, dia, n * 2 * Lc / 3, LN('เสริมบน 2/3 ช่วง', `${N(n)} เส้น × 2 / 3 × ${N(Lc)}`, n * 2 * Lc / 3, 'ม.')); }
      if (rb.extra_bot) { const [n, dia] = rb.extra_bot; rebar(x.id, dia, n * 0.75 * Lc, LN('เสริมล่าง 0.75 ช่วง', `${N(n)} เส้น × 0.75 × ${N(Lc)}`, n * 0.75 * Lc, 'ม.')); }
      if (rb.stirrup) {
        const s = rb.stirrup, dia = s[0], s1 = s[1], s2 = s.length > 2 ? s[2] : s1;
        const cnt = Math.ceil((Ln / 2) / s1) + Math.ceil((Ln / 2) / s2) + 1, per = 2 * (b + h) - 8 * c;
        const k2 = rb.double_stirrup ? 2 : 1;
        rebar(x.id, dia, cnt * per * k2, LN(`ปลอก @${N(s1)}/${N(s2)}`, `${k2 === 2 ? 'ปลอกคู่ 2 × ' : ''}${cnt} วง × ${N(per)}`, cnt * per * k2, 'ม.'));
        const de = rb.double_end;   // ปลอกคู่เฉพาะช่วงหัวเสา (ระยะจากศูนย์เสา)
        if (de && !rb.double_stirrup) {
          const z = Math.max(Math.min(de - (Lc - Ln) / 2, Ln / 2), 0), ne = 2 * (Math.floor(z / s2) + 1);
          rebar(x.id, dia, ne * per, LN(`ปลอกคู่ช่วงหัวเสา ${N(de)} ม. (ช่วงว่าง ${N(z)} ม.) 2 ปลาย`, `${ne} วง × ${N(per)}`, ne * per, 'ม.'));
        }
      }
    }
    // พื้น
    for (const s of m.slabs || []) {
      const lt = slabTask(s);
      setTask(s.id, lt);   // พื้นสำเร็จรูป: เหล็กเสริม = ตะแกรงใน Topping (ถ้ามีใน design)
      const A = polyArea(s.polygon), rb = rebarOf('slabs', s.id); elKind = rb.kind;
      if (rb.mesh) {
        const mh = rb.mesh, dia = mh[0], sp = mh[1], layers = mh.length > 2 ? mh[2] : 1;
        const xs = s.polygon.map(v => v[0]), ys = s.polygon.map(v => v[1]), Lx = Math.max(...xs) - Math.min(...xs), Ly = Math.max(...ys) - Math.min(...ys);
        const fill = Lx * Ly ? A / (Lx * Ly) : 1;
        const L = ((Math.floor(Ly / sp) + 1) * Lx + (Math.floor(Lx / sp) + 1) * Ly) * layers * fill;
        rebar(s.id, dia, L, [['x', Math.floor(Ly / sp) + 1, Lx], ['y', Math.floor(Lx / sp) + 1, Ly]].map(([k, q, ln]) => LN(`ตะแกรง @${N(sp)} แนว ${k}`, `${q} เส้น × ${N(ln)}` + fillTx(s, layers, Lx, Ly, fill), q * ln * layers * fill, 'ม.')));
        const bd = rb.bend;   // ปลายเหล็กงอลงที่ขอบ (ด้านของ polygon ที่ระบุ)
        if (bd && bd.sides && bd.sides.length) {
          const pg = s.polygon, nb = bd.sides.reduce((t, i) => { const p = pg[i], q = pg[(i + 1) % pg.length]; return t + Math.floor(Math.hypot(q[0] - p[0], q[1] - p[1]) / sp) + 1; }, 0) * layers;
          rebar(s.id, dia, nb * bd.L, LN('ปลายงอ', `${nb} ปลาย × ${N(bd.L)}`, nb * bd.L, 'ม.'));
          if (bd.edge_bars) {   // เหล็กตามยาวขอบที่ปลายล่างขางอ (= takeoff.py · Earth 21 ธ.ค. 2569)
            const sl = bd.sides.reduce((t, i) => { const p = pg[i], q = pg[(i + 1) % pg.length]; return t + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
            rebar(s.id, dia, sl * bd.edge_bars * layers, LN('เหล็กตามยาวขอบพับ', `${N(bd.edge_bars * layers)} เส้น × ยาวด้าน ${N(sl)}`, sl * bd.edge_bars * layers, 'ม.'));
          }
        }
      } else if (rb.mesh_xy) {
        const mx = rb.mesh_xy, layers = mx.layers || 1;
        const xs = s.polygon.map(v => v[0]), ys = s.polygon.map(v => v[1]), Lx = Math.max(...xs) - Math.min(...xs), Ly = Math.max(...ys) - Math.min(...ys);
        const fill = Lx * Ly ? A / (Lx * Ly) : 1;
        if (mx.x) { const [dia, sp] = mx.x, n = Math.floor(Ly / sp) + 1, L = n * Lx * layers * fill; rebar(s.id, dia, L, LN(`แนว x @${N(sp)}`, `${n} เส้น × ${N(Lx)}` + fillTx(s, layers, Lx, Ly, fill), L, 'ม.')); }
        if (mx.y) { const [dia, sp] = mx.y, n = Math.floor(Lx / sp) + 1, L = n * Ly * layers * fill; rebar(s.id, dia, L, LN(`แนว y @${N(sp)}`, `${n} เส้น × ${N(Ly)}` + fillTx(s, layers, Lx, Ly, fill), L, 'ม.')); }
        if (rb.detail) slabDetail(s, rb.detail, mx, Lx, Ly);
      } else if (rb.wire_mesh) add(`wiremesh_${rb.wire_mesh}`, `ตะแกรงเหล็กสำเร็จรูป ${rb.wire_mesh}`, 'ตร.ม.', A, s.id, lt, undefined, LN('', Q.poly(s.polygon)[0], A, 'ตร.ม.'));
    }
    elKind = undefined;
    /** เหล็กพื้นตามรูปขยาย (= takeoff.py _slab_detail · M6 ก้อน 7d · Earth 29 พ.ย. 2569) — detail เขียนจากหน้าออกแบบ:
     *  {style 'bent'|'top', k, inc (ส่วนเพิ่มเอียง 45° ต่อจุดดัด), x/y: [ปลายเริ่ม, ปลายจบ] แต่ละปลาย {c 1, ext (ยื่นเข้าแผ่นข้างเคียง k·ช่วงแผ่นนั้น)} | {c 0, hook (งอลง ½ ลึกคาน หรือเต็มความหนาพื้น)}}
     *  คอม้า: ครึ่งหนึ่งของจำนวนเส้น (ปัดลง) เพิ่ม Σ(เอียง + ยื่น/งอ) · เหล็กบนแยก: ทุกเส้นที่ขอบ ยาว k·ช่วงของแผ่นนี้ (+ งอ ที่ขอบไม่ต่อเนื่อง) — ขอบต่อเนื่องคิดเฉพาะฝั่งตัวเอง
     *  29 ธ.ค. 2569 เหล็กบนแยกตาม Excel: ปลายมี len = ยาวจากศูนย์คาน (แทน k·ช่วง) · sup 1 = เหล็กรองใต้เหล็กบน (เหล็กอีกแนว) ⌊len / ระยะ⌋ + 1 เส้นต่อขอบ · สองทาง: หักช่วงมุมที่มีเหล็กบนอีกแนวอยู่แล้ว ไม่คิดระยะทาบ
     *  พื้นยื่น {style 'cant', dir, anch (ยึดเข้าพื้นใน = ช่วงยื่น), down (ปลายอิสระงอลง t − 2·หุ้ม)} */
    function slabDetail(s, dt, mx, Lx, Ly) {
      if (dt.style === 'cant') {
        const k = dt.dir, bar = mx[k];
        if (bar) { const [dia, sp] = bar, Lp = k === 'x' ? Ly : Lx, n = Math.floor(Lp / sp) + 1, L1 = dt.anch + dt.down; rebar(s.id, dia, n * L1, LN(`แนว ${k} พื้นยื่น`, `${n} เส้น × (ยึดเข้าพื้นใน ${N(dt.anch)} + งอปลาย ${N(dt.down)})`, n * L1, 'ม.')); }
        return;
      }
      for (const [k, Ls, Lp] of [['x', Lx, Ly], ['y', Ly, Lx]]) {
        const e = dt[k], bar = mx[k];
        if (!e || !bar) continue;
        const [dia, sp] = bar, n = Math.floor(Lp / sp) + 1;
        if (dt.style === 'bent') {
          const nb = Math.floor(n / 2); let ex = 0;
          for (const q of e) ex += dt.inc + (q.c ? q.ext : q.hook);
          rebar(s.id, dia, nb * ex, LN(`แนว ${k} คอม้า (ส่วนเพิ่ม)`, `${nb} เส้น × (${e.map(q => `เอียง ${N(dt.inc)} + ${q.c ? 'ยื่น ' + N(q.ext) : 'งอ ' + N(q.hook)}`).join(' + ')})`, nb * ex, 'ม.'));
        } else if (dt.style === 'top') {
          const ob = mx[k === 'x' ? 'y' : 'x'];
          e.forEach((q, i) => {
            const own = q.len !== undefined, L1 = (own ? q.len : dt.k * Ls) + (q.c ? 0 : q.hook);
            rebar(s.id, dia, n * L1, LN(`แนว ${k} เหล็กบนแยกขอบ ${i + 1}`, `${n} เส้น × (${own ? N(q.len) : `${N(dt.k)} × ${N(Ls)}`}${q.c ? '' : ` + งอ ${N(q.hook)}`})`, n * L1, 'ม.'));
            if (dt.sup && own && ob) { const ns = Math.floor(q.len / ob[1]) + 1, cut = (dt[k === 'x' ? 'y' : 'x'] || []).map(z => z.len), Lr = cut.reduce((a, z) => a - z, Lp); if (Lr > 0) rebar(s.id, ob[0], ns * Lr, LN(`แนว ${k} เหล็กรองใต้เหล็กบนขอบ ${i + 1}`, cut.length ? `${ns} เส้น × (${N(Lp)}${cut.map(z => ` − ${N(z)}`).join('')})` : `${ns} เส้น × ${N(Lp)}`, ns * Lr, 'ม.')); }
          });
        }
      }
    }
    // บันได (= _stairs ส่วนเหล็ก: ช่วงพื้นเอียง + ชานพักต่อเนื่องจากช่วง)
    for (const sx of m.stairs || []) for (const e of stairParts(sx, design, levels)) {
      setTask(sx.id, e.lt);
      const d = e.d || {};
      if (e.kind === 'flight') {
        if (d.main_bar) { const [dia, sp] = d.main_bar, n = Math.floor(e.W / sp) + 1; rebar(sx.id, dia, n * e.Li, barLn(`${e.fid} เหล็กหลัก @${N(sp)}`, n, e.Li), d.kind); }
        if (d.dist_bar) { const [dia, sp] = d.dist_bar, n = Math.floor(e.Li / sp) + 1; rebar(sx.id, dia, n * (e.W - 2 * c), barLn(`${e.fid} เหล็กกันร้าว @${N(sp)}`, n, e.W - 2 * c), d.kind); }
        if (d.step_bar) {   // 29 พ.ย. 2569 (ชีต Stair1): เหล็กดัดตามลูกตั้ง/ลูกนอน @ระยะ ยาว Σ(ลูกตั้ง+ลูกนอน) = H + Lh ไม่คิดขอ
          const [dia, sp] = d.step_bar, n = Math.floor(e.W / sp) + 1, L1 = e.H + e.Lh;
          rebar(sx.id, dia, n * L1, LN(`${e.fid} เหล็กตามขั้น @${N(sp)}`, `${n} เส้น × (ตั้ง ${N(e.H)} + ราบ ${N(e.Lh)})`, n * L1, 'ม.'));
        }
        if (d.nose_bar) {   // เหล็กมุมจมูก 1 เส้นต่อขั้น ยาว กว้าง − 2·หุ้ม
          const dia = d.nose_bar[0], L1 = e.W - 2 * c;
          rebar(sx.id, dia, e.n * L1, LN(`${e.fid} เหล็กมุมจมูก`, `${e.n} ขั้น × ${N(L1)}`, e.n * L1, 'ม.'));
        }
        const tb = d.top_bar;   // ก้อน 7d: เหล็กบนสองปลาย k·Li + งอลง (½ ลึกคาน / เต็มความหนา) · กันร้าวใต้เหล็กบน
        if (tb && d.main_bar) {
          const [dia, sp] = d.main_bar, n = Math.floor(e.W / sp) + 1;
          tb.hook.forEach((hk, i) => { const L1 = tb.k * e.Li + hk; rebar(sx.id, dia, n * L1, LN(`${e.fid} เหล็กบนปลาย ${i + 1}`, `${n} เส้น × (${N(tb.k)} × ${N(e.Li)} + งอ ${N(hk)})`, n * L1, 'ม.'), d.kind); });
          if (d.dist_bar) { const [dia2, sp2] = d.dist_bar, n2 = Math.floor(tb.k * e.Li / sp2) + 1; rebar(sx.id, dia2, 2 * n2 * (e.W - 2 * c), LN(`${e.fid} กันร้าวใต้เหล็กบน`, `2 ปลาย × ${n2} เส้น × ${N(e.W - 2 * c)}`, 2 * n2 * (e.W - 2 * c), 'ม.'), d.kind); }
        }
      } else {
        if (d.main_bar) { const [dia, sp] = d.main_bar, n = Math.floor(e.wd / sp) + 1; rebar(sx.id, dia, n * e.al, barLn(`${e.lbl} เหล็กหลัก @${N(sp)}`, n, e.al), d.kind); }
        if (d.dist_bar) { const [dia, sp] = d.dist_bar, n = Math.floor(e.al / sp) + 1; rebar(sx.id, dia, n * (e.wd - 2 * c), barLn(`${e.lbl} เหล็กกันร้าว @${N(sp)}`, n, e.wd - 2 * c), d.kind); }
      }
    }
    // กำแพงกันดิน (= _retaining_walls ส่วนเหล็ก)
    for (const w of m.retaining_walls || []) {
      const L = w.length, H = w.H, tb = w.tb, B = w.B1 + w.B2, hw = H - tb, rb = w.rebar || {}, typ = w.type || 'cant';
      const p = typ === 'pile' ? w.piles : null;
      if (p && p.kind !== 'bored' && p.dowel) { const npl = retainPileN(w), [nd, dd, ld] = p.dowel; rebar(w.id, dd, npl * nd * ld, LN('เหล็กเดือยหัวเข็ม', `${npl} ต้น × ${Math.trunc(nd)} เส้น × ${N(ld)}`, npl * nd * ld, 'ม.')); }
      if (typ === 'L' || typ === 'pile') {   // ชีต yut (= takeoff.py _retain_new_rebar)
        const nL = sp => Math.floor(L / sp) + 1;
        if (rb.wall) { const [dia, sp] = rb.wall, n = nL(sp);
          if (rb.wall.length > 2) { const ln = tb - c + rb.wall[2]; rebar(w.id, dia, n * ln, LN(`เหล็กยืนผนังด้านดิน (ช่วงล่าง) @${N(sp)}`, `${n} เส้น × (${N(tb)} − ${N(c)} + ${N(rb.wall[2])})`, n * ln, 'ม.')); }
          else rebar(w.id, dia, n * (H - 2 * c), barLn(`เหล็กยืนผนังด้านดิน @${N(sp)}`, n, H - 2 * c)); }
        if (rb.mid) { const [dia, sp, fr] = rb.mid, n = nL(sp), ln = hw - c - fr; rebar(w.id, dia, n * ln, LN(`เหล็กยืนผนังด้านดินช่วงบน @${N(sp)}`, `${n} เส้น × (${N(hw)} − ${N(c)} − ${N(fr)})`, n * ln, 'ม.')); }
        if (rb.out) { const [dia, sp] = rb.out, n = nL(sp); rebar(w.id, dia, n * (H - 2 * c), barLn(`เหล็กยืนผนังด้านนอก @${N(sp)}`, n, H - 2 * c)); }
        if (rb.horiz) { const [dia, sp] = rb.horiz, n = Math.floor(hw / sp) + 1; rebar(w.id, dia, n * (L - 2 * c), barLn(`เหล็กนอนผนัง @${N(sp)}`, n, L - 2 * c)); }
        for (const [k, lbl] of [['heel', 'เหล็กบนฐาน'], ['base', 'เหล็กล่างฐาน']]) if (rb[k]) { const [dia, sp] = rb[k], n = nL(sp); rebar(w.id, dia, n * (B - 2 * c), barLn(`${lbl} @${N(sp)}`, n, B - 2 * c)); }
        if (rb.temp) { const [dia, sp] = rb.temp, n = Math.floor(B / sp) + 1; rebar(w.id, dia, n * (L - 2 * c), barLn(`เหล็กกันร้าวฐานตามยาว @${N(sp)}`, n, L - 2 * c)); }
        setTask(w.id, 'footing');
        continue;
      }
      if (rb.wall) { const [dia, sp] = rb.wall, n = Math.floor(L / sp) + 1; rebar(w.id, dia, n * (H - 2 * c), barLn(`เหล็กยืนผนัง @${N(sp)}`, n, H - 2 * c)); }
      if (rb.base) { const [dia, sp] = rb.base, n = Math.floor(L / sp) + 1; rebar(w.id, dia, n * (B - 2 * c), barLn(`เหล็กฐาน @${N(sp)}`, n, B - 2 * c)); }
      if (rb.heel) { const [dia, sp] = rb.heel, n = Math.floor(L / sp) + 1; rebar(w.id, dia, n * (B - 2 * c), barLn(`เหล็กบนส้นฐาน @${N(sp)}`, n, B - 2 * c)); }
      if (rb.temp) { const [dia, sp] = rb.temp, a = Math.floor(hw / sp) + 1, b = (Math.floor(B / sp) + 1) * (rb.heel ? 2 : 1); rebar(w.id, dia, (a + b) * (L - 2 * c), LN(`เหล็กกันร้าวตามยาว @${N(sp)} ผนัง + ฐาน${rb.heel ? ' (บน+ล่าง)' : ''}`, `(${a} + ${b}) เส้น × ${N(L - 2 * c)}`, (a + b) * (L - 2 * c), 'ม.')); }
      setTask(w.id, 'footing');
    }
    // เหล็กเสริมรายการย่อย (= _extra_bars): {label, dia, a, b, n, step}
    for (const sec of ['supports', 'members', 'slabs', 'stairs']) for (const [key, e] of Object.entries(design[sec] || {})) {
      if (!e || typeof e !== 'object') continue;
      const lst = e.extra_bars || (e.rebar || {}).extra_bars || [], sid = sec === 'stairs' ? key.split('#')[0] : key;
      const grp = new Map();   // เส้นที่ป้าย+ขนาด+ความยาวเท่ากัน รวมเป็นบรรทัดเดียว
      for (const it of lst) {
        const n = Math.trunc(it.n || 1), L = Math.hypot(it.b[0] - it.a[0], it.b[1] - it.a[1], it.b[2] - it.a[2]), k = rebar(sid, it.dia, n * L, null, it.kind); if (k === null) continue;
        const lb = it.label || 'เหล็กเสริมเพิ่ม', gk = JSON.stringify([k, lb, N(L)]); if (!grp.has(gk)) grp.set(gk, { k, lb, ln: N(L), n: 0, tot: 0 });
        const e2 = grp.get(gk); e2.n += n; e2.tot += n * L;
      }
      for (const { k, lb, ln, n, tot } of grp.values()) { const ck2 = k + '|' + sid; if (!rebarCalc.has(ck2)) rebarCalc.set(ck2, []); rebarCalc.get(ck2).push(LN(lb, `${n} เส้น × ${ln}`, tot, 'ม.')); }
    }
    // รวมเป็นรายการ (= _rebar_items) — แยกแถวตามกลุ่มงาน (slab.work เช่น septic = งานถังบำบัด) เหมือน takeoff.py
    const WORK_NAME = { septic: 'งานถังบำบัด' }, srcWork = new Map();
    for (const s of m.slabs || []) if (WORK_NAME[s.work]) srcWork.set(s.id, s.work);
    const works = [null, ...[...new Set([...srcWork.values()])].sort()];
    for (const wk of works) {
    const sfx = k => wk ? `${k}_${wk}` : k, nm = n => wk ? `${n} (${WORK_NAME[wk]})` : n;
    const sel = per => new Map([...per].filter(([mid]) => (srcWork.get(mid) || null) === wk));
    let totalKg = 0; const twCalc = [], allParts = new Map();
    const rkDia = k => typeof k === 'string' ? +k.slice(2) : k;
    for (const rk of [...rebarLen.keys()].sort((a, b) => (rkDia(a) - rkDia(b)) || (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0))) {
      const dia = rkDia(rk), per = sel(rebarLen.get(rk)); if (!per.size) continue; const L = [...per.values()].reduce((a, v) => a + v, 0), kg = L * kgm(dia);
      const w = REBAR_WASTE[dia] !== undefined ? REBAR_WASTE[dia] : 0.15, kind = typeof rk === 'string' ? rk.slice(0, 2) : (RB_SIZES.has(dia) ? 'RB' : 'DB'), grade = kind === 'RB' ? 'SR24' : 'SD40';
      const it = add(sfx(`rebar_${kind}${dia}`), nm(`เหล็กเสริม ${grade} (${kind}) Ø ${dia} มม.`), 'กก.', kg, null, 'rebar', `ยาวรวม ${f2(L)} ม. × ${kgm(dia).toFixed(3)} กก./ม.`);
      it.waste = w; it.from = [...per.keys()];
      it.by_src = new Map([...per].map(([mid, ln]) => [mid, ln * kgm(dia)]));
      it.calc = Object.fromEntries([...per].map(([mid, ln]) => [mid, (rebarCalc.get(rk + '|' + mid) || []).concat([LN('รวม', `ยาว ${N(ln)} × (${dia} × ${dia} / 162) กก./ม.`, ln * kgm(dia), 'กก.')])]));
      it.parts = new Map();
      for (const [mid, ln] of per) {
        const t = srcTask.get(mid) || 'rebar';
        if (!it.parts.has(t)) it.parts.set(t, { q: 0, from: [] });
        const pt = it.parts.get(t); pt.q += ln * kgm(dia); pt.from.push(mid);
        if (!allParts.has(t)) allParts.set(t, { q: 0, from: [] });
        allParts.get(t).q += ln * kgm(dia) * (1 + w);
      }
      totalKg += kg * (1 + w); twCalc.push([kind + dia, kg, w]);
    }
    if (totalKg) {
      const f = st.tie_wire_per_ton / 1000.0;
      const it = add(sfx('tie_wire'), nm('ลวดผูกเหล็ก'), 'กก.', totalKg * f, null, 'rebar', '30 กก. ต่อเหล็กเสริม 1,000 กก. (คิดจากน้ำหนักรวมเผื่อ)');
      it.parts = new Map([...allParts].map(([t, v]) => [t, { q: v.q * f, from: [] }]));
      const ws = new Map();
      for (const [rk, per] of rebarLen) { const dia = typeof rk === 'string' ? +rk.slice(2) : rk; for (const [mid, ln] of sel(per)) ws.set(mid, (ws.get(mid) || 0) + ln * kgm(dia) * (1 + (REBAR_WASTE[dia] !== undefined ? REBAR_WASTE[dia] : 0.15)) * f); }
      it.by_src = ws; it.from = [...ws.keys()];
      it.calc_sum = twCalc.map(([lb, kg, w]) => LN(lb, `เหล็ก ${N(kg)} × รวมเผื่อ ${N(1 + w)} × ${N(st.tie_wire_per_ton)} / 1000`, kg * (1 + w) * f, 'กก.'));
    }
    }
    // แถวผลลัพธ์ (= Takeoff.result)
    const rows = [...items.values()].map(it => {
      const qty = r2(it.qty_net * (1 + it.waste));
      const row = { key: it.key, group_code: GROUP, group: GROUP_NAME, name: it.name, unit: it.unit, qty, qty_net: r2(it.qty_net), waste: it.waste,
        waste_included: !!it.waste, from: it.from, task: it.task, status: 'computed', src: SRC };
      if (it.note) row.note = it.note;
      const bs = Object.fromEntries([...it.by_src].filter(([, v]) => v).map(([k, v]) => [k, rnd4(v)]));
      if (Object.keys(bs).length) row.by_src = bs;
      if (it.calc && Object.keys(it.calc).length) row.calc = it.calc;
      if (it.calc_sum) row.calc_sum = it.calc_sum;
      const parts = [...it.parts], tot = parts.reduce((a, [, v]) => a + v.q, 0);
      if (tot > 0) {
        row.by_task = Object.fromEntries(parts.map((e, i) => [e, i]).sort((A, B) => (B[0][1].q - A[0][1].q) || (A[1] - B[1])).map(([[t, v]]) => [t, { share: rnd4(v.q / tot), from: v.from }]));
        row.task = Object.keys(row.by_task)[0];
      }
      return row;
    });
    return rows;
  }
  /** จำนวนเข็มกำแพงกันดินบนเข็ม = แถว × (ปัดขึ้น(ยาว/@) + 1) (Earth 2 ธ.ค. 2569) */
  function retainPileN(w) { const p = w.piles || {}; return Math.trunc(p.rows || 2) * (Math.ceil(w.length / p.at - 1e-9) + 1); }
  /** รายการเสาเข็ม (หมวด 1.1.5) = takeoff.py _footings ส่วน piles */
  const PILE_GROUP = '1.1.5', PILE_GROUP_NAME = 'งานเสาเข็มคอนกรีตอัดแรง';
  function boredPileItem(p) {
    const dia = +(p.size || 0), ln = +p.length;
    let name = `เสาเข็มเจาะ ขนาด ศก. ${f2(dia)} ม. ยาว ${f2(ln)} ม.`, key = `pile_bored_${g(dia)}_${g(ln)}`;
    if (p.bars) { const n = Math.trunc(p.bars[0]), d = p.bars[1]; name += ` ${n}-DB${g(d)}`; key += `_${n}DB${g(d)}`; }
    if (p.tie) { const [d, sp] = p.tie; name += ` ปลอก RB${g(d)} @ ${f2(sp)} ม.`; key += `_RB${g(d)}@${g(sp)}`; }
    if (p.dowel) { const n = Math.trunc(p.dowel[0]), d = p.dowel[1], L = p.dowel[2]; name += ` ${n}-DB${g(d)} L=${f2(L)} ม.`; key += `_${n}DB${g(d)}L${g(L)}`; }
    return { key, name };
  }
  function computePiles(m) {
    const levels = new Map(); (m.levels || []).forEach(l => levels.set(l.name, l.z));
    const GL = levels.has('GL') ? levels.get('GL') : 0.0, items = new Map();
    const add = (key, name, qty, src, calc) => {
      let it = items.get(key); if (!it) items.set(key, it = { key, name, q: 0, from: [], by: new Map(), calc: {} });
      (it.calc[src] = it.calc[src] || []).push(calc);
      it.q += qty; if (!it.from.includes(src)) it.from.push(src); it.by.set(src, (it.by.get(src) || 0) + qty);
    };
    for (const f of m.supports || []) {
      if (!['spread', 'pile_cap'].includes(f.kind) || GL - f.bottom <= 0) continue;
      const p = f.piles; if (!p) continue;
      const cl = LN('', N(p.n), p.n, 'ต้น');
      if (p.kind === 'bored') { const b = boredPileItem(p); add(b.key, b.name, p.n, f.id, cl); }
      else { add(`pile_${p.type}_${g(p.length)}`, `เสาเข็ม ${p.type} ยาว ${g(p.length)} ม.`, p.n, f.id, cl); add('pile_drive', 'งานตอกเสาเข็มคอนกรีตอัดแรง', p.n, f.id, cl); }
      add('pile_cut', 'งานสกัดหัวเสาเข็ม', p.n, f.id, cl);
    }
    for (const w of m.retaining_walls || []) {   // กำแพงบนเข็ม (= takeoff.py _retaining_walls)
      const p = w.type === 'pile' ? w.piles : null; if (!p) continue;
      const n = retainPileN(w), cl = LN('', `${Math.trunc(p.rows || 2)} แถว × (ปัดขึ้น(ยาว ${N(w.length)} / ระยะ ${N(p.at)}) + 1)`, n, 'ต้น');
      if (p.kind === 'bored') { const b = boredPileItem(p); add(b.key, b.name, n, w.id, cl); }
      else { add(`pile_${p.type}_${g(p.length)}`, `เสาเข็ม ${p.type} ยาว ${g(p.length)} ม.`, n, w.id, cl); add('pile_drive', 'งานตอกเสาเข็มคอนกรีตอัดแรง', n, w.id, cl); }
      add('pile_cut', 'งานสกัดหัวเสาเข็ม', n, w.id, cl);
    }
    return [...items.values()].map(it => {
      const q = it.q, qty = Math.abs(q - Math.round(q)) < 1e-6 ? Math.round(q) : Math.ceil(q - 1e-9);
      return { key: it.key, group_code: PILE_GROUP, group: PILE_GROUP_NAME, name: it.name, unit: 'ต้น', qty, qty_net: r2(q), waste: 0, waste_included: false,
        from: it.from, task: 'footing', status: 'computed', src: SRC, by_src: Object.fromEntries([...it.by].filter(([, v]) => v).map(([k, v]) => [k, rnd4(v)])), calc: it.calc,
        by_task: { footing: { share: 1, from: it.from } } };
    });
  }
  /** เพลทหัวเสาและสลักยึด (หมวด 1.1.10) = takeoff.py _plates */
  const STEEL_GROUP = '1.1.10', STEEL_GROUP_NAME = 'งานโครงสร้างเหล็กรูปพรรณ';
  function computePlates(m) {
    const items = new Map();
    const add = (key, name, unit, qty, src, count, calc) => {
      let it = items.get(key); if (!it) items.set(key, it = { key, name, unit, q: 0, from: [], by: new Map(), count, calc: {} });
      it.q += qty; if (!it.from.includes(src)) it.from.push(src); it.by.set(src, (it.by.get(src) || 0) + qty);
      if (calc) (it.calc[src] = it.calc[src] || []).push(calc);
    };
    for (const [pid, e] of Object.entries((m.design || {}).plates || {})) {
      if (e.plate) { const [B, L, t] = e.plate, kg = B * L * t * 7.85e-6; add(`plate_${g(t)}`, `เหล็กแผ่น หนา ${g(t)} มม.`, 'กก.', kg, pid, false, LN('', `${N(B / 1000)} × ${N(L / 1000)} × หนา ${N(t / 1000, 6)} × 7850 กก./ลบ.ม.`, kg, 'กก.')); }
      if (e.bolts) { const n = Math.trunc(e.bolts[0]), dia = e.bolts[1], La = e.bolts[2]; add(`abolt_${g(dia)}_${g(La)}`, `สลักเกลียวยึด (Anchor bolt) Ø ${g(dia)} มม. ฝังลึก ${g(La)} ซม.`, 'ตัว', n, pid, true); }
    }
    return [...items.values()].map(it => {
      const q = it.q, qty = it.count ? (Math.abs(q - Math.round(q)) < 1e-6 ? Math.round(q) : Math.ceil(q - 1e-9)) : r2(q);
      const row = { key: it.key, group_code: STEEL_GROUP, group: STEEL_GROUP_NAME, name: it.name, unit: it.unit, qty, qty_net: r2(q), waste: 0, waste_included: false,
        from: it.from, task: 'roof_frame', status: 'computed', src: SRC, by_src: Object.fromEntries([...it.by].filter(([, v]) => v).map(([k, v]) => [k, rnd4(v)])) };
      if (Object.keys(it.calc).length) row.calc = it.calc;
      row.by_task = { roof_frame: { share: 1, from: it.from } };
      return row;
    });
  }
  /** แถวที่เว็บคิดเองนอกหมวดเหล็ก (= takeoff.py): แผ่นพลาสติกรองพื้น (pe_sheet) · บันได (_stair) · กำแพงกันดิน (_retain) — ลำดับเดียวกับ Python */
  const EXTRA_RE = /^pe_sheet$|_(retain|stair)$/;
  const GROUP_NAMES = { '1.1.2': 'งานขุดดิน', '1.1.4': 'งานวัสดุรองฐานราก', '1.1.7': 'งานไม้แบบหล่อคอนกรีต', '1.1.12': 'งานคอนกรีต' };
  const XDEF = { lean_thk: 0.05, sand_thk: 0.05, sand_waste: 0.25, excav_waste: 0.30, excav_deep: 2.0, excav_deep_margin: 0.50, pipe_waste: 0.10 };
  /** งานโครงสร้างตามระดับของชิ้น (lift:<ชื่อระดับ> ของปลายบน) — ตรง takeoff.py lift() */
  function liftOf(m, x, nodes, levels) {
    let lv = x.level;
    if (!lv) {
      const a = nodes[x.i], b = nodes[x.j], n = b.z > a.z ? b : a;
      lv = n.level;
      if (!lv) { let best = null, bd = Infinity; for (const [k, z] of levels) { const d = Math.abs(z - n.z); if (d < bd) { bd = d; best = k; } } lv = best === null ? '?' : best; }
    }
    return 'lift:' + lv;
  }
  /** งานของพื้น: task ที่ระบุ → ระดับที่ระบุ → งานโครงสร้างระดับสูงสุดที่ไม่เกินหลังพื้น + 0.20 (ตรง takeoff.py slab_lift · M3 22 พ.ย. 2569: เดิมเว็บใส่ 'slab') */
  function slabTaskOf(m, s) {
    if (s.task) return s.task;
    if (s.level) return 'lift:' + s.level;
    const nodes = Object.fromEntries((m.nodes || []).map(n => [n.id, n])), levels = new Map(); (m.levels || []).forEach(l => levels.set(l.name, l.z));
    const lifts = [...new Set((m.members || []).filter(x => ['beam', 'tie_beam', 'column'].includes(x.type)).map(x => liftOf(m, x, nodes, levels)))];
    const lz = lifts.map(t => [levels.has(t.slice(5)) ? levels.get(t.slice(5)) : 0.0, t]).sort((a, b) => a[0] - b[0]);
    const ok = lz.filter(([z]) => z <= s.top + 0.20 + 1e-6).map(v => v[1]);
    return ok.length ? ok[ok.length - 1] : (lz.length ? lz[0][1] : 'slab');
  }
  function computeExtras(m) {
    const st = Object.assign({}, XDEF, ((m.quantities || {}).settings) || {});
    const mats = Object.fromEntries((m.materials || []).map(x => [x.id, x])), items = new Map(), design = m.design || {};
    const levels = new Map(); (m.levels || []).forEach(l => levels.set(l.name, l.z));
    const GL = levels.has('GL') ? levels.get('GL') : 0.0;
    const conc = id => { const mt = mats[id] || {}, fc = mt.fc; return [fc ? `คอนกรีตโครงสร้าง f'c ${g(fc)} ksc (${mt.specimen === 'cylinder' ? 'ทรงกระบอก' : 'ลูกบาศก์'})` : 'คอนกรีตโครงสร้าง', `conc_${id === undefined || id === null ? 'None' : id}`]; };
    const add = (code, key, name, unit, qty, src, task, calc, waste = 0) => {
      const k = code + '|' + key; let it = items.get(k);
      if (!it) items.set(k, it = { code, key, name, unit, q: 0, waste, from: [], by: new Map(), calc: {}, task, parts: new Map() });
      it.q += qty; if (!it.from.includes(src)) it.from.push(src); it.by.set(src, (it.by.get(src) || 0) + qty);
      if (calc) (it.calc[src] = it.calc[src] || []).push(calc);
      const t = task || 'other'; if (!it.parts.has(t)) it.parts.set(t, { q: 0, from: [] });
      const pt = it.parts.get(t); pt.q += qty; if (!pt.from.includes(src)) pt.from.push(src);
      return it;
    };
    for (const s of m.slabs || []) {
      if (s.kind === 'cast' || s.kind === 'precast' || !s.pe_sheet) continue;
      const A = polyArea(s.polygon), lt = slabTaskOf(m, s);
      add('1.1.4', 'pe_sheet', 'แผ่นพลาสติกรองใต้พื้น (Polyethylene)', 'ตร.ม.', A, s.id, lt, LN('', Q.poly(s.polygon)[0], A, 'ตร.ม.', 'ไม่คิดเผื่อทับซ้อน'));
    }
    const defConc = ((m.materials || []).find(x => x.kind === 'concrete') || {}).id;
    for (const sx of m.stairs || []) {
      const [name, key] = conc(sx.material || defConc);
      for (const e of stairParts(sx, design, levels)) {
        if (e.kind === 'flight') {
          const side = e.Li * e.t + e.Lh * e.H / (2 * e.n), vol = e.W * side, fw = e.W * e.Li + e.H * e.W + 2 * side, sde = `ท้อง ${N(e.Li)} × ${N(e.t)} + ขั้น ${N(e.Lh)} × ${N(e.H)} / (2 × ${e.n})`;
          add('1.1.12', key + '_stair', name + ' (บันได)', 'ลบ.ม.', vol, sx.id, e.lt, LN(e.fid, `กว้าง ${N(e.W)} × (${sde})`, vol, 'ลบ.ม.'));
          add('1.1.7', 'formwork_stair', 'ไม้แบบหล่อคอนกรีต (บันได)', 'ตร.ม.', fw, sx.id, e.lt, LN(e.fid, `ท้อง ${N(e.W)} × ${N(e.Li)} + ลูกตั้ง ${N(e.H)} × ${N(e.W)} + ข้าง 2 × (${sde})`, fw, 'ตร.ม.'));
        } else {
          const A = e.al * e.wd, P = 2 * (e.al + e.wd);
          add('1.1.12', key + '_stair', name + ' (บันได)', 'ลบ.ม.', A * e.t, sx.id, e.lt, LN(e.lbl, `${N(e.al)} × ${N(e.wd)} × หนา ${N(e.t)}`, A * e.t, 'ลบ.ม.'));
          add('1.1.7', 'formwork_stair', 'ไม้แบบหล่อคอนกรีต (บันได)', 'ตร.ม.', A + P * e.t, sx.id, e.lt, LN(e.lbl, `ท้อง ${N(e.al)} × ${N(e.wd)} + ขอบ 2 × (${N(e.al)} + ${N(e.wd)}) × ${N(e.t)}`, A + P * e.t, 'ตร.ม.'));
        }
      }
    }
    for (const w of m.retaining_walls || []) {
      const L = w.length, H = w.H, tb = w.tb, tw = w.tw, B = w.B1 + w.B2, hw = H - tb;
      if (w.bottom !== undefined && w.bottom !== null && GL - w.bottom > 0) {
        const depth = GL - w.bottom;
        if (depth <= st.excav_deep) { const exc = B * L * depth; add('1.1.2', 'excav_retain', 'งานขุดดินฐานรากและถมคืน (ลึกไม่เกิน 2.00 ม.) (กำแพงกันดิน)', 'ลบ.ม.', exc, w.id, 'footing', LN('', `ฐาน ${N(B)} × ยาว ${N(L)} × ลึก ${N(depth)}`, exc, 'ลบ.ม.'), st.excav_waste); }
        else { const mg = st.excav_deep_margin, dd = depth + st.sand_thk + st.lean_thk, exc = (B + 2 * mg) * (L + 2 * mg) * dd;
          add('1.1.2', 'excav_deep_retain', 'งานขุดดินฐานรากและถมคืน (ลึกเกิน 2.00 ม.) (กำแพงกันดิน)', 'ลบ.ม.', exc, w.id, 'footing', LN('', `(ฐาน ${N(B)} + 2 × ${N(mg)}) × (ยาว ${N(L)} + 2 × ${N(mg)}) × ลึก ${N(dd)}`, exc, 'ลบ.ม.')); }
      }
      add('1.1.4', 'sand_base_retain', 'ทรายรองใต้ฐานราก (บดอัดแรงคน) (กำแพงกันดิน)', 'ลบ.ม.', B * L * st.sand_thk, w.id, 'footing', LN('', `ฐาน ${N(B)} × ยาว ${N(L)} × หนา ${N(st.sand_thk)}`, B * L * st.sand_thk, 'ลบ.ม.'), st.sand_waste);
      add('1.1.12', 'lean_conc_retain', 'คอนกรีตหยาบรองใต้ฐานราก (1:3:5) (กำแพงกันดิน)', 'ลบ.ม.', B * L * st.lean_thk, w.id, 'footing', LN('', `ฐาน ${N(B)} × ยาว ${N(L)} × หนา ${N(st.lean_thk)}`, B * L * st.lean_thk, 'ลบ.ม.'));
      const [name, key] = conc(w.material), t1 = (w.type === 'L' || w.type === 'pile') ? Math.min(w.t1 || tw, tw) : tw;   // ผนังสอบ (เฉพาะแบบชิดเขต/บนเข็ม)
      if (t1 < tw) {
        const vol = L * (hw * (t1 + tw) / 2 + B * tb), sl = Math.hypot(hw, tw - t1), fw = L * (hw + sl + 2 * tb) + 2 * (hw * (t1 + tw) / 2 + B * tb), sce = `ผนังสอบ ${N(hw)} × (${N(t1)} + ${N(tw)}) / 2 + ฐาน ${N(B)} × ${N(tb)}`;
        add('1.1.12', key + '_retain', name + ' (กำแพงกันดิน)', 'ลบ.ม.', vol, w.id, 'footing', LN('', `ยาว ${N(L)} × (${sce})`, vol, 'ลบ.ม.'));
        add('1.1.7', 'formwork_retain', 'ไม้แบบหล่อคอนกรีต (กำแพงกันดิน)', 'ตร.ม.', fw, w.id, 'footing', LN('', `ยาว ${N(L)} × (ด้านนอก ${N(hw)} + ด้านดินเอียง ${N(sl)} + ขอบฐาน 2 × ${N(tb)}) + หัวท้าย 2 × (${sce})`, fw, 'ตร.ม.'));
      } else {
        const vol = L * (hw * tw + B * tb), fw = L * (2 * hw + 2 * tb) + 2 * (hw * tw + B * tb), sce = `ผนัง ${N(hw)} × ${N(tw)} + ฐาน ${N(B)} × ${N(tb)}`;
        add('1.1.12', key + '_retain', name + ' (กำแพงกันดิน)', 'ลบ.ม.', vol, w.id, 'footing', LN('', `ยาว ${N(L)} × (${sce})`, vol, 'ลบ.ม.'));
        add('1.1.7', 'formwork_retain', 'ไม้แบบหล่อคอนกรีต (กำแพงกันดิน)', 'ตร.ม.', fw, w.id, 'footing', LN('', `ยาว ${N(L)} × (ผนัง 2 × ${N(hw)} + ขอบฐาน 2 × ${N(tb)}) + หัวท้าย 2 × (${sce})`, fw, 'ตร.ม.'));
      }
      const gv = w.gravel;   // 7e: หินกรองหลังผนัง · รูระบายน้ำ (= takeoff.py)
      if (gv && +gv.t > 0 && +gv.h > 0) { const v = gv.t * gv.h * L; add('1.1.4', 'gravel_retain', `${gv.name || 'หินย่อย'} กรองน้ำหลังผนัง (กำแพงกันดิน)`, 'ลบ.ม.', v, w.id, 'footing', LN('', `หนา ${N(gv.t)} × สูง ${N(gv.h)} × ยาว ${N(L)}`, v, 'ลบ.ม.')); }
      const wp = w.weep;
      if (wp && +wp.n > 0) {
        const Lp = wp.n * tw, mt = wp.mat || 'PVC ชั้น 8.5', dd = wp.dia || '2"', pw = st.pipe_waste;
        const it = add('1.1.4', 'weep_retain', `ท่อ${mt} ⌀ ${dd} รูระบายน้ำ (กำแพงกันดิน)`, 'ม.', Lp, w.id, 'footing', LN('', `${N(wp.n)} รู × ผนังหนา ${N(tw)}`, Lp, 'ม.'), pw);
        it.spec = { t: 'pipe', sys: 'drain', mat: mt, dia: dd };
      }
    }
    return [...items.values()].map(it => {
      const row = { key: it.key, group_code: it.code, group: GROUP_NAMES[it.code] || '', name: it.name, unit: it.unit, qty: r2(it.q * (1 + it.waste)), qty_net: r2(it.q), waste: it.waste,
        waste_included: !!it.waste, from: it.from, task: it.task, status: 'computed', src: SRC };
      const bs = Object.fromEntries([...it.by].filter(([, v]) => v).map(([k, v]) => [k, rnd4(v)])); if (Object.keys(bs).length) row.by_src = bs;
      if (Object.keys(it.calc).length) row.calc = it.calc;
      const cm = /^conc_(.+?)(?:_retain|_stair)?$/.exec(it.key), cmt = cm && mats[cm[1]];   // ผูกราคาคอนกรีตตามกำลัง
      if (cmt && cmt.fc) row.spec = { t: 'conc', fc: cmt.fc, specimen: cmt.specimen || 'cube' };
      if (it.spec) row.spec = it.spec;
      const parts = [...it.parts], tot = parts.reduce((a, [, v]) => a + v.q, 0);
      if (tot > 0) { row.by_task = Object.fromEntries(parts.map((e, i) => [e, i]).sort((A, B) => (B[0][1].q - A[0][1].q) || (A[1] - B[1])).map(([[t, v]]) => [t, { share: rnd4(v.q / tot), from: v.from }])); row.task = Object.keys(row.by_task)[0]; }
      return row;
    });
  }
  const computeRetain = computeExtras;   // ชื่อเดิม
  /** เปิดโมเดล: เติม/แทนแถวที่เว็บคิดเอง (ไฟล์จาก takeoff.py รุ่นเก่ายังไม่มีพลาสติก/บันได/งานขุดกำแพง) */
  function applyExtras(m) { const q = m.quantities; if (q && Array.isArray(q.items)) replaceExtras(q, computeExtras(m)); }
  function replaceExtras(q, rows) {
    const old = q.items.filter(r => EXTRA_RE.test(r.key)), oldRef = Object.fromEntries(old.map(r => [r.key, r.price_ref]));
    q.items = q.items.filter(r => !EXTRA_RE.test(r.key));
    for (const r0 of rows) {
      const r = oldRef[r0.key] ? Object.assign(r0, { price_ref: oldRef[r0.key] }) : r0, gi = GROUP_ORDER.indexOf(r.group_code);
      let last = -1; q.items.forEach((x, i) => { if (x.group_code === r.group_code) last = i; });
      if (r.key === 'pe_sheet') { const w = q.items.findIndex(x => x.group_code === r.group_code && /_septic$/.test(x.key)); if (w >= 0) last = w - 1; }   // takeoff.py คิดพื้นก่อนงานถังบำบัด (แถว _septic อยู่หลังแผ่นพลาสติก)
      let at = last >= 0 ? last + 1 : q.items.findIndex(x => { const k = GROUP_ORDER.indexOf(x.group_code); return (k < 0 ? 99 : k) > gi; });
      if (at < 0) at = q.items.length;
      q.items.splice(at, 0, r);
    }
  }
  function replaceGroup(q, code, rows) {
    const old = q.items.filter(r => r.group_code === code), oldRef = Object.fromEntries(old.map(r => [r.key, r.price_ref]));
    rows = rows.map(r => oldRef[r.key] ? Object.assign(r, { price_ref: oldRef[r.key] }) : r);
    const firstOld = q.items.findIndex(r => r.group_code === code), rest = q.items.filter(r => r.group_code !== code), gi = GROUP_ORDER.indexOf(code);
    let at = firstOld >= 0 ? q.items.slice(0, firstOld).filter(r => r.group_code !== code).length : rest.findIndex(r => { const k = GROUP_ORDER.indexOf(r.group_code); return (k < 0 ? 99 : k) > gi; });
    if (at < 0) at = rest.length;
    q.items = rest.slice(0, at).concat(rows, rest.slice(at));
    return { rows, before: old.length };
  }
  /** แทนแถวหมวด 1.1.9 (เหล็กเสริม) และ 1.1.5 (เสาเข็ม) ใน quantities.items ด้วยผลใหม่ (คง price_ref เดิมของ key เดียวกัน) */
  function apply(m, by) {
    const q0 = m.quantities; if (q0 && Array.isArray(q0.items)) { replaceGroup(q0, PILE_GROUP, computePiles(m)); replaceGroup(q0, STEEL_GROUP, computePlates(m)); replaceExtras(q0, computeExtras(m)); }
    return applyRebar(m, by);
  }
  function applyRebar(m, by) {
    const q = m.quantities; if (!q || !Array.isArray(q.items)) return { ok: false, error: 'โมเดลยังไม่มีปริมาณ (รัน tools/takeoff.py --write ครั้งแรกก่อน)' };
    const old = q.items.filter(r => r.group_code === GROUP), oldRef = Object.fromEntries(old.map(r => [r.key, r.price_ref]));
    const rows = compute(m).map(r => oldRef[r.key] ? Object.assign(r, { price_ref: oldRef[r.key] }) : r);
    const rest = q.items.filter(r => r.group_code !== GROUP), gi = GROUP_ORDER.indexOf(GROUP);
    let at = rest.findIndex(r => { const k = GROUP_ORDER.indexOf(r.group_code); return (k < 0 ? 99 : k) > gi; });
    if (at < 0) at = rest.length;
    q.items = rest.slice(0, at).concat(rows, rest.slice(at));
    q.rebar_by = by || 'web';
    return { ok: true, rows, before: old.length };
  }

  // ---- hash แบบเดียวกับ tools/validate.py canonical_hash (json.dumps sort_keys, separators (",",":"), ensure_ascii=False)
  function pyJson(v) {
    if (v === null || v === undefined) return 'null';
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    if (typeof v === 'number') return Number.isFinite(v) ? (Number.isInteger(v) ? String(v) : pyFloat(v)) : (v > 0 ? 'Infinity' : v < 0 ? '-Infinity' : 'NaN');
    if (typeof v === 'string') return JSON.stringify(v).replace(/[\u007f]/g, c => c);
    if (Array.isArray(v)) return '[' + v.map(pyJson).join(',') + ']';
    return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + pyJson(v[k])).join(',') + '}';
  }
  function pyFloat(x) {   // repr(float) ของ Python: เลขยกกำลังเมื่อ < 1e-4 หรือ ≥ 1e16
    const a = Math.abs(x);
    if (a !== 0 && (a < 1e-4 || a >= 1e16)) {
      let [m, e] = x.toExponential().split('e'); const n = +e;
      return m + 'e' + (n < 0 ? '-' : '+') + String(Math.abs(n)).padStart(2, '0');
    }
    return String(x);
  }
  async function sha16(text) {
    const buf = new TextEncoder().encode(text);
    if (typeof crypto !== 'undefined' && crypto.subtle) { const h = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16); }
    return require('crypto').createHash('sha256').update(Buffer.from(buf)).digest('hex').slice(0, 16);
  }
  const designHash = m => sha16(pyJson({ design: m.design === undefined ? null : m.design }));
  return { compute, computePiles, computePlates, computeRetain, computeExtras, applyExtras, EXTRA_RE, boredPileItem, apply, designHash, pyJson, sha16, GROUP,
    kit: { r2, g, f2, rnd4, pySum, polyArea, liftOf, slabTaskOf, GROUP_ORDER, SRC } };   // ใช้ร่วมกับ lib/buildtakeoff.js
});

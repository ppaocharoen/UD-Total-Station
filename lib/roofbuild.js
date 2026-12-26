/* UD Total Station — หลังคาเหล็กบนอาคารที่สร้างในเว็บ (meta.built): จั่วหรือเพิง · แท็บวิเคราะห์โครงสร้าง
 * ลงเป็นชิ้นส่วน หน้าตัด หลังคา (roofs) และน้ำหนักธรรมดาในโมเดล เว็บและ tools/sap_export.py จึงอ่านค่าเดียวกัน
 *
 * spec = { form: 'gable' | 'shed', ridge: 'X' | 'Y' แนวสัน (เพิง: แนวชายคา), low: '1' | '2' ด้านต่ำของเพิง (1 = ฝั่งพิกัดน้อย), pitch: องศา,
 *          ov: ชายคายื่นตามแนวลาด, og: ยื่นด้านจั่ว (ม. วัดราบจากแนวเสานอก), up: ยกใต้โครงเหล็กจากหลังคาน คสล. (ม.),
 *          sys: 'post' จันทันบนอะเสและดั้ง | 'truss' โครงถักทุกแนวเสา (จั่วเท่านั้น), heel: ความสูงปลายโครงถัก (ม.), panel: ช่วงโครงถักไม่เกิน (ม.),
 *          purlin, rafter (คอร์ดบนของโครงถัก), beam, post, chord (คอร์ดล่าง), web: ชื่อหน้าตัด · ps, rs: ระยะแป จันทันไม่เกิน (ม.),
 *          cover: 'metal_sheet' | 'cpac_tile' | …, ct: ความหนาแผ่น (มม. เฉพาะเมทัลชีท), cw: น้ำหนักวัสดุมุง (กก./ตร.ม. ชนิดอื่น), ceil: ฝ้าใต้จันทัน (กก./ตร.ม. ว่าง = ไม่มี) }
 * apply(m, spec, { lib })  สร้างแทนหลังคาเดิม → { err: [ข้อความ] } หรือ { n: { ชนิด: จำนวน }, kg, area, warn }
 * clear(m) · refresh(m, { lib }) หลังแก้โครงสร้าง → '' หรือเหตุที่ต้องเอาหลังคาออก · roofOf(m) → หลังคาที่สร้างไว้ หรือ null
 *
 * รูปทรง: วางบนกรอบเสาชั้นบนสุด · ทุกจุดที่แนวรับ (แนวเสาขนานสัน และแนวสัน) ตัดกับแนวเสาขวาง มีดั้งจากหัวเสาหรือหลังคาน คสล. ขึ้นไปรับอะเส/อกไก่
 *   จันทันวางบนหลังอะเส แบ่งท่อนที่แนวรับ · แปวางบนหลังจันทัน เส้นแรกห่างชายคา 0.05 ม. ตามกติกา tools/purlingen.py
 *   ชิ้นเหล็กต่อกับ คสล. เฉพาะที่ดั้ง (seat: 'steel' = ไม่ผูกปลายชิ้นกับคาน คสล. ที่อยู่ใกล้)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./loadedit.js'), require('./loadgen.js'), require('./steelsec.js'));
  else root.RoofBuild = factory(root.LoadEdit, root.LoadGen, root.SteelSec);
})(typeof self !== 'undefined' ? self : this, function (LoadEdit, LoadGen, SteelSec) {
  'use strict';
  const TOL = 0.005, ID = 'R1', PRE = /^SR-/, near = (a, b) => Math.abs(a - b) < TOL, r5 = v => { const r = Math.round(v * 1e5) / 1e5; return r === 0 ? 0 : r; }, r3 = v => Math.round(v * 1000) / 1000, byN = (a, b) => a - b;
  const uniq = A => { const o = []; for (const v of A.slice().sort(byN)) if (!o.length || v - o[o.length - 1] > TOL) o.push(v); return o; }, blank = v => v === undefined || v === null || String(v).trim() === '', num = v => (blank(v) ? NaN : Number(String(v).replace(/,/g, '')));
  const COVER = { metal_sheet: 'เมทัลชีท', cpac_tile: 'กระเบื้องคอนกรีต', ceramic_tile: 'กระเบื้องเซรามิก', fibre_cement: 'กระเบื้องลอน', shingle: 'ชิงเกิ้ล', upvc: 'uPVC', polycarbonate: 'โพลีคาร์บอเนต' };
  const defaults = () => ({ form: 'gable', ridge: 'X', low: '1', pitch: '', ov: 1, og: 1, up: 0, sys: 'post', heel: 0, panel: 1.2, purlin: 'C75x45x15x2.3', rafter: 'C125x50x20x3.2', beam: '2C125x50x20x3.2', post: '2C100x50x20x2.3', chord: 'BOX75x75x3.2', web: 'BOX50x50x2.3', ps: 1, rs: 1, cover: 'metal_sheet', ct: '', cw: '', ceil: '' });
  const FAM = { CL: 'lipped_C', C2: 'box', BOX: 'box' };
  /** ชื่อหน้าตัด → หน้าตัดในโมเดล หรือ null (รองรับ C, 2C ประกบคู่, กล่อง) */
  function section(name) {
    const d = SteelSec.parse(name), p = d && FAM[d.fam] ? SteelSec.props(name) : null; if (!p || !(p.w > 0)) return null; const b = (d.fam === 'C2' ? 2 : 1) * d.B / 1000, h = d.H / 1000, t = d.t / 1000;
    return { id: String(name).trim(), kind: 'cold_formed', shape: FAM[d.fam], name: String(name).trim(), b, h, dims: d.fam === 'CL' ? { h, b, c: d.C / 1000, t } : { h, b, t }, kg_m: r3(p.w), status: 'user' };
  }
  const roofOf = m => (m.roofs || []).find(r => r.gen) || null;

  // ------------------------------------------------------------------ กรอบเสาชั้นบนสุดและจุดรับ
  function frame(m) {
    const N = new Map(m.nodes.map(n => [n.id, n])), C = m.members.filter(x => x.type === 'column').map(x => { const a = N.get(x.i), b = N.get(x.j); return a.z > b.z ? a : b; }); if (!C.length) return null;
    const H = Math.max(...C.map(n => n.z)), top = C.filter(n => near(n.z, H)), beams = m.members.filter(x => x.type === 'beam').map(x => [N.get(x.i), N.get(x.j)]).filter(([a, b]) => near(a.z, H) && near(b.z, H));
    const on = ([a, b], x, y) => { const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy, t = ((x - a.x) * dx + (y - a.y) * dy) / L2; return t > -1e-6 && t < 1 + 1e-6 && Math.hypot(a.x + t * dx - x, a.y + t * dy - y) < TOL; };
    /** จุดรับที่ (x, y): หัวเสา จุดเดิม หรือจุดใหม่บนคาน คสล. · ไม่มีอะไรรับ = null */
    const seat = (x, y) => { const c = top.find(n => near(n.x, x) && near(n.y, y)); if (c) return { x: c.x, y: c.y, node: c.id }; const b = beams.find(q => on(q, x, y)); if (!b) return null; const n = m.nodes.find(q => near(q.x, x) && near(q.y, y) && near(q.z, H)); return n ? { x: n.x, y: n.y, node: n.id } : { x, y, node: '' }; };
    return { H, X: uniq(top.map(n => n.x)), Y: uniq(top.map(n => n.y)), seat };
  }

  // ------------------------------------------------------------------ ตรวจค่าที่กรอก
  function read(s, lib) {
    const err = [], v = {}, val = (k, t, lo, hi, req) => { const q = num(s[k]); if (blank(s[k])) err.push(`${t}: ยังไม่ได้กรอก${req || ''}`); else if (!(q >= lo && q <= hi)) err.push(`${t}: ต้องอยู่ระหว่าง ${lo} ถึง ${hi}`); v[k] = q; return q; };
    const gable = s.form === 'gable', truss = gable && s.sys === 'truss'; if (!gable && s.form !== 'shed') err.push('เลือกรูปหลังคา'); if (!gable && s.sys === 'truss') err.push('โครงถักใช้ได้กับหลังคาจั่วเท่านั้น');
    val('pitch', 'ความชัน (องศา)', gable ? 3 : 1, gable ? 60 : 30); val('ov', 'ชายคายื่น (ม.)', 0, 3, ' (ไม่มีให้ใส่ 0)'); val('og', 'ยื่นด้านข้าง (ม.)', 0, 3, ' (ไม่มีให้ใส่ 0)'); val('up', 'ยกโครงจากหลังคาน (ม.)', 0, 3, ' (ไม่มีให้ใส่ 0)'); val('ps', 'ระยะแป (ม.)', 0.2, 3);
    if (truss) { val('panel', 'ช่วงโครงถัก (ม.)', 0.4, 4); val('heel', 'ความสูงปลายโครงถัก (ม.)', 0, 3, ' (ไม่มีให้ใส่ 0)'); } else val('rs', 'ระยะจันทัน (ม.)', 0.3, 3);
    const S = {}; for (const [k, t] of truss ? [['purlin', 'แป'], ['rafter', 'คอร์ดบน'], ['chord', 'คอร์ดล่าง'], ['web', 'ท่อนใน'], ['post', 'ดั้ง']] : [['purlin', 'แป'], ['rafter', 'จันทัน'], ['beam', 'อะเสและอกไก่'], ['post', 'ดั้ง']]) { S[k] = section(s[k]); if (!S[k]) err.push(`หน้าตัด${t}: อ่าน "${s[k] || ''}" ไม่ได้ ใช้ได้กับเหล็กตัวซี ซีประกบคู่ และกล่อง`); }
    if (!COVER[s.cover]) err.push('เลือกวัสดุมุง'); let w = 0, why = ''; if (s.cover === 'metal_sheet') { const t = val('ct', 'ความหนาเมทัลชีท (มม.)', 0.2, 2); w = r3(t * 7.85); why = `เมทัลชีท ${t} มม. × 7.85`; } else { w = val('cw', 'น้ำหนักวัสดุมุง (กก./ตร.ม.)', 1, 200); why = `${COVER[s.cover] || ''} กรอกเอง`; }
    const ceil = blank(s.ceil) ? 0 : num(s.ceil); if (!(ceil >= 0 && ceil <= 200)) err.push('ฝ้าใต้หลังคา: ใส่ตัวเลข 0 ถึง 200 กก./ตร.ม.');
    const live = ((lib || {}).live || {}).roof; if (!live) err.push('กำลังโหลดตารางน้ำหนักวัสดุ');
    return { err, v, S, gable, truss, w, why, ceil, live };
  }

  // ------------------------------------------------------------------ สร้างรูปทรง
  function geometry(m, s, q) {
    const F = frame(m); if (!F) return { err: ['ไม่พบเสาที่รับหลังคา'] }; const rx = s.ridge !== 'Y', U = rx ? F.X : F.Y, V = rx ? F.Y : F.X; if (U.length < 2 || V.length < 2) return { err: ['ต้องมีเสาชั้นบนสุดอย่างน้อยสองแนวในแต่ละทิศ'] };
    const { v, S, gable, truss } = q, warn = [], err = [], cs = Math.cos(v.pitch * Math.PI / 180), tn = Math.tan(v.pitch * Math.PI / 180), v0 = V[0], v1 = V[V.length - 1], u0 = U[0], u1 = U[U.length - 1], vr = (v0 + v1) / 2, lo = s.low !== '2', hp = S.purlin.h, hr = S.rafter.h, hb = truss ? S.chord.h : S.beam.h;
    const rise = c => (gable ? Math.min(c - v0, v1 - c) : lo ? c - v0 : v1 - c) * tn, zB0 = F.H + v.up + hb / 2, zR0 = truss ? zB0 + v.heel : zB0 + hb / 2 + hr / 2, zR = c => zR0 + rise(c), zS = c => zR(c) + (hr / 2 + hp) / cs;   // แกนจันทัน · ผิววัสดุมุง
    const nodes = [], mem = [], key = new Map(), P = (u, c, z) => (rx ? [u, c, z] : [c, u, z]).map(r5), node = (u, c, z) => { const p = P(u, c, z), k = p.join('|'); if (!key.has(k)) { const id = 'SR-N' + p.map(q => q.toFixed(3)).join('_'); key.set(k, id); nodes.push({ id, x: p[0], y: p[1], z: p[2] }); } return key.get(k); };
    const put = (id, type, mark, i, j, sec) => mem.push({ id: 'SR-' + id, mark, type, i, j, section: S[sec].id, seat: 'steel', status: 'user' });
    const seat = (u, c) => { const p = P(u, c, 0), t = F.seat(p[0], p[1]); return t ? t.node || node(u, c, F.H) : null; };
    const edge = (c, sg) => c + sg * v.ov;   // ปลายชายคา
    const halves = gable ? [['A', edge(v0, -1), vr, 1], ['B', edge(v1, 1), vr, -1]] : lo ? [['A', edge(v0, -1), edge(v1, 1), 1]] : [['A', edge(v1, 1), edge(v0, -1), -1]];   // [ชื่อ, ชายคา, ขอบบน, ทิศขึ้น]
    let split = V.slice(), R = [];
    if (!truss) {
      if (gable && !V.some(c => near(c, vr))) split.push(vr); split.sort(byN); const no = [], use = [];
      split.forEach((c, i) => {
        const zb = zR(c) - hr / 2 - hb / 2, A = U.map(u => [u, seat(u, c)]), ok = A.filter(a => a[1]), name = near(c, vr) && gable ? 'แนวสัน' : `แนวรับที่ ${i + 1}`; no.push(...A.filter(a => !a[1]).map(() => name));
        if (ok.length < 2) { if (near(c, vr) || i === 0 || i === split.length - 1) err.push(`${name}: มีเสาหรือคานรับดั้งไม่ถึงสองจุด เพิ่มคานขวางใต้แนวนี้ก่อน`); return; } use.push(c);
        ok.forEach(([u, n]) => put(`C-${i + 1}-${U.indexOf(u) + 1}`, 'steel_column', 'SC', n, node(u, c, zb), 'post'));
        const cut = uniq([u0 - v.og, ...ok.map(a => a[0]), u1 + v.og]); for (let k = 0; k + 1 < cut.length; k++) put(`B-${i + 1}-${k + 1}`, 'steel_beam', near(c, vr) && gable ? 'SRB' : 'SB', node(cut[k], c, zb), node(cut[k + 1], c, zb), 'beam');
      });
      if (no.length) warn.push(`ดั้ง ${no.length} จุดไม่มีเสาหรือคานรับ อะเสช่วงนั้นพาดยาวขึ้น`); split = use;
      const b2 = S.rafter.b / 2, a = u0 - v.og + b2, b = u1 + v.og - b2, n = Math.max(1, Math.ceil((b - a) / v.rs - 1e-6)); for (let k = 0; k <= n; k++) { const u = a + (b - a) * k / n, g = U.find(c => Math.abs(c - u) < 0.1); R.push(g === undefined ? u : g); } R = uniq(R);   // จันทันใกล้แนวเสาเลื่อนมาตรงแนว
      R.forEach((u, k) => halves.forEach(([h, e, t, sg]) => { const cut = uniq([e, t, ...split.filter(c => (c - e) * sg > TOL && (t - c) * sg > TOL)]); if (sg < 0) cut.reverse(); for (let i = 0; i + 1 < cut.length; i++) put(`R-${k + 1}${h}${i + 1}`, 'rafter', 'SR', node(u, cut[i], zR(cut[i])), node(u, cut[i + 1], zR(cut[i + 1])), 'rafter'); }));
    } else {
      const minH = hr / 2 / cs + hb / 2 + 0.03, pts = [], K = uniq([...V, vr]); K.forEach((c, i) => { pts.push(c); if (i + 1 < K.length) { const n = Math.ceil((K[i + 1] - c) / v.panel - 1e-6); for (let k = 1; k < n; k++) pts.push(c + (K[i + 1] - c) * k / n); } });
      const ht = c => zR(c) - zB0, web = pts.map(c => ht(c) >= minH); if (v.heel > 0 && v.heel < minH) err.push(`ความสูงปลายโครงถัก: ใส่ 0 หรืออย่างน้อย ${minH.toFixed(2)} ม. ให้มีที่ต่อท่อนใน`); if (!web.some(Boolean)) err.push('โครงถักเตี้ยเกินไป เพิ่มความชันหรือความสูงปลายโครง');
      U.forEach((u, t) => {
        const ends = [seat(u, v0), seat(u, v1)]; if (!ends[0] || !ends[1]) { warn.push(`แนวเสาขวางที่ ${t + 1}: เสารับไม่ครบสองฝั่ง ไม่มีโครงถักที่แนวนี้`); return; } const T = `T${t + 1}-`; R.push(u);
        V.forEach((c, i) => { const n = seat(u, c); if (n) put(`C-${i + 1}-${t + 1}`, 'steel_column', 'SC', n, node(u, c, zB0), 'post'); });
        put(T + 'BC', 'truss_chord', 'TB', node(u, v0, zB0), node(u, v1, zB0), 'chord'); halves.forEach(([h, e]) => put(T + 'T' + h, 'rafter', 'TT', node(u, e, zR(e)), node(u, vr, zR(vr)), 'rafter'));
        pts.forEach((c, i) => { if (web[i]) put(`${T}V${i + 1}`, 'truss_web', 'TV', node(u, c, zB0), node(u, c, zR(c)), 'web'); if (web[i] && !near(c, vr)) put(`${T}D${i + 1}`, 'truss_web', 'TD', node(u, c, zR(c)), node(u, pts[c < vr ? i + 1 : i - 1], zB0), 'web'); });   // ท่อนทแยงลาดลงหากลางโครง
      }); if (R.length < 2) err.push('ต้องมีโครงถักอย่างน้อยสองตัว');
    }
    // แป
    halves.forEach(([h, e, t, sg]) => {
      const L = Math.abs(t - e) / cs, D = [], sh = hp / 2 * Math.sin(v.pitch * Math.PI / 180); let d = 0.05; while (d <= L - 0.02) { D.push(d); d += v.ps; } if (D[D.length - 1] < L - 0.15) D.push(L - 0.05); if (gable && L - D[D.length - 1] < sh / cs + 0.02) D[D.length - 1] = L - sh / cs - 0.02;
      D.forEach((d_, k) => { let c = e + sg * (d_ * cs + sh), z; const g = split.find(q_ => Math.abs(q_ - c) < 0.003); if (g !== undefined) c = g + 0.005; z = zR(c) + (hr / 2 + hp / 2) / cs; put(`P-${h}${k + 1}`, 'purlin', 'SP', node(u0 - v.og, c, z), node(u1 + v.og, c, z), 'purlin'); });   // แกนแปต่ำกว่าผิววัสดุมุงครึ่งความลึกแปตามแนวตั้งฉาก
    });
    const a = [u0 - v.og, u1 + v.og], b = [v0 - v.ov, v1 + v.ov], out = [[a[0], b[0]], [a[1], b[0]], [a[1], b[1]], [a[0], b[1]]].map(([p, c]) => P(p, c, 0).slice(0, 2)), lowEdge = gable || lo ? b[0] : b[1], axis = rx ? 'y' : 'x';
    return { err, warn, nodes, mem, area: (a[1] - a[0]) * (b[1] - b[0]) / cs, roof: Object.assign({ id: ID, form: s.form, ridge: rx ? 'X' : 'Y' }, gable ? {} : { low: axis + (lo ? '1' : '2') }, { outline: out, eave: r5(zS(lowEdge)), pitch: v.pitch, overhang: v.ov, cover: s.cover, cover_spec: s.cover === 'metal_sheet' ? `หลังคาเมทัลชีท หนา ${v.ct} มม.` : `หลังคา${COVER[s.cover]}`, purlin: { section: S.purlin.id, spacing: v.ps }, rafter: { section: S.rafter.id, spacing: r3(truss ? (u1 - u0) / (R.length - 1) : v.rs) }, status: 'user' }) };
  }

  // ------------------------------------------------------------------ ใส่ลงโมเดล
  const J = JSON.stringify;
  /** ชุดผสมมาตรฐานตามกรณีน้ำหนักชุดใหม่ · ชุดที่ผู้ใช้แก้หรือเพิ่มเองไม่แตะ */
  function combos(m, was) { const now = LoadGen.stdCombos(m.loads.patterns), keep = new Set(now.map(c => c.id)), old = new Map(LoadGen.stdCombos(was).map(c => [c.id, J(c.factors)])); m.combos = (m.combos || []).filter(c => keep.has(c.id) || old.get(c.id) !== J(c.factors)); const had = new Set(m.combos.map(c => c.id)); now.forEach(c => { if (!had.has(c.id)) m.combos.push(c); }); }
  function strip(m) {
    const r = roofOf(m); m.members = m.members.filter(x => !PRE.test(x.id)); m.nodes = m.nodes.filter(n => !PRE.test(n.id)); m.roofs = (m.roofs || []).filter(x => x !== r); if (r) m.loads.area_loads = (m.loads.area_loads || []).filter(a => !a.targets.includes(r.id));
  }
  function tidy(m) { const M = new Set(m.members.map(x => x.id)), N = new Set(m.nodes.map(x => x.id)), used = new Set(m.members.map(x => x.section)), L = m.loads; m.sections = m.sections.filter(s => used.has(s.id)); if (L.member_loads) L.member_loads = L.member_loads.filter(x => M.has(x.member)); if (L.node_loads) L.node_loads = L.node_loads.filter(x => N.has(x.node)); if (!m.roofs.length) delete m.roofs; }
  function apply(m, spec, D) {
    const s = Object.assign(defaults(), spec), q = read(s, (D || {}).lib); if (q.err.length) return { err: q.err }; const g = geometry(Object.assign({}, m, { nodes: m.nodes.filter(n => !PRE.test(n.id)), members: m.members.filter(x => !PRE.test(x.id)) }), s, q); if (g.err.length) return { err: g.err };
    if (m.members.length + g.mem.length > 3000) return { err: [`หลังคามี ${g.mem.length.toLocaleString('en-US')} ชิ้น มากกว่าที่คำนวณในเบราว์เซอร์ได้ เพิ่มระยะจันทันหรือแป`] };
    const L = m.loads = m.loads || {}, was = JSON.parse(J(L.patterns = L.patterns || [])); strip(m);
    let mat = m.materials.find(x => x.kind === 'cold_formed'); if (!mat) { mat = { id: m.materials.some(x => x.id === 'CF') ? LoadEdit.newId(m.materials, 'CF') : 'CF', kind: 'cold_formed', status: 'user' }; m.materials.push(mat); }
    Object.values(q.S).forEach(x => { if (!m.sections.some(y => y.id === x.id)) m.sections.push(x); }); m.nodes.push(...g.nodes); m.members.push(...g.mem.map(x => Object.assign(x, { material: mat.id }))); m.roofs.push(Object.assign(g.roof, { gen: s })); tidy(m);
    const free = id => (L.patterns.some(p => p.id === id) ? LoadEdit.newId(L.patterns, id) : id); LoadEdit.setSlab(m, [], 'super_dead', 0, LoadGen.stdCombos); let lr = L.patterns.find(p => p.kind === 'roof_live'); if (!lr) { lr = { id: free('LR'), kind: 'roof_live' }; const i = L.patterns.findIndex(p => p.kind === 'wind'); L.patterns.splice(i < 0 ? L.patterns.length : i, 0, lr); }
    const sdl = L.patterns.find(p => p.kind === 'super_dead').id, al = (k, pattern, value, ref, o) => L.area_loads.push(Object.assign({ id: `AL-${ID}-${k}`, pattern, targets: [ID], value, status: 'user', ref }, o)); al('SHEET', sdl, q.w, q.why); al('LR', lr.id, q.live.value, q.live.ref); if (q.ceil > 0) al('CEIL', sdl, q.ceil, 'ฝ้าใต้หลังคา ต่อพื้นที่ราบ แขวนใต้จันทัน', { on: 'rafter', per: 'plan' }); combos(m, was);
    const N = new Map(m.nodes.map(n => [n.id, n])), W = new Map(m.sections.map(x => [x.id, x.kg_m])), n = {}; let kg = 0; g.mem.forEach(x => { const a = N.get(x.i), b = N.get(x.j); n[x.type] = (n[x.type] || 0) + 1; kg += Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * W.get(x.section); });
    return { n, kg, area: g.area, cover: g.area * q.w, warn: g.warn };
  }
  function clear(m) {
    if (!roofOf(m)) return; const L = m.loads, was = JSON.parse(J(L.patterns)); strip(m); tidy(m); m.materials = m.materials.filter(x => x.kind !== 'cold_formed' || m.members.some(y => y.material === x.id));
    const lr = L.patterns.find(p => p.kind === 'roof_live'); if (lr && ![...(L.area_loads || []), ...(L.member_loads || []), ...(L.node_loads || [])].some(x => x.pattern === lr.id)) { L.patterns = L.patterns.filter(p => p !== lr); combos(m, was); }
  }
  function refresh(m, D) {
    const r = roofOf(m); if (!r) return ''; const live = (m.loads.area_loads || []).find(a => a.id === `AL-${ID}-LR`), lib = (D || {}).lib || { live: { roof: live ? { value: live.value, ref: live.ref } : { value: 50, ref: '' } } }, q = apply(m, r.gen, { lib }); if (!q.err) return ''; clear(m); return q.err.join(' · ');
  }
  const names = () => ['C2', 'CL', 'BOX'].map(f => [SteelSec.FAMS[f], SteelSec.family(f).map(p => p.name).filter(section)]);
  return { check: (spec, lib) => read(Object.assign(defaults(), spec), lib).err, apply, clear, refresh, roofOf, defaults, section, frame, names, COVER };
});

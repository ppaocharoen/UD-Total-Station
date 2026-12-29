/* UD Total Station — โครงสร้างที่กำหนดเอง (ไม่มีโมเดล) · แท็บวิเคราะห์โครงสร้าง ก้อน 3
 * แบบสำเร็จ beam / frame / truss สร้าง "ข้อกำหนด" (def) เป็นตารางที่แก้ต่อได้ แล้ว toModel(def) แปลงเป็นข้อมูลของ lib/frame3d.js
 * โครง 2 มิติในระนาบ X–Z (Z = ขึ้น) · แกนชิ้นอยู่ที่เส้นระหว่างจุด · หน่วย กก. ม.
 * def = { name, mats: [{ id, kind: 'rc' | 'steel', w กก./ลบ.ม., E ksc, nu, fc(ทรงกระบอก ksc) }]  ช่องว่าง = ค่าตั้งต้น
 *         secs: [{ id, kind: 'rc', b, h, fc, mat? } | { id, kind: 'steel', name, mat? }], joints: [{ id, x, z }],
 *         frames: [{ id, i, j, sec, pin: '' | 'i' | 'j' | 'ij' }], sups: [{ joint, type: 'fix' | 'pin' | 'roll' }],
 *         cases: [{ id, kind, sw: ตัวคูณน้ำหนักตัวเอง }], combos: [{ id, x: 'DL + 0.75 LL' }],
 *         loads: [{ case, on: ชื่อชิ้นหรือจุด, type, dir: 'G' | 'X', v, v2, a, b }] }
 *   type: w = กก./ม. ทั้งชิ้น · T = กก./ม. ช่วง a ถึง b (v ถึง v2) · P = กก. ที่ระยะ a · J = กก. ที่จุดต่อ · M = กก.-ม. ที่จุดต่อ (บวก = ตามเข็มนาฬิกา)
 *   fill(def) เติม mats cases combos ให้ def รุ่นเดิม (self: false = ไม่คิดน้ำหนักตัวเอง)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./frame3d.js'), require('./steelsec.js'), require('./loadedit.js'));
  else root.FramePreset = factory(root.Frame3D, root.SteelSec, root.LoadEdit);
})(typeof self !== 'undefined' ? self : this, function (F3, Sec, Edit) {
  'use strict';
  const CASES = [['DL', 'dead'], ['LL', 'live'], ['WL', 'wind']], SUPS = { fix: 'ยึดแน่น', pin: 'จุดหมุน', roll: 'ล้อเลื่อน' };
  // ชุดตัวคูณน้ำหนักบรรทุกหน่วยแรงใช้งาน ชุดเดียวกับ ท12 (กฎกระทรวง 2566)
  const COMBOS = { D: { DL: 1 }, 'D+L': { DL: 1, LL: 1 }, 'D+W': { DL: 1, WL: 1 }, 'D-W': { DL: 1, WL: -1 }, 'D+.75L+.75W': { DL: 1, LL: 0.75, WL: 0.75 }, 'D+.75L-.75W': { DL: 1, LL: 0.75, WL: -0.75 }, '.6D+W': { DL: 0.6, WL: 1 }, '.6D-W': { DL: 0.6, WL: -1 } };
  const r3 = v => Math.round(v * 1000) / 1000;

  const has = v => v !== undefined && v !== null && v !== '';
  function fill(d) {
    d.mats = Array.isArray(d.mats) ? d.mats : []; if (!Array.isArray(d.cases)) d.cases = CASES.map(([id, kind]) => (id === 'DL' && d.self !== false ? { id, kind, sw: 1 } : { id, kind })); delete d.self;
    if (!Array.isArray(d.combos)) d.combos = Object.entries(COMBOS).map(([id, f]) => ({ id, x: Edit.fmtCombo(f) })); return d;
  }
  function renameCase(d, a, b) { const ids = d.cases.map(c => c.id).concat(a); d.combos.forEach(c => { const q = Edit.parseCombo(c.x, ids); if (q.f && a in q.f) c.x = Edit.fmtCombo(Object.fromEntries(Object.entries(q.f).map(([k, v]) => [k === a ? b : k, v]))); }); }

  /** ค่าหน้าตัดของแถวในตารางหน้าตัด · mt = วัสดุที่กำหนดเอง */
  function secProps(s, mt) {
    const p = secShape(mt && s.kind === 'rc' ? Object.assign({}, s, { fc: mt.fc }) : s); if (!p || !mt) return p;
    const nu = has(mt.nu) ? +mt.nu : s.kind === 'rc' ? 0.2 : 0.3; if (has(mt.E)) p.E = +mt.E * 1e4; p.G = p.E / (2 * (1 + nu)); if (has(mt.w)) p.w = +mt.w; return p;
  }
  function secShape(s) {
    if (s.kind === 'rc') {
      const b = +s.b, h = +s.h, fc = +s.fc; if (!(b > 0 && h > 0 && fc > 0)) return null;
      const E = 15100 * Math.sqrt(fc) * 1e4; return Object.assign(F3.section.rect(b, h), { E, G: E / 2.4, w: 2400 });
    }
    const p = Sec.props(String(s.name || '').trim()); if (!p || !(p.A > 0 && p.Ix > 0 && p.Iy > 0)) return null;
    const mm = 1e-3, H = p.H * mm, B = (p.B || p.H) * mm, E = 2.04e10, base = { A: p.A * 1e-4, I33: p.Ix * 1e-8, I22: p.Iy * 1e-8, E, G: E / 2.6, w: p.w / (p.A * 1e-4) }, tw = p.tw / 100, tf = p.tf / 100;
    if (p.fam === 'PIPE') return Object.assign(base, { J: 2 * base.I33, A2: base.A / 2, A3: base.A / 2 });
    if (p.fam === 'BOX') { const q = F3.section.box(B, H, tw); return Object.assign(base, { J: q.J, A2: q.A2, A3: q.A3 }); }
    if (p.fam === 'C2') { const q = F3.section.box(2 * B, H, tw); return Object.assign(base, { J: q.J, A2: q.A2, A3: q.A3 }); }
    return Object.assign(base, { J: Math.max((H * tw ** 3 + 2 * B * tf ** 3) / 3, 1e-12), A2: H * tw, A3: (p.fam === 'L' ? 1 : 2) * B * tf * 5 / 6 });
  }

  const num = (v, d) => (Number.isFinite(+v) && v !== '' && v !== null ? +v : d), pos = a => a.filter(v => v > 0);
  const list = v => (Array.isArray(v) ? v : String(v === undefined ? '' : v).split(/[\s,;+]+/)).map(Number).filter(Number.isFinite);
  const newSec = (id, o) => (o.name ? { id, kind: 'steel', name: o.name } : { id, kind: 'rc', b: num(o.b, 0.2), h: num(o.h, 0.4), fc: num(o.fc, 210) });

  const presets = {
    beam: { name: 'คาน', fields: [['spans', 'ช่วงคาน (ม.) คั่นด้วยเว้นวรรค', '4 4'], ['cl', 'ยื่นซ้าย (ม.)', 0], ['cr', 'ยื่นขวา (ม.)', 0], ['dl', 'น้ำหนักคงที่ (กก./ม.)', 600], ['ll', 'น้ำหนักจร (กก./ม.)', 300]], secs: [['s', 'คาน', { b: 0.2, h: 0.4 }]],
      build(p) {
        const L = pos(list(p.spans)), cl = Math.max(0, num(p.cl, 0)), cr = Math.max(0, num(p.cr, 0)), d = { secs: [newSec('B1', p.s)], joints: [], frames: [], sups: [], loads: [] }; if (!L.length) return null;
        let x = 0; const at = [], add = v => { d.joints.push({ id: 'N' + (d.joints.length + 1), x: r3(v), z: 0 }); return d.joints[d.joints.length - 1].id; };
        if (cl) { add(0); x = cl; } at.push(add(x)); L.forEach(v => { x += v; at.push(add(x)); }); if (cr) add(x + cr);
        at.forEach((j, i) => d.sups.push({ joint: j, type: i ? 'roll' : 'pin' }));
        for (let i = 0; i + 1 < d.joints.length; i++) d.frames.push({ id: 'B' + (i + 1), i: d.joints[i].id, j: d.joints[i + 1].id, sec: 'B1', pin: '' });
        d.frames.forEach(f => { if (num(p.dl, 0)) d.loads.push({ case: 'DL', on: f.id, type: 'w', dir: 'G', v: +p.dl }); if (num(p.ll, 0)) d.loads.push({ case: 'LL', on: f.id, type: 'w', dir: 'G', v: +p.ll }); });
        return d;
      } },
    frame: { name: 'โครงเสาคาน', fields: [['bays', 'ช่วงเสา (ม.) คั่นด้วยเว้นวรรค', '4 4'], ['stories', 'ความสูงแต่ละชั้น (ม.) จากฐาน', '1.2 3.2'], ['base', 'ฐานเสา', 'fix', SUPS], ['dl', 'น้ำหนักคงที่บนคาน (กก./ม.)', 800], ['ll', 'น้ำหนักจรบนคาน (กก./ม.)', 400], ['wl', 'แรงลมที่ระดับคานบนสุด (กก.)', 0]], secs: [['c', 'เสา', { b: 0.2, h: 0.2 }], ['s', 'คาน', { b: 0.2, h: 0.4 }]],
      build(p) {
        const B = pos(list(p.bays)), H = pos(list(p.stories)); if (!B.length || !H.length) return null;
        const d = { secs: [newSec('C1', p.c), newSec('B1', p.s)], joints: [], frames: [], sups: [], loads: [] }, xs = [0], zs = [0]; B.forEach(v => xs.push(r3(xs[xs.length - 1] + v))); H.forEach(v => zs.push(r3(zs[zs.length - 1] + v)));
        const id = (i, k) => `${i + 1}-${k}`; zs.forEach((z, k) => xs.forEach((x, i) => d.joints.push({ id: id(i, k), x, z }))); xs.forEach((x, i) => d.sups.push({ joint: id(i, 0), type: p.base || 'fix' }));
        for (let k = 1; k < zs.length; k++) {
          xs.forEach((x, i) => d.frames.push({ id: `C${i + 1}-${k}`, i: id(i, k - 1), j: id(i, k), sec: 'C1', pin: '' }));
          for (let i = 0; i + 1 < xs.length; i++) { const f = `B${i + 1}-${k}`; d.frames.push({ id: f, i: id(i, k), j: id(i + 1, k), sec: 'B1', pin: '' }); if (num(p.dl, 0)) d.loads.push({ case: 'DL', on: f, type: 'w', dir: 'G', v: +p.dl }); if (num(p.ll, 0)) d.loads.push({ case: 'LL', on: f, type: 'w', dir: 'G', v: +p.ll }); }
        }
        if (num(p.wl, 0)) d.loads.push({ case: 'WL', on: id(0, zs.length - 1), type: 'J', dir: 'X', v: +p.wl });
        return d;
      } },
    truss: { name: 'โครงถัก', fields: [['shape', 'รูปทรง', 'gable', { gable: 'หน้าจั่ว', flat: 'คอร์ดขนาน' }], ['span', 'ช่วงยาว (ม.)', 8], ['height', 'ความสูง (ม.)', 1.2], ['n', 'จำนวนช่องแบ่ง (เลขคู่)', 6], ['dl', 'น้ำหนักคงที่ (กก./ม. ราบ)', 60], ['ll', 'น้ำหนักจร (กก./ม. ราบ)', 100], ['wl', 'ลมยก (กก./ม. ราบ)', 0]], secs: [['c', 'คอร์ด', { name: 'BOX75x75x3.2' }], ['s', 'ท่อนกลาง', { name: 'BOX38x38x1.6' }]],
      build(p) {
        const L = num(p.span, 0), H = num(p.height, 0), n = Math.max(2, 2 * Math.round(num(p.n, 6) / 2)); if (!(L > 0 && H > 0)) return null;
        const d = { secs: [newSec('CH', p.c), newSec('WB', p.s)], joints: [], frames: [], sups: [], loads: [] }, s = L / n, gable = p.shape !== 'flat', T = i => (gable && (i === 0 || i === n) ? 'L' + i : 'U' + i), web = (a, b) => d.frames.push({ id: 'W' + (d.frames.filter(f => f.id[0] === 'W').length + 1), i: a, j: b, sec: 'WB', pin: 'ij' });
        for (let i = 0; i <= n; i++) d.joints.push({ id: 'L' + i, x: r3(i * s), z: 0 });
        for (let i = 0; i <= n; i++) if (T(i)[0] === 'U') d.joints.push({ id: 'U' + i, x: r3(i * s), z: r3(gable ? H * (1 - Math.abs(i - n / 2) / (n / 2)) : H) });
        for (let i = 0; i < n; i++) { d.frames.push({ id: 'BC' + (i + 1), i: 'L' + i, j: 'L' + (i + 1), sec: 'CH', pin: '' }); d.frames.push({ id: 'TC' + (i + 1), i: T(i), j: T(i + 1), sec: 'CH', pin: '' }); }
        for (let i = 0; i <= n; i++) if (T(i)[0] === 'U') web('L' + i, 'U' + i);
        for (let i = 0; i < n; i++) { const left = i < n / 2, a = left ? 'U' + i : 'L' + i, b = left ? 'L' + (i + 1) : 'U' + (i + 1); if (gable && (i === 0 || i === n - 1)) continue; web(a, b); }
        d.sups.push({ joint: 'L0', type: 'pin' }, { joint: 'L' + n, type: 'roll' });
        for (const [k, v] of [['DL', num(p.dl, 0)], ['LL', num(p.ll, 0)], ['WL', -num(p.wl, 0)]]) if (v) for (let i = 0; i <= n; i++) d.loads.push({ case: k, on: T(i), type: 'J', dir: 'G', v: r3(v * s * (i === 0 || i === n ? 0.5 : 1)) });
        return d;
      } }
  };
  /** สร้าง def จากแบบสำเร็จ (null = ค่าที่กรอกไม่พอ) */
  const make = (k, p) => { const d = presets[k].build(p); return d && Object.assign({ name: presets[k].name, self: true }, d); };
  const defaults = k => { const o = {}; presets[k].fields.forEach(f => { o[f[0]] = f[2]; }); presets[k].secs.forEach(s => { o[s[0]] = Object.assign({ fc: 210 }, s[2]); }); return o; };

  function toModel(d0) {
    const d = fill(Object.assign({}, d0));
    const err = [], m = { joints: {}, secs: {}, frames: [], supports: {}, bodies: [], cases: [], selfw: {}, loads: [], jloads: [], plane: [] }, dup = new Set();
    const M = {}, bad = v => has(v) && !(Number.isFinite(+v) && +v > 0);
    for (const x of d.mats) { if (!x.id) err.push('วัสดุไม่มีชื่อ'); else if (M[x.id]) err.push(`วัสดุ ${x.id}: ชื่อซ้ำ`); M[x.id] = x; if (bad(x.w) || bad(x.E) || (has(x.nu) && !(+x.nu >= 0 && +x.nu < 0.5)) || (x.kind === 'rc' && !(+x.fc > 0))) err.push(`วัสดุ ${x.id}: ค่าไม่ถูกต้อง${x.kind === 'rc' && !(+x.fc > 0) ? " ต้องใส่ f'c" : ''}`); }
    const K = new Set(); for (const c of d.cases) { const e = Edit.badId(c.id, [...K]); if (e) err.push(`กรณีน้ำหนัก: ${e}`); K.add(c.id); if (has(c.sw) && !Number.isFinite(+c.sw)) err.push(`กรณี ${c.id}: ตัวคูณน้ำหนักตัวเองต้องเป็นตัวเลข`); }
    for (const s of d.secs) { if (s.mat && !M[s.mat]) err.push(`หน้าตัด ${s.id}: ไม่พบวัสดุ ${s.mat}`); const p = secProps(s, s.mat && M[s.mat]); if (!s.id) err.push('หน้าตัดไม่มีชื่อ'); else if (!p) err.push(`หน้าตัด ${s.id}: ${s.kind === 'rc' ? 'ขนาดหรือกำลังคอนกรีตไม่ครบ' : 'ไม่รู้จักชื่อ ' + (s.name || '-')}`); else m.secs[s.id] = p; }
    for (const j of d.joints) { if (!j.id) { err.push('มีจุดที่ไม่มีชื่อ'); continue; } if (m.joints[j.id]) err.push(`จุด ${j.id}: ชื่อซ้ำ`); if (j.x === '' || j.z === '' || !Number.isFinite(+j.x) || !Number.isFinite(+j.z)) err.push(`จุด ${j.id}: พิกัดไม่ครบ`); m.joints[j.id] = [+j.x, 0, +j.z]; }
    const on = {}, free = {};   // free = มีปลายชิ้นที่ถ่ายโมเมนต์ได้ที่จุดนี้
    for (const f of d.frames) {
      if (!f.id) { err.push('มีชิ้นที่ไม่มีชื่อ'); continue; } if (dup.has(f.id)) err.push(`ชิ้น ${f.id}: ชื่อซ้ำ`); dup.add(f.id);
      const pin = f.pin || '', o = { id: f.id, i: f.i, j: f.j, sec: f.sec }; if (pin) o.rel = { i: pin.includes('i') ? ['M3'] : [], j: pin.includes('j') ? ['M3'] : [] };
      m.frames.push(o); on[f.id] = o; if (!pin.includes('i')) free[f.i] = true; if (!pin.includes('j')) free[f.j] = true;
    }
    const T = Object.fromEntries(d.sups.map(s => [s.joint, s.type])); for (const s of d.sups) if (!m.joints[s.joint]) err.push(`จุดรองรับ: ไม่พบจุด ${s.joint || '-'}`);
    if (!d.sups.length) err.push('ยังไม่มีจุดรองรับ');
    for (const j in m.joints) {   // ยึดออกนอกระนาบทุกจุด · จุดที่ทุกปลายเป็นจุดหมุน (โครงถัก) ยึดการหมุนไว้ ไม่มีผลต่อแรง
      const t = T[j], spin = t === 'fix' || !free[j]; m.supports[j] = [t === 'fix' || t === 'pin', true, !!t, true, spin, true]; if (!t) m.plane.push(j);
    }
    const jset = new Set(m.frames.flatMap(f => [f.i, f.j])); for (const j in m.joints) if (!jset.has(j)) { delete m.supports[j]; if (T[j]) err.push(`จุดรองรับ ${j}: ไม่มีชิ้นส่วนมาต่อ`); }
    m.plane = m.plane.filter(j => jset.has(j));
    d.cases.forEach(c => { if (+c.sw) m.selfw[c.id] = +c.sw; }); m.cases = d.cases.map(c => c.id).filter((c, i) => m.selfw[c] || d.loads.some(l => l.case === c) || (!i && !d.loads.length)); if (!m.cases.length) m.cases = d.cases.slice(0, 1).map(c => c.id); if (!d.cases.length) err.push('ยังไม่มีกรณีน้ำหนัก');
    d.loads.forEach((l, i) => {
      const v = +l.v, at = `น้ำหนักแถวที่ ${i + 1}`; if (l.v === '' || !Number.isFinite(v)) { err.push(at + ': ยังไม่ใส่ขนาด'); return; }
      if (!K.has(l.case)) { err.push(`${at}: ไม่พบกรณี ${l.case || '-'}`); return; }
      if (l.type === 'M') { if (!m.joints[l.on]) err.push(`${at}: ไม่พบจุด ${l.on || '-'}`); else m.jloads.push({ case: l.case, joint: l.on, F: [0, 0, 0, 0, v, 0] }); return; }
      if (l.type === 'J') { if (!m.joints[l.on]) err.push(`${at}: ไม่พบจุด ${l.on || '-'}`); else m.jloads.push({ case: l.case, joint: l.on, F: l.dir === 'X' ? [v, 0, 0, 0, 0, 0] : [0, 0, -v, 0, 0, 0] }); return; }
      const f = on[l.on]; if (!f || !m.joints[f.i] || !m.joints[f.j]) { err.push(`${at}: ไม่พบชิ้น ${l.on || '-'}`); return; }
      const L = Math.hypot(...m.joints[f.i].map((q, k) => q - m.joints[f.j][k]));
      if (l.type === 'P') { const a = num(l.a, L / 2); if (a < 0 || a > L + 1e-3) err.push(`${at}: ระยะ ${a} ม. อยู่นอกชิ้น ${l.on} (ยาว ${L.toFixed(2)} ม.)`); else m.loads.push({ case: l.case, frame: l.on, dir: l.dir, a, P: v }); }
      else if (l.type === 'T') { const a = num(l.a, 0), b = num(l.b, L); if (!(a >= 0 && b > a && b <= L + 1e-3)) err.push(`${at}: ช่วง ${a} ถึง ${b} ม. ไม่อยู่ในชิ้น ${l.on} (ยาว ${L.toFixed(2)} ม.)`); else m.loads.push({ case: l.case, frame: l.on, dir: l.dir, a, b: Math.min(b, L), wa: v, wb: num(l.v2, v) }); }
      else m.loads.push({ case: l.case, frame: l.on, dir: l.dir, a: 0, b: L, wa: v, wb: v });
    });
    const on2 = new Set(m.cases), combos = {}; for (const c of d.combos) { const q = Edit.parseCombo(c.x, [...K]); if (!c.id) err.push('มีชุดตัวคูณน้ำหนักบรรทุกที่ไม่มีชื่อ'); else if (combos[c.id]) err.push(`ชุดตัวคูณน้ำหนักบรรทุก ${c.id}: ชื่อซ้ำ`); if (q.err) err.push(`ชุดตัวคูณน้ำหนักบรรทุก ${c.id}: ${q.err}`); else if (Object.keys(q.f).every(k => on2.has(k))) combos[c.id] = q.f; }
    return { model: m, combos, err: [...new Set(err)] };
  }
  return { presets, make, defaults, toModel, secProps, fill, renameCase, SUPS, COMBOS };
});

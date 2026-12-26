/* UD Total Station — โครงสร้างที่กำหนดเอง (ไม่มีโมเดล) · แท็บวิเคราะห์โครงสร้าง ก้อน 3
 * แบบสำเร็จ beam / frame / truss สร้าง "ข้อกำหนด" (def) เป็นตารางที่แก้ต่อได้ แล้ว toModel(def) แปลงเป็นข้อมูลของ lib/frame3d.js
 * โครง 2 มิติในระนาบ X–Z (Z = ขึ้น) · แกนชิ้นอยู่ที่เส้นระหว่างจุด · หน่วย กก. ม.
 * def = { name, self: คิดน้ำหนักตัวเอง, secs: [{ id, kind: 'rc', b, h, fc(ทรงกระบอก ksc) } | { id, kind: 'steel', name }], joints: [{ id, x, z }],
 *         frames: [{ id, i, j, sec, pin: '' | 'i' | 'j' | 'ij' }], sups: [{ joint, type: 'fix' | 'pin' | 'roll' }],
 *         loads: [{ case: 'DL' | 'LL' | 'WL', on: ชื่อชิ้นหรือจุด, type: 'w' | 'P' | 'J', dir: 'G' | 'X', v, a }] }   w = กก./ม. ทั้งชิ้น · P = กก. ที่ระยะ a · J = กก. ที่จุดต่อ
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./frame3d.js'), require('./steelsec.js'));
  else root.FramePreset = factory(root.Frame3D, root.SteelSec);
})(typeof self !== 'undefined' ? self : this, function (F3, Sec) {
  'use strict';
  const CASES = { DL: 'น้ำหนักคงที่', LL: 'น้ำหนักจร', WL: 'ลม' }, SUPS = { fix: 'ยึดแน่น', pin: 'จุดหมุน', roll: 'ล้อเลื่อน' };
  // ชุดผสมหน่วยแรงใช้งาน ชุดเดียวกับ ท12 (กฎกระทรวง 2566)
  const COMBOS = { D: { DL: 1 }, 'D+L': { DL: 1, LL: 1 }, 'D+W': { DL: 1, WL: 1 }, 'D-W': { DL: 1, WL: -1 }, 'D+.75L+.75W': { DL: 1, LL: 0.75, WL: 0.75 }, 'D+.75L-.75W': { DL: 1, LL: 0.75, WL: -0.75 }, '.6D+W': { DL: 0.6, WL: 1 }, '.6D-W': { DL: 0.6, WL: -1 } };
  const r3 = v => Math.round(v * 1000) / 1000;

  /** ค่าหน้าตัดของแถวในตารางหน้าตัด */
  function secProps(s) {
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

  function toModel(d) {
    const err = [], m = { joints: {}, secs: {}, frames: [], supports: {}, bodies: [], cases: [], selfw: {}, loads: [], jloads: [], plane: [] }, dup = new Set();
    for (const s of d.secs) { const p = secProps(s); if (!s.id) err.push('หน้าตัดไม่มีชื่อ'); else if (!p) err.push(`หน้าตัด ${s.id}: ${s.kind === 'rc' ? 'ขนาดหรือกำลังคอนกรีตไม่ครบ' : 'ไม่รู้จักชื่อ ' + (s.name || '-')}`); else m.secs[s.id] = p; }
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
    m.cases = ['DL', ...['LL', 'WL'].filter(c => d.loads.some(l => l.case === c))]; if (d.self !== false) m.selfw.DL = 1;
    d.loads.forEach((l, i) => {
      const v = +l.v, at = `น้ำหนักแถวที่ ${i + 1}`; if (l.v === '' || !Number.isFinite(v)) { err.push(at + ': ยังไม่ใส่ขนาด'); return; }
      if (l.type === 'J') { if (!m.joints[l.on]) err.push(`${at}: ไม่พบจุด ${l.on || '-'}`); else m.jloads.push({ case: l.case, joint: l.on, F: l.dir === 'X' ? [v, 0, 0, 0, 0, 0] : [0, 0, -v, 0, 0, 0] }); return; }
      const f = on[l.on]; if (!f || !m.joints[f.i] || !m.joints[f.j]) { err.push(`${at}: ไม่พบชิ้น ${l.on || '-'}`); return; }
      const L = Math.hypot(...m.joints[f.i].map((q, k) => q - m.joints[f.j][k]));
      if (l.type === 'P') { const a = num(l.a, L / 2); if (a < 0 || a > L + 1e-3) err.push(`${at}: ระยะ ${a} ม. อยู่นอกชิ้น ${l.on} (ยาว ${L.toFixed(2)} ม.)`); else m.loads.push({ case: l.case, frame: l.on, dir: l.dir, a, P: v }); }
      else m.loads.push({ case: l.case, frame: l.on, dir: l.dir, a: 0, b: L, wa: v, wb: v });
    });
    const has = new Set(m.cases), combos = Object.fromEntries(Object.entries(COMBOS).filter(([, f]) => Object.keys(f).every(c => has.has(c))));
    return { model: m, combos, err: [...new Set(err)] };
  }
  return { presets, make, defaults, toModel, secProps, CASES, SUPS, COMBOS };
});

/* UD Total Station — สร้างโมเดลอาคาร 3 มิติจากกริด (ไม่มีโมเดล) · แท็บวิเคราะห์ "กำหนดเอง" แบบ "อาคาร 3 มิติ"
 * build(spec, { lib, tables }) → { err: [ข้อความ], model: .bm.json, count: { columns, beams, slabs, supports }, area, load: { DL, SDL, LL } กก. }
 * spec = { name, x, y: ระยะกริด "4, 4, 3.5" หรือ "3@4, 3.5" (ม.), h: ความสูงแต่ละชั้น จากชั้นล่างขึ้นไป (ม.), depth: หลังฐานรากต่ำจากระดับ ±0.00 (ม. · 0 = โคนเสาอยู่ที่ ±0.00),
 *          cb, ch: เสา · bb, bh: คาน · gb, gh: คานชั้นล่าง (ม.) · fc (ksc) specimen: 'cube' | 'cylinder',
 *          ground: 'none' | 'beam' | 'slab' (ชั้นล่าง) · roof: 'beam' | 'slab' | 'steel' คานและหลังคาเหล็กตาม rf (lib/roofbuild.js) (ชั้นบนสุด) · slab: 'cast' | 'precast' · t: ความหนาพื้น (ม.),
 *          sdl, ll: พื้นทุกชั้น · rsdl, rll: พื้นชั้นบนสุด (กก./ตร.ม.) · base: 'fixed' | 'pinned',
 *          wall: '' | ชนิดในคลังน้ำหนัก | 'other' · wallw (กก./ตร.ม. เมื่อเป็น other) · wopen: หักช่องเปิด (%) · V50 '' = ไม่คิดลม · terrain, Iw, cpi }  ผนังรอบอาคารและลม: lib/buildload.js
 *          real: true = ผนังจริง (lib/buildwall.js) ต้องมี wallt ความหนา (ม.) และ wfin ผิวผนัง ไม่ใช้ wopen · ชนิดที่คลังไม่มีน้ำหนักต้องกรอก wallw
 * ระดับชั้น = หลังคาน = หลังพื้น · จุดต่ออยู่ที่แนวกริดตัดกัน · ค่าที่ผู้ใช้ไม่ได้กรอกไม่เดาให้ (กำลังคอนกรีต น้ำหนักบนพื้น)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./loadgen.js'), require('./buildload.js'), require('./roofbuild.js'), require('./buildwall.js'));
  else root.GridModel = factory(root.LoadGen, root.BuildLoad, root.RoofBuild, root.BuildWall);
})(typeof self !== 'undefined' ? self : this, function (LoadGen, BuildLoad, RoofBuild, BuildWall) {
  'use strict';
  const MAX_LINES = 30, MAX_STOREYS = 10, MAX_MEMBERS = 2000, r3 = v => Math.round(v * 1000) / 1000, blank = v => v === undefined || v === null || String(v).trim() === '', num = v => (blank(v) ? NaN : Number(String(v).replace(/,/g, '')));
  const defaults = () => ({ name: 'อาคารใหม่', x: '4, 4, 4', y: '4, 4', h: '3.5, 3.2', depth: 1.5, cb: 0.25, ch: 0.25, bb: 0.2, bh: 0.4, gb: 0.2, gh: 0.4, fc: '', specimen: 'cube', ground: 'beam', roof: 'slab', slab: 'cast', t: 0.12, sdl: '', ll: '', rsdl: '', rll: '', base: 'fixed', wall: '', wallw: '', wallt: '', wfin: '', wopen: '', V50: '', terrain: '', Iw: '', cpi: '' });
  /** "4, 4, 3.5" หรือ "3@4, 3.5" (3 ช่วง ช่วงละ 4) → [ตัวเลข] · อ่านไม่ออก = NaN */
  const list = v => String(v === undefined || v === null ? '' : v).replace(/\s*@\s*/g, '@').split(/[\s,;+]+/).filter(Boolean).flatMap(q => { const r = /^(\d{1,2})@([\d.]+)$/.exec(q); return r ? Array(+r[1]).fill(+r[2]) : [Number(q)]; });
  /** ชื่อแนว Y: A … Z, AA, AB … */
  const letter = i => (i >= 26 ? letter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26);

  function build(s, D) {
    const err = [], sizes = (k, t, max) => { const L = list(s[k]); if (!L.length || L.some(v => !(v > 0 && v <= 50))) err.push(`${t}: ใส่ตัวเลขมากกว่าศูนย์ คั่นด้วยจุลภาค เช่น 4, 4, 3.5 หรือ 3@4`); else if (L.length > max) err.push(`${t}: ใส่ได้ไม่เกิน ${max} ช่วง`); return L; };
    const X = sizes('x', 'ระยะกริดแนว X', MAX_LINES), Y = sizes('y', 'ระยะกริดแนว Y', MAX_LINES), H = sizes('h', 'ความสูงชั้น', MAX_STOREYS);
    const val = (k, t, min0) => { const v = num(s[k]); if (!(min0 ? v >= 0 : v > 0) || v === Infinity) { err.push(`${t}: ${blank(s[k]) ? 'ยังไม่ได้กรอก' + (min0 ? ' (ไม่มีให้ใส่ 0)' : '') : min0 ? 'ต้องไม่ติดลบ' : 'ต้องมากกว่าศูนย์'}`); } return v; }, size = (k, t) => { const v = val(k, t); if (v > 3) err.push(`${t}: มากกว่า 3 ม. ตรวจหน่วย (ใส่เป็นเมตร)`); return v; };
    const depth = val('depth', 'ความลึกถึงหลังฐานราก', true), low = s.ground === 'beam' || s.ground === 'slab', deck = s.roof === 'slab', mid = H.length > 1, floors = mid || s.ground === 'slab', anySlab = floors || deck;
    const cb = size('cb', 'เสา กว้าง'), ch = size('ch', 'เสา ลึก'), bb = size('bb', 'คาน กว้าง'), bh = size('bh', 'คาน ลึก'), gb = low ? size('gb', 'คานชั้นล่าง กว้าง') : 0, gh = low ? size('gh', 'คานชั้นล่าง ลึก') : 0;
    const fc = val('fc', 'กำลังอัดคอนกรีต'); if (fc > 0 && (fc < 100 || fc > 1000)) err.push('กำลังอัดคอนกรีต: ต้องอยู่ระหว่าง 100 ถึง 1,000 กก./ตร.ซม.');
    const t = anySlab ? size('t', 'ความหนาพื้น') : 0, sdl = floors ? val('sdl', 'วัสดุปูและฝ้า', true) : 0, ll = floors ? val('ll', 'น้ำหนักจร', true) : 0, rsdl = deck ? val('rsdl', 'วัสดุปูและฝ้า ชั้นบนสุด', true) : 0, rll = deck ? val('rll', 'น้ำหนักจร ชั้นบนสุด', true) : 0;
    if (blank(s.name)) err.push('ชื่ออาคาร: ยังไม่ได้กรอก');
    if (low && depth === 0) err.push('มีคานชั้นล่าง: ความลึกถึงหลังฐานรากต้องมากกว่าศูนย์');
    const own = s.real ? !!s.wall && !BuildWall.LIB.has(s.wall) : s.wall === 'other', it = s.wall && !own ? ((D && D.lib && D.lib.items) || []).find(q => q.key === s.wall) : null; if ((s.wall && !own && !it) || (s.V50 && !(D && D.tables))) err.push(D && D.err ? 'โหลดตารางน้ำหนักวัสดุและลมไม่ได้: ' + D.err : 'กำลังโหลดตารางน้ำหนักวัสดุและลม');
    const wallw = own ? val('wallw', 'น้ำหนักผนัง') : it ? it.value : 0, wopen = s.wall && !s.real && !blank(s.wopen) ? num(s.wopen) : 0; if (!(wopen >= 0 && wopen < 100)) err.push('หักช่องเปิด: ใส่ 0 ถึงน้อยกว่า 100%');
    const wallt = s.wall && s.real ? val('wallt', 'ความหนาผนัง') : 0; if (s.wall && s.real && !BuildWall.FIN[s.wfin]) err.push('ผนัง: ยังไม่ได้เลือกผิวผนัง');
    if (s.V50) for (const [k, t] of [['terrain', 'สภาพภูมิประเทศ'], ['Iw', 'ความสำคัญของอาคาร'], ['cpi', 'ช่องเปิดของอาคาร']]) if (!s[k] && !(k === 'terrain' && +s.V50 === 25)) err.push(`ลม: ยังไม่ได้เลือก${t}`);
    if (s.roof === 'steel' && D && D.lib) err.push(...RoofBuild.check(s.rf || {}, D.lib).map(e => 'หลังคาเหล็ก ' + e));
    if (err.length) return { err };

    const cum = L => L.reduce((a, v) => a.concat(r3(a[a.length - 1] + v)), [0]), gx = cum(X), gy = cum(Y), nx = gx.length, ny = gy.length, top = H.length;
    const levels = []; if (depth > 0) levels.push({ name: 'FOOT', z: r3(-depth), desc: 'หลังฐานราก' });
    cum(H).forEach((z, i) => levels.push({ name: i === top ? 'RF' : i ? i + 1 + 'F' : 'GL', z, desc: i === top ? 'ชั้นบนสุด' : 'ชั้น ' + (i + 1) }));
    const framed = l => (l.name === 'GL' ? low : l.name !== 'FOOT'), slabbed = l => (l.name === 'GL' ? s.ground === 'slab' : l.name === 'RF' ? deck : l.name !== 'FOOT');
    // ชั้นล่างไม่มีคาน: เสายาวต่อเนื่องจากฐานราก
    const L = levels.filter((l, i) => i === 0 || framed(l)), perFloor = nx * (ny - 1) + ny * (nx - 1), total = nx * ny * (L.length - 1) + perFloor * L.filter(framed).length;
    if (total > MAX_MEMBERS) return { err: [`อาคารมี ${total.toLocaleString('en-US')} ชิ้นส่วน มากกว่าที่คำนวณในเบราว์เซอร์ได้ (${MAX_MEMBERS.toLocaleString('en-US')}) ลดจำนวนช่วงหรือชั้น`] };

    const user = { status: 'user' }, sec = (b, h) => `RC-${r3(b * 100)}x${r3(h * 100)}`, sections = [], addSec = (b, h) => { const id = sec(b, h); if (!sections.some(q => q.id === id)) sections.push({ id, kind: 'rc_rect', b, h, ...user }); return id; };
    const m = {
      schema_version: '0.1', meta: { name: String(s.name).trim(), design_method: 'WSD', built: 'grid', units: { length: 'm', force: 'kgf', stress: 'ksc' }, notes: ['สร้างจากกริดในแท็บวิเคราะห์ ปริมาณงานมีเฉพาะโครงสร้างและหลังคา'] },
      grids: gx.map((c, i) => ({ name: String(i + 1), axis: 'X', coord: c })).concat(gy.map((c, i) => ({ name: letter(i), axis: 'Y', coord: c }))), levels,
      materials: [{ id: 'CONC', kind: 'concrete', fc, specimen: s.specimen === 'cylinder' ? 'cylinder' : 'cube', unit_weight: 2400, ...user }], sections, nodes: [], members: [], supports: [], slabs: [],
      loads: { patterns: [{ id: 'DL', kind: 'dead', self_weight: true }, { id: 'SDL', kind: 'super_dead' }, { id: 'LL', kind: 'live' }], area_loads: [], member_loads: [] }, combos: []
    };
    const cs = addSec(cb, ch), bs = addSec(bb, bh), gs = low ? addSec(gb, gh) : '', at = (i, j) => `${i + 1}${letter(j)}`, N = (i, j, l) => `N-${at(i, j)}-${l.name}`, count = { columns: 0, beams: 0, slabs: 0, supports: 0 }, load = { DL: 0, SDL: 0, LL: 0, wall: 0 }; let area = 0;
    const put = (id, mark, type, i, j, section, level, b, h, len) => { m.members.push({ id, mark, type, i, j, section, material: 'CONC', level: level.name, ...user }); count[type === 'column' ? 'columns' : 'beams']++; load.DL += b * h * len * 2400; };
    L.forEach((l, k) => {
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        m.nodes.push({ id: N(i, j, l), x: gx[i], y: gy[j], z: l.z, grid: `${i + 1}/${letter(j)}`, level: l.name });
        if (k) put(`C-${at(i, j)}-${l.name}`, 'C1', 'column', N(i, j, L[k - 1]), N(i, j, l), cs, l, cb, ch, l.z - L[k - 1].z); else { m.supports.push({ id: `S-${at(i, j)}`, node: N(i, j, l), kind: 'pin_only', fixity: s.base === 'pinned' ? 'pinned' : 'fixed', ...user }); count.supports++; }
      }
      if (!framed(l) || !k) return;
      const g = l.name === 'GL', type = g ? 'tie_beam' : 'beam', mark = g ? 'GB' : 'B', S = g ? gs : bs, b = g ? gb : bb, h = g ? gh : bh;
      for (let j = 0; j < ny; j++) for (let i = 0; i + 1 < nx; i++) put(`${mark}-${l.name}-${letter(j)}-${i + 1}`, mark + '1', type, N(i, j, l), N(i + 1, j, l), S, l, b, h, gx[i + 1] - gx[i]);
      for (let i = 0; i < nx; i++) for (let j = 0; j + 1 < ny; j++) put(`${mark}-${l.name}-${i + 1}-${letter(j)}`, mark + '2', type, N(i, j, l), N(i, j + 1, l), S, l, b, h, gy[j + 1] - gy[j]);
      if (!slabbed(l)) return;
      for (let i = 0; i + 1 < nx; i++) for (let j = 0; j + 1 < ny; j++) {
        const id = `P-${l.name}-${at(i, j)}`, A = X[i] * Y[j], top_ = l.name === 'RF', q = [['SDL', top_ ? rsdl : sdl], ['LL', top_ ? rll : ll]];
        m.slabs.push({ id, mark: top_ ? 'S2' : 'S1', kind: s.slab === 'precast' ? 'precast' : 'cast', t, top: l.z, level: l.name, storey: levels.filter(o => o.name !== 'FOOT').indexOf(l) + 1, polygon: [[gx[i], gy[j]], [gx[i + 1], gy[j]], [gx[i + 1], gy[j + 1]], [gx[i], gy[j + 1]]], material: 'CONC', ...user });
        count.slabs++; area += A; load.DL += A * t * 2400;
        for (const [p, v] of q) { load[p] += A * v; if (v > 0) m.loads.area_loads.push({ id: `AL-U-${id}-${p}`, pattern: p, targets: [id], value: v, ...user }); }
      }
    });
    m.combos = LoadGen.stdCombos(m.loads.patterns);
    if (s.wall) { const B = BuildLoad.storeys(m).flatMap(q => q.beams), name = it ? it.name : s.wallname || 'ผนัง', r = s.real ? BuildWall.put(m, B, { key: s.wall, name, w: wallw, t: wallt, fin: s.wfin }) : BuildLoad.setWalls(m, B, { name, w: wallw, open: wopen }); if (r.err) return { err: ['ผนังรอบอาคาร: ' + r.err] }; load.wall = r.kg; }
    let rf = null; if (s.roof === 'steel') { rf = RoofBuild.apply(m, s.rf || {}, D); if (rf.err) return { err: rf.err.map(e => 'หลังคาเหล็ก ' + e) }; }
    if (s.V50) { const r = BuildLoad.setWind(m, { V50: +s.V50, terrain: +s.V50 === 25 ? 'A' : s.terrain, Iw: +s.Iw, cpi_case: +s.cpi, status: 'user', by: 'กรอกในหน้าสร้างอาคาร' }, D.tables); if (r.err) return { err: [r.err + ' เลือก "ไม่คิดลม" เพื่อสร้างอาคารก่อนได้'] }; }
    return { err, model: m, count, area, load, gx, gy, levels: L, rf };
  }
  return { build, defaults, letter, list, MAX_MEMBERS };
});

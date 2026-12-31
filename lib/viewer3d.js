/*! viewer3d.js — แสดง .bm.json เป็น 3 มิติด้วย three.js r128 (ต้องโหลด THREE และ THREE.OrbitControls ก่อน)
 * พิกัด .bm.json: X ตามกริดตัวเลข, Y ตามกริดตัวอักษร, Z ขึ้น → three: x = X, y = Z, z = −Y
 * ทุก mesh มี userData.id = id ชิ้นส่วนใน .bm.json เพื่อคลิกโยงกับ BOQ
 */
(function (root) {
  'use strict';
  // ธีมเทอร์มินัล: คอนกรีตเทาเขียวเย็น เส้นขอบเรืองเขียว เหล็กเสริมเขียวสว่าง
  const COLORS = {
    footing: 0x4d5f57, column: 0x7c8d85, beam: 0x6b7d75, tie_beam: 0x5f7169, lintel: 0x8a9a92,
    steel: 0xc9a227, slab: 0x58695f, wall: 0x9a8f7a, roof: 0x1d6b48, finish: 0x2f8f5b, opening: 0x18c9c9,
    ceiling: 0xb8c8be, mep: 0xffb000, gravel: 0x8c8577, existing: 0x444444, rebar: 0x39ff14, stirrup: 0xc6ff00,
  };
  const EDGE = 0x00ff41, HILITE = 0xd8ffe0, BG = 0x000000;
  // ธีม 3D: terminal (มืด) / dos (สว่าง แบบ MS-DOS Shell)
  const THEMES = {
    terminal: { bg: BG, edge: EDGE, hot: HILITE, hotEdge: 0xffffff, grid: 0x00ff41, gridOp: [0.13, 0.28], gl: '#18ffff', glFill: 'rgba(0,10,12,0.85)', shadow: 0.55 },
    plain: { bg: 0xeef1f5, edge: 0x334155, hot: 0x60a5fa, hotEdge: 0x1d4ed8, grid: 0x94a3b8, gridOp: [0.2, 0.4], gl: '#1d4ed8', glFill: 'rgba(255,255,255,0.95)', shadow: 0.25, soft: 0.5 },
    dark: { bg: 0x232b2e, edge: 0x0c1113, hot: 0x5eead4, hotEdge: 0xffffff, grid: 0x8fa3a0, gridOp: [0.14, 0.3], gl: '#6fcbe0', glFill: 'rgba(30,37,40,0.95)', shadow: 0.45, soft: 0.4 },
    dos: { bg: 0xa8a8a8, edge: 0x000000, hot: 0x5555ff, hotEdge: 0x0000a8, grid: 0x545454, gridOp: [0.18, 0.4], gl: '#0000a8', glFill: 'rgba(255,255,255,0.95)', shadow: 0.3 },
  };
  const CONCRETE = ['ฐานราก', 'เสา', 'คาน', 'พื้น', 'ผนัง คสล.', 'บันได'];
  // ชั้นข้อมูลแบ่งเป็นหมวด (ชื่อกลุ่ม = key ภายใน · LABEL = ชื่อที่แสดง)
  const CATS = [
    ['โครงสร้าง', ['ฐานราก', 'เสา', 'คาน', 'พื้น', 'ผนัง คสล.', 'บันได', 'เหล็กรูปพรรณ', 'เหล็กเสริม']],
    ['สถาปัตย์', ['ผนัง', 'เสาเอ็น-ทับหลัง', 'ประตู-หน้าต่าง', 'งานผิว', 'ฝ้า', 'โครงคร่าวฝ้า', 'หลังคา', 'ครอบหลังคา', 'เชิงชาย-ปั้นลม', 'รางน้ำฝน', 'งานตกแต่ง', 'เคาน์เตอร์-อุปกรณ์']],
    ['เครื่องเรือนและสวน', ['เครื่องเรือน']],
    ['สุขาภิบาล', ['ท่อประปา', 'ท่อระบายน้ำ', 'สุขภัณฑ์', 'อุปกรณ์สุขาภิบาล']],
    ['ไฟฟ้า', ['ดวงโคม', 'สวิตช์-เต้ารับ', 'ตู้ไฟ', 'ท่อร้อยสาย']]];
  const LABEL = { 'เสา': 'เสา-ตอม่อ', 'เหล็กรูปพรรณ': 'โครงหลังคาเหล็ก', 'หลังคา': 'แผ่นมุงหลังคา' };
  // รหัสซ้ำข้ามหมวด (เช่น บันได ST-1 กับถังบำบัด ST-1): ชิ้นงานระบบใช้กุญแจ <รหัส>~sys เพื่อให้แตะ ไฮไลต์ และดูข้อมูลได้ทีละตัว · ไม่แก้รหัสในโมเดล
  const SYS = '~sys', SYSG = new Set(CATS.filter(c => c[0] === 'สุขาภิบาล' || c[0] === 'ไฟฟ้า').flatMap(c => c[1]));
  function dupIds(m) {
    const b = new Set(), d = new Set(), mep = m.mep || {}, ids = (o, f) => ['members', 'supports', 'slabs', 'walls', 'openings', 'roofs', 'finishes', 'stairs', 'pipes', 'fixtures', 'equipment', 'points', 'panels', 'conduits', 'routes'].forEach(k => Array.isArray((o || {})[k]) && o[k].forEach(e => e && e.id && f(e.id)));
    ids(m, i => b.add(i)); [mep.plumbing, mep.electrical, { routes: (m.quantities || {}).routes }].forEach(o => ids(o, i => b.has(i) && d.add(i)));
    return d;
  }
  const keyOf = u => u.key || u.id;
  const ARCH = CATS.slice(1).flatMap(c => c[1]);
  // ขนาดโตนอกท่อ (ม.) ตามขนาดเรียก
  const PIPE_OD = { '1/2"': 0.0213, '3/4"': 0.0267, '1"': 0.0334, '1 1/4"': 0.0422, '1 1/2"': 0.0483, '2"': 0.0603, '2 1/2"': 0.073, '3"': 0.0889, '4"': 0.1143, '6"': 0.1683, '8"': 0.2191 };
  const pipeOD = d => PIPE_OD[String(d).replace(/\s+/g, ' ').trim()] || (parseFloat(d) > 0 ? parseFloat(d) * 0.0254 : 0.03);
  // ลายผิววัสดุ (canvas) — repeat ตามขนาดชิ้น
  const TEX = {};
  function texCanvas(kind) {
    if (TEX[kind]) return TEX[kind];
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
    if (kind === 'tile') { c.fillStyle = '#eef3f6'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#9fb0ba'; c.lineWidth = 3; c.strokeRect(1, 1, 126, 126); }
    else if (kind === 'brick') { c.fillStyle = '#d8d0c4'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#b4583c';
      for (let r = 0; r < 4; r++) for (let k = -1; k < 3; k++) c.fillRect(k * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28); }
    else if (kind === 'granito') { c.fillStyle = '#cfc9bd'; c.fillRect(0, 0, 128, 128); for (let i = 0; i < 260; i++) { c.fillStyle = ['#8f877a', '#e9e4da', '#a69c8c'][i % 3]; c.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
      c.strokeStyle = '#a49d90'; c.lineWidth = 2; c.strokeRect(1, 1, 126, 126); }
    return (TEX[kind] = cv);
  }
  function texMat(kind, ru, rv, color) {
    const t = new THREE.CanvasTexture(texCanvas(kind)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(ru, 0.01), Math.max(rv, 0.01));
    return new THREE.MeshLambertMaterial({ color: color || 0xffffff, map: t, side: THREE.DoubleSide });
  }
  // v7.0 คลังวัสดุ (lib/matlib.js): วัสดุงานผิวจำขนาดชิ้น (fdim = [กว้าง, สูง] ม. ต่อช่วง UV 0–1 · [1, 1] = UV เป็นเมตร · null = ไม่มี UV ใช้สีอย่างเดียว)
  //   → เปลี่ยนวัสดุใน 3D ได้ทันทีโดยไม่สร้างโมเดลใหม่ (Viewer.setLooks)
  const fdimTag = (mt, fd) => { mt.userData.fdim = fd; return mt; };
  function fm(fin, wm, hm, nouv) {
    return fdimTag(fin.tex && !nouv ? texMat(fin.tex, wm / fin.cell[0], hm / fin.cell[1]) : new THREE.MeshLambertMaterial({ color: fin.color ?? 0xdfe2df, side: THREE.DoubleSide }), nouv ? null : [wm, hm]);
  }
  const LOOKTEX = {};
  function lookCanvas(lk) {
    const L = root.MatLib, k = JSON.stringify(L.lookOf(lk)); if (LOOKTEX[k]) return LOOKTEX[k];
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; L.draw(cv.getContext('2d'), lk, 256, 256); return (LOOKTEX[k] = cv);
  }
  /** วัสดุจากลายในคลัง · fd = fdim ของชิ้น (null = สีอย่างเดียว) */
  function lookMat(lk, fd) {
    const L = root.MatLib, l = L.lookOf(lk), rep = L.repeatOf(l);
    if (!rep || !fd) return new THREE.MeshLambertMaterial({ color: L.hex(l.color), side: THREE.DoubleSide });
    const t = new THREE.CanvasTexture(lookCanvas(l)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(fd[0] / rep[0], 0.01), Math.max(fd[1] / rep[1], 0.01));
    return new THREE.MeshLambertMaterial({ color: 0xffffff, map: t, side: THREE.DoubleSide });
  }
  /** ผืนจางหาย: ทึบถึง 35% ของรัศมี แล้วจางจนใสก่อนถึงขอบแผ่น */
  function fadeEdge(mesh, R) {
    const p = mesh.geometry.attributes.position, c = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { const t = Math.min(1, Math.max(0, (Math.hypot(p.getX(i), p.getY(i)) / R - 0.35) / 0.6)); c.set([1, 1, 1, 1 - t * t * (3 - 2 * t)], i * 4); }
    mesh.geometry.setAttribute('color', new THREE.BufferAttribute(c, 4)); mesh.material.vertexColors = true;
  }
  const FINISH = {   // ผิวผนังตามป้ายวัสดุ ①–⑦: สี / ลาย (ขนาดลาย ม.)
    '1': { color: 0xf1ede4 }, '2': { tex: 'tile', cell: [0.30, 0.30] }, '4': { tex: 'brick', cell: [0.40, 0.26] }, '6': { color: 0xc8b89a }, '7': { color: 0x4f565d } };
  // กล่องหมุนตามทิศหันหน้า: ศูนย์กลาง (x, y, z) · df = ลึก (ตามทิศหน้า) · ds = กว้าง · dz = สูง · rot = องศาทิศหน้าในแปลน
  function obox(x, y, z, df, ds, dz, rot, mat) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(df, dz, ds), mat); m.position.copy(P(x, y, z)); m.rotation.y = (rot || 0) * Math.PI / 180; return m;
  }
  // ทรงกระบอก/วงรีตั้ง: rf = รัศมีตามทิศหน้า · rs = รัศมีด้านข้าง
  function ocyl(x, y, z0, z1, rf, rs, rot, mat, seg) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, z1 - z0, seg || 24), mat); m.scale.set(rf, 1, rs);
    m.position.copy(P(x, y, (z0 + z1) / 2)); m.rotation.y = (rot || 0) * Math.PI / 180; return m;
  }
  const loc = (x, y, rot, f, sd) => { const c = Math.cos((rot || 0) * Math.PI / 180), sn = Math.sin((rot || 0) * Math.PI / 180); return [x + f * c - sd * sn, y + f * sn + sd * c]; };
  const P = (x, y, z) => new THREE.Vector3(x, z, -y);

  /** กำแพงกันดิน → รูปทรงที่ใช้วาด (v8.25 · ตรง takeoff/BOQ): ระยะ u = จากหน้าผนังด้านนอกไปฝั่งดิน · a = ตามยาวจาก start */
  function retainGeo(w, glz) {
    const u = { '+X': [1, 0], '-X': [-1, 0], '+Y': [0, 1], '-Y': [0, -1] }[w.dir || '+X'] || [1, 0], nl = [-u[1], u[0]], sn = w.soil === 'right' ? [-nl[0], -nl[1]] : nl;
    const typ = w.type || 'cant', yut = typ === 'L' || typ === 'pile', tb = +w.tb, tw = +w.tw, t1 = yut ? Math.min(+w.t1 || tw, tw) : tw;
    const B1 = yut ? 0 : +w.B1 || 0, B2 = +w.B2, L = +w.length, H = +w.H, bot = w.bottom !== undefined ? +w.bottom : glz - tb;
    const at = (off, along, z) => [w.start[0] + u[0] * along + sn[0] * off, w.start[1] + u[1] * along + sn[1] * off, z];
    const uS = z => t1 + (tw - t1) * Math.max(0, Math.min(1, (bot + H - z) / Math.max(H - tb, 1e-6)));   // ผิวผนังด้านดินที่ระดับ z
    const piles = [], p = typ === 'pile' ? w.piles : null; let na = 0, sa = 0, pileW = 0.22;
    if (p && p.at > 0) {   // จำนวน = แถว × (ปัดขึ้น(ยาว/@) + 1) = BOQ · ตามยาวร่นหัวท้าย = edge แล้วเฉลี่ย (Earth 3 ธ.ค. 2569)
      const rows = Math.trunc(p.rows || 2), e = p.edge !== undefined ? +p.edge : 0.3, s2 = +p.s2 > 0 ? +p.s2 : Math.max(0.1, B2 - 2 * e);
      na = Math.ceil(L / p.at - 1e-9) + 1; const ea = Math.min(e, L / 2); sa = na > 1 ? (L - 2 * ea) / (na - 1) : 0;
      pileW = +p.size || ((String(p.type || '').match(/(\d+(?:\.\d+)?)/) || [])[1] ? (v => v > 1 ? v / 100 : v)(+String(p.type).match(/(\d+(?:\.\d+)?)/)[1]) : 0.22);
      for (let r = 0; r < rows; r++) for (let k = 0; k < na; k++) piles.push([e + r * (rows > 1 ? s2 / (rows - 1) : 0), na > 1 ? ea + k * sa : L / 2]);
    }
    const weeps = [], wp = w.weep, wr = wp && wp.n > 0 ? wp : null; let weepR = 0.03;
    if (wr) {   // แถวล่าง n1 รู @s กึ่งกลางตามยาว · แถวบน (2 แถวสลับ) n1−1 รู เลื่อน s/2 · ระดับจาก weep.z ไม่มี = หลังฐาน + 0.15 / +1.00
      const s = +wr.s > 0 ? +wr.s : 2, two = +wr.rows === 2, n1 = two ? Math.ceil((wr.n + 1) / 2) : wr.n, n2 = wr.n - n1, off = (L - (n1 - 1) * s) / 2;
      const z = Array.isArray(wr.z) ? wr.z : [tb + 0.15, tb + 1.15];
      for (let k = 0; k < n1; k++) weeps.push([off + k * s, bot + +z[0]]);
      for (let k = 0; k < n2; k++) weeps.push([off + s / 2 + k * s, bot + +(z[1] !== undefined ? z[1] : +z[0] + 1)]);
      const dm = String(wr.dia || '2"').match(/(\d+(?:\.\d+)?)/); weepR = dm ? +dm[1] * 0.0254 / 2 : 0.03;
    }
    return { typ, u, sn, at, L, H, bot, tb, tw, t1, B1, B2, uS, piles, na, sa, pileW, weeps, weepR };
  }
  /** เหล็กเสริมกำแพงกันดิน 3D (v8.26 · จำนวนเส้นตรง BOQ rebartk · รูปตามรูปตัด rcfig): หุ้มฐาน cv (ฐานราก) · หุ้มผนัง 2.5 ซม.
   *  แบบยื่น {wall, base, heel, temp} · ชิดเขต/บนเข็ม {wall[Ø,@(,ตัด)], mid[Ø,@,เริ่ม], out, horiz, heel, base, temp} → {main, tie, dm, dt} */
  function retainBars(w, glz, cv) {
    const g = retainGeo(w, glz), rb = w.rebar || {}, main = [], dm = [], cw = 0.025, { L, H, tb, tw, B1, B2, bot, uS } = g;
    const d_ = k => ((rb[k] || [])[0] || 12) / 1000, al = sp => { const n = Math.floor(L / sp + 1e-9) + 1; return Array.from({ length: n }, (_, k) => n > 1 ? cw + k * (L - 2 * cw) / (n - 1) : L / 2); };
    const put = (k, pts) => al(rb[k][1]).forEach(a => { for (let i = 0; i < pts.length - 1; i++) { main.push([g.at(pts[i][0], a, bot + pts[i][1]), g.at(pts[i + 1][0], a, bot + pts[i + 1][1])]); dm.push(+rb[k][0] || 12); } });
    const lon = (k, u, z) => { main.push([g.at(u, cw, bot + z), g.at(u, L - cw, bot + z)]); dm.push(+rb[k][0] || 12); };   // เหล็กตามยาว
    const u0 = -B1, uB = B2, zBb = cv + d_('base') / 2, zHt = tb - cv - d_('heel') / 2;
    if (rb.base) put('base', [[u0 + cv, tb - cv], [u0 + cv, zBb], [uB - cv, zBb], [uB - cv, tb - cv]]);
    if (rb.heel) put('heel', [[u0 + cv, zHt], [uB - cv, zHt]]);
    const sT = rb.temp ? +rb.temp[1] || 0.25 : 0;
    if (g.typ === 'L' || g.typ === 'pile') {
      const inS = z => uS(bot + z) - cw - d_('wall') / 2;
      if (rb.out) put('out', [[cw + d_('out') / 2, H - cw], [cw + d_('out') / 2, zBb + d_('base')], [Math.min(uB - cv, 0.35), zBb + d_('base')]]);
      const zCut = rb.wall && rb.wall.length > 2 ? Math.min(tb + +rb.wall[2], H - cw) : H - cw;
      if (rb.wall) put('wall', [[inS(zCut), zCut], [inS(tb), tb], [inS(tb), zBb + d_('base')], [Math.min(uB - cv, inS(tb) + 0.4), zBb + d_('base')]]);
      if (rb.mid) { const z0 = tb + +rb.mid[2]; put('mid', [[inS(z0) - 0.03, z0], [inS(H - cw) - 0.03, H - cw]]); }
      if (rb.horiz) { const sp = +rb.horiz[1] || 0.25, n = Math.floor((H - tb) / sp + 1e-9) + 1, hz = H - tb - cw - 0.1;   // BOQ: ปัดลง(hw/@)+1 เส้น
        for (let k = 0; k < n; k++) { const z = tb + 0.1 + (n > 1 ? k * hz / (n - 1) : 0); lon('horiz', inS(z) - d_('wall') / 2 - d_('horiz') / 2, z); } }
      if (rb.temp) { const n = Math.floor((B1 + B2) / sT + 1e-9) + 1;   // ชั้นเดียว = As ชีต: สลับล่าง/บน (มีเหล็กบนฐาน)
        for (let k = 0; k < n; k++) { const u = u0 + cv + 0.05 + (n > 1 ? k * (uB - u0 - 2 * cv - 0.1) / (n - 1) : 0), top = rb.heel && k % 2;
          lon('temp', u, top ? zHt - d_('heel') / 2 - d_('temp') / 2 : zBb + d_('base') / 2 + d_('temp') / 2); } }
    } else {
      const uW = tw - cw - d_('wall') / 2;
      if (rb.wall) put('wall', [[uW, H - cw], [uW, zBb + d_('base')], [Math.max(u0 + cv + 0.05, uW - 0.4), zBb + d_('base')]]);
      if (rb.temp) {   // BOQ: ผนัง ปัดลง(hw/@)+1 + ฐาน (ปัดลง(B/@)+1) × (มีเหล็กบน 2 : 1)
        const na = Math.floor((H - tb) / sT + 1e-9) + 1, nb = Math.floor((B1 + B2) / sT + 1e-9) + 1, hz = H - tb - cv - 0.1;
        for (let k = 0; k < na; k++) lon('temp', uW - d_('wall') / 2 - d_('temp') / 2, tb + 0.1 + (na > 1 ? k * hz / (na - 1) : 0));
        for (let k = 0; k < nb; k++) { const u = u0 + cv + 0.05 + (nb > 1 ? k * (uB - u0 - 2 * cv - 0.1) / (nb - 1) : 0);
          lon('temp', u, zBb + d_('base') / 2 + d_('temp') / 2); if (rb.heel) lon('temp', u, zHt - d_('heel') / 2 - d_('temp') / 2); }
      }
    }
    if (w.type === 'pile' && w.piles && w.piles.dowel && w.piles.kind !== 'bored') {   // เดือยหัวเข็ม: nd เส้นต่อต้น ยาวรวม (ในฐาน tb−cv + ฝังในเข็ม)
      const [nd, dd, ld] = w.piles.dowel, r = g.pileW / 2 - 0.05;
      g.piles.forEach(([u, a]) => { for (let i = 0; i < Math.trunc(nd); i++) { const t = 2 * Math.PI * i / Math.trunc(nd) + Math.PI / 4, du = r * Math.cos(t), da = r * Math.sin(t);
        main.push([g.at(u + du, a + da, bot + tb - cv), g.at(u + du, a + da, bot + tb - cv - ld)]); dm.push(+dd || 12); } });
    }
    return { main, tie: [], dm, dt: 6 };
  }
  /** แท่งปริซึมตามแนวยาว: sec = หน้าตัด [[u, z], ...] (นูน) · at(u, a, z) → พิกัด .bm.json · ยาว L */
  function prismAlong(sec, at, L, mat) {
    const g = new THREE.BufferGeometry(), v = [], n = sec.length;
    const q = (pt, a) => { const r = P(...at(pt[0], a, pt[1])); return [r.x, r.y, r.z]; };
    const tri = (A, B, C) => v.push(...A, ...B, ...C);
    for (let i = 1; i < n - 1; i++) { tri(q(sec[0], 0), q(sec[i + 1], 0), q(sec[i], 0)); tri(q(sec[0], L), q(sec[i], L), q(sec[i + 1], L)); }
    for (let i = 0; i < n; i++) { const A = sec[i], B = sec[(i + 1) % n]; tri(q(A, 0), q(B, 0), q(B, L)); tri(q(A, 0), q(B, L), q(A, L)); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  }
  /** ทรงกระบอกระหว่างจุด a–b (พิกัด .bm.json) รัศมี r */
  function cylBetween(a, b, r, mat) {
    const va = P(...a), vb = P(...b), d = vb.clone().sub(va), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 16), mat);
    m.position.copy(va.clone().add(vb).multiplyScalar(0.5)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
  }

  function roofPlanes(rf) {
    // พอร์ตจาก phiso roof_planes (gable / hip / shed / flat) ในพิกัด X,Y,Z ของ .bm.json
    const xs = rf.outline.map(p => p[0]), ys = rf.outline.map(p => p[1]);
    const x1 = Math.min(...xs), x2 = Math.max(...xs), y1 = Math.min(...ys), y2 = Math.max(...ys), z0 = rf.eave;
    const t = Math.tan((rf.pitch || 0) * Math.PI / 180), L = x2 - x1, D = y2 - y1;
    const ridge = rf.ridge || (L >= D ? 'X' : 'Y');
    if (rf.form === 'custom') return (rf.planes || []).filter(p => (p.kind || 'cover') === 'cover').map(p => p.pts);
    if (rf.form === 'flat') return [[[x1, y1, z0], [x2, y1, z0], [x2, y2, z0], [x1, y2, z0]]];
    if (rf.form === 'shed') {
      const low = rf.low || 'y1';
      if (low === 'y1') return [[[x1, y1, z0], [x2, y1, z0], [x2, y2, z0 + D * t], [x1, y2, z0 + D * t]]];
      if (low === 'y2') return [[[x1, y2, z0], [x2, y2, z0], [x2, y1, z0 + D * t], [x1, y1, z0 + D * t]]];
      if (low === 'x1') return [[[x1, y1, z0], [x1, y2, z0], [x2, y2, z0 + L * t], [x2, y1, z0 + L * t]]];
      return [[[x2, y1, z0], [x2, y2, z0], [x1, y2, z0 + L * t], [x1, y1, z0 + L * t]]];
    }
    if (rf.form === 'gable') {
      if (ridge === 'X') { const h = D / 2, ym = y1 + h, zt = z0 + h * t;
        return [[[x1, y1, z0], [x2, y1, z0], [x2, ym, zt], [x1, ym, zt]], [[x2, y2, z0], [x1, y2, z0], [x1, ym, zt], [x2, ym, zt]]]; }
      const h = L / 2, xm = x1 + h, zt = z0 + h * t;
      return [[[x1, y2, z0], [x1, y1, z0], [xm, y1, zt], [xm, y2, zt]], [[x2, y1, z0], [x2, y2, z0], [xm, y2, zt], [xm, y1, zt]]];
    }
    if (rf.form === 'hip') {
      if (ridge === 'X') { const h = D / 2, ym = y1 + h, zt = z0 + h * t; let a = x1 + h, b = x2 - h; if (b < a) a = b = (x1 + x2) / 2;
        return [[[x1, y1, z0], [x2, y1, z0], [b, ym, zt], [a, ym, zt]], [[x2, y2, z0], [x1, y2, z0], [a, ym, zt], [b, ym, zt]],
          [[x1, y2, z0], [x1, y1, z0], [a, ym, zt]], [[x2, y1, z0], [x2, y2, z0], [b, ym, zt]]]; }
      const h = L / 2, xm = x1 + h, zt = z0 + h * t; let a = y1 + h, b = y2 - h; if (b < a) a = b = (y1 + y2) / 2;
      return [[[x1, y2, z0], [x1, y1, z0], [xm, a, zt], [xm, b, zt]], [[x2, y1, z0], [x2, y2, z0], [xm, b, zt], [xm, a, zt]],
        [[x1, y1, z0], [x2, y1, z0], [xm, a, zt]], [[x2, y2, z0], [x1, y2, z0], [xm, b, zt]]];
    }
    if (rf.form === 'curved') return curvedStrips(rf);
    return [];
  }
  // หลังคาโค้ง (ส่วนของวงกลม) — พอร์ตจาก tools/roofgeom.py curved_arc / curved_strips / curved_purlins
  function curvedArc(rf) {
    const xs = rf.outline.map(p => p[0]), ys = rf.outline.map(p => p[1]);
    const x1 = Math.min(...xs), x2 = Math.max(...xs), y1 = Math.min(...ys), y2 = Math.max(...ys), low = rf.low;
    const ax = low ? (low[0] === 'y' ? 'X' : 'Y') : (rf.ridge || (x2 - x1 >= y2 - y1 ? 'X' : 'Y'));
    const a = ax === 'X' ? y1 : x1, b = ax === 'X' ? y2 : x2, W = b - a, half = low ? W : W / 2;
    let rise = rf.rise, R = rf.radius;
    if (rise) { rise = Math.min(rise, half); R = (half * half + rise * rise) / (2 * rise); }
    else if (R) { R = Math.max(R, half); rise = R - Math.sqrt(R * R - half * half); }
    else return null;
    const c = !low ? (a + b) / 2 : (low === 'y1' || low === 'x1' ? b : a), cl = v => Math.max(-1, Math.min(1, v));
    const A = { ax, c, R, zc: rf.eave + rise - R, th0: Math.asin(cl((a - c) / R)), th1: Math.asin(cl((b - c) / R)), u0: ax === 'X' ? x1 : y1, u1: ax === 'X' ? x2 : y2 };
    A.pt = (th, u) => { const s = c + R * Math.sin(th), h = A.zc + R * Math.cos(th); return ax === 'X' ? [u, s, h] : [s, u, h]; };
    A.nrm = th => ax === 'X' ? [0, Math.sin(th), Math.cos(th)] : [Math.sin(th), 0, Math.cos(th)];
    return A;
  }
  function curvedStrips(rf) {
    const A = curvedArc(rf); if (!A) return [];
    const n = Math.max(8, Math.ceil((A.th1 - A.th0) / (4 * Math.PI / 180))), P = [];
    for (let i = 0; i < n; i++) {
      const t0 = A.th0 + (A.th1 - A.th0) * i / n, t1 = A.th0 + (A.th1 - A.th0) * (i + 1) / n, lo = Math.cos(t0) <= Math.cos(t1) ? t0 : t1, hi = lo === t0 ? t1 : t0;
      P.push([A.pt(lo, A.u0), A.pt(lo, A.u1), A.pt(hi, A.u1), A.pt(hi, A.u0)]);
    }
    return P;
  }
  function curvedPurlins(rf, spacing) {   // → [{ seg, n }] วางตามความยาวส่วนโค้งทุก spacing
    const A = curvedArc(rf), out = []; if (!A || !(spacing > 0)) return out;
    const L = A.R * (A.th1 - A.th0);
    for (let d = 0.05; d <= L - 0.02 + 1e-9; d += spacing) { const th = A.th0 + d / A.R; out.push({ seg: [A.pt(th, A.u0), A.pt(th, A.u1)], n: A.nrm(th) }); }
    return out;
  }

  // เส้นแป (along 'u' ขนานชายคา) / จันทัน (along 'v' ตามลาด) — พอร์ตจาก tools/roofgeom.py plane_lines (ให้ตรงกับที่ถอดปริมาณ)
  const vs = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], vd = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const vx = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const vn = a => { const l = Math.hypot(...a) || 1; return a.map(c => c / l); };
  function planeLines(pts, spacing, along, base) {
    // แป (along 'u') = แนวราบในระนาบ (ไม่ขึ้นกับลำดับจุด) · base = ระดับชายคา → แปทุกชิ้นของระนาบเดียวกันเรียงแนวเดียวกัน
    const O = pts[0]; let n = vn(vx(vs(pts[1], pts[0]), vs(pts[2], pts[0]))); if (n[2] < 0) n = n.map(c => -c);
    const h = vx(n, [0, 0, 1]), u = Math.hypot(...h) < 1e-6 ? vn(vs(pts[1], pts[0])) : vn(h);
    let v = vn(vx(n, u)); if (v[2] < 0) v = v.map(c => -c);
    const P2 = pts.map(p => [vd(vs(p, O), u), vd(vs(p, O), v)]), segs = [];
    if (!(spacing > 0)) return { segs, n };
    const idx = along === 'u' ? 1 : 0;
    const lo = Math.min(...P2.map(p => p[idx])), hi = Math.max(...P2.map(p => p[idx]));
    const to3 = (uu, vv) => [O[0] + u[0] * uu + v[0] * vv, O[1] + u[1] * uu + v[1] * vv, O[2] + u[2] * uu + v[2] * vv];
    const c0 = along === 'u' ? ((base !== undefined && v[2] > 1e-9) ? (base - O[2]) / v[2] : lo) + 0.05 : vd(vs([0, 0, 0], O), u) + spacing / 2;
    const cs = [];
    for (let c = c0 + Math.ceil((lo - c0) / spacing - 1e-9) * spacing; c <= hi - 0.02; c += spacing) cs.push(c);
    if (along === 'u' && (!cs.length || cs[cs.length - 1] < hi - 0.15)) cs.push(hi - 0.05);   // แปที่ขอบบนของระนาบ (ตรงกับ roofgeom.py)
    for (const c of cs) {
      const hits = [];
      for (let i = 0; i < P2.length; i++) {
        const a = P2[i], b = P2[(i + 1) % P2.length];
        if ((a[idx] - c) * (b[idx] - c) <= 0 && Math.abs(a[idx] - b[idx]) > 1e-9) { const k = (c - a[idx]) / (b[idx] - a[idx]); hits.push(a[1 - idx] + k * (b[1 - idx] - a[1 - idx])); }
      }
      if (hits.length >= 2) { const s0 = Math.min(...hits), s1 = Math.max(...hits);
        if (s1 - s0 > 0.05) segs.push(along === 'u' ? [to3(s0, c), to3(s1, c)] : [to3(c, s0), to3(c, s1)]); }
    }
    return { segs, n };
  }

  // แผ่นเมทัลชีทลอนมาตรฐาน (แคตตาล็อก 760: ระยะสันลอน 0.19 · สันลอนกว้างบน 0.03 ฐาน 0.06 · สูง 0.024 · ท้องลอน 0.13)
  // วางยาวตามแนวลาด ซ้อนทับข้าง 1 ลอน → ระยะปิดต่อแผ่น cover = 4 ช่วงลอน = 0.76 ม. · กำหนดเองได้ที่ roof.sheet
  const SHEET = { cover: 0.76, pitch: 0.19, top: 0.03, base: 0.06, h: 0.024 };
  function sheetRibs(pts, pf) {   // → { geo: สันลอนทุกลอนของระนาบ (ท้องลอน = ระนาบหลังคา), seams: แนวซ้อนทับระหว่างแผ่น }
    const O = pts[0]; let n = vn(vx(vs(pts[1], pts[0]), vs(pts[2], pts[0]))); if (n[2] < 0) n = n.map(c => -c);
    const hz = vx(n, [0, 0, 1]), u = Math.hypot(...hz) < 1e-6 ? vn(vs(pts[1], pts[0])) : vn(hz);
    let v = vn(vx(n, u)); if (v[2] < 0) v = v.map(c => -c);
    const P2 = pts.map(p => [vd(vs(p, O), u), vd(vs(p, O), v)]), lo = Math.min(...P2.map(p => p[0])), hi = Math.max(...P2.map(p => p[0]));
    const to3 = (uu, vv, hh) => P(O[0] + u[0] * uu + v[0] * vv + n[0] * hh, O[1] + u[1] * uu + v[1] * vv + n[1] * hh, O[2] + u[2] * uu + v[2] * vv + n[2] * hh);
    const cut = c => {   // ช่วงตามแนวลาดที่เส้น u = c อยู่ในระนาบ
      const hits = [];
      for (let i = 0; i < P2.length; i++) { const a = P2[i], b = P2[(i + 1) % P2.length];
        if ((a[0] < c) !== (b[0] < c)) hits.push(a[1] + (c - a[0]) / (b[0] - a[0]) * (b[1] - a[1])); }
      hits.sort((a, b) => a - b); const out = []; for (let i = 0; i + 1 < hits.length; i += 2) out.push([hits[i], hits[i + 1]]); return out;   // ผืนมีมุมเว้าอาจได้หลายช่วง
    };
    const V = [], C = [], seams = [], per = Math.max(1, Math.round(pf.cover / pf.pitch)), b = pf.base / 2, t = pf.top / 2;
    for (let k = 0, c = lo + b; c <= hi - b + 1e-6; k++, c += pf.pitch) {
      for (const sv of cut(c)) { if (sv[1] - sv[0] < 0.02) continue;
      const A = [to3(c - b, sv[0], 0), to3(c - t, sv[0], pf.h), to3(c + t, sv[0], pf.h), to3(c + b, sv[0], 0)];
      const B = [to3(c - b, sv[1], 0), to3(c - t, sv[1], pf.h), to3(c + t, sv[1], pf.h), to3(c + b, sv[1], 0)];
      [[A[0], A[1], B[1], B[0], 0.7], [A[1], A[2], B[2], B[1], 1.45], [A[2], A[3], B[3], B[2], 0.7], [A[0], A[3], A[2], A[1], 0.7], [B[0], B[1], B[2], B[3], 0.7]]
        .forEach(q => { V.push(q[0], q[1], q[2], q[0], q[2], q[3]); for (let i = 0; i < 6; i++) C.push(q[4], q[4], q[4]); });   // สันลอนสว่างกว่าท้องลอน ข้างลอนเข้มกว่า → เห็นเป็นลอนแม้มองไกล
      if (k > 0 && k % per === 0) seams.push(to3(c, sv[0], pf.h + 0.003), to3(c, sv[1], pf.h + 0.003)); }   // ลอนที่สองแผ่นซ้อนทับกัน
    }
    const geo = new THREE.BufferGeometry(); geo.setFromPoints(V); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.computeVertexNormals();
    return { geo, seams };
  }

  // ผนังเอียงตามพื้นลาด: ด้านข้างตั้งฉาก ท้อง/ยอดเอียง (สี่เหลี่ยมด้านขนาน) หนา t
  function slopedWall(a, b, z0, z1, h, t, mat) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L * t / 2, ny = (b[0] - a[0]) / L * t / 2;
    const c = [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], zz = [z0, z1, z1, z0];
    const V = [];
    c.forEach((p, i) => V.push(P(p[0], p[1], zz[i]))); c.forEach((p, i) => V.push(P(p[0], p[1], zz[i] + h)));
    const F = [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 4, 5], [0, 5, 1], [1, 5, 6], [1, 6, 2], [2, 6, 7], [2, 7, 3], [3, 7, 4], [3, 4, 0]];
    const g = new THREE.BufferGeometry(); g.setFromPoints(F.flat().map(k => V[k])); g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  }

  function boxBetween(a, b, w, h, mat, angleDeg) {
    const va = P(...a), vb = P(...b), len = va.distanceTo(vb);
    const g = new THREE.BoxGeometry(w, h, len);
    const m = new THREE.Mesh(g, mat);
    m.position.copy(va.clone().add(vb).multiplyScalar(0.5));
    const dir = vb.clone().sub(va).normalize();
    // แกน z ของกล่องชี้ตามชิ้นส่วน; แกน y ของหน้าตัดชี้ขึ้น (หรือ +X สำหรับเสา)
    const up = Math.abs(dir.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const xAxis = new THREE.Vector3().crossVectors(up, dir).normalize();
    const yAxis = new THREE.Vector3().crossVectors(dir, xAxis).normalize();
    const mtx = new THREE.Matrix4().makeBasis(xAxis, yAxis, dir);
    m.quaternion.setFromRotationMatrix(mtx);
    if (angleDeg) m.rotateZ(angleDeg * Math.PI / 180);
    return m;
  }

  // v6.47: หน้าตัดเหล็กรูปพรรณตามจริง (แกนท้องถิ่น: x = กว้าง, y = สูง) — ตัว C ปากเปิดทาง +x
  function secProfile(s, openUp) {
    if (!s || !s.dims || !['cold_formed', 'steel'].includes(s.kind)) return null;
    const d = s.dims, h = d.h, b = d.b, t = Math.max(d.t || 0.002, 0.0008);
    if (!(h > 0 && b > 0)) return null;
    const lippedC = (x0, x1, c, flip) => {   // ตัว C มีปีกพับ กว้าง x0..x1 · flip = ปากเปิดทาง −x
      const w = x1 - x0, H = h / 2, pts = [[0, -H], [w, -H], [w, -H + c], [w - t, -H + c], [w - t, -H + t], [t, -H + t], [t, H - t], [w - t, H - t], [w - t, H - c], [w, H - c], [w, H], [0, H]];
      return pts.map(([x, y]) => [flip ? x1 - x : x0 + x, y]); };
    if (openUp && (s.shape === 'C' || s.shape === 'lipped_C')) {   // รางเปิดบน (โครงคร่าวฝ้า): ท้องแบนชิดแผ่นฝ้า
      const H = h / 2, B = b / 2; return [{ o: [[-B, -H], [B, -H], [B, H], [B - t, H], [B - t, -H + t], [-B + t, -H + t], [-B + t, H], [-B, H]] }]; }
    if (s.shape === 'lipped_C') return [{ o: lippedC(-b / 2, b / 2, Math.min(d.c || 0.02, h / 2 - t), false) }];
    if (s.shape === 'C') return [{ o: lippedC(-b / 2, b / 2, t, false) }];
    if (s.shape === 'box') {
      if (/^2C/i.test(s.name || s.id || '')) {   // 2C ประกบปากชนกัน: C สองตัวหันปากเข้าหากัน ดูภายนอกเป็นกล่อง
        const c = Math.min(d.c || 0.02, h / 2 - t); return [{ o: lippedC(-b / 2, 0, c, false) }, { o: lippedC(0, b / 2, c, true) }]; }
      const H = h / 2, B = b / 2; return [{ o: [[-B, -H], [B, -H], [B, H], [-B, H]], hole: [[-B + t, -H + t], [-B + t, H - t], [B - t, H - t], [B - t, -H + t]] }];
    }
    return null;
  }
  // ชิ้นเหล็กตามหน้าตัด วางแนวเดียวกับ boxBetween · open = ทิศปากตัว C ในพิกัด .bm.json ([x,y,z]) · ไม่มีหน้าตัด → กล่องตัน
  function steelBetween(a, b, s, mat, angleDeg, open, openUp) {
    const prof = secProfile(s, openUp), w = (s && s.dims && s.dims.b) || 0.05, h = (s && s.dims && s.dims.h) || 0.1;
    if (!prof) return boxBetween(a, b, w, h, mat, angleDeg);
    const va = P(...a), vb = P(...b), len = va.distanceTo(vb); if (len < 1e-6) return boxBetween(a, b, w, h, mat, angleDeg);
    const dir = vb.clone().sub(va).normalize();
    const up = Math.abs(dir.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const xAxis = new THREE.Vector3().crossVectors(up, dir).normalize();
    let mir = false;
    if (open) { const ov = P(open[0], open[1], open[2]); if (xAxis.dot(ov) < -1e-6) mir = true; }
    const shapes = prof.map(pr => {
      const pts = (mir ? pr.o.map(([x, y]) => [-x, y]).reverse() : pr.o);
      const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
      if (pr.hole) sh.holes.push(new THREE.Path((mir ? pr.hole.map(([x, y]) => [-x, y]).reverse() : pr.hole).map(([x, y]) => new THREE.Vector2(x, y))));
      return sh; });
    const g = new THREE.ExtrudeGeometry(shapes, { depth: len, bevelEnabled: false }); g.translate(0, 0, -len / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.copy(va.clone().add(vb).multiplyScalar(0.5));
    const yAxis = new THREE.Vector3().crossVectors(dir, xAxis).normalize();
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, dir));
    if (angleDeg) m.rotateZ(angleDeg * Math.PI / 180);
    return m;
  }
  const OPEN = { '+X': [1, 0, 0], '-X': [-1, 0, 0], '+Y': [0, 1, 0], '-Y': [0, -1, 0], '+Z': [0, 0, 1], '-Z': [0, 0, -1] };

  function polyMesh(pts3, mat) {
    const g = new THREE.BufferGeometry(), v = [], q = pts3.map(p => P(...p)), n = new THREE.Vector3();
    for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y); }
    // แบ่งสามเหลี่ยมบนระนาบที่ผืนนอนชัดสุด (ผืนมีมุมเว้าก็ไม่เกินขอบ)
    const ax = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)], k = ax.indexOf(Math.max(...ax)), f = k === 0 ? c => [c.y, c.z] : k === 1 ? c => [c.z, c.x] : c => [c.x, c.y];
    THREE.ShapeUtils.triangulateShape(q.map(c => new THREE.Vector2(...f(c))), []).forEach(t => t.forEach(i => v.push(q[i].x, q[i].y, q[i].z)));
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  }

  function slabMesh(poly, bottom, t, mat, ramp, holes) {
    const shape = new THREE.Shape(poly.map(p => new THREE.Vector2(p[0], p[1])));
    (holes || []).forEach(h => shape.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1])))));
    const g = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
    if (ramp && ramp.dir) {   // พื้นทางลาด: ลดระดับเชิงเส้นจากฝั่งสูง (top = high) ไปฝั่งต่ำตามทิศ dir (ทิศขึ้นลาด)
      const ax = ramp.dir.includes('X') ? 0 : 1, neg = ramp.dir[0] === '-';
      const vs = poly.map(p => p[ax]), lo = Math.min(...vs), hi = Math.max(...vs), dh = (ramp.high - ramp.low) || 0;
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const v = ax ? pos.getY(i) : pos.getX(i);
        let f = hi > lo ? (v - lo) / (hi - lo) : 1; if (neg) f = 1 - f;
        pos.setZ(i, pos.getZ(i) - dh * (1 - f));
      }
      pos.needsUpdate = true; g.computeVertexNormals();
    }
    const m = new THREE.Mesh(g, mat);
    m.rotation.x = -Math.PI / 2;          // shape XY → three XZ (y ของ shape → −z)
    m.position.y = bottom;
    return m;
  }

  // ------------------------------------------------------------ เหล็กเสริม (เส้น) จาก design
  const COVER = 0.04;
  function spread(n, a, b) { if (n <= 1) return [(a + b) / 2]; return Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1)); }
  function perimPts(n, hx, hy) {   // ตำแหน่งเหล็กยืนเสา n เส้นรอบหน้าตัด (มุมก่อน)
    const c = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]];
    if (n <= 4) return c.slice(0, Math.max(n, 1));
    const out = c.slice(), extra = n - 4, perSide = [0, 0, 0, 0];
    for (let i = 0; i < extra; i++) perSide[i % 4]++;
    perSide.forEach((k, s) => { const a = c[s], b = c[(s + 1) % 4]; for (let i = 1; i <= k; i++) { const t = i / (k + 1); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } });
    return out;
  }
  function rebarLines(kind, geo, rb) {
    // คืน {main: [[p,q],...], tie: [[p,q],...], dm: [Ø มม. ต่อเส้น main], dt: Ø ปลอก} ในพิกัด .bm.json
    const main = [], tie = [], dm = [], D = v => +(v || 0) || 12;
    const mark = (n0, d) => { while (dm.length < main.length) dm.push(D(d)); };
    const rect = (cx, cy, z, hx, hy, ux, uy) => {   // สี่เหลี่ยมปลอกรอบจุด (ระนาบแนวนอน)
      const vx = -uy, vy = ux, P4 = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([a, b]) => [cx + ux * a + vx * b, cy + uy * a + vy * b, z]);
      for (let i = 0; i < 4; i++) tie.push([P4[i], P4[(i + 1) % 4]]);
    };
    if (kind === 'column') {
      const { a, b, w, h } = geo, hx = w / 2 - COVER, hy = h / 2 - COVER;
      const z0 = Math.min(a[2], b[2]), z1 = Math.max(a[2], b[2]);
      if (rb.main) { perimPts(rb.main[0], hx, hy).forEach(([dx, dy]) => main.push([[a[0] + dx, a[1] + dy, z0], [a[0] + dx, a[1] + dy, z1]])); mark(0, rb.main[1]); }
      if (rb.stirrup) {
        const st = rb.stirrup, sp = st[1] || 0.15, H = z1 - z0;   // [Ø, ระยะกลาง, ระยะถี่, lo | [โคน, หัว]] → ช่วงหัว-โคนถี่
        const se = st.length > 3 && st[2] ? st[2] : sp, lo = st.length > 3 && st[2] ? (Array.isArray(st[3]) ? st[3] : [st[3], st[3]]) : [0, 0];
        for (let z = z0 + 0.05; z < z1 - 0.02;) { rect(a[0], a[1], z, hx, hy, 1, 0); z += (z - z0 < Math.min(lo[0], H / 2) || z1 - z < Math.min(lo[1], H / 2) + se) ? se : sp; }
      }
    } else if (kind === 'beam') {
      const { a, b, w, h } = geo, L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) return { main, tie, dm, dt: 6 };
      const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, vx = -uy, vy = ux, hw = w / 2 - COVER;
      const zt = a[2] - COVER, zb = a[2] - h + COVER;
      const bars = (n, z) => spread(n, -hw, hw).forEach(o => main.push([[a[0] + vx * o, a[1] + vy * o, z], [b[0] + vx * o, b[1] + vy * o, z]]));
      if (rb.top) { bars(rb.top[0], zt); mark(0, rb.top[1]); }
      if (rb.bot) { bars(rb.bot[0], zb); mark(0, rb.bot[1]); }
      if (rb.extra_top) spread(rb.extra_top[0], -hw * 0.6, hw * 0.6).forEach(o => {
        [[0, L / 4], [L * 3 / 4, L]].forEach(([s0, s1]) => main.push([[a[0] + ux * s0 + vx * o, a[1] + uy * s0 + vy * o, zt - 0.02], [a[0] + ux * s1 + vx * o, a[1] + uy * s1 + vy * o, zt - 0.02]])); });
      if (rb.extra_top) mark(0, rb.extra_top[1]);
      if (rb.stirrup) {
        const sp = rb.stirrup[1] || 0.15, se = rb.stirrup[2] || sp;
        for (let t = 0.05; t < L - 0.02;) {
          const zc = (zt + zb) / 2, hz = (zt - zb) / 2, cx = a[0] + ux * t, cy = a[1] + uy * t;
          const pts = [[-hw, -hz], [hw, -hz], [hw, hz], [-hw, hz]].map(([o, dz]) => [cx + vx * o, cy + vy * o, zc + dz]);
          for (let i = 0; i < 4; i++) tie.push([pts[i], pts[(i + 1) % 4]]);
          if (rb.double_stirrup || (rb.double_end && (t < rb.double_end || t > L - rb.double_end))) {   // ปลอกคู่: วาดวงในเยื้องเข้า
            const q4 = [[-hw * 0.45, -hz], [hw * 0.45, -hz], [hw * 0.45, hz], [-hw * 0.45, hz]].map(([o, dz]) => [cx + vx * o + ux * 0.02, cy + vy * o + uy * 0.02, zc + dz * 0.97]);
            for (let i = 0; i < 4; i++) tie.push([q4[i], q4[(i + 1) % 4]]);
          }
          t += (t < L / 4 || t > L * 3 / 4) ? se : sp;
        }
      }
    } else if (kind === 'footing') {
      const { c, b, d, bottom, h } = geo, z1 = bottom + 0.075, z2 = z1 + 0.015;
      // ปลายหักขึ้น: ปริมาณคิดยาวเท่าความหนาฐาน แต่ภาพจำกัดไม่ให้โผล่พ้นหลังฐาน (เว้นระยะหุ้มบน 0.05)
      const bu = rb.bend_up || 0, zTop = h ? bottom + h - 0.05 : Infinity, leg = (p, z) => { if (bu) main.push([[p[0], p[1], z], [p[0], p[1], Math.min(z + bu, zTop)]]); };
      if (rb.bars_x) { spread(rb.bars_x[0], -d / 2 + 0.075, d / 2 - 0.075).forEach(o => { const a = [c[0] - b / 2 + 0.075, c[1] + o], e = [c[0] + b / 2 - 0.075, c[1] + o];
        main.push([[...a, z1], [...e, z1]]); leg(a, z1); leg(e, z1); }); mark(0, rb.bars_x[1]); }
      if (rb.bars_y) { spread(rb.bars_y[0], -b / 2 + 0.075, b / 2 - 0.075).forEach(o => { const a = [c[0] + o, c[1] - d / 2 + 0.075], e = [c[0] + o, c[1] + d / 2 - 0.075];
        main.push([[...a, z2], [...e, z2]]); leg(a, z2); leg(e, z2); }); mark(0, rb.bars_y[1]); }
      if (rb.dowel && rb.dowel[0]) {   // เหล็กเดือย: n เส้นตามมุมเสาตอม่อ ตั้งจากบนตะแกรงขึ้นทาบ 40d · ปลายล่างงอฉากออกนอก (ยาวงอ = ยาวรวม − ส่วนตั้ง)
        const [nd, dd, Ld] = rb.dowel, hx = (geo.px || 0.2) / 2 - COVER, hy = (geo.py || 0.2) / 2 - COVER, zb = z2 + 0.015;
        const up = Math.max(0, (h ? bottom + h - zb : 0.1)) + 40 * dd / 1000, bend = Math.max(0, (Ld || up) - up);
        perimPts(nd, hx, hy).forEach(([dx, dy]) => {
          const x = c[0] + dx, y = c[1] + dy, l = Math.hypot(dx, dy) || 1;
          main.push([[x, y, zb], [x, y, zb + up]]);
          if (bend > 0.01) main.push([[x, y, zb], [x + dx / l * bend, y + dy / l * bend, zb]]);
        });
        mark(0, dd);
      }
    } else if (kind === 'slab' && rb.mesh) {
      const { poly, z } = geo, sp = rb.mesh[1] || 0.2, xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      if ((x1 - x0) / sp + (y1 - y0) / sp < 600) {
        for (let y = y0 + sp / 2; y < y1; y += sp) main.push([[x0 + 0.05, y, z], [x1 - 0.05, y, z]]);
        for (let x = x0 + sp / 2; x < x1; x += sp) main.push([[x, y0 + 0.05, z + 0.01], [x, y1 - 0.05, z + 0.01]]);
        mark(0, rb.mesh[0]);
      }
    } else if (kind === 'slab' && rb.mesh_xy) {   // ผลออกแบบพื้น: x = เหล็กวางตามแกน x
      const { poly, z } = geo, mx = rb.mesh_xy, xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), sx = (mx.x || [])[1] || 0.2, sy = (mx.y || [])[1] || 0.2;
      if ((y1 - y0) / sx + (x1 - x0) / sy < 600) {
        if (mx.x) for (let y = y0 + sx / 2; y < y1; y += sx) main.push([[x0 + 0.05, y, z], [x1 - 0.05, y, z]]);
        if (mx.y) for (let x = x0 + sy / 2; x < x1; x += sy) main.push([[x, y0 + 0.05, z + 0.01], [x, y1 - 0.05, z + 0.01]]);
        mark(0, Math.max((mx.x || [0])[0], (mx.y || [0])[0]));
      }
    }
    mark(0, 12);
    return { main, tie, dm, dt: +((rb.stirrup || [])[0]) || 6 };
  }
  /** เหล็กเสริมเป็นท่อกลมตามขนาดจริง: segs [[p,q]], dia มม. (ตัวเลขเดียวหรืออาร์เรย์ต่อเส้น) — รวมเป็น geometry เดียว */
  // ข้อต่อของท่อ — จำแนกชนิดเพื่อวาดและนับ: ข้องอ 90°/45° ที่จุดหัก · สามทาง/สามทางวาย/สามทางลด เมื่อปลายท่อชนกลางท่ออื่น (หรือชนจุดหักของท่ออื่น)
  // · ข้อลด/ข้อต่อตรง เมื่อปลายชนปลาย · ข้อต่ออ่อน (flex) ที่ปลายท่อซึ่งระบุ flex_start / flex_end (เช่น ท่อเข้า-ออกถังบำบัด)
  function pipeFittings(pipes) {
    const out = [], seen = new Set(), grp = sy => (sy === 'cw' || sy === 'hw') ? 0 : 1, d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); }, dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    const ang = (u, v) => Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) * 180 / Math.PI;
    const onSeg = (p, a, b) => { const L = d(a, b); if (L < 1e-9) return false; const t = dot(sub(p, a), sub(b, a)) / (L * L);
      return t > -1e-6 && t < 1 + 1e-6 && d(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]) < 0.012; };
    const key = (p, pp) => p.map(c => c.toFixed(2)).join(',') + grp(pp.system);
    const push = (p, pp, o) => { const k = key(p, pp); if (seen.has(k)) return; seen.add(k); out.push(Object.assign({ p, system: pp.system, id: pp.id }, o)); };
    const bigger = (a, b) => pipeOD(a) >= pipeOD(b) ? a : b;
    pipes.forEach(pp => { const n = pp.pts.length;   // ข้อต่ออ่อน
      if (pp.flex_start && n > 1) push(pp.pts[0], pp, { kind: 'flex', label: 'ข้อต่ออ่อน (flex) เข้า-ออกถัง', size: pp.dia, dia: pp.dia, dir: unit(sub(pp.pts[1], pp.pts[0])) });
      if (pp.flex_end && n > 1) push(pp.pts[n - 1], pp, { kind: 'flex', label: 'ข้อต่ออ่อน (flex) เข้า-ออกถัง', size: pp.dia, dia: pp.dia, dir: unit(sub(pp.pts[n - 2], pp.pts[n - 1])) }); });
    pipes.forEach((pp, i) => { const n = pp.pts.length;   // ปลายท่อชนท่ออื่น → สามทาง / ข้อลด / ข้อต่อตรง
      [[pp.pts[0], pp.pts[1]], [pp.pts[n - 1], pp.pts[n - 2]]].forEach(([e, nx]) => {
        if (!nx || seen.has(key(e, pp))) return;
        for (let j = 0; j < pipes.length; j++) { const q = pipes[j]; if (j === i || grp(q.system) !== grp(pp.system)) continue;
          for (let k = 0; k < q.pts.length - 1; k++) if (onSeg(e, q.pts[k], q.pts[k + 1])) {
            const qEnd = d(e, q.pts[0]) < 0.012 || d(e, q.pts[q.pts.length - 1]) < 0.012, br = unit(sub(nx, e)), md = unit(sub(q.pts[k + 1], q.pts[k]));
            if (qEnd) { const qo = unit(sub(d(e, q.pts[0]) < 0.012 ? q.pts[1] : q.pts[q.pts.length - 2], e)), a = ang(br, qo.map(c => -c));
              if (q.dia !== pp.dia) push(e, pp, { kind: 'reducer', label: 'ข้อลด', size: `${bigger(q.dia, pp.dia)} × ${bigger(q.dia, pp.dia) === q.dia ? pp.dia : q.dia}`, dia: bigger(q.dia, pp.dia), dia2: bigger(q.dia, pp.dia) === q.dia ? pp.dia : q.dia, dir: bigger(q.dia, pp.dia) === q.dia ? br : qo });
              else if (a > 10) push(e, pp, { kind: 'elbow', label: a > 60 ? 'ข้องอ 90°' : 'ข้องอ 45°', size: pp.dia, dia: pp.dia, din: qo.map(c => -c), dout: br });
              else push(e, pp, { kind: 'coupling', label: 'ข้อต่อตรง', size: pp.dia, dia: pp.dia, dir: br });
            } else { const a = ang(br, md), a2 = Math.min(a, 180 - a), red = q.dia !== pp.dia;
              push(e, pp, { kind: 'tee', label: (a2 < 60 ? 'สามทางวาย 45°' : 'สามทาง 90°') + (red ? ' (ลด)' : ''), size: red ? `${q.dia} × ${pp.dia}` : q.dia, dia: q.dia, dia2: pp.dia, dir: md, br }); }
            return; } }
      }); });
    pipes.forEach(pp => { const n = pp.pts.length;   // จุดหักกลางเส้น → ข้องอ
      for (let k = 1; k < n - 1; k++) { const b = pp.pts[k], u = sub(b, pp.pts[k - 1]), v = sub(pp.pts[k + 1], b); if (Math.hypot(...u) < 1e-6 || Math.hypot(...v) < 1e-6) continue;
        const a = ang(unit(u), unit(v)); if (a > 10) push(b, pp, { kind: 'elbow', label: a > 60 ? 'ข้องอ 90°' : 'ข้องอ 45°', size: pp.dia, dia: pp.dia, din: unit(u), dout: unit(v) }); } });
    return out;
  }
  /** ข้อต่อท่อร้อยสาย (นับเพื่อตรวจปริมาณ — ราคาคิดเป็น % ตามหลักเกณฑ์): ข้อโค้งที่จุดหักกลางเส้น (ไม่นับจุดที่เป็นกล่อง)
   *  + ข้อต่อเข้ากล่อง 2 ตัวต่อเส้น + กล่องต่อสาย/กล่องพักสาย (electrical.boxes) */
  function conduitFittings(conduits, boxes, service) {
    const out = [], d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const unit = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); }, ang = (u, v) => Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))) * 180 / Math.PI;
    const atBox = p => (boxes || []).some(b => d(p, b.xyz) < 0.03);
    const lines = (conduits || []).map(c => ({ id: c.id, pts: c.pts, dia: c.dia || '1/2"' }));
    if (service && service.pts && service.pts.length > 1) lines.push({ id: 'SERVICE', pts: service.pts, dia: (service.conduit || '').match(/\d+(?:\s\d\/\d)?(?:\/\d)?"/) ? (service.conduit.match(/\d+(?:\s\d\/\d)?(?:\/\d)?"/)[0]) : '1"' });
    lines.forEach(c => { const n = c.pts.length;
      for (let k = 1; k < n - 1; k++) { const b = c.pts[k], u = sub(b, c.pts[k - 1]), v = sub(c.pts[k + 1], b); if (Math.hypot(...u) < 1e-6 || Math.hypot(...v) < 1e-6 || atBox(b)) continue;
        const a = ang(unit(u), unit(v)); if (a > 10) out.push({ p: b, system: 'conduit', id: c.id, kind: 'elbow', label: a > 60 ? 'ข้อโค้ง 90°' : 'ข้อโค้ง 45°', size: c.dia, dia: c.dia, din: unit(u), dout: unit(v) }); }
      if (n > 1) [c.pts[0], c.pts[n - 1]].forEach(p => out.push({ p, system: 'conduit', id: c.id, kind: 'connector', label: 'ข้อต่อเข้ากล่อง (คอนเนคเตอร์)', size: c.dia, dia: c.dia, nomesh: true })); });
    (boxes || []).forEach(b => out.push({ p: b.xyz, system: 'conduit', id: b.id, kind: 'box', label: b.kind === 'pull' ? 'กล่องพักสาย (หัวเสา)' : 'กล่องต่อสาย (ที่โคม)', size: '4"×4"', nomesh: true }));
    return out;
  }
  // รูปข้อต่อ: ตัวข้อต่อหนากว่าท่อ + ปลอกสวมที่ปลาย · ข้องอโค้ง · สามทางมีขาแยก · ข้อลดสองขนาด · ข้อต่ออ่อนเป็นลอน
  function fittingMesh(ft, color) {
    const od = pipeOD(ft.dia) * 1000, o2 = pipeOD(ft.dia2 || ft.dia) * 1000, R = od / 1000, r2 = o2 / 1000, p = ft.p, at = (v, t) => [p[0] + v[0] * t, p[1] + v[1] * t, p[2] + v[2] * t];
    const segs = [], dia = [], add = (a, b, dd) => { segs.push([a, b]); dia.push(dd); };
    if (ft.kind === 'elbow') { const L = R * 1.25, a = at(ft.din, -L), c = at(ft.dout, L), N = 6; let prev = a;
      for (let i = 1; i <= N; i++) { const t = i / N, q = [0, 1, 2].map(k => (1 - t) * (1 - t) * a[k] + 2 * t * (1 - t) * p[k] + t * t * c[k]); add(prev, q, od * 1.22); prev = q; }
      add(at(ft.din, -L - R * 0.7), a, od * 1.42); add(c, at(ft.dout, L + R * 0.7), od * 1.42);
    } else if (ft.kind === 'tee') { add(at(ft.dir, -R * 1.5), at(ft.dir, R * 1.5), od * 1.22); add(at(ft.dir, -R * 2.1), at(ft.dir, -R * 1.5), od * 1.42); add(at(ft.dir, R * 1.5), at(ft.dir, R * 2.1), od * 1.42);
      add(p, at(ft.br, R * 0.6 + r2 * 1.3), o2 * 1.22); add(at(ft.br, R * 0.6 + r2 * 1.3), at(ft.br, R * 0.6 + r2 * 2.0), o2 * 1.42);
    } else if (ft.kind === 'reducer') { add(at(ft.dir, -R * 1.2), p, od * 1.4); add(p, at(ft.dir, r2 * 1.6), o2 * 1.45);
    } else if (ft.kind === 'coupling') { add(at(ft.dir, -R), at(ft.dir, R), od * 1.4);
    } else if (ft.kind === 'flex') { const Lf = 0.30, N = 12; for (let i = 0; i < N; i++) add(at(ft.dir, Lf * i / N), at(ft.dir, Lf * (i + 0.55) / N), od * (i % 2 ? 1.06 : 1.26)); add(at(ft.dir, Lf), at(ft.dir, Lf + R * 0.8), od * 1.4); }
    return tubeMesh(segs, dia, color);
  }
  function tubeMesh(segs, dia, color) {
    const N = 6, pos = [], nor = [], idx = [], up = new THREE.Vector3(0, 1, 0);
    segs.forEach(([p, q], k) => {
      const a = P(...p), b = P(...q), d = b.clone().sub(a), L = d.length(); if (L < 1e-6) return;
      const r = (Array.isArray(dia) ? dia[k] : dia) / 2000, qn = new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize()), base = pos.length / 3;
      for (let i = 0; i < N; i++) {
        const t = i / N * Math.PI * 2, n = new THREE.Vector3(Math.cos(t), 0, Math.sin(t)).applyQuaternion(qn);
        [a, b].forEach(e => { pos.push(e.x + n.x * r, e.y + n.y * r, e.z + n.z * r); nor.push(n.x, n.y, n.z); });
      }
      for (let i = 0; i < N; i++) { const j = (i + 1) % N, a0 = base + i * 2, b0 = a0 + 1, a1 = base + j * 2, b1 = a1 + 1; idx.push(a0, a1, b0, b0, a1, b1); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 1, side: THREE.DoubleSide }));
  }
  function lineMesh(segs, color) {
    const v = []; segs.forEach(([p, q]) => { const a = P(...p), b = P(...q); v.push(a.x, a.y, a.z, b.x, b.y, b.z); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1 }));
  }

  class Viewer {
    constructor(el, opts = {}) {
      this.el = el;
      this.onPick = opts.onPick || (() => {});
      this.scene = new THREE.Scene();
      this.th = THEMES.terminal;
      this.scene.background = new THREE.Color(opts.background ?? BG);
      this.pcam = this.camera = new THREE.PerspectiveCamera(45, 1, 0.05, 2000);
      this.ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 4000); this.ortho = false;
      this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.clippingPlanes = [];
      this.hl = new Set(); this.xray = false; this.state = null;
      el.appendChild(this.renderer.domElement);
      this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = true; this.controls.dampingFactor = 0.12;
      this.controls.addEventListener('start', () => { this._lastView = null; });
      this.hemi = new THREE.HemisphereLight(0xffffff, 0x55534e, 0.75); this.scene.add(this.hemi);
      const dl = this.sun = new THREE.DirectionalLight(0xffffff, 0.75); dl.position.set(30, 50, 20); dl.castShadow = true;
      dl.shadow.mapSize.set(2048, 2048); dl.shadow.bias = -0.0004; this.scene.add(dl); this.scene.add(dl.target);
      this.groups = {};
      this.byId = {};
      this.ray = new THREE.Raycaster(); this.ray.params.Line = { threshold: 0.06 };
      // แตะ/คลิกโดยไม่ลาก = เลือกชิ้นส่วน (มือถือ: OrbitControls กิน touch จน 'click' ไม่เกิด)
      const dom = this.renderer.domElement; let down = null;
      dom.addEventListener('pointerdown', e => { down = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now(), n: 1 } : (down && (down.n = 2), down); });
      dom.addEventListener('pointerup', e => {
        if (!down || !e.isPrimary) return; const d = down; down = null;
        if (d.n === 1 && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8 && performance.now() - d.t < 600) this._click(e);
      });
      new ResizeObserver(() => this.resize()).observe(el);
      const loop = () => { requestAnimationFrame(loop); if (!this.el.offsetParent) return; if (!(this._frame && this._frame())) this.controls.update(); if (this.house) { this._houseFrame(); return; } this._edgeFar(); this.renderer.render(this.scene, this.camera); };   // house = ชุดหน้าตาบ้าน (lib/houselook.js)
      loop();
    }
    resize() {
      const w = this.el.clientWidth || 300, h = this.el.clientHeight || 300;
      this.renderer.setSize(w, h, false);
      this.renderer.domElement.style.width = '100%'; this.renderer.domElement.style.height = '100%';
      this.pcam.aspect = w / h; this.pcam.updateProjectionMatrix();
      if (this.ortho) this._syncOrtho(true);
    }
    /** มุมมองแบบขนาน (parallel/orthographic): กว้างเท่ามุมมองเดิมที่ระยะถึงจุดเล็ง · keepZoom = แค่ปรับสัดส่วนจอ */
    _syncOrtho(keepZoom) {
      const o = this.ocam, w = this.el.clientWidth || 300, h = this.el.clientHeight || 300;
      if (!keepZoom || !this._oh) { const d = this.camera.position.distanceTo(this.controls.target); this._oh = d * Math.tan(THREE.MathUtils.degToRad(this.pcam.fov / 2)); o.zoom = 1; }
      o.top = this._oh; o.bottom = -this._oh; o.right = this._oh * w / h; o.left = -o.right; o.updateProjectionMatrix();
    }
    setParallel(on) {
      on = !!on; if (on === this.ortho) return;
      const from = this.camera, to = on ? this.ocam : this.pcam;
      if (!on) {   // กลับเป็น perspective: ระยะกล้องให้ภาพขนาดเท่ากับ zoom ปัจจุบัน
        const hh = this._oh / (this.ocam.zoom || 1), d = hh / Math.tan(THREE.MathUtils.degToRad(this.pcam.fov / 2));
        const dir = from.position.clone().sub(this.controls.target).normalize(); to.position.copy(this.controls.target.clone().add(dir.multiplyScalar(d)));
      } else to.position.copy(from.position);
      to.quaternion.copy(from.quaternion); to.up.copy(from.up);
      this.ortho = on; this.camera = to; this.controls.object = to;
      if (on) this._syncOrtho(); else to.updateProjectionMatrix();
      this.controls.update();
      if (['front', 'back', 'left', 'right', 'top'].includes(this._lastView)) this.setView(this._lastView);   // อยู่ที่รูปด้านอยู่แล้ว → จัดมุมใหม่
    }
    _moved() { if (this.ortho) this._syncOrtho(); }
    /** ธีมสว่าง/มืด: มองไกล = เส้นขอบจาง (ไม่ลายตา) · เข้าใกล้ = เส้นชัดเต็ม · เปลี่ยนเป็นขั้นละ 0.1 ไม่ต้องทาสีใหม่ทุกเฟรม */
    _edgeFar() {
      let k = 1;
      if (this.th.soft && !this.day && this.bbox && !this.bbox.isEmpty()) {
        const d = this.ortho ? this._oh / (this.ocam.zoom || 1) / Math.tan(THREE.MathUtils.degToRad(this.pcam.fov / 2)) : this.camera.position.distanceTo(this.controls.target);
        const t = Math.min(1, Math.max(0, (d / this.bbox.getSize(this._sz = this._sz || new THREE.Vector3()).length() - 0.4) / 0.6)); k = 1 - Math.round(t * 7) / 10;
      }
      if (k !== (this.edgeK || 1)) { this.edgeK = k; if (this.edgeOn) this.repaint(); }
    }
    _mat(key, opacity) {
      return new THREE.MeshLambertMaterial({ color: COLORS[key] || 0xaaaaaa, transparent: opacity < 1, opacity, side: THREE.DoubleSide });
    }
    _add(group, mesh, id, info, extra) {
      if (!this.groups[group]) { this.groups[group] = new THREE.Group(); this.groups[group].name = group; this.scene.add(this.groups[group]); }
      mesh.material = mesh.material.clone();
      if (mesh.isMesh) {
        mesh.castShadow = true; mesh.receiveShadow = true;
        if (this.edges !== false && mesh.geometry && !(extra && extra.noEdge)) {
          const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 25), new THREE.LineBasicMaterial({ color: this.th.edge, transparent: true, opacity: 0.35 }));
          e.raycast = () => {}; mesh.add(e); mesh.userData_edge = e;
        }
      }
      mesh.userData = Object.assign({ id, info, group, baseColor: mesh.material.color.getHex(), baseOpacity: mesh.material.opacity,
        baseEmissive: mesh.material.emissive ? mesh.material.emissive.getHex() : 0,
        pos0: mesh.position.clone(), z: mesh.position.y }, extra || {});
      const key = id && this.dup && this.dup.has(id) && SYSG.has(group) ? id + SYS : id; if (key !== id) mesh.userData.key = key;
      mesh.updateMatrixWorld(true); mesh.userData.bb = new THREE.Box3().setFromObject(mesh);
      this.groups[group].add(mesh);
      if (id && !(extra && extra.rebar)) (this.byId[key] = this.byId[key] || []).push(mesh);
      return mesh;
    }
    _rbq(id, fn) { if (id) (this.rbJobs[id] = this.rbJobs[id] || []).push(fn); }   // เหล็กเสริม: เก็บสูตรไว้ก่อน สร้างจริงเมื่อเรียก setRebar
    load(m) {
      const day = this.day && this.day.o; if (day) this.setDaylight(null);   // แสงตามเวลาผูกกับโมเดลเดิม → ปิดก่อน แล้วเปิดใหม่ท้ายฟังก์ชัน
      this._m = m; this.dup = dupIds(m);
      Object.values(this.groups).forEach(g => this.scene.remove(g));
      this.groups = {}; this.byId = {}; this.rbJobs = {}; this.rbBuilt = {}; this.iso = null;
      const nodes = Object.fromEntries((m.nodes || []).map(n => [n.id, n]));
      const secs = Object.fromEntries((m.sections || []).map(s => [s.id, s]));
      (m.supports || []).forEach(f => {
        const n = nodes[f.node]; if (!n || !f.b) return;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(f.b, f.h, f.d), this._mat('footing', 1));
        mesh.position.copy(P(n.x, n.y, f.bottom + f.h / 2));
        this._add('ฐานราก', mesh, f.id, `${f.mark || ''} ${f.b}×${f.d}×${f.h} ม.${f.piles ? ` เข็ม ${f.piles.n} ต้น ${f.piles.type} ยาว ${f.piles.length} ม.` : ''}`);
        const rb = (((m.design || {}).supports || {})[f.id] || {}).rebar;
        // หน้าตัดเสาตอม่อที่ตั้งบนฐานนี้ (ตำแหน่งเหล็กเดือย)
        const pier = (m.members || []).filter(x => x.type === 'column').map(x => [x, nodes[x.i], nodes[x.j]]).filter(([, a, b]) => a && b)
          .map(([x, a, b]) => [x, a.z <= b.z ? a : b]).filter(([, lo]) => Math.hypot(lo.x - n.x, lo.y - n.y) < 0.05).sort((p, q) => p[1].z - q[1].z)[0];
        const ps = pier && secs[pier[0].section];
        if (rb) this._rbq(f.id, () => rebarLines('footing', { c: [n.x, n.y], b: f.b, d: f.d, h: f.h, bottom: f.bottom, px: ps && ps.b, py: ps && ps.h }, rb));
      });
      // เสาเข็มใต้ฐานราก: piles.at = ตำแหน่งเทียบศูนย์ฐาน [dx, dy] · piles.top = ระดับหัวเข็ม (ไม่ระบุ = ท้องฐาน)
      (m.supports || []).forEach(f => {
        const n = nodes[f.node], p = f.piles; if (!n || !p) return;
        const at = p.at || (p.n === 1 ? [[0, 0]] : []), sz = p.size || 0.22, top = p.top !== undefined ? p.top : f.bottom, L = p.length || 6;
        at.forEach(([dx, dy], k) => {
          const g = new THREE.BoxGeometry(sz, L, sz), mesh = new THREE.Mesh(g, this._mat('footing', 1));
          mesh.position.copy(P(n.x + dx, n.y + dy, top - L / 2));
          this._add('ฐานราก', mesh, f.id, `เสาเข็ม ${p.type} ยาว ${L} ม. (${f.mark || f.id} ต้นที่ ${k + 1}/${p.n})`);
        });
      });
      // บันได: แต่ละช่วงเป็นขั้น (ลูกตั้ง/ลูกนอน) + ท้องบันไดหนา waist · ชานพักเป็นแผ่น · start = มุมขั้นล่างสุด ความกว้างไปทางซ้ายของทิศขึ้น
      (m.stairs || []).forEach(st => {
        (st.flights || []).forEach((fl, k) => {
          const n = fl.risers, g = fl.going, H = fl.top - fl.bottom, r = H / n, W = fl.width, t = fl.waist || 0.15;
          const u = { '+X': [1, 0], '-X': [-1, 0], '+Y': [0, 1], '-Y': [0, -1] }[fl.dir], v = [-u[1], u[0]];   // ความกว้างไปทางซ้ายของทิศขึ้น (เหมือนตรวจกฎหมาย)
          const ang = Math.atan2(H, n * g), tz = t / Math.cos(ang);
          const at = (a, b, z) => [fl.start[0] + u[0] * a + v[0] * b, fl.start[1] + u[1] * a + v[1] * b, z];
          const info = `${st.mark || st.id} ช่วงที่ ${k + 1} กว้าง ${W} ม. ${n} ขั้น สูง ${r.toFixed(3)} ลึก ${g.toFixed(3)} ม. ท้องหนา ${t} ม.`;
          // บันไดท้องเรียบ: แผ่นท้องบันไดเอียงหนา t ใต้แนวมุมในของขั้น (z = ล่าง + a·tan) + ขั้นเป็นกล่องจากมุมในขึ้นถึงลูกนอน (ถอดปริมาณคิดแบบเดียวกัน)
          const L = n * g, dz = -tz / 2;
          this._add('บันได', boxBetween(at(0, W / 2, fl.bottom + dz), at(L, W / 2, fl.bottom + L * Math.tan(ang) + dz), W, t, this._mat('slab', 1)), st.id, info);
          for (let i = 0; i < n; i++) {   // ขั้นที่ i: ลูกนอนช่วง [i g, (i+1) g] หลัง = ล่าง + (i+1) r · ท้องขั้น = มุมในต้นขั้น
            const zt = fl.bottom + (i + 1) * r, zb = fl.bottom + i * g * Math.tan(ang);
            this._add('บันได', boxBetween(at(i * g, W / 2, (zt + zb) / 2), at((i + 1) * g, W / 2, (zt + zb) / 2), W, zt - zb, this._mat('slab', 1)), st.id, info);
          }
        });
        (st.landings || []).forEach((ld, j) => {
          const [x1, y1, x2, y2] = ld.rect;
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x2 - x1), ld.t, Math.abs(y2 - y1)), this._mat('slab', 1));
          mesh.position.copy(P((x1 + x2) / 2, (y1 + y2) / 2, ld.top - ld.t / 2));
          this._add('บันได', mesh, st.id, `${st.mark || st.id} ชานพัก ${j + 1} หนา ${ld.t} ม. ระดับ +${ld.top}`);
        });
      });
      // กำแพงกันดิน (แท็บออกแบบ): start = ปลายแนวหน้าผนัง · ส้นฐาน/ผนังอยู่ฝั่งดิน · ไม่มีตำแหน่ง = ไม่วาด
      // v8.25: แบบชิดเขต/บนเข็ม (type L/pile) ไม่มีปลายเท้า + ผนังสอบด้านดิน t1→tw · เข็ม 2 แถว ร่นหัวท้าย = edge · หินกรอง · ท่อรูระบายน้ำ
      const glz = ((m.levels || []).find(l => l.name === 'GL') || { z: 0 }).z;
      (m.retaining_walls || []).forEach(w => {
        if (!w.start) return;
        const g = retainGeo(w, glz), { at, L, bot, tb, tw, t1, B1, B2, uS } = g;
        const info = `${w.mark || w.id} กำแพงกันดิน${g.typ === 'L' ? 'ชิดเขต' : g.typ === 'pile' ? 'บนเสาเข็ม' : ''} ยาว ${L} ม. สูง ${w.H} ม. ฐาน ${B1 + B2}×${tb} ม.` + (t1 < tw ? ` · ผนังสอบ ${t1}→${tw} ม.` : ` · ผนังหนา ${tw} ม.`);
        const zb = bot + tb / 2;
        this._add('ฐานราก', boxBetween(at((B2 - B1) / 2, 0, zb), at((B2 - B1) / 2, L, zb), B1 + B2, tb, this._mat('footing', 1)), w.id, info);
        this._add('ฐานราก', prismAlong([[0, bot + tb], [tw, bot + tb], [t1, bot + w.H], [0, bot + w.H]], at, L, this._mat('footing', 1)), w.id, info);
        const gv = w.gravel;   // หินกรอง: หนา t ชิดผิวผนังด้านดิน (เอียงตามผนังสอบ) สูง h จากหลังฐาน
        if (gv && gv.t > 0 && gv.h > 0) {
          const z0 = bot + tb, z1 = Math.min(z0 + gv.h, bot + w.H);
          this._add('ฐานราก', prismAlong([[uS(z0), z0], [uS(z0) + gv.t, z0], [uS(z1) + gv.t, z1], [uS(z1), z1]], at, L, this._mat('gravel', 0.55)), w.id,
            `${w.mark || w.id} ${gv.name || 'หินย่อย'} กรองน้ำหลังผนัง หนา ${gv.t} สูง ${gv.h} ม.`);
        }
        g.weeps.forEach(([a, z], k) => {   // ท่อรูระบายน้ำ: ทะลุผนังจากหน้าผนังถึงผิวด้านดิน
          const r = g.weepR, x0 = -0.02, x1 = uS(z) + 0.02, pa = at(x0, a, z), pb = at(x1, a, z);
          this._add('ฐานราก', cylBetween(pa, pb, r, this._mat('mep', 1)), w.id, `${w.mark || w.id} ท่อ${(w.weep || {}).mat || 'PVC ชั้น 8.5'} ⌀ ${(w.weep || {}).dia || '2"'} รูระบายน้ำ ${k + 1}/${g.weeps.length}`, { noEdge: true });
        });
        if (w.rebar) this._rbq(w.id, () => retainBars(w, glz, 0.075));
        g.piles.forEach(([u, a], k) => {   // เสาเข็มใต้ฐาน: หัวเข็มที่ท้องฐาน (เหมือนเข็มใต้ฐานราก)
          const p = w.piles, Lp = p.length || 6, sz = g.pileW, top = bot, c = at(u, a, top - Lp / 2);
          const mesh = p.kind === 'bored' ? new THREE.Mesh(new THREE.CylinderGeometry(sz / 2, sz / 2, Lp, 20), this._mat('footing', 1)) : new THREE.Mesh(new THREE.BoxGeometry(sz, Lp, sz), this._mat('footing', 1));
          mesh.position.copy(P(...c)); if (p.kind !== 'bored') mesh.rotation.y = Math.atan2(g.u[1], g.u[0]);
          this._add('ฐานราก', mesh, w.id, `เสาเข็ม ${p.type} ยาว ${Lp} ม. (${w.mark || w.id} ต้นที่ ${k + 1}/${g.piles.length} · แถว ${Math.floor(k / g.na) + 1} ต้น ${k % g.na + 1}/${g.na} ตามยาว @${g.sa.toFixed(2)} ม.)`);
        });
      });
      // ปลายคาน คสล. ที่ชนคานแนวอื่น: ยืดเข้าไปครึ่งความกว้างคานที่ชน — มุมคานเต็ม ไม่แหว่ง (แสดงผลเท่านั้น)
      const isRC = x => (x.type === 'beam' || x.type === 'tie_beam') && secs[x.section] && secs[x.section].kind && secs[x.section].kind.startsWith('rc');
      const xyk = n => `${(+n.x).toFixed(2)},${(+n.y).toFixed(2)}`, atXY = {};
      (m.members || []).filter(isRC).forEach(x => [x.i, x.j].forEach(id => { const n = nodes[id]; if (n) (atXY[xyk(n)] = atXY[xyk(n)] || []).push(x); }));
      const ext = (x, n, dir) => Math.max(0, ...(atXY[xyk(n)] || []).filter(y => y !== x).map(y => {
        const p = nodes[y.i], q = nodes[y.j]; const d = vn([q.x - p.x, q.y - p.y, 0]);
        return Math.abs(d[0] * dir[0] + d[1] * dir[1]) < 0.5 ? (secs[y.section].b || 0) / 2 : 0; }));
      const isSt = x => secs[x.section] && ['steel', 'cold_formed'].includes(secs[x.section].kind);
      const stEnds = []; (m.members || []).filter(isSt).forEach(x => [x.i, x.j].forEach(id => { const n = nodes[id]; if (n) stEnds.push([n, x]); }));
      const nearSt = n => stEnds.filter(([q]) => Math.hypot(q.x - n.x, q.y - n.y, q.z - n.z) < 0.02).map(([, y]) => y);   // ปลายห่างกันไม่เกิน 2 ซม. ถือว่าชนกัน
      const stExt = (x, n, dir) => Math.max(0, ...nearSt(n).filter(y => y !== x).map(y => {
        const p = nodes[y.i], q = nodes[y.j], d = vn([q.x - p.x, q.y - p.y, q.z - p.z]), dm = (secs[y.section].dims) || {};
        if (Math.abs(d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2]) > 0.5) return 0;   // ต่อแนวเดียวกัน
        const yVert = Math.abs(d[2]) > 0.9, xVert = Math.abs(dir[2]) > 0.9;
        return ((xVert ? dm.h : (yVert ? Math.max(dm.b || 0, dm.h || 0) : dm.b)) || 0) / 2; }));
      (m.members || []).forEach(x => {
        const a = nodes[x.i], b = nodes[x.j], s = secs[x.section]; if (!a || !b || !s) return;
        let w = s.b || (s.dims && s.dims.b) || 0.08, h = s.h || (s.dims && s.dims.h) || 0.12;
        if (s.kind === 'cold_formed' || s.kind === 'steel') { w = (s.dims && s.dims.b) || 0.05; h = (s.dims && s.dims.h) || 0.1; }
        const steel = s.kind === 'steel' || s.kind === 'cold_formed';
        // เสาตั้ง คสล. (เสา ตอม่อ เสาเอ็น): หน้าตัด b = แนว X · h = แนว Y เท่าแปลนพื้น (drawing/common/core) และ clash.js
        // boxBetween วาดเสาตั้งเป็น w = แนว Y · h = แนว X → สลับ (เดิมเสาเอ็น 0.10×0.20 หมุนขวางผนัง ล้นผนัง — Earth 20 ธ.ค. 2569)
        if (!steel && Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6) [w, h] = [h, w];
        const key = steel ? 'steel' : (COLORS[x.type] ? x.type : 'beam');
        const pa = [a.x, a.y, a.z], pb = [b.x, b.y, b.z];
        if (!steel && (x.type === 'beam' || x.type === 'tie_beam' || x.type === 'lintel')) {
          pa[2] -= h / 2; pb[2] -= h / 2;   // node = หลังคาน
          const L = Math.hypot(b.x - a.x, b.y - a.y);
          if (L > 1e-6) { const dir = [(b.x - a.x) / L, (b.y - a.y) / L], ea = ext(x, a, dir), eb = ext(x, b, dir);
            pa[0] -= dir[0] * ea; pa[1] -= dir[1] * ea; pb[0] += dir[0] * eb; pb[1] += dir[1] * eb; }
        }
        if (steel) {   // เหล็กรูปพรรณที่มาชนกันที่จุดเดียวกัน: ยืดปลายเข้าไปครึ่งขนาดชิ้นที่ชน — มุมเต็ม ไม่แหว่ง (แสดงผลเท่านั้น)
          const L3 = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
          if (L3 > 1e-6) {
            const dir = [(b.x - a.x) / L3, (b.y - a.y) / L3, (b.z - a.z) / L3], slant = Math.abs(dir[2]) > 0.1 && Math.abs(dir[2]) < 0.9;
            const ea = slant ? 0 : stExt(x, a, dir), eb = slant ? 0 : stExt(x, b, dir);   // ค้ำเฉียงไม่ยืด (เหมือนรูปด้าน)
            for (let k = 0; k < 3; k++) { pa[k] -= dir[k] * ea; pb[k] += dir[k] * eb; }
          }
        }
        const mesh = steel ? steelBetween(pa, pb, s, this._mat(key, 1), x.angle, OPEN[x.open_dir]) : boxBetween(pa, pb, w, h, this._mat(key, 1), x.angle);
        const grp = (x.type === 'stiffener' || x.type === 'lintel') ? 'เสาเอ็น-ทับหลัง' : x.type === 'column' ? 'เสา' : steel ? 'เหล็กรูปพรรณ' : 'คาน';
        const lo = a.z <= b.z ? a : b;
        this._add(grp, mesh, x.id, `${x.mark || ''} ${x.type} ${s.name || s.id}`, x.type === 'column' ? { growFrom: P(lo.x, lo.y, lo.z) } : null);
        const rb = (((m.design || {}).members || {})[x.id] || {}).rebar;
        if (rb && !steel) {
          const k = x.type === 'column' ? 'column' : (x.type === 'beam' || x.type === 'tie_beam') ? 'beam' : null;
          if (k) this._rbq(x.id, () => rebarLines(k, { a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], w: s.b, h: s.h }, rb));
        }
      });
      (m.slabs || []).forEach(s => {
        const et = s.edge_thicken;
        if (et && et.sides) et.sides.forEach(i => {   // ขอบพับลง: วาดเป็นแท่งกว้างเฉลี่ยใต้ท้องพื้น ชิดขอบด้านใน
          const a = s.polygon[i], b = s.polygon[(i + 1) % s.polygon.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) return;
          const wm = ((et.w_top || 0) + (et.w_bot || 0)) / 2, cx = s.polygon.reduce((q, p) => [q[0] + p[0] / s.polygon.length, q[1] + p[1] / s.polygon.length], [0, 0]);
          let nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
          if ((cx[0] - mx) * nx + (cx[1] - my) * ny < 0) { nx = -nx; ny = -ny; }
          const z = s.top - s.t - (et.d || 0) / 2, o = wm / 2;
          this._add('พื้น', boxBetween([a[0] + nx * o, a[1] + ny * o, z], [b[0] + nx * o, b[1] + ny * o, z], wm, et.d || 0, this._mat('slab', 0.95)), s.id, `${s.mark || ''} ขอบพื้นพับลง ลึก ${et.d} ม.`);
        });
        this._add('พื้น', slabMesh(s.polygon, s.top - s.t, s.t, this._mat('slab', 0.95), s.ramp), s.id, `${s.mark || ''} พื้น ${s.kind} หนา ${s.t} ม.${s.ramp ? ` ทางลาด ${s.ramp.low}→${s.ramp.high}` : ''}`);
        const rb = (((m.design || {}).slabs || {})[s.id] || {}).rebar;
        if (rb) this._rbq(s.id, () => rebarLines('slab', { poly: s.polygon, z: s.top - s.t + 0.03 }, rb));
      });
      // เหล็กเสริมรายการย่อย extra_bars: {dia, a, b, n, step} → n เส้น เลื่อนทีละ step
      ['supports', 'members', 'slabs', 'stairs'].forEach(sec => Object.entries((m.design || {})[sec] || {}).forEach(([key, e]) => {
        const lst = e && typeof e === 'object' ? (e.extra_bars || (e.rebar || {}).extra_bars || []) : [];
        const segs = [], dm = [];
        lst.forEach(it => { const st = it.step || [0, 0, 0];
          for (let i = 0; i < Math.trunc(it.n || 1); i++) { segs.push([it.a.map((v, k) => v + st[k] * i), it.b.map((v, k) => v + st[k] * i)]); dm.push(+it.dia || 9); } });
        if (segs.length) this._rbq(sec === 'stairs' ? key.split('#')[0] : key, () => ({ main: segs, tie: [], dm, dt: 6 }));
      }));
      const OT_ = m.opening_types || {}, opsBy = {};
      (m.openings || []).forEach(o => { if (OT_[o.type]) (opsBy[o.wall] = opsBy[o.wall] || []).push(o); });
      // ช่วงที่ถูกเจาะ ตามแนวผนัง: [u0,u1, z0,z1] (z เทียบท้องผนัง) — ช่องโค้งเว้นทั้งแนว แล้ววาดส่วนเหนือโค้งแยก (archShape)
      const holesOf = (w, L) => {
        const H = [];
        (opsBy[w.id] || []).forEach(o => {
          const t = OT_[o.type], z0 = t.sill || 0, u0 = o.at - t.w / 2;
          if (t.shape === 'arch') H.push([u0, u0 + t.w, z0, 1e9]);
          else H.push([u0, u0 + t.w, z0, z0 + t.h]);
        });
        return H.map(h => [Math.max(0, h[0]), Math.min(L, h[1]), h[2], h[3]]).filter(h => h[1] - h[0] > 1e-4);
      };
      // ก้อนสี่เหลี่ยมทึบของผนังตรง (หักช่องเปิด): [{u0,u1,z0,z1}] z เทียบท้องผนัง
      const wallRects = (w) => {
        const a = w.path[0], b = w.path[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), hh = w.top - w.bottom, H = holesOf(w, L), out = [];
        const us = [...new Set([0, L, ...H.flatMap(h => [h[0], h[1]])])].sort((p, q) => p - q);
        for (let k = 0; k < us.length - 1; k++) {
          const u0 = us[k], u1 = us[k + 1]; if (u1 - u0 < 1e-4) continue;
          const cut = H.filter(h => h[0] <= u0 + 1e-6 && h[1] >= u1 - 1e-6).map(h => [Math.max(0, h[2]), Math.min(hh, h[3])]).sort((p, q) => p[0] - q[0]);
          let z = 0;
          cut.forEach(([c0, c1]) => { if (c0 > z + 1e-4) out.push({ u0, u1, z0: z, z1: c0 }); z = Math.max(z, c1); });
          if (hh > z + 1e-4) out.push({ u0, u1, z0: z, z1: hh });
        }
        return out;
      };
      // ส่วนผนังเหนือช่องโค้ง (โปรไฟล์โค้งต่อเนื่อง) หนา depth วางที่ระยะ off จากแนวกึ่งกลาง (ตามทิศซ้ายของผนัง)
      // วาง Shape ที่เขียนในพิกัดผนัง (u ตามแนวผนัง, z จากท้องผนัง) หนา depth ห่างแนวกึ่งกลาง off (ทิศซ้ายของผนัง = +)
      const wallPlaneMesh = (w, sh, depth, off, mat) => {
        const a = w.path[0], b = w.path[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
        const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 32 });
        const X = new THREE.Vector3(ux, 0, -uy), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3().crossVectors(X, Y);
        g.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Z));
        const o3 = P(a[0], a[1], w.bottom).sub(Z.clone().multiplyScalar(depth / 2 + off)); g.translate(o3.x, o3.y, o3.z);
        return new THREE.Mesh(g, mat);
      };
      const archShape = (w, o, depth, off, mat) => {
        const a = w.path[0], b = w.path[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, hh = w.top - w.bottom;
        const t = OT_[o.type], r = t.w / 2, zs = (t.sill || 0) + t.h, n = 32, sh = new THREE.Shape();
        sh.moveTo(o.at - r, hh); sh.lineTo(o.at + r, hh);
        for (let k = 0; k <= n; k++) { const th = Math.PI * k / n; sh.lineTo(o.at + r * Math.cos(th), Math.min(hh, zs + r * Math.sin(th))); }
        sh.closePath();
        const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
        const X = new THREE.Vector3(ux, 0, -uy), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3().crossVectors(X, Y);
        g.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Z));
        // Z ของ shape = ทิศขวาของผนัง (−ซ้าย) → off ตามทิศซ้าย = เลื่อน −Z
        const o3 = P(a[0], a[1], w.bottom).sub(Z.clone().multiplyScalar(depth / 2 + off)); g.translate(o3.x, o3.y, o3.z);
        return new THREE.Mesh(g, mat);
      };
      const WALL_INFO = w => `${w.kind} หนา ${w.t} ม.${w.note ? ' · ' + w.note : ''}`;
      // ผนังลายพิเศษ (3D เท่านั้น): บล็อกช่องลม = ตารางช่อง · ระแนง = ซี่ตั้งเรียงตามระยะ
      const lookPieces = (w, rc, look) => {
        const a = w.path[0], b = w.path[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
        const at = (u, z) => [a[0] + ux * u, a[1] + uy * u, w.bottom + z], mat = this._mat('wall', 0.95), out = [], vA = Math.atan2(-uy, -ux) * 180 / Math.PI;   // vA: หน้าตัดซี่ตั้งหันตามแนวตั้งฉากผนัง
        if (look.pattern === 'vent_block') {
          const c = look.cell || 0.2, web = 0.025;
          for (let u = rc.u0; u <= rc.u1 + 1e-6; u += c) { const uu = Math.min(u, rc.u1); out.push(boxBetween(at(uu, rc.z0), at(uu, rc.z1), w.t, web, mat, vA)); }
          for (let z = rc.z0; z <= rc.z1 + 1e-6; z += c) { const zz = Math.min(z, rc.z1); out.push(boxBetween(at(rc.u0, zz), at(rc.u1, zz), w.t, web, mat)); }
        } else if (look.pattern === 'louver') {
          const sp = look.spacing || 0.1, [bw, bh] = look.bar || [0.05, 0.025], m2 = new THREE.MeshLambertMaterial({ color: 0x5b6670, side: THREE.DoubleSide });
          for (let u = rc.u0 + sp / 2; u < rc.u1; u += sp) out.push(boxBetween(at(u, rc.z0), at(u, rc.z1), bw, bh, m2, vA + (look.angle || 0)));
          out.push(boxBetween(at(rc.u0, rc.z1 - 0.02), at(rc.u1, rc.z1 - 0.02), bh, 0.04, m2), boxBetween(at(rc.u0, rc.z0 + 0.02), at(rc.u1, rc.z0 + 0.02), bh, 0.04, m2));
        }
        return out;
      };
      (m.walls || []).forEach(w => {
        if (!w.rise && w.path.length === 2) {   // ผนังตรง: แบ่งเป็นก้อนสี่เหลี่ยมรอบช่อง (เจาะจริง)
          const a = w.path[0], b = w.path[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
          wallRects(w).forEach(rc => {
            if (w.look && w.look.pattern) { lookPieces(w, rc, w.look).forEach(ms => this._add(w.kind === 'rc' ? 'ผนัง คสล.' : 'ผนัง', ms, w.id, WALL_INFO(w), { noEdge: true, lt: w.look.pattern === 'louver' ? 0.5 : 0.65 })); return; }
            const zc = w.bottom + (rc.z0 + rc.z1) / 2;
            this._add(w.kind === 'rc' ? 'ผนัง คสล.' : 'ผนัง', boxBetween([a[0] + ux * rc.u0, a[1] + uy * rc.u0, zc], [a[0] + ux * rc.u1, a[1] + uy * rc.u1, zc], w.t, rc.z1 - rc.z0, this._mat(w.kind === 'rc' ? 'slab' : 'wall', w.kind === 'rc' ? 0.95 : 0.8)), w.id, WALL_INFO(w));
          });
          (opsBy[w.id] || []).forEach(o => { if (OT_[o.type].shape === 'arch') this._add(w.kind === 'rc' ? 'ผนัง คสล.' : 'ผนัง', archShape(w, o, w.t, 0, this._mat(w.kind === 'rc' ? 'slab' : 'wall', w.kind === 'rc' ? 0.95 : 0.8)), w.id, WALL_INFO(w)); });
          return;
        }
        const segL = w.path.slice(1).map((b, i) => Math.hypot(b[0] - w.path[i][0], b[1] - w.path[i][1])), Lw = segL.reduce((s, v) => s + v, 0) || 1;
        let run = 0;
        for (let i = 0; i < w.path.length - 1; i++) {
          const a = w.path[i], b = w.path[i + 1], hh = w.top - w.bottom;
          const za = (w.rise || 0) * run / Lw, zb = (w.rise || 0) * (run + segL[i]) / Lw; run += segL[i];   // ผนังวางเอียง (rise)
          const mesh = w.rise ? slopedWall(a, b, w.bottom + za, w.bottom + zb, hh, w.t, this._mat(w.kind === 'rc' ? 'slab' : 'wall', w.kind === 'rc' ? 0.95 : 0.8))
            : boxBetween([a[0], a[1], w.bottom + hh / 2], [b[0], b[1], w.bottom + hh / 2], w.t, hh, this._mat(w.kind === 'rc' ? 'slab' : 'wall', w.kind === 'rc' ? 0.95 : 0.8));
          this._add(w.kind === 'rc' ? 'ผนัง คสล.' : 'ผนัง', mesh, w.id, WALL_INFO(w));
        }
      });
      // ผิวผนังรายด้าน (finishes kind 'wall' ที่มี side + u): แผ่นบาง 1 ซม. แปะผิว ตามสี/ลายวัสดุ
      const wallsById = Object.fromEntries((m.walls || []).map(w => [w.id, w]));
      // เส้นขอบงานจบ: วาดตามรูปร่างผิวจริง (ขอบรอบผิว + รอบช่องเปิด + รอยต่อวัสดุ) ไม่ใช้ขอบชิ้นที่หั่นรอบช่อง — segs = [[p, q], …] พิกัด .bm.json
      // งานจบระนาบเดียวกัน ผิวเดียวกัน ต่อเนื่องกัน → ไม่มีเส้นรอยต่อ (เส้นที่ถูกขอบสองผืนทับกันหักล้าง เหลือเฉพาะขอบนอก/มุม/รอยต่อวัสดุ)
      const EJ = [];   // {ms, segs, n (ทิศตั้งฉากผิว), tag (ชนิดผิว)}
      const edgeJob = (ms, segs, n, tag) => { if (ms && segs.length) EJ.push({ ms, segs, n, tag }); };
      const flushEdges = () => {
        const G = new Map(), r = (v, q) => Math.round(v / q);
        EJ.forEach(j => {
          const nn = Math.hypot(...j.n) || 1, n = j.n.map(v => v / nn);
          j.segs.forEach(([p, q]) => {
            let d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; const L = Math.hypot(...d); if (L < 1e-4) return; d = d.map(v => v / L);
            let a = p, b = q;
            if (d[0] < -1e-6 || (Math.abs(d[0]) <= 1e-6 && (d[1] < -1e-6 || (Math.abs(d[1]) <= 1e-6 && d[2] < 0)))) { d = d.map(v => -v); a = q; b = p; }
            const t0 = a[0] * d[0] + a[1] * d[1] + a[2] * d[2], t1 = t0 + L, c = [a[0] - t0 * d[0], a[1] - t0 * d[1], a[2] - t0 * d[2]];
            const off = n[0] * a[0] + n[1] * a[1] + n[2] * a[2];
            const k = [j.tag, ...n.map(v => r(v, 0.01)), r(off, 0.004), ...d.map(v => r(v, 0.001)), ...c.map(v => r(v, 0.002))].join('|');
            if (!G.has(k)) G.set(k, { d, c, iv: [] }); G.get(k).iv.push([t0, t1, j.ms]);
          });
        });
        const out = new Map();
        G.forEach(({ d, c, iv }) => {
          const xs = [...new Set(iv.flatMap(([a, b]) => [Math.round(a * 1e4) / 1e4, Math.round(b * 1e4) / 1e4]))].sort((p, q) => p - q);
          for (let i = 0; i < xs.length - 1; i++) {
            const m = (xs[i] + xs[i + 1]) / 2, cov = iv.filter(([a, b]) => a < m && b > m);
            if (cov.length % 2 === 0) continue;   // ขอบสองผืนทับกัน = รอยต่อผิวเดียวกัน ไม่วาด
            const ms = cov[0][2], P0 = c.map((v, k) => v + d[k] * xs[i]), P1 = c.map((v, k) => v + d[k] * xs[i + 1]);
            if (!out.has(ms)) out.set(ms, []); out.get(ms).push([P0, P1]);
          }
        });
        out.forEach((segs, ms) => outline(ms, segs));
      };
      const outline = (ms, segs) => {
        if (!ms || !segs.length) return;
        const g = new THREE.BufferGeometry().setFromPoints(segs.flatMap(([p, q]) => [P(...p), P(...q)]));
        ms.updateMatrixWorld(true); g.applyMatrix4(ms.matrixWorld.clone().invert());
        const e = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: this.th.edge, transparent: true, opacity: 0.35 }));
        e.raycast = () => {}; ms.add(e); ms.userData_edge = e;
      };
      const arcSegs = (cu, cz, r, zmax, W) => { const out = [], n = 24; let pv = null;
        for (let k = 0; k <= n; k++) { const th = Math.PI * k / n, pt = W(cu + r * Math.cos(th), Math.min(zmax, cz + r * Math.sin(th))); if (pv) out.push([pv, pt]); pv = pt; } return out; };
      this.coverColor = {};   // สีที่ใช้แทนสีเนื้อผนัง/เสาเมื่อมีผิวปิด (ขอบปลายผนัง หลังผนัง ไม่เห็นเนื้ออิฐ/คอนกรีต)
      const cc = (id, fin) => { const c = fin.color ?? (fin.tex === 'brick' ? 0xa4553a : 0xdfe2df); if (this.coverColor[id] === undefined || fin.color === FINISH['1'].color) this.coverColor[id] = c; };
      (m.finishes || []).forEach(f => {
        const w = wallsById[f.wall]; if (f.kind !== 'wall' || !w || !f.side || f.side === 'E' || f.side === 'T' || w.path.length !== 2) return;   // E/T (สัน/หลังผนัง) วาดแยกด้านล่าง
        cc(w.id, FINISH[f.tag] || FINISH['1']);
        if (w.rise) {   // ผนังวางเอียง (คันทางลาด): แผ่นผิวเอียงตามท้อง/ยอดผนัง ทั้งความสูง
          const a = w.path[0], b = w.path[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, sg = f.side === 'L' ? 1 : -1;
          const nx = -uy * sg, ny = ux * sg, off = w.t / 2 + 0.006, [fu0, fu1] = f.u || [0, L], fin = FINISH[f.tag] || FINISH['1'];
          const pa = [a[0] + ux * fu0 + nx * off, a[1] + uy * fu0 + ny * off], pb = [a[0] + ux * fu1 + nx * off, a[1] + uy * fu1 + ny * off];
          const mat = fm(fin, 0, 0, true);
          const za = w.bottom + w.rise * fu0 / L, zb = w.bottom + w.rise * fu1 / L, H = w.top - w.bottom, o2 = 0.006;
          const ms = this._add('งานผิว', slopedWall(pa, pb, za, zb, H, 0.01, mat), f.id, f.spec, { noEdge: true, covers: [w.id] });
          const qa = [pa[0] + nx * o2, pa[1] + ny * o2], qb = [pb[0] + nx * o2, pb[1] + ny * o2];
          edgeJob(ms, [[[...qa, za], [...qb, zb]], [[...qa, za + H], [...qb, zb + H]], [[...qa, za], [...qa, za + H]], [[...qb, zb], [...qb, zb + H]]], [nx, ny, 0], 'W' + f.tag);
          return;
        }
        const a = w.path[0], b = w.path[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
        const sg = f.side === 'L' ? 1 : -1, nx = -uy * sg, ny = ux * sg, off = w.t / 2 + 0.006, sk = 0.01;
        const [fu0, fu1] = f.u || [0, L], fin = FINISH[f.tag] || FINISH['1'];
        let first = null;
        wallRects(w).forEach(rc => {
          const u0 = Math.max(rc.u0, fu0), u1 = Math.min(rc.u1, fu1); if (u1 - u0 < 1e-3) return;
          const zc = w.bottom + (rc.z0 + rc.z1) / 2, hz = rc.z1 - rc.z0;
          const mat = fm(fin, u1 - u0, hz);
          const ms = boxBetween([a[0] + ux * u0 + nx * off, a[1] + uy * u0 + ny * off, zc], [a[0] + ux * u1 + nx * off, a[1] + uy * u1 + ny * off, zc], sk, hz, mat);
          const mm = this._add('งานผิว', ms, f.id, f.spec, { noEdge: true, covers: [w.id] }); if (!first) first = mm;
        });
        {   // เส้นขอบผิวด้านนี้ทั้งผืน: ขอบนอก + รอบช่องเปิด
          const oo = off + sk / 2 + 0.001, H = w.top - w.bottom, W = (u, z) => [a[0] + ux * u + nx * oo, a[1] + uy * u + ny * oo, w.bottom + z], sg2 = [];
          const ops = (opsBy[w.id] || []).map(o => { const t = OT_[o.type]; const s0 = (o.sill ?? t.sill) || 0; return { l: Math.max(fu0, o.at - t.w / 2), r: Math.min(fu1, o.at + t.w / 2), s0, s1: s0 + t.h, arch: t.shape === 'arch', at: o.at, rr: t.w / 2 }; })
            .filter(q => q.r - q.l > 1e-3 && q.s0 < H);
          sg2.push([W(fu0, 0), W(fu0, H)], [W(fu1, 0), W(fu1, H)], [W(fu0, H), W(fu1, H)]);
          let u = fu0; ops.filter(q => q.s0 < 1e-3).sort((p, q) => p.l - q.l).forEach(q => { if (q.l > u) sg2.push([W(u, 0), W(q.l, 0)]); u = Math.max(u, q.r); }); if (fu1 > u) sg2.push([W(u, 0), W(fu1, 0)]);
          ops.forEach(q => {
            const t1 = Math.min(H, q.s1); sg2.push([W(q.l, q.s0), W(q.l, t1)], [W(q.r, q.s0), W(q.r, t1)]);
            if (q.s0 > 1e-3) sg2.push([W(q.l, q.s0), W(q.r, q.s0)]);
            if (q.arch) sg2.push(...arcSegs(q.at, q.s1, q.rr, H, W)); else if (q.s1 < H - 1e-3) sg2.push([W(q.l, q.s1), W(q.r, q.s1)]);
          });
          edgeJob(first, sg2, [nx, ny, 0], 'W' + f.tag);
        }
        (opsBy[w.id] || []).forEach(o => { const t = OT_[o.type]; if (t.shape !== 'arch' || o.at < fu0 - 1e-6 || o.at > fu1 + 1e-6) return;
          // v6.34: ส่วนเหนือช่องโค้งใช้ลายผิวเดียวกับผนังด้านนั้น (เดิมเป็นสีเรียบ ดูเหมือนทาสีทั้งที่เป็นกระเบื้อง) · UV ของ ExtrudeGeometry เป็นเมตร
          const am = fm(fin, 1, 1);
          this._add('งานผิว', archShape(w, o, sk, sg * off, am), f.id, f.spec, { noEdge: true, covers: [w.id] }); });
      });
      // ผิวโครงสร้างที่โผล่ (finishes kind 'struct'): แผ่นบาง 1 ซม. แปะหน้าเสา/คานทีละหน้า ตามป้ายผิว
      const vface = (f, fc, cover, tag) => {   // แผ่นผิวแนวตั้ง 1 หน้า: p = ขอบล่างสองจุดในแปลน · n = ทิศหันออก · z = [ล่าง, บน]
        const [[x0, y0], [x1, y1]] = fc.p, n = fc.n || [0, 0], fin = FINISH[tag] || FINISH['1'], hz = fc.z[1] - fc.z[0], wd = Math.hypot(x1 - x0, y1 - y0);
        if (hz < 1e-3 || wd < 1e-3) return;
        cc(cover, fin);
        const mat = fm(fin, wd, hz), zc = (fc.z[0] + fc.z[1]) / 2, o = 0.006;
        const ms = this._add('งานผิว', boxBetween([x0 + n[0] * o, y0 + n[1] * o, zc], [x1 + n[0] * o, y1 + n[1] * o, zc], 0.01, hz, mat), f.id, fc.spec || f.spec, { noEdge: true, covers: [cover] });
        const o3 = o + 0.006, A = [x0 + n[0] * o3, y0 + n[1] * o3], B = [x1 + n[0] * o3, y1 + n[1] * o3];
        edgeJob(ms, [[[...A, fc.z[0]], [...B, fc.z[0]]], [[...A, fc.z[1]], [...B, fc.z[1]]], [[...A, fc.z[0]], [...A, fc.z[1]]], [[...B, fc.z[0]], [...B, fc.z[1]]]], [n[0], n[1], 0], 'W' + (tag || '1'));
      };
      (m.finishes || []).filter(f => f.kind === 'struct').forEach(f => (f.faces || []).forEach(fc => vface(f, fc, f.member, fc.tag)));
      // v6.34 ผิวสันผนัง (side 'E': ปลายผนัง/ขอบที่โผล่ — faces) และหลังผนัง (side 'T': ผิวบนยอดผนังที่ไม่มีอะไรปิด — rects + z)
      (m.finishes || []).filter(f => f.kind === 'wall' && wallsById[f.wall] && (f.side === 'E' || f.side === 'T')).forEach(f => {
        if (f.side === 'E') {
          (f.faces || []).forEach(fc => vface(f, fc, f.wall, fc.tag || f.tag));
          (f.arcs || []).forEach(q => {   // ท้องโค้งของช่องโค้ง: แถบโค้งหนา 1 ซม. ตลอดความหนาผนัง
            const w = wallsById[f.wall], o = (opsBy[w.id] || []).find(x => x.id === q.opening), t = o && OT_[o.type]; if (!t || w.path.length !== 2) return;
            const fin = FINISH[f.tag] || FINISH['1'], r = t.w / 2, zsp = (o.sill ?? t.sill ?? 0) + t.h, sh = new THREE.Shape();
            sh.absarc(o.at, zsp, r, 0, Math.PI, false); sh.absarc(o.at, zsp, r - 0.01, Math.PI, 0, true); sh.closePath();
            const mat = fm(fin, 1, 1);
            cc(w.id, fin); this._add('งานผิว', wallPlaneMesh(w, sh, w.t + 0.022, 0, mat), f.id, f.spec, { noEdge: true, covers: [w.id] });
          });
          (f.heads || []).forEach(q => {   // ท้องหัวช่องสี่เหลี่ยม (ช่องโล่งไม่มีวงกบ): แถบเรียบหนา 1 ซม. ตลอดความหนาผนัง (Earth 10 ธ.ค. 2569)
            const w = wallsById[f.wall], o = (opsBy[w.id] || []).find(x => x.id === q.opening), t = o && OT_[o.type]; if (!t || w.path.length !== 2) return;
            const fin = FINISH[f.tag] || FINISH['1'], zh = (o.sill ?? t.sill ?? 0) + t.h, sh = new THREE.Shape();
            sh.moveTo(o.at - t.w / 2, zh - 0.01); sh.lineTo(o.at + t.w / 2, zh - 0.01); sh.lineTo(o.at + t.w / 2, zh); sh.lineTo(o.at - t.w / 2, zh); sh.closePath();
            cc(w.id, fin); this._add('งานผิว', wallPlaneMesh(w, sh, w.t + 0.022, 0, fm(fin, 1, 1)), f.id, f.spec, { noEdge: true, covers: [w.id] });
          });
          return;
        }
        const fin = FINISH[f.tag] || FINISH['1'], z = f.z ?? wallsById[f.wall].top; cc(f.wall, fin);
        (f.rects || []).forEach(([x0, y0, x1, y1]) => {
          const dx = x1 - x0, dy = y1 - y0; if (dx < 1e-3 || dy < 1e-3) return;
          const lg = dx >= dy, len = lg ? dx : dy, wid = lg ? dy : dx, xm = (x0 + x1) / 2, ym = (y0 + y1) / 2, zc = z + 0.006;
          const mat = fm(fin, wid, len);
          const ms = this._add('งานผิว', boxBetween(lg ? [x0, ym, zc] : [xm, y0, zc], lg ? [x1, ym, zc] : [xm, y1, zc], wid, 0.01, mat), f.id, f.spec, { noEdge: true, covers: [f.wall] });
          const ze = z + 0.012, c = [[x0, y0, ze], [x1, y0, ze], [x1, y1, ze], [x0, y1, ze]];
          edgeJob(ms, c.map((q, i) => [q, c[(i + 1) % 4]]), [0, 0, 1], 'W' + (f.tag || '1'));
        });
      });
      // เสาเอ็น/ทับหลังที่อยู่ในแนวผนัง → ถูกผิวผนังนั้นปิดด้วย (ซ่อนเส้นขอบตามผนัง)
      this.inWall = {};
      (m.members || []).filter(x => x.type === 'stiffener' || x.type === 'lintel').forEach(x => {
        const a = nodes[x.i], b = nodes[x.j]; if (!a || !b) return;
        const w = (m.walls || []).find(w => w.path.length === 2 && [a, b].every(n => {
          const [p, q] = w.path, L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = ((n.x - p[0]) * (q[0] - p[0]) + (n.y - p[1]) * (q[1] - p[1])) / L;
          return u > -0.06 && u < L + 0.06 && Math.abs(((n.x - p[0]) * (q[1] - p[1]) - (n.y - p[1]) * (q[0] - p[0])) / L) < w.t / 2 + 0.01; }));
        if (w) (this.inWall[w.id] = this.inWall[w.id] || []).push(x.id);
      });
      this._openings(m);
      (m.roofs || []).forEach(r => roofPlanes(r).forEach(pl => {
        const info = r.form === 'curved' ? `หลังคาโค้ง ${r.rise ? 'ยก ' + r.rise + ' ม.' : 'รัศมี ' + r.radius + ' ม.'} ${r.cover}` : `หลังคา ${r.form} ลาด ${r.pitch}° ${r.cover}`;
        this._add('หลังคา', polyMesh(pl, this._mat('roof', 0.75)), r.id, info);
        if (r.cover !== 'metal_sheet') return;
        // v6.35 เมทัลชีท: วาดสันลอนตามแนวลาด + เส้นแนวซ้อนทับระหว่างแผ่น (ทุกระยะปิด 0.76 ม.)
        const pf = Object.assign({}, SHEET, r.sheet || {}), { geo, seams } = sheetRibs(pl, pf);
        if (!geo.attributes.position || !geo.attributes.position.count) return;
        const rm = this._mat('roof', 0.75); rm.vertexColors = true;
        const ms = this._add('หลังคา', new THREE.Mesh(geo, rm), r.id, `${info} · แผ่นลอนกว้าง ${pf.cover} ม. (ซ้อนทับ 1 ลอน) วางตามแนวลาด`, { noEdge: true });
        if (this.edges !== false && seams.length) {
          const e = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seams), new THREE.LineBasicMaterial({ color: this.th.edge, transparent: true, opacity: 0.35 }));
          e.raycast = () => {}; ms.add(e); ms.userData_edge = e;
        }
      }));
      // หน้าจั่วปั้นหยา (ระนาบตั้งของหลังคา custom) — ช่องลม/ผนังหน้าจั่ว
      (m.roofs || []).forEach(r => (r.planes || []).filter(p => p.kind === 'gablet').forEach((pl, k) => this._add('หลังคา',
        polyMesh(pl.pts, new THREE.MeshLambertMaterial({ color: 0xd9d2c3, side: THREE.DoubleSide })), `${r.id}-G${k + 1}`, `หน้าจั่วปั้นหยา ${pl.note || ''} (${r.id})`)));
      // จันทัน + แป จากข้อกำหนดหลังคา (ไม่มีเป็นชิ้นส่วนในโมเดล) — แปอยู่ใต้แผ่นหลังคา จันทันอยู่ใต้แป
      (m.roofs || []).forEach(r => {
        const dim = sp => { const s = sp && secs[sp.section]; const d = (s && s.dims) || {}; return { s, h: d.h || 0.075, b: d.b || 0.045 }; };
        const pu = dim(r.purlin), ra = dim(r.rafter);
        if (r.form === 'curved' && r.purlin && r.purlin.spacing && !(m.members || []).some(x => x.type === 'purlin'))
          curvedPurlins(r, r.purlin.spacing).forEach(({ seg, n }, k) => { const off = pu.h / 2 + 0.005;
            this._add('เหล็กรูปพรรณ', (pu.s ? steelBetween(seg[0].map((c, i) => c - n[i] * off), seg[1].map((c, i) => c - n[i] * off), pu.s, this._mat('steel', 1)) : boxBetween(seg[0].map((c, i) => c - n[i] * off), seg[1].map((c, i) => c - n[i] * off), pu.b, pu.h, this._mat('steel', 1))), `${r.id}-แป-${k + 1}`,
              `แป ${(pu.s && (pu.s.name || pu.s.id)) || r.purlin.section} @${r.purlin.spacing} ม. (${r.id})`); });
        roofPlanes(r).forEach(pl => {
          [[r.form === 'curved' ? null : r.purlin, 'u', pu, pu.h / 2 + 0.005, 'แป', 'purlin'], [r.rafter, 'v', ra, (r.purlin ? pu.h : 0) + ra.h / 2 + 0.005, 'จันทัน', 'rafter']].forEach(([sp, al, d, off, nm, tp]) => {
            if (!sp || !sp.spacing || (m.members || []).some(x => x.type === tp)) return;   // มีเป็นชิ้นส่วนในโมเดลแล้ว ไม่วาดซ้ำ (เหมือนถอดปริมาณ)
            const { segs, n } = planeLines(pl, sp.spacing, al, r.eave);
            segs.forEach((sg, k) => {
              const a = sg[0].map((c, i) => c - n[i] * off), b = sg[1].map((c, i) => c - n[i] * off);
              this._add('เหล็กรูปพรรณ', d.s ? steelBetween(a, b, d.s, this._mat('steel', 1), 0, OPEN[sp.open_dir]) : boxBetween(a, b, d.b, d.h, this._mat('steel', 1)), `${r.id}-${nm}-${k + 1}`,
                `${nm} ${(d.s && (d.s.name || d.s.id)) || sp.section} @${sp.spacing} ม. (${r.id})`);
            });
          });
        });
      });
      // งานผิวพื้น / ฝ้า / เคาน์เตอร์ / อุปกรณ์ที่มีตำแหน่ง (place)
      const floorMat = (spec, poly, uvm) => {   // uvm = UV เป็นเมตร (ExtrudeGeometry ที่ไม่ได้ตั้ง UV ใหม่)
        const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]), W = uvm ? 1 : Math.max(...xs) - Math.min(...xs), D = uvm ? 1 : Math.max(...ys) - Math.min(...ys);
        if (/แกรนิต/.test(spec || '')) return fdimTag(texMat('granito', W / 0.6, D / 0.6), [W, D]);
        return fdimTag(new THREE.MeshLambertMaterial({ color: /ทรายล้าง/.test(spec || '') ? 0xbfae8e : /ขัด/.test(spec || '') ? 0xa3a39b : COLORS.finish, side: THREE.DoubleSide }), [W, D]);
      };
      const floorRing = (ring, z, ramp, base) => {   // เส้นรอบผิวพื้นที่ระดับผิวบน (ทางลาด: ลดระดับตามแนวลาดแบบเดียวกับ slabMesh)
        const zt = (x, y) => { let zz = z + 0.003; if (ramp && ramp.dir) { const ax = ramp.dir.includes('X') ? 0 : 1, vs = (base || ring).map(p => p[ax]), lo = Math.min(...vs), hi = Math.max(...vs);
          let fr = hi > lo ? (([x, y][ax]) - lo) / (hi - lo) : 1; if (ramp.dir[0] === '-') fr = 1 - fr; zz -= ((ramp.high - ramp.low) || 0) * (1 - fr); } return zz; };
        return ring.map((p, i) => { const q = ring[(i + 1) % ring.length]; return [[p[0], p[1], zt(p[0], p[1])], [q[0], q[1], zt(q[0], q[1])]]; });
      };
      (m.finishes || []).forEach(f => {
        if (f.kind === 'floor' && f.polygon) {   // แผ่นผิวพื้นบาง ตามรูปแผ่นพื้น วางที่ระดับผิวสำเร็จ
          const ms = slabMesh(f.polygon, (f.z ?? 0) - 0.008, 0.01, floorMat(f.spec, f.polygon), f.ramp, f.holes);   // ผิวสูงกว่าหลังพื้น 2 มม. ไม่ซ้อนระนาบเดียวกับแผ่นพื้น (เดิมบางผืนถูกพื้นโปร่งทับ)
          const xs = f.polygon.map(p => p[0]), ys = f.polygon.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), uv = ms.geometry.attributes.uv;
          if (uv) { const ps = ms.geometry.attributes.position; for (let k = 0; k < uv.count; k++) uv.setXY(k, (ps.getX(k) - x0) / (Math.max(...xs) - x0 || 1), (ps.getY(k) - y0) / (Math.max(...ys) - y0 || 1)); uv.needsUpdate = true; }
          const mm = this._add('งานผิว', ms, f.id, f.spec, { noEdge: true });
          edgeJob(mm, floorRing(f.polygon, f.z ?? 0, f.ramp).concat(...(f.holes || []).map(h => floorRing(h, f.z ?? 0, f.ramp, f.polygon))), [0, 0, 1], 'F' + (f.ramp ? f.id : f.spec));
        }
        else if (f.kind === 'floor' && f.rects) f.rects.forEach(rc => {   // ผิวพื้นเป็นชุดสี่เหลี่ยม (ห้องรูปร่างไม่เป็นสี่เหลี่ยม)
          const poly = [[rc[0], rc[1]], [rc[2], rc[1]], [rc[2], rc[3]], [rc[0], rc[3]]];
          const mm = this._add('งานผิว', slabMesh(poly, (f.z ?? 0) - 0.008, 0.01, floorMat(f.spec, poly, true)), f.id, f.spec, { noEdge: true });
          edgeJob(mm, floorRing(poly, f.z ?? 0), [0, 0, 1], 'F' + f.spec);
        });
        if (f.kind === 'counter') (f.polygon ? [f.polygon] : []).concat([...(f.rects || []), ...(f.thru || [])].map(([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]])).forEach(poly => {   // thru: แผ่นต่อทะลุผนัง
          // เคาน์เตอร์: แผ่นบนหนา 0.10 · rects สี่เหลี่ยม หรือ polygon (v6.33: มุมตัดเฉียง/รูปร่างอื่น)
          const z = f.z ?? 1, mat = fdimTag(texMat('granito', 1 / 0.6, 1 / 0.6), [1, 1]);   // UV ของ ExtrudeGeometry เป็นเมตร
          const tt = f.tile_t || 0;   // ชั้นแกรนิตโต้บนแผ่น คสล. (z = ผิวสำเร็จ · A.6.04 ท12)
          this._add('เคาน์เตอร์-อุปกรณ์', slabMesh(poly, z - 0.10 - tt, 0.10 + tt, mat), f.id, f.spec);
        });
        else if (f.kind === 'ceiling') (f.rects || []).forEach(rc => {   // slope: {axis:'Y'|'X', at, z, dz} = ระดับ z ที่พิกัด at เปลี่ยน dz ต่อเมตร (ฝ้าเอียงตามหลังคา)
          const sl = f.slope, zf = (x, y) => (sl ? sl.z + sl.dz * ((sl.axis === 'X' ? x : y) - (sl.at || 0)) : (f.z ?? 0)) - 0.006;   // ต่ำกว่าท้องจันทันเล็กน้อย กันภาพซ้อน
          const pts = [[rc[0], rc[1]], [rc[2], rc[1]], [rc[2], rc[3]], [rc[0], rc[3]]].map(([x, y]) => [x, y, zf(x, y)]);
          const cm = fdimTag(this._mat('ceiling', f.opacity ?? 0.35), null); cm.emissive = new THREE.Color(0x5a625d);   // มองจากใต้ฝ้า (แสงจากพื้น) ไม่มืด
          const cs = this._add('ฝ้า', polyMesh(pts, cm), f.id, f.spec);   // ฝ้าในอาคารโปร่งให้เห็นภายใน · ฝ้าชายคาทึบได้ (opacity)
          // v6.32: มองจากใต้ฝ้า → ทึบขึ้น (×2.6) ไม่เห็นจันทัน/แปทะลุ ให้รู้ว่าฝ้าอยู่ใต้โครงหลังคา · มองจากบนยังโปร่งเห็นภายในห้อง
          const up = cs.geometry.attributes.normal.getY(0) >= 0, mt = cs.material;
          mt.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <tonemapping_fragment>',
            `if (${up ? '!' : ''}gl_FrontFacing) gl_FragColor.a = min(1.0, gl_FragColor.a * 2.6);\n#include <tonemapping_fragment>`); };
          mt.customProgramCacheKey = () => 'ceil-under-' + up;
          // v6.47: โครงคร่าวฝ้า (frame) — รางหลักตามแนว dir ระยะ spacing + โครงซอยตั้งฉากระยะ cross อยู่ในระนาบเดียวกัน เหนือผิวฝ้า
          const fr = f.frame, fs = fr && secs[fr.section];
          if (fr && fs && fr.spacing > 0) {
            const hh = ((fs.dims && fs.dims.h) || 0.035), zr = (x, y) => zf(x, y) + 0.006 + hh / 2 + 0.0005, fm = new THREE.MeshLambertMaterial({ color: 0xb9c0c7, side: THREE.DoubleSide });   // เหล็กชุบสังกะสี
            const lines = (a0, a1, sp) => { const o = []; for (let v = a0; v < a1 - 1e-6; v += sp) o.push(v); o.push(a1); return o; };
            const alongY = (fr.dir || 'Y') === 'Y', [x0, y0, x1, y1] = [Math.min(rc[0], rc[2]), Math.min(rc[1], rc[3]), Math.max(rc[0], rc[2]), Math.max(rc[1], rc[3])];
            const seg = (p, q) => this._add('โครงคร่าวฝ้า', steelBetween([p[0], p[1], zr(p[0], p[1])], [q[0], q[1], zr(q[0], q[1])], fs, fm, 0, null, true), f.id,
              `โครงคร่าว ${fs.name || fs.id} (${f.id})`);
            if (alongY) { lines(x0, x1, fr.spacing).forEach(x => seg([x, y0], [x, y1])); if (fr.cross > 0) lines(y0, y1, fr.cross).forEach(y => seg([x0, y], [x1, y])); }
            else { lines(y0, y1, fr.spacing).forEach(y => seg([x0, y], [x1, y])); if (fr.cross > 0) lines(x0, x1, fr.cross).forEach(x => seg([x, y0], [x, y1])); }
          }
        });
        else if (f.kind !== 'floor' && f.kind !== 'wall') (f.rects || []).forEach(rc => {
          const z = (f.z ?? 0) + 0.005, pts = [[rc[0], rc[1], z], [rc[2], rc[1], z], [rc[2], rc[3], z], [rc[0], rc[3], z]];
          this._add('งานผิว', polyMesh(pts, this._mat('finish', 0.6)), f.id, f.spec);
        });
        (f.place || []).forEach(pc => {
          if (pc.shape === 'arch_moulding') {   // บัวโค้งเหนือช่องโค้ง: วงแหวนครึ่งวง กว้าง pc.w ยื่น pc.d จากผิวผนังด้าน pc.side
            const w = wallsById[pc.wall], o = (m.openings || []).find(q => q.id === pc.opening), t = o && OT_[o.type]; if (!w || !t) return;
            const r0 = t.w / 2 + (pc.gap || 0), r1 = r0 + (pc.w || 0.1), zs = (t.sill || 0) + t.h, sh = new THREE.Shape();   // gap: ระยะเว้นจากขอบช่อง (v6.33)
            if (pc.legs) {   // ขาบัวลงถึงท้องผนังสองข้าง
              sh.moveTo(o.at - r1, 0); sh.lineTo(o.at - r1, zs); sh.absarc(o.at, zs, r1, Math.PI, 0, true); sh.lineTo(o.at + r1, 0); sh.lineTo(o.at + r0, 0);
              sh.lineTo(o.at + r0, zs); sh.absarc(o.at, zs, r0, 0, Math.PI, false); sh.lineTo(o.at - r0, 0); sh.closePath();
            } else { sh.absarc(o.at, zs, r1, 0, Math.PI, false); sh.absarc(o.at, zs, r0, Math.PI, 0, true); sh.closePath(); }
            const sg = pc.side === 'L' ? 1 : -1, d = pc.d || 0.05;
            this._add('เคาน์เตอร์-อุปกรณ์', wallPlaneMesh(w, sh, d, sg * (w.t / 2 + 0.012 + d / 2), new THREE.MeshLambertMaterial({ color: 0xf4f1ea, side: THREE.DoubleSide })), f.id, f.spec);
          } else if (pc.shape === 'channel') {   // รางตื้นในพื้น: ท้องรางแกรนิตโต้ + ขอบคิ้วอลูมิเนียมสองข้างยาว
            const [x0, y0, x1, y1] = pc.rect, z = pc.z ?? 0, d = pc.depth || 0.025, al = new THREE.MeshLambertMaterial({ color: 0xc4ccd4 });
            this._add('งานผิว', slabMesh([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z - d - 0.01, 0.01, fdimTag(texMat('granito', 1 / 0.3, 1 / 0.3, 0xb9b2a5), [1, 1])), f.id, f.spec, { noEdge: true });
            const lx = x1 - x0 >= y1 - y0;
            (lx ? [y0, y1] : [x0, x1]).forEach(c => this._add('งานผิว', lx ? boxBetween([x0, c, z - d / 2], [x1, c, z - d / 2], 0.008, d, al) : boxBetween([c, y0, z - d / 2], [c, y1, z - d / 2], 0.008, d, al), f.id, f.spec, { noEdge: true }));
          } else if (pc.shape === 'strip') {   // แถบตามแนวเส้น (เชิงชาย ครอบข้าง ฯลฯ): segs = เส้นกึ่งกลาง · w × h
            const col = pc.color ? parseInt(String(pc.color).replace('#', ''), 16) : 0xdddddd;
            (pc.segs || []).forEach(([a, b]) => this._add(/เชิงชาย|ปั้นลม/.test(f.spec || '') ? 'เชิงชาย-ปั้นลม' : /ครอบ/.test(f.spec || '') ? 'ครอบหลังคา' : 'เคาน์เตอร์-อุปกรณ์',
              boxBetween(a, b, pc.w || 0.02, pc.h || 0.1, new THREE.MeshLambertMaterial({ color: col, side: THREE.DoubleSide }), pc.roll || 0), f.id, f.spec));   // roll: หมุนหน้าตัด (แผ่นครอบหน้าวางตามลาด)
          } else if (pc.shape === 'rail') this._add('เคาน์เตอร์-อุปกรณ์', tubeMesh(pc.segs.flatMap(pl => pl.slice(1).map((q, k) => [pl[k], q])), pc.dia_mm || 32, 0xc0c7cf), f.id, f.spec);
          else if (pc.shape === 'panel') {
            const isMirror = /กระจก/.test(f.spec || '');
            let map = null;
            if (pc.label && !isMirror) {   // ป้าย: เขียนข้อความบนแผ่น (ไม่ใช่สัญลักษณ์จริง — ดูแบบขยาย)
              const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d');
              c.fillStyle = '#ffffff'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#555'; c.lineWidth = 10; c.strokeRect(8, 8, 240, 240);
              c.fillStyle = '#222'; c.font = 'bold 46px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
              String(pc.label).split(' ').forEach((ln, k, arr) => c.fillText(ln, 128, 128 + (k - (arr.length - 1) / 2) * 56));
              map = new THREE.CanvasTexture(cv);
            }
            const mt = new THREE.MeshLambertMaterial({ color: isMirror ? 0xd8eaf2 : 0xffffff, emissive: isMirror ? 0x4a6470 : 0x000000, map, side: THREE.DoubleSide });
            this._add('เคาน์เตอร์-อุปกรณ์', obox(...pc.xyz, pc.t || 0.01, pc.w, pc.h, pc.rot, mt), f.id, f.spec);
          }
        });
      });
      flushEdges();
      // ------------------------------------------------ สุขาภิบาล
      const el = ((m.mep || {}).electrical) || {};
      const pl = ((m.mep || {}).plumbing) || {};
      const SYSC = { cw: 0x18b4ff, hw: 0xff6e40, waste: 0x8bc34a, soil: 0xa1792b, vent: 0x9e9e9e, rain: 0x40c4ff, drain: 0x6d8f3c };
      const SYSN = { cw: 'ประปา', hw: 'น้ำร้อน', waste: 'น้ำทิ้ง', soil: 'โสโครก', vent: 'ระบายอากาศ', rain: 'น้ำฝน', drain: 'ระบายน้ำ' };
      const pipeGrp = sy => (sy === 'cw' || sy === 'hw') ? 'ท่อประปา' : 'ท่อระบายน้ำ';
      (pl.pipes || []).forEach(pp => {
        const segs = []; for (let i = 0; i < pp.pts.length - 1; i++) segs.push([pp.pts[i], pp.pts[i + 1]]);
        this._add(pipeGrp(pp.system), tubeMesh(segs, pipeOD(pp.dia) * 1000, SYSC[pp.system] || 0x18ffff), pp.id,
          `ท่อ${SYSN[pp.system] || pp.system} ${pp.material || ''} ⌀${pp.dia}`, { noEdge: true });
      });
      // ข้อต่อที่จุดหัก/จุดแยกของท่อ — เก็บรายการไว้ที่ this.fittings ให้หน้าเว็บนับจำนวนตามชนิด/ขนาด · ราคายังคิดเป็น % ของค่าท่อตามบัญชีค่าแรง
      this.fittings = pipeFittings(pl.pipes || []);
      this.fittings.forEach(ft => {
        const c = ft.kind === 'flex' ? 0x4a4a4a : new THREE.Color(SYSC[ft.system] || 0x18ffff).multiplyScalar(0.7).getHex();
        this._add(pipeGrp(ft.system), fittingMesh(ft, c), ft.id, `${ft.label} ⌀${ft.size} · ท่อ${SYSN[ft.system] || ft.system} (${ft.id})`, { noEdge: true });
      });
      (((m.quantities || {}).routes) || []).forEach(rt => {
        const segs = []; for (let i = 0; i < rt.pts.length - 1; i++) segs.push([rt.pts[i], rt.pts[i + 1]]);
        const ln = lineMesh(segs, rt.kind === 'pipe' ? (SYSC[rt.system] || 0x18ffff) : 0xffb000);
        ln.material = new THREE.LineDashedMaterial({ color: ln.material.color, dashSize: 0.15, gapSize: 0.1, transparent: true, opacity: 0.8 }); ln.computeLineDistances();
        this._add(rt.kind === 'pipe' ? pipeGrp(rt.system) : 'ท่อร้อยสาย', ln, rt.id, rt.kind === 'pipe' ? `ท่อ${SYSN[rt.system] || rt.system} ⌀${rt.dia} (แนวประมาณ)` : `ท่อร้อยสาย วงจร ${rt.circuit} (แนวประมาณ)`, { line: true });
      });
      this._fixtures(pl);
      const EQN = { septic_tank: 'ถังบำบัดน้ำเสีย', grease_trap: 'ถังดักไขมัน', water_tank: 'ถังเก็บน้ำ', pump: 'ปั๊มน้ำ', meter: 'มาตรวัดน้ำ', manhole: 'บ่อพัก', gate_valve: 'ประตูน้ำ', check_valve: 'เช็ควาล์ว', soak_pit: 'บ่อซึม' };
      (pl.equipment || []).forEach(e => {
        const sz = e.dims || [0.6, 0.6, 0.6], [x, y, z] = e.xyz, info = `${EQN[e.kind] || e.kind} ${e.size || ''}`.trim(), parts = [];
        if (e.kind === 'septic_tank' || e.kind === 'water_tank' || e.kind === 'soak_pit') {
          parts.push(ocyl(x, y, z - sz[2] / 2, z + sz[2] / 2, sz[0] / 2, sz[1] / 2, 0, new THREE.MeshLambertMaterial({ color: e.kind === 'water_tank' ? 0x3d74c4 : 0x5f8a52, transparent: true, opacity: 0.85, side: THREE.DoubleSide }), 32));
          if (e.kind === 'septic_tank') parts.push(ocyl(x, y, z + sz[2] / 2, z + sz[2] / 2 + 0.06, 0.30, 0.30, 0, new THREE.MeshLambertMaterial({ color: 0x3c3c3c }), 24));
        } else if (e.kind === 'gate_valve' || e.kind === 'check_valve') {
          parts.push(ocyl(x, y, z - 0.04, z + 0.10, 0.03, 0.03, 0, new THREE.MeshLambertMaterial({ color: 0xc9a227 }), 10));
        } else if (e.kind === 'pump') {
          parts.push(obox(x, y, z, sz[0], sz[1], sz[2], 0, new THREE.MeshLambertMaterial({ color: 0x2f6fd0 })));
        } else parts.push(obox(x, y, z, sz[0], sz[1], sz[2], 0, new THREE.MeshLambertMaterial({ color: 0x8c8c86, transparent: true, opacity: 0.9 })));
        parts.forEach(ms => this._add('อุปกรณ์สุขาภิบาล', ms, e.id || null, info));
      });
      // ------------------------------------------------ ไฟฟ้า
      // ผิวฝ้าที่ (x, y): ฝ้าที่ครอบจุดและผิวอยู่ใกล้ z ของโคม (±0.15) — ใช้วางโคมแนบฝ้าเอียง
      const ceilAt = (x, y, z) => { let best = null;
        (m.finishes || []).filter(f => f.kind === 'ceiling').forEach(f => (f.rects || []).forEach(rc => {
          if (x < Math.min(rc[0], rc[2]) - 1e-6 || x > Math.max(rc[0], rc[2]) + 1e-6 || y < Math.min(rc[1], rc[3]) - 1e-6 || y > Math.max(rc[1], rc[3]) + 1e-6) return;
          const sl = f.slope, zz = sl ? sl.z + sl.dz * ((sl.axis === 'X' ? x : y) - (sl.at || 0)) : (f.z ?? 0);
          if (Math.abs(zz - z) <= 0.15 && (!best || Math.abs(zz - z) < Math.abs(best.z - z))) best = { z: zz, dz: sl ? sl.dz : 0, axis: sl ? sl.axis : 'Y' }; }));
        return best; };
      const pts = el.point_types || {};
      (el.points || []).forEach(p => {
        const t = pts[p.type] || {}, d = t.dims || [0.1, 0.1, 0.1], [x, y, z] = p.xyz, info = `${p.type} ${t.desc || t.kind || ''} · วงจร ${p.circuit || '-'}`;
        let ms;
        if (t.kind === 'light') {   // v6.47: โคมติดแนบผิวฝ้า เอียงตามฝ้า (หลังโคม = ผิวฝ้าที่ตำแหน่งโคม)
          const cl = ceilAt(x, y, z), dl = /ดาวน์ไล/.test(t.desc || '') && Math.abs(d[0] - d[1]) < 0.02, h = dl ? 0.012 : d[2], g = dl ? new THREE.CylinderGeometry(d[0] / 2, d[0] / 2, h, 20) : new THREE.BoxGeometry(d[0], h, d[1]); g.translate(0, -h / 2, 0);   // ดาวน์ไลต์ฝังฝ้า: เห็นแค่หน้าโคมกลม ตัวโคมอยู่เหนือฝ้า
          ms = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xfffbe6, emissive: 0x6b6440 }));
          ms.position.copy(P(x, y, cl ? cl.z : z));
          const qr = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (p.rot || 0) * Math.PI / 180);
          const qt = new THREE.Quaternion();
          if (cl && cl.dz) { if (cl.axis === 'X') qt.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan(cl.dz)); else qt.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.atan(cl.dz)); }
          ms.quaternion.copy(qt.multiply(qr));
        }
        else if (p.rot !== undefined) { const [cx, cy] = loc(x, y, p.rot, d[1] / 2, 0); ms = obox(cx, cy, z, d[1], d[0], d[2], p.rot, new THREE.MeshLambertMaterial({ color: t.kind === 'lamp' ? 0x444a50 : 0xf4f4f4 })); }
        else ms = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), this._mat('mep', 1)), ms.position.copy(P(x, y, z));
        this._add(t.kind === 'light' || t.kind === 'lamp' ? 'ดวงโคม' : 'สวิตช์-เต้ารับ', ms, p.id || null, info);
      });
      (el.panels || []).forEach(pn => {
        const d = pn.dims || [0.3, 0.1, 0.4], [x, y, z] = pn.xyz, [cx, cy] = loc(x, y, pn.rot || 0, d[1] / 2, 0);
        this._add('ตู้ไฟ', obox(cx, cy, z, d[1], d[0], d[2], pn.rot || 0, new THREE.MeshLambertMaterial({ color: 0xd8dde2 })), pn.id, `ตู้ไฟฟ้า ${pn.ways || ''} ช่อง ${pn.main || ''}`.trim());
      });
      (el.conduits || []).forEach(c => {
        const segs = []; for (let i = 0; i < c.pts.length - 1; i++) segs.push([c.pts[i], c.pts[i + 1]]);
        this._add('ท่อร้อยสาย', tubeMesh(segs, 20, 0xff9f1a), c.id, `ท่อร้อยสาย วงจร ${c.circuit || '-'}`, { noEdge: true });
      });
      if (el.service && el.service.pts && el.service.pts.length > 1) {   // สายเมน
        const sv = el.service, segs = []; for (let i = 0; i < sv.pts.length - 1; i++) segs.push([sv.pts[i], sv.pts[i + 1]]);
        this._add('ท่อร้อยสาย', tubeMesh(segs, 32, 0xd97a00), 'SERVICE', `สายเมน ${sv.conduit || ''} · สาย ${sv.wire_type || ''} ${sv.conductors || ''}×${sv.wire_size || ''} ตร.มม.`, { noEdge: true });
      }
      (el.boxes || []).forEach(b => this._add('ท่อร้อยสาย', obox(b.xyz[0], b.xyz[1], b.xyz[2], 0.10, 0.10, 0.05, 0, new THREE.MeshLambertMaterial({ color: b.kind === 'pull' ? 0xbfbfbf : 0xe6e6e6 })), b.id,
        `${b.kind === 'pull' ? 'กล่องพักสาย' : 'กล่องต่อสาย'} ${b.note || ''}`.trim()));
      const cfit = conduitFittings(el.conduits, el.boxes, el.service);
      cfit.filter(f => !f.nomesh).forEach(ft => this._add('ท่อร้อยสาย', fittingMesh(ft, 0xc26f00), ft.id + '@' + ft.p.join(','), `${ft.label} ⌀${ft.size} · ท่อร้อยสาย (${ft.id})`, { noEdge: true }));
      this.fittings = (this.fittings || []).concat(cfit);
      if (Object.keys(this.rbJobs).length && !this.groups['เหล็กเสริม']) { const g = this.groups['เหล็กเสริม'] = new THREE.Group(); g.name = 'เหล็กเสริม'; this.scene.add(g); }
      if (this.groups['เหล็กเสริม']) this.groups['เหล็กเสริม'].visible = false;
      this.bbox = new THREE.Box3(); Object.values(this.groups).forEach(g => this.bbox.expandByObject(g));
      this._applyLooks(); this._applyMep(); this._ground(m); this._gridLines(m);
      this.xray = false; this.hl = new Set(); this.state = null; this.setClip(null);
      this.fit(); if (day) this.setDaylight(day);
      return Object.keys(this.groups);
    }
    _ground(m) {   // พื้นดินที่ระดับ GL + กริดเขียว + เงา
      if (this.groundGrp) this.scene.remove(this.groundGrp);
      const g = this.groundGrp = new THREE.Group(), b = this.bbox; if (b.isEmpty()) return;
      const gl = ((m.levels || []).find(l => l.name === 'GL') || { z: 0 }).z;
      const c = b.getCenter(new THREE.Vector3()), size = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * 3 + 10;
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShadowMaterial({ opacity: this.th.shadow }));
      pl.rotation.x = -Math.PI / 2; pl.position.set(c.x, gl - 0.002, c.z); pl.receiveShadow = true; g.add(pl);
      // v7.0 ผิวดินรอบอาคารที่ระดับ GL (ค่าเริ่ม: ดิน · เปลี่ยนเป็นหญ้า/วัสดุอื่นได้ — กดที่ผิวดิน) · ขอบเขตที่ดิน site.existing.boundary ถ้ามี ไม่มีใช้ระยะรอบอาคาร
      //   โปร่งเล็กน้อยให้ยังเห็นฐานรากใต้ดิน · ไม่มีแถว BOQ (ดินถม/ปลูกหญ้าจากผังบริเวณ ทำทีหลัง)
      this.groundMesh = null;
      if (root.MatLib) {
        const bd = (((m.site || {}).existing || {}).boundary || []).filter(p => Array.isArray(p) && p.length >= 2);
        const lk = (this.looks || {})['@ground'] || root.MatLib.BUILTIN['B-soil'].look;
        const own = !!(this.looks || {})['@ground'], soft = this.th.soft;   // soft = ธีมสว่าง/มืด: ดินจางหายเข้าหาฉากหลัง ไม่เห็นขอบแผ่น
        let gm;
        if (bd.length >= 3) {
          const xs = bd.map(p => p[0]), ys = bd.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), W = Math.max(...xs) - x0 || 1, D = Math.max(...ys) - y0 || 1;
          gm = slabMesh(bd, gl - 0.013, 0.01, lookMat(lk, [W, D]));
          const uv = gm.geometry.attributes.uv, ps = gm.geometry.attributes.position;
          for (let k = 0; k < uv.count; k++) uv.setXY(k, (ps.getX(k) - x0) / W, (ps.getY(k) - y0) / D); uv.needsUpdate = true;
        } else { gm = new THREE.Mesh(new THREE.PlaneGeometry(size, size, soft ? 40 : 1, soft ? 40 : 1), lookMat(lk, [size, size])); if (soft) fadeEdge(gm, size / 2); gm.rotation.x = -Math.PI / 2; gm.position.set(c.x, gl - 0.003, c.z); }
        gm.material.transparent = true; gm.material.opacity = soft && !own ? soft : 0.82; gm.material.depthWrite = false; gm.receiveShadow = true; gm.renderOrder = -1;
        gm.userData = { id: '@ground', group: 'พื้นดิน', info: 'ผิวดินรอบอาคาร (ระดับ GL)' };
        g.add(gm); this.groundMesh = gm; pl.visible = false;   // ผิวดินรับเงาเองแล้ว
      }
      const T = this.th, grid = new THREE.GridHelper(size, Math.round(size), T.grid, T.grid);
      grid.material.transparent = true; grid.material.opacity = T.gridOp[0]; grid.position.set(c.x, gl - 0.001, c.z); g.add(grid); grid.visible = !T.soft;
      const grid2 = new THREE.GridHelper(size, Math.round(size / 5), T.grid, T.grid);
      grid2.material.transparent = true; grid2.material.opacity = T.gridOp[1]; grid2.position.copy(grid.position); g.add(grid2); grid2.visible = !T.soft;
      g.visible = this.groundOn !== false; this.scene.add(g);
      this.scene.fog = new THREE.Fog(T.bg, size * 0.35, size * 0.9);
      const s = b.getSize(new THREE.Vector3()).length();
      this.sun.position.set(c.x + s, c.y + s * 1.4, c.z + s * 0.6); this.sun.target.position.copy(c);
      const cam = this.sun.shadow.camera; cam.left = cam.bottom = -s; cam.right = cam.top = s; cam.near = 0.1; cam.far = s * 4; cam.updateProjectionMatrix();
      if (this.day) { this._daySun(); this._dayGround(); }
    }
    _gridLines(m) {   // เส้นกริดโครงสร้าง (แนว A, B, 1, 2 …) ที่ระดับ GL พร้อมป้ายชื่อที่ปลายเส้น
      if (this.gridGrp) this.scene.remove(this.gridGrp);
      const g = this.gridGrp = new THREE.Group(), gr = m.grids || []; g.visible = this.gridOn !== false;
      if (!gr.length) return;
      const gl = ((m.levels || []).find(l => l.name === 'GL') || { z: 0 }).z + 0.01;
      const xs = gr.filter(a => a.axis === 'X').map(a => a.coord), ys = gr.filter(a => a.axis === 'Y').map(a => a.coord);
      const ext = 1.5, x0 = Math.min(...xs, 0) - ext, x1 = Math.max(...xs, 0) + ext, y0 = Math.min(...ys, 0) - ext, y1 = Math.max(...ys, 0) + ext;
      const mat = new THREE.LineDashedMaterial({ color: new THREE.Color(this.th.gl).getHex(), dashSize: 0.35, gapSize: 0.18, transparent: true, opacity: 0.7, depthTest: true });
      const label = (txt, at) => {
        const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
        c.strokeStyle = this.th.gl; c.lineWidth = 7; c.fillStyle = this.th.glFill; c.beginPath(); c.arc(64, 64, 54, 0, Math.PI * 2); c.fill(); c.stroke();
        c.fillStyle = this.th.gl; c.font = 'bold 64px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 64, 68);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true }));
        sp.scale.set(0.7, 0.7, 1); sp.position.copy(at); sp.renderOrder = 9; g.add(sp);
      };
      gr.forEach(a => {
        const p0 = a.axis === 'X' ? P(a.coord, y0, gl) : P(x0, a.coord, gl), p1 = a.axis === 'X' ? P(a.coord, y1, gl) : P(x1, a.coord, gl);
        const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([p0, p1]), mat); ln.computeLineDistances(); g.add(ln);
        const d = p1.clone().sub(p0).normalize().multiplyScalar(0.45);
        label(a.name, p0.clone().sub(d)); label(a.name, p1.clone().add(d));
      });
      this.scene.add(g); if (this.day) g.visible = false;
    }
    setOverlay(name, on) {
      if (name === 'grid') { this.gridOn = on; if (this.gridGrp) this.gridGrp.visible = on; }
      if (name === 'mark') { this.markOn = on; if (this.markGrp) this.markGrp.visible = on && !this.day; }
      if (name === 'ground') { this.groundOn = on; if (this.groundGrp) this.groundGrp.visible = on; }
    }
    setMarkers(list) {   // จุดปัญหา clash: [{at:[x,y,z], sev}]
      if (this.markGrp) this.scene.remove(this.markGrp);
      const g = this.markGrp = new THREE.Group();
      const col = { error: 0xff3b3b, warn: 0xffb000, info: 0x18ffff };
      (list || []).forEach(c => { if (!c.at) return;
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), new THREE.MeshBasicMaterial({ color: col[c.sev] || 0xffffff, transparent: true, opacity: 0.9, depthTest: false }));
        s.position.copy(P(...c.at)); s.renderOrder = 10; g.add(s); });
      g.visible = this.markOn !== false && !this.day; this.scene.add(g);
    }
    focus(at, dist) {
      const t = P(...at), cur = this.camera.position.clone().sub(this.controls.target).normalize();
      const d = dist || 6; this.controls.target.copy(t); this.camera.position.copy(t.clone().add(cur.multiplyScalar(d))); this._moved();
    }
    _rebar(lines, id) {
      const out = [], host = (this.byId[id] || [])[0], fl = host ? { floor: host.userData.floor } : {};
      if (lines.main.length) out.push(this._add('เหล็กเสริม', tubeMesh(lines.main, lines.dm, COLORS.rebar), id, 'เหล็กยืน/เหล็กล่าง-บน', Object.assign({ rebar: true, noEdge: true }, fl)));
      if (lines.tie.length) out.push(this._add('เหล็กเสริม', tubeMesh(lines.tie, lines.dt, COLORS.stirrup), id, 'เหล็กปลอก', Object.assign({ rebar: true, noEdge: true }, fl)));
      return out;
    }
    /** ชิ้นที่มีเหล็กเสริม (ยังไม่สร้างก็นับ) */
    rebarIds() { return Object.keys(this.rbJobs || {}); }
    hasRebar(id) { return !!(this.rbJobs && this.rbJobs[id]); }
    /** สร้างเหล็กเฉพาะชิ้นใน ids · ชิ้นที่สร้างไว้แต่ไม่อยู่ใน ids ปลดทิ้ง (คืนหน่วยความจำ) · คืนจำนวนชิ้นที่มีเหล็กในฉาก */
    setRebar(ids) {
      const g = this.groups['เหล็กเสริม']; if (!g) return 0;
      const want = ids instanceof Set ? ids : new Set(ids || []);
      Object.keys(this.rbBuilt).forEach(id => { if (want.has(id)) return;
        this.rbBuilt[id].forEach(ms => { g.remove(ms); ms.geometry.dispose(); ms.material.dispose(); }); delete this.rbBuilt[id]; });
      want.forEach(id => { if (this.rbBuilt[id] || !this.rbJobs[id]) return;
        const out = []; this.rbJobs[id].forEach(fn => { const L = fn(); if (L) out.push(...this._rebar(L, id)); });
        out.forEach(ms => this._paint(ms)); this.rbBuilt[id] = out; });
      return Object.keys(this.rbBuilt).length;
    }
    /** ดูทีละชิ้น: ids = ชิ้นที่เลือก (คอนกรีตโปร่งเห็นเหล็กข้างใน) · ชิ้นอื่น mode 'fade' จางลง / 'hide' ซ่อน · null = เลิก */
    setIsolate(ids, mode) { this.iso = ids && ids.length ? { set: new Set(ids), mode: mode || 'fade' } : null; this.repaint(); }
    /** หมุนกล้องเข้าหาชิ้นส่วน (ทิศมองเดิม) */
    frame(ids, minSize) {
      const box = new THREE.Box3(); (ids || []).forEach(id => (this.byId[id] || []).forEach(m => { if (m.userData.bb) box.union(m.userData.bb); }));
      if (box.isEmpty()) return;
      const c = box.getCenter(new THREE.Vector3()), s = Math.max(box.getSize(new THREE.Vector3()).length(), minSize || 1.5);
      const dir = this.camera.position.clone().sub(this.controls.target).normalize();
      const asp = (this.el.clientWidth || 1) / (this.el.clientHeight || 1), k = 1.5 / Math.min(1, asp * 1.4);
      this.controls.target.copy(c); this.camera.position.copy(c.clone().add(dir.multiplyScalar(s * k)));
      this.camera.updateProjectionMatrix(); this._moved();
    }
    /** กรอบชิ้นส่วนในพิกัด .bm.json → {x0,x1,y0,y1,z0,z1} หรือ null */
    bounds(ids) {
      const box = new THREE.Box3(); (ids || []).forEach(id => (this.byId[id] || []).forEach(m => { if (m.userData.bb && !m.userData.rebar) box.union(m.userData.bb); }));
      if (box.isEmpty()) return null;
      return { x0: box.min.x, x1: box.max.x, y0: -box.max.z, y1: -box.min.z, z0: box.min.y, z1: box.max.y };
    }
    meshes() { const out = []; Object.values(this.groups).forEach(g => g.children.forEach(m => out.push(m))); return out; }
    // สีและความโปร่งของแต่ละชิ้น = ค่าเดิม → สถานะ timelapse → เอกซเรย์ → ไฮไลต์
    _paint(m) {
      const u = m.userData, st = (this.state && this.state(u)) || null;
      let color = u.baseColor, op = u.baseOpacity, vis = true, grow = 1;
      if (st) { if (st.visible === false) vis = false; if (st.color !== undefined) color = st.color; if (st.grow !== undefined) grow = st.grow; }
      if (this.tcol && this.tcol[keyOf(u)] !== undefined && !u.rebar && !(st && st.color !== undefined)) color = this.tcol[keyOf(u)];
      if (this.solid && op >= 0.6) op = 1;   // โหมดทึบ: ชิ้นกึ่งโปร่ง (ผนัง พื้น หลังคา งานผิว) เป็นทึบ · กระจก/ฝ้าในอาคารคงโปร่ง
      if (this.xray && CONCRETE.includes(u.group)) op = Math.min(op, 0.18);
      let hot = false;
      if (this.hl.size) { if (this.hl.has(keyOf(u)) && !u.rebar) { color = this.th.hot; op = Math.max(op, 0.95); hot = true; } else if (!u.rebar) op = Math.min(op, 0.18); }
      let isoOn = false;
      if (this.iso && !u.rebar) { if (this.iso.set.has(keyOf(u))) { op = Math.min(op, 0.22); isoOn = true; } else if (this.iso.mode === 'hide') vis = false; else op = Math.min(op, 0.06); }
      if (this.scope && !this.inScope(m)) vis = false;
      m.visible = vis && grow > 0.001;
      m.material.color.setHex(color);
      if (m.material.emissive) m.material.emissive.setHex(hot ? 0x00aa33 : (u.baseEmissive || 0x000000));
      m.material.opacity = op; m.material.transparent = op < 1; m.material.depthWrite = op >= 0.5;
      m.castShadow = op >= 0.5;
      const e = m.userData_edge; if (e) { e.material.opacity = hot || isoOn ? 1 : this.edgeOn === false ? 0 : this.edgeOn ? (op >= 0.5 ? 1 : Math.max(op, 0.5)) * (this.edgeK || 1) : this.solid ? (op >= 0.5 ? 1 : op) : Math.min(0.35, op * 0.5); e.material.color.setHex(hot ? this.th.hotEdge : this.th.edge); }   // edgeOn: true = เส้นชัด · false = ซ่อน · ไม่ตั้ง = ตามโหมดเดิม
      if (u.growFrom) {
        m.scale.z = Math.max(grow, 0.001);
        m.position.copy(u.growFrom.clone().lerp(u.pos0, grow));
      }
      if (this.day) this._dayPaint(m);   // lib/daylight.js
    }
    repaint() { const ms = this.meshes(); ms.forEach(m => this._paint(m)); this._edgeCover(ms); }
    /** ชิ้นที่มีผิวฉาบ/ทาสี/บุผิวปิดอยู่ (ชั้นงานผิวเปิดและผิวนั้นแสดงอยู่) → ซ่อนเส้นขอบชิ้นนั้น · ปิดชั้นงานผิว = เส้นขอบกลับมา */
    _edgeCover(ms) {
      const g = this.groups['งานผิว'], cov = new Set();
      if (g && g.visible) g.children.forEach(m => { if (m.visible && m.userData.covers) m.userData.covers.forEach(id => { cov.add(id); (this.inWall && this.inWall[id] || []).forEach(k => cov.add(k)); }); });
      const plain = !this.hl.size && !this.xray && !this.iso, wallOf = {};
      Object.entries(this.inWall || {}).forEach(([w, ids]) => ids.forEach(id => { wallOf[id] = w; }));
      (ms || this.meshes()).forEach(m => {
        const id = keyOf(m.userData), on = cov.has(id) && !this.hl.has(id), e = m.userData_edge; if (e) e.visible = !on && e.material.opacity > 0.001;
        const c = this.coverColor && (this.coverColor[id] ?? this.coverColor[wallOf[id]]);
        if (on && plain && c !== undefined && !m.userData.rebar && m.visible) m.material.color.setHex(c);   // ผิวปิด: ปลาย/หลังผนัง เสาเอ็น ทับหลัง ใช้สีผิว
      });
    }
    setState(fn) { this.state = fn; this.repaint(); }
    /** โหมดทึบ + เส้นขอบชัด (true) / โหมดโปร่งเดิม (false) */
    /** เส้นขอบ: true = แสดงชัด · false = ซ่อน (เลือกแยกจากโหมดทึบ) */
    setEdges(on) { this.edgeOn = !!on; this.repaint(); }
    setSolid(on) {
      if (this.day) { this.day.save.solid = !!on; return; }   // โหมดแสงตามเวลาทึบเสมอ
      this.solid = !!on;
      if (this.hemi) { this.hemi.color.setHex(on ? 0xffffff : 0xffffff); this.hemi.groundColor.setHex(on ? 0x6f6a60 : 0x55534e); this.hemi.intensity = on ? 0.85 : 0.75; }   // โหมดทึบ: แสงขาวเป็นกลาง สีผิว/วัสดุตรงตามจริง
      this.repaint();
    }
    setXray(on) {
      this.xray = !!on;
      if (on) { this._saved = Object.fromEntries(ARCH.filter(g => this.groups[g]).map(g => [g, this.groups[g].visible])); ARCH.forEach(g => { if (this.groups[g]) this.groups[g].visible = false; }); }
      else if (this._saved) { Object.entries(this._saved).forEach(([g, v]) => { this.groups[g].visible = v; }); this._saved = null; }
      if (this.groups['เหล็กเสริม']) this.groups['เหล็กเสริม'].visible = !!on;
      this.repaint();
    }
    // ขอบเขตการแสดง: ทีละชั้น {kind:'floor', key} (userData.floor กำหนดโดยแอป) หรือแนวกริด {kind:'grid', axis:'X'|'Y', c, tol}
    inScope(m) {
      const sc = this.scope, bb = m.userData.bb; if (!sc || !bb) return true;
      if (sc.kind === 'floor') return m.userData.floor === sc.key;
      const t = sc.tol || 0.3;
      return sc.axis === 'X' ? bb.min.x <= sc.c + t && bb.max.x >= sc.c - t : bb.min.z <= -sc.c + t && bb.max.z >= -sc.c - t;
    }
    scopeCount(sc) { const o = this.scope; this.scope = sc; const n = this.meshes().filter(m => !m.userData.rebar && this.inScope(m)).length; this.scope = o; return n; }
    setScope(sc) {
      this.scope = sc || null; this.repaint();
      if (!sc) return this.fit();
      const box = new THREE.Box3(); this.meshes().forEach(m => { if (!m.userData.rebar && this.inScope(m) && m.userData.bb) box.union(m.userData.bb); });
      if (box.isEmpty()) return;
      const c = box.getCenter(new THREE.Vector3()), s = Math.max(box.getSize(new THREE.Vector3()).length(), 2);
      const asp = (this.el.clientWidth || 1) / (this.el.clientHeight || 1), k = 1.25 / Math.min(1, asp * 1.4);
      let dir;
      if (sc.kind === 'floor') dir = new THREE.Vector3(0.55, 0.95, 0.65);
      else if (sc.axis === 'X') { c.x = sc.c; dir = new THREE.Vector3(1, this.ortho ? 0 : 0.12, 0); }
      else { c.z = -sc.c; dir = new THREE.Vector3(0, this.ortho ? 0 : 0.12, 1); }
      this.controls.target.copy(c);
      this.camera.position.copy(c.clone().add(dir.normalize().multiplyScalar(s * k)));
      this.camera.updateProjectionMatrix(); this._moved();
    }
    setTypeColors(map) { this.tcol = map || null; this.repaint(); }
    setClip(z) { this.setSection(z === null || z === undefined ? null : { axis: 'Z', c: z }); }   // ซ่อนส่วนที่สูงกว่าระดับ z
    /** ตัดดูโมเดล: {axis:'Z'|'X'|'Y', c: พิกัด .bm.json, flip} · Z = แนวระดับ (เหลือส่วนล่าง) · X/Y = แนวตั้ง (เหลือฝั่งค่าน้อย; flip = อีกฝั่ง) */
    setSection(sec) {
      this.section = sec || null; this.clipZ = sec && sec.axis === 'Z' ? sec.c : null;
      if (!sec) { this.renderer.clippingPlanes = []; this.clipPlane = null; return; }
      const f = sec.flip ? -1 : 1, c = +sec.c;
      const pl = sec.axis === 'Z' ? new THREE.Plane(new THREE.Vector3(0, -f, 0), f * c)
        : sec.axis === 'X' ? new THREE.Plane(new THREE.Vector3(-f, 0, 0), f * c)
          : new THREE.Plane(new THREE.Vector3(0, 0, f), f * c);   // แกน Y ของแบบ = -z ของ three
      this.clipPlane = pl; this.renderer.clippingPlanes = [pl];
    }
    /** ช่วงพิกัดของโมเดลตามแกน (พิกัด .bm.json) */
    range(axis) { const b = this.bbox; if (!b || b.isEmpty()) return [0, 1]; return axis === 'Z' ? [b.min.y, b.max.y] : axis === 'X' ? [b.min.x, b.max.x] : [-b.max.z, -b.min.z]; }
    setTheme(name) {
      const th = THEMES[name] || THEMES.terminal;
      if (this.day) { this.day.save.th = th; this.day.save.bg = new THREE.Color(th.bg); return; }   // โหมดแสงตามเวลาใช้สีของตัวเอง
      this.th = th; this.scene.background = new THREE.Color(this.th.bg);
      if (this._m && this.bbox) { this._ground(this._m); this._gridLines(this._m); }
      this.repaint();
    }
    setView(name) {
      if (this.walk) this.setWalk(false);
      this._lastView = name;
      const box = this.bbox && !this.bbox.isEmpty() ? this.bbox : null; if (!box) return;
      const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()).length();
      const d = { iso: [0.7, 0.55, 0.8], iso2: [-0.8, 0.55, -0.7], top: [0, 1.4, 0.001], front: [0, 0.15, 1.3], back: [0, 0.15, -1.3],
        left: [-1.3, 0.15, 0], right: [1.3, 0.15, 0] }[name] || [0.7, 0.55, 0.8];
      if (this.ortho && ['front', 'back', 'left', 'right'].includes(name)) d[1] = 0;   // Parallel: รูปด้านมุมตรง 0°
      const tg = c.clone().add(new THREE.Vector3(0, name === 'top' || this.ortho ? 0 : -s * 0.04, 0));
      this.controls.target.copy(tg);
      const asp = (this.el.clientWidth || 1) / (this.el.clientHeight || 1), k = 1.3 / Math.min(1, asp * 1.4);
      this.camera.position.copy(tg.clone().add(new THREE.Vector3(d[0] * s * k, d[1] * s * k, d[2] * s * k)));
      this.camera.updateProjectionMatrix(); this._moved();
    }
    fit() {
      this._lastView = null;
      const box = new THREE.Box3();
      Object.values(this.groups).forEach(g => box.expandByObject(g));
      if (box.isEmpty()) return;
      const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()).length();
      const tg = c.clone().add(new THREE.Vector3(0, -s * 0.04, 0));
      this.controls.target.copy(tg);
      const asp = (this.el.clientWidth || 1) / (this.el.clientHeight || 1), k = (asp < 1 ? 1.05 : 0.86) / Math.min(1, asp * 1.4);   // จอแคบ (มือถือ) ถอยกล้องออก
      this.camera.position.copy(tg.clone().add(new THREE.Vector3(s * 0.95 * k, s * 0.72 * k, s * 1.08 * k)));
      this.pcam.near = s / 500; this.pcam.far = s * 20; this.pcam.updateProjectionMatrix(); this.ocam.near = -s * 20; this.ocam.far = s * 40; this._moved();
      const dist = this.camera.position.distanceTo(tg);
      if (this.scene.fog) { this.scene.fog.near = dist * 1.1; this.scene.fog.far = dist * 3.2; }
      this.resize();
    }
    /** ประตู-หน้าต่าง (แยกจาก load — v7.4 วาดใหม่เมื่อเปลี่ยนวิธีเปิด/สีจากแคตตาล็อก) */
    _openings(m) {
      // ประตู-หน้าต่าง: วงกบ + บาน/แผงตาม look (A.7.01) · ช่องโล่งไม่มีบาน
      const ot = m.opening_types || {}, wallsById = Object.fromEntries((m.walls || []).map(w => [w.id, w])), LK = this.looks || {};
      const hexc = (c, d) => /^#[0-9a-f]{6}$/i.test(String(c || '')) ? parseInt(String(c).slice(1), 16) : d;
      (m.openings || []).forEach(o => {
        const w = wallsById[o.wall], t = ot[o.type]; if (!w || !t || t.kind === 'opening') return;
        // v7.4 (6d) แคตตาล็อก: วิธีเปิดบาน + สีวงกบ (color) / สีบาน (color2) จากวัสดุที่เลือก · ขนาดช่องคงของโมเดล
        const ov = LK[o.id] || null, st0 = (t.look && t.look.style) || '', st = (ov && ov.style) || st0;
        const FRAME = new THREE.MeshLambertMaterial({ color: hexc(ov && ov.color, 0xe9e7e1), side: THREE.DoubleSide }), GLASS = 0xcfe3ea, LEAF = hexc(ov && ov.color2, 0xd9d6cf);
        const a = w.path[0], b = w.path[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
        const vA = Math.atan2(-uy, -ux) * 180 / Math.PI, lk = st === st0 ? (t.look || {}) : { style: st, frame: (t.look || {}).frame }, z0 = w.bottom + (t.sill || 0), z1 = z0 + t.h, u0 = o.at - t.w / 2, u1 = o.at + t.w / 2;
        const at = (u, z, off) => [a[0] + ux * u - uy * (off || 0), a[1] + uy * u + ux * (off || 0), z];
        const info = `${o.type} ${t.desc || ''} ${t.w}×${t.h} ม.`, add = (ms, op) => this._add('ประตู-หน้าต่าง', ms, o.id, info, op);
        const fd = Math.min(0.10, w.t), fw = lk.frame || 0.05;
        const sill = t.kind !== 'door' && lk.style !== 'slide' ? fw : 0;   // หน้าต่างและช่องลมมีวงกบล่าง (บานเลื่อนวาดรางล่างเอง)
        const frame = (zt) => {   // วงกบ: ซ้าย ขวา บน + ล่าง (ไม่ใช่ประตู)
          if (sill) add(boxBetween(at(u0, z0 + fw / 2), at(u1, z0 + fw / 2), fd, fw, FRAME));
          add(boxBetween(at(u0 + fw / 2, z0), at(u0 + fw / 2, zt), fd, fw, FRAME, vA)); add(boxBetween(at(u1 - fw / 2, z0), at(u1 - fw / 2, zt), fd, fw, FRAME, vA));
          add(boxBetween(at(u0, zt - fw / 2), at(u1, zt - fw / 2), fd, fw, FRAME));
        };
        if (lk.style === 'swing') {
          frame(z1);
          const [lw, lh] = lk.leaf || [t.w - 2 * fw, t.h - fw - sill], lz = z1 - fw - lh / 2;
          add(boxBetween(at(o.at - lw / 2, lz), at(o.at + lw / 2, lz), 0.035, lh, new THREE.MeshLambertMaterial({ color: LEAF, side: THREE.DoubleSide })));
          const HM = new THREE.MeshLambertMaterial({ color: 0xb8c0c8 }), hu = lk.handle_at === 'start' ? o.at - lw / 2 + 0.07 : o.at + lw / 2 - 0.07, hz = z0 + (lk.handle_z || 1.0);
          [1, -1].forEach(sg => {   // มือจับก้านโยกสองด้านบาน: ฐาน + ก้าน
            add(boxBetween(at(hu, hz - 0.06, sg * 0.03), at(hu, hz + 0.06, sg * 0.03), 0.012, 0.035, HM, vA));
            add(boxBetween(at(hu, hz, sg * 0.05), at(hu + (hu > o.at ? -0.12 : 0.12), hz, sg * 0.05), 0.018, 0.018, HM));
          });
        } else if (lk.style === 'slide_hung') {
          // บานเลื่อนรางแขวน: รางยาวตามแบบติดผิวผนังด้านนอก (ฝั่งไกลจากกลางอาคาร) · บานปิดช่อง แบ่งช่องกระจกตาม panes
          const nx = -uy, ny = ux, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, cx = (m.grids || []).filter(g => g.axis === 'X').map(g => g.coord), cy = (m.grids || []).filter(g => g.axis === 'Y').map(g => g.coord);
          const ctr = [(Math.min(...cx) + Math.max(...cx)) / 2, (Math.min(...cy) + Math.max(...cy)) / 2], out = ((mx - ctr[0]) * nx + (my - ctr[1]) * ny) > 0 ? 1 : -1;
          const off = out * (w.t / 2 + 0.04), [pw, ph] = lk.panel || [t.w, t.h], tr = lk.track || pw * 2;
          add(boxBetween(at(u1 - tr, z0 + ph + 0.05, off), at(u1, z0 + ph + 0.05, off), 0.05, 0.10, FRAME));
          let zz = z0; const panes = lk.panes || [ph];
          panes.forEach((hp, k) => {
            const hpx = hp * ph / panes.reduce((s, v) => s + v, 0), zc = zz + hpx / 2;
            add(boxBetween(at(o.at - pw / 2, zc, off), at(o.at + pw / 2, zc, off), 0.02, hpx - 0.04, new THREE.MeshLambertMaterial({ color: k === panes.length - 1 ? (ov && ov.color2 ? LEAF : 0xf2f2f2) : GLASS, transparent: true, opacity: k === panes.length - 1 ? 1 : 0.65, side: THREE.DoubleSide })));
            add(boxBetween(at(o.at - pw / 2, zz + 0.02, off), at(o.at + pw / 2, zz + 0.02, off), 0.04, 0.04, FRAME)); zz += hpx;
          });
          add(boxBetween(at(o.at - pw / 2, zz - 0.02, off), at(o.at + pw / 2, zz - 0.02, off), 0.04, 0.04, FRAME));
          [o.at - pw / 2 + 0.02, o.at + pw / 2 - 0.02].forEach(u => add(boxBetween(at(u, z0, off), at(u, z0 + ph, off), 0.04, 0.04, FRAME, vA)));
          const hu = lk.handle_at === 'start' ? o.at - pw / 2 + 0.08 : o.at + pw / 2 - 0.08, HM = new THREE.MeshLambertMaterial({ color: 0xb8c0c8 });   // มือจับบานเลื่อน (ก้านตั้ง) สองด้านบาน
          [1, -1].forEach(sg => add(boxBetween(at(hu, z0 + 0.85, off + sg * 0.035), at(hu, z0 + 1.15, off + sg * 0.035), 0.02, 0.02, HM, vA)));
        } else if (lk.style === 'swing2') {   // v7.4 บานเปิดคู่ (แคตตาล็อก)
          frame(z1);
          const lw = (t.w - 2 * fw) / 2 - 0.003, lh = t.h - fw - (sill || Math.min(0.02, t.h * 0.01)), lz = z1 - fw - lh / 2, LM = new THREE.MeshLambertMaterial({ color: LEAF, side: THREE.DoubleSide }), HM = new THREE.MeshLambertMaterial({ color: 0xb8c0c8 });
          [-1, 1].forEach(sg => { const c = o.at + sg * (lw / 2 + 0.003); add(boxBetween(at(c - lw / 2, lz), at(c + lw / 2, lz), 0.035, lh, LM));
            add(boxBetween(at(o.at + sg * 0.06, z0 + 1.0, 0.04), at(o.at + sg * 0.06, z0 + 1.0, -0.04), 0.02, 0.02, HM)); });
        } else if (lk.style === 'slide') {   // v7.4 บานเลื่อนในวงกบ 2 บาน (แคตตาล็อก)
          frame(z1); add(boxBetween(at(u0, z0 + fw / 2), at(u1, z0 + fw / 2), fd, fw, FRAME));
          const pw = (t.w - 2 * fw) / 2 + 0.03, ph = t.h - 2 * fw, zc = (z0 + z1) / 2, glassy = t.kind !== 'door' || !(ov && ov.color2);
          [[-1, 0.015], [1, -0.015]].forEach(([sg, off]) => { const c = o.at + sg * (pw / 2 - 0.015);
            add(boxBetween(at(c - pw / 2, zc, off), at(c + pw / 2, zc, off), 0.02, ph, new THREE.MeshLambertMaterial({ color: glassy ? GLASS : LEAF, transparent: glassy, opacity: glassy ? 0.55 : 1, side: THREE.DoubleSide })));
            [c - pw / 2 + 0.02, c + pw / 2 - 0.02].forEach(u => add(boxBetween(at(u, z0 + fw, off), at(u, z1 - fw, off), 0.03, 0.04, FRAME, vA))); });
        } else if (lk.style === 'vent_block' || lk.style === 'glass_block') {
          const c = lk.cell || 0.2, web = 0.02, wm = this._mat('wall', 0.95);
          if (lk.style === 'glass_block') add(boxBetween(at(u0, (z0 + z1) / 2), at(u1, (z0 + z1) / 2), w.t * 0.8, t.h, new THREE.MeshLambertMaterial({ color: 0x9fd8e6, transparent: true, opacity: 0.55, side: THREE.DoubleSide })), { noEdge: true });
          for (let u = u0; u <= u1 + 1e-6; u += c) add(boxBetween(at(Math.min(u, u1), z0), at(Math.min(u, u1), z1), w.t, web, wm, vA), { noEdge: true });
          for (let z = z0; z <= z1 + 1e-6; z += c) add(boxBetween(at(u0, Math.min(z, z1)), at(u1, Math.min(z, z1)), w.t, web, wm), { noEdge: true });
        } else {   // ทั่วไป: วงกบ + แผงกระจก
          frame(z1);
          add(boxBetween(at(u0 + fw, (z0 + sill + z1 - fw) / 2), at(u1 - fw, (z0 + sill + z1 - fw) / 2), 0.01, t.h - fw - sill, new THREE.MeshLambertMaterial({ color: ov && ov.color2 ? LEAF : GLASS, transparent: true, opacity: 0.55, side: THREE.DoubleSide })));
        }
      });
    }
    setVisible(group, v) { if (this.groups[group]) { this.groups[group].visible = v; if (group === 'งานผิว') this.repaint(); } }
    highlight(ids) { this.hl = new Set(ids || []); this.repaint(); }
    /** v7.0 คลังวัสดุ: looks = { id งานผิว | '@ground': ลายวัสดุ (MatLib look) } — เปลี่ยนวัสดุชิ้นงานผิวในที่ ไม่ต้องโหลดโมเดลใหม่ · ไม่ส่ง = กลับตามแบบ
     *  v7.4 (6d): id ประตู-หน้าต่าง/สุขภัณฑ์/อุปกรณ์/จุดไฟฟ้า → { color, color2, style } (วิธีเปิดบาน = วาดประตู-หน้าต่างใหม่)
     *  v7.5: id ชิ้นเหล็ก | '<หลังคา>@frame' → { color, steel: true } (ทาสีเหล็ก) */
    /** v7.6 (6e) สีท่อ/ท่อร้อยสายตามชนิดที่เลือกทั้งระบบ: { cw|soil|waste|vent: สี, conduit: สี } — ไม่ใส่ = สีตามระบบเดิม */
    setMepLooks(L) { this.mepLooks = Object.assign({}, L || {}); this._applyMep(); this.repaint(); }
    _applyMep() {
      const L = this.mepLooks || {}, m = this._m || {}, pl = ((m.mep || {}).plumbing) || {}, el = ((m.mep || {}).electrical) || {};
      const sys = {}; (pl.pipes || []).forEach(p => { sys[p.id] = p.system; }); (this.fittings || []).forEach(f => { sys[f.id] = f.system; });
      (((m.quantities || {}).routes) || []).forEach(r => { if (r.kind === 'pipe') sys[r.id] = r.system; });
      const box = new Set((el.boxes || []).map(b => b.id));
      [['ท่อประปา', u => L[sys[u.id]]], ['ท่อระบายน้ำ', u => L[sys[u.id]]], ['ท่อร้อยสาย', u => box.has(u.id) ? undefined : L.conduit]].forEach(([gn, f]) =>
        (this.groups[gn] ? this.groups[gn].children : []).forEach(ms => {
          const u = ms.userData, c = f(u);
          if (c === undefined || c === null) { if (u.mepMat0) { ms.material = u.mepMat0; u.baseColor = u.mepBase0; delete u.mepMat0; } return; }
          if (!u.mepMat0) { u.mepMat0 = ms.material; u.mepBase0 = u.baseColor; }
          const nm = u.mepMat0.clone(); nm.color.setHex(c); ms.material = nm; u.baseColor = c;
        }));
    }
    setLooks(looks) {
      const g0 = JSON.stringify((this.looks || {})['@ground'] || null), o0 = this._opSig(), x0 = this._fxSig();
      this.looks = Object.assign({}, looks || {});
      if (this._m && this._fxSig() !== x0) this._regroup('สุขภัณฑ์', () => this._fixtures(this._m.mep.plumbing));
      this._applyLooks();
      if (this._m && this.bbox && JSON.stringify(this.looks['@ground'] || null) !== g0) this._ground(this._m);
      if (this._m && this._opSig() !== o0) {   // v7.4 (6d): ประตู-หน้าต่างที่เปลี่ยนวิธีเปิด/สี → วาดกลุ่มนี้ใหม่
        this._regroup('ประตู-หน้าต่าง', () => this._openings(this._m));
      }
      this.repaint();
    }
    /** สุขภัณฑ์ (แยกออกมาให้วาดใหม่ได้เมื่อเปลี่ยนรูปทรงจากคลังวัสดุ) */
    _fixtures(pl) {
      const PORC = () => new THREE.MeshLambertMaterial({ color: 0xf6f6f2, side: THREE.DoubleSide }), STEEL = () => new THREE.MeshLambertMaterial({ color: 0xb6bec6, side: THREE.DoubleSide });
      const fts = pl.fixture_types || {};
      // สุขภัณฑ์ทรงง่ายตามขนาดจริงโดยประมาณ: จุดอ้างอิง = ผิวผนังด้านหลัง (rot = ทิศหันหน้า) · z = พื้น (โถ/FD) หรือขอบบน (อ่าง/เคาน์เตอร์)
      const deckTap = (f, t) => t.kind === 'faucet' && t.mount !== 'wall' && f.rot === undefined;
      const cts = ((this._m || {}).finishes || []).filter(c => c.kind === 'counter' && c.z !== undefined).map(c => ({ z: c.z, polys: c.polygon ? [c.polygon] : (c.rects || []).map(([a, b, u, v]) => [[a, b], [u, b], [u, v], [a, v]]) }));
      const inPoly = (q, x, y) => { let r = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < (q[j][0] - q[i][0]) * (y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) r = !r; return r; };
      const shift = (f, t) => {   // อ่างวางเคาน์เตอร์ตื้น → เลื่อนเข้าหาผนังให้อยู่ในเคาน์เตอร์
        const FM = root.FixMesh; if (!FM || t.kind !== 'lavatory' || t.mount !== 'counter') return 0;
        const at = d => loc(f.xyz[0], f.xyz[1], f.rot || 0, d, 0);
        const q = cts.filter(c => Math.abs(c.z - f.xyz[2]) < 0.05).flatMap(c => c.polys).find(p => inPoly(p, ...at(0.25))); if (!q) return 0;
        let d = 0.25; while (d < 1.2 && inPoly(q, ...at(d + 0.005))) d += 0.005;
        return FM.counterShift(FM.shapeOf('lavatory', 'counter', (this.looks || {})[f.id]), d);
      };
      const fixtureParts = (f, t) => {
        const [x, y, z] = f.xyz, r = f.rot, k = t.kind, L = (fo, so) => loc(x, y, r, fo, so), out = [];
        if (k === 'wc') {
          if (f.supply_z !== undefined) { const w0 = L(0, 0), v = L(0.05, 0), tk = L(0.09, 0);   // สต๊อปวาล์วที่ผนัง + สายอ่อนขึ้นหม้อน้ำ
            out.push(tubeMesh([[[w0[0], w0[1], f.supply_z], [v[0], v[1], f.supply_z]]], 16, 0xb6bec6)); out.push(ocyl(v[0], v[1], f.supply_z - 0.02, f.supply_z + 0.03, 0.016, 0.016, r, STEEL(), 10));
            out.push(tubeMesh([[[v[0], v[1], f.supply_z + 0.03], [tk[0], tk[1], z + 0.38]]], 9, 0xd8dde2)); }
        } else if (k === 'urinal') {   // ฟลัชวาล์ว: ท่อออกจากผนังที่ระดับหัววาล์ว (+1.20) → ตัววาล์ว → ลงเข้าหลังโถ · ท่อน้ำทิ้งโครเมียมจากใต้โถลงพื้น
          const [cx, cy] = L(0.10, 0);
          const w0 = L(0, 0), v = L(0.07, 0), h = L(0.07, 0.07);
          out.push(tubeMesh([[[w0[0], w0[1], z + 1.20], [v[0], v[1], z + 1.20]], [[v[0], v[1], z + 1.20], [v[0], v[1], z + 0.99]]], 22, 0xb6bec6));
          out.push(ocyl(v[0], v[1], z + 1.13, z + 1.25, 0.028, 0.028, r, STEEL(), 12));
          out.push(tubeMesh([[[v[0], v[1], z + 1.22], [h[0], h[1], z + 1.22]]], 12, 0xb6bec6));
          if (f.trap_z !== undefined) { const w1 = L(0, 0); out.push(tubeMesh([[[cx, cy, z + 0.55], [cx, cy, f.trap_z]], [[cx, cy, f.trap_z], [w1[0], w1[1], f.trap_z]]], 32, 0xb6bec6)); }   // ท่อน้ำทิ้งหักเข้าผนัง
          else out.push(tubeMesh([[[cx, cy, z + 0.55], [cx, cy, z]]], 32, 0xb6bec6));
        } else if (k === 'lavatory') {   // supply_z = ระดับสต๊อปวาล์วที่ผนัง → วาล์ว + สายอ่อนขึ้นก๊อก · อ่างแขวน: พีแทรป (P-trap) เข้าท่อน้ำทิ้งในผนัง
          const cn = t.mount === 'counter';
          if (f.supply_z !== undefined) { const w0 = L(0, 0), v = L(0.05, 0), fc = L(cn ? 0.18 + shift(f, t) : 0.07, 0.03);
            out.push(tubeMesh([[[w0[0], w0[1], f.supply_z], [v[0], v[1], f.supply_z]]], 16, 0xb6bec6)); out.push(ocyl(v[0], v[1], f.supply_z - 0.02, f.supply_z + 0.03, 0.016, 0.016, r, STEEL(), 10));
            out.push(tubeMesh([[[v[0], v[1], f.supply_z + 0.03], [fc[0], fc[1], (cn ? z : z - 0.02)]]], 9, 0xd8dde2)); }
          if (!cn) { const b = L(0.22, 0), tr = L(0.22, 0), w1 = L(0, 0); const zt = f.trap_z !== undefined ? f.trap_z : z - 0.30;
            out.push(tubeMesh([[[b[0], b[1], z - 0.18], [tr[0], tr[1], zt - 0.06]], [[tr[0], tr[1], zt - 0.06], [L(0.15, 0)[0], L(0.15, 0)[1], zt - 0.06]], [[L(0.15, 0)[0], L(0.15, 0)[1], zt - 0.06], [L(0.15, 0)[0], L(0.15, 0)[1], zt]], [[L(0.15, 0)[0], L(0.15, 0)[1], zt], [w1[0], w1[1], zt]]], 32, 0xb6bec6)); }
        } else if (deckTap(f, t)) {   // ก๊อกบนอ่าง: รูปทรงใน fixmesh
        } else if (k === 'faucet') {   // ก๊อกติดผนัง: ตัวก๊อกยื่นจากผนัง + ปากก๊อกงอลง + มือหมุน
          const w0 = L(0, 0), a = L(0.07, 0), b = L(0.11, 0);
          out.push(tubeMesh([[[w0[0], w0[1], z], [a[0], a[1], z]]], 26, 0xb6bec6)); out.push(tubeMesh([[[a[0], a[1], z], [b[0], b[1], z - 0.02]], [[b[0], b[1], z - 0.02], [b[0], b[1], z - 0.06]]], 16, 0xb6bec6));
          out.push(ocyl(a[0], a[1], z + 0.012, z + 0.045, 0.009, 0.009, r, STEEL(), 10)); out.push(ocyl(a[0], a[1], z + 0.045, z + 0.058, 0.032, 0.032, r, STEEL(), 16));
        } else if (k === 'spray') {   // สายชำระ: สต๊อปวาล์วที่ผนัง (z) → สายอ่อน → หัวฉีดแขวนที่ขอแขวน (hook_z · ไม่ใส่ = z + 0.30)
          const hz = f.hook_z !== undefined ? f.hook_z : z + 0.30, w0 = L(0, 0), v = L(0.05, 0), hk = L(0.03, 0.12), sag = L(0.07, 0.06);
          out.push(tubeMesh([[[w0[0], w0[1], z], [v[0], v[1], z]]], 16, 0xb6bec6)); out.push(ocyl(v[0], v[1], z - 0.02, z + 0.03, 0.016, 0.016, r, STEEL(), 10));
          out.push(tubeMesh([[[v[0], v[1], z - 0.02], [sag[0], sag[1], z - 0.10]], [[sag[0], sag[1], z - 0.10], [hk[0], hk[1], hz - 0.04]]], 10, 0xd8dde2));
          out.push(tubeMesh([[[hk[0], hk[1], hz - 0.04], [hk[0], hk[1], hz + 0.07]]], 22, 0xb6bec6)); out.push(tubeMesh([[[L(0, 0.12)[0], L(0, 0.12)[1], hz], [hk[0], hk[1], hz]]], 12, 0xb6bec6));
        } else if (k === 'floor_drain') {
        } else out.push(obox(x, y, z + 0.1, 0.2, 0.2, 0.2, r, PORC()));
        return out;
      };
      const FX = root.FixMesh, MATS = { porc: PORC, steel: STEEL, pvc: () => new THREE.MeshLambertMaterial({ color: 0xdfe3e6, side: THREE.DoubleSide }), dark: () => new THREE.MeshLambertMaterial({ color: 0x3a4046, side: THREE.DoubleSide }) };
      // รูปทรงจาก lib/fixmesh.js วางที่จุดอ้างอิง · ก๊อกบนอ่าง = ยึดแท่นก๊อกของอ่างที่ใกล้ที่สุด (หันทางเดียวกับอ่าง)
      const shaped = (f, t) => {
        const nm = FX && FX.shapeOf(t.kind, t.mount, (this.looks || {})[f.id]); if (!nm || (t.kind === 'faucet' && !deckTap(f, t))) return;
        let [x, y, z] = f.xyz, r = f.rot || 0;
        if (t.kind === 'faucet') {
          let best = null, bd = 0.35;
          (pl.fixtures || []).forEach(q => { const qt = fts[q.type] || { kind: q.type }; if (qt.kind !== 'lavatory') return; const d = Math.hypot(q.xyz[0] - x, q.xyz[1] - y); if (d < bd) { bd = d; best = [q, qt]; } });
          if (best) { const [q, qt] = best, dk = FX.SHAPES[FX.shapeOf('lavatory', qt.mount, (this.looks || {})[q.id])].deck; r = q.rot || 0; [x, y] = loc(q.xyz[0], q.xyz[1], r, dk[0] + shift(q, qt), 0); z = q.xyz[2] + dk[1]; }
        }
        const sh = shift(f, t); if (sh) [x, y] = loc(x, y, r, sh, 0);
        FX.SHAPES[nm].parts().forEach(p => {
          const ms = new THREE.Mesh(p.geo, MATS[p.mat]()); ms.position.copy(P(x, y, z)); ms.rotation.y = r * Math.PI / 180;
          this._add('สุขภัณฑ์', ms, f.id || null, `${f.type} ${t.desc || t.kind}`, { noEdge: true });
          if (this.edges === false || !p.rings.length) return;
          const v = []; p.rings.forEach(q => q.forEach((a, i) => { if (p.open && i === q.length - 1) return; v.push(...FX.V(a), ...FX.V(q[(i + 1) % q.length])); }));
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
          const e = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: this.th.edge, transparent: true, opacity: 0.35 })); e.raycast = () => {}; ms.add(e); ms.userData_edge = e;
        });
      };
      (pl.fixtures || []).forEach(f => {
        const t = fts[f.type] || { kind: f.type };
        shaped(f, t);
        fixtureParts(f, t).forEach(ms => this._add('สุขภัณฑ์', ms, f.id || null, `${f.type} ${t.desc || t.kind}`));
      });
    }
    /** วาดกลุ่มเดียวใหม่ คงการแสดง/ซ่อนเดิม */
    _regroup(gn, fn) {
      const g = this.groups[gn], vis = g ? g.visible : true;
      if (g) g.children.slice().forEach(ms => { const id = keyOf(ms.userData); if (id && this.byId[id]) { this.byId[id] = this.byId[id].filter(x => x !== ms); if (!this.byId[id].length) delete this.byId[id]; } g.remove(ms); });
      fn(); if (this.groups[gn]) this.groups[gn].visible = vis;
    }
    _fxSig() { const L = this.looks || {}; return JSON.stringify(((((this._m || {}).mep || {}).plumbing || {}).fixtures || []).map(f => (L[f.id] && L[f.id].shape) || '')); }
    _opSig() { const L = this.looks || {}; return JSON.stringify(((this._m && this._m.openings) || []).map(o => L[o.id] ? [o.id, L[o.id].style || '', L[o.id].color || '', L[o.id].color2 || ''] : null).filter(Boolean)); }
    _applyLooks() {
      if (!root.MatLib) return;
      const L = this.looks || {};
      ['งานผิว', 'ฝ้า', 'เคาน์เตอร์-อุปกรณ์'].forEach(gn => (this.groups[gn] ? this.groups[gn].children : []).forEach(ms => {
        const u = ms.userData, src = u.mat0 || ms.material; if (!src || !src.userData || !('fdim' in src.userData)) return;
        const lk = L[u.id];
        if (!lk) { if (u.mat0) { ms.material = u.mat0; u.baseColor = u.base0; delete u.mat0; } return; }
        if (!u.mat0) { u.mat0 = ms.material; u.base0 = u.baseColor; }
        const nm = lookMat(lk, ms.geometry.attributes.uv ? src.userData.fdim : null);
        if (src.emissive && nm.emissive) nm.emissive.copy(src.emissive);
        nm.userData.fdim = src.userData.fdim; ms.material = nm; u.baseColor = nm.color.getHex();
      }));
      // v7.4 (6d) สุขภัณฑ์/อุปกรณ์/โคม/สวิตช์: เปลี่ยนสีตัว (ชิ้นส่วนสีหลัก = สีที่กินปริมาตรมากที่สุดของชิ้นนั้น) — คงรูปทรง/ส่วนโลหะ
      const body = {};
      ['สุขภัณฑ์', 'อุปกรณ์สุขาภิบาล', 'ดวงโคม', 'สวิตช์-เต้ารับ'].forEach(gn => (this.groups[gn] ? this.groups[gn].children : []).forEach(ms => {
        const u = ms.userData; if (!u.id) return;
        const c = u.mat0 ? u.base0 : u.baseColor, bb = u.bb, v = bb ? Math.max(1e-9, (bb.max.x - bb.min.x) * (bb.max.y - bb.min.y) * (bb.max.z - bb.min.z)) : 1e-9;
        const b = body[u.id] = body[u.id] || { ms: [], vol: {} }; b.ms.push(ms); b.vol[c] = (b.vol[c] || 0) + v;
      }));
      Object.entries(body).forEach(([id, b]) => {
        const lk = L[id], main = +Object.entries(b.vol).sort((x, y) => y[1] - x[1])[0][0];
        b.ms.forEach(ms => { const u = ms.userData;
          if (!lk || !lk.color || (u.mat0 ? u.base0 : u.baseColor) !== main) { if (u.mat0) { ms.material = u.mat0; u.baseColor = u.base0; delete u.mat0; } return; }
          if (!u.mat0) { u.mat0 = ms.material; u.base0 = u.baseColor; }
          const nm = u.mat0.clone(); nm.color.set(lk.color); ms.material = nm; u.baseColor = nm.color.getHex(); });
      });
      // v7.5 ทาสีเหล็กรูปพรรณ: เปลี่ยนสีชิ้นเหล็ก (id ชิ้น) · แป/จันทันตามข้อกำหนดหลังคา R = '<R>-…' ใช้ L['<R>@frame']
      const fr = Object.keys(L).filter(k => /@frame$/.test(k) && L[k] && L[k].steel).map(k => [k.slice(0, -6) + '-', L[k]]);
      ['เหล็กรูปพรรณ', 'เสา', 'คาน', 'เสาเอ็น-ทับหลัง'].forEach(gn => (this.groups[gn] ? this.groups[gn].children : []).forEach(ms => {
        const u = ms.userData; if (!u.id) return;
        let lk = L[u.id] && L[u.id].steel ? L[u.id] : null;
        if (!lk && gn === 'เหล็กรูปพรรณ') { const f = fr.find(([p]) => String(u.id).startsWith(p)); if (f) lk = f[1]; }
        if (!lk || !lk.color) { if (u.mat0) { ms.material = u.mat0; u.baseColor = u.base0; delete u.mat0; } return; }
        if (!u.mat0) { u.mat0 = ms.material; u.base0 = u.baseColor; }
        const nm = u.mat0.clone(); nm.color.set(lk.color); ms.material = nm; u.baseColor = nm.color.getHex();
      }));
      // v7.2 แผ่นมุงหลังคา (6c): เปลี่ยนสีอย่างเดียว — คงลอน/ความโปร่งของวัสดุเดิม
      ['หลังคา', 'ครอบหลังคา', 'เชิงชาย-ปั้นลม'].flatMap(g => (this.groups[g] ? this.groups[g].children : [])).forEach(ms => { if (ms.userData.look) return;
        const u = ms.userData, lk = L[u.id];
        if (!lk) { if (u.mat0) { ms.material = u.mat0; u.baseColor = u.base0; delete u.mat0; } return; }
        if (!u.mat0) { u.mat0 = ms.material; u.base0 = u.baseColor; }
        const nm = u.mat0.clone(); nm.color.set(root.MatLib.lookOf(lk).color); ms.material = nm; u.baseColor = nm.color.getHex();
      });
    }
    _click(e) {
      if (this.walk && this._walkTap(e)) return;
      const r = this.renderer.domElement.getBoundingClientRect();
      const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.ray.setFromCamera(v, this.camera);
      const pk = this._housePick ? this._housePick() : null, objs = []; Object.values(this.groups).forEach(g => (g.visible || pk) && g.children.forEach(m => { if (m.visible && !m.userData.rebar && (g.visible || pk.also(m))) objs.push(m); }));
      const z = this.clipZ;
      const touch = e.pointerType === 'touch'; this.ray.params.Line.threshold = touch ? 0.15 : 0.06;
      const cp = this.clipPlane, hits = this.ray.intersectObjects(objs).filter(h => !cp || cp.distanceToPoint(h.point) >= -1e-6);
      let hit = (pk && hits.find(h => pk.first(h.object))) || hits[0];   // แนวที่ฉายทับอยู่ ให้แตะได้ก่อนผนัง
      if (!hit && this.groundMesh && this.groundGrp && this.groundGrp.visible) hit = this.ray.intersectObject(this.groundMesh)[0];   // ผิวดิน (ไม่อยู่ในชั้นข้อมูล)
      this.onPick(hit ? hit.object.userData : null, hit ? [hit.point.x, -hit.point.z, hit.point.y] : null);   // จุดที่คลิก (X, Y, Z ของ .bm.json)
    }
  }
  root.BmViewer = { Viewer, roofPlanes, rebarLines, retainGeo, retainBars, pipeFittings, conduitFittings, CONCRETE, ARCH, CATS, LABEL, dupIds };
})(typeof self !== 'undefined' ? self : this);

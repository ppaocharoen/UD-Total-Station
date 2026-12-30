/* UD Clash — ตรวจชิ้นส่วนชนกัน / ระยะไม่พอ / ความต่อเนื่องของโครงสร้าง จาก .bm.json
 * ใช้ได้ทั้งเบราว์เซอร์ (window.BmClash) และ Node
 *
 * BmClash.check(model, opts) → [{ key, code, sev: 'error'|'warn'|'info', title, detail, ids, at:[x,y,z], estimated }]
 * opts: { buildingType: 'residential'|'public', lintelMin: 0.10, tankSize: [1.2, 1.2, 1.6], tankClear: 0.30 }
 *
 * กลุ่ม ก ชนจริง  A1 ท่อ/ท่อร้อยสายลอดเสา คาน ฐานราก · A2 ถังบำบัด/อุปกรณ์ชนฐานราก · A6 ท่อฝังพื้นโผล่พ้นพื้นสำเร็จ · A3 ฐานรากซ้อน · A4 ช่องเปิดทับเสา · A5 บันไดชนคาน/เสา
 *                 A7 อุปกรณ์ติดผนัง (ตู้ดับเพลิง ตู้ไฟ สวิตช์ แอร์ สุขภัณฑ์ กระจกเงา ป้าย ราวจับ) ทับหน้าต่าง ประตู ช่องเปิด
 * กลุ่ม ข ระยะ    B1 ช่องเปิดสูงเกินท้องคาน/ไม่มีที่ใส่ทับหลัง · B2 ท้องคานต่ำกว่าฝ้า · B3 ระยะดิ่งห้อง (กฎ 55 ข้อ 22)
 *                 B4 บันได + ชานพัก + กว้าง 1.50 ม. เมื่อชั้นเหนือ > 300 ตร.ม. (กฎ 55 ข้อ 23/24) · B5 ห้องนอน (ข้อ 20)
 *                 B6 ทางเดินในอาคาร (ข้อ 21) · B7 ระยะถึงบันได ≤ 40 ม. (ข้อ 25)
 * lawTable() ตารางกฎหมายรายข้อ สรุปจากผล check() (ผ่าน/ไม่ผ่าน/ข้อสังเกต/ไม่บังคับ/ตรวจในแบบ)
 * กลุ่ม ง ผู้พิการ  D0 รายการตรวจในแบบ · D1 ต้องมีห้องส้วมผู้พิการ · D2 ห้องส้วมผู้พิการ (วงหมุน ประตู ระดับพื้น ราว) · D3 ทางลาด
 *                 D4 อาคาร ≥ 2 ชั้นต้องมีลิฟต์/ทางลาด · D5 บันได (กฎกระทรวงสิ่งอำนวยความสะดวกฯ 2548 แก้ไขฉบับที่ 2 พ.ศ. 2564)
 * กลุ่ม ค ต่อเนื่อง C1 เสาไม่มีที่รองรับ · C2 ปลายคานไม่มีที่รองรับ · C3 ผนังไม่มีคาน/พื้นรับ · C4 ปลายเหล็กรูปพรรณลอย
 * แนวท่อ/สายที่ระบบประมาณให้ (quantities.routes) ตรวจด้วย แต่ขึ้นเป็นระดับ info เสมอ
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BmClash = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const EPS = 1e-6;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const norm = a => { const l = len(a) || 1; return mul(a, 1 / l); };
  const r2 = x => Math.round(x * 100) / 100;
  const f2 = x => (+x).toFixed(2);

  // ------------------------------------------------------------ รูปทรง (กล่องหมุนได้ OBB)
  function obb(c, axes, half) { return { c, ax: axes, h: half }; }
  function aabb(min, max) { return obb(mul(add(min, max), 0.5), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], mul(sub(max, min), 0.5)); }
  function sectionSize(s) {
    if (!s) return null;
    if (s.b && s.h) return [s.b, s.h];
    if (s.d) return [s.d, s.d];
    const n = (String(s.name || '').match(/[\d.]+/g) || []).map(v => +v / 1000);
    if (n.length >= 2) return [n[1], n[0]];          // C100x50… → กว้าง 0.05 ลึก 0.10
    return [0.05, 0.1];
  }
  function memberBox(x, nodes, secs) {
    const a = nodes[x.i], b = nodes[x.j], s = secs[x.section]; if (!a || !b) return null;
    const pa = [a.x, a.y, a.z], pb = [b.x, b.y, b.z], d = sub(pb, pa), L = len(d); if (L < EPS) return null;
    const [bw, bh] = sectionSize(s), u = mul(d, 1 / L);
    const steel = s && (s.kind === 'steel' || s.kind === 'cold_formed');
    let v, w, c = mul(add(pa, pb), 0.5);
    if (Math.abs(u[2]) > 0.99) { v = [1, 0, 0]; w = [0, 1, 0]; }
    else { v = norm(cross([0, 0, 1], u)); w = cross(u, v); if (!steel && (x.type === 'beam' || x.type === 'tie_beam' || x.type === 'lintel')) c = add(c, [0, 0, -bh / 2]); }
    return obb(c, [u, v, w], [L / 2, bw / 2, bh / 2]);
  }
  // ช่วง t ที่ส่วนของเส้น p→q (รัศมี r) อยู่ในกล่อง; คืนความยาวที่ทะลุ (ม.)
  function segInBox(p, q, B, r) {
    const d = sub(q, p), L = len(d); if (L < EPS) return 0;
    let t0 = 0, t1 = 1;
    for (let k = 0; k < 3; k++) {
      const e = B.ax[k], o = dot(sub(p, B.c), e), dd = dot(d, e), h = B.h[k] + r;
      if (Math.abs(dd) < EPS) { if (Math.abs(o) > h) return 0; continue; }
      let a = (-h - o) / dd, b = (h - o) / dd; if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return 0;
    }
    return (t1 - t0) * L;
  }
  // SAT: ระยะซ้อนน้อยสุดของกล่อง 2 กล่อง (บวก = ซ้อน, ลบ = ห่าง ตามแกนแยก)
  function boxOverlap(A, B) {
    const axes = [...A.ax, ...B.ax];
    A.ax.forEach(a => B.ax.forEach(b => { const c = cross(a, b); if (len(c) > 1e-6) axes.push(norm(c)); }));
    const T = sub(B.c, A.c); let best = Infinity;
    for (const L of axes) {
      const ra = A.h.reduce((s, h, i) => s + h * Math.abs(dot(A.ax[i], L)), 0);
      const rb = B.h.reduce((s, h, i) => s + h * Math.abs(dot(B.ax[i], L)), 0);
      best = Math.min(best, ra + rb - Math.abs(dot(T, L)));
    }
    return best;
  }
  const pointInPoly = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (((yi > pt[1]) !== (yj > pt[1])) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
  const distPtSeg2 = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; const t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0; return [Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy), t]; };
  // ความยาวคอร์ดผ่านจุด p ทิศ u ภายในรูปหลายเหลี่ยม · ความกว้างแคบสุด = ต่ำสุดของคอร์ดตั้งฉากขอบ ที่จุดสุ่มภายใน (ใช้กับรูป L/รูปไม่นูนได้)
  function chordLen(P, p, u) {
    const ts = [];
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], den = u[0] * ey - u[1] * ex;
      if (Math.abs(den) < 1e-12) continue; const wx = a[0] - p[0], wy = a[1] - p[1], t = (wx * ey - wy * ex) / den, sP = (wx * u[1] - wy * u[0]) / den;
      if (sP >= -1e-9 && sP < 1 - 1e-9) ts.push(t); }
    ts.sort((x, y) => x - y);
    for (let k = 0; k + 1 < ts.length; k += 2) if (ts[k] <= 1e-9 && ts[k + 1] >= -1e-9) return ts[k + 1] - ts[k];
    return Infinity;
  }
  function minWidth(P) {
    const xs = P.map(p => p[0]), ys = P.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const dirs = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) return;
      const u = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; if (!dirs.some(d => Math.abs(d[0] * u[1] - d[1] * u[0]) < 1e-6)) dirs.push(u); });
    const st = Math.max(0.05, Math.sqrt((x1 - x0) * (y1 - y0) / 1500));
    let w = Infinity;
    for (let x = x0 + st / 2; x < x1; x += st) for (let y = y0 + st / 2; y < y1; y += st) {
      if (!pointInPoly([x, y], P)) continue; dirs.forEach(u => { const c = chordLen(P, [x, y], u); if (c < w) w = c; }); }
    return w;
  }
  // พื้นใช้งาน (นับชั้น/พื้นที่ตามกฎหมาย): ไม่นับพื้นใต้ GL ทางลาด ถัง บ่อ รัดฝา กล่อง ดาดฟ้า/หลังคา
  const isDeckSlab = s => /roof|ดาดฟ้า/i.test(String(s.level || '')) || s.kind === 'roof';
  const isUseFloor = (s, GL) => s.polygon && s.polygon.length > 2 && !isDeckSlab(s) && !(s.top < GL - 0.3 || !!s.ramp || /ทางลาด|ถัง|บ่อ|รัดฝา|กล่อง/.test(String(s.use || '')));
  const glOf = m => ((m.levels || []).find(l => l.name === 'GL') || { z: 0 }).z || 0;
  const edgesOf2 = P => P.map((p, i) => [p, P[(i + 1) % P.length]]);
  const RE_CORRIDOR = /ทางเดิน/, RE_CORR_OUT = /รอบอาคาร|ภายนอก|ทางเชื่อม/;
  // แนวคานกับแนวผนัง (2 มิติ) ซ้อนกันตามยาว: คืนช่วงที่ซ้อน [s0, s1] บนผนัง
  function colinear(wa, wb, ba, bb, tol) {
    const L = Math.hypot(wb[0] - wa[0], wb[1] - wa[1]); if (L < EPS) return null;
    const ux = (wb[0] - wa[0]) / L, uy = (wb[1] - wa[1]) / L;
    const off = p => Math.abs((p[0] - wa[0]) * uy - (p[1] - wa[1]) * ux), along = p => (p[0] - wa[0]) * ux + (p[1] - wa[1]) * uy;
    if (off(ba) > tol || off(bb) > tol) return null;
    const s0 = Math.max(0, Math.min(along(ba), along(bb))), s1 = Math.min(L, Math.max(along(ba), along(bb)));
    return s1 - s0 > 0.05 ? [s0, s1] : null;
  }

  const ROOM_RULES = [   // กฎกระทรวงฉบับที่ 55 ข้อ 22 (วัดพื้นถึงพื้น)
    [/ระเบียง/, 2.20, 'ระเบียง'],
    [/ขายสินค้า|ประชุม|คนไข้รวม|คลัง|โรงครัว|ตลาด/, 3.50, 'ห้องขายสินค้า ห้องประชุม คลังสินค้า ตลาด ฯลฯ'],
    [/สำนักงาน|ห้องเรียน(?!อนุบาล)|ห้องอาหาร|ภัตตาคาร|โรงงาน|ทำงาน|office/i, 3.00, 'สำนักงาน ห้องเรียน ห้องอาหาร โรงงาน'],
    [/พักอาศัย|ห้องนอน|บ้าน|โรงแรม|อนุบาล|ครัว|ทางเดิน|นั่งเล่น|พักคนไข้/, 2.60, 'ห้องพักอาศัย ห้องนอน ครัว ทางเดิน ฯลฯ'],
  ];

  function check(m, opts) {
    opts = Object.assign({ buildingType: (m.meta && m.meta.building_type) || 'public', lintelMin: 0.10, tankSize: [1.2, 1.2, 1.6], tankClear: 0.30 }, opts || {});
    const out = [];
    const push = (code, sev, title, detail, ids, at, estimated) => out.push({ key: code + ':' + [...ids].sort().join('+'), code, sev: estimated ? 'info' : sev,
      title, detail, ids, at: at && at.map(r2), estimated: !!estimated });
    const nodes = Object.fromEntries((m.nodes || []).map(n => [n.id, n]));
    const secs = Object.fromEntries((m.sections || []).map(s => [s.id, s]));
    const members = (m.members || []).filter(x => nodes[x.i] && nodes[x.j]);
    const boxes = members.map(x => ({ x, B: memberBox(x, nodes, secs) })).filter(o => o.B);
    const conc = boxes.filter(o => ['column', 'beam', 'tie_beam'].includes(o.x.type));
    const minor = boxes.filter(o => ['stiffener', 'lintel'].includes(o.x.type));   // เสาเอ็น ทับหลัง คานเอ็น — ท่อฝังผนังผ่านได้ถ้าฝังปลอก (ขึ้นเตือน)
    const cols = boxes.filter(o => o.x.type === 'column');
    const beams = boxes.filter(o => o.x.type === 'beam' || o.x.type === 'tie_beam');
    const foots = (m.supports || []).filter(f => f.b && nodes[f.node]).map(f => { const n = nodes[f.node]; return { f, B: aabb([n.x - f.b / 2, n.y - f.d / 2, f.bottom], [n.x + f.b / 2, n.y + f.d / 2, f.bottom + f.h]) }; });
    const at3 = (p, q) => mul(add(p, q), 0.5);

    // ---------------- A1 ท่อ / ท่อร้อยสาย ลอดโครงสร้าง
    const pl = ((m.mep || {}).plumbing) || {};
    const lines = [];
    (pl.pipes || []).forEach(p => lines.push({ id: p.id, pts: p.pts, r: dia(p.dia) / 2, what: `ท่อ${p.system} ⌀${p.dia}`, est: false, sleeve: [].concat(p.sleeve || []) }));
    ((m.quantities || {}).routes || []).forEach(rt => lines.push({ id: rt.id, pts: rt.pts, r: rt.kind === 'pipe' ? dia(rt.dia) / 2 : 0.01,
      what: rt.kind === 'pipe' ? `ท่อ${rt.system} ⌀${rt.dia} (แนวประมาณ)` : `ท่อร้อยสายวงจร ${rt.circuit} (แนวประมาณ)`, est: !!rt.estimated }));
    lines.forEach(ln => {
      const hits = new Map();
      for (let i = 0; i < ln.pts.length - 1; i++) {
        const p = ln.pts[i], q = ln.pts[i + 1];
        conc.concat(minor, foots.map(o => ({ x: { id: o.f.id, type: 'footing', mark: o.f.mark }, B: o.B }))).forEach(o => {
          const pen = segInBox(p, q, o.B, ['stiffener', 'lintel'].includes(o.x.type) ? -0.003 : ln.r);   // เสาเอ็น/ทับหลัง: นับเมื่อแกนท่ออยู่ในเนื้อ (ท่อแนบข้างไม่นับ)
          if (pen > 0.02 && !hits.has(o.x.id)) hits.set(o.x.id, { o, at: at3(p, q), pen });
        });
      }
      hits.forEach(({ o, at, pen }, id) => {
        const kind = { column: 'เสา', beam: 'คาน', tie_beam: 'คานคอดิน', footing: 'ฐานราก', stiffener: 'เสาเอ็น', lintel: 'ทับหลัง/คานเอ็น' }[o.x.type];
        const mn = o.x.type === 'stiffener' || o.x.type === 'lintel';
        if ((ln.sleeve || []).includes(id) && o.x.type !== 'column' && o.x.type !== 'footing') {   // ท่อที่ระบุว่าฝังปลอกผ่านชิ้นนี้แล้ว (pipe.sleeve) = ข้อมูล ไม่เตือน
          push('A1', 'info', `${ln.what} ผ่าน${mn && o.x.mark ? '' : kind} ${o.x.mark || ''} ด้วยปลอกท่อ`.trim(), `${ln.id} ผ่าน ${id} ยาว ${f2(pen)} ม. — ระบุฝังปลอกไว้แล้ว`, [ln.id, id], at, ln.est); return;
        }
        push('A1', mn || o.x.type === 'beam' || o.x.type === 'tie_beam' ? 'warn' : 'error', `${ln.what} ลอด${mn && o.x.mark ? '' : kind} ${o.x.mark || ''}`.trim(),
          `${ln.id} ผ่าน ${id} ยาว ${f2(pen)} ม.${mn ? ' — ชิ้นหน้าตัดเล็ก ท่อกินเนื้อคอนกรีตมาก: ย้ายแนว/ปรับระดับท่อ หรือฝังปลอกและเสริมเหล็กรอบช่อง' : o.x.type.includes('beam') ? ' — ถ้าตั้งใจให้ลอด ต้องมีปลอกท่อและตรวจตำแหน่ง/ขนาดรูเจาะ' : ' — ต้องย้ายแนวท่อ'}`, [ln.id, id], at, ln.est);
      });
    });

    // ---------------- A2 ถังบำบัด/อุปกรณ์ใต้ดิน ชนหรือชิดฐานราก
    (pl.equipment || []).filter(e => ['septic_tank', 'grease_trap', 'water_tank', 'manhole', 'soak_pit'].includes(e.kind)).forEach(e => {
      const sz = e.dims || opts.tankSize, c = e.xyz;
      const B = aabb([c[0] - sz[0] / 2, c[1] - sz[1] / 2, c[2] - sz[2] / 2], [c[0] + sz[0] / 2, c[1] + sz[1] / 2, c[2] + sz[2] / 2]);
      foots.forEach(o => {
        const ov = boxOverlap(B, o.B);
        const gap = Math.max(Math.abs(c[0] - o.B.c[0]) - sz[0] / 2 - o.B.h[0], Math.abs(c[1] - o.B.c[1]) - sz[1] / 2 - o.B.h[1]);
        const note = e.dims ? '' : ` · ขนาดถังสมมติ ${sz.join('×')} ม. (ใส่ dims ใน equipment เพื่อความแม่นยำ)`;
        if (ov > 0.005) push('A2', 'error', `${e.id || e.kind} ทับฐานราก ${o.f.mark || o.f.id}`, `ซ้อน ${f2(ov)} ม.${note}`, [e.id || e.kind, o.f.id], c);
        else if (gap < opts.tankClear) push('A2', 'warn', `${e.id || e.kind} ชิดฐานราก ${o.f.mark || o.f.id}`, `ระยะห่าง ${f2(gap)} ม. (< ${opts.tankClear} ม.)${note}`, [e.id || e.kind, o.f.id], c);
      });
    });

    // ---------------- A3 ฐานรากซ้อนกัน
    for (let i = 0; i < foots.length; i++) for (let j = i + 1; j < foots.length; j++) {
      const ov = boxOverlap(foots[i].B, foots[j].B);
      if (ov > 0.005) push('A3', 'error', `ฐานราก ${foots[i].f.id} ซ้อนกับ ${foots[j].f.id}`, `ซ้อน ${f2(ov)} ม. — พิจารณารวมเป็นฐานร่วม`, [foots[i].f.id, foots[j].f.id], at3(foots[i].B.c, foots[j].B.c));
    }

    // ---------------- A6 ท่อฝังพื้นโผล่พ้นผิวพื้นสำเร็จ (ท่อแนวนอน/เอียงที่คร่อมระดับพื้นสำเร็จ นอกแนวผนัง · ท่อที่ระบุ exposed ไม่ตรวจ)
    {
      const fl = (m.slabs || []).filter(s => s.polygon && s.polygon.length > 2 && !s.ramp).map(s => ({ s, F: s.top + (s.finish_t || 0) }));
      const wl = (m.walls || []).filter(w => w.path && w.path.length > 1 && w.t);
      const inWall = (x, y, z) => wl.some(w => {
        if (z < (w.bottom == null ? -1e9 : w.bottom) - 0.01 || z > (w.top == null ? 1e9 : w.top)) return false;
        for (let i = 0; i < w.path.length - 1; i++) {
          const a = w.path[i], b = w.path[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < EPS) continue;
          const t = ((x - a[0]) * dx + (y - a[1]) * dy) / L, d = Math.abs((x - a[0]) * dy - (y - a[1]) * dx) / L;
          if (t >= -0.001 && t <= L + 0.001 && d <= w.t / 2 + 0.001) return true;
        }
        return false;
      });
      (pl.pipes || []).filter(p => !p.exposed && p.pts).forEach(p => {
        const OD = { '1/2"': 0.022, '3/4"': 0.026, '1"': 0.034, '1 1/4"': 0.042, '1 1/2"': 0.048, '2"': 0.060, '2 1/2"': 0.076, '3"': 0.089, '4"': 0.114, '6"': 0.165 };   // เส้นผ่านศูนย์กลางนอกท่อ PVC
        const r = (OD[p.dia] || dia(p.dia)) / 2; let worst = 0, at = null, who = null, Lout = 0;
        for (let i = 0; i < p.pts.length - 1; i++) {
          const a = p.pts[i], b = p.pts[i + 1], d = sub(b, a), L = len(d);
          if (L < EPS || Math.abs(d[2]) / L > 0.5) continue;
          const n = Math.max(2, Math.ceil(L / 0.02));
          for (let k = 0; k <= n; k++) {
            const q = add(a, mul(d, k / n)); const f = fl.find(o => pointInPoly(q, o.s.polygon)); if (!f) continue;
            const up = q[2] + r - f.F;
            if (up > 0.002 && q[2] - r < f.F && !inWall(q[0], q[1], q[2])) { Lout += L / n; if (up > worst) { worst = up; at = q; who = f; } }
          }
        }
        if (who) push('A6', 'warn', `ท่อ${p.system} ⌀${p.dia} ${p.id} โผล่พ้นพื้นสำเร็จ`, `หลังท่อ +${(at[2] + r).toFixed(3)} สูงกว่าพื้นสำเร็จ +${f2(who.F)} (${who.s.id}) ${(worst * 100).toFixed(1)} ซม. ยาวประมาณ ${f2(Lout)} ม. — ลดขนาดท่อ/ย้ายแนว/ทำฐานหรือบัวปิด หรือระบุ exposed ถ้าตั้งใจเดินลอย`, [p.id, who.s.id], at);
      });
    }

    // ---------------- A4 / B1 ช่องเปิด กับ เสา และ คาน
    const ot = m.opening_types || {}, walls = Object.fromEntries((m.walls || []).map(w => [w.id, w]));
    (m.openings || []).forEach(o => {
      const w = walls[o.wall], t = ot[o.type]; if (!w || !t) return;
      const a = w.path[0], b = w.path[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < EPS) return;
      const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, z0 = w.bottom + (t.sill || 0), z1 = z0 + t.h, s0 = o.at - t.w / 2, s1 = o.at + t.w / 2;
      const c = [a[0] + ux * o.at, a[1] + uy * o.at, (z0 + z1) / 2];
      const OB = obb(c, [[ux, uy, 0], [-uy, ux, 0], [0, 0, 1]], [t.w / 2, w.t / 2, t.h / 2]);
      cols.forEach(cb => { const ov = boxOverlap(OB, cb.B); if (ov > 0.01) push('A4', 'error', `${o.id} (${o.type}) ทับเสา ${cb.x.mark || cb.x.id}`, `ซ้อน ${f2(ov)} ม. — เลื่อนตำแหน่งช่องเปิด`, [o.id, cb.x.id], c); });
      beams.forEach(bm => {
        const na = nodes[bm.x.i], nb = nodes[bm.x.j];
        const ov = colinear(a, b, [na.x, na.y], [nb.x, nb.y], w.t / 2 + 0.1); if (!ov || ov[1] < s0 || ov[0] > s1) return;
        const zb = bm.B.c[2] - bm.B.h[2];       // ท้องคาน
        if (zb < w.bottom + 0.01 || zb > z1 + 1.5) return;   // คานล่าง (คานคอดิน) หรือคานสูงกว่ามาก
        if (z1 > zb + 0.005) push('B1', 'error', `${o.id} (${o.type}) สูงเกินท้องคาน ${bm.x.mark || bm.x.id}`, `หัวช่องเปิด +${f2(z1)} ท้องคาน +${f2(zb)} เกิน ${f2(z1 - zb)} ม.`, [o.id, bm.x.id], [c[0], c[1], zb]);
        else if (zb - z1 < opts.lintelMin && w.kind !== 'gypsum') push('B1', 'warn', `${o.id} ชิดท้องคาน ${bm.x.mark || bm.x.id} ไม่มีที่ใส่ทับหลัง`, `ห่าง ${f2(zb - z1)} ม. (< ${opts.lintelMin} ม.) — ใช้คานแทนทับหลังได้ถ้าตั้งใจ`, [o.id, bm.x.id], [c[0], c[1], zb]);
      });
    });

    // ---------------- A7 อุปกรณ์ติดผนังทับหน้าต่าง ประตู ช่องเปิด
    {
      const REACH = 0.10, CORNER = 0.05, MIN = 0.02;   // นับของที่หันหน้าออกจากผนังนั้นและห่างผิวไม่เกิน REACH · ของที่ติดผนังข้างแล้วล้ำมาบังช่อง ไม่เกิน CORNER · ซ้อนไม่เกิน MIN ทั้งกว้างและสูงถือว่าแค่ชิดขอบ
      const holes = (m.openings || []).map(o => {
        const w = walls[o.wall], t = ot[o.type]; if (!w || !t || !w.path || w.path.length < 2) return null;
        const a = w.path[0], b = w.path[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < EPS) return null;
        return { o, t, a, u: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], s0: o.at - t.w / 2, s1: o.at + t.w / 2, z0: w.bottom + (t.sill || 0), z1: w.bottom + (t.sill || 0) + t.h, half: (w.t || 0.1) / 2 };
      }).filter(Boolean);
      const KIND = { window: 'หน้าต่าง', door: 'ประตู', vent: 'ช่องลม', opening: 'ช่องเปิด' };
      // it: { id, name, xyz (กลางหลังอุปกรณ์ · mid = กลางตัวอุปกรณ์), rot (ทิศหันหน้า), w, d, z0, z1, sev } → กล่องยื่นจากผิวผนังออกมา d
      const cover = it => {
        const th = (it.rot || 0) * Math.PI / 180, f = [Math.cos(th), Math.sin(th)], c = it.mid ? it.xyz : [it.xyz[0] + f[0] * it.d / 2, it.xyz[1] + f[1] * it.d / 2];
        holes.forEach(h => {
          const dx = c[0] - h.a[0], dy = c[1] - h.a[1], s = dx * h.u[0] + dy * h.u[1], v = Math.abs(dy * h.u[0] - dx * h.u[1]);
          const cu = Math.abs(f[0] * h.u[0] + f[1] * h.u[1]), su = Math.abs(f[0] * h.u[1] - f[1] * h.u[0]);
          const hs = (cu * it.d + su * it.w) / 2, hv = (su * it.d + cu * it.w) / 2;
          const flush = it.line ? cu > 0.5 || it.d < 0.1 : cu < 0.5;   // หันหน้าออกจากผนังที่มีช่อง (ติดผนังเดียวกัน)
          if (v - hv > h.half + (flush ? REACH : CORNER)) return;
          const s0 = Math.max(h.s0, s - hs), s1 = Math.min(h.s1, s + hs), z0 = Math.max(h.z0, it.z0);
          let top = h.z1;
          if (h.t.shape === 'arch') { const n = Math.min(Math.max(h.o.at, s0), s1) - h.o.at; top += Math.sqrt(Math.max(0, h.t.w * h.t.w / 4 - n * n)); }   // ช่องโค้ง: หัวช่องสูงขึ้นตามวงโค้ง
          const z1 = Math.min(top, it.z1), ow = s1 - s0, oh = z1 - z0; if (ow <= Math.min(MIN, hs) || oh <= Math.min(MIN, (it.z1 - it.z0) / 2)) return;
          const k = KIND[h.t.kind] || 'ช่องเปิด', down = it.z1 - h.z0;
          const side = flush ? Math.min(s + hs - h.s0, h.s1 - (s - hs)) : h.half + CORNER - (v - hv);   // ติดผนังข้าง: เลื่อนตามผนังของอุปกรณ์เองให้ห่างมุม
          if (flush && it.sign && h.t.kind === 'door') return;   // ป้ายบนบานประตูเป็นเรื่องปกติ
          const sev = flush ? it.sev || 'error' : 'warn';
          push('A7', sev, `${it.id} ${it.name} ${flush ? 'ทับ' : 'บัง'}${k} ${h.o.id}`, `${flush ? 'ทับ' : 'ติดผนังข้างแต่ล้ำมาบังช่อง '}กว้าง ${f2(ow)} สูง ${f2(oh)} ม. · อุปกรณ์ +${f2(it.z0)} ถึง +${f2(it.z1)} · ${k} (${h.o.type}) +${f2(h.z0)} ถึง +${f2(top)} — พ้นช่องเมื่อเลื่อนไปด้านข้าง ${f2(side)} ม.${down <= 0.6 ? ` หรือลดระดับลง ${f2(down)} ม.` : ' หรือย้ายไปผนังอื่น'}`,
            [it.id, h.o.id], [h.a[0] + h.u[0] * (s0 + s1) / 2, h.a[1] + h.u[1] * (s0 + s1) / 2, (z0 + z1) / 2]);
        });
      };
      const short = s => { const q = String(s || '').split(/ พร้อม| ยี่ห้อ| ขนาด| หนา|[(·]/)[0].trim(); return q.length > 40 ? q.slice(0, 40).trim() + '…' : q; };
      (m.finishes || []).filter(f => f.kind !== 'railing' && f.kind !== 'counter').forEach(f => (f.place || []).forEach(pc => {
        const name = short(f.spec), flat = /กระจก|ป้าย|สติ๊?กเกอร์/.test(f.spec || '');   // ของแบนอาจตั้งใจติดทับ → เตือน
        if (pc.xyz && pc.w && pc.h) cover({ id: f.id, name, mid: true, xyz: pc.xyz, rot: pc.rot, w: pc.w, d: pc.d || pc.t || 0.01, z0: pc.xyz[2] - pc.h / 2, z1: pc.xyz[2] + pc.h / 2, sev: flat ? 'warn' : 'error', sign: /ป้าย|สติ๊?กเกอร์/.test(f.spec || '') });
        else if (pc.shape === 'rail') (pc.segs || []).forEach(pl2 => pl2.slice(1).forEach((q, i) => {
          const p = pl2[i], r = (pc.dia_mm || 32) / 2000, dx = q[0] - p[0], dy = q[1] - p[1];
          cover({ id: f.id, name, mid: true, line: true, xyz: mul(add(p, q), 0.5), rot: Math.atan2(dy, dx) * 180 / Math.PI, d: Math.hypot(dx, dy) + 2 * r, w: 2 * r, z0: Math.min(p[2], q[2]) - r, z1: Math.max(p[2], q[2]) + r });
        }));
      }));
      const el = ((m.mep || {}).electrical) || {}, pts = el.point_types || {}, fts = pl.fixture_types || {};
      (el.panels || []).forEach(p => { const d = p.dims || [0.3, 0.1, 0.4]; cover({ id: p.id, name: 'ตู้ไฟฟ้า', xyz: p.xyz, rot: p.rot, w: d[0], d: d[1], z0: p.xyz[2] - d[2] / 2, z1: p.xyz[2] + d[2] / 2 }); });
      (el.points || []).forEach(p => { const t = pts[p.type] || {}, d = t.dims || [0.1, 0.1, 0.1]; if (t.kind === 'light' || !p.xyz) return;   // โคมฝ้าไม่ใช่ของติดผนัง
        cover({ id: p.id, name: short(t.desc || t.kind || p.type), xyz: p.xyz, mid: p.rot === undefined, rot: p.rot, w: d[0], d: d[1], z0: p.xyz[2] - d[2] / 2, z1: p.xyz[2] + d[2] / 2 }); });
      // สุขภัณฑ์ [กว้าง, ยื่น, ล่าง, บน เทียบระดับอ้างอิง] ขนาดประมาณเท่ารูปในหน้า 3D
      const FX = { wc: [0.38, 0.68, 0, 0.75], urinal: [0.35, 0.35, 0.45, 1.25], lavatory: [0.50, 0.45, -0.18, 0], spray: [0.15, 0.07, -0.10, 0.37], shower: [0.20, 0.10, -0.10, 0.10], faucet: [0.07, 0.11, -0.06, 0.06] };
      (pl.fixtures || []).forEach(q => { const t = fts[q.type] || { kind: q.type }, d = FX[t.kind]; if (!d || !q.xyz || q.rot === undefined || (t.kind === 'faucet' && t.mount !== 'wall')) return;
        cover({ id: q.id, name: short(t.desc || t.kind), xyz: q.xyz, rot: q.rot, w: d[0], d: d[1], z0: q.xyz[2] + d[2], z1: q.xyz[2] + d[3], sev: 'warn' }); });
    }

    // ---------------- B2 ท้องคานต่ำกว่าระดับฝ้า
    (m.finishes || []).filter(f => f.kind === 'ceiling' && f.z !== undefined).forEach(f => (f.rects || []).forEach(rc => {
      const [x0, y0, x1, y1] = [Math.min(rc[0], rc[2]), Math.min(rc[1], rc[3]), Math.max(rc[0], rc[2]), Math.max(rc[1], rc[3])];
      beams.filter(bm => bm.x.type === 'beam').forEach(bm => {
        const zb = bm.B.c[2] - bm.B.h[2]; if (zb >= f.z - 0.005 || zb < f.z - 1.2) return;
        const na = nodes[bm.x.i], nb = nodes[bm.x.j], mx = (na.x + nb.x) / 2, my = (na.y + nb.y) / 2;
        const inside = (mx > x0 + 0.02 && mx < x1 - 0.02 && my > y0 + 0.02 && my < y1 - 0.02);
        if (inside) push('B2', 'warn', `ท้องคาน ${bm.x.mark || bm.x.id} ต่ำกว่าฝ้า ${f.id}`, `ท้องคาน +${f2(zb)} ฝ้า +${f2(f.z)} — คานโผล่ใต้ฝ้า ${f2(f.z - zb)} ม. (ทำฝ้าหลบหรือลดระดับฝ้า)`, [bm.x.id, f.id], [mx, my, zb]);
      });
    }));

    // ---------------- B3 ระยะดิ่งห้อง กฎ 55 ข้อ 22
    const slabs = m.slabs || [];
    const GL22 = glOf(m);
    slabs.forEach(sl => {
      if (!sl.use || !isUseFloor(sl, GL22) || RE_CORR_OUT.test(sl.use)) return;   // ไม่ตรวจพื้นถัง/ทางลาด/ทางเดินรอบอาคาร (ไม่ใช่ห้อง/ช่องทางเดินในอาคาร)
      const cen = sl.polygon.reduce((a, p) => [a[0] + p[0] / sl.polygon.length, a[1] + p[1] / sl.polygon.length], [0, 0]);
      const above = slabs.filter(s2 => s2 !== sl && s2.top > sl.top + 0.5 && pointInPoly(cen, s2.polygon)).sort((a, b) => a.top - b.top)[0];
      let H, how;
      if (above) { H = above.top - sl.top; how = `พื้นถึงพื้น (${above.id})`; }
      else {
        const tops = beams.filter(bm => bm.x.type === 'beam' && bm.B.c[2] > sl.top).map(bm => bm.B.c[2] + bm.B.h[2]);
        const wt = (m.walls || []).filter(w => Math.abs(w.bottom - sl.top) < 0.05 && w.path.length > 1
          && pointInPoly([(w.path[0][0] + w.path[w.path.length - 1][0]) / 2, (w.path[0][1] + w.path[w.path.length - 1][1]) / 2], sl.polygon)).map(w => w.top);   // เฉพาะผนังที่อยู่บนพื้นผืนนี้
        H = Math.max(...tops, ...wt, -Infinity) - sl.top; how = 'พื้นถึงยอดผนัง/หลังคานชั้นบน (ชั้นใต้หลังคา)';
        if (!isFinite(H)) return;
      }
      if (/ห้องน้ำ|ส้วม|สุขา/.test(sl.use)) {
        const ceil = (m.finishes || []).filter(f => f.kind === 'ceiling' && f.z > sl.top && (f.rects || []).some(rc => cen[0] >= Math.min(rc[0], rc[2]) && cen[0] <= Math.max(rc[0], rc[2]) && cen[1] >= Math.min(rc[1], rc[3]) && cen[1] <= Math.max(rc[1], rc[3]))).map(f => f.z);
        const hc = ceil.length ? Math.min(...ceil) - sl.top : H;
        if (hc < 2.0) push('B3', 'error', `ห้องน้ำ ${sl.id} สูงพื้นถึงฝ้า ${f2(hc)} ม. < 2.00 ม.`, 'กฎกระทรวงฉบับที่ 55 ข้อ 22 วรรคท้าย', [sl.id], [cen[0], cen[1], sl.top]);
        return;
      }
      const rule = ROOM_RULES.find(([re]) => re.test(sl.use));
      if (!rule) { push('B3', 'info', `พื้น ${sl.id} การใช้งาน "${sl.use}" ไม่ตรงหมวดใน ข้อ 22`, 'ระบุการใช้งานให้ตรงหมวดเพื่อตรวจระยะดิ่ง', [sl.id], [cen[0], cen[1], sl.top]); return; }
      if (H < rule[1] - 0.005) push('B3', 'error', `ระยะดิ่ง ${sl.id} (${sl.use}) ${f2(H)} ม. < ${f2(rule[1])} ม.`, `กฎกระทรวงฉบับที่ 55 ข้อ 22 — ${rule[2]} · วัด${how}`, [sl.id], [cen[0], cen[1], sl.top]);
    });

    // ---------------- B4 บันได กฎ 55 ข้อ 23 (อยู่อาศัย) / ข้อ 24 (อาคารอื่น)
    const R = opts.buildingType === 'residential' ? { w: 0.80, rise: 0.20, go: 0.22, flight: 3.0, head: 1.90, ref: 'ข้อ 23' } : { w: 1.20, rise: 0.18, go: 0.25, flight: 4.0, head: 2.10, ref: 'ข้อ 24' };
    (m.stairs || []).forEach(st => (st.flights || []).forEach((fl, k) => {
      const rise = (fl.top - fl.bottom) / fl.risers, id = st.id, P = [fl.start[0], fl.start[1], fl.bottom];
      const bad = [];
      if (fl.width < R.w - 0.005) bad.push(`กว้าง ${f2(fl.width)} < ${f2(R.w)}`);
      if (rise > R.rise + 0.0005) bad.push(`ลูกตั้ง ${(rise * 100).toFixed(1)} ซม. > ${R.rise * 100}`);
      if (fl.going < R.go - 0.0005) bad.push(`ลูกนอน ${(fl.going * 100).toFixed(1)} ซม. < ${R.go * 100}`);
      if (fl.top - fl.bottom > R.flight + 0.005) bad.push(`ช่วงบันไดสูง ${f2(fl.top - fl.bottom)} > ${R.flight} ม. ต้องมีชานพัก`);
      if (bad.length) push('B4', 'error', `บันได ${id} ช่วงที่ ${k + 1} ไม่ผ่านกฎ 55 ${R.ref}`, bad.join(' · '), [id], P);
      // ระยะดิ่งเหนือขั้นบันได: ส่วนต่ำสุดของคาน/พื้นที่อยู่เหนือแต่ละขั้น
      const dir = { '+X': [1, 0], '-X': [-1, 0], '+Y': [0, 1], '-Y': [0, -1] }[fl.dir], side = [-dir[1], dir[0]];
      let worst = null;
      for (let s = 0; s < fl.risers; s++) for (const g of [0.05, 0.35, 0.65, 0.95]) for (const o of [0.1, 0.5, 0.9]) {
        const px = fl.start[0] + dir[0] * (s + g) * fl.going + side[0] * o * fl.width, py = fl.start[1] + dir[1] * (s + g) * fl.going + side[1] * o * fl.width;
        const zs = fl.bottom + (s + 1) * rise;
        let low = Infinity, who = null;
        beams.forEach(bm => { const na = nodes[bm.x.i], nb = nodes[bm.x.j]; const [d] = distPtSeg2([px, py], [na.x, na.y], [nb.x, nb.y]); const zb = bm.B.c[2] - bm.B.h[2];
          if (d <= bm.B.h[1] + 0.001 && zb > zs + 0.05 && zb < low) { low = zb; who = bm.x.id; } });
        slabs.forEach(s2 => { const zb = s2.top - s2.t; if (zb > zs + 0.05 && zb < low && pointInPoly([px, py], s2.polygon)) { low = zb; who = s2.id; } });
        if (who && (!worst || low - zs < worst.h)) worst = { h: low - zs, who, at: [px, py, zs] };
      }
      if (worst && worst.h < R.head - 0.005) push('B4', 'error', `ระยะดิ่งเหนือบันได ${id} ${f2(worst.h)} ม. < ${f2(R.head)} ม.`, `ส่วนต่ำสุดเหนือขั้นคือ ${worst.who} · กฎ 55 ${R.ref}`, [id, worst.who], worst.at);
      // A5 ตัวบันไดชนคาน/เสา: ขั้น (ยกเว้นขั้นบนสุดที่เป็นระดับพื้นที่ขึ้นถึง) + แผ่นท้องบันได (ตัดปลายที่วางบนคาน/พื้น 0.30)
      const H = fl.top - fl.bottom, Lh = fl.risers * fl.going, ang = Math.atan2(H, Lh), t = fl.waist || 0.15, tz = t / Math.cos(ang);
      const u3 = [dir[0], dir[1], 0], s3 = [side[0], side[1], 0], at3 = (a, b, z) => [fl.start[0] + dir[0] * a + side[0] * b, fl.start[1] + dir[1] * a + side[1] * b, z];
      const parts = [];
      for (let i = 0; i < fl.risers - 1; i++) {
        const zt = fl.bottom + (i + 1) * rise, zb = fl.bottom + i * fl.going * Math.tan(ang);
        parts.push({ B: obb(at3((i + 0.5) * fl.going, fl.width / 2, (zt + zb) / 2), [u3, s3, [0, 0, 1]], [fl.going / 2 - 0.005, fl.width / 2 - 0.005, (zt - zb) / 2 - 0.005]), what: `ขั้นที่ ${i + 1}` });
      }
      if (Lh > 0.8) {
        const e = [Math.cos(ang) * dir[0], Math.cos(ang) * dir[1], Math.sin(ang)], nrm = [-Math.sin(ang) * dir[0], -Math.sin(ang) * dir[1], Math.cos(ang)];
        const c = at3(Lh / 2, fl.width / 2, fl.bottom + (Lh / 2) * Math.tan(ang) - tz / 2);
        parts.push({ B: obb(c, [e, s3, nrm], [(Lh / Math.cos(ang)) / 2 - 0.30, fl.width / 2 - 0.005, t / 2 - 0.005]), what: 'ท้องบันได', tol: 0.05 });
      }
      const hit = new Set();
      boxes.forEach(o => {
        if (!['beam', 'tie_beam', 'column', 'steel_column', 'steel_beam'].includes(o.x.type) || hit.has(o.x.id)) return;
        if (!o.x.type.includes('column') && o.B.c[2] + o.B.h[2] <= fl.bottom + 0.06) return;   // คานใต้ตีนบันได (บันไดวางบนคาน)
        for (const pt of parts) { const ov = boxOverlap(pt.B, o.B); if (ov > (pt.tol || 0.02)) { hit.add(o.x.id);
          push('A5', 'error', `บันได ${id} ช่วงที่ ${k + 1} ชน${o.x.type.includes('column') ? 'เสา' : 'คาน'} ${o.x.mark || ''} ${o.x.id}`, `${pt.what} ซ้อนชิ้นส่วน ${f2(ov)} ม. — ตรวจตำแหน่ง/ระดับบันไดหรือคาน`, [id, o.x.id], pt.B.c); break; } }
      });
    }));

    // ---------------- B5 ห้องนอน กฎ 55 ข้อ 20 · B6 ทางเดินในอาคาร ข้อ 21
    const resi = opts.buildingType === 'residential';
    slabs.forEach(sl => {
      if (!sl.use || !sl.polygon || sl.polygon.length < 3) return;
      const cen = sl.polygon.reduce((a, p) => [a[0] + p[0] / sl.polygon.length, a[1] + p[1] / sl.polygon.length], [0, 0]), at = [cen[0], cen[1], sl.top];
      if (/ห้องนอน/.test(sl.use)) {
        const A = polyArea(sl.polygon), w = minWidth(sl.polygon), bad = [];
        if (w < 2.50 - 0.005) bad.push(`ด้านแคบ ${f2(w)} < 2.50 ม.`); if (A < 8 - 0.005) bad.push(`พื้นที่ ${f2(A)} < 8 ตร.ม.`);
        if (bad.length) push('B5', 'error', `ห้องนอน ${sl.id} เล็กกว่ากฎ 55 ข้อ 20`, bad.join(' · ') + ' (วัดจากขอบพื้น)', [sl.id], at);
      }
      if (RE_CORRIDOR.test(sl.use) && !RE_CORR_OUT.test(sl.use)) {
        const need = resi ? 1.00 : 1.50, w = minWidth(sl.polygon);
        if (w < need - 0.005) push('B6', 'error', `ทางเดินในอาคาร ${sl.id} กว้าง ${f2(w)} ม. < ${f2(need)} ม.`, `กฎ 55 ข้อ 21 — ${resi ? 'อาคารอยู่อาศัย' : 'อาคารสาธารณะ/สำนักงาน/พาณิชย์ ฯลฯ'} · วัดช่วงแคบสุดของขอบพื้น (ถ้าเป็นทางเดินรอบอาคาร/ภายนอก ให้ใส่คำนั้นในการใช้งาน)`, [sl.id], at);
      }
    });
    // ---------------- B4 (ต่อ) ชานพัก ≥ ความกว้างบันได · ข้อ 24 กว้าง 1.50 ม. เมื่อพื้นที่ชั้นเหนือ > 300 ตร.ม. · B7 ข้อ 25 ระยะถึงบันได ≤ 40 ม.
    const GLc = glOf(m), useFl = slabs.filter(s => isUseFloor(s, GLc)), stairs = m.stairs || [];
    stairs.forEach(st => {
      const wmax = Math.max(0, ...(st.flights || []).map(f => f.width));
      (st.landings || []).forEach((ld, k) => { const r = ld.rect, a = Math.abs(r[2] - r[0]), b = Math.abs(r[3] - r[1]), mn = Math.min(a, b);
        if (mn < wmax - 0.005) push('B4', 'error', `ชานพักบันได ${st.id} แผ่นที่ ${k + 1} แคบกว่าความกว้างบันได`, `ชานพัก ${f2(a)}×${f2(b)} ม. · ด้านแคบ ${f2(mn)} < ความกว้างบันได ${f2(wmax)} ม. · กฎ 55 ${R.ref}`, [st.id], [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2, ld.top]); });
      if (resi || !(st.flights || []).length) return;
      const ztop = Math.max(...st.flights.map(f => f.top)), above = r2(useFl.filter(s => s.top >= ztop - 0.05).reduce((a, s) => a + polyArea(s.polygon), 0));
      const wide2 = stairs.filter(o => o !== st && (o.flights || []).every(f => f.width >= 1.20 - 0.005)).length >= 1;
      if (above > 300 && wmax < 1.50 - 0.005 && !wide2) push('B4', 'error', `บันได ${st.id} กว้าง ${f2(wmax)} ม. < 1.50 ม.`, `พื้นที่ชั้นเหนือบันไดรวม ${above} ตร.ม. > 300 ตร.ม. ต้องกว้าง ≥ 1.50 ม. หรือมี 2 บันไดกว้าง ≥ 1.20 ม. · กฎ 55 ข้อ 24`, [st.id], [st.flights[0].start[0], st.flights[0].start[1], st.flights[0].bottom]);
    });
    if (!resi) {
      const arr = stairs.flatMap(st => (st.flights || []).map(f => { const d = { '+X': [1, 0], '-X': [-1, 0], '+Y': [0, 1], '-Y': [0, -1] }[f.dir] || [1, 0], sd = [-d[1], d[0]], L = f.risers * f.going;
        return { id: st.id, z: f.top, p: [f.start[0] + d[0] * L + sd[0] * f.width / 2, f.start[1] + d[1] * L + sd[1] * f.width / 2] }; }));
      const zmin = Math.min(Infinity, ...useFl.map(s => s.top));
      useFl.filter(s => s.top > zmin + 2.0).forEach(s => {
        const near = arr.filter(a => Math.abs(a.z - s.top) <= 0.6), cen = s.polygon.reduce((a, p) => [a[0] + p[0] / s.polygon.length, a[1] + p[1] / s.polygon.length], [0, 0]);
        if (!near.length) return push('B7', 'warn', `พื้น ${s.id} (+${f2(s.top)}) ไม่มีบันไดขึ้นถึง`, 'กฎ 55 ข้อ 25 — ตรวจว่าโมเดลมีบันได/ทางขึ้นถึงพื้นนี้', [s.id], [cen[0], cen[1], s.top]);
        let worst = null; s.polygon.forEach(p => { const b = near.reduce((o, a) => { const d = Math.abs(p[0] - a.p[0]) + Math.abs(p[1] - a.p[1]); return d < o.d ? { d, a } : o; }, { d: Infinity });
          if (!worst || b.d > worst.d) worst = { d: b.d, p, id: b.a.id }; });
        if (worst.d > 40.005) push('B7', 'error', `จุดไกลสุดบนพื้น ${s.id} ห่างบันได ${worst.id} ${f2(worst.d)} ม. > 40 ม.`, 'กฎ 55 ข้อ 25 — วัดแนวตั้งฉาก (ระยะ X + ระยะ Y) จากมุมพื้นถึงหัวบันได ใกล้เคียงระยะเดินจริงในอาคารผังตั้งฉาก', [s.id, worst.id], [worst.p[0], worst.p[1], s.top]);
      });
    }

    // ---------------- D สิ่งอำนวยความสะดวกผู้พิการฯ กฎกระทรวง 2548 แก้ไขฉบับที่ 2 พ.ศ. 2564 (_claude_kb/accessibility_2548_2564.md)
    // ใช้กับอาคารตามข้อ 3 (ค่าตั้งต้น: ไม่ใช่อาคารอยู่อาศัย — งานเทศบาล = อาคารองค์กรปกครองส่วนท้องถิ่น ข้อ 3(4)) · opts.access = false ปิด
    // ไม่ผ่านเกณฑ์ 2564 แต่ผ่านเกณฑ์เดิม 2548 → ข้อสังเกต (warn) ตามที่ Earth กำหนด 26 พ.ย. 2569 · ไม่ผ่านทั้งคู่ → error
    if (opts.access !== false && (opts.access === true || !resi)) {
      const REF = 'กฎกระทรวงสิ่งอำนวยความสะดวกฯ 2548 (ฉบับที่ 2 พ.ศ. 2564)';
      const fx = ((m.mep || {}).plumbing || {}).fixtures || [], ftype = ((m.mep || {}).plumbing || {}).fixture_types || {};
      const ffs = (m.finishes || []).filter(f => f.kind === 'floor' && isFinite(+f.z) && f.polygon && f.polygon.length > 2);
      const levelAt = p => { const f = ffs.find(f => pointInPoly(p, f.polygon)); if (f) return +f.z; const sl = slabs.filter(s => s.polygon && pointInPoly(p, s.polygon)).sort((a, b) => b.top - a.top)[0]; return sl ? sl.top : null; };
      const txt = o => [o.spec, o.note, o.room, o.name, o.desc].filter(Boolean).join(' ');
      const rooms = slabs.filter(s => /พิการ/.test(String(s.use || '')) && s.polygon && s.polygon.length > 2);
      // D1 ข้อ 20
      if (fx.some(f => (ftype[f.type] || {}).kind === 'wc' || /^WC/.test(f.type)) && !rooms.length && !fx.some(f => /พิการ/.test(f.room || '')))
        push('D1', 'error', 'ไม่มีห้องส้วมสำหรับผู้พิการ', `อาคารมีห้องส้วมทั่วไป ต้องมีห้องส้วมผู้พิการอย่างน้อย 1 ห้อง · ${REF} ข้อ 20 (ตั้งชื่อการใช้งานพื้นห้องว่า "ห้องน้ำคนพิการ" ถ้ามีแล้ว)`, ['อาคาร'], null);
      // D2 ข้อ 21 ห้องส้วมผู้พิการ
      rooms.forEach(rm => {
        const P = rm.polygon, cen = P.reduce((a, p) => [a[0] + p[0] / P.length, a[1] + p[1] / P.length], [0, 0]), at = [cen[0], cen[1], rm.top];
        const inR = fx.filter(f => f.xyz && pointInPoly(f.xyz, P)).map(f => { const k = (ftype[f.type] || {}).kind || ''; return { p: f.xyz, r: k === 'wc' ? 0.35 : k === 'lavatory' ? 0.30 : 0 }; }).filter(o => o.r);
        const xs = P.map(p => p[0]), ys = P.map(p => p[1]); let best = 0;
        for (let x = Math.min(...xs) + 0.025; x < Math.max(...xs); x += 0.05) for (let y = Math.min(...ys) + 0.025; y < Math.max(...ys); y += 0.05) {
          if (!pointInPoly([x, y], P)) continue;
          let c = Math.min(...edgesOf2(P).map(([a, b]) => distPtSeg2([x, y], a, b)[0])); inR.forEach(o => { c = Math.min(c, Math.hypot(x - o.p[0], y - o.p[1]) - o.r); }); if (c > best) best = c; }
        if (2 * best < 1.50 - 0.005) push('D2', 'error', `ห้องส้วมผู้พิการ ${rm.id} หมุนเก้าอี้ล้อได้ Ø ${f2(2 * best)} ม. < 1.50 ม.`, `${REF} ข้อ 21(1) · ประมาณจากขอบพื้นห้อง โดยกันพื้นที่โถส้วม r 0.35 ม. และอ่าง r 0.30 ม. — ตรวจซ้ำในแบบขยาย`, [rm.id], at);
        // ประตูห้อง: ช่องเปิดบนผนังที่อยู่บนขอบห้อง
        const doors = [];
        (m.openings || []).forEach(o => { const w = (m.walls || []).find(w => w.id === o.wall), t = (m.opening_types || {})[o.type]; if (!w || !t || !w.path || w.path.length < 2) return;
          if (!['door', 'opening'].includes(t.kind || 'door')) return;
          const [a, b] = w.path, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], c = [a[0] + u[0] * o.at, a[1] + u[1] * o.at], nv = [-u[1], u[0]];
          const pa = [c[0] + nv[0] * 0.3, c[1] + nv[1] * 0.3], pb = [c[0] - nv[0] * 0.3, c[1] - nv[1] * 0.3], ia = pointInPoly(pa, P), ib = pointInPoly(pb, P);
          if (ia !== ib) doors.push({ o, t, c, pin: ia ? pa : pb, pout: ia ? pb : pa }); });
        if (!doors.length) push('D2', 'warn', `ห้องส้วมผู้พิการ ${rm.id} ไม่พบประตูในโมเดล`, `${REF} ข้อ 21(2) — ตรวจประตู`, [rm.id], at);
        doors.forEach(({ o, t, c, pin, pout }) => {
          const d = String(t.desc || t.name || ''), m1 = d.match(/สุทธิ\s*([\d.]+)/), m2 = d.match(/บาน\s*([\d.]+)\s*[×x]/);
          const clear = m1 ? +m1[1] : m2 ? +m2[1] : t.w - 0.10, how = m1 || m2 ? 'จากรายละเอียดประตู' : `ประมาณ ช่อง ${f2(t.w)} − วงกบ 0.10`, P3 = [c[0], c[1], rm.top];
          if (clear < 0.86 - 0.005) push('D2', 'error', `ประตูห้องส้วมผู้พิการ ${o.id} กว้างสุทธิ ${f2(clear)} ม. < 0.86 ม.`, `${REF} ข้อ 18(3) · ${how}`, [o.id, rm.id], P3);
          else if (clear < 0.90 - 0.005) push('D2', 'info', `ประตูห้องส้วมผู้พิการ ${o.id} กว้างสุทธิ ${f2(clear)} ม. ผ่าน 0.86 (ฉบับ 2564) แต่ต่ำกว่า 0.90 ของฉบับ 2548`, `${REF} ข้อ 18(3) · ${how}`, [o.id], P3);
          if ((t.kind || 'door') === 'door' && !/เลื่อน/.test(d) && !/out|ออก/i.test(String(o.swing || ''))) push('D2', 'warn', `ประตูห้องส้วมผู้พิการ ${o.id} ต้องเป็นบานเลื่อน หรือบานเปิดออกค้างได้ ≥ 90°`, `${REF} ข้อ 21(2) — โมเดลไม่ระบุทิศเปิด ตรวจในแบบ`, [o.id], P3);
          const zi = levelAt(pin), zo = levelAt(pout);
          if (zi !== null && zo !== null) { const dz = Math.abs(zi - zo);
            if (dz > 0.02 + 1e-4) push('D2', 'error', `พื้นห้องส้วมผู้พิการ ${rm.id} ต่างระดับภายนอก ${(dz * 100).toFixed(1)} ซม.`, `ใน +${f2(zi)} / นอก +${f2(zo)} — ต่างเกิน 1.3 ซม. ต้องเป็นทางลาด · ${REF} ข้อ 21(3), ข้อ 7`, [rm.id, o.id], P3);
            else if (dz > 0.013 + 1e-4) push('D2', 'warn', `พื้นห้องส้วมผู้พิการ ${rm.id} ต่างระดับภายนอก ${(dz * 100).toFixed(1)} ซม. > 1.3 ซม.`, `ผ่านเกณฑ์เดิม 2548 (≤ 2 ซม.) แต่ไม่ผ่านฉบับ 2564 · ${REF} ข้อ 7`, [rm.id, o.id], P3);
            else if (dz > 0.0064 + 1e-4) push('D2', 'info', `พื้นห้องส้วมผู้พิการ ${rm.id} ต่างระดับ ${(dz * 1000).toFixed(0)} มม. — ต้องปาดมุม 1:2`, `${REF} ข้อ 7`, [rm.id], P3); }
        });
        const rails = (m.finishes || []).filter(f => /ราว/.test(f.spec || '') && (f.room === rm.use || /พิการ/.test(f.room || '')));
        if (!rails.length) push('D2', 'error', `ห้องส้วมผู้พิการ ${rm.id} ไม่มีราวจับ`, `${REF} ข้อ 21(6)–(8)`, [rm.id], at);
        else if (!rails.some(f => /พับ/.test(f.spec || ''))) push('D2', 'warn', `ห้องส้วมผู้พิการ ${rm.id} ไม่พบราวจับแบบพับเก็บได้`, `ด้านที่ไม่ชิดผนังของโถส้วม ต้องมีราวพับเก็บได้ ห่างขอบโถ 15–20 ซม. ยาว ≥ 55 ซม. · ${REF} ข้อ 21(7)`, [rm.id], at);
      });
      // D3 ข้อ 8 ทางลาด
      const dirv = { '+X': [1, 0], '-X': [-1, 0], '+Y': [0, 1], '-Y': [0, -1] };
      slabs.filter(s => s.ramp && s.polygon && s.polygon.length > 2).forEach(s => {
        const d = dirv[s.ramp.dir] || [1, 0], sd = [-d[1], d[0]], pr = (u) => { const v = s.polygon.map(p => p[0] * u[0] + p[1] * u[1]); return Math.max(...v) - Math.min(...v); };
        const run = pr(d), wid = pr(sd), rise = Math.abs((+s.ramp.high) - (+s.ramp.low)), cen = s.polygon.reduce((a, p) => [a[0] + p[0] / s.polygon.length, a[1] + p[1] / s.polygon.length], [0, 0]), at = [cen[0], cen[1], s.top];
        if (!(rise > 0) || !(run > 0)) return;
        const slope = rise / run, bad = [];
        if (slope > 1 / 12 + 1e-4) bad.push(`ชัน 1:${(1 / slope).toFixed(1)} เกิน 1:12`);
        if (wid < 0.90 - 0.005) bad.push(`กว้าง ${f2(wid)} < 0.90 ม.`);
        if (run > 6.005) bad.push(`ช่วงยาว ${f2(run)} > 6 ม. ต้องมีชานพัก ≥ 1.50 ม.`);
        if (bad.length) push('D3', 'error', `ทางลาด ${s.id} ไม่ผ่านเกณฑ์`, bad.join(' · ') + ` · ${REF} ข้อ 8`, [s.id], at);
        const allTxt = [...(m.finishes || []), ...(m.walls || [])].map(txt).join('\n');
        // ราวจับทางลาด: ข้อความระบุทางลาด หรือราว (place.shape rail) ที่แนวท่ออยู่ห่างขอบทางลาด ≤ 0.30 ม. · นับด้าน (ซ้าย/ขวาของทิศขึ้น)
        const sides = new Set(), cpr = p => (p[0] - cen[0]) * sd[0] + (p[1] - cen[1]) * sd[1];
        (m.finishes || []).forEach(f => (f.place || []).filter(pl => pl.shape === 'rail').forEach(pl => (pl.segs || []).forEach(seg => seg.forEach(q => {
          const near = pointInPoly(q, s.polygon) || Math.min(...edgesOf2(s.polygon).map(([a, b]) => distPtSeg2(q, a, b)[0])) <= 0.30;
          if (near) sides.add(cpr(q) >= 0 ? 'L' : 'R'); }))));
        const txtRail = (m.finishes || []).some(f => /ราว/.test(f.spec || '') && /ทางลาด/.test(txt(f)));
        const hasRail = sides.size >= 2 || (txtRail && !sides.size);
        if (sides.size === 1 && run >= 1.80 - 0.005) push('D3', run >= 2.50 - 0.005 ? 'error' : 'warn', `ทางลาด ${s.id} มีราวจับด้านเดียว — ต้องมีสองด้าน`, `ทางลาดยาว ${f2(run)} ม. ≥ 1.80 ม.${run < 2.50 ? ' · ผ่านเกณฑ์เดิม 2548 แต่ไม่ผ่านฉบับ 2564' : ''} · ${REF} ข้อ 8(7)`, [s.id], at);
        if (run >= 1.80 - 0.005 && !hasRail && sides.size !== 1) push('D3', run >= 2.50 - 0.005 ? 'error' : 'warn', `ทางลาด ${s.id} ยาว ${f2(run)} ม. ไม่มีราวจับ — ต้องมีสองด้าน`,
          `ทางลาดยาว ≥ 1.80 ม. ต้องมีราวจับสองด้าน Ø 3–4 ซม. สูง 0.75–0.90 ม. ยื่นเลยต้น/ปลาย ≥ 30 ซม.${run < 2.50 ? ' · ผ่านเกณฑ์เดิม 2548 (≥ 2.50 ม.) แต่ไม่ผ่านฉบับ 2564' : ''} · ${REF} ข้อ 8(7)`, [s.id], at);
        if (!/คัน|ขอบยก/.test(allTxt)) push('D3', 'warn', `ทางลาด ${s.id} ไม่พบขอบยก`, `ด้านที่ไม่มีผนังต้องมีขอบยก ≥ 10 ซม. + ราวกันตก · ${REF} ข้อ 8(6)`, [s.id], at);
      });
      // D4 ข้อ 9 อาคาร ≥ 2 ชั้น
      const Lc = classify(m);
      if (Lc.storeys >= 2) { const lift = /ลิฟต์|lift|elevator/i.test(JSON.stringify([m.mep || {}, (m.slabs || []).map(s => s.use || ''), m.equipment || []]));
        const rampUp = slabs.some(s => s.ramp && Math.abs(s.ramp.high - s.ramp.low) >= 2.0);
        if (!lift && !rampUp) push('D4', 'error', `อาคาร ${Lc.storeys} ชั้น ไม่มีลิฟต์หรือทางลาดระหว่างชั้น`, `${REF} ข้อ 9 — ลิฟต์ต้องจอดทุกชั้น ห้อง ≥ 1.60×1.40 ม. ประตู ≥ 0.90 ม. (ข้อ 10)`, ['อาคาร'], null); }
      // D5 ข้อ 11 บันได
      stairs.forEach(st => (st.flights || []).forEach((fl, k) => { const rise = (fl.top - fl.bottom) / fl.risers, sum = rise + fl.going, bad = [];
        if (rise > 0.18 + 5e-4) bad.push(`ลูกตั้ง ${(rise * 100).toFixed(1)} > 18 ซม.`);
        if (sum < 0.43 - 5e-4 || sum > 0.48 + 5e-4) bad.push(`ลูกตั้ง + ลูกนอน ${(sum * 100).toFixed(1)} ซม. ไม่อยู่ใน 43–48`);
        if (bad.length) push('D5', 'error', `บันได ${st.id} ช่วงที่ ${k + 1} ไม่ผ่านเกณฑ์ผู้พิการ`, bad.join(' · ') + ` · ราวจับสองข้างเมื่อต่างระดับ ≥ 0.60 ม. · ${REF} ข้อ 11`, [st.id], [fl.start[0], fl.start[1], fl.bottom]); }));
      // D0 รายการที่โมเดลตรวจไม่ได้ — ให้ตรวจในแบบ
      const todo = [];
      if (rooms.length) todo.push('ห้องส้วมผู้พิการ: โถสูง 40–45 ซม. · ราวนอนข้างโถสูง 65–70 ยื่นหน้าโถ 25–30 ซม. + ราวดิ่ง ≥ 60 ซม. · ราวพับห่างขอบโถ 15–20 ยาว ≥ 55 ซม. · อ่างขอบบน 75–80 ซม. ห่างผนัง ≥ 45 ซม. ใต้อ่างโล่ง ก๊อกก้านโยก · สัญญาณแสง+เสียงและปุ่มเรียก · สัญลักษณ์ที่ประตู');
      if (fx.some(f => (ftype[f.type] || {}).kind === 'urinal')) todo.push('ห้องส้วมชาย: โถปัสสาวะสูงไม่เกิน 40 ซม. อย่างน้อย 1 ที่ พร้อมราวจับ (ข้อ 23)');
      if (slabs.some(s => s.ramp)) todo.push('ทางลาด: ที่ว่างหน้าทางลาดบน/ล่าง ≥ 1.50 ม. · ผิวไม่ลื่น · ป้ายทิศทาง/สัญลักษณ์ผู้พิการ');
      todo.push('พื้นผิวต่างสัมผัส (เตือน) ที่ทางขึ้นลงทางลาด/บันได หน้าประตูอาคาร หน้าห้องส้วม (ข้อ 25) · ป้ายขาวบนน้ำเงิน (ข้อ 4–6) · ที่จอดรถผู้พิการ (ข้อ 12–14) · ธรณีประตู ≤ 1.3 ซม. (ข้อ 18)');
      push('D0', 'info', 'สิ่งอำนวยความสะดวกผู้พิการ: รายการที่ต้องตรวจในแบบ (โมเดลไม่มีข้อมูล)', todo.join(' ‖ ') + ` · ${REF}`, ['อาคาร'], null);
    }

    // ---------------- C ความต่อเนื่องของโครงสร้าง
    const supAt = new Set((m.supports || []).map(s => s.node));
    const atNode = {}; members.forEach(x => [x.i, x.j].forEach(n => (atNode[n] = atNode[n] || []).push(x)));
    // C1 เสา: โคนเสาต้องอยู่บนฐานราก หรือมีเสาต่อลงไป
    members.filter(x => x.type === 'column').forEach(x => {
      const lo = nodes[x.i].z <= nodes[x.j].z ? x.i : x.j;
      if (supAt.has(lo)) return;
      const below = (atNode[lo] || []).some(y => y !== x && y.type === 'column' && Math.min(nodes[y.i].z, nodes[y.j].z) < nodes[lo].z - 0.01);
      if (below) return;
      const onBeam = (atNode[lo] || []).some(y => y.type === 'beam' || y.type === 'tie_beam');
      push('C1', onBeam ? 'warn' : 'error', onBeam ? `เสา ${x.id} ตั้งบนคาน (ไม่มีฐานราก)` : `เสา ${x.id} ไม่มีฐานรากหรือที่รองรับ`,
        onBeam ? 'เสาลอย/เสาตั้งบนคาน — ตรวจว่าตั้งใจ และคานรับน้ำหนักจุดได้' : `โคนเสาที่จุด ${lo} ไม่มีฐานรากหรือเสาต่อลง`, [x.id], [nodes[lo].x, nodes[lo].y, nodes[lo].z]);
    });
    // C2 ปลายคาน: ต้องมีเสา/ฐาน หรือคานอื่นที่ปลายเดียวกันซึ่งมีที่รองรับ
    const colNode = new Set(members.filter(x => x.type === 'column').flatMap(x => [x.i, x.j]));
    beams.forEach(({ x }) => [x.i, x.j].forEach(n => {
      if (colNode.has(n) || supAt.has(n)) return;
      const others = (atNode[n] || []).filter(y => y !== x && (y.type === 'beam' || y.type === 'tie_beam'));
      if (others.length >= 2) return;                       // คานต่อเนื่อง/คานซอยรับด้วยคานหลัก
      if (others.length === 1) {
        const y = others[0], ny = nodes[y.i], nz = nodes[y.j], nx = nodes[x.i], nw = nodes[x.j];
        const ux = [nw.x - nx.x, nw.y - nx.y], uy = [nz.x - ny.x, nz.y - ny.y];
        const par = Math.abs(ux[0] * uy[1] - ux[1] * uy[0]) < 1e-6 * Math.hypot(...ux) * Math.hypot(...uy);
        if (!par) return;                                  // คานตั้งฉากรับ = คานซอย
        push('C2', 'warn', `คาน ${x.id} ต่อกับ ${y.id} ที่จุด ${n} โดยไม่มีเสารับ`, 'คานต่อตรงกันกลางช่วงไม่มีเสา — ตรวจว่ามีเสาหรือคานรับจริง', [x.id, y.id], [nodes[n].x, nodes[n].y, nodes[n].z]);
        return;
      }
      const pe = [nodes[n].x, nodes[n].y, nodes[n].z];   // ปลายคานฝากเข้ากลางช่วงคาน/เสาอื่น (คานซอยชนข้างคาน)
      if (boxes.some(o => o.x !== x && ['beam', 'tie_beam', 'column'].includes(o.x.type) && segInBox(pe, add(pe, [0, 0, -0.001]), o.B, 0.01) > 0)) return;
      const far = n === x.i ? x.j : x.i, Lb = Math.hypot(nodes[x.j].x - nodes[x.i].x, nodes[x.j].y - nodes[x.i].y);
      if ((colNode.has(far) || supAt.has(far)) && Lb <= 2.0 && !(atNode[n] || []).some(y => y !== x)) {   // คานยื่นจากเสา ปลายอิสระ
        push('C2', 'info', `คานยื่น ${x.id} ยาว ${f2(Lb)} ม.`, 'ปลายคานยื่นอิสระ — ตรวจว่าตั้งใจเป็นคานยื่น', [x.id], [nodes[n].x, nodes[n].y, nodes[n].z]);
        return;
      }
      push('C2', 'error', `ปลายคาน ${x.id} ไม่มีที่รองรับ`, `จุด ${n} ไม่มีเสา ฐานราก หรือคานอื่น (ถ้าเป็นคานยื่นให้ระบุ type cantilever ภายหลัง)`, [x.id], [nodes[n].x, nodes[n].y, nodes[n].z]);
    }));
    // C3 ผนังต้องมีคานหรือพื้นรองรับ
    (m.walls || []).forEach(w => {
      for (let i = 0; i < w.path.length - 1; i++) {
        const a = w.path[i], b = w.path[i + 1], Lw = Math.hypot(b[0] - a[0], b[1] - a[1]); if (Lw < 0.05) continue;
        if (w.attached) { if (i === 0) push('C3', 'info', `ผนัง ${w.id} เป็นส่วนตกแต่งยึดกับโครงสร้างข้างเคียง`, 'ไม่มีคาน/พื้นรับโดยตรง — ตรวจรายละเอียดการยึด (เหล็กหนวดกุ้ง เสาเอ็น ทับหลัง)', [w.id], [a[0], a[1], w.bottom]); continue; }
        const cov = [];
        // ฐานผนัง = ระดับพื้นห้อง: วางบนคานที่หลังคานต่ำกว่าไม่เกิน 0.13 (Topping พื้นสำเร็จรูป / ชั้นปรับระดับ / พื้นห้องน้ำลดระดับ)
        beams.forEach(bm => { const zt = bm.B.c[2] + bm.B.h[2]; if (Math.abs(zt - w.bottom) > 0.06 && !(zt < w.bottom && w.bottom - zt <= 0.13)) return;
          const na = nodes[bm.x.i], nb = nodes[bm.x.j], ov = colinear(a, b, [na.x, na.y], [nb.x, nb.y], w.t / 2 + bm.B.h[1]); if (ov) cov.push(ov); });
        (m.members || []).forEach(x => { if (x.type !== 'lintel') return;   // วางบนคานเอ็นธรณี (เช่น ผนังบล็อกบนธรณีที่วางบนคาน — Earth 10 ธ.ค. 2569 W-A1)
          const na = nodes[x.i], nb = nodes[x.j]; if (!na || !nb || Math.abs(na.z - w.bottom) > 0.02) return;
          const ov = colinear(a, b, [na.x, na.y], [nb.x, nb.y], w.t / 2 + 0.05); if (ov) cov.push(ov); });
        (m.walls || []).forEach(u => { if (u === w || Math.abs(u.top - w.bottom) > 0.02) return;   // วางบนผนังอีกชิ้น (เช่น ระแนงเหนือผนัง)
          for (let k = 0; k < u.path.length - 1; k++) { const ov = colinear(a, b, u.path[k], u.path[k + 1], (w.t + u.t) / 2); if (ov) cov.push(ov); } });
        cov.sort((p, q) => p[0] - q[0]); let reach = 0; cov.forEach(([s0, s1]) => { if (s0 <= reach + 0.25) reach = Math.max(reach, s1); });
        if (reach >= Lw - 0.25) continue;
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const surfZ = (s2, p) => {   // ผิวพื้นที่จุด p (พื้นทางลาด: ไล่ระดับตามทิศ)
          const r = s2.ramp; if (!r || !r.dir) return s2.top;
          const ax = r.dir.includes('X') ? 0 : 1, vs = s2.polygon.map(q => q[ax]), lo = Math.min(...vs), hi = Math.max(...vs);
          let f = hi > lo ? (p[ax] - lo) / (hi - lo) : 1; if (r.dir[0] === '-') f = 1 - f;
          return r.low + (r.high - r.low) * Math.max(0, Math.min(1, f)); };
        const wb = w.bottom + (w.rise || 0) / 2;   // ผนังเอียง: เทียบที่กึ่งกลาง
        const onSlab = slabs.find(s2 => Math.abs(surfZ(s2, mid) - wb) < 0.06 && pointInPoly(mid, s2.polygon));
        if (onSlab && w.kind === 'rc') continue;   // ผนัง คสล. หล่อเนื้อเดียวกับพื้นที่รองรับ (เช่น กล่องทางลาด) — ไม่ใช่ผนังก่อวางบนพื้น
        if (onSlab) push('C3', onSlab.kind === 'ground' ? 'info' : 'warn', `ผนัง ${w.id} วางบนพื้น ${onSlab.id} โดยไม่มีคานรับ`,
          onSlab.kind === 'ground' ? 'พื้นวางบนดิน — ตรวจการทรุดตัว/ฐานรองผนัง' : 'พื้นต้องออกแบบรับน้ำหนักผนังแบบแนวเส้น หรือเพิ่มคานรับ', [w.id, onSlab.id], [mid[0], mid[1], w.bottom]);
        else push('C3', 'error', `ผนัง ${w.id} ไม่มีคานหรือพื้นรองรับ`, `ระดับใต้ผนัง +${f2(w.bottom)}`, [w.id], [mid[0], mid[1], w.bottom]);
      }
    });
    // C4 ปลายเหล็กรูปพรรณ: ต้องต่อกับชิ้นอื่นหรือวางบนชิ้นอื่น (ปลายยื่นชายคา ปลายแปยื่นปั้นลม และคอร์ดบน Truss ยื่นชายคา ยอมให้)
    const steel = boxes.filter(o => secs[o.x.section] && ['steel', 'cold_formed'].includes(secs[o.x.section].kind));
    const TOUCH = 0.015;   // ระยะที่ถือว่าแตะกัน (วางบน/ชนกัน)
    const endBox = (x, B, n) => {   // กล่องช่วงปลาย 0.10 ม. ของชิ้น (หน้าตัดเต็ม) — ใช้ตรวจว่าปลายวางบน/ชนชิ้นอื่น
      const e = Math.min(0.10, B.h[0]), sgn = x.i === n ? 1 : -1, p = [nodes[n].x, nodes[n].y, nodes[n].z];
      return obb(add(p, mul(B.ax[0], sgn * e)), B.ax, [e, B.h[1], B.h[2]]);
    };
    const joined = (x, n, B) => {   // ปลาย n ของชิ้น x ต่อกับชิ้นอื่น (จุดต่อร่วม · ฐานรองรับ · ฝังอยู่ในชิ้นอื่น เช่น จันทันชนตะเข้ · ปลายวางบน/ชนชิ้นอื่น เช่น อะเสวางบนหัวเสา)
      if ((atNode[n] || []).length > 1 || supAt.has(n)) return true;
      const p = [nodes[n].x, nodes[n].y, nodes[n].z];
      if (boxes.some(o => o.x !== x && segInBox(p, add(p, [0, 0, 0.01]), o.B, 0.01) > 0)) return true;
      const E = endBox(x, B, n);
      return boxes.some(o => o.x !== x && boxOverlap(E, o.B) > -TOUCH);
    };
    steel.forEach(({ x, B }) => [x.i, x.j].forEach(n => {
      if (joined(x, n, B)) return;
      const p = [nodes[n].x, nodes[n].y, nodes[n].z];
      // ปลายยื่น: ปลายอีกข้างต่อแล้ว หรือชิ้นนี้วางพาด/แตะชิ้นอื่นอยู่ระหว่างทาง (เช่น อะเสยื่นเลยหัวเสาสองข้าง คอร์ดบนยื่นชายคาสองข้าง)
      const along = joined(x, x.i === n ? x.j : x.i, B) || boxes.some(o => o.x !== x && boxOverlap(B, o.B) > -TOUCH);
      if (along && ['rafter', 'purlin', 'truss_chord', 'steel_beam', 'hip', 'valley'].includes(x.type)) return;   // ปลายยื่นชายคา (จันทัน แป คอร์ดบน อะเสยื่น ตะเข้สัน/ตะเข้รางถึงมุมชายคา)
      push('C4', 'warn', `ปลาย ${x.type} ${x.id} ไม่ต่อกับชิ้นใด`, `จุด ${n}`, [x.id], p);
    }));

    const order = { error: 0, warn: 1, info: 2 };
    return out.sort((a, b) => order[a.sev] - order[b.sev] || a.code.localeCompare(b.code));
  }
  function dia(s) {   // '4"' → 0.1016 ม., '110' → 0.11 ม.
    const t = String(s || ''); const m = t.match(/([\d.]+)\s*\/\s*([\d.]+)/), w = t.match(/^([\d.]+)\s*(?:-\s*([\d.]+)\s*\/\s*([\d.]+))?/);
    if (t.includes('"')) { if (m && !/^\d+\s*-/.test(t) && t.indexOf('/') < t.indexOf('"')) { const whole = t.match(/^(\d+)\s+/); return ((whole ? +whole[1] : 0) + (+m[1] / +m[2])) * 0.0254; } return (w ? +w[1] : 1) * 0.0254; }
    return w ? +w[1] / 1000 : 0.05;
  }
  // ---------------------------------------------------------------- ประเภทอาคารตามกฎหมาย (พ.ร.บ.ควบคุมอาคาร 2522 ม.4 · กฎกระทรวง 55 ข้อ 1, 15, 27)
  // ใช้เฉพาะข้อมูลในโมเดล ไม่ต้องมีข้อมูลที่ดิน · ประเภทที่ขึ้นกับการใช้งาน (สาธารณะ/ชุมนุมคน) แสดงเป็นหมายเหตุ
  const polyArea = P => Math.abs(P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  function classify(m) {
    const lv = m.levels || [], GL = ((lv.find(l => l.name === 'GL') || { z: 0 }).z) || 0;
    const roofs = m.roofs || [], flat = roofs.length ? roofs.every(r => r.form === 'flat') : true;
    const isDeck = s => /roof|ดาดฟ้า/i.test(String(s.level || '')) || s.kind === 'roof';
    const slabs = (m.slabs || []).filter(s => s.polygon && s.polygon.length > 2);
    const floors = slabs.filter(s => !isDeck(s)), decks = slabs.filter(isDeck);
    const wallTop = Math.max(-Infinity, ...(m.walls || []).map(w => +w.top).filter(isFinite));
    const eave = Math.max(-Infinity, ...roofs.map(r => +r.eave).filter(isFinite));
    let H, how;
    if (!flat) { const t = isFinite(wallTop) ? wallTop : eave; H = t - GL; how = (isFinite(wallTop) ? 'ยอดผนังชั้นสูงสุด' : 'ระดับชายคา') + ' (หลังคาจั่ว/ปั้นหยา)'; }
    else { const t = Math.max(-Infinity, ...decks.map(s => +s.top), ...floors.map(s => +s.top)); H = t - GL; how = 'พื้นดาดฟ้า (หลังคาแบน)'; }
    // ชั้น = พื้นที่ใช้งาน (Earth 25 พ.ย. 2569): ไม่นับพื้นใต้ GL (ถัง/บ่อ), ทางลาด/ชานพักทางลาด, ค.ส.ล.รัดฝาถัง · ทางเดินรอบอาคารนับพื้นที่
    // ใช้ slab.storey (ผู้อ่านแบบใส่ตามแปลนชั้นที่อ่าน) ถ้ามี · ไม่มี → พื้นระดับต่างกัน < 2.00 ม. เป็นชั้นเดียวกัน
    const used = floors.filter(s => isUseFloor(s, GL)), byLevel = {};
    if (used.some(s => Number.isInteger(s.storey))) used.forEach(s => { const k = 'ชั้น ' + (Number.isInteger(s.storey) ? s.storey : 1); byLevel[k] = (byLevel[k] || 0) + polyArea(s.polygon); });
    else { let base = null, n = 0; [...used].sort((a, b) => a.top - b.top).forEach(s => { if (base === null || s.top - base >= 2.0) { base = s.top; n++; }
      byLevel['ชั้น ' + n] = (byLevel['ชั้น ' + n] || 0) + polyArea(s.polygon); }); }
    const storeys = Object.keys(byLevel).length, areaTotal = r2(Object.values(byLevel).reduce((a, b) => a + b, 0)), areaMax = r2(Math.max(0, ...Object.values(byLevel)));
    const deckArea = r2(decks.reduce((a, s) => a + polyArea(s.polygon), 0));
    // ช่วงยาวสุด: คาน/โครงข้อหมุน = ระยะราบระหว่างปลาย · โครงหลังคา = ความกว้างหลังคาตั้งฉากสัน หักชายคา (สมมติไม่มีจุดรองรับกลาง)
    const nodes = Object.fromEntries((m.nodes || []).map(n => [n.id, n]));
    let span = 0, spanId = '';
    (m.members || []).filter(x => ['beam', 'tie_beam', 'truss'].includes(x.type) && nodes[x.i] && nodes[x.j]).forEach(x => {
      const a = nodes[x.i], b = nodes[x.j], L = Math.hypot(b.x - a.x, b.y - a.y); if (L > span) { span = L; spanId = x.id; } });
    let roofSpan = 0, roofId = '';
    roofs.forEach(r => { if (!r.outline || r.form === 'flat') return; const xs = r.outline.map(p => p[0]), ys = r.outline.map(p => p[1]);
      const wx = Math.max(...xs) - Math.min(...xs), wy = Math.max(...ys) - Math.min(...ys), oh = 2 * (+r.overhang || 0);
      const w = r.form === 'gable' || r.form === 'shed' || r.form === 'curved' ? (r.ridge === 'Y' ? wx : wy) - oh : Math.min(wx, wy) - oh; if (w > roofSpan) { roofSpan = w; roofId = r.id; } });
    H = r2(H); span = r2(span); roofSpan = r2(roofSpan);
    const use = String((m.meta || {}).occupancy || ''), owner = String((m.meta || {}).owner || '');
    const assembly = /หอประชุม|โรงมหรสพ|อัฒจันทร์|หอสมุด|หอศิลป์|พิพิธภัณฑ์|ศาสนสถาน|โรงแรม|โรงพยาบาล|สถานศึกษา|ตลาด|ห้าง|สนามกีฬา|ศูนย์การค้า/.test(use);
    const items = [];
    const add = (law, name, yes, why, note) => items.push({ law, name, yes, why, note: note || '' });
    add('พ.ร.บ. ม.4', 'อาคารสูง (≥ 23 ม.)', H >= 23, `สูง ${H.toFixed(2)} ม. วัดถึง${how}`);
    add('พ.ร.บ. ม.4', 'อาคารขนาดใหญ่พิเศษ (พื้นที่รวม ≥ 10,000 ตร.ม.)', areaTotal >= 10000, `พื้นที่รวม ${areaTotal.toLocaleString()} ตร.ม.`);
    const big = areaTotal > 2000 || areaMax > 2000 || (H >= 15 && (areaTotal > 1000 || areaMax > 1000));
    add('กฎ 55 ข้อ 1', 'อาคารขนาดใหญ่ (> 2,000 ตร.ม. หรือ สูง ≥ 15 ม. และ > 1,000 ตร.ม.)', big, `พื้นที่รวม ${areaTotal.toLocaleString()} · ชั้นมากสุด ${areaMax.toLocaleString()} ตร.ม. · สูง ${H.toFixed(2)} ม.`);
    const spec = H > 15 || span > 10 || roofSpan > 10 || /หอประชุม|โรงมหรสพ|อัฒจันทร์|หอสมุด|หอศิลป์|พิพิธภัณฑ์|ศาสนสถาน/.test(use);
    add('กฎ 55 ข้อ 1', 'อาคารพิเศษ (ก) ใช้งานพิเศษ / (ค) สูง > 15 ม. หรือ ช่วงโครงสร้าง/โครงหลังคา > 10 ม.', spec,
      `สูง ${H.toFixed(2)} ม. · ช่วงคานยาวสุด ${span.toFixed(2)} ม.${spanId ? ' (' + spanId + ')' : ''} · ช่วงโครงหลังคา ${roofSpan.toFixed(2)} ม.${roofId ? ' (' + roofId + ')' : ''}`,
      roofSpan > 8 && roofSpan <= 10 ? 'ช่วงโครงหลังคาใกล้ 10 ม. — ช่วงคิดแบบไม่มีจุดรองรับกลาง ตรวจกับแบบ' : 'ช่วงโครงหลังคาคิดจากความกว้างหลังคาตั้งฉากสัน หักชายคา (ไม่มีจุดรองรับกลาง)');
    add('กฎ 55 ข้อ 15', 'ต้องใช้วัสดุทนไฟ (เสา คาน พื้น บันได ผนัง)', storeys >= 3 || big || assembly, `${storeys} ชั้น · การใช้: ${use || 'ไม่ระบุ'}`, 'บังคับเมื่อสูง ≥ 3 ชั้น อาคารขนาดใหญ่ หรือ โรงมหรสพ หอประชุม โรงแรม โรงพยาบาล หอสมุด ห้างฯ ฯลฯ');
    add('กฎ 55 ข้อ 27', 'ต้องมีบันไดหนีไฟ', (storeys >= 4 && H <= 23) || (storeys === 3 && deckArea > 16), `${storeys} ชั้น · ดาดฟ้า ${deckArea} ตร.ม.`, '≥ 4 ชั้นและสูง ≤ 23 ม. หรือ 3 ชั้นมีดาดฟ้า > 16 ตร.ม.');
    add('พ.ร.บ. ม.4', 'อาคารชุมนุมคน (≥ 1,000 ตร.ม. หรือ ≥ 500 คน)', assembly && areaTotal >= 1000, `การใช้: ${use || 'ไม่ระบุ'}`, 'ขึ้นกับการใช้งานและจำนวนคน — ตรวจเอง');
    const gov = /เทศบาล|อบต|อบจ|องค์การบริหารส่วน|กรม|กระทรวง|ราชการ/.test(owner);
    const notes = [
      'ม.21: ก่อสร้าง/ดัดแปลง/เคลื่อนย้ายต้องขออนุญาต หรือแจ้งตาม ม.39 ทวิ',
      'ม.39 ทวิ (แจ้งแทนขออนุญาต): ระบุผู้ออกแบบ (สถาปนิก/วิศวกรควบคุม) และผู้ควบคุมงานที่มีใบอนุญาต พร้อมสำเนาใบอนุญาต แผนผังบริเวณ แบบแปลน รายการประกอบแบบ และรายการคำนวณที่ลงนาม',
      'ม.21 ทวิ: อาคารชนิดที่กฎกระทรวงกำหนดต้องตรวจสอบงานออกแบบและคำนวณโครงสร้าง',
    ];
    if (gov) notes.unshift(`เจ้าของ: ${owner} — ม.7 รัฐมนตรีออกกฎกระทรวงยกเว้น/ผ่อนผัน/กำหนดเงื่อนไขสำหรับอาคารของราชการส่วนท้องถิ่นที่ใช้ในราชการหรือสาธารณประโยชน์ได้ ตรวจกฎกระทรวงที่ออกตาม ม.7 ก่อนสรุป`);
    if ((m.demolition || []).length) notes.push('ม.22: มีงานรื้อถอน — ต้องขออนุญาตถ้าอาคารที่รื้อสูง > 15 ม. และห่างอาคารอื่น/ที่สาธารณะน้อยกว่าความสูง หรือห่าง < 2 ม. (ตรวจระยะหน้างาน)');
    return { H, how, storeys, areaTotal, areaMax, deckArea, span, spanId, roofSpan, roofId, use, items, notes };
  }
  // ---------------------------------------------------------------- กฎกระทรวง 55: ที่ว่าง (ข้อ 33) ร่นแนวถนน (ข้อ 41) แหล่งน้ำ (ข้อ 42) ความสูงกับถนน (ข้อ 44–46) ช่องเปิดห่างเขตที่ดิน (ข้อ 50)
  // cfg = { boundary: [[x,y]] | null, landArea, use: 'res'|'public'|'commercial'|'other', roads: [{edge, width}], waters: [{edge, width, kind: 'canal'|'large'}], coverExtra, off: {c33,c41,c42,c44,c45,c50} }
  // ผลแต่ละข้อ: pass / fail / missing (ข้อมูลไม่ครบ — ไม่ตัดสิน) / off (ผู้ใช้เลือกไม่คิด) / na (ไม่บังคับกับอาคารนี้)
  const d2 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  function ptSeg(p, a, b) { const vx = b[0] - a[0], vy = b[1] - a[1], L = vx * vx + vy * vy; let t = L ? ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / L : 0; t = Math.max(0, Math.min(1, t)); return d2(p, [a[0] + t * vx, a[1] + t * vy]); }
  function segSeg(a, b, c, d) {
    const cr = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const o1 = cr(a, b, c), o2 = cr(a, b, d), o3 = cr(c, d, a), o4 = cr(c, d, b);
    if (o1 * o2 < 0 && o3 * o4 < 0) return 0;
    return Math.min(ptSeg(a, c, d), ptSeg(b, c, d), ptSeg(c, a, b), ptSeg(d, a, b));
  }
  const edgesOf = P => P.map((p, i) => [p, P[(i + 1) % P.length]]);
  function edgeLabel(P, i) {
    const [a, b] = edgesOf(P)[i], cx = P.reduce((s, p) => s + p[0], 0) / P.length, cy = P.reduce((s, p) => s + p[1], 0) / P.length;
    let nx = b[1] - a[1], ny = -(b[0] - a[0]); const mx = (a[0] + b[0]) / 2 - cx, my = (a[1] + b[1]) / 2 - cy; if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
    const dir = Math.abs(nx) > Math.abs(ny) ? (nx > 0 ? 'ตะวันออก' : 'ตะวันตก') : (ny > 0 ? 'เหนือ' : 'ใต้');
    return `ด้าน ${i + 1}: ทิศ${dir} (ยาว ${d2(a, b).toFixed(1)} ม.)`;
  }
  /** แนวอาคาร = ผนัง เสา พื้น (ไม่รวมชายคา) เป็นชุดเส้น 2 มิติ */
  function buildingLines(m) {
    const segs = [], nodes = Object.fromEntries((m.nodes || []).map(n => [n.id, n]));
    (m.walls || []).forEach(w => edgesOf(w.path || []).slice(0, Math.max(0, (w.path || []).length - 1)).forEach(e => segs.push({ e, id: w.id })));
    (m.slabs || []).forEach(s => (s.polygon && s.polygon.length > 2) && edgesOf(s.polygon).forEach(e => segs.push({ e, id: s.id })));
    (m.members || []).filter(x => x.type === 'column' && nodes[x.i]).forEach(x => { const n = nodes[x.i]; segs.push({ e: [[n.x, n.y], [n.x, n.y]], id: x.id }); });
    return segs;
  }
  function siteCheck(m, cfg, L) {
    cfg = cfg || {}; L = L || classify(m); const off = cfg.off || {}, out = [];
    const B = cfg.boundary && cfg.boundary.length > 2 ? cfg.boundary : null, E = B ? edgesOf(B) : [];
    const use = cfg.use || 'other', H = L.H, lines = buildingLines(m);
    const distTo = e => lines.reduce((o, s) => { const d = segSeg(s.e[0], s.e[1], e[0], e[1]); return d < o.d ? { d, id: s.id } : o; }, { d: Infinity, id: '' });
    const row = (code, title, status, detail, need) => out.push({ code, title, status, detail, need: need || '' });
    // ข้อ 33
    if (off.c33) row('ข้อ 33', 'ที่ว่างรอบอาคาร', 'off', 'ผู้ใช้เลือกไม่คิดข้อนี้');
    else {
      const land = B ? polyArea(B) : (+cfg.landArea || 0);
      const roofA = (m.roofs || []).reduce((a, r) => a + (r.outline ? polyArea(r.outline) : 0), 0);
      const covered = (roofA || L.areaMax) + (+cfg.coverExtra || 0), ratio = use === 'res' ? 0.30 : 0.10, need = r2(ratio * L.areaMax);
      if (!land) row('ข้อ 33', 'ที่ว่างรอบอาคาร', 'missing', 'ไม่มีขนาดที่ดิน', 'ใช้เขตที่ดินจากโมเดล หรือกรอกพื้นที่ดิน');
      else { const open = r2(land - covered); row('ข้อ 33', `ที่ว่าง ≥ ${ratio * 100}% ของพื้นที่ชั้นที่มากที่สุด`, open >= need ? 'pass' : 'fail',
        `ที่ดิน ${r2(land)} − ปกคลุม ${r2(covered)} (หลังคา${cfg.coverExtra ? ' + อื่น ' + cfg.coverExtra : ''}) = ที่ว่าง ${open} ตร.ม. · ต้องการ ${need} ตร.ม. (${ratio * 100}% × ${L.areaMax})`); }
    }
    // ข้อ 41 / 44: ถนนสาธารณะ
    const roads = (cfg.roads || []).filter(r => r && +r.width > 0 && E[+r.edge]);
    const big = L.storeys > 2 || H > 8 || ['public', 'commercial'].includes(use);
    // ข้อ 45/46: ถนนสองสายขนาดไม่เท่ากัน (ขนาบ = ด้านตรงข้ามขนานกัน · หัวมุม = ด้านติดกัน) — ความสูงวัดถึงเขตฝั่งตรงข้ามของสายที่กว้างกว่า
    const pts = lines.flatMap(x => x.e), uv = e => { const dx = e[1][0] - e[0][0], dy = e[1][1] - e[0][1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
    const lineDist = (p, e) => { const u = uv(e); return Math.abs((p[0] - e[0][0]) * u[1] - (p[1] - e[0][1]) * u[0]); };
    const along = e => { const u = uv(e), pr = pts.map(p => p[0] * u[0] + p[1] * u[1]); return pr.length ? Math.max(...pr) - Math.min(...pr) : 0; };
    let two = null;
    if (roads.length >= 2) {
      const srt = roads.slice().sort((a, b) => +b.width - +a.width), wide = srt[0], narrow = srt.find(r => +r.width < +wide.width);
      if (narrow) {
        const ew = E[+wide.edge], en = E[+narrow.edge], cos = Math.abs(uv(ew)[0] * uv(en)[0] + uv(ew)[1] * uv(en)[1]);
        if (cos > 0.9) { const gap = r2(lineDist([(en[0][0] + en[1][0]) / 2, (en[0][1] + en[1][1]) / 2], ew)), bw = r2(along(ew)); two = { kind: 45, wide, narrow, gap, bw, applies: gap <= 60 && bw <= 60 }; }
        else if (cos < 0.5) two = { kind: 46, wide, narrow, ln: r2(along(en)), applies: true };
      }
    }
    const viaTwo = two && two.applies && !off.c45 ? two.narrow : null;
    ['c41', 'c44'].forEach(k => {
      const code = k === 'c41' ? 'ข้อ 41' : 'ข้อ 44', title = k === 'c41' ? 'ร่นแนวอาคารจากถนนสาธารณะ' : 'ความสูงอาคาร ≤ 2 เท่าของระยะถึงเขตฝั่งตรงข้ามถนน';
      if (off[k]) return row(code, title, 'off', 'ผู้ใช้เลือกไม่คิดข้อนี้');
      if (!B) return row(code, title, 'missing', 'ไม่มีเขตที่ดิน', 'ใช้เขตที่ดินจากโมเดล');
      if (!roads.length) return row(code, title, 'missing', 'ยังไม่ระบุถนนสาธารณะ', 'เพิ่มถนน: เลือกด้านเขตที่ดินที่ติดถนน + ความกว้าง');
      roads.forEach(r => {
        const w = +r.width, dd = distTo(E[+r.edge]), d = r2(dd.d), lbl = edgeLabel(B, +r.edge) + ` ถนนกว้าง ${w} ม.`;
        if (k === 'c41') {
          let need, ref, ok;
          if (big && w < 10) { need = 6; ref = 'ห่างกึ่งกลางถนน'; ok = d + w / 2 >= 6; }
          else if (big && w <= 20) { need = r2(w / 10); ref = 'ห่างเขตถนน'; ok = d >= need; }
          else if (big) { need = 2; ref = 'ห่างเขตถนน'; ok = d >= 2; }
          else if (w < 6) { need = 3; ref = 'ห่างกึ่งกลางถนน'; ok = d + w / 2 >= 3; }
          else return row(code, title, 'na', `${lbl}: อาคารไม่เกิน 2 ชั้น/8 ม. และไม่ใช่อาคารสาธารณะ/พาณิชย์ ถนน ≥ 6 ม. — ข้อ 41 ไม่กำหนดระยะ`);
          const have = ref === 'ห่างกึ่งกลางถนน' ? r2(d + w / 2) : d;
          row(code, title, ok ? 'pass' : 'fail', `${lbl}: แนวอาคาร (${dd.id}) ${ref} ${have} ม. · ต้อง ≥ ${need} ม.${big ? ' (อาคาร > 2 ชั้น/> 8 ม./สาธารณะ/พาณิชย์)' : ''}`);
        } else {
          if (r === viaTwo) return row(code, title, 'na', `${lbl}: ใช้ข้อ ${two.kind} แทน (วัดถึงเขตฝั่งตรงข้ามของถนนสายที่กว้างกว่า)`);
          const lim = r2(2 * (d + w)); row(code, title, H <= lim ? 'pass' : 'fail', `${lbl}: สูง ${H.toFixed(2)} ม. · ระยะถึงเขตฝั่งตรงข้าม ${r2(d + w)} ม. → สูงได้ ≤ ${lim} ม.`);
        }
      });
    });
    // ข้อ 43: อาคารตามข้อ 41/42 — ส่วนต่ำสุดของกันสาด/ส่วนยื่น สูงจากทางเท้า ≥ 3.25 ม. (ไม่นับส่วนตกแต่งยื่น ≤ 0.50 ม.) + รางน้ำลงท่อสาธารณะ · โมเดลไม่มีระดับทางเท้า ใช้ GL
    const T43 = 'กันสาด/ชายคายื่นด้านถนน สูง ≥ 3.25 ม.', GL43 = glOf(m);
    if (off.c43) row('ข้อ 43', T43, 'off', 'ผู้ใช้เลือกไม่คิดข้อนี้');
    else if (!B || !roads.length) row('ข้อ 43', T43, 'missing', !B ? 'ไม่มีเขตที่ดิน' : 'ยังไม่ระบุถนนสาธารณะ', !B ? 'ใช้เขตที่ดินจากโมเดล' : 'เพิ่มถนน');
    else {
      const hits = [];
      const r41 = roads.filter(r => big || +r.width < 6);   // ข้อ 43 ใช้กับอาคารตามข้อ 41/42 (ถนนที่ข้อ 41 กำหนดระยะร่น)
      r41.forEach(r => { const e = E[+r.edge], dl = distTo(e).d;
        (m.roofs || []).forEach(rf => { if (!rf.outline || !isFinite(+rf.eave)) return;
          const dr = Math.min(...edgesOf(rf.outline).map(s => segSeg(s[0], s[1], e[0], e[1])));
          if (dr < dl - 0.50) hits.push({ id: rf.id, h: r2(+rf.eave - GL43), lbl: edgeLabel(B, +r.edge), dr: r2(dr), dl: r2(dl) }); }); });
      if (!r41.length) row('ข้อ 43', T43, 'na', 'ถนนทุกสายข้อ 41 ไม่กำหนดระยะร่น (อาคาร ≤ 2 ชั้น/8 ม. ไม่ใช่สาธารณะ/พาณิชย์ ถนน ≥ 6 ม.)');
      else if (!hits.length) row('ข้อ 43', T43, 'na', 'ไม่มีหลังคา/กันสาดยื่นเลยแนวอาคารเข้าหาถนนเกิน 0.50 ม.');
      else { const bad = hits.filter(h => h.h < 3.25 - 0.005), w = (bad[0] || hits.reduce((a, b) => (b.h < a.h ? b : a)));
        row('ข้อ 43', T43, bad.length ? 'fail' : 'pass', `${w.lbl}: ${w.id} ชายคาสูง ${w.h} ม. จากพื้นดิน · ยื่นถึง ${w.dr} ม. จากเขตถนน (แนวอาคาร ${w.dl} ม.)${bad.length > 1 ? ` · ไม่ผ่าน ${bad.length} หลัง` : ''} · วัดจาก GL แทนระดับทางเท้า (ทางเท้าสูงกว่า GL ให้หักเพิ่ม) · ต้องมีรางน้ำ/ท่อลงจากชายคาสู่ท่อระบายสาธารณะ`); }
    }
    // ข้อ 42: แหล่งน้ำสาธารณะ — กว้าง < 10 ม. ร่น ≥ 3 ม. · ≥ 10 ม. ร่น ≥ 6 ม. · บึง ทะเลสาบ ทะเล ร่น ≥ 12 ม. (เว้น สะพาน เขื่อน รั้ว ท่าเรือ ป้าย ที่จอดรถ)
    const waters = (cfg.waters || []).filter(x => x && E[+x.edge] && (x.kind === 'large' || +x.width > 0));
    const T42 = 'ร่นแนวอาคารจากแหล่งน้ำสาธารณะ';
    if (off.c42) row('ข้อ 42', T42, 'off', 'ผู้ใช้เลือกไม่คิดข้อนี้');
    else if (!B) row('ข้อ 42', T42, (cfg.waters || []).length ? 'missing' : 'na', (cfg.waters || []).length ? 'ไม่มีเขตที่ดิน' : 'ไม่ได้ระบุแหล่งน้ำสาธารณะติดที่ดิน', (cfg.waters || []).length ? 'ใช้เขตที่ดินจากโมเดล' : '');
    else if (!waters.length) row('ข้อ 42', T42, (cfg.waters || []).length ? 'missing' : 'na', (cfg.waters || []).length ? 'ยังไม่ใส่ความกว้างแหล่งน้ำ' : 'ไม่ได้ระบุแหล่งน้ำสาธารณะติดที่ดิน (ถ้ามี ให้เพิ่ม)', (cfg.waters || []).length ? 'กรอกความกว้าง หรือเลือกชนิด บึง/ทะเลสาบ/ทะเล' : '');
    else waters.forEach(x => {
      const big = x.kind === 'large', need = big ? 12 : (+x.width < 10 ? 3 : 6), dd = distTo(E[+x.edge]), d = r2(dd.d);
      const lbl = edgeLabel(B, +x.edge) + (big ? ' บึง/ทะเลสาบ/ทะเล' : ` แหล่งน้ำกว้าง ${+x.width} ม.`);
      row('ข้อ 42', T42, d >= need ? 'pass' : 'fail', `${lbl}: แนวอาคาร (${dd.id}) ห่างเขตแหล่งน้ำ ${d} ม. · ต้อง ≥ ${need} ม.`);
    });
    // ข้อ 45 / 46
    if (off.c45) row('ข้อ 45/46', 'อาคารติดถนนสาธารณะสองสายขนาดไม่เท่ากัน', 'off', 'ผู้ใช้เลือกไม่คิดข้อนี้');
    else if (!two) row('ข้อ 45/46', 'อาคารติดถนนสาธารณะสองสายขนาดไม่เท่ากัน', 'na', roads.length >= 2 ? 'ถนนกว้างเท่ากัน หรือแนวถนนไม่ใช่ด้านตรงข้าม/หัวมุม' : 'ไม่มีถนนสาธารณะสองสาย');
    else {
      const ww = +two.wide.width, dw = distTo(E[+two.wide.edge]), lim = r2(2 * (r2(dw.d) + ww)), hOk = H <= lim;
      const hTxt = `สูง ${H.toFixed(2)} ม. · ระยะถึงเขตฝั่งตรงข้ามถนนกว้าง ${ww} ม. ${r2(r2(dw.d) + ww)} ม. → สูงได้ ≤ ${lim} ม.`;
      if (two.kind === 45) {
        if (!two.applies) row('ข้อ 45', 'ถนนสองสายขนาบ ขนาดไม่เท่ากัน', 'na', `ระยะระหว่างถนน ${two.gap} ม. · อาคารกว้างตามถนนสายกว้าง ${two.bw} ม. — เกิน 60 ม. ไม่เข้าข้อ 45 ใช้ข้อ 44 รายถนน`);
        else row('ข้อ 45', 'ถนนสองสายขนาบ ขนาดไม่เท่ากัน (ระยะ ≤ 60 ม.)', hOk ? 'pass' : 'fail', `${hTxt} · ระยะระหว่างถนน ${two.gap} ม. · อาคารกว้างตามถนนสายกว้าง ${two.bw} ม.`);
      } else {
        const lOk = two.ln <= 60;
        row('ข้อ 46', 'อาคารหัวมุมถนนสองสายขนาดไม่เท่ากัน', hOk && lOk ? 'pass' : 'fail', `${hTxt} · ยาวตามถนนสายแคบ ${two.ln} ม. ต้อง ≤ 60 ม. (ห้องแถว/ตึกแถว ≤ 15 ม.)`);
      }
    }
    // ข้อ 50
    if (off.c50) row('ข้อ 50', 'ผนังมีช่องเปิด/ระเบียงห่างเขตที่ดิน', 'off', 'ผู้ใช้เลือกไม่คิดข้อนี้');
    else if (!B) row('ข้อ 50', 'ผนังมีช่องเปิดห่างเขตที่ดิน', 'missing', 'ไม่มีเขตที่ดิน', 'ใช้เขตที่ดินจากโมเดล');
    else if (H >= 23) row('ข้อ 50', 'ผนังมีช่องเปิดห่างเขตที่ดิน', 'na', `สูง ${H.toFixed(2)} ม. ≥ 23 ม. — ใช้กฎกระทรวงอาคารสูง`);
    else {
      const need = H <= 9 ? 2 : 3, withOpen = new Set((m.openings || []).map(o => o.wall));
      let worst = null, nFail = 0;
      (m.walls || []).forEach(w => {
        const segs = edgesOf(w.path || []).slice(0, Math.max(0, (w.path || []).length - 1)); if (!segs.length) return;
        const d = r2(Math.min(...segs.flatMap(s => E.map(e => segSeg(s[0], s[1], e[0], e[1]))))), op = withOpen.has(w.id);
        const bad = op ? d < need : (d > 0 && d < 0.5);
        if (bad) nFail++;
        if (!worst || (bad && !worst.bad) || (bad === worst.bad && d < worst.d)) worst = { id: w.id, d, op, bad };
      });
      // ระเบียง (พื้นที่ใช้งานมีคำว่า ระเบียง) ต้องห่างเขตเท่าผนังมีช่องเปิด — ไม่มีข้อยกเว้นผนังทึบ
      const GL50 = glOf(m);
      (m.slabs || []).filter(s => /ระเบียง/.test(String(s.use || '')) && s.polygon && s.polygon.length > 2 && s.top > GL50 - 0.3).forEach(s => {
        const d = r2(Math.min(...edgesOf(s.polygon).flatMap(a => E.map(e => segSeg(a[0], a[1], e[0], e[1]))))), bad = d < need;
        if (bad) nFail++;
        if (!worst || (bad && !worst.bad) || (bad === worst.bad && d < worst.d)) worst = { id: s.id, d, op: true, bad, bal: true };
      });
      if (!worst) row('ข้อ 50', 'ผนังมีช่องเปิดห่างเขตที่ดิน', 'missing', 'ไม่มีผนังในโมเดล');
      else row('ข้อ 50', `ผนังมีช่องเปิดห่างเขตที่ดิน ≥ ${need} ม. (สูง ${H <= 9 ? '≤ 9' : '9–23'} ม.)`, nFail ? 'fail' : 'pass',
        nFail ? `${nFail} ผนัง/ระเบียงไม่ผ่าน · เช่น ${worst.id} ${worst.bal ? 'ระเบียง' : worst.op ? 'มีช่องเปิด' : 'ผนังทึบ'} ห่างเขต ${worst.d} ม. (ผนังทึบห่างได้ ≥ 0.50 ม. หรือชิดเขตถ้าสูง ≤ 15 ม. + หนังสือยินยอม · ระเบียงไม่มีข้อยกเว้น)`
          : `ใกล้เขตที่สุด ${worst.id} ห่าง ${worst.d} ม.${worst.bal ? ' (ระเบียง)' : worst.op ? ' (มีช่องเปิด)' : ' (ผนังทึบ)'} · ระเบียง = พื้นที่การใช้งานมีคำว่า "ระเบียง"`);
    }
    return out;
  }

  // ตารางตรวจกฎหมายรายข้อ (M5 ก้อน 3) — สรุปจากผล check() ชุดเดียวกับรายการ Clash ไม่คำนวณซ้ำ
  // สถานะ: fail ไม่ผ่าน (มี error) · note ข้อสังเกต (มี warn) · pass ผ่าน · na ไม่บังคับ/ไม่มีชิ้นส่วน · manual ตรวจในแบบ
  // ack = ชุด key ที่ผู้ใช้ "ยอมรับ" แล้ว — ไม่นับเป็นปัญหา แต่บอกจำนวน
  function lawTable(m, opts, res, ack) {
    opts = Object.assign({ buildingType: (m.meta && m.meta.building_type) || 'public' }, opts || {});
    res = res || check(m, opts); ack = ack || {};
    const resi = opts.buildingType === 'residential', L = classify(m), GL = glOf(m), slabs = (m.slabs || []).filter(s => s.polygon && s.polygon.length > 2);
    const rows = [], row = (law, code, title, codes, n, naWhy, extra) => {
      const hit = res.filter(x => codes.includes(x.code)), live = hit.filter(x => !ack[x.key]), nAck = hit.length - live.length;
      let status, detail;
      if (naWhy) { status = 'na'; detail = naWhy; }
      else if (live.some(x => x.sev === 'error')) status = 'fail';
      else if (live.some(x => x.sev === 'warn')) status = 'note';
      else status = 'pass';
      if (!naWhy) { const bad = live.filter(x => x.sev !== 'info');
        detail = (n ? `ตรวจ ${n} · ` : '') + (bad.length ? bad.slice(0, 3).map(x => x.title).join(' · ') + (bad.length > 3 ? ` · และอีก ${bad.length - 3}` : '') : 'ไม่พบปัญหา') + (extra || ''); }
      if (nAck) detail += ` · ยอมรับแล้ว ${nAck}`;
      rows.push({ law, code, title, status, detail, codes, n: live.filter(x => x.sev !== 'info').length });
    };
    const L55 = 'กฎ 55', use = re => slabs.filter(s => re.test(String(s.use || '')));
    const bed = use(/ห้องนอน/), corr = slabs.filter(s => RE_CORRIDOR.test(String(s.use || '')) && !RE_CORR_OUT.test(String(s.use || '')));
    const room22 = slabs.filter(s => s.use && isUseFloor(s, GL) && !RE_CORR_OUT.test(s.use)), stairs = m.stairs || [];
    row(L55, 'ข้อ 20', 'ห้องนอน ด้านแคบ ≥ 2.50 ม. พื้นที่ ≥ 8 ตร.ม.', ['B5'], bed.length, bed.length ? '' : 'ไม่มีพื้นที่การใช้งานเป็นห้องนอน');
    row(L55, 'ข้อ 21', `ทางเดินในอาคาร กว้าง ≥ ${resi ? '1.00' : '1.50'} ม.`, ['B6'], corr.length, corr.length ? '' : 'ไม่มีทางเดินในอาคาร (ทางเดินรอบอาคาร/ภายนอกไม่ตรวจ)');
    const unk = res.filter(x => x.code === 'B3' && x.sev === 'info').length;
    row(L55, 'ข้อ 22', 'ระยะดิ่งห้อง / ห้องน้ำพื้นถึงฝ้า ≥ 2.00 ม.', ['B3'], room22.length, room22.length ? '' : 'พื้นไม่มีการใช้งาน', unk ? ` · ${unk} พื้นการใช้งานไม่ตรงหมวด (ไม่ได้ตรวจ)` : '');
    row(L55, resi ? 'ข้อ 23' : 'ข้อ 24', 'บันได กว้าง ลูกตั้ง ลูกนอน ช่วงสูง ชานพัก ระยะดิ่ง', ['B4'], stairs.length, stairs.length ? '' : 'ไม่มีบันได');
    row(L55, 'ข้อ 25', 'ระยะจากจุดไกลสุดถึงบันได ≤ 40 ม.', ['B7'], L.storeys - 1, resi ? 'อาคารอยู่อาศัย (ข้อ 25 ใช้กับบันไดตามข้อ 24)' : L.storeys < 2 ? 'อาคารชั้นเดียว' : '');
    const LA = 'ผู้พิการ', acc = opts.access !== false && (opts.access === true || !resi);
    const why = opts.access === false ? 'ผู้ใช้ปิดการตรวจ' : resi ? 'อาคารอยู่อาศัย ไม่อยู่ในข้อ 3' : '';
    rows.push({ law: LA, code: 'ข้อ 3', title: 'อาคารที่ต้องจัดสิ่งอำนวยความสะดวก', status: acc ? 'pass' : 'na', codes: [], n: 0,
      detail: acc ? `เข้าข่าย — ${opts.access === true ? 'ผู้ใช้กำหนด' : 'อาคารไม่ใช่อยู่อาศัย (งานเทศบาล = อาคารองค์กรปกครองส่วนท้องถิ่น ข้อ 3(4) ทุกขนาด)'}` : why });
    const rooms = use(/พิการ/), ramps = slabs.filter(s => s.ramp), naA = acc ? '' : why;
    row(LA, 'ข้อ 20', 'มีห้องส้วมผู้พิการ ≥ 1 ห้อง', ['D1'], rooms.length, naA);
    row(LA, 'ข้อ 21', 'ห้องส้วมผู้พิการ: วงหมุน 1.50 ม. ประตู ≥ 0.86 ม. บานเลื่อน/เปิดออก ระดับพื้น ราวจับ', ['D2'], rooms.length, naA || (rooms.length ? '' : 'ไม่มีห้องส้วมผู้พิการในโมเดล'));
    row(LA, 'ข้อ 8', 'ทางลาด ชัน ≤ 1:12 กว้าง ≥ 0.90 ม. ช่วง ≤ 6 ม. ราวสองด้านเมื่อยาว ≥ 1.80 ม. ขอบยก', ['D3'], ramps.length, naA || (ramps.length ? '' : 'ไม่มีทางลาด'));
    row(LA, 'ข้อ 9', 'อาคาร ≥ 2 ชั้น ต้องมีลิฟต์หรือทางลาดระหว่างชั้น', ['D4'], 0, naA || (L.storeys < 2 ? 'อาคารชั้นเดียว' : ''));
    row(LA, 'ข้อ 11', 'บันได ลูกตั้ง ≤ 18 ซม. ลูกตั้ง+ลูกนอน 43–48 ซม.', ['D5'], stairs.length, naA || (stairs.length ? '' : 'ไม่มีบันได'));
    if (acc) { const d0 = res.find(x => x.code === 'D0'); rows.push({ law: LA, code: 'ตรวจในแบบ', title: 'รายการที่โมเดลไม่มีข้อมูล', status: 'manual', codes: ['D0'], n: 0, detail: d0 ? d0.detail : '' }); }
    return rows;
  }
  return { check, classify, siteCheck, lawTable, edgeLabel, buildingLines, memberBox, segInBox, boxOverlap, dia, ROOM_RULES };
});

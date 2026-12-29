/* UD Total Station — น้ำหนักผนังบนคาน และแรงลมทั้งอาคาร ของอาคารที่สร้างในเว็บ (meta.built) · แท็บวิเคราะห์โครงสร้าง
 * ผลลงเป็นน้ำหนักธรรมดาในโมเดล (member_loads บนเสาและคาน · area_loads บนพื้นชั้นบนสุด) เว็บและ tools/sap_export.py จึงอ่านค่าเดียวกัน
 *
 * storeys(m)                      ช่วงชั้น → [{ z0, z1, name, faces, beams }] · faces = แนวผนังนอกที่รับลม beams = คานรอบอาคารที่รับผนังของชั้นนั้น
 * clearH(m, beam)                 ความสูงผนังบนคาน = ถึงท้องคานตัวบนที่ตรงกัน · ไม่มีคานตัวบน = null
 * setWalls(m, ids, { name, w, h, open })  ผนังบนคาน w กก./ตร.ม. h ม. (ว่าง = clearH) หักช่องเปิด open % · w = null เอาออก → { n, kg } หรือ { err }
 * wallOf(m, beam)                 ผนังที่ใส่ไว้ หรือ null
 * setWind(m, input, tables)       input = { V50, terrain, Iw, cpi_case } · null = เอาลมออก → { derived, warn } หรือ { err }
 * refresh(m)                      หลังแก้โครงสร้าง: คิดความสูงผนังและลมใหม่ → '' หรือเหตุที่ต้องเอาลมออก
 *
 * ลม มยผ.1311 รูป ข.1 หลังคาแบน (แถวความชัน 0–5°): หน่วยแรง = Iw·q·Ce·(CpCg − Cgi·Cpi)
 *   แนวผนังนอก = ขอบของพื้นที่ที่คานล้อมรอบในแต่ละชั้น คิดว่ามีผนังเต็มทุกชั้น · ผนังลงเสาบนแนวตามครึ่งช่วง ไม่มีเสาบนแนวลงแนวเสาที่ใกล้ที่สุด
 *   สันสมมติขนานด้านยาว: ลมตั้งฉากด้านยาว หลังคาครึ่งต้นลม 2 ครึ่งท้ายลม 3 · ลมขนานด้านยาว ครึ่งฝั่งมุมต้นลม 2 อีกครึ่ง 3 · แถบ E กว้าง y
 *   แรงยกลงพื้นที่เปิดรับลม (ไม่มีชั้นบนคลุม) เฉลี่ยรายแผ่น แล้วลงคานตามวิธีกระจายน้ำหนักพื้น
 * มีหลังคาเหล็ก (lib/roofbuild.js): สันตามหลังคาจริง ค่าผนังและหลังคาตามความชัน h = ชายคา (ชัน < 7°) หรือกึ่งกลางหลังคา
 *   จั่ว: ผืนต้นลม 2 ท้ายลม 3 · เพิงไม่เกิน 5° คิดแบบเกือบแบน (ครึ่งต้นลม 2 ครึ่งท้ายลม 3) ชันกว่านั้นไม่คิดให้ · ลมขนานสัน ครึ่งฝั่งมุมต้นลม 2 อีกครึ่ง 3
 *   ใต้ชายคาใช้แรงดันผนังดันขึ้น · ผนังเหนือหลังคาน คสล. ถึงผิวหลังคาลงดั้งหรือปลายโครงที่อยู่บนแนวผนัง (lib/roofplane.js)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./loadedit.js'), require('./loadgen.js'), require('./roofplane.js'));
  else root.BuildLoad = factory(root.LoadEdit, root.LoadGen, root.RoofPlane);
})(typeof self !== 'undefined' ? self : this, function (LoadEdit, LoadGen, RoofPlane) {
  'use strict';
  const TOL = 0.01, near = (a, b) => Math.abs(a - b) < TOL, rd = (v, n) => { const r = Number(v.toFixed(n)); return r === 0 ? 0 : r; }, f2 = v => v.toFixed(2), byN = (a, b) => a - b;
  const BEAM = new Set(['beam', 'tie_beam']), WALL = 'ML-W-', uniq = A => { const o = []; for (const v of A.slice().sort(byN)) if (!o.length || v - o[o.length - 1] > TOL) o.push(v); return o; };
  const interp = (x, X, Y) => { if (x <= X[0]) return Y[0]; for (let k = 1; k < X.length; k++) if (x <= X[k]) return Y[k - 1] + (Y[k] - Y[k - 1]) * (x - X[k - 1]) / (X[k] - X[k - 1]); return Y[Y.length - 1]; };
  /** สัมประสิทธิ์ลมตั้งฉากสันรายโซน ตามความชันของหลังคาเหล็ก (ไม่มี = หลังคาแบน) */
  const perpAt = (bs, rf) => (rf && bs.slope ? Object.fromEntries(Object.entries(bs.slope).map(([k, P]) => [k, interp(rf.pitch, P.map(p => p[0]), P.map(p => p[1]))])) : bs.perp);

  /** คานแนวราบขนานแกน → [{ id, k: แกนที่ตั้งฉาก, c, lo, hi, z, h }] */
  function beams(m) {
    const N = new Map(m.nodes.map(n => [n.id, n])), S = new Map(m.sections.map(s => [s.id, s])), out = [];
    for (const x of m.members) { if (!BEAM.has(x.type)) continue; const a = N.get(x.i), b = N.get(x.j), k = near(a.x, b.x) ? 0 : near(a.y, b.y) ? 1 : -1; if (k < 0 || !near(a.z, b.z)) continue; const A = [a.x, a.y], B = [b.x, b.y]; out.push({ id: x.id, k, c: A[k], lo: Math.min(A[1 - k], B[1 - k]), hi: Math.max(A[1 - k], B[1 - k]), z: a.z, h: (S.get(x.section) || {}).h || 0 }); }
    return out;
  }
  function columns(m) { const N = new Map(m.nodes.map(n => [n.id, n])); return m.members.filter(x => x.type === 'column').map(x => { const a = N.get(x.i), b = N.get(x.j); return { id: x.id, p: [a.x, a.y], z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z), up: a.z <= b.z }; }); }
  /** พื้นที่ที่คานล้อมรอบ (ช่องเปิดข้างในนับรวม) → { X, Y, cell(i, j), has(x, y) } หรือ null */
  function region(B) {
    const X = uniq(B.filter(b => !b.k).map(b => b.c)), Y = uniq(B.filter(b => b.k).map(b => b.c)), nx = X.length - 1, ny = Y.length - 1; if (nx < 1 || ny < 1) return null;
    const wall = (k, c, lo, hi) => { let t = 0; for (const b of B) if (b.k === k && near(b.c, c)) t += Math.max(0, Math.min(hi, b.hi) - Math.max(lo, b.lo)); return t > hi - lo - TOL; }, out = new Set(['-1,-1']), st = [[-1, -1]];
    while (st.length) {   // ไล่จากข้างนอกเข้ามาทางที่ไม่มีคานกั้น
      const [i, j] = st.pop(); for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) {
        const key = a + ',' + b; if (a < -1 || b < -1 || a > nx || b > ny || out.has(key)) continue; const s = a === i ? 1 : 0, L = s ? X : Y, q = s ? a : b, e = s ? Math.max(j, b) : Math.max(i, a), C = s ? Y : X;
        if (q >= 0 && q < L.length - 1 && e >= 0 && e < C.length && wall(s, C[e], L[q], L[q + 1])) continue; out.add(key); st.push([a, b]);
      }
    }
    const cell = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && !out.has(i + ',' + j); let any = false; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) any = any || cell(i, j); if (!any) return null;
    const at = (L, v) => { for (let i = 0; i + 1 < L.length; i++) if (v > L[i] && v < L[i + 1]) return i; return -1; }; return { X, Y, cell, has: (x, y) => cell(at(X, x), at(Y, y)) };
  }
  /** ขอบนอกของพื้นที่ → [{ k, c, lo, hi, sg: ทิศที่หันออก −1/+1 }] */
  function facesOf(R) {
    const out = []; for (const k of [0, 1]) { const C = k ? R.Y : R.X, L = k ? R.X : R.Y, cell = (c, l) => (k ? R.cell(l, c) : R.cell(c, l)); for (let c = 0; c < C.length; c++) for (let l = 0; l + 1 < L.length; l++) { const a = cell(c - 1, l), b = cell(c, l); if (a === b) continue; const sg = a ? 1 : -1, p = out[out.length - 1]; if (p && p.k === k && p.c === C[c] && p.sg === sg && near(p.hi, L[l])) p.hi = L[l + 1]; else out.push({ k, c: C[c], lo: L[l], hi: L[l + 1], sg }); } } return out;
  }
  /** คานรับผนังนอก (รวมคานชานพักบันไดกลางชั้น): ข้างหนึ่งอยู่ในอาคารทั้งชั้นล่างและชั้นบน อีกข้างไม่ใช่ (ชั้นบนยื่น ผนังชั้นล่างอยู่ตามแนวชั้นล่าง) */
  const edge = (b, R0, R1) => { const v = (b.lo + b.hi) / 2, at = d => { const x = b.k ? v : b.c + d, y = b.k ? b.c + d : v; return R1.has(x, y) && (!R0 || R0.has(x, y)); }; return at(0.05) !== at(-0.05); };
  function storeys(m) {
    const B = beams(m), Z = m.levels.filter(l => l.z > -TOL).sort((a, b) => a.z - b.z), R = Z.map(l => region(B.filter(b => near(b.z, l.z)))), out = [];
    for (let i = 0; i + 1 < Z.length; i++) {
      const j = R.findIndex((r, q) => q > i && r); if (j < 0) break; const faces = facesOf(R[j]);   // ชั้นที่ไม่มีคาน ใช้แนวของชั้นถัดขึ้นไป
      out.push({ z0: Z[i].z, z1: Z[i + 1].z, name: Z[i].desc || Z[i].name, region: R[j], faces, beams: B.filter(b => b.z > Z[i].z - TOL && b.z < Z[i + 1].z - TOL && edge(b, R[i], R[j])).map(b => b.id) });
    }
    return out;
  }

  // ------------------------------------------------------------------ ผนัง
  function clearH(m, id, B) {
    B = B || beams(m); const b = B.find(q => q.id === id); if (!b) return null; const v = (b.lo + b.hi) / 2, up = B.filter(q => q.k === b.k && near(q.c, b.c) && q.lo < v && q.hi > v && q.z > b.z + TOL).sort((p, q) => p.z - q.z)[0]; if (!up) return null; const h = up.z - up.h - b.z; return h > TOL ? rd(h, 3) : null;
  }
  const wallOf = (m, id) => (((m.loads || {}).member_loads || []).find(x => x.id === WALL + id) || {}).wall || null;
  const wallLoad = (x, w) => Object.assign(x, { value: rd(w.w * w.h * (1 - w.open / 100), 3), wall: w, ref: `${w.name} ${+w.w} กก./ตร.ม. × สูง ${f2(w.h)} ม.${w.open ? ` หักช่องเปิด ${w.open}%` : ''}` });
  function setWalls(m, ids, o) {
    const L = m.loads = m.loads || {}, S = new Set(ids.map(i => WALL + i)); if (o.w === null) { L.member_loads = (L.member_loads || []).filter(x => !S.has(x.id)); return { n: ids.length, kg: 0 }; }
    const open = o.open || 0, B = beams(m), T = new Map(B.map(b => [b.id, b.hi - b.lo])); if (!(o.w > 0) || o.w > 2000) return { err: 'น้ำหนักผนัง: ใส่เป็นตัวเลขมากกว่าศูนย์ (กก./ตร.ม.)' }; if (!(open >= 0 && open < 100)) return { err: 'ช่องเปิด: ใส่ 0 ถึงน้อยกว่า 100%' }; if (o.h !== undefined && !(o.h > 0 && o.h <= 20)) return { err: 'ความสูงผนัง: ใส่เป็นเมตร มากกว่าศูนย์' };
    if (ids.some(i => !T.has(i))) return { err: 'ใส่ผนังได้เฉพาะคานแนวราบที่ขนานกริด' }; const H = ids.map(i => (o.h === undefined ? clearH(m, i, B) : o.h)), no = ids.filter((i, k) => H[k] === null); if (no.length) return { err: `ไม่มีคานด้านบนของ ${no.slice(0, 3).join(', ')}${no.length > 3 ? ` และอีก ${no.length - 3} ตัว` : ''} กรอกความสูงผนังเอง` };
    LoadEdit.setSlab(m, [], 'super_dead', 0, LoadGen.stdCombos); const pat = L.patterns.find(p => p.kind === 'super_dead').id; let kg = 0; L.member_loads = (L.member_loads || []).filter(x => !S.has(x.id));
    ids.forEach((id, k) => { const x = wallLoad({ id: WALL + id, pattern: pat, member: id, kind: 'uniform', value: 0, dir: 'gravity', source: 'wall', status: 'user' }, Object.assign({ name: o.name || 'ผนัง', w: o.w, h: H[k], open }, o.h === undefined ? { auto: true } : {})); L.member_loads.push(x); kg += x.value * T.get(id); }); return { n: ids.length, kg };
  }

  // ------------------------------------------------------------------ ลม
  const own = /^(ML|AL)-WD-/, SUF = ['N', 'P'];
  /** ค่าจากตารางที่ใช้ทั้งหมด เก็บไว้กับโมเดล เพื่อคิดใหม่ได้หลังแก้โครงสร้าง */
  function basis(inp, T) {
    const c4 = T.appC_meta.C4_height_factor, B = T.B1.fig_B1_main_frame, p = B.case1_wind_perpendicular_to_ridge, q = B.case2_wind_parallel_to_ridge_all_slopes, I = T.B1.internal, o = (z, v) => Object.fromEntries(z.map((k, i) => [k, v[i]]));
    if (!(inp.V50 > 0)) return { err: 'ลม: ยังไม่ได้เลือกความเร็วลม' }; if (!Array.isArray(c4[inp.terrain])) return { err: 'ลม: ยังไม่ได้เลือกสภาพภูมิประเทศ' }; if (!(inp.Iw > 0)) return { err: 'ลม: ยังไม่ได้เลือกความสำคัญของอาคาร' }; if (!I['case' + inp.cpi_case]) return { err: 'ลม: ยังไม่ได้เลือกช่องเปิดของอาคาร' };
    const S = Object.entries(p.slope_deg).flatMap(([k, v]) => k.split('-').map(d => [+d, v])).sort((a, b) => a[0] - b[0]);   // ค่าตามความชัน ใช้เมื่อมีหลังคาเหล็ก
    return { h_m: c4.h_m, Ce: c4[inp.terrain], perp: o(p.zones, p.slope_deg['0-5']), slope: Object.fromEntries(p.zones.map((z, i) => [z, S.map(([d, v]) => [d, v[i]])])), par: o(q.zones, q.values), Cgi: I.Cgi, Cpi: I['case' + inp.cpi_case] };
  }
  /** คิดแรงของลม 16 กลุ่ม → { err } หรือ { groups: [{ key, name, axis, sign, internal, items }], derived, warn } */
  function calc(m, inp, bs) {
    const F = storeys(m), warn = []; if (!F.length) return { err: 'ลม: ไม่พบคานที่ล้อมเป็นรูปปิดเหนือระดับพื้นล่าง หาแนวผนังนอกไม่ได้' };
    const E = [0, 1].map(k => { const c = F.flatMap(s => s.faces.filter(f => f.k === k).map(f => f.c)); return [Math.min(...c), Math.max(...c)]; }), D = E.map(e => e[1] - e[0]), Ds = Math.min(...D), top = F[F.length - 1].z1, rf = (m.roofs || []).find(r => r.gen); let h = top;
    if (rf) { if (rf.form === 'shed' && rf.pitch > 5) return { err: `ลม: หลังคาเพิงชัน ${f2(rf.pitch)}° เกิน 5° ยังไม่มีกติกาคิดลม ต้องใส่ลมเอง` }; if (!bs.slope) return { err: 'ลม: ค่าลมเดิมคิดไว้สำหรับหลังคาแบน กดคิดลมใหม่อีกครั้ง' }; const w = rf.outline.map(p => p[rf.ridge === 'X' ? 1 : 0]), hi = rf.eave + (Math.max(...w) - Math.min(...w)) / (rf.form === 'gable' ? 2 : 1) * Math.tan(rf.pitch * Math.PI / 180); h = rf.pitch < 7 ? rf.eave : (rf.eave + hi) / 2; }
    const perp = perpAt(bs, rf);
    if (h > 23 || h / Ds >= 1) return { err: `ลม: อาคารสูง ${f2(h)} ม. ด้านแคบ ${f2(Ds)} ม. เกินขอบเขตวิธีอาคารเตี้ยของ มยผ.1311 (สูงไม่เกิน 23 ม. และน้อยกว่าด้านแคบ) ต้องใส่ลมเอง` };
    const z = Math.max(Math.min(0.10 * Ds, 0.40 * h), Math.max(0.04 * Ds, 1)), yE = Math.max(6, 2 * z), ce = interp(h, bs.h_m, bs.Ce), q = 0.5 * 1.25 / 9.81 * inp.V50 * inp.V50 * ce * inp.Iw, ridge = rf ? (rf.ridge === 'X' ? 0 : 1) : D[0] >= D[1] ? 0 : 1;
    // ผนัง → เสา: [{ id, k, sg, lo, hi, at }] แถบกว้างของเสาแต่ละต้นในแต่ละช่วงชั้น
    const C = columns(m), strips = []; let moved = 0, lost = 0;
    for (const s of F) for (const f of s.faces) {
      const all = C.filter(c => c.z0 < s.z0 + TOL && c.z1 > s.z1 - TOL), on = d => all.filter(c => Math.abs(Math.abs(c.p[f.k] - f.c) - d) < TOL && c.p[1 - f.k] > f.lo - TOL && c.p[1 - f.k] < f.hi + TOL); let P = on(0);
      if (!P.length) { const d = uniq(all.filter(c => c.p[1 - f.k] > f.lo - TOL && c.p[1 - f.k] < f.hi + TOL).map(c => Math.abs(c.p[f.k] - f.c)))[0]; if (d === undefined) { lost += f.hi - f.lo; continue; } P = on(d); moved += f.hi - f.lo; }
      const V = uniq(P.map(c => c.p[1 - f.k]));
      V.forEach((v, i) => { const c = P.find(c_ => near(c_.p[1 - f.k], v)), L = c.z1 - c.z0, a = c.up ? s.z0 - c.z0 : c.z1 - s.z1, b = a + s.z1 - s.z0; strips.push({ id: c.id, k: f.k, sg: f.sg, lo: i ? (V[i - 1] + v) / 2 : f.lo, hi: i + 1 < V.length ? (v + V[i + 1]) / 2 : f.hi, at: a < TOL && b > L - TOL ? null : [rd(Math.max(0, a), 4), rd(Math.min(L, b), 4)] }); });
    }
    if (moved > TOL) warn.push(`ผนังนอกยาวรวม ${f2(moved)} ม. ไม่มีเสาบนแนวผนัง ลงแนวเสาที่ใกล้ที่สุดแทน`); if (lost > TOL) warn.push(`ผนังนอกยาวรวม ${f2(lost)} ม. ไม่มีเสารับ ยังไม่ได้ลงแรง`);
    // พื้นที่เปิดรับลมของแต่ละแผ่น: แบ่งตามเส้นโซนและแนวชั้นบน
    const roof = m.slabs.filter(s => s.kind !== 'ground' && s.top > TOL && !(rf && s.top > top - TOL)).map(s => { const X = s.polygon.map(p => p[0]), Y = s.polygon.map(p => p[1]); return { id: s.id, r: [[Math.min(...X), Math.max(...X)], [Math.min(...Y), Math.max(...Y)]], over: F.filter(f => f.z0 > s.top - TOL).map(f => f.region) }; });
    const cuts = k => { const mid = (E[k][0] + E[k][1]) / 2; return [E[k][0] + yE, E[k][1] - yE, mid]; }, pieces = roof.map(s => {
      const G = [0, 1].map(k => uniq([...s.r[k], ...cuts(k), ...s.over.flatMap(o => (k ? o.Y : o.X))].filter(v => v >= s.r[k][0] && v <= s.r[k][1]))), P = []; let A = 0;
      for (let i = 0; i + 1 < G[0].length; i++) for (let j = 0; j + 1 < G[1].length; j++) { const p = [(G[0][i] + G[0][i + 1]) / 2, (G[1][j] + G[1][j + 1]) / 2]; if (!s.over.some(o => o.has(p[0], p[1]))) { const a = (G[0][i + 1] - G[0][i]) * (G[1][j + 1] - G[1][j]); P.push([p, a]); A += a; } } return { id: s.id, P, A, full: (s.r[0][1] - s.r[0][0]) * (s.r[1][1] - s.r[1][0]) };
    }).filter(s => s.A > TOL);
    if (!rf && !m.slabs.some(s => s.kind !== 'ground' && near(s.top, h))) warn.push('ชั้นบนสุดไม่มีพื้น คิดลมเฉพาะผนัง ลมบนหลังคาต้องใส่เอง');
    const gname = (k, c) => { const g = m.grids.find(x => x.axis === 'XY'[k] && near(x.coord, c)); return g ? g.name : 'xy'[k] + f2(c); }, groups = [];
    bs.Cpi.forEach((cpi, i) => { for (const a of [0, 1]) for (const sgn of [1, -1]) for (const c of [0, 1]) {
      const b = 1 - a, pi = bs.Cgi * cpi, dw = v => (sgn > 0 ? v - E[a][0] : E[a][1] - v), dc = v => (c ? E[b][1] - v : v - E[b][0]), items = [];   // dw = ระยะจากด้านต้นลม · dc = จากมุมต้นลม
      const force = new Map(); for (const s of strips) {
        const side = s.k !== a, dist = side ? dw : dc, zone = side ? '1' : s.sg * sgn < 0 ? '1' : '4', cp = side ? bs.par : perp, e = side ? (sgn > 0 ? E[a][0] + yE : E[a][1] - yE) : c ? E[b][1] - yE : E[b][0] + yE, cut = [s.lo, ...(e > s.lo && e < s.hi ? [e] : []), s.hi]; let w = 0;
        for (let k = 0; k + 1 < cut.length; k++) w -= (cp[zone + (dist((cut[k] + cut[k + 1]) / 2) <= yE ? 'E' : '')] - pi) * q * (cut[k + 1] - cut[k]) * s.sg; const key = s.id + '|' + s.k + '|' + (s.at || ''); if (!force.has(key)) force.set(key, { s, w: 0 }); force.get(key).w += w;
      }
      force.forEach(({ s, w }) => { if (Math.abs(w) >= 0.005) items.push(Object.assign({ member: s.id, dir: 'XY'[s.k] }, s.at ? { kind: 'trapezoid', value: [rd(w, 3), rd(w, 3)], at: s.at } : { kind: 'uniform', value: rd(w, 3) })); });
      for (const s of pieces) {
        let P = 0; for (const [p, A] of s.P) { const half = a !== ridge ? dw(p[a]) < D[a] / 2 : dc(p[b]) < D[b] / 2, edge = a !== ridge ? dc(p[b]) <= yE : dw(p[a]) <= yE; P += ((a !== ridge ? bs.perp : bs.par)[(half ? '2' : '3') + (edge ? 'E' : '')] - pi) * q * A; }
        items.push({ slab: s.id, value: rd(P / s.full, 3) });   // บวก = กดลง
      }
      groups.push({ key: 'XY'[a] + (sgn > 0 ? '+' : '-') + c + SUF[i], name: `W${'XY'[a]}${gname(a, E[a][sgn > 0 ? 0 : 1])}${gname(b, E[b][c])}${SUF[i]}`, axis: 'XY'[a], sign: sgn, corner: [gname(a, E[a][sgn > 0 ? 0 : 1]), gname(b, E[b][c])], internal: SUF[i], items, side: c, cpi });
    } });
    if (rf) warn.push(...onRoof(m, rf, F[F.length - 1], groups, { cp: { perp: bs.slope, par: bs.par }, q, y_E: yE, slope: rf.pitch, Cgi: bs.Cgi, faces: { X: E[0], Y: E[1] } }, ridge, D, top));
    return { groups, warn, derived: { method: 'members', Ds: rd(Ds, 3), Lx: rd(D[0], 3), Ly: rd(D[1], 3), h: rd(h, 3), z: rd(z, 3), y_E: rd(yE, 3), Ce_C4: rd(ce, 4), q: rd(q, 4), ridge: 'XY'[ridge], ref: rf ? `มยผ.1311-50 รูป ข.1 หลังคา${rf.form === 'shed' ? 'เพิง' : 'จั่ว'}ชัน ${rf.pitch}°` : 'มยผ.1311-50 รูป ข.1 หลังคาแบน สันสมมติขนานด้านยาว' } };
  }
  /** ลมบนหลังคาเหล็กและผนังเหนือหลังคาน คสล. → เติมลง groups[].items · คืนคำเตือน */
  function onRoof(m, rf, F, groups, derived, ridge, D, top) {
    const N = new Map(m.nodes.map(n => [n.id, [n.x, n.y, n.z]])), mem = m.members.filter(x => x.seat === 'steel' && ['purlin', 'rafter', 'steel_column'].includes(x.type)).map(x => ({ id: x.id, type: x.type, a: N.get(x.i), b: N.get(x.j) }));
    const walls = F.faces.map((f, i) => ({ id: 'F' + i, bottom: top - 3, top, path: f.k ? [[f.lo, f.c], [f.hi, f.c]] : [[f.c, f.lo], [f.c, f.hi]] })), E = [derived.faces.X, derived.faces.Y], yE = derived.y_E;
    const shed = rf.form === 'shed' ? (z, p, v) => { const a = z.axis === 'X' ? 0 : 1, b = 1 - a, dw = z.sign > 0 ? v[a] - E[a][0] : E[a][1] - v[a], dc = z.side ? E[b][1] - v[b] : v[b] - E[b][0], P = a !== ridge, k = ((P ? dw < D[a] / 2 : dc < D[b] / 2) ? '2' : '3') + ((P ? dc : dw) <= yE ? 'E' : ''); return P ? interp(p.pitch, derived.cp.perp[k].map(q => q[0]), derived.cp.perp[k].map(q => q[1])) : derived.cp.par[k]; } : undefined;
    // เพิง: แบ่งสองผืนที่กึ่งกลาง ให้แต่ละครึ่งลงแปของตัวเอง
    let R = rf; if (shed) { const k = ridge ? 0 : 1, c = (E[k][0] + E[k][1]) / 2, z = RoofPlane.planes(rf)[0].z, O = rf.outline, lo = Math.min(...O.map(p => p[k])); R = { id: rf.id, form: 'custom', planes: [true, false].map(low => ({ pts: O.map(p => { const q = p.slice(); if (near(p[k], lo) !== low) q[k] = c; return [q[0], q[1], z(q[0], q[1])]; }) })) }; }
    const r = RoofPlane.wind({ roofs: [R], walls }, mem, { derived, zones: groups.map(g => ({ pattern: g.key, on: 'planes', axis: g.axis, sign: g.sign, side: g.side, cpi: g.cpi })) }, shed), G = new Map(groups.map(g => [g.key, g.items]));
    r.items.forEach(({ pattern, ...x }) => G.get(pattern).push(Object.assign(x, { value: Array.isArray(x.value) ? x.value.map(v => rd(v, 3)) : rd(x.value, 3) }, x.at === undefined ? {} : { at: Array.isArray(x.at) ? x.at.map(v => rd(v, 4)) : rd(x.at, 4) }))); return r.warn;
  }
  const clean = L => { for (const k of ['member_loads', 'area_loads']) L[k] = (L[k] || []).filter(x => !own.test(x.id)); };
  function put(L, pat, g) {
    g.items.forEach(x => { const base = { pattern: pat, source: 'wind', status: 'computed', ref: 'ลม มยผ.1311 รูป ข.1' }; if (x.slab) { if (x.value) L.area_loads.push({ id: `AL-WD-${g.key}-${x.slab}`, pattern: pat, targets: [x.slab], value: x.value, status: 'computed', ref: base.ref }); } else { const id = `ML-WD-${g.key}-${x.member}-${x.dir}${x.at === undefined ? '' : '-' + (Array.isArray(x.at) ? x.at[0] : 'P')}`; L.member_loads.push(Object.assign({ id }, base, x)); } });
  }
  const mine = m => { const W = (m.loads || {}).wind; return W && W.derived && W.derived.method === 'members' ? W : null; };
  function setWind(m, inp, T) {
    const L = m.loads = m.loads || {}; L.patterns = L.patterns || []; m.combos = m.combos || []; if (!inp) { drop(m); return { warn: [] }; }
    const bs = basis(inp, T); if (bs.err) return bs; const r = calc(m, inp, bs); if (r.err) return r; const was = mine(m), old = new Map(((was || {}).zones || []).map(z => [z.id, z])); clean(L);
    const zones = r.groups.map(g => { const o = old.get(g.key); let id = o && L.patterns.some(p => p.id === o.pattern) ? o.pattern : g.name; if (!o && L.patterns.some(p => p.id === id)) id = LoadEdit.newId(L.patterns, id + '-'); if (!L.patterns.some(p => p.id === id)) L.patterns.push({ id, kind: 'wind', axis: g.axis, sign: g.sign, corner: g.corner, internal: g.internal }); put(L, id, g); return { id: g.key, pattern: id, name: id === g.name ? g.name : '' }; });
    L.wind = { input: inp, basis: bs, derived: r.derived, zones }; const had = new Set(m.combos.map(c => c.id)); LoadGen.stdCombos(L.patterns).forEach(c => { if (!had.has(c.id)) m.combos.push(c); }); return { derived: r.derived, warn: r.warn };
  }
  function drop(m) { const W = mine(m); if (!W) return; const Z = W.zones.map(z => z.pattern); clean(m.loads); Z.forEach(p => LoadEdit.dropPattern(m, p)); delete m.loads.wind; }
  function refresh(m) {
    const L = m.loads || {}, B = beams(m); L.member_loads = (L.member_loads || []).map(x => { if (!x.wall || !x.wall.auto) return x; const h = clearH(m, x.member, B); return h === null || h === x.wall.h ? x : wallLoad(Object.assign({}, x), Object.assign({}, x.wall, { h })); });
    const W = mine(m); if (!W) return ''; const r = calc(m, W.input, W.basis); if (r.err) { drop(m); return r.err; } clean(L); const G = new Map(r.groups.map(g => [g.key, g]));
    // กรณีที่ผู้ใช้ลบไปแล้วไม่ใส่กลับ · ชื่อที่ระบบตั้งเปลี่ยนตามแนวกริดของมุมต้นลม
    W.zones.forEach(z => { const g = G.get(z.id); if (z.name && z.pattern === z.name && g.name !== z.name && !L.patterns.some(p => p.id === g.name)) { const from = z.pattern; LoadEdit.renamePattern(m, from, g.name); const c = p => p.split('+').map(t => t.replace(from, g.name)).join('+'); (m.combos || []).forEach(q => { if (g.name in q.factors) q.id = c(q.id); }); z.name = g.name; const p = L.patterns.find(q => q.id === g.name); p.corner = g.corner; } put(L, z.pattern, g); });
    W.derived = r.derived; return '';
  }
  return { storeys, clearH, setWalls, wallOf, setWind, refresh, calc, basis, perpAt, windOf: mine };
});

/* UD Total Station — แปลงโมเดล .bm.json (ตำแหน่งจริง) เป็นโมเดลวิเคราะห์ของ lib/frame3d.js · แท็บวิเคราะห์โครงสร้าง ก้อน 2
 * ต้องได้โมเดลเดียวกับ tools/sap_export.py ทุกจุด ชิ้น หน้าตัด น้ำหนัก (ทดสอบ: node tools/test_bm2frame.js) — แก้ที่หนึ่งต้องแก้อีกที่
 *
 *  - ไม่ส่งเสาเอ็น/ทับหลัง · ตอม่อยาวถึงเส้นคาน · แปลงมาที่แนวแกนจันทันและต่อที่จุดตัด
 *  - ปลายชิ้นที่วางบน/ชนชิ้นอื่น → ผูกเป็นวัตถุแข็งกับจุดบนแกนชิ้นรองรับ
 *  - คาน คสล. แนวราบ: แกนอยู่ต่ำกว่าเส้น h/2 (ตามผล SAP)
 *  - น้ำหนักหลังคา → แป/จันทัน · ลมโซนจาก windgen → แปและเสา
 * build(m) → { model, combos: { id: { case: f } }, warn: [ข้อความ], merged: { เสาที่รวม: ตอม่อ }, body: { ปลายชิ้น: [จุดบนแกน] }, lost: [[ชิ้นที่ลอย]], wind: { กรณี: [Fx, Fy, Fz] } }
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./frame3d.js'), require('./rcwsd.js'), require('./slabload.js'), require('./roofplane.js'));
  else root.Bm2Frame = factory(root.Frame3D, root.RcWsd, root.SlabLoad, root.RoofPlane);
})(typeof self !== 'undefined' ? self : this, function (F3, RcWsd, SlabLoad, RoofPlane) {
  'use strict';
  const SKIP = { stiffener: 'เสาเอ็น', lintel: 'ทับหลัง/คานเอ็น' }, E_STEEL = 2.04e6, KSC = 1e4;
  const rd = (v, n) => { const k = 10 ** n; return Math.round(v * k) / k; };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const push = (M, k, v) => { if (!M.has(k)) M.set(k, []); M.get(k).push(v); };
  const uniq = a => [...new Set(a)].sort((x, y) => x - y);

  /** หน้าตัด 2C ประกบคู่จากชื่อ → [h, b, c, t] ม. */
  function doubleC(s) {
    for (const x of [s.id || '', s.name || '']) { const g = x.match(/^\s*2C[-\s]?(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)/i); if (g) return g.slice(1).map(v => v / 1000); }
    return null;
  }
  /** C มีขอบ 2 ตัวประกบปากชนปาก — วิธีเดียวกับ sap_export.double_c_props */
  function doubleCProps(h, b, c, t) {
    let R = [[-b, -b + t, -h / 2, h / 2], [-b + t, 0, h / 2 - t, h / 2], [-b + t, 0, -h / 2, -h / 2 + t], [-t, 0, h / 2 - c, h / 2 - t], [-t, 0, -h / 2 + t, -h / 2 + c]];
    R = R.concat(R.map(([x0, x1, y0, y1]) => [-x1, -x0, y0, y1]));
    const S = f => R.reduce((s, r) => s + f(...r), 0), W = 2 * b - t, H = h - t;
    return { A: S((x0, x1, y0, y1) => (x1 - x0) * (y1 - y0)), I33: S((x0, x1, y0, y1) => (x1 - x0) * (y1 ** 3 - y0 ** 3) / 3), I22: S((x0, x1, y0, y1) => (y1 - y0) * (x1 ** 3 - x0 ** 3) / 3),
      J: 4 * (W * H) ** 2 * t / (2 * (W + H)), A2: 2 * h * t, A3: 4 * b * t };
  }
  /** G = E / 2(1+ν) · ไม่ระบุ ν = คอนกรีต 0.2 เหล็ก 0.3 */
  const shearG = (E, mt, k) => rd(E / (mt.nu === undefined ? k : 2 * (1 + mt.nu)), 2);
  /** ค่าหน้าตัด + วัสดุ */
  function sectionProps(s, mt) {
    const conc = s.kind === 'rc_rect' || s.kind === 'rc_circle', d = s.dims || {};
    let p, shape = s.shape;
    if (s.kind === 'rc_rect') p = F3.section.rect(+s.b, +s.h);
    else if (s.kind === 'rc_circle') p = F3.section.circle(+s.d);
    else if (s.kind === 'cold_formed' && shape === 'lipped_C') {
      const g = String(s.name || '').match(/(\d+(?:\.\d+)?)\s*[xX]\s*(\d+(?:\.\d+)?)\s*[xX]\s*(\d+(?:\.\d+)?)\s*[xX]\s*(\d+(?:\.\d+)?)/);
      if (!g) throw new Error(`อ่านขนาดหน้าตัด C จากชื่อ ${s.name} ไม่ได้`);
      const [h, b, c, t] = g.slice(1).map(v => v / 1000); p = F3.section.lippedC(h, b, c, t);
    } else if ((s.kind === 'cold_formed' || s.kind === 'steel') && shape === 'box') { const dc = doubleC(s); p = dc ? doubleCProps(...dc) : F3.section.box(d.b || +s.b, d.h || +s.h, +d.t); }
    else throw new Error(`หน้าตัด ${s.id} ชนิด ${s.kind}/${shape || '-'} ยังไม่รองรับ`);
    mt = mt || {};
    if (conc) { const fc = RcWsd.fcCyl(mt), E = (mt.E || 15100 * Math.sqrt(fc)) * KSC; return Object.assign(p, { E, G: shearG(E, mt, 2.4), w: mt.unit_weight === undefined ? 2400 : +mt.unit_weight }); }
    const E = (mt.E || E_STEEL) * KSC; return Object.assign(p, { E, G: shearG(E, mt, 2.6), w: mt.unit_weight === undefined ? 7850 : +mt.unit_weight });
  }

  function build(m) {
    const warn = [], N = new Map((m.nodes || []).map(n => [n.id, [n.x, n.y, n.z]])), M = new Map(), merged = {}, extra = new Set(), secById = Object.fromEntries((m.sections || []).map(s => [s.id, s]));
    const skipped = {};
    for (const x of m.members || []) { if (SKIP[x.type]) skipped[x.type] = (skipped[x.type] || 0) + 1; else M.set(x.id, x); }
    for (const t in skipped) warn.push(`ไม่คิด${SKIP[t]} ${skipped[t]} ชิ้น (ไม่ใช่โครงสร้างหลัก น้ำหนักรวมอยู่ในผนัง)`);
    const P = id => N.get(id), lenOf = x => dist(P(x.i), P(x.j));

    // ---------------- ตอม่อยาวถึงเส้นคาน
    (function mergePedestals() {
      const vert = x => { const a = P(x.i), b = P(x.j); return Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6; }, loHi = x => (P(x.i)[2] <= P(x.j)[2] ? [x.i, x.j] : [x.j, x.i]);
      const area = id => { const s = secById[id] || {}; return (s.b || 0) * (s.h || 0); }, cols = [...M.values()].filter(x => x.type === 'column' && vert(x)), byBot = new Map(), horiz = new Map(), at = new Map();
      cols.forEach(x => push(byBot, loHi(x)[0], x));
      for (const x of M.values()) if (x.type !== 'column' && Math.abs(P(x.i)[2] - P(x.j)[2]) < 1e-6) { push(horiz, x.i, x); push(horiz, x.j, x); }
      const key = p => rd(p[0], 4) + '|' + rd(p[1], 4); for (const id of horiz.keys()) push(at, key(P(id)), id);
      let k = 0;
      for (const pd of cols) {
        const top = loHi(pd)[1], nt = P(top); if (horiz.has(top)) continue;
        const stubs = (byBot.get(top) || []).filter(x => M.has(x.id)); if (stubs.length > 1) continue;
        let st = null, sTop;
        if (stubs.length) { st = stubs[0]; if (area(pd.section) <= area(st.section) + 1e-9) continue; sTop = loHi(st)[1]; }
        else { const cand = (at.get(key(nt)) || []).filter(n => P(n)[2] > nt[2]); if (!cand.length) continue; sTop = cand.reduce((a, b) => (P(b)[2] < P(a)[2] ? b : a)); }
        const beams = (horiz.get(sTop) || []).filter(b => String(b.section || '').startsWith('RC')); if (!beams.length) continue;
        if (P(sTop)[2] - nt[2] > Math.max(...beams.map(b => +(secById[b.section] || {}).h || 0)) + 0.06) continue;
        M.set(pd.id, Object.assign({}, pd, pd.i === top ? { i: sTop } : { j: sTop }));
        if (st) { M.delete(st.id); merged[st.id] = pd.id; }
        k++;
      }
      if (k) warn.push(`ตอม่อ ${k} ต้น: ยาวถึงเส้นคาน (หลังคาน) แทนท่อนเสาเล็กในช่วงความลึกคาน`);
    })();

    // ---------------- แป → แนวแกนจันทัน
    (function snapPurlins() {
      const raf = [...M.values()].filter(x => x.type === 'rafter'), pur = [...M.values()].filter(x => x.type === 'purlin'); if (!raf.length || !pur.length) return;
      let k = 0; const add = (id, p) => N.set(id, p.map(v => rd(v, 6)));
      for (const x of pur) {
        const a = P(x.i), b = P(x.j), hits = [], d1 = [b[0] - a[0], b[1] - a[1]];
        for (const r of raf) {
          const c = P(r.i), d = P(r.j), d2 = [d[0] - c[0], d[1] - c[1]], den = d1[0] * d2[1] - d1[1] * d2[0]; if (Math.abs(den) < 1e-12) continue;
          const ex = c[0] - a[0], ey = c[1] - a[1], t = (ex * d2[1] - ey * d2[0]) / den, u = (ex * d1[1] - ey * d1[0]) / den;
          if (t >= -1e-6 && t <= 1 + 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) hits.push([t, [c[0] + u * d2[0], c[1] + u * d2[1], c[2] + u * (d[2] - c[2])]]);
        }
        if (hits.length < 2) { warn.push(`แป ${x.id}: ตัดจันทันน้อยกว่า 2 ตัว ไม่ได้ต่อกับจันทัน`); continue; }
        hits.sort((p, q) => p[0] - q[0] || cmp(p[1][0], q[1][0]) || cmp(p[1][1], q[1][1]) || cmp(p[1][2], q[1][2]));
        const [t0, p0] = hits[0], [t1, p1] = hits[hits.length - 1];
        if (t1 - t0 < 1e-6) { warn.push(`แป ${x.id}: ตัดจันทันจุดเดียว ไม่ได้ต่อกับจันทัน`); continue; }
        const on = t => p0.map((v, i) => v + (t - t0) / (t1 - t0) * (p1[i] - v)), bad = Math.max(...hits.map(([t, p]) => dist(on(t), p)));
        if (bad > 0.005) { warn.push(`แป ${x.id}: จุดตัดจันทันไม่อยู่ในแนวเดียวกัน (คลาด ${(bad * 1000).toFixed(1)} มม.) ไม่ได้ต่อกับจันทัน`); continue; }
        add(x.id + '-SI', on(0)); add(x.id + '-SJ', on(1));
        hits.forEach(([t, p], i) => { if (t < 1e-4 || t > 1 - 1e-4) return; const id = `${x.id}-X${String(i + 1).padStart(2, '0')}`; add(id, p); extra.add(id); });
        M.set(x.id, Object.assign({}, x, { i: x.id + '-SI', j: x.id + '-SJ' })); k++;
      }
      if (k) warn.push(`แป ${k} เส้น: ลดแนวแกนลงมาที่แนวแกนจันทันและต่อที่จุดตัด`);
    })();

    // ---------------- หลังคา
    const roofs = m.roofs || [], bounds = r => { const x = r.outline.map(p => p[0]), y = r.outline.map(p => p[1]); return [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]; };
    const inOutline = (x, r) => { const [x0, x1, y0, y1] = bounds(r); return [x.i, x.j].every(n => { const p = P(n); return p[0] >= x0 - 1e-6 && p[0] <= x1 + 1e-6 && p[1] >= y0 - 1e-6 && p[1] <= y1 + 1e-6; }); };
    const roofNormal = (r, x, y) => {
      const th = r.pitch * Math.PI / 180, sn = Math.sin(th), cs = Math.cos(th), [x0, x1, y0, y1] = bounds(r);
      if (r.form === 'shed') return [...{ y2: [0, sn], y1: [0, -sn], x2: [sn, 0], x1: [-sn, 0] }[r.low || 'y2'], cs];
      return (r.ridge || 'X') === 'X' ? [0, y > (y0 + y1) / 2 ? sn : -sn, cs] : [x > (x0 + x1) / 2 ? sn : -sn, 0, cs];
    };
    const roofZ = (r, x, y) => {
      const [x0, x1, y0, y1] = bounds(r);
      const d = r.form === 'shed' ? { y2: y1 - y, y1: y - y0, x2: x1 - x, x1: x - x0 }[r.low || 'y2'] : (r.ridge || 'X') === 'X' ? Math.min(y - y0, y1 - y) : Math.min(x - x0, x1 - x);
      return r.eave + d * Math.tan(r.pitch * Math.PI / 180);
    };
    let nAng = 0;   // แกน 2 ของแปตั้งฉากผิวหลังคา
    for (const x of [...M.values()]) {
      if (x.type !== 'purlin') continue;
      const r = roofs.find(q => inOutline(x, q)); if (!r) continue;
      const a = P(x.i), b = P(x.j), L = dist(a, b), n = roofNormal(r, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2), ang = Math.atan2(n[0] * (b[1] - a[1]) / L - n[1] * (b[0] - a[0]) / L, n[2]) * 180 / Math.PI;
      if (Math.abs(ang) > 1e-6) { M.set(x.id, Object.assign({}, x, { angle: rd(ang, 4) })); nAng++; }
    }
    if (nAng) warn.push(`แป ${nAng} เส้น: หมุนให้ตั้งฉากผิวหลังคา`);

    // ---------------- ปลายชิ้นวางชนชิ้นอื่น
    const body = {};
    (function contacts() {
      const TOL = 0.006, mem = [...M.values()].filter(x => x.type !== 'purlin'), geo = new Map(), made = {};
      const half = x => { const s = secById[x.section] || {}, d = s.dims || {}, h = d.h || s.h || s.d || 0.1; return [h / 2, (d.b || s.b || s.d || h) / 2]; };
      for (const x of mem) { const A = P(x.i), B = P(x.j), L = dist(A, B); if (L >= 1e-6) geo.set(x.id, { A, B, L, v: Math.abs(B[2] - A[2]) > 0.9 * L, h: half(x) }); }
      const onAxis = (Q, g) => { let t = 0; for (let k = 0; k < 3; k++) t += (Q[k] - g.A[k]) * (g.B[k] - g.A[k]); t /= g.L; return t >= -1e-3 && t <= g.L + 1e-3 && dist(Q, g.A.map((v, k) => v + (g.B[k] - v) * t / g.L)) < 2e-3; };
      const jointAt = p => {
        for (const [id, n] of N) if (Math.abs(n[0] - p[0]) < 1e-3 && Math.abs(n[1] - p[1]) < 1e-3 && Math.abs(n[2] - p[2]) < 1e-3) return id;
        const k = p.map(v => rd(v, 3).toFixed(3)).join('_'); if (!made[k]) { made[k] = 'CJ-' + k; N.set(made[k], p); extra.add(made[k]); } return made[k];
      };
      const groups = {}, rc = x => /^rc_/.test((secById[x.section] || {}).kind || '');   // seat 'steel' = ต่อกับ คสล. เฉพาะที่จุดร่วม (lib/roofbuild.js)
      for (const x of mem) {
        const gx = geo.get(x.id); if (!gx) continue; const [hm, bm] = gx.h;
        for (const end of [x.i, x.j]) {
          const E = P(end);
          for (const y of mem) {
            const g = geo.get(y.id); if (y === x || !g || end === y.i || end === y.j || (x.seat === 'steel' ? rc(y) : y.seat === 'steel' && rc(x))) continue;
            const { A, B } = g, [hs, bs] = g.h; let Q;
            if (g.v) {
              if (E[2] < Math.min(A[2], B[2]) - TOL || E[2] > Math.max(A[2], B[2]) + TOL) continue;
              Q = [A[0], A[1], E[2]]; if (Math.hypot(E[0] - Q[0], E[1] - Q[1]) > Math.max(hs, bs) + (gx.v ? 0 : hm) + TOL) continue;
            } else {
              const dx = B[0] - A[0], dy = B[1] - A[1], ll = dx * dx + dy * dy; if (ll < 1e-12) continue;
              const t = ((E[0] - A[0]) * dx + (E[1] - A[1]) * dy) / ll; if (t < -1e-6 || t > 1 + 1e-6) continue;
              Q = [A[0] + t * dx, A[1] + t * dy, A[2] + t * (B[2] - A[2])]; const dpl = Math.hypot(E[0] - Q[0], E[1] - Q[1]), dz = Math.abs(E[2] - Q[2]);
              if (dpl > bs + bm + TOL || dz > hs + (gx.v ? 0 : hm) + TOL || (dpl > bs + TOL && dz > TOL)) continue;
            }
            if (dist(E, Q) < 1e-3) continue;
            let same = false; for (const q of geo.values()) if (onAxis(E, q) && onAxis(Q, q)) { same = true; break; }
            if (!same) (groups[end] = groups[end] || new Set()).add(jointAt(Q));
          }
        }
      }
      Object.keys(groups).sort(cmp).forEach(e => { body[e] = [...groups[e]].sort(cmp); });
      const n = Object.keys(body).length; if (n) warn.push(`ปลายชิ้นส่วนวางชนชิ้นอื่น ${n} จุด: ผูกแข็งกับแนวแกนชิ้นที่รองรับ`);
    })();

    // ---------------- โมเดลวิเคราะห์
    const out = { joints: {}, secs: {}, frames: [], supports: {}, bodies: Object.entries(body).map(([e, p]) => [e, ...p]), cases: [], selfw: {}, loads: [], jloads: [] };
    const mats = Object.fromEntries((m.materials || []).map(x => [x.id, x])), used = new Set(extra), assumed = new Set();
    Object.entries(body).forEach(([e, p]) => { used.add(e); p.forEach(q => used.add(q)); });
    for (const x of M.values()) {
      if (lenOf(x) < 1e-6) { warn.push(`ชิ้นส่วน ${x.id} ยาวศูนย์ ข้าม`); continue; }
      const s = secById[x.section]; if (!s) throw new Error(`ชิ้น ${x.id}: ไม่พบหน้าตัด ${x.section}`);
      if (!out.secs[x.section]) { out.secs[x.section] = sectionProps(s, mats[x.material]); if (/^rc_/.test(s.kind) && !(mats[x.material] || {}).fc) assumed.add(x.material || '-'); }   // วัสดุตามชิ้นแรกของหน้าตัด เหมือน sap_export
      const f = { id: x.id, i: x.i, j: x.j, sec: x.section }; used.add(x.i); used.add(x.j);
      if (x.angle) f.ang = x.angle;
      if (x.releases) f.rel = { i: x.releases.i || [], j: x.releases.j || [] };
      if (s.kind === 'rc_rect' && Math.abs(P(x.i)[2] - P(x.j)[2]) < 1e-6) f.off = [0, 0, -s.h / 2];
      out.frames.push(f);
    }
    if (assumed.size) warn.push(`คอนกรีต ${[...assumed].join(', ')} ไม่ระบุกำลังอัด ใช้ 240 กก./ตร.ซม. (ลูกบาศก์) เป็นค่าสมมติ`);
    for (const [id, p] of N) if (used.has(id)) out.joints[id] = p;
    for (const s of m.supports || []) {
      if (!used.has(s.node)) { warn.push(`ฐานราก ${s.id}: จุด ${s.node} ไม่ต่อกับชิ้นส่วนใด`); continue; }
      const f = (s.fixity || 'fixed') === 'fixed'; out.supports[s.node] = [true, true, true, f, f, f];
    }

    // ---------------- น้ำหนัก
    const L = m.loads || {}, kind = {}, items = [...(L.member_loads || [])], wind = {};
    for (const p of L.patterns || []) { kind[p.id] = p.kind; out.cases.push(p.id); if (p.self_weight) out.selfw[p.id] = +p.self_weight; }
    const trib = (pos, lo, hi) => Object.fromEntries(pos.map((p, k) => [p, [k ? (pos[k - 1] + p) / 2 : lo, k + 1 < pos.length ? (pos[k + 1] + p) / 2 : hi]]));
    /** แป + แถบรับแรงวัดราบ [{ x, along, lo, hi }] */
    const purlinBands = (r, along) => {
      const kc = 1 - along, pur = [...M.values()].filter(x => x.type === 'purlin' && inOutline(x, r) && Math.abs(P(x.i)[kc] - P(x.j)[kc]) < 0.01), cs = r.outline.map(p => p[1 - along]), lo = Math.min(...cs), hi = Math.max(...cs), o = [];
      for (const [g0, g1] of r.form === 'gable' ? [[lo, (lo + hi) / 2], [(lo + hi) / 2, hi]] : [[lo, hi]]) {
        const mine = pur.filter(x => P(x.i)[kc] >= g0 - 1e-6 && P(x.i)[kc] <= g1 + 1e-6), T = trib(uniq(mine.map(x => rd(P(x.i)[kc], 6))), g0, g1);
        for (const x of mine) { const [a, b] = T[rd(P(x.i)[kc], 6)]; o.push({ x, along, lo: a, hi: b }); }
      }
      return o;
    };
    const cosP = r => Math.cos(r.pitch * Math.PI / 180), ridgeX = r => (r.ridge || 'X') === 'X';
    const toPurlins = (r, al, proj) => purlinBands(r, ridgeX(r) ? 0 : 1).map(b => ({ pattern: al.pattern, member: b.x.id, kind: 'uniform', value: rd(al.value * (b.hi - b.lo) / (proj ? 1 : cosP(r)), 4), dir: 'gravity' }));
    const toRafters = (r, al, proj) => {
      const ax = ridgeX(r) ? 0 : 1, xs = r.outline.map(p => p[ax]), mine = [...M.values()].filter(x => x.type === 'rafter' && inOutline(x, r) && Math.abs(P(x.i)[ax] - P(x.j)[ax]) < 1e-6);
      if (!mine.length) return [];
      const T = trib(uniq(mine.map(x => rd(P(x.i)[ax], 6))), Math.min(...xs), Math.max(...xs)), cs = r.outline.map(p => p[1 - ax]), ed = [Math.min(...cs), Math.max(...cs)];
      if (r.overhang && !mine.some(x => [x.i, x.j].some(n => ed.some(c => Math.abs(P(n)[1 - ax] - c) < 0.02)))) warn.push(`หลังคา ${r.id}: จันทันในโมเดลไม่ยื่นถึงชายคา น้ำหนักส่วนยื่นไม่ถูกรวม`);
      return mine.map(x => { const [a, b] = T[rd(P(x.i)[ax], 6)]; return { pattern: al.pattern, member: x.id, kind: 'uniform', value: rd(al.value * (b - a), 4), dir: proj ? 'gravity_proj' : 'gravity' }; });
    };
    let geo_ = null; const geoMem = () => geo_ || (geo_ = [...M.values()].map(x => ({ id: x.id, type: x.type, a: P(x.i), b: P(x.j) })));
    const rdItem = q => Object.assign({}, q, { value: Array.isArray(q.value) ? q.value.map(v => rd(v, 4)) : rd(q.value, 4) }, q.at === undefined ? {} : { at: Array.isArray(q.at) ? q.at.map(v => rd(v, 5)) : rd(q.at, 5) });
    const slabs = Object.fromEntries((m.slabs || []).map(s => [s.id, s]));
    for (const al of L.area_loads || []) for (const t of al.targets) {
      if (slabs[t]) continue;   // พื้นวางบนดินไม่ลงคาน · พื้นลอยดู slabLoads
      const r = roofs.find(q => q.id === t);
      if (!r) { warn.push(`น้ำหนัก ${al.id}: ไม่พบเป้าหมาย ${t}`); continue; }
      if (r.form === 'custom' || r.form === 'hip' || r.form === 'flat') {   // หลายผืน: lib/roofplane.js
        const g = RoofPlane.gravity(r, geoMem(), al.pattern, +al.value, kind[al.pattern] === 'roof_live' || al.per === 'plan', al.on); for (const q of g.items) items.push(rdItem(q));
        if (g.bare) warn.push(`หลังคา ${t}: ${g.bare} ผืนไม่พบแปหรือจันทันในโมเดล`); if (g.far > 0.05) warn.push(`หลังคา ${t}: พื้นที่ ${g.far.toFixed(1)} ตร.ม. อยู่ห่างจันทันเกิน 1.6 ม.`); continue;
      }
      if (r.form !== 'gable' && r.form !== 'shed') { warn.push(`หลังคา ${t} แบบ ${r.form}: ยังไม่แปลงน้ำหนักลงแป/จันทันอัตโนมัติ`); continue; }
      const proj = kind[al.pattern] === 'roof_live' || al.per === 'plan', pu = al.on === 'rafter' ? [] : toPurlins(r, al, proj), got = pu.length ? pu : toRafters(r, al, proj);
      if (!got.length) warn.push(`หลังคา ${t}: ไม่พบแปหรือจันทันในโมเดล`);
      items.push(...got);
    }
    const slabOut = {}; slabLoads(); windLoads();
    /** พื้นลอย: area_loads + น้ำหนักตัวเองของพื้นตามตัวคูณของกรณี → คานรอบแผ่น (lib/slabload.js) */
    function slabLoads() {
      const beams = [...M.values()].filter(x => ['beam', 'tie_beam', 'steel_beam'].includes(x.type)).map(x => { const s = secById[x.section] || {}; return { id: x.id, a: P(x.i), b: P(x.j), w: +(s.b || (s.dims || {}).b || 0.1) }; });
      for (const s of m.slabs || []) {
        if (s.kind === 'ground') continue; const mt = mats[s.material] || {}, q = (L.patterns || []).filter(p => p.self_weight).map(p => [p.id, +p.self_weight * s.t * (mt.unit_weight === undefined ? 2400 : mt.unit_weight)]).concat((L.area_loads || []).filter(a => a.targets.includes(s.id)).map(a => [a.pattern, +a.value]));
        const r = slabOut[s.id] = SlabLoad.run(s, beams); if (!q.length) continue; r.why.forEach(w => warn.push(`พื้น ${s.id}: ${w}`));
        for (const [pat, v] of q) for (const [id, s0, s1, w0, w1] of r.loads) items.push({ id: 'SLAB-' + s.id, pattern: pat, member: id, kind: 'trapezoid', dir: 'gravity', at: [rd(s0, 5), rd(s1, 5)], value: [rd(v * w0, 4), rd(v * w1, 4)] });
      }
    }
    function windLoads() {
      const W = L.wind; if (!W) return;
      if (!W.zones || !W.derived) { if (!(L.member_loads || []).some(q => kind[q.pattern] === 'wind')) warn.push('ข้อมูลลมเป็นรูปแบบเก่า ไม่ได้คิดแรงลม'); return; }
      if (W.derived.method === 'members') return;   // ลงเป็นน้ำหนักบนชิ้นและบนพื้นแล้ว (lib/buildload.js)
      if (W.derived.method === 'planes') { const r = RoofPlane.wind(m, geoMem(), W); r.items.forEach(q => items.push(rdItem(q))); Object.assign(wind, r.sum); warn.push(...r.warn); return; }
      const byPat = new Map(); W.zones.forEach(z => push(byPat, z.pattern, z));
      const bands = Object.fromEntries(roofs.map(r => [r.id, purlinBands(r, ridgeX(r) || (r.form === 'shed' && String(r.low || 'y')[0] === 'y') ? 0 : 1)]));
      const cols = [...M.values()].filter(x => { if (x.type !== 'column' && x.type !== 'steel_column') return false; const a = P(x.i), b = P(x.j); return Math.abs(a[0] - b[0]) <= 1e-6 && Math.abs(a[1] - b[1]) <= 1e-6 && Math.min(a[2], b[2]) >= -0.05; });
      for (const [pid, zs] of byPat) {
        const sum = wind[pid] = [0, 0, 0];
        for (const rid of new Set(zs.filter(z => z.on === 'roof').map(z => z.target))) {
          const r = roofs.find(q => q.id === rid), rz = zs.filter(z => z.on === 'roof' && z.target === rid);
          for (const { x, along, lo, hi } of bands[rid]) {
            const a = P(x.i), b = P(x.j), ca = a[along], cb = b[along], mn = Math.min(ca, cb), mx = Math.max(ca, cb), pts = [ca, cb], con = [], segs = [];
            for (const z of rz) {
              const R = z.rect, [a0, a1, b0, b1] = along === 0 ? [R[0], R[2], R[1], R[3]] : [R[1], R[3], R[0], R[2]], ov = Math.min(hi, b1) - Math.max(lo, b0);
              if (ov <= 1e-9) continue; con.push([a0, a1, -z.value * ov / cosP(r)]); pts.push(Math.min(Math.max(a0, mn), mx), Math.min(Math.max(a1, mn), mx));
            }
            const u = uniq(pts);
            for (let k = 0; k + 1 < u.length; k++) {
              const s0 = u[k], s1 = u[k + 1]; if (s1 - s0 < 1e-6) continue;
              const mid = (s0 + s1) / 2, w = con.reduce((s, c) => s + (mid >= c[0] - 1e-9 && mid <= c[1] + 1e-9 ? c[2] : 0), 0), q = segs[segs.length - 1];
              if (q && Math.abs(q[2] - w) < 1e-9 && Math.abs(q[1] - s0) < 1e-9) q[1] = s1; else segs.push([s0, s1, w]);
            }
            const n = roofNormal(r, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
            for (const [s0, s1, w] of segs) {
              if (Math.abs(w) < 1e-9) continue; const [d0, d1] = [Math.abs(s0 - ca), Math.abs(s1 - ca)].sort((p, q) => p - q);
              items.push({ pattern: pid, member: x.id, kind: 'trapezoid', at: [rd(d0, 5), rd(d1, 5)], value: [rd(w, 4), rd(w, 4)], dir: 'local2' }); for (let i = 0; i < 3; i++) sum[i] += w * (d1 - d0) * n[i];
            }
          }
        }
        for (const axis of ['X', 'Y']) {
          const fz = zs.filter(z => z.on === 'face' && z.axis === axis), ka = axis === 'X' ? 0 : 1, kb = 1 - ka, F = W.derived.faces;
          for (const at of uniq(fz.map(z => z.at))) {
            const mine = cols.filter(c => Math.abs(P(c.i)[ka] - at) < 1e-3).sort((p, q) => P(p.i)[kb] - P(q.i)[kb]);
            if (!mine.length) { warn.push(`ลม ${pid}: ไม่พบเสาบนผนังแนว ${'xy'[ka]} = ${at.toFixed(2)}`); continue; }
            const [loF, hiF] = F[axis === 'X' ? 'Y' : 'X'], sgn = Math.abs(at - Math.min(...F[axis])) < 1e-6 ? 1 : -1, stacks = new Map();
            for (const c of mine.slice().sort((p, q) => (p.type !== 'column') - (q.type !== 'column') || P(p.i)[kb] - P(q.i)[kb])) {
              const v = P(c.i)[kb]; let k = [...stacks.keys()].find(s => Math.abs(s - v) <= 0.10 + 1e-6); if (k === undefined) k = rd(v, 4); push(stacks, k, c);
            }
            const pos = [...stacks.keys()].sort((p, q) => p - q);
            pos.forEach((sp, k) => {
              const t0 = k ? (pos[k - 1] + sp) / 2 : loF, t1 = k + 1 < pos.length ? (sp + pos[k + 1]) / 2 : hiF; let f = 0;
              for (const z of fz) { if (Math.abs(z.at - at) > 1e-6) continue; const ov = Math.min(t1, z.range[1]) - Math.max(t0, z.range[0]); if (ov > 1e-9) f += z.value * ov; }
              if (Math.abs(f) < 1e-9) return; f *= sgn;
              const topZ = c => Math.max(P(c.i)[2], P(c.j)[2]), stk = stacks.get(sp).slice().sort((p, q) => topZ(p) - topZ(q));
              for (const c of stk) { items.push({ pattern: pid, member: c.id, kind: 'uniform', value: rd(f, 4), dir: axis }); sum[ka] += f * Math.abs(P(c.i)[2] - P(c.j)[2]); }
              const c = stk[stk.length - 1], a = P(c.i), b = P(c.j), hz = roofZ(roofs[0], a[0], a[1]) - topZ(c);
              if (hz > 1e-6) { items.push({ pattern: pid, member: c.id, kind: 'point', at: a[2] > b[2] ? 0 : rd(Math.abs(a[2] - b[2]), 5), value: rd(f * hz, 4), dir: axis }); sum[ka] += f * hz; }
            });
          }
        }
      }
    }
    const DIR = { gravity: 'G', gravity_proj: 'GP', X: 'X', Y: 'Y', Z: 'Z', local1: '1', local2: '2', local3: '3' };
    for (const q of items) {
      const x = M.get(q.member); if (!x) { warn.push(`น้ำหนัก ${q.id}: ไม่พบชิ้นส่วน ${q.member}`); continue; }
      const Lm = lenOf(x), o = { case: q.pattern, frame: q.member, dir: DIR[q.dir || 'gravity'] }; if (q.id) o.src = q.id;
      if (q.kind === 'uniform') Object.assign(o, { a: 0, b: Lm, wa: +q.value, wb: +q.value });
      else if (q.kind === 'trapezoid') { const [a, b] = q.at || [0, null], e = b === null || b === undefined ? Lm : b; if (e - a < 1e-4) { warn.push(`น้ำหนัก ${q.id}: ช่วงยาวศูนย์ ข้าม`); continue; } Object.assign(o, { a, b: e, wa: +q.value[0], wb: +q.value[1] }); }
      else { const at = q.at || 0; Object.assign(o, { a: at >= Lm - 1e-4 ? Lm : at <= 1e-4 ? 0 : at, P: +q.value }); }
      out.loads.push(o);
    }
    for (const q of L.node_loads || []) {
      if (!out.joints[q.node]) { warn.push(`น้ำหนัก ${q.id}: จุด ${q.node} ไม่ต่อกับชิ้นส่วนใด`); continue; }
      out.jloads.push({ case: q.pattern, joint: q.node, F: q.force.map(Number), src: q.id });
    }
    const combos = Object.fromEntries((m.combos || []).map(c => [c.id, Object.assign({}, c.factors)]));
    if (!out.cases.length) warn.push('โมเดลยังไม่มีน้ำหนักบรรทุก');
    return { model: out, combos, warn, merged, body, lost: islands(out), wind, slabs: slabOut };
  }

  /** กลุ่มชิ้นส่วนที่ไม่ต่อถึงจุดรองรับ [[id, ...], ...] */
  function islands(m) {
    const par = {}, f = a => { while (par[a] !== undefined) a = par[a]; return a; }, u = (a, b) => { a = f(a); b = f(b); if (a !== b) par[a] = b; }, J = Object.entries(m.joints);
    for (const x of m.frames) {
      u(x.i, x.j); const a = m.joints[x.i], b = m.joints[x.j], L = dist(a, b), d = b.map((v, k) => (v - a[k]) / L);
      for (const [id, p] of J) { const t = (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]; if (t > 1e-3 && t < L - 1e-3 && dist(p, a.map((v, k) => v + d[k] * t)) < 1e-3) u(id, x.i); }
    }
    m.bodies.forEach(b => b.forEach(p => u(b[0], p)));
    const ok = new Set(Object.keys(m.supports).map(f)), G = {}; m.frames.forEach(x => { const r = f(x.i); if (!ok.has(r)) (G[r] = G[r] || []).push(x.id); });
    return Object.values(G).map(g => g.sort(cmp));
  }
  return { build, islands, sectionProps, E_STEEL };
});

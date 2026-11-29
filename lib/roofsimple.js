/* UD Total Station — ออกแบบโครงหลังคาเหล็กอย่างง่าย (ไม่ต้องมีโมเดล) · M6 ก้อน 4
 * ที่มา: RC_Design_WSD_Fixed_iterative_calc_UDfix.xlsm ชีต Purlin / Rafter / Hip rafter / Valley rafter / Ridge / Pole-pate
 *
 * มี 2 ชุด
 *  - RoofSimple.excel.*  คำนวณเหมือนชีตทุกสูตร (รวมจุดที่ผิด) — ใช้ทดสอบเทียบ LibreOffice เท่านั้น
 *  - RoofSimple.purlin / rafter / hip / beam  ค่าที่ใช้จริง — ตกลงกับ Earth 29 พ.ย. 2569:
 *      ชุดน้ำหนัก ASD กฎกระทรวง 2566 ข้อ 6 (ชุดเดียวกับที่ส่ง SAP: D, D+Lr, D+W, D+0.75Lr+0.75W, 0.6D+W) ลมกด/ลมยกตั้งฉากหลังคา (กรอกจาก มยผ.1311)
 *      ตรวจ AISC 89 เต็มด้วย steelasd (LTB, เฉือน, H1/H2, เตือน b/t) เหมือนการ์ดเหล็กจากผล SAP
 *      โมเมนต์แป wL²/8 (เลือก wL²/10 สำหรับแปต่อเนื่องได้) · การโก่ง L/n (ค่าเริ่มต้น 240 · ช่วงยื่น 2L/n)
 *      ตะเฆ่/อกไก่/อะเส รับน้ำหนักจากแรงปฏิกิริยาจันทันอัตโนมัติ (แผ่สม่ำเสมอ แก้เองได้)
 * หน่วย: กก., ม., กก./ม., กก./ตร.ม. · หน่วยแรง ksc · การโก่ง ซม.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./steelsec.js'), require('./steelasd.js'));
  else root.RoofSimple = factory(root.SteelSec, root.SteelASD);
})(typeof self !== 'undefined' ? self : this, function (Sec, ASD) {
  'use strict';
  const r4 = v => (typeof v === 'number' && isFinite(v) ? Math.round(v * 1e4) / 1e4 : v);
  const D2R = Math.PI / 180;

  // เหล็กเส้นทำ sag rod (ตาราง RC_Design ชีต Purlin AY74:BD91 — ชื่อ, Ø มม., กก./ม., พื้นที่ ตร.ซม.)
  const RODS = [['RB6', 6, 0.222, 0.283], ['RB9', 9, 0.499, 0.636], ['RB12', 12, 0.888, 1.131], ['RB15', 15, 1.387, 1.767], ['RB19', 19, 2.226, 2.835],
    ['RB25', 25, 3.853, 4.909], ['RB28', 28, 4.834, 6.158], ['RB34', 34, 7.127, 9.079], ['DB10', 10, 0.616, 0.785], ['DB12', 12, 0.888, 1.131],
    ['DB16', 16, 1.578, 2.01], ['DB20', 20, 2.466, 3.146], ['DB22', 22, 2.984, 3.801], ['DB25', 25, 3.853, 4.908], ['DB28', 28, 4.834, 6.157],
    ['DB32', 32, 6.313, 8.042], ['DB36', 36, 7.99, 10.178], ['DB40', 40, 9.865, 12.566]].map(([name, d, w, A]) => ({ name, d, w, A }));
  const rod = n => RODS.find(r => r.name === String(n || '').replace(/\s+/g, '').toUpperCase());
  // กำลังวัสดุเหล็กเส้นทำเกลียว (Fy/Fu ksc) — RB = SR24, DB = SD40
  const rodMat = r => (/^DB/.test(r.name) ? { Fy: 4000, Fu: 5700 } : { Fy: 2400, Fu: 3900 });

  // ============================================================ ตาม Excel (เพื่อทดสอบ)
  /** ลมสูตรเก่าในชีต (กดลง) ต่อ ม. = WL·2sinθ/(1+sin²θ)·s */
  const xWin = (WL, th, s) => WL * (2 * Math.sin(th)) / (1 + Math.sin(th) ** 2) * s;
  const excel = {
    /** ชีต Purlin · i: {Fy, E, DL(S21), sw(S22), LL(S23), WL(S24), etc(S25), H(AE21), L(AE22), s(AE23), D(AE24), sag(G25 true/false), rows(AE37),
     *  sec: {Ix, Iy, Sx, Sy, w}, rodA (AE39), FyRod (G39)} */
    purlin(i) {
      const th = Math.atan(i.H / (i.L / 2)), n = i.rows || 1, sag = !!i.sag;
      const Wg = (i.DL + i.LL + i.etc) * i.s + i.sw, Wx = Wg * Math.sin(th), win = xWin(i.WL, th, i.s);
      const Wy = i.WL === 0 ? Wg * Math.cos(th) : 0.75 * (Wg * Math.cos(th) + win);
      const Ls = sag ? i.D / (n + 1) : i.D, Fb = 0.6 * i.Fy;
      const Mx = Wy * i.D ** 2 / 9, My = Wx * Ls ** 2 / 9;
      const Sreq = Math.max(Mx, My) * 100 / Fb;
      const dAy = i.D * 100 / 360, dy = 5 * Wy * (i.D * 100) ** 4 / (384 * 100 * i.E * i.sec.Ix);
      const dAx = Ls * 100 / 360, dx = 5 * Wx * (Ls * 100) ** 4 / (384 * 100 * i.E * i.sec.Iy);
      const fb = Mx * 100 / i.sec.Sx + My * 100 / (sag ? i.sec.Sy / (n + 1) : i.sec.Sy);
      const o = { th: th / D2R, Wg, Wx, Wy, win, Mx, My, Sreq, dAy, dy, dAx, dx, fb, Fb };
      if (sag) {
        const slope = Math.hypot(i.H, i.L / 2), nP = Math.ceil(slope / i.s) + 1, trib = i.D / (n + 1);
        const T = ((i.DL + i.LL + i.etc) * trib * slope + i.sec.w * trib * nP) * Math.sin(th);
        Object.assign(o, { slope, nP, trib, T, AsReq: T / (0.6 * i.FyRod), As: i.rodA });
      }
      o.ok = dy <= dAy && dx <= dAx && fb <= Fb && (!sag || o.AsReq <= o.As);
      return o;
    },
    /** ชีต Rafter · i: {Fy, E, DL, sw(น้ำหนักแป S22), LL, WL, etc, wr(น้ำหนักจันทัน S26), H, L3(AE22), L4(AE23), D(AE24), s(AE25), sec:{Ix,Sx,Sy}} */
    rafter(i) {
      const L = (i.L4 + i.L3) * 2, th = Math.atan(i.H / (L / 2));
      const slope = Math.hypot(i.H, L / 2), a = i.L3 / Math.cos(th), l = slope - a;
      const Wg = (i.DL + i.LL + i.etc) * i.s + i.sw, win = xWin(i.WL, th, i.s);
      const qn = i.WL === 0 ? Wg * Math.cos(th) : 0.75 * (Wg * Math.cos(th) + win);
      const W = qn * i.D / 2 / i.s * 2 + i.wr * Math.cos(th), Wx = (Wg + i.wr) * Math.sin(th), My = Wx * i.s ** 2 / 9;
      const o = Object.assign({ th: th / D2R, Wg, win, qn, W, Wx, My }, xOverhang(W, l, a, i.E, i.sec.Ix, 1));
      o.Fb = 0.6 * i.Fy; o.Sreq = Math.max(o.Mx, My) * 100 / o.Fb; o.fb = o.Mx * 100 / i.sec.Sx + My * 100 / i.sec.Sy;
      o.reac1 = o.R2 / i.D; o.reac2 = o.R1 * 2 / i.D; o.reac3 = (W / Math.cos(th)) * l / 2 * 2;
      o.ok = o.dmax <= o.dA && o.fb <= o.Fb;
      return o;
    },
    /** ชีต Hip rafter / Valley rafter · i: {Fy, E, wself(S21), wt(S22), H, L2(AE23), L3(AE24), nst(G38 1/2), sec:{Ix,Sx}} */
    hip(i) {
      const L1 = i.L2 + i.L3, th = Math.atan(i.H / L1), slope = Math.hypot(i.H, L1), a = i.L2 / Math.cos(th), l = slope - a;
      const W = (i.wt + i.wself) * Math.cos(th), n = i.nst === 2 ? 2 : 1;
      const o = Object.assign({ th: th / D2R, W, l, a }, xOverhang(W, l, a, i.E, i.sec.Ix, n));
      o.Sreq = o.Mx * 100 / (0.6 * i.Fy); o.Rmax = o.R2; o.Rmin = o.R1;
      o.ok = o.dmax <= o.dA;   // ชีตไม่ตรวจหน่วยแรงดัด (Y39 ว่าง)
      return o;
    },
    /** ชีต Ridge / Pole-pate · i: {Fy, E, wself(S21), wt(S22), L(AE22), nst(G35), sec:{Ix}} */
    beam(i) {
      const w = i.wt + i.wself, n = i.nst === 2 ? 2 : 1;
      const M = w * i.L ** 2 / 8, d = 5 * (w / 100) * (i.L * 100) ** 4 / (384 * i.E * i.sec.Ix * n), dA = i.L * 100 / 360;
      return { w, M, Sreq: M * 100 / (0.6 * i.Fy), d, dA, R: w * i.L / 2, ok: d <= dA };
    }
  };
  /** คานยื่นข้างเดียว (AISC case 24) ตามสูตรในชีต — รวมสูตรโก่งปลายยื่นที่หน่วยปน (AT49) */
  function xOverhang(W, l, a, E, Ix, n) {
    const R1 = W / (2 * l) * (l * l - a * a), V2 = W * a, V3 = W / (2 * l) * (l * l + a * a);
    const M1 = W / (8 * l * l) * (l + a) ** 2 * (l - a) ** 2, M2 = W * a * a / 2, Mx = Math.max(M1, M2);
    const x = R1 / W, c = 100;
    const dx = (W / 100 * x * c) / (24 * E * Ix * n * l * c) * ((l * c) ** 4 - 2 * (l * c) ** 2 * (x * c) ** 2 + l * c * (x * c) ** 3 - 2 * (a * c) ** 2 * (l * c) ** 2 + 2 * (a * c) ** 2 * (x * c) ** 2);
    const dt = -(W / 100 * a * c / (24 * E * Ix * n)) * (4 * (a * c) ** 2 * (l * c) - (l * c) ** 3 + 6 * (a * c) ** 2 * a - 4 * (a * c) * (a * c) ** 2 + (a * c) ** 3);
    return { R1, R2: V2 + V3, M1, M2, Mx, xv: x, dx, dt, dmax: Math.max(dx, dt), dA: l * 100 / 360, l, a };
  }
  // ============================================================ ค่าที่ใช้จริง
  /** ชุดน้ำหนัก ASD กฎกระทรวง 2566 ข้อ 6 (ตรงกับที่ส่ง SAP) · Wd = ลมกด, Wu = ลมยก */
  const COMBOS = [
    { id: 'D', f: { D: 1 } }, { id: 'D+Lr', f: { D: 1, Lr: 1 } },
    { id: 'D+Wd', f: { D: 1, Wd: 1 } }, { id: 'D+Wu', f: { D: 1, Wu: 1 } },
    { id: 'D+.75Lr+.75Wd', f: { D: 1, Lr: 0.75, Wd: 0.75 } }, { id: 'D+.75Lr+.75Wu', f: { D: 1, Lr: 0.75, Wu: 0.75 } },
    { id: '.6D+Wd', f: { D: 0.6, Wd: 1 } }, { id: '.6D+Wu', f: { D: 0.6, Wu: 1 } }
  ];
  const CASES = ['D', 'Lr', 'Wd', 'Wu'];
  const comb = (f, c) => CASES.reduce((s, k) => s + (f[k] || 0) * (c[k] || 0), 0);
  const secOf = sec => (typeof sec === 'string' ? Sec.props(sec.replace(/^\[\]-?/, 'BOX')) : sec);

  /**
   * คานช่วงเดียว จุดรองรับที่ x = 0 และ x = l มีช่วงยื่น a ต่อจาก x = l (a = 0 = ไม่มี) รับ q(x) กก./ม. (+ = ทิศเดียวกับแรงโน้มถ่วง/กดลงหลังคา)
   * คำนวณเชิงตัวเลข (แบ่ง N ช่วง) → {x[], V[], M[] (+ = ท้องช้าง), v[] ซม. (+ = ลง), R0, Rl}
   */
  function beamOH(l, a, q, EI, N = 240) {
    // จุดแบ่ง: ช่วงใน N ช่อง + ช่วงยื่นระยะเท่า ๆ กัน — ให้จุดรองรับ x = l ตรงจุดแบ่งพอดี
    const nA = a > 0 ? Math.max(8, Math.round(N * a / l)) : 0, X = [];
    for (let k = 0; k <= N; k++) X.push(l * k / N);
    for (let k = 1; k <= nA; k++) X.push(l + a * k / nA);
    const n = X.length - 1, kl = N, Q = X.map(x => q(x)), S1 = [0], S2 = [0];   // S1 = ∫q, S2 = ∫q·t (สี่เหลี่ยมคางหมู)
    for (let k = 1; k <= n; k++) { const h = X[k] - X[k - 1]; S1.push(S1[k - 1] + (Q[k - 1] + Q[k]) / 2 * h); S2.push(S2[k - 1] + (Q[k - 1] * X[k - 1] + Q[k] * X[k]) / 2 * h); }
    const Rl = S2[n] / l, R0 = S1[n] - Rl;
    const V = X.map((x, k) => R0 - S1[k] + (k > kl ? Rl : 0));
    const M = X.map((x, k) => R0 * x - (x * S1[k] - S2[k]) + (k > kl ? Rl * (x - l) : 0));
    // การโก่ง (+ = ลง): EI·v'' = −M · v(0) = v(l) = 0 · M กก.-ม., EI กก.-ซม.² → ×1e6 = ซม.
    const th = [0], vt = [0];
    for (let k = 1; k <= n; k++) { const h = X[k] - X[k - 1]; th.push(th[k - 1] - (M[k - 1] + M[k]) / 2 * h); vt.push(vt[k - 1] + (th[k - 1] + th[k]) / 2 * h); }
    const c = -vt[kl] / l;
    const v = vt.map((y, k) => (y + c * X[k]) / EI * 1e6);
    return { x: X, V, M, v, R0, Rl, kl };
  }
  /** ช่วงที่โมเมนต์เป็นลบ (ปีกล่างรับแรงอัด) → [{x0, x1, Mmin}] */
  function negSpans(B) {
    const out = []; let s = null;
    B.M.forEach((m, k) => {
      if (m < -1e-9) { if (!s) s = { x0: B.x[k], x1: B.x[k], Mmin: m }; s.x1 = B.x[k]; s.Mmin = Math.min(s.Mmin, m); }
      else if (s) { out.push(s); s = null; }
    });
    if (s) out.push(s);
    return out;
  }
  /** สรุปแถวแรงสำหรับ steelasd จากแผนภาพโมเมนต์ของชุดหนึ่ง · LbPos = ระยะค้ำปีกบน */
  function rowsFromBeam(B, combo, LbPos, extra = {}) {
    const rows = [], Vmax = Math.max(...B.V.map(Math.abs));
    const Mpos = Math.max(0, ...B.M);
    if (Mpos > 1e-9) rows.push(Object.assign({ combo, P: 0, Mx: Mpos, V2: Vmax, opt: { Lb: r4(LbPos), cb: 1, LbHow: 'ปีกบน ค้ำทุกระยะ ' + r4(LbPos) + ' ม.' } }, extra.pos || {}));
    for (const sp of negSpans(B)) {
      const Lb = Math.max(sp.x1 - sp.x0, 1e-3);
      rows.push(Object.assign({ combo, P: 0, Mx: -sp.Mmin, V2: Vmax, opt: { Lb: r4(Lb), cb: 1, LbHow: `ปีกล่าง ${r4(sp.x0)}–${r4(sp.x1)} ม. (ช่วงโมเมนต์ลบ)` } }, extra.neg || {}));
    }
    if (!rows.length) rows.push({ combo, P: 0, Mx: 0, V2: Vmax, opt: { Lb: r4(LbPos), cb: 1, LbHow: '-' } });
    return rows;
  }
  const deflOf = (B, l, a, n) => {
    let dSpan = 0, dTip = 0;
    B.v.forEach((y, k) => { if (k <= B.kl) dSpan = Math.max(dSpan, Math.abs(y)); });
    if (a > 0) dTip = Math.abs(B.v[B.v.length - 1]);
    return { dSpan, aSpan: l * 100 / n, dTip, aTip: a > 0 ? 2 * a * 100 / n : 0 };
  };
  const pickWorst = (all) => all.reduce((w, r) => (!w || r.ratio > w.ratio ? r : w), null);
  const fin = (o, s, mat, res, dl) => {
    const dr = Math.max(0, ...dl.map(d => d.ratio));
    o.res = res; o.dRatio = r4(dr); o.ratio = r4(Math.max(res.ratio, dr)); o.ok = res.ok && dr <= 1 + 1e-9;
    o.sec = s.name; o.w = r4(s.w); o.mat = mat;
    return o;
  };

  /**
   * แป · p: {sec, mat ('Fe-24'), slope องศา (หรือ H, L → atan(H/(L/2))), D ม. (ช่วงแป = ระยะจันทัน), s ม. (ระยะแป),
   *   DL กก./ตร.ม. (วัสดุมุง), SDL (อื่น ๆ เช่น ฉนวน ฝ้าแขวน), Lr, Wd ลมกด, Wu ลมยก (ขนาดบวก ตั้งฉากหลังคา),
   *   rows sag rod 0–4 แถว, coef 8/10, n 240, rod 'RB9'}
   * แกนแข็ง (x) รับแรงตั้งฉากหลังคา ช่วง D · แกนอ่อน (y) รับแรงขนานหลังคา ช่วง D/(rows+1)
   * Lb: แรงกด (ปีกบนรับแรงอัด) = ช่วง sag rod (แผ่นมุงยึดปีกบน — เผื่อไว้) · ลมยก (ปีกล่าง) = D · Cb = 1
   */
  function purlin(p) {
    const s = secOf(p.sec), mat = ASD.material(p.mat);
    const th = (p.slope != null ? p.slope : Math.atan(p.H / (p.L / 2)) / D2R) * D2R;
    const rows = Math.max(0, Math.min(4, Math.round(p.rows || 0))), coef = p.coef === 10 ? 10 : 8, n = p.n || 240;
    const D = p.D, sp = p.s, Ls = D / (rows + 1);
    const o = { kind: 'purlin', th: r4(th / D2R), D, s: sp, Ls: r4(Ls), coef, n, rows, warn: [] };
    if (!s) { o.warn.push(`อ่านหน้าตัด "${p.sec}" ไม่ได้`); o.ok = false; o.ratio = Infinity; return o; }
    // น้ำหนักต่อ ม. ตามกรณี (แนวดิ่ง: D, Lr · ตั้งฉากหลังคา: Wd, Wu)
    const qv = { D: ((p.DL || 0) + (p.SDL || 0)) * sp + s.w, Lr: (p.Lr || 0) * sp };
    const qN = { D: qv.D * Math.cos(th), Lr: qv.Lr * Math.cos(th), Wd: (p.Wd || 0) * sp, Wu: -(p.Wu || 0) * sp };
    const qT = { D: qv.D * Math.sin(th), Lr: qv.Lr * Math.sin(th), Wd: 0, Wu: 0 };
    Object.assign(o, { qv, qN, qT });
    const E = mat.E, list = [], dl = [];
    for (const c of COMBOS) {
      const qn = comb(c.f, qN), qt = comb(c.f, qT);
      const Mx = qn * D * D / coef, My = qt * Ls * Ls / coef;
      const up = qn < 0;
      list.push({ combo: c.id, P: 0, Mx, My, V2: Math.abs(qn) * D / 2, V3: Math.abs(qt) * Ls / 2, qn, qt,
        opt: { Lb: up ? D : Ls, cb: 1, LbHow: up ? `ปีกล่าง (ลมยก) ช่วงเต็ม ${r4(D)} ม.` : `ปีกบน ระยะ sag rod ${r4(Ls)} ม.` } });
      const dy = 5 * Math.abs(qn) / 100 * (D * 100) ** 4 / (384 * E * s.Ix), dx = 5 * Math.abs(qt) / 100 * (Ls * 100) ** 4 / (384 * E * s.Iy);
      dl.push({ combo: c.id, axis: 'y (ตั้งฉากหลังคา)', d: r4(dy), allow: r4(D * 100 / n), ratio: r4(dy / (D * 100 / n)) });
      dl.push({ combo: c.id, axis: 'x (ขนานหลังคา)', d: r4(dx), allow: r4(Ls * 100 / n), ratio: r4(dx / (Ls * 100 / n)) });
    }
    const res = ASD.checkAll(s, list, { mat, Lx: D, Ly: Ls });
    list.forEach((f, k) => { res.rows[k].Mx = r4(f.Mx); res.rows[k].My = r4(f.My); res.rows[k].qn = r4(f.qn); res.rows[k].qt = r4(f.qt); });
    o.defl = pickWorst(dl); o.deflAll = dl;
    o.R = { D: r4(qN.D * D / 2), Lr: r4(qN.Lr * D / 2), Wd: r4(qN.Wd * D / 2), Wu: r4(qN.Wu * D / 2) };   // ต่อจุดที่จันทัน (ตั้งฉาก)
    // sag rod: แรงขนานหลังคาจากแปทุกตัวใน 1 ลาดสะสมที่แถวบนสุด (ชุด D+Lr)
    if (rows > 0) {
      const slope = p.slopeLen || (p.L ? Math.hypot(p.H, p.L / 2) : null);
      const nP = slope ? Math.ceil(slope / sp) + 1 : p.nPurlin || 0, trib = Ls;
      const T = (qT.D + qT.Lr) * trib * nP;
      const rd = rod(p.rod || 'RB9') || rod('RB9'), rm = rodMat(rd), Ft = 0.33 * rm.Fu;
      const need = T / Ft, sugg = RODS.filter(r => /^RB/.test(r.name) && r.A * 0.33 * rodMat(r).Fu >= T)[0];
      o.sag = { nP, trib: r4(trib), T: r4(T), rod: rd.name, A: rd.A, Ft: r4(Ft), Areq: r4(need), ratio: r4(need / rd.A), ok: need <= rd.A + 1e-9, sug: sugg ? sugg.name : null,
        how: 'T = Σ แรงขนานหลังคา (D+Lr) × ระยะ sag rod × จำนวนแป · Ft = 0.33Fu บนพื้นที่ปกติของเหล็กเส้น (AISC 89 J3 เกลียว)' };
      if (!nP) o.warn.push('ไม่รู้จำนวนแปในลาด — ใส่ความยาวลาด (slopeLen) หรือจำนวนแป');
    }
    fin(o, s, mat, res, [o.defl]);
    if (o.sag && !o.sag.ok) { o.ok = false; o.ratio = Math.max(o.ratio, o.sag.ratio); }
    return o;
  }

  /**
   * จันทัน · p: {sec, mat, H, L3 (ยื่นชายคา ราบ), L4 (ครึ่งช่วงด้านใน ราบ), D (ระยะจันทัน), s (ระยะแป), DL, SDL, Lr, Wd, Wu,
   *   wp กก./ม. (น้ำหนักแป ค่าเริ่มต้นจากผลแป), n}
   * จันทันวางบนจุดรองรับที่สัน (x = 0) และอะเส/คาน (x = l) ยื่นชายคา a · รับแรงตั้งฉากเป็นแผ่สม่ำเสมอ (ตามชีต)
   * แรงขนานหลังคา → แรงอัดตามแกน (ค่าที่จุดรองรับล่าง) · KLx = l, KLy = ระยะแป · Lb ปีกบน = ระยะแป, ปีกล่าง = ช่วงโมเมนต์ลบ
   */
  function rafter(p) {
    const s = secOf(p.sec), mat = ASD.material(p.mat), n = p.n || 240;
    const L = (p.L4 + p.L3) * 2, th = Math.atan(p.H / (L / 2)), slope = Math.hypot(p.H, L / 2), a = p.L3 / Math.cos(th), l = slope - a;
    const o = { kind: 'rafter', th: r4(th / D2R), l: r4(l), a: r4(a), slope: r4(slope), D: p.D, s: p.s, n, warn: [] };
    if (!s) { o.warn.push(`อ่านหน้าตัด "${p.sec}" ไม่ได้`); o.ok = false; o.ratio = Infinity; return o; }
    const qv = { D: ((p.DL || 0) + (p.SDL || 0)) * p.D + (p.wp || 0) * p.D / p.s + s.w, Lr: (p.Lr || 0) * p.D };
    const qN = { D: qv.D * Math.cos(th), Lr: qv.Lr * Math.cos(th), Wd: (p.Wd || 0) * p.D, Wu: -(p.Wu || 0) * p.D };
    const qT = { D: qv.D * Math.sin(th), Lr: qv.Lr * Math.sin(th), Wd: 0, Wu: 0 };
    Object.assign(o, { qv, qN, qT });
    const EI = mat.E * s.Ix, list = [], dl = [], B = {};
    for (const k of CASES) B[k] = beamOH(l, a, () => qN[k], EI);
    o.R = {};   // แรงปฏิกิริยาต่อจันทัน 1 ตัว (ตั้งฉากหลังคา) ตามกรณี: top = ที่สัน, eave = ที่อะเส
    for (const k of CASES) o.R[k] = { top: r4(B[k].R0), eave: r4(B[k].Rl) };
    for (const c of COMBOS) {
      const q = comb(c.f, qN), Bc = beamOH(l, a, () => q, EI);
      const P = -Math.max(0, comb(c.f, qT)) * (l + a);   // แรงอัดสะสมถึงจุดรองรับล่าง (ปลอดภัยไว้ก่อน)
      for (const r of rowsFromBeam(Bc, c.id, p.s)) { r.P = P; list.push(r); }
      const d = deflOf(Bc, l, a, n);
      dl.push({ combo: c.id, axis: 'ช่วงใน', d: r4(d.dSpan), allow: r4(d.aSpan), ratio: r4(d.dSpan / d.aSpan) });
      if (a > 0) dl.push({ combo: c.id, axis: 'ปลายยื่น', cant: true, d: r4(d.dTip), allow: r4(d.aTip), ratio: r4(d.dTip / d.aTip) });
    }
    const res = ASD.checkAll(s, list, { mat, Lx: l, Ly: p.s });
    list.forEach((f, k) => { res.rows[k].Mx = r4(f.Mx); res.rows[k].P = r4(f.P); });
    o.defl = pickWorst(dl); o.deflAll = dl;
    return fin(o, s, mat, res, [o.defl]);
  }

  /**
   * ตะเฆ่สัน/ตะเฆ่ราง · p: {sec, mat, H, L2 (ยื่น ราบ), L3 (ช่วงใน ราบ), q: {D, Lr, Wd, Wu} กก./ม. (จากจันทันพราง), Lb ระยะจันทันพราง, n}
   * รูปแบบเดียวกับจันทัน (ช่วงใน + ยื่น) · น้ำหนักตามแนวดิ่ง → ส่วนตั้งฉาก ×cosθ (ตามชีต) ลมตั้งฉากอยู่แล้ว
   */
  function hip(p) {
    const s = secOf(p.sec), mat = ASD.material(p.mat), n = p.n || 240;
    const L1 = p.L2 + p.L3, th = Math.atan(p.H / L1), slope = Math.hypot(p.H, L1), a = p.L2 / Math.cos(th), l = slope - a;
    const o = { kind: p.kind || 'hip', th: r4(th / D2R), l: r4(l), a: r4(a), n, warn: [] };
    if (!s) { o.warn.push(`อ่านหน้าตัด "${p.sec}" ไม่ได้`); o.ok = false; o.ratio = Infinity; return o; }
    const q = p.q || {};
    const qN = { D: ((q.D || 0) + s.w) * Math.cos(th), Lr: (q.Lr || 0) * Math.cos(th), Wd: q.Wd || 0, Wu: q.Wu || 0 };
    o.qN = qN;
    const EI = mat.E * s.Ix, list = [], dl = [], Lb = p.Lb || 1;
    o.R = {};
    for (const k of CASES) { const B = beamOH(l, a, () => qN[k], EI); o.R[k] = { top: r4(B.R0), eave: r4(B.Rl) }; }
    for (const c of COMBOS) {
      const qq = comb(c.f, qN), Bc = beamOH(l, a, () => qq, EI);
      list.push(...rowsFromBeam(Bc, c.id, Lb));
      const d = deflOf(Bc, l, a, n);
      dl.push({ combo: c.id, axis: 'ช่วงใน', d: r4(d.dSpan), allow: r4(d.aSpan), ratio: r4(d.dSpan / d.aSpan) });
      if (a > 0) dl.push({ combo: c.id, axis: 'ปลายยื่น', cant: true, d: r4(d.dTip), allow: r4(d.aTip), ratio: r4(d.dTip / d.aTip) });
    }
    const res = ASD.checkAll(s, list, { mat, Lx: l, Ly: Lb });
    list.forEach((f, k) => { res.rows[k].Mx = r4(f.Mx); });
    o.defl = pickWorst(dl); o.deflAll = dl;
    return fin(o, s, mat, res, [o.defl]);
  }

  /**
   * อกไก่ / อะเส (คานช่วงเดียว) · p: {sec, mat, L, q: {D, Lr, Wd, Wu} กก./ม. (+ = ลง), Lb ระยะจันทัน (ค้ำปีกบน), coef 8, n}
   */
  function beam(p) {
    const s = secOf(p.sec), mat = ASD.material(p.mat), n = p.n || 240, L = p.L, coef = p.coef === 10 ? 10 : 8;
    const o = { kind: p.kind || 'ridge', L, coef, n, warn: [] };
    if (!s) { o.warn.push(`อ่านหน้าตัด "${p.sec}" ไม่ได้`); o.ok = false; o.ratio = Infinity; return o; }
    const q = p.q || {}, qq = { D: (q.D || 0) + s.w, Lr: q.Lr || 0, Wd: q.Wd || 0, Wu: q.Wu || 0 };
    o.q = qq;
    const list = [], dl = [], Lb = p.Lb || L;
    for (const c of COMBOS) {
      const w = comb(c.f, qq), M = w * L * L / coef, up = w < 0;
      list.push({ combo: c.id, P: 0, Mx: M, V2: Math.abs(w) * L / 2, w,
        opt: { Lb: up ? L : Lb, cb: 1, LbHow: up ? `ปีกล่าง (แรงยก) ช่วงเต็ม ${r4(L)} ม.` : `ปีกบน ค้ำที่จันทันทุก ${r4(Lb)} ม.` } });
      const d = 5 * Math.abs(w) / 100 * (L * 100) ** 4 / (384 * mat.E * s.Ix);
      dl.push({ combo: c.id, axis: 'ช่วง', d: r4(d), allow: r4(L * 100 / n), ratio: r4(d / (L * 100 / n)) });
    }
    const res = ASD.checkAll(s, list, { mat, Lx: L, Ly: Lb });
    list.forEach((f, k) => { res.rows[k].Mx = r4(f.Mx); res.rows[k].w = r4(f.w); });
    o.R = Object.fromEntries(CASES.map(k => [k, r4(qq[k] * L / 2)]));
    o.defl = pickWorst(dl); o.deflAll = dl;
    return fin(o, s, mat, res, [o.defl]);
  }

  /** น้ำหนักแผ่ (กก./ม. ตามกรณี) ที่ถ่ายจากจันทันลงชิ้นรองรับ — ตกลงกับ Earth: ใช้แรงปฏิกิริยาจันทันอัตโนมัติ แผ่สม่ำเสมอ
   *  to: 'ridge' (จันทันสองข้าง ปลายบน) · 'plate' (อะเส ปลายล่าง ข้างเดียว) · 'hip' / 'valley' (จันทันพรางสองข้าง ปลายบน)
   *  ใช้แรงปฏิกิริยาตั้งฉากหลังคาเป็นแรงดิ่ง (ประมาณ — มุมหลังคาน้อยต่างกันไม่มาก) */
  function loadFromRafter(raf, to) {
    if (!raf || !raf.R) return null;
    const both = to === 'plate' || to === 'high' ? 1 : 2, end = to === 'plate' ? 'eave' : 'top';   // high = คานรับปลายบนของหลังคาเพิง (ข้างเดียว)
    return Object.fromEntries(CASES.map(k => [k, r4(both * raf.R[k][end] / raf.D)]));
  }
  /** ตะเฆ่ของหลังคาปั้นหยา (ผัง 45°): จันทันพรางสองข้างถ่ายลงทุกระยะ D·√2 ตามแนวราบของตะเฆ่ → q = 2R/(D√2) ต่อ ม. ราบ
   *  ใช้แรงปฏิกิริยาของจันทันเต็มตัว (จันทันพรางสั้นกว่า — ปลอดภัยไว้ก่อน) */
  function hipLoad(raf) { const q = loadFromRafter(raf, 'hip'); return q && Object.fromEntries(CASES.map(k => [k, r4(q[k] / Math.SQRT2)])); }
  /**
   * รูปทรงหลังคาอย่างง่าย · g: {shape 'gable' | 'hip' | 'shed', L4 ช่วงราบด้านใน (จั่ว/ปั้นหยา = ครึ่งช่วงอาคาร · เพิง = ทั้งช่วง),
   *   L3 ยื่นชายคา (ราบ), deg มุมหลังคา, D ระยะจันทัน}
   * → {th, H (สูงจากปลายชายคาถึงสัน), rise (สูงจากอะเสถึงสัน), slopeLen, hip: {L2, L3, H, th, len, Lb} (ปั้นหยา)}
   */
  function geom(g) {
    const th = (+g.deg || 0) * D2R, run = (+g.L4 || 0) + (+g.L3 || 0), H = run * Math.tan(th);
    const o = { th: r4(th / D2R), H,   // H ไม่ปัด (ส่งเข้า rafter ให้มุมตรง)
      rise: r4((+g.L4 || 0) * Math.tan(th)), run: r4(run), slopeLen: r4(run / Math.cos(th)) };
    if (g.shape === 'hip') {
      const L2 = (+g.L3 || 0) * Math.SQRT2, L3 = (+g.L4 || 0) * Math.SQRT2, thh = Math.atan(H / (L2 + L3));
      o.hip = { L2, L3, H, th: r4(thh / D2R), len: r4(Math.hypot(H, L2 + L3)), Lb: r4((+g.D || 1) * Math.SQRT2 / Math.cos(thh)) };
    }
    return o;
  }

  /** หน้าตัดเบาสุดที่ผ่านในตระกูลเดิม · fn = purlin/rafter/hip/beam, p = ข้อมูลชุดเดิม */
  function suggest(fn, p, opt = {}) {
    const s = secOf(p.sec); if (!s) return null;
    const fam = Sec.family(s.fam, opt.sameShape ? { sameShape: { H: s.H, B: s.B } } : {});
    if (!fam.some(c => c.name === s.name)) { fam.push(s); fam.sort((x, y) => x.w - y.w || x.A - y.A); }
    for (const c of fam) { const r = fn(Object.assign({}, p, { sec: c.name })); if (r.ok) return { name: c.name, w: r4(c.w), ratio: r.ratio }; }
    return null;
  }

  /** จุดที่ต่างจากชีต RC_Design (ตั้งใจ — ตกลงกับ Earth 29 พ.ย. 2569 หรือแก้สูตรผิด) */
  const NOTES = [
    'ทุกชีต: ลมสูตรเก่า WL·2sinθ/(1+sin²θ) (กดลงอย่างเดียว) และใช้ 0.75(D+L+W) แทน D+L เสมอเมื่อมีลม (ลมน้อยจึงประเมินต่ำ) → เว็บใช้ชุด ASD กฎกระทรวง 2566 ข้อ 6 ทุกชุด ลมกด/ลมยกตั้งฉากหลังคาจาก มยผ.1311',
    'ทุกชีต: Fb = 0.6Fy ไม่ตรวจ LTB → เว็บใช้ steelasd (LTB ของ C ด้วย max(F1-6/7, F1-8), ท่อกล่อง F3, เฉือน, เตือน b/t) · ลมยกทำให้ปีกล่างรับแรงอัดตลอดช่วง',
    'Purlin: M = wL²/9 → เว็บ wL²/8 (เลือก wL²/10 สำหรับแปต่อเนื่อง) · มี sag rod แล้วเอา Sy หารจำนวนแถว (Sy ไม่เปลี่ยน) → เว็บใช้ Sy เต็มกับ My ของช่วงระหว่าง sag rod',
    'Purlin: sag rod ใช้ Ft = 0.6Fy บนพื้นที่เต็ม → เว็บ 0.33Fu (AISC 89 ชิ้นส่วนทำเกลียว) · ชีตดึงคอลัมน์ "พื้นที่" ถูกต้องแล้ว (บันทึกเดิมว่าดึงเส้นรอบวง — ผิด)',
    'Rafter / Hip / Valley: สูตรโก่งปลายยื่น (AT49) ใช้ระยะยื่นหน่วย ม. ปนกับ ซม. และพจน์ไม่ตรง AISC case 24 · เทียบปลายยื่นกับ L/360 ของช่วงใน → เว็บคำนวณการโก่งเชิงตัวเลข ช่วงใน L/n ปลายยื่น 2a/n',
    'Rafter: My = Wx·s²/9 คิดแรงขนานหลังคาเป็นแรงดัดแกนอ่อน — จริง ๆ เป็นแรงตามแกนจันทัน → เว็บคิดเป็นแรงอัดตามแกนสะสมถึงจุดรองรับล่าง (ตรวจ H1 ร่วมกับแรงดัด)',
    'Hip / Valley / Ridge / Pole-pate: ไม่ตรวจหน่วยแรงดัด (คำนวณแค่ Sx ที่ต้องการ ไม่เทียบกับหน้าตัด ผล Complete ดูเฉพาะการโก่ง) → เว็บตรวจครบ',
    'Hip / Valley / Ridge / Pole-pate: น้ำหนักที่ถ่ายมากรอกเอง → เว็บใช้แรงปฏิกิริยาจันทันอัตโนมัติ (อกไก่/ตะเฆ่ = 2 ข้าง ปลายบน · อะเส = ปลายล่าง) แผ่สม่ำเสมอ แก้เองได้',
    'การโก่ง: ชีตใช้ L/360 → เว็บ L/n เลือก 180/240/360 (ค่าเริ่มต้น 240 · คู่มือ มยผ. และกฎกระทรวง 2566 ไม่กำหนดตัวเลข) · E ตาม steelasd (2,100,000 เท่ากับชีต)',
    'Lr ใช้ต่อ ตร.ม. ผิวหลังคา (ตามชีต) · แรงปฏิกิริยาจันทันใช้เป็นแรงดิ่งบนอกไก่/อะเส (ประมาณ) · ไม่ตรวจ: แรงบิดของ C จากน้ำหนักเยื้องศูนย์, รอยต่อ'
  ];

  return { RODS, rod, COMBOS, CASES, excel, beamOH, purlin, rafter, hip, beam, loadFromRafter, hipLoad, geom, suggest, NOTES };
});

/* UD FixMesh — รูปทรงสุขภัณฑ์ 3 มิติ (Earth 26 ธ.ค. 2569: ให้ตรงตามแบบ ท12)
 * รูปทรงทั่วไป ปั้นจากขนาดที่วัดในแบบ A.6.01 / A.6.02 / A.6.04 ไม่ใช่บล็อกของผู้ผลิต
 * พิกัดชิ้น: f = ยื่นจากผิวผนัง · s = ด้านข้าง · z = สูง (ม.) → เรขาคณิต three.js แกน X = f, Y = z, Z = −s
 * FixMesh.SHAPES[ชื่อ] = { th, kind, parts() → [{ geo, mat: 'porc'|'steel'|'dark', rings: [เส้นขอบ] }] } · FixMesh.shapeOf(kind, mount, look)
 */
(function (root) {
  'use strict';
  const SEG = 48;
  const pw = (v, n) => Math.sign(v) * Math.pow(Math.abs(v), 2 / n);
  /** วงปิดรอบแกนตั้ง: จุดกว้างสุดที่ f0 · ยื่นหน้า af · หลัง ab · ครึ่งกว้าง b · n = ความเหลี่ยม (2 = วงรี, มาก = สี่เหลี่ยมมุมมน) · nb = ความเหลี่ยมครึ่งหลัง */
  function ring(z, f0, af, ab, b, n, nb) {
    const o = [];
    for (let i = 0; i < SEG; i++) {
      const t = (i + 0.5) / SEG * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), k = c >= 0 ? n : (nb || n);
      o.push([f0 + pw(c, k) * (c >= 0 ? af : ab), b * pw(s, k), z]);
    }
    return o;
  }
  const V = p => [p[0], p[2], -p[1]];
  /** ผิวต่อเนื่องผ่านวงหลายวง (จำนวนจุดเท่ากัน) · cap = ปิดปลาย [ล่าง, บน] · closed = วงปิด */
  function loft(rings, cap, closed = true) {
    const pos = [], idx = [], M = rings[0].length;
    rings.forEach(r => r.forEach(p => pos.push(...V(p))));
    const K = closed ? M : M - 1;
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < K; i++) {
      const a = k * M + i, b = k * M + (i + 1) % M, c = a + M, d = b + M; idx.push(a, b, d, a, d, c);
    }
    [[cap[0], rings[0], 1], [cap[1], rings[rings.length - 1], 0]].forEach(([on, r, down]) => {
      if (!on) return;
      const base = pos.length / 3, m = [0, 1, 2].map(j => r.reduce((s, p) => s + p[j], 0) / M);
      pos.push(...V(m)); r.forEach(p => pos.push(...V(p)));   // จุดแยกจากผิวข้าง ขอบจึงคม
      for (let i = 0; i < M; i++) { const a = base + 1 + i, b = base + 1 + (i + 1) % M; down ? idx.push(base, b, a) : idx.push(base, a, b); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  /** ทรงกระบอกตั้งที่ (f, s) */
  const post = (f, s, z0, z1, r, r1) => loft([ring(z0, f, r, r, r, 2), ring(z1, f, r1 || r, r1 || r, r1 || r, 2)].map(q => q.map(p => [p[0], p[1] + s, p[2]])), [1, 1]);
  /** แท่งกลมนอนตามแนว f */
  function bar(f0, f1, s, z, r, zr) {
    const c = f => Array.from({ length: 16 }, (_, i) => { const t = i / 16 * Math.PI * 2; return [f, s + r * Math.cos(t), z + (zr || r) * Math.sin(t)]; });
    return loft([c(f0), c(f1)], [1, 1]);
  }

  /** โถส้วมนั่งราบมีหม้อน้ำ: ยาว 0.74 กว้าง 0.37 ฝารองนั่ง 0.45 หม้อน้ำกว้าง 0.39 สูง 0.80 (A.6.01 รูปด้านหน้า/ข้าง · A.6.02 แปลน) */
  function wcTank() {
    const body = [ring(0, 0.37, 0.28, 0.27, 0.105, 2.8), ring(0.05, 0.37, 0.27, 0.27, 0.098, 2.8), ring(0.17, 0.37, 0.25, 0.27, 0.086, 2.6), ring(0.23, 0.38, 0.27, 0.29, 0.102, 2.5),
      ring(0.29, 0.40, 0.30, 0.33, 0.140, 2.4, 3), ring(0.35, 0.42, 0.31, 0.37, 0.172, 2.3, 4), ring(0.39, 0.42, 0.32, 0.38, 0.183, 2.2, 5), ring(0.405, 0.42, 0.315, 0.38, 0.180, 2.2, 5)];
    const pad = (z0, z1, d) => [ring(z0, 0.43, 0.31 + d, 0.20, 0.183 + d, 2.2, 3.2), ring(z1 - 0.006, 0.43, 0.31 + d, 0.20, 0.183 + d, 2.2, 3.2), ring(z1, 0.43, 0.30 + d, 0.19, 0.173 + d, 2.2, 3.2)];
    const seat = pad(0.408, 0.428, 0), lid = pad(0.431, 0.452, -0.002);
    const tank = [ring(0.405, 0.10, 0.075, 0.085, 0.165, 7), ring(0.46, 0.10, 0.088, 0.09, 0.180, 7), ring(0.768, 0.10, 0.092, 0.09, 0.193, 7)];
    const cov = [ring(0.768, 0.10, 0.099, 0.095, 0.200, 7), ring(0.792, 0.10, 0.099, 0.095, 0.200, 7), ring(0.80, 0.10, 0.090, 0.086, 0.191, 7)];
    return [{ geo: loft(body, [1, 1]), mat: 'porc', rings: [body[0], body[6]] }, { geo: loft(seat, [1, 1]), mat: 'porc', rings: [seat[0]] }, { geo: loft(lid, [1, 1]), mat: 'porc', rings: [lid[1]] },
      { geo: loft(tank, [1, 1]), mat: 'porc', rings: [tank[0]] }, { geo: loft(cov, [1, 1]), mat: 'porc', rings: [cov[0], cov[1]] }, { geo: post(0.10, 0, 0.80, 0.806, 0.024), mat: 'steel', rings: [] }];
  }
  /** โถปัสสาวะแขวนผนัง: กว้าง 0.335 ตัวลึก 0.20 ปากยื่น 0.31 ที่ +0.60 ท้อง +0.54 หลัง +0.99 (A.6.01 มาตรฐานการติดตั้ง · A.6.03 แปลน) */
  function urinalWall() {
    //        z     ลึก    ครึ่งกว้าง  ระยะเว้าของช่องหน้าโถ
    const R = [[0.54, 0.15, 0.110, 0], [0.555, 0.22, 0.140, 0], [0.58, 0.285, 0.160, 0], [0.60, 0.31, 0.1675, 0], [0.612, 0.306, 0.1675, 0.012], [0.625, 0.292, 0.1675, 0.10], [0.65, 0.255, 0.1675, 0.165],
      [0.70, 0.222, 0.1675, 0.165], [0.80, 0.205, 0.1675, 0.155], [0.88, 0.203, 0.1675, 0.150], [0.92, 0.203, 0.1675, 0.120], [0.935, 0.203, 0.1675, 0.03], [0.942, 0.203, 0.1675, 0], [0.975, 0.200, 0.166, 0], [0.99, 0.185, 0.155, 0]];
    const N = 40, row = ([z, d, b, rec]) => Array.from({ length: N + 1 }, (_, i) => {
      const t = -Math.PI / 2 + i / N * Math.PI, f = d * pw(Math.cos(t), 3.4), s = b * pw(Math.sin(t), 3.4), u = Math.abs(s) / (b - 0.024);
      return [Math.max(0, f - (u < 1 ? rec * Math.pow(1 - u * u, 0.35) : 0)), s, z];
    });
    const rows = R.map(row);
    return [{ geo: loft(rows, [1, 1], false), mat: 'porc', open: true, rings: [rows[3], rows[rows.length - 2]] }, { geo: post(0.115, 0, 0.632, 0.638, 0.022), mat: 'steel', rings: [] }];
  }
  /** อ่างวางบนเคาน์เตอร์ สี่เหลี่ยมมุมมน 0.445 × 0.45 สูงพ้นเคาน์เตอร์ 0.09 มีแท่นก๊อกด้านผนัง (A.6.04 แปลน + รูปตัด X) · z 0 = หลังเคาน์เตอร์ */
  function lavCounterSquare() {
    const c = 0.325, a = 0.225, b = 0.2225, o = (z, d) => ring(z, c, a - d, a - d, b - d, 8), i = (z, f0, h, w) => ring(z, f0, h, h, w, 6);
    const R = [o(0, 0.018), o(0.05, 0.004), o(0.078, 0), o(0.087, 0.004), o(0.09, 0.012), i(0.09, 0.379, 0.128, 0.186), i(0.084, 0.379, 0.122, 0.180), i(0.03, 0.375, 0.105, 0.160), i(0.012, 0.370, 0.075, 0.12), i(0.006, 0.365, 0.03, 0.03)];
    return [{ geo: loft(R, [1, 1]), mat: 'porc', rings: [R[0], R[3], R[5]] }, { geo: post(0.365, 0, 0.004, 0.010, 0.022), mat: 'steel', rings: [] }, { geo: post(0.365, 0, -0.47, 0.0, 0.030), mat: 'pvc', rings: [] }];
  }
  /** อ่างวางบนเคาน์เตอร์ ทรงรี 0.48 × 0.38 */
  function lavCounterOval() {
    const o = (z, d) => ring(z, 0.30, 0.19 - d, 0.19 - d, 0.24 - d, 2), R = [o(0, 0.05), o(0.06, 0.015), o(0.13, 0), o(0.14, 0.006), o(0.132, 0.016), o(0.07, 0.035), o(0.025, 0.09), o(0.018, 0.16)];
    return [{ geo: loft(R, [1, 1]), mat: 'porc', rings: [R[0], R[3]] }, { geo: post(0.30, 0, 0.016, 0.022, 0.022), mat: 'steel', rings: [] }];
  }
  /** อ่างแขวนผนัง: กว้าง 0.555 ลึก 0.43 สูง 0.165 (A.6.01 รูปด้านหน้า · A.6.02 แปลน + รูปตัด Y) · z 0 = ขอบบนอ่าง */
  function lavWall() {
    const o = (z, af, ab, b) => ring(z, 0.13, af, ab, b, 2.3, 9), i = (z, f0, af, ab, b) => ring(z, f0, af, ab, b, 2.2, 3);
    const R = [o(-0.165, 0.09, 0.07, 0.07), o(-0.15, 0.15, 0.10, 0.13), o(-0.11, 0.225, 0.128, 0.205), o(-0.06, 0.275, 0.13, 0.25), o(-0.022, 0.297, 0.13, 0.273), o(-0.005, 0.30, 0.13, 0.2775), o(0, 0.293, 0.123, 0.270),
      i(0, 0.24, 0.165, 0.105, 0.225), i(-0.008, 0.24, 0.158, 0.098, 0.218), i(-0.07, 0.235, 0.125, 0.08, 0.165), i(-0.11, 0.225, 0.07, 0.05, 0.08), i(-0.115, 0.22, 0.03, 0.03, 0.03)];
    return [{ geo: loft(R, [1, 1]), mat: 'porc', rings: [R[4], R[6], R[7]] }, { geo: post(0.22, 0, -0.117, -0.111, 0.022), mat: 'steel', rings: [] }];
  }
  /** ก๊อกอ่างล้างหน้าก้านโยก: สูง 0.145 ปากยื่น 0.13 (A.6.02 / A.6.04 รูปตัด) · จุดอ้างอิง = ฐานก๊อก */
  function faucetLever() {
    return [{ geo: post(0, 0, 0, 0.006, 0.027), mat: 'steel', rings: [] }, { geo: post(0, 0, 0.006, 0.115, 0.021, 0.019), mat: 'steel', rings: [] }, { geo: bar(-0.012, 0.13, 0, 0.098, 0.015, 0.010), mat: 'steel', rings: [] },
      { geo: post(0.118, 0, 0.076, 0.092, 0.009), mat: 'steel', rings: [] }, { geo: post(0, 0, 0.118, 0.138, 0.021, 0.018), mat: 'steel', rings: [] }, { geo: bar(-0.005, 0.075, 0, 0.141, 0.009, 0.005), mat: 'steel', rings: [] }];
  }
  /** ตะแกรงระบายน้ำพื้นกลม ⌀ 0.12 */
  function drainRound() {
    const slot = Array.from({ length: 6 }, (_, k) => { const t = k / 6 * Math.PI * 2; return { geo: post(0.03 * Math.cos(t), 0.03 * Math.sin(t), 0.0015, 0.003, 0.009), mat: 'dark', rings: [] }; });
    return [{ geo: post(0, 0, -0.004, 0.002, 0.06), mat: 'steel', rings: [] }].concat(slot);
  }

  const SHAPES = {
    wc_tank: { th: 'โถนั่งราบมีหม้อน้ำ', kind: 'wc', parts: wcTank },
    urinal_wall: { th: 'โถปัสสาวะแขวนผนัง', kind: 'urinal', parts: urinalWall },
    lav_square: { th: 'อ่างวางเคาน์เตอร์ สี่เหลี่ยม', kind: 'lavatory', mount: 'counter', parts: lavCounterSquare, deck: [0.18, 0.09] },
    lav_oval: { th: 'อ่างวางเคาน์เตอร์ ทรงรี', kind: 'lavatory', mount: 'counter', parts: lavCounterOval, deck: [0.075, 0] },
    lav_wall: { th: 'อ่างแขวนผนัง', kind: 'lavatory', mount: 'wall', parts: lavWall, deck: [0.07, 0] },
    faucet_lever: { th: 'ก๊อกก้านโยก', kind: 'faucet', parts: faucetLever },
    drain_round: { th: 'ตะแกรงกลม', kind: 'floor_drain', parts: drainRound },
  };
  const DEF = { wc: 'wc_tank', urinal: 'urinal_wall', faucet: 'faucet_lever', floor_drain: 'drain_round' };
  /** รูปทรงของสุขภัณฑ์: ตามวัสดุ/แบบที่ระบุ (look.shape ชนิดและการติดตั้งเดียวกัน) ไม่ระบุ = ค่าเริ่มของชนิด */
  function shapeOf(kind, mount, look) {
    const mt = mount === 'counter' ? 'counter' : 'wall', s = look && SHAPES[look.shape];
    if (s && s.kind === kind && (!s.mount || s.mount === mt)) return look.shape;
    return kind === 'lavatory' ? (mt === 'counter' ? 'lav_oval' : 'lav_wall') : DEF[kind] || null;
  }
  /** อ่างวางเคาน์เตอร์: ระยะเลื่อนเข้าหาผนังให้ไม่ล้นขอบหน้า (ค่าลบ) · depth = ผิวผนังถึงขอบหน้าเคาน์เตอร์ · เหลือขอบ 0.02 ม. (ท12 ด้านนอก ลึก 0.50 → หลังอ่างห่างผนัง 0.03 ตาม A.6.04) */
  function counterShift(name, depth) {
    const pts = SHAPES[name].parts().filter(p => p.mat === 'porc').map(p => { p.geo.computeBoundingBox(); return p.geo.boundingBox; });
    const front = Math.max(...pts.map(b => b.max.x)), back = Math.min(...pts.map(b => b.min.x));
    return Math.max(Math.min(0, depth - 0.02 - front), Math.min(0, 0.01 - back));
  }
  root.FixMesh = { SHAPES, shapeOf, counterShift, V };
})(typeof self !== 'undefined' ? self : this);

/*! rcfig.js — รูปหน้าตัด คสล. (M6 ก้อน 7a · 29 พ.ย. 2569): วาดตามค่าที่ออกแบบ/เลือก
 * เสา: ขนาด Bx × By · เหล็กยืนตามจำนวนจริงต่อด้าน · ปลอกนอก + ปลอกปิดซ้อน (ขอ 135°) · ระยะหุ้ม · ป้ายเหล็ก
 * ไม่แตะ DOM — คืนสตริง SVG (สีจากคลาส .rf-* .rc-* ใน style.css ตามธีม) · ใช้ทั้งหน้าอย่างง่ายและโหมดจากโมเดล
 */
(function (root) {
  'use strict';
  const f2 = v => String(Math.round(v * 100) / 100);
  const n1 = v => (+v).toFixed(1);
  const line = (x1, y1, x2, y2, c) => `<line class="${c}" x1="${n1(x1)}" y1="${n1(y1)}" x2="${n1(x2)}" y2="${n1(y2)}"/>`;
  const txt = (x, y, s, c = 'rf-t', a = 'middle', extra = '') => `<text class="${c}" x="${n1(x)}" y="${n1(y)}" text-anchor="${a}"${extra}>${s}</text>`;
  /** เส้นบอกระยะแบบเขียนแบบ: ขีดเฉียง 45° ที่ปลาย เส้นเลยปลายเล็กน้อย · ป้ายไม่ทับเส้น — แนวนอนอยู่เหนือเส้น · แนวตั้งอยู่ซ้ายเส้น (หมุน) · below = ป้ายใต้เส้นแนวนอน
   *  ext = พิกัดของผิวชิ้นที่วัด (y ของเส้นนอน / x ของเส้นตั้ง) → ลากเส้นช่วยจากผิวมาถึงเส้นบอกระยะ */
  function dim(x1, y1, x2, y2, label, below, ext) {
    const L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L, v = Math.abs(x2 - x1) < 1e-6, mx = (x1 + x2) / 2, my = (y1 + y2) / 2, k = 3.2, o = 4;
    const t = v ? txt(mx - 5, my, label, 'rf-dl', 'middle', ` transform="rotate(-90 ${n1(mx - 5)} ${n1(my)})"`)
      : txt(mx, below ? my + 13 : my - 4.5, label, 'rf-dl');
    const tick = (x, y) => line(x - k, y + k, x + k, y - k, 'rf-tick');
    const ex = (x, y) => { if (ext === undefined || ext === null) return v ? line(x - o, y, x + o, y, 'rf-ext') : line(x, y - o, x, y + o, 'rf-ext'); const g = v ? Math.sign(x - ext) || 1 : Math.sign(y - ext) || 1; return v ? line(ext + g * 3, y, x + g * o, y, 'rf-ext') : line(x, ext + g * 3, x, y + g * o, 'rf-ext'); };
    return line(x1 - ux * o, y1 - uy * o, x2 + ux * o, y2 + uy * o, 'rf-dim') + ex(x1, y1) + ex(x2, y2) + tick(x1, y1) + tick(x2, y2) + t;
  }
  const svg = (w, h, body, title, cls = '') => `<svg class="rfig rcfig${cls}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>`;
  const d2 = v => (+v).toFixed(2);
  /** ความกว้างข้อความโดยประมาณ (px ที่ตัวอักษร 11) ไม่นับสระบนล่างและวรรณยุกต์ */
  const tw = s => String(s).replace(/[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/g, '').length * 6;
  /** ชื่อรูปใต้ภาพ ขีดเส้นใต้ + บรรทัดรอง */
  const figName = (x, y, s, sub) => { const w = tw(s) * 1.12 / 2 + 5; return txt(x, y, s, 'rf-name') + line(x - w, y + 5, x + w, y + 5, 'rf-nl') + (sub ? txt(x, y + 18, sub, 'rf-t2') : ''); };
  /** หัวลูกศรที่จุด (x,y) ชี้มาจากทิศ (fx,fy) */
  const arrow = (x, y, fx, fy) => { const L = Math.hypot(fx - x, fy - y) || 1, ux = (fx - x) / L, uy = (fy - y) / L; return `<polygon class="rf-arw" points="${n1(x)},${n1(y)} ${n1(x + ux * 6 - uy * 1.7)},${n1(y + uy * 6 + ux * 1.7)} ${n1(x + ux * 6 + uy * 1.7)},${n1(y + uy * 6 - ux * 1.7)}"/>`; };
  /** ป้ายชี้: L [{x, y (จุดที่ชี้), s ข้อความ (\n = ขึ้นบรรทัด), c คลาส, more [[x,y]] จุดอื่นที่ป้ายเดียวกันชี้}] เรียงจากบนลงล่าง
   *  lx = ขอบข้อความ · side 1 = ข้อความอยู่ขวา −1 = ซ้าย · y0/y1 = ช่วงที่วางได้ */
  function calls(L, lx, side, y0, y1) {
    const g = 14.5, hs = L.map(q => String(q.s).split('\n').length), ys = []; let p = y0 === undefined ? -1e9 : y0;
    L.forEach((q, i) => { ys[i] = Math.max(q.at === undefined ? q.y : q.at, p); p = ys[i] + g * hs[i]; });
    if (y1 !== undefined) { let e = y1; for (let i = L.length - 1; i >= 0; i--) { ys[i] = Math.min(ys[i], e - g * (hs[i] - 1)); e = ys[i] - g; } }
    return L.map((q, i) => { const y = ys[i], ex = lx - side * 12, tips = [[q.x, q.y], ...(q.more || [])];
      return tips.map(([a, b]) => line(a, b, ex, y, 'rc-lead') + arrow(a, b, ex, y)).join('') + line(ex, y, lx - side * 3, y, 'rc-lead') + String(q.s).split('\n').map((s, k) => txt(lx, y + 4 + k * 14.5, s, q.c || 'rc-lab', side > 0 ? 'start' : 'end')).join(''); }).join('');
  }
  /** ป้ายชี้แนวตั้ง: จากจุด (x,y) ไปแนว yt แล้วเขียนข้อความต่อแนวนอน */
  const callV = (x, y, yt, s, side = 1, dx = 8, c = 'rc-lab') => { const ex = x + side * dx; return line(x, y, ex, yt, 'rc-lead') + arrow(x, y, ex, yt) + line(ex, yt, ex + side * 7, yt, 'rc-lead') + txt(ex + side * 10, yt + 4, s, c, side > 0 ? 'start' : 'end'); };
  /** ลายคอนกรีตในรูปตัด: หินสามเหลี่ยมเล็กและเม็ดทราย ตำแหน่งคงที่ทุกครั้งที่วาด · P = รูปปิด (px) */
  function agg(P, dens = 1) {
    const xs = P.map(p => p[0]), ys = P.map(p => p[1]), xa = Math.min(...xs), xb = Math.max(...xs), ya = Math.min(...ys), yb = Math.max(...ys); let s = 7919, o = '', t = '';
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, inn = (x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [x1, y1] = P[i], [x2, y2] = P[j]; if ((y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) c = !c; } return c; };
    const n = Math.min(260, Math.round((xb - xa) * (yb - ya) / 95 * dens));
    for (let i = 0; i < n; i++) { const x = xa + rnd() * (xb - xa), y = ya + rnd() * (yb - ya), r = 1.5 + rnd() * 1.6, a = rnd() * 6.283, big = i % 4 === 0;
      if (big ? ![0, 1, 2, 3].every(k => inn(x + (r + 1) * Math.cos(k * 1.571), y + (r + 1) * Math.sin(k * 1.571))) : !inn(x, y)) continue;
      if (big) t += [0, 1, 2].map(k => `${k ? 'L' : 'M'}${n1(x + r * Math.cos(a + k * 2.094))} ${n1(y + r * Math.sin(a + k * 2.094))}`).join('') + 'Z'; else o += `M${n1(x)} ${n1(y)}h.8`; }
    return `<path class="rc-agg" d="${t}"/><path class="rc-agg rc-agd" d="${o}"/>`;
  }
  const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  /** คอนกรีตที่ถูกตัด: เส้นขอบหนา + ลาย */
  const conc = (P, dens, cls = '') => `<polygon class="rc-con ${cls}" points="${P.map(p => `${n1(p[0])},${n1(p[1])}`).join(' ')}"/>` + agg(P, dens);
  /** เหล็กปลอกตามขนาดจริง: เส้นคู่ มุมโค้งตามเหล็กยืน ขอ 135° ที่มุมบนซ้าย · x,y,w,h = แนวศูนย์กลางปลอก · R = รัศมีแนวศูนย์กลาง · d = ความหนา px · hk = ความยาวขอ */
  function hoop(x, y, w, h, R, d, hk, cls = '') {
    const q = Math.SQRT1_2, cx = x + R, cy = y + R, p = 'M' + n1(cx) + ' ' + n1(y) + `H${n1(x + w - R)}A${n1(R)} ${n1(R)} 0 0 1 ${n1(x + w)} ${n1(cy)}V${n1(y + h - R)}A${n1(R)} ${n1(R)} 0 0 1 ${n1(x + w - R)} ${n1(y + h)}H${n1(cx)}A${n1(R)} ${n1(R)} 0 0 1 ${n1(x)} ${n1(y + h - R)}V${n1(cy)}A${n1(R)} ${n1(R)} 0 0 1 ${n1(cx)} ${n1(y)}`;
    const a = [cx + R * q, cy - R * q], b = [cx - R * q, cy + R * q], k = hk * q, e = `M${n1(cx)} ${n1(y)}A${n1(R)} ${n1(R)} 0 0 1 ${n1(a[0])} ${n1(a[1])}l${n1(k)} ${n1(k)}`, f = `M${n1(x)} ${n1(cy)}A${n1(R)} ${n1(R)} 0 0 0 ${n1(b[0])} ${n1(b[1])}l${n1(k)} ${n1(k)}`;
    const two = D => `<path class="rc-tie" style="stroke-width:${n1(d + 1.1)}" d="${D}"/><path class="rc-tiein ${cls}" style="stroke-width:${n1(Math.max(0.5, d - 0.5))}" d="${D}"/>`;
    return two(p) + two(f) + two(e);
  }
  /** รอยตัดชิ้นส่วน (เส้นซิกแซก) แนวนอนที่ y / แนวตั้งที่ x */
  const brkH = (xa, xb, y) => { const m = (xa + xb) / 2; return `<polyline class="rc-brk" points="${n1(xa)},${n1(y)} ${n1(m - 4)},${n1(y)} ${n1(m - 1)},${n1(y - 5)} ${n1(m + 2)},${n1(y + 5)} ${n1(m + 5)},${n1(y)} ${n1(xb)},${n1(y)}"/>`; };
  const brkV = (x, ya, yb) => { const m = (ya + yb) / 2; return `<polyline class="rc-brk" points="${n1(x)},${n1(ya)} ${n1(x)},${n1(m - 5)} ${n1(x - 5)},${n1(m - 2)} ${n1(x + 5)},${n1(m + 2)} ${n1(x)},${n1(m + 5)} ${n1(x)},${n1(yb)}"/>`; };
  /** แนวตัดในรูป: ขีดหนาที่ปลาย ลูกศรทิศมอง และชื่อแนว */
  const cutH = (x1, x2, y, s) => line(x1, y, x2, y, 'rc-cut') + [[x1, -1], [x2, 1]].map(([x, k]) => line(x, y, x - k * 9, y, 'rc-cute') + line(x, y, x, y - 9, 'rc-cutl') + arrow(x, y - 12, x, y) + txt(x + k * 6, y + 4, s, 'rf-dl', k > 0 ? 'start' : 'end')).join('');
  const cutV = (x, y1, y2, s) => line(x, y1, x, y2, 'rc-cut') + [[y1, -1], [y2, 1]].map(([y, k]) => line(x, y, x, y - k * 9, 'rc-cute') + line(x, y, x - 9, y, 'rc-cutl') + arrow(x - 12, y, x, y) + txt(x, y + (k > 0 ? 13 : -5), s, 'rf-dl')).join('');

  /**
   * หน้าตัดเสา · c {Bx, By (ซม.), cov (ซม.), dMain, dTie (มม.), ties (RcWsd.tieLayout), main (ป้ายเหล็กยืน), tie (ป้ายปลอก), mark}
   * แกน: x ตาม Bx (แนวนอน) · y ตาม By (แนวตั้ง)
   */
  function column(c) {
    const Bx = +c.Bx, By = +c.By, t = c.ties;
    if (!(Bx > 0 && By > 0) || !t) return '';
    const W = 330, mL = 40, mT = 16, bx = 180, sc = bx / Math.max(Bx, By), w = Bx * sc, h = By * sc, x0 = mL, y0 = mT;
    const X = u => x0 + u * sc, Y = v => y0 + h - v * sc;   // y ขึ้นบน
    const dt = Math.max(2, (+c.dTie || 6) / 10 * sc), rb = Math.max(2.4, (+c.dMain || 12) / 20 * sc), cv = +c.cov || 0;
    let b = conc(box(x0, y0, w, h));
    t.hoops.forEach((q, i) => { const xa = X(q.x1), xb = X(q.x2), ya = Y(q.y2), yb = Y(q.y1); b += hoop(xa, ya, xb - xa, yb - ya, Math.min(rb + dt / 2, (xb - xa) / 2, (yb - ya) / 2), dt, Math.max(9, 6 * (+c.dTie || 6) / 10 * sc), i ? 'rc-tie2' : ''); });
    t.bars.forEach(p => { b += `<circle class="rc-bar${p.sup ? '' : ' rc-free'}${!t.ok && !p.sup ? ' rc-bad' : ''}" cx="${n1(X(p.x))}" cy="${n1(Y(p.y))}" r="${n1(rb)}"/>`; });
    const far = t.bars.reduce((a, p) => (p.x + p.y > a.x + a.y ? p : a), t.bars[0]), o = t.hoops[0], L = [{ x: X(far.x) + rb * 0.7, y: Y(far.y), s: c.main || '' }];
    if (o) L.push({ x: X(o.x2), y: y0 + h * 0.5, s: c.tie || '' });
    if (cv > 0) L.push({ x: x0 + w * 0.7, y: Y(cv / 2), s: `ระยะหุ้ม ${f2(cv)} ซม.`, c: 'rc-lab2' });
    b += calls(L, x0 + w + 28, 1, y0 + 4) + dim(x0, y0 + h + 18, x0 + w, y0 + h + 18, d2(Bx / 100), true, y0 + h) + dim(x0 - 16, y0 + h, x0 - 16, y0, d2(By / 100), false, x0);
    b += figName(x0 + w / 2 + 20, y0 + h + 52, `หน้าตัดเสา ${c.mark || ''}`, 'หน่วย ม.');
    return svg(W, y0 + h + 76, b, `หน้าตัดเสา ${c.mark || ''} ${c.main || ''}`);
  }

  /** ป้ายหน่วยมุมขวาบน (ตกลงกับ Earth 29 พ.ย. 2569: หน่วยหลัก ม. — หน่วยอื่นเขียนกำกับทุกจุด) */
  const unitTag = W => txt(W - 4, 12, 'หน่วย: ม.', 'rf-t2', 'end');
  const bn = (d, fy) => (typeof RcWsd !== 'undefined' ? RcWsd.barName(d, fy).replace(' ', '') : 'DB' + d);
  const tn = d => (+d <= 9 ? 'RB' : 'DB') + (+d);

  /** ตำแหน่งเหล็กในชั้น: n ช่อง — เหล็กหลักอยู่ริม (มุมปลอก) เสริมอยู่ระหว่าง */
  function slots(nm, ns) {
    const n = nm + ns, out = Array(n).fill('sp');
    if (nm === 1) out[Math.floor((n - 1) / 2)] = 'main';
    else for (let i = 0; i < nm; i++) out[Math.round(i * (n - 1) / (nm - 1))] = 'main';
    return out;
  }
  /**
   * หน้าตัดคาน · c {b, h (ม.), cov (ซม.), stirD (มม.), sets (1/2), tens, comp: ชั้นเหล็ก [{main:{n,d}, sp:{n,d}}] (จาก beamCheck input),
   *   tensTop (ด้านดึงอยู่บน), side [n, d] (เหล็กข้างรวม 2 ด้าน), fy, title, lab (ป้ายใต้รูป [บรรทัด])}
   */
  function beamSec(c) {
    const bcm = +c.b * 100, hcm = +c.h * 100;
    if (!(bcm > 0 && hcm > 0)) return '';
    const W = 290, mL = 34, mT = 14, sc = Math.min(130 / bcm, 190 / hcm), w = bcm * sc, h = hcm * sc, x0 = mL, y0 = mT;
    const X = u => x0 + u * sc, Yt = v => y0 + v * sc;   // v = ระยะจากผิวบน (ซม.)
    const cov = +c.cov || 2.5, ds = (+c.stirD || 6) / 10, dt = Math.max(1.8, ds * sc), o0 = cov + ds / 2;
    const dc = Math.max(1, ...[c.tens, c.comp].map(l => ((l || [])[0] || {}).main || {}).map(m => +m.d || 0)) / 10, r0 = Math.max(3, (dc / 2 + ds / 2) * sc), hk = Math.max(8, 6 * ds * sc);
    let b = conc(box(x0, y0, w, h));
    const hp = (ua, ub, k) => hoop(X(ua), Yt(o0), (ub - ua) * sc, (hcm - 2 * o0) * sc, r0, dt, hk, k ? 'rc-tie2' : '');
    if (+c.sets > 1) { const a = bcm - 2 * o0; b += hp(o0, o0 + a * 0.62, 0) + hp(bcm - o0 - a * 0.62, bcm - o0, 1); } else b += hp(o0, bcm - o0, 0);
    // ชั้นเหล็ก: ชั้น 1 ชิดปลอก · ชั้นถัดไปห่าง D + 2.5 ซม. · ป้ายชี้ทีละขนาด
    const face = (layers, top) => {
      let off = cov + ds; const out = [];
      (layers || []).forEach(ly => {
        const m = ly.main || { n: 0, d: 0 }, sp = ly.sp || { n: 0, d: 0 }, n = (m.n || 0) + (sp.n || 0);
        if (!n) return;
        const D = Math.max(m.n ? m.d : 0, sp.n ? sp.d : 0) / 10, yc = off + D / 2, y = top ? Yt(yc) : Yt(hcm - yc), at = {};
        const kinds = slots(m.n || 0, sp.n || 0), xa = cov + ds + D / 2, xb = bcm - xa;
        kinds.forEach((k, j) => {
          const dd = (k === 'main' ? m.d : sp.d) / 10, u = n === 1 ? bcm / 2 : xa + (xb - xa) * j / (n - 1), r = Math.max(2.2, dd / 2 * sc);
          at[k] = [X(u) + r * 0.7, y]; b += `<circle class="rc-bar${k === 'sp' ? ' rc-sp' : ''}" cx="${n1(X(u))}" cy="${n1(y)}" r="${n1(r)}"/>`;
        });
        if (at.main) out.push({ x: at.main[0], y, s: `${m.n}-${bn(m.d, c.fy)}` });
        if (at.sp) out.push({ x: at.sp[0], y, s: `${sp.n}-${bn(sp.d, c.fy)} (เสริมพิเศษ)` });
        off += D + 2.5;
      });
      return top ? out : out.reverse();
    };
    const T = face(c.tensTop ? c.tens : c.comp, true), B = face(c.tensTop ? c.comp : c.tens, false), M = [];
    if (c.side && +c.side[0] > 0) {   // เหล็กข้าง: ครึ่งหนึ่งต่อด้าน แบ่งระยะระหว่างชั้นบน–ล่าง
      const k = Math.max(1, Math.round(+c.side[0] / 2)), dd = +c.side[1] / 10, u = cov + ds + dd / 2;
      for (let i = 1; i <= k; i++) { const v = (cov + ds) + (hcm - 2 * (cov + ds)) * i / (k + 1); [u, bcm - u].forEach(q => { b += `<circle class="rc-bar rc-side" cx="${n1(X(q))}" cy="${n1(Yt(v))}" r="${n1(Math.max(1.8, dd / 2 * sc))}"/>`; }); if (i === 1) M.push({ x: X(bcm - u), y: Yt(v), s: `${c.side[0]}-${tn(c.side[1])} (เหล็กข้าง)` }); }
    }
    if (c.stir) M.push({ x: X(bcm - o0) + dt / 2, y: Yt(hcm * 0.56), s: c.stir });
    const nB = B.length + 1, L = [...T, ...M, ...B.map((q, i) => Object.assign(q, { at: Math.min(q.y, y0 + h - 14 * (nB - i)) })), { x: X(bcm * 0.8), y: Yt(hcm - cov / 2), at: y0 + h - 2, s: `ระยะหุ้ม ${f2(cov)} ซม.`, c: 'rc-lab2' }];
    b += calls(L, x0 + w + 26, 1, y0 + 4) + dim(x0, y0 + h + 18, x0 + w, y0 + h + 18, d2(c.b), true, y0 + h) + dim(x0 - 16, y0 + h, x0 - 16, y0, d2(c.h), false, x0);
    const [nm, ...sub] = String(c.title || 'หน้าตัดคาน').split(' ');
    b += figName(x0 + w / 2 + 34, y0 + h + 52, /^[กข]-/.test(nm) ? 'รูปตัด ' + nm : c.title, (/^[กข]-/.test(nm) ? sub.join(' ') + ' · ' : '') + 'หน่วย ม.');
    return svg(W, y0 + h + 76, b, `หน้าตัดคาน ${c.title || ''}`, ' rc-sec');
  }

  /**
   * รูปตัดตามยาวคาน (กติกาเดียวกับถอดปริมาณ lib/rebartk.js): บน/ล่างตลอด · เสริมบน L/3 จากศูนย์ฐานรองรับแต่ละปลาย (ยื่น = 2L/3 จากฐาน)
   * · เสริมล่าง 0.75L กลางช่วง · ปลอก ช่วงปลาย L/4 แต่ละข้าง @s1 · ช่วงกลาง L/2 @s2 · ปลายที่ไม่มีคานต่อ งอบนลง/ล่างขึ้นถึงกลางความลึก
   * c {L, h (ม.), cov (ซม.), type 1–4, rb (รูปแบบ .bm.json), fy, mark}
   */
  function beamElev(c) {
    const L = +c.L, hm = +c.h, rb = c.rb || {}, type = +c.type || 1, fy = c.fy;
    if (!(L > 0 && hm > 0) || !rb.top || !rb.bot) return '';
    const W = 620, mL = 66, mR = 54, run = W - mL - mR, sx = run / L, hp = Math.max(84, Math.min(120, hm * sx)), xT = rb.extra_top && +rb.extra_top[0], xB = rb.extra_bot && +rb.extra_bot[0];
    const y0 = xT ? 78 : 46, X = u => mL + u * sx, ct = 9, yT = y0 + ct, yB = y0 + hp - ct, yM = y0 + hp / 2;
    const contL = type === 2 || type === 3 || type === 4, contR = type === 3, freeL = !contL, freeR = !contR, cw = 20, ov = 34;
    let b = '';
    // คาน + เสาที่รองรับ (ตัดต่อเนื่องบนล่าง)
    const xa0 = contL ? X(0) - ov : X(0) - cw / 2, xb0 = contR ? X(L) + ov : type === 4 ? X(L) : X(L) + cw / 2;
    b += conc(box(xa0, y0, xb0 - xa0, hp), 0.45);
    const post = u => `<rect class="rc-post" x="${n1(X(u) - cw / 2)}" y="${n1(y0 + hp)}" width="${cw}" height="16"/><rect class="rc-post" x="${n1(X(u) - cw / 2)}" y="${n1(y0 - 14)}" width="${cw}" height="14"/>` + brkH(X(u) - cw / 2 - 4, X(u) + cw / 2 + 4, y0 + hp + 16) + brkH(X(u) - cw / 2 - 4, X(u) + cw / 2 + 4, y0 - 14);
    b += post(0) + (type !== 4 ? post(L) : ''); if (contL) b += brkV(xa0, y0 - 5, y0 + hp + 5); if (contR) b += brkV(xb0, y0 - 5, y0 + hp + 5);
    // ปลอก: ช่วงปลาย ¼ ช่วงแต่ละข้าง @s1 · ช่วงกลาง ½ ช่วง @s2 (= ถอดปริมาณ)
    const st = rb.stirrup || [6, 0.15, 0.15], s1 = +st[1] || 0.15, s2 = +st[2] || s1, de = +rb.double_end || 0, dbl = !!rb.double_stirrup;
    const tick = (u, k) => line(X(u), yT - 2, X(u), yB + 2, k ? 'rc-stir rc-stir2' : 'rc-stir');
    const zone = (a, z, s, k) => { const n = Math.max(1, Math.round((z - a) / s)), stp = (z - a) / n; let t = ''; for (let i = 0; i <= n; i++) t += tick(a + i * stp, k); return t; };
    const q = L / 4, e0 = Math.min(cw / 2 / sx + 0.03, L / 20), dE = dbl || de > 0;
    b += zone(e0, q, s1, dE) + zone(q + s2, L - q - s2, s2, dbl) + zone(L - q, L - e0, s1, dE);
    // เหล็กตลอด + งอปลาย (ปลายที่ไม่มีคานต่อ)
    const bar = (pts, k) => `<polyline class="rc-lbar ${k}" points="${pts.map(([u, v]) => `${n1(u)},${n1(v)}`).join(' ')}"/>`;
    const xa = X(0) - cw / 2 + 5, xb = X(L) + (type === 4 ? -5 : cw / 2 - 5), xl = xa0, xr = xb0;
    b += bar([...(freeL ? [[xa, yM - 2]] : []), [freeL ? xa : xl, yT], [freeR ? xb : xr, yT], ...(freeR ? [[xb, yM - 2]] : [])], 'rc-top');
    b += bar([...(freeL ? [[xa + 4, yM + 2]] : []), [freeL ? xa + 4 : xl, yB], [freeR ? xb - 4 : xr, yB], ...(freeR ? [[xb - 4, yM + 2]] : [])], 'rc-bot');
    let top = callV(X(L * 0.54), yT, y0 - 14, `${rb.top[0]}-${bn(rb.top[1], fy)} ตลอด`), bot = '';
    if (xT) {
      const e = rb.extra_top, yE = yT + 5, segs = type === 4 ? [[0, 2 * L / 3]] : [[0, L / 3], [L - L / 3, L]];
      segs.forEach(([a, z]) => { b += line(X(a) + (a === 0 && freeL ? -cw / 2 + 9 : a === 0 ? -ov : 0), yE, X(z) + (z === L && freeR && type !== 4 ? cw / 2 - 9 : z === L && contR ? ov : 0), yE, 'rc-lbar rc-ex'); });
      top += callV(X(segs[0][1] * 0.45), yE, y0 - 30, `${e[0]}-${bn(e[1], fy)} เสริมพิเศษ`);
      if (segs[1]) top += callV(X(L - segs[0][1] * 0.45), yE, y0 - 30, `${e[0]}-${bn(e[1], fy)} เสริมพิเศษ`, -1);
      top += dim(X(segs[0][0]), y0 - 50, X(segs[0][1]), y0 - 50, `${type === 4 ? '2L/3' : 'L/3'} = ${d2(segs[0][1] - segs[0][0])}`, 0);
      if (segs[1]) top += dim(X(segs[1][0]), y0 - 50, X(segs[1][1]), y0 - 50, `L/3 = ${d2(L / 3)}`, 0);
    }
    let yy = y0 + hp + 44;
    bot += callV(X(L * 0.54), yB, y0 + hp + 14, `${rb.bot[0]}-${bn(rb.bot[1], fy)} ตลอด`);
    if (xB) {
      const e = rb.extra_bot, yE = yB - 5, a = 0.125 * L, z = 0.875 * L;
      b += line(X(a), yE, X(z), yE, 'rc-lbar rc-ex');
      bot += callV(X(L * 0.25), yE, y0 + hp + 14, `${e[0]}-${bn(e[1], fy)} เสริมพิเศษ`);
      bot += dim(X(a), yy, X(z), yy, `0.75L = ${d2(0.75 * L)}`, 0); yy += 26;
    }
    if (rb.side && +rb.side[0]) { b += line(X(0) + 8, yM, X(L) - 8, yM, 'rc-lbar rc-side'); top += callV(X(L * 0.74), yM, y0 - 14, `${rb.side[0]}-${tn(rb.side[1])} เหล็กข้าง`); }
    // ระยะปลอก + ช่วง
    const sn = tn(st[0]), k2 = dbl ? ' (2 ปลอก)' : '', k1 = dE ? ' (2 ปลอก)' : '', yS = yy + 4;
    bot += dim(X(0), yS, X(q), yS, `${sn} @${f3(s1)}${k1}`, 0) + dim(X(q), yS, X(L - q), yS, `ปลอก ${sn} @${f3(s2)}${k2}`, 0) + dim(X(L - q), yS, X(L), yS, `${sn} @${f3(s1)}${k1}`, 0);
    bot += txt(X(q / 2), yS + 13, d2(q), 'rf-t2') + txt(X(L / 2), yS + 13, d2(L / 2) + (de > 0 && !dbl ? ` · 2 ปลอกช่วง ${f2(de)} จากศูนย์เสา` : ''), 'rf-t2') + txt(X(L - q / 2), yS + 13, d2(q), 'rf-t2');
    const yLd = yS + 34; bot += dim(X(0), yLd, X(L), yLd, `L = ${d2(L)}`, 0) + dim(xa0 - 14, y0 + hp, xa0 - 14, y0, d2(hm), false, xa0);
    // แนวตัด ก (ที่ฐานรองรับ) · ข (กลางช่วง)
    const cut = (u, t) => cutV(X(u), y0 - 9, y0 + hp + 9, t);
    b += cut(L * 0.2, 'ก') + (type === 4 ? '' : cut(L * 0.5, 'ข'));
    b += top + bot + figName(W / 2, yLd + 28, `รูปตัดตามยาวคาน ${c.mark || ''}`, 'หน่วย ม. · ขยายแนวดิ่ง');
    return svg(W, yLd + 52, b, `รูปตัดตามยาวคาน ${c.mark || ''}`, ' rc-wide');
  }

  /** ขั้นแกนที่อ่านง่าย (1 · 2 · 2.5 · 5 × 10ⁿ) ให้ได้ราว 4–5 ช่อง */
  function niceStep(max) {
    const raw = max / 4.5, p = Math.pow(10, Math.floor(Math.log10(raw)));
    return [1, 2, 2.5, 5, 10].map(k => k * p).find(s => s >= raw) || raw;
  }
  const fx = v => { const a = Math.abs(v); return a >= 100 ? String(Math.round(v)) : a >= 10 ? (Math.round(v * 10) / 10).toString() : (Math.round(v * 100) / 100).toString(); };
  /**
   * แผนภูมิ P–M (Interaction diagram) แกนเดียว · c {axis 'x'|'y', pm: RcWsd.columnPM (กก., กก.-ม.), pts:[{P, M (กก., กก.-ม.), ok, gov, tag}], mark}
   * หน่วยบนรูป: P ตัน · M ตัน-ม. (เขียนกำกับที่แกน) · เส้นตามที่โปรแกรมตรวจ (กรณี I · II · III เส้นตั้ง Mo)
   */
  function colPM(c) {
    const pm = c.pm; if (!pm) return '';
    const T = v => v / 1000, ax = c.axis === 'y' ? 'y' : 'x', Mn = 'M' + ax;
    const cur = pm.pts.map(([m, p]) => [T(m), T(p)]), pts = (c.pts || []).filter(q => q.P > 0).map(q => Object.assign({}, q, { m: T(Math.abs(q.M)), p: T(q.P) }));
    const mMax = Math.max(...cur.map(q => q[0]), ...pts.map(q => q.m)) * 1.15 || 1, pMax = Math.max(...cur.map(q => q[1]), ...pts.map(q => q.p)) * 1.12 || 1;
    const sM = niceStep(mMax), sP = niceStep(pMax), MM = Math.ceil(mMax / sM) * sM, PP = Math.ceil(pMax / sP) * sP;
    const W = 310, L0 = 50, R0 = 286, T0 = 34, B0 = 212, X = m => L0 + m / MM * (R0 - L0), Y = p => B0 - p / PP * (B0 - T0);
    let b = '';
    for (let v = 0; v <= MM + 1e-9; v += sM) b += line(X(v), T0, X(v), B0, 'rc-grid') + txt(X(v), B0 + 13, fx(v), 'rf-t2');
    for (let v = 0; v <= PP + 1e-9; v += sP) b += line(L0, Y(v), R0, Y(v), 'rc-grid') + txt(L0 - 4, Y(v) + 3, fx(v), 'rf-t2', 'end');
    b += line(L0, B0, R0, B0, 'rc-axis') + line(L0, B0, L0, T0 - 6, 'rc-axis');
    b += txt(L0 - 4, T0 - 12, 'P (ตัน)', 'rc-axt', 'end') + txt(R0, B0 + 28, `${Mn} (ตัน-ม.)`, 'rc-axt', 'end');
    // เส้นแบ่งกรณีจากจุดกำเนิด (e = ea · e = eb) — ป้ายสั้นต่อปลายเส้น นอกพื้นที่กราฟ
    const ray = (m, p, lab) => {
      if (!(m > 0 && p > 0)) return '';
      const kM = MM / m, kP = PP / p, k = Math.min(kM, kP), xe = X(m * k), ye = Y(p * k);
      return line(X(0), Y(0), xe, ye, 'rc-pmr') + (kP <= kM ? txt(xe + 3, ye + 4, lab, 'rc-pmrl', 'start') : txt(xe + 3, ye + 3, lab, 'rc-pmrl', 'start'));
    };
    const hasB = pm.Pb < pm.Pa;
    b += ray(T(pm.Ma), T(pm.Pa), 'ea');
    if (hasB) b += ray(T(pm.Mb), T(pm.Pb), 'eb');
    // พื้นที่ที่ยอมให้ + เส้นขอบ
    const poly = [[0, 0]].concat(cur).map(([m, p]) => `${n1(X(m))},${n1(Y(p))}`).join(' ');
    b += `<polygon class="rc-pmz" points="${poly}"/><polyline class="rc-pmc" points="${cur.map(([m, p]) => `${n1(X(m))},${n1(Y(p))}`).join(' ')}"/>`;
    // ป้ายสั้นบนเส้น (ค่าตัวเลขอยู่ใต้กราฟ — ไม่ทับเส้น/จุด)
    const pa = T(pm.Pa), mo = T(pm.Mo), pb = T(pm.Pb), mb = T(pm.Mb);
    b += txt(X(0) + 4, Y(pa) - 4, 'Pa', 'rc-pml', 'start');
    if (hasB) b += `<circle class="rc-pmk" cx="${n1(X(mb))}" cy="${n1(Y(pb))}" r="2.6"/>` + txt(X(mb) + 4, Y(pb) + 12, 'B', 'rc-pml', 'start');
    // ป้าย Mo: เลือกตำแหน่งที่ไม่ทับเส้นแบ่งกรณีและจุดแรง (ขวาบน → ขวากลาง → ขวาล่าง → ซ้ายล่าง)
    const segs = [[T(pm.Ma), T(pm.Pa)]].concat(hasB ? [[mb, pb]] : []).map(([m, p]) => { const k = Math.min(MM / m, PP / p); return [X(0), Y(0), X(m * k), Y(p * k)]; });
    const hit = (x1, y1, x2, y2) => segs.some(([a, c, e, f]) => { for (let t = 0; t <= 1; t += 0.02) { const u = a + (e - a) * t, v = c + (f - c) * t; if (u >= x1 && u <= x2 && v >= y1 && v <= y2) return true; } return false; })
      || pts.some(q => X(q.m) + 6 >= x1 && X(q.m) - 6 <= x2 && Y(q.p) + 6 >= y1 && Y(q.p) - 6 <= y2);
    const yTop = Y(hasB ? pb : pa), cand = [[X(mo) + 4, yTop + 12, 'start'], [X(mo) + 4, (yTop + B0) / 2 + 4, 'start'], [X(mo) + 4, B0 - 5, 'start'], [X(mo) - 4, B0 - 5, 'end'], [X(mo) - 4, yTop + 12, 'end']];
    const mp = cand.find(([x, y, a]) => !hit(a === 'start' ? x - 1 : x - 19, y - 10, a === 'start' ? x + 19 : x + 1, y + 2)) || cand[0];
    b += txt(mp[0], mp[1], 'Mo', 'rc-pml', mp[2]);
    const star = (x, y, cl, tt = '') => `<path class="${cl} rc-gov" d="M${n1(x)},${n1(y - 6)} L${n1(x + 1.8)},${n1(y - 1.9)} L${n1(x + 5.7)},${n1(y - 1.9)} L${n1(x + 2.6)},${n1(y + 0.8)} L${n1(x + 3.6)},${n1(y + 5)} L${n1(x)},${n1(y + 2.5)} L${n1(x - 3.6)},${n1(y + 5)} L${n1(x - 2.6)},${n1(y + 0.8)} L${n1(x - 5.7)},${n1(y - 1.9)} L${n1(x - 1.8)},${n1(y - 1.9)} Z">${tt}</path>`;
    // จุดแรง: วิกฤตวาดท้ายสุด
    pts.sort((a, z) => (a.gov ? 1 : 0) - (z.gov ? 1 : 0)).forEach(q => {
      const x = X(q.m), y = Y(q.p), cl = q.ok ? 'rc-pt' : 'rc-pt rc-ptbad', tt = `<title>${q.tag ? q.tag + ' · ' : ''}P ${fx(q.p)} ตัน · ${Mn} ${fx(q.m)} ตัน-ม.</title>`;
      b += q.gov ? star(x, y, cl, tt) : `<circle class="${cl}" cx="${n1(x)}" cy="${n1(y)}" r="3">${tt}</circle>`;
    });
    b += txt(W / 2, 14, `${c.mark ? c.mark + ' · ' : ''}แกน ${ax}: P–${Mn}`, 'rf-dl');
    // ค่าจุดสำคัญ
    let yv = B0 + 44;
    b += txt(10, yv, `Pa ${fx(pa)} ตัน${hasB ? ` · B: Mb ${fx(mb)} ตัน-ม. · Pb ${fx(pb)} ตัน` : ''}`, 'rf-t2', 'start');
    b += txt(10, yv + 13, `Mo ${fx(mo)} ตัน-ม. · ea ${fx(pm.ea)} ซม.${hasB ? ` · eb ${fx(pm.eb)} ซม.` : ''} (B = จุดสมดุล)`, 'rf-t2', 'start');
    // คำอธิบายสัญลักษณ์
    const yl = yv + 30, nOk = pts.filter(q => q.ok).length, nNg = pts.length - nOk;
    let lx = 16;
    const leg = (sym, s) => { const t = sym + txt(lx + 8, yl + 3, s, 'rf-t2', 'start'); lx += 24 + s.length * 5; return t; };
    if (nOk) b += leg(`<circle class="rc-pt" cx="${lx}" cy="${yl}" r="3"/>`, 'ผ่าน');
    if (nNg) b += leg(`<circle class="rc-pt rc-ptbad" cx="${lx}" cy="${yl}" r="3"/>`, 'ไม่ผ่าน');
    if (pts.some(q => q.gov) && pts.length > 1) b += leg(star(lx, yl, 'rc-pt'), 'ชุดวิกฤต');
    b += leg(`<rect class="rc-pmz" x="${lx - 4}" y="${yl - 4}" width="8" height="8"/>`, 'ขอบเขตที่ยอมให้');
    return svg(W, yl + 12, b, `แผนภูมิ P–${Mn} ${c.mark || ''}`, ' rc-pm');
  }

  // ---------------------------------------------------------------- ฐานแผ่ (M6 ก้อน 7c · 29 พ.ย. 2569)
  /** จำนวนเหล็กตามแนว: floor(ยาว/s + 1) — เท่ากับ footingCheck (nL, nS) */
  const f3 = v => String(+(+v).toFixed(3));
  const nBars = (len, s) => Math.floor(len / s + 1 + 1e-9);
  /**
   * แปลนฐานแผ่ · c {Bx, By, bx, by (ม.), dL, sL, dS, sS (มม., ม.), nL, nS, fy, mark}
   * แนว x = เหล็กวางตามยาว Bx (ชั้นล่าง) เรียงตาม By · แนว y = วางตาม By (ชั้นบน) · เส้นตัด ก-ก (ตามแนว x) ข-ข (ตามแนว y)
   */
  function footPlan(c) {
    const Bx = +c.Bx, By = +c.By;
    if (!(Bx > 0 && By > 0)) return '';
    const W = 400, mL = 76, mT = 34, bxs = 190, sc = bxs / Math.max(Bx, By), w = Bx * sc, h = By * sc;
    const x0 = mL, y0 = mT, X = u => x0 + u * sc, Y = v => y0 + h - v * sc;
    const cv = (+c.cov || 7.5) / 100, nL = +c.nL || nBars(By, +c.sL), nS = +c.nS || nBars(Bx, +c.sS);
    let b = `<rect class="rc-con rc-planc" x="${n1(x0)}" y="${n1(y0)}" width="${n1(w)}" height="${n1(h)}"/>`;
    const pos = (len, n) => Array.from({ length: n }, (_, i) => cv + (n > 1 ? i * (len - 2 * cv) / (n - 1) : (len - 2 * cv) / 2)), pv = pos(By, nL), pu = pos(Bx, nS);
    pv.forEach(v => { b += line(X(cv), Y(v), X(Bx - cv), Y(v), 'rc-mat'); });
    pu.forEach(u => { b += line(X(u), Y(cv), X(u), Y(By - cv), 'rc-mat rc-mat2'); });
    const rn = +c.rn || 0, ri = cv + 0.025;   // เหล็กรัดรอบ: วงในขอที่งอขึ้น
    if (rn > 0) b += `<rect class="rc-ring" x="${n1(X(ri))}" y="${n1(Y(By - ri))}" width="${n1((Bx - 2 * ri) * sc)}" height="${n1((By - 2 * ri) * sc)}"/>`;
    const bx = +c.bx || 0, by = +c.by || 0, L = [];
    if (bx > 0 && by > 0) b += conc(box(X((Bx - bx) / 2), Y((By + by) / 2), bx * sc, by * sc), 1, 'rc-pier');
    const xm = X(Bx / 2), ym = Y(By / 2);
    b += cutH(x0 - 12, x0 + w + 12, ym, 'ก') + cutV(xm, y0 - 12, y0 + h + 12, 'ข');
    const iu = Math.max(0, nS - 2), iv = Math.max(0, nL - 2);
    L.push({ x: X(pu[iu]), y: Y(By - cv) + 8, s: `${nS}-${bn(c.dS, c.fy)} @${f3(c.sS)}\nแนว y (บน)` });
    L.push({ x: X(Bx - cv) - 6, y: Y(pv[iv]), s: `${nL}-${bn(c.dL, c.fy)} @${f3(c.sL)}\nแนว x (ล่าง)` });
    if (bx > 0) L.push({ x: X((Bx + bx) / 2), y: Y((By + by) / 2 - by * 0.15), at: ym - 22, s: `ตอม่อ ${d2(bx)} × ${d2(by)}` });
    if (rn > 0) L.push({ x: X(Bx - ri), y: Y(By * 0.3), s: `เหล็กรัดรอบ\n${rn}-${tn(c.rd)}` });
    b += calls(L, x0 + w + 34, 1, y0 + 2);
    b += dim(x0, y0 + h + 40, x0 + w, y0 + h + 40, d2(Bx), true, y0 + h) + dim(x0 - 38, y0 + h, x0 - 38, y0, d2(By), false, x0);
    b += figName(x0 + w / 2, y0 + h + 76, `แปลนฐานราก ${c.mark || ''}`, 'หน่วย ม.');
    return svg(W, y0 + h + 100, b, `แปลนฐานราก ${c.mark || ''}`, ' rc-ft');
  }
  /** ผิวดินสองข้างตอม่อ + ตอม่อที่ตัดต่อขึ้นไป (ใช้ร่วมฐานแผ่และฐานเข็ม) */
  const ground = (x1, xa, xb, x2, y) => { let b = line(x1, y, xa, y, 'rc-gl') + line(xb, y, x2, y, 'rc-gl'); for (let u = x1 + 6; u < x2; u += 26) if (u < xa - 14 || u > xb + 4) for (let k = 0; k < 3; k++) b += line(u + k * 4, y, u + k * 4 - 5, y + 6, 'rc-gl2'); return b + txt(x1, y - 5, 'ระดับดิน', 'rf-t2', 'start'); };
  /**
   * รูปตัดฐานแผ่ · c เหมือน footPlan + {dir 'x' (ก-ก) | 'y' (ข-ข), t, Df (ม.), cov (ซม.), dD, nD (เหล็กเดือยตอม่อ), sand, lean (ม.)}
   * เหล็กตะแกรงงอขึ้นเต็มความหนา (ถึงระยะหุ้มบน) ทั้งสองปลาย = กติกาเดียวกับ BOQ · ใต้ฐาน: คอนกรีตหยาบ แล้วทรายรอง
   */
  function footSec(c) {
    const X_ = c.dir !== 'y', L = X_ ? +c.Bx : +c.By, t = +c.t, Df = +c.Df, pb = X_ ? +c.bx : +c.by;
    if (!(L > 0 && t > 0 && Df >= t)) return '';
    const cv = (+c.cov || 7.5) / 100, sand = +c.sand || 0, lean = +c.lean || 0, up = 0.35;
    const H = Df + up + sand + lean, W = 420, mL = 70, mR = 160, run = W - mL - mR, sc = Math.min(run / L, 240 / H);
    const w = L * sc, x0 = mL + (run - w) / 2, top = 30, X = u => x0 + u * sc, Y = z => top + (Df + up - z) * sc;   // z = ระดับจากท้องฐาน (ขึ้น +)
    let b = '';
    if (lean > 0) b += `<rect class="rc-lean" x="${n1(X(0))}" y="${n1(Y(0))}" width="${n1(w)}" height="${n1(lean * sc)}"/>`;
    if (sand > 0) b += `<rect class="rc-sand" x="${n1(X(0))}" y="${n1(Y(-lean))}" width="${n1(w)}" height="${n1(sand * sc)}"/>`;
    // ฐาน + ตอม่อ (ถึงเหนือดินแล้วเส้นตัดต่อ) เป็นคอนกรีตผืนเดียว
    const pa = (L - pb) / 2, zTop = Df + up * 0.8;
    b += conc(pb > 0 ? [[X(0), Y(0)], [X(0), Y(t)], [X(pa), Y(t)], [X(pa), Y(zTop)], [X(pa + pb), Y(zTop)], [X(pa + pb), Y(t)], [X(L), Y(t)], [X(L), Y(0)]] : box(X(0), Y(t), w, t * sc), 1.3);
    if (pb > 0) b += brkH(X(pa) - 5, X(pa + pb) + 5, Y(zTop));
    const yG = Y(Df); b += ground(X(0) - 16, X(pa), X(pa + pb), X(L) + 16, yG);
    // เหล็กตะแกรง: เส้นต่อเนื่อง = แนวที่ตัดตาม · จุด = อีกแนว
    const dL = (+c.dL || 12) / 1000, dS = (+c.dS || 12) / 1000, zLow = cv + dL / 2, zUp = cv + dL + dS / 2;
    const zLine = X_ ? zLow : zUp, zDot = X_ ? zUp : zLow, dDot = X_ ? dS : dL, zHook = t - cv, ua = cv, ub = L - cv;
    b += `<polyline class="rc-lbar" points="${n1(X(ua))},${n1(Y(zHook))} ${n1(X(ua))},${n1(Y(zLine))} ${n1(X(ub))},${n1(Y(zLine))} ${n1(X(ub))},${n1(Y(zHook))}"/>`;
    const nDot = X_ ? (+c.nS || nBars(+c.Bx, +c.sS)) : (+c.nL || nBars(+c.By, +c.sL)), du = i => cv + (nDot > 1 ? i * (L - 2 * cv) / (nDot - 1) : (L - 2 * cv) / 2);
    for (let i = 0; i < nDot; i++) b += `<circle class="rc-bar" cx="${n1(X(du(i)))}" cy="${n1(Y(zDot))}" r="${n1(Math.max(1.8, dDot / 2 * sc))}"/>`;
    // เหล็กรัดรอบ: จุดที่มุมบนด้านในขอทั้งสองปลาย · หลายวงเรียงลงตามขา
    const rn = +c.rn || 0, rD = (+c.rd || 9) / 1000;
    for (let i = 0; i < rn; i++) {
      const z = zHook - rD / 2 - i * Math.max(0, zHook - zUp - dS) / Math.max(rn, 1);
      [ua + dL / 2 + rD / 2, ub - dL / 2 - rD / 2].forEach(u => { b += `<circle class="rc-bar rc-ringd" cx="${n1(X(u))}" cy="${n1(Y(z))}" r="${n1(Math.max(1.6, rD / 2 * sc))}"/>`; });
    }
    const T = [];
    if (pb > 0) {   // เหล็กเดือยตอม่อ: ลงถึงบนตะแกรง งอฉากออกนอก
      const ci = 0.04 + (+c.dD || 12) / 2000, zMat = cv + dL + dS + (+c.dD || 12) / 2000, leg = Math.min(0.25, Math.max(0.08, pa - cv));
      [[pa + ci, -1], [pa + pb - ci, 1]].forEach(([u, s]) => { b += `<polyline class="rc-lbar rc-dow" points="${n1(X(u))},${n1(Y(zTop))} ${n1(X(u))},${n1(Y(zMat))} ${n1(X(u + s * leg))},${n1(Y(zMat))}"/>`; });
      T.push({ x: X(pa + pb - ci), y: Y((Df + t) / 2), s: +c.nD > 0 ? `${c.nD}-${bn(c.dD, c.fy)}\nเหล็กเดือยตอม่อ` : 'เหล็กเดือยตอม่อ\nเท่าเหล็กยืนเสา' });
    }
    const nLine = X_ ? (+c.nL || nBars(+c.By, +c.sL)) : (+c.nS || nBars(+c.Bx, +c.sS)), D = [];
    if (rn > 0) D.push({ x: X(ub - dL / 2 - rD / 2) + 1, y: Y(zHook - rD / 2), s: `เหล็กรัดรอบ ${rn}-${tn(c.rd)}` });
    D.push({ x: X(du(Math.max(0, nDot - 2))), y: Y(zDot), s: `${nDot}-${bn(X_ ? c.dS : c.dL, c.fy)} @${f3(X_ ? c.sS : c.sL)}` }, { x: X(ub) - 8, y: Y(zLine), s: `${nLine}-${bn(X_ ? c.dL : c.dS, c.fy)} @${f3(X_ ? c.sL : c.sS)}` });
    if (lean > 0) D.push({ x: X(L) - 5, y: Y(-lean / 2), s: `คอนกรีตหยาบ ${d2(lean)}`, c: 'rc-lab2' });
    if (sand > 0) D.push({ x: X(L) - 9, y: Y(-lean - sand / 2), s: `ทรายรอง ${d2(sand)}`, c: 'rc-lab2' });
    D[0].at = Y(t) - 14;
    b += calls([...T, ...D], X(L) + 32, 1, top);
    b += dim(X(0) - 20, Y(0), X(0) - 20, Y(t), d2(t), false, X(0)) + dim(X(0) - 44, Y(0), X(0) - 44, yG, d2(Df), false, X(0) - 16);
    const yBot = Y(-lean - sand) + 24;
    b += dim(X(0), yBot, X(L), yBot, d2(L), true, Y(-lean - sand)); if (pb > 0) b += dim(X(pa), Y(zTop) - 14, X(pa + pb), Y(zTop) - 14, d2(pb), false, Y(zTop));
    b += figName(X(L / 2), yBot + 38, `รูปตัด ${X_ ? 'ก-ก' : 'ข-ข'}`, `ฐานราก ${c.mark || ''} · หน่วย ม. · ระยะหุ้ม ${f2(cv * 100)} ซม.`);
    return svg(W, yBot + 62, b, `รูปตัดฐาน ${X_ ? 'ก-ก' : 'ข-ข'} ${c.mark || ''}`, ' rc-ft');
  }


  // ---------------------------------------------------------------- ฐานเข็ม (M6 ก้อน 7e · Earth 29 พ.ย. 2569)
  // หัวเข็มฝังในฐาน 7.5 ซม. · ตะแกรงงอขึ้นเต็มความหนา (3 ต้น = แถบตรงเหนือหัวเข็ม) · เหล็กรัดรอบกลางขา (ตามรูปชีต 4 pile)
  const PILE_EMBED = 0.075;
  /** รูปฐาน (ม. · จุดศูนย์ = ศูนย์กลุ่มเข็ม · ทวนเข็มนาฬิกา): 3 ต้น = สามเหลี่ยมตัดมุม · อื่น ๆ = สี่เหลี่ยม Bx × By */
  function pcPoly(c) {
    if (+c.n === 3) {
      const s = +c.side, rc = +c.height / 3, k = +c.clip, A = [-s / 2, -rc], B = [s / 2, -rc], T = [0, 2 * rc];
      const cut = (P, Q) => { const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]); return [P[0] + (Q[0] - P[0]) * k / L, P[1] + (Q[1] - P[1]) * k / L]; };
      return [cut(A, B), cut(B, A), cut(B, T), cut(T, B), cut(T, A), cut(A, T)];
    }
    const x = +c.Bx / 2, y = +c.By / 2;
    return [[-x, -y], [x, -y], [x, y], [-x, y]];
  }
  /** หดรูปเหลี่ยมนูน (ทวนเข็ม) เข้าใน d ม. */
  function inset(P, d) {
    const n = P.length, E = P.map((a, i) => { const b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [[a[0] - dy / l * d, a[1] + dx / l * d], [dx, dy]]; });
    return E.map((e, i) => {
      const [p, r] = E[(i + n - 1) % n], [q, s] = e, cr = r[0] * s[1] - r[1] * s[0];
      if (Math.abs(cr) < 1e-12) return q;
      const k = ((q[0] - p[0]) * s[1] - (q[1] - p[1]) * s[0]) / cr;
      return [p[0] + r[0] * k, p[1] + r[1] * k];
    });
  }
  const perim = P => P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
  /** ยาวต่อวงเหล็กรัดรอบ (ม.) = เส้นรอบรูปที่หดเข้าเท่าระยะหุ้ม · สี่เหลี่ยม = 2(Bx + By) − 8·หุ้ม · สามเหลี่ยมตัดมุม = 3(ด้าน − ตัดมุม) − 4√3·หุ้ม */
  const pcRingLen = c => perim(inset(pcPoly(c), (+c.cov || 7.5) / 100));
  /** ช่วงที่เส้นตัดผ่านรูป: แนว x (y = at) → [x ซ้าย, x ขวา] · แนว y (x = at) → [y ล่าง, y บน] */
  function chord(P, dir, at) {
    const i = dir === 'x' ? 1 : 0, j = 1 - i, us = [];
    P.forEach((a, k) => { const b = P[(k + 1) % P.length]; if (a[i] !== b[i] && (a[i] - at) * (b[i] - at) <= 0) us.push(a[j] + (b[j] - a[j]) * (at - a[i]) / (b[i] - a[i])); });
    return us.length ? [Math.min(...us), Math.max(...us)] : null;
  }
  const poly = (P, X, Y, cls) => `<polygon class="${cls}" points="${P.map(p => n1(X(p[0])) + ',' + n1(Y(p[1]))).join(' ')}"/>`;
  /** แถบเหล็กฐาน 3 ต้น: [ศูนย์ x, y, ทิศ ux, uy, ทิศตั้งฉาก nx, ny] ต่อคู่เข็ม · ระยะระหว่างเส้นในแถบ */
  const bands = pts => [[0, 1], [1, 2], [2, 0]].map(([i, j]) => { const a = pts[i], q = pts[j], dx = q[0] - a[0], dy = q[1] - a[1], l = Math.hypot(dx, dy) || 1; return [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2, dx / l, dy / l, -dy / l, dx / l]; });
  const bandGap = (nb, w) => nb > 1 ? Math.min(0.1, w * 0.9 / (nb - 1)) : 0;

  /**
   * แปลนฐานเข็ม · c {n, Bx, By | side, height, clip, pts [[x,y]] ตำแหน่งเข็ม, Dnx, Dny, w, bored, pname, bx, by, cov,
   *   dL, sL, nL, dS, sS, nS (สี่เหลี่ยม) | nBand, bandL (3 ต้น), rn, rd (เหล็กรัดรอบ), hoops, dH (1 ต้น ปลอกรอบ), fy, mark}
   */
  function pilePlan(c) {
    const n = +c.n, P = pcPoly(c), pts = c.pts || [];
    if (!n || !P.every(p => isFinite(p[0]) && isFinite(p[1])) || !pts.length) return '';
    const xs = P.map(p => p[0]), ys = P.map(p => p[1]), xa = Math.min(...xs), xb = Math.max(...xs), ya = Math.min(...ys), yb = Math.max(...ys);
    const W = 420, mL = 76, mT = n >= 2 ? 64 : 34, bxs = 190, sc = bxs / Math.max(xb - xa, yb - ya);
    const ox = mL, oy = mT, X = u => ox + (u - xa) * sc, Y = v => oy + (yb - v) * sc;
    const cv = (+c.cov || 7.5) / 100, w = +c.w || 0.25;
    const L = []; let b = poly(P, X, Y, 'rc-con rc-planc');
    // เข็ม (อยู่ใต้ฐาน = เส้นประ)
    pts.forEach(p => { b += c.bored ? `<circle class="rc-pile" cx="${n1(X(p[0]))}" cy="${n1(Y(p[1]))}" r="${n1(w / 2 * sc)}"/>` : `<rect class="rc-pile" x="${n1(X(p[0] - w / 2))}" y="${n1(Y(p[1] + w / 2))}" width="${n1(w * sc)}" height="${n1(w * sc)}"/>`; });
    if (n === 3) {
      const nb = +c.nBand || 0, BL = +c.bandL || 0, g = bandGap(nb, w);
      bands(pts).forEach(([mx, my, ux, uy, nx, ny]) => { for (let k = 0; k < nb; k++) { const o = (k - (nb - 1) / 2) * g, cx = mx + nx * o, cy = my + ny * o; b += line(X(cx - ux * BL / 2), Y(cy - uy * BL / 2), X(cx + ux * BL / 2), Y(cy + uy * BL / 2), 'rc-mat'); } });
      const m3 = bands(pts)[1] || bands(pts)[0]; L.push({ x: X(m3[0]), y: Y(m3[1]), s: `${nb}-${bn(c.dL, c.fy)} ยาว ${d2(BL)}\nทุกแถบ รวม 3 แถบ` });
    } else {
      const nL = +c.nL || nBars(yb - ya, +c.sL), nS = +c.nS || nBars(xb - xa, +c.sS);
      const pos = (lo, hi, k) => Array.from({ length: k }, (_, i) => lo + cv + (k > 1 ? i * (hi - lo - 2 * cv) / (k - 1) : (hi - lo - 2 * cv) / 2));
      const pv = pos(ya, yb, nL), pu = pos(xa, xb, nS); pv.forEach(v => { b += line(X(xa + cv), Y(v), X(xb - cv), Y(v), 'rc-mat'); });
      pu.forEach(u => { b += line(X(u), Y(ya + cv), X(u), Y(yb - cv), 'rc-mat rc-mat2'); });
      L.push({ x: X(pu[Math.max(0, nS - 2)]), y: Y(yb - cv) + 8, s: `${nS}-${bn(n === 1 ? c.dL : c.dS, c.fy)} @${f3(n === 1 ? c.sL : c.sS)}\nแนว y (บน)` }, { x: X(xb - cv) - 6, y: Y(pv[Math.max(0, nL - 2)]), s: `${nL}-${bn(c.dL, c.fy)} @${f3(c.sL)}\nแนว x (ล่าง)` });
    }
    const rn = n === 1 ? +c.hoops || 0 : +c.rn || 0;
    if (rn > 0) b += poly(inset(P, cv + 0.025), X, Y, 'rc-ring');
    const bx = +c.bx || 0, by = +c.by || 0;
    if (bx > 0 && by > 0) b += conc(box(X(-bx / 2), Y(by / 2), bx * sc, by * sc), 1, 'rc-pier');
    // เส้นตัด ก-ก (3 ต้น: ผ่านแถวเข็มฐาน) · ข-ข ผ่านศูนย์
    const yc = Y(n === 3 ? pts[0][1] : 0), xc = X(0);
    b += cutH(X(xa) - 12, X(xb) + 12, yc, 'ก') + cutV(xc, Y(yb) - 12, Y(ya) + 12, 'ข');
    const yD = Y(ya) + 40;
    if (n === 3) b += dim(X(xa), yD, X(xb), yD, d2(xb - xa), true, Y(ya)) + dim(X(xa) - 38, Y(ya), X(xa) - 38, Y(yb), d2(yb - ya), false, X(xa));
    else b += dim(X(xa), yD, X(xb), yD, d2(xb - xa), true, Y(ya)) + dim(X(xa) - 38, Y(ya), X(xa) - 38, Y(yb), d2(yb - ya), false, X(xa));
    if (n >= 2) {   // ระยะเข็ม: ระหว่างสองต้นแรกตามแนว x (เหนือรูป)
      const ux = [...new Set(pts.map(p => +p[0].toFixed(4)))].sort((p, q) => p - q);
      const uz = n === 3 ? ux[ux.length - 1] : ux[1];
      if (ux.length >= 2) b += dim(X(ux[0]), Y(yb) - 34, X(uz), Y(yb) - 34, d2(uz - ux[0]), false, Y(yb));
    }
    const pr = pts.reduce((a, p) => (p[0] - p[1] > a[0] - a[1] ? p : a), pts[0]);
    if (bx > 0) L.push({ x: X(bx / 2), y: Y(by * 0.3), at: Math.min(Y(0), yc) - 22, s: `ตอม่อ ${d2(bx)} × ${d2(by)}` });
    if (rn > 0) L.push({ x: X(xb - cv - 0.025), y: Y(n === 3 ? ya + 0.3 * (yb - ya) : yb - 0.62 * (yb - ya)), s: n === 1 ? `ปลอกรอบ ${rn}-${tn(c.dH)}` : `เหล็กรัดรอบ\n${rn}-${tn(c.rd)}` });
    L.push({ x: X(pr[0]) + w / 2 * sc * 0.9, y: Y(pr[1]) + w * sc * 0.25, s: `เสาเข็ม ${n} ต้น${c.pname ? '\n' + c.pname : ''}` });
    b += calls(L, X(xb) + 34, 1, Y(yb) + 2);
    const yn = yD + 36; b += figName((X(xa) + X(xb)) / 2, yn, `แปลนฐานเข็ม ${c.mark || ''}`, `หน่วย ม.${n === 3 ? ` · ด้าน ${d2(+c.side)} ตัดมุม ${d2(+c.clip)}` : ''}`);
    return svg(W, yn + 24, b, `แปลนฐานเข็ม ${c.mark || ''}`, ' rc-ft');
  }
  /**
   * รูปตัดฐานเข็ม · c เหมือน pilePlan + {dir 'x' (ก-ก) | 'y' (ข-ข), t, Df, sand, lean (ม.), dD, nD (เดือย)}
   * เข็มที่เส้นตัดผ่าน = แรเงา · เข็มแถวหลัง = เส้นบาง · หัวเข็มฝัง 7.5 ซม.
   */
  function pileSec(c) {
    const n = +c.n, X_ = c.dir !== 'y', P = pcPoly(c), pts = c.pts || [], t = +c.t, Df = +c.Df;
    const at = X_ && n === 3 && pts.length ? pts[0][1] : 0, ch = chord(P, X_ ? 'x' : 'y', at);
    if (!ch || !(t > 0) || !(Df >= t)) return '';
    const [a0, a1] = ch, L = a1 - a0, cv = (+c.cov || 7.5) / 100, sand = +c.sand || 0, lean = +c.lean || 0, up = 0.35, pl = 0.5, w = +c.w || 0.25;
    const H = Df + up + sand + lean + pl, W = 430, mL = 70, mR = 170, run = W - mL - mR, sc = Math.min(run / L, 260 / H);
    const x0 = mL + (run - L * sc) / 2, top = 30, X = u => x0 + (u - a0) * sc, Y = z => top + (Df + up - z) * sc;
    let b = '';
    if (lean > 0) b += `<rect class="rc-lean" x="${n1(X(a0))}" y="${n1(Y(0))}" width="${n1(L * sc)}" height="${n1(lean * sc)}"/>`;
    if (sand > 0) b += `<rect class="rc-sand" x="${n1(X(a0))}" y="${n1(Y(-lean))}" width="${n1(L * sc)}" height="${n1(sand * sc)}"/>`;
    // เข็ม: ฉายลงระนาบตัด · ต้นที่เส้นตัดผ่าน (ห่างไม่เกินครึ่งหน้าเข็ม) แรเงา · ต้นแถวหลังเส้นบาง
    const seen = new Map();
    pts.forEach(p => { const u = X_ ? p[0] : p[1], off = Math.abs((X_ ? p[1] : p[0]) - at), k = u.toFixed(3), on = off <= w / 2 + 1e-6; if (!seen.has(k) || on) seen.set(k, { u, on: on || (seen.get(k) || {}).on }); });
    const zB = -lean - sand - pl;
    seen.forEach(({ u, on }) => {
      b += `<rect class="${on ? 'rc-pilec' : 'rc-pileb'}" x="${n1(X(u - w / 2))}" y="${n1(Y(PILE_EMBED))}" width="${n1(w * sc)}" height="${n1((PILE_EMBED - zB) * sc)}"/>`;
      const yy = Y(zB), xa = X(u - w / 2) - 3, xb = X(u + w / 2) + 3, m = (xa + xb) / 2;
      b += `<polyline class="rc-brk" points="${n1(xa)},${n1(yy)} ${n1(m - 4)},${n1(yy)} ${n1(m - 1)},${n1(yy - 5)} ${n1(m + 2)},${n1(yy + 5)} ${n1(m + 5)},${n1(yy)} ${n1(xb)},${n1(yy)}"/>`;
    });
    const pb = (X_ ? +c.bx : +c.by) || 0, pa = -pb / 2, zTop = Df + up * 0.8;
    b += conc(pb > 0 ? [[X(a0), Y(0)], [X(a0), Y(t)], [X(pa), Y(t)], [X(pa), Y(zTop)], [X(pa + pb), Y(zTop)], [X(pa + pb), Y(t)], [X(a1), Y(t)], [X(a1), Y(0)]] : box(X(a0), Y(t), L * sc, t * sc), 1.2);
    seen.forEach(({ u, on }) => { b += `<rect class="rc-pileh${on ? '' : ' rc-ped'}" x="${n1(X(u - w / 2))}" y="${n1(Y(PILE_EMBED))}" width="${n1(w * sc)}" height="${n1(PILE_EMBED * sc)}"/>`; });
    if (pb > 0) b += brkH(X(pa) - 5, X(pa + pb) + 5, Y(zTop));
    const yG = Y(Df); b += ground(X(a0) - 16, X(pa), X(pa + pb), X(a1) + 16, yG);
    // เหล็ก
    const dL = (+c.dL || 12) / 1000, dS = ((n === 1 ? +c.dL : +c.dS) || 12) / 1000, zHook = t - cv;
    let zLine, ua = a0 + cv, ub = a1 - cv, T = [], D = [], E = [];
    if (n === 3) {
      const nb = +c.nBand || 0, BL = +c.bandL || 0, g = bandGap(nb, w), B0 = bands(pts)[0];
      zLine = cv + dL / 2;
      if (X_) { b += line(X(B0[0] - BL / 2), Y(zLine), X(B0[0] + BL / 2), Y(zLine), 'rc-lbar'); D.push({ x: X(B0[0] + BL * 0.3), y: Y(zLine), s: `${nb}-${bn(c.dL, c.fy)} ยาว ${d2(BL)}` }); }
      else { for (let k = 0; k < nb; k++) b += `<circle class="rc-bar" cx="${n1(X(B0[1] + (k - (nb - 1) / 2) * g))}" cy="${n1(Y(zLine))}" r="${n1(Math.max(1.8, dL / 2 * sc))}"/>`; D.push({ x: X(B0[1]), y: Y(zLine), s: `${nb}-${bn(c.dL, c.fy)}` }); }
      ua = a0 + cv; ub = a1 - cv;
    } else {
      const zLow = cv + dL / 2, zUp = cv + dL + dS / 2, zDot = X_ ? zUp : zLow;
      zLine = X_ ? zLow : zUp;
      b += `<polyline class="rc-lbar" points="${n1(X(ua))},${n1(Y(zHook))} ${n1(X(ua))},${n1(Y(zLine))} ${n1(X(ub))},${n1(Y(zLine))} ${n1(X(ub))},${n1(Y(zHook))}"/>`;
      const nLine = X_ ? (+c.nL || nBars(L, +c.sL)) : (+c.nS || nBars(L, +c.sS)), nDot = X_ ? (+c.nS || nBars(L, +c.sS)) : (+c.nL || nBars(L, +c.sL)), dDot = X_ ? dS : dL;
      for (let i = 0; i < nDot; i++) { const u = a0 + cv + (nDot > 1 ? i * (L - 2 * cv) / (nDot - 1) : (L - 2 * cv) / 2); b += `<circle class="rc-bar" cx="${n1(X(u))}" cy="${n1(Y(zDot))}" r="${n1(Math.max(1.8, dDot / 2 * sc))}"/>`; }
      const dA = n === 1 ? c.dL : X_ ? c.dL : c.dS, sA = n === 1 ? c.sL : X_ ? c.sL : c.sS, dB = n === 1 ? c.dL : X_ ? c.dS : c.dL, sB = n === 1 ? c.sL : X_ ? c.sS : c.sL;
      const ud = a0 + cv + (nDot > 1 ? Math.max(0, nDot - 2) * (L - 2 * cv) / (nDot - 1) : (L - 2 * cv) / 2);
      D.push({ x: X(ud), y: Y(zDot), s: `${nDot}-${bn(dB, c.fy)} @${f3(sB)}` }, { x: X(ub) - 8, y: Y(zLine), s: `${nLine}-${bn(dA, c.fy)} @${f3(sA)}` });
    }
    // เหล็กรัดรอบ (2–9 ต้น: กลางขา เรียงเท่ากัน) · ปลอกรอบ (1 ต้น: ทุกระยะตามความหนา)
    const ring1 = n === 1, rn = ring1 ? +c.hoops || 0 : +c.rn || 0, rD = ((ring1 ? +c.dH : +c.rd) || 9) / 1000;
    for (let i = 0; i < rn; i++) {
      const z = ring1 ? (rn > 1 ? cv + i * (t - 2 * cv) / (rn - 1) : t / 2) : zLine + (zHook - zLine) * (i + 1) / (rn + 1);
      [ua + dL / 2 + rD / 2, ub - dL / 2 - rD / 2].forEach(u => { b += `<circle class="rc-bar rc-ringd" cx="${n1(X(u))}" cy="${n1(Y(z))}" r="${n1(Math.max(1.6, rD / 2 * sc))}"/>`; });
    }
    // เหล็กเดือย/เหล็กยืนตอม่อ: ลงถึงบนตะแกรง งอฉากออกนอก
    if (pb > 0) {
      const ci = 0.04 + (+c.dD || 12) / 2000, zMat = (n === 3 ? cv + dL : cv + dL + dS) + (+c.dD || 12) / 2000, leg = Math.min(0.25, Math.max(0.08, (L - pb) / 2 - cv));
      [[pa + ci, -1], [pa + pb - ci, 1]].forEach(([u, s]) => { b += `<polyline class="rc-lbar rc-dow" points="${n1(X(u))},${n1(Y(zTop))} ${n1(X(u))},${n1(Y(zMat))} ${n1(X(u + s * leg))},${n1(Y(zMat))}"/>`; });
    }
    // ระยะ + ป้ายชี้
    if (pb > 0) T.push({ x: X(pa + pb - 0.04 - (+c.dD || 12) / 2000), y: Y((Df + t) / 2), s: +c.nD > 0 ? `${c.nD}-${bn(c.dD, c.fy)}\nเหล็กเดือยตอม่อ` : 'เหล็กเดือยตอม่อ\nเท่าเหล็กยืนเสา' });
    if (rn > 0) T.push({ x: X(ub - dL / 2 - rD / 2) + 1, y: Y(ring1 ? t - cv : zLine + (zHook - zLine) * rn / (rn + 1)), at: Y(t) + 4, s: ring1 ? `ปลอกรอบ ${rn}-${tn(c.dH)}` : `เหล็กรัดรอบ ${rn}-${tn(c.rd)}` });
    if (lean > 0) E.push({ x: X(a1) - 5, y: Y(-lean / 2), s: `คอนกรีตหยาบ ${d2(lean)}`, c: 'rc-lab2' });
    if (sand > 0) E.push({ x: X(a1) - 9, y: Y(-lean - sand / 2), s: `ทรายรอง ${d2(sand)}`, c: 'rc-lab2' });
    const ue = Math.max(...[...seen.values()].map(q => q.u)); E.push({ x: X(ue + w / 2), y: Y(-lean - sand - pl * 0.55), s: `เสาเข็ม ${c.pname || ''}`.trim() });
    b += calls([...T, ...D, ...E], X(a1) + 32, 1, top);
    b += dim(X(a0) - 20, Y(0), X(a0) - 20, Y(t), d2(t), false, X(a0)) + dim(X(a0) - 44, Y(0), X(a0) - 44, yG, d2(Df), false, X(a0) - 16);
    const yBot = Y(zB) + 26;
    b += dim(X(a0), yBot, X(a1), yBot, d2(L), true, Y(-lean - sand)); if (pb > 0) b += dim(X(pa), Y(zTop) - 14, X(pa + pb), Y(zTop) - 14, d2(pb), false, Y(zTop));
    b += figName(X((a0 + a1) / 2), yBot + 38, `รูปตัด ${X_ ? 'ก-ก' : 'ข-ข'}`, `ฐานราก ${c.mark || ''} · หน่วย ม. · ระยะหุ้ม ${f2(cv * 100)} ซม. · หัวเข็มฝัง ${f2(PILE_EMBED * 100)} ซม.`);
    return svg(W, yBot + 62, b, `รูปตัดฐานเข็ม ${X_ ? 'ก-ก' : 'ข-ข'} ${c.mark || ''}`, ' rc-ft');
  }


  // ---------------------------------------------------------------- พื้นวางบนดิน (M6 ก้อน 7e · Earth 29 พ.ย. 2569)
  // ตะแกรง/ตะแกรงสำเร็จรูป ห่างผิวบน 5 ซม. (Earth) · ไม่ฝังเหล็กเข้าคานคอดิน (ปลายเหล็กห่างผิวคานเท่าระยะหุ้ม) · หลังพื้น = หลังคาน
  const GS_TOP = 0.05;
  let clipN = 0;
  /**
   * แปลนพื้นวางบนดิน · c {poly [[x,y]] (ม.), dx, sx, dy, sy (เหล็กแนว x / y มม., ม.) | wm {w มม., s ม.} ตะแกรงสำเร็จรูป, cov (ซม.), fy, mark, over (ยาวเกินระยะรอยต่อ)}
   */
  function groundPlan(c) {
    const P = (c.poly || []).map(p => [+p[0], +p[1]]);
    if (P.length < 3) return '';
    const xs = P.map(p => p[0]), ys = P.map(p => p[1]), xa = Math.min(...xs), xb = Math.max(...xs), ya = Math.min(...ys), yb = Math.max(...ys);
    const W = 330, mL = 50, mT = 40, box = 190, sc = box / Math.max(xb - xa, yb - ya);
    const ox = mL + (box - (xb - xa) * sc) / 2, oy = mT + (box - (yb - ya) * sc) / 2, X = u => ox + (u - xa) * sc, Y = v => oy + (yb - v) * sc;
    const id = 'gsclip' + (++clipN), cv = (+c.cov || 2) / 100, wm = c.wm && c.wm.s > 0 ? c.wm : null;
    const sx = wm ? wm.s : +c.sx, sy = wm ? wm.s : +c.sy;
    let b = `<defs><clipPath id="${id}">${poly(P, X, Y, '')}</clipPath></defs>` + poly(P, X, Y, 'rc-con');
    let g = '';
    if (sy > 0) for (let v = ya + cv; v <= yb - cv + 1e-6; v += sy) g += line(X(xa), Y(v), X(xb), Y(v), wm ? 'rc-mat rc-wm' : 'rc-mat');
    if (sx > 0) for (let u = xa + cv; u <= xb - cv + 1e-6; u += sx) g += line(X(u), Y(ya), X(u), Y(yb), wm ? 'rc-mat rc-wm' : 'rc-mat rc-mat2');
    b += `<g clip-path="url(#${id})">${g}</g>` + poly(P, X, Y, 'rc-gsedge');
    const ym = Y((ya + yb) / 2), xm = X((xa + xb) / 2);
    b += line(X(xa) - 14, ym, X(xb) + 14, ym, 'rc-cut') + txt(X(xa) - 18, ym + 4, 'ก', 'rf-dl', 'end') + txt(X(xb) + 18, ym + 4, 'ก', 'rf-dl', 'start');
    b += line(xm, Y(yb) - 12, xm, Y(ya) + 12, 'rc-cut') + txt(xm, Y(yb) - 15, 'ข', 'rf-dl') + txt(xm, Y(ya) + 24, 'ข', 'rf-dl');
    b += dim(X(xa), Y(ya) + 34, X(xb), Y(ya) + 34, `${f2(xb - xa)}`, true) + dim(X(xa) - 28, Y(ya), X(xa) - 28, Y(yb), `${f2(yb - ya)}`);
    let yl = mT + box + 62;
    b += txt(W / 2, yl, wm ? `ตะแกรงสำเร็จรูป Ø${wm.w} มม. @${f3(wm.s)} สองทาง` : `${bn(c.dx, c.fy)} @${f3(c.sx)} แนว x · ${bn(c.dy, c.fy)} @${f3(c.sy)} แนว y`, 'rc-lab'); yl += 16;
    b += txt(W / 2, yl, `ห่างผิวบน ${f2(GS_TOP * 100)} ซม. · ขอบชนคานคอดิน ไม่ฝังเหล็กเข้าคาน`, 'rc-lab2'); yl += 16;
    if (c.over) { b += txt(W / 2, yl, `ยาวเกินระยะรอยต่อ — ทำรอยต่อเพิ่ม`, 'rc-lab2 rc-warn'); yl += 16; }
    b += txt(W / 2, 16, `แปลนพื้นวางบนดิน ${c.mark || ''}`, 'rf-dl') + unitTag(W);
    return svg(W, yl + 8, b, `แปลนพื้นวางบนดิน ${c.mark || ''}`);
  }
  /**
   * รูปตัดพื้นวางบนดิน · c เหมือน groundPlan + {dir 'x' | 'y', t, sand, lean (ม.), pe (แผ่นพลาสติก), beam {x0,x1,y0,y1: {b, h}} คานที่ขอบ (null = ไม่พบ)}
   */
  function groundSec(c) {
    const P = (c.poly || []).map(p => [+p[0], +p[1]]); if (P.length < 3) return '';
    const X_ = c.dir !== 'y', xs = P.map(p => p[0]), ys = P.map(p => p[1]);
    const at = X_ ? (Math.min(...ys) + Math.max(...ys)) / 2 : (Math.min(...xs) + Math.max(...xs)) / 2, ch = chord(P, X_ ? 'x' : 'y', at), t = +c.t;
    if (!ch || !(t > 0)) return '';
    const [a0, a1] = ch, L = a1 - a0, cv = (+c.cov || 2) / 100, sand = +c.sand || 0, lean = +c.lean || 0, bm = c.beam || {};
    const e0 = bm[X_ ? 'x0' : 'y0'], e1 = bm[X_ ? 'x1' : 'y1'], hb = Math.max(t, e0 ? +e0.h : 0, e1 ? +e1.h : 0);
    const b0 = e0 ? +e0.b || 0.2 : 0, b1 = e1 ? +e1.b || 0.2 : 0, U0 = a0 - b0, U1 = a1 + b1;
    const H = hb + 0.15, W = 380, mL = 50, mR = 130, run = W - mL - mR;
    // พื้นยาวกว่า 1.20 ม.: ตัดช่วงกลางออก เหลือข้างละ 0.30 ม. + คาน ให้เห็นความหนา/ตะแกรงชัด
    const keep = 0.3, G = 0.15, brk = L > 1.2, Lv = brk ? b0 + b1 + 2 * keep + G : U1 - U0;
    const sc = Math.min(run / Lv, 300 / H, 260), top = 56, x0 = mL;
    const gapU = brk ? (a1 - keep) - (a0 + keep) - G : 0;   // ระยะที่ตัดออก (ม.)
    const X = u => x0 + ((brk && u > a0 + keep + G / 2 ? u - gapU : u) - U0) * sc, Y = z => top + (t - z) * sc;   // z = จากท้องพื้น
    let b = '';
    const seg = (u0, u1) => brk ? [[u0, Math.min(u1, a0 + keep)], [Math.max(u0, a1 - keep), u1]] : [[u0, u1]];
    seg(a0, a1).forEach(([p, q]) => {
      if (lean > 0) b += `<rect class="rc-lean" x="${n1(X(p))}" y="${n1(Y(0))}" width="${n1((q - p) * sc)}" height="${n1(lean * sc)}"/>`;
      if (sand > 0) b += `<rect class="rc-sand" x="${n1(X(p))}" y="${n1(Y(-lean))}" width="${n1((q - p) * sc)}" height="${n1(sand * sc)}"/>`;
      b += `<rect class="rc-con" x="${n1(X(p))}" y="${n1(Y(t))}" width="${n1((q - p) * sc)}" height="${n1(t * sc)}"/>`;
      if (c.pe) b += line(X(p), Y(0), X(q), Y(0), 'rc-pe');
    });
    if (brk) { const m = (X(a0 + keep) + X(a1 - keep)) / 2; b += `<polyline class="rc-brk" points="${n1(m - 3)},${n1(Y(t) - 8)} ${n1(m - 3)},${n1(Y(t / 2) - 4)} ${n1(m + 3)},${n1(Y(t / 2) + 4)} ${n1(m + 3)},${n1(Y(-lean - sand) + 8)}"/>` + txt(m, Y(t) - 12, 'ตัดช่วงกลาง', 'rf-t2'); }
    // คานคอดินที่ขอบ (หลังคาน = หลังพื้น)
    [[e0, U0, b0], [e1, a1, b1]].forEach(([e, u, bw]) => { if (!e) return; b += `<rect class="rc-con rc-gsbeam" x="${n1(X(u))}" y="${n1(Y(t))}" width="${n1(bw * sc)}" height="${n1(+e.h * sc)}"/>` + txt(X(u + bw / 2), Y(t - +e.h) + 12, 'คานคอดิน', 'rf-t2'); });
    // ตะแกรง: แนวที่ตัดตาม = เส้น (ล่าง) · อีกแนว = จุด (บน) · ห่างผิวบน 5 ซม. · ปลายห่างผิวคาน/ขอบเท่าระยะหุ้ม
    const wm = c.wm && c.wm.s > 0 ? c.wm : null, dA = (wm ? wm.w : X_ ? +c.dx : +c.dy) / 1000, dB = (wm ? wm.w : X_ ? +c.dy : +c.dx) / 1000, sB = wm ? wm.s : X_ ? +c.sy : +c.sx;
    const zDot = t - GS_TOP - dB / 2, zLine = t - GS_TOP - dB - dA / 2, ua = a0 + cv, ub = a1 - cv;
    seg(ua, ub).forEach(([p, q]) => { b += line(X(p), Y(zLine), X(q), Y(zLine), wm ? 'rc-lbar rc-wm' : 'rc-lbar'); });
    if (sB > 0) for (let u = ua; u <= ub + 1e-6; u += sB) if (!brk || u <= a0 + keep || u >= a1 - keep) b += `<circle class="rc-bar" cx="${n1(X(u))}" cy="${n1(Y(zDot))}" r="${n1(Math.max(1.6, dB / 2 * sc))}"/>`;
    // ระยะ + ป้าย
    b += dim(X(U0) - 18, Y(0), X(U0) - 18, Y(t), `t ${f2(t)}`);
    const yBot = Math.max(Y(-lean - sand), Y(t - hb)) + 20;
    if (!brk) b += dim(X(a0), yBot, X(a1), yBot, `${f2(L)}`, true); else b += txt((X(a0) + X(a1)) / 2, yBot + 12, `ยาว ${f2(L)} (ตัดช่วงกลาง)`, 'rf-dl');
    const xr = X(U1) + 8, lx = xr + 18, labs = [[Y(t - GS_TOP / 2), `ห่างผิวบน ${f2(GS_TOP * 100)} ซม.`]];
    if (c.pe) labs.push([Y(0), 'แผ่นพลาสติก']);
    if (lean > 0) labs.push([Y(-lean / 2), `คอนกรีตหยาบ ${f2(lean * 100)} ซม.`]);
    if (sand > 0) labs.push([Y(-lean - sand / 2), `ทรายรองบดอัด ${f2(sand * 100)} ซม.`]);
    let yPrev = -1e9;
    labs.forEach(([y, s]) => { const yt = Math.max(y, yPrev + 13); yPrev = yt; b += `<polyline class="rc-lead" fill="none" points="${n1(X(U1) + 2)},${n1(y)} ${n1(xr + 4)},${n1(y)} ${n1(lx - 2)},${n1(yt)}"/>` + txt(lx, yt + 3, s, 'rf-t2', 'start'); });
    let yl = yBot + 30;
    b += txt(W / 2, yl, wm ? `ตะแกรงสำเร็จรูป Ø${wm.w} มม. @${f3(wm.s)} สองทาง` : `เส้น = แนว ${X_ ? 'x' : 'y'} ${bn(X_ ? c.dx : c.dy, c.fy)} @${f3(X_ ? c.sx : c.sy)} · จุด = แนว ${X_ ? 'y' : 'x'} ${bn(X_ ? c.dy : c.dx, c.fy)} @${f3(sB)}`, 'rc-lab'); yl += 16;
    b += txt(W / 2, yl, (e0 || e1) ? 'ปลายเหล็กห่างผิวคานเท่าระยะหุ้ม — ไม่ฝังเข้าคานคอดิน' : 'ไม่พบคานคอดินที่ขอบในโมเดล', 'rc-lab2'); yl += 16;
    b += txt(W / 2, 16, `รูปตัด ${X_ ? 'ก-ก (ตามแนว x)' : 'ข-ข (ตามแนว y)'}`, 'rf-dl') + unitTag(W);
    return svg(W, yl + 8, b, `รูปตัดพื้นวางบนดิน ${X_ ? 'ก-ก' : 'ข-ข'} ${c.mark || ''}`, ' rc-ft');
  }


  // ---------------------------------------------------------------- ฐานชิดเขต + คานยึดฐาน (M6 ก้อน 7e · Earth 29 พ.ย. 2569)
  // แกน u ตามคาน เริ่มที่แนวเขต (ผิวนอกเสาริม = ขอบนอกฐานริม · สูตร Neo Strapf) · v ตั้งฉากคาน · z จากระดับดิน (ขึ้น +)
  /**
   * c {L ศูนย์เสาถึงศูนย์เสา, lxe, bxe, lxi, bxi (เสาริม/เสาใน ตามคาน × ตั้งฉาก), Lxe, Lye, te, Lxi, ti, Dfe, Dfi, bb, hb, zb (หลังคาน จากระดับดิน),
   *    cov (ซม. ฐาน), bcov (ซม. คาน), nFe, dFe, nT, dT, sT, nFi, dFi, nTop, dTop, nBot, dBot, dSt, sSt, Ld (ซม.), sand, lean, fy, markE, markI}
   */
  const strapGeo = c => { const ui = +c.L + +c.lxe / 2; return { ui, U: ui + Math.max(+c.Lxi / 2, +c.lxi / 2) }; };
  function strapPlan(c) {
    const { ui, U } = strapGeo(c), Lxe = +c.Lxe, Lye = +c.Lye, Lxi = +c.Lxi, V = Math.max(Lye, Lxi);
    if (!(U > 0 && V > 0)) return '';
    const W = 520, mL = 40, mT = 50, run = W - mL - 40, sc = Math.min(run / U, 170 / V), x0 = mL + (run - U * sc) / 2, yc = mT + V / 2 * sc;
    const X = u => x0 + u * sc, Y = v => yc - v * sc, cv = (+c.cov || 7.5) / 100;
    const rect = (u0, u1, v0, v1, cls) => `<rect class="${cls}" x="${n1(X(u0))}" y="${n1(Y(v1))}" width="${n1((u1 - u0) * sc)}" height="${n1((v1 - v0) * sc)}"/>`;
    const pos = (lo, hi, k) => Array.from({ length: k }, (_, i) => lo + cv + (k > 1 ? i * (hi - lo - 2 * cv) / (k - 1) : (hi - lo - 2 * cv) / 2));
    let b = rect(0, Lxe, -Lye / 2, Lye / 2, 'rc-con') + rect(ui - Lxi / 2, ui + Lxi / 2, -Lxi / 2, Lxi / 2, 'rc-con');
    // เหล็กฐานริม: ตั้งฉากคาน (หลัก) · ตามแนวคาน (กันร้าว) · ฐานใน: สองทาง
    pos(0, Lxe, +c.nFe || 0).forEach(u => { b += line(X(u), Y(-Lye / 2 + cv), X(u), Y(Lye / 2 - cv), 'rc-mat'); });
    pos(-Lye / 2, Lye / 2, +c.nT || 0).forEach(v => { b += line(X(cv), Y(v), X(Lxe - cv), Y(v), 'rc-mat rc-mat2'); });
    pos(ui - Lxi / 2, ui + Lxi / 2, +c.nFi || 0).forEach(u => { b += line(X(u), Y(-Lxi / 2 + cv), X(u), Y(Lxi / 2 - cv), 'rc-mat'); });
    pos(-Lxi / 2, Lxi / 2, +c.nFi || 0).forEach(v => { b += line(X(ui - Lxi / 2 + cv), Y(v), X(ui + Lxi / 2 - cv), Y(v), 'rc-mat rc-mat2'); });
    if (+c.rn > 0) { const ri = cv + 0.025; b += rect(ri, Lxe - ri, -Lye / 2 + ri, Lye / 2 - ri, 'rc-ring') + rect(ui - Lxi / 2 + ri, ui + Lxi / 2 - ri, -Lxi / 2 + ri, Lxi / 2 - ri, 'rc-ring'); }
    // คาน (อยู่เหนือฐาน) + เสา
    b += rect(0, ui + +c.lxi / 2, -c.bb / 2, +c.bb / 2, 'rc-con rc-strapb') + rect(0, +c.lxe, -c.bxe / 2, +c.bxe / 2, 'rc-ped rc-colp') + rect(ui - c.lxi / 2, ui + c.lxi / 2, -c.bxi / 2, +c.bxi / 2, 'rc-ped rc-colp');
    // แนวเขต
    b += line(X(0), Y(V / 2) - 16, X(0), Y(-V / 2) + 16, 'rc-plim') + txt(X(0) + 3, Y(V / 2) - 20, 'แนวเขตที่ดิน', 'rf-t2', 'start');
    // ระยะ
    const yD = Y(-V / 2) + 22;
    b += dim(X(0), yD, X(Lxe), yD, `${f2(Lxe)}`, true) + dim(X(ui - Lxi / 2), yD, X(ui + Lxi / 2), yD, `${f2(Lxi)}`, true);
    b += dim(X(+c.lxe / 2), Y(V / 2) - 6, X(ui), Y(V / 2) - 6, `L ${f2(c.L)}`) + dim(X(0) - 12, Y(-Lye / 2), X(0) - 12, Y(Lye / 2), `${f2(Lye)}`);
    b += txt(X(Lxe / 2), Y(-V / 2) + 48, `ฐานริม ${c.markE || ''}`, 'rf-t2') + txt(X(ui), Y(-V / 2) + 48, `ฐานใน ${c.markI || ''}`, 'rf-t2');
    let yl = Y(-V / 2) + 70;
    b += txt(W / 2, yl, `ฐานริม: ${c.nFe}-${bn(c.dFe, c.fy)} ตั้งฉากคาน · ${c.nT}-${bn(c.dT, c.fy)} @${f3(c.sT)} ตามแนวคาน`, 'rc-lab'); yl += 16;
    b += txt(W / 2, yl, `ฐานใน: ${c.nFi}-${bn(c.dFi, c.fy)} สองทาง · คานยึดฐาน ${f2(c.bb)} × ${f2(c.hb)} (เส้นทึบเหนือฐาน) · เสา (เส้นประ)`, 'rc-lab2'); yl += 16;
    if (+c.rn > 0) { b += txt(W / 2, yl, `เหล็กรัดรอบทั้งสองฐาน ${c.rn} วง ${tn(c.rd)} (เส้นประส้ม)`, 'rc-lab2'); yl += 16; }
    b += txt(W / 2, 16, 'แปลนฐานชิดเขต + คานยึดฐาน', 'rf-dl') + unitTag(W);
    return svg(W, yl + 8, b, 'แปลนฐานชิดเขต', ' rc-wide');
  }
  function strapElev(c) {
    const { ui, U } = strapGeo(c), Lxe = +c.Lxe, Lxi = +c.Lxi, te = +c.te, ti = +c.ti, Dfe = +c.Dfe, Dfi = +c.Dfi, hb = +c.hb, zb = +c.zb;
    if (!(U > 0 && Dfe >= te && Dfi >= ti && hb > 0)) return '';
    const sand = +c.sand || 0, lean = +c.lean || 0, zLo = -Math.max(Dfe, Dfi) - sand - lean, zHi = Math.max(zb, 0) + 0.4;
    const W = 520, mL = 60, mT = 40, run = W - mL - 120, sc = Math.min(run / U, 300 / (zHi - zLo)), x0 = mL;
    const X = u => x0 + u * sc, Y = z => mT + (zHi - z) * sc, cv = (+c.cov || 7.5) / 100, bc = (+c.bcov || 2.5) / 100 + (+c.dSt || 6) / 1000;
    const rect = (u0, u1, z0, z1, cls) => `<rect class="${cls}" x="${n1(X(u0))}" y="${n1(Y(z1))}" width="${n1((u1 - u0) * sc)}" height="${n1((z1 - z0) * sc)}"/>`;
    let b = '';
    const foot = (u0, u1, Df, t) => {
      let s = '';
      if (lean > 0) s += rect(u0, u1, -Df - lean, -Df, 'rc-lean');
      if (sand > 0) s += rect(u0, u1, -Df - lean - sand, -Df - lean, 'rc-sand');
      return s + rect(u0, u1, -Df, -Df + t, 'rc-con');
    };
    b += foot(0, Lxe, Dfe, te) + foot(ui - Lxi / 2, ui + Lxi / 2, Dfi, ti);
    // เสา (ตัดเหนือดิน) · คาน
    const cTop = zHi - 0.08;
    b += rect(0, +c.lxe, -Dfe + te, cTop, 'rc-con') + rect(ui - c.lxi / 2, ui + c.lxi / 2, -Dfi + ti, cTop, 'rc-con');
    b += rect(+c.lxe, ui - c.lxi / 2, zb - hb, zb, 'rc-con');
    [[0, +c.lxe], [ui - c.lxi / 2, ui + c.lxi / 2]].forEach(([p, q]) => { const zz = Y(cTop), xa = X(p) - 4, xb = X(q) + 4, m = (xa + xb) / 2; b += `<polyline class="rc-brk" points="${n1(xa)},${n1(zz)} ${n1(m - 4)},${n1(zz)} ${n1(m - 1)},${n1(zz - 5)} ${n1(m + 2)},${n1(zz + 5)} ${n1(m + 5)},${n1(zz)} ${n1(xb)},${n1(zz)}"/>`; });
    // ระดับดิน + แนวเขต
    const yG = Y(0);
    b += line(X(0), yG, X(U) + 14, yG, 'rc-gl');
    for (let u = X(0) + 6; u < X(U) + 14; u += 9) b += line(u, yG, u - 5, yG + 5, 'rc-gl2');
    b += line(X(0), Y(zHi) + 2, X(0), Y(zLo) + 6, 'rc-plim') + txt(X(0) - 3, Y(zHi) + 12, 'แนวเขต', 'rf-t2', 'end') + txt(X(U) + 14, yG - 4, 'ระดับดิน', 'rf-t2', 'end');
    // เหล็กคาน: บน ยาวจากผิวนอกเสาริม (งอลงครึ่งความลึก) ถึงเลยศูนย์เสาในอีก Ld · ล่าง งอขึ้นครึ่งความลึกที่ปลายเสาริม
    const zT = zb - bc - (+c.dTop || 12) / 2000, zB = zb - hb + bc + (+c.dBot || 12) / 2000, zM = zb - hb / 2, u0 = cv * 0.6, uEnd = Math.min(U - 0.02, ui + Math.max(+c.Ld || 0, 0) / 100);
    b += `<polyline class="rc-lbar" points="${n1(X(u0))},${n1(Y(zM))} ${n1(X(u0))},${n1(Y(zT))} ${n1(X(uEnd))},${n1(Y(zT))}"/>`;
    b += `<polyline class="rc-lbar rc-mat2" points="${n1(X(u0 + 0.03))},${n1(Y(zM))} ${n1(X(u0 + 0.03))},${n1(Y(zB))} ${n1(X(ui + c.lxi / 2 - 0.04))},${n1(Y(zB))}"/>`;
    const sSt = +c.sSt || 0.2;
    for (let u = +c.lxe + 0.05; u < ui - c.lxi / 2 - 0.02; u += sSt) b += line(X(u), Y(zb - bc + 0.005), X(u), Y(zb - hb + bc - 0.005), 'rc-stir');
    // เหล็กฐาน: แนวตามคาน = เส้นงอขึ้นเต็มความหนา · แนวตั้งฉาก = จุด
    const mat = (u0_, u1_, Df, t, dLine, nDot, dDot) => {
      const zl = -Df + cv + dDot / 1000 + dLine / 2000, zd = -Df + cv + dDot / 2000, zh = -Df + t - cv;
      let s = `<polyline class="rc-lbar" points="${n1(X(u0_ + cv))},${n1(Y(zh))} ${n1(X(u0_ + cv))},${n1(Y(zl))} ${n1(X(u1_ - cv))},${n1(Y(zl))} ${n1(X(u1_ - cv))},${n1(Y(zh))}"/>`;
      for (let i = 0; i < nDot; i++) { const u = u0_ + cv + (nDot > 1 ? i * (u1_ - u0_ - 2 * cv) / (nDot - 1) : (u1_ - u0_ - 2 * cv) / 2); s += `<circle class="rc-bar" cx="${n1(X(u))}" cy="${n1(Y(zd))}" r="${n1(Math.max(1.6, dDot / 2000 * sc))}"/>`; }
      return s;
    };
    b += mat(0, Lxe, Dfe, te, +c.dT || 12, +c.nFe || 0, +c.dFe || 12) + mat(ui - Lxi / 2, ui + Lxi / 2, Dfi, ti, +c.dFi || 12, +c.nFi || 0, +c.dFi || 12);
    const rn = +c.rn || 0, rD = (+c.rd || 9) / 1000;   // เหล็กรัดรอบ: มุมบนด้านในขอ (เหมือนฐานแผ่)
    [[0, Lxe, Dfe, te, +c.dT || 12], [ui - Lxi / 2, ui + Lxi / 2, Dfi, ti, +c.dFi || 12]].forEach(([p, q, Df, t, dl]) => { for (let i = 0; i < rn; i++) { const z = -Df + t - cv - rD / 2 - i * 0.06; [p + cv + dl / 2000 + rD / 2, q - cv - dl / 2000 - rD / 2].forEach(u => { b += `<circle class="rc-bar rc-ringd" cx="${n1(X(u))}" cy="${n1(Y(z))}" r="${n1(Math.max(1.6, rD / 2 * sc))}"/>`; }); } });
    // ระยะ
    b += dim(X(+c.lxe / 2), Y(zHi) + 10, X(ui), Y(zHi) + 10, `L ${f2(c.L)}`);
    b += dim(X(U) + 30, Y(zb - hb), X(U) + 30, Y(zb), `h ${f2(hb)}`);
    b += dim(X(0) - 30, Y(-Dfe), X(0) - 30, Y(-Dfe + te), `${f2(te)}`) + dim(X(0) - 48, Y(-Dfe), X(0) - 48, yG, `Df ${f2(Dfe)}`);
    if (+c.Ld > 0) b += dim(X(ui), Y(zT) - 8, X(uEnd), Y(zT) - 8, `Ld ${f2(c.Ld / 100)}`);
    let yl = Y(zLo) + 26;
    b += txt(W / 2, yl, `คาน: บน ${c.nTop}-${bn(c.dTop, c.fy)} · ล่าง ${c.nBot}-${bn(c.dBot, c.fy)} · ปลอก ${tn(c.dSt)} @${f3(sSt)}`, 'rc-lab'); yl += 16;
    b += txt(W / 2, yl, 'เหล็กบนต่อเนื่องจากผิวนอกเสาริมถึงเลยศูนย์เสาใน Ld · ปลายฝั่งเขตงอลง/งอขึ้นครึ่งความลึกคาน', 'rc-lab2'); yl += 16;
    b += txt(W / 2, yl, `เส้นในฐาน = เหล็กตามแนวคาน งอขึ้นเต็มความหนา · จุด = เหล็กตั้งฉากคาน`, 'rc-lab2'); yl += 16;
    b += txt(W / 2, 16, 'รูปตัดตามยาวคานยึดฐาน', 'rf-dl') + unitTag(W);
    return svg(W, yl + 8, b, 'รูปตัดตามยาวคานยึดฐาน', ' rc-wide');
  }


  // ---------------------------------------------------------------- กำแพงกันดินแบบยื่น (M6 ก้อน 7e · Earth 29 พ.ย. 2569)
  // u จากปลายเท้า (ฝั่งไม่มีดิน) ไปปลายส้น · z จากท้องฐาน · เหล็กตามที่ออกแบบ/ถอดปริมาณ: ผนัง (ฝั่งดิน) · ฐาน · กันร้าว
  /**
   * c {H, Hs, tw, tb, B1, B2 (รวมผนัง), hw, zf (ดินหน้า), Lw, cov ซม., dW, sW, dB, sB, dT, sT, dH, sH (เหล็กบนส้น · 0 = ไม่มี), sand, lean, beta (องศา), q (กก./ตร.ม.),
   *    dr {n1, n2, s, off, z1, z2, gt, gh, mat, dia, gname, rows}, fy, mark}
   */
  function retainSec(c) {
    const H = +c.H, Hs = +c.Hs, tw = +c.tw, tb = +c.tb, B1 = +c.B1, B2 = +c.B2, B = B1 + B2, zf = +c.zf || tb, dr = c.dr || {};
    if (!(H > tb && tw > 0 && B > tw)) return '';
    const sand = +c.sand || 0, lean = +c.lean || 0, ex = 0.45, u0 = -ex, u1 = B + ex, zLo = -sand - lean, zHi = Math.max(H, Hs) + 0.25;
    const W = 500, mL = 60, mR = 190, run = W - mL - mR, sc = Math.min(run / (u1 - u0), 320 / (zHi - zLo)), x0 = mL + (run - (u1 - u0) * sc) / 2, top = 46;
    const X = u => x0 + (u - u0) * sc, Y = z => top + (zHi - z) * sc, cv = (+c.cov || 7.5) / 100, wb = B1 + tw;   // wb = หลังผนัง
    const rect = (a, b_, z0, z1, cls) => `<rect class="${cls}" x="${n1(X(a))}" y="${n1(Y(z1))}" width="${n1((b_ - a) * sc)}" height="${n1((z1 - z0) * sc)}"/>`;
    let b = '';
    // ดินหลังกำแพง (แรเงา) + หินกรอง
    const tb_ = Math.tan((+c.beta || 0) * Math.PI / 180), zs = u => Hs + Math.max(0, u - wb) * tb_;
    b += `<polygon class="rc-soil" points="${n1(X(wb))},${n1(Y(tb))} ${n1(X(u1))},${n1(Y(tb))} ${n1(X(u1))},${n1(Y(zs(u1)))} ${n1(X(wb))},${n1(Y(Hs))}"/>`;
    b += `<polygon class="rc-soil" points="${n1(X(B))},${n1(Y(0))} ${n1(X(u1))},${n1(Y(0))} ${n1(X(u1))},${n1(Y(tb))} ${n1(X(B))},${n1(Y(tb))}"/>`;
    if (+dr.gt > 0 && +dr.gh > 0) b += rect(wb, wb + +dr.gt, tb, tb + +dr.gh, 'rc-gravel');
    // ชั้นรอง + ฐาน + ผนัง
    if (lean > 0) b += rect(0, B, -lean, 0, 'rc-lean');
    if (sand > 0) b += rect(0, B, -lean - sand, -lean, 'rc-sand');
    b += rect(0, B, 0, tb, 'rc-con') + rect(B1, wb, tb, H, 'rc-con');
    // ระดับดิน: หน้า (zf) · หลัง (Hs, เอียง β)
    b += line(X(u0), Y(zf), X(B1), Y(zf), 'rc-gl') + line(X(wb), Y(Hs), X(u1), Y(zs(u1)), 'rc-gl');
    for (let u = X(u0) + 4; u < X(B1) - 2; u += 9) b += line(u, Y(zf), u - 5, Y(zf) + 5, 'rc-gl2');
    b += txt(X(u0), Y(zf) - 4, 'ดินหน้า', 'rf-t2', 'start') + txt(X(u1), Y(zs(u1)) - 4, 'ดินหลัง', 'rf-t2', 'end');
    if (+c.hw > 0) { const zw = +c.hw; b += line(X(wb), Y(zw), X(u1), Y(zw), 'rc-water') + `<polygon class="rc-water2" points="${n1(X(u1) - 14)},${n1(Y(zw) - 8)} ${n1(X(u1) - 6)},${n1(Y(zw) - 8)} ${n1(X(u1) - 10)},${n1(Y(zw) - 1)}"/>` + txt(X(u1) - 18, Y(zw) - 3, 'น้ำ', 'rf-t2', 'end'); }
    if (+c.q > 0) for (let u = wb + 0.1; u < u1 - 0.05; u += 0.25) b += line(X(u), Y(zs(u)) - 14, X(u), Y(zs(u)) - 2, 'rc-load');
    // เหล็ก: ผนังยืน (ฝั่งดิน) ลงถึงตะแกรงฐาน งอไปทางปลายเท้า · ฐาน (ล่าง) งอขึ้นเต็มความหนา · กันร้าว = จุด
    const dW = (+c.dW || 12) / 1000, dB = (+c.dB || 12) / 1000, dT = (+c.dT || 12) / 1000, uW = wb - cv - dW / 2, zBb = cv + dB / 2;
    b += `<polyline class="rc-lbar" points="${n1(X(cv))},${n1(Y(tb - cv))} ${n1(X(cv))},${n1(Y(zBb))} ${n1(X(B - cv))},${n1(Y(zBb))} ${n1(X(B - cv))},${n1(Y(tb - cv))}"/>`;
    b += `<polyline class="rc-lbar rc-mat2" points="${n1(X(uW))},${n1(Y(H - cv))} ${n1(X(uW))},${n1(Y(zBb + dB))} ${n1(X(Math.max(cv + 0.05, uW - 0.4)))},${n1(Y(zBb + dB))}"/>`;
    const sT = +c.sT || 0.2, rT = Math.max(1.5, dT / 2 * sc);
    for (let z = tb + 0.1; z < H - cv - 0.02; z += sT) b += `<circle class="rc-bar" cx="${n1(X(uW - dW / 2 - dT / 2))}" cy="${n1(Y(z))}" r="${n1(rT)}"/>`;
    for (let u = cv + 0.05; u < B - cv - 0.02; u += sT) b += `<circle class="rc-bar" cx="${n1(X(u))}" cy="${n1(Y(zBb + dB / 2 + dT / 2))}" r="${n1(rT)}"/>`;
    // เหล็กบนส้น (29 พ.ย. 2569): ตรงตลอดฐานใต้ผิวบน + กันร้าวชั้นบนใต้เหล็กบน
    const sH = +c.sH || 0, dH = (+c.dH || 12) / 1000, zHt = tb - cv - dH / 2;
    if (sH > 0) {
      b += line(X(cv), Y(zHt), X(B - cv), Y(zHt), 'rc-lbar rc-mat2');
      for (let u = cv + 0.05; u < B - cv - 0.02; u += sT) b += `<circle class="rc-bar" cx="${n1(X(u))}" cy="${n1(Y(zHt - dH / 2 - dT / 2))}" r="${n1(rT)}"/>`;
    }
    // รูระบายน้ำ
    const pipe = (z, cls) => `<polyline class="${cls}" points="${n1(X(B1) - 4)},${n1(Y(z - 0.02))} ${n1(X(wb) + 2)},${n1(Y(z + 0.01))}"/>`;
    if (+dr.n1 > 0) b += pipe(+dr.z1, 'rc-weep');
    if (dr.z2) b += pipe(+dr.z2, 'rc-weep rc-weep2');
    // ระยะ
    b += dim(X(u0) - 4, Y(0), X(u0) - 4, Y(H), `H ${f2(H)}`) + dim(X(u1) + 18, Y(0), X(u1) + 18, Y(Hs), `Hs ${f2(Hs)}`);
    b += dim(X(0), Y(zLo) + 18, X(B1), Y(zLo) + 18, `B1 ${f2(B1)}`, true) + dim(X(B1), Y(zLo) + 18, X(B), Y(zLo) + 18, `B2 ${f2(B2)}`, true);
    b += dim(X(B1), Y(H) - 8, X(wb), Y(H) - 8, `${f2(tw)}`) + dim(X(B) + 8, Y(0), X(B) + 8, Y(tb), `${f2(tb)}`);
    // ป้ายชี้ (ขวา)
    const xr = X(u1) + 34, lx = xr + 8, labs = [];
    if (+dr.n1 > 0) labs.push([Y(+dr.z1), X(wb), `รู ${dr.mat || 'PVC'} ⌀${dr.dia || '2"'} @${f2(dr.s)}${dr.z2 ? ' 2 แถวสลับ' : ''}`]);
    if (+dr.gt > 0 && +dr.gh > 0) labs.push([Y(tb + dr.gh / 2), X(wb + dr.gt / 2), `${dr.gname || 'หินย่อย'} หนา ${f2(dr.gt)}`]);
    if (lean > 0) labs.push([Y(-lean / 2), X(B), `คอนกรีตหยาบ ${f2(lean * 100)} ซม.`]);
    if (sand > 0) labs.push([Y(-lean - sand / 2), X(B), `ทรายรอง ${f2(sand * 100)} ซม.`]);
    labs.sort((p, q) => p[0] - q[0]);
    let yPrev = -1e9;
    labs.forEach(([y, xa, s]) => { const yt = Math.max(y, yPrev + 13); yPrev = yt; b += `<polyline class="rc-lead" fill="none" points="${n1(xa)},${n1(y)} ${n1(xr)},${n1(yt)} ${n1(lx - 2)},${n1(yt)}"/>` + txt(lx, yt + 3, s, 'rf-t2', 'start'); });
    let yl = Y(zLo) + 46;
    b += txt(W / 2, yl, `ผนัง (ฝั่งดิน) ${bn(c.dW, c.fy)} @${f3(c.sW)} · ฐาน (ล่าง) ${bn(c.dB, c.fy)} @${f3(c.sB)}${sH > 0 ? ` · บนส้น ${bn(c.dH, c.fy)} @${f3(sH)}` : ''} · กันร้าว ${bn(c.dT, c.fy)} @${f3(sT)}`, 'rc-lab'); yl += 16;
    b += txt(W / 2, yl, 'เหล็กยืนผนังลงถึงตะแกรงฐาน งอไปทางปลายเท้า · ตะแกรงฐานงอขึ้นเต็มความหนา', 'rc-lab2'); yl += 16;
    b += txt(W / 2, yl, sH > 0 ? 'เหล็กบนวางตรงตลอดฐาน · จุด = เหล็กกันร้าวตามยาวผนังและฐาน (บน + ล่าง)' : 'จุด = เหล็กกันร้าวตามยาวผนังและฐาน', 'rc-lab2'); yl += 16;
    b += txt(W / 2, 16, `รูปตัดกำแพงกันดิน ${c.mark || ''}`, 'rf-dl') + unitTag(W);
    return svg(W, yl + 8, b, `รูปตัดกำแพงกันดิน ${c.mark || ''}`, ' rc-wide');
  }
  /**
   * กำแพงชีต yut (Earth 2 ธ.ค. 2569): ชิดเขต รูป L / บนเสาเข็ม 2 แถว · u = 0 ที่แนวเขต (ผิวนอกผนัง = ขอบฐาน) ไปทางดิน · z จากท้องฐาน
   * c {yut, H, Hs, tw (ล่าง), t1 (บน), tb, B, hw (จากท้องฐาน), zf, cov ซม., rb {wall:[Ø,@(,ปลาย)], mid, out, horiz, heel, base, temp}, fy, mark, q, dr, sand, lean,
   *    pile {w, name, len, edge, s2, at, dowel:[n,Ø,L]}}
   */
  function retainYutSec(c) {
    const H = +c.H, Hs = +c.Hs, tw = +c.tw, t1 = Math.min(+c.t1 || tw, tw), tb = +c.tb, B = +c.B, zf = +c.zf || tb, dr = c.dr || {}, rb = c.rb || {}, pl = c.pile;
    if (!(H > tb && tw > 0 && B > tw)) return '';
    const sand = +c.sand || 0, lean = +c.lean || 0, ex = 0.5, u0 = -0.9, u1 = B + ex, pd = pl ? Math.min(1.6, Math.max(1.0, +pl.len || 1.2)) : 0, zLo = -sand - lean - pd, zHi = Math.max(H, Hs) + 0.25;
    const W = 500, mL = 60, mR = 190, run = W - mL - mR, sc = Math.min(run / (u1 - u0), 330 / (zHi - zLo)), x0 = mL + (run - (u1 - u0) * sc) / 2, top = 46;
    const X = u => x0 + (u - u0) * sc, Y = z => top + (zHi - z) * sc, cv = (+c.cov || 7.5) / 100, cw = 0.025;   // ผนังหุ้ม 2.5 ซม. (ผิวดิน 7.5 ที่ฐาน)
    const uS = z => t1 + (tw - t1) * (H - z) / (H - tb);   // ผิวผนังด้านดินที่ระดับ z
    const poly = (pts, cls) => `<polygon class="${cls}" points="${pts.map(([u, z]) => n1(X(u)) + ',' + n1(Y(z))).join(' ')}"/>`;
    const pl_ = (pts, cls) => `<polyline class="${cls}" fill="none" points="${pts.map(([u, z]) => n1(X(u)) + ',' + n1(Y(z))).join(' ')}"/>`;
    let b = '';
    // ดินหลัง + หินกรอง · ชั้นรอง · ฐาน · ผนังสอบ
    b += poly([[uS(tb), tb], [u1, tb], [u1, Hs], [uS(Math.min(Hs, H)), Math.min(Hs, H)]], 'rc-soil');
    b += poly([[B, 0], [u1, 0], [u1, tb], [B, tb]], 'rc-soil');
    if (+dr.gt > 0 && +dr.gh > 0) b += poly([[uS(tb), tb], [uS(tb) + +dr.gt, tb], [uS(tb + +dr.gh) + +dr.gt, tb + +dr.gh], [uS(tb + +dr.gh), tb + +dr.gh]], 'rc-gravel');
    if (lean > 0) b += poly([[0, -lean], [B, -lean], [B, 0], [0, 0]], 'rc-lean');
    if (sand > 0) b += poly([[0, -lean - sand], [B, -lean - sand], [B, -lean], [0, -lean]], 'rc-sand');
    b += poly([[0, 0], [B, 0], [B, tb], [tw, tb], [t1, H], [0, H]], 'rc-con');
    // เสาเข็ม 2 แถว (ตัดสั้น)
    if (pl) {
      const zt = -sand - lean, zb = zLo + 0.1;
      [+pl.edge, +pl.edge + +pl.s2].forEach(u => {
        b += `<rect class="rc-pilec" x="${n1(X(u - pl.w / 2))}" y="${n1(Y(zt))}" width="${n1(pl.w * sc)}" height="${n1((zt - zb) * sc)}"/>`;
        b += `<polyline class="rc-brk" points="${n1(X(u - pl.w / 2 - 0.05))},${n1(Y(zb))} ${n1(X(u - 0.04))},${n1(Y(zb) - 5)} ${n1(X(u + 0.04))},${n1(Y(zb) + 5)} ${n1(X(u + pl.w / 2 + 0.05))},${n1(Y(zb))}"/>`;
        if (pl.dowel) { const Ld = +pl.dowel[2], up = tb - cv, dn = Math.max(0.1, Ld - up); b += line(X(u - pl.w / 4), Y(up), X(u - pl.w / 4), Y(-dn), 'rc-lbar rc-dow') + line(X(u + pl.w / 4), Y(up), X(u + pl.w / 4), Y(-dn), 'rc-lbar rc-dow'); }
      });
    }
    // แนวเขต · ดินหน้า · ดินหลัง · น้ำ · น้ำหนักบนดิน
    b += line(X(0), Y(zHi) + 2, X(0), Y(zLo) + 4, 'rc-plim') + txt(X(0) - 4, Y((H + zf) / 2), 'แนวเขต', 'rf-t2', 'end');
    b += line(X(u0), Y(zf), X(0), Y(zf), 'rc-gl') + line(X(uS(Hs)), Y(Hs), X(u1), Y(Hs), 'rc-gl');
    for (let u = X(u0) + 4; u < X(0) - 2; u += 9) b += line(u, Y(zf), u - 5, Y(zf) + 5, 'rc-gl2');
    b += txt(X(u0) + 2, Y(zf) - 4, 'ดินข้างเคียง', 'rf-t2', 'start') + txt(X(u1), Y(Hs) - 4, 'ดินหลัง', 'rf-t2', 'end');
    if (+c.hw > 0) { const zw = +c.hw; b += line(X(uS(zw)), Y(zw), X(u1), Y(zw), 'rc-water') + txt(X(B) - 4, Y(zw) - 3, 'ระดับน้ำ', 'rf-t2', 'end'); }
    if (+c.q > 0) for (let u = uS(Hs) + 0.1; u < u1 - 0.05; u += 0.25) b += line(X(u), Y(Hs) - 14, X(u), Y(Hs) - 2, 'rc-load');
    // เหล็ก: ด้านนอก (ชิดแนวเขต) · ด้านดิน (ตามผิวเอียง) ลงงอที่ตะแกรงล่าง · ฐานบน/ล่าง · จุด = เหล็กนอน/กันร้าว
    const d_ = k => ((rb[k] || [])[0] || 12) / 1000, zBb = cv + d_('base') / 2, zHt = tb - cv - d_('heel') / 2;
    if (rb.base) b += pl_([[cv, tb - cv], [cv, zBb], [B - cv, zBb], [B - cv, tb - cv]], 'rc-lbar');
    if (rb.heel) b += pl_([[cv, zHt], [B - cv, zHt]], 'rc-lbar rc-mat2');
    const inS = z => uS(z) - cw - d_('wall') / 2;
    if (rb.out) b += pl_([[cw + d_('out') / 2, H - cw], [cw + d_('out') / 2, zBb + d_('base')], [Math.min(B - cv, 0.35), zBb + d_('base')]], 'rc-lbar rc-mat2');
    const zCut = rb.wall && rb.wall.length > 2 ? tb + +rb.wall[2] : H - cw;
    if (rb.wall) b += pl_([[inS(Math.min(zCut, H - cw)), Math.min(zCut, H - cw)], [inS(tb), tb], [inS(tb), zBb + d_('base')], [Math.min(B - cv, inS(tb) + 0.4), zBb + d_('base')]], 'rc-lbar');
    if (rb.mid) { const z0 = tb + +rb.mid[2]; b += pl_([[inS(z0) - 0.03, z0], [inS(H - cw) - 0.03, H - cw]], 'rc-lbar rc-mat2'); }
    const dot = (u, z, d) => `<circle class="rc-bar" cx="${n1(X(u))}" cy="${n1(Y(z))}" r="${n1(Math.max(1.5, d / 2 * sc))}"/>`;
    if (rb.horiz) { const s = +rb.horiz[1] || 0.25, d = d_('horiz'); for (let z = tb + 0.1; z < H - cw - 0.02; z += s) b += dot(inS(z) - d_('wall') / 2 - d / 2, z, d); }
    if (rb.temp) { const s = +rb.temp[1] || 0.25, d = d_('temp'); for (let u = cv + 0.05; u < B - cv - 0.02; u += 2 * s) { b += dot(u, zBb + d_('base') / 2 + d / 2, d); if (rb.heel) b += dot(u + s, zHt - d_('heel') / 2 - d / 2, d); } }
    // รูระบายน้ำ (ทะลุผนังออกฝั่งแนวเขต)
    if (+dr.n1 > 0) b += `<polyline class="rc-weep" points="${n1(X(0) - 4)},${n1(Y(+dr.z1 - 0.02))} ${n1(X(uS(+dr.z1)) + 2)},${n1(Y(+dr.z1 + 0.01))}"/>`;
    // ระยะ
    b += dim(X(u0) - 4, Y(0), X(u0) - 4, Y(H), `H ${f2(H)}`) + dim(X(u1) + 18, Y(0), X(u1) + 18, Y(Hs), `Hs ${f2(Hs)}`);
    b += dim(X(0), Y(H) - 8, X(t1), Y(H) - 8, `t1 ${f2(t1)}`) + dim(X(0), Y(tb) - 8, X(tw), Y(tb) - 8, '') + txt(X(tw) + 3, Y(tb) - 10, `tw ${f2(tw)}`, 'rf-dl', 'start');
    b += dim(X(0), Y(zLo) + 16, X(B), Y(zLo) + 16, `B ${f2(B)}`, true) + dim(X(B) + 8, Y(0), X(B) + 8, Y(tb), `${f2(tb)}`);
    if (rb.wall && rb.wall.length > 2) b += dim(X(B) + 30, Y(tb), X(B) + 30, Y(zCut), `ตัด ${f2(rb.wall[2])}`);
    if (pl) b += dim(X(+pl.edge), Y(zLo) + 2, X(+pl.edge + +pl.s2), Y(zLo) + 2, `${f2(pl.s2)}`, true);
    // ป้าย
    const xr = X(u1) + 34, lx = xr + 8, labs = [];
    if (+dr.n1 > 0) labs.push([Y(+dr.z1), X(uS(+dr.z1)), `รู ${dr.mat || 'PVC'} ⌀${dr.dia || '2"'} @${f2(dr.s)}`]);
    if (+dr.gt > 0 && +dr.gh > 0) labs.push([Y(tb + dr.gh / 2), X(uS(tb + dr.gh / 2) + dr.gt / 2), `${dr.gname || 'หินย่อย'} หนา ${f2(dr.gt)}`]);
    if (pl) labs.push([Y(zLo + 0.4), X(+pl.edge + +pl.s2 + pl.w / 2), `${pl.name} ยาว ${f2(pl.len)} @${f2(pl.at)} ตามยาว`]);
    if (pl && pl.dowel) labs.push([Y(-0.25), X(+pl.edge + +pl.s2 + pl.w / 4), `เดือย ${pl.dowel[0]}-${bn(pl.dowel[1], c.fy)} ยาว ${f2(pl.dowel[2])}`]);
    labs.sort((p, q) => p[0] - q[0]);
    let yPrev = -1e9;
    labs.forEach(([y, xa, s]) => { const yt = Math.max(y, yPrev + 13); yPrev = yt; b += `<polyline class="rc-lead" fill="none" points="${n1(xa)},${n1(y)} ${n1(xr)},${n1(yt)} ${n1(lx - 2)},${n1(yt)}"/>` + txt(lx, yt + 3, s, 'rf-t2', 'start'); });
    const nm = { wall: 'ด้านดิน', mid: 'ด้านดินช่วงบน', out: 'ด้านนอก', horiz: 'นอนผนัง', heel: 'บนฐาน', base: 'ล่างฐาน', temp: 'กันร้าวฐาน' };
    const parts = Object.keys(nm).filter(k => rb[k]).map(k => `${nm[k]} ${bn(rb[k][0], c.fy)} @${f3(rb[k][1])}`);
    let yl = Y(zLo) + 46;
    for (let i = 0; i < parts.length; i += 3) { b += txt(W / 2, yl, parts.slice(i, i + 3).join(' · '), 'rc-lab'); yl += 16; }
    b += txt(W / 2, yl, c.yut === 'pile' ? 'เหล็กด้านดินช่วงล่างตัดที่ h/2 + ระยะทาบ ต่อด้วยช่วงบน · เดือยฝังจากตะแกรงบนฐานลงในหัวเข็ม' : 'ผนังชิดแนวเขต ไม่มีปลายเท้า · เหล็กยืนลงถึงตะแกรงฐานแล้วงอ', 'rc-lab2'); yl += 16;
    b += txt(W / 2, yl, 'จุด = เหล็กนอนผนัง / กันร้าวฐานตามยาว (ชุดเดียวตามชีต วางสลับบน-ล่าง)', 'rc-lab2'); yl += 16;
    b += txt(W / 2, 16, `รูปตัดกำแพงกันดิน${c.yut === 'pile' ? 'บนเสาเข็ม' : 'ชิดเขต'} ${c.mark || ''}`, 'rf-dl') + unitTag(W);
    return svg(W, yl + 8, b, `รูปตัดกำแพงกันดิน ${c.mark || ''}`, ' rc-wide');
  }
  /** รูปด้านหน้ากำแพง (ฝั่งไม่มีดิน): ตำแหน่งรูระบายน้ำตลอดความยาว */
  function retainElev(c) {
    const H = +c.H, L = +c.Lw, tb = +c.tb, zf = +c.zf || tb, dr = c.dr || {};
    if (!(L > 0 && H > tb)) return '';
    const W = 520, mL = 40, run = W - 80, sc = Math.min(run / L, 150 / (H + 0.1)), x0 = mL + (run - L * sc) / 2, top = 44;
    const X = u => x0 + u * sc, Y = z => top + (H - z) * sc;
    let b = `<rect class="rc-con" x="${n1(X(0))}" y="${n1(Y(H))}" width="${n1(L * sc)}" height="${n1((H - zf) * sc)}"/>`;
    b += `<rect class="rc-ped" x="${n1(X(0))}" y="${n1(Y(zf))}" width="${n1(L * sc)}" height="${n1((zf) * sc)}"/>`;
    b += line(X(0) - 12, Y(zf), X(L) + 12, Y(zf), 'rc-gl');
    for (let u = X(0) - 10; u < X(L) + 12; u += 9) b += line(u, Y(zf), u - 5, Y(zf) + 5, 'rc-gl2');
    const r = Math.max(2.5, 0.03 * sc), pos = [];
    for (let k = 0; k < (+dr.n1 || 0); k++) pos.push([+dr.off + k * dr.s, +dr.z1]);
    for (let k = 0; k < (+dr.n2 || 0); k++) pos.push([+dr.off + dr.s / 2 + k * dr.s, +dr.z2]);
    pos.forEach(([u, z]) => { b += `<circle class="rc-weeph" cx="${n1(X(u))}" cy="${n1(Y(z))}" r="${n1(r)}"/>`; });
    if (+dr.n1 > 1) b += dim(X(dr.off), Y(dr.z1) + 14, X(dr.off + dr.s), Y(dr.z1) + 14, `@${f2(dr.s)}`, true);
    if (+dr.n1 > 0) b += dim(X(0), Y(dr.z1) + 14, X(dr.off), Y(dr.z1) + 14, `${f2(dr.off)}`, true);
    b += dim(X(0), Y(0) + 18, X(L), Y(0) + 18, `ยาว ${f2(L)}`, true) + dim(X(L) + 14, Y(zf), X(L) + 14, Y(+dr.z1), `${f2(dr.z1 - zf)}`);
    let yl = Y(0) + 46;
    b += txt(W / 2, yl, `รูระบายน้ำ ${dr.n1 + (dr.n2 || 0)} รู · ท่อ ${dr.mat || 'PVC'} ⌀${dr.dia || '2"'} ยาวเท่าผนังหนา${dr.n2 ? ` · แถวบน (+1.00) สลับครึ่งระยะ` : ''}`, 'rc-lab'); yl += 16;
    b += txt(W / 2, yl, 'ส่วนใต้ระดับดินหน้า = เส้นประ', 'rc-lab2'); yl += 16;
    b += txt(W / 2, 16, `รูปด้านหน้ากำแพง ${c.mark || ''}`, 'rf-dl') + unitTag(W);
    return svg(W, yl + 8, b, `รูปด้านหน้ากำแพง ${c.mark || ''}`, ' rc-wide');
  }


  // ------------------------------------------------------------------ พื้น / บันได (M6 ก้อน 7d · Earth 29 พ.ย. 2569)
  // แบบเหล็กพื้น: bent = ดัดคอม้าสลับเส้น (ดัดขึ้นที่ k·ช่วง จากศูนย์คาน ข้ามคานไปอีก k·ช่วงแผ่นข้างเคียง) · top = ตะแกรงล่าง + เหล็กบนแยก (ยาวจากขอบคาน Ln/3 หรือ Ln/4)
  // ขอบไม่ต่อเนื่อง: เหล็กบนงอลงในคาน ½ ความลึกคาน · k = ตามช่วงที่เหล็กเส้นนั้นวิ่ง วัดจากศูนย์คาน
  /** ขอบต่อเนื่องจากประเภทพื้น (หน้าอย่างง่ายไม่มีพื้นข้างเคียงจริง): สองทางกรณี n → ไม่ต่อเนื่อง n−1 ด้าน เรียง ล่าง (y0) ซ้าย (x0) บน (y1) ขวา (x1)
   *  ทางเดียว: 1 ช่วงเดียว · 2 ต่อเนื่องปลายขวา · 3 สองปลาย (ปลาย = ขอบที่เหล็กหลักชน) · ยื่น: ขอบซ้าย (x0) = ที่รองรับ ต่อเนื่องเข้าพื้นด้านใน */
  function slabEdges(type, shortX) {
    const [k, c] = String(type || 'two:1').split(':'), n = +c || 1, e = { x0: false, x1: false, y0: false, y1: false };
    if (k === 'two') { const ord = ['y0', 'x0', 'y1', 'x1']; ord.forEach((q, i) => { e[q] = i >= n - 1; }); return e; }
    if (k === 'cant') { e.x0 = true; return e; }
    const [a, b] = shortX === false ? ['y0', 'y1'] : ['x0', 'x1'];
    if (n >= 2) e[b] = true; if (n >= 3) e[a] = true;
    return e;
  }
  const kTxt = k => Math.abs(k - 0.25) < 1e-9 ? 'L/4' : Math.abs(k - 0.2) < 1e-9 ? 'L/5' : Math.abs(k - 1 / 3) < 1e-6 ? 'L/3' : f2(k) + 'L';
  /**
   * แปลนพื้น · c {Lx, Ly (ม.), kind 'two'|'one'|'cant', shortX (เหล็กหลัก/ช่วงสั้นวิ่งตาม x), cont {x0,x1,y0,y1}, style, k,
   *   dA, sA (ช่วงสั้น/หลัก) dB, sB (ช่วงยาว/กันร้าว) (มม., ม.), fy, mark}
   * เส้นประในแผ่น = ระยะ k·ช่วงจากศูนย์คาน (จุดดัดคอม้า / ปลายเหล็กบนแยก) ที่ขอบซึ่งเหล็กแนวนั้นชน · พื้นข้างเคียง (จาง) = ขอบต่อเนื่อง
   */
  function slabPlan(c) {
    const Lx = +c.Lx, Ly = +c.Ly; if (!(Lx > 0 && Ly > 0)) return '';
    const W = 470, mT = 84, bxs = 200, sc = bxs / Math.max(Lx, Ly), w = Lx * sc, h = Ly * sc, stub = 20;
    const x0 = 100, y0 = mT, X = u => x0 + u * sc, Y = v => y0 + h - v * sc;
    const e = c.cont || {}, k = +c.k || 0.25, cant = c.kind === 'cant', one = c.kind === 'one', mainX = c.shortX !== false, bw = Math.max(5, 0.2 * sc);
    let b = '';
    // พื้น + คานรอบแผ่น (เส้นประ = ขอบคานใต้พื้น) · ขอบต่อเนื่อง = พื้นวิ่งต่อถึงเส้นตัด
    const xl = X(0) - (e.x0 ? stub : bw / 2), xr = X(Lx) + (e.x1 ? stub : cant && mainX ? 0 : bw / 2), yt = Y(Ly) - (e.y1 ? stub : cant && !mainX ? 0 : bw / 2), yb = Y(0) + (e.y0 ? stub : bw / 2);
    b += `<rect class="rc-con rc-planc" x="${n1(xl)}" y="${n1(yt)}" width="${n1(xr - xl)}" height="${n1(yb - yt)}"/>`;
    const bv = u => [-1, 1].map(s => line(X(u) + s * bw / 2, yt, X(u) + s * bw / 2, yb, 'rc-ped')).join('') + line(X(u), yt - 4, X(u), yb + 4, 'rc-ctr'), bh = v => [-1, 1].map(s => line(xl, Y(v) + s * bw / 2, xr, Y(v) + s * bw / 2, 'rc-ped')).join('') + line(xl - 4, Y(v), xr + 4, Y(v), 'rc-ctr');
    b += bv(0) + (cant && mainX ? '' : bv(Lx)) + bh(0) + (cant && !mainX ? '' : bh(Ly));
    if (e.x0) b += brkV(xl, yt - 4, yb + 4); if (e.x1) b += brkV(xr, yt - 4, yb + 4); if (e.y0) b += brkH(xl - 4, xr + 4, yb); if (e.y1) b += brkH(xl - 4, xr + 4, yt);
    // เหล็กตัวแทน 3 เส้นต่อแนว · ขีดสั้นปลายเหล็กบน/จุดดัดที่ k·ช่วง
    const zX = !cant && (c.kind === 'two' || mainX) && c.style, zY = !cant && (c.kind === 'two' || !mainX) && c.style;
    const uE = c.tx ? [c.tx.len[0], Lx - c.tx.len[1]] : [k * Lx, Lx - k * Lx], vE = c.ty ? [c.ty.len[0], Ly - c.ty.len[1]] : [k * Ly, Ly - k * Ly], endT = c.style === 'bent' ? `แนวจุดดัดคอม้า ${kTxt(k)}` : 'ปลายเหล็กบน';
    if (zX) uE.forEach(u => { b += line(X(u), Y(Ly * 0.98), X(u), Y(Ly * 0.02), 'rc-kl'); });
    if (zY) vE.forEach(v => { b += line(X(Lx * 0.02), Y(v), X(Lx * 0.98), Y(v), 'rc-kl'); });
    const rep = len => [0, 1, 2].map(i => len * (0.42 + 0.08 * i)), end = (a, z, y, v) => (v ? line(a, y - 3, a, y + 3, 'rc-mat') + line(z, y - 3, z, y + 3, 'rc-mat') : line(y - 3, a, y + 3, a, 'rc-mat') + line(y - 3, z, y + 3, z, 'rc-mat'));
    rep(Ly).forEach(v => { b += line(X(0), Y(v), X(Lx * (cant && mainX ? 0.98 : 1)), Y(v), 'rc-mat') + end(X(0), X(Lx * (cant && mainX ? 0.98 : 1)), Y(v), 1); });
    rep(Lx).forEach(u => { b += line(X(u), Y(0), X(u), Y(Ly * (cant && !mainX ? 0.98 : 1)), 'rc-mat rc-mat2') + end(Y(0), Y(Ly * (cant && !mainX ? 0.98 : 1)), X(u), 0); });
    const cutA = mainX ? 'ก' : 'ข', cutB = mainX ? 'ข' : 'ก';
    b += cutH(xl - 10, xr + 10, Y(Ly * 0.26), cutA) + cutV(X(Lx * 0.8), yt - 10, yb + 10, cutB);
    // ป้ายชี้
    const two = c.kind === 'two', nA = two ? 'ช่วงสั้น ชั้นล่าง' : cant ? 'เหล็กหลัก อยู่บน' : 'เหล็กหลัก', nB = two ? 'ช่วงยาว' : 'เหล็กกันร้าว';
    const tA = `${bn(c.dA, c.fy)} @${f3(c.sA)}\n${nA}`, tB = `${bn(c.dB, c.fy)} @${f3(c.sB)}\n${nB}`, L = [];
    if (c.style && !cant) L.push(zX ? { x: X(uE[1]), y: Y(Ly * 0.92), s: endT, c: 'rc-lab2' } : { x: X(Lx * 0.96), y: Y(vE[1]), s: endT, c: 'rc-lab2' });
    L.push({ x: X(rep(Lx)[2]), y: Y(Ly * 0.76), s: mainX ? tB : tA }, { x: X(Lx * 0.9), y: Y(rep(Ly)[2]), s: mainX ? tA : tB });
    b += calls(L, xr + 40, 1, yt + 6);
    // ระยะ (ศูนย์คานถึงศูนย์คาน)
    b += dim(X(0), yb + 40, X(Lx), yb + 40, d2(Lx), true, yb) + dim(xl - 40, Y(0), xl - 40, Y(Ly), d2(Ly), false, xl);
    if (zX && c.tx) b += dim(X(0) + bw / 2, yt - 32, X(uE[0]), yt - 32, c.tx.short[0], false, yt) + dim(X(uE[1]), yt - 32, X(Lx) - bw / 2, yt - 32, c.tx.short[1], false, yt);
    else if (zX) b += dim(X(0), yt - 32, X(k * Lx), yt - 32, d2(k * Lx), false, yt);
    b += figName((xl + xr) / 2 + 30, yb + 76, `แปลนพื้น ${c.mark || ''}`, 'ระยะจากศูนย์คานถึงศูนย์คาน · หน่วย ม.');
    return svg(W, yb + 100, b, `แปลนพื้น ${c.mark || ''}`, ' rc-ft rc-pl');
  }
  /**
   * รูปตัดพื้นตามแนวเหล็ก · c {span (ม.), t, cov (ซม.), contA, contB (ปลายซ้าย/ขวาต่อเนื่อง), role 'main'|'temp'|'cant', style, k,
   *   d, s (เหล็กที่ตัดตามยาว) dDot, sDot (เหล็กอีกแนว = จุด), low (เหล็กเส้นนี้อยู่ชั้นล่างสุด), fy, title, name}
   * มาตราส่วนแนวดิ่งขยาย · ศูนย์คานที่ปลาย = ที่รองรับ (คานสั้นตัด) · role cant: ซ้าย = ที่รองรับ เหล็กหลักบนยึดเข้าพื้นด้านใน ยาวเท่าช่วงยื่น ปลายอิสระงอลง
   */
  function slabSec(c) {
    const Ls = +c.span, t = +c.t; if (!(Ls > 0 && t > 0)) return '';
    const W = 620, mL = 76, mR = 50, k = +c.k || 0.25, cant = c.role === 'cant', temp = c.role === 'temp' || (!cant && !c.style);
    const T = !cant && !temp && c.style === 'top' ? c.top : null, tL = T ? T.len : [k * Ls, k * Ls], ext = cant ? Ls : Math.max(...tL) * 1.25, run = W - mL - mR, sx = run / (Ls + (c.contA || cant ? ext : 0) + (c.contB ? ext : 0) + 0.3);
    const X0 = mL + (c.contA || cant ? ext : 0.15) * sx, X = u => X0 + u * sx, tp = 44, y0 = 78, yS = y0 + tp;   // y0 = ผิวบน · yS = ท้องพื้น
    const cv = (+c.cov || 2) / 100, sv = tp / t, Yz = z => yS - z * sv;   // z จากท้องพื้น (ม.)
    const dd = (+c.d || 9) / 1000, dO = (+c.dDot || 9) / 1000, low = c.low !== false;
    const zB = cv + (low ? dd / 2 : dO + dd / 2), zDotB = cv + (low ? dd + dO / 2 : dO / 2), zT = t - cv - dd / 2, zDotT = zT - dd / 2 - dO / 2;
    const hbP = 50, bp = Math.max(18, 0.2 * sx);   // คานตัด (ภาพ): กว้าง 0.20 ลึกภาพ 50 px
    let b = '';
    const xa = c.contA || cant ? X(-ext) : X(0) - bp / 2, xb = c.contB ? X(Ls + ext) : X(Ls) + (cant ? 0 : bp / 2), P = [[xa, y0], [xb, y0]];
    if (!cant) { if (c.contB) P.push([xb, yS], [X(Ls) + bp / 2, yS]); P.push([X(Ls) + bp / 2, yS + hbP], [X(Ls) - bp / 2, yS + hbP], [X(Ls) - bp / 2, yS]); } else P.push([xb, yS]);
    P.push([X(0) + bp / 2, yS], [X(0) + bp / 2, yS + hbP], [X(0) - bp / 2, yS + hbP]); if (c.contA || cant) P.push([X(0) - bp / 2, yS], [xa, yS]);
    b += conc(P, 0.8) + line(X(0), y0 - 8, X(0), yS + hbP + 8, 'rc-ctr') + (cant ? '' : line(X(Ls), y0 - 8, X(Ls), yS + hbP + 8, 'rc-ctr'));
    if (c.contA || cant) b += brkV(xa, y0 - 5, yS + 5); if (c.contB) b += brkV(xb, y0 - 5, yS + 5);
    const pl = (pts, cls = '') => `<polyline class="rc-lbar ${cls}" points="${pts.map(([u, z]) => `${n1(X(u))},${n1(Yz(z))}`).join(' ')}"/>`;
    const hook = -0.5 * hbP / sv, kL = k * Ls, run45 = Math.max(0.04, zT - zB), nm = `${bn(c.d, c.fy)} @${f3(c.s)}`, nD = `${bn(c.dDot, c.fy)} @${f3(c.sDot)}`, yU = y0 - 16, yL = yS + 18;
    const eB = bp / 2 / sx - cv;   // เหล็กล่างเลยศูนย์คานเข้าไปในคาน
    if (cant) {
      b += pl([[-Ls, zT], [Ls - cv, zT], [Ls - cv, zB]]) + callV(X(Ls * 0.35), Yz(zT), yU, `${nm} เหล็กหลัก`);
      b += dim(X(-Ls), y0 - 38, X(0), y0 - 38, `ยึดเข้าพื้นด้านใน ${d2(Ls)}`, false, y0);
    } else if (temp) b += pl([[-eB, zB], [Ls + eB, zB]]) + callV(X(Ls * 0.3), Yz(zB), yL, `${nm} ${c.name || 'เหล็กกันร้าว'}`);
    else {
      b += pl([[-eB, zB], [Ls + eB, zB]]);
      if (c.style === 'bent') {   // เส้นตรง (เว้นเส้น) + เส้นคอม้า
        const end = side => { const s0 = side ? Ls : 0, dir = side ? -1 : 1, cont = side ? c.contB : c.contA; return { pBot: [s0 + dir * kL, zB], pTop: [s0 + dir * Math.max(0.02, kL - run45), zT], tail: cont ? [[s0 - dir * kL, zT]] : [[s0, zT], [s0, hook]] }; }, A = end(0), B = end(1);
        b += pl([...A.tail.slice().reverse(), A.pTop, A.pBot, B.pBot, B.pTop, ...B.tail], 'rc-ex');
        b += callV(X(Ls * 0.3), Yz(zB), yL, `${nm} ดัดคอม้าเส้นเว้นเส้น`);
      } else {
        const top = side => { const s0 = side ? Ls : 0, dir = side ? -1 : 1, cont = side ? c.contB : c.contA, l = tL[side]; return cont ? [[s0 - dir * l, zT], [s0 + dir * l, zT]] : [[s0, hook], [s0, zT], [s0 + dir * l, zT]]; };
        b += pl(top(0), 'rc-ex') + pl(top(1), 'rc-ex') + callV(X(tL[0] * 0.6), Yz(zT), yU, `${nm} เหล็กบน`) + callV(X(Ls * 0.3), Yz(zB), yL, `${nm} เหล็กล่าง`);
      }
      const dm = (a, z, L) => dim(X(a), y0 - 40, X(z), y0 - 40, `${kTxt(k)} = ${d2(L)}`, false, y0);
      if (T) b += dim(X(0) + bp / 2, y0 - 40, X(tL[0]), y0 - 40, T.lab[0], false, y0) + dim(X(Ls - tL[1]), y0 - 40, X(Ls) - bp / 2, y0 - 40, T.lab[1], false, y0);
      else b += dm(0, kL, kL) + dm(Ls - kL, Ls, kL);
    }
    // จุด = เหล็กอีกแนว (ล่าง) + ใต้เหล็กบน (คอม้า/บนแยก/ยื่น)
    const sD = Math.max(+c.sDot || 0.2, 0.05), r = Math.max(1.8, dO / 2 * sv * 0.6), at = [];
    const dots = (a, z0, zz) => { let q = ''; for (let u = a; u <= z0 + 1e-9; u += sD) { q += `<circle class="rc-bar" cx="${n1(X(u))}" cy="${n1(Yz(zz))}" r="${n1(r)}"/>`; at.push([X(u), Yz(zz)]); } return q; };
    if (cant) b += dots(-Ls + 0.05, Ls - 0.05, zDotT);
    else {
      b += dots(0.05, Ls - 0.05, zDotB);
      if (!temp) { b += dots(0.05, tL[0], zDotT) + dots(Ls - tL[1], Ls - 0.05, zDotT); if (c.contA) b += dots(-tL[0], -0.05, zDotT); if (c.contB) b += dots(Ls + 0.05, Ls + tL[1], zDotT); }
    }
    const pick = at.filter(q => Math.abs(q[1] - Yz(cant ? zDotT : zDotB)) < 0.1).reduce((a, q) => (Math.abs(q[0] - X(Ls * 0.2)) < Math.abs(a[0] - X(Ls * 0.2)) ? q : a), at[0]);
    if (pick) b += callV(pick[0], pick[1], cant ? yL : yL + 18, `${nD} ${c.dotName || 'เหล็กอีกแนว'}`);
    if (T) b += dim(X(0) + bp / 2, yS + hbP + 24, X(Ls) - bp / 2, yS + hbP + 24, T.ln, true, yS + hbP);
    const yb = yS + hbP + (T ? 46 : 24);
    b += dim(X(0), yb, X(Ls), yb, d2(Ls), true, yS + hbP) + dim(xa - 18, yS, xa - 18, y0, d2(t), false, xa);
    b += figName(W / 2, yb + 38, c.title || 'รูปตัดพื้น', `ระยะหุ้ม ${f2(cv * 100)} ซม. · หน่วย ม. · ขยายแนวดิ่ง`);
    return svg(W, yb + 62, b, c.title || 'รูปตัดพื้น', ' rc-wide');
  }
  /**
   * รูปตัดบันไดตามยาว · c {L (ราบ), b, h (ลูกนอน/ลูกตั้ง), t (ท้อง), cov (ซม.), d, s (เหล็กหลัก) dT, sT (กันร้าว), k, land (ชานพักบนยาว ม. — 0 = ไม่มี), lt, fy, mark}
   * ที่รองรับ = คานล่าง (ระดับพื้นล่าง) และคานบน · เหล็กหลักล่างตลอด · เหล็กบนสองปลาย k·L งอยึดเข้าคาน ½ ความลึกคาน · มุมหักชานพัก เหล็กล่างวางไขว้
   */
  function stairSec(c) {
    const L = +c.L, bt = +c.b, hr = +c.h, t = +c.t; if (!(L > 0 && bt > 0 && hr > 0 && t > 0)) return '';
    const n = Math.max(1, Math.round(L / bt)), H = n * hr, land = +c.land || 0, k = +c.k || 0.25, cv = (+c.cov || 2) / 100;
    const W = 620, mL = 60, mR = 70, bw = 0.2, hb = 0.4, extL = 0.5, extR = land > 0 ? land : 0.5;
    const sc = Math.min((W - mL - mR) / (L + extL + extR), 270 / (H + hb + 0.2)), padX = (W - mL - mR - (L + extL + extR) * sc) / 2;
    const top = 84, X = u => mL + padX + (u + extL) * sc, Y = z => top + (H + 0.1 - z) * sc;
    const th = Math.atan2(hr, bt), ct = Math.cos(th), off = t / ct;   // ท้องบันไดต่ำกว่าเส้นมุมใน t/cosθ
    let g = '';
    // คอนกรีตผืนเดียว: พื้นล่าง คานล่าง ท้องบันได คานบน พื้นบน/ชานพัก
    const ts = 0.12, lt = +c.lt || ts, zIn = u => u * hr / bt, w2 = bw / 2, Q = [[-extL, 0], [0, 0]];
    for (let i = 0; i < n; i++) Q.push([i * bt, (i + 1) * hr], [(i + 1) * bt, (i + 1) * hr]);
    Q.push([L + extR, H], [L + extR, H - lt], [L + w2, H - lt], [L + w2, H - hb], [L - w2, H - hb], [L - w2, Math.max(H - hb, zIn(L - w2) - off)], [w2, Math.max(-hb, zIn(w2) - off)], [w2, -hb], [-w2, -hb], [-w2, -ts], [-extL, -ts]);
    g += conc(Q.map(([u, z]) => [X(u), Y(z)]), 0.9);
    [[0, 0], [L, H]].forEach(([u, z]) => { g += line(X(u), Y(z) - 8, X(u), Y(z - hb) + 8, 'rc-ctr'); });
    g += brkV(X(-extL), Y(0) - 4, Y(-ts) + 4) + (land > 0 ? '' : brkV(X(L + extR), Y(H) - 4, Y(H - lt) + 4));
    // เหล็ก: แนวขนานท้อง (z ที่ u = เส้นมุมใน − off + ระยะ)
    const dm = (+c.d || 12) / 1000, dT = (+c.dT || 9) / 1000;
    const pB = (u, e) => [u, zIn(u) - off + (cv + dm / 2) / ct + (e || 0)], pT = u => [u, zIn(u) - (cv + dm / 2) / ct];
    const P = q => `${n1(X(q[0]))},${n1(Y(q[1]))}`, hk = hb / 2, b0 = pB(0), b1 = pB(L);
    if (land > 0) {   // มุมหัก: เหล็กล่างบันไดวิ่งตรงต่อขึ้นถึงชั้นบนชานพัก · เหล็กล่างชานพักวิ่งตรงเข้าบันได — ไขว้กัน
      const zl = H - lt + cv + dm / 2, zTop = H - cv - dm / 2, uUp = (zTop + off - (cv + dm / 2) / ct) * bt / hr, uIn = Math.max((zl + cv + dm) * bt / hr, L - 0.6);
      g += `<polyline class="rc-lbar" points="${P([0, b0[1] - hk * 0.5])} ${P(b0)} ${P(pB(uUp))} ${P([Math.min(L + land - cv, uUp + 0.3), zTop])}"/>`;
      g += `<polyline class="rc-lbar" points="${P([L + land - cv, zl])} ${P([uIn, zl])}"/>`;
    } else g += `<polyline class="rc-lbar" points="${P([0, b0[1] - hk * 0.5])} ${P(b0)} ${P(b1)} ${P([L, b1[1] - hk * 0.5])}"/>`;
    // บนสองปลาย: k·L ราบ จากศูนย์คาน · งอลงในคาน ½ ความลึกคาน
    const kL = k * L;
    g += `<polyline class="rc-lbar rc-ex" points="${P([0, -hk])} ${P([0, pT(0)[1]])} ${P(pT(kL))}"/><polyline class="rc-lbar rc-ex" points="${P(pT(L - kL))} ${P([L, pT(L)[1]])} ${P([L, H - hk])}"/>`;
    // กันร้าว (จุด): บนเหล็กหลักล่างตลอด · ใต้เหล็กบนช่วงปลาย — ระยะตามแนวเอียง
    const r = Math.max(1.5, dT / 2 * sc * 1.2), sT = Math.max(+c.sT || 0.2, 0.05) * ct, near = [];
    for (let u = 0.08; u <= L - 0.05; u += sT) { const q = pB(u, (dm / 2 + dT / 2) / ct); near.push(q); g += `<circle class="rc-bar" cx="${n1(X(q[0]))}" cy="${n1(Y(q[1]))}" r="${n1(r)}"/>`; }
    for (const [a, z] of [[0.08, kL], [L - kL, L - 0.05]]) for (let u = a; u <= z + 1e-9; u += sT) { const q = pT(u); g += `<circle class="rc-bar" cx="${n1(X(q[0]))}" cy="${n1(Y(q[1] - (dm / 2 + dT / 2) / ct))}" r="${n1(r)}"/>`; }
    // เหล็กขั้นบันได (ชีต Stair1): ดัดตามลูกตั้ง/ลูกนอน ห่างผิวเท่าระยะหุ้ม · มุมจมูกทุกขั้น 1 เส้น (จุด)
    const sdd = +c.sd || 0, ndd = +c.nd || 0, A = [], o2 = (sdd || ndd) / 1000;
    if (sdd > 0) {
      const sp = [[cv, -0.06]];
      for (let i = 0; i < n; i++) sp.push([i * bt + cv, (i + 1) * hr - cv], [(i + 1) * bt + cv, (i + 1) * hr - cv]);
      sp[sp.length - 1] = [Math.min(L + 0.12, L + extR - cv), H - cv];
      g += `<polyline class="rc-lbar rc-stp" points="${sp.map(P).join(' ')}"/>`;
    }
    if (ndd > 0) { const rn = Math.max(1.6, ndd / 2000 * sc * 1.2); for (let i = 0; i < n; i++) g += `<circle class="rc-bar rc-stpd" cx="${n1(X(i * bt + cv + o2))}" cy="${n1(Y((i + 1) * hr - cv - o2))}" r="${n1(rn)}"/>`; }
    // ป้ายชี้: เหนือบันได (ซ้ายบน) = เหล็กขั้น เหล็กบน · ใต้บันได (ขวาล่าง) = เหล็กหลัก กันร้าว ความหนา
    const i1 = Math.min(n - 1, Math.max(1, Math.round(n * 0.55))), i2 = Math.min(n - 1, Math.max(0, Math.round(n * 0.4)));
    if (ndd > 0) A.push({ x: X(i1 * bt + cv + o2), y: Y((i1 + 1) * hr - cv - o2), s: `${tn(ndd)} มุมจมูกทุกขั้น` });
    if (sdd > 0) A.push({ x: X((i2 + 0.35) * bt), y: Y((i2 + 1) * hr - cv), s: `${tn(sdd)} @${f3(c.ss || 0.2)} เหล็กตามขั้น` });
    A.push({ x: X(kL * 0.72), y: Y(pT(kL * 0.72)[1]), s: `${bn(c.d, c.fy)} @${f3(c.s)} เหล็กบนสองปลาย` });
    const xL = Math.max(mL + 150, X(Math.max(0, i2 * bt)) - 40); g += calls(A.map((q, i) => Object.assign(q, { at: top + 12 + i * 20 })), xL, -1);
    const u1 = L * 0.62, nd = near.reduce((a, q) => (Math.abs(q[0] - L * 0.5) < Math.abs(a[0] - L * 0.5) ? q : a), near[0] || pB(L / 2)), yLo = Y(zIn(L * 0.42) - off) + 14;
    g += calls([{ x: X(u1), y: Y(pB(u1)[1]), s: `${bn(c.d, c.fy)} @${f3(c.s)} เหล็กหลัก`, at: yLo }, { x: X(nd[0]), y: Y(nd[1]), s: `${bn(c.dT, c.fy)} @${f3(c.sT)} เหล็กกันร้าว`, at: yLo + 18 }], X(L * 0.66), 1);
    const mU = L * 0.3, qa = [mU, zIn(mU)], qb = [mU + Math.sin(th) * t, zIn(mU) - Math.cos(th) * t], xq = X(qb[0]) + Math.sin(th) * 20, yq = Y(qb[1]) + Math.cos(th) * 20;
    g += line(X(qa[0]), Y(qa[1]), X(qb[0]), Y(qb[1]), 'rf-dim') + arrow(X(qb[0]), Y(qb[1]), xq, yq) + arrow(X(qa[0]), Y(qa[1]), X(qb[0]), Y(qb[1])) + line(X(qb[0]), Y(qb[1]), xq, yq, 'rf-dim') + txt(xq + 4, yq + 6, d2(t), 'rf-dl', 'start');
    // ระยะ
    const yb = Y(-hb) + 26, xD = X(L + extR) + 24;
    g += dim(X(0), yb, X(L), yb, `${n} × ${d2(bt)} = ${d2(L)}`, true, Y(-hb)) + dim(xD, Y(0), xD, Y(H), `${n} × ${f3(hr)} = ${d2(H)}`, false, X(L + extR) + 6);
    g += dim(X(L - kL), Y(H) - 22, X(L), Y(H) - 22, `${kTxt(k)} = ${d2(kL)}`, false, Y(H)) + dim(X(0), yb - 0.1 + 26, X(kL), yb - 0.1 + 26, `${kTxt(k)} = ${d2(kL)}`, true, yb + 4);
    if (land > 0) g += dim(X(L), Y(H) - 22, X(L + land), Y(H) - 22, d2(land), false, Y(H));
    g += figName(W / 2, yb + 66, `รูปตัดบันได ${c.mark || ''}`, `ระยะหุ้ม ${f2(cv * 100)} ซม. · หน่วย ม.`);
    return svg(W, yb + 90, g, `รูปตัดบันได ${c.mark || ''}`, ' rc-wide');
  }
  /** รูปตัดขวางบันได (ช่วงปลาย ที่มีเหล็กบน) · c {Wd (กว้าง ม. — ไม่รู้ = 1.00 ต่อ 1 ม.), t, cov, d, s, dT, sT, fy, mark} */
  function stairCross(c) {
    const Wd = +c.Wd > 0 ? +c.Wd : 1, t = +c.t; if (!(t > 0)) return '';
    const W = 470, mL = 60, run = 230, sx = run / Wd, tp = Math.max(46, Math.min(80, t * sx)), y0 = 20, sv = tp / t, cv = (+c.cov || 2) / 100;
    const X = u => mL + u * sx, Yz = z => y0 + tp - z * sv, dm = (+c.d || 12) / 1000, dT = (+c.dT || 9) / 1000;
    let g = conc(box(X(0), y0, run, tp));
    const zB = cv + dm / 2, zTB = cv + dm + dT / 2, zT = t - cv - dm / 2, zTT = t - cv - dm - dT / 2, r = Math.max(2.2, dm / 2 * Math.min(sx, sv));
    const nb = Math.floor((Wd - 2 * cv) / (+c.s || 0.15) + 1e-9) + 1, pu = i => cv + (nb > 1 ? i * (Wd - 2 * cv) / (nb - 1) : (Wd - 2 * cv) / 2);
    g += line(X(cv), Yz(zTB), X(Wd - cv), Yz(zTB), 'rc-lbar') + line(X(cv), Yz(zTT), X(Wd - cv), Yz(zTT), 'rc-lbar');
    for (let i = 0; i < nb; i++) { const u = pu(i); g += `<circle class="rc-bar" cx="${n1(X(u))}" cy="${n1(Yz(zB))}" r="${n1(r)}"/><circle class="rc-bar rc-sp" cx="${n1(X(u))}" cy="${n1(Yz(zT))}" r="${n1(r)}"/>`; }
    g += calls([{ x: X(pu(nb - 1)) + r * 0.6, y: Yz(zT), s: `${nb}-${bn(c.d, c.fy)} @${f3(c.s)} เหล็กบน` }, { x: X(Wd * 0.94), y: Yz(zTT), more: [[X(Wd * 0.94), Yz(zTB)]], at: y0 + tp / 2, s: `${bn(c.dT, c.fy)} @${f3(c.sT)} กันร้าว` }, { x: X(pu(nb - 1)) + r * 0.6, y: Yz(zB), s: `${nb}-${bn(c.d, c.fy)} @${f3(c.s)} เหล็กหลัก` }], X(Wd) + 30, 1, y0);
    g += dim(X(0), y0 + tp + 22, X(Wd), y0 + tp + 22, d2(Wd), true, y0 + tp) + dim(X(0) - 18, y0 + tp, X(0) - 18, y0, d2(t), false, X(0));
    g += figName(X(Wd / 2) + 20, y0 + tp + 58, `รูปตัดขวางบันได ${c.mark || ''}`, `ช่วงปลายที่มีเหล็กบน${+c.Wd > 0 ? '' : ' · ต่อความกว้าง 1.00 ม.'} · หน่วย ม.${Math.abs(sx - sv) > 1 ? ' · ขยายแนวดิ่ง' : ''}`);
    return svg(W, y0 + tp + 82, g, `รูปตัดขวางบันได ${c.mark || ''}`, ' rc-ft rc-pl');
  }

  root.RcFig = { column, beamSec, beamElev, colPM, footPlan, footSec, pilePlan, pileSec, pcPoly, pcRingLen, PILE_EMBED, groundPlan, groundSec, GS_TOP, strapPlan, strapElev, retainSec, retainElev, retainYutSec, slabEdges, slabPlan, slabSec, stairSec, stairCross };
})(typeof self !== 'undefined' ? self : this);

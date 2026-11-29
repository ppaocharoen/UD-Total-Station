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
  /** เส้นบอกระยะ: ป้ายไม่ทับเส้น — แนวนอนอยู่เหนือเส้น · แนวตั้งอยู่ซ้ายเส้น (หมุน) · below = ป้ายใต้เส้นแนวนอน */
  function dim(x1, y1, x2, y2, label, below) {
    const L = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / L, ny = (x2 - x1) / L, k = 4, v = Math.abs(x2 - x1) < 1e-6;
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const t = v ? txt(mx - 5, my, label, 'rf-dl', 'middle', ` transform="rotate(-90 ${n1(mx - 5)} ${n1(my)})"`)
      : txt(mx, below ? my + 12 : my - 4, label, 'rf-dl');
    return line(x1, y1, x2, y2, 'rf-dim') + line(x1 - nx * k, y1 - ny * k, x1 + nx * k, y1 + ny * k, 'rf-dim') + line(x2 - nx * k, y2 - ny * k, x2 + nx * k, y2 + ny * k, 'rf-dim') + t;
  }
  const svg = (w, h, body, title, cls = '') => `<svg class="rfig rcfig${cls}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>`;

  /**
   * หน้าตัดเสา · c {Bx, By (ซม.), cov (ซม.), dMain, dTie (มม.), ties (RcWsd.tieLayout), main (ป้ายเหล็กยืน), tie (ป้ายปลอก), mark}
   * แกน: x ตาม Bx (แนวนอน) · y ตาม By (แนวตั้ง)
   */
  function column(c) {
    const Bx = +c.Bx, By = +c.By, t = c.ties;
    if (!(Bx > 0 && By > 0) || !t) return '';
    const W = 330, mL = 46, mT = 26, box = 190, sc = box / Math.max(Bx, By), w = Bx * sc, h = By * sc;
    const x0 = mL + (box - w) / 2, y0 = mT + (box - h) / 2;
    const X = u => x0 + u * sc, Y = v => y0 + h - v * sc;   // y ขึ้นบน
    const dt = Math.max(1.4, (+c.dTie || 6) / 10 * sc * 0.6), rb = Math.max(2.2, (+c.dMain || 12) / 20 * sc);
    let b = `<rect class="rc-con" x="${n1(x0)}" y="${n1(y0)}" width="${n1(w)}" height="${n1(h)}"/>`;
    // ปลอก (วงในวาดเส้นประเล็กน้อยเพื่อแยกจากวงนอก) + ขอ 135° ที่มุมบนซ้ายของแต่ละวง
    t.hoops.forEach((q, i) => {
      const xa = X(q.x1), xb = X(q.x2), ya = Y(q.y2), yb = Y(q.y1), r = Math.min(rb + dt, 6);
      b += `<rect class="rc-tie${i ? ' rc-tie2' : ''}" style="stroke-width:${n1(dt)}" x="${n1(xa)}" y="${n1(ya)}" width="${n1(xb - xa)}" height="${n1(yb - ya)}" rx="${n1(r)}"/>`;
      const hk = Math.max(7, 6 * (+c.dTie || 6) / 10 * sc), hx = xa + r * 0.6, hy = ya + r * 0.6;
      b += line(hx, hy, hx + hk * 0.72, hy + hk * 0.72, 'rc-hook') + line(hx + r * 0.5, hy - r * 0.2, hx + r * 0.5 + hk * 0.72, hy - r * 0.2 + hk * 0.72, 'rc-hook');
    });
    t.bars.forEach(p => { b += `<circle class="rc-bar${p.sup ? '' : ' rc-free'}${!t.ok && !p.sup ? ' rc-bad' : ''}" cx="${n1(X(p.x))}" cy="${n1(Y(p.y))}" r="${n1(rb)}"/>`; });
    // ระยะหุ้ม (ถึงผิวปลอก) ด้านล่าง
    const cv = +c.cov || 0;
    if (cv > 0) b += line(x0 + w - 3, Y(0), x0 + w - 3, Y(cv), 'rc-cov') + line(x0 + w - 3, Y(cv / 2), x0 + w + 6, Y(cv / 2), 'rc-lead') + txt(x0 + w + 8, Y(cv / 2) + 3, `หุ้ม ${f2(cv)} ซม.`, 'rf-t2', 'start');
    b += dim(x0, y0 + h + 10, x0 + w, y0 + h + 10, `Bx ${f2(Bx / 100)}`, true) + dim(x0 - 10, y0 + h, x0 - 10, y0, `By ${f2(By / 100)}`);
    // ป้าย
    const yl = mT + box + 40;
    b += txt(W / 2, yl, c.main || '', 'rc-lab') + txt(W / 2, yl + 16, c.tie || '', 'rc-lab2');
    if (c.mark) b += txt(W / 2, 16, c.mark, 'rf-dl');
    b += unitTag(W);
    return svg(W, yl + 24, b, `หน้าตัดเสา ${c.mark || ''} ${c.main || ''}`);
  }


  /** ป้ายหน่วยมุมขวาบน (ตกลงกับ Earth 29 พ.ย. 2569: หน่วยหลัก ม. — หน่วยอื่นเขียนกำกับทุกจุด) */
  const unitTag = W => txt(W - 4, 12, 'หน่วย: ม.', 'rf-t2', 'end');
  const bn = (d, fy) => (typeof RcWsd !== 'undefined' ? RcWsd.barName(d, fy) : 'DB ' + d);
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
    const W = 250, mL = 30, mT = 30, boxH = 200, sc = Math.min((W - mL - 80) / bcm, boxH / hcm), w = bcm * sc, h = hcm * sc;
    const x0 = mL + (W - mL - 80 - w) / 2, y0 = mT;
    const X = u => x0 + u * sc, Yt = v => y0 + v * sc;   // v = ระยะจากผิวบน (ซม.)
    const cov = +c.cov || 2.5, ds = (+c.stirD || 6) / 10, dt = Math.max(1.3, ds * sc * 0.6);
    let b = `<rect class="rc-con" x="${n1(x0)}" y="${n1(y0)}" width="${n1(w)}" height="${n1(h)}"/>`;
    const o0 = cov + ds / 2, r0 = Math.min(5, 1.2 * sc);
    const hoop = (ua, ub, k) => `<rect class="rc-tie${k ? ' rc-tie2' : ''}" style="stroke-width:${n1(dt)}" x="${n1(X(ua))}" y="${n1(Yt(o0))}" width="${n1((ub - ua) * sc)}" height="${n1((hcm - 2 * o0) * sc)}" rx="${n1(r0)}"/>`;
    if (+c.sets > 1) { const a = bcm - 2 * o0; b += hoop(o0, o0 + a * 0.62, 0) + hoop(bcm - o0 - a * 0.62, bcm - o0, 1); }
    else b += hoop(o0, bcm - o0, 0);
    const hx = X(o0) + r0 * 0.6, hy = Yt(o0) + r0 * 0.6, hk = 8;
    b += line(hx, hy, hx + hk * 0.72, hy + hk * 0.72, 'rc-hook') + line(hx + r0 * 0.5, hy - r0 * 0.2, hx + r0 * 0.5 + hk * 0.72, hy - r0 * 0.2 + hk * 0.72, 'rc-hook');
    // ชั้นเหล็ก: ชั้น 1 ชิดปลอก · ชั้นถัดไปห่าง D + 2.5 ซม.
    const face = (layers, top) => {
      let off = cov + ds;
      (layers || []).forEach((ly, i) => {
        const m = ly.main || { n: 0, d: 0 }, sp = ly.sp || { n: 0, d: 0 }, n = (m.n || 0) + (sp.n || 0);
        if (!n) return;
        const D = Math.max(m.n ? m.d : 0, sp.n ? sp.d : 0) / 10, yc = off + D / 2, y = top ? Yt(yc) : Yt(hcm - yc);
        const kinds = slots(m.n || 0, sp.n || 0), xa = cov + ds + D / 2, xb = bcm - xa;
        kinds.forEach((k, j) => {
          const dd = (k === 'main' ? m.d : sp.d) / 10, u = n === 1 ? bcm / 2 : xa + (xb - xa) * j / (n - 1);
          b += `<circle class="rc-bar${k === 'sp' ? ' rc-sp' : ''}" cx="${n1(X(u))}" cy="${n1(y)}" r="${n1(Math.max(2, dd / 2 * sc))}"/>`;
        });
        off += D + 2.5;
      });
    };
    face(c.tens, !!c.tensTop); face(c.comp, !c.tensTop);
    if (c.side && +c.side[0] > 0) {   // เหล็กข้าง: ครึ่งหนึ่งต่อด้าน แบ่งระยะระหว่างชั้นบน–ล่าง
      const k = Math.max(1, Math.round(+c.side[0] / 2)), dd = +c.side[1] / 10, u = cov + ds + dd / 2;
      for (let i = 1; i <= k; i++) { const v = (cov + ds) + (hcm - 2 * (cov + ds)) * i / (k + 1); [u, bcm - u].forEach(q => { b += `<circle class="rc-bar rc-side" cx="${n1(X(q))}" cy="${n1(Yt(v))}" r="${n1(Math.max(1.8, dd / 2 * sc))}"/>`; }); }
    }
    b += dim(x0, y0 + h + 10, x0 + w, y0 + h + 10, f2(+c.b), true) + dim(x0 - 10, y0 + h, x0 - 10, y0, f2(+c.h));
    b += line(x0 + w - 3, y0 + h, x0 + w - 3, Yt(hcm - cov), 'rc-cov') + line(x0 + w - 3, y0 + h - cov * sc / 2, x0 + w + 6, y0 + h - cov * sc / 2, 'rc-lead') + txt(x0 + w + 8, y0 + h - cov * sc / 2 + 3, `หุ้ม ${f2(cov)} ซม.`, 'rf-t2', 'start');
    let yl = y0 + h + 40;
    if (c.title) b += txt(W / 2, 16, c.title, 'rf-dl');
    (c.lab || []).forEach((t, i) => { b += txt(W / 2, yl + i * 14, t, i ? 'rc-lab2' : 'rc-lab'); });
    yl += (c.lab || []).length * 14;
    b += unitTag(W);
    return svg(W, yl + 4, b, `หน้าตัดคาน ${c.title || ''}`, ' rc-sec');
  }

  /**
   * รูปตัดตามยาวคาน (กติกาเดียวกับถอดปริมาณ lib/rebartk.js): บน/ล่างตลอด · เสริมบน L/3 จากศูนย์ฐานรองรับแต่ละปลาย (ยื่น = 2L/3 จากฐาน)
   * · เสริมล่าง 0.75L กลางช่วง · ปลอก ช่วงปลาย L/4 แต่ละข้าง @s1 · ช่วงกลาง L/2 @s2 · ปลายที่ไม่มีคานต่อ งอบนลง/ล่างขึ้นถึงกลางความลึก
   * c {L, h (ม.), cov (ซม.), type 1–4, rb (รูปแบบ .bm.json), fy, mark}
   */
  function beamElev(c) {
    const L = +c.L, hm = +c.h, rb = c.rb || {}, type = +c.type || 1, fy = c.fy;
    if (!(L > 0 && hm > 0) || !rb.top || !rb.bot) return '';
    const W = 600, mL = 44, mR = 44, run = W - mL - mR, sx = run / L, hp = Math.max(84, Math.min(120, hm * sx));
    const y0 = 92, X = u => mL + u * sx, ct = 9;
    const yT = y0 + ct, yB = y0 + hp - ct, yM = y0 + hp / 2;
    const contL = type === 2 || type === 3 || type === 4, contR = type === 3, freeL = !contL, freeR = !contR;
    let b = '';
    const colW = 12, post = u => `<rect class="rc-post" x="${n1(X(u) - colW / 2)}" y="${n1(y0 - 10)}" width="${colW}" height="${n1(hp + 20)}"/>`;
    if (contL) b += `<rect class="rc-con rc-cont" x="${n1(X(0) - 34)}" y="${n1(y0)}" width="34" height="${n1(hp)}"/>`;
    if (contR) b += `<rect class="rc-con rc-cont" x="${n1(X(L))}" y="${n1(y0)}" width="34" height="${n1(hp)}"/>`;
    b += `<rect class="rc-con" x="${n1(X(0))}" y="${n1(y0)}" width="${n1(run)}" height="${n1(hp)}"/>`;
    b += post(0); if (type !== 4) b += post(L);
    // ปลอก: ช่วงปลาย ¼ ช่วงแต่ละข้าง @s1 · ช่วงกลาง ½ ช่วง @s2 (= ถอดปริมาณ)
    const st = rb.stirrup || [6, 0.15, 0.15], s1 = +st[1] || 0.15, s2 = +st[2] || s1, de = +rb.double_end || 0, dbl = !!rb.double_stirrup;
    const tick = (u, k) => line(X(u), yT - 3, X(u), yB + 3, k ? 'rc-stir rc-stir2' : 'rc-stir');
    const zone = (a, z, s, k) => { const n = Math.max(1, Math.round((z - a) / s)), stp = (z - a) / n; let t = ''; for (let i = 0; i <= n; i++) t += tick(a + i * stp, k); return t; };
    const q = L / 4, e0 = Math.min(0.05, L / 40), dE = dbl || de > 0;
    b += zone(e0, q, s1, dE) + zone(q + s2, L - q - s2, s2, dbl) + zone(L - q, L - e0, s1, dE);
    // เหล็กตลอด + งอปลาย (ปลายที่ไม่มีคานต่อ)
    const bar = (pts, k) => `<polyline class="rc-lbar ${k}" points="${pts.map(([u, v]) => `${n1(u)},${n1(v)}`).join(' ')}"/>`;
    const xa = X(0) + 5, xb = X(L) - 5, xl = X(0) - 30, xr = X(L) + 30;
    b += bar([...(freeL ? [[xa, yM - 2]] : []), [freeL ? xa : xl, yT], [freeR ? xb : xr, yT], ...(freeR ? [[xb, yM - 2]] : [])], 'rc-top');
    b += bar([...(freeL ? [[xa + 4, yM + 2]] : []), [freeL ? xa + 4 : xl, yB], [freeR ? xb - 4 : xr, yB], ...(freeR ? [[xb - 4, yM + 2]] : [])], 'rc-bot');
    // ป้ายอยู่นอกคาน มีเส้นชี้
    const lead = (u, v1, v2, t, a = 'start') => line(u, v1, u, v2, 'rc-lead') + txt(u + (a === 'start' ? 3 : a === 'end' ? -3 : 0), v2 + (v2 < v1 ? -3 : 11), t, 'rc-lab2', a);
    let top = '', bot = '';
    top += lead(X(L * 0.5), yT, y0 - 12, `บน ${rb.top[0]}-${bn(rb.top[1], fy)} ตลอด`, 'middle');
    bot += lead(X(L * 0.5), yB, y0 + hp + 12, `ล่าง ${rb.bot[0]}-${bn(rb.bot[1], fy)} ตลอด`, 'middle');
    if (rb.extra_top && +rb.extra_top[0]) {
      const e = rb.extra_top, yE = yT + 5, segs = type === 4 ? [[0, 2 * L / 3]] : [[0, L / 3], [L - L / 3, L]];
      segs.forEach(([a, z]) => { b += line(X(a) + (a === 0 && freeL ? 5 : 0), yE, X(z) - (z === L && freeR ? 5 : 0), yE, 'rc-lbar rc-ex'); });
      top += lead(X(segs[0][1] * 0.3), yE, y0 - 30, `เสริมบน ${e[0]}-${bn(e[1], fy)}`);
      top += dim(X(segs[0][0]), y0 - 52, X(segs[0][1]), y0 - 52, `${type === 4 ? '2L/3' : 'L/3'} = ${f2(segs[0][1] - segs[0][0])}`, 0);
      if (segs[1]) top += dim(X(segs[1][0]), y0 - 52, X(segs[1][1]), y0 - 52, `L/3 = ${f2(L / 3)}`, 0);
    }
    let yy = y0 + hp + 30;
    if (rb.extra_bot && +rb.extra_bot[0]) {
      const e = rb.extra_bot, yE = yB - 5, a = 0.125 * L, z = 0.875 * L;
      b += line(X(a), yE, X(z), yE, 'rc-lbar rc-ex');
      bot += lead(X(L * 0.3), yE, y0 + hp + 28, `เสริมล่าง ${e[0]}-${bn(e[1], fy)}`);
      yy = y0 + hp + 58; bot += dim(X(a), yy, X(z), yy, `0.75L = ${f2(0.75 * L)}`, 0);
    }
    if (rb.side && +rb.side[0]) b += txt(X(L * 0.82), yM + 4, `ข้าง ${rb.side[0]}-${tn(rb.side[1])}`, 'rc-lab2');
    // ระยะปลอก + ช่วง
    const yS = yy + 26, sn = tn(st[0]);
    bot += dim(X(0), yS, X(q), yS, `@${f2(s1)}${dE ? ' คู่' : ''}`, 0) + dim(X(q), yS, X(L - q), yS, `ปลอก ${sn} @${f2(s2)}${dbl ? ' คู่' : ''}`, 0) + dim(X(L - q), yS, X(L), yS, `@${f2(s1)}${dE ? ' คู่' : ''}`, 0);
    bot += txt(X(q / 2), yS + 15, `L/4 = ${f2(q)}`, 'rf-t2') + txt(X(L - q / 2), yS + 15, `L/4 = ${f2(q)}`, 'rf-t2');
    if (de > 0 && !dbl) bot += txt(X(L / 2), yS + 15, `ปลอกคู่ ${f2(de)} จากศูนย์เสา`, 'rf-t2');
    const yLd = yS + 36; bot += dim(X(0), yLd, X(L), yLd, `L = ${f2(L)}`, 0);
    // ตำแหน่งรูปตัด ก (ที่ฐานรองรับ) · ข (กลางช่วง)
    const cut = (u, t) => line(X(u), y0 - 4, X(u), y0 + hp + 4, 'rc-cut') + txt(X(u) + 3, y0 - 5, t, 'rf-dl', 'start') + txt(X(u) + 3, y0 + hp + 13, t, 'rf-dl', 'start');
    b += cut(L * 0.2, 'ก') + (type === 4 ? '' : cut(L * 0.7, 'ข'));
    b += top + bot;
    let yN = yLd + 22;
    if (freeL || freeR) { b += txt(W / 2, yN, 'ปลายที่ไม่มีคานต่อ: เหล็กบนงอลง เหล็กล่างงอขึ้น ชนกันกลางความลึก', 'rf-t2'); yN += 14; }
    b += txt(W / 2, yN, 'มาตราส่วนแนวดิ่งขยาย', 'rf-t2');
    if (c.mark) b += txt(mL - 30, 16, `รูปตัดตามยาว ${c.mark}`, 'rf-dl', 'start');
    b += unitTag(W);
    return svg(W, yN + 8, b, `รูปตัดตามยาวคาน ${c.mark || ''}`, ' rc-wide');
  }

  root.RcFig = { column, beamSec, beamElev };
})(typeof self !== 'undefined' ? self : this);

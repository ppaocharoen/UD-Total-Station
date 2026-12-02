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
    const W = 330, mL = 50, mT = 46, box = 190, sc = box / Math.max(Bx, By), w = Bx * sc, h = By * sc;
    const x0 = mL + (box - w) / 2, y0 = mT + (box - h) / 2, X = u => x0 + u * sc, Y = v => y0 + h - v * sc;
    const cv = (+c.cov || 7.5) / 100, nL = +c.nL || nBars(By, +c.sL), nS = +c.nS || nBars(Bx, +c.sS);
    let b = `<rect class="rc-con" x="${n1(x0)}" y="${n1(y0)}" width="${n1(w)}" height="${n1(h)}"/>`;
    const pos = (len, n) => Array.from({ length: n }, (_, i) => cv + (n > 1 ? i * (len - 2 * cv) / (n - 1) : (len - 2 * cv) / 2));
    pos(By, nL).forEach(v => { b += line(X(cv), Y(v), X(Bx - cv), Y(v), 'rc-mat'); });
    pos(Bx, nS).forEach(u => { b += line(X(u), Y(cv), X(u), Y(By - cv), 'rc-mat rc-mat2'); });
    const rn = +c.rn || 0, ri = cv + 0.025;   // เหล็กรัดรอบ: วงในขอที่งอขึ้น (เส้นประส้ม)
    if (rn > 0) b += `<rect class="rc-ring" x="${n1(X(ri))}" y="${n1(Y(By - ri))}" width="${n1((Bx - 2 * ri) * sc)}" height="${n1((By - 2 * ri) * sc)}"/>`;
    const bx = +c.bx || 0, by = +c.by || 0;
    if (bx > 0 && by > 0) b += `<rect class="rc-ped" x="${n1(X((Bx - bx) / 2))}" y="${n1(Y((By + by) / 2))}" width="${n1(bx * sc)}" height="${n1(by * sc)}"/>`;
    // เส้นตัด
    const ym = Y(By / 2), xm = X(Bx / 2);
    b += line(x0 - 14, ym, x0 + w + 14, ym, 'rc-cut') + txt(x0 - 18, ym + 4, 'ก', 'rf-dl', 'end') + txt(x0 + w + 18, ym + 4, 'ก', 'rf-dl', 'start');
    b += line(xm, y0 - 12, xm, y0 + h + 12, 'rc-cut') + txt(xm, y0 - 15, 'ข', 'rf-dl') + txt(xm, y0 + h + 24, 'ข', 'rf-dl');
    b += dim(x0, y0 + h + 34, x0 + w, y0 + h + 34, `Bx ${f2(Bx)}`, true) + dim(x0 - 28, y0 + h, x0 - 28, y0, `By ${f2(By)}`);
    const yl = mT + box + 66;
    b += txt(W / 2, yl, `แนว x (ล่าง) ${nL}-${bn(c.dL, c.fy)} @${f3(c.sL)}`, 'rc-lab') + txt(W / 2, yl + 16, `แนว y (บน) ${nS}-${bn(c.dS, c.fy)} @${f3(c.sS)}`, 'rc-lab');
    let yx = yl + 32;
    if (bx > 0) { b += txt(W / 2, yx, `ตอม่อ ${f2(bx)} × ${f2(by)} (เส้นประ)`, 'rc-lab2'); yx += 16; }
    if (rn > 0) { b += txt(W / 2, yx, `เหล็กรัดรอบ ${rn} วง ${tn(c.rd)} (เส้นประส้ม)`, 'rc-lab2'); yx += 16; }
    b += txt(W / 2, 16, `แปลนฐาน ${c.mark || ''}`, 'rf-dl') + unitTag(W);
    return svg(W, yx + 10, b, `แปลนฐาน ${c.mark || ''}`);
  }
  /**
   * รูปตัดฐานแผ่ · c เหมือน footPlan + {dir 'x' (ก-ก) | 'y' (ข-ข), t, Df (ม.), cov (ซม.), dD, nD (เหล็กเดือยตอม่อ), sand, lean (ม.)}
   * เหล็กตะแกรงงอขึ้นเต็มความหนา (ถึงระยะหุ้มบน) ทั้งสองปลาย = กติกาเดียวกับ BOQ · ใต้ฐาน: คอนกรีตหยาบ แล้วทรายรอง
   */
  function footSec(c) {
    const X_ = c.dir !== 'y', L = X_ ? +c.Bx : +c.By, t = +c.t, Df = +c.Df, pb = X_ ? +c.bx : +c.by;
    if (!(L > 0 && t > 0 && Df >= t)) return '';
    const cv = (+c.cov || 7.5) / 100, sand = +c.sand || 0, lean = +c.lean || 0, up = 0.35;
    const H = Df + up + sand + lean, W = 380, mL = 66, mR = 140, run = W - mL - mR, sc = Math.min(run / L, 230 / H);
    const w = L * sc, x0 = mL + (run - w) / 2, top = 52, X = u => x0 + u * sc, Y = z => top + (Df + up - z) * sc;   // z = ระดับจากท้องฐาน (ขึ้น +)
    let b = '';
    // ชั้นรองใต้ฐาน
    if (lean > 0) b += `<rect class="rc-lean" x="${n1(X(0))}" y="${n1(Y(0))}" width="${n1(w)}" height="${n1(lean * sc)}"/>`;
    if (sand > 0) b += `<rect class="rc-sand" x="${n1(X(0))}" y="${n1(Y(-lean))}" width="${n1(w)}" height="${n1(sand * sc)}"/>`;
    // ฐาน + ตอม่อ (ถึงเหนือดินแล้วเส้นตัดต่อ)
    b += `<rect class="rc-con" x="${n1(X(0))}" y="${n1(Y(t))}" width="${n1(w)}" height="${n1(t * sc)}"/>`;
    const pa = (L - pb) / 2, zTop = Df + up * 0.8;
    if (pb > 0) {
      b += `<rect class="rc-con" x="${n1(X(pa))}" y="${n1(Y(zTop))}" width="${n1(pb * sc)}" height="${n1((zTop - t) * sc)}"/>`;
      const zz = Y(zTop), xa = X(pa) - 4, xb = X(pa + pb) + 4, m = (xa + xb) / 2;
      b += `<polyline class="rc-brk" points="${n1(xa)},${n1(zz)} ${n1(m - 4)},${n1(zz)} ${n1(m - 1)},${n1(zz - 5)} ${n1(m + 2)},${n1(zz + 5)} ${n1(m + 5)},${n1(zz)} ${n1(xb)},${n1(zz)}"/>`;
    }
    // ระดับดิน
    const yG = Y(Df);
    b += line(X(0) - 16, yG, X(pa), yG, 'rc-gl') + line(X(pa + pb), yG, X(L) + 16, yG, 'rc-gl');
    for (let u = X(0) - 14; u < X(L) + 14; u += 9) if (u < X(pa) - 2 || u > X(pa + pb) + 2) b += line(u, yG, u - 5, yG + 5, 'rc-gl2');
    b += txt(X(0) - 16, yG - 4, 'ระดับดิน', 'rf-t2', 'start');
    // เหล็กตะแกรง: ในรูปตัดนี้ เส้นต่อเนื่อง = แนวที่ตัดตาม · จุด = อีกแนว
    const dL = (+c.dL || 12) / 1000, dS = (+c.dS || 12) / 1000, zLow = cv + dL / 2, zUp = cv + dL + dS / 2;
    const zLine = X_ ? zLow : zUp, zDot = X_ ? zUp : zLow, dDot = X_ ? dS : dL, zHook = t - cv;
    const ua = cv, ub = L - cv;
    b += `<polyline class="rc-lbar" points="${n1(X(ua))},${n1(Y(zHook))} ${n1(X(ua))},${n1(Y(zLine))} ${n1(X(ub))},${n1(Y(zLine))} ${n1(X(ub))},${n1(Y(zHook))}"/>`;
    const nDot = X_ ? (+c.nS || nBars(+c.Bx, +c.sS)) : (+c.nL || nBars(+c.By, +c.sL));
    for (let i = 0; i < nDot; i++) { const u = cv + (nDot > 1 ? i * (L - 2 * cv) / (nDot - 1) : (L - 2 * cv) / 2); b += `<circle class="rc-bar" cx="${n1(X(u))}" cy="${n1(Y(zDot))}" r="${n1(Math.max(1.8, dDot / 2 * sc))}"/>`; }
    // เหล็กรัดรอบ: จุดที่มุมบนด้านในขอทั้งสองปลาย · หลายวงเรียงลงตามขา
    const rn = +c.rn || 0, rD = (+c.rd || 9) / 1000;
    for (let i = 0; i < rn; i++) {
      const z = zHook - rD / 2 - i * Math.max(0, zHook - zUp - dS) / Math.max(rn, 1);
      [ua + dL / 2 + rD / 2, ub - dL / 2 - rD / 2].forEach(u => { b += `<circle class="rc-bar rc-ringd" cx="${n1(X(u))}" cy="${n1(Y(z))}" r="${n1(Math.max(1.6, rD / 2 * sc))}"/>`; });
    }
    // เหล็กเดือยตอม่อ: ลงถึงบนตะแกรง งอฉากออกนอก
    if (pb > 0) {
      const ci = 0.04 + (+c.dD || 12) / 2000, zMat = cv + dL + dS + (+c.dD || 12) / 2000, leg = Math.min(0.25, Math.max(0.08, pa - cv));
      [[pa + ci, -1], [pa + pb - ci, 1]].forEach(([u, s]) => { b += `<polyline class="rc-lbar rc-dow" points="${n1(X(u))},${n1(Y(zTop))} ${n1(X(u))},${n1(Y(zMat))} ${n1(X(u + s * leg))},${n1(Y(zMat))}"/>`; });
    }
    // ระยะ: t ซ้าย · Df ขวา · ยาวล่าง · หุ้ม · ชั้นรอง
    const xr = X(L) + 8;
    b += dim(X(0) - 24, Y(0), X(0) - 24, Y(t), `t ${f2(t)}`) + dim(X(0) - 46, Y(0), X(0) - 46, yG, `Df ${f2(Df)}`);
    const yBot = Y(-lean - sand) + 22;
    b += dim(X(0), yBot, X(L), yBot, `${X_ ? 'Bx' : 'By'} ${f2(L)}`, true);
    if (pb > 0) b += dim(X(pa), Y(zTop) - 10, X(pa + pb), Y(zTop) - 10, `${X_ ? 'bx' : 'by'} ${f2(pb)}`);
    // ป้ายชี้: เรียงลงล่าง ห่างกันอย่างน้อย 13 px ไม่ทับกัน · เส้นชี้หักจากจุดจริงไปหาป้าย
    const lx = xr + 22, labs = [[Y(cv / 2), `หุ้ม ${f2(cv * 100)} ซม.`]];
    if (lean > 0) labs.push([Y(-lean / 2), `คอนกรีตหยาบ ${f2(lean * 100)} ซม.`]);
    if (sand > 0) labs.push([Y(-lean - sand / 2), `ทรายรอง ${f2(sand * 100)} ซม.`]);
    let yPrev = -1e9;
    labs.forEach(([y, s]) => { const yt = Math.max(y, yPrev + 13); yPrev = yt; b += `<polyline class="rc-lead" fill="none" points="${n1(X(L) + 2)},${n1(y)} ${n1(xr + 4)},${n1(y)} ${n1(lx - 2)},${n1(yt)}"/>` + txt(lx, yt + 3, s, 'rf-t2', 'start'); });
    const yl = yBot + 30, nLine = X_ ? (+c.nL || nBars(+c.By, +c.sL)) : (+c.nS || nBars(+c.Bx, +c.sS));
    b += txt(W / 2, yl, `แนว ${X_ ? 'x (ล่าง)' : 'y (บน)'} ${nLine}-${bn(X_ ? c.dL : c.dS, c.fy)} @${f3(X_ ? c.sL : c.sS)} งอขึ้นเต็มความหนา`, 'rc-lab');
    b += txt(W / 2, yl + 16, `จุด = แนว ${X_ ? 'y' : 'x'} ${nDot}-${bn(X_ ? c.dS : c.dL, c.fy)} @${f3(X_ ? c.sS : c.sL)}`, 'rc-lab2');
    if (rn > 0) b += txt(W / 2, yl + 48, `จุดส้มมุมบน = เหล็กรัดรอบ ${rn} วง ${tn(c.rd)}`, 'rc-lab2');
    if (pb > 0) b += txt(W / 2, yl + 32, +c.nD > 0 ? `เหล็กเดือยตอม่อ ${c.nD}-${bn(c.dD, c.fy)} ลงถึงตะแกรง งอฉาก` : 'เหล็กเดือยตอม่อ ตามเหล็กยืนเสา/ตอม่อ (ไม่ได้ระบุ)', 'rc-lab2');
    b += txt(W / 2, 16, `รูปตัด ${X_ ? 'ก-ก (ตามแนว x)' : 'ข-ข (ตามแนว y)'}`, 'rf-dl') + unitTag(W);
    return svg(W, yl + (rn > 0 ? 58 : 42), b, `รูปตัดฐาน ${X_ ? 'ก-ก' : 'ข-ข'} ${c.mark || ''}`, ' rc-ft');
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
    const W = 330, mL = 50, mT = n >= 2 ? 66 : 46, box = 190, sc = box / Math.max(xb - xa, yb - ya);
    const ox = mL + (box - (xb - xa) * sc) / 2, oy = mT + (box - (yb - ya) * sc) / 2, X = u => ox + (u - xa) * sc, Y = v => oy + (yb - v) * sc;
    const cv = (+c.cov || 7.5) / 100, w = +c.w || 0.25;
    let b = poly(P, X, Y, 'rc-con');
    // เข็ม (อยู่ใต้ฐาน = เส้นประ)
    pts.forEach(p => { b += c.bored ? `<circle class="rc-pile" cx="${n1(X(p[0]))}" cy="${n1(Y(p[1]))}" r="${n1(w / 2 * sc)}"/>` : `<rect class="rc-pile" x="${n1(X(p[0] - w / 2))}" y="${n1(Y(p[1] + w / 2))}" width="${n1(w * sc)}" height="${n1(w * sc)}"/>`; });
    let lab1 = '', lab2 = '';
    if (n === 3) {
      const nb = +c.nBand || 0, BL = +c.bandL || 0, g = bandGap(nb, w);
      bands(pts).forEach(([mx, my, ux, uy, nx, ny]) => { for (let k = 0; k < nb; k++) { const o = (k - (nb - 1) / 2) * g, cx = mx + nx * o, cy = my + ny * o; b += line(X(cx - ux * BL / 2), Y(cy - uy * BL / 2), X(cx + ux * BL / 2), Y(cy + uy * BL / 2), 'rc-mat'); } });
      lab1 = `3 แถบเหนือหัวเข็ม แถบละ ${nb}-${bn(c.dL, c.fy)} ยาว ${f2(BL)}`;
    } else {
      const nL = +c.nL || nBars(yb - ya, +c.sL), nS = +c.nS || nBars(xb - xa, +c.sS);
      const pos = (lo, hi, k) => Array.from({ length: k }, (_, i) => lo + cv + (k > 1 ? i * (hi - lo - 2 * cv) / (k - 1) : (hi - lo - 2 * cv) / 2));
      pos(ya, yb, nL).forEach(v => { b += line(X(xa + cv), Y(v), X(xb - cv), Y(v), 'rc-mat'); });
      pos(xa, xb, nS).forEach(u => { b += line(X(u), Y(ya + cv), X(u), Y(yb - cv), 'rc-mat rc-mat2'); });
      lab1 = `แนว x (ล่าง) ${nL}-${bn(c.dL, c.fy)} @${f3(c.sL)}`; lab2 = `แนว y (บน) ${nS}-${bn(n === 1 ? c.dL : c.dS, c.fy)} @${f3(n === 1 ? c.sL : c.sS)}`;
    }
    const rn = n === 1 ? +c.hoops || 0 : +c.rn || 0;
    if (rn > 0) b += poly(inset(P, cv + 0.025), X, Y, 'rc-ring');
    const bx = +c.bx || 0, by = +c.by || 0;
    if (bx > 0 && by > 0) b += `<rect class="rc-ped" x="${n1(X(-bx / 2))}" y="${n1(Y(by / 2))}" width="${n1(bx * sc)}" height="${n1(by * sc)}"/>`;
    // เส้นตัด ก-ก (3 ต้น: ผ่านแถวเข็มฐาน) · ข-ข ผ่านศูนย์
    const yc = Y(n === 3 ? pts[0][1] : 0), xc = X(0);
    b += line(X(xa) - 14, yc, X(xb) + 14, yc, 'rc-cut') + txt(X(xa) - 18, yc + 4, 'ก', 'rf-dl', 'end') + txt(X(xb) + 18, yc + 4, 'ก', 'rf-dl', 'start');
    b += line(xc, Y(yb) - 12, xc, Y(ya) + 12, 'rc-cut') + txt(xc, Y(yb) - 15, 'ข', 'rf-dl') + txt(xc, Y(ya) + 24, 'ข', 'rf-dl');
    const yD = Y(ya) + 34;
    if (n === 3) b += dim(X(xa), yD, X(xb), yD, `ด้าน ${f2(+c.side)} ตัดมุม ${f2(+c.clip)}`, true);
    else b += dim(X(xa), yD, X(xb), yD, `Bx ${f2(xb - xa)}`, true) + dim(X(xa) - 28, Y(ya), X(xa) - 28, Y(yb), `By ${f2(yb - ya)}`);
    if (n >= 2) {   // ระยะเข็ม: ระหว่างสองต้นแรกตามแนว x (เหนือรูป)
      const ux = [...new Set(pts.map(p => +p[0].toFixed(4)))].sort((p, q) => p - q);
      if (ux.length >= 2) b += dim(X(ux[0]), Y(yb) - 30, X(ux[1]), Y(yb) - 30, `ระยะเข็ม ${f2(ux[1] - ux[0])}`);
    }
    const yl = mT + box + 66;
    let yx = yl;
    b += txt(W / 2, yx, lab1, 'rc-lab'); yx += 16;
    if (lab2) { b += txt(W / 2, yx, lab2, 'rc-lab'); yx += 16; }
    b += txt(W / 2, yx, `เสาเข็ม ${n} ต้น ${c.pname || ''} (เส้นประ)`, 'rc-lab2'); yx += 16;
    if (bx > 0) { b += txt(W / 2, yx, `ตอม่อ ${f2(bx)} × ${f2(by)} (เส้นประ)`, 'rc-lab2'); yx += 16; }
    if (rn > 0) { b += txt(W / 2, yx, n === 1 ? `ปลอกรอบ ${rn}-${tn(c.dH)} (เส้นประส้ม)` : `เหล็กรัดรอบ ${rn} วง ${tn(c.rd)} (เส้นประส้ม)`, 'rc-lab2'); yx += 16; }
    b += txt(W / 2, 16, `แปลนฐานเข็ม ${c.mark || ''}`, 'rf-dl') + unitTag(W);
    return svg(W, yx + 10, b, `แปลนฐานเข็ม ${c.mark || ''}`);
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
    const H = Df + up + sand + lean + pl, W = 380, mL = 66, mR = 140, run = W - mL - mR, sc = Math.min(run / L, 250 / H);
    const x0 = mL + (run - L * sc) / 2, top = 52, X = u => x0 + (u - a0) * sc, Y = z => top + (Df + up - z) * sc;
    let b = '';
    if (lean > 0) b += `<rect class="rc-lean" x="${n1(X(a0))}" y="${n1(Y(0))}" width="${n1(L * sc)}" height="${n1(lean * sc)}"/>`;
    if (sand > 0) b += `<rect class="rc-sand" x="${n1(X(a0))}" y="${n1(Y(-lean))}" width="${n1(L * sc)}" height="${n1(sand * sc)}"/>`;
    b += `<rect class="rc-con" x="${n1(X(a0))}" y="${n1(Y(t))}" width="${n1(L * sc)}" height="${n1(t * sc)}"/>`;
    // เข็ม: ฉายลงระนาบตัด · ต้นที่เส้นตัดผ่าน (ห่างไม่เกินครึ่งหน้าเข็ม) แรเงา · ต้นแถวหลังเส้นบาง
    const seen = new Map();
    pts.forEach(p => { const u = X_ ? p[0] : p[1], off = Math.abs((X_ ? p[1] : p[0]) - at), k = u.toFixed(3), on = off <= w / 2 + 1e-6; if (!seen.has(k) || on) seen.set(k, { u, on: on || (seen.get(k) || {}).on }); });
    const zB = -lean - sand - pl;
    seen.forEach(({ u, on }) => {
      b += `<rect class="${on ? 'rc-pilec' : 'rc-pileb'}" x="${n1(X(u - w / 2))}" y="${n1(Y(PILE_EMBED))}" width="${n1(w * sc)}" height="${n1((PILE_EMBED - zB) * sc)}"/>`;
      const yy = Y(zB), xa = X(u - w / 2) - 3, xb = X(u + w / 2) + 3, m = (xa + xb) / 2;
      b += `<polyline class="rc-brk" points="${n1(xa)},${n1(yy)} ${n1(m - 4)},${n1(yy)} ${n1(m - 1)},${n1(yy - 5)} ${n1(m + 2)},${n1(yy + 5)} ${n1(m + 5)},${n1(yy)} ${n1(xb)},${n1(yy)}"/>`;
    });
    // ตอม่อ
    const pb = (X_ ? +c.bx : +c.by) || 0, pa = -pb / 2, zTop = Df + up * 0.8;
    if (pb > 0) {
      b += `<rect class="rc-con" x="${n1(X(pa))}" y="${n1(Y(zTop))}" width="${n1(pb * sc)}" height="${n1((zTop - t) * sc)}"/>`;
      const zz = Y(zTop), xa = X(pa) - 4, xb = X(pa + pb) + 4, m = (xa + xb) / 2;
      b += `<polyline class="rc-brk" points="${n1(xa)},${n1(zz)} ${n1(m - 4)},${n1(zz)} ${n1(m - 1)},${n1(zz - 5)} ${n1(m + 2)},${n1(zz + 5)} ${n1(m + 5)},${n1(zz)} ${n1(xb)},${n1(zz)}"/>`;
    }
    const yG = Y(Df);
    b += line(X(a0) - 16, yG, X(pa), yG, 'rc-gl') + line(X(pa + pb), yG, X(a1) + 16, yG, 'rc-gl');
    for (let u = X(a0) - 14; u < X(a1) + 14; u += 9) if (u < X(pa) - 2 || u > X(pa + pb) + 2) b += line(u, yG, u - 5, yG + 5, 'rc-gl2');
    b += txt(X(a0) - 16, yG - 4, 'ระดับดิน', 'rf-t2', 'start');
    // เหล็ก
    const dL = (+c.dL || 12) / 1000, dS = ((n === 1 ? +c.dL : +c.dS) || 12) / 1000, zHook = t - cv;
    let zLine, ua = a0 + cv, ub = a1 - cv, txtBar = '', txtDot = '';
    if (n === 3) {
      const nb = +c.nBand || 0, BL = +c.bandL || 0, g = bandGap(nb, w), B0 = bands(pts)[0];
      zLine = cv + dL / 2;
      if (X_) { b += line(X(B0[0] - BL / 2), Y(zLine), X(B0[0] + BL / 2), Y(zLine), 'rc-lbar'); txtBar = `แถบเหนือเข็มแถวฐาน ${nb}-${bn(c.dL, c.fy)} ยาว ${f2(BL)} (เส้นตรง)`; }
      else { for (let k = 0; k < nb; k++) b += `<circle class="rc-bar" cx="${n1(X(B0[1] + (k - (nb - 1) / 2) * g))}" cy="${n1(Y(zLine))}" r="${n1(Math.max(1.8, dL / 2 * sc))}"/>`; txtBar = `จุด = แถบเหนือเข็มแถวฐาน ${nb}-${bn(c.dL, c.fy)}`; }
      ua = a0 + cv; ub = a1 - cv;
    } else {
      const zLow = cv + dL / 2, zUp = cv + dL + dS / 2, zDot = X_ ? zUp : zLow;
      zLine = X_ ? zLow : zUp;
      b += `<polyline class="rc-lbar" points="${n1(X(ua))},${n1(Y(zHook))} ${n1(X(ua))},${n1(Y(zLine))} ${n1(X(ub))},${n1(Y(zLine))} ${n1(X(ub))},${n1(Y(zHook))}"/>`;
      const nLine = X_ ? (+c.nL || nBars(L, +c.sL)) : (+c.nS || nBars(L, +c.sS)), nDot = X_ ? (+c.nS || nBars(L, +c.sS)) : (+c.nL || nBars(L, +c.sL)), dDot = X_ ? dS : dL;
      for (let i = 0; i < nDot; i++) { const u = a0 + cv + (nDot > 1 ? i * (L - 2 * cv) / (nDot - 1) : (L - 2 * cv) / 2); b += `<circle class="rc-bar" cx="${n1(X(u))}" cy="${n1(Y(zDot))}" r="${n1(Math.max(1.8, dDot / 2 * sc))}"/>`; }
      const dA = n === 1 ? c.dL : X_ ? c.dL : c.dS, sA = n === 1 ? c.sL : X_ ? c.sL : c.sS, dB = n === 1 ? c.dL : X_ ? c.dS : c.dL, sB = n === 1 ? c.sL : X_ ? c.sS : c.sL;
      txtBar = `แนว ${X_ ? 'x (ล่าง)' : 'y (บน)'} ${nLine}-${bn(dA, c.fy)} @${f3(sA)} งอขึ้นเต็มความหนา`; txtDot = `จุด = แนว ${X_ ? 'y' : 'x'} ${nDot}-${bn(dB, c.fy)} @${f3(sB)}`;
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
    const xr = X(a1) + 8;
    b += dim(X(a0) - 24, Y(0), X(a0) - 24, Y(t), `t ${f2(t)}`) + dim(X(a0) - 46, Y(0), X(a0) - 46, yG, `Df ${f2(Df)}`);
    const yBot = Y(zB) + 22;
    b += dim(X(a0), yBot, X(a1), yBot, `${f2(L)}`, true);
    if (pb > 0) b += dim(X(pa), Y(zTop) - 10, X(pa + pb), Y(zTop) - 10, `${X_ ? 'bx' : 'by'} ${f2(pb)}`);
    const lx = xr + 22, labs = [[Y(t - cv / 2), `หุ้ม ${f2(cv * 100)} ซม.`], [Y(PILE_EMBED / 2), `หัวเข็มฝัง ${f2(PILE_EMBED * 100)} ซม.`]];
    if (lean > 0) labs.push([Y(-lean / 2), `คอนกรีตหยาบ ${f2(lean * 100)} ซม.`]);
    if (sand > 0) labs.push([Y(-lean - sand / 2), `ทรายรอง ${f2(sand * 100)} ซม.`]);
    labs.push([Y(-lean - sand - pl / 2), `เสาเข็ม ${c.pname || ''}`]);
    let yPrev = -1e9;
    labs.forEach(([y, s]) => { const yt = Math.max(y, yPrev + 13); yPrev = yt; b += `<polyline class="rc-lead" fill="none" points="${n1(X(a1) + 2)},${n1(y)} ${n1(xr + 4)},${n1(y)} ${n1(lx - 2)},${n1(yt)}"/>` + txt(lx, yt + 3, s, 'rf-t2', 'start'); });
    let yl = yBot + 30;
    b += txt(W / 2, yl, txtBar, 'rc-lab'); yl += 16;
    if (txtDot) { b += txt(W / 2, yl, txtDot, 'rc-lab2'); yl += 16; }
    if (pb > 0) { b += txt(W / 2, yl, +c.nD > 0 ? `เหล็กเดือยตอม่อ ${c.nD}-${bn(c.dD, c.fy)} ลงถึงตะแกรง งอฉาก` : 'เหล็กเดือยตอม่อ ตามเหล็กยืนเสา/ตอม่อ (ไม่ได้ระบุ)', 'rc-lab2'); yl += 16; }
    if (rn > 0) { b += txt(W / 2, yl, ring1 ? `จุดส้ม = ปลอกรอบ ${rn}-${tn(c.dH)}` : `จุดส้มกลางขา = เหล็กรัดรอบ ${rn} วง ${tn(c.rd)}`, 'rc-lab2'); yl += 16; }
    b += txt(W / 2, 16, `รูปตัด ${X_ ? 'ก-ก (ตามแนว x)' : 'ข-ข (ตามแนว y)'}`, 'rf-dl') + unitTag(W);
    return svg(W, yl + 10, b, `รูปตัดฐานเข็ม ${X_ ? 'ก-ก' : 'ข-ข'} ${c.mark || ''}`, ' rc-ft');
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
  // แบบเหล็กพื้น: bent = ดัดคอม้าสลับเส้น (ดัดขึ้นที่ k·ช่วง จากศูนย์คาน ข้ามคานไปอีก k·ช่วงแผ่นข้างเคียง) · top = ตะแกรงล่าง + เหล็กบนแยก k·ช่วง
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
    const W = 380, mL = 64, mT = 84, box = 210, sc = box / Math.max(Lx, Ly), w = Lx * sc, h = Ly * sc, stub = 22;
    const x0 = mL + (box - w) / 2 + 10, y0 = mT + (box - h) / 2, X = u => x0 + u * sc, Y = v => y0 + h - v * sc;
    const e = c.cont || {}, k = +c.k || 0.25, cant = c.kind === 'cant', one = c.kind === 'one', mainX = c.shortX !== false;
    let b = '';
    // พื้นข้างเคียง (ขอบต่อเนื่อง)
    if (e.x0) b += `<rect class="rc-con rc-cont" x="${n1(x0 - stub)}" y="${n1(y0)}" width="${stub}" height="${n1(h)}"/>`;
    if (e.x1) b += `<rect class="rc-con rc-cont" x="${n1(x0 + w)}" y="${n1(y0)}" width="${stub}" height="${n1(h)}"/>`;
    if (e.y0) b += `<rect class="rc-con rc-cont" x="${n1(x0)}" y="${n1(y0 + h)}" width="${n1(w)}" height="${stub}"/>`;
    if (e.y1) b += `<rect class="rc-con rc-cont" x="${n1(x0)}" y="${n1(y0 - stub)}" width="${n1(w)}" height="${stub}"/>`;
    b += `<rect class="rc-con" x="${n1(x0)}" y="${n1(y0)}" width="${n1(w)}" height="${n1(h)}"/>`;
    // ระยะ k·ช่วง (เหล็กแนว x ชนขอบ x0/x1 · แนว y ชนขอบ y0/y1) — ไม่มีสำหรับเหล็กกันร้าวทางเดียวและพื้นยื่นแนวขวาง
    const zX = !cant && (c.kind === 'two' || mainX) && c.style, zY = !cant && (c.kind === 'two' || !mainX) && c.style;
    if (zX) [k * Lx, Lx - k * Lx].forEach(u => { b += line(X(u), y0, X(u), y0 + h, 'rc-kl'); });
    if (zY) [k * Ly, Ly - k * Ly].forEach(v => { b += line(x0, Y(v), x0 + w, Y(v), 'rc-kl'); });
    // เหล็กตัวแทน: แนว x 3 เส้นกลางแผ่น · แนว y 3 เส้น
    const rep = (n, len) => Array.from({ length: n }, (_, i) => len * (0.38 + 0.12 * i));
    const xBar = mainX ? 'rc-mat' : 'rc-mat rc-mat2', yBar = mainX ? 'rc-mat rc-mat2' : 'rc-mat';
    rep(3, Ly).forEach(v => { b += line(X(0.03 * Lx), Y(v), X(Lx * 0.97), Y(v), xBar); });
    rep(3, Lx).forEach(u => { b += line(X(u), Y(0.03 * Ly), X(u), Y(Ly * 0.97), yBar); });
    // เส้นตัด ก (ตามเหล็กหลัก/ช่วงสั้น) · ข (ตามอีกแนว)
    const ym = Y(Ly * 0.62), xm = X(Lx * 0.62);
    const cutA = mainX ? 'ก' : 'ข', cutB = mainX ? 'ข' : 'ก';
    b += line(x0 - stub - 8, ym, x0 + w + stub + 8, ym, 'rc-cut') + txt(x0 - stub - 11, ym + 4, cutA, 'rf-dl', 'end') + txt(x0 + w + stub + 11, ym + 4, cutA, 'rf-dl', 'start');
    b += line(xm, y0 - stub - 8, xm, y0 + h + stub + 8, 'rc-cut') + txt(xm, y0 - stub - 11, cutB, 'rf-dl') + txt(xm, y0 + h + stub + 20, cutB, 'rf-dl');
    // ระยะ
    const yD = y0 + h + stub + 34;
    b += dim(x0, yD, x0 + w, yD, `${cant ? 'ยื่น' : 'Lx'} ${f2(Lx)}`, true) + dim(x0 - stub - 26, y0 + h, x0 - stub - 26, y0, `Ly ${f2(Ly)}`);
    if (zX) b += dim(x0, y0 - stub - 24, X(k * Lx), y0 - stub - 24, f2(k * Lx));
    let yl = yD + 32;
    const nA = c.kind === 'two' ? 'ช่วงสั้น' : 'เหล็กหลัก', nB = c.kind === 'two' ? 'ช่วงยาว' : 'กันร้าว', ax = mainX ? ['x', 'y'] : ['y', 'x'];
    b += txt(W / 2, yl, `${nA} (แนว ${ax[0]}${c.kind === 'two' ? ' ล่างสุด' : ''}) ${bn(c.dA, c.fy)} @${f3(c.sA)}${cant ? ' — อยู่บน' : ''}`, 'rc-lab');
    b += txt(W / 2, yl + 16, `${nB} (แนว ${ax[1]}) ${bn(c.dB, c.fy)} @${f3(c.sB)}`, 'rc-lab2');
    yl += 32;
    if (c.style && !cant) { b += txt(W / 2, yl, `${c.style === 'bent' ? 'ดัดคอม้าสลับเส้น — เส้นจุดสีส้ม = จุดดัด' : 'ตะแกรงล่าง + เหล็กบนแยก — เส้นจุดสีส้ม = ปลายเหล็กบน'} ${kTxt(k)} ของช่วงที่เหล็กวิ่ง`, 'rf-t2'); yl += 14; }
    b += txt(W / 2, yl, 'ขอบเป็นศูนย์คาน · ส่วนจางนอกขอบ = พื้นข้างเคียง (ขอบต่อเนื่อง)', 'rf-t2');
    b += txt(mL - 50, 16, `แปลนพื้น ${c.mark || ''}`, 'rf-dl', 'start') + unitTag(W);
    return svg(W, yl + 10, b, `แปลนพื้น ${c.mark || ''}`, ' rc-ft');
  }
  /**
   * รูปตัดพื้นตามแนวเหล็ก · c {span (ม.), t, cov (ซม.), contA, contB (ปลายซ้าย/ขวาต่อเนื่อง), role 'main'|'temp'|'cant', style, k,
   *   d, s (เหล็กที่ตัดตามยาว) dDot, sDot (เหล็กอีกแนว = จุด), low (เหล็กเส้นนี้อยู่ชั้นล่างสุด), fy, title, name}
   * มาตราส่วนแนวดิ่งขยาย · ศูนย์คานที่ปลาย = ที่รองรับ (คานสั้นตัด) · role cant: ซ้าย = ที่รองรับ เหล็กหลักบนยึดเข้าพื้นด้านใน ยาวเท่าช่วงยื่น ปลายอิสระงอลง
   */
  function slabSec(c) {
    const Ls = +c.span, t = +c.t; if (!(Ls > 0 && t > 0)) return '';
    const W = 600, mL = 70, mR = 70, k = +c.k || 0.25, cant = c.role === 'cant', temp = c.role === 'temp';
    const ext = cant ? Ls : k * Ls * 1.25, run = W - mL - mR, sx = run / (Ls + (c.contA || cant ? ext : 0) + (c.contB ? ext : 0) + 0.3);
    const X0 = mL + (c.contA || cant ? ext : 0.15) * sx, X = u => X0 + u * sx, tp = 40, y0 = 74, yS = y0 + tp;   // y0 = ผิวบน · yS = ท้องพื้น
    const cv = (+c.cov || 2) / 100, sv = tp / t, Yz = z => yS - z * sv;   // z จากท้องพื้น (ม.)
    const dd = (+c.d || 9) / 1000, dO = (+c.dDot || 9) / 1000, low = c.low !== false;
    const zB = cv + (low ? dd / 2 : dO + dd / 2), zDotB = cv + (low ? dd + dO / 2 : dO / 2), zT = t - cv - dd / 2, zDotT = zT - dd / 2 - dO / 2;
    const bw = 0.2, hbP = 46;   // คานตัด (ภาพ): กว้าง 0.20 ลึกภาพ 46 px
    let b = '';
    const xa = c.contA || cant ? X(-ext) : X(0) - bw * sx / 2, xb = c.contB ? X(Ls + ext) : X(Ls) + (cant ? 0 : bw * sx / 2);
    b += `<rect class="rc-con" x="${n1(xa)}" y="${n1(y0)}" width="${n1(xb - xa)}" height="${tp}"/>`;
    const beam = u => `<rect class="rc-con" x="${n1(X(u) - bw * sx / 2)}" y="${n1(yS)}" width="${n1(Math.max(10, bw * sx))}" height="${hbP}"/>` + line(X(u), y0 - 6, X(u), yS + hbP + 6, 'rc-cut');
    b += beam(0); if (!cant) b += beam(Ls);
    const brk = xx => { const a = y0 - 4, z = yS + 4, m = (a + z) / 2; return `<polyline class="rc-brk" points="${n1(xx)},${n1(a)} ${n1(xx)},${n1(m - 6)} ${n1(xx - 4)},${n1(m - 2)} ${n1(xx + 4)},${n1(m + 2)} ${n1(xx)},${n1(m + 6)} ${n1(xx)},${n1(z)}"/>`; };
    if (c.contA || cant) b += brk(xa); if (c.contB) b += brk(xb);
    const pl = (pts, cls = '') => `<polyline class="rc-lbar ${cls}" points="${pts.map(([u, z]) => `${n1(typeof u === 'number' ? X(u) : u.px)},${n1(Yz(z))}`).join(' ')}"/>`;
    const hook = -0.5 * hbP / sv;   // งอลง ½ ความลึกคาน (ภาพ: ½ ของคานที่วาด)
    const kL = k * Ls, run45 = Math.max(0.04, zT - zB);
    const lab = [];
    if (cant) {
      b += pl([[-Ls, zT], [Ls - cv, zT], [Ls - cv, zB]]);
      lab.push([X(Ls * 0.5), Yz(zT), `เหล็กหลัก (บน) ${bn(c.d, c.fy)} @${f3(c.s)} ยึดเข้าพื้นด้านใน ${f2(Ls)} · ปลายงอลง`]);
      b += dim(X(-Ls), y0 - 22, X(0), y0 - 22, `ยึด ${f2(Ls)}`);
    } else if (temp || !c.style) {
      b += pl([[0, zB], [Ls, zB]]);
      lab.push([X(Ls * 0.5), Yz(zB), `${c.name || 'เหล็กกันร้าว'} ${bn(c.d, c.fy)} @${f3(c.s)} ตลอดช่วง`]);
    } else if (c.style === 'bent') {
      // เส้นตรง (เว้นเส้น) + เส้นคอม้า
      b += pl([[0, zB], [Ls, zB]]);
      const end = (side) => {   // คืนจุดของปลายคอม้า: side 0 = ซ้าย · 1 = ขวา
        const s0 = side ? Ls : 0, dir = side ? -1 : 1, cont = side ? c.contB : c.contA;
        const pBot = [s0 + dir * kL, zB], pTop = [s0 + dir * Math.max(0.02, kL - run45), zT];
        const tail = cont ? [[s0 - dir * kL, zT]] : [[s0, zT], [s0, hook]];
        return { pBot, pTop, tail };
      };
      const A = end(0), B = end(1);
      b += pl([...A.tail.slice().reverse(), A.pTop, A.pBot, B.pBot, B.pTop, ...B.tail], 'rc-ex');
      lab.push([X(Ls * 0.5), Yz(zB), `${c.name} ${bn(c.d, c.fy)} @${f3(c.s)} — เส้นเว้นเส้นดัดคอม้า (สีแดง)`]);
      b += dim(X(0), y0 - 22, X(kL), y0 - 22, `${kTxt(k)} ${f2(kL)}`) + dim(X(Ls - kL), y0 - 22, X(Ls), y0 - 22, `${kTxt(k)} ${f2(kL)}`);
    } else {
      b += pl([[0, zB], [Ls, zB]]);
      const top = side => { const s0 = side ? Ls : 0, dir = side ? -1 : 1, cont = side ? c.contB : c.contA;
        return cont ? [[s0 - dir * kL, zT], [s0 + dir * kL, zT]] : [[s0, hook], [s0, zT], [s0 + dir * kL, zT]]; };
      b += pl(top(0), 'rc-ex') + pl(top(1), 'rc-ex');
      lab.push([X(Ls * 0.5), Yz(zB), `${c.name} ล่าง ${bn(c.d, c.fy)} @${f3(c.s)} · บนแยก (สีแดง) ${bn(c.d, c.fy)} @${f3(c.s)}`]);
      b += dim(X(0), y0 - 22, X(kL), y0 - 22, `${kTxt(k)} ${f2(kL)}`) + dim(X(Ls - kL), y0 - 22, X(Ls), y0 - 22, `${kTxt(k)} ${f2(kL)}`);
    }
    // จุด = เหล็กอีกแนว (ล่าง) + ใต้เหล็กบน (คอม้า/บนแยก/ยื่น)
    const sD = Math.max(+c.sDot || 0.2, 0.05), r = Math.max(1.6, dO / 2 * sv * 0.6);
    const dots = (a, z0, zz) => { let q = ''; for (let u = a; u <= z0 + 1e-9; u += sD) q += `<circle class="rc-bar" cx="${n1(X(u))}" cy="${n1(Yz(zz))}" r="${n1(r)}"/>`; return q; };
    if (cant) b += dots(-Ls + 0.05, Ls - 0.05, zDotT);
    else {
      b += dots(0.05, Ls - 0.05, zDotB);
      if (!temp && c.style) { b += dots(0.05, kL, zDotT) + dots(Ls - kL, Ls - 0.05, zDotT); if (c.contA) b += dots(-kL, -0.05, zDotT); if (c.contB) b += dots(Ls + 0.05, Ls + kL, zDotT); }
    }
    // ระยะ: ช่วง · t
    const yb = yS + hbP + 20;
    b += dim(X(0), yb, X(Ls), yb, `${cant ? 'ยื่น' : 'ช่วง'} ${f2(Ls)}`, true);
    b += dim(xa - 14, yS, xa - 14, y0, `t ${f2(t)}`);
    // ป้ายชี้ใต้รูป
    let yl = yb + 34;
    lab.forEach(([, , s]) => { b += txt(W / 2, yl, s, 'rc-lab'); yl += 16; });
    b += txt(W / 2, yl, `จุด = ${c.dotName || 'เหล็กอีกแนว'} ${bn(c.dDot, c.fy)} @${f3(c.sDot)}${!temp && c.style && !cant ? ' (ล่าง และใต้เหล็กบน)' : ''}`, 'rc-lab2'); yl += 16;
    const notes = [];
    if (!cant && !temp && c.style && (!c.contA || !c.contB)) notes.push('ขอบไม่ต่อเนื่อง: เหล็กบนงอลงในคาน ½ ความลึกคาน');
    if (!cant && !temp && c.style && (c.contA || c.contB)) notes.push(`ขอบต่อเนื่อง: เหล็กบนยื่นเข้าแผ่นข้างเคียง ${kTxt(k)} ของแผ่นนั้น`);
    notes.push('มาตราส่วนแนวดิ่งขยาย · หุ้ม ' + f2(cv * 100) + ' ซม.');
    notes.forEach(s => { b += txt(W / 2, yl, s, 'rf-t2'); yl += 14; });
    b += txt(mL - 60, 16, c.title || 'รูปตัดพื้น', 'rf-dl', 'start') + unitTag(W);
    return svg(W, yl + 6, b, c.title || 'รูปตัดพื้น', ' rc-wide');
  }
  /**
   * รูปตัดบันไดตามยาว · c {L (ราบ), b, h (ลูกนอน/ลูกตั้ง), t (ท้อง), cov (ซม.), d, s (เหล็กหลัก) dT, sT (กันร้าว), k, land (ชานพักบนยาว ม. — 0 = ไม่มี), lt, fy, mark}
   * ที่รองรับ = คานล่าง (ระดับพื้นล่าง) และคานบน · เหล็กหลักล่างตลอด · เหล็กบนสองปลาย k·L งอยึดเข้าคาน ½ ความลึกคาน · มุมหักชานพัก เหล็กล่างวางไขว้
   */
  function stairSec(c) {
    const L = +c.L, bt = +c.b, hr = +c.h, t = +c.t; if (!(L > 0 && bt > 0 && hr > 0 && t > 0)) return '';
    const n = Math.max(1, Math.round(L / bt)), H = n * hr, land = +c.land || 0, k = +c.k || 0.25, cv = (+c.cov || 2) / 100;
    const W = 560, mL = 70, mR = 120, bw = 0.2, hb = 0.4, extL = 0.5, extR = land > 0 ? land : 0.5;
    const sc = Math.min((W - mL - mR) / (L + extL + extR), 250 / (H + hb + 0.2));
    const top = 46, X = u => mL + (u + extL) * sc, Y = z => top + (H + 0.1 - z) * sc;
    const th = Math.atan2(hr, bt), ct = Math.cos(th), off = t / ct;   // ท้องบันไดต่ำกว่าเส้นมุมใน t/cosθ
    let g = '';
    // คอนกรีต: พื้นล่าง (ซ้าย) · บันได · พื้นบน/ชานพัก (ขวา) · คาน 2 ตัว
    const ts = 0.12, lt = +c.lt || ts;
    g += `<rect class="rc-con rc-cont" x="${n1(X(-extL))}" y="${n1(Y(0))}" width="${n1(extL * sc)}" height="${n1(ts * sc)}"/>`;
    g += `<rect class="rc-con${land > 0 ? '' : ' rc-cont'}" x="${n1(X(L))}" y="${n1(Y(H))}" width="${n1(extR * sc)}" height="${n1(lt * sc)}"/>`;
    const pts = [[0, 0]]; for (let i = 0; i < n; i++) { pts.push([i * bt, (i + 1) * hr]); pts.push([(i + 1) * bt, (i + 1) * hr]); }
    pts.push([L, H - off]); pts.push([0, -off]);
    g += `<polygon class="rc-con" points="${pts.map(([u, z]) => `${n1(X(u))},${n1(Y(z))}`).join(' ')}"/>`;
    [[0, 0], [L, H]].forEach(([u, z]) => { g += `<rect class="rc-con" x="${n1(X(u) - bw * sc / 2)}" y="${n1(Y(z))}" width="${n1(bw * sc)}" height="${n1(hb * sc)}"/>` + line(X(u), Y(z) - 8, X(u), Y(z - hb) + 6, 'rc-cut'); });
    // เหล็ก: แนวขนานท้อง (z ที่ u = เส้นมุมใน − off + ระยะ)
    const dm = (+c.d || 12) / 1000, dT = (+c.dT || 9) / 1000, zIn = u => u * hr / bt;
    const pB = (u, e) => [u, zIn(u) - off + (cv + dm / 2) / ct + (e || 0)], pT = (u) => [u, zIn(u) - (cv + dm / 2) / ct];
    const P = q => `${n1(X(q[0]))},${n1(Y(q[1]))}`;
    const hk = hb / 2;
    // ล่าง: จากคานล่าง (ปลายงอลงในคาน) ถึงคานบน · มีชานพัก → วางไขว้ที่มุมหัก
    const b0 = pB(0), b1 = pB(L);
    if (land > 0) {   // มุมหัก: เหล็กล่างบันไดวิ่งตรงต่อขึ้นถึงชั้นบนชานพัก · เหล็กล่างชานพักวิ่งตรงเข้าบันได — ไขว้กัน
      const zl = H - lt + cv + dm / 2, zTop = H - cv - dm / 2;
      const uUp = (zTop + off - (cv + dm / 2) / ct) * bt / hr, uIn = Math.max((zl + cv + dm) * bt / hr, L - 0.6);
      g += `<polyline class="rc-lbar" points="${P([0, b0[1] - hk * 0.5])} ${P(b0)} ${P(pB(uUp))} ${P([Math.min(L + land - cv, uUp + 0.3), zTop])}"/>`;
      g += `<polyline class="rc-lbar" points="${P([L + land - cv, zl])} ${P([uIn, zl])}"/>`;
    } else g += `<polyline class="rc-lbar" points="${P([0, b0[1] - hk * 0.5])} ${P(b0)} ${P(b1)} ${P([L, b1[1] - hk * 0.5])}"/>`;
    // บนสองปลาย: k·L ราบ จากศูนย์คาน · งอลงในคาน ½ ความลึกคาน
    const kL = k * L;
    g += `<polyline class="rc-lbar rc-ex" points="${P([0, -hk])} ${P([0, pT(0)[1]])} ${P(pT(kL))}"/>`;
    g += `<polyline class="rc-lbar rc-ex" points="${P(pT(L - kL))} ${P([L, pT(L)[1]])} ${P([L, H - hk])}"/>`;
    // กันร้าว (จุด): บนเหล็กหลักล่างตลอด · ใต้เหล็กบนช่วงปลาย — ระยะตามแนวเอียง
    const r = Math.max(1.5, dT / 2 * sc * 1.2), sT = Math.max(+c.sT || 0.2, 0.05) * ct;
    for (let u = 0.08; u <= L - 0.05; u += sT) { const q = pB(u, (dm / 2 + dT / 2) / ct); g += `<circle class="rc-bar" cx="${n1(X(q[0]))}" cy="${n1(Y(q[1]))}" r="${n1(r)}"/>`; }
    for (const [a, z] of [[0.08, kL], [L - kL, L - 0.05]]) for (let u = a; u <= z + 1e-9; u += sT) { const q = pT(u); g += `<circle class="rc-bar" cx="${n1(X(q[0]))}" cy="${n1(Y(q[1] - (dm / 2 + dT / 2) / ct))}" r="${n1(r)}"/>`; }
    // เหล็กขั้นบันได (ชีต Stair1): ดัดตามลูกตั้ง/ลูกนอน ห่างผิวเท่าระยะหุ้ม · มุมจมูกทุกขั้น 1 เส้น (จุด)
    const sdd = +c.sd || 0, ndd = +c.nd || 0;
    if (sdd > 0) {
      const sp = [[cv, -0.06]];
      for (let i = 0; i < n; i++) { sp.push([i * bt + cv, (i + 1) * hr - cv]); sp.push([(i + 1) * bt + cv, (i + 1) * hr - cv]); }
      sp[sp.length - 1] = [Math.min(L + 0.12, L + extR - cv), H - cv];
      g += `<polyline class="rc-lbar rc-stp" points="${sp.map(P).join(' ')}"/>`;
    }
    if (ndd > 0) { const rn = Math.max(1.6, ndd / 2000 * sc * 1.2), o2 = (sdd || ndd) / 1000; for (let i = 0; i < n; i++) g += `<circle class="rc-bar rc-stpd" cx="${n1(X(i * bt + cv + o2))}" cy="${n1(Y((i + 1) * hr - cv - o2))}" r="${n1(rn)}"/>`; }
    // ระยะ
    const yb = Y(-hb) + 22;
    g += dim(X(0), yb, X(L), yb, `L ราบ ${f2(L)} (${n} × ${f2(bt)})`, true);
    g += dim(X(L) + 20 + (land > 0 ? extR * sc : extR * sc), Y(0), X(L) + 20 + extR * sc, Y(H), `H ${f2(H)} (${n} × ${f3(hr)})`);
    const yk = Y(Math.min(H, (kL + bt) * hr / bt + hr)) - 12;
    g += dim(X(0), yk, X(kL), yk, `${kTxt(k)} ${f2(kL)}`) + dim(X(L - kL), Y(H) - 16, X(L), Y(H) - 16, `${kTxt(k)} ${f2(kL)}`);
    // ท้อง t: เส้นชี้
    const mU = L * 0.55, qa = [mU, zIn(mU)], qb = [mU + Math.sin(th) * t, zIn(mU) - Math.cos(th) * t];
    g += line(X(qa[0]), Y(qa[1]), X(qb[0]), Y(qb[1]), 'rf-dim') + txt(X(qb[0]) + 6, Y(qb[1]) + 10, `t ${f2(t)}`, 'rf-dl', 'start');
    let yl = yb + 34;
    const lab = [`เหล็กหลักล่าง ${bn(c.d, c.fy)} @${f3(c.s)} ตลอด ยึดเข้าคาน${land > 0 ? ' · มุมหักชานพักวางไขว้ (ไม่ดัดตามมุม)' : ''}`,
      `เหล็กบนสองปลาย (สีแดง) ${bn(c.d, c.fy)} @${f3(c.s)} ยาว ${kTxt(k)} = ${f2(kL)} งอลงในคาน ½ ความลึกคาน`,
      `จุด = กันร้าว ${bn(c.dT, c.fy)} @${f3(c.sT)} (บนเหล็กล่าง และใต้เหล็กบน)`];
    if (sdd > 0) lab.push(`เหล็กตามขั้น (สีฟ้า) ${tn(sdd)} @${f3(c.ss || 0.2)} ดัดตามลูกตั้ง/ลูกนอน`);
    if (ndd > 0) lab.push(`จุดฟ้า = เหล็กมุมจมูก ${tn(ndd)} ทุกขั้น (${n} เส้น)`);
    lab.forEach((s, i) => { g += txt(W / 2, yl, s, i < 2 || i === 3 ? 'rc-lab' : 'rc-lab2'); yl += 16; });
    g += txt(W / 2, yl, `คานที่รองรับวาดตัวแทน · หุ้ม ${f2(cv * 100)} ซม.`, 'rf-t2');
    g += txt(mL - 60, 16, `รูปตัดบันได ${c.mark || ''}`, 'rf-dl', 'start') + unitTag(W);
    return svg(W, yl + 10, g, `รูปตัดบันได ${c.mark || ''}`, ' rc-wide');
  }
  /** รูปตัดขวางบันได (ช่วงปลาย ที่มีเหล็กบน) · c {Wd (กว้าง ม. — ไม่รู้ = 1.00 ต่อ 1 ม.), t, cov, d, s, dT, sT, fy, mark} */
  function stairCross(c) {
    const Wd = +c.Wd > 0 ? +c.Wd : 1, t = +c.t; if (!(t > 0)) return '';
    const W = 380, mL = 50, run = W - 2 * mL, sx = run / Wd, tp = 56, y0 = 50, sv = tp / t, cv = (+c.cov || 2) / 100;
    const X = u => mL + u * sx, Yz = z => y0 + tp - z * sv, dm = (+c.d || 12) / 1000, dT = (+c.dT || 9) / 1000;
    let g = `<rect class="rc-con" x="${n1(X(0))}" y="${n1(y0)}" width="${n1(run)}" height="${tp}"/>`;
    const zB = cv + dm / 2, zTB = cv + dm + dT / 2, zT = t - cv - dm / 2, zTT = t - cv - dm - dT / 2, r = Math.max(2, dm / 2 * sx);
    const nb = Math.floor((Wd - 2 * cv) / (+c.s || 0.15) + 1e-9) + 1;
    for (let i = 0; i < nb; i++) { const u = cv + (nb > 1 ? i * (Wd - 2 * cv) / (nb - 1) : (Wd - 2 * cv) / 2); g += `<circle class="rc-bar" cx="${n1(X(u))}" cy="${n1(Yz(zB))}" r="${n1(r)}"/><circle class="rc-bar rc-sp" cx="${n1(X(u))}" cy="${n1(Yz(zT))}" r="${n1(r)}"/>`; }
    g += line(X(cv), Yz(zTB), X(Wd - cv), Yz(zTB), 'rc-lbar') + line(X(cv), Yz(zTT), X(Wd - cv), Yz(zTT), 'rc-lbar');
    g += dim(X(0), y0 + tp + 18, X(Wd), y0 + tp + 18, +c.Wd > 0 ? `กว้าง ${f2(Wd)}` : 'ต่อ 1.00 ม.', true) + dim(X(0) - 14, y0 + tp, X(0) - 14, y0, `t ${f2(t)}`);
    let yl = y0 + tp + 52;
    g += txt(W / 2, yl, `จุดล่าง = เหล็กหลัก ${nb}-${bn(c.d, c.fy)} @${f3(c.s)} · จุดบน (เหลือง) = เหล็กบนสองปลาย`, 'rc-lab'); yl += 16;
    g += txt(W / 2, yl, `เส้น = กันร้าว ${bn(c.dT, c.fy)} @${f3(c.sT)} (บนเหล็กล่าง · ใต้เหล็กบน) · ภาพขยายแนวดิ่ง`, 'rc-lab2');
    g += txt(W / 2, 16, `รูปตัดขวางบันได ${c.mark || ''} (ช่วงปลาย)`, 'rf-dl') + unitTag(W);
    return svg(W, yl + 10, g, `รูปตัดขวางบันได ${c.mark || ''}`, ' rc-ft');
  }

  root.RcFig = { column, beamSec, beamElev, colPM, footPlan, footSec, pilePlan, pileSec, pcPoly, pcRingLen, PILE_EMBED, groundPlan, groundSec, GS_TOP, strapPlan, strapElev, retainSec, retainElev, retainYutSec, slabEdges, slabPlan, slabSec, stairSec, stairCross };
})(typeof self !== 'undefined' ? self : this);

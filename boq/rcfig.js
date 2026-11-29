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
  function dim(x1, y1, x2, y2, label, off) {
    const L = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / L, ny = (x2 - x1) / L, k = 4, v = Math.abs(x2 - x1) < 1e-6;
    const mx = (x1 + x2) / 2 + nx * off, my = (y1 + y2) / 2 + ny * off;
    return line(x1, y1, x2, y2, 'rf-dim') + line(x1 - nx * k, y1 - ny * k, x1 + nx * k, y1 + ny * k, 'rf-dim') + line(x2 - nx * k, y2 - ny * k, x2 + nx * k, y2 + ny * k, 'rf-dim')
      + txt(mx, my + 4, label, 'rf-dl', 'middle', v ? ` transform="rotate(-90 ${n1(mx)} ${n1(my + 4)})"` : '');
  }
  const svg = (w, h, body, title) => `<svg class="rfig rcfig" viewBox="0 0 ${w} ${h}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>`;

  /**
   * หน้าตัดเสา · c {Bx, By (ซม.), cov (ซม.), dMain, dTie (มม.), ties (RcWsd.tieLayout), main (ป้ายเหล็กยืน), tie (ป้ายปลอก), mark}
   * แกน: x ตาม Bx (แนวนอน) · y ตาม By (แนวตั้ง)
   */
  function column(c) {
    const Bx = +c.Bx, By = +c.By, t = c.ties;
    if (!(Bx > 0 && By > 0) || !t) return '';
    const W = 300, mL = 46, mT = 26, box = 190, sc = box / Math.max(Bx, By), w = Bx * sc, h = By * sc;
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
    if (cv > 0) b += line(x0 + w * 0.5, Y(0), x0 + w * 0.5, Y(cv), 'rc-cov') + txt(x0 + w * 0.5 + 4, Y(cv / 2) + 3, `หุ้ม ${f2(cv)}`, 'rf-t2', 'start');
    b += dim(x0, y0 + h + 14, x0 + w, y0 + h + 14, `Bx ${f2(Bx / 100)}`, 0) + dim(x0 - 14, y0 + h, x0 - 14, y0, `By ${f2(By / 100)}`, 0);
    // ป้าย
    const yl = mT + box + 34;
    b += txt(W / 2, yl, c.main || '', 'rc-lab') + txt(W / 2, yl + 16, c.tie || '', 'rc-lab2');
    if (c.mark) b += txt(W / 2, 16, c.mark, 'rf-dl');
    return svg(W, yl + 24, b, `หน้าตัดเสา ${c.mark || ''} ${c.main || ''}`);
  }

  root.RcFig = { column };
})(typeof self !== 'undefined' ? self : this);

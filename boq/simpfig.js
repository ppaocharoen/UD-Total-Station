/*! simpfig.js — รูปประกอบหน้าออกแบบอย่างง่าย (หลังคาเหล็ก): รูปตัด + แปลน วาดตามค่าที่กรอก
 * ตกลงกับ Earth 29 พ.ย. 2569: ตัวย่อ L = ช่วงราบด้านใน (จั่ว/ปั้นหยา = ครึ่งช่วง · เพิง = ทั้งช่วง) · e = ยื่นชายคา ราบ
 *   θ = มุมหลังคา · h = สูงจากอะเสถึงสัน/คานบน · D = ระยะจันทัน · s = ระยะแป (ตามลาด) · Ls = ช่วงอกไก่/อะเส/คานบน ระหว่างจุดรองรับ
 * ไม่แตะ DOM — คืนสตริง SVG (สีจากคลาส .rf-* ใน style.css ตามธีม)
 */
(function (root) {
  'use strict';
  const D2R = Math.PI / 180;
  const f2 = v => { const n = Math.round(v * 100) / 100; return String(n); };
  const P = (x, y) => `${x.toFixed(1)},${y.toFixed(1)}`;
  const line = (x1, y1, x2, y2, c) => `<line class="${c}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
  const txt = (x, y, s, c = 'rf-t', a = 'middle', extra = '') => `<text class="${c}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${a}"${extra}>${s}</text>`;
  const sq = (x, y, r, c) => `<rect class="${c}" x="${(x - r).toFixed(1)}" y="${(y - r).toFixed(1)}" width="${(2 * r).toFixed(1)}" height="${(2 * r).toFixed(1)}"/>`;
  /** เส้นบอกระยะ (มีขีดปลาย) + ป้ายกลางเส้น · off = ระยะป้ายจากเส้น (ตั้งฉาก) */
  function dim(x1, y1, x2, y2, label, off = -5) {
    const L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux, k = 4;
    let a = Math.atan2(y2 - y1, x2 - x1) / D2R; if (a > 90) a -= 180; if (a < -90) a += 180;
    const mx = (x1 + x2) / 2 + nx * off, my = (y1 + y2) / 2 + ny * off;
    return line(x1, y1, x2, y2, 'rf-dim') + line(x1 - nx * k, y1 - ny * k, x1 + nx * k, y1 + ny * k, 'rf-dim') + line(x2 - nx * k, y2 - ny * k, x2 + nx * k, y2 + ny * k, 'rf-dim')
      + txt(mx, my + 4, label, 'rf-dl', 'middle', Math.abs(a) > 1 ? ` transform="rotate(${a.toFixed(1)} ${mx.toFixed(1)} ${(my + 4).toFixed(1)})"` : '');
  }
  function arrow(x1, y1, x2, y2, c) {
    const L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L, h = 5;
    return line(x1, y1, x2, y2, c) + `<polygon class="${c}f" points="${P(x2, y2)} ${P(x2 - ux * h - uy * h * 0.6, y2 - uy * h + ux * h * 0.6)} ${P(x2 - ux * h + uy * h * 0.6, y2 - uy * h - ux * h * 0.6)}"/>`;
  }
  const svg = (w, h, body, title) => `<svg class="rfig" viewBox="0 0 ${w} ${h}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>`;

  /** รูปตัดหลังคา · R = ค่าที่กรอก · g = RoofSimple.geom(R) */
  function section(R, g) {
    const shed = R.shape === 'shed', L = Math.max(+R.L4 || 0, 0.1), e = Math.max(+R.L3 || 0, 0), th = (+R.deg || 0) * D2R, s = +R.s || 0;
    const W = 460, H0 = 210, mL = 52, mR = 34, run = L + e, span = shed ? run : 2 * run;
    const tn = Math.tan(th), hTot = run * tn;
    const sc = Math.min((W - mL - mR) / span, 105 / Math.max(hTot, 0.01));
    const yE = 150, x0 = mL + ((W - mL - mR) - span * sc) / 2;           // ปลายชายคาซ้าย
    const X = u => x0 + u * sc, Y = v => yE - v * sc;                    // u ราบจากปลายชายคาซ้าย · v สูงจากปลายชายคา
    const top = run, yr = Y(hTot), xr = X(top), xpL = X(e), ypA = Y(e * tn);
    let b = '';
    // เสาใต้อะเส (และคานบนของเพิง)
    b += line(xpL, ypA + 4, xpL, 196, 'rf-col');
    if (!shed) b += line(X(span - e), ypA + 4, X(span - e), 196, 'rf-col'); else b += line(xr, yr + 4, xr, 196, 'rf-col');
    b += line(mL - 10, 196, W - mR + 10, 196, 'rf-gnd');
    // จันทัน
    b += `<polyline class="rf-raf" points="${P(X(0), yE)} ${P(xr, yr)}${shed ? '' : ' ' + P(X(span), yE)}"/>`;
    // แป ตามลาดทุกระยะ s (จากสันลงมา) — สูงสุด 40 ตัวต่อข้าง
    const slope = run / Math.cos(th), nP = s > 0 ? Math.min(Math.floor(slope / s + 1e-6), 40) : 0, cs = Math.cos(th), sn = Math.sin(th), pr = 3;
    const purl = (side) => { let o = ''; for (let i = 0; i <= nP; i++) { const d = i * s; if (d > slope + 1e-6) break; const u = side < 0 ? top - d * cs : top + d * cs, v = hTot - d * sn; const xx = X(u), yy = Y(v); o += `<rect class="rf-pur" x="${(xx - pr).toFixed(1)}" y="${(yy - 2 * pr - 1).toFixed(1)}" width="${2 * pr}" height="${2 * pr}" transform="rotate(${(side < 0 ? -1 : 1) * th / D2R} ${xx.toFixed(1)} ${yy.toFixed(1)})"/>`; } return o; };
    b += purl(-1); if (!shed) b += purl(1);
    // อะเส อกไก่/คานบน
    b += sq(xpL, ypA + 4, 4, 'rf-plt'); if (!shed) b += sq(X(span - e), ypA + 4, 4, 'rf-plt');
    b += sq(xr, yr + 4, 4.5, 'rf-rdg');
    b += txt(xpL + 8, ypA + 18, 'อะเส', 'rf-t', 'start');
    b += txt(xr, yr - 12, shed ? 'คานบน' : 'อกไก่', 'rf-t');
    // ป้ายแป/จันทัน ฝั่งซ้าย
    const um = top - slope * 0.55 * cs, vm = hTot - slope * 0.55 * sn;
    b += txt(X(um) - 4, Y(vm) + 16, 'จันทัน', 'rf-t', 'start');
    if (nP >= 2) {
      const d1 = s, d2 = 2 * s, ua = top - d1 * cs, va = hTot - d1 * sn, ub = top - d2 * cs, vb = hTot - d2 * sn;
      b += dim(X(ua) - sn * 14, Y(va) - cs * 14, X(ub) - sn * 14, Y(vb) - cs * 14, 's', -6);
      const i3 = Math.min(3, nP), u3 = top - i3 * s * cs, v3 = hTot - i3 * s * sn;
      b += txt(X(u3) - 8, Y(v3) - 10, 'แป', 'rf-t', 'end');
    }
    // มุม θ ที่ปลายชายคาซ้าย
    const ra = 30; b += line(X(0), yE, X(0) + ra + 10, yE, 'rf-dim');
    b += `<path class="rf-dim" d="M${P(X(0) + ra, yE)} A${ra},${ra} 0 0 0 ${P(X(0) + ra * Math.cos(th), yE - ra * Math.sin(th))}"/>` + txt(X(0) - 6, yE + 4, 'θ ' + f2(+R.deg || 0) + '°', 'rf-dl', 'end');
    // ระยะ e, L ใต้รูป
    const yd = 176;
    b += dim(X(0), yd, xpL, yd, 'e ' + f2(e), -5) + dim(xpL, yd, xr, yd, 'L ' + f2(L), -5);
    if (!shed) b += dim(xr, yd, X(span - e), yd, 'L', -5) + dim(X(span - e), yd, X(span), yd, 'e', -5);
    // h: อะเส → สัน/คานบน
    const xh = shed ? xr + 14 : xr + 16;
    b += line(xr + 6, ypA, xh + 4, ypA, 'rf-dim2') + dim(xh, ypA, xh, yr, 'h ' + f2(g && g.rise != null ? g.rise : L * tn), 10);
    // ลม: Wd กดตั้งฉาก (ข้างซ้าย) · Wu ยก (ข้างขวา หรือข้างเดียวของเพิง)
    const nrm = sideSign => ({ nx: -sn * (sideSign < 0 ? 1 : -1), ny: -cs });
    const wind = (side, down, lab) => {
      let o = ''; const n = nrm(side);
      [0.3, 0.55, 0.8].forEach(fr => { const d = slope * fr, u = side < 0 ? top - d * cs : top + d * cs, v = hTot - d * sn, xx = X(u), yy = Y(v) - 8;
        o += down ? arrow(xx + n.nx * 22, yy + n.ny * 22, xx + n.nx * 3, yy + n.ny * 3, 'rf-wd') : arrow(xx + n.nx * 3, yy + n.ny * 3, xx + n.nx * 22, yy + n.ny * 22, 'rf-wu'); });
      const d = slope * 0.8, u = side < 0 ? top - d * cs : top + d * cs, v = hTot - d * sn;
      return o + txt(X(u) + n.nx * 30, Y(v) - 8 + n.ny * 30, lab, down ? 'rf-twd' : 'rf-twu');
    };
    if (shed) b += wind(-1, true, 'Wd (Wu ทิศตรงข้าม)');
    else b += wind(-1, true, 'Wd') + wind(1, false, 'Wu');
    // น้ำหนักดิ่ง
    const fg = shed ? 0.1 : 0.14, ug = shed ? top - slope * fg * cs : top + slope * fg * cs, vg = hTot - slope * fg * sn;
    b += arrow(X(ug), Y(vg) - 46, X(ug), Y(vg) - 14, 'rf-g') + txt(X(ug) + (shed ? -5 : 5), Y(vg) - 40, 'DL SDL Lr', 'rf-tg', shed ? 'end' : 'start');
    return svg(W, H0 + 4, b, 'รูปตัดหลังคา');
  }

  /** แปลนหลังคา (ช่วงตามจริง ความยาวอาคารสมมติ ≈ 3 ช่วง Ls หรือพอให้เห็นตะเฆ่) */
  function plan(R, g) {
    const shed = R.shape === 'shed', hip = R.shape === 'hip', L = Math.max(+R.L4 || 0, 0.1), e = Math.max(+R.L3 || 0, 0);
    const D = Math.max(+R.D || 1, 0.1), s = +R.s || 0, th = (+R.deg || 0) * D2R, M = R.m || {};
    const Ls = Math.max(+((M.plate && M.plate.L) || (M.ridge && M.ridge.L) || 3), 0.5);
    const half = shed ? L + e : L + e, wid = shed ? L + e : 2 * (L + e);
    let nb = 3; if (hip) nb = Math.max(3, Math.ceil((2 * (L + e) + Ls) / Ls));
    const len = nb * Ls + 2 * (hip ? e : 0);
    const W = 460, H0 = 230, m = 34, sc = Math.min((W - 2 * m) / len, (H0 - 60) / wid);
    const x0 = (W - len * sc) / 2, y0 = 22;
    const X = u => x0 + u * sc, Y = v => y0 + v * sc;              // u ตามยาว (ซ้าย→ขวา) · v ตามขวาง (บน→ล่าง) จากขอบชายคา
    let b = '';
    // ขอบชายคา + แนวอะเส
    b += `<rect class="rf-eave" x="${X(0).toFixed(1)}" y="${Y(0).toFixed(1)}" width="${(len * sc).toFixed(1)}" height="${(wid * sc).toFixed(1)}"/>`;
    const ex = hip ? e : 0, vA = shed ? wid - e : e, vB = shed ? null : wid - e;    // แนวอะเส (เพิง: ด้านล่าง = ชายคาต่ำ)
    const plates = [vA].concat(vB != null ? [vB] : []);
    plates.forEach(v => { b += line(X(ex), Y(v), X(len - ex), Y(v), 'rf-pltl'); });
    if (hip) { b += line(X(e), Y(e), X(e), Y(wid - e), 'rf-pltl') + line(X(len - e), Y(e), X(len - e), Y(wid - e), 'rf-pltl'); }
    // สัน / คานบน
    const vR = shed ? 0 : half, uR0 = hip ? half : 0, uR1 = hip ? len - half : len;
    // จันทัน: ทุกระยะ D ตามยาว (ปั้นหยา: จันทันพรางสั้นลงถึงตะเฆ่)
    const nR = Math.min(Math.floor(len / D + 1e-6), 80);
    for (let i = 0; i <= nR; i++) {
      const u = i * D; if (u > len + 1e-6) break;
      if (shed) { b += line(X(u), Y(0), X(u), Y(wid), 'rf-rafl'); continue; }
      const reach = hip ? Math.min(half, u, len - u) : half;
      if (reach <= 1e-6) continue;
      b += line(X(u), Y(0), X(u), Y(reach), 'rf-rafl') + line(X(u), Y(wid), X(u), Y(wid - reach), 'rf-rafl');
    }
    // แป: ทุกระยะ s ตามลาด = s·cosθ ในแปลน (ขนานสัน)
    const sp = s * Math.cos(th);
    if (sp > 0) {
      const n = Math.min(Math.floor(half / sp + 1e-6), 40);
      for (let i = 0; i <= n; i++) {
        const dv = i * sp; if (dv > half + 1e-6) break;
        const vs = shed ? [dv] : [half - dv, half + dv];
        vs.forEach(v => { const dd = hip ? Math.min(v, wid - v) : 0; if (hip && dd <= 1e-6) return; b += line(X(dd), Y(v), X(len - dd), Y(v), 'rf-purl'); });
      }
    }
    if (!shed) b += line(X(uR0), Y(vR), X(uR1), Y(vR), 'rf-rdgl'); else b += line(X(0), Y(0), X(len), Y(0), 'rf-rdgl');
    if (hip) { b += line(X(0), Y(0), X(uR0), Y(vR), 'rf-hipl') + line(X(0), Y(wid), X(uR0), Y(vR), 'rf-hipl') + line(X(len), Y(0), X(uR1), Y(vR), 'rf-hipl') + line(X(len), Y(wid), X(uR1), Y(vR), 'rf-hipl'); }
    // เสา: ทุก Ls ตามแนวอะเส (และคานบนของเพิง)
    const posts = []; for (let i = 0; i <= nb; i++) posts.push((hip ? e : 0) + i * Ls);
    const postRows = plates.concat(shed ? [0] : []);
    postRows.forEach(v => posts.forEach(u => { if (u <= len + 1e-6) b += sq(X(u), Y(v), 3.2, 'rf-post'); }));
    // ป้าย
    const vlab = plates[plates.length - 1];
    b += txt(X(len) + 4, Y(vlab) + 4, 'อะเส', 'rf-t', 'start');
    b += txt(X(len) + 4, Y(shed ? 0 : vR) + 4, shed ? 'คานบน' : 'อกไก่', 'rf-t', 'start');
    if (hip) b += txt(X(half * 0.45) + 6, Y(half * 0.45) - 2, 'ตะเฆ่สัน', 'rf-t', 'start');
    // ระยะ D (ระหว่างจันทัน 2 ตัว ใต้ขอบชายคาล่าง) · Ls ระหว่างเสา · s ระหว่างแป
    const yb = Y(wid) + 14, uD = hip ? Math.ceil(e / D + 1) * D : D;
    b += dim(X(uD), yb, X(uD + D), yb, 'D ' + f2(D), 9);
    b += txt(X(uD + D) + 6, yb + 4, 'จันทัน', 'rf-t', 'start');
    const ul = posts[0], vl = Y(vlab) - 10;
    if (nb >= 1) b += dim(X(ul + Ls), vl, X(ul + 2 * Ls > len ? ul + Ls : ul + 2 * Ls), vl, 'Ls ' + f2(Ls), -5);
    if (sp > 0 && half / sp >= 2) {
      const xs = X(len) - (hip ? half * sc + 18 : 18), v1 = shed ? sp : half - sp, v2 = shed ? 2 * sp : half - 2 * sp;
      b += dim(xs, Y(v1), xs, Y(v2), 's', -8) + txt(xs - 14, Y(v2) - 4, 'แป', 'rf-t', 'end');
    }
    b += txt(X(0), Y(0) - 7, 'ขอบชายคา', 'rf-t2', 'start');
    return svg(W, H0, b, 'แปลนหลังคา');
  }

  /** รูปหน้าตัดเล็ก (ไอคอน) ตามตระกูล */
  function secIcon(fam) {
    const c = 'rf-sec', W = 26;
    const pth = {
      CL: 'M19 5 H6 V21 H19 M19 5 V9 M19 21 V17',
      C2: 'M12 5 H4 V21 H12 M12 5 V8 M12 21 V18 M14 5 H22 V21 H14 M14 5 V8 M14 21 V18',
      BOX: 'M5 5 H21 V21 H5 Z',
      CH: 'M19 5 H7 V21 H19',
      WF: 'M5 5 H21 M13 5 V21 M5 21 H21',
      I: 'M8 5 H18 M13 5 V21 M8 21 H18',
      L: 'M6 4 V21 H21'
    }[fam];
    const body = fam === 'PIPE' ? `<circle class="${c}" cx="13" cy="13" r="8"/>` : `<path class="${c}" d="${pth || ''}"/>`;
    return `<svg class="rf-icon" viewBox="0 0 ${W} ${W}" aria-hidden="true">${body}</svg>`;
  }

  const api = { section, plan, secIcon };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.SimpFig = api;
})(typeof self !== 'undefined' ? self : this);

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

  /** รูปบอกค่ากรอกกำแพงกันดิน (หน้าอย่างง่าย 29 พ.ย. 2569) · x = ค่าที่กรอก {H, Hs, tw, tb, B1, B2 (รวมผนัง), Df (ดินหน้า · ว่าง = หลังฐาน), hw, q, beta}
   *  dr = ระบายน้ำ {z1, z2, gt, gh} (ไม่บังคับ) · ป้ายใช้ตัวย่อเดียวกับหัวตาราง */
  function retain(x, dr) {
    const num = (v, d) => { const n = +v; return isFinite(n) && v !== '' && v !== null && v !== undefined ? n : d; };
    const H = Math.max(num(x.H, 3), 0.3), tb = Math.min(Math.max(num(x.tb, 0.4), 0.05), H - 0.1), tw = Math.max(num(x.tw, 0.25), 0.05), B1 = Math.max(num(x.B1, 0.8), 0);
    const B2 = Math.max(num(x.B2, 1.8), tw), Hs = Math.min(Math.max(num(x.Hs, H), tb), H), hw = Math.min(Math.max(num(x.hw, 0), 0), Hs), q = num(x.q, 0), beta = Math.min(Math.max(num(x.beta, 0), 0), 40);
    const zf = num(x.Df, 0) > 0 ? Math.min(+x.Df, Hs) : tb, B = B1 + B2, ext = 0.6;          // ext = ดินหลังเลยปลายส้นในรูป
    const W = 460, H0 = 300, mL = 70, mR = 92, mT = 40, mB = 56, rise = (B2 - tw + ext) * Math.tan(beta * D2R);
    const sc = Math.min((W - mL - mR) / (B + ext + 0.5), (H0 - mT - mB) / (Math.max(H, Hs + rise) + 0.05));
    const x0 = mL + 0.5 * sc, yB = H0 - mB, X = u => x0 + u * sc, Y = v => yB - v * sc, xw = B1, xb = B1 + tw;
    let b = '';
    // ดินหลัง (ส้น) + ดินถมเอียง β
    b += `<polygon class="rf-soil" points="${P(X(xb), Y(tb))} ${P(X(xb), Y(Hs))} ${P(X(B + ext), Y(Hs + rise))} ${P(X(B + ext), Y(tb))} ${P(X(B), Y(tb))}"/>`;
    b += `<polygon class="rf-soil" points="${P(X(B), Y(0))} ${P(X(B), Y(tb))} ${P(X(B + ext), Y(tb))} ${P(X(B + ext), Y(0))}"/>`;
    b += line(X(xb), Y(Hs), X(B + ext), Y(Hs + rise), 'rf-gnd');
    // ดินหน้า (ปลายเท้า) ที่ Df
    if (zf > 0) { b += `<polygon class="rf-soil" points="${P(X(-0.5), Y(0))} ${P(X(-0.5), Y(zf))} ${P(X(xw), Y(zf))} ${P(X(xw), Y(Math.min(zf, tb)))} ${P(X(0), Y(Math.min(zf, tb)))} ${P(X(0), Y(0))}"/>`; b += line(X(-0.5), Y(zf), X(xw), Y(zf), 'rf-gnd'); }
    // หินกรอง
    if (dr && dr.gt > 0 && dr.gh > 0) b += `<rect class="rf-gravel" x="${X(xb).toFixed(1)}" y="${Y(tb + dr.gh).toFixed(1)}" width="${(Math.min(dr.gt, B2 - tw + ext) * sc).toFixed(1)}" height="${(dr.gh * sc).toFixed(1)}"/>`;
    // คอนกรีต: ฐาน + ผนัง
    b += `<polygon class="rf-con" points="${P(X(0), Y(0))} ${P(X(B), Y(0))} ${P(X(B), Y(tb))} ${P(X(xb), Y(tb))} ${P(X(xb), Y(H))} ${P(X(xw), Y(H))} ${P(X(xw), Y(tb))} ${P(X(0), Y(tb))}"/>`;
    // รูระบาย
    if (dr) [dr.z1, dr.z2].filter(z => z !== null && z !== undefined && z < H).forEach(z => { b += line(X(xw) - 4, Y(z) + 2, X(xb) + 4, Y(z) - 2, 'rf-weep'); });
    // น้ำ
    if (hw > 0) { b += line(X(xb), Y(hw), X(B + ext), Y(hw), 'rf-wat'); b += `<polygon class="rf-watf" points="${P(X(B + ext * 0.5), Y(hw))} ${P(X(B + ext * 0.5) - 5, Y(hw) - 7)} ${P(X(B + ext * 0.5) + 5, Y(hw) - 7)}"/>`; }
    // น้ำหนักบนดิน q
    if (q > 0) { const n = 4; for (let i = 0; i < n; i++) { const u = xb + 0.15 + (B + ext - xb - 0.3) * i / (n - 1), v = Hs + (u - xb) * Math.tan(beta * D2R); b += arrow(X(u), Y(v) - 22, X(u), Y(v) - 3, 'rf-g'); }
      b += txt(X((xb + B + ext) / 2), Y(Hs + rise) - 28, 'q ' + f2(q) + ' กก./ตร.ม.', 'rf-tg'); }
    if (beta > 0) b += txt(X(B + ext) + 4, Y(Hs + rise) + 4, 'β ' + f2(beta) + '°', 'rf-t', 'start');
    // ระยะ
    b += dim(X(0) - 40, Y(0), X(0) - 40, Y(H), 'H ' + f2(H), -8);
    if (zf > 0 && Math.abs(zf - tb) > 1e-6 || num(x.Df, 0) > 0) b += dim(X(0) - 16, Y(0), X(0) - 16, Y(zf), 'Df ' + f2(zf), -8);
    b += dim(X(B + ext) + 22, Y(0), X(B + ext) + 22, Y(Hs), 'Hs ' + f2(Hs), 9);
    if (hw > 0) b += dim(X(B + ext) + 58, Y(0), X(B + ext) + 58, Y(hw), 'hw ' + f2(hw), 9);
    b += dim(X(xw), Y(H) - 12, X(xb), Y(H) - 12, 'tw ' + f2(tw), -6);
    b += dim(X(B) + 10, Y(0), X(B) + 10, Y(tb), '', 0) + txt(X(B) + 14, Y(tb / 2) + 4, 'tb ' + f2(tb), 'rf-dl', 'start');
    if (B1 > 0) b += dim(X(0), yB + 16, X(xw), yB + 16, 'B1 ' + f2(B1), 13);
    b += dim(X(xw), yB + 16, X(B), yB + 16, 'B2 ' + f2(B2), 13);
    b += txt(X(B + ext) - 4, Y(Hs + rise) + 14, 'ดินหลัง', 'rf-t2', 'end') + (zf > 0 ? txt(X(-0.5) + 2, Y(zf) - 5, 'ดินหน้า', 'rf-t2', 'start') : '');
    if (dr && dr.gt > 0 && dr.gh > 0) b += txt(X(xb) + 4, Y(tb + dr.gh) - 4, 'หินกรอง', 'rf-t2', 'start');
    b += txt(W / 2, H0 - 6, 'B2 รวมความหนาผนัง · H วัดจากท้องฐาน · Df = ดินหน้าเหนือท้องฐาน (ว่าง = หลังฐาน) · หน่วย ม.', 'rf-t2');
    return svg(W, H0, b, 'ค่าที่กรอก กำแพงกันดิน');
  }

  /** รูปบอกค่ากรอกฐานเข็ม: แปลน (เข็ม ระยะ Dn ตอม่อ bx by ขนาดฐาน) + รูปตัด (t Df ตอม่อ เข็มยาว)
   *  g = {n, auto (จำนวนอัตโนมัติ), Dnx, Dny, pts [[x,y]], poly (รูปฐาน = RcFig.pcPoly), w, bored, Bx, By, side, height, bx, by, t, Df, len, est (ขนาดฐานประมาณ ยังไม่ได้คำนวณ)} */
  function pile(g) {
    const W = 460, H0 = 262, n = g.n, w = Math.max(+g.w || 0.3, 0.05), tri = n === 3;
    const Bx = tri ? g.side : g.Bx, By = tri ? g.height : g.By;
    // แปลน (ซ้าย)
    const pw = 210, ph = 190, sc = Math.min((pw - 60) / Math.max(Bx, 0.3), (ph - 60) / Math.max(By, 0.3)), cx = 20 + pw / 2, cy = 20 + ph / 2 - 6;
    const X = u => cx + u * sc, Y = v => cy - v * sc;
    let b = '';
    if (g.poly && g.poly.length) b += `<polygon class="rf-con" points="${g.poly.map(([u, v]) => P(X(u), Y(v))).join(' ')}"/>`;
    else b += `<rect class="rf-con" x="${X(-Bx / 2).toFixed(1)}" y="${Y(By / 2).toFixed(1)}" width="${(Bx * sc).toFixed(1)}" height="${(By * sc).toFixed(1)}"/>`;
    (g.pts || []).forEach(([u, v]) => { b += g.bored ? `<circle class="rf-pile" cx="${X(u).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="${(w / 2 * sc).toFixed(1)}"/>` : `<rect class="rf-pile" x="${(X(u) - w / 2 * sc).toFixed(1)}" y="${(Y(v) - w / 2 * sc).toFixed(1)}" width="${(w * sc).toFixed(1)}" height="${(w * sc).toFixed(1)}"/>`; });
    b += `<rect class="rf-ped" x="${X(-g.bx / 2).toFixed(1)}" y="${Y(g.by / 2).toFixed(1)}" width="${(g.bx * sc).toFixed(1)}" height="${(g.by * sc).toFixed(1)}"/>`;
    const P0 = (g.pts || [])[0], P1 = (g.pts || []).find(([u, v]) => P0 && Math.abs(v - P0[1]) < 1e-6 && u > P0[0] + 1e-6), P2 = (g.pts || []).find(([u, v]) => P0 && Math.abs(u - P0[0]) < 1e-6 && v > P0[1] + 1e-6);
    if (P0 && P1) b += dim(X(P0[0]), Y(Math.min(-By / 2, P0[1] - w)) + 12, X(P1[0]), Y(Math.min(-By / 2, P0[1] - w)) + 12, 'Dn ' + f2(P1[0] - P0[0]), 12);
    if (P0 && P2) b += dim(X(-Bx / 2) - 12, Y(P0[1]), X(-Bx / 2) - 12, Y(P2[1]), 'Dn ' + f2(P2[1] - P0[1]), -8);
    b += txt(14, 16, (g.auto ? 'จำนวนเข็ม อัตโนมัติ → ' : '') + n + ' ต้น · ' + (tri ? 'สามเหลี่ยมด้าน ' + f2(Bx) : f2(Bx) + '×' + f2(By)) + (g.est ? ' (ประมาณ)' : '') + ' · ตอม่อ ' + f2(g.bx) + '×' + f2(g.by), 'rf-t', 'start');
    // รูปตัด (ขวา)
    const sx0 = 260, sw = 180, t = Math.max(+g.t || 0.5, 0.1), Df = Math.max(+g.Df || t, t), ped = Math.max(Df - t, 0), sv = Math.min((sw - 40) / Math.max(Bx, 0.3), 120 / (Df + 0.9));
    const yG = 46, Xs = u => sx0 + sw / 2 + u * sv, Ys = v => yG + v * sv;   // v = ลึกจากผิวดิน
    b += line(sx0 - 6, yG, sx0 + sw + 6, yG, 'rf-gnd') + txt(sx0 + sw + 4, yG - 4, 'ผิวดิน · รูปด้าน', 'rf-t2', 'end');
    b += `<rect class="rf-con" x="${Xs(-Bx / 2).toFixed(1)}" y="${Ys(Df - t).toFixed(1)}" width="${(Bx * sv).toFixed(1)}" height="${(t * sv).toFixed(1)}"/>`;
    if (ped > 0) b += `<rect class="rf-con" x="${Xs(-g.bx / 2).toFixed(1)}" y="${Ys(-0.1).toFixed(1)}" width="${(g.bx * sv).toFixed(1)}" height="${((ped + 0.1) * sv).toFixed(1)}"/>`;
    const us = [...new Set((g.pts || []).map(([u]) => Math.round(u * 1000) / 1000))], pl = 0.75;
    us.forEach(u => { b += `<rect class="rf-pile" x="${(Xs(u) - w / 2 * sv).toFixed(1)}" y="${Ys(Df - 0.075).toFixed(1)}" width="${(w * sv).toFixed(1)}" height="${((pl + 0.075) * sv).toFixed(1)}"/>`; b += line(Xs(u) - w / 2 * sv - 3, Ys(Df + pl) + 4, Xs(u) + w / 2 * sv + 3, Ys(Df + pl) - 4, 'rf-dim'); });
    b += txt(sx0 + sw / 2, Ys(Df + pl) + 16, 'เข็มยาว ' + f2(+g.len || 0) + ' ม. (ตัดแสดง)', 'rf-t2');
    b += dim(Xs(-Bx / 2) - 12, Ys(0), Xs(-Bx / 2) - 12, Ys(Df), 'Df ' + f2(Df), -8);
    b += dim(Xs(Bx / 2) + 10, Ys(Df - t), Xs(Bx / 2) + 10, Ys(Df), '', 0) + txt(Xs(Bx / 2) + 14, Ys(Df - t / 2) + 4, 't ' + f2(t), 'rf-dl', 'start');
    b += txt(W / 2, H0 - 20, 'Df = ผิวดินถึงท้องฐาน · Dn = ระยะศูนย์เข็ม (ว่าง = 3 เท่าขนาดเข็ม)', 'rf-t2') + txt(W / 2, H0 - 6, 'ขนาดฐานคิดจากระยะเข็ม + ขอบ 1.3D + หุ้ม · หน่วย ม.', 'rf-t2');
    return svg(W, H0, b, 'ค่าที่กรอก ฐานเข็ม');
  }

  const api = { section, plan, secIcon, retain, pile };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.SimpFig = api;
})(typeof self !== 'undefined' ? self : this);

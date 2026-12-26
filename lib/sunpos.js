/*! sunpos.js — ตำแหน่งดวงอาทิตย์และความสว่างท้องฟ้าตามเวลา (โหมดแสงตามเวลาในหน้าโมเดล 3D)
 * ตำแหน่ง: สมการ NOAA Solar Calculator (คลาดเคลื่อนไม่เกินราว 0.1° ในช่วงปีปัจจุบัน) · เวลาไทย UTC+7
 * ความสว่าง: สมการท้องฟ้ามาตรฐาน IES (ฟ้าใส / เมฆบางส่วน / ครึ้ม) หน่วยกิโลลักซ์ — ค่าประมาณ ไม่ใช่ค่าวัด
 */
(function (root) {
  'use strict';
  const R = Math.PI / 180, UDON = { lat: 17.41, lon: 102.79, tz: 7 };   // ตัวเมืองอุดรธานี
  /** @param date 'YYYY-MM-DD' · hour = เวลาท้องถิ่น (ทศนิยม) → { az, alt } องศา · az ตามเข็มจากทิศเหนือ */
  function position(date, hour, at) {
    const { lat, lon, tz } = Object.assign({}, UDON, at || {}), [y, mo, d] = String(date).split('-').map(Number);
    const T = (Date.UTC(y, mo - 1, d) / 864e5 + 2440587.5 + (hour - tz) / 24 - 2451545) / 36525;
    const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360, M = 357.52911 + T * (35999.05029 - 0.0001537 * T), e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
    const C = Math.sin(M * R) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * R) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * R) * 0.000289;
    const om = 125.04 - 1934.136 * T, lam = L0 + C - 0.00569 - 0.00478 * Math.sin(om * R);
    const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om * R);
    const dec = Math.asin(Math.sin(eps * R) * Math.sin(lam * R)), yy = Math.tan(eps * R / 2) ** 2;
    const eot = 4 / R * (yy * Math.sin(2 * L0 * R) - 2 * e * Math.sin(M * R) + 4 * e * yy * Math.sin(M * R) * Math.cos(2 * L0 * R) - 0.5 * yy * yy * Math.sin(4 * L0 * R) - 1.25 * e * e * Math.sin(2 * M * R));
    const ha = ((hour * 60 + eot + 4 * lon - 60 * tz) / 4 - 180) * R, la = lat * R;
    const sa = Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha), h0 = Math.asin(Math.max(-1, Math.min(1, sa))) / R;
    const az = (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) / R + 180 + 360) % 360;
    // หักเหของบรรยากาศ
    const t = Math.tan(h0 * R), rf = h0 > 85 ? 0 : h0 > 5 ? 58.1 / t - 0.07 / t ** 3 + 0.000086 / t ** 5 : h0 > -0.575 ? 1735 + h0 * (-518.2 + h0 * (103.4 + h0 * (-12.79 + h0 * 0.711))) : -20.772 / t;
    return { az, alt: h0 + rf / 3600 };
  }
  /** เวลาขึ้น / ตก (ชั่วโมงทศนิยม · ขอบบนดวงอาทิตย์แตะขอบฟ้า) */
  function riseSet(date, at) {
    const f = h => position(date, h, at).alt + 0.267, cross = (a, b) => { for (let k = 0; k < 30; k++) { const c = (a + b) / 2; if (f(a) * f(c) <= 0) b = c; else a = c; } return (a + b) / 2; };
    return { rise: cross(3, 12), set: cross(12, 21) };
  }
  /** ความสว่าง (klx): dn = แดดตรงตั้งฉากลำแสง · sky = แสงฟ้าบนพื้นราบ */
  function illuminance(alt, weather) {
    if (alt <= 0) return { dn: 0, sky: Math.max(2e-4, (weather === 'overcast' ? 0.3 : 0.8) * 10 ** (0.4 * alt)) };   // แสงสนธยา → กลางคืน
    const s = Math.sin(alt * R), am = 1 / (s + 0.50572 * (alt + 6.07995) ** -1.6364);
    if (weather === 'overcast') return { dn: 0, sky: 0.3 + 21 * s };
    if (weather === 'partly') return { dn: 127.5 * Math.exp(-0.8 * am), sky: 0.3 + 45 * s };
    return { dn: 127.5 * Math.exp(-0.21 * am), sky: 0.8 + 15.5 * Math.sqrt(s) };
  }
  /** ทิศดวงอาทิตย์ในพิกัด .bm.json [X, Y, Z] · yb = แกน +Y ของแบบชี้ไปกี่องศาจากทิศเหนือ (ตามเข็ม) */
  function vector(p, yb) { const b = (p.az - (yb || 0)) * R, c = Math.cos(p.alt * R); return [Math.sin(b) * c, Math.cos(b) * c, Math.sin(p.alt * R)]; }
  const DIR = ['เหนือ', 'ตะวันออกเฉียงเหนือ', 'ตะวันออก', 'ตะวันออกเฉียงใต้', 'ใต้', 'ตะวันตกเฉียงใต้', 'ตะวันตก', 'ตะวันตกเฉียงเหนือ'];
  const dirName = b => DIR[Math.round((((b % 360) + 360) % 360) / 45) % 8];
  const api = { UDON, position, riseSet, illuminance, vector, dirName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SunPos = api;
})(typeof self !== 'undefined' ? self : this);

/*! lightvol.js — แสงธรรมชาติกระจายในอาคาร (โหมดแสงตามเวลา) · รันใน Web Worker ได้ (ไฟล์เดียวกัน)
 * แบ่งอาคารเป็นช่องลูกบาศก์ → ยิงรังสีจากทุกช่องอากาศครั้งเดียว จำผิวที่ชน → แสงฟ้า แสงแดดสะท้อน และโคมไฟ
 * สะท้อนหลายรอบจากตารางเดิม เปลี่ยนเวลา = คำนวณใหม่เฉพาะแสงแดดสะท้อน
 * พิกัดของ three (x, y ขึ้น, z) · หน่วย klx · ด้านรับแสง 6 ทิศ: 0 +x · 1 −x · 2 +y · 3 −y · 4 +z · 5 −z
 * ข้อจำกัด: สีผนังใช้ความสว่างอย่างเดียว ช่องลูกบาศก์ 15–40 ซม. ช่องเปิดเล็กกว่านั้นได้แสงไม่ครบ = ค่าประมาณ
 */
(function (root) {
  'use strict';
  const ND = 64, NS = 192, NRM = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const fib = n => Array.from({ length: n }, (_, k) => { const y = 1 - (2 * k + 1) / n, r = Math.sqrt(1 - y * y), a = k * Math.PI * (3 - Math.sqrt(5)) + 0.37; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  // น้ำหนักรับแสงแต่ละด้าน: แสงสม่ำเสมอ L = 1/π ทุกทิศ → ความสว่าง 1
  const weights = D => { const n = D.length, w = new Float32Array(n * 6); for (let f = 0; f < 6; f++) { let s = 0; for (let d = 0; d < n; d++) s += (w[d * 6 + f] = Math.max(0, D[d][0] * NRM[f][0] + D[d][1] * NRM[f][1] + D[d][2] * NRM[f][2])); for (let d = 0; d < n; d++) w[d * 6 + f] /= s; } return w; };
  const DIRS = fib(ND), W = weights(DIRS), SDIR = fib(NS), SW = weights(SDIR);
  const hash = (a, b, c) => { let h = Math.imul(a, 73856093) ^ Math.imul(b + 1, 19349663) ^ Math.imul(c + 7, 83492791); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  const HB = new Uint32Array(1), HF = new Float32Array(HB.buffer);
  function half(v) { if (v < 6e-8) return 0; if (v > 65000) return 0x7bff; HF[0] = v; const x = HB[0], e = ((x >>> 23) & 255) - 112; return e <= 0 ? Math.round(v * 16777216) : (e << 10) | ((x >>> 13) & 1023); }

  /** @param o { min, max, gl, tri: Float32Array (9 ค่า/สามเหลี่ยม), alb, lt: ต่อสามเหลี่ยม (lt = แสงผ่าน 0–1), lamps: [{p, lm}], budget } */
  class Vol {
    constructor(o) {
      const sz = o.max.map((v, i) => v - o.min[i]), h = Math.max(0.15, Math.min(0.4, Math.cbrt(sz[0] * sz[1] * sz[2] / (o.budget || 150000))));
      this.h = h; this.o = [o.min[0], o.gl - h, o.min[2]]; this.gAlb = o.gAlb || 0.25;
      this.n = [Math.ceil(sz[0] / h), Math.ceil((o.max[1] - this.o[1]) / h), Math.ceil(sz[2] / h)];
      const [nx, ny, nz] = this.n, N = this.N = nx * ny * nz; this.solid = new Uint8Array(N); this.alb = new Float32Array(N); this.lt = new Float32Array(N);
      this._voxelize(o); for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const i = x + nx * ny * z; this.solid[i] = 1; this.alb[i] = this.gAlb; this.lt[i] = 0; }
      // ช่องว่างใต้พื้นอาคาร (ดินถึงท้องพื้น ไม่เกิน 0.60) = ทึบ ไม่ให้แสงใต้พื้นรั่วขึ้นมาที่โคนผนัง
      for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const b = x + nx * ny * z; let y = 1; while (y < ny && y * h <= 0.6 + h && !this.solid[b + nx * y]) y++;
        if (y < ny && y > 1 && this.solid[b + nx * y] && this.lt[b + nx * y] <= 0 && (y - 1) * h <= 0.6) for (let k = 1; k < y; k++) { this.solid[b + nx * k] = 1; this.alb[b + nx * k] = this.gAlb; } }
      let top = 0; for (let i = 0; i < N; i++) if (this.solid[i]) top = Math.max(top, Math.floor(i / nx) % ny); this.top = top;   // เหนือระดับนี้ไม่มีอะไรบัง
      this._trace(); this.lamps = o.lamps || [];
      const sd = this._skyDirect(); this.sky = this._iterate(null, sd, null, 5);   // แสงฟ้า 1 klx บนพื้นราบ
      for (let i = 0; i < sd.length; i++) this.sky[i] += sd[i];
      const ld = this._lampDirect(); this.lamp = ld ? this._iterate(null, ld, null, 4) : null;
      if (ld) for (let i = 0; i < ld.length; i++) this.lamp[i] += ld[i];
      this.sun = null;
    }
    _voxelize(o) {
      const { h, n: [nx, ny, nz], o: O } = this, T = o.tri, cnt = new Uint16Array(this.N), st = h * 0.5;
      for (let t = 0; t < T.length / 9; t++) {
        const k = t * 9, a = [T[k], T[k + 1], T[k + 2]], u = [T[k + 3] - a[0], T[k + 4] - a[1], T[k + 5] - a[2]], v = [T[k + 6] - a[0], T[k + 7] - a[1], T[k + 8] - a[2]];
        const m = Math.max(1, Math.ceil(Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2])) / st));
        for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) {
          const p = i / m, q = j / m, x = Math.floor((a[0] + u[0] * p + v[0] * q - O[0]) / h), y = Math.floor((a[1] + u[1] * p + v[1] * q - O[1]) / h), z = Math.floor((a[2] + u[2] * p + v[2] * q - O[2]) / h);
          if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
          const c = x + nx * (y + ny * z), lt = o.lt ? o.lt[t] : 0;
          if (!this.solid[c]) { this.solid[c] = 1; this.lt[c] = lt; } else if (lt < this.lt[c]) this.lt[c] = lt;
          if (cnt[c] < 65000) { this.alb[c] += (o.alb[t] - this.alb[c]) / ++cnt[c]; }
        }
      }
    }
    /** เดินรังสีจากกลางช่อง i ทิศ d → รหัสช่องก่อนชน*8+ด้านที่ชน · −1 ฟ้า · −2 พื้นดินนอกขอบ */
    _ray(i, dx, dy, dz, tag, soft) {
      const n = this.n, nx = n[0], ny = n[1], nz = n[2], nxy = nx * ny, top = this.top, S = this.solid, LT = this.lt, sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
      const ax = dx ? 1 / Math.abs(dx) : 1e9, ay = dy ? 1 / Math.abs(dy) : 1e9, az = dz ? 1 / Math.abs(dz) : 1e9;
      let z = (i / nxy) | 0, y = ((i - z * nxy) / nx) | 0, x = i % nx, tx = ax / 2, ty = ay / 2, tz = az / 2, c = i, f; this.pass = 1;
      for (;;) {
        const p = c;
        if (tx < ty && tx < tz) { x += sx; tx += ax; if (x < 0 || x >= nx) break; c += sx; f = sx > 0 ? 1 : 0; }
        else if (ty < tz) { y += sy; ty += ay; if (y < 0 || (sy > 0 && y > top)) break; c += sy * nx; f = sy > 0 ? 3 : 2; }
        else { z += sz; tz += az; if (z < 0 || z >= nz) break; c += sz * nxy; f = sz > 0 ? 5 : 4; }
        if (soft && S[c] && LT[c] > 0) { if (LT[p] <= 0) this.pass *= LT[c]; continue; }   // แดดตรง: หรี่ตามความโปร่ง ไม่สุ่ม
        if (S[c] && (LT[c] <= 0 || (LT[p] <= 0 && hash(i, tag, c) >= LT[c]))) return p * 8 + f;   // ช่องโปร่งติดกัน = แผ่นเดียวกัน คิดครั้งเดียว
      }
      return dy < 0 ? -2 : -1;
    }
    _trace() {
      const N = this.N, S = this.solid, LT = this.lt, air = this.air = []; for (let i = 0; i < N; i++) if (!S[i] || LT[i] > 0) air.push(i);
      const H = this.hits = new Int32Array(air.length * ND);
      for (let a = 0; a < air.length; a++) for (let d = 0; d < ND; d++) H[a * ND + d] = this._ray(air[a], DIRS[d][0], DIRS[d][1], DIRS[d][2], d);
      const [nx, ny] = this.n; this.off = [-1, 1, -nx, nx, -nx * ny, nx * ny];   // ช่องที่ชน = ช่องก่อนชน + off[ด้าน]
    }
    /** ฟ้าที่มองเห็นจากแต่ละช่อง (192 ทิศ ละเอียดกว่าตารางสะท้อน เพราะช่องเปิดเป็นเป้าเล็ก) */
    _skyDirect() {
      const out = new Float32Array(this.N * 6), g = this.gAlb;
      const top = this.top, nx = this.n[0], ny = this.n[1];
      for (const i of this.air) for (let d = 0; d < NS; d++) { if (SDIR[d][1] > 0 && Math.floor(i / nx) % ny >= top) { for (let f = 0; f < 6; f++) out[i * 6 + f] += SW[d * 6 + f]; continue; } const r = SDIR[d], h = this._ray(i, r[0], r[1], r[2], 0, true); if (h >= 0) continue; const L = (h === -1 ? 1 : g) * this.pass; for (let f = 0; f < 6; f++) out[i * 6 + f] += L * SW[d * 6 + f]; }
      return this._smooth(out);
    }
    /** แสงสะท้อนรวมหลายรอบ · sun = { dir, vis: แดดตรงต่อช่อง (klx ตั้งฉาก), dn } · add = แสงตรงอื่นต่อด้าน · E0 = ค่าเริ่ม */
    _iterate(sun, add, E0, nit) {
      const { air, hits: H, alb, off, N } = this, s = sun && sun.dir, D = sun && sun.vis, ns = s ? NRM.map(n => Math.max(0, n[0] * s[0] + n[1] * s[1] + n[2] * s[2])) : null;
      let E = E0 || new Float32Array(N * 6), F = new Float32Array(N * 6); const gnd = s ? this.gAlb * ns[2] * sun.dn : 0;   // ดินนอกขอบที่โดนแดด
      for (let it = 0; it < nit; it++) {
        for (let a = 0; a < air.length; a++) {
          const b = a * ND, o = air[a] * 6; let e0 = 0, e1 = 0, e2 = 0, e3 = 0, e4 = 0, e5 = 0;
          for (let d = 0; d < ND; d++) {
            const h = H[b + d]; let L;
            if (h >= 0) { const p = h >> 3, f = h & 7; L = E[p * 6 + f]; if (s) L += D[p] * ns[f]; if (add) L += add[p * 6 + f]; L *= alb[p + off[f]]; } else L = h === -1 ? 0 : gnd;
            if (L === 0) continue; const w = d * 6; e0 += L * W[w]; e1 += L * W[w + 1]; e2 += L * W[w + 2]; e3 += L * W[w + 3]; e4 += L * W[w + 4]; e5 += L * W[w + 5];
          }
          F[o] = e0; F[o + 1] = e1; F[o + 2] = e2; F[o + 3] = e3; F[o + 4] = e4; F[o + 5] = e5;
        }
        const t = E; E = F; F = t;
      }
      return this._smooth(E);
    }
    /** เกลี่ยกับช่องอากาศข้างเคียง (ไม่ข้ามผนัง) ลดรอยด่างจากจำนวนรังสีจำกัด */
    _smooth(E) {
      const { air, solid: S, lt: LT, off, n: [nx, ny, nz] } = this, nxy = nx * ny; let F = new Float32Array(E.length);
      for (let k = 0; k < 4; k++) {
        for (const i of air) {
          const x = i % nx, y = ((i / nx) | 0) % ny, z = (i / nxy) | 0, o = i * 6, ok = [x > 0, x < nx - 1, y > 0, y < ny - 1, z > 0, z < nz - 1]; let w = 2; for (let f = 0; f < 6; f++) F[o + f] = E[o + f] * 2;
          for (let q = 0; q < 6; q++) { if (!ok[q]) continue; const j = i + off[q]; if (S[j] && LT[j] <= 0) continue; w++; for (let f = 0; f < 6; f++) F[o + f] += E[j * 6 + f]; }
          for (let f = 0; f < 6; f++) F[o + f] /= w;
        }
        const t = E; E = F; F = t;
      }
      return E;
    }
    _center(i) { const [nx, ny] = this.n, z = Math.floor(i / (nx * ny)), y = Math.floor((i - z * nx * ny) / nx); return [this.o[0] + (i % nx + 0.5) * this.h, this.o[1] + (y + 0.5) * this.h, this.o[2] + (z + 0.5) * this.h]; }
    index(p) { const q = p.map((v, k) => Math.floor((v - this.o[k]) / this.h)); return q.some((v, k) => v < 0 || v >= this.n[k]) ? -1 : q[0] + this.n[0] * (q[1] + this.n[1] * q[2]); }
    /** แสงตรงจากโคม: กระจายลงล่างแบบ cos · มองเห็นกันทางช่องอากาศ */
    _lampDirect() {
      if (!this.lamps.length) return null; const out = new Float32Array(this.N * 6), h = this.h, S = this.solid, LT = this.lt; let any = false;
      this.lamps.forEach(l => {
        let p = l.p.slice(), c = this.index(p); for (let k = 0; k < 5 && c >= 0 && S[c] && LT[c] <= 0; k++) { p = [p[0], p[1] - h * 0.5, p[2]]; c = this.index(p); }   // โคมฝังฝ้า → ลงมาช่องว่างแรก
        if (c < 0) return; any = true;
        for (const i of this.air) {
          const q = this._center(i), v = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], r = Math.hypot(...v); if (r > 12) continue;
          const cs = l.up ? 0.5 : r < h ? 1 : -v[1] / r; if (cs <= 0) continue;
          const m = Math.ceil(r / (h * 0.5)); let ok = true; for (let k = 1; k < m && ok; k++) { const j = this.index([p[0] + v[0] * k / m, p[1] + v[1] * k / m, p[2] + v[2] * k / m]); if (j < 0 || (S[j] && LT[j] <= 0)) ok = false; } if (!ok) continue;
          const E = l.lm / 1000 / Math.PI * cs / Math.max(r * r, 0.25), u = r < 1e-6 ? [0, -1, 0] : [v[0] / r, v[1] / r, v[2] / r];
          for (let f = 0; f < 6; f++) { const cc = -(u[0] * NRM[f][0] + u[1] * NRM[f][1] + u[2] * NRM[f][2]); if (cc > 0) out[i * 6 + f] += E * cc; }
        }
      });
      return any ? out : null;
    }
    /** @param q { dir: [x,y,z] ชี้ไปดวงอาทิตย์, dn, sky, lamp } → เนื้อแสง 2 ชุด (half RGBA) + ค่าต่อช่องสำหรับอ่านลักซ์ */
    solve(q) {
      const { N, air, solid: S, lt: LT } = this, vis = new Float32Array(N), on = q.dn > 1e-4 && q.dir[1] > 0; let sun = null;
      if (on) {
        for (const i of air) if (this._ray(i, q.dir[0], q.dir[1], q.dir[2], 99, true) < 0) vis[i] = q.dn * this.pass;
        sun = this.sun = this._iterate({ dir: q.dir, vis, dn: q.dn }, null, this.sun, this.sun ? 3 : 5);
      } else this.sun = null;
      const A = new Uint16Array(N * 4), B = new Uint16Array(N * 4), lum = new Float32Array(N), up = new Float32Array(N), sk = this.sky, lp = q.lamp ? this.lamp : null, ONE = 0x3c00, e = [0, 0, 0, 0, 0, 0], EF = new Float32Array(N * 6).fill(-1), RF = new Float32Array(N).fill(-1);
      for (const i of air) {
        const o = i * 6; let t = 0, ts = 0;
        for (let f = 0; f < 6; f++) { const s = sk[o + f] * q.sky; e[f] = s + (sun ? sun[o + f] : 0) + (lp ? lp[o + f] : 0); t += e[f]; ts += s; EF[o + f] = e[f]; } RF[i] = t > 0 ? ts / t : 0;
        const k = i * 4; A[k] = half(e[0]); A[k + 1] = half(e[1]); A[k + 2] = half(e[2]); A[k + 3] = half(e[3]); B[k] = half(e[4]); B[k + 1] = half(e[5]); B[k + 2] = half(t > 0 ? ts / t : 0); B[k + 3] = ONE;
        lum[i] = t / 6 + vis[i] * 0.3; up[i] = e[2] + vis[i] * Math.max(0, q.dir[1]);
      }
      this._fill(A, B, EF, RF);
      return { A, B, lum, up };
    }
    /** ช่องทึบใกล้อากาศ: ใส่แสงของช่องอากาศด้านหน้า (ไม่มี = ช่องบน แล้วเฉลี่ยจากช่องข้าง) น้ำหนักน้อย 0.04
     *  → ผิวที่อยู่ในช่องทึบ (โคนผนัง มุมห้อง ข้างอ่าง) ได้แสงต่อเนื่อง ไม่มืดหรือสว่างผิด */
    _fill(A, B, E, R) {   // E = แสง 6 ด้านต่อช่อง (−1 = ไม่มีค่า) · R = สัดส่วนแสงฟ้า
      const { N, solid: S, lt: LT, off, n: [nx, ny, nz] } = this, nxy = nx * ny, W = 0.04, dk = [1, 0, 3, 2, 5, 4], air = i => !S[i] || LT[i] > 0;   // off[dk[f]] = ช่องด้านหน้าของผิวที่หันทิศ f
      let L = [];
      for (let i = 0; i < N; i++) {
        if (air(i)) continue; const x = i % nx, y = ((i / nx) | 0) % ny, z = (i / nxy) | 0; if (!x || !y || !z || x === nx - 1 || y === ny - 1 || z === nz - 1) continue;
        const up = air(i + nx) ? i + nx : -1; let c = 0, r = 0;
        for (let f = 0; f < 6; f++) { const k = i + off[dk[f]], j = air(k) ? k : f === 3 ? -1 : up; if (j >= 0) { E[i * 6 + f] = E[j * 6 + f]; r += R[j]; c++; } }
        if (c) R[i] = r / c; L.push(i);
      }
      const all = L;
      for (let p = 0; p < 2; p++) {   // ด้านที่ยังไม่มีค่า: เฉลี่ยจากช่องข้าง 2 รอบ
        const add = []; L = L.filter(i => {
          let miss = false; for (let f = 0; f < 6; f++) { const o = i * 6 + f; if (E[o] >= 0) continue; let s = 0, c = 0; for (let q = 0; q < 6; q++) { const v = E[(i + off[q]) * 6 + f]; if (v >= 0) { s += v; c++; } } if (c) add.push(o, s / c); else miss = true; }
          if (R[i] < 0) { let s = 0, c = 0; for (let q = 0; q < 6; q++) { const v = R[i + off[q]]; if (v >= 0) { s += v; c++; } } if (c) add.push(-1 - i, s / c); }
          return miss;
        });
        for (let k = 0; k < add.length; k += 2) if (add[k] < 0) R[-1 - add[k]] = add[k + 1]; else E[add[k]] = add[k + 1];
      }
      for (const i of all) {
        const o = i * 6, k = i * 4, g = f => half(Math.max(0, E[o + f]) * W); if (R[i] < 0) continue;
        A[k] = g(0); A[k + 1] = g(1); A[k + 2] = g(2); A[k + 3] = g(3); B[k] = g(4); B[k + 1] = g(5); B[k + 2] = half(R[i] * W); B[k + 3] = half(W);
      }
    }
    info() { return { n: this.n, h: this.h, o: this.o, lamp: !!this.lamp, air: this.air.length }; }
  }
  const api = { Vol, half };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.LightVol = api;
  if (typeof document === 'undefined' && typeof postMessage === 'function') {   // Web Worker: ทำเฉพาะคำสั่งล่าสุด
    let vol = null, job = null, timer = 0;
    const run = () => { timer = 0; const q = job; job = null; if (!q || !vol) return; const r = vol.solve(q); postMessage(Object.assign({ type: 'light', key: q.key }, r), [r.A.buffer, r.B.buffer, r.lum.buffer, r.up.buffer]); };
    root.onmessage = ev => { const m = ev.data; if (m.type === 'build') { vol = new Vol(m); postMessage(Object.assign({ type: 'ready', key: m.key }, vol.info())); } else { job = m; if (!timer) timer = setTimeout(run, 0); } };
  }
})(typeof self !== 'undefined' ? self : this);

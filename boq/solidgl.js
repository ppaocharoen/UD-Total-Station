/* UD Total Station — วาดโครงสร้างตามขนาดหน้าตัดจริงด้วย WebGL ลงใต้ภาพของ boq/anview.js (ใช้ผืนวาดร่วมกันผืนเดียวทั้งหน้า)
   ของ 1 ชิ้น = { id, geo: { tri, edge }, kind: 'conc' | 'steel' | 'slab' | 'foot' } · รูปทรงมาจาก lib/solid.js · สีมาจากตัวแปรธีม */
'use strict';
const SolidGL = {
  ok() { if (this.gl === undefined) this.init(); return !!this.gl; },
  init() {
    const cv = this.cv = document.createElement('canvas'), gl = this.gl = cv.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true }) || null; if (!gl) return;
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }, p = this.p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec3 p,n;attribute vec4 c;uniform vec3 r,u,d,o;uniform vec4 s;uniform float push;varying vec4 k;void main(){vec3 q=p-o;gl_Position=vec4(dot(q,r)*s.x+s.z,dot(q,u)*s.y+s.w,-dot(q,d)*push,1.);float l=dot(n,n)<.5?1.:.62+.24*abs(n.z)+.14*abs(dot(n,normalize(d+r*.6)));k=vec4(c.rgb*l*c.a,c.a);}'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec4 k;void main(){gl_FragColor=k;}')); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { this.gl = null; return; }
    this.at = ['p', 'n', 'c'].map(a => gl.getAttribLocation(p, a)); this.un = Object.fromEntries(['r', 'u', 'd', 'o', 's', 'push'].map(a => [a, gl.getUniformLocation(p, a)]));
    this.buf = { tri: gl.createBuffer(), clear: gl.createBuffer(), edge: gl.createBuffer(), id: gl.createBuffer() }; this.n = {};
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.gl = undefined; this.key = null; });
  },
  rgb(c) { const g = (this.c1 || (this.c1 = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }))); g.fillStyle = '#888'; g.clearRect(0, 0, 1, 1); g.fillStyle = c; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)].map(v => v / 255); },
  /** จัดข้อมูลใหม่เมื่อชิ้นที่แสดง ชิ้นที่เลือก หรือสีธีมเปลี่ยน */
  load(items, key, col, hit) {
    if (this.key === key && this.src === items) return; this.key = key; this.src = items; const gl = this.gl, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), bg = this.rgb(col.bg), tx = this.rgb(col.text), sel = this.rgb(col.sel);
    const K = { conc: mix(mix(bg, tx, 0.42), [0.72, 0.72, 0.7], 0.55), foot: mix(mix(bg, tx, 0.42), [0.55, 0.5, 0.44], 0.55), steel: this.rgb(col.pos), slab: this.rgb(col.sup) }, ec = mix(bg, tx, 0.8), out = { tri: [], clear: [], edge: [], id: [] };
    items.forEach((q, i) => {
      const on = hit(q.id), c = on ? sel : K[q.kind], a = q.kind === 'slab' ? (on ? 0.45 : 0.16) : 1, T = q.geo.tri, to = a < 1 ? out.clear : out.tri, ic = [((i + 1) & 255) / 255, ((i + 1) >> 8 & 255) / 255, ((i + 1) >> 16) / 255];
      for (let k = 0; k < T.length; k += 3) {
        const [A, B, C] = [T[k], T[k + 1], T[k + 2]], u = B.map((v, j) => v - A[j]), w = C.map((v, j) => v - A[j]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], L = Math.hypot(...n) || 1;
        for (const P of [A, B, C]) { to.push(...P, n[0] / L, n[1] / L, n[2] / L, ...c, a); if (a === 1 && q.kind !== 'foot') out.id.push(...P, 0, 0, 0, ...ic, 1); }
      }
      for (const P of q.geo.edge) out.edge.push(...P, 0, 0, 0, ...(on ? sel : ec), a < 1 ? 0.35 : 0.75);
    });
    for (const k in out) { gl.bindBuffer(gl.ARRAY_BUFFER, this.buf[k]); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out[k]), gl.STATIC_DRAW); this.n[k] = out[k].length / 10; }
  },
  cam(v) {   // ฉายขนานตรงกับ AnView.pr ทุกจุด
    const gl = this.gl, U = this.un, [r, u] = v._ax, d = [r[1] * u[2] - r[2] * u[1], r[2] * u[0] - r[0] * u[2], r[0] * u[1] - r[1] * u[0]], w = Math.max(1, Math.round(v.w * v.d)), h = Math.max(1, Math.round(v.h * v.d));
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; } gl.viewport(0, 0, w, h); gl.useProgram(this.p);
    gl.uniform3fv(U.r, r); gl.uniform3fv(U.u, u); gl.uniform3fv(U.d, d); gl.uniform3fv(U.o, v.c); gl.uniform4f(U.s, 2 * v.k / v.w, 2 * v.k / v.h, 2 * v.ox / v.w - 1, 1 - 2 * v.oy / v.h); this.far = 1 / ((v.dim || 1) * 1.5 + 40);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  },
  put(k, mode) { const gl = this.gl; if (!this.n[k]) return; gl.bindBuffer(gl.ARRAY_BUFFER, this.buf[k]); this.at.forEach((a, i) => { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, [3, 3, 4][i], gl.FLOAT, false, 40, [0, 12, 24][i]); }); gl.uniform1f(this.un.push, this.far); gl.drawArrays(mode, 0, this.n[k]); },
  draw(v) {
    const gl = this.gl; this.cam(v); gl.disable(gl.BLEND); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 2); this.put('tri', gl.TRIANGLES); gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.put('edge', gl.LINES); gl.depthMask(false); this.put('clear', gl.TRIANGLES); gl.depthMask(true); return this.cv;
  },
  /** ชิ้นที่อยู่ใต้จุดที่แตะ (หน้าสุด) */
  pick(v, x, y) { const gl = this.gl, b = new Uint8Array(4); this.cam(v); gl.disable(gl.BLEND); this.put('id', gl.TRIANGLES); gl.readPixels(Math.round(x * v.d), this.cv.height - 1 - Math.round(y * v.d), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); const i = b[0] + b[1] * 256 + b[2] * 65536; return i && b[3] === 255 ? (this.src[i - 1] || {}).id || '' : ''; },
};

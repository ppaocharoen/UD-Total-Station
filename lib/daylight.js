/*! daylight.js — ต่อเติม BmViewer.Viewer: โหมดแสงตามเวลา (ดวงอาทิตย์จริง + แสงกระจายในห้อง) และโหมดเดินชม
 * โหลดหลัง viewer3d.js sunpos.js lightvol.js · แสงกระจายคำนวณใน Web Worker (lightvol.js) ภาพใช้ shader แทนแสงคงที่เดิม
 * ภาพปรับความสว่างตามที่ที่ยืนเหมือนตาคน แต่ยังเหลือความต่างไว้ให้เห็นว่ามืดหรือสว่าง
 */
(function (root) {
  'use strict';
  if (!root.BmViewer || typeof THREE === 'undefined') return;
  const V = root.BmViewer.Viewer.prototype, SP = root.SunPos;
  const THEME = { bg: 0xbfd4e6, edge: 0x27313b, hot: 0x60a5fa, hotEdge: 0x1d4ed8, grid: 0x94a3b8, gridOp: [0, 0], gl: '#1d4ed8', glFill: 'rgba(255,255,255,0.95)', shadow: 0 };
  // ชั้นที่ไม่บังแสง (ชิ้นเล็ก/ฝังในผนัง)
  const NOLIGHT = new Set(['เหล็กเสริม', 'โครงคร่าวฝ้า', 'ท่อประปา', 'ท่อระบายน้ำ', 'ดวงโคม', 'สวิตช์-เต้ารับ', 'ท่อร้อยสาย']);
  const EYE = 1.6, BODY = 0.22, STEP = 0.28, WORKER = (() => { const s = document.currentScript && document.currentScript.src; return s ? new URL('lightvol.js', s).href : 'lightvol.js'; })();
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ramp = (x, P) => { if (x <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const t = (x - P[i - 1][0]) / (P[i][0] - P[i - 1][0]); return P[i - 1][1].map((c, k) => lerp(c, P[i][1][k], t)); } return P[P.length - 1][1]; };
  const tone = x => Math.pow(1 - Math.exp(-x), 1 / 2.2);

  // ---------------------------------------------------------------- shader
  function uniforms() {
    return { dlA: { value: null }, dlB: { value: null }, dlMin: { value: v3(0, 0, 0) }, dlSize: { value: v3(1, 1, 1) }, dlCell: { value: 0.2 }, dlOn: { value: 0 }, dlExp: { value: 0.02 }, dlFloor: { value: 0 },
      dlOut: { value: v3(1, 1, 1) }, dlSky: { value: v3(1, 1, 1) }, dlWarm: { value: v3(1, 1, 1) } };
  }
  const PARS = `
uniform highp sampler3D dlA; uniform highp sampler3D dlB; uniform vec3 dlMin, dlSize, dlOut, dlSky, dlWarm; uniform float dlCell, dlOn, dlExp, dlFloor; varying vec3 vDlPos;
vec3 dlAmbient(vec3 n) {
  vec3 n2 = n * n; float outE = n2.y * (n.y > 0.0 ? dlOut.x : dlOut.z) + (n2.x + n2.z) * dlOut.y; vec3 far = outE * mix(dlWarm, dlSky, 0.6);
  if (dlOn < 0.5) return far;
  vec3 q = (vDlPos + n * dlCell * 0.95 - dlMin) / dlSize, g = vec3(min(q.x, 1.0 - q.x), 1.0 - q.y, min(q.z, 1.0 - q.z)) * dlSize; float inb = clamp(min(g.x, min(g.y, g.z)) / 0.6, 0.0, 1.0);
  if (inb <= 0.0) return far;
  vec4 a = texture(dlA, q), b = texture(dlB, q); for (int i = 0; i < 3; i++) { if (b.a >= 0.02) break; q += n * dlCell * 0.8 / dlSize; a = texture(dlA, q); b = texture(dlB, q); }
  float w = max(b.a, 0.01), e = (n2.x * (n.x > 0.0 ? a.x : a.y) + n2.y * (n.y > 0.0 ? a.z : a.w) + n2.z * (n.z > 0.0 ? b.x : b.y)) / w;
  e = max(e, dlFloor);   // ร่องแคบกว่าช่องคำนวณ: มืดแต่ไม่ดำสนิท
  return mix(far, e * mix(dlWarm, dlSky, clamp(b.z / w, 0.0, 1.0)), inb);
}
`;
  const PARS1 = `uniform vec3 dlOut, dlSky, dlWarm; uniform float dlExp; varying vec3 vDlPos;
vec3 dlAmbient(vec3 n) { vec3 n2 = n * n; return (n2.y * (n.y > 0.0 ? dlOut.x : dlOut.z) + (n2.x + n2.z) * dlOut.y) * mix(dlWarm, dlSky, 0.6); }
`;   // เครื่องที่ไม่มี WebGL2: แสงนอกอาคารอย่างเดียว
  let GL2 = true;
  V._dayGLSL = () => (GL2 ? PARS : PARS1);   // ใช้ร่วมกับ houselook.js
  function patch(mat, U) {
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDlPos;').replace('#include <project_vertex>', '#include <project_vertex>\nvDlPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + (GL2 ? PARS : PARS1))
        .replace('#include <lights_phong_fragment>', 'vec3 dlAlb = pow(clamp(diffuseColor.rgb + emissive * 0.25, 0.0, 1.0), vec3(2.2)) * 0.92;\ndiffuseColor.rgb = vec3(1.0);\n#include <lights_phong_fragment>')
        .replace('#include <envmap_fragment>', `vec3 dlN = inverseTransformDirection(normal, viewMatrix);
outgoingLight = dlAlb * (reflectedLight.directDiffuse + dlAmbient(dlN)) * dlExp; if (emissive.r > 0.95) outgoingLight += vec3(4.0);
outgoingLight = pow(1.0 - exp(-outgoingLight), vec3(1.0 / 2.2));`);
    };
    mat.customProgramCacheKey = () => 'daylight1';
    mat.userData.day = true; return mat;
  }
  function dayMat(src, U) {
    const m = new THREE.MeshPhongMaterial({ color: src.color, map: src.map || null, emissive: src.emissive || 0x000000, side: src.side, transparent: src.transparent, opacity: src.opacity, specular: 0x000000, shininess: 1 });
    m.depthWrite = src.depthWrite; Object.assign(m.userData, src.userData); return patch(m, U);
  }
  const SKY_V = 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }';
  const SKY_F = `varying vec3 vD; uniform vec3 zen, hor, sunC, sunD, cloud; uniform float expo, partly;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
void main() { vec3 d = normalize(vD); float y = max(d.y, 0.0), c = max(dot(d, sunD), 0.0);
  vec3 s = mix(hor, zen, pow(y, 0.45)); s += sunC * (pow(c, 900.0) * 6.0 + pow(c, 24.0) * 0.25);
  if (partly > 0.0 && d.y > 0.02) { vec2 p = d.xz / (d.y + 0.25) * 2.2; float f = ns(p) * 0.5 + ns(p * 2.1) * 0.27 + ns(p * 4.3) * 0.15 + ns(p * 8.7) * 0.08; s = mix(s, cloud, smoothstep(0.46, 0.66, f) * partly * smoothstep(0.02, 0.2, d.y)); }
  s = pow(1.0 - exp(-s * expo), vec3(1.0 / 2.2)); gl_FragColor = vec4(s, 1.0); }`;

  // ---------------------------------------------------------------- เปิด/ปิดโหมดแสง
  /** @param o { date, hour, weather, lamp, yb } · null = ปิด (กลับเป็นแสงเดิม) */
  V.setDaylight = function (o) {
    if (!o) { this._dayOff(); return; } if (!this.bbox || this.bbox.isEmpty()) return;
    const first = !this.day; if (first) this._dayOn();
    const D = this.day; D.o = Object.assign({}, D.o, o); this._daySun();
    if (first) { this.repaint(); this._dayGround(); }
    D.sig = D.sig || ''; this.renderer.shadowMap.needsUpdate = true;
  };
  V._dayOn = function () {
    GL2 = this.renderer.capabilities.isWebGL2;
    const D = this.day = { U: uniforms(), o: { date: '2026-12-21', hour: 9, weather: 'clear', lamp: false, yb: 0 }, exp: 0, key: 0 };
    D.save = { th: this.th, bg: this.scene.background, solid: this.solid, sunColor: this.sun.color.clone(), sunI: this.sun.intensity, bias: this.sun.shadow.bias, nb: this.sun.shadow.normalBias, near: this.pcam.near, far: this.pcam.far };
    this.th = THEME; this.solid = true; this.hemi.visible = false; this.sun.shadow.bias = -0.0003; this.sun.shadow.normalBias = 0.015;
    const big = !/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) && this.renderer.capabilities.maxTextureSize >= 8192; D.mob = !big;
    if (big) this._sunMap(4096);
    this.renderer.shadowMap.autoUpdate = false;
    D.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({ vertexShader: SKY_V, fragmentShader: SKY_F, side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { zen: { value: v3(0, 0, 0) }, hor: { value: v3(0, 0, 0) }, sunC: { value: v3(0, 0, 0) }, sunD: { value: v3(0, 1, 0) }, cloud: { value: v3(1, 1, 1) }, expo: { value: 1 }, partly: { value: 0 } } }));
    D.sky.material.clippingPlanes = []; D.sky.frustumCulled = false; D.sky.renderOrder = -10; this.scene.add(D.sky);
    this.scene.background = null; this.pcam.far = Math.max(this.pcam.far, 1500); this.pcam.near = Math.max(0.05, Math.min(this.pcam.near, 0.1)); this.pcam.updateProjectionMatrix();
  };
  V._sunMap = function (n) { const s = this.sun.shadow; if (s.mapSize.x === n) return; s.mapSize.set(n, n); if (s.map) { s.map.dispose(); s.map = null; } };
  V._dayOff = function () {
    const D = this.day; if (!D) return;
    const S = D.save; this.th = S.th; this.solid = S.solid; this.scene.background = S.bg; this.hemi.visible = true; this.scene.remove(D.sky);
    if (D.plane) this.scene.remove(D.plane); if (D.worker) D.worker.terminate(); ['dlA', 'dlB'].forEach(k => D.U[k].value && D.U[k].value.dispose());
    this.sun.color.copy(S.sunColor); this.sun.intensity = S.sunI; this.sun.shadow.bias = S.bias; this.sun.shadow.normalBias = S.nb; this._sunMap(2048);
    this.renderer.shadowMap.autoUpdate = true; this.pcam.near = S.near; this.pcam.far = S.far; this.pcam.updateProjectionMatrix(); this.day = null;
    if (this.markGrp) this.markGrp.visible = this.markOn !== false;
    this.meshes().forEach(m => { const u = m.userData; if (u.dayMat0) { const c = m.material; m.material = u.dayMat0; delete u.dayMat0; c.dispose(); } delete u.dayBlock; });
    if (this._m && this.bbox) { this._ground(this._m); this._gridLines(this._m); } this.repaint();
  };
  /** เรียกท้าย _paint: เปลี่ยนวัสดุเป็นชุดที่รับแสงจริง */
  V._dayPaint = function (m) {
    const D = this.day, u = m.userData; if (!m.isMesh) return;
    if (!m.material.userData.day) { u.dayMat0 = m.material; m.material = dayMat(m.material, D.U); }
    const mt = m.material, glass = u.group === 'ประตู-หน้าต่าง' && u.baseOpacity < 0.9; let op = mt.opacity;
    if (u.group === 'ฝ้า' && !this.hl.size && !this.iso) op = 1; if (glass) op = Math.min(op, 0.3);
    if (op !== mt.opacity) { mt.opacity = op; mt.transparent = op < 1; mt.depthWrite = op >= 0.5; } m.castShadow = op >= 0.5;
    if (u.group === 'ดวงโคม') mt.emissive.setHex(D.o.lamp ? 0xffffff : 0); D.dirty = true;
  };
  V._dayGround = function () {   // ดินทึบ + ผืนดินกว้างถึงขอบฟ้า (รอบแปลงไม่มีข้อมูล = หญ้าเรียบ)
    const D = this.day, g = this.groundMesh, gl = this._gl(); if (!D) return;
    if (this.groundGrp) this.groundGrp.children.forEach(c => { if (c !== g) c.visible = false; });
    if (g && !g.material.userData.day) { const m = dayMat(g.material, D.U); m.transparent = false; m.opacity = 1; m.depthWrite = true; g.material = m; g.renderOrder = 0; }
    if (!D.plane) { D.plane = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), patch(new THREE.MeshPhongMaterial({ color: 0x8c9a6c, specular: 0 }), D.U)); D.plane.rotation.x = -Math.PI / 2; D.plane.receiveShadow = true; this.scene.add(D.plane); }
    const c = this.bbox.getCenter(v3(0, 0, 0)); D.plane.position.set(c.x, gl - 0.04, c.z); if (this.gridGrp) this.gridGrp.visible = false; D.dirty = true;
  };
  V._gl = function () { return (((this._m || {}).levels || []).find(l => l.name === 'GL') || { z: 0 }).z; };
  V._daySun = function () {
    const D = this.day, o = D.o, p = D.pos = SP.position(o.date, o.hour), I = D.ill = SP.illuminance(p.alt, o.weather), s = SP.vector(p, o.yb), dir = D.dir = v3(s[0], s[2], -s[1]);
    const b = this.bbox, c = b.getCenter(v3(0, 0, 0)), r = b.getSize(v3(0, 0, 0)).length() * 0.55 + 1, warm = ramp(p.alt, [[0, [1, 0.42, 0.16]], [6, [1, 0.66, 0.38]], [18, [1, 0.86, 0.68]], [40, [1, 0.96, 0.88]]]);
    this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(dir, r * 2); this.sun.target.updateMatrixWorld();
    const cam = this.sun.shadow.camera; cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 0.1; cam.far = r * 4; cam.updateProjectionMatrix();
    this.sun.color.setRGB(...warm); this.sun.intensity = I.dn; this.sun.visible = true;
    const S = D.sky.material.uniforms, grey = o.weather === 'overcast', day = clamp((p.alt + 6) / 12, 0, 1);
    const zen = grey ? [0.8, 0.85, 0.92] : ramp(p.alt, [[-12, [0.35, 0.5, 1]], [0, [0.45, 0.6, 1]], [15, [0.36, 0.6, 1]], [50, [0.32, 0.58, 1]]]), hor = grey ? [0.95, 0.97, 1] : ramp(p.alt, [[-10, [0.5, 0.6, 1]], [-3, [1.5, 0.75, 0.55]], [4, [1.7, 1.15, 0.8]], [15, [1.3, 1.3, 1.25]], [50, [1.15, 1.3, 1.5]]]);
    D.hor = hor.map(x => x * I.sky); S.zen.value.set(...zen.map(x => x * I.sky)); S.hor.value.set(...D.hor); S.sunC.value.set(...warm.map(x => x * I.dn)); S.sunD.value.copy(dir); S.partly.value = o.weather === 'partly' ? 0.9 : 0; const cl = I.sky * 1.2 + I.dn * 0.25; S.cloud.value.set(cl * warm[0], cl * warm[1], cl * warm[2]);
    const h = I.dn * Math.max(0, dir.y), U = D.U; U.dlOut.value.set(I.sky, I.sky * 0.5 + 0.125 * (I.sky + h), 0.25 * (I.sky + h)); D.outE = I.sky * 0.6 + h * 0.3 + 0.1 * (I.sky + h);
    U.dlSky.value.set(...(grey ? [0.98, 1, 1.03] : [lerp(0.7, 0.9, day), lerp(0.82, 0.98, day), 1.12])); U.dlWarm.value.set(...(I.dn > 1 ? warm.map(x => lerp(x, 1, 0.55)) : [1, 0.95, 0.86]));
    this.renderer.shadowMap.needsUpdate = true; this._daySolve();
  };

  // เปลี่ยนวัสดุ/สี: กลับเป็นวัสดุเดิมก่อน แล้วเปิดโหมดแสงใหม่ (สีเปลี่ยน แสงสะท้อนก็เปลี่ยน)
  ['setLooks', 'setMepLooks'].forEach(k => { const f = V[k]; V[k] = function (L) { const o = this.day && this.day.o; if (o) this._dayOff(); f.call(this, L); if (o) this.setDaylight(o); }; });

  // ---------------------------------------------------------------- แสงกระจาย (worker)
  V._dayBuild = function () {   // ส่งผิวทึบทั้งหมดที่กำลังแสดงไปแบ่งช่อง
    const D = this.day, tri = [], alb = [], lt = [], box = new THREE.Box3(), gl = this._gl(), a = v3(0, 0, 0), looks = {};
    ((this._m || {}).openings || []).forEach(o => { const t = (this._m.opening_types || {})[o.type]; looks[o.id] = t && t.look && t.look.style; });
    const hs = this.house && this._houseTris ? this._houseTris() : null;   // ชุดหน้าตาบ้าน: แบ่งช่องจากผิวที่เห็นจริง
    if (hs) { const rf = hs.filter(h => ['หลังคา', 'ครอบหลังคา', 'เชิงชาย-ปั้นลม'].includes(h.part)); if (rf.length) rf.forEach(h => { for (let i = 0; i < h.p.length; i += 3) box.expandByPoint(a.set(h.p[i], h.p[i + 1], h.p[i + 2])); }); else box.copy(this.bbox);   // แบ่งช่องเฉพาะตัวอาคาร ช่องจะละเอียดขึ้น
      hs.forEach(h => { for (let i = 0; i < h.p.length; i += 9) { if (Math.max(h.p[i + 1], h.p[i + 4], h.p[i + 7]) < gl - 0.05) continue; for (let k = 0; k < 9; k++) tri.push(h.p[i + k]); alb.push(clamp(h.a, 0.04, 0.85)); lt.push(h.t); } }); }
    else Object.entries(this.groups).forEach(([gn, g]) => { if (!g.visible || NOLIGHT.has(gn)) return; g.children.forEach(m => {
      if (!m.isMesh || !m.visible) return; const u = m.userData, geo = m.geometry, P = geo.attributes.position, ix = geo.index, n = ix ? ix.count : P.count, mt = m.material;
      let t = 0; if (gn === 'ประตู-หน้าต่าง') { if (looks[u.id] === 'vent_block') t = 0.65; else if (looks[u.id] === 'glass_block') t = 0.6; else if (u.baseOpacity < 0.9) t = 0.8; else if (mt.opacity < 0.5) return; } else if (u.lt) t = u.lt; else if (mt.opacity < 0.5) return;
      const bb = u.bb; if (bb && bb.max.y < gl - 0.05) return; if (bb) box.union(bb);
      const c = mt.color, L = clamp(Math.pow(0.3 * c.r + 0.59 * c.g + 0.11 * c.b, 2.2) * (mt.map ? 0.7 : 0.92), 0.04, 0.85);
      for (let i = 0; i < n; i += 3) { for (let k = 0; k < 3; k++) { a.fromBufferAttribute(P, ix ? ix.getX(i + k) : i + k).applyMatrix4(m.matrixWorld); tri.push(a.x, a.y, a.z); } alb.push(L); lt.push(t); } }); });
    if (!tri.length) return; const lamps = []; const el = (((this._m || {}).mep || {}).electrical) || {}, pt = el.point_types || {};
    (el.points || []).forEach(p => { const t = pt[p.type] || {}; if (t.kind !== 'light' && t.kind !== 'lamp') return; lamps.push({ p: [p.xyz[0], p.xyz[2] - 0.05, -p.xyz[1]], lm: t.lumen || (t.watt ? t.watt * 100 : 800), up: t.kind === 'lamp' }); });
    D.nLamp = lamps.length; const M = 2, key = ++D.key; D.ready = false; D.busy = true;
    const msg = { type: 'build', key, min: [box.min.x - M, gl, box.min.z - M], max: [box.max.x + M, box.max.y + 0.6, box.max.z + M], gl, tri: new Float32Array(tri), alb: new Float32Array(alb), lt: new Float32Array(lt), lamps, budget: D.mob ? 60000 : 130000 };
    if (!this.renderer.capabilities.isWebGL2) { D.busy = false; return; }   // เครื่องเก่า: ใช้แสงนอกอาคารอย่างเดียว
    if (!D.worker) { try { D.worker = new Worker(WORKER); D.worker.onmessage = e => this._dayMsg(e.data); D.worker.onerror = () => { D.busy = false; D.failed = true; if (this.onDay) this.onDay(); }; } catch (e) { D.failed = true; D.busy = false; return; } }
    D.worker.postMessage(msg, [msg.tri.buffer, msg.alb.buffer, msg.lt.buffer]); if (this.onDay) this.onDay();
  };
  V._daySolve = function () { const D = this.day; if (!D.ready) return; D.sent = (D.sent || 0) + 1; D.worker.postMessage({ type: 'sun', key: D.key, dir: D.dir.toArray(), dn: D.ill.dn, sky: D.ill.sky, lamp: !!D.o.lamp }); };
  V._dayMsg = function (m) {
    const D = this.day; if (!D || m.key !== D.key) return;
    if (m.type === 'ready') { D.vol = m; D.ready = true; this._daySolve(); return; }
    const { n, h, o } = D.vol, U = D.U;
    [['dlA', m.A], ['dlB', m.B]].forEach(([k, a]) => { const t = U[k].value; if (t && t.image.width === n[0] && t.image.height === n[1] && t.image.depth === n[2]) { t.image.data = a; t.needsUpdate = true; return; } if (t) t.dispose();
      const x = new THREE.DataTexture3D(a, n[0], n[1], n[2]); x.format = THREE.RGBAFormat; x.type = THREE.HalfFloatType; x.minFilter = x.magFilter = THREE.LinearFilter; x.unpackAlignment = 1; x.needsUpdate = true; U[k].value = x; });
    U.dlMin.value.set(...o); U.dlSize.value.set(n[0] * h, n[1] * h, n[2] * h); U.dlCell.value = h; U.dlOn.value = 1; D.lum = m.lum; D.up = m.up; D.busy = false; D.done = D.sent; if (this.onDay) this.onDay();
  };
  V._dayAt = function (p, arr) { const { n, h, o } = this.day.vol || {}; if (!n || !arr) return -1; const x = Math.floor((p.x - o[0]) / h), y = Math.floor((p.y - o[1]) / h), z = Math.floor((p.z - o[2]) / h); return x < 0 || y < 0 || z < 0 || x >= n[0] || y >= n[1] || z >= n[2] ? -1 : arr[x + n[0] * (y + n[1] * z)]; };
  /** ความสว่างบนพื้นราบระดับโต๊ะ (0.85 ม.) ตรงที่ยืน หน่วยลักซ์ · นอกเขตคำนวณ = กลางแจ้ง */
  V.luxHere = function () {
    const D = this.day; if (!D || !D.up) return null; const c = this.camera.position, p = v3(c.x, c.y - EYE + 0.85, c.z); let s = 0, k = 0;
    [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]].forEach(([x, z]) => { const e = this._dayAt(v3(p.x + x, p.y, p.z + z), D.up); if (e > 0) { s += e; k++; } });
    return (k ? s / k : D.ill.sky + D.ill.dn * Math.max(0, D.dir.y)) * 1000;
  };
  V._dayTick = function (dt) {
    const D = this.day, sig = Object.entries(this.groups).map(([k, g]) => g.visible ? k : '').join(); D.sky.position.copy(this.camera.position); if (this.markGrp) this.markGrp.visible = false;
    if (sig !== D.sig) { D.sig = sig; D.dirty = true; }
    if (D.dirty) { D.dirty = false; this.renderer.shadowMap.needsUpdate = true; clearTimeout(D.tm); D.tm = setTimeout(() => { if (this.day === D) { const s = this._daySigGeo(); if (s !== D.geo) { D.geo = s; this._dayBuild(); } } }, 250); }
    // ตาปรับแสง: เฉลี่ย (log) ของจุดที่ยืนและตามแนวมอง · ที่มืดภาพยังมืดกว่าที่สว่าง
    let E = D.outE; if (this.walk && D.lum) { const f = this.camera.getWorldDirection(v3(0, 0, 0)), c = this.camera.position; let s = 0, w = 0; let hit = false; [0, 0.6, 1.2, 1.8, 2.4, 3.2, 4, 5, 6].forEach((r, i) => { if (hit) return; const e = this._dayAt(v3(c.x + f.x * r, c.y + f.y * r, c.z + f.z * r), D.lum), q = i ? 1 : 2; if (e === 0) { hit = i > 0; return; } s += q * Math.log(e < 0 ? D.outE : e); w += q; }); if (w) E = Math.exp(s / w); }
    E = Math.max(E, 0.0025); const ex = 1.25 / E * Math.pow(E / 50, 0.13); D.exp = D.exp ? D.exp * Math.pow(ex / D.exp, 1 - Math.exp(-dt * 3.5)) : ex;
    D.U.dlExp.value = D.exp; D.U.dlFloor.value = E * 0.05; D.sky.material.uniforms.expo.value = D.exp * 1.7;
    const F = this.scene.fog; if (F) { F.color.setRGB(...D.hor.map(x => tone(x * D.exp * 1.7))); F.near = 60; F.far = 420; }
  };
  /** ลายเซ็นของสิ่งที่บังแสง: เปลี่ยน = ต้องแบ่งช่องใหม่ */
  V._daySigGeo = function () { if (this.house) return 'house' + this._houseSig(); let n = 0, s = 0; Object.entries(this.groups).forEach(([gn, g]) => { if (!g.visible || NOLIGHT.has(gn)) return; g.children.forEach(m => { if (!m.visible) return; n++; s = (s * 31 + m.id + (m.castShadow ? 7 : 0) + Math.round(m.scale.z * 50) + m.material.color.getHex() % 997) % 2147483647; }); }); return n + ':' + s; };

  // ---------------------------------------------------------------- เดินชม
  /** at = [X, Y] หรือ [X, Y, Z พื้น] พิกัด .bm.json · look = [X, Y] · ไม่ระบุ = หน้าอาคาร */
  V.setWalk = function (on, at, look) {
    if (!on) { const W = this.walk; if (!W) return; this.walk = null; W.off(); this.controls.enabled = true; this.pcam.fov = W.fov; this.pcam.updateProjectionMatrix(); this.fit(); if (this.day) { this.pcam.near = 0.05; this.pcam.far = 1500; this.pcam.updateProjectionMatrix(); } if (this.onWalk) this.onWalk(false); return; }
    if (!this.walk) {
      this.setParallel(false); const W = this.walk = { fov: this.pcam.fov, yaw: 0, pitch: 0, keys: {}, joy: [0, 0], vy: 0 }; this.controls.enabled = false; this.pcam.fov = 68; this.pcam.near = 0.05; this.pcam.updateProjectionMatrix(); this._walkBind(W);
    }
    const b = this.bbox, gl = this._gl(), cx = (b.min.x + b.max.x) / 2, front = -b.max.z;
    const p = at || [cx, front - Math.max(4.5, (b.max.x - b.min.x) * 0.45)], q = look || (at ? null : [cx, front + 2]);
    this._walkGo(p, q, at && at[2] !== undefined ? at[2] : gl); if (this.onWalk) this.onWalk(true);
  };
  V._walkGo = function (p, q, z) {
    const W = this.walk, c = this.camera.position; W.goal = null; c.set(p[0], z + EYE, -p[1]); W.floor = z; const f = this._floorAt(c.x, z + 1.2, c.z, 3); if (f !== null) { W.floor = f; c.y = f + EYE; }
    if (!q) {   // หันไปทางที่โล่งไกลที่สุด
      let best = -1; for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, h = this._cast(c, v3(-Math.sin(a), 0, -Math.cos(a)), 15), d = Math.min(h ? h.distance : 15, 15); if (d > best + 0.05) { best = d; W.yaw = a; } } W.pitch = -0.08;
    }
    if (q) { W.yaw = Math.atan2(-(q[0] - p[0]), q[1] - p[1]); W.pitch = 0.02; }
  };
  V._walkMeshes = function () {   // สิ่งที่ชนได้: ชั้นที่แสดงอยู่ ยกเว้นประตู (เดินผ่านได้) และชิ้นเล็ก
    const W = this.walk, now = performance.now(); if (W.ms && now - W.mt < 1500) return W.ms; const kind = {}; ((this._m || {}).openings || []).forEach(o => { kind[o.id] = ((this._m.opening_types || {})[o.type] || {}).kind; }); W.mt = now; W.ms = [];
    Object.entries(this.groups).forEach(([gn, g]) => { if (!g.visible || NOLIGHT.has(gn) || gn === 'ฝ้า') return; g.children.forEach(m => { if (m.isMesh && m.visible && !(gn === 'ประตู-หน้าต่าง' && ['door', 'opening'].includes(kind[m.userData.id])) && m.userData.bb) W.ms.push(m); }); }); return W.ms;
  };
  V._cast = function (o, d, far) {
    const r = this._wray = this._wray || new THREE.Raycaster(), b = new THREE.Box3().setFromPoints([o, o.clone().addScaledVector(d, far)]).expandByScalar(0.01); r.set(o, d); r.near = 0; r.far = far;
    return r.intersectObjects(this._walkMeshes().filter(m => m.userData.bb.intersectsBox(b)))[0] || null;
  };
  V._floorAt = function (x, y, z, depth) { const h = this._cast(v3(x, y, z), v3(0, -1, 0), depth), gl = this._gl(); return h ? Math.max(gl, h.point.y) : y - depth <= gl ? gl : null; };
  V._walkTick = function (dt) {
    const W = this.walk, cam = this.camera, K = W.keys; dt = Math.min(dt, 0.1);
    let f = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0) - W.joy[1], s = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0) + W.joy[0]; if (K.ArrowLeft) W.yaw += dt * 1.6; if (K.ArrowRight) W.yaw -= dt * 1.6;
    const m = v3(-Math.sin(W.yaw) * f + Math.cos(W.yaw) * s, 0, -Math.cos(W.yaw) * f - Math.sin(W.yaw) * s); let len = m.length(), sp = (K.ShiftLeft || K.ShiftRight ? 3.6 : 1.7) * Math.min(1, len);
    if (len > 0.02) W.goal = null; else if (W.goal) { m.set(W.goal.x - cam.position.x, 0, W.goal.z - cam.position.z); len = m.length(); sp = 2.4; if (len < 0.08) { W.goal = null; len = 0; } }
    if (len > 0.02) { m.normalize(); const step = Math.min(sp * dt, W.goal ? len : 9), moved = this._walkMove(m, step); if (!moved) W.goal = null; }
    const tgt = W.floor + EYE; cam.position.y += (tgt - cam.position.y) * (1 - Math.exp(-dt * 9));
    cam.quaternion.setFromEuler(new THREE.Euler(W.pitch, W.yaw, 0, 'YXZ'));
  };
  V._walkMove = function (d, step) {   // ก้าวละไม่เกิน 10 ซม. · ชน = ไถลตามแนวผนัง
    const n = Math.max(1, Math.ceil(step / 0.1)), c = this.camera.position; let any = false;
    for (let i = 0; i < n; i++) { let v = d.clone(), l = step / n;
      for (let t = 0; t < 2; t++) { const hit = this._block(v, l); if (!hit) { const x = c.x + v.x * l, z = c.z + v.z * l, f = this._floorAt(x, this.walk.floor + STEP, z, 3.5); if (f !== null) { c.x = x; c.z = z; this.walk.floor = f; any = true; } break; }
        const nn = hit.face.normal.clone().transformDirection(hit.object.matrixWorld); nn.y = 0; if (nn.lengthSq() < 1e-4) break; nn.normalize(); v.addScaledVector(nn, -v.dot(nn)); const L = v.length(); if (L < 0.05) break; v.divideScalar(L); l *= L; } }
    return any;
  };
  V._block = function (d, l) {
    const c = this.camera.position, y0 = this.walk.floor, side = v3(-d.z, 0, d.x);
    for (const y of [STEP + 0.03, 1.0, 1.55]) for (const s of [0, -BODY * 0.8, BODY * 0.8]) { const h = this._cast(v3(c.x + side.x * s, y0 + y, c.z + side.z * s), d, BODY + l); if (h && Math.abs(h.face.normal.clone().transformDirection(h.object.matrixWorld).y) < 0.8) return h; }
    return null;
  };
  V._walkTap = function (e) {   // แตะพื้น = เดินไปจุดนั้น · แตะอย่างอื่น = ดูข้อมูลชิ้นตามเดิม
    const r = this.renderer.domElement.getBoundingClientRect(), q = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), R = this.ray; R.setFromCamera(q, this.camera);
    const h = R.intersectObjects(this._walkMeshes())[0], o = R.ray; let p = null;
    if (h) { if (h.face.normal.clone().transformDirection(h.object.matrixWorld).y > 0.7 || h.point.y < this.walk.floor + 0.05) p = h.point; if (Math.abs(h.point.y - this.walk.floor) > 1) p = null; }
    else if (o.direction.y < -0.02) { const t = (this._gl() - o.origin.y) / o.direction.y; if (t > 0 && t < 40) p = o.origin.clone().addScaledVector(o.direction, t); }
    if (!p) return false; this.walk.goal = p; return true;
  };
  V._walkBind = function (W) {
    const el = this.renderer.domElement, L = [], on = (t, k, f, o) => { t.addEventListener(k, f, o); L.push([t, k, f, o]); }, typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') && document.activeElement.type !== 'range';
    const KEYS = /^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/; let id = null, x = 0, y = 0;
    on(window, 'keydown', e => { if (!this.el.offsetParent || typing() || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape') return this.setWalk(false); if (KEYS.test(e.code)) { W.keys[e.code] = true; e.preventDefault(); } });
    on(window, 'keyup', e => { W.keys[e.code] = false; }); on(window, 'blur', () => { W.keys = {}; });
    on(el, 'pointerdown', e => { if (id !== null) return; id = e.pointerId; x = e.clientX; y = e.clientY; try { el.setPointerCapture(id); } catch (er) { /* */ } if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
    on(el, 'pointermove', e => { if (e.pointerId !== id) return; const k = 0.0042 * (e.pointerType === 'touch' ? 1.2 : 1); W.yaw += (e.clientX - x) * k; W.pitch = clamp(W.pitch + (e.clientY - y) * k, -1.35, 1.35); x = e.clientX; y = e.clientY; });
    ['pointerup', 'pointercancel'].forEach(k => on(el, k, e => { if (e.pointerId === id) id = null; }));
    const ta = el.style.touchAction; el.style.touchAction = 'none'; W.off = () => { L.forEach(([t, k, f, o]) => t.removeEventListener(k, f, o)); el.style.touchAction = ta; };
  };
  /** เรียกทุกเฟรมก่อนวาด · คืน true = ไม่ต้องให้ OrbitControls ขยับกล้อง */
  V._frame = function () { const t = performance.now(), dt = Math.min(0.25, (t - (this._ft || t)) / 1000); this._ft = t; if (this.walk) this._walkTick(dt); if (this.day) this._dayTick(dt); return !!this.walk; };
})(typeof self !== 'undefined' ? self : this);

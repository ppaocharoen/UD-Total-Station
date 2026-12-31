/*! houselook.js — ต่อเติม BmViewer.Viewer: ชุดแสดงผล "เหมือนจริง" และ "ส่องข้างใน" (ฉากเดียวกัน ต่างที่ความทึบ) (วัสดุทึบ ลายกระเบื้องหลังคา ฟ้า แดด เงา ต้นไม้ และเส้นขอบแบบภาพร่าง)
 * โหลดหลัง viewer3d.js sunpos.js plants.js · สร้างฉากแยกจากรูปทรงของโมเดลเดียวกัน ไม่แตะฉากเดิม ปริมาณ หรือราคา
 * รายละเอียดหน้าตาอ่านจาก drawing.scene (อยู่นอกแฮช) — ไม่มีก็แสดงได้จากสีและรูปทรงของโมเดล
 *   scene.mats   { ชื่อวัสดุ: { color, rough, metal, opacity, emissive, tile: [กว้าง, ยาว], color2, joint, shift, turn (วางด้านกว้างตามแกน Y) } }
 *   scene.body   สีผนังนอก: วาดผิวนอกของผนังที่มีงานผิวภายนอกด้วยวัสดุนี้ · scene.inner วัสดุผิวใน
 *   scene.groups { ชั้นข้อมูล: วัสดุ } · scene.ids { id ชิ้น: วัสดุ | null = ไม่วาด }
 *   scene.roof   { mat, cap, fascia: { h, mat }, gutter: { r, mat, prof: [[ออก, ขึ้น], …] ม. }, barge, vent: { w, h, up, mat }, gable }
 *   scene.windows { frame, trim, glass, curtain } · scene.doors { id: { k: 'wood'|'glass', mat, glass, surround } }
 *   scene.floors { id พื้น: วัสดุ } ผิวสำเร็จของห้อง (หนา finish_t เหนือแผ่นพื้น)
 *   scene.items  [{ m, box: [x0,y0,z0,x1,y1,z1] } | { m, bar: [[x,y,z],[x,y,z], r] } | { m, turn: [x, y, z, [[r, h], …]] } | { m, poly: [[x,y,z], …] }]
 *   scene.ground [{ poly, z, m }] · scene.far { z, m } · scene.garden (lib/plants.js) + z · scene.views [{ name, cam, to }]
 */
(function (root) {
  'use strict';
  if (!root.BmViewer || typeof THREE === 'undefined') return;
  const V = root.BmViewer.Viewer.prototype, P = (x, y, z) => new THREE.Vector3(x, z, -y), hyp = Math.hypot;
  const TILE = new Set(['cpac_tile', 'ceramic_tile', 'fibre_cement', 'shingle']);
  const BASE = {   // วัสดุตั้งต้น (สีบนจอ sRGB)
    roof: { color: '#594F48', color2: '#403B37', joint: '#2A2623', tile: [0.33, 0.30], shift: 0.5, kind: 'roof' }, cap: { color: '#4B4642', rough: 0.7 },
    trim: { color: '#E8E2D3', rough: 0.5 }, frame: { color: '#594840', rough: 0.35, metal: 0.2 }, glass: { color: '#3F4849', rough: 0.04, opacity: 0.62 }, curtain: { color: '#E0DACF', rough: 0.9 },
    wood: { color: '#735137', rough: 0.5 }, black: { color: '#262627', rough: 0.35 }, clear: { color: '#CFDADA', rough: 0.1, opacity: 0.22 }, inner: { color: '#DDD8CC', rough: 0.9 },
    ground: { color: '#5B6738', rough: 1, id: 1 } };
  const SKIP = new Set(['เหล็กเสริม', 'โครงคร่าวฝ้า', 'ท่อประปา', 'ท่อระบายน้ำ', 'ท่อร้อยสาย', 'หลังคา', 'ฐานราก', 'เสาเอ็น-ทับหลัง']);

  // แนวท่อ โครงสร้าง ไฟ: ฉายทับอาคารที่จางลง · SYS = ชั้นที่ปกติไม่เห็นในอาคารจริง
  const SYS = new Set([...SKIP].filter(g => g !== 'หลังคา' && g !== 'เหล็กเสริม')), WITH = { struct: ['เสา', 'คาน'], plumb: ['อุปกรณ์สุขาภิบาล'], elec: ['ดวงโคม', 'สวิตช์-เต้ารับ', 'ตู้ไฟ'] };
  /** "ส่องข้างใน": ส่วนที่ห่ออาคารในฉากเดียวกันจางลงเท่านี้ ส่วนข้างในทึบตามเดิม (ไม่สร้างฉากใหม่ ตำแหน่งจึงตรงกับ "เหมือนจริง" เสมอ) */
  const GHOST = { 'หลังคา': 0.10, 'ครอบหลังคา': 0.22, 'เชิงชาย-ปั้นลม': 0.16, 'รางน้ำฝน': 0.22, 'ผนัง': 0.13, 'ผนัง คสล.': 0.30, 'งานผิว': 0.10, 'ฝ้า': 0.10, 'พื้น': 0.24, 'ประตู-หน้าต่าง': 0.24, 'งานตกแต่ง': 0.16, 'เครื่องเรือน': 0.15, '@ground': 0.22, '': 0.15 };
  const PIPE = new Set(['ท่อประปา', 'ท่อระบายน้ำ', 'ท่อร้อยสาย']);
  const SETS = { roof: ['หลังคา', 'ครอบหลังคา', 'เชิงชาย-ปั้นลม', 'รางน้ำฝน'], wall: ['ผนัง', 'ผนัง คสล.', 'งานผิว', 'ประตู-หน้าต่าง'], struct: ['ฐานราก', 'เหล็กรูปพรรณ'], plumb: ['ท่อประปา', 'ท่อระบายน้ำ'], elec: ['ท่อร้อยสาย'] };

  // ---------------------------------------------------------------- กองรูปทรงตามวัสดุ
  class Bag {
    constructor() { this.b = {}; this.part = ''; this.tag = {}; }
    get(k) {   // แยกตามชั้นข้อมูลด้วย จึงปิดทีละชั้นได้ · r = ช่วงจุดของแต่ละชิ้น ใช้ซ่อนทีละชิ้น (ดูทีละชั้น ลำดับก่อสร้าง)
      const q = this.part + '|' + k, o = this.b[q] || (this.b[q] = { k, part: this.part, p: [], n: [], t: [], r: [] }), z = o.r[o.r.length - 1];
      if (!z || z[0] !== this.tag) o.r.push([this.tag, o.p.length / 3]); return o;
    }
    /** ผืนเรียบหลายเหลี่ยม (จุดเรียงรอบขอบ พิกัด .bm.json) · uv(จุด) = พิกัดลาย ม. · out = ทิศหันออก (พลิกให้ถูกด้าน เงาจึงไม่ทับผิวตัวเอง) · holes = ช่องเจาะ */
    poly(k, pts, uv, out, holes) {
      let v = pts.map(q => P(...q)); const n = new THREE.Vector3();
      for (let i = 0; i < v.length; i++) { const a = v[i], b = v[(i + 1) % v.length]; n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y); }
      if (n.lengthSq() < 1e-12) return; n.normalize(); if (out && n.dot(P(...out)) < 0) n.negate();
      const e = Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0).cross(n).normalize(), f = n.clone().cross(e).normalize(), e2 = f.clone().cross(n).normalize();
      const f2 = a => a.map(q => new THREE.Vector2(q.dot(e2), q.dot(f))), hv = (holes || []).map(h => h.map(q => P(...q))), h2 = hv.map(f2); let flat = f2(v); const o = this.get(k);
      if (THREE.ShapeUtils.isClockWise(flat)) { v = v.slice().reverse(); pts = pts.slice().reverse(); flat = flat.slice().reverse(); }
      hv.forEach((h, i) => { if (!THREE.ShapeUtils.isClockWise(h2[i])) { h.reverse(); h2[i].reverse(); } });
      const tris = THREE.ShapeUtils.triangulateShape(flat, h2); v = v.concat(...hv); flat = flat.concat(...h2);
      tris.forEach(tr => {
        const [a, b, c] = tr.map(i => flat[i]), ccw = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0;
        (ccw ? tr : [tr[0], tr[2], tr[1]]).forEach(i => { o.p.push(v[i].x, v[i].y, v[i].z); o.n.push(n.x, n.y, n.z); const w = uv ? uv(pts[i]) : null; o.t.push(w ? w[0] : NaN, w ? w[1] : NaN); });
      });
    }
    geo(k, g, mtx) {
      const o = this.get(k), q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, n = q.attributes.normal, a = new THREE.Vector3(), N = new THREE.Matrix3(); if (mtx) N.getNormalMatrix(mtx);
      if (!p || !n) return;
      for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); if (mtx) a.applyMatrix4(mtx); o.p.push(a.x, a.y, a.z); a.fromBufferAttribute(n, i); if (mtx) a.applyMatrix3(N).normalize(); o.n.push(a.x, a.y, a.z); o.t.push(NaN, NaN); }
    }
    box(k, x0, y0, z0, x1, y1, z1) { const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(z1 - z0), Math.abs(y1 - y0)); g.translate((x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2); this.geo(k, g); }
    bar(k, a, b, r) {
      const p = P(...a), q = P(...b), L = p.distanceTo(q); if (L < 1e-3) return; const g = new THREE.CylinderGeometry(r, r, L, 10);
      const m = new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()), new THREE.Vector3(1, 1, 1)); this.geo(k, g, m);
    }
  }

  // ---------------------------------------------------------------- วัสดุ
  const lin = c => new THREE.Color(c).convertSRGBToLinear();
  function pattern(d) {   // ลายซ้ำ 12 × 12 หน่วย: สีสลับระหว่างสองเฉด + ร่อง
    const n = 12, s = 64, cv = document.createElement('canvas'); cv.width = cv.height = n * s; const c = cv.getContext('2d'), a = new THREE.Color(d.color), b = new THREE.Color(d.color2 || d.color); let sd = 7;
    const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }, J = d.joint || '#6b6459';
    for (let j = 0; j < n; j++) for (let i = -1; i < n; i++) {
      const x = (i + (j % 2) * (d.shift || 0)) * s, y = (n - 1 - j) * s; if (i < 0 && !(j % 2 && d.shift)) continue;
      if (i >= 0) { c.fillStyle = '#' + a.clone().lerp(b, rnd()).getHexString(); c.fillRect(x, y, s, s); } else { c.fillStyle = d.color; c.fillRect(x, y, s, s); }
      c.fillStyle = J;
      if (d.kind === 'roof') { const g = c.createLinearGradient(0, y, 0, y + s * 0.12); g.addColorStop(0, J); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.globalAlpha = 0.6; c.fillRect(x, y, s, s * 0.1); c.fillStyle = J; c.globalAlpha = 0.45; c.fillRect(x, y, 2, s); c.globalAlpha = 1; }
      else { const w = Math.max(1, s * (d.gap || 0.006) / Math.min(...d.tile)); c.fillRect(x, y, w, s); c.fillRect(x, y, s, w); }
    }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t;
  }
  function material(d) {
    const m = new THREE.MeshStandardMaterial({ color: d.map || d.tile ? 0xffffff : lin(d.color), roughness: d.rough ?? 0.85, metalness: d.metal || 0, side: THREE.DoubleSide, envMapIntensity: 0.8 });
    if (d.tile) m.map = pattern(d); else if (d.map) { m.map = d.map.clone(); m.map.encoding = THREE.sRGBEncoding; m.map.repeat.set(1, 1); m.map.needsUpdate = true; m.color.copy(lin(d.color)); }
    if (d.opacity !== undefined && d.opacity < 1) { m.transparent = true; m.opacity = d.opacity; if (d.opacity < 0.5) m.depthWrite = false; }
    if (d.emissive) m.emissive.copy(lin(d.emissive)); return m;
  }
  // โทนสีแบบเป็นกลาง (Khronos PBR Neutral) ให้สีวัสดุบนจอใกล้สีที่เลือก
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
    `vec3 CustomToneMapping( vec3 color ) { color *= toneMappingExposure; float x = min(color.r, min(color.g, color.b)); float o = x < 0.08 ? x - 6.25 * x * x : 0.04; color -= o;
  float p = max(color.r, max(color.g, color.b)); if (p < 0.76) return color; float d = 0.24, q = 1.0 - d * d / (p + d - 0.76); color *= q / p; return mix(color, vec3(q), 1.0 - 1.0 / (0.15 * (p - q) + 1.0)); }`);

  // ---------------------------------------------------------------- หลังคา: ครอบสัน เชิงชาย รางน้ำ ปั้นลม หน้าจั่ว จากระนาบของโมเดล
  const RP = { ridge: ['ครอบหลังคา', 'ครอบสันหลังคา'], hip: ['ครอบหลังคา', 'ครอบตะเข้สัน'], verge: ['ครอบหลังคา', 'ครอบข้าง'], fascia: ['เชิงชาย-ปั้นลม', 'เชิงชาย'], soffit: ['เชิงชาย-ปั้นลม', 'ฝ้าชายคา'], barge: ['เชิงชาย-ปั้นลม', 'ปั้นลมหน้าจั่ว'], gable: ['เชิงชาย-ปั้นลม', 'ผิวหน้าจั่ว'], vent: ['เชิงชาย-ปั้นลม', 'ช่องลมหน้าจั่ว'], gutter: ['รางน้ำฝน', 'รางน้ำฝน'] };
  /** ส่วนของหลังคากระเบื้องเป็นชิ้นงานจริงในโมเดล 3D (แตะ เปิดปิด ค้นหาได้) · id = <หลังคา>@<ส่วน> หรือ scene.roof.ids[ส่วน] ถ้าโมเดลมีชิ้นนั้นแล้ว */
  V._roofPieces = function (m) {
    const S = scenePieces(m, Object.assign({}, ((m.drawing || {}).scene) || {})), defs = Object.assign({}, BASE, S.mats || {});
    (m.roofs || []).forEach(r => {
      if (!TILE.has(r.cover)) return; const B = new Bag(), ids = (S.roof || {}).ids || {}; B.len = {};
      Object.values(ids).forEach(id => { (this.byId[id] || []).forEach(ms => { const g = ms.parent; g.remove(ms); if (!g.children.length) { this.scene.remove(g); delete this.groups[ms.userData.group]; } }); delete this.byId[id]; });   // โมเดลมีชิ้นนี้แล้ว: ใช้รูปทรงจากหลังคาแทนแถบ id เดิม
      roofParts(B, r, S);
      Object.values(B.b).forEach(o => {
        const q = RP[o.part]; if (!q || !o.p.length) return; const g = new THREE.BufferGeometry(), d = defs[o.k] || BASE.trim; g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
        this._add(q[0], new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: d.color, side: THREE.DoubleSide })), ids[o.part] || (o.part === 'verge' && ids.cap) || `${r.id}@${o.part}`, q[1], { noEdge: true, look: o.k, host: r.id, part: o.part, len: B.len[o.part] || 0 });
      });
    });
  };
  /** รายละเอียดหน้าตาที่เป็นชิ้นงานในโมเดล (finishes[].place shape solid): วาด แตะ และคิดปริมาณจากชิ้นเดียวกัน · of = รูปทรงของชิ้นที่มีอยู่แล้ว (ใช้แทนรูปเดิม ไม่คิดปริมาณซ้ำ) */
  V._solidPieces = function (m) {
    const defs = Object.assign({}, BASE, (((m.drawing || {}).scene) || {}).mats || {}), of = this.ofSet = new Set();
    (m.finishes || []).forEach(f => (f.place || []).forEach(pc => {
      const sl = pc.shape === 'slab' && (m.slabs || []).find(q => q.id === pc.slab); if (pc.shape !== 'solid' && !sl) return; const B = new Bag(), k = pc.mat, d = defs[k] || BASE.trim, host = f.of && (this.byId[f.of] || [])[0], id = f.of || f.id;
      if (sl) B.poly(k, sl.polygon.map(q => [q[0], q[1], sl.top + (sl.finish_t || 0.01)]), null, [0, 0, 1]);   // ผิวพื้นของห้อง
      (pc.box || []).forEach(b => B.box(k, ...b)); (pc.poly || []).forEach(p => B.poly(k, p)); (pc.bar || []).forEach(b => B.bar(k, ...b));
      (pc.turn || []).forEach(t => { const g = new THREE.LatheGeometry(t[3].map(q => new THREE.Vector2(q[0], q[1])), 28); g.computeVertexNormals(); g.translate(t[0], t[2], -t[1]); B.geo(k, g); });
      const gn = host ? host.userData.group : f.cat === 'furniture' ? 'เครื่องเรือน' : 'งานตกแต่ง', info = host ? host.userData.info : f.spec; if (f.of) of.add(f.of);
      Object.values(B.b).forEach(o => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); this._add(gn, new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: d.color, side: THREE.DoubleSide })), id, info, { noEdge: true, look: k }); });
    }));
  };
  /** ค่าหน้าตาที่ผูกกับชิ้นงาน (ผิวพื้น คิ้ว ม่าน ต้นไม้) → รวมเข้าฉากตอนสร้าง */
  function scenePieces(m, S) {
    const ids = {}, win = {}, gd = {};
    (m.finishes || []).forEach(f => (f.place || []).forEach(p => { if (p.shape === 'slab_face') ids[p.slab] = p.mat; else if (p.shape === 'open_trim') win.trim = p.mat; else if (p.shape === 'open_curtain') win.curtain = p.mat; else if (p.shape === 'garden') gd[p.key] = p.at; }));
    const cl = (m.finishes || []).filter(f => f.kind === 'ceiling' && String(f.id).startsWith('CL')).flatMap(f => f.rects || []); if (cl.length) S.ceil = cl;   // ฝ้าในอาคาร: แผ่นใต้ชายคาเว้นช่วงนี้ให้เห็นฝ้าตามระดับจริง
    if (Object.keys(ids).length) S.ids = Object.assign({}, S.ids, ids);
    if (S.windows && Object.keys(win).length) S.windows = Object.assign({}, S.windows, win); if (Object.keys(gd).length) S.garden = Object.assign({}, S.garden, gd); return S;
  }
  function roofParts(B, r, S) {
    const seg = (k, a, b) => { B.part = k; if (B.len) B.len[k] = (B.len[k] || 0) + hyp(...a.map((v, i) => v - b[i])); };
    const R = S.roof || {}, planes = root.BmViewer.roofPlanes(r), sn = Math.sin((r.pitch || 25) * Math.PI / 180) || 1, z0 = r.eave, E = [];
    planes.forEach((pl, k) => {
      let n = [0, 0, 0]; pl.forEach((a, i) => { const b = pl[(i + 1) % pl.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); });
      if (n[2] < 0) n = n.map(v => -v); const h = hyp(n[0], n[1]) || 1, nl = hyp(...n), nn = n.map(v => v / nl), up = [-n[0] / h, -n[1] / h];   // up = ทิศขึ้นลาดในแปลน
      const flat = h < 1e-6 * n[2]; B.poly(R.mat || 'roof', pl, q => [flat ? q[0] : q[0] * up[1] - q[1] * up[0] + 100, flat ? q[1] : (q[2] - z0) / sn], [0, 0, 1]);
      pl.forEach((a, i) => E.push({ a, b: pl[(i + 1) % pl.length], k, up, n: nn, tan: h / Math.abs(n[2]), c: pl }));
    });
    const inside = (p, c) => { let s = false; c.forEach((a, i) => { const b = c[(i + 1) % c.length]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) s = !s; }); return s; };
    const caps = [], free = [];
    // ทิศของปีกครอบ: อยู่ในระนาบหลังคา ตั้งฉากกับสัน ชี้เข้าผืน
    const wing = (g, u, m) => { let w = [g.n[1] * u[2] - g.n[2] * u[1], g.n[2] * u[0] - g.n[0] * u[2], g.n[0] * u[1] - g.n[1] * u[0]]; if (!inside([m[0] + w[0] * 0.03, m[1] + w[1] * 0.03], g.c)) w = w.map(v => -v); return { n: g.n, w }; };
    E.forEach((e, ei) => {
      const d = e.b.map((v, i) => v - e.a[i]), L = hyp(...d); if (L < 1e-3) return; const u = d.map(v => v / L), hit = [];
      E.forEach((f, fi) => { if (f.k === e.k) return;
        const pr = q => { const w = q.map((v, i) => v - e.a[i]), t = w[0] * u[0] + w[1] * u[1] + w[2] * u[2]; return [t, hyp(...w.map((v, i) => v - u[i] * t))]; }, [t0, d0] = pr(f.a), [t1, d1] = pr(f.b);
        if (d0 > 0.03 || d1 > 0.03) return; const lo = Math.max(0, Math.min(t0, t1)), hi = Math.min(L, Math.max(t0, t1)); if (hi - lo < 0.05) return; hit.push([lo, hi]); if (fi < ei) return;
        const at = t => e.a.map((v, i) => v + u[i] * t), m = at((lo + hi) / 2), hl = hyp(u[0], u[1]) || 1, side = g => { const q = [-u[1] / hl, u[0] / hl], s = inside([m[0] + q[0] * 0.02, m[1] + q[1] * 0.02], g.c) ? 1 : -1; return s * (q[0] * g.up[0] + q[1] * g.up[1]) * g.tan; };
        if (side(e) + side(f) < -0.05) caps.push([at(lo), at(hi), wing(e, u, m), wing(f, u, m)]);   // หักลงสองข้าง = สัน/ตะเข้สัน
      });
      hit.sort((p, q) => p[0] - q[0]); let t = 0; const add = (p, q) => { if (q - p > 0.05) free.push({ e, a: e.a.map((v, i) => v + u[i] * p), b: e.a.map((v, i) => v + u[i] * q), u }); };
      hit.forEach(([p, q]) => { add(t, p); t = Math.max(t, q); }); add(t, L);
    });
    const CM = R.cap || 'cap', ends = [];
    caps.forEach(([a, b, s, t]) => { seg(Math.abs(a[2] - b[2]) < 0.02 ? 'ridge' : 'hip', a, b);
      const up = s.n.map((v, i) => v + t.n[i]), ul = hyp(...up); up.forEach((v, i) => { up[i] = v / ul; }); const p = (g, d, h) => g.w.map((v, i) => v * d + g.n[i] * h);
      capRow(B, CM, a, b, [p(s, 0.135, 0), p(s, 0.135, 0.022), p(s, 0.06, 0.040), p(s, 0.022, 0.056), up.map(v => v * 0.064), p(t, 0.022, 0.056), p(t, 0.06, 0.040), p(t, 0.135, 0.022), p(t, 0.135, 0)], true);
      [a, b].forEach(q => { const h = ends.find(x => hyp(...x.q.map((v, i) => v - q[i])) < 0.05); if (h) h.c++; else ends.push({ q, c: 1 }); });
    });
    B.part = 'ridge'; ends.filter(x => x.c > 2).forEach(({ q }) => { const g = new THREE.SphereGeometry(0.15, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, 0.5, 1); g.translate(q[0], q[2] + 0.012, -q[1]); B.geo(CM, g); });   // ครอบสามทางตรงจุดที่สันมาชนกัน
    if (!R.fascia) return;
    const fh = R.fascia.h || 0.24, fm = R.fascia.mat || 'trim', G = (r.planes || []).filter(p => p.kind === 'gablet').map(p => {
      const lo = Math.min(...p.pts.map(q => q[2])), base = p.pts.filter(q => q[2] < lo + 0.05), a = base[0], b = base[base.length - 1], L = hyp(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; return { p, a, b, L, u, n: [u[1], -u[0]], lo, hi: Math.max(...p.pts.map(q => q[2])) }; });
    const onG = q => { let best = null; G.forEach(g => { const w = [q[0] - g.a[0], q[1] - g.a[1]], t = w[0] * g.u[0] + w[1] * g.u[1], d = w[0] * g.n[0] + w[1] * g.n[1]; if (t > -0.05 && t < g.L + 0.05 && Math.abs(d) < 1.2 && (!best || Math.abs(d) < Math.abs(best.d))) best = { g, d }; }); return best; };
    const pj = (q, h) => [q[0] - h.g.n[0] * h.d, q[1] - h.g.n[1] * h.d];
    // เชิงชายกับฝ้าชายคา: กล่องตามขอบชายคา (ส่วนที่ยื่นหน้าจั่วใช้ปั้นลมแทน)
    const rk = free.filter(f => Math.abs(f.u[2]) > 0.05); rk.forEach(f => { const h = onG(f.a); if (h && Math.abs(h.d) > 0.02) { h.g.out = Math.sign(h.d); f.h = h; } });
    let ol = r.outline.map(q => { const h = onG(q); return h && h.g.out && h.d * h.g.out > 0.02 ? pj(q, h) : q; }); ol = ol.filter((q, i) => { const w = ol[(i + ol.length - 1) % ol.length]; return hyp(q[0] - w[0], q[1] - w[1]) > 0.02; });
    B.part = 'fascia'; prism(B, fm, ol, z0 - fh, z0 - 0.02, 'soffit', S.ceil); if (B.len) B.len.fascia = free.filter(f => Math.abs(f.u[2]) <= 0.05 && f.a[2] < z0 + 0.05).reduce((s, f) => s + hyp(...f.a.map((v, i) => v - f.b[i])), 0);
    if (R.gutter) {
      const gs = free.filter(f => Math.abs(f.u[2]) <= 0.05 && f.a[2] <= z0 + 0.05 && hyp(f.b[0] - f.a[0], f.b[1] - f.a[1]) >= 0.5), pf = R.gutter.prof, gm = R.gutter.mat || 'frame', near = (p, q) => hyp(p[0] - q[0], p[1] - q[1]) < 0.03;
      gs.forEach(f => {
        const n = [-f.e.up[0], -f.e.up[1]]; seg('gutter', f.a, f.b);
        if (!pf) return B.bar(gm, [f.a[0] + n[0] * 0.05, f.a[1] + n[1] * 0.05, z0 - 0.07], [f.b[0] + n[0] * 0.05, f.b[1] + n[1] * 0.05, z0 - 0.07], R.gutter.r || 0.06);
        // รางตามรูปหน้าตัด prof = [[ออกจากหน้าเชิงชาย, ขึ้นจากชายคา], …] ม. เปิดด้านบน · มุมต่อกันตัดเฉียงครึ่งมุม · ปลายที่ไม่ต่อกับรางอื่นปิดหัว · เว้น 6 มม. กันผิวซ้อนกับเชิงชาย
        const [A, C] = [f.a, f.b].map(p => { const g = gs.find(x => x !== f && (near(x.a, p) || near(x.b, p))), m = g ? [-g.e.up[0], -g.e.up[1]] : n, k = 1 + n[0] * m[0] + n[1] * m[1], w = g && k > 0.2 ? [(n[0] + m[0]) / k, (n[1] + m[1]) / k] : n;
          return { cap: !(g && k > 0.2), q: pf.map(([d, z]) => [p[0] + w[0] * (d + 0.006), p[1] + w[1] * (d + 0.006), z0 + z]) }; });
        for (let i = 0; i + 1 < pf.length; i++) { const d = pf[i + 1][0] - pf[i][0], z = pf[i + 1][1] - pf[i][1]; B.poly(gm, [A.q[i], C.q[i], C.q[i + 1], A.q[i + 1]], null, [-n[0] * z, -n[1] * z, d].map(v => -v)); }
        [[A, -1], [C, 1]].forEach(([e, s]) => { if (e.cap) B.poly(gm, e.q, null, [f.u[0] * s, f.u[1] * s, 0]); });
      });
    }
    rk.forEach(f => {   // ปั้นลม + ฝ้าเอียงใต้ชายหน้าจั่ว + ครอบข้าง
      const { a, b } = f, h = f.h, ou = h ? [h.g.n[0] * h.g.out, h.g.n[1] * h.g.out, 0] : undefined, bh = R.barge || 0.26, i = h ? [-h.g.n[0] * h.g.out * 0.05, -h.g.n[1] * h.g.out * 0.05] : [0, 0], q = [[a, 0], [b, 0], [b, -bh], [a, -bh]].map(([p, d]) => [p[0], p[1], p[2] + d]), w = q.map(p => [p[0] + i[0], p[1] + i[1], p[2]]);
      seg('barge', a, b); B.poly(fm, q, null, ou); B.poly(fm, w, null, ou && ou.map(x => -x)); B.poly(fm, [q[3], q[2], w[2], w[3]], null, [0, 0, -1]); seg('verge', a, b); { const g = wing(f.e, f.u, a.map((v, i) => (v + b[i]) / 2)), p = (d, z) => g.w.map((v, i) => v * d + g.n[i] * z); capRow(B, CM, a, b, [p(0.13, 0), p(0.13, 0.022), p(-0.01, 0.036), p(-0.028, 0.02), p(-0.028, 0).map((v, i) => v - (i === 2 ? 0.10 : 0)), p(0, 0).map((v, i) => v - (i === 2 ? 0.10 : 0))], false); }
      B.part = 'soffit'; if (h) B.poly(fm, [[...a.slice(0, 2), a[2] - 0.03], [...b.slice(0, 2), b[2] - 0.03], [...pj(b, h), b[2] - 0.03], [...pj(a, h), a[2] - 0.03]], null, [0, 0, -1]);
    });
    G.forEach(g => {
      const s = g.out || 1, at = (t, d, z) => [g.a[0] + g.u[0] * t + g.n[0] * s * d, g.a[1] + g.u[1] * t + g.n[1] * s * d, z]; B.part = 'gable'; B.poly(R.gable || 'body', g.p.pts.map(q => [q[0] + g.n[0] * s * 0.012, q[1] + g.n[1] * s * 0.012, q[2]]), null, [g.n[0] * s, g.n[1] * s, 0]);
      const bx = (k, t0, t1, d0, d1, a0, a1) => { const c = (t, d) => at(t, d, 0).slice(0, 2), q = [c(t0, d0), c(t1, d0), c(t1, d1), c(t0, d1)]; prism(B, k, q, a0, a1); };
      B.part = 'fascia'; bx(fm, 0, g.L, 0, 0.10, z0 - fh, z0 - 0.04); B.part = 'vent'; const v = R.vent; if (!v) return; const top = g.p.pts.reduce((p, q) => q[2] > p[2] ? q : p), c = (top[0] - g.a[0]) * g.u[0] + (top[1] - g.a[1]) * g.u[1], z = z0 + (v.up ?? 0.42), w = v.w / 2;
      [[c - w - 0.1, c - w, z - 0.1, z + v.h + 0.1], [c + w, c + w + 0.1, z - 0.1, z + v.h + 0.1], [c - w, c + w, z - 0.1, z], [c - w, c + w, z + v.h, z + v.h + 0.1]].forEach(q => bx(fm, q[0], q[1], 0, 0.10, q[2], q[3]));
      for (let k = z + 0.02; k < z + v.h - 0.03; k += 0.075) { B.poly(v.mat || fm, [at(c - w, 0.075, k), at(c + w, 0.075, k), at(c + w, 0.02, k + 0.07), at(c - w, 0.02, k + 0.07)], null, [g.n[0] * s, g.n[1] * s, 0]); }
    });
  }
  /** แถวครอบหลังคาเป็นท่อนซ้อนเกย: ท่อนบนทับหัวท่อนล่าง · prof = จุดหน้าตัดวัดจากแนวสัน */
  function capRow(B, k, a, b, prof, face) {
    if (a[2] > b[2]) [a, b] = [b, a]; const d = b.map((v, i) => v - a[i]), L = hyp(...d), u = d.map(v => v / L), n = Math.max(1, Math.round(L / 0.36)), st = L / n, c = [0, 1, 2].map(i => prof.reduce((s, q) => s + q[i], 0) / prof.length);
    const top = prof.reduce((p, q) => (q[2] > p[2] ? q : p)), tl = hyp(...top) || 1, lift = top.map(v => v / tl * 0.016);
    for (let i = 0; i < n; i++) {
      const t0 = i * st, t1 = Math.min(L + 0.02, (i + 1) * st + 0.06), A = prof.map(q => q.map((v, j) => a[j] + u[j] * t0 + v + lift[j])), Z = prof.map(q => q.map((v, j) => a[j] + u[j] * t1 + v));
      for (let j = 0; j + 1 < prof.length; j++) { const e = prof[j + 1].map((v, m) => (v + prof[j][m]) / 2 - c[m]); B.poly(k, [A[j], A[j + 1], Z[j + 1], Z[j]], null, e); }
      const w = u.map(v => -v); if (face) { const h = prof.length >> 1; B.poly(k, [a.map((v, j) => v + u[j] * t0), ...A.slice(0, h + 1)], null, w); B.poly(k, [a.map((v, j) => v + u[j] * t0), ...A.slice(h)], null, w); } else B.poly(k, A, null, w);
    }
  }
  /** รูปหลายเหลี่ยมแนวฉาก หักสี่เหลี่ยม cut (ขยายถึงศูนย์ผนังราว 0.10 ม.) → ช่องย่อยที่ใช้มุมร่วมกัน ขอบในจึงไม่ขึ้นเส้น */
  function cells(q, cut) {
    const R = cut.map(c => [c[0] - 0.1, c[1] - 0.1, c[2] + 0.1, c[3] + 0.1]), ax = i => [...new Set(q.map(p => p[i]).concat(R.flatMap(c => [c[i], c[i + 2]])).map(v => +v.toFixed(3)))].sort((a, b) => a - b), X = ax(0), Y = ax(1), o = [];
    const has = (x, y) => { let s = false; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) s = !s; }); return s; };
    for (let i = 0; i + 1 < X.length; i++) for (let j = 0; j + 1 < Y.length; j++) { const x = (X[i] + X[i + 1]) / 2, y = (Y[j] + Y[j + 1]) / 2; if (has(x, y) && !R.some(c => x > c[0] && x < c[2] && y > c[1] && y < c[3])) o.push([[X[i], Y[j]], [X[i + 1], Y[j]], [X[i + 1], Y[j + 1]], [X[i], Y[j + 1]]]); }
    return o;
  }
  function prism(B, k, q, z0, z1, flat, cut) { if (q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) < 0) q = q.slice().reverse(); const side = B.part; if (flat) B.part = flat; (cut ? cells(q, cut) : [q]).forEach(c => { B.poly(k, c.map(p => [...p, z1])); B.poly(k, c.map(p => [...p, z0]).reverse()); }); B.part = side; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; B.poly(k, [[...a, z0], [...b, z0], [...b, z1], [...a, z1]]); }); }

  // ---------------------------------------------------------------- ผนังนอก ประตู หน้าต่าง
  /** แกนของผนังตรง: at(u ตามแนว, d จากผิวนอกออกไป, z) */
  function wallAxis(w, side) { const [a, b] = w.path, L = hyp(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, s = side === 'L' ? 1 : -1, n = [-uy * s, ux * s], h = w.t / 2; return { L, at: (u, d, z) => [a[0] + ux * u + n[0] * (h + d), a[1] + uy * u + n[1] * (h + d), z] }; }
  function openingLook(B, A, o, t, w, S) {
    const W = S.windows, D = (S.doors || {})[o.id], z0 = w.bottom + (t.sill || 0), z1 = z0 + t.h, x0 = o.at - t.w / 2, x1 = o.at + t.w / 2;
    const bx = (k, u0, u1, d0, d1, a0, a1) => { const c = (u, d) => A.at(u, d, 0).slice(0, 2); prism(B, k, [c(u0, d0), c(u1, d0), c(u1, d1), c(u0, d1)], a0, a1); };
    const ring = (k, g, d0, d1, u0, u1, a0, a1) => { bx(k, u0, u0 + g, d0, d1, a0, a1); bx(k, u1 - g, u1, d0, d1, a0, a1); bx(k, u0 + g, u1 - g, d0, d1, a0, a0 + g); bx(k, u0 + g, u1 - g, d0, d1, a1 - g, a1); };
    if (D) {
      const M = D.mat || 'wood';
      if (D.k === 'glass') { const e = 0.12; bx(M, x0, x1, -0.11, -0.05, z0, z0 + 0.3); bx(M, x0, x1, -0.11, -0.05, z1 - 0.13, z1); bx(M, x0, x0 + e, -0.11, -0.05, z0 + 0.3, z1 - 0.13); bx(M, x1 - e, x1, -0.11, -0.05, z0 + 0.3, z1 - 0.13); bx(M, x0 + e, x1 - e, -0.11, -0.05, z0 + 0.98, z0 + 1.04); bx(D.glass || 'clear', x0 + e, x1 - e, -0.084, -0.076, z0 + 0.3, z1 - 0.13); }
      else { bx(M, x0, x1, -0.11, -0.05, z0, z1); bx('black', x0 + 0.12, x0 + 0.24, -0.06, -0.035, z0 + 0.3, z1 - 0.3); B.bar('frame', A.at(x1 - 0.12, 0, z0 + 0.7), A.at(x1 - 0.12, 0, z0 + 1.5), 0.014); }
      if (D.surround) { const c = o.at, h = t.w / 2, T = W.trim || 'trim'; [-1, 1].forEach(s => bx(T, c + s * (h + 0.11) - 0.11, c + s * (h + 0.11) + 0.11, -0.02, 0.07, z0, z1 + 0.02)); bx(T, c - h - 0.3, c + h + 0.3, -0.02, 0.10, z1 + 0.02, z1 + 0.24); bx(T, c - h - 0.36, c + h + 0.36, -0.02, 0.16, z1 + 0.24, z1 + 0.30); }
      return;
    }
    const F = W.frame || 'frame', sl = t.kind === 'door', hi = !sl && t.h < 0.9, n = sl ? (t.w > 2.2 ? 4 : t.w > 1.6 ? 3 : 2) : hi ? Math.max(2, Math.round(t.w / 0.6)) : 2, g = 0.05;
    ring(F, g, -0.165, -0.075, x0, x1, z0, z1);
    for (let i = 1; i < n; i++) { const u = x0 + t.w * i / n, m = n % 2 === 0 && i === n / 2 ? g * 0.8 : 0.02; bx(F, u - m, u + m, -0.15, -0.09, z0 + g, z1 - g); }
    bx(W.glass || 'glass', x0 + g, x1 - g, -0.124, -0.116, z0 + g, z1 - g);
    if (!sl && !hi && W.trim) ring(W.trim, 0.12, -0.04, 0.06, x0 - 0.12, x1 + 0.12, z0 - 0.12, z1 + 0.12);
    if (!hi && W.curtain) [0, 1].forEach(s => { const cw = t.w * 0.11, a = s ? x1 - cw : x0, m = 40; for (let i = 0; i < m; i++) { const q = j => [a + cw * j / m, -0.28 - 0.035 * Math.sin(j * 1.65)], [u0, d0] = q(i), [u1, d1] = q(i + 1); B.poly(W.curtain, [A.at(u0, d0, z0 + 0.02), A.at(u1, d1, z0 + 0.02), A.at(u1, d1, z1), A.at(u0, d0, z1)]); } });
  }

  // ---------------------------------------------------------------- สร้างฉาก
  const EG = id => new THREE.ShaderMaterial({ side: THREE.DoubleSide, clipping: true, uniforms: { id: { value: id } },
    vertexShader: 'varying vec3 n; varying float d;\n#include <clipping_planes_pars_vertex>\nvoid main() { n = normalMatrix * normal; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); d = -mvPosition.z; gl_Position = projectionMatrix * mvPosition;\n#include <clipping_planes_vertex>\n}',
    fragmentShader: 'uniform float id; varying vec3 n; varying float d;\n#include <clipping_planes_pars_fragment>\nvoid main() {\n#include <clipping_planes_fragment>\nvec3 v = normalize(n) * (gl_FrontFacing ? 1.0 : -1.0); v /= abs(v.x) + abs(v.y) + abs(v.z); vec2 e = v.z >= 0.0 ? v.xy : (1.0 - abs(v.yx)) * vec2(v.x >= 0.0 ? 1.0 : -1.0, v.y >= 0.0 ? 1.0 : -1.0); gl_FragColor = vec4(e, id, 1.0 / max(d, 0.001)); }' });
  const EDGE = `precision highp float; varying vec2 u; uniform highp sampler2D g; uniform vec2 px; uniform float k, ss, lim, al;
vec3 dec(vec2 e) { vec3 v = vec3(e, 1.0 - abs(e.x) - abs(e.y)); if (v.z < 0.0) v.xy = (1.0 - abs(v.yx)) * vec2(v.x >= 0.0 ? 1.0 : -1.0, v.y >= 0.0 ? 1.0 : -1.0); return normalize(v); }
float pr(vec4 c, vec4 a, vec4 b) { return abs(a.w + b.w - 2.0 * c.w) / max(max(c.w, max(a.w, b.w)), 1e-5) > lim ? 1.0 : 0.0; }
float cr(vec4 c, vec4 a) { if (c.z < -0.5 || a.z < -0.5) return 0.0; if (max(c.z, a.z) < 1.5) return 0.0; if (abs(c.z - a.z) > 0.25) return 1.0; return dot(dec(c.xy), dec(a.xy)) < 0.90 ? 1.0 : 0.0; }
float th(vec4 a, vec4 b) { return cr(a, b) < 0.5 && a.z > -0.5 && b.z > -0.5 && max(a.z, b.z) > 1.5 && abs(a.w - b.w) < 0.004 * max(a.w, b.w) ? 0.0 : 1.0; }   // บ่าบางกว่า 1 จุดบนจอ (สองข้างเป็นระนาบเดียวกัน) ไม่ต้องขีด ไม่งั้นเป็นเส้นประ
vec2 at(vec2 p) { vec4 c = texture2D(g, p); if (c.z < -0.5) return vec2(0.0, c.w); vec2 o = px * k; vec4 r = texture2D(g, p + vec2(o.x, 0.0)), t = texture2D(g, p + vec2(0.0, o.y));
  vec2 q = px * k * 2.0; vec4 a = texture2D(g, p + vec2(q.x, 0.0)), b = texture2D(g, p - vec2(q.x, 0.0)), d = texture2D(g, p + vec2(0.0, q.y)), f = texture2D(g, p - vec2(0.0, q.y));
  float e = max(cr(c, r) * th(c, a) * th(texture2D(g, p - vec2(o.x, 0.0)), r), cr(c, t) * th(c, d) * th(texture2D(g, p - vec2(0.0, o.y)), t));
  float m = 0.0; if (min(min(a.z, b.z), min(d.z, f.z)) > -0.5 && max(c.z, max(max(a.z, b.z), max(d.z, f.z))) > 1.5) m = max(pr(c, a, b), pr(c, d, f)); return vec2(max(e, m), max(c.w, max(max(a.w, b.w), max(d.w, f.w)))); }
void main() { float s = 0.0, w = 0.0; for (int i = 0; i < 4; i++) { vec2 o = ss > 1.5 ? (vec2(float(i - (i / 2) * 2), float(i / 2)) - 0.5) * px : vec2(0.0); vec2 e = at(u + o); s += e.x; w = max(w, e.y); if (ss < 1.5) { s *= 4.0; break; } }
  gl_FragColor = vec4(0.07, 0.065, 0.06, al * s * 0.25 * mix(0.92, 0.22, smoothstep(16.0, 70.0, 1.0 / max(w, 1e-4)))); }`;
  const skyMat = () => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 p; void main() { float h = clamp(normalize(p).y, 0.0, 1.0); gl_FragColor = vec4(mix(vec3(0.62, 0.72, 0.79), vec3(0.17, 0.36, 0.62), pow(h, 0.55)), 1.0);\n#include <encodings_fragment>\n}' });

  // ---------------------------------------------------------------- แสงตามเวลาและเดินชม: วัสดุชุดเดียวกัน รับแดดและแสงกระจายจาก daylight.js
  let seq = 0;
  V._houseTris = function () { const H = this.house; if (!H.built) this._houseBuild(); return H.src.filter(h => this._partOn(h.part)); };
  V._partOn = function (p) { return p === '@ground' ? this.groundOn !== false : !p || !this.groups[p] || this.groups[p].visible; };
  V._houseSig = function () { const H = this.house; return H.key0 + Object.keys(SETS).concat('พื้น', 'บันได', 'เสา', 'คาน').map(k => (SETS[k] || [k]).map(g => (this._partOn(g) ? 1 : 0)).join('')).join(''); };
  /** ชั้นที่ปกติซ่อนอยู่ข้างในอาคารจริง (ชุด "เหมือนจริง" เริ่มโดยไม่เปิด) */
  V.houseInner = function (g) { const R = (((this._m || {}).drawing || {}).scene || {}).roof; return SYS.has(g) || (g === 'เหล็กรูปพรรณ' && !!(R && R.fascia)); };
  /** สวิตช์ในแถบ: roof wall = เห็นอยู่ไหม · struct plumb elec = ฉายแนวอยู่ไหม · null = โมเดลไม่มี */
  V.houseHas = function (k) { if (this.houseSee() && k !== 'roof' && k !== 'wall') { const g = [...SETS[k], ...WITH[k]].filter(n => this.groups[n] && this.groups[n].children.length); return g.length ? g.some(n => this.groups[n].visible) : null; } const gs = SETS[k].filter(g => this.groups[g] && this.groups[g].children.length); return !gs.length ? null : k === 'roof' || k === 'wall' ? gs.some(g => this.groups[g].visible) : !!(this.house && this.house.o[k]) || (SETS[k].some(g => this.houseInner(g) && this.groups[g]) && gs.filter(g => this.houseInner(g)).length > 0 && gs.filter(g => this.houseInner(g)).every(g => this.groups[g].visible)); };
  V.houseSet = function (k, on) { const H = this.house; if (!H) return; if (this.houseSee() && k !== 'roof' && k !== 'wall') { [...SETS[k], ...WITH[k]].forEach(g => this.setVisible(g, on)); return; } if (k !== 'roof' && k !== 'wall') H.o[k] = on; SETS[k].forEach(g => { if (k === 'roof' || k === 'wall' || this.houseInner(g)) this.setVisible(g, on); }); };
  V.houseClean = function () { return !this.houseSee() && !this._sysGroups().size && !this.hl.size && !this.xray && !this.iso && !this.scope && !this.state && !this.tcol && !this.clipPlane && this.houseHas('roof') !== false && this.houseHas('wall') !== false; };
  V.houseSee = function () { const H = this.house; return !!(H && H.o.see && !this.walk); };
  V._sysGroups = function () { if (this.houseSee()) return new Set(); const H = this.house, out = new Set(Object.keys(this.groups).filter(g => (this.houseInner(g) && this.groups[g].visible) || (H.o.show || []).includes(g))); if (this.scope || this.state) [...out].forEach(g => { if (!PIPE.has(g) || this.state) out.delete(g); }); Object.keys(WITH).forEach(k => { if (H.o[k]) [...SETS[k], ...WITH[k]].forEach(g => { if (this.groups[g] && this.groups[g].visible) out.add(g); }); }); return out; };
  /** วาดแนวท่อ โครงสร้าง ไฟ ทับอาคารที่จางลง: เห็นตำแหน่งจริงโดยไม่ต้องรื้อผนัง */
  V._houseSys = function (H, R, cam) {
    const on = this._sysGroups(), xt = this._sysExtra(); Object.keys(xt).forEach(g => on.has(g) || on.add(g + '*')); const sig = [...on].join(), mk = this.markGrp && this.markGrp.visible, gr = this.gridGrp && this.gridGrp.visible; const pop = this._housePop(), hard = this.iso && this.iso.mode === 'hide' ? 1 : pop ? 0.66 : 0.5; if (!sig && !mk && !gr && !pop) return;
    if (!H.sys) { H.sys = new THREE.Scene(); H.sys.add(new THREE.HemisphereLight(0xffffff, 0x8a857c, 0.75)); const l = new THREE.DirectionalLight(0xffffff, 0.55); l.position.set(0.5, 1, 0.7); H.sys.add(l); H.sg = {}; H.veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', uniforms: { a: { value: 0.5 } }, fragmentShader: 'uniform float a; void main() { gl_FragColor = vec4(0.95, 0.955, 0.95, a); }' })); H.veil.frustumCulled = false; H.vs = new THREE.Scene(); H.vs.add(H.veil); }
    on.forEach(g => { if (H.sg[g]) return; const G = H.sg[g] = new THREE.Group(); G.userData.mats = {}; H.sys.add(G); const xf = g.endsWith('*') && xt[g.slice(0, -1)]; this.groups[g.replace('*', '')].children.forEach(ms => {
      if (!ms.isMesh || ms.userData.rebar || (xf && !xf(ms))) return; const c = ms.userData.baseColor !== undefined ? ms.userData.baseColor : ms.material.color.getHex(), mt = G.userData.mats[c] || (G.userData.mats[c] = new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide })); ms.updateMatrixWorld(true);
      const q = new THREE.Mesh(ms.geometry, mt); q.matrixAutoUpdate = false; q.matrix.copy(ms.matrixWorld); q.userData.src = ms; G.add(q); }); });
    Object.entries(H.sg).forEach(([g, G]) => { G.visible = on.has(g); if (G.visible) G.children.forEach(q => { q.visible = q.userData.src.visible || !!(this.iso && !this.scope && !this.state); }); }); R.toneMapping = THREE.NoToneMapping; R.outputEncoding = THREE.LinearEncoding; R.autoClear = false; const c0 = R.clippingPlanes; R.clippingPlanes = [];
    const va = H.veil.material.uniforms.a, draw = (sc, a) => { va.value = a; R.shadowMap.enabled = false; R.clippingPlanes = []; R.render(H.vs, cam); R.clearDepth(); R.clippingPlanes = c0.concat(this.clipPlane ? [this.clipPlane] : []); R.render(sc, cam); R.clippingPlanes = []; };
    if (sig) draw(H.sys, 0.5); if (pop) draw(pop, hard);
    [gr && this.gridGrp, mk && this.markGrp].forEach(o => { if (!o) return; const p = o.parent; p.remove(o); const t = new THREE.Scene(); t.add(o); R.render(t, cam); t.remove(o); p.add(o); });
    R.clippingPlanes = c0; R.autoClear = true;
  };
  /** ชุดโครงสร้าง: ชิ้นโครงสร้างที่อยู่ในชั้นอื่น · ผนัง/เสา คสล. ฐานแผ่ใต้ดิน และเสาเอ็น-คานเอ็นนอกแนวหลังคา (รั้ว) → { ชั้น: เงื่อนไขของชิ้น } */
  V._sysExtra = function () {
    const H = this.house, X = {}; if (!H || !H.o.struct || this.scope || this.state || this.houseSee()) return X; const m = this._m, gl = ((m.levels || []).find(l => l.name === 'GL') || { z: 0 }).z, low = new Set((m.slabs || []).filter(s => s.top < Math.min(0, gl) - 0.05).map(s => s.id));
    const rf = ((this.groups['หลังคา'] || {}).children || []).map(r => r.userData.bb).filter(Boolean), out = ms => { const b = ms.userData.bb, x = (b.min.x + b.max.x) / 2, z = (b.min.z + b.max.z) / 2; return rf.length > 0 && !rf.some(r => x > r.min.x && x < r.max.x && z > r.min.z && z < r.max.z); };
    const put = (g, f) => { const G = this.groups[g]; if (G && G.children.some(ms => ms.isMesh && f(ms))) X[g] = f; };
    put('ผนัง คสล.', () => true); put('พื้น', ms => low.has(ms.userData.id)); put('เสาเอ็น-ทับหลัง', out); return X;
  };
  const popFree = H => { if (H.pop) H.pop.traverse(o => { if (o.material) o.material.dispose(); }); H.pop = null; H.popN = 0; };
  /** ชิ้นที่กำลังดู: ชิ้นที่แตะหรือค้นหา เหล็กเสริม สีตามชนิด · วาดชัดทับอาคารที่จางลง จึงเห็นทั้งชิ้นแม้อยู่หลังผนัง · null = ไม่มี */
  V._housePop = function () {
    const H = this.house, on = this.hl.size || this.xray || this.iso || this.tcol; if (!on) { if (H.pop) popFree(H); return null; } if (H.pop && !H.repop) return H.pop;
    popFree(H); H.repop = false; const S = H.pop = new THREE.Scene(), l = new THREE.DirectionalLight(0xffffff, 0.55), mats = {}, lines = {}, done = new Set(); S.add(new THREE.HemisphereLight(0xffffff, 0x8a857c, 0.75)); l.position.set(0.5, 1, 0.7); S.add(l);
    const add = (ms, color, op, edge, ord) => {
      if (!ms.isMesh || done.has(ms)) return; done.add(ms); ms.updateMatrixWorld(true); const k = color + '|' + op, mt = mats[k] || (mats[k] = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, transparent: op < 1, opacity: op, depthWrite: op >= 0.5 }));
      const q = new THREE.Mesh(ms.geometry, mt); q.matrixAutoUpdate = false; q.matrix.copy(ms.matrixWorld); q.renderOrder = ord || 0; S.add(q);
      const e = ms.userData_edge; if (e && edge !== null) { const L = new THREE.LineSegments(e.geometry, lines[edge] || (lines[edge] = new THREE.LineBasicMaterial({ color: edge }))); L.matrixAutoUpdate = false; L.matrix.copy(ms.matrixWorld); L.renderOrder = q.renderOrder; S.add(L); }
    };
    const each = (ids, f) => ids.forEach(id => (this.byId[id] || []).forEach(ms => { if (!ms.userData.rebar && (ms.visible || !(this.scope || this.state))) f(ms); }));
    each(this.hl, ms => add(ms, this.th.hot, 0.95, this.th.hotEdge, 2));
    if (this.xray || this.iso) { const rb = this.rbBuilt || {}; if (!this.state) Object.values(rb).forEach(a => a.forEach(ms => { if (!this.scope || this.inScope(ms)) add(ms, ms.userData.baseColor, 1, null); })); const g = new Set(this.iso ? this.iso.set : Object.keys(rb)); each(g, ms => add(ms, ms.userData.baseColor, 0.2, this.iso ? this.th.hotEdge : 0x7b8794, 1)); }
    if (this.tcol) each(Object.keys(this.tcol), ms => { const g = ms.userData.group; if (this.groups[g] && (this.groups[g].visible || this.houseInner(g))) add(ms, this.tcol[ms.userData.key || ms.userData.id], ['ผนัง', 'พื้น', 'หลังคา'].includes(g) ? 0.35 : 1, 0x475569, ['ผนัง', 'พื้น', 'หลังคา'].includes(g) ? 1 : 0); });
    return S;
  };
  /** แตะได้ก่อนผนัง: ชั้นที่ฉายทับ เหล็กที่แสดงอยู่ หรือชิ้นที่ระบายสี · null = แตะตามที่เห็น */
  V._housePick = function () {
    const H = this.house; if (!H || this.walk) return null; if (this.houseSee() && !this.xray) return { also: () => false, first: m => GHOST[m.userData.group] === undefined }; const sys = this._sysGroups(), rb = this.xray ? this.rbBuilt || {} : null, tc = this.tcol, lv = H.ls || new Set(); const xt = this._sysExtra(), ex = m => !!(xt[m.userData.group] && xt[m.userData.group](m)); if (!sys.size && !rb && !tc && !lv.size) return null;
    return { also: m => ex(m) || lv.has(m) || sys.has(m.userData.group) || !!(rb && rb[m.userData.id]) || !!(tc && tc[m.userData.key || m.userData.id] !== undefined && this.houseInner(m.userData.group)), first: m => ex(m) || sys.has(m.userData.group) || !!(rb && rb[m.userData.id]) };
  };
  /** ดูทีละชั้น / แนวกริด / ลำดับก่อสร้าง: ซ่อนทีละชิ้นในหน้าตาจริง · ชิ้นที่ยังทำไม่เสร็จหรือปกติอยู่ข้างในวาดแยก (H.live) */
  V._houseLook = function () {
    const H = this.house; H.look = false; H.repop = true; const see = this.houseSee(), act = !!(this.scope || this.state || see); if (!act && !H.act) return; H.act = act; H.shadow = true; if (this.day) this.day.dirty = true;
    H.live.clear(); H.liveE.clear(); const live = H.ls = new Set(); let fresh = false;
    if (act) this.meshes().forEach(ms => {
      const u = ms.userData, g = u.group; if (!ms.isMesh || !ms.visible) return; if (u.rebar) { if (!this.state) return; } else {
        const st = this.state && this.state(u), inn = this.houseInner(g); if (see && !this.groups[g].visible) return; const nul = see && H.nul.has(ms); if (nul) { /* ในมุมเหมือนจริงใช้ผิวที่วาดแทน มุมนี้วาดชิ้นจริง */ } else if (inn ? !(this.state || see || !PIPE.has(g)) : !(st && (st.color !== undefined || (st.grow !== undefined && st.grow < 1)))) return; if (g === 'โครงคร่าวฝ้า' && !this.state && !see) return; }
      live.add(ms); const st = u.rebar || !this.state ? null : this.state(u), c = st && st.color !== undefined ? st.color : u.baseColor; let mt = H.lm[c];
      if (!mt) { mt = H.lm[c] = material({ color: '#' + new THREE.Color(c).getHexString() }); fresh = true; if (this.day) dayify(mt, this.day.U, this._dayGLSL(), H.dtag); }
      const i = live.size % 40, em = H.le[i] || (fresh = true, H.le[i] = EG(500 + i)); ms.updateMatrixWorld(true);
      [[H.live, mt], [H.liveE, em]].forEach(([G, m]) => { const q = new THREE.Mesh(ms.geometry, m); q.matrixAutoUpdate = false; q.matrix.copy(ms.matrixWorld); q.castShadow = q.receiveShadow = G === H.live; G.add(q); });
    });
    if (fresh) H.clipOn = undefined; const box = new THREE.Box3(), v = new THREE.Vector3();
    H.cut.forEach(([g, r]) => {
      const n = g.attributes.position.count; if (!act) { if (g.index) g.setIndex(null); g.userData.f = ''; return; }
      const off = r.map(([t, a], i) => {
        if (t.keep) return false; if (t.m) return !t.m.visible || live.has(t.m);
        if (t.loose) { if (this.state) return true; if (!t.u) { const b = (r[i + 1] || [0, n])[1]; box.makeEmpty(); for (let j = a; j < b; j++) box.expandByPoint(v.fromBufferAttribute(g.attributes.position, j)); t.u = { bb: box.clone() }; } t.u.floor = this.floorAt ? this.floorAt(t.u.bb) : ''; return !this.inScope({ userData: t.u }); }
        const a2 = (this.byId[t.id] || []).filter(m => !m.userData.rebar && (!t.g || m.userData.group === t.g)); return a2.length > 0 && a2.every(m => !m.visible || live.has(m));
      }), f = off.map(x => (x ? 1 : 0)).join('');
      if (g.userData.f === f) return; g.userData.f = f; if (!off.includes(true)) { g.setIndex(null); return; }
      const ix = []; r.forEach(([, a], i) => { if (off[i]) return; const b = (r[i + 1] || [0, n])[1]; for (let j = a; j < b; j++) ix.push(j); }); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1));
    });
  };
  /** จาง/คืนความทึบของส่วนที่ห่ออาคาร */
  V._houseGhost = function () {
    const H = this.house, on = this.houseSee(); if (H.seeOn === on) return; H.seeOn = on; H.look = H.shadow = H.dirty = true;
    H.parts.forEach(([p, o]) => { const a = GHOST[p]; if (a === undefined) return; o.traverse(q => {
      const m = q.material; if (!m || !m.isMeshStandardMaterial) return; const u = m.userData; if (!u.g0) u.g0 = [m.transparent, m.opacity, m.depthWrite]; if (q.userData.cs0 === undefined) q.userData.cs0 = q.castShadow;
      m.transparent = on || u.g0[0]; m.opacity = on ? Math.min(a, u.g0[1]) : u.g0[1]; m.depthWrite = on ? false : u.g0[2]; q.castShadow = on ? false : q.userData.cs0; q.renderOrder = on ? 2 : 0; m.needsUpdate = true; }); });
  };
  /** ตัดดูโมเดล: ตัดทั้งสีและเงา จึงเห็นห้องข้างในสว่างจริง */
  V._houseClip = function () {
    const H = this.house, p = this.clipPlane || null, on = !!p; if (H.clipOn === p) return; H.clipOn = p; H.shadow = H.dirty = true; this.renderer.localClippingEnabled = on;
    [H.scene, H.gs].forEach(s => s.traverse(o => { const m = o.material; if (!m || o === H.sky || o === H.dsky) return; const u = m.userData; if (u.side0 === undefined) u.side0 = m.side; m.clippingPlanes = on ? [p] : null; m.clipShadows = on; if (m.isMeshStandardMaterial) m.side = on ? THREE.DoubleSide : u.side0; m.needsUpdate = true; }));
  };
  function dayify(m, U, glsl, tag) {
    const u = m.userData; if (!u.dl0) u.dl0 = [m.onBeforeCompile, m.customProgramCacheKey]; const [f, kf] = u.dl0, k0 = kf.call(m); if (!U) { m.onBeforeCompile = f; m.customProgramCacheKey = kf; m.needsUpdate = true; return; }
    m.onBeforeCompile = (s, r) => {
      f.call(m, s, r); Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDlPos;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 dlP = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\ndlP = instanceMatrix * dlP;\n#endif\nvDlPos = (modelMatrix * dlP).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + glsl).replace(/vec3 outgoingLight = [^;]+;/, `vec3 dlE = dlAmbient(inverseTransformDirection(normal, viewMatrix));
vec3 outgoingLight = (reflectedLight.directDiffuse + reflectedLight.directSpecular + dlE * diffuseColor.rgb + reflectedLight.indirectSpecular * dot(dlE, vec3(0.45))) * dlExp + totalEmissiveRadiance;`);
    };
    m.customProgramCacheKey = () => 'houseday' + tag + k0; m.needsUpdate = true;
  }
  V._houseDay = function () {
    const H = this.house, D = this.day, F = H.scene.fog;
    if (H.dl !== D) {
      H.dl = D; const tag = H.dtag = ++seq; H.scene.traverse(o => { if (o.material && o.material.isMeshStandardMaterial) dayify(o.material, D && D.U, D && this._dayGLSL(), tag); });
      if (H.dsky) { H.scene.remove(H.dsky); H.dsky = null; } H.sky.visible = !D; H.dirty = true;
      if (D) { H.dsky = new THREE.Mesh(D.sky.geometry, D.sky.material); H.dsky.frustumCulled = false; H.dsky.renderOrder = -10; H.scene.add(H.dsky); } else { F.color.set('#cfdde6'); this._houseSun(); }
    }
    if (!D) return; const S = H.sun, sig = D.dir.toArray().map(v => v.toFixed(4)).join() + D.ill.dn.toFixed(2); H.dsky.position.copy(this.camera.position);
    const clr = !!this.walk; if (clr !== H.clr) { H.clr = clr; H.scene.traverse(o => { const t = o.material; if (t && t.transparent && t.isMeshStandardMaterial && t.opacity < 0.9) { t.userData.op0 = t.userData.op0 || t.opacity; t.opacity = clr ? Math.min(0.16, t.userData.op0) : t.userData.op0; } }); H.dirty = true; }   // เดินชม: กระจกใสพอให้มองทะลุ ไม่ทึบเหมือนมองจากข้างนอก
    if (sig !== H.dsig) { H.dsig = sig; S.position.copy(D.dir).multiplyScalar(50).add(H.c); S.intensity = D.ill.dn; S.color.copy(this.sun.color); S.visible = D.dir.y > 0; H.shadow = H.dirty = true; }
    const x = D.exp * 1.7; F.color.setRGB(...D.hor.map(v => Math.pow(1 - Math.exp(-v * x), 1 / 2.2)));
    const e = [D.exp, D.done, D.U.dlOn.value, D.o.lamp]; if (!H.de || Math.abs(e[0] / H.de[0] - 1) > 0.004 || e.some((v, i) => i && v !== H.de[i])) { H.de = e; H.dirty = true; }
  };

  V._houseBuild = function () {
    const H = this.house, m = this._m, S = (root.WallSkin ? root.WallSkin.apply : (a, b) => b)(m, scenePieces(m, Object.assign({}, ((m.drawing || {}).scene) || {}))), B = new Bag(), defs = Object.assign({}, BASE), ids = S.ids || {}, small = Math.min(window.innerWidth, window.innerHeight) < 600; S.windows = S.windows || null;
    Object.entries(S.mats || {}).forEach(([k, d]) => { defs[k] = Object.assign({}, d); });
    const hexKey = (mt, op) => { const k = 'x' + mt.color.getHexString() + (mt.map ? mt.map.uuid : '') + (op < 1 ? 'o' + op : ''); if (!defs[k]) defs[k] = { color: '#' + mt.color.getHexString(), map: mt.map || null, opacity: op, uv: !!mt.map, rough: 0.85 }; return k; };
    const walls = Object.fromEntries((m.walls || []).map(w => [w.id, w])), out = {}, sideOf = {}, LK = {};
    Object.entries(this.looks || {}).forEach(([k, l]) => { if (!this.lookOwn || this.lookOwn.has(k)) LK[k] = l; });   // เฉพาะวัสดุที่ผู้ใช้เลือกเอง ทับหน้าตาของแบบ
    if (S.body) (m.finishes || []).forEach(f => { const w = f.kind === 'wall' && walls[f.wall]; if (w && w.exterior && w.path.length === 2 && (f.side === 'L' || f.side === 'R') && !LK[f.id]) { (out[w.id] = out[w.id] || []).push(f); sideOf[w.id] = f.side; } });
    const skin = new Set(Object.values(out).flat().map(f => f.id)), own = new Set();
    if (S.windows) (m.openings || []).forEach(o => { const w = walls[o.wall], t = (m.opening_types || {})[o.type]; if (!w || !t || t.kind === 'opening' || !sideOf[w.id] || ids[o.id] !== undefined || LK[o.id]) return; own.add(o.id); B.part = 'ประตู-หน้าต่าง'; B.tag = { id: o.id }; openingLook(B, wallAxis(w, sideOf[w.id]), o, t, w, S); });
    // ผิวนอก: ต่อเนื่องถึงมุม ไม่มีรอยหั่นรอบช่อง · ยืดปลายเฉพาะปลายที่ชนผนังอีกแนว (เสามุขหน้าต่างที่ปลายไม่ชนใคร ต้องกว้างเท่าของจริง)
    const cornerExt = (w, p) => { let e = 0; const [a, b] = w.path, L = hyp(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      (m.walls || []).forEach(q => { if (q === w || q.path.length !== 2 || q.top < w.bottom + 0.05 || q.bottom > w.top - 0.05) return; const [c, d] = q.path, l = hyp(d[0] - c[0], d[1] - c[1]) || 1, v = [(d[0] - c[0]) / l, (d[1] - c[1]) / l]; if (Math.abs(u[0] * v[1] - u[1] * v[0]) < 0.3) return;
        const t = (p[0] - c[0]) * v[0] + (p[1] - c[1]) * v[1], n = Math.abs((p[0] - c[0]) * v[1] - (p[1] - c[1]) * v[0]); if (t > -q.t / 2 - 0.03 && t < l + q.t / 2 + 0.03 && n < q.t / 2 + 0.03) e = Math.max(e, q.t / 2 + 0.012); });
      return e; };
    B.part = 'ผนัง'; H.nul = new Set();
    Object.entries(out).forEach(([id, fs]) => fs.forEach(f => {
      B.tag = { id: f.id }; const w = walls[id], A = wallAxis(w, f.side), e0 = cornerExt(w, w.path[0]), e1 = cornerExt(w, w.path[1]), at = (u, z) => A.at(u, 0.012, z), g = 0.002, o0 = A.at(0, 0, 0), o1 = A.at(0, 1, 0);
      const holes = (m.openings || []).filter(o => o.wall === id).map(o => { const t = m.opening_types[o.type], a = o.at - t.w / 2, b = o.at + t.w / 2, z0 = Math.max(w.bottom + g, w.bottom + (t.sill || 0)), z1 = Math.min(w.top - g, w.bottom + (t.sill || 0) + t.h); return [at(a, z0), at(b, z0), at(b, z1), at(a, z1)]; });
      B.poly(ids[id] || S.body, [at(-e0, w.bottom), at(A.L + e1, w.bottom), at(A.L + e1, w.top), at(-e0, w.top)], null, [o1[0] - o0[0], o1[1] - o0[1], 0], holes);
    }));
    const tileRoof = {}; (m.roofs || []).forEach(r => { if (TILE.has(r.cover)) tileRoof[r.id] = r; });
    const capOf = {}; Object.values(tileRoof).forEach(r => { const lk = LK[r.id] || (S.roof && S.roof.mat ? null : r.look); if (lk && lk.color && (LK[r.id] || !(S.mats || {}).cap)) { capOf[r.id] = 'cap:' + r.id; defs['cap:' + r.id] = { color: '#' + new THREE.Color(lk.color).multiplyScalar(0.92).getHexString(), rough: 0.7 }; } });
    Object.entries(this.groups).forEach(([gn, g]) => {
      const soff = !!(S.roof && S.roof.fascia); B.part = gn; if (gn !== 'หลังคา' && (SKIP.has(gn) || (soff && (gn === 'เหล็กรูปพรรณ' || (gn === 'ฝ้า' && !(S.roof.ids && S.roof.ids.soffit)))))) return;
      g.children.forEach(ms => {
        const u = ms.userData, id = u.id; if (!ms.isMesh || u.rebar || ((ids[id] === null || this.ofSet.has(u.key || id)) && !u.look) || own.has(id) || (gn === 'งานผิว' && skin.has(id))) { if (ms.isMesh && !u.rebar && (GHOST[gn] === undefined || gn === 'ผนัง คสล.') && !this.ofSet.has(u.key || id)) H.nul.add(ms); return; } const base = String(id || '').replace(/-G\d+$/, ''); if (gn === 'หลังคา' && tileRoof[base] && (base === id || soff)) return;
        const mt = u.mat0 && !LK[id] ? u.mat0 : ms.material; let op = u.baseOpacity >= 0.6 ? 1 : u.baseOpacity, k = u.look ? capOf[u.host] && gn === 'ครอบหลังคา' ? capOf[u.host] : u.look : ids[id] || (S.groups || {})[gn]; if (u.look && LK[id] && LK[id].color) { k = 'pc:' + id; defs[k] = { color: LK[id].color, rough: 0.7 }; }
        if (!k && (gn === 'ผนัง' || gn === 'ผนัง คสล.')) { if (out[id]) k = S.body; else if (S.inner) k = S.inner; else if (this.coverColor && this.coverColor[id] !== undefined) { const c = new THREE.Color(this.coverColor[id]); k = hexKey({ color: c }, 1); } }
        if (gn === 'ฝ้า') op = 1; if (!k) { const c = mt.clone(); c.color.setHex(u.baseColor); k = hexKey({ color: c.color, map: mt.map }, op); }
        B.tag = { m: ms }; ms.updateMatrixWorld(true); const o = B.get(k), i0 = o.t.length; B.geo(k, ms.geometry, ms.matrixWorld);
        if (defs[k] && defs[k].uv && ms.geometry.attributes.uv) { const q = ms.geometry.index ? ms.geometry.toNonIndexed().attributes.uv : ms.geometry.attributes.uv, rp = mt.map.repeat; for (let i = 0; i < q.count; i++) { o.t[i0 + i * 2] = q.getX(i) * rp.x; o.t[i0 + i * 2 + 1] = q.getY(i) * rp.y; } }
      });
    });
    B.part = 'หลังคา'; Object.values(tileRoof).forEach(r => { B.tag = { id: r.id, g: 'หลังคา' };   // สีที่ผู้ใช้เลือกมาก่อนสีของแบบ
      const lk = LK[r.id] || (S.roof && S.roof.mat ? null : r.look), R = Object.assign({}, S.roof), tone = (c, f) => '#' + new THREE.Color(c).multiplyScalar(f).getHexString();
      if (lk && lk.color) { defs['roof:' + r.id] = Object.assign({}, BASE.roof, { color: tone(lk.color, 1.12), color2: tone(lk.color, 0.86) }); R.mat = 'roof:' + r.id; }
      const T = new Bag(); roofParts(T, r, Object.assign({}, S, { roof: R })); Object.values(T.b).forEach(o => { if (o.part) return; const q = B.get(o.k); ['p', 'n', 't'].forEach(x => { for (let i = 0; i < o[x].length; i++) q[x].push(o[x][i]); }); });   // ครอบ เชิงชาย รางน้ำ เป็นชิ้นใน groups แล้ว
    });
    B.part = 'พื้น'; (m.slabs || []).forEach(p => { const k = (S.floors || {})[p.id]; B.tag = { id: p.id }; if (k) B.poly(k, p.polygon.map(q => [q[0], q[1], p.top + (p.finish_t || 0.01)]), null, [0, 0, 1]); });
    const lowZ = (this._gl ? this._gl() : 0) + 0.75, topOf = t => t.box ? Math.max(t.box[2], t.box[5]) : t.poly ? Math.max(...t.poly.map(q => q[2])) : 99;
    (S.items || []).forEach(t => { B.tag = { loose: 1 }; B.part = (defs[t.m] || {}).soft ? '' : topOf(t) < lowZ ? 'พื้น' : 'ผนัง'; if (t.box) B.box(t.m, ...t.box); else if (t.bar) B.bar(t.m, ...t.bar); else if (t.poly) B.poly(t.m, t.poly); else if (t.turn) { const g = new THREE.LatheGeometry(t.turn[3].map(q => new THREE.Vector2(q[0], q[1])), 28); g.computeVertexNormals(); g.translate(t.turn[0], t.turn[2], -t.turn[1]); B.geo(t.m, g); } });
    const W0 = S.windows || {}, thin = new Set(['frame', 'trim', 'curtain', 'black', W0.frame, W0.trim, W0.curtain]);   // บางกว่าช่องคำนวณแสงมาก ถ้านับจะปิดช่องหน้าต่างทั้งบาน
    H.src = Object.entries(B.b).filter(([, { k }]) => !thin.has(k) && !(defs[k] && (defs[k].id === 1 || defs[k].emissive || defs[k].soft))).map(([, o]) => { const k = o.k, d = defs[k] || { color: '#cccccc' }, c = lin(d.color), glass = d.opacity !== undefined && d.opacity < 0.9; return { k, part: o.part, p: o.p.slice(), a: 0.3 * c.r + 0.59 * c.g + 0.11 * c.b, t: glass ? 0.8 : 0 }; });   // ผิวที่บังและสะท้อนแสง
    B.part = '@ground'; B.tag = { keep: 1 }; (S.ground || []).forEach(t => { if (t.holes || t.poly) B.poly(t.m || 'ground', t.poly.map(q => [q[0], q[1], t.z])); });
    // ฉากจริง + ฉากข้อมูลสำหรับหาเส้นขอบ
    const sc = H.scene = new THREE.Scene(), gs = H.gs = new THREE.Scene(), gl = this._gl ? this._gl() : 0, bb = this.bbox, c = bb.getCenter(new THREE.Vector3()); c.y = gl; let id = 2; H.L = bb.getSize(new THREE.Vector3()).length();
    sc.fog = new THREE.Fog(new THREE.Color('#cfdde6'), 45 + Math.max(0, H.L - 40), 140 + Math.max(0, H.L - 40));
    H.sky = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 16), skyMat()); H.sky.frustumCulled = false; H.sky.renderOrder = -10; sc.add(H.sky);
    H.parts = []; H.cut = []; const reg = (part, ...ms) => ms.forEach(o => H.parts.push([part, o])), idOf = {};
    Object.values(B.b).forEach(o => {
      if (!o.p.length) return; const k = o.k, d = defs[k] || { color: '#cccccc' }, g = new THREE.BufferGeometry(), uv = new Float32Array(o.t.length), w = d.tile ? [d.tile[0] * 12, d.tile[1] * 12] : [1, 1];
      if (d.tile || d.map) for (let i = 0; i < uv.length; i += 2) { const j = i / 2 * 3; let a = o.t[i], b = o.t[i + 1]; if (Number.isNaN(a)) { const n = [Math.abs(o.n[j]), Math.abs(o.n[j + 1]), Math.abs(o.n[j + 2])]; [a, b] = n[1] > 0.6 ? (d.turn ? [-o.p[j + 2], o.p[j]] : [o.p[j], -o.p[j + 2]]) : n[0] > n[2] ? [-o.p[j + 2], o.p[j + 1]] : [o.p[j], o.p[j + 1]]; } uv[i] = a / w[0]; uv[i + 1] = b / w[1]; }
      g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); H.cut.push([g, o.r]);
      const ms = new THREE.Mesh(g, material(d)); ms.name = k; ms.castShadow = !ms.material.transparent && d.id !== 1; ms.receiveShadow = true; sc.add(ms);
      const em = new THREE.Mesh(g, EG(d.id !== undefined ? d.id : k === (S.windows || {}).curtain ? -1 : idOf[k] || (idOf[k] = id++))); gs.add(em); reg(o.part, ms, em);
    });
    const fr = S.far || { z: gl - 0.02 }, far = new THREE.Mesh(new THREE.CircleGeometry(175, 48).rotateX(-Math.PI / 2), material(defs[fr.m || 'ground'])); far.position.set(c.x, fr.z, c.z); sc.add(far); const f2 = new THREE.Mesh(far.geometry, EG(1)); f2.position.copy(far.position); gs.add(f2); reg('@ground', far, f2);
    if (S.garden && root.PlantsKit) {
      const K = H.plants = root.PlantsKit.addPlants(S.garden, { small, height: 5 }), wrap = (o, s) => { const g = new THREE.Group(); g.rotation.y = Math.PI / 2; g.position.y = S.garden.z ?? gl; g.add(o); s.add(g); return g; }; H.pg = wrap(K.group, sc); H.pm = wrap(K.mask, gs); reg('@ground', wrap(K.ground, sc));
      const so = new THREE.Group(), sg = new THREE.Group(); K.solids.forEach((q, i) => { const w = new THREE.Mesh(q.geometry, EG(200 + i)); w.position.copy(q.position); (q.parent === K.ground ? sg : so).add(w); }); H.ps = wrap(so, gs); reg('@ground', wrap(sg, gs));
    }
    // แสง: ฟ้ารอบทิศ + แดด
    const es = new THREE.Scene(), col = (r, g, b) => new THREE.Color(r, g, b), dome = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 16), new THREE.MeshBasicMaterial({ color: col(0.80, 0.86, 0.92), side: THREE.BackSide })), flr = new THREE.Mesh(new THREE.CircleGeometry(190, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col(0.42, 0.39, 0.34) })); flr.position.y = -6; es.add(dome, flr);
    const pm = new THREE.PMREMGenerator(this.renderer), tm = this.renderer.toneMapping; this.renderer.toneMapping = THREE.NoToneMapping; const cp = this.renderer.clippingPlanes; this.renderer.clippingPlanes = []; H.env = pm.fromScene(es, 0, 0.1, 400); this.renderer.clippingPlanes = cp; this.renderer.toneMapping = tm; pm.dispose(); sc.environment = H.env.texture;
    const s = H.sun = new THREE.DirectionalLight(0xffffff, 1), r = Math.min(30, bb.getSize(new THREE.Vector3()).length() * 0.55 + 2); s.castShadow = true; s.shadow.mapSize.setScalar(small || this.renderer.capabilities.maxTextureSize < 8192 ? 2048 : 4096);
    Object.assign(s.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 120 }); s.shadow.normalBias = 0.03; s.shadow.bias = -0.0003; s.target.position.copy(c); sc.add(s, s.target); H.c = c;
    H.live = new THREE.Group(); sc.add(H.live); H.liveE = new THREE.Group(); gs.add(H.liveE); H.lm = {}; H.le = []; H.ls = new Set(); H.pop = null; H.look = true; H.built = true; H.seeOn = false; H.dl = null; H.key0 = ++seq; H.clipOn = undefined; H.sys = null; this._houseSun();
  };
  V._houseSun = function () {
    if (this.day) { this.house.dsig = ''; return; }
    const H = this.house, n = ((this._m.drawing || {}).north || {}).y_bearing || 0, SP = root.SunPos, p = SP.position('2026-03-21', H.o.hour), q = SP.vector(p, n), e = Math.max(0, q[2]);
    H.sun.position.set(q[0], q[2], -q[1]).multiplyScalar(50).add(H.c); H.sun.intensity = (1.2 + 2.6 * Math.min(1, e * 2.2)) / Math.PI; H.sun.color.setRGB(1, 0.80 + 0.17 * Math.min(1, e * 1.6), 0.60 + 0.33 * Math.min(1, e * 1.6)); H.shadow = H.dirty = true;
  };
  V._houseDrop = function () { const H = this.house; if (!H || !H.built) return; [H.scene, H.gs].forEach(s => s.traverse(o => { if (o.parent === H.live || o.parent === H.liveE) return; if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } })); if (H.sun.shadow.map) H.sun.shadow.map.dispose(); H.env.dispose(); if (H.sys) { Object.values(H.sg).forEach(G => Object.values(G.userData.mats).forEach(m => m.dispose())); H.veil.geometry.dispose(); H.veil.material.dispose(); H.sys = null; } [...Object.values(H.lm), ...H.le].forEach(m => m.dispose()); popFree(H); H.plants = null; H.dsky = null; H.dl = null; H.dsig = ''; H.built = false; };

  /** เปิด/ปิดชุด "เหมือนจริง" (หน้าตาจริง) · สร้างฉากตอนวาดเฟรมแรกที่เห็นหน้า 3D */
  V.setHouse = function (on, o) {
    if (on) { if (!this._m || !this.bbox || this.bbox.isEmpty()) return; if (!this.house) this.house = { o: { hour: 9.5, edges: true, plants: true } }; Object.assign(this.house.o, o || {}); this.house.dirty = true; }
    else { if (!this.house) return; this._houseDrop(); this.renderer.localClippingEnabled = false; if (this.house.G) this.house.G.dispose(); this.house = null; if (!this.walk) this.pcam.fov = 45; else this.walk.fov = 45; this.pcam.updateProjectionMatrix(); this.renderer.shadowMap.autoUpdate = !this.day; this.renderer.shadowMap.needsUpdate = true; }
    if (this.day) { this.day.geo = null; this.day.dirty = true; } if (this.onHouse) this.onHouse(!!this.house);
  };
  /** ปรับชุดที่เปิดอยู่: { hour, edges, plants } */
  V.houseOpt = function (o) { const H = this.house; if (!H) return; Object.assign(H.o, o); if (H.built) { if (o.hour !== undefined) this._houseSun(); H.shadow = true; } H.dirty = true; };
  V.houseViews = function () { return ((((this._m || {}).drawing || {}).scene || {}).views) || []; };
  V.houseView = function (i) {
    const q = this.houseViews()[i]; if (!q) return; this.setParallel(false); this._lastView = null; const t = P(...q.to), c = P(...q.cam), a = this.pcam.aspect; if (a < 1.2) c.sub(t).multiplyScalar(Math.min(1.7, 1.25 / a)).add(t);
    this.controls.target.copy(t); this.pcam.position.copy(c); this.controls.update(); if (this.house) this.house.dirty = true;
  };
  V._houseFrame = function () {
    const H = this.house, R = this.renderer, cam = this.camera; if (!H.built) this._houseBuild(); this._houseDay(); this._houseGhost(); if (H.look) this._houseLook(); const fov = Math.min(62, 2 * Math.atan(Math.tan(33 * Math.PI / 180) / this.pcam.aspect) * 180 / Math.PI); if (!this.walk && Math.abs(this.pcam.fov - fov) > 0.01) { this.pcam.fov = fov; this.pcam.updateProjectionMatrix(); } cam.updateMatrixWorld();   // กว้าง 66° ตามแนวนอนทุกขนาดจอ
    const sz = R.getDrawingBufferSize(H.sz = H.sz || new THREE.Vector2()), key = [...cam.matrixWorld.elements, ...cam.projectionMatrix.elements].map(v => v.toFixed(5)).join() + sz.x + 'x' + sz.y; if (!H.dirty && key === H.key) return; H.key = key; H.dirty = false; this._houseClip(); H.parts.forEach(([p, o]) => { o.visible = this._partOn(p); });
    [H.pg, H.pm].forEach(g => { if (g) g.children[0].visible = true; }); if (H.plants) { H.pg.visible = H.pm.visible = H.ps.visible = H.o.plants && !this.houseSee() && this.groundOn !== false && !this.clipPlane && !this.scope && !this.state; }
    H.sky.position.copy(cam.position); const sv = [R.toneMapping, R.toneMappingExposure, R.outputEncoding, R.clippingPlanes, R.shadowMap.enabled], sm = R.shadowMap;
    R.toneMapping = THREE.CustomToneMapping; R.toneMappingExposure = 0.82; R.outputEncoding = THREE.sRGBEncoding; R.clippingPlanes = []; sm.autoUpdate = false; sm.needsUpdate = !!H.shadow; H.shadow = false; R.render(H.scene, cam);
    if (H.o.edges) {   // ส่องข้างใน: เส้นของข้างในชัด เส้นของส่วนที่จางเป็นเส้นอ่อน
      if (!H.seeOn) this._houseEdges(H, R, cam, sz, 1);
      else {
        const G = H.parts.filter(([p, o]) => o.visible && GHOST[p] !== undefined).map(([, o]) => o), I = H.parts.filter(([p, o]) => o.visible && GHOST[p] === undefined).map(([, o]) => o).concat(H.liveE), vis = (a, v) => a.forEach(o => { o.visible = v; });
        vis(G, false); this._houseEdges(H, R, cam, sz, 0.85); vis(G, true); vis(I, false); this._houseEdges(H, R, cam, sz, 0.3); vis(I, true);
      }
    }
    this._houseSys(H, R, cam);
    [R.toneMapping, R.toneMappingExposure, R.outputEncoding, R.clippingPlanes, sm.enabled] = sv;
  };
  V._houseEdges = function (H, R, cam, sz, al) {
    if (!H.G) {
      const ok = R.extensions.has('EXT_color_buffer_float'); if (!ok && !R.extensions.has('EXT_color_buffer_half_float')) { H.o.edges = false; return; }
      H.G = new THREE.WebGLRenderTarget(4, 4, { type: ok ? THREE.FloatType : THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });   // ความลึก 24 บิต: ค่าตั้งต้น 16 บิตทำให้ผิวซ้อนกันเป็นริ้ว
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { g: { value: H.G.texture }, px: { value: new THREE.Vector2() }, k: { value: 1 }, ss: { value: 2 }, lim: { value: 0.1 }, al: { value: 1 } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: EDGE }));
      q.frustumCulled = false; H.q = q; H.qs = new THREE.Scene(); H.qs.add(q); H.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    }
    const s = sz.x * sz.y > 3.2e6 ? 1 : 2, U = H.q.material.uniforms; H.G.setSize(sz.x * s, sz.y * s); U.px.value.set(1 / (sz.x * s), 1 / (sz.y * s)); U.ss.value = s; U.al.value = al; U.k.value = Math.max(1, Math.round(R.getPixelRatio() * s * 0.55)); U.lim.value = this.ortho ? 1e9 : 0.1;
    const cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(); R.toneMapping = THREE.NoToneMapping; R.shadowMap.enabled = false; R.setRenderTarget(H.G); R.setClearColor(0, 0); R.clear(); R.render(H.gs, cam); R.setRenderTarget(null);
    R.autoClear = false; R.render(H.qs, H.qc); R.autoClear = true; R.setClearColor(cc, ca);
  };

  // เครื่องมือทุกตัวทำงานในหน้าตาจริง: วาดใหม่เมื่อสีหรือการแสดงของชิ้นงานเปลี่ยน
  ['repaint', 'setRebar'].forEach(k => { const f = V[k]; V[k] = function (...a) { const r = f.apply(this, a), H = this.house; if (H) { H.look = true; H.dirty = true; } return r; }; });
  const X0 = V.setXray; V.setXray = function (on) {   // เหล็กเสริมฉายทับอาคาร จึงไม่ต้องซ่อนชั้นสถาปัตย์
    if (!this.house || this._saved) return X0.call(this, on); this.xray = !!on; if (this.groups['เหล็กเสริม']) this.groups['เหล็กเสริม'].visible = !!on; this.repaint();
  };
  ['setVisible', 'setSection', 'setOverlay', 'setMarkers'].forEach(k => { const f = V[k]; V[k] = function (...a) { const r = f.apply(this, a), H = this.house; if (H) { H.dirty = H.shadow = true; if (H.o.see) H.look = true; if (this.day) this.day.dirty = true; if (this.onLayer) this.onLayer(); } return r; }; });
  const L0 = V.load; V.load = function (m) { if (this.house) this.setHouse(false); L0.call(this, m); this._roofPieces(m); this._solidPieces(m); return Object.keys(this.groups); };
  ['setLooks', 'setMepLooks'].forEach(k => { const f = V[k]; V[k] = function (L) { const r = f.call(this, L); if (this.house && this.house.built) { this._houseDrop(); this.house.dirty = true; } return r; }; });
})(typeof self !== 'undefined' ? self : this);

/* UD Total Station — แท็บวิเคราะห์โครงสร้าง (v10.0): จากโมเดล (.bm.json) / กำหนดเอง (แบบสำเร็จแล้วแก้ในตาราง)
   คำนวณ: lib/frame3d.js · แปลงโมเดล: lib/bm2frame.js · แบบสำเร็จ: lib/framepreset.js · ค่าสูงสุดทุกชุดตัวคูณน้ำหนักบรรทุก: lib/frameout.js
   แก้วัสดุและน้ำหนักของโมเดล: boq/loadsui.js · โครงที่กำหนดเองเก็บในเครื่องนี้ (localStorage) และบันทึกเป็นไฟล์ได้ */
'use strict';
const AN = { mode: '', tab: 'react', comp: 'M3', combo: '*', sel: '', v: null, out: {}, hide: new Set() };
const AN_COMP = { M3: ['โมเมนต์ดัดหลัก (M3)', 'กก.-ม.', 1, -1], V2: ['แรงเฉือนหลัก (V2)', 'กก.', 1, 1], P: ['แรงตามแกน (P)', 'กก.', 1, 1], M2: ['โมเมนต์ดัดรอง (M2)', 'กก.-ม.', 2, -1], V3: ['แรงเฉือนรอง (V3)', 'กก.', 2, 1], T: ['แรงบิด (T)', 'กก.-ม.', 1, 1] };
const AN_TYPE = { tie_beam: 'คานคอดิน', beam: 'คาน', column: 'เสาและตอม่อ', steel_column: 'เสาเหล็ก', steel_beam: 'คาน/อะเสเหล็ก', rafter: 'จันทัน', purlin: 'แป', ridge: 'อกไก่', hip: 'ตะเฆ่สัน', valley: 'ตะเฆ่ราง', truss_chord: 'คอร์ดโครงถัก', truss_web: 'ท่อนในโครงถัก', brace: 'ค้ำยัน', sag_rod: 'เหล็กยึดแป', '': 'ชิ้นส่วน' };
const an0 = v => (Number.isFinite(v) ? (Math.abs(v) < 0.5 ? 0 : Math.round(v)).toLocaleString('en-US') : '-'), an1 = v => (Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '-');
const anRatio = q => (q >= 10000 ? 'น้อยมาก' : 'L/' + an0(q));

// ------------------------------------------------------------------ ข้อมูล
const anMode = () => AN.mode || (S.model ? 'model' : 'custom');
/** ผลของโมเดลที่เปิดอยู่ (คำนวณครั้งแรกที่เปิดหน้า · โมเดลเปลี่ยน = คำนวณใหม่) */
function anModel() {
  if (AN.out.model && AN.out.model.src === S.model) return AN.out.model;
  const o = AN.out.model = { src: S.model, warn: [], err: [] };
  try {
    const L0 = S.model.loads || {}, bare = !(L0.patterns || []).length, b = o.b = Bm2Frame.build(bare ? Object.assign({}, S.model, { loads: Object.assign({}, L0, { patterns: [{ id: 'DL', kind: 'dead', self_weight: true }] }) }) : S.model); o.warn = b.warn.slice();
    if (bare || !b.model.cases.length) { b.model.cases = ['DL']; b.model.selfw = { DL: 1 }; b.combos = {}; o.selfOnly = true; o.warn = o.warn.filter(w => !/ยังไม่มีน้ำหนัก/.test(w)); }
    if (b.lost.length) o.err = [`ชิ้นส่วน ${b.lost.reduce((s, g) => s + g.length, 0)} ชิ้นไม่ต่อถึงฐานราก เช่น ${b.lost.flat().slice(0, 6).join(', ')} ต้องแก้จุดต่อในโมเดลก่อน`];
    else { const r = FrameOut.run(b); if (r.ok) { o.R = r; o.sap = anSap(S.model, r); } else o.err = r.err; }
  } catch (e) { console.error(e); o.err = [e.message]; }
  return o;
}
/** ผลจากเว็บในรูปแบบ results ให้แท็บออกแบบใช้ · null = ใช้ออกแบบไม่ได้ (ดู anResultsWhy) · ไม่เขียนลงโมเดล */
function anResults() { const o = S.model && anModel(); if (!o || !o.R || anResultsWhy()) return null; return o.results || (o.results = FrameOut.toResults(S.model, o.b, o.R)); }
/** เหตุที่ยังใช้ผลจากเว็บออกแบบไม่ได้ ('' = ใช้ได้) */
function anResultsWhy() { const o = S.model && anModel(); return !o ? 'ยังไม่ได้เปิดโมเดล' : o.selfOnly ? 'โมเดลยังไม่ได้ใส่น้ำหนักบรรทุก' : !o.R ? o.err[0] || 'คำนวณไม่ได้' : !Object.keys(o.b.combos || {}).length ? 'โมเดลยังไม่มีชุดตัวคูณน้ำหนักบรรทุก' : ''; }
/** เทียบแรงลงฐานกับผล SAP ที่มีในโมเดล → { d: ต่างมากสุด (กก.), n } */
function anSap(m, r) {
  const q = m.results && m.results.reactions; if (!q || m.results.stale) return null; let d = 0, n = 0;
  for (const j of r.supports) for (const c of r.names) if (q[j] && q[j][c]) { const v = r.react(j, c); for (let k = 0; k < 3; k++) { d = Math.max(d, Math.abs(v[k] - q[j][c][k])); n++; } }
  return n ? { d, n } : null;
}
function anC() {   // โครงที่กำหนดเอง
  if (AN.c) return AN.c; let c = null; try { c = JSON.parse(localStorage.getItem('ud.an') || 'null'); } catch (e) { /* ไม่มี storage */ }
  if (!anValid(c)) { const p = FramePreset.defaults('beam'); c = { k: 'beam', p, def: FramePreset.make('beam', p), edited: false }; }
  FramePreset.fill(c.def); return (AN.c = c);
}
const anValid = c => !!(c && FramePreset.presets[c.k] && c.p && c.def && ['secs', 'joints', 'frames', 'sups', 'loads'].every(k => Array.isArray(c.def[k])));
function anSave() { AN.out.custom = null; try { localStorage.setItem('ud.an', JSON.stringify(AN.c)); } catch (e) { /* เต็มหรือไม่มี storage */ } }
function anCustom() {
  if (AN.out.custom) return AN.out.custom; const o = AN.out.custom = { warn: [], err: [] };
  try { const b = o.b = FramePreset.toModel(anC().def); o.err = b.err; if (!b.err.length) { const r = FrameOut.run(b); if (r.ok) o.R = r; else o.err = r.err; } } catch (e) { console.error(e); o.err = [e.message]; }
  return o;
}
const anNow = () => (anMode() === 'model' ? anModel() : anCustom());

/** ตำแหน่งแนวกริดและระดับ เช่น "GL 1–2 แนว B ระดับ +3.30" */
function anWhere(pts) {
  const G = (S.model && S.model.grids) || []; if (!pts.length || anMode() !== 'model') return '';
  const near = ax => { const i = ax === 'X' ? 0 : 1, L = G.filter(g => g.axis === ax); if (!L.length) return ''; const n = pts.map(p => L.reduce((a, b) => (Math.abs(b.coord - p[i]) < Math.abs(a.coord - p[i]) ? b : a)).name); return [...new Set(n)].join('–'); };
  const z = [...new Set(pts.map(p => (p[2] >= 0 ? '+' : '−') + Math.abs(p[2]).toFixed(2)))].join(' ถึง '), x = near('X'), y = near('Y'); return `${x || y ? `ใกล้ GL ${[x, y].filter(Boolean).join(' / ')} · ` : ''}ระดับ ${z}`;
}
function anInfo(id) {
  const o = anNow(), f = o.R.r.frames[id], J = o.b.model.joints, x = anMode() === 'model' ? (S.model.members || []).find(y => y.id === id) || {} : {}, sec = o.b.model.frames.find(y => y.id === id).sec;
  return { f, sec, mark: x.mark || '', type: x.type || '', where: anWhere([J[f.i], J[f.j]]) };
}

// ------------------------------------------------------------------ หน้าจอ
function renderAnalysis() {
  if (AN.solid === undefined) { AN.solid = false; try { AN.solid = localStorage.getItem('ud.an.solid') === '1'; } catch (e) { /* ไม่มี storage */ } }
  const box = $('#an-body'); if (!box) return; const md = anMode(), has = !!S.model, g3 = md === 'custom' && anGrid(), o = g3 || md === 'model' && !has ? null : anNow(), R = o && o.R;
  if (R) { if (AN.combo !== '*' && !(AN.combo[0] === '=' ? R.cases.includes(AN.combo.slice(1)) : R.combos[AN.combo])) AN.combo = '*'; if (AN.sel && !R.r.frames[AN.sel]) AN.sel = ''; if (md === 'custom' && !['M3', 'V2', 'P', 'D', 'LD'].includes(AN.comp)) AN.comp = 'M3'; }
  if (AN.v) { if (AN.v.w) AN.cam = Object.assign(AN.v.cam(), { md: AN.v.flat ? 'custom' : 'model', src: AN.v.flat ? null : AN.camSrc }); AN.v.destroy(); AN.v = null; } AN.camSrc = S.model;
  const open = $$('#an-body details[data-k][open]').map(d => d.dataset.k);
  box.innerHTML = `<div class="card an-top"><div class="seg" role="group" aria-label="ที่มาของโครงสร้าง"><button class="btn small ${md === 'model' ? 'on' : ''}" data-am="model" aria-pressed="${md === 'model'}" ${has ? '' : 'disabled title="เปิดโมเดลก่อน"'}>จากโมเดล${has ? '' : ' (ยังไม่ได้เปิด)'}</button><button class="btn small ${md === 'custom' ? 'on' : ''}" data-am="custom" aria-pressed="${md === 'custom'}">กำหนดเอง</button></div>
      <span class="hint">วิเคราะห์แบบเชิงเส้น ใช้ตรวจขั้นต้น ไม่รวมแผ่นดินไหว P-Delta และการออกแบบหน้าตัด ผลสุดท้ายให้วิศวกรตรวจ</span></div>
    ${g3 ? gmHtml() : md === 'custom' ? anEditHtml() : has ? alHtml() : ''}<div id="an-res">${g3 ? '' : anResHtml(o)}</div>${has && !g3 && md === 'model' ? '<div class="card bt-box" data-go="1" hidden></div>' + bkBoxHtml() : ''}`; btBoxes(); bkBind();
  open.forEach(k => { const d = box.querySelector(`details[data-k="${k}"]`); if (d) d.open = true; });
  $$('#an-body [data-am]').forEach(b => b.onclick = () => { AN.mode = b.dataset.am; AN.sel = ''; AN.combo = '*'; AN.hide.clear(); if (AN.mode === 'model' && (!AN.out.model || AN.out.model.src !== S.model)) uiBusy('กำลังวิเคราะห์โครงสร้าง…', renderAnalysis); else renderAnalysis(); });
  if (md === 'custom') anTabsBind(); if (g3) gmBind(); else if (md === 'custom') anEditBind(); else if (has) alBind(); anResBind(o);
}
function anResHtml(o) {
  if (!o) return '<div class="card hint">เปิดโมเดลก่อน หรือเลือก "กำหนดเอง"</div>';
  if (!o.R) return `<div class="card"><h3>ยังคำนวณไม่ได้</h3><ul>${o.err.slice(0, 12).map(e => `<li>${esc(e)}</li>`).join('')}</ul>${o.err.length > 12 ? `<p class="hint">และอีก ${o.err.length - 12} ข้อ</p>` : ''}${anMode() === 'model' && AL.past.length ? '<div class="btn-row"><button class="btn small" onclick="alUndo()">เลิกทำที่แก้ล่าสุด</button></div>' : ''}</div>`;
  const R = o.R, rc = R.reactions(), dn = rc.reduce((a, b) => (b.max > a.max ? b : a)), up = rc.reduce((a, b) => (b.min < a.min ? b : a)), dz = R.drift('z'), dh = R.drift('h'), J = o.b.model.joints, wh = j => anWhere([J[j]]), at = q => { if (!q.id) return '-'; const f = R.r.frames[q.id], a = J[f.i], b = J[f.j]; return `${q.id} ${anWhere([a.map((v, i) => v + (b[i] - v) * q.x / f.L)]) || 'ที่ ' + q.x.toFixed(2) + ' ม. จากจุด ' + f.i}`; }, md = anMode(), ids = Object.keys(R.r.frames);
  const kpi = (t, v, s) => `<div><span>${t}</span><b>${v}</b><small>${s}</small></div>`, types = md === 'model' ? [...new Set(ids.map(i => anInfo(i).type))] : [];
  return `${o.selfOnly ? '<div class="card"><span class="pill warn">ยังไม่มีน้ำหนักบรรทุก</span> โมเดลนี้ยังไม่ได้ใส่น้ำหนักวัสดุ น้ำหนักจร และลม ผลด้านล่างคิดเฉพาะน้ำหนักตัวเองของโครงสร้าง ห้ามใช้ออกแบบ <button class="btn small primary" id="an-goload">ใส่น้ำหนัก</button></div>' : ''}
    <div class="an-kpis">${kpi('แรงกดลงฐานมากสุด', an0(dn.max) + ' กก.', `${esc(wh(dn.joint) || 'จุด ' + dn.joint)} · ${esc(dn.cmax)}`)}
      ${up.min < -0.5 ? kpi('แรงถอนฐานมากสุด', an0(-up.min) + ' กก.', `${esc(wh(up.joint) || 'จุด ' + up.joint)} · ${esc(up.cmin)}`) : kpi('แรงถอนฐาน', 'ไม่มี', `แรงอัดต่ำสุด ${an0(up.min)} กก. · ${esc(up.cmin)}`)}
      ${kpi('เคลื่อนที่แนวดิ่งมากสุด', an1(dz.d * 1000) + ' มม.', `${esc(at(dz))} · ${esc(dz.c)}`)}${kpi('เคลื่อนที่แนวราบมากสุด', an1(dh.d * 1000) + ' มม.', `${esc(at(dh))} · ${esc(dh.c)}`)}</div>
    <div class="an-work ${geOn() ? 'ge' : ''}"><div class="card">${geBar()}<div class="an-bar"><label>แสดง<select id="an-comp">${Object.entries(AN_COMP).filter(([k]) => md === 'model' || ['M3', 'V2', 'P'].includes(k)).map(([k, v]) => `<option value="${k}" ${AN.comp === k ? 'selected' : ''}>${v[0]}</option>`).join('')}<option value="D" ${AN.comp === 'D' ? 'selected' : ''}>รูปการเคลื่อนตัว</option><option value="LD" ${AN.comp === 'LD' ? 'selected' : ''}>น้ำหนักที่ใส่</option><option value="" ${AN.comp === '' ? 'selected' : ''}>เฉพาะโครงสร้าง</option></select></label>
        <label>ชุดน้ำหนัก<select id="an-combo"><option value="*">ทุกชุดตัวคูณ (สูงสุดและต่ำสุด)</option><optgroup label="ชุดตัวคูณน้ำหนักบรรทุก">${R.names.map(c => `<option ${AN.combo === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</optgroup>${Object.keys(o.b.combos || {}).length ? `<optgroup label="กรณีเดี่ยว">${R.cases.map(c => `<option value="=${esc(c)}" ${AN.combo === '=' + c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</optgroup>` : ''}</select></label></div>
      <div class="an-stage ${md === 'custom' ? 'flat' : ''} ${geOn() ? 'ge' : ''}"><canvas id="an-cv" tabindex="0" role="img" aria-label="ภาพโครงสร้างและแผนภาพแรง ดูตัวเลขได้ในตารางด้านล่าง"></canvas><div class="an-views">${md === 'model' ? '<button class="btn small" data-av="iso">3D</button><button class="btn small" data-av="plan">แปลน</button><button class="btn small" data-av="front">ด้านหน้า</button><button class="btn small" data-av="side">ด้านข้าง</button>' : ''}<button class="btn small${AN.solid ? ' on' : ''}" data-av="solid" aria-pressed="${!!AN.solid}" title="สลับระหว่างเส้นแกนกับรูปทรงตามขนาดหน้าตัด">ขนาดจริง</button><button class="btn small" data-av="fit">พอดีจอ</button><button class="btn small ${AN.names ? 'on' : ''}" data-av="names" aria-pressed="${!!AN.names}">ชื่อชิ้น</button>${md === 'model' && !geOn() ? `<button class="btn small ${AL.many ? 'on' : ''}" data-av="many" aria-pressed="${AL.many}">เลือกหลายชิ้น</button>` : ''}</div></div>
      <div class="an-legend" id="an-legend"></div>${types.length > 1 ? `<div class="an-tabs" style="margin:8px 0 0" role="group" aria-label="ชิ้นที่แสดง">${types.map(t => `<button class="btn small ${AN.hide.has(t) ? '' : 'on'}" data-ah="${esc(t)}" aria-pressed="${!AN.hide.has(t)}">${esc(AN_TYPE[t] || t)}</button>`).join('')}</div>` : ''}</div>
      <div class="card an-side" id="an-side"></div></div>
    <div class="card" id="an-tables"></div>`;
}
/** รูปทรงตามขนาดหน้าตัดของทุกชิ้น พื้น และฐานราก (lib/solid.js) */
function anSolids(o) {
  if (o.solids) return o.solids; const md = anMode() === 'model', m = S.model, secs = new Map((md ? m.sections || [] : anC().def.secs).map(s => [s.id, s])), P = new Map(), J = o.b.model.joints, out = [];
  for (const f of o.b.model.frames) { const s = secs.get(f.sec), q = o.R.r.frames[f.id]; if (!P.has(f.sec)) P.set(f.sec, Solid.profile(s)); const p = P.get(f.sec); if (p && q) out.push({ id: f.id, kind: /^(rc|timber)/.test(s.kind) ? 'conc' : 'steel', geo: Solid.member({ a: J[f.i], b: J[f.j], R: q.R, off: f.off }, p) }); }
  if (md) {
    const N = new Map(m.nodes.map(n => [n.id, n])); for (const s of m.supports || []) { const n = N.get(s.node), g = Solid.foot(s, n); if (g) out.push({ id: 'ft:' + s.id, kind: 'foot', at: [n.x, n.y, n.z], geo: g }); }
    for (const s of m.slabs || []) if (s.polygon && s.t > 0 && Number.isFinite(+s.top)) out.push({ id: 'sl:' + s.id, kind: 'slab', at: [s.polygon[0][0], s.polygon[0][1], s.top], geo: Solid.prism(s.polygon, s.top - s.t, s.top) });
  }
  return (o.solids = out);
}
function anSolid(b, o) {
  if (!AN.solid && !SolidGL.ok()) return toast('เบราว์เซอร์นี้แสดงขนาดจริงไม่ได้ ลองเปิดด้วยเบราว์เซอร์อื่น');
  AN.solid = !AN.solid; try { localStorage.setItem('ud.an.solid', AN.solid ? '1' : ''); } catch (e) { /* ไม่มี storage */ }
  b.classList.toggle('on', AN.solid); b.setAttribute('aria-pressed', AN.solid); AN.v.set({ solid: AN.solid ? anSolids(o) : null });
}
const anKey = () => (AN.combo[0] === '=' ? AN.combo.slice(1) : AN.combo);
function anResBind(o) {
  if (!o || !o.R) return; const R = o.R, md = anMode(), J = o.b.model.joints, T = md === 'custom' ? Object.fromEntries(anC().def.sups.map(s => [s.joint, s.type])) : null;
  const v = AN.v = new AnView($('#an-cv'), id => (md === 'model' && AL.many ? alPickTap(id) : anPick(id)));
  v.flat = md === 'custom'; if (v.flat) { v.az = 0; v.el = 0; }
  v.lines = Object.values(R.r.frames).map(f => ({ id: f.id, a: J[f.i], b: J[f.j], L: f.L, R: f.R, g: md === 'model' ? anInfo(f.id).type : '' })); v.sups = R.supports.map(j => ({ p: J[j], t: T ? T[j] : o.b.model.supports[j][3] ? 'fix' : 'pin' })); v.hide = AN.hide; v.sel = AN.sel; if (AN.solid && SolidGL.ok()) v.solid = anSolids(o); v.names = !!AN.names; if (md === 'model' && AL.many) { AL.pick = new Set([...AL.pick].filter(i => R.r.frames[i])); v.many = AL.pick; } if (AN.cam && AN.cam.md === md && AN.cam.src === (md === 'model' ? S.model : AN.c)) v.camera(AN.cam); else v.fit(); const gl = $('#an-goload'); if (gl) gl.onclick = () => { AL.open = true; AL.tab = 'gen'; alPanel(); $('.an-set').scrollIntoView({ block: 'start' }); };
  $('#an-comp').onchange = e => { AN.comp = e.target.value; if (AN.comp === 'LD' && AN.combo[0] !== '=' && !(o.b.model.cases || []).includes(AN.combo)) { const c = (o.b.model.loads.find(q => !o.b.model.selfw[q.case]) || {}).case || o.b.model.cases[0]; AN.combo = '=' + c; $('#an-combo').value = AN.combo; anSide(); anTables(); } anDraw(); }; $('#an-combo').onchange = e => { AN.combo = e.target.value; anDraw(); anSide(); anTables(); };
  $$('#an-res [data-av]').forEach(b => b.onclick = () => { const k = b.dataset.av; if (k === 'names') { AN.names = !AN.names; b.classList.toggle('on', AN.names); b.setAttribute('aria-pressed', AN.names); v.set({ names: AN.names }); } else if (k === 'many') alMany(); else if (k === 'solid') anSolid(b, o); else if (k === 'fit') v.fit(); else v.view(k); });
  $$('#an-res [data-ah]').forEach(b => b.onclick = () => { const k = b.dataset.ah; if (AN.hide.has(k)) AN.hide.delete(k); else AN.hide.add(k); b.classList.toggle('on', !AN.hide.has(k)); b.setAttribute('aria-pressed', !AN.hide.has(k)); anDraw(); });
  geAttach(v); anDraw(); anSide(); anTables();
}
/** อัปเดตแผนภาพบนภาพ */
function anDraw() {
  const v = AN.v, o = anNow(), R = o.R; if (!v || !R) return; const L = v.shown(), lg = $('#an-legend'); let diag = null, def = null, load = null, t = '';
  if (AN.comp === 'D') {
    const c = AN.combo === '*' ? R.drift('z').c : anKey(), map = {}; let mx = 0; L.forEach(l => { map[l.id] = R.shape(l.id, c); map[l.id].forEach(p => { mx = Math.max(mx, Math.hypot(...p.u)); }); });
    const nice = x => { const e = 10 ** Math.floor(Math.log10(x)); return (x / e >= 5 ? 5 : x / e >= 2 ? 2 : 1) * e; }, scale = mx > 1e-9 ? Math.max(1, nice(0.05 * v.dim / mx)) : 1; def = { map, scale }; t = `ชุด ${esc(c)} · ขยาย ${an0(scale)} เท่า · เคลื่อนที่มากสุดในภาพ ${an1(mx * 1000)} มม.`;
  } else if (AN.comp === 'LD') {
    const c = anKey(), one = o.b.model.cases.includes(c); if (one) { load = alArrows(o, c, L); load.size = v.flat ? 0.1 : 0.05; load.fmt = an0; }
    t = !one ? 'เลือกกรณีเดี่ยวในช่อง "ชุดน้ำหนัก" เพื่อดูน้ำหนักที่ใส่' : load.dist.length || load.pts.length ? `<span>กรณี ${esc(c)}</span>${load.max ? `<span>แผ่มากสุด ${an1(load.max)} กก./ม.</span>` : ''}${load.pmax ? `<span>แรงจุดมากสุด ${an0(load.pmax)} กก.</span>` : ''}` : `กรณี ${esc(c)} ไม่มีน้ำหนักบนชิ้นที่แสดง`;
  } else if (AN.comp) {
    const [name, unit, axis, sign] = AN_COMP[AN.comp], env = AN.combo === '*', map = {}; let mx = 0; L.forEach(l => { const p = map[l.id] = env ? R.envLine(l.id, AN.comp) : R.diagram(l.id, anKey(), AN.comp); p.forEach(q => { mx = Math.max(mx, env ? Math.max(Math.abs(q.max), Math.abs(q.min)) : Math.abs(q.v)); }); });
    if (mx < 0.5) mx = 0; diag = { map, max: mx, axis, sign, env, size: v.flat ? 0.12 : 0.08, fmt: an0 };
    const mean = { M3: ['บวก (แอ่นลง ดึงด้านล่าง)', 'ลบ (ดึงด้านบน)'], P: ['ดึง', 'อัด'] }[AN.comp] || ['บวก', 'ลบ']; t = `<span><i class="p"></i>${mean[0]}</span><span><i class="n"></i>${mean[1]}</span><span>${name} มากสุดในภาพ ${an0(mx)} ${unit}</span>`;
  }
  lg.innerHTML = t || 'แตะชิ้นส่วนเพื่อดูแรง'; v.set({ diag, def, load, sel: AN.sel });
}
function anPick(id, go) { if (geOn()) { if (!id) return; GE.pick.clear(); gePick(id, 'line'); if (go) $('.an-work').scrollIntoView({ block: 'nearest' }); return; } AN.sel = id; if (AN.v) AN.v.set({ sel: id }); anSide(); $$('#an-tables tr[data-id]').forEach(r => r.classList.toggle('sel', r.dataset.id === id)); if (go) $('#an-side').scrollIntoView({ block: 'nearest' }); }
/** แผงชิ้นที่เลือก */
function anSide() { const md = anMode(); if (geOn()) return geSide(); if (md === 'model' && AL.many) { const b = $('#an-side'); if (b && anNow().R) { b.innerHTML = alSideHtml(); alSideBind(); } return; } anSideRes(); if (md === 'model' && AN.sel && anNow().R) { $('#an-side').insertAdjacentHTML('beforeend', alSideHtml()); alSideBind(); } }
function anSideRes() {
  const box = $('#an-side'), R = anNow().R; if (!box || !R) return; const id = AN.sel;
  if (!id) { box.innerHTML = '<h3>ชิ้นที่เลือก</h3><p class="hint">แตะชิ้นส่วนในภาพ หรือเลือกจากตาราง "แรงในชิ้นส่วน" เพื่อดูแรงและแผนภาพ' + (anMode() === 'model' ? ' และใส่น้ำหนักบนชิ้น' : 'ของชิ้นนั้น') + '</p>'; return; }
  const q = anInfo(id), E = R.env(id), d = R.defl(id), md = anMode(), ks = md === 'model' ? ['M3', 'V2', 'P', 'M2', 'V3', 'T'] : ['M3', 'V2', 'P'], c = AN.combo === '*' ? (Math.abs(E.M3.max) >= Math.abs(E.M3.min) ? E.M3.cmax : E.M3.cmin) : anKey(), L = q.f.L;
  const mini = (name, pts, unit, flip) => { const mx = Math.max(...pts.map(p => Math.abs(p.v)), 1e-9), y = v => 32 - (flip ? -1 : 1) * v / mx * 26, big = pts.reduce((a, b) => (Math.abs(b.v) > Math.abs(a.v) ? b : a)), P = pts.map(p => `${(p.x / L * 300).toFixed(1)},${y(p.v).toFixed(1)}`).join(' '); return `<div class="an-mini"><div><span>${name}</span><b>${unit === 'มม.' ? an1(big.v) : an0(big.v)} ${unit} ที่ ${big.x.toFixed(2)} ม.</b></div><svg viewBox="0 0 300 64" preserveAspectRatio="none" aria-hidden="true"><line class="ax" x1="0" x2="300" y1="32" y2="32"/><polygon class="ln" points="0,32 ${P} 300,32"/></svg></div>`; };
  box.innerHTML = `<h3>${esc(id)}${q.mark && q.mark !== id ? ` <span class="pill">${esc(q.mark)}</span>` : ''}</h3><p class="hint">${esc([AN_TYPE[q.type] || q.type, 'หน้าตัด ' + q.sec, 'ยาว ' + L.toFixed(2) + ' ม.', q.where].filter(Boolean).join(' · '))}</p>
    <div class="table-wrap"><table class="boq"><thead><tr><th>ทุกชุดตัวคูณน้ำหนักบรรทุก</th><th>มากสุด</th><th>น้อยสุด</th></tr></thead><tbody>${ks.map(k => `<tr><td>${AN_COMP[k][0]}<div class="hint">${AN_COMP[k][1]}</div></td><td class="r">${an0(E[k].max)}<div class="hint">${esc(E[k].cmax)}</div></td><td class="r">${an0(E[k].min)}<div class="hint">${esc(E[k].cmin)}</div></td></tr>`).join('')}
      <tr><td>แอ่นเทียบปลายชิ้น<div class="hint">มม.</div></td><td class="r" colspan="2">${an1(d.d * 1000)} (${anRatio(d.ratio)})<div class="hint">${esc(d.c)}</div></td></tr></tbody></table></div>
    <p class="hint" style="margin-top:12px">แผนภาพชุด <b>${esc(c)}</b>${AN.combo === '*' ? ' (ชุดที่โมเมนต์มากสุด)' : ''} จากปลาย ${esc(q.f.i)}</p>
    ${mini('โมเมนต์ดัด M3', R.diagram(id, c, 'M3'), 'กก.-ม.', true)}${mini('แรงเฉือน V2', R.diagram(id, c, 'V2'), 'กก.')}${mini('แรงตามแกน P', R.diagram(id, c, 'P'), 'กก.')}`;
}
function anTables() {
  const box = $('#an-tables'), o = anNow(), R = o.R; if (!box || !R) return; const md = anMode(), J = o.b.model.joints, one = AN.combo !== '*' ? anKey() : '', TB = { react: 'แรงลงฐาน', mem: 'แรงในชิ้นส่วน', load: 'น้ำหนักและสมดุล', note: `ที่มาและข้อสังเกต${o.warn.length ? ' (' + o.warn.length + ')' : ''}` };
  let h = '';
  if (AN.tab === 'react') {
    const nm = j => { const s = md === 'model' && (S.model.supports || []).find(x => x.node === j); return s ? (s.mark && !s.id.startsWith(s.mark) ? `${s.mark} · ${s.id}` : s.mark || s.id) : j; };
    h = one ? `<p class="hint">ชุด ${esc(one)} · Fz บวก = ฐานดันขึ้น (อาคารกดลง)</p><div class="table-wrap"><table class="boq"><thead><tr><th>จุด</th>${md === 'model' ? '<th>ตำแหน่ง</th>' : ''}<th>Fx</th>${md === 'model' ? '<th>Fy</th>' : ''}<th>Fz (กก.)</th>${md === 'model' ? '<th>Mx</th>' : ''}<th>My (กก.-ม.)</th></tr></thead><tbody>${R.supports.map(j => { const v = R.react(j, one); return `<tr><td>${esc(nm(j))}</td>${md === 'model' ? `<td>${esc(anWhere([J[j]]))}</td>` : ''}${(md === 'model' ? [0, 1, 2, 3, 4] : [0, 2, 4]).map(k => `<td class="r">${an0(v[k])}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`
      : `<p class="hint">ค่าจากทุกชุดตัวคูณน้ำหนักบรรทุก · ค่าติดลบในช่องแรงอัดต่ำสุด = แรงถอน</p><div class="table-wrap"><table class="boq"><thead><tr><th>จุด</th>${md === 'model' ? '<th>ตำแหน่ง</th>' : ''}<th>แรงอัดสูงสุด (กก.)</th><th>แรงอัดต่ำสุด (กก.)</th><th>แรงในแนวราบมากสุด (กก.)</th><th>โมเมนต์มากสุด (กก.-ม.)</th></tr></thead><tbody>${R.reactions().map(x => `<tr><td>${esc(nm(x.joint))}</td>${md === 'model' ? `<td>${esc(anWhere([J[x.joint]]))}</td>` : ''}<td class="r">${an0(x.max)}<div class="hint">${esc(x.cmax)}</div></td><td class="r">${x.min < -0.5 ? `<span class="pill warn">ถอน</span> ` : ''}${an0(x.min)}<div class="hint">${esc(x.cmin)}</div></td><td class="r">${an0(x.H)}<div class="hint">${esc(x.cH)}</div></td><td class="r">${an0(x.M)}<div class="hint">${esc(x.cM)}</div></td></tr>`).join('')}</tbody></table></div>`;
    if (md === 'model' && geCan()) h += '<div class="btn-row"><button class="btn" id="an-foot">หาขนาดฐานรากจากแรงนี้</button></div>';
  } else if (AN.tab === 'mem') {
    const G = {}; Object.keys(R.r.frames).forEach(id => { const q = anInfo(id), E = R.env(id), a = k => Math.max(Math.abs(E[k].max), Math.abs(E[k].min)); (G[q.type] = G[q.type] || []).push({ id, q, M: a('M3'), V: a('V2'), E, d: R.defl(id) }); });
    const tbl = L => `<div class="table-wrap"><table class="boq"><thead><tr><th>ชิ้น</th><th>หน้าตัด</th><th>ยาว (ม.)</th><th>โมเมนต์ + (กก.-ม.)</th><th>โมเมนต์ − (กก.-ม.)</th><th>แรงเฉือน (กก.)</th><th>ดึง (กก.)</th><th>อัด (กก.)</th><th>แอ่น (มม.)</th></tr></thead><tbody>${L.sort((a, b) => b.M - a.M).map(x => `<tr class="row ${AN.sel === x.id ? 'sel' : ''}" data-id="${esc(x.id)}" tabindex="0"><td><b>${esc(x.id)}</b>${x.q.mark && x.q.mark !== x.id ? ` (${esc(x.q.mark)})` : ''}<div class="hint">${esc(x.q.where)}</div></td><td>${esc(x.q.sec)}</td><td class="r">${x.q.f.L.toFixed(2)}</td><td class="r">${an0(Math.max(0, x.E.M3.max))}</td><td class="r">${an0(Math.max(0, -x.E.M3.min))}</td><td class="r">${an0(x.V)}</td><td class="r">${an0(Math.max(0, x.E.P.max))}</td><td class="r">${an0(Math.max(0, -x.E.P.min))}</td><td class="r">${an1(x.d.d * 1000)}<div class="hint">${anRatio(x.d.ratio)}</div></td></tr>`).join('')}</tbody></table></div>`;
    h = `<p class="hint">ค่ามากสุดจากทุกชุดตัวคูณน้ำหนักบรรทุก เรียงตามโมเมนต์ · กดแถวเพื่อดูแผนภาพ · ชิ้นที่ต่อกันหลายท่อน ค่าแอ่นเทียบเฉพาะท่อนนั้น</p>` + (md === 'model' ? Object.entries(G).map(([t, L], i) => `<details data-t="${esc(t)}" ${L.some(x => x.id === AN.sel) || (!AN.sel && !i) ? 'open' : ''}><summary><b>${esc(AN_TYPE[t] || t)}</b> ${L.length} ชิ้น</summary>${tbl(L)}</details>`).join('') : tbl(Object.values(G).flat()));
  } else if (AN.tab === 'load') h = `<div class="table-wrap"><table class="boq"><thead><tr><th>กรณี</th><th>น้ำหนักที่ใส่ แกน X (กก.)</th><th>แกน Y (กก.)</th><th>ลง (กก.)</th><th>ต่างจากแรงลงฐาน (กก.)</th></tr></thead><tbody>${R.cases.map(c => { const b = R.balance[c]; return `<tr><td>${esc(c)}</td><td class="r">${an0(b.applied[0])}</td><td class="r">${an0(b.applied[1])}</td><td class="r">${an0(-b.applied[2])}</td><td class="r">${b.err < 0.05 ? '0' : `<span class="pill err">${an1(b.err)}</span>`}</td></tr>`; }).join('')}</tbody></table></div>`;
  else h = `<ul>${md === 'model' ? `<li>${o.sap ? (o.sap.d <= 10 ? `<span class="pill ok">ตรงกับ SAP</span> เทียบแรงลงฐาน ${an0(o.sap.n)} ค่ากับผล SAP ที่อยู่ในโมเดล ต่างมากสุด ${an1(o.sap.d)} กก.` : `<span class="pill warn">ต่างจาก SAP</span> แรงลงฐานต่างจากผล SAP ในโมเดลมากสุด ${an1(o.sap.d)} กก. ควรตรวจว่าโมเดลหรือน้ำหนักเปลี่ยนหลังรัน SAP`) : 'โมเดลนี้ยังไม่มีผล SAP ที่ใช้เทียบได้'}</li><li>${dsgSrc() === 'SAP' && dsgHasSap(S.model) ? 'แท็บออกแบบใช้ผล SAP ที่อยู่ในโมเดล' : anResultsWhy() ? 'แท็บออกแบบยังใช้ผลนี้ไม่ได้: ' + esc(anResultsWhy()) : 'แท็บออกแบบใช้แรงจากหน้านี้ เพราะ' + (dsgHasSap(S.model) ? 'ผล SAP ในโมเดลเป็นของค่าเดิมก่อนแก้' : 'โมเดลยังไม่มีผล SAP')}</li>` : `<li>โครง 2 มิติ แกนชิ้นอยู่ที่เส้นระหว่างจุด · ชุดตัวคูณน้ำหนักบรรทุก ${Object.keys(o.b.combos).map(esc).join(', ')}</li>`}
    <li>${an0(Object.keys(R.r.frames).length)} ชิ้น ${an0(R.r.neq)} สมการ ${R.names.length} ชุดตัวคูณน้ำหนักบรรทุก</li>${o.warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul>`;
  box.innerHTML = `<div class="an-tabs" role="group" aria-label="ตารางผล">${Object.entries(TB).map(([k, t]) => `<button class="btn small ${AN.tab === k ? 'on' : ''}" data-at="${k}" aria-pressed="${AN.tab === k}">${t}</button>`).join('')}</div>${h}`;
  $$('#an-tables [data-at]').forEach(b => b.onclick = () => { AN.tab = b.dataset.at; anTables(); });
  const ft = $('#an-foot'); if (ft) ft.onclick = () => { AL.open = true; AL.tab = 'foot'; alPanel(); $('.an-set').scrollIntoView({ block: 'start' }); };
  $$('#an-tables tr[data-id]').forEach(r => { r.onclick = () => anPick(r.dataset.id, true); r.onkeydown = e => { if (e.key === 'Enter') anPick(r.dataset.id, true); }; });
}

// ------------------------------------------------------------------ กำหนดเอง
/** แบบ "อาคาร 3 มิติ" (boq/gridui.js) หรือแบบสำเร็จ 2 มิติ */
function anGrid(v) { if (v !== undefined) { AN.g3 = v; try { localStorage.setItem('ud.an.g3', v ? '1' : ''); } catch (e) { /* ไม่มี storage */ } } else if (AN.g3 === undefined) { AN.g3 = false; try { AN.g3 = localStorage.getItem('ud.an.g3') === '1'; } catch (e) { /* ไม่มี storage */ } } return AN.g3; }
const anTabsHtml = () => `<div class="an-tabs" role="group" aria-label="แบบสำเร็จ">${[...Object.entries(FramePreset.presets).map(([k, x]) => [k, x.name + ' 2 มิติ', !anGrid() && anC().k === k]), ['grid', 'อาคาร 3 มิติ', anGrid()]].map(([k, t, on]) => `<button class="btn small ${on ? 'on' : ''}" data-pk="${k}" aria-pressed="${on}">${t}</button>`).join('')}</div>`;
function anTabsBind() { $$('#an-body [data-pk]').forEach(b => b.onclick = () => { const k = b.dataset.pk, g = k === 'grid'; if (g !== anGrid()) { anGrid(g); AN.sel = ''; if (g || k === anC().k) return renderAnalysis(); } if (!g && k !== anC().k) anRebuild(() => { const c = anC(); c.k = k; c.p = FramePreset.defaults(k); AN.comp = k === 'truss' ? 'P' : 'M3'; }); }); }
const anLater = f => setTimeout(f, 0);   // รอให้โฟกัสย้ายไปช่องถัดไปก่อนวาดใหม่
async function anRebuild(fn) {
  const c = anC(); if (c.edited && !(await uiAsk('สร้างตารางใหม่จากแบบสำเร็จ?\nค่าที่แก้ไว้ในตารางจะถูกแทนที่', { ok: 'สร้างใหม่' }))) return renderAnalysis();
  fn(); const n = FramePreset.make(c.k, c.p); c.bad = !n; if (n) { ['mats', 'cases', 'combos'].forEach(k => { n[k] = c.def[k]; }); c.def = FramePreset.fill(n); c.edited = false; AN.sel = ''; } anSave(); anLater(anRedraw);
}
function anEditHtml() {
  const c = anC(), P = FramePreset.presets[c.k], d = c.def, op = (v, cur, t) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(t)}</option>`, opts = (O, cur) => (Object.keys(O).includes(String(cur)) ? '' : `<option value="${esc(cur || '')}" selected>${esc(cur || 'เลือก')}</option>`) + Object.entries(O).map(([k, t]) => op(k, cur, t)).join('');
  const cell = (T, i, k, v, w) => `<td><input data-e="${T}|${i}|${k}" value="${esc(v === undefined ? '' : v)}" ${w ? '' : 'inputmode="decimal"'}></td>`, sel = (T, i, k, O, v) => `<td><select data-e="${T}|${i}|${k}">${opts(O, v)}</select></td>`, self = L => Object.fromEntries(L.map(x => [x.id, x.id]));
  const JN = self(d.joints), FN = self(d.frames), SN = self(d.secs), tbl = (T, t, head, rows) => `<details data-k="${T}"><summary>${t} (${d[T].length})</summary><div class="table-wrap"><table class="boq"><thead><tr>${head.map(x => `<th>${x}</th>`).join('')}<th></th></tr></thead><tbody>${rows.map((r, i) => `<tr>${r}<td><button class="btn small" data-del="${T}|${i}" aria-label="ลบแถวที่ ${i + 1}">ลบ</button></td></tr>`).join('')}</tbody></table></div><button class="btn small" data-add="${T}">เพิ่มแถว</button></details>`;
  const secIn = ([k, t]) => { const s = c.p[k] || {}, st = !!s.name; return `<fieldset><legend>${t}</legend><label>ชนิด<select data-ps="${k}|kind">${op('rc', st ? 'steel' : 'rc', 'คอนกรีต')}${op('steel', st ? 'steel' : 'rc', 'เหล็ก')}</select></label>${st ? `<label>หน้าตัด<input class="w" list="an-secs" data-ps="${k}|name" value="${esc(s.name)}"></label>` : `<label>กว้าง (ม.)<input inputmode="decimal" data-ps="${k}|b" value="${esc(s.b)}"></label><label>ลึก (ม.)<input inputmode="decimal" data-ps="${k}|h" value="${esc(s.h)}"></label><label>f'c (กก./ตร.ซม.)<input inputmode="decimal" data-ps="${k}|fc" value="${esc(s.fc)}"></label>`}</fieldset>`; };
  return `<div class="card an-edit">${anTabsHtml()}
    <div class="form-grid">${P.fields.map(([k, t, , O]) => `<label>${t}${O ? `<select data-p="${k}">${opts(O, c.p[k])}</select>` : `<input data-p="${k}" value="${esc(c.p[k])}" ${k === 'spans' || k === 'bays' || k === 'stories' ? '' : 'inputmode="decimal"'}>`}</label>`).join('')}</div>
    <div class="an-secs">${P.secs.map(secIn).join('')}</div>${c.bad ? '<p><span class="pill err">กรอกไม่ครบ</span> ช่วงและความสูงต้องมากกว่าศูนย์ ภาพด้านล่างยังเป็นค่าเดิม</p>' : ''}
    ${c.edited ? '<p class="hint"><span class="pill warn">แก้ในตารางแล้ว</span> ถ้าแก้ช่องด้านบน ตารางจะสร้างใหม่และค่าที่แก้ไว้จะหาย ระบบจะถามก่อน</p>' : '<p class="hint">กรอกค่าแล้วผลเปลี่ยนทันที ถ้ารูปทรงต่างจากแบบสำเร็จ แก้ต่อในตารางด้านล่างได้</p>'}
    <details data-k="tables"><summary>แก้ในตาราง: วัสดุ กรณีน้ำหนัก ชุดตัวคูณน้ำหนักบรรทุก จุด ชิ้นส่วน จุดรองรับ น้ำหนัก</summary>
      ${tbl('mats', 'วัสดุ', ['ชื่อ', 'ชนิด', 'หน่วยน้ำหนัก (กก./ลบ.ม.)', 'E (กก./ตร.ซม.)', 'ปัวซอง ν', "f'c ทรงกระบอก (กก./ตร.ซม.)"], d.mats.map((x, i) => { const rc = x.kind === 'rc', ph = (k, v) => `<td><input data-e="mats|${i}|${k}" value="${esc(x[k] === undefined ? '' : x[k])}" placeholder="${v}" inputmode="decimal"></td>`; return cell('mats', i, 'id', x.id, 1) + sel('mats', i, 'kind', { rc: 'คอนกรีต', steel: 'เหล็ก' }, x.kind) + ph('w', rc ? 2400 : 7850) + ph('E', rc ? (x.fc > 0 ? an0(15100 * Math.sqrt(x.fc)) : '') : '2,040,000') + ph('nu', rc ? 0.2 : 0.3) + (rc ? cell('mats', i, 'fc', x.fc) : '<td></td>'); }))}
      ${tbl('cases', 'กรณีน้ำหนัก', ['ชื่อ', 'ชนิด', 'ตัวคูณน้ำหนักตัวเอง'], d.cases.map((x, i) => cell('cases', i, 'id', x.id, 1) + sel('cases', i, 'kind', AL_KIND, x.kind) + `<td><input data-e="cases|${i}|sw" value="${esc(x.sw || '')}" placeholder="0" inputmode="decimal"></td>`))}
      ${tbl('combos', 'ชุดตัวคูณน้ำหนักบรรทุก', ['ชื่อ', 'สูตร เช่น DL + 0.75 LL'], d.combos.map((x, i) => cell('combos', i, 'id', x.id, 1) + `<td class="al-x"><input data-e="combos|${i}|x" value="${esc(x.x)}"></td>`))}<p class="hint">ชุดตัวคูณน้ำหนักบรรทุกที่ใช้กรณีซึ่งยังไม่มีน้ำหนัก จะยังไม่คำนวณ</p>
      ${tbl('joints', 'จุดต่อ', ['ชื่อ', 'X (ม.)', 'Z สูง (ม.)'], d.joints.map((x, i) => cell('joints', i, 'id', x.id, 1) + cell('joints', i, 'x', x.x) + cell('joints', i, 'z', x.z)))}
      ${tbl('frames', 'ชิ้นส่วน', ['ชื่อ', 'จากจุด', 'ถึงจุด', 'หน้าตัด', 'ปลายหมุนได้'], d.frames.map((x, i) => cell('frames', i, 'id', x.id, 1) + sel('frames', i, 'i', JN, x.i) + sel('frames', i, 'j', JN, x.j) + sel('frames', i, 'sec', SN, x.sec) + `<td><select data-e="frames|${i}|pin">${[['', 'ยึดแน่นสองปลาย'], ['i', 'หมุนที่จุดแรก'], ['j', 'หมุนที่จุดหลัง'], ['ij', 'หมุนสองปลาย']].map(([k, t]) => op(k, x.pin || '', t)).join('')}</select></td>`))}
      ${tbl('secs', 'หน้าตัด', ['ชื่อ', 'ชนิด', 'หน้าตัดเหล็ก', 'กว้าง (ม.)', 'ลึก (ม.)', "f'c (กก./ตร.ซม.)", 'วัสดุ'], d.secs.map((x, i) => cell('secs', i, 'id', x.id, 1) + sel('secs', i, 'kind', { rc: 'คอนกรีต', steel: 'เหล็ก' }, x.kind) + (x.kind === 'steel' ? `<td><input list="an-secs" data-e="secs|${i}|name" value="${esc(x.name || '')}"></td><td></td><td></td><td></td>` : '<td></td>' + cell('secs', i, 'b', x.b) + cell('secs', i, 'h', x.h) + (x.mat ? '<td class="hint">ตามวัสดุ</td>' : cell('secs', i, 'fc', x.fc))) + sel('secs', i, 'mat', Object.assign({ '': 'ค่าตั้งต้น' }, self(d.mats.filter(q => q.kind === x.kind))), x.mat || '')))}
      ${tbl('sups', 'จุดรองรับ', ['จุด', 'ชนิด'], d.sups.map((x, i) => sel('sups', i, 'joint', JN, x.joint) + sel('sups', i, 'type', FramePreset.SUPS, x.type)))}
      ${tbl('loads', 'น้ำหนัก', ['กรณี', 'แบบ', 'ใส่ที่', 'ทิศ', 'ขนาด', 'ขนาดปลายช่วง', 'จากระยะ (ม.)', 'ถึงระยะ (ม.)'], d.loads.map((x, i) => { const nj = x.type === 'J' || x.type === 'M', no = '<td></td>'; return sel('loads', i, 'case', self(d.cases), x.case) + sel('loads', i, 'type', { w: 'แผ่ทั้งชิ้น กก./ม.', T: 'แผ่บางช่วง กก./ม.', P: 'จุดบนชิ้น กก.', J: 'แรงที่จุดต่อ กก.', M: 'โมเมนต์ที่จุดต่อ กก.-ม.' }, x.type) + sel('loads', i, 'on', nj ? JN : FN, x.on) + (x.type === 'M' ? '<td class="hint">บวก = ตามเข็มนาฬิกา</td>' : sel('loads', i, 'dir', { G: 'ลง', X: 'ไปทางขวา' }, x.dir)) + cell('loads', i, 'v', x.v) + (x.type === 'T' ? cell('loads', i, 'v2', x.v2) : no) + (x.type === 'P' || x.type === 'T' ? cell('loads', i, 'a', x.a) : no) + (x.type === 'T' ? cell('loads', i, 'b', x.b) : no); }))}
    </details>
    <div class="btn-row" style="margin-top:12px"><button class="btn small" id="an-dl">บันทึกเป็นไฟล์</button><button class="btn small" id="an-op">เปิดไฟล์</button><input type="file" id="an-file" accept=".json" hidden aria-label="เปิดไฟล์โครงสร้าง"><span class="hint">ร่างนี้จำไว้ในเครื่องนี้เท่านั้น</span></div>
    <datalist id="an-secs">${Object.keys(SteelSec.FAMS).flatMap(f => SteelSec.family(f).map(x => `<option value="${esc(x.name)}">`)).join('')}</datalist></div>`;
}
/** วาดใหม่แล้วคืนโฟกัสช่องเดิม (กด Tab กรอกต่อได้) */
function anRedraw() {
  const a = document.activeElement, k = a && a.closest('#an-body') && ['p', 'ps', 'e', 'al', 'gm'].map(x => a.dataset[x] !== undefined && `[data-${x}="${CSS.escape(a.dataset[x])}"]`).find(Boolean), y = scrollY, tw = () => $$('#an-body .table-wrap'), sx = tw().map(w => w.scrollLeft); renderAnalysis(); const W = tw(); if (W.length === sx.length) W.forEach((w, i) => { w.scrollLeft = sx[i]; }); scrollTo(scrollX, y); const n = k && $('#an-body ' + k); if (n) n.focus({ preventScroll: true });
}
function anEditBind() {
  const c = anC(), d = c.def, DEF = ['mats', 'cases', 'combos'], later = anLater, rebuild = anRebuild;
  const val = (el, k) => (['id', 'i', 'j', 'sec', 'joint', 'type', 'case', 'on', 'dir', 'kind', 'name', 'pin', 'mat', 'x'].includes(k) ? el.value.trim() : el.value.trim() === '' ? '' : Number(el.value.replace(/,/g, '')));
  $$('#an-body [data-p]').forEach(x => x.onchange = () => rebuild(() => { c.p[x.dataset.p] = x.value.trim(); }));
  $$('#an-body [data-ps]').forEach(x => x.onchange = () => rebuild(() => { const [k, f] = x.dataset.ps.split('|'); if (f === 'kind') c.p[k] = x.value === 'steel' ? { name: 'BOX100x100x3.2' } : { b: 0.2, h: 0.4, fc: 210 }; else c.p[k][f] = f === 'name' ? x.value.trim() : Number(x.value); }));
  $$('#an-body [data-e]').forEach(x => x.onchange = () => {
    const [T, i, k] = x.dataset.e.split('|'), r = d[T][i], old = r[k]; r[k] = val(x, k);
    if (k === 'id' && r.id && !d[T].some(y => y !== r && y.id === old)) {   // เปลี่ยนชื่อ → ที่อ้างถึงเปลี่ยนตาม
      if (T === 'joints') { d.frames.forEach(f => { if (f.i === old) f.i = r.id; if (f.j === old) f.j = r.id; }); d.sups.forEach(s => { if (s.joint === old) s.joint = r.id; }); d.loads.forEach(l => { if (l.type === 'J' && l.on === old) l.on = r.id; }); }
      if (T === 'frames') d.loads.forEach(l => { if (l.type !== 'J' && l.on === old) l.on = r.id; }); if (T === 'secs') d.frames.forEach(f => { if (f.sec === old) f.sec = r.id; }); if (T === 'mats') d.secs.forEach(q => { if (q.mat === old) q.mat = r.id; }); if (T === 'cases') { d.loads.forEach(l => { if (l.case === old) l.case = r.id; }); FramePreset.renameCase(d, old, r.id); }
    }
    if (T === 'mats' && k === 'kind') d.secs.forEach(q => { if (q.mat === r.id) q.mat = ''; });
    if (T === 'secs' && k === 'kind') r.mat = ''; if (T === 'secs' && k === 'kind') Object.assign(r, r.kind === 'steel' ? { name: r.name || 'BOX100x100x3.2' } : { b: r.b || 0.2, h: r.h || 0.4, fc: r.fc || 210 });
    if (T === 'loads' && k === 'type' && /[JM]/.test(old) !== /[JM]/.test(r.type)) r.on = ((/[JM]/.test(r.type) ? d.joints : d.frames)[0] || {}).id || '';
    if (!DEF.includes(T)) c.edited = true; anSave(); later(anRedraw);
  });
  $$('#an-body [data-add]').forEach(b => b.onclick = () => {
    const T = b.dataset.add, L = d[T], id = p => { let n = L.length + 1; while (L.some(x => x.id === p + n)) n++; return p + n; }, J = d.joints, z = J[J.length - 1] || { x: 0, z: 0, id: '' };
    L.push(T === 'joints' ? { id: id('N'), x: +z.x + 1, z: +z.z } : T === 'frames' ? { id: id('M'), i: (J[J.length - 2] || z).id, j: z.id, sec: (d.secs[0] || {}).id || '', pin: '' } : T === 'secs' ? { id: id('S'), kind: 'rc', b: 0.2, h: 0.4, fc: 210 } : T === 'sups' ? { joint: z.id, type: 'pin' } : T === 'mats' ? { id: id('MAT'), kind: 'rc', fc: 210 } : T === 'cases' ? { id: id('CASE'), kind: 'other' } : T === 'combos' ? { id: id('COMB'), x: (d.cases[0] || {}).id || '' } : { case: (d.cases[0] || {}).id || '', on: (d.frames[0] || {}).id || '', type: 'w', dir: 'G', v: 100 }); if (!DEF.includes(T)) c.edited = true; anSave(); renderAnalysis();
  });
  $$('#an-body [data-del]').forEach(b => b.onclick = () => { const [T, i] = b.dataset.del.split('|'), x = d[T].splice(+i, 1)[0]; if (!DEF.includes(T)) c.edited = true; anSave(); renderAnalysis(); toastUndo('ลบแถวแล้ว', () => { putBack(d[T], +i, x); anSave(); renderAnalysis(); }); });
  $('#an-dl').onclick = () => download(`${d.name || 'โครงสร้าง'}.an.json`, JSON.stringify({ format: 'ud-analysis', v: 1, k: c.k, p: c.p, def: d, edited: c.edited }, null, 1));
  $('#an-op').onclick = () => $('#an-file').click();
  $('#an-file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const n = JSON.parse(await f.text()); if (n.format !== 'ud-analysis' || !anValid(n)) throw new Error('ไม่ใช่ไฟล์โครงสร้างของหน้านี้'); if (c.edited && !(await uiAsk('แทนที่โครงสร้างที่เปิดอยู่?', { ok: 'เปิดไฟล์' }))) return; AN.c = { k: n.k, p: n.p, def: FramePreset.fill(n.def), edited: !!n.edited }; AN.sel = ''; anSave(); renderAnalysis(); toast('เปิดไฟล์แล้ว'); } catch (er) { uiTell('เปิดไฟล์ไม่ได้\n' + er.message); } };
}

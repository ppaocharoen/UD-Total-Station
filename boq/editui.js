/* UD Total Station — แท็บวิเคราะห์ โหมด "แก้โครงสร้าง" ของอาคารที่สร้างในเว็บ: แตะจุดเพื่อเพิ่มเสา คาน พื้น · แตะชิ้นเพื่อเปลี่ยนขนาดหรือลบ
   ตัวแก้: lib/gridedit.js · เก็บและเลิกทำร่วมกับวัสดุและน้ำหนัก: alEdit (boq/loadsui.js) */
'use strict';
const GE = { on: false, src: null, level: '', nodes: [], pick: new Set(), slabs: new Set(), all: false, f: {} };
const geCan = () => anMode() === 'model' && !!(S.model && S.model.meta && S.model.meta.built);
const geOn = () => GE.on && GE.src === S.model && geCan();
const geLv = () => (S.model.levels || []).slice().sort((a, b) => b.z - a.z);
const geZ = () => { const l = geLv().find(x => x.name === GE.level); return l ? l.z : null; };
const geTxt = l => `${l.desc || l.name} (${l.z < 0 ? '−' : '+'}${Math.abs(l.z).toFixed(2)})`;
function geClear() { GE.nodes = []; GE.pick = new Set(); GE.slabs = new Set(); GE.f = {}; }
function geToggle() { if (geOn()) GE.on = false; else { GE.on = true; GE.src = S.model; GE.level = ''; GE.comp = AN.comp; AN.comp = ''; AN.sel = ''; AL.many = false; AN.hide.clear(); } if (!GE.on && AN.comp === '' && GE.comp) AN.comp = GE.comp; geClear(); anRedraw(); }

/** แถบเหนือภาพ */
const geBar = () => (!geCan() ? '' : `<div class="ge-bar"><button class="btn ${geOn() ? 'primary' : ''}" id="ge-on" aria-pressed="${geOn()}">${geOn() ? 'เสร็จแล้ว' : 'แก้โครงสร้าง'}</button>${geOn() ? `<label>แสดงชั้น<select id="ge-lv"><option value="">ทั้งอาคาร</option>${geLv().map(l => `<option value="${esc(l.name)}" ${l.name === GE.level ? 'selected' : ''}>${esc(geTxt(l))}</option>`).join('')}</select></label><button class="btn" id="ge-undo" ${AL.past.length ? '' : 'disabled'}>เลิกทำ</button>` : '<span class="hint">เพิ่ม ลบ เปลี่ยนขนาดเสา คาน พื้น และจุดรองรับ โดยแตะบนภาพ</span>'}</div>`);
/** ผูกกับภาพหลังวาดใหม่ */
function geAttach(v) {
  if (!geCan()) return; $('#ge-on').onclick = geToggle; if (!geOn()) return; const m = S.model, N = new Map(m.nodes.map(n => [n.id, n])), M = new Set(m.members.map(x => x.id)), P = new Set(m.slabs.map(s => s.id));
  GE.nodes = GE.nodes.filter(i => N.has(i)); GE.pick = new Set([...GE.pick].filter(i => M.has(i))); GE.slabs = new Set([...GE.slabs].filter(i => P.has(i))); $('#ge-undo').onclick = alUndo;
  $('#ge-lv').onchange = e => { GE.level = e.target.value; geClear(); geShow(); v.view(GE.level ? 'plan' : 'iso'); anSide(); }; v.onPick = gePick; geShow();
}
function geShow() {
  const v = AN.v, z = geZ(), at = q => z === null || Math.abs(q - z) < 0.005; if (!v) return;
  const G = S.model.grids, X = G.filter(g => g.axis === 'X'), Y = G.filter(g => g.axis === 'Y'), e = L => [Math.min(...L.map(g => g.coord)), Math.max(...L.map(g => g.coord))], [x0, x1] = e(X), [y0, y1] = e(Y), gz = z === null ? 0 : z;
  v.set({ grid: X.map(g => [g.name, [g.coord, y0, gz], [g.coord, y1, gz]]).concat(Y.map(g => [g.name, [x0, g.coord, gz], [x1, g.coord, gz]])), onlyKey: z, only: z === null ? null : l => at(Math.max(l.a[2], l.b[2])), pts: S.model.nodes.filter(n => at(n.z) && !n.id.startsWith('SR-')).map(n => ({ id: n.id, p: [n.x, n.y, n.z] })), areas: S.model.slabs.filter(s => (z === null ? GE.slabs.has(s.id) : at(s.top))).map(s => ({ id: s.id, P: s.polygon.map(p => [p[0], p[1], s.top]) })), ptSel: GE.nodes, areaSel: GE.slabs, many: GE.pick, sel: '' });
}
function gePick(id, kind) {
  const tog = (S0, x) => { if (S0.has(x)) S0.delete(x); else S0.add(x); }, k = !id ? '' : kind || 'line'; GE.f = {};
  if (k !== 'pt') GE.nodes = []; if (k !== 'line') GE.pick.clear(); if (k !== 'area') GE.slabs.clear();
  if (k === 'pt') { const i = GE.nodes.indexOf(id); if (i >= 0) GE.nodes.splice(i, 1); else GE.nodes = GE.nodes.length > 1 ? [id] : GE.nodes.concat(id); } else if (k === 'line') tog(GE.pick, id); else if (k === 'area') tog(GE.slabs, id);
  geShow(); anSide();
}
/** แก้แล้วตรวจว่าทุกชิ้นยังต่อถึงฐานราก · ผลออกแบบของชิ้นที่เปลี่ยนใช้ต่อไม่ได้ */
function geEdit(fn, msg) {
  const was = new Map(S.model.members.map(x => [x.id, x.section])), wasP = new Map(S.model.slabs.map(s => [s.id, JSON.stringify([s.polygon, s.t, s.kind])])), wasS = new Set(S.model.supports.map(s => s.id)); let r, wind = '', roof = '', door = '', stair = ''; const stairs0 = JSON.stringify(S.model.stairs || []);
  const ok = alEdit(m => {
    r = fn(m); if (r.err) return r.err; roof = RoofBuild.refresh(m); wind = BuildLoad.refresh(m); stair = BuildStair.refresh(m); door = BuildWall.refresh(m); const b = Bm2Frame.build(m); if (b.lost.length) { const L = b.lost.flat(); return `แก้แบบนี้แล้ว ${L.slice(0, 3).join(', ')}${L.length > 3 ? ` และอีก ${L.length - 3} ชิ้น` : ''} จะไม่ต่อถึงฐานราก เลือกลบพร้อมกันหรือเพิ่มชิ้นรับก่อน`; }
  }, msg); if (!ok) return null; const tell = [roof && `เอาหลังคาเหล็กออกแล้ว เพราะวางบนโครงสร้างใหม่ไม่ได้\n${roof}`, !roof && wind && `เอาแรงลมออกแล้ว เพราะโครงสร้างใหม่คิดลมไม่ได้\n${wind}`, stair && `เอาบันไดออกแล้ว เพราะไม่มีคานรับ เหลือช่องในพื้นไว้\n${stair}`, door && `เอาประตูหน้าต่างที่ไม่ลงผนังแล้วออก\n${door}`].filter(Boolean); if (tell.length) uiTell(tell.join('\n\n'));
  const D = S.boq.dsg || {}, d = S.model.design || {}, cut = (A, B, id) => { if (A) delete A[id]; if (B) delete B[id]; }, now = new Map(S.model.members.map(x => [x.id, x.section])), nowP = new Map(S.model.slabs.map(s => [s.id, JSON.stringify([s.polygon, s.t, s.kind])])), nowS = new Set(S.model.supports.map(s => s.id));
  was.forEach((s, id) => { if (now.get(id) !== s) cut(D.applied, d.members, id); }); wasP.forEach((s, id) => { if (nowP.get(id) !== s) cut(D.appliedSlabs, d.slabs, id); }); wasS.forEach(id => { if (!nowS.has(id)) cut(D.appliedSup, d.supports, id); });
  if (JSON.stringify(S.model.stairs || []) !== stairs0) { const now = new Map((S.model.stairs || []).map(s => [s.id, JSON.stringify(s)])); JSON.parse(stairs0).forEach(s => { if (now.get(s.id) !== JSON.stringify(s)) s.flights.forEach((f, k) => { cut(D.appliedStairs, d.stairs, `${s.id}#${k + 1}`); if (!now.has(s.id)) cut(D.stairs, null, `${s.id}#${k + 1}`); }); }); }
  return r;
}

// ------------------------------------------------------------------ แผงข้าง
const geSec = type => { const m = S.model, x = m.members.find(q => q.type === type) || m.members.find(q => q.type === 'beam' || q.type === 'tie_beam') || m.members[0]; return m.sections.find(s => s.id === x.section); };
const geIn = (k, t, v) => `<label>${t}<input inputmode="decimal" data-ge="${k}" value="${esc(GE.f[k] === undefined ? (v === undefined || v === null ? '' : v) : GE.f[k])}"></label>`;
const geSize = s => geIn('b', 'กว้าง (ม.)', s && s.b) + geIn('h', 'ลึก (ม.)', s && s.h);
const geAll = () => `<label class="ck"><input type="checkbox" class="ge-all" ${GE.all ? 'checked' : ''}> ใส่ตำแหน่งเดียวกันทุกชั้นที่มีคาน</label>`;
const geKind = v => `<label>ชนิด<select data-ge="kind">${alOpt({ cast: 'หล่อในที่', precast: 'สำเร็จรูป' }, GE.f.kind || v || 'cast')}</select></label>`;
const geBtn = (a, t, c) => `<button class="btn small ${c || ''}" data-gb="${a}">${t}</button>`;
function geSideHtml() {
  const m = S.model, N = new Map(m.nodes.map(n => [n.id, n])), w = anNow().warn.filter(x => /พื้น|ไม่ต่อ/.test(x)), warn = w.length ? `<div class="gm-err"><span class="pill warn">ต้องแก้</span><ul>${w.slice(0, 4).map(x => `<li>${esc(x)}</li>`).join('')}${w.length > 4 ? `<li>และอีก ${w.length - 4} ข้อ</li>` : ''}</ul></div>` : '';
  if (GE.nodes.length === 1) {
    const n = N.get(GE.nodes[0]), s = m.supports.find(x => x.node === n.id), used = m.members.some(x => x.i === n.id || x.j === n.id), col = m.members.find(x => x.type === 'column' && [x.i, x.j].some(k => k === n.id) && Math.min(N.get(x.i).z, N.get(x.j).z) < n.z - 0.005);
    return `<h3>จุดที่เลือก</h3><p class="hint">${esc(anWhere([[n.x, n.y, n.z]]))} · X ${n.x.toFixed(2)} Y ${n.y.toFixed(2)}</p><p><b>แตะจุดที่สอง</b> เพื่อเพิ่มเสา คาน หรือพื้น</p>
      ${used ? `<div class="al-form"><label>จุดรองรับ<select id="ge-sup">${alOpt({ '': 'ไม่มี', fixed: 'ยึดแน่น', pinned: 'จุดหมุน' }, s ? (s.fixity === 'pinned' ? 'pinned' : 'fixed') : '')}</select></label></div>${ftSideHtml(s)}` : ''}<div class="btn-row">${col ? geBtn('col|' + esc(col.id), 'เลือกเสาใต้จุดนี้') : ''}${used ? '' : geBtn('dropnode', 'ลบจุดนี้')}</div>${warn}`;
  }
  if (GE.nodes.length === 2) {
    const [a, b] = GE.nodes.map(i => N.get(i)), flat = Math.abs(a.z - b.z) < 0.005, vert = Math.abs(a.x - b.x) < 0.005 && Math.abs(a.y - b.y) < 0.005, t = vert ? 'เสา' : flat ? 'คาน' : 'ค้ำยัน', diag = flat && Math.abs(a.x - b.x) > 0.005 && Math.abs(a.y - b.y) > 0.005, L = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), sl = m.slabs[0] || {};
    const mem = `<h3>เพิ่ม${t}</h3><p class="hint">ยาว ${L.toFixed(2)} ม. · ${esc(anWhere([[a.x, a.y, a.z], [b.x, b.y, b.z]]))}</p><div class="al-form">${geSize(geSec(vert ? 'column' : 'beam'))}</div>${flat ? geAll() : ''}<div class="btn-row">${geBtn('add', 'เพิ่ม' + t, diag ? '' : 'primary')}</div>`;
    return (diag ? `<h3>เพิ่มพื้นสี่เหลี่ยม</h3><p class="hint">จุดที่เลือกเป็นมุมตรงข้ามของแผ่น ${Math.abs(a.x - b.x).toFixed(2)} × ${Math.abs(a.y - b.y).toFixed(2)} ม.</p><div class="al-form">${geIn('t', 'หนา (ม.)', sl.t)}${geKind(sl.kind)}${geIn('sdl', 'วัสดุปูและฝ้า (กก./ตร.ม.)')}${geIn('ll', 'น้ำหนักจร (กก./ตร.ม.)')}</div>${geAll()}<div class="btn-row">${geBtn('addslab', 'เพิ่มพื้น', 'primary')}</div><hr>` : '') + mem + warn;
  }
  if (GE.pick.size && rfPicked([...GE.pick])) return rfSideHtml([...GE.pick]);
  if (GE.pick.size) {
    const ids = [...GE.pick], X = ids.map(i => m.members.find(x => x.id === i)), x = X[0], secs = new Set(X.map(q => q.section)), s = secs.size === 1 ? m.sections.find(q => q.id === x.section) : null, L = ids.length === 1 ? anNow().R.r.frames[x.id].L : 0;
    return `<h3>${ids.length === 1 ? esc(AN_TYPE[x.type] || x.type) + ` <span class="pill">${esc(x.mark || x.id)}</span>` : `เลือก ${ids.length} ชิ้น`}</h3><p class="hint">${ids.length === 1 ? `${esc(x.id)} · ยาว ${L.toFixed(2)} ม. · ${esc(anInfo(x.id).where)}` : 'แตะชิ้นอื่นเพื่อเลือกเพิ่ม แตะซ้ำเพื่อเอาออก'}</p>
      ${ids.length === 1 ? `<div class="btn-row">${geBtn('floor', 'เลือกทั้งชั้นนี้')}${geBtn('stack', 'เลือกตำแหน่งนี้ทุกชั้น')}</div>` : ''}
      <div class="al-form">${geSize(s)}</div><div class="btn-row">${geBtn('size', 'เปลี่ยนขนาด', 'primary')}${geBtn('del', 'ลบ')}</div>
      ${ids.length === 1 && x.type !== 'column' ? `<div class="al-form">${geIn('at', `เพิ่มจุดที่ระยะจากปลายซ้าย/ล่าง (ม.)`)}</div><div class="btn-row">${geBtn('split', 'เพิ่มจุดบนชิ้นนี้')}</div><p class="hint">ใช้เป็นที่ต่อคานซอย</p>` : ''}${blSideHtml(ids)}${warn}`;
  }
  if (GE.slabs.size) {
    const ids = [...GE.slabs], X = ids.map(i => m.slabs.find(q => q.id === i)), eq = f => (X.every(q => f(q) === f(X[0])) ? f(X[0]) : ''), A = X.reduce((t, q) => { const b = GridEdit.boxOf(q); return t + (b[2] - b[0]) * (b[3] - b[1]); }, 0);
    return `<h3>พื้น ${ids.length} แผ่น</h3><p class="hint">${ids.length === 1 ? esc(ids[0]) + ' · ' : ''}รวม ${A.toFixed(2)} ตร.ม. · แตะแผ่นอื่นเพื่อเลือกเพิ่ม</p><div class="al-form">${geIn('t', 'หนา (ม.)', eq(q => q.t))}${geKind(eq(q => q.kind))}${geIn('sdl', 'วัสดุปูและฝ้า (กก./ตร.ม.)', eq(q => LoadEdit.slabLoad(m, q.id, 'super_dead')))}${geIn('ll', 'น้ำหนักจร (กก./ตร.ม.)', eq(q => LoadEdit.slabLoad(m, q.id, 'live')))}</div>
      <div class="btn-row">${geBtn('slab', 'บันทึกค่าพื้น', 'primary')}${ids.length > 1 ? geBtn('merge', 'รวมเป็นแผ่นเดียว') : ''}${geBtn('delslab', 'ลบ')}</div>${ids.length === 1 ? suSlabHtml(ids[0]) : ''}${warn}`;
  }
  return `<h3>แก้โครงสร้าง</h3><ul class="ge-how"><li><b>เพิ่มเสาหรือคาน:</b> แตะจุดสองจุด</li><li><b>เพิ่มพื้น:</b> แตะจุดมุมตรงข้ามสองจุดในชั้นเดียวกัน</li><li><b>เปลี่ยนขนาดหรือลบ:</b> แตะเสาหรือคาน เลือกหลายชิ้นได้</li><li><b>แก้พื้น:</b> เลือกชั้นก่อน แล้วแตะแผ่นพื้น</li><li><b>บันไดหรือช่องในพื้น:</b> เลือกชั้นที่บันไดขึ้นไปถึง แล้วแตะแผ่นพื้น</li><li><b>จุดรองรับ:</b> แตะจุดที่โคนเสา</li></ul>${suListHtml()}${warn}
    <details class="ge-new" ${GE.newOpen ? 'open' : ''}><summary>เพิ่มจุดนอกแนวกริด</summary><div class="al-form">${geIn('x', 'X (ม.)')}${geIn('y', 'Y (ม.)')}<label>ระดับ<select data-ge="lv">${geLv().map(l => `<option value="${esc(l.name)}" ${(GE.f.lv || GE.level) === l.name ? 'selected' : ''}>${esc(geTxt(l))}</option>`).join('')}</select></label></div><p class="hint">วัดจากแนวกริด 1 และ A</p><div class="btn-row">${geBtn('newpt', 'เพิ่มจุด')}</div></details>`;
}
function geSide() {
  const box = $('#an-side'); if (!box) return; box.innerHTML = geSideHtml(); box.classList.toggle('has', !!(GE.nodes.length || GE.pick.size || GE.slabs.size)); box.scrollTop = 0; const m = S.model, v = k => { const x = $(`#an-side [data-ge="${k}"]`); return x ? x.value.trim() : ''; }, ids = () => [...GE.pick], P = () => [...GE.slabs];
  $$('#an-side [data-ge]').forEach(x => x.oninput = () => { GE.f[x.dataset.ge] = x.value; }); const al = $$('#an-side .ge-all'); al.forEach(x => x.onchange = () => { GE.all = x.checked; al.forEach(y => { y.checked = GE.all; }); }); const nw = $('.ge-new'); if (nw) nw.ontoggle = () => { GE.newOpen = nw.open; };
  const sp = $('#ge-sup'); if (sp) sp.onchange = () => geEdit(q => GridEdit.setSupport(q, GE.nodes[0], sp.value), 'เปลี่ยนจุดรองรับแล้ว'); ftSideBind(GE.nodes[0]);
  const loads = (q, sl) => { const a = v('sdl'), b = v('ll'); for (const [t, k, n] of [[a, 'super_dead', 'วัสดุปูและฝ้า'], [b, 'live', 'น้ำหนักจร']]) { if (t === '') { if (GE.nodes.length) return `กรอก${n} ไม่มีให้ใส่ 0`; continue; } const x = alNum(t); if (!(x >= 0)) return `${n}: ใส่เป็นตัวเลขตั้งแต่ศูนย์ขึ้นไป`; LoadEdit.setSlab(q, sl, k, x, LoadGen.stdCombos); } return ''; };
  const act = {
    add: () => { const r = geEdit(q => GridEdit.addMember(q, GE.nodes[0], GE.nodes[1], alNum(v('b')), alNum(v('h')), { all: GE.all }), 'เพิ่มแล้ว'); if (r) { const b = GE.nodes[1]; geClear(); GE.nodes = [b]; if (r.base) toast('เพิ่มเสาพร้อมจุดรองรับที่โคนแล้ว'); } },
    addslab: () => { const r = geEdit(q => { const s = GridEdit.addSlab(q, GE.nodes[0], GE.nodes[1], { t: alNum(v('t')), kind: v('kind'), all: GE.all }); if (s.err) return s; const e = loads(q, s.ids); return e ? { err: e } : s; }, 'เพิ่มพื้นแล้ว'); if (r) { geClear(); GE.slabs = new Set(r.ids); } },
    size: () => { if (geEdit(q => GridEdit.setSize(q, ids(), alNum(v('b')), alNum(v('h'))), `เปลี่ยนขนาด ${GE.pick.size} ชิ้นแล้ว`)) GE.f = {}; },
    del: () => { const n = GE.pick.size, r = geEdit(q => GridEdit.remove(q, ids()), `ลบ ${n} ชิ้นแล้ว`); if (r) { geClear(); if (r.ends.length) uiTell(`ลบแล้ว แต่ปลายคาน ${r.ends.slice(0, 5).join(', ')} ไม่มีอะไรรองรับ จะคิดเป็นคานยื่น\nถ้าไม่ได้ตั้งใจ ให้กดเลิกทำ`); } },
    floor: () => { GE.pick = new Set(GridEdit.like(m, ids()[0], 'floor')); GE.f = {}; geShow(); geSide(); }, stack: () => { GE.pick = new Set(GridEdit.like(m, ids()[0], 'stack')); GE.f = {}; geShow(); geSide(); },
    split: () => { const id = ids()[0], x = m.members.find(q => q.id === id), N = [x.i, x.j].map(k => m.nodes.find(n => n.id === k)).sort((a, b) => a.x - b.x || a.y - b.y), L = Math.hypot(N[1].x - N[0].x, N[1].y - N[0].y, N[1].z - N[0].z), d = alNum(v('at')); if (!(d > 0.01 && d < L - 0.01)) return toast(`ระยะต้องอยู่ระหว่าง 0 ถึง ${L.toFixed(2)} ม.`); const c = k => N[0][k] + (N[1][k] - N[0][k]) * d / L, r = geEdit(q => GridEdit.addNode(q, c('x'), c('y'), c('z')), 'เพิ่มจุดแล้ว แตะจุดที่สองเพื่อเพิ่มคาน'); if (r) { geClear(); GE.nodes = [r.id]; } },
    newpt: () => { const l = geLv().find(q => q.name === v('lv')), r = geEdit(q => GridEdit.addNode(q, alNum(v('x')), alNum(v('y')), l.z), 'เพิ่มจุดแล้ว แตะจุดที่สองเพื่อเพิ่มชิ้น'); if (r) { geClear(); GE.nodes = [r.id]; } },
    dropnode: () => { if (geEdit(q => GridEdit.dropNode(q, GE.nodes[0]), 'ลบจุดแล้ว')) geClear(); },
    slab: () => { if (geEdit(q => { const t = v('t'), r = GridEdit.setSlab(q, P(), Object.assign({ kind: v('kind') }, t === '' ? {} : { t: alNum(t) })); if (r.err) return r; const e = loads(q, P()); return e ? { err: e } : r; }, 'บันทึกค่าพื้นแล้ว')) GE.f = {}; },
    merge: () => { const r = geEdit(q => GridEdit.mergeSlabs(q, P()), 'รวมพื้นแล้ว'); if (r) { geClear(); GE.slabs = new Set([r.id]); } }, delslab: () => { if (geEdit(q => GridEdit.removeSlabs(q, P()), `ลบพื้น ${GE.slabs.size} แผ่นแล้ว`)) geClear(); }
  };
  const ro = $('#rf-open'); if (ro) ro.onclick = rfOpen; blSideBind(ids()); suBind(P()[0]); $$('#an-side [data-gb]').forEach(b => b.onclick = () => { const [a, id] = b.dataset.gb.split('|'); if (a === 'col') { geClear(); GE.pick = new Set([id]); geShow(); geSide(); } else act[a](); });
}

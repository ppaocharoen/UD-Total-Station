/* UD Total Station — แท็บวิเคราะห์ โหมดแก้โครงสร้าง · บันไดหักกลับและช่องในพื้น ของแผ่นที่เลือก (แผงข้าง)
   กรอกขนาดแล้วเห็นผังทันที เส้นประ = คานที่จะเพิ่ม · ตัวคิด: lib/buildstair.js */
'use strict';
const SU = { open: false, tab: 'stair', slab: '', o: { far: '', side: 'lo', turn: '', W: '1.20', rise: '0.18', going: '0.25', gap: '0.10', D: '', t: '0.15', b: '', h: '', lb: '', lh: '', sdl: '', ll: '', all: false }, q: { w: '', l: '', x: '', y: '', b: '', h: '' } };
const suBt = () => S.boq.clash_bt || (S.model.meta || {}).building_type || 'public';
/** ชื่อกริดที่ตรงพิกัด c บนแกน k (0 = X) */
const suGrid = (k, c) => { const g = (S.model.grids || []).find(q => q.axis === 'XY'[k] && Math.abs(q.coord - c) < 0.01); return g ? 'GL ' + g.name : `${'XY'[k]} ${c.toFixed(2)}`; };
const suBox = id => { const s = S.model.slabs.find(q => q.id === id), b = GridEdit.boxOf(s); return { x0: b[0], y0: b[1], x1: b[2], y1: b[3], top: s.top }; };
/** พื้นชั้นบนที่ใส่บันไดหรือเปิดช่องได้ */
const suCan = id => { const s = S.model.slabs.find(q => q.id === id), z = S.model.levels.filter(l => l.name !== 'FOOT').map(l => l.z); return !!s && s.kind !== 'ground' && s.polygon.length === 4 && s.top > Math.min(...z) + 0.01; };
const suFars = id => { const b = suBox(id); return { y0: suGrid(1, b.y0), y1: suGrid(1, b.y1), x0: suGrid(0, b.x0), x1: suGrid(0, b.x1) }; };
function suSides(id) { const b = suBox(id), k = SU.o.far[0] === 'x' ? 1 : 0; return { lo: suGrid(k, k ? b.y0 : b.x0), hi: suGrid(k, k ? b.y1 : b.x1) }; }
const suClone = () => { const m = S.model; return Object.assign({}, m, JSON.parse(JSON.stringify({ nodes: m.nodes, sections: m.sections, members: m.members, supports: m.supports, slabs: m.slabs, stairs: m.stairs || [], walls: m.walls || [], openings: m.openings || [], loads: m.loads || {}, combos: m.combos || [] }))); };
const suStair = () => { const o = SU.o, n = k => (o[k] === '' ? NaN : alNum(o[k])), r = { far: o.far, side: o.side, turn: o.turn === '1', all: o.all }; for (const k of ['W', 'rise', 'going', 'gap', 't', 'b', 'h', 'lb', 'lh', 'sdl', 'll']) r[k] = n(k); if (o.D !== '') r.D = n('D'); return r; };
const suHole = id => { const q = SU.q, b = suBox(id), n = k => (q[k] === '' ? NaN : alNum(q[k])), x0 = b.x0 + n('x'), y0 = b.y0 + n('y'); return [{ x0, y0, x1: x0 + n('w'), y1: y0 + n('l') }, { b: n('b'), h: n('h') }]; };
/** ค่าเริ่มเมื่อเลือกแผ่นใหม่: ขนาดคานตามคานเดิม และด้านชานพักด้านแรกที่ลงได้ */
function suSync(id) {
  if (SU.slab === id && SU.src === S.model) return; SU.slab = id; SU.src = S.model; const s = geSec('beam'); for (const k of ['b', 'lb']) if (!SU.o[k]) SU.o[k] = String(s.b || 0.2); for (const k of ['h', 'lh']) if (!SU.o[k]) SU.o[k] = String(s.h || 0.4); if (!SU.q.b) SU.q.b = String(s.b || 0.2); if (!SU.q.h) SU.q.h = String(s.h || 0.4);
  const t = Object.assign(suStair(), { sdl: 0, ll: 0 }); SU.o.far = ['y0', 'y1', 'x0', 'x1'].find(far => !BuildStair.place(suClone(), id, Object.assign({}, t, { far })).err) || SU.o.far || 'y0';
}
/** ลองวางบนสำเนา · น้ำหนักที่ยังไม่กรอกไม่ทำให้ผังหาย */
function suTry(id) { const m = suClone(); if (SU.tab === 'hole') { const r = BuildStair.open(m, id, ...suHole(id)); return { m, r, err: r.err, cut: r.err ? null : m.slabs.find(s => s.cut && s.cut.parts.includes(r.parts[0])).cut }; } const o = suStair(), r = BuildStair.place(m, id, Object.assign({}, o, { sdl: Number.isFinite(o.sdl) ? o.sdl : 0, ll: Number.isFinite(o.ll) ? o.ll : 0 })), st = r.err ? null : m.stairs.find(s => s.id === r.ids[r.ids.length - 1]); return { m, r, err: r.err, st, cut: st && st.gen.cut }; }
const suLaw = (m, ids) => BmClash.check(m, { buildingType: suBt() }).filter(x => ['A5', 'B4', 'B7'].includes(x.code) && x.ids.some(i => ids.includes(i)));
/** ผังของแผ่นเดิม ช่อง คาน และบันได (y ขึ้น) */
function suSvg(m, c, st, isNew) {
  const P = c.slab.polygon, x0 = P[0][0], y0 = P[0][1], x1 = P[2][0], y1 = P[2][1], W = x1 - x0, H = y1 - y0, u = Math.max(W, H) / 19, f = v => +v.toFixed(3), X = v => f(v - x0), Y = v => f(y1 - v), h = c.hole, tx = (x, y, t, k) => `<text class="${k || ''}" x="${f(x)}" y="${f(y)}" font-size="${f(u)}">${esc(t)}</text>`, box = (a, b, d, e, k) => `<rect class="${k}" x="${X(a)}" y="${Y(e)}" width="${f(d - a)}" height="${f(e - b)}"/>`, ln = (a, b, k) => `<line class="${k}" x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}"/>`;
  const N = new Map(m.nodes.map(n => [n.id, n])), M = new Map(m.members.map(q => [q.id, q])), B = [...c.beams, ...(st ? st.gen.beams : [])].map(i => M.get(i)).filter(Boolean).map(q => ln([N.get(q.i).x, N.get(q.i).y], [N.get(q.j).x, N.get(q.j).y], 'b' + (isNew ? ' new' : ''))).join('');
  let S1 = '', cap = `ช่อง ${(h.hi[0] - h.lo[0]).toFixed(2)} × ${(h.hi[1] - h.lo[1]).toFixed(2)} ม. (แกนถึงแกนคาน)`;
  if (st) {
    const V = { '+X': [1, 0], '-X': [-1, 0], '+Y': [0, 1], '-Y': [0, -1] }, L = st.landings[0].rect, mid = st.flights.map(q => { const d = V[q.dir], v = [-d[1], d[0]], at = (a, w) => [q.start[0] + d[0] * a + v[0] * w, q.start[1] + d[1] * a + v[1] * w], l = q.risers * q.going; for (let i = 0; i <= q.risers; i++) S1 += ln(at(i * q.going, 0), at(i * q.going, q.width), 's'); S1 += ln(at(0, 0), at(l, 0), 's') + ln(at(0, q.width), at(l, q.width), 's'); return [at(0, q.width / 2), at(l, q.width / 2)]; });
    const k = 'XY'.indexOf(st.flights[0].dir[1]), c0 = (L[k] + L[k + 2]) / 2, turn = p => (k ? [p[0], c0] : [c0, p[1]]), [a, b] = mid, e = b[1], d = V[st.flights[1].dir], s = u * 0.7, pts = [a[0], turn(a[1]), turn(b[0]), e], tip = [[e[0], e[1]], [e[0] - d[0] * s - d[1] * s / 2, e[1] - d[1] * s - d[0] * s / 2], [e[0] - d[0] * s + d[1] * s / 2, e[1] - d[1] * s + d[0] * s / 2]];
    S1 = box(L[0], L[1], L[2], L[3], 'l') + S1 + `<polyline class="a" points="${pts.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}"/><polygon class="ah" points="${tip.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}"/>` + tx(X((L[0] + L[2]) / 2), Y((L[1] + L[3]) / 2) + u * (k ? 1.3 : 0.35), 'ชานพัก');
    const q = st.flights[0]; cap = `${q.risers * 2} ขั้น ลูกตั้ง ${(st.gen.R * 100).toFixed(1)} ซม. ลูกนอน ${(q.going * 100).toFixed(1)} ซม. · กว้าง ${q.width.toFixed(2)} ม. · ชานพักลึก ${st.gen.run.D.toFixed(2)} ม. ที่ +${st.landings[0].top.toFixed(2)} · ${cap}`;
  }
  const cs = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => `<rect class="c" x="${f(X(x) - u * .5)}" y="${f(Y(y) - u * .5)}" width="${f(u)}" height="${f(u)}"/>`).join(''), dy = H + u * 1.3, dims = (a, b, lo, hi, vert) => [...new Set([a, lo, hi, b].map(f))].slice(1).map((v, i, A) => [i ? A[i - 1] : f(a), v]).filter(([p, q]) => q - p > 0.01).map(([p, q]) => (vert ? tx(W + u * 1.9, Y((p + q) / 2) + u * .35, (q - p).toFixed(2), 'n') : tx(X((p + q) / 2), dy + u * .4, (q - p).toFixed(2), 'n'))).join('');
  return `<figure class="wu-fig su-fig"><svg viewBox="${f(-u * 3.6)} ${f(-u * 2)} ${f(W + u * 7.2)} ${f(H + u * 5.4)}" role="img" aria-label="ผังแผ่นพื้น ${esc(c.slab.id)} ${st ? 'พร้อมบันได' : 'พร้อมช่องเปิด'}"><rect class="w" x="0" y="0" width="${f(W)}" height="${f(H)}"/>${box(h.lo[0], h.lo[1], h.hi[0], h.hi[1], 'h')}${B}${S1}${cs}${dims(x0, x1, h.lo[0], h.hi[0])}${dims(y0, y1, h.lo[1], h.hi[1], true)}${tx(0, H + u * 3, suGrid(0, x0))}${tx(W, H + u * 3, suGrid(0, x1))}${tx(-u * 2, H + u * .35, suGrid(1, y0))}${tx(-u * 2, u * .35, suGrid(1, y1))}</svg><figcaption>${esc(cap)}</figcaption></figure>`;
}
function suLawHtml(w, ok) { return w.length ? `<div class="gm-err"><span class="pill warn">ไม่ผ่านเกณฑ์</span><ul>${w.map(x => `<li>${esc(x.title)} · ${esc(x.detail)}</li>`).join('')}</ul></div>` : `<p><span class="pill ok">ผ่าน</span> ${ok}</p>`; }
const SU_LAW = 'ลูกตั้ง ลูกนอน ความกว้าง และช่วงสูงตามกฎกระทรวง 55 และไม่ชนคานหรือเสา';
/** ความหนาท้องบันไดพอไหม ตามเกณฑ์ในหน้าออกแบบ (ยังไม่กรอกน้ำหนัก = ยังไม่ตรวจ) */
function suThk(m, st) {
  const o = suStair(); if (!(o.sdl >= 0 && o.ll >= 0)) return '<p class="hint">กรอกวัสดุปูและน้ำหนักจรแล้วจะตรวจความหนาท้องบันไดให้</p>';
  const c = Object.assign(DSG_DEF().crit, (S.boq.dsg || {}).crit || {}), mt = m.materials.find(y => y.kind === 'concrete') || {}, C = RcWsd.criteria({ fcp: RcWsd.fcCyl(mt), F: +c.F, mode: +c.mode, fy: +c.slabFy, fyv: +c.fyv }), f = st.flights[0], run = t => RcWsd.slabDesign('stair', { L: f.span, t, b: f.going, h: st.gen.R, cov: +c.slabCov, unitW: +mt.unit_weight || 2400, SDL: o.sdl, LL: o.ll }, C, (c.slabDias || []).map(Number));
  if (run(o.t).ok) return '<p><span class="pill ok">ผ่าน</span> ความหนาท้องบันไดพอตามเกณฑ์ในหน้าออกแบบ</p>'; let t = Math.ceil(o.t * 100 + 1) / 100; while (t < 0.5 && !run(t).ok) t = Math.round(t * 100 + 1) / 100;
  return `<p class="wu-err"><span class="pill warn">บางเกินไป</span> ท้องบันไดหนา ${o.t.toFixed(2)} ม. ไม่พอสำหรับช่วง ${f.span.toFixed(2)} ม.${t < 0.5 ? ` ลองหนา ${t.toFixed(2)} ม.` : ''}</p>`;
}
/** ส่วนที่เปลี่ยนตามค่าที่กำลังกรอก */
function suPic(id) {
  if (SU.tab === 'hole' && ['w', 'l', 'x', 'y'].some(k => SU.q[k] === '')) return '<p class="hint">กรอกขนาดและระยะครบแล้วจะเห็นผัง</p>'; const t = suTry(id); if (t.err) return `<p class="wu-err" role="status"><span class="pill warn">วางไม่ได้</span> ${esc(t.err)}</p>`;
  return suSvg(t.m, t.cut, t.st, true) + `<p class="hint">เส้นประคือคานที่จะเพิ่มให้${t.r.ids && t.r.ids.length > 1 ? ` · บันได ${t.r.ids.length} ชั้น ผังนี้คือชั้นบนสุด` : ''}${t.r.ground ? ' · ตีนบันไดอยู่บนดิน ต้องมีฐานรับตีนบันไดแยก' : ''}</p>` + (t.st ? suLawHtml(suLaw(t.m, t.r.ids), SU_LAW) + suThk(t.m, t.st) : '');
}
function suSlabHtml(id) {
  const m = S.model, T = BuildStair.stairOf(m, id), C = BuildStair.cutOf(m, id);
  if (T.length) return `<div class="su-box"><h3>บันไดที่ติดแผ่นนี้</h3>${T.map(s => suSvg(m, s.gen.cut, s, false) + suLawHtml(suLaw(m, [s.id]), SU_LAW)).join('')}<p class="hint">ลบบันไดแล้วพื้นกลับเป็นแผ่นเดิม ถ้าต้องการเปลี่ยนขนาด ให้ลบแล้ววางใหม่ ค่าที่กรอกไว้ยังอยู่</p><div class="btn-row"><button class="btn small" data-sudel="${esc(T[0].id)}">ลบบันได${m.stairs.filter(s => s.gen && s.gen.group === T[0].gen.group).length > 1 ? 'ทุกชั้น' : ''}</button></div></div>`;
  if (C) return `<div class="su-box"><h3>ช่องในพื้น</h3>${suSvg(m, C.cut, null, false)}<div class="btn-row"><button class="btn small" id="su-close">ปิดช่อง</button></div></div>`;
  if (!suCan(id)) return ''; if (!SU.open) return '<details class="su-box"><summary>บันไดและช่องในพื้น</summary></details>'; suSync(id);
  const st = SU.tab === 'stair', o = st ? SU.o : SU.q, i = (k, t, ph) => `<label>${t}<input inputmode="decimal" data-su="${k}" value="${esc(o[k])}" ${ph ? `placeholder="${ph}"` : ''}></label>`, sel = (k, t, L) => `<label>${t}<select data-su="${k}">${alOpt(L, String(o[k]))}</select></label>`, b = suBox(id), up = m.levels.filter(l => l.name !== 'FOOT' && l.z < b.top - 0.01).length;
  const F = st ? `${sel('far', 'ชานพักอยู่ด้าน', suFars(id))}${sel('side', 'ชิดแนว', suSides(id))}${sel('turn', 'ช่วงแรกอยู่', { '': 'ชิดแนวนั้น', 1: 'ด้านใน' })}${i('W', 'กว้างต่อช่วง (ม.)')}${i('rise', 'ลูกตั้งไม่เกิน (ม.)')}${i('going', 'ลูกนอน (ม.)')}${i('D', 'ชานพักลึก (ม.)', 'ว่าง = เท่าความกว้าง')}${i('gap', 'ห่างระหว่างช่วง (ม.)')}${i('t', 'หนาท้องบันได (ม.)')}${i('b', 'คานขอบช่อง กว้าง (ม.)')}${i('h', 'คานขอบช่อง ลึก (ม.)')}${i('lb', 'คานชานพัก กว้าง (ม.)')}${i('lh', 'คานชานพัก ลึก (ม.)')}${i('sdl', 'วัสดุปูบันได (กก./ตร.ม.)', 'ไม่มีใส่ 0')}${i('ll', 'น้ำหนักจรบันได (กก./ตร.ม.)', 'ต้องกรอก')}<label>เกณฑ์กฎกระทรวง 55<select id="su-bt">${alOpt({ residential: 'อยู่อาศัย ข้อ 23', public: 'อาคารอื่น ข้อ 24' }, suBt())}</select></label>`
    : `${i('w', `กว้างตาม X (ม.)`)}${i('l', 'ยาวตาม Y (ม.)')}${i('x', `ห่างจาก ${suGrid(0, b.x0)} (ม.)`, 'ชิด = 0')}${i('y', `ห่างจาก ${suGrid(1, b.y0)} (ม.)`, 'ชิด = 0')}${i('b', 'คานขอบช่อง กว้าง (ม.)')}${i('h', 'คานขอบช่อง ลึก (ม.)')}`;
  return `<details class="su-box" open><summary>บันไดและช่องในพื้น</summary><div class="seg su-tab">${[['stair', 'บันไดหักกลับ'], ['hole', 'ช่องอย่างเดียว']].map(([k, t]) => `<button class="btn small ${SU.tab === k ? 'on' : ''}" data-sut="${k}" aria-pressed="${SU.tab === k}">${t}</button>`).join('')}</div>
    <div id="su-pic">${suPic(id)}</div><div class="al-form">${F}</div>${st && up > 1 ? `<label class="ck"><input type="checkbox" id="su-all" ${SU.o.all ? 'checked' : ''}> ทำทุกชั้นตั้งแต่ชั้นล่างถึงพื้นนี้</label>` : ''}${st ? '' : '<p class="hint">ขนาดช่องวัดแกนถึงแกนคานขอบช่อง</p>'}<div class="btn-row"><button class="btn small primary" id="su-put">${st ? 'วางบันได' : 'เปิดช่อง'}</button></div></details>`;
}
/** รายการบันไดทั้งอาคาร (ตอนยังไม่ได้เลือกอะไร) */
function suListHtml() { const T = (S.model.stairs || []).filter(s => s.gen); return T.length ? `<h3>บันได</h3><ul class="al-list su-list">${T.map(s => `<li><span><b>${esc(s.mark)}</b> +${s.gen.run.z[0].toFixed(2)} ถึง +${s.gen.run.z[2].toFixed(2)}</span>${T.find(q => q.gen.group === s.gen.group) === s ? `<button class="btn small" data-sudel="${esc(s.id)}">ลบ${T.filter(q => q.gen.group === s.gen.group).length > 1 ? 'ทุกชั้น' : ''}</button>` : ''}</li>`).join('')}</ul>` : ''; }
function suBind(id) {
  const box = $('#an-side'), redraw = () => { const y = box.scrollTop; geSide(); box.scrollTop = y; }, done = keep => { geClear(); if (keep && S.model.slabs.some(s => s.id === keep)) GE.slabs = new Set([keep]); };
  const d = $('details.su-box'); if (d) d.querySelector('summary').onclick = e => { e.preventDefault(); SU.open = !SU.open; redraw(); };
  $$('#an-side [data-sudel]').forEach(b => { b.onclick = () => { const r = geEdit(m => BuildStair.remove(m, b.dataset.sudel), 'ลบบันไดแล้ว'); if (r) { done(''); if (r.kept) uiTell('ลบบันไดแล้ว แต่พื้นรอบช่องถูกแก้ไปก่อนหน้านี้ จึงเหลือช่องไว้\nให้เพิ่มพื้นเอง หรือกดเลิกทำ'); } }; });
  const c = $('#su-close'); if (c) c.onclick = () => { const k = BuildStair.cutOf(S.model, id).cut.slab.id; if (geEdit(m => BuildStair.close(m, id), 'ปิดช่องแล้ว')) done(k); };
  if (!$('#su-put')) return; const o = SU.tab === 'stair' ? SU.o : SU.q; let wait = 0; const pic = () => { clearTimeout(wait); wait = setTimeout(() => { if ($('#su-pic')) $('#su-pic').innerHTML = suPic(id); }, 120); };
  $$('#an-side [data-su]').forEach(q => { const k = q.dataset.su; if (q.tagName === 'SELECT') q.onchange = () => { o[k] = q.value; setTimeout(redraw, 0); }; else q.oninput = () => { o[k] = q.value.trim(); pic(); }; });
  $$('#an-side [data-sut]').forEach(b => { b.onclick = () => { SU.tab = b.dataset.sut; redraw(); }; }); const a = $('#su-all'); if (a) a.onchange = () => { SU.o.all = a.checked; pic(); }; const l = $('#su-bt'); l && (l.onchange = () => { S.boq.clash_bt = l.value; autosave(); pic(); });
  $('#su-put').onclick = () => {
    if (SU.tab === 'hole') { const r = geEdit(m => BuildStair.open(m, id, ...suHole(id)), 'เปิดช่องในพื้นแล้ว'); if (r) done(r.parts[0]); return; }
    const r = geEdit(m => BuildStair.place(m, id, suStair()), 'วางบันไดแล้ว'); if (!r) return; const s = S.model.stairs.find(q => q.id === r.ids[r.ids.length - 1]); done(s.gen.cut.parts[0]); if (r.ground) uiTell('วางบันไดแล้ว ชั้นล่างไม่มีคานรับ ตีนบันไดจึงวางบนดิน\nน้ำหนักที่ตีนบันไดไม่ได้ลงโครงสร้าง ต้องออกแบบฐานรับตีนบันไดแยก');
  };
}

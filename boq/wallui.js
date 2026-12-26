/* UD Total Station — แท็บวิเคราะห์ · ผนัง ประตู หน้าต่าง บนคานที่เลือก (แผงข้าง) และแบบประตูหน้าต่างของอาคาร
   กรอกขนาดกับระยะแล้วเห็นรูปด้านทันที เส้นประ = ช่องที่กำลังจะวาง · ตัวคิด: lib/buildwall.js */
'use strict';
const WU_KIND = { door: 'ประตู', window: 'หน้าต่าง', opening: 'ช่องโล่ง' };
const WU = { key: '', on: false, o: { type: '', kind: 'door', style: '', w: '', h: '', sill: '', desc: '', n: '1', left: '' } };
const wuStyles = k => { const S0 = BuildWall.STYLE; return k === 'door' ? { swing: S0.swing, swing2: S0.swing2, slide: S0.slide } : { slide: S0.slide, swing: S0.swing, swing2: S0.swing2, glass: S0.glass }; };
const wuName = (id, t) => `${id} ${t.desc} ${t.w.toFixed(2)} × ${t.h.toFixed(2)} ม.${t.sill ? ` ขอบล่าง ${t.sill.toFixed(2)}` : ''}`;
const blBeams = ids => { const M = new Map(S.model.members.map(x => [x.id, x])); return ids.filter(i => ['beam', 'tie_beam'].includes((M.get(i) || {}).type)); };
/** ค่าที่กรอก → [แบบ, การวาง] สำหรับ BuildWall.place */
function wuSpec() {
  const o = WU.o, T = (S.model.opening_types || {})[o.type], at = { n: o.n === '' ? 1 : alNum(o.n) }; if (o.left !== '') at.left = alNum(o.left);
  return [T ? { type: o.type } : { kind: o.kind, style: o.style, w: alNum(o.w), h: alNum(o.h), sill: o.kind === 'door' || o.sill === '' ? undefined : alNum(o.sill), desc: o.desc }, at];
}
/** กรอกครบพอจะลองวางให้ดูหรือยัง (เพิ่งวางหรือเพิ่งเลือกผนัง ยังไม่ลอง) */
const wuReady = () => { const o = WU.o; return WU.on && (!!(S.model.opening_types || {})[o.type] || (o.w !== '' && o.h !== '' && (o.kind === 'opening' || !!o.style))); };
/** ลองวางบนสำเนา → { m, err, ids: ช่องใหม่ } โมเดลจริงไม่เปลี่ยน */
function wuTry(ids) {
  const s = S.model, m = Object.assign({}, s, { openings: (s.openings || []).slice(), opening_types: Object.assign({}, s.opening_types), loads: Object.assign({}, s.loads, { patterns: ((s.loads || {}).patterns || []).slice() }), combos: (s.combos || []).slice() }), was = new Set(m.openings.map(o => o.id)), r = BuildWall.place(m, ids, ...wuSpec());
  return { m, err: r.err, now: new Set((m.openings || []).filter(o => !was.has(o.id)).map(o => o.id)) };
}
/** ชื่อแนวกริดใกล้ปลายผนัง */
function wuEnds(w) {
  const k = Math.abs(w.path[0][0] - w.path[1][0]) > 0.005 ? 0 : 1, G = (S.model.grids || []).filter(g => g.axis === 'XY'[k]), f = v => (G.length ? G.reduce((a, b) => (Math.abs(b.coord - v) < Math.abs(a.coord - v) ? b : a)).name : ''); return [f(w.path[0][k]), f(w.path[1][k])];
}
/** รูปด้านของผนังหนึ่งผืน */
function wuSvg(m, w, now) {
  const a = BuildWall.area(m, w), L = a.L, H = a.H, O = BuildWall.opsOf(m, w.id).map(o => Object.assign({ t: m.opening_types[o.type] }, o)).sort((p, q) => p.at - q.at), u = Math.max(L, H * 1.4) / 20, f = v => +v.toFixed(3), y = z => f(H - z), [g0, g1] = wuEnds(w), tx = (x, yy, t, k) => `<text class="${k || ''}" x="${f(x)}" y="${f(yy)}" font-size="${f(u)}">${esc(t)}</text>`;
  const box = o => { const x = o.at - o.t.w / 2, z = o.t.sill || 0, st = (o.t.look || {}).style, X = f(x), Y = y(z + o.t.h), wd = o.t.w, h = o.t.h, ln = (x1, z1, x2, z2) => `<line class="s" x1="${f(x + x1)}" y1="${y(z + z1)}" x2="${f(x + x2)}" y2="${y(z + z2)}"/>`; return `<g class="${now && now.has(o.id) ? 'new' : ''}"><rect class="o" x="${X}" y="${Y}" width="${wd}" height="${h}"/>${st === 'swing' ? ln(0, h, wd, h / 2) + ln(0, 0, wd, h / 2) : st === 'swing2' ? ln(0, h, wd / 2, h / 2) + ln(0, 0, wd / 2, h / 2) + ln(wd, h, wd / 2, h / 2) + ln(wd, 0, wd / 2, h / 2) + ln(wd / 2, 0, wd / 2, h) : st === 'slide' ? ln(wd / 2, 0, wd / 2, h) : ''}${tx(o.at, y(z + h / 2) + u * .35, o.type)}</g>`; };
  const cut = [...new Set([0, L, ...O.flatMap(o => [o.at - o.t.w / 2, o.at + o.t.w / 2])].map(f))].sort((p, q) => p - q), dim = cut.slice(1).map((v, i) => [cut[i], v]).filter(([p, q]) => q - p > 0.004), dy = f(H + u * 1.6);
  return `<figure class="wu-fig"><svg viewBox="${f(-u * 2.6)} ${f(-u * 1.2)} ${f(L + u * 5.2)} ${f(H + u * 5.2)}" role="img" aria-label="รูปด้านผนังบนคาน ${esc(w.on_member)} ช่องเปิด ${O.length} ช่อง"><rect class="c" x="${f(-u * 1.2)}" y="0" width="${f(u * 1.2)}" height="${f(H)}"/><rect class="c" x="${f(L)}" y="0" width="${f(u * 1.2)}" height="${f(H)}"/><rect class="w" x="0" y="0" width="${f(L)}" height="${f(H)}"/>${O.map(box).join('')}<line class="d" x1="0" y1="${dy}" x2="${f(L)}" y2="${dy}"/>${cut.map(v => `<line class="d" x1="${v}" y1="${f(dy - u * .4)}" x2="${v}" y2="${f(dy + u * .4)}"/>`).join('')}${dim.map(([p, q], i) => tx((p + q) / 2, dy + u * (q - p < u * 2.2 && i % 2 ? 2.4 : 1.3), (q - p).toFixed(2), 'n')).join('')}${tx(-u * 1.7, H + u * 3.6, g0)}${tx(L + u * 1.7, H + u * 3.6, g1)}</svg><figcaption>ช่วงโล่งยาว ${L.toFixed(2)} สูง ${H.toFixed(2)} ม. · ซ้าย GL ${esc(g0)} ขวา GL ${esc(g1)}</figcaption></figure>`;
}
/** ส่วนที่เปลี่ยนตามค่าที่กำลังกรอก: รูปด้านและเหตุที่ยังวางไม่ได้ */
function wuPic(ids) {
  const w = BuildWall.of(S.model, ids[0]); if (!w) return ''; const t = wuReady() ? wuTry(ids) : null;
  return wuSvg(t && !t.err ? t.m : S.model, w, t && t.now) + (t && t.err ? `<p class="wu-err" role="status"><span class="pill warn">วางไม่ได้</span> ${esc(t.err)}</p>` : t ? '<p class="hint">เส้นประคือช่องที่กำลังจะวาง</p>' : '') + (ids.length > 1 ? `<p class="hint">รูปนี้คือผนังบนคาน ${esc(ids[0])} จาก ${ids.length} ผืนที่เลือก</p>` : '');
}
function wuOpenHtml(ids) {
  const m = S.model, T = m.opening_types || {}, o = WU.o, cur = T[o.type], i = (k, t, ph) => `<label>${t}<input ${k === 'desc' ? '' : 'inputmode="decimal"'} data-wu="${k}" value="${esc(o[k])}" ${ph ? `placeholder="${ph}"` : ''}></label>`, list = ids.length === 1 ? BuildWall.opsOf(m, 'W-' + ids[0]).slice().sort((a, b) => a.at - b.at) : [], n = ids.reduce((s, b) => s + BuildWall.opsOf(m, 'W-' + b).length, 0);
  return `<div class="wu-open"><h3>ประตู หน้าต่าง</h3><div id="wu-pic">${wuPic(ids)}</div>
    ${list.length ? `<ul class="al-list">${list.map(q => { const t = T[q.type]; return `<li><span><b>${esc(q.type)}</b> ${esc(t.desc)} ${t.w.toFixed(2)} × ${t.h.toFixed(2)}</span><label class="wu-l">ห่างซ้าย<input inputmode="decimal" data-wum="${esc(q.id)}" value="${+(q.at - t.w / 2).toFixed(3)}" aria-label="ระยะจากขอบซ้ายของ ${esc(q.type)} (ม.)"></label><button class="btn small" data-wux="${esc(q.id)}" aria-label="ลบ ${esc(q.type)}">ลบ</button></li>`; }).join('')}</ul>` : n ? `<p class="hint">มีช่องเปิดแล้ว ${n} ช่องบนผนังที่เลือก</p>` : ''}
    <div class="al-form"><label>แบบ<select data-wu="type">${alOpt(Object.assign({ '': 'แบบใหม่' }, Object.fromEntries(Object.entries(T).map(([k, t]) => [k, wuName(k, t)]))), cur ? o.type : '')}</select></label>
      ${cur ? '' : `<label>ชนิด<select data-wu="kind">${alOpt(WU_KIND, o.kind)}</select></label>${o.kind === 'opening' ? '' : `<label>แบบบาน<select data-wu="style">${alOpt(Object.assign({ '': 'เลือก' }, wuStyles(o.kind)), o.style)}</select></label>`}${i('w', 'กว้าง (ม.)')}${i('h', 'สูง (ม.)')}${o.kind === 'door' ? '' : i('sill', 'ขอบล่างสูงจากหลังคาน (ม.)', '0')}${i('desc', 'รายละเอียด', 'ไม่บังคับ')}`}
      ${i('n', 'จำนวนต่อผนัง')}${i('left', 'ห่างขอบซ้ายผนัง (ม.)', 'ว่าง = เว้นเท่ากัน')}</div>
    <div class="btn-row"><button class="btn small primary" id="wu-put">วางช่อง${ids.length > 1 ? `บนผนัง ${ids.length} ผืน` : ''}</button>${ids.length > 1 && n ? '<button class="btn small" id="wu-clear">ลบช่องเปิดทั้งหมด</button>' : ''}</div></div>`;
}
/** เลือกคานชุดใหม่: เริ่มจากค่าของผนังที่มีอยู่ */
function wuSync(ids) {
  const k = ids.join('|'); if (WU.key === k) return; WU.key = k; WU.on = false; const w = BuildWall.of(S.model, ids[0]); if (!w) return;
  Object.assign(BL.f, { kind: w.gen.key, w: blOwn(w.gen.key) ? String(w.gen.w) : '', t: String(w.t), fin: BuildWall.finOf(w), h: w.gen.auto ? '' : String(+(w.top - w.bottom).toFixed(3)) });
}
function blSideHtml(ids) {
  if (!geCan() || !ids.length || blBeams(ids).length !== ids.length) return ''; if (!AL.data) alData(); wuSync(ids);
  const m = S.model, W = ids.map(i => BuildWall.of(m, i)), n = W.filter(Boolean).length, old = ids.filter(i => BuildLoad.wallOf(m, i)).length, one = ids.length === 1 ? W[0] : null, h = ids.length === 1 ? BuildLoad.clearH(m, ids[0]) : null, a = one && BuildWall.area(m, one), full = n === ids.length;
  const form = `<div class="al-form">${blFields(BL.f, ids.length === 1 ? (h === null ? 'กรอกเอง' : h.toFixed(2)) : 'ถึงท้องคาน')}</div><div class="btn-row"><button class="btn small ${full ? '' : 'primary'}" id="bl-side-put">${full ? 'เปลี่ยนผนัง' : 'ใส่ผนัง'}</button>${n || old ? '<button class="btn small" id="bl-side-off">เอาผนังออก</button>' : ''}</div>`;
  return `<div class="al-side bl-side"><h3>ผนังบนคาน${ids.length > 1 ? ` ${ids.length} ตัว` : 'นี้'}</h3>${one ? `<p>${esc(one.gen.name)} หนา ${+one.t} ม. ${esc(BL_FIN[BuildWall.finOf(one)])} · สุทธิ ${a.net.toFixed(2)} ตร.ม. หนัก ${an0(a.net * one.gen.w)} กก.</p>` : n ? `<p class="hint">มีผนังแล้ว ${n} ตัว</p>` : ''}${old ? `<p><span class="pill warn">มีแต่น้ำหนัก</span> ผนังจากรุ่นก่อน ${old} ตัว ใส่ใหม่ทับเพื่อให้มีใน 3D และ BOQ</p>` : ''}
    ${full ? `${wuOpenHtml(ids)}<details class="wu-wall"><summary>เปลี่ยนชนิดหรือเอาผนังออก</summary>${form}</details>` : form}</div>`;
}
function blSideBind(ids) {
  if (!$('#bl-side-put')) return; const redraw = () => { const d = $('.wu-wall'), open = d && d.open, y = $('#an-side').scrollTop; if (GE.on) geSide(); else anSide(); const e = $('.wu-wall'); if (e && open) e.open = true; $('#an-side').scrollTop = y; };
  blBind('#an-side', redraw);
  $('#bl-side-put').onclick = () => { const o = blWall(BL.f); if (o.err) return toast(o.err); alEdit(m => BuildWall.put(m, ids, o).err, `ใส่ผนังบนคาน ${ids.length} ตัวแล้ว`); };
  const x = $('#bl-side-off'); if (x) x.onclick = () => alEdit(m => { BuildWall.off(m, ids); }, 'เอาผนังออกแล้ว');
  if (!$('#wu-put')) return; const pic = () => { $('#wu-pic').innerHTML = wuPic(ids); };
  $$('#an-side [data-wu]').forEach(q => { const k = q.dataset.wu; if (q.tagName === 'SELECT') q.onchange = () => { WU.on = true; WU.o[k] = q.value; if (k === 'kind') WU.o.style = ''; setTimeout(redraw, 0); }; else q.oninput = () => { WU.on = true; WU.o[k] = q.value.trim(); pic(); }; });
  $('#wu-put').onclick = () => { let r; if (alEdit(m => (r = BuildWall.place(m, ids, ...wuSpec())).err, `วางช่องเปิดบนผนัง ${ids.length} ผืนแล้ว`)) WU.on = false, WU.o = Object.assign({}, WU.o, { type: r.type, left: '', n: '1' }); };
  const c = $('#wu-clear'); if (c) c.onclick = () => alEdit(m => { BuildWall.remove(m, ids.flatMap(b => BuildWall.opsOf(m, 'W-' + b).map(o => o.id))); }, 'ลบช่องเปิดแล้ว');
  $$('#an-side [data-wum]').forEach(q => { q.onchange = () => alEdit(m => BuildWall.move(m, q.dataset.wum, alNum(q.value)).err, 'ย้ายช่องแล้ว'); }); $$('#an-side [data-wux]').forEach(q => { q.onclick = () => alEdit(m => { BuildWall.remove(m, [q.dataset.wux]); }, 'ลบช่องเปิดแล้ว'); });
}

// ------------------------------------------------------------------ แบบประตูหน้าต่างทั้งอาคาร (ในแผง "ผนังและลม")
function wuTypesHtml() {
  const m = S.model, T = Object.entries(m.opening_types || {}); if (!T.length) return ''; const n = id => (m.openings || []).filter(o => o.type === id).length, i = (id, k, v, t) => `<input inputmode="decimal" data-wut="${esc(id)}|${k}" value="${v}" aria-label="${t}ของ ${esc(id)} (ม.)">`;
  return `<h4>ประตู หน้าต่าง</h4><p class="hint">แก้ขนาดที่นี่ เปลี่ยนทุกช่องที่ใช้แบบเดียวกัน</p>${alTbl(['แบบ', 'กว้าง (ม.)', 'สูง (ม.)', 'ขอบล่าง (ม.)', 'จำนวน'], T.map(([id, t]) => `<tr><td><b>${esc(id)}</b><div class="hint">${esc(t.desc)}</div></td><td>${i(id, 'w', t.w, 'ความกว้าง')}</td><td>${i(id, 'h', t.h, 'ความสูง')}</td><td>${t.kind === 'door' ? '' : i(id, 'sill', t.sill || 0, 'ขอบล่าง')}</td><td class="r">${an0(n(id))}</td></tr>`))}`;
}
function wuTypesBind() { $$('.an-set [data-wut]').forEach(x => { x.onchange = () => { const [id, k] = x.dataset.wut.split('|'); alEdit(m => BuildWall.resize(m, id, { [k]: alNum(x.value) }).err, `เปลี่ยนขนาด ${id} แล้ว`); }; }); }

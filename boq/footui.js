/* UD Total Station — แท็บวิเคราะห์ · หัวข้อ "ฐานราก" ของอาคารที่สร้างในเว็บ: หาขนาดฐานแผ่หรือฐานเสาเข็มจากแรงลงฐานทุกชุดตัวคูณน้ำหนักบรรทุก
   ตัวคิด: lib/footsize.js · เกณฑ์ (กำลังดิน ระยะหุ้ม ขนาดเหล็ก) ใช้ชุดเดียวกับหน้าออกแบบ · กำลังดินและกำลังเข็มผู้ใช้ต้องกรอกเอง */
'use strict';
const FT = { src: null, f: null, rep: '' };
const ftCrit = () => (S.boq.dsg && S.boq.dsg.crit) || DSG_DEF().crit;   // แค่เปิดดูต้องไม่เพิ่มค่าลงงาน
const ftFeet = () => (S.model.supports || []).filter(FootSize.isFoot);
const FT_WHERE = s => { const n = S.model.nodes.find(q => q.id === s.node); return anWhere([[n.x, n.y, n.z]]); };
/** ค่าที่กรอก: อ่านกลับจากฐานที่มีอยู่แล้ว */
function ftF() {
  if (FT.f && FT.src === S.model) return FT.f; const p = ftFeet().find(s => s.kind === 'pile_cap'), q = p && p.piles, pl = q && PileCap.PILES.find(x => x.name === q.type); FT.src = S.model; FT.rep = '';
  return (FT.f = { kind: p ? 'pile' : 'spread', qa: ftCrit().qa || '', minB: '1.00', minT: p ? '0.40' : '0.25', groups: '3', pile: pl ? pl.id : '', len: q ? q.length : '', cap: q ? q.capacity : '' });
}
const ftOver = O => new Set(O.flat());
function ftPlan(C, O) {   // ผังฐาน: ตำแหน่งจริงตามมาตราส่วน
  const m = S.model, N = new Map(m.nodes.map(n => [n.id, n])), F = ftFeet(), G = m.grids, over = ftOver(O), bad = new Map(C.map(c => [c.id, !c.ok])); if (!F.length) return '';
  const P = F.map(s => { const n = N.get(s.node); return { s, n, x: n.x - s.b / 2, y: -n.y - s.d / 2 }; }), x0 = Math.min(...P.map(p => p.x)), x1 = Math.max(...P.map(p => p.x + p.s.b)), y0 = Math.min(...P.map(p => p.y)), y1 = Math.max(...P.map(p => p.y + p.s.d)), u = Math.max(x1 - x0, y1 - y0) / 32, e = u * 3;
  const g = G.map(q => (q.axis === 'X' ? `<line x1="${q.coord}" x2="${q.coord}" y1="${y0 - e * 0.6}" y2="${y1}"/><text x="${q.coord}" y="${y0 - e * 0.75}" font-size="${u * 1.2}">${esc(q.name)}</text>` : `<line y1="${-q.coord}" y2="${-q.coord}" x1="${x0 - e * 0.6}" x2="${x1}"/><text x="${x0 - e}" y="${-q.coord + u * 0.4}" font-size="${u * 1.2}">${esc(q.name)}</text>`)).join('');
  return `<figure class="ft-plan"><svg viewBox="${x0 - e * 1.5} ${y0 - e * 1.4} ${x1 - x0 + e * 2} ${y1 - y0 + e * 1.8}" role="img" aria-label="ผังฐานราก ${F.length} ฐาน"><g class="g">${g}</g>${P.map(({ s, n, x, y }) => `<rect class="${over.has(s.id) || bad.get(s.id) ? 'bad' : ''}" x="${x}" y="${y}" width="${s.b}" height="${s.d}"/>${s.piles ? s.piles.at.map(([a, b]) => `<circle cx="${n.x + a}" cy="${-n.y - b}" r="${s.piles.size / 2}"/>`).join('') : ''}<text x="${n.x}" y="${y + s.d + u * 1.1}" font-size="${u}">${esc(s.mark)}</text>`).join('')}</svg><figcaption>ผังฐานราก ตามมาตราส่วน${over.size || C.some(c => !c.ok) ? ' · สีแดง = ต้องแก้' : ''}</figcaption></figure>`;
}
function ftPanelHtml() {
  const m = S.model, f = ftF(), why = anResultsWhy(), F = ftFeet(), P = f.kind === 'pile', z = (m.supports || []).map(s => m.nodes.find(n => n.id === s.node).z), GL = (m.levels.find(l => l.name === 'GL') || { z: 0 }).z, dep = [...new Set(z.map(v => (GL - v).toFixed(2)))];
  const inp = (k, t, h) => `<label>${t}<input inputmode="decimal" data-ft="${k}" value="${esc(f[k])}">${h ? `<span class="hint">${h}</span>` : ''}</label>`, sel = (k, t, O) => `<label>${t}<select data-ft="${k}">${alOpt(O, f[k])}</select></label>`;
  const res = !why && anResults(), C = res && F.length ? FootSize.check(m, res, ftCrit()) : [], O = F.length ? FootSize.overlap(m) : [], by = new Map(); C.filter(c => c.foot).forEach(c => { if (!by.has(c.mark)) by.set(c.mark, []); by.get(c.mark).push(c); }); const none = C.filter(c => !c.foot);
  const row = ([mark, L]) => {
    const s = m.supports.find(q => q.id === L[0].id), bad = L.filter(c => !c.ok), w = L.filter(c => c.use !== undefined).sort((a, b) => b.use - a.use)[0], up = Math.max(...L.map(c => c.up)), size = (k, t) => `<input inputmode="decimal" data-fz="${esc(mark)}|${k}" value="${s[k].toFixed(2)}" aria-label="${t}ของฐาน ${esc(mark)}">`;
    return `<tr><td><b>${esc(mark)}</b><div class="hint">${L.length} ฐาน</div></td><td>${s.piles ? `${s.b.toFixed(2)} × ${s.d.toFixed(2)} × ${s.h.toFixed(2)}<div class="hint">เข็ม ${s.piles.n} ต้น</div>` : `<span class="ft-size">${size('b', 'กว้างตามแกน X ')}×${size('d', 'กว้างตามแกน Y ')}×${size('h', 'หนา ')}</span>`}</td><td class="r">${an0(Math.max(...L.map(c => c.P)))}${up > 0.5 ? `<div class="hint">${s.piles ? 'เข็มรับแรงดึง' : 'แรงยก'} ${an0(up)}</div>` : ''}</td><td class="r">${w ? `${an0(w.use * 100)}%<div class="hint">${an0(w.q)} ${s.piles ? 'กก./ต้น' : 'กก./ตร.ม.'} · ${esc(w.tag)}</div>` : '-'}</td><td>${bad.length ? `<span class="pill err">ไม่ผ่าน ${bad.length} ฐาน</span><div class="hint">${esc(bad[0].why)}${bad.length < L.length ? ` ที่ ${esc(bad.slice(0, 4).map(c => FT_WHERE(m.supports.find(q => q.id === c.id))).join(', '))}` : ''}</div>` : '<span class="pill ok">ผ่าน</span>'}</td></tr>`;
  };
  return `<p class="hint">ระบบเอาแรงลงฐานทุกชุดตัวคูณน้ำหนักบรรทุกมาหาขนาดฐานที่เล็กที่สุดที่ผ่าน และรวมฐานใกล้เคียงให้เป็นแบบเดียวกัน · หลังฐานอยู่ลึก ${esc(dep.join(', '))} ม. ตามที่กรอกตอนสร้างอาคาร</p>
    ${why ? `<p><span class="pill warn">ยังหาขนาดไม่ได้</span> ${esc(why)}</p>` : ''}
    <div class="form-grid">${sel('kind', 'ชนิดฐาน', { spread: 'ฐานแผ่', pile: 'ฐานเสาเข็ม' })}
      ${P ? sel('pile', 'เสาเข็ม', Object.assign({ '': 'เลือก' }, Object.fromEntries(PileCap.PILES.map(p => [p.id, p.name])))) + inp('len', 'ยาว (ม.)') + inp('cap', 'กำลังปลอดภัย (กก./ต้น)', 'ตามผลสำรวจดินหรือผลทดสอบเข็ม') : inp('qa', 'กำลังดินปลอดภัย (กก./ตร.ม.)', 'ตามผลสำรวจดินหรือค่าที่วิศวกรกำหนด') + inp('minB', 'กว้างอย่างน้อย (ม.)')}
      ${inp('minT', 'หนาอย่างน้อย (ม.)')}${P ? '' : sel('groups', 'จำนวนแบบฐาน', { 1: 'แบบเดียวทั้งอาคาร', 2: 'ไม่เกิน 2 แบบ', 3: 'ไม่เกิน 3 แบบ', 4: 'ไม่เกิน 4 แบบ', 0: 'ตามที่ต้องใช้จริง' })}</div>
    <div class="btn-row"><button class="btn primary" id="ft-go" ${why ? 'disabled' : ''}>${F.length ? 'หาขนาดใหม่' : 'หาขนาดฐานราก'}</button><button class="btn" id="ft-off" ${F.length ? '' : 'disabled'}>เอาฐานออก</button></div>${FT.rep}
    ${F.length && !why ? `<h4>ฐานราก ${F.length} ฐาน</h4>${none.length ? `<p><span class="pill warn">ยังไม่มีฐาน ${none.length} จุด</span> ${esc(none.slice(0, 5).map(c => FT_WHERE(m.supports.find(q => q.id === c.id))).join(', '))}${none.length > 5 ? ` และอีก ${none.length - 5} จุด` : ''} กดหาขนาดใหม่ หรือแตะจุดนั้นในโหมดแก้โครงสร้างแล้วเลือกแบบฐาน</p>` : ''}
    ${O.length ? `<p><span class="pill err">ฐานซ้อนกัน ${O.length} คู่</span> ${esc(O.slice(0, 3).map(p => p.map(i => FT_WHERE(m.supports.find(q => q.id === i))).join(' กับ ')).join(' · '))} ต้องทำฐานร่วมหรือใช้เสาเข็ม ระบบยังออกแบบฐานร่วมไม่ได้</p>` : ''}
    ${C.some(c => c.foot && !c.ok) ? '<p class="hint">ถ้าแก้โครงสร้างหรือน้ำหนักหลังหาขนาด แรงลงฐานจะเปลี่ยน ให้กดหาขนาดใหม่</p>' : ''}
    ${alTbl(['แบบ', 'กว้าง X × กว้าง Y × หนา (ม.)', 'กดมากสุด (กก.)', P ? 'ใช้กำลังเข็ม' : 'ใช้กำลังดิน', 'ผลตรวจ'], [...by].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true })).map(row))}
    <div class="btn-row"><button class="btn" id="ft-dsg">ไปดูเหล็กเสริมในหน้าออกแบบ</button></div>${ftPlan(C, O)}` : ''}
    <details data-k="ftnote"><summary>วิธีคิดและข้อจำกัด</summary><ul class="ft-note"><li>ตรวจแรงดันดินหรือแรงต่อเข็ม แรงเฉือน ความหนา และการจัดเหล็ก ด้วยเกณฑ์เดียวกับหน้าออกแบบ โดยรวมน้ำหนักฐานและดินบนฐานแล้ว</li><li>ฐานแผ่เป็นสี่เหลี่ยมจัตุรัสรับเสากลางฐาน รวมโมเมนต์จากแรงราบที่หลังฐานคูณความหนาฐาน</li><li>ฐานรากใช้แรงลม 70% ตาม มยผ.1311-50 คำอธิบายประกอบรูปที่ ข.1 ข้อ 5 (อาคารเตี้ย) ส่วนเสาและตอม่อใช้แรงลมเต็มค่า</li><li>แรงยก: 0.6 เท่าของน้ำหนักฐานและดินบนฐานต้องไม่น้อยกว่าแรงยก</li><li>ฐานเข็ม 1 และ 2 ต้นใช้เฉพาะจุดรองรับแบบจุดหมุน และต้องมีคานคอดินยึดหัวฐาน · ไม่เลือกฐาน 3 ต้น</li><li>เข็มที่รับแรงดึง ระบบบอกค่าให้ แต่ต้องตรวจกำลังรับแรงดึงของเข็มเอง</li><li>ยังไม่ตรวจการทรุดตัว การลื่นไถล ฐานร่วม และฐานชิดเขตที่ดิน</li></ul></details>`;
}
/** หลังเปลี่ยนฐาน: ผลออกแบบและค่าที่เคยกรอกของฐานนั้นใช้ต่อไม่ได้ */
function ftCut(ids) { const D = S.boq.dsg || {}, d = S.model.design || {}; ids.forEach(i => [D.appliedSup, D.piles, D.foots, d.supports].forEach(o => { if (o) delete o[i]; })); }
function ftEdit(fn, msg) { let ids = []; const ok = alEdit(m => { const r = fn(m); if (r.err) return r.err; ids = r.ids; }, msg); if (ok) ftCut(ids); return ok; }
async function ftRun() {
  const f = ftF(), P = f.kind === 'pile', c = Object.assign({}, ftCrit()), res = anResults(); if (!res) return toast(anResultsWhy());
  const opt = { kind: f.kind, qa: alNum(f.qa), minB: alNum(f.minB), minT: alNum(f.minT), groups: +f.groups, pile: +f.pile, len: alNum(f.len), cap: alNum(f.cap), c }; let r;
  await uiBusy('กำลังหาขนาดฐานราก…', () => { r = FootSize.size(S.model, res, opt); }); if (r.err) return uiTell(r.err); const n = r.rows.reduce((t, x) => t + x.ids.length, 0);
  const at = i => FT_WHERE(S.model.supports.find(s => s.id === i)), G = new Map(); r.bad.forEach(b => { if (!G.has(b.why)) G.set(b.why, []); G.get(b.why).push(b.id); }); const bad = [...G].map(([w, L]) => `<li>${esc(w)}: ${esc(L.slice(0, 5).map(at).join(', '))}${L.length > 5 ? ` และอีก ${L.length - 5} จุด` : ''}</li>`).join('');
  FT.rep = bad ? `<div class="al-rep"><p><span class="pill err">หาขนาดไม่ได้ ${r.bad.length} จุด</span></p><ul>${bad}</ul></div>` : ''; if (!n) return alPanel();
  if (!P) dsg().crit.qa = opt.qa; ftEdit(m => ({ ids: FootSize.apply(m, r, opt) }), `ใส่ฐานราก ${n} ฐาน ${r.rows.length} แบบแล้ว`);
}
function ftPanelBind() {
  if (!$('#ft-go')) return; const f = ftF(); $$('.an-set [data-ft]').forEach(x => x.onchange = () => { f[x.dataset.ft] = x.value.trim(); if (x.dataset.ft === 'kind') { f.minT = f.kind === 'pile' ? '0.40' : '0.25'; FT.rep = ''; setTimeout(alPanel, 0); } });
  $('#ft-go').onclick = ftRun; $('#ft-off').onclick = () => { FT.rep = ''; ftEdit(m => ({ ids: FootSize.clear(m) }), 'เอาฐานรากออกแล้ว'); };
  $$('.an-set [data-fz]').forEach(x => x.onchange = () => { const [mark, k] = x.dataset.fz.split('|'), s = S.model.supports.find(q => q.mark === mark); if (!ftEdit(m => FootSize.setRow(m, mark, Object.assign({ b: s.b, d: s.d, h: s.h }, { [k]: alNum(x.value) })), `แก้ขนาดฐาน ${mark} แล้ว`)) x.value = s[k].toFixed(2); });
  const d = $('#ft-dsg'); if (d) d.onclick = () => $('.nav-tab[data-tab=design]').click();
}

// ------------------------------------------------------------------ แผงข้างของจุดรองรับ (โหมดแก้โครงสร้าง)
function ftSideHtml(s) {
  if (!s) return ''; const M = [...new Set(ftFeet().map(q => q.mark))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })), z = q => { const t = S.model.supports.find(x => x.mark === q); return `${q} (${t.b.toFixed(2)}×${t.d.toFixed(2)}×${t.h.toFixed(2)}${t.piles ? ` เข็ม ${t.piles.n} ต้น` : ''})`; };
  return M.length ? `<div class="al-form"><label>แบบฐานราก<select id="ft-mark">${alOpt(Object.assign({ '': 'ยังไม่มีฐาน' }, Object.fromEntries(M.map(q => [q, z(q)]))), FootSize.isFoot(s) ? s.mark : '')}</select></label></div>` : '<p class="hint">หาขนาดฐานรากได้ที่หัวข้อ "ฐานราก" ในกำหนดวัสดุและน้ำหนัก</p>';
}
function ftSideBind(node) { const x = $('#ft-mark'); if (x) x.onchange = () => ftEdit(m => FootSize.setMark(m, m.supports.find(s => s.node === node).id, x.value), 'เปลี่ยนแบบฐานรากแล้ว'); }

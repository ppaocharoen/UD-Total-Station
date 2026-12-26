/* UD Total Station — แท็บวิเคราะห์ · ผนังและลมของอาคารที่สร้างในเว็บ: ช่องกรอกในหน้าสร้างอาคาร แผง "ผนังและลม" และผนังบนคานที่เลือก
   ตัวคิด: lib/buildload.js · น้ำหนักผนังมาจากคลัง ชนิดที่คลังไม่มีต้องกรอกเอง */
'use strict';
const BL_KIND = { brick_half: 'อิฐมอญครึ่งแผ่น', brick_full: 'อิฐมอญเต็มแผ่น', vent_block: 'บล็อกช่องลม', other: 'ชนิดอื่น กรอกน้ำหนักเอง' };
const BL_V50 = { 25: '25 (กลุ่ม 1 เช่น อุดรธานี)', 27: '27 (กลุ่ม 2)', 29: '29 (กลุ่ม 3)', 30: '30 (กลุ่ม 4)' }, BL_TER = { A: 'A โล่ง', B: 'B ชานเมืองหรือมีสิ่งกีดขวาง' }, BL_IW = { 1: '1.0 อาคารทั่วไป', 1.15: '1.15 โรงเรียน ที่ชุมนุมคน' }, BL_CPI = { 1: 'กรณี 1 ปิดมิดชิด แทบไม่มีช่องเปิด', 2: 'กรณี 2 มีช่องเปิด แต่ปิดได้ตอนพายุ', 3: 'กรณี 3 มีช่องใหญ่ที่ปิดไม่ได้' };
const BL = { f: { kind: '', w: '', h: '', open: '', at: '*' }, rep: '' };
const blLib = k => ((AL.data && AL.data.lib && AL.data.lib.items) || []).find(x => x.key === k);
const blKinds = first => Object.assign(first === undefined ? {} : { '': first }, Object.fromEntries(Object.entries(BL_KIND).map(([k, t]) => { const x = blLib(k); return [k, x ? `${t} ${x.value} กก./ตร.ม.` : t]; })));
/** ค่าที่กรอก → ค่าที่ setWalls ใช้ หรือ { err } */
function blWall(f) {
  if (!f.kind) return { err: 'เลือกชนิดผนังก่อน' }; const x = blLib(f.kind); if (f.kind !== 'other' && !x) return { err: 'ยังโหลดน้ำหนักวัสดุไม่เสร็จ ลองอีกครั้ง' };
  const o = { name: f.kind === 'other' ? 'ผนัง' : x.name, w: f.kind === 'other' ? alNum(f.w) : x.value, open: String(f.open || '') === '' ? 0 : alNum(f.open) }; if (String(f.h || '') !== '') o.h = alNum(f.h); return o;
}
/** ช่องกรอกผนัง (ใช้ร่วมสองที่) */
const blFields = (f, auto) => { const i = (k, t, ph) => `<label>${t}<input inputmode="decimal" data-bl="${k}" value="${esc(f[k])}" ${ph ? `placeholder="${ph}"` : ''}></label>`; return `<label>ชนิดผนัง<select data-bl="kind">${alOpt(blKinds('เลือก'), f.kind)}</select></label>${f.kind === 'other' ? i('w', 'น้ำหนัก (กก./ตร.ม.)') : ''}${i('h', 'สูง (ม.)', auto)}${i('open', 'หักช่องเปิด (%)', '0')}`; };
function blBind(root, redraw) { $$(root + ' [data-bl]').forEach(x => x.onchange = () => { BL.f[x.dataset.bl] = x.value.trim(); if (x.tagName === 'SELECT') setTimeout(redraw, 0); }); }

// ------------------------------------------------------------------ แผง "ผนังและลม"
function blPanelHtml() {
  const D = AL.data; if (!D) { alData(); return '<p class="hint">กำลังโหลดตารางน้ำหนักวัสดุและลม…</p>'; } if (D.err) return `<p><span class="pill err">ผิดพลาด</span> ${esc(D.err)}</p>`;
  const m = S.model, F = BuildLoad.storeys(m), g = alG(), W = BuildLoad.windOf(m), f = BL.f, fix = +g.V50 === 25, L = new Map(((m.loads || {}).member_loads || []).filter(x => x.wall).map(x => [x.member, x])), len = id => { const R = anNow().R, q = R && R.r.frames[id]; return q ? q.L : 0; }, all = [...L.values()], out = new Set(F.flatMap(s => s.beams)), inn = all.filter(x => !out.has(x.member));
  const row = (t, X, n) => `<tr><td><b>${esc(t)}</b></td><td class="r">${n === null ? an0(X.length) : `${an0(X.length)} จาก ${an0(n)}`}</td><td>${esc([...new Set(X.map(x => x.ref))].slice(0, 3).join(' · ') || 'ยังไม่ใส่')}</td><td class="r">${an0(X.reduce((s, x) => s + x.value * len(x.member), 0))}</td></tr>`;
  const none = F.some(s => !s.beams.length);
  return `<h4>ผนังรอบอาคาร</h4><p class="hint">ลงคานรอบนอกของชั้นที่ผนังตั้งอยู่ ความสูงคิดถึงท้องคานชั้นบนให้ · ผนังภายใน ให้แตะคานในภาพแล้วใส่ที่แผงข้าง</p>
    ${F.length ? alTbl(['ผนังของชั้น', 'คานที่มีผนัง', 'ผนังที่ใส่', 'น้ำหนัก (กก.)'], [...F.map(s => row(s.name, s.beams.map(i => L.get(i)).filter(Boolean), s.beams.length)), ...(inn.length ? [row('ผนังภายในและอื่นๆ', inn, null)] : [])]) : '<p class="hint">ไม่พบคานที่ล้อมเป็นรูปปิดเหนือพื้นชั้นล่าง</p>'}
    ${none ? '<p class="hint">ชั้นที่ไม่มีคานรอบอาคาร ผนังลงดินโดยตรง ไม่คิดลงโครงสร้าง</p>' : ''}
    ${F.length ? `<div class="form-grid" style="margin-top:10px"><label>ชั้น<select data-bl="at">${alOpt(Object.assign({ '*': 'ทุกชั้น' }, Object.fromEntries(F.map((s, i) => ['s' + i, s.name]))), f.at)}</select></label>${blFields(f, 'ถึงท้องคาน')}</div><div class="btn-row"><button class="btn primary" id="bl-put">ใส่ผนังรอบอาคาร</button><button class="btn" id="bl-off" ${all.length ? '' : 'disabled'}>เอาผนังรอบอาคารออก</button></div>` : ''}
    <h4>ลม (มยผ.1311 วิธีอาคารเตี้ย หลังคาแบน)</h4><p class="hint">คิดว่ามีผนังเต็มรอบอาคารทุกชั้น ลงเสาริมอาคาร และแรงยกบนพื้นชั้นบนสุด · แก้โครงสร้างแล้วระบบคิดลมใหม่ให้</p>
    <div class="form-grid"><label>ความเร็วลมอ้างอิง V50 (ม./วินาที)<select data-al="gen|V50">${alOpt(Object.assign({ '': 'เลือก' }, BL_V50), g.V50)}</select></label>
      <label>สภาพภูมิประเทศ<select data-al="gen|terrain" ${fix ? 'disabled' : ''}>${alOpt(Object.assign({ '': 'เลือก' }, BL_TER), fix ? 'A' : g.terrain)}</select>${fix ? '<span class="hint">V50 25 ใช้ A ตาม มยผ.1311 ข้อ 2.4.1</span>' : ''}</label>
      <label>ความสำคัญ Iw<select data-al="gen|Iw">${alOpt(Object.assign({ '': 'เลือก' }, BL_IW), g.Iw)}</select></label><label>ช่องเปิดของอาคาร<select data-al="gen|cpi_case">${alOpt(Object.assign({ '': 'เลือก' }, BL_CPI), g.cpi_case)}</select></label></div>
    <div class="btn-row"><button class="btn primary" id="bl-wind">${W ? 'คิดลมใหม่' : 'คิดลม'}</button><button class="btn" id="bl-nowind" ${W ? '' : 'disabled'}>เอาลมออก</button></div>
    ${W ? `<div class="al-rep"><p><span class="pill ok">มีลมแล้ว</span> ${an0(W.zones.length)} กรณี (4 มุมต้นลม × 2 ทิศ × แรงดันภายในลบและบวก)</p><ul><li>อาคารสูง ${W.derived.h.toFixed(2)} ม. ด้านแคบ ${W.derived.Ds.toFixed(2)} ม. แถบขอบกว้าง ${W.derived.y_E.toFixed(2)} ม. · Iw·q·Ce = ${W.derived.q.toFixed(2)} กก./ตร.ม.</li>${BL.rep}<li>ให้วิศวกรตรวจก่อนใช้จริง ฐานรากใช้ 70% ของแรงลมได้ตามหมายเหตุรูป ข.1</li></ul></div>` : ''}`;
}
function blPanelBind() {
  if (!$('.an-set [data-bl]') && !$('#bl-wind')) return; blBind('.an-set', alPanel); const on = (id, f) => { const b = $('#' + id); if (b) b.onclick = f; }, F = BuildLoad.storeys(S.model), ids = () => (BL.f.at === '*' || !F[+BL.f.at.slice(1)] ? F.flatMap(s => s.beams) : F[+BL.f.at.slice(1)].beams);
  on('bl-put', () => { const o = blWall(BL.f), I = ids(); if (o.err) return toast(o.err); if (!I.length) return toast('ชั้นนี้ไม่มีคานรอบอาคาร'); let r; alEdit(m => (r = BuildLoad.setWalls(m, I, o)).err, `ใส่ผนังบนคาน ${I.length} ตัวแล้ว`); });
  on('bl-off', () => { const I = ids(); alEdit(m => { BuildLoad.setWalls(m, I, { w: null }); }, 'เอาผนังรอบอาคารออกแล้ว'); });
  on('bl-wind', async () => {
    const g = alG(), T = +g.V50 === 25 ? 'A' : g.terrain; if (!g.V50 || !T || !g.Iw || !g.cpi_case) return toast('กรอกข้อมูลลมให้ครบ 4 ช่อง'); let r;
    await uiBusy('กำลังคิดลมและคำนวณใหม่…', () => { alEdit(m => { r = BuildLoad.setWind(m, { V50: +g.V50, terrain: T, Iw: +g.Iw, cpi_case: +g.cpi_case, status: 'user', by: 'กรอกในหน้าวิเคราะห์' }, AL.data.tables); return r.err; }, 'คิดลมแล้ว'); }); BL.rep = r.err ? '' : r.warn.map(t => `<li>${esc(t)}</li>`).join('');
  });
  on('bl-nowind', () => { BL.rep = ''; alEdit(m => { BuildLoad.setWind(m, null); }, 'เอาลมออกแล้ว'); });
}

// ------------------------------------------------------------------ ผนังบนคานที่เลือก (แผงข้าง)
const blBeams = ids => { const M = new Map(S.model.members.map(x => [x.id, x])); return ids.filter(i => ['beam', 'tie_beam'].includes((M.get(i) || {}).type)); };
function blSideHtml(ids) {
  if (!geCan() || !ids.length || blBeams(ids).length !== ids.length) return ''; if (!AL.data) alData();
  const W = ids.map(i => BuildLoad.wallOf(S.model, i)), one = ids.length === 1 ? W[0] : null, h = ids.length === 1 ? BuildLoad.clearH(S.model, ids[0]) : null, n = W.filter(Boolean).length;
  return `<div class="al-side bl-side"><h3>ผนังบนคาน${ids.length > 1 ? ` ${ids.length} ตัว` : 'นี้'}</h3>${one ? `<p>${esc(one.name)} ${one.w} กก./ตร.ม. สูง ${one.h.toFixed(2)} ม.${one.open ? ` หักช่องเปิด ${one.open}%` : ''}</p>` : n ? `<p class="hint">มีผนังแล้ว ${n} ตัว</p>` : ''}
    <div class="al-form">${blFields(BL.f, ids.length === 1 ? (h === null ? 'กรอกเอง' : h.toFixed(2)) : 'ถึงท้องคาน')}</div><div class="btn-row"><button class="btn small primary" id="bl-side-put">ใส่ผนัง</button>${n ? '<button class="btn small" id="bl-side-off">เอาผนังออก</button>' : ''}</div></div>`;
}
function blSideBind(ids) {
  if (!$('#bl-side-put')) return; blBind('#an-side', anSide);
  $('#bl-side-put').onclick = () => { const o = blWall(BL.f); if (o.err) return toast(o.err); alEdit(m => BuildLoad.setWalls(m, ids, o).err, `ใส่ผนังบนคาน ${ids.length} ตัวแล้ว`); };
  const x = $('#bl-side-off'); if (x) x.onclick = () => alEdit(m => { BuildLoad.setWalls(m, ids, { w: null }); }, 'เอาผนังออกแล้ว');
}

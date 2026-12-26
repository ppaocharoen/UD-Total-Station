/* UD Total Station — แท็บวิเคราะห์ · ผนังและลมของอาคารที่สร้างในเว็บ: ช่องกรอกในหน้าสร้างอาคาร แผง "ผนังและลม" และผนังบนคานที่เลือก
   ตัวคิด: lib/buildload.js lib/buildwall.js · ประตูหน้าต่างและผนังบนคานที่เลือก: boq/wallui.js · น้ำหนักผนังมาจากคลัง ชนิดที่คลังไม่มีต้องกรอกเอง */
'use strict';
const BL_KIND = { brick_half: 'อิฐมอญครึ่งแผ่น', brick_full: 'อิฐมอญเต็มแผ่น', aac: 'อิฐมวลเบา', block: 'คอนกรีตบล็อก', vent_block: 'บล็อกช่องลม', gypsum: 'ผนังเบายิปซัม', other: 'ชนิดอื่น' };
const BL_FIN = { pp2: 'ฉาบและทาสี 2 ด้าน', pp1: 'ฉาบและทาสี 1 ด้าน', p2: 'ฉาบ 2 ด้าน ไม่ทาสี', p1: 'ฉาบ 1 ด้าน ไม่ทาสี', c2: 'ทาสี 2 ด้าน ไม่ฉาบ', c1: 'ทาสี 1 ด้าน ไม่ฉาบ', none: 'ไม่ฉาบ ไม่ทาสี' };
const BL_V50 = { 25: '25 (กลุ่ม 1 เช่น อุดรธานี)', 27: '27 (กลุ่ม 2)', 29: '29 (กลุ่ม 3)', 30: '30 (กลุ่ม 4)' }, BL_TER = { A: 'A โล่ง', B: 'B ชานเมืองหรือมีสิ่งกีดขวาง' }, BL_IW = { 1: '1.0 อาคารทั่วไป', 1.15: '1.15 โรงเรียน ที่ชุมนุมคน' }, BL_CPI = { 1: 'กรณี 1 ปิดมิดชิด แทบไม่มีช่องเปิด', 2: 'กรณี 2 มีช่องเปิด แต่ปิดได้ตอนพายุ', 3: 'กรณี 3 มีช่องใหญ่ที่ปิดไม่ได้' };
const BL = { f: { kind: '', w: '', t: '', fin: '', h: '', at: '*' }, rep: '' };
const blLib = k => ((AL.data && AL.data.lib && AL.data.lib.items) || []).find(x => x.key === k);
/** ชนิดที่คลังไม่มีน้ำหนัก ต้องกรอกเอง */
const blOwn = k => !!k && !BuildWall.LIB.has(k);
const blKinds = first => Object.assign(first === undefined ? {} : { '': first }, Object.fromEntries(Object.entries(BL_KIND).map(([k, t]) => { const x = blOwn(k) ? null : blLib(k); return [k, x ? `${t} ${x.value} กก./ตร.ม.` : blOwn(k) ? `${t} (กรอกน้ำหนักเอง)` : t]; })));
/** ค่าที่กรอก → ค่าที่ BuildWall.put ใช้ หรือ { err } */
function blWall(f) {
  if (!f.kind) return { err: 'เลือกชนิดผนังก่อน' }; const x = blOwn(f.kind) ? { name: BL_KIND[f.kind], value: alNum(f.w) } : blLib(f.kind); if (!x) return { err: 'ยังโหลดน้ำหนักวัสดุไม่เสร็จ ลองอีกครั้ง' };
  const o = { key: f.kind, name: x.name, w: x.value, t: alNum(f.t), fin: f.fin }; if (String(f.h || '') !== '') o.h = alNum(f.h); return o;
}
/** ช่องกรอกผนัง (ใช้ร่วมสองที่) */
const blFields = (f, auto) => { const i = (k, t, ph) => `<label>${t}<input inputmode="decimal" data-bl="${k}" value="${esc(f[k])}" ${ph ? `placeholder="${ph}"` : ''}></label>`; return `<label>ชนิดผนัง<select data-bl="kind">${alOpt(blKinds('เลือก'), f.kind)}</select></label>${blOwn(f.kind) ? i('w', 'น้ำหนัก (กก./ตร.ม.)') : ''}${i('t', 'หนา (ม.)')}<label>ผิวผนัง<select data-bl="fin">${alOpt(Object.assign({ '': 'เลือก' }, BL_FIN), f.fin)}</select></label>${i('h', 'สูง (ม.)', auto)}`; };
function blBind(root, redraw) { $$(root + ' [data-bl]').forEach(x => x.onchange = () => { BL.f[x.dataset.bl] = x.value.trim(); if (x.tagName === 'SELECT') setTimeout(redraw, 0); }); }

// ------------------------------------------------------------------ แผง "ผนังและลม"
function blPanelHtml() {
  const D = AL.data; if (!D) { alData(); return '<p class="hint">กำลังโหลดตารางน้ำหนักวัสดุและลม…</p>'; } if (D.err) return `<p><span class="pill err">ผิดพลาด</span> ${esc(D.err)}</p>`;
  const m = S.model, F = BuildLoad.storeys(m), g = alG(), W = BuildLoad.windOf(m), f = BL.f, fix = +g.V50 === 25, old = new Set(((m.loads || {}).member_loads || []).filter(x => x.wall).map(x => x.member)), all = (m.walls || []).filter(w => w.gen), out = new Set(F.flatMap(s => s.beams)), inn = all.filter(w => !out.has(w.on_member)), any = all.length + old.size;
  const row = (t, X, n) => `<tr><td><b>${esc(t)}</b></td><td class="r">${n === null ? an0(X.length) : `${an0(X.length)} จาก ${an0(n)}`}</td><td>${esc([...new Set(X.map(w => w.gen.name))].slice(0, 3).join(' · ') || 'ยังไม่ใส่')}</td><td class="r">${an1(X.reduce((s, w) => s + BuildWall.area(m, w).net, 0))}</td><td class="r">${an0(X.reduce((s, w) => s + BuildWall.area(m, w).net * w.gen.w, 0))}</td></tr>`;
  const none = F.some(s => !s.beams.length);
  return `<h4>ผนังรอบอาคาร</h4><p class="hint">ลงคานรอบนอกของชั้นที่ผนังตั้งอยู่ ความสูงคิดถึงท้องคานชั้นบนให้ · ผนังภายใน ประตู และหน้าต่าง ให้แตะคานในภาพแล้วใส่ที่แผงข้าง</p>
    ${old.size ? `<p><span class="pill warn">ยังไม่ครบ</span> คาน ${old.size} ตัวมีแต่น้ำหนักผนังจากรุ่นก่อน ไม่มีตัวผนังใน 3D และ BOQ ใส่ผนังใหม่ทับได้เลย น้ำหนักเดิมจะถูกแทน</p>` : ''}
    ${F.length ? alTbl(['ผนังของชั้น', 'คานที่มีผนัง', 'ผนังที่ใส่', 'พื้นที่หักช่องเปิด (ตร.ม.)', 'น้ำหนัก (กก.)'], [...F.map(s => row(s.name, s.beams.map(i => BuildWall.of(m, i)).filter(Boolean), s.beams.length)), ...(inn.length ? [row('ผนังภายในและอื่นๆ', inn, null)] : [])]) : '<p class="hint">ไม่พบคานที่ล้อมเป็นรูปปิดเหนือพื้นชั้นล่าง</p>'}
    ${none ? '<p class="hint">ชั้นที่ไม่มีคานรอบอาคาร ผนังลงดินโดยตรง ไม่คิดลงโครงสร้าง</p>' : ''}
    ${F.length ? `<div class="form-grid" style="margin-top:10px"><label>ชั้น<select data-bl="at">${alOpt(Object.assign({ '*': 'ทุกชั้น' }, Object.fromEntries(F.map((s, i) => ['s' + i, s.name]))), f.at)}</select></label>${blFields(f, 'ถึงท้องคาน')}</div><div class="btn-row"><button class="btn primary" id="bl-put">ใส่ผนังรอบอาคาร</button><button class="btn" id="bl-off" ${any ? '' : 'disabled'}>เอาผนังรอบอาคารออก</button></div>` : ''}
    ${wuTypesHtml()}<h4>ลม (มยผ.1311 วิธีอาคารเตี้ย หลังคาแบน)</h4><p class="hint">คิดว่ามีผนังเต็มรอบอาคารทุกชั้น ลงเสาริมอาคาร และแรงยกบนพื้นชั้นบนสุด · แก้โครงสร้างแล้วระบบคิดลมใหม่ให้</p>
    <div class="form-grid"><label>ความเร็วลมอ้างอิง V50 (ม./วินาที)<select data-al="gen|V50">${alOpt(Object.assign({ '': 'เลือก' }, BL_V50), g.V50)}</select></label>
      <label>สภาพภูมิประเทศ<select data-al="gen|terrain" ${fix ? 'disabled' : ''}>${alOpt(Object.assign({ '': 'เลือก' }, BL_TER), fix ? 'A' : g.terrain)}</select>${fix ? '<span class="hint">V50 25 ใช้ A ตาม มยผ.1311 ข้อ 2.4.1</span>' : ''}</label>
      <label>ความสำคัญ Iw<select data-al="gen|Iw">${alOpt(Object.assign({ '': 'เลือก' }, BL_IW), g.Iw)}</select></label><label>ช่องเปิดของอาคาร<select data-al="gen|cpi_case">${alOpt(Object.assign({ '': 'เลือก' }, BL_CPI), g.cpi_case)}</select></label></div>
    <div class="btn-row"><button class="btn primary" id="bl-wind">${W ? 'คิดลมใหม่' : 'คิดลม'}</button><button class="btn" id="bl-nowind" ${W ? '' : 'disabled'}>เอาลมออก</button></div>
    ${W ? `<div class="al-rep"><p><span class="pill ok">มีลมแล้ว</span> ${an0(W.zones.length)} กรณี (4 มุมต้นลม × 2 ทิศ × แรงดันภายในลบและบวก)</p><ul><li>อาคารสูง ${W.derived.h.toFixed(2)} ม. ด้านแคบ ${W.derived.Ds.toFixed(2)} ม. แถบขอบกว้าง ${W.derived.y_E.toFixed(2)} ม. · Iw·q·Ce = ${W.derived.q.toFixed(2)} กก./ตร.ม.</li>${BL.rep}<li>ให้วิศวกรตรวจก่อนใช้จริง ฐานรากใช้ 70% ของแรงลมได้ตามหมายเหตุรูป ข.1</li></ul></div>` : ''}`;
}
function blPanelBind() {
  if (!$('.an-set [data-bl]') && !$('#bl-wind')) return; blBind('.an-set', alPanel); wuTypesBind(); const on = (id, f) => { const b = $('#' + id); if (b) b.onclick = f; }, F = BuildLoad.storeys(S.model), ids = () => (BL.f.at === '*' || !F[+BL.f.at.slice(1)] ? F.flatMap(s => s.beams) : F[+BL.f.at.slice(1)].beams);
  on('bl-put', () => { const o = blWall(BL.f), I = ids(); if (o.err) return toast(o.err); if (!I.length) return toast('ชั้นนี้ไม่มีคานรอบอาคาร'); let r; alEdit(m => (r = BuildWall.put(m, I, o)).err, `ใส่ผนังบนคาน ${I.length} ตัวแล้ว`); });
  on('bl-off', () => { const I = ids(); alEdit(m => { BuildWall.off(m, I); }, 'เอาผนังรอบอาคารออกแล้ว'); });
  on('bl-wind', async () => {
    const g = alG(), T = +g.V50 === 25 ? 'A' : g.terrain; if (!g.V50 || !T || !g.Iw || !g.cpi_case) return toast('กรอกข้อมูลลมให้ครบ 4 ช่อง'); let r;
    await uiBusy('กำลังคิดลมและคำนวณใหม่…', () => { alEdit(m => { r = BuildLoad.setWind(m, { V50: +g.V50, terrain: T, Iw: +g.Iw, cpi_case: +g.cpi_case, status: 'user', by: 'กรอกในหน้าวิเคราะห์' }, AL.data.tables); return r.err; }, 'คิดลมแล้ว'); }); BL.rep = r.err ? '' : r.warn.map(t => `<li>${esc(t)}</li>`).join('');
  });
  on('bl-nowind', () => { BL.rep = ''; alEdit(m => { BuildLoad.setWind(m, null); }, 'เอาลมออกแล้ว'); });
}

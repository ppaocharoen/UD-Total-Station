/* UD Total Station — แท็บวิเคราะห์ · หลังคาเหล็กของอาคารที่สร้างในเว็บ: ช่องกรอก (ใช้ร่วมหน้าสร้างอาคารและหัวข้อ "หลังคาเหล็ก") และแผงแก้หลังคา
   ตัวสร้าง: lib/roofbuild.js · ความชันและความหนาวัสดุมุงผู้ใช้ต้องกรอกเอง ขนาดเหล็กเป็นค่าเริ่มต้นให้ลองแล้วตรวจในหน้าออกแบบ */
'use strict';
const RF = { src: null, f: null, rep: '', err: [] };
const RF_TYPE = { steel_column: 'ดั้ง', steel_beam: 'อะเสและอกไก่', rafter: 'จันทัน', truss_chord: 'คอร์ดล่าง', truss_web: 'ท่อนในโครงถัก', purlin: 'แป' };
/** ค่าที่กรอก: อ่านกลับจากหลังคาที่สร้างไว้ */
function rfF() { const r = RoofBuild.roofOf(S.model); if (RF.f && RF.src === S.model) return RF.f; RF.src = S.model; RF.rep = ''; RF.err = []; return (RF.f = Object.assign(RoofBuild.defaults(), r ? r.gen : {})); }
let rfNames = null;
/** ช่องกรอกหลังคา · f = ค่าที่กรอก */
function rfFields(f) {
  rfNames = rfNames || RoofBuild.names(); const truss = f.form === 'gable' && f.sys === 'truss', X = f.ridge !== 'Y', v = k => esc(f[k] === undefined || f[k] === null ? '' : f[k]);
  const inp = (k, t) => `<label>${t}<input data-rf="${k}" value="${v(k)}" inputmode="decimal"></label>`, sel = (k, t, O) => `<label>${t}<select data-rf="${k}">${alOpt(O, f[k])}</select></label>`, box = (t, h) => `<fieldset><legend>${t}</legend>${h}</fieldset>`;
  const sec = (k, t) => `<label>${t}<select data-rf="${k}">${rfNames.some(g => g[1].includes(f[k])) ? '' : `<option selected>${v(k)}</option>`}${rfNames.map(([g, L]) => `<optgroup label="${esc(g)}">${L.map(n => `<option ${n === f[k] ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
  return `<div class="an-secs rf">
    ${box('รูปหลังคา', sel('form', 'รูป', { gable: 'จั่ว', shed: 'เพิง' }) + sel('ridge', f.form === 'shed' ? 'แนวชายคา' : 'แนวสัน', { X: 'ขนานแกน X', Y: 'ขนานแกน Y' }) + (f.form === 'shed' ? sel('low', 'ด้านต่ำ', X ? { 1: 'ฝั่งกริด A', 2: 'ฝั่งกริดสุดท้าย' } : { 1: 'ฝั่งกริด 1', 2: 'ฝั่งกริดสุดท้าย' }) : '') + inp('pitch', 'ความชัน (องศา)') + inp('ov', 'ชายคายื่น (ม.)') + inp('og', f.form === 'shed' ? 'ยื่นด้านข้าง (ม.)' : 'ยื่นด้านจั่ว (ม.)'))}
    ${box('โครง', (f.form === 'gable' ? sel('sys', 'แบบโครง', { post: 'จันทันบนอะเสและดั้ง', truss: 'โครงถักทุกแนวเสา' }) : '') + inp('up', 'ยกจากหลังคาน (ม.)') + (truss ? inp('heel', 'ปลายโครงสูง (ม.)') + inp('panel', 'ช่วงโครงถักไม่เกิน (ม.)') : inp('rs', 'ระยะจันทันไม่เกิน (ม.)')) + inp('ps', 'ระยะแป (ม.)'))}
    ${box('ขนาดเหล็ก', sec('purlin', 'แป') + sec('rafter', truss ? 'คอร์ดบน' : 'จันทัน') + (truss ? sec('chord', 'คอร์ดล่าง') + sec('web', 'ท่อนใน') : sec('beam', 'อะเสและอกไก่')) + sec('post', 'ดั้ง'))}
    ${box('วัสดุมุงและฝ้า', sel('cover', 'วัสดุมุง', RoofBuild.COVER) + (f.cover === 'metal_sheet' ? inp('ct', 'หนา (มม.)') : inp('cw', 'น้ำหนัก (กก./ตร.ม.)')) + inp('ceil', 'ฝ้าใต้หลังคา (กก./ตร.ม.)'))}</div>`;
}
function rfBind(root, f, done) { $$(root + ' [data-rf]').forEach(x => x.onchange = () => { f[x.dataset.rf] = x.value.trim(); setTimeout(() => done(x.dataset.rf), 0); }); }
const rfErr = L => (L.length ? `<div class="gm-err" role="status"><span class="pill warn">ยังสร้างหลังคาไม่ได้</span><ul>${L.map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : '');

function rfPanelHtml() {
  const D = AL.data; if (!D) { alData(); return '<p class="hint">กำลังโหลดตารางน้ำหนักวัสดุ…</p>'; } if (D.err) return `<p><span class="pill err">ผิดพลาด</span> ${esc(D.err)}</p>`;
  const m = S.model, r = RoofBuild.roofOf(m), f = rfF(), F = RoofBuild.frame(m), deck = F && m.slabs.some(s => Math.abs(s.top - F.H) < 0.01), N = new Map(m.nodes.map(n => [n.id, n])), W = new Map(m.sections.map(s => [s.id, s.kg_m])), T = {}; let kg = 0;
  if (r) m.members.forEach(x => { if (x.seat !== 'steel') return; const a = N.get(x.i), b = N.get(x.j), L = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), k = r.gen.sys === 'truss' && r.gen.form === 'gable' && x.type === 'rafter' ? 'คอร์ดบน' : RF_TYPE[x.type], q = T[k] = T[k] || { sec: x.section, n: 0, L: 0, kg: 0 }; q.n++; q.L += L; q.kg += L * W.get(x.section); kg += L * W.get(x.section); });
  const X = r && r.outline.map(p => p[0]), Y = r && r.outline.map(p => p[1]), A = r ? (Math.max(...X) - Math.min(...X)) * (Math.max(...Y) - Math.min(...Y)) : 0;
  return `<p class="hint">วางบนหัวเสาและคานชั้นบนสุด ใส่น้ำหนักวัสดุมุงและน้ำหนักจร 50 กก./ตร.ม. ให้ · แก้โครงสร้างข้างล่างแล้วระบบสร้างหลังคาใหม่ตามให้</p>${deck ? '<p class="hint">ชั้นบนสุดมีพื้นอยู่ด้วย น้ำหนักบนพื้นนั้นยังคิดตามที่ใส่ไว้ แต่ลมจะลงหลังคาแทน</p>' : ''}
    ${rfFields(f)}<div id="rf-err">${rfErr(RF.err)}</div><div class="btn-row"><button class="btn primary" id="rf-go">${r ? 'สร้างใหม่ตามค่านี้' : 'สร้างหลังคา'}</button><button class="btn" id="rf-off" ${r ? '' : 'disabled'}>เอาหลังคาออก</button></div>${RF.rep}
    ${r ? `<h4>โครงหลังคา</h4>${alTbl(['ชิ้นส่วน', 'หน้าตัด', 'จำนวน', 'ยาวรวม (ม.)', 'น้ำหนัก (กก.)'], Object.entries(T).map(([k, q]) => `<tr><td><b>${k}</b></td><td>${esc(q.sec)}</td><td class="r">${an0(q.n)}</td><td class="r">${an1(q.L)}</td><td class="r">${an0(q.kg)}</td></tr>`))}<p>เหล็กรวม ${an0(kg)} กก. · ${(kg / A).toFixed(1)} กก. ต่อพื้นที่ราบ 1 ตร.ม. (ยังไม่รวมแผ่นเหล็ก รอยเชื่อม และเหล็กกันแปล้ม)</p><div class="btn-row"><button class="btn" id="rf-dsg">ตรวจเหล็กในหน้าออกแบบ</button></div>` : ''}
    <details data-k="rfnote"><summary>วิธีคิดและข้อจำกัด</summary><ul class="ft-note"><li>ดั้งตั้งที่ทุกจุดที่แนวเสาตัดกัน และใต้สันหลังคาบนคานขวาง ข้อต่อทุกจุดคิดยึดแน่น</li><li>แปเส้นแรกห่างชายคา 5 ซม. จันทันที่ใกล้แนวเสาเลื่อนมาตรงแนวให้</li><li>รองรับหลังคาจั่วและเพิงผืนเดียวคลุมทั้งชั้นบนสุด ยังไม่รองรับปั้นหยา จั่วมีมุข และค้ำยันในแนวหลังคา</li><li>ลมคิดได้กับจั่ว และเพิงที่ชันไม่เกิน 5°</li></ul></details>`;
}
function rfPanelBind() {
  if (!$('#rf-go')) return; const f = rfF(); rfBind('.an-set', f, k => { if (['form', 'ridge', 'sys', 'cover'].includes(k)) { RF.err = []; alPanel(); } });
  $('#rf-go').onclick = async () => { let r; await uiBusy('กำลังสร้างหลังคาและคำนวณใหม่…', () => { const ok = geEdit(m => { r = RoofBuild.apply(m, f, AL.data); return r.err ? { err: 'ยังสร้างหลังคาไม่ได้ ดูรายการที่ต้องแก้' } : r; }, 'สร้างหลังคาแล้ว'); RF.err = r.err || []; RF.rep = ok && r.warn.length ? `<div class="al-rep"><ul>${r.warn.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''; }); };
  $('#rf-off').onclick = () => { RF.rep = ''; geEdit(m => { RoofBuild.clear(m); return {}; }, 'เอาหลังคาออกแล้ว'); }; const d = $('#rf-dsg'); if (d) d.onclick = () => { S.dmode = 'model'; S.dtab = 'steel'; $('.nav-tab[data-tab=design]').click(); };
}
/** แผงข้างเมื่อแตะชิ้นของหลังคาในโหมดแก้โครงสร้าง */
const rfPicked = ids => ids.some(i => i.startsWith('SR-'));
const rfSideHtml = ids => `<h3>หลังคาเหล็ก</h3><p>${ids.length === 1 ? `${esc(ids[0])} · ` : ''}ขนาดและระยะของโครงหลังคาแก้พร้อมกันทั้งชุดที่หัวข้อหลังคาเหล็ก</p><div class="btn-row"><button class="btn small primary" id="rf-open">แก้หลังคา</button></div>`;
function rfOpen() { AL.open = true; AL.tab = 'roof'; alPanel(); $('.an-set').scrollIntoView({ block: 'start' }); }

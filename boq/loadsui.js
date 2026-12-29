/* UD Total Station — กำหนดวัสดุ กรณีน้ำหนัก น้ำหนัก ลม และชุดตัวคูณน้ำหนักบรรทุกของโมเดล ในแท็บวิเคราะห์ (แบบ Define / Assign ของ SAP)
   แก้แล้วคำนวณใหม่ทันที · ไฟล์โมเดลเดิมไม่ถูกเขียนทับ เก็บส่วนที่แก้ไว้กับงาน (S.boq.an) แล้วใส่กลับตอนเปิดโมเดล (lib/loadedit.js)
   สร้างน้ำหนักและลมจากโมเดล: lib/loadgen.js (ผลเดียวกับที่ส่งเข้า SAP) */
'use strict';
const AL = { tab: 'mat', open: false, base: null, src: null, past: [], data: null, form: { pat: '', kind: 'uniform', dir: 'gravity' }, pick: new Set(), many: false, all: false, gen: null, filt: '' };
const AL_KIND = { dead: 'น้ำหนักตัวเอง (DL)', super_dead: 'น้ำหนักคงที่เพิ่มเติม (SDL)', live: 'น้ำหนักจรพื้น (LL)', roof_live: 'น้ำหนักจรหลังคา (LR)', wind: 'ลม', seismic: 'แผ่นดินไหว', other: 'อื่นๆ' };
const AL_MAT = { concrete: 'คอนกรีต', rebar: 'เหล็กเสริม', steel: 'เหล็กรูปพรรณ', cold_formed: 'เหล็กขึ้นรูปเย็น', masonry: 'ก่ออิฐ', timber: 'ไม้', other: 'อื่นๆ' };
const AL_LOAD = { uniform: 'แผ่ทั้งชิ้น (กก./ม.)', trapezoid: 'แผ่บางช่วง (กก./ม.)', point: 'แรงจุดบนชิ้น (กก.)', i: 'แรงที่จุดต่อ ปลายแรก', j: 'แรงที่จุดต่อ ปลายหลัง' };
const AL_DIR = { gravity: 'ลง (แนวดิ่ง)', X: 'ตามแกน X', Y: 'ตามแกน Y', Z: 'ขึ้น (แกน Z)', local1: 'ตามแนวชิ้น (แกน 1)', local2: 'ตั้งฉากชิ้น (แกน 2)', local3: 'ตั้งฉากด้านข้าง (แกน 3)' };
const AL_WALL = { brick_mon: 'อิฐมอญ', aac: 'อิฐมวลเบา', block: 'บล็อก', rc: 'คอนกรีต', other: 'อื่นๆ' };
const AL_F6 = ['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz'];
const alNum = v => { const s = String(v === undefined || v === null ? '' : v).replace(/,/g, '').trim(); return s === '' ? NaN : Number(s); };
const alPats = () => ((S.model && S.model.loads) || {}).patterns || [];
const alOpt = (O, cur) => Object.entries(O).map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(cur) ? 'selected' : ''}>${esc(t)}</option>`).join('');
const alPatOpt = cur => alPats().map(p => `<option ${p.id === cur ? 'selected' : ''}>${esc(p.id)}</option>`).join('');

// ------------------------------------------------------------------ เก็บและใส่กลับ
/** เรียกตอนเปิดโมเดล: จำของเดิมไว้ แล้วใส่ส่วนที่เคยแก้ในงานนี้กลับ */
function anOnLoad() {
  AL.src = S.model; AL.base = LoadEdit.capture(S.model); AL.past = []; AL.pick.clear(); AL.many = false; AL.gen = null; AL.filt = ''; const d = (S.boq.an || {}).edit;
  if (d) try { LoadEdit.apply(S.model, AL.base, d); } catch (e) { console.error(e); toast('ใส่น้ำหนักที่เคยแก้กลับไม่ได้ ใช้ค่าจากไฟล์โมเดล'); LoadEdit.apply(S.model, AL.base, null); }
}
const alEdited = () => !!(S.boq.an && S.boq.an.edit);
function alSave() { const d = LoadEdit.diff(AL.base, S.model); LoadEdit.mark(S.model, AL.base); if (d) S.boq.an = Object.assign(S.boq.an || {}, { edit: d }); else if (S.boq.an) { delete S.boq.an.edit; if (!Object.keys(S.boq.an).length) delete S.boq.an; } AN.out.model = null; if (S.model.meta && S.model.meta.built) S.vGeo = true; autosave(); btSoon(); }
/** แก้โมเดลด้วย fn แล้วคำนวณและวาดใหม่ · fn คืนข้อความ = ไม่รับค่านั้น */
function alEdit(fn, msg) {
  const old = JSON.stringify((S.boq.an || {}).edit || null), m = S.model; m.loads = m.loads || {}; for (const k of ['patterns', 'area_loads', 'member_loads']) m.loads[k] = m.loads[k] || []; m.combos = m.combos || []; m.materials = m.materials || [];
  const err = fn(m); if (typeof err === 'string') { LoadEdit.apply(m, AL.base, JSON.parse(old)); toast(err); alLater(); return false; }
  alSave(); if (JSON.stringify((S.boq.an || {}).edit || null) !== old) AL.past.push(old); if (AL.past.length > 50) AL.past.shift(); if (msg) toastUndo(msg, alUndo); alLater(); return true;
}
function alUndo() { if (!AL.past.length) return; LoadEdit.apply(S.model, AL.base, JSON.parse(AL.past.pop())); alSave(); alLater(); }
const alLater = () => setTimeout(() => { if ($('#page-analysis.active')) anRedraw(); }, 0);

// ------------------------------------------------------------------ แผงกำหนดค่า
/** น้ำหนักที่ระบบคิดให้ (ลม ผนัง และบันไดของอาคารที่สร้างในเว็บ) แก้ที่ต้นทาง ไม่แก้รายบรรทัด */
const alMade = x => x.id.startsWith('ML-WD-') || (geCan() && ((x.source === 'wall' && !x.wall && !!x.src) || BuildStair.OWN.test(x.id)));
function alHtml() {
  const m = S.model, L = m.loads || {}, n = [(m.materials || []).length, alPats().length, (L.area_loads || []).length + (L.member_loads || []).length + (L.node_loads || []).length, (m.combos || []).length], T = { mat: 'วัสดุ', pat: 'กรณีน้ำหนัก', ...(geCan() ? { roof: 'หลังคาเหล็ก' } : {}), gen: geCan() ? 'ผนังและลม' : 'สร้างจากโมเดลและลม', load: 'น้ำหนักที่ใส่', combo: 'ชุดตัวคูณ' }; if (geCan()) T.foot = 'ฐานราก'; else if (AL.tab === 'foot' || AL.tab === 'roof') AL.tab = 'mat';
  return `<details class="card an-edit an-set" data-k="set" ${AL.open ? 'open' : ''}><summary><b>กำหนดวัสดุและน้ำหนัก</b><span class="hint">วัสดุ ${n[0]} · กรณีน้ำหนัก ${n[1]} · น้ำหนัก ${an0(n[2])} รายการ · ชุดตัวคูณ ${n[3]}</span>${alEdited() ? '<span class="pill warn">แก้จากไฟล์โมเดล</span>' : ''}</summary>
    ${alEdited() || AL.past.length ? `<div class="btn-row"><button class="btn small" id="al-undo" ${AL.past.length ? '' : 'disabled'}>เลิกทำ</button><button class="btn small" id="al-reset" ${alEdited() ? '' : 'disabled'}>คืนค่าจากไฟล์โมเดล</button><button class="btn small" id="al-dl">ดาวน์โหลดโมเดลที่แก้แล้ว</button></div>${alEdited() ? `<p class="hint">ค่าที่แก้จำไว้กับงานนี้ ไฟล์โมเดลเดิมไม่เปลี่ยน${dsgHasSap(m) ? ' · ผล SAP ในโมเดลเป็นของค่าเดิม แท็บออกแบบจึงใช้แรงจากหน้านี้แทน' : ''}${m.quantities && m.quantities.stale ? ' · กำลังวัสดุเปลี่ยน ปริมาณและราคาใน BOQ ยังเป็นของวัสดุเดิม ต้องถอดปริมาณใหม่' : ''}</p>` : ''}` : ''}
    <div class="an-tabs" role="group" aria-label="สิ่งที่กำหนด">${Object.entries(T).map(([k, t], i) => `<button class="btn small ${AL.tab === k ? 'on' : ''}" data-alt="${k}" aria-pressed="${AL.tab === k}">${i + 1} ${t}</button>`).join('')}</div><div id="al-body">${{ mat: alMatHtml, pat: alPatHtml, gen: geCan() ? blPanelHtml : alGenHtml, load: alLoadHtml, combo: alComboHtml, foot: ftPanelHtml, roof: rfPanelHtml }[AL.tab]()}</div></details>`;
}
const alIn = (key, v, ph, label, w) => `<input data-al="${esc(key)}" value="${esc(v === undefined || v === null ? '' : v)}" ${ph !== undefined && ph !== '' ? `placeholder="${esc(ph)}"` : ''} aria-label="${esc(label)}" ${w ? '' : 'inputmode="decimal"'}>`;
const alDel = (key, label) => `<button class="btn small" data-ald="${esc(key)}" aria-label="ลบ ${esc(label)}">ลบ</button>`;
const alTbl = (head, rows) => `<div class="table-wrap"><table class="boq"><thead><tr>${head.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;

function alSecUse() {   // หน้าตัดที่โครงสร้างใช้ → { mat, n, conc }
  const o = {}, K = Object.fromEntries((S.model.sections || []).map(s => [s.id, s.kind])); for (const x of S.model.members || []) { if (x.type === 'stiffener' || x.type === 'lintel') continue; const q = o[x.section] = o[x.section] || { mat: x.material || '', n: 0, conc: /^rc_/.test(K[x.section] || '') }; q.n++; } return o;
}
function alMatHtml() {
  const M = S.model.materials || [], U = alSecUse(), used = id => Object.values(U).reduce((s, q) => s + (q.mat === id ? q.n : 0), 0);
  const row = x => {
    const c = x.kind === 'concrete', st = x.kind === 'steel' || x.kind === 'cold_formed', E0 = c ? 15100 * Math.sqrt(RcWsd.fcCyl(x)) : 2.04e6, E = x.E || E0, nu = x.nu === undefined ? (c ? 0.2 : 0.3) : x.nu, k = f => `mat|${x.id}|${f}`, nm = f => `${f} ของวัสดุ ${x.id}`;
    return `<tr><td><b>${esc(x.id)}</b><div class="hint">${esc(AL_MAT[x.kind] || x.kind)}${x.grade ? ' ' + esc(x.grade) : ''} · ใช้ ${used(x.id)} ชิ้น</div></td><td>${c || st ? alIn(k('unit_weight'), x.unit_weight, c ? 2400 : 7850, nm('หน่วยน้ำหนัก')) : '-'}</td><td>${c || st ? alIn(k('E'), x.E, an0(E0), nm('โมดูลัส E')) : '-'}</td><td>${c || st ? alIn(k('nu'), x.nu, c ? 0.2 : 0.3, nm('อัตราส่วนปัวซอง')) : '-'}</td><td class="r">${c || st ? an0(E / (2 * (1 + nu))) : '-'}</td>
      <td>${c ? alIn(k('fc'), x.fc, '', nm("f'c")) + `<select data-al="${esc(k('specimen'))}" aria-label="ตัวอย่างทดสอบของวัสดุ ${esc(x.id)}">${alOpt({ cube: 'ลูกบาศก์', cylinder: 'ทรงกระบอก' }, x.specimen || 'cube')}</select>` : '-'}</td><td>${c ? '-' : alIn(k('fy'), x.fy, 'ไม่ระบุ', nm('fy'))}</td><td>${used(x.id) || M.length < 2 ? '' : alDel('mat|' + x.id, x.id)}</td></tr>`;
  };
  const same = q => M.filter(x => (q.conc ? x.kind === 'concrete' : x.kind === 'steel' || x.kind === 'cold_formed'));
  return `<p class="hint">ช่องที่เว้นว่างใช้ค่าสีจางในช่อง · E ของคอนกรีตคิดจาก 15,100√f'c (ทรงกระบอก) ถ้าไม่กรอก · แท็บออกแบบใช้ f'c จากตารางนี้ ส่วน fy ของเหล็กตั้งที่เกณฑ์ในแท็บออกแบบ</p>
    ${alTbl(['วัสดุ', 'หน่วยน้ำหนัก (กก./ลบ.ม.)', 'E (กก./ตร.ซม.)', 'ปัวซอง ν', 'G (กก./ตร.ซม.)', "f'c (กก./ตร.ซม.)", 'fy (กก./ตร.ซม.)', ''], M.map(row))}
    <div class="btn-row"><button class="btn small" data-aladd="concrete">เพิ่มคอนกรีต</button><button class="btn small" data-aladd="steel">เพิ่มเหล็ก</button></div>
    <details data-k="secmat"><summary>หน้าตัดใช้วัสดุใด (${Object.keys(U).length})</summary>${alTbl(['หน้าตัด', 'จำนวนชิ้น', 'วัสดุ'], Object.entries(U).map(([id, q]) => `<tr><td><b>${esc(id)}</b></td><td class="r">${q.n}</td><td><select data-al="sec|${esc(id)}|mat" aria-label="วัสดุของหน้าตัด ${esc(id)}">${same(q).some(x => x.id === q.mat) ? '' : `<option selected value="">${esc(q.mat || 'ไม่ระบุ')}</option>`}${same(q).map(x => `<option ${x.id === q.mat ? 'selected' : ''}>${esc(x.id)}</option>`).join('')}</select></td></tr>`))}</details>`;
}
function alPatHtml() {
  const L = S.model.loads || {}, o = AN.out.model, R = o && o.R, cnt = id => ['area_loads', 'member_loads', 'node_loads'].reduce((s, k) => s + (L[k] || []).filter(x => x.pattern === id).length, 0) + ((L.wind || {}).zones || []).filter(z => z.pattern === id).length, P = alPats(), sw = P.reduce((s, p) => s + (+p.self_weight || 0), 0);
  return `${P.length && !sw ? '<p><span class="pill warn">ยังไม่คิดน้ำหนักตัวเอง</span> ใส่ตัวคูณ 1 ในกรณีน้ำหนักตัวเอง</p>' : sw > 1 ? `<p><span class="pill warn">ตรวจตัวคูณ</span> ตัวคูณน้ำหนักตัวเองรวมทุกกรณีเป็น ${sw} อาจนับน้ำหนักโครงสร้างซ้ำ</p>` : ''}
    ${P.length ? alTbl(['ชื่อ', 'ชนิด', 'ตัวคูณน้ำหนักตัวเอง', 'รายการที่ใส่', 'รวมลง (กก.)', ''], P.map(p => { const b = R && !o.selfOnly && R.balance[p.id]; return `<tr><td>${alIn(`pat|${p.id}|id`, p.id, '', 'ชื่อกรณี ' + p.id, 1)}</td><td><select data-al="pat|${esc(p.id)}|kind" aria-label="ชนิดของกรณี ${esc(p.id)}">${alOpt(AL_KIND, p.kind)}</select></td><td>${alIn(`pat|${p.id}|self_weight`, p.self_weight ? +p.self_weight : '', 0, 'ตัวคูณน้ำหนักตัวเองของ ' + p.id)}</td><td class="r">${an0(cnt(p.id))}</td><td class="r">${b ? an0(-b.applied[2]) : '-'}</td><td>${alDel('pat|' + p.id, p.id)}</td></tr>`; })) : '<p class="hint">ยังไม่มีกรณีน้ำหนัก เพิ่มเองที่นี่ หรือไปที่ "สร้างจากโมเดลและลม"</p>'}
    <div class="btn-row"><button class="btn small" data-aladd="pat">เพิ่มกรณีน้ำหนัก</button></div>`;
}
/** ข้อมูลน้ำหนักวัสดุและตารางลม โหลดเมื่อเปิดหัวข้อนี้ครั้งแรก */
async function alData() {
  if (AL.data) return; try { const g = async f => { const r = await fetch('../tools/' + f); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }; const [lib, tables] = await Promise.all([g('unit_weights.json'), g('wind_1311.json')]); AL.data = { lib, tables }; } catch (e) { AL.data = { err: 'โหลดตารางน้ำหนักและลมไม่ได้ ตรวจอินเทอร์เน็ตแล้วเปิดหน้าใหม่' }; }
  if ($('#page-analysis.active') && (AL.tab === 'gen' || AL.tab === 'roof' || $('#an-body [data-gm]') || $('.bl-side'))) anRedraw();
}
function alG() {   // ค่าที่กรอกในหัวข้อสร้างจากโมเดล
  if (AL.gen) return AL.gen; const w = ((S.model.loads || {}).wind || {}).input, k = (S.boq.an || {}).gen || {}; return (AL.gen = { on: !!w, V50: w ? w.V50 : '', terrain: w ? w.terrain : '', Iw: w ? w.Iw : '', cpi_case: w ? w.cpi_case : '', src: w, wallW: Object.assign({}, k.wallW), roofW: Object.assign({}, k.roofW), rep: '' });
}
function alGenHtml() {
  const D = AL.data; if (!D) { alData(); return '<p class="hint">กำลังโหลดตารางน้ำหนักวัสดุและลม…</p>'; } if (D.err) return `<p><span class="pill err">ผิดพลาด</span> ${esc(D.err)}</p>`;
  const g = alG(), why = LoadGen.windWhy(S.model), q = LoadGen.run(S.model, { lib: D.lib, wallW: g.wallW, roofW: g.roofW }), old = LoadEdit.foreign(S.model), fix = +g.V50 === 25, odd = (S.model.roofs || []).filter(r => !RoofPlane.planes(r).length);
  const miss = q.miss.map(x => `<tr><td><b>${x.on === 'roof' ? 'วัสดุมุงหลังคา ' + esc(x.key) : `ผนัง${esc(AL_WALL[x.kind] || x.kind)}${x.t ? ' หนา ' + x.t + ' ม.' : ''}`}</b><div class="hint">${esc((x.ids.length > 6 ? x.ids.slice(0, 6).join(', ') + ` และอีก ${x.ids.length - 6}` : x.ids.join(', ')) + (x.what ? ' · ' + x.what.slice(0, 60) : ''))}</div></td><td>${alIn(`gen|${x.on}W|${x.key}`, x.on === 'roof' ? g.roofW[x.key] : g.wallW[x.key], 'ไม่คิด', 'น้ำหนัก กก./ตร.ม. ของ ' + x.key)}</td></tr>`);
  for (const k in g.roofW) if (g.roofW[k] > 0 && !q.miss.some(x => x.on === 'roof' && x.key === k)) miss.push(`<tr><td><b>วัสดุมุงหลังคา ${esc(k)}</b></td><td>${alIn(`gen|roofW|${k}`, g.roofW[k], 'ไม่คิด', 'น้ำหนัก กก./ตร.ม. ของ ' + k)}</td></tr>`);
  return `<p class="hint">ระบบคิดจากโมเดลให้: แผ่นมุง ฝ้าใต้จันทัน และผนังที่อยู่บนคาน (หักช่องเปิด) เป็นน้ำหนักวัสดุ · น้ำหนักจรหลังคา ${D.lib.live.roof.value} กก./ตร.ม. · พื้นชั้นลอยใส่น้ำหนักรายแผ่นที่หัวข้อ "น้ำหนักที่ใส่"</p>
    ${miss.length ? `<h4>วัสดุที่ยังไม่มีน้ำหนักในคลัง</h4><p class="hint">กรอกเฉพาะรายการที่เป็นน้ำหนักจริงบนคาน เว้นว่างได้ถ้าเป็นวงกบหรือชิ้นที่คิดไว้แล้ว</p>${alTbl(['รายการ', 'น้ำหนัก (กก./ตร.ม.)'], miss)}` : ''}
    ${odd.length ? `<p><span class="pill warn">หลังคา ${esc(odd.map(r => r.id).join(', '))}</span> ไม่มีข้อมูลผืนหลังคา ยังกระจายน้ำหนักลงแปหรือจันทันอัตโนมัติไม่ได้ ต้องใส่น้ำหนักบนแปหรือจันทันเอง</p>` : ''}
    <h4>ลม (มยผ.1311 วิธีตารางอาคารเตี้ย)</h4>${why ? `<p class="hint">${esc(why)}${(S.model.loads || {}).wind || alPats().some(p => p.kind === 'wind') ? ' · ลมที่มีอยู่ในโมเดลจะไม่ถูกแก้' : ' · ใส่ลมเองได้ที่น้ำหนักบนชิ้น'}</p>` : `<label class="ck"><input type="checkbox" id="al-won" ${g.on ? 'checked' : ''}> คิดแรงลม</label>${g.on ? `<div class="form-grid">
      <label>ความเร็วลมอ้างอิง V50 (ม./วินาที)<select data-al="gen|V50">${alOpt({ '': 'เลือก', 25: '25 (กลุ่ม 1 เช่น อุดรธานี)', 27: '27 (กลุ่ม 2)', 29: '29 (กลุ่ม 3)', 30: '30 (กลุ่ม 4)' }, g.V50)}</select></label>
      <label>สภาพภูมิประเทศ<select data-al="gen|terrain" ${fix ? 'disabled' : ''}>${alOpt({ '': 'เลือก', A: 'A โล่ง', B: 'B ชานเมืองหรือมีสิ่งกีดขวาง' }, fix ? 'A' : g.terrain)}</select>${fix ? '<span class="hint">V50 25 ใช้ A ตาม มยผ.1311 ข้อ 2.4.1</span>' : ''}</label>
      <label>ความสำคัญ Iw<select data-al="gen|Iw">${alOpt({ '': 'เลือก', 1: '1.0 อาคารทั่วไป', 1.15: '1.15 โรงเรียน ที่ชุมนุมคน' }, g.Iw)}</select></label>
      <label>ช่องเปิดของอาคาร<select data-al="gen|cpi_case">${alOpt({ '': 'เลือก', 1: 'กรณี 1 ปิดมิดชิด แทบไม่มีช่องเปิด', 2: 'กรณี 2 มีช่องเปิด แต่ปิดได้ตอนพายุ', 3: 'กรณี 3 มีช่องใหญ่ที่ปิดไม่ได้' }, g.cpi_case)}</select></label></div>` : ''}`}
    ${old.length ? `<fieldset class="al-old"><legend>โมเดลมีน้ำหนักวัสดุหรือน้ำหนักจรหลังคาอยู่แล้ว ${an0(old.length)} รายการ</legend><label class="ck"><input type="radio" name="al-old" value="all" ${g.old === 'all' ? 'checked' : ''}> ลบของเดิมแล้วใช้ที่สร้างใหม่${odd.length ? ' (น้ำหนักหลังคาเดิมจะหาย และระบบยังสร้างแทนไม่ได้)' : ''}</label><label class="ck"><input type="radio" name="al-old" value="keep" ${g.old === 'keep' ? 'checked' : ''}> เก็บของเดิมไว้ด้วย (ระวังนับซ้ำ)</label></fieldset>` : ''}
    <div class="btn-row"><button class="btn primary" id="al-gen">สร้างน้ำหนักจากโมเดล</button><span class="hint">น้ำหนักที่ระบบเคยสร้างจะคิดใหม่ น้ำหนักที่ใส่เองยังอยู่</span></div>${g.rep}`;
}
async function alGenRun() {
  const g = alG(), D = AL.data, m = S.model, why = LoadGen.windWhy(m), old = LoadEdit.foreign(m); let wind = null;
  if (old.length && !g.old) return toast('เลือกก่อนว่าจะลบหรือเก็บน้ำหนักเดิม');
  if (!why && g.on) { const T = +g.V50 === 25 ? 'A' : g.terrain; if (!g.V50 || !T || !g.Iw || !g.cpi_case) return toast('กรอกข้อมูลลมให้ครบ 4 ช่อง หรือเอาเครื่องหมาย "คิดแรงลม" ออก'); wind = { V50: +g.V50, terrain: T, Iw: +g.Iw, cpi_case: +g.cpi_case, status: 'user', by: 'กรอกในหน้าวิเคราะห์' }; const w = g.src; if (w && ['V50', 'Iw', 'cpi_case'].every(k => +w[k] === wind[k]) && w.terrain === T) wind = w; }
  let q; try { q = LoadGen.run(m, { lib: D.lib, tables: D.tables, wind, wallW: g.wallW, roofW: g.roofW }); } catch (e) { return uiTell(e.message); }
  const L = q.loads, kg = L.member_loads.reduce((s, x) => s + x.value[0] * (x.at[1] - x.at[0]), 0), nw = L.patterns.filter(p => p.kind === 'wind').length;
  g.rep = `<div class="al-rep"><p><span class="pill ok">สร้างแล้ว</span> หลังคา ${L.area_loads.length} รายการ · ผนังลงคาน ${L.member_loads.length} ช่วง รวม ${an0(kg)} กก. · ลม ${nw} กรณี</p><ul>${[...q.warn, ...q.notes].filter(t => !/ยังไม่มีข้อมูลลม/.test(t)).map(t => `<li>${esc(t.replace(/ \(loads\.[^)]*\)/, ''))}</li>`).join('')}</ul></div>`;
  await uiBusy('กำลังสร้างน้ำหนักและคำนวณใหม่…', () => { alEdit(x => { LoadEdit.merge(x, q, { replaceAll: g.old === 'all', wind: why ? 'keep' : 'set', std: LoadGen.stdCombos }); }, 'สร้างน้ำหนักจากโมเดลแล้ว'); }); g.old = ''; g.src = wind || g.src;
}
const alText = x => { const v = x.value, d = AL_DIR[x.dir || 'gravity'] || x.dir; return x.force ? x.force.map((f, i) => (f ? `${AL_F6[i]} ${an0(f)}` : '')).filter(Boolean).join(' · ') + ` ที่จุด ${x.node}` : x.kind === 'point' ? `แรงจุด ${an0(+v)} กก. ที่ ${(+x.at || 0).toFixed(2)} ม. · ${d}` : x.kind === 'trapezoid' ? `${v[0] === v[1] ? an1(+v[0]) : an1(+v[0]) + ' ถึง ' + an1(+v[1])} กก./ม. ช่วง ${(x.at ? +x.at[0] : 0).toFixed(2)}–${x.at && x.at[1] !== undefined && x.at[1] !== null ? (+x.at[1]).toFixed(2) : 'ปลาย'} ม. · ${d}` : `${an1(+v)} กก./ม. ทั้งชิ้น · ${d}`; };
/** ช่องแก้ขนาดของน้ำหนัก 1 รายการ */
const alVal = x => (x.force ? AL_F6.map((n, i) => `<label class="al-f">${n}${alIn(`node|${x.id}|${i}`, x.force[i], 0, `${n} ของ ${x.id}`)}</label>`).join('') : Array.isArray(x.value) ? [0, 1].map(i => alIn(`mem|${x.id}|${i}`, x.value[i], '', (i ? 'ขนาดปลายช่วง ' : 'ขนาดต้นช่วง ') + x.id)).join('') : alIn(`mem|${x.id}|v`, x.value, '', 'ขนาดของ ' + x.id));
/** พื้นลอย: น้ำหนักวัสดุและน้ำหนักจรรายแผ่น ระบบกระจายลงคานให้ (lib/slabload.js) */
const alSlabs = () => (S.model.slabs || []).filter(s => s.kind !== 'ground');
function alSlabHtml() {
  const F = alSlabs(); if (!F.length) return ''; const mt = Object.fromEntries((S.model.materials || []).map(x => [x.id, x])), o = AN.out.model, R = (o && o.b && o.b.slabs) || {}, sw = alPats().reduce((t, p) => t + (+p.self_weight || 0), 0) || (alPats().length ? 0 : 1);
  const area = P => Math.abs(P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2, val = (s, k) => { const v = LoadEdit.slabLoad(S.model, s.id, k); return v === null ? '' : v; };
  const row = s => { const r = R[s.id], A = area(s.polygon), st = !r ? '' : r.area < 0.5 * A ? ['err', 'ยังไม่ลงคาน'] : r.why.length ? ['warn', 'ตรวจ'] : ['ok', 'ลงคานแล้ว'];
    return `<tr><td><b>${esc(s.id)}</b><div class="hint">${esc([s.mark, s.storey || s.level, s.use].filter(Boolean).join(' · '))}</div>${st ? `<span class="pill ${st[0]}">${st[1]}</span>` : ''}${r && r.why.length ? `<div class="hint">${esc(r.why.join(' · '))}</div>` : ''}</td><td class="r">${A.toFixed(2)}</td><td class="r">${an0(s.t * ((mt[s.material] || {}).unit_weight || 2400) * sw)}<div class="hint">หนา ${(s.t * 100).toFixed(0)} ซม.</div></td><td>${alIn(`slab|${s.id}|super_dead`, val(s, 'super_dead'), 0, 'น้ำหนักวัสดุปูของพื้น ' + s.id)}</td><td>${alIn(`slab|${s.id}|live`, val(s, 'live'), 0, 'น้ำหนักจรของพื้น ' + s.id)}</td></tr>`; };
  const all = F.length > 1 ? [`<tr><td><b>ทุกแผ่น</b><div class="hint">กรอกแล้วแทนค่าเดิมทั้ง ${F.length} แผ่น</div></td><td></td><td></td><td>${alIn('slab|*|super_dead', '', 'กรอกครั้งเดียว', 'น้ำหนักวัสดุปูของพื้นทุกแผ่น')}</td><td>${alIn('slab|*|live', '', 'กรอกครั้งเดียว', 'น้ำหนักจรของพื้นทุกแผ่น')}</td></tr>`] : [];
  return `<h4>พื้นชั้นลอย (${F.length} แผ่น)</h4><p class="hint">ระบบกระจายลงคานรอบแผ่นให้ น้ำหนักตัวเองของพื้นคิดจากความหนา · แผ่นที่ยาวไม่เกิน 2 เท่าของด้านสั้นลงคานทั้งสี่ด้าน แผ่นที่ยาวกว่านั้นและพื้นสำเร็จรูปลงคานสองด้าน · ถ้าเคยใส่น้ำหนักพื้นบนคานไว้เอง ให้ลบออกก่อน จะได้ไม่นับซ้ำ</p>
    ${alTbl(['พื้น', 'พื้นที่ (ตร.ม.)', 'น้ำหนักตัวเอง (กก./ตร.ม.)', 'วัสดุปู ฝ้า (กก./ตร.ม.)', 'น้ำหนักจร (กก./ตร.ม.)'], [...all, ...F.map(row)])}`;
}
function alLoadHtml() {
  const L = S.model.loads || {}, roofs = (S.model.roofs || []).map(r => r.id), f = AL.filt, all = [...(L.member_loads || []), ...(L.node_loads || [])].filter(x => (geCan() && alMade(x) && !x.id.startsWith('ML-WD-') ? false : f ? x.pattern === f : !alMade(x))), cap = AL.all ? all.length : 60, up = new Set((S.model.slabs || []).map(s => s.id)), A = (L.area_loads || []).filter(x => (!f || x.pattern === f) && !x.targets.every(t => up.has(t)));
  return `<div class="an-bar"><label>แสดงกรณี<select id="al-filt"><option value="">ทุกกรณี</option>${alPatOpt(f)}</select></label></div>
    ${alSlabHtml()}<h4>น้ำหนักแผ่บนหลังคา</h4>${A.length ? alTbl(['ลงที่', 'กรณี', 'ขนาด (กก./ตร.ม.)', 'ลงบน', 'คิดต่อ', ''], A.map(x => `<tr><td><b>${esc(x.targets.join(', '))}</b><div class="hint">${esc(x.ref || x.note || '')}</div></td><td><select data-al="area|${esc(x.id)}|pattern" aria-label="กรณีของ ${esc(x.id)}">${alPatOpt(x.pattern)}</select></td><td>${alIn(`area|${x.id}|value`, x.value, '', 'ขนาดของ ' + x.id)}</td><td><select data-al="area|${esc(x.id)}|on" aria-label="ลงบนชิ้นใด">${alOpt({ '': 'แป', rafter: 'จันทัน' }, x.on === 'rafter' ? 'rafter' : '')}</select></td><td><select data-al="area|${esc(x.id)}|per" aria-label="คิดต่อพื้นที่ใด" ${(alPats().find(p => p.id === x.pattern) || {}).kind === 'roof_live' ? 'disabled title="น้ำหนักจรหลังคาคิดต่อพื้นที่ราบเสมอ"' : ''}>${alOpt({ '': 'พื้นที่ลาด', plan: 'พื้นที่ราบ' }, x.per === 'plan' || (alPats().find(p => p.id === x.pattern) || {}).kind === 'roof_live' ? 'plan' : '')}</select></td><td>${alDel('area|' + x.id, x.id)}</td></tr>`)) : '<p class="hint">ยังไม่มี</p>'}
    ${roofs.length ? '<div class="btn-row"><button class="btn small" data-aladd="area">เพิ่มน้ำหนักบนหลังคา</button></div>' : ''}
    <h4>น้ำหนักบนชิ้นส่วนและจุดต่อ</h4><p class="hint">เพิ่มใหม่: แตะชิ้นในภาพด้านล่าง แล้วใส่ที่ช่อง "น้ำหนักบนชิ้นนี้"</p>
    ${all.length ? alTbl(['ชิ้น', 'กรณี', 'รายละเอียด', 'ขนาด', ''], all.slice(0, cap).map(x => `<tr><td>${x.member ? `<button class="btn small" data-algo="${esc(x.member)}">${esc(x.member)}</button>` : 'จุด ' + esc(x.node)}</td><td>${esc(x.pattern)}</td><td>${esc(alText(x))}<div class="hint">${esc(x.ref || x.note || '')}</div></td><td class="al-v">${alVal(x)}</td><td>${alDel((x.force ? 'node|' : 'mem|') + x.id, x.id)}</td></tr>`)) : '<p class="hint">ยังไม่มี</p>'}${all.length > cap ? `<div class="btn-row"><button class="btn small" id="al-all">แสดงทั้งหมด ${an0(all.length)} รายการ</button></div>` : ''}`;
}
function alComboHtml() {
  const C = S.model.combos || [], P = alPats(); if (!P.length) return '<p class="hint">เพิ่มกรณีน้ำหนักก่อน</p>'; const eq = P.filter(p => ['seismic', 'other'].includes(p.kind)).map(p => p.id);
  return `<p class="hint">เขียนสูตรได้ตรงๆ เช่น <b>DL + SDL + 0.75 LR</b> ใช้ชื่อกรณีน้ำหนักที่มีอยู่ · การออกแบบในเว็บใช้หน่วยแรงใช้งาน (WSD)</p>
    ${C.length ? alTbl(['ชื่อ', 'สูตร', ''], C.map(c => `<tr><td>${alIn(`combo|${c.id}|id`, c.id, '', 'ชื่อชุดตัวคูณน้ำหนักบรรทุก ' + c.id, 1)}</td><td class="al-x">${alIn(`combo|${c.id}|f`, LoadEdit.fmtCombo(c.factors), '', 'สูตรของชุดตัวคูณน้ำหนักบรรทุก ' + c.id, 1)}</td><td>${alDel('combo|' + c.id, c.id)}</td></tr>`)) : '<p class="hint">ยังไม่มีชุดตัวคูณน้ำหนักบรรทุก</p>'}
    <div class="btn-row"><button class="btn small" data-aladd="combo">เพิ่มชุดตัวคูณ</button><button class="btn small" id="al-std">เติมชุดมาตรฐานที่ยังไม่มี</button><span class="hint">D, D+L, D+Lr, D+W, D+0.75(L+Lr+W), 0.6D+W${eq.length ? ` · ไม่รวม ${esc(eq.join(', '))} ต้องเพิ่มเอง` : ''}</span></div>`;
}

// ------------------------------------------------------------------ รับค่าจากแผง
function alBind() {
  const box = $('.an-set'); if (!box) return; blPanelBind(); ftPanelBind(); rfPanelBind(); box.ontoggle = () => { AL.open = box.open; }; const on = (id, f) => { const b = $('#' + id); if (b) b.onclick = f; };
  $$('.an-set [data-alt]').forEach(b => b.onclick = () => { AL.tab = b.dataset.alt; alPanel(); });
  on('al-undo', alUndo); on('al-dl', () => download(S.modelName.replace(/(\.bm)?\.json$/, '') + '.bm.json', JSON.stringify(S.model, null, 1)));
  on('al-reset', async () => { if (await uiAsk('คืนวัสดุ น้ำหนัก ชุดตัวคูณน้ำหนักบรรทุก' + (geCan() ? ' และโครงสร้าง' : '') + 'เป็นค่าจากไฟล์โมเดล?\nค่าที่แก้ในหน้านี้จะหายทั้งหมด', { ok: 'คืนค่า', danger: true })) { AL.past.push(JSON.stringify(S.boq.an.edit)); LoadEdit.apply(S.model, AL.base, null); alSave(); AL.gen = null; toastUndo('คืนค่าจากไฟล์โมเดลแล้ว', alUndo); alLater(); } });
  on('al-gen', alGenRun); on('al-all', () => { AL.all = true; alPanel(); }); on('al-std', () => { const n = (S.model.combos || []).length; alEdit(m => { const h = new Set(m.combos.map(c => c.id)); LoadGen.stdCombos(alPats()).forEach(c => { if (!h.has(c.id)) m.combos.push(c); }); }); toast(`เพิ่มชุดตัวคูณน้ำหนักบรรทุก ${S.model.combos.length - n} ชุด`); });
  const w = $('#al-won'); if (w) w.onchange = () => { alG().on = w.checked; alPanel(); }; const f = $('#al-filt'); if (f) f.onchange = () => { AL.filt = f.value; AL.all = false; alPanel(); }; $$('.an-set [name=al-old]').forEach(r => r.onchange = () => { alG().old = r.value; });
  $$('.an-set [data-algo]').forEach(b => b.onclick = () => { anPick(b.dataset.algo); const s = $('#an-side'); if (s) s.scrollIntoView({ block: 'center' }); });
  $$('.an-set [data-al]').forEach(x => x.onchange = () => alSet(x.dataset.al, x.value.trim())); $$('.an-set [data-ald]').forEach(b => b.onclick = () => alRemove(b.dataset.ald)); $$('.an-set [data-aladd]').forEach(b => b.onclick = () => alAdd(b.dataset.aladd));
}
/** วาดเฉพาะแผง ไม่คำนวณใหม่ */
function alPanel() { const d = $('.an-set'); if (!d) return; const op = $$('.an-set details[data-k][open]').map(x => x.dataset.k); d.outerHTML = alHtml(); op.forEach(k => { const x = $(`.an-set details[data-k="${k}"]`); if (x) x.open = true; }); alBind(); if (typeof a11ySoon === 'function') a11ySoon(); }
function alSet(key, v) {
  const p = key.split('|'), T = p[0], id = p[1], k = p[p.length - 1], n = alNum(v), bad = 'ใส่เป็นตัวเลข';
  if (T === 'gen') { const g = alG(); if (p.length > 2) { const o = g[p[1]], q = p.slice(2).join('|'); if (v === '') delete o[q]; else if (n > 0) o[q] = n; else toast('ใส่เป็นตัวเลขมากกว่าศูนย์'); S.boq.an = Object.assign(S.boq.an || {}, { gen: { wallW: g.wallW, roofW: g.roofW } }); if (!Object.keys(g.wallW).length && !Object.keys(g.roofW).length) { delete S.boq.an.gen; if (!Object.keys(S.boq.an).length) delete S.boq.an; } autosave(); } else g[p[1]] = v; return setTimeout(alPanel, 0); }
  alEdit(m => {
    const L = m.loads, by = (A, i) => (A || []).find(x => x.id === i);
    if (T === 'mat') {
      const x = by(m.materials, id); if (k === 'specimen') { x.specimen = v; return; } if (v === '') { if (k === 'fc') return "ต้องมีค่า f'c"; delete x[k]; return; } if (!Number.isFinite(n)) return bad; if (k === 'nu' ? n < 0 || n >= 0.5 : n <= 0) return k === 'nu' ? 'อัตราส่วนปัวซองต้องอยู่ระหว่าง 0 ถึง 0.5' : 'ค่าต้องมากกว่าศูนย์';
      if (k === 'E' && n < 1e4) return 'E น้อยเกินไป หน่วยเป็น กก./ตร.ซม. เช่น คอนกรีต 218,820 เหล็ก 2,040,000'; if (k === 'unit_weight' && n < 100) return 'หน่วยน้ำหนักน้อยเกินไป หน่วยเป็น กก./ลบ.ม. เช่น คอนกรีต 2,400'; x[k] = n; return;
    }
    if (T === 'sec') { if (v) (m.members || []).forEach(x => { if (x.section === id) x.material = v; }); return; }
    if (T === 'pat') { const x = by(L.patterns, id); if (k === 'id') { const e = LoadEdit.badId(v, L.patterns.filter(q => q !== x).map(q => q.id)); if (e) return e; LoadEdit.renamePattern(m, id, v); return; } if (k === 'kind') { x.kind = v; return; } if (v === '' || n === 0) { delete x.self_weight; return; } if (!Number.isFinite(n)) return bad; x.self_weight = n === 1 ? true : n; return; }
    if (T === 'slab') { if (v !== '' && !(n >= 0)) return 'ใส่เป็นตัวเลขตั้งแต่ศูนย์ขึ้นไป'; if (v === '' && id === '*') return; LoadEdit.setSlab(m, id === '*' ? alSlabs().map(s => s.id) : [id], k, v === '' ? null : n, LoadGen.stdCombos); return; }
    if (T === 'area') { const x = by(L.area_loads, id); if (k === 'pattern') x.pattern = v; else if (k === 'value') { if (!Number.isFinite(n)) return bad; x.value = n; x.status = 'user'; } else if (v) x[k] = v; else delete x[k]; return; }
    if (T === 'mem') { const x = by(L.member_loads, id); if (!Number.isFinite(n)) return bad; if (k === 'v') x.value = n; else x.value = x.value.map((q, i) => (i === +k ? n : q)); x.status = 'user'; return; }
    if (T === 'node') { const x = by(L.node_loads, id), f = v === '' ? 0 : n; if (!Number.isFinite(f)) return bad; x.force = x.force.map((q, i) => (i === +k ? f : q)); return; }
    if (T === 'combo') { const x = by(m.combos, id); if (k === 'id') { const e = !v || /\s/.test(v) ? 'ชื่อต้องไม่ว่างและไม่มีช่องว่าง' : m.combos.some(c => c !== x && c.id === v) ? `มีชื่อ ${v} แล้ว` : ''; if (e) return e; x.id = v; return; } const q = LoadEdit.parseCombo(v, L.patterns.map(y => y.id)); if (q.err) return q.err; x.factors = q.f; delete x.ref; }
  });
}
async function alRemove(key) {
  const i = key.indexOf('|'), T = key.slice(0, i), id = key.slice(i + 1), L = S.model.loads || {};
  if (T === 'pat') { const n = ['area_loads', 'member_loads', 'node_loads'].reduce((s, k) => s + (L[k] || []).filter(x => x.pattern === id).length, 0); if (n && !(await uiAsk(`ลบกรณี ${id} พร้อมน้ำหนัก ${an0(n)} รายการ?\nชุดตัวคูณน้ำหนักบรรทุกที่ใช้กรณีนี้จะถูกปรับตาม`, { ok: 'ลบ', danger: true }))) return; }
  alEdit(m => { const cut = (o, k) => { o[k] = o[k].filter(x => x.id !== id); }; if (T === 'pat') LoadEdit.dropPattern(m, id); else if (T === 'mat') cut(m, 'materials'); else if (T === 'combo') cut(m, 'combos'); else cut(m.loads, { area: 'area_loads', mem: 'member_loads', node: 'node_loads' }[T]); }, `ลบ ${id} แล้ว`);
}
async function alAdd(T) {
  if (T === 'concrete' || T === 'steel') {
    const v = await uiDlg(T === 'steel' ? 'เพิ่มเหล็ก' : 'เพิ่มคอนกรีต', { ok: 'เพิ่ม', fields: T === 'steel' ? [{ label: 'ชื่อ', value: LoadEdit.newId(S.model.materials, 'S') }, { label: 'fy (กก./ตร.ซม.) เว้นว่างได้', value: '' }] : [{ label: 'ชื่อ', value: LoadEdit.newId(S.model.materials, 'C') }, { label: "f'c ลูกบาศก์ (กก./ตร.ซม.)", value: '' }] }); if (!v) return;
    return alEdit(m => { const id = v[0].trim(), e = LoadEdit.badId(id, m.materials.map(x => x.id)), n = alNum(v[1]); if (e) return e; if (T === 'concrete' ? !(n > 0) : v[1].trim() && !(n > 0)) return 'ใส่กำลังเป็นตัวเลขมากกว่าศูนย์'; m.materials.push(T === 'steel' ? Object.assign({ id, kind: 'steel', status: 'user' }, n > 0 ? { fy: n } : {}) : { id, kind: 'concrete', fc: n, specimen: 'cube', status: 'user' }); }, 'เพิ่มวัสดุแล้ว เลือกหน้าตัดที่ใช้ได้ในรายการด้านล่าง');
  }
  if (T === 'pat') return alEdit(m => { const P = m.loads.patterns; if (!P.length) P.push({ id: 'DL', kind: 'dead', self_weight: true }); else P.push({ id: P.some(p => p.id === 'LL') ? LoadEdit.newId(P, 'LOAD') : 'LL', kind: P.some(p => p.id === 'LL') ? 'other' : 'live' }); });
  if (T === 'combo') { const v = await uiDlg('เพิ่มชุดตัวคูณน้ำหนักบรรทุก', { ok: 'เพิ่ม', fields: [{ label: 'ชื่อ', value: LoadEdit.newId(S.model.combos, 'COMB') }, { label: 'สูตร', value: LoadEdit.fmtCombo(Object.fromEntries(alPats().filter(p => ['dead', 'super_dead'].includes(p.kind)).map(p => [p.id, 1]))) }] }); if (!v) return; return alEdit(m => { const id = v[0].trim(), q = LoadEdit.parseCombo(v[1], m.loads.patterns.map(p => p.id)); if (!id || /\s/.test(id)) return 'ชื่อต้องไม่ว่างและไม่มีช่องว่าง'; if (m.combos.some(c => c.id === id)) return `มีชื่อ ${id} แล้ว`; if (q.err) return q.err; m.combos.push({ id, method: 'WSD', factors: q.f }); }); }
  if (T === 'area') { if (!alPats().length) return toast('เพิ่มกรณีน้ำหนักก่อน'); const R = S.model.roofs, v = await uiDlg('เพิ่มน้ำหนักบนหลังคา', { ok: 'เพิ่ม', fields: [...(R.length > 1 ? [{ label: `หลังคา (${R.map(r => r.id).join(', ')})`, value: R[0].id }] : []), { label: 'กรณี (' + alPats().filter(p => p.kind !== 'wind').map(p => p.id).join(', ') + ')', value: (alPats().find(p => p.kind === 'super_dead') || alPats()[0]).id }, { label: 'ขนาด (กก./ตร.ม.)', value: '' }] }); if (!v) return; const [r, p, w] = R.length > 1 ? v : [R[0].id, ...v]; return alEdit(m => { if (!R.some(x => x.id === r.trim())) return 'ไม่พบหลังคา ' + r; if (!alPats().some(x => x.id === p.trim())) return 'ไม่พบกรณี ' + p; if (!Number.isFinite(alNum(w))) return 'ใส่ขนาดเป็นตัวเลข'; m.loads.area_loads.push({ id: LoadEdit.newId(m.loads.area_loads, 'AL-U-'), pattern: p.trim(), targets: [r.trim()], value: alNum(w), status: 'user' }); }); }
}

// ------------------------------------------------------------------ น้ำหนักบนชิ้นที่เลือก
const alIds = () => (AL.many ? [...AL.pick] : AN.sel ? [AN.sel] : []);
function alPickTap(id) { if (!id) return; if (AL.pick.has(id)) AL.pick.delete(id); else AL.pick.add(id); AN.v.set({ many: AL.pick }); anSide(); }
function alSideHtml() {
  const ids = alIds(), L = S.model.loads || {}, f = AL.form, P = alPats(), o = anNow(), one = ids.length === 1 && o.R ? o.R.r.frames[ids[0]] : null, sel = P.some(p => p.id === f.pat) ? f.pat : (f.pat = (P.find(p => p.kind === 'super_dead') || P[0] || {}).id || '');
  const N = one ? new Set([one.i, one.j]) : null, mine = one ? [...(L.member_loads || []).filter(x => x.member === ids[0] && !alMade(x)), ...(L.node_loads || []).filter(x => N.has(x.node))] : [], src = new Set((L.member_loads || []).filter(x => !alMade(x)).map(x => x.id)), auto = {}; if (one) o.b.model.loads.forEach(q => { if (q.frame === ids[0] && !(q.src && src.has(q.src))) auto[q.case] = (auto[q.case] || 0) + (q.P !== undefined ? q.P : (q.wa + q.wb) / 2 * (q.b - q.a)); });
  const inp = (k, t, ph) => `<label>${t}<input inputmode="decimal" data-alf="${k}" value="${esc(f[k] === undefined ? '' : f[k])}" ${ph ? `placeholder="${ph}"` : ''}></label>`, nd = f.kind === 'i' || f.kind === 'j';
  return `${blSideHtml(ids)}<div class="al-side"><h3>น้ำหนักบน${ids.length > 1 ? `ชิ้นที่เลือก ${ids.length} ชิ้น` : 'ชิ้นนี้'}</h3>${mine.length ? `<ul class="al-list">${mine.map(x => `<li><span><b>${esc(x.pattern)}</b> ${esc(alText(x))}</span>${alDel((x.force ? 'node|' : 'mem|') + x.id, x.id)}</li>`).join('')}</ul>` : ''}${Object.keys(auto).length ? `<p class="hint">จากพื้น ผนัง หลังคา และลม (รวม กก.): ${Object.entries(auto).slice(0, 6).map(([k, v]) => `${esc(k)} ${an0(v)}`).join(' · ')}${Object.keys(auto).length > 6 ? ` และอีก ${Object.keys(auto).length - 6} กรณี` : ''}</p>` : ''}
    ${!ids.length ? '<p class="hint">แตะหลายชิ้นในภาพ แล้วใส่น้ำหนักพร้อมกัน</p>' : !P.length ? '<p class="hint">เพิ่มกรณีน้ำหนักก่อน ที่ "กำหนดวัสดุและน้ำหนัก"</p>' : `<div class="al-form"><label>กรณี<select data-alf="pat">${alPatOpt(sel)}</select></label><label>แบบ<select data-alf="kind">${alOpt(AL_LOAD, f.kind)}</select></label>${nd ? AL_F6.map((n, i) => inp(n, `${n} (${i < 3 ? 'กก.' : 'กก.-ม.'})`, '0')).join('') : `<label>ทิศ<select data-alf="dir">${alOpt(AL_DIR, f.dir)}</select></label>${inp('v', f.kind === 'trapezoid' ? 'ขนาดต้นช่วง' : 'ขนาด')}${f.kind === 'trapezoid' ? inp('v2', 'ขนาดปลายช่วง', 'เท่าต้นช่วง') + inp('a', 'จากระยะ (ม.)', '0') + inp('b', 'ถึงระยะ (ม.)', 'สุดชิ้น') : f.kind === 'point' ? inp('a', 'ที่ระยะ (ม.)', 'กลางชิ้น') : ''}`}</div>
    <p class="hint">${nd ? 'ตามแกนโลก X Y Z · Fz ลบ = กดลง' : 'ระยะวัดจากปลายแรก' + (one ? ` (จุด ${esc(one.i)}) · ชิ้นยาว ${one.L.toFixed(2)} ม.` : ' ของแต่ละชิ้น')}</p><div class="btn-row"><button class="btn small primary" id="al-put">ใส่น้ำหนัก</button>${one && !AL.many ? '<button class="btn small" id="al-same">เลือกทุกชิ้นที่หน้าตัดเดียวกัน</button>' : ''}</div>`}</div>`;
}
function alSideBind() {
  blSideBind(alIds()); const f = AL.form; $$('#an-side [data-alf]').forEach(x => x.onchange = () => { f[x.dataset.alf] = x.value.trim(); if (x.dataset.alf === 'kind') { const k = x.value; setTimeout(() => { anSide(); const n = $('#an-side [data-alf="kind"]'); if (n && f.kind === k) n.focus({ preventScroll: true }); }, 0); } });
  $$('#an-side [data-ald]').forEach(b => b.onclick = () => alRemove(b.dataset.ald)); const p = $('#al-put'); if (p) p.onclick = alPut;
  const s = $('#al-same'); if (s) s.onclick = () => { const F = anNow().b.model.frames, c = F.find(x => x.id === AN.sel).sec; AL.many = true; AL.pick = new Set(F.filter(x => x.sec === c).map(x => x.id)); AN.v.set({ many: AL.pick }); alManyBtn(); anSide(); };
}
const alManyBtn = () => { const b = $('#an-res [data-av="many"]'); if (b) { b.classList.toggle('on', AL.many); b.setAttribute('aria-pressed', AL.many); } };
function alMany() { AL.many = !AL.many; AL.pick = new Set(AL.many && AN.sel ? [AN.sel] : []); AN.v.set({ many: AL.many ? AL.pick : null }); alManyBtn(); anSide(); }
function alPut() {
  const f = AL.form, ids = alIds(), R = anNow().R, nd = f.kind === 'i' || f.kind === 'j', v = alNum(f.v);
  const ok = alEdit(m => {
    const L = m.loads;
    if (nd) { const F = AL_F6.map(k => (String(f[k] || '') === '' ? 0 : alNum(f[k]))); if (F.some(x => !Number.isFinite(x))) return 'ใส่แรงเป็นตัวเลข'; if (!F.some(Boolean)) return 'ยังไม่ใส่แรง'; const N = new Set((m.nodes || []).map(n => n.id)), nodes = [...new Set(ids.map(i => R.r.frames[i][f.kind]))]; if (nodes.some(n => !N.has(n))) return 'จุดนี้ไม่มีในโมเดล ใช้ "แรงจุดบนชิ้น" แทน'; L.node_loads = L.node_loads || []; nodes.forEach(n => L.node_loads.push({ id: LoadEdit.newId(L.node_loads, 'NL-U-'), pattern: f.pat, node: n, force: F, status: 'user' })); return; }
    if (!Number.isFinite(v) || !v) return 'ใส่ขนาดน้ำหนักเป็นตัวเลข';
    for (const id of ids) {
      const Lm = R.r.frames[id].L, o = { id: LoadEdit.newId(L.member_loads, 'ML-U-'), pattern: f.pat, member: id, kind: f.kind, value: v, dir: f.dir, status: 'user' }, r3 = x => Math.round(x * 1e4) / 1e4;
      if (f.kind === 'point') { o.at = String(f.a || '') === '' ? r3(Lm / 2) : alNum(f.a); if (!(o.at >= 0 && o.at <= Lm + 1e-3)) return `ระยะต้องอยู่ระหว่าง 0 ถึง ${Lm.toFixed(2)} ม. (ชิ้น ${id})`; }
      if (f.kind === 'trapezoid') { const a = String(f.a || '') === '' ? 0 : alNum(f.a), b = String(f.b || '') === '' ? r3(Lm) : alNum(f.b), w = String(f.v2 || '') === '' ? v : alNum(f.v2); if (!Number.isFinite(w)) return 'ใส่ขนาดปลายช่วงเป็นตัวเลข'; if (!(a >= 0 && b > a && b <= Lm + 1e-3)) return `ช่วงต้องอยู่ระหว่าง 0 ถึง ${Lm.toFixed(2)} ม. และปลายช่วงมากกว่าต้นช่วง (ชิ้น ${id})`; o.value = [v, w]; o.at = [a, b]; }
      L.member_loads.push(o);
    }
  }, `ใส่น้ำหนักกรณี ${f.pat} บน ${ids.length} ชิ้นแล้ว`);
  if (ok) { f.v = f.v2 = f.a = f.b = ''; AL_F6.forEach(k => { f[k] = ''; }); if (AN.comp === 'LD') AN.combo = '=' + f.pat; }
}

// ------------------------------------------------------------------ แสดงน้ำหนักบนภาพ
/** ลูกศรน้ำหนักของกรณีเดียว → { dist: [{ id, a, b, wa, wb, d }], pts: [{ p, F, d }], max, pmax } */
function alArrows(o, c, shown) {
  const M = o.b.model, by = new Map(shown.map(l => [l.id, l])), D = { G: [0, 0, -1], GP: [0, 0, -1], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }, out = { dist: [], pts: [], max: 0, pmax: 0 }, sw = M.selfw[c];
  for (const q of M.loads) { const l = q.case === c && by.get(q.frame); if (!l) continue; const d = D[q.dir] || l.R[+q.dir - 1]; if (q.P !== undefined) { out.pts.push({ p: l.a.map((v, i) => v + (l.b[i] - v) * q.a / l.L), F: q.P, d, id: l.id }); out.pmax = Math.max(out.pmax, Math.abs(q.P)); } else { out.dist.push({ id: l.id, a: q.a, b: q.b, wa: q.wa, wb: q.wb, d }); out.max = Math.max(out.max, Math.abs(q.wa), Math.abs(q.wb)); } }
  if (sw) for (const f of M.frames) { const l = by.get(f.id), s = M.secs[f.sec]; if (!l) continue; const w = sw * s.A * s.w; out.dist.push({ id: l.id, a: 0, b: l.L, wa: w, wb: w, d: D.G }); out.max = Math.max(out.max, Math.abs(w)); }
  for (const q of M.jloads || []) if (q.case === c) { const p = M.joints[q.joint]; [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((d, i) => { if (q.F[i]) { out.pts.push({ p, F: q.F[i], d }); out.pmax = Math.max(out.pmax, Math.abs(q.F[i])); } }); const mo = q.F.slice(3).map((v, i) => (v ? `M${'xyz'[i]} ${an0(v)}` : '')).filter(Boolean).join(' '); if (mo) out.pts.push({ p, F: 0, t: mo + ' กก.-ม.' }); }
  return out;
}

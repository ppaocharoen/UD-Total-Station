/* UD Total Station — หน้าตาของหน้า โครงการ ออกแบบ ราคาสืบ แผนงาน คำนวณปริมาณ เทียบรุ่น (v9.7)
   โหลดก่อน app.js · จัดวางอย่างเดียว ไม่แตะตัวเลข: แต่ละหน้าวาดเสร็จแล้วค่อยเรียกฟังก์ชันในไฟล์นี้ */

/* ---------- ออกแบบ: พับหมวดได้ · แถบข้ามหมวด · ดูเฉพาะที่ไม่ผ่าน ---------- */
const DUI = { fold: null, only: false };
const DUI_ROW = ['bm', 'sl', 'cl', 'ft', 'pc', 'pl', 'st', 'rw', 'sm'].map(k => `tr[data-${k}]`).join();   // แถวชิ้นงาน (ไม่รวมตารางจัดกลุ่ม)
function duiFold() {
  if (!DUI.fold) { try { DUI.fold = JSON.parse(localStorage.getItem('ud.dsgfold') || '{}') || {}; } catch (e) { DUI.fold = {}; } }
  return DUI.fold;
}
function duiSet(key, shut) { duiFold()[key] = shut; try { localStorage.setItem('ud.dsgfold', JSON.stringify(DUI.fold)); } catch (e) { /* */ } }
/** ชิ้นนี้ออกแบบแล้วไม่ผ่าน — ใช้ผลชุดเดียวกับตัวเลขบนแท็บ (ไม่นับป้ายเหล็กในแบบ) */
function duiBad(tr) {
  const d = tr.dataset, M = { bm: 'dsgOut', sl: 'dsgSlab', cl: 'dsgCol', ft: 'dsgFoot', pc: 'dsgPile', pl: 'dsgPlate', st: 'dsgStair', rw: 'dsgRetain' }, k = Object.keys(M).find(x => d[x] !== undefined);
  if (!k) return [...tr.querySelectorAll('.d-ng,.pill.err')].some(x => x.textContent.includes('ไม่ผ่าน'));   // เหล็กรูปพรรณ
  const o = (S[M[k]] || {})[d[k]]; return !!o && !!(k === 'bm' ? o.rebar : o.r) && !o.ok;
}
function dsgUi() {
  const box = $('#dsg-body'), bar = box.querySelector('.dsg-modebar'); if (!bar) return;
  const F = duiFold(), secs = [];
  [...box.children].forEach(card => {
    const h = card.querySelector(':scope > h2'); if (!h || !card.classList.contains('card')) return;
    const title = (h.firstChild ? h.firstChild.textContent : '').trim(), crit = title.startsWith('เกณฑ์');
    const rows = [...card.querySelectorAll(DUI_ROW)]; let ng = 0;
    rows.forEach(tr => { const bad = duiBad(tr); tr.classList.toggle('dui-ok', !bad); if (bad) ng++; });
    secs.push({ card, h, title, crit, n: rows.length, ng });
  });
  const total = secs.reduce((a, s) => a + s.ng, 0); if (!total) DUI.only = false;
  box.classList.toggle('only-ng', DUI.only);
  secs.forEach(s => {   // ค่าตั้งต้น: เปิดหมวดที่มีชิ้นไม่ผ่าน ที่เหลือพับ · ผู้ใช้กดแล้วจำไว้
    const sel = !!s.card.querySelector('tr.row.sel'), shut = sel ? false : DUI.only ? !s.ng : s.title in F ? F[s.title] : !s.ng;
    s.card.classList.add('dui-sec'); s.card.classList.toggle('folded', shut); s.card.classList.toggle('dui-none', DUI.only && !s.ng && !s.crit);
    s.h.tabIndex = 0; s.h.setAttribute('role', 'button'); s.h.setAttribute('aria-expanded', !shut);
    if (s.ng) s.h.insertAdjacentHTML('beforeend', ` <span class="pill err">ไม่ผ่าน ${s.ng}</span>`);
    if (s.crit) s.h.insertAdjacentHTML('beforeend', ` <span class="hint dui-crit">${duiCrit(s.card)}</span>`);
    const flip = () => { const sh = !s.card.classList.contains('folded'); s.card.classList.toggle('folded', sh); s.h.setAttribute('aria-expanded', !sh); duiSet(s.title, sh); };
    s.h.onclick = e => { if (!e.target.closest('a,button,input,select,label,.info,[data-help]')) flip(); };
    s.h.onkeydown = e => { if (e.target === s.h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); flip(); } };
  });
  const nav = document.createElement('div'); nav.className = 'boq-nav dsg-nav no-print'; nav.setAttribute('role', 'group'); nav.setAttribute('aria-label', 'ข้ามไปหมวด');
  nav.innerHTML = (total ? `<button type="button" class="dui-only ${DUI.only ? 'on' : ''}" aria-pressed="${DUI.only}"><span>${DUI.only ? 'แสดงทุกชิ้น' : `ดูเฉพาะที่ไม่ผ่าน (${total})`}</span></button>` : '')
    + secs.map((s, i) => `<button type="button" data-dui="${i}"><span>${esc(s.crit ? 'เกณฑ์ออกแบบ' : s.title.replace(/ \(.*/, ''))}</span>${s.crit ? '' : `<em class="${s.ng ? 'miss' : ''}">${s.ng ? 'ไม่ผ่าน ' + s.ng : s.n || ''}</em>`}</button>`).join('');
  bar.after(nav);
  const only = nav.querySelector('.dui-only'); if (only) only.onclick = () => { DUI.only = !DUI.only; renderDesign(); };
  nav.querySelectorAll('[data-dui]').forEach(b => b.onclick = () => {
    const s = secs[+b.dataset.dui]; if (DUI.only && !s.ng && !s.crit) { DUI.only = false; duiSet(s.title, false); renderDesign(); return [...$$('#dsg-body .dsg-nav [data-dui]')][+b.dataset.dui].click(); }
    s.card.classList.remove('folded'); s.h.setAttribute('aria-expanded', true); duiSet(s.title, false);
    scrollTo({ top: s.card.getBoundingClientRect().top + scrollY - nav.offsetHeight - nav.offsetTop + bar.offsetTop - 56, behavior: 'auto' });
    const top = nav.getBoundingClientRect().bottom + 8; scrollBy(0, s.card.getBoundingClientRect().top - top);
  });
}
/** ค่าหลักของเกณฑ์ ให้เห็นตอนพับ */
function duiCrit(card) {
  return [...card.querySelectorAll('.dsg-crit label')].slice(0, 5).map(l => {
    const c = l.querySelector('select,input'); if (!c) return '';
    return esc((c.tagName === 'SELECT' ? (c.selectedOptions[0] || {}).textContent : c.value) || '');
  }).filter(Boolean).join(' · ');
}

/* ---------- คำนวณปริมาณ: หัวหมวดงานและแถบข้ามหมวด ---------- */
function qcUi() {
  const tb = $('#qc-table'), nav = $('#qc-nav'); if (!tb || !nav) return;
  const seen = {}; let last = '';
  tb.querySelectorAll('tr.grp[data-qcrow]').forEach(tr => {
    const c = sectionOf(tr.dataset.qccode || ''); seen[c] = (seen[c] || 0) + 1;
    if (c !== last) { last = c; const s = SECTIONS.find(x => x[0] === c); tr.insertAdjacentHTML('beforebegin', `<tr class="qc-sec no-print" data-qcsec="${c}"><td colspan="5">${esc(c + ' ' + (s ? s[1] : ''))}</td></tr>`); }
  });
  nav.innerHTML = Object.keys(seen).map(c => `<button type="button" data-qcgo="${c}"><span>${esc(c + ' ' + (SECTIONS.find(x => x[0] === c) || ['', ''])[1])}</span><em>${seen[c]}</em></button>`).join('')
    + (Object.keys(seen).length ? '<button type="button" data-qcgo="count"><span>งานนับจำนวน แยกตามห้อง</span></button>' : '');
  nav.querySelectorAll('[data-qcgo]').forEach(b => b.onclick = () => {
    const t = b.dataset.qcgo === 'count' ? $('#qc-count').closest('.card') : tb.querySelector(`[data-qcsec="${b.dataset.qcgo}"]`);
    if (t) { scrollBy(0, t.getBoundingClientRect().top - 48); scrollBy(0, t.getBoundingClientRect().top - nav.getBoundingClientRect().bottom - 40); }
  });
}

/* ---------- แผนงาน / เทียบรุ่น: หน้าว่างบอกขั้นตอน ---------- */
const uiStep = (ok, t) => `<li class="${ok ? 'ok' : ''}">${ok ? '✓' : '○'} ${t}</li>`;
function planUi() {
  const ready = !!(S.model && S.db); $('#page-plan').classList.toggle('no-plan', !ready);
  $('#pl-empty').innerHTML = ready ? '' : `<h2>แผนงานยังไม่พร้อม</h2><p class="hint">ครบสองข้อนี้แล้ว Gantt, S-Curve และงวดงานจะขึ้นเอง</p><ul class="ui-steps">${uiStep(!!S.model, 'เปิดโมเดล ที่หน้าโครงการ')}${uiStep(!!S.db, S.priceSt === 'error' ? 'โหลดราคา (ยังไม่สำเร็จ กดลองใหม่ที่แถบด้านบน)' : 'โหลดราคา (กำลังโหลด)')}</ul>`;
}
function diffUi() {
  const old = !!S.old; $('#b-diff-3d').disabled = $('#b-diff-clear').disabled = !old;
  if (!old) $('#diff-out').innerHTML = `<div class="card"><h2>เริ่มเทียบ</h2><ul class="ui-steps">${uiStep(!!S.model, 'เปิดโมเดลรุ่นปัจจุบัน ที่หน้าโครงการ')}${uiStep(false, 'กด "เปิดโมเดลรุ่นก่อน" แล้วเลือกไฟล์รุ่นก่อนแก้')}</ul><p class="hint">ผลที่ได้: ชิ้นที่เพิ่ม ลบ แก้ ปริมาณและราคาที่ต่างกันทุกรายการ</p></div>`;
}

/* ---------- ลากไฟล์มาวางได้ทุกหน้า (โมเดล / งาน BOQ / โครงการ) ใช้ตัวเปิดไฟล์เดิม ---------- */
function bindDrop() {
  const tip = $('#drop-tip'); let n = 0;
  const has = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  addEventListener('dragenter', e => { if (!has(e)) return; e.preventDefault(); n++; tip.hidden = false; });
  addEventListener('dragleave', e => { if (!has(e)) return; if (--n <= 0) { n = 0; tip.hidden = true; } });
  addEventListener('dragover', e => { if (has(e)) e.preventDefault(); });
  addEventListener('drop', async e => {
    if (!has(e)) return; n = 0; tip.hidden = true; if (e.defaultPrevented) return;   // จุดที่รับไฟล์เองอยู่แล้ว (ภาพหลักฐาน)
    e.preventDefault(); const f = e.dataTransfer.files[0]; if (!f) return;
    let o; try { o = JSON.parse(await f.text()); } catch (er) { return toast('เปิดได้เฉพาะไฟล์โมเดล งาน BOQ หรือโครงการ'); }
    const inp = o && o.format === 'ud-boq' ? $('#f-boq') : o && o.format === 'ud-ts-project' ? $('#tp-imp') : o && o.schema_version ? $('#f-model') : null;
    if (!inp) return toast('ไฟล์นี้ไม่ใช่โมเดล งาน BOQ หรือโครงการ');
    const dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files; inp.dispatchEvent(new Event('change'));
  });
}

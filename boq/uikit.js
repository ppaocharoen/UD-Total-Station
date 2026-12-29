/* UD Total Station — ของใช้ร่วมทุกหน้า (v9.8): กล่องถาม · เลิกทำ · แถบกำลังทำงาน · ชื่อช่องและคีย์บอร์ด · ตารางที่เลื่อนข้างได้
   โหลดก่อน app.js · ไม่มีตรรกะราคาหรือปริมาณในไฟล์นี้ */

/* ---------- กล่องถามของเว็บ (แทน alert / confirm / prompt) ----------
   text บรรทัดแรก = หัวข้อ ที่เหลือ = คำอธิบาย · fields = [{ label, value, ph, bad: v => 'ข้อความเมื่อใช้ไม่ได้' }]
   คืนค่า: มี fields → รายการข้อความ หรือ null เมื่อยกเลิก · ไม่มี → true / false */
function uiDlg(text, { ok = 'ตกลง', no = 'ยกเลิก', danger = false, fields = null } = {}) {
  return new Promise(res => {
    const [head, ...rest] = String(text).split('\n'), d = document.createElement('dialog'), back = document.activeElement;
    d.className = 'ui-dlg'; d.setAttribute('aria-labelledby', 'ui-dlg-h');
    d.innerHTML = `<form method="dialog"><h2 id="ui-dlg-h">${esc(head)}</h2>${rest.join('\n').trim() ? `<p>${esc(rest.join('\n').trim())}</p>` : ''}
      ${(fields || []).map((f, i) => `<label>${esc(f.label || '')}<input data-i="${i}" value="${esc(f.value || '')}" placeholder="${esc(f.ph || '')}" autocomplete="off"></label>`).join('')}
      <div class="ui-dlg-err" role="alert"></div>
      <div class="ui-dlg-btn">${no ? `<button type="button" class="btn" data-no>${esc(no)}</button>` : ''}<button type="submit" class="btn primary${danger ? ' danger' : ''}">${esc(ok)}</button></div></form>`;
    let out = fields ? null : false;
    d.querySelector('form').onsubmit = e => {
      e.preventDefault(); const v = [...d.querySelectorAll('input')].map(x => x.value);
      const bad = (fields || []).map((f, i) => f.bad && f.bad(v[i])).findIndex(Boolean);
      if (bad >= 0) { d.querySelector('.ui-dlg-err').textContent = fields[bad].bad(v[bad]); d.querySelectorAll('input')[bad].focus(); return; }
      out = fields ? v : true; d.close();
    };
    const n = d.querySelector('[data-no]'); if (n) n.onclick = () => d.close();
    d.onclick = e => { if (e.target === d && !fields) d.close(); };   // แตะนอกกล่อง = ยกเลิก (ไม่ใช้กับกล่องที่กำลังพิมพ์)
    d.onclose = () => { d.remove(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); res(out); };
    document.body.append(d); d.showModal();
    const i = d.querySelector('input'); if (i) { i.focus(); i.select(); } else (danger && n ? n : d.querySelector('[type=submit]')).focus();
  });
}
const uiAsk = (text, o) => uiDlg(text, o);
const uiTell = text => uiDlg(text, { no: '' });
const uiText = async (text, value, o) => { const v = await uiDlg(text, Object.assign({ fields: [{ value }] }, o)); return v ? v[0] : null; };

/* ---------- เลิกทำหลังลบ ---------- */
function toastUndo(msg, undo) {
  const t = $('#toast'), md = S.model, bq = S.boq; toast(msg); clearTimeout(t._h);
  const b = document.createElement('button'); b.type = 'button'; b.textContent = 'เลิกทำ'; t.append(' ', b); t.classList.add('act');
  b.onclick = () => { t.classList.remove('on', 'act'); if (S.model !== md || S.boq !== bq) return toast('เปิดงานอื่นแล้ว เลิกทำไม่ได้'); undo(); toast('เลิกทำแล้ว'); };
  t._h = setTimeout(() => t.classList.remove('on', 'act'), 8000);
}
/** ใส่ของที่ลบกลับตำแหน่งเดิม */
const putBack = (list, i, x) => { list.splice(Math.min(i, list.length), 0, x); };

/* ---------- แถบกำลังทำงาน: วาดข้อความให้เห็นก่อน แล้วค่อยเริ่มงานหนัก ---------- */
async function uiBusy(msg, fn) {
  const el = $('#busy'); el.querySelector('span').textContent = msg; el.hidden = false;
  await new Promise(r => { const t = setTimeout(r, 120); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); });   // แท็บเบราว์เซอร์อยู่เบื้องหลัง = ไม่รอเฟรม
  try { return await fn(); } finally { el.hidden = true; }
}
/** เปิดโมเดลจากปุ่ม: ถามก่อนถ้าเปลี่ยนโมเดลของโครงการ แล้วเปิดพร้อมแถบกำลังทำงาน · คืน false = ผู้ใช้ปิดกล่องโดยไม่เลือก */
async function openModel(json, name) {
  if (window.TSProj && !(await TSProj.askModel(name))) TSProj.leave();
  await uiBusy('กำลังเปิดโมเดล…', () => loadModel(json, name));
}

/* ---------- ชื่อช่องสำหรับโปรแกรมอ่านจอ · ลิงก์คำสั่งใช้คีย์บอร์ดได้ · ตารางที่กว้างกว่าจอ ---------- */
const A11 = { t: 0 };
const cellHead = td => {   // หัวคอลัมน์ของช่องในตาราง
  if (td.dataset.l) return td.dataset.l;
  const tb = td.closest('table'), hr = tb && ([...tb.querySelectorAll('thead tr')].pop() || [...tb.rows].find(r => r.cells[0] && r.cells[0].tagName === 'TH')); if (!hr) return '';
  let at = 0; for (let p = td.previousElementSibling; p; p = p.previousElementSibling) at += p.colSpan;
  let n = 0; for (const th of hr.children) { if (at < n + th.colSpan) return th.textContent.trim(); n += th.colSpan; } return '';
};
// ห้ามใช้ el.labels: เป็นรายการสดที่เบราว์เซอร์ต้องไล่ตรวจทุกครั้งที่หน้าเปลี่ยน ค้างจนกว่าจะเก็บขยะ → วาดหน้าซ้ำแล้วช้าลงเรื่อยๆ
const hasLabel = el => { const l = el.closest('label'); return !!(l && l.control === el || el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)); };
function nameField(el) {
  if (hasLabel(el) || el.title || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return;
  const td = el.closest('td,th'), tr = td && td.closest('tr'), nm = tr && (tr.querySelector('.c-name') || tr.cells[0]);
  const row = nm && nm !== td ? [...nm.childNodes].map(x => x.textContent.trim()).find(Boolean) || '' : '';
  const t = [td ? cellHead(td) : '', row].filter(Boolean).join(' · ') || el.placeholder || (el.previousElementSibling && el.previousElementSibling.textContent.trim()) || (el.closest('.rp-part') && (el.closest('.rp-part').querySelector('.rp-lbl') || {}).textContent) || '';
  if (t) el.setAttribute('aria-label', t.replace(/\s+/g, ' ').slice(0, 120));
}
function wrapSide(w) {   // ตารางที่ต้องเลื่อนข้าง: บอกก่อนถึงขอบ
  if (!w.clientWidth) return;
  const more = w.scrollWidth - w.clientWidth; w.classList.toggle('sx', more > 8); w.classList.toggle('sx-end', w.scrollLeft >= more - 8);
  if (more > 8) { w.tabIndex = 0; } else w.removeAttribute('tabindex');
  if (!w._sx) { w._sx = true; w.addEventListener('scroll', () => wrapSide(w), { passive: true }); }
}
function a11yPass() {
  A11.t = 0; const pg = $('.page.active'); if (!pg) return;
  const roots = [pg, ...$$('.modal.on,.dsg-drawer,#row-panel')];
  roots.forEach(r => {
    r.querySelectorAll('input:not([aria-label]):not([type=hidden]),select:not([aria-label]),textarea:not([aria-label])').forEach(nameField);
    r.querySelectorAll('a:not([href]):not([tabindex])').forEach(a => { a.tabIndex = 0; a.setAttribute('role', 'button'); });
  });
  pg.querySelectorAll('.table-wrap').forEach(wrapSide);
}
const a11ySoon = () => { if (!A11.t) A11.t = setTimeout(a11yPass, 150); };
function bindKit() {
  new MutationObserver(a11ySoon).observe(document.body, { childList: true, subtree: true });
  addEventListener('resize', a11ySoon);
  document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('a[role=button]:not([href])')) { e.preventDefault(); e.target.click(); }
  });
  // ลูกศรซ้าย/ขวา Home End บนแถบหน้าหลัก
  $('#tabs').addEventListener('keydown', e => {
    const L = $$('#tabs .nav-tab'), i = L.indexOf(e.target); if (i < 0) return;
    const to = { ArrowRight: (i + 1) % L.length, ArrowLeft: (i + L.length - 1) % L.length, Home: 0, End: L.length - 1 }[e.key]; if (to === undefined) return;
    e.preventDefault(); L[to].focus(); L[to].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
}

/* หน้า BOQ: แถบหมวด · แผงรายการที่เลือก · ยอดรวมติดล่างจอ (v9.5)
   แผงรายการ = สำเนาช่องของแถวนั้นในตาราง ปร.1 กด/แก้ในแผงแล้วส่งต่อไปที่ปุ่ม/ช่องจริงในตาราง
   จึงใช้คำสั่งและการคำนวณชุดเดียวกันเสมอ (ไม่มีตรรกะราคาในไฟล์นี้) · โหลดก่อน app.js ซึ่งเป็นผู้เรียก bindBoqUi() */
const rowMiss = r => r.warns.includes('ยังไม่มีราคา');
const RP = { open: false };

/* ---------- โฟกัสในตารางไม่หลุดเมื่อวาดใหม่ (กด Tab กรอกราคาต่อเนื่องได้) */
const focusAttr = el => ['ov', 'qov', 'per', 'area', 'cf'].filter(k => el.dataset[k] !== undefined).map(k => `[data-${k}="${el.dataset[k]}"]`)[0];
function pr1Focus() {
  const el = document.activeElement, tr = el && el.closest && el.closest('#pr1-table tr.row'), at = tr && focusAttr(el);
  return at ? { key: tr.dataset.key, at } : null;
}
function pr1Restore(k) {
  const el = k && $(`#pr1-table tr[data-key="${CSS.escape(k.key)}"] ${k.at}`);
  if (el) { el.focus({ preventScroll: true }); if (el.select) el.select(); }
}

/* ---------- แถบหมวด + ปุ่มดูที่ยังไม่มีราคา */
function boqNav(pr) {
  const nav = $('#boq-nav'), miss = pr.filter(rowMiss), b = $('#b-miss'), tb = $('#pr1-table');
  nav.innerHTML = !pr.length ? '' : SECTIONS.map(([c, n]) => {
    const rs = pr.filter(r => sectionOf(r.group_code) === c); if (!rs.length) return '';
    const m = rs.filter(rowMiss).length;
    return `<button type="button" data-goto="${c}" title="${esc(n)}"><span>${c} ${esc(n)}</span><em class="${m ? 'miss' : ''}">${m ? 'ขาด ' + m : 'ครบ'}</em></button>`;
  }).join('') + '<button type="button" data-goto="#boq-pr23"><span>ปร.2 / ปร.3</span></button><button type="button" data-goto="#boq-sum"><span>แบบสรุป ปร.4</span></button>';
  b.hidden = !pr.length; b.disabled = !miss.length;
  if (!miss.length) tb.classList.remove('only-miss');
  const on = tb.classList.contains('only-miss');
  b.textContent = on ? 'แสดงทุกรายการ' : miss.length ? `ดูที่ยังไม่มีราคา (${miss.length})` : 'มีราคาครบแล้ว'; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  // หัวหมวดที่ไม่มีแถวขาดราคา ซ่อนตอนดูเฉพาะที่ขาด
  let head = null, sec = null;
  tb.querySelectorAll('tbody tr').forEach(tr => {
    if (tr.classList.contains('grp')) { sec = tr; head = null; } else if (tr.classList.contains('sub')) head = tr;
    else if (tr.classList.contains('miss')) [sec, head].forEach(x => x && x.classList.add('has-miss'));
  });
  boqNavMark();
}
function boqNavMark() {
  if (!$('#page-boq').classList.contains('active')) return;
  const th = $('#pr1-table thead'), y = $('#boq-nav').getBoundingClientRect().bottom + (th ? th.offsetHeight : 0) + 24, at = [...$$('#pr1-table tr.grp')].map(t => [t.dataset.sec, t]).concat([['#boq-pr23', $('#boq-pr23')], ['#boq-sum', $('#boq-sum')]]);
  let cur = at[0] && at[0][0];
  at.forEach(([k, el]) => { if (el.offsetParent && el.getBoundingClientRect().top <= y) cur = k; });
  $$('#boq-nav [data-goto]').forEach(b => { const on = b.dataset.goto === cur; if (on && !b.classList.contains('on')) { const n = $('#boq-nav'); n.scrollLeft = b.offsetLeft - 40; } b.classList.toggle('on', on); });
}

/* ---------- แผงรายการที่เลือก */
const selRow = () => S.selKey && $(`#pr1-table tr.row[data-key="${CSS.escape(S.selKey)}"]`);
const RP_PARTS = [['c-qty', 'จำนวน'], ['c-mu', 'ค่าวัสดุต่อหน่วย'], ['c-lu', 'ค่าแรงต่อหน่วย'], ['c-name', ''], ['c-note', 'หมายเหตุและลำดับ']];
function rowPanel(open) {
  const box = $('#row-panel'), tr = selRow(), r = tr && (S.priced || []).find(x => x.key === S.selKey);
  if (open !== undefined) RP.open = open;
  if (!r) { RP.open = false; box.classList.remove('on'); box.innerHTML = S.model ? '<p class="hint">เลือกรายการในตาราง เพื่อดูที่มาของราคา สืบราคา ผูกราคา หรือย้ายหมวด</p>' : ''; return; }
  const ctl = [...box.querySelectorAll('input,select')], fi = ctl.indexOf(document.activeElement), same = box.dataset.key === r.key, top = same ? box.scrollTop : 0;
  box.dataset.key = r.key; box.classList.toggle('on', RP.open);
  const custom = r.key.startsWith('custom_'), n = (r.from || []).length;
  box.innerHTML = `<div class="rp-head"><div><small>รายการที่ ${esc(tr.querySelector('.c-name').dataset.n)}</small><h3>${esc(r.name)}</h3>
      <div class="rp-sum"><span>${fmt(r.qty)} ${esc(r.unit)}</span><b class="${rowMiss(r) ? 'miss' : ''}">${rowMiss(r) && !r.total ? 'ยังไม่มีราคา' : fmt(r.total) + ' บาท'}</b></div></div>
      <button type="button" class="btn small rp-x" data-rp="x">ปิด</button></div>`;
  RP_PARTS.forEach(([c, label]) => {
    const td = tr.querySelector('td.' + c), d = document.createElement('div'); d.className = 'rp-part rp-' + c.slice(2); d._src = td;
    d.innerHTML = td.innerHTML; const a = td.querySelectorAll('input,select'); d.querySelectorAll('input,select').forEach((el, i) => { el.value = a[i].value; });
    if (c === 'c-name' && !custom) [...d.childNodes].forEach(x => { if (x.nodeType === 3 || (x.classList && x.classList.contains('m-sub'))) x.remove(); });
    if (label) d.insertAdjacentHTML('afterbegin', `<div class="rp-lbl">${label}</div>`);
    if (d.textContent.trim() || d.querySelector('input')) box.append(d);
  });
  if (custom) box.insertAdjacentHTML('beforeend', '<div class="rp-part rp-unit"><div class="rp-lbl">หน่วย</div></div>'), (d => { d._src = tr.querySelector('td.c-unit'); d.insertAdjacentHTML('beforeend', d._src.innerHTML); })(box.lastElementChild);
  if (n) box.insertAdjacentHTML('beforeend', `<button type="button" class="btn rp-3d" data-rp="3d">ดู ${n} ชิ้นส่วนใน 3D</button>`);
  if (same && fi >= 0) { const el = box.querySelectorAll('input,select')[fi]; if (el) el.focus({ preventScroll: true }); }
  box.scrollTop = top;
}
/** หาตัวจริงในตารางของปุ่ม/ช่องในแผง (ลำดับเดียวกันในช่องเดียวกัน) */
function rpReal(el, sel) {
  const d = el.closest('.rp-part'); if (!d || !d._src) return null;
  return d._src.querySelectorAll(sel)[[...d.querySelectorAll(sel)].indexOf(el)] || null;
}
function bindBoqUi() {
  const box = $('#row-panel'), ACT = 'a,button';
  box.addEventListener('click', e => {
    const rp = e.target.closest('[data-rp]');
    if (rp && rp.dataset.rp === 'x') return rowPanel(false);
    if (rp) { const ids = ((S.priced || []).find(x => x.key === S.selKey) || {}).from || []; rowPanel(false); $$('#tabs .nav-tab').find(x => x.dataset.tab === 'model').click(); setTimeout(() => S.viewer && S.viewer.highlight(ids), 80); return; }
    const a = e.target.closest(ACT), real = a && !a.href && rpReal(a, ACT); if (!real) return;
    e.preventDefault(); real.click();
  });
  box.addEventListener('change', e => {
    const real = rpReal(e.target, 'input,select'); if (!real) return;
    real.value = e.target.value; real.dispatchEvent(new Event('change', { bubbles: true }));
  });
  $('#pr1-table').addEventListener('focusin', e => {   // กรอกราคาแถวไหน แผงแสดงแถวนั้น
    const tr = e.target.closest('tr.row'); if (!tr || tr.dataset.key === S.selKey) return;
    S.selKey = tr.dataset.key; $$('#pr1-table tr.row').forEach(x => x.classList.toggle('sel', x === tr)); rowPanel();
  });
  $('#rp-back').onclick = () => rowPanel(false);
  $('#b-miss').onclick = () => { $('#pr1-table').classList.toggle('only-miss'); boqNav(S.priced || []); };
  $('#boq-nav').addEventListener('click', e => {
    const b = e.target.closest('[data-goto]'); if (!b) return; const k = b.dataset.goto, el = k[0] === '#' ? $(k) : $(`#pr1-table tr.grp[data-sec="${k}"]`);
    if (!el) return;
    if (!el.offsetParent) { $('#pr1-table').classList.remove('only-miss'); boqNav(S.priced || []); }
    const th = $('#pr1-table thead'), off = $('#boq-nav').offsetHeight + $('.topbar').offsetHeight + (k[0] !== '#' && th && getComputedStyle(th).position === 'sticky' ? th.offsetHeight : 0) + 8;
    scrollTo({ top: el.getBoundingClientRect().top + scrollY - off, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  let raf = 0; addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; boqNavMark(); }); }, { passive: true });
  addEventListener('keydown', e => { if (e.key === 'Escape' && RP.open && !document.querySelector('.modal.on')) rowPanel(false); });
  // แตะนอกแผงบนจอเล็ก = ปิด · เมนูย่อยปิดเมื่อคลิกที่อื่นหรือเลือกแล้ว
  document.addEventListener('click', e => {
    $$('details.menu[open]').forEach(d => { if (!d.contains(e.target) || d.id !== 'disp-menu' && e.target.closest('.menu-pop .btn, .menu-pop [data-theme]')) d.open = false; });
  });
}

/* ---------- ยอดรวมติดล่างจอ */
function boqTotal(t) {
  const P = (k, v) => `<span><i>${k}</i> ${v}</span>`, mode = $('#proj-form [data-k=mode]');
  $('#boq-set-sum').innerHTML = [P('งาน', esc(mode && mode.selectedOptions[0] ? mode.selectedOptions[0].textContent.replace(/ \(.*/, '') : '')), t.p.area ? P('พื้นที่', fmt(t.p.area) + ' ตร.ม.') : '',
    t.repair ? '' : P('เงินล่วงหน้า', t.fc.advance + '%') + P('ประกันผลงาน', t.fc.retention + '%')].join('');
  $('#boq-total').innerHTML = `<div class="bt-c"><i>ค่างานต้นทุน</i><b>${fmt(t.cost)}</b></div>${t.repair ? '' : `<div class="bt-c"><i>Factor F</i><b>${t.ff.F.toFixed(4)}</b></div>`}
    ${t.nNo ? `<div class="bt-miss">ยังไม่มีราคา ${t.nNo} รายการ${t.noTot ? '' : ' ยอดนี้ยังไม่ครบ'}</div>` : ''}
    <div class="bt-sum"><i>${t.est ? `คิดเพียง (ปัดลง${esc(t.rtl)})` : RG()}</i><b>${t.noTot ? 'ยังสรุปไม่ได้' : fmt(t.show) + ' บาท'}</b></div>`;
  if (typeof tblkFill === 'function') tblkFill(t);
}

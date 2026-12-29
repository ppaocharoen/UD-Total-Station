/* UD Total Station — หน้า "รายการคำนวณปริมาณงาน" (ก้อน 2) · ข้อมูลชุดเดียวกับชีตใน Excel (lib/qsheet.js)
 * กดกลุ่ม (เช่น B1 คานคอดิน) → ไปแท็บโมเดล 3D ไฮไลต์และซูมชิ้นของกลุ่มนั้น · ตารางงานนับจำนวนแยกตามห้องอยู่ท้ายหน้า
 */
'use strict';
const QC = { q: '', open: {} };
function qcData() {
  if (!S.model || !window.QSheet) return null;
  const pr = totals().pr, h = pr.map(r => r.key + ':' + r.qty).join('|');
  if (!QC.tk || QC.m !== S.model || QC.h !== h) { QC.tk = QSheet.build(S.model, pr); QC.m = S.model; QC.h = h; }
  return QC.tk;
}
function renderQcalc() {
  const box = $('#qc-table'), cnt = $('#qc-count'), sum = $('#qc-sum');
  if (!box) return;
  let TK = null;
  try { TK = qcData(); } catch (e) { console.error(e); sum.innerHTML = `<span class="pill err">คำนวณไม่ได้: ${esc(e.message)}</span>`; return; }
  if (!TK) { sum.textContent = 'เปิดโมเดลก่อน'; box.innerHTML = ''; cnt.innerHTML = ''; return; }
  const n3 = v => (+v).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  const n2 = v => (+v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const bad = TK.rows.filter(x => !x.ok), ov = TK.rows.filter(x => x.ov !== null && x.ov !== undefined);
  sum.innerHTML = `${TK.rows.length} รายการที่วัดขนาด · ${bad.length ? `<span class="pill err">ไม่ตรง ปร.4 ${bad.length} รายการ</span>` : '<span class="pill ok">รวมตามสูตร × เผื่อ = ปร.4 ทุกรายการ</span>'}`
    + (ov.length ? ` · <span class="pill warn">แก้ปริมาณเอง ${ov.length} รายการ</span>` : '')
    + ` · งานนับจำนวน ${TK.counts.length} รายการ (ตารางท้ายหน้า)` + (TK.skipped.length ? ` · ไม่มีสูตร ${TK.skipped.length} รายการ (เพิ่มเอง)` : '');
  const q = QC.q.trim().toLowerCase(), hit = s => !q || String(s).toLowerCase().includes(q);
  let h = '<tr><th>รายการ / กลุ่มตามแบบ</th><th>รหัสชิ้นในโมเดล</th><th>วิธีคิด</th><th>ปริมาณ</th><th>หน่วย</th></tr>';
  TK.rows.forEach((x, i) => {
    const rowHit = hit(x.name) || hit(x.code), gs = x.groups.map((g, j) => [g, j]).filter(([g]) => rowHit || hit(g.name) || g.ids.some(hit));
    if (!gs.length && (x.groups.length || !rowHit)) return;
    const open = q || QC.open[x.key];
    h += `<tr class="grp" data-qcrow="${esc(x.key)}" data-qccode="${esc(x.code || '')}" style="cursor:pointer"><td colspan="3">${open ? '▾' : '▸'} ${esc(x.code || '')} ${esc(x.name)} <span class="hint">· ${x.groups.length} กลุ่ม</span></td><td class="r">${n2(x.qty)}</td><td>${esc(x.unit)}</td></tr>`;
    if (!open) return;
    gs.forEach(([g, j]) => {
      const ids = g.ids.length > 8 ? g.ids.slice(0, 8).join(', ') + ` … (+${g.ids.length - 8})` : g.ids.join(', ');
      const ref = QSheet.refTxt(g);   // เลขแผ่นผังอ้างอิง REF.0x (ก้อน 3)
      g.lines.forEach((l, k) => {
        const lid = g.lines.length > 1 && l.ids.length !== g.ids.length ? l.ids.join(', ') : '';
        h += `<tr class="row" data-qcg="${i}|${j}" title="กดเพื่อดู ${g.ids.length} ชิ้นในโมเดล 3D">`
          + (k === 0 ? `<td rowspan="${g.lines.length}"><b>${esc(g.name)}</b></td><td rowspan="${g.lines.length}" class="mono" style="font-size:11px" title="${esc(g.ids.join(', '))}">${esc(ids)}${ref ? `<div class="hint">${esc(ref.trim())}</div>` : ''}</td>` : '')
          + `<td class="pk-calc">${esc(QCalc.line(l.label, l.expr, l.v, l.unit))}${lid ? `<div class="hint">${esc(lid)}</div>` : ''}</td><td class="r">${n3(l.v)}</td><td>${esc(l.unit)}</td></tr>`;
      });
    });
    if (q && gs.length < x.groups.length) return;
    if (x.groups.length) h += `<tr class="sub"><td colspan="3" style="text-align:right">รวมสุทธิ</td><td class="r">${n3(x.net)}</td><td>${esc(x.unit)}</td></tr>`;
    x.sum.forEach(s => { h += `<tr><td colspan="3" class="pk-calc" style="text-align:right">${esc(QCalc.line(s.label, s.expr, s.v, s.unit, s.note))}</td><td class="r">${n3(s.v)}</td><td>${esc(s.unit)}</td></tr>`; });
    if (!x.sum.length && x.waste) h += `<tr><td colspan="3" style="text-align:right">เผื่อ ${QCalc.n(x.waste * 100)}%</td><td class="r">${n3(x.net * x.waste)}</td><td>${esc(x.unit)}</td></tr>`;
    h += `<tr class="total"><td colspan="3" style="text-align:right">ปริมาณที่ใช้ใน ปร.4 ${x.ok ? '' : `<span class="pill err">BOQ ${n2(x.boq)}</span>`}${x.ov !== null && x.ov !== undefined ? ` <span class="pill warn">แก้เองเป็น ${n2(x.ov)}</span>` : ''}</td><td class="r">${n2(x.qty)}</td><td>${esc(x.unit)}</td></tr>`;
  });
  box.innerHTML = h; qcUi();
  $$('#qc-table [data-qcrow]').forEach(tr => tr.onclick = () => { const k = tr.dataset.qcrow; QC.open[k] = !QC.open[k]; renderQcalc(); });
  $$('#qc-table [data-qcg]').forEach(tr => tr.onclick = () => { const [i, j] = tr.dataset.qcg.split('|').map(Number), x = TK.rows[i], g = x.groups[j]; qcShow(x, g); });
  const R = QSheet.ROOMS, th = k => k === 'ชาย' || k === 'หญิง' ? 'ห้องน้ำ' + k : k === 'พิการ' ? 'ห้องน้ำคนพิการ' : k, c = v => v ? (+v).toLocaleString('en-US', { maximumFractionDigits: 2 }) : '';
  cnt.innerHTML = `<tr><th>รายการ</th>${R.map(k => `<th>${esc(th(k))}</th>`).join('')}<th>ทั้งระบบ</th><th>รวม</th><th>หน่วย</th></tr>`
    + TK.counts.filter(x => hit(x.name) || hit(x.code)).map(x => `<tr><td>${esc(x.code || '')} ${esc(x.name)}</td>${R.map(k => `<td class="r">${c(x.by[k])}</td>`).join('')}<td class="r">${c(x.all)}</td><td class="r"><b>${c(x.qty)}</b></td><td>${esc(x.unit)}</td></tr>`).join('');
}
function qcShow(x, g) {
  $$('#tabs .nav-tab').find(t => t.dataset.tab === 'model').click();
  setTimeout(() => {
    const v = S.viewer; if (!v) return;
    const ids = sysKeys(g.ids, SYS_ROW.test(x.key || (x.row || {}).key || '')), seen = ids.filter(id => (v.byId[id] || []).length);
    QC.iso = true; v.setIsolate(seen, 'fade'); v.highlight(seen); v.frame(seen, 3);
    const box = $('#pick-info');
    box.innerHTML = `<div class="pk-head"><div><span class="pk-type">รายการคำนวณปริมาณ</span> <b>${esc(g.name)}</b> <span class="pk-mark">· ${ids.length} ชิ้น${seen.length < ids.length ? ` (เห็นใน 3D ${seen.length})` : ''}</span></div><button class="btn small" data-qc="exit" title="เลิกดูกลุ่มนี้">×</button></div>
      <div class="pk-sec"><div class="pk-lbl">${esc(x.code || '')} ${esc(x.name)}</div>${g.lines.map(l => `<div class="pk-calc">${esc(QCalc.line(l.label, l.expr, l.v, l.unit))}</div>`).join('')}
      <div class="hint" style="margin-top:4px">${esc(ids.join(', '))}</div></div>
      <div class="btn-row"><button class="btn small" data-qc="back">‹ กลับรายการคำนวณปริมาณ</button></div>`;
    box.classList.add('on'); box.scrollTop = 0;
    box.querySelector('[data-qc=exit]').onclick = () => { qcIsoOff(); box.innerHTML = ''; box.classList.remove('on'); };
    box.querySelector('[data-qc=back]').onclick = () => $$('#tabs .nav-tab').find(t => t.dataset.tab === 'qcalc').click();
  }, 400);
}
function qcIsoOff() { if (QC.iso && S.viewer) { S.viewer.setIsolate(null); S.viewer.highlight([]); } QC.iso = false; }
function bindQcalc() {
  const i = $('#qc-q'); if (!i) return;
  i.oninput = () => { QC.q = i.value; clearTimeout(bindQcalc._t); bindQcalc._t = setTimeout(renderQcalc, 200); };
  $('#qc-all').onclick = () => { const T = qcData(); if (!T) return; const all = T.rows.every(x => QC.open[x.key]); T.rows.forEach(x => { QC.open[x.key] = !all; }); renderQcalc(); };
}
bindQcalc();

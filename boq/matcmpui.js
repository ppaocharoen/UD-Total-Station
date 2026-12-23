/* UD Total Station — แท็บ "เทียบวัสดุ" : เทียบตัวเลือกวัสดุราคาต่อหน่วย (วัสดุ + ค่าแรง ก่อน VAT) เลือกตัวที่ใช้ต่อหมวด
 * สูตรอยู่ที่ lib/matcmp.js · เก็บใน S.boq.matcmp (ไปกับโครงการและ .boq.json) */
'use strict';
const MC = { open: {}, del: '' };
const mcData = () => { const m = S.boq.matcmp; return m && Array.isArray(m.groups) ? m : (S.boq.matcmp = { asof: '', note: '', groups: [] }); };
const mcId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const mcLink = s => { const t = String(s || '').trim(); let u = null; try { u = /^https?:\/\//.test(t) ? new URL(t) : null; } catch (e) { /* ข้อความธรรมดา */ } return u ? `<a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${esc(u.hostname.replace(/^www\./, ''))}</a>` : esc(t); };
function mcOptRow(g, o) {
  const c = MatCmp.calc(o), k = g.id + '|' + o.id, op = MC.open[k], pk = g.pick === o.id;
  const cost = c.range ? `<td class="r">–</td><td class="r">–</td><td class="r"><b>${fmt(c.lo, 0)}–${fmt(c.hi, 0)}</b></td>` : `<td class="r">${fmt(c.mat, 0)}</td><td class="r">${fmt(c.labor, 0)}</td><td class="r"><b>${fmt(c.lo, 0)}</b></td>`;
  let h = `<tr class="${pk ? 'sub' : ''}"><td style="text-align:center"><input type="radio" name="mc-${esc(g.id)}" data-mc-pick="${esc(k)}" ${pk ? 'checked' : ''} aria-label="ใช้ ${esc(o.name)}"></td><td><b>${esc(o.name)}</b>${g.rec === o.id ? ' <span class="pill ok">แนะนำ</span>' : ''}${o.note ? `<div class="hint">${esc(o.note)}</div>` : ''}</td>${cost}<td style="text-align:center"><button class="btn small ghost" data-mc-open="${esc(k)}" style="margin:0">${op ? 'ปิด' : 'ที่มา / แก้'}</button></td></tr>`;
  if (!op) return h;
  const f = (a, v, w, t) => `<input data-mc-f="${esc(k)}|${a}" value="${esc(v ?? '')}" ${t ? 'inputmode="decimal" class="r"' : ''} style="width:${w}">`;
  h += `<tr><td></td><td colspan="5"><div class="form-grid"><label>ชื่อตัวเลือก${f('name', o.name, '100%')}</label><label>ข้อควรรู้${f('note', o.note, '100%')}</label></div>`;
  if (c.range) h += `<div class="form-grid" style="margin-top:8px"><label>ราคารวมต่ำสุด (บาท/${esc(g.unit)})${f('range.0', o.range[0], '100%', 1)}</label><label>ราคารวมสูงสุด${f('range.1', o.range[1], '100%', 1)}</label><label>แหล่งราคา${f('laborSrc', o.laborSrc, '100%')}</label></div>${o.laborSrc ? `<div class="hint">${mcLink(o.laborSrc)}</div>` : ''}`;
  else h += `<div class="table-wrap" style="margin-top:8px"><table class="boq mc-items"><tr><th>วัสดุ</th><th>ราคาที่พบ</th><th>รวม VAT</th><th>หน่วยขาย</th><th>ได้งานต่อหน่วยขาย</th><th>ใช้ต่อ ${esc(g.unit)}</th><th>บาท/${esc(g.unit)}</th><th>แหล่งราคา</th><th></th></tr>`
    + (o.items || []).map((it, i) => `<tr><td>${f(`items.${i}.name`, it.name, '100%')}</td><td>${f(`items.${i}.price`, it.price, '80px', 1)}</td><td style="text-align:center"><input type="checkbox" data-mc-vat="${esc(k)}|${i}" ${it.vat ? 'checked' : ''} aria-label="ราคารวม VAT"></td><td>${f(`items.${i}.unit`, it.unit, '60px')}</td><td>${f(`items.${i}.per`, it.per, '60px', 1)}</td><td>${f(`items.${i}.use`, it.use, '60px', 1)}</td><td class="r">${fmt(MatCmp.itemCost(it))}</td><td>${f(`items.${i}.src`, it.src, '150px')}<div class="hint">${/^https?:/.test(it.src || '') ? mcLink(it.src) : ''}</div></td><td><button class="btn small ghost" data-mc-idel="${esc(k)}|${i}" title="ลบบรรทัดนี้" style="margin:0">×</button></td></tr>`).join('')
    + `<tr><td>ค่าแรง</td><td colspan="5"></td><td>${f('labor', o.labor, '80px', 1)}</td><td>${f('laborSrc', o.laborSrc, '150px')}</td><td></td></tr></table></div>`;
  h += `<div class="btn-row">${c.range ? '' : `<button class="btn small" data-mc-iadd="${esc(k)}">+ วัสดุ</button>`}${MC.del === k ? `<button class="btn small" data-mc-odel2="${esc(k)}">ยืนยันลบ</button>` : `<button class="btn small ghost" data-mc-odel="${esc(k)}">ลบตัวเลือกนี้</button>`}</div></td></tr>`;
  return h;
}
function renderMatcmp() {
  const box = $('#mc-body'); if (!box || !window.MatCmp) return;
  const m = mcData(), T = MatCmp.total(m), saved = !!(window.TSProj && TSProj.active()) || !!S.modelName;
  $('#mc-sum').innerHTML = (saved ? '' : '<span class="pill warn">ยังไม่บันทึก สร้างโครงการก่อน</span> ') + (m.asof ? `สืบราคา ${esc(m.asof)} · ` : '') + (T.n ? `ตัวที่เลือก ${T.n} หมวด รวม <b>${fmt(T.lo, 0)}${T.hi > T.lo + 0.5 ? '–' + fmt(T.hi, 0) : ''}</b> บาท ก่อน VAT` : 'เลือกวัสดุและใส่ปริมาณ แล้วจะรวมเงินให้') + (T.n && T.wait ? ` · อีก ${T.wait} หมวดยังไม่ได้เลือกหรือไม่มีปริมาณ` : '') + (m.note ? `<div>${esc(m.note)}</div>` : '');
  box.innerHTML = m.groups.map(g => {
    const o = MatCmp.picked(g), c = o && MatCmp.calc(o), q = MatCmp.num(g.qty), G = esc(g.id);
    return `<div class="card"><h2>${esc(g.name)}</h2><div class="table-wrap"><table class="boq"><tr><th style="width:44px">ใช้</th><th style="text-align:left">ตัวเลือก</th><th>วัสดุ</th><th>ค่าแรง</th><th>รวม (บาท/${esc(g.unit)})</th><th style="width:96px"></th></tr>${(g.opts || []).map(x => mcOptRow(g, x)).join('')}</table></div>
      <div class="btn-row" style="align-items:center"><button class="btn small" data-mc-oadd="${G}" style="margin:0">+ ตัวเลือก</button><label class="hint">ปริมาณ <input data-mc-qty="${G}" value="${esc(g.qty ?? '')}" inputmode="decimal" class="r" style="width:90px"> ${esc(g.unit)}</label>${o && q > 0 ? `<span class="hint">= <b>${fmt(c.lo * q, 0)}${c.hi > c.lo ? '–' + fmt(c.hi * q, 0) : ''}</b> บาท</span>` : ''}${MC.del === g.id ? `<button class="btn small" data-mc-gdel2="${G}" style="margin:0 0 0 auto">ยืนยันลบหมวด</button>` : `<button class="btn small ghost" data-mc-gdel="${G}" style="margin:0 0 0 auto">ลบหมวด</button>`}</div></div>`;
  }).join('') || '<div class="card hint">ยังไม่มีหมวดวัสดุ เพิ่มหมวดแรกด้านบน เช่น หลังคา ผนัง พื้น</div>';
  const find = k => { const [gi, oi] = k.split('|'), g = m.groups.find(x => x.id === gi); return [g, g && g.opts.find(x => x.id === oi)]; };
  const done = () => { autosave(); renderMatcmp(); };
  const on = (a, ev, fn) => box.querySelectorAll(`[data-mc-${a}]`).forEach(b => { b[ev] = () => fn(b.getAttribute('data-mc-' + a), b); });
  on('pick', 'onchange', k => { const [g, o] = find(k); g.pick = o.id; done(); });
  on('open', 'onclick', k => { MC.open[k] = !MC.open[k]; MC.del = ''; renderMatcmp(); });
  on('qty', 'onchange', (id, b) => { m.groups.find(x => x.id === id).qty = b.value.trim() === '' ? '' : MatCmp.num(b.value); done(); });
  on('f', 'onchange', (s, b) => { const [gi, oi, path] = s.split('|'), o = find(gi + '|' + oi)[1], ks = path.split('.'), lk = ks.pop(), t = ks.reduce((x, y) => x[y], o); t[lk] = b.inputMode === 'decimal' ? MatCmp.num(b.value) : b.value.trim(); done(); });
  on('vat', 'onchange', (s, b) => { const [gi, oi, i] = s.split('|'); find(gi + '|' + oi)[1].items[+i].vat = b.checked; done(); });
  on('idel', 'onclick', s => { const [gi, oi, i] = s.split('|'); find(gi + '|' + oi)[1].items.splice(+i, 1); done(); });
  on('iadd', 'onclick', k => { find(k)[1].items.push({ name: '', price: 0, vat: true, unit: '', per: 1, use: 1, src: '' }); done(); });
  on('oadd', 'onclick', id => { const g = m.groups.find(x => x.id === id), o = { id: mcId('o'), name: 'ตัวเลือกใหม่', note: '', items: [{ name: '', price: 0, vat: true, unit: '', per: 1, use: 1, src: '' }], labor: 0, laborSrc: '' }; g.opts.push(o); MC.open[g.id + '|' + o.id] = true; done(); });
  on('odel', 'onclick', k => { MC.del = k; renderMatcmp(); }); on('gdel', 'onclick', id => { MC.del = id; renderMatcmp(); });
  on('odel2', 'onclick', k => { const [g, o] = find(k); g.opts = g.opts.filter(x => x !== o); if (g.pick === o.id) g.pick = ''; if (g.rec === o.id) g.rec = ''; MC.del = ''; done(); });
  on('gdel2', 'onclick', id => { m.groups = m.groups.filter(x => x.id !== id); MC.del = ''; done(); });
}
(function () {
  const b = $('#mc-gadd'); if (!b) return;
  b.onclick = () => { const n = $('#mc-gn').value.trim(), u = $('#mc-gu').value.trim() || 'ตร.ม.'; if (!n) return toast('ใส่ชื่อหมวดก่อน'); mcData().groups.push({ id: mcId('g'), name: n, unit: u, qty: '', pick: '', rec: '', opts: [] }); $('#mc-gn').value = ''; autosave(); renderMatcmp(); };
})();

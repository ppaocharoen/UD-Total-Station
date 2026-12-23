/* UD Total Station — ราคาต่อหน่วยในหน้าต่าง "เปลี่ยนวัสดุ" (สูตร lib/matcost.js · หน้าต่างอยู่ใน matui.js)
 * แต่ละตัวเลือก: ราคาที่กรอกไว้ในโครงการ (S.boq.matcost) → ไม่มีก็ใช้ราคาที่แถว BOQ จะได้จริงถ้าเลือกตัวนั้น (ลองคิดแล้วคืนค่าเดิม)
 * เลือกใช้แล้วราคาที่กรอกลงแถว BOQ เอง (priceBound ใน app.js) · ผูกราคาเองในแถวทับได้ */
'use strict';
const MC = { open: '' };
const mcAll = () => (S.boq.matcost = S.boq.matcost && typeof S.boq.matcost === 'object' ? S.boq.matcost : {});
/** การผูกที่ใช้คิดราคา = ราคาวัสดุที่เลือก + ที่ผูกเองในแถว */
const mcBinds = rs => MatCost.merge(MatCost.binds(rs, mtUseMats(), mcAll(), Survey.normUnit), S.boq.bind);
const mcLink = s => { const t = String(s || '').trim(); let u = null; try { u = /^https?:\/\//.test(t) ? new URL(t) : null; } catch (e) { /* ข้อความธรรมดา */ } return u ? `<a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${esc(u.hostname.replace(/^www\./, ''))}</a>` : esc(t); };
/** แถว BOQ ของชิ้น id ถ้าใช้วัสดุ m (null = ตามแบบ) — คิดบนสำเนาการเลือก */
function mcRow(id, m) {
  const f = mtFin(id); if (!f || !mtItems().length) return null;
  const sel0 = S.boq.matsel, mats0 = S.boq.mats, res0 = S.mepRes;
  try {
    const sel = JSON.parse(JSON.stringify(sel0)); sel.piece[id] = m ? m.id : '';
    S.boq.matsel = sel; S.boq.mats = m && !m.builtin ? Object.assign({}, mats0, { [m.id]: m }) : mats0;
    const rs = rows(), src = MatLib.isSteel(f) ? f.src : MatLib.isRacc(f) ? f.roof : id;
    const r = m ? rs.find(x => (x.mat_swap || []).some(y => y.id === id && y.mat === m.id) && MatCost.ownRow(x, m))
      : rs.find(x => x.by_src && x.by_src[src] > 0 && (MatLib.isSteel(f) ? x.key === 'paint_rust' : f.row ? x.key === f.row : !(x.spec && x.spec.t === 'insulation') && (MatLib.isRoof(f) ? x.spec && x.spec.t === 'cover' : true)));
    return r ? priceBound([r])[0] : null;
  } catch (e) { console.warn('คิดราคาวัสดุไม่สำเร็จ', e); return null; } finally { S.boq.matsel = sel0; S.boq.mats = mats0; S.mepRes = res0; }
}
/** ราคาต่อหน่วยของตัวเลือก {lo, hi, mat, labor, unit, src, own, range, warn} | null */
function mcPrice(id, m) {
  const c = m && mcAll()[m.id], r = mcRow(id, m);
  if (c) {
    const k = MatCost.calc(c); if (k.hi > 0) return Object.assign(k, { own: true, unit: c.unit, row: !!r,
      warn: k.range ? 'เป็นช่วงราคา ยังไม่ลง BOQ' : r && Survey.normUnit(r.unit) !== Survey.normUnit(c.unit) ? `หน่วยไม่ตรงแถว BOQ (${r.unit}) ยังไม่ลง BOQ` : '' });
  }
  if (!r || (r.mat_unit === null && r.lab_unit === null)) return null;
  const t = (r.mat_unit || 0) + (r.lab_unit || 0);
  return { lo: t, hi: t, mat: r.mat_unit, labor: r.lab_unit, unit: r.unit, src: [r.mat_src, r.lab_src].filter(Boolean).join(' · '), row: true, warn: r.mat_unit === null && !r.lab_only ? 'ยังไม่มีค่าวัสดุ' : r.lab_unit === null && !(r.ref && (r.ref.no_lab || r.ref.lab_none)) ? 'ยังไม่มีค่าแรง' : '' };
}
const mcTxt = p => p.range ? `<b>${fmt(p.lo, 0)}–${fmt(p.hi, 0)}</b> บาท/${esc(p.unit)}` : `<b>${fmt(p.lo)}</b> บาท/${esc(p.unit)} <span class="hint">(วัสดุ ${p.mat === null ? '–' : fmt(p.mat)} + ค่าแรง ${p.labor === null ? '–' : fmt(p.labor)})</span>`;
/** บรรทัดราคาของตัวเลือก · base = ราคาของที่ใช้อยู่ตอนนี้ */
function mcLine(m, p, base) {
  if (!p) return '<div class="hint">ยังไม่มีราคา</div>';
  const cmp = base && !p.range && !base.range && !p.warn && !base.warn && Survey.normUnit(p.unit) === Survey.normUnit(base.unit), d = cmp ? p.lo - base.lo : 0;
  const c = p.own ? mcAll()[m.id] : null, srcs = c ? [...new Set((Array.isArray(c.items) ? c.items : []).map(i => i.src).concat(c.laborSrc).filter(Boolean))] : [];
  return `<div class="mc-p">${mcTxt(p)}${Math.abs(d) >= 0.005 ? ` <span class="pill ${d < 0 ? 'ok' : 'warn'}">${d < 0 ? 'ถูกกว่าที่ใช้อยู่' : 'แพงกว่าที่ใช้อยู่'} ${fmt(Math.abs(d))}</span>` : ''}${p.warn ? ` <span class="pill warn">${esc(p.warn)}</span>` : ''}</div>`
    + (c ? `<div class="hint">${[c.asof ? 'สืบ ' + esc(c.asof) : '', srcs.map(mcLink).join(', '), esc(c.note || '')].filter(Boolean).join(' · ')}</div>` : p.src ? `<div class="hint">${esc(p.src)}</div>` : '');
}
/** ช่องกรอกราคาของวัสดุที่กดเปิด */
function mcEditor(m) {
  if (MC.open !== m.id) return '';
  const c = mcAll()[m.id] || {}, its = Array.isArray(c.items) ? c.items : [], u = esc(c.unit || 'หน่วยงาน');
  const f = (a, v, w, t) => `<input data-mc-f="${a}" value="${esc(v ?? '')}" ${t ? 'inputmode="decimal" class="r"' : ''} style="width:${w}">`;
  let h = `<div class="mc-ed" data-mc-id="${esc(m.id)}"><div class="form-grid"><label>คิดต่อหน่วย${f('unit', c.unit, '100%')}</label><label>วันที่สืบ${f('asof', c.asof, '100%')}</label><label>ข้อควรรู้${f('note', c.note, '100%')}</label></div>`;
  h += Array.isArray(c.range) ? `<div class="form-grid" style="margin-top:8px"><label>ราคารวมต่ำสุด (บาท/${u})${f('range.0', c.range[0], '100%', 1)}</label><label>ราคารวมสูงสุด${f('range.1', c.range[1], '100%', 1)}</label><label>แหล่งราคา${f('laborSrc', c.laborSrc, '100%')}</label></div>`
    : `<div class="table-wrap" style="margin-top:8px"><table class="boq mc-items"><tr><th>วัสดุ</th><th>ราคาที่พบ</th><th>รวม VAT</th><th>หน่วยขาย</th><th>ได้งาน/หน่วย</th><th>ใช้ต่อ ${u}</th><th>แหล่งราคา</th><th></th></tr>`
      + its.map((it, i) => `<tr><td>${f(`items.${i}.name`, it.name, '100%')}</td><td>${f(`items.${i}.price`, it.price, '80px', 1)}</td><td style="text-align:center"><input type="checkbox" data-mc-vat="${i}" ${it.vat ? 'checked' : ''} aria-label="ราคารวม VAT"></td><td>${f(`items.${i}.unit`, it.unit, '60px')}</td><td>${f(`items.${i}.per`, it.per, '60px', 1)}</td><td>${f(`items.${i}.use`, it.use, '60px', 1)}</td><td>${f(`items.${i}.src`, it.src, '120px')}</td><td><button class="btn small ghost" data-mc-a="idel" data-i="${i}" aria-label="ลบบรรทัด">×</button></td></tr>`).join('')
      + `<tr><td>ค่าแรง (บาท/${u})</td><td>${f('labor', c.labor, '80px', 1)}</td><td colspan="4"></td><td>${f('laborSrc', c.laborSrc, '120px')}</td><td></td></tr></table></div>`;
  return h + `<div class="btn-row">${Array.isArray(c.range) ? '<button class="btn small" data-mc-a="exact">กรอกเป็นราคาแน่นอน</button>' : '<button class="btn small" data-mc-a="iadd">+ วัสดุ</button><button class="btn small ghost" data-mc-a="range">กรอกเป็นช่วงราคา</button>'}${mcAll()[m.id] ? '<button class="btn small ghost" data-mc-a="clear">ล้างราคา</button>' : ''}</div></div>`;
}
function mcToggle(mid) {
  MC.open = MC.open === mid ? '' : mid; mtRenderList();
}
function mcBindList(box) {
  const ed = box.querySelector('.mc-ed'); if (!ed) return;
  const id = ed.dataset.mcId, all = mcAll();
  const cost = () => { if (!all[id]) { const r = mcRow(MT.pick, mtAll()[id]) || mcRow(MT.pick, null); all[id] = { unit: (r && r.unit) || 'ตร.ม.', asof: svThaiDate(), note: '', items: [], labor: 0, laborSrc: '' }; } return all[id]; };
  const done = () => { autosave(); renderAll(); mtRenderList(); };
  ed.querySelectorAll('[data-mc-f]').forEach(b => { b.onchange = () => { const ks = b.dataset.mcF.split('.'), lk = ks.pop(), t = ks.reduce((x, y) => x[y], cost()); t[lk] = b.inputMode === 'decimal' ? MatCost.num(b.value) : b.value.trim(); done(); }; });
  ed.querySelectorAll('[data-mc-vat]').forEach(b => { b.onchange = () => { cost().items[+b.dataset.mcVat].vat = b.checked; done(); }; });
  ed.querySelectorAll('[data-mc-a]').forEach(b => { b.onclick = () => {
    const a = b.dataset.mcA, c = a === 'clear' ? null : cost();
    if (a === 'clear') { delete all[id]; MC.open = ''; }
    else if (a === 'range') { const k = MatCost.calc(c); c.range = [k.lo, k.hi]; }
    else if (a === 'exact') { delete c.range; c.items = Array.isArray(c.items) ? c.items : []; }
    else if (a === 'idel') c.items.splice(+b.dataset.i, 1);
    else if (a === 'iadd') { c.items = Array.isArray(c.items) ? c.items : []; c.items.push({ name: '', price: 0, vat: true, unit: '', per: 1, use: 1, src: '' }); }
    done();
  }; });
}

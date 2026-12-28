/* UD Total Station — ปริมาณงานของอาคารที่สร้างในเว็บ (lib/buildtakeoff.js): ถอดใหม่เองทุกครั้งที่แก้อาคาร แล้วบอกว่ารวมอะไร ขาดอะไร
   ไม่เก็บปริมาณลงงาน เพราะคิดจากโมเดลได้เสมอ · หน้าอื่นวาดใหม่ตอนเปิด (btView) ไม่ใช่ทุกครั้งที่แก้ */
'use strict';
const BTK = { t: 0, view: false };
const btOn = () => !!(S.model && S.model.meta && S.model.meta.built && window.BuildTakeoff);
/** ถอดปริมาณเดี๋ยวนี้ · first = เพิ่งเปิดไฟล์ ถ้าไฟล์มีส่วนที่ถอดในเว็บไม่ได้ ให้ใช้ปริมาณที่มากับไฟล์ */
function btCalc(first) {
  clearTimeout(BTK.t); BTK.t = 0; if (!btOn()) return; const m = S.model; if (first && BuildTakeoff.why(m).length) return;
  if (BuildTakeoff.apply(m, `UD Total Station v${UD_VERSION.v}`)) BuildTakeoff.hash(m).catch(() => {});
}
/** หลังแก้อาคาร: รวมการแก้ที่ติดกันเป็นครั้งเดียว */
function btSoon() { if (!btOn()) return; clearTimeout(BTK.t); BTK.view = true; BTK.t = setTimeout(() => { btCalc(); if ($('#page-analysis.active')) btBoxes(); else btView(); }, 0); }
/** ก่อนเปิดหน้าอื่น: ถอดที่ค้างให้เสร็จ แล้ววาดทุกหน้าใหม่ถ้าอาคารเปลี่ยน */
function btView() { if (BTK.t) btCalc(); if (!BTK.view) return; BTK.view = false; if (btOn()) renderAll(); }

function btHtml(go) {
  if (!btOn()) return ''; const m = S.model, W = (m.walls || []).filter(w => w.gen), no = BuildTakeoff.why(m), t = BuildTakeoff.todo(m);
  if (no.length) return `<p><span class="pill warn">ถอดปริมาณในเว็บไม่ได้</span> โมเดลมี${esc(no.join(' '))} ซึ่งไม่ได้สร้างในเว็บ ถ้าแก้อาคารแล้วต้องถอดปริมาณใหม่ด้วยวิธีเดิม</p>`;
  const L = [];
  if (t.foot) L.push([`ฐานราก ${t.foot} จุดยังไม่มีขนาด จึงยังไม่มีงานดิน งานฐานราก และเข็ม`, 'foot', 'หาขนาดฐานราก']);
  if (t.bars) L.push([`ชิ้นส่วนคอนกรีต ${t.bars} ชิ้นยังไม่มีเหล็กเสริม ปริมาณเหล็กจึงยังไม่ครบ`, 'design', 'ไปหน้าออกแบบ']);
  if (t.stair) L.push([`บันได ${t.stair} ช่วงยังไม่มีเหล็กเสริม`, 'design', 'ไปหน้าออกแบบ']);
  const P = (m.slabs || []).filter(s => s.kind === 'precast'), tp = P.find(s => s.topping !== undefined);
  if (t.top) L.push([`พื้นสำเร็จรูป ${t.top} แผ่นยังไม่ระบุความหนาคอนกรีตทับหน้า ตอนนี้คิดหนาเท่าพื้นทั้งแผ่น`]);
  if (P.length) L.push(['เหล็กตะแกรงในคอนกรีตทับหน้าพื้นสำเร็จรูปยังไม่ได้ถอดปริมาณ']);
  if (t.wload) L.push([`คาน ${t.wload} ตัวมีแต่น้ำหนักผนัง ยังไม่มีตัวผนัง จึงไม่มีงานผนัง`, 'wall', 'ใส่ผนัง']);
  if (t.wother) L.push([`ผนังชนิดอื่น ${t.wother} ผืนยังไม่มีรายการตัวผนังใน BOQ มีเฉพาะงานฉาบและทาสี`]);
  if (W.length && (m.roofs || []).length) L.push(['ผนังใต้จั่วเหนือคานบนสุดยังไม่ได้สร้าง จึงยังไม่มีในปริมาณ']);
  if (t.brace) L.push([`ค้ำยันคอนกรีต ${t.brace} ชิ้นยังไม่ได้ถอดปริมาณ`]);
  return `<p>ปริมาณโครงสร้าง${(m.stairs || []).length ? ' บันได' : ''} หลังคา${W.length ? ' ผนัง ประตูหน้าต่าง' : ''}คิดจากอาคารที่สร้างในเว็บ เปลี่ยนตามเมื่อแก้อาคาร · <b>ยังไม่รวม</b> ${W.length ? '' : 'ผนัง ประตูหน้าต่าง '}${(m.stairs || []).length ? 'ราวจับ วัสดุปูขั้นบันได ' : ''}วัสดุปูพื้น ฝ้า กระเบื้องผนัง และงานระบบ</p>`
    + L.map(([x, k, b]) => `<div class="bt-row"><span><span class="pill warn">ยังไม่ครบ</span> ${x}</span>${k ? `<button class="btn small" data-bt="${k}">${b}</button>` : ''}</div>`).join('')
    + (P.length ? `<label class="bt-row">ความหนาคอนกรีตทับหน้าพื้นสำเร็จรูป (ม.) <input data-bttop inputmode="decimal" style="width:90px" value="${tp ? esc(tp.topping) : ''}"></label>` : '')
    + (go ? '<div class="btn-row"><button class="btn small" data-bt="qcalc">ดูที่มาของปริมาณ</button><button class="btn small" data-bt="boq">เปิด BOQ</button></div>' : '');
}
function btGo(k) {
  const at = { foot: 'foot', wall: 'gen' }[k]; if (at) { AN.mode = 'model'; AL.open = true; AL.tab = at; }
  $(`.nav-tab[data-tab=${at ? 'analysis' : k}]`).click(); if (!at) return;
  renderAnalysis(); const p = $('.an-set'); if (p) p.scrollIntoView({ block: 'start' });
}
/** ความหนาคอนกรีตทับหน้า ใช้กับพื้นสำเร็จรูปทุกแผ่น · t ของพื้น = หนารวม น้ำหนักจึงไม่เปลี่ยน */
function btTop(v) {
  const t = alNum(v), P = S.model.slabs.filter(s => s.kind === 'precast');
  if (!(t > 0) || P.some(s => t >= s.t)) { toast('ความหนาคอนกรีตทับหน้าต้องมากกว่า 0 และน้อยกว่าความหนาพื้นทั้งหมด'); return btBoxes(); }
  alEdit(m => { m.slabs = m.slabs.map(s => (s.kind === 'precast' ? Object.assign({}, s, { topping: t }) : s)); }, 'ใส่ความหนาคอนกรีตทับหน้าแล้ว'); btView();
}
function btBoxes() {
  $$('.bt-box').forEach(d => { d.innerHTML = btHtml(d.dataset.go === '1'); d.hidden = !d.innerHTML; });
  $$('.bt-box [data-bt]').forEach(b => { b.onclick = () => btGo(b.dataset.bt); });
  $$('.bt-box [data-bttop]').forEach(b => { b.onchange = () => btTop(b.value); });
}
/** ข้อสมมติที่แสดงในหน้าโครงการ: ข้อความรายชิ้นว่ายังไม่มีเหล็กเสริม บอกเป็นจำนวนในกล่องข้างบนแล้ว */
const btNotes = L => (btOn() ? L.filter(n => !/: ยังไม่มีเหล็กเสริม/.test(n)) : L);

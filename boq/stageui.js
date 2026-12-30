/* UD Total Station — โครงหน้าโมเดล 3D (v9.6): แผงข้างสองหน้า (แสดงผล / ชิ้นที่เลือก) และแผงล่างที่จำสถานะ
   โหลดก่อน app.js · app.js เรียก bindStageUi() ใน bind() */
function dockSave() {   // จำแท็บและการย่อของแผงล่าง
  const t = $('.dock-tab.active[data-dock]');
  try { localStorage.setItem('ud.dock', JSON.stringify({ min: $('#dock').classList.contains('min'), tab: t ? t.dataset.dock : 'time' })); } catch (e) { /* */ }
}
function sideTab(name) {
  $('#stage').classList.toggle('side-layers', name === 'layers');
  $('#st-layers').classList.toggle('on', name === 'layers'); $('#st-pick').classList.toggle('on', name === 'pick');
}
// ---------- ชุดแสดงผล "เหมือนจริง" แบบหน้าตาจริง (lib/houselook.js): มุมมองที่เตรียมไว้ เวลา เส้นขอบ ต้นไม้
function houseTime() { const h = +$('#house-hour').value, m = Math.round(h * 60); $('#house-time').textContent = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} น.`; }
function houseSync(on) {
  const v = S.viewer, H = v && v.house; $('#stage').classList.toggle('house', on); $('#house-bar').hidden = !on;
  if (!on || !H) return;
  houseSets(); $('#house-hour').value = SUN.on ? SUN.hour : H.o.hour; houseTime(); $('#house-edge').setAttribute('aria-pressed', H.o.edges); $('#house-plant').setAttribute('aria-pressed', H.o.plants);
  const V = v.houseViews(), s = $('#house-view'); s.innerHTML = '<option value="">เลือกมุมมอง</option>' + V.map((q, i) => `<option value="${i}">${esc(q.name)}</option>`).join(''); s.hidden = !V.length;
  $('#house-plant').hidden = H.o.see || !(((S.model || {}).drawing || {}).scene || {}).garden;
}
function houseSets() { const v = S.viewer; $$('#house-bar [data-hset]').forEach(b => { const q = v && v.house ? v.houseHas(b.dataset.hset) : null; b.hidden = q === null; b.setAttribute('aria-pressed', !!q); }); }
/** ปุ่มชุดแสดงผลตรงกับแนวที่ฉายอยู่: ไม่มี = เหมือนจริง · แนวเดียว = ชุดนั้น · หลายแนว = ไม่มีปุ่มไหนติด */
function presetSync() {
  const v = S.viewer, o = v && v.house && v.house.o; if (!o) return;
  if (o.see && !v.walk) { $$('.preset').forEach(b => b.classList.toggle('on', b.dataset.preset === 'see')); return; }
  const on = ['struct', 'plumb', 'elec'].filter(k => v.houseHas(k)).concat(v.xray ? ['rebar'] : [], o.show ? ['roof'] : []), other = !on.length && v._sysGroups().size, k = other ? '' : on.length ? (on.length === 1 ? on[0] : '') : 'all';
  $$('.preset').forEach(b => b.classList.toggle('on', b.dataset.preset === k));
}
function houseModel() {   // เปิดโมเดล: เริ่มที่เหมือนจริงเสมอ · มีมุมมองเตรียมไว้ก็ใช้มุมนั้น
  if (!S.viewer || !S.viewer.setHouse) return; applyPreset('all'); const c = ((S.model || {}).drawing || {}).scene; if (!c) return; const i = c.start ?? 0; if (S.viewer.houseViews()[i]) { S.viewer.houseView(i); $('#house-view').value = i; }
}
function bindHouseUi() {
  const v = () => S.viewer, tg = (id, k) => { $(id).onclick = () => { const H = v() && v().house; if (!H) return; v().houseOpt({ [k]: !H.o[k] }); $(id).setAttribute('aria-pressed', H.o[k]); }; };
  $$('#house-bar [data-hset]').forEach(b => { b.onclick = () => { if (!v() || !v().house) return; const k = b.dataset.hset; v().houseSet(k, !v().houseHas(k)); presetSync(); syncLayers(); }; });
  tg('#house-edge', 'edges'); tg('#house-plant', 'plants');
  $('#house-hour').oninput = e => { houseTime(); if (!v()) return; v().houseOpt({ hour: +e.target.value }); if (SUN.on) { sunStop(); SUN.hour = +e.target.value; sunApply(); } };   // แสงตามเวลาเปิดอยู่ = เลื่อนเวลาเดียวกัน
  $('#house-view').onchange = e => { if (e.target.value !== '' && v()) v().houseView(+e.target.value); };
}
function bindStageUi() {
  bindHouseUi();
  const box = $('#pick-info'); let last = '';
  $('#st-layers').onclick = () => sideTab('layers'); $('#st-pick').onclick = () => sideTab('pick');
  // เลือกชิ้นใหม่ = สลับไปหน้า "ชิ้นที่เลือก" · วาดชิ้นเดิมซ้ำ (ราคาเปลี่ยน ฯลฯ) ไม่สลับ
  const sync = () => {
    const on = !!box.firstElementChild, id = on ? (box.querySelector('.pk-head') || box).textContent.trim() : '';
    $('#stage').classList.toggle('picked', on); $('#st-pick').disabled = !on;
    if (id !== last) { last = id; sideTab(on ? 'pick' : 'layers'); }
  };
  new MutationObserver(sync).observe(box, { childList: true }); sync();
  let st = null; try { st = JSON.parse(localStorage.getItem('ud.dock') || 'null'); } catch (e) { /* */ }
  if (st && st.tab && st.tab !== 'sun') setDock(st.tab);   // แสงตามเวลาต้องกดเปิดเอง
  dockMin(st ? !!st.min : true);
}

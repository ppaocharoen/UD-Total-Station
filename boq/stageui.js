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
function bindStageUi() {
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

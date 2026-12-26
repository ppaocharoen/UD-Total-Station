/* UD Total Station — กรอบหัวแบบบนทุกหน้า (v11.0): ชื่อหน้า โครงการ ยอดเงิน พื้นที่ ภาพอาคาร
   แสดงบนจอของธีมปกติเท่านั้น (skin.css) ไม่พิมพ์ · ไม่คิดตัวเลขเอง รับยอดชุดเดียวกับแถบล่างของหน้า BOQ จาก boqTotal() */
const TBLK = { t: null, pages: { project: ['โครงการ', ''], survey: ['ราคาสืบ', 'จากร้านค้า'], boq: ['BOQ', 'ปริมาณงานและราคา'], qcalc: ['คำนวณ', 'ปริมาณงาน'], plan: ['แผนงาน', 'และงวดงาน'], analysis: ['วิเคราะห์', 'โครงสร้าง'], design: ['ออกแบบ', 'โครงสร้าง'], diff: ['เทียบรุ่น', 'โมเดล'] } };
function tblkInit() {
  Object.entries(TBLK.pages).forEach(([id, [a, b]]) => {
    const pg = $('#page-' + id); if (!pg) return;
    const el = document.createElement('div'); el.className = 'tblk no-print';
    el.innerHTML = `<div class="tblk-t"><small></small><div role="heading" aria-level="1"><em>${a}</em>${b ? ' ' + b : ''}</div></div><dl></dl>`;
    pg.prepend(el);
  });
  // ชื่อโครงการใช้ข้อความเดียวกับแถบบน
  const sync = () => $$('.tblk small').forEach(x => { x.textContent = $('#meta-proj').textContent; });
  new MutationObserver(sync).observe($('#meta-proj'), { childList: true, characterData: true, subtree: true }); sync();
}
/** t = ยอดรวมจาก boqTotal() */
function tblkFill(t) {
  if (t) TBLK.t = t;
  const c = TBLK.t, has = !!S.model, img = has && window.TSProj ? TSProj.image() : '';
  const cell = (k, v, cls) => `<div class="${cls || ''}"><dt>${k}</dt><dd>${v}</dd></div>`;
  const n = has ? (S.priced || []).length : 0;
  const h = !has || !c ? '' : [
    cell(c.noTot ? 'ยอดรวม' : c.est ? 'คิดเพียง' : 'ราคากลาง', c.noTot ? 'ยังสรุปไม่ได้' : fmt(c.show) + ' บาท', 'tblk-sum'),
    c.p.area ? cell('พื้นที่', fmt(c.p.area) + ' ตร.ม.') : '',
    c.nNo ? cell('ยังไม่มีราคา', c.nNo + ' รายการ', 'miss') : n ? cell('รายการ', n) : ''].join('');
  $$('.tblk').forEach(el => {
    const dl = el.querySelector('dl'); if (dl.innerHTML !== h) dl.innerHTML = h;
    let im = el.querySelector('img'); if (!img) { if (im) im.parentNode.remove(); return; }
    if (!im) { const box = document.createElement('span'); box.className = 'tblk-pic'; im = document.createElement('img'); im.alt = ''; box.append(im); el.append(box); }
    if (im.src !== img) im.src = img;
  });
}
tblkInit();

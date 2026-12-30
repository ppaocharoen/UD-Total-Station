/* design.js — แท็บออกแบบโครงสร้าง (WSD) ใช้ lib/rcwsd.js
 * เกณฑ์ออกแบบ + คาน + พื้น (สองทาง / ทางเดียว / ยื่น) + เสาปลอกเดี่ยว + ฐานแผ่ → เหล็กเสริมเขียนลง design ของโมเดล
 * ใช้ตัวแปรร่วมจาก app.js: S, $, $$, esc, fmt, toast, download, autosave, buildLayers
 */
'use strict';
const DSG_DEF = () => ({ crit: { F: 0.45, mode: 1, fy: 4000, fyv: 2400, cov: 2.5, dias: [12, 16, 20, 25], slabFy: 2400, slabCov: 2, slabDias: [9, 12], colCov: 3, colDias: [12, 16, 20], ftCov: 7.5, qa: '', gamma: 1800, ftDias: [12, 16], plateFy: 2400, pileFc: 350, gbNoT: 0, slabStyle: 'top', slabTopK: 0.25, ftRingN: 1, ftRingD: 9, pcRingN: 1, pcRingD: 9, stStepD: 9, stStepS: 0.2, stNoseD: 9 }, beams: {}, slabs: {}, cols: {}, foots: {}, piles: {}, plates: {}, stairs: {}, stairsManual: [], retains: {}, retainsManual: [], sel: '' });
const SLAB_DIAS = fy => fy <= 2400 ? [9, 12, 15] : [10, 12, 16];
function dsg() {
  const b = S.boq; if (!b.dsg) b.dsg = DSG_DEF();
  const d = b.dsg; if (!d.crit || !d.crit.slabStyle) d.crit = Object.assign({}, d.crit, { slabStyle: 'bent' });   // งานเดิมที่ยังไม่มีค่านี้ใช้คอม้ามาตลอด ปริมาณต้องไม่เปลี่ยนเอง
  d.crit = Object.assign(DSG_DEF().crit, d.crit || {}); d.beams = d.beams || {}; d.slabs = d.slabs || {}; d.cols = d.cols || {}; d.foots = d.foots || {}; d.plates = d.plates || {}; d.stairs = d.stairs || {}; d.stairsManual = d.stairsManual || []; return d;
}
const df2 = (x, n = 2) => (x === null || x === undefined || Number.isNaN(+x)) ? '-' : (+x).toLocaleString('en-US', { minimumFractionDigits: n, maximumFractionDigits: n });
/** ชื่อโครงการในหัวรายการคำนวณ (โหมดอย่างง่าย = ชื่อโครงการออกแบบ) */
const dsgPjName = pj => (typeof simpMode === 'function' && simpMode() ? (simp().name || 'ร่าง') : String(pj.name || (S.model && S.model.meta.name) || '').replace(/\s*—\s*Step\s.*$/, ''));
const okTag = ok => ok ? '<b class="d-ok">ผ่าน</b>' : '<b class="d-ng">ไม่ผ่าน</b>';

/* แผงรายการคำนวณ (Earth 29 พ.ย. 2569): จอกว้าง = แผงด้านขวาค้างไว้ ตารางยังแตะแถวอื่นได้ · มือถือ = เต็มจอ · ◀ ▶ เลื่อนชิ้น · Esc ปิด */
function dsgDrawer(h, pane = 'dsg-body') {
  if (!h || !/dsg-rep/.test(h)) return '';
  return `<aside id="dsg-report" class="dsg-drawer" data-pane="${pane}"><div class="dsg-dbar no-print"><button class="btn small" data-dnav="-1" title="ชิ้นก่อนหน้า (←)">◀</button><span class="dsg-dpos hint"></span><button class="btn small" data-dnav="1" title="ชิ้นถัดไป (→)">▶</button><span class="dsg-dsp"></span><button class="btn small" data-dclose="1" title="ปิด (Esc)">✕ ปิด</button></div>${h}</aside>`;
}
const dsgDrawerRows = dr => $$('#' + dr.dataset.pane + ' tr.row').filter(tr => !dr.contains(tr) && tr.offsetParent !== null);
function dsgDrawerBind(scroll, onClose) {
  const dr = $('#dsg-report');
  document.body.classList.toggle('dsg-open', !!dr);
  if (!dr) return;
  dr.scrollTop = scroll || 0;
  const rows = dsgDrawerRows(dr), i = rows.findIndex(tr => tr.classList.contains('sel'));
  const pos = dr.querySelector('.dsg-dpos'); if (pos) pos.textContent = i >= 0 ? `${i + 1}/${rows.length}` : '';
  dr.querySelectorAll('[data-dnav]').forEach(b => { const k = i + +b.dataset.dnav; b.disabled = i < 0 || k < 0 || k >= rows.length;
    b.onclick = () => { const tr = dsgDrawerRows(dr)[k]; if (!tr) return; tr.click(); const t2 = $('#' + dr.dataset.pane + ' tr.row.sel'); if (t2) t2.scrollIntoView({ block: 'nearest' }); }; });
  const x = dr.querySelector('[data-dclose]'); if (x) x.onclick = onClose || (() => { dsg().sel = ''; renderDesign(); });
}
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('keydown', e => {
  const dr = $('#dsg-report'); if (!dr || !(dr.closest('.page') || {classList:{contains:()=>1}}).classList.contains('active') || ['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target || {}).tagName)) return;
  if (e.key === 'Escape') { const b = dr.querySelector('[data-dclose]'); if (b) b.click(); }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const b = dr.querySelector(`[data-dnav="${e.key === 'ArrowLeft' ? -1 : 1}"]`); if (b && !b.disabled) { e.preventDefault(); b.click(); } }
});

/** f'c ของชิ้น (จากวัสดุในโมเดล) */
function dsgFcp(mid) {
  const m = S.model, ms = m.materials || [], x = (m.members || []).find(y => y.id === mid);
  const mt = x && ms.find(y => y.id === x.material && y.kind === 'concrete');
  return RcWsd.fcCyl(mt || ms.find(y => y.kind === 'concrete'));   // ลูกบาศก์ → ทรงกระบอก (Earth 4 พ.ย. 2569)
}
function dsgCrit(fcp) { const c = dsg().crit; return RcWsd.criteria({ fcp, F: +c.F, mode: +c.mode, fy: +c.fy, fyv: +c.fyv }); }

/** ผลวิเคราะห์ที่ใช้ออกแบบ: โมเดลมีผล SAP = ใช้ผล SAP (ยกเว้นแก้วัสดุหรือน้ำหนักในแท็บวิเคราะห์แล้ว ผล SAP เป็นของค่าเดิม) · ไม่มี = ผลจากแท็บวิเคราะห์ (คำนวณเมื่อเรียกครั้งแรก ไม่เขียนลงโมเดล) */
const DSG_WEB = 'ผลวิเคราะห์ในเว็บ';
const dsgHasSap = m => !!(m && m.results && Object.keys(m.results.members || {}).length);
function dsgRes() { const m = S.model; if (!m) return {}; return ((!dsgHasSap(m) || (typeof alEdited === 'function' && alEdited())) && typeof anResults === 'function' && anResults()) || m.results || {}; }
/** ที่มาของแรงที่ใช้ออกแบบ ('SAP' หรือผลวิเคราะห์ในเว็บ) */
const dsgSrc = () => (dsgRes().engine === 'web' ? DSG_WEB : 'SAP');
/** ต่อท้ายที่มาในผลออกแบบที่เขียนลงโมเดล เมื่อแรงมาจากเว็บ */
/** ที่มาของแรงในรายการคำนวณ (ข้อความในเอกสาร ไม่ใช่บนหน้าจอ) */
const dsgRepSrc = s => (!s ? '' : s === 'กรอกเอง' ? ' · แรงตามที่กำหนด' : ' · แรงจาก' + esc(String(s).replace(DSG_WEB, 'การวิเคราะห์โครงข้อแข็ง 3 มิติ').replace(/^SAP/, ' SAP2000')));
const dsgSrcNote = inp => (inp && String(inp.src || '').startsWith(DSG_WEB) ? ' · แรงจาก' + DSG_WEB : '');
/** ข้อความบอกที่มาของแรงบนหน้าออกแบบ */
function dsgSrcHtml() {
  const m = S.model, r = dsgRes(), n = Object.keys(r.members || {}).length; if (!m) return '';
  if (r.engine === 'web') return `<b>แรงจากแท็บวิเคราะห์ในเว็บ</b> (${n} ชิ้น ${r.cases_used.length} ชุดตัวคูณน้ำหนักบรรทุก) เพราะ${dsgHasSap(m) ? 'แก้วัสดุหรือน้ำหนักในเว็บแล้ว ผล SAP ในโมเดลเป็นของค่าเดิม' : 'โมเดลนี้ยังไม่มีผล SAP'} ใช้ออกแบบขั้นต้น ให้วิศวกรตรวจก่อนใช้จริง — แก้ในช่องได้ ช่องที่แก้จะใช้แทน`;
  if (n) return `แรงจากผลวิเคราะห์ SAP (${n} ชิ้น)${r.stale ? ' <span class="pill warn">โมเดลแก้หลังวิเคราะห์</span>' : ''} — แก้ในช่องได้ ช่องที่แก้จะใช้แทนผล SAP`;
  const why = typeof anResultsWhy === 'function' ? anResultsWhy() : ''; return `ยังไม่มีแรงให้ใช้${why ? ': ' + esc(why) : ''} — กรอก M+ (กลางช่วง) M− (ที่ฐานรองรับ) V T ของแต่ละคานเองได้`;
}

/** คานในโมเดล + ประเภทคาน (เดาจากการต่อเนื่อง) + แรงจากผลวิเคราะห์ */
function dsgBeamList() {
  const m = S.model; if (!m) return [];
  const N = Object.fromEntries((m.nodes || []).map(n => [n.id, n])), sec = Object.fromEntries((m.sections || []).map(s => [s.id, s]));
  const beams = (m.members || []).filter(x => (x.type === 'beam' || x.type === 'tie_beam') && sec[x.section] && sec[x.section].kind === 'rc_rect');
  const all = m.members || [], sup = new Set((m.supports || []).map(s => s.node));
  const dir = x => { const a = N[x.i], b = N[x.j]; const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L]; };
  const res = dsgRes().members || {};
  // อาคารที่สร้างในเว็บ: ปลายคานวางกลางช่วงของคานหรือเสาตัวอื่น (คานซอย คานขอบช่อง คานชานพัก) = มีที่รองรับ ไม่ใช่คานยื่น
  const rest = (n, x) => !!(m.meta && m.meta.built) && all.some(y => { if (y === x || !['column', 'beam', 'tie_beam'].includes(y.type)) return false; const p = N[y.i], q = N[y.j], d = [q.x - p.x, q.y - p.y, q.z - p.z], w = [n.x - p.x, n.y - p.y, n.z - p.z], L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, t = L2 ? (d[0] * w[0] + d[1] * w[1] + d[2] * w[2]) / L2 : -1; return t > 0 && t < 1 && Math.hypot(w[0] - t * d[0], w[1] - t * d[1], w[2] - t * d[2]) < 0.01; });
  return beams.map(x => {
    const a = N[x.i], b = N[x.j], s = sec[x.section], L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), u = dir(x);
    const endInfo = nid => {
      const oth = all.filter(y => y !== x && (y.i === nid || y.j === nid));
      const cont = oth.some(y => (y.type === 'beam' || y.type === 'tie_beam') && N[y.i] && N[y.j] && Math.abs(dir(y)[0] * u[0] + dir(y)[1] * u[1]) > 0.95);
      const held = sup.has(nid) || oth.some(y => y.type === 'column' || y.type === 'beam' || y.type === 'tie_beam') || rest(N[nid], x);
      return { cont, free: !held };
    };
    const ei = endInfo(x.i), ej = endInfo(x.j);
    const auto = (ei.free || ej.free) ? 4 : (ei.cont && ej.cont) ? 3 : (ei.cont || ej.cont) ? 2 : 1;
    const r = res[x.id], env = k => r && r[k] ? r[k] : null;
    let sap = null;
    if (r) {
      const M3 = env('M3') || {}, V2 = env('V2') || {}, T = env('T') || {};
      sap = { Mpos: Math.max(0, +M3.max || 0), Mneg: Math.max(0, -(+M3.min || 0)), V: Math.max(Math.abs(+V2.max || 0), Math.abs(+V2.min || 0)), T: Math.max(Math.abs(+T.max || 0), Math.abs(+T.min || 0)),
        combo: [M3.combo_max, M3.combo_min, V2.combo_max].filter(Boolean).filter((v, i, A) => A.indexOf(v) === i).join(', ') };
    }
    return { id: x.id, mark: x.mark || '', kind: x.type, level: x.level || '', b: +s.b, h: +s.h, L, auto, sap, fcp: dsgFcp(x.id) };
  });
}
/** ค่าที่ใช้ออกแบบของคาน: ผู้ใช้กรอก > ผล SAP */
function dsgInput(bm) {
  const u = dsg().beams[bm.id] || {}, sp = bm.sap || {};
  const pick = k => (u[k] !== undefined && u[k] !== '') ? +u[k] : (sp[k] !== undefined ? sp[k] : null);
  const f = { Mpos: pick('Mpos'), Mneg: pick('Mneg'), V: pick('V'), T: pick('T') || 0 };
  const src = ['Mpos', 'Mneg', 'V', 'T'].some(k => u[k] !== undefined && u[k] !== '') ? 'กรอกเอง' : bm.sap ? dsgSrc() : '';
  // M4b ก้อน 5: ตัวเลือกโครงการ "ไม่คิดแรงบิดคานคอดิน" — ตัดเฉพาะ T จาก SAP ของคานคอดิน (T ที่กรอกเองยังใช้)
  let noT = null;
  if (bm.kind === 'tie_beam' && +dsg().crit.gbNoT && !(u.T !== undefined && u.T !== '') && f.T) { noT = f.T; f.T = 0; }
  return { f, type: +(u.type || bm.auto), src, has: f.Mpos !== null || f.Mneg !== null, noT };
}
function dsgRun(bm) {
  const c = dsg().crit, inp = dsgInput(bm); if (!inp.has) return null;
  // M4b ก้อน 6: คานคอดินช่วงสั้น h/L เกินเกณฑ์คานลึก = เตือนอย่างเดียว (Earth 28 พ.ย. 2569)
  const crit = Object.assign(dsgCrit(bm.fcp), { deepWarn: bm.kind === 'tie_beam' }), g = { b: bm.b, h: bm.h, L: bm.L, type: inp.type, cov: +c.cov };
  const d = RcWsd.beamDesign({ Mpos: inp.f.Mpos || 0, Mneg: inp.f.Mneg || 0, V: inp.f.V || 0, T: inp.f.T || 0 }, g, crit, { dias: (c.dias || []).map(Number).sort((a, b) => a - b) });
  return Object.assign(d, { crit, g, inp });
}
const rbText = (rb, fy) => {
  if (!rb) return '-';
  const B = (a, s = '') => a ? `${a[0]}-${RcWsd.barName(a[1], fy)}${s}` : '';
  return [`บน ${B(rb.top)}${rb.extra_top ? ' + ' + B(rb.extra_top, ' เสริม') : ''}`, `ล่าง ${B(rb.bot)}${rb.extra_bot ? ' + ' + B(rb.extra_bot, ' เสริม') : ''}`,
    `ปลอก ${rb.double_stirrup ? '2×' : ''}${tieName(rb.stirrup[0])} @${rb.stirrup[1]}${rb.stirrup[2] && +rb.stirrup[2] !== +rb.stirrup[1] ? '/' + rb.stirrup[2] : ''}${rb.double_end ? ` (คู่ช่วงหัวเสา ${rb.double_end} ม.)` : ''}`].join(' · ');
};

// ------------------------------------------------------------------ หน้าจอ
function renderDesign() {
  const box = $('#dsg-body'); if (!box) return;
  if (typeof renderSimple === 'function' && (!S.model || S.dmode === 'simple')) { renderSimple(box); return; }   // M6 ก้อน 5: โหมดอย่างง่าย (boq/simple.js)
  if (!S.model) { box.innerHTML = '<div class="card hint">เปิดโมเดลก่อน</div>'; return; }
  const D = dsg(), c = D.crit, beams = dsgBeamList(), fcp = beams[0] ? beams[0].fcp : dsgFcp(''), cr = dsgCrit(fcp);
  S.dsgOut = {};
  beams.forEach(bm => { S.dsgOut[bm.id] = dsgRun(bm); });
  const slabs = dsgSlabList(); S.dsgSlab = {}; slabs.forEach(sl => { S.dsgSlab[sl.id] = dsgSlabRun(sl); });
  const cols = dsgColList(); S.dsgCol = {}; cols.forEach(x => { S.dsgCol[x.id] = dsgColRun(x); });
  const allF = dsgFootList(), foots = allF.filter(x => x.kind === 'spread'), piles = allF.filter(x => x.kind === 'pile_cap');
  S.dsgFoot = {}; foots.forEach(x => { S.dsgFoot[x.id] = dsgFootRun(x); });
  S.dsgPile = {}; piles.forEach(x => { S.dsgPile[x.id] = dsgPileRun(x); });
  S.dsgStrap = {}; foots.forEach(x => { const pid = ((D.foots || {})[x.id] || {}).strap, y = pid && foots.find(f => f.id === pid && f.id !== x.id); if (y) { const r = dsgStrapRun(x, y); S.dsgStrap[x.id] = r; if (r.ext) { S.dsgFoot[x.id] = r.ext; S.dsgFoot[y.id] = r.int; } } });
  dsgGroups(cols, foots, beams, piles);
  dsgApplyPicks();   // 7a-2 ก้อน 2: ชนิดที่เลือกเหล็กเอง → การ์ด/รายการคำนวณ/รูปขยายใช้เหล็กที่เลือก
  const retains = dsgRetainList(); S.dsgRetain = {}; retains.forEach(x => { S.dsgRetain[x.id] = dsgRetainRun(x); });
  const plates = dsgPlateList(); S.dsgPlate = {}; plates.forEach(x => { S.dsgPlate[x.id] = dsgPlateRun(x); });
  const stairs = dsgStairList(); S.dsgStair = {}; stairs.forEach(x => { S.dsgStair[x.id] = dsgStairRun(x); });
  const stl = dsgSteelRun(), stlG = stl ? dsgSteelGroups(stl) : null;
  const opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  const done = beams.filter(b => S.dsgOut[b.id]), pass = done.filter(b => S.dsgOut[b.id].ok).length;
  const dScroll = ($('#dsg-report') || {}).scrollTop || 0;
  const tab = typeof dsgTab === 'function' ? dsgTab() : 'rc';
  if (D.sel && typeof dsgSelTab === 'function' && dsgSelTab(D.sel, false) !== tab) D.sel = '';   // สลับแท็บ → ปิดรายการคำนวณของอีกแท็บ
  const rcHtml = `<div class="card"><h2>เกณฑ์ออกแบบ คสล. (WSD)</h2>
    <div class="form-grid dsg-crit">
      <label>f'c คอนกรีต ทรงกระบอก (จากวัสดุในโมเดล · ค่าลูกบาศก์แปลงตามบัญชีคอนกรีตผสมเสร็จ เช่น 240 → 210)<input value="${fcp} ksc" disabled></label>
      <label><span class="hl">หน่วยแรงอัดที่ยอมให้ fc${hb('cFc')}</span><select data-dc="mode">${opt(1, c.mode, '0.45 f\'c ไม่เกิน 65 ksc (ตามกฎหมาย)')}${opt(2, c.mode, '0.45 f\'c (มีการควบคุมคุณภาพ)')}</select></label>
      <label>สัดส่วน fc / f'c<select data-dc="F">${opt(0.45, c.F, '0.45')}${opt(0.375, c.F, '0.375')}</select></label>
      <label>เหล็กหลัก<select data-dc="fy">${opt(3000, c.fy, 'SD30 (fy 3,000)')}${opt(4000, c.fy, 'SD40 (fy 4,000)')}${opt(5000, c.fy, 'SD50 (fy 5,000)')}</select></label>
      <label>เหล็กปลอก<select data-dc="fyv">${opt(2400, c.fyv, 'SR24 (fy 2,400)')}</select></label>
      <label><span class="hl">ระยะหุ้มคาน (ซม.)${hb('cCov')}</span><input data-dc="cov" inputmode="decimal" value="${esc(c.cov)}"></label>
      <label>เหล็กพื้น<select data-dc="slabFy">${opt(2400, c.slabFy, 'SR24 (fy 2,400)')}${opt(3000, c.slabFy, 'SD30 (fy 3,000)')}${opt(4000, c.slabFy, 'SD40 (fy 4,000)')}</select></label>
      <label>ระยะหุ้มพื้น (ซม.)<input data-dc="slabCov" inputmode="decimal" value="${esc(c.slabCov)}"></label>
      <label><span class="hl">แบบเหล็กพื้น (ค่าตั้งต้น · เลือกรายแผ่นได้)${hb('sStyle')}</span><select data-dc="slabStyle">${SLAB_STYLES.map(([v, t]) => opt(v, c.slabStyle, t)).join('')}</select></label>
      <label><span class="hl">ระยะจุดดัดคอม้า และเหล็กบนบันได (× ช่วงที่เหล็กวิ่ง จากศูนย์คาน)${hb('sStyle')}</span><input data-dc="slabTopK" inputmode="decimal" value="${esc(c.slabTopK ?? 0.25)}"></label>
      <label>ระยะหุ้มเสา (ซม.)<input data-dc="colCov" inputmode="decimal" value="${esc(c.colCov)}"></label>
      <label>ระยะหุ้มฐานราก (ซม.)<input data-dc="ftCov" inputmode="decimal" value="${esc(c.ftCov)}"></label>
      <label><span class="hl">เหล็กรัดรอบฐานแผ่ (ทุกฐาน)${hb('fRing')}</span><span class="stl-secw"><select data-dc="ftRingN">${FT_RING_N.map(k => opt(k, ftRing(c).n, k ? k + ' วง' : 'ไม่มี')).join('')}</select><select data-dc="ftRingD">${FT_RING_D.map(d => opt(d, ftRing(c).d, tieName(d))).join('')}</select></span></label>
      <label><span class="hl">เหล็กขั้นบันได: ตามขั้น @ระยะ · มุมจมูก${hb('stStep')}</span><span class="stl-secw"><select data-dc="stStepD">${ST_STEP_D.map(d => opt(d, stStep(c).d, d ? tieName(d) : 'ไม่มี')).join('')}</select><input data-dc="stStepS" inputmode="decimal" value="${esc(stStep(c).s)}" style="width:4.5em"><select data-dc="stNoseD">${ST_STEP_D.map(d => opt(d, stStep(c).nd, d ? tieName(d) : 'ไม่มี')).join('')}</select></span></label>
      <label>กำลังรับน้ำหนักดินปลอดภัย qa (กก./ตร.ม.)<input data-dc="qa" inputmode="decimal" value="${esc(c.qa)}" placeholder="ใส่ตามผลเจาะสำรวจ"></label>
      <label>หน่วยน้ำหนักดินถม γ (กก./ลบ.ม.)<input data-dc="gamma" inputmode="decimal" value="${esc(c.gamma)}"></label>
      <label><span class="hl">เหล็กรัดรอบฐานเข็ม 2–9 ต้น (ทุกฐาน)${hb('pRing')}</span><span class="stl-secw"><select data-dc="pcRingN">${FT_RING_N.map(k => opt(k, pcRing(c).n, k ? k + ' วง' : 'ไม่มี')).join('')}</select><select data-dc="pcRingD">${FT_RING_D.map(d => opt(d, pcRing(c).d, tieName(d))).join('')}</select></span></label>
      <label>f'c เสาเข็ม (ksc)<input data-dc="pileFc" inputmode="decimal" value="${esc(c.pileFc || 350)}"></label>
      <label>แรงบิดคานคอดิน (T จากผลวิเคราะห์)<select data-dc="gbNoT">${opt(0, +c.gbNoT || 0, 'คิด')}${opt(1, +c.gbNoT || 0, 'ไม่คิด (แรงบิดจากความต่อเนื่อง)')}</select></label>
      <div class="dsg-dias"><span>ขนาดเหล็กหลักที่ใช้</span>${[12, 16, 20, 25, 28].map(d => `<label class="ck"><input type="checkbox" data-dia="${d}" ${(c.dias || []).map(Number).includes(d) ? 'checked' : ''}>DB${d}</label>`).join('')}</div>
      <div class="dsg-dias"><span>ขนาดเหล็กพื้นที่ใช้</span>${SLAB_DIAS(+c.slabFy).map(d => `<label class="ck"><input type="checkbox" data-sdia="${d}" ${(c.slabDias || []).map(Number).includes(d) ? 'checked' : ''}>${RcWsd.barName(d, +c.slabFy)}</label>`).join('')}</div>
    </div>
    <div class="table-wrap"><table class="boq dsg-kv"><tr><th>fc</th><th>fs เหล็กหลัก</th><th>fs ปลอก</th><th>Ec</th><th>n</th><th>k</th><th>j</th><th>R</th><th>vc</th></tr>
      <tr><td class="r">${df2(cr.fc)}${cr.capped ? ' <span class="pill warn">จำกัด 65</span>' : ''}</td><td class="r">${df2(cr.main.fs, 0)}</td><td class="r">${df2(cr.stir.fs, 0)}</td><td class="r">${df2(cr.Ec, 0)}</td><td class="r">${df2(cr.n, 3)}${cr.nOk ? '' : ' <span class="pill err">&lt; 6</span>'}</td><td class="r">${df2(cr.main.k, 4)}</td><td class="r">${df2(cr.main.j, 4)}</td><td class="r">${df2(cr.main.R, 3)}</td><td class="r">${df2(cr.vc, 3)}</td></tr></table></div>
    ${cr.note ? `<p class="d-note">หมายเหตุที่ต้องระบุในแบบ: ${esc(cr.note)}</p>` : ''}
    <p class="hint">ที่มา: รายการคำนวณ RC_Design_WSD (สูตรเดียวกันทุกเซลล์) · ประกาศ มท. การออกแบบอาคารและคุณสมบัติวัสดุ 2567</p>
  </div>
  <div class="card dsg-actions"><div class="btn-row"><button class="btn primary" id="dsg-write">เขียนเหล็กลงโมเดล</button><button class="btn" id="dsg-dl">ดาวน์โหลด .bm.json</button>${typeof dsgPrintBtns === 'function' ? dsgPrintBtns('dsg-print') : '<button class="btn" id="dsg-print">พิมพ์รายการคำนวณ</button>'}</div>
    <p class="hint">ชิ้นที่มีเหล็กตามแบบ <b>คงตามแบบ</b> (ลำดับ เลือกเอง &gt; ตามแบบ &gt; ระบบออกแบบ${hb('rbSrc')}) · ชิ้นที่ไม่มีเหล็กตามแบบ เขียนผลออกแบบเฉพาะชิ้นที่ผ่าน · เขียนแล้ว 3D และ ปร.1 อัปเดตเหล็กเสริมทันที · พิมพ์: ถ้าเลือกแถวไว้จะพิมพ์ตัวนั้น ไม่เลือกจะพิมพ์ทุกตัวที่ออกแบบได้</p></div>
  <div class="card"><h2>คาน คสล. <span class="hint">${done.length}/${beams.length} ตัวมีแรง · ผ่าน ${pass}</span></h2>
    <p class="hint">ประเภทคานเดาจากการต่อเนื่องของคานในแนวเดียวกัน แก้ได้</p>
    <div class="table-wrap"><table class="boq dsg-tab"><tr><th>คาน</th><th>b×h (ม.)</th><th>L (ม.)</th><th>ประเภท</th><th>M+ กก.-ม.</th><th>M− กก.-ม.</th><th>V กก.</th><th>T กก.-ม.</th><th>เหล็กเสริม</th><th>ratio</th><th></th></tr>
    ${beams.map(bm => {
      const r = S.dsgOut[bm.id], u = D.beams[bm.id] || {}, inp = dsgInput(bm);
      const cell = k => k === 'T' && inp.noT !== null ? `<input class="price" data-bf="T" inputmode="decimal" value="" placeholder="ไม่คิด" title="T จาก${dsgSrc() === 'SAP' ? ' SAP' : DSG_WEB} ${df2(inp.noT, 0)} กก.-ม. ไม่คิดตามเกณฑ์ออกแบบ — กรอกเองเพื่อใช้ค่า">`
        : `<input class="price${u[k] !== undefined && u[k] !== '' ? ' ov' : ''}" data-bf="${k}" inputmode="decimal" value="${u[k] !== undefined && u[k] !== '' ? esc(u[k]) : (bm.sap ? df2(bm.sap[k], 0).replace(/,/g, '') : '')}" placeholder="-">`;
      return `<tr class="row ${D.sel === bm.id ? 'sel' : ''}" data-bm="${esc(bm.id)}"><td class="c-name"><b>${esc(bm.mark)}</b> <span class="hint">${esc(bm.id)}</span>${inp.src ? `<span class="src">${inp.src}</span>` : ''}</td>
        <td class="r" data-l="b×h (ม.)">${df2(bm.b)}×${df2(bm.h)}</td><td class="r" data-l="L (ม.)">${df2(bm.L)}</td>
        <td data-l="ประเภท"><select data-bf="type">${[1, 2, 3, 4].map(t => opt(t, inp.type, RcWsd.BEAM_TYPES_TH[t] + (t === bm.auto ? ' *' : ''))).join('')}</select></td>
        <td data-l="M+ กก.-ม.">${cell('Mpos')}</td><td data-l="M− กก.-ม.">${cell('Mneg')}</td><td data-l="V กก.">${cell('V')}</td><td data-l="T กก.-ม.">${cell('T')}</td>
        <td class="dsg-rb">${r ? esc(rbText(r.rebar, +c.fy)) + (r.error ? `<span class="warnline">${esc(r.error)}</span>` : '') + ((r.sup || {}).checks || []).filter(x => x.warn).map(x => `<span class="warnline">คานลึก h/L ${df2(x.val, 2)} > ${x.lim} — เตือน</span>`).join('') : '<span class="hint">ยังไม่มีแรง</span>'}${dsgSrcLine('beam', bm, r)}</td>
        <td class="r" data-l="ratio">${r && r.rebar ? df2(r.ratio, 2) : ''}</td><td>${r ? (r.ok ? '<span class="pill ok">ผ่าน</span>' : '<span class="pill err">ไม่ผ่าน</span>') : ''}</td></tr>`;
    }).join('')}</table></div>
    <p class="hint">* = ประเภทที่ระบบเดา · ratio = แรงที่ต้องรับ ÷ ที่หน้าตัดรับได้ (เหล็ก/หน่วยแรงเฉือน ค่ามากสุด) · เหล็กเสริมบนยาว 2/3 ช่วง เหล็กเสริมล่างยาว 0.75 ช่วง (ตามวิธีถอดปริมาณ)</p>
  </div>
  ${slabCard(slabs)}
  ${colCard(cols)}
  ${stairCard(stairs)}
  ${footCard(foots)}
  ${grpCard()}
  ${pileCard(piles)}
  ${retainCard(retains)}`;
  const steelHtml = `<div class="card"><h2>เกณฑ์ออกแบบเหล็ก (ASD)</h2><div class="form-grid dsg-crit">
      <label>เหล็กแผ่นเพลท Fy (ksc)<select data-dc="plateFy">${opt(2400, c.plateFy, '2,400 (SS400 / Fe-24)')}${opt(3000, c.plateFy, '3,000 (Fe-30)')}</select></label>
    </div><p class="hint">ชิ้นเหล็กรูปพรรณตรวจตาม AISC 89 ASD จาก${dsgSrc() === 'SAP' ? 'แรง SAP' : DSG_WEB} (เกณฑ์การโก่งและความยาวค้ำยันอยู่ในการ์ดชิ้นเหล็ก) · เพลทหัวเสาตาม Neo Column Base Plate</p></div>
  <div class="card dsg-actions"><div class="btn-row"><button class="btn" id="dsg-dl">ดาวน์โหลด .bm.json</button>${typeof dsgPrintBtns === 'function' ? dsgPrintBtns('dsg-print') : '<button class="btn" id="dsg-print">พิมพ์รายการคำนวณ</button>'}</div>
    <p class="hint">พิมพ์: ถ้าเลือกแถวไว้จะพิมพ์ตัวนั้น · ไม่เลือก = ตารางสรุปเหล็ก + ชิ้นคุมของแต่ละชนิด + ชิ้นที่ไม่ผ่าน (แท็บนี้) หรือทั้งหมด</p></div>
  ${plateCard(plates)}
  ${stlCard(stl, stlG)}`;
  const nOf = arr => arr.reduce((a, o) => { if (o) { a.n++; if (!o.ok) a.fail++; } return a; }, { n: 0, fail: 0 });
  const rcN = nOf([].concat(Object.values(S.dsgOut).filter(o => o && o.rebar), [S.dsgSlab, S.dsgCol, S.dsgFoot, S.dsgPile, S.dsgStair, S.dsgRetain].flatMap(m => Object.values(m).filter(o => o && o.r))));
  const stN = nOf([].concat(Object.values(S.dsgPlate).filter(o => o && o.r), stl ? stl.members.filter(e => e.res && e.res.rows) : []));
  box.innerHTML = `${typeof dsgModeBar === 'function' ? dsgModeBar({ steel: stN, rc: rcN }) : ''}
  <p class="hint" id="dsg-src">${dsgSrcHtml()}</p>
  ${tab === 'steel' ? steelHtml : rcHtml}
  ${dsgDrawer(D.sel && D.sel.startsWith('stl:') && stl && stl.byId[D.sel.slice(4)] ? stlReport(stl.byId[D.sel.slice(4)])
    : D.sel && D.sel.startsWith('rw:') && S.dsgRetain[D.sel.slice(3)] && S.dsgRetain[D.sel.slice(3)].r ? retainReport(retains.find(x => x.id === D.sel.slice(3)), S.dsgRetain[D.sel.slice(3)])
    : D.sel && D.sel.startsWith('pc:') && S.dsgPile[D.sel.slice(3)] && S.dsgPile[D.sel.slice(3)].r ? pileReport(piles.find(x => x.id === D.sel.slice(3)), S.dsgPile[D.sel.slice(3)])
    : D.sel && D.sel.startsWith('st:') && S.dsgStair[D.sel.slice(3)] && S.dsgStair[D.sel.slice(3)].r ? stairReport(stairs.find(x => x.id === D.sel.slice(3)), S.dsgStair[D.sel.slice(3)])
    : D.sel && D.sel.startsWith('pl:') && S.dsgPlate[D.sel.slice(3)] && S.dsgPlate[D.sel.slice(3)].r ? plateReport(plates.find(x => x.id === D.sel.slice(3)), S.dsgPlate[D.sel.slice(3)])
    : D.sel && D.sel.startsWith('col:') && S.dsgCol[D.sel.slice(4)] && S.dsgCol[D.sel.slice(4)].r ? colReport(cols.find(x => x.id === D.sel.slice(4)), S.dsgCol[D.sel.slice(4)])
    : D.sel && D.sel.startsWith('ft:') && S.dsgFoot[D.sel.slice(3)] && S.dsgFoot[D.sel.slice(3)].r ? footReport(foots.find(x => x.id === D.sel.slice(3)), S.dsgFoot[D.sel.slice(3)])
    : D.sel && D.sel.startsWith('slab:') && S.dsgSlab[D.sel.slice(5)] && S.dsgSlab[D.sel.slice(5)].r ? slabReport(slabs.find(x => x.id === D.sel.slice(5)), S.dsgSlab[D.sel.slice(5)])
    : D.sel && S.dsgOut[D.sel] ? beamReport(beams.find(b => b.id === D.sel), S.dsgOut[D.sel]) : '<div class="card hint">แตะแถวคาน พื้น เสา ฐานราก หรือชิ้นเหล็กเพื่อดูรายการคำนวณ</div>')}`;
  bindDesign(beams, slabs, cols, foots, plates, stairs, piles, retains);
  if (typeof bindModeBar === 'function') bindModeBar();
  if (typeof dsgUi === 'function') dsgUi();
  dsgDrawerBind(dScroll);
}
function bindDesign(beams, slabs, cols, foots, plates, stairs, piles, retains) {
  const D = dsg(), re = () => { autosave(); renderDesign(); };
  $$('#dsg-body [data-dc]').forEach(el => el.onchange = () => {
    const k = el.dataset.dc, v = el.value.trim().replace(/,/g, '');
    if (k === 'slabStyle') { D.crit.slabStyle = el.value; return re(); }
    if (k === 'slabTopK') { D.crit.slabTopK = slabTopK(v); return re(); }
    D.crit[k] = k === 'qa' ? (v === '' ? '' : Math.abs(+v) || '') : ({ cov: 2.5, slabCov: 2, colCov: 3, ftCov: 7.5, gamma: 1800, pileFc: 350 }[k] !== undefined ? (Math.abs(+v) || { cov: 2.5, slabCov: 2, colCov: 3, ftCov: 7.5, gamma: 1800, pileFc: 350 }[k]) : +v);
    if (k === 'slabFy') D.crit.slabDias = SLAB_DIAS(+el.value).slice(0, 2);
    re();
  });
  $$('#dsg-body [data-sdia]').forEach(el => el.onchange = () => { const s = new Set((D.crit.slabDias || []).map(Number)); el.checked ? s.add(+el.dataset.sdia) : s.delete(+el.dataset.sdia); if (!s.size) { el.checked = true; return toast('ต้องเลือกอย่างน้อย 1 ขนาด'); } D.crit.slabDias = [...s].sort((a, b) => a - b); re(); });
  $$('#dsg-body tr[data-sl]').forEach(tr => {
    const id = tr.dataset.sl;
    tr.querySelectorAll('[data-sf]').forEach(el => el.onchange = () => {
      const u = D.slabs[id] = D.slabs[id] || {}, k = el.dataset.sf, v = el.value.trim().replace(/,/g, '');
      if (k === 'type' || k === 'style') { if (v === '') delete u[k]; else u[k] = v; } else if (v === '') delete u[k]; else u[k] = Math.abs(+v) || 0;
      D.sel = 'slab:' + id; re();
    });
    tr.addEventListener('click', e => { if (['INPUT', 'SELECT', 'OPTION'].includes(e.target.tagName)) return; D.sel = 'slab:' + id; renderDesign(); });
  });
  $$('#dsg-body [data-dia]').forEach(el => el.onchange = () => { const s = new Set((D.crit.dias || []).map(Number)); el.checked ? s.add(+el.dataset.dia) : s.delete(+el.dataset.dia); if (!s.size) { el.checked = true; return toast('ต้องเลือกอย่างน้อย 1 ขนาด'); } D.crit.dias = [...s].sort((a, b) => a - b); re(); });
  $$('#dsg-body tr[data-bm]').forEach(tr => {
    const id = tr.dataset.bm;
    tr.querySelectorAll('[data-bf]').forEach(el => el.onchange = () => {
      const u = D.beams[id] = D.beams[id] || {}, k = el.dataset.bf, v = el.value.trim().replace(/,/g, '');
      if (k === 'type') u.type = +v; else if (v === '') delete u[k]; else u[k] = Math.abs(+v) || 0;
      D.sel = id; re();
    });
    tr.addEventListener('click', e => { if (['INPUT', 'SELECT', 'OPTION'].includes(e.target.tagName)) return; D.sel = id; renderDesign(); });
  });
  [['tr[data-cl]', 'cl', 'cf', 'cols', 'col:'], ['tr[data-ft]', 'ft', 'ff', 'foots', 'ft:'], ['tr[data-pl]', 'pl', 'pf', 'plates', 'pl:'], ['tr[data-st]', 'st', 'tf', 'stairs', 'st:'], ['tr[data-pc]', 'pc', 'qf', 'piles', 'pc:'], ['tr[data-rw]', 'rw', 'wf', 'retains', 'rw:']].forEach(([sel, key, fk, store, pre]) => $$('#dsg-body ' + sel).forEach(tr => {
    const id = tr.dataset[key];
    tr.querySelectorAll(`[data-${fk}]`).forEach(el => el.onchange = () => {
      const u = D[store] = D[store] || {}, uu = u[id] = u[id] || {}, k = el.dataset[fk], v = el.value.trim().replace(/,/g, '');
      if (k === 'strap' || k === 'mark' || k === 'dir' || k === 'soil' || k === 'rwt') { if (v) uu[k] = el.value.trim(); else delete uu[k]; } else if (k === 'px' || k === 'py') { if (v === '' || !isFinite(+v)) delete uu[k]; else uu[k] = +v; } else if (v !== '' && (k === 'n' || k === 'pile')) uu[k] = +v; else if (k === 'case' || k === 'resize' || k === 'type') uu[k] = el.type === 'checkbox' ? el.checked : +v; else if (v === '') delete uu[k]; else uu[k] = Math.abs(+v) || 0;
      D.sel = pre + id; re();
    });
    tr.addEventListener('click', e => { if (['INPUT', 'SELECT', 'OPTION', 'LABEL'].includes(e.target.tagName)) return; D.sel = pre + id; renderDesign(); });
  }));
  const addRw = $('#dsg-rw-add'); if (addRw) addRw.onclick = () => { D.retainsManual = D.retainsManual || []; const n = D.retainsManual.length + 1; let id = 'RW-M' + n; while (D.retainsManual.some(x => x.id === id)) id += 'a'; D.retainsManual.push({ id, mark: 'RW-' + n }); D.sel = 'rw:' + id; re(); };
  $$('#dsg-body [data-rwdel]').forEach(b => b.onclick = e => { e.stopPropagation(); const id = b.dataset.rwdel; D.retainsManual = D.retainsManual.filter(x => x.id !== id); delete (D.retains || {})[id]; if (D.appliedRetains) delete D.appliedRetains[id]; re(); });
  const addSt = $('#dsg-st-add'); if (addSt) addSt.onclick = () => { const n = D.stairsManual.length + 1; D.stairsManual.push({ id: 'ST-M' + n, mark: 'ST-' + n }); D.sel = 'st:ST-M' + n; re(); };
  $$('#dsg-body [data-stdel]').forEach(b => b.onclick = e => { e.stopPropagation(); D.stairsManual = D.stairsManual.filter(x => x.id !== b.dataset.stdel); delete D.stairs[b.dataset.stdel]; re(); });
  const G = dsgGrpOpt();
  $$('#dsg-body [data-grp]').forEach(el => el.onchange = () => { const k = el.dataset.grp; G[k] = el.type === 'checkbox' ? el.checked : Math.max(1, Math.min(9, Math.round(+el.value) || 3)); re(); });
  $$('#dsg-body [data-gmove]').forEach(el => el.onchange = async () => {
    const id = el.dataset.gmove; let v = el.value;
    if (v === '__new') { v = (await uiText('ชื่อชนิดใหม่\nเช่น C5, F3', '') || '').trim(); if (!v) { renderDesign(); return; } }
    if (v) G.assign[id] = v; else delete G.assign[id];
    re();
  });
  // 7a-2 ก้อน 2: เลือกเหล็กเองรายชนิด
  $$('#dsg-body [data-pkopen]').forEach(b => b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); const k = b.dataset.pkopen; D.pickOpen = D.pickOpen === k ? '' : k; renderDesign(); });
  $$('#dsg-body tr[data-pkg]').forEach(tr => {
    const key = tr.dataset.pkg, g = (S.dsgGrp && S.dsgGrp.groups || []).find(y => dsgPickKey(y) === key); if (!g) return;
    D.pick = D.pick || {};
    tr.querySelectorAll('[data-pkf]').forEach(el => el.onchange = () => {
      const f = el.dataset.pkf;
      if (f === 'on') { if (el.checked) D.pick[key] = Object.assign(dsgPickInit(g), D.pick[key] && D.pick[key].kind === g.kind ? D.pick[key] : {}, { on: true, kind: g.kind }); else if (D.pick[key]) D.pick[key].on = false; return re(); }
      const rb = D.pick[key] = D.pick[key] || Object.assign(dsgPickInit(g), { kind: g.kind }), v = el.value.trim().replace(/,/g, '');
      if (f === 'dbl') rb.dbl = v;
      else if (f.includes('.')) { const [k, i] = f.split('.'); rb[k] = Array.isArray(rb[k]) ? rb[k].slice() : [0, 0, 0]; rb[k][+i] = v === '' ? 0 : Math.abs(+v) || 0; }
      else rb[f] = v === '' ? '' : Math.abs(+v) || 0;
      re();
    });
    const u = tr.querySelector('[data-pkuse]'); if (u) u.onclick = ev => { ev.preventDefault(); const k0 = g.cand; if (!k0) return; D.pick[key] = Object.assign(dsgPickInit(g), { on: true, kind: g.kind }); re(); };
  });
  $$('#dsg-body tr[data-pke]').forEach(tr => {   // 7a-2 ก้อน 3: เลือกเหล็กเองรายชิ้น (พื้น บันได กำแพง)
    const key = tr.dataset.pke, [kind, id] = [key.slice(0, key.indexOf('|')), key.slice(key.indexOf('|') + 1)];
    D.pickEl = D.pickEl || {};
    tr.querySelectorAll('[data-pkf]').forEach(el => el.onchange = () => {
      const f = el.dataset.pkf, o = (kind === 'slab' ? S.dsgSlab : kind === 'stair' ? S.dsgStair : S.dsgRetain)[id];
      if (f === 'on') { if (el.checked) D.pickEl[key] = Object.assign(dsgElPickInit(kind, o), D.pickEl[key] || {}, { on: true }); else if (D.pickEl[key]) D.pickEl[key].on = false; return re(); }
      const rb = D.pickEl[key] = D.pickEl[key] || dsgElPickInit(kind, o), v = el.value.trim().replace(/,/g, '');
      rb[f] = v === '' ? '' : Math.abs(+v) || 0; re();
    });
  });
  const on = (id, f) => { const el = $('#' + id); if (el) el.onclick = f; };
  on('dsg-write', () => dsgWrite(beams, slabs, cols, foots, plates, stairs, piles, retains));
  on('dsg-dl', () => { download(S.modelName.replace(/(\.bm)?\.json$/, '') + '.bm.json', JSON.stringify(S.model, null, 1)); });
  on('dsg-print', () => dsgPrint(beams, slabs, cols, foots, plates, stairs, piles, retains, 'tab'));
  on('dsg-print-all', () => dsgPrint(beams, slabs, cols, foots, plates, stairs, piles, retains, 'all'));
  bindSteel();
}
function dsgWrite(beams, slabs, cols, foots, plates, stairs, piles, retains = []) {
  const m = S.model, c = dsg().crit, D = dsg(); m.design = m.design || {}; m.design.members = m.design.members || {};
  let n = 0, skip = 0; D.applied = D.applied || {};
  // 7a-2 ก้อน 1: ชิ้นที่มีเหล็กตามแบบ → คงตามแบบ ไม่เขียนทับ (ลบผลที่เคยเขียนค้างในเบราว์เซอร์ด้วย)
  const kept = [], keptBad = [], AP0 = { members: D.applied, supports: D.appliedSup, slabs: D.appliedSlabs, stairs: D.appliedStairs, plates: D.appliedPlates };
  // 7a-2 ก้อน 2: เลือกเอง > ตามแบบ > ระบบ · ชิ้นที่เคยเลือกเอง แต่เอาติ๊กออก → คืนเหล็กตามแบบที่สำรองไว้
  let nPick = 0, nRest = 0; const pickBad = [], pickSkip = [], AQ = D.appliedPick = D.appliedPick || {};
  const restore = (kind, x) => {
    const cat = DSG_CAT[kind], cur = (m.design[cat] || {})[x.id]; if (!cur || cur.status !== 'manual' || dsgPickOf(x.id)) return;
    delete AQ[cat + '|' + x.id];
    if (cur.drawing) m.design[cat][x.id] = cur.drawing; else delete m.design[cat][x.id];
    nRest++;
  };
  const writePick = (kind, x) => {
    const pk = dsgPickOf(x.id); if (!pk) { restore(kind, x); return false; }
    const cat = DSG_CAT[kind]; m.design[cat] = m.design[cat] || {};
    const cur = m.design[cat][x.id], o = ({ beam: S.dsgOut, col: S.dsgCol, foot: S.dsgFoot, pile: S.dsgPile }[kind] || {})[x.id];
    let rb = o && o.manual && o.rebar ? JSON.parse(JSON.stringify(o.rebar)) : dsgPickRebar(kind, x, pk.rb);
    if (!rb) { pickSkip.push(x.id); return true; }
    const drawing = cur && cur.status === 'from_drawing' ? cur : cur && cur.drawing ? cur.drawing : null, old = drawing || cur;
    if (kind === 'foot') { if (+x.t > 0) rb.bend_up = Math.round(+x.t * 1000) / 1000; const rg = (o && o.ring) || ftRing(c); if (rg && rg.n > 0) rb.rings = [rg.n, rg.d]; }
    if (kind === 'foot' || kind === 'pile') {   // เดือย: กำหนดเอง > ตามแบบ/เดิม > อัตโนมัติ
      const r0 = pk.rb, own = r0.dw === 'own' && +r0.dn > 0 && +r0.dd > 0 && +r0.dl > 0 ? [+r0.dn, +r0.dd, +r0.dl] : null;
      const dw = own || (old && old.rebar && old.rebar.dowel ? old.rebar.dowel.slice() : dsgDowelArr(x)); if (dw) rb.dowel = dw; else delete rb.dowel;
    }
    if (kind === 'col') { const it = dsgColInner(x, o && o.manual && o.d ? o.d : dsgPickCand('col', pk.rb)); if (it.length) rb.inner_ties = it; }
    const chk = o && o.manual, e = { method: 'WSD', rebar: rb, pass: !!(chk && o.ok), status: 'manual', group: pk.g.name,
      governing: `เลือกเอง ชนิด ${pk.g.name}` + (chk ? (o.ok ? ' · ผ่าน' : ' · ไม่ผ่าน (ผู้ออกแบบเลือกเอง)') : ' · ไม่ได้ตรวจ (ไม่มีแรง)'),
      src: `UD Total Station v${UD_VERSION.v} เหล็กเลือกเองรายชนิด${dsgSrcNote((o || {}).inp)}` };
    m.design[cat][x.id] = drawing ? Object.assign({}, e, { drawing }) : e;
    AQ[cat + '|' + x.id] = e; const a = AP0[cat]; if (a) delete a[x.id];
    nPick++; if (chk && !o.ok) pickBad.push(x.id);
    return true;
  };
  const writePickEl = (kind, x) => {   // 7a-2 ก้อน 3: พื้น/บันได รายชิ้น
    const cat = DSG_CAT[kind]; m.design[cat] = m.design[cat] || {};
    const cur = m.design[cat][x.id], pe = dsgElPick(kind, x.id), o = (kind === 'slab' ? S.dsgSlab : S.dsgStair)[x.id];
    if (!pe || !o || !o.manual) {
      if (cur && cur.status === 'manual' && !pe) { delete AQ[cat + '|' + x.id]; if (cur.drawing) m.design[cat][x.id] = cur.drawing; else delete m.design[cat][x.id]; nRest++; }
      return false;
    }
    const drawing = cur && cur.status === 'from_drawing' ? cur : cur && cur.drawing ? cur.drawing : null;
    let e;
    if (kind === 'slab') e = { method: 'WSD', rebar: JSON.parse(JSON.stringify(o.rebar)), pass: !!o.ok, status: 'manual', governing: (o.label || '') + (o.ok ? '' : ' · ไม่ผ่าน (ผู้ออกแบบเลือกเอง)'), src: `UD Total Station v${UD_VERSION.v} เหล็กพื้นเลือกเอง` };
    else {
      const u = D.stairs[x.id] || {}, land = +u.lA > 0 && +u.lW > 0 && +u.lt > 0 && !x.hasLandings ? { landing: [+u.lA, +u.lW, +u.lt] } : {}, hk = dsgStairHooks(x, o.inp.t, +c.slabCov);
      e = { method: 'WSD', main_bar: [o.d.dm, o.d.sA], dist_bar: [o.d.dt, o.d.sB], ...slabKind(c.slabFy), top_bar: { k: slabTopK(c.slabTopK), hook: hk.hook }, ...(o.step && o.step.d ? { step_bar: [o.step.d, o.step.s] } : {}), ...(o.step && o.step.nd ? { nose_bar: [o.step.nd] } : {}), waist: o.inp.t, ...land, pass: !!o.ok, status: 'manual', src: `UD Total Station v${UD_VERSION.v} เหล็กบันไดเลือกเอง` };
    }
    m.design[cat][x.id] = drawing ? Object.assign({}, e, { drawing }) : e;
    AQ[cat + '|' + x.id] = e; const a = AP0[cat]; if (a) delete a[x.id];
    nPick++; if (!o.ok) pickBad.push(x.id);
    return true;
  };
  const keepDraw = (kind, x) => {
    if (!dsgDrawEntry(kind, x.id)) return false;
    const a = AP0[DSG_CAT[kind]]; if (a) delete a[x.id];
    if (kind === 'pile' && D.appliedPiles) delete D.appliedPiles[x.id];
    kept.push(x.id); const d = dsgDrawChk(kind, x); if (d && d.chk && !d.chk.ok) keptBad.push(x.id);
    return true;
  };
  const GO = dsgGrpOpt(), gOf = id => GO.apply && S.dsgGrp ? S.dsgGrp.groups.find(g => g.ids.includes(id) && !g.fails.length) : null;
  beams.forEach(bm => {
    if (writePick('beam', bm) || keepDraw('beam', bm)) return;
    const r = S.dsgOut[bm.id]; if (!r || !r.rebar) return; if (!r.ok) { skip++; return; }
    const g = gOf(bm.id), gov = [r.inp.src === dsgSrc() && bm.sap && bm.sap.combo ? bm.sap.combo : r.inp.src, RcWsd.BEAM_TYPES_TH[r.inp.type]].filter(Boolean).join(' · ');
    m.design.members[bm.id] = D.applied[bm.id] = Object.assign({ method: 'WSD', rebar: g ? JSON.parse(JSON.stringify(g.cand)) : r.rebar, pass: !!r.ok,
      ratio: Math.round((g ? g.util[bm.id] : r.ratio) * 1000) / 1000, governing: g ? `ชนิด ${g.name} (คุมโดย ${g.gov}) · ${gov}` : gov,
      status: 'computed', src: `UD Total Station v${UD_VERSION.v} ออกแบบ WSD (fc ${df2(r.crit.fc, 0)} ksc, ${r.crit.main.grade}/${r.crit.stir.grade}, หุ้ม ${c.cov} ซม.)${dsgSrcNote(r.inp)}` }, g ? { group: g.name } : {});
    n++;
  });
  let ns = 0; m.design.slabs = m.design.slabs || {}; D.appliedSlabs = D.appliedSlabs || {};
  (slabs || []).forEach(sl => {
    if (writePickEl('slab', sl) || keepDraw('slab', sl)) return;
    const o = S.dsgSlab[sl.id]; if (!o || !o.rebar) return; if (!o.ok) { skip++; return; }
    m.design.slabs[sl.id] = D.appliedSlabs[sl.id] = { method: 'WSD', rebar: o.rebar, pass: !!o.ok, governing: o.label, status: 'computed',
      src: `UD Total Station v${UD_VERSION.v} ออกแบบพื้น WSD (fc ${df2(o.crit.fc, 0)} ksc, ${o.crit.main.grade}, หุ้ม ${c.slabCov} ซม.)` };
    ns++;
  });
  let nc = 0, nf = 0; D.appliedSup = D.appliedSup || {}; m.design.supports = m.design.supports || {};
  (cols || []).forEach(x => {
    if (writePick('col', x) || keepDraw('col', x)) return;
    const o = S.dsgCol[x.id]; if (!o || !o.rebar) return; if (!o.ok) { skip++; return; }
    const g = gOf(x.id), k = g && g.cand, ck = g && dsgColChk(x, o, k);
    const crb = g ? { main: [k.nX + k.nY - 4, k.dMain], stirrup: [k.dTie, k.sTie] } : Object.assign({}, o.rebar), it = dsgColInner(x, g ? k : o.d);
    if (it.length) crb.inner_ties = it; else delete crb.inner_ties;
    m.design.members[x.id] = D.applied[x.id] = Object.assign({ method: 'WSD', rebar: crb, pass: !!o.ok,
      ratio: Math.round(((g ? ck.ratio : o.r.ratio) || 0) * 1000) / 1000, governing: g ? `ชนิด ${g.name} (คุมโดย ${g.gov}) · ${o.label}` : o.label, status: 'computed',
      src: `UD Total Station v${UD_VERSION.v} ออกแบบเสา WSD (${o.crit.main.grade}, หุ้ม ${c.colCov} ซม.)${dsgSrcNote(o.inp)}` }, g ? { group: g.name } : {});
    nc++;
  });
  (foots || []).forEach(x => {
    if (writePick('foot', x) || keepDraw('foot', x)) return;
    const o = S.dsgFoot[x.id]; if (!o || !o.rebar) return; if (!o.ok) { skip++; return; }
    const g = !o.strap && gOf(x.id), k = g && g.cand, fr = g && dsgFootChk(x, o, k).r;
    const rb = g ? { bars_x: [fr.nL, k.dLong], bars_y: [fr.nS, k.dShort] } : Object.assign({}, o.rebar);
    {   // 29 พ.ย. 2569: ปลายตะแกรงงอขึ้นเต็มความหนา (bend_up = t) + เหล็กรัดรอบ + คงเหล็กเดือยเดิมในโมเดล (ยังไม่มีช่องเลือกเดือยในโหมดจากโมเดล) · 7e: ฐานชิดเขต/ฐานใน (Strap) ด้วย
      const t = o.strap ? (o === o.strap.ext ? o.strap.p.te : o.strap.p.ti) : o.p.t, rg = o.strap ? ftRing(c) : o.ring;
      if (+t > 0) rb.bend_up = Math.round(+t * 1000) / 1000;
      if (rg && rg.n > 0) rb.rings = [rg.n, rg.d];
      const old = ((m.design.supports || {})[x.id] || {}).rebar, dw = old && old.dowel ? old.dowel.slice() : dsgDowelArr(x);   // 7a-2 ก้อน 4: ไม่มีเดือยเดิม → เดือยอัตโนมัติจากเหล็กยืนตอม่อ
      if (dw) rb.dowel = dw; else delete rb.dowel;
    }
    m.design.supports[x.id] = D.appliedSup[x.id] = { method: 'WSD', rebar: rb, pass: !!o.ok, governing: g ? `ชนิด ${g.name} (คุมโดย ${g.gov})` : o.label, status: 'computed', ...(g ? { group: g.name } : {}),
      src: `UD Total Station v${UD_VERSION.v} ออกแบบฐานแผ่ WSD (qa ${df2(c.qa, 0)} กก./ตร.ม., ${o.crit.main.grade}, หุ้ม ${c.ftCov} ซม.)${dsgSrcNote(o.inp)}` };
    nf++;
  });
  (piles || []).forEach(x => {
    if (writePick('pile', x) || keepDraw('pile', x)) return;
    const o = S.dsgPile[x.id]; if (!o || !o.rebar) return; if (!o.ok) { skip++; return; }
    D.appliedPiles = D.appliedPiles || {}; D.appliedPiles[x.id] = o.spec; dsgPileSpec(m, x.id, o.spec, o.r.n, o.r.pileInfo.code);
    const g = gOf(x.id), gr = g && dsgPileChk(x, o, g.cand).r, rb = Object.assign({}, g ? pileRebar(gr, Object.assign({}, o.p, g.cand)).rebar : o.rebar);
    const old = ((m.design.supports || {})[x.id] || {}).rebar, dw = old && old.dowel ? old.dowel.slice() : dsgDowelArr(x); if (dw) rb.dowel = dw;   // คงเดือยเดิม · ไม่มี = เดือยอัตโนมัติ (7a-2 ก้อน 4)
    m.design.supports[x.id] = D.appliedSup[x.id] = { method: 'WSD', rebar: rb, pass: !!o.ok, governing: g ? `ชนิด ${g.name} (คุมโดย ${g.gov}) · ${o.label}` : o.label, status: 'computed', ...(g ? { group: g.name } : {}),
      src: `UD Total Station v${UD_VERSION.v} ออกแบบฐานรากเสาเข็ม WSD (${o.r.n} ต้น ${o.r.pileInfo.code} รับ ${df2(o.p.cap, 0)} กก./ต้น, ${o.crit.main.grade}, หุ้ม ${c.ftCov} ซม.)${dsgSrcNote(o.inp)}` };
    nf++;
  });
  Object.values(S.dsgStrap || {}).forEach(r => {
    if (!r.beamId || !r.beamRebar || !r.ok) return;
    if (keepDraw('beam', { id: r.beamId })) return;
    m.design.members[r.beamId] = D.applied[r.beamId] = { method: 'WSD', rebar: r.beamRebar, pass: true, governing: 'คานยึดฐาน (Strap)', status: 'computed',
      src: `UD Total Station v${UD_VERSION.v} ฐานชิดเขต + คานยึดฐาน (Neo Strapf)` };
  });
  let nrw = 0; D.appliedRetains = D.appliedRetains || {};
  (retains || []).forEach(x => {
    const o = S.dsgRetain[x.id]; if (!o || !o.r) return; if (!o.ok && !o.manual) { skip++; return; }   // เลือกเองไม่ผ่านยังเขียน (ผู้ออกแบบตัดสินใจ)
    if (o.manual) { nPick++; if (!o.ok) pickBad.push(x.id); }
    const q = o.yut ? o.q : o.p; D.appliedRetains[x.id] = o.yut
      ? Object.assign({ id: x.id, mark: x.mark, type: o.yut, length: q.Lw, H: q.H, tb: q.tb, tw: q.tw, t1: o.p.t1, B1: 0, B2: q.B2, material: x.material, rebar: dsgYutRebar(o),
          src: `UD Total Station v${UD_VERSION.v} กำแพงกันดิน${o.yut === 'L' ? 'ชิดเขต' : 'บนเสาเข็ม'} (ชีต yut)` }, o.yut === 'pile' ? { piles: dsgYutPiles(o) } : {})
      : { id: x.id, mark: x.mark, length: q.Lw, H: q.H, tb: q.tb, tw: q.tw, B1: q.B1, B2: q.B2, material: x.material,
      rebar: Object.assign({ wall: [q.dW, o.r.sW], base: [q.dB, o.r.sB], temp: [q.dT, o.r.sT] }, o.r.sH ? { heel: [q.dH || q.dB, o.r.sH] } : {}), src: `UD Total Station v${UD_VERSION.v} กำแพงกันดิน (Neo Retain)` };
    const u = (D.retains || {})[x.id] || {}, e = D.appliedRetains[x.id], gl = ((m.levels || []).find(l => l.name === 'GL') || { z: 0 }).z;
    if (u.px !== undefined && u.py !== undefined) Object.assign(e, { start: [u.px, u.py], dir: u.dir || '+X', soil: u.soil || 'left' });
    if (q.Df !== null && q.Df > 0) e.bottom = +(gl - q.Df).toFixed(3);
    const dr = retainDrain(q, dsgRetainInput(x)); e.Hs = q.Hs;   // 7e: รูระบายน้ำ + หินกรอง → ปร.4
    if (dr.n > 0) e.weep = Object.assign({ mat: dr.mat, dia: dr.dia, n: dr.n, s: dr.s, rows: dr.rows, z: [+(+dr.z1).toFixed(3)] }, dr.z2 ? { z: [+(+dr.z1).toFixed(3), +(+dr.z2).toFixed(3)] } : {});   // z = ระดับแถวจากท้องฐาน (วาด 3D · v8.25)
    if (dr.gt > 0 && dr.gh > 0) e.gravel = { name: dr.gname, t: dr.gt, h: +dr.gh.toFixed(3) };
    nrw++;
  });
  m.retaining_walls = Object.values(D.appliedRetains);
  if (!m.retaining_walls.length) delete m.retaining_walls;
  let np = 0; D.appliedPlates = D.appliedPlates || {}; m.design.plates = m.design.plates || {};
  (plates || []).forEach(x => {
    if (keepDraw('plate', x)) return;
    const o = S.dsgPlate[x.id]; if (!o || !o.d) return; if (!o.ok) { skip++; return; }
    m.design.plates[x.id] = D.appliedPlates[x.id] = { method: 'WSD', node: x.node, plate: [o.d.B, o.d.L, o.d.t], bolts: [o.d.nb * 2, o.d.dBolt, o.d.La], pass: true, status: 'computed',
      src: `UD Total Station v${UD_VERSION.v} เพลทหัวเสา (Neo Column Base Plate)` };
    np++;
  });
  let nst = 0; D.appliedStairs = D.appliedStairs || {}; m.design.stairs = m.design.stairs || {};
  (stairs || []).filter(x => !x.manual).forEach(x => {
    if (writePickEl('stair', x) || keepDraw('stair', x)) return;
    const o = S.dsgStair[x.id]; if (!o || !o.d) return; if (!o.ok) { skip++; return; }
    const u = D.stairs[x.id] || {}, land = +u.lA > 0 && +u.lW > 0 && +u.lt > 0 && !x.hasLandings ? { landing: [+u.lA, +u.lW, +u.lt] } : {};
    const hk = dsgStairHooks(x, o.inp.t, +c.slabCov);
    m.design.stairs[x.id] = D.appliedStairs[x.id] = { method: 'WSD', main_bar: [o.d.dm, o.d.sA], dist_bar: [o.d.dt, o.d.sB], ...slabKind(c.slabFy), top_bar: { k: slabTopK(c.slabTopK), hook: hk.hook }, ...(o.step && o.step.d ? { step_bar: [o.step.d, o.step.s] } : {}), ...(o.step && o.step.nd ? { nose_bar: [o.step.nd] } : {}), waist: o.inp.t, ...land, pass: true, status: 'computed',
      src: `UD Total Station v${UD_VERSION.v} บันไดท้องเรียบ WSD (${o.crit.main.grade}, หุ้ม ${c.slabCov} ซม.)` };
    nst++;
  });
  const keptMsg = (nPick ? ` · เหล็กเลือกเอง ${nPick} ชิ้น${pickBad.length ? ` (ไม่ผ่าน ${pickBad.length}: ${pickBad.join(', ')})` : ''}${pickSkip.length ? ` · ข้าม ${pickSkip.length} ชิ้น (ไม่มีแรง/รูปทรงฐานเข็ม: ${pickSkip.join(', ')})` : ''}` : '')
    + (nRest ? ` · คืนเหล็กตามแบบ/ผลเดิม ${nRest} ชิ้น` : '')
    + (kept.length ? ` · คงเหล็กตามแบบ ${kept.length} ชิ้น${keptBad.length ? ` (ตามแบบไม่ผ่านการตรวจ ${keptBad.length} ชิ้น: ${keptBad.join(', ')})` : ''}` : '');
  if (nPick || nRest) { autosave(); return dsgRequantify().then(msg => toast(`เขียนเหล็กเสริม คาน ${n} · พื้น ${ns} · เสา ${nc} · ฐานราก ${nf} · เพลท ${np} · บันได ${nst} · กำแพงกันดิน ${nrw} ลงโมเดลแล้ว${keptMsg}${skip ? ` · ข้ามชิ้นที่ไม่ผ่าน ${skip} ชิ้น` : ''} · ${msg}`)); }
  if (!n && !ns && !nc && !nf && !np && !nst && !nrw) { autosave(); return toast((skip ? `ยังไม่มีชิ้นที่ผ่าน (ไม่ผ่าน ${skip} ชิ้น — แก้ขนาดก่อน)` : kept.length ? 'ไม่มีชิ้นที่ต้องเขียนผลออกแบบ' : 'ยังไม่มีชิ้นที่ออกแบบได้ — กรอกแรง/น้ำหนักบรรทุกก่อน') + keptMsg); }
  autosave();
  dsgRequantify().then(msg => toast(`เขียนเหล็กเสริม คาน ${n} · พื้น ${ns} · เสา ${nc} · ฐานราก ${nf} · เพลท ${np} · บันได ${nst} · กำแพงกันดิน ${nrw} ลงโมเดลแล้ว${keptMsg}${skip ? ` · ข้ามชิ้นที่ไม่ผ่าน ${skip} ชิ้น` : ''} · ${msg}`));
}
/** ถอดปริมาณเหล็กเสริมใหม่ในเว็บ (lib/rebartk.js วิธีเดียวกับ takeoff.py) แล้วอัปเดต 3D / ปร.1 / แผนงาน */
async function dsgRequantify() {
  if (typeof btCalc === 'function') btCalc(true);   // อาคารที่สร้างในเว็บ: ถอดใหม่ทุกหมวด
  const m = S.model, q = m.quantities; let msg;
  if (q && Array.isArray(q.items)) {
    const wasStale = !!q.stale, r = RebarTk.apply(m, `UD Total Station v${UD_VERSION.v}`);
    if (r.ok) {
      try { q.design_hash = await RebarTk.designHash(m); } catch (e) { q.design_hash = ''; }
      q.stale = wasStale;
      msg = `ถอดเหล็กเสริมใหม่ ${r.rows.length} รายการใน ปร.1 แล้ว` + (wasStale ? ' (ปริมาณส่วนอื่นยังเก่า — รัน takeoff.py)' : '');
    } else msg = r.error;
  } else msg = 'โมเดลยังไม่ได้ถอดปริมาณ';
  if (S.viewer) buildLayers(S.viewer.load(m)); else if (typeof renderClash === 'function') renderClash();
  renderAll();
  return msg;
}
/** เปิดโมเดลซ้ำ: ใส่ผลออกแบบที่เคยเขียน (เก็บในงาน BOQ ของเบราว์เซอร์นี้) กลับเข้าโมเดล */
function dsgOnLoad() {
  const A = (S.boq.dsg || {}).applied || {}; if (!S.model || !S.boq.dsg) return false;
  const m = S.model, ids = new Set((m.members || []).map(x => x.id)); m.design = m.design || {}; m.design.members = m.design.members || {};
  let n = 0;
  const isDraw = (cat, id) => { const e = (m.design[cat] || {})[id]; return !!(e && e.status === 'from_drawing'); };   // 7a-2: ไม่ใส่ผลเก่าทับเหล็กตามแบบ
  for (const [id, e] of Object.entries(A)) {
    if (!ids.has(id) || isDraw('members', id)) { delete A[id]; continue; }
    if (JSON.stringify((m.design.members[id] || {}).rebar) !== JSON.stringify(e.rebar)) { m.design.members[id] = e; n++; }
  }
  const AS = (S.boq.dsg || {}).appliedSlabs || {}, sids = new Set((m.slabs || []).map(x => x.id)); m.design.slabs = m.design.slabs || {};
  for (const [id, e] of Object.entries(AS)) {
    if (!sids.has(id) || isDraw('slabs', id)) { delete AS[id]; continue; }
    if (JSON.stringify((m.design.slabs[id] || {}).rebar) !== JSON.stringify(e.rebar)) { m.design.slabs[id] = e; n++; }
  }
  const AF = (S.boq.dsg || {}).appliedSup || {}, fids = new Set((m.supports || []).map(x => x.id)); m.design.supports = m.design.supports || {};
  for (const [id, e] of Object.entries(AF)) {
    if (!fids.has(id) || isDraw('supports', id)) { delete AF[id]; continue; }
    if (JSON.stringify((m.design.supports[id] || {}).rebar) !== JSON.stringify(e.rebar)) { m.design.supports[id] = e; n++; }
  }
  const ASt = (S.boq.dsg || {}).appliedStairs || {}, stIds = new Set((m.stairs || []).map(x => x.id)); m.design.stairs = m.design.stairs || {};
  for (const [id, e] of Object.entries(ASt)) { if (!stIds.has(id.split('#')[0]) || isDraw('stairs', id)) { delete ASt[id]; continue; } if (JSON.stringify(m.design.stairs[id]) !== JSON.stringify(e)) { m.design.stairs[id] = e; n++; } }
  const APi = (S.boq.dsg || {}).appliedPiles || {};
  for (const [id, e] of Object.entries(APi)) { if (!fids.has(id) || isDraw('supports', id)) { delete APi[id]; continue; } if (dsgPileSpec(m, id, e)) n++; }
  const ARw = (S.boq.dsg || {}).appliedRetains || {};
  if (Object.keys(ARw).length && JSON.stringify(m.retaining_walls || []) !== JSON.stringify(Object.values(ARw))) { m.retaining_walls = Object.values(ARw); n++; }
  const AQ = (S.boq.dsg || {}).appliedPick || {}, okId = { members: ids, supports: fids, slabs: sids, stairs: stIds };   // 7a-2 ก้อน 2: เหล็กเลือกเอง (สำรองเหล็กตามแบบของไฟล์ที่เปิด)
  for (const [k, e] of Object.entries(AQ)) {
    const [cat, id] = k.split('|'); if (!okId[cat] || !okId[cat].has(id)) { delete AQ[k]; continue; }
    m.design[cat] = m.design[cat] || {}; const cur = m.design[cat][id];
    if (cur && cur.status === 'manual' && JSON.stringify(cur.rebar) === JSON.stringify(e.rebar)) continue;
    const drawing = cur && cur.status === 'from_drawing' ? cur : cur && cur.drawing ? cur.drawing : null;
    m.design[cat][id] = drawing ? Object.assign({}, e, { drawing }) : Object.assign({}, e); n++;
  }
  const AP = (S.boq.dsg || {}).appliedPlates || {}; m.design.plates = m.design.plates || {};
  for (const [id, e] of Object.entries(AP)) { if (isDraw('plates', id)) { delete AP[id]; continue; } if (JSON.stringify(m.design.plates[id]) !== JSON.stringify(e)) { m.design.plates[id] = e; n++; } }
  if (n) dsgRequantify().then(msg => toast(`ใส่ผลออกแบบ ${n} ชิ้นที่เคยเขียนไว้กลับเข้าโมเดล · ${msg}`));
  return n > 0;
}
function dsgPrint(beams, slabs, cols, foots, plates, stairs, piles = [], retains = [], scope = 'all') {
  const D = dsg(), sel = D.sel || '';
  // แท็บ (Earth 29 พ.ย. 2569): ไม่เลือกแถว + พิมพ์แท็บนี้ → เฉพาะชิ้นของแท็บ
  if (!sel && scope === 'tab' && typeof dsgTab === 'function') {
    if (dsgTab() === 'steel') { beams = []; slabs = []; cols = []; foots = []; stairs = []; piles = []; retains = []; }
    else plates = [];
  }
  const noSteel = !sel && scope === 'tab' && typeof dsgTab === 'function' && dsgTab() === 'rc';
  const bl = sel ? beams.filter(b => b.id === sel) : beams.filter(b => S.dsgOut[b.id] && S.dsgOut[b.id].rebar);
  const sl = sel ? slabs.filter(x => 'slab:' + x.id === sel && S.dsgSlab[x.id] && S.dsgSlab[x.id].r) : slabs.filter(x => S.dsgSlab[x.id] && S.dsgSlab[x.id].r);
  const cl = sel ? cols.filter(x => 'col:' + x.id === sel && S.dsgCol[x.id].r) : cols.filter(x => S.dsgCol[x.id] && S.dsgCol[x.id].r);
  const fl = sel ? foots.filter(x => 'ft:' + x.id === sel && S.dsgFoot[x.id].r) : foots.filter(x => S.dsgFoot[x.id] && S.dsgFoot[x.id].r);
  const pl = sel ? plates.filter(x => 'pl:' + x.id === sel && S.dsgPlate[x.id].r) : plates.filter(x => S.dsgPlate[x.id] && S.dsgPlate[x.id].r);
  const stl = sel ? stairs.filter(x => 'st:' + x.id === sel && S.dsgStair[x.id].r) : stairs.filter(x => S.dsgStair[x.id] && S.dsgStair[x.id].r);
  const rwl = sel ? retains.filter(x => 'rw:' + x.id === sel && S.dsgRetain[x.id].r) : retains.filter(x => S.dsgRetain[x.id] && S.dsgRetain[x.id].r);
  const pcl = sel ? piles.filter(x => 'pc:' + x.id === sel && S.dsgPile[x.id].r) : piles.filter(x => S.dsgPile[x.id] && S.dsgPile[x.id].r);
  // เหล็กรูปพรรณ: เลือกแถว = ชิ้นนั้น · ไม่เลือก = ตารางสรุป + ชิ้นคุมของแต่ละชนิด + ชิ้นที่ไม่ผ่าน (Earth 28 พ.ย. 2569)
  const SA = dsgSteelRun(), SR = SA ? dsgSteelGroups(SA) : null;
  let sml = [], ssum = '';
  if (sel.startsWith('stl:')) { if (SA && SA.byId[sel.slice(4)]) sml = [SA.byId[sel.slice(4)]]; }
  else if (!sel && !noSteel && SA && SA.members.some(e => e.res && e.res.rows)) {
    const ids = new Set((SR ? SR.groups.map(g => g.gov) : []).concat(SA.members.filter(e => e.res && e.res.rows && !e.ok).map(e => e.id)));
    sml = SA.members.filter(e => ids.has(e.id)); ssum = stlSumReport(SA, SR);
  }
  if (!bl.length && !sl.length && !cl.length && !fl.length && !pcl.length && !rwl.length && !pl.length && !stl.length && !sml.length) return toast('ยังไม่มีรายการคำนวณ');
  $('#dsg-printout').innerHTML = bl.map(b => beamReport(b, S.dsgOut[b.id])).join('') + sl.map(x => slabReport(x, S.dsgSlab[x.id])).join('')
    + cl.map(x => colReport(x, S.dsgCol[x.id])).join('') + fl.map(x => footReport(x, S.dsgFoot[x.id])).join('') + pcl.map(x => pileReport(x, S.dsgPile[x.id])).join('') + rwl.map(x => retainReport(x, S.dsgRetain[x.id])).join('') + pl.map(x => plateReport(x, S.dsgPlate[x.id])).join('') + stl.map(x => stairReport(x, S.dsgStair[x.id])).join('') + ssum + sml.map(e => stlReport(e, true)).join('');
  document.body.classList.add('print-dsg');
  setTimeout(() => { window.print(); document.body.classList.remove('print-dsg'); }, 300);
}

// ------------------------------------------------------------------ รายการคำนวณ (หน้าตาตามชีต Beam)
function secSvg(r, title) {
  if (!r) return '';
  const p = r.input, W = 150, sc = W / (p.b * 100), H = p.h * 100 * sc, pad = 14, cov = p.cov * sc, ds = (p.stir.d / 10) * sc;
  const dots = [];
  const side = (bars, fromTop) => {
    [1, 2, 3].forEach(ly => {
      const L = bars.filter(x => x.layer === ly && x.n > 0); const n = L.reduce((a, x) => a + x.n, 0); if (!n) return;
      const y = fromTop ? L[0].y * sc : H - L[0].y * sc, x0 = cov + ds + (L[0].d / 20) * sc, x1 = W - x0;
      let i = 0; L.forEach(x => { for (let k = 0; k < x.n; k++, i++) { const xx = n === 1 ? W / 2 : x0 + (x1 - x0) * i / (n - 1); dots.push(`<circle cx="${(pad + xx).toFixed(1)}" cy="${(pad + y).toFixed(1)}" r="${Math.max(2.2, x.d / 20 * sc).toFixed(1)}" class="${x.kind === 'sp' ? 'sp' : ''}"/>`); } });
    });
  };
  const cant = +p.type === 4, tensTop = title.includes('ฐานรองรับ') || cant;
  side(r.bars.tens, tensTop); side(r.bars.comp, !tensTop);
  return `<figure class="dsg-sec"><svg viewBox="0 0 ${W + pad * 2} ${H + pad * 2 + 4}" width="${W + pad * 2}"><rect x="${pad}" y="${pad}" width="${W}" height="${H}" class="con"/><rect x="${pad + cov}" y="${pad + cov}" width="${W - 2 * cov}" height="${H - 2 * cov}" rx="3" class="stp"/>${dots.join('')}</svg><figcaption>${esc(title)}</figcaption></figure>`;
}
/** รูปคาน (boq/rcfig.js): หน้าตัด ก-ก ที่ฐานรองรับ · ข-ข กลางช่วง · รูปตัดตามยาว */
function beamFigs(bm, d) {
  const g = d.g, rb = d.rebar, fy = d.crit.fy;
  if (!g || !rb || !rb.stirrup) return '';
  const dbl = !!rb.double_stirrup, de = +rb.double_end > 0, st = rb.stirrup;
  const sec = (r, title, top, sets, s) => r ? RcFig.beamSec({ b: g.b, h: g.h, cov: g.cov, stirD: st[0], sets, tens: r.input.tens, comp: r.input.comp, tensTop: top, side: rb.side, fy, title,
    stir: `${sets > 1 ? '2 ' : ''}ปลอก ${tieName(st[0])} @${s}` }) : '';
  return `<div class="rc-figbox">${sec(d.sup, 'ก-ก ที่ฐานรองรับ', true, dbl || de ? 2 : 1, st[1])}${d.mid ? sec(d.mid, 'ข-ข กลางช่วง', false, dbl ? 2 : 1, st[2] || st[1]) : ''}</div>
    <div class="rc-figbox">${RcFig.beamElev({ L: g.L, h: g.h, cov: g.cov, type: g.type, rb, fy, mark: bm.mark })}</div>`;
}
function beamReport(bm, d) {
  if (!bm || !d) return '';
  const C = d.crit, g = d.g, f = d.inp.f, fy = C.fy, pj = S.boq.project || {};
  const row = (a, eq, v, u = '', tag = '') => `<tr><td>${a}</td><td class="eq">${eq}</td><td class="r">${v}</td><td>${u}</td><td>${tag}</td></tr>`;
  const flexPart = (r, title, M) => {
    if (!r) return '';
    const tL = r.input.tens.map(l => RcWsd.layerText(l, fy)).filter(Boolean).join(' / ') || '-', cL = r.input.comp.map(l => RcWsd.layerText(l, fy)).filter(Boolean).join(' / ') || '-';
    const ck = k => (r.checks.find(x => x.code === k) || {}).ok;
    return `<h4>${title} — M = ${df2(M, 0)} กก.-ม.</h4><table class="dsg-calc">
      ${row("d'", 'ระยะถึงศูนย์กลางเหล็กรับแรงอัด', df2(r.dp), 'ซม.')}${row('d', 'h − ระยะถึงศูนย์กลางเหล็กรับแรงดึง', df2(r.d), 'ซม.')}
      ${row(r.narrow ? "Mc'" : 'Mc', (r.narrow ? `(1.75 − L/b/40)·` : '') + `R·b·d² = ${df2(C.main.R, 3)} × ${df2(g.b)} × ${df2(r.d)}²`, df2(r.Mc, 2), 'กก.-ม.', r.singly ? '> M → เสริมเหล็กรับแรงดึงอย่างเดียว' : '< M → เสริมเหล็กรับแรงอัด')}
      ${r.singly ? row('As', `M / (fs·j·d) = ${df2(M, 0)}×100 / (${df2(C.main.fs, 0)} × ${df2(C.main.j, 4)} × ${df2(r.d)})`, df2(r.As, 3), 'ตร.ซม.')
        : row('M1, M2', 'M1 = Mc · M2 = M − Mc', `${df2(r.M1)} / ${df2(r.M2)}`, 'กก.-ม.') + row("fs'", "2fs(k − d'/d)/(1 − k) ≤ fs", df2(r.fsp, 2), 'ksc') +
          row('As', `M1/(fs·j·d) + M2/(fs·(d − d'))`, `${df2(r.As1, 3)} + ${df2(r.As2, 3)} = ${df2(r.As, 3)}`, 'ตร.ซม.') + row("As'", "M2/(fs'·(d − d'))", df2(r.Asc, 3), 'ตร.ซม.', r.flex === 'fail' ? okTag(false) + " As' > As ขยายหน้าตัด" : r.flex === 'steel' ? 'As − As\' < 0.25 → คิดแบบ Steel beam' : '')}
      ${row('As min', `14/fy·b·d = 14/${fy} × ${df2(g.b * 100, 0)} × ${df2(r.d)}`, df2(r.Asmin, 3), 'ตร.ซม.')}
      ${row('ต้องการ', `ดึง As + 2Ast · อัด As' + 2Ast`, `${df2(r.reqT, 3)} / ${df2(r.reqC, 3)}`, 'ตร.ซม.')}
      ${row('ใส่ด้านดึง', esc(tL), df2(r.AsProv, 2), 'ตร.ซม.', okTag(ck('ast') && ck('asmin')))}
      ${row('ใส่ด้านอัด', esc(cL), df2(r.AscProv, 2), 'ตร.ซม.', okTag(ck('asc')))}
      ${r.spacing.map(s => row(`ช่องว่าง ${s.side === 'tens' ? 'ดึง' : 'อัด'} ชั้น ${s.layer}`, `≥ ${df2(s.need, 1)} ซม.`, df2(s.s, 2), 'ซม.', okTag(s.s >= s.need - 1e-9))).join('')}
    </table>`;
  };
  const r = d.sup || d.mid, sh = d.sup;
  const hm = r.checks.find(x => x.code === 'hmin'), dp = r.checks.find(x => x.code === 'deep');
  const div = { 1: 16, 2: 18.5, 3: 21, 4: 8 }[d.inp.type];
  return `<div class="card dsg-rep">
    <div class="dsg-head"><b>การออกแบบคาน คสล. (WSD)</b> · ${esc(dsgPjName(pj))}<br>คาน <b>${esc(bm.mark)}</b> (${esc(bm.id)}) ${bm.level ? 'ชั้น ' + esc(bm.level) : ''} · ${RcWsd.BEAM_TYPES_TH[d.inp.type]} (${RcWsd.BEAM_TYPES[d.inp.type]})${dsgRepSrc(d.inp.src)}</div>
    <h4>1. ข้อมูล</h4><table class="dsg-calc">
      ${row("f'c", '', df2(C.fcp, 0), 'ksc')}${row('fc', `${C.F} f'c${C.capped ? ' ≤ 65 (ประกาศ มท. พ.ศ. 2567)' : ''}`, df2(C.fc, 2), 'ksc')}
      ${row('fy / fs', C.main.grade, `${df2(fy, 0)} / ${df2(C.main.fs, 0)}`, 'ksc')}${row('fys / fsv', C.stir.grade, `${df2(C.fyv, 0)} / ${df2(C.stir.fs, 0)}`, 'ksc')}
      ${row('Ec', "(2.323^1.5)·4270·√f'c", df2(C.Ec, 0), 'ksc')}${row('n, k, j, R', 'Es/Ec · 1/(1+fs/(n·fc)) · 1−k/3 · ½fc·k·j', `${df2(C.n, 3)} · ${df2(C.main.k, 4)} · ${df2(C.main.j, 4)} · ${df2(C.main.R, 3)}`, '', okTag(C.nOk))}
      ${row('b × h × L', '', `${df2(g.b)} × ${df2(g.h)} × ${df2(g.L)}`, 'ม.')}${row('ระยะหุ้ม', '', df2(g.cov, 1), 'ซม.')}
      ${row('M+ / M− / V / T', '', `${df2(f.Mpos, 0)} / ${df2(f.Mneg, 0)} / ${df2(f.V, 0)} / ${df2(f.T, 0)}`, 'กก.-ม., กก.')}
      ${d.inp.noT !== null && d.inp.noT !== undefined ? row('แรงบิดคานคอดิน', 'ไม่คิด (เกณฑ์ออกแบบ: แรงบิดจากความต่อเนื่อง)', `T จาก${dsgSrc() === 'SAP' ? ' SAP' : DSG_WEB} ${df2(d.inp.noT, 0)}`, 'กก.-ม.') : ''}
    </table>
    <h4>2. ตรวจขนาดหน้าตัด</h4><table class="dsg-calc">
      ${row('h min', fy >= 4000 ? `L/${div}` : `L/${div}·(0.4 + fy/7000)`, df2(hm.lim, 3), 'ม.', `≤ ${df2(g.h)} ${okTag(hm.ok)}`)}
      ${row('คานลึก', 'h/L', df2(dp.val, 2), '', `≤ ${dp.lim} ${dp.warn ? '<b class="d-ng">[เตือน — คานคอดินช่วงสั้น ตรวจกำลังตามปกติ]</b>' : okTag(dp.ok)}`)}
      ${row('คานแคบ', 'L/b', df2(r.Lb, 2), '', r.narrow ? '> 30 ลดกำลังโมเมนต์' : '≤ 30 ' + okTag(true))}
    </table>
    ${d.mid ? flexPart(d.mid, '3. หน้าตัดกลางช่วง (เหล็กล่างรับแรงดึง)', f.Mpos) : ''}
    ${flexPart(sh, `${d.mid ? 4 : 3}. หน้าตัดที่ฐานรองรับ (เหล็กบนรับแรงดึง)`, f.Mneg)}
    <h4>${d.mid ? 5 : 4}. แรงเฉือนและแรงบิด</h4><table class="dsg-calc">
      ${row('Vc', `0.29·√f'c·b·d`, df2(sh.Vc, 0), 'กก.')}${row("V'", 'V − Vc', df2(sh.Vp, 0), 'กก.', `≤ Vc2 = 1.32√f'c·bd = ${df2(sh.Vc2, 0)} ${okTag(sh.Vp <= sh.Vc2)}`)}
      ${row('Av/s', (sh.narrow || sh.flex === 'steel' ? 'V' : "V'") + '/(fsv·d)', df2(sh.Av_s, 5), 'ตร.ซม./ซม.')}
      ${row('vt', '3.5·T/(h·b²)', df2(sh.vt, 3), 'ksc', `≤ 1.32√f'c = ${df2(sh.vc1, 2)} ${okTag(sh.vt <= sh.vc1)}`)}
      ${row('v', 'vt + V/(b·h)', df2(sh.v, 3), 'ksc', `≤ 1.65√f'c = ${df2(sh.vc2, 2)} ${okTag(sh.v <= sh.vc2)}`)}
      ${row('At/s', 'T/(Ac·fsv) · Ac = x1·y1 = ' + df2(sh.Ac, 2), df2(sh.At_s, 5), 'ตร.ซม./ซม.')}${row('Ast', 'เหล็กยืนรับแรงบิดต่อมุม', df2(sh.Ast, 4), 'ตร.ซม.')}
      ${row('s max', sh.zone === 0 ? "ไม่ต้องคำนวณปลอก → d/2 ≤ 0.60 ม." : sh.zone === 3 ? "V' > Vc1 → d/4 ≤ 0.30 ม." : 'Av/(Av/s + At/s) ≤ d/2', df2(sh.smax, 3), 'ม.')}
      ${row('Av min', '0.0015·b·s', df2(sh.Avmin, 3), 'ตร.ซม.', `Av = ${df2(sh.Avprov, 2)} ${okTag((sh.checks.find(x => x.code === 'avmin') || {}).ok)}`)}
      ${row('ปลอก' + (d.vmid ? 'ช่วงปลาย' : ''), `${d.stir.sets > 1 ? d.stir.sets + ' ชุด ' : ''}${tieName(d.stir.d)} @ ${d.stir.s} ม.`, '', '', okTag((sh.checks.find(x => x.code === 's') || {}).ok))}
      ${d.vmid ? row('ปลอกช่วงกลาง', `V ที่ ¼ ช่วง ≈ V/2 = ${df2(d.vmid.input.V, 0)} กก. · s max ${df2(d.vmid.smax, 3)} ม.`, `${d.vmid.input.stir.sets > 1 ? '2 ชุด ' : ''}${tieName(d.vmid.input.stir.d)} @ ${d.vmid.input.stir.s}`, 'ม.', okTag(['vmax', 'avmin', 's'].every(k => (d.vmid.checks.find(x => x.code === k) || { ok: true }).ok))) : ''}
    </table>
    <h4>สรุป ${okTag(d.ok)}</h4><p class="dsg-sum">${esc(rbText(d.rebar, fy))}</p>
    ${typeof RcFig !== 'undefined' ? beamFigs(bm, d) : `<div class="dsg-secs">${d.mid ? secSvg(d.mid, 'กลางช่วง') : ''}${secSvg(d.sup, 'ที่ฐานรองรับ')}</div>`}
    ${d.error ? `<p class="d-ng">${esc(d.error)}</p>` : ''}${C.note ? `<p class="d-note">${esc(C.note)}</p>` : ''}
  </div>`;
}

// ------------------------------------------------------------------ พื้น (ชีต Two-way / One-way / Cantilever slaps)
const SLAB_TYPES = [['two:1', 'สองทาง · ต่อเนื่อง 4 ด้าน'], ['two:2', 'สองทาง · ไม่ต่อเนื่อง 1 ด้าน'], ['two:3', 'สองทาง · ไม่ต่อเนื่อง 2 ด้าน'], ['two:4', 'สองทาง · ไม่ต่อเนื่อง 3 ด้าน'], ['two:5', 'สองทาง · ไม่ต่อเนื่อง 4 ด้าน'],
  ['one:1', 'ทางเดียว · ช่วงเดียว'], ['one:2', 'ทางเดียว · ต่อเนื่องปลายเดียว'], ['one:3', 'ทางเดียว · ต่อเนื่องสองปลาย'], ['cant', 'พื้นยื่น']];
/** แบบเหล็กพื้น คสล. (M6 ก้อน 7d · Earth 29 พ.ย. 2569): เลือกได้ 2 แบบ · Earth 29 ธ.ค. 2569: ค่าตั้งต้น = เหล็กบนแยก ตามชีตพื้นใน Excel
 *  เหล็กบนแยก: ขนาด/ระยะเท่าเหล็กล่าง ยาวจากขอบคาน Ln/3 (ขอบต่อเนื่อง) หรือ Ln/4 (ไม่ต่อเนื่อง) · Ln = ช่วงว่างในแนวที่เหล็กวิ่ง
 *  คอม้า: จุดดัด = slabTopK × ช่วงที่เหล็กวิ่ง วัดจากศูนย์คาน (ตั้งต้น 0.25 = L/4) */
const SLAB_STYLES = [['top', 'ตะแกรงล่าง + เหล็กบนแยก'], ['bent', 'ดัดคอม้าสลับเส้น']];
/** เหล็กบนแยกของแผ่นหนึ่ง: L ช่วงศูนย์คาน (ม.) · b [กว้างคานปลายเริ่ม, ปลายจบ] · cont [ต่อเนื่องไหม ×2] → {ln, n: ตัวหาร, face: จากขอบคาน, len: จากศูนย์คาน} */
const slabTopLen = (L, b, cont) => { const ln = L - ((b[0] || 0) + (b[1] || 0)) / 2, n = cont.map(c => c ? 3 : 4), face = n.map(q => ln / q); return { ln, n, face, len: face.map((f, i) => f + (b[i] || 0) / 2) }; };
/** ชนิดเหล็กพื้น/บันไดที่เขียนลงโมเดล: SR24 ทุกขนาดเป็นเหล็กกลม (Ø12 = RB12) ไม่งั้นถอดปริมาณนับ Ø12 เป็น DB12 · SD30 ขึ้นไป = ค่าตั้งต้น */
const slabKind = fy => +fy <= 2400 ? { kind: 'RB' } : {};
const slabStyleTh = v => (SLAB_STYLES.find(x => x[0] === v) || [, ''])[1];
/** ค่า k ระยะเหล็กบน: 0.15–0.5 (นอกช่วง/ว่าง → 0.25) */
const slabTopK = v => { const k = +v; return k >= 0.15 && k <= 0.5 ? k : 0.25; };
const GS_TYPES = [['gs:ll', 'วางบนดิน · ไม่มีรถ'], ['gs:car', 'วางบนดิน · มีรถ']];
const slabTypeTh = t => (SLAB_TYPES.concat(GS_TYPES).find(x => x[0] === t) || [, t])[1];
/** คานในโมเดล (คาน/คานคอดิน หน้าตัด คสล.) พิกัดปลาย + ความลึก h — ใช้หาความลึกคานที่ขอบพื้น/ปลายบันได (ก้อน 7d) */
function dsgBeamLines() {
  const m = S.model; if (!m) return [];
  const nd = Object.fromEntries((m.nodes || []).map(n => [n.id, n])), sc = Object.fromEntries((m.sections || []).map(x => [x.id, x]));
  return (m.members || []).filter(x => ['beam', 'tie_beam'].includes(x.type) && nd[x.i] && nd[x.j] && sc[x.section] && +sc[x.section].h > 0)
    .map(x => ({ id: x.id, a: nd[x.i], b: nd[x.j], h: +sc[x.section].h, w: +sc[x.section].b || 0 }));
}
/** ความลึกคานมากสุดที่วิ่งตามขอบ: แกน ax ('x' = ขอบตั้ง x = v) ช่วง [r0, r1] · หลังคานอยู่ระหว่าง z − 0.6 ถึง z + 0.05 → h หรือ null */
function dsgEdgeBeamH(B, ax, v, r0, r1, z, tol = 0.06) { const e = dsgEdgeBeam(B, ax, v, r0, r1, z, tol); return e ? e.h : null; }
/** คานที่ขอบ (ลึกสุด) → {h, b} หรือ null · tol = ระยะศูนย์คานห่างขอบได้ (ม.) */
function dsgEdgeBeam(B, ax, v, r0, r1, z, tol = 0.06) {
  let e = null;
  for (const q of B) {
    const [pa, pb, qa, qb] = ax === 'x' ? [q.a.x, q.b.x, q.a.y, q.b.y] : [q.a.y, q.b.y, q.a.x, q.b.x];
    if (Math.abs(pa - v) > tol || Math.abs(pb - v) > tol) continue;
    if (Math.min(r1, Math.max(qa, qb)) - Math.max(r0, Math.min(qa, qb)) < 0.1) continue;
    const zt = Math.max(q.a.z, q.b.z); if (zt < z - 0.6 || zt > z + 0.05) continue;
    if (!e || q.h > e.h) e = { h: q.h, b: q.w };
  }
  return e;
}
/** พื้นในโมเดล + ช่วงสั้น/ยาว + ด้านที่ต่อเนื่อง (มีพื้นหล่อในที่ระดับเดียวกันชิดขอบ) + น้ำหนักบรรทุกจาก area_loads */
function dsgSlabList() {
  const m = S.model; if (!m) return [];
  const ms = m.materials || [], L = m.loads || {}, pats = Object.fromEntries((L.patterns || []).map(p => [p.id, p.kind]));
  const bb = s => { const xs = s.polygon.map(p => p[0]), ys = s.polygon.map(p => p[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; };
  const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0), near = (a, b) => Math.abs(a - b) < 0.02;
  const all = m.slabs || []; dsgSlabList._B = null;
  return all.map(s => {
    const b = bb(s), Lx = b.x1 - b.x0, Ly = b.y1 - b.y0, shortX = Lx <= Ly;
    const mt = ms.find(y => y.id === s.material && y.kind === 'concrete') || ms.find(y => y.kind === 'concrete') || {};
    const oth = all.filter(o => o !== s && o.kind === 'cast' && Math.abs(o.top - s.top) <= 0.02).map(bb);
    const nb = { x0: oth.find(o => near(o.x1, b.x0) && ov(o.y0, o.y1, b.y0, b.y1) > 0.1), x1: oth.find(o => near(o.x0, b.x1) && ov(o.y0, o.y1, b.y0, b.y1) > 0.1),
      y0: oth.find(o => near(o.y1, b.y0) && ov(o.x0, o.x1, b.x0, b.x1) > 0.1), y1: oth.find(o => near(o.y0, b.y1) && ov(o.x0, o.x1, b.x0, b.x1) > 0.1) };
    const cont = { x0: !!nb.x0, x1: !!nb.x1, y0: !!nb.y0, y1: !!nb.y1 };
    // ก้อน 7d: ช่วงแผ่นข้างเคียงตามแนวเหล็กที่ชนขอบนั้น (ขอบ x → ช่วง x) · ความลึกคานที่ขอบ (null = ไม่พบคาน)
    const span = { x0: nb.x0 ? nb.x0.x1 - nb.x0.x0 : null, x1: nb.x1 ? nb.x1.x1 - nb.x1.x0 : null, y0: nb.y0 ? nb.y0.y1 - nb.y0.y0 : null, y1: nb.y1 ? nb.y1.y1 - nb.y1.y0 : null };
    const BL = dsgSlabList._B || (dsgSlabList._B = dsgBeamLines());
    const eb = { x0: dsgEdgeBeam(BL, 'x', b.x0, b.y0, b.y1, s.top), x1: dsgEdgeBeam(BL, 'x', b.x1, b.y0, b.y1, s.top), y0: dsgEdgeBeam(BL, 'y', b.y0, b.x0, b.x1, s.top), y1: dsgEdgeBeam(BL, 'y', b.y1, b.x0, b.x1, s.top) };
    const beamH = {}, beamB = {}; for (const q in eb) { beamH[q] = eb[q] ? eb[q].h : null; beamB[q] = eb[q] ? eb[q].b : 0; }
    const S0 = Math.min(Lx, Ly), L0 = Math.max(Lx, Ly), nCont = Object.values(cont).filter(Boolean).length;
    const ends = (shortX ? [cont.x0, cont.x1] : [cont.y0, cont.y1]).filter(Boolean).length;
    const auto = S0 / L0 < 0.5 ? 'one:' + (ends === 2 ? 3 : ends === 1 ? 2 : 1) : 'two:' + (5 - nCont);
    let sdl = null, ll = null;
    (L.area_loads || []).filter(a => (a.targets || []).includes(s.id)).forEach(a => {
      const k = pats[a.pattern];
      if (k === 'live' || k === 'roof_live') ll = (ll || 0) + (+a.value || 0); else if (k && k !== 'wind' && k !== 'dead') sdl = (sdl || 0) + (+a.value || 0);
    });
    const rect = s.polygon.length === 4 && Math.abs(Lx * Ly - Math.abs(s.polygon.reduce((a, p, i) => { const q = s.polygon[(i + 1) % 4]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2) < 0.01;
    return { id: s.id, mark: s.mark || '', kind: s.kind, level: s.level || '', t: +s.t, Lx, Ly, S: S0, L: L0, shortX, auto, cont, span, beamH, beamB, rect, unitW: +mt.unit_weight || 2400, fcp: RcWsd.fcCyl(mt), sdl, ll, use: s.use || '' };
  });
}
function dsgSlabInput(sl) {
  const u = dsg().slabs[sl.id] || {}, has = k => u[k] !== undefined && u[k] !== '';
  const gs = sl.kind === 'ground', type = u.type || (gs ? 'gs:ll' : sl.auto);
  return { type, style: u.style || dsg().crit.slabStyle, ownStyle: has('style'), SDL: has('SDL') ? +u.SDL : sl.sdl, LL: has('LL') ? +u.LL : (sl.ll !== null && sl.ll !== undefined ? sl.ll : gs ? 200 : null),
    W: has('W') ? +u.W : 1.35, psi: has('psi') ? +u.psi : 25, soil: has('soil') ? +u.soil : 1, wm: has('wm') ? +u.wm : 0, P: has('P') ? +u.P : 0, a: has('a') ? +u.a : 0, Lc: has('Lc') ? +u.Lc : sl.S,
    src: (has('SDL') || has('LL')) ? 'กรอกเอง' : (sl.sdl !== null || sl.ll !== null) ? 'จากโมเดล' : gs ? 'ค่าตั้งต้น 200 กก./ตร.ม.' : '' };
}
function dsgSlabRun(sl) {
  if (sl.kind === 'precast') return { skip: 'พื้นสำเร็จรูป — ใช้ตามผู้ผลิต' };
  const c = dsg().crit, inp = dsgSlabInput(sl);
  if (sl.kind === 'ground') return dsgMesh(dsgGroundRun(sl, inp), inp);
  if (inp.LL === null || inp.LL === undefined) return { need: 'ใส่น้ำหนักบรรทุกจร (LL)', inp };
  const crit = RcWsd.criteria({ fcp: sl.fcp, F: +c.F, mode: +c.mode, fy: +c.slabFy, fyv: +c.fyv });
  const [kind, cs] = inp.type.split(':');
  const style = kind === 'cant' || inp.wm ? '' : inp.style;   // ตะแกรงสำเร็จรูป/พื้นยื่น ไม่มีแบบคอม้า
  const base = { t: sl.t, cov: +c.slabCov, unitW: sl.unitW, SDL: inp.SDL || 0, LL: inp.LL, style };
  const p = kind === 'two' ? Object.assign(base, { S: sl.S, L: sl.L, case: +cs }) : kind === 'one' ? Object.assign(base, { L: sl.S, type: +cs }) : Object.assign(base, { L: inp.Lc, P: inp.P, a: inp.a });
  const auto = RcWsd.slabDesign(kind, p, crit, (c.slabDias || []).map(Number)), pe = dsgElPick('slab', sl.id);   // 7a-2 ก้อน 3: เลือกเหล็กเองรายแผ่น
  const d = pe && !inp.wm ? Object.assign(RcWsd.slabPick(kind, p, crit, pe), { manual: true }) : auto;
  const main = [d.dm, d.sA], sec = [d.dt, d.sB];   // main = เหล็กวางตามช่วงสั้น (หรือแนวยื่น)
  const rebar = { mesh_xy: sl.shortX ? { x: main, y: sec } : { x: sec, y: main }, ...slabKind(c.slabFy) };
  const det = dsgSlabDetail(sl, kind, style, +c.slabCov, slabTopK(c.slabTopK), inp.Lc);
  if (det) rebar.detail = det.detail;
  return dsgMesh({ r: d.r, ok: d.ok, error: d.error || '', d, crit, inp, kind, p, rebar, style, topK: slabTopK(c.slabTopK), top: det ? det.top : null, label: slabTypeTh(inp.type) + (d.manual ? ' · เหล็กเลือกเอง' : ''), nob: det ? det.nob : [], manual: !!d.manual, auto }, inp);
}
/** รายละเอียดเหล็กพื้นสำหรับถอดปริมาณ (ก้อน 7d · Earth 29 พ.ย. 2569) → {detail, nob: ขอบที่ไม่พบคาน}
 *  คอม้า/เหล็กบนแยก: ปลายต่อเนื่อง {c 1, ext = k × ช่วงแผ่นข้างเคียง} · ไม่ต่อเนื่อง {c 0, hook = ½ ลึกคานที่ขอบ (ไม่พบคาน = t − 2·หุ้ม)}
 *  เหล็กบนแยก (29 ธ.ค. 2569): แต่ละปลาย {c, len = ยาวจากศูนย์คาน, hook} · sup 1 = คิดเหล็กรองใต้เหล็กบน (เหล็กอีกแนว ขนาด/ระยะเดิม)
 *  inc = ส่วนเพิ่มเอียง 45° ต่อจุดดัด = (t − 2·หุ้ม)(√2 − 1) · ทางเดียว: เฉพาะแนวเหล็กหลัก · ยื่น: ยึดเข้าพื้นใน = ช่วงยื่น + ปลายงอลง t − 2·หุ้ม */
function dsgSlabDetail(sl, kind, style, covCm, k, Lc) {
  const r3 = v => Math.round(v * 1000) / 1000, hp = Math.max(0, sl.t - 2 * covCm / 100), mainAx = sl.shortX ? 'x' : 'y';
  if (kind === 'cant') return { detail: { style: 'cant', dir: mainAx, anch: r3(+Lc || sl.S), down: r3(hp) }, nob: [] };
  if (!style) return null;
  const nob = [];
  if (style === 'top') {
    const dt = { style, sup: 1 }, top = {};
    for (const ax of kind === 'two' ? ['x', 'y'] : [mainAx]) {
      const e = [ax + '0', ax + '1'], T = top[ax] = slabTopLen(ax === 'x' ? sl.Lx : sl.Ly, e.map(q => sl.beamB[q]), e.map(q => sl.cont[q]));
      dt[ax] = e.map((q, i) => { if (sl.cont[q]) return { c: 1, len: r3(T.len[i]) }; if (!sl.beamH[q]) nob.push(q); return { c: 0, len: r3(T.len[i]), hook: r3(sl.beamH[q] ? sl.beamH[q] / 2 : hp) }; });
    }
    return { detail: dt, nob, top };
  }
  const dt = { style, k, inc: r3(hp * (Math.SQRT2 - 1)) };
  const end = q => sl.cont[q] ? { c: 1, ext: r3(k * (sl.span[q] || (q[0] === 'x' ? sl.Lx : sl.Ly))) } : (sl.beamH[q] ? { c: 0, hook: r3(sl.beamH[q] / 2) } : (nob.push(q), { c: 0, hook: r3(hp) }));
  for (const ax of kind === 'two' ? ['x', 'y'] : [mainAx]) dt[ax] = [end(ax + '0'), end(ax + '1')];
  return { detail: dt, nob };
}
/** พื้นวางบนดิน (Westergaard — ชีต Ground Slab ของ Neo RC) */
function dsgGroundRun(sl, inp) {
  const c = dsg().crit, crit = RcWsd.criteria({ fcp: sl.fcp, F: +c.F, mode: +c.mode, fy: +c.slabFy, fyv: +c.fyv }), car = inp.type === 'gs:car';
  if (!car && !(inp.LL > 0)) return { need: 'ใส่น้ำหนักบรรทุกจร (LL)', inp };
  const p = { mode: car ? 'vehicle' : 'll', S: sl.S, L: sl.L, t: sl.t * 100, soil: inp.soil, W: inp.W, psi: inp.psi, LL: inp.LL, fcp: sl.fcp, fs: crit.main.fs, fy: +c.slabFy };
  const d = GroundSlab.design(p, (c.slabDias || []).map(Number));
  return { r: d.r, ok: d.ok, error: d.error || '', d: Object.assign(d, { dm: d.d, sA: d.s, dt: d.d, sB: d.s }), crit, inp, kind: 'ground', p, label: slabTypeTh(inp.type),
    rebar: { mesh_xy: { x: [d.d, d.s], y: [d.d, d.s] }, ...slabKind(c.slabFy) } };
}
/** เลือกตะแกรงสำเร็จรูปแทนเหล็ก (ชีต Mesh): ใช้ทิศที่ต้องการตะแกรงมากกว่า */
function dsgMesh(o, inp) {
  if (!o || !o.d || !inp.wm) return o;
  const fs = o.crit.main.fs, a = GroundSlab.mesh(o.d.dm, o.d.sA, fs, { wires: [inp.wm] }), b = GroundSlab.mesh(o.d.dt, o.d.sB, fs, { wires: [inp.wm] });
  const m = !a.ok ? a : !b.ok ? b : (a.s <= b.s ? a : b);
  o.mesh = m;
  if (!m.ok) { o.ok = false; o.error = [o.error, `ตะแกรง Ø${inp.wm} มม. ไม่พอ — ใช้ลวดใหญ่ขึ้นหรือเหล็กเสริม`].filter(Boolean).join(' · '); return o; }
  o.rebar = { wire_mesh: m.name };
  return o;
}
const slabRbText = (o, fy) => {
  if (!o || !o.d) return '';
  if (o.own) return o.own.text;   // เหล็กในโมเดล (เล่มรายการคำนวณ)
  const n = d => RcWsd.barName(d, fy);
  if (o.mesh && o.mesh.ok) return `ตะแกรงสำเร็จรูป ${o.mesh.name} (แทน ${n(o.d.dm)} @${o.d.sA}${o.kind === 'ground' ? '' : ` · ${n(o.d.dt)} @${o.d.sB}`})`;
  if (o.kind === 'ground') return `${n(o.d.dm)} @${o.d.sA} สองทาง`;
  const st = o.style ? ` · ${slabStyleTh(o.style)}` : o.kind === 'cant' ? ' · เหล็กหลักบน' : '';
  return (o.kind === 'two' ? `ช่วงสั้น ${n(o.d.dm)} @${o.d.sA} · ช่วงยาว ${n(o.d.dt)} @${o.d.sB}` : `เหล็กหลัก ${n(o.d.dm)} @${o.d.sA} · กันร้าว ${n(o.d.dt)} @${o.d.sB}`) + st;
};
function slabCard(slabs) {
  const D = dsg(), c = D.crit, opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  const dsn = slabs.filter(x => S.dsgSlab[x.id] && S.dsgSlab[x.id].r), pass = dsn.filter(x => S.dsgSlab[x.id].ok).length;
  return `<div class="card"><h2>พื้น คสล. <span class="hint">${dsn.length}/${slabs.length} แผ่นออกแบบได้ · ผ่าน ${pass}</span></h2>
    <p class="hint">น้ำหนักบรรทุกคงที่เพิ่ม (SDL) และจร (LL) ดึงจาก area_loads ของโมเดล ถ้าไม่มีให้กรอก · ประเภทเดาจาก S/L และพื้นข้างเคียงที่ชิดขอบ แก้ได้ · น้ำหนักพื้นคิดจากความหนา × หน่วยน้ำหนักวัสดุ</p>
    ${slabs.length ? `<div class="table-wrap"><table class="boq dsg-tab"><tr><th>พื้น</th><th>S×L (ม.)</th><th>t (ม.)</th><th>ประเภท</th><th>SDL กก./ตร.ม.</th><th>LL กก./ตร.ม.</th><th>เหล็กเสริม</th><th></th></tr>
    ${slabs.map(sl => {
      const o = S.dsgSlab[sl.id], u = D.slabs[sl.id] || {}, inp = dsgSlabInput(sl), cast = sl.kind === 'cast', gs = sl.kind === 'ground';
      const cell = (k, v) => `<input class="price${u[k] !== undefined && u[k] !== '' ? ' ov' : ''}" data-sf="${k}" inputmode="decimal" value="${u[k] !== undefined && u[k] !== '' ? esc(u[k]) : (v === null || v === undefined ? '' : esc(v))}" placeholder="-">`;
      return `<tr class="row ${D.sel === 'slab:' + sl.id ? 'sel' : ''}" data-sl="${esc(sl.id)}"><td class="c-name"><b>${esc(sl.mark)}</b> <span class="hint">${esc(sl.id)}</span>${sl.use ? `<span class="src">${esc(sl.use)}</span>` : ''}${sl.rect ? '' : '<span class="warnline">ไม่ใช่สี่เหลี่ยมผืนผ้า — ใช้กรอบนอก</span>'}</td>
        <td class="r" data-l="S×L (ม.)">${df2(sl.S)}×${df2(sl.L)}</td><td class="r" data-l="t (ม.)">${df2(sl.t)}</td>
        <td data-l="ประเภท">${cast ? `<select data-sf="type">${SLAB_TYPES.map(([v, t]) => opt(v, inp.type, t + (v === sl.auto ? ' *' : ''))).join('')}</select>${inp.type === 'cant' ? `<div class="dsg-cant">ยื่น ${cell('Lc', df2(inp.Lc))} ม. · P ${cell('P', 0)} กก./ม. ที่ ${cell('a', 0)} ม.</div>` : ''}`
          : gs ? `<select data-sf="type">${GS_TYPES.map(([v, t]) => opt(v, inp.type, t)).join('')}</select><div class="dsg-cant">ดิน <select data-sf="soil">${Object.entries(GroundSlab.SOIL).map(([k, v]) => opt(k, inp.soil, v[0])).join('')}</select></div>${inp.type === 'gs:car' ? `<div class="dsg-cant">เพลา ${cell('W', 1.35)} ตัน · ลมยาง ${cell('psi', 25)} psi</div>` : ''}`
          : '<span class="hint">สำเร็จรูป</span>'}
          ${cast && inp.type !== 'cant' && !inp.wm ? `<div class="dsg-cant">แบบ <select data-sf="style">${SLAB_STYLES.map(([v, t]) => opt(v, inp.style, t + (inp.ownStyle ? '' : v === inp.style ? ' *' : ''))).join('')}</select></div>` : ''}
          ${cast || gs ? `<div class="dsg-cant">เหล็ก <select data-sf="wm">${opt('', inp.wm || '', 'เหล็กเสริม')}${GroundSlab.WIRE.map(w => opt(w, inp.wm || '', 'ตะแกรงสำเร็จรูป Ø' + w)).join('')}</select></div>` : ''}</td>
        <td data-l="SDL กก./ตร.ม.">${cast ? cell('SDL', sl.sdl) : ''}</td><td data-l="LL กก./ตร.ม.">${cast ? cell('LL', sl.ll) : gs && inp.type !== 'gs:car' ? cell('LL', inp.LL) : ''}</td>
        <td class="dsg-rb">${o.r ? esc(slabRbText(o, +c.slabFy)) + (o.error ? `<span class="warnline">${esc(o.error)}</span>` : '') + (o.nob && o.nob.length && !(o.mesh && o.mesh.ok) ? `<span class="warnline">ไม่พบคานที่ขอบ ${esc(o.nob.join(', '))} — เหล็กบนงอลงเต็มความหนาพื้น</span>` : '') : `<span class="hint">${esc(o.skip || o.need || '')}</span>`}${dsgSrcLine('slab', sl, o)}</td>
        <td>${o.r ? (o.ok ? '<span class="pill ok">ผ่าน</span>' : '<span class="pill err">ไม่ผ่าน</span>') : ''}</td></tr>` + (cast && !inp.wm && (o.r || o.manual) ? dsgElPickRow('slab', sl, o, 8) : '');
    }).join('')}</table></div>` : '<p class="hint">ไม่มีพื้นในโมเดล</p>'}
    <p class="hint">* = ประเภทที่ระบบเดา · เหล็กพื้นเขียนลงโมเดลเป็นเหล็กสองแนว (ช่วงสั้น/ยาว หรือ หลัก/กันร้าว) ใช้ถอดปริมาณ</p>
  </div>`;
}
function slabReport(sl, o) {
  if (!sl || !o || !o.r) return '';
  if (o.kind === 'ground') return groundReport(sl, o);
  const r = o.r, C = o.crit, p = o.p, fy = C.fy, pj = S.boq.project || {}, bn = d => RcWsd.barName(d, fy);
  const row = (a, eq, v, u = '', tag = '') => `<tr><td>${a}</td><td class="eq">${eq}</td><td class="r">${v}</td><td>${u}</td><td>${tag}</td></tr>`;
  const ck = k => (r.checks.find(x => x.code === k) || {}).ok;
  const head = `<div class="dsg-head"><b>การออกแบบ${o.kind === 'two' ? 'พื้นสองทาง คสล. (Two-way slab' : o.kind === 'one' ? 'พื้นทางเดียว คสล. (One-way slab' : 'พื้นยื่น คสล. (Cantilever slab'}, WSD)</b> · ${esc(dsgPjName(pj))}<br>พื้น <b>${esc(sl.mark)}</b> (${esc(sl.id)}) ${sl.level ? 'ชั้น ' + esc(sl.level) : ''} · ${esc(o.label)}</div>`;
  const topAx = q => (q === 'x') === (sl.shortX !== false) ? (o.kind === 'two' ? 'ช่วงสั้น' : '') : 'ช่วงยาว';
  const topRows = o.top ? Object.entries(o.top).sort(([a], [b]) => (topAx(a) === 'ช่วงยาว') - (topAx(b) === 'ช่วงยาว')).map(([q, T]) => row(`เหล็กบน${topAx(q)}`, `Ln = ${df2(T.ln)} · Ln/${T.n[0]} · Ln/${T.n[1]}`, T.face.map(v => df2(v)).join(' / '), 'ม.')).join('') : '';
  const data = `<h4>1. ข้อมูล</h4><table class="dsg-calc">
    ${row("f'c / fc", `fc = ${C.F} f'c${C.capped ? ' ≤ 65' : ''}`, `${df2(C.fcp, 0)} / ${df2(C.fc, 2)}`, 'ksc')}${row('fy / fs', C.main.grade, `${df2(fy, 0)} / ${df2(C.main.fs, 0)}`, 'ksc')}
    ${row('n, k, j, R', '', `${df2(C.n, 3)} · ${df2(C.main.k, 4)} · ${df2(C.main.j, 4)} · ${df2(C.main.R, 3)}`, '', okTag(C.nOk))}
    ${row('ความหนา', '', df2(p.t, 2), 'ม.')}${row('ระยะหุ้ม', '', df2(p.cov, 1), 'ซม.')}
    ${o.style ? row('แบบเหล็ก', `${esc(slabStyleTh(o.style))} · ${o.style === 'top' ? 'เหล็กบนยาวจากขอบคาน Ln/3 (ขอบต่อเนื่อง) หรือ Ln/4 (ขอบไม่ต่อเนื่อง)' : `เหล็กบนยาว ${df2(o.topK || 0.25, 2)} × ช่วงที่เหล็กวิ่ง จากศูนย์คาน`}`, '', '') : ''}${topRows}
    ${row('น้ำหนักพื้น', `${df2(p.unitW, 0)} × ${df2(p.t, 2)}`, df2(r.self, 0), 'กก./ตร.ม.')}${row('w', 'น้ำหนักพื้น + SDL + LL', `${df2(r.self, 0)} + ${df2(p.SDL, 0)} + ${df2(p.LL, 0)} = ${df2(r.w, 0)}`, 'กก./ตร.ม.')}
  </table>`;
  let body;
  if (o.kind === 'two') {
    const lab = { Sc: 'M− ต่อเนื่อง', Sd: 'M− ไม่ต่อเนื่อง', Sm: 'M+ กลางช่วง', Lc: 'M− ต่อเนื่อง', Ld: 'M− ไม่ต่อเนื่อง', Lm: 'M+ กลางช่วง' };
    const mrow = (k, dir) => row(lab[k], `C = ${df2(r.C[k], 4)} · C·w·S²`, df2(r.M[k], 2), 'กก.-ม./ม.', r.s[k] === null ? '' : `As ${df2(r.As[k], 3)} → s ${df2(r.s[k], 2)} ม.`);
    body = `<h4>2. ตรวจความหนา</h4><table class="dsg-calc">
      ${row('S, L, m', 'm = S/L (ไม่น้อยกว่า 0.50)', `${df2(p.S)} · ${df2(p.L)} · ${df2(r.m, 2)}`, 'ม.')}
      ${row('t min', '≥ 8 ซม. และ ≥ เส้นรอบรูป/180', df2(r.hmin, 3), 'ม.', `≤ ${df2(p.t)} ${okTag(ck('hmin'))}`)}
      ${row('d ช่วงสั้น / ยาว', 't − หุ้ม − ½D · t − หุ้ม − Dสั้น − ½Dยาว', `${df2(r.d)} / ${df2(r.dL)}`, 'ซม.')}
      ${row('d ต้องการ', '√(M max / R)', df2(r.dreq, 2), 'ซม.', okTag(ck('dreq')))}
    </table>
    <h4>3. โมเมนต์ (ตารางสัมประสิทธิ์ ว.ส.ท. · ${esc(o.label)})</h4><table class="dsg-calc">
      <tr><td colspan="5"><b>ช่วงสั้น S = ${df2(p.S)} ม.</b></td></tr>${mrow('Sc')}${mrow('Sd')}${mrow('Sm')}
      ${row('Mc ช่วงสั้น', 'R·b·d²', df2(r.McS, 2), 'กก.-ม./ม.', okTag(ck('mcS')))}
      <tr><td colspan="5"><b>ช่วงยาว L = ${df2(p.L)} ม.</b></td></tr>${mrow('Lc')}${mrow('Ld')}${mrow('Lm')}
      ${row('Mc ช่วงยาว', 'R·b·d²', df2(r.McL, 2), 'กก.-ม./ม.', okTag(ck('mcL')))}
    </table>
    <h4>4. เหล็กเสริม</h4><table class="dsg-calc">
      ${row('As min', `ρ·b·t (ρ = ${RcWsd.rhoTemp(fy)})`, df2(r.Asmin, 2), 'ตร.ซม./ม.')}
      ${r.bent && (r.bent.S !== undefined || r.bent.L !== undefined) ? row('คอม้า ขอบไม่ต่อเนื่อง', 'เหล็กบน As/2 ≥ As(M− ไม่ต่อเนื่อง) → s ≤ s(Md)/2', `S ${r.bent.S !== undefined ? df2(r.bent.S, 2) : '-'} · L ${r.bent.L !== undefined ? df2(r.bent.L, 2) : '-'}`, 'ม.') : ''}
      ${row('ระยะช่วงสั้น', `min(3t, ทุกโมเมนต์, As min, 0.45${r.bent && r.bent.S !== undefined ? ', คอม้า' : ''})`, df2(r.sS, 2), 'ม.', `ใช้ ${bn(o.d.dm)} @${o.d.sA}`)}
      ${row('ระยะช่วงยาว', `min(3t, ทุกโมเมนต์, As min, 0.45${r.bent && r.bent.L !== undefined ? ', คอม้า' : ''})`, df2(r.sL, 2), 'ม.', `ใช้ ${bn(o.d.dt)} @${o.d.sB}`)}
      ${row('แรงลงคานช่วงสั้น', 'w·S/3', df2(r.RS, 2), 'กก./ม.')}${row('แรงลงคานช่วงยาว', 'w·S/3·(3 − m²)/2', df2(r.RL, 2), 'กก./ม.')}
    </table>`;
  } else {
    const one = o.kind === 'one';
    body = `<h4>2. โมเมนต์และแรงเฉือน</h4><table class="dsg-calc">
      ${one ? row('M', `w·L²/${{ 1: 8, 2: 9, 3: 10 }[p.type]}`, df2(r.M, 2), 'กก.-ม./ม.') : row('M', 'w·L²/2 + P·a', df2(r.M, 2), 'กก.-ม./ม.')}
      ${one ? row('V', `${p.type === 1 ? '' : '1.15·'}w·L/2 − w·d`, df2(r.V, 2), 'กก./ม.') : row('V', 'w·L + P', df2(r.V, 2), 'กก./ม.')}
      ${row('t min', one ? `L/${{ 1: 20, 2: 24, 3: 28 }[p.type]}${fy >= 4000 ? '' : '·(0.4 + fy/7000)'}` : `L/10${fy >= 4000 ? '' : '·(0.4 + fy/7000)'}`, df2(r.hmin, 3), 'ม.', `≤ ${df2(p.t)} ${okTag(ck('hmin'))}`)}
      ${row('d', 't − หุ้ม − ½D', df2(r.d, 2), 'ซม.')}${row('d ต้องการ', '√(M/R)', df2(r.dreq, 2), 'ซม.', okTag(ck('dreq')))}
      ${row('Vc', "0.29√f'c·b·d", df2(r.Vc, 0), 'กก./ม.', okTag(ck('vc')))}${row('Mc', 'R·b·d²', df2(r.Mc, 2), 'กก.-ม./ม.', okTag(ck('mc')))}
    </table>
    <h4>3. เหล็กเสริม</h4><table class="dsg-calc">
      ${row('As', 'M/(fs·j·d)', df2(r.As, 3), 'ตร.ซม./ม.')}${row('ระยะเหล็กหลัก', 'min(A/As, 3t, 0.45, As min)', df2(r.sMain, 2), 'ม.', `ใช้ ${bn(o.d.dm)} @${o.d.sA}`)}
      ${row('As min (กันร้าว)', `ρ·b·t (ρ = ${RcWsd.rhoTemp(fy)})`, df2(r.Asmin, 2), 'ตร.ซม./ม.')}${row('ระยะกันร้าว', 'min(A/As min, 5t, 0.45)', df2(r.sTemp, 2), 'ม.', `ใช้ ${bn(o.d.dt)} @${o.d.sB}`)}
      ${row('ยึดหน่วง U', 'V/(Σo·N·j·d)', df2(r.U, 2), 'ksc', `≤ ${df2(Math.min(r.Ua, r.Ucap), 2)} ${okTag(ck('bond'))}`)}
    </table>`;
  }
  return `<div class="card dsg-rep">${head}${data}${body}<h4>สรุป ${okTag(o.ok)}</h4><p class="dsg-sum">${esc(slabRbText(o, fy))}</p>${o.error ? `<p class="d-ng">${esc(o.error)}</p>` : ''}${r.warn ? `<p class="d-note">${esc(r.warn)}</p>` : ''}${C.note ? `<p class="d-note">${esc(C.note)}</p>` : ''}${slabFigs(sl, o)}</div>`;
}

/** รูปพื้นวางบนดิน (7e): แปลน + รูปตัด ก-ก ข-ข · ทราย/คอนกรีตหยาบ/พลาสติกจากโมเดล (ทรายไม่ระบุ = 5 ซม. ตามตัวถอดปริมาณ) · คานคอดินที่ขอบจากโมเดล (ศูนย์คานห่างขอบพื้นไม่เกินครึ่งกว้างคาน + 6 ซม.) */
function groundFigs(sl, o) {
  if (typeof RcFig === 'undefined' || !RcFig.groundPlan || !sl || !o || !o.d) return '';
  const m = S.model || {}, s = (m.slabs || []).find(y => y.id === sl.id); if (!s || !s.polygon) return '';
  const mx = (o.rebar || {}).mesh_xy || {}, wm = o.mesh && o.mesh.ok ? { w: o.mesh.w, s: o.mesh.s } : null;
  const xs = s.polygon.map(p => p[0]), ys = s.polygon.map(p => p[1]), b = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  const BL = dsgBeamLines(), eb = (ax, v, r0, r1, sg) => { const e = dsgEdgeBeam(BL, ax, v + sg * 0.1, r0, r1, s.top, 0.2); return e ? { h: e.h, b: e.b || 0.2 } : null; };
  const beam = { x0: eb('x', b.x0, b.y0, b.y1, -1), x1: eb('x', b.x1, b.y0, b.y1, 1), y0: eb('y', b.y0, b.x0, b.x1, -1), y1: eb('y', b.y1, b.x0, b.x1, 1) };
  const c = { poly: s.polygon, dx: (mx.x || [])[0], sx: (mx.x || [])[1], dy: (mx.y || [])[0], sy: (mx.y || [])[1], wm, cov: +dsg().crit.slabCov, fy: o.crit.fy, mark: sl.mark || sl.id,
    t: +s.t, sand: s.sand !== undefined ? +s.sand : 0.05, lean: +s.lean || 0, pe: !!s.pe_sheet, beam, over: !!(o.r && o.r.over) };
  return RcFig.groundPlan(c) + RcFig.groundSec(Object.assign({ dir: 'x' }, c)) + RcFig.groundSec(Object.assign({ dir: 'y' }, c));
}
/** รายการคำนวณพื้นวางบนดิน */
function groundReport(sl, o) {
  const r = o.r, C = o.crit, p = o.p, fy = C.fy, pj = S.boq.project || {}, bn = d => RcWsd.barName(d, fy), car = p.mode === 'vehicle';
  const row = (a, eq, v, u = '', tag = '') => `<tr><td>${a}</td><td class="eq">${eq}</td><td class="r">${v}</td><td>${u}</td><td>${tag}</td></tr>`;
  const ck = k => (r.checks.find(x => x.code === k) || {}).ok;
  const m = o.mesh;
  return `<div class="card dsg-rep"><div class="dsg-head"><b>การออกแบบพื้นวางบนดิน (Slab on grade) วิธี Westergaard</b> · ${esc(dsgPjName(pj))}<br>พื้น <b>${esc(sl.mark)}</b> (${esc(sl.id)}) · ${esc(o.label)}</div>
    <h4>1. ข้อมูล</h4><table class="dsg-calc">
      ${row("f'c / ที่ยอมให้", "0.13 f'c", `${df2(C.fcp, 0)} / ${df2(r.fa, 2)}`, 'ksc')}${row('fs เหล็ก', C.main.grade, df2(C.main.fs, 0), 'ksc')}
      ${row('S × L (ระยะรอยต่อ)', `≤ ${df2(GroundSlab.JOINT_MAX)} ม.`, `${df2(p.S)} × ${df2(p.L)}`, 'ม.', okTag(ck('joint')))}${row('ความหนา', '', df2(p.t, 1), 'ซม.')}
      ${row('ดินรองรับ k', esc(r.soilName), df2(r.k, 3), 'กก./ลบ.ซม.')}
      ${car ? row('แรงล้อ P', `0.4 × เพลา ${df2(p.W, 2)} ตัน`, df2(r.P, 0), 'กก.') + row('รัศมีหน้าสัมผัส a', `√(P/(π·ลมยาง ${df2(p.psi, 0)} psi))`, df2(r.a, 2), 'ซม.') + row('b', 'a < 1.725t → √(1.6a² + t²) − 0.675t', df2(r.b, 2), 'ซม.')
        : row('P', `LL/0.2 (LL ${df2(p.LL, 0)} กก./ตร.ม.) · a = 12 ซม.`, df2(r.P, 0), 'กก.')}
      ${row('รัศมีสัมพัทธ์ l', '⁴√(Ec·t³/(12k(1 − µ²))) µ = 0.15', df2(r.l, 2), 'ซม.')}
    </table>
    <h4>2. หน่วยแรงดึงในแผ่น</h4><table class="dsg-calc">
      ${row('t ต้องการ (มุม)', '√(3P/(0.13f\'c)·(1 − (a√2/l)^0.6))', df2(r.treq, 2), 'ซม.', okTag(ck('t')))}
      ${row('กลางแผ่น', car ? '0.316P/t²·(4 log(l/b) + 1.069)' : '0.316P/t²·(log t³ − 4 log(√(1.6a² + t²) − 0.675t) − log k + 6.48)', df2(r.si, 2), 'ksc', okTag(ck('si')))}
      ${row('ขอบแผ่น', car ? '0.572P/t²·(4 log(l/b) + 0.359)' : '0.572P/t²·(… + 5.77)', df2(r.se, 2), 'ksc', okTag(ck('se')))}
      ${car ? row('มุมแผ่น', '3P/t²·(1 − (a√2/l)^0.6)', df2(r.sc, 2), 'ksc', okTag(ck('sc'))) : ''}
    </table>
    <h4>3. เหล็กต้านการยืดหด</h4><table class="dsg-calc">
      ${o.own ? row('As ต้านแรงเสียดทานของดิน', '24·t·L·1.5/(2fs)', df2(o.own.drag, 2), 'ตร.ซม./ม.') + row('As ที่ใช้', esc(o.own.text) + (o.own.eq !== 1 ? ` (เทียบเท่า × ${df2(o.own.eq, 2)} ตามหน่วยแรงที่ยอมให้ของลวด)` : ''), df2(o.own.as, 2), 'ตร.ซม./ม.', okTag(o.own.ok)) + row('As กันร้าวตามเกณฑ์พื้นทั่วไป', `ρ·b·t (ρ = ${r.rhoMin})`, df2(o.own.min, 2), 'ตร.ซม./ม.', o.own.low ? 'เหล็กที่ใช้น้อยกว่าค่านี้' : okTag(true))
        : row('As ด้านสั้น / ยาว', `max(ρ·b·t (ρ = ${r.rhoMin}), 24·t·L·1.5/(2fs))`, `${df2(r.AsS, 2)} / ${df2(r.AsL, 2)}`, 'ตร.ซม./ม.', `ใช้ ${bn(o.d.dm)} @${o.d.sA} สองทาง`)}
      ${m && !m.own ? row('ตะแกรงสำเร็จรูป', `As1 = As2·${df2(m.fs2, 0)}/${df2(m.fs1, 0)} = ${df2(m.As1, 2)} · ระยะสูงสุด ${df2(m.smax, 2)}`, m.ok ? esc(m.name) : '-', '', m.ok ? '' : okTag(false)) : ''}
    </table>
    <h4>รูปขยาย ${hb('gFig')}</h4><div class="rc-figbox">${groundFigs(sl, o)}</div>
    <h4>สรุป ${okTag(o.ok)}</h4><p class="dsg-sum">${esc(slabRbText(o, fy))} · ห้ามฝังเหล็กเข้าคานคอดิน</p>${o.error ? `<p class="d-ng">${esc(o.error)}</p>` : ''}</div>`;
}

// ------------------------------------------------------------------ เสาปลอกเดี่ยว (ชีต Tied Columns)
/** เสา คสล. ในโมเดล + แรงจาก SAP + สัดส่วนสติฟเนสปลายบน/ล่าง (r' = ΣI/L เสา ÷ ΣI/L คาน) */
function dsgColList() {
  const m = S.model; if (!m) return [];
  const N = Object.fromEntries((m.nodes || []).map(n => [n.id, n])), sec = Object.fromEntries((m.sections || []).map(s => [s.id, s]));
  const all = m.members || [], res = dsgRes().members || {}, byc = dsgRes().by_combo || {};
  const len = x => { const a = N[x.i], b = N[x.j]; return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); };
  const rAt = (nid, self) => {
    const at = all.filter(y => (y.i === nid || y.j === nid) && sec[y.section] && sec[y.section].kind === 'rc_rect');
    const ci = at.filter(y => y.type === 'column').reduce((a, y) => { const s = sec[y.section]; return a + (s.b * 100 * (s.h * 100) ** 3 / 12) / (len(y) * 100); }, 0);
    const bi = at.filter(y => y.type === 'beam' || y.type === 'tie_beam').reduce((a, y) => { const s = sec[y.section]; return a + (s.b * 100 * (s.h * 100) ** 3 / 12) / (len(y) * 100); }, 0);
    return bi > 0 ? ci / bi : null;
  };
  return all.filter(x => x.type === 'column' && sec[x.section] && sec[x.section].kind === 'rc_rect').map(x => {
    const s = sec[x.section], a = N[x.i], b = N[x.j], top = b.z >= a.z ? x.j : x.i, bot = top === x.j ? x.i : x.j, r = res[x.id];
    let sap = null;
    if (r) {
      const P = r.P || {}, M2 = r.M2 || {}, M3 = r.M3 || {}, mx = e => Math.max(Math.abs(+e.max || 0), Math.abs(+e.min || 0));
      sap = { P: (+P.min || 0) < 0 ? -(+P.min) : Math.abs(+P.max || 0), Mx: mx(M2), My: mx(M3), combo: [P.combo_min, M2.combo_max, M3.combo_max].filter(Boolean).filter((v, i, A) => A.indexOf(v) === i).join(', ') };
    }
    // M4b: แรงพร้อมกันรายชุดผสม × ปลายเสา (SAP: P ลบ = อัด) · ชุดที่เป็นแรงดึงไม่ออกแบบ แต่เตือนค่ามากสุด
    let sets = null, tension = null;
    if (byc[x.id]) {
      sets = [];
      for (const [cb, e] of Object.entries(byc[x.id])) for (const k of ['i', 'j']) {
        const v = e[k]; if (!v) continue;
        const s1 = { P: -v[0], Mx: Math.abs(v[1]), My: Math.abs(v[2]), tag: `${cb} ปลาย${(k === 'i') === (x.i === bot) ? 'ล่าง' : 'บน'}` };
        if (s1.P > 0) sets.push(s1); else if (s1.P < 0 && (!tension || -s1.P > tension.T)) tension = { T: -s1.P, tag: s1.tag };
      }
    }
    return { id: x.id, mark: x.mark || '', level: x.level || '', Bx: s.b * 100, By: s.h * 100, L: Math.abs(b.z - a.z), rT: rAt(top), rB: rAt(bot), sap, sets, tension, fcp: dsgFcp(x.id) };
  });
}
function dsgColInput(x) {
  const u = dsg().cols[x.id] || {}, has = k => u[k] !== undefined && u[k] !== '', sp = x.sap || {};
  const pick = k => has(k) ? +u[k] : (sp[k] !== undefined ? sp[k] : null);
  const f = { P: pick('P'), Mx: pick('Mx') || 0, My: pick('My') || 0 };
  const auto = f.Mx > 0 && f.My > 0 ? 1 : 2;
  const own = ['P', 'Mx', 'My'].some(has), multi = !own && !!(x.sets && x.sets.length);
  return { f, case: +(u.case || auto), auto, multi, sets: multi ? x.sets : null, src: own ? 'กรอกเอง' : multi ? `${dsgSrc()} ${x.sets.length} ชุด` : x.sap ? dsgSrc() : '' };
}
function dsgColRun(x) {
  const c = dsg().crit, inp = dsgColInput(x);
  const tw = x.tension && inp.src !== 'กรอกเอง' ? `รับแรงดึง ${df2(x.tension.T, 0)} กก. (${x.tension.tag}) ต้องตรวจเหล็กยืนรับแรงดึงและระยะฝังเข้าฐานเพิ่มเติม` : '';
  if (inp.multi) {
    if ([3, 4].includes(inp.case) && (x.rT === null && x.rB === null)) return { need: 'กรณีเซได้ต้องมีคานต่อที่ปลายเสา', inp };
    const crit = RcWsd.criteria({ fcp: x.fcp, F: +c.F, mode: +c.mode, fy: +c.fy, fyv: +c.fyv });
    const base = { L: x.L, Bx: x.Bx, By: x.By, cov: +c.colCov, case: inp.case, rT: x.rT || 0, rB: x.rB || 0 };
    const d = RcWsd.columnDesignMulti(base, inp.sets, crit, (c.colDias || []).map(Number));
    if (!d) return { need: 'ไม่มีชุดตัวคูณน้ำหนักบรรทุกที่เป็นแรงอัด', inp, warn: tw };
    inp.f = { P: d.gov.P, Mx: d.gov.Mx, My: d.gov.My }; inp.gov = d.gov.tag;
    return { r: d.r, ok: d.ok, error: d.error || '', warn: tw, d, crit, inp, p: Object.assign({}, base, inp.f), label: RcWsd.COL_CASE_TH[inp.case] + (d.r.slender ? ' · เสายาว' : ' · เสาสั้น'),
      rebar: { main: [d.nX + d.nY - 4, d.dMain], stirrup: [d.dTie, d.sTie] } };
  }
  const mg = (dsgRes().merged || {})[x.id];
  if (mg && inp.src !== 'กรอกเอง') return { need: `รวมกับตอม่อ ${mg} ใน${dsgSrc() === 'SAP' ? ' SAP' : DSG_WEB} (ผลอยู่ที่ตอม่อ)`, inp };
  if (!(inp.f.P > 0)) return { need: 'ใส่แรงอัด P', inp };
  if ([3, 4].includes(inp.case) && (x.rT === null && x.rB === null)) return { need: 'กรณีเซได้ต้องมีคานต่อที่ปลายเสา', inp };
  const crit = RcWsd.criteria({ fcp: x.fcp, F: +c.F, mode: +c.mode, fy: +c.fy, fyv: +c.fyv });
  const p = { L: x.L, Bx: x.Bx, By: x.By, cov: +c.colCov, P: inp.f.P, Mx: inp.f.Mx, My: inp.f.My, case: inp.case, rT: x.rT || 0, rB: x.rB || 0 };
  const d = RcWsd.columnDesign(p, crit, (c.colDias || []).map(Number));
  return { r: d.r, ok: d.ok, error: d.error || '', d, crit, inp, p, label: RcWsd.COL_CASE_TH[inp.case] + (d.r.slender ? ' · เสายาว' : ' · เสาสั้น'),
    rebar: { main: [d.nX + d.nY - 4, d.dMain], stirrup: [d.dTie, d.sTie] } };
}
function colCard(cols) {
  const D = dsg(), c = D.crit, opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  const dn = cols.filter(x => S.dsgCol[x.id] && S.dsgCol[x.id].r), pass = dn.filter(x => S.dsgCol[x.id].ok).length;
  return `<div class="card"><h2>เสา คสล. <span class="hint">${dn.length}/${cols.length} ต้นออกแบบได้ · ผ่าน ${pass}</span></h2>
    <p class="hint">P แรงอัด · Mx ดัดรอบแกน x (ด้านลึก h) · My ดัดรอบแกน y — จาก${dsgSrc() === 'SAP' ? ' SAP' : DSG_WEB} ตรวจทุกชุดตัวคูณน้ำหนักบรรทุกที่ปลายบน/ล่างของเสาแต่ละต้น (แรงพร้อมกัน) แสดงชุดวิกฤต · กรอกเองในช่องใดช่องหนึ่ง = ใช้ค่าที่กรอกชุดเดียว · เสาที่ L/B > 15 คิดเป็นเสายาว · ขนาดเหล็กยืนใช้ชุดเดียวกับคาน (เลือกได้ ${(c.colDias || []).map(d => 'DB' + d).join(' ')})</p>
    ${cols.length ? `<div class="table-wrap"><table class="boq dsg-tab"><tr><th>เสา</th><th>b×h (ซม.)</th><th>L (ม.)${hb('cSlender')}</th><th>กรณี${hb('cCase')}</th><th>P กก.</th><th>Mx กก.-ม.</th><th>My กก.-ม.</th><th>เหล็กเสริม</th><th></th></tr>
    ${cols.map(x => {
      const o = S.dsgCol[x.id], u = D.cols[x.id] || {}, inp = dsgColInput(x);
      const shown = o && o.inp && o.inp.multi && o.d ? o.inp.f : x.sap;
      const cell = k => `<input class="price${u[k] !== undefined && u[k] !== '' ? ' ov' : ''}" data-cf="${k}" inputmode="decimal" value="${u[k] !== undefined && u[k] !== '' ? esc(u[k]) : (shown ? df2(shown[k], 0).replace(/,/g, '') : '')}" placeholder="-">`;
      return `<tr class="row ${D.sel === 'col:' + x.id ? 'sel' : ''}" data-cl="${esc(x.id)}"><td class="c-name"><b>${esc(x.mark)}</b> <span class="hint">${esc(x.id)}</span>${inp.src ? `<span class="src">${inp.src}</span>` : ''}</td>
        <td class="r" data-l="b×h (ซม.)">${df2(x.Bx, 0)}×${df2(x.By, 0)}</td><td class="r" data-l="L (ม.)">${df2(x.L)}</td>
        <td data-l="กรณี"><select data-cf="case">${[1, 2, 3, 4, 5].map(k => opt(k, inp.case, RcWsd.COL_CASE_TH[k] + (k === inp.auto ? ' *' : ''))).join('')}</select></td>
        <td data-l="P กก.">${cell('P')}</td><td data-l="Mx กก.-ม.">${cell('Mx')}</td><td data-l="My กก.-ม.">${cell('My')}</td>
        <td class="dsg-rb">${o.r ? `${o.d.nX + o.d.nY - 4}-${RcWsd.barName(o.d.dMain, +c.fy)} · ปลอก ${colTieText(o.d)}` + (o.inp.gov ? `<span class="hint">วิกฤต ${esc(o.inp.gov)}</span>` : '') + (o.error ? `<span class="warnline">${esc(o.error)}</span>` : '') : `<span class="hint">${esc(o.need || '')}</span>`}${o.warn ? `<span class="warnline">${esc(o.warn)}</span>` : ''}${dsgSrcLine('col', x, o)}</td>
        <td>${o.r ? (o.ok ? '<span class="pill ok">ผ่าน</span>' : '<span class="pill err">ไม่ผ่าน</span>') : ''}</td></tr>`;
    }).join('')}</table></div>` : '<p class="hint">ไม่มีเสา คสล. ในโมเดล</p>'}
    <p class="hint">* = กรณีที่ระบบเดา (ดัดสองแกนเมื่อมีทั้ง Mx และ My) · กรณีเซได้ใช้สัดส่วนสติฟเนสคาน/เสาจากโมเดล</p>
  </div>`;
}
function colReport(x, o) {
  if (!x || !o || !o.r) return '';
  const r = o.r, C = o.crit, p = o.p, fy = C.fy, pj = S.boq.project || {};
  const row = (a, eq, v, u = '', tag = '') => `<tr><td>${a}</td><td class="eq">${eq}</td><td class="r">${v}</td><td>${u}</td><td>${tag}</td></tr>`;
  const ck = k => (r.checks.find(c => c.code === k) || {}).ok;
  const zoneTh = { 1: 'กรณี I: e < ea (แรงอัดตามแกน)', 2: 'กรณี II: ea ≤ e ≤ eb (แรงอัดเป็นหลัก)', 3: 'กรณี III: e > eb (แรงดึงเป็นหลัก)' }[r.zone] || '-';
  const main = r.checks.find(c => ['pa', 'inter'].includes(c.code)) || {};
  return `<div class="card dsg-rep"><div class="dsg-head"><b>การออกแบบเสาปลอกเดี่ยว คสล. (WSD)</b> · ${esc(dsgPjName(pj))}<br>เสา <b>${esc(x.mark)}</b> (${esc(x.id)}) ${x.level ? 'ชั้น ' + esc(x.level) : ''} · ${esc(String(o.label || '').replace('ไม่เซ', 'มีการป้องกันการเซ (Braced)').replace('เซได้', 'ไม่มีการป้องกันการเซ (Unbraced)'))}${dsgRepSrc(o.inp.src)}${o.inp.gov ? ' · ชุดวิกฤต ' + esc(o.inp.gov) + ` (ผ่าน ${o.d.nSets - o.d.nFail}/${o.d.nSets} ชุด)` : ''}</div>${o.warn ? `<p class="d-ng">${esc(o.warn)}</p>` : ''}
    <h4>1. ข้อมูล</h4><table class="dsg-calc">
      ${row("f'c / fy", C.main.grade, `${df2(C.fcp, 0)} / ${df2(fy, 0)}`, 'ksc')}${row('fs', '0.4 fy', df2(r.fs, 0), 'ksc')}${row('n', 'Es/Ec', df2(C.n, 3), '', okTag(C.nOk))}
      ${row('Bx × By × L', '', `${df2(p.Bx, 0)} × ${df2(p.By, 0)} ซม. × ${df2(p.L)} ม.`, '')}${row('P / Mx / My', '', `${df2(p.P, 0)} / ${df2(p.Mx, 0)} / ${df2(p.My, 0)}`, 'กก., กก.-ม.')}
      ${row('L/B', 'L / ด้านแคบ', df2(r.LB, 1), '', r.slender ? '> 15 เสายาว' : '≤ 15 เสาสั้น')}
    </table>
    <h4>2. กำลังหน้าตัด</h4><table class="dsg-calc">
      ${row('เหล็กยืน', `${r.nbars}-${RcWsd.barName(o.d.dMain, fy)}`, df2(r.Ast, 2), 'ตร.ซม.', `ρ = ${df2(r.rho, 2)}% ${okTag(ck('rho'))}`)}
      ${row('Pa', "0.85·Ag·(0.25f'c + fs·ρg)", df2(r.Pa, 0), 'กก.')}${row('Fa / Fb', "0.34(1+ρg·m)f'c / 0.45f'c", `${df2(r.Fa, 2)} / ${df2(r.Fb, 2)}`, 'ksc')}
      ${row('Ix / Iy', 'b·h³/12 + (2n−1)·Ast·γ²/' + (o.d.nX === o.d.nY ? 6 : 4), `${df2(r.Ix, 0)} / ${df2(r.Iy, 0)}`, 'ซม.⁴')}
      ${row('e = My/P · Mx/P', '', `${df2(r.ex, 2)} · ${df2(r.ey, 2)}`, 'ซม.')}${row(`ea / eb (แกนควบคุม ${r.eAxis === 'y' ? 'My' : 'Mx'})`, '', `${df2(r.eaUse, 2)} / ${df2(r.ebUse, 2)}`, 'ซม.')}
      ${r.slender && r.k ? row(`k (กรณี ${p.case})`, +p.case === 3 ? `0.78 + 0.22·(r′บน + r′ล่าง)/2 · r′ = ${df2(p.rT || 0, 3)} / ${df2(p.rB || 0, 3)}` : +p.case === 4 ? `2(0.78 + 0.22·r′) · r′ = ${df2((+p.rT || 0) > 0 ? +p.rT : +p.rB || 0, 3)}` : 'ปลายหนึ่งยึดแน่น อีกปลายอิสระ', df2(r.k, 3), '') : ''}
      ${r.slender ? row('R (เสายาว)', `klu/r = ${df2(r.klr, 1)} · r = 0.3 × ด้านแคบ`, df2(r.R, 3), '', r.R > 0 ? '' : okTag(false)) : ''}
      ${row(zoneTh, r.zone === 1 ? 'Pa ≥ P/R' : r.zone === 2 ? 'fa/Fa + fbx/Fb + fby/Fb' : 'Mx/Mox + My/Moy', r.zone === 1 ? `${df2(r.Pa, 0)} ≥ ${df2(r.Pd, 0)}` : df2(r.ratio, 3), r.zone === 1 ? 'กก.' : '≤ 1.00', okTag(main.ok))}
    </table>
    ${colPMBlock(x, o)}
    <h4>3. เหล็กปลอก ${hb('cTie')}</h4><table class="dsg-calc">
      ${row('ระยะที่ยอมให้', 'min(16·Dยืน, 48·Dปลอก, ด้านแคบ)', df2(r.sTie, 1), 'ซม.', `ใช้ ${colTieText(o.d)}${r.checks.some(c => c.code === 'tie') ? ' ' + okTag(ck('tie')) : ''}`)}
      ${r.gapX !== undefined ? row('ช่องว่างเหล็กยืน', '≥ max(1.5D, 4 ซม.)', df2(Math.min(r.gapX, r.gapY), 1), 'ซม.', okTag(ck('gap'))) : ''}
      ${o.d.ties ? row('การยึดด้านข้าง', 'มุม + เว้นเส้นอยู่ที่มุมปลอก · ช่องว่างถึงเส้นที่ยึด ≤ 15 ซม.', df2(o.d.ties.worst, 1), 'ซม.', `${o.d.ties.nTie} วง${o.d.ties.alt ? ' · มีเหล็กไม่ถูกยึดติดกัน 2 เส้น' : ''} ${okTag(o.d.ties.ok)}`) : ''}
    </table>
    <div class="rc-figbox">${colFig(x, o)}</div>
    <h4>สรุป ${okTag(o.ok)}</h4><p class="dsg-sum">เหล็กยืน ${r.nbars}-${RcWsd.barName(o.d.dMain, fy)} · ปลอก ${colTieText(o.d)} ม.</p>${o.error ? `<p class="d-ng">${esc(o.error)}</p>` : ''}</div>`;
}
/**
 * แผนภูมิ P–M แกน x และ y (M6 ก้อน 7a-3 · 29 พ.ย. 2569) — เส้นจาก RcWsd.columnPM · จุดแรง = P/R, M/R ที่ใช้ตรวจจริง
 * โหมดจากโมเดล: ทุกชุดตัวคูณน้ำหนักบรรทุกที่เป็นแรงอัด ตรวจซ้ำด้วยเหล็กชุดเดียวกัน (ดาว = ชุดวิกฤต)
 */
function colPMBlock(x, o) {
  if (typeof RcFig === 'undefined' || !RcFig.colPM || !o || !o.r || !o.d || !o.p) return '';
  const r = o.r, d = o.d, bars = { dMain: d.dMain, nX: d.nX, nY: d.nY, dTie: d.dTie };
  const strong = q => q.checks.filter(k => ['pa', 'inter', 'zone', 'slender'].includes(k.code)).every(k => k.ok);
  let pts;
  try {
    const sets = o.inp && o.inp.multi && o.inp.sets ? o.inp.sets.filter(s => +s.P > 0) : null;
    pts = sets && sets.length ? sets.map(s => {
      const q = RcWsd.columnCheck(Object.assign({}, o.p, bars, { P: +s.P, Mx: +s.Mx || 0, My: +s.My || 0 }), o.crit);
      return { P: q.Pd, Mx: q.Mxd, My: q.Myd, ok: strong(q), gov: s.tag === o.inp.gov, tag: s.tag };
    }) : [{ P: r.Pd, Mx: r.Mxd, My: r.Myd, ok: strong(r), gov: false, tag: '' }];
  } catch (e) { return ''; }
  const fig = ax => RcFig.colPM({ axis: ax, pm: RcWsd.columnPM(r, ax), mark: x && x.mark, pts: pts.map(q => ({ P: q.P, M: ax === 'x' ? q.Mx : q.My, ok: q.ok, gov: q.gov, tag: q.tag })) });
  const bi = pts.some(q => Math.abs(q.Mx) > 1e-6 && Math.abs(q.My) > 1e-6);
  const notes = [`หน่วย: P ตัน · M ตัน-ม. · กรณี I แรงอัดไม่เกิน Pa · กรณี II fa/Fa + fb/Fb ≤ 1 ถึงจุดสมดุล · กรณี III M ≤ Mo`];
  if (r.slender) notes.push(`เสายาว: แสดงจุดแรงที่ P/R และ M/R (ชุดวิกฤต R = ${df2(r.R, 3)})`);
  if (bi) notes.push(`เสารับโมเมนต์ดัดสองแกน: ตรวจด้วยสมการรวม${r.zone === 3 ? ' Mx/Mox + My/Moy' : r.zone === 2 ? ' fa/Fa + fbx/Fb + fby/Fb' : ''} แผนภูมิแสดงผลทีละแกน (ชุดวิกฤต ${r.zone === 1 ? `P/R = ${df2(r.Pd, 0)} ≤ Pa ${df2(r.Pa, 0)} กก.` : `อัตราส่วน = ${df2(r.ratio, 3)}`})`);
  if (pts.length > 1) notes.push(`ตรวจ ${pts.length} ชุดตัวคูณน้ำหนักบรรทุก${pts.some(q => !q.ok) ? ` ไม่ผ่าน ${pts.filter(q => !q.ok).length} ชุด` : ' ผ่านทุกชุด'}`);
  return `<h4>แผนภูมิ P–M (Interaction diagram) ${hb('cPM')}</h4><div class="rc-figbox">${fig('x')}${fig('y')}</div>${notes.map(t => `<p class="dsg-pmnote">${esc(t)}</p>`).join('')}`;
}
/** ปุ่มคำอธิบาย ⓘ (boq/help.js) — ไม่มี help.js (เช่นทดสอบใน node) = ไม่แสดงปุ่ม */
const hb = k => (typeof Help !== 'undefined' ? Help.hb(k) : '');
/** ชื่อเหล็กปลอก: 6, 9 มม. = RB (SR24) · 10, 12 = DB */
const tieName = d => (+d <= 9 ? 'RB' : 'DB') + (+d);
/** เหล็กรัดรอบฐานแผ่ (ชีต spread footings ช่อง "เหล็กรัดรอบ" ตั้งต้น RB 9 · Earth 29 พ.ย. 2569 เลือกจำนวนวงได้)
 *  วงอยู่มุมบนด้านในขอที่งอขึ้น · BOQ ยาวต่อวง 2(Bx+By) − 8·หุ้ม (takeoff rings) · rb.rn/rb.rd = รายฐาน (อย่างง่าย) */
const FT_RING_N = [0, 1, 2, 3], FT_RING_D = [6, 9, 10, 12];
/** เหล็กขั้นบันได (ชีต Stair1 · Earth 29 พ.ย. 2569): ดัดตามลูกตั้ง/ลูกนอน RB9 @0.20 + มุมจมูก RB9 1 เส้นต่อขั้น — ตามรายละเอียด ไม่ได้คำนวณ
 *  rb.sd/ss/nd = รายบันได (อย่างง่าย) · 0 = ไม่มี */
const ST_STEP_D = [0, 6, 9, 12];
function stStep(c, rb) {
  const has = (o, k) => o && o[k] !== undefined && o[k] !== '' && o[k] !== null, v = (k, ck, d) => has(rb, k) ? +rb[k] : has(c, ck) ? +c[ck] : d;
  return { d: v('sd', 'stStepD', 9), s: v('ss', 'stStepS', 0.2) || 0.2, nd: v('nd', 'stNoseD', 9) };
}
/** เหล็กรัดรอบฐานเข็ม 2–9 ต้น (7e · ชีต 2–9 pile ช่อง "เหล็กรัดรอบ" · Earth 29 พ.ย. 2569 ตั้งต้น 1 วง RB9) — ฐาน 1 ต้นใช้ปลอกรอบตามชีต 1 Pile */
function pcRing(c) {
  const has = k => c && c[k] !== undefined && c[k] !== '' && c[k] !== null;
  return { n: has('pcRingN') ? +c.pcRingN : 1, d: has('pcRingD') ? +c.pcRingD : 9 };
}
/** ยาวต่อวงเหล็กรัดรอบฐานเข็ม (ม.): สี่เหลี่ยม 2(Bx + By) − 8·หุ้ม · สามเหลี่ยมตัดมุม 3(ด้าน − ตัดมุม) − 4√3·หุ้ม (= RcFig.pcRingLen) */
/** วงรัดรอบที่ใช้กับผลออกแบบ o: หน้าอย่างง่ายเก็บรายฐาน (o.ring) · โหมดโมเดลใช้เกณฑ์ออกแบบ */
function pcRingOf(o) { return o && o.ring ? o.ring : pcRing(dsg().crit); }
function pcRingLen(r, cov) { const c = +cov / 100; return r.n === 3 ? 3 * (r.side - r.clip) - 4 * Math.sqrt(3) * c : 2 * (r.Bx + r.By) - 8 * c; }
function ftRing(c, rb) {
  const has = (o, k) => o && o[k] !== undefined && o[k] !== '' && o[k] !== null;
  return { n: has(rb, 'rn') ? +rb.rn : has(c, 'ftRingN') ? +c.ftRingN : 1, d: has(rb, 'rd') ? +rb.rd : has(c, 'ftRingD') ? +c.ftRingD : 9 };
}
/** ข้อความปลอกเสา: RB6 @0.15 (2 วง) */
const colTieText = d => `${tieName(d.dTie)} @${d.sTie}${+d.nTie > 1 ? ` (${d.nTie} วง)` : ''}`;
/** รูปหน้าตัดเสา (boq/rcfig.js) จากผลออกแบบ/ตรวจ */
function colFig(x, o) {
  if (typeof RcFig === 'undefined' || !o || !o.d || !o.p) return '';
  const p = o.p, d = o.d, fy = o.crit.fy;
  const ties = d.ties || RcWsd.tieLayout({ Bx: p.Bx, By: p.By, cov: p.cov, dMain: d.dMain, dTie: d.dTie, nX: d.nX, nY: d.nY, nTie: d.nTie || 1 });
  return RcFig.column({ Bx: p.Bx, By: p.By, cov: p.cov, dMain: d.dMain, dTie: d.dTie, ties, mark: x && x.mark, main: `${d.nX + d.nY - 4}-${RcWsd.barName(d.dMain, fy).replace(' ', '')}`, tie: 'ปลอก ' + colTieText(d) });
}

// ------------------------------------------------------------------ ฐานแผ่ (ชีต spread footings)
/** ระยะเรียงเหล็กเป็นเมตร ไม่เกินทศนิยม 3 ตำแหน่ง */
const dsgSp = v => (Number.isFinite(+v) ? String(+(+v).toFixed(3)) : v);
function dsgFootList() {
  const m = S.model; if (!m) return [];
  const N = Object.fromEntries((m.nodes || []).map(n => [n.id, n])), sec = Object.fromEntries((m.sections || []).map(s => [s.id, s]));
  const GL = ((m.levels || []).find(l => l.name === 'GL') || { z: 0 }).z, res = dsgRes();   // แรงลม 70% สำหรับฐานราก: FootSize.react
  const cols = (m.members || []).filter(x => x.type === 'column');
  const useC = new Set(dsgRes().cases_used || (m.combos || []).map(c => c.id));
  return (m.supports || []).filter(f => f.kind === 'spread' || f.kind === 'pile_cap').map(f => {
    const n = N[f.node] || {}, col = cols.find(c => [c.i, c.j].some(id => N[id] && Math.abs(N[id].x - n.x) < 1e-3 && Math.abs(N[id].y - n.y) < 1e-3));
    const cs = col && sec[col.section] && sec[col.section].kind === 'rc_rect' ? sec[col.section] : null;
    let sap = null, sets = null, uplift = null; const rr = FootSize.react(m, res, f.node).R;
    // โมเมนต์ที่ท้องฐาน = โมเมนต์ที่หลังฐาน + แรงราบ × ความหนา (ตรงกับ lib/footsize.js) · ฐานเข็มที่ไม่มีโมเมนต์ที่โคนเสา ไม่บวก
    const flat = f.kind === 'pile_cap' && rr && Object.entries(rr).every(([cb, v]) => !useC.has(cb) || (Math.abs(+v[3] || 0) < 1 && Math.abs(+v[4] || 0) < 1));
    const atBase = (q, v) => { if (!flat) { q.Mx += Math.abs(+v[1] || 0) * (+f.h || 0); q.My += Math.abs(+v[0] || 0) * (+f.h || 0); } return q; };
    if (rr) {   // M4b: ทุกชุดตัวคูณน้ำหนักบรรทุก (ไม่รวม load case เดี่ยว) · F3 ลบ = แรงยก
      sets = [];
      for (const [cb, v] of Object.entries(rr)) {
        if (!useC.has(cb)) continue;
        const s1 = atBase({ P: +v[2] || 0, Mx: Math.abs(+v[3] || 0), My: Math.abs(+v[4] || 0), tag: cb }, v);
        if (s1.P > 0) sets.push(s1); else if (s1.P < 0 && (!uplift || -s1.P > uplift.T)) uplift = { T: -s1.P, tag: cb };
      }
      if (!sets.length && !uplift) sets = null;
    }
    if (rr) { const best = Object.entries(rr).sort((a, b) => (+b[1][2] || 0) - (+a[1][2] || 0))[0]; if (best) sap = atBase({ P: Math.abs(+best[1][2] || 0), Mx: Math.abs(+best[1][3] || 0), My: Math.abs(+best[1][4] || 0), combo: best[0] }, best[1]); }
    const mt = (m.materials || []).find(y => y.id === f.material && y.kind === 'concrete') || (m.materials || []).find(y => y.kind === 'concrete') || {};
    return { id: f.id, mark: f.mark || '', kind: f.kind, Bx: +f.b, By: +f.d, t: +f.h, Df: GL - f.bottom, bx: cs ? cs.b : 0.2, by: cs ? cs.h : 0.2, sap, sets, uplift, fcp: RcWsd.fcCyl(mt), piles: f.piles || null, col: cs ? col.id : null };
  });
}
function dsgFootInput(x) {
  const u = dsg().foots[x.id] || {}, has = k => u[k] !== undefined && u[k] !== '', sp = x.sap || {};
  const pick = k => has(k) ? +u[k] : (sp[k] !== undefined ? sp[k] : null);
  const own = ['P', 'Mx', 'My'].some(has), multi = !own && !!(x.sets && x.sets.length);
  return { f: { P: pick('P'), Mx: pick('Mx') || 0, My: pick('My') || 0 }, multi, sets: multi ? x.sets : null, src: own ? 'กรอกเอง' : multi ? `${dsgSrc()} ${x.sets.length} ชุด` : x.sap ? dsgSrc() : '' };
}
/** ข้อความแรงลมที่ใช้กับฐานราก (ว่าง = ไม่มีลม) */
function dsgFootWind() { const k = S.model ? FootSize.windK(S.model, dsgRes()) : 0; return !k ? '' : k < 1 ? 'แรงลม 70% ตาม มยผ.1311-50 รูป ข.1 ข้อ 5' : 'แรงลมเต็มค่า'; }
/** แรงถอนของฐานแผ่: 0.6 × (น้ำหนักฐาน + ดินบนฐาน) ต้องไม่น้อยกว่าแรงถอน → { T, tag, W, ok } · null = ไม่มีแรงถอน */
function dsgFootUp(x) {
  if (!x.uplift || x.kind === 'pile_cap' || !(x.Bx * x.By * x.t > 0)) return null;
  const W = x.Bx * x.By * (x.t * 2400 + Math.max(0, x.Df - x.t) * +dsg().crit.gamma); return { T: x.uplift.T, tag: x.uplift.tag, W, ok: 0.6 * W >= x.uplift.T };
}
/** ใส่ผลตรวจแรงถอนลงผลฐานแผ่ */
function dsgFootUpAdd(x, o) {
  const u = o && o.r && !(o.inp && o.inp.src === 'กรอกเอง') ? dsgFootUp(x) : null; if (!u) return o;
  o.up = u; if (!u.ok) { o.ok = false; o.error = [o.error, `แรงถอน ${df2(u.T, 0)} กก. (${u.tag}) มากกว่า 0.6 × น้ำหนักฐานและดิน = ${df2(0.6 * u.W, 0)} กก.`].filter(Boolean).join(' · '); }
  return o;
}
function dsgFootRun(x) { return dsgFootUpAdd(x, dsgFootRun0(x)); }
function dsgFootRun0(x) {
  const c = dsg().crit, inp = dsgFootInput(x);
  const uw = '';
  if (!(+c.qa > 0)) return { need: 'ใส่ qa ในเกณฑ์ออกแบบ', inp, warn: uw };
  if (inp.multi) {
    const crit = RcWsd.criteria({ fcp: x.fcp, F: +c.F, mode: +c.mode, fy: +c.fy, fyv: +c.fyv });
    const base = { cov: +c.ftCov, t: x.t, Bx: x.Bx, By: x.By, Df: x.Df, qa: +c.qa, gamma: +c.gamma, pier: 1, bx: x.bx, by: x.by };
    const dias = (c.ftDias || []).map(Number), d = RcWsd.footingDesignMulti(base, inp.sets, crit, { dias });
    let sug = '';
    if (!d.ok && /ฐานเล็ก|ฐานบาง/.test(d.error || '')) { const z = RcWsd.footingDesignMulti(base, inp.sets, crit, { dias, resize: true }); if (z.ok) sug = `แนะนำขนาด ${df2(z.p.Bx)}×${df2(z.p.By)}×${df2(z.p.t)} ม. (แก้ในโมเดล)`; }
    inp.f = { P: d.gov.P, Mx: d.gov.Mx, My: d.gov.My }; inp.gov = d.gov.tag;
    return { r: d.r, ok: d.ok, error: d.error || '', sug, warn: uw, d, crit, inp, p: d.p, label: 'ฐานแผ่', ring: ftRing(c),
      rebar: { bars_x: [d.r.nL, d.p.dLong], bars_y: [d.r.nS, d.p.dShort] } };
  }
  if (!(inp.f.P > 0)) return { need: 'ใส่แรง P', inp, warn: uw };
  const crit = RcWsd.criteria({ fcp: x.fcp, F: +c.F, mode: +c.mode, fy: +c.fy, fyv: +c.fyv });
  const p = { cov: +c.ftCov, t: x.t, Bx: x.Bx, By: x.By, Df: x.Df, P: inp.f.P, Mx: inp.f.Mx, My: inp.f.My, qa: +c.qa, gamma: +c.gamma, pier: 1, bx: x.bx, by: x.by };
  const d = RcWsd.footingDesign(p, crit, { dias: (c.ftDias || []).map(Number) });
  let sug = '';
  if (!d.ok && /ฐานเล็ก|ฐานบาง/.test(d.error || '')) { const z = RcWsd.footingDesign(p, crit, { dias: (c.ftDias || []).map(Number), resize: true }); if (z.ok) sug = `แนะนำขนาด ${df2(z.p.Bx)}×${df2(z.p.By)}×${df2(z.p.t)} ม. (แก้ในโมเดล)`; }
  return { r: d.r, ok: d.ok, error: d.error || '', sug, d, crit, inp, p: d.p, label: 'ฐานแผ่', ring: ftRing(c),
    rebar: { bars_x: [d.r.nL, d.p.dLong], bars_y: [d.r.nS, d.p.dShort] } };
}
function footCard(foots) {
  const D = dsg(), c = D.crit;
  const dn = foots.filter(x => S.dsgFoot[x.id] && S.dsgFoot[x.id].r), pass = dn.filter(x => S.dsgFoot[x.id].ok).length;
  return `<div class="card"><h2>ฐานรากแผ่ <span class="hint">${dn.length}/${foots.length} ฐานออกแบบได้ · ผ่าน ${pass}</span></h2>
    <p class="hint">${+c.qa > 0 ? `qa ${df2(c.qa, 0)} กก./ตร.ม.` : '<b class="d-ng">ยังไม่ได้ใส่ qa</b> (เกณฑ์ออกแบบด้านบน)'} · แรงจาก${dsgSrc() === 'SAP' ? ' SAP' : DSG_WEB} ตรวจทุกชุดตัวคูณน้ำหนักบรรทุกที่จุดรองรับ แสดงชุดวิกฤต${dsgFootWind() ? ' · ' + dsgFootWind() : ''} · โมเมนต์คิดที่ท้องฐาน (รวมแรงราบ × ความหนาฐาน) · ชุดที่เป็นแรงถอนตรวจกับ 0.6 × น้ำหนักฐานและดิน · กรอกเอง = ใช้ค่าที่กรอกชุดเดียว · น้ำหนักฐานและดินถมคิดให้ในแรงดันดิน · ขนาดฐานใช้ตามโมเดล ถ้าไม่ผ่านระบบแนะนำขนาดใหม่</p>
    ${foots.length ? `<div class="table-wrap"><table class="boq dsg-tab"><tr><th>ฐาน</th><th>B×L×t (ม.)</th><th>Df (ม.)</th><th>ตอม่อ (ม.)</th><th>P กก.</th><th>Mx กก.-ม.</th><th>My กก.-ม.</th><th>เหล็กเสริม</th><th></th></tr>
    ${foots.map(x => {
      const o = S.dsgFoot[x.id], u = D.foots[x.id] || {}, inp = dsgFootInput(x);
      const shown = o && o.inp && o.inp.multi && o.d ? o.inp.f : x.sap;
      const cell = k => `<input class="price${u[k] !== undefined && u[k] !== '' ? ' ov' : ''}" data-ff="${k}" inputmode="decimal" value="${u[k] !== undefined && u[k] !== '' ? esc(u[k]) : (shown ? df2(shown[k], 0).replace(/,/g, '') : '')}" placeholder="-">`;
      const partnerOf = Object.keys(S.dsgStrap || {}).find(k => ((D.foots || {})[k] || {}).strap === x.id);
      const strapSel = partnerOf ? `<span class="src">ฐานในของ strap ${esc(partnerOf)}</span>` : `<div class="dsg-cant">ชิดเขต ยึดกับ <select data-ff="strap">${['<option value="">—</option>'].concat(foots.filter(y => y.id !== x.id).map(y => `<option value="${esc(y.id)}" ${u.strap === y.id ? 'selected' : ''}>${esc(y.mark || '')} ${esc(y.id)}</option>`)).join('')}</select></div>`;
      return `<tr class="row ${D.sel === 'ft:' + x.id ? 'sel' : ''}" data-ft="${esc(x.id)}"><td class="c-name"><b>${esc(x.mark)}</b> <span class="hint">${esc(x.id)}</span>${inp && inp.src ? `<span class="src">${inp.src}</span>` : ''}${strapSel}</td>
        <td class="r" data-l="B×L×t (ม.)">${df2(x.Bx)}×${df2(x.By)}×${df2(x.t)}</td><td class="r" data-l="Df (ม.)">${df2(x.Df)}</td><td class="r" data-l="ตอม่อ (ม.)">${df2(x.bx)}×${df2(x.by)}</td>
        <td data-l="P กก.">${cell('P')}</td><td data-l="Mx กก.-ม.">${cell('Mx')}</td><td data-l="My กก.-ม.">${cell('My')}</td>
        <td class="dsg-rb">${o.r ? (o.text ? esc(o.text) : `แนว x ${o.r.nL}-${RcWsd.barName(o.d.p.dLong, +c.fy)} @${dsgSp(o.d.p.sLong)} · แนว y ${o.r.nS}-${RcWsd.barName(o.d.p.dShort, +c.fy)} @${dsgSp(o.d.p.sShort)}`) + (o.inp && o.inp.gov ? `<span class="hint">วิกฤต ${esc(o.inp.gov)}</span>` : '') + (o.error ? `<span class="warnline">${esc(o.error)}${o.sug ? ' · ' + esc(o.sug) : ''}</span>` : '') : `<span class="hint">${esc(o.need || '')}</span>`}${o.warn ? `<span class="warnline">${esc(o.warn)}</span>` : ''}${dsgSrcLine('foot', x, o)}${dsgDowelLine(x)}</td>
        <td>${o.r ? (o.ok ? '<span class="pill ok">ผ่าน</span>' : '<span class="pill err">ไม่ผ่าน</span>') : ''}</td></tr>`;
    }).join('')}</table></div>` : '<p class="hint">ไม่มีฐานรากแผ่ในโมเดล</p>'}
  </div>`;
}
function footReport(x, o) {
  if (!x || !o || !o.r) return '';
  if (o.strap) return strapReport(o.strap);
  const r = o.r, C = o.crit, p = o.p, fy = C.fy, pj = S.boq.project || {}, bn = d => RcWsd.barName(d, fy);
  const row = (a, eq, v, u = '', tag = '') => `<tr><td>${a}</td><td class="eq">${eq}</td><td class="r">${v}</td><td>${u}</td><td>${tag}</td></tr>`;
  const ck = k => (r.checks.find(c => c.code === k) || {}).ok;
  return `<div class="card dsg-rep"><div class="dsg-head"><b>การออกแบบฐานรากแผ่ (WSD)</b> · ${esc(dsgPjName(pj))}<br>ฐาน <b>${esc(x.mark)}</b> (${esc(x.id)})${dsgRepSrc(o.inp.src)}${o.inp.gov ? ' · ชุดวิกฤต ' + esc(o.inp.gov) : x.sap && o.inp.src === dsgSrc() ? ' ชุด ' + esc(x.sap.combo) : ''}</div>${o.warn ? `<p class="d-ng">${esc(o.warn)}</p>` : ''}
    <h4>1. ข้อมูล</h4><table class="dsg-calc">
      ${row("f'c / fc / fs", C.main.grade, `${df2(C.fcp, 0)} / ${df2(C.fc, 2)} / ${df2(C.main.fs, 0)}`, 'ksc')}${row('R, j', '', `${df2(C.main.R, 3)} · ${df2(C.main.j, 4)}`, '')}
      ${row('Bx × By × t', '', `${df2(p.Bx)} × ${df2(p.By)} × ${df2(p.t)}`, 'ม.')}${row('Df / ตอม่อ', '', `${df2(p.Df)} / ${df2(p.bx)}×${df2(p.by)}`, 'ม.')}
      ${row('P / Mx / My', o.inp && o.inp.src && o.inp.src !== 'กรอกเอง' ? 'ที่ท้องฐาน · M = M หลังฐาน + H × t' + (dsgFootWind() ? ' · ' + dsgFootWind() : '') : '', `${df2(p.P, 0)} / ${df2(p.Mx, 0)} / ${df2(p.My, 0)}`, 'กก., กก.-ม.')}${row('qa / γ', '', `${df2(p.qa, 0)} / ${df2(p.gamma, 0)}`, 'กก./ตร.ม., กก./ลบ.ม.')}
    </table>
    <h4>2. แรงดันดิน (รวมน้ำหนักฐานและดินถม)</h4><table class="dsg-calc">
      ${row('q max/min แกน y-y', '(P + Wฐาน + Wดิน)/A ± 6Mx/(Bx·By²)', `${df2(r.qmaxY, 0)} / ${df2(r.qminY, 0)}`, 'กก./ตร.ม.', okTag(ck('qy') && ck('qy0')))}
      ${row('q max/min แกน x-x', '(P + Wฐาน + Wดิน)/A ± 6My/(By·Bx²)', `${df2(r.qmaxX, 0)} / ${df2(r.qminX, 0)}`, 'กก./ตร.ม.', okTag(ck('qx') && ck('qx0')))}
      ${o.up ? row('แรงถอน (Uplift)', `${esc(o.up.tag)} · ≤ 0.6 × (Wฐาน + Wดิน) = ${df2(0.6 * o.up.W, 0)}`, df2(o.up.T, 0), 'กก.', okTag(o.up.ok)) : ''}
    </table>
    <h4>3. โมเมนต์และแรงเฉือน (แรงดันสุทธิ)</h4><table class="dsg-calc">
      ${row('d แนว x / y', 't − หุ้ม − ½D · t − หุ้ม − D − ½D', `${df2(r.dL)} / ${df2(r.dS)}`, 'ซม.')}
      ${row('M ที่หน้าตอม่อ', 'แนว x / แนว y', `${df2(r.MyY, 0)} / ${df2(r.MxX, 0)}`, 'กก.-ม.')}
      ${row('d ต้องการ', '√(M/(R·b))', `${df2(r.dreqY, 2)} / ${df2(r.dreqX, 2)}`, 'ซม.', okTag(ck('d')))}
      ${row('เฉือนแบบคาน (ที่ d)', "v ≤ 0.29√f'c = " + df2(r.vc, 2), `${df2(r.vb2, 2)} / ${df2(r.vb1, 2)}`, 'ksc', okTag(ck('vb')))}
      ${row('เฉือนทะลุ (ที่ d/2)', `bo = ${df2(r.bo, 1)} ซม. · v ≤ 0.53√f'c = ${df2(r.vp, 2)}`, `${df2(r.vp1, 2)} / ${df2(r.vp2, 2)}`, 'ksc', okTag(ck('vp')))}
    </table>
    <h4>4. เหล็กเสริม ${hb('fRebar')}</h4><table class="dsg-calc">
      ${row('แนว x (ล่าง)', `As = M/(fs·j·d) · As min = 14/fy·b·d`, `${df2(r.AsL, 2)} · ${df2(r.AsminL, 2)}`, 'ตร.ซม.', `${r.nL}-${bn(p.dLong)} @${dsgSp(p.sLong)} = ${df2(r.AL, 2)} ${okTag(ck('asL'))}`)}
      ${row('แนว y', `As · As min`, `${df2(r.AsS, 2)} · ${df2(r.AsminS, 2)}`, 'ตร.ซม.', `${r.nS}-${bn(p.dShort)} @${dsgSp(p.sShort)} = ${df2(r.AS, 2)} ${okTag(ck('asS'))}`)}
      ${row('ยึดหน่วง แนว x / y', 'Σo ต้องการ = V/(u·j·d)', `${df2(r.perReqL, 1)} / ${df2(r.perReqS, 1)}`, 'ซม.', okTag(ck('bondL') && ck('bondS')))}
      ${row('ระยะฝัง แนว x / y', 'D·fs/(4u) ≤ ระยะที่มี', `${df2(r.ldL, 1)} / ${df2(r.ldS, 1)}`, 'ซม.', okTag(ck('ldL') && ck('ldS')))}
      ${row('แบกทานใต้ตอม่อ', "P/(bx·by) ≤ " + df2(r.fnbA, 0), df2(r.fnb, 2), 'ksc', okTag(ck('bear')))}
      ${r.sMax !== undefined ? row('ระยะเรียงเหล็ก', `≤ min(3t, 45) = ${df2(r.sMax, 1)} ${hb('fSpace')}`, `${df2(+p.sLong * 100, 1)} / ${df2(+p.sShort * 100, 1)}`, 'ซม.', okTag(ck('smax'))) + row('ช่องว่างผิวเหล็ก s − db', '≥ max(db, 3 ซม.)', `${df2(r.gapL, 1)} / ${df2(r.gapS, 1)}`, 'ซม.', okTag(ck('sgap'))) : ''}
      ${o.ring && o.ring.n > 0 ? row(`เหล็กรัดรอบ ${hb('fRing')}`, 'มุมบนด้านในขอ · ยาวต่อวง 2(Bx+By) − 8·หุ้ม', df2(2 * (+p.Bx + +p.By) - 8 * +p.cov / 100, 2), 'ม.', `${o.ring.n} วง ${tieName(o.ring.d)}`) : ''}
      ${r.perD !== undefined ? row('เหล็กเดือยตอม่อ', `${p.nDowel}-${bn(p.dDowel)} · Σo ≥ ${df2(r.perReqD, 1)}`, df2(r.perD, 1), 'ซม.', okTag(ck('dowel'))) : ''}
    </table>
    <div class="rc-figbox">${footFigs(x, o)}</div>
    <h4>สรุป ${okTag(o.ok)}</h4><p class="dsg-sum">แนว x ${r.nL}-${bn(p.dLong)} @${dsgSp(p.sLong)} ม. · แนว y ${r.nS}-${bn(p.dShort)} @${dsgSp(p.sShort)} ม.${o.ring && o.ring.n > 0 ? ` · รัดรอบ ${o.ring.n} วง ${tieName(o.ring.d)}` : ''}</p>${o.error ? `<p class="d-ng">${esc(o.error)}${o.sug ? ' · ' + esc(o.sug) : ''}</p>` : ''}</div>`;
}

/** รูปฐานแผ่ (M6 ก้อน 7c): แปลน + รูปตัด ก-ก (แนว x) ข-ข (แนว y) จากเหล็กที่ใช้ · ชั้นรองใต้ฐานจาก o.lay (อย่างง่าย) หรือค่าตั้งต้น BOQ 5 ซม. */
function footFigs(x, o) {
  if (typeof RcFig === 'undefined' || !RcFig.footPlan || !o || !o.r || !o.p) return '';
  const p = o.p, r = o.r, lay = o.lay || { sand: 0.05, lean: 0.05 };
  const c = { Bx: p.Bx, By: p.By, bx: r.bx, by: r.by, t: p.t, Df: p.Df, cov: p.cov, dL: p.dLong, sL: p.sLong, dS: p.dShort, sS: p.sShort, nL: r.nL, nS: r.nS,
    dD: p.dDowel, nD: p.nDowel, sand: lay.sand, lean: lay.lean, fy: o.crit.fy, mark: x && x.mark, rn: o.ring ? o.ring.n : 0, rd: o.ring ? o.ring.d : 9 };
  return RcFig.footPlan(c) + RcFig.footSec(Object.assign({ dir: 'x' }, c)) + RcFig.footSec(Object.assign({ dir: 'y' }, c));
}
/** รูปพื้น (boq/rcfig.js · ก้อน 7d): แปลน + รูปตัดตามเหล็กหลัก/ช่วงสั้น (ก-ก) + อีกแนว (ข-ข) · ขอบต่อเนื่อง: โมเดล = พื้นข้างเคียงจริง · อย่างง่าย = จากประเภทพื้น */
function slabFigs(sl, o) {
  if (typeof RcFig === 'undefined' || !RcFig.slabPlan || !sl || !o || !o.r || !o.d || o.kind === 'ground' || (o.mesh && o.mesh.ok)) return '';
  const p = o.p, d = o.d, fy = o.crit.fy, kind = o.kind, cant = kind === 'cant', shortX = sl.shortX !== false;
  const type = cant ? 'cant' : (o.inp && o.inp.type) || 'two:1';
  const cont = sl.cont && !sl.manual && !cant ? sl.cont : RcFig.slabEdges(type, shortX);
  const S0 = +sl.S, L0 = +sl.L, Lx = sl.Lx || (shortX ? S0 : L0), Ly = sl.Ly || (shortX ? L0 : S0);
  const k = o.topK || 0.25, style = cant ? '' : o.style || '', base = { t: p.t, cov: p.cov, k, style, fy };
  const [cA, cB, oA, oB] = shortX ? [cont.x0, cont.x1, cont.y0, cont.y1] : [cont.y0, cont.y1, cont.x0, cont.x1];
  const nA = kind === 'two' ? 'ช่วงสั้น' : 'เหล็กหลัก', nB = kind === 'two' ? 'ช่วงยาว' : 'เหล็กกันร้าว';
  // เหล็กบนแยก: ความยาวจริงจากโมเดล · หน้าอย่างง่ายไม่รู้กว้างคาน → วาดสัดส่วนด้วยคาน 0.20 และบอกแค่ Ln/3 Ln/4
  const TP = (ax, L, cc) => { if (style !== 'top') return null; const t = o.top && o.top[ax], b = [0.2, 0.2], T = t || slabTopLen(L, b, cc); return { len: T.len, lab: T.n.map((n, i) => `Ln/${n}` + (t ? ` = ${df2(T.face[i])}` : '')), short: T.n.map((n, i) => t ? df2(T.face[i]) : `Ln/${n}`), ln: t ? `Ln = ${df2(T.ln)}` : 'Ln' }; };
  const tx = kind === 'two' || shortX ? TP('x', Lx, [cont.x0, cont.x1]) : null, ty = kind === 'two' || !shortX ? TP('y', Ly, [cont.y0, cont.y1]) : null;
  const plan = RcFig.slabPlan({ tx, ty, Lx: cant && shortX ? +p.L : Lx, Ly: cant && !shortX ? +p.L : Ly, kind, shortX, cont, style, k, dA: d.dm, sA: d.sA, dB: d.dt, sB: d.sB, fy, mark: sl.mark });
  const secA = RcFig.slabSec(Object.assign({}, base, { top: shortX ? tx : ty, span: cant ? +p.L : S0, contA: cA, contB: cB, role: cant ? 'cant' : 'main', d: d.dm, s: d.sA, dDot: d.dt, sDot: d.sB, low: true, name: nA, dotName: nB,
    title: `รูปตัด ก-ก (ตาม${nA}) ${sl.mark || ''}` }));
  const secB = RcFig.slabSec(Object.assign({}, base, { top: shortX ? ty : tx, span: L0, contA: oA, contB: oB, role: kind === 'two' ? 'main' : 'temp', d: d.dt, s: d.sB, dDot: d.dm, sDot: d.sA, low: false, name: nB, dotName: nA,
    title: `รูปตัด ข-ข (ตาม${nB}) ${sl.mark || ''}` }));
  return `<div class="rc-figbox">${plan}${secA}${secB}</div>`;
}
/** รูปบันได: รูปตัดตามยาว + รูปตัดขวาง (ช่วงปลาย) */
function stairFigs(x, o) {
  if (typeof RcFig === 'undefined' || !RcFig.stairSec || !x || !o || !o.r || !o.d) return '';
  const p = o.p, d = o.d, u = (!x.manual && x.id && typeof dsg === 'function' && S.model ? (dsg().stairs || {})[x.id] : null) || {};
  const land = +u.lA > 0 && +u.lt > 0 ? +u.lA : 0;
  const c = { L: p.L, b: p.b, h: p.h, t: p.t, cov: p.cov, d: d.dm, s: d.sA, dT: d.dt, sT: d.sB, k: o.topK || 0.25, land, lt: +u.lt || 0, fy: o.crit.fy, mark: x.mark, Wd: +x.width || 0,
    sd: o.step ? o.step.d : 0, ss: o.step ? o.step.s : 0, nd: o.step ? o.step.nd : 0 };
  return `<div class="rc-figbox">${RcFig.stairSec(c)}${RcFig.stairCross(c)}</div>`;
}
// ------------------------------------------------------------------ จัดกลุ่มชนิด (M4b · Earth 28 พ.ย. 2569)
// ออกแบบรายชิ้นจากแรงของตัวเอง (ข้างบน) → จัดเป็นชนิด: ชื่อในแบบ = กลุ่ม (ตรวจเหล็กในแบบด้วย) · ไม่มีชื่อ = ตามขนาด ≤ maxTypes ชนิด (lib/dsggroup.js)
const COL_LAYOUTS = [[4, 4], [6, 4], [4, 6], [6, 6], [8, 6], [6, 8], [8, 8], [10, 8], [8, 10], [10, 10]];
const GRP_CAT_TH = { B: 'คาน', GB: 'คานคอดิน', C: 'เสา', PD: 'ตอม่อ', F: 'ฐานแผ่', FP: 'ฐานเข็ม' };
function dsgGrpOpt() { const D = dsg(); D.grp = Object.assign({ maxTypes: 3, byMark: true, apply: true }, D.grp || {}); D.grp.assign = D.grp.assign || {}; return D.grp; }
/** ตรวจเสา x ด้วยเหล็ก cand {dMain, nX, nY, dTie} กับแรงของเสา x ทุกชุด → {ok, ratio} */
function dsgColChk(x, o, cand) {
  const c = dsg().crit, base = { L: x.L, Bx: x.Bx, By: x.By, cov: +c.colCov, case: o.inp.case, rT: x.rT || 0, rB: x.rB || 0 };
  let ok = true, ratio = 0, bad = null;
  for (const st of (o.inp.multi ? o.inp.sets : [o.inp.f])) {
    if (!(+st.P > 0)) continue;
    const r = RcWsd.columnCheck(Object.assign({}, base, { P: +st.P, Mx: +st.Mx || 0, My: +st.My || 0 }, cand), o.crit);
    ok = ok && r.ok; ratio = Math.max(ratio, r.ratio || 0); if (!r.ok && !bad) bad = r;
  }
  return { ok, ratio, r: bad };
}
/** ตรวจฐาน x ด้วยเหล็ก cand {dLong, sLong, dShort, sShort} ทุกชุด → {ok, ratio, r (ชุดแรก ใช้นับจำนวนเหล็ก)} */
function dsgFootChk(x, o, cand) {
  const base = o.p; let ok = true, ratio = 0, r0 = null;
  for (const st of (o.inp.multi ? o.inp.sets : [o.inp.f])) {
    if (!(+st.P > 0)) continue;
    const r = RcWsd.footingCheck(Object.assign({}, base, cand, { P: +st.P, Mx: +st.Mx || 0, My: +st.My || 0 }), o.crit);
    r0 = r0 || r; if (!r.ok && r0.ok) r0 = r; ok = ok && r.ok;
    ratio = Math.max(ratio, r.qmaxX / base.qa, r.qmaxY / base.qa, Math.max(r.AsL, r.AsminL) / r.AL, Math.max(r.AsS, r.AsminS) / r.AS);
  }
  return { ok, ratio, r: r0 };
}
/** ตรวจคานด้วยเหล็ก rb (รูปแบบ .bm.json) กับแรงของคานนั้น */
function dsgBeamChk(bm, o, rb) { const r = RcWsd.beamCheckRebar(o.inp.f, o.g, o.crit, rb); return { ok: r.ok, ratio: r.ratio, r }; }
/** น้ำหนักเหล็กคานต่อเมตรโดยประมาณ (ใช้เรียงชนิด): เหล็กยืนตามสัดส่วนความยาวแบบ takeoff + ปลอก */
function dsgBeamKg(rb, b, h) {
  const A = x => x ? +x[0] * RcWsd.barArea(+x[1]) : 0, st = rb.stirrup || [6, 0.2];
  const lon = A(rb.top) + A(rb.bot) + A(rb.extra_top) * 2 / 3 + A(rb.extra_bot) * 0.75;
  const stir = RcWsd.barArea(+st[0]) * (rb.double_stirrup ? 2 : 1) * 2 * (b + h) * 100 / (+st[1] * 100);
  return (lon + stir) * 0.785;
}
/** แบบรวมรายส่วน (ค่ามากสุดของทุกชิ้น) — ใช้เมื่อไม่มีแบบของชิ้นใดผ่านทุกชิ้นในชนิด */
function dsgBeamMerge(rbs) {
  const dm = Math.max(...rbs.flatMap(r => [+r.top[1], +r.bot[1]])), Ad = RcWsd.barArea(dm), A = x => x ? +x[0] * RcWsd.barArea(+x[1]) : 0, nOf = a => Math.ceil(a / Ad - 1e-9);
  const top = Math.max(2, ...rbs.map(r => nOf(A(r.top)))), bot = Math.max(2, ...rbs.map(r => nOf(A(r.bot))));
  const supT = Math.max(...rbs.map(r => nOf(A(r.top) + A(r.extra_top)))), botT = Math.max(...rbs.map(r => nOf(A(r.bot) + A(r.extra_bot))));
  const sd = Math.max(...rbs.map(r => +r.stirrup[0])), ss = Math.min(...rbs.map(r => +r.stirrup[1]));
  const o = { top: [top, dm], bot: [bot, dm], stirrup: [sd, ss, ss] };
  if (supT > top) o.extra_top = [supT - top, dm];
  if (botT > bot) o.extra_bot = [botT - bot, dm];
  if (rbs.some(r => r.double_stirrup)) o.double_stirrup = true;
  return o;
}
const dsgColMerge = ks => { const m = { dMain: Math.max(...ks.map(k => k.dMain)), nX: Math.max(...ks.map(k => k.nX)), nY: Math.max(...ks.map(k => k.nY)), dTie: Math.max(...ks.map(k => k.dTie)) };
  return Object.assign(m, { sTie: Math.min(...ks.map(k => k.sTie)) }); };
const dsgFootMerge = ks => ({ dLong: Math.max(...ks.map(k => k.dLong)), sLong: Math.min(...ks.map(k => k.sLong)), dShort: Math.max(...ks.map(k => k.dShort)), sShort: Math.min(...ks.map(k => k.sShort)) });
/** ตรวจฐานเข็ม x ด้วยเหล็ก cand ({dL, sL, dS, sS} หรือ 3 ต้น {dL, nBar}) บนรูปทรงที่ออกแบบของ x เอง ทุกชุด → {ok, ratio, r} */
function dsgPileChk(x, o, cand) {
  let ok = true, ratio = 0, r0 = null;
  for (const st of (o.inp.multi ? o.inp.sets : [o.inp.f])) {
    if (!(+st.P > 0)) continue;
    const r = PileCap.pileCapCheck(Object.assign({}, o.p, cand, { P: +st.P, Mx: +st.Mx || 0, My: +st.My || 0 }), o.crit);
    r0 = r0 || r; if (!r.ok && r0.ok) r0 = r; ok = ok && r.ok; ratio = Math.max(ratio, PileCap.util(r));
  }
  return { ok, ratio, r: r0 };
}
const dsgPileMerge = ks => ks[0].nBar !== undefined ? { dL: Math.max(...ks.map(k => k.dL)), nBar: Math.max(...ks.map(k => k.nBar)) }
  : { dL: Math.max(...ks.map(k => k.dL)), sL: Math.min(...ks.map(k => k.sL)), dS: Math.max(...ks.map(k => k.dS)), sS: Math.min(...ks.map(k => k.sS)) };
const dsgPileCand = (n, p) => n === 3 ? { dL: +p.dL, nBar: +p.nBar } : { dL: +p.dL, sL: +p.sL, dS: +p.dS, sS: +p.sS };
/** เหล็กในแบบ (design status from_drawing) → แบบที่ตรวจได้ · เสา 6/10 เส้นวางได้สองทิศ → ลองทั้งสอง */
function dsgDrawCand(kind, x, any) {
  const d = kind === 'foot' || kind === 'pile' ? ((S.model.design || {}).supports || {})[x.id] : ((S.model.design || {}).members || {})[x.id], fy = +dsg().crit.fy;
  if (!d || (!any && d.status !== 'from_drawing') || !d.rebar) return null;   // any = เหล็กในโมเดลทุกที่มา (เล่มรายการคำนวณ)
  if (kind === 'beam') return d.rebar.top && d.rebar.bot && d.rebar.stirrup ? { lays: [d.rebar], text: rbText(d.rebar, fy) } : null;
  if (kind === 'col') {
    const mn = d.rebar.main, st = d.rebar.stirrup || [6, 0.2]; if (!mn) return null;
    const lays = COL_LAYOUTS.filter(([a, b]) => a + b - 4 === +mn[0]).map(([nX, nY]) => ({ dMain: +mn[1], nX, nY, dTie: +st[0], sTie: +st[1] }));
    return lays.length ? { lays, text: `${mn[0]}-${RcWsd.barName(+mn[1], fy)} · RB ${st[0]} @${st[1]}` } : null;
  }
  if (kind === 'pile') {   // นับจำนวนเหล็กย้อนสูตรชีตฐานเข็ม: n = (B − 2c)/s + 1 · 1 ต้น: ปลอกรอบ (t − 2c)/s + 1
    const o = S.dsgPile[x.id], cov = +dsg().crit.ftCov / 100; if (!o || !o.r) return null;
    const n = o.r.n, rb = d.rebar, sp = (B, k) => +((B - 2 * cov) / (k - 1) - 1e-6).toFixed(4);
    if (n === 3) { const b = rb.bands; return b && +b[1] ? { lays: [{ dL: +b[2], nBar: +b[1] }], text: `แถบละ ${b[1]}-${RcWsd.barName(+b[2], fy)}` } : null; }
    const bx = rb.bars_x, by = rb.bars_y; if (!bx || +bx[0] < 2) return null;
    if (n === 1) { const rg = rb.rings; return rg && +rg[0] >= 2 ? { lays: [{ dL: +bx[1], sL: sp(o.r.Bx, +bx[0]), dS: +rg[1], sS: sp(o.p.t, +rg[0]) }], text: `${bx[0]}-${RcWsd.barName(+bx[1], fy)} สองทาง · ปลอกรอบ ${rg[0]}-${RcWsd.barName(+rg[1], fy)}` } : null; }
    if (!by || +by[0] < 2) return null;
    return { lays: [{ dL: +bx[1], sL: sp(o.r.By, +bx[0]), dS: +by[1], sS: sp(o.r.Bx, +by[0]) }], text: `${bx[0]}-${RcWsd.barName(+bx[1], fy)} × ${by[0]}-${RcWsd.barName(+by[1], fy)}` };
  }
  const bx = d.rebar.bars_x, by = d.rebar.bars_y; if (!bx || !by || +bx[0] < 2 || +by[0] < 2) return null;
  return { lays: [{ dLong: +bx[1], sLong: x.By / (+bx[0] - 1), dShort: +by[1], sShort: x.Bx / (+by[0] - 1) }], text: `${bx[0]}-${RcWsd.barName(+bx[1], fy)} × ${by[0]}-${RcWsd.barName(+by[1], fy)}` };
}
// ------------------------------------------------------------------ 7a-2 ก้อน 1: เหล็กที่ลง BOQ (Earth 29–30 พ.ย. 2569)
// ลำดับ: เลือกเอง > ตามแบบ (design status from_drawing) > ระบบออกแบบ · เหล็กตามแบบที่ไม่ผ่านการตรวจ: คงตามแบบลง BOQ + เตือน (Earth 30 พ.ย. ข้อ ก)
const DSG_CAT = { beam: 'members', col: 'members', foot: 'supports', pile: 'supports', slab: 'slabs', stair: 'stairs', plate: 'plates' };
/** รายการเหล็กตามแบบของชิ้น (null = ไม่มี) */
function dsgDrawEntry(kind, id) { const e = ((((S.model || {}).design || {})[DSG_CAT[kind]]) || {})[id]; return e && e.status === 'from_drawing' ? e : null; }
/** ตรวจเหล็กตามแบบกับแรงของชิ้น → {text, chk: {ok, ratio} | null (ตรวจไม่ได้: ยังไม่มีแรง/ชนิดที่ยังไม่รองรับ)} */
function dsgDrawChk(kind, x) {
  const e = dsgDrawEntry(kind, x.id); if (!e) return null;
  if (!['beam', 'col', 'foot', 'pile'].includes(kind)) return { text: e.src || '', chk: null };
  let dc = null; try { dc = dsgDrawCand(kind, x); } catch (er) { dc = null; }
  if (!dc) return { text: e.src || '', chk: null };
  const o = kind === 'beam' ? (S.dsgOut || {})[x.id] : kind === 'col' ? (S.dsgCol || {})[x.id] : kind === 'foot' ? (S.dsgFoot || {})[x.id] : (S.dsgPile || {})[x.id];
  const ready = kind === 'beam' ? !!(o && o.g && o.inp) : kind === 'foot' ? !!(o && o.r && o.p && !o.strap) : !!(o && o.r && o.inp);
  if (!ready) return { text: dc.text, chk: null };
  let best = null;
  for (const l of dc.lays) {
    let r; try { r = kind === 'beam' ? dsgBeamChk(x, o, l) : kind === 'col' ? dsgColChk(x, o, l) : kind === 'pile' ? dsgPileChk(x, o, l) : dsgFootChk(x, o, l); } catch (er) { continue; }
    if (!best || (r.ok && !best.ok) || (r.ok === best.ok && (r.ratio || 0) < (best.ratio || 0))) best = { ok: !!r.ok, ratio: r.ratio || 0, why: r.ok ? [] : dsgFailWhy(r.r || r) };
  }
  const up = kind === 'foot' && best && !(o.inp && o.inp.src === 'กรอกเอง') ? dsgFootUp(x) : null;
  if (up && !up.ok) best = { ok: false, ratio: Math.max(best.ratio, up.T / (0.6 * up.W)), why: [...best.why, 'แรงถอน ≤ 0.6 × น้ำหนักฐานและดิน'] };
  return { text: dc.text, chk: best };
}
/** ข้อที่ไม่ผ่าน (label ของ check ที่ ok = false ทุกชั้น) */
function dsgFailWhy(r, out = [], dep = 0) {
  if (!r || typeof r !== 'object' || dep > 4) return out;
  if (Array.isArray(r)) { r.forEach(v => dsgFailWhy(v, out, dep + 1)); return out; }
  if (r.ok === false && r.label && !out.includes(r.label)) out.push(r.label);
  for (const [k, v] of Object.entries(r)) if (k !== 'input' && v && typeof v === 'object') dsgFailWhy(v, out, dep + 1);
  return out;
}
/** บรรทัด "ลง BOQ" ใต้ช่องเหล็กเสริมของแต่ละชิ้น */
function dsgSrcLine(kind, x, o) {
  if (o && o.manual && ['beam', 'col', 'foot', 'pile', 'slab', 'stair'].includes(kind)) {
    const g = ['slab', 'stair'].includes(kind) ? null : dsgGroupOf(x.id), rt = o.ratio !== undefined ? o.ratio : o.r && o.r.ratio !== undefined ? o.r.ratio : null, rs = rt === null ? '' : ' ' + df2(rt, 2);
    return `<span class="dsg-src">ลง BOQ: <b>เลือกเอง</b>${g ? ' (ชนิด ' + esc(g.name) + ')' : ''} ${o.ok ? `<span class="pill ok">ผ่าน${rs}</span>` : `<span class="pill err">ไม่ผ่าน${rs}</span>`}${dsgDrawEntry(kind, x.id) ? ' <span class="hint">แทนเหล็กตามแบบ</span>' : ''}${hb('rbSrc')}</span>`;
  }
  const em = ((((S.model || {}).design || {})[DSG_CAT[kind]]) || {})[x.id];
  if (em && em.status === 'manual' && !dsgPickOf(x.id) && !dsgElPick(kind, x.id)) return `<span class="dsg-src">ลง BOQ: <b>เลือกเอง</b> (เขียนไว้แล้ว · เอาติ๊กออกแล้ว กดเขียนใหม่เพื่อคืน${em.drawing ? 'ตามแบบ' : ''})${hb('rbSrc')}</span>`;
  const d = dsgDrawChk(kind, x);
  if (d) {
    const ck = d.chk ? (d.chk.ok ? ` <span class="pill ok">ผ่าน ${df2(d.chk.ratio, 2)}</span>` : ` <span class="pill err">ไม่ผ่าน ${df2(d.chk.ratio, 2)}</span>${d.chk.why && d.chk.why.length ? ` <span class="warnline">ตามแบบไม่ผ่าน: ${esc(d.chk.why.slice(0, 2).join(' · '))}${d.chk.why.length > 2 ? ` (+${d.chk.why.length - 2})` : ''} — ยังลง BOQ ตามแบบ</span>` : ''}`) : ' <span class="hint">(ยังตรวจไม่ได้)</span>';
    return `<span class="dsg-src">ลง BOQ: <b>ตามแบบ</b> ${esc(d.text)}${ck}${hb('rbSrc')}</span>`;
  }
  const e = ((((S.model || {}).design || {})[DSG_CAT[kind]]) || {})[x.id];
  if (e && e.status === 'computed') return `<span class="dsg-src">ลง BOQ: <b>ระบบออกแบบ</b> (เขียนลงโมเดลแล้ว)${e.group ? ' · ชนิด ' + esc(e.group) : ''}${hb('rbSrc')}</span>`;
  if (o && o.ok) return `<span class="dsg-src">ลง BOQ: ระบบออกแบบ <span class="hint">เมื่อกดเขียนเหล็กลงโมเดล</span>${hb('rbSrc')}</span>`;
  return o && (o.r || o.rebar || o.d) ? `<span class="dsg-src">ลง BOQ: <span class="hint">ยังไม่มี (ไม่ผ่าน)</span>${hb('rbSrc')}</span>` : '';
}
// ------------------------------------------------------------------ 7a-2 ก้อน 2: เลือกเหล็กเองรายชนิด (คาน เสา ฐานแผ่ ฐานเข็ม · Earth 30 พ.ย. 2569)
// D.pick[`${kind}|${ชื่อชนิด}`] = rb รูปแบบเดียวกับหน้าอย่างง่าย (on = ใช้) · ใช้แทนเหล็กตามแบบทั้งชนิด · เขียนลงโมเดล status 'manual' + สำรองเหล็กตามแบบใน drawing
const PK_COL_D = [12, 16, 20, 25, 28], PK_COL_N = [2, 3, 4, 5], PK_BEAM_D = [12, 16, 20, 25, 28], PK_SIDE_D = [9, 10, 12, 16], PK_N = [0, 1, 2, 3, 4, 5, 6, 7, 8], PK_FT_D = [12, 16, 20, 25];
const dsgPickKey = g => `${g.kind}|${g.name}`;
/** ชนิดของชิ้น (รวมชิ้นที่ไม่ผ่าน/ไม่มีแรง = g.extra) */
function dsgGroupOf(id) { const R = S.dsgGrp; return R ? R.groups.find(g => g.ids.includes(id) || (g.extra || []).includes(id)) || null : null; }
/** เหล็กที่เลือกเองของชิ้น (null = ไม่ได้เลือก) */
function dsgPickOf(id) { const g = dsgGroupOf(id), P = dsg().pick || {}; if (!g) return null; const rb = P[dsgPickKey(g)]; return rb && rb.on ? { g, rb } : null; }
/** rb → เหล็กในรูปแบบตรวจ (cand) */
function dsgPickCand(kind, rb, n) {
  if (kind === 'col') return { dMain: +rb.d || 16, nX: 2 * (+rb.nx || 2), nY: 2 * (+rb.ny || 2), dTie: +rb.dt || 6, sTie: +rb.s || 0, nTie: +rb.nt || 1 };
  if (kind === 'beam') {
    const two = (a, d) => [+(a || [])[0] || 0, +(a || [])[1] || d], rb2 = { top: two(rb.top, 16), bot: two(rb.bot, 16), stirrup: [+(rb.st || [])[0] || 6, +(rb.st || [])[1] || 0, +(rb.st || [])[2] || +(rb.st || [])[1] || 0] };
    if (rb.et && +rb.et[0]) rb2.extra_top = two(rb.et, 16);
    if (rb.eb && +rb.eb[0]) rb2.extra_bot = two(rb.eb, 16);
    if (rb.side && +rb.side[0]) rb2.side = two(rb.side, 12);
    if (rb.dbl === 'all') rb2.double_stirrup = true; else if (rb.dbl === 'end') rb2.double_end = +rb.de || 0;
    return rb2;
  }
  if (kind === 'foot') return { dLong: +rb.dx || 12, sLong: +rb.sx || 0, dShort: +rb.dy || 12, sShort: +rb.sy || 0 };
  return n === 3 ? { dL: +rb.dL || 16, nBar: +rb.nb || 0 } : { dL: +rb.dL || 16, sL: +rb.sL || 0, dS: +rb.dS || (n === 1 ? 12 : +rb.dL || 16), sS: +rb.sS || 0 };
}
/** เหล็กเริ่มต้นเมื่อติ๊กเลือกเอง: เหล็กของชนิด (ระบบ) > ตามแบบของชิ้นคุม > ค่าตั้งต้น */
function dsgPickInit(g) {
  const k = g.cand, kind = g.kind;
  if (kind === 'col') { const c = k || ((dsgDrawCand('col', { id: g.ids[0] || (g.extra || [])[0] }) || {}).lays || [])[0] || { dMain: 16, nX: 4, nY: 4, dTie: 6, sTie: 0.2 }; return { on: true, d: c.dMain, nx: c.nX / 2, ny: c.nY / 2, dt: c.dTie, s: c.sTie, nt: c.nTie || 1 }; }
  if (kind === 'beam') {
    const id = g.ids[0] || (g.extra || [])[0], dr = dsgDrawEntry('beam', id), rb = k || (dr && dr.rebar && dr.rebar.top ? dr.rebar : { top: [2, 16], bot: [2, 16], stirrup: [6, 0.15] }), two = a => a ? [+a[0], +a[1]] : [0, 16];
    return { on: true, top: two(rb.top), bot: two(rb.bot), et: two(rb.extra_top), eb: two(rb.extra_bot), side: rb.side ? two(rb.side) : [0, 12], st: [+rb.stirrup[0], +rb.stirrup[1], +(rb.stirrup[2] || rb.stirrup[1])], dbl: rb.double_stirrup ? 'all' : rb.double_end ? 'end' : '', de: rb.double_end || '' };
  }
  if (kind === 'foot') { const c = k || { dLong: 12, sLong: 0.2, dShort: 12, sShort: 0.2 }; return { on: true, dx: c.dLong, sx: c.sLong, dy: c.dShort, sy: c.sShort }; }
  const c = k || {}; return { on: true, dL: c.dL || 16, sL: c.sL || 0.2, dS: c.dS || 12, sS: c.sS || 0.2, nb: c.nBar || 4 };
}
/** ตรวจชิ้นด้วยเหล็กที่เลือก ทุกชุดแรง → ผลรูปแบบเดียวกับผลออกแบบ (ใช้กับการ์ด รายการคำนวณ รูปขยาย และเขียนลงโมเดล) */
function dsgPickRun(kind, x, o, rb) {
  if (!o) return null;
  const sets = o.inp && o.inp.multi ? o.inp.sets : o.inp ? [o.inp.f] : [], worst = (a, b) => !a || (!b.ok && a.ok) || (b.ok === a.ok && (b.ratio || 0) > (a.ratio || 0));
  const why = r => { const w = dsgFailWhy(r); return w.length ? 'ไม่ผ่าน: ' + w.join(' · ') : ''; };
  if (kind === 'beam') {
    if (!o.g || !o.inp) return null;
    const rb2 = dsgPickCand('beam', rb);
    if (!(rb2.top[0] >= 2 && rb2.bot[0] >= 2)) return Object.assign({}, o, { manual: true, rebar: rb2, ok: false, error: 'เหล็กบนและล่างอย่างน้อย 2 เส้น', auto: o });
    if (!(rb2.stirrup[1] > 0)) return Object.assign({}, o, { manual: true, rebar: rb2, ok: false, error: 'ใส่ระยะปลอก', auto: o });
    const r = RcWsd.beamCheckRebar(o.inp.f, o.g, o.crit, rb2);
    return Object.assign({}, o, { manual: true, rebar: rb2, ok: !!r.ok && !r.error, ratio: r.ratio, mid: r.mid, sup: r.sup, vmid: r.vmid, error: r.error || why(r), stir: { d: rb2.stirrup[0], sets: rb2.double_stirrup || rb2.double_end ? 2 : 1, s: rb2.stirrup[1] }, auto: o });
  }
  if (!o.r) return null;
  if (kind === 'col') {
    const q = dsgPickCand('col', rb); if (!(q.sTie > 0)) return Object.assign({}, o, { manual: true, ok: false, error: 'ใส่ระยะปลอก', auto: o.d });
    const base = { L: x.L, Bx: x.Bx, By: x.By, cov: +dsg().crit.colCov, case: o.inp.case, rT: x.rT || 0, rB: x.rB || 0 };
    let bw = null, bs = null, nSets = 0, nFail = 0;
    for (const st of sets) { if (!(+st.P > 0)) continue; const r = RcWsd.columnCheck(Object.assign({}, base, { P: +st.P, Mx: +st.Mx || 0, My: +st.My || 0 }, q), o.crit); nSets++; if (!r.ok) nFail++; if (worst(bw, r)) { bw = r; bs = st; } }
    if (!bw) return null;
    const d = Object.assign({ r: bw, ok: bw.ok, nSets, nFail, manual: true, As: bw.Ast, ties: bw.ties }, q, { nTie: bw.ties ? bw.ties.nTie : q.nTie });
    return Object.assign({}, o, { r: bw, ok: bw.ok, d, manual: true, auto: o.d, error: why(bw), inp: Object.assign({}, o.inp, { f: { P: bs.P, Mx: bs.Mx, My: bs.My }, gov: bs.tag || o.inp.gov }), p: Object.assign({}, base, { P: bs.P, Mx: bs.Mx, My: bs.My }),
      rebar: { main: [q.nX + q.nY - 4, q.dMain], stirrup: [q.dTie, q.sTie] }, label: (o.label || '') + ' · เหล็กเลือกเอง' });
  }
  if (kind === 'foot') {
    if (!o.p || o.strap) return null;
    const q = dsgPickCand('foot', rb); if (!(q.sLong > 0 && q.sShort > 0)) return Object.assign({}, o, { manual: true, ok: false, error: 'ใส่ระยะเหล็กทั้งสองแนว' });
    const pp = Object.assign({}, o.p, q); let bw = null, bs = null;
    for (const st of sets) {
      if (!(+st.P > 0)) continue;
      const r = RcWsd.footingCheck(Object.assign({}, pp, { P: +st.P, Mx: +st.Mx || 0, My: +st.My || 0 }), o.crit);
      r.ratio = Math.max(r.qmaxX / pp.qa, r.qmaxY / pp.qa, Math.max(r.AsL, r.AsminL) / r.AL, Math.max(r.AsS, r.AsminS) / r.AS);
      if (worst(bw, r)) { bw = r; bs = st; }
    }
    if (!bw) return null;
    return dsgFootUpAdd(x, Object.assign({}, o, { r: bw, ok: bw.ok, manual: true, d: Object.assign({}, o.d, { p: pp, r: bw, manual: true }), p: pp, error: why(bw), text: '', inp: Object.assign({}, o.inp, { f: { P: bs.P, Mx: bs.Mx, My: bs.My }, gov: bs.tag || o.inp.gov }),
      rebar: { bars_x: [bw.nL, q.dLong], bars_y: [bw.nS, q.dShort] }, label: 'ฐานแผ่ · เหล็กเลือกเอง' }));
  }
  if (kind === 'pile') {
    if (!o.p) return null;
    const n = o.r.n, q = Object.assign({}, o.p, dsgPickCand('pile', rb, n));
    if (n === 3 ? !(q.nBar >= 2) : !(q.sL > 0 && q.sS > 0)) return Object.assign({}, o, { manual: true, ok: false, error: n === 3 ? 'ใส่จำนวนเหล็กต่อแถบ' : 'ใส่ระยะเหล็ก' });
    let bw = null, bs = null;
    for (const st of sets) { if (!(+st.P > 0)) continue; const r = PileCap.pileCapCheck(Object.assign({}, q, { P: +st.P, Mx: +st.Mx || 0, My: +st.My || 0 }), o.crit); r.ratio = PileCap.util(r); if (worst(bw, r)) { bw = r; bs = st; } }
    if (!bw) return null;
    const pr = pileRebar(bw, q, o.ring);
    return Object.assign({}, o, { r: bw, ok: bw.ok, manual: true, p: q, d: Object.assign({}, o.d, { manual: true }), error: why(bw), rebar: pr.rebar, bandL: pr.bandL, inp: Object.assign({}, o.inp, { f: { P: bs.P, Mx: bs.Mx, My: bs.My }, gov: bs.tag || o.inp.gov }), label: (o.label || '') + ' · เหล็กเลือกเอง' });
  }
  return null;
}
/**
 * 7a-2 ก้อน 4: เหล็กเดือยอัตโนมัติ (แบบไม่ระบุเดือย) — ตามหนังสือการออกแบบอาคาร คสล. (WSD) ผศ.สมศักดิ์ คำปลิว 2555 หัวข้อเหล็กเดือยในฐานราก:
 * จำนวน ≥ 4 เส้น ขนาด ≥ 12 มม. (ใช้จำนวนและขนาดเดียวกับเหล็กยืนตอม่อ) · ฝังถึงเหล็กล่างฐานแล้วงอแผ่ ≥ 12Ø · ระยะทาบกับเหล็กยืน ≥ max(0.007·fy·Ø, 30 ซม.) (fy ≤ 4,000)
 * ยาวต่อเส้น = ขางอ 12Ø + ในฐาน (t − หุ้ม) + ทาบ · เดือยเป็นเหล็กคนละชิ้นกับเหล็กเสา → BOQ คิดรวมระยะทาบ (Earth 30 พ.ย. 2569)
 */
function dsgDowelAuto(x) {
  const m = S.model, c = dsg().crit, cid = x && x.col; if (!cid || !m) return null;
  let main = null; const o = (S.dsgCol || {})[cid];
  if (o && o.manual && o.d) main = [o.d.nX + o.d.nY - 4, o.d.dMain];
  else { const e = (((m.design || {}).members) || {})[cid]; if (e && e.rebar && e.rebar.main) main = e.rebar.main; else if (o && o.ok && o.d) main = [o.d.nX + o.d.nY - 4, o.d.dMain]; }
  if (!main || !(+main[1] > 0)) return null;
  const n = Math.max(4, +main[0]), d = Math.max(12, +main[1]), db = d / 10, fy = +c.fy || 4000;
  const lap = Math.max(fy <= 4200 ? 0.007 * fy * db : (0.0133 * fy - 24) * db, 30) / 100, hook = Math.max(12 * db, 0) / 100, inF = Math.max(+x.t - (+c.ftCov || 7.5) / 100, 0);
  return { n, d, L: Math.round((hook + inF + lap) * 1000) / 1000, hook, inF, lap, col: cid };
}
const dsgDowelArr = x => { const a = dsgDowelAuto(x); return a ? [a.n, a.d, a.L] : null; };
/** บรรทัดเหล็กเดือยใต้แถวฐาน: ที่มา (เลือกเอง / ตามแบบ / เดิม / อัตโนมัติ) */
function dsgDowelLine(x) {
  const fy = +dsg().crit.fy, pk = dsgPickOf(x.id), e = ((((S.model || {}).design || {}).supports) || {})[x.id], dr = e && (e.status === 'from_drawing' ? e : e.drawing);
  const txt = (a, src) => `<span class="dsg-src">เดือย ${a[0]}-${esc(RcWsd.barName(+a[1], fy))} ยาว ${df2(+a[2])} ม./เส้น · ${src}${hb('dowel')}</span>`;
  if (pk && pk.rb.dw === 'own' && +pk.rb.dn > 0 && +pk.rb.dd > 0 && +pk.rb.dl > 0) return txt([pk.rb.dn, pk.rb.dd, pk.rb.dl], 'กำหนดเอง');
  if (dr && dr.rebar && dr.rebar.dowel) return txt(dr.rebar.dowel, 'ตามแบบ');
  if (e && e.rebar && e.rebar.dowel && e.status !== 'from_drawing') return txt(e.rebar.dowel, 'เขียนไว้แล้ว');
  const a = dsgDowelAuto(x);
  return a ? txt([a.n, a.d, a.L], `อัตโนมัติ (ขางอ ${df2(a.hook)} + ในฐาน ${df2(a.inF)} + ทาบ ${df2(a.lap)})`) : (x.col ? '' : '<span class="dsg-src hint">เดือย: ไม่พบตอม่อ คสล. บนฐาน</span>');
}
/** จำนวนวงปลอกเสา (วงนอก + ปลอกปิดวงใน) · k.nTie ไม่มี = จำนวนน้อยสุดที่ยึดเหล็กยืนครบ (RcWsd.tieLayout.need) */
function dsgColNTie(x, k) {
  if (+k.nTie > 0) return +k.nTie;
  try { return RcWsd.tieLayout({ Bx: x.Bx, By: x.By, cov: +dsg().crit.colCov, dMain: k.dMain, dTie: k.dTie, nX: k.nX, nY: k.nY, nTie: 1 }).need || 1; } catch (e) { return 1; }
}
/** 7a-2 ก้อน 5: ปลอกปิดวงในของเสา → rebar.inner_ties [[ขนาด, ยาวรอบวง ม.]] ยาวรอบวง = รอบนอกของปลอกวงใน ไม่รวมขอ (กติกาเดียวกับปลอกนอก 2(b+h) − 8c) */
function dsgColInner(x, k) {
  if (!k || !(+k.dTie > 0)) return [];
  const nT = dsgColNTie(x, k); if (nT < 2) return [];
  let L; try { L = RcWsd.tieLayout({ Bx: x.Bx, By: x.By, cov: +dsg().crit.colCov, dMain: k.dMain, dTie: k.dTie, nX: k.nX, nY: k.nY, nTie: nT }); } catch (e) { return []; }
  const dt = +k.dTie / 10;
  return L.hoops.slice(1).map(h => [+k.dTie, Math.round(2 * ((h.x2 - h.x1 + dt) + (h.y2 - h.y1 + dt)) / 100 * 1000) / 1000]);
}
/** 7a-2 ก้อน 3: เหล็กเลือกเองรายชิ้น (พื้น บันได กำแพงกันดิน) D.pickEl[`${kind}|${id}`] */
function dsgElPick(kind, id) { const r = (dsg().pickEl || {})[kind + '|' + id]; return r && r.on ? r : null; }
function dsgElPickRow(kind, x, o, cols) {
  const D = dsg(), c = D.crit, key = kind + '|' + x.id, rb = (D.pickEl || {})[key] || {}, on = !!rb.on, fy = kind === 'retain' ? +c.fy : +c.slabFy, opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  const dias = kind === 'retain' ? [12, 16, 20, 25] : SLAB_DIAS(fy), sel = k => `<select data-pkf="${k}">${dias.map(d => opt(d, rb[k], RcWsd.barName(d, fy))).join('')}</select>`, sp = k => `<input class="price" data-pkf="${k}" inputmode="decimal" value="${esc(rb[k] ?? '')}" placeholder="ม." style="width:4.5em">`;
  let h = `<tr class="rc-pick" data-pke="${esc(key)}"><td colspan="${cols}"><div class="rc-pickw"><label class="ck"><input type="checkbox" data-pkf="on" ${on ? 'checked' : ''}> เลือกเหล็กเอง</label>${hb('rbPick')}`;
  if (on) {
    if (kind === 'retain' && o && o.yut) h += ` <span class="rc-pickf">${Object.keys((o.auto && o.auto.r || o.r || { bars: {} }).bars).map(k => `${YUT_NM[k]} ${sel('d' + k)} @ ${sp('s' + k)}`).join(' · ')}</span>`;
    else if (kind === 'retain') h += ` <span class="rc-pickf">ผนัง ${sel('dW')} @ ${sp('sW')} · ฐานล่าง ${sel('dB')} @ ${sp('sB')} · บนส้น ${sel('dH')} @ ${sp('sH')} · กันร้าว ${sel('dT')} @ ${sp('sT')}</span>`;
    else {
      const k2 = kind === 'stair' ? 'stair' : (o && o.kind) || 'two', [nA, nB] = k2 === 'two' ? ['ช่วงสั้น', 'ช่วงยาว'] : k2 === 'cant' ? ['เหล็กหลัก (บน)', 'กันร้าว'] : ['เหล็กหลัก', 'กันร้าว'];
      h += ` <span class="rc-pickf">${nA} ${sel('dA')} @ ${sp('sA')} · ${nB} ${sel('dB')} @ ${sp('sB')}</span>`;
      if (kind === 'stair') { const st = stStep(c, rb), ds = v => ST_STEP_D.map(d => opt(d, v, d ? tieName(d) : 'ไม่มี')).join(''); h += ` <span class="rc-pickf">เหล็กตามขั้น <select data-pkf="sd">${ds(st.d)}</select> @ <input class="price" data-pkf="ss" inputmode="decimal" value="${esc(st.s)}" style="width:4.5em"> · มุมจมูก <select data-pkf="nd">${ds(st.nd)}</select>${hb('stStep')}</span>`; }
    }
    if (o && o.error) h += `<span class="warnline">${esc(o.error)} — ยังลง BOQ ตามที่เลือก</span>`;
  }
  return h + '</div></td></tr>';
}
function dsgElPickInit(kind, o) {
  if (kind === 'retain' && o && o.yut) { const bars = (o.auto && o.auto.r || o.r || { bars: {} }).bars, r = { on: true }; Object.entries(bars).forEach(([k, b]) => { r['d' + k] = b.d; r['s' + k] = b.s; }); return r; }
  if (kind === 'retain') { const a = (o && (o.auto || o)) || {}, q = a.p || {}, r = a.r || {}; return { on: true, dW: q.dW || 12, sW: r.sW || 0.2, dB: q.dB || 12, sB: r.sB || 0.2, dT: q.dT || 12, sT: r.sT || 0.25, dH: q.dH || q.dB || 12, sH: r.sH || 0.2 }; }
  const a = (o && o.auto && o.auto.dm ? o.auto : o && o.d) || {}; return { on: true, dA: a.dm || 9, sA: a.sA || 0.2, dB: a.dt || 9, sB: a.sB || 0.25 };
}
/** เหล็กที่เลือก → รูปแบบ .bm.json สำหรับชิ้นที่ไม่มีแรง (ตรวจไม่ได้) · ฐานเข็มต้องมีรูปทรงจากผลออกแบบ → null */
function dsgPickRebar(kind, x, rb) {
  if (kind === 'beam') { const r = dsgPickCand('beam', rb); return r.top[0] >= 2 && r.bot[0] >= 2 && r.stirrup[1] > 0 ? r : null; }
  if (kind === 'col') { const q = dsgPickCand('col', rb); return q.sTie > 0 ? { main: [q.nX + q.nY - 4, q.dMain], stirrup: [q.dTie, q.sTie] } : null; }
  if (kind === 'foot') { const q = dsgPickCand('foot', rb); if (!(q.sLong > 0 && q.sShort > 0)) return null;   // จำนวนเส้นสูตรเดียวกับ RcWsd.footingCheck
    return { bars_x: [Math.floor(+x.By / q.sLong + 1 + 1e-9), q.dLong], bars_y: [Math.floor(+x.Bx / q.sShort + 1 + 1e-9), q.dShort] }; }
  return null;
}
/** ใช้เหล็กที่เลือกกับทุกชิ้นในชนิดที่ติ๊กเลือกเอง: แทนผลใน S.dsgOut/S.dsgCol/S.dsgFoot/S.dsgPile (เก็บผลระบบไว้ใน .sys) */
function dsgApplyPicks() {
  const R = S.dsgGrp, P = dsg().pick || {}; if (!R) return;
  const store = { beam: S.dsgOut, col: S.dsgCol, foot: S.dsgFoot, pile: S.dsgPile };
  for (const g of R.groups) {
    const rb = P[dsgPickKey(g)]; if (!rb || !rb.on) continue;
    const ids = g.ids.concat(g.extra || []), res = {};
    for (const id of ids) {
      const st = store[g.kind], o = st && st[id], x = ((R.all || {})[g.kind] || {})[id];
      const o2 = x ? dsgPickRun(g.kind, x, o, rb) : null;
      if (o2) { o2.sys = o; st[id] = o2; res[id] = { ok: o2.ok, ratio: o2.ratio !== undefined ? o2.ratio : (o2.r && o2.r.ratio) || 0, error: o2.error || '' }; }
      else res[id] = null;
    }
    g.pickRes = res;
  }
}
/** แถวเลือกเหล็กเองของชนิด (ใต้แถวในการ์ดจัดกลุ่ม) */
function dsgPickRow(g) {
  const D = dsg(), key = dsgPickKey(g), rb = (D.pick || {})[key] || {}, on = !!rb.on, fy = +D.crit.fy, opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  const sel = (k, list, cur, name) => `<select data-pkf="${k}">${list.map(d => opt(d, cur, name(d))).join('')}</select>`, bn = d => RcWsd.barName(d, fy), sp = (k, v) => `<input class="price" data-pkf="${k}" inputmode="decimal" value="${esc(v ?? '')}" placeholder="ม." style="width:4.5em">`;
  const pair = (k, v, dl, nl) => `${sel(k + '.0', nl || PK_N, (v || [])[0], n => n + ' เส้น')}-${sel(k + '.1', dl, (v || [])[1], bn)}`;
  let h = `<tr class="rc-pick" data-pkg="${esc(key)}"><td colspan="8"><div class="rc-pickw"><label class="ck"><input type="checkbox" data-pkf="on" ${on ? 'checked' : ''}> เลือกเหล็กเองทั้งชนิด ${esc(g.name)}</label>${hb('rbPick')}`;
  if (on) {
    if (g.kind === 'col') h += ` <span class="rc-pickf">เหล็กยืน ${sel('d', PK_COL_D, rb.d, bn)} ด้าน Bx ${sel('nx', PK_COL_N, rb.nx, k => k + ' เส้น')} ด้าน By ${sel('ny', PK_COL_N, rb.ny, k => k + ' เส้น')} · ปลอก ${sel('dt', RcWsd.TIE_DIAS, rb.dt, tieName)} @ ${sp('s', rb.s)} ${sel('nt', [1, 2, 3], rb.nt || 1, k => k + ' วง')}</span>`;
    else if (g.kind === 'beam') h += ` <span class="rc-pickf">บน ${pair('top', rb.top, PK_BEAM_D, [2, 3, 4, 5, 6, 7, 8])} · ล่าง ${pair('bot', rb.bot, PK_BEAM_D, [2, 3, 4, 5, 6, 7, 8])} · เสริมบน ${pair('et', rb.et, PK_BEAM_D)} · เสริมล่าง ${pair('eb', rb.eb, PK_BEAM_D)} · ข้าง ${pair('side', rb.side, PK_SIDE_D)}</span>
      <span class="rc-pickf">ปลอก ${sel('st.0', RcWsd.TIE_DIAS, (rb.st || [])[0], tieName)} @ปลาย ${sp('st.1', (rb.st || [])[1])} @กลาง ${sp('st.2', (rb.st || [])[2])} · ปลอกคู่ <select data-pkf="dbl">${opt('', rb.dbl || '', 'ไม่มี')}${opt('all', rb.dbl || '', 'ทั้งตัว')}${opt('end', rb.dbl || '', 'ช่วงหัวเสา')}</select>${rb.dbl === 'end' ? ` ยาว ${sp('de', rb.de)}` : ''}</span>`;
    else if (g.kind === 'foot') h += ` <span class="rc-pickf">แนว x (ล่าง) ${sel('dx', PK_FT_D, rb.dx, bn)} @ ${sp('sx', rb.sx)} · แนว y (บน) ${sel('dy', PK_FT_D, rb.dy, bn)} @ ${sp('sy', rb.sy)}</span>`;
    else {
      const n = g.ids.concat(g.extra || []).map(id => (S.dsgPile[id] && (S.dsgPile[id].sys || S.dsgPile[id]).r || {}).n).find(v => v) || 0;
      h += n === 3 ? ` <span class="rc-pickf">แถบละ <input class="price" data-pkf="nb" inputmode="numeric" value="${esc(rb.nb ?? '')}" style="width:3.5em"> เส้น ${sel('dL', PK_FT_D, rb.dL, bn)} (3 แถบ)</span>`
        : n === 1 ? ` <span class="rc-pickf">ตะแกรงสองทาง ${sel('dL', PK_FT_D, rb.dL, bn)} @ ${sp('sL', rb.sL)} · ปลอกรอบ ${sel('dS', PK_FT_D.concat([9]).sort((a, b) => a - b), rb.dS, bn)} @ ${sp('sS', rb.sS)}</span>`
        : ` <span class="rc-pickf">แนวยาว ${sel('dL', PK_FT_D, rb.dL, bn)} @ ${sp('sL', rb.sL)} · แนวสั้น ${sel('dS', PK_FT_D, rb.dS, bn)} @ ${sp('sS', rb.sS)}</span>`;
    }
    if (g.kind === 'foot' || g.kind === 'pile') h += ` <span class="rc-pickf">เดือยตอม่อ <select data-pkf="dw">${opt('', rb.dw || '', 'ตามแบบ / อัตโนมัติ')}${opt('own', rb.dw || '', 'กำหนดเอง')}</select>${rb.dw === 'own' ? ` ${sel('dn', [4, 6, 8, 10, 12, 16], rb.dn || 4, k => k + ' เส้น')}-${sel('dd', [12, 16, 20, 25], rb.dd || 16, bn)} ยาวต่อเส้น ${sp('dl', rb.dl)}` : ''}${hb('dowel')}</span>`;
    if (g.cand) h += ` <button class="btn small" data-pkuse="1">ใช้เหล็กของชนิด (ระบบ)</button>`;
    const res = g.pickRes || {}, ids = g.ids.concat(g.extra || []), bad = ids.filter(id => res[id] && !res[id].ok), none = ids.filter(id => !res[id]);
    h += `<div class="rc-pickres">${ids.map(id => res[id] ? `<span class="grp-chip">${esc(id)} <span class="pill ${res[id].ok ? 'ok' : 'err'}">${df2(res[id].ratio, 2)}</span></span>` : `<span class="grp-chip">${esc(id)} <span class="hint">ไม่มีแรง</span></span>`).join(' ')}</div>`;
    if (bad.length) h += `<span class="warnline">ไม่ผ่าน ${bad.length}/${ids.length} ชิ้น: ${esc(bad.slice(0, 6).map(id => id + (res[id].error ? ` (${res[id].error.replace(/^ไม่ผ่าน: /, '')})` : '')).join(' · '))}${bad.length > 6 ? ' …' : ''} — ยังลง BOQ ตามที่เลือก</span>`;
    if (none.length) h += `<span class="hint">ไม่มีแรง ${none.length} ชิ้น — ลง BOQ ตามที่เลือก ไม่ได้ตรวจ</span>`;
    h += `<span class="hint">กด "เขียนเหล็กลงโมเดล" เพื่อใช้กับ BOQ · เอาติ๊กออก + เขียนใหม่ = คืนเหล็กตามแบบ</span>`;
  }
  return h + '</div></td></tr>';
}
function dsgGroups(cols, foots, beams = [], piles = []) {
  const G = dsgGrpOpt(), m = S.model, supN = new Set((m.supports || []).map(s => s.node)), mem = Object.fromEntries((m.members || []).map(x => [x.id, x]));
  const ci = [], cx = {}, fi = [], fx = {}, bi = [], bx = {}, px = {};
  beams.forEach(bm => {
    const o = S.dsgOut[bm.id]; if (!o || !o.rebar || !o.ok) return;
    bx[bm.id] = { x: bm, o };
    bi.push({ id: bm.id, cat: bm.kind === 'tie_beam' ? 'GB' : 'B', size: `${df2(bm.b * 100, 0)}×${df2(bm.h * 100, 0)} ซม.`, mark: bm.mark || '', score: dsgBeamKg(o.rebar, bm.b, bm.h), cand: o.rebar });
  });
  cols.forEach(x => {
    const o = S.dsgCol[x.id]; if (!o || !o.d || !o.ok) return;
    const mm = mem[x.id], cat = mm && (supN.has(mm.i) || supN.has(mm.j)) ? 'PD' : 'C';
    cx[x.id] = { x, o };
    ci.push({ id: x.id, cat, size: `${df2(x.Bx, 0)}×${df2(x.By, 0)} ซม.`, mark: x.mark || '', score: o.d.As, cand: { dMain: o.d.dMain, nX: o.d.nX, nY: o.d.nY, dTie: o.d.dTie, sTie: o.d.sTie } });
  });
  foots.forEach(x => {
    const o = S.dsgFoot[x.id]; if (!o || !o.d || !o.ok || o.strap || !o.p) return;
    fx[x.id] = { x, o };
    fi.push({ id: x.id, cat: 'F', size: `${df2(x.Bx)}×${df2(x.By)}×${df2(x.t)} ม.`, mark: x.mark || '', score: o.r.AL + o.r.AS, cand: { dLong: o.p.dLong, sLong: o.p.sLong, dShort: o.p.dShort, sShort: o.p.sShort } });
  });
  piles.forEach(x => {   // M4b ก้อน 5: ฐานเข็มจัดชนิดตามจำนวนเข็ม ชนิดเข็ม และขนาดฐาน (ชื่อชนิดต่อเลข F กับฐานแผ่)
    const o = S.dsgPile[x.id]; if (!o || !o.r || !o.ok || !o.p) return;
    const r = o.r; px[x.id] = { x, o };
    fi.push({ id: x.id, cat: 'FP', size: `${r.n} ต้น ${r.pileInfo.code} · ${r.n === 3 ? 'สามเหลี่ยม ' + df2(r.side) : df2(r.Bx) + '×' + df2(r.By)}×${df2(o.p.t)} ม.`, mark: x.mark || '',
      score: r.n === 3 ? r.AL : (r.AL || 0) + (r.n === 1 ? (r.ARing || 0) : (r.AS || 0)), cand: dsgPileCand(r.n, o.p) });
  });
  const opt = { maxTypes: +G.maxTypes || 3, byMark: G.byMark !== false, assign: G.assign };
  const gc = DsgGroup.group(ci, (id, k) => dsgColChk(cx[id].x, cx[id].o, k), Object.assign({ merge: dsgColMerge }, opt)).map(g => Object.assign(g, { kind: 'col' }));
  const gb = DsgGroup.group(bi, (id, k) => dsgBeamChk(bx[id].x, bx[id].o, k), Object.assign({ merge: dsgBeamMerge, score: (k, its) => dsgBeamKg(k, bx[its[0].id].x.b, bx[its[0].id].x.h) }, opt)).map(g => Object.assign(g, { kind: 'beam' }));
  const gf = DsgGroup.group(fi, (id, k) => fx[id] ? dsgFootChk(fx[id].x, fx[id].o, k) : dsgPileChk(px[id].x, px[id].o, k),
    Object.assign({ merge: ks => ks[0].dLong !== undefined ? dsgFootMerge(ks) : dsgPileMerge(ks), prefix: { FP: 'F' } }, opt)).map(g => Object.assign(g, { kind: g.cat === 'FP' ? 'pile' : 'foot' }));
  for (const g of [...gb, ...gc, ...gf]) {   // ตรวจเหล็กในแบบ (เส้นทาง ก.)
    const texts = new Set(), bad = []; let n = 0;
    for (const id of g.ids) {
      const e = (g.kind === 'col' ? cx : g.kind === 'beam' ? bx : g.kind === 'pile' ? px : fx)[id], dc = dsgDrawCand(g.kind, e.x); if (!dc) continue;
      n++; texts.add(dc.text);
      if (!dc.lays.some(l => (g.kind === 'col' ? dsgColChk(e.x, e.o, l) : g.kind === 'beam' ? dsgBeamChk(e.x, e.o, l) : g.kind === 'pile' ? dsgPileChk(e.x, e.o, l) : dsgFootChk(e.x, e.o, l)).ok)) bad.push(id);
    }
    g.draw = n ? { n, text: [...texts].join(' / '), bad } : null;
  }
  const notIn = beams.filter(x => !bx[x.id] && S.dsgOut[x.id] && S.dsgOut[x.id].rebar).map(x => x.id).concat(cols.filter(x => !cx[x.id] && S.dsgCol[x.id] && S.dsgCol[x.id].r).map(x => x.id).concat(foots.filter(x => !fx[x.id] && S.dsgFoot[x.id] && S.dsgFoot[x.id].r).map(x => x.id)));
  piles.filter(x => !px[x.id] && S.dsgPile[x.id] && S.dsgPile[x.id].r).forEach(x => notIn.push(x.id));
  // 7a-2 ก้อน 2: ทุกชิ้นมีชนิด (Earth 30 พ.ย.) — ชิ้นที่ไม่ผ่าน/ไม่มีแรงเข้าชนิดชื่อเดียวกันในแบบ (g.extra) หรือชนิดใหม่ตามชื่อ/ขนาด (ไม่มีเหล็กของชนิด)
  const groups = [...gb, ...gc, ...gf], all = { beam: {}, col: {}, foot: {}, pile: {} };
  beams.forEach(x => { all.beam[x.id] = x; }); cols.forEach(x => { all.col[x.id] = x; }); foots.forEach(x => { all.foot[x.id] = x; }); piles.forEach(x => { all.pile[x.id] = x; });
  const inG = new Set(groups.flatMap(g => g.ids)), addX = (kind, cat, x, size) => {
    if (inG.has(x.id)) return;
    const nm = G.assign[x.id] || (G.byMark !== false && x.mark ? x.mark : `${GRP_CAT_TH[cat] || cat} ${size}`);
    let g = groups.find(y => y.kind === kind && y.name === nm);
    if (!g) { g = { name: nm, kind, cat, size, sizes: [size], ids: [], extra: [], util: {}, fails: [], cand: null, gov: null, pseudo: true, fromMark: !!x.mark && nm === x.mark }; groups.push(g); }
    (g.extra = g.extra || []).push(x.id);
  };
  const mem2 = mem, supN2 = supN;
  beams.forEach(x => addX('beam', x.kind === 'tie_beam' ? 'GB' : 'B', x, `${df2(x.b * 100, 0)}×${df2(x.h * 100, 0)} ซม.`));
  cols.forEach(x => { const mm = mem2[x.id]; addX('col', mm && (supN2.has(mm.i) || supN2.has(mm.j)) ? 'PD' : 'C', x, `${df2(x.Bx, 0)}×${df2(x.By, 0)} ซม.`); });
  foots.forEach(x => addX('foot', 'F', x, `${df2(x.Bx)}×${df2(x.By)}×${df2(x.t)} ม.`));
  piles.forEach(x => addX('pile', 'FP', x, `${df2(x.Bx)}×${df2(x.By)}×${df2(x.t)} ม.`));
  S.dsgGrp = { groups, bx, cx, fx, px, notIn, all };
  return S.dsgGrp;
}
function grpRebarText(g) {
  const fy = +dsg().crit.fy, k = g.cand;
  if (!k) return '<span class="hint">- (ไม่มีชิ้นที่ออกแบบผ่าน)</span>';
  if (g.kind === 'beam') return rbText(k, fy);
  if (g.kind === 'col') { const e = S.dsgGrp.cx[g.gov], nT = e ? dsgColNTie(e.x, k) : 1; return `${k.nX + k.nY - 4}-${RcWsd.barName(k.dMain, fy)} · ปลอก ${colTieText(Object.assign({}, k, { nTie: nT }))}`; }
  if (g.kind === 'pile') { const e = S.dsgGrp.px[g.gov], o = e.o, r = dsgPileChk(e.x, o, k).r; const q = Object.assign({}, o.p, k); return pileRbText(Object.assign({ r, p: q }, pileRebar(r, q)), fy); }
  const e = S.dsgGrp.fx[g.gov], r = dsgFootChk(e.x, e.o, k).r;
  return `แนว x ${r.nL}-${RcWsd.barName(k.dLong, fy)} @${+(+k.sLong).toFixed(3)} · แนว y ${r.nS}-${RcWsd.barName(k.dShort, fy)} @${+(+k.sShort).toFixed(3)}`;
}
function grpCard() {
  const G = dsgGrpOpt(), R = S.dsgGrp; if (!R || !R.groups.length) return '';
  const names = kind => R.groups.filter(g => g.kind === kind).map(g => g.name);
  const D = dsg(), P = D.pick || {};
  const rows = R.groups.map(g => {
    const uv = Object.values(g.util), umax = uv.length ? Math.max(...uv) : null, key = dsgPickKey(g), pk = P[key] && P[key].on, open = D.pickOpen === key;
    const mv = id => `<select data-gmove="${esc(id)}" title="ย้ายไปชนิด">${[`<option value="">${G.assign[id] ? 'คืนอัตโนมัติ' : '⇄'}</option>`].concat(names(g.kind).map(nm => `<option value="${esc(nm)}" ${G.assign[id] === nm ? 'selected' : ''}>${esc(nm)}</option>`), ['<option value="__new">+ ชนิดใหม่…</option>']).join('')}</select>`;
    const chipsX = (g.extra || []).map(id => `<span class="grp-chip grp-x" title="ออกแบบไม่ผ่าน/ไม่มีแรง">${esc(id)} <span class="hint">ไม่ผ่าน/ไม่มีแรง</span>${mv(id)}</span>`).join(' ');
    const chips = g.ids.map(id => `<span class="grp-chip">${esc(id)}${id === g.gov ? ' ★' : ''} <span class="hint">${df2(g.util[id], 2)}</span><select data-gmove="${esc(id)}" title="ย้ายไปชนิด">${[`<option value="">${G.assign[id] ? 'คืนอัตโนมัติ' : '⇄'}</option>`].concat(names(g.kind).map(nm => `<option value="${esc(nm)}" ${G.assign[id] === nm ? 'selected' : ''}>${esc(nm)}</option>`), ['<option value="__new">+ ชนิดใหม่…</option>']).join('')}</select></span>`).join(' ');
    const dr = g.draw ? (g.draw.bad.length ? `<span class="warnline">${esc(g.draw.text)} — ไม่พอ ${g.draw.bad.length}/${g.draw.n} ชิ้น: ${esc(g.draw.bad.join(', '))}</span>` : `${esc(g.draw.text)} <span class="pill ok">พอ ${g.draw.n} ชิ้น</span>`) : '<span class="hint">-</span>';
    const pres = g.pickRes || {}, pv = Object.values(pres).filter(Boolean), pbad = pv.filter(v => !v.ok).length;
    const pkTxt = pk ? `<span class="dsg-src">ลง BOQ: <b>เลือกเอง</b> ${pv.length ? (pbad ? `<span class="pill err">ไม่ผ่าน ${pbad}/${pv.length}</span>` : `<span class="pill ok">ผ่าน ${pv.length} ชิ้น</span>`) : ''}</span>` : '';
    return `<tr><td class="c-name"><b>${esc(g.name)}</b>${g.fromMark ? ' <span class="src">ตามแบบ</span>' : g.fixed ? ' <span class="src">ตั้งเอง</span>' : ''}<button class="btn small dsg-pkbtn${pk ? '' : ' ghost'} no-print" data-pkopen="${esc(key)}" title="เลือกเหล็กเองทั้งชนิด">${pk ? 'เลือกเอง' : 'เลือกเหล็ก'} ${open ? '▴' : '▾'}</button></td><td>${GRP_CAT_TH[g.cat] || g.cat}</td><td>${esc(g.size)}${g.sizes.length > 1 ? '<span class="warnline">ขนาดไม่เท่ากันในชนิดเดียวกัน</span>' : ''}</td><td class="r">${g.ids.length + (g.extra || []).length}</td>
      <td class="dsg-rb">${grpRebarText(g)}${g.merged ? '<span class="hint">รวมรายส่วน (ไม่มีแบบของชิ้นใดผ่านทุกชิ้น)</span>' : ''}${g.fails.length ? `<span class="warnline">ไม่ผ่าน: ${esc(g.fails.join(', '))} — แยกชนิดหรือเพิ่มเหล็ก</span>` : ''}${pkTxt}</td><td class="r">${umax === null ? '-' : df2(umax, 2)}</td><td class="dsg-rb">${dr}</td><td class="grp-ids">${chips}${chipsX ? ' ' + chipsX : ''}</td></tr>${open ? dsgPickRow(g) : ''}`;
  }).join('');
  return `<div class="card"><h2>ชนิดคาน/เสา/ตอม่อ/ฐานราก (จัดกลุ่ม) <span class="hint">${R.groups.length} ชนิด</span></h2>
    <p class="hint">ออกแบบแต่ละชิ้นจากแรงของตัวเองก่อน แล้วจัดเป็นชนิด · ชิ้นที่มีชื่อในแบบ (เช่น B1, C1, F2) ใช้ชื่อในแบบเป็นกลุ่ม และตรวจว่าเหล็กในแบบพอทุกชิ้นไหม · ไม่มีชื่อ = ตามขนาดเดียวกัน แบ่งตามปริมาณเหล็กไม่เกินจำนวนชนิดที่ตั้ง ให้เหล็กเผื่อรวมน้อยสุด · เหล็กของชนิด = แบบที่เหล็กน้อยสุดซึ่งผ่านทุกชิ้นในชนิด (★ = ชิ้นที่คุม · ตัวเลขข้างชื่อชิ้น = อัตราส่วนใช้งานเมื่อใช้เหล็กของชนิด)</p>
    <div class="grp-opt"><label>จำนวนชนิดสูงสุดต่อกลุ่มขนาด <input data-grp="maxTypes" inputmode="numeric" value="${esc(G.maxTypes)}"></label>
      <label class="ck"><input type="checkbox" data-grp="byMark" ${G.byMark !== false ? 'checked' : ''}> ใช้ชื่อชนิดในแบบเป็นกลุ่ม</label>
      <label class="ck"><input type="checkbox" data-grp="apply" ${G.apply ? 'checked' : ''}> เขียนเหล็กลงโมเดลตามชนิด (ชนิดที่ผ่านทุกชิ้น)</label></div>
    <div class="table-wrap"><table class="boq dsg-tab"><tr><th>ชนิด</th><th>หมวด</th><th>ขนาด</th><th>จำนวน</th><th>เหล็กของชนิด</th><th>ใช้งานสูงสุด</th><th>เหล็กในแบบ</th><th>ชิ้น (ย้ายชนิดได้)</th></tr>${rows}</table></div>
    <p class="hint">ชิ้นที่ออกแบบไม่ผ่านหรือยังไม่มีแรง อยู่ในชนิดตามชื่อในแบบ/ขนาด (ป้าย "ไม่ผ่าน/ไม่มีแรง") เพื่อเลือกเหล็กเองได้ · กด "เลือกเหล็ก ▾" ที่ชื่อชนิด = ใช้เหล็กที่เลือกแทนเหล็กตามแบบทุกชิ้นในชนิด${hb('rbPick')}</p>
  </div>`;
}

// ------------------------------------------------------------------ ฐานชิดเขต + คานยึดฐาน (Neo ชีต Strapf)
function dsgSrCrit(fcp) { const c = dsg().crit, cr = RcWsd.criteria({ fcp, F: +c.F, mode: +c.mode, fy: +c.fy, fyv: +c.fyv }); return { cr, C: { fcp, fs: cr.main.fs, fsv: cr.stir.fs, k: cr.main.k, j: cr.main.j, R: cr.main.R } }; }
function dsgStrapRun(e, i) {
  const c = dsg().crit, m = S.model, N = Object.fromEntries((m.nodes || []).map(n => [n.id, n])), sup = Object.fromEntries((m.supports || []).map(f => [f.id, f]));
  const ne = N[sup[e.id].node] || {}, ni = N[sup[i.id].node] || {}, dx = ni.x - ne.x, dy = ni.y - ne.y, L = Math.hypot(dx, dy), ax = Math.abs(dx) >= Math.abs(dy);
  const ie = dsgFootInput(e), ii = dsgFootInput(i);
  if (!(+c.qa > 0)) return { need: 'ใส่ qa ในเกณฑ์ออกแบบ' };
  if (!(ie.f.P > 0) || !(ii.f.P > 0)) return { need: 'ใส่แรง P ทั้งสองฐาน' };
  const tie = (m.members || []).find(b => b.type === 'tie_beam' && [[b.i, b.j], [b.j, b.i]].some(([a, z]) => N[a] && N[z] && Math.hypot(N[a].x - ne.x, N[a].y - ne.y) < 0.05 && Math.hypot(N[z].x - ni.x, N[z].y - ni.y) < 0.05));
  const sec = tie && (m.sections || []).find(s => s.id === tie.section), bb = sec && sec.b ? sec.b : 0.25, hb = sec && sec.h ? sec.h : 0.5;
  const { cr, C } = dsgSrCrit(e.fcp);
  const p = { L, bxe: ax ? e.by : e.bx, lxe: ax ? e.bx : e.by, P1: ie.f.P, bxi: ax ? i.by : i.bx, lxi: ax ? i.bx : i.by, P2: ii.f.P,
    Lxe: ax ? e.Bx : e.By, Lye: ax ? e.By : e.Bx, te: e.t, Lxi: ax ? i.Bx : i.By, ti: i.t, bb, hb, qa: +c.qa, cov: +c.ftCov };
  const d = StrapRet.strapDesign(p, C, { dias: [...new Set((c.ftDias || []).map(Number).concat([20, 25]))] }), r = d.r, q = d.p, fy = +c.fy, bn = x => RcWsd.barName(x, fy);
  const nT = Math.trunc(r.AsT / ((Math.PI * (q.dT * 0.1) ** 2) / 4)) + 1;
  const extRb = ax ? { bars_y: [r.fe.n, q.dFe], bars_x: [nT, q.dT] } : { bars_x: [r.fe.n, q.dFe], bars_y: [nT, q.dT] };
  const res = { r, ok: d.ok, error: d.error || '', d, p: q, crit: cr, e, i, L, ax, beamId: tie ? tie.id : null, beamSec: [bb, hb] };
  res.beamRebar = { top: [r.nTop, q.dTop], bot: [r.nBot, q.dBot], stirrup: [q.dSt, r.sSt, r.sSt] };
  const note = d.ok ? '' : d.error;
  res.ext = { r, ok: d.ok, error: note, strap: res, crit: cr, rebar: extRb, label: 'ฐานชิดเขต (Strap)', text: `ชิดเขต: ${r.fe.n}-${bn(q.dFe)} ตั้งฉากคาน · ${nT}-${bn(q.dT)} @${r.sT} ตามแนวคาน`, inp: dsgFootInput(e) };
  res.int = { r, ok: d.ok, error: note, strap: res, crit: cr, rebar: { bars_x: [r.fi.n, q.dFi], bars_y: [r.fi.n, q.dFi] }, label: 'ฐานใน (Strap)', text: `ฐานใน: ${r.fi.n}-${bn(q.dFi)} สองทาง`, inp: dsgFootInput(i) };
  return res;
}
/** รูปฐานชิดเขต (7e): แปลน 2 ฐาน + คานยึด + แนวเขต · รูปตัดตามยาวคาน · หน้าตัดคาน · ระดับหลังคานจากคานคอดินในโมเดล (ไม่พบ = คานวางบนหลังฐาน) */
function strapFigs(o) {
  if (typeof RcFig === 'undefined' || !RcFig.strapPlan || !o || !o.r || !o.p) return '';
  const r = o.r, q = o.p, m = S.model || {}, N = Object.fromEntries((m.nodes || []).map(n => [n.id, n])), sup = Object.fromEntries((m.supports || []).map(f => [f.id, f]));
  const se = sup[o.e.id] || {}, si = sup[o.i.id] || {}, GL = (+se.bottom || 0) + o.e.Df, tie = o.beamId && (m.members || []).find(b => b.id === o.beamId);
  const zb = tie && N[tie.i] && N[tie.j] ? Math.max(N[tie.i].z, N[tie.j].z) - GL : Math.max(-o.e.Df + q.te, -o.i.Df + q.ti) + q.hb;
  const nT = Math.trunc(r.AsT / ((Math.PI * (q.dT * 0.1) ** 2) / 4)) + 1, c = dsg().crit;
  const f = { L: q.L, lxe: q.lxe, bxe: q.bxe, lxi: q.lxi, bxi: q.bxi, Lxe: q.Lxe, Lye: q.Lye, te: q.te, Lxi: q.Lxi, ti: q.ti, Dfe: o.e.Df, Dfi: o.i.Df, bb: q.bb, hb: q.hb, zb,
    cov: q.cov || +c.ftCov, bcov: +c.cov, nFe: r.fe.n, dFe: q.dFe, nT, dT: q.dT, sT: r.sT, nFi: r.fi.n, dFi: q.dFi, nTop: r.nTop, dTop: q.dTop, nBot: r.nBot, dBot: q.dBot, dSt: q.dSt, sSt: r.sSt, Ld: r.Ld,
    sand: se.sand !== undefined ? +se.sand : 0.05, lean: se.lean !== undefined ? +se.lean : 0.05, fy: o.crit.fy, markE: o.e.mark || o.e.id, markI: o.i.mark || o.i.id, rn: ftRing(c).n, rd: ftRing(c).d };
  const sec = RcFig.beamSec({ b: q.bb, h: q.hb, cov: +c.cov, stirD: q.dSt, sets: 1, tens: [{ main: { n: r.nTop, d: q.dTop } }], comp: [{ main: { n: r.nBot, d: q.dBot } }], tensTop: true, fy: o.crit.fy, title: 'หน้าตัดคานยึดฐาน', stir: `ปลอก ${tieName(q.dSt)} @${df2(r.sSt, 2)}` });
  return `<div class="rc-figbox">${RcFig.strapPlan(f)}</div><div class="rc-figbox">${RcFig.strapElev(f)}${sec}</div>`;
}
function strapReport(o) {
  const r = o.r, q = o.p, C = o.crit, fy = C.fy, pj = S.boq.project || {}, bn = d => RcWsd.barName(d, fy);
  const row = (a, eq, v, u = '', tag = '') => `<tr><td>${a}</td><td class="eq">${eq}</td><td class="r">${v}</td><td>${u}</td><td>${tag}</td></tr>`;
  const ck = k => (r.checks.find(c => c.code === k) || {}).ok;
  return `<div class="card dsg-rep"><div class="dsg-head"><b>การออกแบบฐานรากชิดเขต (Strap footing, WSD)</b> · ${esc(dsgPjName(pj))}<br>ฐานชิดเขต <b>${esc(o.e.mark)}</b> (${esc(o.e.id)}) ยึดกับฐาน <b>${esc(o.i.mark)}</b> (${esc(o.i.id)}) · คาน${o.beamId ? ' ' + esc(o.beamId) : 'ยึดฐาน (ไม่พบในโมเดล — ใช้ขนาดตั้งต้น)'}</div>
    <h4>1. ข้อมูล</h4><table class="dsg-calc">
      ${row("f'c / fs / R", C.main.grade, `${df2(C.fcp, 0)} / ${df2(C.main.fs, 0)} / ${df2(C.main.R, 3)}`, 'ksc')}${row('ระยะเสา L', '', df2(q.L), 'ม.')}
      ${row('P เสาริม / เสาใน', '', `${df2(q.P1, 0)} / ${df2(q.P2, 0)}`, 'กก.')}${row('qa', '', df2(q.qa, 0), 'กก./ตร.ม.')}
      ${row('ฐานริม (ตามคาน × ตั้งฉาก × หนา)', '', `${df2(q.Lxe)} × ${df2(q.Lye)} × ${df2(q.te)}`, 'ม.')}${row('ฐานใน', '', `${df2(q.Lxi)} × ${df2(q.Lxi)} × ${df2(q.ti)}`, 'ม.')}
      ${row('คานยึดฐาน', 'b × h', `${df2(q.bb)} × ${df2(q.hb)}`, 'ม.')}
    </table>
    <h4>2. แรงปฏิกิริยาและแรงดันดิน</h4><table class="dsg-calc">
      ${row('น้ำหนักรวม', '1.1(P1 + P2)', df2(r.Ptot, 0), 'กก.')}${row('ศูนย์ถ่วงแรง', 'P2·L/(P1+P2) + เสา/2', df2(r.xc, 3), 'ม.')}
      ${row('R ฐานริม', 'ΣP·(xi − xc)/(xi − Lx/2)', df2(r.Re, 0), 'กก.')}${row('q ฐานริม', 'R/(Lx·Ly) ≤ qa', df2(r.qe, 0), 'กก./ตร.ม.', okTag(ck('qe')))}
      ${row('R ฐานใน', 'ΣP·(xc − Lx/2)/(xi − Lx/2)', df2(r.Ri, 0), 'กก.')}${row('q ฐานใน', 'R/A ≤ qa', df2(r.qi, 0), 'กก./ตร.ม.', okTag(ck('qi')))}
    </table>
    <h4>3. คานยึดฐาน</h4><table class="dsg-calc">
      ${row('M สูงสุด', `ที่ x = P1/w = ${df2(r.x0, 3)} ม.`, df2(Math.abs(r.Mb), 0), 'กก.-ม.')}${row('h ต้องการ', '√(M/(R·b)) + 5 ซม.', df2(r.hreq, 2), 'ม.', okTag(ck('hb')))}
      ${row('As บน', r.doubly ? 'เหล็กคู่' : 'M/(fs·j·d)', df2(r.AsTop, 2), 'ตร.ซม.', `${r.nTop}-${bn(q.dTop)}`)}${row('เหล็กล่าง', '', df2(r.AsBot, 2), 'ตร.ซม.', `${r.nBot}-${bn(q.dBot)}`)}
      ${row('ปลอก', `V = ${df2(Math.abs(r.Vb), 0)} กก. · vc = ${df2(r.vc, 2)}`, `RB${q.dSt} @${df2(r.sSt, 2)}`, 'ม.', ck('vb') === undefined ? '' : okTag(ck('vb')))}
    </table>
    <h4>4. ฐาน</h4><table class="dsg-calc">
      ${row('ฐานริม: M / d ต้องการ', 'แรงดันจริงของฐาน', `${df2(r.MeT, 0)} / ${r.dreqE}`, 'กก.-ม. / ซม.', okTag(ck('te')))}${row('เหล็กฐานริม (ตั้งฉากคาน)', `As ${df2(r.fe.As, 2)} · Σo ${df2(r.fe.per, 1)}`, `${r.fe.n}-${bn(q.dFe)}`, '')}
      ${row('เหล็กกันร้าวฐานริม', `ρ·b·t = ${df2(r.AsT, 2)}`, `${bn(q.dT)} @${r.sT}`, 'ม.')}
      ${row('ฐานใน: M / d ต้องการ', '', `${df2(r.MiT, 0)} / ${r.dreqI}`, 'กก.-ม. / ซม.', okTag(ck('ti')))}${row('เหล็กฐานใน (สองทาง)', `As ${df2(r.fi.As, 2)} · Σo ${df2(r.fi.per, 1)}`, `${r.fi.n}-${bn(q.dFi)}`, '')}
    </table>
    <h4>รูปขยาย ${hb('stFig')}</h4>${strapFigs(o)}
    <h4>สรุป ${okTag(o.ok)}</h4><p class="dsg-sum">${esc(o.ext.text)} · ${esc(o.int.text)} · คาน ${r.nTop}-${bn(q.dTop)} บน / ${r.nBot}-${bn(q.dBot)} ล่าง · ปลอก RB${q.dSt} @${df2(r.sSt, 2)}</p>${o.error ? `<p class="d-ng">${esc(o.error)}</p>` : ''}${o.beamId ? '' : '<p class="d-note">ไม่พบคานคอดินระหว่างสองเสาในโมเดล — เหล็กคานยังไม่ถูกเขียน</p>'}</div>`;
}

// ------------------------------------------------------------------ กำแพงกันดิน (Neo ชีต Retain)
function dsgRetainList() {
  const D = dsg(), mt = ((S.model || {}).materials || []).find(y => y.kind === 'concrete') || {};
  return (D.retainsManual || []).map(x => Object.assign({ fcp: RcWsd.fcCyl(mt), material: mt.id }, x));
}
function dsgRetainInput(x) {
  const u = (dsg().retains || {})[x.id] || {}, c = dsg().crit, v = (k, d) => u[k] !== undefined && u[k] !== '' ? +u[k] : d;
  return { Lw: v('Lw', 10), H: v('H', 3), Hs: v('Hs', 3), tw: v('tw', 0.25), tb: v('tb', 0.4), B1: v('B1', 0.8), B2: v('B2', 1.8), gam: v('gam', +c.gamma || 1800), q: v('q', 0), hw: v('hw', 0), phi: v('phi', 30), beta: v('beta', 0), mu: v('mu', 0.4), Df: v('Df', null),
    ws: v('ws', 2), wr: v('wr', 0), wz: v('wz', 0.15), gt: v('gt', 0.3), gg: v('gg', 0.3),
    rwt: ['L', 'pile'].includes(u.rwt) ? u.rwt : 'cant', t1: v('t1', null), pile: v('pile', 3), len: v('len', 6), cap: v('cap', 0), rows: v('rows', 2), at: v('at', 1), edge: v('edge', 0.3), s2: v('s2', null),
    fence: v('fence', 0), dn: v('dn', 4), dd: v('dd', 12) };
}
/** กำแพงชีต yut (Earth 2 ธ.ค. 2569): ชิดเขตรูป L ไม่มีปลายเท้า / บนเสาเข็ม 2 แถว — ผนังสอบ t1 → tw ด้านดิน
 *  h = ดินหลังเหนือหลังฐาน (Hs − tb) · น้ำ/ดินหน้า แปลงจากท้องฐานเป็นเหนือหลังฐาน · B2 = ฐานทั้งหมด (B1 = 0) */
const YUT_K = ['W', 'M', 'O', 'Z', 'H', 'B', 'T'], YUT_RB = { W: 'wall', M: 'mid', O: 'out', Z: 'horiz', H: 'heel', B: 'base', T: 'temp' };
const YUT_NM = { W: 'ด้านดิน', M: 'ด้านดินช่วงบน', O: 'ด้านนอก', Z: 'นอนผนัง', H: 'บนฐาน', B: 'ล่างฐาน', T: 'กันร้าวฐาน' };
/** ระยะทาบ/ฝัง (ม.) = max(0.007·fy·Ø, 30 ซม.) · fy > 4,200 ใช้ (0.0133fy − 24)Ø — สูตรเดียวกับเหล็กเดือยตอม่อ */
const dsgLap = (d, fy) => { const db = +d / 10; return Math.max(fy <= 4200 ? 0.007 * fy * db : (0.0133 * fy - 24) * db, 30) / 100; };
function dsgYutParams(inp, c) {
  const tw = +inp.tw, t1 = Math.min(inp.t1 > 0 ? +inp.t1 : tw, tw), tb = +inp.tb, p = { t1, tw, h: Math.max(0.1, +inp.Hs - tb), tf: tb, gam: +inp.gam, phi: +inp.phi, q: +inp.q || 0,
    hw: Math.max(0, (+inp.hw || 0) - tb), mu: +inp.mu, D: Math.max(0, (+inp.Df || 0) - tb), fy: +c.fy };
  if (inp.rwt === 'L') Object.assign(p, { C: Math.max(0.05, +inp.B2 - tw), qa: +c.qa });
  else { const Bf = +inp.B2, edge = +inp.edge; Object.assign(p, { Bf, edge, s2: inp.s2 > 0 ? +inp.s2 : Math.max(0.1, Bf - 2 * edge), at: +inp.at || 1, rows: 2, safe: +inp.cap, fence: +inp.fence || 0, nd: +inp.dn || 0, dd: +inp.dd || 12 }); }
  return p;
}
function dsgYutRun(x, inp) {
  const c = dsg().crit, L = inp.rwt === 'L';
  if (L && !(+c.qa > 0)) return { need: 'ใส่ qa ในเกณฑ์ออกแบบ', inp, yut: inp.rwt };
  if (!L && !(+inp.cap > 0)) return { need: 'ใส่กำลังรับน้ำหนักปลอดภัยของเข็ม (กก./ต้น)', inp, yut: inp.rwt };
  const { cr, C } = dsgSrCrit(x.fcp), P0 = dsgYutParams(inp, c), dias = [...new Set((c.ftDias || []).map(Number).concat([20, 25]))];
  const auto = (L ? StrapRet.retainLDesign : StrapRet.retainPileDesign)(P0, C, { dias }), pe = dsgElPick('retain', x.id);
  const base = { crit: cr, inp, yut: inp.rwt, auto, q: Object.assign({}, inp, { B1: 0 }), cov: +c.ftCov || 7.5 };
  if (pe) {
    const q = Object.assign({}, P0, { fix: true });
    Object.keys(auto.r.bars).forEach(k => { q['d' + k] = +pe['d' + k] || 12; q['s' + k] = +pe['s' + k] || 0; });
    const r = (L ? StrapRet.retainLCheck : StrapRet.retainPileCheck)(q, C), w = r.checks.filter(k => !k.ok).map(k => k.label);
    return Object.assign(base, { r, ok: r.ok, error: w.length ? 'ไม่ผ่าน: ' + [...new Set(w)].join(' · ') : '', d: { r, p: q, ok: r.ok, manual: true }, p: q, manual: true });
  }
  return Object.assign(base, { r: auto.r, ok: auto.ok, error: auto.error || '', d: auto, p: auto.p });
}
/** เหล็กกำแพง yut → rebar ของ .bm.json (บนเข็ม: ด้านดินตัดช่วงล่างที่ h/2 + ระยะทาบ · ช่วงบนเริ่ม h/2) */
function dsgYutRebar(o) {
  const q = o.q, fy = +o.crit.fy, hW = +q.H - +q.tb, rb = {};
  for (const k of Object.keys(o.r.bars)) { const b = o.r.bars[k]; if (!(b.s > 0)) continue; rb[YUT_RB[k]] = [b.d, b.s]; }
  if (o.yut === 'pile' && rb.wall && rb.mid) { const half = Math.round(hW / 2 * 1000) / 1000; rb.wall.push(Math.round((half + dsgLap(rb.wall[0], fy)) * 1000) / 1000); rb.mid.push(half); }
  return rb;
}
/** สเปกเข็มกำแพง → piles ของ .bm.json · เดือยยาว = ในฐาน (tb − หุ้ม) + ฝังในเข็ม max(0.007fy·Ø, 30 ซม.) (Earth 2 ธ.ค. 2569) */
function dsgYutPiles(o) {
  const inp = o.inp, pl = PileCap.pileOf(inp.pile), fy = +o.crit.fy, p = o.p, c = { ftCov: o.cov || dsg().crit.ftCov };
  const sp = { kind: pl.kind, type: pl.kind === 'bored' ? 'เข็มเจาะ ' + pl.code : pl.code, length: +inp.len, capacity: +inp.cap, rows: 2, s2: +(+p.s2).toFixed(3), at: +p.at, edge: +p.edge };
  sp.size = pl.w;   // ขนาดหน้าตัดเข็ม (เข็มเจาะ = ⌀ ใช้คิดราคาต่อต้น · เข็มตอก = ใช้วาด 3D v8.25)
  if (+p.nd > 0) sp.dowel = [+p.nd, +p.dd, Math.round(((+p.tf) - (+c.ftCov || 7.5) / 100 + dsgLap(p.dd, fy)) * 1000) / 1000];
  return sp;
}
const yutRbText = (o, fy) => Object.entries(o.r.bars).map(([k, b]) => `${YUT_NM[k]} ${RcWsd.barName(b.d, fy)} @${b.s}`).join(' · ');
/** ระบายน้ำกำแพงกันดิน (7e · Earth 29 พ.ย. 2569): รู PVC ⌀2" @ws ม. — แถว 1 สูงเหนือดินหน้า wz · ผนังโผล่เหนือดินหน้าเกิน 2 ม. (หรือเลือก 2 แถว) เพิ่มแถว 2 สูงขึ้น 1.00 ม. สลับครึ่งระยะ
 *  ดินหน้า = ระดับ Df เหนือท้องฐาน (ไม่ใส่ = หลังฐาน) · หินย่อย 3/4" หนา gt จากหลังส้นถึงใต้ผิวดินหลังกำแพง gg (ดินหลัง = Hs จากท้องฐาน) · ยาวท่อต่อรู = ความหนาผนัง */
function retainDrain(q, inp) {
  const zf = q.Df !== null && q.Df !== undefined && +q.Df > 0 ? Math.min(+q.Df, +q.Hs) : +q.tb, s = +inp.ws > 0 ? +inp.ws : 2, L = +q.Lw;
  const n1 = L >= 0.5 ? Math.max(1, Math.floor(L / s + 1e-9)) : 0, off = (L - (n1 - 1) * s) / 2, z1 = zf + (+inp.wz >= 0 ? +inp.wz : 0.15);
  const rows = +inp.wr === 1 || +inp.wr === 2 ? +inp.wr : (+q.H - zf > 2 + 1e-9 ? 2 : 1), z2 = z1 + 1, two = rows === 2 && z2 < +q.Hs - 0.05 && n1 > 1;
  const n2 = two ? n1 - 1 : 0, gh = Math.max(0, +q.Hs - (+inp.gg >= 0 ? +inp.gg : 0.3) - +q.tb), gt = +inp.gt >= 0 ? +inp.gt : 0.3;
  return { zf, s, n1, n2, n: n1 + n2, off, z1, z2: two ? z2 : null, rows: two ? 2 : 1, gt, gh: gt > 0 ? gh : 0, mat: 'PVC ชั้น 8.5', dia: '2"', gname: 'หินย่อย 3/4"' };
}
function dsgRetainRun(x) {
  const c = dsg().crit, inp = dsgRetainInput(x);
  if (inp.rwt !== 'cant') return dsgYutRun(x, inp);
  if (!(+c.qa > 0)) return { need: 'ใส่ qa ในเกณฑ์ออกแบบ', inp };
  const { cr, C } = dsgSrCrit(x.fcp);
  const P0 = Object.assign({}, inp, { qa: +c.qa }), auto = StrapRet.retainDesign(P0, C, { dias: [...new Set((c.ftDias || []).map(Number).concat([20, 25]))] }), pe = dsgElPick('retain', x.id);
  if (pe) {   // 7a-2 ก้อน 3: เลือกเหล็กเองรายกำแพง (ตรวจแบบ fix เดียวกับหน้าอย่างง่าย)
    const q = Object.assign({}, P0, { fix: true, dW: +pe.dW || 12, sW: +pe.sW || 0, dB: +pe.dB || 12, sB: +pe.sB || 0, dT: +pe.dT || 12, sT: +pe.sT || 0, dH: +pe.dH || 12, sH: +pe.sH || 0 });
    const r = StrapRet.retainCheck(q, C), w = r.checks.filter(k => !k.ok).map(k => k.label);
    return { r, ok: r.ok, error: w.length ? 'ไม่ผ่าน: ' + [...new Set(w)].join(' · ') : '', d: { r, p: q, ok: r.ok, manual: true }, p: q, crit: cr, inp, manual: true, auto };
  }
  const d = auto;
  return { r: d.r, ok: d.ok, error: d.error || '', d, p: d.p, crit: cr, inp };
}
function retainCard(retains) {
  const D = dsg(), c = D.crit, bn = d => RcWsd.barName(d, +c.fy);
  const dn = retains.filter(x => S.dsgRetain[x.id] && S.dsgRetain[x.id].r), pass = dn.filter(x => S.dsgRetain[x.id].ok).length;
  return `<div class="card"><h2>กำแพงกันดิน <span class="hint">${dn.length}/${retains.length} · ผ่าน ${pass}</span></h2>
    <p class="hint">H = ความสูงรวมฐาน · Hs = ความสูงดิน · B1 = ปลายเท้า · B2 = ส้น (รวมความหนาผนัง · ชิดเขต/บนเข็ม = ความกว้างฐานทั้งหมด) · ผนังหนา = ล่าง (ผนังสอบใส่ความหนาบน t1) · ใช้ qa และหน่วยน้ำหนักดินจากเกณฑ์ออกแบบ · เขียนลงโมเดลแล้ว ปร.1 มีคอนกรีต ไม้แบบ เหล็ก${retains.some(x => (S.dsgRetain[x.id] || {}).yut === 'pile') ? ' และเสาเข็ม' : ''}ของกำแพง</p>
    <div class="btn-row"><button class="btn small" id="dsg-rw-add">+ เพิ่มกำแพงกันดิน</button></div>
    ${retains.length ? `<div class="table-wrap"><table class="boq dsg-tab"><tr><th>กำแพง</th><th>ยาว (ม.)</th><th>H / Hs (ม.)</th><th>ผนัง / ฐาน หนา (ม.)</th><th>B1 / B2 (ม.)</th><th>เหล็กเสริม</th><th></th></tr>
    ${retains.map(x => {
      const o = S.dsgRetain[x.id], u = (D.retains || {})[x.id] || {}, inp = dsgRetainInput(x);
      const cell = (k, cls = '') => `<input class="price ${cls}${u[k] !== undefined && u[k] !== '' ? ' ov' : ''}" data-wf="${k}" inputmode="decimal" value="${esc(inp[k] === null ? '' : inp[k])}" placeholder="-">`;
      const pos = k => `<input class="price sm${u[k] !== undefined ? ' ov' : ''}" data-wf="${k}" inputmode="decimal" value="${u[k] !== undefined ? esc(u[k]) : ''}" placeholder="-">`;
      const yt = inp.rwt !== 'cant', sl = D.sel === 'rw:' + x.id ? 'sel' : '', optT = (v, t) => `<option value="${v}"${inp.rwt === v ? ' selected' : ''}>${t}</option>`;
      return `<tr class="row ${sl}" data-rw="${esc(x.id)}"><td class="c-name"><b>${esc(x.mark)}</b> <span class="hint">เพิ่มเอง</span> <button class="btn small" data-rwdel="${esc(x.id)}">ลบ</button></td>
        <td data-l="ยาว (ม.)">${cell('Lw')}</td><td data-l="H / Hs (ม.)"><div class="dsg-cant">${cell('H', 'sm')} / ${cell('Hs', 'sm')}</div></td>
        <td data-l="ผนัง / ฐาน หนา (ม.)"><div class="dsg-cant">${cell('tw', 'sm')} / ${cell('tb', 'sm')}</div></td><td data-l="B1 / B2 (ม.)"><div class="dsg-cant">${yt ? '<span class="hint">0</span>' : cell('B1', 'sm')} / ${cell('B2', 'sm')}</div></td>
        <td class="dsg-rb">${o.r && o.yut ? esc(yutRbText(o, +c.fy)) + (o.yut === 'pile' ? `<br><span class="hint">เข็ม ${2 * (Math.ceil(+o.q.Lw / +o.p.at - 1e-9) + 1)} ต้น · P max ${df2(o.r.Pmax, 0)} / ${df2(+o.p.safe, 0)} กก./ต้น</span>` : '') + (o.error ? `<span class="warnline">${esc(o.error)}</span>` : '')
          : o.r ? `ผนัง ${bn(o.p.dW)} @${o.r.sW} · ฐาน ${bn(o.p.dB)} @${o.r.sB}${o.r.sH ? ` · บนส้น ${bn(o.p.dH || o.p.dB)} @${o.r.sH}` : ''} · กันร้าว ${bn(o.p.dT)} @${o.r.sT}` + (o.error ? `<span class="warnline">${esc(o.error)}</span>` : '') : `<span class="hint">${esc(o.need || '')}</span>`}</td>
        <td>${o.r ? (o.ok ? '<span class="pill ok">ผ่าน</span>' : '<span class="pill err">ไม่ผ่าน</span>') : ''}</td></tr>
        <tr class="row pc-sub ${sl}" data-rw="${esc(x.id)}"><td class="c-name hint">ชนิด${hb('rwYut')}</td><td colspan="6" data-l="ชนิด"><div class="dsg-bored">
          <span class="g"><select data-wf="rwt">${optT('cant', 'แบบยื่น (มีปลายเท้า)')}${optT('L', 'ชิดเขต รูป L ไม่มีปลายเท้า')}${optT('pile', 'บนเสาเข็ม 2 แถว')}</select></span>
          ${yt ? `<span class="g">ผนังหนาบน t1 ${cell('t1', 'sm')} ม. (ว่าง = เท่าล่าง)</span><span class="hint">ผนังชิดแนวเขต ผนังสอบด้านดิน · ตรวจ X ≥ B/3 และ q min ≥ 0 ตามชีต yut</span>` : ''}</div></td></tr>
        ${inp.rwt === 'pile' ? `<tr class="row pc-sub ${sl}" data-rw="${esc(x.id)}"><td class="c-name hint">เสาเข็ม</td><td colspan="6" data-l="เสาเข็ม"><div class="dsg-bored">
          <span class="g"><select data-wf="pile">${PileCap.PILES.map(y => `<option value="${y.id}"${+inp.pile === y.id ? ' selected' : ''}>${y.name}</option>`).join('')}</select> ยาว ${cell('len', 'sm')} ม.</span>
          <span class="g">รับ ${cell('cap')} กก./ต้น</span><span class="g">@ ตามยาว ${cell('at', 'sm')} ม.</span><span class="g">ขอบถึงศูนย์เข็ม ${cell('edge', 'sm')} ม.</span>
          <span class="g">ระยะ 2 แถว ${cell('s2', 'sm')} ม. (ว่าง = B2 − 2 ขอบ)</span><span class="g">เดือย ${cell('dn', 'sm')}-DB ${cell('dd', 'sm')}</span><span class="g">รั้วบล็อกบนกำแพงสูง ${cell('fence', 'sm')} ม.</span></div></td></tr>` : ''}
        <tr class="row pc-sub ${sl}" data-rw="${esc(x.id)}"><td class="c-name hint">ดิน/น้ำ</td><td colspan="6" data-l="ดิน/น้ำ"><div class="dsg-bored">
          <span class="g">γ ${cell('gam', 'sm')} กก./ลบ.ม.</span><span class="g">น้ำหนักบนดิน ${cell('q', 'sm')} กก./ตร.ม.</span><span class="g">น้ำสูง ${cell('hw', 'sm')} ม.</span>
          <span class="g">φ ${cell('phi', 'sm')}°</span><span class="g">ดินถมเอียง β ${cell('beta', 'sm')}°</span><span class="g">μ ${cell('mu', 'sm')}</span></div></td></tr>
        <tr class="row pc-sub ${D.sel === 'rw:' + x.id ? 'sel' : ''}" data-rw="${esc(x.id)}"><td class="c-name hint">ตำแหน่ง</td><td colspan="6" data-l="ตำแหน่ง"><div class="dsg-bored">
          <span class="g">จุดเริ่ม x ${pos('px')} y ${pos('py')} ม.</span>
          <span class="g">ทิศ <select data-wf="dir">${['+X', '-X', '+Y', '-Y'].map(d => `<option${(u.dir || '+X') === d ? ' selected' : ''}>${d}</option>`).join('')}</select></span>
          <span class="g">ดินอยู่ <select data-wf="soil"><option value="left"${u.soil !== 'right' ? ' selected' : ''}>ซ้าย</option><option value="right"${u.soil === 'right' ? ' selected' : ''}>ขวา</option></select></span>
          <span class="g">ท้องฐานลึกจาก GL ${cell('Df', 'sm')} ม.</span>
          <span class="hint">จุดเริ่ม = ปลายแนวหน้าผนัง (ฝั่งไม่มีดิน) · ซ้าย/ขวา มองตามทิศ · ไม่ใส่ตำแหน่ง = ไม่แสดง 3D · ไม่ใส่ความลึก = ไม่คิดงานขุด</span></div></td></tr>
        <tr class="row pc-sub ${D.sel === 'rw:' + x.id ? 'sel' : ''}" data-rw="${esc(x.id)}"><td class="c-name hint">ระบายน้ำ${hb('rwDrain')}</td><td colspan="6" data-l="ระบายน้ำ"><div class="dsg-bored">
          <span class="g">รู PVC ⌀2" @ ${cell('ws', 'sm')} ม.</span>
          <span class="g">แถว <select data-wf="wr"><option value=""${!u.wr ? ' selected' : ''}>อัตโนมัติ</option><option value="1"${+u.wr === 1 ? ' selected' : ''}>1 แถว</option><option value="2"${+u.wr === 2 ? ' selected' : ''}>2 แถวสลับ</option></select></span>
          <span class="g">แถวล่างสูงเหนือดินหน้า ${cell('wz', 'sm')} ม.</span>
          <span class="g">หินย่อย 3/4" หนา ${cell('gt', 'sm')} ม. (0 = ไม่มี)</span><span class="g">เว้นใต้ผิวดินหลัง ${cell('gg', 'sm')} ม.</span>
          ${o && o.r ? (() => { const qq = o.yut ? o.q : o.p, dr = retainDrain(qq, inp); return `<span class="hint">${dr.n} รู (${dr.rows} แถว) · หิน ${df2(dr.gt * dr.gh * qq.Lw, 2)} ลบ.ม.</span>`; })() : ''}</div></td></tr>` + dsgElPickRow('retain', x, o, 7);
    }).join('')}</table></div>` : '<p class="hint">ยังไม่มีกำแพงกันดิน — กดเพิ่ม</p>'}
  </div>`;
}
/** รูปกำแพงกันดิน (7e): รูปตัด + รูปด้านหน้าแสดงตำแหน่งรูระบายน้ำ */
function retainFigs(x, o) {
  if (o && o.yut) return yutFigs(x, o);
  if (typeof RcFig === 'undefined' || !RcFig.retainSec || !o || !o.r || !o.p) return '';
  const q = o.p, r = o.r, dr = retainDrain(q, o.inp || dsgRetainInput(x));
  const c = { H: q.H, Hs: q.Hs, tw: q.tw, tb: q.tb, B1: q.B1, B2: q.B2, hw: q.hw, zf: dr.zf, Lw: q.Lw, cov: 7.5, dW: q.dW, sW: r.sW, dB: q.dB, sB: r.sB, dT: q.dT, sT: r.sT, dH: r.sH ? q.dH || q.dB : 0, sH: r.sH || 0,
    sand: (o.lay || {}).sand || 0.05, lean: (o.lay || {}).lean || 0.05, dr, fy: o.crit.fy, mark: x.mark, beta: q.beta, q: q.q };
  return RcFig.retainSec(c) + RcFig.retainElev(c);
}
function retainReport(x, o) {
  if (!x || !o || !o.r) return '';
  if (o.yut) return yutReport(x, o);
  const r = o.r, q = o.p, C = o.crit, fy = C.fy, pj = S.boq.project || {}, bn = d => RcWsd.barName(d, fy);
  const row = (a, eq, v, u = '', tag = '') => `<tr><td>${a}</td><td class="eq">${eq}</td><td class="r">${v}</td><td>${u}</td><td>${tag}</td></tr>`;
  const ck = k => (r.checks.find(c => c.code === k) || {}).ok;
  return `<div class="card dsg-rep"><div class="dsg-head"><b>การออกแบบกำแพงกันดิน (Cantilever retaining wall, WSD)</b> · ${esc(dsgPjName(pj))}<br>กำแพง <b>${esc(x.mark)}</b> ยาว ${df2(q.Lw)} ม.</div>
    <h4>1. ข้อมูล</h4><table class="dsg-calc">
      ${row("f'c / fs / R", C.main.grade, `${df2(C.fcp, 0)} / ${df2(C.main.fs, 0)} / ${df2(C.main.R, 3)}`, 'ksc')}
      ${row('H / Hs / น้ำ', '', `${df2(q.H)} / ${df2(q.Hs)} / ${df2(q.hw)}`, 'ม.')}${row('ผนัง / ฐาน หนา', '', `${df2(q.tw)} / ${df2(q.tb)}`, 'ม.')}${row('ปลายเท้า B1 / ส้น B2', '', `${df2(q.B1)} / ${df2(q.B2)}`, 'ม.', okTag(ck('B1') && ck('B2')))}
      ${row('γ / น้ำหนักบนดิน', '', `${df2(q.gam, 0)} / ${df2(q.q, 0)}`, 'กก./ลบ.ม. · กก./ตร.ม.')}${row('φ / β / μ', '', `${q.phi}° / ${q.beta}° / ${q.mu}`, '')}
      ${row('Ka', 'cosβ·(cosβ − √(cos²β − cos²φ))/(cosβ + √(…))', df2(r.Ka, 4), '')}
    </table>
    <h4>2. เสถียรภาพ</h4><table class="dsg-calc">
      ${row('น้ำหนักรวม W', 'ผนัง + ฐาน + ดิน + น้ำหนักบนดิน + น้ำ', df2(r.W, 0), 'กก./ม.')}${row('แรงผลัก F', 'ดิน + น้ำหนักบนดิน + น้ำ', df2(r.F, 0), 'กก./ม.')}
      ${row('พลิกคว่ำ', `MR ${df2(r.MR, 0)} / Mo ${df2(r.Mo, 0)}`, df2(r.FSo, 2), '≥ 2', okTag(ck('ot')))}
      ${row('เลื่อน', 'μ·W/F', df2(r.FSs, 2), '≥ 1.5', okTag(ck('slide')))}
      ${row('แรงดันดินใต้ฐาน', `x̄ = ${df2(r.xbar, 3)} ม. ${r.xbar < (q.B1 + q.B2) / 3 ? '(สามเหลี่ยม)' : '(สี่เหลี่ยมคางหมู)'}`, `${df2(r.qmax, 0)} / ${df2(r.qmin, 0)}`, 'กก./ตร.ม.', okTag(ck('bear')))}
    </table>
    <h4>3. ออกแบบ</h4><table class="dsg-calc">
      ${row('M ผนัง', 'ที่โคนผนัง', df2(r.Mw, 0), 'กก.-ม./ม.')}${row('ผนังหนา', 'd ต้องการ + 5 ซม.', df2(r.dW + 0.05, 2), 'ม.', okTag(ck('tw')))}
      ${row('M ปลายเท้า / ส้น', '', `${df2(r.Mtoe, 0)} / ${df2(r.Mheel, 0)}`, 'กก.-ม./ม.')}${row('ฐานหนา', 'max(H/12, d + 7.5 ซม.)', df2(Math.max(q.H / 12, r.dB + 0.075), 2), 'ม.', okTag(ck('tb')))}
      ${row('เฉือนส้นฐาน', "≤ 0.29√f'c", df2(Math.abs(r.v), 2), 'ksc', okTag(ck('v')))}
      ${row('As ผนัง', 'max(M/(fs·j·d), 0.0025·b·t)', df2(r.AsW, 2), 'ตร.ซม./ม.', `${bn(q.dW)} @${r.sW}`)}${row('As ฐาน (ล่าง)', 'max(M max/(fs·j·d), 0.0025·b·t)', df2(r.AsB, 2), 'ตร.ซม./ม.', `${bn(q.dB)} @${r.sB}`)}${r.sH ? row(`As บนส้น ${hb('rwHeel')}`, `max(M ส้น ${df2(r.MheelTop, 0)}/(fs·j·d), 0.0025·b·t) · วางตลอดฐาน`, df2(r.AsH, 2), 'ตร.ซม./ม.', `${bn(q.dH || q.dB)} @${r.sH}`) : ''}
      ${row('กันร้าว', '0.0025·b·t', df2(r.AsT, 2), 'ตร.ซม./ม.', `${bn(q.dT)} @${r.sT}`)}
      ${r.checks.filter(c => /^(as|s)[WBTH]$/.test(c.code)).map(c => row(c.code[0] === 'a' ? 'เหล็กเลือกเอง ' + c.label.replace(/^เหล็ก/, '') : c.label, c.code[0] === 'a' ? 'As จัดให้ = A·100/s' : 'ระยะ ≤ min(3t, 0.45) · ช่องว่าง ≥ max(db, 3 ซม.)', df2(c.val, c.code[0] === 'a' ? 2 : 3), c.unit, (c.code[0] === 'a' ? '≥ ' : '≤ ') + df2(c.lim, c.code[0] === 'a' ? 2 : 3) + ' ' + okTag(c.ok))).join('')}
    </table>
    ${(() => { const dr = retainDrain(q, o.inp || dsgRetainInput(x)); return `<h4>4. ระบายน้ำหลังกำแพง ${hb('rwDrain')}</h4><table class="dsg-calc">
      ${row('รูระบายน้ำ', `ท่อ ${dr.mat} ⌀ ${dr.dia} @${df2(dr.s)} ม. · ${dr.rows === 2 ? `2 แถวสลับ (${dr.n1} + ${dr.n2})` : '1 แถว'} · แถวล่างสูงจากท้องฐาน ${df2(dr.z1)} ม.`, `${dr.n} รู × ${df2(q.tw)} = ${df2(dr.n * q.tw)}`, 'ม.')}
      ${dr.gt > 0 ? row('หินกรองหลังผนัง', `${dr.gname} หนา ${df2(dr.gt)} × สูง ${df2(dr.gh)} (หลังส้นถึงใต้ผิวดินหลัง) × ยาว ${df2(q.Lw)}`, df2(dr.gt * dr.gh * q.Lw, 3), 'ลบ.ม.') : row('หินกรองหลังผนัง', 'ไม่มี', '-', '')}
    </table>`; })()}
    <h4>รูปขยาย ${hb('rwFig')}</h4><div class="rc-figbox">${retainFigs(x, o)}</div>
    <h4>สรุป ${okTag(o.ok)}</h4><p class="dsg-sum">ผนัง ${bn(q.dW)} @${r.sW} · ฐาน ${bn(q.dB)} @${r.sB}${r.sH ? ` · บนส้น ${bn(q.dH || q.dB)} @${r.sH}` : ''} · กันร้าว ${bn(q.dT)} @${r.sT} ม.</p>${o.error ? `<p class="d-ng">${esc(o.error)}</p>` : ''}</div>`;
}

/** รายการคำนวณกำแพงชีต yut (ชิดเขต L / บนเข็ม) */
function yutReport(x, o) {
  const r = o.r, p = o.p, q = o.q, C = o.crit, fy = C.fy, pj = S.boq.project || {}, L = o.yut === 'L', bn = d => RcWsd.barName(d, fy);
  const row = (a, eq, v, u = '', tag = '') => `<tr><td>${a}</td><td class="eq">${eq}</td><td class="r">${v}</td><td>${u}</td><td>${tag}</td></tr>`;
  const ck = k => r.checks.find(c => c.code === k), tg = k => { const c = ck(k); return c ? okTag(c.ok) : ''; };
  const B = L ? r.B : p.Bf, hW = +q.H - +q.tb;
  return `<div class="card dsg-rep"><div class="dsg-head"><b>การออกแบบกำแพงกันดิน (Retaining wall, WSD) ${L ? 'ชิดเขต รูป L ไม่มีปลายเท้า' : 'บนเสาเข็ม 2 แถว'}</b> · ${esc(dsgPjName(pj))}<br>กำแพง <b>${esc(x.mark)}</b> ยาว ${df2(q.Lw)} ม. · ชีต RC.-STEEL-Design-by-yut V6 (สูตรแก้ ${hb('rwYut')})</div>
    <h4>1. ข้อมูล</h4><table class="dsg-calc">
      ${row("f'c / fs / j / R", C.main.grade, `${df2(C.fcp, 0)} / ${df2(C.main.fs, 0)} / ${df2(C.main.j, 3)} / ${df2(C.main.R, 3)}`, 'ksc')}
      ${row('ผนัง t1 / tw · สูงเหนือฐาน', 'ดินหลังสูงเหนือหลังฐาน h = Hs − tb', `${df2(p.t1)} / ${df2(p.tw)} · ${df2(hW)} (h ${df2(p.h)})`, 'ม.')}
      ${row('ฐาน B × tf', L ? 'B = tw + ส้น C' : 'Bf', `${df2(B)} × ${df2(p.tf)}`, 'ม.')}
      ${row('γ / q / น้ำเหนือหลังฐาน / ดินหน้า D', '', `${df2(p.gam, 0)} / ${df2(p.q, 0)} / ${df2(p.hw)} / ${df2(p.D)}`, 'กก./ลบ.ม. · กก./ตร.ม. · ม.')}
      ${row('Ka / Kp', 'tan²(45 − φ/2) · 1/Ka', `${df2(r.Ka, 4)} / ${df2(r.Kp, 3)}`, `φ ${p.phi}°`)}
    </table>
    <h4>2. น้ำหนักและแรงดัน</h4><table class="dsg-calc">
      ${row('น้ำหนักรวม R', 'ผนัง + ดินบนผนังสอบ + ดินบนส้น + ฐาน', df2(r.R, 0), 'กก./ม.')}
      ${row('Pa / Pq / Pw / Pp', '½Ka·γ·H² · Ka·q·H · ½γw·Hw² · ½Kp·γ·D²', `${df2(r.Pa, 0)} / ${df2(r.Pq, 0)} / ${df2(r.Pw, 0)} / ${df2(r.Pp, 0)}`, 'กก./ม.')}
      ${row('เลื่อน', '(μ·R + Pp)/Ph', df2(r.FSs, 2), '≥ 1.5', L ? tg('slide') : '<span class="hint">ข้อมูล (เข็มรับ)</span>')}
      ${row('พลิกคว่ำ', `ΣMR ${df2(r.MR, 0)} / Mo ${df2(r.Mo, 0)} (รอบขอบฐานแนวเขต)`, df2(r.FSo, 2), L ? '≥ 2' : '', L ? tg('ot') : '<span class="hint">ข้อมูล</span>')}
      ${L ? row('ตำแหน่งแรงลัพธ์', 'X = (ΣMR − Mo)/R', df2(r.X, 3), `≥ B/3 = ${df2(B / 3, 3)}`, tg('x3'))
        + row('แรงดันดินใต้ฐาน', `e = ${df2(r.e, 3)} · R/B(1 ± 6e/B)`, `${df2(r.qmax, 0)} / ${df2(r.qmin, 0)}`, `≤ qa ${df2(p.qa, 0)} · ≥ 0`, okTag(ck('qmax').ok && ck('qmin').ok))
      : row('โมเมนต์รอบ C.G. กลุ่มเข็ม', `ΣMo ${df2(r.MoCG, 0)} − ΣMR ${df2(r.MrCG, 0)}`, df2(r.Mcg, 0), 'กก.-ม./ม.')
        + row('แรงในเข็ม', `(R + รั้ว ${df2(r.Wfence, 0)})/N ± M·di/(N·di²) · N = ${df2(r.nPerM, 3)} ต้น/ม. · di = ${df2(p.s2 / 2, 3)}`, `${df2(r.Pmax, 0)} / ${df2(r.Pmin, 0)}`, `≤ ${df2(p.safe, 0)} กก./ต้น`, tg('pmax'))
        + row('เข็มรับแรงดึง', `เดือย ${p.nd}-${bn(p.dd)} × 900 = ${df2(r.Tdw, 0)}`, df2(Math.max(0, -r.Pmin), 0), 'กก./ต้น', tg('pmin'))}
    </table>
    <h4>3. ออกแบบ</h4><table class="dsg-calc">
      ${row('M ผนัง (โคน)', '½Ka·γ·h³/3 + Ka·q·h²/2 + น้ำ', df2(r.Mw, 0), `≤ Mc ${df2(r.McW, 0)}`, tg('mw'))}
      ${r.vw !== undefined ? row('เฉือนผนัง', 'V/(b·d)', df2(r.vw, 2), `≤ ${df2(r.vc, 2)} ksc`, tg('vw')) : ''}
      ${L ? row('เฉือนส้น', 'V/(b·d)', df2(r.vh, 2), `≤ ${df2(r.vc, 2)} ksc`, tg('vh')) + row('M ส้น (บน) / ฐาน (ล่าง)', '', `${df2(r.Mh, 0)} / ${df2(r.Mb, 0)}`, `≤ Mc ${df2(r.McB, 0)}`, okTag(ck('mh').ok && ck('mb').ok))
        : row('M ฐาน', `0.6·Pmax × (Bf − tw − ขอบ) × เข็ม/ม.`, df2(r.Mb, 0), 'กก.-ม./ม.') + row('ความลึกฐานที่ต้องการ', '√(M/R·b)', df2(r.dreq, 3), `≤ ${df2(p.tf - 0.075, 3)} ม.`, tg('dreq'))}
      ${Object.entries(r.bars).map(([k, b]) => row(`เหล็ก${YUT_NM[k]}`, `As ${df2(b.As, 2)} ตร.ซม./ม.`, `${bn(b.d)} @${b.s}`, 'ม.', b.prov !== undefined ? okTag((ck('as' + k) || {}).ok && (ck('s' + k) || {}).ok) : '')).join('')}
      ${o.yut === 'pile' ? row('ตัดเหล็กด้านดินช่วงล่าง', 'h/2 + ระยะทาบ max(0.007fy·Ø, 30 ซม.)', df2((dsgYutRebar(o).wall || [])[2] || 0, 2), 'ม. เหนือหลังฐาน') + row('เหล็กเดือยหัวเข็ม', 'ในฐาน (tb − หุ้ม) + ฝังในเข็ม', `${p.nd}-${bn(p.dd)} ยาว ${df2((dsgYutPiles(o).dowel || [])[2] || 0, 2)}`, 'ม.') : ''}
    </table>
    <h4>รูปขยาย</h4><div class="rc-figbox">${yutFigs(x, o)}</div>
    <h4>สรุป ${okTag(o.ok)}</h4><p class="dsg-sum">${esc(yutRbText(o, fy))}</p>${o.error ? `<p class="d-ng">${esc(o.error)}</p>` : ''}</div>`;
}
function yutFigs(x, o) {
  if (typeof RcFig === 'undefined' || !RcFig.retainYutSec || !o || !o.r) return '';
  const q = o.q, p = o.p, dr = retainDrain(q, o.inp || dsgRetainInput(x)), rb = dsgYutRebar(o), pl = o.yut === 'pile' ? PileCap.pileOf(o.inp.pile) : null;
  const c = { yut: o.yut, H: +q.H, Hs: +q.Hs, tw: p.tw, t1: p.t1, tb: +q.tb, B: +q.B2, hw: +q.hw, zf: dr.zf, cov: o.cov || 7.5, rb, fy: o.crit.fy, mark: x.mark, q: p.q, dr,
    sand: 0.05, lean: 0.05, pile: pl ? { w: pl.w, name: pl.name, len: +o.inp.len, edge: p.edge, s2: p.s2, at: p.at, dowel: (dsgYutPiles(o).dowel || null) } : null };
  return RcFig.retainYutSec(c) + (RcFig.retainElev ? RcFig.retainElev({ H: +q.H, Lw: +q.Lw, tb: +q.tb, zf: dr.zf, dr, mark: x.mark }) : '');
}

// ------------------------------------------------------------------ ฐานรากเสาเข็ม (ชีต 1 Pile … 9 pile)
/** เดาชนิดเสาเข็มจากข้อความในโมเดล (เช่น "I-0.22x0.22", "สี่เหลี่ยมตัน 0.30", "เจาะ Ø0.50") */
function dsgPileGuess(pl) {
  if (!pl) return 11;
  const s = String(pl.type || ''), m = s.match(/(\d+(?:\.\d+)?)/), num = +pl.size || (m ? +m[1] : 0), w = num > 2 ? num / 100 : num;
  const kind = /เจาะ|bored|Ø|ø|dia/i.test(s) ? 'bored' : /(^|[^a-z])I[-\s]?|ไอ/i.test(s) ? 'I' : /SO|สี่เหลี่ยมกลวง/i.test(s) ? 'SO' : /HP|เหล็ก/i.test(s) ? 'HP' : 'S';
  const cand = PileCap.PILES.filter(x => kind === 'bored' ? x.kind === 'bored' : x.code.split('-')[0] === kind);
  if (!cand.length) return 11;
  if (!w) return cand[Math.min(cand.length - 1, 4)].id;
  return cand.reduce((a, b) => Math.abs(b.w - w) < Math.abs(a.w - w) ? b : a).id;
}
/** ใส่สเปกเข็ม (ชนิด ความยาว กำลัง เหล็กเข็มเจาะ) ลง supports[].piles ของโมเดล — คืน true ถ้ามีการเปลี่ยน */
function dsgPileSpec(m, id, spec, n, code) {
  const f = (m.supports || []).find(y => y.id === id); if (!f || !spec) return false;
  const before = JSON.stringify(f.piles || null);
  const p = f.piles = Object.assign(f.piles || { n: n || 1, type: spec.type || '', length: spec.length }, spec);
  if (spec.kind === 'bored') ['bars', 'tie', 'dowel'].forEach(k => { if (!spec[k]) delete p[k]; });
  if (!p.type) p.type = spec.kind === 'bored' ? 'เข็มเจาะ' : (code || 'เข็มตอก');
  return JSON.stringify(p) !== before;
}
function dsgPileInput(x) {
  const u = (dsg().piles || {})[x.id] || {}, has = k => u[k] !== undefined && u[k] !== '', sp = x.sap || {}, pl = x.piles || {};
  const pick = k => has(k) ? +u[k] : (sp[k] !== undefined ? sp[k] : null);
  const own = ['P', 'Mx', 'My'].some(has), multi = !own && !!(x.sets && x.sets.length);
  return {
    f: { P: pick('P'), Mx: pick('Mx') || 0, My: pick('My') || 0 }, multi, sets: multi ? x.sets : null, src: own ? 'กรอกเอง' : multi ? `${dsgSrc()} ${x.sets.length} ชุด` : x.sap ? dsgSrc() : '',
    n: has('n') ? +u.n : (+pl.n || 0), pile: has('pile') ? +u.pile : dsgPileGuess(x.piles), cap: has('cap') ? +u.cap : (+pl.capacity || 0),
    len: has('len') ? +u.len : (+pl.length || 21), Dn: has('Dn') ? +u.Dn : 0,
    bn: has('bn') ? +u.bn : (pl.bars ? +pl.bars[0] : 0), bd: has('bd') ? +u.bd : (pl.bars ? +pl.bars[1] : 0),
    td: has('td') ? +u.td : (pl.tie ? +pl.tie[0] : 0), ts: has('ts') ? +u.ts : (pl.tie ? +pl.tie[1] : 0),
    dn: has('dn') ? +u.dn : (pl.dowel ? +pl.dowel[0] : 0), dd: has('dd') ? +u.dd : (pl.dowel ? +pl.dowel[1] : 0), dl: has('dl') ? +u.dl : (pl.dowel ? +pl.dowel[2] : 0)
  };
}
function dsgPileRun(x) {
  const c = dsg().crit, inp = dsgPileInput(x);
  const uw = x.uplift && inp.src !== 'กรอกเอง' ? `แรงยกที่ฐาน ${df2(x.uplift.T, 0)} กก. (${x.uplift.tag}) ต้องตรวจเสาเข็มรับแรงดึงหรือน้ำหนักฐานต้านแรงยกเพิ่มเติม` : '';
  if (!inp.multi && !(inp.f.P > 0)) return { need: 'ใส่แรง P', inp, warn: uw };
  if (!(inp.cap > 0)) return { need: 'ใส่กำลังเสาเข็มต่อต้น (ผลสำรวจดิน)', inp, warn: uw };
  const crit = RcWsd.criteria({ fcp: x.fcp, F: +c.F, mode: +c.mode, fy: +c.fy, fyv: +c.fyv });
  const p = { n: inp.n || 1, cov: +c.ftCov, t: x.t || 0.5, Df: x.Df, P: inp.f.P, Mx: inp.f.Mx, My: inp.f.My, gamma: +c.gamma, pier: 1, bx: x.bx, by: x.by,
    pile: inp.pile, len: inp.len, fcPile: +c.pileFc || 350, cap: inp.cap, Dnx: inp.Dn, Dny: inp.Dn };
  if (inp.n === 1 || inp.n === 2) { p.Bx = x.Bx; p.By = x.By; }
  const dias = [...new Set((c.ftDias || []).map(Number).concat([20, 25]))].sort((a, b) => a - b);   // ฐานเข็มเหล็กมาก: ขยายถึง DB25 เมื่อขนาดเล็กไม่พอ
  // M4b ก้อน 5: ผล SAP = ทุกชุดตัวคูณน้ำหนักบรรทุก (เหมือนฐานแผ่) · กรอกเอง = ชุดเดียว
  const d = inp.multi ? PileCap.pileCapDesignMulti(p, inp.sets, crit, { dias, lockN: !!inp.n }) : PileCap.pileCapDesign(p, crit, { dias, lockN: !!inp.n });
  if (!d) return { need: 'ไม่มีชุดแรงกดลง', inp, warn: uw };
  if (d.gov) { inp.f = { P: d.gov.P, Mx: +d.gov.Mx || 0, My: +d.gov.My || 0 }; inp.gov = d.gov.tag; }
  const tw = d.tension ? `เข็มรับแรงดึง ${df2(d.tension.T, 0)} กก./ต้น (${d.tension.tag}) ต้องตรวจกำลังรับแรงดึงของเสาเข็มและเหล็กเดือยเพิ่มเติม` : (!inp.multi && d.r.Hmin < 0 ? `เข็มรับแรงดึง ${df2(-d.r.Hmin, 0)} กก./ต้น — ตรวจกำลังรับแรงดึงของเข็มและเหล็กเดือยเอง` : '');
  const r = d.r, n = r.n, notes = [];
  if (Math.abs(r.Bx - x.Bx) > 0.005 || Math.abs(r.By - x.By) > 0.005 || Math.abs(d.p.t - x.t) > 0.005) notes.push(`ขนาดฐานตามระยะเข็ม ${n === 3 ? `สามเหลี่ยมด้าน ${df2(r.side)}` : `${df2(r.Bx)}×${df2(r.By)}`}×${df2(d.p.t)} ม. (โมเดล ${df2(x.Bx)}×${df2(x.By)}×${df2(x.t)}) — แก้ในโมเดล`);
  if (x.piles && +x.piles.n && +x.piles.n !== n) notes.push(`จำนวนเข็มที่ออกแบบ ${n} ต้น ต่างจากโมเดล ${x.piles.n} ต้น — แก้ในโมเดล`);
  if (r.warn) notes.push(r.warn);
  const { rebar, bandL } = pileRebar(r, d.p);
  const pl = r.pileInfo, spec = { kind: pl.kind, length: inp.len, capacity: inp.cap };
  if (pl.kind === 'bored') {
    spec.size = pl.w; spec.type = 'เข็มเจาะ ' + pl.code;
    if (inp.bn && inp.bd) spec.bars = [inp.bn, inp.bd];
    if (inp.td && inp.ts) spec.tie = [inp.td, inp.ts];
    if (inp.dn && inp.dd && inp.dl) spec.dowel = [inp.dn, inp.dd, inp.dl];
  }
  return { r, ok: d.ok, error: d.error || '', sug: notes.join(' · '), warn: [uw, tw].filter(Boolean).join(' · '), d, crit, inp, p: d.p, label: `ฐานรากเสาเข็ม ${n} ต้น`, rebar, bandL, spec };
}
/** เหล็กเสริมฐานเข็ม (รูปแบบ .bm.json) จากผลตรวจ r และค่าที่ใช้ p {dL, dS} */
function pileRebar(r, p, ring) {
  const n = r.n, dl = p.dL, ds = n === 1 ? dl : p.dS;
  const bandL = n === 3 ? Math.round((r.Dnx + 2 * 1.3 * r.pileInfo.w) * 100) / 100 : 0;   // แถบ 3 ต้น: ระยะเข็ม + 2×1.3D
  const rebar = n === 3 ? { bands: [3, r.nL, dl, bandL] } : { bars_x: [r.nL, dl], bars_y: [n === 1 ? r.nL : r.nS, ds] };
  if (n === 1 && r.nRing) rebar.rings = [r.nRing, p.dS || 12];   // ปลอกรอบ (ชีต 1 Pile)
  if (n !== 3 && +p.t > 0) rebar.bend_up = Math.round(+p.t * 1000) / 1000;   // 7e: ปลายตะแกรงงอขึ้นเต็มความหนา (รูปชีต pile · กติกา BOQ ฐานราก) · 3 ต้น = แถบตรง
  const rg = n > 1 ? ring || pcRing(dsg().crit) : null;
  if (rg && rg.n > 0) rebar.rings = n === 3 ? [rg.n, rg.d, Math.round(pcRingLen(r, p.cov) * 1000) / 1000] : [rg.n, rg.d];   // 3 ต้น: [วง, ขนาด, ยาวต่อวง]
  return { rebar, bandL };
}
function pileRbText(o, fy) {
  const r = o.r, p = o.p, bn = d => RcWsd.barName(d, fy), rg = r.n > 1 ? pcRingOf(o) : null, rt = rg && rg.n > 0 ? ` · รัดรอบ ${rg.n} วง ${tieName(rg.d)}` : '';
  if (r.n === 1) return `ตะแกรง ${r.nL}-${bn(p.dL)} @${dsgSp(p.sL)} สองทาง · ปลอกรอบ ${r.nRing}-${bn(p.dS || 12)} @${dsgSp(p.sS)}`;
  if (r.n === 3) return `3 แถบ แถบละ ${r.nL}-${bn(p.dL)} ยาว ${df2(o.bandL)} ม.${rt}`;
  return `แนว x ${r.nL}-${bn(p.dL)} @${dsgSp(p.sL)} · แนว y ${r.nS}-${bn(p.dS)} @${dsgSp(p.sS)}${rt}`;
}
/** รูปฐานเข็ม (7e): แปลน + รูปตัด ก-ก ข-ข · ชั้นรองจากโมเดล (sand/lean) หรือค่าตั้งต้น BOQ 5 ซม. · เดือยจากเหล็กในโมเดล */
function pileFigs(x, o) {
  if (typeof RcFig === 'undefined' || !RcFig.pilePlan || !o || !o.r || !o.p) return '';
  const r = o.r, p = o.p, n = r.n, rg = n > 1 ? pcRingOf(o) : null, m = S.model || {}, ly = o.lay || {};
  const sup = (m.supports || []).find(f => f.id === (x && x.id)) || {}, dw = ((((m.design || {}).supports || {})[x && x.id] || {}).rebar || {}).dowel;
  const c = { n, Bx: r.Bx, By: r.By, side: r.side, height: r.height, clip: r.clip, Dnx: r.Dnx, Dny: r.Dny, pts: PileCap.layout(n, r.Dnx, r.Dny), w: r.pileInfo.w, bored: r.pileInfo.kind === 'bored', pname: r.pileInfo.name,
    bx: r.bx, by: r.by, t: p.t, Df: p.Df, cov: p.cov, dL: p.dL, sL: p.sL, nL: r.nL, dS: n === 1 ? p.dL : p.dS, sS: n === 1 ? p.sL : p.sS, nS: n === 1 ? r.nL : r.nS,
    nBand: r.nL, bandL: o.bandL, rn: rg ? rg.n : 0, rd: rg ? rg.d : 9, hoops: n === 1 ? r.nRing : 0, dH: p.dS || 12,
    sand: ly.sand || (sup.sand !== undefined ? +sup.sand : 0.05), lean: ly.lean || (sup.lean !== undefined ? +sup.lean : 0.05), dD: dw ? dw[1] : 0, nD: dw ? dw[0] : 0, fy: o.crit.fy, mark: x && x.mark };
  return RcFig.pilePlan(c) + RcFig.pileSec(Object.assign({ dir: 'x' }, c)) + RcFig.pileSec(Object.assign({ dir: 'y' }, c));
}
function pileCard(piles) {
  const D = dsg(), c = D.crit, opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  const dn = piles.filter(x => S.dsgPile[x.id] && S.dsgPile[x.id].r), pass = dn.filter(x => S.dsgPile[x.id].ok).length;
  return `<div class="card"><h2>ฐานรากเสาเข็ม <span class="hint">${dn.length}/${piles.length} ฐานออกแบบได้ · ผ่าน ${pass}</span></h2>
    <p class="hint">แรงจาก${dsgSrc() === 'SAP' ? ' SAP' : DSG_WEB} ตรวจทุกชุดตัวคูณน้ำหนักบรรทุกที่จุดรองรับ (F3→P, M1→Mx, M2→My) แสดงชุดวิกฤต · เข็มรับแรงดึง/ฐานมีแรงยกขึ้นเตือน · กรอก P/Mx/My เอง = ใช้ค่าที่กรอกชุดเดียว · กำลังเสาเข็มต่อต้นกรอกตามผลสำรวจชั้นดิน (ระบบตรวจไม่ให้เกินกำลังคอนกรีต 0.375 f'c·A ของฐานและของเข็ม) · ระยะเข็มตั้งต้น 3D · จำนวนเข็มว่าง = ระบบเลือกจำนวนน้อยสุดที่รับได้ · ขนาดฐานคิดจากระยะเข็ม + ขอบ 1.3D + ระยะหุ้ม · f'c เข็ม ${df2(c.pileFc || 350, 0)} ksc</p>
    ${piles.length ? `<div class="table-wrap"><table class="boq dsg-tab"><tr><th>ฐาน</th><th>จำนวนเข็ม</th><th>ชนิดเข็ม</th><th>ยาว (ม.)</th><th>รับ กก./ต้น</th><th>P กก.</th><th>Mx กก.-ม.</th><th>My กก.-ม.</th><th>เหล็กเสริม</th><th></th></tr>
    ${piles.map(x => {
      const o = S.dsgPile[x.id], u = (D.piles || {})[x.id] || {}, inp = dsgPileInput(x);
      const has = k => u[k] !== undefined && u[k] !== '';
      const cell = (k, def = '') => `<input class="price${has(k) ? ' ov' : ''}" data-qf="${k}" inputmode="decimal" value="${has(k) ? esc(u[k]) : def}" placeholder="-">`;
      const pcell = (k, v) => `<input class="price sm${has(k) ? ' ov' : ''}" data-qf="${k}" inputmode="decimal" value="${v ? esc(v) : ''}" placeholder="-">`;
      const sapv = k => inp.multi ? '' : x.sap ? df2(x.sap[k], 0).replace(/,/g, '') : '';
      return `<tr class="row ${D.sel === 'pc:' + x.id ? 'sel' : ''}" data-pc="${esc(x.id)}"><td class="c-name"><b>${esc(x.mark)}</b> <span class="hint">${esc(x.id)}</span>${inp.src ? `<span class="src">${inp.src}</span>` : ''}</td>
        <td data-l="จำนวนเข็ม"><select data-qf="n">${opt('', has('n') ? u.n : (x.piles && x.piles.n) || '', 'อัตโนมัติ')}${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => opt(k, has('n') ? u.n : (x.piles && x.piles.n) || '', k + ' ต้น')).join('')}</select></td>
        <td data-l="ชนิดเข็ม"><select data-qf="pile">${PileCap.PILES.map(y => opt(y.id, inp.pile, y.name)).join('')}</select></td>
        <td data-l="ยาว (ม.)">${cell('len', x.piles && x.piles.length ? x.piles.length : '')}</td>
        <td data-l="รับ กก./ต้น">${cell('cap', x.piles && x.piles.capacity ? x.piles.capacity : '')}</td>
        <td data-l="P กก.">${inp.multi && !has('P') ? `<input class="price" data-qf="P" inputmode="decimal" value="" placeholder="${df2(inp.f.P, 0).replace(/,/g, '')}" title="ชุดวิกฤต — กรอกเพื่อใช้ค่าที่กรอกชุดเดียว">` : cell('P', sapv('P'))}</td><td data-l="Mx กก.-ม.">${inp.multi && !has('Mx') ? `<input class="price" data-qf="Mx" inputmode="decimal" value="" placeholder="${df2(inp.f.Mx, 0).replace(/,/g, '')}">` : cell('Mx', sapv('Mx'))}</td><td data-l="My กก.-ม.">${inp.multi && !has('My') ? `<input class="price" data-qf="My" inputmode="decimal" value="" placeholder="${df2(inp.f.My, 0).replace(/,/g, '')}">` : cell('My', sapv('My'))}</td>
        <td class="dsg-rb">${o.r ? `<b>${o.r.n} ต้น</b> · ฐาน ${o.r.n === 3 ? 'สามเหลี่ยม' : df2(o.r.Bx) + '×' + df2(o.r.By)}×${df2(o.p.t)} ม.<br>${esc(pileRbText(o, +c.fy))}` + (o.inp && o.inp.gov ? `<span class="hint">วิกฤต ${esc(o.inp.gov)}</span>` : '') + (o.error || o.sug ? `<span class="warnline">${esc([o.error, o.sug].filter(Boolean).join(' · '))}</span>` : '') : `<span class="hint">${esc(o.need || '')}</span>`}${o.warn ? `<span class="warnline">${esc(o.warn)}</span>` : ''}${dsgSrcLine('pile', x, o)}${dsgDowelLine(x)}</td>
        <td>${o.r ? (o.ok ? '<span class="pill ok">ผ่าน</span>' : '<span class="pill err">ไม่ผ่าน</span>') : ''}</td></tr>`
        + (PileCap.pileOf(inp.pile).kind === 'bored' ? `<tr class="row pc-sub ${D.sel === 'pc:' + x.id ? 'sel' : ''}" data-pc="${esc(x.id)}"><td class="c-name hint">เหล็กเข็มเจาะ</td><td colspan="9" data-l="สเปกเข็ม"><div class="dsg-bored">
          <span class="g">เหล็กยืน ${pcell('bn', inp.bn)}-DB ${pcell('bd', inp.bd)}</span>
          <span class="g">ปลอก RB ${pcell('td', inp.td)} @ ${pcell('ts', inp.ts)} ม.</span>
          <span class="g">เดือย ${pcell('dn', inp.dn)}-DB ${pcell('dd', inp.dd)} L= ${pcell('dl', inp.dl)} ม.</span>
          <span class="hint">ใช้เป็นชื่อรายการเข็มเจาะใน ปร.1 (สืบราคาต่อต้น)</span></div></td></tr>` : '');
    }).join('')}</table></div>` : '<p class="hint">ไม่มีฐานรากเสาเข็มในโมเดล</p>'}
  </div>`;
}
/** ผังเข็มอย่างง่าย */
function pileSvg(r) {
  const pts = PileCap.layout(r.n, r.Dnx, r.Dny), w = r.pileInfo.w;
  let outline, W, H, y0 = 0;
  if (r.n === 3) {
    const rc = r.height / 3, s = r.side, A = [-s / 2, -rc], B = [s / 2, -rc], T = [0, 2 * rc], c = r.clip;
    const cut = (P, Q) => { const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]); return [P[0] + (Q[0] - P[0]) * c / L, P[1] + (Q[1] - P[1]) * c / L]; };
    outline = [cut(A, B), cut(B, A), cut(B, T), cut(T, B), cut(T, A), cut(A, T)]; W = s; H = r.height; y0 = rc / 2;
  } else { outline = [[-r.Bx / 2, -r.By / 2], [r.Bx / 2, -r.By / 2], [r.Bx / 2, r.By / 2], [-r.Bx / 2, r.By / 2]]; W = r.Bx; H = r.By; }
  const sc = 190 / Math.max(W, H), X = v => 110 + v[0] * sc, Y = v => 110 - (v[1] - y0) * sc;
  const pile = v => r.pileInfo.kind === 'bored' ? `<circle cx="${X(v)}" cy="${Y(v)}" r="${w / 2 * sc}" class="pc-pile"/>` : `<rect x="${X(v) - w / 2 * sc}" y="${Y(v) - w / 2 * sc}" width="${w * sc}" height="${w * sc}" class="pc-pile"/>`;
  return `<svg class="dsg-sec" viewBox="0 0 220 220" width="220" height="220"><polygon points="${outline.map(v => X(v) + ',' + Y(v)).join(' ')}" class="pc-cap"/>${pts.map(pile).join('')}<rect x="${X([0, 0]) - r.bx / 2 * sc}" y="${Y([0, 0]) - r.by / 2 * sc}" width="${r.bx * sc}" height="${r.by * sc}" class="pc-pier"/></svg>`;
}
function pileReport(x, o) {
  if (!x || !o || !o.r) return '';
  const r = o.r, C = o.crit, p = o.p, fy = C.fy, pj = S.boq.project || {}, bn = d => RcWsd.barName(d, fy), n = r.n;
  const row = (a, eq, v, u = '', tag = '') => `<tr><td>${a}</td><td class="eq">${eq}</td><td class="r">${v}</td><td>${u}</td><td>${tag}</td></tr>`;
  const ck = k => (r.checks.find(c => c.code === k) || {}).ok;
  const pl = r.pileInfo, size = n === 3 ? `สามเหลี่ยมด้าน ${df2(r.side)} ตัดมุม ${df2(r.clip)}` : `${df2(r.Bx)} × ${df2(r.By)}`;
  const head = `<div class="card dsg-rep"><div class="dsg-head"><b>การออกแบบฐานรากเสาเข็ม ${n} ต้น (WSD)</b> · ${esc(dsgPjName(pj))}<br>ฐาน <b>${esc(x.mark)}</b> (${esc(x.id)})${dsgRepSrc(o.inp.src)}${o.inp.gov ? ' · ชุดวิกฤต ' + esc(o.inp.gov) : x.sap && o.inp.src === dsgSrc() ? ' ชุด ' + esc(x.sap.combo) : ''}</div>${o.warn ? `<p class="d-ng">${esc(o.warn)}</p>` : ''}`;
  const s1 = `<h4>1. ข้อมูล</h4><div class="dsg-sec-row">${pileSvg(r)}<table class="dsg-calc">
      ${row("f'c / fc / fs", C.main.grade, `${df2(C.fcp, 0)} / ${df2(C.fc, 2)} / ${df2(C.main.fs, 0)}`, 'ksc')}${row('R, j', '', `${df2(C.main.R, 3)} · ${df2(C.main.j, 4)}`, '')}
      ${row('เสาเข็ม', `${pl.name} ยาว ${df2(p.len, 1)} ม. · f'c ${df2(p.fcPile, 0)} ksc`, `${n} ต้น`, '')}
      ${n > 1 ? row('ระยะเข็ม', n === 3 ? 's' : 'Dnx / Dny', n === 3 ? df2(r.Dnx) : `${df2(r.Dnx)} / ${df2(r.Dny)}`, 'ม.') : ''}
      ${row('ขนาดฐาน × หนา', '', `${size} × ${df2(p.t)}`, 'ม.')}${row('Df / ตอม่อ', '', `${df2(p.Df)} / ${df2(r.bx)}×${df2(r.by)}`, 'ม.')}
      ${row('P / Mx / My', '', `${df2(p.P, 0)} / ${df2(p.Mx, 0)} / ${df2(p.My, 0)}`, 'กก., กก.-ม.')}
    </table></div>`;
  const s2 = `<h4>2. แรงต่อเข็มและกำลังเข็ม</h4><table class="dsg-calc">
      ${n === 1 ? row('แรงลงเข็ม', 'P + Wฐาน + Wดิน', df2(r.Hmax, 0), 'กก.') + row('แรงกดบนตอม่อ', "≤ 0.2125·f'c·bx·by = " + df2(r.Pc, 0), df2(r.Hmax, 0), 'กก.', okTag(ck('pc')))
        : row('Pt max', `(P + Wฐาน + Wดิน)/${n} + My·x/Σx² + Mx·y/Σy²`, df2(r.Hmax, 0), 'กก./ต้น') + row('Pt สุทธิ', 'ไม่รวมน้ำหนักฐานและดิน (ใช้ออกแบบฐาน)', df2(r.W, 0), 'กก./ต้น')}
      ${row('กำลังคอนกรีต', "0.375·f'c·A ฐาน / เข็ม", `${df2(r.P1, 0)} / ${df2(r.P2, 0)}`, 'กก.')}
      ${row('กำลังเข็มที่ใช้', `min(ผลสำรวจดิน ${df2(p.cap, 0)}, กำลังคอนกรีต)`, df2(r.cap, 0), 'กก./ต้น', okTag(ck('cap')))}
    </table>`;
  if (n === 1) return head + s1 + s2 + `<h4>3. เหล็กเสริม</h4><table class="dsg-calc">
      ${row('ตะแกรง', 'As ≥ 0.002·B·t', df2(r.Asmin, 2), 'ตร.ซม.', `${r.nL}-${bn(p.dL)} @${dsgSp(p.sL)} = ${df2(r.AL, 2)} ${okTag(ck('asL'))}`)}
      ${row('ปลอกรอบ', '', `${r.nRing}-${bn(p.dS || 12)} @${dsgSp(p.sS)}`, '')}
    </table>${r.warn ? `<p class="d-note">${esc(r.warn)}</p>` : ''}
    <h4>รูปขยาย ${hb('pFig')}</h4><div class="rc-figbox">${pileFigs(x, o)}</div>
    <h4>สรุป ${okTag(o.ok)}</h4><p class="dsg-sum">${esc(pileRbText(o, fy))}</p>${o.error || o.sug ? `<p class="d-ng">${esc([o.error, o.sug].filter(Boolean).join(' · '))}</p>` : ''}</div>`;
  const s3 = `<h4>3. โมเมนต์และแรงเฉือน</h4><table class="dsg-calc">
      ${row('d', n <= 3 ? 't − หุ้ม − ½D' : 'แนว x / แนว y', n <= 3 ? df2(r.d1) : `${df2(r.d1)} / ${df2(r.d2)}`, 'ซม.')}
      ${row('M ที่หน้าตอม่อ', 'แนว x / แนว y (แรงเข็มสุทธิ × ระยะ)', `${df2(r.My_, 0)} / ${df2(r.Mx_, 0)}`, 'กก.-ม.')}
      ${row('d ต้องการ', '√(M/(R·b))', `${df2(r.dreqY, 2)} / ${df2(r.dreqX, 2)}`, 'ซม.', okTag(ck('d')))}
      ${row('เฉือนแบบคาน (ที่ d)', `เข็มนอกหน้าตัด (±15 ซม. คิดเป็นสัดส่วน) · v ≤ ${df2(r.vc, 2)}`, `${df2(r.vbX, 2)} / ${df2(r.vbY, 2)}`, 'ksc', okTag(ck('vb')))}
      ${row('เฉือนทะลุรอบตอม่อ (d/2)', `bo = ${df2(r.bo, 1)} ซม. · v ≤ ${df2(r.vp, 2)}`, `${df2(r.vpX, 2)} / ${df2(r.vpY, 2)}`, 'ksc', okTag(ck('vp')))}
      ${row('เฉือนทะลุรอบเสาเข็ม', `bo = ${pl.kind === 'bored' ? 'π(D + d)' : '4(b + d)'} = ${df2(r.boPile, 1)} ซม.`, df2(Math.max(r.vsX, r.vsY), 2), 'ksc', okTag(ck('vs')))}
    </table>`;
  const s4 = n === 3 ? `<h4>4. เหล็กเสริม (แถบเหนือหัวเข็ม 3 แถบ)</h4><table class="dsg-calc">
      ${row('As ต่อแถบ', 'As = M/(fs·j·d) · As min = 14/fy·b·d', `${df2(r.As, 2)} · ${df2(r.Asmin, 2)}`, 'ตร.ซม.', `${r.nL}-${bn(p.dL)} = ${df2(r.AL, 2)} ${okTag(ck('asL'))}`)}
      ${row('ยึดหน่วง', 'Σo = V/(u·j·d)', df2(r.perReqL, 1), 'ซม.', `${df2(r.perL, 1)} ${okTag(ck('bondL'))}`)}
      ${row('ระยะฝัง', 'D·fs/(4u) ≤ ระยะที่มี ' + df2(r.ldLav, 1), df2(r.ldL, 1), 'ซม.', okTag(ck('ldL')))}
    </table>` : `<h4>4. เหล็กเสริม</h4><table class="dsg-calc">
      ${row('แนว x (ล่าง)', 'As = M/(fs·j·d) · As min = 14/fy·b·d', `${df2(r.AsL, 2)} · ${df2(r.AsminL, 2)}`, 'ตร.ซม.', `${r.nL}-${bn(p.dL)} @${dsgSp(p.sL)} = ${df2(r.AL, 2)} ${okTag(ck('asL'))}`)}
      ${row('แนว y', n === 2 ? 'As = 0.002·b·d' : 'As · As min', n === 2 ? df2(r.AsS, 2) : `${df2(r.AsS, 2)} · ${df2(r.AsminS, 2)}`, 'ตร.ซม.', `${r.nS}-${bn(p.dS)} @${dsgSp(p.sS)} = ${df2(r.AS, 2)} ${okTag(ck('asS'))}`)}
      ${row('ยึดหน่วง แนว x' + (n > 2 ? ' / y' : ''), 'Σo = V/(u·j·d)', n > 2 ? `${df2(r.perReqL, 1)} / ${df2(r.perReqS, 1)}` : df2(r.perReqL, 1), 'ซม.', okTag(ck('bondL') && (n === 2 || ck('bondS'))))}
      ${row('ระยะฝัง แนว x' + (n > 2 ? ' / y' : ''), 'D·fs/(4u) ≤ ระยะที่มี', n > 2 ? `${df2(r.ldL, 1)} / ${df2(r.ldS, 1)}` : df2(r.ldL, 1), 'ซม.', okTag(ck('ldL') && (n === 2 || ck('ldS'))))}
    </table>`;
  const rg = pcRingOf(o), s5 = rg.n > 0 ? `<table class="dsg-calc">${row(`เหล็กรัดรอบ ${hb('pRing')}`, n === 3 ? 'กลางความหนา · ยาวต่อวง 3(ด้าน − ตัดมุม) − 4√3·หุ้ม' : 'กลางขาที่งอขึ้น · ยาวต่อวง 2(Bx+By) − 8·หุ้ม', df2(pcRingLen(r, p.cov), 2), 'ม.', `${rg.n} วง ${tieName(rg.d)}`)}</table>` : '';
  return head + s1 + s2 + s3 + s4 + s5 + `${r.warn ? `<p class="d-note">${esc(r.warn)}</p>` : ''}
    <h4>รูปขยาย ${hb('pFig')}</h4><div class="rc-figbox">${pileFigs(x, o)}</div>
    <h4>สรุป ${okTag(o.ok)}</h4><p class="dsg-sum">เสาเข็ม ${n} ต้น ${esc(pl.name)} · ${esc(pileRbText(o, fy))}</p>${o.error || o.sug ? `<p class="d-ng">${esc([o.error, o.sug].filter(Boolean).join(' · '))}</p>` : ''}</div>`;
}

// ------------------------------------------------------------------ เพลทหัวเสา (NeoSteel ชีต Column Base Plate)
/** จุดที่ชิ้นส่วนเหล็ก (ไม่นับแป) วางบนหัวเสา คสล. */
function dsgPlateList() {
  const m = S.model; if (!m) return [];
  const sec = Object.fromEntries((m.sections || []).map(s => [s.id, s])), all = m.members || [];
  const N = Object.fromEntries((m.nodes || []).map(n => [n.id, n]));
  const rcTop = new Map();
  all.filter(x => x.type === 'column' && sec[x.section] && sec[x.section].kind === 'rc_rect').forEach(c => { const top = N[c.j].z >= N[c.i].z ? c.j : c.i; rcTop.set(top, c); });
  const out = [];
  for (const [nid, col] of rcTop) {
    const st = all.filter(x => (x.i === nid || x.j === nid) && sec[x.section] && sec[x.section].kind !== 'rc_rect' && x.type !== 'purlin');
    if (!st.length) continue;
    const s0 = sec[st[0].section], name = s0.name || s0.id, nums = (name.match(/\d+(\.\d+)?/g) || []).map(Number);
    const shape = s0.shape || '', type = /pipe|circ/i.test(shape) || /^O|Ø/i.test(name) ? 1 : /lipped|^C/i.test(shape + name) ? 2 : /angle|^L/i.test(shape + name) ? 3 : /tube|box|rect|□/i.test(shape + name) ? 4 : /channel|\[/i.test(shape + name) ? 5 : /^I/i.test(name) ? 6 : 7;
    const depth = nums[0] || 100, wide = type === 1 || type === 4 ? (nums[1] && type === 4 ? nums[1] : depth) : (nums[1] || depth);
    const mt = (m.materials || []).find(y => y.id === col.material && y.kind === 'concrete') || {};
    const cs = sec[col.section];
    out.push({ id: nid, node: nid, mark: col.mark || '', col: col.id, rcB: Math.round(cs.b * 1000), rcL: Math.round(cs.h * 1000), members: st.map(x => x.id), section: name, type, depth, wide, fcp: RcWsd.fcCyl(mt) });
  }
  return out;
}
function dsgPlateRun(x) {
  const c = dsg().crit, u = dsg().plates[x.id] || {}, has = k => u[k] !== undefined && u[k] !== '';
  const P = has('P') ? +u.P : null, M = has('M') ? +u.M : 0;
  if (!(P > 0)) return { need: 'ใส่แรง P (และ M)' };
  const p = { P, M, type: +(u.type || x.type), wide: has('wide') ? +u.wide : x.wide, depth: has('depth') ? +u.depth : x.depth, Fy: +c.plateFy, fcp: x.fcp, edge: has('edge') ? +u.edge : 25, maxB: x.rcB, maxL: x.rcL };
  const d = SteelConn.basePlateDesign(p);
  return { r: d.r, ok: d.ok, error: d.error || '', d, p };
}
function plateCard(plates) {
  const D = dsg(), opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  const dn = plates.filter(x => S.dsgPlate[x.id] && S.dsgPlate[x.id].r), pass = dn.filter(x => S.dsgPlate[x.id].ok).length;
  return `<div class="card"><h2>เพลทหัวเสา <span class="hint">${dn.length}/${plates.length} จุด · ผ่าน ${pass}</span></h2>
    <p class="hint">จุดที่ชิ้นส่วนเหล็กวางบนหัวเสา คสล. · เพลทต้องไม่ใหญ่กว่าหัวเสา · ใส่แรงอัด P และโมเมนต์ M ที่ฐาน (แรงลงฐานจากผลวิเคราะห์) · ขนาดหน้าตัดอ่านจากชื่อหน้าตัด แก้ได้ · เขียนลงโมเดลแล้ว ปร.1 มีรายการเหล็กแผ่น (กก.) และสลักยึด (ตัว) ในหมวดโครงสร้างเหล็ก — ราคาสืบเอง</p>
    ${plates.length ? `<div class="table-wrap"><table class="boq dsg-tab"><tr><th>จุด</th><th>เหล็กที่วาง</th><th>หน้าตัด</th><th>กว้าง×ลึก (มม.)</th><th>P กก.</th><th>M กก.-ม.</th><th>เพลท + สลัก</th><th></th></tr>
    ${plates.map(x => {
      const o = S.dsgPlate[x.id], u = D.plates[x.id] || {};
      const cell = (k, def = '') => `<input class="price${u[k] !== undefined && u[k] !== '' ? ' ov' : ''}" data-pf="${k}" inputmode="decimal" value="${u[k] !== undefined && u[k] !== '' ? esc(u[k]) : def}" placeholder="-">`;
      return `<tr class="row ${D.sel === 'pl:' + x.id ? 'sel' : ''}" data-pl="${esc(x.id)}"><td class="c-name"><b>${esc(x.mark)}</b> <span class="hint">${esc(x.id)}</span></td>
        <td data-l="เหล็กที่วาง"><span class="hint">${esc(x.members.join(', '))}</span><br>${esc(x.section)}</td>
        <td data-l="หน้าตัด"><select data-pf="type">${Object.entries(SteelConn.TYPES).map(([k, v]) => opt(k, u.type || x.type, v[1])).join('')}</select></td>
        <td data-l="กว้าง×ลึก (มม.)"><div class="dsg-cant">${cell('wide', x.wide)}×${cell('depth', x.depth)}</div></td>
        <td data-l="P กก.">${cell('P')}</td><td data-l="M กก.-ม.">${cell('M')}</td>
        <td class="dsg-rb">${o.d ? `เพลท ${o.d.B}×${o.d.L}×${o.d.t} มม. · สลัก ${o.d.nb * 2}-Ø${o.d.dBolt} มม. ฝัง ${o.d.La} ซม.` + (o.error ? `<span class="warnline">${esc(o.error)}</span>` : '') : `<span class="hint">${esc(o.need || '')}</span>`}${dsgSrcLine('plate', x, o)}</td>
        <td>${o.d ? (o.ok ? '<span class="pill ok">ผ่าน</span>' : '<span class="pill err">ไม่ผ่าน</span>') : ''}</td></tr>`;
    }).join('')}</table></div>` : '<p class="hint">ไม่มีจุดที่เหล็กรูปพรรณวางบนหัวเสา คสล.</p>'}
  </div>`;
}
function plateReport(x, o) {
  if (!x || !o || !o.r) return '';
  const r = o.r, p = Object.assign({}, o.p, { B: o.d.B, L: o.d.L }), pj = S.boq.project || {};
  const row = (a, eq, v, u = '', tag = '') => `<tr><td>${a}</td><td class="eq">${eq}</td><td class="r">${v}</td><td>${u}</td><td>${tag}</td></tr>`;
  const ck = k => (r.checks.find(c => c.code === k) || {}).ok;
  const M = !!p.M;
  return `<div class="card dsg-rep"><div class="dsg-head"><b>การออกแบบแผ่นเหล็กรองเสา (Base plate, ASD)</b> · ${esc(dsgPjName(pj))}<br>จุด <b>${esc(x.id)}</b> บนเสา ${esc(x.col)} · ${esc(x.section)} (${esc(SteelConn.TYPES[p.type][1])})</div>
    <h4>1. ข้อมูล</h4><table class="dsg-calc">
      ${row('P / M', '', `${df2(p.P, 0)} / ${df2(p.M, 0)}`, 'กก., กก.-ม.')}${row('เสาเหล็ก', 'กว้าง × ลึก', `${df2(p.wide, 0)} × ${df2(p.depth, 0)}`, 'มม.')}
      ${row('Fy / Fb', `${r.grade} · Fb = 0.75 Fy`, `${df2(p.Fy, 0)} / ${df2(r.Fb, 0)}`, 'ksc')}${row("f'c / Fp", "Fp = 0.25 f'c", `${df2(p.fcp, 0)} / ${df2(r.Fp, 2)}`, 'ksc')}
      ${row('สลัก Ft / Fv', '0.6·2400 / 0.4·2400', `${df2(r.Ft, 0)} / ${df2(r.Fv, 0)}`, 'ksc')}
      ${row('เพลท B × L', `ระยะสลักจากขอบ ${p.edge} มม.`, `${o.d.B} × ${o.d.L}`, 'มม.', okTag(ck('B') && ck('L')))}
    </table>
    <h4>2. แรงแบกทาน</h4><table class="dsg-calc">
      ${M ? row('fp min / max', 'P/A ∓ M·c/I', `${df2(r.fpmin, 2)} / ${df2(r.fpmax, 2)}`, 'ksc', okTag(ck('fpmin') && ck('fpmax'))) + row('fp ที่ขอบเสา', '', df2(r.fpe, 2), 'ksc', okTag(ck('fpe')))
        : row('fp', 'P/(B·L)', df2(r.fp, 2), 'ksc', okTag(ck('fp')))}
      ${row('ระยะ x / y', '(L − d)/2 · ระยะสลักถึงผิวเสา', `${df2(r.x, 2)} / ${df2(r.y, 2)}`, 'ซม.', okTag(ck('edge')))}
    </table>
    <h4>3. ความหนาเพลทและสลัก</h4><table class="dsg-calc">
      ${M ? row('Me', 'B·x²·(fpe + fpmax)/4', df2(r.Me, 2), 'กก.-ม.') + row('t ต้องการ', '√(6·Me/(B·Fb))', df2(r.treq, 3), 'ซม.', `ใช้ ${o.d.t} มม. ${okTag(ck('t'))}`)
        : row('m / n', '(L − 0.95d)/2 · (B − 0.8b)/2', `${df2(r.m, 2)} / ${df2(r.n, 2)}`, 'ซม.') + row('t ต้องการ', '2·max(m,n)·√(fp/Fy)', df2(r.treq, 3), 'ซม.', `ใช้ ${o.d.t} มม. ${okTag(ck('t'))}`)}
      ${row('แรงในสลัก', r.tension ? 'M/(L − 2y) (แรงดึง)' : '0.1·P (แรงเฉือน)', df2(r.F, 0), 'กก.')}
      ${row('พื้นที่สลักต่อด้าน', M ? 'F/Ft' : 'F/Fv', df2(r.Areq, 3), 'ตร.ซม.', `${r.nb} ตัว Ø${o.d.dBolt} มม. ต่อด้าน`)}
      ${row('ระยะฝังสลัก', 'Ft·D/(4·11)', df2(r.La, 0), 'ซม.')}${row('เชื่อม', 'เชื่อมโดยรอบ', '3', 'มม.')}
    </table>
    <h4>สรุป ${okTag(o.ok)}</h4><p class="dsg-sum">เพลท ${o.d.B}×${o.d.L}×${o.d.t} มม. + สลักยึด ${o.d.nb * 2}-Ø${o.d.dBolt} มม. ฝังลึก ${o.d.La} ซม. · เชื่อมโดยรอบ 3 มม.</p>${o.error ? `<p class="d-ng">${esc(o.error)}</p>` : ''}</div>`;
}

// ------------------------------------------------------------------ บันไดท้องเรียบ (ชีต Stair1–3)
/** ช่วงบันไดจากโมเดล (ทีละช่วง) + บันไดที่เพิ่มเอง */
function dsgStairList() {
  const m = S.model, D = dsg(); if (!m) return [];
  const out = [];
  (m.stairs || []).forEach(st => (st.flights || []).forEach((f, k) => {
    const id = (st.flights.length > 1 ? `${st.id}#${k + 1}` : st.id), rise = (f.top - f.bottom) / f.risers;
    out.push({ id, stair: st.id, mark: st.mark || st.id, L: f.span || f.risers * f.going, t: f.waist || 0.15, b: f.going, h: rise, width: f.width, SDL: st.gen ? st.gen.sdl : 0, LL: st.gen ? st.gen.ll : null, manual: false, hasLandings: !!(st.landings && st.landings.length) });
  }));
  (D.stairsManual || []).forEach(x => out.push(Object.assign({ L: 3, t: 0.15, b: 0.25, h: 0.175, width: 1.2 }, x, { manual: true })));
  return out;
}
function dsgStairInput(x) {
  const u = dsg().stairs[x.id] || {}, has = k => u[k] !== undefined && u[k] !== '', v = k => has(k) ? +u[k] : x[k];
  return { L: v('L'), t: v('t'), b: v('b'), h: v('h'), SDL: has('SDL') ? +u.SDL : x.SDL || 0, LL: has('LL') ? +u.LL : x.LL === undefined ? null : x.LL };
}
/** งอเหล็กบนบันไดที่ปลายล่าง/บน (ก้อน 7d): ½ ลึกคานที่รับปลายนั้น (คานตั้งฉากทิศขึ้น ผ่านจุดปลาย หลังคานใกล้ระดับปลาย) · ไม่พบ = t − 2·หุ้ม */
function dsgStairHooks(x, t, covCm) {
  const m = S.model, st = m && (m.stairs || []).find(y => y.id === x.stair), fl = st ? st.flights || [] : [];
  const k = fl.length === 1 ? 0 : +(String(x.id).split('#')[1] || 1) - 1, f = fl[k], r3 = v => Math.round(v * 1000) / 1000, hp = r3(Math.max(0, t - 2 * covCm / 100));
  if (!f || !f.start) return { hook: [hp, hp], nob: [0, 1] };
  const d = { '+X': [1, 0], '-X': [-1, 0], '+Y': [0, 1], '-Y': [0, -1] }[f.dir] || [1, 0], v = [-d[1], d[0]], L = f.risers * f.going, B = dsgBeamLines();
  const ax = d[0] ? 'x' : 'y', hook = [], nob = [];
  [[0, f.bottom], [L, f.top]].forEach(([a, z], i) => {
    const px = f.start[0] + d[0] * a, py = f.start[1] + d[1] * a, wx = [px, px + v[0] * f.width], wy = [py, py + v[1] * f.width];
    let h = null;
    for (const off of [0, -0.1, 0.1, -0.2, 0.2]) {   // คานอาจเยื้องจากจุดปลายเล็กน้อย
      h = ax === 'x' ? dsgEdgeBeamH(B, 'x', px + off, Math.min(...wy), Math.max(...wy), z) : dsgEdgeBeamH(B, 'y', py + off, Math.min(...wx), Math.max(...wx), z);
      if (h) break;
    }
    if (h) hook.push(r3(h / 2)); else { hook.push(hp); nob.push(i); }
  });
  return { hook, nob };
}
function dsgStairRun(x) {
  const c = dsg().crit, inp = dsgStairInput(x);
  if (inp.LL === null) return { need: 'ใส่น้ำหนักบรรทุกจร (LL)', inp };
  if (!(inp.L > 0 && inp.t > 0 && inp.b > 0 && inp.h > 0)) return { need: 'ใส่ L, t, ลูกนอน, ลูกตั้ง', inp };
  const m = S.model, mt = (m.materials || []).find(y => y.kind === 'concrete') || {};
  const crit = RcWsd.criteria({ fcp: RcWsd.fcCyl(mt), F: +c.F, mode: +c.mode, fy: +c.slabFy, fyv: +c.fyv });
  const p = { L: inp.L, t: inp.t, b: inp.b, h: inp.h, cov: +c.slabCov, unitW: +mt.unit_weight || 2400, SDL: inp.SDL, LL: inp.LL };
  const auto = RcWsd.slabDesign('stair', p, crit, (c.slabDias || []).map(Number)), pe = x.manual ? null : dsgElPick('stair', x.id);
  const d = pe ? Object.assign(RcWsd.slabPick('stair', p, crit, pe), { manual: true }) : auto;
  return { r: d.r, ok: d.ok, error: d.error || '', d, crit, inp, p, topK: slabTopK(c.slabTopK), step: stStep(c, pe || undefined), manual: !!d.manual, auto };
}
function stairCard(stairs) {
  const D = dsg(), c = D.crit;
  const dn = stairs.filter(x => S.dsgStair[x.id] && S.dsgStair[x.id].r), pass = dn.filter(x => S.dsgStair[x.id].ok).length;
  return `<div class="card"><h2>บันได คสล. (ท้องเรียบ ช่วงเดียว) <span class="hint">${dn.length}/${stairs.length} ช่วงออกแบบได้ · ผ่าน ${pass}</span></h2>
    <p class="hint">L = ช่วงราบระหว่างที่รองรับ (บันไดที่สร้างในเว็บรวมชานพักให้แล้ว บันไดอื่นที่ช่วงรวมชานพักให้แก้ L เอง) · t = ความหนาท้องบันได · น้ำหนักบันได = γ·t·√(h²+b²)/b + ½·h·γ · ใช้เหล็กพื้น (${RcWsd.barName((c.slabDias || [9])[0], +c.slabFy).split(' ')[0]}) · บันไดจากโมเดล: คอนกรีตและไม้แบบเข้า ปร.1 เสมอ · เขียนผลแล้วเหล็กช่วงพื้นเอียงและชานพักเข้า ปร.1 · บันไดที่เพิ่มเองไม่เข้าปริมาณ</p>
    <div class="btn-row"><button class="btn small" id="dsg-st-add">+ เพิ่มบันไดคำนวณเอง</button></div>
    ${stairs.length ? `<div class="table-wrap"><table class="boq dsg-tab"><tr><th>บันได</th><th>L (ม.)</th><th>t (ม.)</th><th>ลูกนอน (ม.)</th><th>ลูกตั้ง (ม.)</th><th>SDL</th><th>LL กก./ตร.ม.</th><th>เหล็กเสริม</th><th></th></tr>
    ${stairs.map(x => {
      const o = S.dsgStair[x.id], u = D.stairs[x.id] || {};
      const cell = (k, def) => `<input class="price${u[k] !== undefined && u[k] !== '' ? ' ov' : ''}" data-tf="${k}" inputmode="decimal" value="${u[k] !== undefined && u[k] !== '' ? esc(u[k]) : (def === undefined || def === null ? '' : esc(def))}" placeholder="-">`;
      const lcell = k => `<input class="price sm${u[k] !== undefined && u[k] !== '' ? ' ov' : ''}" data-tf="${k}" inputmode="decimal" value="${u[k] !== undefined && u[k] !== '' ? esc(u[k]) : ''}" placeholder="-">`;
      return `<tr class="row ${D.sel === 'st:' + x.id ? 'sel' : ''}" data-st="${esc(x.id)}"><td class="c-name"><b>${esc(x.mark)}</b> <span class="hint">${x.manual ? 'เพิ่มเอง' : esc(x.id)}</span>${x.manual ? ` <button class="btn small" data-stdel="${esc(x.id)}">ลบ</button>` : ''}</td>
        <td data-l="L (ม.)">${cell('L', +(+x.L).toFixed(3))}</td><td data-l="t (ม.)">${cell('t', x.t)}</td><td data-l="ลูกนอน (ม.)">${cell('b', +(+x.b).toFixed(3))}</td><td data-l="ลูกตั้ง (ม.)">${cell('h', +(+x.h).toFixed(3))}</td>
        <td data-l="SDL">${cell('SDL', x.SDL || 0)}</td><td data-l="LL กก./ตร.ม.">${cell('LL', x.LL)}</td>
        <td class="dsg-rb">${o.r ? `เหล็กหลัก ${RcWsd.barName(o.d.dm, +c.slabFy)} @${o.d.sA} · กันร้าว ${RcWsd.barName(o.d.dt, +c.slabFy)} @${o.d.sB} · เหล็กบนสองปลาย` + (o.error ? `<span class="warnline">${esc(o.error)}</span>` : '') : `<span class="hint">${esc(o.need || '')}</span>`}${x.manual ? '' : dsgSrcLine('stair', x, o)}</td>
        <td>${o.r ? (o.ok ? '<span class="pill ok">ผ่าน</span>' : '<span class="pill err">ไม่ผ่าน</span>') : ''}</td></tr>`
        + (x.manual ? '' : `<tr class="row pc-sub ${D.sel === 'st:' + x.id ? 'sel' : ''}" data-st="${esc(x.id)}"><td class="c-name hint">ชานพัก</td><td colspan="8" data-l="ชานพัก"><div class="dsg-bored">${x.hasLandings
          ? '<span class="hint">ใช้ชานพักจากโมเดล — คอนกรีต ไม้แบบ และเหล็ก (ต่อเนื่องจากช่วงที่ชานพักอยู่บน) เข้า ปร.1</span>'
          : `<span class="g">ชานพักบนช่วงนี้ ยาวตามแนวบันได ${lcell('lA')} ม.</span><span class="g">กว้าง ${lcell('lW')} ม.</span><span class="g">หนา ${lcell('lt')} ม.</span><span class="hint">ไม่มีชานพัก = เว้นว่าง · เหล็กหลัก/กันร้าวต่อเนื่องจากช่วงนี้</span>`}</div></td></tr>` + (o.r ? dsgElPickRow('stair', x, o, 9) : ''));
    }).join('')}</table></div>` : '<p class="hint">ไม่มีบันไดในโมเดล — กดเพิ่มบันไดคำนวณเองได้</p>'}
  </div>`;
}
function stairReport(x, o) {
  if (!x || !o || !o.r) return '';
  const r = o.r, C = o.crit, p = o.p, fy = C.fy, pj = S.boq.project || {}, bn = d => RcWsd.barName(d, fy);
  const row = (a, eq, v, u = '', tag = '') => `<tr><td>${a}</td><td class="eq">${eq}</td><td class="r">${v}</td><td>${u}</td><td>${tag}</td></tr>`;
  const ck = k => (r.checks.find(c => c.code === k) || {}).ok;
  return `<div class="card dsg-rep"><div class="dsg-head"><b>การออกแบบบันได คสล. (WSD)</b> · ${esc(dsgPjName(pj))}<br>บันได <b>${esc(x.mark)}</b> (${x.manual ? 'เพิ่มเอง' : esc(x.id)}) · ท้องเรียบ ช่วงเดียว</div>
    <h4>1. ข้อมูล</h4><table class="dsg-calc">
      ${row("f'c / fc / fs", C.main.grade, `${df2(C.fcp, 0)} / ${df2(C.fc, 2)} / ${df2(C.main.fs, 0)}`, 'ksc')}${row('k, j, R', '', `${df2(C.main.k, 4)} · ${df2(C.main.j, 4)} · ${df2(C.main.R, 3)}`, '')}
      ${row('L / t', '', `${df2(p.L)} / ${df2(p.t)}`, 'ม.')}${row('ลูกนอน / ลูกตั้ง', '', `${df2(p.b, 3)} / ${df2(p.h, 3)}`, 'ม.')}
      ${row('น้ำหนักบันได', 'γ·t·√(h²+b²)/b + ½·h·γ', df2(r.self, 1), 'กก./ตร.ม.')}${row('w', '+ SDL + LL', `${df2(r.self, 1)} + ${df2(p.SDL, 0)} + ${df2(p.LL, 0)} = ${df2(r.w, 1)}`, 'กก./ตร.ม.')}
    </table>
    <h4>2. ตรวจ</h4><table class="dsg-calc">
      ${row('M', 'w·L²/8', df2(r.M, 2), 'กก.-ม./ม.')}${row('V', 'w·L/2 − w·d', df2(r.V, 2), 'กก./ม.')}
      ${row('t min', `L/20${fy >= 4000 ? '' : '·(0.4 + fy/7000)'}`, df2(r.hmin, 3), 'ม.', `≤ ${df2(p.t)} ${okTag(ck('hmin'))}`)}
      ${row('d / d ต้องการ', 't − หุ้ม − ½D · √(M/R)', `${df2(r.d, 2)} / ${df2(r.dreq, 2)}`, 'ซม.', okTag(ck('dreq')))}
      ${row('Vc', "0.29√f'c·b·d", df2(r.Vc, 0), 'กก./ม.', okTag(ck('vc')))}${row('Mc', 'R·b·d²', df2(r.Mc, 2), 'กก.-ม./ม.', okTag(ck('mc')))}
    </table>
    <h4>3. เหล็กเสริม</h4><table class="dsg-calc">
      ${row('As', 'M/(fs·j·d)', df2(r.As, 3), 'ตร.ซม./ม.')}${row('ระยะเหล็กหลัก', 'min(A/As, 3t, 0.45, As min)', df2(r.sMain, 2), 'ม.', `ใช้ ${bn(o.d.dm)} @${o.d.sA}`)}
      ${row('As min / ระยะกันร้าว', `ρ·b·t (ρ = ${RcWsd.rhoTemp(fy)}) · min(A/As min, 5t, 0.45)`, `${df2(r.Asmin, 2)} / ${df2(r.sTemp, 2)}`, '', `ใช้ ${bn(o.d.dt)} @${o.d.sB}`)}
      ${row('ยึดหน่วง U', 'V/(Σo·N·j·d)', df2(r.U, 2), 'ksc', `≤ ${df2(Math.min(r.Ua, r.Ucap), 2)} ${okTag(ck('bond'))}`)}
      ${row('แรงลงที่รองรับ', 'w·L/2', df2(r.Vb, 1), 'กก./ม.')}
      ${o.step && o.step.d ? row(`เหล็กตามขั้น ${hb('stStep')}`, 'ดัดตามลูกตั้ง/ลูกนอน ยาว H + L ราบ (ไม่คิดขอ)', df2(p.h * Math.max(1, Math.round(p.L / p.b)) + p.L, 2), 'ม./เส้น', `${tieName(o.step.d)} @${o.step.s}`) : ''}
      ${o.step && o.step.nd ? row('เหล็กมุมจมูก', '1 เส้นต่อขั้น ยาว กว้าง − 2·หุ้ม', Math.max(1, Math.round(p.L / p.b)), 'ขั้น', tieName(o.step.nd)) : ''}
      ${row('เหล็กบนสองปลาย', `ขนาด/ระยะเท่าเหล็กหลัก ยาว ${df2(o.topK || 0.25, 2)}·L จากศูนย์คาน งอยึดเข้าคาน + กันร้าวใต้เหล็กบน`, df2((o.topK || 0.25) * p.L, 2), 'ม. (ราบ)', `${bn(o.d.dm)} @${o.d.sA}`)}
    </table>
    <h4>สรุป ${okTag(o.ok)}</h4><p class="dsg-sum">เหล็กหลัก ${bn(o.d.dm)} @${o.d.sA} ม. · เหล็กกันร้าว ${bn(o.d.dt)} @${o.d.sB} ม. · เหล็กบนสองปลาย ${bn(o.d.dm)} @${o.d.sA} ม.${o.step && o.step.d ? ` · เหล็กตามขั้น ${tieName(o.step.d)} @${o.step.s} ม.` : ''}${o.step && o.step.nd ? ` · มุมจมูก ${tieName(o.step.nd)} ทุกขั้น` : ''}</p>${o.error ? `<p class="d-ng">${esc(o.error)}</p>` : ''}${stairFigs(x, o)}</div>`;
}

// ------------------------------------------------------------------ เหล็กรูปพรรณ ASD (M6 ก้อน 3c · AISC 89 · ตรวจซ้ำจากผล SAP)
// ตกลงกับ Earth 28 พ.ย. 2569: SAP ยังเป็นตัวออกแบบหลัก · หน้านี้ตรวจซ้ำทุกชิ้นด้วยแรงพร้อมกันรายชุด เสนอหน้าตัดเบาสุดที่ผ่าน แล้วจัดชนิด
// ไม่แก้หน้าตัดในโมเดล · ค่าที่แก้ (Lb, KL, หน้าตัด รายประเภท/รายชิ้น) เก็บใน dsg().steel
const STL_CAT = { rafter: 'RF', purlin: 'P', ridge: 'RG', hip: 'HP', valley: 'VL', steel_beam: 'SB', steel_column: 'SC', truss_chord: 'TC', truss_web: 'TW', brace: 'BR', sag_rod: 'SR' };
const STL_GRADES = [['Fe-24', 'Fe-24 (Fy 2,400)'], ['SS400', 'SS400 / SSC400 (Fy 2,450)'], ['Fe-30', 'Fe-30 (Fy 3,000)'], ['SM520', 'SM520 (Fy 3,550)']];
const STL_KEYS = [['KLx', 'KLx'], ['KLy', 'KLy'], ['Lb', 'Lb ปีกบน'], ['LbNeg', 'Lb ปีกล่าง'], ['sec', 'หน้าตัด']];
function dsgStl() {
  const D = dsg(), T = D.steel = D.steel || {}, def = { grade: 'Fe-24', n: 240, sameShape: false, onlyFail: false };
  for (const k in def) if (T[k] === undefined) T[k] = def[k];
  T.byType = T.byType || {}; T.over = T.over || {}; return T;
}
/** ตรวจทุกชิ้นเหล็ก (แคช — analyze ใช้ ~1.5 วิ กับ ท12) → ผลของ SteelChk.analyze หรือ null ถ้าไม่มีชิ้นเหล็ก */
function dsgSteelRun() {
  const m = S.model, T = dsgStl();
  if (!m || typeof SteelChk === 'undefined' || !(m.members || []).some(x => SteelChk.STEEL.includes(x.type))) return null;
  const key = JSON.stringify([T.grade, +T.n || 240, !!T.sameShape, T.byType, T.over]), c = S._stl, R = dsgRes();
  if (c && c.m === m && c.r === R && c.key === key) return c.A;
  const A = SteelChk.analyze(R === m.results ? m : Object.assign({}, m, { results: R }), { mat: T.grade, n: +T.n || 240, byType: T.byType, over: T.over, sameShape: !!T.sameShape });
  A.byId = Object.fromEntries(A.members.map(e => [e.id, e]));
  S._stl = { m, r: R, key, A }; S._stlG = null; return A;
}
/** ชื่อหน้าตัดในโมเดลของชิ้น (ที่ steelsec อ่านได้) */
function dsgStlModelSec(id) {
  const m = S.model, x = (m.members || []).find(y => y.id === id) || {}, sd = (m.sections || []).find(s => s.id === x.section) || {};
  return [x.section, sd.name].filter(Boolean).find(n => SteelSec.props(String(n).replace(/^\[\]-?/, 'BOX'))) || x.section;
}
/** จัดชนิดเหล็ก: cand = หน้าตัดเบาสุดที่ผ่านของชิ้นเอง · score = กก./ม. · ตรวจ = แรงทุกชุดของชิ้นนั้นด้วยหน้าตัดของชนิด */
function dsgSteelGroups(A) {
  const G = dsgGrpOpt(), T = dsgStl(), key = JSON.stringify([G.maxTypes, G.byMark, G.assign, T.sameShape]);
  if (S._stlG && S._stlG.A === A && S._stlG.key === key) return S._stlG.R;
  const E = {}, items = [], skip = [], mk = {};
  // ชื่อในแบบเป็นชื่อชิ้นประกอบ (เช่น โครงถัก T1 มีท่อนหลายขนาด) → ชื่อเดียวกันแต่หน้าตัดในโมเดลต่างกัน แยกกลุ่มตามหน้าตัด
  A.members.forEach(e => { if (e.mark) (mk[e.type + '|' + e.mark] = mk[e.type + '|' + e.mark] || new Set()).add(dsgStlModelSec(e.id)); });
  for (const e of A.members) {
    if (!e.p || !e.res || !e.fl || !e.fl.length) { skip.push(e.id); continue; }
    E[e.id] = e;
    const sh = T.sameShape ? ` ${e.p.flat ? e.p.B + '×' + e.p.H : e.p.H + '×' + e.p.B}` : '';
    items.push({ id: e.id, cat: STL_CAT[e.type] || e.type, size: (e.p.famName || e.p.fam) + sh, mark: e.mark ? (mk[e.type + '|' + e.mark].size > 1 ? `${e.mark} ${dsgStlModelSec(e.id)}` : e.mark) : '', score: +(e.sug ? e.sug.w : e.p.w), cand: e.sug ? e.sug.name : e.sec });
  }
  const groups = DsgGroup.group(items, (id, k) => SteelChk.trySec(E[id], k), { maxTypes: +G.maxTypes || 3, byMark: G.byMark !== false, assign: G.assign, key: k => k })
    .map(g => Object.assign(g, { kind: 'stl', type: E[g.ids[0]].type }));
  let wModel = 0, wGrp = 0;
  for (const g of groups) {
    const ms = new Set(), bad = [], q = SteelSec.props(String(g.cand).replace(/^\[\]-?/, 'BOX'));
    g.w = q ? q.w : g.score; g.len = 0;
    for (const id of g.ids) {
      const e = E[id], s0 = dsgStlModelSec(id); ms.add(s0);
      if (!SteelChk.trySec(e, s0).ok) bad.push(id);
      const p0 = SteelSec.props(String(s0).replace(/^\[\]-?/, 'BOX'));
      g.len += e.br.L; wModel += e.br.L * (p0 ? p0.w : 0); wGrp += e.br.L * g.w;
    }
    g.draw = { text: [...ms].join(' / '), bad, n: g.ids.length };
  }
  const R = { groups, skip, E, wModel, wGrp };
  S._stlG = { A, key, R }; return R;
}
const stlEq = e => {
  if (!e.res || !e.res.worst) return '';
  const w = e.res.worst, d = e.defl && e.defl.worst.ratio > (e.res.ratio || 0) ? e.defl : null;
  return d ? `การโก่งตัว${d.cant ? ' (ช่วงยื่น)' : ''}` : `${w.govern}${w.eq ? ' · ' + w.eq : ''}`;
};
function stlCard(A, R) {
  if (!A) return '';
  const T = dsgStl(), D = dsg(), G = dsgGrpOpt(), opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  const ord = t => SteelChk.STEEL.indexOf(t), nat = (a, b) => a.localeCompare(b, 'en', { numeric: true });
  const mem = A.members.slice().sort((a, b) => ord(a.type) - ord(b.type) || nat(a.id, b.id));
  const chk = mem.filter(e => e.res && e.res.rows), nOk = chk.filter(e => e.ok).length, nNg = chk.length - nOk;
  const types = [...new Set(mem.map(e => e.type))];
  const tCell = (t, k) => { const v = (T.byType[t] || {})[k]; return `${k === 'sec' ? '<span class="stl-secw">' : ''}<input class="price${v !== undefined && v !== '' ? ' ov' : ''}" data-stt="${esc(t)}" data-sk="${k}" ${k === 'sec' ? '' : 'inputmode="decimal"'} value="${v !== undefined ? esc(v) : ''}" placeholder="${k === 'sec' ? 'ตามโมเดล' : 'อัตโนมัติ'}">${k === 'sec' ? stlPickBtn('t:' + t) + '</span>' : ''}`; };
  const typeRows = types.map(t => {
    const es = mem.filter(e => e.type === t), secs = [...new Set(es.map(e => dsgStlModelSec(e.id)))];
    return `<tr><td class="c-name"><b>${esc(SteelChk.TYPE_TH[t] || t)}</b></td><td class="r">${es.length}</td><td>${esc(secs.join(', '))}</td>${STL_KEYS.map(([k]) => `<td data-l="${k}">${tCell(t, k)}</td>`).join('')}</tr>`
      + (S.stlPick && S.stlPick.key === 't:' + t ? `<tr class="stl-pickrow"><td colspan="${3 + STL_KEYS.length}">${stlPickPanel(A, 't:' + t)}</td></tr>` : '');
  }).join('');
  const show = T.onlyFail ? mem.filter(e => e.res && e.ok === false) : mem;
  const rows = show.map(e => {
    const w = e.res && e.res.worst, d = e.defl, ov = e.ov || {}, sel = D.sel === 'stl:' + e.id;
    const lb = w && w.Lb != null && (w.fbx || w.fby) ? `${df2(w.Lb)} / ${df2(w.Cb)}<br><span class="hint">${esc(w.LbHow === 'ค่าตั้งต้น' ? 'ระยะค้ำยันของชิ้นส่วน' : w.LbHow || '')}</span>` : w && w.KLr ? `<span class="hint">KL/r ${df2(w.KLr, 0)}</span>` : '-';
    return `<tr class="row ${sel ? 'sel' : ''}" data-sm="${esc(e.id)}"><td class="c-name"><b>${esc(e.mark)}</b> <span class="hint">${esc(e.id)}</span>${Object.keys(ov).length ? '<span class="src">แก้เอง</span>' : ''}</td>
      <td data-l="ประเภท">${esc(e.typeTh)}</td><td data-l="หน้าตัด">${esc(e.sec)}${ov.sec ? ' <span class="src">แทน</span>' : ''}</td>
      ${e.res && e.res.rows ? `<td class="r" data-l="อัตราส่วน">${df2(e.ratio)}</td><td data-l="คุมโดย">${esc(stlEq(e))}</td><td data-l="ชุดวิกฤต">${esc(w.combo || '')}${w.st != null ? ` <span class="hint">@${df2(w.st)} ม.</span>` : ''}</td>
      <td data-l="Lb (ม.) / Cb">${lb}</td><td class="r" data-l="การโก่ง (ซม.)">${d ? `${df2(d.worst.d)} / ${df2(d.worst.allow)}${d.cant ? ' <span class="hint">ยื่น</span>' : ''}` : '-'}</td>
      <td data-l="เสนอ">${e.sug ? `${esc(e.sug.name)} <span class="hint">${df2(e.sug.w)} กก./ม. · ${df2(e.sug.ratio)}</span>${e.sug.name === e.sec ? ' <span class="hint">(เดิม)</span>' : ''}` : '<span class="warnline">ไม่มีหน้าตัดในตระกูลที่ผ่าน</span>'}</td>
      <td>${e.ok ? '<span class="pill ok">ผ่าน</span>' : '<span class="pill err">ไม่ผ่าน</span>'}</td>`
      : `<td colspan="7"><span class="hint">${e.p ? 'ไม่มีผลวิเคราะห์ของชิ้นนี้' : esc(((e.res || {}).worst || {}).warn || '')}</span></td>`}</tr>`;
  }).join('');
  const gName = cat => R.groups.filter(g => g.cat === cat).map(g => g.name);
  const grows = R.groups.map(g => {
    const umax = Math.max(...Object.values(g.util));
    const chips = g.ids.map(id => `<span class="grp-chip">${esc(id)}${id === g.gov ? ' ★' : ''} <span class="hint">${df2(g.util[id], 2)}</span><select data-gmove="${esc(id)}" title="ย้ายไปชนิด">${[`<option value="">${G.assign[id] ? 'คืนอัตโนมัติ' : '⇄'}</option>`].concat(gName(g.cat).map(nm => `<option value="${esc(nm)}" ${G.assign[id] === nm ? 'selected' : ''}>${esc(nm)}</option>`), ['<option value="__new">+ ชนิดใหม่…</option>']).join('')}</select></span>`).join(' ');
    const dr = g.draw.bad.length ? `<span class="warnline">${esc(g.draw.text)} — ไม่ผ่าน ${g.draw.bad.length}/${g.draw.n} ชิ้น: ${esc(g.draw.bad.join(', '))}</span>` : `${esc(g.draw.text)} <span class="pill ok">ผ่าน ${g.draw.n} ชิ้น</span>`;
    return `<tr><td class="c-name"><b>${esc(g.name)}</b>${g.fromMark ? ' <span class="src">ตามแบบ</span>' : g.fixed ? ' <span class="src">ตั้งเอง</span>' : ''}</td><td>${esc(SteelChk.TYPE_TH[g.type] || g.type)}</td><td class="r">${g.ids.length}</td><td class="r">${df2(g.len)}</td>
      <td class="dsg-rb">${esc(g.cand)} <span class="hint">${df2(g.w)} กก./ม.</span>${g.fails.length ? `<span class="warnline">ไม่ผ่าน: ${esc(g.fails.join(', '))} — แยกชนิดหรือแก้หน้าตัด</span>` : ''}</td><td class="r">${df2(umax, 2)}</td><td class="dsg-rb">${dr}</td><td class="grp-ids">${chips}</td></tr>`;
  }).join('');
  return `<div class="card"><h2>เหล็กรูปพรรณ ASD (AISC 89) <span class="hint">ตรวจ ${chk.length}/${mem.length} ชิ้น · ผ่าน ${nOk}${nNg ? ` · <b class="d-ng">ไม่ผ่าน ${nNg}</b>` : ''}</span></h2>
    <p class="hint">ตรวจซ้ำจาก${dsgSrc() === 'SAP' ? 'ผล SAP' : DSG_WEB}ทุกชุดตัวคูณน้ำหนักบรรทุก (แรงที่เกิดพร้อมกันที่ทุกจุดต่อ) · แรงอัด+ดัด H1 เต็ม (Cm 0.85) · แรงดึง+ดัด H2 · LTB ของ C ใช้ max(F1-6/7, F1-8) · Lb ปีกบน = ระยะจุดต่อ (แป) · Lb ปีกล่าง = จุดรองรับ↔จุดดัดกลับ พร้อม Cb จากแผนภาพโมเมนต์ · K = 1 · ผนังบางเกิน b/t เตือนอย่างเดียว · การโก่งตัวจากการเคลื่อนที่ของจุดในผลวิเคราะห์ L/${esc(T.n)} (ช่วงยื่น 2L/${esc(T.n)}) · ไม่แก้หน้าตัดในโมเดล — ใช้เป็นข้อมูลแก้แบบ/โมเดล SAP เอง</p>
    ${A.warn.length ? `<p class="d-ng">${A.warn.map(esc).join('<br>')}</p>` : ''}
    <div class="form-grid dsg-crit">
      <label>เกรดเหล็ก<select data-stc="grade">${STL_GRADES.map(([v, t]) => opt(v, T.grade, t)).join('')}</select></label>
      <label>การโก่งตัวยอมให้ L/n<input data-stc="n" inputmode="numeric" value="${esc(T.n)}"></label>
      <label>เสนอหน้าตัด<select data-stc="sameShape">${opt(0, T.sameShape ? 1 : 0, 'ตระกูลเดิม ทุกขนาด')}${opt(1, T.sameShape ? 1 : 0, 'ขนาดเดิม เปลี่ยนแค่ความหนา')}</select></label>
    </div>
    <h4>แก้ค่ารายประเภท <span class="hint">(ม. · ว่าง = อ่านจากโมเดล · ค่ารายชิ้นแก้ในรายการคำนวณของชิ้น · หน้าตัดแทน = ลองหน้าตัดอื่นโดยไม่แก้โมเดล)</span></h4>
    <div class="table-wrap"><table class="boq dsg-tab"><tr><th>ประเภท</th><th>จำนวน</th><th>หน้าตัดในโมเดล</th>${STL_KEYS.map(([, t]) => `<th>${t}</th>`).join('')}</tr>${typeRows}</table></div>
    <h4>รายชิ้น <span class="hint">${show.length} ชิ้น · แตะแถวเพื่อดูรายการคำนวณ</span> <label class="ck hint"><input type="checkbox" data-stc="onlyFail" ${T.onlyFail ? 'checked' : ''}> แสดงเฉพาะชิ้นที่ไม่ผ่าน</label></h4>
    <div class="table-wrap"><table class="boq dsg-tab"><tr><th>ชิ้น</th><th>ประเภท</th><th>หน้าตัด</th><th>อัตราส่วน</th><th>คุมโดย</th><th>ชุดวิกฤต</th><th>Lb (ม.) / Cb</th><th>การโก่ง / ยอมให้ (ซม.)</th><th>เสนอ (เบาสุดที่ผ่าน)</th><th></th></tr>${rows}</table></div>
    ${R && R.groups.length ? `<h4>ชนิดเหล็ก (จัดกลุ่ม) <span class="hint">${R.groups.length} ชนิด · น้ำหนักตามโมเดล ${df2(R.wModel, 1)} กก. → ตามชนิด ${df2(R.wGrp, 1)} กก.</span></h4>
    <p class="hint">ชิ้นที่มีชื่อในแบบใช้ชื่อในแบบเป็นกลุ่ม · ไม่มีชื่อ = ตามประเภทและตระกูลหน้าตัด แบ่งตามน้ำหนักไม่เกินจำนวนชนิดที่ตั้งในการ์ดชนิดคาน/เสา · หน้าตัดของชนิด = หน้าตัดเบาสุดที่ผ่านทุกชิ้นในชนิด (★ = ชิ้นที่คุม · ตัวเลขข้างชื่อชิ้น = อัตราส่วนเมื่อใช้หน้าตัดของชนิด)</p>
    <div class="table-wrap"><table class="boq dsg-tab"><tr><th>ชนิด</th><th>ประเภท</th><th>จำนวน</th><th>ยาวรวม (ม.)</th><th>หน้าตัดของชนิด</th><th>ใช้งานสูงสุด</th><th>หน้าตัดในโมเดล</th><th>ชิ้น (ย้ายชนิดได้)</th></tr>${grows}</table></div>` : ''}
    ${R && R.skip.length ? `<p class="hint">ไม่ได้จัดกลุ่ม (ไม่มีแรง/อ่านหน้าตัดไม่ได้): ${esc(R.skip.join(', '))}</p>` : ''}
  </div>`;
}
/** รายการคำนวณชิ้นเหล็ก · print = ไม่ใส่ช่องแก้ค่า */
function stlReport(e, print) {
  if (!e) return '';
  const pj = S.boq.project || {}, p = e.p, T = dsgStl(), u = T.over[e.id] || {};
  const row = (a, eq, v, un = '', tag = '') => `<tr><td>${a}</td><td class="eq">${eq}</td><td class="r">${v}</td><td>${un}</td><td>${tag}</td></tr>`;
  const head = `<div class="card dsg-rep"><div class="dsg-head"><b>การตรวจสอบองค์อาคารเหล็กรูปพรรณ (AISC-ASD 1989)</b> · ${esc(dsgPjName(pj))}<br>ชิ้น <b>${esc(e.mark)}</b> (${esc(e.id)}) · ${esc(e.typeTh)} · ${esc(e.sec)}${e.ov && e.ov.sec ? ' (หน้าตัดแทน — ในโมเดล ' + esc(dsgStlModelSec(e.id)) + ')' : ''}</div>`;
  const ovf = print ? '' : `<div class="dsg-crit form-grid stl-ov">${STL_KEYS.map(([k, t]) => `<label>${t}${k === 'sec' ? '' : ' (ม.)'}${k === 'sec' ? '<span class="stl-secw">' : ''}<input class="${u[k] !== undefined ? 'ov' : ''}" data-smo="${esc(e.id)}" data-sk="${k}" ${k === 'sec' ? '' : 'inputmode="decimal"'} value="${u[k] !== undefined ? esc(u[k]) : ''}" placeholder="${k === 'sec' ? esc(e.sec) : k === 'Lb' || k === 'LbNeg' ? 'อัตโนมัติ' : df2(e.br[k], 2)}">${k === 'sec' ? stlPickBtn('m:' + e.id) + '</span>' : ''}</label>`).join('')}</div>${S.stlPick && S.stlPick.key === 'm:' + e.id && S._stl ? stlPickPanel(S._stl.A, 'm:' + e.id) : ''}<p class="hint">แก้ค่ารายชิ้น (ว่าง = ใช้ค่ารายประเภท/อ่านจากโมเดล) · Lb ที่กรอกเองใช้ Cb = 1</p>`;
  if (!p) return head + ovf + `<p class="d-ng">อ่านหน้าตัด "${esc(e.sec)}" ไม่ได้</p></div>`;
  if (!e.res || !e.res.rows) return head + ovf + '<p class="hint">ไม่มีผลวิเคราะห์ของชิ้นนี้</p></div>';
  const w = e.res.worst, f = e.fl[e.res.rows.indexOf(w)] || {}, mat = SteelASD.material(T.grade);
  const s1 = `<h4>1. หน้าตัดและวัสดุ</h4><table class="dsg-calc">
    ${row('หน้าตัด', `${esc(p.famName || p.fam)} · ${p.src === 'table' ? 'ค่าจากตารางหน้าตัดเหล็ก' : 'คำนวณแบบหน้าตัดผนังบาง'}${p.flat ? ' · วางแบน (สลับแกน)' : ''}`, esc(p.name), '', '')}
    ${row('A / w', '', `${df2(p.A)} / ${df2(p.w)}`, 'ตร.ซม., กก./ม.')}
    ${row('Ix / Iy', 'แกน x = แกนหลักของหน้าตัด', `${df2(p.Ix, 1)} / ${df2(p.Iy, 1)}`, 'ซม.⁴')}
    ${row('Sx / Sy', '', `${df2(p.Sx)} / ${df2(p.Sy)}`, 'ซม.³')}
    ${row('rx / ry' + (p.rT ? ' / rT' : ''), '', `${df2(p.rx)} / ${df2(p.ry)}${p.rT ? ' / ' + df2(p.rT) : ''}`, 'ซม.')}
    ${row('Fy / Fu / E', esc(mat.grade), `${df2(mat.Fy, 0)} / ${df2(mat.Fu, 0)} / ${df2(mat.E, 0)}`, 'ksc')}
  </table>${p.tableNote ? `<p class="d-note">${esc(p.tableNote)}</p>` : ''}`;
  const src = k => (u[k] !== undefined ? 'ค่าที่กำหนด' : (T.byType[e.type] || {})[k] !== undefined ? 'ค่าที่กำหนด' : '');
  const s2 = `<h4>2. ความยาวและระยะค้ำ (K = 1)</h4><table class="dsg-calc">
    ${row('L', 'ความยาวชิ้น', df2(e.br.L), 'ม.')}
    ${row('KLx / KLy', src('KLx') || src('KLy') || 'ระหว่างจุดต่อ', `${df2(e.opt.Lx)} / ${df2(e.opt.Ly)}`, 'ม.')}
    ${row('Lb ปีกบน', src('Lb') || 'ระหว่างจุดต่อ (แป/ชิ้นที่มาต่อ)', df2(e.lbo.Lb != null ? e.lbo.Lb : e.br.Lb), 'ม.')}
    ${row('Lb ปีกล่าง', src('LbNeg') || 'ระหว่างจุดรองรับถึงจุดดัดกลับ', df2(e.lbo.LbNeg != null ? e.lbo.LbNeg : e.br.LbNeg), 'ม.')}
  </table>`;
  const comp = w.fa != null, ten = w.ft != null, bend = w.fbx || w.fby;
  const s3 = `<h4>3. ตรวจชุดวิกฤต ${esc(w.combo || '')}${w.st != null ? ` ที่ ${df2(w.st)} ม. จากปลาย i` : ''}</h4><table class="dsg-calc">
    ${row('แรง', 'P (+ดึง −อัด) · M3 · M2 · V2 · V3', `${df2(f.P, 0)} · ${df2(f.Mx, 1)} · ${df2(f.My, 1)} · ${df2(f.V2, 0)} · ${df2(f.V3, 0)}`, 'กก., กก.-ม.')}
    ${comp ? row('fa / Fa', `fa = P/A · Fa (E2-1/E2-2) KL/r = ${df2(w.KLr, 1)}, Cc = ${df2(w.Cc, 1)}`, `${df2(w.fa)} / ${df2(w.Fa)}`, 'ksc', df2(w.fa / w.Fa, 3)) : ''}
    ${ten ? row('ft / Ft', `ft = P/A · Ft = min(0.6Fy, 0.5Fu·Ae/Ag) · L/r = ${df2(w.Lr, 1)}`, `${df2(w.ft)} / ${df2(w.Ft)}`, 'ksc', df2(w.ft / w.Ft, 3)) : ''}
    ${bend ? row('fbx / Fbx', `fbx = Mx/Sx · ${esc(w.FbxHow || '')}`, `${df2(w.fbx)} / ${df2(w.Fbx)}`, 'ksc', df2(w.fbx / w.Fbx, 3)) : ''}
    ${bend ? row('Lb / Cb', esc(w.LbHow === 'ค่าตั้งต้น' ? 'ระยะค้ำยันของชิ้นส่วน' : w.LbHow || ''), `${df2(w.Lb)} / ${df2(w.Cb)}`, 'ม.') : ''}
    ${bend ? row('fby / Fby', `fby = My/Sy · ${esc(w.FbyHow || '')}`, `${df2(w.fby)} / ${df2(w.Fby)}`, 'ksc', df2(w.fby / w.Fby, 3)) : ''}
    ${w.eq === 'H1-1/H1-2' ? row('H1-1', `fa/Fa + Cmx·fbx/((1−fa/F′ex)·Fbx) + Cmy·fby/((1−fa/F′ey)·Fby) · Cm ${w.Cmx} · F′ex ${df2(w.Fex, 0)} · F′ey ${df2(w.Fey, 0)}`, df2(w.H1_1, 3), '', okTag(w.H1_1 <= 1)) + row('H1-2', 'fa/(0.6Fy) + fbx/Fbx + fby/Fby', df2(w.H1_2, 3), '', okTag(w.H1_2 <= 1)) : ''}
    ${w.eq === 'H1-3' ? row('H1-3', 'fa/Fa ≤ 0.15 → fa/Fa + fbx/Fbx + fby/Fby', df2(w.ratios.comb, 3), '', okTag(w.ratios.comb <= 1)) : ''}
    ${w.eq === 'H2-1' ? row('H2-1', 'ft/Ft + fbx/Fbx + fby/Fby', df2(w.ratios.comb, 3), '', okTag(w.ratios.comb <= 1)) : ''}
    ${w.eq === 'fbx/Fbx + fby/Fby' ? row('แรงดัด', 'fbx/Fbx + fby/Fby', df2(w.ratios.bend, 3), '', okTag(w.ratios.bend <= 1)) : ''}
    ${w.eq === 'fa/Fa' || w.eq === 'P/Pt' ? row('แรงตามแกน', esc(w.eq), df2(w.ratios.axial, 3), '', okTag(w.ratios.axial <= 1)) : ''}
    ${row('fv / Fv', 'fv = V/Av · Fv = 0.4Fy', `${df2(w.fv)} / ${df2(w.Fv)}`, 'ksc', okTag(w.ratios.shear <= 1))}
    ${w.ratios.slender != null ? row('ความชะลูด', comp ? 'KL/r ≤ ' + (e.opt.slendComp || 200) : 'L/r ≤ ' + e.opt.slendTen, df2(w.ratios.slender, 3), '', okTag(w.ratios.slender <= 1)) : ''}
  </table>${(w.warn || []).length ? `<p class="d-note">${w.warn.map(esc).join('<br>')}</p>` : ''}`;
  const d = e.defl;
  const s4 = `<h4>4. การโก่งตัว</h4>` + (d ? `<table class="dsg-calc">
    ${row(d.cant ? 'ช่วงยื่น' : 'ช่วง', print ? 'ระยะระหว่างจุดรองรับ' : `${esc(d.from)} → ${esc(d.to)}`, df2(d.span), 'ม.')}
    ${row('Δ / ยอมให้', `${d.cant ? '2L' : 'L'}/${esc(T.n)} · ชุด ${esc(d.worst.combo)}${d.worst.mid ? ' · กลางช่วงคำนวณ 5qL⁴/384EI + (Ma+Mb)L²/16EI' : ' · การเคลื่อนที่ของจุดเทียบเส้นตรงระหว่างจุดรองรับ'}${d.scaled ? ` · ปรับตาม Ix (×${df2(d.scaled, 3)})` : ''}`, `${df2(d.worst.d, 3)} / ${df2(d.worst.allow, 3)}`, 'ซม.', okTag(d.worst.ratio <= 1))}
  </table>` : '<p class="hint">ไม่ตรวจ (ไม่ใช่ชิ้นรับแรงดัดหลัก หรือช่วงสั้นกว่า 0.30 ม.)</p>');
  const best = {}; e.res.rows.forEach((r, i) => { if (!best[r.combo] || r.ratio > best[r.combo].r.ratio) best[r.combo] = { r, f: e.fl[i] }; });
  const top = Object.values(best).sort((a, b) => b.r.ratio - a.r.ratio).slice(0, 6);
  const s5 = `<h4>5. ชุดตัวคูณน้ำหนักบรรทุกที่อัตราส่วนสูงสุด (${top.length} จาก ${Object.keys(best).length} ชุด)</h4><div class="table-wrap"><table class="boq dsg-tab"><tr><th>ชุด</th><th>ที่ (ม.)</th><th>P</th><th>M3</th><th>M2</th><th>V2</th><th>Lb / Cb</th><th>สมการ</th><th>อัตราส่วน</th></tr>
    ${top.map(({ r, f: q }) => `<tr><td>${esc(r.combo)}</td><td class="r">${df2(r.st)}</td><td class="r">${df2(q.P, 0)}</td><td class="r">${df2(q.Mx, 1)}</td><td class="r">${df2(q.My, 1)}</td><td class="r">${df2(q.V2, 0)}</td><td class="r">${r.Lb != null && (r.fbx || r.fby) ? df2(r.Lb) + ' / ' + df2(r.Cb) : '-'}</td><td>${esc(r.eq || '')}</td><td class="r">${df2(r.ratio, 3)}</td></tr>`).join('')}</table></div>`;
  const sum = `<h4>สรุป ${okTag(e.ok)}</h4><p class="dsg-sum">อัตราส่วนสูงสุด ${df2(e.ratio, 3)} (${esc(stlEq(e))})${print ? '' : ' · ' + (e.sug ? `หน้าตัดเบาสุดที่ผ่าน ${esc(e.sug.name)} ${df2(e.sug.w)} กก./ม. อัตราส่วน ${df2(e.sug.ratio, 3)}` : 'ไม่มีหน้าตัดในตระกูลที่ผ่าน')}${!print && S._stlG && S._stlG.R ? (g => g ? ` · ชนิด ${esc(g.name)} ใช้ ${esc(g.cand)} (${df2(g.util[e.id], 3)})` : '')(S._stlG.R.groups.find(g => g.ids.includes(e.id))) : ''}</p>`;
  return head + ovf + s1 + s2 + s3 + s4 + s5 + sum + '</div>';
}
/**
 * ตัวเลือกหน้าตัดเหล็ก (29 พ.ย. 2569): รายชิ้น key 'm:<id>' · รายประเภท key 't:<type>'
 * ทุกตระกูลใน SteelSec.FAMS (ตระกูลปัจจุบันขึ้นก่อน · ข้ามตระกูลได้) เรียงเบา→หนัก · กก./ม. + อัตราส่วน + ผ่าน/ไม่ผ่าน
 * อัตราส่วนคิดทีละช่วง (trySec ≈ 4 ms/ครั้ง) เก็บแคชไว้ในผลตรวจ A (A ใหม่ = แคชใหม่)
 * รายประเภท: อัตราส่วนมากสุดของทุกชิ้นในประเภท (ยกเว้นชิ้นที่แก้หน้าตัดรายชิ้น) · ไล่ชิ้นวิกฤตก่อน พบชิ้นไม่ผ่าน = หยุด บอกชิ้นนั้น
 */
const stlPickBtn = key => `<button type="button" class="btn small no-print" data-spick="${esc(key)}" title="เลือกจากรายการ (ทุกตระกูล)">${S.stlPick && S.stlPick.key === key ? '▴' : 'เลือก ▾'}</button>`;
function stlPickMembers(A, key) {
  const [k, v] = [key.slice(0, 1), key.slice(2)], T = dsgStl();
  if (k === 'm') return A.byId[v] ? [A.byId[v]] : [];
  return A.members.filter(e => e.type === v && e.res && e.res.rows && !(T.over[e.id] && T.over[e.id].sec)).sort((a, b) => (b.ratio || 0) - (a.ratio || 0));
}
function stlPickCalc(A, key, name) {
  const C = A._pick = A._pick || {}, ck = key + '|' + name;
  if (C[ck]) return C[ck];
  const es = stlPickMembers(A, key), T = A._try = A._try || {};
  if (!es.length) return (C[ck] = { ratio: NaN, ok: false, n: 0 });
  let mx = 0, by = '';
  for (const e of es) {
    const tk = e.id + '|' + name, r = T[tk] || (T[tk] = (q => ({ ratio: q.ratio, ok: q.ok }))(SteelChk.trySec(e, name)));
    if (!(r.ratio <= mx)) { mx = r.ratio; by = e.id; }
    if (!r.ok) return (C[ck] = { ratio: r.ratio, ok: false, by: e.id, cut: es.length > 1, n: es.length });
  }
  return (C[ck] = { ratio: mx, ok: true, by, n: es.length });
}
function stlPickCell(r, multi) {
  if (!r) return '<span class="hint">…</span>';
  if (!isFinite(r.ratio)) return '<span class="hint">ตรวจไม่ได้</span>';
  return `${df2(r.ratio, 3)}${multi && r.by ? ` <span class="hint">${r.cut ? 'ชิ้น ' : 'คุม '}${esc(r.by)}</span>` : ''} ${r.ok ? '<span class="pill ok">ผ่าน</span>' : '<span class="pill err">ไม่ผ่าน</span>'}`;
}
function stlPickPanel(A, key) {
  if (!A) return '';
  const T = dsgStl(), P = S.stlPick, multi = key[0] === 't', es = stlPickMembers(A, key);
  const cur = multi ? ((T.byType[key.slice(2)] || {}).sec || '') : ((T.over[key.slice(2)] || {}).sec || '');
  const base = multi ? (es[0] ? dsgStlModelSec(es[0].id) : '') : dsgStlModelSec(key.slice(2));
  const f0 = (SteelSec.parse(cur || (multi ? base : (A.byId[key.slice(2)] || {}).sec) || '') || {}).fam || 'CL';
  const fams = [f0].concat(Object.keys(SteelSec.FAMS).filter(f => f !== f0)), fam = P.fam && fams.includes(P.fam) ? P.fam : f0;
  const list = SteelSec.family(fam), C = A._pick || {};
  const rows = list.map(q => `<tr${q.name === (cur || base) ? ' class="sel"' : ''}><td><b>${esc(q.name)}</b>${q.name === base ? ' <span class="hint">ในโมเดล</span>' : ''}</td><td class="r">${df2(q.w)}</td><td data-spr="${esc(q.name)}">${stlPickCell(C[key + '|' + q.name], multi)}</td><td><button type="button" class="btn small" data-spuse="${esc(q.name)}">ใช้</button></td></tr>`).join('');
  return `<div class="stl-pick no-print" data-spk="${esc(key)}"><div class="stl-pickh">${fams.map(f => `<button type="button" class="btn small${f === fam ? '' : ' ghost'}" data-spfam="${f}">${esc(SteelSec.FAMS[f])}${f === f0 ? ' ·ตระกูลเดิม' : ''}</button>`).join(' ')}
    <button type="button" class="btn small ghost" data-spuse="" title="กลับไปใช้ตามโมเดล/ค่ารายประเภท">ตามโมเดล</button> <button type="button" class="btn small ghost" data-spick="${esc(key)}" title="ปิด">✕</button></div>
    <p class="hint">${multi ? `อัตราส่วนมากสุดของ ${es.length} ชิ้นในประเภท (ไม่นับชิ้นที่แก้หน้าตัดรายชิ้น) · ไล่ชิ้นวิกฤตก่อน พบชิ้นไม่ผ่านหยุดและบอกชิ้นนั้น` : 'อัตราส่วนของชิ้นนี้ด้วยแรงชุดเดิม'} · เปลี่ยนตระกูลแล้วการตรวจเปลี่ยนตามชนิดหน้าตัด (เช่น ท่อกล่องไม่มี LTB) · วางแกนตามหน้าตัดในโมเดล · ไม่มีในรายการ พิมพ์ชื่อในช่องได้</p>
    <div class="table-wrap"><table class="boq dsg-tab"><tr><th>หน้าตัด</th><th>กก./ม.</th><th>อัตราส่วน</th><th></th></tr>${rows}</table></div></div>`;
}
/** คิดอัตราส่วนในตัวเลือกทีละช่วง (≈ 40 ms) แล้วเติมช่อง · หยุดเมื่อปิด/เปลี่ยนตระกูล/วาดใหม่ */
function stlPickFill() {
  const P = S.stlPick, box = typeof document !== 'undefined' && document.querySelector && document.querySelector('#dsg-body .stl-pick');
  if (!P || !box || !S._stl) return;
  const A = S._stl.A, key = box.dataset.spk, tok = P.tok = (P.tok || 0) + 1, multi = key[0] === 't';
  const cells = [...box.querySelectorAll('[data-spr]')];
  const step = () => {
    if (S.stlPick !== P || P.tok !== tok || !box.isConnected) return;
    const t0 = Date.now();
    while (cells.length && Date.now() - t0 < 40) { const c = cells.shift(); c.innerHTML = stlPickCell(stlPickCalc(A, key, c.dataset.spr), multi); }
    if (cells.length) setTimeout(step, 0);
  };
  step();
}
/** ตารางสรุปสำหรับพิมพ์ */
function stlSumReport(A, R) {
  const pj = S.boq.project || {}, T = dsgStl();
  const mem = A.members.filter(e => e.res && e.res.rows);
  return `<div class="card dsg-rep"><div class="dsg-head"><b>สรุปตรวจเหล็กรูปพรรณ ASD (AISC 1989)</b> · ${esc(dsgPjName(pj))}<br>${esc(SteelASD.material(T.grade).grade)} · การโก่งตัว L/${esc(T.n)} · ${mem.length} ชิ้น ผ่าน ${mem.filter(e => e.ok).length}</div>
    <table class="dsg-calc"><tr><td>ชิ้น</td><td>ประเภท · หน้าตัด</td><td class="r">อัตราส่วน</td><td>ชุดวิกฤต</td><td></td></tr>
    ${mem.map(e => `<tr><td>${esc(e.mark)} ${esc(e.id)}</td><td class="eq">${esc(e.typeTh)} · ${esc(e.sec)} · ${esc(stlEq(e))}</td><td class="r">${df2(e.ratio, 3)}</td><td>${esc(e.res.worst.combo || '')}</td><td>${okTag(e.ok)}</td></tr>`).join('')}</table>
    ${R && R.groups.length ? `<h4>ชนิดเหล็ก</h4><table class="dsg-calc"><tr><td>ชนิด</td><td>ประเภท · ชิ้น</td><td class="r">หน้าตัด</td><td>ใช้งานสูงสุด</td><td></td></tr>
    ${R.groups.map(g => `<tr><td>${esc(g.name)}</td><td class="eq">${esc(SteelChk.TYPE_TH[g.type] || g.type)} · ${g.ids.length} ชิ้น (คุม ${esc(g.gov)})</td><td class="r">${esc(g.cand)}</td><td>${df2(Math.max(...Object.values(g.util)), 3)}</td><td>${okTag(!g.fails.length)}</td></tr>`).join('')}</table>` : ''}</div>`;
}
function bindSteel() {
  const T = dsgStl(), D = dsg(), re = () => { autosave(); renderDesign(); };
  const num = v => { const s = String(v).trim().replace(/,/g, ''); return s === '' ? undefined : Math.abs(+s); };
  const setOv = (o, k, el) => {
    const raw = el.value.trim();
    if (k === 'sec') {
      if (!raw) { delete o.sec; return true; }
      if (!SteelSec.props(raw.replace(/^\[\]-?/, 'BOX'))) { toast(`อ่านหน้าตัด "${raw}" ไม่ได้ — ใช้รูปแบบ C100x50x20x2.3 · 2C100x50x20x2.3 · BOX50x25x2.0 · WF150x75x5x7`); el.value = o.sec || ''; return false; }
      o.sec = raw.replace(/^\[\]-?/, 'BOX'); return true;
    }
    const v = num(raw); if (v === undefined || !isFinite(v) || v <= 0) delete o[k]; else o[k] = v; return true;
  };
  $$('#dsg-body [data-stc]').forEach(el => el.onchange = () => {
    const k = el.dataset.stc;
    if (k === 'onlyFail') T.onlyFail = el.checked; else if (k === 'sameShape') T.sameShape = el.value === '1'; else if (k === 'n') T.n = Math.max(60, Math.round(+el.value) || 240); else T[k] = el.value;
    re();
  });
  $$('#dsg-body [data-stt]').forEach(el => el.onchange = () => {
    const t = el.dataset.stt, o = T.byType[t] = T.byType[t] || {};
    if (setOv(o, el.dataset.sk, el)) { if (!Object.keys(o).length) delete T.byType[t]; re(); }
  });
  $$('#dsg-body [data-smo]').forEach(el => el.onchange = () => {
    const id = el.dataset.smo, o = T.over[id] = T.over[id] || {};
    if (setOv(o, el.dataset.sk, el)) { if (!Object.keys(o).length) delete T.over[id]; D.sel = 'stl:' + id; re(); }
  });
  $$('#dsg-body [data-spick]').forEach(b => b.onclick = ev => {
    ev.preventDefault(); ev.stopPropagation(); const k = b.dataset.spick;
    S.stlPick = S.stlPick && S.stlPick.key === k ? null : { key: k };
    if (k[0] === 'm') D.sel = 'stl:' + k.slice(2);
    renderDesign();
  });
  $$('#dsg-body .stl-pick').forEach(box => {
    const key = box.dataset.spk, id = key.slice(2);
    box.querySelectorAll('[data-spfam]').forEach(b => b.onclick = ev => { ev.stopPropagation(); S.stlPick = { key, fam: b.dataset.spfam }; renderDesign(); });
    box.querySelectorAll('[data-spuse]').forEach(b => b.onclick = ev => {
      ev.stopPropagation(); const nm = b.dataset.spuse, O = key[0] === 't' ? T.byType : T.over, o = O[id] = O[id] || {};
      if (nm) o.sec = nm; else delete o.sec;
      if (!Object.keys(o).length) delete O[id];
      if (key[0] === 'm') D.sel = 'stl:' + id;
      S.stlPick = null; re();
    });
  });
  stlPickFill();
  $$('#dsg-body tr[data-sm]').forEach(tr => tr.addEventListener('click', e => {
    if (['INPUT', 'SELECT', 'OPTION', 'LABEL', 'BUTTON'].includes(e.target.tagName)) return;
    D.sel = 'stl:' + tr.dataset.sm; renderDesign();
  }));
}

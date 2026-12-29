/* simple.js — แท็บออกแบบ โหมด "อย่างง่าย (ไม่ต้องมีโมเดล)" · M6 ก้อน 5 (Earth 29 พ.ย. 2569)
 * - ไม่ล็อกอิน / ล็อกอินแต่ไม่สร้างโครงการ = ร่าง กรอกดูผลได้ ไม่บันทึก
 * - ล็อกอิน (อนุมัติแล้ว) + สร้างโครงการออกแบบ = บันทึกขึ้นคลาวด์ตามบัญชี (UDAuth.store('designs') → users/{uid}/designs/{id}) อัตโนมัติ
 * - หลังคาเหล็กอย่างง่าย (lib/roofsimple.js): จั่ว / ปั้นหยา / เพิงแหงน · แป → จันทัน → ตะเฆ่สัน/ตะเฆ่ราง → อกไก่ / คานรับปลายบน → อะเส (ส่งน้ำหนักต่ออัตโนมัติ แก้ได้)
 * ใช้ตัวแปรร่วมจาก app.js / design.js: S, $, $$, esc, toast, df2, okTag, DSG_DEF, STL_GRADES, dsgDrawer, dsgDrawerBind, renderDesign
 */
'use strict';
const SIMP = { data: null, id: '', n: 0, auth: null, list: null, busy: '', msg: '', dirty: false, savedAt: 0, timer: 0, sel: '', delAsk: false, newName: '', custom: {} };
const SR_KEYS = ['purlin', 'rafter', 'hip', 'valley', 'ridge', 'high', 'plate'];
const SR_TH = { purlin: 'แป', rafter: 'จันทัน', hip: 'ตะเฆ่สัน', valley: 'ตะเฆ่ราง', ridge: 'อกไก่', high: 'คานรับปลายบน (เพิง)', plate: 'อะเส' };
const SR_SHAPE = { gable: 'จั่ว', hip: 'ปั้นหยา', shed: 'เพิงแหงน' };
const SR_CASE_TH = { D: 'D น้ำหนักคงที่', Lr: 'Lr น้ำหนักจรหลังคา', Wd: 'Wd ลมกด', Wu: 'Wu ลมยก' };

function simpRoofDef(n) {
  return { id: 'R' + n, name: 'หลังคา ' + n, shape: 'gable', L4: 4, L3: 1, slopeBy: 'h', rise: 1, deg: 14.0362, D: 1, s: 1, DL: 5, SDL: 0, Lr: 50,
    Wd: '', Wu: '', WdP: '', WuP: '', wind: simpWindDef(),
    grade: 'Fe-24', n: 240, coef: 8, sameShape: false,
    m: { purlin: { sec: 'C100x50x20x2.3', rows: 1, rod: 'RB9' }, rafter: { sec: 'C125x50x20x2.3' }, hip: { sec: 'C150x50x20x2.3', on: true },
      valley: { sec: 'C150x50x20x2.3', on: false }, ridge: { sec: '2C125x50x20x2.3', L: 3, on: true }, high: { sec: '2C125x50x20x2.3', L: 3, on: true },
      plate: { sec: '2C125x50x20x2.3', L: 3, on: true } } };
}
/** ลม มยผ.1311 ภาคผนวก ค (ก้อน 6c) — ค่าตั้งต้น: อุดร กลุ่ม 1 (25 ม./วินาที) · ภูมิประเทศ A (ข้อ 2.4.1 ข้อยกเว้น V ≤ 25 · Earth 29 พ.ย. 2569) · ความสำคัญปกติ · กรณี 3 · อะเสสูง 3 ม. · แปโซนขอบ */
function simpWindDef() { return { V: 25, terrain: 'A', imp: 'normal', cpi: 3, Hp: 3, pzone: '2_edge' }; }
const simpSlopeDeg = R => Math.round(Math.atan(Math.abs(+R.rise) / +R.L4) * 180 / Math.PI * 1e4) / 1e4;
function simpDef() { return { format: 'ud-dsg', version: 1, name: '', crit: Object.assign(DSG_DEF().crit, { fcCube: 240 }), roofs: [simpRoofDef(1)], rc: { beams: [], slabs: [], cols: [], foots: [], piles: [], retains: [], stairs: [] }, createdAt: Date.now(), updatedAt: 0 }; }
function simp() {
  if (!SIMP.data) SIMP.data = simpDef();
  const d = SIMP.data; d.roofs = d.roofs || []; d.rc = Object.assign({ beams: [], slabs: [], cols: [], foots: [], piles: [], retains: [], stairs: [] }, d.rc || {}); if (!d.crit || !d.crit.slabStyle) d.crit = Object.assign({}, d.crit, { slabStyle: 'bent' }); d.crit = Object.assign(DSG_DEF().crit, { fcCube: 240 }, d.crit || {});
  d.roofs.forEach(R => {
    // โครงการก่อน v7.34: ความชันกำหนดด้วยมุม · ลมกรอกเอง (0 = ยังไม่ใส่ → ใช้ค่าอัตโนมัติ)
    if (R.slopeBy === undefined) R.slopeBy = 'deg';
    if (R.wind === undefined) { if (!+R.Wd && !+R.Wu) { R.Wd = ''; R.Wu = ''; } }
    else R.wind = Object.assign(simpWindDef(), R.wind);
    const def = simpRoofDef(1); for (const k in def) if (R[k] === undefined) R[k] = def[k]; for (const k of SR_KEYS) R.m[k] = Object.assign({}, def.m[k], R.m[k] || {}); });
  return d;
}
/** ชิ้นที่ใช้กับรูปหลังคา */
function simpKeys(R) {
  return SR_KEYS.filter(k => k === 'purlin' || k === 'rafter' || k === 'plate' || k === 'valley'
    || (k === 'hip' && R.shape === 'hip') || (k === 'ridge' && R.shape !== 'shed') || (k === 'high' && R.shape === 'shed'));
}
const simpOn = (R, k) => k === 'purlin' || k === 'rafter' || R.m[k].on !== false;

// ------------------------------------------------------------------ คำนวณ (ไม่แตะ DOM — ทดสอบใน vm ได้)
/** คำนวณหลังคา 1 ชุด → {g, keys, res: {k: {p, o, sug, src}}} */
function simpRoofRun(R) {
  const RS = RoofSimple, Sec = SteelSec, g = RS.geom(R), sq = { D: 0, Lr: 0, Wd: 0, Wu: 0 };
  const W = Wind1311.roof(Object.assign({}, R.wind || simpWindDef(), { shape: R.shape, deg: +R.deg || 0, rise: g.rise, D: +R.D, s: +R.s, slopeLen: g.slopeLen }));
  const has = v => v !== '' && v !== undefined && v !== null;
  const wv = (ov, auto) => has(ov) ? Math.abs(+ov) : (W.ok ? auto : 0);
  const com = { mat: R.grade, n: +R.n || 240, DL: +R.DL || 0, SDL: +R.SDL || 0, Lr: +R.Lr || 0, Wd: wv(R.Wd, W.ok && W.main.Wd), Wu: wv(R.Wu, W.ok && W.main.Wu) };
  const wP = { Wd: wv(R.WdP, W.ok && W.purlin.Wd), Wu: wv(R.WuP, W.ok && W.purlin.Wu) };
  const out = { g, keys: simpKeys(R), res: {}, wind: W, wsrc: { Wd: has(R.Wd), Wu: has(R.Wu), WdP: has(R.WdP), WuP: has(R.WuP) }, wP, wMain: { Wd: com.Wd, Wu: com.Wu } }, M = R.m, sgOpt = { sameShape: !!R.sameShape };
  const qOf = (k, auto) => { const ov = M[k].q || {}, q = {}, src = {}; for (const c of RS.CASES) { const v = ov[c]; q[c] = v !== undefined && v !== '' ? +v : (auto ? auto[c] : 0); src[c] = v !== undefined && v !== '' ? 'กรอกเอง' : 'อัตโนมัติ'; } return { q, src }; };
  const run = (k, fn, p, extra) => { const o = fn(p); out.res[k] = Object.assign({ p, o, fn, sug: RS.suggest(fn, p, sgOpt) }, extra || {}); return o; };
  // แป
  const pp = Object.assign({}, com, wP, { sec: M.purlin.sec, slope: +R.deg || 0, D: +R.D, s: +R.s, rows: +M.purlin.rows || 0, rod: M.purlin.rod || 'RB9', coef: +R.coef === 10 ? 10 : 8, slopeLen: g.slopeLen });
  run('purlin', RS.purlin, pp);
  // จันทัน (น้ำหนักแปจากหน้าตัดแปที่เลือก)
  const ps = Sec.props(String(M.purlin.sec || '').replace(/^\[\]-?/, 'BOX'));
  const pr = Object.assign({}, com, { sec: M.rafter.sec, H: g.H, L3: +R.L3 || 0, L4: +R.L4, D: +R.D, s: +R.s, wp: ps ? ps.w : 0 });
  const raf = run('rafter', RS.rafter, pr, { wpSrc: ps ? `น้ำหนักแป ${ps.name} ${df2(ps.w)} กก./ม.` : 'อ่านหน้าตัดแปไม่ได้ — ไม่รวมน้ำหนักแป' });
  const rafOk = raf && raf.R;
  // ตะเฆ่ (ปั้นหยา: ผัง 45° — ตะเฆ่ราง (หลังคารูปตัว L) ใช้สมมติฐานเดียวกัน)
  for (const k of ['hip', 'valley']) {
    if (!out.keys.includes(k) || !simpOn(R, k)) continue;
    const hg = g.hip || RS.geom(Object.assign({}, R, { shape: 'hip' })).hip, qq = qOf(k, rafOk ? RS.hipLoad(raf) : null);
    const Lb = M[k].Lb !== undefined && M[k].Lb !== '' ? +M[k].Lb : hg.Lb;
    run(k, RS.hip, { kind: k, sec: M[k].sec, mat: R.grade, n: com.n, H: hg.H, L2: hg.L2, L3: hg.L3, q: qq.q, Lb }, { qSrc: qq.src, hg });
  }
  // อกไก่ / คานรับปลายบน / อะเส
  for (const [k, to] of [['ridge', 'ridge'], ['high', 'high'], ['plate', 'plate']]) {
    if (!out.keys.includes(k) || !simpOn(R, k)) continue;
    const qq = qOf(k, rafOk ? RS.loadFromRafter(raf, to) : null), Lb = M[k].Lb !== undefined && M[k].Lb !== '' ? +M[k].Lb : +R.D;
    run(k, RS.beam, { kind: k, sec: M[k].sec, mat: R.grade, n: com.n, L: +M[k].L || 0, q: qq.q, Lb, coef: 8 }, { qSrc: qq.src, to });
  }
  const all = Object.values(out.res);
  out.nOk = all.filter(x => x.o.ok).length; out.n = all.length;
  out.warn = [];
  if (!W.ok && !(has(R.Wd) || has(R.Wu))) out.warn.push(W.error);
  (W.warn || []).forEach(x => out.warn.push('ลม: ' + x));
  if (!com.Wd && !com.Wu) out.warn.push('ยังไม่ได้ใส่แรงลม (ลมกด/ลมยก) — คำนวณเฉพาะน้ำหนักคงที่และน้ำหนักจร');
  if (+R.s > 0 && g.slopeLen && +R.s > g.slopeLen) out.warn.push('ระยะแปยาวกว่าความยาวลาด');
  return out;
}

// ------------------------------------------------------------------ คลาวด์
const simpApproved = () => { const s = SIMP.auth; return !!(s && s.user && s.access && s.access.status === 'approved'); };
const simpStore = () => (window.UDAuth && typeof UDAuth.store === 'function' ? UDAuth.store('designs') : null);
async function simpReload() {
  const st = simpStore(); if (!st || !simpApproved()) { SIMP.list = null; return simpRender(); }
  try { SIMP.list = (await st.list()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)); }
  catch (e) { SIMP.list = []; SIMP.msg = 'อ่านรายการโครงการออกแบบไม่ได้: ' + (e.message || e); }
  simpRender();
}
function simpRender() { if (typeof renderDesign === 'function' && $('#page-design.active') && simpMode()) renderDesign(); }
/** มีการแก้ไข → โครงการบนคลาวด์บันทึกเองหลังหยุดพิมพ์ 1.2 วิ · ร่างไม่บันทึก */
function simpTouch() {
  if (!SIMP.id) return;
  SIMP.dirty = true; clearTimeout(SIMP.timer);
  SIMP.timer = setTimeout(simpSave, 1200);
}
async function simpSave() {
  const st = simpStore(); if (!SIMP.id || !st) return;
  clearTimeout(SIMP.timer);
  const d = simp(); d.updatedAt = Date.now();
  SIMP.busy = 'กำลังบันทึก…'; simpStatus();
  try { SIMP.n = await st.put(SIMP.id, d, SIMP.n); SIMP.dirty = false; SIMP.savedAt = d.updatedAt; SIMP.msg = ''; const r = (SIMP.list || []).find(x => x.id === SIMP.id); if (r) { r.updatedAt = d.updatedAt; r.n = SIMP.n; r.name = d.name; } }
  catch (e) { SIMP.msg = 'บันทึกไม่สำเร็จ: ' + (e.message || e) + ' — ข้อมูลยังอยู่ในหน้านี้ ลองใหม่ด้วยปุ่มบันทึก'; }
  SIMP.busy = ''; simpStatus();
}
async function simpCreate(name) {
  const st = simpStore(); if (!st || !simpApproved()) return;
  name = String(name || '').trim(); if (!name) return toast('ใส่ชื่อโครงการออกแบบก่อน');
  const d = simp(); d.name = name; d.createdAt = Date.now();
  SIMP.id = 'dsg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); SIMP.n = 0; SIMP.newName = '';
  await simpSave();
  if (SIMP.msg) { SIMP.id = ''; return simpRender(); }
  toast('สร้างโครงการออกแบบ "' + name + '" แล้ว — แก้ไขต่อจากนี้บันทึกขึ้นคลาวด์เอง');
  await simpReload();
}
async function simpOpen(id) {
  if (SIMP.dirty && SIMP.id) await simpSave();
  if (!id) { SIMP.id = ''; SIMP.n = 0; SIMP.data = simpDef(); SIMP.sel = ''; return simpRender(); }
  const st = simpStore(); SIMP.busy = 'กำลังเปิด…'; simpRender();
  try { const d = await st.get(id); if (!d || d.format !== 'ud-dsg') throw new Error('ไม่พบข้อมูล'); SIMP.data = d; SIMP.id = id; const r = (SIMP.list || []).find(x => x.id === id); SIMP.n = r ? r.n : 0; SIMP.savedAt = d.updatedAt; SIMP.sel = ''; SIMP.msg = ''; }
  catch (e) { SIMP.msg = 'เปิดไม่สำเร็จ: ' + (e.message || e); }
  SIMP.busy = ''; simpRender();
}
async function simpDelete() {
  const st = simpStore(), id = SIMP.id; if (!st || !id) return;
  SIMP.delAsk = false; SIMP.busy = 'กำลังลบ…'; simpRender();
  try { await st.del(id, SIMP.n); toast('ลบโครงการออกแบบ "' + (simp().name || id) + '" แล้ว'); SIMP.id = ''; SIMP.n = 0; SIMP.data = simpDef(); }
  catch (e) { SIMP.msg = 'ลบไม่สำเร็จ: ' + (e.message || e); }
  SIMP.busy = ''; await simpReload();
}
const simpWhen = t => { try { return new Date(t).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; } };
function simpStatus() {
  const el = $('#simp-status'); if (!el) return;
  el.textContent = SIMP.busy || (SIMP.msg ? SIMP.msg : SIMP.dirty ? 'มีการแก้ไข รอบันทึก…' : SIMP.savedAt ? 'บันทึกขึ้นคลาวด์แล้ว ' + simpWhen(SIMP.savedAt) : '');
  el.classList.toggle('d-ng', !!SIMP.msg);
}
(function hook() {
  const on = s => { const was = SIMP.auth && SIMP.auth.user && SIMP.auth.user.uid; SIMP.auth = s; const now = s.user && s.user.uid;
    if (now !== was) { if (!now && SIMP.id) { SIMP.id = ''; SIMP.n = 0; SIMP.data = simpDef(); } SIMP.list = null; simpReload(); } else simpRender(); };
  if (typeof window === 'undefined') return;
  if (window.UDAuth) UDAuth.on(on); else window.addEventListener('udauth-loaded', () => window.UDAuth && UDAuth.on(on));
})();

// ------------------------------------------------------------------ หน้าจอ
const simpMode = () => !S.model || S.dmode === 'simple';
function dsgModeBar(badge) {
  const sm = simpMode(), t = dsgTab(), b = badge || {};
  const tb = (k, label) => `<button class="btn small ${t === k ? 'on' : ''}" data-dtab="${k}">${label}${b[k] && b[k].n ? ` <span class="pill ${b[k].fail ? 'err' : 'ok'}">${b[k].fail ? 'ไม่ผ่าน ' + b[k].fail : b[k].n}</span>` : ''}</button>`;
  return `<div class="card dsg-modebar"><div class="seg"><button class="btn small ${sm ? '' : 'on'}" data-dmode="model" ${S.model ? '' : 'disabled title="เปิดโมเดลก่อน"'}>จากโมเดล${S.model ? '' : ' (ยังไม่เปิดโมเดล)'}</button><button class="btn small ${sm ? 'on' : ''}" data-dmode="simple">อย่างง่าย (ไม่ต้องมีโมเดล)</button></div>
    <div class="seg dsg-tabs">${tb('steel', 'โครงสร้างเหล็ก')}${tb('rc', 'คสล.')}</div></div>`;
}
/** แท็บย่อยในหน้าออกแบบ (Earth 29 พ.ย. 2569): steel = หลังคา ชิ้นเหล็กจาก SAP เพลท (ต่อไป เสา/คานเหล็ก รอยต่อ) · rc = คาน พื้น เสา ฐาน บันได ฐานเข็ม กำแพงกันดิน */
function dsgTab() {
  if (!S.dtab) { let v = ''; try { v = localStorage.getItem('ud-dtab') || ''; } catch (e) { /* ไม่มี storage */ } S.dtab = v === 'steel' ? 'steel' : 'rc'; }
  return S.dtab;
}
/** sel ของรายการคำนวณเป็นของแท็บไหน (โหมดโมเดล: stl: pl: = เหล็ก · โหมดง่าย: rc: = คสล. ที่เหลือ = หลังคา) */
function dsgSelTab(sel, simple) {
  if (!sel) return '';
  if (simple) return sel.startsWith('rc:') ? 'rc' : 'steel';
  return /^(stl|pl):/.test(sel) ? 'steel' : 'rc';
}
function bindModeBar() {
  $$('#dsg-body [data-dmode]').forEach(b => b.onclick = () => { S.dmode = b.dataset.dmode; renderDesign(); });
  $$('#dsg-body [data-dtab]').forEach(b => b.onclick = () => { S.dtab = b.dataset.dtab; try { localStorage.setItem('ud-dtab', S.dtab); } catch (e) { /* ไม่มี storage */ } renderDesign(); });
}
/** ปุ่มพิมพ์: แท็บนี้ / ทั้งหมด (เลือกแถวไว้ = พิมพ์ชิ้นนั้น) */
const dsgPrintBtns = id => `<button class="btn" id="${id}">พิมพ์รายการคำนวณ (แท็บนี้)</button><button class="btn" id="${id}-all">พิมพ์ทั้งหมด (เหล็ก + คสล.)</button>`;
// ------------------------------------------------------------------ ช่องเลือกหน้าตัด 2 ขั้น (ตระกูล → ขนาด) — Earth 29 พ.ย. 2569
/** ตระกูลที่เหมาะกับแต่ละชิ้น (แสดงก่อน) — ตระกูลอื่นยังเลือกได้ในกลุ่ม "อื่น ๆ" */
const SR_FAMS = { purlin: ['CL', 'BOX', 'C2'], rafter: ['CL', 'C2', 'BOX', 'CH'], hip: ['CL', 'C2', 'BOX', 'CH'], valley: ['CL', 'C2', 'BOX', 'CH'],
  ridge: ['C2', 'CL', 'BOX', 'CH'], high: ['C2', 'CL', 'BOX', 'CH', 'WF'], plate: ['C2', 'CL', 'BOX', 'CH', 'WF'] };
const SR_FAM_SHORT = { CL: 'C-Lip', C2: '2C ประกบ', BOX: 'ท่อกล่อง', CH: 'รางน้ำ', WF: 'WF/H', I: 'I', L: 'ฉาก', PIPE: 'ท่อกลม' };
const SIMP_FAMLIST = {};
/** หน้าตัดในตารางของตระกูล เรียงตามขนาด (สูง → กว้าง → ขอบ → หนา) */
function simpFamList(fam) {
  if (SIMP_FAMLIST[fam]) return SIMP_FAMLIST[fam];
  const dim = x => [x.H, x.B, x.C || 0, x.t || x.tw || 0, x.tf || 0];
  return (SIMP_FAMLIST[fam] = SteelSec.family(fam).slice().sort((a, b) => { const A = dim(a), B = dim(b); for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) return A[i] - B[i]; return 0; })
    .map(x => ({ name: x.name, w: x.w })));
}
const simpSecOf = sec => SteelSec.props(String(sec || '').replace(/^\[\]-?/, 'BOX'));
/** HTML ช่องเลือก: ตระกูล + ขนาด (+ ช่องพิมพ์เมื่อกรอกขนาดเอง หรือหน้าตัดไม่อยู่ในตาราง) */
function simpSecPick(R, k) {
  const cur = R.m[k].sec, s = simpSecOf(cur), fam = s ? s.fam : (SR_FAMS[k] || ['CL'])[0], list = simpFamList(fam);
  const custom = !!SIMP.custom[R.id + ':' + k] || !s || !list.some(x => x.name === cur);
  const pref = SR_FAMS[k] || ['CL'], other = Object.keys(SteelSec.FAMS).filter(f => !pref.includes(f));
  const fo = f => `<option value="${f}" ${f === fam ? 'selected' : ''} title="${esc(SteelSec.FAMS[f])}">${esc(SR_FAM_SHORT[f] || f)}</option>`;
  const famSel = `<select class="simp-fam" data-sfam="${k}" title="ตระกูลหน้าตัด: ${esc(SteelSec.FAMS[fam])}">${pref.map(fo).join('')}<optgroup label="อื่น ๆ">${other.map(fo).join('')}</optgroup></select>`;
  const sizeSel = `<select class="simp-size" data-rm="${k}" data-rk="sec" title="ขนาด (กก./ม.)">${list.map(x => `<option value="${esc(x.name)}" ${!custom && x.name === cur ? 'selected' : ''}>${esc(x.name.replace(/^(2C|BOX|PIPE|CH|WF|C|I|L)/, ''))} (${df2(x.w)} กก./ม.)</option>`).join('')}<option value="__c" ${custom ? 'selected' : ''}>กรอกขนาดเอง…</option></select>`;
  const txt = custom ? `<input class="simp-sec" data-rm="${k}" data-rk="sec" value="${esc(cur)}" placeholder="เช่น ${esc(list[0] ? list[0].name : 'C100x50x20x2.3')}" title="พิมพ์ชื่อหน้าตัด — ไม่มีในตารางระบบคำนวณคุณสมบัติจากขนาด (ยกเว้นเหล็กฉาก)">${s ? '' : '<span class="warnline">อ่านชื่อหน้าตัดไม่ได้</span>'}` : '';
  return `<div class="simp-secpick">${typeof SimpFig !== 'undefined' ? SimpFig.secIcon(fam) : ''}${famSel}${sizeSel}${txt}</div>`;
}
function simpProjBar() {
  const s = SIMP.auth, d = simp();
  let h = '<div class="card simp-proj"><h2>โครงการออกแบบ</h2>';
  if (!window.UDAuth || !s || !s.ready) h += `<p class="hint">ร่าง — กรอกดูผลได้ แต่ไม่บันทึก${window.acctFailed ? ' (โหลดระบบล็อกอินไม่ได้)' : ''}</p>`;
  else if (!s.user) h += `<p class="hint">ร่าง — กรอกดูผลได้ แต่ไม่บันทึก · ล็อกอินแล้วสร้างโครงการออกแบบเพื่อบันทึกขึ้นคลาวด์ (เปิดได้ทุกเครื่อง)</p><div class="btn-row"><button class="btn small primary" id="simp-in">เข้าสู่ระบบด้วย Google</button></div>`;
  else if (!simpApproved()) h += '<p class="hint">ร่าง — กรอกดูผลได้ แต่ไม่บันทึก · บัญชียังไม่ได้รับอนุมัติ จึงสร้างโครงการบนคลาวด์ไม่ได้</p>';
  else {
    const list = SIMP.list || [];
    h += `<div class="form-grid simp-pgrid"><label>โครงการ<select id="simp-pick"><option value="">ร่าง (ไม่บันทึก)</option>${list.map(r => `<option value="${esc(r.id)}" ${r.id === SIMP.id ? 'selected' : ''}>${esc(r.name || r.id)}</option>`).join('')}</select></label>`;
    if (SIMP.id) h += `<label>ชื่อโครงการ<input id="simp-name" value="${esc(d.name)}"></label></div>
      <div class="btn-row"><span id="simp-status" class="hint"></span><span style="flex:1"></span><button class="btn small" id="simp-save">บันทึกตอนนี้</button><button class="btn small ghost" id="simp-new">ร่างใหม่</button>${SIMP.delAsk ? '<button class="btn small" id="simp-del2">ยืนยันลบโครงการนี้</button><button class="btn small ghost" id="simp-delno">ยกเลิก</button>' : '<button class="btn small ghost" id="simp-del">ลบโครงการ</button>'}</div>`;
    else h += `<label>สร้างโครงการจากร่างนี้<input id="simp-newname" placeholder="ชื่อโครงการออกแบบ" value="${esc(SIMP.newName)}"></label></div>
      <div class="btn-row"><span class="hint">ร่าง — ยังไม่บันทึก · สร้างโครงการแล้วการแก้ไขบันทึกขึ้นคลาวด์เอง</span><span style="flex:1"></span><button class="btn small primary" id="simp-create">+ สร้างโครงการออกแบบ</button></div>`;
    if (SIMP.list === null) h += '<p class="hint">กำลังอ่านรายการ…</p>';
    if (!SIMP.id && SIMP.msg) h += `<p class="d-ng">${esc(SIMP.msg)}</p>`;
  }
  if (SIMP.busy && !SIMP.id) h += `<p class="hint">${esc(SIMP.busy)}</p>`;
  return h + '</div>';
}

/** กลุ่มลม: ข้อมูลตาราง ค + ค่าที่ได้ (ช่อง Wd/Wu ว่าง = อัตโนมัติ · พิมพ์ทับ = ใช้ค่าที่พิมพ์) */
function simpWindBlock(R, A) {
  const opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`, w = R.wind || simpWindDef(), W = A.wind || {};
  const sel = (k, opts) => `<select data-rw="${k}">${opts.map(([v, t]) => opt(v, w[k], t)).join('')}</select>`;
  const auto = (k, v) => { const ov = A.wsrc && A.wsrc[k]; return `<input data-rf="${k}" inputmode="decimal" class="${ov ? 'ov' : ''}" value="${ov ? esc(R[k]) : ''}" placeholder="${W.ok ? df2(v, 2) : 'กรอกเอง'}" title="ว่าง = ค่าอัตโนมัติจากตาราง · พิมพ์ทับ = ใช้ค่าที่พิมพ์">`; };
  const info = W.ok
    ? `h = ${df2(W.h, 2)} ม. (${esc(W.hHow)}) · Ce ${df2(W.ce, 2)} (ค-4 ภูมิประเทศ ${W.terrain}) × Iw ${df2(W.Iw, 2)} = ${df2(W.k, 3)}<br>`
      + `โครงหลัก (ค่าสูงสุดทุกโซน${W.fig ? ` · A = D × ยาวลาด ${df2(W.main.area, 2)} ตร.ม.` : 'รวมขอบ E'}): Wd ${df2(W.main.Wd, 2)} ← ${esc(W.main.dWhy)} · Wu ${df2(W.main.Wu, 2)} ← ${esc(W.main.uWhy)}<br>`
      + `แป: ${W.purlin.table} หลังคาชัน ${W.purlin.band} · A = D × s = ${df2(W.purlin.area, 2)} ตร.ม.${W.fig ? '' : ` → แถว ${W.purlin.rowArea} ตร.ม.`} · ${W.purlin.all.map(z => `${z.th} ${df2(z.Wd, 1)} / −${df2(z.Wu, 1)}`).join(' · ')}`
    : `<span class="warnline">${esc(W.error || '')}</span>`;
  return `<h4 class="simp-grp">ลม — มยผ.1311 ${W.fig ? 'รูป ข.7 (หลังคาลาดชันด้านเดียว)' : 'ภาคผนวก ค (ตารางสำเร็จรูป อาคารเตี้ย)'}</h4>
    <div class="form-grid dsg-crit" data-roof="${esc(R.id)}">
      <label><span class="hl">ความเร็วลมอ้างอิง V50${hb('wV50')}</span>${sel('V', [[25, 'กลุ่ม 1 · 25 ม./วินาที (อุดรธานี) · 4A/4B ไม่ใช้ TF'], [27, 'กลุ่ม 2 · 27 ม./วินาที · 4B ใช้ TF 1.08'], [29, 'กลุ่ม 3 · 29 ม./วินาที'], [30, 'กลุ่ม 4A ใช้ TF 1.2 · 30 ม./วินาที']])}</label>
      <label><span class="hl">สภาพภูมิประเทศ${hb('wTerrain')}</span>${sel('terrain', [['A', 'A — พื้นที่โล่ง'], ['B', 'B — ชานเมือง/มีสิ่งกีดขวาง']])}</label>
      <label><span class="hl">ความสำคัญของอาคาร (Iw)${hb('wImp')}</span>${sel('imp', Object.entries(Wind1311.IMP).map(([k, v]) => [k, `${v[0]} (Iw ${v[1]})`]))}</label>
      <label><span class="hl">แรงดันภายใน${hb('wCpi')}</span>${sel('cpi', [1, 2, 3].map(c => [c, Wind1311.CPI_TH[c]]))}</label>
      <label><span class="hl">ความสูงพื้นดิน → อะเส (ม.)${hb('wHp')}</span><input data-rw="Hp" inputmode="decimal" value="${esc(w.Hp)}"></label>
      <label><span class="hl">โซนลมของแป${hb('wZone')}</span>${sel('pzone', Object.entries(Wind1311.ZONE_TH))}</label>
      <label><span class="hl">Wd ลมกด โครงหลัก (กก./ตร.ม.)${hb('wAuto')}</span>${auto('Wd', W.ok && W.main.Wd)}</label>
      <label>Wu ลมยก โครงหลัก (กก./ตร.ม.)${auto('Wu', W.ok && W.main.Wu)}</label>
      <label>Wd ลมกด แป (กก./ตร.ม.)${auto('WdP', W.ok && W.purlin.Wd)}</label>
      <label>Wu ลมยก แป (กก./ตร.ม.)${auto('WuP', W.ok && W.purlin.Wu)}</label>
    </div>
    ${+w.V <= 25 && w.terrain === 'B' ? '<p class="warnline">มยผ.1311 ข้อ 2.4.1 ข้อยกเว้น: อาคารสูงไม่เกิน 80 ม. ที่ V ≤ 25 ม./วินาที ให้ใช้ภูมิประเทศแบบ A เท่านั้น</p>' : ''}
    <p class="hint">${info}<br>ช่อง Wd/Wu ว่าง = ใช้ค่าจากตาราง · พิมพ์ทับ = ใช้ค่าที่พิมพ์ (ลบออกเพื่อกลับเป็นอัตโนมัติ) · ค่าตั้งฉากหลังคา ลมยกเป็นค่าบวก</p>`;
}
/** รูปตัด + แปลนหลังคา (boq/simpfig.js) */
function simpFigs(R, g) {
  if (typeof SimpFig === 'undefined') return '';
  return `<figure>${SimpFig.section(R, g)}<figcaption>รูปตัด — L ช่วงราบด้านใน · e ยื่นชายคา · θ มุม · h สูงอะเส→${R.shape === 'shed' ? 'คานบน' : 'สัน'} · s ระยะแปตามลาด · Wd/Wu ลมตั้งฉากหลังคา</figcaption></figure>`
    + `<figure>${SimpFig.plan(R, g)}<figcaption>แปลน — D ระยะจันทัน · Ls ช่วงอกไก่/อะเสระหว่างเสา (กรอกในตารางชิ้น) · ความยาวอาคารในรูปเป็นตัวอย่าง</figcaption></figure>`;
}
const srIn = (R, k, ph = '', w = '') => `<input data-rf="${k}" inputmode="decimal" value="${esc(R[k] ?? '')}" placeholder="${esc(ph)}"${w}>`;
function simpRoofCard(R, A) {
  const opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`, g = A.g, M = R.m;
  const L4t = R.shape === 'shed' ? 'L ช่วงราบด้านใน อะเส→คานบน (ม.)' : 'L ครึ่งช่วงราบด้านใน อะเส→สัน (ม.)';
  const rows = A.keys.map(k => {
    const x = A.res[k], on = simpOn(R, k), sel = SIMP.sel === `sr:${R.id}:${k}`;
    const tog = k === 'purlin' || k === 'rafter' ? '' : `<input type="checkbox" data-rm="${k}" data-rk="on" ${on ? 'checked' : ''} title="ใช้ชิ้นนี้"> `;
    const sec = simpSecPick(R, k);
    const span = ['ridge', 'high', 'plate'].includes(k) ? `<span class="hint">Ls</span> <input class="price" data-rm="${k}" data-rk="L" inputmode="decimal" value="${esc(M[k].L ?? '')}" title="Ls ช่วงระหว่างจุดรองรับ (เสา/ค้ำ)">`
      : k === 'purlin' ? '<span class="hint">D</span> ' + df2(R.D) : k === 'rafter' ? (x ? df2(x.o.l) + (x.o.a ? ` + ยื่น ${df2(x.o.a)}` : '') : '-') : x ? df2(x.o.l) + (x.o.a ? ` + ยื่น ${df2(x.o.a)}` : '') : '-';
    if (!on || !x) return `<tr class="${on ? 'row' : ''}"><td class="c-name">${tog}<b>${SR_TH[k]}</b></td><td data-l="หน้าตัด">${sec}</td><td data-l="ช่วง (ม.)">${span}</td><td colspan="5"><span class="hint">${on ? '-' : 'ไม่ใช้'}</span></td></tr>`;
    const o = x.o, w = o.res && o.res.worst, dw = o.defl && o.ratio === o.dRatio && o.dRatio > (o.res ? o.res.ratio : 0);
    return `<tr class="row ${sel ? 'sel' : ''}" data-sr="${esc(R.id)}:${k}"><td class="c-name">${tog}<b>${SR_TH[k]}</b>${Object.keys(M[k].q || {}).length ? '<span class="src">แรงกรอกเอง</span>' : ''}</td>
      <td data-l="หน้าตัด">${sec}</td><td class="r" data-l="ช่วง (ม.)">${span}</td>
      <td class="r" data-l="อัตราส่วน">${o.res ? df2(o.ratio) : '-'}</td>
      <td data-l="คุมโดย">${esc(dw ? 'การโก่งตัว' + (o.defl.cant ? ' (ปลายยื่น)' : '') : w ? w.govern + (w.eq ? ' · ' + w.eq : '') : (o.warn || []).join(' '))}${o.sag && !o.sag.ok ? '<span class="warnline">sag rod ไม่พอ</span>' : ''}</td>
      <td data-l="ชุดวิกฤต">${esc(dw ? o.defl.combo : w ? w.combo : '')}</td>
      <td data-l="เสนอ (เบาสุดที่ผ่าน)">${x.sug ? `${esc(x.sug.name)} <span class="hint">${df2(x.sug.w)} กก./ม.</span>${x.sug.name === o.sec ? ' <span class="hint">(เดิม)</span>' : ` <button class="btn small" data-suse="${esc(R.id)}:${k}" data-sec="${esc(x.sug.name)}">ใช้</button>`}` : '<span class="warnline">ไม่มีหน้าตัดในตระกูลที่ผ่าน</span>'}</td>
      <td>${o.ok ? '<span class="pill ok">ผ่าน</span>' : '<span class="pill err">ไม่ผ่าน</span>'}</td></tr>`;
  }).join('');
  return `<div class="card simp-roof"><h2>หลังคาเหล็ก <input class="simp-rname" data-rf="name" value="${esc(R.name)}"> <span class="hint">ผ่าน ${A.nOk}/${A.n} ชิ้น</span>
      <button class="btn small ghost" data-rdel="${esc(R.id)}" title="ลบชุดหลังคานี้">ลบ</button></h2>
    <h4 class="simp-grp">รูปทรง</h4>
    <div class="simp-geo">
    <div class="simp-figs">${simpFigs(R, g)}</div>
    <div class="form-grid dsg-crit" data-roof="${esc(R.id)}">
      <label><span class="hl">รูปหลังคา${hb('rGeo')}</span><select data-rf="shape">${Object.entries(SR_SHAPE).map(([v, t]) => opt(v, R.shape, t)).join('')}</select></label>
      <label>${L4t}${srIn(R, 'L4')}</label>
      <label>e ยื่นชายคา ราบ (ม.)${srIn(R, 'L3')}</label>
      <label><span class="hl">กำหนดความชันด้วย${hb('rGeo')}</span><select data-rf="slopeBy">${opt('h', R.slopeBy, 'h ความสูง')}${opt('deg', R.slopeBy, 'θ มุม')}</select></label>
      ${R.slopeBy === 'h'
    ? `<label>h สูงจากอะเสถึง${R.shape === 'shed' ? 'คานบน' : 'สัน'} (ม.)${srIn(R, 'rise')}</label><label>θ มุมหลังคา (คำนวณ)<input class="simp-calc" value="${df2(R.deg, 2)}°" disabled></label>`
    : `<label>θ มุมหลังคา (องศา)${srIn(R, 'deg')}</label><label>h สูงจากอะเสถึง${R.shape === 'shed' ? 'คานบน' : 'สัน'} (คำนวณ)<input class="simp-calc" value="${df2(g.rise, 3)} ม." disabled></label>`}
      <label><span class="hl">D ระยะจันทัน (ม.)${hb('rDs')}</span>${srIn(R, 'D')}</label>
      <label><span class="hl">s ระยะแป ตามลาด (ม.)${hb('rDs')}</span>${srIn(R, 's')}</label>
    </div></div>
    <h4 class="simp-grp">น้ำหนัก (ต่อ ตร.ม. ผิวหลังคา)</h4>
    <div class="form-grid dsg-crit" data-roof="${esc(R.id)}">
      <label><span class="hl">DL วัสดุมุง (กก./ตร.ม.)${hb('rLoads')}</span>${srIn(R, 'DL', 'เมทัลชีท = หนา มม. × 7.85')}</label>
      <label>SDL อื่น ๆ เช่น ฉนวน ฝ้าแขวน (กก./ตร.ม.)${srIn(R, 'SDL')}</label>
      <label><span class="hl">Lr น้ำหนักจรหลังคา (กก./ตร.ม.)${hb('rLoads')}</span>${srIn(R, 'Lr')}</label>
    </div>
    ${simpWindBlock(R, A)}
    <h4 class="simp-grp">เกณฑ์ออกแบบ ${hb('rCombos')}</h4>
    <div class="form-grid dsg-crit" data-roof="${esc(R.id)}">
      <label>เกรดเหล็ก<select data-rf="grade">${STL_GRADES.map(([v, t]) => opt(v, R.grade, t)).join('')}</select></label>
      <label><span class="hl">การโก่งตัวยอมให้ L/n${hb('rDefl')}</span><select data-rf="n">${[180, 240, 360].map(v => opt(v, R.n, 'L/' + v + (v === 240 ? ' (ตั้งต้น)' : ''))).join('')}</select></label>
      <label><span class="hl">โมเมนต์แป${hb('rCoef')}</span><select data-rf="coef">${opt(8, R.coef, 'wL²/8 ช่วงเดียว')}${opt(10, R.coef, 'wL²/10 แปต่อเนื่อง')}</select></label>
      <label><span class="hl">sag rod ต่อช่วงแป${hb('rSag')}</span><select data-rm="purlin" data-rk="rows">${[0, 1, 2, 3, 4].map(v => opt(v, M.purlin.rows, v ? v + ' แถว' : 'ไม่มี')).join('')}</select></label>
      <label>เหล็ก sag rod<select data-rm="purlin" data-rk="rod">${RoofSimple.RODS.filter(r => /^RB/.test(r.name)).map(r => opt(r.name, M.purlin.rod, r.name)).join('')}</select></label>
      <label>เสนอหน้าตัด<select data-rf="sameShape">${opt(0, R.sameShape ? 1 : 0, 'ตระกูลเดิม ทุกขนาด')}${opt(1, R.sameShape ? 1 : 0, 'ขนาดเดิม เปลี่ยนแค่ความหนา')}</select></label>
    </div>
    <p class="hint">สูงจากปลายชายคาถึง${R.shape === 'shed' ? 'คานบน' : 'สัน'} ${df2(g.H, 3)} ม. · ยาวลาดรวมชายคา ${df2(g.slopeLen, 3)} ม.${g.hip ? ` · ตะเฆ่ยาว ${df2(g.hip.len, 3)} ม. มุม ${df2(g.hip.th, 2)}°` : ''} · ชุดน้ำหนัก ASD กฎกระทรวง 2566 ข้อ 6 (8 ชุด) · ตรวจ AISC 89 · ตะเฆ่/อกไก่/อะเส ใช้แรงปฏิกิริยาจันทันอัตโนมัติ (แก้ในรายการคำนวณของชิ้น)</p>
    ${A.warn.length ? `<p class="d-note">${A.warn.map(esc).join('<br>')}</p>` : ''}
    <div class="table-wrap"><table class="boq dsg-tab"><tr><th>ชิ้น</th><th>หน้าตัด</th><th>ช่วง (ม.)</th><th>อัตราส่วน</th><th>คุมโดย</th><th>ชุดวิกฤต</th><th>เสนอ (เบาสุดที่ผ่าน)</th><th></th></tr>${rows}</table></div>
  </div>`;
}

function renderSimple(box) {
  const d = simp(), dScroll = ($('#dsg-report') || {}).scrollTop || 0;
  S.simpOut = {};
  d.roofs.forEach(R => { S.simpOut[R.id] = simpRoofRun(R); });
  const rcHtml = simpRcRender();
  const tab = dsgTab();
  if (SIMP.sel && dsgSelTab(SIMP.sel, true) !== tab) SIMP.sel = '';   // สลับแท็บ → ปิดรายการคำนวณของอีกแท็บ
  let rep = '';
  if ((SIMP.sel || '').startsWith('rc:')) { const [, k, id] = SIMP.sel.split(':'), x = (d.rc[k] || []).find(y => y.id === id); if (x) rep = simpRcReport(k, x, S.simpRc[k][id]); }
  else { const [rid, mk] = (SIMP.sel || '').replace(/^sr:/, '').split(':'), R0 = d.roofs.find(R => R.id === rid), x0 = R0 && S.simpOut[rid].res[mk]; if (x0) rep = simpMemReport(R0, mk, x0); }
  const rcN = Object.keys(RC_TH).reduce((a, k) => { Object.values(S.simpRc[k] || {}).forEach(o => { if (o && o.r) { a.n++; if (!o.ok) a.fail++; } }); return a; }, { n: 0, fail: 0 });
  const stN = d.roofs.reduce((a, R) => { const A = S.simpOut[R.id] || {}; a.n += A.n || 0; a.fail += (A.n || 0) - (A.nOk || 0); return a; }, { n: 0, fail: 0 });
  const steelHtml = d.roofs.map(R => simpRoofCard(R, S.simpOut[R.id])).join('')
    + `<div class="card dsg-actions"><div class="btn-row"><button class="btn" id="simp-addroof">+ เพิ่มชุดหลังคาเหล็ก</button>${dsgPrintBtns('simp-print')}</div>
      <p class="hint">แตะแถวเพื่อดูรายการคำนวณในแผงด้านขวา · พิมพ์: เลือกแถวไว้ = พิมพ์ชิ้นนั้น · ไม่เลือก = ข้อมูลหลังคาและตารางสรุป + รายการคำนวณทุกชิ้นของแท็บ (หรือทั้งหมด)</p></div>`;
  const rcTail = `<div class="card dsg-actions"><div class="btn-row">${dsgPrintBtns('simp-print')}</div><p class="hint">พิมพ์: เลือกแถวไว้ = พิมพ์ชิ้นนั้น · ไม่เลือก = ทุกชิ้นของแท็บ (หรือทั้งหมด)</p></div>`;
  box.innerHTML = dsgModeBar({ steel: stN, rc: rcN }) + simpProjBar()
    + (tab === 'steel' ? steelHtml : rcHtml + rcTail) + dsgDrawer(rep);
  simpBind();
  simpStatus();
  dsgDrawerBind(dScroll, () => { SIMP.sel = ''; renderDesign(); });
}

const simpNum = v => { v = String(v).trim().replace(/,/g, ''); return v === '' ? '' : +v; };
function simpBind() {
  const d = simp(), re = () => { simpTouch(); renderDesign(); };
  bindModeBar();
  const g = id => document.getElementById(id);
  if (g('simp-in')) g('simp-in').onclick = () => UDAuth.signIn();
  if (g('simp-pick')) g('simp-pick').onchange = e => simpOpen(e.target.value);
  if (g('simp-newname')) g('simp-newname').oninput = e => { SIMP.newName = e.target.value; };
  if (g('simp-create')) g('simp-create').onclick = () => simpCreate(g('simp-newname').value);
  if (g('simp-name')) g('simp-name').onchange = e => { d.name = e.target.value.trim() || d.name; simpTouch(); };
  if (g('simp-save')) g('simp-save').onclick = () => simpSave();
  if (g('simp-new')) g('simp-new').onclick = () => simpOpen('');
  if (g('simp-del')) g('simp-del').onclick = () => { SIMP.delAsk = true; renderDesign(); };
  if (g('simp-delno')) g('simp-delno').onclick = () => { SIMP.delAsk = false; renderDesign(); };
  if (g('simp-del2')) g('simp-del2').onclick = () => simpDelete();
  const roofOf = el => d.roofs.find(R => R.id === (el.closest('[data-roof]') || el.closest('.simp-roof').querySelector('[data-roof]')).dataset.roof);
  $$('#dsg-body .simp-roof [data-rf]').forEach(el => el.onchange = () => {
    const R = roofOf(el), k = el.dataset.rf, v = el.value;
    if (k === 'name') R.name = v.trim() || R.name;
    else if (k === 'shape' || k === 'grade') R[k] = v;
    else if (k === 'slopeBy') { R.slopeBy = v === 'deg' ? 'deg' : 'h'; if (R.slopeBy === 'h') R.rise = Math.round(RoofSimple.geom(R).rise * 1000) / 1000; }
    else if (k === 'Wd' || k === 'Wu' || k === 'WdP' || k === 'WuP') { const n = simpNum(v); R[k] = n === '' ? '' : Math.abs(n); }
    else if (k === 'sameShape') R.sameShape = v === '1';
    else if (k === 'rise') { const r = simpNum(v); if (r !== '') R.rise = Math.abs(r); }
    else { const n = simpNum(v); R[k] = n === '' ? simpRoofDef(1)[k] : Math.abs(n); }
    if (R.slopeBy === 'h' && +R.rise > 0 && +R.L4 > 0) R.deg = simpSlopeDeg(R);
    re();
  });
  $$('#dsg-body .simp-roof [data-rw]').forEach(el => el.onchange = () => {
    const R = roofOf(el), k = el.dataset.rw; R.wind = Object.assign(simpWindDef(), R.wind || {});
    if (k === 'terrain' || k === 'imp' || k === 'pzone') R.wind[k] = el.value;
    else { const n = simpNum(el.value); R.wind[k] = n === '' ? simpWindDef()[k] : Math.abs(n); }
    re();
  });
  $$('#dsg-body [data-rm]').forEach(el => el.onchange = () => {
    const R = roofOf(el), m = R.m[el.dataset.rm], k = el.dataset.rk;
    const ck = R.id + ':' + el.dataset.rm;
    if (k === 'sec' && el.value === '__c') { SIMP.custom[ck] = true; renderDesign(); return; }
    if (k === 'sec' && el.tagName === 'SELECT') delete SIMP.custom[ck];
    if (k === 'on') m.on = el.checked; else if (k === 'sec') m.sec = el.value.replace(/\s+/g, '') || m.sec; else if (k === 'rod') m.rod = el.value;
    else { const n = simpNum(el.value); if (n === '') delete m[k]; else m[k] = Math.abs(n); }
    re();
  });
  // เปลี่ยนตระกูล → เลือกขนาดที่น้ำหนักใกล้หน้าตัดเดิมที่สุด
  $$('#dsg-body [data-sfam]').forEach(el => el.onchange = () => {
    const R = roofOf(el), k = el.dataset.sfam, m = R.m[k], s = simpSecOf(m.sec), list = simpFamList(el.value);
    if (!list.length) return;
    const w0 = s ? s.w : list[0].w;
    m.sec = list.reduce((b, x) => Math.abs(x.w - w0) < Math.abs(b.w - w0) ? x : b, list[0]).name;
    delete SIMP.custom[R.id + ':' + k];
    re();
  });
  $$('#dsg-body [data-suse]').forEach(b => b.onclick = e => { e.stopPropagation(); const [rid, k] = b.dataset.suse.split(':'), R = d.roofs.find(x => x.id === rid); R.m[k].sec = b.dataset.sec; delete SIMP.custom[rid + ':' + k]; re(); });
  $$('#dsg-body tr[data-sr]').forEach(tr => tr.addEventListener('click', e => { if (['INPUT', 'SELECT', 'OPTION', 'BUTTON', 'LABEL'].includes(e.target.tagName)) return; SIMP.sel = 'sr:' + tr.dataset.sr; renderDesign(); }));
  simpRcBind(re);
  $$('#dsg-body [data-rdel]').forEach(b => b.onclick = () => { d.roofs = d.roofs.filter(R => R.id !== b.dataset.rdel); SIMP.sel = ''; re(); });
  if (g('simp-addroof')) g('simp-addroof').onclick = () => { let n = d.roofs.length + 1; while (d.roofs.some(R => R.id === 'R' + n)) n++; d.roofs.push(simpRoofDef(n)); re(); };
  if (g('simp-print')) g('simp-print').onclick = () => simpPrint('tab');
  if (g('simp-print-all')) g('simp-print-all').onclick = () => simpPrint('all');
  // แก้ค่าในรายการคำนวณ (แผงขวา): แรงที่ถ่ายมา / Lb
  $$('#dsg-report [data-sq]').forEach(el => el.onchange = () => {
    const [rid, k] = SIMP.sel.replace(/^sr:/, '').split(':'), R = d.roofs.find(x => x.id === rid), m = R.m[k], c = el.dataset.sq, n = simpNum(el.value);
    if (c === 'Lb') { if (n === '') delete m.Lb; else m.Lb = Math.abs(n); }
    else { m.q = m.q || {}; if (n === '') delete m.q[c]; else m.q[c] = n; if (!Object.keys(m.q).length) delete m.q; }
    re();
  });
}

// ------------------------------------------------------------------ รายการคำนวณ
function simpMemReport(R, k, x, print) {
  const o = x.o, p = x.p, d = simp(), RS = RoofSimple, s = SteelSec.props(String(o.sec || p.sec).replace(/^\[\]-?/, 'BOX')), mat = SteelASD.material(R.grade);
  const row = (a, eq, v, un = '', tag = '') => `<tr><td>${a}</td><td class="eq">${eq}</td><td class="r">${v}</td><td>${un}</td><td>${tag}</td></tr>`;
  const head = `<div class="card dsg-rep"><div class="dsg-head"><b>Steel Roof Member — ASD (AISC 1989)</b> · ${esc(d.name || 'ร่าง')}<br>${esc(R.name)} (${SR_SHAPE[R.shape]}) · <b>${SR_TH[k]}</b> · ${esc(p.sec)}</div>`;
  if (!s || !o.res) return head + `<p class="d-ng">${esc((o.warn || []).join(' ') || 'คำนวณไม่ได้')}</p></div>`;
  const isB = ['ridge', 'high', 'plate'].includes(k), isH = k === 'hip' || k === 'valley';
  // ช่องแก้แรงที่ถ่ายมา
  const ovf = print || !(isB || isH) ? '' : `<div class="dsg-crit form-grid stl-ov">${RS.CASES.map(c => { const v = ((R.m[k].q || {})[c]); return `<label>${SR_CASE_TH[c]} (กก./ม.)<input class="${v !== undefined ? 'ov' : ''}" data-sq="${c}" inputmode="decimal" value="${v !== undefined ? esc(v) : ''}" placeholder="${df2(isB ? o.q[c] - (c === 'D' ? s.w : 0) : (x.p.q[c]), 2)}"></label>`; }).join('')}
    <label>Lb ปีกบน (ม.)<input class="${R.m[k].Lb !== undefined ? 'ov' : ''}" data-sq="Lb" inputmode="decimal" value="${R.m[k].Lb !== undefined ? esc(R.m[k].Lb) : ''}" placeholder="${df2(p.Lb, 3)}"></label></div>
    <p class="hint">ว่าง = อัตโนมัติจากแรงปฏิกิริยาจันทัน (ค่าจางในช่อง) · ลมยกใส่ค่าลบ (แรงขึ้น)</p>`;
  // 1. ข้อมูล
  let s1 = `<h4>1. รูปทรงและช่วง</h4><table class="dsg-calc">`;
  if (k === 'purlin') s1 += row('θ', 'มุมหลังคา', df2(o.th, 2), 'องศา') + row('D', 'ช่วงแป = ระยะจันทัน', df2(o.D, 3), 'ม.') + row('s', 'ระยะแป (พื้นที่รับน้ำหนัก)', df2(o.s, 3), 'ม.')
    + row('Ls', o.rows ? `ช่วงแกนอ่อน = D/(sag rod ${o.rows} แถว + 1)` : 'ไม่มี sag rod = D', df2(o.Ls, 3), 'ม.') + row('M', `แกนแข็ง wL²/${o.coef} · แกนอ่อน w·Ls²/${o.coef}`, '', '');
  else if (k === 'rafter') s1 += row('θ', 'มุมหลังคา', df2(o.th, 2), 'องศา') + row('l / a', `ช่วงในตามลาด (${R.shape === 'shed' ? 'คานบน' : 'สัน'}→อะเส) / ยื่นชายคาตามลาด`, `${df2(o.l, 3)} / ${df2(o.a, 3)}`, 'ม.')
    + row('D / s', 'ระยะจันทัน / ระยะแป (ค้ำปีกบน)', `${df2(o.D, 3)} / ${df2(o.s, 3)}`, 'ม.') + row('รองรับ', `จุดรองรับที่${R.shape === 'shed' ? 'คานบน' : 'สัน'}และอะเส ยื่นชายคา · แผ่สม่ำเสมอ · คำนวณเชิงตัวเลข`, '', '');
  else if (isH) s1 += row('θh', `มุมตะเฆ่ (ผัง 45° · tanθh = tanθ/√2)`, df2(o.th, 2), 'องศา') + row('l / a', 'ช่วงในตามลาด / ยื่นตามลาด (ราบ = จันทัน×√2)', `${df2(o.l, 3)} / ${df2(o.a, 3)}`, 'ม.')
    + row('Lb', R.m[k].Lb !== undefined ? 'กรอกเอง' : 'จันทันพรางค้ำทุก D√2/cosθh', df2(p.Lb, 3), 'ม.');
  else s1 += row('L', 'ช่วงระหว่างจุดรองรับ (คานช่วงเดียว)', df2(o.L, 3), 'ม.') + row('Lb', R.m[k].Lb !== undefined ? 'กรอกเอง' : 'จันทันค้ำปีกบนทุกระยะ D', df2(p.Lb, 3), 'ม.') + row('M', 'wL²/8', '', '');
  s1 += '</table>';
  // 2. น้ำหนัก
  let s2 = `<h4>2. น้ำหนักบรรทุกต่อชิ้น (กก./ม.)</h4><table class="dsg-calc">`;
  if (k === 'purlin' || k === 'rafter') {
    s2 += row('DL+SDL', `(${df2(R.DL)} + ${df2(R.SDL)}) × ${k === 'purlin' ? 's' : 'D'}${k === 'rafter' ? ' + น้ำหนักแป × D/s' : ''} + น้ำหนักตัวเอง ${df2(s.w)}`, df2(o.qv.D), 'กก./ม. (ดิ่ง)')
      + (k === 'rafter' ? row('', esc(x.wpSrc || ''), '', '') : '')
      + row('Lr', `${df2(R.Lr)} × ${k === 'purlin' ? 's' : 'D'}`, df2(o.qv.Lr), 'กก./ม. (ดิ่ง)')
      + row('ตั้งฉาก', 'D·cosθ · Lr·cosθ · Wd · −Wu', ['D', 'Lr', 'Wd', 'Wu'].map(c => df2(o.qN[c])).join(' · '), 'กก./ม.')
      + row('ขนาน', k === 'purlin' ? 'D·sinθ · Lr·sinθ (แกนอ่อน)' : 'D·sinθ · Lr·sinθ → แรงอัดตามแกน', ['D', 'Lr'].map(c => df2(o.qT[c])).join(' · '), 'กก./ม.');
  } else {
    const src = x.qSrc || {}, auto = isH ? 'จันทันพรางสองข้าง 2R<sub>บน</sub>/(D√2) ต่อ ม. ราบ' : k === 'ridge' ? 'จันทันสองข้าง 2R<sub>บน</sub>/D' : k === 'high' ? 'จันทันข้างเดียว R<sub>บน</sub>/D' : 'จันทันข้างเดียว R<sub>ล่าง</sub>/D';
    s2 += RS.CASES.map(c => row(c, `${src[c] === 'กรอกเอง' ? 'กรอกเอง' : auto}${c === 'D' && isB ? ` + น้ำหนักตัวเอง ${df2(s.w)}` : ''}`, df2(isB ? o.q[c] : p.q[c]), 'กก./ม.')).join('')
      + (isH ? row('ตั้งฉาก', 'D, Lr ×cosθh · ลมตั้งฉากอยู่แล้ว', RS.CASES.map(c => df2(o.qN[c])).join(' · '), 'กก./ม.') : '');
  }
  s2 += '</table>';
  // 3. หน้าตัด
  const s3 = `<h4>3. หน้าตัดและวัสดุ</h4><table class="dsg-calc">
    ${row('หน้าตัด', `${esc(s.famName || s.fam)} · ${s.src === 'table' ? 'ตาราง RC_Design' : 'คำนวณผนังบาง'}`, esc(s.name), '')}
    ${row('A / w', '', `${df2(s.A)} / ${df2(s.w)}`, 'ตร.ซม., กก./ม.')}${row('Ix / Iy', '', `${df2(s.Ix, 1)} / ${df2(s.Iy, 1)}`, 'ซม.⁴')}
    ${row('Sx / Sy', '', `${df2(s.Sx)} / ${df2(s.Sy)}`, 'ซม.³')}${row('rx / ry', '', `${df2(s.rx)} / ${df2(s.ry)}`, 'ซม.')}
    ${row('Fy / Fu / E', esc(mat.grade), `${df2(mat.Fy, 0)} / ${df2(mat.Fu, 0)} / ${df2(mat.E, 0)}`, 'ksc')}</table>`;
  // 4. ชุดผสมทุกแถว
  const R4 = o.res.rows;
  const s4 = `<h4>4. ชุดตัวคูณน้ำหนักบรรทุก ASD กฎกระทรวง 2566 ข้อ 6 (${RS.COMBOS.length} ชุด)</h4><div class="table-wrap"><table class="boq dsg-tab"><tr><th>ชุด</th><th>P</th><th>Mx</th><th>My</th><th>Lb / Cb</th><th>สมการ</th><th>อัตราส่วน</th></tr>
    ${R4.map(r => `<tr${r === o.res.worst ? ' class="sel"' : ''}><td>${esc(r.combo)}</td><td class="r">${df2(r.P || 0, 0)}</td><td class="r">${df2(r.Mx || 0, 1)}</td><td class="r">${df2(r.My || 0, 1)}</td><td class="r">${r.Lb != null && (r.fbx || r.fby) ? df2(r.Lb, 2) + ' / ' + df2(r.Cb, 2) + `<br><span class="hint">${esc(r.LbHow || '')}</span>` : '-'}</td><td>${esc(r.eq || '')}</td><td class="r">${df2(r.ratio, 3)}</td></tr>`).join('')}</table></div>`;
  // 5. ชุดวิกฤต
  const w = o.res.worst, comp = w.fa != null, ten = w.ft != null, bend = w.fbx || w.fby;
  const s5 = `<h4>5. ตรวจชุดวิกฤต ${esc(w.combo || '')}</h4><table class="dsg-calc">
    ${row('แรง', 'P (+ดึง −อัด) · Mx · My', `${df2(w.P || 0, 0)} · ${df2(w.Mx || 0, 1)} · ${df2(w.My || 0, 1)}`, 'กก., กก.-ม.')}
    ${comp ? row('fa / Fa', `fa = P/A · Fa (E2-1/E2-2) KL/r = ${df2(w.KLr, 1)}, Cc = ${df2(w.Cc, 1)}`, `${df2(w.fa)} / ${df2(w.Fa)}`, 'ksc', df2(w.fa / w.Fa, 3)) : ''}
    ${ten ? row('ft / Ft', 'ft = P/A · Ft = min(0.6Fy, 0.5Fu)', `${df2(w.ft)} / ${df2(w.Ft)}`, 'ksc', df2(w.ft / w.Ft, 3)) : ''}
    ${bend ? row('fbx / Fbx', `fbx = Mx/Sx · ${esc(w.FbxHow || '')}`, `${df2(w.fbx)} / ${df2(w.Fbx)}`, 'ksc', df2(w.fbx / w.Fbx, 3)) : ''}
    ${bend ? row('Lb / Cb', esc(w.LbHow || ''), `${df2(w.Lb)} / ${df2(w.Cb)}`, 'ม.') : ''}
    ${w.fby ? row('fby / Fby', `fby = My/Sy · ${esc(w.FbyHow || '')}`, `${df2(w.fby)} / ${df2(w.Fby)}`, 'ksc', df2(w.fby / w.Fby, 3)) : ''}
    ${w.eq === 'H1-1/H1-2' ? row('H1-1', `fa/Fa + Cm·fb/((1−fa/F′e)·Fb) · Cm ${w.Cmx} · F′ex ${df2(w.Fex, 0)}`, df2(w.H1_1, 3), '', okTag(w.H1_1 <= 1)) + row('H1-2', 'fa/(0.6Fy) + fbx/Fbx + fby/Fby', df2(w.H1_2, 3), '', okTag(w.H1_2 <= 1)) : ''}
    ${w.eq === 'H1-3' ? row('H1-3', 'fa/Fa ≤ 0.15 → fa/Fa + fbx/Fbx + fby/Fby', df2(w.ratios.comb, 3), '', okTag(w.ratios.comb <= 1)) : ''}
    ${w.eq === 'H2-1' ? row('H2-1', 'ft/Ft + fbx/Fbx + fby/Fby', df2(w.ratios.comb, 3), '', okTag(w.ratios.comb <= 1)) : ''}
    ${w.eq === 'fbx/Fbx + fby/Fby' ? row('แรงดัด', 'fbx/Fbx + fby/Fby', df2(w.ratios.bend, 3), '', okTag(w.ratios.bend <= 1)) : ''}
    ${row('fv / Fv', 'fv = V/Av · Fv = 0.4Fy', `${df2(w.fv)} / ${df2(w.Fv)}`, 'ksc', okTag(w.ratios.shear <= 1))}
    ${w.ratios.slender != null ? row('ความชะลูด', comp ? 'KL/r ≤ 200' : 'L/r ≤ 240', df2(w.ratios.slender, 3), '', okTag(w.ratios.slender <= 1)) : ''}
  </table>${(w.warn || []).length ? `<p class="d-note">${w.warn.map(esc).join('<br>')}</p>` : ''}`;
  // 6. การโก่ง
  const dl = {}; (o.deflAll || []).forEach(q => { if (!dl[q.axis] || q.ratio > dl[q.axis].ratio) dl[q.axis] = q; });
  const s6 = `<h4>6. การโก่งตัว (L/${esc(R.n)}${k === 'rafter' || isH ? ` · ปลายยื่น 2a/${esc(R.n)}` : ''})</h4><table class="dsg-calc">${Object.values(dl).map(q => row(esc(q.axis), `ชุด ${esc(q.combo)}${k === 'purlin' || isB ? ' · 5wL⁴/384EI' : ' · คำนวณเชิงตัวเลข'}`, `${df2(q.d, 3)} / ${df2(q.allow, 3)}`, 'ซม.', okTag(q.ratio <= 1))).join('')}</table>`;
  // 7. sag rod
  const sg = o.sag, s7 = sg ? `<h4>7. Sag rod</h4><table class="dsg-calc">
    ${row('T', `${esc(sg.how)} · แป ${sg.nP} ตัว`, df2(sg.T, 1), 'กก.')}
    ${row('A ต้องการ / มี', `T / Ft · Ft = ${df2(sg.Ft, 0)} ksc · ${esc(sg.rod)}`, `${df2(sg.Areq, 3)} / ${df2(sg.A, 3)}`, 'ตร.ซม.', okTag(sg.ok))}
    ${!sg.ok && sg.sug ? row('เสนอ', '', esc(sg.sug), '') : ''}</table>` : '';
  // 8. ส่งต่อ
  let s8 = '';
  if (o.R && k === 'purlin') s8 = `<h4>แรงที่แปส่งลงจันทัน (ต่อจุด ตั้งฉากหลังคา)</h4><table class="dsg-calc">${RS.CASES.map(c => row(c, 'wL/2', df2(o.R[c], 1), 'กก.')).join('')}</table>`;
  else if (o.R && o.R.D && o.R.D.top !== undefined) s8 = `<h4>แรงปฏิกิริยาต่อชิ้น (ตั้งฉากหลังคา)</h4><table class="dsg-calc">${RS.CASES.map(c => row(c, `ปลายบน · ปลายล่าง`, `${df2(o.R[c].top, 1)} · ${df2(o.R[c].eave, 1)}`, 'กก.')).join('')}</table>${k === 'rafter' ? '<p class="hint">ใช้เป็นน้ำหนักแผ่บนตะเฆ่ อกไก่ คานรับปลายบน และอะเส (หาร D)</p>' : ''}`;
  else if (o.R) s8 = `<h4>แรงปฏิกิริยาที่จุดรองรับ (ต่อปลาย)</h4><table class="dsg-calc">${RS.CASES.map(c => row(c, 'wL/2', df2(o.R[c], 1), 'กก.')).join('')}</table>`;
  const sum = `<h4>สรุป ${okTag(o.ok)}</h4><p class="dsg-sum">อัตราส่วนสูงสุด ${df2(o.ratio, 3)} (แรง ${df2(o.res.ratio, 3)} · การโก่ง ${df2(o.dRatio, 3)}) · ${x.sug ? `หน้าตัดเบาสุดที่ผ่าน ${esc(x.sug.name)} ${df2(x.sug.w)} กก./ม. อัตราส่วน ${df2(x.sug.ratio, 3)}` : 'ไม่มีหน้าตัดในตระกูลที่ผ่าน'}</p>`;
  return head + ovf + s1 + s2 + s3 + s4 + s5 + s6 + s7 + s8 + sum + '</div>';
}
/** หน้าแรกของการพิมพ์: ข้อมูลหลังคาทุกชุด + ตารางสรุป + สมมติฐาน */
function simpCover() {
  const d = simp(), RS = RoofSimple;
  const row = (a, eq, v, un = '', tag = '') => `<tr><td>${a}</td><td class="eq">${eq}</td><td class="r">${v}</td><td>${un}</td><td>${tag}</td></tr>`;
  return `<div class="card dsg-rep"><div class="dsg-head"><b>รายการคำนวณโครงหลังคาเหล็ก (ออกแบบอย่างง่าย) — ASD (AISC 1989)</b> · ${esc(d.name || 'ร่าง')}<br>ชุดน้ำหนัก กฎกระทรวง 2566 ข้อ 6: ${RS.COMBOS.map(c => esc(c.id)).join(' · ')}</div>
  ${d.roofs.map(R => { const A = S.simpOut[R.id] || simpRoofRun(R), g = A.g; return `<h4>${esc(R.name)} — ${SR_SHAPE[R.shape]}</h4><div class="simp-figs simp-figs-print">${simpFigs(R, g)}</div><table class="dsg-calc">
    ${row('รูปทรง', `L ช่วงราบด้านใน ${df2(R.L4)} · e ยื่น ${df2(R.L3)} · θ ${df2(R.deg, 2)}° · h ${df2(g.rise, 3)}`, '', 'ม.')}
    ${row('ระยะ', `จันทัน D ${df2(R.D)} · แป s ${df2(R.s)}`, '', 'ม.')}
    ${row('น้ำหนัก', `DL ${df2(R.DL)} · SDL ${df2(R.SDL)} · Lr ${df2(R.Lr)}`, '', 'กก./ตร.ม.')}
    ${row('ลม โครงหลัก', `Wd ${df2(A.wMain.Wd, 2)} · Wu ${df2(A.wMain.Wu, 2)}${A.wsrc.Wd || A.wsrc.Wu ? ' (กรอกเอง)' : A.wind.ok ? ` — ${esc(A.wind.main.dWhy)} / ${esc(A.wind.main.uWhy)}` : ''}`, '', 'กก./ตร.ม.')}
    ${row('ลม แป', `Wd ${df2(A.wP.Wd, 2)} · Wu ${df2(A.wP.Wu, 2)}${A.wsrc.WdP || A.wsrc.WuP ? ' (กรอกเอง)' : A.wind.ok ? ` — ${A.wind.purlin.table} ${esc(A.wind.purlin.zoneTh)} A ${df2(A.wind.purlin.area, 2)} ตร.ม.` : ''}`, '', 'กก./ตร.ม.')}
    ${A.wind.ok ? row('ลม ข้อมูล', `มยผ.1311 ${A.wind.fig ? 'รูป ข.7 · q ' + df2(A.wind.q, 2) : 'ภาคผนวก ค'} · V50 ${A.wind.V} ม./วินาที · ภูมิประเทศ ${A.wind.terrain} · ความสำคัญ${esc(A.wind.impTh)} Iw ${A.wind.Iw} · ${esc(Wind1311.CPI_TH[A.wind.cpi])} · h ${df2(A.wind.h, 2)} ม. · Ce ${df2(A.wind.ce, 2)}`, '', '') : ''}
    ${row('เกณฑ์', `${esc(SteelASD.material(R.grade).grade)} · การโก่ง L/${esc(R.n)} · แป wL²/${esc(R.coef)}`, '', '')}
    ${A.keys.filter(k => A.res[k]).map(k => { const x = A.res[k]; return row(SR_TH[k], esc(x.p.sec) + (x.sug && x.sug.name !== x.o.sec ? ` · เสนอ ${esc(x.sug.name)}` : ''), df2(x.o.ratio, 3), '', okTag(x.o.ok)); }).join('')}
  </table>`; }).join('')}
  <h4>สมมติฐาน / ต่างจากชีต RC_Design</h4><p class="d-note">${RS.NOTES.map(esc).join('<br>')}</p></div>`;
}
function simpPrint(scope) {
  const d = simp(), sel = SIMP.sel || '';
  let html = '';
  const rcAll = () => Object.keys(RC_TH).map(k => d.rc[k].map(x => simpRcReport(k, x, S.simpRc[k][x.id])).join('')).join('');
  if (sel.startsWith('rc:')) { const [, k, id] = sel.split(':'), x = (d.rc[k] || []).find(y => y.id === id); if (x) html = simpRcReport(k, x, S.simpRc[k][id]); }
  else if (sel) { const [rid, k] = sel.replace(/^sr:/, '').split(':'), R = d.roofs.find(x => x.id === rid), x = R && S.simpOut[rid] && S.simpOut[rid].res[k]; if (x) html = simpMemReport(R, k, x, true); }
  else {
    const st = scope === 'all' || dsgTab() === 'steel', rc = scope === 'all' || dsgTab() === 'rc';
    html = (st ? (d.roofs.length ? simpCover() : '') + d.roofs.map(R => { const A = S.simpOut[R.id]; return A.keys.filter(k => A.res[k]).map(k => simpMemReport(R, k, A.res[k], true)).join(''); }).join('') : '') + (rc ? rcAll() : '');
  }
  if (!html) return toast('ยังไม่มีรายการคำนวณ');
  $('#dsg-printout').innerHTML = html;
  document.body.classList.add('print-dsg');
  setTimeout(() => { window.print(); document.body.classList.remove('print-dsg'); }, 300);
}

// ================================================================== RC รายชิ้นอย่างง่าย (ก้อน 5b) — ใช้ RcWsd ชุดเดียวกับโหมดจากโมเดล + รายการคำนวณเดิม
const RC_TH = { beams: 'คาน คสล.', slabs: 'พื้น คสล.', cols: 'เสา คสล.', foots: 'ฐานแผ่', piles: 'ฐานรากเสาเข็ม', retains: 'กำแพงกันดิน', stairs: 'บันได (ท้องเรียบ ช่วงเดียว)' };
const RC_PRE = { beams: 'B', slabs: 'S', cols: 'C', foots: 'F', piles: 'FP', retains: 'RW', stairs: 'ST' };
const RC_NEW = {
  beams: { b: 0.2, h: 0.4, L: 4, type: 1, DL: 0, LL: 0 },
  slabs: { t: 0.1, S: 3, L: 4, type: 'two:1', SDL: 50, LL: '' },
  cols: { Bx: 0.2, By: 0.2, L: 3, case: 2, P: '', Mx: 0, My: 0 },
  foots: { Bx: 1, By: 1, t: 0.3, Df: 1.5, bx: 0.2, by: 0.2, P: '', Mx: 0, My: 0 },
  piles: { n: '', pile: 11, len: 12, cap: '', Dn: '', t: 0.5, Df: 1.5, bx: 0.2, by: 0.2, P: '', Mx: 0, My: 0 },
  retains: { Lw: 10, H: 3, Hs: 3, tw: 0.25, tb: 0.4, B1: 0.8, B2: 1.8, Df: '' },
  stairs: { L: 3, t: 0.15, b: 0.25, h: 0.175, SDL: 0, LL: '' }
};
/** สัมประสิทธิ์โมเมนต์/แรงเฉือนจาก w (ตกลงกับ Earth 29 พ.ย. 2569: ช่วงเดียว wL²/8 · ต่อเนื่อง ACI แบบประมาณ ใช้ค่าปลอดภัย · ยื่น wL²/2)
 *  M+ = wL²/p · M− = wL²/n · V = v·wL/2 */
const SB_COEF = { 1: { p: 8, n: 0, v: 1, t: 'M+ wL²/8 · V wL/2' }, 2: { p: 11, n: 9, v: 1.15, t: 'ACI: M+ wL²/11 · M− wL²/9 (ฐานรองรับในตัวแรก) · V 1.15wL/2' },
  3: { p: 16, n: 11, v: 1, t: 'ACI: M+ wL²/16 · M− wL²/11 · V wL/2' }, 4: { p: 0, n: 2, v: 2, t: 'M− wL²/2 · V wL' } };
const rcHas = (u, k) => u[k] !== undefined && u[k] !== '' && u[k] !== null;
function simpFcp() { const c = simp().crit; return Math.round(RcWsd.cubeToCyl(+c.fcCube || 240)); }
function simpCritOf(fy) { const c = simp().crit; return RcWsd.criteria({ fcp: simpFcp(), F: +c.F, mode: +c.mode, fy, fyv: +c.fyv }); }
/** แรงคานจาก w หรือที่กรอกเอง */
function simpBeamForces(x) {
  const sw = 2400 * (+x.b || 0) * (+x.h || 0), w = sw + (+x.DL || 0) + (+x.LL || 0), L = +x.L || 0, k = SB_COEF[+x.type || 1];
  const auto = { Mpos: k.p ? w * L * L / k.p : 0, Mneg: k.n ? w * L * L / k.n : 0, V: k.v * w * L / 2, T: 0 };
  const f = {}, own = [];
  for (const q of ['Mpos', 'Mneg', 'V', 'T']) { if (rcHas(x, q)) { f[q] = Math.abs(+x[q]); own.push(q); } else f[q] = auto[q]; }
  return { f, auto, w, sw, own, coef: k.t };
}
function simpRcRun(kind, x) {
  const c = simp().crit, fcp = simpFcp();
  try {
    if (kind === 'beams') {
      const F = simpBeamForces(x); if (!(+x.b > 0 && +x.h > 0 && +x.L > 0)) return { need: 'ใส่ b h L' };
      const crit = simpCritOf(+c.fy), g = { b: +x.b, h: +x.h, L: +x.L, type: +x.type || 1, cov: +c.cov };
      const src = F.own.length === 4 ? 'กรอกเอง' : `w = ${df2(F.w)} กก./ม. (น้ำหนักคาน ${df2(F.sw)} + DL ${df2(+x.DL || 0)} + LL ${df2(+x.LL || 0)}) · ${F.coef}${F.own.length ? ' · กรอกเอง ' + F.own.join(', ') : ''}`;
      const auto = RcWsd.beamDesign(F.f, g, crit, { dias: (c.dias || []).map(Number).sort((a, b) => a - b) });
      const d = x.rb && x.rb.on ? simpBeamPick(F.f, g, crit, x.rb, auto) : auto;
      return Object.assign(d, { auto, crit, g, inp: { f: F.f, type: g.type, src: src + (d.manual ? ' · เหล็กเลือกเอง' : ''), has: true }, F });
    }
    if (kind === 'slabs') {
      if (!rcHas(x, 'LL')) return { need: 'ใส่น้ำหนักบรรทุกจร (LL)' };
      const crit = simpCritOf(+c.slabFy), [k2, cs] = String(x.type || 'two:1').split(':');
      const style = k2 === 'cant' ? '' : (x.style || c.slabStyle);
      const base = { t: +x.t, cov: +c.slabCov, unitW: 2400, SDL: +x.SDL || 0, LL: +x.LL, style };
      const S2 = Math.min(+x.S, +x.L || +x.S), L2 = Math.max(+x.S, +x.L || +x.S);
      const p = k2 === 'two' ? Object.assign(base, { S: S2, L: L2, case: +cs }) : k2 === 'one' ? Object.assign(base, { L: +x.S, type: +cs }) : Object.assign(base, { L: +x.S, P: +x.P || 0, a: +x.a || 0 });
      const auto = RcWsd.slabDesign(k2, p, crit, (c.slabDias || []).map(Number));
      const d = x.rb && x.rb.on ? simpSlabPick(k2, p, crit, x.rb, auto) : auto;
      return { r: d.r, ok: d.ok, error: d.error || '', sug: d.sug || '', d, auto, crit, inp: { type: x.type, SDL: +x.SDL || 0, LL: +x.LL, src: 'กรอกเอง' + (d.manual ? ' · เหล็กเลือกเอง' : '') }, kind: k2, p, style, topK: slabTopK(c.slabTopK), label: slabTypeTh(x.type) };
    }
    if (kind === 'cols') {
      if (!(+x.P > 0)) return { need: 'ใส่แรงอัด P' };
      const crit = simpCritOf(+c.fy), cs = +x.case || 2, R = simpColR(x);
      if ((cs === 3 || cs === 4) && R.T === null && R.B === null) return { need: 'กรณีเซได้: ใส่ r′ บน/ล่าง หรือกด ช่วยคิด' };
      const p = { L: +x.L, Bx: +x.Bx * 100, By: +x.By * 100, cov: +c.colCov,   // columnCheck ใช้ ซม. (ช่องกรอกเป็น ม.)
        P: +x.P, Mx: +x.Mx || 0, My: +x.My || 0, case: cs, rT: cs === 3 || cs === 4 ? R.T || 0 : 0, rB: cs === 3 || cs === 4 ? R.B || 0 : 0 };
      const auto = RcWsd.columnDesign(p, crit, (c.colDias || []).map(Number));
      const d = x.rb && x.rb.on ? simpColPick(p, crit, x.rb, auto) : auto;
      return { r: d.r, ok: d.ok, error: d.error || '', sug: d.sug || '', d, auto, crit, inp: { f: { P: p.P, Mx: p.Mx, My: p.My }, case: cs, src: 'กรอกเอง' }, p, label: RcWsd.COL_CASE_TH[cs] + (d.r && d.r.slender ? ' · เสายาว' : ' · เสาสั้น') + (d.manual ? ' · เหล็กเลือกเอง' : '') };
    }
    if (kind === 'foots') {
      if (!(+c.qa > 0)) return { need: 'ใส่ qa ในเกณฑ์ออกแบบ' };
      if (!(+x.P > 0)) return { need: 'ใส่แรง P' };
      const crit = simpCritOf(+c.fy), dias = (c.ftDias || []).map(Number);
      const p = { cov: +c.ftCov, t: +x.t, Bx: +x.Bx, By: +x.By, Df: +x.Df, P: +x.P, Mx: +x.Mx || 0, My: +x.My || 0, qa: +c.qa, gamma: +c.gamma, pier: 1, bx: +x.bx, by: +x.by };
      const auto = RcWsd.footingDesign(p, crit, { dias }), rb = x.rb || {};
      const d = rb.on ? simpFootPick(p, crit, rb, auto) : auto;
      let sug = d.sug || '';
      if (!auto.ok && /ฐานเล็ก|ฐานบาง/.test(auto.error || '')) { const z = RcWsd.footingDesign(p, crit, { dias, resize: true }); if (z.ok) sug = (sug ? sug + ' · ' : '') + `แนะนำขนาด ${df2(z.p.Bx)}×${df2(z.p.By)}×${df2(z.p.t)} ม.`; }
      return { r: d.r, ok: d.ok, error: d.error || '', sug, d, auto, crit, inp: { f: { P: p.P, Mx: p.Mx, My: p.My }, src: 'กรอกเอง' }, p: d.p, label: 'ฐานแผ่' + (d.manual ? ' · เหล็กเลือกเอง' : ''), ring: ftRing(c, rb),
        lay: { sand: +rb.sand || 0.05, lean: +rb.lean || 0.05 } };
    }
    if (kind === 'piles') return simpPileRun(x);
    if (kind === 'retains') return simpRetainRun(x);
    if (kind === 'stairs') {
      if (!rcHas(x, 'LL')) return { need: 'ใส่น้ำหนักบรรทุกจร (LL)' };
      const crit = simpCritOf(+c.slabFy), p = { L: +x.L, t: +x.t, b: +x.b, h: +x.h, cov: +c.slabCov, unitW: 2400, SDL: +x.SDL || 0, LL: +x.LL };
      const auto = RcWsd.slabDesign('stair', p, crit, (c.slabDias || []).map(Number));
      const d = x.rb && x.rb.on ? simpSlabPick('stair', p, crit, x.rb, auto) : auto;
      return { r: d.r, ok: d.ok, error: d.error || '', sug: d.sug || '', d, auto, crit, inp: { L: p.L, t: p.t, b: p.b, h: p.h, SDL: p.SDL, LL: p.LL }, p, topK: slabTopK(c.slabTopK), step: stStep(c, x.rb) };
    }
  } catch (e) { return { need: 'คำนวณไม่ได้: ' + (e.message || e) }; }
  return null;
}
/**
 * r′ ปลายเสา กรณี 3–4 (เซได้) ในหน้าอย่างง่าย (29 พ.ย. 2569) — สูตรเดียวกับโหมดโมเดล (dsgColList rAt):
 * r′ = ΣI/L เสาที่จุดต่อ ÷ ΣI/L คานที่จุดต่อ · I = b·h³/12 (ซม.) · คานทุกทิศรวมกัน · เสาตัวเองนับให้เสมอ (Bx·By³/12)
 * x.rT / x.rB = กรอกเอง · x.rh = {on, T:[{t:'b'|'c', b, h, L}], B:[…]} = ช่วยคิด (ปลายที่ไม่มีคานใช้ค่าที่กรอก)
 * คืน {T, B, how:{T,B}} · null = ไม่มีค่า
 */
function simpColRCalc(x, end) {
  const h = x.rh || {}, it = (h[end] || []).filter(q => +q.b > 0 && +q.h > 0 && +q.L > 0), IL = q => (+q.b * 100) * (+q.h * 100) ** 3 / 12 / (+q.L * 100);
  const self = +x.Bx > 0 && +x.By > 0 && +x.L > 0 ? IL({ b: x.Bx, h: x.By, L: x.L }) : 0;
  const ci = self + it.filter(q => q.t === 'c').reduce((a, q) => a + IL(q), 0), bi = it.filter(q => q.t !== 'c').reduce((a, q) => a + IL(q), 0);
  return { ci, bi, nc: 1 + it.filter(q => q.t === 'c').length, nb: it.filter(q => q.t !== 'c').length, r: bi > 0 ? Math.round(ci / bi * 1000) / 1000 : null };
}
function simpColR(x) {
  const o = { T: null, B: null, how: {} }, h = x.rh || {};
  for (const e of ['T', 'B']) {
    const c = h.on ? simpColRCalc(x, e) : null;
    if (c && c.r !== null) { o[e] = c.r; o.how[e] = c; }
    else { const v = x['r' + e]; o[e] = v === undefined || v === '' || v === null ? null : +v; }
  }
  return o;
}
const COL_RH_DEF = { b: { t: 'b', b: 0.2, h: 0.4, L: 4 }, c: { t: 'c', b: 0.2, h: 0.2, L: 3 } };
/** แถว r′ บน/ล่าง + ตัวช่วยคิด (แสดงเฉพาะกรณี 3–4) */
function simpColRRow(x, o) {
  const cs = +x.case || 2; if (cs !== 3 && cs !== 4) return '';
  const n = RC_COLS.cols.length + 4, id = esc(x.id), h = x.rh || {}, R = simpColR(x), TH = { T: 'บน', B: 'ล่าง' };
  const inp = e => R.how[e] ? `<b>${df2(R[e], 3)}</b> <span class="hint">ช่วยคิด</span>` : `<input class="price" data-rrf="r${e}" inputmode="decimal" value="${esc(x['r' + e] ?? '')}" placeholder="${h.on ? '0' : '-'}" title="${h.on ? 'ปลายนี้ไม่มีคาน — ใช้ค่าที่กรอก (ว่าง = 0)' : ''}" style="width:4.5em">`;
  let s = `<tr class="rc-pick" data-rrp="cols:${id}"><td colspan="${n}"><div class="rc-pickw"><span class="rc-pickf">r′ ปลายบน ${inp('T')} · r′ ปลายล่าง ${inp('B')}</span>${hb('cR')}
    <label class="ck"><input type="checkbox" data-rrf="on" ${h.on ? 'checked' : ''}> ช่วยคิดจากคาน/เสาที่ต่อ</label>
    <span class="hint">${cs === 3 ? 'k = 0.78 + 0.22·(r′บน + r′ล่าง)/2' : 'k = 2(0.78 + 0.22·r′) · ใช้ปลายบน (ไม่มีจึงใช้ปลายล่าง)'}${o && o.r && o.r.k ? ` = <b>${df2(o.r.k, 3)}</b>` : ''} · มีผลเฉพาะเสายาว (L/B > 15)</span>`;
  if (h.on) {
    for (const e of ['T', 'B']) {
      const L = h[e] || [], c = simpColRCalc(x, e), sel = (i, v) => `<select data-rri="${e}:${i}:t"><option value="b" ${v !== 'c' ? 'selected' : ''}>คาน</option><option value="c" ${v === 'c' ? 'selected' : ''}>เสาต่อ</option></select>`;
      const num = (i, k, v) => `<input class="price" data-rri="${e}:${i}:${k}" inputmode="decimal" value="${esc(v ?? '')}" style="width:4em">`;
      s += `<div class="rc-rh"><b>ปลาย${TH[e]}</b> <span class="hint">เสาตัวนี้ ${df2(+x.Bx)}×${df2(+x.By)} ยาว ${df2(+x.L)} ม. นับให้แล้ว</span>
        ${L.map((q, i) => `<div class="rc-pickf">${sel(i, q.t)} b ${num(i, 'b', q.b)} h ${num(i, 'h', q.h)} ยาว ${num(i, 'L', q.L)} ม. <button class="btn small ghost" data-rrdel="${e}:${i}" title="ลบ">✕</button></div>`).join('')}
        <button class="btn small" data-rradd="${e}:b">+ คาน</button> <button class="btn small" data-rradd="${e}:c">+ เสาต่อ</button>
        <span class="hint">ΣI/L เสา ${df2(c.ci, 1)} (${c.nc} ต้น) ÷ ΣI/L คาน ${c.nb ? df2(c.bi, 1) + ` (${c.nb} ตัว)` : '-'} ซม.³ → r′ = ${c.r !== null ? '<b>' + df2(c.r, 3) + '</b>' : 'ไม่มีคาน ใช้ค่าที่กรอก'}</span></div>`;
    }
  }
  return s + '</div></td></tr>';
}
/** เหล็กเสาที่เลือกเอง (ก้อน 7a): rb {on, d, nx, ny (ต่อด้าน รวมมุม), dt, s (ม.), nt (วงปลอก)} → ตรวจด้วย columnCheck · ไม่ผ่าน = บอกข้อที่ไม่ผ่าน + เหล็กที่ระบบแนะนำ */
const COL_PICK_DIAS = [12, 16, 20, 25, 28], COL_PICK_N = [2, 3, 4, 5];
function simpColPick(p, crit, rb, auto) {
  const q = { dMain: +rb.d || 16, nX: 2 * (+rb.nx || 2), nY: 2 * (+rb.ny || 2), dTie: +rb.dt || 6, sTie: +rb.s || 0, nTie: +rb.nt || 1 };
  const r = RcWsd.columnCheck(Object.assign({}, p, q), crit);
  const d = Object.assign({ r, ok: r.ok, manual: true, As: r.Ast, ties: r.ties }, q, { nTie: r.ties ? r.ties.nTie : q.nTie });
  if (!(q.sTie > 0)) { d.ok = false; d.error = 'ใส่ระยะปลอก'; return d; }
  const bad = r.checks.filter(k => !k.ok).map(k => k.code === 'pa' || k.code === 'inter' ? 'รับแรงไม่พอ' : k.code === 'rho' ? 'ปริมาณเหล็กนอกช่วง 1–8%' : k.code === 'gap' ? 'ช่องว่างเหล็กยืนแคบเกิน' : k.code === 'tie' ? `ระยะปลอกเกิน ${df2(r.sTie / 100)} ม.` : k.code === 'lat' ? 'เหล็กยืนถูกยึดด้านข้างไม่ครบ — เพิ่มวงปลอก' : k.label);
  if (r.ties && r.ties.extra) bad.push(`ใช้ได้ ${r.ties.nTie} วง (ด้านที่เหล็ก ≤ 2 เส้นไม่ต้องมีปลอกใน)`);
  if (bad.length) d.error = (r.ok ? '' : 'ไม่ผ่าน: ') + bad.join(' · ');
  if (!r.ok && auto && auto.ok) d.sug = `แนะนำ ${simpColRbText(auto, crit.fy)}`;
  return d;
}
/** เหล็กพื้น/บันไดที่เลือกเอง (ก้อน 7d): rb {on, dA, sA, dB, sB} · A = ช่วงสั้น/เหล็กหลัก · B = ช่วงยาว/กันร้าว → RcWsd.slabPick */
function simpSlabPick(kind, p, crit, rb, auto) {
  const d = RcWsd.slabPick(kind, p, crit, rb);
  if (!d.ok && auto && auto.ok) d.sug = 'แนะนำ ' + simpSlabRbText(kind, auto, crit.fy);
  return d;
}
function simpSlabRbText(kind, d, fy) {
  const n = v => RcWsd.barName(v, fy);
  return kind === 'two' ? `ช่วงสั้น ${n(d.dm)} @${d.sA} · ช่วงยาว ${n(d.dt)} @${d.sB}` : `เหล็กหลัก ${n(d.dm)} @${d.sA} · กันร้าว ${n(d.dt)} @${d.sB}`;
}
const simpSlabRbFromAuto = a => ({ on: true, dA: a.dm, sA: a.sA, dB: a.dt, sB: a.sB });
/** แถวพื้น/บันได: แบบเหล็กพื้น (คอม้า/เหล็กบนแยก — ไม่ต้องติ๊ก) + ติ๊กเลือกเหล็กเอง */
function simpSlabPickRow(kind, x, o) {
  const rb = x.rb || {}, on = !!rb.on, c = simp().crit, fy = +c.slabFy, opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  const n = RC_COLS[kind].length + 4, id = esc(x.id), k2 = kind === 'stairs' ? 'stair' : String(x.type || 'two:1').split(':')[0];
  const dias = SLAB_DIAS(fy), sp = (k, v) => `<input class="price" data-rbf="${k}" inputmode="decimal" value="${esc(v ?? '')}" placeholder="ม." style="width:4.5em">`;
  const dsel = k => `<select data-rbf="${k}">${dias.map(d => opt(d, rb[k], RcWsd.barName(d, fy))).join('')}</select>`;
  const [nA, nB] = k2 === 'two' ? ['ช่วงสั้น', 'ช่วงยาว'] : k2 === 'cant' ? ['เหล็กหลัก (บน)', 'กันร้าว'] : ['เหล็กหลัก', 'กันร้าว'];
  let h = `<tr class="rc-pick" data-rcp="${kind}:${id}"><td colspan="${n}"><div class="rc-pickw">`;
  if (kind === 'slabs' && k2 !== 'cant') h += `<span class="rc-pickf">แบบเหล็ก <select data-rbf="style">${SLAB_STYLES.map(([v, t]) => opt(v, x.style || c.slabStyle, t)).join('')}</select>${hb('sStyle')}</span> · `;
  if (kind === 'stairs') { const st = stStep(c, rb), ds = v => ST_STEP_D.map(d => opt(d, v, d ? tieName(d) : 'ไม่มี')).join('');
    h += `<span class="rc-pickf">เหล็กตามขั้น <select data-rbf="sd">${ds(st.d)}</select> @ <input class="price" data-rbf="ss" inputmode="decimal" value="${esc(st.s)}" style="width:4.5em"> · มุมจมูก <select data-rbf="nd">${ds(st.nd)}</select>${hb('stStep')}</span> · `; }
  if (kind === 'stairs') h += `<span class="rc-pickf hint">เหล็กบนสองปลาย ขนาด/ระยะเท่าเหล็กหลัก ยาว ${df2(slabTopK(c.slabTopK), 2)}L งอยึดเข้าคาน + กันร้าวใต้เหล็กบน${hb('stRebar')}</span> · `;
  h += `<label class="ck"><input type="checkbox" data-rbf="on" ${on ? 'checked' : ''}> เลือกเหล็กเอง</label>`;
  if (on) {
    h += ` <span class="rc-pickf">${nA} ${dsel('dA')} @ ${sp('sA', rb.sA)} · ${nB} ${dsel('dB')} @ ${sp('sB', rb.sB)}</span>${hb('sRebar')}`;
    if (o && o.auto && o.auto.ok) h += ` <button class="btn small" data-rbuse="1" ${o.ok ? '' : 'style="border-color:var(--amber)"'}>ใช้เหล็กที่แนะนำ (${esc(simpSlabRbText(k2, o.auto, fy))})</button>`;
    if (o && o.r) h += kind === 'stairs' ? stairFigs(simpRcElem(kind, x), o) : slabFigs(simpRcElem(kind, x), o);
  }
  return h + '</div></td></tr>';
}
/** เหล็กฐานแผ่ที่เลือกเอง (ก้อน 7c): rb {on, dx, sx, dy, sy (มม., ม.), dd, nd (เหล็กเดือยตอม่อ), sand, lean (ม. 0.05/0.10 — รูปเท่านั้น)}
 *  แนว x = วางตาม Bx ชั้นล่าง · แนว y = วางตาม By ชั้นบน → footingCheck (เดือย: ตรวจเส้นรอบรูปเมื่อ nd > 0) */
const FT_PICK_DIAS = [12, 16, 20, 25], FT_DOWEL_N = [0, 4, 6, 8, 10, 12];
function simpFootPick(p, crit, rb, auto) {
  const q = { dLong: +rb.dx || 12, sLong: +rb.sx || 0, dShort: +rb.dy || 12, sShort: +rb.sy || 0, dDowel: +rb.dd || 12, nDowel: +rb.nd || 0 };
  const pp = Object.assign({}, p, q), d = { manual: true, p: pp, ok: false };
  if (!(q.sLong > 0 && q.sShort > 0)) { d.r = null; d.error = 'ใส่ระยะเหล็กทั้งสองแนว'; return d; }
  const r = RcWsd.footingCheck(pp, crit);
  Object.assign(d, { r, ok: r.ok });
  const TH = { qx: 'แรงดันดินเกิน qa', qy: 'แรงดันดินเกิน qa', qx0: 'แรงดันดินติดลบ (ฐานยก)', qy0: 'แรงดันดินติดลบ (ฐานยก)', d: 'ฐานบาง (ความลึกไม่พอ)', vb: 'เฉือนแบบคานเกิน', vp: 'เฉือนทะลุเกิน',
    asL: 'เหล็กแนว x ไม่พอ', asS: 'เหล็กแนว y ไม่พอ', bondL: 'ยึดหน่วงแนว x ไม่พอ', bondS: 'ยึดหน่วงแนว y ไม่พอ', ldL: 'ระยะฝังแนว x ไม่พอ', ldS: 'ระยะฝังแนว y ไม่พอ', bear: 'แบกทานใต้ตอม่อเกิน', dowel: 'เหล็กเดือยไม่พอ', smax: 'ระยะเรียงเหล็กห่างเกิน', sgap: 'เหล็กชิดกันเกินไป' };
  const bad = [...new Set(r.checks.filter(k => !k.ok).map(k => TH[k.code] || k.label))];
  if (bad.length) d.error = 'ไม่ผ่าน: ' + bad.join(' · ');
  if (!r.ok && auto && auto.ok) d.sug = `แนะนำ แนว x ${RcWsd.barName(auto.p.dLong, crit.fy)} @${auto.p.sLong} · แนว y ${RcWsd.barName(auto.p.dShort, crit.fy)} @${auto.p.sShort}`;
  return d;
}
function simpFootRbFromAuto(a, rb) { return Object.assign({}, rb || {}, { on: true, dx: a.p.dLong, sx: a.p.sLong, dy: a.p.dShort, sy: a.p.sShort, dd: (rb && rb.dd) || 12, nd: rb && rb.nd !== undefined ? rb.nd : 4 }); }
/** แถวฐานแผ่: ชั้นรองใต้ฐาน (ทุกฐาน) + ติ๊กเลือกเหล็กเอง + แปลน/รูปตัด */
function simpFootPickRow(x, o) {
  const rb = x.rb || {}, on = !!rb.on, fy = +simp().crit.fy, opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  const n = RC_COLS.foots.length + 4, id = esc(x.id), lay = (k, t) => `${t} <select data-rbf="${k}">${[0.05, 0.1].map(v => opt(v, +rb[k] || 0.05, (v * 100) + ' ซม.')).join('')}</select>`;
  let h = `<tr class="rc-pick" data-rcp="foots:${id}"><td colspan="${n}"><div class="rc-pickw"><span class="rc-pickf">${lay('sand', 'ทรายรอง')} · ${lay('lean', 'คอนกรีตหยาบ')}${hb('fLayers')}</span> · <span class="rc-pickf">รัดรอบ <select data-rbf="rn">${FT_RING_N.map(k => opt(k, ftRing(simp().crit, rb).n, k ? k + ' วง' : 'ไม่มี')).join('')}</select><select data-rbf="rd">${FT_RING_D.map(d => opt(d, ftRing(simp().crit, rb).d, tieName(d))).join('')}</select>${hb('fRing')}</span> · <label class="ck"><input type="checkbox" data-rbf="on" ${on ? 'checked' : ''}> เลือกเหล็กเอง</label>`;
  if (on) {
    const sp = (k, v) => `<input class="price" data-rbf="${k}" inputmode="decimal" value="${esc(v ?? '')}" placeholder="ม." style="width:4.5em">`;
    h += ` <span class="rc-pickf">แนว x (ล่าง) <select data-rbf="dx">${FT_PICK_DIAS.map(d => opt(d, rb.dx, RcWsd.barName(d, fy))).join('')}</select> @ ${sp('sx', rb.sx)}
      · แนว y (บน) <select data-rbf="dy">${FT_PICK_DIAS.map(d => opt(d, rb.dy, RcWsd.barName(d, fy))).join('')}</select> @ ${sp('sy', rb.sy)}
      · เดือยตอม่อ <select data-rbf="nd">${FT_DOWEL_N.map(k => opt(k, rb.nd, k ? k + ' เส้น' : 'ไม่ตรวจ')).join('')}</select>-<select data-rbf="dd">${[12, 16, 20, 25].map(d => opt(d, rb.dd, RcWsd.barName(d, fy))).join('')}</select></span>${hb('fRebar')}`;
    if (o && o.auto && o.auto.p && o.auto.ok) h += ` <button class="btn small" data-rbuse="1" ${o.ok ? '' : 'style="border-color:var(--amber)"'}>ใช้เหล็กที่แนะนำ (แนว x ${esc(RcWsd.barName(o.auto.p.dLong, fy))} @${o.auto.p.sLong} · แนว y ${esc(RcWsd.barName(o.auto.p.dShort, fy))} @${o.auto.p.sShort})</button>`;
    if (o && o.r) h += `<div class="rc-figbox">${footFigs(x, o)}</div>`;
  }
  return h + '</div></td></tr>';
}
// ------------------------------------------------------------------ ฐานเข็ม + กำแพงกันดิน อย่างง่าย (Earth 29 พ.ย. 2569)
// ใช้ตัวคำนวณเดียวกับโหมดโมเดล (PileCap.pileCapDesign / StrapRet.retainDesign) + รูปขยาย 7e เดิม · เลือกเหล็กเองได้ทั้งสองชนิด
const SP_DIAS = [12, 16, 20, 25];
const rbHas = (rb, k) => rb && rb[k] !== undefined && rb[k] !== '' && rb[k] !== null;
function simpPileRing(rb) { const g = pcRing(simp().crit); return { n: rbHas(rb, 'rn') ? +rb.rn : g.n, d: rbHas(rb, 'rd') ? +rb.rd : g.d }; }
function simpPileRun(x) {
  const c = simp().crit, rb = x.rb || {};
  if (!(+x.P > 0)) return { need: 'ใส่แรง P' };
  if (!(+x.cap > 0)) return { need: 'ใส่กำลังเสาเข็มต่อต้น (ผลสำรวจดิน)' };
  const crit = simpCritOf(+c.fy), lockN = +x.n > 0;
  const p = { n: lockN ? +x.n : 1, cov: +c.ftCov, t: +x.t || 0.5, Df: +x.Df || 0, P: +x.P, Mx: +x.Mx || 0, My: +x.My || 0, gamma: +c.gamma, pier: 1, bx: +x.bx || 0.2, by: +x.by || 0.2,
    pile: +x.pile || 11, len: +x.len || 12, fcPile: +c.pileFc || 350, cap: +x.cap, Dnx: +x.Dn || 0, Dny: +x.Dn || 0 };
  const dias = [...new Set((c.ftDias || []).map(Number).concat([20, 25]))].sort((a, b) => a - b);
  const auto = PileCap.pileCapDesign(p, crit, { dias, lockN });
  const d = rb.on ? simpPilePick(auto, crit, rb) : auto;
  const r = d.r, ring = simpPileRing(rb), notes = [];
  if (!r) return { need: d.error || 'คำนวณไม่ได้', d, auto };
  if (Math.abs(d.p.t - p.t) > 0.005) notes.push(`ฐานหนา ${df2(d.p.t)} ม. (กรอก ${df2(p.t)} — บางเกิน ระบบเพิ่มให้)`);
  if (r.warn) notes.push(r.warn);
  const tw = r.n > 1 && r.Hmin < 0 ? `เข็มรับแรงดึง ${df2(-r.Hmin, 0)} กก./ต้น — ตรวจกำลังรับแรงดึงของเข็มและเหล็กเดือยเอง` : '';
  const { rebar, bandL } = pileRebar(r, d.p, ring);
  return { r, ok: d.ok, error: d.error || '', sug: [d.sug, ...notes].filter(Boolean).join(' · '), warn: tw, d, auto, crit, inp: { f: { P: p.P, Mx: p.Mx, My: p.My }, src: 'กรอกเอง' + (d.manual ? ' · เหล็กเลือกเอง' : '') },
    p: d.p, label: `ฐานรากเสาเข็ม ${r.n} ต้น`, rebar, bandL, ring, lay: { sand: +rb.sand || 0.05, lean: +rb.lean || 0.05 } };
}
/** เหล็กฐานเข็มที่เลือกเอง: rb {dL, sL, dS, sS, nb} · รูปทรง (จำนวนเข็ม ระยะ ความหนา) ตามผลออกแบบ · 1 ต้น = ตะแกรง dL@sL สองทาง + ปลอกรอบ dS@sS · 3 ต้น = แถบละ nb เส้น dL */
function simpPilePick(auto, crit, rb) {
  const q = Object.assign({}, auto.p), n = +q.n, d = { manual: true, p: q, ok: false, r: null };
  q.dL = +rb.dL || 16;
  if (n === 3) { q.nBar = +rb.nb || 0; if (!(q.nBar >= 2)) { d.error = 'ใส่จำนวนเหล็กต่อแถบ'; return d; } }
  else { q.sL = +rb.sL || 0; q.dS = +rb.dS || (n === 1 ? 12 : q.dL); q.sS = +rb.sS || 0; if (!(q.sL > 0 && q.sS > 0)) { d.error = n === 1 ? 'ใส่ระยะตะแกรงและปลอกรอบ' : 'ใส่ระยะเหล็กทั้งสองแนว'; return d; } }
  const r = PileCap.pileCapCheck(q, crit);
  Object.assign(d, { r, ok: r.ok });
  const bad = [...new Set(r.checks.filter(k => !k.ok).map(k => k.label))];
  if (bad.length) d.error = 'ไม่ผ่าน: ' + bad.join(' · ');
  if (!r.ok && auto && auto.ok) d.sug = 'แนะนำ ' + pileRbText({ r: auto.r, p: auto.p, bandL: pileRebar(auto.r, auto.p).bandL, ring: { n: 0 } }, crit.fy);
  return d;
}
function simpPileRbFromAuto(a) { const p = a.p || {}; return { dL: p.dL, sL: p.sL, dS: p.dS, sS: p.sS, nb: p.nBar || (a.r ? a.r.nL : 0) }; }
/** แถวฐานเข็ม: ชั้นรอง + รัดรอบ (ทุกฐาน) · ติ๊กเลือกเหล็กเอง + รูปขยาย */
function simpPilePickRow(x, o) {
  const rb = x.rb || {}, on = !!rb.on, fy = +simp().crit.fy, opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  const n = RC_COLS.piles.length + 4, id = esc(x.id), rg = simpPileRing(rb), nP = o && o.r ? o.r.n : +x.n || 0;
  const lay = (k, t) => `${t} <select data-rbf="${k}">${[0.05, 0.1].map(v => opt(v, +rb[k] || 0.05, (v * 100) + ' ซม.')).join('')}</select>`;
  const bar = (k, v) => `<select data-rbf="${k}">${SP_DIAS.map(d => opt(d, v, RcWsd.barName(d, fy))).join('')}</select>`, sp = (k, v) => `<input class="price" data-rbf="${k}" inputmode="decimal" value="${esc(v ?? '')}" placeholder="ม." style="width:4.5em">`;
  let h = `<tr class="rc-pick" data-rcp="piles:${id}"><td colspan="${n}"><div class="rc-pickw"><span class="rc-pickf">${lay('sand', 'ทรายรอง')} · ${lay('lean', 'คอนกรีตหยาบ')}${hb('fLayers')}</span>`;
  if (nP !== 1) h += ` · <span class="rc-pickf">รัดรอบ <select data-rbf="rn">${FT_RING_N.map(k => opt(k, rg.n, k ? k + ' วง' : 'ไม่มี')).join('')}</select><select data-rbf="rd">${FT_RING_D.map(d => opt(d, rg.d, tieName(d))).join('')}</select>${hb('pRing')}</span>`;
  h += ` · <label class="ck"><input type="checkbox" data-rbf="on" ${on ? 'checked' : ''}> เลือกเหล็กเอง</label>`;
  if (on) {
    h += nP === 3 ? ` <span class="rc-pickf">แถบละ <input class="price" data-rbf="nb" inputmode="numeric" value="${esc(rb.nb ?? '')}" style="width:3.5em"> เส้น ${bar('dL', rb.dL)} (3 แถบเหนือหัวเข็ม)</span>`
      : nP === 1 ? ` <span class="rc-pickf">ตะแกรงสองทาง ${bar('dL', rb.dL)} @ ${sp('sL', rb.sL)} · ปลอกรอบ ${bar('dS', rb.dS || 12)} @ ${sp('sS', rb.sS)}</span>`
        : ` <span class="rc-pickf">แนว x (ล่าง) ${bar('dL', rb.dL)} @ ${sp('sL', rb.sL)} · แนว y ${bar('dS', rb.dS)} @ ${sp('sS', rb.sS)}</span>`;
    h += hb('spPileRb');
    if (o && o.auto && o.auto.ok && o.auto.r) h += ` <button class="btn small" data-rbuse="1" ${o.ok ? '' : 'style="border-color:var(--amber)"'}>ใช้เหล็กที่แนะนำ (${esc(pileRbText({ r: o.auto.r, p: o.auto.p, bandL: pileRebar(o.auto.r, o.auto.p).bandL, ring: { n: 0 } }, fy))})</button>`;
    if (!o || !o.r) h += ' <span class="hint">จำนวนเข็มตามผลออกแบบ — ใส่ P และกำลังเข็มก่อน</span>';
    if (o && o.r) h += `<div class="rc-figbox">${pileFigs(simpRcElem('piles', x), o)}</div>`;
  }
  return h + '</div></td></tr>';
}
/** ค่ากรอกกำแพงกันดิน (ค่าตั้งต้นเดียวกับโหมดโมเดล dsgRetainInput) */
function simpRetainInput(x) {
  const c = simp().crit, v = (k, d) => x[k] !== undefined && x[k] !== '' && x[k] !== null ? +x[k] : d;
  return { Lw: v('Lw', 10), H: v('H', 3), Hs: v('Hs', 3), tw: v('tw', 0.25), tb: v('tb', 0.4), B1: v('B1', 0.8), B2: v('B2', 1.8), gam: v('gam', +c.gamma || 1800), q: v('q', 0), hw: v('hw', 0), phi: v('phi', 30), beta: v('beta', 0), mu: v('mu', 0.4), Df: v('Df', null),
    ws: v('ws', 2), wr: v('wr', 0), wz: v('wz', 0.15), gt: v('gt', 0.3), gg: v('gg', 0.3),
    rwt: ['L', 'pile'].includes(x.rwt) ? x.rwt : 'cant', t1: v('t1', null), pile: v('pile', 3), len: v('len', 6), cap: v('cap', 0), rows: 2, at: v('at', 1), edge: v('edge', 0.3), s2: v('s2', null),
    fence: v('fence', 0), dn: v('dn', 4), dd: v('dd', 12) };
}
/** กำแพงชีต yut ในหน้าอย่างง่าย (Earth 2 ธ.ค. 2569) — ตัวคำนวณเดียวกับโหมดโมเดล (dsgYutParams · StrapRet.retainL/PileDesign) */
function simpYutRun(x, inp) {
  const c = simp().crit, L = inp.rwt === 'L', rb = x.rb || {};
  if (L && !(+c.qa > 0)) return { need: 'ใส่ qa ในเกณฑ์ออกแบบ', inp, yut: inp.rwt };
  if (!L && !(+inp.cap > 0)) return { need: 'ใส่กำลังรับน้ำหนักปลอดภัยของเข็ม (กก./ต้น)', inp, yut: inp.rwt };
  const crit = simpCritOf(+c.fy), C = { fcp: simpFcp(), fs: crit.main.fs, fsv: crit.stir.fs, k: crit.main.k, j: crit.main.j, R: crit.main.R };
  const P0 = dsgYutParams(inp, c), dias = [...new Set((c.ftDias || []).map(Number).concat([20, 25]))].sort((a, b) => a - b);
  const auto = (L ? StrapRet.retainLDesign : StrapRet.retainPileDesign)(P0, C, { dias });
  const base = { crit, inp, yut: inp.rwt, auto, q: Object.assign({}, inp, { B1: 0 }), cov: +c.ftCov || 7.5 };
  let d = auto;
  if (rb.on) {
    const q = Object.assign({}, P0, { fix: true });
    Object.keys(auto.r.bars).forEach(k => { q['d' + k] = +rb['d' + k] || 12; q['s' + k] = +rb['s' + k] || 0; });
    const r = (L ? StrapRet.retainLCheck : StrapRet.retainPileCheck)(q, C), bad = [...new Set(r.checks.filter(k => !k.ok).map(k => k.label))];
    d = { r, p: q, ok: r.ok, manual: true };
    if (bad.length) d.error = 'ไม่ผ่าน: ' + bad.join(' · ');
    if (!r.ok && auto.ok) d.sug = 'แนะนำ ' + yutRbText(auto, crit.fy);
  }
  return Object.assign(base, { r: d.r, ok: d.ok, error: d.error || '', sug: d.sug || '', d, p: d.p });
}
const RW_BADTH = { asW: 'เหล็กผนังไม่พอ', asB: 'เหล็กฐานล่างไม่พอ', asT: 'เหล็กกันร้าวไม่พอ', asH: 'เหล็กบนส้นไม่พอ', sW: 'ระยะเหล็กผนัง', sB: 'ระยะเหล็กฐานล่าง', sT: 'ระยะเหล็กกันร้าว', sH: 'ระยะเหล็กบนส้น' };
function simpRetainRun(x) {
  const c = simp().crit, inp = simpRetainInput(x), rb = x.rb || {};
  if (inp.rwt !== 'cant') return simpYutRun(x, inp);
  if (!(+c.qa > 0)) return { need: 'ใส่ qa ในเกณฑ์ออกแบบ', inp };
  const crit = simpCritOf(+c.fy), C = { fcp: simpFcp(), fs: crit.main.fs, fsv: crit.stir.fs, k: crit.main.k, j: crit.main.j, R: crit.main.R };
  const P0 = Object.assign({}, inp, { qa: +c.qa }), dias = [...new Set((c.ftDias || []).map(Number).concat([20, 25]))].sort((a, b) => a - b);
  const auto = StrapRet.retainDesign(P0, C, { dias });
  let d = auto;
  if (rb.on) {
    const q = Object.assign({}, P0, { fix: true, dW: +rb.dW || 12, sW: +rb.sW || 0, dB: +rb.dB || 12, sB: +rb.sB || 0, dT: +rb.dT || 12, sT: +rb.sT || 0, dH: +rb.dH || 12, sH: +rb.sH || 0 });
    const r = StrapRet.retainCheck(q, C);
    d = { r, p: q, ok: r.ok, manual: true };
    const bad = [...new Set(r.checks.filter(k => !k.ok).map(k => RW_BADTH[k.code] || k.label))];
    if (bad.length) d.error = 'ไม่ผ่าน: ' + bad.join(' · ');
    if (!r.ok && auto.ok) d.sug = 'แนะนำ ' + simpRetainRbText(auto, crit.fy);
  }
  return { r: d.r, ok: d.ok, error: d.error || '', sug: d.sug || '', d, auto, p: d.p, crit, inp };
}
function simpRetainRbText(o, fy) {
  if (o.r && o.r.bars) return yutRbText(o, fy);
  const r = o.r, q = o.p, bn = d => RcWsd.barName(d, fy);
  return `ผนัง ${bn(q.dW)} @${r.sW} · ฐาน ${bn(q.dB)} @${r.sB}${r.sH ? ` · บนส้น ${bn(q.dH || q.dB)} @${r.sH}` : ''} · กันร้าว ${bn(q.dT)} @${r.sT}`;
}
function simpRetainRbFromAuto(a) { if (a.r && a.r.bars) { const r = {}; Object.entries(a.r.bars).forEach(([k, b]) => { r['d' + k] = b.d; r['s' + k] = b.s; }); return r; } const q = a.p || {}, r = a.r || {}; return { dW: q.dW, sW: r.sW, dB: q.dB, sB: r.sB, dT: q.dT, sT: r.sT, dH: q.dH || q.dB, sH: r.sH }; }
/** แถวกำแพง: ดิน/น้ำ · ระบายน้ำ (data-rc = ช่องกรอกของกำแพง) · เลือกเหล็กเอง */
function simpRetainRows(x, o) {
  const n = RC_COLS.retains.length + 4, id = esc(x.id), inp = simpRetainInput(x), rb = x.rb || {}, on = !!rb.on, fy = +simp().crit.fy, opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  const f = (k, ph) => `<input class="price${rcHas(x, k) ? ' ov' : ''}" data-rcf="${k}" inputmode="decimal" value="${esc(x[k] ?? '')}" placeholder="${ph}" style="width:4.5em">`;
  const dr = retainDrain(inp, inp), yt = inp.rwt !== 'cant';
  let h = `<tr class="rc-pick" data-rc="retains:${id}"><td colspan="${n}"><div class="rc-pickw"><span class="rc-pickf"><b>ชนิด</b> <select data-rcf="rwt">${opt('cant', inp.rwt, 'แบบยื่น (มีปลายเท้า)')}${opt('L', inp.rwt, 'ชิดเขต รูป L ไม่มีปลายเท้า')}${opt('pile', inp.rwt, 'บนเสาเข็ม 2 แถว')}</select>${yt ? ` · ผนังหนาบน t1 ${f('t1', inp.tw)} ม. <span class="hint">B1 ไม่ใช้ (= 0) · B2 = ความกว้างฐานทั้งหมด</span>` : ''}</span>${hb('rwYut')}</div></td></tr>`;
  if (inp.rwt === 'pile') h += `<tr class="rc-pick" data-rc="retains:${id}"><td colspan="${n}"><div class="rc-pickw"><span class="rc-pickf"><b>เสาเข็ม</b> <select data-rcf="pile">${PileCap.PILES.map(y => opt(y.id, inp.pile, y.name)).join('')}</select> ยาว ${f('len', 6)} ม. · รับ ${f('cap', 'กก./ต้น')} กก./ต้น · @ ตามยาว ${f('at', 1)} ม. · ขอบถึงศูนย์เข็ม ${f('edge', 0.3)} ม. · ระยะ 2 แถว ${f('s2', 'B2−2ขอบ')} ม. · เดือย ${f('dn', 4)}-DB ${f('dd', 12)} · รั้วบล็อกสูง ${f('fence', 0)} ม.</span></div></td></tr>`;
  h += `<tr class="rc-pick" data-rc="retains:${id}"><td colspan="${n}"><div class="rc-pickw"><span class="rc-pickf"><b>ดิน/น้ำ</b> γ ${f('gam', +simp().crit.gamma || 1800)} กก./ลบ.ม. · q ${f('q', 0)} กก./ตร.ม. · hw ${f('hw', 0)} ม. · φ ${f('phi', 30)}° · β ${f('beta', 0)}° · μ ${f('mu', 0.4)}</span>${hb('spRetain')}</div></td></tr>`;
  h += `<tr class="rc-pick" data-rc="retains:${id}"><td colspan="${n}"><div class="rc-pickw"><span class="rc-pickf"><b>ระบายน้ำ</b> รู PVC ⌀2" @ ${f('ws', 2)} ม. · แถว <select data-rcf="wr">${opt('', x.wr || '', `อัตโนมัติ (${dr.rows})`)}${opt(1, x.wr, '1 แถว')}${opt(2, x.wr, '2 แถวสลับ')}</select>
    · แถวล่างสูงเหนือดินหน้า ${f('wz', 0.15)} ม. · หินย่อย 3/4" หนา ${f('gt', 0.3)} ม. (0 = ไม่มี) · ใต้ผิวดินหลัง ${f('gg', 0.3)} ม.</span>${hb('rwDrain')}<span class="hint">${dr.n} รู${dr.rows === 2 ? ` (${dr.n1} + ${dr.n2} สลับ)` : ''}</span></div></td></tr>`;
  h += `<tr class="rc-pick" data-rcp="retains:${id}"><td colspan="${n}"><div class="rc-pickw"><label class="ck"><input type="checkbox" data-rbf="on" ${on ? 'checked' : ''}> เลือกเหล็กเอง</label>`;
  if (on) {
    const bar = (k, v) => `<select data-rbf="${k}">${SP_DIAS.map(d => opt(d, v, RcWsd.barName(d, fy))).join('')}</select>`, sp = (k, v) => `<input class="price" data-rbf="${k}" inputmode="decimal" value="${esc(v ?? '')}" placeholder="ม." style="width:4.5em">`;
    if (yt && o && o.auto && o.auto.r) h += ` <span class="rc-pickf">${Object.keys(o.auto.r.bars).map(k => `${YUT_NM[k]} ${bar('d' + k, rb['d' + k])} @ ${sp('s' + k, rb['s' + k])}`).join(' · ')}</span>${hb('spRetainRb')}`;
    else if (!yt) h += ` <span class="rc-pickf">ผนัง (ฝั่งดิน) ${bar('dW', rb.dW)} @ ${sp('sW', rb.sW)} · ฐานล่าง ${bar('dB', rb.dB)} @ ${sp('sB', rb.sB)} · บนส้น ${bar('dH', rb.dH)} @ ${sp('sH', rb.sH)} · กันร้าว ${bar('dT', rb.dT)} @ ${sp('sT', rb.sT)}</span>${hb('spRetainRb')}`;
    if (o && o.auto && o.auto.ok) h += ` <button class="btn small" data-rbuse="1" ${o.ok ? '' : 'style="border-color:var(--amber)"'}>ใช้เหล็กที่แนะนำ (${esc(simpRetainRbText(o.auto, fy))})</button>`;
    if (o && o.r) h += `<div class="rc-figbox">${retainFigs(simpRcElem('retains', x), o)}</div>`;
  }
  return h + '</div></td></tr>';
}
/** รูปบอกค่ากรอก (เหมือนหลังคา): แสดงใต้แถวที่เลือก (ไม่ได้เลือก = แถวแรก) · วาดจากค่าที่กรอก แม้ยังคำนวณไม่ได้ */
function simpInpFigRow(kind, x, o, i, list) {
  if (typeof SimpFig === 'undefined') return '';
  const selHere = SIMP.sel === `rc:${kind}:${x.id}`, anySel = list.some(y => SIMP.sel === `rc:${kind}:${y.id}`);
  if (!selHere && (anySel || i > 0)) return '';
  const n = RC_COLS[kind].length + 4;
  let fig = '';
  if (kind === 'retains' && simpRetainInput(x).rwt !== 'cant') { const inp = simpRetainInput(x), c = simp().crit, P = dsgYutParams(inp, c), dr = retainDrain(inp, inp), pl = inp.rwt === 'pile' ? PileCap.pileOf(inp.pile) : null;
    fig = typeof RcFig !== 'undefined' && RcFig.retainYutSec ? RcFig.retainYutSec({ yut: inp.rwt, H: +inp.H, Hs: +inp.Hs, tw: P.tw, t1: P.t1, tb: +inp.tb, B: +inp.B2, hw: +inp.hw, zf: dr.zf, cov: +c.ftCov || 7.5, rb: {}, fy: +c.fy, mark: x.mark || x.id, q: P.q, dr, sand: 0.05, lean: 0.05,
      pile: pl ? { w: pl.w, name: pl.name, len: +inp.len, edge: P.edge, s2: P.s2, at: P.at, dowel: null } : null }) : ''; }
  else if (kind === 'retains') { const inp = simpRetainInput(x); fig = SimpFig.retain(Object.assign({}, inp, { Df: inp.Df === null ? '' : inp.Df }), retainDrain(inp, inp)); }
  else fig = SimpFig.pile(simpPileGeom(x, o));
  return `<tr class="rc-pick"><td colspan="${n}"><div class="rc-figbox" style="max-width:560px">${fig}</div><span class="hint">รูปบอกค่าที่กรอก · ${esc(x.mark || x.id)}</span></td></tr>`;
}
/** รูปทรงฐานเข็มสำหรับรูปบอกค่า: มีผลออกแบบใช้ค่าจริง · ยังไม่มีผล = ประมาณจากระยะเข็ม (ขอบ 1.3D + หุ้ม) */
function simpPileGeom(x, o) {
  const pl = PileCap.pileOf(+x.pile || 11), w = pl.w, base = { w, bored: pl.kind === 'bored', bx: +x.bx || 0.2, by: +x.by || 0.2, t: +x.t || 0.5, Df: +x.Df || 0, len: +x.len || 12, auto: !(+x.n > 0) };
  if (o && o.r) {
    const r = o.r, n = r.n;
    return Object.assign(base, { n, Dnx: r.Dnx, Dny: r.Dny, pts: PileCap.layout(n, r.Dnx, r.Dny), poly: RcFig.pcPoly({ n, side: r.side, height: r.height, clip: r.clip, Bx: r.Bx, By: r.By }),
      Bx: r.Bx, By: r.By, side: r.side, height: r.height, t: o.p.t });
  }
  const n = +x.n || 4, Dn = +x.Dn || 3 * w, pts = PileCap.layout(n, Dn, Dn), e = 1.3 * w + (+simp().crit.ftCov || 7.5) / 100;
  if (n === 3) { const side = Dn + 2 * e * Math.sqrt(3), height = side * Math.sqrt(3) / 2;
    return Object.assign(base, { n, Dnx: Dn, Dny: Dn, pts, poly: RcFig.pcPoly({ n, side, height, clip: 0 }), side, height, est: true }); }
  const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), Bx = Math.max(...xs) - Math.min(...xs) + 2 * e, By = Math.max(...ys) - Math.min(...ys) + 2 * e;
  return Object.assign(base, { n, Dnx: Dn, Dny: Dn, pts, Bx, By, est: true });
}
/** เหล็กคานที่เลือกเอง (ก้อน 7b): rb {on, top, bot, et, eb, side: [n, d], st: [d, s ปลาย, s กลาง], dbl: '' | 'all' | 'end', de (ม. จากศูนย์ที่รองรับ)} */
const BEAM_PICK_DIAS = [12, 16, 20, 25, 28], BEAM_SIDE_DIAS = [9, 10, 12, 16], BEAM_PICK_N = [0, 1, 2, 3, 4, 5, 6, 7, 8];
function simpBeamRb(u) {
  const rb = { top: [+u.top[0], +u.top[1]], bot: [+u.bot[0], +u.bot[1]], stirrup: [+u.st[0], +u.st[1] || 0, +u.st[2] || +u.st[1] || 0] };
  if (u.et && +u.et[0]) rb.extra_top = [+u.et[0], +u.et[1]];
  if (u.eb && +u.eb[0]) rb.extra_bot = [+u.eb[0], +u.eb[1]];
  if (u.side && +u.side[0]) rb.side = [+u.side[0], +u.side[1]];
  if (u.dbl === 'all') rb.double_stirrup = true; else if (u.dbl === 'end') rb.double_end = +u.de || 0;
  return rb;
}
function simpBeamPickOf(rb) {
  const two = a => a ? [+a[0], +a[1]] : [0, 16];
  return { on: true, top: two(rb.top), bot: two(rb.bot), et: two(rb.extra_top), eb: two(rb.extra_bot), side: rb.side ? two(rb.side) : [0, 12],
    st: [+rb.stirrup[0], +rb.stirrup[1], +(rb.stirrup[2] || rb.stirrup[1])], dbl: rb.double_stirrup ? 'all' : rb.double_end ? 'end' : '', de: rb.double_end || '' };
}
function simpBeamPick(f, g, crit, u, auto) {
  const rb = simpBeamRb(u), fy = crit.fy;
  if (!(rb.top[0] >= 2 && rb.bot[0] >= 2)) return { ok: false, manual: true, rebar: rb, error: 'เหล็กบนและล่างอย่างน้อย 2 เส้น', stir: { d: rb.stirrup[0], sets: 1, s: rb.stirrup[1] } };
  if (!(rb.stirrup[1] > 0)) return { ok: false, manual: true, rebar: rb, error: 'ใส่ระยะปลอก', stir: { d: rb.stirrup[0], sets: 1, s: 0 } };
  const r = RcWsd.beamCheckRebar(f, g, crit, rb);
  const d = { ok: r.ok, manual: true, rebar: rb, mid: r.mid, sup: r.sup, vmid: r.vmid, ratio: r.ratio, stir: { d: rb.stirrup[0], sets: rb.double_stirrup || rb.double_end ? 2 : 1, s: rb.stirrup[1] } };
  if (r.error) { d.error = r.error; d.ok = false; }
  else {
    const bad = [];
    const add = (o, where, codes) => o && o.checks.forEach(k => { if (!k.ok && (!codes || codes.includes(k.code)) && !bad.includes(where + k.label)) bad.push(where + k.label); });
    add(r.sup, 'ที่ฐานรองรับ: '); add(r.mid, 'กลางช่วง: '); add(r.vmid, 'ปลอกช่วงกลาง: ', ['vmax', 'avmin', 's']);
    if (bad.length) d.error = 'ไม่ผ่าน: ' + bad.join(' · ');
  }
  if (!d.ok && auto && auto.ok && auto.rebar) d.sug = 'แนะนำ ' + rbText(auto.rebar, fy);
  return d;
}
function simpColRbText(d, fy) { return `${d.nX + d.nY - 4}-${RcWsd.barName(d.dMain, fy)} · ปลอก ${colTieText(d)}`; }
function simpRbFromAuto(a) { return { on: true, d: a.dMain, nx: a.nX / 2, ny: a.nY / 2, dt: a.dTie, s: a.sTie, nt: a.nTie || 1 }; }
/** ชิ้นเทียม (รูปแบบเดียวกับชิ้นจากโมเดล) สำหรับรายการคำนวณเดิม */
function simpRcElem(kind, x) {
  const e = { id: x.id, mark: x.mark || x.id, level: '' };
  if (kind === 'beams') Object.assign(e, { b: +x.b, h: +x.h, L: +x.L });
  if (kind === 'slabs') Object.assign(e, { t: +x.t, S: Math.min(+x.S, +x.L || +x.S), L: Math.max(+x.S, +x.L || +x.S), shortX: true, fcp: simpFcp() });
  if (kind === 'cols') Object.assign(e, { L: +x.L, Bx: +x.Bx * 100, By: +x.By * 100, fcp: simpFcp() });
  if (kind === 'foots') Object.assign(e, { t: +x.t, Bx: +x.Bx, By: +x.By, Df: +x.Df, bx: +x.bx, by: +x.by });
  if (kind === 'stairs') Object.assign(e, { manual: true, L: +x.L, t: +x.t, b: +x.b, h: +x.h });
  if (kind === 'piles') Object.assign(e, { t: +x.t, Df: +x.Df, bx: +x.bx, by: +x.by });
  return e;
}
function simpRcReport(kind, x, o) {
  const e = simpRcElem(kind, x);
  if (!o || !(o.r || kind === 'beams' && o.rebar && o.sup)) return '';
  return kind === 'beams' ? beamReport(e, o) : kind === 'slabs' ? slabReport(e, o) : kind === 'cols' ? colReport(e, o) : kind === 'foots' ? footReport(e, o) : kind === 'piles' ? pileReport(e, o) : kind === 'retains' ? retainReport(e, o) : stairReport(e, o);
}
function simpRcText(kind, o) {
  const c = simp().crit;
  if (!o) return '';
  if (o.need) return `<span class="hint">${esc(o.need)}</span>`;
  let t = '';
  if (kind === 'beams') t = o.rebar ? esc(rbText(o.rebar, +c.fy)) + (o.manual ? ' <span class="hint">เลือกเอง</span>' : '') : '';
  else if (kind === 'slabs') t = esc(slabRbText(o, +c.slabFy)) + (o.d && o.d.manual ? ' <span class="hint">เลือกเอง</span>' : '');
  else if (kind === 'cols') t = o.r ? esc(simpColRbText(o.d, +c.fy)) + (o.d.manual ? ' <span class="hint">เลือกเอง</span>' : '') : '';
  else if (kind === 'foots') t = o.r ? `แนว x ${o.r.nL}-${RcWsd.barName(o.d.p.dLong, +c.fy)} @${dsgSp(o.d.p.sLong)} · แนว y ${o.r.nS}-${RcWsd.barName(o.d.p.dShort, +c.fy)} @${dsgSp(o.d.p.sShort)}` + (o.d.manual ? ' <span class="hint">เลือกเอง</span>' : '') : '';
  else if (kind === 'piles') t = o.r ? `${o.r.n} ต้น · ` + esc(pileRbText(o, +c.fy)) + (o.d.manual ? ' <span class="hint">เลือกเอง</span>' : '') : '';
  else if (kind === 'retains') t = o.r ? esc(simpRetainRbText(o, +c.fy)) + (o.d.manual ? ' <span class="hint">เลือกเอง</span>' : '') : '';
  else if (kind === 'stairs') t = o.r ? `เหล็กหลัก ${RcWsd.barName(o.d.dm, +c.slabFy)} @${o.d.sA} · กันร้าว ${RcWsd.barName(o.d.dt, +c.slabFy)} @${o.d.sB} · เหล็กบนสองปลาย` + (o.d.manual ? ' <span class="hint">เลือกเอง</span>' : '') : '';
  return t + (o.error ? `<span class="warnline">${esc(o.error)}${o.sug ? ' · ' + esc(o.sug) : ''}</span>` : o.sug && (kind === 'piles' || kind === 'retains') ? `<span class="hint">${esc(o.sug)}</span>` : '') + (o.warn ? `<span class="warnline">${esc(o.warn)}</span>` : '');
}
const RC_COLS = {
  beams: [['b', 'b (ม.)'], ['h', 'h (ม.)'], ['L', 'L (ม.)'], ['type', 'ประเภท'], ['DL', 'DL (กก./ม.)'], ['LL', 'LL (กก./ม.)'], ['Mpos', 'M+ กก.-ม.'], ['Mneg', 'M− กก.-ม.'], ['V', 'V กก.'], ['T', 'T กก.-ม.']],
  slabs: [['t', 't (ม.)'], ['S', 'ช่วงสั้น (ม.)'], ['L', 'ช่วงยาว (ม.)'], ['type', 'ประเภท'], ['SDL', 'SDL (กก./ตร.ม.)'], ['LL', 'LL (กก./ตร.ม.)']],
  cols: [['Bx', 'Bx (ม.)'], ['By', 'By (ม.)'], ['L', 'สูง (ม.)'], ['case', 'กรณี'], ['P', 'P (กก.)'], ['Mx', 'Mx กก.-ม.'], ['My', 'My กก.-ม.']],
  foots: [['Bx', 'Bx (ม.)'], ['By', 'By (ม.)'], ['t', 't (ม.)'], ['Df', 'Df (ม.)'], ['bx', 'เสา bx'], ['by', 'เสา by'], ['P', 'P (กก.)'], ['Mx', 'Mx กก.-ม.'], ['My', 'My กก.-ม.']],
  piles: [['n', 'จำนวนเข็ม'], ['pile', 'ชนิดเข็ม'], ['len', 'ยาว (ม.)'], ['cap', 'รับ กก./ต้น'], ['Dn', 'Dn (ม.)'], ['t', 't (ม.)'], ['Df', 'Df (ม.)'], ['bx', 'ตอม่อ bx'], ['by', 'ตอม่อ by'], ['P', 'P (กก.)'], ['Mx', 'Mx กก.-ม.'], ['My', 'My กก.-ม.']],
  retains: [['Lw', 'ยาว (ม.)'], ['H', 'H (ม.)'], ['Hs', 'Hs (ม.)'], ['tw', 'tw (ม.)'], ['tb', 'tb (ม.)'], ['B1', 'B1 (ม.)'], ['B2', 'B2 (ม.)'], ['Df', 'Df ดินหน้า (ม.)']],
  stairs: [['L', 'L ราบ (ม.)'], ['t', 't ท้อง (ม.)'], ['b', 'ลูกนอน (ม.)'], ['h', 'ลูกตั้ง (ม.)'], ['SDL', 'SDL (กก./ตร.ม.)'], ['LL', 'LL (กก./ตร.ม.)']]
};
/** ⓘ หัวคอลัมน์ตาราง คสล. อย่างง่าย */
const RC_HELP = { 'beams:type': 'bType', 'slabs:type': 'sType', 'cols:case': 'cCase', 'cols:L': 'cSlender', 'piles:n': 'spPile', 'piles:cap': 'spPile', 'piles:Dn': 'spPile', 'retains:H': 'spRetain', 'retains:B2': 'spRetain', 'retains:Df': 'spRetain' };
function simpRcCard(kind) {
  const list = simp().rc[kind], opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  const cell = (x, k, o) => {
    if (k === 'type' && kind === 'beams') return `<select data-rcf="type">${[1, 2, 3, 4].map(t => opt(t, x.type, RcWsd.BEAM_TYPES_TH[t])).join('')}</select>`;
    if (k === 'type' && kind === 'slabs') return `<select data-rcf="type">${SLAB_TYPES.map(([v, t]) => opt(v, x.type, t)).join('')}</select>`;
    if (k === 'n' && kind === 'piles') return `<select data-rcf="n">${opt('', x.n || '', 'อัตโนมัติ')}${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(t => opt(t, x.n, t + ' ต้น')).join('')}</select>`;
    if (k === 'pile' && kind === 'piles') return `<select data-rcf="pile">${PileCap.PILES.map(q => opt(q.id, x.pile || 11, q.name)).join('')}</select>`;
    if (kind === 'piles' && k === 'Dn') return `<input class="price" data-rcf="Dn" inputmode="decimal" value="${esc(x.Dn ?? '')}" placeholder="${df2(3 * PileCap.pileOf(x.pile || 11).w)}" title="ว่าง = 3 เท่าขนาดเข็ม">`;
    if (kind === 'retains' && k === 'Df') return `<input class="price" data-rcf="Df" inputmode="decimal" value="${esc(x.Df ?? '')}" placeholder="หลังฐาน">`;
    if (k === 'case') return `<select data-rcf="case">${[2, 1, 3, 4, 5].map(t => opt(t, x.case, RcWsd.COL_CASE_TH[t])).join('')}</select>`;
    const ph = kind === 'beams' && ['Mpos', 'Mneg', 'V', 'T'].includes(k) ? df2(simpBeamForces(x).auto[k], 0).replace(/,/g, '') : '';
    return `<input class="price${ph && rcHas(x, k) ? ' ov' : ''}" data-rcf="${k}" inputmode="decimal" value="${esc(x[k] ?? '')}" placeholder="${ph || '-'}">`;
  };
  const rows = list.map((x, i) => {
    const o = (S.simpRc[kind] || {})[x.id], sel = SIMP.sel === `rc:${kind}:${x.id}`;
    return `<tr class="row ${sel ? 'sel' : ''}" data-rc="${kind}:${esc(x.id)}"><td class="c-name"><input class="simp-mark" data-rcf="mark" value="${esc(x.mark || '')}"></td>
      ${RC_COLS[kind].map(([k, t]) => `<td data-l="${t}">${cell(x, k, o)}</td>`).join('')}
      <td class="dsg-rb">${simpRcText(kind, o)}</td><td>${o && (o.r || o.rebar) ? (o.ok ? '<span class="pill ok">ผ่าน</span>' : '<span class="pill err">ไม่ผ่าน</span>') : ''}</td>
      <td><button class="btn small ghost" data-rcdel="${kind}:${esc(x.id)}" title="ลบ">✕</button></td></tr>${kind === 'cols' ? simpColRRow(x, o) + simpColPickRow(x, o) : kind === 'beams' ? simpBeamPickRow(x, o) : kind === 'foots' ? simpFootPickRow(x, o) : kind === 'piles' ? simpPilePickRow(x, o) + simpInpFigRow(kind, x, o, i, list) : kind === 'retains' ? simpRetainRows(x, o) + simpInpFigRow(kind, x, o, i, list) : simpSlabPickRow(kind, x, o)}`;
  }).join('');
  const hint = kind === 'beams' ? 'DL/LL = น้ำหนักแผ่บนคาน ไม่รวมน้ำหนักคาน (ระบบบวก 2,400·b·h ให้) · M/V คิดจาก w ตามประเภท: ช่วงเดียว wL²/8 · ต่อเนื่อง ACI แบบประมาณ (ปลายเดียว M+ wL²/11 M− wL²/9 · สองปลาย M+ wL²/16 M− wL²/11) · ยื่น wL²/2 — กรอก M/V/T เองแทนได้ (ค่าจาง = ที่ระบบคิด)'
    : kind === 'slabs' ? 'ทางเดียว/ยื่น ใช้ช่วงสั้นเป็นช่วงพื้น · น้ำหนักพื้นคิดจาก t ให้เอง' : kind === 'cols' ? "แรงใช้งาน (ไม่คูณตัวคูณ) · กรณี 3–4 (เซได้) ใส่ r′ บน/ล่าง หรือกด ช่วยคิด จากคาน/เสาที่ต่อปลายเสา"
      : kind === 'foots' ? 'qa และ γ ดินถมในเกณฑ์ออกแบบ · ไม่ผ่านเพราะฐานเล็ก/บาง ระบบแนะนำขนาด'
      : kind === 'piles' ? 'แรงใช้งาน P/Mx/My ที่โคนตอม่อ · กำลังเข็มต่อต้นตามผลสำรวจดิน (ระบบตรวจไม่ให้เกินกำลังคอนกรีต) · จำนวนเข็มอัตโนมัติ = จำนวนน้อยสุดที่รับได้ · Dn ว่าง = 3 เท่าขนาดเข็ม · ขนาดฐานคิดจากระยะเข็ม · ฐานบางระบบเพิ่มความหนาให้'
      : kind === 'retains' ? 'เลือกชนิดใต้แถว: แบบยื่น / ชิดเขตรูป L / บนเสาเข็ม 2 แถว (ชีต yut · ผนังสอบได้) · ใช้ qa จากเกณฑ์ออกแบบ (บนเข็มใช้กำลังเข็ม) · H วัดจากท้องฐานถึงยอดผนัง · Hs = ความสูงดินหลังกำแพงจากท้องฐาน · B2 = ส้นรวมความหนาผนัง · Df = ดินหน้าเหนือท้องฐาน (ว่าง = หลังฐาน) · ดูรูปบอกค่าใต้แถวที่เลือก' : 'L = ช่วงราบระหว่างที่รองรับ · น้ำหนักบันได = γ·t·√(h²+b²)/b + ½·h·γ';
  return `<div class="card simp-rc"><h2>${RC_TH[kind]} <span class="hint">${list.length} ชิ้น</span> <button class="btn small" data-rcadd="${kind}">+ เพิ่ม</button></h2>
    ${list.length ? `<p class="hint">${hint}</p><div class="table-wrap"><table class="boq dsg-tab"><tr><th>ชื่อ</th>${RC_COLS[kind].map(([k, t]) => `<th>${t}${RC_HELP[kind + ':' + k] ? hb(RC_HELP[kind + ':' + k]) : ''}</th>`).join('')}<th>เหล็กเสริม</th><th></th><th></th></tr>${rows}</table></div>` : ''}</div>`;
}
/** แถวเลือกเหล็กเสาเอง: ติ๊ก "เลือกเหล็กเอง" → ขนาด · จำนวนต่อด้าน Bx/By · ปลอก ขนาด @ระยะ จำนวนวง + รูปหน้าตัด */
function simpColPickRow(x, o) {
  const rb = x.rb || {}, on = !!rb.on, opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`, fy = +simp().crit.fy;
  const n = RC_COLS.cols.length + 4, id = esc(x.id);
  let h = `<tr class="rc-pick" data-rcp="cols:${id}"><td colspan="${n}"><div class="rc-pickw"><label class="ck"><input type="checkbox" data-rbf="on" ${on ? 'checked' : ''}> เลือกเหล็กเอง</label>`;
  if (on) {
    h += ` <span class="rc-pickf">เหล็กยืน <select data-rbf="d">${COL_PICK_DIAS.map(d => opt(d, rb.d, RcWsd.barName(d, fy))).join('')}</select>
      ด้าน Bx <select data-rbf="nx">${COL_PICK_N.map(k => opt(k, rb.nx, k + ' เส้น')).join('')}</select>
      ด้าน By <select data-rbf="ny">${COL_PICK_N.map(k => opt(k, rb.ny, k + ' เส้น')).join('')}</select>
      · ปลอก <select data-rbf="dt">${RcWsd.TIE_DIAS.map(d => opt(d, rb.dt, tieName(d))).join('')}</select>
      @ <input class="price" data-rbf="s" inputmode="decimal" value="${esc(rb.s ?? '')}" placeholder="ม." style="width:4.5em">
      <select data-rbf="nt">${[1, 2, 3].map(k => opt(k, rb.nt || 1, k + ' วง')).join('')}</select></span>
      <span class="hint">จำนวนต่อด้านนับเหล็กมุมด้วย · วงที่ 2–3 = ปลอกปิดซ้อนรัดเหล็กกลางด้าน</span>${hb('cTie')}`;
    if (o && o.auto && o.auto.r) h += ` <button class="btn small" data-rbuse="1" ${o.ok ? '' : 'style="border-color:var(--amber)"'}>ใช้เหล็กที่แนะนำ (${esc(simpColRbText(o.auto, fy))})</button>`;
    if (o && o.r) h += `<div class="rc-figbox">${colFig(x, o)}</div>`;
  }
  return h + '</div></td></tr>';
}
/** แถวเลือกเหล็กคานเอง: บน ล่าง เสริมบน เสริมล่าง (ขนาดต่างจากเหล็กหลักได้) ข้าง ปลอกช่วงปลาย/กลาง ปลอกคู่ + รูปหน้าตัด 2 จุด + รูปตัดตามยาว */
function simpBeamPickRow(x, o) {
  const u = x.rb || {}, on = !!u.on, fy = +simp().crit.fy, opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  const n = RC_COLS.beams.length + 4, id = esc(x.id);
  const pair = (k, lab, dias, name) => `${lab} <select data-rbf="${k}:0">${BEAM_PICK_N.map(v => opt(v, (u[k] || [])[0], v)).join('')}</select>-<select data-rbf="${k}:1">${dias.map(v => opt(v, (u[k] || [])[1], name(v))).join('')}</select>`;
  const bn = v => RcWsd.barName(v, fy);
  let h = `<tr class="rc-pick" data-rcp="beams:${id}"><td colspan="${n}"><div class="rc-pickw"><label class="ck"><input type="checkbox" data-rbf="on" ${on ? 'checked' : ''}> เลือกเหล็กเอง</label>`;
  if (on) {
    const st = u.st || [6, 0.15, 0.15];
    h += ` <span class="rc-pickf">${pair('top', 'บน', BEAM_PICK_DIAS, bn)} · ${pair('bot', 'ล่าง', BEAM_PICK_DIAS, bn)} · ${pair('et', 'เสริมบน', BEAM_PICK_DIAS, bn)} · ${pair('eb', 'เสริมล่าง', BEAM_PICK_DIAS, bn)} · ${pair('side', 'ข้าง', BEAM_SIDE_DIAS, tieName)}<br>
      ปลอก <select data-rbf="st:0">${RcWsd.TIE_DIAS.map(v => opt(v, st[0], tieName(v))).join('')}</select>
      ช่วงปลาย @ <input class="price" data-rbf="st:1" inputmode="decimal" value="${esc(st[1] ?? '')}" placeholder="ม." style="width:4.5em">
      ช่วงกลาง @ <input class="price" data-rbf="st:2" inputmode="decimal" value="${esc(st[2] ?? '')}" placeholder="ม." style="width:4.5em">
      <select data-rbf="dbl">${opt('', u.dbl, 'ปลอกเดี่ยว')}${opt('all', u.dbl, 'ปลอกคู่ทั้งตัว')}${opt('end', u.dbl, 'ปลอกคู่ช่วงหัวเสา')}</select>
      ${u.dbl === 'end' ? `ยาว <input class="price" data-rbf="de" inputmode="decimal" value="${esc(u.de ?? '')}" placeholder="ม." style="width:4.5em"> จากศูนย์เสา` : ''}</span>
      <span class="hint">เสริมบนยาว L/3 จากศูนย์ที่รองรับแต่ละปลาย · เสริมล่าง 0.75L กลางช่วง · ปลอกช่วงปลาย ¼ ช่วงแต่ละข้าง ช่วงกลาง ½ ช่วง (ตรวจแรงเฉือนช่วงกลางที่ V/2) · เหล็กข้างไม่นับรับแรง</span>${hb('bRebar')}`;
    if (o && o.auto && o.auto.rebar) h += ` <button class="btn small" data-rbuse="1" ${o.ok ? '' : 'style="border-color:var(--amber)"'}>ใช้เหล็กที่แนะนำ (${esc(rbText(o.auto.rebar, fy))})</button>`;
    if (o && o.sup && typeof RcFig !== 'undefined') h += beamFigs(x, o);
  }
  return h + '</div></td></tr>';
}
function simpCritCard() {
  const c = simp().crit, opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`, fcp = simpFcp(), cr = simpCritOf(+c.fy);
  const inp = (k, ph = '') => `<input data-scc="${k}" inputmode="decimal" value="${esc(c[k] ?? '')}" placeholder="${ph}">`;
  return `<div class="card simp-crit"><h2>เกณฑ์ออกแบบ คสล. (WSD)</h2><div class="form-grid dsg-crit">
    <label><span class="hl">f'c ลูกบาศก์ (ksc) → ทรงกระบอก ${fcp}${hb('cFc')}</span>${inp('fcCube', '240')}</label>
    <label><span class="hl">หน่วยแรงอัดที่ยอมให้ fc${hb('cFc')}</span><select data-scc="mode">${opt(1, c.mode, '0.45 f\'c ไม่เกิน 65 ksc (ตามกฎหมาย)')}${opt(2, c.mode, '0.45 f\'c (มีการควบคุมคุณภาพ)')}</select></label>
    <label>เหล็กหลัก<select data-scc="fy">${opt(3000, c.fy, 'SD30')}${opt(4000, c.fy, 'SD40')}${opt(5000, c.fy, 'SD50')}</select></label>
    <label>เหล็กพื้น/บันได<select data-scc="slabFy">${opt(2400, c.slabFy, 'SR24')}${opt(3000, c.slabFy, 'SD30')}${opt(4000, c.slabFy, 'SD40')}</select></label>
    <label><span class="hl">ระยะหุ้มคาน / พื้น / เสา / ฐาน (ซม.)${hb('cCov')}</span><span class="simp-4">${inp('cov')}${inp('slabCov')}${inp('colCov')}${inp('ftCov')}</span></label>
    <label><span class="hl">แบบเหล็กพื้น (ค่าตั้งต้น)${hb('sStyle')}</span><select data-scc="slabStyle">${SLAB_STYLES.map(([v, t]) => opt(v, c.slabStyle, t)).join('')}</select></label>
    <label><span class="hl">ระยะจุดดัดคอม้า และเหล็กบนบันได (× ช่วง)${hb('sStyle')}</span>${inp('slabTopK', '0.25')}</label>
    <label><span class="hl">qa ดิน (กก./ตร.ม.)${hb('cSoil')}</span>${inp('qa', 'ตามผลเจาะสำรวจ')}</label>
    <label><span class="hl">γ ดินถม (กก./ลบ.ม.)${hb('cSoil')}</span>${inp('gamma')}</label>
    <label><span class="hl">เหล็กขั้นบันได: ตามขั้น @ระยะ · มุมจมูก${hb('stStep')}</span><span class="stl-secw"><select data-scc="stStepD">${ST_STEP_D.map(d => opt(d, stStep(c).d, d ? tieName(d) : 'ไม่มี')).join('')}</select>${inp('stStepS', '0.20')}<select data-scc="stNoseD">${ST_STEP_D.map(d => opt(d, stStep(c).nd, d ? tieName(d) : 'ไม่มี')).join('')}</select></span></label>
    <label><span class="hl">เหล็กรัดรอบฐานแผ่ (ค่าตั้งต้น)${hb('fRing')}</span><span class="stl-secw"><select data-scc="ftRingN">${FT_RING_N.map(k => opt(k, ftRing(c).n, k ? k + ' วง' : 'ไม่มี')).join('')}</select><select data-scc="ftRingD">${FT_RING_D.map(d => opt(d, ftRing(c).d, tieName(d))).join('')}</select></span></label>
    <div class="dsg-dias"><span>เหล็กหลักคาน</span>${[12, 16, 20, 25, 28].map(d => `<label class="ck"><input type="checkbox" data-sdia2="dias:${d}" ${(c.dias || []).map(Number).includes(d) ? 'checked' : ''}>DB${d}</label>`).join('')}</div>
    <div class="dsg-dias"><span>เหล็กยืนเสา</span>${COL_PICK_DIAS.map(d => `<label class="ck"><input type="checkbox" data-sdia2="colDias:${d}" ${(c.colDias || []).map(Number).includes(d) ? 'checked' : ''}>DB${d}</label>`).join('')}</div>
    <div class="dsg-dias"><span>เหล็กฐานราก</span>${[12, 16, 20, 25].map(d => `<label class="ck"><input type="checkbox" data-sdia2="ftDias:${d}" ${(c.ftDias || []).map(Number).includes(d) ? 'checked' : ''}>DB${d}</label>`).join('')}</div>
    <div class="dsg-dias"><span>เหล็กพื้น</span>${SLAB_DIAS(+c.slabFy).map(d => `<label class="ck"><input type="checkbox" data-sdia2="slabDias:${d}" ${(c.slabDias || []).map(Number).includes(d) ? 'checked' : ''}>${RcWsd.barName(d, +c.slabFy)}</label>`).join('')}</div>
  </div><p class="hint">fc ${df2(cr.fc)} ksc${cr.capped ? ' (จำกัด 65)' : ''} · fs ${df2(cr.main.fs, 0)} ksc · n ${df2(cr.n, 2)} · สูตรเดียวกับโหมดจากโมเดล (RC_Design_WSD)</p></div>`;
}
function simpRcRender() {
  S.simpRc = {};
  for (const k of Object.keys(RC_TH)) { S.simpRc[k] = {}; simp().rc[k].forEach(x => { S.simpRc[k][x.id] = simpRcRun(k, x); }); }
  return `<h3 class="simp-sec-h">ออกแบบ คสล. รายชิ้น</h3>` + simpCritCard() + Object.keys(RC_TH).map(simpRcCard).join('');
}
function simpRcBind(re) {
  const d = simp(), c = d.crit;
  $$('#dsg-body [data-scc]').forEach(el => el.onchange = () => {
    const k = el.dataset.scc, n = simpNum(el.value);
    if (k === 'qa') c.qa = n === '' ? '' : Math.abs(n);
    else if (k === 'slabStyle') c.slabStyle = el.value;
    else if (k === 'slabTopK') c.slabTopK = slabTopK(n);
    else if (['mode', 'fy', 'slabFy'].includes(k)) { c[k] = +el.value; if (k === 'slabFy') c.slabDias = SLAB_DIAS(+el.value).slice(0, 2); }
    else c[k] = n === '' ? (k === 'fcCube' ? 240 : DSG_DEF().crit[k]) : Math.abs(n);
    re();
  });
  $$('#dsg-body [data-sdia2]').forEach(el => el.onchange = () => { const [k, v] = el.dataset.sdia2.split(':'), s = new Set((c[k] || []).map(Number)); el.checked ? s.add(+v) : s.delete(+v); if (!s.size) { el.checked = true; return toast('ต้องเลือกอย่างน้อย 1 ขนาด'); } c[k] = [...s].sort((a, b) => a - b); re(); });
  $$('#dsg-body [data-rcadd]').forEach(b => b.onclick = () => { const k = b.dataset.rcadd, L = d.rc[k]; let n = L.length + 1; while (L.some(x => x.id === RC_PRE[k] + n)) n++; L.push(Object.assign({ id: RC_PRE[k] + n, mark: RC_PRE[k] + n }, RC_NEW[k])); SIMP.sel = `rc:${k}:${RC_PRE[k] + n}`; re(); });
  $$('#dsg-body [data-rcdel]').forEach(b => b.onclick = e => { e.stopPropagation(); const [k, id] = b.dataset.rcdel.split(':'); d.rc[k] = d.rc[k].filter(x => x.id !== id); if (SIMP.sel === `rc:${k}:${id}`) SIMP.sel = ''; re(); });
  $$('#dsg-body tr[data-rc]').forEach(tr => {
    const [k, id] = tr.dataset.rc.split(':'), x = d.rc[k].find(y => y.id === id);
    tr.querySelectorAll('[data-rcf]').forEach(el => el.onchange = () => {
      const f = el.dataset.rcf;
      if (f === 'mark') x.mark = el.value.trim() || x.id; else if (f === 'type' && k === 'slabs') x.type = el.value; else if (f === 'rwt') { if (el.value === 'cant') delete x.rwt; else x.rwt = el.value; }
      else { const n = simpNum(el.value); if (n === '') delete x[f]; else x[f] = ['Mx', 'My'].includes(f) ? n : Math.abs(n); }
      SIMP.sel = `rc:${k}:${id}`; re();
    });
    tr.addEventListener('click', e => { if (['INPUT', 'SELECT', 'OPTION', 'BUTTON', 'LABEL'].includes(e.target.tagName)) return; SIMP.sel = `rc:${k}:${id}`; renderDesign(); });
  });
  $$('#dsg-body tr[data-rrp]').forEach(tr => {   // r′ ปลายเสา กรณี 3–4
    const [k, id] = tr.dataset.rrp.split(':'), x = d.rc[k].find(y => y.id === id), done = () => { SIMP.sel = `rc:${k}:${id}`; re(); };
    tr.querySelectorAll('[data-rrf]').forEach(el => el.onchange = () => {
      const f = el.dataset.rrf;
      if (f === 'on') { x.rh = Object.assign({ T: [Object.assign({}, COL_RH_DEF.b)], B: [] }, x.rh || {}, { on: el.checked }); }
      else { const n = simpNum(el.value); if (n === '') delete x[f]; else x[f] = Math.abs(n); }
      done();
    });
    tr.querySelectorAll('[data-rri]').forEach(el => el.onchange = () => {
      const [e, i, f] = el.dataset.rri.split(':'), q = x.rh[e][+i];
      if (f === 't') q.t = el.value; else { const n = simpNum(el.value); q[f] = n === '' ? '' : Math.abs(n); }
      done();
    });
    tr.querySelectorAll('[data-rradd]').forEach(b => b.onclick = () => { const [e, t] = b.dataset.rradd.split(':'); (x.rh[e] = x.rh[e] || []).push(Object.assign({}, COL_RH_DEF[t])); done(); });
    tr.querySelectorAll('[data-rrdel]').forEach(b => b.onclick = () => { const [e, i] = b.dataset.rrdel.split(':'); x.rh[e].splice(+i, 1); done(); });
  });
  $$('#dsg-body tr[data-rcp]').forEach(tr => {
    const [k, id] = tr.dataset.rcp.split(':'), x = d.rc[k].find(y => y.id === id), o = (S.simpRc[k] || {})[id];
    tr.querySelectorAll('[data-rbf]').forEach(el => el.onchange = () => {
      const f = el.dataset.rbf;
      if (k === 'foots') {   // ก้อน 7c: ชั้นรองเปลี่ยนได้โดยไม่ติ๊ก
        if (f === 'on') x.rb = el.checked ? simpFootRbFromAuto(o && o.auto && o.auto.p ? o.auto : { p: { dLong: 12, sLong: 0.2, dShort: 12, sShort: 0.2 } }, x.rb) : Object.assign(x.rb || {}, { on: false });
        else if (f === 'sx' || f === 'sy') { const n = simpNum(el.value); x.rb[f] = n === '' ? '' : Math.abs(n); }
        else { x.rb = x.rb || {}; x.rb[f] = +el.value; }
        SIMP.sel = `rc:${k}:${id}`; re(); return;
      }
      if (k === 'piles' || k === 'retains') {   // หน้าอย่างง่าย ฐานเข็ม/กำแพง (29 พ.ย. 2569): ชั้นรอง/รัดรอบเปลี่ยนได้โดยไม่ติ๊ก
        const fa = k === 'piles' ? simpPileRbFromAuto : simpRetainRbFromAuto;
        if (f === 'on') x.rb = el.checked ? Object.assign({}, x.rb, o && o.auto && o.auto.r ? fa(o.auto) : {}, { on: true }) : Object.assign(x.rb || {}, { on: false });
        else if (/^s[A-Z]$/.test(f) || f === 'nb') { x.rb = x.rb || {}; const n = simpNum(el.value); x.rb[f] = n === '' ? '' : Math.abs(n); }
        else { x.rb = x.rb || {}; x.rb[f] = +el.value; }
        SIMP.sel = `rc:${k}:${id}`; re(); return;
      }
      if (k === 'slabs' || k === 'stairs') {   // ก้อน 7d: แบบเหล็กเปลี่ยนได้โดยไม่ติ๊ก
        if (f === 'style') x.style = el.value;
        else if (f === 'sd' || f === 'nd' || f === 'ss') { x.rb = x.rb || {}; const n = simpNum(el.value); x.rb[f] = n === '' ? '' : Math.abs(n); }
        else if (f === 'on') x.rb = el.checked ? Object.assign({}, x.rb, simpSlabRbFromAuto(o && o.auto && o.auto.r ? o.auto : { dm: 9, sA: 0.2, dt: 9, sB: 0.2 })) : Object.assign(x.rb || {}, { on: false });
        else if (f === 'sA' || f === 'sB') { const n = simpNum(el.value); x.rb[f] = n === '' ? '' : Math.abs(n); }
        else x.rb[f] = +el.value;
        SIMP.sel = `rc:${k}:${id}`; re(); return;
      }
      if (f === 'on') {
        if (!el.checked) { if (x.rb) x.rb.on = false; }
        else if (k === 'beams') x.rb = o && o.auto && o.auto.rebar ? simpBeamPickOf(o.auto.rebar) : simpBeamPickOf({ top: [2, 16], bot: [2, 16], stirrup: [6, 0.15, 0.15] });
        else x.rb = Object.assign(x.rb || {}, o && o.auto && o.auto.r ? simpRbFromAuto(o.auto) : { d: 16, nx: 2, ny: 2, dt: 6, s: 0.15, nt: 1 }, { on: true });
      } else if (f.includes(':')) {   // คาน: คู่ [จำนวน, ขนาด] หรือ ปลอก [ขนาด, s ปลาย, s กลาง]
        const [a, i] = f.split(':'), arr = (x.rb[a] = (x.rb[a] || []).slice());
        if (a === 'st' && +i > 0) { const n = simpNum(el.value); arr[+i] = n === '' ? '' : Math.abs(n); } else arr[+i] = +el.value;
      } else if (f === 's' || f === 'de') { const n = simpNum(el.value); x.rb[f] = n === '' ? '' : Math.abs(n); }
      else if (f === 'dbl') x.rb.dbl = el.value;
      else x.rb[f] = +el.value;
      SIMP.sel = `rc:${k}:${id}`; re();
    });
    const u = tr.querySelector('[data-rbuse]');
    if (u) u.onclick = () => { if (o && o.auto) x.rb = k === 'beams' ? simpBeamPickOf(o.auto.rebar) : k === 'foots' ? simpFootRbFromAuto(o.auto, x.rb) : k === 'piles' ? Object.assign({}, x.rb, simpPileRbFromAuto(o.auto)) : k === 'retains' ? Object.assign({}, x.rb, simpRetainRbFromAuto(o.auto)) : k === 'slabs' || k === 'stairs' ? Object.assign({}, x.rb, simpSlabRbFromAuto(o.auto)) : simpRbFromAuto(o.auto); SIMP.sel = `rc:${k}:${id}`; re(); };
  });
}

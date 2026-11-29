/* simple.js — แท็บออกแบบ โหมด "อย่างง่าย (ไม่ต้องมีโมเดล)" · M6 ก้อน 5 (Earth 29 พ.ย. 2569)
 * - ไม่ล็อกอิน / ล็อกอินแต่ไม่สร้างโครงการ = ร่าง กรอกดูผลได้ ไม่บันทึก
 * - ล็อกอิน (อนุมัติแล้ว) + สร้างโครงการออกแบบ = บันทึกขึ้นคลาวด์ตามบัญชี (UDAuth.store('designs') → users/{uid}/designs/{id}) อัตโนมัติ
 * - หลังคาเหล็กอย่างง่าย (lib/roofsimple.js): จั่ว / ปั้นหยา / เพิงแหงน · แป → จันทัน → ตะเฆ่สัน/ตะเฆ่ราง → อกไก่ / คานรับปลายบน → อะเส (ส่งน้ำหนักต่ออัตโนมัติ แก้ได้)
 * ใช้ตัวแปรร่วมจาก app.js / design.js: S, $, $$, esc, toast, df2, okTag, DSG_DEF, STL_GRADES, dsgDrawer, dsgDrawerBind, renderDesign
 */
'use strict';
const SIMP = { data: null, id: '', n: 0, auth: null, list: null, busy: '', msg: '', dirty: false, savedAt: 0, timer: 0, sel: '', delAsk: false, newName: '' };
const SR_KEYS = ['purlin', 'rafter', 'hip', 'valley', 'ridge', 'high', 'plate'];
const SR_TH = { purlin: 'แป', rafter: 'จันทัน', hip: 'ตะเฆ่สัน', valley: 'ตะเฆ่ราง', ridge: 'อกไก่', high: 'คานรับปลายบน (เพิง)', plate: 'อะเส' };
const SR_SHAPE = { gable: 'จั่ว', hip: 'ปั้นหยา', shed: 'เพิงแหงน' };
const SR_CASE_TH = { D: 'D น้ำหนักคงที่', Lr: 'Lr น้ำหนักจรหลังคา', Wd: 'Wd ลมกด', Wu: 'Wu ลมยก' };

function simpRoofDef(n) {
  return { id: 'R' + n, name: 'หลังคา ' + n, shape: 'gable', L4: 4, L3: 1, deg: 15, D: 1, s: 1, DL: 5, SDL: 0, Lr: 50, Wd: 0, Wu: 0,
    grade: 'Fe-24', n: 240, coef: 8, sameShape: false,
    m: { purlin: { sec: 'C100x50x20x2.3', rows: 1, rod: 'RB9' }, rafter: { sec: 'C125x50x20x2.3' }, hip: { sec: 'C150x50x20x2.3', on: true },
      valley: { sec: 'C150x50x20x2.3', on: false }, ridge: { sec: '2C125x50x20x2.3', L: 3, on: true }, high: { sec: '2C125x50x20x2.3', L: 3, on: true },
      plate: { sec: '2C125x50x20x2.3', L: 3, on: true } } };
}
function simpDef() { return { format: 'ud-dsg', version: 1, name: '', crit: DSG_DEF().crit, roofs: [simpRoofDef(1)], rc: { beams: [], slabs: [], cols: [], foots: [], stairs: [] }, createdAt: Date.now(), updatedAt: 0 }; }
function simp() {
  if (!SIMP.data) SIMP.data = simpDef();
  const d = SIMP.data; d.roofs = d.roofs || []; d.rc = Object.assign({ beams: [], slabs: [], cols: [], foots: [], stairs: [] }, d.rc || {}); d.crit = Object.assign(DSG_DEF().crit, d.crit || {});
  d.roofs.forEach(R => { const def = simpRoofDef(1); for (const k in def) if (R[k] === undefined) R[k] = def[k]; for (const k of SR_KEYS) R.m[k] = Object.assign({}, def.m[k], R.m[k] || {}); });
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
  const com = { mat: R.grade, n: +R.n || 240, DL: +R.DL || 0, SDL: +R.SDL || 0, Lr: +R.Lr || 0, Wd: +R.Wd || 0, Wu: +R.Wu || 0 };
  const out = { g, keys: simpKeys(R), res: {} }, M = R.m, sgOpt = { sameShape: !!R.sameShape };
  const qOf = (k, auto) => { const ov = M[k].q || {}, q = {}, src = {}; for (const c of RS.CASES) { const v = ov[c]; q[c] = v !== undefined && v !== '' ? +v : (auto ? auto[c] : 0); src[c] = v !== undefined && v !== '' ? 'กรอกเอง' : 'อัตโนมัติ'; } return { q, src }; };
  const run = (k, fn, p, extra) => { const o = fn(p); out.res[k] = Object.assign({ p, o, fn, sug: RS.suggest(fn, p, sgOpt) }, extra || {}); return o; };
  // แป
  const pp = Object.assign({}, com, { sec: M.purlin.sec, slope: +R.deg || 0, D: +R.D, s: +R.s, rows: +M.purlin.rows || 0, rod: M.purlin.rod || 'RB9', coef: +R.coef === 10 ? 10 : 8, slopeLen: g.slopeLen });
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
function dsgModeBar() {
  const sm = simpMode();
  return `<div class="card dsg-modebar"><div class="seg"><button class="btn small ${sm ? '' : 'on'}" data-dmode="model" ${S.model ? '' : 'disabled title="เปิดโมเดลก่อน"'}>จากโมเดล${S.model ? '' : ' (ยังไม่เปิดโมเดล)'}</button><button class="btn small ${sm ? 'on' : ''}" data-dmode="simple">อย่างง่าย (ไม่ต้องมีโมเดล)</button></div></div>`;
}
function bindModeBar() {
  $$('#dsg-body [data-dmode]').forEach(b => b.onclick = () => { S.dmode = b.dataset.dmode; renderDesign(); });
}
let SIMP_SECS = null;
const simpSecList = () => SIMP_SECS || (SIMP_SECS = Object.keys(SteelSec.FAMS).flatMap(f => SteelSec.family(f).map(x => x.name)));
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

const srIn = (R, k, ph = '', w = '') => `<input data-rf="${k}" inputmode="decimal" value="${esc(R[k] ?? '')}" placeholder="${esc(ph)}"${w}>`;
function simpRoofCard(R, A) {
  const opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`, g = A.g, M = R.m;
  const L4t = R.shape === 'shed' ? 'ช่วงราบด้านใน อะเส→คานบน (ม.)' : 'ครึ่งช่วงราบด้านใน อะเส→สัน (ม.)';
  const rows = A.keys.map(k => {
    const x = A.res[k], on = simpOn(R, k), sel = SIMP.sel === `sr:${R.id}:${k}`;
    const tog = k === 'purlin' || k === 'rafter' ? '' : `<input type="checkbox" data-rm="${k}" data-rk="on" ${on ? 'checked' : ''} title="ใช้ชิ้นนี้"> `;
    const sec = `<input class="simp-sec" list="simp-secs" data-rm="${k}" data-rk="sec" value="${esc(M[k].sec)}">`;
    const span = ['ridge', 'high', 'plate'].includes(k) ? `<input class="price" data-rm="${k}" data-rk="L" inputmode="decimal" value="${esc(M[k].L ?? '')}" title="ช่วงระหว่างจุดรองรับ (เสา/ค้ำ)">`
      : k === 'purlin' ? df2(R.D) : k === 'rafter' ? (x ? df2(x.o.l) + (x.o.a ? ` + ยื่น ${df2(x.o.a)}` : '') : '-') : x ? df2(x.o.l) + (x.o.a ? ` + ยื่น ${df2(x.o.a)}` : '') : '-';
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
    <div class="form-grid dsg-crit" data-roof="${esc(R.id)}">
      <label>รูปหลังคา<select data-rf="shape">${Object.entries(SR_SHAPE).map(([v, t]) => opt(v, R.shape, t)).join('')}</select></label>
      <label>${L4t}${srIn(R, 'L4')}</label>
      <label>ยื่นชายคา ราบ (ม.)${srIn(R, 'L3')}</label>
      <label>มุมหลังคา (องศา)${srIn(R, 'deg')}</label>
      <label>หรือ สูงจากอะเสถึง${R.shape === 'shed' ? 'คานบน' : 'สัน'} (ม.)<input data-rf="rise" inputmode="decimal" value="${df2(g.rise, 3)}"></label>
      <label>ระยะจันทัน D (ม.)${srIn(R, 'D')}</label>
      <label>ระยะแป s (ม.)${srIn(R, 's')}</label>
      <label>DL วัสดุมุง (กก./ตร.ม.)${srIn(R, 'DL', 'เมทัลชีท = หนา มม. × 7.85')}</label>
      <label>SDL อื่น ๆ เช่น ฉนวน ฝ้าแขวน (กก./ตร.ม.)${srIn(R, 'SDL')}</label>
      <label>Lr น้ำหนักจรหลังคา (กก./ตร.ม.)${srIn(R, 'Lr')}</label>
      <label>Wd ลมกด ตั้งฉากหลังคา (กก./ตร.ม.)${srIn(R, 'Wd', 'จาก มยผ.1311')}</label>
      <label>Wu ลมยก ตั้งฉากหลังคา (กก./ตร.ม. ใส่ค่าบวก)${srIn(R, 'Wu', 'จาก มยผ.1311')}</label>
      <label>เกรดเหล็ก<select data-rf="grade">${STL_GRADES.map(([v, t]) => opt(v, R.grade, t)).join('')}</select></label>
      <label>การโก่งตัวยอมให้ L/n<select data-rf="n">${[180, 240, 360].map(v => opt(v, R.n, 'L/' + v + (v === 240 ? ' (ตั้งต้น)' : ''))).join('')}</select></label>
      <label>โมเมนต์แป<select data-rf="coef">${opt(8, R.coef, 'wL²/8 ช่วงเดียว')}${opt(10, R.coef, 'wL²/10 แปต่อเนื่อง')}</select></label>
      <label>sag rod ต่อช่วงแป<select data-rm="purlin" data-rk="rows">${[0, 1, 2, 3, 4].map(v => opt(v, M.purlin.rows, v ? v + ' แถว' : 'ไม่มี')).join('')}</select></label>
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
  const [rid, mk] = (SIMP.sel || '').replace(/^sr:/, '').split(':'), R0 = d.roofs.find(R => R.id === rid), x0 = R0 && S.simpOut[rid].res[mk];
  box.innerHTML = dsgModeBar() + simpProjBar()
    + `<datalist id="simp-secs">${simpSecList().map(n => `<option value="${esc(n)}">`).join('')}</datalist>`
    + d.roofs.map(R => simpRoofCard(R, S.simpOut[R.id])).join('')
    + `<div class="card dsg-actions"><div class="btn-row"><button class="btn" id="simp-addroof">+ เพิ่มชุดหลังคา</button><button class="btn" id="simp-print">พิมพ์รายการคำนวณ</button></div>
      <p class="hint">แตะแถวเพื่อดูรายการคำนวณในแผงด้านขวา · พิมพ์: เลือกแถวไว้ = พิมพ์ชิ้นนั้น · ไม่เลือก = ข้อมูลและตารางสรุปทุกชุด + รายการคำนวณทุกชิ้น</p></div>`
    + (x0 ? dsgDrawer(simpMemReport(R0, mk, x0)) : '');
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
    else if (k === 'sameShape') R.sameShape = v === '1';
    else if (k === 'rise') { const r = simpNum(v); if (r !== '' && +R.L4 > 0) R.deg = Math.round(Math.atan(Math.abs(r) / +R.L4) * 180 / Math.PI * 1e4) / 1e4; }
    else { const n = simpNum(v); R[k] = n === '' ? simpRoofDef(1)[k] : Math.abs(n); }
    re();
  });
  $$('#dsg-body [data-rm]').forEach(el => el.onchange = () => {
    const R = roofOf(el), m = R.m[el.dataset.rm], k = el.dataset.rk;
    if (k === 'on') m.on = el.checked; else if (k === 'sec') m.sec = el.value.replace(/\s+/g, '') || m.sec; else if (k === 'rod') m.rod = el.value;
    else { const n = simpNum(el.value); if (n === '') delete m[k]; else m[k] = Math.abs(n); }
    re();
  });
  $$('#dsg-body [data-suse]').forEach(b => b.onclick = e => { e.stopPropagation(); const [rid, k] = b.dataset.suse.split(':'), R = d.roofs.find(x => x.id === rid); R.m[k].sec = b.dataset.sec; re(); });
  $$('#dsg-body tr[data-sr]').forEach(tr => tr.addEventListener('click', e => { if (['INPUT', 'SELECT', 'OPTION', 'BUTTON', 'LABEL'].includes(e.target.tagName)) return; SIMP.sel = 'sr:' + tr.dataset.sr; renderDesign(); }));
  $$('#dsg-body [data-rdel]').forEach(b => b.onclick = () => { if (d.roofs.length <= 1) return toast('ต้องมีอย่างน้อย 1 ชุดหลังคา'); d.roofs = d.roofs.filter(R => R.id !== b.dataset.rdel); SIMP.sel = ''; re(); });
  if (g('simp-addroof')) g('simp-addroof').onclick = () => { let n = d.roofs.length + 1; while (d.roofs.some(R => R.id === 'R' + n)) n++; d.roofs.push(simpRoofDef(n)); re(); };
  if (g('simp-print')) g('simp-print').onclick = simpPrint;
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
  const s4 = `<h4>4. ชุดผสม ASD กฎกระทรวง 2566 ข้อ 6 (${RS.COMBOS.length} ชุด)</h4><div class="table-wrap"><table class="boq dsg-tab"><tr><th>ชุด</th><th>P</th><th>Mx</th><th>My</th><th>Lb / Cb</th><th>สมการ</th><th>อัตราส่วน</th></tr>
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
  ${d.roofs.map(R => { const A = S.simpOut[R.id] || simpRoofRun(R), g = A.g; return `<h4>${esc(R.name)} — ${SR_SHAPE[R.shape]}</h4><table class="dsg-calc">
    ${row('รูปทรง', `ช่วงราบด้านใน ${df2(R.L4)} · ยื่น ${df2(R.L3)} · มุม ${df2(R.deg, 2)}° · สูงจากอะเส ${df2(g.rise, 3)}`, '', 'ม.')}
    ${row('ระยะ', `จันทัน D ${df2(R.D)} · แป s ${df2(R.s)}`, '', 'ม.')}
    ${row('น้ำหนัก', `DL ${df2(R.DL)} · SDL ${df2(R.SDL)} · Lr ${df2(R.Lr)} · ลมกด ${df2(R.Wd)} · ลมยก ${df2(R.Wu)}`, '', 'กก./ตร.ม.')}
    ${row('เกณฑ์', `${esc(SteelASD.material(R.grade).grade)} · การโก่ง L/${esc(R.n)} · แป wL²/${esc(R.coef)}`, '', '')}
    ${A.keys.filter(k => A.res[k]).map(k => { const x = A.res[k]; return row(SR_TH[k], esc(x.p.sec) + (x.sug && x.sug.name !== x.o.sec ? ` · เสนอ ${esc(x.sug.name)}` : ''), df2(x.o.ratio, 3), '', okTag(x.o.ok)); }).join('')}
  </table>`; }).join('')}
  <h4>สมมติฐาน / ต่างจากชีต RC_Design</h4><p class="d-note">${RS.NOTES.map(esc).join('<br>')}</p></div>`;
}
function simpPrint() {
  const d = simp(), sel = SIMP.sel || '';
  let html = '';
  if (sel) { const [rid, k] = sel.replace(/^sr:/, '').split(':'), R = d.roofs.find(x => x.id === rid), x = R && S.simpOut[rid] && S.simpOut[rid].res[k]; if (x) html = simpMemReport(R, k, x, true); }
  else html = simpCover() + d.roofs.map(R => { const A = S.simpOut[R.id]; return A.keys.filter(k => A.res[k]).map(k => simpMemReport(R, k, A.res[k], true)).join(''); }).join('');
  if (!html) return toast('ยังไม่มีรายการคำนวณ');
  $('#dsg-printout').innerHTML = html;
  document.body.classList.add('print-dsg');
  setTimeout(() => { window.print(); document.body.classList.remove('print-dsg'); }, 300);
}

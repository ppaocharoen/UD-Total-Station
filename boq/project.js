/* UD Total Station — เก็บงานเป็นโครงการ (แนวเดียวกับ UD Cost Hub: เก็บในเครื่องก่อน แล้วซิงก์ขึ้นบัญชีเบื้องหลัง)
 * โครงการ = { id, owner, name, createdAt, updatedAt, modelName, modelRev, modelN, boq } · ไฟล์โมเดลเก็บแยก (ใหญ่ เปลี่ยนไม่บ่อย)
 *   ในเครื่อง: IndexedDB `udts-projects` (proj, model) · ในบัญชี: users/{uid}/tsprojects และ users/{uid}/tsmodels (UDAuth.store)
 *   owner = uid เจ้าของ ('' = สร้างตอนไม่ได้ล็อกอิน อยู่ในเครื่องอย่างเดียวจนกดเก็บขึ้นบัญชี) — เครื่องที่ใช้ร่วมกันไม่เห็นโครงการของกันและกัน
 * สลับโครงการ = บันทึก แล้วโหลดหน้าใหม่ (ไม่มีข้อมูลโครงการเดิมค้าง) · ภาพหลักฐานราคาสืบอยู่ในคลังกลาง (Google Drive) ไม่อยู่ในโครงการ — เครื่องอื่นดึงจากคลัง (restoreImgs)
 */
'use strict';
const TSProj = (() => {
  const ACT = 'udts:active', SYN = 'udts:synced';
  let db = null, cur = null, last = '', timer = null, pend = null, auth = { ready: false }, rows = [], busy = false, again = false, syncT = null, delAsk = '', ren = '';
  let st = { t: '', err: false }, ready = false, booting = false;
  const uid = () => (auth.user && auth.user.uid) || '';
  const online = () => !!(uid() && auth.access && auth.access.status === 'approved' && window.UDAuth && UDAuth.store);
  const newId = () => 'ts' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const when = t => t ? new Date(t).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  const mine = p => !p.owner || p.owner === uid();
  const clone = o => JSON.parse(JSON.stringify(o));
  const errTxt = e => (e && e.code === 'permission-denied') ? 'บัญชีนี้ไม่มีสิทธิ์เขียนข้อมูล' : (e && e.message) || String(e);

  // ---------------------------------------------------------------- ที่เก็บในเครื่อง
  function open() {
    return db || (db = new Promise((ok, no) => {
      const r = indexedDB.open('udts-projects', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('proj', { keyPath: 'id' }); r.result.createObjectStore('model'); };
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    }));
  }
  /** ทำงานใน transaction เดียว — เขียนโครงการกับโมเดลพร้อมกัน ไม่มีครึ่งๆ กลางๆ */
  async function tx(mode, fn) {
    const d = await open();
    return new Promise((ok, no) => { const t = d.transaction(['proj', 'model'], mode); let r; t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error || new Error('บันทึกในเครื่องไม่ได้')); r = fn(t.objectStore('proj'), t.objectStore('model')); });
  }
  const all = () => tx('readonly', p => p.getAll()), get = id => tx('readonly', p => p.get(id)), getModel = id => tx('readonly', (p, m) => m.get(id));
  const put = (p, json) => tx('readwrite', (ps, ms) => { if (json !== undefined) ms.put(json, p.id); return ps.put(p); });
  const drop = id => tx('readwrite', (ps, ms) => { ms.delete(id); return ps.delete(id); });
  const synAll = () => { try { return JSON.parse(localStorage.getItem(SYN) || '{}') || {}; } catch (e) { return {}; } };
  function synSet(id, t) { const u = uid(), a = synAll(); a[u] = a[u] || {}; if (t === null) delete a[u][id]; else a[u][id] = t; localStorage.setItem(SYN, JSON.stringify(a)); }
  const actId = () => { try { const s = sessionStorage.getItem(ACT); return s !== null ? s : localStorage.getItem(ACT) || ''; } catch (e) { return ''; } };
  const setAct = id => { sessionStorage.setItem(ACT, id); localStorage.setItem(ACT, id); };   // แท็บละโครงการได้ เปิดแท็บใหม่ = โครงการล่าสุด

  // ---------------------------------------------------------------- บันทึก
  const snap = () => JSON.stringify(Object.assign({}, S.boq, { svimg: undefined, saved_at: '' }));
  function touch() {   // เรียกจาก autosave() · คืน true = งานนี้อยู่ในโครงการ
    if (!cur) return false;
    if (booting) return true;
    clearTimeout(timer); timer = setTimeout(() => flush(), 500);
    return true;
  }
  function flush() { clearTimeout(timer); timer = null; const run = () => save(); return (pend = (pend || Promise.resolve()).then(run, run)); }
  async function save(json) {
    if (!cur) return;
    const s = snap(); if (s === last && json === undefined) return;
    const p = cur;
    try {
      const old = await get(p.id);
      if (old && old.updatedAt !== p.updatedAt) {   // แท็บอื่นแก้โครงการเดียวกัน → ไม่ทับ แยกเป็นสำเนา
        if (json === undefined && p.modelRev) json = await getModel(p.id);
        p.id = newId(); p.name += ' (สำเนาจากแท็บนี้)'; p.modelN = 0; setAct(p.id); toast('โครงการนี้ถูกแก้จากที่อื่น เก็บงานในแท็บนี้เป็นสำเนาแล้ว');
      } else if (!old && p.savedOnce) { cur = null; setAct(''); toast('โครงการนี้ถูกลบไปแล้ว'); return reload(); }
      p.boq = JSON.parse(s); p.updatedAt = Math.max(Date.now(), (p.updatedAt || 0) + 1); p.savedOnce = true;
      await put(clone(p), json); last = s;
      st = { t: 'บันทึกในเครื่องแล้ว ' + when(p.updatedAt), err: false };
    } catch (e) { st = { t: 'บันทึกโครงการไม่สำเร็จ: ' + errTxt(e), err: true }; toast(st.t); throw e; }
    await reload(); later();
  }
  async function go(id) { try { await flush(); } catch (e) { return; } setAct(id || ''); location.reload(); }

  // ---------------------------------------------------------------- โมเดล (เรียกจาก loadModel)
  let askOk = '';
  const SWAP = name => [`เปลี่ยนโมเดลของโครงการ "${cur.name}"\nจาก ${cur.modelName}\nเป็น ${name}`, 'ตกลง = ใช้โมเดลนี้ในโครงการ (งาน BOQ เดิมอยู่ต่อ)\nยกเลิก = เปิดดูนอกโครงการ'];
  /** ถามก่อนเปลี่ยนโมเดลของโครงการ (กล่องของเว็บ) · true = ใช้ในโครงการ · false = เปิดดูนอกโครงการ */
  async function askModel(name) {
    if (!cur || !cur.modelName || cur.modelName === name) return true;
    const ok = await uiAsk(SWAP(name)[0] + '\n\nงาน BOQ เดิมของโครงการอยู่ต่อ', { ok: 'ใช้ในโครงการนี้', no: 'เปิดดูนอกโครงการ' });
    askOk = ok ? name : ''; return ok;
  }
  /** เปิดโมเดล: ในโครงการ → คืนงาน BOQ ของโครงการให้ใช้ต่อ · นอกโครงการ → null (ใช้ที่จำไว้ตามชื่อไฟล์แบบเดิม) */
  function onModel(json, name) {
    if (!cur) { setTimeout(render, 0); return null; }   // ปุ่ม "เก็บงานที่เปิดอยู่เป็นโครงการ" ขึ้นทันที
    if (booting) return cur.boq;
    if (cur.modelName && cur.modelName !== name && askOk !== name && !confirm(SWAP(name).join('\n\n'))) { leave(); return null; }   // เปิดจากปุ่ม ถามไว้แล้วใน askModel
    askOk = '';
    cur.modelName = name; cur.modelRev = Date.now();
    const run = () => save(json);
    setTimeout(() => { pend = (pend || Promise.resolve()).then(run, run); pend.catch(() => {}); }, 0);   // หลัง loadModel ตั้ง S.boq เสร็จ
    return JSON.parse(snap());
  }
  /** ออกจากโครงการโดยไม่โหลดหน้าใหม่ (เปิดไฟล์ตัวอย่าง / โมเดลอื่น) — บันทึกของเดิมก่อน */
  function leave() {
    if (!cur) return;
    const p = cur, s = snap(), dirty = s !== last; clearTimeout(timer); cur = null; last = ''; setAct('');
    if (dirty) { p.boq = JSON.parse(s); p.updatedAt = Math.max(Date.now(), p.updatedAt + 1); pend = (pend || Promise.resolve()).catch(() => {}).then(() => put(clone(p))); pend.then(reload).then(later).catch(e => toast('บันทึกโครงการไม่สำเร็จ: ' + errTxt(e))); }
    render();
  }

  // ---------------------------------------------------------------- สร้าง / นำเข้า / ส่งออก
  async function add(name, boq, model) {   // model = { name, json } หรือ null
    const t = Date.now(), p = { id: newId(), owner: online() ? uid() : '', name: String(name).trim().slice(0, 200), createdAt: t, updatedAt: t, modelName: model ? model.name : '', modelRev: model ? t : 0, modelN: 0, boq, savedOnce: true };
    await put(p, model ? model.json : undefined); return p;
  }
  async function create(withWork) {
    const inp = $('#tp-name'), name = (inp && inp.value.trim()) || (withWork && S.boq.project.name) || '';
    if (!name) { toast('ใส่ชื่อโครงการก่อน'); if (inp) inp.focus(); return; }
    let boq = newBoq(), model = null;
    if (withWork) { boq = JSON.parse(snap()); if (S.model) model = { name: S.modelName, json: S.modelJson }; }
    boq.project = Object.assign({}, boq.project, { name });
    try { const p = await add(name, boq, model); await go(p.id); } catch (e) { toast('สร้างโครงการไม่สำเร็จ: ' + errTxt(e)); }
  }
  async function exportFile(id) {
    if (cur && cur.id === id) await flush();
    const p = await get(id), json = p.modelRev ? await getModel(id) : null;
    download(p.name.replace(/[\\/:*?"<>|]+/g, '_') + '.ts-project.json', JSON.stringify({ format: 'ud-ts-project', version: 1, exportedAt: new Date().toISOString(), name: p.name, modelName: p.modelName, boq: p.boq, model: json ? JSON.parse(json) : null }));
  }
  async function importText(text) {
    const o = JSON.parse(text);
    if (o.format !== 'ud-ts-project' || !o.boq || o.boq.format !== 'ud-boq') throw new Error('ไม่ใช่ไฟล์โครงการ (.ts-project.json)');
    if (o.model && (!o.model.schema_version || !o.model.meta)) throw new Error('โมเดลในไฟล์ไม่ถูกต้อง');
    let name = o.name || 'โครงการนำเข้า'; if (rows.some(r => r.name === name)) name += ' (นำเข้า)';
    return add(name, o.boq, o.model ? { name: o.modelName || 'model.bm.json', json: JSON.stringify(o.model) } : null);
  }
  async function rename(id, name) {
    name = String(name || '').trim(); if (!name) return;
    if (cur && cur.id === id) { if (S.boq.project.name === cur.name) { S.boq.project.name = name; const el = $('#proj-form [data-k=name]'); if (el) el.value = name; } cur.name = name; last = ''; await flush(); head(); return; }
    const p = await get(id); if (!p) return;
    if (p.boq && p.boq.project && p.boq.project.name === p.name) p.boq.project.name = name;
    p.name = name; p.updatedAt = Math.max(Date.now(), p.updatedAt + 1); await put(p); await reload(); later();
  }
  async function remove(id) {
    const was = cur && cur.id === id; if (was) { clearTimeout(timer); cur = null; setAct(''); if (pend) await pend.catch(() => {}); }
    localStorage.removeItem(CARD + id); await drop(id); if (online()) await sync();
    if (was) location.reload(); else await reload();
  }
  async function claim(id) { if (cur && cur.id === id) { cur.owner = uid(); last = ''; await flush(); } else { const p = await get(id); p.owner = uid(); await put(p); } await sync(); }

  // ---------------------------------------------------------------- ซิงก์กับบัญชี
  function later() { if (!online()) return; clearTimeout(syncT); syncT = setTimeout(() => sync(), 3000); }
  async function sync() {
    if (!online()) return;
    if (busy) { again = true; return; }
    busy = true; clearTimeout(syncT); st = { t: 'กำลังซิงก์…', err: false }; render();
    const u = uid(), PS = UDAuth.store('tsprojects'), MS = UDAuth.store('tsmodels'); let reopen = false;
    try {
      const remote = {}; (await PS.list()).forEach(r => { remote[r.id] = r; });
      const local = {}; (await all()).filter(p => p.owner === u).forEach(p => { local[p.id] = p; });
      const t = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v.updatedAt || 0]));
      const same = () => uid() === u;
      const up = async p => {
        if (!same()) throw new Error('เปลี่ยนบัญชีระหว่างซิงก์');
        const sent = p.updatedAt, rp = remote[p.id] ? await PS.get(p.id) : null;
        if (p.modelRev && (!rp || rp.modelRev !== p.modelRev)) p.modelN = await MS.put(p.id, { name: p.modelName, updatedAt: p.modelRev, json: await getModel(p.id) }, rp ? rp.modelN : 0);
        else if (rp) p.modelN = rp.modelN;
        await PS.put(p.id, p, (remote[p.id] || {}).n); synSet(p.id, sent);
      };
      const down = async (id, asId) => {
        const p = await PS.get(id); if (!p || !p.boq) throw new Error('อ่านโครงการจากบัญชีไม่ได้');
        const have = asId ? null : local[id]; let json;
        if (p.modelRev && !(have && have.modelRev === p.modelRev)) { const m = await MS.get(id); if (!m || !m.json) throw new Error('อ่านโมเดลของโครงการจากบัญชีไม่ได้'); json = m.json; }
        p.id = asId || id; p.owner = u; if (asId) { p.name += ' (สำรองจากเครื่องอื่น)'; p.modelN = 0; p.updatedAt = Date.now(); }
        if (!same()) throw new Error('เปลี่ยนบัญชีระหว่างซิงก์');
        await put(p, json); if (!asId) { synSet(id, p.updatedAt); if (cur && cur.id === id) reopen = true; }
      };
      for (const { id, act } of ProjSync.plan(t(local), t(remote), synAll()[u] || {})) {
        if (act === 'same') synSet(id, local[id].updatedAt);
        else if (act === 'up') await up(local[id]);
        else if (act === 'down') await down(id);
        else if (act === 'delRemote') { const p = await PS.get(id); if (p && p.modelRev) await MS.del(id, p.modelN); await PS.del(id, remote[id].n); synSet(id, null); }
        else if (act === 'delLocal') { await drop(id); synSet(id, null); if (cur && cur.id === id) { cur = null; setAct(''); reopen = true; } }
        else if (act === 'keepLocal') { await down(id, newId()); await up(local[id]); again = true; }
        else if (act === 'keepRemote') {
          const c = clone(local[id]), json = c.modelRev ? await getModel(id) : undefined;
          c.id = newId(); c.name += ' (สำรองจากเครื่องนี้)'; c.modelN = 0; c.updatedAt = Date.now(); await put(c, json); await down(id); again = true;
        }
      }
      st = { t: 'ซิงก์กับบัญชีแล้ว ' + when(Date.now()), err: false };
    } catch (e) { st = { t: 'ซิงก์ไม่สำเร็จ: ' + errTxt(e) + ' (งานยังอยู่ในเครื่องนี้)', err: true }; again = false; }
    busy = false;
    if (reopen && !timer && (!cur || snap() === last)) { location.reload(); return; }   // โครงการที่เปิดอยู่มีฉบับใหม่กว่าจากเครื่องอื่น
    await reload(); if (again) { again = false; later(); }
  }

  // ---------------------------------------------------------------- หน้าจอ
  async function reload() { try { rows = (await all()).filter(mine).sort((a, b) => b.updatedAt - a.updatedAt); } catch (e) { st = { t: 'เบราว์เซอร์นี้เก็บโครงการไม่ได้: ' + errTxt(e), err: true }; } render(); }
  // การ์ดโครงการ: ภาพอาคารและยอดเงินล่าสุด — เก็บในเครื่องนี้เท่านั้น ไม่ขึ้นบัญชี ไม่อยู่ในไฟล์โครงการ
  const OKIMG = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
  const CARD = 'ud.tpcard:', card = id => { try { return JSON.parse(localStorage.getItem(CARD + id) || '{}') || {}; } catch (e) { return {}; } };
  const cardSet = (id, o) => { try { localStorage.setItem(CARD + id, JSON.stringify(Object.assign(card(id), o))); } catch (e) { /* พื้นที่เต็ม = ไม่มีภาพ */ } };
  function money(t) { if (cur && S.model && !t.noTot) { const c = card(cur.id); if (c.total !== t.show || c.miss !== t.nNo) cardSet(cur.id, { total: t.show, miss: t.nNo }); } }
  /** ภาพอาคารของโมเดลที่เปิดอยู่ (กรอบหัวแบบ) — เฉพาะข้อมูลภาพ jpeg ที่ถ่ายเอง */
  let last3d = null;
  function image() { const i = last3d && last3d.m === S.model ? last3d.img : cur ? card(cur.id).img : ''; return OKIMG.test(i || '') ? i : ''; }
  /** ถ่ายภาพย่อจากหน้า 3D ตอนเห็นอาคารครบ (ไม่มีไฮไลต์ ตัด หรือโหมดแสง) */
  function shot() {
    const v = S.viewer, all = $('[data-preset=all]');
    if (!S.model || !v || !v.el.offsetParent || v.day || v.scope || v.iso || v.state || v.hl.size || CLIP.c !== null || !all.classList.contains('on')) return;
    try {
      v.renderer.render(v.scene, v.camera); const c = v.renderer.domElement, o = document.createElement('canvas'); o.width = 480; o.height = 270;
      const k = Math.max(480 / c.width, 270 / c.height), w = 480 / k, h = 270 / k; o.getContext('2d').drawImage(c, (c.width - w) / 2, (c.height - h) / 2, w, h, 0, 0, 480, 270);
      last3d = { m: S.model, img: o.toDataURL('image/jpeg', 0.72) }; if (cur) { cardSet(cur.id, { img: last3d.img }); render(); } if (typeof tblkFill === 'function') tblkFill();
    } catch (e) { /* ไม่มีภาพ = ใช้ภาพแทน */ }
  }
  const pic = p => { const c = card(p.id); return `<span class="tp-pic no-print">${OKIMG.test(c.img || '') ? `<img src="${c.img}" alt="">` : `<span>${p.modelName ? 'เปิดหน้า 3D แล้วภาพอาคารจะขึ้นที่นี่' : 'ยังไม่มีโมเดล'}</span>`}</span>`; };
  const amt = p => { const c = card(p.id); return c.total === undefined ? '' : `<span class="tp-amt"><strong>${fmt(c.total)}</strong> บาท${c.miss ? ` <small>ยังไม่มีราคา ${+c.miss} รายการ</small>` : ''}</span>`; };
  function head() { if (cur) $('#meta-proj').textContent = cur.name; }
  function render() {
    const el = $('#tp-body'); if (!el || !ready) return;
    const typed = $('#tp-name') ? $('#tp-name').value : '', focus = document.activeElement && document.activeElement.id === 'tp-name', on = online();
    let h = `<p class="hint">หนึ่งโครงการเก็บโมเดล งาน BOQ ราคาสืบ วัสดุที่เลือก และแผนงานไว้ด้วยกัน บันทึกเอง ${on ? 'และซิงก์ขึ้นบัญชี เปิดได้จากทุกเครื่อง' : 'ในเครื่องนี้ · เข้าสู่ระบบ (ด้านล่าง) เพื่อเก็บขึ้นบัญชี'}</p>
      <div class="btn-row" style="align-items:center"><input id="tp-name" placeholder="ชื่อโครงการใหม่" autocomplete="off" style="flex:1;min-width:160px"><button class="btn primary" id="tp-new">สร้างโครงการ</button>${!cur && (S.model || Object.keys(S.boq.mats || {}).length) ? '<button class="btn" id="tp-keep">เก็บงานที่เปิดอยู่เป็นโครงการ</button>' : ''}<label class="btn">นำเข้าโครงการ<input type="file" id="tp-imp" accept=".json" hidden></label></div>`;
    h += rows.length ? `<div class="table-wrap"><table class="boq tp-list"><thead><tr><th style="text-align:left">โครงการ</th><th style="text-align:left">โมเดล</th><th>แก้ล่าสุด</th><th></th></tr></thead><tbody>` + rows.map(p => {
      const a = cur && cur.id === p.id, id = esc(p.id);
      const nm = ren === p.id ? `<input data-tp-rn="${id}" value="${esc(p.name)}" style="width:100%">` : `<b>${esc(p.name)}</b>${a ? ' <span class="pill ok">เปิดอยู่</span>' : ''}${p.owner ? '' : ' <span class="pill">เฉพาะเครื่องนี้</span>'}`;
      const bt = delAsk === p.id ? `<button class="btn small" data-tp-del2="${id}">ยืนยันลบถาวร</button><button class="btn small ghost" data-tp-no="1">ยกเลิก</button>`
        : ren === p.id ? `<button class="btn small primary" data-tp-rnok="${id}">ตกลง</button><button class="btn small ghost" data-tp-no="1">ยกเลิก</button>`
          : `${a ? '<button class="btn small" data-tp-close="1">ปิดโครงการ</button>' : `<button class="btn small primary" data-tp-open="${id}">เปิด</button>`}${!p.owner && on ? `<button class="btn small" data-tp-claim="${id}">เก็บขึ้นบัญชี</button>` : ''}<button class="btn small ghost" data-tp-ren="${id}">เปลี่ยนชื่อ</button><button class="btn small ghost" data-tp-exp="${id}">ส่งออก</button><button class="btn small ghost" data-tp-del="${id}">ลบ</button>`;
      return `<tr${a ? ' class="sub"' : ''}><td>${pic(p)}${nm}${amt(p)}</td><td>${esc(p.modelName || 'ยังไม่มีโมเดล')}</td><td style="white-space:nowrap">${esc(when(p.updatedAt))}</td><td class="tp-act">${bt}</td></tr>`;
    }).join('') + '</tbody></table></div>' : '<div class="hint">ยังไม่มีโครงการ</div>';
    h += `<div class="status" id="tp-st"${st.err ? ' style="color:var(--red)"' : ''}>${esc(st.t)}</div>`;
    if (on) h += '<div class="btn-row"><button class="btn small ghost" id="tp-sync">ซิงก์ตอนนี้</button></div>';
    el.innerHTML = h;
    const n = $('#tp-name'); n.value = typed; if (focus) n.focus();
    $('#tp-new').onclick = () => create(false); n.onkeydown = e => { if (e.key === 'Enter') create(false); };
    if ($('#tp-keep')) $('#tp-keep').onclick = () => create(true);
    if ($('#tp-sync')) $('#tp-sync').onclick = () => flush().then(sync).catch(() => {});
    $('#tp-imp').onchange = async e => { try { const f = await readFile(e.target), p = await importText(f.text); await go(p.id); } catch (er) { if (er) uiTell('นำเข้าไม่ได้\n' + er.message); } };
    const on1 = (k, fn) => el.querySelectorAll(`[data-tp-${k}]`).forEach(b => b.onclick = () => Promise.resolve(fn(b.getAttribute('data-tp-' + k))).catch(er => toast('ทำรายการไม่สำเร็จ: ' + errTxt(er))));
    on1('open', go); on1('close', () => go('')); on1('exp', exportFile); on1('claim', claim); on1('del2', id => { delAsk = ''; return remove(id); });
    on1('del', id => { delAsk = id; ren = ''; render(); }); on1('ren', id => { ren = id; delAsk = ''; render(); const i = el.querySelector('[data-tp-rn]'); i.focus(); i.select(); i.onkeydown = e => { if (e.key === 'Enter') el.querySelector('[data-tp-rnok]').click(); }; });
    on1('no', () => { ren = delAsk = ''; render(); }); on1('rnok', id => { const v = el.querySelector('[data-tp-rn]').value; ren = ''; return rename(id, v); });
  }
  async function boot() {
    try {
      const id = actId(), p = id ? await get(id) : null;
      if (p) {
        booting = true; cur = p;
        const json = p.modelRev ? await getModel(id) : null;
        if (json) loadModel(json, p.modelName);
        else { S.boq = Object.assign(newBoq(), p.boq); S.boq.plan = Object.assign(newPlan(), S.boq.plan || {}); normProject(); applySurvey(); renderAll(); }
        head(); last = snap(); booting = false;
      }
    } catch (e) { booting = false; cur = null; st = { t: 'เปิดโครงการไม่สำเร็จ: ' + errTxt(e), err: true }; }
    ready = true; await reload();
    if (document.documentElement.classList.contains('plain')) bootDone('ready');   // ใช้งานได้แล้ว ไม่ต้องรอราคา (แถบบนสุดบอกว่ากำลังโหลด)
    const hook = () => UDAuth.on(s => {
      const was = uid(); auth = s;
      if (cur && s.ready && cur.owner && cur.owner !== uid()) { go(''); return; }   // ออกจากระบบ / สลับบัญชี → ปิดโครงการของบัญชีเดิม
      reload(); if (uid() && uid() !== was) sync();
    });
    if (window.UDAuth) hook(); else window.addEventListener('udauth-loaded', hook);
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) flush().catch(() => {}); });
  return { touch, onModel, askModel, leave, flush, sync, importText, open: go, boot, active: () => cur, render, money, shot, image };
})();
window.TSProj = TSProj;
TSProj.boot();

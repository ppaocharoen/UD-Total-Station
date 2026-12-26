/* UD Total Station — แท็บวิเคราะห์ · กำหนดเอง · "อาคาร 3 มิติ": กรอกกริด ชั้น หน้าตัด น้ำหนัก แล้วสร้างเป็นโมเดล (lib/gridmodel.js)
   สร้างแล้วเปิดเหมือนโมเดลทั่วไป: ใส่น้ำหนัก ออกแบบ และเก็บเป็นโครงการได้ · ค่าที่กรอกจำไว้ในเครื่องนี้ (localStorage) */
'use strict';
const GM = { s: null };
function gmSpec() {
  if (GM.s) return GM.s; let c = null; try { c = JSON.parse(localStorage.getItem('ud.an3') || 'null'); } catch (e) { /* ไม่มี storage */ }
  return (GM.s = Object.assign(GridModel.defaults(), c && typeof c === 'object' ? c : {}));
}
const gmRf = () => (GM.s.rf = Object.assign(RoofBuild.defaults(), GM.s.rf));
/** ผนังที่สร้างจากหน้านี้เป็นผนังจริงเสมอ (ค่าหักช่องเปิดเป็น % ที่เคยจำไว้ไม่ใช้แล้ว) */
const gmMake = () => { const s = gmSpec(); return GridModel.build(Object.assign({}, s, { real: true, wallname: BL_KIND[s.wall] }), AL.data); };
function gmSave() { try { localStorage.setItem('ud.an3', JSON.stringify(GM.s)); } catch (e) { /* เต็มหรือไม่มี storage */ } }

/** ภาพแปลนกริดและรูปตั้ง */
function gmSvg(g) {
  const f = v => +v.toFixed(3), W = g.gx[g.gx.length - 1], D = g.gy[g.gy.length - 1], Z = g.levels, z0 = Z[0].z, H = Z[Z.length - 1].z - z0;
  const pic = (w, h, body, label, u) => `<figure><svg viewBox="${f(-3.2 * u)} ${f(-3 * u)} ${f(w + 5 * u)} ${f(h + 4.4 * u)}" role="img" aria-label="${label}">${body(u)}</svg><figcaption>${label}</figcaption></figure>`, un = (w, h) => Math.max(w, h * 1.3) / 24;
  const ln = (a, b, c, d, k) => `<line class="${k}" x1="${f(a)}" y1="${f(b)}" x2="${f(c)}" y2="${f(d)}"/>`, tx = (x, y, t, u, k = '') => `<text class="${k}" x="${f(x)}" y="${f(y)}" font-size="${f(u)}">${t}</text>`, dot = (x, y, u) => `<rect x="${f(x - u * .3)}" y="${f(y - u * .3)}" width="${f(u * .6)}" height="${f(u * .6)}"/>`, mid = L => L.slice(1).map((v, i) => [(v + L[i]) / 2, f(v - L[i])]);
  const plan = u => g.gx.map((x, i) => ln(x, 0, x, D, 'b') + tx(x, -1.7 * u, i + 1, u)).join('') + g.gy.map((y, i) => ln(0, D - y, W, D - y, 'b') + tx(-2.4 * u, D - y + .35 * u, GridModel.letter(i), u)).join('') + mid(g.gx).map(([x, v]) => tx(x, -.6 * u, v, u * .8, 'd')).join('') + mid(g.gy).map(([y, v]) => tx(-1.1 * u, D - y + .3 * u, v, u * .8, 'd')).join('') + g.gx.map(x => g.gy.map(y => dot(x, D - y, u)).join('')).join('');
  const el = u => { const y = z => H - (z - z0), beams = new Set(g.model.members.filter(m => m.type !== 'column').map(m => m.level)); return g.gx.map((x, i) => ln(x, 0, x, H, 'c') + tx(x, -1.2 * u, i + 1, u)).join('') + Z.map(l => (beams.has(l.name) ? ln(0, y(l.z), W, y(l.z), 'b') : '') + tx(-1.6 * u, y(l.z) + .3 * u, (l.z < 0 ? '−' : '+') + Math.abs(l.z).toFixed(2), u * .8, 'd')).join('') + g.gx.map(x => `<path d="M${f(x - .6 * u)} ${f(H + .8 * u)}h${f(1.2 * u)}L${f(x)} ${f(H)}z"/>`).join(''); };
  return `<div class="gm-pics">${pic(W, D, plan, 'แปลนกริด (ม.)', un(W, D))}${pic(W, H, el, 'รูปตั้งตามแนว X (ม.)', un(W, H))}</div>`;
}
function gmHtml() {
  if (!AL.data) alData(); const s = gmSpec(), g = gmMake(), v = k => esc(s[k] === undefined ? '' : s[k]), low = s.ground !== 'none', nH = GridModel.list(s.h).length, floors = nH > 1 || s.ground === 'slab', deck = s.roof === 'slab';
  const inp = (k, t, txt) => `<label>${t}<input data-gm="${k}" value="${v(k)}" ${txt ? '' : 'inputmode="decimal"'}></label>`, sel = (k, t, O) => `<label>${t}<select data-gm="${k}">${O.map(([a, b]) => `<option value="${a}" ${s[k] === a ? 'selected' : ''}>${b}</option>`).join('')}</select></label>`, box = (t, h) => `<fieldset><legend>${t}</legend>${h}</fieldset>`;
  return `<div class="card an-edit">${anTabsHtml()}
    <p class="hint">กรอกกริดและชั้น แล้วกดสร้าง จะได้โครงเสา คาน พื้น ทั้งหลัง และใส่น้ำหนัก แก้วัสดุ หรือส่งไปหน้าออกแบบต่อได้</p>
    <div class="form-grid" style="margin-top:10px">${inp('name', 'ชื่ออาคาร', 1)}${inp('x', 'ระยะกริดแนว X (ม.)', 1)}${inp('y', 'ระยะกริดแนว Y (ม.)', 1)}${inp('h', 'ความสูงแต่ละชั้น ล่างขึ้นบน (ม.)', 1)}</div>
    <p class="hint">คั่นแต่ละช่วงด้วยจุลภาค เช่น 4, 4, 3.5 ถ้าหลายช่วงเท่ากันพิมพ์ 3@4 (3 ช่วง ช่วงละ 4 ม.)</p>
    <div class="an-secs">
      ${box('ชั้นล่างและฐาน', sel('ground', 'ชั้นล่าง (±0.00)', [['beam', 'มีคาน พื้นวางบนดิน'], ['slab', 'มีคานและพื้นลงคาน'], ['none', 'ไม่มีคาน']]) + inp('depth', 'ลึกถึงหลังฐานราก (ม.)') + sel('base', 'โคนเสา', [['fixed', 'ยึดแน่น'], ['pinned', 'จุดหมุน']]))}
      ${box('ชั้นบนสุด', sel('roof', 'ชั้นบนสุด', [['slab', 'มีคานและพื้น (ดาดฟ้า)'], ['beam', 'มีคานอย่างเดียว'], ['steel', 'มีคานและหลังคาเหล็ก']]))}
      ${box('คอนกรีต', inp('fc', "f'c (กก./ตร.ซม.)") + sel('specimen', 'ก้อนตัวอย่าง', [['cube', 'ลูกบาศก์'], ['cylinder', 'ทรงกระบอก']]))}
      ${box('เสา', inp('cb', 'กว้างตาม X (ม.)') + inp('ch', 'ลึกตาม Y (ม.)'))}${box('คาน', inp('bb', 'กว้าง (ม.)') + inp('bh', 'ลึก (ม.)'))}${low ? box('คานชั้นล่าง', inp('gb', 'กว้าง (ม.)') + inp('gh', 'ลึก (ม.)')) : ''}
      ${floors || deck ? box('พื้น', sel('slab', 'ชนิด', [['cast', 'หล่อในที่'], ['precast', 'สำเร็จรูป']]) + inp('t', 'หนา (ม.)')) : ''}
      ${floors ? box('น้ำหนักบนพื้น (กก./ตร.ม.)', inp('sdl', 'วัสดุปูและฝ้า') + inp('ll', 'น้ำหนักจร')) : ''}${deck ? box('น้ำหนักบนชั้นบนสุด (กก./ตร.ม.)', inp('rsdl', 'วัสดุปูและฝ้า') + inp('rll', 'น้ำหนักจร')) : ''}
      ${box('ผนังรอบอาคาร', sel('wall', 'ชนิด', Object.entries(blKinds('ไม่ใส่'))) + (s.wall ? (blOwn(s.wall) ? inp('wallw', 'น้ำหนัก (กก./ตร.ม.)') : '') + inp('wallt', 'หนา (ม.)') + sel('wfin', 'ผิวผนัง', [['', 'เลือก'], ...Object.entries(BL_FIN)]) : ''))}
      ${box('ลม มยผ.1311', sel('V50', 'ความเร็วลม V50 (ม./วินาที)', [['', 'ไม่คิดลม'], ...Object.entries(BL_V50)]) + (s.V50 ? (+s.V50 === 25 ? '' : sel('terrain', 'ภูมิประเทศ', [['', 'เลือก'], ...Object.entries(BL_TER)])) + sel('Iw', 'ความสำคัญ Iw', [['', 'เลือก'], ...Object.entries(BL_IW)]) + sel('cpi', 'ช่องเปิดของอาคาร', [['', 'เลือก'], ...Object.entries(BL_CPI)]) : ''))}
    </div>${s.roof === 'steel' ? `<h3 class="rf-h">หลังคาเหล็ก</h3>${rfFields(gmRf())}` : ''}
    ${g.err.length ? `<div class="gm-err" role="status"><span class="pill warn">ยังสร้างไม่ได้</span><ul>${g.err.map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : `${gmSvg(g)}<p>เสา ${an0(g.count.columns)} ท่อน · คาน ${an0(g.count.beams)} ท่อน · พื้น ${an0(g.count.slabs)} แผ่น ${an1(g.area)} ตร.ม. · น้ำหนักตัวเอง ${an0(g.load.DL)} กก. · วัสดุปูและฝ้า ${an0(g.load.SDL)} กก. · น้ำหนักจร ${an0(g.load.LL)} กก.${g.load.wall ? ` · ผนังรอบอาคาร ${an0(g.load.wall)} กก.` : ''}${g.rf ? ` · หลังคาเหล็ก ${an1(g.rf.area)} ตร.ม. เหล็ก ${an0(g.rf.kg)} กก.` : ''}</p><p class="hint">${s.V50 ? 'ลม 16 กรณี · ' : ''}ยังไม่รวม${[s.wall ? '' : 'ผนังรอบอาคาร', 'ผนังภายใน', 'ประตูหน้าต่าง', s.V50 ? '' : 'ลม'].filter(Boolean).join(' ')} หลังสร้างแล้วใส่เพิ่มได้ ผนังภายใน ประตู หน้าต่าง ให้แตะคานในภาพ</p>`}
    <div class="btn-row" style="margin-top:12px"><button class="btn primary" id="gm-go" ${g.err.length ? 'disabled' : ''}>สร้างและวิเคราะห์</button><button class="btn small" id="gm-dl" ${g.err.length ? 'disabled' : ''}>บันทึกเป็นไฟล์โมเดล</button><span class="hint">ค่าที่กรอกจำไว้ในเครื่องนี้ ถ้าจะเก็บงานที่ทำต่อ ให้เก็บเป็นโครงการในหน้าโครงการ</span></div></div>`;
}
/** ชื่อไฟล์ที่ยังไม่เคยมีงานค้าง (งานเดิมของชื่อเดียวกันจะไม่ถูกนำมาใส่อาคารใหม่) */
function gmFile(name) {
  const base = name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'อาคารใหม่', cur = window.TSProj && TSProj.active(), used = n => { try { if (localStorage.getItem('udboq:' + n)) return true; } catch (e) { /* ไม่มี storage */ } return S.modelName === n || !!(cur && cur.modelName === n); };
  let n = base + '.bm.json'; for (let i = 2; used(n); i++) n = `${base} (${i}).bm.json`; return n;
}
function gmBind() {
  $$('#an-body [data-gm]').forEach(x => x.onchange = () => { GM.s[x.dataset.gm] = x.value.trim(); gmSave(); setTimeout(anRedraw, 0); });
  if (GM.s.roof === 'steel') rfBind('#an-body', gmRf(), () => { gmSave(); anRedraw(); });
  $('#gm-dl').onclick = () => { const g = gmMake(); if (!g.err.length) download(gmFile(g.model.meta.name), JSON.stringify(g.model, null, 1)); };
  $('#gm-go').onclick = async () => {
    const g = gmMake(); if (g.err.length) return renderAnalysis(); const name = gmFile(g.model.meta.name);
    if (S.model && !(window.TSProj && TSProj.active()) && !(await uiAsk(`เปิดอาคารใหม่แทน "${S.modelName}"?\nโมเดลที่เปิดอยู่จะปิดไป`, { ok: 'สร้างอาคาร' }))) return;
    await openModel(JSON.stringify(g.model), name); AN.mode = 'model'; AN.sel = ''; AN.combo = '*'; AN.hide.clear(); await uiBusy('กำลังวิเคราะห์โครงสร้าง…', renderAnalysis); scrollTo(0, 0);
  };
}

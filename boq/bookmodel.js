/* UD Total Station — ส่วนของเล่มรายการคำนวณสำหรับโมเดลที่อ่านจากแบบ (ไม่ได้สร้างในเว็บ)
   ตรวจเหล็กเสริมที่อยู่ในโมเดล (ตามแบบ) กับแรงชุดเดียวกับหน้าออกแบบ แทนเหล็กที่ระบบออกแบบใหม่ · ใช้ตัวตรวจเดิมทั้งหมด ไม่มีสูตรกำลังใหม่
   เรียกจาก bookui.js ภายใน bkWith (แทนผลใน S.dsg* ชั่วคราว แล้วคืนค่าเดิม) */
'use strict';
const bmOn = () => !!(S.model && !(S.model.meta || {}).built);
const bmEntry = (kind, id) => ((((S.model.design || {})[DSG_CAT[kind]]) || {})[id]) || null;
/** เหล็กในโมเดลที่ต้องตรวจตามที่เป็นอยู่ (เหล็กที่ระบบออกแบบแล้วเขียนลงโมเดล = ผลออกแบบเดียวกับหน้าออกแบบ) */
const bmHas = e => !!(e && e.status !== 'computed' && (e.rebar || e.main_bar));
const bmDrawn = e => !!(e && e.status === 'from_drawing');
/** ข้อความอ้างอิงในโมเดล → ข้อความในเอกสาร (ตัดบันทึกการตกลงและพื้นที่รับน้ำหนักรายชิ้น) */
const bmRef = t => String(t || '').replace(/\s*[([][^()[\]]*Earth[^()[\]]*[)\]]/g, '').replace(/\s*[—–-]\s*Earth.*$/, '').replace(/\s*·\s*รับ\s[\d.,]+\s*ตร\.ม\.?/, '').replace(/\s*\([A-Z]{2}\d[^)]*\)/g, '').trim();
const bmName = t => String(t || '').replace(/\s*—\s*Step\s.*$/, '');
/** ชื่อระดับ ตัดตัวเลขระดับที่ซ้ำกับค่าระดับ */
const bmLv = l => String(l.desc || l.name).replace(/^\s*[±+−-]?\d+(\.\d+)?\s+/, '').replace(new RegExp(`\\s*\\(\\+?${(+l.z).toFixed(2).replace('.', '\\.')}\\)`), '');

/** กำลังรับน้ำหนักของดินจากโมเดล เมื่อยังไม่ได้กำหนดในหน้าออกแบบ และทุกฐานมีค่าเดียวกัน (โมเดลเก็บเป็นตัน/ตร.ม.) → 'drawing' | 'assumed' | '' */
function bmSoil() {
  BK.soil = ''; if (!bmOn()) return; const c = dsg().crit, L = Object.values((S.model.design || {}).supports || {}).filter(e => +e.soil_qa > 0), v = new Set(L.map(e => +e.soil_qa));
  if (+c.qa > 0 || v.size !== 1) return; c.qa = [...v][0] * 1000; BK.soil = L.every(bmDrawn) ? 'drawing' : 'assumed';
}
/** เหล็กพื้นและบันไดในโมเดล → ค่าที่กำหนดเองรายแผ่น (ก่อนออกแบบ) */
function bmPicks() {
  if (!bmOn()) return; const D = dsg(); D.pickEl = Object.assign({}, D.pickEl); BK.own = new Set();
  const put = (k, id, a, b) => { const key = k + '|' + id; if ((D.pickEl[key] || {}).on || !(+a[1] > 0 && +b[1] > 0)) return; D.pickEl[key] = { on: true, dA: +a[0], sA: +a[1], dB: +b[0], sB: +b[1] }; BK.own.add(key); };
  dsgSlabList().filter(s => s.kind === 'cast').forEach(s => { const e = bmEntry('slab', s.id), q = bmHas(e) && (e.rebar || {}).mesh_xy; if (q && q.x && q.y) put('slab', s.id, s.shortX ? q.x : q.y, s.shortX ? q.y : q.x); });
  dsgStairList().forEach(s => { const e = bmEntry('stair', s.id); if (bmHas(e) && e.main_bar && e.dist_bar) put('stair', s.id, e.main_bar, e.dist_bar); });
}
/** เหล็กในโมเดลรูปแบบตรวจ → รูปแบบเลือกเหล็กเองของหน้าออกแบบ */
function bmPick(kind, l) {
  if (kind === 'beam') return { top: l.top, bot: l.bot, et: l.extra_top, eb: l.extra_bot, side: l.side, st: l.stirrup, dbl: l.double_stirrup ? 'all' : +l.double_end > 0 ? 'end' : '', de: l.double_end };
  if (kind === 'col') return { d: l.dMain, nx: l.nX / 2, ny: l.nY / 2, dt: l.dTie, s: l.sTie, nt: l.nTie };
  if (kind === 'foot') return { dx: l.dLong, sx: l.sLong, dy: l.dShort, sy: l.sShort };
  return { dL: l.dL, sL: l.sL, dS: l.dS, sS: l.sS, nb: l.nBar };
}
const BM_NO = 'ยังไม่ได้ตรวจเหล็กเสริมตามแบบ';
/** พื้นวางบนดิน: พื้นที่เหล็กที่มีเทียบกับแรงเสียดทานของดิน · ตะแกรงคิดเทียบเท่าด้วยหน่วยแรงที่ยอมให้ (สูตรเดียวกับ GroundSlab.mesh) */
function bmGround(o, rb) {
  const fs = o.crit.main.fs, p = o.p, A = (d, s) => Math.PI * (d / 10) ** 2 / 4 / s, w = /^WM-([\d.]+)@([\d.]+)/.exec(rb.wire_mesh || ''), q = rb.mesh_xy, mm = rb.mesh; let as, text, fig, eq = 1;
  if (w) { const d = +w[1], s = +w[2], f = GroundSlab.mesh(6, 1, fs); eq = f.fs1 / fs; as = A(d, s) * eq; text = `ตะแกรงสำเร็จรูป Ø${d} มม. @${bkN(s)} สองทาง`; fig = { mesh: { ok: true, own: true, w: d, s, name: text }, rebar: rb }; }
  else if (mm || (q && q.x && q.y)) { const x = mm || q.x, y = mm || q.y, n = v => `${RcWsd.barName(+v[0], o.crit.fy)} @${bkN(v[1])}`; as = Math.min(A(+x[0], +x[1]), A(+y[0], +y[1])); text = n(x) === n(y) ? n(x) + ' สองทาง' : `แนว X ${n(x)} · แนว Y ${n(y)}`; fig = { mesh: null, rebar: { mesh_xy: { x: x.slice(0, 2), y: y.slice(0, 2) } } }; }
  else return null;
  const drag = 24 * p.t * Math.max(p.S, p.L) * 1.5 / (2 * fs), min = o.r.rhoMin * 100 * p.t, ok = as >= drag - 1e-9;
  return Object.assign({}, o, fig, { own: { text, as, eq, drag, min, ok, low: as < min - 1e-9 }, ok: o.r.ok && ok, error: [o.r.ok ? '' : o.error, ok ? '' : `เหล็กเสริม ${bkN(as)} น้อยกว่าที่ต้องการ ${bkN(drag)} ตร.ซม./ม.`].filter(Boolean).join(' · ') });
}
/** แทนผลออกแบบด้วยผลตรวจเหล็กในโมเดล (เรียกหลัง renderDesign) */
function bmCheckOwn() {
  if (!bmOn()) return;
  const run = (kind, L, store) => L.forEach(x => {
    const e = bmEntry(kind, x.id), o = store[x.id]; if (!bmHas(e) || !o || o.manual || o.strap || !(kind === 'beam' ? o.g && o.inp : o.r && o.inp)) return;
    let best = null; const dc = dsgDrawCand(kind, x, true);
    if (dc) for (const l of dc.lays) { let r = null; try { r = dsgPickRun(kind, x, o, bmPick(kind, l)); } catch (er) { r = null; } if (r && (!best || (r.ok && !best.ok) || (r.ok === best.ok && bmRatio(kind, r) < bmRatio(kind, best)))) best = r; }
    if (!best) { store[x.id] = { need: BM_NO, own: true }; return; }
    if (best.label) best.label = best.label.replace(' · เหล็กเลือกเอง', bmDrawn(e) ? ' · เหล็กเสริมตามแบบ' : ''); best.own = true; store[x.id] = best;
  });
  run('beam', dsgBeamList(), S.dsgOut); run('col', dsgColList(), S.dsgCol); const F = dsgFootList(); run('foot', F.filter(x => x.kind === 'spread'), S.dsgFoot); run('pile', F.filter(x => x.kind === 'pile_cap'), S.dsgPile);
  dsgSlabList().forEach(s => {
    const e = bmEntry('slab', s.id), o = S.dsgSlab[s.id]; if (!bmHas(e) || !o || !o.r) return;
    if (s.kind === 'ground') { S.dsgSlab[s.id] = bmGround(o, e.rebar || {}) || { need: BM_NO }; return; }
    if (BK.own.has('slab|' + s.id)) o.label = o.label.replace(' · เหล็กเลือกเอง', bmDrawn(e) ? ' · เหล็กเสริมตามแบบ' : ''); else if (!o.manual) S.dsgSlab[s.id] = { need: BM_NO };
  });
}
const bmUp = o => (o.up ? o.up.T / (0.6 * o.up.W) : 0);   // แรงถอนของฐานแผ่
const bmRatio = (kind, o) => Math.max((kind === 'beam' ? o.ratio : (o.r || {}).ratio) || 0, bmUp(o));
const bmRatioOf = o => Math.max((o.ratio !== undefined ? o.ratio : (o.r || {}).ratio) || 0, bmUp(o));
/** ตารางสรุปแบบที่ใช้ก่อสร้างจากเหล็กในโมเดล → { rows, gov: Map(kind → Set id) } · ชิ้นวิกฤต = D/C สูงสุดของเหล็กชุดเดียวกัน */
function bmGroups() {
  const fy = +dsg().crit.fy, G = new Map(), gov = new Map(), nm = new Map(), F = dsgFootList(); (S.dsgGrp ? S.dsgGrp.groups : []).forEach(g => [...g.ids, ...(g.extra || [])].forEach(i => nm.set(g.kind + '|' + i, g)));
  const txt = { beam: (x, o) => rbText(o.rebar, fy), col: (x, o) => `${o.d.nX + o.d.nY - 4}-${RcWsd.barName(o.d.dMain, fy)} · ปลอก ${colTieText(o.d)}`, foot: (x, o) => `แนว X ${o.rebar.bars_x[0]}-${RcWsd.barName(o.rebar.bars_x[1], fy)} · แนว Y ${o.rebar.bars_y[0]}-${RcWsd.barName(o.rebar.bars_y[1], fy)}`, pile: (x, o) => pileRbText(o, fy) };
  const add = (kind, L, store) => L.forEach(x => { const o = store[x.id]; if (!o || !(kind === 'beam' ? o.rebar && o.inp : o.r && o.rebar)) return; const g = nm.get(kind + '|' + x.id), t = txt[kind](x, o), k = [kind, g ? g.name : '-', g ? g.size : '', t].join('|'); if (!G.has(k)) G.set(k, { kind, g, t, L: [] }); G.get(k).L.push({ id: x.id, r: bmRatio(kind, o), ok: o.ok }); });
  add('beam', dsgBeamList(), S.dsgOut); add('col', dsgColList(), S.dsgCol); add('foot', F.filter(x => x.kind === 'spread'), S.dsgFoot); add('pile', F.filter(x => x.kind === 'pile_cap'), S.dsgPile);
  const ORD = [...new Set([...G.values()].map(q => esc((q.g && GRP_CAT_TH[q.g.cat]) || '-')))];
  const rows = [...G.values()].map(q => { const w = q.L.reduce((a, b) => (b.r > a.r ? b : a)), ng = q.L.filter(v => !v.ok).length; if (!gov.has(q.kind)) gov.set(q.kind, new Set()); gov.get(q.kind).add(w.id); return [`<b>${esc(q.g ? q.g.name : '-')}</b>`, esc((q.g && GRP_CAT_TH[q.g.cat]) || '-'), esc(q.g ? q.g.size : '-'), an0(q.L.length), esc(w.id), esc(q.t), bkN(w.r) + (ng ? `<small><b class="bk-ng">ไม่ผ่าน ${ng}</b></small>` : '')]; });
  return { rows: rows.sort((a, b) => ORD.indexOf(a[1]) - ORD.indexOf(b[1]) || bkNat(a[0], b[0])), gov };
}
/** ที่มาของเหล็กที่ตรวจ */
function bmIntro() {
  const L = ['members', 'supports'].flatMap(k => Object.values((S.model.design || {})[k] || {})).filter(e => e && e.rebar), n = L.filter(bmDrawn).length;
  return !L.length ? 'เหล็กเสริมที่ออกแบบตามแรงของแต่ละชิ้น' : n === L.length ? 'ตรวจกำลังของเหล็กเสริมตามแบบก่อสร้าง' : n ? 'ตรวจกำลังของเหล็กเสริมตามแบบก่อสร้างและตามที่กำหนดในโมเดล' : 'ตรวจกำลังของเหล็กเสริมตามที่กำหนดในโมเดล';
}
/** ชิ้นที่ผลอยู่กับชิ้นอื่นแล้ว (เสาท่อนในความลึกคานรวมกับตอม่อ) */
const bmMerged = o => /^รวมกับ/.test(String((o || {}).need || ''));

// ------------------------------------------------------------------ รูปทรง น้ำหนัก ลม
const BM_BEAM = ['beam', 'tie_beam', 'steel_beam'];
/** ระดับที่มีคาน รวมระดับที่ห่างกันไม่เกิน 0.12 ม. ไว้ผังเดียวกัน → [{ z, tol, name }] */
function bmPlans() {
  const m = S.model, N = new Map(m.nodes.map(n => [n.id, n])), Z = [...new Set(m.members.filter(x => BM_BEAM.includes(x.type) && Math.abs(N.get(x.i).z - N.get(x.j).z) < 0.02).map(x => +N.get(x.i).z.toFixed(3)))].sort((a, b) => a - b), C = [];
  Z.forEach(z => { const c = C[C.length - 1]; if (c && z - c[c.length - 1] <= 0.12 + 1e-9) c.push(z); else C.push([z]); });
  const G = m.nodes, side = Math.max(...['x', 'y'].map(k => Math.max(...G.map(n => n[k])) - Math.min(...G.map(n => n[k])))), sec = new Map(m.sections.map(q => [q.id, q]));
  // ผังเฉพาะระดับที่มีคาน คสล. หรือคานเหล็กยาวรวมพอจะเป็นผังได้ ระดับอื่นดูในภาพสามมิติ
  const plan = c => { const B = m.members.filter(x => BM_BEAM.includes(x.type) && [x.i, x.j].every(i => N.get(i).z >= c[0] - 0.01 && N.get(i).z <= c[c.length - 1] + 0.01)); return B.some(x => /^rc/.test((sec.get(x.section) || {}).kind)) || B.reduce((t, x) => t + Math.hypot(N.get(x.i).x - N.get(x.j).x, N.get(x.i).y - N.get(x.j).y), 0) >= 2 * side; };
  return C.filter(plan).map(c => { const a = c[0], b = c[c.length - 1], f = v => (v > 0 ? '+' : '') + bkN(v); return { z: (a + b) / 2, tol: (b - a) / 2 + 0.01, name: a === b ? `ระดับ ${f(a)}` : `ระดับ ${f(a)} ถึง ${f(b)}` }; });
}
/** น้ำหนักบรรทุกที่ลงชิ้นส่วนโดยตรง รวมตามกรณีและรายการ (ไม่รวมลม) → แถวตาราง */
function bmLoadRows(wind) {
  const m = S.model, N = new Map(m.nodes.map(n => [n.id, n])), M = new Map(m.members.map(x => [x.id, x])), T = { wall: 'น้ำหนักผนัง', roof: 'น้ำหนักหลังคา' };
  const kg = q => { const x = M.get(q.member); if (!x) return 0; const a = N.get(x.i), b = N.get(x.j), L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), v = [].concat(q.value); if (q.kind === 'point') return +v[0]; if (q.kind === 'trapezoid') { const [s, e] = q.at || [0, L]; return (+v[0] + +(v.length > 1 ? v[1] : v[0])) / 2 * ((e === null || e === undefined ? L : e) - s); } return +v[0] * L; };
  const G = bkBy(((m.loads || {}).member_loads || []).filter(q => !wind.has(q.pattern) && !alMade(q)), q => q.pattern + '|' + (bmRef(q.ref).replace(/\s*×\s*สูง\s.*$/, ' × ความสูงผนัง หักช่องเปิด') || T[q.source] || 'น้ำหนักลงชิ้นส่วน'));
  return [...G].map(([k, L]) => { const i = k.indexOf('|'); return [esc(k.slice(0, i)), esc(k.slice(i + 1)), an0(new Set(L.map(q => q.member)).size), an0(L.reduce((s, q) => s + kg(q), 0))]; });
}
/** แรงลมในโมเดล (ไม่ได้มาจากเครื่องมือสร้างอาคารในเว็บ) → HTML · '' = ไม่มีแรงลม */
function bmWind(o) {
  const m = S.model, W = (m.loads || {}).wind, P = alPats().filter(p => p.kind === 'wind'); if (!P.length) return '';
  const i = (W || {}).input, d = (W || {}).derived, Z = ((W || {}).zones || []).filter(z => z.zone !== undefined), dir = { E: 'ตะวันออก', W: 'ตะวันตก', N: 'เหนือ', S: 'ใต้' }; let h = '';
  if (i && d) h = bkKv([['ความเร็วลมอ้างอิง V50', `${an0(+i.V50)} ม./วินาที ${esc(String(BL_V50[i.V50] || '').replace(/^\S+\s*/, ''))}`], ['สภาพภูมิประเทศ', esc(BL_TER[i.terrain] || i.terrain)], ['ค่าประกอบความสำคัญของแรงลม Iw', esc(BL_IW[i.Iw] || i.Iw)], ['ช่องเปิดของอาคาร', esc(BL_CPI[i.cpi_case] || i.cpi_case)], ['ความสูงอ้างอิง h', `${bkN(d.h)} ม.`], ['ด้านแคบของอาคาร', `${bkN(d.Ds)} ม.`], ['ความกว้างโซนขอบ (End zone)', `${bkN(d.y_E)} ม.`], +d.Ce_C4 ? ['ค่าปรับตามความสูงและภูมิประเทศ', bkN(d.Ce_C4)] : 0, ['อ้างอิง', esc(String(d.ref || 'มยผ.1311-50').replace(/\s*\([^)]*\.json\)/, ''))]]);
  else if (W && W.method === '1311_detailed') h = bkKv([['วิธีคำนวณ', 'มยผ.1311-50 รูป ข.1 กระจายแรงดันตามทิศที่ผืนหลังคาหัน'], ['ความสูงอาคาร H', `${bkN(W.H)} ม.`], ['ด้านแคบของอาคาร', `${bkN(W.Ds)} ม.`], W.directions ? ['ทิศที่ลมพัดมา', W.directions.map(k => dir[k] || esc(k)).join(' ')] : 0, W.note ? ['ค่าที่ใช้', esc(bmRef(W.note))] : 0]);
  if (Z.length) for (const [on, t] of [['roof', 'หน่วยแรงลมบนหลังคา (กก./ตร.ม.)'], ['face', 'หน่วยแรงลมบนผนัง (กก./ตร.ม.)']]) { const L = Z.filter(z => z.on === on), K = [...new Set(L.map(z => z.zone))].sort(bkNat); if (L.length) h += `<h3>${t}</h3>${bkT(['กรณี', ...K.map(k => '>โซน ' + esc(k))], [...bkBy([...bkBy(L, z => z.pattern)].map(([p, X]) => [p, K.map(k => { const q = X.find(z => z.zone === k); return q ? an1(+q.value) : '-'; })]), q => q[1].join('|')).values()].map(A => [esc(A.map(q => q[0]).join(', ')), ...A[0][1]]), 'small')}`; }
  const sg = i ? 'W ตามด้วยแกนทิศทางลม แนวกริดด้านต้นลม แนวกริดของมุมต้นลม และ N หรือ P คือแรงดันภายในเป็นลบหรือบวก' : W && W.method === '1311_detailed' ? 'W ตามด้วยทิศที่ลมพัดมา เลข 0 หรือ 1 คือมุมอาคารที่ใช้เป็นโซนขอบ และ N หรือ P คือแรงดันภายในเป็นลบหรือบวก' : '';
  return `${h}<h3>แรงลมรวมแต่ละกรณี</h3>${sg ? `<p>สัญลักษณ์: ${sg}</p>` : ''}${bkT(['กรณี', '>แกน X (กก.)', '>แกน Y (กก.)', '>แรงยก (กก.)', '>ผลต่างกับแรงปฏิกิริยา (กก.)'], P.map(p => { const q = o.R.balance[p.id]; return q ? [esc(p.id), an0(q.applied[0]), an0(q.applied[1]), an0(q.applied[2]), q.err < 0.05 ? '0' : an1(q.err)] : [esc(p.id), '-', '-', '-', '-']; }))}`;
}
/** ข้อความของตัวแปลงโมเดล → { open: ข้อที่ต้องแก้, assume: สมมติฐาน } */
function bmWarn(L) {
  const open = [], assume = []; L.forEach(w => { if (/^แป \d|หมุนให้ตั้งฉาก|ผูกแข็ง/.test(w)) return; if (/^ไม่คิดเสาเอ็น/.test(w)) assume.push('เสาเอ็นเป็นส่วนประกอบของผนัง ไม่รวมเป็นโครงสร้างหลัก น้ำหนักรวมอยู่ในน้ำหนักผนังแล้ว'); else if (/^ไม่คิดทับหลัง/.test(w)) assume.push('ทับหลังและคานเอ็นเป็นส่วนประกอบของผนัง ไม่รวมเป็นโครงสร้างหลัก น้ำหนักรวมอยู่ในน้ำหนักผนังแล้ว'); else if (/^ตอม่อ \d+ ต้น: ยาวถึง/.test(w)) assume.push('ตอม่อคิดความยาวถึงหลังคาน รวมท่อนเสาในช่วงความลึกคาน'); else open.push(w); });
  return { open, assume };
}

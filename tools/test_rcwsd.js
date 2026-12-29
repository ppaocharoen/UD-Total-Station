// ทดสอบ lib/rcwsd.js เทียบผล Excel (RC_Design_WSD_Fixed_iterative_calc.xlsm) — รัน: node tools/test_rcwsd.js
const W = require('../lib/rcwsd.js');
const data = require('./rcwsd_beam_cases.json');
let ok = true, n = 0;
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const check = (name, good, extra = '') => { n++; ok = ok && !!good; if (!good) console.log('FAIL ' + name + ' ' + extra); };

// ชีต Design criteria (โหมด 2, f'c 240, SD30/SR24)
let c = W.criteria({ fcp: 240, F: 0.45, mode: 2, fy: 3000, fyv: 2400 });
check('Ec', near(c.Ec, 234211.01197526182)); check('fc', c.fc === 108); check('n', near(c.n, 8.710094298279502));
check('k SR24', near(c.stir.k, 0.43943312822705305)); check('j SR24', near(c.stir.j, 0.8535222905909823)); check('R SR24', near(c.stir.R, 20.253562388959416));
check('k SD30', near(c.main.k, 0.3854197432752221)); check('j SD30', near(c.main.j, 0.8715267522415926)); check('R SD30', near(c.main.R, 18.138795323747907));
check('vc', near(c.vc, 4.492660681600603)); check('vc ทะลุ', near(c.vcPunch, 8.210724693959724)); check('vc บิด', near(c.vcTor, 20.449352067975163)); check('ft', near(c.ftPlain, 6.568579755167779));
check('แบกทาน', c.bearFull === 60 && c.bearPart === 90);
check('fs SD40 F0.45', W.fsAllow(4000, 0.45) === 1700); check('fs SD40 F0.375', W.fsAllow(4000, 0.375) === 1500);
check('โหมด 1 จำกัด 65', W.criteria({ fcp: 240, mode: 1 }).fc === 65 && W.criteria({ fcp: 240, mode: 1 }).capped);
check('โหมด 2 เกิน 65 มีหมายเหตุ', !!W.criteria({ fcp: 240, mode: 2 }).note);

// ชีต Beam
const KEYS = ['fc', 'fs', 'fsv', 'n', 'k', 'j', 'R', 'Ec', 'hmin', 'deep', 'Lb', 'dp', 'd', 'Mc', 'fsp', 'As1', 'As', 'Asmin', 'M1', 'M2', 'As2', 'Asc', 'Vc', 'Vc1', 'Vc2', 'Vp', 'Av_s', 'vb', 'Ac', 'At_s', 'vt', 'v', 'Ast', 'Atot_s', 'smax', 'Avmin', 'Avprov', 'reqC', 'reqT', 'AsProv', 'AscProv'];
data.cases.forEach((cs, i) => {
  const p = cs.input, e = cs.expect, cr = W.criteria(p), r = W.beamCheck(p, cr);
  const got = Object.assign({ fc: cr.fc, fs: cr.main.fs, fsv: cr.stir.fs, n: cr.n, k: cr.main.k, j: cr.main.j, R: cr.main.R, Ec: cr.Ec }, r);
  if (!r.singly) { /* M1/M2 ตรงตาม Excel */ } else { got.M1 = 0; got.M2 = 0; }
  KEYS.forEach(k => {
    if (typeof e[k] !== 'number') { if (e[k] === 'Fail') check(`case${i} ${k} = Fail`, Number.isNaN(got[k]), String(got[k])); return; }
    check(`case${i} ${k}`, near(got[k], e[k]), `เว็บ ${got[k]} Excel ${e[k]}`);
  });
  const flex = { '[Ok.]': 'ok', '[Steel beam]': 'steel', '[Fail]': 'fail' }[e.flex];
  check(`case${i} flex`, r.flex === flex, r.flex + ' / ' + e.flex);
  check(`case${i} ช่องว่างดึงชั้น 1`, near(W.clearSpacing(p.b * 100, p.cov, p.stir.d / 10, p.tens[0]) ?? 0, e.clearT1) || !p.tens[0].main || !p.tens[0].main.n);
  check(`case${i} ช่องว่างอัดชั้น 1`, near(W.clearSpacing(p.b * 100, p.cov, p.stir.d / 10, p.comp[0]), e.clearC1));
  const sOk = !/Check/.test(e.stirTxt);
  check(`case${i} ระยะปลอก`, r.checks.find(x => x.code === 's').ok === sOk);
});

// ออกแบบอัตโนมัติ: ผลต้องผ่านการตรวจทุกข้อ และใช้เหล็กไม่เกินจำเป็น
const crit = W.criteria({ fcp: 240, F: 0.45, mode: 1, fy: 4000, fyv: 2400 });
[[{ Mpos: 1500, Mneg: 1850, V: 4200, T: 0 }, { b: 0.2, h: 0.4, L: 4.5, type: 3, cov: 3 }],
 [{ Mpos: 1200, Mneg: 1800, V: 2500, T: 80 }, { b: 0.2, h: 0.4, L: 4, type: 2, cov: 3 }],
 [{ Mpos: 0, Mneg: 2200, V: 2600, T: 0 }, { b: 0.2, h: 0.4, L: 1.5, type: 4, cov: 3 }],
 [{ Mpos: 3500, Mneg: 4500, V: 9000, T: 200 }, { b: 0.25, h: 0.5, L: 6, type: 3, cov: 3 }]].forEach(([f, g], i) => {
  const d = W.beamDesign(f, g, crit);
  check(`ออกแบบ ${i} ผ่าน`, d.ok, JSON.stringify(d.rebar));
  check(`ออกแบบ ${i} เหล็กบน ≥ 2`, d.rebar.top[0] >= 2 && d.rebar.bot[0] >= 2);
  // ลดเหล็กล่าง 1 เส้นต้องไม่ผ่าน (ถ้ามากกว่า 2 เส้น) — ยืนยันว่าไม่เผื่อเกิน
  if (d.mid && d.rebar.bot[0] > 2 && !d.rebar.extra_bot) {
    const t = JSON.parse(JSON.stringify(d.mid.input)); const ly = t.tens[t.tens.length - 1]; if (ly.main.n > 0) ly.main.n--; else ly.sp.n--;
    check(`ออกแบบ ${i} ไม่เผื่อเกิน`, !W.beamCheck(t, crit).ok);
  }
  console.log(`  ออกแบบ ${i}:`, JSON.stringify(d.rebar), 'ratio', d.ratio.toFixed(3));
});
// หน้าตัดเล็กเกิน → ไม่ผ่าน
check('หน้าตัดเล็กเกิน', !W.beamDesign({ Mpos: 20000, Mneg: 25000, V: 30000, T: 0 }, { b: 0.15, h: 0.3, L: 6, type: 3, cov: 3 }, crit).ok);

// ชีตพื้น (Two-way / One-way / Cantilever slaps) — โหมด excel: true ต้องตรงทุกค่า
const slabs = require('./rcwsd_slab_cases.json');
slabs.cases.forEach((cs, i) => {
  const p = Object.assign({ excel: true }, cs.input), e = cs.expect, cr = W.criteria(p);
  const r = p.kind === 'two' ? W.slabTwoWay(p, cr) : p.kind === 'one' ? W.slabOneWay(p, cr) : W.slabCant(p, cr);
  const g = { fc: cr.fc, fs: cr.main.fs, k: cr.main.k, j: cr.main.j, R: cr.main.R, self: r.self, w: r.w, hmin: r.hmin, dreq: r.dreq, d: r.d };
  if (p.kind === 'two') {
    Object.assign(g, { m: r.m, dL: r.dL, McS: r.McS, McL: r.McL, sS: r.sS, sL: r.sL, RS: r.RS, RL: r.RL });
    ['Sd', 'Sm', 'Sc', 'Ld', 'Lm', 'Lc'].forEach(k => { g['c' + k] = r.C[k]; g['M' + k] = r.M[k]; g['As' + k] = r.As[k]; });
  } else Object.assign(g, { M: r.M, V: r.V, As: r.As, sMain: r.sMain, Vc: r.Vc, Mc: r.Mc, Asmin: r.Asmin, sTemp: r.sTemp, N: r.N, U: r.U, Ua: r.Ua, Vb: r.Vb });
  Object.keys(e).forEach(k => {
    if (k === 'bond') { check(`slab${i} bond`, (e[k] === '[Ok.]') === r.bondExcel); return; }
    if (typeof e[k] !== 'number') return;
    check(`slab${i} ${p.kind} ${k}`, near(g[k], e[k], 1e-9), `เว็บ ${g[k]} Excel ${e[k]}`);
  });
});

// ฉบับแก้ (RC_Design_WSD_UDfix.xlsm) — โหมดออกแบบของเว็บต้องตรงกับไฟล์ที่แก้แล้ว
const bfix = require('./rcwsd_beam_cases_fix.json');
bfix.cases.forEach((cs, i) => {
  const p = cs.input, e = cs.expect, cr = W.criteria(p), r = W.beamCheck(p, cr);
  ['dp', 'd', 'Mc', 'As', 'Asc', 'Asmin', 'Vc', 'Vp', 'Av_s', 'At_s', 'smax', 'Avmin', 'reqT', 'reqC'].forEach(k => {
    if (typeof e[k] === 'number') check(`fix beam${i} ${k}`, near(r[k], e[k]), `เว็บ ${r[k]} Excel ${e[k]}`);
  });
  check(`fix beam${i} ระยะปลอก`, r.checks.find(x => x.code === 's').ok === !/Check/.test(e.stirTxt));
});
const sfix = require('./rcwsd_slab_cases_fix.json');
sfix.cases.forEach((cs, i) => {
  const p = Object.assign({}, cs.input), e = cs.expect, cr = W.criteria(p);
  const r = p.kind === 'two' ? W.slabTwoWay(p, cr) : p.kind === 'one' ? W.slabOneWay(p, cr) : W.slabCant(p, cr);
  const g = Object.assign({}, r, p.kind === 'two' ? { MSm: r.M.Sm } : {});
  Object.keys(e).forEach(k => {
    if (k === 'bond') { check(`fix slab${i} bond`, (e[k] === '[Ok.]') === r.checks.find(x => x.code === 'bond').ok); return; }
    if (typeof e[k] !== 'number') return;
    check(`fix slab${i} ${p.kind} ${k}`, near(g[k], e[k], 1e-9), `เว็บ ${g[k]} Excel ${e[k]}`);
  });
});

// เสาปลอกเดี่ยว / ฐานแผ่ (ฉบับแก้: e = M/P ไม่วนอ้างอิง)
const cf = require('./rcwsd_colfoot_cases.json');
cf.cases.forEach((cs, i) => {
  const p = Object.assign({ excel: true }, cs.input), e = cs.expect, cr = W.criteria({ fcp: p.fcp, fy: p.fy, fyv: p.fyv || 2400, mode: p.mode || 1, F: p.F || 0.45 });
  if (p.kind === 'col') {
    p.rT = e.rT; p.rB = e.rB;
    const r = W.columnCheck(p, cr);
    ['LB', 'Ag', 'rho', 'Pa', 'Fa', 'Fb', 'P0', 'dp', 'Ix', 'Iy', 'Mfx', 'Mfy', 'eax', 'eay', 'ebx', 'eby', 'Pbx', 'Pby', 'Mbx', 'Mby', 'Mox', 'Moy', 'ex', 'ey', 'Pd', 'fa', 'fbx', 'fby', 'Mxd', 'Myd', 'R'].forEach(k => {
      if (typeof e[k] === 'number') check(`col${i} ${k}`, near(r[k], e[k], 1e-9), `เว็บ ${r[k]} Excel ${e[k]}`);
    });
    check(`col${i} sTie`, near(Math.min(16 * W.slabBar(p.dMain, true).D, 48 * W.slabBar(p.dTie, true).D, Math.min(p.Bx, p.By)), e.sTie));
    check(`col${i} zone`, r.zone === { 'e < ea': 1, 'ea ≤ e ≤ eb': 2, 'e > eb': 3 }[e.zone], r.zone + ' ' + e.zone);
    if (typeof e.res === 'number') check(`col${i} ratio`, near(r.ratio, e.res, 1e-9), `${r.ratio} ${e.res}`);
    const main = r.checks.find(c => ['pa', 'inter'].includes(c.code));
    if (e.R > 0) check(`col${i} ผล`, main && main.ok === (e.ok === 'Ok.'), JSON.stringify(main));
    else check(`col${i} R ≤ 0 ต้องไม่ผ่าน (Excel ขึ้น Ok.)`, !r.ok);
  } else {
    const r = W.footingCheck(p, cr);
    Object.keys(e).forEach(k => { if (typeof e[k] === 'number' && r[k] !== undefined) check(`foot${i} ${k}`, near(r[k], e[k], 1e-9), `เว็บ ${r[k]} Excel ${e[k]}`); });
    const ck = c => r.checks.find(x => x.code === c).ok;
    check(`foot${i} ok d`, ck('d') === (e.okD === 'Ok.')); check(`foot${i} ok vb`, ck('vb') === (e.okVb === 'Ok.')); check(`foot${i} ok vp`, ck('vp') === (e.okVp === 'Ok.'));
    check(`foot${i} ok asL`, ck('asL') === (e.okL === 'Ok.')); check(`foot${i} ok asS`, ck('asS') === (e.okS === 'Ok.'));
    check(`foot${i} ok bondL`, ck('bondL') === (e.okBL === 'Ok.')); check(`foot${i} ok bondS`, ck('bondS') === (e.okBS === 'Ok.'));
    check(`foot${i} ok q`, (ck('qy') && ck('qy0') && ck('qx') && ck('qx0')) === [e.okQ1, e.okQ2, e.okQ3, e.okQ4].every(v => v === 'Ok.'));
  }
});
const cc = W.criteria({ fcp: 240, fy: 4000, mode: 1 });
const cd = W.columnDesign({ L: 3, Bx: 20, By: 20, cov: 3, P: 15000, Mx: 300, My: 200, case: 1 }, cc);
check('ออกแบบเสา ผ่าน', cd.ok, JSON.stringify({ d: cd.dMain, nX: cd.nX, nY: cd.nY, e: cd.error }));
console.log(`  เสา: ${cd.nX + cd.nY - 4}-DB${cd.dMain} ปลอก RB${cd.dTie}@${cd.sTie}`);
const fd = W.footingDesign({ cov: 7.5, t: 0.3, Bx: 1.2, By: 1.2, Df: 1.5, P: 30000, Mx: 300, My: 300, qa: 15000, gamma: 1800, pier: 1, bx: 0.2, by: 0.2 }, cc, { resize: true });
check('ออกแบบฐาน ผ่าน', fd.ok, JSON.stringify({ p: fd.p, e: fd.error }));
console.log(`  ฐาน: ${fd.p.Bx}×${fd.p.By}×${fd.p.t} DB${fd.p.dLong}@${fd.p.sLong} / DB${fd.p.dShort}@${fd.p.sShort}`);

// M4b (28 พ.ย. 2569): ออกแบบจากแรงหลายชุด — ผ่านทุกชุด · เหล็กเท่าชุดที่หนักสุดเมื่อออกแบบทีละชุด · ชุดแรงดึงไม่ตรวจ
{
  const base = { L: 3, Bx: 20, By: 20, cov: 3, case: 1 };
  const sets = [{ P: 15000, Mx: 300, My: 200, tag: 'P มาก' }, { P: 3000, Mx: 900, My: 100, tag: 'M มาก' }, { P: -500, Mx: 0, My: 0, tag: 'ดึง' }];
  const mm = W.columnDesignMulti(base, sets, cc);
  const singles = sets.slice(0, 2).map(x => W.columnDesign(Object.assign({}, base, x), cc));
  check('เสาหลายชุด ผ่าน', mm.ok && mm.nSets === 2, JSON.stringify({ ok: mm.ok, n: mm.nSets }));
  check('เสาหลายชุด เหล็ก = ชุดหนักสุด', near(mm.As, Math.max(...singles.map(x => x.As))), `${mm.As} / ${singles.map(x => x.As)}`);
  check('เสาหลายชุด ชุดวิกฤต = M มาก (P น้อย)', mm.gov.tag === 'M มาก', mm.gov.tag);
  check('เสาหลายชุด ทุกชุดผ่านด้วยเหล็กที่เลือก', sets.slice(0, 2).every(x => W.columnCheck(Object.assign({}, base, x, { dMain: mm.dMain, nX: mm.nX, nY: mm.nY, dTie: mm.dTie }), cc).ok));
  check('เสาหลายชุด ไม่มีแรงอัด → null', W.columnDesignMulti(base, [{ P: -100 }], cc) === null);
  const fb = { cov: 7.5, t: 0.3, Bx: 1.2, By: 1.2, Df: 1.5, qa: 15000, gamma: 1800, pier: 1, bx: 0.2, by: 0.2 };
  const fsets = [{ P: 30000, Mx: 300, My: 300, tag: 'P มาก' }, { P: 9000, Mx: 2500, My: 200, tag: 'M มาก' }, { P: -1200, tag: 'ยก' }];
  const fm = W.footingDesignMulti(fb, fsets, cc, { resize: true });
  check('ฐานหลายชุด ผ่านทุกชุด', fm.ok && fsets.slice(0, 2).every(x => W.footingCheck(Object.assign({}, fm.p, x), cc).ok), JSON.stringify({ p: fm.p, e: fm.error }));
  const fsg = fsets.slice(0, 2).map(x => W.footingDesign(Object.assign({}, fb, x), cc, { resize: true }));
  check('ฐานหลายชุด ขนาด ≥ ทุกชุดเดี่ยว', fsg.every(x => fm.p.Bx >= x.p.Bx - 1e-9 && fm.p.t >= x.p.t - 1e-9), JSON.stringify(fsg.map(x => [x.p.Bx, x.p.t])));
}

// M4b: ตรวจคานด้วยเหล็กที่กำหนด = ผลของ beamDesign เมื่อใส่เหล็กที่ beamDesign เลือก · เหล็กน้อยลงต้องไม่ผ่าน
{
  const cr = W.criteria({ fcp: 210, F: 0.45, mode: 1, fy: 4000, fyv: 2400 }); let nb = 0;
  for (const f of [{ Mpos: 1500, Mneg: 1850, V: 4200, T: 0 }, { Mpos: 1200, Mneg: 1800, V: 2500, T: 80 }, { Mpos: 4000, Mneg: 6000, V: 7000, T: 0 }, { Mpos: 300, Mneg: 0, V: 600, T: 0 }])
    for (const g of [{ b: 0.2, h: 0.4, L: 4.5, type: 3, cov: 3 }, { b: 0.2, h: 0.4, L: 4, type: 2, cov: 3 }, { b: 0.25, h: 0.5, L: 5, type: 1, cov: 3 }, { b: 0.2, h: 0.4, L: 1.5, type: 4, cov: 3 }]) {
      const d = W.beamDesign(f, g, cr, { dias: [12, 16, 20] }); if (!d.rebar) continue; nb++;
      const c = W.beamCheckRebar(f, g, cr, d.rebar);
      check(`คานตรวจเหล็กที่กำหนด ${nb}`, c.ok === d.ok && near(c.ratio, d.ratio), `${c.ok}/${d.ok} ${c.ratio}/${d.ratio}`);
    }
  const f = { Mpos: 4000, Mneg: 6000, V: 7000, T: 0 }, g = { b: 0.2, h: 0.4, L: 4.5, type: 3, cov: 3 };
  check('คานเหล็กน้อยไม่ผ่าน', !W.beamCheckRebar(f, g, cr, { top: [2, 12], bot: [2, 12], stirrup: [6, 0.2] }).ok);
}

// เหล็กชั้นสองอย่างน้อย 2 เส้นชิดซ้ายขวา (Earth 29 ธ.ค. 2569)
{
  const cr = W.criteria({ fcp: 210, F: 0.45, mode: 1, fy: 4000, fyv: 2400 }); let n = 0, two = 0, bad = 0, same = 0;
  for (const b of [0.15, 0.2, 0.25, 0.3]) for (const h of [0.4, 0.5, 0.6]) for (const type of [1, 2, 3, 4]) for (const dias of [[12], [16], [12, 16, 20, 25]]) for (let m = 500; m < 16000; m *= 1.4) for (const k of [0.6, 1.5]) {
    const f = { Mpos: m, Mneg: m * k, V: m * 1.2, T: 0 }, g = { b, h, L: 4, type, cov: 2.5 }, d = W.beamDesign(f, g, cr, { dias });
    if (!d.rebar || !d.ok) continue; n++;
    const cnt = l => l.main.n + l.sp.n, c = W.beamCheckRebar(f, g, cr, d.rebar);
    if (!c.ok || !near(c.ratio, d.ratio)) same++;
    [d.mid, d.sup].forEach(r => r && [r.input.tens, r.input.comp].forEach(L => { if (L.length > 1) two++; L.forEach((l, i) => { if (i && cnt(l) < 2) bad++; }); }));
    if (d.mid) d.mid.input.comp.forEach((l, i) => { if (l.main.n !== d.sup.input.tens[i].main.n) bad++; });
  }
  check('ชั้นสองไม่มีเหล็กเส้นเดียว และเหล็กยาวตลอดอยู่ชั้นเดิม', n > 500 && two > 100 && bad === 0, JSON.stringify({ n, two, bad }));
  check('ตรวจเหล็กที่ออกแบบได้ผลเดิม', same === 0, String(same));
  const r = W.beamCheckRebar({ Mpos: 4000, Mneg: 1000, V: 3000, T: 0 }, { b: 0.2, h: 0.4, L: 4, type: 1, cov: 2.5 }, cr, { top: [2, 12], bot: [5, 12], stirrup: [6, 0.1] });
  check('5 เส้น = 3+2', r.mid.input.tens.map(l => l.main.n).join('+') === '3+2', JSON.stringify(r.mid.input.tens));
}

// บันไดท้องเรียบ (Stair1–3 ฉบับแก้)
require('./rcwsd_stair_cases.json').cases.forEach((cs, i) => {
  const p = cs.input, e = cs.expect, cr = W.criteria(p), r = W.slabStair(p, cr);
  const g = Object.assign({ fc: cr.fc, fs: cr.main.fs, k: cr.main.k, j: cr.main.j, R: cr.main.R }, r);
  Object.keys(e).forEach(k => {
    if (k === 'bond') { check(`stair${i} bond`, (e[k] === '[Ok.]') === r.checks.find(x => x.code === 'bond').ok); return; }
    if (typeof e[k] === 'number') check(`stair${i} ${k}`, near(g[k], e[k], 1e-9), `เว็บ ${g[k]} Excel ${e[k]}`);
  });
});
// ออกแบบพื้น: ผลผ่าน และระยะไม่น้อยกว่า 0.10
const cs = W.criteria({ fcp: 240, mode: 1, fy: 2400, fyv: 2400 });
[['two', { S: 3.5, L: 4.2, t: 0.12, cov: 2, SDL: 100, LL: 300, case: 3 }], ['one', { L: 2.5, t: 0.1, cov: 2, SDL: 50, LL: 200, type: 1 }], ['cant', { L: 1.2, t: 0.1, cov: 2, SDL: 50, LL: 200, P: 100, a: 1 }],
 ['two', { S: 4, L: 4, t: 0.12, cov: 2, SDL: 100, LL: 300, case: 5 }]].forEach(([k, p], i) => {
  const d = W.slabDesign(k, p, cs, [9, 12]);
  check(`ออกแบบพื้น ${i} ผ่าน`, d.ok, JSON.stringify({ dm: d.dm, dt: d.dt, sA: d.sA, sB: d.sB, e: d.error }));
  console.log(`  พื้น ${i} ${k}: ${d.dm}@${d.sA} / ${d.dt}@${d.sB}`, d.ok ? 'ผ่าน' : d.error);
});
check('พื้นบางเกิน', !W.slabDesign('one', { L: 4.5, t: 0.1, cov: 2, SDL: 100, LL: 400, type: 1 }, cs).ok);
{ // M4b ก้อน 6: คานลึก = เตือนอย่างเดียว เมื่อ crit.deepWarn (คานคอดินช่วงสั้น)
  const c0 = W.criteria({ fcp: 210, F: 0.45, mode: 1, fy: 4000, fyv: 2400 }), g = { b: 0.2, h: 0.4, L: 0.6, type: 2, cov: 2.5 }, f = { Mpos: 1100, Mneg: 0, V: 200, T: 0 };
  const a = W.beamDesign(f, g, c0, { dias: [12, 16] }), b = W.beamDesign(f, g, Object.assign({}, c0, { deepWarn: true }), { dias: [12, 16] });
  check('คานลึกไม่ผ่านตามปกติ', !a.ok);
  check('คานลึก deepWarn ผ่าน + เตือน', b.ok && b.sup.warn.some(w => /คานลึก/.test(w)) && b.sup.checks.find(c => c.code === 'deep').warn);
  check('deepWarn เหล็กเท่าเดิม', JSON.stringify(a.rebar) === JSON.stringify(b.rebar));
}
{ // M6 ก้อน 7a-3: แผนภูมิ P–M — จุด B อยู่บนเส้น fa/Fa + fb/Fb = 1 · มุมกรณี I อยู่ที่ e = ea · เส้นตั้งที่ Mo
  const c0 = W.criteria({ fcp: 192, F: 0, mode: 1, fy: 4000, fyv: 2400 });
  const r = W.columnCheck({ L: 3, Bx: 25, By: 30, cov: 3, P: 8000, Mx: 1600, My: 300, dMain: 16, nX: 4, nY: 6, dTie: 6, case: 2 }, c0);
  for (const ax of ['x', 'y']) {
    const q = W.columnPM(r, ax), I = ax === 'x' ? r.Ix : r.Iy, c = (ax === 'x' ? 30 : 25) / 2, Mo = (ax === 'x' ? r.Mox : r.Moy) / 100;
    check(`PM ${ax}: B บนเส้นกรณี II`, Math.abs(q.Pb / r.P0 + q.Mb * 100 * c / (I * r.Fb) - 1) < 1e-9);
    check(`PM ${ax}: มุม Pa ที่ e = ea`, Math.abs(q.Ma * 100 / q.Pa - q.ea) < 1e-9 && Math.abs(q.ea - (ax === 'x' ? r.eax : r.eay)) < 1e-12);
    check(`PM ${ax}: เส้นตั้ง Mo ลงถึง P = 0`, JSON.stringify(q.pts.slice(-1)[0]) === JSON.stringify([Mo, 0]) && q.pts.length === 5);
  }
}
{ // แก้สูตรเสาไขว้แกน (29 พ.ย. 2569): ex (จาก My) คู่ eay/eby · ey (จาก Mx) คู่ eax/ebx · Rd/Pb แกนเดียวกัน — excel: true คงตามชีต
  const fx = require('./rcwsd_colfix_cases.json'), c0 = W.criteria({ fcp: 192, F: 0, mode: 1, fy: 4000, fyv: 2400 });
  fx.cases.forEach((cs, i) => {
    const r = W.columnCheck(cs.input, c0), e = cs.expect;
    check(`colfix${i} zone`, r.zone === e.zone, r.zone + ' ' + e.zone);
    ['ratio', 'Pbx', 'Pby', 'Mbx', 'Mby'].forEach(k => check(`colfix${i} ${k}`, near(r[k], e[k], 1e-9), `${r[k]} ${e[k]}`));
    check(`colfix${i} e/ea/eb`, near(r.eUse, e.e, 1e-9) && near(r.eaUse, e.ea, 1e-9) && near(r.ebUse, e.eb, 1e-9));
  });
  // หมุนเสา 90° (สลับ Bx↔By, nX↔nY, Mx↔My) ต้องได้ผลเท่ากัน — ฉบับแก้เท่านั้น
  const rot = p => Object.assign({}, p, { Bx: p.By, By: p.Bx, nX: p.nY, nY: p.nX, Mx: p.My, My: p.Mx });
  let sym = true, diff = 0;
  for (const [Bx, By] of [[20, 30], [20, 40], [25, 50], [30, 60]]) for (const P of [6000, 15000, 30000]) for (const [Mx, My] of [[100, 800], [1500, 200], [600, 600]]) for (const d of [12, 16, 20]) {
    const p = { L: 3, Bx, By, cov: 3, P, Mx, My, dMain: d, nX: 4, nY: 6, dTie: 6, case: 2 };
    const a = W.columnCheck(p, c0), b = W.columnCheck(rot(p), c0);
    if (a.zone !== b.zone || !near(a.ratio, b.ratio, 1e-9) || a.ok !== b.ok) sym = false;
    const x = W.columnCheck(Object.assign({ excel: true }, p), c0); if (x.zone !== a.zone) diff++;
  }
  check('เสาหมุน 90° ผลเท่ากัน (ฉบับแก้)', sym);
  check('เสาผืนผ้า: ฉบับแก้จัดกรณีต่างจาก Excel อย่างน้อย 1 ชุด', diff > 0, diff);
  // เสาจัตุรัส เหล็กเท่ากันทุกด้าน: ฉบับแก้ = Excel
  const sq = { L: 3, Bx: 30, By: 30, cov: 3, P: 12000, Mx: 900, My: 400, dMain: 16, nX: 6, nY: 6, dTie: 6, case: 2 };
  const s1 = W.columnCheck(sq, c0), s2 = W.columnCheck(Object.assign({ excel: true }, sq), c0);
  check('เสาจัตุรัส ฉบับแก้ = Excel', s1.zone === s2.zone && near(s1.ratio, s2.ratio, 1e-12) && near(s1.Pbx, s2.Pbx, 1e-12));
}
{ // ฐานแผ่: ระยะเรียง ≤ min(3t, 45) · ช่องว่าง s − db ≥ max(db, 3) (29 พ.ย. 2569) — excel: true ไม่ตรวจ
  const c0 = W.criteria({ fcp: 192, F: 0.45, mode: 1, fy: 4000, fyv: 2400 });
  const b = { cov: 7.5, t: 0.4, Bx: 1.5, By: 1.5, Df: 1.5, P: 30000, qa: 15000, gamma: 1800, pier: 1, bx: 0.3, by: 0.3, dLong: 16, dShort: 16, sLong: 0.2, sShort: 0.2 };
  const ck = (q, c) => W.footingCheck(Object.assign({}, b, q), c0).checks.find(x => x.code === c);
  check('ฐาน s 0.20 ผ่าน', ck({}, 'smax').ok && ck({}, 'sgap').ok);
  check('ฐาน s 0.50 > 45 ไม่ผ่าน', !ck({ sLong: 0.5 }, 'smax').ok);
  check('ฐาน t 0.12 → 3t = 36', ck({ t: 0.12 }, 'smax').lim === 36);
  check('ฐาน DB20@0.045 ช่องว่าง 2.5 < 3 ไม่ผ่าน', !ck({ dShort: 20, sShort: 0.045 }, 'sgap').ok);
  check('ฐาน DB16@0.05 ช่องว่าง 3.4 ≥ 3 ผ่าน', ck({ sShort: 0.05 }, 'sgap').ok);
  check('ฐาน excel ไม่ตรวจระยะ', !W.footingCheck(Object.assign({ excel: true }, b, { sLong: 0.6 }), c0).checks.some(x => x.code === 'smax'));
}
{ // M6 ก้อน 7d (29 พ.ย. 2569): พื้นคอม้า — ขอบไม่ต่อเนื่องเหล็กบน As/2 ต้องรับ Md → s ≤ s(Md)/2 · เลือกเหล็กเอง slabPick
  const c0 = W.criteria({ fcp: 210, F: 0.45, mode: 1, fy: 2400, fyv: 2400 });
  const b = { S: 3, L: 4, t: 0.1, cov: 2, unitW: 2400, SDL: 50, LL: 300 };
  const two = (q, st) => W.slabTwoWay(Object.assign({}, b, { dS: 12, dL: 9 }, q, st ? { style: st } : {}), c0);
  const a1 = two({ case: 1 }), b1 = two({ case: 1 }, 'bent');
  check('คอม้า กรณี 1 (ต่อเนื่อง 4 ด้าน) ไม่มีขอบไม่ต่อเนื่อง ระยะเท่าเดิม', near(a1.sS, b1.sS, 1e-12) && near(a1.sL, b1.sL, 1e-12) && !Object.keys(b1.bent).length);
  const a5 = two({ case: 5 }), b5 = two({ case: 5 }, 'bent');
  check('คอม้า กรณี 5: s ≤ s(Sd)/2 และ s(Ld)/2', near(b5.bent.S, W.rd2(a5.s.Sd / 2), 1e-12) && b5.sS <= b5.bent.S + 1e-12 && b5.sL <= b5.bent.L + 1e-12, [b5.bent, b5.sS, b5.sL]);
  check('คอม้า กรณี 5 คุมระยะ (น้อยกว่าไม่ใช้คอม้า)', b5.sS < a5.sS && b5.sL < a5.sL, [a5.sS, b5.sS, a5.sL, b5.sL]);
  const t5 = two({ case: 5 }, 'top');
  check('เหล็กบนแยก = ระยะเดิม', near(t5.sS, a5.sS, 1e-12) && near(t5.sL, a5.sL, 1e-12) && t5.style === 'top');
  check('excel ไม่ใช้คอม้า', near(two({ case: 5, excel: true }, 'bent').sS, two({ case: 5, excel: true }).sS, 1e-12));
  // ออกแบบอัตโนมัติ: ผลคอม้าผ่าน slabPick เสมอ
  let allOk = true;
  for (const cs of [1, 2, 3, 4, 5]) for (const st of ['bent', 'top']) {
    const p = Object.assign({}, b, { case: cs, style: st }), d = W.slabDesign('two', p, c0, [9, 12]);
    if (d.ok && !W.slabPick('two', p, c0, { dA: d.dm, sA: d.sA, dB: d.dt, sB: d.sB }).ok) allOk = false;
  }
  check('ผลออกแบบอัตโนมัติ (คอม้า/เหล็กบนแยก) ผ่าน slabPick', allOk);
  const p5 = Object.assign({}, b, { case: 5, style: 'bent' });
  const k1 = W.slabPick('two', p5, c0, { dA: 9, sA: 0.2, dB: 9, sB: 0.2 });
  check('slabPick RB9@0.20 กรณี 5 คอม้า ไม่ผ่าน บอกคอม้า', !k1.ok && /คอม้าขอบไม่ต่อเนื่อง/.test(k1.error), k1.error);
  const k2 = W.slabPick('two', Object.assign({}, p5, { style: 'top' }), c0, { dA: 12, sA: 0.2, dB: 12, sB: 0.2 });
  check('slabPick RB12@0.20 เหล็กบนแยก ผ่าน', k2.ok, k2.error);
  const k3 = W.slabPick('two', p5, c0, { dA: 9, sA: 0.075, dB: 9, sB: 0.1 });
  check('slabPick ระยะ < 0.10 ไม่ผ่าน', !k3.ok && /0\.10/.test(k3.error), k3.error);
  check('slabPick ไม่ใส่ระยะ', /ใส่ระยะ/.test(W.slabPick('two', p5, c0, { dA: 9, sA: '', dB: 9, sB: 0.2 }).error));
  const st = { L: 3, t: 0.15, b: 0.25, h: 0.175, cov: 2, unitW: 2400, SDL: 0, LL: 300 }, ds = W.slabDesign('stair', st, c0, [9, 12]);
  check('บันได slabPick = ผลออกแบบ ผ่าน', ds.ok && W.slabPick('stair', st, c0, { dA: ds.dm, sA: ds.sA, dB: ds.dt, sB: ds.sB }).ok);
  check('บันได slabPick ห่างเกิน ไม่ผ่าน', !W.slabPick('stair', st, c0, { dA: ds.dm, sA: 0.4, dB: ds.dt, sB: ds.sB }).ok);
  check('พื้นบาง slabPick บอกพื้นบาง', /พื้นบางเกิน/.test(W.slabPick('one', { L: 4, t: 0.08, cov: 2, unitW: 2400, SDL: 50, LL: 300, type: 1 }, c0, { dA: 12, sA: 0.15, dB: 9, sB: 0.2 }).error));
}
console.log((ok ? 'PASS' : 'FAIL') + ` rcwsd ${n} ข้อ`);
process.exit(ok ? 0 : 1);

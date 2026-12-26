/* อ่านไฟล์ .s2k (จาก tools/sap_export.py) เป็นข้อมูลเข้า lib/frame3d.js — ใช้ในเทสเทียบ SAP2000 */
const Frame3D = require('../lib/frame3d.js');
function tables(txt) {
  const T = {}; let t = null;
  for (const l of txt.split(/\r?\n/)) {
    if (l.startsWith('TABLE')) { t = l.split('"')[1]; T[t] = []; continue; }
    if (l.startsWith('END TABLE DATA')) break;
    if (!t || !l.trim()) continue;
    const o = {}; for (const g of l.matchAll(/(\S+?)=("[^"]*"|\S+)/g)) o[g[1]] = g[2].replace(/"/g, ''); T[t].push(o);
  }
  return T;
}
function read(txt) {
  const T = tables(txt), tb = n => T[n] || [], S = Frame3D.section, secs = {}, mat = {}, dep = {}, F = {};
  tb('MATERIAL PROPERTIES 02 - BASIC MECHANICAL PROPERTIES').forEach(r => { mat[r.Material] = { E: +r.E1, G: +r.G12, w: +r.UnitWeight }; });
  tb('FRAME SECTION PROPERTIES 01 - GENERAL').forEach(r => {
    const h = +r.t3, b = +r.t2;
    const p = r.Shape === 'Rectangular' ? S.rect(b, h) : r.Shape === 'Circle' ? S.circle(h) : r.Shape === 'Box/Tube' ? S.box(b, h, +r.tw)
      : r.Shape === 'Cold Formed C' ? S.lippedC(h, b, +r.LipDepth || 0, +r.tw) : r.Shape === 'General' ? { A: +r.Area, I33: +r.I33, I22: +r.I22, J: +r.TorsConst, A2: +r.AS2, A3: +r.AS3 } : null;
    if (!p) throw new Error('ไม่รู้จักหน้าตัด ' + r.Shape);
    secs[r.SectionName] = Object.assign(p, mat[r.Material]); dep[r.SectionName] = h;
  });
  const m = { joints: {}, secs, frames: [], supports: {}, bodies: [], cases: [], selfw: {}, loads: [], jloads: [] };
  tb('JOINT COORDINATES').forEach(r => { m.joints[r.Joint] = [+r.GlobalX, +r.GlobalY, +r.GlobalZ]; });
  tb('CONNECTIVITY - FRAME').forEach(r => { m.frames.push(F[r.Frame] = { id: r.Frame, i: r.JointI, j: r.JointJ }); });
  tb('FRAME SECTION ASSIGNMENTS').forEach(r => { F[r.Frame].sec = r.AnalSect; });
  tb('FRAME LOCAL AXES ASSIGNMENTS 1 - TYPICAL').forEach(r => { F[r.Frame].ang = +r.Angle; });
  // cardinal point 8 (กลางบน): SAP ย้ายแกนชิ้นลงครึ่งความลึกจริง ถึงตั้ง StiffTrans=No (พิสูจน์จากผล ท12)
  tb('FRAME INSERTION POINT ASSIGNMENTS').forEach(r => { if (/^8/.test(r.CardinalPt)) F[r.Frame].off = [0, 0, -dep[F[r.Frame].sec] / 2]; });
  tb('FRAME RELEASE ASSIGNMENTS 1 - GENERAL').forEach(r => { const g = e => Frame3D.COMP.filter(c => r[c + e] === 'Yes'); F[r.Frame].rel = { i: g('I'), j: g('J') }; });
  tb('JOINT RESTRAINT ASSIGNMENTS').forEach(r => { m.supports[r.Joint] = Frame3D.DOF.map(k => r[k] === 'Yes'); });
  const B = {}; tb('JOINT CONSTRAINT ASSIGNMENTS').forEach(r => { (B[r.Constraint] = B[r.Constraint] || []).push(r.Joint); }); m.bodies = Object.values(B);
  tb('LOAD PATTERN DEFINITIONS').forEach(r => { m.cases.push(r.LoadPat); if (+r.SelfWtMult) m.selfw[r.LoadPat] = +r.SelfWtMult; });
  const dir = d => ({ Gravity: 'G', 'Gravity Projected': 'GP' }[d] || d), len = f => Math.hypot(...m.joints[f.i].map((v, k) => v - m.joints[f.j][k]));
  tb('FRAME LOADS - DISTRIBUTED').forEach(r => { const k = r.DistType === 'RelDist' ? len(F[r.Frame]) : 1, p = r.DistType === 'RelDist' ? 'RelDist' : 'AbsDist'; m.loads.push({ case: r.LoadPat, frame: r.Frame, dir: dir(r.Dir), a: r[p + 'A'] * k, b: r[p + 'B'] * k, wa: +r.FOverLA, wb: +r.FOverLB }); });
  tb('FRAME LOADS - POINT').forEach(r => m.loads.push({ case: r.LoadPat, frame: r.Frame, dir: dir(r.Dir), a: r.DistType === 'RelDist' ? r.RelDist * len(F[r.Frame]) : +r.AbsDist, P: +r.Force }));
  tb('JOINT LOADS - FORCE').forEach(r => m.jloads.push({ case: r.LoadPat, joint: r.Joint, F: ['F1', 'F2', 'F3', 'M1', 'M2', 'M3'].map(k => +r[k]) }));
  const combos = {}; tb('COMBINATION DEFINITIONS').forEach(r => { (combos[r.ComboName] = combos[r.ComboName] || {})[r.CaseName] = +r.ScaleFactor; });
  return { model: m, combos, tables: T };
}
module.exports = { read, tables };

// ตรวจในหน้าเว็บ (page.evaluate): "เหมือนจริง" กับ "ส่องข้างใน" ต้องเป็นฉากเดียวกัน ชิ้นเดียวกัน ตำแหน่งเดียวกัน ต่างแค่ความทึบ
async () => {
  const v = S.viewer, wait = ms => new Promise(r => setTimeout(r, ms)), out = [], ok = (c, m) => out.push([!!c, m]);
  const click = async p => { document.querySelector(`.preset[data-preset=${p}]`).click(); v._houseFrame(); await wait(50); v._houseFrame(); };
  const sum = g => { const a = g.attributes.position.array; let h = a.length; for (let i = 0; i < a.length; i += 7) h = (h * 31 + Math.round(a[i] * 1000)) | 0; return h; };
  const snap = () => { const H = v.house; return { sc: H.scene.uuid, p: H.parts.filter(([, o]) => o.isMesh && o.material.isMeshStandardMaterial).map(([k, o]) => ({ k, id: o.uuid, h: sum(o.geometry), at: o.matrixWorld.elements.join(), vis: o.visible, op: o.material.opacity, tr: o.material.transparent, col: o.material.color.getHex() })) }; };
  await click('all'); const a = snap(), live0 = v.house.live.children.length; await click('see'); const b = snap(), H = v.house;
  ok(a.sc === b.sc && a.p.length === b.p.length, 'ฉากเดียวกัน ไม่สร้างใหม่');
  ok(a.p.every((x, i) => ['k', 'id', 'h', 'at', 'vis', 'col'].every(k => x[k] === b.p[i][k])), `ผิวทุกกอง (${a.p.length}) รูปทรง ตำแหน่ง สี เท่ากันทั้งสองมุม`);
  ok(b.p.some((x, i) => x.op < a.p[i].op) && b.p.every((x, i) => x.op <= a.p[i].op), 'ต่างกันที่ความทึบเท่านั้น');
  const src = new Map(); Object.entries(v.groups).forEach(([g, G]) => G.children.forEach(m => { if (m.isMesh && !m.userData.rebar) src.set(m.geometry.uuid, [g, m]); }));
  const inner = [...src.values()].filter(([g, m]) => v.houseInner(g) && m.visible), liveG = new Map(H.live.children.map(q => [q.geometry.uuid, q]));
  ok(live0 === 0 && inner.length > 0 && inner.every(([, m]) => { const q = liveG.get(m.geometry.uuid); m.updateMatrixWorld(true); return q && q.matrix.equals(m.matrixWorld); }), `ของข้างในครบ ${inner.length} ชิ้น ตรงตำแหน่งในโมเดล`);
  // ทุกชิ้นในโมเดลต้องถูกวาดในมุมส่องข้างใน: อยู่ในฉากหลัก หรือเป็นของข้างใน
  const drawn = new Set(H.ls); H.cut.forEach(([, r]) => r.forEach(([t]) => { if (t.m) drawn.add(t.m); if (t.id) (v.byId[t.id] || []).forEach(m => drawn.add(m)); }));
  const miss = [...src.values()].filter(([, m]) => !drawn.has(m) && !(v.ofSet && v.ofSet.has(m.userData.key || m.userData.id))).map(([g, m]) => g + ':' + m.userData.id);
  const gh = new Set(['ฝ้า', 'ผนัง', 'พื้น', 'หลังคา', 'งานผิว', 'ประตู-หน้าต่าง'].concat(b.p.filter((x, i) => x.op < a.p[i].op).map(x => x.k)).filter(k => k !== 'ผนัง คสล.')), lost = miss.filter(x => !gh.has(x.split(':')[0]));
  ok(!lost.length, `โครงสร้าง งานระบบ และอุปกรณ์ในโมเดล วาดครบทุกชิ้น${lost.length ? ' ขาด ' + lost.length + ': ' + lost.slice(0, 5) : ''}`);
  await click('all'); const c = snap(); ok(JSON.stringify(a) === JSON.stringify(c) && H.live.children.length === 0, 'กลับมาเหมือนจริงแล้วเหมือนเดิมทุกค่า');
  return { out, miss };
}

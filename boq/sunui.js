/* sunui.js — หน้าโมเดล 3D: แถบ "แสงตามเวลา · เดินชม" (ใช้ lib/daylight.js + lib/sunpos.js) */
const SUN = { on: false, hour: 9, date: null, sky: 'clear', lamp: false, timer: null, play: 0 };
const sunHM = h => { const m = Math.round(h * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const sunToday = () => { const d = new Date(Date.now() + 7 * 36e5); return d.toISOString().slice(0, 10); };
/** แกน +Y ของแบบชี้กี่องศาจากทิศเหนือ: ผู้ใช้ตั้ง → ในโมเดล (drawing.north) → สมมติ 0 */
function sunNorth() {
  if (S.boq && Number.isFinite(S.boq.north)) return { yb: S.boq.north, from: 'user' };
  const n = ((S.model || {}).drawing || {}).north; if (n && Number.isFinite(n.y_bearing)) return { yb: n.y_bearing, from: 'model', src: n.src };
  return { yb: 0, from: 'none' };
}
function sunRooms() {   // จุดยืนในแต่ละห้อง: จุดในพื้นห้องที่ห่างขอบมากที่สุด
  const m = S.model || {}, out = [], seen = new Set(), src = (m.finishes || []).filter(f => f.kind === 'floor' && f.polygon && f.room).map(f => ({ name: f.room, poly: f.polygon, z: f.z ?? 0 }));
  const list = src.length ? src : (m.slabs || []).filter(x => x.room && x.polygon && x.polygon.length > 2).map(x => ({ name: x.room, poly: x.polygon, z: x.top ?? 0 }));
  list.forEach(r => { if (seen.has(r.name)) return; const X = r.poly.map(p => p[0]), Y = r.poly.map(p => p[1]), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0, h = Math.max(...Y) - y0; let best = null;
    for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) { const x = x0 + w * i / 20, y = y0 + h * j / 20; let inn = false, d = 1e9;
      r.poly.forEach((a, k) => { const b = r.poly[(k + 1) % r.poly.length]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inn = !inn; const L = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / L)); d = Math.min(d, Math.hypot(x - a[0] - t * (b[0] - a[0]), y - a[1] - t * (b[1] - a[1]))); });
      if (inn && (!best || d > best.d)) best = { d, x, y }; }
    if (!best || best.d < 0.25) return; seen.add(r.name); out.push({ name: String(r.name).slice(0, 40), at: [best.x, best.y, r.z] }); });
  return out;
}
function sunApply() {
  const v = S.viewer; if (!v || !v.setDaylight || !S.model) return; SUN.date = SUN.date || sunToday();
  v.onDay = sunLabel; v.onWalk = walkUi; v.setDaylight({ date: SUN.date, hour: SUN.hour, weather: SUN.sky, lamp: SUN.lamp, yb: sunNorth().yb }); if (!SUN.on && v.day && sunNorth().from === 'none') $('#sun-opt').open = true; SUN.on = !!v.day; sunForm();
}
function sunOff() { sunStop(); const v = S.viewer; if (v && v.walk) v.setWalk(false); if (v && v.setDaylight) v.setDaylight(null); SUN.on = false; if (v) solidApply(); sunForm(); }
function sunForm() {
  const N = sunNorth(), f = (N.yb + 180) % 360; $('#sun-hour').value = SUN.hour; $('#sun-time').textContent = sunHM(SUN.hour); $('#sun-date').value = SUN.date || sunToday(); $('#sun-sky').value = SUN.sky; $('#sun-lamp').checked = SUN.lamp;
  $('#sun-lamp').disabled = !!(S.viewer && S.viewer.day && S.viewer.day.nLamp === 0); $('#sun-front').value = String(Math.round(f / 45) % 8 * 45); if (document.activeElement !== $('#sun-deg')) $('#sun-deg').value = +f.toFixed(1);
  if (S.viewer && S.viewer.house) { $('#house-hour').value = SUN.on ? SUN.hour : S.viewer.house.o.hour; houseTime(); } $('#sun-off').hidden = !SUN.on; $('#sun-room').hidden = !(SUN.rooms || []).length; $('#sun-comp').hidden = !SUN.on; sunLabel();
  $('#sun-north').innerHTML = N.from === 'model' ? `ทิศเหนือตามแบบ: ${esc(N.src || '')}` : N.from === 'user' ? 'ทิศที่ตั้งเอง เก็บไว้กับงาน BOQ นี้ <a class="pk-link" id="sun-reset">ใช้ค่าเดิมของโมเดล</a>' : '<span class="ss-warn">โมเดลนี้ไม่มีทิศเหนือ ตอนนี้สมมติให้ด้านหน้าหันทิศใต้ เลือกทิศจริงก่อนดูแสง</span>';
  const r = $('#sun-reset'); if (r) r.onclick = () => { delete S.boq.north; autosave(); sunApply(); };
}
const sunWord = lx => lx < 20 ? 'มืด' : lx < 100 ? 'สลัว' : lx < 300 ? 'พอเดินและใช้งานทั่วไป' : lx < 750 ? 'อ่านหนังสือได้สบาย' : lx < 5000 ? 'สว่าง' : 'สว่างจ้า';
function sunLabel() {
  const v = S.viewer, D = v && v.day, box = $('#sun-label'); if (!D) { box.textContent = 'เลื่อนเวลาเพื่อดูแดดและเงาจริงตามวันและทิศของอาคาร'; return; }
  const p = D.pos, r = SunPos.riseSet(SUN.date), N = sunNorth(); let t = p.alt > 0 ? `ดวงอาทิตย์อยู่ทางทิศ${SunPos.dirName(p.az)} สูง ${p.alt.toFixed(0)}°` : p.alt > -6 ? 'ฟ้าสลัว ดวงอาทิตย์อยู่ใต้ขอบฟ้า' : 'กลางคืน';
  t += ` · ขึ้น ${sunHM(r.rise)} ตก ${sunHM(r.set)}`; if (N.from === 'none') t += ' · <span class="ss-warn">ยังไม่ได้ตั้งทิศเหนือ</span>';
  if (v.walk) { const lx = v.luxHere(); if (lx !== null && D.up) { const q = lx < 10 ? Math.round(lx) : +lx.toPrecision(lx < 1000 ? 1 : 2); t += `<br><b>ตรงที่ยืน ${lx < 1 ? 'น้อยกว่า 1' : 'ราว ' + q.toLocaleString('en-US')} ลักซ์</b> (${sunWord(lx)} · ค่าประมาณ)`; } }
  if (D.busy) t += '<br>กำลังคำนวณแสงในห้อง…'; else if (D.failed || !v.renderer.capabilities.isWebGL2) t += '<br><span class="ss-warn">เครื่องนี้คำนวณแสงในห้องไม่ได้ แสดงเฉพาะแดดและเงา</span>';
  box.innerHTML = t;
}
function walkUi(on) {
  $('#stage').classList.toggle('walking', on); $('#walk-ui').hidden = !on; $('#sun-walk').textContent = on ? 'เลิกเดิน' : 'เดินชม'; $('#sun-walk').classList.toggle('primary', !on);
  if (!on) { sunLabel(); return; } const touch = matchMedia('(pointer: coarse)').matches; $('#walk-joy').hidden = !touch;
  const tip = $('#walk-tip'); tip.textContent = touch ? 'ปุ่มกลมซ้าย = เดิน · ลากจอ = หันมอง · แตะพื้น = เดินไปจุดนั้น' : 'W A S D หรือลูกศร = เดิน · ลากเมาส์ = หันมอง · คลิกพื้น = เดินไปจุดนั้น · Shift = เร็ว · Esc = เลิก';
  tip.classList.add('on'); clearTimeout(SUN.tip); SUN.tip = setTimeout(() => tip.classList.remove('on'), 7000);
}
function walkStart(at, look) {
  if (!S.viewer || !S.model) return toast('เปิดโมเดลก่อน'); if (!SUN.on) sunApply(); const v = S.viewer; if (v.scope) { S.scopeKey = ''; v.setScope(null); buildScope(); } if (CLIP.c !== null) setClip(null);
  showPick(null); v.setWalk(true, at, look); setDock('sun'); $('#sun-opt').open = false; $('#stage').classList.add('collapsed'); sunLabel();
}
function sunStop() { clearInterval(SUN.timer); SUN.timer = null; $('#sun-play').textContent = '» เล่น'; }
function sunPlay() {   // เล่นตั้งแต่ก่อนพระอาทิตย์ขึ้นถึงหลังตก ราว 20 วินาที
  if (SUN.timer) return sunStop(); if (!S.model) return toast('เปิดโมเดลก่อน'); const r = SunPos.riseSet(SUN.date || sunToday()), a = r.rise - 0.5, b = r.set + 0.7; if (SUN.hour < a || SUN.hour >= b - 0.05) SUN.hour = a;
  $('#sun-play').textContent = '‖ หยุด'; SUN.timer = setInterval(() => { SUN.hour += (b - a) / 200; if (SUN.hour >= b) { SUN.hour = b; sunApply(); return sunStop(); } sunApply(); }, 100);
}
function sunModel() {   // โมเดลใหม่: รายชื่อห้อง + ทิศ (เรียกจาก buildLayers)
  const R = SUN.rooms = sunRooms(); $('#sun-room').innerHTML = '<option value="">หน้าอาคาร</option>' + R.map((r, i) => `<option value="${i}">${esc(r.name)}</option>`).join(''); if (SUN.on) sunApply(); else sunForm();
}
(() => {
  const pick = () => { const r = (SUN.rooms || [])[$('#sun-room').value === '' ? -1 : +$('#sun-room').value]; return r ? [r.at] : []; };
  $('#sun-front').innerHTML = [0, 45, 90, 135, 180, 225, 270, 315].map(b => `<option value="${b}">${SunPos.dirName(b)}</option>`).join('');
  $('#dock-sun').addEventListener('click', () => { if (!SUN.on && S.model) sunApply(); });
  $('#sun-hour').oninput = e => { sunStop(); SUN.hour = +e.target.value; sunApply(); }; $('#sun-play').onclick = sunPlay; $('#sun-off').onclick = sunOff;
  $('#sun-date').onchange = e => { if (e.target.value) { SUN.date = e.target.value; sunApply(); } };
  $('#sun-day').onchange = e => { const v = e.target.value; if (!v) return; SUN.date = v === 'now' ? sunToday() : `${sunToday().slice(0, 4)}-${v}`; e.target.value = ''; sunApply(); };
  $('#sun-sky').onchange = e => { SUN.sky = e.target.value; sunApply(); }; $('#sun-lamp').onchange = e => { SUN.lamp = e.target.checked; sunApply(); if (S.viewer) S.viewer.repaint(); };
  const setFront = f => { if (!S.model || !Number.isFinite(f)) return; S.boq.north = ((f + 180) % 360 + 360) % 360; autosave(); sunApply(); };
  $('#sun-front').onchange = e => setFront(+e.target.value); $('#sun-deg').onchange = e => setFront(parseFloat(e.target.value));
  $('#sun-walk').onclick = () => { if (S.viewer && S.viewer.walk) S.viewer.setWalk(false); else walkStart(...pick()); }; $('#walk-exit').onclick = () => S.viewer && S.viewer.setWalk(false);
  $('#sun-room').onchange = () => walkStart(...pick()); $('#b-walk').onclick = () => walkStart(...pick());
  const J = $('#walk-joy'), K = J.firstElementChild; let id = null; const mv = e => { const r = J.getBoundingClientRect(), R = r.width / 2, x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R, l = Math.max(1, Math.hypot(x, y)), W = S.viewer && S.viewer.walk; if (W) W.joy = [x / l, y / l]; K.style.transform = `translate(${x / l * R * 0.6}px,${y / l * R * 0.6}px)`; };
  const up = e => { if (e.pointerId !== id) return; id = null; K.style.transform = ''; const W = S.viewer && S.viewer.walk; if (W) W.joy = [0, 0]; };
  J.addEventListener('pointerdown', e => { id = e.pointerId; J.setPointerCapture(id); mv(e); e.preventDefault(); }); J.addEventListener('pointermove', e => { if (e.pointerId === id) mv(e); }); ['pointerup', 'pointercancel'].forEach(k => J.addEventListener(k, up));
  setInterval(() => { const v = S.viewer; if (!v || !v.day || !v.el.offsetParent) return; if (v.walk) sunLabel(); }, 500);
  const spin = () => { requestAnimationFrame(spin); const v = S.viewer; if (!v || !v.day || !v.el.offsetParent) return; const d = v.camera.getWorldDirection(SUN.v = SUN.v || new THREE.Vector3()), up = Math.abs(d.y) > 0.98 ? 0 : Math.atan2(d.x, -d.z) * 180 / Math.PI; $('#sun-comp').firstElementChild.style.transform = `rotate(${-(up + sunNorth().yb)}deg)`; }; spin();
  $('#b-sun').onclick = () => $('#dock-sun').click();
  if (S.viewer && S.model) sunModel();
})();

#!/usr/bin/env python3
"""ท11 Step 5 ส่วนที่ 2 ไฟฟ้า + แจ้งเหตุเพลิงไหม้: python3 build5b.py <s5a.bm.json> <out>  (หน่วยเมตร)
ตำแหน่งจากเวกเตอร์ใน E.2.01–E.2.05 · กลุ่มสวิตช์จากตัวอักษรข้างโคม · ท่อร้อยสาย: เหนือฝ้า/เหนือหลังคาน ตรง หักน้อย
ลงอุปกรณ์แนวดิ่งในผนัง · เลือกแนวที่ไม่ชนโครงสร้างจากการลองหลายแนวแล้วนับระยะชน (hit)"""
import json, sys, math, collections
import numpy as np
m = json.load(open(sys.argv[1], encoding='utf-8')); m.pop('quantities', None)
FD, AS = 'from_drawing', 'assumed'
R3 = lambda v: round(float(v) + 0.0, 3)
N = {n['id']: (n['x'], n['y'], n['z']) for n in m['nodes']}; SEC = {s['id']: s for s in m['sections']}
RAD = .012
# ---------------------------------------------------------------- โครงสร้าง/ท่อที่ต้องหลบ
BX, SG, SGR = [], [], []            # กล่อง (คสล.) · แกนชิ้นเหล็ก + ท่อน้ำ
for b in m['members']:
    p, q = N[b['i']], N[b['j']]; s = SEC.get(b['section'], {}); d = s.get('dims') or {}
    w = s.get('b') or d.get('b') or .1; h = s.get('h') or d.get('h') or .1
    if b['type'] in ('rafter', 'steel_beam', 'steel_column', 'purlin'): SG.append((p, q)); SGR.append(max(w, h) / 2 + .005 if b['type'] != 'steel_column' else .055); continue
    if abs(p[0] - q[0]) + abs(p[1] - q[1]) < 1e-6: lo, hi = (p[0] - w / 2, p[1] - h / 2, min(p[2], q[2])), (p[0] + w / 2, p[1] + h / 2, max(p[2], q[2]))
    else:
        hz = abs(p[0] - q[0]) > abs(p[1] - q[1])
        lo = (min(p[0], q[0]) - (0 if hz else w / 2), min(p[1], q[1]) - (w / 2 if hz else 0), min(p[2], q[2]) - h)
        hi = (max(p[0], q[0]) + (0 if hz else w / 2), max(p[1], q[1]) + (w / 2 if hz else 0), max(p[2], q[2]))
    BX.append((lo, hi, b['type']))
OD = {'1/2"': .022, '3/4"': .026, '1"': .034, '1-1/4"': .042, '1-1/2"': .048, '2"': .060, '3"': .089, '4"': .114, '6"': .165}
for p in m['mep']['plumbing']['pipes']:
    for a, b in zip(p['pts'], p['pts'][1:]): SG.append((a, b)); SGR.append(OD.get(p['dia'], .05) / 2 + .005)
LINT = np.array([b[2] == 'lintel' for b in BX]); LO = np.array([b[0] for b in BX]) - RAD + .002; HI = np.array([b[1] for b in BX]) + RAD - .002
SA = np.array([s[0] for s in SG], float); SB = np.array([s[1] for s in SG], float); SR = np.array(SGR) + RAD; SD = SB - SA; SL2 = np.maximum((SD ** 2).sum(1), 1e-9)
def hit(pts, lint=True):
    """ระยะที่แนวท่อร้อยสายอยู่ในเนื้อโครงสร้าง/ท่อน้ำ (ม.) · ทับหลัง/คานเอ็นคิดเบาเพราะผ่านด้วยปลอก"""
    tot = 0.
    for a, b in zip(pts, pts[1:]):
        L = math.dist(a, b)
        if L < 1e-6: continue
        n = max(2, int(L / .04)); t = np.linspace(0, 1, n + 1)[:, None]; Q = np.array(a) + (np.array(b) - np.array(a)) * t
        ins = ((Q[:, None] > LO) & (Q[:, None] < HI)).all(2); hv = (ins & ~LINT).any(1)
        tt = np.clip(((Q[:, None] - SA) * SD).sum(2) / SL2, 0, 1); dd = np.linalg.norm(Q[:, None] - (SA + tt[:, :, None] * SD), axis=2); hv |= (dd < SR).any(1)
        tot += hv.sum() * L / n + .2 * (ins & LINT).any(1).sum() * L / n * (1 if lint else 0)
    return tot
# ---------------------------------------------------------------- ห้อง ฝ้า ผนัง
FL = [f for f in m['finishes'] if f.get('kind') == 'floor']; CL = [f for f in m['finishes'] if f.get('kind') == 'ceiling']
def inside(P, x, y):
    c = False
    for (x1, y1), (x2, y2) in zip(P, P[1:] + P[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c
def floor(x, y):
    for f in FL:
        if f.get('polygon') and inside(f['polygon'], x, y): return f['room'], f['z']
        for r in f.get('rects') or []:
            if r[0] <= x <= r[2] and r[1] <= y <= r[3]: return f['room'], f['z']
    return 'ภายนอกอาคาร', None
def ceil(x, y):
    return min([f['z'] for f in CL if not f['id'].startswith('CL-EV') for r in f.get('rects') or [] if r[0] - .06 <= x <= r[2] + .06 and r[1] - .06 <= y <= r[3] + .06] or [4.0])
OPT = m['opening_types']; OPN = collections.defaultdict(list)
for o in m['openings']: OPN[o['wall']].append(o)
WL = [w for w in m['walls'] if w['kind'] in ('aac', 'brick_mon', 'brick', 'gypsum') or w['kind'][:4] in ('gyps', 'bric')]
WL = [w for w in WL if w['bottom'] < 1.2 and w['top'] - w['bottom'] > 2]
def snap(x, y, z, span=0., wall=None, side=None, maxd=1.6):
    """จุดบนผิวผนังใกล้สัญลักษณ์: คืน (x, y ผิว, ทิศหันออก, ผนัง, ศูนย์ผนัง) เลี่ยงช่องเปิด เสาเอ็น เสา"""
    best = None
    for w in WL:
        if wall and w['id'] != wall: continue
        a, b = w['path'][0], w['path'][-1]; H = abs(a[1] - b[1]) < .01; L = math.dist(a, b); k = 0 if H else 1
        u0 = min(a[k], b[k]); c = a[1 - k]; pu, pv = (x, y) if H else (y, x)
        sgn = side or (1 if pv > c else -1)
        ue = min(max(pu, u0 + .08), u0 + L - .08 - span)
        dst = math.hypot(pu - ue, pv - c)
        if dst > maxd or (best and dst > best[0] + .6): continue
        bad = []
        for o in OPN[w['id']]:
            t = OPT[o['type']]; at = o['at']; s0 = at if a[k] < b[k] else L - at; sill = o.get('sill', t.get('sill', 0)) or 0
            if w['bottom'] + sill - .1 < z < w['bottom'] + sill + t['h'] + .1: bad.append((u0 + s0 - t['w'] / 2 - .1, u0 + s0 + t['w'] / 2 + .1))
        for d in range(0, 240):
            ok = None
            for q in ((ue + d * .02, ue - d * .02) if d else (ue,)):
                if q < u0 + .06 or q + span > u0 + L - .06 or any(l < q + span and q < h for l, h in bad): continue
                P = (q, c) if H else (c, q)
                if span == 0 and hit([(P[0], P[1], z), (P[0], P[1], 3.95)], False) > .05: continue
                ok = q; break
            if ok is not None:
                D = math.hypot(pu - ok, pv - c)
                if not best or D < best[0]: best = (D, w, H, ok, c, sgn)
                break
    D, w, H, u, c, sgn = best; f = c + sgn * (w['t'] / 2 + .002)
    return ((u, f) if H else (f, u)), (90 if sgn > 0 else 270) if H else (0 if sgn > 0 else 180), w, ((u, c) if H else (c, u)), D
# ---------------------------------------------------------------- ชนิดจุด วงจร ตู้
S1, S2, S3, S4, S5, SS = 'E.2.01', 'E.2.02', 'E.2.03', 'E.2.04', 'E.2.05', 'E.1.01 ตารางโหลด/ไดอะแกรมเส้นเดียว'
PT = {'L22': {'kind': 'light', 'desc': 'โคมไฟ LED T8 2x22W. พร้อมโครงตะแกรง แบบฝังฝ้า', 'dims': [1.2, .3, .08]},
      'L10': {'kind': 'light', 'desc': 'โคมไฟ LED T8 2x10W. พร้อมโครงตะแกรง แบบฝังฝ้า', 'dims': [.6, .3, .08]},
      'EF': {'kind': 'fan', 'desc': 'พัดลมดูดอากาศชนิดฝังฝ้า ขนาด 8"x8" มอก.', 'dims': [.3, .3, .1]},
      'CF': {'kind': 'fan', 'desc': 'พัดลมเพดานแบบแมลงปอ 48" มอก.', 'dims': [1.2, 1.2, .35]},
      'S': {'kind': 'switch', 'desc': 'สวิตช์เปิด-ปิด 1 ทาง', 'dims': [.07, .02, .12]},
      'SF': {'kind': 'switch', 'desc': 'สวิตช์พัดลม 3 ระดับ มอก.', 'dims': [.07, .02, .12]},
      'R': {'kind': 'outlet', 'desc': 'เต้ารับคู่มีกราวด์และม่านนิรภัย มอก.', 'dims': [.07, .02, .12]},
      'RWP': {'kind': 'outlet', 'desc': 'เต้ารับคู่มีกราวด์และม่านนิรภัย มอก. แบบฝาปิดกันน้ำ', 'dims': [.12, .05, .12]},
      'EM': {'kind': 'lamp', 'desc': 'โคมไฟฉุกเฉิน Emergency light สำรองไฟ 3 ชม. มอก.', 'dims': [.3, .1, .25]},
      'SD': {'kind': 'bell', 'desc': 'อุปกรณ์ตรวจจับควันไฟ', 'dims': [.1, .1, .05]}, 'MS': {'kind': 'bell', 'desc': 'สวิตช์แจ้งเหตุไฟไหม้', 'dims': [.1, .05, .1]},
      'BL': {'kind': 'bell', 'desc': 'กระดิ่งแจ้งเตือนไฟไหม้', 'dims': [.15, .06, .15]},
      'PMP': {'kind': 'pump', 'desc': 'จุดต่อไฟ Booster pump 3 เฟส', 'dims': [.1, .1, .1]}}
CIR, PTS, CON, BOX = [], [], [], []
def C(i, desc, br, ws, n=2, g=0, gs=None, st=FD, note='', panel='LPAN', src=SS):
    d = {'id': i, 'panel': panel, 'desc': desc, 'breaker': br, 'wire_size': ws, 'conductors': n, 'status': st, 'src': src}
    if g: d.update(ground=g, ground_size=gs or ws)
    if note: d['note'] = note
    CIR.append(d)
for i in (1, 2, 3, 4): C(f'L{i}', f'แสงสว่าง LPAN-{i}', '16A 1P', 2.5)
for i in (5, 6, 7, 8, 9): C(f'P{i}', f'เต้ารับ LPAN-{i}', '20A 1P', 4, g=1, gs=2.5)
for i in (10, 11, 12, 13): C(f'F{i}', f'พัดลมเพดาน LPAN-{i}', '16A 1P', 2.5, g=1, gs=2.5)
C('E15', 'ไฟฉุกเฉิน LPAN-15', '16A 1P', 2.5, note='**มาร์ก:** แปลน E.2.03 เขียน LPAN-8 แต่ตารางโหลดวงจร 8 เป็นเต้ารับ ไฟฉุกเฉินอยู่วงจร 15')
C('E17', 'ไฟฉุกเฉิน LPAN-17', '16A 1P', 2.5, note='**มาร์ก:** แปลน E.2.03 เขียน LPAN-9 แต่ตารางโหลดวงจร 9 เป็นเต้ารับ ไฟฉุกเฉินอยู่วงจร 17')
C('B20', 'Booster pump LPAN-20', '20A 3P', 4, n=4, g=1, gs=2.5)
for z in ('DZ-01', 'DZ-02', 'DZ-03'): C(z, 'แจ้งเหตุเพลิงไหม้ โซน ' + z, '-', 1.5, panel='FCP', src=S5)
C('BZ-02', 'กระดิ่งแจ้งเหตุ โซน BZ-02', '-', 2.5, panel='FCP', src=S5, note='สายในแบบเป็นชนิดทนไฟ FRC 2x2.5 ในท่อ EMT 3/4" · ระบบถอดปริมาณใช้ชนิดสายเดียวทั้งโครงการ แถวนี้จึงขึ้นชื่อ IEC 01')
ZL = {c['id']: 4.53 + .03 * k for k, c in enumerate(CIR)}
PANZ = 1.0 + 1.5
# ---------------------------------------------------------------- เดินท่อ
cnt = collections.Counter()
def con(cid, pts, conduit=None, st=FD, note=''):
    out = []
    for p in pts:
        q = [R3(v) for v in p]
        if not out or math.dist(q, out[-1]) > .002: out.append(q)
    if len(out) < 2: return
    cnt[cid] += 1; d = {'id': f'EC-{cid}-{cnt[cid]:02d}', 'circuit': cid, 'pts': out, 'status': st, 'src': 'แนวจัดตามกติกา (แบบเขียนเฉพาะการคุม)'}
    if conduit: d['conduit'] = conduit
    if note: d['note'] = note
    CON.append(d)
def box(p, kind, note=''):
    q = [R3(v) for v in p]
    if any(math.dist(b['xyz'], q) < .05 for b in BOX): return
    BOX.append({'id': f'EB-{len(BOX) + 1:03d}', 'xyz': q, 'kind': kind, 'status': AS, **({'note': note} if note else {})})
def link(a, b):
    """แนวราบ a → b ระดับเดียวกัน: L สองแบบ แล้วแบบ Z เยื้อง เลือกที่ไม่ชนและหักน้อย"""
    z = a[2]; c = []
    if abs(a[0] - b[0]) < .02 or abs(a[1] - b[1]) < .02: c.append([a, b])
    c += [[a, (b[0], a[1], z), b], [a, (a[0], b[1], z), b]]
    best = min(c, key=lambda p: hit(p) * 10 + len(p) * .01)
    if hit(best) < .005: return best
    for d in (.15, -.15, .3, -.3, .5, -.5, .8, -.8, 1.2, -1.2):
        for o in (a, b):
            c.append([a, (o[0] + d, a[1], z), (o[0] + d, b[1], z), b]); c.append([a, (a[0], o[1] + d, z), (b[0], o[1] + d, z), b])
            for e in (.2, -.2, .45, -.45): c.append([a, (a[0], a[1] + d, z), (b[0] + e, a[1] + d, z), (b[0] + e, b[1], z), b]); c.append([a, (a[0] + d, a[1], z), (a[0] + d, b[1] + e, z), (b[0], b[1] + e, z), b])
    return min(c, key=lambda p: hit(p) * 10 + len(p) * .01 + sum(math.dist(u, v) for u, v in zip(p, p[1:])) * .002)
def tree(cid, root, pts, conduit=None, st=FD):
    """ต้นไม้ทางสั้นสุดตามแนวฉาก จาก root ไปทุกจุด"""
    done, left = [root], [p for p in pts if math.dist(p, root) > .05]
    while left:
        a, b = min(((a, b) for a in done for b in left), key=lambda t: abs(t[0][0] - t[1][0]) + abs(t[0][1] - t[1][1]))
        con(cid, link(a, b), conduit, st); done.append(b); left.remove(b)
def riser(cid, P, rot, w, cen, Z, conduit=None, st=FD, base=None):
    """จากกล่องที่ผิวผนัง ขึ้นในผนัง → ใต้ท้องคาน/เหนือฝ้า เบี่ยงข้างคาน → ขึ้นถึงระดับเดินท่อ · คืนจุดบน"""
    x, y, z = P; a = [(x, y, z), (cen[0], cen[1], z)]
    n = {0: (1, 0), 90: (0, 1), 180: (-1, 0), 270: (0, -1)}[rot]; zc = min(ceil(x + n[0] * .3, y + n[1] * .3), 4.0)
    c = [a + [(cen[0], cen[1], Z)]]
    for zz in ((3.985,) if zc > 3.9 else (3.9, 3.7, zc + .08)):
        for d in (.115, .14, .18, .24):
            for s in (1, -1):
                q = (cen[0] + n[0] * d * s, cen[1] + n[1] * d * s)
                if s < 0 and ceil(cen[0] + n[0] * -.3, cen[1] + n[1] * -.3) > 3.9 and zz < 3.98: continue
                c.append(a + [(cen[0], cen[1], zz), (q[0], q[1], zz), (q[0], q[1], Z)])
    b = min(c, key=lambda p: hit(p) * 10 + len(p) * .01 + abs(p[-1][0] - cen[0]) * .1 + abs(p[-1][1] - cen[1]) * .1)
    con(cid, b, conduit, st); top = b[-1]; box(top, 'pull', 'กล่องพักสายเหนือฝ้า'); return top
UB = []
def drop(cid, x, y, zc, pid, conduit=None):
    """กล่องเหนือฝ้า → อุปกรณ์ที่ฝ้า · อุปกรณ์อยู่ใต้ท้องคาน = ลงข้างคานแล้วเข้าตัวอุปกรณ์ · คืนกล่อง"""
    Z = ZL[cid]; c = [[(x, y, Z), (x, y, zc)]]
    if hit(c[0]) > .01:
        for d in (.05, .1, .15, .2, .25, .3): c += [[(x + a * d, y + b * d, Z), (x + a * d, y + b * d, zc - .015), (x, y, zc - .015)] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))]
        if hit(c[0]) > .3: UB.append(pid)
    p = min(c, key=lambda q: hit(q) * 10 + math.dist(q[0], (x, y, Z)) * .1); con(cid, p, conduit); box(p[0], 'lamp'); return p[0]
def P_(i, t, xyz, cid, src, rot=None, st=FD, note='', **kw):
    d = {'id': i, 'type': t, 'xyz': [R3(v) for v in xyz], 'circuit': cid, 'room': floor(xyz[0], xyz[1])[0], 'src': src, 'status': st}
    if rot is not None: d['rot'] = rot
    if note: d['note'] = note
    d.update(kw); PTS.append(d); return d
MOVED = []
def wallpt(i, t, x, y, h, cid, src, **kw):
    rm, fz = floor(x, y); fz = fz if fz is not None else 1.0
    P, rot, w, cen, D = snap(x, y, fz + h, **{k: kw.pop(k) for k in ('wall', 'side', 'maxd') if k in kw})
    n = {0: (1, 0), 90: (0, 1), 180: (-1, 0), 270: (0, -1)}[rot]; r2, f2 = floor(P[0] + n[0] * .2, P[1] + n[1] * .2); f2 = f2 if f2 is not None else 1.0
    along = abs(P[0] - x) if rot in (90, 270) else abs(P[1] - y)
    if along > .15: MOVED.append((i, r2, w['id'], round(along, 2)))
    d = P_(i, t, (P[0], P[1], f2 + h), cid, src, rot, **kw); d['room'] = r2; return d, w, cen
# ตู้
PX, PY = 10.302, 9.10
panels = [{'id': 'LPAN', 'xyz': [PX, PY, 2.5], 'rot': 0, 'ways': 24, 'main': '50AT/100AF 3P', 'phase': 3, 'set': 1, 'status': FD, 'src': 'E.1.01, E.2.01',
           'desc': 'ตู้โหลดเซ็นเตอร์ 3 เฟส 4 สาย 24 ช่อง IC 25 kA', 'note': 'ที่ผนังห้องเก็บของด้านพื้นที่นั่งเล่น ชั้น 1 (+1.00) GL 3–4 / C–D · ระดับติดตั้ง +1.50 จากพื้นเป็นค่าสมมติ · **มาร์ก:** E.2.01 มีคำว่า MDB ใกล้ตู้ แต่ไดอะแกรมมีตู้ LPAN ตู้เดียว'},
          {'id': 'FCP', 'xyz': [PX, 8.2, 2.5], 'rot': 0, 'phase': 1, 'set': 1, 'status': AS, 'src': S5, 'desc': 'ตู้ควบคุมระบบแจ้งเหตุเพลิงไหม้ (FCP) พร้อมตู้แสดงจุดเกิดเหตุ (ANN)',
           'note': 'มีในตารางสัญลักษณ์ E.2.05 แต่ไม่มีตำแหน่งในแปลน วางข้างตู้ LPAN ไว้ก่อน'}]
cenP = (10.25, PY); PTOP = {}
def ptop(cid, conduit=None):
    if cid in PTOP: return PTOP[cid]
    k = len(PTOP); y = (PY - .14 + .035 * (k % 9)) if not cid[1] == 'Z' else 8.12 + .05 * k % .2
    z = ZL[cid]; pz = 2.5; best = None
    for d in (0, .115, .14, -.115, -.14):
        p = [(PX, y, pz), (10.25, y, pz), (10.25, y, 3.985), (10.25 + d, y, 3.985), (10.25 + d, y, z)] if d else [(PX, y, pz), (10.25, y, pz), (10.25, y, z)]
        h = hit(p); best = (h, p) if best is None or h < best[0] - .005 else best
    con(cid, [(PX, PY if cid[1] != 'Z' else 8.2, pz)] + best[1], conduit); PTOP[cid] = best[1][-1]; return PTOP[cid]
# ---------------------------------------------------------------- E.2.01 แสงสว่าง
L22 = []
for x in (1.71, 5.11, 8.51, 11.91): L22 += [(x, y, 0, 'CR1') for y in (.83, 2.43, 4.05, 5.63)] + [(x, y, 0, 'CR2') for y in (11.80, 13.40, 14.84 if x in (5.11, 8.51) else 15.02, 16.60)]
for x in (16.70, 20.10, 23.50, 26.90): L22 += [(x, y, 0, 'CR3') for y in (9.50, 11.10, 12.72, 14.30)] + [(x, y, 0, 'CR4') for y in (18.48, 20.08, 21.70, 23.28)]
for x in (32.70, 36.10, 39.50, 42.90): L22 += [(x, y, 0, 'CR5') for y in (9.50, 11.10, 12.72, 14.30)] + [(x, y, 0, 'CR6') for y in (18.50, 20.10, 21.72, 23.30)]
for x in (47.70, 51.10, 54.50, 57.90): L22 += [(x, y, 0, 'CR7') for y in (.83, 2.43, 4.05, 5.63)] + [(x, y, 0, 'CR8') for y in (11.80, 13.40, 15.02, 16.60)]
L22 += [(x, y, 0, 'WT') for x in (16.48, 19.88, 23.28, 26.68, 32.48, 35.88, 39.28, 42.68) for y in (1.57, 4.78)]
L22 += [(x, 10.26, 0, 'c') for x in (1.71, 5.11, 9.51)] + [(x, 18.10, 0, 'c') for x in (1.94, 6.49, 10.85)] + [(11.95, 8.20, 90, 'c')]
L22 += [(13.82, y, 90, 'c') for y in (1.54, 4.86, 12.57, 15.89, 19.07)] + [(29.40, y, 90, 'c') for y in (10.27, 13.58, 19.07, 22.38)] + [(44.82, y, 90, 'c') for y in (1.54, 4.86, 10.27, 13.58, 19.07, 22.38)]
L22 += [(x, y, 0, 'c') for x in (18.03, 24.43, 34.03, 40.42) for y in (7.55, 16.35)] + [(47.97, 10.25, 0, 'c'), (51.37, 10.25, 0, 'c'), (55.76, 10.25, 0, 'c'), (52.66, 18.05, 0, 'c'), (56.57, 20.25, 0, 'c'), (56.61, 18.46, 0, 'c')]
L10 = [(.95, 19.62, 0), (2.78, 19.62, 0), (6.1, 19.68, 0), (7.75, 19.68, 0), (9.4, 20.47, 0), (11.7, 20.9, 0), (11.45, 19.65, 0), (10.35, 22.65, 0), (13.35, 22.7, 0), (.95, 8.37, 0), (2.62, 8.37, 0), (6.2, 8.44, 0), (7.85, 8.44, 0), (9.41, 8.05, 90), (4.3, 7.45, 0),
       (46.9, 19.6, 0), (48.55, 19.6, 0), (50.3, 20.05, 90), (52.15, 19.65, 0), (53.85, 19.65, 0), (46.9, 8.05, 0), (48.6, 8.05, 0), (50.8, 8.45, 0), (52.5, 8.45, 0), (54.3, 7.47, 0), (56.2, 8.53, 0), (57.9, 8.53, 0)]
EFS = [(.75, 21.35), (3.44, 6.80), (8.37, 6.80), (8.37, 18.97), (8.94, 6.65), (10.01, 21.43), (10.49, 21.43), (46.23, 19.34), (48.80, 6.73), (53.21, 6.97), (54.42, 19.34), (55.39, 7.03)]
LAMP = {}
for k, (x, y, r, g) in enumerate(sorted(L22, key=lambda t: (t[3], t[0], t[1])), 1): LAMP[(x, y)] = P_(f'L22-{k:03d}', 'L22', (x, y, ceil(x, y)), None, S1, r)
for k, (x, y, r) in enumerate(L10, 1): LAMP[(x, y)] = P_(f'L10-{k:02d}', 'L10', (x, y, ceil(x, y)), None, S1, r, note='ตำแหน่งอ่านจากภาพเวกเตอร์ ±5 ซม.')
for k, (x, y) in enumerate(EFS, 1): LAMP[(x, y)] = P_(f'EF-{k:02d}', 'EF', (x, y, ceil(x, y)), None, S1, 0)
def grid(xs, ys): return [q for q in LAMP if q[0] in xs and any(abs(q[1] - y) < .2 for y in ys) and LAMP[q]['type'] == 'L22']
r1, r2, r3, r6 = (.83, 2.43, 4.05, 5.63), (11.80, 13.40, 15.02, 16.60), (9.50, 11.10, 12.72, 14.30), (18.49, 20.09, 21.71, 23.29)
WX, CX, DX, EX = (1.71, 5.11, 8.51, 11.91), (16.70, 20.10, 23.50, 26.90), (32.70, 36.10, 39.50, 42.90), (47.70, 51.10, 54.50, 57.90)
SW = [('W', 1, (3.96, 18.92), [('', [(.95, 19.62), (2.78, 19.62), (.75, 21.35)])]), ('W', 1, (4.71, 18.92), [('', [(6.1, 19.68), (7.75, 19.68), (8.37, 18.97)])]),
      ('W', 1, (9.99, 18.83), [('', [(9.4, 20.47), (10.01, 21.43)])]), ('W', 1, (12.61, 18.83), [('', [(11.45, 19.65), (11.7, 20.9), (10.49, 21.43)])]),
      ('W', 1, (12.61, 17.75), [('', [(1.94, 18.10), (6.49, 18.10), (10.85, 18.10)])]), ('W', 1, (14.73, 21.94), [('', [(10.35, 22.65), (13.35, 22.7)])]),
      ('W', 1, (3.48, 9.12), [('', [(.95, 8.37), (2.62, 8.37), (3.44, 6.80)])]), ('W', 1, (5.19, 9.12), [('', [(6.2, 8.44), (7.85, 8.44), (8.37, 6.80)])]), ('W', 1, (8.94, 9.12), [('', [(9.41, 8.05), (8.94, 6.65)])]),
      ('W', 1, (10.62, 9.86), [('a', [(1.71, 10.26), (5.11, 10.26), (9.51, 10.26), (4.3, 7.45)]), ('b', [(13.82, 12.57), (13.82, 15.89), (13.82, 19.07)])]),
      ('W', 1, (11.81, 11.23), [('a', grid(WX[:2], r2)), ('b', grid(WX[2:], r2[:1])), ('c', grid(WX[2:], r2[1:]))]), ('W', 1, (11.91, 6.14), [('x', grid(WX[:2], r1)), ('y', grid(WX[2:], r1[3:])), ('z', grid(WX[2:], r1[:3]))]),
      ('C', 2, (26.91, 14.94), [('a', grid(CX[:2], r3)), ('b', grid(CX[2:], r3[3:])), ('c', grid(CX[2:], r3[:3]))]), ('C', 2, (27.10, 17.78), [('m', grid(CX[:2], r6)), ('n', grid(CX[2:], r6[:1])), ('o', grid(CX[2:], r6[1:]))]),
      ('C', 2, (26.93, 17.07), [('i', [(x, 16.35) for x in (18.03, 24.43, 34.03, 40.42)]), ('j', [(29.40, 19.07), (29.40, 22.38)])]),
      ('C', 2, (27.49, 8.36), [('e', [(11.95, 8.20), (13.82, 1.54), (13.82, 4.86)] + [(x, 7.55) for x in (18.03, 24.43, 34.03, 40.42)]), ('f', [(29.40, 10.27), (29.40, 13.58)] + [(x, y) for x in (16.48, 19.88, 23.28, 26.68, 32.48, 35.88, 39.28, 42.68) for y in (1.57, 4.78)])]),
      ('D', 3, (32.01, 14.94), [('x', grid(DX[:2], r3[:3])), ('y', grid(DX[:2], r3[3:])), ('z', grid(DX[2:], r3))]), ('D', 3, (31.72, 17.78), [('x', grid(DX[:2], r6[1:])), ('y', grid(DX[:2], r6[:1])), ('z', grid(DX[2:], r6))]),
      ('D', 3, (43.50, 17.12), [('', [(44.82, 19.07), (44.82, 22.38), (52.66, 18.05)])]), ('D', 3, (43.52, 8.36), [('', [(44.82, y) for y in (1.54, 4.86, 10.27, 13.58)])]),
      ('E', 4, (47.01, 11.23), [('x', grid(EX[:2], r2[1:])), ('y', grid(EX[:2], r2[:1])), ('z', grid(EX[2:], r2))]), ('E', 4, (47.70, 6.14), [('a', grid(EX[:2], r1[:3])), ('b', grid(EX[:2], r1[3:])), ('c', grid(EX[2:], r1))]),
      ('E', 4, (47.17, 9.27), [('', [(46.9, 8.05), (48.6, 8.05), (48.80, 6.73)])]), ('E', 4, (47.17, 9.72), [('', [(47.97, 10.25), (51.37, 10.25), (55.76, 10.25), (54.3, 7.47)])]),
      ('E', 4, (49.96, 18.92), [('', [(50.3, 20.05), (48.55, 19.6), (46.9, 19.6), (46.23, 19.34)])]), ('E', 4, (50.68, 18.92), [('', [(52.15, 19.65), (53.85, 19.65), (54.42, 19.34)])]),
      ('E', 4, (53.12, 9.12), [('', [(50.8, 8.45), (52.5, 8.45), (53.21, 6.97)])]), ('E', 4, (55.41, 9.12), [('', [(56.2, 8.53), (57.9, 8.53), (55.39, 7.03)])]), ('E', 4, (54.98, 17.77), [('', [(56.61, 18.46), (56.57, 20.25)])])]
feeds = collections.defaultdict(list); ns = 0
def gang(ids_types, x, y, h, cid, src, step=.09, **kw):
    if x == 47.70: x = 47.3
    """กล่องหลายช่องติดกัน: จุดแรกหาตำแหน่ง ที่เหลือเรียงข้าง ใช้ท่อขึ้นเส้นเดียว"""
    d, w, cen = wallpt(ids_types[0][0], ids_types[0][1], x, y, h, cid, src, **kw); out = [d]; k = 0 if d['rot'] in (90, 270) else 1
    for j, (i, t) in enumerate(ids_types[1:], 1):
        q = list(d['xyz']); a, b = w['path'][0][k], w['path'][-1][k]; s = 1 if q[k] + j * step < max(a, b) - .04 else -1
        q[k] += s * j * step; e = P_(i, t, q, cid, src, d['rot']); e['room'] = d['room']; out.append(e)
        con(cid, [out[-2]['xyz'] if s else d['xyz'], q])
    top = riser(cid, d['xyz'], d['rot'], w, cen, ZL[cid]); return out, top
seen = collections.Counter()
for _, c, (x, y), grp in SW:
    cid = f'L{c}'; ids = []
    for g, _l in grp: ns += 1; ids.append((f'SW-{ns:02d}', 'S'))
    out, top = gang(ids, x, y, 1.2, cid, S1); feeds[cid].append(top)
    for s, (g, lam) in zip(out, grp):
        if g: s['note'] = f'กลุ่ม {g} ตามตัวอักษรในแบบ'
        s['controls'] = [LAMP[q]['id'] for q in lam]; bx = []
        for q in lam:
            seen[q] += 1; L = LAMP[q]; L['circuit'] = cid; L['switch'] = s['id']; bx.append(drop(cid, q[0], q[1], L['xyz'][2], L['id']))
        tree(cid, top, bx)
assert set(seen) == set(LAMP) and max(seen.values()) == 1, [q for q in LAMP if seen[q] != 1]
# ---------------------------------------------------------------- E.2.02 เต้ารับ
OUT = {5: [[(7.85, 11.28), (8.36, 11.28), (8.95, 11.28), (9.45, 11.28)], [(8.16, 6.07), (8.63, 6.07), (9.12, 6.07), (9.6, 6.07)], [(6.13, 22.03), (7.11, 22.03)]],
       6: [[(13.19, 21.33)], [(20.78, 17.05), (21.27, 17.05)], [(23.14, 14.80), (23.62, 14.80), (24.13, 14.80), (24.61, 14.80)], [(20.78, 8.26), (21.27, 8.26)]],
       7: [[(23.07, 17.78), (23.55, 17.78), (24.06, 17.78), (24.54, 17.78)], [(34.13, 17.78), (34.64, 17.78), (35.07, 17.78), (35.58, 17.78)], [(44.19, 21.47)]],
       8: [[(34.25, 14.80), (34.74, 14.80), (35.24, 14.80), (35.72, 14.80)], [(37.79, 8.26), (38.28, 8.26)], [(46.70, 6.76), (47.20, 6.76)], [(48.82, 9.17), (49.31, 9.17)]],
       9: [[(48.92, 11.28), (49.41, 11.28), (49.90, 11.28), (50.40, 11.28)], [(48.92, 6.07), (49.41, 6.07), (49.90, 6.07), (50.40, 6.07)]]}
nr = 0
for c, G in OUT.items():
    cid = f'P{c}'
    for g in G:
        prev = None
        for x, y in g:
            nr += 1; wp = y > 22
            d, w, cen = wallpt(f'R-{nr:02d}', 'RWP' if wp else 'R', x, y, 1.5, cid, S2)
            q = d['xyz']
            if prev and prev[1] == w['id']:      # ต่อถึงกันในผนังหลังกล่อง
                p = prev[0]['xyz']; pc = prev[2]; con(cid, [p, (pc[0], pc[1], p[2]), (cen[0], cen[1], q[2]), q])
            else: feeds[cid].append(riser(cid, q, d['rot'], w, cen, ZL[cid]))
            prev = (d, w['id'], cen)
# ---------------------------------------------------------------- E.2.03 ไฟฉุกเฉิน · E.2.04 พัดลม
for k, (x, y) in enumerate([(.59, 18.34), (13.48, 16.59), (10.89, 7.91), (30.33, 12.19), (45.32, 7.85), (45.32, 16.57), (58.20, 18.65)], 1):
    cid = 'E15' if k <= 3 else 'E17'
    d, w, cen = wallpt(f'EM-{k}', 'EM', x, y, 2.5, cid, S3); feeds[cid].append(riser(cid, d['xyz'], d['rot'], w, cen, ZL[cid]))
yW, yC = ((1.85, 4.65), (12.7, 15.5)), ((10.55, 13.35), (19.55, 22.35)); FAN = []
for c, xs, ys, sx, sy in ((11, (3.4, 10.2), (1.85, 4.65), 7.9, 6.15), (11, (3.4, 10.2), (12.7, 15.5), 7.9, 11.3), (10, (18.4, 25.2), (10.55, 13.35), 23.05, 14.95), (10, (18.4, 25.2), (19.55, 22.35), 23.05, 17.8),
                          (12, (34.4, 41.2), (10.55, 13.35), 35.6, 14.95), (12, (34.4, 41.2), (19.55, 22.35), 35.6, 17.8), (13, (49.4, 56.2), (1.9, 4.7), 50.6, 6.2), (13, (49.4, 56.2), (12.7, 15.5), 50.6, 11.3), (10, (18.2, 25.0), (2.95,), 27.2, 6.15)):
    cid = f'F{c}'; fans = [(x, y) for x in xs for y in ys]; wait = len(ys) == 1
    ids = [(f'SF-{len(FAN) + j + 1:02d}', 'SF') for j in range(len(fans))]
    if wait:              # ตำแหน่งตามแบบ (Earth 30 ธ.ค.: ยังไม่ต้องย้าย ให้ขึ้นเตือนไว้)
        top = (27.62, 6.36, ZL[cid]); out = [P_(ids[j][0], 'SF', (27.66, 6.42 + .09 * j, 2.2), cid, S4, 180, AS) for j in range(2)]; con(cid, [out[1]['xyz'], out[0]['xyz']]); con(cid, [out[0]['xyz'], (27.66, 6.36, 2.2), (27.62, 6.36, 2.2), top])
    else: out, top = gang(ids, sx, sy, 1.2, cid, S4, st=FD)
    feeds[cid].append(top)
    if wait:
        for s in out: s['status'] = AS; s['note'] = '**มาร์ก:** ต้องสรุปตำแหน่ง แบบวางสวิตช์ลอยที่ GL 7 / C ซึ่งไม่มีผนัง โมเดลวางตามแบบโดยยึดหน้าเสาไว้ก่อน และแบบไม่บอกวงจร ใช้ LPAN-10'
    for s, (x, y) in zip(out, fans):
        i = f'CF-{len(FAN) + 1:02d}'; FAN.append(i); s['controls'] = [i]
        P_(i, 'CF', (x, y, ceil(x, y)), cid, S4, 0, AS if wait else FD, switch=s['id'], note='คู่สวิตช์-พัดลมเรียงจากซ้ายไปขวา (แบบเขียนเส้นรวม)'); tree(cid, top, [drop(cid, x, y, ceil(x, y), i)])
# ---------------------------------------------------------------- ปั๊ม
cid = 'B20'; zb = ZL[cid]; pt = ptop(cid, 'PVC 1"'); xb, yb = 5.02, 21.87     # ลงนอกผนังแนว H ข้างเสา แล้วเดินใต้ดินถึงปั๊ม
for q, x, y in (('CWP-01', 6.4, 22.7), ('CWP-02', 6.4, 23.1)): P_('PT-' + q, 'PMP', (x, y, .3), cid, 'E.1.01, แปลนขยายระบบน้ำดี', st=AS, note='จุดต่อไฟที่ปั๊ม แบบไม่เขียนแนวท่อ')
# ---------------------------------------------------------------- E.2.05 แจ้งเหตุเพลิงไหม้
EMT, EMT2 = 'EMT 1/2"', 'EMT 3/4"'
Z1 = [(2.8, 14.15), (9.4, 14.15), (13.8, 18.45), (17.8, 20.65), (24.4, 20.65), (24.4, 12.2), (17.8, 12.2), (13.75, 7.75), (9.4, 3.15), (2.8, 3.15)]
Z2 = [(29.35, 16.2), (33.8, 20.65), (40.4, 20.65), (44.85, 16.2), (48.8, 14.15), (55.4, 14.15), (55.4, 3.2), (48.8, 3.2), (44.85, 3.0), (47.9, 7.85), (40.4, 12.2), (33.8, 12.2)]
nd = 0
for cid, Z in (('DZ-01', Z1), ('DZ-02', Z2)):
    prev = ptop(cid, EMT)
    for x, y in Z:
        nd += 1; b = drop(cid, x, y, ceil(x, y), f'SD-{nd:02d}', EMT); P_(f'SD-{nd:02d}', 'SD', (x, y, ceil(x, y)), cid, S5, 0, note='ปลายสาย EOL' if (x, y) == Z[-1] else '')
        con(cid, link(prev, b), EMT); prev = b
for cid, t, h, Z, cd in (('DZ-03', 'MS', 1.2, [(13.35, 2.3), (47.2, 10.45), (31.65, 16.9)], EMT), ('BZ-02', 'BL', 2.4, [(14.35, 2.3), (48.2, 10.45), (32.65, 16.9)], EMT2)):
    prev = ptop(cid, cd)
    for k, (x, y) in enumerate(Z, 1):
        d, w, cen = wallpt(f'{t}-{k}', t, x if x != 14.35 else 13.35, y if x != 14.35 else 2.7, h, cid, S5, note='ความสูงติดตั้งแบบไม่บอก ใช้ค่าทั่วไป' + (' · ปลายสาย EOL' if k == 3 else ''))
        top = riser(cid, d['xyz'], d['rot'], w, cen, ZL[cid], cd); con(cid, link(prev, top), cd); prev = top
# ---------------------------------------------------------------- สายป้อน ตู้ → สวิตช์/เต้ารับ/ไฟฉุกเฉิน
for cid, T in feeds.items(): tree(cid, ptop(cid), T)
c = []
for x in (4.98, 5.0, 5.2, 4.6, 4.3):
    for y in (21.98, 22.05):
        c.append([pt, (x, pt[1], zb), (x, 21.5, zb), (x, 21.5, 4.46), (x, y, 4.46), (x, y, -.3)]); c.append([pt, (pt[0], 17.0, zb), (x, 17.0, zb), (x, 21.5, zb), (x, 21.5, 4.46), (x, y, 4.46), (x, y, -.3)])
g = min(c, key=hit); x, y = g[-1][0], g[-1][1]
T3 = lambda z, q, yy: [(x, y, z), (q, y, z), (q, yy, z), (q, yy, .3), (6.4, yy, .3)]
ZB, PXX = min(((-z / 100, q / 100) for z in range(30, 90, 10) for q in range(560, 760, 5)), key=lambda t: hit(T3(*t, 22.7)) + hit(T3(*t, 23.1)) + abs(t[1] - 6.3) * .01 - t[0] * .01)
con('B20', g[:-1] + [(x, y, ZB)], 'PVC 1"', AS, 'แบบไม่เขียนแนว: เหนือฝ้าถึงแนว H แล้วลงแนบผนังนอก ลงดิน')
con('B20', T3(ZB, PXX, 22.7), 'PVC 1"', AS); con('B20', T3(ZB, PXX, 23.1)[2 - 1:], 'PVC 1"', AS)
# ---------------------------------------------------------------- ถังดับเพลิง
FEW = {1: 'ผนังมีหน้าต่าง W7 เกือบเต็มผนัง (+1.90 ถึง +3.40)', 2: 'ผนังมีหน้าต่าง W5 เกือบเต็มผนัง (+1.90 ถึง +3.40)', 3: 'ผนังมีหน้าต่าง W5 เกือบเต็มผนัง (+1.90 ถึง +3.40)', 4: 'ใต้หน้าต่าง W8 (+2.65 ถึง +3.40)'}
for k, (P, rot) in enumerate([((0., 10.1), 0), ((0., 18.0), 0), ((50.3, 21.7), 270), ((58.0, 9.5), 270)], 1):     # ผนังตามแบบ ไม่ย้ายหลบหน้าต่าง
    n = {0: (1, 0), 90: (0, 1), 180: (-1, 0), 270: (0, -1)}[rot]
    m['finishes'].append({'id': f'FE-{k}', 'kind': 'other', 'spec': 'ถังดับเพลิงชนิดผงเคมีแห้ง 15 ปอนด์ พร้อมตู้', 'qty': 1, 'unit': 'ชุด', 'room': floor(P[0] + n[0] * .2, P[1] + n[1] * .2)[0], 'status': FD, 'src': S3,
                          'place': [{'shape': 'panel', 'xyz': [R3(P[0] + n[0] * .1), R3(P[1] + n[1] * .1), 2.35], 'rot': rot, 'w': .4, 'h': .7, 'd': .2, 'color': '#c62828'}], 'note': 'ติดตั้งสูง 1.00 ม. (ท้องตู้ +2.00) ขนาดตู้ 0.40×0.70×0.20 ตามท้องตลาด · **มาร์ก:** ต้องสรุปตำแหน่ง ตู้ทับหน้าต่างตามแบบ ' + FEW[k]})
    m.setdefault('qty_calc', {})[f'FE-{k}'] = '1'
el = {'route_height': 4.55, 'wire_type': 'IEC 01 (THW)', 'conduit': 'PVC 1/2"', 'panels': panels, 'point_types': PT, 'circuits': CIR, 'points': PTS, 'conduits': CON, 'boxes': BOX,
      'service': {'wire_type': 'IEC 01 (THW)', 'wire_size': 16, 'conductors': 4, 'conduit': 'PVC 2"', 'phase': 3, 'meter': '30(100) A 3 เฟส 4 สาย', 'status': FD, 'src': SS,
                  'length': 90.5, 'note': 'ระยะวัดจากรูป E.1.01 (1:500): เดินลอยนอกอาคาร 41.2 ม. + ในอาคารถึงตู้ LPAN 49.3 ม. · **มาร์ก:** E.1.01 เขียนสาย 10 ตร.มม. เสา 12 ม. แต่ E.1.02 เขียน 16 ตร.มม. เสา 9 ม. ใช้ 16 ตรงกับ BOQ สัญญา'}}
m['mep']['electrical'] = el
m['history'].append({'step': 'Step 5', 'note': 'ไฟฟ้าและแจ้งเหตุเพลิงไหม้'}) if isinstance(m.get('history'), list) and m['history'] and set(m['history'][-1]) <= {'step', 'note'} else None
json.dump(m, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(collections.Counter(p['type'] for p in PTS)); print('ท่อ', len(CON), 'กล่อง', len(BOX), 'ยาว', round(sum(math.dist(a, b) for c in CON for a, b in zip(c['pts'], c['pts'][1:])), 1))
print('เลื่อนจากสัญลักษณ์ >15 ซม.', MOVED)
[p.update(note='**มาร์ก:** โคมฝังฝ้าตรงแนวคาน (ท้องคาน = ระดับฝ้า +4.00) ฝังไม่ได้ ต้องเลื่อนหรือใช้ชนิดติดลอย') for p in PTS if p['id'] in UB]
json.dump(m, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('อุปกรณ์ใต้คาน', len(UB), UB)
H = [(c['id'], round(hit(c['pts'], False), 2), c['pts']) for c in CON]; H = [h for h in H if h[1] > .03]; print('แนวที่ยังชน', len(H)); [print(*h) for h in H[:40]]
print('ผ่านทับหลัง/คานเอ็น (ปลอก)', sum(hit(c['pts']) - hit(c['pts'], False) > .005 for c in CON), 'แนว')

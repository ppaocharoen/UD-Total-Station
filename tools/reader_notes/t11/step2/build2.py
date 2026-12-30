# Step 2 โครงสร้าง — อาคารเรียนอนุบาล ท11 (ต่อจาก Step 1) · ใช้: python3 build2.py <t11.pdf> <step1.bm.json> <ออก.bm.json>
# แผ่น: S.2.01 ฐานราก · S.2.02 คานชั้น 1 (GB1 ±0.00) · S.2.03 คานพื้น · S.2.04 คานหลังคา+ดั้ง · S.2.05 โครงหลังคา · S.3.01–S.3.02 ตาราง/แบบขยาย · ระดับจากรูปตัด A.4.01
import json, math, sys, datetime, collections, re, pymupdf
PDF, SRC, OUT = sys.argv[1:4]
FD, AS, US = 'from_drawing', 'assumed', 'user'
m = json.loads(open(SRC).read().replace('A.4.02 รูปตัด B', 'A.4.01 รูปตัด B').replace('A.4.01, A.4.02', 'A.4.01').replace('A.4.02', 'A.4.01'))
r3 = lambda v: round(v + 0.0, 3)
GX = {g['name']: g['coord'] for g in m['grids'] if g['axis'] == 'X'}; GY = {g['name']: g['coord'] for g in m['grids'] if g['axis'] == 'Y'}
old = [x for x in m['members'] if x['type'] == 'stiffener']; keep = {x[k] for x in old for k in 'ij'}
colxy = [(next(n['x'] for n in m['nodes'] if n['id'] == x['i']), next(n['y'] for n in m['nodes'] if n['id'] == x['i']), x['id'][2:]) for x in m['members'] if x['type'] == 'column']
m['members'] = old; m['nodes'] = [n for n in m['nodes'] if n['id'] in keep]
N = {n['id']: n for n in m['nodes']}; NK = {(n['x'], n['y'], n['z']): n['id'] for n in m['nodes']}
def node(x, y, z):
    k = (r3(x), r3(y), r3(z))
    if k not in NK:
        NK[k] = i = 'N-%.3f_%.3f_%.3f' % k; n = {'id': i, 'x': k[0], 'y': k[1], 'z': k[2]}; m['nodes'].append(n); N[i] = n
    return NK[k]
def mem(id_, mark, typ, a, b, sec, src, st=FD, note='', mat='C', **kw):
    d = {'id': id_, 'mark': mark, 'type': typ, 'i': node(*a), 'j': node(*b), 'section': sec, 'material': mat, 'status': st, 'src': src}
    if note: d['note'] = note
    d.update(kw); m['members'].append(d); return d
# ---------------------------------------------------------------- วัสดุ หน้าตัด
m['materials'].append({'id': 'CF', 'kind': 'cold_formed', 'status': FD, 'src': 'S.0.01 ข้อ 5.1', 'note': 'เหล็กรูปพรรณ แรงดึงคลากไม่น้อยกว่า 2500 กก./ตร.ซม. (แบบอ้าง มอก.1227)'})
boxA = lambda h, b, t: 2 * t * (h + b) - 8.62 * t * t
RC = {'GB1': (20, 40), 'B1': (15, 40), 'B2': (15, 40), 'B3': (20, 50), 'B4': (20, 40), 'B5': (20, 50), 'B6': (20, 50), 'B7': (20, 50), 'B8': (25, 65), 'B9': (20, 65), 'B10': (20, 40), 'B11': (20, 40), 'RB1': (20, 40), 'RB2': (20, 40), 'RB3': (20, 40)}
def rcsec(b, h, src='S.3.01 ตารางรายละเอียดคาน', st=FD):
    i = f'RC-{b}x{h}'
    if not any(s['id'] == i for s in m['sections']): m['sections'].append({'id': i, 'kind': 'rc_rect', 'b': b / 100, 'h': h / 100, 'status': st, 'src': src})
    return i
rcsec(25, 25, 'S.3.01 ตารางเสา C1 ช่วงฐานราก–ใต้พื้นชั้น 1')
for b, h, t, u in ((.075, .075, .0023, 'ดั้ง CS'), (.075, .125, .0023, 'สะพานรับจันทัน'), (.05, .10, .0023, 'จันทัน @1.00'), (.05, .05, .0023, 'แป @1.00')):
    nm = f'{h * 1000:.0f}x{b * 1000:.0f}x2.3'
    m['sections'].append({'id': 'BOX' + nm, 'kind': 'cold_formed', 'shape': 'box', 'name': '[]-' + nm, 'b': b, 'h': h, 'dims': {'h': h, 'b': b, 't': t}, 'kg_m': round(boxA(h, b, t) * 7850, 2), 'table': 'มอก. 107', 'status': FD, 'src': 'S.2.04, S.2.05 ' + u, 'note': 'น้ำหนัก/ม. คำนวณจากหน้าตัดกล่องมุมโค้ง'})
# ---------------------------------------------------------------- ป้ายคานจาก PDF
doc = pymupdf.open(PDF); S_ = 72 / 0.0254 / 125
def labels(p, pat):
    return [(w[4], ((w[0] + w[2]) / 2 - 219) / S_, (805.8 - (w[1] + w[3]) / 2) / S_) for w in doc[p - 1].get_text('words') if re.fullmatch(pat, w[4])]
used = set(); miss = []
def label(L, ax, c, a, b, off=.72):
    q = []
    for k, (t, x, y) in enumerate(L):
        u, v = (x, y) if ax == 'H' else (y, x)
        if abs(v - c) < off and a - .05 < u < b + .05: q.append((abs(u - (a + b) / 2) + 2 * abs(v - c), k, t))
    if not q: return None
    q.sort(); used.add((id(L), q[0][1])); return q[0][2]
def z_(v): return f'{v:+.2f}' if v else '±0.00'
def gname(G, v):
    n = min(G, key=lambda k: abs(G[k] - v)); d = v - G[n]; return n if abs(d) < .02 else f'{n}{d:+.2f}'
def loc(ax, c, a, b): return f'GL {gname(GX, a)}–{gname(GX, b)} / {gname(GY, c)}' if ax == 'H' else f'GL {gname(GX, c)} / {gname(GY, a)}–{gname(GY, b)}'
cnt = collections.Counter(); lines = []
def beams(pre, L, ax, c, br, z, typ, src, default=None, **kw):
    for a, b in zip(br, br[1:]):
        t = label(L, ax, c, a, b); st, nt = FD, f'{loc(ax, c, a, b)} หลังคาน {z_(z)}'
        if not t:
            if not default: miss.append((pre, ax, c, a, b)); continue
            t = default(a, b) if callable(default) else default; st = AS; nt += f' · แบบไม่เขียนชื่อคานช่วงนี้ ใช้ {t}'
        k = t.rstrip("'"); s = RC[k]; cnt[pre + k] += 1
        p, q = ((a, c, z), (b, c, z)) if ax == 'H' else ((c, a, z), (c, b, z))
        mem(f'{pre}{k}-{cnt[pre + k]:02d}', t, typ, p, q, rcsec(*s), src, st, nt, **kw); lines.append((pre, ax, c, a, b, z, s[1] / 100, k))
X = lambda s: [GX[k] for k in s.split()]
Y = lambda s: [GY[k] for k in s]
ALL = '1 2 3 4 5 6 7 8 9 10 11 12 13 14'
# ---- คานชั้นที่ 1 (GB1 รอบอาคาร หลัง ±0.00)
L27 = labels(27, r'GB1'); T = dict(z=0.0, typ='tie_beam', src='S.2.02 ผังโครงสร้างคานชั้นที่ 1', level='GL')
beams('G-', L27, 'H', 0, X(ALL), **T); beams('G-', L27, 'H', GY['C'], X('5 6 7 8 9 10'), **T); beams('G-', L27, 'H', GY['H'], X('1 2 3'), **T); beams('G-', L27, 'H', GY['H'], X('7 8'), **T); beams('G-', L27, 'H', GY['H'], X('11 12 13 14'), **T)
beams('G-', L27, 'H', GY['I'], X('3 5 6 7'), **T); beams('G-', L27, 'H', GY['I'], X('8 9 10 11'), **T)
for g, y in (('1', 'ABCDEFGH'), ('14', 'ABCDEFGH'), ('3', 'HI'), ('5', 'ABC'), ('10', 'ABC'), ('7', 'HI'), ('8', 'HI'), ('11', 'HI')): beams('G-', L27, 'V', GX[g], Y(y), **T)
d = mem('G-ST03', 'GB1', 'tie_beam', (27.9, 23.5, .15), (30.9, 23.5, .15), 'RC-20x40', 'S.2.02, S.3.02 แบบโครงสร้างบันได ST-03', level='GL', note='คานรับโคนบันได 03 · **มาร์ก:** S.2.02 เขียนห่างกริด I 1.60 (อยู่กลางบันได) แต่ S.3.02 รับที่โคนบันได 1.80 จากหน้าอาคาร ใช้ตาม S.3.02'); used.add((id(L27), next(k for k, q in enumerate(L27) if abs(q[2] - 23.06) < .1 and 29 < q[1] < 30)))
mem('G-ST04', 'GB1', 'tie_beam', (60.0, 9.6, .15), (60.0, 10.9, .15), 'RC-20x40', 'S.3.02 แบบโครงสร้างบันได ST-04', AS, 'คานรับโคนบันได 04 · แบบขยายเขียนคานแต่ไม่บอกชื่อและไม่มีในผัง S.2.02', level='GL')
# ---- คานพื้นชั้นที่ 1
LF = labels(28, r"G?B\d+'?"); LB = [q for q in LF if q[0][0] == 'B']; LG = [q for q in LF if q[0][0] == 'G']; Fsrc = 'S.2.03 ผังโครงสร้างคานพื้นชั้นที่ 1 · ระดับจาก A.4.01'
T = dict(z=.90, typ='beam', src=Fsrc, level='FL1')
for r in 'AB': beams('', LB, 'H', GY[r], X('1 2 3 4 5'), **T); beams('', LB, 'H', GY[r], X('10 11 12 13 14'), **T)
for r in 'CEFGH': beams('', LB, 'H', GY[r], X(ALL), **T)
beams('', LB, 'H', GY['D'], X('1 2'), **T); beams('', LB, 'H', GY['D'], X('4 5 6 7 8 9 10 11'), **T); beams('', LB, 'H', GY['I'], X('3 5 6 7'), **T); beams('', LB, 'H', GY['I'], X('8 9 10 11'), **T)
for c, br in ((8.1, [3.65, 5]), (8.1, [53.4, 55.2]), (9.6, [0, 3.65]), (9.6, [5, 8.6, 12.8]), (9.5, [46, 49.65, 55.2, 58.8]), (18.6, [0, 3.65]), (18.6, [5, 8.6]), (18.6, [46, 49.65]), (18.6, [50.95, 54.6]), (19.1, [8.6, 12.8])): beams('', LB, 'H', c, br, **T)
B6d = lambda a, b: 'B6'
for g in ALL.split():
    ys = {'3': 'ABCDEFGHI', '5': 'ABCDEFGHI', '6': 'CDEFGHI', '7': 'CDEFGHI', '8': 'CDEFGHI', '9': 'CDEFGHI', '10': 'ABCDEFGHI', '11': 'ABCDEFGHI', '13': 'ABCDEFG'}.get(g, 'ABCDEFGH')
    if g == '14':   # ช่วง C–E เขียน B6 ป้ายเดียวคร่อมเสา D · ช่วงช่องบันได 04 ไม่มีคาน (S.3.02)
        beams('', LB, 'V', 58.8, Y('ABC'), **T); beams('', LB, 'V', 58.8, [6.5, 8.7, 9.5], default=B6d, **T); mem('B6-ST04', 'B6', 'beam', (58.8, 9.5, .60), (58.8, 11, .60), 'RC-20x50', Fsrc, AS, 'GL 14 / D+0.80–E คานใต้บันได 04 หลังคาน +0.60 (Earth 30 ธ.ค. ยืนยันว่ามีคาน) · **มาร์ก:** S.2.03 ไม่บอกระดับ ถ้าหลังคาน +0.90 จะโผล่เหนือขั้นที่ 4–5 จึงลดให้ซ่อนใต้ขั้น รอยืนยันระดับ', level='FL1'); lines.append(('', 'V', 58.8, 9.5, 11, .60, .5, 'B6')); beams('', LB, 'V', 58.8, Y('EFGH'), **T)
    else: beams('', LB, 'V', GX[g], Y(ys), **T)
for c, br in ((3.65, [6.5, 8.7, 11]), (3.65, [17.5, 21.7]), (10.3, [6.5, 9.6]), (10.25, [19.1, 21.7]), (50.95, [17.5, 21.7]), (54.6, [17.5, 21.7]), (53.4, [6.5, 9.5]), (58.2, [9.5, 11])): beams('', LB, 'V', c, br, **T)
# ---- คานพื้นที่พักคอย +0.40
T = dict(z=.40, typ='tie_beam', src='S.2.03 ผังโครงสร้างคานพื้นชั้นที่ 1 · ระดับจาก S.3.02 แบบทางลาด 02', level='WAIT')
for c in (0, 3.7): beams('W-', LG, 'H', c, X('5 6 7 8 9 10'), **T)
beams('W-', LG, 'H', 5.0, X('8 9 10'), **T)
for g in '6789': beams('W-', LG, 'V', GX[g], Y('ABC'), **T)
# ---- คานรับทางลาด
RN = ' · **มาร์ก:** ตารางคาน B7 ลึก 0.50 แต่แบบขยายทางลาด S.3.02 เขียนลึก 0.40 ใช้ 0.40'
for i, x, y0, y1, z in (('RP1-8', 31, 0, -1.6, .4), ('RP1-9', 37.4, 0, -1.6, .2), ('RP1-10', 43.8, 0, -1.6, 0), ('RP2-8', 31, 6.5, 5.0, 1.0), ('RP2-9', 37.4, 6.5, 5.0, .8)):
    label(LB, 'V', x, min(y0, y1), max(y0, y1)); mem('B7-' + i, 'B7', 'beam', (x, y0, z), (x, y1, z), 'RC-20x40', 'S.2.03, S.3.02 แบบโครงสร้างทางลาด', note=('คานยื่นรับทางลาด 01' if i[2] == '1' else 'คานรับทางลาด 02') + RN, level='FL1' if z > .5 else 'GL')
# คานขอบทางลาดด้านนอก 0.20×0.40 (A.7.02 รูปตัด Y) ไม่มีใน S.2.03/S.3.02
RE_ = ' · **มาร์ก:** A.7.02 รูปตัด Y มีคานขอบ แต่ S.2.03 และ S.3.02 ไม่มีคานนี้และไม่บอกเหล็ก'
for n, y, L in (('RP1', -1.5, ((31, 32.4, .4, .4), (32.4, 36, .4, .2), (36, 37.4, .2, .2), (37.4, 37.5, .2, .2), (37.5, 40.5, .2, 0))), ('RP2', 5.0, ((31, 32.4, 1, 1), (32.4, 36, 1, .8), (36, 37.4, .8, .8)))):
    for k, (a, b, h, l) in enumerate(L, 1): mem(f'BE-{n}-{k}', 'คานขอบทางลาด', 'beam', (a, y, h), (b, y, l), 'RC-20x40', 'A.7.02 รูปตัด Y', AS, 'คานขอบด้านนอกทางลาด 0' + n[2] + RE_, level='GL' if n == 'RP1' else 'FL1')
# ---- คานหลังคา หลัง +4.40
LR = labels(29, r"RB\d'?"); T = dict(z=4.40, typ='beam', src='S.2.04 ผังโครงสร้างคานหลังคา', level='RB')
for r in 'BCDEFGH': beams('', LR, 'H', GY[r], X('1 2 3 5 6 7 8 9 10 12 13 14'), **T)
beams('', LR, 'H', 0, X('1 2 3 5 6 7 8 9 10 11 12 13 14'), **T); beams('', LR, 'H', GY['I'], X('3 5 6 7 8 9 10 11'), default="RB2'", **T)
dG = lambda a, b: 'RB1' if b - a > 3 else 'RB3'
for g, ys in (('1', 'ABCDEFGH'), ('2', 'ABCDEFGH'), ('3', 'ABCDEFGHI'), ('4', 'DEFG'), ('5', 'ABC'), ('5', 'CD'), ('5', 'DEFG'), ('5', 'GHI'), ('6', 'ABCDEFGHI'), ('7', 'ABCDEFGHI'), ('8', 'ABCDEFGHI'), ('9', 'ABCDEFGHI'), ('10', 'ABCDEFGHI'), ('11', 'ABCDEFGHI'), ('12', 'ABCDEFGH'), ('13', 'ABCDEFGH'), ('14', 'ABCDEFGH')):
    beams('', LR, 'V', GX[g], Y(ys), default=dG if (g, ys) in (('5', 'DEFG'), ('11', 'ABCDEFGHI')) else None, **T)
print('ป้ายหาไม่เจอ', miss); 
for nm, L in (('S.2.02', L27), ('S.2.03 B', LB), ('S.2.03 GB', LG), ('S.2.04', LR)): print(nm, 'ป้าย', len(L), 'ไม่ได้ใช้', [(q[0], round(q[1], 1), round(q[2], 1)) for k, q in enumerate(L) if (id(L), k) not in used])
# ---------------------------------------------------------------- ฐานราก ตอม่อ เสา
sup = []
for x, y, g in colxy:
    top = .40 if 15.1 < x < 43.7 and y < 6 else .90
    nb = node(x, y, -.40)
    sup.append({'id': 'F1-' + g, 'mark': 'F1', 'node': nb, 'kind': 'pile_cap', 'b': .70, 'd': .70, 'h': .60, 'bottom': -1.00, 'material': 'C', 'sand': .10, 'lean': .05, 'fixity': 'fixed',
                'piles': {'n': 1, 'type': 'สี่เหลี่ยมตัน 0.26x0.26', 'size': .26, 'length': 8.0, 'capacity': 30000, 'kind': 'driven', 'at': [[0, 0]], 'top': -.85}, 'status': FD, 'src': 'S.2.01, S.3.01 แบบขยายฐานราก F1',
                'note': 'ฐาน 0.70×0.70×0.60 ท้อง −1.00 เข็มตอก 1 ต้น รับ 30 ตัน/ต้น · **มาร์ก:** รูปตัดเขียนเข็ม 0.25×0.25 แต่ข้อความเขียน 0.26×0.26×8.00 ใช้ 0.26'})
    # ตอม่อ 0.25 ถึงท้องคานพื้นที่ต่ำสุดของเสานั้น แล้วเสา 0.20 · ตัดชิ้นที่ระดับหลังคานทุกตัวที่มาต่อ
    at = [q for q in lines if (abs(q[2] - (y if q[1] == 'H' else x)) < .02 and q[3] - .02 <= (x if q[1] == 'H' else y) <= q[4] + .02)]
    zs = {q[5] for q in at if q[5] < 1} | {N[v[k]]['z'] for v in m['members'] if v['id'].startswith('B7-RP') for k in 'ij' if math.dist((N[v[k]]['x'], N[v[k]]['y']), (x, y)) < .02}
    stop = r3(min(q[5] - q[6] for q in at if q[5] == top)); cz = sorted({-.40, stop, top, 4.40} | {z for z in zs if z < 4.4}); cz = [z for z in cz if z <= top or z == 4.40]
    np1 = nc = 0
    for a, b in zip(cz, cz[1:]):
        if b <= stop + 1e-6: np1 += 1; mem('PD-' + g + ('' if np1 == 1 else 'jkl'[np1 - 2]), 'C1(ตอม่อ)', 'column', (x, y, a), (x, y, b), 'RC-25x25', 'S.2.01, S.3.01 ตารางเสา C1 ใต้พื้นชั้น 1', note=f'ตอม่อ 0.25×0.25 จากหลังฐาน −0.40 ถึงท้องคาน {z_(stop)} · ท่อน {z_(a)} ถึง {z_(b)}')
        elif b < 4.4: nc += 1; mem('C-' + g + 'jklm'[nc - 1], 'C1', 'column', (x, y, a), (x, y, b), 'RC-20x20', 'S.2.01, S.3.01 ตารางเสา C1', note=f'เสา 0.20×0.20 ช่วงจุดต่อคาน {z_(a)} ถึง {z_(b)}')
        else: mem('C-' + g, 'C1', 'column', (x, y, a), (x, y, b), 'RC-20x20', 'S.2.01, S.3.01 ตารางเสา C1 พื้นชั้น 1–หลังคา', note=f'เสา 0.20×0.20 จาก {z_(a)} ถึงหลังคานรับหลังคา +4.40')
m['supports'] = sup
# ---------------------------------------------------------------- พื้น
SL = {s['id']: s for s in m['slabs']}
for s in m['slabs']:
    s['note'] = s.get('note', '').replace('ชนิดและความหนาพื้นโครงสร้างอ่านใน Step 2', '').rstrip(' ·'); s['material'] = 'C'
    def put(k, t, nt, src, **kw):
        s.update(kind=k, t=t, src=s['src'] + ', ' + src, **kw); s['note'] = (s['note'] + ' · ' if s['note'] else '') + nt
    i = s['id']
    if s['kind'] == 'precast': put('precast', .10, 'PS แผ่นพื้นสำเร็จรูปท้องเรียบ 0.05×0.35 + คอนกรีตทับหน้า 0.05 รับน้ำหนัก 300 กก./ตร.ม.', 'S.2.03, S.3.02', topping=.05, span_dir='Y')
    elif i in ('S-BR1', 'S-BR2'): put('cast', .12, 'พื้น S3', 'S.2.03, S.3.02')
    elif i in ('S-SH1', 'S-SH2', 'S-T03', 'S-T04', 'S-T07'): put('cast', .10, 'พื้น S2', 'S.2.03, S.3.02')
    elif i[:3] == 'S-T': put('cast', .10, 'พื้น S1', 'S.2.03, S.3.02')
    elif i in ('S-WT1', 'S-WT2', 'S-WT3'): put('ground', .15, 'พื้น GS หล่อบนดิน ทรายอัดแน่น 0.10 ดินบดอัด 95% · แผ่นพลาสติกตาม S.0.01 ข้อ 3.10', 'S.2.03, S.3.02', sand=.10, pe_sheet=True)
    elif i == 'S-WT4': put('cast', .10, 'ปลายทางลาด 02 หล่อต่อเนื่องกับทางลาด ถึงคานกริด 10', 'S.3.02')
    elif i[:4] == 'S-RP': put('ground' if i == 'S-RP1-2' else 'cast', .10, 'พื้นทางลาด หนา 0.10 พาดคานกริด 8–9–10' + (' · ช่วงนี้ท้องพื้นอยู่ใต้ดินเดิม หล่อบนดิน' if i == 'S-RP1-2' else ''), 'S.2.03, S.3.02', **({'sand': 0} if i == 'S-RP1-2' else {}))
    else: raise SystemExit(i)
R = lambda x0, y0, x1, y1: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
def slab(i, mk, k, t, top, p, use, src, note, **kw): m['slabs'].append(dict({'id': i, 'mark': mk, 'kind': k, 't': t, 'top': top, 'storey': 1, 'polygon': p, 'use': use, 'material': 'C', 'status': FD, 'src': src, 'note': note}, **kw))
slab('S-RP1-L3', 'F4', 'ground', .10, 0.0, R(40.5, -1.6, 43.9, -.1), 'ชานท้ายทางลาด 01 ภายนอก', 'S.3.02 แบบโครงสร้างทางลาด 01', 'พื้น ±0.00 ต่อจากปลายลาดยาว 3.20 ถึงคานกริด 10', sand=0)
slab('S-WT5', 'F1', 'ground', .15, .40, R(30.9, 4.9, 41.1, 6.4), 'ใต้ทางลาด 02 ภายนอก', 'S.2.03 (GS กริด 8–10 / B+1.30–C)', 'พื้น GS ใต้ทางลาด 02 ถึงจุดที่ท้องทางลาดชนพื้น', sand=.10, pe_sheet=True)
# พื้น GS แยกเป็นแผ่นตามคาน GB1 (S.2.03) แต่ละแผ่นขอบหนาเพิ่ม 0.10 กว้าง 0.10–0.20 รอบแผ่น (S.3.02 แบบขยาย GS)
def split(i, xs, ys):
    k = next(n for n, s in enumerate(m['slabs']) if s['id'] == i); s = m['slabs'].pop(k); P = s['polygon']; xs = [P[0][0], *xs, P[2][0]]; ys = [P[0][1], *ys, P[2][1]]; new = []
    for y0, y1 in zip(ys, ys[1:]):
        for x0, x1 in zip(xs, xs[1:]): new.append(dict(s, id=i + ('' if len(xs) * len(ys) == 4 else 'abcd'[len(new)]), polygon=R(x0, y0, x1, y1), edge_thicken={'d': .10, 'w_top': .20, 'w_bot': .10, 'sides': [0, 1, 2, 3]}))
    m['slabs'][k:k] = new
split('S-WT1', [21.4], [3.7]); split('S-WT2', [], []); split('S-WT3', [37.4], [3.7]); split('S-WT5', [37.4], [])
# บันได 01: ขั้นพื้น 0.10 บนก่ออิฐเต็มแผ่น + พื้นฐานล่าง 0.15 (ไม่ใช่บันไดท้องเอียง) จึงทำเป็นพื้น ให้ปริมาณตรงแบบขยาย
m['stairs'] = [s for s in m['stairs'] if s['id'] != 'ST-01']; SS = 'A.2.01, A.7.01, S.3.02 แบบโครงสร้างบันได ST-01'
slab('S-ST1-1', 'บันได 01', 'ground', .10, .15, R(15.1, -1.6, 30.9, -.85), 'ขั้นบันได 01 ภายนอก', SS, 'ขั้นล่าง ลูกนอน 0.75 ลูกตั้ง 0.15 · ทรายอัดระหว่างผนังอิฐเฉลี่ยต่อพื้นที่', sand=.02)
slab('S-ST1-2', 'บันได 01', 'ground', .10, .30, R(15.1, -.85, 30.9, -.10), 'ขั้นบันได 01 ภายนอก', SS, 'ขั้นบน ลูกนอน 0.75 ลูกตั้ง 0.15 แล้วขึ้นพื้นพักคอย +0.40 อีก 0.10 · ทรายอัดระหว่างผนังอิฐเฉลี่ยต่อพื้นที่', sand=.09)
slab('S-ST1-B', 'บันได 01', 'ground', .15, -.15, R(15.1, -1.74, 30.9, -.31), 'ฐานบันได 01 ใต้ดิน ภายนอก', SS, 'พื้นฐานรับผนังอิฐ หนา 0.15', sand=.10, lean=.05)
def wall(i, k, t, p, b, tp, src, note, **kw): m['walls'].append(dict({'id': i, 'kind': k, 't': t, 'path': p, 'bottom': b, 'top': tp, 'status': FD, 'src': src, 'note': note}, **kw))
for n, y, tp in (('1', -.55, .20), ('2', -.75, .20), ('3', -1.30, .05), ('4', -1.50, .05)): wall('SK-ST1-' + n, 'brick_mon_full', .20, [[15.1, y], [30.9, y]], -.15, tp, SS, 'ก่ออิฐแดงเต็มแผ่นรับขั้นบันได 01', exterior=True)
wall('SK-RP2', 'brick_mon', .10, [[30.95, 5.1], [30.95, 6.4]], .40, .60, 'S.3.02 แบบโครงสร้างทางลาด 02', 'ก่ออิฐใต้คานทางลาด 02 กริด 8')
# ก่ออิฐปิดด้านข้างใต้ทางลาด 02 บนคาน +0.40 ถึงท้องคานขอบ (GL 8–9) และถึงท้องพื้นลาด (GL 9–10)
und = lambda x: .60 if x <= 32.4 else .60 - .2 * (x - 32.4) / 3.6 if x < 36 else .40
und2 = lambda x: .70 - .4 * (x - 37.5) / 4.8
for k, (a, b) in enumerate([(31.1, 32.4)] + [(32.4 + .6 * i, 33 + .6 * i) for i in range(6)], 1): tp = r3(und((a + b) / 2)); wall(f'SK-RP2-S{k}', 'brick_mon', .10, [[r3(a), 4.95], [r3(b), 4.95]], .40, tp, 'A.7.02 รูปตัด Y', 'ก่ออิฐด้านข้างใต้ทางลาด 02')
for k, (a, b) in enumerate([(37.5 + .6 * i, 38.1 + .6 * i) for i in range(6)], 8): wall(f'SK-RP2-S{k}', 'brick_mon', .10, [[r3(a), 4.95], [r3(b), 4.95]], .40, r3(und2((a + b) / 2)), 'A.7.02 รูปตัด X, Y', 'ก่ออิฐด้านข้างใต้พื้นลาด 02 ช่วงที่ไม่มีคานขอบ')
for s in m['stairs']: s['material'] = 'C'; s['src'] += ', S.3.02'
# ผนังก่อใต้คานขอบ: ยอด = ท้องคานพื้น ตัดท่อนตามคาน
fl = [q for q in lines if q[0] == '' and q[5] == .90]; nw = []
for w in m['walls']:
    if not re.match(r'SK-(A|AE|1|14|14N|H|HE|3|11|I|IE|7|8)(-\d+)?$', w['id']): nw.append(w); continue
    (x0, y0), (x1, y1) = w['path']; H = y0 == y1; c, a, b = (y0, x0, x1) if H else (x0, y0, y1)
    q = [f for f in fl if f[1] == ('H' if H else 'V') and abs(f[2] - c) < .11 and f[3] - .11 < (a + b) / 2 < f[4] + .11]
    assert q, w['id']; w['top'] = r3(.90 - q[0][6]); w['note'] = f'ผนังก่อปิดระหว่าง GB1 (±0.00) กับท้องคานพื้น {q[0][7]} {z_(w["top"])}'; nw.append(w)
m['walls'] = nw
# ---------------------------------------------------------------- โครงหลังคาเหล็ก
C15 = math.cos(math.radians(15)); T15 = math.tan(math.radians(15)); CFm = dict(mat='CF')
US_ = lambda y: 4.543 + y * (7.493 - 4.543) / 11           # ท้องจันทัน = หลังสะพาน ผืนใต้
UN = lambda y: 8.08 - (y - 11) * (8.08 - 5.214) / 10.7      # ผืนเหนือ
PX = [0, 2.5, 5, 8.6, 11.8, 15, 18.2, 21.4, 24.6, 27.8, 31, 34.2, 37.4, 40.6, 43.8, 46.725, 49.65, 52.425, 55.2, 58.8]
R4 = 'S.2.04 (CS), S.0.03 แบบขยายเหล็กดั้ง, A.4.01'; R5 = 'S.2.05, A.4.01'; ns = 0
for r, y in GY.items():
    for x in PX if r != 'I' else [v for v in PX if 8 < v < 44] + [46]:
        ns += 1; zt = r3((UN(y) if r in 'EFGHI' else US_(y)) - .125); nt = f'ดั้งเหล็กกล่อง GL {gname(GX, x)} / {r} ตั้งบนคานหลังคา · เพลท 200×200×9 สลัก Ø12'
        if r == 'E':
            zm = r3(US_(y) - .0625); mem(f'CS-{ns:03d}a', 'CS', 'steel_column', (x, y, 4.40), (x, y, zm), 'BOX75x75x2.3', R4, note=nt, **CFm); mem(f'CS-{ns:03d}b', 'CS', 'steel_column', (x, y, zm), (x, y, zt), 'BOX75x75x2.3', R4, note=nt, **CFm)
        else: mem(f'CS-{ns:03d}', 'CS', 'steel_column', (x, y, 4.40), (x, y, zt), 'BOX75x75x2.3', R4, note=nt + (' · แถวนี้สะพานเกือบวางบนคาน ดั้งสูงเพียง 2 ซม. (รวมเพลท)' if r in 'AI' else ''), **CFm)
print('ดั้ง', ns)
for r, y in GY.items():
    z = r3((UN(y) if r in 'EFGHI' else US_(y)) - .0625); a, b = (7.1, 47.5) if r == 'I' else (-1.5, 60.3)
    mem('RG-' + r + ('N' if r == 'E' else ''), 'สะพาน', 'steel_beam', (a, y, z), (b, y, z), 'BOX125x75x2.3', R5, note=f'สะพานรับจันทัน แนว {r} หลัง {z + .0625:+.2f}', **CFm)
    if r == 'E':
        z = r3(US_(y) - .0625); xs = [-1.5] + PX + [60.3]
        for k, (a, b) in enumerate(zip(xs, xs[1:]), 1): mem(f'RG-ES-{k:02d}', 'สะพาน', 'steel_beam', (a, y, z), (b, y, z), 'BOX125x75x2.3', R5, note=f'สะพานรับจันทันผืนใต้ แนว E หลัง {z + .0625:+.2f} ยึดข้างดั้ง', **CFm)
RX = [-1.475] + [r3(-.6 + k) for k in range(61)] + [60.275]
def poly(pre, x, ys, f, off, sec, typ, mk, note):
    for k, (a, b) in enumerate(zip(ys, ys[1:]), 1): mem(f'{pre}-{k}', mk, typ, (x, a, f(a) + off), (x, b, f(b) + off), sec, R5, note=note, **CFm)
for n, x in enumerate(RX, 1):
    poly(f'RF-S{n:02d}', x, [-1.5, 0, 3.7, 6.5, 8.7, 10.96], US_, .05 / C15, 'BOX100x50x2.3', 'rafter', 'จันทัน', 'จันทันผืนใต้ @1.00')
    poly(f'RF-N{n:02d}', x, [9.5, 11, 15.2, 17.5, 21.7] + ([24.2, 25.7] if 7.1 < x < 47.5 else [23.2]), UN, .05 / C15, 'BOX100x50x2.3', 'rafter', 'จันทัน', 'จันทันผืนเหนือ @1.00')
np_ = 0
def purl(y, f, spans, w):
    global np_
    for a, b in spans: np_ += 1; mem(f'PL-{np_:02d}', 'แป', 'purlin', (a, y, f(y) + .125 / C15), (b, y, f(y) + .125 / C15), 'BOX50x50x2.3', R5, note=f'แป @1.00 ตามแนวลาด {w}', **CFm)
def rows(y0, y1):   # y0 = ชายคา y1 = ขอบบน · เส้นแรกห่าง 0.05 แล้ว @1.00 · ปลายบนเหลือเกิน 0.10 เพิ่มเส้น
    s = 1 if y1 > y0 else -1; L = abs(y1 - y0) / C15; u = [.05 + k for k in range(int((L - .05) // 1) + 1)]
    if L - u[-1] > .10: u.append(L - .05)
    return [r3(y0 + s * v * C15) for v in u]
for y in rows(-1.5, 10.96): purl(y, US_, [(-1.5, 60.3)], 'ผืนใต้')
for y in rows(25.7, 9.5): purl(y, UN, [(7.1, 47.5)] if y > 23.2 else [(-1.5, 60.3)], 'ผืนเหนือ')
purl(r3(23.2 - .05 * C15), UN, [(-1.5, 7.1), (47.5, 60.3)], 'ผืนเหนือ ริมชายคา')
for rf in m['roofs']: rf.update(rafter={'section': 'BOX100x50x2.3', 'spacing': 1.0}, purlin={'section': 'BOX50x50x2.3', 'spacing': 1.0}); rf['src'] += ', S.2.05'
# ---------------------------------------------------------------- บล็อกช่องลม: แยกทับหลัง 0.10
nb = 0
for w in m['walls']:
    if w['id'].startswith('B-'):
        w['top'] = 1.6; w['note'] = 'ผนังบล็อกช่องลมกันตก สูง 0.60 · ทับหลัง 0.10 อยู่บนยอด'; nb += 1; (p, q) = w['path']
        mem(f'LB-{nb:02d}', 'ทับหลัง', 'lintel', (*p, 1.7), (*q, 1.7), rcsec(10, 10), 'A.3.01, A.8.03', note='ทับหลังบนผนังบล็อกช่องลม 0.10×0.10')
# ---------------------------------------------------------------- เสาเอ็น ทับหลัง คานเอ็น มาตรฐาน A-19 / A-20
rcsec(10, 10, 'มาตรฐาน A-19 / A-20', US); rcsec(10, 15, 'มาตรฐาน A-19 / A-20', US)
STD = 'มาตรฐานเสาเอ็น-ทับหลัง A-19 / A-20 (Earth 4 พ.ย.)'; REB = '2-RB9 ปลอกลูกโซ่ RB9@0.20'; MAS = ('brick_mon', 'aac'); OTs = m['opening_types']; ops_ = collections.defaultdict(list)
for o in m['openings']: ops_[o['wall']].append(o)
vert = [(N[x['i']]['x'], N[x['i']]['y'], N[x['j']]['z']) for x in m['members'] if x['type'] in ('stiffener', 'column') and N[x['j']]['z'] > 2]
near = lambda xy, d: any(math.dist(xy, v[:2]) <= d for v in vert)
rb = [q for q in lines if q[5] == 4.40]; c2 = collections.Counter()
def geo(w):
    a, b = w['path']; L = math.dist(a, b); ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L; return a, L, ux, uy, (lambda u: (r3(a[0] + ux * u), r3(a[1] + uy * u)))
def oz(w, o): t = OTs[o['type']]; z = w['bottom'] + t.get('sill', 0); return z, z + t['h'], o['at'] - t['w'] / 2, o['at'] + t['w'] / 2
def band(w, zb, zt):
    L = geo(w)[1]; cuts = sorted((max(0, q[2]), min(L, q[3])) for q in (oz(w, o) for o in ops_[w['id']]) if q[0] < zt - 1e-6 and q[1] > zb + 1e-6); out, u = [], 0
    for a, b in cuts:
        if a - u >= .2: out.append((u, a))
        u = max(u, b)
    if L - u >= .2: out.append((u, L))
    return out
def hbar(k, mk, w, z, d, note):
    P = geo(w)[4]
    for a, b in band(w, z - d, z): c2[k] += 1; mem(f'{k}-{c2[k]:03d}', mk, 'lintel', (*P(a), z), (*P(b), z), f'RC-10x{round(d * 100)}', f'{STD} · {w["id"]}', US, f'{note} 0.10×{d:.2f} · {REB}')
def vbar(k, w, xy, note): c2[k] += 1; mem(f'{k}-{c2[k]:03d}', 'เสาเอ็น', 'stiffener', (*xy, w['bottom']), (*xy, w['top']), 'RC-10x10', f'{STD} · {w["id"]}', US, f'{note} 0.10×0.10 · {REB}'); vert.append((*xy, w['top']))
W4 = [w for w in m['walls'] if w['kind'] in MAS and w['bottom'] in (.9, 1.0) and w['top'] == 4.0]
for w in W4:
    a, L, ux, uy, P = geo(w); O = ops_[w['id']]
    for zh in sorted({r3(oz(w, o)[1]) for o in O}):
        rm = w['top'] - zh
        if rm > .099: hbar('LT', 'ทับหลัง', w, r3(zh + (.15 if rm > .149 else .10)), .15 if rm > .149 else .10, 'ทับหลังยาวตลอดผนัง')
    for zs in sorted({r3(oz(w, o)[0]) for o in O if OTs[o['type']].get('sill')}): hbar('LS', 'คานเอ็น', w, zs, .15, 'คานเอ็นใต้ช่อง ยาวตลอดผนัง')
    for o in O:
        _, _, u0, u1 = oz(w, o)
        for u in (u0 - .05, u1 + .05):
            if .05 <= u <= L - .05 and not near(P(u), .15): vbar('SA', w, P(u), 'เสาเอ็นข้างช่องเปิด')
# ผนังท่อนต่อเนื่องแนวเดียวกันไม่นับเป็นปลายลอย
def joined(w, xy): return any(v is not w and v['kind'] in MAS and v['bottom'] < 1.1 and v['top'] == 4 and min(math.dist(xy, p) for p in v['path']) < .12 for v in W4)
for w in W4:
    a, L, ux, uy, P = geo(w)
    for u in (min(.05, L / 2), max(L - .05, L / 2)):
        if not near(P(u), .16) and not joined(w, w['path'][0] if u < L / 2 else w['path'][1]): vbar('SE', w, P(u), 'เสาเอ็นปลายผนัง')
runs = collections.defaultdict(list)   # ผนังแนวเดียวกันที่ต่อกัน
for w in W4: runs[('H', w['path'][0][1]) if geo(w)[3] == 0 else ('V', w['path'][0][0])].append(w)
for w in W4:
    a, L, ux, uy, P = geo(w)
    if L >= 3 - 1e-6:
        us = sorted({0.0, L} | {min(max((v[0] - a[0]) * ux + (v[1] - a[1]) * uy, 0), L) for v in vert if abs((v[0] - a[0]) * uy - (v[1] - a[1]) * ux) <= .11 and -.16 <= (v[0] - a[0]) * ux + (v[1] - a[1]) * uy <= L + .16})
        for u0, u1 in zip(us, us[1:]):
            if u1 - u0 > 2.01 and not any(oz(w, o)[2] < u1 - .2 and oz(w, o)[3] > u0 + .2 for o in ops_[w['id']]):
                n = math.ceil((u1 - u0) / 2 - .01)
                for k in range(1, n): vbar('SM', w, P(u0 + (u1 - u0) * k / n), 'เสาเอ็นแบ่งช่วงผนังยาว')
    ax, c = ('H', a[1]) if uy == 0 else ('V', a[0]); u0 = a[0] if ax == 'H' else a[1]
    cov = any(q[1] == ax and abs(q[2] - c) <= .11 and q[3] - .11 <= u0 and u0 + L <= q[4] + .11 for q in rb) or all(any(q[1] == ax and abs(q[2] - c) <= .11 and q[3] - .11 <= u0 + L * f <= q[4] + .11 for q in rb) for f in (0, .25, .5, .75, 1))
    if cov: w['note'] = (w.get('note', '') + ' · ' if w.get('note') else '') + 'ยอดผนังชนท้องคานหลังคา ก่ออิฐยัด 45° ไม่มีคานเอ็นยอด'
    else: hbar('LW', 'คานเอ็น', w, w['top'], .15, 'คานเอ็นยอดผนัง')
    if w['top'] - w['bottom'] >= 3 - 1e-6 and not any(abs(oz(w, o)[k] - 2.5) < .45 for o in ops_[w['id']] for k in (0, 1)): hbar('LH', 'คานเอ็น', w, 2.5, .15, 'คานเอ็นกลางความสูง')
# ผนังหน้าจั่วเหนือคาน +4.40
def gable(pre, x, ys, f):
    a, b = ys; pts = sorted({a, b} | {v for v in GY.values() if a < v < b}); g = []
    for p, q in zip(pts, pts[1:]): n = math.ceil((q - p) / 2 - .01); g += [p + (q - p) * k / n for k in range(n)]
    g.append(b)
    for k, y in enumerate(g):
        yy = min(max(y, a + .05), b - .05); zt = f(yy) - .10
        if zt - 4.4 > .3: c2['SG'] += 1; mem(f'SG-{c2["SG"]:03d}', 'เสาเอ็น', 'stiffener', (x, yy, 4.40), (x, yy, zt), 'RC-10x10', f'{STD} · {pre}', US, f'เสาเอ็นผนังหน้าจั่ว 0.10×0.10 ห่างไม่เกิน 2.00 · {REB}')
    for p, q in zip(g, g[1:]): c2['LG'] += 1; mem(f'LG-{c2["LG"]:03d}', 'คานเอ็น', 'lintel', (x, p, f(p)), (x, q, f(q)), 'RC-10x15', f'{STD} · {pre}', US, f'คานเอ็นยอดผนังเอียงตามหลังคา 0.10×0.15 · {REB}')
    ym = [y for y in (a + (b - a) * k / 400 for k in range(401)) if f(y) >= 7.40]
    if ym: c2['LH'] += 1; mem(f'LH-{c2["LH"]:03d}', 'คานเอ็น', 'lintel', (x, min(ym), 5.90), (x, max(ym), 5.90), 'RC-10x15', f'{STD} · {pre}', US, f'คานเอ็นกลางความสูงผนังหน้าจั่ว ช่วงสูงเกิน 3.00 · {REB}')
for x in (-.05, 58.85): gable('GB', x, (0, 11), US_); gable('GB', x, (11, 21.7), UN)
gable('GB-3', 8.55, (21.8, 24.2), UN); gable('GB-11', 46.05, (21.8, 24.2), UN)
for w in m['walls']:
    if w['id'].startswith('GB-H'):
        a, L, ux, uy, P = geo(w); n = math.ceil(L / 2)
        for k in range(n + 1): xy = P(min(max(L * k / n, .05), L - .05)); c2['SG'] += 1; mem(f'SG-{c2["SG"]:03d}', 'เสาเอ็น', 'stiffener', (*xy, 4.4), (*xy, r3(w['top'] - .15)), 'RC-10x10', f'{STD} · {w["id"]}', US, f'เสาเอ็นผนังเหนือคาน · {REB}')
        c2['LG'] += 1; mem(f'LG-{c2["LG"]:03d}', 'คานเอ็น', 'lintel', (*P(0), r3(w['top'])), (*P(L), r3(w['top'])), 'RC-10x15', f'{STD} · {w["id"]}', US, f'คานเอ็นยอดผนัง · {REB}')
for x in m['members']:
    if x['id'].startswith('ST-'): x['note'] += f' · {REB} ({STD})'
print('เสาเอ็น/ทับหลัง', dict(c2))
# ผนังก่อเต็มความสูงที่ไม่มีคานพื้นรองรับ
bad = []
for w in W4:
    a, L, ux, uy, P = geo(w); ax, c = ('H', a[1]) if uy == 0 else ('V', a[0]); u0 = a[0] if ax == 'H' else a[1]
    if not all(any(q[1] == ax and abs(q[2] - c) <= .16 and q[3] - .11 <= u0 + L * f <= q[4] + .11 for q in fl) for f in (.1, .5, .9)): bad.append(f'{w["id"]} ({w["kind"]}) {loc(ax, c, u0, u0 + L)}')
print('ผนังก่อไม่มีคานรองรับ', bad)
use = {x['section'] for x in m['members']} | {'BOX50x50x2.3'}; m['sections'] = [s for s in m['sections'] if s['id'] in use]
refd = {x[k] for x in m['members'] for k in 'ij'} | {s['node'] for s in sup}; m['nodes'] = [n for n in m['nodes'] if n['id'] in refd]
m['meta']['stage'] = 2; m.pop('quantities', None); m.pop('qty_calc', None)
m['history'].append({'at': datetime.date.today().isoformat(), 'by': 'Claude', 'sections': ['materials', 'sections', 'members', 'supports', 'slabs', 'walls', 'stairs', 'roofs'], 'note': 'Step 2 โครงสร้าง อ่านจากแบบ S.0.01–S.3.02 REV090969'})
json.dump(m, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(m['members']), collections.Counter(x['type'] for x in m['members']), len(m['nodes']), 'support', len(sup))

#!/usr/bin/env python3
"""ท11 Step 4 วัสดุ/ผิว: python3 build4.py <step3.bm.json> <out>  (หน่วยเมตร)
หน้าตั้งทุกหน้า (ผนัง เสา คาน ขอบพื้น) หาด้วยวิธีเดียว: กล่องทุกชิ้น → หน้ากล่องส่วนที่ไม่มีกล่องอื่นทับ → แบ่งตามห้องที่อยู่ด้านหน้า"""
import json, sys, math, datetime, collections, copy
m = json.load(open(sys.argv[1], encoding='utf-8'))
FD, AS = 'from_drawing', 'assumed'
R3 = lambda v: round(v + 0.0, 3)
def num(v): s = f'{v:.3f}'.rstrip('0').rstrip('.'); return s or '0'
F, QC = [], {}
WL = {w['id']: w for w in m['walls']}; SL = {s['id']: s for s in m['slabs']}; ND = {n['id']: n for n in m['nodes']}; SEC = {s['id']: s for s in m['sections']}
OT = m['opening_types']
def add(id_, kind, spec, src, st=FD, note='', **k):
    f = {'id': id_, 'kind': kind, 'spec': spec, 'status': st, 'src': src}
    calc = k.pop('calc', None)
    if note: f['note'] = note
    f.update({a: b for a, b in k.items() if b is not None}); F.append(f)
    if calc: QC[id_] = calc
    return f

SP = {'F1': 'พื้น คสล. ทา Epoxy Self Leveling', 'F2': 'พื้นปูกระเบื้องเซรามิค 30x30 ซม. ผิวหยาบ', 'F3': 'พื้นปูกระเบื้องเซรามิค 30x30 ซม. ผิวหยาบ',
      'F4': 'พื้น คสล. ผิวขัดหยาบเซาะร่องฝังเส้น PVC 1x1 ซม.', 'P': 'ผนังฉาบปูนเรียบทาสีน้ำอะคริลิก', 'G': 'ผนังเบาทาสีน้ำอะคริลิก',
      'T': 'ผนังกรุกระเบื้อง 30x60 ซม. ผิวมัน ขอบคิ้วอลูมิเนียม',
      'C1': 'ฝ้ายิปซัมบอร์ดฉาบเรียบทาสี หนาไม่น้อยกว่า 9 มม. โครงคร่าวเหล็กชุบสังกะสี', 'C2': 'ฝ้ายิปซัมบอร์ดฉาบเรียบทาสี ชนิดกันชื้น หนาไม่น้อยกว่า 9 มม. โครงคร่าวเหล็กชุบสังกะสี',
      'C3': 'ฝ้าชายคาระแนงไม้เทียม โครงคร่าวเหล็กชุบสังกะสี'}
LK = {'F1': {'pat': 'plain'}, 'F2': {'pat': 'tile', 'cell': [0.3, 0.3]}, 'F3': {'pat': 'tile', 'cell': [0.3, 0.3]}, 'F4': {'pat': 'concrete'}, 'T': {'pat': 'tile', 'cell': [0.3, 0.6]},
      'C1': {'pat': 'plain'}, 'C2': {'pat': 'plain'}, 'C3': {'pat': 'wood'}}
TILE_H = 1.75
WET = {'S-T07', 'S-T08', 'S-T09', 'S-T10', 'S-T01', 'S-T02', 'S-T03', 'S-T05', 'S-T06', 'S-T04', 'S-SH1', 'S-SH2'}
INT = WET | {f'S-CR{i}' for i in range(1, 9)} | {'S-STO', 'S-CLN'}
bb = lambda P: (min(p[0] for p in P), min(p[1] for p in P), max(p[0] for p in P), max(p[1] for p in P))
SB = {k: bb(s['polygon']) for k, s in SL.items()}
RCEIL = {k: (3.6 if k == 'S-T04' else 3.5) if k in WET else 4.0 for k in SL}

# ---------------------------------------------------------------- ผนังเตี้ยหลังโถ (แบบขยายห้องน้ำ A.6.01–A.6.04) + แผงกั้นห้องน้ำ
LG = [('T01', 0.1, 2.7, 21.65), ('T02', 5.85, 7.7, 21.65), ('T05', 46.9, 48.75, 21.65), ('T06', 51.9, 54.6, 21.65),
      ('T07', 0.95, 3.65, 6.55), ('T08', 5.1, 8.5, 6.55), ('T09', 49.75, 53.3, 6.55), ('T10', 55.2, 57.9, 6.55)]
for r, x0, x1, y in LG:
    w = {'id': 'LG-' + r, 'kind': 'brick_mon', 't': 0.1, 'path': [[x0, y], [x1, y]], 'bottom': 0.9, 'top': 1.8, 'status': FD, 'src': 'A.2.01, A.6.01–A.6.04 แบบขยายห้องน้ำ', 'mark': '3|3',
         'note': 'ผนังก่อเตี้ยหลังโถสุขภัณฑ์ สูง 0.90 จากพื้นห้องน้ำ กรุกระเบื้องหน้าและหลังผนัง (อ่านเพิ่มใน Step 4)'}
    m['walls'].append(w); WL[w['id']] = w
PT = {'T01': ([.875, 1.775, 2.675], 0, 3.65, 4), 'T02': ([5.875, 6.775, 7.675], 5.0, 7.7, 3), 'T05': ([46.925, 47.825, 48.725], 46.9, 49.65, 3), 'T06': ([51.925, 52.825, 53.725], 50.95, 54.6, 4),
      'T07': ([.975, 1.875, 2.775], .95, 3.65, 3), 'T08': ([5.925, 6.825, 7.725], 5.0, 8.6, 4), 'T09': ([50.575, 51.475, 52.375], 49.65, 53.3, 4), 'T10': ([56.075, 56.975, 57.875], 55.2, 57.9, 3)}
for r, (xs, x0, x1, nd) in PT.items():
    N = r in ('T01', 'T02', 'T05', 'T06'); yf = 20.125 if N else 8.075; y0, y1 = (20.15, 21.6) if N else (6.6, 8.05)
    segs = [[[x, y0], [x, y1]] for x in xs] + [[[x0, yf], [x1, yf]]]
    for i, p in enumerate(segs):
        id_ = f'PN-{r}-{i + 1}'; L = math.dist(*p)
        w = {'id': id_, 'kind': 'other', 't': 0.05, 'attached': True, 'path': p, 'bottom': 1.0, 'top': 2.1, 'status': FD, 'src': 'A.2.01, A.6.01–A.6.04', 'note': 'แผงกั้นห้องน้ำสำเร็จรูป สูง 1.20 จากพื้น ลอยพื้น 0.10' + (f' · ด้านหน้ารวมบานประตู {nd} บาน กว้าง 0.60' if i == 3 else '')}
        m['walls'].append(w); WL[id_] = w
        add('PNF-' + id_[3:], 'other', 'แผงกั้นห้องน้ำสำเร็จรูปพร้อมประตู สูง 1.20 ม.', 'A.2.01, A.6.01–A.6.04', wall=id_, room=SL['S-' + r]['use'], qty=R3(L * 1.2), unit='ตร.ม.', calc=f'ยาว {num(L)} × สูง 1.2')

# ---------------------------------------------------------------- กล่องทุกชิ้น
BX = []   # (id, x0, y0, x1, y1, z0, z1)
def wbox(w):
    (a, b), t = w['path'], w['t'] / 2
    x0, x1 = sorted((a[0], b[0])); y0, y1 = sorted((a[1], b[1]))
    return (x0 - t, y0, x1 + t, y1) if abs(a[0] - b[0]) < 1e-9 else (x0, y0 - t, x1, y1 + t)
SKIPW = lambda w: w['kind'] == 'other' or w['id'].startswith('SK-ST1') or w['id'].startswith('SK-RP2')
for w in m['walls']:
    if not SKIPW(w): BX.append((w['id'], *wbox(w), w['bottom'], w['top']))
MB = {}
def hsec(s): return s.get('b') or s['dims']['b'], s.get('h') or s['dims']['h']
for x in m['members']:
    s = SEC[x['section']]
    if s['kind'] != 'rc_rect': continue
    a, b = ND[x['i']], ND[x['j']]; bw, h = hsec(s)
    if x['type'] in ('column', 'stiffener'): bx = (a['x'] - bw / 2, a['y'] - h / 2, a['x'] + bw / 2, a['y'] + h / 2, min(a['z'], b['z']), max(a['z'], b['z']))
    else:
        x0, x1 = sorted((a['x'], b['x'])); y0, y1 = sorted((a['y'], b['y'])); z = a['z']
        bx = (x0 - bw / 2, y0, x1 + bw / 2, y1, z - h, z) if x1 - x0 < 1e-6 else (x0, y0 - bw / 2, x1, y1 + bw / 2, z - h, z)
    RAMPB = x['type'] == 'beam' and x['mark'] == 'B7' and s['h'] == 0.4   # คานใต้ทางลาด: คิดกับหน้าข้างทางลาด
    MB[x['id']] = None if RAMPB else bx
    if not RAMPB: BX.append((x['id'], *bx))
for s in m['slabs']:
    if s.get('ramp') or s['id'] in ('S-ST1-B', 'S-WT5a', 'S-WT5b') or s['id'].startswith('S-RP'): continue
    BX.append((s['id'], *SB[s['id']], s['top'] - s['t'], s['top']))
GRID = collections.defaultdict(list)
for q in BX:
    for i in range(int((q[1] - .1) // 2), int((q[3] + .1) // 2) + 1):
        for j in range(int((q[2] - .1) // 2), int((q[4] + .1) // 2) + 1): GRID[i, j].append(q)
def hit(x, y, z, me):
    return any(q[0] != me and q[1] < x < q[3] and q[2] < y < q[4] and q[5] < z < q[6] for q in GRID[int(x // 2), int(y // 2)])

# ---------------------------------------------------------------- พื้นที่ด้านหน้า: (ห้อง, พื้น, ฝ้า)
soffS = lambda y: 4.13 + 0.268 * (y + 1.5); soffN = lambda y: 8.48 - 0.268 * (y - 9.5)
def space(x, y):
    if 27.9 < x < 30.9 and 21.8 < y < 23.6: return 'ST-03', min(.9, .15 * math.ceil((23.6 - y) / .3 - 1e-6)), 4.0
    if 27.9 < x < 30.9 and 23.6 <= y < 24.3: return 'ST-03', 0.0, 4.0
    if 27.9 < x < 30.9 and 3.6 < y < 6.45: return 'ST-02', min(1.0, .4 + .1 * math.ceil((y - 3.6) / .48 - 1e-6)), 4.0
    if 58.3 < x < 60.1 and 9.6 < y < 10.9: return 'ST-04', min(.9, .15 * math.ceil((60.1 - x) / .3 - 1e-6)), soffS(y)
    best = None
    for k, (x0, y0, x1, y1) in SB.items():
        if x0 < x < x1 and y0 < y < y1 and k not in ('S-ST1-B', 'S-WT5a', 'S-WT5b'):
            s = SL[k]; z = s['top']; rp = s.get('ramp')
            if rp: z = rp['high'] - (rp['high'] - rp['low']) * (x - x0) / (x1 - x0)
            if best is None or z > best[1]: best = (k, z, 4.0)      # เหนือฝ้าห้องน้ำถึงท้องคาน +4.00 ฉาบเรียบทาสี (Earth 30 ธ.ค.)
    if best and not (best[0].startswith(('S-RP1', 'S-ST1'))): return best
    cap = soffS(y) if y < 10.96 else soffN(y)
    return (best[0], best[1], cap) if best else ('OUT', 0.0, cap)
ZB = sorted({0, .1, .15, .2, .3, .4, .5, .6, .7, .75, .8, .9, 1.0, 3.5, 3.6, 4.0, .9 + TILE_H, 1.0 + TILE_H})
UX = sorted({v for b in SB.values() for v in (b[0], b[2])} | {30.9, 27.9, 60.1} | {60.1 - .3 * i for i in range(7)}); UY = sorted({v for b in SB.values() for v in (b[1], b[3])} | {23.6 - .3 * i for i in range(7)} | {3.6 + .48 * i for i in range(6)})
CLAIM = collections.defaultdict(list)

def face(me, bx, side):
    """หน้าหนึ่งของกล่อง → ช่องที่โผล่ [(key, u0, u1, z0, z1)] · key = (ห้อง, ป้าย, ภายนอก)"""
    x0, y0, x1, y1, zb, zt = bx
    ax = 0 if side in 'SN' else 1                                  # แกนที่หน้าทอดไป
    c = {'S': y0, 'N': y1, 'W': x0, 'E': x1}[side]; n = {'S': (0, -1), 'N': (0, 1), 'W': (-1, 0), 'E': (1, 0)}[side]
    a, b = (x0, x1) if ax == 0 else (y0, y1); d = n[0] + n[1]; pk = (side, round(c, 3)); cl = CLAIM[pk]
    P = lambda u, o: (u, c + d * o) if ax == 0 else (c + d * o, u)
    near = set()
    for i in range(int(a // 2), int(b // 2) + 1):
        xx, yy = P(i * 2 + 1 if a <= i * 2 + 1 <= b else min(max(i * 2 + 1, a), b), .002); near |= set(GRID[int(xx // 2), int(yy // 2)])
    i0, i1 = (1, 3) if ax == 0 else (2, 4); j0, j1 = (2, 4) if ax == 0 else (1, 3); pp = c + d * .002
    cov = [q for q in near if q[0] != me and q[j0] < pp < q[j1] and q[i0] < b and q[i1] > a and q[5] < zt and q[6] > zb]
    cut = lambda vs, lo, hi: [lo] + sorted({round(v, 4) for v in vs if lo + 1e-4 < v < hi - 1e-4}) + [hi]
    cs = [c4 for c4 in cl if c4[0] < b and c4[1] > a and c4[2] < zt and c4[3] > zb]
    U = cut([v for q in cov for v in (q[i0], q[i1])] + [v for q in cs for v in q[:2]] + (UX if ax == 0 else UY), a, b)
    Z = cut([v for q in cov for v in (q[5], q[6])] + [v for q in cs for v in q[2:]] + ZB, zb, zt)
    out = []
    for u0, u1 in zip(U, U[1:]):
        um = (u0 + u1) / 2; rm, fl, ce = space(*P(um, .03))
        if me == 'CL-E': rm, fl, ce = ('OUT', 7.6, 9) if side == 'S' else ('SKIP', 9, 9)
        for z0, z1 in zip(Z, Z[1:]):
            lo, hi = max(z0, fl), min(z1, ce); zm = (z0 + z1) / 2
            if hi - lo < .004: continue
            zm = (lo + hi) / 2
            if any(q[i0] < um < q[i1] and q[5] < zm < q[6] for q in cov) or any(q[0] < um < q[1] and q[2] < zm < q[3] for q in cs): continue
            wet = rm in WET and zm < SL[rm]['top'] + TILE_H
            tag = 'T' if wet or (me.startswith('KW-') and rm in ('S-BR1', 'S-BR2')) else 'F3' if rm.startswith(('S-ST1', 'ST-')) and zm < 1.0 and me.startswith(('S-', 'B', 'W-GB', 'G-')) else 'P'
            out.append([(rm, tag, rm not in INT), u0, u1, lo, hi])
    cl.append((a, b, zb, zt)); return merge(out), P, n
def merge(cs):
    cs = [list(c) for c in cs]
    for lo, hi, a, b in ((3, 4, 1, 2), (1, 2, 3, 4)):               # ต่อแนวตั้ง แล้วแนวราบ
        cs.sort(key=lambda c: (c[0], c[a], c[b], c[lo])); o = []
        for c in cs:
            p = o[-1] if o else None
            if p and p[0] == c[0] and abs(p[a] - c[a]) < 1e-6 and abs(p[b] - c[b]) < 1e-6 and abs(p[hi] - c[lo]) < 1e-6: p[hi] = c[hi]
            else: o.append(c)
        cs = o
    return cs

OPS = collections.defaultdict(list)
for o in m['openings']: OPS[o['wall']].append(o)
def rname(k): return {'OUT': 'ภายนอกอาคาร', 'ST-02': 'บันได 02', 'ST-03': 'บันได 03', 'ST-04': 'บันได 04'}.get(k) or SL[k]['use']
ROWS = []; AREA = collections.defaultdict(float)
for w in [w for w in m['walls'] if not SKIPW(w)]:
    a, b = w['path']; bx = (*wbox(w), w['bottom'], w['top']); ax = 0 if abs(a[1] - b[1]) < 1e-9 else 1; s0 = a[ax]; sg = 1 if b[ax] > a[ax] else -1
    L = math.dist(a, b); gyp = w['kind'] == 'gypsum'; pa = {'int': 0.0, 'ext': 0.0}
    left = {(0, 1): 'N', (0, -1): 'S', (1, 1): 'W', (1, -1): 'E'}[ax, sg]
    for side in ('SNWE'):
        lng = side in ('SN' if ax == 0 else 'WE'); sd = ('L' if side == left else 'R') if lng else 'E'
        cells, P, n = face(w['id'], bx, side)
        ops = [(s0 + sg * (o['at'] - OT[o['type']]['w'] / 2), s0 + sg * (o['at'] + OT[o['type']]['w'] / 2), w['bottom'] + (o.get('sill', OT[o['type']].get('sill')) or 0), OT[o['type']]['h']) for o in OPS[w['id']]] if lng else []
        ops = [(min(p, q), max(p, q), z, z + h) for p, q, z, h in ops]
        grp = collections.OrderedDict()
        for c in cells: grp.setdefault(c[0], []).append(c)
        for (rm, tag, ext), cs in grp.items():
            expr, q, faces = [], 0.0, []
            for _, u0, u1, z0, z1 in cs:
                e = f'{num(u1 - u0)} × {num(z1 - z0)}'; q += round(u1 - u0, 3) * round(z1 - z0, 3); rest = [(u0, u1, z0, z1)]
                for p0, p1, q0, q1 in ops:
                    du, dz = min(p1, u1) - max(p0, u0), min(q1, z1) - max(q0, z0)
                    if du > .001 and dz > .001:
                        e += f' − ช่องเปิด {num(du)} × {num(dz)}'; q -= round(du, 3) * round(dz, 3)
                        rest = [r for k0, k1, h0, h1 in rest for r in (((k0, k1, h0, h1),) if min(k1, p1) - max(k0, p0) < 1e-6 or min(h1, q1) - max(h0, q0) < 1e-6 else
                                ((k0, min(p0, k1), h0, h1), (max(p1, k0), k1, h0, h1), (max(k0, p0), min(k1, p1), h0, max(q0, h0)), (max(k0, p0), min(k1, p1), min(q1, h1), h1))) if r[1] - r[0] > 1e-3 and r[3] - r[2] > 1e-3]
                expr.append(e); faces += rest
            if q < .004: continue
            it = 'ภายนอก' if ext else 'ภายใน'; plain = tag == 'P'
            spec = (SP['G' if gyp else 'P'] + ' ' + it) if plain else SP['T']
            k = sum(1 for f in F if f['id'].startswith(f'WF-{w["id"]}-{side}')) + 1
            fid = f'WF-{w["id"]}-{side}{k}'
            as_ = not plain and w['id'].startswith('W-') is False and not w['id'].startswith(('LG', 'KW'))
            f = add(fid, 'wall', spec, 'A.2.01 ป้ายผนัง, A.4.01, A.6.05', wall=w['id'], tag='1' if plain else '2', room=rname(rm), qty=R3(q), unit='ตร.ม.', calc=' + '.join(expr), side=sd)
            one = lng and plain and len(cs) == 1 and cs[0][4] >= w['top'] - .001 and cs[0][3] <= w['bottom'] + .101
            if one:
                us = sorted(abs(v - s0) for v in cs[0][1:3]); f['u'] = [R3(us[0]), R3(us[1])]; f['height'] = R3(cs[0][4] - cs[0][3])
            else:
                f['side'] = 'E'; f['faces'] = [{'p': [[R3(v) for v in P(u0, 0)], [R3(v) for v in P(u1, 0)]], 'n': list(n), 'z': [R3(z0), R3(z1)]} for u0, u1, z0, z1 in faces]
            if plain:
                f['counted_by'] = 'wall'; pa['ext' if ext else 'int'] += f['qty']; AREA['ผนังทาสี' + it + (' ผนังเบา' if gyp else '')] += f['qty']
            else: f['look'] = LK['T']; AREA['ผนังกระเบื้อง'] += f['qty']
            ROWS.append((w['id'], w.get('mark') or '-', side, rname(rm), 'ทาสี' if plain else 'กระเบื้อง', ' + '.join(expr), f['qty']))
    pa = {k: R3(v) for k, v in pa.items()}
    w.update({'plaster': not gyp, 'paint': True, 'finish_sides': 2, 'paint_area': pa}); 
    if not gyp: w['plaster_area'] = dict(pa)
for r, x0, x1, y in LG:
    yy = [21.6, 21.7] if y > 20 else [6.5, 6.6]
    add(f'WT-LG-{r}', 'wall', SP['T'], 'A.6.01–A.6.04', wall='LG-' + r, side='T', tag='2', z=1.8, rects=[[x0, yy[0], x1, yy[1]]], qty=R3((x1 - x0) * .1), unit='ตร.ม.', room=SL['S-' + r]['use'], look=LK['T'])
    AREA['ผนังกระเบื้อง'] += (x1 - x0) * .1

# ---------------------------------------------------------------- โครงสร้างที่โผล่
order = {'column': 0, 'tie_beam': 1, 'beam': 1, 'lintel': 2, 'stiffener': 3}
IT = [(x['id'], MB[x['id']], x['type']) for x in sorted((x for x in m['members'] if MB.get(x['id'])), key=lambda x: order.get(x['type'], 9))]
IT += [(s['id'], next(q for q in BX if q[0] == s['id'])[1:], 'slab') for s in m['slabs'] if any(q[0] == s['id'] for q in BX)]
NMT = {'column': 'เสา', 'tie_beam': 'คาน', 'beam': 'คาน', 'lintel': 'ทับหลัง', 'stiffener': 'เสาเอ็น', 'slab': 'ขอบพื้น'}
SROW = collections.defaultdict(float)
for id_, bx, tp in IT:
    fs = []
    for side in 'SNWE':
        cells, P, n = face(id_, bx, side)
        for (rm, tag, ext), u0, u1, z0, z1 in cells:
            if (u1 - u0) * (z1 - z0) < .0015: continue
            fc = {'p': [[R3(v) for v in P(u0, 0)], [R3(v) for v in P(u1, 0)]], 'n': list(n), 'z': [R3(z0), R3(z1)], 'tag': '1' if tag == 'P' else '2'}
            if ext: fc['ext'] = True
            if tag != 'P': fc['spec'] = SP['T'] if tag == 'T' else SP['F3']
            fs.append(fc); SROW[NMT[tp], 'ภายนอก' if ext else 'ภายใน', {'P': 'ฉาบ+ทาสี', 'T': 'กระเบื้องผนัง', 'F3': 'กระเบื้องพื้น (ลูกตั้ง)'}[tag]] += (u1 - u0) * (z1 - z0)
    if fs: add('CS-' + id_, 'struct', f'ฉาบปูนโครงสร้าง ({NMT[tp]}) ทาสีน้ำอะคริลิก', 'A.2.01, A.3.01, A.3.02, A.4.01', member=id_, faces=fs)
# หลังทับหลังเตี้ยบนผนังบล็อกช่องลม +1.70
for x in m['members']:
    if x['type'] == 'lintel' and abs(ND[x['i']]['z'] - 1.7) < 1e-6:
        b = MB[x['id']]; L = max(b[2] - b[0], b[3] - b[1])
        add('CT-' + x['id'], 'other', 'ฉาบปูนทาสีหลังทับหลังผนังบล็อกช่องลม', 'A.2.01, A.4.01', rects=[[R3(v) for v in b[:4]]], z=1.7, qty=R3(L * .1), unit='ตร.ม.')

# ---------------------------------------------------------------- พื้น บันได ทางลาด
MK = {}
for s in m['slabs']:
    if s['id'] in ('S-WT5a', 'S-WT5b', 'S-ST1-B'): continue
    k = s['mark'] if s['mark'] in ('F1', 'F2', 'F3', 'F4') else 'F3'; P = s['polygon']; x0, y0, x1, y1 = SB[s['id']]; kf = 1
    e = f'{num(x1 - x0)} × {num(y1 - y0)}'
    if s.get('ramp'): kf = math.hypot(1, (s['ramp']['high'] - s['ramp']['low']) / (x1 - x0))
    f = add('FF-' + s['id'][2:], 'floor', SP[k], 'A.2.01 สัญลักษณ์พื้น, A.0 รายการวัสดุพื้น', room=s['use'], z=s['top'], polygon=copy.deepcopy(P), ramp=s.get('ramp'), look=LK[k], unit='ตร.ม.',
            qty=R3((x1 - x0) * (y1 - y0) * kf), note=f'{k} · ขอบถึงศูนย์ผนังตามผืนพื้นโครงสร้าง')
    if not s.get('level'): pass
    else: f['level'] = s['level']
    if kf != 1: QC[f['id']] = f'{e} × ตัวคูณแนวเอียง {kf:.6f}'
    MK[k] = MK.get(k, 0) + f['qty']
tr = {'ST-02': [[27.9, R3(3.6 + .48 * i), 30.9, R3(min(3.6 + .48 * (i + 1), 6.45)), .5 + .1 * i] for i in range(5)] + [[27.9, 6.0, 30.9, 6.45, 1.0]],
      'ST-03': [[27.9, R3(23.6 - .3 * (i + 1)), 30.9, R3(23.6 - .3 * i), .15 * (i + 1)] for i in range(6)],
      'ST-04': [[R3(60.1 - .3 * (i + 1)), 9.6, R3(60.1 - .3 * i), 10.9, .15 * (i + 1)] for i in range(6)]}
for sid, T in tr.items():
    for i, (x0, y0, x1, y1, z) in enumerate(T): add(f'FF-{sid}-{i + 1}', 'floor', SP['F3'], 'A.2.01, A.7.01, A.7.02', room=rname(sid), z=R3(z), rects=[[x0, y0, x1, y1]], look=LK['F3'], qty=R3((x1 - x0) * (y1 - y0)), unit='ตร.ม.', note='F3 ลูกนอนบันได')
    fc = []; rh = .1 if sid == 'ST-02' else .15; zb = .4 if sid == 'ST-02' else 0
    for i in range(6):
        x0, y0, x1, y1, z = T[i]
        p, n = ([[x0, y0], [x1, y0]], [0, -1]) if sid == 'ST-02' else ([[x0, y1], [x1, y1]], [0, 1]) if sid == 'ST-03' else ([[x1, y0], [x1, y1]], [1, 0])
        fc.append({'p': p, 'n': n, 'z': [R3(z - rh), R3(z)], 'tag': '2', 'ext': True, 'spec': SP['F3']})
    if sid != 'ST-02':
        x0, y0, x1, y1, z = T[5]; pl = SL['S-HALL-2'] if sid == 'ST-03' else None
        fc.append({'p': [[x0, y0], [x1, y0]] if sid == 'ST-03' else [[x0, y0], [x0, y1]], 'n': [0, 1] if sid == 'ST-03' else [1, 0], 'z': [.9, 1.0], 'tag': '2', 'ext': True, 'spec': SP['F3']})
    slope = [];  # ข้างบันได 04 เปิดสองข้าง: ฉาบทาสี
    if sid == 'ST-04':
        for x0, y0, x1, y1, z in T:
            for y, d in ((9.6, -1), (10.9, 1)):
                if x0 >= 58.89: fc.append({'p': [[x0, y], [x1, y]], 'n': [0, d], 'z': [0.0, R3(z)], 'tag': '1', 'ext': True})
    # ลูกตั้งขั้นสุดท้ายถึง +1.00 ถูกคิดเป็นหน้าคาน/ขอบพื้นแล้วหรือไม่ → ตัดซ้ำ
    if sid != 'ST-02':
        last = fc[6]
        for f in F:
            if f['kind'] == 'struct':
                f['faces'] = [q for q in f['faces'] if not (q['n'] == last['n'] and abs(q['p'][0][1 if sid == 'ST-03' else 0] - last['p'][0][1 if sid == 'ST-03' else 0]) < .02 and q['z'][0] >= .89 and q['z'][1] <= 1.001 and q['p'][0][0] >= last['p'][0][0] - .02 and q['p'][1][0] <= last['p'][1][0] + .02 and q['p'][0][1] >= 9.5 and q['p'][1][1] <= 21.9)]
    add(f'SF-{sid}', 'struct', SP['F3'], 'A.7.01, A.7.02', member=sid, faces=fc)
for f in F:                                                   # คานข้างบันได 03 เหนือลูกนอน = ผนังนอก ฉาบทาสี ไม่ใช่กระเบื้องบันได
    if f['kind'] == 'struct' and str(f.get('member', '')).startswith('B7-'):
        for q in f['faces']:
            if q.get('spec') == SP['F3'] and all(abs(p[0] - x) < .02 for p in q['p'] for x in [27.9 if q['p'][0][0] < 29 else 30.9]) and 21.9 < q['p'][0][1] < 23.7: q['tag'] = '1'; q.pop('spec')
F[:] = [f for f in F if f['kind'] != 'struct' or f['faces']]
# หน้าข้างทางลาด + คัน
def band(id_, y, base, parts, mem):
    fc = []
    for x0, x1, za, zb in parts:                                   # za, zb = ผิวลาดที่ x0, x1
        nn = max(1, round((x1 - x0) / .3)) if abs(za - zb) > 1e-6 else 1
        for i in range(nn):
            u0, u1 = x0 + (x1 - x0) * i / nn, x0 + (x1 - x0) * (i + 1) / nn; zz = za + (zb - za) * (i + .5) / nn
            fc.append({'p': [[R3(u0), y], [R3(u1), y]], 'n': [0, -1], 'z': [base, R3(zz + .1)], 'tag': '1', 'ext': True})
            fc.append({'p': [[R3(u0), R3(y + .1)], [R3(u1), R3(y + .1)]], 'n': [0, 1], 'z': [R3(zz), R3(zz + .1)], 'tag': '1', 'ext': True})
    L = parts[-1][1] - parts[0][0]
    add(id_, 'struct', 'ฉาบปูนโครงสร้าง (หน้าข้างและคันทางลาด) ทาสีน้ำอะคริลิก', 'A.2.01, A.7.02, S.3.02', AS, member=mem, faces=fc, note='แบบไม่ระบุผิวหน้าข้างทางลาดและคัน ใช้ฉาบทาสีภายนอกเหมือนฐานอาคาร')
    add(id_ + '-T', 'other', 'ฉาบปูนทาสีหลังคันทางลาด', 'A.2.01, A.7.02', AS, qty=R3(L * .1), unit='ตร.ม.', calc=f'ยาว {num(L)} × 0.1', note='คิดตามแนวราบ')
band('RF-RP1', -1.6, 0.0, [(30.9, 32.4, .4, .4), (32.4, 36, .4, .2), (36, 37.5, .2, .2), (37.5, 40.5, .2, 0)], 'S-RP1-1')
band('RF-RP2', 4.9, 0.4, [(30.9, 32.4, 1, 1), (32.4, 36, 1, .8), (36, 37.5, .8, .8), (37.5, 42.3, .8, .4)], 'S-RP2-1')
add('RF-RP1-W', 'struct', 'ฉาบปูนโครงสร้าง (หน้าข้างทางลาด) ทาสีน้ำอะคริลิก', 'A.2.01, A.7.02', AS, member='S-RP1-L1', faces=[{'p': [[30.9, -1.6], [30.9, -.1]], 'n': [-1, 0], 'z': [.3, .4], 'tag': '1', 'ext': True}], note='หน้าข้างชานพักด้านบันได 01')
add('RF-RP2-W', 'struct', 'ฉาบปูนโครงสร้าง (หน้าข้างทางลาด) ทาสีน้ำอะคริลิก', 'A.2.01, A.7.02', AS, member='S-RP2-L1', faces=[{'p': [[30.9, 4.9], [30.9, 6.0]], 'n': [-1, 0], 'z': [.8, 1.0], 'tag': '1', 'ext': True}], note='หน้าข้างชานพักด้านบันได 02 เหนือขั้นบันได')

# ---------------------------------------------------------------- ฝ้า
def wall_on(x, y): return any(not SKIPW(w) and w['bottom'] < 3.3 and w['top'] > 3.9 and (lambda b: b[0] - .001 <= x <= b[2] + .001 and b[1] - .001 <= y <= b[3] + .001)(wbox(w)) for w in m['walls'])
def inner(b):
    x0, y0, x1, y1 = b; o = list(b)
    for i, pts in enumerate(([(x0, y0 + (y1 - y0) * t) for t in (.1, .3, .5, .7, .9)], [(x0 + (x1 - x0) * t, y0) for t in (.1, .3, .5, .7, .9)], [(x1, y0 + (y1 - y0) * t) for t in (.1, .3, .5, .7, .9)], [(x0 + (x1 - x0) * t, y1) for t in (.1, .3, .5, .7, .9)])):
        s = 1 if i < 2 else -1
        for d in (0, .05, .1):
            if sum(wall_on(px + (s * d if i in (0, 2) else 0), py + (s * d if i in (1, 3) else 0)) for px, py in pts) >= 3: o[i] = b[i] + s * (d + .05 if d < .1 else .1); break
    return [R3(v) for v in o]
CEQ = collections.defaultdict(float)
def ceil(id_, k, rect, z, room, st=FD, note=''):
    x0, y0, x1, y1 = rect; f = add('CL-' + id_, 'ceiling', SP[k], 'A.2.03 แปลนฝ้าเพดาน, A.4.01', st, note, rects=[rect], z=z, room=room, look=LK[k], qty=R3((x1 - x0) * (y1 - y0)), unit='ตร.ม.'); CEQ[k] += f['qty']
for k, s in SL.items():
    if k.startswith(('S-WT', 'S-RP', 'S-ST1')): continue
    if k in WET:
        sh = k.startswith('S-SH'); ceil(k[2:], 'C2', inner(SB[k]), RCEIL[k], s['use'], AS if sh else FD, 'แปลนฝ้าไม่ระบุชนิด (เขียน –) ใช้ฝ้ากันชื้น +3.50 เหมือนห้องน้ำ' if sh else '')
    else: ceil(k[2:], 'C1', inner(SB[k]), 4.0, s['use'])
ceil('WT', 'C1', [15.1, -.1, 43.7, 6.4], 4.0, 'พื้นที่พักคอย บันได 02 ทางลาด 02', AS, 'แบบระบุ C1 แต่ไม่เขียนระดับ ใช้ +4.00 เท่าภายในอาคาร')
ceil('ST3', 'C1', [27.9, 21.8, 30.9, 24.3], 4.0, 'เหนือบันได 03', AS, 'แบบไม่ระบุฝ้าเหนือบันได 03 ใช้ C1 +4.00')
kf = math.hypot(1, .268)
S_ = [[-1.5, -1.5, 60.3, -.1], [-1.5, -.1, -.1, 10.96], [58.9, -.1, 60.3, 10.96]]
N_ = [[-1.5, 9.5, 60.3, 10.92], [-1.5, 10.92, -.1, 23.2], [58.9, 10.92, 60.3, 23.2], [-.1, 21.8, 8.5, 23.2], [46.1, 21.8, 58.9, 23.2], [7.1, 23.2, 8.5, 25.7], [46.1, 23.2, 47.5, 25.7], [8.5, 24.3, 46.1, 25.7]]
n1 = 'เอียงตามจันทัน ผิวฝ้า = ท้องจันทัน − 0.035'; n2 = 'เอียงตามจันทัน ผิวฝ้าอยู่ใต้ท้องสะพาน 125 มม. เพื่อปิดสะพานที่ยื่นถึงขอบหลังคา · **มาร์ก:** A.4.01 เขียนฝ้าชิดใต้จันทัน แต่ S.2.05 ให้สะพานยาวถึงขอบ จึงลดฝ้าด้านข้าง 0.11'
gb = lambda r: r[2] - r[0] < 1.5 and (r[0] < 0 or r[0] > 58 or r[1] > 23)          # ชายคาด้านข้าง (มีปลายสะพาน)
sS = {'axis': 'Y', 'at': -1.5, 'z': 4.13, 'dz': .268}; sN = {'axis': 'Y', 'at': 9.5, 'z': 8.48, 'dz': -.268}; low = lambda s: dict(s, z=R3(s['z'] - .11))
for id_, rs, sl, nm, nt in (('EV-S', [r for r in S_ if not gb(r)], sS, 'ชายคาหลังคาผืนใต้', n1), ('EV-SG', [r for r in S_ if gb(r)], low(sS), 'ชายคาด้านข้างหลังคาผืนใต้', n2), ('EV-N', [r for r in N_ if not gb(r)], sN, 'ชายคาหลังคาผืนเหนือ', n1), ('EV-NG', [r for r in N_ if gb(r)], low(sN), 'ชายคาด้านข้างหลังคาผืนเหนือ', n2)):
    q = sum((r[2] - r[0]) * (r[3] - r[1]) for r in rs) * kf
    add('CL-' + id_, 'ceiling', SP['C3'], 'A.2.03, A.4.01', FD, nt, rects=rs, z=sl['z'], slope=sl, qty=R3(q), unit='ตร.ม.', room=nm, look=LK['C3'], opacity=0.9,
        calc='(' + ' + '.join(f'{num(r[2] - r[0])} × {num(r[3] - r[1])}' for r in rs) + f') × ตัวคูณแนวเอียง {kf:.6f}'); CEQ['C3'] += R3(q)

# ---------------------------------------------------------------- อุปกรณ์หลังคา
def strip(id_, spec, segs, w, h, qty, calc, src, st=FD, note='', color='#e8e6df'):
    add(id_, 'other', spec, src, st, note, qty=R3(qty), unit='ม.', calc=calc, place=[{'shape': 'strip', 'segs': segs, 'w': w, 'h': h, 'color': color}])
FS = 'เชิงชายไม้สำเร็จรูป 2 in 1 ขนาด 8 นิ้ว'
strip('RE-FS', FS, [[[-1.5, -1.5, 4.22], [60.3, -1.5, 4.22]]], .02, .2, 61.8, 'ยาว 61.8', 'A.2.02, A.4.01')
strip('RE-FN', FS, [[[-1.5, 23.2, 4.899], [7.1, 23.2, 4.899]], [[7.1, 25.7, 4.229], [47.5, 25.7, 4.229]], [[47.5, 23.2, 4.899], [60.3, 23.2, 4.899]]], .02, .2, 61.8, 'ยาว 8.6 + 40.4 + 12.8', 'A.2.02, A.4.01')
c15 = 1 / math.cos(math.radians(15)); cp = 'ครอบข้าง METAL SHEET หนาไม่น้อยกว่า 0.40 มม. สีเดียวกับหลังคา'
strip('RE-CS', cp, [[[x, -1.5, 4.33], [x, 10.96, 7.669]] for x in (-1.5, 60.3)], .12, .06, 2 * 12.46 * c15, f'2 × 12.46 × ตัวคูณแนวเอียง {c15:.6f}', 'A.2.02', color='#8a8f94')
strip('RE-CN', cp, [[[x, 9.5, 8.68], [x, 23.2, 5.009]] for x in (-1.5, 60.3)] + [[[x, 23.2, 5.009], [x, 25.7, 4.339]] for x in (7.1, 47.5)], .12, .06, 2 * 16.2 * c15, f'2 × (13.7 + 2.5) × ตัวคูณแนวเอียง {c15:.6f}', 'A.2.02', color='#8a8f94')
# เชิงชายใต้ครอบข้าง ตามแนวลาด (รูปด้านข้าง A.3.02 ลูกศรชี้แถบใต้ครอบข้างตลอดแนวลาด · Earth ทัก 29 ธ.ค. 2569)
strip('RE-FT', FS, [[[-1.5, 9.48, 8.47], [60.3, 9.48, 8.47]]], .02, .2, 61.8, 'ยาว 61.8', 'A.4.01')      # ขอบหลังคาผืนบนแนว D–E: รูปตัดเขียนแผ่นปิดปลายใต้แฟลชชิ่ง ไม่มีป้ายชื่อ · BOQ สัญญา 243 ม. ลงตัวเมื่อรวมแนวนี้
strip('RE-FGS', FS, [[[x, -1.5, 4.11], [x, 11.06, 7.476]] for x in (-1.51, 60.31)], .02, .2, 2 * 12.56 * c15, f'2 × 12.56 × ตัวคูณแนวเอียง {c15:.6f}', 'A.3.02')
strip('RE-FGN', FS, [[[x, 9.5, 8.46], [x, 23.2, 4.789]] for x in (-1.51, 60.31)] + [[[x, 23.2, 4.789], [x, 25.7, 4.119]] for x in (7.09, 47.51)], .02, .2, 2 * 16.2 * c15, f'2 × (13.7 + 2.5) × ตัวคูณแนวเอียง {c15:.6f}', 'A.3.02')
fl = 'แฟลชชิ่ง METAL SHEET หนาไม่น้อยกว่า 0.40 มม. สีเดียวกับหลังคา'
for f in F:            # ครอบข้างพับลงปิดหัวเชิงชาย
    if f['id'] in ('RE-CS', 'RE-CN'):
        out = lambda x: x + (-.026 if x < 30 and x != 47.5 else .026)
        f['place'].append(dict(f['place'][0], w=.012, h=.14, segs=[[[R3(out(p[0])), p[1], R3(p[2] - .07)] for p in s] for s in f['place'][0]['segs']]))
strip('RE-F1', fl, [[[-1.5, 9.5, 8.62], [60.3, 9.5, 8.62]]], .02, .12, 61.8, 'ยาว 61.8', 'A.2.02, A.4.01', color='#8a8f94')
strip('RE-F2', fl, [[[-1.5, 10.94, 7.7], [60.3, 10.94, 7.7]]], .04, .12, 61.8, 'ยาว 61.8', 'A.2.02, A.4.01', color='#8a8f94')

# ---------------------------------------------------------------- ระแนง ผนังตกแต่ง ลูกกรง
LV = 'ระแนงอลูมิเนียมกล่องลายไม้ หนา 1.65 มม. '
for i, sz in enumerate(((2.3, 3.1), (6.2, 3.1), (3.4, 3.1), (4.0, 3.1), (.4, 3.1), (4.7, 3.6), (6.2, 3.6)), 1):
    id_ = f'SL-0{i}'; w = WL[id_]; a, b = w['path']; hz = i <= 5
    w['look'] = {'pattern': 'louver', 'spacing': 1.0 if hz else .15, 'bar': [.05, .05] if hz else [.1, .05]}
    pl = [{'shape': 'strip', 'segs': [[[*a, R3(w['bottom'] + .05 + .1 * k)], [*b, R3(w['bottom'] + .05 + .1 * k)]] for k in range(31)], 'w': .05, 'h': .05, 'color': '#a9794b'}] if hz else None
    add('LV-0' + str(i), 'other', LV + ('ซี่นอน 2"x2" @0.10 ม. กรอบ 4"x2"' if hz else 'ซี่ตั้ง 4"x2" @0.15 ม.'), 'A.8.01, A.8.02 แบบขยาย FC-0' + str(i), wall=id_, qty=R3(sz[0] * sz[1]), unit='ตร.ม.', calc=f'{sz[0]} × {sz[1]}', place=pl,
        note='**มาร์ก:** FC-07 เขียนจำนวนซี่ 42 และ 32 ไม่ตรงกัน' if i == 7 else None)
D6 = 'ผนังอลูมิเนียมคอมโพสิต หนา 4 มม. โครงเหล็กชุบสังกะสี 1"x1"x1.6 มม.'; GR = 'ลูกกรงเหล็กกล่อง 1/2"x1/2"x1.2 มม. @0.10 ม. ยึดเหล็กฉาก 40x40x3 มม. ทาสี'
TOPW = {'DC-12': [(.967, 1.651), (.966, 1.911), (.967, 2.17)], 'DC-142': [(.967, 1.651), (.966, 1.911), (.967, 2.17)], 'DC-14': [(.833, 2.87), (.834, 2.647), (.833, 2.424)], 'DC-144': [(.833, 2.87), (.834, 2.647), (.833, 2.424)]}
for o in m['openings']:
    if not o['wall'].startswith('DC-'): continue
    w = WL[o['wall']]; t = OT[o['type']]; L = math.dist(*w['path']); H = w['top'] - w['bottom']; k = w['id'][3:]
    if w['id'] in TOPW:
        tw = TOPW[w['id']]; e = f'({num(L)} × 3 + ' + ' + '.join(f'{a} × {b}' for a, b in tw) + f' − {t["w"]} × {t["h"]}) + ขอบใน 2 × ({t["w"]} + {t["h"]}) × 0.15 + ขอบนอก ({num(3 + tw[0][1])} + {num(3 + tw[2][1])} + {num(L)}) × 0.15'
        q = L * 3 + sum(a * b for a, b in tw) - t['w'] * t['h'] + 2 * (t['w'] + t['h']) * .15 + (6 + tw[0][1] + tw[2][1] + L) * .15
    else:
        e = f'({num(L)} × {num(H)} − {t["w"]} × {t["h"]}) + ขอบใน 2 × ({t["w"]} + {t["h"]}) × 0.15 + ขอบนอก (2 × {num(H)} + {num(L)}) × 0.15'; q = L * H - t['w'] * t['h'] + 2 * (t['w'] + t['h']) * .15 + (2 * H + L) * .15
    add('DP-' + k, 'other', D6, 'A.2.01 ป้าย 6, A.8.03–A.8.05', wall=w['id'], qty=R3(q), unit='ตร.ม.', calc=e, note='รวมแผ่นพับขอบในช่องและขอบนอก')
    a, b = w['path']; ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L; z0 = w['bottom'] + t['sill']; sg = []
    for j in range(int(t['w'] / .1)):
        u = o['at'] - t['w'] / 2 + .05 + .1 * j; p = [R3(a[0] + ux * u), R3(a[1] + uy * u)]; sg.append([[*p, R3(z0)], [*p, R3(z0 + t['h'])]])
    add('GR-' + k, 'other', GR, 'A.8.03–A.8.05', wall=w['id'], qty=R3(t['w'] * t['h']), unit='ตร.ม.', calc=f'{t["w"]} × {t["h"]}', place=[{'shape': 'strip', 'segs': sg, 'w': .013, 'h': .013, 'color': '#4f565d'}])

# ---------------------------------------------------------------- เคาน์เตอร์ กระจก ราว
CT = {'T01': (0, 18.7, 3.65, 19.1), 'T02': (5, 18.7, 8.6, 19.1), 'T05': (46, 18.7, 49.65, 19.1), 'T06': (50.95, 18.7, 54.6, 19.1), 'T07': (0, 9.1, 2.65, 9.5), 'T08': (6, 9.1, 8.6, 9.5), 'T09': (49.65, 9.1, 52.3, 9.5), 'T10': (56.2, 9.1, 58.8, 9.5)}
for r, c in CT.items():
    add('CT-' + r, 'counter', 'เคาน์เตอร์อ่างล้างหน้า คสล. กรุหินแกรนิต หนาไม่น้อยกว่า 1.8 ซม. ลึก 0.40 ม.', 'A.6.01–A.6.04', rects=[list(c)], z=1.5, qty=R3(c[2] - c[0]), unit='ม.', calc=f'ยาว {num(c[2] - c[0])}', room=SL['S-' + r]['use'], note='หลังเคาน์เตอร์สูง 0.60 จากพื้นห้องน้ำ · เหล็ก RB6/RB9 @0.15 รวมในราคาเคาน์เตอร์')
    N = r in ('T01', 'T02', 'T05', 'T06'); mw = 3.3 if N else 2.5
    add('MR-' + r, 'other', 'กระจกเงาใส หนา 5 มม. บนไม้อัด 10 มม.', 'A.6.01–A.6.05', room=SL['S-' + r]['use'], qty=R3(mw * 1.1), unit='ตร.ม.', calc=f'{mw} × 1.1', place=[{'shape': 'panel', 'xyz': [R3((c[0] + c[2]) / 2), 18.72 if N else 9.48, 2.1], 'w': mw, 'h': 1.1, 't': .015, 'rot': 90 if N else 270}])
for r, x, rot, fl_ in (('T03', 10.18, 180, .9), ('T04', 10.32, 0, 1.0)):
    add('MR-' + r, 'other', 'กระจกเงาใส หนา 5 มม. บนไม้อัด 10 มม.', 'A.6.02, A.6.05', room=SL['S-' + r]['use'], qty=.8, unit='ตร.ม.', calc='0.8 × 1', place=[{'shape': 'panel', 'xyz': [x, 19.7, R3(fl_ + 1.5)], 'w': .8, 'h': 1.0, 't': .015, 'rot': rot}])
BRS = 'เคาน์เตอร์แปรงฟัน คสล. กรุแกรนิตโต้ 30x30 ซม. พร้อมขอบหน้า 0.15 ม.'
for r, rc, q, e, segs in (('BR1', [[8.7, 23.6, 14.9, 24.1], [8.7, 21.8, 9.2, 23.6]], 8.0, 'ยาว 6.2 + 1.8', [[[9.2, 23.675, 1.2], [14.9, 23.675, 1.2]], [[9.125, 21.8, 1.2], [9.125, 23.6, 1.2]]]),
                          ('BR2', [[54.7, 21.1, 58.7, 21.6], [58.2, 17.6, 58.7, 21.1]], 7.5, 'ยาว 4 + 3.5', [[[54.7, 21.175, 1.2], [58.2, 21.175, 1.2]], [[58.275, 17.6, 1.2], [58.275, 21.1, 1.2]]])):
    add('CT-' + r, 'counter', BRS, 'A.6.06 แบบขยายพื้นที่แปรงฟัน', rects=rc, z=1.1, qty=q, unit='ม.', calc=e, room=SL['S-' + r]['use'], place=[{'shape': 'strip', 'segs': segs, 'w': .15, 'h': .2, 'color': '#cfcac0'}])
add('GB-T04-L', 'other', 'ราวจับผู้พิการ สเตนเลส รูปตัวแอล 40x60 ซม.', 'A.6.02, A.6.05', room=SL['S-T04']['use'], qty=1, unit='ชุด', note='**มาร์ก:** ชื่อ RAL.1 กับ RAL.2 ในตารางสุขภัณฑ์สลับกับในแบบขยาย', place=[{'shape': 'rail', 'segs': [[[10.55, 21.64, 1.7], [11.0, 21.64, 1.7], [11.0, 21.64, 2.3]]], 'dia_mm': 32}])
add('GB-T04-D', 'other', 'ราวจับผู้พิการ สเตนเลส แบบคู่ ยาว 60 ซม.', 'A.6.02, A.6.05', room=SL['S-T04']['use'], qty=3, unit='ชุด', place=[{'shape': 'rail', 'segs': [[[10.3, y, 1.7], [10.92, y, 1.7], [10.92, y, 1.5], [10.3, y, 1.5]] for y in (20.8, 20.14, 19.24)], 'dia_mm': 32}])
RS = 'ราวบันไดสเตนเลส 304 มือจับ 2"x1" ลูกตั้ง 1.5"x1.5" ลูกนอน 1"x1" 4 เส้น สูง 0.90 ม.'
def rail(id_, segs, L, src, st, note, np=6):   # segs = แนวราวบน [a, b]
    pl = []
    for a, b in segs:
        pl += [[a, b]] + [[[*a[:2], a[2] - .16 * k], [*b[:2], b[2] - .16 * k]] for k in range(1, 5)] + [[[*p[:2], p[2] - .9], p] for p in [[x + (y - x) * i / (np - 1) for x, y in zip(a, b)] for i in range(np)]]
    add(id_, 'railing', RS, src, st, note, qty=R3(L * len(segs)), unit='ม.', calc=f'{len(segs)} × {L}', place=[{'shape': 'strip', 'segs': [[[R3(v) for v in p] for p in s] for s in pl], 'w': .04, 'h': .04, 'color': '#c0c7cf'}])
rail('RL-ST02', [[[x, 3.65, 1.4], [x, 6.25, 1.9]] for x in (27.95, 30.85)], 2.6, 'A.2.01, A.7.01 DT-01', FD, '')
rail('RL-ST04', [[[60.05, y, 1.05], [58.75, y, 1.8]] for y in (9.65, 10.85)], 1.45, 'A.7.02 DT-02', FD, 'สองข้าง ข้างละ 5 ต้น ตรงกับ BOQ สัญญา (ชุดฝาครอบ 22 ชุด = 2 × (6 + 5))', 5)

# ---------------------------------------------------------------- ประตูหน้าต่าง สีเหล็ก
AL = 'วงกบอลูมิเนียม 0.05x0.10 หนา 1.5 มม. สีขาว'
DS = {'D1': f'ประตูบานเลื่อนคู่ {AL} กระจกนิรภัยเทมเปอร์ใส 6 มม.', 'D2': 'ประตูบานเลื่อนรางแขวน บานไม้อัดกรุลามิเนต', 'D3': 'ประตูบานเลื่อนรางแขวน บานไม้อัดกรุลามิเนต ห้องน้ำผู้พิการ', 'D4': f'ประตูบานเปิดเดี่ยว {AL} กระจกนิรภัยเทมเปอร์ขุ่น 6 มม.',
      **{f'W{i}': f'หน้าต่างบานเลื่อนพร้อมช่องแสงติดตาย {AL} กระจกนิรภัยเทมเปอร์ใส 6 มม.' for i in (1, 2, 3)}, **{f'W{i}': f'หน้าต่างบานกระทุ้ง {AL} กระจกนิรภัยเทมเปอร์ใส 6 มม.' for i in (4, 5, 6, 7, 8)}}
for k, v in DS.items(): OT[k]['desc'] = v; OT[k].setdefault('look', {})['color'] = '#f2f2ee'
OT['D4']['look'].update({'leaf': [.9, 2.0]})
m['steel_paint'] = {'spec': 'ทาสีกันสนิมอย่างน้อย 1 รอบ (เหล็กกล่องจุ่มสี) ทับด้วยสีจริง 2 รอบ'}

# ---------------------------------------------------------------- เขียนไฟล์
for f in F:
    if f.get('note') is None: f.pop('note', None)
ids = [f['id'] for f in F]; assert len(ids) == len(set(ids)), [i for i, c in collections.Counter(ids).items() if c > 1][:9]
m['finishes'] = F; m['qty_calc'] = QC; m['meta']['step'] = m['meta'].get('step')
if m['meta']['step'] is None: m['meta'].pop('step')
m.setdefault('history', []).append({'at': datetime.datetime.now().astimezone().isoformat(timespec='seconds'), 'by': 'claude (อ่านแบบ Step 4)', 'sections': ['finishes', 'walls', 'opening_types'], 'note': 'Step 4 วัสดุและผิว'})
json.dump(m, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump({'rows': ROWS, 'struct': [[*k, R3(v)] for k, v in SROW.items()], 'area': {k: R3(v) for k, v in AREA.items()}, 'floor': MK, 'ceil': CEQ}, open('/tmp/w/s4rows.json', 'w'), ensure_ascii=False)
print(len(F), 'งานผิว'); print({k: R3(v) for k, v in AREA.items()}); print(MK, dict(CEQ)); [print(k, R3(v)) for k, v in sorted(SROW.items())]

# ตารางตรวจ Step2 จากไฟล์โมเดลจริง: python3 mk_md2.py <model> <out.md>
import sys, json, math, os
from collections import defaultdict, Counter
m = json.load(open(sys.argv[1])); N = {n['id']: n for n in m['nodes']}; SC = {s['id']: s for s in m['sections']}
G = {a: [(g['name'], g['coord']) for g in m['grids'] if g['axis'] == a] for a in 'XY'}
def nm(a, v): n, c = min(G[a], key=lambda g: abs(g[1] - v)); return n if abs(v - c) < .2 else f'{n}{v - c:+.2f}'
def ln(x): a, b = N[x['i']], N[x['j']]; return math.dist((a['x'], a['y'], a['z']), (b['x'], b['y'], b['z']))
def loc(x):
    a, b = N[x['i']], N[x['j']]; f = lambda p, q, A: nm(A, p) if abs(p - q) < .02 else f'{nm(A, p)}–{nm(A, q)}'
    return f"GL {f(a['x'], b['x'], 'X')} / {f(a['y'], b['y'], 'Y')}"
T = defaultdict(list)
for x in m['members']: T[x['type']].append(x)
L = ['# ตารางตรวจ Step 2 โครงสร้าง — อาคารเรียนอนุบาล ท11 (แบบ REV090969)', '', '## สรุป', '', '| หมวด | จำนวน | รายละเอียด | แผ่น | สถานะ |', '|---|---|---|---|---|']
def row(k, n, d, s, st='ตามแบบ'): L.append(f'| {k} | {n} | {d} | {s} | {st} |')
row('ฐานราก F1', len(m['supports']), '0.70×0.70×0.60 ท้อง −1.00 เข็มตอก 0.26×0.26×8.00 1 ต้น/ฐาน 30 ตัน', 'S.2.01, S.3.01')
cs = {x['id'].rstrip('jklm') for x in T['column']}
row('ตอม่อ C1', sum(c[:2] == 'PD' for c in cs), '0.25×0.25 หลังฐาน −0.40 ถึงท้องคานพื้น', 'S.3.01'); row('เสา C1', sum(c[:2] == 'C-' for c in cs), '0.20×0.20 ถึง +4.40', 'S.3.01')
for k, z, s in (('G-', 'หลัง ±0.00', 'S.2.02'), ('W-', 'ที่พักคอย หลัง +0.40', 'S.2.03')):
    q = [x for x in T['tie_beam'] if x['id'].startswith(k)]; row(f'คาน GB1 {z}', f'{len(q)} ช่วง', f'0.20×0.40 รวม {sum(map(ln, q)):.2f} ม.', s)
bm = defaultdict(list)
for x in T['beam']: bm[(x['mark'].rstrip("'"), SC[x['section']]['b'], SC[x['section']]['h'])].append(x)
for (k, b, h), q in sorted(bm.items(), key=lambda v: (v[0][0][0] == 'R', len(v[0][0]), v[0][0])): row('คาน ' + k + (' รับทางลาด' if k == 'B7' and h < .5 else ''), f'{len(q)} ช่วง', f'{b:.2f}×{h:.2f} รวม {sum(map(ln, q)):.2f} ม.', 'S.2.04' if k[0] == 'R' else 'S.2.03', f"สมมติชื่อ {sum(x['status'] == 'assumed' for x in q)} ช่วง" if any(x['status'] == 'assumed' for x in q) else 'ตามแบบ')
K = {'precast': 'พื้นสำเร็จรูป PS 0.05 + ทับหน้า 0.05', 'cast': 'พื้นหล่อกับที่', 'ground': 'พื้นวางบนดิน'}
for k, n in Counter((s['kind'], s['t']) for s in m['slabs']).items(): row(K[k[0]], f'{n} ผืน', f'หนารวม {k[1]:.2f}', 'S.2.03, S.3.02')
for t, k, s in (('steel_column', 'ดั้ง CS กล่อง 75×75×2.3', 'S.2.04'), ('steel_beam', 'สะพาน กล่อง 125×75×2.3', 'S.2.05'), ('rafter', 'จันทัน กล่อง 100×50×2.3 @1.00', 'S.2.05'), ('purlin', 'แป กล่อง 50×50×2.3 @1.00', 'S.2.05')): row(k, f'{len(T[t])} ท่อน', f'รวม {sum(map(ln, T[t])):.2f} ม.', s)
row('เสาเอ็น / ทับหลัง / คานเอ็น', f"{len(T['stiffener'])} / {len(T['lintel'])}", f"รวม {sum(map(ln, T['stiffener'] + T['lintel'])):.2f} ม.", 'มาตรฐาน A-19 / A-20', 'มาตรฐาน Earth')
L += ['', '## ปริมาณโครงสร้างในไฟล์', '', '| รายการ | หน่วย | ปริมาณ |', '|---|---|---|']
q = m['quantities']
for x in (q.get('items') or q['rows']):
    if any(k in x['name'] for k in ('คอนกรีต', 'เข็ม', 'เหล็กรูปพรรณ', 'ทราย', 'ขุดดิน')): L.append(f"| {x['name'].split(' ', 1)[-1]} | {x['unit']} | {x['qty']:,.2f} |")
L += ['', '## พื้นทีละผืน', '', '| รหัส | การใช้งาน | ชนิด | หลังพื้น |', '|---|---|---|---|']
for s in m['slabs']: L.append(f"| {s['id']} | {s['use']} | {K[s['kind']]} หนา {s['t']:.2f} | {s['top']:+.2f} |")
L += ['', '## คานทีละช่วง', '', '| รหัส | ชื่อ | หน้าตัด | หลังคาน | แนวกริด | ยาว |', '|---|---|---|---|---|---|']
for x in T['tie_beam'] + T['beam']: L.append(f"| {x['id']} | {x['mark']} | {SC[x['section']]['b']:.2f}×{SC[x['section']]['h']:.2f} | {N[x['i']]['z']:+.2f} | {loc(x)} | {ln(x):.2f} |")
L += ['', open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'notes2.md')).read()]
open(sys.argv[2], 'w').write('\n'.join(L)); print('\n'.join(L[:48]))

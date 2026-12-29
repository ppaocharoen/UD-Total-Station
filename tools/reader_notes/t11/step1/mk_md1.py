# สร้างตารางตรวจ Step1 จากไฟล์โมเดลจริง: python3 mk_md1.py <model> <out.md>
import sys, json
from collections import Counter, defaultdict
m = json.load(open(sys.argv[1])); W = m['walls']; O = m['openings']; OT = m['opening_types']
GX = [(g['name'], g['coord']) for g in m['grids'] if g['axis'] == 'X']; GY = [(g['name'], g['coord']) for g in m['grids'] if g['axis'] == 'Y']
def near(G, v):
    n, c = min(G, key=lambda g: abs(g[1] - v)); 
    if abs(c - v) < .2: return n
    lo = [g for g in G if g[1] <= v]; hi = [g for g in G if g[1] > v]
    return f'{lo[-1][0]}–{hi[0][0]}' if lo and hi else n
def span(G, a, b):
    a, b = sorted((a, b)); s, e = near(G, a), near(G, b); s, e = s.split('–')[0], e.split('–')[-1]; return s if s == e else f'{s}–{e}'
def loc(p, q): return f'GL {span(GX, p[0], q[0])} / {span(GY, p[1], q[1])}'
L = ['# ตารางตรวจ Step 1 รูปทรงอาคาร — อาคารเรียนอนุบาล ท11 (แบบ REV090969)', '', '## สรุป', '',
     f"- กริด 1–14 และ A–I · เสา {sum(x['type'] == 'column' for x in m['members'])} ต้น · เสาเอ็น {sum(x['type'] == 'stiffener' for x in m['members'])} ต้น · พื้น {len(m['slabs'])} ผืน · ผนัง {len(W)} ท่อน · บันได 4 · ทางลาด 2 ชุด · หลังคา 2 ผืน",
     '- ประตูหน้าต่าง: ' + ' · '.join(f'{k} {v}' for k, v in sorted(Counter(o['type'] for o in O).items()) if k[0] in 'DW') + ' (นับจากแปลน ตรงกับตารางในแบบ)',
     '- ยังไม่มีใน Step นี้: ฐานราก คาน โครงหลังคาเหล็ก (Step 2) · เหล็กเสริม (Step 3) · ผิววัสดุ ฝ้า แผงกั้นห้องส้วม เคาน์เตอร์ รางแปรงฟัน ราวกันตก (Step 4) · งานระบบ (Step 5)',
     '- ปริมาณในไฟล์จึงครอบคลุมเฉพาะรูปทรง ยังใช้ทำราคาไม่ได้', '', '## ระดับ', '', '| ชื่อ | ระดับ | รายละเอียด |', '|---|---|---|']
L += [f"| {l['name']} | {l['z']:+.2f} | {l['desc']} |" for l in m['levels']]
L += ['', '## พื้น', '', '| รหัส | การใช้งาน | ระดับ | ผิว | แนวกริด |', '|---|---|---|---|---|']
for s in m['slabs']:
    xs, ys = [p[0] for p in s['polygon']], [p[1] for p in s['polygon']]; r = s.get('ramp')
    L.append(f"| {s['id']} | {s['use']} | {'%+.2f → %+.2f' % (r['low'], r['high']) if r else '%+.2f' % s['top']} | {s['mark']} | {loc((min(xs), min(ys)), (max(xs), max(ys)))} |")
L += ['', '## ผนัง (รวมท่อนแนวเดียวกัน)', '', '| รหัส | ชนิด | ป้าย ใน\\|นอก | แนวกริด | ระดับ | แผ่นที่อ่าน |', '|---|---|---|---|---|---|']
KN = {'aac': 'อิฐมวลเบา', 'brick_mon': 'อิฐมอญ', 'gypsum': 'ผนังเบายิปซัม', 'block': 'บล็อกช่องลม', 'other': 'อื่น ๆ'}
G = defaultdict(list)
import re
for w in W: G[re.sub(r'-\d+$', '', w['id']) if not w['id'].startswith(('SL', 'KW', 'DC', 'K-')) else w['id']].append(w)
for k, ws in G.items():
    P = [p for w in ws for p in w['path']]; z = f"{min(w['bottom'] for w in ws):+.2f} → {max(w['top'] for w in ws):+.2f}"
    L.append(f"| {k}{f' ({len(ws)} ท่อน)' if len(ws) > 1 else ''} | {KN[ws[0]['kind']]} | {ws[0].get('mark', '').replace('|', chr(92) + '|')} | {loc((min(p[0] for p in P), min(p[1] for p in P)), (max(p[0] for p in P), max(p[1] for p in P)))} | {z} | {ws[0]['src']} |")
L += ['', '## ประตูหน้าต่างทีละชุด', '', '| รหัส | ขนาด | ผนัง | แนวกริด | ขอบล่าง–บน |', '|---|---|---|---|---|']
WI = {w['id']: w for w in W}
for o in O:
    if o['type'][0] == 'G': continue
    w = WI[o['wall']]; (x0, y0), (x1, y1) = w['path']; t = OT[o['type']]; H = y0 == y1; c = (x0 + o['at'], y0) if H else (x0, y0 + o['at']); z = w['bottom'] + t.get('sill', 0)
    L.append(f"| {o['id']} | {t['w']:.2f}×{t['h']:.2f} | {w['id']} | {loc(c, c)} | {z:+.2f} – {z + t['h']:+.2f} |")
L += ['', open(__file__.replace('mk_md1.py', 'notes1.md')).read()]
open(sys.argv[2], 'w').write('\n'.join(L)); print(len(L))

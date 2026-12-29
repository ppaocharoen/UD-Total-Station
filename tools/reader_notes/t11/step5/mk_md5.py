"""python3 mk_md5.py <s5q.bm.json> <out.md>"""
import json, sys, os, collections
m = json.load(open(sys.argv[1], encoding='utf-8')); o = []; P = o.append; H = os.path.dirname(os.path.abspath(__file__)); pl, el = m['mep']['plumbing'], m['mep']['electrical']
GX = dict(zip(range(1, 15), (0, 5.0, 8.6, 12.8, 15.0, 21.4, 27.8, 31.0, 37.4, 43.8, 46.0, 49.65, 55.2, 58.8))); GY = dict(zip('ABCDEFGHI', (0, 3.7, 6.5, 8.7, 11.0, 15.2, 17.5, 21.7, 24.2)))
def gl(p):
    def f(G, v):
        a = [k for k, q in G.items() if q <= v + .2]; b = [k for k, q in G.items() if q >= v - .2]
        lo, hi = (a[-1] if a else 'นอก'), (b[0] if b else 'นอก'); return f'{lo}' if lo == hi else f'{lo}–{hi}'
    return f'GL {f(GX, p[0])} / {f(GY, p[1])}'
P('# ตารางตรวจ Step 5 งานระบบ อาคารเรียนอนุบาล ท11\n'); P(open(os.path.join(H, 'notes5.md'), encoding='utf-8').read())
P('\n## จำนวนจากโมเดล\n\n| ชนิด | รายการ | จำนวน |\n|---|---|---:|')
for t, n in collections.Counter(f['type'] for f in pl['fixtures']).items(): P(f"| สุขภัณฑ์ | {pl['fixture_types'][t]['desc']} | {n} |")
for t, n in collections.Counter(p['type'] for p in el['points']).items(): P(f"| ไฟฟ้า | {el['point_types'][t]['desc']} | {n} |")
P('\n## ปริมาณจากระบบ (งานระบบ)\n\n| รายการ | ปริมาณ | หน่วย |\n|---|---:|---|')
for r in m['quantities']['items']:
    if r['group_code'] in ('1.3', '1.4') or r['group_code'].startswith(('1.3', '1.4')): P(f"| {r['name']} | {r['qty']:,.2f} | {r['unit']} |")
P('\n## วงจร\n\n| วงจร | ตู้ | ใช้กับ | เบรกเกอร์ | สาย ตร.มม. | จำนวนจุด |\n|---|---|---|---|---:|---:|'); n = collections.Counter(p['circuit'] for p in el['points'])
for c in el['circuits']: P(f"| {c['id']} | {c['panel']} | {c['desc']} | {c['breaker']} | {c['wire_size']} | {n[c['id']]} |")
P('\n## สวิตช์คุมอะไร\n\n| สวิตช์ | ห้อง | ตำแหน่ง | วงจร | คุม |\n|---|---|---|---|---|')
for p in el['points']:
    if p.get('controls'): P(f"| {p['id']} | {p['room']} | {gl(p['xyz'])} | {p['circuit']} | {', '.join(p['controls'])} |")
P('\n## เต้ารับ ไฟฉุกเฉิน แจ้งเหตุ\n\n| รหัส | ห้อง | ตำแหน่ง | ระดับ | วงจร | สถานะ |\n|---|---|---|---:|---|---|')
for p in el['points']:
    if p['type'] in ('R', 'RWP', 'EM', 'MS', 'BL', 'SD'): P(f"| {p['id']} | {p['room']} | {gl(p['xyz'])} | +{p['xyz'][2]:.2f} | {p['circuit']} | {p['status']} |")
P('\n## สุขภัณฑ์ทีละจุด\n\n| รหัส | ชนิด | ห้อง | ตำแหน่ง | ระดับ | หันหน้า |\n|---|---|---|---|---:|---:|')
for f in pl['fixtures']: P(f"| {f['id']} | {f['type']} | {f['room']} | {gl(f['xyz'])} | +{f['xyz'][2]:.2f} | {f.get('rot', '-')} |")
P('\n## ถัง บ่อ ปั๊ม\n\n| รหัส | ขนาด | ตำแหน่ง | สถานะ | หมายเหตุ |\n|---|---|---|---|---|')
for e in pl['equipment']: P(f"| {e['id']} | {e.get('size', '-')} | {gl(e['xyz'])} | {e['status']} | {e.get('note', '')} |")
open(sys.argv[2], 'w', encoding='utf-8').write('\n'.join(o))

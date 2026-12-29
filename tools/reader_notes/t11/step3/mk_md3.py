# ตารางตรวจ Step3: python3 mk_md3.py <model> <out.md>
import sys, json, os
m = json.load(open(sys.argv[1])); D = m['design']; q = m['quantities']; q = q.get('items') or q['rows']
def st(r):
    p = []
    for k, n in (('top', 'บน'), ('extra_top', 'เสริมบนปลายช่วง'), ('bot', 'ล่าง'), ('extra_bot', 'เสริมล่างกลางช่วง'), ('side', 'ข้าง'), ('main', 'ยืน')):
        if r.get(k): p.append(f'{n} {r[k][0]}-DB{r[k][1]}')
    if r.get('stirrup'): p.append(('ปลอกคู่ ' if r.get('double_stirrup') else 'ปลอก ') + f"RB{r['stirrup'][0]}@{r['stirrup'][1]:g}")
    return ' · '.join(p)
L = ['# ตารางตรวจ Step 3 เหล็กเสริม — อาคารเรียนอนุบาล ท11 (แบบ REV090969)', '', '## ปริมาณเหล็ก', '', '| รายการ | หน่วย | ตามแบบ | เฉลี่ยต่อคอนกรีต |', '|---|---|---|---|']
cv = sum(x['qty'] for x in q if x['name'].startswith('คอนกรีตโครงสร้าง'))
rb = [x for x in q if x['key'].startswith('rebar_')]
for x in rb: L.append(f"| {x['name']} | กก. | {x['qty']:,.0f} | {x['qty'] / cv:.1f} กก./ลบ.ม. |")
L.append(f"| **รวม** | กก. | **{sum(x['qty'] for x in rb):,.0f}** | {sum(x['qty'] for x in rb) / cv:.1f} กก./ลบ.ม. |")
L += ['', '## เสาและคาน', '', '| ชื่อ | จำนวนช่วง | เหล็ก | แผ่น |', '|---|---|---|---|']; G = {}
for x in m['members']:
    if x['id'] in D['members']: d = D['members'][x['id']]; G.setdefault((x['mark'].rstrip("'"), st(d['rebar']), d['src']), []).append(x['id'])
for (k, r, s), v in sorted(G.items(), key=lambda t: t[0][0]): L.append(f'| {k} | {len(v)} | {r} | {s} |')
L += ['', '## ฐานราก พื้น บันได เพลท', '', '| ชิ้น | เหล็ก |', '|---|---|', '| F1 (119 ฐาน) | บน 7-DB16 สองทาง ปลายงอลง · ล่าง 7-DB12 สองทาง · DB12 รัดรอบ · เดือยหัวเข็ม 4-DB16 ยาว 0.25 |']
for s in m['slabs']: d = D['slabs'].get(s['id']); L.append(f"| {s['id']} {s['use']} | {d['src'].split(': ', 1)[-1] + (' · ' + d['note'] if d.get('note') else '') if d else '—'} |")
for k, d in D['stairs'].items(): L.append(f"| {k} | {d['src'].split(': ', 1)[-1]} · {d['note']} |")
L += [f"| เพลทโคนดั้ง ({len(D['plates'])} จุด) | 200×200×9 มม. + สลัก 4-Ø12 ยาว 0.30 |", '', open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'notes3.md')).read()]
open(sys.argv[2], 'w').write('\n'.join(L)); print('\n'.join(L[:45]))

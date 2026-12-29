"""python3 mk_md4.py <s4q.bm.json> <out.md>"""
import json, sys, os, collections
m = json.load(open(sys.argv[1])); R = json.load(open('/tmp/w/s4rows.json')); o = []
P = lambda *a: o.append(' '.join(map(str, a)))
P('# ตารางตรวจ Step 4 วัสดุและผิว อาคารเรียนอนุบาล ท11\n')
P(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'notes4.md'), encoding='utf-8').read())
P('\n## ปริมาณจากระบบ (หมวดสถาปัตยกรรม)\n\n| รายการ | ปริมาณ | หน่วย |\n|---|---:|---|')
for r in m['quantities']['items']:
    if r['group_code'].startswith('1.2'): P(f"| {r['name']} | {r['qty']:,.2f} | {r['unit']} |")
P('\n## พื้น ฝ้า และอุปกรณ์\n\n| รหัส | รายการ | ตำแหน่ง | ระดับ | ปริมาณ | แผ่น | สถานะ |\n|---|---|---|---:|---:|---|---|')
for f in m['finishes']:
    if f['kind'] in ('floor', 'ceiling', 'counter', 'railing', 'other'): P(f"| {f['id']} | {f['spec']} | {f.get('room') or f.get('wall') or '-'} | {f.get('z', '-')} | {f.get('qty')} {f.get('unit', '')} | {f['src']} | {f['status']} |")
P('\n## ผิวผนังทีละด้าน\n\n| ผนัง | ป้าย | ด้าน | ห้องที่หันไป | ผิว | ที่มา | ตร.ม. |\n|---|---|---|---|---|---|---:|')
SD = dict(S='ใต้', N='เหนือ', W='ตะวันตก', E='ตะวันออก')
for a, b, c, d, e, f, g in R['rows']: P(f"| {a} | {b.replace('|', '¦')} | {SD[c]} | {d} | {e} | {f} | {g} |")
P('\n## ผิวโครงสร้างที่โผล่ (รวม)\n\n| ชนิด | ด้าน | ผิว | ตร.ม. |\n|---|---|---|---:|')
for a, b, c, v in R['struct']: P(f'| {a} | {b} | {c} | {v} |')
open(sys.argv[2], 'w', encoding='utf-8').write('\n'.join(o))

"""สร้างชุดทดสอบ tools/roof_cases.json — ป้อนค่าลงชีตหลังคาของ RC_Design (สำเนา) แล้วให้ LibreOffice คำนวณ
ชีต: Purlin · Rafter · Hip rafter · Valley rafter · Ridge · Pole-pate (เขียนเฉพาะเซลล์ป้อนข้อมูลในสำเนา)
หน้าตัดเลือกจากตาราง C-Lip ของชีต (AD27/AD35) และอ่านคุณสมบัติที่ชีตดึงมา (AE28…) — ทดสอบสูตร ไม่ใช่ตาราง
ใช้: python3 tools/gen_roof_cases.py "<RC_Design_WSD_Fixed_iterative_calc_UDfix.xlsm>"   (ต้องมี LibreOffice + python3-uno)
"""
import sys, json, os, random
sys.path.insert(0, os.path.dirname(__file__))
from gen_neo_steel_cases import LO

N = 30          # กรณีต่อชีต
random.seed(20261129)


def secs(lo, sh, col='AO', r0=342, r1=386):
    out = []
    for r in range(r0, r1 + 1):
        v = lo.get(f'{sh}!{col}{r}')
        if isinstance(v, str) and 'x' in v: out.append(v)
    return out


def run(lo, sh, inp, outs):
    lo.put({f'{sh}!{k}': v for k, v in inp.items()})
    return {k: lo.get(f'{sh}!{k}') for k in outs}


def main(path):
    lo = LO(path, port=2013)
    res = {'source': 'RC_Design_WSD_Fixed_iterative_calc_UDfix.xlsm — LibreOffice คำนวณจากสำเนา', 'purlin': [], 'rafter': [], 'hip': [], 'valley': [], 'ridge': [], 'pole': []}
    try:
        S = secs(lo, 'Purlin')
        pick = lambda: random.choice([s for s in S if not s.startswith('60x')] or S)
        for k in range(N):
            sag = k % 4 != 3
            i = {'G21': random.choice(['Fe-24', 'Fe-30']), 'G22': 2100000, 'S21': random.choice([5, 7, 10, 25]), 'S22': random.choice([2.88, 4.06, 4.5]),
                 'S23': random.choice([30, 50]), 'S24': random.choice([0, 30, 50, 80]), 'S25': random.choice([0, 10, 15]),
                 'AE21': round(random.uniform(0.5, 3), 2), 'AE22': round(random.uniform(4, 14), 2), 'AE23': random.choice([0.6, 0.8, 1, 1.2]),
                 'AE24': round(random.uniform(1, 6), 2), 'G25': 'Yes' if sag else 'No', 'AE37': random.randint(1, 4),
                 'AD27': pick(), 'AV2': random.randint(1, 8), 'G39': 2400}
            o = run(lo, 'Purlin', i, ['G28', 'G29', 'S27', 'S28', 'S29', 'G30', 'S30', 'G31', 'S31', 'G32', 'AS17', 'AE38', 'AE39',
                                      'AE28', 'AE29', 'AE30', 'AE31', 'AE35'])
            res['purlin'].append({'in': i, 'out': o})
        S = secs(lo, 'Rafter')
        for k in range(N):
            i = {'G21': random.choice(['Fe-24', 'Fe-30']), 'G22': 2100000, 'S21': random.choice([5, 7, 10, 25]), 'S22': random.choice([2.88, 4.06]),
                 'S23': random.choice([30, 50]), 'S24': random.choice([0, 30, 50]), 'S25': random.choice([0, 15]), 'S26': random.choice([4.06, 5.5, 8.12]),
                 'AE21': round(random.uniform(0.6, 3), 2), 'AE22': round(random.uniform(0.3, 1.5), 2), 'AE23': round(random.uniform(2, 6), 2),
                 'AE24': random.choice([0.8, 1, 1.2, 1.5]), 'AE25': random.choice([0.8, 1, 1.2]), 'AD35': pick()}
            o = run(lo, 'Rafter', i, ['G36', 'G37', 'S35', 'S36', 'S37', 'G38', 'S38', 'G39', 'AT48', 'AT49', 'G44', 'S44', 'AE44', 'AE36', 'AE38', 'AE39'])
            res['rafter'].append({'in': i, 'out': o})
        for sh, key in [('Hip rafter', 'hip'), ('Valley rafter', 'valley')]:
            for k in range(N // 2):
                i = {'G21': random.choice(['Fe-24', 'Fe-30']), 'G22': 2100000, 'S21': random.choice([4.06, 8.12]), 'S22': round(random.uniform(80, 400), 1),
                     'AE21': round(random.uniform(0.6, 3), 2), 'AE23': round(random.uniform(0.3, 1.6), 2), 'AE24': round(random.uniform(2, 6), 2),
                     'G38': random.choice([1, 2]), 'AD35': pick()}
                o = run(lo, sh, i, ['G36', 'S35', 'S36', 'G37', 'S37', 'AT48', 'AT49', 'G44', 'S44', 'AE36', 'AE38'])
                res[key].append({'in': i, 'out': o})
        for sh, key in [('Ridge', 'ridge'), ('Pole-pate', 'pole')]:
            for k in range(N // 2):
                i = {'G21': random.choice(['Fe-24', 'Fe-30']), 'G22': 2100000, 'S21': random.choice([4.78, 9.56, 17.21]), 'S22': round(random.uniform(60, 400), 1),
                     'AE22': round(random.uniform(1.5, 6), 2), 'G35': random.choice([1, 2]), 'AD35': pick()}
                o = run(lo, sh, i, ['G36', 'S35', 'S36', 'G37', 'S37', 'G39', 'AE36'])
                res[key].append({'in': i, 'out': o})
    finally:
        lo.close()
    dst = os.path.join(os.path.dirname(__file__), 'roof_cases.json')
    json.dump(res, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print('เขียน', dst, {k: len(v) for k, v in res.items() if isinstance(v, list)})


if __name__ == '__main__':
    main(sys.argv[1])

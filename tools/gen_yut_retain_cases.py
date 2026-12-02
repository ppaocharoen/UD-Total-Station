"""สร้างชุดทดสอบ tools/yut_retain_cases.json — ป้อนค่าลงชีตกำแพงกันดินของ RC.-STEEL-Design-by-yut-9975-V6.xls (สำเนา) แล้วให้ LibreOffice คำนวณ
ชีต: ' กำแพงกันดินคสล.ฐานแผ่ ' (ชิดเขต รูป L ไม่มีปลายเท้า) · ' กำแพงกันดินคสล.ฐานเสาเข็ม ' (บนเสาเข็ม 2 แถว)
ใช้: python3 tools/gen_yut_retain_cases.py "<RC.-STEEL-Design-by-yut-9975-V6.xls>"   (ต้องมี LibreOffice + python3-uno)
"""
import sys, json, os, random
sys.path.insert(0, os.path.dirname(__file__))
from gen_neo_steel_cases import LO

N = 40
random.seed(20261202)
SL, SP = ' กำแพงกันดินคสล.ฐานแผ่ ', ' กำแพงกันดินคสล.ฐานเสาเข็ม '
OUT_L = ['B38', 'D38', 'F38', 'B39', 'K38', 'K39', 'E40', 'E41', 'D46', 'D47', 'D48', 'D49', 'D50', 'G47', 'G48', 'G49', 'K51', 'D51', 'C52', 'G52', 'K52', 'C53', 'G53', 'D54', 'K55', 'D56',
         'J64', 'J65', 'J66', 'J68', 'J71', 'J72', 'J74', 'J76', 'J77', 'K78', 'J79', 'J80', 'J81', 'K82', 'J83', 'K84', 'D91', 'H91', 'B93', 'D94', 'I94', 'E95', 'B97', 'D98', 'E99', 'D101', 'E102']
OUT_P = ['C66', 'C67', 'C68', 'C69', 'C70', 'C71', 'I71', 'C73', 'G73', 'C74', 'G74', 'C75', 'D76', 'F78', 'D79', 'D90', 'D91', 'D92', 'D93', 'D94', 'D95', 'D96', 'I90', 'I91', 'I92', 'I93', 'I99',
         'I104', 'I106', 'I107', 'D112', 'G112', 'I115', 'D60', 'D61', 'D117', 'I117', 'E118', 'D120', 'E121', 'D123', 'E124', 'D126', 'D135', 'I135', 'D136', 'G136', 'D137', 'I137', 'E138', 'D142', 'E143', 'D147', 'E148',
         'H119', 'H122', 'H125', 'H128', 'H139', 'H144', 'H149', 'I51', 'B52', 'D52', 'B53', 'B54']


def main(path):
    lo = LO(path, port=2017)
    res = {'source': 'RC.-STEEL-Design-by-yut-9975-V6.xls — LibreOffice คำนวณจากสำเนา', 'L': [], 'P': []}
    try:
        for k in range(N):
            h2 = round(random.uniform(1.0, 4.5), 2); tf = random.choice([0.25, 0.3, 0.4, 0.5]); t1 = random.choice([0.15, 0.2, 0.25])
            tw = round(t1 + random.choice([0, 0.05, 0.1, 0.2, 0.3]), 2); Cc = round(random.uniform(0.5, 2.5), 2)
            wat = '-' if k % 3 else round(random.uniform(0, h2 * 0.8), 2)
            i = {'E7': t1, 'G8': random.choice([0, 0, 200, 500]), 'K13': h2, 'C17': random.choice([0, 0, 0.3, 0.6]), 'K18': tf, 'D23': tw, 'F23': Cc,
                 'E33': random.choice([180, 210, 240]), 'E35': random.choice([2400, 3000, 4000]), 'K33': random.choice([1600, 1800, 1900]),
                 'K34': random.choice([25, 28, 30, 33]), 'K36': random.choice([0.4, 0.5, 0.55]), 'K37': random.choice([5000, 8000, 12000]), 'K40': wat,
                 'I78': random.choice([12, 16]), 'I82': random.choice([12, 16]), 'I84': random.choice([12, 16]), 'C95': random.choice([12, 16]), 'C99': random.choice([12, 16]), 'C102': random.choice([12, 16])}
            lo.put({f'{SL}!{a}': v for a, v in i.items()})
            res['L'].append({'in': i, 'out': {a: lo.get(f'{SL}!{a}') for a in OUT_L}})
        for k in range(N):
            h = round(random.uniform(1.0, 4.5), 2); tf = random.choice([0.3, 0.4, 0.5]); t1 = random.choice([0.15, 0.2])
            tw = round(t1 + random.choice([0, 0.1, 0.2, 0.35]), 2); Bf = round(tw + random.uniform(0.6, 2.0), 2); edge = random.choice([0.25, 0.3, 0.35])
            s2 = round(Bf - 2 * edge, 2); at = random.choice([0.8, 1.0, 1.5]); rows = 2
            i = {'D55': t1, 'D56': tw, 'D57': tf, 'D58': Bf, 'D59': random.choice([0, 0, 0.4]), 'I54': h, 'I47': random.choice([1600, 1800]), 'I48': random.choice([25, 30, 33]),
                 'I50': random.choice([0.4, 0.5]), 'I53': 0 if k % 3 else round(random.uniform(0.2, h * 0.7), 2), 'I58': random.choice([8000, 15000, 25000]), 'I59': random.choice([0, 300, 500]),
                 'I60': random.choice([0, 0, 1.5, 2.0]), 'I102': edge, 'D103': s2, 'D104': at, 'I103': rows, 'I105': round(rows / at, 4), 'D111': random.choice([4, 6]), 'G111': random.choice([12, 16]),
                 'D47': random.choice([180, 210, 240]), 'D49': random.choice([2400, 3000, 4000]),
                 'C118': random.choice([12, 16, 20]), 'C121': random.choice([12, 16]), 'C124': random.choice([12, 16]), 'C127': random.choice([12, 16]), 'C138': random.choice([12, 16, 20]), 'C143': random.choice([12, 16]), 'C148': random.choice([12, 16]),
                 'E119': random.choice([0.1, 0.15, 0.2]), 'E122': random.choice([0.2, 0.25]), 'E125': random.choice([0.2, 0.25]), 'E128': random.choice([0.2, 0.25]), 'E139': random.choice([0.15, 0.2, 0.25]), 'E144': 0.25, 'E149': 0.25}
            lo.put({f'{SP}!{a}': v for a, v in i.items()})
            res['P'].append({'in': i, 'out': {a: lo.get(f'{SP}!{a}') for a in OUT_P}})
    finally:
        lo.close()
    dst = os.path.join(os.path.dirname(__file__), 'yut_retain_cases.json')
    json.dump(res, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print('เขียน', dst, {k: len(v) for k, v in res.items() if isinstance(v, list)})


if __name__ == '__main__':
    main(sys.argv[1])

#!/usr/bin/env python3
"""หน้าตาอาคาร ท11 ในหน้า 3D (drawing.scene · ไม่เข้าปริมาณ): python3 scene_t11.py <เข้า> <ออก>
สีผนัง หลังคา คอมโพสิต: แบบเขียน "ระบุภายหลัง" จึงเป็นสีเสนอ · เครื่องเรือนตามแปลน A.2.01 · ต้นไม้และลานหน้าอาคารเป็นของประกอบภาพ"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import skin_t11
# แถวที่นอนเด็ก (y หมอน, ทิศปลายเท้า, ปีก): x ของหมอน
MAT = {(1.8, -1, 'E'): [47.4, 48.3, 49.2, 50.2, 51.1, 52.01, 52.9, 53.81, 54.71, 55.76, 56.66, 57.56], (1.8, -1, 'W'): [0.85, 1.75, 2.65, 3.55, 4.45, 5.39, 6.29, 7.19, 8.09, 9.05, 9.95, 10.85], (2.5, 1, 'E'): [47.39, 48.29, 49.2, 50.2, 51.1, 52.01, 52.9, 53.81, 54.71, 55.76, 56.66, 57.56], (2.5, 1, 'W'): [0.85, 1.75, 2.65, 3.55, 4.45, 5.39, 6.29, 7.19, 8.09, 9.05, 9.96, 10.86], (6.1, -1, 'E'): [53.07, 53.97, 54.87, 55.76, 56.66, 57.56], (6.1, -1, 'W'): [0.95, 1.85, 2.75, 3.65, 4.55, 5.45], (10.5, -1, 'C'): [16.44, 17.34, 18.24, 19.15, 20.05, 20.95, 21.85, 22.74, 23.64, 24.54, 25.44, 26.34], (10.5, -1, 'D'): [32.45, 33.35, 34.25, 35.15, 36.06, 36.96, 37.91, 38.81, 39.71, 40.61, 41.51, 42.41], (11.2, 1, 'C'): [16.44, 17.34, 18.24, 19.15, 20.05, 20.95, 21.85, 22.74, 23.64, 24.54, 25.46, 26.36], (11.2, 1, 'D'): [32.44, 33.34, 34.25, 35.15, 36.06, 36.96, 37.91, 38.81, 39.71, 40.61, 41.51, 42.41], (11.3, 1, 'E'): [53.26, 54.16, 55.06, 55.96, 56.85, 57.75], (11.3, 1, 'W'): [1.04, 1.94, 2.85, 3.74, 4.65, 5.55], (14.8, -1, 'C'): [16.05, 16.94, 17.84, 18.74, 19.64, 20.54], (14.8, -1, 'D'): [38.25, 39.15, 40.05, 40.95, 41.86, 42.76], (14.9, -1, 'E'): [47.39, 48.29, 49.2, 50.18, 51.08, 51.98, 52.88, 53.78, 54.67, 55.65, 56.55, 57.45], (14.9, -1, 'W'): [0.86, 1.76, 2.65, 3.56, 4.46, 5.41, 6.31, 7.21, 8.11, 9.14, 10.06, 10.96], (15.6, 1, 'E'): [47.4, 48.3, 49.2, 50.18, 51.08, 51.98, 52.88, 53.78, 54.67, 55.65, 56.55, 57.45], (15.6, 1, 'W'): [0.86, 1.76, 2.65, 3.56, 4.46, 5.41, 6.31, 7.21, 8.11, 9.14, 10.04, 10.94], (18.0, 1, 'C'): [16.05, 16.94, 17.84, 18.74, 19.64, 20.54], (18.0, 1, 'D'): [38.25, 39.15, 40.05, 40.95, 41.86, 42.76], (21.6, -1, 'C'): [16.05, 16.94, 17.84, 18.74, 19.64, 20.54, 21.44, 22.34, 23.24, 24.14, 25.06, 25.96], (21.6, -1, 'D'): [32.84, 33.74, 34.66, 35.56, 36.46, 37.36, 38.25, 39.15, 40.05, 40.95, 41.86, 42.76], (22.3, 1, 'C'): [16.05, 16.94, 17.84, 18.74, 19.64, 20.54, 21.44, 22.34, 23.24, 24.14, 25.04, 25.94], (22.3, 1, 'D'): [32.86, 33.76, 34.66, 35.56, 36.46, 37.36, 38.25, 39.15, 40.05, 40.95, 41.86, 42.76]}
FL = 1.0
PAL = dict(sun='#E3B04B', coral='#D9775F', teal='#4F9A94', sky='#6FA3C7')
def add(m):
    M = dict(body=dict(color='#EFE6D3', rough=.9), inner=dict(color='#F1E9D9', rough=.92), plinth=dict(color='#9B948A', rough=.9), roof=dict(color='#8C4A3A', rough=.45, metal=.25), cap=dict(color='#7A3F31', rough=.45, metal=.25),
             fascia=dict(color='#F3EEE2', rough=.6), steel=dict(color='#5A5651', rough=.6, metal=.3), soffit=dict(color='#A97C50', color2='#B98A5C', joint='#6E4E30', tile=[3.0, .1], shift=.5, gap=.012, rough=.7), slat=dict(color='#9A6A3F', rough=.6),
             ceil=dict(color='#FBFAF6', rough=.95), epoxy=dict(color='#D9C9A6', rough=.35), epoxyW=dict(color='#B9C4BD', rough=.4), wet=dict(color='#B7BDBE', color2='#C3C8C8', joint='#8E9494', tile=[.3, .3], gap=.004, rough=.6),
             step=dict(color='#C9BFAE', color2='#D2C9B9', joint='#9A9182', tile=[.3, .3], gap=.004, rough=.7), ramp=dict(color='#B9B5AC', rough=.95), wtile=dict(color='#E9EEF0', color2='#F1F4F5', joint='#C3CACC', tile=[.6, .3], gap=.004, rough=.25),
             grille=dict(color='#4A4B4C', rough=.5, metal=.4), rail=dict(color='#C9CDD0', rough=.25, metal=.8), board=dict(color='#F0E3C8', rough=.6), stone=dict(color='#6C6A67', rough=.35), mirror=dict(color='#B7C7CC', rough=.05, metal=.6),
             pave=dict(color='#C4BAA8', color2='#CFC6B6', joint='#978E7E', tile=[.6, .6], shift=.5, gap=.008, rough=.95), ground=dict(color='#6C7F42', rough=1, id=1), tank=dict(color='#3F6E8C', rough=.5),
             mat_a=dict(soft=True, color='#7FB4C9'), mat_b=dict(soft=True, color='#E8A79A'), mat_c=dict(soft=True, color='#F0CF82'), mat_d=dict(soft=True, color='#9CC7A3'), pillow=dict(soft=True, color='#FAF7F0'),
             wood=dict(soft=True, color='#C99E6B', rough=.55), shelf=dict(soft=True, color='#E2CBA3', rough=.6), chair=dict(soft=True, color='#5F8FA8', rough=.6), fanw=dict(soft=True, color='#EDEDE8', rough=.5), leg=dict(soft=True, color='#6B6B6B', metal=.4, rough=.4))
    M.update(fe_red=dict(color='#B3261E', rough=.35), fe_tank=dict(color='#D32F2F', rough=.3), fe_lab=dict(color='#F5F5F0', rough=.6), fe_blk=dict(color='#262626', rough=.6), soil=dict(color='#8A7358', rough=1))
    for k, c in PAL.items(): M['dc_' + k] = dict(color=c, rough=.4)
    ids = {}; order = list(PAL)
    face = {'A1': 0, 'A2': 1, 'A3': 2, 'A4': 3, 'I1': 2, 'I2': 3, 'I3': 0, 'I4': 1, '11': 0, '12': 1, '13': 2, '14': 3, '141': 3, '142': 2, '143': 1, '144': 0}
    dc = lambda s: 'dc_' + order[face[s.split('T')[0]]]
    ext = lambda f: sum(bool(q.get('ext')) for q in f.get('faces') or [{}]) * 2 >= len(f.get('faces') or [{}])
    for w in m['walls']:
        i = w['id']
        if i.startswith('DC-'): ids[i] = dc(i[3:])
        elif i.startswith('SL-'): ids[i] = 'slat'
        elif i.startswith('PN-'): ids[i] = 'board'
        elif i.startswith('K-RP'): ids[i] = 'plinth'
        elif i == 'CL-E': ids[i] = 'body'
    for f in m['finishes']:
        i, k, s = f['id'], f['kind'], f.get('spec', '')
        if i.startswith('DP-'): ids[i] = dc(i[3:])
        elif i.startswith('GR-'): ids[i] = 'grille'
        elif i.startswith('LV-'): ids[i] = 'slat'
        elif i.startswith('PNF-'): ids[i] = 'board'
        elif i.startswith('RE-F') and i[3:] in ('FS', 'FN') or i.startswith('RE-FG'): ids[i] = 'fascia'
        elif i.startswith('RE-'): ids[i] = 'cap'
        elif i.startswith('CL-EV'): ids[i] = 'soffit'
        elif k == 'ceiling': ids[i] = 'ceil'
        elif k == 'floor' or i.startswith('SF-'): ids[i] = 'ramp' if 'ขัดหยาบ' in s else ('epoxy' if f.get('z') == FL else 'epoxyW') if 'Epoxy' in s else 'step' if 'บันได' in f.get('room', '') or i.startswith('SF-') or 'ขั้น' in f.get('room', '') else 'wet'
        elif i.startswith('RF-'): ids[i] = 'plinth'
        elif k == 'counter': ids[i] = 'stone'
        elif i.startswith('MR-'): ids[i] = 'mirror'
        elif k == 'railing' or i.startswith('GB-'): ids[i] = 'rail'
        elif k == 'wall': ids[i] = 'wtile' if 'กระเบื้อง' in s else 'body' if 'ภายนอก' in s else 'inner'
        elif k == 'struct': ids[i] = 'body' if ext(f) else 'inner'
        elif i.startswith('CT-'): ids[i] = 'inner'
        elif i.startswith('PL-'): ids[i] = None
    for r in m['roofs']: ids[r['id']] = 'roof'
    for s in m['slabs']:
        if s['id'].startswith(('S-SEP', 'S-GT')): ids[s['id']] = 'plinth' if s['id'].endswith('T') else None
    for e in m['mep']['plumbing']['equipment']:
        if e['id'].startswith('WT-'): ids[e['id']] = 'tank'
        elif e['kind'] in ('septic_tank', 'grease_trap', 'soak_pit'): ids[e['id']] = None
    SK = skin_t11.build(m, ids, dc)
    # เครื่องเรือนตามแปลน A.2.01: ที่นอนเด็ก หมอน โต๊ะครู เก้าอี้ ตู้ ม้านั่งพักคอย
    it = []; B = lambda k, x0, y0, z0, x1, y1, z1: it.append(dict(m=k, box=[round(v, 3) for v in (min(x0, x1), min(y0, y1), z0, max(x0, x1), max(y0, y1), z1)]))
    for n, ((y, d, _), xs) in enumerate(sorted(MAT.items())):
        for k, x in enumerate(xs): B('mat_' + 'abcd'[(k + n) % 4], x - .33, y - d * .25, FL + .012, x + .33, y + d * 1.05, FL + .07); B('pillow', x - .27, y - .17, FL + .07, x + .27, y + .17, FL + .13)
    def desk(x0, y0, x1, y1, s):        # โต๊ะครู เก้าอี้ครูฝั่ง s เก้าอี้ผู้ปกครองสองตัวอีกฝั่ง
        B('wood', x0, y0, FL + .7, x1, y1, FL + .74)
        for x in (x0 + .05, x1 - .09): B('wood', x, y0 + .05, FL + .01, x + .04, y1 - .05, FL + .7)
        c = (x0 + x1) / 2
        for x, q in ((c, s), (c - .5, -s), (c + .5, -s)):
            y = (y1 + .3) if q > 0 else (y0 - .3); B('chair', x - .22, y - .22, FL + .42, x + .22, y + .22, FL + .46); B('chair', x - .22, y + q * .2, FL + .46, x + .22, y + q * .24, FL + .85); B('leg', x - .02, y - .02, FL + .01, x + .02, y + .02, FL + .42)
    for q in ((7.8, 4.8, 9.85, 5.4, 1), (7.8, 12.0, 9.85, 12.6, -1), (22.8, 13.5, 24.85, 14.1, 1), (22.8, 18.7, 24.85, 19.3, -1), (33.95, 13.5, 36.0, 14.1, 1), (33.95, 18.7, 36.0, 19.3, -1), (48.95, 4.8, 51.0, 5.4, 1), (48.95, 12.0, 51.0, 12.6, -1)): desk(*q)
    # ชั้นเตี้ยยาวชิดผนัง + ชั้นวางของ (แบ่งช่องทุก 1.2 ม.)
    def shelf(x0, y0, x1, y1, h):
        B('shelf', x0, y0, FL + .01, x1, y1, FL + .06); B('shelf', x0, y0, FL + h - .03, x1, y1, FL + h); B('shelf', x0, y0, FL + h / 2, x1, y1, FL + h / 2 + .025); n = max(1, round((y1 - y0) / 1.2))
        for k in range(n + 1): y = y0 + (y1 - y0 - .025) * k / n; B('shelf', x0, y, FL + .06, x1, y + .025, FL + h - .03)
    for q in ((.05, .1, .45, 6.35), (.05, 11.05, .45, 17.4), (15.05, 8.75, 15.45, 15.15), (15.05, 17.75, 15.45, 24.1), (43.35, 8.75, 43.75, 15.15), (43.35, 17.75, 43.75, 24.1), (58.35, .1, 58.75, 6.35), (58.35, 11.05, 58.75, 17.4)): shelf(*q, .75)
    for q in ((6.1, 4.85, 6.7, 6.35), (9.85, 4.85, 10.3, 6.35), (6.1, 11.05, 6.7, 12.6), (9.85, 11.05, 10.3, 12.6), (21.1, 13.55, 21.7, 15.1), (24.85, 13.55, 25.3, 15.1), (21.1, 17.75, 21.7, 19.25), (24.85, 17.75, 25.3, 19.25),
              (33.5, 13.55, 33.95, 15.1), (37.1, 13.55, 37.7, 15.1), (33.5, 17.75, 33.95, 19.25), (37.1, 17.75, 37.7, 19.25), (48.5, 4.85, 48.95, 6.35), (51.9, 4.85, 52.5, 6.35), (48.5, 11.05, 48.95, 12.6), (52.1, 11.05, 52.7, 12.6)): shelf(*q, 1.1)
    W = .4
    for x0, y0, x1, y1 in ((16.76, 2.28, 19.4, 2.84), (16.76, 3.77, 19.4, 4.32), (16.76, 5.15, 19.4, 5.7), (20.04, 2.28, 22.68, 2.84), (20.04, 3.77, 21.11, 4.32), (20.04, 5.15, 22.68, 5.7), (21.61, 3.77, 22.68, 4.32), (23.6, 2.28, 26.25, 2.84), (23.6, 3.77, 26.25, 4.32), (23.6, 5.15, 26.25, 5.7)):
        n = round((x1 - x0) / .53)
        for k in range(n): x = x0 + (k + .5) * (x1 - x0) / n; B('chair', x - .23, y0 + .03, W + .42, x + .23, y1 - .08, W + .46); B('chair', x - .23, y1 - .1, W + .46, x + .23, y1 - .06, W + .85)
        B('leg', x0 + .1, y0 + .22, W + .36, x1 - .1, y0 + .28, W + .42); [B('leg', x, y0 + .08, W + .01, x + .04, y1 - .12, W + .36) for x in (x0 + .3, x1 - .34)]
    import math
    for q in m['mep']['electrical']['points']:      # พัดลมเพดาน: แกน มอเตอร์ ใบ 3 ใบ
        if q['type'] != 'CF': continue
        ids[q['id']] = None; x, y, z = q['xyz']; h = z - .45; it.append(dict(m='fanw', bar=[[x, y, z], [x, y, h], .012])); it.append(dict(m='fanw', turn=[x, y, h - .06, [[0, 0], [.09, .01], [.11, .05], [.09, .1], [0, .11]]]))
        for a in (20, 140, 260):
            c, t = math.cos(math.radians(a)), math.sin(math.radians(a)); it.append(dict(m='fanw', poly=[[round(x + c * u - t * v, 3), round(y + t * u + c * v, 3), round(h - .01, 3)] for u, v in ((.1, -.04), (.6, -.07), (.6, .05), (.1, .04))]))
    # ทรายอัดใต้ขั้นบันได 01 (S.3.02) ปิดหัวท้ายให้เห็นเป็นก้อนตัน · ดินใต้ทางลาด 01–02 (A.7.02) · ดินเดิมใต้บันได 02
    B('plinth', 15.1, -.85, -.15, 30.9, -.1, .2); B('plinth', 15.1, -1.6, -.15, 30.9, -.85, .05)
    B('soil', 27.9, 3.6, -.06, 30.9, 6.4, .0)
    # ตู้ดับเพลิง: ตู้เหล็กแดง กรอบบาน กระจก ถัง 15 ปอนด์ มือจับ ป้าย
    for q in m['finishes']:
        if not q['id'].startswith('FE-'): continue
        ids[q['id']] = None; p = q['place'][0]; x, y, z = p['xyz']; n = {0: (1, 0), 90: (0, 1), 180: (-1, 0), 270: (0, -1)}[p['rot']]; u = (-n[1], n[0]); w, h, d = p['w'] / 2, p['h'] / 2, p['d'] / 2
        def bx(k, a0, a1, d0, d1, z0, z1): B(k, x + u[0] * a0 + n[0] * d0, y + u[1] * a0 + n[1] * d0, round(z + z0, 3), x + u[0] * a1 + n[0] * d1, y + u[1] * a1 + n[1] * d1, round(z + z1, 3))
        bx('fe_red', -w, w, -d, -d + .01, -h, h)
        for a in (-w, w - .012): bx('fe_red', a, a + .012, -d, d - .02, -h, h)
        for v in (-h, h - .012): bx('fe_red', -w, w, -d, d - .02, v, v + .012)
        for a in (-w, w - .045): bx('fe_red', a, a + .045, d - .02, d, -h, h)
        for v in (-h, h - .045): bx('fe_red', -w + .045, w - .045, d - .02, d, v, v + .045)
        bx('fe_lab', -.10, .10, d, d + .004, h - .036, h - .010); bx('leg', w - .035, w - .015, d, d + .02, -.05, .05)
        it.append(dict(m='fe_tank', turn=[round(x, 3), round(y, 3), round(z - h + .02, 3), [[0, 0], [.075, 0], [.078, .02], [.078, .40], [.06, .45], [.025, .48], [.025, .51], [0, .51]]]))
        bx('fe_blk', -.02, .07, -.015, .015, -h + .53, -h + .56); bx('fe_blk', .085, .1, -.012, .012, -h + .12, -h + .5); bx('fe_lab', -.045, .045, .078, .081, -h + .17, -h + .34)
    G = [dict(poly=[[14.6, -7.5], [31.4, -7.5], [31.4, -1.62], [14.6, -1.62]], z=.012, m='pave'), dict(poly=[[31.4, -7.5], [44.2, -7.5], [44.2, -1.72], [31.4, -1.72]], z=.012, m='pave')]
    gd = dict(z=.0, lot=[-8, -14, 68, 32], house=[-1.5, -1.8, 60.3, 25.7], palms=[[-5.5, -5, 1.7], [4, -8.5, 1.8], [11.5, -6.8, 1.5], [47.5, -6.8, 1.6], [55, -8.8, 1.8], [64.5, -4.5, 1.7], [65, 20, 1.8], [-5.8, 17, 1.7]],
              ixora=[[1, -1.75, 8.4, -1.05], [46.2, -1.75, 54.6, -1.05]], pots=[[14.75, -2.1], [31.35, -2.1]])
    V = [('หน้าอาคาร', [12, -21, 5.5], [31, 3, 2.4]), ('ทางเข้าหลัก', [29.4, -9.5, 2.1], [29.4, 6, 2.3]), ('มุมสูงด้านหน้า', [-12, -26, 19], [28, 9, 1]), ('พื้นที่พักคอย', [15.9, .5, 2.0], [28, 6, 1.6]), ('โถงต้อนรับ', [29.4, 7.0, 2.6], [29.4, 20, 2.3]),
         ('ห้องเรียน 3', [15.7, 9.2, 2.7], [26, 14.5, 1.5]), ('ด้านข้าง GL 1', [-17, 4, 4.5], [0, 11, 3.2]), ('ด้านหลัง', [66, 38, 11], [38, 17, 2]), ('ทางลาด', [45.5, -6.5, 3.2], [35, 2, 1])]
    m.setdefault('drawing', {})['scene'] = dict(note='หน้าตาสำหรับดูภาพ 3 มิติ ไม่เข้าปริมาณ · สีผนัง หลังคา คอมโพสิต เป็นสีเสนอ (แบบเขียนว่าระบุภายหลัง) · เครื่องเรือนตามแปลน A.2.01 · ต้นไม้และลานหน้าอาคารเป็นของประกอบภาพ ไม่อยู่ในแบบ',
        mats=M, ids=ids, groups={'เสา': 'body', 'คาน': 'body', 'พื้น': 'plinth', 'บันได': 'plinth', 'ผนัง': 'body', 'ผนัง คสล.': 'plinth', 'เหล็กรูปพรรณ': 'steel', 'เสาเหล็ก': 'steel'},
        items=SK + it, ground=G, far=dict(z=-.03, m='ground'), garden=gd, views=[dict(name=n, cam=c, to=t) for n, c, t in V])
    return m
if __name__ == '__main__':
    m = json.load(open(sys.argv[1], encoding='utf-8')); add(m); json.dump(m, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); s = m['drawing']['scene']; print(len(json.dumps(s, ensure_ascii=False)), 'ไบต์', len(s['items']), 'ชิ้น')

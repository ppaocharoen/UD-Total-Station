"""ท่อชนท่อ + ปลายท่อไม่ต่อ: python3 chk5.py <bm.json>"""
import json, sys, math, itertools
m = json.load(open(sys.argv[1])); P = m['mep']['plumbing']['pipes']
OD = {'1/2"': .022, '3/4"': .026, '1"': .034, '1-1/4"': .042, '1-1/2"': .048, '2"': .060, '3"': .089, '4"': .114, '6"': .165}
def cl(p1, q1, p2, q2):
    d1 = [b - a for a, b in zip(p1, q1)]; d2 = [b - a for a, b in zip(p2, q2)]; r = [a - b for a, b in zip(p1, p2)]; D = lambda u, v: sum(x * y for x, y in zip(u, v)); a, e, f = D(d1, d1), D(d2, d2), D(d2, r); c = D(d1, r); b = D(d1, d2); den = a * e - b * b
    s = max(0, min(1, (b * f - c * e) / den)) if den > 1e-12 else 0; t = (b * s + f) / e
    if t < 0: t, s = 0, max(0, min(1, -c / a))
    elif t > 1: t, s = 1, max(0, min(1, (b - c) / a))
    return math.dist([p + d * s for p, d in zip(p1, d1)], [p + d * t for p, d in zip(p2, d2)])
def dist(A, B): return min(cl(a, b, c, d) for a, b in zip(A['pts'], A['pts'][1:]) for c, d in zip(B['pts'], B['pts'][1:]))
bb = lambda p: [(min(q[k] for q in p['pts']) - .1, max(q[k] for q in p['pts']) + .1) for k in range(3)]
BB = {p['id']: bb(p) for p in P}; n = 0; dr = lambda s: 'cw' if s == 'cw' else 'v' if s == 'vent' else s; joined = {p['id']: 0 for p in P}
for A, B in itertools.combinations(P, 2):
    if any(a[1] < b[0] or b[1] < a[0] for a, b in zip(BB[A['id']], BB[B['id']])): continue
    d = dist(A, B)
    if d < .003: # ต่อกันที่ปลาย?
        e = min(dist({'pts': [x, [v + 1e-6 for v in x]]}, o) for x, o in ((A['pts'][0], B), (A['pts'][-1], B), (B['pts'][0], A), (B['pts'][-1], A)))
        if e < .012 and ((A['system'] == 'cw') == (B['system'] == 'cw')) and {A['system'], B['system']} != {'soil', 'waste'}: joined[A['id']] += 1; joined[B['id']] += 1; continue
    g = d - (OD[A['dia']] + OD[B['dia']]) / 2
    if g < .004:
        if A['system'] == B['system'] and d < .003: pass
        # ท่อแยกเดียวกันใกล้จุดต่อ
        n += 1; print(f"{A['id']} ({A['dia']}) × {B['id']} ({B['dia']}) ช่องว่าง {g*1000:.0f} มม.")
print('ชน', n); print('ไม่ต่อกับท่อใด', [k for k, v in joined.items() if not v])

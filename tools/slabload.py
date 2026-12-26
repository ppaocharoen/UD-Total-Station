"""กระจายน้ำหนักพื้นลอย (หล่อในที่/สำเร็จรูป) ลงคานรอบแผ่น — ใช้ใน sap_export.py

ต้องได้ผลเดียวกับ lib/slabload.js ทุกค่า (ทดสอบ: node tools/test_slabload.js) กติกาอยู่ที่หัวไฟล์นั้น
run(slab, beams) -> {"loads": [[คาน, s0, s1, w0, w1]], "area": ตร.ม., "why": [ข้อความ]}   beams = [(id, a, b, กว้าง)]
"""
import math

EPS = 1e-6


def run(s, beams):
    out = {"loads": [], "area": 0.0, "why": []}
    B = [[], []]                     # B[0] = คานที่ x คงที่ · B[1] = y คงที่
    top = s["top"]
    for bid, a, b, w in beams:
        if abs(a[2] - b[2]) > 0.01:
            continue
        z = max(a[2], b[2])
        if z < top - 0.6 - EPS or z > top + 0.05 + EPS:
            continue
        for k in (0, 1):
            if abs(a[k] - b[k]) < 0.005 and abs(a[1 - k] - b[1 - k]) > 0.05:
                B[k].append({"id": bid, "w": w, "c": (a[k] + b[k]) / 2, "p": a[1 - k], "lo": min(a[1 - k], b[1 - k]),
                             "hi": max(a[1 - k], b[1 - k]), "dz": abs(z - top)})
    # ---- ขอบพื้น
    P = [tuple(p[:2]) for p in s["polygon"]]
    V = []
    for i, p in enumerate(P):
        a, b = P[i - 1], P[(i + 1) % len(P)]
        if math.hypot(p[0] - a[0], p[1] - a[1]) > EPS and abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > EPS:
            V.append(p)
    n, E = len(V), []
    if n < 4:
        out["why"].append("รูปพื้นไม่ใช่มุมฉาก")
        return out
    ccw = 1 if sum(V[i][0] * V[(i + 1) % n][1] - V[(i + 1) % n][0] * V[i][1] for i in range(n)) > 0 else -1
    for i in range(n):
        p, q = V[i], V[(i + 1) % n]
        k = 0 if abs(p[0] - q[0]) < 0.005 else 1 if abs(p[1] - q[1]) < 0.005 else -1
        if k < 0:
            out["why"].append("รูปพื้นไม่ใช่มุมฉาก")
            return out
        c, lo, hi = p[k], min(p[1 - k], q[1 - k]), max(p[1 - k], q[1 - k])
        up = 1 if q[1 - k] > p[1 - k] else -1
        outw = (up if k == 0 else -up) * ccw
        best = None
        for x in B[k]:
            d = abs(x["c"] - c)
            if d <= x["w"] / 2 + 0.06 + EPS and min(hi, x["hi"]) - max(lo, x["lo"]) > 0.1 and (best is None or d < best[0] - EPS):
                best = (d, x["c"])
        E.append((k, best[1] if best else c, max(0.0, (c - best[1]) * outw) if best else 0.0))
    if any(E[i][0] == E[(i + 1) % n][0] for i in range(n)):
        out["why"].append("รูปพื้นไม่ใช่มุมฉาก")
        return out
    Q = [(E[i][1], E[i - 1][1]) if E[i][0] == 0 else (E[i - 1][1], E[i][1]) for i in range(n)]

    def lines(k):
        cs = [p[k] for p in Q]
        o = []
        for c in sorted(cs + [x["c"] for x in B[k] if min(cs) < x["c"] < max(cs)]):
            if not o or c - o[-1] > 0.03:
                o.append(c)
        return o
    X = [lines(0), lines(1)]
    nx, ny = len(X[0]) - 1, len(X[1]) - 1

    def cover(k, c, lo, hi):
        """คานบนแนว k = c ช่วง lo–hi (ไม่ซ้อนกัน ใกล้หลังพื้นที่สุดก่อน) → (รายการ, ครบ ≥ 95%)"""
        free, got = [(lo, hi)], []
        for x in sorted((x for x in B[k] if abs(x["c"] - c) <= 0.03 + EPS), key=lambda x: x["dz"]):
            rest = []
            for a, b in free:
                u, v = max(a, x["lo"]), min(b, x["hi"])
                if v - u < 1e-4:
                    rest.append((a, b))
                    continue
                got.append((x, u, v))
                if u - a > 1e-4:
                    rest.append((a, u))
                if b - v > 1e-4:
                    rest.append((v, b))
            free = rest
        return sorted(got, key=lambda q: q[1]), sum(q[2] - q[1] for q in got) >= 0.95 * (hi - lo)

    def put(cv, pts):
        for x, u, v in cv[0]:
            for (t0, w0), (t1, w1) in zip(pts, pts[1:]):
                a, b = max(u, t0), min(v, t1)
                if b - a < 1e-4:
                    continue
                wa, wb = w0 + (w1 - w0) * (a - t0) / (t1 - t0), w0 + (w1 - w0) * (b - t0) / (t1 - t0)
                if wa < EPS and wb < EPS:
                    continue
                sa, sb = abs(a - x["p"]), abs(b - x["p"])
                out["loads"].append([x["id"], sa, sb, wa, wb] if sa <= sb else [x["id"], sb, sa, wb, wa])
                out["area"] += (wa + wb) / 2 * (b - a)
    for i, (k, c, strip) in enumerate(E):
        if strip < 1e-4:
            continue
        p, q = Q[i], Q[(i + 1) % n]
        lo, hi = min(p[1 - k], q[1 - k]), max(p[1 - k], q[1 - k])
        if hi - lo > 1e-4:
            put(cover(k, c, lo, hi), [(lo, strip), (hi, strip)])

    # ---- แผ่นย่อย
    def has(i, j):
        if not (0 <= i < nx and 0 <= j < ny):
            return False
        x, y, r = (X[0][i] + X[0][i + 1]) / 2, (X[1][j] + X[1][j + 1]) / 2, False
        for m in range(n):
            (xa, ya), (xb, yb) = Q[m], Q[(m + 1) % n]
            if (ya > y) != (yb > y) and x < xa + (xb - xa) * (y - ya) / (yb - ya):
                r = not r
        return r

    def panel(x0, x1, y0, y1, size):
        S = [[cover(0, x0, y0, y1), cover(0, x1, y0, y1)], [cover(1, y0, x0, x1), cover(1, y1, x0, x1)]]
        L, rng = [x1 - x0, y1 - y0], [(y0, y1), (x0, x1)]

        def both(k):
            return S[k][0][1] and S[k][1][1]

        def half(k):
            for q in S[k]:
                put(q, [(t, L[k] / 2) for t in rng[k]])
        k0 = 0 if L[0] <= L[1] else 1
        want = {"X": 0, "Y": 1}.get(s.get("span_dir"), k0 if s["kind"] == "precast" else -1)
        if want >= 0 and both(want):
            return half(want)
        if want < 0 and both(0) and both(1):
            if s.get("span_dir") != "two_way" and L[1 - k0] / L[k0] > 2:
                return half(k0)
            a = L[k0] / 2
            for k in (0, 1):
                t0, t1 = rng[k]
                pts = [(t0, 0), (t0 + a, a), (t1 - a, a), (t1, 0)] if k == k0 else [(t0, 0), ((t0 + t1) / 2, a), (t1, 0)]
                pts = [p for i, p in enumerate(pts) if not i or p[0] - pts[i - 1][0] > EPS]
                for q in S[k]:
                    put(q, pts)
            return
        if want < 0 and (both(0) or both(1)):
            return half(0 if both(0) else 1)
        one = [(k, i) for k in (0, 1) for i in (0, 1) if S[k][i][1]]
        if len(one) == 1:
            k, i = one[0]
            put(S[k][i], [(t, L[k]) for t in rng[k]])
            out["why"].append(size + " เป็นพื้นยื่น ลงคานด้านเดียว ไม่คิดแรงบิดในคาน")
            return
        out["why"].append(size + (" มีคานรับไม่ครบด้านตามทิศที่พื้นวาง" if one else " ไม่มีคานรับ") + " ยังไม่กระจายน้ำหนัก")

    seen = set()
    for j0 in range(ny):
        for i0 in range(nx):
            if (i0, j0) in seen or not has(i0, j0):
                continue
            C, st = [], [(i0, j0)]
            seen.add((i0, j0))
            while st:
                i, j = st.pop()
                C.append((i, j))
                for a, b, k, c, lo, hi in ((i - 1, j, 0, X[0][i], X[1][j], X[1][j + 1]), (i + 1, j, 0, X[0][i + 1], X[1][j], X[1][j + 1]),
                                           (i, j - 1, 1, X[1][j], X[0][i], X[0][i + 1]), (i, j + 1, 1, X[1][j + 1], X[0][i], X[0][i + 1])):
                    if (a, b) not in seen and has(a, b) and not cover(k, c, lo, hi)[1]:
                        seen.add((a, b))
                        st.append((a, b))
            i1, i2, j1, j2 = min(c[0] for c in C), max(c[0] for c in C) + 1, min(c[1] for c in C), max(c[1] for c in C) + 1
            x0, x1, y0, y1 = X[0][i1], X[0][i2], X[1][j1], X[1][j2]
            size = "แผ่นขนาด %.2f × %.2f ม." % (x1 - x0, y1 - y0)
            if len(C) != (i2 - i1) * (j2 - j1):
                out["why"].append(size + " คานรอบแผ่นไม่ปิดเป็นสี่เหลี่ยม")
                continue
            panel(x0, x1, y0, y1, size)
    return out


def member_loads(m, members, nodes):
    """น้ำหนักพื้นลอยทุกแผ่น -> (รายการแบบ member_loads, คำเตือน): area_loads บนพื้น + น้ำหนักตัวเองของพื้นตามตัวคูณของกรณี"""
    items, warn = [], []
    secs = {x["id"]: x for x in m.get("sections", [])}
    mats = {x["id"]: x for x in m.get("materials", [])}

    def pos(i):
        q = nodes[i]
        return q["x"], q["y"], q["z"]
    beams = []
    for x in members.values():
        if x["type"] in ("beam", "tie_beam", "steel_beam"):
            sc = secs.get(x["section"], {})
            beams.append((x["id"], pos(x["i"]), pos(x["j"]), sc.get("b") or (sc.get("dims") or {}).get("b") or 0.1))
    L = m.get("loads") or {}
    for s in m.get("slabs", []):
        if s["kind"] == "ground":
            continue
        q = [(p["id"], p["self_weight"] * s["t"] * mats.get(s.get("material"), {}).get("unit_weight", 2400))
             for p in L.get("patterns", []) if p.get("self_weight")]
        q += [(a["pattern"], a["value"]) for a in L.get("area_loads", []) if s["id"] in a["targets"]]
        if not q:
            continue
        r = run(s, beams)
        warn += ["พื้น %s: %s" % (s["id"], w) for w in r["why"]]
        for pat, v in q:
            for bid, s0, s1, w0, w1 in r["loads"]:
                items.append({"id": "SLAB-%s" % s["id"], "pattern": pat, "member": bid, "kind": "trapezoid", "dir": "gravity",
                              "at": [round(s0, 5), round(s1, 5)], "value": [round(v * w0, 4), round(v * w1, 4)]})
    return items, warn

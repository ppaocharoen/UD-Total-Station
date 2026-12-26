"""น้ำหนักและลมบนหลังคาหลายผืน (กำหนดผืนเอง ปั้นหยา หรือมีหลายหลังคา) — ใช้ใน sap_export.py และ windgen.py

ต้องได้ผลเดียวกับ lib/roofplane.js ทุกค่า (ทดสอบ: node tools/test_roofplane.js) กติกาอยู่ที่หัวไฟล์นั้น
"""
import math

FAR, INF = 1.6, float("inf")


def interp(P, x):
    if x <= P[0][0]:
        return P[0][1]
    for (a, va), (b, vb) in zip(P, P[1:]):
        if x <= b:
            return vb if a == b else va + (vb - va) * (x - a) / (b - a)
    return P[-1][1]


def inside(p, x, y):
    r = False
    for (x0, y0), (x1, y1) in zip(p, p[1:] + p[:1]):
        if (y0 > y) != (y1 > y) and x < x0 + (x1 - x0) * (y - y0) / (y1 - y0):
            r = not r
    return r


def near(p, x, y, t):
    if inside(p, x, y):
        return True
    for a, b in zip(p, p[1:] + p[:1]):
        L = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2
        k = min(1, max(0, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / L)) if L else 0
        if math.hypot(x - a[0] - k * (b[0] - a[0]), y - a[1] - k * (b[1] - a[1])) <= t:
            return True
    return False


def pts(r):
    """ผืนของหลังคา → [จุด 3 มิติ] · รูปทรงที่ไม่มีผืนเรียบ = []"""
    f = r.get("form")
    if f == "custom":
        return [p["pts"] for p in r.get("planes") or [] if (p.get("kind") or "cover") == "cover"]
    if not r.get("outline") or f not in ("gable", "shed", "hip", "flat"):
        return []
    X, Y = [p[0] for p in r["outline"]], [p[1] for p in r["outline"]]
    low = str(r.get("low") or "y2")
    sw = low[0] == "x" if f == "shed" else (r.get("ridge") or "X") != "X"
    z, t = r.get("eave") or 0, math.tan((r.get("pitch") or 0) * math.pi / 180)
    x0, x1, y0, y1 = min(X), max(X), min(Y), max(Y)
    if sw:
        x0, x1, y0, y1 = y0, y1, x0, x1
    ym, h = (y0 + y1) / 2, (y1 - y0) / 2
    zt = z + h * t
    if f == "flat":
        F = [[(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]]
    elif f == "shed":
        lo = low[1:2] == "1"
        a, b = (z, z + 2 * h * t) if lo else (z + 2 * h * t, z)
        F = [[(x0, y0, a), (x1, y0, a), (x1, y1, b), (x0, y1, b)]]
    elif f == "gable":
        F = [[(x0, y0, z), (x1, y0, z), (x1, ym, zt), (x0, ym, zt)], [(x1, y1, z), (x0, y1, z), (x0, ym, zt), (x1, ym, zt)]]
    else:
        a, b = x0 + h, x1 - h
        if b < a:
            a = b = (x0 + x1) / 2
        F = [[(x0, y0, z), (x1, y0, z), (b, ym, zt), (a, ym, zt)], [(x1, y1, z), (x0, y1, z), (a, ym, zt), (b, ym, zt)],
             [(x0, y1, z), (x0, y0, z), (a, ym, zt)], [(x1, y0, z), (x1, y1, z), (b, ym, zt)]]
    return [[(p[1], p[0], p[2]) if sw else p for p in q] for q in F]


def planes(r):
    """ผืนพร้อมทิศลาดลง n ความชัน และระดับ z(x, y)"""
    out = []
    for i, p in enumerate(pts(r)):
        nx = ny = nz = A = 0
        for a, b in zip(p, p[1:] + p[:1]):
            nx += (a[1] - b[1]) * (a[2] + b[2])
            ny += (a[2] - b[2]) * (a[0] + b[0])
            nz += (a[0] - b[0]) * (a[1] + b[1])
            A += a[0] * b[1] - b[0] * a[1]
        A = abs(A) / 2
        if A < 1e-6 or abs(nz) < 1e-9:
            continue
        g = (-nx / nz, -ny / nz)
        t = math.hypot(*g)
        m = [0, 0, 0]
        for q in p:
            m = [m[k] + q[k] / len(p) for k in range(3)]
        out.append({"roof": r["id"], "i": i, "poly": [(q[0], q[1]) for q in p], "A": A, "t": t, "pitch": math.atan(t) * 180 / math.pi,
                    "n": (0, 0) if t < 0.01 else (-g[0] / t, -g[1] / t),
                    "z": lambda x, y, m=m, g=g: m[2] + g[0] * (x - m[0]) + g[1] * (y - m[1])})
    return out


def carriers(pl, mem, want=None):
    """ชิ้นส่วนที่รับผืนนี้ → (list, d) · mem = [{id, type, a, b}]"""
    def pick(typ, d):
        e, lst = (-d[1], d[0]), []
        for x in mem:
            if x["type"] != typ:
                continue
            a, b = x["a"], x["b"]
            dx, dy = b[0] - a[0], b[1] - a[1]
            Lh = math.hypot(dx, dy)
            if Lh < 0.02 or abs(dx * d[0] + dy * d[1]) < 0.985 * Lh:
                continue
            mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
            if not near(pl["poly"], mx, my, 0.02) or abs(pl["z"](mx, my) - (a[2] + b[2]) / 2) > 0.6:
                continue
            sa, sb = a[0] * d[0] + a[1] * d[1], b[0] * d[0] + b[1] * d[1]
            lst.append({"id": x["id"], "s0": min(sa, sb), "s1": max(sa, sb), "c": mx * e[0] + my * e[1], "sa": sa,
                        "L": math.sqrt(dx * dx + dy * dy + (b[2] - a[2]) ** 2)})
        return sorted(lst, key=lambda q: (q["c"], q["s0"], q["id"])), d
    n = pl["n"] if pl["n"][0] or pl["n"][1] else (0, 1)
    if want != "rafter":
        p = pick("purlin", (-n[1], n[0]))
        if p[0]:
            return p
    return pick("rafter", n)


def _uniq(A):
    o = []
    for v in sorted(A):
        if not o or v - o[-1] > 1e-6:
            o.append(v)
    return o


def spread(pl, car):
    """แบ่งพื้นที่ราบของผืนให้ตัวรับ → ([{k, s0, s1, w0, w1, x, y, end}], พื้นที่ที่ห่างเกิน)"""
    lst, d = car
    P, far = [], 0.0
    if not lst:
        return P, far
    e = (-d[1], d[0])
    V = [(p[0] * d[0] + p[1] * d[1], p[0] * e[0] + p[1] * e[1]) for p in pl["poly"]]
    E = [(p, q) for p, q in zip(V, V[1:] + V[:1]) if abs(p[0] - q[0]) > 1e-9]

    def at(g, s):
        return g[0][1] + (g[1][1] - g[0][1]) * (s - g[0][0]) / (g[1][0] - g[0][0])
    lo, hi = min(p[0] for p in V), max(p[0] for p in V)
    S = _uniq(v for v in [p[0] for p in V] + [v for q in lst for v in (q["s0"], q["s1"])] if lo <= v <= hi)
    for a, b in zip(S, S[1:]):
        m, end = (a + b) / 2, False
        act = [k for k, q in enumerate(lst) if q["s0"] <= m <= q["s1"]]
        if not act:
            end = True
            g = [max(q["s0"] - m, m - q["s1"]) for q in lst]
            act = [k for k in range(len(lst)) if g[k] <= min(g) + 0.05]
        mids = [(lst[i]["c"] + lst[j]["c"]) / 2 for i, j in zip(act, act[1:])]
        cut = [a, b]
        for (s0, c0), (s1, c1) in E:
            for c in mids:
                if (c0 < c) != (c1 < c):
                    s = s0 + (s1 - s0) * (c - c0) / (c1 - c0)
                    if a < s < b:
                        cut.append(s)
        U = _uniq(cut)
        for s0, s1 in zip(U, U[1:]):
            sm = (s0 + s1) / 2
            X = sorted((g for g in E if min(g[0][0], g[1][0]) < sm < max(g[0][0], g[1][0])), key=lambda g: at(g, sm))
            for q in range(0, len(X) - 1, 2):
                for t, k in enumerate(act):
                    m0, m1 = mids[t - 1] if t else -INF, mids[t] if t < len(mids) else INF

                    def f(s):
                        return max(m0, at(X[q], s)), min(m1, at(X[q + 1], s))
                    c0, c1 = f(sm)
                    if c1 - c0 < 1e-6:
                        continue
                    w0, w1 = (max(0, f(s)[1] - f(s)[0]) for s in (s0, s1))
                    cm, A = (c0 + c1) / 2, (w0 + w1) / 2 * (s1 - s0)
                    if abs(cm - lst[k]["c"]) > FAR or (end and max(lst[k]["s0"] - sm, sm - lst[k]["s1"]) > FAR):
                        far += A
                    P.append({"k": k, "s0": s0, "s1": s1, "w0": w0, "w1": w1, "x": sm * d[0] + cm * e[0], "y": sm * d[1] + cm * e[1], "end": end})
    return P, far


def _area(p):
    return (p["w0"] + p["w1"]) / 2 * (p["s1"] - p["s0"])


def gravity(r, mem, pattern, q, plan, want=None):
    """น้ำหนักแผ่ q บนหลังคา r → {items, far, A, bare}"""
    out = {"items": [], "far": 0.0, "A": 0.0, "bare": 0}
    for pl in planes(r):
        car = carriers(pl, mem, want)
        P, far = spread(pl, car)
        k0 = 1 if plan else math.hypot(1, pl["t"])
        out["far"] += far
        if not car[0]:
            out["bare"] += 1
            continue
        pt = {}
        for p in P:
            x = car[0][p["k"]]
            out["A"] += _area(p)
            f = x["L"] / (x["s1"] - x["s0"])
            if p["end"] or abs(p["s1"] - p["s0"]) * f < 1e-3:
                m = (p["s0"] + p["s1"]) / 2
                u = (abs(m - x["s0"]) < abs(m - x["s1"])) if p["end"] else (abs(p["s0"] - x["s0"]) < abs(p["s1"] - x["s1"]))
                key = (p["k"], 0 if u else 1)
                pt[key] = pt.get(key, 0) + _area(p)
                continue
            A, B = abs(p["s0"] - x["sa"]) * f, abs(p["s1"] - x["sa"]) * f
            v0, v1 = q * k0 * p["w0"] / f, q * k0 * p["w1"] / f
            out["items"].append({"pattern": pattern, "member": x["id"], "kind": "trapezoid", "dir": "gravity",
                                 "at": [A, B] if A < B else [B, A], "value": [v0, v1] if A < B else [v1, v0]})
        for (k, u), a in pt.items():
            x = car[0][k]
            if a * q * k0 < 0.01:
                continue
            s = x["s1"] if u else x["s0"]
            out["items"].append({"pattern": pattern, "member": x["id"], "kind": "point", "dir": "gravity",
                                 "at": 0 if abs(s - x["sa"]) < 1e-6 else x["L"], "value": a * q * k0})
    return out


# ------------------------------------------------------------------ ลม
def walls(m, polys):
    """ผนังใต้หลังคา สูง ≥ 1.50 ม. ขนานแกน → [(แกนที่ตั้งฉาก, c, lo, hi)]"""
    o = []
    for w in m.get("walls") or []:
        if w["top"] - w["bottom"] < 1.5:
            continue
        for a, b in zip(w["path"], w["path"][1:]):
            k = 0 if abs(a[0] - b[0]) < 0.01 else 1 if abs(a[1] - b[1]) < 0.01 else -1
            if k < 0 or math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05 or not any(near(p, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.05) for p in polys):
                continue
            o.append((k, (a[k] + b[k]) / 2, min(a[1 - k], b[1 - k]), max(a[1 - k], b[1 - k])))
    return o


DIR = ((1, 0), (-1, 0), (0, 1), (0, -1))


def seen(W, v):
    """มีผนังขวางจากจุด v หรือไม่ ครบ 4 ทิศ"""
    o = []
    for d in DIR:
        k = 0 if d[0] else 1
        o.append(any(w[0] == k and w[2] - 0.01 <= v[1 - k] <= w[3] + 0.01 and (w[1] - v[k]) * d[k] > 0 for w in W))
    return o


def outer(W, k, sg):
    """ผนังที่หันออกข้างนอก ด้านแกน k ฝั่ง sg → [[c, lo, hi]]"""
    w, o = [q for q in W if q[0] == k], []
    cut = sorted({v for q in W for v in (q[2:] if q[0] == k else (q[1],))})
    for a, b in zip(cut, cut[1:]):
        if b - a < 1e-6:
            continue
        m, last = (a + b) / 2, INF
        for c in sorted((q[1] * sg for q in w if q[2] < m < q[3]), reverse=True):
            if last - c <= 0.3:
                continue
            last = c
            v = c * sg
            p = v + 0.3 * sg
            if all(seen(W, (m, p) if k else (p, m))):
                continue
            f = next((q for q in o if abs(q[0] - v) < 0.06 and abs(a - q[2]) < 0.15), None)
            if f:
                f[2] = b
            else:
                o.append([v, a, b])
    return o


def wind(m, mem, W):
    """แรงลมลงจันทันและเสา → {items, sum, warn}"""
    D, out = W["derived"], {"items": [], "sum": {}, "warn": []}
    zs = [z for z in W["zones"] if z["on"] == "planes"]
    if not zs:
        return out
    cp, q0, yE, B, Cgi = D["cp"], D["q"], D["y_E"], (D["faces"]["X"], D["faces"]["Y"]), D["Cgi"]
    PL = [p for r in m.get("roofs") or [] for p in planes(r)]
    polys = [p["poly"] for p in PL]
    WL, S = walls(m, polys), out["sum"]
    for z in zs:
        S.setdefault(z["pattern"], [0.0, 0.0, 0.0])

    def roof_z(x, y):
        return max((p["z"](x, y) for p in PL if near(p["poly"], x, y, 0.02)), default=-INF)

    def add(z, mid, ax, F, L, **kw):
        S[z["pattern"]][ax] += F
        if abs(F) >= 0.05:
            out["items"].append({"pattern": z["pattern"], "member": mid, "kind": "uniform", "dir": "XYZ"[ax], "value": F / L, **kw})

    def ez(z, v, side):      # อยู่ในแถบ E หรือไม่ · side = วัดจากด้านต้นลม
        a = 0 if z["axis"] == "X" else 1
        k = a if side else 1 - a
        lo = z["sign"] > 0 if side else z["side"] == 0
        return (v[k] - B[k][0] if lo else B[k][1] - v[k]) <= yE

    def wall_c(z, n, v):
        k = n[0 if z["axis"] == "X" else 1] * z["sign"]
        if abs(k) < 0.5:
            return cp["par"]["1E" if ez(z, v, True) else "1"]
        return interp(cp["perp"][("1" if k < 0 else "4") + ("E" if ez(z, v, False) else "")], D["slope"])

    def roof_c(z, p, v):
        a = 0 if z["axis"] == "X" else 1
        k = p["n"][a] * z["sign"]
        if abs(k) < 0.5:
            b = 1 - a
            half = (v[b] < (B[b][0] + B[b][1]) / 2) == (z["side"] == 0)
            return cp["par"][("2" if half else "3") + ("E" if ez(z, v, True) else "")]
        return interp(cp["perp"][("2" if k < 0 else "3") + ("E" if ez(z, v, False) else "")], p["pitch"])

    def opened(v):
        h = seen(WL, v)
        return None if all(h) else [d for i, d in enumerate(DIR) if h[i ^ 1]]
    # หลังคา
    far, up = 0.0, []
    for p in PL:
        car = carriers(p, mem)
        P, f = spread(p, car)
        far += f
        if not car[0]:
            if p["roof"] not in up:
                up.append(p["roof"])
            continue
        cells, d = [], car[1]
        for c in P:
            n = max(1, math.ceil((c["s1"] - c["s0"]) / 0.25 - 1e-9))
            for i in range(n):
                a, b = i / n, (i + 1) / n
                w0, w1 = (c["w0"] + (c["w1"] - c["w0"]) * u for u in (a, b))
                u = ((a + b) / 2 - 0.5) * (c["s1"] - c["s0"])
                v = (c["x"] + u * d[0], c["y"] + u * d[1])
                cells.append((c["k"], v, (w0 + w1) / 2 * (c["s1"] - c["s0"]) / n, opened(v)))
        for z in zs:
            F = [0.0] * len(car[0])
            for k, v, A, un in cells:
                F[k] += (roof_c(z, p, v) - (Cgi * z["cpi"] if un is None else max([0] + [wall_c(z, n, v) for n in un]))) * q0 * A
            for x, f in zip(car[0], F):
                if not f:
                    continue
                add(z, x["id"], 2, -f, x["L"])
                for a in (0, 1):
                    if abs(p["n"][a]) > 1e-6:
                        add(z, x["id"], a, -f * p["t"] * p["n"][a], x["L"])
    # ผนัง → เสา
    cols, lost = [], 0.0
    for x in mem:
        a, b = x["a"], x["b"]
        if x["type"] in ("column", "steel_column") and abs(a[0] - b[0]) < 1e-3 and abs(a[1] - b[1]) < 1e-3 and min(a[2], b[2]) >= -0.05 and abs(a[2] - b[2]) > 0.01:
            cols.append({"id": x["id"], "p": a, "z0": min(a[2], b[2]), "z1": max(a[2], b[2]), "L": abs(a[2] - b[2]), "rev": a[2] > b[2]})
    for k in (0, 1):
        for sg in (-1, 1):
            for fc, lo, hi in outer(WL, k, sg):
                n = (sg, 0) if k == 0 else (0, sg)
                mine = [dict(c, v=c["p"][1 - k]) for c in cols if abs(c["p"][k] - fc) <= 0.25 and lo - 0.25 <= c["p"][1 - k] <= hi + 0.25]
                if not mine:
                    lost += hi - lo
                    continue
                Z = []
                for v in sorted({v for c in mine for v in (c["z0"], c["z1"])}):
                    if not Z or v - Z[-1] > 0.01:
                        Z.append(v)
                ns = max(20, math.ceil((hi - lo) / 0.1))
                dv, sm = (hi - lo) / ns, []
                for i in range(ns):
                    v = lo + (i + 0.5) * dv
                    pt = (v, fc) if k else (fc, v)
                    sm.append((v, pt, roof_z(*pt)))
                share = {}
                for i, a in enumerate(Z):
                    top = i + 1 == len(Z)
                    b = INF if top else Z[i + 1]
                    act = [c for c in mine if (c["z1"] >= a - 0.011 if top else c["z0"] <= a + 0.011 and c["z1"] >= b - 0.011)]
                    if not act:
                        continue
                    for s in sm:
                        h = min(b, s[2]) - a
                        if not h > 1e-6:
                            continue
                        best = act[0]
                        for c in act:
                            if abs(c["v"] - s[0]) < abs(best["v"] - s[0]) - 1e-9:
                                best = c
                        share.setdefault((best["id"], "T" if top else i), (best, top, a, b, []))[4].append((s, h))
                for z in zs:
                    for c, top, a, b, Q in share.values():
                        F = 0.0
                        for s, h in Q:
                            F -= (wall_c(z, n, s[1]) - Cgi * z["cpi"]) * q0 * dv * h * sg
                        if top:
                            S[z["pattern"]][k] += F
                            if abs(F) >= 0.05:
                                out["items"].append({"pattern": z["pattern"], "member": c["id"], "kind": "point", "dir": "XYZ"[k], "at": 0 if c["rev"] else c["L"], "value": F})
                            continue
                        s0 = max(0, c["z1"] - b if c["rev"] else a - c["z0"])
                        s1 = min(c["L"], c["z1"] - a if c["rev"] else b - c["z0"])
                        if s1 - s0 < 1e-3:
                            continue
                        w = F / (s1 - s0)
                        add(z, c["id"], k, F, s1 - s0, **({} if s1 - s0 > c["L"] - 0.02 else {"kind": "trapezoid", "at": [s0, s1], "value": [w, w]}))
    if up:
        out["warn"].append("ลม: หลังคา %s มีผืนที่ไม่พบแปหรือจันทัน" % ", ".join(up))
    if far > 0.05:
        out["warn"].append("ลม: หลังคา %.1f ตร.ม. อยู่ห่างจันทันเกิน 1.6 ม." % far)
    if lost > 0.05:
        out["warn"].append("ลม: ผนังนอกยาวรวม %.1f ม. ไม่มีเสาบนแนวผนัง ไม่ได้ลงแรง" % lost)
    if not WL:
        out["warn"].append("ลม: ไม่พบผนังใต้หลังคา คิดเฉพาะแรงบนหลังคา")
    return out

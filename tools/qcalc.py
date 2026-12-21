#!/usr/bin/env python3
"""บรรทัดวิธีคิดปริมาณ (calc) รูปแบบเดียวที่คำนวณซ้ำได้ — คู่กับ lib/qcalc.js (ข้อความต้องตรงกันทุกตัวอักษร)

  [ป้าย: ]นิพจน์ = ค่า หน่วย[ · หมายเหตุ]      เช่น  เหล็กยืน: 4 เส้น × สูง 3.1 = 12.4 ม.
นิพจน์: ตัวเลข × / + − ( ) π ปัดขึ้น(…) · คำไทยกำกับตัวเลขได้ (ตัดทิ้งตอนคำนวณ) · ห้ามมีอักษรอังกฤษ (ใส่ในป้าย) · เว้นวรรครอบเครื่องหมายทุกตัว
แถวเหล็กเสริม: บรรทัดก่อนหน้าเป็นเมตร บรรทัดสุดท้ายป้าย "รวม" แปลงเป็น กก. (นับบรรทัดนี้บรรทัดเดียว)
แถวที่ปริมาณไม่ใช่ผลรวมรายชิ้น (เหล็กรูปพรรณปัดเป็นท่อน · ลวดผูกเหล็ก) มี calc_sum = บรรทัดระดับแถว
"""
import math
import re

WORD = re.compile(r"[\u0E00-\u0E7F][\u0E00-\u0E7F./]*")
OK = re.compile(r"^[0-9.+\-*/() ]*$")
COUNT_UNITS = {"ชุด", "จุด", "ตัว", "งาน"}   # งานนับชิ้น — ไม่ใส่สูตร ทำเป็นตารางแยกตามห้อง (Earth 22 ธ.ค. 2569)


def fix(x, d):
    """ทศนิยม d ตำแหน่ง ปัดครึ่งขึ้น (ไม่ใช้ round ของภาษา — Python/JS ปัดกึ่งกลางไม่เหมือนกัน)"""
    p = 10 ** d
    v = math.floor(abs(x) * p + 0.5 + 1e-7) / p
    return ("-" if x < 0 and v else "") + f"{v:.{d}f}"


def n(x, d=4):
    s = fix(x, d)
    return s.rstrip("0").rstrip(".") if "." in s else s


def line(label, expr, val, unit, note=None):
    lb = str(label).replace(": ", " ").replace(" = ", "=") + ": " if label else ""
    return f"{lb}{expr} = {n(val, 3)} {unit}" + (f" · {note}" if note else "")


def split(s):
    i = s.find(": ")
    e = s.find(" = ", i if i >= 0 else 0)
    if e < 0:
        i, e = -1, s.find(" = ")
    if e < 0:
        raise ValueError("ไม่มีเครื่องหมายเท่ากับ: " + s)
    rest, _, note = s[e + 3:].partition(" · ")
    val, _, unit = rest.partition(" ")
    return {"label": s[:i] if i >= 0 else "", "expr": s[i + 2 if i >= 0 else 0:e], "val": float(val), "unit": unit, "note": note}


def value(expr):
    t = expr.replace("ปัดขึ้น(", "§(").replace("π", "¶")
    t = WORD.sub("", t).replace("×", "*").replace("−", "-")
    if not OK.match(t.replace("§", "").replace("¶", "1")):
        raise ValueError("นิพจน์มีตัวอักษรที่คำนวณไม่ได้: " + expr)
    return float(eval(t.replace("§", "CEIL").replace("¶", "PI"), {"__builtins__": {}}, {"CEIL": lambda v: math.ceil(v - 1e-9), "PI": math.pi}))


def total(lines):
    """ผลรวมตามสูตรของบรรทัดชุดหนึ่ง (มีบรรทัด "รวม" = ใช้บรรทัดนั้น)"""
    ps = [split(s) for s in lines]
    last = [p for p in ps if p["label"] == "รวม"]
    return sum(value(p["expr"]) for p in (last or ps))


# ------------------------------------------------------------------ รูปหลายเหลี่ยม → ผลรวมสี่เหลี่ยม/คางหมู
def _loops(poly):
    """แยกรูปที่เจาะช่องด้วยเส้นเชื่อม (keyhole) เป็นวงปิดย่อย"""
    st, out = [], []
    for p in poly:
        k = next((i for i, q in enumerate(st) if abs(q[0] - p[0]) < 1e-6 and abs(q[1] - p[1]) < 1e-6), -1)
        if k >= 0:
            out.append(st[k:])
            st = st[:k]
        st.append(p)
    out.append(st)
    return [l for l in out if len(l) > 2]


def _signed(l):
    s = 0.0
    for i, p in enumerate(l):
        q = l[(i + 1) % len(l)]
        s += p[0] * q[1] - q[0] * p[1]
    return s / 2


def _strips(l, a):
    """ตัดเป็นแถบตามแกน a (0 = x, 1 = y): [(กว้างต้น, กว้างปลาย, สูง)]"""
    b = 1 - a
    cs = []
    for v in sorted(p[a] for p in l):
        if not cs or v - cs[-1] > 1e-6:
            cs.append(v)
    out, prev = [], {}
    for lo, hi in zip(cs, cs[1:]):
        mid, xs = (lo + hi) / 2, []
        for i, p in enumerate(l):
            q = l[(i + 1) % len(l)]
            if (p[a] < mid) != (q[a] < mid):
                at = lambda t: p[b] + (q[b] - p[b]) * (t - p[a]) / (q[a] - p[a])
                xs.append((at(mid), at(lo), at(hi)))
        xs.sort()
        cur = {}
        for i in range(0, len(xs) - 1, 2):
            u, w = xs[i], xs[i + 1]
            w0, w1 = w[1] - u[1], w[2] - u[2]
            key = (n(u[1]), n(u[2]), n(w[1]), n(w[2]))
            if n(u[1]) == n(u[2]) and n(w[1]) == n(w[2]) and key in prev:   # สี่เหลี่ยมต่อแถบเดิม
                k = prev[key]
                out[k][2] += hi - lo
            else:
                k = len(out)
                out.append([w0, w1, hi - lo])
            cur[key] = k
        prev = cur
    return out


def poly(p):
    """(นิพจน์พื้นที่, จำนวนพจน์)"""
    ls = _loops(p)
    ls.sort(key=lambda l: -abs(_signed(l)))
    if not ls:
        return "0", 1
    s0, out, cnt = _signed(ls[0]), "", 0
    for i, l in enumerate(ls):
        A = _signed(l)
        if abs(A) < 5e-5:
            continue
        sx, sy = _strips(l, 0), _strips(l, 1)
        st = sx if len(sx) < len(sy) else sy
        if len(st) > 6:
            e, k = f"รูปหลายเหลี่ยมตามพิกัด {n(abs(A))}", 1
        else:
            e = " + ".join(f"{n(w0)} × {n(h)}" if n(w0) == n(w1) else f"({n(w0)} + {n(w1)}) / 2 × {n(h)}" for w0, w1, h in st)
            k = len(st)
        if i:
            neg = (A > 0) != (s0 > 0)
            out += (" − ช่อง " if neg else " + ") + (f"({e})" if neg and k > 1 else e)
        else:
            out = e
        cnt += k
    return out, cnt


def par(e, k):
    return f"({e})" if k > 1 else e


def perim(p):
    d = [n(math.hypot(p[(i + 1) % len(p)][0] - q[0], p[(i + 1) % len(p)][1] - q[1])) for i, q in enumerate(p)]
    if len(d) == 4 and d[0] == d[2] and d[1] == d[3]:
        return f"2 × ({d[0]} + {d[1]})"
    return "(" + " + ".join(x for x in d if x != "0") + ")"


def path(pts):
    d = [n(math.dist(a, b)) for a, b in zip(pts, pts[1:])]
    return " + ".join(x for x in d if x != "0") or "0"


# ------------------------------------------------------------------ งานผิว
def _opening_h(w, o, t, z0, z1):
    """ช่วงสูงของช่องเปิดที่อยู่ในผิว [z0, z1]"""
    b = w["bottom"] + (t.get("sill") or 0) if o.get("sill") is None else w["bottom"] + o["sill"]
    return min(b + t["h"], z1) - max(b, z0)


def _fin_cands(f, m):
    """นิพจน์ที่เป็นไปได้ของงานผิว 1 ชิ้น: [[(ป้าย, นิพจน์)]] — ตัวแรกที่ผลตรงปริมาณในโมเดลถูกใช้"""
    out = []
    x = (m.get("qty_calc") or {}).get(f["id"])
    if x:
        out.append([("", x)])
    w = next((w for w in m.get("walls", []) if w["id"] == f.get("wall")), None)
    sl, rp = f.get("slope"), f.get("ramp")
    ks = [""]
    if sl and sl.get("dz"):
        ks.append(f" × ตัวคูณแนวเอียง {n(math.hypot(1, sl['dz']), 6)}")
    base = None
    if f.get("rects"):
        r = [f"{n(abs(r[2] - r[0]))} × {n(abs(r[3] - r[1]))}" for r in f["rects"]]
        base = (" + ".join(r), len(r))
    elif f.get("polygon"):
        e, k = poly(f["polygon"])
        for h in f.get("holes", []):
            he, hk = poly(h)
            e, k = f"{e} − ช่อง {par(he, hk)}", k + 1
        base = (e, k)
        if rp and rp.get("dir"):
            a = 0 if "X" in rp["dir"] else 1
            cs = [p[a] for p in f["polygon"]]
            run = max(cs) - min(cs)
            if run > 0:
                ks.append(f" × ตัวคูณแนวเอียง {n(math.hypot(1, (rp['high'] - rp['low']) / run), 6)}")
    if base:
        for k in ks:
            out.append([("", par(*base) + k if k else base[0])])
    if f.get("faces"):
        ls = [("", f"กว้าง {n(math.dist(c['p'][0], c['p'][1]))} × สูง {n(c['z'][1] - c['z'][0])}") for c in f["faces"]]
        for h in f.get("heads", []):
            o = next((o for o in m.get("openings", []) if o["id"] == h["opening"]), None)
            t = (m.get("opening_types") or {}).get((o or {}).get("type"))
            if t and w:
                ls.append(("ท้องหัวช่อง", f"{n(t['w'])} × หนาผนัง {n(w['t'])}"))
        out.append(ls)
    if f.get("u") and f.get("height"):
        g = f"ยาว {n(f['u'][1] - f['u'][0])} × สูง {n(f['height'])}"
        if w:
            ops = []
            for o in m.get("openings", []):
                t = (m.get("opening_types") or {}).get(o["type"])
                if o["wall"] != w["id"] or not t:
                    continue
                a0, a1 = max(o["at"] - t["w"] / 2, f["u"][0]), min(o["at"] + t["w"] / 2, f["u"][1])
                b0, b1 = max(o["at"], f["u"][0]), min(o["at"] + t["w"], f["u"][1])
                ops.append((a1 - a0, b1 - b0, _opening_h(w, o, t, w["top"] - f["height"], w["top"]), t))
            for k in (0, 1):
                e = "".join(f" − ช่องเปิด {n(o[k])} × {n(o[2])}" for o in ops if o[k] > 1e-6 and o[2] > 1e-6)
                if e:
                    out.append([("", g + e)])
            e = "".join(f" − ช่องเปิด {n(o[3]['w'])} × {n(o[3]['h'])}" for o in ops)
            if e:
                out.append([("", g + e)])
        out.append([("", g)])
        if w:
            out.append([("", f"ยาว {n(f['u'][1] - f['u'][0])} × (ข้าง {n(f['height'])} + ครึ่งหลังคัน {n(w['t'])} / 2)")])
    if w:
        L = sum(math.dist(a, b) for a, b in zip(w["path"], w["path"][1:]))
        out.append([("", f"ยาว {n(L)} × สูง {n(f.get('height') or w['top'] - w['bottom'])}")])
    pts = f.get("polygon") or [p for r in f.get("rects") or [] for p in (r[:2], r[2:])]
    if pts:   # งานคิดเป็นเมตร (เคาน์เตอร์): ด้านยาวของรูป
        d = [max(p[a] for p in pts) - min(p[a] for p in pts) for a in (0, 1)]
        out.append([("", f"ยาว {n(max(d))}")])
    return out


def fin_lines(f, q, unit, m):
    for c in _fin_cands(f, m):
        try:
            v = [value(e) for _, e in c]
        except (ValueError, ZeroDivisionError, SyntaxError):
            continue
        if abs(sum(v) - q) <= (0.0055 if unit == "ม." else 0.0016):
            return [line(lb, e, x, unit) for (lb, e), x in zip(c, v)]
    return [line("ปริมาณที่ระบุในโมเดล", n(q), q, unit)]


def wall_side_lines(w, sd, q, m, pieces=None, what="ฉาบ"):
    """พื้นที่ฉาบ/ทาสีที่ระบุรายด้านของผนัง → สูตรของผิวแต่ละผืนที่คิดที่ผนังนี้ (pieces = [(ชิ้นงานผิว)] · ไม่ส่ง = counted_by wall)"""
    ps = pieces if pieces is not None else [f for f in m.get("finishes", []) if f.get("counted_by") == "wall" and f.get("wall") == w["id"]]
    th = {"int": "ภายใน", "ext": "ภายนอก"}
    for sel in ([f for f in ps if th[sd] in (f.get("spec") or "")], ps):
        if sel and abs(sum(f.get("qty") or 0 for f in sel) - q) <= 0.0016:
            return [s for f in sel for s in fin_lines(f, f["qty"], "ตร.ม.", m)]
    return [line(f"พื้นที่{what}ที่ระบุในโมเดล", n(q), q, "ตร.ม.")]

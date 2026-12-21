#!/usr/bin/env python3
"""เทสสูตรคำนวณปริมาณ (22 ธ.ค. 2569): ทุกแถว (ยกเว้นงานนับชิ้น) มีสูตรครบทุกชิ้น · คำนวณซ้ำจากข้อความสูตรได้เท่ารายชิ้น · รวมทั้งแถว × เผื่อ = ปริมาณใน BOQ

  python3 tools/test_qcalc.py examples/t12/t12.bm.json [โมเดลอื่น …] [-v]
"""
import json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import qcalc as Q, takeoff  # noqa: E402

JS = ("const Q=require(process.argv[1]);let s='';process.stdin.on('data',d=>s+=d).on('end',()=>process.stdout.write(JSON.stringify("
      "JSON.parse(s).map(l=>{try{return Q.value(Q.split(l).expr)}catch(e){return String(e)}}))))")


def check(path, verbose=False, strict=True):
    m = json.load(open(path, encoding="utf-8"))
    items, _, _ = takeoff.run(m, ((m.get("quantities") or {}).get("settings")) or None)
    bad, soft, lines, nrow, ncount = [], [], [], 0, 0
    for r in items:
        if r["unit"] in Q.COUNT_UNITS:
            ncount += 1
            continue
        nrow += 1
        k, calc = r["key"][:46], r.get("calc") or {}
        tot = 0.0
        for src, q in (r.get("by_src") or {}).items():
            ls = calc.get(src)
            if not ls:
                if not r.get("calc_sum"):
                    bad.append(f"{k}: ไม่มีสูตรของ {src}")
                continue
            lines += ls
            ps = [Q.split(x) for x in ls]
            for x, p in zip(ls, ps):
                v = Q.value(p["expr"])
                if abs(v - p["val"]) > 0.0006 + 2e-4 * abs(v):
                    bad.append(f"{k} {src}: ค่าในบรรทัดไม่ตรงนิพจน์ {v:.4f} · {x}")
            if ps[-1]["label"] == "รวม":   # เหล็กเสริม: เมตรทุกบรรทัด = เมตรในบรรทัดรวม
                L = sum(Q.value(p["expr"]) for p in ps[:-1])
                Lr = Q.value(ps[-1]["expr"].split(" × (")[0])
                if abs(L - Lr) > 0.002 * max(1, len(ps)):
                    bad.append(f"{k} {src}: ยาวรวม {L:.3f} ≠ {Lr:.3f}")
            v = Q.total(ls)
            tot += v
            if abs(v - q) > max(0.004, 3e-4 * abs(q)):
                bad.append(f"{k} {src}: สูตรได้ {v:.4f} แต่ปริมาณ {q}")
            if any("ระบุในโมเดล" in p["label"] for p in ps):
                soft.append(f"{k} {src}: {ls[0]}")
        if r.get("calc_sum"):
            lines += r["calc_sum"]
            tot = Q.total(r["calc_sum"])
        w = tot * (1 + r["waste"])
        import math
        qty = math.ceil(round(w, 3)) if r["unit"] == "ต้น" else takeoff.r2(w)
        if abs(qty - r["qty"]) > 1e-9:
            (bad if abs(qty - r["qty"]) > 0.0101 else soft).append(f"{k}: รวมตามสูตร {qty:.2f} ≠ BOQ {r['qty']:.2f}")
    out = subprocess.run(["node", "-e", JS, os.path.abspath(os.path.join(HERE, "..", "lib", "qcalc.js"))], input=json.dumps(lines), capture_output=True, text=True, check=True)
    for x, v in zip(lines, json.loads(out.stdout)):
        if not isinstance(v, (int, float)) or abs(v - Q.value(Q.split(x)["expr"])) > 1e-9:
            bad.append(f"เว็บคำนวณไม่ตรง Python ({v}): {x}")
    if strict:
        bad += soft
    for b in bad[:40]:
        print("FAIL", b)
    if verbose or not strict:
        for b in soft[:20]:
            print("  หมายเหตุ", b)
    print(f"{'FAIL' if bad else 'PASS'} {os.path.basename(path)}: {nrow} แถวมีสูตร {len(lines)} บรรทัด (งานนับชิ้น {ncount} แถวไม่ใส่สูตร)" + (f" · ไม่ผ่าน {len(bad)}" if bad else ""))
    return not bad


if __name__ == "__main__":
    a = [x for x in sys.argv[1:] if not x.startswith("-")] or [os.path.join(HERE, "..", "examples", "t12", "t12.bm.json")]
    ok = all([check(p, "-v" in sys.argv, "--soft" not in sys.argv) for p in a])
    sys.exit(0 if ok else 1)

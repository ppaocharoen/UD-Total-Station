"""เทสชิ้นงานที่มีรูปทรงในตัว (v10.34): of ไม่คิดซ้ำ · เครื่องเรือน/สวนไม่เข้าปริมาณจนกว่าจะเลือก · รูปทรงไม่เปลี่ยนปริมาณ
รัน: python3 tools/test_place.py
"""
import copy, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import takeoff  # noqa: E402
from validate import validate  # noqa: E402

BASE = json.load(open(os.path.join(HERE, "..", "examples", "sample-building.bm.json"), encoding="utf-8"))
BOX = [{"shape": "solid", "mat": "trim", "box": [[0, 0, 0, 1, 1, 1]]}]
fails = 0


def rows(add, include=None):
    m = copy.deepcopy(BASE)
    m.setdefault("finishes", []).extend(dict(kind="other", status="assumed", place=BOX, **f) for f in add)
    if include:
        m["meta"]["qty_include"] = include
    errs = validate(m)["errors"]
    return {r["key"]: (r["qty"], r["unit"]) for r in takeoff.run(m, None)[0]}, errs


def chk(ok, msg):
    global fails
    print(("PASS " if ok else "FAIL ") + msg)
    fails += not ok


b, _ = rows([])
A = dict(id="AR-1", spec="บัวทดสอบ", qty=5.2, unit="ม.")
O = dict(id="LK-1", spec="รูปทรงของโคม", of="X-1")
F = dict(id="FU-1", spec="โต๊ะทดสอบ", qty=1, unit="ชุด", cat="furniture")
G = dict(id="GD-1", spec="ไม้ทดสอบ", qty=3, unit="กอ", cat="landscape")
r, e = rows([A, O, F, G])
new = {k: v for k, v in r.items() if k not in b}
chk(not e, "ผ่านตัวตรวจรูปแบบ " + str(e[:2]))
chk(all(r.get(k) == v for k, v in b.items()), "ปริมาณเดิมไม่เปลี่ยน")
chk(list(new.values()) == [(5.2, "ม.")], "เพิ่มเฉพาะชิ้นงานก่อสร้าง " + str(new))
r, e = rows([A, O, F, G], ["furniture"])
chk(len(r) == len(b) + 2 and not e, "เลือกรวมเครื่องเรือนแล้วเพิ่มเฉพาะเครื่องเรือน")
sys.exit(1 if fails else 0)

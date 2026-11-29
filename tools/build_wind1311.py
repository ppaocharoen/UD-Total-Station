"""สร้าง lib/wind1311_data.js จาก tools/wind_1311.json (ตาราง ค มยผ.1311-50) — ห้ามแก้ไฟล์ js มือ
เก็บเฉพาะที่หน้าออกแบบอย่างง่ายใช้: หลังคาโครงหลัก (โซน 2 2E 3 3E ทุก load case) · ค-4 · องค์อาคารย่อยหลังคา (ค-5..ค-7)
ใช้: python3 tools/build_wind1311.py [ไฟล์ KB wind_1311_appC.json — ถ้าให้ จะคัดตาราง ค-5..ค-7 เข้า tools/wind_1311.json ด้วย]"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(HERE, "wind_1311.json")
d = json.load(open(src, encoding="utf-8"))
if len(sys.argv) > 1:
    kb = json.load(open(sys.argv[1], encoding="utf-8"))
    d["appC_comp"] = {k: {r: kb[k][r] for r in ("roof_0_7", "roof_7_27", "roof_27_45")} for k in ("C5_case1", "C6_case2", "C7_case3")}
    d["_about"] = d["_about"].rstrip() + " · appC_comp = ตาราง ค-5..ค-7 (องค์อาคารย่อย ส่วนหลังคา) [แรงดันบวก, แรงดูดลบ] ตามพื้นที่รับลม"
    json.dump(d, open(src, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
main = {}
for tab, rows_by_v in d["appC"].items():
    main[tab] = {v: [{"slope": r["slope"], "lc": r["load_case"], **{z: r[z] for z in ("2", "2E", "3", "3E")}} for r in rows] for v, rows in rows_by_v.items()}
out = {"main": main, "ce": d["appC_meta"]["C4_height_factor"], "comp": d["appC_comp"],
       "src": d["appC_meta"]["source"], "basis": d["appC_meta"]["basis"]}
js = ("/*! wind1311_data.js — ตารางแรงลมสำเร็จรูป มยผ.1311-50 ภาคผนวก ค (สร้างโดย tools/build_wind1311.py — ห้ามแก้มือ)\n"
      " * หน่วย กก./ตร.ม. · ฐาน h 10 ม. ภูมิประเทศ A Iw 1 · ค่า + = ดันเข้าหาผิว − = ดูดออก */\n"
      "(function (root) { const D = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) +
      ";\n  if (typeof module === 'object' && module.exports) module.exports = D; else root.Wind1311Data = D;\n})(typeof self !== 'undefined' ? self : this);\n")
open(os.path.join(HERE, "..", "lib", "wind1311_data.js"), "w", encoding="utf-8").write(js)
print("ok", len(js))

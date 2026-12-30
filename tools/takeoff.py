#!/usr/bin/env python3
"""ถอดปริมาณจาก .bm.json ตามหลักเกณฑ์การคำนวณราคากลางงานก่อสร้างอาคาร 2569

    python tools/takeoff.py <โครงการ>.bm.json [--write] [--price-map tools/price_map.json] [--csv out.csv]

กฎที่ใช้ (ดู _claude_kb/takeoff_rules_2569.md):
  - วัดตามแบบในแนวเส้นตรง ไม่คิดระยะทาบ แล้วคูณ % เผื่อตามที่เล่มกำหนด
  - รายการที่ราคาเป็นวัสดุมวลรวม (มีเผื่อในสูตรแล้ว) ส่งปริมาณสุทธิ ไม่เผื่อซ้ำ
  - ปริมาณแต่ละแถวปัดทศนิยม 2 ตำแหน่ง (จำนวนนับเป็นจำนวนเต็ม) ชิ้นส่วนย่อยไม่ปัด
  - คอนกรีตคาน = ช่วงสุทธิระหว่างหน้าเสา × b × (h − พื้นที่วางบนคาน); เสาวัดเต็มความสูง
  - ผนังใช้พิกัดจริง หักส่วนที่ชนเสา หักช่องเปิด
--write  เขียนผลลง quantities ในไฟล์ (พร้อม model_hash ปัจจุบัน)
"""
import argparse, csv, json, math, os, re, sys
from collections import OrderedDict, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from validate import qty_hash, qty_base_hash, design_hash  # noqa: E402
from roofgeom import roof_planes, plane_lines, poly_area3, v_len, v_sub, curved_len, curved_purlins, curved_arc  # noqa: E402


import qcalc as Q  # noqa: E402  (บรรทัดวิธีคิดที่คำนวณซ้ำได้)
from qcalc import n as N, line as LN  # noqa: E402


def roof_edges(rf, planes):
    """ความยาว สัน / ตะเข้สัน / ตะเข้ราง จากขอบที่ระนาบสองแผ่นต่างทิศใช้ร่วมกัน (พิกัด [x, สูง, y])
    custom: ขอบภายในระนาบเดียวกัน (ชิ้นที่แตกเพื่อให้นูน) ไม่นับ · ตะเข้ราง = ขอบเว้า (ระนาบหนึ่งต่ำกว่าส่วนขยายของอีกระนาบ)"""
    def nrm(p):
        a, b, c = p[0], p[1], p[2]
        u = [b[i] - a[i] for i in range(3)]; v = [c[i] - a[i] for i in range(3)]
        n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
        L = math.sqrt(sum(x * x for x in n)) or 1
        n = [x / L for x in n]
        return [-x for x in n] if n[1] < 0 else n
    def h_at(p, n, x, y):   # ความสูงของส่วนขยายระนาบ p ที่ (x, y)
        a = p[0]
        return a[1] - (n[0] * (x - a[0]) + n[2] * (y - a[2])) / n[1] if abs(n[1]) > 1e-9 else a[1]
    ns = [nrm(p) for p in planes]
    edges = defaultdict(list)
    for k, p in enumerate(planes):
        for i in range(len(p)):
            a = tuple(round(v, 3) for v in p[i]); b = tuple(round(v, 3) for v in p[(i + 1) % len(p)])
            edges[tuple(sorted([a, b]))].append(k)
    ridge = hip = valley = 0.0
    for (a, b), ks in edges.items():
        if len(ks) < 2:
            continue
        i, j = ks[0], ks[1]
        if sum(x * y for x, y in zip(ns[i], ns[j])) > 0.9999:
            continue   # ระนาบเดียวกัน
        L = v_len(v_sub(list(a), list(b)))
        if abs(a[1] - b[1]) < 1e-3:
            ridge += L; continue
        cx = sum(q[0] for q in planes[i]) / len(planes[i]); cy = sum(q[2] for q in planes[i]) / len(planes[i])
        hi = sum(q[1] for q in planes[i]) / len(planes[i])
        if h_at(planes[j], ns[j], cx, cy) > hi + 1e-6:
            hip += L
        else:
            valley += L
    return ridge, hip, valley

DEFAULTS = {
    "cover": 0.025,       # ระยะหุ้มสำหรับความยาวปลอก/เหล็กฐานราก (ม.)
    "lean_thk": 0.05,     # คอนกรีตหยาบใต้ฐานราก (ม.)
    "sand_thk": 0.05,     # ทรายรองใต้ฐานราก (ม.)
    "sand_waste": 0.25,   # ทรายบดอัดด้วยแรงคน
    "excav_waste": 0.30,  # ขุดดินลึก ≤ 2 ม.
    "excav_deep": 2.0,
    "excav_deep_margin": 0.50,
    "tie_wire_per_ton": 30.0,
    "props_per_m_beam": 1.5,
    "props_per_m2_slab": 1.5,
    "steel_piece_len": 6.0,
    "lintel_extra": 0.30, # ทับหลัง/เสาเอ็นรอบช่องเปิด ยื่นเลยขอบข้างละ (ม.)
    # งานระบบ (หลักเกณฑ์ 2569 ข้อ 4.3–4.4; ช่วงที่เล่มให้ใช้ค่าต่ำตามที่ Earth เลือก) — เผื่อยาว + เบ็ดเตล็ด รวมแบบบวก
    "pipe_waste": 0.10,               # ท่อประปา/ระบายน้ำ 10%
    "branch_conduit_waste": 0.15,     # ท่อร้อยสาย เผื่อยาว 15% (เบ็ดเตล็ด 15% แยกเป็นแถว % ของค่าวัสดุ — Earth 22 พ.ย. 2569)
    "branch_wire_waste": 0.15,        # สายไฟ เผื่อยาว 15% (เบ็ดเตล็ด 5% แยกเป็นแถว % ของค่าวัสดุ)
    "misc_conduit_pct": 0.15,         # หลักเกณฑ์ 4.4 งานเบ็ดเตล็ดท่อร้อยสาย (ค่าต่ำสุด) — ไม่มีค่าแรง
    "misc_wire_pct": 0.05,            # หลักเกณฑ์ 4.4 งานเบ็ดเตล็ดสายไฟ (ค่าต่ำสุด) — ไม่มีค่าแรง
    "pipe_test": False,               # แถวทดสอบ ทำความสะอาด ทาสีท่อ: ค่าตั้งต้น "ไม่มี" (เปิดในข้อมูลโครงการบนเว็บ — Earth 22 พ.ย. 2569)
    "drain_run_depth": 0.30,          # ท่อระบายน้ำเดินใต้ระดับดิน (ม.) ตอนประมาณแนวท่อ
    "cw_run_depth": 0.20,             # ท่อประปาเดินใต้ระดับดิน (ม.) ตอนประมาณแนวท่อ
}
# % เผื่อเหล็กเสริมตามขนาด (หลักเกณฑ์ 2569 ข้อ 4.1 (4))
REBAR_WASTE = {6: 0.05, 9: 0.07, 10: 0.07, 12: 0.09, 15: 0.11, 16: 0.11, 19: 0.13, 20: 0.13,
               22: 0.15, 25: 0.15, 28: 0.15, 32: 0.15}
POINT_NAME = {"light": "ดวงโคม", "lamp": "โคมไฟ", "switch": "สวิตช์", "outlet": "เต้ารับ", "ac": "เครื่องปรับอากาศ",
              "heater": "เครื่องทำน้ำอุ่น", "fan": "พัดลมระบายอากาศ", "tv": "เต้ารับทีวี", "data": "เต้ารับสื่อสาร",
              "bell": "กริ่ง", "pump": "ปั๊มน้ำ"}
WORK_NAME = {"septic": "งานถังบำบัด"}   # กลุ่มงานที่แยกแถว (ชิ้นในโมเดลระบุ work)
EQUIP_NAME = {"septic_tank": "ถังบำบัดน้ำเสียสำเร็จรูป", "grease_trap": "ถังดักไขมัน", "water_tank": "ถังเก็บน้ำ", "pump": "เครื่องสูบน้ำ",
              "meter": "มาตรวัดน้ำ", "manhole": "บ่อพัก", "gate_valve": "ประตูน้ำ", "check_valve": "ประตูน้ำกันกลับ", "soak_pit": "บ่อซึม"}
FIXTURE_NAME = {"wc": "โถส้วมชักโครก", "lavatory": "อ่างล้างหน้า", "sink": "ซิงค์ล้างจาน", "shower": "ชุดฝักบัว",
                "floor_drain": "ตะแกรงระบายน้ำพื้น (FD)", "faucet": "ก๊อกน้ำ", "spray": "สายฉีดชำระ",
                "water_heater": "เครื่องทำน้ำอุ่น", "washer": "จุดเครื่องซักผ้า", "urinal": "โถปัสสาวะชาย"}
# งานผิวที่ไม่อยู่งานปูพื้น/บุผนัง (Earth 22 พ.ย. 2569) — ตรงกับ lib/matlib.js finishTask
FIN_ROOF_RE = re.compile(r"แฟลช|flashing|เชิงชาย|ปั้นลม|ตะเข้ราง|ครอบ", re.I)
FIN_CAST_RE = re.compile(r"คอนกรีต\S*ผิว\S*ขัด|ผิวขัด(หยาบ|มัน|เรียบ)")
SEP_CATS = {"furniture": "เครื่องเรือน", "landscape": "งานภูมิทัศน์"}
# อุปกรณ์ประกอบสุขภัณฑ์ (Earth 22 พ.ย. 2569): นับตามจำนวนสุขภัณฑ์ · (ชนิด, คีย์, ชื่อ, เงื่อนไข) — เงื่อนไข None = ทุกตัว, "re:<คำ>" = สเปกมีคำนั้น, "wall" = ไม่ใช่ติดเคาน์เตอร์
FIXTURE_ACC = {
    "wc": [("gasket", "ประเก็นยางกันกลิ่นโถส้วม", None)],
    "lavatory": [("supply_hose", "สายน้ำดีอ่างล้างหน้า", None), ("stop_valve", 'สต๊อปวาล์ว 1/2"', None),
                 ("lav_waste", "ท่อน้ำทิ้งอ่างล้างหน้า", ("wall", r"พร้อม[^,]*ท่อน้ำทิ้ง"))],
    "spray": [("stop_valve", 'สต๊อปวาล์ว 1/2"', None)],
    "urinal": [("flush_valve", "ฟลัชวาล์วโถปัสสาวะ", ("any", r"ฟลัชวาล์ว"))],
}
# % ของค่าท่อ ตาม ว480 (ตกลงกับ Earth 18 ต.ค. 2569): ข้อต่อ / เหล็กยึด / ทดสอบ-ทำความสะอาด-ทาสีสัญลักษณ์ ค่าแรง 30% ของค่าวัสดุ
PIPE_PCT = {"SN-3.7": {"name": "PVC ระบายน้ำ", "fit": 0.4, "sup": 0.3, "test": 0.1},
            "SN-3.8": {"name": "PVC ประปา", "fit": 0.5, "sup": 0.3, "test": 0.1},
            "SN-3.10": {"name": "PP-R/PB/HDPE ประปา", "fit": 0.5, "sup": 0.2, "test": 0.1}}
PIPE_PCT_CODES = {"SN-3.7": ("g/h", "i/j", "k/l"), "SN-3.8": ("k/l", "m/n", "o/p"), "SN-3.10": ("k/l", "m/n", "o/p")}
# ท่อ PP-R เรียกขนาดเป็น มม. (Earth 21 พ.ย. 2569) — คีย์แถว/ผูกค่าแรงยังใช้ขนาดนิ้วในโมเดล
PPR_MM = {0.5: 20, 0.75: 25, 1.0: 32, 1.25: 40, 1.5: 50, 2.0: 63}
# สายหลายแกน (Earth 21 พ.ย. 2569): 1 เส้นต่อวงจร จำนวนแกน = จำนวนสาย · ยาว = ความยาวท่อ (สายแกนเดียว = ความยาวท่อ × จำนวนสาย)
CABLE_RE = re.compile(r"VCT|NYY", re.I)


def dia_in(s):
    """'1/2"' → 0.5 · '1 1/2"' → 1.5 · ไม่ใช่นิ้ว → None"""
    m = re.match(r'^\s*(\d+)?\s*(?:(\d+)/(\d+))?\s*(?:"|”|นิ้ว)\s*$', str(s or ""))
    if not m or not (m.group(1) or m.group(2)):
        return None
    return (int(m.group(1) or 0)) + (int(m.group(2)) / int(m.group(3)) if m.group(2) else 0)


def pipe_dia_label(mat, dia):
    """ชื่อขนาดท่อในรายการ: PP-R ใช้ มม. ตามตารางเทียบ (ไม่มีในตาราง = นิ้วเดิม)"""
    if re.search(r"PP-?R", mat or "", re.I):
        mm = PPR_MM.get(dia_in(dia))
        if mm:
            return f"{mm} มม."
    return dia


RB_SIZES = {6, 9}   # ปลอก/เหล็กกลม (SR24); ขนาดอื่นถือเป็นข้ออ้อย SD40 ตามข้อตกลง


def rkey_dia(k):
    """คีย์เหล็กใน rebar_len: ตัวเลข Ø (ชนิดตามค่าตั้งต้น) หรือ 'RB12' / 'DB9' (ชนิดที่แบบระบุ)"""
    return int(k[2:]) if isinstance(k, str) else k
WALL_NAME = {"brick_mon": "ผนังก่ออิฐมอญครึ่งแผ่น", "brick_mon_full": "ผนังก่ออิฐมอญเต็มแผ่น", "aac": "ผนังก่ออิฐมวลเบา",
             "block": "ผนังก่อคอนกรีตบล็อก", "block_07": "ผนังก่อคอนกรีตบล็อก 7 ซม.", "gypsum": "ผนังเบายิปซัมบอร์ด",
             "precast_panel": "ผนังสำเร็จรูป", "rc": "ผนัง คสล.", "other": "ผนัง"}
WALL_PATT_NAME = {"vent_block": "ผนังบล็อกช่องลม", "glass_block": "ผนังบล็อกแก้ว"}   # ผนัง kind block ที่มี look.pattern
SHEET_DEFAULT = {"cover": 0.76, "max_len": 15.0}   # เมทัลชีทมาตรฐาน: หน้ากว้างปิดจริง 0.76 ม. · ยาวสูงสุดต่อแผ่น 15–20 ม. (Earth 11 พ.ย.)


def sheet_layout(pl, sh):
    """จำนวนแผ่นลอนของระนาบหลังคา: (จำนวนแผ่นตามกว้าง, ความยาวตามลาด, จำนวนช่วงตามยาว)"""
    a, b = v_sub(pl[1], pl[0]), v_sub(pl[2], pl[0])
    n = (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
    h = math.hypot(n[0], n[1])
    if h < 1e-9:   # ระนาบราบ: วางตามด้านยาว
        xs, ys = [p[0] for p in pl], [p[1] for p in pl]
        w, ln = sorted((max(xs) - min(xs), max(ys) - min(ys)))
    else:
        u = (-n[1] / h, n[0] / h, 0.0)                    # แนวราบในระนาบ (ขนานชายคา)
        L = v_len(n); nn = tuple(c / L for c in n)
        v = (nn[1] * u[2] - nn[2] * u[1], nn[2] * u[0] - nn[0] * u[2], nn[0] * u[1] - nn[1] * u[0])   # แนวลาด
        us = [sum(p[i] * u[i] for i in range(3)) for p in pl]; vs = [sum(p[i] * v[i] for i in range(3)) for p in pl]
        w, ln = max(us) - min(us), max(vs) - min(vs)
    return (int(math.ceil(w / sh["cover"] - 1e-6)), ln, max(1, int(math.ceil(ln / sh["max_len"] - 1e-6))))


COVER_NAME = {"metal_sheet": "เมทัลชีท", "cpac_tile": "กระเบื้องคอนกรีต", "ceramic_tile": "กระเบื้องเซรามิก",
              "fibre_cement": "กระเบื้องไฟเบอร์ซีเมนต์ลอนคู่", "shingle": "แผ่นชิงเกิ้ล", "upvc": "UPVC",
              "polycarbonate": "โพลีคาร์บอเนต", "concrete_deck": "พื้น คสล. (ดาดฟ้า)"}
GROUPS = OrderedDict([
    ("1.1.0", "งานรื้อถอน"),
    ("1.1.2", "งานขุดดิน"), ("1.1.3", "งานถมคืน"), ("1.1.4", "งานวัสดุรองฐานราก"),
    ("1.1.5", "งานเสาเข็มคอนกรีตอัดแรง"), ("1.1.7", "งานไม้แบบหล่อคอนกรีต"), ("1.1.9", "งานเหล็กเสริมคอนกรีต"),
    ("1.1.10", "งานโครงสร้างเหล็กรูปพรรณ"), ("1.1.12", "งานคอนกรีต"), ("1.1.16", "งานพื้นคอนกรีตสำเร็จรูป"),
    ("1.1.19", "งานโครงหลังคา"),
    ("1.2.1", "งานหลังคา"), ("1.2.2", "งานฝ้าเพดาน"), ("1.2.3", "งานผนัง"), ("1.2.4", "งานฉาบปูน"),
    ("1.2.5", "งานวัสดุผิวพื้นและผนัง"), ("1.2.6", "งานประตู-หน้าต่าง"), ("1.2.7", "งานทาสี"),
    ("1.3", "งานระบบประปา สุขาภิบาล และป้องกันอัคคีภัย"), ("1.4", "งานระบบไฟฟ้าและสื่อสาร"),
])


def kg_per_m(d):
    return d * d / 162.0


def r2(x):
    """ปัดปกติ 2 ตำแหน่ง (กันเศษเลขฐานสอง)"""
    return math.copysign(math.floor(abs(x) * 100 + 0.5 + 1e-9) / 100, x)


def round_pieces(n):
    """ท่อน: เศษปัดขึ้นเป็นท่อนเต็มเสมอ (6.387 → 7) — Earth 27 พ.ย. 2569 (เดิมเศษ < 0.5 ปัดลง) · เท่ากับ UD Cost Hub takeoff-v1.js"""
    return int(math.ceil(round(n, 6)))


def dist2(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def point_in_poly(p, poly):
    x, y, inside = p[0], p[1], False
    for i in range(len(poly)):
        x1, y1 = poly[i]; x2, y2 = poly[(i + 1) % len(poly)]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def on_or_in_poly(p, poly, tol=0.02):
    """อยู่ในรูปหรือบนขอบ (คานริมพื้นถือว่าพื้นวางบนคาน)"""
    if point_in_poly(p, poly):
        return True
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]
        L = dist2(a, b)
        if L < 1e-9:
            continue
        t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L)
        if -1e-9 <= t <= 1 + 1e-9 and abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / L <= tol:
            return True
    return False


def poly_area(poly):
    return abs(sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1]
                   for i in range(len(poly)))) / 2


def poly_perim(poly):
    return sum(dist2(poly[i], poly[(i + 1) % len(poly)]) for i in range(len(poly)))


def steel_perimeter(sec, text=False):
    """เส้นรอบรูปสำหรับทาสี (ม./ม.) จากชื่อหน้าตัด มอก. หรือ dims; เหล็กแผ่นบางนับ 2 ด้าน · text = คืนนิพจน์ (วงเล็บครอบ)"""
    e = _steel_perim(sec)
    return e if text or e is None else e_val(e)


def _steel_perim(sec):
    shape, name, d = sec.get("shape"), sec.get("name", ""), sec.get("dims") or {}
    head = name.split(" ")[0]
    pair = re.match(r"^\s*2\s*C\s*-?", head)   # 2C ประกบคู่ (ปลายชนปลาย เป็นกล่องปิด) → ทาเฉพาะด้านนอก = กล่อง h × 2b (Earth 22 พ.ย. 2569)
    if pair:
        head = head[pair.end():]
    v = [Q.n(float(x) / 1000, 6) for x in re.findall(r"[\d.]+", head)]
    if pair and len(v) >= 2:
        return f"2 × ({v[0]} + 2 × {v[1]})"
    if shape == "lipped_C" and len(v) >= 3:
        return f"2 × ({v[0]} + 2 × {v[1]} + 2 × {v[2]})"
    if shape == "C" and len(v) >= 2:
        return f"2 × ({v[0]} + 2 × {v[1]})"
    if shape in ("H", "I") and len(v) >= 2:
        return f"(2 × {v[0]} + 4 × {v[1]})"
    if shape == "box" and len(v) >= 2:
        return f"2 × ({v[0]} + {v[1]})"
    if shape == "pipe" and v:
        return f"π × {v[0]}"
    if shape == "angle" and len(v) >= 2:
        return f"2 × ({v[0]} + {v[1]})"
    if d.get("h") and d.get("b"):
        return f"2 × ({Q.n(d['h'], 6)} + {Q.n(d['b'], 6)})"
    return None


e_val = Q.value


PIPE_DEFAULT = {   # ระบบ/ขนาดท่อตั้งต้นต่อสุขภัณฑ์ ตอนแบบไม่ได้เขียนแนวท่อ: [(system, dia)]
    "wc": [("soil", '4"'), ("cw", '1/2"')], "lavatory": [("waste", '2"'), ("cw", '1/2"')], "sink": [("waste", '2"'), ("cw", '1/2"')],
    "shower": [("waste", '2"'), ("cw", '1/2"')], "floor_drain": [("waste", '2"')], "urinal": [("waste", '2"'), ("cw", '1/2"')],
    "washer": [("waste", '2"'), ("cw", '1/2"')], "water_heater": [("cw", '1/2"')], "faucet": [("cw", '1/2"')], "spray": [("cw", '1/2"')],
}
SYS_NAME = {"cw": "ประปา", "hw": "น้ำร้อน", "waste": "น้ำทิ้ง", "soil": "โสโครก", "vent": "ระบายอากาศ", "rain": "น้ำฝน", "drain": "ระบายน้ำ"}
SYS_TARGET = {"cw": ("meter", "water_tank", "pump"), "soil": ("septic_tank",),
              "waste": ("grease_trap", "soak_pit", "manhole", "septic_tank")}


def bored_pile_item(p):
    """รายการเข็มเจาะ: เสาเข็มเจาะ ขนาด ศก. x.xx ม. ยาว x.xx ม. n-DBxx ปลอก RBx @ x.xx ม. n-DBxx L=x.xx ม. (ถ้ามีเดือย)"""
    dia, ln = float(p.get("size") or 0), float(p["length"])
    name, key = f"เสาเข็มเจาะ ขนาด ศก. {dia:.2f} ม. ยาว {ln:.2f} ม.", f"pile_bored_{dia:g}_{ln:g}"
    if p.get("bars"):
        n, d = p["bars"]; name += f" {int(n)}-DB{d:g}"; key += f"_{int(n)}DB{d:g}"
    if p.get("tie"):
        d, sp = p["tie"]; name += f" ปลอก RB{d:g} @ {sp:.2f} ม."; key += f"_RB{d:g}@{sp:g}"
    if p.get("dowel"):
        n, d, L = p["dowel"]; name += f" {int(n)}-DB{d:g} L={L:.2f} ม."; key += f"_{int(n)}DB{d:g}L{L:g}"
    return key, name


def open_area(t):
    """พื้นที่ช่องเปิด: สี่เหลี่ยม w×h (+ ครึ่งวงกลมด้านบนถ้าเป็นช่องโค้ง)"""
    a = t["w"] * t["h"]
    if t.get("shape") == "arch":
        a += math.pi * (t["w"] / 2) ** 2 / 2
    return a



def open_expr(t):
    e = f"{Q.n(t['w'])} × {Q.n(t['h'])}"
    return f"({e} + π × {Q.n(t['w'] / 2)} × {Q.n(t['w'] / 2)} / 2)" if t.get("shape") == "arch" else e


def wire_runs(el, sets=None):
    """ความยาวชุดสายวงจรย่อย (L N 1 ชุด) ตามแนวท่อในโมเดล — Earth 22 ธ.ค. 2569
    - ตู้ → สวิตช์/เต้ารับ/โคมที่ไม่มีสวิตช์: 1 ชุดต่อวงจร (ช่วงที่ใช้ร่วมกันนับครั้งเดียว) · คิดจากตู้จริงแม้ร้อยในท่อของวงจรอื่น
    - สวิตช์ → โคมที่คุม: สวิตช์ละ 1 ชุด ไม่หักแม้อยู่ท่อเดียวกัน · ช่วงที่มีชุดหลังสวิตช์แล้วไม่บวกสายจากตู้ซ้ำ
    คืน ({(วงจร, id แนวท่อ): ม.}, [(วงจร, จุดที่ท่อต่อไม่ถึง)]) · sets (dict) = รายละเอียด {(วงจร, id แนวท่อ): {จำนวนชุดสาย: ม.}}"""
    import heapq
    nodes, segs, G = [], [], defaultdict(list)
    def nd(p):
        for i, q in enumerate(nodes):
            if math.dist(p, q) <= 0.005: return i
        nodes.append(tuple(p)); return len(nodes) - 1
    # ท่อต่อกันเฉพาะที่ปลายท่อ (กล่อง/โคม) — จุดหักกลางท่อเป็นของท่อนั้นเอง ท่อที่วิ่งซ้อน/ตัดผ่านกันสายข้ามไม่ได้
    for r in el["conduits"]: nd(r["pts"][0]); nd(r["pts"][-1])
    n_end = len(nodes)
    for r in el["conduits"]:
        ch = []
        for p in r["pts"]:
            i = next((i for i in range(n_end) if math.dist(p, nodes[i]) <= 0.005), None)
            if i is None: nodes.append(tuple(p)); i = len(nodes) - 1
            if not ch or ch[-1] != i: ch.append(i)
        for a, b in zip(ch, ch[1:]):            # ปลายท่ออื่นมาจบกลางช่วง (สามทาง) → แบ่งช่วง
            A, B = nodes[a], nodes[b]; L = math.dist(A, B); cut = []
            if L < 1e-6: continue
            for i in range(n_end):
                t = sum((nodes[i][k] - A[k]) * (B[k] - A[k]) for k in range(3)) / (L * L)
                if i not in (a, b) and 0 < t < 1 and math.dist(nodes[i], [A[k] + t * (B[k] - A[k]) for k in range(3)]) <= 0.005: cut.append((t, i))
            c2 = [a] + [i for _, i in sorted(cut)] + [b]
            segs += [(u, v, math.dist(nodes[u], nodes[v]), r["id"]) for u, v in zip(c2, c2[1:]) if u != v]
    for i, (a, b, l, _) in enumerate(segs): G[a].append((b, l, i)); G[b].append((a, l, i))
    comp = list(range(len(nodes)))
    def root(i):
        while comp[i] != i: i = comp[i]
        return i
    for a, b, _, _ in segs: comp[root(a)] = root(b)
    gap = sorted((math.dist(nodes[i], nodes[j]), i, j) for i in range(len(nodes)) for j in range(i) if math.dist(nodes[i], nodes[j]) <= 0.12)
    for _, i, j in gap:                         # ท่อเข้ากล่องเดียวกัน (ปลายห่าง ≤ 0.12) ที่ยังไม่ต่อกัน
        if root(i) != root(j): comp[root(i)] = root(j); G[i].append((j, 0.0, None)); G[j].append((i, 0.0, None))
    def near(p, tol):
        d, i = min((math.dist(p, q), i) for i, q in enumerate(nodes)); return i if d <= tol else None
    def path(s, t):
        D, pr, h = {s: 0.0}, {}, [(0.0, s)]
        while h:
            d, u = heapq.heappop(h)
            if d > D[u]: continue
            for v, l, i in G[u]:
                if v not in D or d + l < D[v] - 1e-9: D[v] = d + l; pr[v] = (u, i); heapq.heappush(h, (d + l, v))
        if t not in D: return None
        out = set()
        while t != s: t, i = pr[t]; out.add(i)
        return out - {None}
    pts = {p["id"]: p for p in el.get("points", [])}; panels = {p["id"]: p for p in el.get("panels", [])}
    out, broken = defaultdict(float), []
    for c in el.get("circuits", []):
        if c.get("panel") not in panels: continue
        mine = [p for p in pts.values() if p.get("circuit") == c["id"]]; bad = None
        s0 = near(panels[c["panel"]]["xyz"], 0.3)
        at = {p["id"]: near(p["xyz"], 0.2) for p in mine}
        switched = {x for p in mine for x in p.get("controls") or []}
        feed, legs = set(), []
        for p in mine:
            if s0 is None or at[p["id"]] is None: bad = bad or (c["panel"] if s0 is None else p["id"]); continue
            if p["id"] not in switched:
                q = path(s0, at[p["id"]])
                if q is None: bad = bad or p["id"]
                else: feed |= q
            if p.get("controls"):
                leg = set()
                for x in p["controls"]:
                    t = at.get(x); q = path(at[p["id"]], t) if t is not None else None
                    if q is None: bad = bad or x
                    else: leg |= q
                legs.append(leg)
        if bad: broken.append((c["id"], bad)); continue
        for i in sorted(feed.union(*legs)):
            n = sum(i in g for g in legs) or 1
            out[(c["id"], segs[i][3])] += n * segs[i][2]
            if sets is not None:
                d = sets.setdefault((c["id"], segs[i][3]), {}); d[n] = d.get(n, 0.0) + segs[i][2]
    return {k: round(v, 4) for k, v in out.items()}, broken


class Takeoff:
    def __init__(self, m, settings=None):
        self.m = m
        st = dict(settings or {})
        if "misc_conduit_pct" not in st:   # ค่าที่บันทึกก่อน v7.10 รวมเบ็ดเตล็ดไว้ใน % เผื่อ (30% / 20%) → แยกเป็นแถว % แล้ว ใช้เผื่อยาว 15% ไม่ให้คิดซ้ำ
            for k, old in (("branch_conduit_waste", 0.30), ("branch_wire_waste", 0.20)):
                if abs(st.get(k, -1) - old) < 1e-9:
                    st[k] = DEFAULTS[k]
        self.s = dict(DEFAULTS, **st)
        self.items = OrderedDict()
        self.include = set(m.get("meta", {}).get("qty_include") or [])
        self.notes = []          # ข้อสมมติ / คำเตือน
        self.nodes = {n["id"]: n for n in m.get("nodes", [])}
        self.secs = {s["id"]: s for s in m.get("sections", [])}
        self.mats = {x["id"]: x for x in m.get("materials", [])}
        self.levels = {l["name"]: l["z"] for l in m.get("levels", [])}
        self.GL = self.levels.get("GL", 0.0)
        self.design = (m.get("design") or {})
        self.rebar_len = defaultdict(lambda: defaultdict(float))   # dia -> member id -> m
        self.backfill = 0.0
        self.src_task = {}
        self.src_work = {}   # ชิ้นที่อยู่ในกลุ่มงานแยกแถว (เช่น work: "septic" = งานถังบำบัด) → แยกแถวในบัญชีปริมาณ
        self.routes = []          # แนวท่อ/สายที่ระบบประมาณให้ (ใช้ตรวจ clash และแสดง 3D)
        self.rebar_calc = defaultdict(list)   # (dia, ชิ้น) -> วิธีคิดเหล็กเสริม

    # ------------------------------------------------------------ accumulate
    def add(self, code, key, name, unit, qty, src=None, waste=0.0, count=False, task=None, note=None, calc=None, work=None):
        if work in WORK_NAME:   # แยกแถวตามกลุ่มงาน: key ลงท้าย _<work> (ผูกราคาใช้ key เดิม) · ชื่อต่อท้ายชื่องาน
            key, name = f"{key}_{work}", f"{name} ({WORK_NAME[work]})"
            if src: self.src_work[src] = work
        k = f"{code}|{key}"
        it = self.items.get(k)
        if not it:
            it = self.items[k] = {"key": key, "group_code": code, "group": GROUPS.get(code, ""), "name": name,
                                  "unit": unit, "qty_net": 0.0, "waste": waste, "count": count,
                                  "from": [], "task": task, "note": note}
        if key.startswith("conc_") and "spec" not in it:   # ผูกราคาคอนกรีตตามกำลัง (ไม่ขึ้นกับชื่อวัสดุ)
            mt = self.mats.get(re.sub(r"_(retain|stair|septic)$", "", key[5:])) or {}
            if mt.get("fc"):
                it["spec"] = {"t": "conc", "fc": mt["fc"], "specimen": mt.get("specimen", "cube")}
        it["qty_net"] += qty
        if src and src not in it["from"]:
            it["from"].append(src)
        if src:   # ปริมาณรายชิ้น (ไม่รวมเผื่อ) + วิธีคิด — ใช้ในกล่องข้อมูลชิ้นส่วนบนเว็บ
            bs = it.setdefault("by_src", {}); bs[src] = bs.get(src, 0.0) + qty
            if calc:
                it.setdefault("calc", {}).setdefault(src, []).extend(calc if isinstance(calc, list) else [calc])
        # แยกปริมาณตามงานในแผน (ใช้กระจายต้นทุนลง Gantt/S-Curve และโยงชิ้นส่วนกับงาน)
        part = it.setdefault("parts", {}).setdefault(task or "other", {"q": 0.0, "from": []})
        part["q"] += qty
        if src and src not in part["from"]:
            part["from"].append(src)
        if src and task and src not in self.src_task:
            self.src_task[src] = task
        return it

    def lift(self, x):
        """งานโครงสร้างตามระดับ: lift:<ชื่อระดับ> ของปลายบนชิ้นส่วน (เสาตอม่อไปกับคานคอดิน)"""
        lv = x.get("level")
        if not lv:
            n = max((self.nodes[x["i"]], self.nodes[x["j"]]), key=lambda n: n["z"])
            lv = n.get("level") or min(self.levels, key=lambda k: abs(self.levels[k] - n["z"]), default="?")
        return "lift:" + lv

    def slab_lift(self, top):
        """พื้นที่ไม่ระบุระดับ: ไปกับงานโครงสร้างระดับสูงสุดที่ไม่เกินหลังพื้น + 0.20 (พื้นวางบนดินเทหลังคานคอดินรอบพื้น)"""
        lifts = {self.lift(x) for x in self.m.get("members", []) if x.get("type") in ("beam", "tie_beam", "column")}
        lz = sorted(((self.levels.get(t[5:], 0.0), t) for t in lifts), key=lambda v: v[0])
        ok = [t for z, t in lz if z <= top + 0.20 + 1e-6]
        return ok[-1] if ok else (lz[0][1] if lz else "slab")

    def note(self, msg):
        if msg not in self.notes:
            self.notes.append(msg)

    @staticmethod
    def bar_ln(label, n, ln, bu=0):
        return LN(label, f"{N(n)} เส้น × " + (f"({N(ln)} + หักขึ้น 2 × {N(bu)})" if bu else N(ln)), n * (ln + 2 * bu), "ม.")

    def rebar(self, mid, dia, length, calc=None, kind=None):
        """kind: 'RB' / 'DB' เมื่อแบบระบุชนิดต่างจากค่าตั้งต้น (Ø6/9 = RB · อื่น = DB) เช่น RB12 — เก็บแยกคีย์ 'RB12'"""
        if length > 0:
            kind = kind or self.el_kind
            d = int(round(dia))
            key = d if not kind or kind == ("RB" if d in RB_SIZES else "DB") else f"{kind}{d}"
            self.rebar_len[key][mid] += length
            if calc:
                self.rebar_calc[(key, mid)].extend(calc if isinstance(calc, list) else [calc])
            return key

    # ------------------------------------------------------------ helpers
    def mem_geom(self, x):
        a, b = self.nodes[x["i"]], self.nodes[x["j"]]
        return (a["x"], a["y"], a["z"]), (b["x"], b["y"], b["z"])

    def conc_name(self, mat_id):
        mat = self.mats.get(mat_id) or {}
        fc = mat.get("fc")
        cyl = mat.get("specimen") == "cylinder"   # ค่าตั้งต้น = รูปลูกบาศก์ตามที่แบบเขียน (Earth 4 พ.ย. 2569)
        return (f"คอนกรีตโครงสร้าง f'c {fc:g} ksc ({'ทรงกระบอก' if cyl else 'ลูกบาศก์'})" if fc else "คอนกรีตโครงสร้าง"), f"conc_{mat_id}"

    def rebar_of(self, part, eid):
        d = (self.design.get(part) or {}).get(eid) or {}
        return d.get("rebar") or {}

    # ------------------------------------------------------------ run
    def run(self):
        self.columns = [x for x in self.m.get("members", []) if x["type"] == "column"]
        # เสาเอ็น/ทับหลังเป็นชิ้นในโมเดล → คิดเป็นรายการต่อเมตรจากชิ้นจริง ไม่ประมาณรอบช่องเปิดเอง
        self.explicit_lintel = any(x["type"] in ("stiffener", "lintel") for x in self.m.get("members", []))
        self.col_at = defaultdict(list)          # (x,y) ปัด → เสา
        for c in self.columns:
            p, q = self.mem_geom(c)
            self.col_at[(round(p[0], 3), round(p[1], 3))].append(c)
        self._demolition()
        self._footings()
        self._columns()
        self._beams()
        self._slabs()
        self._stairs()
        self._retaining_walls()
        self._plates()
        self._steel_and_roofs()
        self._walls()
        self._finishes()
        self._mep()
        self._extra_bars()
        self._rebar_items()
        return self

    # ------------------------------------------------------------ รื้อถอน
    def _demolition(self):
        for d in self.m.get("demolition", []):
            if d.get("wage_code"):
                self.add("1.1.0", f"demo_{d['wage_code']}", d.get("note") or f"งานรื้อถอน {d['wage_code']}", d["unit"],
                         d["qty"], d["id"], task="prep", calc=LN("ปริมาณที่ระบุในโมเดล", N(d["qty"]), d["qty"], d["unit"])).setdefault("wage_code", d["wage_code"])
            else:
                self.add("1.1.0", f"demo_{d['id']}", d["name"], d["unit"], d["qty"], d["id"], task="prep", calc=LN("ปริมาณที่ระบุในโมเดล", N(d["qty"]), d["qty"], d["unit"]))

    # ------------------------------------------------------------ ฐานราก เข็ม ขุด ถม
    def _footings(self):
        s = self.s
        for f in self.m.get("supports", []):
            if f.get("kind") not in ("spread", "pile_cap"):
                continue
            b, d, h, bot = f["b"], f["d"], f["h"], f["bottom"]
            st, lt = f.get("sand", s["sand_thk"]), f.get("lean", s["lean_thk"])
            if "sand" not in f or "lean" not in f:
                self._sl_default = True
            depth = self.GL - bot
            if depth <= 0:
                self.note(f"ฐานราก {f['id']}: ท้องฐานรากอยู่สูงกว่า GL ไม่คิดงานขุด")
                continue
            if depth <= s["excav_deep"]:
                exc = b * d * depth
                self.add("1.1.2", "excav", "งานขุดดินฐานรากและถมคืน (ลึกไม่เกิน 2.00 ม.)", "ลบ.ม.", exc, f["id"], waste=s["excav_waste"], task="footing",
                         calc=LN("", f"กว้าง {N(b)} × ยาว {N(d)} × ลึก {N(depth)}", exc, "ลบ.ม."),
                         note="ว480 ข้อ 1.3 ขุดหลุมแล้วถมกลับ รวมถมคืนในรายการเดียว")
                exc_total = exc * (1 + s["excav_waste"])
            else:
                mg = s["excav_deep_margin"]
                exc = (b + 2 * mg) * (d + 2 * mg) * (depth + st + lt)
                self.add("1.1.2", "excav_deep", "งานขุดดินฐานรากและถมคืน (ลึกเกิน 2.00 ม.)", "ลบ.ม.", exc, f["id"], task="footing",
                         calc=LN("", f"(กว้าง {N(b)} + 2 × {N(mg)}) × (ยาว {N(d)} + 2 × {N(mg)}) × ลึกรวมชั้นรอง {N(depth + st + lt)}", exc, "ลบ.ม."))
                exc_total = exc
                self.note(f"ฐานราก {f['id']} ขุดลึก {depth:.2f} ม. เกิน 2 ม. — พิจารณาค่าใช้จ่ายพิเศษระบบป้องกันดินพัง (ปร.3)")
            vol_f = b * d * h
            pier = self._pier_volume(f)
            self.backfill += max(exc_total - vol_f - pier, 0)   # ข้อมูลเท่านั้น — ค่าแรงรวมอยู่ในงานขุด (ว480 1.3)
            self.add("1.1.4", "sand_base", "ทรายรองใต้ฐานราก (บดอัดแรงคน)", "ลบ.ม.", b * d * st, f["id"],
                     waste=s["sand_waste"], task="footing", calc=LN("", f"{N(b)} × {N(d)} × หนา {N(st)}", b * d * st, "ลบ.ม."))
            self.add("1.1.12", "lean_conc", "คอนกรีตหยาบรองใต้ฐานราก (1:3:5)", "ลบ.ม.", b * d * lt, f["id"], task="footing", calc=LN("", f"{N(b)} × {N(d)} × หนา {N(lt)}", b * d * lt, "ลบ.ม."))
            name, key = self.conc_name(f.get("material"))
            self.add("1.1.12", key, name, "ลบ.ม.", vol_f, f["id"], task="footing", calc=LN("", f"{N(b)} × {N(d)} × หนา {N(h)}", vol_f, "ลบ.ม."))
            self.add("1.1.7", "formwork", "ไม้แบบหล่อคอนกรีต", "ตร.ม.", 2 * (b + d) * h, f["id"], task="footing",
                     calc=LN("", f"รอบรูป 2 × ({N(b)} + {N(d)}) × หนา {N(h)}", 2 * (b + d) * h, "ตร.ม."))
            rb = self.rebar_of("supports", f["id"])
            c = s["cover"]
            bu = rb.get("bend_up", 0)   # ปลายเหล็กตะแกรงหักขึ้น (ม. ต่อปลาย) — หักขึ้นสองด้าน
            if rb.get("bars_x"):
                n, dia = rb["bars_x"]; self.rebar(f["id"], dia, n * (b - 2 * c + 2 * bu), self.bar_ln("แนว x", n, b - 2 * c, bu))
            if rb.get("bars_y"):
                n, dia = rb["bars_y"]; self.rebar(f["id"], dia, n * (d - 2 * c + 2 * bu), self.bar_ln("แนว y", n, d - 2 * c, bu))
            if rb.get("dowel"):   # เหล็กเดือย (Dowel) จากฐานรากต่อเข้าตอม่อ: [จำนวน, ขนาด, ยาวต่อเส้น ม.]
                n, dia, ln = rb["dowel"]; self.rebar(f["id"], dia, n * ln, LN("เหล็กเดือย", f"{N(n)} เส้น × {N(ln)}", n * ln, "ม."))
            if rb.get("rings"):   # ฐานเข็ม 1 ต้น: ปลอกรอบ / ฐานแผ่ + ฐานเข็ม 2–9 ต้น: เหล็กรัดรอบ
                k, dia = rb["rings"][:2]; per = rb["rings"][2] if len(rb["rings"]) > 2 and rb["rings"][2] > 0 else 2 * (b + d) - 8 * c   # [2] = ยาวต่อวง (ฐานเข็ม 3 ต้น)
                self.rebar(f["id"], dia, int(k) * per, LN("ปลอกรอบ", f"{int(k)} วง × {N(per)}", int(k) * per, "ม."))
            if rb.get("bands"):   # ฐานเข็ม 3 ต้น: แถบเหล็กเหนือหัวเข็มแต่ละคู่
                k, n, dia, ln = rb["bands"]; k, n = int(k), int(n)
                self.rebar(f["id"], dia, k * n * ln, LN("แถบเหล็กเหนือหัวเข็ม", f"{k} แถบ × {n} เส้น × {N(ln)}", k * n * ln, "ม."))
            if not rb:
                self.note(f"ฐานราก {f['id']}: ยังไม่มีเหล็กเสริมใน design — ไม่ได้คิดเหล็ก")
            p = f.get("piles")
            if p:
                if p.get("kind") == "bored":   # เข็มเจาะ: สืบราคาต่อต้น (รวมเจาะ คอนกรีต เหล็ก) — เหล็กเข็มไม่รวมในหมวด 1.1.9
                    key, pname = bored_pile_item(p)
                    self.add("1.1.5", key, pname, "ต้น", p["n"], f["id"], count=True, task="footing", calc=LN("", f"{N(p['n'])}", p["n"], "ต้น"))
                else:
                    pname = f"เสาเข็ม {p['type']} ยาว {p['length']:g} ม."
                    self.add("1.1.5", f"pile_{p['type']}_{p['length']:g}", pname, "ต้น", p["n"], f["id"], count=True, task="footing", calc=LN("", f"{N(p['n'])}", p["n"], "ต้น"))
                    self.add("1.1.5", "pile_drive", "งานตอกเสาเข็มคอนกรีตอัดแรง", "ต้น", p["n"], f["id"], count=True, task="footing", calc=LN("", f"{N(p['n'])}", p["n"], "ต้น"))
                self.add("1.1.5", "pile_cut", "งานสกัดหัวเสาเข็ม", "ต้น", p["n"], f["id"], count=True, task="footing", calc=LN("", f"{N(p['n'])}", p["n"], "ต้น"))
        if not self.m.get("supports"):
            self.note("ไม่มีฐานราก (supports) ในโมเดล")
        elif self.backfill:
            self.note(f"ปริมาณถมคืน (ข้อมูล) {self.backfill:.2f} ลบ.ม. — ไม่แยกรายการ เพราะค่าแรง ว480 ข้อ 1.3 รวมขุดและถมกลับแล้ว")
        if getattr(self, "_sl_default", False):
            self.note(f"ทรายรอง {self.s['sand_thk']*100:g} ซม. และคอนกรีตหยาบ {self.s['lean_thk']*100:g} ซม. ใต้ฐานราก เป็นค่าตั้งต้น (ฐานรากที่แบบไม่ระบุ)")

    def _pier_volume(self, f):
        """ปริมาตรเสาส่วนที่อยู่ใต้ GL บนฐานรากนี้ (ตอม่อ)"""
        n = self.nodes.get(f["node"])
        if not n:
            return 0.0
        v = 0.0
        for c in self.col_at.get((round(n["x"], 3), round(n["y"], 3)), []):
            p, q = self.mem_geom(c)
            lo, hi = min(p[2], q[2]), min(max(p[2], q[2]), self.GL)
            if hi > lo:
                sec = self.secs[c["section"]]
                v += sec["b"] * sec["h"] * (hi - lo)
        return v

    # ------------------------------------------------------------ เสา
    def _columns(self):
        c = self.s["cover"]
        for x in self.columns:
            sec = self.secs.get(x["section"], {})
            if sec.get("kind") != "rc_rect":
                continue
            p, q = self.mem_geom(x)
            H = abs(q[2] - p[2])
            b, h = sec["b"], sec["h"]
            name, key = self.conc_name(x.get("material"))
            self.add("1.1.12", key, name, "ลบ.ม.", b * h * H, x["id"], task=self.lift(x), calc=LN("", f"{N(b)} × {N(h)} × สูง {N(H)}", b * h * H, "ลบ.ม."))
            self.add("1.1.7", "formwork", "ไม้แบบหล่อคอนกรีต", "ตร.ม.", 2 * (b + h) * H, x["id"], task=self.lift(x),
                     calc=LN("", f"2 × ({N(b)} + {N(h)}) × สูง {N(H)}", 2 * (b + h) * H, "ตร.ม."))
            rb = self.rebar_of("members", x["id"])
            if rb.get("main"):
                n, dia = rb["main"]; self.rebar(x["id"], dia, n * H, LN("เหล็กยืน", f"{N(n)} เส้น × {N(H)}", n * H, "ม."))
            if rb.get("stirrup"):
                st = rb["stirrup"]; dia, sp = st[0], st[1]
                per = 2 * (b + h) - 8 * c; k2 = 2 if rb.get("double_stirrup") else 1; kt = "ปลอกคู่ 2 × " if k2 == 2 else ""
                if len(st) > 3 and st[2]:   # ปลอกถี่ช่วงหัว-โคนเสา: [Ø, ระยะกลาง, ระยะถี่, lo] · lo = ตัวเลข (เท่ากันสองปลาย) หรือ [โคน, หัว] วัดจากปลายชิ้น
                    se = st[2]; lb, lt = (st[3], st[3]) if not isinstance(st[3], (list, tuple)) else st[3]
                    lb, lt = min(lb, H / 2), min(lt, H / 2)
                    ce = math.floor(lb / se) + math.floor(lt / se)
                    cm = max(math.ceil((H - lb - lt) / sp) - 1, 0) + 2
                    cnt = ce + cm
                    self.rebar(x["id"], dia, cnt * per * k2,
                               LN(f"ปลอก @{N(se)} ช่วงโคน {N(lb)} + หัว {N(lt)} ม. @{N(sp)} ช่วงกลาง", f"{kt}{cnt} วง × {N(per)}", cnt * per * k2, "ม."))
                else:
                    cnt = math.floor(H / sp) + 1
                    self.rebar(x["id"], dia, cnt * per * k2, LN(f"ปลอก @{N(sp)}", f"{kt}{cnt} วง × {N(per)}", cnt * per * k2, "ม."))
                for d2, p2 in rb.get("inner_ties") or []:   # ปลอกปิดวงใน (ปลอกซ้อน) [ขนาด, ยาวรอบวง ม. ไม่รวมขอ] จำนวนวงเท่าปลอกนอก
                    self.rebar(x["id"], d2, cnt * p2, LN("ปลอกใน", f"{cnt} วง × {N(p2)}", cnt * p2, "ม."))
            if not rb:
                self.note(f"เสา {x['id']}: ยังไม่มีเหล็กเสริม")

    # ------------------------------------------------------------ คาน
    def _slab_over(self, top, mid_xy):
        for s in self.m.get("slabs", []):
            if s.get("kind") in ("cast", "ground") and abs(s["top"] - top) <= 0.02 and on_or_in_poly(mid_xy, s["polygon"]):
                return s
        return None

    def _col_half(self, xy, along):
        """ครึ่งความกว้างเสาที่ตำแหน่ง xy วัดตามทิศ along (unit vector) — ใช้หักความยาวสุทธิ"""
        best = 0.0
        for c in self.col_at.get((round(xy[0], 3), round(xy[1], 3)), []):
            sec = self.secs.get(c["section"], {})
            if sec.get("kind") == "rc_rect":
                best = max(best, abs(along[0]) * sec["b"] / 2 + abs(along[1]) * sec["h"] / 2)
        return best

    def _beam_free_ends(self, x, p, q):
        """จำนวนปลายคาน (0–2) ที่ไม่มีคาน/คานคอดินแนวเดียวกันต่อออกไป — มุม ปลายตัว T ปลายยื่น"""
        if not hasattr(self, "_bend_at"):
            self._bend_at = defaultdict(list)
            for y in self.m.get("members", []):
                if y["type"] not in ("beam", "tie_beam"):
                    continue
                a, b = self.mem_geom(y); L = math.dist(a, b)
                if L < 1e-6:
                    continue
                d = tuple((b[i] - a[i]) / L for i in range(3))
                self._bend_at[tuple(round(v, 3) for v in a)].append((y["id"], d))
                self._bend_at[tuple(round(v, 3) for v in b)].append((y["id"], tuple(-v for v in d)))
        L = math.dist(p, q); d = tuple((q[i] - p[i]) / L for i in range(3)); cnt = 0
        for pt, away in ((p, d), (q, tuple(-v for v in d))):   # away = ทิศจากปลายเข้าหาตัวคานนี้
            others = [dd for mid, dd in self._bend_at.get(tuple(round(v, 3) for v in pt), []) if mid != x["id"]]
            if not any(sum(away[i] * dd[i] for i in range(3)) < -0.99 for dd in others):
                cnt += 1
        return cnt

    def _beams(self):
        c = self.s["cover"]
        for x in self.m.get("members", []):
            if x["type"] not in ("beam", "tie_beam", "lintel") or (x["type"] == "lintel" and self.explicit_lintel):
                continue
            sec = self.secs.get(x["section"], {})
            if sec.get("kind") != "rc_rect":
                continue
            p, q = self.mem_geom(x)
            Lc = math.dist(p, q)
            if Lc < 1e-6:
                continue
            u = ((q[0] - p[0]) / Lc, (q[1] - p[1]) / Lc)
            Ln = max(Lc - self._col_half(p, u) - self._col_half(q, u), 0)
            b, h = sec["b"], sec["h"]
            top = max(p[2], q[2])
            sl = self._slab_over(top, ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2))
            hc = h - (sl["t"] if sl else 0)
            he = f"({N(h)} − พื้น {N(sl['t'])})" if sl else N(h)
            name, key = self.conc_name(x.get("material"))
            self.add("1.1.12", key, name, "ลบ.ม.", b * hc * Ln, x["id"], task=self.lift(x),
                     calc=LN("", f"{N(b)} × {he} × ยาวสุทธิ {N(Ln)}", b * hc * Ln, "ลบ.ม.", f"ศูนย์–ศูนย์ {N(Lc)}" + (" หักครึ่งเสา" if Lc - Ln > 1e-6 else "")))
            sides = 2 * hc
            bottom = b if x["type"] != "tie_beam" else b   # คานคอดินหล่อบนแบบเช่นกัน
            self.add("1.1.7", "formwork", "ไม้แบบหล่อคอนกรีต", "ตร.ม.", (sides + bottom) * Ln, x["id"], task=self.lift(x),
                     calc=LN("", f"(ข้าง 2 × {he} + ท้อง {N(bottom)}) × ยาวสุทธิ {N(Ln)}", (sides + bottom) * Ln, "ตร.ม."))
            if x["type"] == "beam":
                self.add("1.1.7", "props", "ไม้ค้ำยัน (ยูคาลิปตัส Ø3\" ยาว 3 ม.)", "ต้น", self.s["props_per_m_beam"] * Ln,
                         x["id"], count=True, task=self.lift(x),
                         calc=LN("", f"{N(self.s['props_per_m_beam'])} ต้น/ม. × ยาวสุทธิ {N(Ln)}", self.s["props_per_m_beam"] * Ln, "ต้น"))
            rb = self.rebar_of("members", x["id"])
            for k in ("top", "bot", "side"):
                if rb.get(k):
                    n, dia = rb[k]; self.rebar(x["id"], dia, n * Lc, LN("เหล็ก" + dict(top="บน", bot="ล่าง", side="ข้าง")[k], f"{N(n)} เส้น × {N(Lc)}", n * Lc, "ม."))
            ne_ = self._beam_free_ends(x, p, q)   # ปลายคานที่ไม่มีคานแนวเดียวกันต่อ: งอเหล็กบนลง/ล่างขึ้น มาชนกันกลางความลึก (Earth 4 พ.ย. 2569)
            if ne_:
                hk = max(h - 2 * c, 0) / 2
                for k in ("top", "bot"):
                    if rb.get(k):
                        n, dia = rb[k]; self.rebar(x["id"], dia, n * ne_ * hk, LN(f"งอปลาย{'บนลง' if k == 'top' else 'ล่างขึ้น'}", f"{ne_} ปลาย × {N(n)} เส้น × {N(hk)}", n * ne_ * hk, "ม.", "ชนกันกลางความลึก"))
            if rb.get("extra_top"):
                n, dia = rb["extra_top"]; self.rebar(x["id"], dia, n * 2 * Lc / 3, LN("เสริมบน 2/3 ช่วง", f"{N(n)} เส้น × 2 / 3 × {N(Lc)}", n * 2 * Lc / 3, "ม."))
            if rb.get("extra_bot"):
                n, dia = rb["extra_bot"]; self.rebar(x["id"], dia, n * 0.75 * Lc, LN("เสริมล่าง 0.75 ช่วง", f"{N(n)} เส้น × 0.75 × {N(Lc)}", n * 0.75 * Lc, "ม."))
            if rb.get("stirrup"):
                st = rb["stirrup"]; dia, s1 = st[0], st[1]; s2 = st[2] if len(st) > 2 else s1
                cnt = math.ceil((Ln / 2) / s1) + math.ceil((Ln / 2) / s2) + 1
                per = 2 * (b + h) - 8 * c
                k2 = 2 if rb.get("double_stirrup") else 1; kt = "ปลอกคู่ 2 × " if k2 == 2 else ""
                self.rebar(x["id"], dia, cnt * per * k2, LN(f"ปลอก @{N(s1)}/{N(s2)}", f"{kt}{cnt} วง × {N(per)}", cnt * per * k2, "ม."))
                de = rb.get("double_end")   # ปลอกคู่เฉพาะช่วงหัวเสา: ระยะจากศูนย์เสา (ม.) ทั้งสองปลาย
                if de and not rb.get("double_stirrup"):
                    z = max(min(de - (Lc - Ln) / 2, Ln / 2), 0)
                    ne = 2 * (math.floor(z / s2) + 1)
                    self.rebar(x["id"], dia, ne * per, LN(f"ปลอกคู่ช่วงหัวเสา {N(de)} ม. (ช่วงว่าง {N(z)} ม.) 2 ปลาย", f"{ne} วง × {N(per)}", ne * per, "ม."))
            if not rb:
                self.note(f"คาน {x['id']}: ยังไม่มีเหล็กเสริม")
        self.note("เหล็กยืนคานวัดศูนย์ถึงศูนย์ ไม่รวมระยะทาบและงอขอ; ปลอกวัดเส้นรอบรูป 2(b+h) − 8×ระยะหุ้ม ไม่รวมขอ")

    # ------------------------------------------------------------ พื้น
    def _slabs(self):
        for s in self.m.get("slabs", []):
            A, P, t = poly_area(s["polygon"]), poly_perim(s["polygon"]), s["t"]
            self._pe = Q.poly(s["polygon"])   # (นิพจน์พื้นที่, จำนวนพจน์)
            lt = s.get("task") or ("lift:" + s["level"] if s.get("level") else self.slab_lift(s["top"]))
            name, key = self.conc_name(s.get("material"))
            if s["kind"] == "precast":
                self.add("1.1.16", "precast_slab", "พื้นคอนกรีตสำเร็จรูป", "ตร.ม.", A, s["id"], task=lt, calc=LN("", self._pe[0], A, "ตร.ม."))
                tp = s.get("topping", t)   # ความหนา Topping (t = หนารวมแผ่น+Topping ถ้าระบุ topping)
                self.add("1.1.16", "topping", f"คอนกรีตทับหน้าพื้นสำเร็จรูป หนา {tp*100:g} ซม.", "ตร.ม.", A, s["id"], task=lt, calc=LN("", self._pe[0], A, "ตร.ม."))
            else:
                self._slab_cast(s, A, P, t, lt, name, key)
            self._slab_rebar(s, A, lt)   # พื้นสำเร็จรูป: ตะแกรงใน Topping

    def _slab_cast(self, s, A, P, t, lt, name, key):
        ae_ = Q.par(*self._pe)
        self.add("1.1.12", key, name, "ลบ.ม.", A * t, s["id"], task=lt, work=s.get("work"), calc=LN("", f"{ae_} × หนา {N(t)}", A * t, "ลบ.ม."))
        et = s.get("edge_thicken")
        if et and et.get("sides"):   # ขอบพื้นพับลง (คางหมู กว้างบน/ล่าง ลึกเพิ่ม d) ตามด้านของ polygon ที่ระบุ
            pg = s["polygon"]
            Le = sum(dist2(pg[i], pg[(i + 1) % len(pg)]) for i in et["sides"])
            ae = (et.get("w_top", 0) + et.get("w_bot", 0)) / 2 * et.get("d", 0)
            self.add("1.1.12", key, name, "ลบ.ม.", Le * ae, s["id"], task=lt,
                     calc=LN("ขอบพับลง", f"(กว้างบน {N(et.get('w_top', 0))} + ล่าง {N(et.get('w_bot', 0))}) / 2 × ลึก {N(et.get('d', 0))} × ยาว {N(Le)}", Le * ae, "ลบ.ม."))
        if s["kind"] == "cast":
            self.add("1.1.7", "formwork", "ไม้แบบหล่อคอนกรีต", "ตร.ม.", A + P * t, s["id"], task=lt,
                     calc=LN("", f"ท้องพื้น {self._pe[0]} + ขอบ {Q.perim(s['polygon'])} × {N(t)}", A + P * t, "ตร.ม."))
            self.add("1.1.7", "props", "ไม้ค้ำยัน (ยูคาลิปตัส Ø3\" ยาว 3 ม.)", "ต้น", self.s["props_per_m2_slab"] * A,
                     s["id"], count=True, task=lt, work=s.get("work"),
                     calc=LN("", f"{N(self.s['props_per_m2_slab'])} ต้น/ตร.ม. × {ae_}", self.s["props_per_m2_slab"] * A, "ต้น"))
        else:   # ground
            st = s.get("sand", self.s["sand_thk"])   # ระบุเองได้ต่อผืน (เช่น ทรายอัดในกล่องทางลาด) · 0 = ไม่คิด
            if st > 0:
                self.add("1.1.4", "sand_slab", "ทรายรองพื้นวางบนดิน (บดอัดแรงคน)", "ลบ.ม.", A * st, s["id"],
                         waste=self.s["sand_waste"], task=lt, work=s.get("work"), calc=LN("", f"{ae_} × หนา {N(st)}", A * st, "ลบ.ม."))
            if s.get("lean"):
                self.add("1.1.12", "lean_conc_slab", "คอนกรีตหยาบรองใต้พื้น (1:3:5)", "ลบ.ม.", A * s["lean"], s["id"], task=lt,
                         calc=LN("", f"{ae_} × หนา {N(s['lean'])}", A * s["lean"], "ลบ.ม."))
            if s.get("pe_sheet"):   # แผ่นพลาสติกรองใต้พื้น เฉพาะเมื่อแบบระบุ (Earth 22 พ.ย. 2569 · เดิมใส่ทุกพื้นบนดิน) ไม่คิดเผื่อทับซ้อน
                self.add("1.1.4", "pe_sheet", "แผ่นพลาสติกรองใต้พื้น (Polyethylene)", "ตร.ม.", A, s["id"], task=lt,
                         calc=LN("", self._pe[0], A, "ตร.ม.", "ไม่คิดเผื่อทับซ้อน"))

    def _slab_detail(self, s, dt, mx, Lx, Ly):
        """เหล็กพื้นตามรูปขยาย (= rebartk.js slabDetail · M6 ก้อน 7d · Earth 29 พ.ย. 2569)
        คอม้า: ครึ่งหนึ่งของจำนวนเส้น (ปัดลง) เพิ่ม Σ(เอียง + ยื่นเข้าแผ่นข้างเคียง / งอลง) · เหล็กบนแยก: ทุกเส้นที่ขอบ ยาว k·ช่วง (+ งอ ขอบไม่ต่อเนื่อง)
        29 ธ.ค. 2569 เหล็กบนแยกตาม Excel: ปลายมี len = ยาวจากศูนย์คาน (แทน k·ช่วง) · sup = เหล็กรองใต้เหล็กบน (เหล็กอีกแนว) ⌊len / ระยะ⌋ + 1 เส้นต่อขอบ (สองทาง: หักช่วงมุมที่มีเหล็กบนอีกแนว ไม่คิดระยะทาบ)
        พื้นยื่น: ยึดเข้าพื้นใน (= ช่วงยื่น) + ปลายอิสระงอลง"""
        if dt.get("style") == "cant":
            k = dt["dir"]; bar = mx.get(k)
            if bar:
                dia, sp = bar; Lp = Ly if k == "x" else Lx; n = math.floor(Lp / sp) + 1; L1 = dt["anch"] + dt["down"]
                self.rebar(s["id"], dia, n * L1, LN(f"แนว {k} พื้นยื่น", f"{n} เส้น × (ยึดเข้าพื้นใน {N(dt['anch'])} + งอปลาย {N(dt['down'])})", n * L1, "ม."))
            return
        for k, Ls, Lp in (("x", Lx, Ly), ("y", Ly, Lx)):
            e, bar = dt.get(k), mx.get(k)
            if not e or not bar:
                continue
            dia, sp = bar; n = math.floor(Lp / sp) + 1
            if dt["style"] == "bent":
                nb = n // 2; ex = 0
                for q in e:
                    ex += dt["inc"] + (q["ext"] if q["c"] else q["hook"])
                xe = " + ".join(f"เอียง {N(dt['inc'])} + {'ยื่น ' + N(q['ext']) if q['c'] else 'งอ ' + N(q['hook'])}" for q in e)
                self.rebar(s["id"], dia, nb * ex, LN(f"แนว {k} คอม้า (ส่วนเพิ่ม)", f"{nb} เส้น × ({xe})", nb * ex, "ม."))
            elif dt["style"] == "top":
                for i, q in enumerate(e):
                    own = "len" in q
                    L1 = (q["len"] if own else dt["k"] * Ls) + (0 if q["c"] else q["hook"])
                    self.rebar(s["id"], dia, n * L1, LN(f"แนว {k} เหล็กบนแยกขอบ {i + 1}", f"{n} เส้น × (" + (N(q["len"]) if own else f"{N(dt['k'])} × {N(Ls)}") + ("" if q["c"] else f" + งอ {N(q['hook'])}") + ")", n * L1, "ม."))
                    ob = mx.get("y" if k == "x" else "x")
                    if dt.get("sup") and own and ob:
                        ns = math.floor(q["len"] / ob[1]) + 1
                        cut = [z["len"] for z in dt.get("y" if k == "x" else "x") or []]; Lr = Lp
                        for z in cut:
                            Lr -= z
                        if Lr > 0:
                            xl = f"({N(Lp)}" + "".join(f" − {N(z)}" for z in cut) + ")" if cut else N(Lp)
                            self.rebar(s["id"], ob[0], ns * Lr, LN(f"แนว {k} เหล็กรองใต้เหล็กบนขอบ {i + 1}", f"{ns} เส้น × {xl}", ns * Lr, "ม."))

    @staticmethod
    def fill_tx(s, layers, Lx, Ly, fill):
        """ตัวคูณท้ายสูตรตะแกรง: จำนวนชั้น · สัดส่วนพื้นที่จริงต่อสี่เหลี่ยมล้อม (พื้นไม่เต็มสี่เหลี่ยม)"""
        t = f" × {N(layers)} ชั้น" if layers != 1 else ""
        return t + (f" × พื้นที่จริง {Q.par(*Q.poly(s['polygon']))} / ({N(Lx)} × {N(Ly)})" if abs(fill - 1) > 1e-9 else "")

    el_kind = None   # ชนิดเหล็กของแผ่นพื้นที่กำลังถอด (design.slabs[].rebar.kind จากหน้าออกแบบ เช่น SR24 Ø12 = RB12)

    def _slab_rebar(self, s, A, lt):
        self.el_kind = self.rebar_of("slabs", s["id"]).get("kind")
        try:
            self._slab_rebar_of(s, A, lt)
        finally:
            self.el_kind = None

    def _slab_rebar_of(self, s, A, lt):
        if s.get("work") in WORK_NAME: self.src_work[s["id"]] = s["work"]
        rb = self.rebar_of("slabs", s["id"])
        if rb.get("mesh"):
            mh = rb["mesh"]; dia, sp = mh[0], mh[1]; layers = mh[2] if len(mh) > 2 else 1
            xs = [p[0] for p in s["polygon"]]; ys = [p[1] for p in s["polygon"]]
            Lx, Ly = max(xs) - min(xs), max(ys) - min(ys)
            fill = A / (Lx * Ly) if Lx * Ly else 1
            L = ((math.floor(Ly / sp) + 1) * Lx + (math.floor(Lx / sp) + 1) * Ly) * layers * fill
            self.rebar(s["id"], dia, L, [
                LN(f"ตะแกรง @{N(sp)} แนว {k}", f"{q} เส้น × {N(ln)}" + self.fill_tx(s, layers, Lx, Ly, fill), q * ln * layers * fill, "ม.")
                for k, q, ln in (("x", math.floor(Ly / sp) + 1, Lx), ("y", math.floor(Lx / sp) + 1, Ly))])
            bd = rb.get("bend")   # ปลายเหล็กงอลง (ขอบพับ/คานล้อม): {L: ม. ต่อปลาย, sides: ด้านของ polygon}
            if bd and bd.get("sides"):
                pg = s["polygon"]
                nb = sum(math.floor(dist2(pg[i], pg[(i + 1) % len(pg)]) / sp) + 1 for i in bd["sides"]) * layers
                self.rebar(s["id"], dia, nb * bd["L"], LN("ปลายงอ", f"{nb} ปลาย × {N(bd['L'])}", nb * bd["L"], "ม."))
                if bd.get("edge_bars"):   # เหล็กตามยาวขอบที่ปลายล่างขางอ (ต้นฉบับ ท12 S.3.02 พื้น GS ภายนอก — Earth 21 ธ.ค. 2569)
                    Le = sum(dist2(pg[i], pg[(i + 1) % len(pg)]) for i in bd["sides"]) * bd["edge_bars"] * layers
                    self.rebar(s["id"], dia, Le, LN("เหล็กตามยาวขอบพับ", f"{N(bd['edge_bars'] * layers)} เส้น × ยาวด้าน {N(Le / (bd['edge_bars'] * layers))}", Le, "ม."))
        elif rb.get("mesh_xy"):   # เหล็กสองแนวต่างขนาด/ระยะ (ผลออกแบบพื้นจากเว็บ): x = เหล็กวางตามแนวแกน x
            mx = rb["mesh_xy"]; layers = mx.get("layers", 1)
            xs = [p[0] for p in s["polygon"]]; ys = [p[1] for p in s["polygon"]]
            Lx, Ly = max(xs) - min(xs), max(ys) - min(ys)
            fill = A / (Lx * Ly) if Lx * Ly else 1
            if mx.get("x"):
                dia, sp = mx["x"]; L = (math.floor(Ly / sp) + 1) * Lx * layers * fill
                self.rebar(s["id"], dia, L, LN(f"แนว x @{N(sp)}", f"{math.floor(Ly / sp) + 1} เส้น × {N(Lx)}" + self.fill_tx(s, layers, Lx, Ly, fill), L, "ม."))
            if mx.get("y"):
                dia, sp = mx["y"]; L = (math.floor(Lx / sp) + 1) * Ly * layers * fill
                self.rebar(s["id"], dia, L, LN(f"แนว y @{N(sp)}", f"{math.floor(Lx / sp) + 1} เส้น × {N(Ly)}" + self.fill_tx(s, layers, Lx, Ly, fill), L, "ม."))
            if rb.get("detail"):
                self._slab_detail(s, rb["detail"], mx, Lx, Ly)
        elif rb.get("wire_mesh"):
            self.add("1.1.9", f"wiremesh_{rb['wire_mesh']}", f"ตะแกรงเหล็กสำเร็จรูป {rb['wire_mesh']}", "ตร.ม.", A, s["id"], task=lt, work=s.get("work"), calc=LN("", Q.poly(s["polygon"])[0], A, "ตร.ม."))
        elif not rb.get("extra_bars"):
            self.note(f"พื้น {s['id']}: ยังไม่มีเหล็กเสริม")

    # ------------------------------------------------------------ เหล็กรูปพรรณ + หลังคา
    def _roof_r(self, rf):
        xs = [p[0] for p in rf["outline"]]; ys = [p[1] for p in rf["outline"]]
        r = {"x1": min(xs), "x2": max(xs), "z1": min(ys), "z2": max(ys), "eave": rf["eave"],
             "pitch": rf.get("pitch", 0), "form": rf["form"]}
        if rf.get("ridge"):
            r["ridge"] = "x" if rf["ridge"] == "X" else "z"
        if rf.get("low"):
            r["low"] = {"x1": "x1", "x2": "x2", "y1": "z1", "y2": "z2"}[rf["low"]]
        for k in ("rise", "radius"):
            if rf.get(k):
                r[k] = rf[k]
        if rf["form"] == "custom":   # ระนาบตั้ง (หน้าจั่วปั้นหยา kind=gablet) ไม่ใช่ผิวมุง
            r["planes"] = [{"pts": [[p[0], p[2], p[1]] for p in pl["pts"]]} for pl in rf.get("planes", []) if pl.get("kind", "cover") == "cover"]
        return r

    @staticmethod
    def roof_lines(rf, r, planes):
        """พื้นที่ผิวมุงรายระนาบ: รูปในแนวราบ × ตัวคูณความลาด (1 / cos มุม) · หลังคาโค้ง = พื้นที่รวม"""
        if rf["form"] == "curved":
            a = sum(poly_area3(p) for p in planes)
            return [LN("พื้นที่ตามแนวโค้ง", N(a), a, "ตร.ม.")]
        out = []
        for i, p in enumerate(planes):
            a, flat = poly_area3(p), [[q[0], q[2]] for q in p]
            h = poly_area(flat)
            lb = f"ระนาบ {i + 1}" if len(planes) > 1 else ""
            k = a / h if h > 1e-9 else 0
            e, m = Q.poly(flat)
            if not k:
                out.append(LN(lb, N(a), a, "ตร.ม."))
            elif abs(k - 1) < 1e-9:
                out.append(LN(lb, e, a, "ตร.ม."))
            else:
                out.append(LN(lb, f"{Q.par(e, m)} × ตัวคูณความลาด {N(k, 6)}", a, "ตร.ม.", f"ลาด {N(math.degrees(math.acos(min(1, 1 / k))), 2)}°"))
        return out

    def _steel_and_roofs(self):
        steel_len = defaultdict(float)    # section -> m
        steel_src = defaultdict(list)
        steel_mem = defaultdict(dict)     # section -> {member: ความยาว}
        hip_roof = any(r["form"] == "hip" for r in self.m.get("roofs", []))
        explicit = {x["type"] for x in self.m.get("members", [])}
        for x in self.m.get("members", []):
            sec = self.secs.get(x["section"], {})
            if sec.get("kind") in ("steel", "cold_formed"):
                p, q = self.mem_geom(x)
                steel_len[x["section"]] += math.dist(p, q)
                steel_src[x["section"]].append(x["id"])
                steel_mem[x["section"]][x["id"]] = math.dist(p, q)
        roof_area = 0.0
        for rf in self.m.get("roofs", []):
            r = self._roof_r(rf)
            planes = roof_planes(r)
            area = sum(poly_area3(p) for p in planes)
            roof_area += area
            w = 0.05 if rf["form"] == "hip" else 0.03
            rcal = self.roof_lines(rf, r, planes)
            if rf["cover"] != "concrete_deck":
                cs = (rf.get("cover_spec") or "").strip()   # ข้อความรายการตามแบบ (เช่น หนา/สี) — แยกแถวตามข้อความ · ราคาผูกตามชนิด cover (M2b 6c)
                it = self.add("1.2.1", f"cover_{rf['cover']}" + (f"_{cs}" if cs else ""), cs or f"วัสดุมุงหลังคา {COVER_NAME.get(rf['cover'], rf['cover'])}",
                              "ตร.ม.", area, rf["id"], waste=w, task="roof_cover", calc=rcal,
                              note="พื้นที่ตามแนวลาด; ถ้าคิดเป็นแผ่นให้แปลงตามคู่มือผู้ผลิตแล้วเผื่อ 3%/5%")
                it["spec"] = {"t": "cover", "cover": rf["cover"], "form": rf["form"]}
                if cs:
                    it["spec"]["desc"] = cs
                if rf["cover"] == "metal_sheet":   # แผ่นลอน: หน้ากว้างปิดจริง 0.76 (ซ้อน 1 ลอน) วางยาวตามแนวลาด — หน่วยราคายังเป็น ตร.ม.
                    sh = dict(SHEET_DEFAULT, **(rf.get("sheet") or {}))
                    lay = [sheet_layout(p, sh) for p in planes]
                    if rf["form"] == "curved":   # แผ่นดัดโค้งยาวตลอดส่วนโค้ง
                        arc = curved_len(r); A = curved_arc(r); wd = A["u1"] - A["u0"]
                        lay = [(int(math.ceil(wd / sh["cover"] - 1e-6)), arc, max(1, int(math.ceil(arc / sh["max_len"] - 1e-6))))]
                    it["spec"]["sheet"] = {"cover": sh["cover"], "max_len": sh["max_len"],
                                           "n": sum(l[0] for l in lay), "len": round(max(l[1] for l in lay), 2), "rows": max(l[2] for l in lay)}
                    it["note"] = (("พื้นที่ตามแนวโค้ง" if rf["form"] == "curved" else "พื้นที่ตามแนวลาด") + " · แผ่นลอนหน้ากว้างปิดจริง %.2f ม. (ซ้อนทับ 1 ลอน) วางยาวตามแนวลาด: " % sh["cover"]
                                  + " + ".join("%d แผ่น × %.2f ม.%s" % (l[0], l[1] / l[2], (" × %d ช่วง (ยาวเกิน %.0f ม. ต่อทาบ)" % (l[2], sh["max_len"])) if l[2] > 1 else "") for l in lay))
                ridge, hip, valley = (0, 0, 0) if rf["form"] == "curved" else roof_edges(rf, planes)   # หลังคาโค้ง: รอยต่อแถบไม่ใช่สัน
                if ridge:
                    it = self.add("1.2.1", "ridge_cap", "ครอบสันหลังคา", "ม.", ridge, rf["id"], waste=0.03, task="roof_cover", calc=LN("", f"ยาวรวมตามแนว {N(ridge)}", ridge, "ม."))
                    it["spec"] = {"t": "ridge", "cover": rf["cover"]}
                if hip:
                    it = self.add("1.2.1", "hip_cap", "ครอบตะเข้สัน", "ม.", hip, rf["id"], waste=0.03, task="roof_cover", calc=LN("", f"ยาวรวมตามแนว {N(hip)}", hip, "ม."))
                    it["spec"] = {"t": "hip", "cover": rf["cover"]}
                if valley:
                    it = self.add("1.2.1", "valley", "ตะเข้ราง", "ม.", valley, rf["id"], waste=0.03, task="roof_cover", calc=LN("", f"ยาวรวมตามแนว {N(valley)}", valley, "ม."))
                    it["spec"] = {"t": "valley", "cover": rf["cover"]}
                if rf.get("insulation"):
                    it = self.add("1.2.1", f"insulation_{rf['insulation']}", f"ฉนวนใต้หลังคา {rf['insulation']}", "ตร.ม.", area, rf["id"], task="roof_cover", calc=rcal)   # แยกแถวตามชนิดฉนวน (6c)
                    it["spec"] = {"t": "insulation", "desc": rf["insulation"], "cover": rf["cover"]}
                for part, along, typ in (("purlin", "u", "purlin"), ("rafter", "v", "rafter")):
                    spec = rf.get(part)
                    if not spec or typ in explicit:
                        continue
                    if rf["form"] == "curved" and along == "u":
                        L = sum(v_len(v_sub(a, b)) for a, b in curved_purlins(r, spec["spacing"]))
                    else:
                        L = sum(v_len(v_sub(a, b)) for p in planes if len(p) >= 3 for a, b in plane_lines(p, spec["spacing"], along, r["eave"]))
                    steel_len[spec["section"]] += L
                    steel_src[spec["section"]].append(rf["id"])
                    steel_mem[spec["section"]][rf["id"]] = steel_mem[spec["section"]].get(rf["id"], 0) + L
            # พื้นที่โครงหลังคาตามแนวลาดเป็นข้อมูลเท่านั้น (ไม่มีค่างาน — ค่าแรงโครงหลังคาคิดต่อ กก. ในรายการเหล็กรูปพรรณ) ตกลงกับ Earth 18 ต.ค. 2569
            self.note(f"หลังคา {rf['id']}: พื้นที่ตามแนวลาด {area:.2f} ตร.ม. (ข้อมูล ไม่คิดเงิน)")
        for sec_id, L in steel_len.items():
            sec = self.secs[sec_id]
            w = 0.05 if hip_roof else 0.03
            pieces = round_pieces(L * (1 + w) / self.s["steel_piece_len"])
            kg = pieces * self.s["steel_piece_len"] * sec["kg_m"]
            it = self.add("1.1.19", f"steel_{sec_id}", f"เหล็กรูปพรรณ {sec.get('name', sec_id)} ({sec['kg_m']:g} กก./ม.)", "กก.",
                          kg, None, task="roof_frame",
                          note=f"ยาวรวม {L:.2f} ม. เผื่อ {w*100:g}% = {pieces} ท่อน × {self.s['steel_piece_len']:g} ม.")
            it["from"] = steel_src[sec_id]
            it["parts"] = {"roof_frame": {"q": kg, "from": steel_src[sec_id]}}
            it["pieces"] = pieces
            it["by_src"] = {m: ln * sec["kg_m"] for m, ln in steel_mem[sec_id].items()}
            it["calc"] = {m: [LN("", f"{N(sec['kg_m'])} กก./ม. × ยาว {N(ln)}", ln * sec["kg_m"], "กก.")] for m, ln in steel_mem[sec_id].items()}
            pl_ = self.s["steel_piece_len"]
            it["calc_sum"] = [LN("ปัดเป็นท่อนเต็ม", f"ปัดขึ้น(ยาวรวม {N(L)} × {N(1 + w)} / ท่อนละ {N(pl_)}) × {N(pl_)} × {N(sec['kg_m'])} กก./ม.", kg, "กก.", f"เผื่อ {w * 100:g}% = {pieces} ท่อน")]
        # ทาสีกันสนิม: เส้นรอบรูปหน้าตัด × ความยาวจริง (ไม่รวมเผื่อ) — เหล็กรีดเย็นคิด 2 ด้าน (ตกลงกับ Earth 18 ต.ค. 2569)
        paint, srcs, unk, pbs, pcal = 0.0, [], [], {}, {}
        for sec_id, L in steel_len.items():
            per = steel_perimeter(self.secs[sec_id])
            if per is None:
                unk.append(sec_id)
                continue
            paint += per * L
            srcs += steel_src[sec_id]
            for m, ln in steel_mem[sec_id].items():
                pbs[m] = pbs.get(m, 0) + per * ln
                pcal.setdefault(m, []).append(LN("", f"รอบรูป {steel_perimeter(self.secs[sec_id], True)} × ยาว {N(ln)}", per * ln, "ตร.ม."))
        if paint:
            sp = ((self.m.get("steel_paint") or {}).get("spec") or "").strip()   # 6f: ข้อความรายการทาสีเหล็กตามแบบ (ผูกราคาเดิม)
            it = self.add("1.1.19", "paint_rust", sp or "ทาสีกันสนิมโครงเหล็ก", "ตร.ม.", paint, None, task="roof_frame",
                          note="เส้นรอบรูปหน้าตัด × ความยาวจริง; เหล็กรีดเย็นนับผิว 2 ด้าน")
            it["from"] = srcs
            it["parts"] = {"roof_frame": {"q": paint, "from": srcs}}
            it["by_src"] = pbs; it["calc"] = pcal
        if unk:
            self.note("ทาสีกันสนิม: ยังไม่รู้เส้นรอบรูปหน้าตัด " + ", ".join(unk))

    # ------------------------------------------------------------ ผนัง ช่องเปิด
    def _walls(self):
        ot = self.m.get("opening_types", {})
        open_by_wall = defaultdict(list)
        for o in self.m.get("openings", []):
            open_by_wall[o["wall"]].append(o)
        wall_t = {}
        for w in self.m.get("walls", []):
            pts = w["path"]
            L = sum(dist2(pts[i], pts[i + 1]) for i in range(len(pts) - 1))
            if w.get("rise") and L > 0:   # ผนังวางเอียงตามพื้นลาด: ยาวตามแนวลาด
                L = math.hypot(L, w["rise"])
            # หักเสาที่ผนังชน (เสาที่อยู่บนแนวผนัง ภายในช่วงความสูงผนัง)
            ded = 0.0
            for i in range(len(pts) - 1):
                a, b = pts[i], pts[i + 1]
                seg = dist2(a, b)
                if seg < 1e-9:
                    continue
                u = ((b[0] - a[0]) / seg, (b[1] - a[1]) / seg)
                for key, cols in self.col_at.items():
                    t = (key[0] - a[0]) * u[0] + (key[1] - a[1]) * u[1]
                    off = abs((key[0] - a[0]) * u[1] - (key[1] - a[1]) * u[0])
                    if off > w["t"] / 2 + 0.15 or t < -1e-6 or t > seg + 1e-6:
                        continue
                    if not any(min(self.mem_geom(c)[0][2], self.mem_geom(c)[1][2]) < w["top"] and
                               max(self.mem_geom(c)[0][2], self.mem_geom(c)[1][2]) > w["bottom"] for c in cols):
                        continue
                    half = self._col_half(key, u)
                    # เสาที่ปลายผนังหักครึ่งเดียว
                    ded += half * (1 if (t < half + 1e-6 or t > seg - half - 1e-6) else 2)
            H = w["top"] - w["bottom"]
            gross = max(L - ded, 0) * H
            opens = sum(open_area(ot[o["type"]]) for o in open_by_wall[w["id"]] if o["type"] in ot)
            net = max(gross - opens, 0)
            ope = "".join(f" − ช่องเปิด {open_expr(ot[o['type']])}" for o in open_by_wall[w["id"]] if o["type"] in ot)
            le = lambda v: f"(ยาว {N(v)} − หักเสา {N(ded)})" if ded else f"ยาว {N(v)}"
            nete = (f"{le(L)} × สูง {N(H)}{ope}" if L > ded and gross > opens else "0")
            netp = f"({nete})" if ope else nete
            if w["kind"] == "rc":   # ผนัง คสล. หล่อในที่: คอนกรีต + ไม้แบบ 2 ด้าน (ไม่ใช่งานก่อ) — ยาวตามแนวราบ (ผนังเอียงเป็นสี่เหลี่ยมด้านขนาน)
                Lh = sum(dist2(pts[i], pts[i + 1]) for i in range(len(pts) - 1))
                net = max(max(Lh - ded, 0) * H - opens, 0)
                lt = self.slab_lift(w["bottom"])
                rce = f"({le(Lh)} × สูง {N(H)}{ope})" if net > 0 else "0"
                name, key = self.conc_name(w.get("material"))
                self.add("1.1.12", key, name, "ลบ.ม.", net * w["t"], w["id"], task=lt,
                         calc=LN("", f"{rce} × หนา {N(w['t'])}", net * w["t"], "ลบ.ม."))
                self.add("1.1.7", "formwork", "ไม้แบบหล่อคอนกรีต", "ตร.ม.", 2 * net, w["id"], task=lt,
                         calc=LN("", f"{rce} × 2 ด้าน", 2 * net, "ตร.ม."))
                wd = (self.design.get("walls") or {}).get(w["id"])   # มีรายการ = กำหนดเหล็กแล้ว (เช่น อยู่ในเหล็กปลอกของกล่องทางลาดที่ผูกกับพื้น)
                if not wd:
                    self.note(f"ผนัง คสล. {w['id']}: ยังไม่มีเหล็กเสริม")
                continue
            if w["kind"] == "other":   # แผง/ระแนง/คัน (ไม่ใช่งานก่อ) — ปริมาณอยู่ในแถวงานผิวของชิ้นนั้นแล้ว (Earth 22 พ.ย. 2569)
                continue
            patt = (w.get("look") or {}).get("pattern")   # ผนังบล็อกช่องลม/บล็อกแก้ว (kind block + ลาย) แยกแถวตามลาย — Earth 10 ธ.ค. 2569 (W-A1 ท12)
            wk, wn = (f"wall_{patt}", WALL_PATT_NAME[patt]) if patt in WALL_PATT_NAME else (f"wall_{w['kind']}", WALL_NAME.get(w["kind"], "ผนัง"))
            # หนาไม่เท่ากัน = คนละแถว (ราคาต่างกัน): ความหนาแรกที่พบใช้ key เดิม ที่เหลือลงท้าย _t<ซม.> · อิฐมอญแยกครึ่ง/เต็มแผ่นด้วย kind อยู่แล้ว
            if not w["kind"].startswith("brick_mon") and abs(wall_t.setdefault(wk, w["t"]) - w["t"]) > 1e-6:
                wk += f"_t{w['t']*100:g}"
            self.add("1.2.3", wk, wn + f" หนา {w['t']*100:g} ซม.", "ตร.ม.",
                     net, w["id"], task=w.get("task") or "wall", work=w.get("work"),
                     calc=LN("", nete, net, "ตร.ม."))
            sides = w.get("finish_sides", 2)
            pa = w.get("plaster_area")   # พื้นที่ฉาบที่ระบุไว้ (เช่น ฉาบเฉพาะด้านทาสี ด้านกรุกระเบื้องไม่ฉาบ) — ใช้แทน สุทธิ × จำนวนด้าน
            if w.get("plaster") and pa:
                pk = "aac" if w["kind"] == "aac" else "brick"
                for sd, nm in (("int", "ภายใน"), ("ext", "ภายนอก")):
                    if pa.get(sd, 0) > 0:
                        it = self.add("1.2.4", f"plaster_{sd}_{pk}", f"ฉาบปูนเรียบผนัง{nm}" + (" (อิฐมวลเบา)" if pk == "aac" else ""), "ตร.ม.", pa[sd], w["id"],
                                      task="plaster", calc=Q.wall_side_lines(w, sd, pa[sd], self.m))
                        it["spec"] = {"t": "plaster", "side": sd, "wall": w["kind"]}
            elif w.get("plaster") and sides:
                ext = 1 if (w.get("exterior") and sides >= 1) else 0
                pk = "aac" if w["kind"] == "aac" else "brick"
                if sides - ext:
                    it = self.add("1.2.4", f"plaster_int_{pk}", "ฉาบปูนเรียบผนังภายใน" + (" (อิฐมวลเบา)" if pk == "aac" else ""), "ตร.ม.", net * (sides - ext), w["id"], task="plaster",
                                  calc=LN("", f"{netp} × {sides - ext} ด้าน", net * (sides - ext), "ตร.ม."))
                    it["spec"] = {"t": "plaster", "side": "int", "wall": w["kind"]}
                if ext:
                    it = self.add("1.2.4", f"plaster_ext_{pk}", "ฉาบปูนเรียบผนังภายนอก" + (" (อิฐมวลเบา)" if pk == "aac" else ""), "ตร.ม.", net, w["id"], task="plaster",
                                  calc=LN("", nete, net, "ตร.ม."))
                    it["spec"] = {"t": "plaster", "side": "ext", "wall": w["kind"]}
            pna = w.get("paint_area")   # พื้นที่ทาสีที่ระบุไว้ (เช่น ด้านบุกระเบื้องบางส่วน/ทาสีชนิดอื่น) — ใช้แทน สุทธิ × จำนวนด้าน
            if w.get("paint") and pna:
                for sd, key, nm in (("int", "paint_int", "ทาสีน้ำอะคริลิกภายใน"), ("ext", "paint_ext", "ทาสีน้ำอะคริลิกภายนอก")):
                    if pna.get(sd, 0) > 0:
                        self.add("1.2.7", key, nm, "ตร.ม.", pna[sd], w["id"], task="paint", calc=Q.wall_side_lines(w, sd, pna[sd], self.m, what="ทาสี"))
            elif w.get("paint") and sides:
                if w.get("exterior") and sides == 2:
                    self.add("1.2.7", "paint_ext", "ทาสีน้ำอะคริลิกภายนอก", "ตร.ม.", net, w["id"], task="paint", calc=LN("", nete, net, "ตร.ม."))
                    self.add("1.2.7", "paint_int", "ทาสีน้ำอะคริลิกภายใน", "ตร.ม.", net, w["id"], task="paint", calc=LN("", nete, net, "ตร.ม."))
                elif w.get("exterior"):   # ผนังนอกทาสีด้านเดียว = ด้านนอก (เหมือนฉาบ)
                    self.add("1.2.7", "paint_ext", "ทาสีน้ำอะคริลิกภายนอก", "ตร.ม.", net, w["id"], task="paint", calc=LN("", nete, net, "ตร.ม."))
                else:
                    self.add("1.2.7", "paint_int", "ทาสีน้ำอะคริลิกภายใน", "ตร.ม.", net * sides, w["id"], task="paint", calc=LN("", f"{netp} × {sides} ด้าน", net * sides, "ตร.ม."))
            for o in open_by_wall[w["id"]]:
                t = ot.get(o["type"])
                if t and not self.explicit_lintel and w["kind"] in ("brick_mon", "brick_mon_full", "aac", "block", "block_07"):
                    ext = self.s["lintel_extra"]
                    run = (t["w"] + 2 * ext) * (2 if t.get("sill", 0) > 0 else 1) + 2 * t["h"]   # ทับหลัง (+ธรณี) + เสาเอ็น 2 ข้าง
                    it = self.add("1.2.3", "lintel", "เสาเอ็น-ทับหลัง คสล. รอบช่องเปิด", "ม.", run, o["id"], task="wall",
                                  calc=LN("", f"ทับหลัง{'และธรณี 2 ×' if t.get('sill', 0) > 0 else ''} ({N(t['w'])} + 2 × {N(ext)}) + เสาเอ็น 2 × {N(t['h'])}", run, "ม."))
                    it.setdefault("spec", {"t": "lintel", "wall": w["kind"], "wt": w["t"]})
        for o in self.m.get("openings", []):
            t = ot.get(o["type"])
            if t and t.get("kind") != "opening":   # ช่องโล่งไม่มีบาน ไม่เป็นรายการ
                it = self.add("1.2.6", f"open_{o['type']}", f"{t.get('desc', o['type'])} ({o['type']} {t['w']:g}×{t['h']:g} ม.)",
                         "ชุด", 1, o["id"], count=True, task="opening")
                it["spec"] = {"t": "opening", "kind": t.get("kind", ""), "w": t["w"], "h": t["h"], "desc": t.get("desc", "")}
        if self.explicit_lintel:
            for x in self.m.get("members", []):
                if x["type"] in ("stiffener", "lintel"):
                    p, q = self.mem_geom(x); L = math.dist(p, q)
                    it = self.add("1.2.3", "lintel", "เสาเอ็น-ทับหลัง คสล.", "ม.", L, x["id"], task="wall",
                                  calc=LN("เสาเอ็น" if x["type"] == "stiffener" else "ทับหลัง/คานเอ็น", f"ยาว {N(L)}", L, "ม."))
                    it.setdefault("spec", {"t": "lintel"})
            self.note("เสาเอ็น-ทับหลัง: คิดจากชิ้นเสาเอ็น/ทับหลังในโมเดล (ความยาวจริง)")
        else:
            self.note("เสาเอ็น-ทับหลัง: คิดเฉพาะรอบช่องเปิด (ทับหลัง+ธรณี ยาว w+2×0.30 และเสาเอ็น 2 ข้างสูง h) ยังไม่รวมเสาเอ็นกลางผนัง/ปลายผนัง")

    # ------------------------------------------------------------ งานผิว
    def _finishes(self):
        code = {"floor": "1.2.5", "wall": "1.2.5", "skirting": "1.2.5", "counter": "1.2.5", "railing": "1.2.5",
                "ceiling": "1.2.2", "other": "1.2.5"}
        for f in self.m.get("finishes", []):
            if f.get("counted_by") == "wall":   # ผิวทาสีรายด้านไว้แสดง 3D — ปริมาณฉาบ/ทาสีคิดจาก plaster_area / paint_area ของผนังแล้ว
                continue
            if f.get("of"):   # รูปทรงของชิ้นที่มีอยู่แล้ว (โคม บานประตูรั้ว ฯลฯ) ปริมาณอยู่ที่ชิ้นนั้น
                continue
            if f.get("cat") in SEP_CATS and f["cat"] not in self.include:   # เครื่องเรือน/ภูมิทัศน์: เป็นชิ้นในโมเดล แต่ไม่รวมใน BOQ งานก่อสร้างจนกว่าจะเลือก
                self.note(f"{SEP_CATS[f['cat']]}: มีในโมเดล ยังไม่รวมในปริมาณงานก่อสร้าง")
                continue
            if f["kind"] == "struct":   # ผิวโครงสร้างที่โผล่ (เสา คาน): ฉาบโครงสร้าง + ทาสี (ผิว 1) หรือบุผิวตาม spec (กระเบื้อง ฯลฯ ไม่ฉาบ)
                for fc in f.get("faces", []):
                    a = math.dist(fc["p"][0], fc["p"][1]) * (fc["z"][1] - fc["z"][0])
                    if a < 1e-4:
                        continue
                    sd = "ext" if fc.get("ext") else "int"; nm = "ภายนอก" if sd == "ext" else "ภายใน"
                    calc = LN("", f"กว้าง {N(math.dist(fc['p'][0], fc['p'][1]))} × สูง {N(fc['z'][1] - fc['z'][0])}", a, "ตร.ม.")
                    if str(fc.get("tag", "1")) == "1":
                        it = self.add("1.2.4", f"plaster_struct_{sd}", f"ฉาบปูนโครงสร้าง (เสา คาน) {nm}", "ตร.ม.", a, f["id"], task="plaster", calc=calc)
                        it["spec"] = {"t": "plaster", "side": sd, "struct": True}
                        self.add("1.2.7", f"paint_{sd}", f"ทาสีน้ำอะคริลิก{nm}", "ตร.ม.", a, f["id"], task="paint", calc=calc)
                    else:
                        sp = fc.get("spec") or f["spec"]
                        it = self.add("1.2.5", f"fin_wall_{sp}", sp, "ตร.ม.", a, f["id"], task="finish", calc=calc)
                        it["spec"] = {"t": "finish", "kind": "wall", "desc": sp}
                continue
            if f.get("qty") is not None:
                q, unit = f["qty"], f.get("unit", "")
            elif f.get("rects"):
                q, unit = sum(abs(r[2] - r[0]) * abs(r[3] - r[1]) for r in f["rects"]), "ตร.ม."
            elif f.get("polygon"):
                q, unit = poly_area(f["polygon"]) - sum(poly_area(h) for h in f.get("holes", [])), "ตร.ม."   # หักช่อง (holes) เช่น รางน้ำที่คิดแยก
            elif f.get("wall") and f.get("height"):
                w = next((w for w in self.m.get("walls", []) if w["id"] == f["wall"]), None)
                pts = w["path"] if w else []
                q, unit = sum(dist2(pts[i], pts[i + 1]) for i in range(len(pts) - 1)) * f["height"], "ตร.ม."
            else:
                self.note(f"งานผิว {f['id']}: ไม่มีขนาดให้คิด")
                continue
            if f["kind"] in ("skirting", "railing", "counter") and not f.get("unit"):
                unit = "ม."
            fcal = Q.fin_lines(f, q, unit, self.m) if unit not in Q.COUNT_UNITS else None
            it = self.add(code[f["kind"]], f"fin_{f['kind']}_{f['spec']}", f["spec"], unit, q, f["id"],
                          task=self.finish_task(f, f["spec"], unit), calc=fcal)
            it["spec"] = {"t": "finish", "kind": f["kind"], "desc": f["spec"]}
            if f["kind"] == "ceiling" and unit == "ตร.ม." and "ทาสี" in f["spec"]:   # ฝ้าที่สเปกให้ทาสี → แถวทาสีฝ้า พื้นที่เท่าฝ้า (Earth 22 พ.ย. 2569)
                it = self.add("1.2.7", "paint_ceiling", "ทาสีน้ำอะคริลิกฝ้าเพดาน", "ตร.ม.", q, f["id"], task="paint",
                              calc=fcal)
                it["spec"] = {"t": "paint", "ceiling": True}

    def finish_task(self, f, spec, unit):
        """งานในแผนของงานผิว (Earth 22 พ.ย. 2569): ฝ้า → งานฝ้า · อุปกรณ์หลังคา (เชิงชาย ปั้นลม ครอบ แฟลชชิ่ง ตะเข้ราง) → งานมุงหลังคา
        · พื้นคอนกรีตขัด (ไม่ปู) → งานโครงสร้างระดับที่เทพื้นนั้น · ของเป็นชุด (กระจก ราวจับ ป้าย) → งานติดตั้งอุปกรณ์ · ที่เหลือ → งานปูพื้น/บุผนัง"""
        if f["kind"] == "ceiling":
            return "ceiling"
        if f["kind"] == "other" and FIN_ROOF_RE.search(spec or ""):
            return "roof_cover"
        if f["kind"] == "floor" and FIN_CAST_RE.search(spec or ""):
            return self.slab_lift(f.get("z", self.GL))
        if unit == "ชุด":
            return "mep_fix"
        return "finish"

    # ------------------------------------------------------------ งานระบบ (หลักเกณฑ์ 2569 ข้อ 4.3–4.4)
    def _mep(self):
        el = ((self.m.get("mep") or {}).get("electrical")) or {}
        pt = el.get("point_types", {})
        for i, p in enumerate(el.get("points", [])):
            t = pt.get(p["type"], {})
            it = self.add("1.4", f"pt_{p['type']}", "จุด" + POINT_NAME.get(t.get("kind"), p["type"]) + (f" ({t['desc']})" if t.get("desc") else ""), "จุด", 1,
                          p.get("id"), count=True, task="mep_fix")
            it["spec"] = {"t": "point", "kind": t.get("kind"), "desc": t.get("desc", "")}
        for pnl in el.get("panels", []):
            nm = pnl.get("desc") or f"ตู้ไฟฟ้า {pnl.get('ways', '')} ช่อง {pnl.get('main', '')}".strip()   # desc = ชนิดตู้ตามแบบ (ไม่มีในแบบ = ถาม Earth)
            if pnl.get("main") and pnl["main"] not in nm: nm += f" พร้อมเมน {pnl['main']}"
            it = self.add("1.4", "panel", nm, "ชุด", 1, pnl["id"], count=True, task="mep_fix")
            it["spec"] = {"t": "panel", "desc": nm, "ways": pnl.get("ways"), "phase": pnl.get("phase", 1)}
            if pnl.get("set"): continue   # ตู้ที่ขายครบชุดรวมลูกย่อย → แถวเดียว (panels[].set: true)
            for ci in el.get("circuits", []):   # ลูกย่อยแยกแถวตามชนิด/ขนาด — ซื้อแยกจากตู้+เมน (Earth 22 ธ.ค. 2569)
                bk = ci.get("breaker")
                if ci.get("panel") != pnl["id"] or not bk: continue
                it = self.add("1.4", f"breaker_{bk}", f"เบรกเกอร์ลูกย่อย {bk}", "ตัว", 1, pnl["id"], count=True, task="mep_fix")
                it["spec"] = {"t": "breaker", "desc": bk}
        if el.get("points"):
            self._branch_circuits(el)
            self._misc_elec()
        pl = ((self.m.get("mep") or {}).get("plumbing")) or {}
        ft = pl.get("fixture_types", {})
        for i, f in enumerate(pl.get("fixtures", [])):
            t = ft.get(f["type"], {})
            it = self.add("1.3", f"fx_{f['type']}", FIXTURE_NAME.get(t.get("kind"), f["type"]) + (f" ({t['desc']})" if t.get("desc") else ""), "ชุด", 1,
                          f.get("id"), count=True, task="mep_fix")
            it["spec"] = {"t": "fixture", "kind": t.get("kind"), "desc": t.get("desc", "")}
            for ak, an, cond in FIXTURE_ACC.get(t.get("kind"), []):
                if cond:
                    where, rx = cond
                    if where == "wall" and t.get("mount") == "counter":
                        continue
                    if not re.search(rx, t.get("desc", "")):
                        continue
                it = self.add("1.3", f"acc_{ak}", an, "ชุด", 1, f.get("id"), count=True, task="mep_fix",
                              note="อุปกรณ์ประกอบสุขภัณฑ์ นับตามจำนวนสุขภัณฑ์")
                it["spec"] = {"t": "fixture_acc", "kind": ak}
        for e in pl.get("equipment", []):
            it = self.add("1.3", f"eq_{e['kind']}", EQUIP_NAME.get(e["kind"], e["kind"]) + (f" {e['size']}" if e.get("size") else ""), "ชุด", 1,
                          e.get("id"), count=True, task="mep_ext")
            it["spec"] = {"t": "equip", "kind": e["kind"], "size": e.get("size", "")}
            if e.get("pit"):
                self._pit(e)
        if pl.get("fixtures") or pl.get("pipes"):
            self._pipes(pl)

    def _pit(self, e):
        """บ่อฝังถัง/อุปกรณ์ (equipment.pit): ขุดดินกติกาเดียวกับฐานราก + ทรายถมรอบถัง
        pit = {a, b: ขนาดบ่อ (ม.), bottom: ระดับก้นหลุม (ใต้ชั้นรองล่างสุด), fill: {bottom, top, material} ทรายถมรอบ, work}"""
        s, pt = self.s, e["pit"]
        a, b, bot = pt["a"], pt.get("b", pt["a"]), pt["bottom"]
        depth = self.GL - bot
        wk, tk = pt.get("work"), pt.get("task") or "mep_ext"
        if depth <= 0:
            return
        if depth <= s["excav_deep"]:
            exc = a * b * depth
            self.add("1.1.2", "excav", "งานขุดดินฐานรากและถมคืน (ลึกไม่เกิน 2.00 ม.)", "ลบ.ม.", exc, e["id"], waste=s["excav_waste"], task=tk, work=wk,
                     calc=LN("", f"บ่อ {N(a)} × {N(b)} × ลึก {N(depth)}", exc, "ลบ.ม."), note="ว480 ข้อ 1.3 ขุดหลุมแล้วถมกลับ รวมถมคืนในรายการเดียว")
        else:
            mg = s["excav_deep_margin"]
            exc = (a + 2 * mg) * (b + 2 * mg) * depth
            self.add("1.1.2", "excav_deep", "งานขุดดินฐานรากและถมคืน (ลึกเกิน 2.00 ม.)", "ลบ.ม.", exc, e["id"], task=tk, work=wk,
                     calc=LN("", f"(บ่อ {N(a)} + 2 × {N(mg)}) × ({N(b)} + 2 × {N(mg)}) × ลึก {N(depth)}", exc, "ลบ.ม."))
            self.note(f"บ่อ {e['id']} ขุดลึก {depth:.2f} ม. เกิน 2 ม. — พิจารณาค่าใช้จ่ายพิเศษระบบป้องกันดินพัง")
        fl = pt.get("fill")
        if fl:
            h = fl["top"] - fl["bottom"]
            dims = e.get("dims") or [0, 0, 0]
            v_eq = math.pi * (dims[0] / 2) * (dims[1] / 2) * min(h, dims[2])   # ถังทรงกลม (ประมาณเป็นทรงกระบอก)
            v = max(a * b * h - v_eq, 0)
            it = self.add("1.1.4", "sand_fill", fl.get("name", "ทรายหยาบถมรอบถัง (บดอัดแรงคน)"), "ลบ.ม.", v, e["id"], waste=s["sand_waste"], task=tk, work=wk,
                          calc=LN("", f"บ่อ {N(a)} × {N(b)} × สูง {N(h)} − ถัง π × {N(dims[0] / 2)} × {N(dims[1] / 2)} × {N(min(h, dims[2]))}" if v > 0 else "0", v, "ลบ.ม."))

    def _branch_circuits(self, el):
        """ท่อร้อยสาย/สายวงจรย่อย: เดินระดับ route_height แบบมุมฉาก แผง → จุดใกล้สุด → จุดถัดไป (เพื่อนบ้านใกล้สุด) + ดิ่งลงจุด"""
        H = el.get("route_height")
        panels = {p["id"]: p for p in el.get("panels", [])}
        circuits = {c["id"]: c for c in el.get("circuits", [])}
        if H is None:
            self.note("ไฟฟ้า: ไม่มี route_height — ยังไม่คิดความยาวท่อ/สาย")
            return
        by_c = defaultdict(list)
        for p in el.get("points", []):
            by_c[p.get("circuit")].append(p)
        conduit = el.get("conduit") or "ท่อร้อยสาย"
        wire_t = el.get("wire_type") or "สายไฟ"
        drop = lambda z: max(0.0, H - z)
        svc = el.get("service") or {}
        if svc.get("length"):   # สายเมน มิเตอร์ → แผง (ระยะที่ผู้ใช้ใส่)
            Ls, pid = float(svc["length"]), (el.get("panels") or [{}])[0].get("id")
            sc = svc.get("conduit") or conduit
            it = self.add("1.4", f"conduit_{sc}", f"ท่อร้อยสายเมน {sc}", "ม.", Ls, pid, waste=self.s["branch_conduit_waste"], task="mep_rough", calc=LN("สายเมน", f"ระยะ {N(Ls)}", Ls, "ม."),
                          note="สายเมน มิเตอร์ → แผง ตามระยะที่ระบุ")
            it["spec"] = {"t": "conduit", "conduit": sc}
            ws, wt, n = svc.get("wire_size"), svc.get("wire_type") or wire_t, svc.get("conductors") or 2
            self._wire(wt, ws, n, Ls, pid, f"สายเมน {n} เส้น × {Ls:g} ม." if not CABLE_RE.search(wt or "") else f"สายเมน {n} แกน × {Ls:g} ม.", "สายเมน")
        if svc:   # จุดรับไฟเข้าอาคาร: แท่งกราวด์ + แร็ค 1 ชุดต่อจุด (Earth 22 พ.ย. 2569) · แร็ค 2 ช่อง (1 เฟส) / 4 ช่อง (3 เฟส)
            pid = (el.get("panels") or [{}])[0].get("id")
            rod = svc.get("ground_rod") or 'แท่งกราวด์ 1/2" ยาว 1.00 ม. พร้อมหัวต่อ'
            it = self.add("1.4", "ground_rod", rod, "ชุด", 1, pid, count=True, task="mep_fix", note="1 ชุดต่อจุดรับไฟเข้าอาคาร")
            it["spec"] = {"t": "elec_acc", "kind": "ground_rod"}
            ways = 4 if svc.get("phase") == 3 else 2
            it = self.add("1.4", f"rack_{ways}", f"แร็คไฟฟ้า {ways} ช่อง พร้อมลูกถ้วย", "ชุด", 1, pid, count=True, task="mep_fix", note="1 ชุดต่อจุดรับไฟเข้าอาคาร")
            it["spec"] = {"t": "elec_acc", "kind": "rack", "ways": ways}
            gw = svc.get("ground_wire")   # สายต่อหลักดิน ตู้ → หลักดิน ในท่อของตัวเอง (Earth 22 ธ.ค. 2569)
            if gw:
                Lg = sum(math.dist(a, b) for a, b in zip(gw["pts"], gw["pts"][1:]))
                gt = wire_t if not CABLE_RE.search(wire_t) else "IEC 01 (THW)"
                it = self.add("1.4", f"wire_ground_{gt}_{gw['size']}", f"สายดิน {gt} {gw['size']} ตร.มม. (สีเขียว)", "ม.", Lg, pid, waste=self.s["branch_wire_waste"], task="mep_rough",
                              note="สายต่อหลักดิน ตู้ → หลักดิน; เผื่อยาว 15%", calc=LN("สายต่อหลักดิน", Q.path(gw["pts"]), Lg, "ม."))
                it["spec"] = {"t": "wire", "wire": gt, "size": gw["size"], "ground": True}
                it = self.add("1.4", f"conduit_{conduit}", f"ท่อร้อยสายวงจรย่อย {conduit}", "ม.", Lg, pid, waste=self.s["branch_conduit_waste"], task="mep_rough",
                              note="ตามแนวท่อร้อยสายในโมเดล; เผื่อยาว 15%", calc=LN("สายต่อหลักดิน", Q.path(gw["pts"]), Lg, "ม."))
                it["spec"] = {"t": "conduit", "conduit": conduit}
        if el.get("conduits"):   # แนวท่อร้อยสายที่เก็บไว้ในโมเดล → ความยาวจริงของแนว (แถว % เบ็ดเตล็ด เพิ่มใน _mep หลังคิดท่อ/สายครบ) → ใช้ความยาวจริงของแนว ไม่ประมาณใหม่
            for r in el["conduits"]:   # คิดรายเส้น (แหล่งที่มา = id แนวท่อ) — แผนงาน/3D รู้ว่าแนวไหนอยู่งานไหน
                L = sum(math.dist(r["pts"][i], r["pts"][i + 1]) for i in range(len(r["pts"]) - 1))
                cid = r.get("circuit"); c = circuits.get(cid)
                if not c or c.get("panel") not in panels:
                    self.note(f"ไฟฟ้า: แนวท่อวงจร {cid} ไม่มีวงจร/แผงที่อ้างถึง — ไม่ได้คิด")
                    continue
                rc = r.get("conduit") or conduit   # ท่อบางเส้นใหญ่กว่าปกติเพราะสายมาก (conduits[].conduit)
                it = self.add("1.4", f"conduit_{rc}", f"ท่อร้อยสายวงจรย่อย {rc}", "ม.", L, r["id"],
                              waste=self.s["branch_conduit_waste"], task="mep_rough", note="ตามแนวท่อร้อยสายในโมเดล; เผื่อยาว 15%", calc=LN("", Q.path(r["pts"]), L, "ม."))
                it["spec"] = {"t": "conduit", "conduit": rc}
            sets = {}
            runs, broken = wire_runs(el, sets)
            for (cid, src), L in runs.items():
                c = circuits[cid]
                self._wire(wire_t, c.get("wire_size"), c.get("conductors") or 2, L, src, "เดินจากตู้ตามแนวท่อ; หลังสวิตช์แยก L N ของแต่ละสวิตช์ (ท่อร่วมกันก็คิดแยก); เผื่อยาว 15%", f"วงจร {cid}",
                           " + ".join((f"{q} ชุดหลังสวิตช์ × " if q > 1 else "") + N(v) for q, v in sorted(sets[(cid, src)].items())))
                self._ground(c, wire_t, sum(sets[(cid, src)].values()), src)   # สายดินเส้นเดียวต่อท่อ ไม่แยกตามสวิตช์
            for cid, why in broken:      # ท่อไม่ต่อถึงกัน → วงจรนั้นคิดแบบเดิม (ท่อของวงจร × จำนวนสาย)
                self.note(f"ไฟฟ้า: วงจร {cid} แนวท่อไม่ต่อถึง {why} — คิดสาย = ความยาวท่อของวงจร × จำนวนสาย (อาจขาด)")
                c = circuits[cid]
                for r in el["conduits"]:
                    if r.get("circuit") != cid: continue
                    L = sum(math.dist(u, v) for u, v in zip(r["pts"], r["pts"][1:]))
                    self._wire(wire_t, c.get("wire_size"), c.get("conductors") or 2, L, r["id"], "ความยาวท่อ × จำนวนสายในวงจร; เผื่อยาว 15%", f"วงจร {cid}", Q.path(r["pts"]))
                    self._ground(c, wire_t, L, r["id"])
            if not svc.get("length"):
                self.note("ไฟฟ้า: ยังไม่ได้ใส่ระยะสายเมน มิเตอร์ → แผง (mep.electrical.service.length)")
            return
        for cid, pts in by_c.items():
            c = circuits.get(cid)
            if not c or c.get("panel") not in panels:
                self.note(f"ไฟฟ้า: จุดในวงจร {cid} ไม่มีวงจร/แผงที่อ้างถึง — ไม่ได้คิดท่อ/สาย {len(pts)} จุด")
                continue
            pn = panels[c["panel"]]["xyz"]
            cur = (pn[0], pn[1])
            L = drop(pn[2])                       # แผงขึ้นไประดับเดินท่อ
            path = [list(pn), [pn[0], pn[1], max(H, pn[2])]]
            left = list(pts)
            while left:
                nxt = min(left, key=lambda q: abs(q["xyz"][0] - cur[0]) + abs(q["xyz"][1] - cur[1]))
                L += abs(nxt["xyz"][0] - cur[0]) + abs(nxt["xyz"][1] - cur[1]) + drop(nxt["xyz"][2])
                x, y, z = nxt["xyz"]
                self.routes.append({"id": f"EL-{cid}-{len(self.routes) + 1}", "kind": "conduit", "circuit": cid, "estimated": True,
                                    "pts": [[cur[0], cur[1], H], [x, cur[1], H], [x, y, H], [x, y, min(z, H)]]})
                cur = (x, y)
                left.remove(nxt)
            self.routes.append({"id": f"EL-{cid}-0", "kind": "conduit", "circuit": cid, "estimated": True, "pts": path})
            n = c.get("conductors") or 2
            if not c.get("conductors"):
                self.note(f"ไฟฟ้า: วงจร {cid} ไม่ระบุจำนวนสาย — ใช้ 2 เส้น")
            size = c.get("wire_size")
            it = self.add("1.4", f"conduit_{conduit}", f"ท่อร้อยสายวงจรย่อย {conduit}", "ม.", L, c["panel"],
                          waste=self.s["branch_conduit_waste"], task="mep_rough",
                          note="ประมาณจากตำแหน่งจุดในโมเดล เดินระดับฝ้าแบบมุมฉาก; เผื่อยาว 15%", calc=LN(f"วงจร {cid} ประมาณแนวท่อ", N(L), L, "ม."))
            it["spec"] = {"t": "conduit", "conduit": conduit}
            self._wire(wire_t, size, n, L, c["panel"], "ความยาวท่อ × จำนวนสายในวงจร; เผื่อยาว 15%", f"วงจร {cid}")
            self._ground(c, wire_t, L, c["panel"])
        self.note("ไฟฟ้า: คิดเฉพาะวงจรย่อย (แผง → จุด) ยังไม่รวมสายเมน/สายป้อน และค่าธรรมเนียมการไฟฟ้า")

    def _ground(self, c, wt, L, src):
        """สายดินของวงจร (circuit.ground = จำนวนเส้น, ground_size = ขนาด; ไม่ระบุขนาด = ขนาดสายวงจร) — แถวแยก THW สีเขียว (Earth 22 พ.ย. 2569)"""
        g = c.get("ground") or 0
        if not g:
            return
        size = c.get("ground_size") or c.get("wire_size")
        wt = wt if not CABLE_RE.search(wt or "") else "IEC 01 (THW)"   # สายหลายแกนไม่มีแกนดินแยก → สายดินแกนเดียว
        it = self.add("1.4", f"wire_ground_{wt}_{size}", f"สายดิน {wt} {size or ''} ตร.มม. (สีเขียว)".replace("  ", " "), "ม.", L * g, src,
                      waste=self.s["branch_wire_waste"], task="mep_rough", note="ความยาวท่อ × จำนวนสายดิน; เผื่อยาว 15%",
                      calc=LN(f"วงจร {c['id']}", f"ยาว {N(L)} × {N(g)} เส้น", L * g, "ม."))
        it["spec"] = {"t": "wire", "wire": wt, "size": size, "ground": True}

    def _misc_elec(self):
        """งานเบ็ดเตล็ดระบบไฟฟ้า (หลักเกณฑ์ 4.4 ค่าต่ำสุด): % ของค่าวัสดุท่อร้อยสาย / สายไฟ ทุกขนาด — ไม่มีค่าแรง (Earth 22 พ.ย. 2569)"""
        for t, key, label, pc in (("conduit", "misc_conduit", "งานเบ็ดเตล็ดท่อร้อยสายไฟ (Junction Box ข้อต่อ อุปกรณ์ยึด)", self.s["misc_conduit_pct"]),
                                  ("wire", "misc_wire", "งานเบ็ดเตล็ดสายไฟฟ้า (หางปลา เทปพันสาย ฯลฯ)", self.s["misc_wire_pct"])):
            keys = [it["key"] for it in self.items.values() if (it.get("spec") or {}).get("t") == t]
            if not keys or not pc:
                continue
            it = self.add("1.4", key, f"{label} (วัสดุ {pc * 100:g}% ของค่า{'ท่อร้อยสาย' if t == 'conduit' else 'สายไฟ'}, ไม่มีค่าแรง)", "งาน", 1, None,
                          count=True, task="mep_rough", note="หลักเกณฑ์งานอาคาร 2569 ข้อ 4.4 (ใช้ค่าต่ำสุด)")
            it["pct"] = {"of": keys, "mat": pc, "lab_of_mat": 0.0, "of_label": "ค่าท่อร้อยสาย" if t == "conduit" else "ค่าสายไฟ"}

    def _wire(self, wt, size, n, L, src, note, label="", expr=None):
        """สายไฟ: แกนเดียว = ยาว × จำนวนสาย · สายหลายแกน (VCT/NYY) = 1 เส้น n แกน ยาวเท่าท่อ — เก็บ runs {แหล่ง: {n: ยาว}} ให้เว็บสลับชนิดสายได้"""
        e = expr or N(L)
        if CABLE_RE.search(wt or ""):
            it = self.add("1.4", f"wire_{wt}_{n}C_{size}", (f"สายไฟฟ้า {wt} {n}x{size} ตร.มม." if size else f"สายไฟฟ้า {wt} {n} แกน"), "ม.", L, src,
                          waste=self.s["branch_wire_waste"], task="mep_rough", note=note.replace("ความยาวท่อ × จำนวนสายในวงจร", "สายหลายแกน 1 เส้นต่อวงจร ยาวเท่าท่อ"),
                          calc=LN(label, e, L, "ม."))
            it["spec"] = {"t": "wire", "wire": wt, "size": size, "cores": n}
        else:
            it = self.add("1.4", f"wire_{wt}_{size}", f"สายไฟฟ้า {wt} {size or ''} ตร.มม.".replace("  ", " "), "ม.", L * n, src,
                          waste=self.s["branch_wire_waste"], task="mep_rough", note=note,
                          calc=LN(label, f"{Q.par(e, 2 if ' ' in e else 1)} × {N(n)} เส้น", L * n, "ม."))
            it["spec"] = {"t": "wire", "wire": wt, "size": size}
        rs = it.setdefault("runs", {}).setdefault(src, {})
        rs[str(n)] = rs.get(str(n), 0.0) + L
        return it

    def _pipes(self, pl):
        GL = self.GL
        ft = pl.get("fixture_types", {})
        eq = pl.get("equipment", [])
        dm = pl.get("drain_material", "PVC ชั้น 8.5")   # ระบายน้ำ: แยกรายระบบได้ (soil_material ฯลฯ) ไม่ใส่ = drain_material (6e Earth 21 พ.ย.)
        mat = {"cw": pl.get("cw_material", "PVC ชั้น 13.5"), "hw": pl.get("hw_material", "PP-R"),
               "soil": pl.get("soil_material", dm), "waste": pl.get("waste_material", dm),
               "vent": pl.get("vent_material", dm), "rain": pl.get("rain_material", dm), "drain": dm}
        runs = defaultdict(float); src = defaultdict(list); est_note = defaultdict(list); plen = defaultdict(dict); pcal = defaultdict(dict)
        drawn = defaultdict(list)    # system -> จุดปลายท่อที่เขียนไว้
        served = defaultdict(set)    # system -> สุขภัณฑ์ที่ท่อในโมเดลระบุว่าต่อแล้ว (pipe.serves)
        for p in pl.get("pipes", []):
            served[p["system"]].update(p.get("serves", []))
            if p.get("with_fixture"):   # ท่อที่มากับสุขภัณฑ์ (ท่อน้ำทิ้งใต้อ่าง "พร้อมท่อน้ำทิ้ง…") ราคารวมในชุดสุขภัณฑ์ — ไม่เป็นแถว (Earth 10 ธ.ค. 2569)
                continue
            Lp = sum(math.dist(p["pts"][i], p["pts"][i + 1]) for i in range(len(p["pts"]) - 1))
            k = (p["system"], p.get("material") or mat[p["system"]], p["dia"])
            runs[k] += Lp; src[k].append(p["id"]); plen[k][p["id"]] = Lp
            pcal[k][p["id"]] = [LN("", Q.path(p["pts"]), Lp, "ม.")]
            drawn[p["system"]] += [p["pts"][0], p["pts"][-1]]
        # ประมาณแนวท่อสุขภัณฑ์ที่ไม่มีท่อของระบบนั้นมาถึง
        need = defaultdict(list)     # (system, dia) -> fixtures
        for f in pl.get("fixtures", []):
            kind = ft.get(f["type"], {}).get("kind")
            for sysn, dia in PIPE_DEFAULT.get(kind, []):
                sv = served[sysn] | ((served["soil"] | served["waste"]) if sysn in ("soil", "waste") else set())   # ท่อระบายที่เขียนเป็นโสโครกหรือน้ำทิ้ง ถือว่าต่อแล้วทั้งคู่ (เช่น โถปัสสาวะต่อท่อ S)
                if f.get("id") in sv or any(math.dist(f["xyz"], q) < 0.3 for q in drawn[sysn]):
                    continue
                need[sysn].append((f, dia))
        for sysn, items in need.items():
            tgt = next((e for k in SYS_TARGET.get(sysn, ()) for e in eq if e["kind"] == k), None)
            if not tgt:
                self.note(f"ท่อ{SYS_NAME[sysn]}: ไม่มีอุปกรณ์ปลายทาง ({', '.join(SYS_TARGET.get(sysn, ()))}) ในโมเดล — ไม่ได้ประมาณท่อของ "
                          + ", ".join(f.get("id") or f["type"] for f, _ in items))
                continue
            zr = GL - (self.s["cw_run_depth"] if sysn in ("cw", "hw") else self.s["drain_run_depth"])
            # ต้นไม้เชื่อมจุดใกล้สุด (Prim): สุขภัณฑ์แต่ละตัวต่อเข้าจุดที่ต่อแล้วซึ่งใกล้ที่สุด (เริ่มจากอุปกรณ์ปลายทาง)
            done = [tgt["xyz"]]
            left = list(items)
            while left:
                f, dia = min(left, key=lambda fd: min(abs(fd[0]["xyz"][0] - q[0]) + abs(fd[0]["xyz"][1] - q[1]) for q in done))
                q = min(done, key=lambda q: abs(f["xyz"][0] - q[0]) + abs(f["xyz"][1] - q[1]))
                Lr = abs(f["xyz"][2] - zr) + abs(f["xyz"][0] - q[0]) + abs(f["xyz"][1] - q[1])
                if q is tgt["xyz"]:
                    Lr += abs(tgt["xyz"][2] - zr)
                k = (sysn, mat[sysn], dia)
                fx, fy, fz = f["xyz"]
                rp = [[fx, fy, fz], [fx, fy, zr], [q[0], fy, zr], [q[0], q[1], zr]]
                if q is tgt["xyz"]:
                    rp.append(list(tgt["xyz"]))
                self.routes.append({"id": f"PP-{sysn}-{f.get('id') or f['type']}", "kind": "pipe", "system": sysn, "dia": dia,
                                    "estimated": True, "from": f.get("id"), "pts": rp})
                runs[k] += Lr; src[k].append(f.get("id") or f["type"]); plen[k][f.get("id") or f["type"]] = plen[k].get(f.get("id") or f["type"], 0) + Lr
                pcal[k].setdefault(f.get("id") or f["type"], []).append(LN("ประมาณแนวท่อ", N(Lr), Lr, "ม."))
                est_note[k].append(f.get("id") or f["type"])
                done.append([f["xyz"][0], f["xyz"][1], zr]); left.remove((f, dia))
        if not runs:
            return
        fit_of = defaultdict(list)
        for k, Lp in sorted(runs.items()):
            sysn, m_, dia = k
            key = f"pipe_{sysn}_{m_}_{dia}"
            note = "ยาวตามแนวท่อ + เผื่อ 10%"
            if est_note[k]:
                note += f" · ประมาณแนวท่อให้ (แบบไม่ได้เขียน): {', '.join(est_note[k])} — ตรวจกับแบบ"
            grp = ("SN-3.7" if sysn in ("soil", "waste", "vent", "rain", "drain") else "SN-3.8") if "PVC" in m_.upper() else \
                  ("SN-3.10" if re.search(r"PP-?R|PB|HDPE", m_, re.I) and sysn in ("cw", "hw") else None)
            it = self.add("1.3", key, f"ท่อ{SYS_NAME.get(sysn, sysn)} {m_} ⌀ {pipe_dia_label(m_, dia)}", "ม.", Lp, None,
                          waste=self.s["pipe_waste"], task="mep_rough", note=note)
            it["from"] = src[k]; it["parts"] = {"mep_rough": {"q": Lp, "from": src[k]}}; it["by_src"] = dict(plen[k]); it["calc"] = dict(pcal[k])
            it["spec"] = {"t": "pipe", "sys": sysn, "mat": m_, "dia": dia}
            if est_note[k]:
                it["estimated"] = True
            if grp:
                fit_of[grp].append(key)
            else:
                self.note(f"ท่อ {m_}: ไม่มีอัตรา % ข้อต่อ/เหล็กยึดใน ว480 ที่ผูกไว้ — ไม่ได้คิดรายการ %")
        # ข้อต่อ / เหล็กยึด / ทดสอบ-ทำความสะอาด-ทาสีสัญลักษณ์: % ของค่าท่อ ตาม ว480 ของท่อแต่ละชนิด (ตกลงกับ Earth 18 ต.ค. 2569)
        for grp, keys in fit_of.items():
            pc, cd = PIPE_PCT[grp], PIPE_PCT_CODES[grp]
            for part, label, code in (("fit", "ข้อต่อ ข้องอ อุปกรณ์", cd[0]), ("sup", "เหล็กยึดและรองรับท่อ", cd[1]),
                                      ("test", "ทดสอบ ทำความสะอาด ทาสีทำสัญลักษณ์ท่อ", cd[2])):
                if part == "test" and not self.s["pipe_test"]:   # งานเล็กปกติไม่คิด — เปิดเป็นตัวเลือกในข้อมูลโครงการ (Earth 22 พ.ย. 2569)
                    continue
                it = self.add("1.3", f"{part}_{grp}", f"{label} ท่อ{pc['name']} (วัสดุ {pc[part]*100:g}% ของค่าท่อ, ค่าแรง 30% ของค่าวัสดุ)",
                              "งาน", 1, None, count=True, task="mep_rough", note=f"ว480 {grp}-{code}")
                it["pct"] = {"of": keys, "mat": pc[part], "lab_of_mat": 0.30, "of_label": "ค่าท่อ"}

    # ------------------------------------------------------------ บันได: คอนกรีต ไม้แบบ (ช่วงพื้นเอียง + ชานพัก) และเหล็กตามผลออกแบบ
    def default_conc(self):
        return next((x["id"] for x in self.m.get("materials", []) if x.get("kind") == "concrete"), None)

    def level_of(self, z):
        return min(self.levels, key=lambda kk: abs(self.levels[kk] - z), default="?")

    def _stairs(self):
        c = self.s["cover"]
        for st in self.m.get("stairs", []):
            fl = st.get("flights") or []
            name, key = self.conc_name(st.get("material") or self.default_conc())
            dz = self.design.get("stairs") or {}
            fids = [st["id"] if len(fl) == 1 else f"{st['id']}#{k + 1}" for k in range(len(fl))]
            for k, f in enumerate(fl):
                fid = fids[k]
                d = dz.get(fid) or {}
                W, H, Lh = f["width"], f["top"] - f["bottom"], f["risers"] * f["going"]
                Li = math.hypot(Lh, H)
                t = d.get("waist") or f.get("waist") or 0.15
                lt = "lift:" + self.level_of(f["top"])
                self.src_task.setdefault(st["id"], lt)
                side = Li * t + Lh * H / (2 * f["risers"])   # ท้องบันได + ฟันเลื่อย (สามเหลี่ยมขั้นละ ลูกตั้ง×ลูกนอน/2)
                sde = f"ท้อง {N(Li)} × {N(t)} + ขั้น {N(Lh)} × {N(H)} / (2 × {f['risers']})"
                vol, fw = W * side, W * Li + H * W + 2 * side
                self.add("1.1.12", key + "_stair", name + " (บันได)", "ลบ.ม.", vol, st["id"], task=lt,
                         calc=LN(fid, f"กว้าง {N(W)} × ({sde})", vol, "ลบ.ม."))
                self.add("1.1.7", "formwork_stair", "ไม้แบบหล่อคอนกรีต (บันได)", "ตร.ม.", fw, st["id"], task=lt,
                         calc=LN(fid, f"ท้อง {N(W)} × {N(Li)} + ลูกตั้ง {N(H)} × {N(W)} + ข้าง 2 × ({sde})", fw, "ตร.ม."))
                if d.get("main_bar"):
                    dia, sp = d["main_bar"]; n = math.floor(W / sp) + 1
                    self.rebar(st["id"], dia, n * Li, self.bar_ln(f"{fid} เหล็กหลัก @{N(sp)}", n, Li), d.get("kind"))
                if d.get("dist_bar"):
                    dia, sp = d["dist_bar"]; n = math.floor(Li / sp) + 1
                    self.rebar(st["id"], dia, n * (W - 2 * c), self.bar_ln(f"{fid} เหล็กกันร้าว @{N(sp)}", n, W - 2 * c), d.get("kind"))
                if d.get("step_bar"):   # 29 พ.ย. 2569 (ชีต Stair1): เหล็กดัดตามลูกตั้ง/ลูกนอน ยาว H + Lh ไม่คิดขอ
                    dia, sp = d["step_bar"]; n = math.floor(W / sp) + 1; L1 = H + Lh
                    self.rebar(st["id"], dia, n * L1, LN(f"{fid} เหล็กตามขั้น @{N(sp)}", f"{n} เส้น × (ตั้ง {N(H)} + ราบ {N(Lh)})", n * L1, "ม."))
                if d.get("nose_bar"):   # เหล็กมุมจมูก 1 เส้นต่อขั้น
                    dia = d["nose_bar"][0]; L1 = W - 2 * c
                    self.rebar(st["id"], dia, f["risers"] * L1, LN(f"{fid} เหล็กมุมจมูก", f"{f['risers']} ขั้น × {N(L1)}", f["risers"] * L1, "ม."))
                tb = d.get("top_bar")   # ก้อน 7d: เหล็กบนสองปลาย k·Li + งอลง · กันร้าวใต้เหล็กบน
                if tb and d.get("main_bar"):
                    dia, sp = d["main_bar"]; n = math.floor(W / sp) + 1
                    for i, hk in enumerate(tb["hook"]):
                        L1 = tb["k"] * Li + hk
                        self.rebar(st["id"], dia, n * L1, LN(f"{fid} เหล็กบนปลาย {i + 1}", f"{n} เส้น × ({N(tb['k'])} × {N(Li)} + งอ {N(hk)})", n * L1, "ม."), d.get("kind"))
                    if d.get("dist_bar"):
                        dia2, sp2 = d["dist_bar"]; n2 = math.floor(tb["k"] * Li / sp2) + 1
                        self.rebar(st["id"], dia2, 2 * n2 * (W - 2 * c), LN(f"{fid} กันร้าวใต้เหล็กบน", f"2 ปลาย × {n2} เส้น × {N(W - 2 * c)}", 2 * n2 * (W - 2 * c), "ม."), d.get("kind"))
            # ชานพัก: จากโมเดล (landings) หรือจากแท็บออกแบบ (design.stairs[ช่วง].landing = [ยาวตามแนวบันได, กว้าง, หนา]) — เหล็กต่อเนื่องจากช่วงที่ชานพักอยู่บน
            lands = []
            for j, ld in enumerate(st.get("landings") or []):
                x1, y1, x2, y2 = ld["rect"]; dx, dy = abs(x2 - x1), abs(y2 - y1)
                k = next((k for k, f in enumerate(fl) if abs(f["top"] - ld["top"]) <= 0.02), None)
                if k is None:
                    k = next((k for k, f in enumerate(fl) if abs(f["bottom"] - ld["top"]) <= 0.02), None)
                xdir = k is not None and fl[k]["dir"] in ("+X", "-X")
                lands.append((f"ชานพัก {j + 1}", k, dx if xdir else dy, dy if xdir else dx, ld["t"], ld["top"]))
            if not st.get("landings"):
                for k, f in enumerate(fl):
                    ln = (dz.get(fids[k]) or {}).get("landing")
                    if ln:
                        lands.append((f"ชานพัก {fids[k]}", k, ln[0], ln[1], ln[2], f["top"]))
            for lbl, k, al, wd, t, top in lands:
                A, P = al * wd, 2 * (al + wd)
                lt = "lift:" + self.level_of(top)
                self.add("1.1.12", key + "_stair", name + " (บันได)", "ลบ.ม.", A * t, st["id"], task=lt,
                         calc=LN(lbl, f"{N(al)} × {N(wd)} × หนา {N(t)}", A * t, "ลบ.ม."))
                self.add("1.1.7", "formwork_stair", "ไม้แบบหล่อคอนกรีต (บันได)", "ตร.ม.", A + P * t, st["id"], task=lt,
                         calc=LN(lbl, f"ท้อง {N(al)} × {N(wd)} + ขอบ 2 × ({N(al)} + {N(wd)}) × {N(t)}", A + P * t, "ตร.ม."))
                d = (dz.get(fids[k]) or {}) if k is not None else {}
                if d.get("main_bar"):
                    dia, sp = d["main_bar"]; n = math.floor(wd / sp) + 1
                    self.rebar(st["id"], dia, n * al, self.bar_ln(f"{lbl} เหล็กหลัก @{N(sp)}", n, al), d.get("kind"))
                if d.get("dist_bar"):
                    dia, sp = d["dist_bar"]; n = math.floor(al / sp) + 1
                    self.rebar(st["id"], dia, n * (wd - 2 * c), self.bar_ln(f"{lbl} เหล็กกันร้าว @{N(sp)}", n, wd - 2 * c), d.get("kind"))

    # ------------------------------------------------------------ กำแพงกันดิน (เพิ่มจากแท็บออกแบบ)
    def _retaining_walls(self):
        c = self.s["cover"]
        for w in self.m.get("retaining_walls", []):
            L, H, tb, tw, B = w["length"], w["H"], w["tb"], w["tw"], w["B1"] + w["B2"]
            hw = H - tb
            bot = w.get("bottom")   # ระดับท้องฐาน (ม.) — ไม่มี = ยังไม่ระบุตำแหน่ง ไม่คิดงานขุด
            if bot is not None and self.GL - bot > 0:
                depth = self.GL - bot
                if depth <= self.s["excav_deep"]:
                    exc = B * L * depth
                    self.add("1.1.2", "excav_retain", "งานขุดดินฐานรากและถมคืน (ลึกไม่เกิน 2.00 ม.) (กำแพงกันดิน)", "ลบ.ม.", exc, w["id"],
                             waste=self.s["excav_waste"], task="footing",
                             calc=LN("", f"ฐาน {N(B)} × ยาว {N(L)} × ลึก {N(depth)}", exc, "ลบ.ม."))
                else:
                    mg = self.s["excav_deep_margin"]
                    exc = (B + 2 * mg) * (L + 2 * mg) * (depth + self.s["sand_thk"] + self.s["lean_thk"])
                    self.add("1.1.2", "excav_deep_retain", "งานขุดดินฐานรากและถมคืน (ลึกเกิน 2.00 ม.) (กำแพงกันดิน)", "ลบ.ม.", exc, w["id"], task="footing",
                             calc=LN("", f"(ฐาน {N(B)} + 2 × {N(mg)}) × (ยาว {N(L)} + 2 × {N(mg)}) × ลึก {N(depth + self.s['sand_thk'] + self.s['lean_thk'])}", exc, "ลบ.ม."))
                    self.note(f"กำแพงกันดิน {w['id']} ขุดลึก {depth:.2f} ม. เกิน 2 ม. — พิจารณาค่าใช้จ่ายพิเศษระบบป้องกันดินพัง (ปร.3)")
            self.add("1.1.4", "sand_base_retain", "ทรายรองใต้ฐานราก (บดอัดแรงคน) (กำแพงกันดิน)", "ลบ.ม.", B * L * self.s["sand_thk"], w["id"],
                     waste=self.s["sand_waste"], task="footing", calc=LN("", f"ฐาน {N(B)} × ยาว {N(L)} × หนา {N(self.s['sand_thk'])}", B * L * self.s["sand_thk"], "ลบ.ม."))
            self.add("1.1.12", "lean_conc_retain", "คอนกรีตหยาบรองใต้ฐานราก (1:3:5) (กำแพงกันดิน)", "ลบ.ม.", B * L * self.s["lean_thk"], w["id"], task="footing",
                     calc=LN("", f"ฐาน {N(B)} × ยาว {N(L)} × หนา {N(self.s['lean_thk'])}", B * L * self.s["lean_thk"], "ลบ.ม."))
            name, key = self.conc_name(w.get("material"))
            typ = w.get("type") or "cant"
            t1 = min(w.get("t1") or tw, tw) if typ in ("L", "pile") else tw   # ผนังสอบ (เฉพาะแบบชิดเขต/บนเข็ม · Earth 2 ธ.ค. 2569)
            if t1 < tw:
                sce = f"ผนังสอบ {N(hw)} × ({N(t1)} + {N(tw)}) / 2 + ฐาน {N(B)} × {N(tb)}"
                vol = L * (hw * (t1 + tw) / 2 + B * tb)
                self.add("1.1.12", key + "_retain", name + " (กำแพงกันดิน)", "ลบ.ม.", vol, w["id"], task="footing",
                         calc=LN("", f"ยาว {N(L)} × ({sce})", vol, "ลบ.ม."))
                sl = math.hypot(hw, tw - t1)
                fw = L * (hw + sl + 2 * tb) + 2 * (hw * (t1 + tw) / 2 + B * tb)
                self.add("1.1.7", "formwork_retain", "ไม้แบบหล่อคอนกรีต (กำแพงกันดิน)", "ตร.ม.", fw, w["id"], task="footing",
                         calc=LN("", f"ยาว {N(L)} × (ด้านนอก {N(hw)} + ด้านดินเอียง {N(sl)} + ขอบฐาน 2 × {N(tb)}) + หัวท้าย 2 × ({sce})", fw, "ตร.ม."))
            else:
                sce = f"ผนัง {N(hw)} × {N(tw)} + ฐาน {N(B)} × {N(tb)}"
                vol = L * (hw * tw + B * tb)
                self.add("1.1.12", key + "_retain", name + " (กำแพงกันดิน)", "ลบ.ม.", vol, w["id"], task="footing",
                         calc=LN("", f"ยาว {N(L)} × ({sce})", vol, "ลบ.ม."))
                fw = L * (2 * hw + 2 * tb) + 2 * (hw * tw + B * tb)
                self.add("1.1.7", "formwork_retain", "ไม้แบบหล่อคอนกรีต (กำแพงกันดิน)", "ตร.ม.", fw, w["id"], task="footing",
                         calc=LN("", f"ยาว {N(L)} × (ผนัง 2 × {N(hw)} + ขอบฐาน 2 × {N(tb)}) + หัวท้าย 2 × ({sce})", fw, "ตร.ม."))
            gv = w.get("gravel")   # 7e (Earth 29 พ.ย. 2569): หินกรองหลังผนัง หนา t สูง h (จากหลังส้นถึงใต้ผิวดินหลังกำแพง) ตลอดความยาว
            if gv and gv.get("t", 0) > 0 and gv.get("h", 0) > 0:
                v = gv["t"] * gv["h"] * L
                self.add("1.1.4", "gravel_retain", f"{gv.get('name') or 'หินย่อย'} กรองน้ำหลังผนัง (กำแพงกันดิน)", "ลบ.ม.", v, w["id"], task="footing",
                         calc=LN("", f"หนา {N(gv['t'])} × สูง {N(gv['h'])} × ยาว {N(L)}", v, "ลบ.ม."))
            wp = w.get("weep")   # รูระบายน้ำ: ท่อยาวเท่าความหนาผนัง × จำนวนรู
            if wp and wp.get("n", 0) > 0:
                Lp = wp["n"] * tw; mt, dd = wp.get("mat") or "PVC ชั้น 8.5", wp.get("dia") or '2"'
                it = self.add("1.1.4", "weep_retain", f"ท่อ{mt} ⌀ {dd} รูระบายน้ำ (กำแพงกันดิน)", "ม.", Lp, w["id"], waste=self.s["pipe_waste"], task="footing",
                              calc=LN("", f"{N(wp['n'])} รู × ผนังหนา {N(tw)}", Lp, "ม."))
                it["spec"] = {"t": "pipe", "sys": "drain", "mat": mt, "dia": dd}
            rb = w.get("rebar") or {}
            p = w.get("piles") if typ == "pile" else None
            if p:   # กำแพงบนเข็ม: จำนวน = แถว × (ปัดขึ้น(ยาว/@) + 1) (Earth 2 ธ.ค. 2569)
                rows = int(p.get("rows") or 2); na = math.ceil(L / p["at"] - 1e-9) + 1; npl = rows * na
                nple = LN("", f"{rows} แถว × (ปัดขึ้น(ยาว {N(L)} / ระยะ {N(p['at'])}) + 1)", npl, "ต้น")
                if p.get("kind") == "bored":
                    pk, pname = bored_pile_item(p)
                    self.add("1.1.5", pk, pname, "ต้น", npl, w["id"], count=True, task="footing", calc=nple)
                else:
                    self.add("1.1.5", f"pile_{p['type']}_{p['length']:g}", f"เสาเข็ม {p['type']} ยาว {p['length']:g} ม.", "ต้น", npl, w["id"], count=True, task="footing", calc=nple)
                    self.add("1.1.5", "pile_drive", "งานตอกเสาเข็มคอนกรีตอัดแรง", "ต้น", npl, w["id"], count=True, task="footing", calc=nple)
                    if p.get("dowel"):   # เข็มตอก: เหล็กเดือยหัวเข็ม (เข็มเจาะรวมในราคาต่อต้น)
                        nd, dd, ld = p["dowel"]
                        self.rebar(w["id"], dd, npl * nd * ld, LN("เหล็กเดือยหัวเข็ม", f"{npl} ต้น × {int(nd)} เส้น × {N(ld)}", npl * nd * ld, "ม."))
                self.add("1.1.5", "pile_cut", "งานสกัดหัวเสาเข็ม", "ต้น", npl, w["id"], count=True, task="footing", calc=nple)
            if typ in ("L", "pile"):
                self._retain_new_rebar(w, rb, L, H, tb, hw, B, c)
                self.src_task.setdefault(w["id"], "footing")
                continue
            if rb.get("wall"):
                dia, sp = rb["wall"]; n = math.floor(L / sp) + 1
                self.rebar(w["id"], dia, n * (H - 2 * c), self.bar_ln(f"เหล็กยืนผนัง @{N(sp)}", n, H - 2 * c))
            if rb.get("base"):
                dia, sp = rb["base"]; n = math.floor(L / sp) + 1
                self.rebar(w["id"], dia, n * (B - 2 * c), self.bar_ln(f"เหล็กฐาน @{N(sp)}", n, B - 2 * c))
            if rb.get("heel"):
                dia, sp = rb["heel"]; n = math.floor(L / sp) + 1
                self.rebar(w["id"], dia, n * (B - 2 * c), self.bar_ln(f"เหล็กบนส้นฐาน @{N(sp)}", n, B - 2 * c))
            if rb.get("temp"):
                dia, sp = rb["temp"]; na = math.floor(hw / sp) + 1; nb = (math.floor(B / sp) + 1) * (2 if rb.get("heel") else 1)
                self.rebar(w["id"], dia, (na + nb) * (L - 2 * c), LN(f"เหล็กกันร้าวตามยาว @{N(sp)} ผนัง + ฐาน{' (บน+ล่าง)' if rb.get('heel') else ''}", f"({na} + {nb}) เส้น × {N(L - 2 * c)}", (na + nb) * (L - 2 * c), "ม."))
            self.src_task.setdefault(w["id"], "footing")

    def _retain_new_rebar(self, w, rb, L, H, tb, hw, B, c):
        """กำแพงชิดเขต (L) / บนเข็ม (pile) ชีต yut — wall [Ø, @, ปลายบนเหนือหลังฐาน?] · mid [Ø, @, เริ่มเหนือหลังฐาน] · out · horiz · heel · base · temp (ชั้นเดียว = As ชีต)"""
        nL = lambda sp: math.floor(L / sp) + 1
        if rb.get("wall"):
            dia, sp = rb["wall"][:2]; n = nL(sp)
            if len(rb["wall"]) > 2:
                ln = tb - c + rb["wall"][2]
                self.rebar(w["id"], dia, n * ln, LN(f"เหล็กยืนผนังด้านดิน (ช่วงล่าง) @{N(sp)}", f"{n} เส้น × ({N(tb)} − {N(c)} + {N(rb['wall'][2])})", n * ln, "ม."))
            else:
                self.rebar(w["id"], dia, n * (H - 2 * c), self.bar_ln(f"เหล็กยืนผนังด้านดิน @{N(sp)}", n, H - 2 * c))
        if rb.get("mid"):
            dia, sp, fr = rb["mid"]; n = nL(sp); ln = hw - c - fr
            self.rebar(w["id"], dia, n * ln, LN(f"เหล็กยืนผนังด้านดินช่วงบน @{N(sp)}", f"{n} เส้น × ({N(hw)} − {N(c)} − {N(fr)})", n * ln, "ม."))
        if rb.get("out"):
            dia, sp = rb["out"]; n = nL(sp)
            self.rebar(w["id"], dia, n * (H - 2 * c), self.bar_ln(f"เหล็กยืนผนังด้านนอก @{N(sp)}", n, H - 2 * c))
        if rb.get("horiz"):
            dia, sp = rb["horiz"]; n = math.floor(hw / sp) + 1
            self.rebar(w["id"], dia, n * (L - 2 * c), self.bar_ln(f"เหล็กนอนผนัง @{N(sp)}", n, L - 2 * c))
        for k, lbl in (("heel", "เหล็กบนฐาน"), ("base", "เหล็กล่างฐาน")):
            if rb.get(k):
                dia, sp = rb[k]; n = nL(sp)
                self.rebar(w["id"], dia, n * (B - 2 * c), self.bar_ln(f"{lbl} @{N(sp)}", n, B - 2 * c))
        if rb.get("temp"):
            dia, sp = rb["temp"]; n = math.floor(B / sp) + 1
            self.rebar(w["id"], dia, n * (L - 2 * c), self.bar_ln(f"เหล็กกันร้าวฐานตามยาว @{N(sp)}", n, L - 2 * c))

    # ------------------------------------------------------------ เพลทหัวเสาและสลักยึด (ผลออกแบบ)
    def _plates(self):
        for pid, e in (self.design.get("plates") or {}).items():
            if e.get("plate"):
                B, L, t = e["plate"]; kg = B * L * t * 7.85e-6
                self.add("1.1.10", f"plate_{t:g}", f"เหล็กแผ่น หนา {t:g} มม.", "กก.", kg, pid, task="roof_frame",
                         calc=LN("", f"{N(B / 1000)} × {N(L / 1000)} × หนา {N(t / 1000, 6)} × 7850 กก./ลบ.ม.", kg, "กก."))
            if e.get("bolts"):
                n, dia, La = e["bolts"]
                self.add("1.1.10", f"abolt_{dia:g}_{La:g}", f"สลักเกลียวยึด (Anchor bolt) Ø {dia:g} มม. ฝังลึก {La:g} ซม.", "ตัว",
                         int(n), pid, count=True, task="roof_frame")

    # ------------------------------------------------------------ เหล็กเสริมรวม
    def _extra_bars(self):
        """เหล็กเสริมรายการย่อย (design.<หมวด>[id].rebar.extra_bars หรือ design.stairs[fid].extra_bars)
        แต่ละรายการ {label, dia, a:[x,y,z], b:[x,y,z], n: จำนวนเส้น (1), step: [dx,dy,dz] ระยะเลื่อนเส้นถัดไป} → ยาว n × |b − a|"""
        dz = self.m.get("design", {}) or {}
        for sec in ("supports", "members", "slabs", "stairs"):
            for key, e in (dz.get(sec) or {}).items():
                if not isinstance(e, dict):
                    continue
                lst = e.get("extra_bars") or (e.get("rebar") or {}).get("extra_bars") or []
                sid = key.split("#")[0] if sec == "stairs" else key
                grp = OrderedDict()   # (คีย์เหล็ก, ป้าย, ยาว) → [จำนวนเส้น, ยาวรวม]
                for it in lst:
                    a, b = it["a"], it["b"]; n = int(it.get("n", 1))
                    L = math.dist(a, b)
                    k = self.rebar(sid, it["dia"], n * L, kind=it.get("kind"))
                    if k is not None:
                        g = grp.setdefault((k, it.get("label") or "เหล็กเสริมเพิ่ม", N(L)), [0, 0.0]); g[0] += n; g[1] += n * L
                for (k, lb, ln), (n, tot) in grp.items():
                    self.rebar_calc[(k, sid)].append(LN(lb, f"{n} เส้น × {ln}", tot, "ม."))

    def _rebar_items(self):
        works = sorted({self.src_work.get(mid) for per in self.rebar_len.values() for mid in per} - {None})
        for wk in [None] + works:   # แถวเหล็ก/ลวดผูก แยกตามกลุ่มงาน (งานหลักก่อน)
            self._rebar_items_of(wk)

    def _rebar_items_of(self, wk):
        total_kg = 0.0
        tw_calc = []
        all_parts = {}
        sel = lambda per: {mid: ln for mid, ln in per.items() if self.src_work.get(mid) == wk}
        for rk in sorted(self.rebar_len, key=lambda k: (rkey_dia(k), str(k))):
            per = sel(self.rebar_len[rk])
            if not per:
                continue
            dia = rkey_dia(rk)
            L = sum(per.values())
            kg = L * kg_per_m(dia)
            w = REBAR_WASTE.get(dia, 0.15)
            kind = rk[:2] if isinstance(rk, str) else ("RB" if dia in RB_SIZES else "DB")
            grade = "SR24" if kind == "RB" else "SD40"
            it = self.add("1.1.9", f"rebar_{kind}{dia}", f"เหล็กเสริม {grade} ({kind}) Ø {dia} มม.", "กก.", kg, None,
                          waste=w, task="rebar", note=f"ยาวรวม {L:.2f} ม. × {kg_per_m(dia):.3f} กก./ม.", work=wk)
            it["from"] = list(per.keys())
            it["by_src"] = {mid: ln * kg_per_m(dia) for mid, ln in per.items()}
            it["calc"] = {mid: list(self.rebar_calc.get((rk, mid), [])) + [LN("รวม", f"ยาว {N(ln)} × ({dia} × {dia} / 162) กก./ม.", ln * kg_per_m(dia), "กก.")]
                          for mid, ln in per.items()}
            it["parts"] = {}
            for mid, ln in per.items():
                t = self.src_task.get(mid, "rebar")
                pt = it["parts"].setdefault(t, {"q": 0.0, "from": []})
                pt["q"] += ln * kg_per_m(dia)
                pt["from"].append(mid)
                pt_all = all_parts.setdefault(t, {"q": 0.0, "from": []})
                pt_all["q"] += ln * kg_per_m(dia) * (1 + w)
            total_kg += kg * (1 + w)
            tw_calc.append((f"{kind}{dia}", kg, w))
        if total_kg:
            it = self.add("1.1.9", "tie_wire", "ลวดผูกเหล็ก", "กก.", total_kg * self.s["tie_wire_per_ton"] / 1000.0, None,
                          task="rebar", note="30 กก. ต่อเหล็กเสริม 1,000 กก. (คิดจากน้ำหนักรวมเผื่อ)", work=wk)
            f = self.s["tie_wire_per_ton"] / 1000.0
            it["parts"] = {t: {"q": v["q"] * f, "from": []} for t, v in all_parts.items()}
            wsum = {}
            for rk, per0 in self.rebar_len.items():
                dia = rkey_dia(rk)
                for mid, ln in sel(per0).items():
                    wsum[mid] = wsum.get(mid, 0) + ln * kg_per_m(dia) * (1 + REBAR_WASTE.get(dia, 0.15)) * f
            it["by_src"] = wsum; it["from"] = list(wsum)
            it["calc_sum"] = [LN(lb, f"เหล็ก {N(kg)} × รวมเผื่อ {N(1 + w)} × {N(self.s['tie_wire_per_ton'])} / 1000", kg * (1 + w) * f, "กก.") for lb, kg, w in tw_calc]

    # ------------------------------------------------------------ output
    def result(self, price_map=None):
        out = []
        for it in self.items.values():
            if it.get("skip"):
                continue
            q = it["qty_net"] * (1 + it["waste"])
            qty = int(round(q)) if it["count"] and abs(q - round(q)) < 1e-6 else (math.ceil(q - 1e-9) if it["count"] else r2(q))
            row = {"key": it["key"], "group_code": it["group_code"], "group": it["group"], "name": it["name"],
                   "unit": it["unit"], "qty": qty, "qty_net": r2(it["qty_net"]), "waste": it["waste"],
                   "waste_included": bool(it["waste"]), "from": it["from"], "task": it["task"], "status": "computed",
                   "src": "tools/takeoff.py (หลักเกณฑ์อาคาร 2569)"}
            if it.get("note"):
                row["note"] = it["note"]
            if it.get("pct"):
                row["price_ref"] = {"kind": "pct", **it["pct"]}
            if it.get("estimated"):
                row["status"] = "assumed"
            if it.get("by_src"):
                row["by_src"] = {k: round(v, 4) for k, v in it["by_src"].items() if v}
            if it.get("calc"):
                row["calc"] = it["calc"]
            if it.get("calc_sum"):   # สูตรระดับแถว (ปริมาณแถวไม่ใช่ผลรวมรายชิ้น)
                row["calc_sum"] = it["calc_sum"]
            if it.get("runs"):      # สายไฟ: {แหล่ง: {จำนวนสาย: ยาว}} — เว็บสลับแกนเดียว ↔ หลายแกน (6e)
                row["runs"] = {k: {n: round(v, 4) for n, v in d.items()} for k, d in it["runs"].items()}
            if it.get("spec"):      # ชนิด/ขนาด ให้เว็บ (lib/pricemap.js) ผูกราคาตอนเปิด
                row["spec"] = it["spec"]
            parts = it.get("parts") or {}
            tot = sum(v["q"] for v in parts.values())
            if tot > 0:
                row["by_task"] = {t: {"share": round(v["q"] / tot, 4), "from": v["from"]}
                                  for t, v in sorted(parts.items(), key=lambda kv: -kv[1]["q"])}
                row["task"] = next(iter(row["by_task"]))
            base = re.sub(r"_(retain|stair)$", "", it["key"])   # กำแพงกันดิน/บันได ใช้ราคาเดียวกับรายการปกติ
            pr = (price_map or {}).get(it["key"]) or ((price_map or {}).get(base) if base != it["key"] else None)
            if pr is None and price_map:
                pr = next((v for k, v in price_map.items() if k.endswith("*") and it["key"].startswith(k[:-1])), None)
            if it.get("wage_code"):
                pr = {"kind": "wage", "code": it["wage_code"]}
            if pr and not it.get("pct"):
                row["price_ref"] = pr
            out.append(row)
        order = list(GROUPS)
        out.sort(key=lambda r: order.index(r["group_code"]) if r["group_code"] in order else 99)
        return out


def run(model, settings=None, price_map=None):
    t = Takeoff(model, settings).run()
    return t.result(price_map), t.notes, t.s


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("file")
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--price-map", default=os.path.join(HERE, "price_map.json"))
    ap.add_argument("--csv")
    a = ap.parse_args()
    m = json.load(open(a.file, encoding="utf-8"))
    pm = json.load(open(a.price_map, encoding="utf-8")).get("map", {}) if os.path.exists(a.price_map) else None
    settings = ((m.get("quantities") or {}).get("settings")) or None
    tk = Takeoff(m, settings).run()
    items, notes, used = tk.result(pm), tk.notes, tk.s
    for r in items:
        w = f" (+{r['waste']*100:g}%)" if r["waste"] else ""
        print(f"{r['group_code']:<7} {r['name'][:58]:<58} {r['qty']:>12,.2f} {r['unit']}{w}")
    if notes:
        print("\nข้อสมมติ/คำเตือน:")
        for n in notes:
            print("  -", n)
    if a.csv:
        with open(a.csv, "w", newline="", encoding="utf-8-sig") as f:
            wr = csv.writer(f)
            wr.writerow(["หมวด", "รายการ", "หน่วย", "ปริมาณสุทธิ", "% เผื่อ", "ปริมาณ", "ชิ้นส่วน"])
            for r in items:
                wr.writerow([r["group_code"], r["name"], r["unit"], r["qty_net"], r["waste"] * 100, r["qty"], " ".join(r["from"])])
    if a.write:
        m["quantities"] = {"model_hash": qty_hash(m), "base_hash": qty_base_hash(m), "design_hash": design_hash(m), "stale": False, "generated_by": "tools/takeoff.py",
                           "settings": used, "notes": notes, "items": items, "routes": tk.routes}
        m.setdefault("history", []).append({"at": __import__("datetime").datetime.now().astimezone().isoformat(timespec="seconds"),
                                            "by": "tools/takeoff.py", "sections": ["quantities"]})
        json.dump(m, open(a.file, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(f"\nเขียน quantities {len(items)} รายการลง {a.file}")


if __name__ == "__main__":
    main()

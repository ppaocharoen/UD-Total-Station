"""แปลง .bm.json เป็นไฟล์ข้อความ SAP2000 (.s2k) สำหรับ File > Import > SAP2000 .s2k

หน่วยในไฟล์: kgf, m, C (ตรงกับ .bm.json)
ชื่อจุด/ชิ้นส่วน/หน้าตัด/วัสดุ ใช้ id เดิมใน .bm.json เพื่อให้อ่านผลกลับได้ตรงตัว

ขอบเขตรุ่นนี้ (0.1)
  - จุด, ชิ้นส่วน (เสา คาน คานคอดิน จันทัน เหล็กรูปพรรณ), หน้าตัด RC สี่เหลี่ยม/กลม และเหล็กขึ้นรูปเย็นตัว C มีขอบ
  - วัสดุคอนกรีต (E = 15100 sqrt(fc) ksc) และเหล็ก (E = 2.04e6 ksc)
  - จุดรองรับจากฐานราก (fixed/pinned), การปลดแรงปลายชิ้นส่วน, เส้นกริด
  - กลุ่มน้ำหนัก + load case แบบ linear static, น้ำหนักบนชิ้นส่วน, ชุดผสม
  - น้ำหนักแผ่บนหลังคา (area_loads ที่ target เป็นหลังคา) แปลงเป็นน้ำหนักแผ่บนแป (ถ้ามีแปในโมเดล) หรือจันทัน
    ตามความกว้างรับน้ำหนัก; roof_live คิดต่อพื้นที่ราบ กลุ่มอื่นคิดต่อพื้นที่ลาด
  - ชิ้นส่วนที่มีจุดต่ออื่นอยู่กลางช่วง (จันทันที่แปวางทับ) ตั้ง auto mesh ที่จุดต่อ
  - พื้นวางบนดิน (kind=ground) ไม่ส่งเข้า SAP; พื้นลอยยังไม่รองรับ (เตือน)
  - M4 ก้อน 1 (22 พ.ย. 2569 · ท12):
    · ไม่ส่งเสาเอ็น/ทับหลัง (stiffener, lintel) — ไม่ใช่โครงสร้างหลัก น้ำหนักรวมอยู่ในน้ำหนักผนัง
    · ท่อเหล็กกล่อง (box) → Box/Tube · 2C ประกบคู่ (ปากชนปาก = กล่องปิด) → General ใส่ค่าหน้าตัดที่คำนวณเอง
      (ทั้งสองแบบใช้วัสดุเหล็ก "<วัสดุ>-ST" ชนิด Steel ที่ fy เดียวกัน — SAP ไม่ให้วัสดุ ColdFormed กับหน้าตัดชนิดนี้)
    · แปในโมเดลวางบนหลังจันทัน (ตำแหน่งจริง) → ตอนส่งออกลดแปลงมาที่แนวแกนจันทัน และสร้างจุดต่อที่จุดตัดทุกจันทัน
      (แป/จันทันแบ่งช่วงที่จุดนั้นด้วย auto mesh — ชื่อชิ้นส่วนเดิม อ่านผลกลับได้ตรงตัว)
    · ตรวจชิ้นส่วนที่ไม่ต่อถึงฐานราก (กลุ่มลอย) แล้วเตือน
    · วัสดุเหล็กที่แบบไม่ระบุเกรด: fy 2,450 ksc (SSC400 มอก. 1228) + เตือนเป็นค่าสมมติ

ทดสอบกับ SAP2000 v23.3.1 แล้ว (18 ต.ค. 2569): import ไม่มี error, รันได้, แรงปฏิกิริยารวมตรงกับน้ำหนักที่ใส่
  (DL 13,643.96 = คอนกรีต 5.548 ลบ.ม. + C100 73.9 + C75 254.9 กก.; SDL 11,804.1 = ผนัง 11,232 + หลังคา 572.1; LR 2,688)

รัน: python tools/sap_export.py model.bm.json [-o out.s2k] [--version 23.0.0]
"""
import argparse, json, math, os, sys
from datetime import datetime
from collections import defaultdict

import roofplane
import slabload

PATTERN_TYPE = {"dead": "Dead", "super_dead": "Super Dead", "live": "Live", "roof_live": "Roof Live",
                "wind": "Wind", "seismic": "Quake", "other": "Other"}
E_STEEL = 2.04e6  # ksc
FY_DEFAULT = 2450  # ksc — เหล็กขึ้นรูปเย็น SSC400 (มอก. 1228) เมื่อแบบไม่ระบุเกรด
SAP_SKIP = {"stiffener": "เสาเอ็น", "lintel": "ทับหลัง/คานเอ็น"}
KSC = 1e4         # ksc -> kgf/m2
G = 9.80665



CUBE_CYL = [(180, 140), (210, 180), (240, 210), (280, 240), (320, 280), (350, 300), (380, 320), (400, 350)]   # คู่ค่าในบัญชีราคาคอนกรีตผสมเสร็จ (เหมือน lib/rcwsd.js)


def fc_cyl(mt):
    """f'c ทรงกระบอก จากวัสดุคอนกรีต (specimen ไม่ระบุ = ลูกบาศก์)"""
    fc = float(mt.get("fc") or 240)
    if mt.get("specimen") == "cylinder":
        return fc
    T = CUBE_CYL
    if fc <= T[0][0]:
        return round(fc * T[0][1] / T[0][0])
    for (a0, b0), (a1, b1) in zip(T, T[1:]):
        if fc <= a1:
            return round(b0 + (b1 - b0) * (fc - a0) / (a1 - a0))
    return round(fc * T[-1][1] / T[-1][0])


def shear_g(E, mt, k):
    """G = E / 2(1+ν) ของวัสดุ (กก./ตร.ม.) · ไม่ระบุ ν = คอนกรีต E/2.4 เหล็ก E/2.6"""
    nu = mt.get("nu")
    return round(E * KSC / (k if nu is None else 2 * (1 + nu)), 2)


def q(s):
    """ครอบด้วย " ถ้ามีช่องว่าง (รูปแบบ s2k)"""
    s = str(s)
    return '"%s"' % s if (" " in s or s == "") else s


def num(x):
    if isinstance(x, bool):
        return "Yes" if x else "No"
    if isinstance(x, (int, float)):
        if x == int(x) and abs(x) < 1e15:
            return str(int(x))
        return "%.10g" % x
    return q(x)


def row(**kw):
    return "   " + "   ".join("%s=%s" % (k, num(v)) for k, v in kw.items())


def parse_cf_name(name):
    """C100x50x20x2.3 / C-100x50x20x2.3 -> (d, b, lip, t) เมตร"""
    import re
    g = re.search(r"(\d+(?:\.\d+)?)\s*[xX]\s*(\d+(?:\.\d+)?)\s*[xX]\s*(\d+(?:\.\d+)?)\s*[xX]\s*(\d+(?:\.\d+)?)", name)
    if not g:
        raise ValueError("อ่านขนาดหน้าตัด C จากชื่อ %r ไม่ได้" % name)
    d, b, lip, t = [float(v) / 1000 for v in g.groups()]
    return d, b, lip, t


def double_c(s):
    """หน้าตัด 2C ประกบคู่ → (h, b, lip, t) ของ C ตัวเดียว (เมตร) หรือ None"""
    import re
    for txt in (s.get("id", ""), s.get("name", "")):
        g = re.match(r"\s*2C[-\s]?(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)", txt, re.I)
        if g:
            return tuple(float(v) / 1000 for v in g.groups())
    return None


def double_c_props(h, b, c, t):
    """C มีขอบ 2 ตัวประกบปากชนปาก (ปลายปีกชนกัน ขอบพับอยู่ด้านในกล่อง) — กล่องกว้าง 2b สูง h
    วิธี: แบ่งเป็นแผ่นสี่เหลี่ยมบาง (ไม่คิดมุมโค้ง) · แกน 3 = แนวนอน (I33 = ∫y²dA ดัดในระนาบตั้ง) · แกน 2 = แนวตั้ง
    J: กล่องปิดเซลล์เดียว (Bredt) J = 4·Am²·t / ความยาวเส้นรอบรูปกลางแผ่น — ถือว่าปลายปีกเชื่อมติดกันตลอด
    AS2 = เอว 2 แผ่น (h·t·2) · AS3 = ปีกบน-ล่างตลอดความกว้าง (2b·t·2)"""
    R = []   # (x0, x1, y0, y1) — ตัว C ซ้าย (ปากหันขวา) แล้วสะท้อนเป็นตัวขวา
    R.append((-b, -b + t, -h / 2, h / 2))                 # เอว
    R.append((-b + t, 0, h / 2 - t, h / 2))               # ปีกบน
    R.append((-b + t, 0, -h / 2, -h / 2 + t))             # ปีกล่าง
    R.append((-t, 0, h / 2 - c, h / 2 - t))               # ขอบพับบน (ชี้ลง)
    R.append((-t, 0, -h / 2 + t, -h / 2 + c))             # ขอบพับล่าง (ชี้ขึ้น)
    R += [(-x1, -x0, y0, y1) for x0, x1, y0, y1 in R]
    A = sum((x1 - x0) * (y1 - y0) for x0, x1, y0, y1 in R)
    I33 = sum((x1 - x0) * (y1 ** 3 - y0 ** 3) / 3 for x0, x1, y0, y1 in R)
    I22 = sum((y1 - y0) * (x1 ** 3 - x0 ** 3) / 3 for x0, x1, y0, y1 in R)
    def zpl(lo, hi):   # ∫|s| ds ของช่วง [lo, hi]
        f = lambda v: v * abs(v) / 2
        return f(hi) - f(lo)
    Z33 = sum((x1 - x0) * zpl(y0, y1) for x0, x1, y0, y1 in R)
    Z22 = sum((y1 - y0) * zpl(x0, x1) for x0, x1, y0, y1 in R)
    W, H = 2 * b - t, h - t
    J = 4 * (W * H) ** 2 * t / (2 * (W + H))
    return {"t3": h, "t2": 2 * b, "A": A, "I33": I33, "I22": I22, "J": J, "AS2": 2 * h * t, "AS3": 2 * (2 * b) * t,
            "S33": I33 / (h / 2), "S22": I22 / b, "Z33": Z33, "Z22": Z22,
            "R33": math.sqrt(I33 / A), "R22": math.sqrt(I22 / A)}


class Exporter:
    def __init__(self, m, version="23.0.0"):
        self.m, self.version = m, version
        self.warn = []
        self.nodes = {n["id"]: n for n in m.get("nodes", [])}
        self.members = {}
        skipped = defaultdict(int)
        for x in m.get("members", []):
            if x["type"] in SAP_SKIP:
                skipped[x["type"]] += 1
            else:
                self.members[x["id"]] = x
        for t, k in skipped.items():
            self.warn.append("ไม่ส่ง%s %d ชิ้นเข้า SAP (ไม่ใช่โครงสร้างหลัก — น้ำหนักคิดรวมในผนัง)" % (SAP_SKIP[t], k))
        self.tables = []
        self.extra_mats = {}     # วัสดุเหล็กที่สร้างให้หน้าตัด Box/Tube/General: id ใหม่ -> วัสดุต้นทาง
        self.sec_mat = {}
        self.extra_joints = set()
        self.merged = {}          # ท่อนเสาในความลึกคานที่รวมเข้าตอม่อ: id → ตอม่อ
        self._merge_pedestals()
        self._snap_purlins()
        self._set_purlin_angles()
        self._oh_warned = set()
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        from validate import model_hash
        self.model_hash = model_hash(m)

    def table(self, name, rows):
        if rows:
            self.tables.append((name, rows))

    # ---------- geometry ----------
    def _grids(self):
        rows = []
        for g in self.m.get("grids", []):
            rows.append(row(CoordSys="GLOBAL", AxisDir=g["axis"], GridID=g["name"], XRYZCoord=g["coord"],
                            LineType="Primary", LineColor="Gray8Dark", Visible="Yes", BubbleLoc="End"))
        for lv in self.m.get("levels", []):
            rows.append(row(CoordSys="GLOBAL", AxisDir="Z", GridID=lv["name"], XRYZCoord=lv["z"],
                            LineType="Primary", LineColor="Gray8Dark", Visible="Yes", BubbleLoc="End"))
        self.table("GRID LINES", rows)

    def _joints(self):
        used = set()
        for x in self.members.values():
            used.update((x["i"], x["j"]))
        ends = set(used)
        used |= self.extra_joints
        rows = []
        for nid, n in self.nodes.items():
            if nid not in used:
                continue
            # จุดที่ไม่ใช่ปลายชิ้นส่วน (จุดกลางคานที่ผูก Body / จุดตัดแป) ต้องเป็น SpecialJt ไม่งั้น SAP ลบทิ้งตอน import
            sp = "Yes" if nid in self.extra_joints and nid not in ends else "No"
            rows.append(row(Joint=nid, CoordSys="GLOBAL", CoordType="Cartesian", XorR=n["x"], Y=n["y"], Z=n["z"],
                            SpecialJt=sp, GlobalX=n["x"], GlobalY=n["y"], GlobalZ=n["z"]))
        self.used_nodes = used
        self.table("JOINT COORDINATES", rows)

    def _restraints(self):
        rows = []
        for s in self.m.get("supports", []):
            if s["node"] not in self.used_nodes:
                self.warn.append("ฐานราก %s: จุด %s ไม่ต่อกับชิ้นส่วนใด" % (s["id"], s["node"]))
                continue
            fixed = s.get("fixity", "fixed") == "fixed"
            r = "Yes" if fixed else "No"
            rows.append(row(Joint=s["node"], U1="Yes", U2="Yes", U3="Yes", R1=r, R2=r, R3=r))
        self.table("JOINT RESTRAINT ASSIGNMENTS", rows)

    def _frames(self):
        conn, sec, rel, ang, ins = [], [], [], [], []
        for x in self.members.values():
            a, b = self.nodes[x["i"]], self.nodes[x["j"]]
            L = math.dist((a["x"], a["y"], a["z"]), (b["x"], b["y"], b["z"]))
            if L < 1e-6:
                self.warn.append("ชิ้นส่วน %s ยาวศูนย์ ข้าม" % x["id"])
                continue
            conn.append(row(Frame=x["id"], JointI=x["i"], JointJ=x["j"], IsCurved="No", Length=round(L, 6),
                            CentroidX=(a["x"] + b["x"]) / 2, CentroidY=(a["y"] + b["y"]) / 2,
                            CentroidZ=(a["z"] + b["z"]) / 2))
            s = self.sections[x["section"]]
            sec.append(row(Frame=x["id"], SectionType=self.sap_shape(s), AutoSelect="N.A.",
                           AnalSect=x["section"], MatProp="Default"))
            r = x.get("releases")
            if r:
                kw = {"Frame": x["id"]}
                for end, tag in (("i", "I"), ("j", "J")):
                    for c in ("P", "V2", "V3", "T", "M2", "M3"):
                        kw[c + tag] = "Yes" if c in r.get(end, []) else "No"
                kw["PartialFix"] = "No"
                rel.append(row(**kw))
            if s.get("kind") == "rc_rect" and abs(a["z"] - b["z"]) < 1e-6:
                # คาน คสล.: เส้นคานในโมเดลอยู่ระดับหลังคาน → ห้อยลงจากเส้น
                # SAP ย้ายแกนวิเคราะห์ลงครึ่งความลึกคานจริง แม้ StiffTrans=No (พิสูจน์จากผล ท12 · tools/test_frame3d.js)
                ins.append(row(Frame=x["id"], CardinalPt="8 (Top Center)", Mirror2="No", Mirror3="No",
                               StiffTrans="No", OffsetXI=0, OffsetYI=0, OffsetZI=0, OffsetXJ=0, OffsetYJ=0, OffsetZJ=0,
                               CoordSys="GLOBAL"))
            if x.get("angle"):
                ang.append(row(Frame=x["id"], Angle=x["angle"], MirrorAbt2="No", MirrorAbt3="No", AdvanceAxes="No"))
        self.table("CONNECTIVITY - FRAME", conn)
        self.table("FRAME SECTION ASSIGNMENTS", sec)
        self.table("FRAME RELEASE ASSIGNMENTS 1 - GENERAL", rel)
        self.table("FRAME LOCAL AXES ASSIGNMENTS 1 - TYPICAL", ang)
        self.table("FRAME INSERTION POINT ASSIGNMENTS", ins)

    # ---------- properties ----------
    def _materials(self):
        used = {x.get("material") for x in self.members.values()}
        gen, mech, conc, steel, cf = [], [], [], [], []
        for mt in self.m.get("materials", []):
            if mt["id"] not in used:
                continue
            k = mt["kind"]
            if k == "concrete":
                fc = fc_cyl(mt)   # SAP ใช้กำลังทรงกระบอก — วัสดุในโมเดลค่าตั้งต้นเป็นลูกบาศก์ (Earth 4 พ.ย. 2569)
                E = mt.get("E") or 15100 * math.sqrt(fc)
                w = mt.get("unit_weight", 2400)
                gen.append(row(Material=mt["id"], Type="Concrete", Grade="fc %g ksc" % fc, SymType="Isotropic",
                               TempDepend="No", Color="Gray8Dark", Notes="from bm.json"))
                mech.append(row(Material=mt["id"], UnitWeight=w, UnitMass=round(w / G, 4), E1=E * KSC,
                                G12=shear_g(E, mt, 2.4), U12=mt.get("nu", 0.2), A1=9.9e-6))
                conc.append(row(Material=mt["id"], Fc=fc * KSC, eFc=fc * KSC, LtWtConc="No", SSCurveOpt="Mander",
                                SSHysType="Takeda", SFc=0.00221914, SCap=0.005, FinalSlope=-0.1,
                                FAngle=0, DAngle=0, CoupModType="Modified Darwin-Pecknold"))
                if not mt.get("E"):
                    self.warn.append("วัสดุ %s: E = 15100√f'c = %.0f ksc (คำนวณ)" % (mt["id"], E))
            elif k in ("steel", "cold_formed"):
                fy = mt.get("fy")
                if not fy:
                    fy = FY_DEFAULT
                    self.warn.append("วัสดุ %s: แบบไม่ระบุ fy — ใช้ %d ksc (SSC400 มอก. 1228) เป็นค่าสมมติ" % (mt["id"], fy))
                fu = mt.get("fu") or {"SSC400": 4100, "SS400": 4100, "SM520": 5300}.get(mt.get("grade"), 4100)
                E = mt.get("E") or E_STEEL
                gen.append(row(Material=mt["id"], Type=("ColdFormed" if k == "cold_formed" else "Steel"),
                               Grade=mt.get("grade", mt["id"]), SymType="Isotropic", TempDepend="No", Color="Red", Notes="from bm.json"))
                w = mt.get("unit_weight", 7850)
                mech.append(row(Material=mt["id"], UnitWeight=w, UnitMass=round(w / G, 4), E1=E * KSC,
                                G12=shear_g(E, mt, 2.6), U12=mt.get("nu", 0.3), A1=1.17e-5))
                if k == "cold_formed":   # ตาราง 03D ตาม SAP2000 v23 (ตรวจจากไฟล์ที่ SAP export)
                    cf.append(row(Material=mt["id"], Fy=fy * KSC, Fu=fu * KSC, SSHysType="Kinematic",
                                  CoupModType="Von Mises"))
                else:
                    steel.append(row(Material=mt["id"], Fy=fy * KSC, Fu=fu * KSC, EffFy=fy * 1.1 * KSC,
                                     EffFu=fu * 1.1 * KSC, SSCurveOpt="Simple", SSHysType="Kinematic", SHard=0.02,
                                     SMax=0.14, SRup=0.2, FinalSlope=-0.1))
                if not mt.get("fu"):
                    self.warn.append("วัสดุ %s: Fu = %s ksc (ค่าตามเกรด)" % (mt["id"], fu))
            else:
                self.warn.append("วัสดุ %s ชนิด %s ไม่ส่งเข้า SAP" % (mt["id"], k))
        mats = {mt["id"]: mt for mt in self.m.get("materials", [])}
        for nid_, src in self.extra_mats.items():   # วัสดุเหล็ก (Steel) ของหน้าตัด Box/Tube / General
            mt = mats.get(src, {})
            fy = mt.get("fy") or FY_DEFAULT
            fu = mt.get("fu") or {"SSC400": 4100, "SS400": 4100, "SM520": 5300}.get(mt.get("grade"), 4100)
            E = mt.get("E") or E_STEEL
            gen.append(row(Material=nid_, Type="Steel", Grade=mt.get("grade", src), SymType="Isotropic", TempDepend="No",
                           Color="Red", Notes="from bm.json %s (tube/general)" % src))
            w = mt.get("unit_weight", 7850)
            mech.append(row(Material=nid_, UnitWeight=w, UnitMass=round(w / G, 4), E1=E * KSC,
                            G12=shear_g(E, mt, 2.6), U12=mt.get("nu", 0.3), A1=1.17e-5))
            steel.append(row(Material=nid_, Fy=fy * KSC, Fu=fu * KSC, EffFy=fy * 1.1 * KSC,
                             EffFu=fu * 1.1 * KSC, SSCurveOpt="Simple", SSHysType="Kinematic", SHard=0.02,
                             SMax=0.14, SRup=0.2, FinalSlope=-0.1))
        self.table("MATERIAL PROPERTIES 01 - GENERAL", gen)
        self.table("MATERIAL PROPERTIES 02 - BASIC MECHANICAL PROPERTIES", mech)
        self.table("MATERIAL PROPERTIES 03A - STEEL DATA", steel)
        self.table("MATERIAL PROPERTIES 03B - CONCRETE DATA", conc)
        self.table("MATERIAL PROPERTIES 03D - COLD FORMED DATA", cf)

    def _steel_mat(self, mat):
        mt = next((x for x in self.m.get("materials", []) if x["id"] == mat), {})
        if mt.get("kind") == "steel":
            return mat
        nid_ = "%s-ST" % mat
        self.extra_mats[nid_] = mat
        return nid_

    def _area(self, sid):
        s = next((x for x in self.m.get("sections", []) if x["id"] == sid), {})
        return (s.get("b") or 0) * (s.get("h") or 0)

    def _merge_pedestals(self):
        """ตอม่อ (เสา คสล. ใหญ่) ต่อด้วยท่อนเสาเล็กสั้น ๆ ถึงเส้นคาน → ตอม่อยาวถึงเส้นคานเลย (Earth 22 พ.ย. 2569)
        ในโมเดลตอม่อหยุดใต้ท้องคาน (ถูกตามแบบ) แต่เส้นคานใน SAP อยู่ระดับหลังคาน ช่วงความลึกคานเป็นจุดต่อคาน-เสา
        จึงให้ช่วงนั้นใช้หน้าตัดตอม่อ (ไม่ใช่เสาเล็ก) · คานแสดงผลห้อยลงจากเส้น (top center) ดู _insertion"""
        def vert(x):
            a, b = self.nodes[x["i"]], self.nodes[x["j"]]
            return abs(a["x"] - b["x"]) < 1e-6 and abs(a["y"] - b["y"]) < 1e-6
        def lo_hi(x):
            a, b = self.nodes[x["i"]], self.nodes[x["j"]]
            return (x["i"], x["j"]) if a["z"] <= b["z"] else (x["j"], x["i"])
        cols = [x for x in self.members.values() if x["type"] == "column" and vert(x)]
        by_bot = defaultdict(list)
        for x in cols:
            by_bot[lo_hi(x)[0]].append(x)
        horiz = defaultdict(list)
        for x in self.members.values():
            if x["type"] != "column" and abs(self.nodes[x["i"]]["z"] - self.nodes[x["j"]]["z"]) < 1e-6:
                horiz[x["i"]].append(x); horiz[x["j"]].append(x)
        sec_h = {x["id"]: x.get("h") or 0 for x in self.m.get("sections", [])}
        at = {}
        for nid in horiz:
            n = self.nodes[nid]
            at.setdefault((round(n["x"], 4), round(n["y"], 4)), []).append(nid)
        k = 0
        for pd in cols:
            bot, top = lo_hi(pd)
            nt = self.nodes[top]
            if horiz.get(top):
                continue                      # ตอม่อต่อคานที่ปลายบนอยู่แล้ว
            stubs = [x for x in by_bot.get(top, []) if x["id"] in self.members]
            if len(stubs) > 1:
                continue
            if stubs:
                st = stubs[0]
                if self._area(pd["section"]) <= self._area(st["section"]) + 1e-9:
                    continue
                s_top = lo_hi(st)[1]
            else:                             # ไม่มีเสาต่อขึ้น: หาจุดคานเหนือหัวตอม่อ
                st = None
                cand = [n for n in at.get((round(nt["x"], 4), round(nt["y"], 4)), []) if self.nodes[n]["z"] > nt["z"]]
                if not cand:
                    continue
                s_top = min(cand, key=lambda n: self.nodes[n]["z"])
            beams = [b for b in horiz.get(s_top, []) if (b.get("section") or "").startswith("RC")]
            if not beams:
                continue
            hb = max(sec_h.get(b["section"], 0) for b in beams)
            if self.nodes[s_top]["z"] - nt["z"] > hb + 0.06:   # ยาวเกินความลึกคาน = เสาจริง ไม่ใช่ช่วงจุดต่อ
                continue
            pd2 = dict(pd)
            if pd2["i"] == top:
                pd2["i"] = s_top
            else:
                pd2["j"] = s_top
            self.members[pd["id"]] = pd2
            if st:
                del self.members[st["id"]]
                self.merged[st["id"]] = pd["id"]
            k += 1
        if k:
            self.warn.append("ตอม่อ %d ต้น: ยาวถึงเส้นคาน (หลังคาน) แทนท่อนเสาเล็กในช่วงความลึกคาน" % k)

    def _snap_purlins(self):
        """แปที่วางบนหลังจันทัน → ย้ายแนวแกนลงมาที่แนวแกนจันทัน + สร้างจุดต่อที่จุดตัด (เฉพาะใน .s2k)"""
        purl = [x for x in self.members.values() if x["type"] == "purlin"]
        raf = [x for x in self.members.values() if x["type"] == "rafter"]
        if not purl or not raf:
            return
        P = lambda nid_: self.nodes[nid_]
        n_snap = 0
        for x in purl:
            a, b = P(x["i"]), P(x["j"])
            hits = []   # (t ตามแป, จุดบนแกนจันทัน)
            for r in raf:
                c, d = P(r["i"]), P(r["j"])
                # จุดตัดในแปลน (xy) ของเส้น a-b กับ c-d
                d1 = (b["x"] - a["x"], b["y"] - a["y"]); d2 = (d["x"] - c["x"], d["y"] - c["y"])
                den = d1[0] * d2[1] - d1[1] * d2[0]
                if abs(den) < 1e-12:
                    continue
                ex, ey = c["x"] - a["x"], c["y"] - a["y"]
                t = (ex * d2[1] - ey * d2[0]) / den
                u = (ex * d1[1] - ey * d1[0]) / den
                if -1e-6 <= t <= 1 + 1e-6 and -1e-6 <= u <= 1 + 1e-6:
                    hits.append((t, (c["x"] + u * d2[0], c["y"] + u * d2[1], c["z"] + u * (d["z"] - c["z"]))))
            if len(hits) < 2:
                self.warn.append("แป %s: ตัดจันทันน้อยกว่า 2 ตัว — ส่งตามตำแหน่งเดิม (ไม่ต่อกับจันทัน)" % x["id"])
                continue
            hits.sort()
            # แนวแกนใหม่ผ่านจุดตัดแรกและสุดท้าย (แปตรง) — ตรวจว่าจุดตัดอื่นอยู่บนแนวนี้
            (t0, p0), (t1, p1) = hits[0], hits[-1]
            if t1 - t0 < 1e-6:
                self.warn.append("แป %s: ตัดจันทันจุดเดียว — ส่งตามตำแหน่งเดิม" % x["id"])
                continue
            def at(t):
                k = (t - t0) / (t1 - t0)
                return tuple(p0[i] + k * (p1[i] - p0[i]) for i in range(3))
            bad = max(math.dist(at(t), p) for t, p in hits)
            if bad > 0.005:
                self.warn.append("แป %s: จุดตัดจันทันไม่อยู่ในแนวเดียวกัน (คลาด %.1f มม.) — ส่งตามตำแหน่งเดิม" % (x["id"], bad * 1000))
                continue
            ni, nj = "%s-SI" % x["id"], "%s-SJ" % x["id"]
            for nn, t in ((ni, 0.0), (nj, 1.0)):
                p = at(t)
                self.nodes[nn] = {"id": nn, "x": round(p[0], 6), "y": round(p[1], 6), "z": round(p[2], 6)}
            for k, (t, p) in enumerate(hits):
                if t < 1e-4 or t > 1 - 1e-4:
                    continue
                jn = "%s-X%02d" % (x["id"], k + 1)
                self.nodes[jn] = {"id": jn, "x": round(p[0], 6), "y": round(p[1], 6), "z": round(p[2], 6)}
                self.extra_joints.add(jn)
            self.members[x["id"]] = dict(x, i=ni, j=nj)
            n_snap += 1
        if n_snap:
            self.warn.append("แป %d เส้น: ลดแนวแกนลงมาที่แนวแกนจันทันและต่อที่จุดตัด (ระยะเยื้องบนหลังจันทันไม่คิดใน SAP)" % n_snap)

    def _half(self, x):
        """(ครึ่งความลึก, ครึ่งความกว้าง) ของหน้าตัด (ม.)"""
        sc = next((q for q in self.m.get("sections", []) if q["id"] == x["section"]), {})
        d = sc.get("dims") or {}
        h = d.get("h") or sc.get("h") or sc.get("d") or 0.1
        b = d.get("b") or sc.get("b") or sc.get("d") or h
        return h / 2, b / 2

    def _contacts(self):
        """จุดที่ปลายชิ้นส่วนวางชน/วางบนชิ้นอื่น (โมเดลเก็บตำแหน่งจริง เช่น หัวเสา +3.30 ใต้อะเสแนวแกน +3.35)
        → สร้างจุดบนแนวแกนชิ้นที่รองรับ แล้วผูกกับปลายชิ้นด้วย Body constraint (ข้อต่อแข็ง = ไม่มีการปลดแรง ตามที่ Earth ใช้)
        เกณฑ์ชน: ห่างในแปลน ≤ ครึ่งกว้างชิ้นรองรับ + ครึ่งกว้างชิ้นที่วาง + 6 มม.
                 ห่างแนวตั้ง ≤ ครึ่งลึกชิ้นรองรับ + ครึ่งลึกชิ้นที่วาง (ปลายเสา/ชิ้นตั้ง = 0 เพราะจุดอยู่ที่ผิวปลาย) + 6 มม.
        แปไม่อยู่ในเกณฑ์นี้ (จัดการใน _snap_purlins)"""
        TOL = 0.006
        mem = [x for x in self.members.values() if x["type"] != "purlin"]
        geo = {}
        for x in mem:
            a, b = self.nodes[x["i"]], self.nodes[x["j"]]
            A, B = (a["x"], a["y"], a["z"]), (b["x"], b["y"], b["z"])
            L = math.dist(A, B)
            if L < 1e-6:
                continue
            vert = abs(B[2] - A[2]) > 0.9 * L
            geo[x["id"]] = (A, B, L, vert, self._half(x))
        def on_axis(Q, g):
            A, B, L = g[0], g[1], g[2]
            t = sum((Q[k] - A[k]) * (B[k] - A[k]) for k in range(3)) / L
            return -1e-3 <= t <= L + 1e-3 and math.dist(Q, [A[k] + (B[k] - A[k]) * t / L for k in range(3)]) < 2e-3
        kinds = {s["id"]: str(s.get("kind", "")) for s in self.m.get("sections", [])}
        rc = lambda x: kinds.get(x["section"], "").startswith("rc_")
        groups = defaultdict(set)    # จุดปลาย -> จุดบนแนวแกนที่ผูก
        made = {}
        def joint_at(p):
            for nid_, n in self.nodes.items():
                if abs(n["x"] - p[0]) < 1e-3 and abs(n["y"] - p[1]) < 1e-3 and abs(n["z"] - p[2]) < 1e-3:
                    return nid_
            k = (round(p[0], 3), round(p[1], 3), round(p[2], 3))
            if k not in made:
                nn = "CJ-%.3f_%.3f_%.3f" % k
                self.nodes[nn] = {"id": nn, "x": p[0], "y": p[1], "z": p[2]}
                self.extra_joints.add(nn)
                made[k] = nn
            return made[k]
        for x in mem:
            if x["id"] not in geo:
                continue
            _, _, _, vm, (hm, bm) = geo[x["id"]]
            for end in (x["i"], x["j"]):
                n = self.nodes[end]
                E = (n["x"], n["y"], n["z"])
                for y in mem:
                    if y is x or y["id"] not in geo or end in (y["i"], y["j"]):
                        continue
                    if (rc(y) if x.get("seat") == "steel" else y.get("seat") == "steel" and rc(x)):
                        continue   # ต่อกับ คสล. เฉพาะที่จุดร่วม (lib/roofbuild.js)
                    A, B, L, vs, (hs, bs) = geo[y["id"]]
                    if vs:   # ชิ้นรองรับเป็นแนวตั้ง (เสา): ปลายชิ้นอื่นชนข้างเสา
                        if not (min(A[2], B[2]) - TOL <= E[2] <= max(A[2], B[2]) + TOL):
                            continue
                        P = (A[0], A[1], E[2])
                        if math.hypot(E[0] - P[0], E[1] - P[1]) > max(hs, bs) + (0 if vm else hm) + TOL:
                            continue
                    else:
                        dx, dy = B[0] - A[0], B[1] - A[1]
                        ll = dx * dx + dy * dy
                        if ll < 1e-12:
                            continue
                        t = ((E[0] - A[0]) * dx + (E[1] - A[1]) * dy) / ll
                        if t < -1e-6 or t > 1 + 1e-6:
                            continue
                        P = (A[0] + t * dx, A[1] + t * dy, A[2] + t * (B[2] - A[2]))
                        dpl = math.hypot(E[0] - P[0], E[1] - P[1])
                        dz = abs(E[2] - P[2])
                        if dpl > bs + bm + TOL or dz > hs + (0 if vm else hm) + TOL:
                            continue
                        if dpl > bs + TOL and dz > TOL:   # ห่างทั้งแปลนและแนวตั้ง = ไม่ชนกันจริง
                            continue
                    if math.dist(E, P) < 1e-3:
                        continue   # อยู่บนแนวแกนแล้ว (auto mesh ต่อให้)
                    if any(on_axis(E, g) and on_axis(P, g) for g in geo.values()):
                        continue   # E กับ P อยู่บนแกนชิ้นเดียวกันอยู่แล้ว (เช่น 2 จุดบนเสาต้นเดียว) — ต่อกันแล้ว
                    groups[end].add(joint_at(P))
        rows_def, rows_as = [], []
        for k, (end, ps) in enumerate(sorted(groups.items()), 1):
            nm = "BC%03d" % k
            rows_def.append(row(Name=nm, CoordSys="GLOBAL", UX="Yes", UY="Yes", UZ="Yes", RX="Yes", RY="Yes", RZ="Yes"))
            for j in [end] + sorted(ps):
                rows_as.append(row(Joint=j, Constraint=nm, Type="Body"))
                self.extra_joints.add(j)
        self.body = groups
        self.table("CONSTRAINT DEFINITIONS - BODY", rows_def)
        self.table("JOINT CONSTRAINT ASSIGNMENTS", rows_as)
        if groups:
            self.warn.append("ปลายชิ้นส่วนวางชนชิ้นอื่น %d จุด: ผูกกับแนวแกนชิ้นที่รองรับด้วย Body constraint (BC001–BC%03d)" % (len(groups), len(groups)))

    def _islands(self):
        """กลุ่มชิ้นส่วนที่ไม่ต่อถึงจุดรองรับ (ต่อกันที่จุดปลาย หรือจุดที่อยู่กลางชิ้นอื่น)"""
        par = {}
        def f(a):
            par.setdefault(a, a)
            while par[a] != a:
                par[a] = par[par[a]]; a = par[a]
            return a
        def u(a, b):
            par[f(a)] = f(b)
        pts = {nid_: (n["x"], n["y"], n["z"]) for nid_, n in self.nodes.items() if nid_ in self.used_nodes}
        for x in self.members.values():
            u(x["i"], x["j"])
            a, b = pts[x["i"]], pts[x["j"]]
            L = math.dist(a, b)
            if L < 1e-6:
                continue
            for nid_, p in pts.items():
                t = sum((p[k] - a[k]) * (b[k] - a[k]) for k in range(3)) / L
                if 1e-3 < t < L - 1e-3 and math.dist(p, [a[k] + (b[k] - a[k]) * t / L for k in range(3)]) < 2e-3:
                    u(nid_, x["i"])
        for e, ps in getattr(self, "body", {}).items():
            for p in ps:
                u(e, p)
        sup = {f(s["node"]) for s in self.m.get("supports", []) if s["node"] in pts}
        lost = defaultdict(list)
        for x in self.members.values():
            r = f(x["i"])
            if r not in sup:
                lost[r].append(x["id"])
        for ids in lost.values():
            self.warn.append("ชิ้นส่วน %d ชิ้นไม่ต่อถึงฐานราก (SAP จะ unstable) เช่น %s" % (len(ids), ", ".join(sorted(ids)[:5])))

    def sap_shape(self, s):
        if s["kind"] == "rc_rect":
            return "Rectangular"
        if s["kind"] == "rc_circle":
            return "Circle"
        if s["kind"] == "cold_formed" and s.get("shape") == "lipped_C":
            return "Cold Formed C"
        if s["kind"] in ("cold_formed", "steel") and s.get("shape") == "box":
            return "General" if double_c(s) else "Box/Tube"
        raise ValueError("หน้าตัด %s ชนิด %s/%s ยังไม่รองรับ" % (s["id"], s["kind"], s.get("shape")))

    def _sections(self):
        self.sections = {s["id"]: s for s in self.m.get("sections", [])}
        mat_of = {}
        for x in self.members.values():
            mat_of.setdefault(x["section"], x.get("material"))
        rows, rc = [], []
        for sid, mat in mat_of.items():
            s = self.sections[sid]
            shape = self.sap_shape(s)
            if shape == "Rectangular":
                rows.append(row(SectionName=sid, Material=mat, Shape=shape, t3=s["h"], t2=s["b"],
                                Color="Cyan", FromFile="No", AMod=1, A2Mod=1, A3Mod=1, JMod=1, I2Mod=1, I3Mod=1,
                                MMod=1, WMod=1))
            elif shape == "Circle":
                rows.append(row(SectionName=sid, Material=mat, Shape=shape, t3=s["d"],
                                Color="Cyan", FromFile="No", AMod=1, A2Mod=1, A3Mod=1, JMod=1, I2Mod=1, I3Mod=1,
                                MMod=1, WMod=1))
            elif shape in ("Box/Tube", "General"):
                smat = self._steel_mat(mat)
                if shape == "Box/Tube":
                    d = s.get("dims") or {}
                    h, b, t = d.get("h") or s["h"], d.get("b") or s["b"], d.get("t")
                    rows.append(row(SectionName=sid, Material=smat, Shape=shape, t3=h, t2=b, tf=t, tw=t,
                                    Color="Yellow", FromFile="No", AMod=1, A2Mod=1, A3Mod=1, JMod=1, I2Mod=1,
                                    I3Mod=1, MMod=1, WMod=1))
                else:
                    P = double_c_props(*double_c(s))
                    rows.append(row(SectionName=sid, Material=smat, Shape=shape, t3=P["t3"], t2=P["t2"],
                                    Area=P["A"], TorsConst=P["J"], I33=P["I33"], I22=P["I22"], I23=0,
                                    AS2=P["AS2"], AS3=P["AS3"], S33=P["S33"], S22=P["S22"], Z33=P["Z33"],
                                    Z22=P["Z22"], R33=P["R33"], R22=P["R22"], Color="Yellow", FromFile="No",
                                    AMod=1, A2Mod=1, A3Mod=1, JMod=1, I2Mod=1, I3Mod=1, MMod=1, WMod=1,
                                    Notes="2C ประกบคู่ปากชนปาก (กล่องปิด) — ค่าจาก sap_export.double_c_props"))
                    self.warn.append("หน้าตัด %s: General A=%.3f ซม.² I33=%.1f I22=%.1f J=%.1f ซม.⁴ (คำนวณเอง — SAP ไม่ตรวจออกแบบเหล็กขึ้นรูปเย็นให้)"
                                     % (sid, P["A"] * 1e4, P["I33"] * 1e8, P["I22"] * 1e8, P["J"] * 1e8))
                self.sec_mat[sid] = smat
            else:
                d, b, lip, t = parse_cf_name(s["name"])
                rows.append(row(SectionName=sid, Material=mat, Shape=shape, t3=d, t2=b, tw=t,
                                Radius=0, LipDepth=lip, Color="Red", FromFile="No",
                                AMod=1, A2Mod=1, A3Mod=1, JMod=1, I2Mod=1, I3Mod=1, MMod=1, WMod=1))
        self.table("FRAME SECTION PROPERTIES 01 - GENERAL", rows)

    # ---------- loads ----------
    def _patterns(self):
        L = self.m.get("loads", {})
        pats, cases, assign = [], [], []
        self.pattern_kind = {}
        for p in L.get("patterns", []):
            self.pattern_kind[p["id"]] = p["kind"]
            t = PATTERN_TYPE[p["kind"]]
            kw = dict(LoadPat=p["id"], DesignType=t, SelfWtMult=p["self_weight"] * 1 if p.get("self_weight") else 0)
            if p["kind"] in ("wind", "seismic"):
                kw["AutoLoad"] = "None"
            pats.append(row(**kw))
            cases.append(row(Case=p["id"], Type="LinStatic", InitialCond="Zero", DesTypeOpt="Prog Det",
                             DesignType=t, DesActOpt="Prog Det", DesignAct="Non-Composite", AutoType="None",
                             RunCase="Yes", CaseStatus="Not Run"))
            assign.append(row(Case=p["id"], LoadType="Load pattern", LoadName=p["id"], LoadSF=1))
        self.table("LOAD PATTERN DEFINITIONS", pats)
        self.table("LOAD CASE DEFINITIONS", cases)
        self.table("CASE - STATIC 1 - LOAD ASSIGNMENTS", assign)

    def _dir(self, d):
        return {"gravity": ("GLOBAL", "Gravity"), "X": ("GLOBAL", "X"), "Y": ("GLOBAL", "Y"), "Z": ("GLOBAL", "Z"),
                "local1": ("Local", "1"), "local2": ("Local", "2"), "local3": ("Local", "3"),
                "gravity_proj": ("GLOBAL", "Gravity Projected")}[d]

    def _member_loads(self):
        dist, point = [], []
        L = self.m.get("loads", {})
        items = list(L.get("member_loads", [])) + self._roof_to_rafters() + self._slab_loads() + self._wind_loads()
        for ml in items:
            if ml["member"] not in self.members:
                self.warn.append("น้ำหนัก %s: ไม่พบชิ้นส่วน %s" % (ml["id"], ml["member"]))
                continue
            cs, d = self._dir(ml.get("dir", "gravity"))
            if ml["kind"] == "uniform":
                dist.append(row(Frame=ml["member"], LoadPat=ml["pattern"], CoordSys=cs, Type="Force", Dir=d,
                                DistType="RelDist", RelDistA=0, RelDistB=1, FOverLA=ml["value"],
                                FOverLB=ml["value"]))
            elif ml["kind"] == "trapezoid":
                a, b = ml.get("at", [0, None])
                Lm = self._len(ml["member"])
                b = Lm if b is None else b
                if b - a < 1e-4:
                    self.warn.append("น้ำหนัก %s: ช่วงยาวศูนย์ ข้าม" % ml["id"])
                    continue
                dist.append(row(Frame=ml["member"], LoadPat=ml["pattern"], CoordSys=cs, Type="Force", Dir=d,
                                DistType="AbsDist", AbsDistA=a, AbsDistB=b, FOverLA=ml["value"][0],
                                FOverLB=ml["value"][1]))
            elif ml["kind"] == "point":
                at, L = ml.get("at", 0), self._len(ml["member"])
                if at >= L - 1e-4 or at <= 1e-4:     # ปลายชิ้น: ใช้ RelDist กัน AbsDist เกินความยาวเพราะทศนิยม
                    point.append(row(Frame=ml["member"], LoadPat=ml["pattern"], CoordSys=cs, Type="Force", Dir=d,
                                     DistType="RelDist", RelDist=1 if at >= L - 1e-4 else 0, Force=ml["value"]))
                else:
                    point.append(row(Frame=ml["member"], LoadPat=ml["pattern"], CoordSys=cs, Type="Force", Dir=d,
                                     DistType="AbsDist", AbsDist=at, Force=ml["value"]))
        self.table("FRAME LOADS - DISTRIBUTED", dist)
        self.table("FRAME LOADS - POINT", point)
        self._node_loads()

    def _node_loads(self):
        rows = []
        for q in self.m.get("loads", {}).get("node_loads", []):
            if q["node"] not in self.used_nodes:
                self.warn.append("น้ำหนัก %s: จุด %s ไม่ต่อกับชิ้นส่วนใด" % (q["id"], q["node"]))
                continue
            rows.append(row(Joint=q["node"], LoadPat=q["pattern"], CoordSys="GLOBAL",
                            **dict(zip(("F1", "F2", "F3", "M1", "M2", "M3"), q["force"]))))
        self.table("JOINT LOADS - FORCE", rows)

    def _len(self, mid):
        x = self.members[mid]
        a, b = self.nodes[x["i"]], self.nodes[x["j"]]
        return math.dist((a["x"], a["y"], a["z"]), (b["x"], b["y"], b["z"]))

    def _slab_loads(self):
        items, warn = slabload.member_loads(self.m, self.members, self.nodes)
        self.warn += warn
        return items

    def _roof_to_rafters(self):
        """area_loads บนหลังคา -> น้ำหนักแผ่บนแป (ถ้ามีแปในโมเดล) หรือจันทัน
        แป: กว้างรับ = กึ่งกลางระหว่างแปข้างเคียง ปลายถึงชายคา/สัน (วัดราบ)
            roof_live คิดต่อพื้นที่ราบ, กลุ่มอื่นคิดต่อพื้นที่ลาด (หารด้วย cos มุมลาด)
        จันทัน: กว้างรับ = กึ่งกลางระหว่างจันทันข้างเคียง ปลายถึงขอบหลังคา
            roof_live ใช้ Gravity Projected, กลุ่มอื่น Gravity ตามความยาวจริง"""
        roofs = {r["id"]: r for r in self.m.get("roofs", [])}
        slabs = {s["id"]: s for s in self.m.get("slabs", [])}
        out = []
        for al in self.m.get("loads", {}).get("area_loads", []):
            for tgt in al["targets"]:
                if tgt in slabs:
                    continue      # พื้นวางบนดินไม่ลงคาน · พื้นลอยดู _slab_loads
                r = roofs.get(tgt)
                if not r:
                    self.warn.append("น้ำหนัก %s: ไม่พบเป้าหมาย %s" % (al["id"], tgt))
                    continue
                if r["form"] in ("custom", "hip", "flat"):   # หลายผืน: roofplane.py
                    g = roofplane.gravity(r, self._geo(), al["pattern"], al["value"], self.pattern_kind.get(al["pattern"]) == "roof_live" or al.get("per") == "plan", al.get("on"))
                    out += [self._rd_item(q_, al["id"], i) for i, q_ in enumerate(g["items"])]
                    if g["bare"]:
                        self.warn.append("หลังคา %s: %d ผืนไม่พบแปหรือจันทันในโมเดล" % (tgt, g["bare"]))
                    if g["far"] > 0.05:
                        self.warn.append("หลังคา %s: พื้นที่ %.1f ตร.ม. อยู่ห่างจันทันเกิน 1.6 ม." % (tgt, g["far"]))
                    continue
                if r["form"] not in ("gable", "shed"):
                    self.warn.append("หลังคา %s แบบ %s: ยังไม่แปลงน้ำหนักลงแป/จันทันอัตโนมัติ" % (tgt, r["form"]))
                    continue
                proj = self.pattern_kind.get(al["pattern"]) == "roof_live" or al.get("per") == "plan"
                if al.get("on") == "rafter":   # เช่น ฝ้าแขวนใต้จันทัน — ลงจันทันโดยตรง ไม่ผ่านแป
                    got = self._to_rafters(r, al, proj)
                else:
                    got = self._to_purlins(r, al, proj) or self._to_rafters(r, al, proj)
                if not got:
                    self.warn.append("หลังคา %s: ไม่พบแปหรือจันทันในโมเดล" % tgt)
                out += got
        return out

    def _geo(self):
        return [{"id": x["id"], "type": x["type"], "a": tuple(self.nodes[x["i"]][k] for k in "xyz"), "b": tuple(self.nodes[x["j"]][k] for k in "xyz")} for x in self.members.values()]

    @staticmethod
    def _rd_item(q_, pre, i):
        v, o = q_["value"], dict(q_, id="%s#%d" % (pre, i))
        o["value"] = [round(a, 4) for a in v] if isinstance(v, list) else round(v, 4)
        if "at" in q_:
            o["at"] = [round(a, 5) for a in q_["at"]] if isinstance(q_["at"], list) else round(q_["at"], 5)
        return o

    def _in_outline(self, x, r):
        xs = [p[0] for p in r["outline"]]; ys = [p[1] for p in r["outline"]]
        out = []
        for nid in (x["i"], x["j"]):
            n = self.nodes[nid]
            out.append(min(xs) - 1e-6 <= n["x"] <= max(xs) + 1e-6 and min(ys) - 1e-6 <= n["y"] <= max(ys) + 1e-6)
        return all(out)

    def _to_purlins(self, r, al, proj):
        along = 0 if r.get("ridge", "X") == "X" else 1      # แปขนานสัน
        k_c = "yx"[along]                                     # พิกัดที่คงที่ตามแนวแป
        pur = [x for x in self.members.values() if x["type"] == "purlin" and self._in_outline(x, r)
               and abs(self.nodes[x["i"]][k_c] - self.nodes[x["j"]][k_c]) < 0.01]
        if not pur:
            return []
        cs = [p[1 - along] for p in r["outline"]]
        lo, hi = min(cs), max(cs)
        groups = ([(lo, (lo + hi) / 2), ((lo + hi) / 2, hi)] if r["form"] == "gable" else [(lo, hi)])
        cosp = math.cos(math.radians(r["pitch"]))
        out = []
        for g0, g1 in groups:
            mine = [x for x in pur if g0 - 1e-6 <= self.nodes[x["i"]][k_c] <= g1 + 1e-6]
            pos = sorted({round(self.nodes[x["i"]][k_c], 6) for x in mine})
            trib = {}
            for k, p in enumerate(pos):
                left = g0 if k == 0 else (pos[k - 1] + p) / 2
                right = g1 if k == len(pos) - 1 else (pos[k + 1] + p) / 2
                trib[p] = right - left
            for x in mine:
                w = al["value"] * trib[round(self.nodes[x["i"]][k_c], 6)] / (1 if proj else cosp)
                out.append({"id": "%s@%s" % (al["id"], x["id"]), "pattern": al["pattern"], "member": x["id"],
                            "kind": "uniform", "value": round(w, 4), "dir": "gravity"})
        return out

    def _to_rafters(self, r, al, proj):
        ax = 0 if r.get("ridge", "X") == "X" else 1  # ตำแหน่งจันทันวัดตามแนวสัน
        key = "xy"[ax]
        xs = [p[ax] for p in r["outline"]]
        lo, hi = min(xs), max(xs)
        mine = [x for x in self.members.values() if x["type"] == "rafter" and self._in_outline(x, r)
                and abs(self.nodes[x["i"]][key] - self.nodes[x["j"]][key]) < 1e-6]
        pos = sorted({round(self.nodes[x["i"]][key], 6) for x in mine})
        if not pos:
            return []
        trib = {}
        for k, p in enumerate(pos):
            left = lo if k == 0 else (pos[k - 1] + p) / 2
            right = hi if k == len(pos) - 1 else (pos[k + 1] + p) / 2
            trib[p] = right - left
        out = [{"id": "%s@%s" % (al["id"], x["id"]), "pattern": al["pattern"], "member": x["id"], "kind": "uniform",
                "value": round(al["value"] * trib[round(self.nodes[x["i"]][key], 6)], 4),
                "dir": "gravity_proj" if proj else "gravity"} for x in mine]
        if r.get("overhang") and not any(x["id"] for x in mine if self._reaches_edge(x, r)):
            self.warn.append("หลังคา %s: จันทันในโมเดลไม่ยื่นถึงชายคา น้ำหนักส่วนยื่นจะไม่ถูกรวม" % r["id"])
        return out

    def _reaches_edge(self, x, r):
        k = "yx"[0 if r.get("ridge", "X") == "X" else 1]
        cs = [p[1 if k == "y" else 0] for p in r["outline"]]
        return any(abs(self.nodes[n][k] - c) < 0.02 for n in (x["i"], x["j"]) for c in (min(cs), max(cs)))

    # ---------- ลม (M4 ก้อน 3) ----------
    @staticmethod
    def _roof_normal(r, x, y):
        """เวกเตอร์ตั้งฉากผิวหลังคาชี้ขึ้น ที่ตำแหน่งแปลน (x, y)"""
        th = math.radians(r["pitch"])
        sn, cs = math.sin(th), math.cos(th)
        xs = [p[0] for p in r["outline"]]; ys = [p[1] for p in r["outline"]]
        if r["form"] == "shed":
            low = r.get("low", "y2")
            d = {"y2": (0, sn), "y1": (0, -sn), "x2": (sn, 0), "x1": (-sn, 0)}[low]
            return (d[0], d[1], cs)
        if r.get("ridge", "X") == "X":
            return (0, sn if y > (min(ys) + max(ys)) / 2 else -sn, cs)
        return (sn if x > (min(xs) + max(xs)) / 2 else -sn, 0, cs)

    @staticmethod
    def _roof_z(r, x, y):
        """ระดับผิวหลังคาที่ตำแหน่งแปลน (ใช้หาความสูงผนังรับลมเหนือหัวเสา)"""
        t = math.tan(math.radians(r["pitch"]))
        xs = [p[0] for p in r["outline"]]; ys = [p[1] for p in r["outline"]]
        if r["form"] == "shed":
            low = r.get("low", "y2")
            d = {"y2": max(ys) - y, "y1": y - min(ys), "x2": max(xs) - x, "x1": x - min(xs)}[low]
        elif r.get("ridge", "X") == "X":
            d = min(y - min(ys), max(ys) - y)
        else:
            d = min(x - min(xs), max(xs) - x)
        return r["eave"] + d * t

    def _purlin_bands(self, r):
        """แปของหลังคา r พร้อมแถบรับแรง (ตั้งฉากแนวแป วัดราบ) — แบบเดียวกับ _to_purlins"""
        along = 0 if r.get("ridge", "X") == "X" or (r["form"] == "shed" and str(r.get("low", "y")).startswith("y")) else 1
        k_c = "yx"[along]
        pur = [x for x in self.members.values() if x["type"] == "purlin" and self._in_outline(x, r)
               and abs(self.nodes[x["i"]][k_c] - self.nodes[x["j"]][k_c]) < 0.01]
        cs = [p[1 - along] for p in r["outline"]]
        lo, hi = min(cs), max(cs)
        groups = ([(lo, (lo + hi) / 2), ((lo + hi) / 2, hi)] if r["form"] == "gable" else [(lo, hi)])
        out = []
        for g0, g1 in groups:
            mine = [x for x in pur if g0 - 1e-6 <= self.nodes[x["i"]][k_c] <= g1 + 1e-6]
            pos = sorted({round(self.nodes[x["i"]][k_c], 6) for x in mine})
            for x in mine:
                c = round(self.nodes[x["i"]][k_c], 6)
                k = pos.index(c)
                left = g0 if k == 0 else (pos[k - 1] + c) / 2
                right = g1 if k == len(pos) - 1 else (pos[k + 1] + c) / 2
                out.append((x, along, (left, right)))
        return out

    def _set_purlin_angles(self):
        """หมุนแกน local ของแปให้แกน 2 ตั้งฉากผิวหลังคา (แปกล่องวางแนบหลังจันทัน) → แรงลมใส่ทิศ Local 2 ได้ตรง ๆ"""
        roofs = self.m.get("roofs", [])
        k = 0
        for mid, x in list(self.members.items()):
            if x["type"] != "purlin":
                continue
            a, b = self.nodes[x["i"]], self.nodes[x["j"]]
            r = next((r for r in roofs if self._in_outline(x, r)), None)
            if not r:
                continue
            L = math.dist((a["x"], a["y"], a["z"]), (b["x"], b["y"], b["z"]))
            l1 = ((b["x"] - a["x"]) / L, (b["y"] - a["y"]) / L, (b["z"] - a["z"]) / L)
            n = self._roof_normal(r, (a["x"] + b["x"]) / 2, (a["y"] + b["y"]) / 2)
            l1xz = (l1[1], -l1[0], 0.0)
            ang = math.degrees(math.atan2(n[0] * l1xz[0] + n[1] * l1xz[1], n[2]))
            if abs(ang) > 1e-6:
                x2 = dict(x); x2["angle"] = round(ang, 4)
                self.members[mid] = x2
                k += 1
        if k:
            self.warn.append("แป %d เส้น: หมุนแกน local ให้แกน 2 ตั้งฉากผิวหลังคา (ลมใส่ Local 2)" % k)

    def _wind_loads(self):
        W = (self.m.get("loads") or {}).get("wind")
        if not W:
            return []
        if "zones" not in W or "derived" not in W:
            self.warn.append("loads.wind รูปแบบเก่า (ไม่มี zones จาก windgen) — ไม่ส่งแรงลม: รัน loadgen ใหม่")
            return []
        if W["derived"].get("method") == "members":   # ลงเป็นน้ำหนักบนชิ้นและบนพื้นแล้ว (lib/buildload.js)
            return []
        if W["derived"].get("method") == "planes":
            r = roofplane.wind(self.m, self._geo(), W)
            self.wind_sum = r["sum"]
            self.warn += r["warn"]
            return [self._rd_item(q_, q_["pattern"], i) for i, q_ in enumerate(r["items"])]
        roofs = {r["id"]: r for r in self.m.get("roofs", [])}
        faces = W["derived"]["faces"]
        out = []
        self.wind_sum = defaultdict(lambda: [0.0, 0.0, 0.0])
        by_pat = defaultdict(list)
        for zn in W["zones"]:
            by_pat[zn["pattern"]].append(zn)
        # แถบแปของทุกหลังคา
        bands = {rid: self._purlin_bands(r) for rid, r in roofs.items()}
        cols = []
        for x in self.members.values():
            if x["type"] not in ("column", "steel_column"):
                continue
            a, b = self.nodes[x["i"]], self.nodes[x["j"]]
            if abs(a["x"] - b["x"]) > 1e-6 or abs(a["y"] - b["y"]) > 1e-6 or min(a["z"], b["z"]) < -0.05:
                continue
            cols.append(x)
        for pid, zs in by_pat.items():
            # หลังคา → แป
            for rid in {z["target"] for z in zs if z["on"] == "roof"}:
                r = roofs[rid]
                cosp = math.cos(math.radians(r["pitch"]))
                rz = [z for z in zs if z["on"] == "roof" and z["target"] == rid]
                for x, along, (bl, br) in bands[rid]:
                    a, b = self.nodes[x["i"]], self.nodes[x["j"]]
                    ka, kb = "xy"[along], "yx"[along]
                    ca, cb = a[ka], b[ka]
                    pts = {ca, cb}
                    contrib = []
                    for z in rz:
                        R = z["rect"]
                        a0, a1 = (R[0], R[2]) if along == 0 else (R[1], R[3])
                        b0, b1 = (R[1], R[3]) if along == 0 else (R[0], R[2])
                        ov = min(br, b1) - max(bl, b0)
                        if ov <= 1e-9:
                            continue
                        contrib.append((a0, a1, -z["value"] * ov / cosp))
                        pts |= {min(max(a0, min(ca, cb)), max(ca, cb)), min(max(a1, min(ca, cb)), max(ca, cb))}
                    pts = sorted(pts)
                    segs = []
                    for s0, s1 in zip(pts, pts[1:]):
                        if s1 - s0 < 1e-6:
                            continue
                        m_ = (s0 + s1) / 2
                        w = sum(v for a0, a1, v in contrib if a0 - 1e-9 <= m_ <= a1 + 1e-9)
                        if segs and abs(segs[-1][2] - w) < 1e-9 and abs(segs[-1][1] - s0) < 1e-9:
                            segs[-1][1] = s1
                        else:
                            segs.append([s0, s1, w])
                    n = self._roof_normal(r, (a["x"] + b["x"]) / 2, (a["y"] + b["y"]) / 2)
                    for k, (s0, s1, w) in enumerate(segs):
                        if abs(w) < 1e-9:
                            continue
                        d0, d1 = sorted((abs(s0 - ca), abs(s1 - ca)))
                        out.append({"id": "%s@%s#%d" % (pid, x["id"], k), "pattern": pid, "member": x["id"], "kind": "trapezoid",
                                    "at": [round(d0, 5), round(d1, 5)], "value": [round(w, 4), round(w, 4)], "dir": "local2"})
                        F = w * (d1 - d0)
                        for i in range(3):
                            self.wind_sum[pid][i] += F * n[i]
            # ผนัง → เสา
            for axis in ("X", "Y"):
                fz = [z for z in zs if z["on"] == "face" and z["axis"] == axis]
                for at in sorted({z["at"] for z in fz}):
                    ka, kb = ("x", "y") if axis == "X" else ("y", "x")
                    mine = sorted([c for c in cols if abs(self.nodes[c["i"]][ka] - at) < 1e-3], key=lambda c: self.nodes[c["i"]][kb])
                    if not mine:
                        self.warn.append("ลม %s: ไม่พบเสาบนผนังแนว %s = %.2f" % (pid, ka, at))
                        continue
                    lo_f, hi_f = faces["Y" if axis == "X" else "X"]
                    sgn = 1 if abs(at - min(faces[axis])) < 1e-6 else -1     # ทิศแรง = −(ค่า) × เวกเตอร์ออกนอกผนัง
                    # เสาที่ตำแหน่งเดียวกัน (เช่น เสา คสล. + เสาเหล็กต่อบน) = แนวเดียว รับแถบเดียวกัน
                    # ดั้งที่วางบนอะเสเยื้องจากแนวเสาไม่เกินครึ่งหน้าเสา (อะเสชิดขอบนอก — Earth 11 ธ.ค. 2569) = แนวเดียวกับเสาข้างล่าง
                    stacks = defaultdict(list)
                    for c in sorted(mine, key=lambda c: (c["type"] != "column", self.nodes[c["i"]][kb])):
                        v = self.nodes[c["i"]][kb]
                        key = next((k_ for k_ in stacks if abs(k_ - v) <= 0.10 + 1e-6), round(v, 4))
                        stacks[key].append(c)
                    pos = sorted(stacks)
                    for k, sp in enumerate(pos):
                        t0 = lo_f if k == 0 else (pos[k - 1] + sp) / 2
                        t1 = hi_f if k == len(pos) - 1 else (sp + pos[k + 1]) / 2
                        f = 0.0
                        for z in fz:
                            if abs(z["at"] - at) > 1e-6:
                                continue
                            ov = min(t1, z["range"][1]) - max(t0, z["range"][0])
                            if ov > 1e-9:
                                f += z["value"] * ov
                        if abs(f) < 1e-9:
                            continue
                        f *= sgn
                        stk = sorted(stacks[sp], key=lambda c: max(self.nodes[c["i"]]["z"], self.nodes[c["j"]]["z"]))
                        for c in stk:
                            a, b = self.nodes[c["i"]], self.nodes[c["j"]]
                            Lc = abs(a["z"] - b["z"])
                            out.append({"id": "%s@%s" % (pid, c["id"]), "pattern": pid, "member": c["id"], "kind": "uniform",
                                        "value": round(f, 4), "dir": axis})
                            self.wind_sum[pid]["XYZ".index(axis)] += f * Lc
                        c = stk[-1]
                        a, b = self.nodes[c["i"]], self.nodes[c["j"]]
                        zt = max(a["z"], b["z"])
                        top = c["i"] if a["z"] > b["z"] else c["j"]
                        r = next(iter(roofs.values()))
                        hz = self._roof_z(r, a["x"], a["y"]) - zt
                        if hz > 1e-6:
                            P = f * hz
                            out.append({"id": "%s@%s-top" % (pid, c["id"]), "pattern": pid, "member": c["id"], "kind": "point",
                                        "at": round(abs(a["z"] - b["z"]) if top == c["j"] else 0.0, 5), "value": round(P, 4), "dir": axis})
                            self.wind_sum[pid]["XYZ".index(axis)] += P
        return out

    def wind_report(self):
        if not getattr(self, "wind_sum", None):
            return []
        return ["ลม %-7s ΣFx %9.1f  ΣFy %9.1f  ΣFz %9.1f กก." % (p, *v) for p, v in sorted(self.wind_sum.items())]

    def _automesh(self):
        """ชิ้นส่วนที่มีจุดต่อของชิ้นอื่นอยู่กลางช่วง (เช่น จันทันที่แปวางทับ) ให้ SAP แบ่งช่วงที่จุดนั้น"""
        pts = {nid: (n["x"], n["y"], n["z"]) for nid, n in self.nodes.items() if nid in self.used_nodes}
        rows = []
        for x in self.members.values():
            a, b = pts[x["i"]], pts[x["j"]]
            L = math.dist(a, b)
            if L < 1e-6:
                continue
            u = [(b[k] - a[k]) / L for k in range(3)]
            for nid, p in pts.items():
                if nid in (x["i"], x["j"]):
                    continue
                t = sum((p[k] - a[k]) * u[k] for k in range(3))
                if 1e-3 < t < L - 1e-3:
                    off = math.dist(p, [a[k] + u[k] * t for k in range(3)])
                    if off < 2e-3:
                        rows.append(row(Frame=x["id"], AutoMesh="Yes", AtJoints="Yes", AtFrames="No",
                                        NumSegments=0, MaxLength=0, MaxDegrees=0))
                        break
        self.table("FRAME AUTO MESH ASSIGNMENTS", rows)

    def _combos(self):
        rows = []
        for c in self.m.get("combos", []):
            first = True
            for pat, f in c["factors"].items():
                kw = dict(ComboName=c["id"])
                if first:
                    kw.update(ComboType="Linear Add", AutoDesign="No")
                kw.update(CaseType="Linear Static", CaseName=pat, ScaleFactor=f)
                if first:
                    kw.update(SteelDesign="Strength", ConcDesign="Strength", ColdDesign="Strength")
                rows.append(row(**kw))
                first = False
        self.table("COMBINATION DEFINITIONS", rows)

    def build(self):
        self._sections()
        self._grids()
        self._contacts()
        self._joints()
        self._restraints()
        self._materials()
        self._frames()
        self._automesh()
        self._islands()
        self._patterns()
        self._member_loads()
        self._combos()
        meta = self.m.get("meta", {})
        out = ["File exported from UD-Total-Station sap_export.py  project=%s  model_hash=%s"
               % (meta.get("name", ""), self.model_hash), ""]
        out.append('TABLE:  "PROGRAM CONTROL"')
        out.append(row(ProgramName="SAP2000", Version=self.version, CurrUnits="Kgf, m, C", SteelCode="AISC 360-16",
                       ConcCode="ACI 318-19", ColdCode="AISI-16"))
        out.append("")
        for name, rows in self.tables:
            out.append('TABLE:  "%s"' % name)
            out.extend(rows)
            out.append("")
        out.append("END TABLE DATA")
        return "\r\n".join(out) + "\r\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("model")
    ap.add_argument("-o", "--out")
    ap.add_argument("--version", default="23.0.0")
    a = ap.parse_args()
    m = json.load(open(a.model, encoding="utf-8"))
    ex = Exporter(m, a.version)
    txt = ex.build()
    out = a.out or os.path.splitext(os.path.splitext(a.model)[0])[0] + ".s2k"
    open(out, "w", encoding="utf-8", newline="").write(txt)
    # ไฟล์ประกอบ: จำ model_hash ตอนส่งออก เพื่อให้ตัวอ่านผลรู้ว่าผลวิเคราะห์มาจากโมเดลรุ่นไหน
    side = os.path.splitext(out)[0] + ".sap.json"
    json.dump({"model_hash": ex.model_hash, "model": os.path.basename(a.model), "s2k": os.path.basename(out),
               "exported_at": datetime.now().isoformat(timespec="seconds")},
              open(side, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("เขียน", out, "และ", side)
    if any(ord(c) > 127 for c in os.path.abspath(out)):
        print("  ! path มีอักษรไม่ใช่ภาษาอังกฤษ — SAP2000 import ได้ แต่รันวิเคราะห์ไม่ได้ (Illegal characters in file name):"
              " หลัง import ให้ Save As .sdb ไว้ในโฟลเดอร์/ชื่อไฟล์ภาษาอังกฤษก่อนกด Run")
    for w in ex.warn:
        print("  ! " + w)
    for w in ex.wind_report():
        print("  " + w)


if __name__ == "__main__":
    main()

"""สกัดบล็อกสัญลักษณ์งานสุขาภิบาลจาก DXF ต้นฉบับห้องน้ำ ท12 → ud_sn_symbols.dxf/.json (21 ธ.ค. 2569 · M6 แบบ SN-)

ใช้: python3 make_snsym.py "<WIP ห้องน้ำ 1 ล้าน  10.10.68REV.dxf>"
- UD-SN-SEPTIC  ถังบำบัดในแปลน (บล็อก gsfdgsd45fasr · ไม่มียี่ห้อในบล็อก) ศูนย์ (0,0) เส้นผ่านศูนย์กลางตัวถัง = 1 (วางสเกล = ⌀ ถังจริง) · แกนท่อเข้า-ออก = X
- UD-SN-TANK    ถังเก็บน้ำในแปลน (qeg4) ⌀ นอก = 1
- UD-SN-SEPSECT ถังบำบัดรูปตัด (แบบขยาย SN.3.01 ใน model space) ศูนย์ล่าง = หลังพื้นรองถัง · กว้างตัวถัง (Od) = 1 · สูง: ปากถัง = 1 (วางสเกล x = Od · y = H)
  ท่อเข้า/ออกเลื่อนให้ท้องท่อตรงสัดส่วน ih/H = 1410/1670 และ Oh/H = 1350/1670 ของรุ่น KS-2000 (S),(F) · ส่วนที่เป็นพื้น เหล็ก ดิน อิฐ ไม่เอา (วาดจากโมเดล)
กติกาบล็อกเหมือน make_t12style.py (เลเยอร์ 0 · สีจากเลเยอร์ต้นฉบับ · ตัด DEFPOINTS)"""
import sys, os, json
import ezdxf
from ezdxf.math import Matrix44
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = {'UD-SN-SEPTIC': ('gsfdgsd45fasr', None), 'UD-SN-TANK': ('qeg4', None)}


def main(path):
    src = ezdxf.readfile(path); lay = {l.dxf.name: abs(l.color) for l in src.layers}
    out = ezdxf.new('R2010', setup=True); out.units = 6; info = {}
    for name, (bn, _) in SRC.items():
        es = [e for e in src.blocks.get(bn) if e.dxf.layer.upper() != 'DEFPOINTS' and e.dxftype() in ('LINE', 'ARC', 'CIRCLE', 'LWPOLYLINE', 'SPLINE', 'ELLIPSE')]
        cs = [e for e in es if e.dxftype() == 'CIRCLE']
        big = max(cs, key=lambda e: e.dxf.radius); c = big.dxf.center; R = big.dxf.radius
        if name == 'UD-SN-SEPTIC':                      # วงตัวถังเขียนเป็นส่วนโค้ง (เว้นตรงท่อ) → รัศมี = ส่วนโค้งใหญ่สุดที่ร่วมศูนย์
            R = max(e.dxf.radius for e in es if e.dxftype() == 'ARC' and (e.dxf.center - c).magnitude < 0.02)
        M = Matrix44.translate(-c.x, -c.y, 0) @ Matrix44.scale(0.5 / R, 0.5 / R, 1)
        b = out.blocks.new(name)
        for e in es:
            v = e.copy(); v.transform(M); col = e.dxf.get('color', 256)
            v.dxf.color = lay.get(e.dxf.layer, 7) if col == 256 else col
            v.dxf.layer = '0'; v.dxf.linetype = 'Continuous'; b.add_entity(v)
        info[name] = dict(src=bn, n=len(es), r_src=round(R, 4)); print(name, info[name])
    # รูปตัดถัง
    BX, BY, OD, HH = 1580.297, 1461.15, 1.360, 1.588; b = out.blocks.new('UD-SN-SEPSECT'); n = 0
    from ezdxf import path as _path
    for e in src.modelspace():
        if e.dxftype() not in ('LINE', 'ARC', 'LWPOLYLINE') or e.dxf.layer not in ('0.10', '0.30'): continue
        try: pts = [(v.x, v.y) for v in _path.make_path(e).flattening(0.002)]
        except Exception: continue
        xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
        if min(xs) < 1579.0 or max(xs) > 1581.32 or min(ys) < BY - 1e-3 or max(ys) > BY + HH + 0.003: continue
        if any(abs(max(xs) - v) < 4e-3 or abs(min(xs) - v) < 4e-3 for v in (1579.545, 1581.047)): continue     # ขอบบ่อ/พื้น
        dy = 0.0
        if min(ys) > 1462.44 and max(ys) < 1462.60 and e.dxf.layer == '0.10':
            if max(xs) < 1580.16: dy = 1410 / 1670 * HH - (1462.474 - BY)
            elif min(xs) > 1580.40: dy = 1350 / 1670 * HH - (1462.447 - BY)
        b.add_lwpolyline([((x - BX) / OD, (y - BY + dy) / HH) for x, y in pts], dxfattribs={'layer': '0', 'color': 2 if e.dxf.layer == '0.30' else 8}); n += 1
    info['UD-SN-SEPSECT'] = dict(src='SN.3.01 model space', n=n); print('UD-SN-SEPSECT', n)
    out.saveas(os.path.join(HERE, 'ud_sn_symbols.dxf'))
    json.dump(info, open(os.path.join(HERE, 'ud_sn_symbols.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


if __name__ == '__main__': main(sys.argv[1])

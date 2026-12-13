"""เทียบสีปากกา (= ความหนาเส้นตาม .ctb) ของแผ่นเรากับ DXF ต้นฉบับ เส้นต่อเส้น (ก้อน 6a แก้ · 13 ธ.ค. 2569)

    python3 pen_compare.py ORIG.dxf OURS.dxf --orig-box X0 Y0 X1 Y1 --ours-box X0 Y0 X1 Y1 --shift DX DY [--detail LAYER COLOR]

- ดึงเส้นทุกเส้น (ขยายบล็อก/มิติ/MLINE · แปลงโค้งเป็นเส้น) ในกรอบ → สีที่ใช้พิมพ์จริง (BYLAYER/BYBLOCK/เลเยอร์ 0 ในบล็อกรับจาก INSERT)
- ย้ายพิกัดต้นฉบับด้วย −shift ให้ทับพิกัดของเรา (เช่น A.6.03 ท12: shift = 1080.123 1388.027 = กริด 1/A ต้นฉบับ)
- ทุกเส้นของเรา (ยาว ≥ 0.02) หาเส้นต้นฉบับที่ขนานและห่างกลางเส้น < 0.008 → สรุป % ความยาวตาม (เลเยอร์ สี) ของเรา → (สี ความหนา เลเยอร์) ต้นฉบับ · None = ต้นฉบับไม่มีเส้นนั้น
- --detail LAYER COLOR: พิมพ์ตำแหน่งกลางเส้นแยกตามสีต้นฉบับที่ทับ (หาว่าเส้นไหนต่าง)
- กรอบแผ่นต้นฉบับ: เลขแผ่น (TEXT ชั้น ตัวอักษร) − (39.584, 1.584) × สเกลบล็อก · กว้าง 42 × สเกล สูง 29.7 × สเกล (1:25 = 0.25 · 1:50 = 0.5)
"""
import sys, math, argparse, logging, collections
logging.disable(logging.WARNING)
import ezdxf
from ezdxf import bbox, path
from shapely.geometry import LineString, box as sbox
from shapely.strtree import STRtree
sys.path.insert(0, __import__('os').path.dirname(__file__))


def segments(fn, X0, Y0, X1, Y1):
    doc = ezdxf.readfile(fn); lay = {l.dxf.name: l.color for l in doc.layers}; out = []; B = sbox(X0, Y0, X1, Y1)
    def res(e, pc, pl):
        c = e.dxf.color; L = e.dxf.layer
        if c == 256: c = pc if (L == '0' and pc is not None) else abs(lay.get(L, 7))
        elif c == 0: c = pc if pc is not None else 7
        return abs(c), (pl if L == '0' and pl else L)
    def walk(e, pc=None, pl=None):
        try:
            b = bbox.extents([e], fast=True)
            if not b.has_data or b.extmax.x < X0 or b.extmin.x > X1 or b.extmax.y < Y0 or b.extmin.y > Y1: return
        except Exception: return
        c, L = res(e, pc, pl); t = e.dxftype()
        if t in ('INSERT', 'DIMENSION', 'MLINE'):
            try:
                for v in e.virtual_entities(): walk(v, c, L)
            except Exception: pass
            return
        if t in ('TEXT', 'MTEXT', 'ATTRIB', 'HATCH', 'WIPEOUT', 'SOLID'): return
        try: pts = [(q.x, q.y) for q in path.make_path(e).flattening(0.005)]
        except Exception: return
        for a, b2 in zip(pts, pts[1:]):
            g = LineString([a, b2]).intersection(B)
            if g.geom_type == 'LineString' and g.length > 1e-5: out.append((g.coords[0], g.coords[-1], c, L))
    for e in doc.modelspace(): walk(e)
    return out


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('orig'); ap.add_argument('ours')
    ap.add_argument('--orig-box', nargs=4, type=float, required=True); ap.add_argument('--ours-box', nargs=4, type=float, required=True)
    ap.add_argument('--shift', nargs=2, type=float, required=True); ap.add_argument('--detail', nargs=2)
    ap.add_argument('--ctb', default=None)
    a = ap.parse_args()
    from plotpdf import ctb_pens
    pens = ctb_pens(a.ctb) if a.ctb else ctb_pens(); pw = lambda c: pens.get(c, (None,))[0]
    O = segments(a.orig, *a.orig_box); M = segments(a.ours, *a.ours_box); DX, DY = a.shift
    og = [LineString([(p[0] - DX, p[1] - DY), (q[0] - DX, q[1] - DY)]) for p, q, *_ in O]; tr = STRtree(og)
    res = collections.defaultdict(collections.Counter); det = collections.defaultdict(list)
    for p, q, c, L in M:
        s = LineString([p, q])
        if s.length < 0.02: continue
        mp = s.interpolate(0.5, normalized=True); d = (q[0] - p[0], q[1] - p[1]); n = math.hypot(*d); best = None
        for i in tr.query(mp.buffer(0.01)):
            g = og[i]; u, v = g.coords[0], g.coords[-1]; e = (v[0] - u[0], v[1] - u[1]); ne = math.hypot(*e)
            if ne < 1e-9 or abs(d[0] * e[1] - d[1] * e[0]) / (n * ne) > 0.05: continue
            dd = g.distance(mp)
            if dd < 0.008 and (best is None or dd < best[0]): best = (dd, O[i][2], O[i][3])
        k = (best[1], pw(best[1]), best[2]) if best else None
        res[(L, c, pw(c))][k] += s.length
        if a.detail and L == a.detail[0] and c == int(a.detail[1]): det[k].append((round(mp.x, 2), round(mp.y, 2), round(s.length, 2)))
    for k in sorted(res, key=str):
        tot = sum(res[k].values()); print(k, round(tot, 1), [(v, round(w / tot * 100)) for v, w in res[k].most_common(4)])
    for k, v in det.items(): print('  ', k, len(v), v[:16])


if __name__ == '__main__': main()

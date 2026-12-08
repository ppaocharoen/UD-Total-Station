"""แปลนหลังคา: เครื่องหมายเสา + ลูกศร SLOPE + ข้อความสเปกหลังคา + ป้ายชี้ครอบ (role column / slope / roof_note / leader)
ต้นฉบับ ท12 A.2.02 · กฎ Earth 9 ธ.ค. 2569 (ตามที่เสนอ):
- เสา: "+" ยาว 4 มม. (A-COLS สี 5) ที่เสาโครงสร้างตั้งตรงที่ผ่านระนาบตัด (ไม่รวมเสาเอ็น) — ตำแหน่งซ้ำวาดครั้งเดียว
- SLOPE: ลูกศรโปร่งชี้ทางน้ำไหล (ขอบต่ำ) ยาว 44 มม. ก้านกว้าง 6 มม. สี 15 lw 0.15 + คำ SLOPE สี 3 สูง 3.5 มม. ตามแนวลูกศร
  จำนวน = 1 ตัวต่อความกว้างหลังคาราว 3.5 ม. (ขวางทางลาด) อย่างน้อย 1 · แบ่งเท่า ๆ ตามขอบหลังคา กลางความลึก
- ข้อความสเปก สี 2 สูง 2 มม. wf 0.9: 1 จุดต่อระนาบหลังคา (กลางความกว้าง กลางช่วงด้านสูงระหว่างหางลูกศรกับขอบ)
  แก้ต่อโครงการ drawing.roof.spec (ข้อความ) · drawing.roof.spec_at [[x, y], …] (ท12 = 2 จุดตามต้นฉบับ)
- ป้ายชี้ครอบ: เป้ากลางแถบครอบด้านขวาสุด → เฉียง 0.27 ขึ้น 18 มม. → นอน 10 มม. → ข้อความ (สเปกครอบ) · หลบแนวตัดแกน y โดยเลื่อนตามแถบครอบ · แก้เป้า drawing.roof.cap_leader_at
"""
import math, re
import ezdxf
from ezdxf.math import Vec2
from shapely.geometry import box as sbox, Polygon
from common.core import Plan, text_w
from .outline import roofs, CAP_W, cap_segs

ROLES = ('column', 'slope', 'roof_note', 'leader')
SLOPE_PTS = [(0, 1.10), (-0.443, 0.968), (-0.427, 0.846), (-0.15, 1.0), (-0.15, -1.1), (0.15, -1.1), (0.15, 1.0), (0.427, 0.846), (0.443, 0.968)]   # ที่ 1:50 (ม.)
SLOPE_EVERY = 3.5
COVER_TH = {'metal_sheet': 'หลังคาเมทัลชีท', 'upvc': 'หลังคา UPVC', 'tile': 'หลังคากระเบื้อง'}
WF = 0.9


def cfg(m): return (m.get('drawing') or {}).get('roof') or {}


def spec_text(m, r):
    c = cfg(m)
    if c.get('spec'): return c['spec']
    if r.get('spec'): return r['spec']
    t = COVER_TH.get(r.get('cover'), 'หลังคา'); th = re.search(r'(\d+\.\d+)\s*มม', r.get('note') or '')
    return t + (f' หนา {th.group(1)} มม.' if th else '')


def draw_columns(c):
    k = c.k; seen = set(); e = 2 * k
    for x, poly in Plan(c.m).columns():
        if x['type'] == 'stiffener': continue
        p = poly.centroid; key = (round(p.x, 3), round(p.y, 3))
        if key in seen: continue
        seen.add(key)
        c.msp.add_line((p.x - e, p.y), (p.x + e, p.y), dxfattribs={'layer': 'A-COLS'})
        c.msp.add_line((p.x, p.y - e), (p.x, p.y + e), dxfattribs={'layer': 'A-COLS'})
    c.info['col_marks'] = len(seen)


def _txt(c, s, at, h, rot=0, color=2, wf=WF, align='MIDDLE_CENTER', layer='A-ANNO-TEXT', style='Cordia'):
    e = c.msp.add_text(s, height=h, rotation=rot, dxfattribs={'layer': layer, 'style': style, 'color': color, 'width': wf})
    e.set_placement(tuple(at), align=ezdxf.enums.TextEntityAlignment[align]); return e


def draw_slopes(c):
    k, f = c.k, c.k / 0.05; n_all = 0; c.slope_geo = []
    for (r, sheet, ld), rg in zip(c.sheet_geo, c.roof_geo):
        x0, y0, x1, y1 = rg.bounds                                # แบ่งตามขอบหลังคา (ต้นฉบับ ท12)
        across = Vec2(ld.y, -ld.x)                                   # ขวางทางลาด
        W = abs(across.x) * (x1 - x0) + abs(across.y) * (y1 - y0); D = abs(ld.x) * (x1 - x0) + abs(ld.y) * (y1 - y0)
        fs = min(f, 0.6 * D / 2.2)                                  # หลังคาตื้น: ลูกศรสั้นลง
        n = max(1, int(W / SLOPE_EVERY)); ctr = Vec2((x0 + x1) / 2, (y0 + y1) / 2)
        rot = math.degrees(math.atan2(ld.y, ld.x)); trot = rot if -90 < rot <= 90 else rot + 180
        for i in range(n):
            cc = ctr + across * (W * ((i + 1) / (n + 1) - 0.5))
            P = [cc + across * (u * fs) + ld * (v * fs) for u, v in SLOPE_PTS]
            c.msp.add_lwpolyline([tuple(p) for p in P], close=True, dxfattribs={'layer': 'A-ANNO-SYMB', 'color': 15, 'lineweight': 15})
            _txt(c, 'SLOPE', cc - ld * (0.05 * fs), 3.5 * k, rot=trot, color=3, wf=1.0, style=f'1-{c.scale}')
            c.slope_geo.append(Polygon([tuple(p) for p in P]))
        n_all += n
        c.spec_default = getattr(c, 'spec_default', []) + [(r, ctr - ld * ((D / 2 + 1.1 * fs) / 2))]   # กลางช่วงด้านสูง: หางลูกศร ↔ ขอบ
    c.info['slopes'] = n_all


def draw_spec(c):
    k = c.k; cf = cfg(c.m); n = 0; c.note_geo = []
    pts = [(rr, Vec2(p)) for rr in [rs[0] for rs in roofs(c.m)][:1] for p in cf['spec_at']] if cf.get('spec_at') else getattr(c, 'spec_default', [])
    for r, at in pts:
        t = spec_text(c.m, r); h = 2 * k
        _txt(c, t, at, h); n += 1
        w = text_w(t, h * WF); c.note_geo.append(sbox(at.x - w / 2, at.y - h, at.x + w / 2, at.y + h))
    c.info['roof_notes'] = n


def draw_cap_leader(c):
    k = c.k; m = c.m; cf = cfg(m)
    caps = [f for f in m.get('finishes', []) if 'ครอบ' in (f.get('spec') or '') and f.get('place')]
    if not caps or not c.sheet_geo: c.info['cap_leader'] = 0; return
    if cf.get('cap_leader_at'): t = Vec2(cf['cap_leader_at'])
    else:                                                          # แถบครอบด้านขวาสุด กลางช่วง
        segs = cap_segs(m); s = max(segs, key=lambda s_: (min(s_.coords[0][0], s_.coords[-1][0]), s_.length))
        a, b = Vec2(s.coords[0]), Vec2(s.coords[-1]); mid = (a + b) / 2
        inn = Vec2(c.roof_geo[0].centroid.coords[0]) - mid; u = (b - a).normalize(); nn = Vec2(-u.y, u.x)
        if nn.dot(inn) < 0: nn = -nn
        t = mid + nn * (CAP_W / 2)
    dy = 18.24 * k
    # หลบแนวตัดแกน y (เส้น + ธงท้ายยื่นพ้นขอบขวา): ช่วงเป้า−2 มม. ถึงเส้นนอน+3 มม. ต้องไม่มีแนวตัด · ขยับตามแถบครอบทีละ 5 ซม. (ใกล้เป้าเดิมก่อน)
    ys = [sc['at'] for sc in c.secs if sc.get('axis') == 'y']
    ok = lambda ty: not any(ty - 2 * k <= a <= ty + dy + 3 * k for a in ys) and c.y0 + 0.1 < ty < c.y1 - dy - 0.1
    for j in sorted(range(-80, 81), key=abs):
        if ok(t.y + 0.05 * j): t = Vec2(t.x, t.y + 0.05 * j); break
    e = t + Vec2(0.27 * dy, dy); x_e = e.x + 10.14 * k
    pl = c.msp.add_lwpolyline([tuple(t), tuple(e), (x_e, e.y)], dxfattribs={'layer': 'A-ANNO-TEXT', 'color': 11})
    dv = (t - e).normalize(); ov = dv.orthogonal()
    c.msp.add_solid([tuple(t), tuple(t - dv * 2.0 * k + ov * 0.5 * k), tuple(t - dv * 2.0 * k - ov * 0.5 * k)], dxfattribs={'layer': 'A-ANNO-TEXT', 'color': 11})
    _txt(c, caps[0]['spec'], (x_e + 1.4 * k, e.y + 1.2 * k), 2 * k, align='MIDDLE_LEFT')   # ข้อความเหนือเส้นนอนเล็กน้อย (ต้นฉบับ)
    c.info['cap_leader'] = 1

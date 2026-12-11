"""มิติบนรูปตัด (role dims · ก้อน 5c-4 · ต้นฉบับ ท12 A.4.01–06 · Earth 11 ธ.ค. 2569 "อัตโนมัติ + เพิ่ม/ลบรายตัว")

กติกาอัตโนมัติ (ผนังที่ถูกตัด ยอดต่ำกว่าระดับอะเส และสูงกว่าพื้น +1.00 — ผนังเตี้ยใต้เคาน์เตอร์/คันไม่ใส่)
- ความสูงภายใน (แนวตั้ง): พื้นห้อง (ด้านที่สูงกว่า) → ยอดผนัง · ผนังนอกเพิ่ม ยอดผนัง → อะเส (ต้นฉบับ A.4.02–04 2.60 + 0.50)
  ผนังนอก: เส้นมิติด้านนอกอาคาร · ผนังใน: ด้านที่หันเข้ากลางอาคาร · ห่างผิวผนัง 5.5 มม.
  ความสูงเดียวกันในห้องเดียวกัน (ห้องด้านที่วางมิติ · ผนังนอกนับห้องด้านใน) ใส่ครั้งเดียว — ทำจากขอบอาคารเข้าหากลาง
  (ต้นฉบับ A.4.03: ผนังกั้นห้องส้วม 2.40 ห้องชาย 1 ตัว ห้องหญิง 1 ตัว ที่ผนังริมสุด)
- มิติย่อยแถวบนกริด (แนวนอน 40.4 มม. ใต้ ±0.00 · แถวกริด 46): โซ่ระหว่างผนังที่ถูกตัดทุกตัว (รวมผนังเตี้ย/แผงประตูที่ถูกตัด)
  ผนังบนกริด = จุดกริด · กริดไม่มีผนังไม่ใส่ (Earth 11 ธ.ค. 2569 · ต้นฉบับ A.4.01 2.20 1.00 1.70) · ใส่เมื่อมีผนังตัดนอกกริดอย่างน้อย 1 ผนัง · ปลายบนกริดหัวจุดกลม (ต้นฉบับ A.4.03 2.10 1.05 1.05 1.15 …)
แก้ต่อโครงการ: drawing.sect_dims = {แผ่น: {remove: [มิติ], add: [มิติ]}} รูปแบบเดียวกับ drawing.elev_dims (elev/dims)
"""
from shapely.ops import unary_union
from shapely.geometry import Point

VOFF_MM = 5.5
SUBROW_MM = 40.4
ON_GRID = 0.06
LOW = 1.00


def eave_z(c):
    zs = [L['z'] for L in c.m.get('levels') or [] if 'อะเส' in ((L.get('desc') or '') + ' ' + L.get('name', '')) or L.get('name', '').upper() == 'EAVE']
    return max(zs) if zs else None


def _floor_near(sp, u, side, default):
    """พื้นห้องด้าน side ของผิวผนัง · ไม่มีพื้นห้องที่จุด (รางพื้นไม่มีป้ายห้อง) → ช่วงที่ใกล้สุดทางด้านนั้น"""
    q = u + side * 0.05
    for u0, u1, *_, z in sp:
        if u0 - 1e-6 <= q <= u1 + 1e-6: return z
    c = [(abs((u0 if side > 0 else u1) - q), z) for u0, u1, *_, z in sp if (u0 >= q if side > 0 else u1 <= q)]
    return min(c)[1] if c else default


def cut_walls(c, low=LOW, doors=False):
    """→ [dict(w, u0, u1, uc, top, floor, ext)] ผนังที่ถูกตัด (ไม่รวมผนังเตี้ยกว่าพื้น + low · ประตูบานเปิดที่ถูกตัดนับเป็นผนังของมัน)"""
    from sect.rooms import spans
    from sect.tags import _floor_at, _interior
    sp = spans(c); lens = {}
    for u0, u1, *_, z in sp: lens[z] = lens.get(z, 0) + u1 - u0
    main_z = max(lens, key=lens.get) if lens else 0.0
    W = {w['id']: w for w in c.m.get('walls', [])}
    cut = {}
    O = {o['id']: o['wall'] for o in c.m.get('openings', [])}; dr = {}
    for f in c.faces:
        if not f.cut: continue
        if f.cls == 'wall' and f.src in W: cut.setdefault(f.src, []).append(f.poly)
        elif doors and f.cls == 'door_leaf' and O.get(f.src.split(':')[0]) in W: dr.setdefault(O[f.src.split(':')[0]], []).append(f.poly)
    for wid, ps in dr.items(): cut.setdefault(wid, ps)        # แผงที่มีแต่ประตูถูกตัด (หน้าห้องส้วม) — ผนังที่มีหน้าตัดใช้ศูนย์กลางผนัง
    out = []
    for wid, ps in cut.items():
        w = W[wid]; G = unary_union(ps); u0, z0, u1, z1 = G.bounds
        lt = [f.poly for f in c.faces if f.cut and f.cls == 'lintel' and f.poly.bounds[0] < u1 - 1e-4 and f.poly.bounds[2] > u0 + 1e-4]
        if lt: z1 = max(z1, max(q.bounds[3] for q in lt))       # ทับหลังบนผนังนับเป็นยอดผนัง (ต้นฉบับ A.4.01 หน้าห้องส้วม 2.40)
        fl = max(_floor_near(sp, u0, -1, main_z), _floor_near(sp, u1, 1, main_z))
        top = z1
        if top < fl + low: continue
        out.append(dict(w=w, u0=u0, u1=u1, uc=(u0 + u1) / 2, top=top, floor=fl, ext=bool(w.get('exterior'))))
    return out, sp, main_z


def _room(sp, u, side):
    q = u + side * 0.05
    for u0, u1, name, *_ in sp:
        if u0 - 1e-6 <= q <= u1 + 1e-6: return name
    return None


def auto(c):
    from elev.grid import BOT_MM
    k = c.k; ez = eave_z(c); ws, sp, main_z = cut_walls(c)
    out = []
    if ws:
        mid = (c.bbox[0] + c.bbox[2]) / 2
        done = set()
        for x in sorted(ws, key=lambda x: -abs(x['uc'] - mid)):          # จากขอบอาคารเข้าหากลาง
            if ez is not None and x['top'] >= ez - 0.02: continue
            to_mid = 1 if x['uc'] < mid else -1
            side = -to_mid if x['ext'] else to_mid                         # ผนังนอก → ด้านนอก · ผนังใน → เข้ากลางอาคาร
            face = x['u1'] if side > 0 else x['u0']
            room = _room(sp, x['u1'] if to_mid > 0 else x['u0'], to_mid)   # ห้องด้านใน (ผนังนอก) / ด้านที่วางมิติ (ผนังใน)
            key = (room, round(x['floor'], 3), round(x['top'], 3))
            if key in done: continue
            done.add(key)
            base = face + side * VOFF_MM * k
            out.append([face, x['floor'], face, x['top'], base, 'v'])
            if x['ext'] and ez is not None and ez - x['top'] > 0.05: out.append([face, x['top'], face, ez, base, 'v'])
    # มิติย่อยแถวบนกริด (Earth 11 ธ.ค. 2569 ตามต้นฉบับ A.4.01/02/06): โซ่ระยะระหว่างผนังที่ถูกตัดทุกตัว (รวมผนังเตี้ยใต้เคาน์เตอร์ แผงหน้าห้องส้วม)
    #   ผนังบนกริดใช้ตำแหน่งกริด (หัวจุดกลม) · กริดที่ไม่มีผนังตัดไม่ใส่ · ใส่เมื่อมีผนังตัดนอกกริดอย่างน้อย 1 ตัว
    gs = [u for u, _ in getattr(c, 'grid_u', [])]
    wa = [x for x in cut_walls(c, low=0.05, doors=True)[0] if gs and gs[0] - ON_GRID < x['uc'] < gs[-1] + ON_GRID]
    pts = {}
    for x in wa:
        g = next((g for g in gs if abs(x['uc'] - g) <= ON_GRID), None)
        if g is not None: pts.setdefault(round(g, 4), (g, -BOT_MM * k))
        else: pts.setdefault(round(x['uc'], 4), (x['uc'], x['floor']))
    if any(abs(p[1] + BOT_MM * k) > 1e-9 for p in pts.values()):
        P = sorted(pts.values())
        for (a, za), (b, zb) in zip(P, P[1:]):
            if b - a > 0.02: out.append([a, za, b, zb, -SUBROW_MM * k, 'h', 'dot'])
    return out


def draw(c, sheet_no):
    from elev import dims as e_dims
    return e_dims.draw(c, sheet_no, auto_fn=auto, key='sect_dims')

"""มิติบนรูปตัด (role dims · ก้อน 5c-4 · ต้นฉบับ ท12 A.4.01–06 · Earth 11 ธ.ค. 2569 "อัตโนมัติ + เพิ่ม/ลบรายตัว")

กติกาอัตโนมัติ (ผนังที่ถูกตัด ยอดต่ำกว่าระดับอะเส และสูงกว่าพื้น +1.00 — ผนังเตี้ยใต้เคาน์เตอร์/คันไม่ใส่)
- ความสูงภายใน (แนวตั้ง): พื้นห้อง (ด้านที่สูงกว่า) → ยอดผนัง · ผนังนอกเพิ่ม ยอดผนัง → อะเส (ต้นฉบับ A.4.02–04 2.60 + 0.50)
  ผนังนอก: เส้นมิติด้านนอกอาคาร · ผนังใน: ด้านที่หันเข้ากลางอาคาร · ห่างผิวผนัง 5.5 มม.
  ความสูงเดียวกันในห้องเดียวกัน (ห้องด้านที่วางมิติ · ผนังนอกนับห้องด้านใน) ใส่ครั้งเดียว — ทำจากขอบอาคารเข้าหากลาง
  (ต้นฉบับ A.4.03: ผนังกั้นห้องส้วม 2.40 ห้องชาย 1 ตัว ห้องหญิง 1 ตัว ที่ผนังริมสุด)
- มิติย่อยแถวบนกริด (แนวนอน 40.4 มม. ใต้ ±0.00 · แถวกริด 46): ระยะสุทธิระหว่างผนังที่ถูกตัด (Earth 11 ธ.ค. 2569 รอบ 5d) — ดู chain_points
  ผนังบนกริด = จุดกริด · กริดไม่มีผนังไม่ใส่ · ใส่เมื่อมีจุดนอกกริดอย่างน้อย 1 จุด · ปลายบนกริดหัวจุดกลม
- มิติรวม ±0.00 → ระดับบนสุดเส้นที่ 2 ข้างคอลัมน์ระดับ: elev/levels.draw(outer=True)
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


def _stacked(c, w):
    """มีแผง/ผนังอื่นตั้งบนยอดผนังนี้ (ท้องแผง = ยอดผนัง · แนวทับกันเกินครึ่ง)"""
    from shapely.geometry import LineString
    p = w.get('path') or []
    if len(p) < 2: return False
    ln = LineString([tuple(q[:2]) for q in p])
    for o in c.m.get('walls', []):
        q = o.get('path') or []
        if o is w or len(q) < 2 or abs((o.get('bottom') or 0) - w.get('top', 0)) > 0.02: continue
        if LineString([tuple(r[:2]) for r in q]).buffer(0.05).intersection(ln).length > 0.5 * ln.length: return True
    return False


def _hits_panel(c, u, z0, z1):
    from shapely.geometry import LineString
    ln = LineString([(u, z0), (u, z1)])
    return any(f.cls == 'screen' and not f.cut and f.poly.intersects(ln) for f in c.faces)


def _hits_roof(c, u, z0, z1):
    """เส้นมิติตั้งที่ u ช่วง z0–z1 ทับผิวหลังคา/ฝ้า/เชิงชาย/โครงเหล็ก (หลังคาลาดต่ำกว่าระดับอะเสด้านนอก)"""
    from shapely.geometry import LineString
    ln = LineString([(u, z0), (u, z1 - 0.012)])   # ฝ้าชายคาหนา 6 มม. ใต้ระดับอะเสไม่นับ
    if z1 - z0 < 0.6: ln = LineString([(u, z0), (u, z1)])
    return any(f.layer in ('A-ELEV-ROOF', 'A-ELEV-STEL') and (f.cut or f.part == 'bottom') and f.poly.intersects(ln) for f in c.faces)   # หน้าตัด/ท้องหลังคา-ฝ้าชายคา (ไม่นับเชิงชายไกลข้างหลัง)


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
            uo = (x['u1'] if side > 0 else x['u0']) + side * VOFF_MM * k
            if x['ext'] and (_hits_roof(c, uo, x['floor'], ez if ez is not None else x['top'])
                             or (ez is not None and 0.05 < ez - x['top'] < 0.35 and _hits_roof(c, uo, x['top'], ez + 0.10))):   # ช่วงยอดผนัง→อะเสสั้น: ตัวเลขยื่นเลยอะเส ชนฝ้าชายคาลาด
                side = to_mid                                              # ด้านนอกชนหลังคา/ฝ้าชายคา (ด้านต่ำของหลังคาลาด) → วางด้านใน (ต้นฉบับ A.4.01 2.90/0.20 · Earth 11 ธ.ค. 2569 "เส้นระยะทับโมเดล")
            face = x['u1'] if side > 0 else x['u0']
            room = _room(sp, x['u1'] if to_mid > 0 else x['u0'], to_mid)   # ห้องด้านใน (ผนังนอก) / ด้านที่วางมิติ (ผนังใน)
            key = (room, round(x['floor'], 3), round(x['top'], 3))
            if key in done: continue
            done.add(key)
            zhi = ez if (x['ext'] or _stacked(c, x['w'])) and ez is not None else x['top']
            base = face + side * VOFF_MM * k
            for n_ in range(1, 8):                                         # เส้นมิติทับแผง/ระแนงข้างหลัง → เลื่อนออกทีละ 5.5 มม. (Earth 11 ธ.ค. 2569 "เส้นระยะทับโมเดล")
                b_ = face + side * VOFF_MM * k * n_
                if not _hits_panel(c, b_, x['floor'], zhi): base = b_; break
            out.append([face, x['floor'], face, x['top'], base, 'v'])
            if (x['ext'] or _stacked(c, x['w'])) and ez is not None and ez - x['top'] > 0.05: out.append([face, x['top'], face, ez, base, 'v'])   # + ผนังที่มีแผงตั้งบนยอด (ระแนง · ต้นฉบับ A.4.01 0.70)
    else:                                     # ระนาบไม่ผ่านผนังใด (รูปตัด E มองผิวนอกผนังหน้า) → มิติของแผง/ช่องแบบรูปด้าน (ต้นฉบับ A.4.05 · Earth 11 ธ.ค. 2569 "เส้นระยะไม่ครบ")
        from elev import dims as e_dims
        out += e_dims.auto(c)
    out += _ext_floor(c)
    out += chain(c)
    return out


STALL = 'ห้องส้วม'


def _span_of(sp, q, side):
    """ห้องที่ u = q (ไม่มี → ห้องที่ใกล้สุดทาง side)"""
    for u0, u1, name, *_ in sp:
        if u0 - 1e-6 <= q <= u1 + 1e-6: return name
    c = [(abs((u0 if side > 0 else u1) - q), name) for u0, u1, name, *_ in sp if (u0 >= q if side > 0 else u1 <= q)]
    return min(c)[1] if c else None


def chain_points(c):
    """→ [(ซ้าย, ขวา, z ซ้าย, z ขวา)] จุดวัดของผนังที่ถูกตัดแต่ละตัว (เรียงตาม u) สำหรับมิติแถวบนกริด
    กติกา (Earth 11 ธ.ค. 2569 เลือก "ระยะสุทธิ" ตามต้นฉบับ ท12 A.4.01–06):
    - ผนังที่ผิว/ศูนย์กลางอยู่บนกริด (≤ 0.06) → จุดกริด (หัวจุดกลม)
    - ผนังกั้นห้องส้วมเรียงกัน (สองข้างเป็นห้องส้วม) → ศูนย์กลาง (ต้นฉบับ A.4.03 1.05 1.15 1.10)
    - แผงหน้าห้องส้วม (ผนัง kind other มีประตู) → ผิวด้านนอกห้องส้วม · ความกว้างนับทับหลัง/เสาเอ็นที่ถูกตัดเหนือแผง (ต้นฉบับ 4.10 = ผิวทับหลัง 0.10)
    - ผนังเตี้ยใต้เคาน์เตอร์ (ยอดต่ำกว่าพื้น + 1.00) → ผิวด้านห่างจากผนังเต็มที่ใกล้สุด = ความลึกเคาน์เตอร์ (ต้นฉบับ A.4.02 0.60)
    - ผนังอื่น → ผิวซ้าย/ขวาของตัวเอง (ช่วงระหว่างผนัง = ระยะสุทธิผิวถึงผิว ไม่ต่อข้ามความหนาผนัง · ต้นฉบับ A.4.04 2.00 3.20 5.40)"""
    from elev.grid import BOT_MM
    from sect.rooms import spans
    k = c.k; gs = [u for u, _ in getattr(c, 'grid_u', [])]
    if not gs: return []
    sp = spans(c); gz = -BOT_MM * k
    ws = [x for x in cut_walls(c, low=0.05, doors=True)[0] if gs[0] - ON_GRID < x['uc'] < gs[-1] + ON_GRID]
    full = [x for x in ws if x['top'] >= x['floor'] + LOW]
    pts = []
    for x in sorted(ws, key=lambda x: x['uc']):
        w = x['w']; u0, u1, fz = x['u0'], x['u1'], x['floor']
        lt = [f.poly.bounds for f in c.faces if f.cut and f.cls == 'lintel' and f.poly.bounds[0] < u1 - 1e-4 and f.poly.bounds[2] > u0 + 1e-4]
        if lt and w.get('kind') == 'other': u0, u1 = (round(v * 200) / 200 for v in (min([u0] + [b[0] for b in lt]), max([u1] + [b[2] for b in lt])))   # ปัด 5 มม. (หน้าตัดทับหลังมีเศษจากเส้นฉาบ)
        uc = (u0 + u1) / 2
        g = next((g for g in gs if min(abs(uc - g), abs(u0 - g), abs(u1 - g)) <= ON_GRID and abs(uc - g) <= ON_GRID + (u1 - u0) / 2), None)
        if g is not None: pts.append((g, g, gz, gz)); continue
        L, R = _span_of(sp, u0 - 0.05, -1) or '', _span_of(sp, u1 + 0.05, 1) or ''
        if STALL in L and STALL in R: pts.append((uc, uc, fz, fz)); continue
        if w.get('kind') == 'other' and (STALL in L) != (STALL in R):
            u = u1 if STALL in L else u0; pts.append((u, u, fz, fz)); continue
        if x['top'] < fz + LOW and full:
            n = min(full, key=lambda y: abs(y['uc'] - uc)); u = u0 if n['uc'] > uc else u1
            pts.append((u, u, fz, fz)); continue
        pts.append((u0, u1, fz, fz))
    return pts


def chain(c):
    """มิติย่อยแถวบนกริด (แนวนอน 40.4 มม. ใต้ ±0.00): ช่วงระหว่างจุดวัดของผนังที่ถูกตัดที่อยู่ติดกัน · ใส่เมื่อมีจุดที่ไม่ใช่กริดอย่างน้อย 1 จุด
    ปลายบนกริดหัวจุดกลม (ต้นฉบับ A.4.03) · กริดที่ไม่มีผนังตัดไม่ใส่ (ต้นฉบับ A.4.01 · Earth 11 ธ.ค. 2569)"""
    from elev.grid import BOT_MM
    k = c.k; pts = chain_points(c); gz = -BOT_MM * k
    if not any(abs(p[2] - gz) > 1e-9 for p in pts): return []
    out = []
    for a, b in zip(pts, pts[1:]):
        if b[0] - a[1] > 0.02: out.append([a[1], a[3], b[0], b[2], -SUBROW_MM * k, 'h', 'dot'])
    return out


def draw(c, sheet_no):
    from elev import dims as e_dims
    return e_dims.draw(c, sheet_no, auto_fn=auto, key='sect_dims')


EXT_FLOOR_MM = 14.0


def _ext_floor(c):
    """ระยะผิวพื้นริมสุดด้านซ้าย (ทางเดินรอบอาคาร ทางลาด) เหนือดิน ±0.00 ที่ขอบพื้น วางนอกขอบ 14 มม. (ต้นฉบับ A.4.01 0.25 · A.4.03/04 0.05)
    ด้านขวาไม่ใส่ — ต้นฉบับ ท12 ทุกแผ่นมีแต่ซ้าย (ขวามีคอลัมน์ระดับ ±0.00/+0.20 แล้ว · ป้ายทางเดินขวาชน · 5d แก้6)"""
    from sect.rooms import spans
    sp = sorted(spans(c), key=lambda s: s[0])
    if not sp: return []
    k = c.k; out = []
    for s, sg in ((sp[0], -1),):
        u = s[0] if sg < 0 else s[1]; z = s[-1]
        if z > 0.01: out.append([u, 0.0, u, z, u + sg * EXT_FLOOR_MM * k, 'v'])
    return out

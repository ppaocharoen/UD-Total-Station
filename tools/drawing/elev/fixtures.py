"""ของที่มองเห็นบนรูปด้าน (ก้อน 4b-3 · ต้นฉบับ ท12 A.3.01–04 · Earth 10 ธ.ค. 2569)

- ป้ายสัญลักษณ์ (finishes place panel สเปก "ป้ายสัญลักษณ์"): บล็อก UD-EL-SIGN-M/F/ACC (ud_symbols · ต้นฉบับ S Man / S Women / ป้ายคนพิการ)
  เลือกจากป้ายชื่อแผ่น (label): "หญิง" → F · "พิการ" → ACC · "ชาย" → M · วางกลางแผ่น เลเยอร์ A-ELEV-SIGN
- สุขภัณฑ์ (mep.plumbing.fixtures): บล็อกรูปด้านจาก _claude_kb/drawing/ud_fixtures_t12 (มียี่ห้อ ไม่อยู่ใน repo)
  F = สุขภัณฑ์หันหาผู้มอง · S = มองด้านข้าง (บล็อกชี้ −u · หันอีกทาง xscale −1) · ก๊อกอ่าง (K1) ใช้ทิศของอ่างที่ใกล้สุด
  ไม่มีบล็อก (ไม่ได้ตั้ง UD_KB_DRAWING) → ข้ามสุขภัณฑ์ (info.elev_fx.kb = False)
- ประตู (opening_types look): บานเลื่อนรางแขวน (slide_hung) — บาน + วงกบใน 0.07 + ตัวแบ่งช่อง 0.07 + มือจับ 0.03×0.40 + รางแขวน 0.10
  (ยาวเลยบานด้านเก็บบาน = ด้านที่มีผนังยาวกว่า) + ขีดกระจกฝ้า สี 8 ในช่องกระจก · บานเปิด (swing): บาน + มือจับ
การบัง: วางเมื่อพื้นที่ของชิ้นมองเห็น ≥ 60% (ผิวที่ใกล้กว่าบัง) · ประตูตัดเส้นตามส่วนที่มองเห็นของช่อง
"""
import math, os
from shapely.geometry import LineString, box as sbox
from shapely.ops import unary_union
from . import hidden

VIS_MIN = 0.6
FX_BLOCKS = {'LAV2': {'F': 'UD-FXE-LAV-CT-F'}, 'K1': {'F': 'UD-FXE-K1-F', 'S': 'UD-FXE-K1-S'}, 'K2': {'F': 'UD-FXE-K2-F'}}
SIGN = (('หญิง', 'UD-EL-SIGN-F'), ('พิการ', 'UD-EL-SIGN-ACC'), ('ชาย', 'UD-EL-SIGN-M'))
DOOR = dict(frame=0.07, rail=0.07, handle=(0.03, 0.40, 0.812), track=0.10, over=0.05)


def _cover(c, d, skip=()):
    fs = [f.poly for f in c.faces if f.d < d - 1e-3 and f.screen != 'hole' and f.cls not in skip]
    return unary_union(fs) if fs else None


def _frac(c, d, bb, skip=()):
    b = sbox(*bb); cv = _cover(c, d, skip)
    if cv is None or cv.is_empty: return 1.0
    return 1 - b.intersection(cv).area / max(b.area, 1e-9)


def _ins(c, name, at, layer, xs=1.0):
    return c.msp.add_blockref(name, at, dxfattribs={'layer': layer, 'xscale': xs})


def signs(c, sym):
    from .solids import panel_rect
    n = 0
    for f in c.m.get('finishes', []):
        if 'ป้ายสัญลักษณ์' not in (f.get('spec') or ''): continue
        for pc in f.get('place') or []:
            if pc.get('shape') != 'panel': continue
            r = panel_rect(c.V, pc)
            if r is None: continue
            name = next((b for k, b in SIGN if k in (pc.get('label') or '')), None) or next((b for k, b in SIGN if k in f['spec']), None)
            if not name or name not in sym: continue
            if _frac(c, r[4], r[:4]) < VIS_MIN: continue
            _ins(c, name, ((r[0] + r[2]) / 2, (r[1] + r[3]) / 2), 'A-ELEV-SIGN'); n += 1
    return n


def fixtures(c, lib):
    V = c.V; n = 0
    fx = (c.m.get('mep') or {}).get('plumbing', {}).get('fixtures') or []
    lavs = [f for f in fx if f.get('type', '').startswith('LAV') and 'rot' in f]
    for f in fx:
        tb = FX_BLOCKS.get(f.get('type'))
        if not tb: continue
        x, y, z = f['xyz']
        rot = f.get('rot')
        if rot is None:                                        # ก๊อกอ่าง: ทิศของอ่างที่ใกล้สุด
            near = min(lavs, key=lambda l: math.hypot(l['xyz'][0] - x, l['xyz'][1] - y), default=None)
            if near is None or math.hypot(near['xyz'][0] - x, near['xyz'][1] - y) > 0.4: continue
            rot = near['rot']
        nx, ny = math.cos(math.radians(rot)), math.sin(math.radians(rot))
        face = -(nx * V.lx + ny * V.ly)                         # 1 = หันหาผู้มอง
        if face > 0.7: kind, xs = 'F', 1.0
        elif abs(face) < 0.3: kind, xs = 'S', (-1.0 if V.u(nx, ny) > 0 else 1.0)
        else: continue
        name = tb.get(kind)
        if not name or name not in lib: continue
        bb = lib[name].get('bb') or [-0.2, -0.1, 0.2, 0.2]
        u = V.u(x, y)
        ub = sorted((u + bb[0] * xs, u + bb[2] * xs))
        if _frac(c, V.d(x, y), (ub[0], z + bb[1], ub[1], z + bb[3]), skip=('counter',)) < VIS_MIN: continue   # อ่างวางบนเคาน์เตอร์ (ฝังขอบล่าง)
        _ins(c, name, (u, z), 'A-ELEV-FIXT', xs); n += 1
    return n


def _lines(c, pts, vis, color=256, close=False):
    g = LineString(pts + ([pts[0]] if close else [])).intersection(vis.buffer(1e-4)); n = 0
    for seg in hidden.segments(g):
        c.msp.add_lwpolyline(seg, dxfattribs={'layer': 'A-ELEV-DOOR', 'color': color}); n += 1
    return n


def doors(c):
    m, V = c.m, c.V; ot = m.get('opening_types') or {}; n = 0
    W = {w['id']: w for w in m.get('walls', [])}
    for f in c.faces:
        if f.cls != 'infill_door' or f.vis is None or f.vis.is_empty: continue
        o = next((x for x in m.get('openings', []) if x['id'] == f.src), None)
        ty = ot.get(o['type']) if o else None; look = (ty or {}).get('look') or {}
        if not ty: continue
        u0, z0, u1, z1 = f.poly.bounds; H = z0 + (look.get('panel') or look.get('leaf') or [0, ty['h']])[1]
        vis = f.vis.buffer(1e-4)
        if look.get('style') == 'slide_hung':
            w = W.get(o['wall']); p = w['path']; L = sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(p, p[1:]))
            s_lo, s_hi = o['at'] - ty['w'] / 2, L - (o['at'] + ty['w'] / 2)     # ผนังเหลือฝั่งต้น/ปลายแนว
            u_start = V.u(*p[0][:2]); left_is_start = abs(u_start - u0) < abs(u_start - u1)
            stack_left = (s_lo >= s_hi) == left_is_start
            reach = max(s_lo, s_hi); fr, rl = DOOR['frame'], DOOR['rail']
            tr0, tr1 = (u0 - min(reach, u1 - u0 - 0.1), u1 + DOOR['over']) if stack_left else (u0 - DOOR['over'], u1 + min(reach, u1 - u0 - 0.1))
            trk = sbox(tr0, H, tr1, H + DOOR['track'])
            cv = _cover(c, f.d - w.get('t', 0.1) / 2 - 0.02)                          # รางแขวนเลยช่องไปหน้าผนัง: มองเห็นเว้นแต่ถูกของที่ใกล้กว่าบัง
            vis = unary_union([vis, trk if cv is None else trk.difference(cv)])
            n += _lines(c, [(tr0, H), (tr1, H), (tr1, H + DOOR['track']), (tr0, H + DOOR['track'])], vis, close=True)
            n += _lines(c, [(u0, z0), (u1, z0), (u1, H), (u0, H)], vis, close=True)
            iu0, iu1, iz0, iz1 = u0 + fr, u1 - fr, z0 + fr, H - fr
            n += _lines(c, [(iu0, iz0), (iu1, iz0), (iu1, iz1), (iu0, iz1)], vis, close=True)
            k = max(1, len(look.get('panes') or [1, 1, 1, 1])); ph = (iz1 - iz0 - (k - 1) * rl) / k
            for i in range(1, k):
                zb = iz0 + i * ph + (i - 1) * rl
                n += _lines(c, [(iu0, zb), (iu1, zb), (iu1, zb + rl), (iu0, zb + rl)], vis, close=True)
            glass = k - 1 if 'ทึบ' in (ty.get('desc') or '') else k
            for i in range(glass):                              # ขีดกระจกฝ้า (ต้นฉบับ: เส้นยาว 1 + สั้น 2 · สี 8)
                cu = (iu0 + iu1) / 2; cz = iz0 + i * (ph + rl) + ph / 2
                for (a, b) in (((-0.101, -0.117), (0.102, 0.116)), ((-0.065, -0.020), (0.002, 0.053)), ((-0.005, -0.076), (0.057, -0.007))):
                    n += _lines(c, [(cu + a[0], cz + a[1]), (cu + b[0], cz + b[1])], vis, color=8)
            hw, hh, hz = DOOR['handle']                         # มือจับที่ขอบนำ (ฝั่งตรงข้ามที่เก็บบาน)
            hu0 = u1 - fr + (fr - hw) / 2 if stack_left else u0 + (fr - hw) / 2
            n += _lines(c, [(hu0, z0 + hz), (hu0 + hw, z0 + hz), (hu0 + hw, z0 + hz + hh), (hu0, z0 + hz + hh)], vis, close=True)
        elif look.get('style') == 'swing':
            lw = (look.get('leaf') or [u1 - u0 - 0.1, ty['h'] - 0.1]); fr = look.get('frame', 0.05)
            n += _lines(c, [(u0 + fr, z0), (u1 - fr, z0), (u1 - fr, z0 + lw[1]), (u0 + fr, z0 + lw[1])], vis, close=True)
    return n


def draw(c):
    from common.core import sym_lib, load_lib
    sym = sym_lib(c.doc)
    kb = os.environ.get('UD_KB_DRAWING')
    lib = load_lib(c.doc, 'ud_fixtures_t12', kb) if kb and os.path.exists(os.path.join(kb, 'ud_fixtures_t12.dxf')) else {}
    c.info['elev_fx'] = dict(sign=signs(c, sym), fixture=fixtures(c, lib), door=doors(c), kb=bool(lib))

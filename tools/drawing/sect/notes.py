"""ป้ายชี้สเปกโครงหลังคา + ป้ายฝ้าวงรีบนรูปตัด (role leader / ceiling_tag · ก้อน 5c-1 · ต้นฉบับ ท12 A.4.01–06 · Earth 11 ธ.ค. 2569)

ป้ายชี้ (ใช้เรขาคณิต/การวาดของ elev/notes: หัวลูกศรที่เป้า → เส้นเฉียง 15° → เส้นนอน → ข้อความ Cordia 2 มม. สี 2)
- แถวเหนือหลังคา: ยอดรูป + 2.6 / 9.88 / 17.16 / 24.44 / 31.72 มม. (ต้นฉบับ A.4.01: ห่างกันแถวละ 7.28 มม. แถวล่างสุดชิดยอดหลังคา) + สำรอง 39.0 / 46.28
- เป้า: ชิ้นที่ถูกตัดใช้หน้าตัด (ไม่ใช่ชิ้นเดียวกันที่อยู่ไกลข้างหลัง) · ป้ายฝ้าวางก่อน (ป้ายชี้หลบ)
- ของที่ชี้ (อัตโนมัติ เมื่อมองเห็นหรือถูกตัดในรูปนี้ · ชนิดละ 1 ป้าย):
  แผ่นหลังคา (roof.marks.spec_text — บรรทัดเดียว) · ครอบ/เชิงชาย (finishes strip ครอบ|เชิงชาย — เชิงชายแยกป้ายตามชายคาแต่ละด้าน)
  ชิ้นเหล็กเดี่ยวตามชนิด + หน้าตัด: จันทัน แป (+ @ระยะห่างจาก roofs[].rafter/purlin.spacing) อะเส ดั้ง/เสาเหล็ก
  จันทัน/แปที่มองไม่เห็น (แผ่นหลังคาบัง) ยังเขียนป้าย ชี้ที่แนวหลังคา (ต้นฉบับ A.4.03–05 มีป้ายแปทุกรูป)
  โครงถัก (truss_chord / truss_web) = "โครงTRUSS รับจันทัน (ดูแบบขยายวิศวกรรม)" ไม่บอกหน้าตัด (Earth 11 ธ.ค. 2569)
- ตำแหน่งอัตโนมัติ: ลองเป้าจากกลางเขตออกไป · แถวล่างก่อน · ข้อความขวาก่อน · ไม่ทับข้อความ/ป้ายอื่น ไม่ตัดเส้นชี้อื่น
แก้ต่อโครงการ: drawing.sect_notes = {แผ่น: {คีย์: {to: [[u, z], …], row: เลขแถว (0 = ล่างสุด) หรือ z, side: ±1, end: u ปลายเส้นนอน} | null}}
  คีย์ = id ของ finishes (ครอบ RF-CAP · เชิงชาย RF-FA#L / RF-FA#R = ชายคาด้านซ้าย/ขวาของรูป) · "roof:<id>" · "m:<ชนิด>:<หน้าตัด>" · "truss"
ป้ายฝ้า (UD-CL-TAG วงรี สี 11 · รหัสฝ้าในวง): ใต้แถบฝ้าที่ถูกตัด ช่วงละ 1 ป้าย — ช่วง = ระหว่างหน้าตัดชิ้นที่ฝ้าชน (อะเส เสา ผนัง)
  + ชายคาแต่ละด้าน · กลางช่วง ห่างใต้ฝ้า 0.6 มม. · แก้ต่อโครงการ drawing.sect_ceil_tags = {แผ่น: {at: [u, …] (แทนทั้งหมด) | remove: [u, …], add: [[u, รหัส], …]}}
  (remove จับป้ายที่กลางห่าง ≤ 0.30 ม.)
"""
import re, math
from shapely.geometry import box as sbox, LineString, Point
from shapely.ops import unary_union
from elev.notes import geom, render, _obstacles, _cands, _vis_of, SLOPE

ROWS_MM = (2.6, 9.88, 17.16, 24.44, 31.72, 39.0, 46.28)   # 2 แถวบนสุด = สำรองเมื่อ 5 แถวไม่พอ
TOP_RESERVE_MM = 52.0                # กรอบรูปเหนือยอดหลังคา (elev/frame TOP_MM 30 → รูปตัดต้องมีที่ 5 แถว)
NAME = {'rafter': 'จันทัน', 'purlin': 'แป', 'steel_beam': 'อะเส'}
TRUSS = ('truss_chord', 'truss_web')
TRUSS_TXT = 'โครงTRUSS รับจันทัน (ดูแบบขยายวิศวกรรม)'


def sec_text(s):
    """หน้าตัดเหล็กในโมเดล → ข้อความแบบ (C100x50x20x2.3 → C -100x50x20x2.3 มม. · BOX50x25x2.0 → กล่อง 50x25x2.00 มม.)"""
    mm = re.match(r'^(2C|C|BOX)(\d+(?:x\d+)*)x([\d.]+)$', s or '')
    if not mm: return (s or '') + ' มม.'
    kind, dims, t = mm.groups()
    if kind == 'BOX': return f'กล่อง {dims}x{float(t):.2f} มม.'
    return f'{kind} -{dims}x{t} มม.'


def member_text(m, x):
    ty = x.get('type'); s = x.get('section') or ''
    if ty == 'steel_column': nm = 'ดั้ง' if 'ดั้ง' in (x.get('note') or '') else 'เสา'
    else: nm = NAME.get(ty, '')
    st = sec_text(s)
    t = f'{nm}เหล็ก{"" if st.startswith("กล่อง") else " "}{st}'
    sp = None
    for r in m.get('roofs', []):
        if ty in ('rafter', 'purlin') and (r.get(ty) or {}).get('section') == s: sp = r[ty].get('spacing')
    return t + (f' @{sp:.2f} ม.' if sp else '')


def _reg(c, ids, cls=None):
    """เขตที่มองเห็นของชิ้น · มีหน้าตัด → ใช้หน้าตัดเท่านั้น (ชี้ชิ้นที่ระนาบผ่าน)"""
    fs = [f for f in c.faces if f.src in ids and (cls is None or f.cls in cls) and f.vis is not None and not f.vis.is_empty]
    cut = [f.vis for f in fs if f.cut]
    gs = cut or [f.vis for f in fs]
    return unary_union(gs) if gs else None


def collect(c, sheet_no=None):
    """→ [dict(key, lines, kind, reg, order)] ของที่ชี้บนรูปตัดนี้"""
    from roof.marks import spec_text
    m = c.m; out = []
    for r in m.get('roofs', []):                                   # แผ่นหลังคา
        reg = _reg(c, {r['id']}, ('roof',))
        if reg is not None and reg.area > 1e-4: out.append(dict(key='roof:' + r['id'], lines=[spec_text(m, r)], kind='leader', reg=reg, order=0))
    grp = {}
    for x in m.get('members', []):                                # ชิ้นเหล็กเดี่ยว ชนิด + หน้าตัด
        if x.get('type') in ('rafter', 'purlin', 'steel_beam', 'steel_column'): grp.setdefault((x['type'], x.get('section')), []).append(x)
    roof_reg = out[0]['reg'] if out else None
    for (ty, s), xs in grp.items():
        reg = _reg(c, {x['id'] for x in xs})
        if (reg is None or reg.area <= 1e-5) and ty in ('rafter', 'purlin'): reg = roof_reg   # ถูกแผ่นหลังคาบัง (แปในรูปตัดตามลาด) → ชี้แนวหลังคา (ต้นฉบับ A.4.03–05)
        if reg is not None and reg.area > 1e-5:
            out.append(dict(key=f'm:{ty}:{s}', lines=[member_text(m, xs[0])], kind='leader', reg=reg, order=dict(rafter=1, purlin=2, steel_beam=3, steel_column=4)[ty]))
    tr = _reg(c, {x['id'] for x in m.get('members', []) if x.get('type') in TRUSS})
    if tr is not None and tr.area > 1e-5: out.append(dict(key='truss', lines=[TRUSS_TXT], kind='leader', reg=tr, order=5))
    for f in m.get('finishes', []):                                # ครอบ / เชิงชาย
        if f.get('kind') != 'other' or not any(p.get('shape') == 'strip' for p in f.get('place') or []): continue
        if not re.search(r'ครอบ|เชิงชาย', f.get('spec') or ''): continue
        reg = _vis_of(c, f['id'])
        if reg is None or reg.area < 1e-5: continue
        if 'เชิงชาย' in f['spec']:                                 # ชายคาแต่ละด้านของรูป (ต่ำ/สูง) แยกป้าย
            ps = [p for p in getattr(reg, 'geoms', [reg]) if p.geom_type == 'Polygon']
            if not ps: continue
            u0, _, u1, _ = reg.bounds; mid = (u0 + u1) / 2
            for tag, sub in (('L', [p for p in ps if p.centroid.x < mid]), ('R', [p for p in ps if p.centroid.x >= mid])):
                if not sub: continue
                out.append(dict(key=f"{f['id']}#{tag}", lines=[f['spec']], kind='leader', reg=unary_union(sub), order=7))
        else: out.append(dict(key=f['id'], lines=[f['spec']], kind='leader', reg=reg, order=6))
    if sheet_no is not None:
        out += callouts(c, sheet_no) + gutter_refs(c)
    return sorted(out, key=lambda n: n['order'])


def callouts(c, sheet_no):
    """ป้ายอ้างแบบขยาย (drawing.callouts) บนรูปตัด — ทุกแผ่นที่เห็นเป้า (ต้นฉบับ T.1 อยู่ทั้ง A.4.02 และ A.4.05)
    เขียนในรูปตัดเฉพาะ callout ที่มี sect_sheet (เลขแผ่นแบบขยายที่อ้างจากรูปตัด · ต้นฉบับ ท12 รูปตัดอ้าง A.6.04 ซ้ำรหัส → ใช้ A.6.05 แผ่นเดียวกับรูปด้าน · Earth 22 ธ.ค. 2569)
    หรือ sect (รายการแผ่นรูปตัด) — ต้นฉบับไม่อ้างป้ายห้องน้ำ D.1–D.3 / ทางลาด R.1 ในรูปตัด"""
    from elev.notes import _target
    out = []
    for co in ((c.m.get('drawing') or {}).get('callouts') or []):
        if not co.get('sect_sheet') and co.get('sect') is None: continue
        if co.get('sect') is not None and sheet_no not in co['sect']: continue
        reg = _target(c, co.get('target') or {})
        if reg is None or reg.area < 1e-4: continue
        out.append(dict(key=co['id'], lines=co.get('text', '').split('\n'), kind='callout',
                        co=(co['id'], co.get('sect_sheet') or co.get('sheet', '')), reg=reg, order=8))
    return out


def gutter_refs(c):
    """"ดูแบบขยายรางตื้น" (ต้นฉบับ A.4.01/A.4.02): รางพื้น (slabs use ขึ้นต้น "ราง") ที่ระนาบตัดผ่าน
    เป้า = กลางความกว้างราง สูงจากก้นราง (หลังพื้นโครงสร้าง + ผิว) 3/4 ความลึก · ข้อความ "ดูแบบขยาย" + คำแรกของสเปกรางใน finishes"""
    m = c.m; out = []
    fin = next((f for f in m.get('finishes', []) if (f.get('spec') or '').startswith('ราง')), None)
    word = (fin['spec'].split()[0] if fin else 'ราง')
    mm = re.search(r'ลึก\s*([\d.]+)', fin['spec']) if fin else None
    depth = float(mm.group(1)) if mm else 0.06
    for sl in m.get('slabs', []):
        if not (sl.get('use') or '').startswith('ราง'): continue
        fs = [f for f in c.faces if f.src == sl['id'] and f.cut and f.vis is not None and not f.vis.is_empty]
        if not fs: continue
        reg = unary_union([f.vis for f in fs])
        u = (reg.bounds[0] + reg.bounds[2]) / 2
        z = sl.get('top', 0) + sl.get('finish_t', 0) + 0.75 * depth
        out.append(dict(key='gutter:' + sl['id'], lines=['ดูแบบขยาย' + word], kind='ref', reg=reg, tip=(u, z), order=9))
    return out


REF_DROP_MM, REF_HLEN_MM = 16.82, 5.94      # ต้นฉบับ A.4.01: เส้นเฉียงลง 16.82 มม. → เส้นนอน 5.94 มม. → ข้อความห่าง 1.4 มม. กึ่งกลางที่เส้น


def ref_geom(c, n, to, row, side, end=None):
    """ป้ายชี้แบบข้อความต่อปลายเส้นนอน (ไม่มีเส้นใต้ข้อความ)"""
    from common.core import text_w
    from elev.notes import H_MM, WF, GAP_LEAD_MM
    k = c.k; h = H_MM * k; (u, z) = to[0]
    d = (u + side * SLOPE * abs(row - z), row)
    xh = end if end is not None else d[0] + side * REF_HLEN_MM * k
    tw = text_w(n['lines'][0], h * WF)
    tx = xh + GAP_LEAD_MM * k if side > 0 else xh - GAP_LEAD_MM * k - tw
    lo, hi = min(d[0], xh, tx), max(d[0], xh, tx + tw)
    box = sbox(lo - 0.5 * k, row - h, hi + 0.5 * k, row + h)
    return dict(polys=[[(u, z), d, (xh, row)]], block=None, text=[(n['lines'][0], tx, row)], side=side, row=row, end=xh,
                box=box, lead=LineString([(u, z), d, (xh, row)]))


def left_extent(c, sheet_no):
    """ซ้ายสุดของข้อความป้ายชี้ที่กำหนดตำแหน่งต่อโครงการ (ข้อความทางซ้าย) — ให้ elev/frame.layout เลื่อนรูปให้ข้อความอยู่ในกรอบ"""
    from common.core import text_w
    from elev.notes import H_MM, WF, GAP_LEAD_MM
    k = c.k; cfg = (((c.m.get('drawing') or {}).get('sect_notes') or {}).get(sheet_no)) or {}; xs = []
    for n in collect(c):
        ov = cfg.get(n['key'])
        if ov and ov.get('side', 1) < 0 and ov.get('end') is not None:
            xs.append(ov['end'] - GAP_LEAD_MM * k - max(text_w(l, H_MM * k * WF) for l in n['lines']))
    return min(xs) if xs else None


def draw(c, sheet_no):
    k = c.k; vtop = c.bbox[3]
    rows = [vtop + r * k for r in ROWS_MM]
    cfg = (((c.m.get('drawing') or {}).get('sect_notes') or {}).get(sheet_no)) or {}
    frame = sbox(c.lay['xl'] + 3 * k, min(c.bbox[1], -40 * k), c.level_x - 4 * k, c.lay['ft'] - 3 * k)
    c.info['ceil_tags'] = ceil_tags(c, sheet_no)
    obst = _obstacles(c); placed = []; leads = []; info = []
    items = collect(c, sheet_no)
    u0, _, u1, _ = c.bbox; split = u0 + 0.3 * (u1 - u0)
    for n in items:                                                # เป้าแรก = กลางเขต · ข้อความไปทางนอกของรูป (ซ้าย 30% → ซ้าย)
        cs = _cands(n['reg'])
        parts = [p for p in getattr(n['reg'], 'geoms', [n['reg']]) if p.geom_type == 'Polygon']
        if len(parts) > 1:                                         # หลายชิ้น (แปที่ถูกตัดเรียงตามลาด) → กลางชิ้นย่อยด้วย ใกล้กลางเขตก่อน
            mc = (n['reg'].bounds[0] + n['reg'].bounds[2]) / 2
            cs = [(p.centroid.x, p.centroid.y) for p in sorted(parts, key=lambda p: abs(p.centroid.x - mc))] + cs
        cs = cs or [(n['reg'].centroid.x, n['reg'].centroid.y)]
        n['cands'] = cs; n['side'] = -1 if cs[0][0] < split else 1
    # วางทีละฝั่ง: ฝั่งขวา เป้าขวาสุดก่อน (แถวล่าง) → ไล่ไปซ้ายขึ้นแถวสูง · ฝั่งซ้ายกลับกัน — เส้นชี้ไม่ตัดกัน (ต้นฉบับ A.4.01–06)
    order = sorted([n for n in items if n['side'] > 0], key=lambda n: -n['cands'][0][0]) + sorted([n for n in items if n['side'] < 0], key=lambda n: n['cands'][0][0])
    for n in order:
        ov = cfg.get(n['key'], 0)
        if ov is None: continue
        g = None
        G = ref_geom if n['kind'] == 'ref' else geom
        if ov:
            row = rows[ov['row']] if isinstance(ov.get('row'), int) else ov['row']
            g = G(c, n, [tuple(p) for p in ov['to']], row, ov.get('side', 1), ov.get('end'))
        elif n['kind'] in ('ref', 'callout'):                     # 5c-5 ใต้พื้นดิน (ต้นฉบับ A.4.01 รางตื้น · A.4.05 T.1) แล้วเหนือหลังคา
            ok = lambda gg: gg['box'].within(frame) and not gg['box'].intersects(obst) and not any(gg['box'].intersects(p) for p in placed) \
                and not any(gg['lead'].intersects(l) for l in leads) and not any(gg['box'].intersects(l) for l in leads)
            cs = [n['tip']] if n['kind'] == 'ref' else n['cands']
            for (u, z) in cs:
                drops = [z - (REF_DROP_MM + i * 7.28) * k for i in range(4)] if n['kind'] == 'ref' else [-r * k for r in (16.3, 9.94, 26.76)] + rows
                for row in drops:
                    for side in (1, -1):
                        gg = G(c, n, [(u, z)], row, side)
                        if ok(gg): g = gg; break
                    if g: break
                if g: break
        else:
            for side in (n['side'], -n['side']):
                for (u, z) in n['cands']:
                    for row in rows:
                        gg = geom(c, n, [(u, z)], row, side)
                        if gg['box'].within(frame) and not gg['box'].intersects(obst) and not any(gg['box'].intersects(p) for p in placed) \
                                and not any(gg['lead'].intersects(l) for l in leads) and not any(gg['box'].intersects(l) for l in leads) \
                                and not any(gg['lead'].intersects(p) for p in placed):
                            g = gg; break
                    if g: break
                if g: break
        if g is None: info.append(f"{n['key']}:ไม่มีที่"); continue
        render(c, g, n); placed.append(g['box']); leads.append(g['lead']); info.append(n['key'])
    info += moulding_notes(c, sheet_no, cfg, placed, leads)
    c.info['sect_notes'] = info
    return info


# ---------- ป้ายชี้บัวซุ้มโค้ง (5d แก้6 · ต้นฉบับ A.4.05 · Earth 12 ธ.ค. 2569: รูปทรงตามโมเดล + เพิ่มป้ายชี้) ----------
MD_DX_MM, MD_DY_MM, MD_TIP = 5.4, 16.4, 0.4      # ต้นฉบับ A.4.05: เป้าที่ขาด้านนอกอาคาร สูง 0.4 ของขา → เส้นเฉียงขึ้นออกนอก 5.4/16.4 มม. → เส้นนอนออกไปใต้ข้อความ (ข้อความพ้นตัวเลขมิติ)


def _md_lines(spec):
    """สเปกบัว → 2 บรรทัดแบบต้นฉบับ A.4.05 ("บัวปูนปั้น 5x10 ซม." / "โค้งเหนือประตู") — วลีต่อท้ายหลังช่องว่าง (ขาลงถึงพื้น) ไม่เขียน เพราะเห็นในรูป"""
    i = spec.find('ซม.')
    if not 0 < i < len(spec) - 3: return [spec]
    return [spec[:i + 3].strip(), spec[i + 3:].split()[0]]


def md_geom(c, n, tip, side, dy_mm=MD_DY_MM, ext_mm=0.0):
    """เส้นชี้ขาบัว: หัวลูกศรที่ขาด้านนอก → เส้นเฉียงขึ้นออกนอกอาคาร → เส้นนอนใต้บรรทัดแรก (ข้อความบนเส้น บรรทัดสองใต้เส้น)"""
    from common.core import text_w
    from elev.notes import H_MM, WF, LEAD_MM, TXT_DY_MM
    k = c.k; h = H_MM * k; u, z = tip
    knee = (u + side * MD_DX_MM * k, z + dy_mm * k); row = knee[1]
    tw = max(text_w(l, h * WF) for l in n['lines'])
    x0 = knee[0] + side * ext_mm * k + (0 if side > 0 else -tw)    # ext = ระยะจุดหัก → ข้อความ (พ้นตัวเลขมิติ · เส้นนอนลากใต้ข้อความจนสุด)
    far = (x0 + tw if side > 0 else x0, row)
    ty = [row + TXT_DY_MM * k - i * LEAD_MM * k for i in range(len(n['lines']))]
    lo, hi = min(u, x0, knee[0]), max(u, x0 + tw, knee[0])
    return dict(polys=[[(u, z), knee, far]], block=None, text=[(l, x0, y) for l, y in zip(n['lines'], ty)], side=side, row=row, end=far[0],
                box=sbox(lo - 0.5 * k, min(ty) - h, hi + 0.5 * k, row + TXT_DY_MM * k + h), lead=LineString([(u, z), knee, far]))


def moulding_notes(c, sheet_no, cfg, placed, leads):
    """บัวซุ้มโค้ง (finishes place arch_moulding) ที่มองเห็นตรงหน้า: ซุ้มละ 1 ป้าย ชี้ขาด้านนอกอาคาร ข้อความนอกอาคาร
    แก้ต่อโครงการ drawing.sect_notes[แผ่น]['md:<id>#<n>'] = null (ไม่เขียน) · n = ลำดับซุ้มจากซ้าย"""
    m = c.m; info = []
    frame = sbox(c.lay['xl'] + 3 * c.k, min(c.bbox[1], -40 * c.k), c.level_x - 4 * c.k, c.lay['ft'] - 3 * c.k)
    obst = _obstacles(c)
    u_mid = (c.bbox[0] + c.bbox[2]) / 2
    for f in m.get('finishes', []):
        if not any(p.get('shape') == 'arch_moulding' for p in f.get('place') or []): continue
        vs = [g.vis for g in c.faces if g.cls == 'moulding' and g.src == f['id'] and g.vis is not None and not g.vis.is_empty]
        if not vs: continue
        reg = unary_union(vs)
        parts = sorted([p for p in getattr(reg, 'geoms', [reg]) if p.geom_type == 'Polygon' and p.area > 1e-4], key=lambda p: p.bounds[0])
        arches = []                                               # รวมชิ้นที่ช่วง u ซ้อนกัน = ซุ้มเดียว
        for p in parts:
            if arches and p.bounds[0] < arches[-1].bounds[2] + 0.02: arches[-1] = unary_union([arches[-1], p])
            else: arches.append(p)
        for i, a in enumerate(arches):
            u0, z0, u1, z1 = a.bounds
            if u1 - u0 < 0.5 or z1 - z0 < 1.0: continue           # มองข้าง/ถูกบังเกือบหมด → ไม่ชี้
            key = f"md:{f['id']}#{i}"
            if cfg.get(key, 0) is None: continue
            side = -1 if (u0 + u1) / 2 < u_mid else 1
            zt = z0 + MD_TIP * (z1 - z0 - (u1 - u0) / 2)
            ue = u0 if side < 0 else u1
            col = a.intersection(LineString([(ue - side * 0.2, zt), (ue + side * 0.01, zt)]))
            tip = ((col.bounds[0] if side < 0 else col.bounds[2]) if not col.is_empty else ue, zt)
            n = dict(key=key, lines=_md_lines(f.get('spec') or ''))
            g = None
            for dy, ext in [(d, e) for e in (1.0, 3.0, 5.0, 7.0, 9.0) for d in (MD_DY_MM, MD_DY_MM + 4.2, MD_DY_MM - 4.2, MD_DY_MM + 8.4)]:
                gg = md_geom(c, n, tip, side, dy, ext)
                if gg['box'].within(frame) and not gg['box'].intersects(obst) and not any(gg['box'].intersects(p) for p in placed) \
                        and not any(gg['lead'].intersects(l) for l in leads):
                    g = gg; break
            if g is None: info.append(f'{key}:ไม่มีที่'); continue
            render(c, g, n); placed.append(g['box']); leads.append(g['lead']); info.append(key)
    return info


# ---------- ป้ายฝ้า ----------
CT_W, CT_H = 0.662, 0.342           # บล็อก UD-CL-TAG (หน่วยบล็อก · สเกล 10k)
CT_GAP_MM = 0.6
SUPPORT_CLS = ('steel', 'wall', 'column', 'curb')     # จันทัน/แปที่ถูกตัด (roofframe) ไม่แบ่งช่วง (ต้นฉบับ A.4.03–04: ฝ้าในอาคารไม่มีป้ายระหว่างจันทัน)


def _ceil_spans(c):
    """→ [(u0, u1, z_ใต้ฝ้า(u), รหัส)] ช่วงฝ้าที่ถูกตัด แบ่งที่ชิ้นที่ฝ้าชน/ทับ (หน้าตัดหรือผิวที่มองเห็นใต้แถบฝ้า)"""
    m = c.m; out = []
    code = {f['id']: (f['id'].split('-')[0] if f['id'].startswith('CL') else f['id']) for f in m.get('finishes', []) if f.get('kind') == 'ceiling'}
    bands = [f for f in c.faces if f.cls == 'ceiling' and f.cut]
    for f in bands:
        pg = f.poly; u0, z0, u1, z1 = pg.bounds
        if u1 - u0 < 0.3: continue
        # ชิ้นที่ชนฝ้า: ผิวโครงสร้างที่แตะแถบฝ้า (ห่าง ≤ 3 ซม.) → ตัดช่วง
        cuts = []
        near = pg.buffer(0.03)
        for g in c.faces:
            if g.cls not in SUPPORT_CLS or g is f: continue
            if g.vis is None or g.vis.is_empty or not g.vis.intersects(near): continue
            a, _, b, _ = g.vis.intersection(near).bounds
            if b - a < (u1 - u0) * 0.5: cuts.append((a, b))
        segs = [(u0, u1)]
        for a, b in sorted(cuts):
            nxt = []
            for s0, s1 in segs:
                if b <= s0 or a >= s1: nxt.append((s0, s1)); continue
                if a - s0 > 0.25: nxt.append((s0, a))
                if s1 - b > 0.25: nxt.append((b, s1))
            segs = nxt
        src = f.src.split(':')[0]
        def zb(u, pg=pg):
            col = pg.intersection(LineString([(u, -1e3), (u, 1e3)]))
            return col.bounds[1] if not col.is_empty else pg.bounds[1]
        for s0, s1 in segs: out.append((s0, s1, zb, code.get(src, 'CL1')))
    return out


def ceil_tags(c, sheet_no):
    from common.core import add_attr
    k = c.k; s = c.scale / 100; ov = (((c.m.get('drawing') or {}).get('sect_ceil_tags') or {}).get(sheet_no)) or {}
    tags = []
    for s0, s1, zb, cd in _ceil_spans(c):
        u = (s0 + s1) / 2
        if (s1 - s0) < CT_W * 10 * k + 0.1: continue
        tags.append((u, zb(u) - CT_GAP_MM * k - CT_H * 10 * k / 2, cd))
    if ov.get('at') is not None:                                   # รายการตำแหน่งต่อแผ่น (แทนอัตโนมัติทั้งหมด) — ท12 ตามต้นฉบับ
        tags = []
        for u in ov['at']:
            sp = next((x for x in _ceil_spans(c) if x[0] - 0.05 <= u <= x[1] + 0.05), None)
            if sp: tags.append((u, sp[2](u) - CT_GAP_MM * k - CT_H * 10 * k / 2, sp[3]))
    tags = [t for t in tags if not any(abs(t[0] - r) <= 0.30 for r in ov.get('remove') or [])]
    for u, cd in ov.get('add') or []:
        sp = next((x for x in _ceil_spans(c) if x[0] - 0.05 <= u <= x[1] + 0.05), None)
        if sp: tags.append((u, sp[2](u) - CT_GAP_MM * k - CT_H * 10 * k / 2, cd))
    for u, z, cd in tags:
        ins = c.msp.add_blockref('UD-CL-TAG', (u, z), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': s, 'yscale': s})
        add_attr(c.msp, ins, 'C', cd, (u, z), 0.18 * s, color=7)
    return len(tags)

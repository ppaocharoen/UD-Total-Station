"""ก้อน 1: ตารางรายการวัสดุ · ชื่อรูป · กรอบ A3 (role legend / title / frame)"""
import os, re, json, math
import ezdxf
from ezdxf.math import Vec2
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union
from .core import *


def legend_items(m):
    """ข้อความตารางรายการวัสดุ: drawing.legend (แก้ทับ) > spec ในโมเดล (Earth 5 ธ.ค. 2569)
    คืน {'floor': [(รหัส, ข้อความ)], 'wall': [(เลข, ข้อความ)], 'ceiling': [(รหัส, ข้อความ)]}"""
    ov = (m.get('drawing') or {}).get('legend') or {}
    fl = {}
    for spec, code in floor_codes(m).items(): fl.setdefault(code, spec)
    wl = {}
    for f in m.get('finishes', []):
        if f.get('kind') == 'wall' and f.get('tag'): wl.setdefault(str(f['tag']), f['spec'])
    pat = re.compile(r'^(.*?)\s*\((\d{1,2})\)')
    for f in m.get('finishes', []):            # เช่น ระแนงเหล็กกล่อง ... (7)
        r = pat.match(f.get('spec') or '')
        if r: wl.setdefault(r.group(2), r.group(1).strip())
    for w in m.get('walls', []):               # เช่น ผนังบล็อกช่องลม (3)
        r = pat.match(w.get('note') or '')
        if r: wl.setdefault(r.group(2), r.group(1).strip())
    for t in (m.get('opening_types') or {}).values():   # ช่องบล็อกแก้วใส (5) → ผนังบล็อกแก้วใส
        r = pat.match(t.get('desc') or '')
        if r: wl.setdefault(r.group(2), re.sub(r'^ช่อง', 'ผนัง', r.group(1).strip()))
    cl = {}
    for c in m.get('finishes', []):
        if c.get('kind') != 'ceiling': continue
        code = re.match(r'^([A-Z]+\d+)', c['id']); code = code.group(1) if code else c['id']
        if c['spec'] not in cl.values(): cl.setdefault(code, c['spec'])
    out = {}
    for key, d in (('floor', fl), ('wall', wl), ('ceiling', cl)):
        d = dict(d); d.update({str(k): v for k, v in (ov.get(key) or {}).items()})
        out[key] = sorted(d.items(), key=lambda kv: (re.sub(r'\d', '', kv[0]), int(re.sub(r'\D', '', kv[0]) or 0)))
    return out


def draw_legend(msp, T, k, m, x0, x1, ytop, only=None, gap=0.0, row0=6.6):
    """ตารางรายการวัสดุพื้น / ผนัง / ฝ้าเพดาน — ลอกจากต้นฉบับ ท12 (ก้อนตาราง 6 ธ.ค. 2569) · คืน y ล่างสุด
    กล่องปิดสี 1 ต่อส่วน (หัว 10.1 มม. · ตัวตาราง) ชิดขอบขวากรอบ กว้าง 77.5 มม. · หัวข้อสี 3 สูง 3 มม. · รายการสี 7 สูง 2 มม.
    แถวแรกห่างหัว 6.6 มม. · แถวละ 7.25 มม. · บรรทัดต่อ 4.9 มม. · ท้ายส่วน 6.5 มม. (รายการท้ายหลายบรรทัด 4.2 มม.)
    ข้อความเริ่ม พื้น/ฝ้า 12.6 · ผนัง 11.5 มม. จากขอบซ้าย · ตัดบรรทัดที่ 68 มม. (ตามที่ต้นฉบับตัด: ระแนง 7 ขึ้นบรรทัดใหม่ที่ "ทาสีน้ำมัน")
    สัญลักษณ์: พื้น = กรอบ 6.7 มม. สี 9 + รหัส · ผนัง = UD-WALL-TAG ×1.426 (เลขที่ 5.0 มม.) · ฝ้า = วงรี 7.4×3.8 มม. สี 11 + รหัส"""
    items = legend_items(m)
    if only is not None:                           # แบบขยาย (A.5.01): เฉพาะรหัสที่อยู่ในแผ่น · ส่วนห่างกัน gap · แถวแรก row0 มม.
        items = {key: [r for r in rows if r[0] in (only.get(key) or ())] for key, rows in items.items()}
    T0 = T
    def T(*a, **kw):                               # ข้อความตาราง width factor 0.9 (ต้นฉบับ ท12 · ข้อ 2 ผู้ตรวจแยก 8 ธ.ค. 2569)
        e = T0(*a, **kw); e.dxf.width = 0.9; return e
    hH, hI = 3.0 * k, 2.0 * k; tw = 63.5 * k          # ขอบข้อความ 11.5–12.6 มม. ถึงขอบขวา 77.5 เหลือ ~1.5 มม. (ความกว้าง shx จริง)
    box = lambda ya, yb_: msp.add_lwpolyline([(x0, yb_), (x1, yb_), (x1, ya), (x0, ya)], close=True, dxfattribs={'layer': 'A-ANNO-TABL', 'color': 1})
    y = ytop
    for key, head in (('floor', 'รายการวัสดุพื้น'), ('wall', 'รายการวัสดุผนัง'), ('ceiling', 'รายการวัสดุฝ้าเพดาน')):
        rows = items.get(key) or []
        if not rows: continue
        box(y, y - 10.1 * k); T(head, ((x0 + x1) / 2, y - 5.05 * k), h=hH, layer='A-ANNO-TABL').dxf.color = 3
        y -= 10.1 * k; top = y; cy = y - row0 * k; xt = x0 + (11.5 if key == 'wall' else 12.6) * k; last = 1
        for code, txt in rows:
            lines = [l2 for para in str(txt).split('\n') for l2 in wrap(para, hI * 0.9, tw)]   # wf 0.9
            if key == 'floor':
                sx = x0 + 6.4 * k; e = 3.35 * k
                msp.add_lwpolyline([(sx - e, cy - e), (sx + e, cy - e), (sx + e, cy + e), (sx - e, cy + e)], close=True, dxfattribs={'layer': 'A-ANNO-SYMB', 'color': 9})
                T(code, (sx, cy), h=hI, layer='A-ANNO-TABL').dxf.color = 7
            elif key == 'wall':
                sb = 14.26 * k; sx = x0 + 5.0 * k; ny = cy + 0.4 * k   # ×1.426 ของป้ายในแปลน (เลข 0.1283 ที่ 1:50)
                ins = msp.add_blockref('UD-WALL-TAG', (sx, ny + 0.204 * sb), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': sb, 'yscale': sb})
                add_attr(msp, ins, 'N', str(code), (sx, ny), 0.18 * sb)
            else:
                sx = x0 + 6.1 * k
                msp.add_ellipse((sx, cy), major_axis=(3.7 * k, 0), ratio=0.514, dxfattribs={'layer': 'A-ANNO-SYMB', 'color': 11})
                T(code, (sx, cy), h=hI, layer='A-ANNO-TABL').dxf.color = 7
            for i, ln in enumerate(lines): T(ln, (xt, cy - i * 4.9 * k), h=hI, layer='A-ANNO-TABL', align='MIDDLE_LEFT').dxf.color = 7
            last = len(lines); cy -= (len(lines) - 1) * 4.9 * k + 7.25 * k
        cy += 7.25 * k; y = cy - (4.2 if last > 1 else 6.5) * k
        box(top, y); y -= gap * k
    return y


ROLES = ('legend', 'title', 'frame')


def layout(c):
    from .sections import SEC_R
    """ตำแหน่งกรอบ A3: รูปอยู่กลางพื้นที่ซ้าย · คอลัมน์ขวา = ตารางรายการวัสดุ + ชื่อรูป (ตามแบบ ท12) → c.lay"""
    k = c.k; s = c.scale / 100; LW = LEGEND_MM * k
    gx_min, gx_max = c.x0 - c.ext - c.r - 6 * k - 5.5 * k - 4 * k, c.x1 + 6 * k
    gy_min, gy_max = c.y0 - 20 * k, c.y1 + c.ext + c.r + 6 * k + 5.5 * k + 2 * k
    ox = (gx_min + gx_max) / 2 - (INNER[0] * s + INNER[2] * s - LW) / 2; oy = (gy_min + gy_max) / 2 - (INNER[1] + INNER[3]) / 2 * s
    fr0 = ox + FRAME_W * s
    if c.secs:                                     # ปลายแนวตัดฝั่งขวา (x1 + 10 มม.) ต้องห่างตารางวัสดุ ≥ 3 มม. (ต้นฉบับ ท12 · ข้อ 1 ผู้ตรวจแยก 8 ธ.ค. 2569)
        need = (c.x1 + 10 * k + 3 * k) - (fr0 - 77.5 * k)
        left = c.x0 - c.ext - c.r - 4.5 * k - SEC_R * 10 * k   # ซ้ายสุดของรูป = วงกลมหัวแนวตัด/หัวกริดฝั่งซ้าย
        room = left - (ox + INNER[0] * s) - 2 * k     # เหลือห่างขอบซ้ายกรอบ ≥ 2 มม.
        if need > 0: ox += min(need, max(room, 0))
    xr = ox + INNER[2] * s
    c.lay = dict(s=s, ox=ox, oy=oy, xr=xr, xl=xr - LW, yb=oy + INNER[1] * s, yt=oy + INNER[3] * s)
    fr = ox + FRAME_W * s                          # ขอบขวากรอบ (ตารางชิดขอบนี้ · ต้นฉบับ ท12)
    c.lay['fr'] = fr; c.lay['ft'] = oy + FRAME_H * s
    c.lay['uy'] = oy + 37.1 * k                    # เส้นใต้ชื่อรูป: เหนือขอบล่างกรอบ 37.1 มม. · ศูนย์ห่างขอบขวา 45.9 มม.
    c.lay['tx'] = fr - 45.9 * k; c.lay['ty'] = c.lay['uy'] + 1.8 * k


def legend(c):
    k = c.k; L = c.lay
    L['ybot'] = draw_legend(c.msp, c.T, k, c.m, L['fr'] - 77.5 * k, L['fr'], L['ft'] - 34.7 * k)   # กล่องชิดขอบขวากรอบ ต่ำจากขอบบน 34.7 มม.
    c.info['legend_fits'] = L['ybot'] > L['uy'] + 50 * k   # เหลือที่ให้ทิศรูปด้าน (ศูนย์ +31.5 มม. สูง ~25 มม.)


def finish(c, sheet_no, title):
    """ทิศรูปด้าน · ชื่อรูป · กรอบ A3 + ชื่อโครงการ/ผู้ลงนาม/เลขแผ่น"""
    from .sections import draw_elev_key, default_elevations
    msp, k, T, m, L = c.msp, c.k, c.T, c.m, c.lay; tx, ty, s, ox, oy = L['tx'], L['ty'], L['s'], L['ox'], L['oy']
    elevs = (m.get('drawing') or {}).get('elevations') or default_elevations()
    uy = L['uy']; ekey_y = uy + 31.5 * k          # ศูนย์ทิศรูปด้านเหนือเส้นใต้ชื่อรูป 31.5 มม. (ต้นฉบับ ท12)
    if L['ybot'] > ekey_y + 16 * k: draw_elev_key(msp, T, k, (tx, ekey_y), elevs)
    # ชื่อรูป (ต้นฉบับ ท12): ชื่อ cordia สี 4 สูง 3.1 มม. กลางเส้น · เส้นใต้ สี 1 ยาว 39 มม. · มาตราส่วน สี 2 สูง 1.9 มม. ใต้เส้น 3.3 มม.
    uw = max(39.1 * k, text_w(title, 3.1 * k) + 4 * k); ul = tx - uw / 2
    T(title, (tx, uy + 2.6 * k), h=3.1 * k, layer='A-ANNO-TITL').dxf.color = 4
    msp.add_lwpolyline([(ul, uy), (ul + uw, uy)], dxfattribs={'layer': 'A-ANNO-TITL', 'color': 1})
    T('มาตราส่วน', (ul, uy - 3.3 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_LEFT').dxf.color = 2
    T(f'1 : {c.scale}', (ul + uw - 1.5 * k, uy - 3.3 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_RIGHT').dxf.color = 2
    frame_block(c, sheet_no)


# แบบขยายที่วางของตามพิกัด มม. ต้นฉบับ (A.5.01 A.6.01 A.6.02 A.7.01): ค่า มม. วัดจาก insert ของข้อความเลขแผ่นต้นฉบับ
# แต่จุดตั้งกรอบจริงใช้ align_point (ห่าง 3.936, 0.667 มม.) → เลื่อนกรอบแทนการแก้ค่าทุกตัว (ซ้อนภาพ PDF ต้นฉบับ 220 dpi ตรง < 0.2 มม. · 20 ธ.ค. 2569)
ORIG_MM_FIX = (3.936, 0.667)


HIDE_LABEL = {'elec_engineer': 'วิศวกรไฟฟ้า'}   # ช่องผู้ลงนามที่เอาหัวช่องออกจากกรอบได้ (sheet.hide)


def sheet_cfg(m): return (m.get('drawing') or {}).get('sheet') or m.get('meta', {}).get('sheet') or {}


def hide_labels(doc, roles):
    """sheet.hide = [ช่อง] → เอาหัวช่องออกจากกรอบ (โครงการที่ไม่มีผู้ลงนามช่องนั้น · Earth 22 ธ.ค. 2569)"""
    bad = [r for r in roles or [] if r not in HIDE_LABEL]
    if bad: raise SystemExit(f'drawing.sheet.hide: เอาออกได้เฉพาะ {sorted(HIDE_LABEL)} (ได้ {bad})')
    names = {HIDE_LABEL[r] for r in roles or []}
    fr = doc.blocks.get('UD-A3-FRAME')
    for e in [e for e in fr if e.dxftype() == 'TEXT' and e.dxf.text.strip() in names]: fr.delete_entity(e)


def frame_block(c, sheet_no, shift_mm=(0.0, 0.0)):
    """กรอบ A3 (UD-A3-FRAME) + ชื่อโครงการ/ผู้ลงนาม/เลขแผ่น ที่ c.lay ox oy (ใช้ทุกแผ่น) · shift_mm = เลื่อนกรอบ (มม. กระดาษ)"""
    msp, T, m, L = c.msp, c.T, c.m, c.lay; s, ox, oy = L['s'], L['ox'] + shift_mm[0] * c.k, L['oy'] + shift_mm[1] * c.k
    hide_labels(msp.doc, sheet_cfg(m).get('hide'))
    msp.add_blockref('UD-A3-FRAME', (ox, oy), dxfattribs={'xscale': s, 'yscale': s, 'layer': 'FLAME3'})
    msp.add_blockref('UD-A3-PLOT', (ox, oy), dxfattribs={'xscale': s, 'yscale': s, 'layer': 'DEFPOINTS'})
    sh = sheet_cfg(m)
    FT = lambda txt, at, h, style='HEAD', align='LEFT': T(txt, (ox + at[0] * s, oy + at[1] * s), h=h * s, layer='FLAME3', style=style, align=align)
    cs = f'1-{c.scale}'                            # cordia.shx ตัวบาง ตามต้นฉบับ ท12 (ก้อนตาราง 7 ธ.ค. 2569)
    for line, y in zip(sh.get('project') or [], PROJECT_CENTER[1]):   # ชื่อโครงการตัวหนาตามต้นฉบับ (ข้อ 6 ผู้ตรวจแยก) → ความหนาเส้น 0.50
        FT(line, (PROJECT_CENTER[0], y), 0.1768, style=cs, align='MIDDLE_CENTER').dxf.lineweight = 50
    for role, pts in SLOTS.items():
        for name, at in zip(sh.get('signers', {}).get(role, []) or [], pts): FT(name, at, 0.1798)   # ชื่อผู้ลงนาม 0.1798 (= 0.0899 ที่ 1:50 ต้นฉบับ · ข้อ 35)
    e = FT(sheet_no, SHEETNO_AT, 0.2, style=cs, align='MIDDLE_CENTER'); e.dxf.color = 3; e.dxf.width = 0.95   # เลขแผ่น wf 0.95 (ต้นฉบับ)
    c.info['frame'] = (ox, oy, FRAME_W * s, FRAME_H * s)

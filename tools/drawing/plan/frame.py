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


def draw_legend(msp, T, k, m, x0, x1, ytop):
    """ตารางรายการวัสดุพื้น / ผนัง / ฝ้าเพดาน (ตามแบบ ท12) ในคอลัมน์ขวา · คืน y ล่างสุดที่ใช้
    ก้อน 2c รอบ 2: ขนาดตามต้นฉบับ — หัวตาราง 3 มม. · รายการ 2 มม. บรรทัดห่าง 4.5 มม. · กรอบ F 6×6 · สามเหลี่ยม ×1.4 · วงรี 8×4"""
    items = legend_items(m)
    hH, hI = 3.0 * k, 2.0 * k; lead = 2.25 * hI; pad = 2 * k
    xs = x0 + pad; xt = xs + 11 * k; tw = x1 - xt - pad
    Ln = lambda a, b: msp.add_line(a, b, dxfattribs={'layer': 'A-ANNO-TABL'})
    y = ytop
    for key, head in (('floor', 'รายการวัสดุพื้น'), ('wall', 'รายการวัสดุผนัง'), ('ceiling', 'รายการวัสดุฝ้าเพดาน')):
        rows = items.get(key) or []
        if not rows: continue
        Ln((x0, y), (x1, y)); T(head, ((x0 + x1) / 2, y - 5.5 * k), h=hH, layer='A-ANNO-TABL'); y -= 11 * k
        Ln((x0, y), (x1, y)); y -= 4.5 * k
        for code, txt in rows:
            lines = wrap(txt, hI, tw); cy = y - hI / 2; sx = xs + 4.5 * k
            if key == 'floor':
                msp.add_lwpolyline([(sx - 3 * k, cy - 3 * k), (sx + 3 * k, cy - 3 * k), (sx + 3 * k, cy + 3 * k), (sx - 3 * k, cy + 3 * k)], close=True, dxfattribs={'layer': 'A-ANNO-SYMB', 'color': 9})
                T(code, (sx, cy), h=2 * k, layer='A-ANNO-TABL')
            elif key == 'wall':
                sb = 14.26 * k   # ×1.426 ของป้ายในแปลน (ต้นฉบับ: สามเหลี่ยมกว้าง 0.284 · เลข 0.1283 ที่ 1:50)
                ins = msp.add_blockref('UD-WALL-TAG', (sx, cy + 0.344 * sb / 2), dxfattribs={'layer': 'A-ANNO-SYMB', 'xscale': sb, 'yscale': sb})
                add_attr(msp, ins, 'N', str(code), (sx, cy + 0.344 * sb / 2 - 0.204 * sb), 0.18 * sb)   # เลข 0.1283 ที่ 1:50 ตามต้นฉบับ (ก้อนป้าย)
            else:
                msp.add_ellipse((sx, cy), major_axis=(4 * k, 0), ratio=0.5, dxfattribs={'layer': 'A-ANNO-SYMB'})
                T(code, (sx, cy), h=1.8 * k, layer='A-ANNO-TABL')
            for i, ln in enumerate(lines): T(ln, (xt, cy - i * lead), h=hI, layer='A-ANNO-TABL', align='MIDDLE_LEFT')
            y -= max(len(lines) - 1, 0) * lead + 7.5 * k
        y -= 0.5 * k
    Ln((x0, y), (x1, y))
    return y



ROLES = ('legend', 'title', 'frame')


def layout(c):
    """ตำแหน่งกรอบ A3: รูปอยู่กลางพื้นที่ซ้าย · คอลัมน์ขวา = ตารางรายการวัสดุ + ชื่อรูป (ตามแบบ ท12) → c.lay"""
    k = c.k; s = c.scale / 100; LW = LEGEND_MM * k
    gx_min, gx_max = c.x0 - c.ext - c.r - 6 * k - 5.5 * k - 4 * k, c.x1 + 6 * k
    gy_min, gy_max = c.y0 - 20 * k, c.y1 + c.ext + c.r + 6 * k + 5.5 * k + 2 * k
    ox = (gx_min + gx_max) / 2 - (INNER[0] * s + INNER[2] * s - LW) / 2; oy = (gy_min + gy_max) / 2 - (INNER[1] + INNER[3]) / 2 * s
    xr = ox + INNER[2] * s
    c.lay = dict(s=s, ox=ox, oy=oy, xr=xr, xl=xr - LW, yb=oy + INNER[1] * s, yt=oy + INNER[3] * s)
    c.lay['tx'] = (c.lay['xl'] + xr) / 2; c.lay['ty'] = c.lay['yb'] + 13 * k


def legend(c):
    k = c.k; L = c.lay
    L['ybot'] = draw_legend(c.msp, c.T, k, c.m, L['xl'], L['xr'], L['yt'] - 6 * k)
    c.msp.add_line((L['xl'], L['ybot']), (L['xl'], L['yt']), dxfattribs={'layer': 'A-ANNO-TABL'})   # เส้นขอบซ้ายเฉพาะช่วงตาราง
    c.info['legend_fits'] = L['ybot'] > L['ty'] + 64 * k


def finish(c, sheet_no, title):
    """ทิศรูปด้าน · ชื่อรูป · กรอบ A3 + ชื่อโครงการ/ผู้ลงนาม/เลขแผ่น"""
    from .sections import draw_elev_key, default_elevations
    msp, k, T, m, L = c.msp, c.k, c.T, c.m, c.lay; tx, ty, s, ox, oy = L['tx'], L['ty'], L['s'], L['ox'], L['oy']
    elevs = (m.get('drawing') or {}).get('elevations') or default_elevations()
    ekey_y = ty - 1.8 * k + 31.5 * k          # ศูนย์ทิศรูปด้านเหนือเส้นใต้ชื่อรูป 31.5 มม. (ต้นฉบับ ท12)
    if L['ybot'] > ekey_y + 16 * k: draw_elev_key(msp, T, k, (tx, ekey_y), elevs)
    tw_t = max(text_w(title, 5.5 * k) * 0.62, 36 * k); tl = tx - tw_t / 2
    T(title, (tl, ty), h=5.5 * k, layer='A-ANNO-TITL', style='TITLE', align='LEFT'); msp.add_line((tl, ty - 1.8 * k), (tl + tw_t, ty - 1.8 * k), dxfattribs={'layer': 'A-ANNO-TITL'})
    T('มาตราส่วน', (tl, ty - 6.5 * k), h=3 * k, layer='A-ANNO-TITL', style='TITLE', align='LEFT'); T(f'1 : {c.scale}', (tl + tw_t, ty - 6.5 * k), h=3 * k, layer='A-ANNO-TITL', style='TITLE', align='RIGHT')
    msp.add_blockref('UD-A3-FRAME', (ox, oy), dxfattribs={'xscale': s, 'yscale': s, 'layer': 'FLAME3'})
    msp.add_blockref('UD-A3-PLOT', (ox, oy), dxfattribs={'xscale': s, 'yscale': s, 'layer': 'DEFPOINTS'})
    sh = (m.get('drawing') or {}).get('sheet') or m.get('meta', {}).get('sheet') or {}
    FT = lambda txt, at, h, style='HEAD', align='LEFT': T(txt, (ox + at[0] * s, oy + at[1] * s), h=h * s, layer='FLAME3', style=style, align=align)
    for line, y in zip(sh.get('project') or [], PROJECT_CENTER[1]): FT(line, (PROJECT_CENTER[0], y), 0.21, style='TITLE', align='MIDDLE_CENTER')
    for role, pts in SLOTS.items():
        for name, at in zip(sh.get('signers', {}).get(role, []) or [], pts): FT(name, at, 0.175)
    FT(sheet_no, SHEETNO_AT, 0.22, align='MIDDLE_CENTER')
    c.info['frame'] = (ox, oy, FRAME_W * s, FRAME_H * s)

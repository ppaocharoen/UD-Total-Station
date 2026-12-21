"""A.1.01 ผังบริเวณ 1:500 — ดู siteplan/__init__.py"""
import os
import ezdxf
from ezdxf.addons import Importer
from common.core import Ctx
from common.frame import frame_block
from common.core import text_w
from plan import walls, floors, doors, fixtures

ROLES = {'A-SITE': 'ผังบริเวณเดิม (ยกจากต้นฉบับ)', 'A-WALL': 'ผนัง', 'A-COLS': 'เสา', 'A-FLOR': 'ขอบพื้น', 'A-DOOR': 'ประตู', 'A-FIXT': 'สุขภัณฑ์'}
HERE = os.path.dirname(os.path.abspath(__file__))
MODEL_DIR = None   # drawdxf.main ตั้งค่า = โฟลเดอร์ของไฟล์โมเดล


def bg_path(m):
    st = (m.get('drawing') or {}).get('site') or {}
    fn = st.get('bg')
    if not fn: return None
    for d in ([MODEL_DIR] if MODEL_DIR else []) + [os.path.join(HERE, '..', '..', '..', 'examples', 't12'), HERE]:
        p = fn if os.path.isabs(fn) else os.path.join(d, fn)
        if os.path.exists(p): return p
    return None


def import_bg(doc, path):
    src = ezdxf.readfile(path)
    imp = Importer(src, doc); imp.import_block('UD-SITE-BG'); imp.finalize()
    if 'A-SITE' not in doc.layers: doc.layers.add('A-SITE', color=7)
    doc.modelspace().add_blockref('UD-SITE-BG', (0, 0), dxfattribs={'layer': 'A-SITE'})


def draw(doc, m, scale=None):
    st = (m.get('drawing') or {}).get('site') or {}
    scale = scale or st.get('scale', 500)
    if f'1-{scale}' not in doc.styles: doc.styles.add(f'1-{scale}', font='cordia.shx')
    c = Ctx(doc, m, scale)
    info = {}
    p = bg_path(m)
    if p: import_bg(doc, p); info['bg'] = os.path.basename(p)
    else: info['bg'] = None   # ไม่มีไฟล์รอบข้าง → อาคารอย่างเดียว
    # อาคารจากโมเดล (โมดูลแปลนพื้น · ไม่มีมิติ/ป้าย — ที่ 1:500 ตัวอักษรไม่พอที่)
    walls.geometry(c); walls.draw(c)
    floors.draw_edges(c)
    walls.draw_columns(c)
    doors.draw(c)
    for e in c.msp.query('*[layer=="A-ANNO-DOOR"]'): c.msp.delete_entity(e)   # เลขประตูไม่ใส่ที่ 1:500 (ต้นฉบับไม่มี)
    fixtures.draw(c)
    # กรอบ A3 + ชื่อรูป (ตำแหน่งกรอบตามต้นฉบับ: drawing.site.frame)
    k = c.k; s = scale / 100
    ox, oy = st.get('frame') or (c.x0 - 80 * k, c.y0 - 110 * k)
    from common.frame import FRAME_W, FRAME_H, INNER
    fr = ox + FRAME_W * s
    c.lay = dict(s=s, ox=ox, oy=oy, fr=fr, ft=oy + FRAME_H * s, xr=ox + INNER[2] * s, xl=ox + INNER[2] * s, yb=oy + INNER[1] * s, yt=oy + INNER[3] * s,
                 uy=oy + 37.1 * k, tx=fr - 45.9 * k, ty=oy + 38.9 * k)
    title(c, st.get('title') or 'ผังบริเวณ', st.get('title_line'), st.get('scale_at'))
    frame_block(c, 'A.1.01')
    info.update(scale=scale, frame=c.info.pop('frame'), cols=len(c.cols), openings=len(c.ops))
    return info


def title(c, text, line=None, scale_at=None):
    """ชื่อรูปแบบเดียวกับแผ่น A (common.frame.finish ไม่มีทิศรูปด้าน): ชื่อสี 4 สูง 3.1 มม. · เส้นใต้สี 1 · มาตราส่วน สี 2 สูง 1.9 มม.
    line = [x ต้นเส้น, y เส้นใต้, x ปลายเส้น] ตามต้นฉบับ (drawing.site.title_line) · scale_at = กลาง "1 : 500" · ไม่มี = มุมขวาล่างแบบแผ่น A"""
    msp, k, T, L = c.msp, c.k, c.T, c.lay
    if line: ul, uy, ur = line; uw = ur - ul
    else:
        uy = L['uy']; uw = max(39.1 * k, text_w(text, 3.1 * k) + 4 * k)
        ul = min(L['tx'] - uw / 2, L['fr'] - 4 * k - uw)
    T(text, (ul + uw / 2, uy + 2.6 * k), h=3.1 * k, layer='A-ANNO-TITL').dxf.color = 4
    msp.add_lwpolyline([(ul, uy), (ul + uw, uy)], dxfattribs={'layer': 'A-ANNO-TITL', 'color': 1})
    T('มาตราส่วน', (ul, uy - 4.0 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_LEFT').dxf.color = 2
    if scale_at: T(f'1 : {c.scale}', tuple(scale_at), h=1.9 * k, layer='A-ANNO-TITL').dxf.color = 2
    else: T(f'1 : {c.scale}', (ul + uw - 1.5 * k, uy - 4.0 * k), h=1.9 * k, layer='A-ANNO-TITL', align='MIDDLE_RIGHT').dxf.color = 2

"""Plot DXF → PDF A3 ทุกกรอบ UD-A3-FRAME (หนึ่งหน้าต่อกรอบ) · น้ำหนักเส้น + สีปากกา (เทา/screen) ตาม UDM A2R.ctb (หรือ --ctb)
ฟอนต์ไทย (cordia.shx/upc*.ttf ไม่มีบนเซิร์ฟเวอร์) แทนด้วย Sarabun — หน้าตาตัวอักษรต่างจาก AutoCAD เล็กน้อย
ข้อความ (TEXT) วาดด้วย PyMuPDF + HarfBuzz เพื่อจัดวรรณยุกต์/สระบนซ้อนถูกต้อง (พื้น น้ำ ทั้ง) — ezdxf วาดไทยไม่จัดตำแหน่งเครื่องหมาย (Earth 4 ธ.ค. 2569)
ใช้: python3 plotpdf.py <in.dxf> <out.pdf> [--png prefix]"""
import sys, os, argparse
import ezdxf
from ezdxf import bbox
from ezdxf.addons.drawing import RenderContext, Frontend, layout
from ezdxf.addons.drawing.pymupdf import PyMuPdfBackend
from ezdxf.addons.drawing.config import Configuration, ColorPolicy, BackgroundPolicy, LineweightPolicy
from ezdxf.fonts import fonts

HERE = os.path.dirname(os.path.abspath(__file__))
CTB = os.path.join(HERE, 'UDM_A2R.ctb')   # A3 ใช้ UDM A2R.ctb (Earth 4 ธ.ค. 2569) · --ctb เลือกตัวอื่นได้ (FSchinUD2.ctb = A1)
# ฟอนต์พิมพ์ (ก้อน 2c รอบ 4 · Earth 6 ธ.ค. 2569: "เปลี่ยนฟอนต์ให้เป็นตามต้นฉบับ")
#   ใช้ฟอนต์จริงตามสไตล์ในแบบ — ไฟล์จากเครื่อง Earth (_claude_kb/fonts → UD_FONT_DIR · ไม่เก็บใน repo):
#     cordia.shx → Cordia New (cordia.ttc #0)  ·  upcdl.ttf → DilleniaUPC  ·  upcdb.ttf → DilleniaUPC Bold
#     upcfb.ttf (TITLE ตัวหนา) → FreesiaUPC Bold ถ้ามี ไม่มี → Cordia New Bold (#1)
#   ไม่มีไฟล์ → Noto Sans Thai กว้าง 87.5 → Sarabun
#   ขนาด: วัดรูปตัวอักษรจริงแล้วตั้ง em (FontReg.calib) ให้สูงเท่าที่วัดจาก PDF ท12 ฉบับจริง
#     สไตล์ .shx: ตัวไทย (น) สูง 1.15 h · ตัวเลข (0) สูง 1.05 h   ·   สไตล์ .ttf (กรอบ): ตัวไทย 0.84 h · ตัวเลข 1.02 h
FONT_DIRS = [d for d in (os.environ.get('UD_FONT_DIR'), '/usr/local/share/fonts/th', '/usr/share/fonts/truetype/sarabun', os.path.join(HERE, 'fonts')) if d]
TARGET = {'shx': (1.15, 1.05), 'ttf': (0.84, 1.02)}
FACES = {   # ชื่อ → [(ไฟล์, ลำดับใน .ttc)] ตามลำดับที่ลอง
    'cordia': [('cordia.ttc', 0), ('cordia.ttf', 0), ('CORDIA.TTF', 0), ('cordiau.ttf', 0), ('NotoSansThaiSC-Regular.ttf', 0), ('Sarabun-Regular.ttf', 0)],
    'cordia-b': [('cordia.ttc', 1), ('cordiab.ttf', 0), ('CORDIAB.TTF', 0), ('NotoSansThaiSC-Bold.ttf', 0), ('Sarabun-Bold.ttf', 0)],
    'dillenia': [('upcdl.ttf', 0)], 'dillenia-b': [('upcdb.ttf', 0)], 'freesia-b': [('upcfb.ttf', 0)],
}
STYLE_FACE = {'upcdl.ttf': ['dillenia'], 'upcdb.ttf': ['dillenia-b', 'cordia-b'], 'upcfb.ttf': ['freesia-b', 'cordia-b'], 'upcfl.ttf': ['dillenia']}
WORK = '/tmp/ud_fonts'


class FontReg:
    """หาไฟล์ฟอนต์ แยก .ttc ลงโฟลเดอร์ทำงานเดียว (Archive เดียวของ insert_htmlbox) และวัดขนาดจริงต่อไฟล์"""
    def __init__(self):
        os.makedirs(WORK, exist_ok=True); self.cache = {}; self.cal = {}

    def face(self, name):
        if name in self.cache: return self.cache[name]
        out = None
        for fn, idx in FACES.get(name, []):
            src = next((os.path.join(d, fn) for d in FONT_DIRS if os.path.exists(os.path.join(d, fn))), None)
            if not src: continue
            dst = os.path.join(WORK, f'{os.path.splitext(fn)[0]}_{idx}.ttf')
            if not os.path.exists(dst):
                if fn.lower().endswith('.ttc'):
                    from fontTools.ttLib import TTCollection
                    TTCollection(src).fonts[idx].save(dst)
                else:
                    import shutil; shutil.copy(src, dst)
            out = os.path.basename(dst); break
        self.cache[name] = out
        return out

    def for_style(self, font_file):
        f = (font_file or '').lower()
        for nm in (['cordia'] if f.endswith('.shx') else STYLE_FACE.get(f, ['cordia'])):
            got = self.face(nm)
            if got: return got, ('shx' if f.endswith('.shx') else 'ttf')
        return self.face('cordia'), 'shx' if f.endswith('.shx') else 'ttf'

    def calib(self, fn):
        """(เลื่อนเส้นฐาน × em, สูงตัวไทย/em, สูงตัวเลข/em) จากการวาดทดสอบ"""
        if fn in self.cal: return self.cal[fn]
        import pymupdf, numpy as np
        F = 100.0
        def meas(t):
            d = pymupdf.open(); pg = d.new_page(width=600, height=400)
            css = '@font-face{font-family:th;src:url(%s);} *{font-family:th;margin:0;padding:0;white-space:nowrap} div{font-size:%.1fpx;line-height:%.1fpx}' % (fn, F, 2 * F)
            pg.insert_htmlbox(pymupdf.Rect(10, 0, 590, 2 * F), '<div>%s</div>' % t, css=css, archive=pymupdf.Archive(WORK))
            pix = pg.get_pixmap(dpi=144, colorspace=pymupdf.csGRAY); a = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.h, pix.w) < 128
            ys = np.where(a.any(1))[0] / 2.0
            return ys[0], ys[-1]
        t0, b0 = meas('นนนน'); t1, b1 = meas('0000')
        self.cal[fn] = (b0 / F - 1, (b0 - t0) / F, (b1 - t1) / F)
        return self.cal[fn]


_REG = None
def font_reg():
    global _REG
    if _REG is None: _REG = FontReg()
    return _REG


def collect_texts(doc):
    """ดึง TEXT/ATTRIB ทั้งหมด (รวมในบล็อก ยกเว้นมิติ) เป็นพิกัดโลก แล้วลบออกจากที่ ezdxf จะวาด
    คืน [(ข้อความ, x, y เส้นฐาน, สูง, มุม°, halign 0/1/2, ชื่อสไตล์)]"""
    import math
    out = []
    def take(e):
        t = e.dxf.text if e.dxftype() != 'ATTRIB' or not e.is_invisible else ''
        if not t or not t.strip(): return
        h = e.dxf.height; ang = e.dxf.get('rotation', 0) % 360
        ha, va = e.dxf.get('halign', 0), e.dxf.get('valign', 0)
        p = e.dxf.align_point if (ha or va) and e.dxf.hasattr('align_point') else e.dxf.insert
        if ha in (3, 5): ha = 1                      # aligned/fit → กลาง
        off = {0: 0, 1: 0, 2: -h / 2, 3: -h}.get(va, 0) if ha != 4 else -h / 2   # middle(4) = กลางแนวตั้ง
        if ha == 4: ha = 1
        r = math.radians(ang)
        out.append((t, p.x - math.sin(r) * off, p.y + math.cos(r) * off, h, ang, ha, e.dxf.get('style', 'Standard').lower()))   # เลื่อนไปเส้นฐานตามทิศ 'ขึ้น' ของข้อความ
    msp = doc.modelspace()
    def walk(container, depth=0):
        for e in list(container):
            if e.dxftype() in ('TEXT', 'ATTRIB'): take(e); container.delete_entity(e) if e.dxftype() == 'TEXT' else None
            elif e.dxftype() == 'INSERT' and depth < 4:
                for a in list(e.attribs): take(a)
                e.attribs.clear() if hasattr(e.attribs, 'clear') else None
                for v in e.virtual_entities():
                    if v.dxftype() == 'TEXT': take(v)
                    elif v.dxftype() == 'INSERT': walk_virtual(v, depth + 1)
    def walk_virtual(ins, depth):
        if depth > 4: return
        for v in ins.virtual_entities():
            if v.dxftype() == 'TEXT': take(v)
            elif v.dxftype() == 'INSERT': walk_virtual(v, depth + 1)
    walk(msp)
    for b in doc.blocks:   # ลบ TEXT ในบล็อก (ไม่ใช่บล็อกมิติ *D) — วาดเองแล้ว
        if b.name.startswith('*D') or b.is_any_layout: continue
        for e in list(b):
            if e.dxftype() == 'TEXT': b.delete_entity(e)
    return out


def runs_html(t):
    """อักษรไทยขนาดตัวหลัก · ตัวเลข/ละติน ใน <span> ขนาดเล็กกว่า (Cordia: ตัวเลขเล็กกว่าตัวไทย)"""
    import html, re
    return ''.join(html.escape(m.group(0)) if '\u0e00' <= m.group(0)[0] <= '\u0e7f' else '<span>%s</span>' % html.escape(m.group(0))
                   for m in re.finditer(r'[\u0e00-\u0e7f]+|[^\u0e00-\u0e7f]+', t))


def draw_texts(page, texts, x0, y1, m2pt, style_font=None):
    """วาดข้อความด้วย HarfBuzz (insert_htmlbox) · มุม 0/90/180/270 เท่านั้น (มุมอื่นข้าม)"""
    import pymupdf, html
    reg = font_reg(); style_font = style_font or {}
    if not reg.face('cordia'): return 0
    arch = pymupdf.Archive(WORK); n = 0
    W, H = page.rect.width, page.rect.height
    for t, x, y, h, ang, ha, st in texts:
        fn, kind = reg.for_style(style_font.get(st, 'cordia.shx'))
        off, th, dg = reg.calib(fn); emt, eml = TARGET[kind][0] / th, TARGET[kind][1] / dg
        px, py = (x - x0) * m2pt, (y1 - y) * m2pt          # จุดอ้าง (เส้นฐาน) บนหน้า
        if px < -50 or py < -50 or px > W + 50 or py > H + 50: continue
        F = h * m2pt * emt; Fl = h * m2pt * eml
        if not any('\u0e00' <= ch <= '\u0e7f' for ch in t): F = Fl        # ไม่มีอักษรไทย: ทั้งบรรทัดขนาดตัวเลข
        Lh = 2 * F; base = Lh / 2 + off * F; L = max(len(t) * F * 1.2, F * 4) + 4
        a = int(round(ang / 90)) % 4
        if abs(ang - a * 90) > 0.5: continue
        al = {0: 'left', 1: 'center', 2: 'right'}[ha]
        # กล่องในแนวข้อความ: u = ตามบรรทัด · v = ลงจากบนกล่อง (เส้นฐานที่ v = base)
        u0 = {0: 0, 1: -L / 2, 2: -L}[ha]
        if a == 0: r = pymupdf.Rect(px + u0, py - base, px + u0 + L, py - base + Lh)
        elif a == 1: r = pymupdf.Rect(px - base, py - u0 - L, px - base + Lh, py - u0)          # 90°: อ่านล่างขึ้นบน · บนกล่อง = ซ้าย
        elif a == 2: r = pymupdf.Rect(px - u0 - L, py + base - Lh, px - u0, py + base)
        else: r = pymupdf.Rect(px + base - Lh, py + u0, px + base, py + u0 + L)
        css = ('@font-face{font-family:th;src:url(%s);} *{font-family:th;margin:0;padding:0;white-space:nowrap} div{font-size:%.3fpx;line-height:%.3fpx;text-align:%s} span{font-size:%.3fpx;vertical-align:baseline}'
               % (fn, F, Lh, al, Fl))
        page.insert_htmlbox(r, '<div>' + runs_html(t) + '</div>', css=css, archive=arch, rotate=a * 90); n += 1
    return n

def ctb_pens(path=CTB):
    """อ่าน .ctb → {สี ACI: (ความหนา มม., (r, g, b) หลังคิด screen)} — สีปากกา/เทา (เช่น สี 8 = เทา 128 screen 90) ตามที่ AutoCAD พิมพ์"""
    import zlib, re
    txt = zlib.decompress(open(path, 'rb').read()[60:]).decode('latin1')
    tbl = {int(k): float(v) for k, v in re.findall(r'(\d+)=([\d.]+)', re.search(r'custom_lineweight_table\{(.*?)\}', txt, re.S).group(1))}
    out = {}
    for i, body in re.findall(r'\n (\d+)\{(.*?)\n \}', txt, re.S):
        d = dict(re.findall(r'(\w+)=(.*)', body)); i = int(i)
        if i >= 255: continue
        w = int(d.get('lineweight', '255')); lw = tbl.get(w, 0.25) if w != 255 else None
        c = int(d.get('color', '-1')) & 0xFFFFFFFF; sc = int(d.get('screen', '100'))
        rgb = None
        if c >> 24 == 0xC3:   # สีที่กำหนดในปากกา (C2 = ใช้สีวัตถุ)
            rgb = tuple(int(255 - (255 - v) * sc / 100) for v in ((c >> 16) & 255, (c >> 8) & 255, c & 255))
        out[i + 1] = (lw, rgb)
    return out


def apply_ctb(doc, ctb=CTB):
    """พิมพ์แบบ CTB: ความหนา + สีปากกา (เทา/screen) ตามสีของเส้น (สีเลเยอร์ หรือที่ตั้งบนเส้น) — ใส่ลงสำเนาสำหรับพิมพ์เท่านั้น"""
    from ezdxf import colors
    pens = ctb_pens(ctb)
    lay = {l.dxf.name.lower(): l.dxf.color for l in doc.layers}
    def fix(e, parent_color=7):
        if e.dxftype() == 'WIPEOUT': return   # wipeout = บังด้วยสีพื้น (ไม่ใช่สีปากกา) — บล็อกต้นฉบับ ท12 (ก้อน 2c)
        try: c = e.dxf.color
        except Exception: return
        if c == 256: c = lay.get(e.dxf.layer.lower(), 7)
        elif c == 0:   # BYBLOCK: ให้รับสี/ความหนาจาก INSERT ตอนวาด (สุขภัณฑ์สี 146 · วงกลมแนวตัดสี 5 ตามต้นฉบับ ท12) — ก้อน 2c รอบ 2
            e.dxf.lineweight = -2
            if e.dxf.hasattr('true_color'): e.dxf.discard('true_color')
            return
        c = abs(c)
        lw, rgb = pens.get(c, (None, None))
        if lw is not None: e.dxf.lineweight = max(0, int(round(lw * 100)))
        e.dxf.true_color = colors.rgb2int(rgb if rgb else (0, 0, 0))
    for e in doc.modelspace(): fix(e)
    for b in doc.blocks:
        for e in b: fix(e)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('dxf'); ap.add_argument('pdf'); ap.add_argument('--png'); ap.add_argument('--ctb', default=CTB); a = ap.parse_args()
    doc = ezdxf.readfile(a.dxf)
    reg = font_reg(); style_font = {st.dxf.name.lower(): (st.dxf.font or '') for st in doc.styles}
    cf = reg.face('cordia')
    if cf and not fonts.font_manager.has_font(cf):
        try: fonts.font_manager.scan_folder(WORK)   # ฟอนต์จาก UD_FONT_DIR (Cordia) ให้ ezdxf ใช้วาดตัวเลขมิติด้วย
        except Exception: pass
    for st in doc.styles:   # แทนฟอนต์ไทยเฉพาะตอนพิมพ์ (ไฟล์ DXF ยังอ้าง cordia.shx / upc*.ttf ตามมาตรฐาน)
        st.dxf.font = cf or 'Sarabun-Regular.ttf'
    msp = doc.modelspace()
    apply_ctb(doc, a.ctb)
    for l in doc.layers:   # DEFPOINTS ไม่พิมพ์ (เหมือน AutoCAD)
        if l.dxf.name.lower() == 'defpoints': l.off()
    texts = collect_texts(doc)
    frames = [e for e in msp.query('INSERT[name=="UD-A3-FRAME"]')]
    import pymupdf
    out = pymupdf.open()
    cfg = Configuration(color_policy=ColorPolicy.COLOR, background_policy=BackgroundPolicy.WHITE, lineweight_policy=LineweightPolicy.ABSOLUTE)
    for i, fr in enumerate(frames):
        s = fr.dxf.xscale; ox, oy = fr.dxf.insert.x, fr.dxf.insert.y
        x0, y0, x1, y1 = ox - 0.85 * s, oy - 1.05 * s, ox + 41.15 * s, oy + 28.65 * s   # พื้นที่พิมพ์ A3 (UD-A3-PLOT)
        ctx = RenderContext(doc); ctx.set_current_layout(msp, ctb=a.ctb); ctx.current_layout_properties.set_colors('#ffffff')
        be = PyMuPdfBackend()
        ents = [e for e in msp if (lambda b: b.has_data and b.extmax.x > x0 and b.extmin.x < x1 and b.extmax.y > y0 and b.extmin.y < y1)(bbox.extents([e], fast=True))]
        fe = Frontend(ctx, be, config=cfg); fe.set_background('#ffffff'); fe.draw_entities(ents)
        page = layout.Page(420, 297, layout.Units.mm, margins=layout.Margins.all(0))
        sett = layout.Settings(scale=1000 / (s * 100) , fit_page=False)
        data = be.get_pdf_bytes(page, settings=sett, render_box=ezdxf.math.BoundingBox2d([(x0, y0), (x1, y1)]))
        out.insert_pdf(pymupdf.open('pdf', data))
        m2pt = 1000 / (s * 100) * 72 / 25.4
        draw_texts(out[-1], texts, x0, y1, m2pt, style_font)
        if a.png: out[-1].get_pixmap(dpi=150).save(f'{a.png}{i+1}.png')
    out.save(a.pdf); print('pages', len(frames), a.pdf)

if __name__ == '__main__':
    main()

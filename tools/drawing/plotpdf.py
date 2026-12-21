"""Plot DXF → PDF A3 ทุกกรอบ UD-A3-FRAME (หนึ่งหน้าต่อกรอบ) · น้ำหนักเส้น + สีปากกา (เทา/screen) ตาม UDM A2R.ctb (หรือ --ctb)
ฟอนต์ไทย (cordia.shx/upc*.ttf ไม่มีบนเซิร์ฟเวอร์) แทนด้วย Sarabun — หน้าตาตัวอักษรต่างจาก AutoCAD เล็กน้อย
ข้อความ (TEXT/ATTRIB + ตัวเลขมิติ) วาดเองด้วย HarfBuzz เพื่อจัดวรรณยุกต์/สระบนซ้อนถูกต้อง (พื้น น้ำ ทั้ง) — ezdxf วาดไทยไม่จัดตำแหน่งเครื่องหมาย (Earth 4 ธ.ค. 2569)
  ตั้งแต่ 8 ธ.ค. 2569: วาดเป็นเส้นโครงร่าง (uharfbuzz + fontTools) เหมือน PDF ต้นฉบับที่ข้อความ shx เป็นเส้น — คุมความกว้างตาม width factor
  และขนาด cordia.shx ได้ทุกบรรทัด + ความหนาตามปากกา ctb (ไม่มี uharfbuzz → insert_htmlbox แบบเดิม)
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
try:
    import uharfbuzz as _hb   # วาดข้อความเป็นเส้นโครงร่าง (ข้อ 2/6 ผู้ตรวจแยก A.2.01 · 8 ธ.ค. 2569) — ไม่มี → ใช้ insert_htmlbox แบบเดิม
    SHAPED = True
except ImportError:
    SHAPED = False
# มีไฟล์ .shx ของสไตล์ (เช่น cordia.shx ใน _claude_kb/fonts/CAD Fonts) → วาดจาก shx จริง (shx_font) · ไม่มี → แทนด้วย Cordia New แล้วปรับให้ขนาดเท่า shx ที่วัดจาก PDF ท12 ฉบับจริง:
#   ตัวไทยกว้างกว่า shx ~12% → บีบ 0.89 · ตัวเลข/ละตินสูง 1.12 h (shx) กว้างกว่า Cordia ที่ความสูงเท่ากัน ~7% → ขยาย 1.07
#   เส้น shx หนาเท่าปากกา ctb → เติมเส้นขอบตัวอักษร STROKE × ความหนาปากกาของสีข้อความ (ชื่อโครงการ/เลขแผ่นหนาตามต้นฉบับ)
_SHX = {}
def _fix_penup_arcs(F):
    """AutoCAD วาดส่วนโค้ง bulge (คำสั่ง 12) แม้ยกปากกาอยู่ — ezdxf ไม่วาด → ส ศ ฅ ใน cordia.shx หายหัว (ส กลายเป็น ล · Earth 8 ธ.ค. 2569)
    แทรก ปากกาลง/ยก (1 … 2) รอบคำสั่ง 12 ที่อยู่ช่วงยกปากกา"""
    for cp, sh in F.shapes.items():
        if cp == 0x0E05: continue                  # ฅ ใน cordia.shx ซ่อนข้อความลิขสิทธิ์ไว้ด้วยเส้นยกปากกา — ไม่แตะ
        c = list(sh.data); out = []; i = 0; pen = True; changed = False
        def take(n):
            nonlocal i
            out.extend(c[i:i + n]); i += n
        while i < len(c):
            x = c[i]
            if x == 0: take(len(c) - i); break
            if x > 15 or x == 14: take(1); continue
            if x == 1: pen = True; take(1)
            elif x == 2: pen = False; take(1)
            elif x in (3, 4, 7): take(2)
            elif x == 8: take(3)
            elif x in (9, 13):
                take(1)
                while i + 1 < len(c):
                    a, b = c[i], c[i + 1]; take(2)
                    if a == 0 and b == 0: break
                    if x == 13: take(1)
            elif x == 10: take(3)
            elif x == 11: take(6)
            elif x == 12:
                if pen: take(4)
                else: out.append(1); take(4); out.append(2); changed = True
            else: take(1)
        if changed: sh.data = bytes(v & 255 for v in out) if isinstance(sh.data, (bytes, bytearray)) else out
    return F


def shx_font(name):
    """ไฟล์ .shx ตามชื่อสไตล์ (ค้นใน UD_FONT_DIR รวมโฟลเดอร์ย่อย เช่น _claude_kb/fonts/CAD Fonts · ไม่สนตัวพิมพ์) → ShapeFile หรือ None"""
    key = (name or '').lower()
    if not key.endswith('.shx'): return None
    if key not in _SHX:
        _SHX[key] = None
        for d in FONT_DIRS:
            if not os.path.isdir(d): continue
            for root, _, files in os.walk(d):
                hit = next((f for f in files if f.lower() == key), None)
                if hit:
                    try:
                        from ezdxf.fonts import shapefile as _sf
                        _SHX[key] = _fix_penup_arcs(_sf.readfile(os.path.join(root, hit)))
                    except Exception: pass
                    break
            if _SHX[key] is not None: break
    return _SHX[key]


SHX_X = {'th': 0.89, 'lat': 1.07}; SHX_DIGIT_H = 1.12; STEM_EM = 0.04   # ความหนาก้านตัวอักษร Cordia ≈ 0.04 em → เติมขอบให้ก้านหนาเท่าปากกา (shx = เส้นเดียวหนาเท่าปากกา)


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


def CAD_CODES(t):
    """รหัสพิเศษ AutoCAD ในข้อความ: %%P ± · %%C Ø · %%D ° (ป้ายระดับ ±0.00 รูปด้าน · ก้อน 4a)"""
    import re
    return re.sub(r'%%([pPcCdD%])', lambda m: {'p': '±', 'c': 'Ø', 'd': '°', '%': '%'}[m.group(1).lower()], t)


def collect_texts(doc):
    """ดึง TEXT/ATTRIB ทั้งหมด (รวมในบล็อก ยกเว้นมิติ) เป็นพิกัดโลก แล้วลบออกจากที่ ezdxf จะวาด
    คืน [(ข้อความ, x, y เส้นฐาน, สูง, มุม°, halign 0/1/2, ชื่อสไตล์, width factor, สี ACI)]"""
    import math
    out = []
    lay = {l.dxf.name.lower(): l.dxf.color for l in doc.layers}
    sty_w = {st.dxf.name.lower(): (st.dxf.width or 1.0) for st in doc.styles}
    def color_of(e, parent=7):
        c = e.dxf.get('color', 256)
        if c == 256: c = lay.get(e.dxf.get('layer', '0').lower(), 7)
        elif c == 0: c = parent
        return abs(c)
    def take(e, parent=7):
        t = e.dxf.text if e.dxftype() != 'ATTRIB' or not e.is_invisible else ''
        if not t or not t.strip(): return
        t = CAD_CODES(t)
        h = e.dxf.height; ang = e.dxf.get('rotation', 0) % 360
        ha, va = e.dxf.get('halign', 0), e.dxf.get('valign', 0)
        p = e.dxf.align_point if (ha or va) and e.dxf.hasattr('align_point') else e.dxf.insert
        if ha in (3, 5): ha = 1                      # aligned/fit → กลาง
        off = {0: 0, 1: 0, 2: -h / 2, 3: -h}.get(va, 0) if ha != 4 else -h / 2   # middle(4) = กลางแนวตั้ง
        if ha == 4: ha = 1
        r = math.radians(ang); st = e.dxf.get('style', 'Standard').lower()
        wf = (e.dxf.get('width', 1.0) or 1.0)       # width factor ของข้อความ (ต้นฉบับ ท12: ตาราง 0.9 · กรอบ 0.95)
        lw = e.dxf.get('lineweight', -1)
        out.append((t, p.x - math.sin(r) * off, p.y + math.cos(r) * off, h, ang, ha, st, wf, color_of(e, parent), lw / 100 if lw > 0 else None))   # เลื่อนไปเส้นฐานตามทิศ 'ขึ้น' ของข้อความ
    def take_mtext(e, parent=7):
        """ตัวเลขมิติ (MTEXT บรรทัดเดียวในบล็อก *D) — วาดด้วยตัววาดเดียวกับ TEXT ให้ขนาด/ความกว้างตรง cordia.shx"""
        t = e.plain_text().strip()
        if not t or '\n' in t: return False
        h = e.dxf.char_height; ang = e.dxf.get('rotation', 0) % 360
        if e.dxf.hasattr('text_direction'):
            v = e.dxf.text_direction; ang = math.degrees(math.atan2(v.y, v.x)) % 360
        ap = e.dxf.get('attachment_point', 1); col, row = (ap - 1) % 3, (ap - 1) // 3
        off = {0: -h, 1: -h / 2, 2: 0}[row]; r = math.radians(ang); p = e.dxf.insert
        out.append((t, p.x - math.sin(r) * off, p.y + math.cos(r) * off, h, ang, col, e.dxf.get('style', 'Standard').lower(), 1.0, color_of(e, parent), None))
        return True
    msp = doc.modelspace()
    def walk(container, depth=0):
        for e in list(container):
            if e.dxftype() in ('TEXT', 'ATTRIB'): take(e); container.delete_entity(e) if e.dxftype() == 'TEXT' else None
            elif e.dxftype() == 'INSERT' and depth < 4:
                pc = color_of(e)
                for a in list(e.attribs): take(a, pc)
                e.attribs.clear() if hasattr(e.attribs, 'clear') else None
                for v in e.virtual_entities():
                    if v.dxftype() == 'TEXT': take(v, pc)
                    elif v.dxftype() == 'INSERT': walk_virtual(v, depth + 1, pc)
            elif e.dxftype() == 'DIMENSION' and SHAPED:
                b = doc.blocks.get(e.dxf.get('geometry', ''))
                if b is None: continue
                pc = color_of(e)
                for v in list(b):
                    if v.dxftype() == 'MTEXT' and take_mtext(v, pc): b.delete_entity(v)
    def walk_virtual(ins, depth, pc=7):
        if depth > 4: return
        for v in ins.virtual_entities():
            if v.dxftype() == 'TEXT': take(v, pc)
            elif v.dxftype() == 'INSERT': walk_virtual(v, depth + 1, color_of(v, pc))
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
    for t, x, y, h, ang, ha, st, *_ in texts:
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

class Shaper:
    """ข้อความ → เส้นโครงร่าง (HarfBuzz จัดสระ/วรรณยุกต์ · fontTools ให้รูปตัวอักษร) ต่อไฟล์ฟอนต์"""
    def __init__(self, path):
        from fontTools.ttLib import TTFont
        from fontTools.pens.boundsPen import BoundsPen
        data = open(path, 'rb').read()
        self.hbf = _hb.Font(_hb.Face(data)); self.tt = TTFont(path); self.gs = self.tt.getGlyphSet()
        self.order = self.tt.getGlyphOrder(); self.upm = self.tt['head'].unitsPerEm; self.cache = {}
        cm = self.tt.getBestCmap()
        def hgt(ch):
            p = BoundsPen(self.gs); self.gs[cm[ord(ch)]].draw(p); return (p.bounds[3] - max(p.bounds[1], 0)) / self.upm
        self.h_th, self.h_dg = hgt('น'), hgt('0')

    def outline(self, gname):
        if gname not in self.cache:
            from fontTools.pens.recordingPen import RecordingPen
            p = RecordingPen(); self.gs[gname].draw(p); self.cache[gname] = p.value
        return self.cache[gname]

    def run(self, txt):
        """[(ชื่อ glyph, x, y)] หน่วย em + ความกว้างรวม (em)"""
        b = _hb.Buffer(); b.add_str(txt); b.guess_segment_properties(); _hb.shape(self.hbf, b, {})
        x = 0.0; out = []
        for gi, gp in zip(b.glyph_infos, b.glyph_positions):
            out.append((self.order[gi.codepoint], (x + gp.x_offset) / self.upm, gp.y_offset / self.upm)); x += gp.x_advance
        return out, x / self.upm


_SHAPERS = {}
def shaper(fn):
    if fn not in _SHAPERS: _SHAPERS[fn] = Shaper(os.path.join(WORK, fn))
    return _SHAPERS[fn]


def draw_texts_shaped(page, texts, x0, y1, m2pt, style_font, pens):
    """วาดข้อความเป็นเส้นโครงร่าง (มุมใดก็ได้) · ความกว้าง = width factor × ปรับให้เท่า cordia.shx · เติมขอบตามปากกา"""
    import math, re, pymupdf
    reg = font_reg()
    if not reg.face('cordia'): return 0
    W, H = page.rect.width, page.rect.height; n = 0; mm = 72 / 25.4
    sh = page.new_shape(); shs = page.new_shape()
    for t, x, y, h, ang, ha, st, wf, col, olw in texts:
        px, py = (x - x0) * m2pt, (y1 - y) * m2pt
        if px < -80 or py < -80 or px > W + 80 or py > H + 80: continue
        pen = olw or pens.get(col, (0.25, None))[0] or 0.25
        F = shx_font(style_font.get(st, 'cordia.shx'))
        if F is not None:
            # cordia.shx จริง (Earth 8 ธ.ค. 2569 · _claude_kb/fonts/CAD Fonts): เส้นเดี่ยวหนาเท่าปากกา เหมือน AutoCAD พิมพ์ · สูงข้อความ = above ของ shx
            gp = F.render_text(t); sc = h * m2pt / F.above; sx = sc * wf; adv = gp.end.x * sx
            u0 = {0: 0, 1: -adv / 2, 2: -adv}.get(ha, 0)
            r = math.radians(ang); c, s_ = math.cos(r), math.sin(r)
            P = lambda u, v: pymupdf.Point(px + (u0 + u) * c - v * s_, py - ((u0 + u) * s_ + v * c))
            seg = 0
            for sub in gp.sub_paths():
                q = [P(v.x * sx, v.y * sc) for v in sub.flattening(0.02 / max(sc, 1e-9))]
                for a_, b_ in zip(q, q[1:]): shs.draw_line(a_, b_); seg += 1
                if len(q) == 1: shs.draw_line(q[0], q[0] + (0.01, 0)); seg += 1   # จุด (เช่น . ใน 0.05)
            if seg: shs.finish(color=(0, 0, 0), width=pen * mm, closePath=False, lineCap=1, lineJoin=1); n += 1
            continue
        fn, kind = reg.for_style(style_font.get(st, 'cordia.shx')); S = shaper(fn)
        hp = h * m2pt; tgt_th, tgt_dg = (TARGET[kind][0], SHX_DIGIT_H) if kind == 'shx' else TARGET[kind]
        has_th = any('\u0e00' <= ch <= '\u0e7f' for ch in t)
        glyphs = []; ux = 0.0; em_max = 0.0
        for m_ in re.finditer(r'[\u0e00-\u0e7f]+|[^\u0e00-\u0e7f]+', t):
            seg = m_.group(0); th = '\u0e00' <= seg[0] <= '\u0e7f'
            em = hp * (tgt_th / S.h_th if th else tgt_dg / S.h_dg); em_max = max(em_max, em)
            sx = em * wf * ((SHX_X['th'] if th else SHX_X['lat']) if kind == 'shx' else 1.0)
            gl, adv = S.run(seg)
            for g, gx, gy in gl: glyphs.append((g, ux + gx * sx, gy * em, sx, em))
            ux += adv * sx
        u0 = {0: 0, 1: -ux / 2, 2: -ux}.get(ha, 0)
        r = math.radians(ang); c, s_ = math.cos(r), math.sin(r)
        P = lambda u, v: pymupdf.Point(px + (u0 + u) * c - v * s_, py - ((u0 + u) * s_ + v * c))
        drew = False
        for g, gx, gy, sx, em in glyphs:
            for op, args in S.outline(g):
                Q = [P(gx + a[0] / S.upm * sx, gy + a[1] / S.upm * em) for a in args]
                if op == 'moveTo': cur = start = Q[0]
                elif op == 'lineTo': sh.draw_line(cur, Q[0]); cur = Q[0]; drew = True
                elif op == 'curveTo':
                    for i in range(0, len(Q) - 2, 3): sh.draw_bezier(cur, Q[i], Q[i + 1], Q[i + 2]); cur = Q[i + 2]
                    drew = True
                elif op == 'qCurveTo':
                    pts = list(Q)
                    if args[-1] is None: pts = pts[:-1]
                    # จุดควบคุม quadratic (TrueType) ต่อเนื่อง → แยกเป็นช่วง แล้วแปลงเป็น cubic
                    for i in range(len(pts) - 1):
                        c1 = pts[i]; e = pts[i + 1] if i == len(pts) - 2 else pymupdf.Point((pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2)
                        sh.draw_bezier(cur, cur + (c1 - cur) * (2 / 3), e + (c1 - e) * (2 / 3), e); cur = e
                    drew = True
                elif op in ('closePath', 'endPath'):
                    if op == 'closePath' and abs(cur - start) > 1e-6: sh.draw_line(cur, start)
                    cur = start
        if not drew: continue
        pw = max(0.0, pen * mm - STEM_EM * em_max * (wf if kind == 'shx' else 1)) if kind == 'shx' else 0.0
        sh.finish(color=(0, 0, 0), fill=(0, 0, 0), width=pw, even_odd=False, closePath=False, lineJoin=1, lineCap=1); n += 1
    sh.commit(); shs.commit()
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
    ap = argparse.ArgumentParser(); ap.add_argument('dxf'); ap.add_argument('pdf'); ap.add_argument('--png'); ap.add_argument('--ctb', default=CTB)
    ap.add_argument('--allow-htmlbox', action='store_true', help='ยอมพล็อตข้อความแบบเดิมเมื่อไม่มี uharfbuzz (ฟอนต์ไม่ตรงชุดแบบ)'); a = ap.parse_args()
    if not SHAPED and not a.allow_htmlbox:   # Earth 11 ธ.ค. 2569: PDF A.4 รอบ 5c-5 ฟอนต์ไม่ตรงชุดก่อนเพราะเครื่องไม่มี uharfbuzz แล้วตกไปใช้ htmlbox เงียบๆ
        sys.exit('plotpdf: ไม่มี uharfbuzz → ฟอนต์จะไม่ตรงชุดแบบ · pip install uharfbuzz fonttools (หรือ --allow-htmlbox)')
    if shx_font('cordia.shx') is None:
        print('plotpdf: คำเตือน — ไม่พบ cordia.shx ใน UD_FONT_DIR → ใช้ Cordia New แทน', file=sys.stderr)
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
    frames = [e for e in msp.query('INSERT') if e.dxf.name in ('UD-A3-FRAME', 'UD-QTY-FRAME', 'UD-A3-COVER')]   # UD-QTY-FRAME = กรอบเรียบผังอ้างอิงปริมาณ (refplan/frame) · UD-A3-COVER = ปก (siteplan/cover)
    import pymupdf
    out = pymupdf.open()
    cfg = Configuration(color_policy=ColorPolicy.COLOR, background_policy=BackgroundPolicy.WHITE, lineweight_policy=LineweightPolicy.ABSOLUTE,
                        min_dash_length=0.001)   # ค่าตั้งต้น ezdxf 0.1 หน่วยแบบ = 10 ซม. (แบบเราหน่วย ม.) ยืดเส้นประสั้นจนกากบาทช่องลมเหลือครึ่ง — 4d 10 ธ.ค. 2569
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
        nt = draw_texts_shaped(out[-1], texts, x0, y1, m2pt, style_font, ctb_pens(a.ctb)) if SHAPED else draw_texts(out[-1], texts, x0, y1, m2pt, style_font)
        print('texts', nt, 'shaped' if SHAPED else 'htmlbox')
        if a.png: out[-1].get_pixmap(dpi=150).save(f'{a.png}{i+1}.png')
    out.save(a.pdf); print('pages', len(frames), a.pdf)

if __name__ == '__main__':
    main()

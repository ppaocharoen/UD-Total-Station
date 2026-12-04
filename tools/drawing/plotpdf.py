"""Plot DXF → PDF A3 ทุกกรอบ UD-A3-FRAME (หนึ่งหน้าต่อกรอบ) · น้ำหนักเส้นตาม FSchinUD2.ctb · ขาวดำ
ฟอนต์ไทย (cordia.shx/upc*.ttf ไม่มีบนเซิร์ฟเวอร์) แทนด้วย Sarabun — หน้าตาตัวอักษรต่างจาก AutoCAD เล็กน้อย
ใช้: python3 plotpdf.py <in.dxf> <out.pdf> [--png prefix]"""
import sys, os, argparse
import ezdxf
from ezdxf import bbox
from ezdxf.addons.drawing import RenderContext, Frontend, layout
from ezdxf.addons.drawing.pymupdf import PyMuPdfBackend
from ezdxf.addons.drawing.config import Configuration, ColorPolicy, BackgroundPolicy, LineweightPolicy
from ezdxf.fonts import fonts

HERE = os.path.dirname(os.path.abspath(__file__))
CTB = os.path.join(HERE, 'FSchinUD2.ctb')
THAI = 'Sarabun-Regular.ttf'

def ctb_lineweights(path=CTB):
    """อ่าน .ctb → {สี ACI: มม.} (ตาราง custom_lineweight_table)"""
    import zlib, re
    txt = zlib.decompress(open(path, 'rb').read()[60:]).decode('latin1')
    tbl = {int(k): float(v) for k, v in re.findall(r'(\d+)=([\d.]+)', re.search(r'custom_lineweight_table\{(.*?)\}', txt, re.S).group(1))}
    out = {}
    for i, body in re.findall(r'\n (\d+)\{(.*?)\n \}', txt, re.S):
        w = int(dict(re.findall(r'(\w+)=(.*)', body)).get('lineweight', '255'))
        if int(i) < 255 and w != 255: out[int(i) + 1] = tbl.get(w, 0.25)
    return out


def apply_ctb_lineweights(doc):
    """พิมพ์แบบ CTB: น้ำหนักเส้นตามสี (สีจริงของเส้น: ของเลเยอร์ หรือที่ตั้งบนเส้น) — ใส่ลงสำเนาสำหรับพิมพ์เท่านั้น"""
    lw = ctb_lineweights()
    lay = {l.dxf.name.lower(): l.dxf.color for l in doc.layers}
    def fix(e, parent_color=7):
        try: c = e.dxf.color
        except Exception: return
        if c == 256: c = lay.get(e.dxf.layer.lower(), 7)
        elif c == 0: c = parent_color
        c = abs(c)
        if c in lw: e.dxf.lineweight = max(0, int(round(lw[c] * 100)))
    for e in doc.modelspace(): fix(e)
    for b in doc.blocks:
        for e in b: fix(e)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('dxf'); ap.add_argument('pdf'); ap.add_argument('--png'); a = ap.parse_args()
    doc = ezdxf.readfile(a.dxf)
    for st in doc.styles:   # แทนฟอนต์ไทยเฉพาะตอนพิมพ์ (ไฟล์ DXF ยังอ้าง cordia.shx / upc*.ttf ตามมาตรฐาน)
        st.dxf.font = THAI
    msp = doc.modelspace()
    apply_ctb_lineweights(doc)
    frames = [e for e in msp.query('INSERT[name=="UD-A3-FRAME"]')]
    import pymupdf
    out = pymupdf.open()
    cfg = Configuration(color_policy=ColorPolicy.BLACK, background_policy=BackgroundPolicy.WHITE, lineweight_policy=LineweightPolicy.ABSOLUTE)
    for i, fr in enumerate(frames):
        s = fr.dxf.xscale; ox, oy = fr.dxf.insert.x, fr.dxf.insert.y
        x0, y0, x1, y1 = ox - 0.85 * s, oy - 1.05 * s, ox + 41.15 * s, oy + 28.65 * s   # พื้นที่พิมพ์ A3 (UD-A3-PLOT)
        ctx = RenderContext(doc); ctx.set_current_layout(msp, ctb=CTB); ctx.current_layout_properties.set_colors('#ffffff')
        be = PyMuPdfBackend()
        ents = [e for e in msp if (lambda b: b.has_data and b.extmax.x > x0 and b.extmin.x < x1 and b.extmax.y > y0 and b.extmin.y < y1)(bbox.extents([e], fast=True))]
        fe = Frontend(ctx, be, config=cfg); fe.set_background('#ffffff'); fe.draw_entities(ents)
        page = layout.Page(420, 297, layout.Units.mm, margins=layout.Margins.all(0))
        sett = layout.Settings(scale=1000 / (s * 100) , fit_page=False)
        data = be.get_pdf_bytes(page, settings=sett, render_box=ezdxf.math.BoundingBox2d([(x0, y0), (x1, y1)]))
        out.insert_pdf(pymupdf.open('pdf', data))
        if a.png: out[-1].get_pixmap(dpi=150).save(f'{a.png}{i+1}.png')
    out.save(a.pdf); print('pages', len(frames), a.pdf)

if __name__ == '__main__':
    main()

# ซ้อนโมเดลบนแปลน A.2.01 (PDF หน้า 5 มาตราส่วน 1:125): python3 ov.py <t11.pdf> <model> <out.png>
import sys, json, pymupdf
from PIL import Image, ImageDraw, ImageFont
pdf, mf, out = sys.argv[1:4]; m = json.load(open(mf)); DPI = 260; k = DPI / 72; S = 72 / 0.0254 / 125; X0, Y0 = 219.0, 805.8
px = pymupdf.open(pdf)[4].get_pixmap(dpi=DPI); im = Image.frombytes('RGB', (px.width, px.height), px.samples)
M = lambda x, y: ((X0 + x * S) * k, (Y0 - y * S) * k)
d = ImageDraw.Draw(im, 'RGBA')
import glob; f = (glob.glob('/usr/share/fonts/**/*DejaVuSans.ttf', recursive=True) + [None])[0]; F = ImageFont.truetype(f, 17) if f else ImageFont.load_default(17)
for s in m['slabs']:
    d.polygon([M(*p) for p in s['polygon']], fill=(255, 150, 0, 14), outline=(255, 140, 0, 255))
    c = [sum(p[i] for p in s['polygon']) / len(s['polygon']) for i in (0, 1)]; d.text(M(*c), f"{s['id'][2:]} +{s['top']:.2f}", fill=(210, 100, 0, 255), font=F)
for w in m['walls']:
    if w['id'][:2] in ('SK', 'GB', 'CL'): continue
    (x0, y0), (x1, y1) = w['path']; t = w['t'] / 2; H = y0 == y1; a, b = (sorted((x0, x1)) if H else sorted((y0, y1)))
    box = [M(a, y0 + t), M(b, y0 - t)] if H else [M(x0 - t, b), M(x0 + t, a)]
    c = {'aac': (255, 0, 0), 'brick_mon': (200, 0, 160), 'gypsum': (0, 150, 0), 'block': (120, 60, 0)}.get(w['kind'], (255, 0, 255)); d.rectangle([*box[0], *box[1]], fill=c + (90,), outline=c + (255,))
W = {w['id']: w for w in m['walls']}
for o in m['openings']:
    (x0, y0), (x1, y1) = W[o['wall']]['path']; H = y0 == y1; hw = m['opening_types'][o['type']]['w'] / 2; a = o['at']
    if o['type'][0] == 'G': continue
    p, q = ((x0 + a - hw, y0), (x0 + a + hw, y0)) if H else ((x0, y0 + a - hw), (x0, y0 + a + hw))
    d.line([M(*p), M(*q)], fill=(0, 120, 255, 230), width=7); d.text(M((p[0] + q[0]) / 2, (p[1] + q[1]) / 2), o['id'], fill=(0, 60, 255, 255), font=F)
N = {n['id']: n for n in m['nodes']}; SC = {s['id']: s for s in m['sections']}
for q in m['members']:
    n = N[q['i']]; h = .1 if q['type'] == 'column' else .05; d.rectangle([*M(n['x'] - h, n['y'] + h), *M(n['x'] + h, n['y'] - h)], outline=(0, 160, 0, 255) if h == .1 else (0, 170, 200, 255), width=3)
a, b = M(-2, 26), M(61, -2.4); im = im.crop((int(a[0]), int(a[1]), int(b[0]), int(b[1]))); im.save(out); print(im.size)

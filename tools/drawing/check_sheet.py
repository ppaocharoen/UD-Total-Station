"""check_sheet.py — เทียบแผ่นแบบของเรากับต้นฉบับ (inventory จาก learn_sheet.py) แยกตาม role

    python3 check_sheet.py <orig_inv.json> <ours_inv.json> <out_dir> [--zones N] [--roles a,b | --module walls]

--roles / --module: ตรวจเฉพาะ role ของโมดูลที่เพิ่งแก้ (plan/<module>.py ROLES) — จบด้วยบรรทัด VERDICT
เกณฑ์ผ่าน (Earth 6 ธ.ค. 2569): role รูปทรง ขาด/เกิน ≤ 5% · ไม่มีข้อความขาด · ไม่มีค่าระยะขาด/เกิน

ตรวจ 3 ชั้น
 1) สไตล์ต่อ role: ชนิด entity / สี / linetype / lineweight / ความสูงตัวอักษร / ฟอนต์ / hatch
 2) ภาพต่อ role: rasterize ที่ 2 ซม. (= 0.4 มม. ที่ 1:50) ยอมคลาด TOL ซม.
    -> ส่วนที่ต้นฉบับมีแต่เราไม่มี (ขาด) และเรามีแต่ต้นฉบับไม่มี (เกิน) จับกลุ่มเป็นโซน
 3) ข้อความต่อ role: ข้อความที่ต้นฉบับมีแต่เราไม่มี
ผลลัพธ์: report.md, report.json, overlay_all.png, zone_XX.png (แดง=ต้นฉบับ น้ำเงิน=ของเรา ดำ=ตรงกัน)
"""
import json, sys, os, re, collections
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

RES = 0.02      # m / px
TOL = 0.06      # m  ระยะยอมคลาด
MIN_ZONE = 0.25  # m  ความยาวเส้นรวมขั้นต่ำของโซนที่จะรายงาน

GEOM_SKIP = {'frame'}   # ไม่เทียบภาพกรอบแผ่น (มาจากแม่แบบเดียวกัน)
# role ที่เป็นรูปทรงจริงของอาคาร: ต้องตรงตำแหน่ง -> รายงานโซนภาพ
GEOM = {'grid', 'wall', 'wall_hatch', 'wall_mask', 'column', 'column_tie', 'door_window', 'floor_edge',
        'floor_hatch', 'fixture', 'access', 'drain'}
# role ที่เป็นคำอธิบาย: ตำแหน่งวางต่างได้ -> เทียบจำนวนชิ้น/สไตล์/ข้อความ (ภาพดูด้วยรูป role_*.png)

HERE = os.path.dirname(os.path.abspath(__file__))


def pens(ctb=None):
    try:
        sys.path.insert(0, HERE)
        import plotpdf
        return plotpdf.ctb_pens(ctb or plotpdf.CTB)
    except Exception:
        return {}


def pen_counter(recs, P):
    c = collections.Counter()
    for r in recs:
        lw, rgb = P.get(r['color'], (None, None))
        g = '' if not rgb or rgb == (0, 0, 0) else f" เทา{rgb[0]}"
        c[f"{lw if lw is not None else r['lw']}{g}"] += 1
    return dict(c.most_common())


def norm_text(s):
    return re.sub(r'\s+', ' ', s.replace('\\P', ' ')).strip()


def grid_axes(inv):
    xs, ys = {}, {}
    for r in inv['records']:
        if r['role'] == 'grid_tag' and r.get('text', '').strip() and 'bb' in r:
            t = r['text'].strip()
            cx = (r['bb'][0] + r['bb'][2]) / 2
            cy = (r['bb'][1] + r['bb'][3]) / 2
            (xs if t[0].isdigit() else ys)[t] = cx if t[0].isdigit() else cy
    return sorted(xs.items(), key=lambda a: a[1]), sorted(ys.items(), key=lambda a: a[1])


def where(x, y, axes):
    gx, gy = axes
    def near(v, ax):
        if not ax:
            return f'{v:.2f}'
        n, p = min(ax, key=lambda a: abs(a[1] - v))
        d = v - p
        return n if abs(d) < 0.15 else f"{n}{'+' if d > 0 else '−'}{abs(d):.2f}"
    return f"{near(x, gx)}/{near(y, gy)} ({x:.2f},{y:.2f})"


class Raster:
    def __init__(self, box):
        self.x0, self.y0, self.x1, self.y1 = box
        self.W = int((self.x1 - self.x0) / RES) + 1
        self.H = int((self.y1 - self.y0) / RES) + 1

    def px(self, p):
        return ((p[0] - self.x0) / RES, (self.y1 - p[1]) / RES)

    def draw(self, recs):
        im = Image.new('1', (self.W, self.H), 0)
        d = ImageDraw.Draw(im)
        for r in recs:
            if r['type'] in ('WIPEOUT',) or (r['type'] == 'HATCH' and r.get('solid')):
                pls = r.get('pl', [])   # ขอบเท่านั้น
            else:
                pls = r.get('pl', [])
            for pl in pls + r.get('pat', []):
                if len(pl) >= 2:
                    d.line([self.px(p) for p in pl], fill=1, width=1)
        return np.array(im, dtype=bool)


def _segs(recs, box, role, pat_roles):
    import matplotlib
    x0, y0, x1, y1 = box
    hi, lo = [], []
    for r in recs:
        bb = r.get('bb')
        if not bb or bb[2] < x0 or bb[0] > x1 or bb[3] < y0 or bb[1] > y1 or r['role'] == 'frame':
            continue
        pls = list(r.get('pl', []))
        if r['role'] in pat_roles:
            pls += r.get('pat', [])
        (hi if r['role'] == role else lo).extend(pl for pl in pls if len(pl) >= 2)
    return hi, lo


def side_by_side(RO, RU, zbox, role, fn, title, margin=0.6):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from matplotlib.collections import LineCollection
    box = (zbox[0] - margin, zbox[1] - margin, zbox[2] + margin, zbox[3] + margin)
    w, h = box[2] - box[0], box[3] - box[1]
    W = 7.0
    fig, axs = plt.subplots(1, 2, figsize=(2 * W, max(2.5, W * h / w) + .4))
    pat = {role, 'wall_hatch'}
    for ax, recs, col, lab in ((axs[0], RO, '#c81e1e', 'ORIGINAL'), (axs[1], RU, '#1e50dc', 'OURS')):
        hi, lo = _segs(recs, box, role, pat)
        ax.add_collection(LineCollection(lo, colors='#9a9a9a', linewidths=.4))
        ax.add_collection(LineCollection(hi, colors=col, linewidths=1.0))
        ax.set_xlim(box[0], box[2]); ax.set_ylim(box[1], box[3]); ax.set_aspect('equal')
        ax.set_xticks([]); ax.set_yticks([])
        ax.add_patch(plt.Rectangle((zbox[0], zbox[1]), zbox[2] - zbox[0], zbox[3] - zbox[1], fill=False,
                                   ec='orange', lw=.8, ls='--'))
        ax.set_title(lab, fontsize=9)
    fig.suptitle(title, fontsize=9)
    fig.tight_layout()
    fig.savefig(fn, dpi=110)
    plt.close(fig)


def stats_diff(so, su):
    out = []
    def top(d, n=4):
        return ', '.join(f'{k}×{v}' for k, v in list(d.items())[:n])
    for key, label in (('types', 'ชนิด'), ('pens', 'ปากกา (มม./เทา)'), ('colors', 'สี'), ('lts', 'linetype'),
                       ('heights', 'ความสูงตัวอักษร'), ('fonts', 'ฟอนต์'), ('hatch', 'hatch')):
        a, b = so.get(key) or {}, su.get(key) or {}
        if set(a) != set(b):
            out.append(f"{label}: ต้นฉบับ [{top(a)}] / เรา [{top(b)}]")
    return out


def main():
    fo, fu, od = sys.argv[1:4]
    nz = int(sys.argv[sys.argv.index('--zones') + 1]) if '--zones' in sys.argv else 30
    os.makedirs(od, exist_ok=True)
    O, U = json.load(open(fo, encoding='utf-8')), json.load(open(fu, encoding='utf-8'))
    axes = grid_axes(O)
    roles = sorted(set(O['summary']) | set(U['summary']))
    only = None
    if '--roles' in sys.argv: only = set(sys.argv[sys.argv.index('--roles') + 1].split(','))
    if '--module' in sys.argv:
        import importlib; sys.path.insert(0, HERE)
        only = set(importlib.import_module(next(f'{pk}.{nm}' for nm in [sys.argv[sys.argv.index('--module') + 1]] for pk in ('plan', 'common', 'roof') if os.path.exists(os.path.join(HERE, pk, nm + '.py')))).ROLES)
    if only is not None: roles = [r for r in roles if r in only] + sorted(only - set(roles))
    bbs = [s['bb'] for s in list(O['summary'].values()) + list(U['summary'].values()) if s.get('bb')]
    box = (min(b[0] for b in bbs) - .2, min(b[1] for b in bbs) - .2,
           max(b[2] for b in bbs) + .2, max(b[3] for b in bbs) + .2)
    R = Raster(box)
    k = max(1, int(round(TOL / RES)))
    st = ndimage.generate_binary_structure(2, 1)

    P = pens()
    for inv in (O, U):
        by = collections.defaultdict(list)
        for r in inv['records']:
            by[r['role']].append(r)
        for role, rs in by.items():
            inv['summary'][role]['pens'] = pen_counter(rs, P)
    rep = dict(roles={}, zones=[])
    allO = np.zeros((R.H, R.W), bool)
    allU = np.zeros((R.H, R.W), bool)
    zones = []
    for role in roles:
        so, su = O['summary'].get(role), U['summary'].get(role)
        if not so and not su: continue
        ent = dict(orig_n=so['n'] if so else 0, ours_n=su['n'] if su else 0,
                   orig_inst=so.get('inst', 0) if so else 0, ours_inst=su.get('inst', 0) if su else 0)
        if (so or {}).get('meas') or (su or {}).get('meas'):
            mo_, mu_ = collections.Counter(so.get('meas', {}) if so else {}), collections.Counter(su.get('meas', {}) if su else {})
            ent['dim_missing'] = sorted((mo_ - mu_).elements(), key=float)
            ent['dim_extra'] = sorted((mu_ - mo_).elements(), key=float)
        if so and su:
            ent['style'] = stats_diff(so, su)
        elif so:
            ent['style'] = ['ไม่มี role นี้ในแบบของเราเลย']
        else:
            ent['style'] = ['เรามี แต่ต้นฉบับไม่มี role นี้']
        # ข้อความ
        to = collections.Counter(norm_text(t) for t in (so or {}).get('texts', []))
        tu = collections.Counter(norm_text(t) for t in (su or {}).get('texts', []))
        ent['text_missing'] = sorted((to - tu).elements())
        ent['text_extra'] = sorted((tu - to).elements())
        # ภาพ
        if role not in GEOM_SKIP:
            ro = [r for r in O['records'] if r['role'] == role]
            ru = [r for r in U['records'] if r['role'] == role]
            mo, mu = R.draw(ro), R.draw(ru)
            allO |= mo
            allU |= mu
            do = ndimage.binary_dilation(mo, st, iterations=k)
            du = ndimage.binary_dilation(mu, st, iterations=k)
            miss = mo & ~du
            extra = mu & ~do
            ino, inu = int(mo.sum()), int(mu.sum())
            ent['ink_orig_m'] = round(ino * RES, 2)
            ent['ink_ours_m'] = round(inu * RES, 2)
            ent['missing_pct'] = round(100 * miss.sum() / ino, 1) if ino else None
            ent['extra_pct'] = round(100 * extra.sum() / inu, 1) if inu else None
            for kind, m in (('ขาด', miss), ('เกิน', extra)):
                if role not in GEOM or not m.any():
                    continue
                lab, n = ndimage.label(ndimage.binary_dilation(m, st, iterations=8))
                for i, sl in enumerate(ndimage.find_objects(lab), 1):
                    part = m[sl] & (lab[sl] == i)
                    L = part.sum() * RES
                    if L < MIN_ZONE:
                        continue
                    y0, y1 = sl[0].start, sl[0].stop
                    x0, x1 = sl[1].start, sl[1].stop
                    bx = [R.x0 + x0 * RES, R.y1 - y1 * RES, R.x0 + x1 * RES, R.y1 - y0 * RES]
                    zones.append(dict(role=role, kind=kind, len_m=round(L, 2),
                                      box=[round(v, 2) for v in bx],
                                      at=where((bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2, axes)))
        rep['roles'][role] = ent
        bbs_r = [x['bb'] for x in (so, su) if x and x.get('bb')]
        if bbs_r:
            rb = [min(b[0] for b in bbs_r), min(b[1] for b in bbs_r), max(b[2] for b in bbs_r), max(b[3] for b in bbs_r)]
            side_by_side(O['records'], U['records'], rb, role, os.path.join(od, f'role_{role}.png'),
                         f"role {role}: orig {ent['orig_n']} ent / ours {ent['ours_n']} ent", margin=0.3)
    zones.sort(key=lambda z: -z['len_m'])
    rep['zones'] = zones

    # ภาพรวม
    def overlay(mo, mu, sl=None):
        if sl is not None:
            mo, mu = mo[sl], mu[sl]
        img = np.full(mo.shape + (3,), 255, np.uint8)
        do = ndimage.binary_dilation(mo, st, iterations=1)
        du = ndimage.binary_dilation(mu, st, iterations=1)
        img[do & ~du] = (220, 30, 30)
        img[du & ~do] = (30, 80, 220)
        img[do & du] = (0, 0, 0)
        return Image.fromarray(img)
    overlay(allO, allU).save(os.path.join(od, 'overlay_all.png'))
    for i, z in enumerate(zones[:nz]):
        z['img'] = f'zone_{i + 1:02d}.png'
        side_by_side(O['records'], U['records'], z['box'], z['role'], os.path.join(od, z['img']),
                     f"#{i + 1} {z['role']} {'MISSING' if z['kind'] == 'ขาด' else 'EXTRA'} {z['len_m']} m @ {z['at']}")

    json.dump(rep, open(os.path.join(od, 'report.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    L = ['# ผลเทียบแผ่นกับต้นฉบับ', '', f'ต้นฉบับ: {O["source"]}  ', f'ของเรา: {U["source"]}', '',
         '## ต่อ role', '', '| role | ชนิด | ชิ้น(บล็อก) ต้น/เรา | entity ต้น/เรา | เส้น ต้น/เรา (ม.) | ขาด % | เกิน % |',
         '|---|---|---|---|---|---|---|']
    for role, e in rep['roles'].items():
        L.append(f"| {role} | {'รูปทรง' if role in GEOM else 'คำอธิบาย'} | {e['orig_inst']}/{e['ours_inst']} "
                 f"| {e['orig_n']}/{e['ours_n']} | {e.get('ink_orig_m', '-')}/{e.get('ink_ours_m', '-')} "
                 f"| {e.get('missing_pct', '-')} | {e.get('extra_pct', '-')} |")
    L += ['', '## ค่าระยะ (DIMENSION) ที่ต่าง', '']
    for role, e in rep['roles'].items():
        if e.get('dim_missing') or e.get('dim_extra'):
            L.append(f"- **{role}** ต้นฉบับมีแต่เราไม่มี: {', '.join(e.get('dim_missing', []))}")
            L.append(f"- **{role}** เรามีแต่ต้นฉบับไม่มี: {', '.join(e.get('dim_extra', []))}")
    L += ['', '## สไตล์ที่ต่าง', '']
    for role, e in rep['roles'].items():
        for s in e['style']:
            L.append(f'- **{role}** — {s}')
    L += ['', '## ข้อความ', '']
    for role, e in rep['roles'].items():
        if e['text_missing']:
            L.append(f"- **{role}** ขาด: " + ' | '.join(e['text_missing'][:30]))
        if e['text_extra']:
            L.append(f"- **{role}** เกิน: " + ' | '.join(e['text_extra'][:30]))
    L += ['', f'## โซนภาพที่ต่าง (ยอมคลาด {TOL * 100:.0f} ซม., เรียงตามความยาวเส้น)', '',
          '| # | role | ชนิด | ยาว (ม.) | ตำแหน่ง (กริด) | รูป |', '|---|---|---|---|---|---|']
    for i, z in enumerate(zones):
        L.append(f"| {i + 1} | {z['role']} | {z['kind']} | {z['len_m']} | {z['at']} | {z.get('img', '')} |")
    open(os.path.join(od, 'report.md'), 'w', encoding='utf-8').write('\n'.join(L) + '\n')
    print('\n'.join(L[:60]))
    print(f'... zones={len(zones)}')
    bad = []
    for role, e in rep['roles'].items():
        if role in GEOM and ((e.get('missing_pct') or 0) > 5 or (e.get('extra_pct') or 0) > 5): bad.append(f"{role} ขาด {e.get('missing_pct')}% เกิน {e.get('extra_pct')}%")
        if e['text_missing']: bad.append(f"{role} ข้อความขาด {len(e['text_missing'])}")
        if e.get('dim_missing') or e.get('dim_extra'): bad.append(f"{role} ระยะขาด {len(e.get('dim_missing', []))} เกิน {len(e.get('dim_extra', []))}")
    rep['verdict'] = bad
    json.dump(rep, open(os.path.join(od, 'report.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('VERDICT:', 'ผ่าน' if not bad else 'ไม่ผ่าน — ' + ' · '.join(bad))


if __name__ == '__main__':
    main()

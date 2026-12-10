"""learn_sheet.py — สำรวจแผ่นแบบ (inventory) แยกตามบทบาท (role)

ใช้ได้ทั้งกับแบบต้นฉบับของหน่วยงาน และแบบที่เราเขียนเอง เพื่อให้ check_sheet.py เทียบกันได้

    python3 learn_sheet.py <file.dxf> <roles.json> <out_inventory.json> [--sheet A.3.01]

roles.json:
  {
    "region": [x0, y0, x1, y1],      # กรอบแผ่นในพิกัด model (null = ทั้งหมด)
    "origin": [ox, oy],               # จุดกริด 1/A  -> พิกัดในผลลัพธ์เป็นแบบ local (เมตร)
    "ignore_layers": [...],
    "block_roles": {"ชื่อบล็อก": "role"},   # บล็อกตรงชื่อ (ชั้นใดก็ได้) -> ทุกอย่างข้างในเป็น role นี้
    "direct_block_roles": {"ชื่อบล็อก": "role" | {"role": .., "layers": [..]}},   # เฉพาะ entity ที่อยู่ในบล็อกนี้ชั้นในสุด (บล็อกห่อแผ่น เช่น M PLAN)
    "zones": [{"role": "legend", "box": [x0,y0,x1,y1], "layers": [...]}],  # พิกัด local, layers ไม่ใส่ = ทุกชั้น
    "layer_roles": {"layer": "role"},
    "default_role": "misc"
  }

ผลลัพธ์: ทุก primitive ถูกแตกจากบล็อกซ้อนจนสุด พร้อมสี/linetype/ความหนาที่ resolve แล้ว
ข้อความพร้อมความสูง/สไตล์ และเส้น polyline (เมตร local) สำหรับเทียบภาพใน check_sheet.py
"""
import json, sys, collections
import ezdxf
from ezdxf import bbox, path as zpath

FLAT_TOL = 0.005  # m


def load(fn):
    return json.load(open(fn, encoding='utf-8'))


class Learner:
    def __init__(self, doc, cfg):
        self.doc, self.cfg = doc, cfg
        self.ox, self.oy = cfg.get('origin') or (0, 0)
        self.recs = []
        self.ign = set(cfg.get('ignore_layers', []))
        self.lay_role = cfg.get('layer_roles', {})
        self.blk_role = cfg.get('block_roles', {})
        self.dblk_role = cfg.get('direct_block_roles', {})   # ตรงเฉพาะบล็อกชั้นในสุด (ไม่ใช่บล็อกที่ห่อทั้งแผ่น)
        self.zones = cfg.get('zones', [])
        self.default = cfg.get('default_role', 'misc')
        self.iids = []      # id ของ INSERT แต่ละชั้นที่กำลังเดินอยู่ (ขนานกับ chain)
        self.nid = 0

    # ---------- resolve attributes ----------
    def layer(self, name):
        try:
            return self.doc.layers.get(name)
        except Exception:
            return None

    def eff(self, e, ctx):
        """ctx = dict(layer, color, lt, lw) ของ INSERT แม่ (ใช้กับชั้น 0 / BYBLOCK)"""
        lay = e.dxf.get('layer', '0')
        if lay == '0' and ctx:
            lay = ctx['layer']
        L = self.layer(lay)
        c = e.dxf.get('color', 256)
        tc = e.dxf.get('true_color', None)
        if c == 256:
            c = L.color if L else 7
        elif c == 0:
            c = ctx['color'] if ctx else 7
        lt = e.dxf.get('linetype', 'BYLAYER')
        if lt.upper() == 'BYLAYER':
            lt = L.dxf.linetype if L else 'Continuous'
        elif lt.upper() == 'BYBLOCK':
            lt = ctx['lt'] if ctx else 'Continuous'
        lw = e.dxf.get('lineweight', -1)
        if lw == -1:
            lw = L.dxf.get('lineweight', -3) if L else -3
        elif lw == -2:
            lw = ctx['lw'] if ctx else -3
        return dict(layer=lay, color=abs(c), true_color=tc, lt=lt, lw=lw,
                    plot=(L.dxf.get('plot', 1) if L else 1),
                    off=(L.is_off() or L.is_frozen()) if L else False)

    # ---------- role ----------
    def role_of(self, a, chain, pts, etype=None):
        if chain and chain[-1] in self.dblk_role and not any(b in self.blk_role for b in chain):
            d = self.dblk_role[chain[-1]]
            if isinstance(d, str): return d
            if not d.get('layers') or a['layer'] in d['layers']: return d['role']
        for b in chain:
            if b in self.blk_role:
                return self.blk_role[b]
        if pts:
            cx = sum(p[0] for p in pts) / len(pts)
            cy = sum(p[1] for p in pts) / len(pts)
            for z in self.zones:
                x0, y0, x1, y1 = z['box']
                if x0 <= cx <= x1 and y0 <= cy <= y1 and \
                        (not z.get('layers') or a['layer'] in z['layers']) and \
                        (not z.get('types') or etype in z['types']):
                    return z['role']
        return self.lay_role.get(a['layer'], self.default)

    # ---------- geometry ----------
    def loc(self, x, y):
        return (round(x - self.ox, 4), round(y - self.oy, 4))

    def polylines(self, e):
        t = e.dxftype()
        out = []
        try:
            if t == 'HATCH':
                for p in zpath.from_hatch(e):
                    out.append([self.loc(v.x, v.y) for v in p.flattening(FLAT_TOL)])
            elif t in ('LINE', 'LWPOLYLINE', 'POLYLINE', 'ARC', 'CIRCLE', 'ELLIPSE', 'SPLINE',
                       'SOLID', 'TRACE', '3DFACE'):
                p = zpath.make_path(e)
                for sp in (p.sub_paths() if p.has_sub_paths else [p]):
                    out.append([self.loc(v.x, v.y) for v in sp.flattening(FLAT_TOL)])
            elif t in ('WIPEOUT', 'IMAGE'):
                out.append([self.loc(v.x, v.y) for v in e.boundary_path_wcs()])
        except Exception:
            pass
        return [pl for pl in out if len(pl) >= 2]

    def text_box(self, e):
        try:
            b = bbox.extents([e])
            if b.has_data:
                x0, y0 = self.loc(b.extmin.x, b.extmin.y)
                x1, y1 = self.loc(b.extmax.x, b.extmax.y)
                return [(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)]
        except Exception:
            pass
        ins = e.dxf.get('insert')
        return [self.loc(ins.x, ins.y)] * 2 if ins else []

    # ---------- walk ----------
    def add(self, e, ctx, chain, extra=None):
        a = self.eff(e, ctx)
        if a['layer'] in self.ign or a['off'] or not a['plot']:
            return
        t = e.dxftype()
        r = dict(type=t, layer=a['layer'], color=a['color'], lt=a['lt'], lw=a['lw'],
                 blocks=list(chain), iid=list(self.iids))
        if a['true_color'] is not None:
            r['true_color'] = a['true_color']
        if t in ('TEXT', 'ATTRIB', 'MTEXT'):
            r['text'] = e.plain_text() if t == 'MTEXT' else e.dxf.get('text', '')
            r['h'] = round(e.dxf.get('char_height' if t == 'MTEXT' else 'height', 0), 4)
            r['style'] = e.dxf.get('style', 'Standard')
            try:
                r['font'] = self.doc.styles.get(r['style']).dxf.font
            except Exception:
                pass
            r['wf'] = round(e.dxf.get('width', 1.0), 3) if t != 'MTEXT' else 1.0
            r['rot'] = round(e.dxf.get('rotation', 0), 1)
            r['pl'] = [self.text_box(e)]
        elif t == 'DIMENSION':
            r['dimstyle'] = e.dxf.get('dimstyle', '')
            try:
                r['meas'] = round(e.get_measurement(), 4)
            except Exception:
                pass
            r['pl'] = []
            self.nid += 1
            r['dim_id'] = self.nid
            try:
                sub = list(e.virtual_entities())
            except Exception:
                sub = []
            c2 = dict(layer=a['layer'], color=a['color'], lt=a['lt'], lw=a['lw'])
            for v in sub:
                self.add(v, c2, chain + ['*DIM'], extra={'part_of': 'DIMENSION', 'dim_id': r['dim_id']})
        elif t == 'LEADER':
            r['pl'] = [[self.loc(v[0], v[1]) for v in e.vertices]]
            r['dimstyle'] = e.dxf.get('dimstyle', '')
        elif t == 'HATCH':
            r['pattern'] = e.dxf.pattern_name
            r['pscale'] = round(e.dxf.get('pattern_scale', 1), 4)
            r['solid'] = bool(e.dxf.solid_fill)
            r['pl'] = self.polylines(e)
            if not r['solid']:
                try:
                    from ezdxf.render import hatching
                    pat = []
                    for a_, b_ in hatching.hatch_entity(e):
                        pat.append([self.loc(a_.x, a_.y), self.loc(b_.x, b_.y)])
                        if len(pat) > 20000:
                            break
                    r['pat'] = pat
                except Exception:
                    pass
        else:
            r['pl'] = self.polylines(e)
        if extra:
            r.update(extra)
        pts = [p for pl in r.get('pl', []) for p in pl]
        r['role'] = self.role_of(a, chain, pts, t)
        if pts:
            xs = [p[0] for p in pts]
            ys = [p[1] for p in pts]
            r['bb'] = [round(min(xs), 3), round(min(ys), 3), round(max(xs), 3), round(max(ys), 3)]
        self.recs.append(r)

    def walk(self, ents, ctx, chain, depth=0):
        for e in ents:
            t = e.dxftype()
            if t == 'INSERT' and depth < 8:
                a = self.eff(e, ctx)
                if a['layer'] in self.ign or a['off']:
                    continue
                c2 = dict(layer=a['layer'], color=a['color'], lt=a['lt'], lw=a['lw'])
                ch = chain + [e.dxf.name]
                self.nid += 1
                self.iids.append(self.nid)
                for at in e.attribs:
                    self.add(at, c2, ch)
                try:
                    sub = list(e.virtual_entities())
                except Exception:
                    sub = []
                self.walk(sub, c2, ch, depth + 1)
                self.iids.pop()
            elif t == 'MLINE':
                try:
                    sub = list(e.virtual_entities())
                except Exception:
                    sub = []
                a = self.eff(e, ctx)
                self.nid += 1
                self.iids.append(self.nid)
                self.walk(sub, dict(layer=a['layer'], color=a['color'], lt=a['lt'], lw=a['lw']),
                          chain + ['*MLINE'], depth + 1)
                self.iids.pop()
            elif t == 'ATTDEF':
                continue
            else:
                self.add(e, ctx, chain)

    def run(self):
        msp = self.doc.modelspace()
        reg = self.cfg.get('region')
        cache = bbox.Cache()
        sel = []
        for e in msp:
            if reg:
                try:
                    b = bbox.extents([e], cache=cache)
                except Exception:
                    continue
                if not b.has_data:
                    continue
                if not (b.extmin.x > reg[0] - .5 and b.extmax.x < reg[2] + .5 and
                        b.extmin.y > reg[1] - .5 and b.extmax.y < reg[3] + .5):
                    continue
            sel.append(e)
        self.walk(sel, None, [])
        return self.recs


def summarize(recs, blk_role=None):
    blk_role = blk_role or {}
    S = collections.OrderedDict()
    C = collections.Counter
    for r in sorted(recs, key=lambda r: r['role']):
        s = S.setdefault(r['role'], dict(n=0, types=C(), layers=C(), colors=C(), lts=C(), lws=C(),
                                         heights=C(), fonts=C(), blocks=C(), hatch=C(),
                                         texts=[], bb=None, inst=set(), meas=C()))
        s['n'] += 1
        s['types'][r['type']] += 1
        s['layers'][r['layer']] += 1
        s['colors'][str(r['color'])] += 1
        s['lts'][r['lt']] += 1
        s['lws'][str(r['lw'])] += 1
        if 'h' in r:
            s['heights'][str(r['h'])] += 1
            s['fonts'][r.get('font') or r.get('style')] += 1
            if r['text'].strip():
                s['texts'].append(r['text'].strip())
        if r['blocks']:
            s['blocks'][r['blocks'][0]] += 1
        for b, i in zip(r['blocks'], r['iid']):
            if blk_role.get(b) == r['role']:
                s['inst'].add(i)
                break
        if r['type'] == 'DIMENSION' and 'meas' in r:
            s['meas'][str(round(r['meas'], 3))] += 1
        if r['type'] == 'HATCH':
            s['hatch'][f"{r['pattern']}@{r['pscale']}"] += 1
        if 'bb' in r:
            b = s['bb']
            s['bb'] = r['bb'][:] if b is None else [min(b[0], r['bb'][0]), min(b[1], r['bb'][1]),
                                                     max(b[2], r['bb'][2]), max(b[3], r['bb'][3])]
    for s in S.values():
        s['inst'] = len(s['inst'])
    return {k: {kk: (dict(v.most_common()) if isinstance(v, C) else v) for kk, v in s.items()}
            for k, s in S.items()}


def learn(fn, cfg):
    doc = ezdxf.readfile(fn)
    recs = Learner(doc, cfg).run()
    return dict(source=fn, origin=cfg.get('origin'), summary=summarize(recs, cfg.get('block_roles')), records=recs)


def main():
    fn, cfgfn, outfn = sys.argv[1:4]
    cfg = load(cfgfn)
    if '--sheet' in sys.argv:   # ค่าเฉพาะแผ่น: "sheets": {"A.3": {"zones": [...], "layer_roles": {...}}} (คีย์ = ขึ้นต้นเลขแผ่น)
        sh = sys.argv[sys.argv.index('--sheet') + 1]
        for pre, ov in (cfg.get('sheets') or {}).items():
            if sh.startswith(pre):
                for k, v in ov.items():
                    cfg[k] = {**cfg.get(k, {}), **v} if isinstance(v, dict) else v
    inv = learn(fn, cfg)
    json.dump(inv, open(outfn, 'w', encoding='utf-8'), ensure_ascii=False)
    for k, s in inv['summary'].items():
        print(f"{k:12s} n={s['n']:5d} L={list(s['layers'])[:4]} c={s['colors']} lt={list(s['lts'])} "
              f"lw={s['lws']}" + (f" h={s['heights']}" if s['heights'] else '') +
              (f" hatch={s['hatch']}" if s['hatch'] else ''))


if __name__ == '__main__':
    main()

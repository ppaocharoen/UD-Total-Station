"""ก้อน 2c (Earth 6 ธ.ค. 2569): สกัดบล็อกสัญลักษณ์ + สุขภัณฑ์ จาก DXF ต้นฉบับห้องน้ำ ท12 ของหน่วยงาน
→ ud_symbols.dxf/.json (แนวตัด ทิศมองรูปด้าน ป้ายห้อง ป้ายผนัง) + ud_fixtures.dxf/.json (WC UR อ่าง)

ใช้: python3 make_t12style.py "<WIP ห้องน้ำ 1 ล้าน  10.10.68REV.dxf>" [โฟลเดอร์ _claude_kb/drawing]
  สุขภัณฑ์ (มียี่ห้อ) เขียนเป็น ud_fixtures_t12.dxf/.json ในโฟลเดอร์ที่ 2 (ไม่ใส่ = ไม่เขียน) — Earth 6 ธ.ค. 2569: ไม่เก็บใน repo สาธารณะ
  ตอนเขียนแบบ: UD_KB_DRAWING=<โฟลเดอร์นั้น> python3 drawdxf.py ...

กติกาที่ทำให้บล็อก
- ขนาดตามต้นฉบับ (วาดที่ 1:100 · วางสเกล = มาตราส่วน/100 เหมือนกรอบ)
- เลเยอร์ในบล็อก = 0 · สีตามต้นฉบับ (BYLAYER บนเลเยอร์อื่น → สีเลเยอร์นั้น · บนเลเยอร์ 0 → BYBLOCK) · ชนิดเส้น Continuous
- บล็อกซ้อน (แรเงาที่ระเบิดแล้ว *X..) แตกเข้าบล็อกแม่ (สี BYBLOCK ในบล็อกซ้อน → สีของ INSERT ซ้อน)
- ตัดของบน DEFPOINTS ทิ้ง · WIPEOUT วางก่อนเส้นอื่น (บังเส้นกระเบื้องข้างใต้ ไม่บังสัญลักษณ์ของตัวเอง)
- ข้อความที่ต้องเปลี่ยนต่อแผ่น → ATTDEF (ชื่อแท็กภาษาอังกฤษ)
"""
import sys, os, json, math
import ezdxf
from ezdxf.math import Matrix44, Vec3
from ezdxf import bbox

HERE = os.path.dirname(os.path.abspath(__file__))
WC = 'COTTO Toilet Two Piece S-Trap Boom C13445 - C13445-3036761-ระดับพื้นชั้นที่ 1'


def main(src_path, kb=None):
    src = ezdxf.readfile(src_path)
    lay = {l.dxf.name: l.color for l in src.layers}

    def mk():
        d = ezdxf.new('R2010', setup=True); d.units = 6
        if 'Cordia' not in d.styles: d.styles.add('Cordia', font='cordia.shx')
        return d

    def flat(bname, M=Matrix44(), parent_color=None, depth=0):
        """คืนเอนทิตีในบล็อก (แตกบล็อกซ้อน) ที่แปลงพิกัดด้วย M แล้ว · สีแก้ตามกติกา"""
        out = []
        for e in src.blocks.get(bname):
            if e.dxf.layer.upper() == 'DEFPOINTS': continue
            if e.dxftype() == 'INSERT' and depth < 4:
                c = e.dxf.get('color', 256); c = lay.get(e.dxf.layer, 7) if c == 256 and e.dxf.layer != '0' else c
                out += flat(e.dxf.name, e.matrix44() @ M, c if c not in (0, 256) else parent_color, depth + 1); continue
            if e.dxftype() in ('TEXT', 'ATTDEF'):
                out.append(('T', e, M)); continue
            try: v = e.copy(); v.transform(M)
            except Exception as ex: print('skip', e.dxftype(), ex); continue
            c = e.dxf.get('color', 256)
            if c == 256: c = 0 if e.dxf.layer == '0' else lay.get(e.dxf.layer, 7)
            if c == 0 and parent_color is not None: c = parent_color
            v.dxf.color = c; v.dxf.layer = '0'; v.dxf.linetype = 'BYBLOCK' if c == 0 else 'Continuous'
            out.append(('E', v, M))
        return out

    def put(doc, name, items, attdefs=(), texts=()):
        b = doc.blocks.new(name)
        es = [v for k, v, _ in items if k == 'E']
        for v in sorted(es, key=lambda v: v.dxftype() != 'WIPEOUT'):   # WIPEOUT ก่อน
            b.add_entity(v)
        for tag, at, h, color, align in attdefs:
            a = b.add_attdef(tag, at, dxfattribs={'height': h, 'style': 'Cordia', 'color': color, 'layer': '0'})
            a.set_placement(at, align=ezdxf.enums.TextEntityAlignment[align])
        for txt, at, h, color in texts:
            b.add_text(txt, height=h, dxfattribs={'style': 'Cordia', 'color': color, 'layer': '0'}).set_placement(at, align=ezdxf.enums.TextEntityAlignment.CENTER)
        return b

    T = lambda dx, dy: Matrix44.translate(dx, dy, 0)
    R = lambda deg: Matrix44.z_rotate(math.radians(deg))
    meta = {}

    # ---------- สัญลักษณ์ ----------
    sym = mk()
    # หัวแนวตัด: sec_sym_h (ปีกชี้ +Y · ขีดซ้าย/ขวา) → จุดเดิม = ศูนย์วงกลม · วางหมุนตามทิศมอง (ตัวอักษรตั้งตรงเสมอ — วาง ATTRIB เอง)
    c = next(e for e in src.blocks.get('sec_sym_h') if e.dxftype() == 'CIRCLE'); cx, cy = c.dxf.center.x, c.dxf.center.y
    put(sym, 'UD-SEC-HEAD', flat('sec_sym_h', T(-cx, -cy)),
        attdefs=[('ID', (0, 148.4383591049286 - cy), 0.31, 3, 'MIDDLE_CENTER'), ('SHEET', (0, 147.9823591049448 - cy), 0.19, 2, 'MIDDLE_CENTER')])
    cv = next(e for e in src.blocks.get('sec_sym_V') if e.dxftype() == 'CIRCLE'); vx, vy = cv.dxf.center.x, cv.dxf.center.y
    put(sym, 'UD-SEC-V', flat('sec_sym_V', T(-vx, -vy)),
        attdefs=[('ID', (0, 148.4383591049286 - cy), 0.31, 3, 'MIDDLE_CENTER'), ('SHEET', (0, 147.9823591049448 - cy), 0.19, 2, 'MIDDLE_CENTER')])
    meta['UD-SEC-V'] = dict(src='sec_sym_V', r=round(cv.dxf.radius, 3), note='แนวตัดแนวตั้ง: ปีกชี้ +X · มองไป −X ใช้ xscale ติดลบ (ATTRIB วางเอง ไม่กลับด้าน) · เส้นแบ่งในวงกลมแนวนอนเสมอ')
    meta['UD-SEC-HEAD'] = dict(src='sec_sym_h', r=round(c.dxf.radius, 3), stub=0.836, wing=0.781,
                               attr={'ID': [0, round(148.4383591049286 - cy, 4)], 'SHEET': [0, round(147.9823591049448 - cy, 4)]},
                               note='แนวตัดแนวนอน: ปีกชี้ +Y = ทิศมอง · มองไป −Y ใช้ yscale ติดลบ · ATTRIB วางเอง หมุน 0 · สีวงกลม BYBLOCK → INSERT สี 5 (0.50) ตามต้นฉบับ')
    # ปลายท้าย: ขีด + ธงครึ่งลูกศรแรเงา (A$C2d219b25) · +Y = ทิศมอง · ธงอยู่ด้าน +X (หันเข้าหัวแนวตัด)
    put(sym, 'UD-SEC-END', flat('A$C2d219b25'))
    meta['UD-SEC-END'] = dict(src='A$C2d219b25', len=1.165, note='+Y = ทิศมอง · ธงด้าน +x ให้หันเข้าหาหัวแนวตัด (xscale ติดลบเมื่อจำเป็น)')
    # ทิศทางการมองรูปด้าน (A$C6F4C747D): ศูนย์กลางกากบาท = (1.629, 2.054) · หกเหลี่ยม บน/ล่าง/ซ้าย/ขวา = ตำแหน่งผู้มอง
    ox, oy = 1.629058643069583, 2.054
    items = flat('A$C6F4C747D', T(-ox, -oy))
    hexes = {'T': (0, 0.89), 'B': (0, -0.889), 'L': (-0.898, 0), 'R': (0.9, 0)}
    att = []; title = []
    for k, e, M in items:
        if k != 'T': continue
        p = e.dxf.align_point if e.dxf.halign else e.dxf.insert; p = Vec3(p.x - ox, p.y - oy)
        t = e.dxf.text
        # สีตามต้นฉบับ (ก้อนแนวตัด 6 ธ.ค. 2569): ชื่อ/เลขแผ่น BYBLOCK (INSERT สี 2) · เลขรูปด้าน BYLAYER ชั้น A-TEXT-TITL = สี 3
        col = e.dxf.get('color', 256); col = lay.get(e.dxf.layer, 7) if col == 256 else col
        if t.startswith('ทิศ'): title.append((t, (p.x, p.y), e.dxf.height, col)); continue
        side = min(hexes, key=lambda s_: (hexes[s_][0] - p.x) ** 2 + (hexes[s_][1] - p.y) ** 2)
        tag = ('N' if len(t) == 1 else 'S') + side
        att.append((tag, (p.x, p.y), e.dxf.height, col, 'CENTER'))
    put(sym, 'UD-ELEV-KEY', items, attdefs=att, texts=[(t, p, h, c_) for t, p, h, c_ in title])
    meta['UD-ELEV-KEY'] = dict(src='A$C6F4C747D', hex=hexes, note='N?/S? = เลขรูปด้าน/เลขแผ่น ของหกเหลี่ยม T B L R (หกเหลี่ยม = ฝั่งผู้มอง) · ต้นฉบับวางสเกล 0.45 ที่ 1:50 (= มาตราส่วน × 9/1000) INSERT สี 2')
    # หัวกริด (A$C15B253FF ใน main Grid · ต้นฉบับวางสเกล 0.3605 ที่ 1:50) → ขนาดที่ 1:100 · (0,0) = ปลายขีดสั้นฝั่งเส้นกริด วงกลมทาง +Y
    G = Matrix44.translate(-0.5159966707815329, 0, 0) @ Matrix44.scale(0.3604651162790594 * 2)
    put(sym, 'UD-GRID-TAG', flat('A$C15B253FF', G), attdefs=[('N', (0, 0.946 * 0.72093), 0.31, 5, 'MIDDLE_CENTER')])
    meta['UD-GRID-TAG'] = dict(src='A$C15B253FF', r=round(0.516 * 0.72093, 4), center=round(0.946 * 0.72093, 4), tick=round(0.43 * 0.72093, 4),
                               note='วงกลม/ขีดสี 11 · ชื่อกริด ATTRIB สี 5 สูง 0.31 (ที่ 1:100) วางเองตั้งตรง · หมุน 90 = หัวกริดด้านซ้าย')
    # ป้ายห้อง (A$C70C402D3): กรอบ F | ระดับ | (C) + ชื่อห้องด้านบน · จุดเดิม = มุมล่างซ้ายกรอบ
    put(sym, 'UD-RM-TAG', flat('A$C70C402D3'),
        attdefs=[('NAME', (1.114, 0.641), 0.2, 7, 'CENTER'), ('F', (0.2655, 0.225), 0.18, 7, 'MIDDLE_CENTER'),
                 ('LEV', (1.039, 0.224), 0.18, 7, 'MIDDLE_CENTER'), ('C', (1.909, 0.225), 0.18, 7, 'MIDDLE_CENTER')])
    meta['UD-RM-TAG'] = dict(src='A$C70C402D3', w=2.277, h=0.428, name_top=0.95)
    # ป้ายห้องย่อ (ห้องเล็ก เช่น ชานพักทางลาด): F | ระดับ ไม่มีชื่อ/ฝ้า (ตามที่ต้นฉบับเขียนที่ชานพัก) — ก้อน 2c
    short = []
    for k_, v, M in flat('A$C70C402D3'):
        if k_ != 'E': continue
        bb_ = bbox.extents([v])
        if bb_.extmin.x > 1.5: continue                       # วงรีฝ้า
        if v.dxftype() == 'LWPOLYLINE' and bb_.size.x > 2: continue   # กรอบเต็ม → วาดใหม่สั้น
        if v.dxftype() == 'LINE' and bb_.extmin.x > 1.5: continue
        short.append((k_, v, M))
    b2 = put(sym, 'UD-RM-TAG-S', [x for x in short if not (x[1].dxftype() == 'LINE' and abs(x[1].dxf.start.x - 1.521) < 0.01)],
             attdefs=[('F', (0.2655, 0.225), 0.18, 7, 'MIDDLE_CENTER'), ('LEV', (1.039, 0.224), 0.18, 7, 'MIDDLE_CENTER')])
    b2.add_lwpolyline([(0, 0), (1.521, 0), (1.521, 0.428), (0, 0.428)], close=True, dxfattribs={'layer': '0', 'color': 9})
    meta['UD-RM-TAG-S'] = dict(src='A$C70C402D3 (ตัดช่องฝ้า)', w=1.521, h=0.428)
    # ป้ายผนัง (A$C73884B84): สามเหลี่ยม + wipeout · จุดเดิม = ยอด ตัวสามเหลี่ยมอยู่ทาง −Y · เลข (ATTRIB หมุน 0) ห่างยอด 0.205
    put(sym, 'UD-WALL-TAG', flat('A$C73884B84', T(-0.199, -0.344)), attdefs=[('N', (0.004, -0.204), 0.18, 7, 'MIDDLE_CENTER')])
    meta['UD-WALL-TAG'] = dict(src='A$C73884B84', w=0.398, h=0.344, num=0.205, note='ยอดที่ (0,0) ตัวอยู่ทาง −Y · หมุน = มุม(ทิศออกจากผนัง) + 90°')
    # หัวลูกศรมิติ (ต้นฉบับ: ARROW = ขีดเฉียง + กากบาทต่อเส้น · CIRCLE = วงกลมที่กริด) — ใช้เป็น dimblk ของสไตล์มิติ
    # ป้ายอ้างแบบขยาย (callout) บนรูปด้าน (ก้อน 4c-3 · ต้นฉบับ A$C6AF16F02): เส้นนอนผ่านกลางวงกลม · จุดฐาน = ปลายซ้ายเส้น
    put(sym, 'UD-CALLOUT', flat('A$C6AF16F02', T(0, -0.5427)), attdefs=[('NO', (0.651, 0.232), 0.23, 4, 'MIDDLE_CENTER'), ('SH', (0.656, -0.240), 0.19, 2, 'MIDDLE_CENTER')])
    meta['UD-CALLOUT'] = dict(src='A$C6AF16F02', w=1.286, r=0.543, cx=0.642, note='เส้นนอนยาว 1.286 ที่ y 0 · วงกลมศูนย์ (0.642, 0) · NO บน (รหัส D.1) SH ล่าง (แผ่น A.7.01) · สเกล = 10k')
    # ป้ายห้องในรูปตัด (ก้อน 5c-2 · 11 ธ.ค. 2569 · ต้นฉบับ A$C19F80C8E): กรอบ F 0.316 สี 11 + ระดับ ขวา + ชื่อห้องบน · (0,0) = มุมล่างซ้ายกรอบ F วางที่ระดับผิวพื้น
    put(sym, 'UD-RM-TAG-SEC', flat('A$C19F80C8E'),
        attdefs=[('NAME', (0.621, 0.581), 0.2, 7, 'CENTER'), ('F', (0.157, 0.164), 0.18, 7, 'MIDDLE_CENTER'), ('LEV', (0.93, 0.163), 0.18, 7, 'MIDDLE_CENTER')])
    meta['UD-RM-TAG-SEC'] = dict(src='A$C19F80C8E', w=1.271, h=0.781, cx=0.621, note='(0,0) = มุมล่างซ้ายกรอบ F ที่ผิวพื้น · NAME ชื่อห้อง (ฐานบรรทัด 0.581) · F รหัสพื้น · LEV ระดับ · สเกล = มาตราส่วน/100')
    # ป้ายฝ้าวงรี (รูปตัด ก้อน 5c-1 · 11 ธ.ค. 2569 · ต้นฉบับ A$C125360C6 ชั้น SYMB-1 สี 11): (0,0) = กลางวงรี กว้าง 0.662 สูง 0.342 · รหัสฝ้า C สูง 0.18
    put(sym, 'UD-CL-TAG', flat('A$C125360C6', T(-0.3308, -0.1711)), attdefs=[('C', (0.0, 0.0), 0.18, 7, 'MIDDLE_CENTER')])
    meta['UD-CL-TAG'] = dict(src='A$C125360C6', w=0.662, h=0.342, note='(0,0) = กลางวงรี · C = รหัสฝ้า (CL1) · สเกล = มาตราส่วน/100')
    put(sym, 'UD-DIM-TICK', flat('ARROW')); meta['UD-DIM-TICK'] = dict(src='ARROW', note='หัวมิติทั่วไป (1-50AA)')
    put(sym, 'UD-DIM-DOT', flat('CIRCLE')); meta['UD-DIM-DOT'] = dict(src='CIRCLE', note='หัวมิติที่เส้นกริด (1-50CA)')
    # ป้ายสัญลักษณ์ห้องน้ำบนรูปด้าน (ก้อน 4b-3 · 10 ธ.ค. 2569 · ต้นฉบับ ELE FRONT) · (0,0) = กลางแผ่นป้าย · ขนาดจริง (ม.) วางสเกล 1
    for name, sb, M, note in (('UD-EL-SIGN-M', 'S Man', T(0, -0.25), 'ป้ายห้องน้ำชาย 0.50×0.50 (D.1)'),
                              ('UD-EL-SIGN-F', 'S Women', T(0, -0.25), 'ป้ายห้องน้ำหญิง 0.50×0.50 (D.2)'),
                              ('UD-EL-SIGN-ACC', 'A$C16532f6b', T(0.001, 0.1925), 'ป้ายห้องน้ำคนพิการ 0.30×0.30 (D.3)')):
        put(sym, name, flat(sb, M))
        meta[name] = dict(src=sb, note=note + ' · (0,0) = กลางป้าย · ขนาดจริง วางสเกล 1')
    sym.saveas(os.path.join(HERE, 'ud_symbols.dxf'))
    json.dump(meta, open(os.path.join(HERE, 'ud_symbols.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

    # ---------- สุขภัณฑ์ (Earth 6 ธ.ค. 2569: เปลี่ยนทั้งหมดตามต้นฉบับ ท12) · (0,0) = กลางหลังชิดผนัง หันหน้า −Y ----------
    if not kb: print(json.dumps(meta, ensure_ascii=False)[:300]); return
    fx = mk(); fm = {}
    for name, sb, M in (('UD-FX-WC', WC, Matrix44()), ('UD-FX-UR', 'U2-P', Matrix44()), ('UD-FX-LAV-CT', 'A$Ceaccfaa9', Matrix44()),
                        ('UD-FX-LAV-WH', 'Top C014', T(-968.072, -1537.05))):
        it = flat(sb, M)
        for k_, v, _ in it:   # สุขภัณฑ์ทุกเส้น BYBLOCK (สี/ความหนา) — อ่างต้นฉบับมีสี 1 + lw 0.25 ฝังไว้ ทำให้หนากว่าตัวอื่น (Earth 6 ธ.ค. 2569)
            if k_ == 'E' and v.dxftype() != 'WIPEOUT': v.dxf.color = 0; v.dxf.lineweight = -2; v.dxf.linetype = 'BYBLOCK'
        put(fx, name, it)
        bb = bbox.extents([v for k, v, _ in it if k == 'E'])
        fm[name] = dict(src=f'ท12 WIP ห้องน้ำ 1 ล้าน 10.10.68REV.dxf:{sb[:40]}', w=round(bb.size.x, 3), d=round(-bb.extmin.y, 3), n=len(it))
    fm['UD-FX-LAV-CT']['setback'] = 0.0
    # ก้อนสุขภัณฑ์ (6 ธ.ค. 2569): สายฉีดชำระ · ก๊อก · ตะแกรงพื้น — ต้นฉบับวาดไว้ในแปลน 1:50
    # หาตำแหน่งบล็อกจากตัวที่วางใน M PLAN แล้วแปลงให้ (0,0) = จุดในโมเดล หันหน้า −Y (เหมือนบล็อกอื่น)
    O = (5589.239, -2186.175)       # จุดกริด 1/A ในพิกัดบล็อก M PLAN (เทียบจาก Ts103bxp/สายฉีดชำระกับโมเดล ท12)
    mplan = [e for e in src.blocks.get('M PLAN') if e.dxftype() == 'INSERT']
    for name, sb, (mx, my, rot), keep_color in (
            ('UD-FX-CS', 'A$C3e8bf91a', (2.248, 5.8, -90), False),                     # สายฉีดชำระ (CS-1)
            ('UD-FX-K1', 'Sanitary_Taps-Mixers_COTTO_CT1276A_SA_HM_ - Single Basin Faucet-3041712-ระดับพื้นชั้นที่ 1', (2.098, 1.62, 90), False),   # ก๊อกอ่าง (K1-MI1 · ทิศตามอ่าง)
            ('UD-FX-K2', 'Ts103bxp', (5.4, 3.602, 0), False),                          # ก๊อกติดผนัง (K2-F)
            ('UD-FX-FD', 'A$C50e6cda8', (2.25, 4.03, -90), True)):                     # ตะแกรงพื้น (FD-M1 · สีเทา 252 ตามต้นฉบับ)
        def at(e):                    # ศูนย์กลางชิ้นจริงในพิกัดโมเดล (จุดฐานบล็อกบางตัวไม่อยู่กลางชิ้น)
            b_ = bbox.extents([v for k_, v, _ in flat(sb, e.matrix44() @ T(-O[0], -O[1])) if k_ == 'E']); return b_.center
        ins = min((e for e in mplan if e.dxf.name == sb), key=lambda e: (at(e).x - mx) ** 2 + (at(e).y - my) ** 2)
        L = ins.matrix44() @ T(-O[0] - mx, -O[1] - my) @ R(-(rot + 90))
        it = flat(sb, L)
        if keep_color:                # ตะแกรงพื้น: จุดเดิม = กลางชิ้น
            c_ = bbox.extents([v for k_, v, _ in it if k_ == 'E']).center; it = flat(sb, L @ T(-c_.x, -c_.y))
        for k_, v, _ in it:
            if k_ == 'E' and v.dxftype() != 'WIPEOUT':
                v.dxf.lineweight = -2; v.dxf.linetype = 'BYBLOCK'
                if not keep_color: v.dxf.color = 0
        put(fx, name, it)
        bb = bbox.extents([v for k, v, _ in it if k == 'E'])
        fm[name] = dict(src=f'ท12 WIP ห้องน้ำ 1 ล้าน 10.10.68REV.dxf:{sb[:40]}', w=round(bb.size.x, 3), d=round(-bb.extmin.y, 3), n=len(it),
                        bb=[round(v, 3) for v in (bb.extmin.x, bb.extmin.y, bb.extmax.x, bb.extmax.y)])
    # สุขภัณฑ์รูปด้าน (ก้อน 4b-3 · 10 ธ.ค. 2569 · ต้นฉบับ ELE FRONT/ELE L/ELE R) · ขนาดจริง วางสเกล 1
    # F = มองด้านหน้า (สุขภัณฑ์หันหาผู้มอง) · S = มองด้านข้าง (ปากก๊อก/หน้าสุขภัณฑ์ชี้ −x · หันอีกทาง xscale −1)
    # (0,0) = จุดของสุขภัณฑ์ในโมเดล (xyz): อ่าง/ก๊อก = กึ่งกลางบนหลังเคาน์เตอร์ · ก๊อกติดผนัง = จุดท่อ
    for name, sb, M, note in (('UD-FXE-LAV-CT-F', 'A$C330149c9', T(0, -0.76), 'อ่างวางบนเคาน์เตอร์ C003817 ด้านหน้า + ท่อน้ำทิ้งใต้เคาน์เตอร์ (ต้นฉบับวางที่ +0.15 = หลังเคาน์เตอร์ −0.76)'),
                              ('UD-FXE-K1-F', 'Sanitary_Taps-Mixers_COTTO_CT1276A_SA_HM_ - Single Basin Faucet-V13-Detail 5', T(10.905, -1.114), 'ก๊อกอ่าง CT1276A ด้านหน้า (แนวเดียวกับอ่าง)'),
                              ('UD-FXE-K1-S', 'A$Ce6d4c2c0', T(0.02, 0.077), 'ก๊อกอ่าง CT1276A ด้านข้าง (ต้นฉบับ ELE R ปากก๊อกชี้ −x)'),
                              ('UD-FXE-K2-F', 'TS103BXF', T(0, 0.099), 'ก๊อกล้างพื้น/ก๊อกติดผนัง ด้านหน้า (ต้นฉบับ ELE L K2-W)'),
                              # ก้อน 5b รูปตัด (10 ธ.ค. 2569 · ต้นฉบับ Sec C / SEC A / SEC B / Sec 6) — (0,0) = จุดสุขภัณฑ์ในโมเดล (WC/UR = ผิวพื้นที่ผิวผนัง)
                              ('UD-FXE-WC-F', 'COTTO Toilet Two Piece S-Trap Boom C13445 - C13445-3036761-Detail 0', T(-5.7048, -0.1996), 'โถส้วม C13445 ด้านหน้า (Sec C: จุดฐานบล็อก = ±0.00 โถวางบน +0.20 → เลื่อนให้ฐานโถ = 0)'),
                              ('UD-FXE-WC-S', 'A$C7cfeb3d9', T(0, 0), 'โถส้วม ด้านข้าง หน้าโถชี้ −x (SEC A/B)'),
                              ('UD-FXE-UR-F', 'U2-F', T(0, 1.214), 'โถปัสสาวะ ด้านหน้า (Sec 6 · ท้องโถ 0.38 จากพื้นเท่าด้านข้าง)'),
                              ('UD-FXE-UR-S', 'U2-S', T(0, 1.165), 'โถปัสสาวะ ด้านข้าง หน้าโถชี้ −x (Sec C: พื้น +0.20 = 1494.027 · จุดฐาน 1.165 เหนือพื้น)'),
                              ('UD-FXE-CS-F', 'สายชำระ-F', T(0, 0), 'สายฉีดชำระ ด้านหน้า (Sec C: จุดฐาน 0.20 เหนือพื้น = โมเดล CS z)'),
                              ('UD-FXE-LAV-WH-S', 'A$C97952319', T(0, -0.09), 'อ่างแขวนผนัง ด้านข้าง หน้าอ่างชี้ −x (SEC B · (0,0) = ขอบบนอ่างที่ผนัง)'),
                              # 11 ธ.ค. 2569 (Earth "รูปตัด D อ่างควรเห็น"): อ่างแขวน C014 ด้านหน้า จากบล็อก Sec WC hadicap (F C014 · ขอบบน 0.85 เหนือพื้น)
                              ('UD-FXE-LAV-WH-F', 'F C014', T(-968.072, -1536.241), 'อ่างแขวนผนัง C014 ด้านหน้า (Sec WC hadicap · (0,0) = กึ่งกลางขอบบนอ่าง)')):
        it = flat(sb, M)
        if name == 'UD-FXE-LAV-WH-F':     # + ที่ดักกลิ่นใต้อ่าง จาก Sec WC hadicap (F C014 วางที่ (77.0445, −150.284) → ขอบบนอ่างกลาง = 1045.1165, 1385.957) · Earth 20 ธ.ค. 2569 "เส้นมาไม่ครบ"
            def _in(v):
                try: b_ = bbox.extents([v], fast=True)
                except Exception: return False
                return b_.has_data and -0.045 <= b_.extmin.x and b_.extmax.x <= 0.045 and -0.36 <= b_.extmin.y and b_.extmax.y <= -0.19
            it += [x for x in flat('Sec WC hadicap', T(-1045.1165, -1385.957)) if x[0] == 'E' and _in(x[1])]
            note += ' + ที่ดักกลิ่นใต้อ่าง (Sec WC hadicap)'
        for k_, v, _ in it:
            if k_ == 'E' and v.dxftype() != 'WIPEOUT': v.dxf.color = 0; v.dxf.lineweight = -2; v.dxf.linetype = 'BYBLOCK'
        put(fx, name, it)
        bb = bbox.extents([v for k, v, _ in it if k == 'E'])
        fm[name] = dict(src=f'ท12 WIP ห้องน้ำ 1 ล้าน 10.10.68REV.dxf:{sb[:40]}', w=round(bb.size.x, 3), d=round(bb.size.y, 3), n=len(it), view='elev', note=note,
                        bb=[round(v, 3) for v in (bb.extmin.x, bb.extmin.y, bb.extmax.x, bb.extmax.y)])
    os.makedirs(kb, exist_ok=True); fx.saveas(os.path.join(kb, 'ud_fixtures_t12.dxf'))
    json.dump(fm, open(os.path.join(kb, 'ud_fixtures_t12.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(json.dumps(meta, ensure_ascii=False)[:300]); print(json.dumps(fm, ensure_ascii=False))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)

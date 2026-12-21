"""ผังบริเวณ (A.1.01): ยกเส้นรอบข้างจาก DXF ต้นฉบับของหน่วยงาน → บล็อก UD-SITE-BG (พิกัดโมเดล: กริด 1/A = 0,0)

ใช้: python3 siteplan/make_bg.py "<WIP ห้องน้ำ 1 ล้าน  10.10.68REV.dxf>" siteplan/t12.json <out.dxf>
  สเปกต่อโครงการ (json): region [x0,y0,x1,y1] กรอบแผ่นในต้นฉบับ · origin [x,y] = จุดกริด 1/A ในต้นฉบับ
  · exclude [handle] ของที่ไม่ยก (กรอบ ชื่อรูป อาคารเดิมที่วาดใหม่จากโมเดล)

กติกา (ตามแบบ make_t12style.py)
- ยกเฉพาะเอนทิตีชั้นบนสุดที่อยู่ในกรอบแผ่นทั้งชิ้น · แตก INSERT / DIMENSION / LEADER / MLINE เป็นเส้นพื้นฐาน
- เลเยอร์ในบล็อก = 0 · สีตามต้นฉบับ (BYLAYER → สีเลเยอร์ · บนเลเยอร์ 0 ในบล็อก → สีของ INSERT แม่ · BYBLOCK → สีของ INSERT แม่)
- ชนิดเส้นตามต้นฉบับ (BYLAYER → ของเลเยอร์) คัดลอกนิยามมาชื่อ SITE-<ชื่อเดิม> · ltscale = ของชิ้น × $LTSCALE ต้นฉบับ
- ข้อความ: สไตล์ SITE-<ชื่อเดิม> ฟอนต์เดิม (plotpdf แทนด้วย Cordia) · ตัดของบน DEFPOINTS และเลเยอร์ที่ปิด/แช่แข็ง
"""
import sys, os, json
import logging
import ezdxf
from ezdxf import bbox
from ezdxf.math import Matrix44

logging.disable(logging.WARNING)   # ezdxf เตือน ACDB_BLOCKREPRESENTATION_DATA หลายพันบรรทัด
EXPLODE = ('INSERT', 'DIMENSION', 'LEADER', 'MLINE', 'ARC_DIMENSION')
import re
san = lambda nm: 'SITE-' + re.sub(r'[^A-Za-z0-9_-]+', '_', nm.split('$')[-1])   # ชื่อชนิดเส้นจาก xref (A11_…$0$CENTER) → SITE-CENTER
KEEP = ('LINE', 'LWPOLYLINE', 'POLYLINE', 'ARC', 'CIRCLE', 'ELLIPSE', 'SPLINE', 'TEXT', 'MTEXT', 'HATCH', 'SOLID', 'POINT', 'WIPEOUT')


def main(src_path, spec_path, out_path):
    spec = json.load(open(spec_path, encoding='utf-8'))
    src = ezdxf.readfile(src_path)
    msp = src.modelspace()
    lay = {l.dxf.name: l for l in src.layers}
    ltscale0 = src.header.get('$LTSCALE', 1.0)
    X0, Y0, X1, Y1 = spec['region']; ox, oy = spec['origin']; excl = set(spec.get('exclude', []))
    out = ezdxf.new('R2010', setup=False); out.units = 6
    blk = out.blocks.new('UD-SITE-BG')
    used_lt, used_st = set(), set()

    def hidden(layer):
        l = lay.get(layer)
        return layer.upper() == 'DEFPOINTS' or (l is not None and (l.is_off() or l.is_frozen()))

    def color_of(e, parent):
        c = e.dxf.get('color', 256)
        if c == 256:
            if e.dxf.layer == '0' and parent is not None: return parent
            l = lay.get(e.dxf.layer); return abs(l.dxf.color) if l is not None else 7
        if c == 0: return parent if parent is not None else 7
        return c

    def ltype_of(e, parent_lt):
        lt = e.dxf.get('linetype', 'BYLAYER')
        if lt.upper() == 'BYLAYER':
            if e.dxf.layer == '0' and parent_lt: return parent_lt
            l = lay.get(e.dxf.layer); lt = l.dxf.linetype if l is not None else 'Continuous'
        if lt.upper() == 'BYBLOCK': lt = parent_lt or 'Continuous'
        return lt

    n = {'ent': 0, 'skip': 0}

    def take(e, parent_c=None, parent_lt=None, depth=0):
        t = e.dxftype()
        if hidden(e.dxf.layer) and not (e.dxf.layer == '0' and depth): return
        if t in EXPLODE and depth < 8:
            pc = color_of(e, parent_c); plt = ltype_of(e, parent_lt)
            try: vs = list(e.virtual_entities())
            except Exception: n['skip'] += 1; return
            if t == 'INSERT':   # ATTRIB อยู่นอก virtual_entities
                vs += [a for a in e.attribs if not a.is_invisible]
            for v in vs: take(v, pc, plt, depth + 1)
            return
        if t not in KEEP and t != 'ATTRIB': n['skip'] += 1; return
        c = color_of(e, parent_c); lt = ltype_of(e, parent_lt)
        if t == 'MTEXT' and '\n' not in e.plain_text().strip():   # ตัวเลขมิติ (MTEXT บรรทัดเดียว) → TEXT ให้ plotpdf วาดด้วย cordia.shx (ร่าง 3: เลขมิติออกฟอนต์สำรอง)
            import math
            ap = e.dxf.get('attachment_point', 1); ang = e.dxf.get('rotation', 0)
            if e.dxf.hasattr('text_direction'): d_ = e.dxf.text_direction; ang = math.degrees(math.atan2(d_.y, d_.x))
            v = blk.add_text(e.plain_text().strip(), dxfattribs={'height': e.dxf.char_height, 'rotation': ang % 360})
            v.set_placement(e.dxf.insert, align=ezdxf.enums.TextEntityAlignment[('TOP', 'MIDDLE', 'BOTTOM')[(ap - 1) // 3] + '_' + ('LEFT', 'CENTER', 'RIGHT')[(ap - 1) % 3]])
        elif t == 'ATTRIB':
            v = blk.add_text(e.dxf.text, dxfattribs={k: e.dxf.get(k) for k in ('insert', 'height', 'rotation', 'width', 'oblique', 'halign', 'valign', 'align_point', 'style', 'text_generation_flag') if e.dxf.hasattr(k)})
        else:
            v = e.copy(); blk.add_entity(v)
        v.translate(-ox, -oy, 0)
        v.dxf.layer = '0'; v.dxf.color = c
        if v.dxf.hasattr('true_color'): v.dxf.discard('true_color')
        if lt.lower() != 'continuous' and lt in src.linetypes:
            used_lt.add(lt); v.dxf.linetype = san(lt)
        else:
            v.dxf.linetype = 'Continuous'
        v.dxf.ltscale = e.dxf.get('ltscale', 1.0) * ltscale0
        if t in ('TEXT', 'MTEXT', 'ATTRIB'):
            st = e.dxf.get('style', 'Standard'); used_st.add(st); v.dxf.style = 'SITE-' + st
        n['ent'] += 1

    for e in msp:
        if e.dxf.handle in excl: continue
        try: b = bbox.extents([e], fast=True)
        except Exception: continue
        if not b.has_data or b.extmin.x < X0 or b.extmax.x > X1 or b.extmin.y < Y0 or b.extmax.y > Y1: continue
        take(e)
    for lt in sorted(used_lt):
        s = src.linetypes.get(lt)
        pat = [t.value for t in s.pattern_tags.tags if t.code in (40, 49)] if s.pattern_tags else []
        try: out.linetypes.add(san(lt), pattern=pat or [0.0], description=s.dxf.get('description', ''))
        except Exception: out.linetypes.add(san(lt), pattern=[0.0])
    for st in sorted(used_st):
        s = src.styles.get(st)
        out.styles.add('SITE-' + st, font=(s.dxf.font if s else 'cordia.shx') or 'cordia.shx').dxf.width = s.dxf.get('width', 1.0) if s else 1.0
    out.modelspace().add_blockref('UD-SITE-BG', (0, 0))
    out.saveas(out_path)
    print(json.dumps(dict(entities=n['ent'], skipped=n['skip'], linetypes=sorted(used_lt), styles=sorted(used_st)), ensure_ascii=False))


if __name__ == '__main__':
    main(*sys.argv[1:4])

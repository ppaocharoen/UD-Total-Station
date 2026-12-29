import sys,json,pymupdf
from PIL import Image,ImageDraw
m=json.load(open(sys.argv[1]));d=pymupdf.open(sys.argv[2]);DPI=200;k=DPI/72;S=72/.0254/125
M=lambda x,y:((219+x*S)*k,(805.8-y*S)*k)
N={n['id']:n for n in m['nodes']};sc={s['id']:s for s in m['sections']}
def go(p,sel,out):
    px=d[p-1].get_pixmap(dpi=DPI);im=Image.frombytes('RGB',(px.width,px.height),px.samples);dr=ImageDraw.Draw(im,'RGBA')
    for x in m['members']:
        c=sel(x)
        if not c: continue
        a,b=N[x['i']],N[x['j']];w=sc[x['section']]['b']/2
        x0,x1=sorted((a['x'],b['x']));y0,y1=sorted((a['y'],b['y']))
        if x1-x0<.01:x0-=w;x1+=w
        if y1-y0<.01:y0-=w;y1+=w
        dr.rectangle([*M(x0,y1),*M(x1,y0)],fill=c+(70,),outline=c+(255,))
    if p==26:
        for s in m['supports']: n=N[s['node']];dr.rectangle([*M(n['x']-.35,n['y']+.35),*M(n['x']+.35,n['y']-.35)],outline=(0,120,255,255),width=3)
    a,b=M(-2.2,26.2),M(61.2,-2.2);im.crop((*map(int,a),*map(int,b))).save(out)
z=lambda x:N[x['i']]['z']
go(28,lambda x:(255,0,0) if x['type']=='beam' and z(x)<=1.0 else (255,140,0) if x['id'][0]=='W' else (0,160,0) if x['type']=='column' and x['id'][0]=='C' else None,'o28.png')
go(29,lambda x:(255,0,0) if x['type']=='beam' and z(x)>4 else (0,0,255) if x['type']=='steel_column' else None,'o29.png')
go(30,lambda x:{'rafter':(255,0,0),'purlin':(0,160,0),'steel_beam':(0,0,255)}.get(x['type']),'o30.png')

import pymupdf as fitz, pickle, sys
d=fitz.open('t11.pdf')
S=72/0.0254/125  # pt per m at 1:125
def page(p,layers=None):
    segs=[];rects=[]
    for x in d[p-1].get_drawings():
        ly=x.get('layer') or ''
        if layers and ly not in layers: continue
        for it in x['items']:
            if it[0]=='l': segs.append((ly,it[1].x,it[1].y,it[2].x,it[2].y,x.get('width'),x['type']))
            elif it[0]=='re':
                r=it[1]; rects.append((ly,r.x0,r.y0,r.x1,r.y1,x['type']))
            elif it[0]=='qu':
                q=it[1]; P=[q.ul,q.ur,q.lr,q.ll]
                for a,b in zip(P,P[1:]+P[:1]): segs.append((ly,a.x,a.y,b.x,b.y,x.get('width'),x['type']))
            elif it[0]=='c': segs.append((ly+'~c',it[1].x,it[1].y,it[4].x,it[4].y,x.get('width'),x['type']))
    return segs,rects
if __name__=='__main__':
    for p in map(int,sys.argv[1:]):
        pickle.dump(page(p),open(f'pg{p}.pkl','wb'))

import pickle,math
from collections import Counter
S=72/0.0254/100
s,_=pickle.load(open('pg9.pkl','rb'))
c=Counter();h=Counter()
for m in s:
    if m[0]!='Grid.' : continue
    L=math.hypot(m[1]-m[3],m[2]-m[4])
    if abs(m[1]-m[3])<.1 and m[2]>560: c[round(m[1],1)]+=L
    if abs(m[2]-m[4])<.1 and m[2]>520: h[round(m[2],1)]+=L
print([x for x in sorted(c.items()) if x[1]>60]); print([x for x in sorted(h.items()) if x[1]>100])
B=[(m[0],24.2-(m[1]-517.8)/S,(884.2-m[2])/S,24.2-(m[3]-517.8)/S,(884.2-m[4])/S,m[5],m[6]) for m in s if m[2]>570 and 470<m[1]<1250]
print('SLOPED')
seen=set()
for l,a,b,c_,d,w,t in B:
    L=math.hypot(a-c_,b-d)
    if L>2 and abs(abs((b-d)/(a-c_+1e-9))-.268)<.02 and l not in('Grid.','DIM AR'):
        if a>c_: a,b,c_,d=c_,d,a,b
        k=(l,round(a,2),round(b,2),round(c_,2),round(d,2))
        if k not in seen: seen.add(k); print(*k, 'z@y:',{q:round(b+(d-b)*(y-a)/(c_-a),3) for q,y in dict(A=0,E=11,H=21.7,I=24.2).items()})
print('VERT>0.3 upper & walls')
seen=set()
for l,a,b,c_,d,w,t in B:
    if abs(a-c_)<.01 and abs(b-d)>.25 and l not in('Grid.','DIM AR','1ST-DIM-TEXT','toilet'):
        k=(round(a,2),round(min(b,d),2),round(max(b,d),2),l)
        if k not in seen and k[2]>2.9: seen.add(k)
for k in sorted(seen): print(k)

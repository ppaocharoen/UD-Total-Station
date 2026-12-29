import pickle
S=72/0.0254/125
GX=dict(zip('1 2 3 4 5 6 7 8 9 10 11 12 13 14'.split(),[0,5,8.6,12.8,15,21.4,27.8,31,37.4,43.8,46,49.65,55.2,58.8]))
GY=dict(zip('ABCDEFGHI',[0,3.7,6.5,8.7,11,15.2,17.5,21.7,24.2]))
s,_=pickle.load(open('/tmp/w/pg5.pkl','rb'))
X0=219.0;Y0=805.8
M=[(l,(a-X0)/S,(Y0-b)/S,(c-X0)/S,(Y0-d)/S,w,t) for l,a,b,c,d,w,t in s]

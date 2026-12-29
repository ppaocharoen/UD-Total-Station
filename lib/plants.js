/*! plants.js — ต้นไม้และพื้นสวนสำหรับหน้าตาบ้านในหน้า 3D (three r128) · สร้างรูปทรงเอง ไม่มีไฟล์ประกอบ
 *  PlantsKit.addPlants(garden, { small, height }) → { group, ground, mask, solids, setHeight, tris } · group = ต้นไม้และกระถาง, ground = แผ่นทางเดิน กรวด ดิน (ปิดต้นไม้แล้วยังอยู่)
 *  garden (drawing.scene.garden พิกัด .bm.json ม.): palms/rhapis [x, y, รัศมี] · pots/keep [x, y] · ixora/liriope/lawn/fern/paths/gravel [x0, y0, x1, y1] · lot/house กรอบแปลง/กรอบบ้าน
 *  แกนในกลุ่ม: x = +Y ของแบบ, y = สูงจากดิน, z = +X ของแบบ (ผู้เรียกหมุนเข้าแกนหน้า 3D) · mask = วัสดุสำหรับตัดเส้นขอบ (พืชไม่มีเส้น)
 */
(function (root) {
'use strict';
function addPlants(LAY, { small = false, height = 5 } = {}) {
  const T=root.THREE, X=y=>y, Z=x=>x, LOT=LAY.lot, HB=LAY.house; for(const k of['palms','rhapis','pots','ixora','liriope','lawn','fern','paths','gravel','keep'])LAY=Object.assign({[k]:[]},LAY);
  let sd=1; const rnd=()=>{sd=sd+0x6D2B79F5|0;let t=Math.imul(sd^sd>>>15,1|sd);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  const rr=(a,b)=>a+(b-a)*rnd(), V=(x,y,z)=>new T.Vector3(x,y,z), mix=(a,b,t)=>a.map((q,i)=>q+(b[i]-q)*t), PI=Math.PI;
  // ---- รูปทรง: รวมแถบใบเป็นก้อนเดียว
  class B{
    constructor(){this.p=[];this.n=[];this.c=[];this.i=[]}
    // แถบตามจุด P กว้าง w ข้างละครึ่ง ด้าน side สี c(t); fold = พับกลางใบเป็นร่อง
    strip(P,w,side,c,fold=0){
      const b=this.p.length/3, m=P.length, row=fold?3:2;
      for(let k=0;k<m;k++){
        const d=P[Math.min(k+1,m-1)].clone().sub(P[Math.max(k-1,0)]).normalize(), s=side.clone().addScaledVector(d,-side.dot(d)).normalize(), n=V().crossVectors(d,s).normalize(); if(n.y<0)n.negate();
        const col=c(k/(m-1));
        const put=(o,h,t)=>{const q=P[k].clone().addScaledVector(s,o).addScaledVector(n,h),u=n.clone().addScaledVector(s,t).normalize();this.p.push(q.x,q.y,q.z);this.n.push(u.x,u.y,u.z);this.c.push(...col)};
        if(fold){put(-w[k]/2,w[k]*fold,.7*fold);put(0,0,0);put(w[k]/2,w[k]*fold,-.7*fold)}else{put(-w[k]/2,0,-.35);put(w[k]/2,0,.35)}
      }
      for(let k=0;k<m-1;k++)for(let j=0;j<row-1;j++){const a=b+k*row+j;this.i.push(a,a+1,a+row,a+1,a+row+1,a+row)}
      return this}
    tube(P,r,c,sides=5){
      const b=this.p.length/3;
      P.forEach((q,k)=>{const d=P[Math.min(k+1,P.length-1)].clone().sub(P[Math.max(k-1,0)]).normalize(), a=Math.abs(d.y)<.9?V(0,1,0):V(1,0,0), u=V().crossVectors(d,a).normalize(), v=V().crossVectors(d,u), col=c(k/(P.length-1),k);
        for(let j=0;j<sides;j++){const t=j/sides*2*PI,n=u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v,Math.sin(t));this.p.push(q.x+n.x*r[k],q.y+n.y*r[k],q.z+n.z*r[k]);this.n.push(n.x,n.y,n.z);this.c.push(...col)}});
      for(let k=0;k<P.length-1;k++)for(let j=0;j<sides;j++){const a=b+k*sides+j,e=b+k*sides+(j+1)%sides;this.i.push(a,e,a+sides,e,e+sides,a+sides)}
      return this}
    geo(){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3));g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));g.setIndex(this.i);return g}
  }
  const arc=(n,L,a,b,pw=1)=>{const P=[V(0,0,0)];for(let k=1;k<=n;k++){const e=a+(b-a)*Math.pow((k-.5)/n,pw);P.push(P[k-1].clone().add(V(0,Math.sin(e),Math.cos(e)).multiplyScalar(L/n)))}return P};
  const at=(P,s)=>{const f=Math.min(s,.9999)*(P.length-1),k=Math.floor(f);return [P[k].clone().lerp(P[k+1],f-k),P[k+1].clone().sub(P[k]).normalize()]};
  // ทางใบขนนก ใช้กับหมากเหลืองและเฟิร์น ยาว 1 หน่วย
  function frond({a,b,pw=1.2,pairs,len,wid,bare,vee,droop,g0,g1,stem,seg=3,fwd=[1.0,.45]}){
    const G=new B(), P=arc(12,1,a,b,pw);
    G.tube(P,P.map((_,k)=>.0095*(1-k/12*.85)),t=>mix(stem,g1,t*.7),4);
    for(let i=0;i<pairs;i++)for(const sg of[-1,1]){
      const s=bare+(1-bare)*((i+(sg>0?.5:0)+rr(-.15,.15))/pairs); const [q,d]=at(P,Math.max(bare,s)), up=V(0,d.z,-d.y), u=(s-bare)/(1-bare);
      const L=len*(.55+.45*Math.sin(PI*Math.min(1,u*1.15+.12)))*(u>.8?1-(u-.8)*2.3:1)*rr(.92,1.08), f=fwd[0]+(fwd[1]-fwd[0])*u+rr(-.06,.06);
      const dir=V(sg*Math.sin(f),0,0).addScaledVector(d,Math.cos(f)).addScaledVector(up,vee+rr(-.08,.08)).normalize();
      const Q=[q.clone()];for(let k=1;k<=seg;k++)Q.push(Q[k-1].clone().addScaledVector(dir.clone().add(V(0,-droop*Math.pow(k/seg,1.4),0)).normalize(),L/seg));
      const w=Q.map((_,k)=>wid*(k===0?.45:k===seg?.06:1-.25*Math.pow(k/seg,2))), tone=rnd();
      G.strip(Q,w,d,t=>mix(mix(g0,g1,tone),stem,t>.9?.35:t<.1?.25:0));
    }
    return G.geo()}
  // ---- วัสดุใบ: แสงลอดใบเมื่อย้อนแดด
  const leafMat=(name,rough,trans)=>{const m=new T.MeshStandardMaterial({name,vertexColors:true,side:T.DoubleSide,roughness:rough,metalness:0,envMapIntensity:.8});
    m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_pars_fragment>',T.ShaderChunk.lights_physical_pars_fragment.replace(/(#ifdef CLEARCOAT\s+float ccDotNL)/,'reflectedLight.directDiffuse += saturate(-dot(geometry.normal,directLight.direction))*directLight.color*PI*BRDF_Diffuse_Lambert(material.diffuseColor*vec3(1.25,1.2,.55))*'+trans.toFixed(2)+';\n$1')).replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nmaterial.specularColor*=.3;').replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.indirectSpecular*=.06; reflectedLight.directSpecular*=.35;')};
    m.customProgramCacheKey=()=>'leaf'+trans;
    return m};
  const M={leaf:leafMat('pl_leaf',.48,.6),soft:leafMat('pl_soft',.62,.55),petal:leafMat('pl_petal',.7,.35),stem:new T.MeshStandardMaterial({name:'pl_stem',vertexColors:true,roughness:.6,envMapIntensity:.8})};
  const maskMat=new T.ShaderMaterial({side:T.DoubleSide,vertexShader:'varying float d;void main(){vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);d=-p.z;gl_Position=projectionMatrix*p;}',fragmentShader:'varying float d;void main(){gl_FragColor=vec4(0.,0.,-1.,1./d);}'});
  const group=new T.Group(), ground=new T.Group(), mask=new T.Group(); group.name='plants'; const O=new T.Object3D(); O.rotation.order='YXZ';
  class I{ // กองสำเนา
    constructor(){this.m=[];this.c=[]}
    put(p,ry,rx,rz,s,c){O.position.copy(p);O.rotation.set(rx,ry,rz);typeof s==='number'?O.scale.setScalar(s):O.scale.copy(s);O.updateMatrix();this.m.push(O.matrix.clone());this.c.push(c)}
    mesh(g,mat,to=[group,mask]){if(!this.m.length)return;const a=new T.InstancedMesh(g,mat,this.m.length),b=new T.InstancedMesh(g,maskMat,this.m.length),k=new T.Color();
      this.m.forEach((q,i)=>{a.setMatrixAt(i,q);b.setMatrixAt(i,q);const c=this.c[i];a.setColorAt(i,typeof c==='number'?k.setRGB(c,c,c):k.setRGB(...c))});a.castShadow=a.receiveShadow=true;a.frustumCulled=b.frustumCulled=false;to[0].add(a);to[1].add(b);return a}
  }
  // ---- 1 หมากเหลือง (Dypsis lutescens): กอหลายลำ ลำเขียวเหลืองมีข้อ กาบคอสีทอง ทางโค้ง ใบย่อยยกเป็นตัว V
  const DY={bare:.17,pairs:small?22:38,len:.30,wid:small?.036:.024,vee:.5,droop:.55,g0:[.055,.13,.018],g1:[.13,.235,.035],stem:[.42,.36,.07],seg:small?2:3};
  const fr=[frond({...DY,a:1.45,b:.75}),frond({...DY,a:1.3,b:-.15}),frond({...DY,a:1.12,b:-.7})];
  const cane=(()=>{const n=15,P=[],r=[],q=[],ad=(t,w,c)=>{P.push(V(0,t,0));r.push(w*(1-.25*t));q.push(c)};
    for(let k=0;k<n;k++){const t=k/n,g=mix([.22,.25,.07],[.27,.36,.05],t),l=[.38,.36,.17];ad(t,1.09,l);ad(t+.005,1.09,l);ad(t+.008,1,g);ad(t+.9/n,.97,g)}ad(1,1,[.3,.35,.07]);
    return new B().tube(P,r,(t,k)=>q[k],7).geo()})();
  const shaft=new B().tube([0,.12,.5,.85,1].map(t=>V(0,t,0)),[.9,1.25,1.15,.8,.5],t=>mix([.40,.42,.10],[.34,.33,.06],t),7).geo();
  let palmG=new T.Group(),palmK=new T.Group(); group.add(palmG); mask.add(palmK);
  function palms(H){
    for(const g of[palmG,palmK]){g.children.forEach(m=>m.dispose());g.clear()}
    sd=77; const F=[new I,new I,new I],C=new I,S=new I, k=(H-3)/2; // 0 = 3 ม., 1 = 5 ม.
    for(const [x,y,rad] of LAY.palms){ const n=Math.round(7+4*k+rr(-.5,1)), R=.13+.07*k, q=rad/.8;
      for(let i=0;i<n;i++){
        const lead=i<4, a=i*2.4+rr(-.3,.3), r=R*Math.sqrt((i+.4)/n), hh=(H-1.62)*(lead?rr(.82,1):rr(.25,.75)), lean=(.03+.20*r/R*rr(.4,1))*q, rc=rr(.026,.034)*(lead?1:.8);
        const b=V(X(y)+Math.sin(a)*r,0,Z(x)+Math.cos(a)*r); C.put(b,a,lean,0,V(rc,hh,rc*1),rr(.85,1.1));
        const M4=C.m[C.m.length-1], top=V(0,1,0).applyMatrix4(M4), up=V(0,1,0).applyMatrix4(new T.Matrix4().extractRotation(M4)); const sl=rr(.32,.42);
        S.put(top,a,lean,0,V(rc*.95,sl,rc*.95),rr(.9,1.1)); const c=top.clone().addScaledVector(up,sl*.9), nf=lead?9:6, a0=rr(0,6);
        for(let j=0;j<nf;j++){const u=j/(nf-1), v=u<.25?0:u<.68?1:2, ry=a0+j*2.399+rr(-.2,.2); let sz=(lead?rr(1.22,1.42):rr(.95,1.2))*(u<.15?.9:1)*(.82+.18*q); { // ทางไม่ยื่นพ้นเขต
            const cz=Math.cos(ry),av=(cz>0?LOT[2]-.12-c.z:c.z-LOT[0]-.15)/Math.max(.05,Math.abs(cz)); if(sz*.86>av)sz=Math.max(.62,av/.86)}
          F[v].put(c.clone().addScaledVector(up,-u*.10),ry,lean*.3+(u-.5)*.12,rr(-.12,.12),sz,mix([1.18,1.12,.8],[.72,.8,.75],u*.8+rr(0,.2)))}
      }}
    const to=[palmG,palmK]; F.forEach((f,i)=>f.mesh(fr[i],M.leaf,to)); C.mesh(cane,M.stem,to); S.mesh(shaft,M.stem,to);
  }
  // ---- 2 จั๋ง (Rhapis excelsa): ใบพัด 7 แฉก ปลายตัด ในกระถาง
  const solids=[], solid=(g,name,c,rough=.9,to=group)=>{const m=new T.Mesh(g,new T.MeshStandardMaterial({name,color:new T.Color().setRGB(...c),roughness:rough,envMapIntensity:.8}));m.name=name;m.castShadow=m.receiveShadow=true;solids.push(m);to.add(m);return m};
  const pot=(x,y,r,h)=>{const g=new T.LatheGeometry([[0,0],[.68,0],[.74,.04],[.97,.86],[1.04,.87],[1.04,1],[.92,1],[.90,.9],[0,.9]].map(([a,b])=>new T.Vector2(a*r,b*h)),32);solid(g,'pl_pot',[.30,.27,.23],.8).position.set(X(y),0,Z(x))};
  const fan=(()=>{const G=new B(),n=8;for(let i=0;i<n;i++){const a=(i-(n-1)/2)*.40,L=.30*(1-.12*Math.abs(a)),d=V(Math.sin(a),.18,Math.cos(a)).normalize(),P=[];for(let k=0;k<=4;k++)P.push(d.clone().multiplyScalar(L*k/4).add(V(0,-.12*Math.pow(k/4,2.2),0)));
      const s=V(Math.cos(a),0,-Math.sin(a)),tn=rnd();G.strip(P,[.010,.034,.044,.040,.022],s,t=>mix(mix([.028,.095,.022],[.05,.14,.03],tn),[.10,.17,.04],t>.95?.6:0),.22)}return G.geo()})();
  const pet=new B().tube(arc(5,1,1.25,.45),[.006,.005,.005,.004,.004,.004].map(q=>q*2),()=>[.10,.18,.04],4).geo(), petEnd=arc(5,1,1.25,.45)[5];
  {const F=new I,P=new I,C=new I; sd=5;
   for(const [x,y] of LAY.rhapis){pot(x,y,.27,.42); for(let i=0;i<13;i++){const a=i*2.4,r=.17*Math.sqrt((i+.3)/13),h=rr(.55,1.25),le=rr(.02,.12),b=V(X(y)+Math.sin(a)*r,.37,Z(x)+Math.cos(a)*r);
     C.put(b,a,le,0,V(.011,h,.011),[.42,.30,.22]); const m=C.m[C.m.length-1];
     for(let j=0;j<7;j++){const t=.38+.62*(j+rnd()*.5)/7,p=V(0,Math.min(t,1),0).applyMatrix4(m),ry=j*2.4+a+rr(-.3,.3),L=rr(.20,.32); P.put(p,ry,0,0,L,1);
       const e=petEnd.clone().multiplyScalar(L).applyAxisAngle(V(0,1,0),ry).add(p); F.put(e,ry,rr(-.05,.45),rr(-.2,.2),rr(.8,1.05),.62+.5*t)}}}
   F.mesh(fan,M.leaf);P.mesh(pet,M.stem);C.mesh(cane,M.stem)}
  // ---- 3 เข็ม (Ixora): พุ่มแน่น ใบมันรูปรี ช่อดอกกลมสีแดงส้ม
  const lf=new B().strip((small?[0,.45,1]:[0,.25,.55,.82,1]).map(t=>V(0,.10*Math.sin(t*2.4),t)),small?[.06,.44,.03]:[.05,.34,.42,.24,.02],V(1,0,0),t=>mix([.035,.105,.02],[.05,.13,.025],t),.16).geo();
  const umb=(()=>{const G=new B(),n=small?20:40;for(let i=0;i<n;i++){const y=1-(i+.5)/n*1.05,r=Math.sqrt(Math.max(0,1-y*y)),a=i*2.399,c=V(Math.cos(a)*r,y*.72,Math.sin(a)*r),N=c.clone().normalize(),u=V().crossVectors(N,V(.3,1,.2)).normalize(),v=V().crossVectors(N,u),ph=rnd()*2,tn=rnd();
      for(let k=0;k<4;k++){const t=ph+k*PI/2,d=u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v,Math.sin(t)),s=V().crossVectors(N,d);
        G.strip([c.clone(),c.clone().addScaledVector(d,.17).addScaledVector(N,.03),c.clone().addScaledVector(d,.33)],[.06,.21,.03],s,q=>mix(mix([.72,.055,.02],[.85,.15,.025],tn),[.5,.03,.02],q<.1?1:0))}}return G.geo()})();
  {const L=new I,U=new I; sd=9;
   for(const [x0,y0,x1,y1] of LAY.ixora){const alongY=y1-y0>x1-x0,A=alongY?y1-y0:x1-x0,W=alongY?x1-x0:y1-y0,n=Math.round(A/.4);
    for(let i=0;i<n;i++)for(let j=0;j<2;j++){const p=(i+.5)/n*A+rr(-.03,.03),q=W*(j?.74:.26)+rr(-.03,.03),x=x0+(alongY?q:p),y=y0+(alongY?p:q),h=rr(.70,.82),R=rr(.27,.31),N=small?190:420;
      for(let k=0;k<N;k++){const v=Math.pow(rnd(),.75),a=rnd()*2*PI,sh=rnd()<.78?rr(.88,1.05):rr(.45,.85),pr=Math.pow(Math.sin(PI*(.12+.80*v)),.55),r=R*pr*sh;
        L.put(V(X(y)+Math.sin(a)*r,.06+(h-.12)*v*(.9+.1*sh),Z(x)+Math.cos(a)*r),a+rr(-.7,.7),rr(-.75,.35)-v*.25,rr(-.4,.4),rr(.085,.125),mix([.55,.6,.55],v>.75&&rnd()<.35?[2.0,1.5,1.0]:[1.15,1.15,1.05],Math.min(1,v*.7+sh*.4-.15)))}
      const nu=Math.round(rr(7,12));for(let k=0;k<nu;k++){const v=k<4?1:rr(.62,.95),a=k*2.4+rr(-.4,.4),r=R*(k<4?rr(.1,.6):Math.pow(Math.sin(PI*(.12+.80*v)),.55));U.put(V(X(y)+Math.sin(a)*r,.02+h*(v*.95),Z(x)+Math.cos(a)*r),rnd()*6,(1-v)*1.6,0,rr(.042,.062),rr(.85,1.12))}
    }}
   L.mesh(lf,M.leaf);U.mesh(umb,M.petal)}
  // ---- 4 ลิริโอเป้ (Liriope muscari): กอใบแถบโค้ง มีช่อดอกม่วงบ้าง
  const tuft=(n,L,w,g0,g1,sp,seg=3)=>{const G=new B();for(let i=0;i<n;i++){const a=i*2.399+rr(-.3,.3),o=rr(.6,1),P=arc(seg,L*rr(.7,1.05),rr(1.15,1.5),rr(-.9,.35)*sp,1.2).map(p=>p.applyAxisAngle(V(0,1,0),a).add(V(Math.sin(a)*.035*o,0,Math.cos(a)*.035*o))),tn=rnd();
      G.strip(P,P.map((_,k)=>w*(k===seg?.12:k===0?.7:1)),V(Math.cos(a),0,-Math.sin(a)),t=>mix(mix(g0,g1,tn).map(q=>q*(.45+.55*Math.min(1,t*1.8))),g1,t>.9?.4:0))}return G.geo()};
  sd=3; const lt=[0,1,2].map(()=>tuft(small?14:30,.40,small?.019:.011,[.03,.085,.02],[.075,.15,.035],1,small?2:3));
  const spike=(()=>{const G=new B();G.tube([V(0,0,0),V(0,.6,.02),V(0,1,.03)],[.007,.006,.004],()=>[.12,.10,.12],4);for(let i=0;i<26;i++){const t=.45+.55*i/26,a=i*2.4;const c=V(Math.sin(a)*.03*(1.15-t*.7),t,Math.cos(a)*.03*(1.15-t*.7)+.03*t);G.strip([c.clone().add(V(0,-.018,0)),c,c.clone().add(V(0,.02,0))],[.01,.04,.01],V(Math.cos(a),0,-Math.sin(a)),()=>mix([.22,.10,.42],[.36,.20,.58],rnd()))}return G.geo()})();
  const inR=([a,b,c,d],x,y,m=0)=>x>a-m&&x<c+m&&y>b-m&&y<d+m, hard=[...LAY.paths,...LAY.gravel], TR=LAY.palms;
  {const F=[new I,new I,new I],S=new I; sd=21; const st=small?.27:.225;
   for(const r of LAY.liriope)for(let x=r[0]+st/2;x<r[2]-.05;x+=st)for(let y=r[1]+st/2;y<r[3]-.05;y+=st){const px=x+rr(-.06,.06),py=y+rr(-.06,.06);
     if(hard.some(q=>inR(q,px,py,.07))||LAY.ixora.some(q=>inR(q,px,py,.02))||px<LOT[0]+.24||py<LOT[1]+.24||px>LOT[2]-.22||(HB&&px>HB[0]&&py>HB[1]&&px<HB[2]&&py<HB[3])||(LAY.keep||[]).some(k=>Math.hypot(k[0]-px,k[1]-py)<.27)||TR.some(t=>Math.hypot(t[0]-px,t[1]-py)<.24))continue;
     F[Math.floor(rnd()*3)].put(V(X(py),0,Z(px)),rnd()*6.3,rr(-.1,.1),rr(-.1,.1),rr(.75,1.1),[rr(.8,1.15),rr(.85,1.12),rr(.8,1.1)]); if(rnd()<.16)S.put(V(X(py),.03,Z(px)),rnd()*6,rr(-.12,.12),rr(-.12,.12),rr(.32,.42),1)}
   F.forEach((f,i)=>f.mesh(lt[i],M.soft));S.mesh(spike,M.petal)}
  // ---- 5 หญ้านวลน้อย
  {sd=31;const g=(()=>{const G=new B();for(let i=0;i<(small?50:110);i++){const x=rr(-.125,.125),z=rr(-.125,.125),a=rnd()*6.3,h=rr(.022,.042),l=rr(.2,.9)*h,tn=rnd();G.strip([V(x,0,z),V(x+Math.sin(a)*l,h,z+Math.cos(a)*l)],[small?.006:.0042,.0012],V(Math.cos(a),0,-Math.sin(a)),t=>mix([.05,.10,.02],mix([.10,.20,.035],[.19,.27,.06],tn),t))}return G.geo()})();
   const F=new I;for(const r of LAY.lawn){for(let x=r[0]+.1;x<r[2]-.05;x+=.2)for(let y=r[1]+.1;y<r[3]-.05;y+=.2)F.put(V(X(y),.012,Z(x)),Math.floor(rnd()*4)*PI/2+rr(-.2,.2),0,0,1,rr(.88,1.1))}const m=F.mesh(g,M.soft);m&&(m.castShadow=false)}
  // ---- 6 เฟิร์นบอสตัน
  {sd=41;const FN={bare:.08,pairs:small?16:32,len:.115,wid:small?.055:.036,vee:.12,droop:.25,g0:[.05,.14,.022],g1:[.11,.235,.04],stem:[.13,.16,.04],seg:small?1:2,fwd:[1.35,1.0]}, g=[frond({...FN,a:1.35,b:-.5}),frond({...FN,a:1.0,b:-.75})],F=[new I,new I];
   const fern=(x,y,h,s,n)=>{for(let i=0;i<n;i++){const v=i<n*.45?0:1;F[v].put(V(X(y),h,Z(x)),i*2.399+rr(-.2,.2),rr(-.12,.12),rr(-.2,.2),s*rr(.75,1.08),mix([1.15,1.12,.95],[.68,.78,.72],i/n))}};
   for(const r of LAY.fern)for(let x=r[0]+.28;x<r[2]-.1;x+=.46)for(let y=r[1]+.25;y<r[3]-.1;y+=.42){if(LAY.rhapis.some(q=>Math.hypot(q[0]-x,q[1]-y)<.42))continue;fern(x+rr(-.06,.06),y+rr(-.06,.06),.02,rr(.42,.55),small?16:24)}
   for(const [x,y] of LAY.pots){pot(x,y,.20,.34);fern(x,y,.31,.46,small?22:34)} F.forEach((f,i)=>f.mesh(g[i],M.soft))}
  // ---- พื้น: แผ่นทางเดิน กรวด ดินแปลงปลูก
  const flat=(rs,h,name,c,cut=0)=>{const p=[],ix=[],n=[];const box=(x0,y0,x1,y1)=>{const g=new T.BoxGeometry(y1-y0,h,x1-x0).translate(X((y0+y1)/2),h/2,Z((x0+x1)/2)),b=p.length/3;p.push(...g.attributes.position.array);n.push(...g.attributes.normal.array);ix.push(...[...g.index.array].map(i=>i+b))};
    for(const [a,b,c1,d] of rs){if(!cut){box(a,b,c1,d);continue}const ly=d-b>c1-a,A=ly?d-b:c1-a,m=Math.max(1,Math.round(A/cut));for(let i=0;i<m;i++){const s=A*i/m+.008,e=A*(i+1)/m-.008;ly?box(a+.01,b+s,c1-.01,b+e):box(a+s,b+.01,a+e,d-.01)}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setIndex(ix);const m=solid(g,name,c,.9,ground);m.castShadow=false;return m};
  flat([...LAY.liriope,...LAY.ixora,...LAY.fern],.004,'pl_soil',[.075,.05,.03]); flat(LAY.lawn,.008,'pl_turf',[.09,.15,.03]);
  flat(LAY.gravel,.014,'pl_gravel',[.42,.38,.32]); flat(LAY.paths,.035,'pl_path',[.44,.38,.31],.6);
  palms(height);
  const tris=()=>{let n=0;group.traverse(o=>{if(o.isMesh)n+=(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1)});return Math.round(n)};
  return {group,ground,mask,solids,setHeight:palms,tris};
}
root.PlantsKit = { addPlants };
})(typeof self !== 'undefined' ? self : this);

const S0=require('./srv'),fs=require('fs');(async()=>{const {br,pg}=await S0.open({viewport:{width:1600,height:900},deviceScaleFactor:1.5,theme:'plain'});
const m=fs.readFileSync(process.argv[2],'utf8');await pg.evaluate(m=>loadModel(m,'t11.bm.json'),m);await pg.evaluate(()=>document.querySelector('#tabs [data-tab=model]').click());await pg.waitForTimeout(4000);
await pg.evaluate(()=>{document.querySelector('#b-side-close')?.click();try{S.viewer.setSolid(true)}catch(e){}});
const cam=async(n,p,t,f)=>{await pg.evaluate(([p,t])=>{const v=S.viewer,q=(a)=>new THREE.Vector3(a[0],a[2],-a[1]);v.controls.target.copy(q(t));v.camera.position.copy(q(p));v.camera.updateProjectionMatrix();v._moved&&v._moved()},[p,t]);if(f)await pg.evaluate(f);await pg.waitForTimeout(1500);await pg.screenshot({path:`shots/${n}.png`,clip:{x:0,y:150,width:1600,height:640}})};
console.log(await pg.evaluate(()=>{const b=new THREE.Box3().setFromObject(S.viewer.scene);return JSON.stringify([b,Object.keys(S.viewer).slice(0,60)])}));
await cam('iso',[-18,-32,24],[29,10,2]);await cam('rear',[78,58,24],[29,12,2]);await cam('side1',[-34,11,8],[0,11,3.5]);await cam('front',[29,-48,6],[29,0,3]);await cam('close_front',[24,-14,6],[34,3,1.5]);
const hide="S.viewer.setVisible('หลังคา',false)";await cam('noroof',[-8,-22,34],[29,10,0],hide);await cam('noroof2',[66,40,26],[36,14,0]);await cam('close_wc',[-6,30,12],[6,18,1]);
console.log('errs',pg.errs);await br.close()})().catch(e=>{console.log('CRASH',e.message.slice(0,600));process.exit(1)})

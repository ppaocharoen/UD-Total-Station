const src=require('fs').readFileSync('shot.js','utf8').split('await cam(\'iso\'')[0];
eval(src.replace("require('./srv')","require('/tmp/w/srv')")+`
await cam('s2_iso',[-18,-32,24],[29,10,2]);
const V=(n,b)=>"S.viewer.setVisible('"+n+"',"+b+")";
await cam('s2_roofsteel',[-14,-22,20],[24,10,4],V('หลังคา',false));
await cam('s2_eave',[-7,-7,7.5],[3,3,5]);
await cam('s2_ridge',[-9,6,9],[3,11,7]);
await cam('s2_frame',[-14,-26,22],[26,10,2],V('ผนัง',false));
await cam('s2_front',[24,-14,6],[34,3,1]);
await cam('s2_found',[-10,-14,-3],[10,6,-1]);
console.log(await pg.evaluate(()=>[...document.querySelectorAll('[data-layer],.lay,.vis')].map(e=>e.textContent).join('|').slice(0,500)));
console.log('errs',pg.errs);await br.close()})().catch(e=>{console.log('CRASH',e.message.slice(0,600));process.exit(1)})`);

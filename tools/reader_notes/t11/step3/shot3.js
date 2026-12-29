const src=require('fs').readFileSync('shot.js','utf8').split('await cam(\'iso\'')[0];
eval(src.replace("require('./srv')","require('/tmp/w/srv')")+`
await pg.evaluate(()=>{S.viewer.setVisible('หลังคา',false);S.viewer.setVisible('โครงหลังคาเหล็ก',false);S.viewer.setXray(true)});
const RB=async(ids)=>pg.evaluate(ids=>S.viewer.setRebar(ids),ids);
await RB(['F1-1A','PD-1A','PD-1Aj','C-1Aj','C-1A','F1-1B','PD-1B','PD-1Bj','C-1Bj']);await cam('s3_foot',[-2.6,-3,1.2],[0,.8,-.5]);
await RB(['S-RP2-L1','S-RP2-1','S-RP2-L2','S-RP2-2','S-WT4','S-RP1-L1','S-RP1-1','S-RP1-L2','S-RP1-2','S-RP1-L3','ST-02']);await cam('s3_ramp',[34,-7,5],[36,2,.3]);
await RB(['S-T08','S-T07','S-SH1','S-STO','S-T04']);await cam('s3_slab',[4,3.5,4],[5,8.5,.6]);
await RB(await pg.evaluate(()=>S.model.members.filter(x=>/^(B|RB|GB|G-|W-|C-|PD)/.test(x.id)).map(x=>x.id)));await cam('s3_frame',[-8,-10,8],[8,8,1]);

console.log('errs',pg.errs);await br.close()})().catch(e=>{console.log('CRASH',e.message.slice(0,600));process.exit(1)})`);

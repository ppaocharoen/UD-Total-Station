const src=require('fs').readFileSync('shot.js','utf8').split('await cam(\'iso\'')[0];
eval(src.replace("require('./srv')","require('/tmp/w/srv')")+`
const miss=await pg.evaluate(()=>S.model.finishes.filter(f=>!(S.viewer.byId[f.id]||[]).length&&!(S.viewer.byId[f.id]&&S.viewer.byId[f.id].id)).map(f=>f.id));console.log('ไม่ขึ้น 3D',miss.length,miss.slice(0,30).join(' '));
const G=process.argv[3]||'a',hr="S.viewer.setVisible('หลังคา',false);S.viewer.setVisible('โครงหลังคาเหล็ก',false);S.viewer.setVisible('เหล็กรูปพรรณ',false);S.viewer.setVisible('ฝ้า',false)";
if(G==='a'){await cam('s4_iso',[-18,-32,24],[29,10,2]);await cam('s4_front',[29,-40,6],[29,0,3]);await cam('s4_side',[-26,8,7],[0,11,3.5]);await cam('s4_entry',[28,-12,4],[33,2,1.8]);await cam('s4_eave',[-6,-8,1.6],[6,2,3.6]);await cam('s4_rear',[78,52,20],[29,12,2])}
else{await pg.evaluate(hr);await cam('s4_top',[29,-8,42],[29,11,0]);await cam('s4_wcNW',[4.4,13.5,8.5],[4.4,20.6,1]);await cam('s4_wcSW',[4.4,16,8.5],[4.4,8,1]);await cam('s4_br1',[11.8,16.5,7],[11.8,23,1]);await cam('s4_stair3',[29.4,30,4.5],[29.4,22,.8]);await cam('s4_ramp',[42,-7,4],[36,2,.4]);await cam('s4_ne',[56,13,8],[55,20.5,1]);await cam('s4_st4',[66,6,4],[59,10,1])}
console.log('errs',pg.errs);await br.close()})().catch(e=>{console.log('CRASH',e.message.slice(0,600));process.exit(1)})`);

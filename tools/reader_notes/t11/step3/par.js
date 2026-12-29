const R=require('/home/user/UD-Total-Station/lib/rebartk.js'),m=JSON.parse(require('fs').readFileSync(process.argv[2]));
const c=R.compute(m),q=(m.quantities.items||m.quantities.rows);const L=Array.isArray(c)?c:(c.items||c.rows);
for(const a of L){const b=q.find(x=>x.key===a.key||x.name===a.name);console.log(a.name,(+a.qty).toFixed(3),b?(+b.qty).toFixed(3):'-',b&&Math.abs(a.qty-b.qty)<.01?'=':'!!')}
if(process.argv[3])for(const id of process.argv[3].split(',')){console.log('##',id);for(const x of q)if(x.calc&&x.calc[id]&&/rebar|wire|เหล็ก/.test(x.key+x.name))console.log(' ',x.name.slice(0,30),x.calc[id].map(l=>l.map?l.join(' '):JSON.stringify(l)).join(' ; ').slice(0,900))}

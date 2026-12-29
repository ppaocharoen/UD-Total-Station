const C=require('/home/user/UD-Total-Station/lib/clash.js'),fs=require('fs');const m=JSON.parse(fs.readFileSync(process.argv[2]));
const r=(C.check||C.BmClash.check)(m,{});const L=r.issues||r.items||r.list||r;if(!Array.isArray(L)){console.log(Object.keys(r));process.exit()}
const g={};for(const x of L){const k=[x.sev||x.level||x.severity,x.code||x.rule||x.kind].join(' ');(g[k]=g[k]||[]).push(x)}
for(const k in g){console.log('##',k,g[k].length);for(const x of g[k].slice(0,+process.argv[3]||5))console.log('  ',JSON.stringify(x).slice(0,330))}

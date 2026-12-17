import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
const bundle=await build({entryPoints:[fileURLToPath(new URL('../cloudflare/worker.js',import.meta.url))],bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers'],logLevel:'error'});
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'v394-fighter-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',bindings:{TEMPLE_ADMIN_KEY:'local-fixture-only',SPACE_PAINT_SUSPENDED:'true',TEMPLE_PREVIEW:'true',PREVIEW_SHA:'fixture'},durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],host:'127.0.0.1',port:0}));
try{
 const base=await mf.ready;
 const call=async(path,body,token)=>{
  const response=await fetch(new URL(path,base),{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  const data=await response.json();assert.equal(response.status,200,JSON.stringify(data));return data;
 };
 assert.equal((await call('/health')).features.freeFighterJoinV394,true);
 const gm=await call('/api/join',{mode:'guest',name:'Ely',color:'#43b59a',previewGmKey:'local-fixture-only'});
 assert.equal(gm.role,'fighter');
 const seats=new Set([gm.seat]);
 for(let i=0;i<8;i++){
  const p=await call('/api/join',{mode:'guest',name:'Fighter-'+i,color:'#43b59a'});
  assert.equal(p.role,'fighter');assert.ok(!seats.has(p.seat));seats.add(p.seat);
 }
 const view=await call('/api/role',{role:'spectator',gmPreview:true},gm.token);
 assert.equal(view.role,'spectator');assert.ok(!seats.has(view.seat));
 const next=await call('/api/join',{mode:'guest',name:'Fighter-next',color:'#43b59a'});
 assert.equal(next.role,'fighter');assert.ok(!seats.has(next.seat));assert.notEqual(next.seat,view.seat);
 const back=await call('/api/role',{role:'fighter',gmPreview:true},gm.token);
 assert.equal(back.role,'fighter');assert.equal(back.seat,gm.seat);
 console.log('V394: ten fighter joins, unique seats and GM preview restoration verified');
}finally{await mf.dispose();}

import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import WebSocket from 'ws';
import {PLAYER_SPAWNS} from '../src/shared/arena.js';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
const bundle=await build({entryPoints:[fileURLToPath(new URL('../cloudflare/worker.js',import.meta.url))],bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers'],logLevel:'error'});
const production=process.env.MASK_PRODUCTION_FIXTURE==='1';
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'v482-mask-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',bindings:{TEMPLE_ADMIN_KEY:'local-fixture-only',SPACE_PAINT_SUSPENDED:'true',...(!production?{TEMPLE_PREVIEW:'true',PREVIEW_SHA:'fixture'}:{})},durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],host:'127.0.0.1',port:0}));
let socket;
try{
 const base=await mf.ready;
 const call=async(path,body,token,status=200)=>{
  const response=await fetch(new URL(path,base),{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  const data=await response.json();assert.equal(response.status,status,JSON.stringify(data).slice(0,400));return data;
 };
 const artist=await call('/api/join',{mode:'guest',name:'Mask Author',color:'#43b59a'}),buyer=await call('/api/join',{mode:'guest',name:'Mask Buyer',color:'#abcdef'});
 const url=new URL('/api/socket',base);url.protocol='ws:';url.searchParams.set('patch','2');url.searchParams.set('token',artist.token);
 socket=new WebSocket(url);const events=[];socket.on('message',raw=>events.push(JSON.parse(String(raw))));
 await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
 const until=async fn=>{const end=Date.now()+5000;while(!fn()){if(Date.now()>end)throw Error('Socket timed out');await new Promise(r=>setTimeout(r,10));}};
 await until(()=>events.some(x=>x.type==='welcome'));
 socket.send(JSON.stringify({type:'state',data:{position:PLAYER_SPAWNS[artist.seat],rotation:0,animation:'idle',visible:true,seq:1}}));
 await until(()=>events.some(x=>x.type==='state-ack'&&x.data.seq===1));
 const action=(user,action,args={},status=200,requestId=crypto.randomUUID())=>call('/api/action',{action,requestId,...args},user.token,status);
 const mask={name:'Little Face',artistName:'Fake',ownerKey:buyer.self.key,strokes:[{tool:'brush',size:4,opacity:1,color:'#ff2299',points:[[.2,.2],[.7,.7]]}]};
 const status=await call('/health',undefined);assert.equal(status.features.maskDrawingV483,true);
 const before=await call('/api/world',undefined,artist.token);
 assert.equal(before.world.profile.maskScrolls,3);assert.equal(before.world.profile.monsterScrolls,3);
 const gm=await call('/api/join',{mode:'guest',name:'Ely',color:'#43b59a',...(production?{memoryCode:'local-fixture-only'}:{previewGmKey:'local-fixture-only'})});
 assert.equal(gm.self.profile.admin,true);
 await action(buyer,'gm-mask-scroll',{targetKey:artist.self.key},400);
 const giftId=crypto.randomUUID();await action(gm,'gm-mask-scroll',{targetKey:artist.self.key},200,giftId);await action(gm,'gm-mask-scroll',{targetKey:artist.self.key},200,giftId);
 const gifted=await call('/api/world',undefined,artist.token);assert.equal(gifted.world.profile.maskScrolls,4);assert.equal(gifted.world.profile.lastWingCanvasGrant.reward,'mask');
 const req=crypto.randomUUID(),saved=await action(artist,'create-preview-mask',{mask},200,req);
 assert.equal(saved.savedWing.artistName,'Mask Author');assert.equal(saved.savedWing.ownerKey,artist.self.key);
 const duplicate=await action(artist,'create-preview-mask',{mask},200,req);assert.equal(duplicate.personalMaskId,saved.personalMaskId);
 const id=saved.personalMaskId;
 await action(buyer,'artist-list',{wingId:id,price:100},400);
 const listed=await action(artist,'artist-list',{wingId:id,price:123});
 assert.equal(listed.artistListedWingId,id);
 const read=await call('/api/world',undefined,buyer.token);assert.equal(read.world.customWings.find(x=>x.id===id).artistListing.price,123);
 const sale=await action(buyer,'artist-buy',{wingId:id,price:123});assert.equal(sale.artistPurchasedWingId,id);assert.ok(sale.world.profile.inventory.includes(id));
 await action(buyer,'artist-list',{wingId:id,price:200},400);
 await action(buyer,'equip',{itemId:id});
 const b=await call('/api/world',undefined,buyer.token),a=await call('/api/world',undefined,artist.token);
 assert.equal(b.world.profile.equipment.head,id);assert.equal(b.world.customWings.find(x=>x.id===id).artistName,'Mask Author');assert.ok(a.world.profile.inventory.includes(id));assert.equal(a.world.profile.artistMarketGift.coins,123);
 assert.equal(a.world.profile.maskScrolls,3);assert.equal(a.world.profile.monsterScrolls,3);
 if(production){
  const code=await call('/api/save-code',{},artist.token);
  const returning=await call('/api/join',{mode:'guest',name:'Mask Author',color:'#43b59a',memoryCode:code.code});
  assert.equal(returning.self.key,artist.self.key);assert.equal(returning.self.profile.maskScrolls,3);assert.equal(returning.self.profile.monsterScrolls,3);
 }
 console.log('V484_MASK_MARKET_WORKER_OK: welcome grants, authorized GM gift replay, creation/listing/purchase/equip/earnings; production='+production);
}finally{socket?.close();await mf.dispose();}

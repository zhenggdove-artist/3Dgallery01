import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {PLATFORMS,PLAYER_SPAWNS} from '../src/shared/arena.js';
import {encodeCollectPng} from '../cloudflare/collect-thumbnail.js';
import WebSocket from 'ws';
const bundle=await build({entryPoints:[fileURLToPath(new URL('../cloudflare/worker.js',import.meta.url))],bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers'],logLevel:'error'});
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'v172-social-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',bindings:{TEMPLE_ADMIN_KEY:'local-fixture-only',SPACE_PAINT_SUSPENDED:'true',TEMPLE_PREVIEW:'true',PREVIEW_SHA:'fixture'},durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],host:'127.0.0.1',port:0}));
let ownerSocket;
try{
 const base=await mf.ready;
 const call=(path,body,token)=>fetch(new URL(path,base),{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 const checked=async r=>{const res=await r,data=await res.json();assert.equal(res.status,200,JSON.stringify(data));return data;};
 const cap=await checked(call('/api/social-capabilities'));assert.equal(cap.preview,true);assert.equal(cap.commit,'fixture');
 const a=await checked(call('/api/join',{mode:'guest',name:'Commenter A',color:'#43b59a'})),b=await checked(call('/api/join',{mode:'guest',name:'Commenter B',color:'#abcdee'}));
 const gm=await checked(call('/api/join',{mode:'guest',name:'Ely',color:'#43b59a',memoryCode:'local-fixture-only'}));assert.equal(gm.self.profile.admin,true);
 const path='/api/artwork-comments?id='+encodeURIComponent(PLATFORMS[1].id);
 assert.equal((await call(path)).status,401);assert.equal((await call(path,{text:'   '},a.token)).status,400);assert.equal((await call(path,{text:'x'.repeat(501)},a.token)).status,400);
 const model=await checked(call('/api/artwork-comments?id='+PLATFORMS[0].id,{text:'model'},a.token));assert.equal(model.credit,1);
 const one=await checked(call(path,{text:'<plain text>',author:'spoof'},a.token));assert.equal(one.comment.author,'Commenter A');assert.equal(one.credit,1);
 const read=await checked(call(path,undefined,b.token));assert.equal(read.comments[0].text,'<plain text>');assert.equal(read.comments[0].author,'Commenter A');assert.equal(read.more,false);
 const repeat=await checked(call(path,{text:'Repeat by A'},a.token));assert.equal(repeat.credit,1);
 const second=await checked(call(path,{text:'Second'},b.token));assert.equal(second.credit,2);
 const all=await checked(call(path,undefined,a.token));assert.equal(all.comments.length,3);assert.equal(all.credit,2);
 // Actual Worker + SQLite + accepted owner pose: generate a legitimate atlas
 // and award only ten max HP per successful comment, not per retry.
 assert.equal(cap.monsterComments,true);
 const socketUrl=new URL('/api/socket?token='+a.token,base);socketUrl.protocol='ws:';
 ownerSocket=new WebSocket(socketUrl);
 const waitMessage=type=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{ownerSocket.off('message',listener);reject(Error('missing '+type));},12000);
  const listener=raw=>{const event=JSON.parse(String(raw));if(event.type===type||event.type==='state-rejected'){clearTimeout(timer);ownerSocket.off('message',listener);if(event.type==='state-rejected')reject(Error(JSON.stringify(event)));else resolve(event);}};
  ownerSocket.on('message',listener);ownerSocket.once('error',reject);
 });
 await waitMessage('welcome');
 const ack=waitMessage('state-ack');
 ownerSocket.send(JSON.stringify({type:'state',data:{position:[...PLAYER_SPAWNS[a.seat]],rotation:0,animation:'idle',visible:true,seq:1}}));
 await ack;
 const png=await encodeCollectPng({width:1024,height:512,data:new Uint8Array(1024*512*4).fill(255)});
 const media=await checked(fetch(new URL('/api/media',base),{method:'POST',headers:{Authorization:'Bearer '+a.token,'Content-Type':'image/png'},body:png}));
 const act=(action,data={})=>checked(call('/api/action',{action,requestId:crypto.randomUUID(),...data},a.token));
 const draw=await act('redeem-monster-scroll',{paper:{name:'Reviewable guardian',quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1,path:'direct'},media});
 assert.equal(draw.guardSummoned,true);
 const monsterPath='/api/monster-comments?id='+draw.monsterId,details='/api/guard-detail?id='+draw.monsterId;
 const verifyDetail=async()=>{
  const d=await checked(call(details,undefined,a.token));
  for(const field of ['level','xp','xpRequired','hp','maxHp','damage','defense','drive','pace'])assert.ok(Number.isFinite(d[field]),field);
  assert.ok(d.xpRequired>0&&d.maxHp>0&&Array.isArray(d.skills)&&d.skills.length>=1&&typeof d.path==='string');
  return d;
 };
 const hp=(await verifyDetail()).maxHp;
 assert.equal((await call(details,undefined,b.token)).status,404);
 assert.equal((await call(details)).status,401);
 assert.equal((await call(monsterPath)).status,401);
 assert.equal((await call(monsterPath,{text:'self',requestId:crypto.randomUUID()},a.token)).status,404);
 const review={text:'<em>Interesting guardian</em>',requestId:crypto.randomUUID()};
 const result=await checked(call(monsterPath,review,b.token));assert.equal(result.maxHp,hp+10);assert.equal(result.count,1);
 const retry=await checked(call(monsterPath,review,b.token));assert.equal(retry.replayed,true);assert.equal(retry.count,1);
 assert.equal((await verifyDetail()).maxHp,hp+10);
 const readReviews=await checked(call(monsterPath,undefined,b.token));assert.equal(readReviews.comments[0].text,review.text);assert.equal(readReviews.comments[0].author,'Commenter B');
 await act('guard-stow',{guardId:draw.monsterId});assert.equal((await verifyDetail()).maxHp,hp+10);
 await act('guard-equip',{guardId:draw.monsterId});assert.equal((await verifyDetail()).maxHp,hp+10);
 console.log('V445 guardian review Worker verified: real socket, drawing, authorized commentary, idempotent +10 HP, stored/resummoned vitality.');
 console.log('V172 social Worker verified: isolated preview, GM key, authenticated plain-text comments, validation and cross-player persistence.');
}finally{ownerSocket?.close();await mf.dispose();}

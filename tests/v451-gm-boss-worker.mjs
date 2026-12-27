import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import WebSocket from 'ws';
import {PLAYER_SPAWNS} from '../src/shared/arena.js';
import {applyWorldPatch} from '../src/shared/world-patch.js';
import {deflateSync} from 'node:zlib';
// Generate a real transparent PNG atlas locally, with no external media.
function crc(data){let c=0xffffffff;for(const b of data){c^=b;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(tag,data){const payload=Buffer.concat([Buffer.from(tag),data]),n=Buffer.alloc(4),check=Buffer.alloc(4);n.writeUInt32BE(data.length);check.writeUInt32BE(crc(payload));return Buffer.concat([n,payload,check]);}
const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(1024,0);ihdr.writeUInt32BE(512,4);ihdr[8]=8;ihdr[9]=6;
const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(Buffer.alloc(512*(1+1024*4),0))),chunk('IEND',Buffer.alloc(0))]);
const bundle=await build({stdin:{contents:`
import worker,{TempleRoom as Room} from './worker.js';
export default worker;
export class TempleRoom extends Room {
 async fetch(request){
 const url=new URL(request.url);
 // Test-only endpoint deliberately never compiled into the production worker.
 if(url.pathname==='/api/test-fatal-boss-hit'){
  const body=await request.json(),session=await this.authSession(body.token);
  if(!session)return Response.json({error:'Session'}, {status:401});
  const world=this.world(),mob=world.monsters.find(m=>m.active&&m.wildSpawnId===body.bossId);
  if(!mob)return Response.json({error:'No live boss'}, {status:400});
  const now=Date.now();
  mob.position=[75,0,0];delete mob.bossSanctuaryRevealUntil;mob.hp=1;
  mob.effects={burn:{owner:session.profile_key,power:30,next:now,until:now+2000}};
  this.sql.exec('UPDATE sessions SET state=? WHERE id=?',JSON.stringify({position:[75,0,1],rotation:0,animation:'idle',visible:true}),session.id);
  this.save(world);await this.tick();
  // Force a cold durable read, not a saved-in-memory result.
  this.readSnapshot=null;this.combatStateCache=null;this.committedPayload=null;this.combatRows=null;
  return Response.json({drops:this.world().groundDrops.filter(d=>d.kind==='artist-boss-reward'||d.kind==='artist-boss-monster-reward')});
 }
 return super.fetch(request);
 }
}
`,resolveDir:fileURLToPath(new URL('../cloudflare/',import.meta.url)),sourcefile:'boss-test-only.mjs'},bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers'],logLevel:'error'});
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'v451-boss-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',bindings:{TEMPLE_ADMIN_KEY:'local-fixture-only',SPACE_PAINT_SUSPENDED:'true',TEMPLE_PREVIEW:'true',PREVIEW_SHA:'fixture'},durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],host:'127.0.0.1',port:0}));
let socket;
try{
 const base=await mf.ready;
 const call=async(path,body,token,type='application/json',status=200)=>{
  const response=await fetch(new URL(path,base),{method:body===undefined?'GET':'POST',headers:{'Content-Type':type,...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:type==='application/json'?JSON.stringify(body):body,signal:AbortSignal.timeout(15000)});
  const data=await response.json();assert.equal(response.status,status,JSON.stringify(data).slice(0,300));return data;
 };
 const gm=await call('/api/join',{mode:'guest',name:'Ely',color:'#43b59a',previewGmKey:'local-fixture-only'});
 const p=await call('/api/join',{mode:'guest',name:'Author',color:'#abcdef'});
 const action=(token,action,args={},status=200)=>call('/api/action',{action,requestId:crypto.randomUUID(),...args},token,'application/json',status);
 await action(gm.token,'gm-boss-scroll',{targetKey:p.self.key});
 const url=new URL('/api/socket',base);url.protocol='ws:';url.searchParams.set('patch','2');url.searchParams.set('token',p.token);
 socket=new WebSocket(url);const wire=[];let socketWorld;socket.on('message',raw=>{const msg=JSON.parse(String(raw));wire.push(msg);if(msg.type==='welcome')socketWorld=msg.data.world;else if(msg.type==='world')socketWorld=msg.data;else if(msg.type==='world-patch')socketWorld=applyWorldPatch(socketWorld,msg.data);});
 await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
 const until=async fn=>{const deadline=Date.now()+5000;while(!fn()){if(Date.now()>deadline)throw Error('Socket state timed out');await new Promise(r=>setTimeout(r,10));}};
 await until(()=>wire.some(m=>m.type==='welcome'));
 socket.send(JSON.stringify({type:'state',data:{position:PLAYER_SPAWNS[p.seat],rotation:0,animation:'idle',visible:true,seq:1}}));
 await until(()=>wire.some(m=>m.type==='state-ack'&&m.data.seq===1));
 const media=await call('/api/media',png,p.token,'image/png');
 const drawn=await action(p.token,'redeem-boss-scroll',{media,paper:{name:'A',wild:false,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1}});
 const id=drawn.wildSpawnId;assert.ok(id);
 await action(gm.token,'gm-monster-scroll',{targetKey:p.self.key});
 const guard=await action(p.token,'redeem-monster-scroll',{media,paper:{name:'Guardian',wild:false,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1}});
 assert.ok(guard.guardSummoned);
 assert.equal(wire.find(m=>m.type==='welcome').data.guardFastV474,true);
 const before=await call('/api/world',undefined,p.token);
 const stableOrder=before.world.profile.guards.map(g=>g.id);
 const fastGuard=async(action,requestId=crypto.randomUUID())=>{
  const count=wire.length;
  socket.send(JSON.stringify({type:'combat-action',data:{action,requestId,guardId:guard.monsterId,fastActionV087:true}}));
  await until(()=>wire.slice(count).some(m=>m.type==='combat-result'&&m.data.requestId===requestId));
  const response=wire.slice(count).find(m=>m.type==='combat-result'&&m.data.requestId===requestId).data;
  assert.equal(response.status,200);assert.ok(response.result.ok);assert.ok(!response.result.world);
  await until(()=>socketWorld?.revision>=response.result.worldRevision);
  return response.result;
 };
 const stowRequest=crypto.randomUUID();
 const stow=await fastGuard('guard-stow',stowRequest);
 assert.equal(socketWorld.profile.guards.find(g=>g.id===guard.monsterId).equipped,false);
 assert.deepEqual(socketWorld.profile.guards.map(g=>g.id),stableOrder);
 assert.deepEqual(await fastGuard('guard-stow',stowRequest),stow,'replayed receipt must not toggle again');
 await fastGuard('guard-equip');
 assert.equal(socketWorld.profile.guards.find(g=>g.id===guard.monsterId).equipped,true);
 assert.deepEqual(socketWorld.profile.guards.map(g=>g.id),stableOrder);

 const attack=await call('/api/action',{action:'guard-command-attack',requestId:crypto.randomUUID()},p.token);assert.equal(attack.notice,'Guardians: attack mode.');
 const back=await call('/api/action',{action:'guard-command-back',requestId:crypto.randomUUID()},p.token);assert.equal(back.notice,'Guardians: retreat.');
 await call('/api/chat',{text:'/attack'},p.token,'application/json',400);await call('/api/chat',{text:'/back'},p.token,'application/json',400);assert.ok(!wire.some(m=>m.type==='chat'&&['/attack','/back'].includes(m.data?.text)));

 // A real API save followed by a new world read, combat delta, immediate
 // defeat, durable reload and pickup. Change an already-saved reward.
 await action(gm.token,'gm-boss-scroll',{targetKey:p.self.key});
 const dream=await action(p.token,'redeem-boss-scroll',{media,paper:{name:'dream',wild:false,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1}});
 assert.ok(dream.wildSpawnId);await call('/api/gm/entry-settings',{seasonBossId:dream.wildSpawnId},gm.token);
 assert.equal((await call('/api/boss-spotlight',undefined,p.token)).boss.name,'dream');
 const rewardPath='/api/gm/boss-reward?id='+id;
 const rewardView=await call(rewardPath,undefined,gm.token);assert.ok(rewardView.options.some(o=>o.id===guard.monsterId));
 const otherGuard=await action(gm.token,'gm-monster-scroll',{targetKey:p.self.key});
 const second=await action(p.token,'redeem-monster-scroll',{media,paper:{name:'Other guardian',wild:false,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1}});
 await call('/api/gm/boss-reward',{bossId:id,selection:{kind:'monster',id:guard.monsterId}},gm.token);
 const independentlySaved=await call('/api/gm/boss-reward',{bossId:id,selection:{kind:'monster',id:second.monsterId}},gm.token);
 assert.equal(independentlySaved.featured,false);assert.equal((await call('/api/boss-spotlight',undefined,p.token)).boss.id,dream.wildSpawnId);
 const changed=await call('/api/gm/boss-reward',{bossId:id,action:'feature',featured:true,expectedFeaturedId:dream.wildSpawnId},gm.token);
 assert.equal(changed.featured,true);assert.equal(changed.featuredBossName,'A');
 assert.deepEqual(changed.selection,{kind:'monster',id:second.monsterId});
 assert.deepEqual((await call(rewardPath,undefined,gm.token)).selection,changed.selection);
 const spotlight=await call('/api/boss-spotlight',undefined,p.token);assert.equal(spotlight.boss.id,id);assert.equal(spotlight.boss.reward.id,second.monsterId);assert.equal(spotlight.boss.reward.count,1);
 const killed=await call('/api/test-fatal-boss-hit',{token:p.token,bossId:id},p.token);
 assert.equal(killed.drops.length,1);assert.equal(killed.drops[0].sourceId,second.monsterId);
 const drop=killed.drops[0];const received=await action(p.token,'pickup-drop',{dropId:drop.id});
 assert.ok(received.guardId);assert.notEqual(received.guardId,second.monsterId);
 assert.equal((await call('/api/guard-detail?id='+received.guardId,undefined,p.token)).artistName,'Author');
 assert.deepEqual((await call(rewardPath,undefined,gm.token)).selection,changed.selection);
 await action(gm.token,'gm-wild-monster-respawn',{id,gmWildControlsV451:true});

 // Verify cross-category changes from an already-live boss: actual artist
 // drawing APIs, persistent GM readback, visible reward and exact pickup.
 await action(gm.token,'gm-mask-scroll',{targetKey:p.self.key});
 const mask=await action(p.token,'create-preview-mask',{mask:{name:'Author mask',strokes:[{tool:'brush',size:12,opacity:1,color:'#ff0033',points:[[.2,.2],[.8,.8]]}]}});
 await action(gm.token,'gm-wing-canvas',{targetKey:p.self.key});
 const wing=await action(p.token,'redeem-wing-design',{wing:{name:'Author wing',drawRatePct:0,tier:3,ability:'guardian',impulse:18,gravity:.2,flapMs:180,color:'#e4a0c0',shape:'freehand',scaleX:1,scaleY:1,outline:[[.1,.3],[.2,.1],[.9,.2],[.85,.8],[.15,.75]],strokes:[]}});
 for(const [kind,asset] of [['wing',wing.personalWingId],['headwear',mask.personalMaskId]]){
  const saved=await call('/api/gm/boss-reward',{bossId:id,selection:{kind,id:asset}},gm.token);
  assert.deepEqual(saved.effectiveIds,[asset]);assert.deepEqual((await call(rewardPath,undefined,gm.token)).selection,{kind,id:asset});
  const selected=(await call('/api/boss-spotlight',undefined,p.token)).boss.reward;
  assert.equal(selected.id,asset);assert.ok(Number.isSafeInteger(selected.artRevision));assert.equal(selected.strokes,undefined);
  const scoped='/api/boss-spotlight?rewardId='+encodeURIComponent(asset)+'&artRevision='+selected.artRevision;
  await call(scoped,undefined,undefined,'application/json',401);
  const {item}=await call(scoped,undefined,p.token);
  assert.equal(item.id,asset);assert.equal(item.artRevision,selected.artRevision);
  assert.equal(item.design,kind==='wing'?'painted-wing':'painted-mask');
  assert.ok(!Object.hasOwn(item,'ownerKey')&&!Object.hasOwn(item,'artistKey')&&!Object.hasOwn(item,'owner'));
  assert.ok(!Object.hasOwn(item,'tier')&&!Object.hasOwn(item,'price'));
  assert.ok(Array.isArray(item.strokes));if(kind==='wing')assert.ok(item.contours?.length||item.outline?.length);
  await call('/api/boss-spotlight?rewardId='+encodeURIComponent(asset)+'&artRevision='+(selected.artRevision+1),undefined,p.token,'application/json',404);
  await call('/api/boss-spotlight?rewardId='+encodeURIComponent(kind==='wing'?mask.personalMaskId:wing.personalWingId)+'&artRevision='+selected.artRevision,undefined,p.token,'application/json',404);
  const artwork=await call(rewardPath+'&art='+asset,undefined,gm.token);assert.equal(artwork.art.id,asset);assert.ok(!artwork.art.ownerKey);assert.deepEqual(item.strokes,artwork.art.strokes||[]);if(kind==='wing')assert.deepEqual(item.contours,artwork.art.contours);
  await call(rewardPath+'&art='+asset,undefined,p.token,'application/json',403);
  const kill=await call('/api/test-fatal-boss-hit',{token:p.token,bossId:id},p.token);
  assert.equal(kill.drops.length,1);assert.equal(kill.drops[0].itemId,asset);
  await action(p.token,'pickup-drop',{dropId:kill.drops[0].id});
  const player=await call('/api/world',undefined,p.token);
  assert.ok(player.world.profile.inventory.includes(asset));
  await action(gm.token,'gm-wild-monster-respawn',{id,gmWildControlsV451:true});
 }
 const book={monsterGuildBook:{zh:'本機新手冊',en:'Local test book'}};
 await call('/api/gm/entry-settings',book,p.token,'application/json',403);
 const savedBook=await call('/api/gm/entry-settings',book,gm.token);
 assert.deepEqual(savedBook.monsterGuildBook,book.monsterGuildBook);
 const readBook=await call('/api/entry-settings');assert.deepEqual(readBook.monsterGuildBook,book.monsterGuildBook);

 const spec=(a,args,status=200)=>action(gm.token,a,{gmWildControlsV451:true,...args},status);
 const saved=await spec('gm-boss-hp-multiplier',{multiplier:6});
 assert.equal(saved.gmWildControls.bossHpMultiplier,6);assert.ok(!saved.world);assert.ok(saved.worldRevision);
 const live=await call('/api/world',undefined,gm.token);assert.equal(live.world.profile.bossHpMultiplier,6);
 const settings=await spec('gm-wild-monster-settings',{id,enabled:false,respawnSeconds:127});
 let record=settings.gmWildControls.wildMonsterSpawns.find(x=>x.id===id);
 assert.equal(record.enabled,false);assert.equal(record.respawnSeconds,127);
 await spec('gm-wild-monster-respawn',{id},400);
 const recalled=await spec('gm-wild-monster-recall',{id});
 record=recalled.gmWildControls.wildMonsterSpawns.find(x=>x.id===id);assert.equal(record.active,false);assert.equal(record.enabled,false);
 const enabled=await spec('gm-wild-monster-settings',{id,enabled:true,respawnSeconds:300});assert.equal(enabled.gmWildControls.wildMonsterSpawns.find(x=>x.id===id).enabled,true);
 const revived=await spec('gm-wild-monster-respawn',{id});assert.ok(revived.monsterId);
 assert.equal(revived.gmWildControls.wildMonsterSpawns.find(x=>x.id===id).active,true);
 await action(p.token,'gm-boss-hp-multiplier',{multiplier:3,gmWildControlsV451:true},400);
 const reread=await call('/api/world',undefined,gm.token);assert.equal(reread.world.profile.bossHpMultiplier,6);assert.equal(reread.world.profile.wildMonsterSpawns.find(x=>x.id===id).active,true);
 // Old clients continue receiving the full world with the same authoritative fields.
 const old=await action(gm.token,'gm-boss-hp-multiplier',{multiplier:4});assert.equal(old.world.profile.bossHpMultiplier,4);
 console.log('GM_BOSS_WORKER_OK: grant, upload, draw, multiplier, schedule, disable, recall, respawn, authorization, readback and legacy client');
}finally{socket?.close();await mf.dispose();}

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
const image=Buffer.alloc(512*(1+1024*4),0);image[1+128*4]=255;image[1+128*4+3]=255;const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(image)),chunk('IEND',Buffer.alloc(0))]);
const bundle=await build({entryPoints:[fileURLToPath(new URL('../cloudflare/worker.js',import.meta.url))],bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers'],logLevel:'error'});
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'v476-gm-monster-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',bindings:{TEMPLE_ADMIN_KEY:'local-fixture-only',SPACE_PAINT_SUSPENDED:'true',TEMPLE_PREVIEW:'true',PREVIEW_SHA:'fixture'},durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],host:'127.0.0.1',port:0}));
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

 const listPath='/api/gm/drawn-monsters';
 await call(listPath,undefined,p.token,'application/json',403);
 const find=(id,kind,token=gm.token)=>call(listPath+'?'+new URLSearchParams({id,kind}),undefined,token);
 const search=await call(listPath+'?q=Guardian',undefined,gm.token);
 assert.equal(search.total,1);assert.equal(search.items[0].kind,'guard');
 const bossRecord=await find(id,'wild'),guardRecord=await find(guard.monsterId,'guard');
 const detailsBefore=await call('/api/guard-detail?id='+guard.monsterId,undefined,p.token);
 const fresh=await call('/api/media',png,gm.token,'image/png');
 const rig={quad:true,worm:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),bones:'80804090'.repeat(8)};
 const edit={id,kind:'wild',expectedMedia:media.id,expectedName:bossRecord.name,media:fresh,paper:rig,gmWildControlsV451:true};
 await action(p.token,'gm-drawn-monster-rig',edit,400);
 await action(gm.token,'gm-drawn-monster-rig',{...edit,paper:{...rig,bones:'00'.repeat(32)}},400);
 const edited=await action(gm.token,'gm-drawn-monster-rig',edit);assert.ok(edited.ok);assert.ok(!edited.world);
 assert.equal(edited.monsterAdminId,id);
 const now=await find(id,'wild');assert.equal(now.paper.worm,true);assert.equal(now.paper.bones,rig.bones);
 assert.equal(now.paper.media,fresh.id);assert.equal(now.paper.drawingScore,bossRecord.paper.drawingScore);
 const current=await call('/api/world',undefined,p.token);
 const alive=current.world.monsters.find(x=>x.wildSpawnId===id);assert.ok(alive);
 assert.equal(current.world.paperRigs[alive.id].media,fresh.id);
 assert.equal(current.world.paperRigs[alive.id].worm,true);assert.equal(current.world.paperRigs[alive.id].bones,undefined);
 assert.equal(current.world.paperRigs[guard.monsterId].media,media.id);
 const fetchMedia=async id=>fetch(new URL('/api/media/'+id,base));
 assert.equal((await fetchMedia(media.id)).status,200,'guard still references original atlas');
 assert.equal((await fetchMedia(fresh.id)).status,200);
 assert.deepEqual(await call('/api/guard-detail?id='+guard.monsterId,undefined,p.token),detailsBefore);
 await action(gm.token,'gm-drawn-monster-rig',edit,400); // stale source
 const remove={id,kind:'wild',expectedName:bossRecord.name,expectedMedia:fresh.id,confirmDelete:true,gmWildControlsV451:true};
 await action(p.token,'gm-drawn-monster-delete',remove,403);
 await action(gm.token,'gm-drawn-monster-delete',{...remove,confirmDelete:false},400);
 await action(gm.token,'gm-drawn-monster-delete',{...remove,expectedName:'Other'},400);
 await action(gm.token,'gm-wild-monster-recall',{id});
 assert.equal((await fetchMedia(fresh.id)).status,200,'recall preserves atlas');
 const deleted=await action(gm.token,'gm-drawn-monster-delete',remove);
 assert.equal(deleted.monsterAdminId,id);assert.ok(!deleted.gmWildControls.wildMonsterSpawns.some(r=>r.id===id));
 assert.equal((await fetchMedia(fresh.id)).status,404,'unreferenced atlas is deleted from actual SQL');
 assert.equal((await fetchMedia(media.id)).status,200);
 await action(gm.token,'gm-wild-monster-respawn',{id},400);
 // Stored guardian management does not need the guardian to be on the map.
 await action(p.token,'guard-stow',{guardId:guard.monsterId});
 const packed=await find(guard.monsterId,'guard');assert.equal(packed.active,false);
 const replacement=await call('/api/media',png,gm.token,'image/png');
 const saved=await action(gm.token,'gm-drawn-monster-rig',{id:packed.id,kind:'guard',expectedName:packed.name,expectedMedia:media.id,media:replacement,paper:rig});
 assert.equal(saved.monsterAdminId,packed.id);
 assert.equal((await fetchMedia(media.id)).status,404,'old guardian atlas freed after its last reference replaced');
 await action(p.token,'guard-equip',{guardId:guard.monsterId});
 const active=await find(guard.monsterId,'guard');assert.equal(active.active,true);assert.equal(active.paper.media,replacement.id);
 assert.deepEqual(await call('/api/guard-detail?id='+guard.monsterId,undefined,p.token),detailsBefore);
 await action(gm.token,'gm-drawn-monster-delete',{id:active.id,kind:'guard',expectedName:active.name,expectedMedia:replacement.id,confirmDelete:true});
 const final=await call('/api/world',undefined,p.token);assert.ok(!final.world.profile.guards?.some(g=>g.id===guard.monsterId));
 assert.equal((await fetchMedia(replacement.id)).status,404);
 console.log('GM_MONSTER_ADMIN_WORKER_OK: auth/list/re-rig, compact receipt, live rebuild key, stale rejection, recall vs delete, SQL reclamation, guard storage and preservation');
}finally{socket?.close();await mf.dispose();}

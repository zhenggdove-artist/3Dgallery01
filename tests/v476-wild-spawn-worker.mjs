import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import WebSocket from 'ws';
import {PLAYER_SPAWNS,distance2d,insideArtSanctuary} from '../src/shared/arena.js';
import {applyWorldPatch} from '../src/shared/world-patch.js';
import {deflateSync} from 'node:zlib';
// Generate a real transparent PNG atlas locally, with no external media.
function crc(data){let c=0xffffffff;for(const b of data){c^=b;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(tag,data){const payload=Buffer.concat([Buffer.from(tag),data]),n=Buffer.alloc(4),check=Buffer.alloc(4);n.writeUInt32BE(data.length);check.writeUInt32BE(crc(payload));return Buffer.concat([n,payload,check]);}
const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(1024,0);ihdr.writeUInt32BE(512,4);ihdr[8]=8;ihdr[9]=6;
const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(Buffer.alloc(512*(1+1024*4),0))),chunk('IEND',Buffer.alloc(0))]);
const bundle=await build({entryPoints:[fileURLToPath(new URL('../cloudflare/worker.js',import.meta.url))],bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers'],logLevel:'error'});
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'v476-wild-spawn-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',bindings:{TEMPLE_ADMIN_KEY:'local-fixture-only',SPACE_PAINT_SUSPENDED:'true',TEMPLE_PREVIEW:'true',PREVIEW_SHA:'fixture'},durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],host:'127.0.0.1',port:0}));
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
 await action(gm.token,'gm-monster-scroll',{targetKey:p.self.key});
 const url=new URL('/api/socket',base);url.protocol='ws:';url.searchParams.set('patch','2');url.searchParams.set('token',p.token);
 socket=new WebSocket(url);const wire=[];let socketWorld;socket.on('message',raw=>{const msg=JSON.parse(String(raw));wire.push(msg);if(msg.type==='welcome')socketWorld=msg.data.world;else if(msg.type==='world')socketWorld=msg.data;else if(msg.type==='world-patch')socketWorld=applyWorldPatch(socketWorld,msg.data);});
 await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
 const until=async fn=>{const deadline=Date.now()+5000;while(!fn()){if(Date.now()>deadline)throw Error('Socket state timed out');await new Promise(r=>setTimeout(r,10));}};
 await until(()=>wire.some(m=>m.type==='welcome'));
 socket.send(JSON.stringify({type:'state',data:{position:PLAYER_SPAWNS[p.seat],rotation:0,animation:'idle',visible:true,seq:1}}));
 await until(()=>wire.some(m=>m.type==='state-ack'&&m.data.seq===1));
 const media=await call('/api/media',png,p.token,'image/png');
 const accepted=wire.find(m=>m.type==='state-ack'&&m.data.seq===1).data.position;
 assert.ok(insideArtSanctuary(accepted));
 const paper={name:'Author wild',wild:true,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1};
 // A forged payload location has no influence; the HTTP action reads the
 // authoritative game pose accepted from the real authenticated socket.
 const drawn=await action(p.token,'redeem-monster-scroll',{media,paper,position:[110,0,0]});
 assert.ok(drawn.monsterId,drawn.notice);
 const id=drawn.wildSpawnId,monster=drawn.world.monsters.find(m=>m.id===drawn.monsterId);
 assert.ok(monster?.active&&monster.wild);
 assert.ok(distance2d(accepted,monster.position)<=18);
 assert.ok(distance2d([110,0,0],monster.position)>18);
 assert.ok(insideArtSanctuary(monster.position));
 assert.match(drawn.notice,/正離開藝術區/);
 await until(()=>socketWorld?.monsters?.some(m=>m.id===monster.id));
 const visible=socketWorld.monsters.find(m=>m.id===monster.id);
 assert.ok(distance2d(accepted,visible.position)<=18);
 const spec=(a,args,status=200)=>action(gm.token,a,{gmWildControlsV451:true,...args},status);
 await spec('gm-wild-monster-recall',{id});
 await spec('gm-wild-monster-settings',{id,enabled:true,respawnSeconds:300});
 const revived=await spec('gm-wild-monster-respawn',{id});assert.ok(revived.monsterId);
 assert.notEqual(revived.monsterId,monster.id);
 const read=await call('/api/world',undefined,p.token);
 const current=read.world.monsters.find(m=>m.id===revived.monsterId);
 assert.ok(current?.active&&current.wild);
 assert.ok(!insideArtSanctuary(current.position));
 assert.ok(distance2d(accepted,current.position)>18);
 assert.deepEqual(read.world.paperRigs[current.id],drawn.world.paperRigs[monster.id]);
 console.log('WILD_NEAR_AUTHOR_WORKER_OK: actual authenticated pose, forged body position ignored, first spawn visible via socket, same rig after normal perimeter respawn');
}finally{socket?.close();await mf.dispose();}

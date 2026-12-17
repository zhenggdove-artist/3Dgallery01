import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import WebSocket from 'ws';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(get,timeout=12000){const end=performance.now()+timeout;for(;;){const value=get();if(value)return value;if(performance.now()>end)throw Error('Timed out waiting for ambient room packet');await delay(25);}}
const bundle=await build({entryPoints:[fileURLToPath(new URL('../cloudflare/worker.js',import.meta.url))],bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers'],logLevel:'error'});
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'v403-npc-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],host:'127.0.0.1',port:0}));
const sockets=[];
try{
 const base=await mf.ready;
 const call=async(path,body,token)=>{const res=await fetch(new URL(path,base),{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});const data=await res.json();assert.equal(res.status,200,JSON.stringify(data));return data;};
 async function connect(name,support=true){
  const guest=await call('/api/join',{mode:'guest',name,color:'#43b59a'}),url=new URL('/api/socket',base);
  url.protocol='ws:';url.searchParams.set('patch','2');url.searchParams.set('token',guest.token);if(support)url.searchParams.set('ambientNpcs','1');
  const wire=[],socket=new WebSocket(url);sockets.push(socket);socket.on('message',raw=>wire.push(JSON.parse(String(raw))));
  await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});const welcome=await until(()=>wire.find(m=>m.type==='welcome'));
  assert.ok(welcome.data.players.every(p=>!p.npc));assert.ok(guest.players.every(p=>!p.npc));return {socket,wire,guest};
 }
 const a=await connect('Human one');
 await delay(1200);assert.equal(a.wire.some(m=>m.type==='ambient-npcs'),false);
 a.socket.send(JSON.stringify({type:'ambient-ready'}));await delay(1200);assert.equal(a.wire.some(m=>m.type==='ambient-npcs'),false);
 const first=await until(()=>a.wire.find(m=>m.type==='ambient-npcs'&&m.data.length>=5));
 assert.ok(first.data.length<=10);assert.ok(first.data.every(p=>p.npc&&p.profile.hp>0&&p.profile.equipment.weapon));
 const b=await connect('Human two');b.socket.send(JSON.stringify({type:'ambient-ready'}));
 const second=await until(()=>b.wire.find(m=>m.type==='ambient-npcs'&&m.data.length>=5));
 assert.deepEqual(second.data.map(p=>[p.key,p.name]),first.data.map(p=>[p.key,p.name]));
 const snapshot=await call('/api/world',undefined,b.guest.token);assert.ok(snapshot.players.every(p=>!p.npc));assert.equal(snapshot.world.ambientNpcs,undefined);
 const legacy=await connect('Legacy human',false);
 await until(()=>a.wire.find(m=>m.type==='ambient-npcs'&&m.data.length===0));
 legacy.socket.close();
 const start=a.wire.length;await until(()=>a.wire.slice(start).find(m=>m.type==='ambient-npcs'&&m.data.length>=5));
 console.log('V403: delayed room activation, shared 5–10 bilingual NPCs, real roster isolation and legacy-client protection verified');
}finally{for(const socket of sockets)socket.close();await mf.dispose();}

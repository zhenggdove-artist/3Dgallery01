import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {dirname} from 'node:path';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import WebSocket from 'ws';
const positions=[[-12,0,-12],[-12,0,-7]];
const entry=fileURLToPath(new URL('../cloudflare/worker.js',import.meta.url));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(get){const end=performance.now()+5000;for(;;){const value=get();if(value)return value;if(performance.now()>end)throw Error('Timed out waiting for artwork contact');await delay(10);}}
const bundle=await build({entryPoints:[entry],bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers'],logLevel:'error',plugins:[{name:'isolated-spawn-fixture',setup(b){b.onLoad({filter:/[/\\]arena\.js$/},args=>({contents:readFileSync(args.path,'utf8').replace('[4,0,3]',JSON.stringify(positions[0])).replace('[-4,0,3]',JSON.stringify(positions[1])),loader:'js',resolveDir:dirname(args.path)}));}}]});
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'v457-artwork-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],host:'127.0.0.1',port:0}));
const sockets=[];
try{
 const base=await mf.ready;
 for(let i=0;i<2;i++){
  const res=await fetch(new URL('/api/join',base),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'V457 Art Fixture '+i,color:'#43b59a',mode:'guest'})});
  const guest=await res.json();assert.equal(res.ok,true,guest.error);
  const url=new URL('/api/socket',base);url.protocol='ws:';url.searchParams.set('patch','2');url.searchParams.set('token',guest.token);
  const socket=new WebSocket(url),wire=[];socket.on('message',raw=>{const msg=JSON.parse(String(raw));wire.push({...msg,at:performance.now()});});
  sockets.push({socket,wire,guest});await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
  const welcome=await until(()=>wire.find(m=>m.type==='welcome'));assert.equal(welcome.data.artworkFastV457,true);
  socket.send(JSON.stringify({type:'state',data:{position:positions[i],rotation:0,animation:'idle',visible:true,seq:1}}));
  const ack=await until(()=>wire.find(m=>m.type==='state-ack'&&m.data.seq===1));assert.deepEqual(ack.data.position,positions[i]);
 }
 const {socket,wire,guest}=sockets[0],target=sockets[1].guest.self.key;
 const action=async(action,payload)=>{const requestId=crypto.randomUUID();socket.send(JSON.stringify({type:'combat-action',data:{action,requestId,fastActionV087:true,...payload}}));const ack=await until(()=>wire.find(m=>m.type==='combat-result'&&m.data.requestId===requestId));assert.equal(ack.data.status,200,ack.data.result.error);return ack;};
 await delay(3200);
 await action('pickup-artwork',{platformId:'platform-01'});
 const start=performance.now(),offset=wire.length;
 const ack=await action('throw-artwork',{direction:[0,0,1],power:1});
 assert.ok(ack.data.result.throwEvent);assert.equal(ack.data.result.world,undefined);
 const id=ack.data.result.throwEvent.id;
 const impact=await until(()=>wire.slice(offset).find(m=>m.type==='artwork-impact'&&m.data.id===id));
 const damage=await until(()=>wire.slice(offset).find(m=>m.type==='combat-damage'&&m.data.events.some(e=>e.target===target&&e.owner===guest.self.key)));
 assert.ok(impact.data.position[2]<positions[1][2]);
 assert.ok(Math.abs(impact.at-damage.at)<300,'impact and damage packets must arrive together');
 assert.ok(impact.at-start<1500,'first collision should not wait for full ballistic landing');
 assert.ok(impact.data.resolvedAt-impact.data.time<1000,'authoritative contact resolution delay');
 await delay(300);
 assert.equal(wire.slice(offset).filter(m=>m.type==='artwork-impact'&&m.data.id===id).length,1);
 console.log(JSON.stringify({ackMs:Math.round(ack.at-start),impactMs:Math.round(impact.at-start),damageMs:Math.round(damage.at-start),serverContactDelayMs:Math.round(impact.data.resolvedAt-impact.data.time),noAdditionalMovementPackets:true}));
}finally{for(const {socket} of sockets)socket.close();await mf.dispose();}

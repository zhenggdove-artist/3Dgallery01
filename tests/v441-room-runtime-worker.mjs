import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';

const entryPoints=[fileURLToPath(new URL('./fixtures/room-handoff-worker.js',import.meta.url))];
const bundle=await build({entryPoints,bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers']});
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'room-handoff-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',
 durableObjects:{FIXTURE_ROOM:{className:'RoomFixture',useSQLite:true},FIXTURE_DIRECTORY:{className:'DirectoryFixture',useSQLite:true}}
}],host:'127.0.0.1',port:0}));
const base=await mf.ready;
async function post(path,value){
 const res=await fetch(new URL(path,base),{method:'POST',body:JSON.stringify(value)});
 assert.ok(res.ok,await res.clone().text());return res.json();
}
const claim=(profile,sourceRoom,expectedFence,requestedRoom,requestId)=>({profile,sourceRoom,expectedFence,requestedRoom,requestId});
const start=(profile,r)=>post('/move',{claim:claim(profile,null,0,r,'join-'+profile)});
const spend=(profile,room,generation,requestId,cost)=>post('/command',{issuer:{profile,room,generation},body:{command:'debit',requestId,args:{cost}}});
try{
 const before=await post('/directory',{});
 assert.equal(before.rooms.length,20);assert.ok(before.rooms.every(r=>r.players===0));
 const first=await start('traveler',1);
 assert.equal(first.currentRoom,1);
 assert.deepEqual(await post('/state',{room:1,profile:'traveler'}),{generation:first.entry.generation,state:'active'});
 assert.equal((await spend('traveler',1,first.entry.generation,'purchase',20)).receipt.balance,80);
 const handoff=claim('traveler',1,first.entry.generation,2,'move');
 const moved=await post('/move',{claim:handoff,dropAck:true});
 assert.equal(moved.currentRoom,2);
 assert.deepEqual(await post('/move',{claim:handoff}),moved);
 assert.equal((await spend('traveler',1,first.entry.generation,'old-room',10)).code,'stale');
 assert.equal((await spend('traveler',2,moved.entry.generation,'purchase',20)).receipt.balance,80);
 assert.deepEqual(await post('/state',{room:2,profile:'traveler'}),{generation:moved.entry.generation,state:'active'});
 const arrivals=await Promise.all(Array.from({length:25},(_,i)=>start('guest-'+i,2)));
 assert.equal(arrivals.filter(r=>r.ok).length,24);
 assert.equal(arrivals.filter(r=>r.code==='full').length,1);
 const friend=await start('friend',1);
 const full=await post('/move',{claim:claim('friend',1,friend.entry.generation,2,'join-friend')});
 assert.equal(full.code,'full');assert.equal(full.sourceRoom,1);
 assert.equal((await spend('friend',1,friend.entry.generation,'source-ok',1)).receipt.balance,99);
 const after=await post('/directory',{});
 assert.deepEqual(after.rooms.slice(0,2).map(r=>r.players),[1,25]);
 assert.ok(after.rooms.slice(2).every(r=>r.players===0&&r.reservations===0));
 console.log('Two isolated Durable Objects: seat race, full destination, lost commit reply, and duplicate debit verified.');
}finally{await mf.dispose();}

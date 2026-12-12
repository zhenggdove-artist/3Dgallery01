import test from 'node:test';import assert from 'node:assert/strict';
import {grantCollectionCanvas,distinctSales} from '../src/shared/collect-reward.js';
import {validCollectJpeg,encodeCollectPng} from '../cloudflare/collect-thumbnail.js';
test('independent distinct milestones and one idempotent reward',()=>{const p={key:'guest:test',wingDesignCredits:2};assert.equal(grantCollectionCanvas(p,5,5),false);assert.equal(grantCollectionCanvas(p,10,0,123),true);assert.equal(p.wingDesignCredits,3);assert.equal(p.gmGuestWingCredits,1);assert.equal(grantCollectionCanvas(p,10,10),false);assert.equal(grantCollectionCanvas({key:'firebase:x'},0,10),true);assert.equal(distinctSales({collectorSoldArtworks:{a:1,b:1}}),2);});
test('thumbnail bounds and PNG signature',async()=>{assert.equal(validCollectJpeg(new Uint8Array(8193)),false);assert.equal(validCollectJpeg(Uint8Array.of(255,216,255,217)),false);assert.deepEqual([...((await encodeCollectPng({width:2,height:1,data:new Uint8Array(8)})).slice(0,8))],[137,80,78,71,13,10,26,10]);});

import {newCollectSales} from '../cloudflare/collect.js';
test('multiple sales including first tick are captured once',()=>{const a={id:'a',buyer:'p',artworkId:'a'},b={id:'b',buyer:'q',artworkId:'b'};const world={lastCollectorSale:b,collectorSales:[b,a]};assert.deepEqual(newCollectSales(world,undefined),[b,a]);assert.deepEqual(newCollectSales(world,'a',[a]),[b]);assert.deepEqual(newCollectSales(world,'b',[b,a]),[]);});

import {modelPreviewTriangles,modelPreviewPixels,MODEL_TRIANGLE_LIMIT} from '../src/shared/collect-model-preview.js';
test('model thumbnail samples bounded actual geometry and returns only 96px pixels',()=>{const mesh={count:300000,color:[.9,.2,.4],point:i=>[[0,0,0],[1,0,0],[0,1,0]][i%3]};const t=modelPreviewTriangles([mesh]);assert.ok(t.length<=MODEL_TRIANGLE_LIMIT);const p=modelPreviewPixels(t);assert.equal(p.pixels.length,96*96*4);assert.ok(p.pixels.some((v,i)=>i%4===0&&v!==222));});

import {readFileSync} from 'node:fs';
test('Collect handles built-in model without mediaId and legacy model with missing stored thumbnail',()=>{const src=readFileSync(new URL('../src/collect.js',import.meta.url),'utf8');assert.match(src,/entry\.mediaId\|\|\['image','video','model'\]\.includes\(entry\.kind\)/);assert.match(src,/collect-builtin-platform-01\.jpg/);assert.match(src,/makeCollectModelThumbnail\(root\.children\[0\]\)/);assert.match(src,/snapshotCache\.size>32/);assert.match(src,/root\.userData\.record\?\.mediaId!==entry\.mediaId/);});

import {DatabaseSync} from 'node:sqlite';
import {initializeCollect,importAccount,persistCollectSales,collectApi} from '../cloudflare/collect.js';
import {uploadCollectThumbnail} from '../cloudflare/collect-thumbnail.js';
function sqliteFixture(){
 const db=new DatabaseSync(':memory:');
 return {db,sql:{exec(q,...args){const rows=db.prepare(q).all(...args);return {toArray:()=>rows};}}};
}
test('V356 imports are upgraded once, merge sale/comment flags and persist metadata',async()=>{
 const {db,sql}=sqliteFixture();
 try{
  sql.exec('CREATE TABLE artwork_credits (artwork_id TEXT,owner TEXT,PRIMARY KEY(artwork_id,owner))');
  sql.exec('CREATE TABLE collect_imports(owner TEXT PRIMARY KEY)');
  sql.exec('INSERT INTO collect_imports VALUES(?)','p');
  initializeCollect(sql);initializeCollect(sql);
  sql.exec("INSERT INTO collect_entries(owner,artwork_id,commented,sold,last_at) VALUES('p','legacy',0,1,12),('p','deleted',0,1,7)");
  sql.exec("INSERT INTO artwork_credits VALUES('legacy','p'),('fresh','p')");
  const world={profiles:{p:{collectorSoldArtworks:{legacy:12,deleted:7}}},customArtworks:[{id:'legacy',title:'Historical artwork',mediaId:'media-old',type:'image'},{id:'fresh',title:'Fresh video',mediaId:'media-new',type:'video'}]};
  importAccount(sql,world,'p');
  const entries=()=>sql.exec("SELECT artwork_id,commented,sold,title,media_id,kind,last_at FROM collect_entries WHERE owner='p' ORDER BY artwork_id").toArray().map(x=>({...x}));
  assert.deepEqual(entries(),[
   {artwork_id:'deleted',commented:0,sold:1,title:'',media_id:'',kind:'',last_at:7},
   {artwork_id:'fresh',commented:1,sold:0,title:'Fresh video',media_id:'media-new',kind:'video',last_at:0},
   {artwork_id:'legacy',commented:1,sold:1,title:'Historical artwork',media_id:'media-old',kind:'image',last_at:12}]);
  const before=entries();world.customArtworks[0].title='Changed later';
  importAccount(sql,world,'p');assert.deepEqual(entries(),before);
  persistCollectSales(sql,world,[{buyer:'p',artworkId:'fresh',time:99}]);
  assert.equal(entries()[1].sold,1);assert.equal(entries()[1].last_at,99);assert.equal(entries()[1].media_id,'media-new');
  const room={sql,readWorld:()=>world,consumeRate:()=>true};
  const payload=await collectApi(room,new Request('https://example.test/api/collect'),{profile_key:'p'},new URL('https://example.test/api/collect')).json();
  assert.equal(payload.comments,2);assert.equal(payload.entries.find(a=>a.id==='legacy').title,'Historical artwork');assert.equal(payload.entries.find(a=>a.id==='legacy').mediaId,'media-old');
 }finally{db.close();}
});
test('legacy snapshot write permission remains uploader or authenticated GM',async()=>{
 const {db,sql}=sqliteFixture();
 try{
  sql.exec('CREATE TABLE artwork_credits (artwork_id TEXT,owner TEXT,PRIMARY KEY(artwork_id,owner))');initializeCollect(sql);
  sql.exec('CREATE TABLE art_media(id TEXT PRIMARY KEY,owner TEXT)');
  sql.exec("INSERT INTO art_media VALUES('media','artist')");
  const room={sql,readWorld:()=>({profiles:{gm:{admin:true},stranger:{admin:false}}}),consumeRate:()=>true};
  const req=()=>new Request('https://example.test/thumb',{method:'POST',body:new Uint8Array([1,2,3])});
  assert.equal((await uploadCollectThumbnail(room,req(),{profile_key:'stranger'},'media')).status,403);
  assert.equal((await uploadCollectThumbnail(room,req(),{profile_key:'gm'},'media')).status,400);
  assert.equal((await uploadCollectThumbnail(room,req(),{profile_key:'artist'},'media')).status,400);
  sql.exec("INSERT INTO collect_thumbnails VALUES('media','image/jpeg',?)",new Uint8Array([9,8,7]));
  assert.equal((await uploadCollectThumbnail(room,req(),{profile_key:'gm'},'media')).status,200);
  assert.deepEqual([...sql.exec("SELECT bytes FROM collect_thumbnails WHERE media_id='media'").toArray()[0].bytes],[9,8,7]);
 }finally{db.close();}
});
test('legacy snapshots use one bounded queue and never fetch or activate original media',()=>{
 const src=readFileSync(new URL('../src/collect.js',import.meta.url),'utf8');
 assert.match(src,/originalArtworkLOD\(texture\)/);assert.match(src,/video\?\.readyState>=2/);
 assert.match(src,/snapshotQueue=job\.then/);assert.match(src,/publishCollectThumbnail\(network,entry\.mediaId,blob\)/);
 assert.doesNotMatch(src,/\/api\/art-media\/|new THREE\.WebGLRenderer|\.play\(|\.currentTime\s*=/);
});

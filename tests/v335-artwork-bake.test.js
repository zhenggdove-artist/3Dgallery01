import test from 'node:test';
import assert from 'node:assert/strict';
import {bakePageLayout,bakeHeader,bakePageHeader,inspectArtworkBake,BAKE_MAX} from '../src/shared/artwork-bake-format.js';
const hash='a'.repeat(64);
function fixture(w,h){
 const parts=[bakeHeader(w,h,hash)];for(const p of bakePageLayout(w,h)){const data=new Uint8Array(p.width*p.height*4);parts.push(bakePageHeader(true,data.length),data);}
 return Buffer.concat(parts);
}
test('V335 exact NPOT native mip page layout preserves all levels and bounded staging',()=>{
 const pages=bakePageLayout(3695,2688);assert.equal(pages[0].width,256);assert.equal(pages.at(-1).width,1);assert.equal(pages.at(-1).height,1);assert.ok(pages.every(p=>p.width*p.height*4<=256*1024));
 let n=0;for(let w=3695,h=2688;;w=Math.max(1,w>>1),h=Math.max(1,h>>1)){n+=w*h*4;if(w===1&&h===1)break;}
 assert.equal(pages.reduce((s,p)=>s+p.width*p.height*4,0),n);
});
test('V335 bake format binds original and rejects malformed or incomplete assets',()=>{
 const b=fixture(257,259),info=inspectArtworkBake(b,hash);assert.equal(info.width,257);assert.equal(info.height,259);assert.equal(info.pages.length,bakePageLayout(257,259).length);
 assert.throws(()=>inspectArtworkBake(b,'b'.repeat(64)),/source mismatch/);assert.throws(()=>inspectArtworkBake(b.subarray(0,b.length-1)));assert.throws(()=>inspectArtworkBake(Buffer.concat([b,Buffer.from([0])])));assert.throws(()=>inspectArtworkBake(new Uint8Array(BAKE_MAX+1)));
 const bad=Buffer.from(b);bad[48]=2;assert.throws(()=>inspectArtworkBake(bad),/page length/);
});

import {initializeArtMedia,uploadArtworkRender,getArtworkRender,deleteArtMedia} from '../cloudflare/art-media.js';
import {DatabaseSync} from 'node:sqlite';
test('V335 bake storage retains owner/hash scope, deduplicates and deletes with last source owner',async()=>{
 const db=new DatabaseSync(':memory:'),sql={exec(q,...a){const s=db.prepare(q);return {toArray:()=>s.columns().length?s.all(...a):(s.run(...a),[])};}};
 // Durable Object SQL executes eagerly even if no result is read.
 sql.exec=(q,...a)=>{const s=db.prepare(q),rows=s.columns().length?s.all(...a):(s.run(...a),[]);return {toArray:()=>rows};};
 try{
  initializeArtMedia(sql);const identity='image/png:'+hash;
  for(const id of ['one','two']){sql.exec('INSERT INTO art_media VALUES(?,?,?,?,?)',id,'owner','image/png',100,0);sql.exec('INSERT INTO art_media_links VALUES(?,?)',id,identity);}
  sql.exec('INSERT INTO art_media_blobs VALUES(?,?,?,?)',identity,'one','image/png',100);
  const room={sql,world:()=>({profiles:{}}),consumeRate:()=>true,ctx:{storage:{transactionSync:f=>f()}}};
  const session={profile_key:'owner'},b=fixture(3,5),request=body=>new Request('https://example.test/api/art-bake/one',{method:'POST',body});
  assert.equal((await uploadArtworkRender(request(b),{profile_key:'stranger'},room,'one',true)).status,403);
  const wrong=Buffer.from(b);wrong[16]=0;assert.equal((await uploadArtworkRender(request(wrong),session,room,'one',true)).status,400);
  assert.equal((await uploadArtworkRender(request(b),session,room,'one',true)).status,200);
  assert.equal((await (await uploadArtworkRender(request(b),session,room,'two',true)).json()).reused,true);
  assert.equal(getArtworkRender(sql,'one',new Request('https://example.test',{method:'HEAD'}),false).status,404);
  assert.deepEqual(new Uint8Array(await getArtworkRender(sql,'two',new Request('https://example.test'),true).arrayBuffer()),new Uint8Array(b));
  deleteArtMedia(sql,'one');assert.equal(getArtworkRender(sql,'two',new Request('https://example.test',{method:'HEAD'}),true).status,200);
  deleteArtMedia(sql,'two');assert.equal(sql.exec('SELECT COUNT(*) AS n FROM art_render_v1').toArray()[0].n,0);
 }finally{db.close();}
});

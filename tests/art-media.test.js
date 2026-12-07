import test from 'node:test';
import assert from 'node:assert/strict';
import {getArtMedia,uploadArtMedia} from '../cloudflare/art-media.js';
const bytes=new Uint8Array(600000).map((_,i)=>i%251);
const sql={exec(query,...args){if(query.startsWith('SELECT m.type'))return {toArray:()=>[{type:'video/webm',size:bytes.length,storage_id:'canonical'}]};const [id,part]=args;assert.equal(id,'canonical');return {toArray:()=>[{data:bytes.slice(part*524288,(part+1)*524288)}]};}};
test('artwork videos support byte ranges across chunks and suffix seeking',async()=>{
 for(const [range,start,end] of [['bytes=524280-524300',524280,524300],['bytes=-16',599984,599999],['bytes=599990-',599990,599999]]){
  const response=getArtMedia(sql,'id',new Request('https://test/media',{headers:{Range:range}}));
  assert.equal(response.status,206);assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes.slice(start,end+1));
 }
 assert.equal(getArtMedia(sql,'id',new Request('https://test/media',{headers:{Range:'bytes=700000-'}})).status,416);
 assert.deepEqual(new Uint8Array(await getArtMedia(sql,'id').arrayBuffer()),bytes);
});
test('raw upload does not enforce former player, room or GIF count caps',async()=>{
 const world={profiles:{owner:{wanted:{name:'Owner'}}},customArtworks:Array.from({length:80},()=>({owner:'owner',bomb:true,mime:'image/gif'}))};
 const room={world:()=>world,consumeRate:()=>true};
 const req=new Request('https://test/media',{method:'POST',headers:{'Content-Type':'image/gif'},body:new Uint8Array(0)});
 const result=await uploadArtMedia(req,{role:'fighter',profile_key:'owner'},room);
 assert.equal(result.status,400);assert.equal((await result.json()).error,'Empty file');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {parseArtworkGif,validateArtworkGif,GifCompositor,GIF_MAX_BYTES,GIF_MAX_FRAMES} from '../src/shared/artwork-gif.js';
import {removeOwnArtwork,createInitialWorld} from '../src/shared/temple-rules.js';
import {publishArtBomb} from '../src/shared/art-bomb.js';
// Two 1x1 frames (red, blue), LZW clear/pixel/end, infinite repetition.
export const gifBytes=Uint8Array.from([
 71,73,70,56,57,97,1,0,1,0,128,0,0,255,0,0,0,0,255,
 33,255,11,78,69,84,83,67,65,80,69,50,46,48,3,1,0,0,0,
 33,249,4,4,10,0,0,0,44,0,0,0,0,1,0,1,0,0,2,2,68,1,0,
 33,249,4,4,20,0,0,0,44,0,0,0,0,1,0,1,0,0,2,2,76,1,0,59
]);
test('GIF two frames retain actual colours and timings with one reused buffer',()=>{
 const g=validateArtworkGif(gifBytes),rgba=new Uint8ClampedArray(4),c=new GifCompositor(g,rgba);
 assert.equal(g.frames.length,2);assert.equal(g.loops,0);assert.equal(g.frames[0].delay,100);assert.equal(g.frames[1].delay,200);
 assert.equal(c.draw(0),rgba);assert.deepEqual([...rgba],[255,0,0,255]);assert.equal(c.draw(1),rgba);assert.deepEqual([...rgba],[0,0,255,255]);c.reset();assert.deepEqual([...c.draw(0)],[255,0,0,255]);
});
test('GIF limits reject oversized, malformed and truncated input before decode',()=>{
 assert.throws(()=>parseArtworkGif(new Uint8Array(GIF_MAX_BYTES+1)),/2 MB/);
 const wide=gifBytes.slice();wide[6]=1;wide[7]=2;assert.throws(()=>parseArtworkGif(wide),/512/);
 assert.throws(()=>parseArtworkGif(gifBytes.slice(0,-1)),/Invalid/);
 const broken=gifBytes.slice();broken[broken.length-3]=0;assert.throws(()=>validateArtworkGif(broken),/Invalid/);
 const first=gifBytes.slice(38,61),large=Uint8Array.from([...gifBytes.slice(0,38),...Array.from({length:GIF_MAX_FRAMES+1},()=>[...first]).flat(),59]);assert.throws(()=>parseArtworkGif(large));
});
test('owner deletion is permission checked and retains shared media until final reference',()=>{
 const w=createInitialWorld(1),actor={key:'owner',role:'fighter'},other={key:'other',role:'fighter'};
 const body={verifiedArtMedia:{id:'shared',type:'image/gif'},artwork:{title:'GIF',position:[75,2,0]},size:1};
 const a=publishArtBomb(w,{},actor,body,2).artwork,b=publishArtBomb(w,{},actor,body,3).artwork;
 assert.ok(a&&b);assert.equal(a.mime,'image/gif');assert.ok(removeOwnArtwork(w,other,a.id).error);assert.ok(removeOwnArtwork(w,{...actor,role:'spectator'},a.id).error);
 w.artworks[a.id].holder='other';assert.ok(removeOwnArtwork(w,actor,a.id).error);w.artworks[a.id].holder=null;
 const first=removeOwnArtwork(w,actor,a.id);assert.deepEqual(first.removedArtworkMediaIds,[]);assert.equal(w.artworks[a.id],undefined);assert.equal(w.artworkLayout[a.id],undefined);
 assert.deepEqual(removeOwnArtwork(w,actor,b.id).removedArtworkMediaIds,['shared']);assert.ok(removeOwnArtwork(w,actor,b.id).error);
});

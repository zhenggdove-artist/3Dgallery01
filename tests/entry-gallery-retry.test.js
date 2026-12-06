import assert from 'node:assert/strict';
import test from 'node:test';
import {PLATFORMS} from '../src/shared/arena.js';

globalThis.matchMedia??=()=>({matches:false});
const {TempleArena}=await import('../src/arena-view.js');
const {artworkImageResidency}=await import('../src/artwork-surface.js');

test('gallery entry retries the interrupted upload without decoding it twice or uploading earlier images again',async()=>{
  const arena=Object.create(TempleArena.prototype);
  const uploads=[],decodes=[],positions=[];
  let failSecond=true;
  arena.artworks=new Map();
  arena.pendingEntryImages=[0,1,2].map(index=>({index,record:{}}));
  arena.loadBuiltinArtwork=async(record,index)=>{
    decodes.push(index);
    const root={};
    artworkImageResidency.set(root,{texture:{index}});
    arena.artworks.set(PLATFORMS[index].id,root);
    return root;
  };
  arena.renderer={
    getContext:()=>({isContextLost:()=>false}),
    initTexture(texture){
      uploads.push(texture.index);
      if(texture.index===1&&failSecond){failSecond=false;throw Error('interrupted');}
    }
  };
  const progress=(done,total)=>positions.push([done,total]);
  await assert.rejects(arena.prepareEntryImages(progress),/interrupted/);
  assert.equal(arena.pendingEntryImages.length,2);
  await arena.prepareEntryImages(progress);
  await arena.prepareEntryImages(progress);
  assert.deepEqual(uploads,[0,1,1,2]);
  assert.deepEqual(decodes,[0,1,2]);
  assert.deepEqual(positions,[[1,3],[1,2],[2,2]]);
  assert.equal(arena.artworks.size,3);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {retireOutgoingArtworkVideoTexture,updateArtworkVideoFrame} from '../src/artwork-video-view.js';
test('outgoing distant video retirement preserves native pixels and never retires live captures',()=>{
 let disposals=0;
 const pixels=new Uint8Array([1,2,3,4]);
 const s={texture:{image:{data:pixels},dispose(){disposals++;}},copyVisible:true};
 assert.equal(retireOutgoingArtworkVideoTexture(s),false);
 s.copyVisible=false;s.capture={};assert.equal(retireOutgoingArtworkVideoTexture(s),false);
 s.capture=null;assert.equal(retireOutgoingArtworkVideoTexture(s),true);
 assert.equal(disposals,1);assert.equal(s.gpuDormant,true);assert.equal(s.texture.image.data,pixels);
 assert.equal(retireOutgoingArtworkVideoTexture(s),false);assert.equal(disposals,1);
 s.video={readyState:0};s.request=null;s.wanted=false;
 updateArtworkVideoFrame(s,true);
 assert.equal(s.gpuDormant,false);assert.equal(s.texture.needsUpdate,true);assert.equal(s.texture.image.data,pixels);
});

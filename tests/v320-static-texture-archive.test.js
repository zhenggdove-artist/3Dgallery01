import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {packStaticPixels,unpackStaticPixels,archiveStaticTexture,restoreStaticTexture,staticTextureSavedBytes,staticTextureArchiveBytes,forgetStaticTexture,archiveUploadedAttribute,staticAttributeArchiveInfo,trackImmutableAttributeUploads} from '../src/static-texture-archive.js';
import {estimateExternalArtworkBytes} from '../src/artwork-peak-budget.js';
function fixture(){
 const pixels=new Uint8Array(512*256*4);for(let i=0;i<pixels.length;i++)pixels[i]=(i>>>5)%251;
 const texture=new T.DataTexture(pixels,512,256);texture.needsUpdate=true;
 const properties=new WeakMap();let lost=false;
 const gl={NO_ERROR:0,getError:()=>0,isContextLost:()=>lost};
 const renderer={getContext:()=>gl,properties:{get(o){if(!properties.has(o))properties.set(o,{});return properties.get(o);}},initTexture(t){Object.assign(this.properties.get(t),{__version:t.version,__webglTexture:{}});this.properties.get(t.source).__version=t.source.version;}};
 return {pixels,texture,renderer,lose:()=>{lost=true;}};
}
test('V320 archive round trip preserves every byte across multiple chunks',()=>{
 const {pixels}=fixture(),archive=packStaticPixels(pixels);assert.ok(archive.bytes<pixels.length/2);assert.deepEqual(unpackStaticPixels(archive),pixels);
});
test('V320 atlas stays raw until GPU fence completes, then exact context recovery restores original bytes and dimensions',async()=>{
 const {pixels,texture,renderer}=fixture();let release;
 const p=archiveStaticTexture(texture,renderer,()=>new Promise(r=>release=r));
 assert.equal(texture.image.data,pixels);assert.equal(staticTextureSavedBytes(texture),0);
 release(true);const saved=await p;assert.ok(saved>0);assert.equal(texture.image.data,null);assert.equal(staticTextureSavedBytes(texture),saved);
 const scene=new T.Scene();scene.add(new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({map:texture})));
 assert.equal(estimateExternalArtworkBytes(scene,renderer,new Set()),pixels.length+staticTextureArchiveBytes(texture.source));
 const version=texture.version;assert.equal(restoreStaticTexture(texture),true);assert.equal(texture.version,version+1);assert.deepEqual(texture.image.data,pixels);assert.equal(texture.image.width,512);assert.equal(texture.image.height,256);assert.equal(staticTextureSavedBytes(texture),0);
});
test('V320 failed fence or loss during fence retains the full native source',async()=>{
 for(const lose of [false,true]){
  const f=fixture();let release;const p=archiveStaticTexture(f.texture,f.renderer,()=>new Promise(r=>release=r));if(lose)f.lose();release(lose);assert.equal(await p,0);assert.equal(f.texture.image.data,f.pixels);assert.equal(staticTextureSavedBytes(f.texture),0);
 }
});
test('V320 disposal while still owned restores source; final owner forget frees archive without decoding',async()=>{
 const a=fixture();await archiveStaticTexture(a.texture,a.renderer,async()=>true);a.texture.dispose();assert.deepEqual(a.texture.image.data,a.pixels);
 const b=fixture();await archiveStaticTexture(b.texture,b.renderer,async()=>true);forgetStaticTexture(b.texture);b.texture.dispose();assert.equal(b.texture.image.data,null);assert.equal(staticTextureArchiveBytes(b.texture.source),null);
});

test('V322 certified wall archive preserves exact Float32 bytes, count and lazy CPU access',async()=>{
 const {renderer}=fixture(),g=new T.BufferGeometry(),raw=new Float32Array(3*65536);
 for(let i=0;i<raw.length;i++)raw[i]=[.03125,-0,Math.fround(.1234567)][i%3];
 const a=new T.BufferAttribute(raw,3);g.setAttribute('color',a);
 const finish=trackImmutableAttributeUploads([a]);a.onUploadCallback();
 const saved=await finish(renderer,async()=>true),info=staticAttributeArchiveInfo(a);
 assert.ok(saved>0);assert.equal(saved,raw.byteLength-info.bytes);assert.equal(a.count,65536);
 const scene=new T.Scene();scene.add(new T.Mesh(g,new T.MeshBasicMaterial()));
 assert.equal(estimateExternalArtworkBytes(scene,renderer,new Set()),info.bytes);
 assert.ok(staticAttributeArchiveInfo(a),'accounting must not decode');
 assert.deepEqual(new Uint8Array(a.array.buffer),new Uint8Array(raw.buffer));
 assert.equal(staticAttributeArchiveInfo(a),null);assert.equal(a.count,65536);
});
test('V322 never archive unsubmitted or failed-fence vertex data',async()=>{
 const {renderer}=fixture(),a=new T.BufferAttribute(new Float32Array(3*65536),3),original=a.array;
 let finish=trackImmutableAttributeUploads([a]);assert.equal(await finish(renderer,async()=>true),0);
 finish=trackImmutableAttributeUploads([a]);a.onUploadCallback();assert.equal(await finish(renderer,async()=>false),0);
 assert.equal(a.array,original);assert.equal(staticAttributeArchiveInfo(a),null);
});
test('V322 mutation replaces an archived array without silently restoring stale data',()=>{
 const a=new T.BufferAttribute(new Float32Array(3*65536),3);
 assert.ok(archiveUploadedAttribute(a)>0);
 const replacement=new Float32Array(a.count*3).fill(.5);a.array=replacement;
 assert.equal(a.array,replacement);assert.equal(staticAttributeArchiveInfo(a),null);
});

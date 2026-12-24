import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {spawnSync} from 'node:child_process';
import {packStaticPixels,unpackStaticPixels,archiveStaticTexture,restoreStaticTexture,staticTextureSavedBytes,staticTextureArchiveBytes,forgetStaticTexture,archiveUploadedAttribute,staticAttributeArchiveInfo,trackImmutableAttributeUploads,archiveLazyStaticTexture,hasLazyStaticTexture,lazyStaticTextureSavedBytes} from '../src/static-texture-archive.js';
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
test('V493 verifier reuses bounded scratch for distinct blocks and a partial tail; worker transfers only packed bytes',()=>{
 const chunk=256*1024,pixels=new Uint8Array(2*chunk+18).subarray(1);
 for(let i=0;i<pixels.length;i++)pixels[i]=(i>>18)*71+((i>>6)%97);
 const archive=packStaticPixels(pixels);
 assert.equal(archive.blocks.length,3);
 const transfer=archive.blocks.map(b=>b.buffer);
 assert.equal(transfer.reduce((n,b)=>n+b.byteLength,0),archive.bytes);
 const moved=structuredClone(archive,{transfer});
 assert.deepEqual(unpackStaticPixels(moved),pixels);
 assert.deepEqual(unpackStaticPixels(packStaticPixels(pixels)),pixels);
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

test('V323 original attribute backing becomes collectible while compressed archive remains alive',()=>{
 const moduleURL=new URL('../src/static-texture-archive.js',import.meta.url).href;
 const program=`
 import assert from 'node:assert/strict';
 import {archiveUploadedAttribute,staticAttributeArchiveInfo} from ${JSON.stringify(moduleURL)};
 const [attribute,weak]=(()=>{
  const raw=new Float32Array(196608);raw.fill(.125);
  const attribute={isBufferAttribute:true,array:raw,count:65536,itemSize:3};
  const weak=new WeakRef(raw.buffer);
  assert.ok(archiveUploadedAttribute(attribute)>0);
  return [attribute,weak];
 })();
 for(let i=0;i<12;i++){await new Promise(r=>setImmediate(r));global.gc();}
 assert.equal(weak.deref(),undefined,'archived backing must not be strongly retained');
 assert.ok(staticAttributeArchiveInfo(attribute));
 assert.equal(attribute.array[0],.125);
 assert.equal(attribute.array.length,196608);
 `;
 const result=spawnSync(process.execPath,['--expose-gc','--input-type=module','-e',program],{encoding:'utf8',timeout:20000});
 assert.equal(result.status,0,result.stderr||String(result.error||''));
});

test('V325 label backing is byte exact, no GPU work until upload, and reconstructible after each upload',()=>{
 const {pixels,texture,renderer}=fixture(),expected=pixels.slice();
 const saved=archiveLazyStaticTexture(texture);
 assert.ok(saved>pixels.byteLength/2);assert.ok(hasLazyStaticTexture(texture));
 const stored=staticTextureArchiveBytes(texture.source);assert.equal(stored,pixels.byteLength-saved);
 assert.equal(renderer.properties.get(texture).__webglTexture,undefined);
 assert.deepEqual(texture.image.data,expected);
 assert.equal(staticTextureArchiveBytes(texture.source),stored+pixels.byteLength);
 renderer.initTexture(texture);texture.onUpdate(texture);
 assert.equal(lazyStaticTextureSavedBytes(texture),saved);
 assert.equal(staticTextureArchiveBytes(texture.source),stored);
 texture.dispose();assert.deepEqual(texture.image.data,expected);
 texture.onUpdate(texture);assert.equal(staticTextureArchiveBytes(texture.source),stored);
 forgetStaticTexture(texture);assert.equal(texture.image.data,null);assert.equal(staticTextureArchiveBytes(texture.source),null);
});
test('V325 explicit pixel replacement exits immutable archive without stale restoration',()=>{
 const {pixels,texture}=fixture();assert.ok(archiveLazyStaticTexture(texture)>0);
 const replacement=new Uint8Array(pixels.length).fill(173);
 texture.image.data=replacement;assert.equal(hasLazyStaticTexture(texture),false);
 assert.equal(texture.image.data,replacement);assert.equal(staticTextureArchiveBytes(texture.source),null);
});

test('V494 real context recovery retains exact sign atlas and immutable vertex archive across repeated uploads',async()=>{
 const {recoverStaticTexture,recoverStaticAttribute}=await import('../src/static-texture-archive.js');
 const f=fixture();const expected=f.pixels.slice();const saved=await archiveStaticTexture(f.texture,f.renderer,async()=>true);
 const stored=staticTextureArchiveBytes(f.texture.source);assert.ok(saved>0);assert.equal(f.texture.image.data,null);
 const raw=new Float32Array(3*65536);for(let i=0;i<raw.length;i++)raw[i]=[.125,.25,.5][i%3];
 const attr=new T.BufferAttribute(raw,3);const gain=archiveUploadedAttribute(attr);assert.ok(gain>0);
 for(let i=0;i<3;i++){
  assert.equal(recoverStaticTexture(f.texture),true);
  recoverStaticAttribute(attr);
  assert.deepEqual(f.texture.image.data,expected);assert.deepEqual(attr.array,raw);
  f.texture.onUpdate(f.texture);attr.onUploadCallback();
  assert.equal(staticTextureArchiveBytes(f.texture.source),stored);assert.equal(staticTextureSavedBytes(f.texture),saved);
  assert.equal(staticAttributeArchiveInfo(attr).rawBytes-staticAttributeArchiveInfo(attr).bytes,gain);
 }
 // An intentional mutation remains authoritative, not stale compressed data.
 attr.setXYZ(0,.75,.5,.25);attr.needsUpdate=true;attr.onUploadCallback();assert.equal(staticAttributeArchiveInfo(attr),null);assert.equal(attr.getX(0),.75);
 forgetStaticTexture(f.texture);
});
test('V494 interleaved immutable GPU upload has one archive and accounting does not inflate or count it four times',async()=>{
 const {installWorkerRubbleArchive,staticAttributeArchiveKey}=await import('../src/static-texture-archive.js');
 const {renderer}=fixture(),raw=new Float32Array(11*1000);for(let i=0;i<raw.length;i++)raw[i]=(i%11)/16;
 const archive=packStaticPixels(new Uint8Array(raw.buffer)),buffer=new T.InterleavedBuffer(new Float32Array(0),11);buffer.count=1000;
 assert.ok(installWorkerRubbleArchive(buffer,archive)>0);
 const g=new T.BufferGeometry(),names=[['normal',3,0],['color',3,3],['rubbleLocal',3,6],['rubbleSurface',2,9]];
 for(const [name,size,offset] of names)g.setAttribute(name,new T.InterleavedBufferAttribute(buffer,size,offset));
 const scene=new T.Scene();scene.add(new T.Mesh(g,new T.MeshBasicMaterial()));
 assert.equal(estimateExternalArtworkBytes(scene,renderer,new Set()),archive.bytes);
 for(const [name] of names)assert.equal(staticAttributeArchiveKey(g.attributes[name]),buffer);
 assert.deepEqual(buffer.array,raw);buffer.onUploadCallback();assert.equal(staticAttributeArchiveInfo(buffer).bytes,archive.bytes);
});

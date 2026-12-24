// Allocation-time estimates only. Never resample, transcode or inspect decoded pixels.
import {rgba8TextureBytes} from './artwork-image-residency.js';
import {geometryCategory} from './geometry-capture.js';
import {staticTextureArchiveBytes,staticAttributeArchiveInfo,staticAttributeArchiveKey} from './static-texture-archive.js';
const ownerSampleTimes=new WeakMap();
export async function nativeImageHeader(blob){
 const read=async(p,n)=>new Uint8Array(await blob.slice(p,p+n).arrayBuffer());
 const dim=(width,height)=>width>0&&height>0&&Number.isSafeInteger(width*height*4)?{width,height}:null;
 try{
  const h=await read(0,32),d=new DataView(h.buffer),tag=(p,n)=>String.fromCharCode(...h.subarray(p,p+n));
  if(h.length>=24&&d.getUint32(0)===0x89504e47&&d.getUint32(4)===0x0d0a1a0a&&tag(12,4)==='IHDR')return dim(d.getUint32(16),d.getUint32(20));
  if(h.length>=12&&tag(0,4)==='RIFF'&&tag(8,4)==='WEBP'){
   for(let p=12,i=0;p+8<=blob.size&&i<512;i++){
    const b=await read(p,18),v=new DataView(b.buffer),type=String.fromCharCode(...b.subarray(0,4)),n=v.getUint32(4,true),next=p+8+n+(n&1);
    if(next>blob.size)return null;
    if(type==='VP8X'&&n===10)return dim(1+b[12]+256*b[13]+65536*b[14],1+b[15]+256*b[16]+65536*b[17]);
    if(type==='VP8L'&&n>=5&&b[8]===0x2f){const bits=v.getUint32(9,true);return dim(1+(bits&0x3fff),1+((bits>>>14)&0x3fff));}
    if(type==='VP8 '&&n>=10&&b[11]===0x9d&&b[12]===1&&b[13]===0x2a)return dim(v.getUint16(14,true)&0x3fff,v.getUint16(16,true)&0x3fff);
    p=next;
   }
  }
  if(h[0]===255&&h[1]===216){
   for(let p=2,i=0;p+4<=blob.size&&i<512;i++){
    const b=await read(p,4);if(b[0]!==255)return null;if(b[1]===255){p++;continue;}
    const marker=b[1],n=b[2]*256+b[3];if(n<2||p+2+n>blob.size||marker===0xda||marker===0xd9)return null;
    if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&n>=8){const a=await read(p+4,5);return dim(a[3]*256+a[4],a[1]*256+a[2]);}
    p+=2+n;
   }
  }
 }catch{}
 return null;
}
// Count unique scene geometry backing and non-managed texture sources/handles.
// This is a lower-bound resource estimate, not physical iOS memory or a device limit.
// No scene traversal runs per frame; only admission of native artwork allocations.
export function estimateExternalArtworkBytes(scene,renderer,members){
 const managed=new Set();for(const m of members)if(!m.removed){managed.add(m.texture.source);if(m.nativeMipTail)managed.add(m.nativeMipTail.texture.source);if(m.pendingMipTail)managed.add(m.pendingMipTail.texture.source);}
 const buffers=new Set(),native=new Set(),handles=new Set(),textures=new Set(),geometries=new Set(),materials=new Set();
 const diag=globalThis.templeIphoneDiag,started=diag?performance.now():0;
 const owners=diag&&started-(ownerSampleTimes.get(scene)??-Infinity)>=2000?new Float64Array(11):null;
 let object=null,ownerCode=0;
 const accountOwner=bytes=>{if(!owners||!bytes)return;ownerCode||=geometryCategory(object);owners[ownerCode]+=bytes;};
 let geometryBytes=0,nativeBytes=0,gpuBytes=0,videoBytes=0,compressedBytes=0;
 const attr=a=>{const archived=staticAttributeArchiveInfo(a);if(archived){const key=staticAttributeArchiveKey(a);if(!buffers.has(key)){buffers.add(key);geometryBytes+=archived.bytes;accountOwner(archived.bytes);}return;}const b=a?.array?.buffer||a?.data?.array?.buffer;if(b&&!buffers.has(b)){buffers.add(b);geometryBytes+=b.byteLength;accountOwner(b.byteLength);}};
 const texture=t=>{
  if(!t?.isTexture||textures.has(t)||managed.has(t.source))return;textures.add(t);
  const image=t.image,w=image?.videoWidth||image?.width,h=image?.videoHeight||image?.height;
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return;
  const compressed=t.isCompressedTexture,storage=compressed?t.mipmaps.reduce((n,m)=>n+(m.data?.byteLength||0),0):rgba8TextureBytes(w,h,t.generateMipmaps);
  let counted=0;
  if(!native.has(t.source)){native.add(t.source);const size=staticTextureArchiveBytes(t.source)??(compressed?storage:w*h*4);nativeBytes+=size;counted+=size;}
  const handle=renderer.properties.get(t).__webglTexture;if(handle&&!handles.has(handle)){handles.add(handle);gpuBytes+=storage;counted+=storage;}
  if(t.isVideoTexture||image?.videoWidth||t.userData?.templeArtworkVideo)videoBytes+=counted;
  if(compressed)compressedBytes+=counted;accountOwner(counted);
 };
 scene.traverse(o=>{
  object=o;ownerCode=0;
  const g=o.geometry;if(g&&!geometries.has(g)){geometries.add(g);attr(g.index);for(const a of Object.values(g.attributes||{}))attr(a);for(const list of Object.values(g.morphAttributes||{}))for(const a of list)attr(a);}
  attr(o.instanceMatrix);attr(o.instanceColor);texture(o.skeleton?.boneTexture);
  for(const mat of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){if(materials.has(mat))continue;materials.add(mat);for(const value of Object.values(mat))texture(value);}
 });
 // Video/compressed bytes are subsets, not extra allocations. The estimates
 // remain scene-visible lower bounds, not iOS process measurements.
 diag?.rare('external-resource-breakdown',geometryBytes,nativeBytes,gpuBytes,videoBytes,compressedBytes,geometries.size,materials.size,textures.size,handles.size,performance.now()-started);
 // Attribute shared resources to their first encountered owner, exactly once.
 // Owner codes follow geometry-capture.js: artwork, effect, wearable, city,
 // grass, enemy, plant, pickup, other, compositor.
 if(owners){ownerSampleTimes.set(scene,started);diag.mark('external-owner-breakdown',...owners.subarray(1));}
 return geometryBytes+nativeBytes+gpuBytes;
}

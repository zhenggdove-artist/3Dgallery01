import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectMP4,fastStartMP4,inspectGLB,deduplicateGLB,inspectImage,inspectWebM} from '../src/shared/artwork-media-format.js';
import {losslessPNG} from '../src/artwork-png-lossless.js';
const join=(...a)=>{const b=new Uint8Array(a.reduce((n,x)=>n+x.length,0));let p=0;for(const x of a){b.set(x,p);p+=x.length;}return b;};
const bytes=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
const u32=n=>{const b=new Uint8Array(4);new DataView(b.buffer).setUint32(0,n);return b;};
const box=(t,...a)=>{const b=join(...a);return join(u32(b.length+8),bytes(t),b);};
function mp4(codec='avc1'){
 const ftyp=box('ftyp',bytes('isom'),u32(0)),mdat=box('mdat',Uint8Array.from([1,2,3,4,5])),hdlr=box('hdlr',new Uint8Array(8),bytes('vide'));
 const sample=new Uint8Array(78),d=new DataView(sample.buffer);d.setUint16(24,32);d.setUint16(26,32);
 const avc=box(codec,sample,box('avcC',Uint8Array.from([1,100,0,10,255,225,0])));
 const stsd=box('stsd',u32(0),u32(1),avc),stco=box('stco',u32(0),u32(1),u32(ftyp.length+8));
 return join(ftyp,mdat,box('moov',box('trak',box('mdia',hdlr,box('minf',box('stbl',stsd,stco))))));
}
test('MP4 remux preserves encoded samples and shifts offsets, rejects non-AVC/truncated files',()=>{
 const a=mp4(),before=inspectMP4(a),b=fastStartMP4(a),after=inspectMP4(b);
 assert.equal(before.fastStart,false);assert.equal(after.fastStart,true);assert.deepEqual(a.subarray(before.mdat[0].body,before.mdat[0].end),b.subarray(after.mdat[0].body,after.mdat[0].end));assert.equal(after.offsets[0].n,after.mdat[0].body);assert.equal(fastStartMP4(b),b);assert.throws(()=>inspectMP4(mp4('hvc1')),/H.264/);assert.throws(()=>inspectMP4(a.subarray(0,a.length-1)));
});
function glb(){
 const doc={asset:{version:'2.0'},buffers:[{byteLength:256}],bufferViews:[{buffer:0,byteOffset:0,byteLength:128},{buffer:0,byteOffset:128,byteLength:128}]},json=new TextEncoder().encode(JSON.stringify(doc)),n=(json.length+3)&~3,b=new Uint8Array(28+n+256),d=new DataView(b.buffer);d.setUint32(0,0x46546c67,true);d.setUint32(4,2,true);d.setUint32(8,b.length,true);d.setUint32(12,n,true);d.setUint32(16,0x4e4f534a,true);b.fill(32,20,20+n);b.set(json,20);d.setUint32(20+n,256,true);d.setUint32(24+n,0x004e4942,true);b.fill(42,28+n);return b;
}
test('GLB packing deduplicates exact data, keeps both bufferView references',()=>{const a=glb(),b=deduplicateGLB(a),before=inspectGLB(a),after=inspectGLB(b);assert.ok(b.length<a.length);assert.equal(after.doc.bufferViews.length,2);for(let i=0;i<2;i++){const x=before.doc.bufferViews[i],y=after.doc.bufferViews[i];assert.deepEqual(before.bin.subarray(x.byteOffset,x.byteOffset+x.byteLength),after.bin.subarray(y.byteOffset,y.byteOffset+y.byteLength));}});
test('PNG original dimensions and invalid claimed formats',async()=>{const png=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jD1sAAAAASUVORK5CYII=','base64'));assert.deepEqual(inspectImage(png,'image/png'),{width:1,height:1});const b=await losslessPNG(new Blob([png],{type:'image/png'}),1,1);assert.ok(b.size<=png.length);assert.deepEqual(inspectImage(new Uint8Array(await b.arrayBuffer()),'image/png'),{width:1,height:1});assert.throws(()=>inspectImage(png,'image/jpeg'));assert.throws(()=>inspectWebM(png));});

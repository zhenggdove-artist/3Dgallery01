import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isPlainOpaquePNG,isPlainOpaqueJPEG,isPlainOpaqueWebP} from '../src/artwork-image-residency.js';
function png({color=2,depth=8,extra=[],width=32,height=32}={}){
 const chunks=[['IHDR',13],...extra.map(t=>[t,1]),['IDAT',1],['IEND',0]],out=new Uint8Array(8+chunks.reduce((n,[,size])=>n+12+size,0)),d=new DataView(out.buffer);d.setUint32(0,0x89504e47);d.setUint32(4,0x0d0a1a0a);let p=8;
 for(const [type,size] of chunks){d.setUint32(p,size);out.set([...type].map(c=>c.charCodeAt(0)),p+4);if(type==='IHDR'){d.setUint32(p+8,width);d.setUint32(p+12,height);out[p+16]=depth;out[p+17]=color;}p+=size+12;}return out;
}
test('cold native archive accepts only unambiguous opaque PNG and rejects colour transform or alpha',()=>{
 assert.equal(isPlainOpaquePNG(png()),true);assert.equal(isPlainOpaquePNG(png({extra:['sRGB','pHYs']})),true);
 assert.equal(isPlainOpaquePNG(png({color:6})),true,'actual decoded alpha is checked separately');
 for(const options of [{color:5},{depth:16},{extra:['iCCP']},{extra:['gAMA']},{extra:['tRNS']},{extra:['acTL']},{width:4096,height:4096}])assert.equal(isPlainOpaquePNG(png(options)),false);
});
test('JPEG/WebP eligibility excludes ICC, EXIF and animation instead of changing colour or playback',()=>{
 const jpeg=Uint8Array.from([255,216,255,192,0,8,8,0,1,0,1,3,255,218,0,2]);
 assert.equal(isPlainOpaqueJPEG(jpeg),true);
 assert.equal(isPlainOpaqueJPEG(Uint8Array.from([...jpeg.slice(0,2),255,225,0,2,...jpeg.slice(2)])),false);
 const webp=Uint8Array.from([82,73,70,70,12,0,0,0,87,69,66,80,86,80,56,76,0,0,0,0]);
 assert.equal(isPlainOpaqueWebP(webp),true);webp[12]=65;assert.equal(isPlainOpaqueWebP(webp),false);
});
test('GM copy is gated both at panel markup and local handler; no network transport',()=>{
 const ui=readFileSync(new URL('../src/ui.js',import.meta.url),'utf8'),main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 assert.match(ui,/renderGm\(\)\{\s*if\(!this\.isGM\(\)\)/);assert.match(ui,/if\(!action\|\|!this\.isGM\(\)\)return/);
 assert.match(ui,/data-gm-action="copy-runtime"/);
 const handler=main.slice(main.indexOf("ui.addEventListener('gm-copy-runtime'"),main.indexOf('function recordRenderHealth(now)'));
 assert.match(handler,/!gmEditingEnabled\(self\?\.profile\)\|\|!ui\.isGM\(\)\|\|ui\.panelName!=='gm'/);assert.match(handler,/navigator\.clipboard\.writeText\(value\)/);
 assert.doesNotMatch(handler,/network\.request|sendAction\(|\.token|artworkVideoDiagnostics\(/);
});

import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const engine=process.argv[2]||'chromium',site='http://127.0.0.1:8000';
for(let i=0;i<60;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']});
try{
 const page=await browser.newPage();await page.route('**/v335-bake-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));await page.goto(site+'/v335-bake-test');
 const report=await page.evaluate(async()=>{
  const {inspectArtworkBake}=await import('/src/shared/artwork-bake-format.js'),{unpackMipPage}=await import('/src/shared/native-mip-page-data.js');
  if(typeof OffscreenCanvas!=='function'||typeof Worker!=='function')return {unsupported:true};
  const rows=[];
  for(const type of ['image/png','image/jpeg']){
   const c=document.createElement('canvas');c.width=257;c.height=259;const ctx=c.getContext('2d');
   ctx.fillStyle='#ab39f1';ctx.fillRect(0,0,190,259);ctx.fillStyle='rgba(17,237,110,.63)';ctx.fillRect(90,70,120,150);
   const blob=await new Promise(r=>c.toBlob(r,type,.94));c.width=c.height=0;
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');
   const result=await new Promise(resolve=>{const worker=new Worker('/src/artwork-bake-worker.js',{type:'module'}),timer=setTimeout(()=>{worker.terminate();resolve({error:'timeout'});},30000);worker.onmessage=({data})=>{clearTimeout(timer);worker.terminate();resolve(data);};worker.onerror=e=>{clearTimeout(timer);worker.terminate();resolve({error:e.message||'worker error'});};worker.postMessage({blob,hash});});
   if(!result.bake){rows.push({type,error:result.error});continue;}
   const bytes=new Uint8Array(await result.bake.arrayBuffer()),info=inspectArtworkBake(bytes,hash);
   const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2',{premultipliedAlpha:false});if(!gl){rows.push({type,error:'Reference unavailable'});continue;}
   const url=URL.createObjectURL(blob),image=new Image();image.src=url;await image.decode();URL.revokeObjectURL(url);
   const t=gl.createTexture(),fbo=gl.createFramebuffer();let unequal=0,nonzero=0,maxPage=0;
   try{gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.SRGB8_ALPHA8,gl.RGBA,gl.UNSIGNED_BYTE,image);gl.generateMipmap(gl.TEXTURE_2D);gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
    for(const p of info.pages){gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,p.level);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Reference mip incomplete');const native=new Uint8Array(p.rawLength);gl.readPixels(p.x,p.y,p.width,p.height,gl.RGBA,gl.UNSIGNED_BYTE,native);const baked=unpackMipPage({raw:p.raw,bytes:bytes.subarray(p.offset,p.offset+p.length),length:p.rawLength});for(let i=0;i<native.length;i++){unequal+=Number(native[i]!==baked[i]);nonzero+=Number(baked[i]!==0);}maxPage=Math.max(maxPage,baked.length);}
    rows.push({type,width:info.width,height:info.height,pages:info.pages.length,rawBytes:info.rawBytes,storedBytes:info.bytes,unequal,nonzero,maxPage,glError:gl.getError()});
   }finally{gl.deleteFramebuffer(fbo);gl.deleteTexture(t);gl.getExtension('WEBGL_lose_context')?.loseContext();}
  }
  return {rows};
 });
 console.log('V335_OFFLINE_BAKE_PARITY '+JSON.stringify({engine,...report}));
 if(engine==='chromium'){assert.ok(report.rows?.length===2);for(const row of report.rows)assert.equal(row.error,undefined,JSON.stringify(row));}
 for(const row of report.rows||[]){if(row.error)continue;assert.equal(row.width,257);assert.equal(row.height,259);assert.ok(row.nonzero>0&&row.maxPage<=256*1024);assert.equal(row.glError,0);}
 // Candidate is deliberately never consumed in the live path. Differences
 // (including native decoder/mip generator variance) are reported, not waived.
}finally{await browser.close();}

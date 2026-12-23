import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_BIN||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const script=await readFile(new URL('../src/sign-art.js',import.meta.url),'utf8');
 const part=script.slice(script.indexOf('const HEAD_CROPS='),script.indexOf('function drawFoodHead')).replaceAll('export function','function');
 const load=script.slice(script.indexOf('export function loadSignPortraits(){'),script.indexOf('const palettes=')).replace('export function','function');
 const img='data:image/webp;base64,'+(await readFile(new URL('../art/sign-portraits.webp',import.meta.url))).toString('base64');
 const lib='data:text/javascript;base64,'+(await readFile(new URL('../vendor/three/examples/jsm/libs/fflate.module.js',import.meta.url))).toString('base64');
 const result=await page.evaluate(async({part,load,img,lib})=>{
  const {inflateSync}=await import(lib);
  const fixture=Function('inflateSync','let portraitLoad=null;'+part+load+';const read=()=>[...portraitHeads,...mutedHeads].map(c=>{const d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let s="";for(let k=0;k<d.length;k+=16384)s+=String.fromCharCode(...d.subarray(k,k+16384));return [c.width,c.height,btoa(s)]});return {loadSignPortraits,read,old(source){portraitHeads=[];mutedHeads=[];headCanvases(source);return read()}};')(inflateSync);
  let attempts=0;const NativeImage=window.Image;window.Image=class {constructor(){attempts++;throw Error('stalled image simulated')}};
  try{const start=performance.now();if(!await fixture.loadSignPortraits())throw Error('Baked load failed');const elapsed=performance.now()-start,baked=fixture.read();window.Image=NativeImage;
    const source=new Image();await new Promise((res,rej)=>{source.onload=res;source.onerror=rej;source.src=img;});const old=fixture.old(source);
    return {exact:JSON.stringify(baked)===JSON.stringify(old),count:baked.length,attempts,elapsed};
  }finally{window.Image=NativeImage;}
 },{part,load,img,lib});
 assert.equal(result.count,20);assert.equal(result.exact,true);assert.equal(result.attempts,0);
 console.log('V480_SIGN_PORTRAIT_BROWSER_OK:',JSON.stringify(result));
}finally{await browser.close();}

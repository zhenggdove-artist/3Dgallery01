import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ECONOMY} from '../src/shared/catalog.js';
import {createInitialWorld,ensureProfile} from '../src/shared/temple-rules.js';
import {portraitDimensions} from '../src/gm-mobile-preview.js';
import {prepareGalleryMedia} from '../src/artwork-media-cache.js';

test('starter grant applies once and Stuff uses server catalog rates',()=>{
 const world=createInitialWorld(100);
 const p=ensureProfile(world,'regular','guest','#fff',100);
 assert.equal(p.wallet,1000);
 assert.equal(ECONOMY.buildCosts.house,200);
 assert.equal(ECONOMY.buildCosts.cube,50);
 p.wallet=0;
 assert.equal(ensureProfile(world,'regular','guest','#fff',120).wallet,0);
});

test('player portrait fits without stretching or cropping on phones, tablets and desktops',()=>{
 for(const [w,h] of [[320,568],[390,844],[844,390],[768,1024],[1024,768],[640,480],[1366,768],[1920,1080],[800,480],[3440,1440]]){
  const d=portraitDimensions(w,h);
  assert.equal(d.width*16,d.height*9);
  assert.ok(d.displayWidth<=w&&d.displayHeight<=h-48);
  assert.ok(Math.abs(2*d.clientLeft+d.displayWidth-w)<1e-6);
 }
});

test('two encoded streams max through cache completion, duplicates, retry and reconnect',async()=>{
 const records=Array.from({length:54},(_,i)=>({mediaId:'art'+(i%53)}));
 const seen=new Map(),progress=[];let live=0,peak=0,calls=0;
 const storage={open:async()=>({match:async url=>seen.get(url),put:async(url,r)=>{
  await new Promise(resolve=>setTimeout(resolve,1));seen.set(url,r);live--;
 }})};
 const fetcher=async()=>{if(++calls===1)throw Error('transient');peak=Math.max(peak,++live);return {status:200};};
 for(let i=0;i<2;i++){
  progress.length=0;
  const result=await prepareGalleryMedia(records,'https://preview.invalid',(...v)=>progress.push(v),storage,fetcher,{concurrency:2});
  assert.deepEqual(result,{cached:54,total:54,failed:0});
  assert.deepEqual(progress.at(-1).slice(0,4),[54,54,0,0]);
  assert.equal(calls,54);assert.equal(peak,2);assert.equal(live,0);
 }
});

test('quota failure stops scheduling and drains any already active cache write exactly once',async()=>{
 let calls=0;
 const storage={open:async()=>({match:async()=>null,put:async()=>{if(++calls===1)throw new DOMException('full','QuotaExceededError');}})};
 const result=await prepareGalleryMedia(Array.from({length:54},(_,i)=>({mediaId:String(i)})),'https://preview.invalid',undefined,storage,async()=>({status:200}),{concurrency:2});
 assert.equal(calls,2);
 assert.deepEqual(result,{cached:1,total:54,failed:53});
});

// Guard the actual settings render path, not merely the viewport arithmetic.
test('public portrait checkbox is available independently of native device classification',()=>{
 const ui=readFileSync(new URL('../src/ui.js',import.meta.url),'utf8');
 const settings=ui.slice(ui.indexOf('  renderGraphicsSettings(){'),ui.indexOf('  galleryGuideKey(){'));
 assert.match(settings,/if\(portraitViewActive\(\)\|\|!gmMobilePreviewActive\(\)\)/);
 assert.doesNotMatch(settings,/controlDevice\(/);
 assert.match(settings,/box\.id='portrait-view'/);
 assert.match(settings,/setGmMobilePreview\(box\.checked,'mobile',true\)/);
 for(const id of ['graphics-quality','interface-language','frame-limit','focus-mode'])assert.ok(settings.includes(id),id);
});

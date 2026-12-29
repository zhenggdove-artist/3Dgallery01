import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {artworkCompressionRequested,loadArtworkRender} from '../src/artwork-render-texture.js';
import {prepareGalleryMedia} from '../src/artwork-media-cache.js';
const base='https://fixture.invalid',original=base+'/api/art-media/a',variant=base+'/api/art-render/a',old=base+'/api/art-media/removed';
test('KTX2 is opt-in and cannot allocate or fetch on the ordinary route',async()=>{
 assert.equal(artworkCompressionRequested(''),false);assert.equal(artworkCompressionRequested('?iphoneDiag=1'),false);assert.equal(artworkCompressionRequested('?artworkKtx=1'),true);
 const renderer={get extensions(){throw Error('Default route must not even probe extensions');}};
 assert.equal(await loadArtworkRender({}, {renderer,artworkRenderEnabled:false}, {mime:'image/png',mediaId:'a'},base),null);
});
test('mode switches do not erase published original or derivative cache entries',async()=>{
 const entries=new Map([[original,new Response('original')],[variant,new Response('compressed')],[old,new Response('removed')]]);
 const cache={keys:async()=>[...entries.keys()].map(url=>({url})),delete:async key=>entries.delete(typeof key==='string'?key:key.url),match:async url=>entries.get(url),put:async(url,response)=>entries.set(url,response)};
 const storage={open:async()=>cache},fetcher=async()=>{throw Error('Unexpected duplicate download');},records=[{mediaId:'a',renderV1:true}];
 for(const compressed of [false,true,false])assert.deepEqual(await prepareGalleryMedia(records,base,()=>{},storage,fetcher,{compressed}),{total:1,cached:1,failed:0});
 assert.equal(entries.has(original),true);assert.equal(entries.has(variant),true);assert.equal(entries.has(old),false);
});
test('native video pixel and image allocations use the same lane, with explicit media wait boundaries',()=>{
 const arena=readFileSync(new URL('../src/arena-view.js',import.meta.url),'utf8'),upload=readFileSync(new URL('../src/artwork-upload.js',import.meta.url),'utf8');
 assert.match(arena,/if\(preparing\|\|touch\|\|this\.largeArtworkUploads\)\{[\s\S]*?queue\.enqueue\(record\.id,async waitForMedia=>install\(await load\(waitForMedia\)\),staticInstall\?STATIC_INSTALL_PRIORITY:navigationDemand\?2\.75:!background,null,[^\n]*\{staticInstall,defer\}\)/);
 const surface=readFileSync(new URL('../src/artwork-surface.js',import.meta.url),'utf8');
 assert.match(surface,/const v=await waitForMedia\(async interrupt=>\{[\s\S]*?loadArtworkVideo[\s\S]*?\},\{interruptible:true\}\);\s*root\.userData\.video=v;[\s\S]*?texture=await createArtworkVideo\(root,v,undefined,current\);check\(\)/);
 assert.doesNotMatch(arena,/backgroundVideoLane|videoAllocationQueue/);assert.doesNotMatch(upload,/compileArtworkRender\(/);
});
test('V434 unshared gallery images wait for encoded transport outside the pooled pixel lease',()=>{
 const surface=readFileSync(new URL('../src/artwork-surface.js',import.meta.url),'utf8');
 assert.match(surface,/const imageBytes=artworkAssetReady\(key\)\?null:await waitForMedia\(\(\)=>artworkResponse\(url,signal,'blob'\),\{transportOnly:true,allowStaticBypass:false\}\);[\s\S]*?const source=await acquireArtworkAsset\(root,key,async sharedSignal=>\{const blob=imageBytes\?\?await artworkResponse\(url,sharedSignal,'blob'\);return decodeNativeArtworkSource/);
});

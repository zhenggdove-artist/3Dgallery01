import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8'),arena=readFileSync(new URL('../src/arena-view.js',import.meta.url),'utf8');
test('mobile gallery manifest/cache is reused and actual textures are prepared before Ready',()=>{
 const boot=main.slice(main.indexOf('async function boot()'),main.indexOf('async function completeFirebaseLogin'));
 assert.match(boot,/galleryManifest=lowPeak\?await prepareInitialGallery\(timings,\{encodedOnly:true/);
 assert.match(boot,/await prepareInitialGallery\(timings,lowPeak\?\{preparedManifest:galleryManifest[\s\S]*assetsReady=true;ui\.ready\(\)/);
 const prepare=main.slice(main.indexOf('async function prepareInitialGallery'),main.indexOf('async function boot()'));
 assert.match(prepare,/preparedManifest\?timings\.galleryMedia:await prepareGalleryMedia/);
 assert.match(prepare,/if\(encodedOnly\)\{retry\.hidden=true;return manifest;\}/);
});
test('authoritative gallery is reconciled before playable scene, not first camera turn',()=>{
 const join=main.slice(main.indexOf("ui.addEventListener('join'"),main.indexOf('const worldSceneAliases'));
 assert.match(join,/await arena\.loadCustomArtworks\(world\.customArtworks,network\.base,\{preparing:true[\s\S]*roomSceneReady=true/);
 assert.doesNotMatch(join,/roomSceneReady=true[\s\S]*loadCustomArtworks/);
 const install=arena.slice(arena.indexOf('const install=async root=>'),arena.indexOf('let pending;',arena.indexOf('const install=async root=>')));
 assert.match(install,/await this\.warmCustomArtwork\(root,\{entry:preparing\}\)[\s\S]*this\.scene\.add\(root\)/);
 assert.doesNotMatch(install,/artworkDepthVisible/);
});
test('world submission no longer invokes a second native fence; owner warmup waits once',()=>{
 const frame=main.slice(main.indexOf('function frame(now)'),main.indexOf('requestAnimationFrame(frame);\n\nfunction playAttackAudio'));
 assert.doesNotMatch(frame,/largeArtworkUploads\?\.afterSubmission|largeArtworkUploads\?\.begin/);
 const warm=arena.slice(arena.indexOf('async warmCustomArtwork'),arena.indexOf('setPlayerAnimation'));
 assert.doesNotMatch(warm,/artworkDepthFar/);
 assert.equal((warm.match(/awaitNativeWarmGpu\(/g)||[]).length,1);
 assert.match(warm,/if\(large\)\{[\s\S]*\.upload\(image,\{forceFence:textures\.size>1\}\)[\s\S]*else if\(useStablePaintPixels/);
});

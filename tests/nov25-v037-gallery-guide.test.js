import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('unread bulb uses a yellow CSS pulse, with reduced-motion fallback',()=>{
 const css=read('fidelity-ui.css'),html=read('index.html');
 assert.match(html,/id="gallery-guide" class="guide-unread"/);
 assert.match(css,/#gallery-guide\.guide-unread\{[\s\S]*?animation:gallery-guide-yellow-pulse/);
 const pulse=css.slice(css.indexOf('@keyframes gallery-guide-yellow-pulse'),css.indexOf('@keyframes gallery-guide-glow'));
 assert.doesNotMatch(pulse,/box-shadow/);
 assert.match(css,/@keyframes gallery-guide-glow\{0%,100%\{opacity:0\}50%\{opacity:1\}\}/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\s*#gallery-guide\.guide-unread\{animation:none/);
});
test('guide attention is persisted separately for each player and stops on rendering the guide',()=>{
 const ui=read('src/ui.js');
 assert.match(ui,/temple-gallery-guide-read-v1:'\+String\(this\.self\?\.key/);
 assert.match(ui,/localStorage\.setItem\(key,'1'\)/);
 assert.match(ui,/classList\.remove\('guide-unread'\)/);
 assert.match(ui,/this\.self=data\.self;this\.refreshGalleryGuideAttention\(\)/);
 assert.match(ui,/this\.renderGalleryGuide\(\);this\.markGalleryGuideRead\(\)/);
 const defaults=read('src/shared/entry-settings.js');assert.ok(defaults.includes('贊助GGdove NT$30'));assert.ok(defaults.includes('其他人的作品盜賣'));
});

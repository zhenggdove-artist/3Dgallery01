import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeEntrySettings,updateEntrySettings,ENTRY_GUIDE_DEFAULT,ENTRY_GUIDE_EN_DEFAULT,entryImageType} from '../src/shared/entry-settings.js';
import {publicEntrySettings,entrySettingsApi} from '../cloudflare/entry-settings.js';
import {createInitialWorld,worldView} from '../src/shared/temple-rules.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('entry defaults retain original guide and Win98 dimensions; independent device size and opacity persist',()=>{
 const d=normalizeEntrySettings();assert.equal(d.guide,ENTRY_GUIDE_DEFAULT);assert.equal(d.loadingSize.desktop.width,480);assert.equal(d.loadingSize.mobile.height,0);assert.equal(d.loginOpacity,100);
 const old={...d,loadingBackground:{desktop:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',mobile:null}};
 const s=updateEntrySettings(old,{guide:'new\n<test>',loadingSize:{desktop:{width:600,height:200},mobile:{width:300,height:0}},loadingOpacity:45,loginOpacity:70});
 assert.equal(s.guide,'new\n<test>');assert.deepEqual(s.loadingBackground,old.loadingBackground);assert.equal(s.loadingSize.mobile.width,300);assert.equal(s.loadingOpacity,45);assert.equal(s.loginOpacity,70);assert.equal(s.revision,1);
 assert.throws(()=>updateEntrySettings(s,{...s,loadingOpacity:0}));assert.throws(()=>updateEntrySettings(s,{...s,guide:' '.repeat(4001)}));assert.throws(()=>updateEntrySettings(s,{...s,loadingSize:{...s.loadingSize,mobile:{width:300,height:50}}}));
 const w=createInitialWorld(1);w.entrySettings=s;w.wantedSettings={zalgo:{speed:77,color:'#ff0000'}};assert.deepEqual(worldView(w,null).entrySettings,s);assert.equal(publicEntrySettings(w).zalgo.speed,77);assert.equal(publicEntrySettings(w).zalgo.color,'#ff0000');
});
test('image magic is checked and unauthorized writes are rejected before reading body',async()=>{
 assert.equal(entryImageType('image/png',new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0])),true);assert.equal(entryImageType('image/png',new Uint8Array(20)),false);
 const room={readWorld:()=>({profiles:{p:{admin:false}}})};const res=await entrySettingsApi(room,new Request('https://example.org/api/gm/entry-settings',{method:'POST',body:'{}'}),{profile_key:'p'},new URL('https://example.org/api/gm/entry-settings'));assert.equal(res.status,403);
});
test('public entry metadata loads before main without blocking it; shared perimeter and safe guide rendering',()=>{
 const h=read('index.html'),ui=read('src/ui.js'),entry=read('src/entry-presentation.js'),worker=read('cloudflare/worker.js');
 assert.ok(h.includes('"src/shared/entry-settings.js"'));assert.match(h,/startEntryPresentation/);assert.match(entry,/mountWantedFrame\(card,zalgo\)/);assert.match(entry,/stopWantedFrame\(card\)/);assert.match(ui,/renderGalleryGuideText\(p,this\.world\?\.entrySettings,this\.galleryGuideLanguage\)/);assert.match(entry,/span\.textContent=copy\.slice/);assert.match(entry,/document\.createTextNode\(copy\.slice/);assert.ok(worker.indexOf("path==='/api/entry-settings'")<worker.indexOf('const token=this.token(request,url),session=this.session(token)'));
});

test('loading and login share device-specific image variables without changing opacity or fallback',()=>{
 const css=read('fidelity-ui.css'),entry=read('src/entry-presentation.js');
 assert.match(css,/#loading,#entry\{background-image:var\(--entry-loading-bg-desktop,none\)!important;background-size:cover!important;background-position:center!important;background-repeat:no-repeat!important\}/);
 assert.match(css,/@media\(max-width:720px\),\(pointer:coarse\)\{#loading,#entry\{background-image:var\(--entry-loading-bg-mobile,var\(--entry-loading-bg-desktop,none\)\)!important\}/);
 assert.match(css,/#entry \.temple-entry-card\{opacity:var\(--entry-login-opacity,1\)\}/);
 assert.match(entry,/login\.parentElement\.style\.backgroundImage=stage\.style\.backgroundImage/);
 assert.ok(entry.includes('上傳後同時套用於 Loading 與登入畫面'));
});

test('bilingual guide migration preserves existing Chinese and old-client writes preserve English',()=>{
 const prior=normalizeEntrySettings({guide:'原本中文'});assert.equal(prior.guide,'原本中文');assert.equal(prior.guideEn,ENTRY_GUIDE_EN_DEFAULT);
 const next=updateEntrySettings(prior,{...prior,guide:'新中文',guideEn:'English\r\n<plain>'});assert.equal(next.guideEn,'English\n<plain>');assert.equal(next.guide,'新中文');
 const {guideEn,...legacy}=next;const oldClient=updateEntrySettings(next,{...legacy,guide:'修改中文'});assert.equal(oldClient.guideEn,guideEn);
 for(const bad of ['',null,5,'x'.repeat(4001)])assert.throws(()=>updateEntrySettings(next,{...next,guideEn:bad}));
 const w=createInitialWorld(1);w.entrySettings=next;assert.equal(worldView(w,null).entrySettings.guideEn,guideEn);assert.equal(publicEntrySettings(w).guideEn,guideEn);
});
test('guide language toggle is scoped and safe; GM edits both text fields independently',()=>{
 const ui=read('src/ui.js'),entry=read('src/entry-presentation.js'),css=read('fidelity-ui.css');
 assert.match(ui,/button\.textContent='中 \/ EN'/);assert.match(ui,/this\.galleryGuideLanguage=this\.galleryGuideLanguage==='en'\?'zh':'en'/);assert.match(ui,/renderGalleryGuideText\(p,this\.world\?\.entrySettings,this\.galleryGuideLanguage\)/);
 assert.match(entry,/language==='en'\?settings\.guideEn/);assert.match(entry,/textarea name="guide" lang="zh-Hant"/);assert.match(entry,/textarea name="guideEn" lang="en"/);assert.match(entry,/guide:draft\.guide,guideEn:draft\.guideEn/);assert.match(css,/#panel\.gallery-guide-floating button\.gallery-guide-language/);
});

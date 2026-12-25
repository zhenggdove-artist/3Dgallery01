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
 assert.ok(h.includes('"src/shared/entry-settings.js"'));assert.match(h,/startEntryPresentation/);assert.match(entry,/mountWantedFrame\(card,zalgo\)/);assert.match(entry,/stopWantedFrame\(card\)/);assert.match(ui,/renderGalleryGuideText\(p,this\.world\?\.entrySettings,this\.galleryGuideLanguage\)/);assert.match(entry,/span\.textContent=copy\.slice/);assert.match(entry,/document\.createTextNode\(copy\.slice/);const publicEntry=worker.indexOf("path==='/api/entry-settings'"),authentication=worker.indexOf('const token=this.token(request,url),session=await this.authSession(token)');assert.ok(publicEntry>=0&&authentication>=0,'both public settings and private authentication boundary must exist');assert.ok(publicEntry<authentication,'entry metadata remains available before session authentication');
});

test('loading and login share device-specific image variables without changing opacity or fallback',()=>{
 const css=read('fidelity-ui.css'),entry=read('src/entry-presentation.js');
 assert.match(css,/#loading,#entry\{background-image:var\(--entry-loading-bg-desktop,none\)!important;background-size:cover!important;background-position:center!important;background-repeat:no-repeat!important\}/);
 assert.match(css,/@media\(orientation:portrait\) and \(max-width:720px\),\(orientation:portrait\) and \(pointer:coarse\)\{#loading,#entry\{background-image:var\(--entry-loading-bg-mobile,var\(--entry-loading-bg-desktop,none\)\)!important\}/);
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

test('first-entry welcome defaults are bilingual and old clients preserve independently saved GM styles',()=>{
 const d=normalizeEntrySettings({guide:'舊操作說明',guideEn:'Legacy gallery guide'});
 assert.match(d.drawingGuide.zh,/綠色禮物盒/);
 assert.match(d.drawingGuide.en,/green gift box/);
 assert.equal(d.drawingGuide.size,17);
 const result=updateEntrySettings(d,{...d,drawingGuide:{zh:'歡迎\r\n<純文字>',en:'Welcome\r\nPick a gift',color:'#7F269C',size:23}});
 assert.deepEqual(result.drawingGuide,{zh:'歡迎\n<純文字>',en:'Welcome\nPick a gift',color:'#7f269c',size:23});
 const {drawingGuide,...oldClient}=result;
 assert.deepEqual(updateEntrySettings(result,oldClient).drawingGuide,drawingGuide);
 assert.equal(result.guide,'舊操作說明');assert.equal(result.guideEn,'Legacy gallery guide');
 for(const invalid of [{zh:''},{en:'a'.repeat(241)},{color:'url(x)'},{size:35},{size:12.5}])
  assert.throws(()=>updateEntrySettings(result,{...result,drawingGuide:{...drawingGuide,...invalid}}));
});

test('GM welcome style persists through actual settings endpoint and is broadcast, but player writes are refused',async()=>{
 const world={entrySettings:normalizeEntrySettings(),profiles:{gm:{admin:true},guest:{admin:false}},revision:1};
 let saved=0,broadcast=0;
 const room={readWorld:()=>world,world:()=>world,consumeRate:()=>true,save:w=>{assert.equal(w,world);saved++;},broadcastWorld:w=>{assert.equal(w,world);broadcast++;}};
 const base='https://fixture.invalid/api/gm/entry-settings',payload={...world.entrySettings,drawingGuide:{zh:'畫翅膀',en:'Draw wings',color:'#924118',size:20}};
 const req=key=>entrySettingsApi(room,new Request(base,{method:'POST',body:JSON.stringify(payload)}),{profile_key:key},new URL(base));
 assert.equal((await req('guest')).status,403);
 const ok=await req('gm');assert.equal(ok.status,200);assert.deepEqual((await ok.json()).drawingGuide,payload.drawingGuide);
 assert.equal(saved,1);assert.equal(broadcast,1);assert.deepEqual(publicEntrySettings(world).drawingGuide,payload.drawingGuide);
});

test('GM preview and player tutorial use same plain text, styling and window shell',async()=>{
 const {renderEntryDrawingGuideText}=await import('../src/entry-presentation.js');
 const p={};const styles=new Map(),node={style:{setProperty:(k,v)=>styles.set(k,v)},querySelector:s=>s==='p'?p:null};
 const v={zh:'中文\n<不要執行>',en:'English\n<img src=x>',color:'#923166',size:24};
 renderEntryDrawingGuideText(node,v,'en');
 assert.equal(p.textContent,v.en);assert.equal(node.lang,'en');
 assert.equal(styles.get('--drawing-guide-color'),v.color);assert.equal(styles.get('--drawing-guide-size'),'24px');
 renderEntryDrawingGuideText(node,v,'zh-Hant');assert.equal(node.lang,'zh-Hant');assert.equal(p.textContent,v.zh);
 const setting=read('src/entry-presentation.js'),starter=read('src/starter-weapon-window.js');
 assert.match(setting,/renderEntryDrawingGuideText\(drawingPreview,draft\.drawingGuide/);
 assert.match(starter,/renderEntryDrawingGuideText\(note,value,language\)/);
 assert.match(starter,/mountEntryDrawingGuideFrame\(note\)/);
 assert.match(setting,/mountEntryDrawingGuideFrame\(node\)\{mountWantedFrame\(node,zalgo\);\}/);
});


test('published Loading artwork follows the March poster, preserving the GM upload and clear paths',async()=>{
 const {imageUrl}=await import('../src/entry-presentation.js');
 assert.match(read('fidelity-ui.css'),/html\[data-entry-march-mobile\] #entry\{background-size:contain!important/);
 assert.match(read('fidelity-ui.css'),/@media\(orientation:landscape\) and \(pointer:coarse\)\{html\[data-entry-march-desktop\] #entry\{background-size:contain!important/);
 assert.doesNotMatch(read('fidelity-ui.css'),/html\[data-entry-march-(?:mobile|desktop)\] #loading/);
 const base='https://fixture.invalid';
 const desktop='72b70c79-909f-48be-9459-11d94c2cf592',mobile='e6dbe66d-cede-4c13-80ec-8b24a99e09af';
 for(const [device,id] of [['desktop',desktop],['mobile',mobile]]){
  const url=new URL(imageUrl(base,id));assert.ok(url.pathname.endsWith('/assets/savage-debris-loading-'+device+'-20270301.jpg'));
  const bytes=readFileSync(url);assert.equal(bytes.readUInt16BE(0),0xffd8);
 }
 const later='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
 assert.equal(imageUrl(base,later),base+'/api/entry-background/'+later);
 assert.equal(imageUrl(base,null),'');
});

test('V487 keeps the currently saved GM welcome style and extends the copy to the blue mask gift',()=>{
 const old=normalizeEntrySettings({drawingGuide:{zh:'點選綠色/紅色禮物盒繪製一隻怪物/翅膀\n製造一些混沌吧！ᕦ⊙෴⊙ᕤ',en:'Tap the Green/Red gift box to draw a Monster/Wings and join the chaos!ᕦ⊙෴⊙ᕤ',color:'#ff0000',size:14}}).drawingGuide;
 assert.match(old.zh,/藍色.*頭飾面具/);assert.match(old.en,/Blue.*Headwear Mask/);assert.equal(old.color,'#ff0000');assert.equal(old.size,14);
 assert.deepEqual(normalizeEntrySettings({drawingGuide:old}).drawingGuide,old);
});

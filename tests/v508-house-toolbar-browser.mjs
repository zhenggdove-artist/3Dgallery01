// Browser fixture of the actual build toolbar and loaded CSS: no world or accounts.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {translateUi} from '../src/ui-language.js';
import {buildToolbarPosition} from '../src/operation-prompt-layout.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('index.html'),toolbar=html.match(/<div id="build-mode" hidden>.*?<\/div>/)[0];
const css=[...html.matchAll(/<link rel="stylesheet" href="\.\/([^"?]+\.css)(?:\?[^"]*)?"/g)].map(m=>read(m[1])).join('\n');
const uiCode=read('src/ui.js'),method=uiCode.match(/setBuildKind\(kind,bookstore=false\)\{[^\n]+\}/)[0];
const change=uiCode.match(/\$\('build-random-continuous'\)\.onchange=[^\n]+/)[0];
const click=uiCode.match(/\$\('build-randomize'\)\.onclick=\(\)=>\{[^}]+\};/)[0];
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const [width,height,touch] of [[320,568,true],[375,667,true],[844,390,true],[1280,720,false]]){
  for(const lang of ['zh-Hant','en']){
   const page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch});
   const markup=toolbar.replace(/>([^<>]+)</g,(_,s)=>'>'+translateUi(s,lang)+'<');
   await page.route('http://build.test/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/'){await route.fulfill({contentType:'text/html; charset=utf-8',body:'<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+css+'</style><div id="hud">'+markup+'</div>'});return;}
    if(/^\/src\/[\w/-]+\.js$/.test(path)){await route.fulfill({contentType:'text/javascript',body:read(path.slice(1))});return;}
    await route.abort();
   });
   await page.goto('http://build.test/');
   await page.evaluate(async lang=>{
    localStorage.setItem('temple-ui-language-v1',lang);
    const {bindBuildToolbar}=await import('/src/operation-prompt-layout.js');
    window.toolbarLayout=bindBuildToolbar(()=>{});
   },lang);
   await page.evaluate(({method,click,change,place,label})=>{
    window.$=id=>document.getElementById(id);
    window.translateUi=()=>place;
    window.events=[];
    window.component={emit:(type,detail)=>events.push(detail?{type,detail}:type),...new Function('return ({'+method+'})')()};
    new Function(click).call(component);new Function(change).call(component);
    component.setBuildKind('house');
    $('build-kind').textContent=label;$('build-mode').hidden=false;
   },{method,click,change,place:translateUi('E · PLACE',lang),label:translateUi('HOUSE #999999999',lang)});
   const result=await page.evaluate(()=>{
    const b=$('build-mode'),rect=b.getBoundingClientRect(),children=[...b.children].filter(x=>!x.hidden);
    return {outer:{width:rect.width,height:rect.height},labels:children.map(x=>({id:x.id,opacity:getComputedStyle(x).opacity,color:getComputedStyle(x).color,weight:getComputedStyle(x).fontWeight,width:x.getBoundingClientRect().width,height:x.getBoundingClientRect().height,left:x.getBoundingClientRect().left-rect.left,right:rect.right-x.getBoundingClientRect().right}))};
   });
   const position=buildToolbarPosition({width,height},result.outer,[]);
   assert.ok(position.x>=8&&position.y>=8&&position.x+result.outer.width<=width-8.001+0.01&&position.y+result.outer.height<=height-8.001+0.01);
   for(const l of result.labels){assert.equal(l.opacity,'1');assert.ok(l.color==='rgb(255, 255, 255)'||l.color==='rgb(255, 225, 138)',l.color);assert.equal(l.weight,'700');assert.ok(l.left>=0&&l.right>=0);}
   const btn=page.locator('#build-randomize');assert.ok(await btn.isVisible());assert.ok((await btn.boundingBox()).height>=36);
   await btn.click();assert.deepEqual(await page.evaluate(()=>events),['build-randomize']);
   const continuous=page.locator('#build-random-continuous');await continuous.check();
   assert.deepEqual(await page.evaluate(()=>events.at(-1)),{type:'build-random-continuous',detail:{enabled:true}});
   await page.evaluate(()=>toolbarLayout.layout());
   const toggle=page.locator('#build-toggle'),bar=page.locator('#build-mode');
   const header=await page.locator('#build-drag').boundingBox(),expanded=await bar.boundingBox();
   await page.mouse.move(header.x+header.width/2,header.y+header.height/2);await page.mouse.down();await page.mouse.move(header.x+header.width/2,header.y+header.height/2-60,{steps:5});await page.mouse.up();
   assert.ok(Math.abs((await bar.boundingBox()).y-expanded.y)>20);
   assert.equal(await toggle.textContent(),'−');
   await toggle.click();assert.equal(await toggle.textContent(),'＋');assert.equal(await toggle.getAttribute('aria-expanded'),'false');
   const mini=await bar.boundingBox();assert.equal(mini.width,42);assert.equal(mini.height,42);
   assert.equal(await btn.isVisible(),false);assert.equal(await continuous.isChecked(),true);
   assert.equal(await bar.evaluate(el=>el.hidden),false);
   // Move the minimized handle far away, then restore without resetting the check.
   await page.mouse.move(mini.x+21,mini.y+21);await page.mouse.down();await page.mouse.move(25,30,{steps:6});await page.mouse.up();
   const moved=await bar.boundingBox();assert.ok(Math.abs(moved.x-mini.x)+Math.abs(moved.y-mini.y)>10);
   assert.equal(await toggle.textContent(),'＋');await toggle.click();assert.equal(await toggle.textContent(),'−');
   assert.equal(await continuous.isChecked(),true);assert.ok(await btn.isVisible());
   const restored=await bar.boundingBox();assert.ok(restored.x>=8&&restored.y>=8&&restored.x+restored.width<=width-7&&restored.y+restored.height<=height-7);
   await page.evaluate(()=>toolbarLayout.layout());
   assert.deepEqual(await bar.boundingBox(),restored);
   for(const [kind,bookstore] of [['cube',false],['art-bomb',false],['house',true]]){
    await page.evaluate(({kind,bookstore})=>component.setBuildKind(kind,bookstore),{kind,bookstore});
    assert.equal(await btn.isVisible(),false);
   }
   await page.close();
   console.log(width,height,lang,result.outer);
  }
 }
}finally{await browser.close()}

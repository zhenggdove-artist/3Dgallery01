import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {guardFace} from '../src/monster-scroll-icon.js';

const read=name=>readFile(new URL('../'+name,import.meta.url),'utf8');
const [ui,bag,...styles]=await Promise.all(['src/ui.js','src/bag-view.js','styles.css','fidelity-ui.css','wing-atelier.css'].map(read));
const section=ui.slice(ui.indexOf('  renderWingShop(profile){'),ui.indexOf('  setWingPaymentStatus(value)'));
const icons=bag.slice(bag.indexOf('const scrollFrame='),bag.indexOf('function guardCell(')).replaceAll('export const ','const ');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox']});
try{
 for(const [width,locale] of [[320,'zh-Hant'],[960,'en']]){
  const page=await browser.newPage({viewport:{width,height:780},isMobile:width===320,hasTouch:width===320});
  await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><body class="panel-wing-shop"><main id="panel"><div id="panel-content"></div></main>');
  for(const content of styles)await page.addStyleTag({content});
  await page.evaluate(({section,icons,locale,guardFace})=>{
   const create=Function('uiLanguage','escape','guardFace',icons+';return {'+section+'};');
   window.subject={
    ...create(()=>locale,value=>String(value).replace(/[<>&"]/g,''),guardFace),
    content:document.getElementById('panel-content'),
    wingPaymentStatus:{checkoutEnabled:true,checkoutMode:'stage-only',amount:30,flexibleAmount:true,maxQuantity:10,maxAmount:20000}
   };
   document.getElementById('panel').hidden=false;document.getElementById('panel').style.display='block';
   window.subject.renderWingShop({wingDesignCredits:1,monsterScrolls:1});
  },{section,icons,locale,guardFace});
  const wing=page.locator('button[data-design-reward="wing"]'),monster=page.locator('button[data-design-reward="monster"]');
  const pay=page.locator('[data-wing-checkout]');
  assert.equal(await page.locator('select[data-design-reward]').count(),0);
  assert.equal(await wing.getAttribute('aria-pressed'),'true');
  assert.equal(await wing.locator('strong').textContent(),locale==='en'?'Wing drawing scroll':'翅膀繪卷');
  assert.equal(await monster.locator('strong').textContent(),locale==='en'?'Monster drawing scroll':'怪物繪卷');
  assert.equal(await wing.locator('svg').count(),1);
  assert.equal(await monster.locator('svg[role=img]').count(),1);
  const a=await wing.boundingBox(),b=await monster.boundingBox();
  assert.ok(a&&b&&b.x>=a.x+a.width&&Math.abs(a.y-b.y)<1&&b.x+b.width<=width+1);
  if(width===320)await monster.tap();else{await monster.focus();await page.keyboard.press('Enter');}
  assert.equal(await monster.getAttribute('aria-pressed'),'true');
  assert.equal(await wing.getAttribute('aria-pressed'),'false');
  assert.deepEqual(await page.evaluate(()=>window.subject.wingSupportSelection),{quantity:1,amount:30,reward:'monster'});
  await page.locator('[data-wing-order-quantity]').selectOption('2');
  assert.equal(await page.locator('[data-wing-order-summary]').textContent(),locale==='en'?'2 × Monster drawing scroll':'2 × 怪物繪卷');
  await page.locator('[data-wing-order-amount]').fill('59');
  assert.equal(await pay.isDisabled(),true);
  await page.locator('[data-wing-order-amount]').fill('80');
  assert.equal(await pay.isEnabled(),true);
  await wing.click();
  assert.deepEqual(await page.evaluate(()=>window.subject.wingSupportSelection),{quantity:2,amount:80});
  await monster.click();
  await page.evaluate(()=>window.subject.renderWingShop({wingDesignCredits:0,monsterScrolls:0}));
  assert.equal(await monster.getAttribute('aria-pressed'),'true');
  assert.deepEqual(await page.evaluate(()=>window.subject.wingSupportSelection),{quantity:2,amount:80,reward:'monster'});
  await page.evaluate(()=>{window.subject.wingCheckoutBusy=true;window.subject.renderWingShop({});});
  assert.equal(await wing.isDisabled(),true);
  assert.equal(await monster.isDisabled(),true);
  assert.equal(await pay.isDisabled(),true);
  await page.close();
 }
 console.log('Support picker passed: 320px touch + desktop keyboard, BAG icons, two products, validation and order payload; no checkout submitted.');
} finally {await browser.close();}

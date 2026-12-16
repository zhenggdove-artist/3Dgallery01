import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 for(const viewport of [{width:390,height:844},{width:1280,height:800}]){
  const page=await browser.newPage({viewport});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/__artist-ui-fixture',r=>r.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/fidelity-ui.css"><link rel="stylesheet" href="/wing-atelier.css"><body class="panel-open"><section id="panel" hidden><div id="panel-content"></div></section><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script></body>`}));
  await page.goto(base+'/__artist-ui-fixture');
  const result=await page.evaluate(async()=>{
   const {TempleUI}=await import('/src/ui.js');
   const {renderOriginalBag}=await import('/src/bag-view.js');
   const {registerCustomWings}=await import('/src/shared/catalog.js');
   const panel=document.querySelector('#panel'),content=document.querySelector('#panel-content');
   const wing=(n,owner,listed)=>({id:'gm-wing-00000000-0000-4000-8000-00000000000'+n,name:'Artist Wing '+n,design:'painted-wing',slot:'wings',rarity:'rare',tier:3,color:'#abcdef',ownerKey:owner,personalWing:true,createdAt:n,...(listed?{artistListing:{price:200,seller:owner,updatedAt:n}}:{})});
   const own=wing(1,'me',true),other=wing(2,'other',true),unlisted=wing(3,'me',false),available=wing(4,'another',true);
   const wings=[own,other,unlisted,available];registerCustomWings(wings);
   const profile={key:'me',name:'Me',inventory:[own.id,other.id,unlisted.id,'wings-42'],equipment:{},fusion:{},fusionByInstance:{},wallet:10000,wingDesignCredits:0,level:1};
   profile.inventoryInstances=profile.inventory.map((itemId,i)=>({itemId,uid:'uid-'+i,viewed:true,acquiredAt:i}));
   const ui=Object.create(TempleUI.prototype),actions=[];
   Object.assign(ui,{panel,content,panelName:'shop',shopTab:'head',self:{key:'me',profile},world:{profile,customWings:wings,shopPrices:{}},isGM:()=>false,toast:message=>{throw Error(message);},openPanel:name=>actions.push({open:name}),renderPanel:()=>ui.panelName==='shop'?ui.renderShop(profile):renderOriginalBag(ui,profile),emit:(name,d)=>{actions.push({name,action:d.action,data:d.data});d.resolve?.(d.action==='artist-list'?{artistListedWingId:d.data.wingId}:{artistPurchasedWingId:d.data.wingId});}});
   content.addEventListener('click',e=>{if(ui.panelName==='shop')void ui.panelClick(e);});
   const check=(condition,message)=>{if(!condition)throw Error(message);};
   const oneShop=()=>check(['.shop-layout','.shop-grid','.shop-detail','.shop-tabs'].every(s=>content.querySelectorAll(s).length===1),'Duplicated or missing shop regions');
   const tab=id=>content.querySelector('[data-shop-tab="'+id+'"]').click();
   ui.renderShop(profile);oneShop();
   check(content.querySelector('.shop-tabs > .shop-tab-row > [data-shop-tab="artist"]'),'Missing top-level Artist Stuff');
   content.insertAdjacentHTML('beforeend','<div class="shop-layout"><div class="shop-grid"></div><div class="shop-detail"></div></div>');
   ui.renderShop(profile);oneShop();
   const grid=content.querySelector('.shop-grid');
   for(const id of ['artist','wings','head','weapons','artist','head','artist']){tab(id);oneShop();check(content.querySelector('.shop-grid')===grid,'Shop grid unnecessarily replaced');}
   const artistIds=[...content.querySelectorAll('[data-shop-select]')].map(n=>n.dataset.shopSelect);
   check(artistIds.length===3&&artistIds.includes(own.id)&&artistIds.includes(other.id)&&artistIds.includes(available.id)&&!artistIds.includes(unlisted.id),'Incorrect marketplace filter');
   content.querySelector('[data-shop-select="'+available.id+'"]').click();oneShop();
   check(content.querySelector('.shop-detail .item [data-artist-buy]')&&!content.querySelector('.shop-detail [data-buy]'),'Artist purchase not using standard detail');
   content.querySelector('[data-artist-buy]').click();await Promise.resolve();await Promise.resolve();
   check(actions.some(a=>a.action==='artist-buy'&&a.data.wingId===available.id&&a.data.price===200),'Artist purchase not dispatched');
   ui.panelName='bag';ui.bagCategory='all';renderOriginalBag(ui,profile);
   content.querySelector('#artist-list-button').click();
   panel.hidden=false;
   const cells=[...content.querySelectorAll('[data-artist-list-select]')];
   check(cells.length===2&&cells.every(n=>n.classList.contains('bag-cell')&&n.querySelector('img[data-preview]')&&!n.draggable&&!n.hasAttribute('data-inventory-index')),'LIST ITEM does not show eligible inventory previews');
   check(cells.some(n=>n.dataset.artistListSelect===own.id)&&cells.some(n=>n.dataset.artistListSelect===unlisted.id),'Wrong artist listing inventory');
   check(!content.querySelector('select[name="wing"]'),'Unexpected text selector');
   const buttons=[...content.querySelectorAll('.bag-tab-row:first-child button')],rects=buttons.map(n=>n.getBoundingClientRect());
   check(rects.every(r=>r.width>0&&r.height>0&&Math.abs(r.width-rects[0].width)<1&&Math.abs(r.height-rects[0].height)<1),'Fusion/List Item size differs from category buttons');
   check(getComputedStyle(content.querySelector('#artist-list-button')).boxShadow!=='none','Missing golden glow');
   content.querySelector('#fusion-toggle').click();check(ui.bagFusionMode&&ui.bagCategory==='artist-list','Fusion changed listing category');
   cells.find(n=>n.dataset.artistListSelect===unlisted.id).click();
   const input=content.querySelector('#bag-detail input[name="price"]');input.value='777';
   renderOriginalBag(ui,profile);check(content.querySelector('#bag-detail input')===input&&input.value==='777','Snapshot refresh erased listing draft');
   input.form.requestSubmit();await Promise.resolve();await Promise.resolve();
   check(actions.some(a=>a.action==='artist-list'&&a.data.wingId===unlisted.id&&a.data.price===777),'Listing request not dispatched');
   profile.inventory=[];profile.inventoryInstances=[];renderOriginalBag(ui,profile);
   check(!content.querySelector('[data-artist-list-select]')&&content.querySelector('[data-artist-support]'),'Missing empty eligibility state');
   content.querySelector('[data-artist-support]').click();
   check(actions.some(a=>a.open==='wing-shop'),'Missing support entry');
   return {artistIds,buttonDimensions:rects.map(r=>[r.width,r.height]),actions:actions.map(a=>a.action||a.open)};
  });
  assert.deepEqual(errors,[]);console.log('V385 artist UI verified',viewport,result);await page.close();
 }
}finally{await browser.close();}

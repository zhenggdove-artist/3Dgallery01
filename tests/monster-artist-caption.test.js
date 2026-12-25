import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createInitialWorld,ensureProfile,applyAction,worldView} from '../src/shared/temple-rules.js';
import {guardMarketPage} from '../src/shared/artist-market.js';
import {IslandEnemies} from '../src/island-enemies.js';
import {createPaperModel} from '../src/paper-model.js';

function publicDrawings(){
 const now=20000000,w=createInitialWorld(now);
 const gm={key:'gm',name:'GM',role:'fighter',admin:true,position:[75,0,0],color:'#ffffff'};
 const artist={...gm,key:'artist',name:'Artist login',admin:false};
 const buyer={...gm,key:'buyer',name:'Buyer',admin:false,position:[77,0,0]};
 for(const a of [gm,artist,buyer])ensureProfile(w,a.key,a.name,a.color,now,a.admin);
 w.profiles.artist.wanted={name:'Original artist'};
 const act=(a,action,data={})=>applyAction(w,a,{...data,action},{now,actors:[gm,artist,buyer],rng:()=>.45});
 const paper=(name,wild)=>({media:{type:'image/webp',id:crypto.randomUUID()},paper:{name,wild,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),artistName:'Forged author'}});
 assert.ok(!act(gm,'gm-monster-scroll',{targetKey:artist.key}).error);
 assert.ok(!act(gm,'gm-monster-scroll',{targetKey:artist.key}).error);
 const guard=act(artist,'redeem-monster-scroll',paper('Guardian drawing',false));
 assert.ok(guard.guardSummoned,guard.error);
 const wild=act(artist,'redeem-monster-scroll',paper('Wild drawing',true));
 assert.ok(wild.monsterId,wild.error);
 assert.ok(!act(gm,'gm-boss-scroll',{targetKey:artist.key}).error);
 const boss=act(artist,'redeem-boss-scroll',paper('BOSS drawing',true));
 assert.ok(boss.monsterId,boss.error);
 assert.ok(!act(artist,'artist-list',{guardId:guard.monsterId,price:100}).error);
 const offer=guardMarketPage(w,buyer.key,0).items.find(x=>x.id===guard.monsterId);
 assert.ok(offer);
 const sale=act(buyer,'artist-buy',{guardId:offer.id,token:offer.token,price:100});
 assert.ok(sale.artistPurchasedGuardId,sale.error);
 assert.ok(!act(buyer,'guard-equip',{guardId:sale.artistPurchasedGuardId}).error);
 const snapshot=worldView(w,buyer.key,now);
 const ids=[guard.monsterId,wild.monsterId,boss.monsterId,sale.artistPurchasedGuardId];
 const states=ids.map(id=>snapshot.monsters.find(m=>m.id===id));
 assert.ok(states.every(m=>m?.drawn&&m.artistName==='Original artist'));
 assert.ok(states.every(m=>!Object.hasOwn(m,'artistKey')));
 assert.ok(states.every(m=>!Object.hasOwn(m,'paperBrain')));
 return {states,rigs:snapshot.paperRigs};
}

test('all drawn world monsters display canonical creator below HP, never current owner',()=>{
 const {states,rigs}=publicDrawings();
 const extraLive=states.map(state=>({state,root:createPaperModel(rigs[state.id],9,()=>new T.Texture())}));
 const unknown={...states[0],id:'legacy-unknown',ownerName:'Unknown owner',artistName:undefined};
 extraLive.push({state:unknown,root:createPaperModel(rigs[states[0].id],9,()=>new T.Texture())});
 const canvases=[];
 const prior=globalThis.document;
 globalThis.document={createElement(tag){
  assert.equal(tag,'canvas');
  const fills=[],strokes=[],ctx={clearRect(){},strokeText(...args){strokes.push({font:this.font,args});},fillText(...args){fills.push({font:this.font,args});}};
  const c={width:0,height:0,fills,strokes,getContext:()=>ctx};canvases.push(c);return c;
 }};
 const camera=new T.PerspectiveCamera();
 const view=Object.create(IslandEnemies.prototype);
 Object.assign(view,{current:null,state:null,extraLive,spells:new Map(),placeModel(){},attackEffects:{sync(){}}});
 const run=()=>view.update(.016,1000,800,camera);
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' != '+b);
 try{
  run();
  assert.equal(canvases.length,5);
  const labels=extraLive.map(({root})=>root.userData.healthBar.children[2]);
  const maps=labels.map(l=>l.material.map);
  for(let i=0;i<labels.length;i++){
   const {root,state}=extraLive[i],bar=root.userData.healthBar,label=labels[i],c=canvases[i];
   assert.equal(bar.children.length,3,'same back+fill+one label');
   assert.equal(label.geometry,bar.children[0].geometry,'reuse health bar plane');
   assert.equal(c.width,256);
   assert.equal(c.height,i===4?40:80);
   assert.deepEqual(c.fills[0],{font:'bold 28px system-ui',args:[state.name,128,20,248]});
   const pixelY=y=>label.position.y+(c.height/2-y)*label.scale.y/c.height;
   near(pixelY(20),.38);
   if(i===4){assert.equal(c.fills.length,1);continue;}
   assert.deepEqual(c.fills[1],{font:'bold 18px system-ui',args:['by Original artist',128,62,248]});
   assert.deepEqual(c.strokes[1],c.fills[1]);
   assert.ok(pixelY(62)<-.065);
   assert.ok(pixelY(62)+((18+3)/2)*label.scale.y/c.height<-.065,'credit glyph and outline clear HP lower edge');
  }
  for(let frame=0;frame<3600;frame++)run();
  assert.equal(canvases.length,5);
  labels.forEach((l,i)=>assert.equal(l.material.map,maps[i]));
  // A late public artist update redraws just that label; removing it restores
  // old dimensions and leaves no invented author. Damage never redraws text.
  let released=0;maps[4].addEventListener('dispose',()=>released++);
  unknown.artistName='Legacy artist';unknown.hp*=.5;run();
  assert.equal(canvases.length,6);assert.equal(released,1);
  assert.equal(labels[4].material.map.image.fills[1].args[0],'by Legacy artist');
  assert.equal(labels[4].parent.userData.healthRatio,unknown.hp/unknown.maxHp);
  delete unknown.artistName;run();
  assert.equal(canvases.length,7);
  assert.equal(labels[4].material.map.image.height,40);
  assert.equal(labels[4].material.map.image.fills.length,1);
  let finalDisposed=0;labels[4].material.map.addEventListener('dispose',()=>finalDisposed++);
  extraLive[4].root.releasePaper();extraLive[4].root.releasePaper();assert.equal(finalDisposed,1);
 }finally{
  for(const {root} of extraLive)root.releasePaper();
  if(prior)globalThis.document=prior;else delete globalThis.document;
 }
});

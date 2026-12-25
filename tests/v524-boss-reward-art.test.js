import test from 'node:test';
import assert from 'node:assert/strict';
import {bossSpotlightView,bossRewardArtView} from '../src/shared/boss-spotlight.js';
import {itemPreview,loadBossPortrait} from '../src/boss-reward-art.js';
import {wingIcon,invalidateWingIcon} from '../src/reletter/garden-art.js';
const id='gm-wing-00000000-0000-4000-8000-000000000001';
const wing={id,design:'painted-wing',name:'ROCKETTTTTTT',personalWing:true,ownerKey:'artist-private',artistName:'Creator',color:'#12abef',outline:[[.1,.3],[.2,.1],[.9,.2],[.85,.8],[.15,.75]],strokes:[],createdAt:0,scaleX:1,scaleY:1,shape:'freehand',tier:3,price:12};
const boss={id:'boss-1',boss:true,enabled:true,name:'Tod',artistKey:'artist-private',paper:{media:'original-atlas'},rewardSelection:{kind:'wing',id}};
test('featured artwork query projects exact first selected reward only, including revision zero',()=>{
 const other={...wing,id:'other-asset',name:'Other'};
 const world={wildMonsterSpawns:[boss],customWings:[wing,other],profiles:{'artist-private':{name:'Creator'}}};
 const visible=bossSpotlightView(world).boss;
 assert.equal(visible.reward.artRevision,0);assert.equal(visible.reward.strokes,undefined);
 const item=bossRewardArtView(world,id,0);
 assert.deepEqual(item.outline,wing.outline);assert.deepEqual(item.strokes,wing.strokes);assert.equal(item.color,wing.color);
 for(const key of ['ownerKey','artistKey','personalWing','price','tier'])assert.equal(item[key],undefined);
 assert.equal(bossRewardArtView(world,other.id,0),null);
 assert.equal(bossRewardArtView(world,id,1),null);
 assert.equal(bossRewardArtView(world,id,NaN),null);
 const edited={...world,customWings:[{...wing,updatedAt:85}]};assert.equal(bossSpotlightView(edited).boss.reward.artRevision,85);assert.equal(bossRewardArtView(edited,id,0),null);
 assert.equal(bossRewardArtView({...world,wildMonsterSpawns:[{...boss,enabled:false}]},id,0),null);
});
test('nonblocking exact local art, stale/missing single fetch, transient retry and abort',async()=>{
 const original=globalThis.document;
 let pngCalls=0,renders=0;
 const good='data:image/png;base64,'+'A'.repeat(48),bad='data:,';
 const exports=[bad,good,good];
 const canvas=()=>{const c={width:0,height:0,attrs:{},setAttribute(k,v){this.attrs[k]=v;},toDataURL(){pngCalls++;return exports.shift()||good;}};const ctx=new Proxy({canvas:c},{get(target,k){return k in target?target[k]:(...args)=>{if(k==='fill')renders++;};},set(target,k,v){target[k]=v;return true;}});c.getContext=()=>ctx;return c;};
 globalThis.document={createElement:tag=>{assert.equal(tag,'canvas');return canvas();}};
 const makeSlot=()=>({isConnected:true,children:['loading'],replaceChildren(...x){this.children=x;}});
 const reward={id,kind:'wing',name:wing.name,artRevision:0};
 try{
  // The first invalid Canvas2D export must not poison the persistent icon cache.
  assert.equal(wingIcon(wing),null);assert.equal(wingIcon(wing),good);assert.equal(wingIcon(wing),good);assert.equal(pngCalls,2);
  invalidateWingIcon(wing,good);assert.equal(wingIcon(wing),good);assert.equal(pngCalls,3);
  const slot=makeSlot(),controller=new AbortController();const direct=itemPreview(slot,reward,{customWings:[wing]},null,controller.signal);
  assert.deepEqual(slot.children,['loading']);assert.equal(await direct,true);assert.equal(slot.children[0].width,768);assert.equal(slot.children[0].height,640);assert.equal(pngCalls,3);
  assert.ok(renders>0);
  let calls=[];const revision=45;
  const updated={...wing,createdAt:revision,color:'#ff0000',privateProfile:'not used'};
  const payload={id,design:'painted-wing',artRevision:revision,color:updated.color,outline:updated.outline,strokes:[]};
  const network={request:async(path,opts)=>{calls.push(path);assert.ok(opts.abortController.signal);if(calls.length===1)throw Error('transient');return {item:payload};}};
  const second=makeSlot(),pending=itemPreview(second,{...reward,artRevision:revision},{customWings:[wing]},network,new AbortController().signal);
  assert.deepEqual(second.children,['loading']);assert.equal(calls.length,0);assert.equal(await pending,true);
  assert.equal(calls.length,2);assert.ok(calls.every(p=>p==='/api/boss-spotlight?rewardId='+id+'&artRevision=45'));assert.equal(second.children[0].width,768);assert.equal(pngCalls,3);
  let abortedFetch=false,fetchCount=0;const stop=new AbortController(),third=makeSlot();
  const slow={request(_path,{abortController}){fetchCount++;return new Promise((resolve,reject)=>abortController.signal.addEventListener('abort',()=>{abortedFetch=true;reject(Error('cancelled'));},{once:true}));}};
  const interrupted=itemPreview(third,{...reward,artRevision:999},{customWings:[]},slow,stop.signal);
  await new Promise(resolve=>setTimeout(resolve,20));stop.abort();assert.equal(await interrupted,false);assert.equal(fetchCount,1);assert.equal(abortedFetch,true);assert.deepEqual(third.children,['loading']);
  const mask={id:'painted-mask-00000000-0000-4000-8000-000000000002',design:'painted-mask',strokes:[{tool:'brush',color:'#ffaa00',opacity:1,size:12,points:[[.2,.2],[.8,.8]]}],createdAt:5};
  const maskSlot=makeSlot();
  assert.equal(await itemPreview(maskSlot,{id:mask.id,kind:'headwear',name:'Mask',artRevision:5},{customWings:[mask]},null,new AbortController().signal),true);
  assert.equal(maskSlot.children[0].width,256);
 }finally{invalidateWingIcon(wing);globalThis.document=original;}
});
test('avatar image failure retries same public source without displaying broken image',async()=>{
 const oldImage=globalThis.Image,oldFetch=globalThis.fetch;
 const source='https://test.invalid/api/wanted/media/avatar';const requests=[];
 class FakeImage{
  style={};
  set src(value){this._src=value;queueMicrotask(()=>{if(value.startsWith('blob:'))this.onload?.();else this.onerror?.();});}
  removeAttribute(){this._src='';}
 }
 globalThis.Image=FakeImage;globalThis.fetch=async(url,opts)=>{requests.push({url,cache:opts.cache});return new Response(new Blob(['original-png-bytes']));};
 const slot={isConnected:true,children:['ARTIST'],replaceChildren(...x){this.children=x;}};
 const stop=new AbortController();
 try{
  const pending=loadBossPortrait(slot,source,'Artist',{x:30,y:40},stop.signal);
  assert.deepEqual(slot.children,['ARTIST']);assert.equal(await pending,true);
  assert.deepEqual(requests,[{url:source,cache:'reload'}]);assert.equal(slot.children[0].alt,'Artist');assert.equal(slot.children[0].style.objectPosition,'30% 40%');stop.abort();
  assert.equal(slot.children[0]._src,'');
 }finally{globalThis.Image=oldImage;globalThis.fetch=oldFetch;}
});

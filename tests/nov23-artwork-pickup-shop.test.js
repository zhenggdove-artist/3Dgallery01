import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SHOP_ITEMS,itemById,isMysteryWeapon} from '../src/shared/catalog.js';
import {weaponRangeClass} from '../src/reletter/odd-weapons.js';
import {PLATFORMS,distance2d,nearbySnapshotRows} from '../src/shared/arena.js';
import {artworkPickupReach} from '../src/shared/artwork-library.js';
import {applyAction,createInitialWorld,ensureProfile} from '../src/shared/temple-rules.js';

test('sniper, prism and lightning weapons appear in FAR, not MID or Mystery',()=>{
  for(const id of ['black-cat',...Array.from({length:5},(_,i)=>'prism-'+(i+1)),...Array.from({length:5},(_,i)=>'storm-'+(i+1))]){
    const item=itemById(id);
    assert.ok(item,id);
    assert.equal(item.slot,'weapon',id);
    assert.equal(weaponRangeClass(item),'far',id);
    assert.equal(isMysteryWeapon(item),false,id);
    assert.equal(item.mysteryWeapon,false,id);
    assert.ok(SHOP_ITEMS.some(entry=>entry.id===id),id);
  }
  assert.equal(weaponRangeClass(itemById('frost-5')),'mid','unrelated staves retain MID classification');
  assert.ok(itemById('black-cat').price>1000,'shop reclassification does not discount the sniper');
});

test('Giraffe Boomerang costs 19,999 coins server-side and retains Mystery classification',()=>{
  const giraffe=itemById('giraffe'),now=42_000,world=createInitialWorld(now);
  assert.equal(giraffe.price,19999);
  assert.equal(giraffe.sell,4999);
  assert.equal(giraffe.mysteryWeapon,true);
  const profile=ensureProfile(world,'player','Player','#abcdef',now);
  profile.wallet=19998;
  const actor={key:'player',name:'Player',color:'#abcdef',role:'fighter',position:[0,0,0]};
  assert.equal(applyAction(world,actor,{action:'buy',itemId:'giraffe'},{now}).error,'Not enough coins');
  profile.wallet=19999;
  assert.equal(applyAction(world,actor,{action:'buy',itemId:'giraffe'},{now:now+1}).error,undefined);
  assert.equal(profile.wallet,0);
});

test('artwork pickup respects its GM saved display location and small motion latency',()=>{
  const now=53_000,world=createInitialWorld(now),id=PLATFORMS[0].id;
  world.artworkLayout[id]={position:[18,5,15],rotation:[0,0,0],scale:[1,1,1],revision:3};
  const actor=(key,position)=>({key,name:key,color:'#abcdef',role:'fighter',position});
  assert.equal(applyAction(world,actor('far',[24,5,15]),{action:'pickup-artwork',platformId:id},{now}).error,'Move closer to the artwork');
  const pickup=applyAction(world,actor('near',[22.8,5,15]),{action:'pickup-artwork',platformId:id},{now});
  assert.equal(pickup.error,undefined);
  assert.equal(world.artworks[id].holder,'near');
  assert.equal(applyAction(world,actor('another',[18,5,15]),{action:'pickup-artwork',platformId:id},{now}).error,'Artwork is unavailable');
});

test('GM-enlarged artwork remains collectible near its rendered edge',()=>{
  const now=54_000,world=createInitialWorld(now),id=PLATFORMS[1].id;
  const layout={position:[18,11,15],rotation:[0,0,0],scale:[4,2,4],revision:7};
  world.artworkLayout[id]=layout;
  const reach=artworkPickupReach(layout);
  assert.equal(reach.horizontal,7.8);
  assert.equal(reach.vertical,8);
  const actor=(key,x)=>({key,name:key,color:'#abcdef',role:'fighter',position:[x,11,15]});
  assert.equal(applyAction(world,actor('far',28),{action:'pickup-artwork',platformId:id},{now}).error,'Move closer to the artwork');
  assert.equal(applyAction(world,actor('near',25.5),{action:'pickup-artwork',platformId:id},{now}).error,undefined);
  assert.equal(world.artworks[id].holder,'near');
});

test('artwork interaction takes priority over decorations and exposes server errors',()=>{
  const arena=readFileSync(new URL('../src/arena-view.js',import.meta.url),'utf8');
  const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
  assert.match(arena,/distance<=reach\.horizontal&&\(!artwork\|\|distance<artwork\.distance\)/);
  assert.match(arena,/if\(artwork\)return remember\(artwork\);/);
  assert.match(arena,/artworkPickupReach\(layout\)/);
  assert.match(main,/action==='pickup-artwork'\|\|!/);
});

test('indexed artwork/coin search matches original priority and reach while moving and at respawn',t=>{
 let now=10000;t.mock.method(Date,'now',()=>now);
 const definitions=Array.from({length:100},(_,i)=>({id:'art'+i,artPosition:[(i%10)*15,5,Math.floor(i/10)*15],coinPosition:[(i%10)*15+2,0,Math.floor(i/10)*15]}));
 const world={artworks:Object.fromEntries(definitions.map((p,i)=>[p.id,{holder:i%7===0?'another':null,availableAt:i%3===0?11000:0}])),coins:Object.fromEntries(definitions.map(p=>[p.id,{available:true}])),artworkLayout:{art1:{position:[8,5,0],scale:[15,1,15]}},groundDrops:[{id:'drop',position:[1,0,0]}],structures:[],plants:[]};
 const source=readFileSync(new URL('../src/arena-view.js',import.meta.url),'utf8'),start=source.indexOf('  nearest(position){'),end=source.indexOf('  groundHeight(',start);assert.ok(start>=0&&end>start);
 const nearest=new Function('nearbySnapshotRows','distance2d','DEFAULT_PICKUP_REACH','return ({'+source.slice(start,end)+'}).nearest;')(nearbySnapshotRows,distance2d,artworkPickupReach(null));
 const arena={world,nearest,artworkRenderDefinitions:()=>definitions,cacheArtworkPickupReach(layout){const reach=artworkPickupReach(layout);this.artworkPickupReaches.set(layout,reach);return reach;}};
 function reference(position){let artwork=null,candidate=null;const consider=(type,id,distance)=>{if(distance<4.4&&(!candidate||distance<candidate.distance))candidate={type,id,distance};};
  for(const p of definitions){const art=world.artworks[p.id],layout=world.artworkLayout[p.id],loc=layout?.position||p.artPosition,reach=artworkPickupReach(layout);if(art&&!art.holder&&now>=(art.availableAt||0)&&Math.abs(position[1]-loc[1])<=reach.vertical){const distance=distance2d(position,loc);if(distance<=reach.horizontal&&(!artwork||distance<artwork.distance))artwork={type:'artwork',id:p.id,distance};}if(world.coins[p.id]?.available)consider('coin',p.id,distance2d(position,p.coinPosition));}
  if(artwork)return artwork;for(const d of world.groundDrops)consider('drop',d.id,distance2d(position,d.position));return candidate;}
 for(const time of [10000,11000,12000]){now=time;for(let x=-10;x<145;x+=3)for(let z=-10;z<145;z+=7){const p=[x,5,z];assert.deepEqual(arena.nearest(p),reference(p));assert.deepEqual(arena.nearest(p),reference(p));}}
 const p=[45,5,0];now=10000;arena.nearestCache=null;assert.deepEqual(arena.nearest(p),reference(p));now=11000;assert.deepEqual(arena.nearest(p),reference(p));
});

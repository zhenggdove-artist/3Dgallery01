import assert from 'node:assert/strict';
import {test} from 'node:test';
import {monsterCatalogueView} from '../src/shared/temple-rules.js';
const media=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const monster=(n,name='Monster '+n,extra={})=>({id:'private-monster-'+n,name,artistName:'Author',paper:{media:media(n)},...extra});
test('public catalogue includes all drawn monster kinds, offline guardians, not respawn or reward copies',()=>{
 const wild=monster(1),boss=monster(2,'Boss',{boss:true}),guardian=monster(3,'Guardian');
 const world={wildMonsterSpawns:[wild,boss],monsters:[{...wild,active:true,wildSpawnId:wild.id,paperBrain:{owner:'private-key'}},{...guardian,id:'active-guardian',paperBrain:{owner:'private-key'},active:true}],profiles:{'private-key':{name:'Private',secret:'never public',guardStorage:[{...guardian,id:'active-guardian'},monster(4,'Offline'),{...boss,id:'reward-copy'}]},'other-key':{guardStorage:[{...wild,id:'seller-copy'}]}}};
 const all=monsterCatalogueView(world);
 assert.equal(all.total,4);
 assert.deepEqual(all.entries.map(e=>e.kind),['wild','boss','guardian','guardian']);
 for(const e of all.entries)assert.deepEqual(Object.keys(e).sort(),['artistName','kind','media','name']);
 assert.ok(!JSON.stringify(all).includes('private-'));
 world.wildMonsterSpawns=[];world.monsters=[];world.profiles['private-key'].guardStorage=[monster(4,'Offline')];world.profiles['other-key'].guardStorage=[];
 assert.equal(monsterCatalogueView(world).total,1);
});
test('catalogue is bounded and deterministic, preserving distinct drawings with identical image media',()=>{
 const world={wildMonsterSpawns:Array.from({length:25},(_,i)=>monster(i+1))};
 world.wildMonsterSpawns.push(monster(1,'Independently named drawing'));
 const first=monsterCatalogueView(world,0),next=monsterCatalogueView(world,1),last=monsterCatalogueView(world,999);
 assert.equal(first.total,26);assert.equal(first.entries.length,12);assert.equal(next.entries.length,12);assert.equal(last.entries.length,2);assert.equal(last.page,2);assert.equal(last.more,false);
 assert.equal(new Set([...first.entries,...next.entries,...last.entries].map(e=>e.media+'|'+e.name)).size,26);
 assert.deepEqual(monsterCatalogueView(world,-1),first);assert.deepEqual(monsterCatalogueView(world,NaN),first);
 assert.deepEqual(monsterCatalogueView({}),{entries:[],page:0,more:false,total:0});
});

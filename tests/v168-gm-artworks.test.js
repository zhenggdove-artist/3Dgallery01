import test from 'node:test';
import assert from 'node:assert/strict';
import {gmArtworkGroups} from '../src/shared/gm-artwork-manager.js';
import {gmArtworkDestination} from '../src/shared/wanted-list.js';
test('GM artwork grouping uses authenticated uploader, includes offline and distinct same-name players',()=>{
 const world={customArtworks:[{id:'a',owner:'a',title:'old',author:'Other'},{id:'b',owner:'b',title:'B',uploaderName:'Offline'},{id:'c',owner:'c',title:'C',uploaderName:'Offline'}],artworkLayout:{a:{title:'New'}}};
 const groups=gmArtworkGroups(world,[],new Map([['a',{name:'Actual uploader'}]]));assert.equal(groups.find(g=>g.key==='owner:a').label,'Actual uploader');assert.equal(groups.find(g=>g.key==='owner:a').works[0].title,'New');assert.equal(groups.filter(g=>g.label==='Offline').length,2);assert.equal(groups.find(g=>g.key==='original').works.length,13);
});
test('GM exact destination works for unloaded media and does not move artwork; removed works cannot jump',()=>{
 const world={customArtworks:[{id:'a',position:[65,2,0]},{id:'b',position:[70,2,0]}],artworkLayout:{b:{position:[75,2,0]}},artworks:{b:{holder:'x'}},cityDamage:{}};
 const old=JSON.stringify(world),d=gmArtworkDestination(world,'b',100);assert.equal(d.id,'b');assert.equal(d.savedLocation,true);assert.deepEqual(d.lookAt,[75,2,0]);assert.equal(JSON.stringify(world),old);world.removedArtworkIds=['b'];assert.equal(gmArtworkDestination(world,'b'),null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPresentedWingMerger} from '../src/shared/world-patch.js';

test('unchanged immutable catalog pair is not serialized on subsequent world revisions',()=>{
 const merge=createPresentedWingMerger();let serializations=0;
 const data={id:'wing-1',createdAt:1,design:'painted-wing',artistListing:{price:3000,updatedAt:2}};
 const previous=[{...data,toJSON(){serializations++;return data;}}],incoming=[{...data}];
 assert.equal(merge(previous,incoming),previous);
 const first=serializations;assert.ok(first>0);
 for(let i=0;i<1000;i++)assert.equal(merge(previous,incoming),previous);
 assert.equal(serializations,first);
});

test('fresh listing, price, visual and retirement revisions retain authoritative catalog behavior',()=>{
 const merge=createPresentedWingMerger();
 const initial=[{id:'wing-1',createdAt:1,design:'painted-wing'}];
 const duplicate=structuredClone(initial);
 assert.equal(merge(initial,duplicate),initial);
 const listed=[{...initial[0],artistListing:{price:3000,updatedAt:2}}];
 const a=merge(initial,listed);assert.equal(a[0].artistListing.price,3000);
 const revised=[{...a[0],artistListing:{price:4200,updatedAt:3}}];
 const b=merge(a,revised);assert.equal(b[0].artistListing.price,4200);
 assert.equal(merge(b,duplicate),b);
 assert.equal(merge(b,listed),b);
 const visual=[{...b[0],updatedAt:4,name:'Revised'}];
 const c=merge(b,visual);assert.equal(c[0].name,'Revised');
 const retired=[{...c[0],retired:true,retiredAt:5}];
 const d=merge(c,retired);assert.equal(d[0].retired,true);
 const added=merge(d,[{id:'wing-2',createdAt:6}]);assert.equal(added.length,2);
 assert.equal(merge(added,[]),added);
});

test('replayed wing catalog returns before rebuilding registry or scene',()=>{
 const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 const handler=source.split("network.addEventListener('wing-catalog',event=>{")[1].split("network.addEventListener('wanted-settings'")[0];
 assert.ok(handler.includes('if(wings===existing)return;'));
 assert.ok(handler.indexOf('if(wings===existing)return;')<handler.indexOf('registerCustomWings(wings)'));
 assert.ok(handler.indexOf('if(wings===existing)return;')<handler.indexOf('syncWorld()'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {summonedGuardVitals} from '../src/guard-vitals.js';

const g=(id,extra={})=>({id,name:'Monster '+id,equipped:true,...extra});
const m=(id,extra={})=>({id,name:'World '+id,active:true,hp:120,maxHp:200,...extra});

test('only privately owned, equipped and living guards appear; never more than three',()=>{
 const profile={guards:[g('stowed',{equipped:false}),g('defeated'),g('inactive'),g('missing'),g('a'),g('a'),g('b'),g('c'),g('extra')]};
 const monsters=[m('wild'),m('another-player'),m('stowed'),m('defeated',{hp:0}),m('inactive',{active:false}),m('a'),m('b'),m('c'),m('extra')];
 assert.deepEqual(summonedGuardVitals(profile,monsters).map(g=>g.id),['a','b','c']);
 assert.deepEqual(summonedGuardVitals({guards:[]},monsters),[]);
 assert.deepEqual(summonedGuardVitals(profile,[]),[]);
});
test('live HP, maxHP and safe names follow authoritative state; localized unnamed fallback',()=>{
 const profile={guards:[g('abc123',{unnamed:true,name:'未命名 abc12'}),g('bad'),g('ok',{name:'<b>我的守護怪物</b>'})]},monsters=[m('abc123',{hp:340.5,maxHp:300}),m('bad',{maxHp:NaN}),m('ok',{hp:7.8,maxHp:48.2})];
 assert.deepEqual(summonedGuardVitals(profile,monsters),[
  {id:'abc123',name:'Unnamed abc12',hp:300,max:300},
  {id:'ok',name:'<b>我的守護怪物</b>',hp:7.8,max:48.2}
 ]);
 assert.equal(summonedGuardVitals(profile,monsters,'zh-Hant')[0].name,'未命名 abc12');
 monsters[0].hp=0;assert.deepEqual(summonedGuardVitals(profile,monsters).map(g=>g.id),['ok']);
});

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {monsterCatalogueApi} from '../cloudflare/monster-catalogue.js';
import {monsterCatalogueKey} from '../src/shared/temple-rules.js';
const id='00000000-0000-4000-8000-000000000001',a={id:'original',name:'Same image A',artistName:'Artist',paper:{media:id},boss:true},b={...a,id:'other',name:'Same image B'};
test('catalogue moderation is GM-only, persistent, reversible and leaves game records intact',async()=>{
 const world={wildMonsterSpawns:[a,b],profiles:{gm:{admin:true},guest:{guardStorage:[{...a,id:'copy'}]}}},before=JSON.stringify(world),hidden=new Set();
 const room={readWorld:()=>world,consumeRate:()=>true,sql:{exec(sql,key){
  if(sql.startsWith('INSERT OR IGNORE'))hidden.add(key);
  else if(sql.startsWith('DELETE'))hidden.delete(key);
  else if(sql.startsWith('SELECT'))return {toArray:()=>[...hidden].map(entry_key=>({entry_key}))};
  else assert.fail(sql);
 }}};
 const req=async(admin,session='gm',body=null)=>{const url=new URL('http://fixture/api/'+(admin?'gm/':'')+'monster-catalogue?page=0');return monsterCatalogueApi(room,new Request(url,body?{method:'POST',body:JSON.stringify(body)}:{}),{profile_key:session},url,admin);};
 const entry={media:id,name:a.name,artistName:a.artistName};
 assert.equal((await req(true,'guest')).status,403);
 assert.equal((await req(true,'guest',{...entry,action:'remove'})).status,403);
 assert.equal((await req(false,'guest',{...entry,action:'remove'})).status,403);
 assert.equal((await req(true,'gm',{...entry,name:'bad',action:'remove'})).status,404);
 assert.equal((await req(false,'guest').then(r=>r.json())).total,2);
 assert.deepEqual(await req(true,'gm',{...entry,action:'remove'}).then(r=>r.json()),{ok:true,hidden:true});
 assert.deepEqual([...hidden],[monsterCatalogueKey(entry)]);
 const publicList=await req(false,'guest').then(r=>r.json());assert.equal(publicList.total,1);assert.equal(publicList.entries[0].name,b.name);assert.equal('hidden' in publicList.entries[0],false);
 const adminList=await req(true).then(r=>r.json());assert.equal(adminList.total,2);assert.equal(adminList.entries.find(x=>x.name===a.name).hidden,true);
 assert.equal(JSON.stringify(world),before,'the original BOSS, reward copy and the other artwork must remain untouched');
 assert.deepEqual(await req(true,'gm',{...entry,action:'restore'}).then(r=>r.json()),{ok:true,hidden:false});
 assert.equal((await req(false,'guest').then(r=>r.json())).total,2);assert.equal(hidden.size,0);
});

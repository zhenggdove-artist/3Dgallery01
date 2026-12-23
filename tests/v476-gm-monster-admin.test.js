import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,gmDrawnMonsterView,worldReferencesMedia,worldView} from '../src/shared/temple-rules.js';
import {restorePaperAtlas,restorePaperBones} from '../src/paper-editor.js';
const atlas=crypto.randomUUID(),pivots='80'.repeat(16),bounds='0000ffff'.repeat(8),bones='80804090'.repeat(8);
const paper={media:atlas,pivots,bounds,quad:true,sx:1,sy:1,drawingScore:37,drawingComment:'test'};
const guard=(id,name)=>({id,name,paper:{...paper},level:7,xp:12,hp:123,maxHp:567,damage:34,readyAt:0,paperBrain:{skills:['staff-fire'],drive:1,path:'direct',pace:1,cursor:0}});
function fixture(){
 const now=20_000,w=createInitialWorld(now);
 const gm={key:'gm',name:'GM',role:'fighter',admin:true,position:[75,0,0],color:'#fff'};
 const player={...gm,key:'player',name:'Player',admin:false};const buyer={...player,key:'buyer',name:'Buyer'};
 for(const a of [gm,player,buyer])ensureProfile(w,a.key,a.name,a.color,now,a.admin);
 const first=guard('g1','First'),copy=guard('g2','Purchased copy');
 w.profiles.player.guardStorage=[first];w.profiles.player.guardBagOrder=['g1'];
 w.profiles.player.guardSkillNotices=[{guardId:'g1',id:'g1:5'}];w.profiles.buyer.guardStorage=[copy];w.profiles.buyer.guardBagOrder=['g2'];
 w.guardOffers=[{id:'g1',owner:player.key,media:atlas,token:'original',artistListing:{price:40}},{id:'g2',owner:buyer.key,media:atlas,token:'copy',artistListing:{price:20}}];
 const act=(actor,action,args={})=>applyAction(w,actor,{action,...args},{now,actors:[gm,player,buyer]});
 return {w,gm,player,buyer,first,copy,act,now};
}
test('selected guardian skeleton edit retains stats, ownership, offer identity and separate purchased atlas',()=>{
 const {w,gm,player,buyer,first,copy,act,now}=fixture();
 const before=structuredClone(first),other=structuredClone(copy);
 const next=crypto.randomUUID();
 const data={id:'g1',kind:'guard',expectedMedia:atlas,expectedName:'First',media:{id:next,type:'image/png'},paper:{quad:true,worm:true,bones,bounds,pivots}};
 assert.equal(act(player,'gm-drawn-monster-rig',data).error,'GM only');
 assert.equal(act({...gm,admin:false},'gm-drawn-monster-rig',data).error,'GM only');
 assert.ok(act(gm,'gm-drawn-monster-rig',{...data,expectedMedia:crypto.randomUUID()}).error);
 const result=act(gm,'gm-drawn-monster-rig',data);assert.equal(result.monsterAdminId,'g1');
 assert.deepEqual(first,{...before,paper:{...before.paper,media:next,worm:true,bones}});
 assert.deepEqual(copy,other);
 assert.equal(w.guardOffers[0].media,next);assert.notEqual(w.guardOffers[0].token,'original');
 assert.equal(w.guardOffers[1].media,atlas);assert.equal(w.guardOffers[1].token,'copy');
 assert.equal(worldReferencesMedia(w,atlas),true);
 assert.equal(gmDrawnMonsterView(w,{id:'g1',kind:'guard'}).paper.bones,bones);
 assert.equal(worldView(w,buyer.key,now).profile.guards[0].media,atlas);
});
test('deletion removes only selected owned identity and listing, preserves shared references and other media users',()=>{
 const {w,gm,player,buyer,act}=fixture(),data={id:'g1',kind:'guard',expectedMedia:atlas,expectedName:'First',confirmDelete:true};
 assert.ok(act(player,'gm-drawn-monster-delete',data).error);
 assert.ok(act(gm,'gm-drawn-monster-delete',{...data,confirmDelete:false}).error);
 const result=act(gm,'gm-drawn-monster-delete',data);assert.deepEqual(result.removedMonsterIds,['g1']);
 assert.deepEqual(w.profiles.player.guardStorage,[]);assert.deepEqual(w.profiles.player.guardBagOrder,[]);assert.deepEqual(w.profiles.player.guardSkillNotices,[]);
 assert.deepEqual(w.profiles.buyer.guardStorage.map(g=>g.id),['g2']);assert.deepEqual(w.guardOffers.map(g=>g.id),['g2']);
 assert.equal(worldReferencesMedia(w,atlas),true);
 w.plants=[{media:{id:atlas,type:'image/png'}}];
 assert.ok(act(gm,'gm-drawn-monster-delete',{...data,id:'g2',expectedName:'Purchased copy'}).monsterAdminId);
 assert.equal(worldReferencesMedia(w,atlas),true,'non-monster use must protect bytes');
 w.plants=[];assert.equal(worldReferencesMedia(w,atlas),false);
});
test('restore pixels only once from seam duplicates and preserve stored full bone endpoints',()=>{
 const rgba=new Uint8ClampedArray(1024*512*4),at=(tile,x,y)=>4*((y+(tile>>2)*256)*1024+x+(tile%4)*256);
 rgba.set([11,22,33,240],at(0,17,32));rgba.set([7,7,7,200],at(1,17,32));rgba.set([11,22,33,240],at(6,17,32));
 rgba.set([98,8,21,255],at(7,200,240));const restored=restorePaperAtlas(rgba);
 assert.deepEqual([...restored.slice(4*(32*256+17),4*(32*256+17)+4)],[11,22,33,240]);
 assert.deepEqual([...restored.slice(4*(240*256+200),4*(240*256+200)+4)],[98,8,21,255]);
 assert.equal(restored.filter((value,i)=>i%4===3&&value>0).length,2);
 assert.deepEqual(restorePaperBones({...paper,bones})[0],[128,128,64,144]);
 assert.deepEqual(restorePaperBones(paper)[0].slice(0,2),[128,128]);
});

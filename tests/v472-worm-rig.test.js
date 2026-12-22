import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Texture,Vector3} from 'three';
import {createPaperModel} from '../src/paper-model.js';
import {createInitialWorld,ensureProfile,applyAction,worldView} from '../src/shared/temple-rules.js';
import {createWorldPatch,applyWorldPatch} from '../src/shared/world-patch.js';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';

const points=[[188,130],[214,130],[164,130],[140,130],[116,130],[92,130],[68,130],[44,130]];
function data(worm=true){
 const pivots=points.flat().map(v=>v.toString(16).padStart(2,'0')).join('');
 const bounds=points.flatMap(([x,y])=>[x-12,y-12,x+12,y+12]).map(v=>v.toString(16).padStart(2,'0')).join('');
 return {media:crypto.randomUUID(),pivots,bounds,quad:true,...(worm?{worm:true}:{})};
}
function fixture(){
 const now=20000000,w=createInitialWorld(now),gm={key:'gm',name:'GM',role:'fighter',admin:true,position:[75,0,0],color:'#ffffff'};
 const player={...gm,key:'player',admin:false,position:[77,0,0]};
 for(const a of [gm,player])ensureProfile(w,a.key,a.name,a.color,now,a.admin);
 const p=w.profiles.player;p.monsterScrolls=2;p.bossScrolls=1;
 const rig=data(),body={media:{id:rig.media,type:'image/webp'},paper:{...rig,name:'Worm'}};
 const act=(actor,action,fields={})=>applyAction(w,actor,{...fields,action},{now,actors:[gm,player],rng:()=>.45});
 return {now,w,gm,player,p,body,act};
}

test('worm flag is server-validated and its authored bones persist across guardian stow/resummon, world patch and combat storage',()=>{
 const {now,w,player,p,body,act}=fixture();
 for(const paper of [{...body.paper,quad:false},{...body.paper,worm:'true'}]){
  assert.ok(act(player,'redeem-monster-scroll',{...body,paper}).error);assert.equal(p.monsterScrolls,2);
 }
 const before=worldView(w,player.key,now);
 const result=act(player,'redeem-monster-scroll',body);assert.ok(result.monsterId,result.error);
 const m=w.monsters.find(x=>x.id===result.monsterId);
 assert.equal(m.paper.worm,true);assert.equal(m.paper.quad,true);assert.equal(m.paper.pivots,body.paper.pivots);
 const view=worldView(w,player.key,now);
 assert.equal(applyWorldPatch(before,createWorldPatch(before,view)).paperRigs[m.id].worm,true);
 const copy=forkCombatWorld(encodeCombatWorld(w));assert.equal(copy.monsters.find(x=>x.id===m.id).paper.worm,true);
 assert.equal(act(player,'guard-stow',{guardId:m.id}).guardId,m.id);
 assert.equal(p.guardStorage.find(x=>x.id===m.id).paper.worm,true);
 assert.equal(act(player,'guard-equip',{guardId:m.id}).guardId,m.id);
 assert.equal(w.monsters.find(x=>x.id===m.id).paper.worm,true);
 const bossBody={...body,media:{id:crypto.randomUUID(),type:'image/webp'},paper:{...body.paper,name:'Worm boss'}};
 const boss=act(player,'redeem-boss-scroll',bossBody);assert.ok(boss.monsterId,boss.error);
 assert.equal(w.wildMonsterSpawns.find(x=>x.boss).paper.worm,true);
 assert.equal(w.monsters.find(x=>x.id===boss.monsterId).paper.worm,true);
});
test('worm uses one subdivided mesh, a traveling crawl wave and animated head origin; older rigs retain topology',()=>{
 const rig=data(),texture=new Texture();
 texture.contactEdges=points.map(([x,y])=>new Uint8Array([x-12,y+12,x+12,y+12]));
 const root=createPaperModel(rig,9,()=>texture),pivot=root.userData.pivot,mesh=root.userData.paperMesh,head=root.userData.bones.Head;
 const scene=new Scene();scene.add(root);root.position.set(3,0,4);
 const pos=mesh.geometry.attributes.position;assert.equal(pos.count,72);assert.equal(pivot.children.filter(x=>x.isMesh).length,1);
 function center(i){const j=i*9+4;return new Vector3(pos.getX(j),pos.getY(j),pos.getZ(j));}
 let previous=null,varies=false;
 for(let t=0;t<2400;t+=17){
  root.paperPose({moving:true},t);assert.ok([...pos.array].every(Number.isFinite));
  const c=center(1), h=head.position;assert.ok(Math.abs(c.x-h.x)<1e-5);assert.ok(Math.abs(c.y-h.y)<1e-5);
  const dif=center(7).y-c.y;if(previous!==null&&Math.abs(dif-previous)>1e-4)varies=true;previous=dif;
 }
 assert.equal(varies,true);
 const old=createPaperModel({...data(false)},9,()=>new Texture());assert.equal(old.userData.paperMesh.geometry.attributes.position.count,32);
 const human=createPaperModel({...data(false),quad:false},9,()=>new Texture());assert.equal(human.userData.paperMesh.geometry.attributes.position.count,28);
 old.releasePaper();human.releasePaper();root.releasePaper();
});

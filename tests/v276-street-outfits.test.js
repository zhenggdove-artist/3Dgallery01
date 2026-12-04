import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {itemById,SHOP_ITEMS,shopPurchaseVariant} from '../src/shared/catalog.js';
import {attachOutfit,disposeOutfit,animateOutfit,poseWheelchair} from '../src/reletter/outfit-model.js';
import {outfitTextureResources,wearableResourceSnapshot} from '../src/shared-render-resources.js';
import {animateFaultyMutton} from '../src/reletter/street-outfit-motion.js';
const kinds=['gg-betel-sign','claw-machine','portable-toilet'];
function rig(){
 const root=new T.Group(),model=new T.Group();root.add(model);
 const add=(name,p,parent=model)=>{const b=new T.Bone();b.name=name;b.position.set(...p);parent.add(b);return b;};
 const hips=add('Hips',[0,.92,0]),spine=add('Spine2',[0,.32,0],hips),head=add('Head',[0,.27,0],spine);add('HeadTop_End',[0,.22,0],head);
 for(const [side,sign] of [['Left',1],['Right',-1]]){add(side+'Shoulder',[sign*.16,.14,0],spine);const thigh=add(side+'UpLeg',[sign*.13,-.04,0],hips),shin=add(side+'Leg',[0,-.40,0],thigh);const foot=add(side+'Foot',[0,-.40,0],shin);add(side+'ToeBase',[0,-.02,.1],foot);}
 root.updateMatrixWorld(true);return {root,model,hips};
}
function withCanvas(fn){const prior=globalThis.document;globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>new Proxy({},{get:(o,k)=>o[k]??((k==='createRadialGradient'||k==='createLinearGradient')?()=>({addColorStop(){}}):()=>{}),set:(o,k,v)=>(o[k]=v,true)})})};try{return fn();}finally{globalThis.document=prior;}}
function drive(record,root,n,step=.1,t=0){for(let i=1;i<=n;i++){root.position.x+=step;animateOutfit(record,t+i*.1,root,.1);}}

test('V276 street outfits use purchasable catalog entries and dispose every owned instance and texture lease',()=>withCanvas(()=>{
 const before=outfitTextureResources.snapshot(),active=wearableResourceSnapshot().outfit.active;
 for(const kind of kinds){
  const item=itemById('outfit-'+kind+'-disguise');assert.ok(item&&SHOP_ITEMS.includes(item));assert.ok(shopPurchaseVariant(item.id).price>0);
  for(let j=0;j<3;j++){
   const {root,model}=rig(),r=attachOutfit(T,model,item);assert.ok(r?.extraStreetMotion);
   const prop=r.extraStreetMotion.g,instances=[];prop.traverse(o=>{if(o.geometry)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));if(o.isInstancedMesh)instances.push(o);});
   assert.ok(instances.length>0);let released=0;for(const o of instances)o.addEventListener('dispose',()=>released++);
   animateOutfit(r,0,root,.1);drive(r,root,24,.1);
   assert.equal(disposeOutfit(r),true);assert.equal(disposeOutfit(r),false);assert.equal(prop.parent,null);assert.equal(released,instances.length);
  }
 }
 assert.deepEqual(outfitTextureResources.snapshot(),before);assert.equal(wearableResourceSnapshot().outfit.active,active);
}));
test('GG betel sign flashes at rest with seven instanced LED colours and no actual dynamic lights',()=>withCanvas(()=>{
 const {root,model}=rig(),r=attachOutfit(T,model,itemById('outfit-gg-betel-sign-disguise')),sign=r.betelSign;
 assert.equal(sign.lamps.length,7);animateOutfit(r,0,root,.1);const a=sign.lamps.map(x=>x.emissiveIntensity),panel=sign.panel.emissiveIntensity;
 animateOutfit(r,.34,root,.1);assert.notDeepEqual(sign.lamps.map(x=>x.emissiveIntensity),a);assert.notEqual(sign.panel.emissiveIntensity,panel);
 r.extraStreetMotion.g.traverse(o=>assert.ok(!o.isLight));disposeOutfit(r);
}));
test('claw encloses actual head, opens and closes while idle, and swings plush piles while moving',()=>withCanvas(()=>{
 const {root,model}=rig(),r=attachOutfit(T,model,itemById('outfit-claw-machine-disguise')),c=r.clawMachine;
 animateOutfit(r,0,root,.1);animateOutfit(r,.1,root,.1);const a=c.jaws[0].rotation.z;
 animateOutfit(r,.4,root,.1);assert.notEqual(c.jaws[0].rotation.z,a);
 drive(r,root,8,.1,.4);assert.ok(Math.abs(c.crane.rotation.x)+Math.abs(c.crane.rotation.z)>.05);
 assert.ok(c.piles.some(p=>Math.abs(p.rotation.x)+Math.abs(p.rotation.z)>.03));assert.equal(c.jaws.length,3);disposeOutfit(r);
}));
test('portable toilet reuses falling films and rivulets, spreads at the floor, flows down on jumps and clears on teleport',()=>withCanvas(()=>{
 const {root,model}=rig(),r=attachOutfit(T,model,itemById('outfit-portable-toilet-disguise')),d=r.extraStreetMotion;
 animateOutfit(r,0,root,.1);for(let i=1;i<=8;i++)animateOutfit(r,i*.1,root,.1);
 const streams=r.portableToilet.streams;assert.equal(d.batches.length,0);assert.equal(streams.length,2);
 const initial=streams.map(({jet})=>({jet,geometry:jet.mesh.geometry,array:jet.mesh.geometry.attributes.position.array,before:jet.mesh.geometry.attributes.position.array.slice()}));
 for(const {jet} of streams){
  assert.equal(jet.streams,2);assert.equal(jet.n*jet.sides*jet.streams,320);assert.equal(jet.drops.count,8);assert.ok(jet.mesh.visible);
  assert.ok(jet.mesh.geometry.attributes.position.array.every(Number.isFinite));assert.ok(jet.mesh.geometry.attributes.normal.array.every(Number.isFinite));assert.ok(jet.mesh.geometry.index.count>0);
  assert.ok(jet.mesh.material.transparent&&jet.mesh.material.opacity<.65&&jet.mesh.material.roughness<.1);
  const a=jet.mesh.geometry.attributes.position,floor=1.98-jet.profile.length;
  let lowest=Infinity;for(let i=0;i<jet.n*jet.sides;i++)lowest=Math.min(lowest,a.getY(i));
  assert.ok(lowest>=floor-.001&&lowest<floor+.035,'primary film reaches floor and does not penetrate it');
 }
 animateOutfit(r,.89,root,.09);
 for(const {jet,geometry,array,before} of initial){assert.equal(jet.mesh.geometry,geometry);assert.equal(jet.mesh.geometry.attributes.position.array,array);assert.notDeepEqual(array,before,'flow moves at rest without new geometry');}
 const length=streams[0].jet.profile.length;
 drive(r,root,7,.1,.9);assert.ok(Math.abs(r.portableToilet.door.rotation.y)>.01);assert.ok(streams.every(({jet})=>jet.profile.driftX<-.01));
 root.userData.current='jump';root.position.y+=.8;animateOutfit(r,1.7,root,.1);
 for(const {jet} of streams){assert.ok(jet.profile.length>length);const a=jet.mesh.geometry.attributes.position;assert.ok(a.getY(a.count-1)<a.getY(0)-.25);assert.ok(a.array.every(Number.isFinite));}
 root.position.x+=20;animateOutfit(r,1.8,root,.1);assert.ok(streams.every(({jet})=>!jet.mesh.visible&&jet.drops.count===0&&jet.profile.driftX===0));disposeOutfit(r);
}));
test('Taiwan sign and toilet paint are static shared textures with exact menu and GG stickers',()=>withCanvas(()=>{
 const canvasText=[];const doc=globalThis.document,create=doc.createElement;doc.createElement=()=>{const canvas=create();const context=canvas.getContext();context.fillText=(s)=>canvasText.push(s);canvas.getContext=()=>context;return canvas;};
 const a=rig(),b=rig(),c=rig();const sign=attachOutfit(T,a.model,itemById('outfit-gg-betel-sign-disguise')),another=attachOutfit(T,b.model,itemById('outfit-gg-betel-sign-disguise'));
 assert.equal(sign.betelSign.panel.map,another.betelSign.panel.map);
 for(const ch of '菁仔多粒普通大口特幼')assert.ok(canvasText.includes(ch),ch);
 const before=canvasText.length,toilet=attachOutfit(T,c.model,itemById('outfit-portable-toilet-disguise'));
 assert.ok(canvasText.slice(before).filter(s=>s==='GG').length>=30);assert.ok(!canvasText.slice(before).includes('NO WC'));
 const count=canvasText.length;animateOutfit(sign,0,a.root,.1);animateOutfit(toilet,0,c.root,.1);drive(toilet,c.root,8,.1);assert.equal(canvasText.length,count);
 disposeOutfit(sign);disposeOutfit(another);disposeOutfit(toilet);
}));

import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {gmHouseBlocked,GM_HOUSE_DEFAULT} from '../src/shared/arena.js';
globalThis.matchMedia??=()=>({matches:false});
const {localBuildBlocked,artworkDepthVisible}=await import('../src/arena-view.js');
const {VitalModels}=await import('../src/vital-models.js');
const dims={cube:[2,2,2],bar:[6,2,2],cylinder:[2,2,2],wall:[5,2.5,.45],column:[1.4,4,1.4],platform:[4,.7,4],house:[5,3.8,4],tree:[1.2,4,1.2]};
const legacy=(structures,x,z,y)=>gmHouseBlocked(structures,x,z,y,.35)||structures.some(s=>{if(s.gmHouse)return false;const d=dims[s.kind]||[2,2,2];return y<d[1]&&Math.abs(x-s.position[0])<d[0]/2+.35&&Math.abs(z-s.position[2])<d[2]/2+.35;});
test('local build broad phase preserves strict V171 collision including rotated houses and boundary positions',()=>{
 const types=Object.keys(dims),rows=Array.from({length:720},(_,i)=>({kind:types[i%types.length],position:[i%30*9-135,0,Math.floor(i/30)*9-108]}));
 rows.push({kind:'house',gmHouse:true,house:{...GM_HOUSE_DEFAULT,width:24,depth:24},rotation:Math.PI/4,position:[200,0,0],hp:240});
 for(let i=0;i<rows.length;i++){const s=rows[i];for(const dx of [-3.351,-3.35,-3.349,-.35,0,.35,3.349,3.35,3.351])for(const y of [0,2,4,9]){const x=s.position[0]+dx,z=s.position[2]+.2;assert.equal(localBuildBlocked(rows,x,z,y),legacy(rows,x,z,y));}}
 const changed=rows.slice();changed[0]={...changed[0],position:[500,0,500]};assert.equal(localBuildBlocked(changed,500,500,0),true);assert.equal(localBuildBlocked(rows,500,500,0),false);
});
test('depth visibility checks only needed transforms and matches full ancestor/frustum predicate',()=>{
 const scene=new T.Scene(),root=new T.Group(),p={front:new T.Mesh(new T.BoxGeometry(2,2,1)),back:new T.Mesh(new T.BoxGeometry(2,2,1)),side:new T.Mesh(new T.BoxGeometry(2,2,1))};scene.add(root);root.add(p.front,p.back,p.side);p.back.position.z=-.6;p.side.position.z=.6;
 const c=new T.PerspectiveCamera(55,1.2,.1,80);c.position.set(0,3,10);c.lookAt(0,1,0);c.updateMatrixWorld(true);const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse));
 for(let i=0;i<80;i++){root.position.set(i-40,1,-i*.3);root.rotation.y=i*.15;p.front.visible=i%2===0;p.back.visible=i%3===0;p.side.visible=true;root.updateWorldMatrix(true,true);const expected=[p.front,p.back,p.side].some(o=>o.visible&&frustum.intersectsObject(o));assert.equal(artworkDepthVisible(root,p,frustum),expected);}
 root.position.set(0,1,0);root.rotation.y=0;p.front.visible=true;p.back.visible=false;let backUpdates=0;const original=p.back.updateWorldMatrix.bind(p.back);p.back.updateWorldMatrix=(...args)=>{backUpdates++;return original(...args);};assert.equal(artworkDepthVisible(root,p,frustum),true);assert.equal(backUpdates,0);
});
test('HUD render failure does not escape into gameplay; original cadence and pose still advance',()=>{
 const before=globalThis.document;globalThis.document={getElementById:()=>({hidden:false}),body:{classList:{contains:()=>false}}};
 const hud=Object.create(VitalModels.prototype);let draws=0;Object.assign(hud,{next:0,last:0,level:1,fill:{value:1},heart:{rotation:{}},coin:{rotation:{}},contextLost:false,renderFaults:0,renderer:{render(){draws++;if(draws===1)throw Error('HUD driver fault');}}});
 try{assert.doesNotThrow(()=>hud.update(1,75,100));assert.equal(hud.renderFaults,1);assert.equal(hud.heart.rotation.y,.8);hud.update(1.01,75,100);assert.equal(draws,1);hud.update(1.04,75,100);assert.equal(draws,2);hud.contextLost=true;hud.update(1.08,75,100);assert.equal(draws,2);assert.equal(hud.coin.rotation.y,2.16);hud.contextLost=false;hud.update(1.12,75,100);assert.equal(draws,3);}finally{if(before===undefined)delete globalThis.document;else globalThis.document=before;}
});

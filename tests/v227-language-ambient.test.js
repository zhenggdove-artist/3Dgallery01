import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {OuterCity} from '../src/outer-city.js';
import {translateUi,loadUiLanguage,uiLanguage,setUiLanguage} from '../src/ui-language.js';
import {ITEMS} from '../src/shared/catalog.js';
test('V483 Traditional Chinese default, explicit local persistence, Chinese built-in equipment and collector dialogue',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 assert.equal(loadUiLanguage(storage),'zh-Hant');
 assert.equal(setUiLanguage('zh-Hant',storage),'zh-Hant');assert.equal(loadUiLanguage(storage),'zh-Hant');
 assert.equal(uiLanguage(),'zh-Hant');
 assert.equal(translateUi('Collector'),'收藏家');
 assert.equal(translateUi('COLLECTOR · APPRAISAL'),'收藏家 · 鑑賞');
 assert.equal(translateUi('White Cat SMG'),'白貓衝鋒槍');
 assert.equal(translateUi('GG Betel Nut Sign'),'GG檳榔');
 assert.equal(translateUi('Claw Machine'),'夾娃娃機');
 assert.equal(translateUi('Portable Toilet'),'流動廁所');
 assert.equal(translateUi('Blue Radiant Tide','zh-Hant',true),'藍色 輝耀 潮汐');
 assert.equal(translateUi('A · TAKE ARTWORK'),'A · 拿起作品');
 assert.equal(translateUi('Empty-handed? How embarrassingly predictable.'),'空手而來？真是令人難堪地毫無意外。');
 const untranslated=ITEMS.filter(i=>!/[\u3400-\u9fff]/.test(i.name)&&translateUi(i.name,'zh-Hant',true)===i.name).map(i=>i.name);
 assert.deepEqual(untranslated,[]);
 assert.equal(setUiLanguage('en',storage),'en');assert.equal(loadUiLanguage(storage),'en');
 assert.equal(translateUi('White Cat SMG'),'White Cat SMG');
 assert.equal(loadUiLanguage({getItem(){throw Error('denied');}}),'zh-Hant');
 assert.equal(loadUiLanguage({getItem(){return 'invalid locale';}}),'zh-Hant');
});
test('V227 ambient instance culling preserves exact matrices and submits fewer off-camera objects',()=>{
 const rows=Array.from({length:72},(_,i)=>({x:Math.cos(i*Math.PI/36)*55,z:Math.sin(i*Math.PI/36)*55,phase:i*.37}));
 const make=()=>new T.InstancedMesh(new T.BoxGeometry(.2,.2,.2),new T.MeshBasicMaterial(),rows.length);
 const city=Object.create(OuterCity.prototype);Object.assign(city,{bagRecords:rows,litterRecords:rows,ratRecords:rows,bags:make(),litter:make(),rats:make(),tails:make()});
 const camera=new T.PerspectiveCamera(55,1.5,.1,180),matrix=new T.Matrix4(),frustum=new T.Frustum(),sphere=new T.Sphere(),actual=new T.Matrix4();
 const sets=[[city.bags,.65],[city.litter,1.3],[city.rats,2.2],[city.tails,2.2]];
 let fullCount=0,visibleCount=0;
 for(let i=0;i<36;i++){
  const time=5+i/60;camera.position.set(0,3,0);camera.lookAt(Math.sin(i*Math.PI/18)*100,0,Math.cos(i*Math.PI/18)*100);camera.updateMatrixWorld(true);frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  city.updateAmbientInstances(time,null);const reference=sets.map(([mesh])=>mesh.instanceMatrix.array.slice());
  city.updateAmbientInstances(time,frustum);
  for(let j=0;j<sets.length;j++){const [mesh,r]=sets[j],expected=[];for(let k=0;k<rows.length;k++){sphere.center.set(rows[k].x,0,rows[k].z);sphere.radius=r;if(frustum.intersectsSphere(sphere))expected.push(k);}
   assert.equal(mesh.count,expected.length);fullCount+=rows.length;visibleCount+=mesh.count;
   expected.forEach((k,index)=>{mesh.getMatrixAt(index,actual);assert.deepEqual(actual.elements,Array.from(reference[j].slice(k*16,k*16+16)));});
  }
 }
 assert.ok(visibleCount<fullCount*.4,'representative full rotation should discard most distant off-camera instances');
});

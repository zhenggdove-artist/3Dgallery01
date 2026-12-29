import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stuffBatch,syncHomeTiers,queueHouseBirths,animateHouseBirths,disposeStuffUtility,poseHome} from '../src/stuff-house.js';
import {updateStructureInstanceBases,animateStructureInstanceHits} from '../src/structure-instance-visuals.js';
import {outfitTextureResources} from '../src/shared-render-resources.js';
const hash=s=>[...s].reduce((x,c)=>Math.imul(x^c.charCodeAt(0),16777619)>>>0,2166136261);
const homes=(n,r=0)=>Array.from({length:n+r},(_,i)=>({id:'h'+i,kind:'house',stuff:true,seed:i+1,hp:i<n?220:0,maxHp:220,position:[(i%10)*8,0,Math.floor(i/10)*8],rotation:(i%4)*Math.PI/2,...(i>=n?{ruin:true,form:i%3}:{})}));
const extra={id:'added',kind:'house',stuff:true,seed:531,position:[23,5,12],rotation:.7,hp:220,maxHp:220};
const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
function equal(a,b,label){assert.deepEqual(bytes(a),bytes(b),label);}
function geo(a,b,label){assert.ok(a&&b||!a&&!b,label);if(!a)return;assert.deepEqual(Object.keys(a.attributes),Object.keys(b.attributes),label);for(const k of Object.keys(a.attributes))equal(a.attributes[k].array,b.attributes[k].array,label+' '+k);if(a.index)equal(a.index.array,b.index.array,label+' index');assert.deepEqual(a.boundingSphere?.center.toArray(),b.boundingSphere?.center.toArray());assert.equal(a.boundingSphere?.radius,b.boundingSphere?.radius);}
function compare(a,b,label){assert.equal(a.count,b.count,label);assert.equal(a.children.length,b.children.length,label);equal(a.instanceMatrix.array,b.instanceMatrix.array,label+' matrices');equal(a.instanceColor.array,b.instanceColor.array,label+' colors');geo(a.geometry,b.geometry,label+' facade');geo(a.userData.houseFoliage?.geometry,b.userData.houseFoliage?.geometry,label+' foliage');geo(a.userData.utilityWires?.geometry,b.userData.utilityWires?.geometry,label+' wires');assert.deepEqual(a.boundingSphere?.center.toArray(),b.boundingSphere?.center.toArray());assert.equal(a.boundingSphere?.radius,b.boundingSphere?.radius);assert.deepEqual(a.userData.neighbors.map(e=>[e.key,e.cables]),b.userData.neighbors.map(e=>[e.key,e.cables]),label+' edges');}
function build(list,previous=null,reuse=true,joined=false){const m=stuffBatch(list,hash,null,null,null,reuse?previous:null);queueHouseBirths(m,previous,1000,joined);updateStructureInstanceBases(m,hash);syncHomeTiers(m,null);return m;}
function dispose(m){if(m){disposeStuffUtility(m);m.dispose();m.geometry.dispose();m.material.dispose();}}
test('previous house spans are exact through additions, removals, collapse, birth, offset and seed changes',()=>{
 let prior=null;
 try{
  for(const [label,list] of [['initial',homes(14,4)],['addition',[extra,...homes(14,4)]],['collapse',homes(14,4).map(s=>s.id==='h3'?{...s,hp:0,ruin:true,form:2}:s)],['reorder',homes(14,4).reverse()],['relocated',homes(14,4).map(s=>s.id==='h4'?{...s,position:[30,3.7,11],rotation:.43}:s)],['reseed',homes(14,4).map(s=>s.id==='h3'?{...s,seed:827}:s)],['restore',homes(14,4)]]){
   const fresh=build(list,prior,false,!!prior),reused=build(list,prior,true,!!prior);
   try{
    compare(fresh,reused,label);
    for(const time of [1000,1300,1900]){animateHouseBirths(fresh,new Map(),time);animateHouseBirths(reused,new Map(),time);compare(fresh,reused,label+' birth '+time);}
    // The reused geometry must not borrow an animated position, collapsed
    // wire span, flash colour or shifted foliage buffer on the next rebuild.
    if(label==='initial'){
     const lot=reused.userData.homes.get('h4');reused.userData.records=reused.userData.records.map(s=>s.id===lot.id?{...s,position:[s.position[0],1.1234567,s.position[2]],hp:190}:s);
     updateStructureInstanceBases(reused,hash);syncHomeTiers(reused,null);
     poseHome(lot,8);animateStructureInstanceHits(reused,new Map([[lot.id,{start:1700}]]),1800);
    }
    const version=reused.instanceMatrix.version;animateHouseBirths(reused,new Map(),2000);assert.equal(reused.instanceMatrix.version,version);
   }finally{dispose(fresh);dispose(prior);prior=reused;}
  }
 }finally{dispose(prior);}
});
test('repeated 60 live / 240 ruin replacements retain exactly one shared atlas lease and independent draw buffers',()=>{
 const baseline=outfitTextureResources.snapshot();let prior=null,disposals=0;
 try{
  for(let i=0;i<24;i++){
   const list=homes(60,240);if(i%2)list.unshift(extra);
   const m=build(list,prior,true,false),f=m.userData.houseFoliage,w=m.userData.utilityWires;
   assert.equal(m.children.length,2);
   assert.equal(outfitTextureResources.snapshot().references,baseline.references+(prior?2:1));
   assert.ok(f.material.map.image.data?.length);
   if(prior){
    assert.equal(f.material.map,prior.userData.houseFoliage.material.map);
    assert.notEqual(m.instanceMatrix.array,prior.instanceMatrix.array);
    assert.notEqual(f.geometry.attributes.position.array,prior.userData.houseFoliage.geometry.attributes.position.array);
    assert.notEqual(w.geometry.attributes.position.array,prior.userData.utilityWires.geometry.attributes.position.array);
    prior.userData.utilityWires.geometry.addEventListener('dispose',()=>disposals++);
    dispose(prior);assert.ok(f.material.map.image.data?.length);
   }
   assert.equal(outfitTextureResources.snapshot().references,baseline.references+1);
   assert.equal(outfitTextureResources.snapshot().estimatedPixelBytes,baseline.estimatedPixelBytes+512*256*4);
   prior=m;
  }
  assert.equal(disposals,23);
 }finally{dispose(prior);}
 assert.deepEqual(outfitTextureResources.snapshot(),baseline);
});
test('only the existing structure-change path supplies its previous batch',()=>{
 const arena=readFileSync(new URL('../src/arena-view.js',import.meta.url),'utf8');
 assert.match(arena,/this\.stuffMesh=stuffBatch\(list,hashText,null,this\.outerCity\?\.signs,this\.outerCity\?\.wires\?\.material,previous\)/);
 assert.match(arena,/if\(sameGeometry&&health===this\.structureHealthSignature\)return/);
});

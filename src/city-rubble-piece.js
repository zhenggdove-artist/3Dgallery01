/* Shared deterministic rubble construction; THREE is injected so browser workers need no import map. */
export function cityRubbleFactory(THREE){
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const random=seed=>{let s=seed>>>0;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);};
const surface=(color,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness:.92,metalness});
// Rubble uses the original house colour but receives native shader weathering.
// The cracks are evaluated in each fragment's object-space surface, so they
// cannot float away when a wall fragment spins, drops or bounces.
function scarredSurface(color,seed=0){
 const material=surface(color);
 material.userData.cityScarSeed=seed%997;
 material.onBeforeCompile=shader=>{
  shader.uniforms.uPieceScarSeed={value:seed%997};
  shader.vertexShader='varying vec3 vPieceSurface;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nvPieceSurface=position;');
  shader.fragmentShader='varying vec3 vPieceSurface;\nuniform float uPieceScarSeed;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  vec2 p=vPieceSurface.xy+vec2(uPieceScarSeed*.013,uPieceScarSeed*.037);
  float warp=sin(p.y*2.1+sin(p.x*3.7)*.9);
  float crackA=1.-smoothstep(.017,.105,abs(sin(p.x*3.35+warp*1.6)));
  float crackB=1.-smoothstep(.016,.09,abs(sin(p.y*4.6+sin(p.x*2.8)*1.3)));
  float hairline=1.-smoothstep(.018,.065,abs(sin(p.x*14.3+p.y*6.2+warp)));
  float grit=fract(sin(dot(floor(p*11.),vec2(127.1,311.7)))*43758.5453);
  float flake=smoothstep(.67,.83,grit);
  float weather=clamp(max(crackA*crackB,hairline*.23)+flake*.27,0.,.78);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.041,.033),weather);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.28,.24),flake*.12);
`);
 };
 material.customProgramCacheKey=()=> 'city-rubble-surface-cracks-v1';
 return material;
}

function packStaticRubblePiece(root,material){
 if(!material)return null;
 root.updateMatrixWorld(true);
 const inv=root.matrixWorld.clone().invert(),matrix=new THREE.Matrix4(),normalMatrix=new THREE.Matrix3(),p=new THREE.Vector3(),n=new THREE.Vector3(),meshes=[];
 let vertices=0,indices=0,oldBytes=0,compatible=true;
 root.traverse(o=>{
  if(!o.isMesh)return;
  const g=o.geometry,m=o.material,a=g?.attributes;
  if(!g||!a?.position||!a.normal||!m?.isMeshStandardMaterial||m.map||m.transparent||m.opacity!==1||m.roughness!==.92||m.side!==THREE.FrontSide||o.isSkinnedMesh||o.isInstancedMesh||o.castShadow||o.receiveShadow||!o.visible||o.children.length||g.morphAttributes.position?.length||g.drawRange.start!==0||g.drawRange.count!==Infinity){compatible=false;return;}
  // Factory materials use only the default Standard shader or the exact
  // object-space scar shader already supported by packedRubbleMaterial.
  if(m.userData.cityScarSeed!==undefined&&m.customProgramCacheKey()!=='city-rubble-surface-cracks-v1'){compatible=false;return;}
  meshes.push(o);vertices+=a.position.count;indices+=g.index?.count||a.position.count;
  oldBytes+=(g.index?.array.byteLength||0)+Object.values(a).reduce((sum,x)=>sum+x.array.byteLength,0);
 });
 if(!compatible||meshes.length<2||!vertices||!indices)return null;
 // Extruded plates repeat the same corners in every cap triangle.
 // Deduplicate within a single source mesh only: transform, color and scar
 // uniforms are then identical. Never weld seams with different normals.
 // One bounded scratch table per piece, no string keys or persistent cache.
 const remap=new Uint32Array(vertices),slots=new Uint16Array(128);
 let offset=0,unique=0;
 for(const o of meshes){
  const {position,normal}=o.geometry.attributes,count=position.count;
  if(count>96||position.itemSize!==3||normal.itemSize!==3||position.isInterleavedBufferAttribute||normal.isInterleavedBufferAttribute||
     !(position.array instanceof Float32Array)||!(normal.array instanceof Float32Array)){
   for(let i=0;i<count;i++)remap[offset++]=unique++;
   continue;
  }
  const xyz=new Uint32Array(position.array.buffer,position.array.byteOffset,count*3);
  const dir=new Uint32Array(normal.array.buffer,normal.array.byteOffset,count*3);
  slots.fill(0);
  for(let i=0;i<count;i++){
   const k=i*3;
   let h=Math.imul(xyz[k]^xyz[k+1]^xyz[k+2]^dir[k]^dir[k+1]^dir[k+2],0x9e3779b1)>>>25;
   while(slots[h]){
    const j=(slots[h]-1)*3;
    if(xyz[k]===xyz[j]&&xyz[k+1]===xyz[j+1]&&xyz[k+2]===xyz[j+2]&&
       dir[k]===dir[j]&&dir[k+1]===dir[j+1]&&dir[k+2]===dir[j+2])break;
    h=(h+1)&127;
   }
   if(slots[h])remap[offset+i]=remap[offset+slots[h]-1];
   else{slots[h]=i+1;remap[offset+i]=unique++;}
  }
  offset+=count;
 }
 const positions=new Float32Array(unique*3),normals=new Float32Array(unique*3),colors=new Float32Array(unique*3),local=new Float32Array(unique*3),surface=new Float32Array(unique*2),index=unique<=65535?new Uint16Array(indices):new Uint32Array(indices);
 let base=0,at=0,written=0;
 for(const o of meshes){
  const g=o.geometry,m=o.material,a=g.attributes;
  matrix.multiplyMatrices(inv,o.matrixWorld);normalMatrix.getNormalMatrix(matrix);
  for(let i=0;i<a.position.count;i++){
   const v=remap[base+i];if(v<written)continue;
   written++;
   const k=v*3;
   p.fromBufferAttribute(a.position,i).toArray(local,k);p.applyMatrix4(matrix).toArray(positions,k);
   n.fromBufferAttribute(a.normal,i).applyNormalMatrix(normalMatrix).toArray(normals,k);
   colors[k]=m.color.r;colors[k+1]=m.color.g;colors[k+2]=m.color.b;
   surface[v*2]=m.userData.cityScarSeed??-1;surface[v*2+1]=m.metalness||0;
  }
  for(let i=0,count=g.index?.count||a.position.count;i<count;i++)index[at++]=remap[base+(g.index?g.index.getX(i):i)];
  base+=a.position.count;
 }
 const g=new THREE.BufferGeometry();
 for(const [name,array,size] of [['position',positions,3],['normal',normals,3],['color',colors,3],['rubbleLocal',local,3],['rubbleSurface',surface,2]])g.setAttribute(name,new THREE.BufferAttribute(array,size));
 g.setIndex(new THREE.BufferAttribute(index,1));g.computeBoundingSphere();g.computeBoundingBox();
 const mesh=new THREE.Mesh(g,material);mesh.name='Indexed static rubble piece';
 // No source geometry survives packing; deduplicate disposal defensively.
 const geometries=new Set(meshes.map(o=>o.geometry)),materials=new Set(meshes.map(o=>o.material));
 root.clear();root.add(mesh);
 for(const geo of geometries)geo.dispose();
 for(const mat of materials)if(mat!==material)mat.dispose();
 const bytes=positions.byteLength+normals.byteLength+colors.byteLength+local.byteLength+surface.byteLength+index.byteLength;
 return {mesh,sourceMeshes:meshes.length,triangles:indices/3,oldBytes,bytes};
}
const FRAME='#454b4b',GLASS='#71858b',STEEL='#5d615d';
function box(group,x,y,z,w,h,d,color,metal=0){
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),surface(color,metal));
 mesh.position.set(x,y,z);group.add(mesh);return mesh;
}
function tube(group,points,radius=.06,color=STEEL){
 const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
 const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(4,points.length*4),radius,5,false),surface(color,.35));
 group.add(mesh);return mesh;
}
function brokenPlate(group,w,h,depth,color,seed=1){
 const r=random(seed),shape=new THREE.Shape();
 shape.moveTo(-w*.5,-h*.44);
 shape.lineTo(-w*.35,h*(.24+r()*.22));
 shape.lineTo(-w*.05,h*.49);
 shape.lineTo(w*(.12+r()*.31),h*.26);
 shape.lineTo(w*.5,h*.14);
 shape.lineTo(w*(.32+r()*.13),-h*.32);
 shape.lineTo(w*.1,-h*.47);
 shape.closePath();
 const geometry=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:1,steps:1});
 const mesh=new THREE.Mesh(geometry,scarredSurface(color,seed));group.add(mesh);return mesh;
}
function windowAssembly(group,w,h,seed,frameColor=FRAME){
 const thickness=.09;
 box(group,0,h*.5,0,w,thickness,.11,frameColor,.15);
 box(group,0,-h*.5,0,w,thickness,.11,frameColor,.15);
 box(group,-w*.5,0,0,thickness,h,.12,frameColor,.15);
 box(group,w*.5,0,0,thickness,h,.12,frameColor,.15);
 box(group,0,0,.03,.06,h,.09,frameColor,.16);
 box(group,0,0,-.045,w*.96,h*.93,.036,GLASS,.08);
 // Broken glazing is actual cut glass, attached to the window's frame.
 const r=random(seed);
 for(let i=0;i<4;i++){
  const shard=brokenPlate(group,w*(.16+r()*.16),h*(.19+r()*.17),.015,
   i%2?'#9bb2b4':'#526b74',seed+i*103);
  shard.position.set((i%2?1:-1)*w*.2,(i<2?1:-1)*h*.2,.1);
  shard.rotation.z=(r()-.5)*.5;
 }
}
// Detachable assemblies carry recognizable weathered architectural surfaces.
function rubbleWindow(lot,part,seed=1,group=new THREE.Group()){
 group.name='Detached actual facade fixture: '+part;
 const floor=lot.height/lot.floors,front=lot.depth/2,bits=String(part).split('-');
  const level=clamp(Number(bits[1])||0,0,lot.floors-1),k=clamp(Number(bits[2])||0,0,2);
  const x=(k-1)*lot.width/4,y=level*floor+floor*.49;
  group.position.set(x,y,front+.13);
  windowAssembly(group,lot.width/5,Math.min(1.3,floor*.53),seed,lot.trim);
  box(group,0,-Math.min(.42,floor*.13),.23,lot.width/5+.16,.08,.13,lot.trim);
 return group;
}
function buildBrokenStructure(lot,index,w,h,d,color){
 const group=new THREE.Group(),r=random(lot.index*4109+index*37);
 const plate=brokenPlate(group,w*(.55+r()*.3),h*(.72+r()*.2),
   Math.max(.13,d*.54),color,lot.index*999+index*31);
 plate.position.z=-d*.37;
 // A ripped brick / timber / concrete cross section with actual jagged silhouette.
 for(let i=0;i<4;i++){
  const piece=brokenPlate(group,w*(.1+r()*.15),h*(.08+r()*.18),.12,
    i%2?lot.detail:lot.trim,lot.index*107+i*101+index*47);
  piece.position.set((r()-.5)*w*.7,(r()-.5)*h*.55,d*.12);
  piece.rotation.z=(r()-.5)*1.6;
 }
 // Exposed metal reinforcement, window framing and torn corrugated sheet.
 tube(group,[[-w*.35,-h*.3,.03],[-w*.16,h*.24,.06],[-w*.07,h*.44,.14]],.025,'#564f43');
 tube(group,[[w*.13,-h*.45,.02],[w*.09,h*.22,.07],[w*.27,h*.35,.1]],.022,'#615a4e');
 if(index%2===0){
  const framed=rubbleWindow(lot,'windows-'+Math.min(lot.floors-1,index%lot.floors)+'-1',index+lot.index);
  // Keep the glazing, mullions and sill as ONE assembly attached to a
  // fractured wall. Reparenting each child previously scattered the frame.
  framed.position.set(w*.1,-h*.08,d*.24);
  framed.scale.setScalar(Math.min(.7,Math.max(.18,w/lot.width)));
  group.add(framed);
 }
 if(index%3===0){
  const sheet=box(group,(r()-.5)*w*.3,h*.3,.18,w*.38,.045,d*.28,'#77685e',.4);
  sheet.rotation.z=.23+r()*.16;
 }
 return group;
}

return {clamp,random,surface,scarredSurface,FRAME,GLASS,STEEL,box,tube,brokenPlate,windowAssembly,rubbleWindow,buildBrokenStructure,packStaticRubblePiece};
}

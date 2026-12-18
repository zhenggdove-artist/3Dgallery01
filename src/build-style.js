import {facadeLight} from './facade-light.js';
import * as THREE from 'three';
import {SharedRenderResources,disposeOutfitTexture,registerRenderOwner,releaseWearable} from './shared-render-resources.js';
import {houseSignSpecs,gmRooftopVisual,highRiseCompanySign,CITY_SHOP_STYLES} from './shared/city-layout.js';
import {drawStreetSign,installRooftopSignLighting,rooftopBillboardParts,rooftopBillboardFaces} from './sign-art.js';
export const originalBuildSizes={cube:[2,2,2],bar:[6,2,2],cylinder:[2,2,2],wall:[5,2.5,.45],column:[1.4,4,1.4],platform:[4,.7,4]};
const textures=new Map();
// The cache retains only surfaces still used by buildings or their collapse shells.
// Retirement is governed by the existing global maintenance budget, not a new timer.
export function retireUnusedBuildTextures(roots,manager){
 if(!textures.size)return 0;const live=new Set();
 for(const root of roots)root?.traverse(o=>{for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[])if(m.map)live.add(m.map);});
 let n=0;for(const [key,t] of textures){if(live.has(t))continue;if(!manager.retire('buildTexture',()=>{textures.delete(key);releaseWearable(t,()=>t.dispose());}))break;n++;}return n;
}
export function buildTextureCount(){return textures.size;}
export function buildMaterial(surface){const material=new THREE.MeshStandardMaterial({color:'#c6a5dc',roughness:.72,metalness:.03});if(surface){if(!textures.has(surface)){const t=new THREE.TextureLoader().load(window.TEMPLE_CONFIG.backendUrl+'/api/media/'+surface);t.colorSpace=THREE.SRGBColorSpace;registerRenderOwner(t,'buildTexture');textures.set(surface,t);}material.map=textures.get(surface);material.color.set('#ffffff');}return material;}
export function buildGeometry(kind){return kind==='cylinder'?new THREE.CylinderGeometry(.5,.5,1,24):new THREE.BoxGeometry(1,1,1);}

let wallTile;
export function houseTileTexture(){
 if(wallTile)return wallTile;
 // Deterministic shared RGBA texture; no DOM, canvas or platform-specific
 // drawing API is needed, so CI and browsers use exactly the same texture.
 const w=512,h=256,data=new Uint8Array(w*h*4);
 // R/A retain legacy city/GM luminance exactly. B is periodic ceramic;
 // G contains shared facade inserts and weathered surface swatches.
 // All channels share the existing allocation, sampler and mip chain.
 const light=facadeLight();
 const shades=[249,244,253,246,251,248];
 const hash=(x,y)=>{let n=Math.imul(x+70219,374761393)^Math.imul(y+931,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
 // All lattice dimensions are powers of two and inputs nonnegative.
 // Remove per-pixel closure creation and redundant wrapping, with exactly
 // the original interpolation order and values. No temporary arrays.
 const noise=(x,y,sx,sy)=>{const a=Math.floor(x/sx),b=Math.floor(y/sy),u=x/sx-a,v=y/sy-b;const k=u*u*(3-2*u),l=v*v*(3-2*v),nextX=(a+1)&(w/sx-1),nextY=(b+1)&(h/sy-1);return (hash(a,b)*(1-k)+hash(nextX,b)*k)*(1-l)+(hash(a,nextY)*(1-k)+hash(nextX,nextY)*k)*l;};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const row=Math.floor(y/64),localX=(x+(row%2)*128)%256,localY=y%64,col=Math.floor((x+(row%2)*128)/256)%2,base=shades[(row*3+col)%shades.length];
  const seam=localX<1||localX>=255||localY<1||localY>=63;
  const grainHash=hash(x,y),coarse=noise(x,y,64,32);
  const grain=(grainHash-.5)*17+(noise(x,y,8,2)-.5)*14+(coarse-.5)*13;
  const vein=(noise((x+y*4)%w,y,32,8)-.5)*12;
  const edge=localY===1||localX===1?13:localY===62||localX===254?-8:0;
  const i=(y*w+x)*4;
  const tone=Math.max(0,Math.min(255,Math.round((seam?158:base)+grain*(seam?.18:.64)+(seam?0:vein*.65+edge))));
  data[i]=tone;
  // Running-bond ceramic: 32x16 texels, half-brick offset on every other row.
  // All weathering is baked into B; R/A remain byte-for-byte legacy.
  const shiftedX=x+((y&16)?16:0),tx=shiftedX&31,ty=y&15,grout=tx===0||ty===0;
  const bevel=tx===1||ty===1?-13:tx===31||ty===15?9:0;
  const streak=(x&31)<3?Math.min(0,vein)*2-8:0;
  const tileTone=(((shiftedX>>5)+(y>>4)*3)&3)*5-7;
  const weather=grain*1.7+vein*2.4+Math.min(0,vein)*3+streak;
  data[i+2]=Math.max(0,Math.min(255,Math.round(grout?160+grain*.65+vein:base-13+tileTone+weather+bevel)));
  if(x<256)data[i+3]=light.charCodeAt(y*256+x);
  else{
   const u=(x-256)&127,front=x<384;
   const bay=front?(u<51||u>=77):true;
   let l=seam?165:tone*.9;
   if(front&&!bay&&y>4&&y<165){
    l=light.charCodeAt(Math.floor((y-5)*.76+3)*256+(u-51)*4+12);
   }else if(bay&&y>63&&y<184&&u>5&&u<122){
    const sx=front?((u<51?u-6:u-77)*2.8)|0:u+123;
    l=light.charCodeAt((y+67)*256+sx);
   }else if(y<22||y>222)l*=.69;
   else if(y>=184&&y<195)l*=.51;
   else if(y>=195&&y<207)l=(u%8<2?140:205);
   data[i+3]=l;
  }
  // G: four opening motifs, two full-height surface swatches.
  // R/A remain byte-identical; G is the shared architectural finish.
  let detail;
  if(x<256){
   const u=x&127,v=y&127,slot=(y<128?2:0)+(x>=128?1:0);
   const border=Math.min(u,v,127-u,127-v),relief=data[i+3];
   if(slot<2){
    // Construct an orthographic interior, not a stretched photograph.
    // Recess/dirty glass, asymmetric curtains, shadowed interior and
    // slender ironwork in separate baked luminance layers.
    if(border<5)detail=83+grain;
    else if(border<7)detail=192+grain;
    else if(border<10)detail=132+grain;
    else if(border<13)detail=58+grain;
    else{
     const curtain=slot===0?u<34+(v>>4):u>93-(v>>4);
     const fold=slot===0?u&7:(127-u)&7;
     const glass=38+grain*.35+coarse*35+(127-v)*.12;
     const interior=curtain?84+fold*3+grain*.65+vein:glass;
     const sash=Math.abs(u-64)<2||Math.abs(v-65)<2;
     const bars=(u-18)%19,rail=Math.abs(v-37)<1||Math.abs(v-91)<1;
     const ironwork=bars===0||bars===1||rail;
     detail=sash?112+grain:ironwork?(bars===0?145:101)+grain+vein:interior;
     if(v<24&&!sash&&!ironwork)detail*=.72;
    }
   }else if(border<5)detail=border<2?77:157+grain;
   else if(slot===3){
    const rib=v&7;
    detail=(rib===0?81:rib===1?199:rib===7?123:169)+grain+vein+streak;
    if(u<8||u>119)detail*=.71;
   }else detail=relief*(border<11?.77:.92)+grain*.55+streak;
  }else{
   const u=x&127,v=y,edgeDistance=Math.min(u,127-u,v,255-v);
   if(x<384){
    // Aged concrete, rain streaks and contact-darkened edges.
    // Broad damp patches, worn cement grain and deeper contact shadows.
    const damp=coarse,pitting=grainHash;
    detail=214+grain*2.1+vein*3.1+Math.min(0,vein)*5+streak*1.6-Math.max(0,12-edgeDistance)*3-Math.max(0,22-v)*1.3-Math.max(0,.46-damp)*96-(pitting<.07?22:0);
   }else{
    // Separate corrugated sheet (384..447) from smooth aged metal
    // (448..511): pipes and rails must not look like roller shutters.
    if(x<448){
     const rib=v&7;
     detail=(rib===0?105:rib===1?230:rib===7?148:199)+grain+vein+streak-Math.max(0,10-edgeDistance)*2;
    }else{
     const rust=coarse,pitting=grainHash;
     detail=198+grain*1.6+vein*2.5-Math.max(0,.52-rust)*125-(pitting<.12?33:0)+streak;
    }
   }
  }
  data[i+1]=Math.max(0,Math.min(255,Math.round(detail)));
 }
 wallTile=new THREE.DataTexture(data,w,h,THREE.RGBAFormat,THREE.UnsignedByteType);
 wallTile.colorSpace=THREE.SRGBColorSpace;wallTile.wrapS=wallTile.wrapT=THREE.RepeatWrapping;
 wallTile.magFilter=THREE.LinearFilter;wallTile.minFilter=THREE.LinearMipmapLinearFilter;wallTile.generateMipmaps=true;wallTile.anisotropy=4;wallTile.needsUpdate=true;
 return wallTile;
}
export function houseWallMaterial(color='#ffffff'){
 const m=new THREE.MeshStandardMaterial({color,map:houseTileTexture(),roughness:.96});
 // Transparent GM editing ghosts must not inherit the packed light as opacity.
 m.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
   'diffuseColor.rgb*=texture2D(map,vMapUv).rrr;');
 };
 m.customProgramCacheKey=()=> 'house-tile-r-v2';
 return m;
}
// Only facade inserts use alpha as light. No extra material group or UV stream.
export function facadeMaterial(color='#ffffff'){
 const m=houseWallMaterial(color);
 m.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
   'float relief=texture2D(map,vMapUv).g; diffuseColor.rgb*=relief;');
 };
 m.customProgramCacheKey=()=> 'taiwan-insert-v2';
 return m;
}
// Reuse the existing bay attribute and single varying. Rest-pose tile
// counts preserve consistent scale across faces and damage deformation.
export function stuffMaterial(signSource=null){
 const m=houseWallMaterial();
 m.onBeforeCompile=shader=>{
  // Borrow the city atlas without owning or uploading it. A sign face
  // samples that atlas INSTEAD of the house surface, never both.
  if(signSource){
   shader.uniforms.uStuffSigns={value:signSource.map};
   shader.uniforms.uStuffSignHeight={value:signSource.height};
  }
  const signVertex=signSource?`if(bay>=4. && normal.z>.9){
    float panel=bay-4.;
    vMapUv=vec2((mod(panel,8.)*384.+1.+382.*uv.x)/3072.,
      1.-(floor(panel/8.)*72.+71.-70.*uv.y)/uStuffSignHeight);
    vStuffTone=3.+shade;
   }else `:'';
  shader.vertexShader=(signSource?'uniform float uStuffSignHeight;\n':'')+'attribute float bay; varying float vStuffTone;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
   float shade=normal.y>.5?.86:normal.y<-.5?.38:normal.z>.5?.72:normal.z<-.5?.52:normal.x>.5?.62:.58;
   ${signVertex}if(bay < -3.5){
    float packedSlot=-bay;
    vec3 tileCount=vec3(floor(packedSlot/4096.),mod(floor(packedSlot/64.),64.),mod(packedSlot,64.));
    vec2 faceCount=abs(normal.x)>.5?tileCount.zy:abs(normal.y)>.5?tileCount.xz:tileCount.xy;
    vMapUv=uv*faceCount/vec2(40.,16.);
    vStuffTone=-shade;
   }else if(bay==-1.){
    vMapUv=uv*.5;
    vStuffTone=0.;
   }else{
    float opening=step(0.,bay)*step(.9,normal.z);
    vec2 cell=vec2(mod(bay,2.),1.-floor(bay*.5));
    vec2 inset=(cell*128.+vec2(3.)+122.*uv)/vec2(512.,256.);
    float metal=step(bay,-2.5),smoothMetal=step(bay,-3.1);
    vec2 solid=(vec2(mix(256.,384.+64.*smoothMetal,metal),0.)+vec2(3.)+vec2(mix(122.,58.,metal),250.)*uv)/vec2(512.,256.);
    vMapUv=mix(solid,inset,opening);
    vStuffTone=2.+shade;
   }`);
  const surfaceMap='vec4 texel=texture2D(map,vMapUv);diffuseColor.rgb*=vStuffTone<0.?texel.b:vStuffTone>2.?texel.g:texel.r;';
  shader.fragmentShader=(signSource?'uniform sampler2D uStuffSigns;\n':'')+'varying float vStuffTone;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',signSource?
    'if(vStuffTone>3.){diffuseColor.rgb*=texture2D(uStuffSigns,vMapUv).rgb;}else{'+surfaceMap+'}':surfaceMap)
   .replace('#include <lights_fragment_begin>',`if(vStuffTone!=0.){
    reflectedLight.indirectDiffuse=diffuseColor.rgb*fract(abs(vStuffTone));
   }else{
    #include <lights_fragment_begin>`)
   .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n}');
 };
 m.customProgramCacheKey=()=>signSource?'stuff-baked-facade-v7-signs':'stuff-baked-facade-v6';
 return m;
}
export function facadeBox(g,slot){
 const uv=g.attributes.uv;
 for(let i=0;i<uv.count;i++){
  const home=slot===4;
  const face=Math.floor(i/4);
  const left=home?(face===4?256:384):(slot&1)*128;
  const base=home?0:slot<2?128:0;
  if(home&&(face===2||face===3)){uv.setXY(i,.751+.24*uv.getX(i),.02+.048*uv.getY(i));continue;}
  uv.setXY(i,(left+3+122*uv.getX(i))/512,(base+3+(home?250:122)*uv.getY(i))/256);
 }
 return g;
}
function roofSolidGeometry(parts,s){
 const pos=[],norm=[],ids=[];
 for(const p of parts){const g=new THREE.BoxGeometry(p.width,p.height,p.depth);if(p.rotation)g.rotateZ(p.rotation);g.translate(p.x-s.x,p.y-s.y,p.z-s.z);const at=pos.length/3;pos.push(...g.attributes.position.array);norm.push(...g.attributes.normal.array);for(const i of g.index.array)ids.push(at+i);g.dispose();}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));g.setIndex(ids);return g;
}
function roofFaceGeometry(v,s){const p=[],uv=[],ids=[];for(const points of rooftopBillboardFaces(v)){const at=p.length/3;for(const q of points)p.push(q[0]-s.x,q[1]-s.y,q[2]-s.z);uv.push(0,0,1,0,1,1,0,1);ids.push(at,at+1,at+2,at,at+2,at+3);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ids);g.computeVertexNormals();return g;}
// One opaque draw per visible storefront. Bake the sign, book spines,
// recessed shelves and lamp falloff once, shared until the last shop leaves.
let bookstoreAssets;
function bakeBookstore(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
 const g=canvas.getContext('2d');
 function rect(x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h);}
 rect(0,0,512,512,'#857362');
 let seed=27;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let y=0;y<512;y+=10)for(let x=-12*(y/10%2);x<512;x+=24)
  rect(x,y,23,9,'hsl(10,36%,'+(33+rand()*16)+'%)');
 for(let i=0;i<4200;i++)rect(rand()*512,rand()*512,1+rand()*3,1,'#42241038');
 rect(0,0,512,14,'#433932');rect(0,14,512,4,'#c98d51');
 rect(10,24,492,78,'#39261f');rect(13,27,486,69,'#14463f');
 rect(17,31,478,2,'#ecbe71');rect(17,90,478,2,'#ecbe71');
 g.fillStyle='#ffedb4';g.font='bold 44px sans-serif';g.textAlign='center';
 g.fillText('gg bookstore',295,77,382);
 for(const x of [29,61]){
  g.beginPath();g.moveTo(59,49);g.lineTo(x===29?29:89,41);g.lineTo(x===29?29:89,73);g.lineTo(59,82);g.fill();
 }
 rect(58,48,3,36,'#14463f');
 rect(14,106,484,207,'#392519');
 const colors=['#d58e54','#b34f3a','#54766c','#d8bb82','#5a5649','#bfa388','#98402b'];
 for(const left of [23,319]){
  for(let y=162;y<300;y+=41){
   rect(left,y,170,5,'#91623d');rect(left,y+5,170,4,'#231713');
   for(let x=left+2;x<left+160;){
    const w=4+Math.floor(rand()*8),h=19+Math.floor(rand()*13);
    rect(x,y-h,w-1,h,colors[Math.floor(rand()*colors.length)]);
    rect(x,y-h+4,w-1,1,'#ffe4a2');rect(x+1,y-6,w-3,3,'#483129');
    x+=w;
   }
  }
 }
 rect(202,115,108,193,'#986744');rect(207,119,98,184,'#423029');
 rect(211,126,90,131,'#966645');rect(211,261,90,37,'#67432a');
 rect(222,175,67,28,'#183732');g.fillStyle='#fff1ba';g.font='bold 18px sans-serif';g.fillText('OPEN',255,196);
 rect(292,222,4,25,'#f7cc80');
 for(const x of [107,256,404]){
  const light=g.createRadialGradient(x,123,1,x,123,116);
  light.addColorStop(0,'#ffefa3ed');light.addColorStop(.4,'#ffc55660');light.addColorStop(1,'#ff993300');
  rect(x-116,110,232,130,light);rect(x-28,114,56,5,'#fff7c2');
 }
 for(const x of [24,320]){
  rect(x,123,167,170,'#ffd57b18');rect(x+80,121,5,172,'#402c22');
  rect(x,293,168,11,'#96704a');
 }
 // Atlas: carved limestone, shaded wood sash and lit glass.
 rect(0,322,512,62,'#a6a39a');
 for(let i=0;i<2400;i++)rect(rand()*512,322+rand()*60,1+rand()*4,1,rand()<.5?'#473e3333':'#fffbe539');
 for(const y of [324,330,375,380]){
  rect(0,y,512,2,'#655f58');rect(0,y+2,512,1,'#eee7cf');
 }
 g.font='34px serif';g.textAlign='center';
 for(let x=25;x<512;x+=51){
  g.fillStyle='#645f55';g.fillText('❦',x,367);
  g.fillStyle='#e1dcca';g.fillText('❦',x-1,365);
 }
 rect(365,390,147,122,'#38261f');
 const pane=g.createRadialGradient(438,496,1,438,496,106);
 pane.addColorStop(0,'#fff0ac');pane.addColorStop(.45,'#d99645');pane.addColorStop(1,'#443636');
 rect(371,396,135,110,pane);
 for(const y of [418,454,485])rect(370,y,136,4,'#4b3227');
 for(const x of [402,438,474])rect(x,396,4,112,'#38271e');
 rect(371,396,135,20,'#98b8cd66');
 rect(354,391,8,115,'#4c342b');
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
 // Build one indexed mesh directly. Coordinates are metres from the pavement.
 const pos=[],uv=[],shades=[],indices=[];
 const brick=[3,390,346,507],stone=[5,335,15,344],frieze=[3,323,509,383],
 sash=[367,392,510,509],wood=[356,402,360,470],shop=[14,107,498,312],
 sign=[12,25,500,100],lamp=[103,115,117,117];
 const cube=new THREE.BoxGeometry(),p=cube.attributes.position,t=cube.attributes.uv;
 function block(x,y,z,w,h,d,front=stone,side=stone,yaw=0,roll=0,light=1){
  const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(roll),b=Math.sin(roll);
  for(let i=0;i<24;i++){
   const face=i>>2,X=p.getX(i)*w,Y=p.getY(i)*h,Z=p.getZ(i)*d,U=X*a-Y*b;
   if(face===5&&z-d/2>.99&&!yaw)continue;
   if(face===3&&y-h/2<=0)continue;
   if(i%4===0){const n=pos.length/3;indices.push(n,n+2,n+1,n+2,n+3,n+1);}
   pos.push((x+c*U+s*Z)/5.1,(y+b*X+a*Y)/6.54-.5,(z-s*U+c*Z)/4.25);
   const [l,top,r,bottom]=face===4?front:side;
   uv.push((l+(r-l)*t.getX(i))/512,1-(bottom+(top-bottom)*t.getY(i))/512);
   const k=light*[.63,.48,1.12,.29,1,.7][face];
   shades.push(k,k,k);
  }
 }
 // Brick party walls and a deep, lamp-lit arcade.
 block(0,1,-1.39,5.1,2,1.47,brick,brick);
 for(const side of [-1,1])block(side*2.34,1,.17,.42,2,1.68,brick,brick);
 for(let i=1;i<3;i++)block(0,1+i*2,-.57,5.1,2,3.11,brick,brick);
 block(0,6.12,-.57,5.1,.24,3.11,stone,stone);
 // Recess the rear wall; foreground tables, aisles and ceiling lights
 // shift against the back shelves as the viewer moves. No transparent pass.
 block(0,1.03,-.58,4.4,2.04,.06,shop,wood);
 const shelves=[23,123,192,293];
 for(const side of [-1,1]){
  block(side*1.88,1.02,.64,.22,1.92,2.34,shelves,wood,-side*Math.PI/2);
  block(side*1.18,.41,.37,.72,.76,.87,shelves,wood);
  block(side*1.18,.81,.37,.79,.07,.94,wood,stone);
  block(side*1.18,.92,.42,.42,.14,.34,shelves,wood);
 }
 block(0,.35,1.18,1.02,.62,.47,shelves,wood);
 block(0,.7,1.18,1.09,.08,.55,wood,stone);
 block(0,.82,1.19,.76,.16,.32,shelves,wood);
 block(0,2.04,.2,4.38,.08,1.56,wood,wood);
 block(0,.04,.2,4.38,.08,1.56,wood,stone);
 block(0,1.94,.2,.66,.1,.31,lamp,lamp);
 block(0,.045,1.55,4.55,.09,1.15,wood,stone);
 for(const side of [-1,1]){
  const x=side*2.34;
  for(let i=0;i<3;i++)block(x,1+i*2,1.49,.42,2,1.02,brick,brick);
  block(x,.15,1.49,.42,.3,1.11);
  block(x,6.13,1.49,.42,.32,1.09);
  block(x,6.34,1.49,.42,.1,1.19);
  block(side*2.08,1,1.43,.12,1.83,.86,shop,wood,-side*Math.PI/2);
  block(side*1.99,1.91,1.89,.12,.52,.22,stone,stone,0,-side*.76);
 }
 block(0,2.08,1.52,4.4,.12,1.08,wood,wood);
 for(const z of [1.23,1.78])block(0,1.99,z,.64,.09,.19,lamp,lamp);
 block(0,2.41,1.55,4.32,.55,1.02,frieze);
 block(0,2.41,2.09,3.12,.49,.065,sign);
 for(const y of [2.12,2.71,4.24,5.94,6.19])block(0,y,1.54,5.08,.09,1.16,frieze);
 for(const [y,h] of [[3.47,1.43],[5.29,1.21]]){
  for(const x of [-1.42,0,1.42]){
   block(x,y,1.37,1.39,h,.78,sash,brick);
   block(x,y,1.79,.045,h,.07,wood,wood);
   block(x,y+.21,1.79,1.32,.05,.07,wood,wood);
  }
  for(const x of [-.71,.71])block(x,y,1.46,.21,h,.94,brick,brick);
 }
 // Segmented bowed balcony with a darker return under the cap.
 for(let i=-4;i<=4;i++){
  const theta=i*.16,x=3.18*Math.sin(theta),z=3.18*Math.cos(theta)-1.46;
  block(x,4.47,z,.55,.42,.66,frieze,stone,theta);
  for(const y of [4.27,4.7])block(x,y,z,.56,.065,.78,stone,stone,theta);
 }
 block(0,6.06,1.49,4.45,.22,1.01,frieze);
 for(const side of [-1,1]){
  block(side*.64,6.36,1.94,1.36,.095,.28,stone,stone,0,-side*.195);
  block(side*1.59,6.33,1.53,.28,.26,.77,frieze);
 }
 block(0,6.39,1.51,.32,.3,1,frieze);
 cube.dispose();
 const geometry=new THREE.BufferGeometry();
 for(const [name,data,size] of [['position',pos,3],['uv',uv,2],['color',shades,3]])
  geometry.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
 geometry.setIndex(indices);
 return {geometry,material:new THREE.MeshBasicMaterial({map,vertexColors:true,toneMapped:false})};
}
// Three lightweight hardbacks share one instanced draw during contact only.
export function animateBookBurst(root,hit,now){
 let burst=root.bookBurst;
 if(!burst){
  const geo=new THREE.BoxGeometry(.30,.07,.22),c=[];
  for(let i=0;i<24;i++)c.push(...(i<8||i>=16?[1,.84,.57]:[.38,.13,.07]));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  burst=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({vertexColors:true}),3);
  burst.frustumCulled=false;burst.pose=new THREE.Object3D();root.add(burst);
  Object.defineProperty(root,'bookBurst',{value:burst,configurable:true});
 }
 if(hit&&hit.start!==burst.hitAt){
  burst.hitAt=hit.start;
  if(!burst.visible||burst.start==null||now-burst.start>470)burst.start=hit.start;
 }
 const t=(now-burst.start)/1000;
 root.children[0].material.color.setScalar(1+Math.max(0,1-(now-burst.hitAt)/230)*2);
 burst.visible=t<1.18;
 if(!burst.visible)return;
 for(let i=0;i<3;i++){
  const o=burst.pose,u=Math.max(0,t-i*.055);
  o.position.set((i-1)*u*1.45,Math.max(.13,1.3+(2.7+i*.35)*u-6*u*u),2.28+u*(1.5+i*.23));
  o.rotation.set(u*8,i+u*4,u*(i-1)*6);o.scale.setScalar(Math.min(1,(1.18-t)*6));
  o.updateMatrix();burst.setMatrixAt(i,o.matrix);
 }
 burst.instanceMatrix.needsUpdate=true;
}
function createBookstore(spec){
 bookstoreAssets??=new SharedRenderResources('buildTexture');
 const asset=bookstoreAssets.acquire('bookstore-v2',bakeBookstore,a=>{
  a.geometry.dispose();disposeOutfitTexture(a.material.map);a.material.dispose();
 },()=>512*512*4);
 const root=new THREE.Group(),mesh=new THREE.Mesh(asset.geometry,asset.material);
 mesh.scale.set(spec.width,spec.height+.14,spec.depth);mesh.position.y=mesh.scale.y/2;
 root.add(mesh);registerRenderOwner(root,'sharedGeometry');
 Object.defineProperty(root,'bookstoreAsset',{value:asset,configurable:true});
 return root;
}
export function createGmHouseMesh(spec,{preview=false,seed=0}={}){
 if(spec.bookstore)return createBookstore(spec);
 const root=new THREE.Group(),{width:w,depth:d,height:h,floors,windows,signs,pipes,metal}=spec;
 const tile=houseWallMaterial(spec.wallColor||'#b4a395'),roofMat=new THREE.MeshStandardMaterial({color:spec.roofColor||'#8b8073',roughness:.96}),trim=new THREE.MeshStandardMaterial({color:'#8b8073',roughness:.96}),glass=facadeMaterial('#d4e7e5'),steel=new THREE.MeshStandardMaterial({color:'#83837e',roughness:.78,metalness:.25}),sign=new THREE.MeshStandardMaterial({color:'#964b42',roughness:.8}),black=new THREE.MeshStandardMaterial({color:spec.doorColor||'#292b2b'});
 glass.roughness=.42;glass.metalness=.12;
 const materials=[tile,roofMat,trim,glass,steel,sign,black],box=(x,y,z,a,b,c,m)=>{const geo=new THREE.BoxGeometry(a,b,c);if(m===glass)facadeBox(geo,(Math.round(x+y)+seed)&1);if(m===tile){const uv=geo.attributes.uv;for(let face=0;face<6;face++){const su=(face<2?c:a)/2.4,sv=(face<4?b:c)/1.2;for(let k=0;k<4;k++){const i=face*4+k;uv.setXY(i,uv.getX(i)*su,uv.getY(i)*sv);}}}const mesh=new THREE.Mesh(geo,m);mesh.position.set(x,y,z);root.add(mesh);return mesh;};
 box(0,h/2,0,w,h,d,tile);box(0,h+.07,0,w+.18,.14,d+.18,roofMat);box(0,Math.min(1,h*.24),d/2+.04,Math.min(1.4,w*.24),Math.min(2,h*.48),.10,black);
 for(let level=0;level<floors;level++){const y=(level+.53)*h/floors;for(let i=0;i<windows;i++){const x=(i-(windows-1)/2)*w/(windows+1),ww=Math.min(1.45,w/(windows+2)),wh=Math.min(1.35,h/floors*.46);for(const z of [-d/2-.035,d/2+.035]){box(x,y,z,ww+.12,wh+.12,.075,trim);box(x,y,z+Math.sign(z)*.055,ww,wh,.045,glass);box(x,y+wh*.53,z+Math.sign(z)*.21,ww+.18,.11,.51,trim);}}}
 if(pipes)for(const side of [-1,1]){box(side*(w/2-.16),h*.47,d/2+.17,.12,h*.88,.12,steel);box(side*(w/2-.29),h*.9,d/2+.17,.38,.12,.12,steel);}
 if(metal){box(0,Math.min(2.6,h-.2),d/2+.45,w+.12,.12,.85,steel);const count=Math.min(32,Math.ceil(w*4));for(let i=0;i<count;i++)box(-w/2+(i+.5)*w/count,Math.min(2.67,h-.13),d/2+.45,.045,.065,.86,trim);}
 const houseSigns=houseSignSpecs({...spec,bladeCount:spec.bladeCount??0,roofCount:spec.roofCount??0});
 for(const s of houseSigns){
  const group=new THREE.Group();group.name=s.id;group.userData.houseSignId=s.id;group.position.set(s.x,s.y,s.z);root.add(group);
  const mat=new THREE.MeshStandardMaterial({color:s.color,roughness:.75});materials.push(mat);
  const rooftop=s.id.startsWith('sign-roof-');
  const v=rooftop?gmRooftopVisual(spec,s,seed,houseSigns):null;
  if(rooftop){const parts=rooftopBillboardParts(v);group.add(new THREE.Mesh(roofSolidGeometry(parts.filter(p=>!p.steel),s),mat),new THREE.Mesh(roofSolidGeometry(parts.filter(p=>p.steel),s),steel));}
  else{const panel=new THREE.Mesh(new THREE.BoxGeometry(s.width,s.height,s.depth),mat);group.add(panel);const border=new THREE.Mesh(new THREE.BoxGeometry(s.blade?s.width+.025:s.width*.94,s.height*.93,s.blade?s.depth*.94:s.depth+.025),mat);group.add(border);}
  if(typeof document!=='undefined'){
   const c=document.createElement('canvas');c.width=s.blade?128:256;c.height=s.blade?256:128;const ctx=c.getContext('2d');const [shopKind,title,subtitle,color]=CITY_SHOP_STYLES[(seed>>>0)%CITY_SHOP_STYLES.length];drawStreetSign(ctx,0,0,c.width,c.height,{color,title,subtitle,shopKind,roof:rooftop,edition:(seed>>>0)%3,vertical:s.blade,aspect:rooftop?v.width/v.height:s.blade?s.depth/s.height:s.width/s.height,seed:(s.seed+seed)|0,style:s.style,font:s.font,saturation:s.saturation,...(highRiseCompanySign(spec.floors,seed)||{})});
   const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;const faceMat=new THREE.MeshStandardMaterial({map:tex,roughness:.8,side:THREE.DoubleSide});faceMat.userData.ownedSignMap=true;materials.push(faceMat);if(rooftop)installRooftopSignLighting(faceMat,{seed:(s.seed+seed)|0});
   if(rooftop)group.add(new THREE.Mesh(roofFaceGeometry(v,s),faceMat));
   else for(const side of [-1,1]){const face=new THREE.Mesh(new THREE.PlaneGeometry((s.blade?s.depth:s.width)*.92,s.height*.92),faceMat);if(s.blade){face.rotation.y=side*Math.PI/2;face.position.x=side*(s.width/2+.02);}else{face.rotation.y=side===1?0:Math.PI;face.position.z=side*(s.depth/2+.02);}group.add(face);}
  }
  if(!rooftop)for(const p of s.supports){const support=new THREE.Mesh(new THREE.BoxGeometry(p.width,p.height,p.depth),steel);support.position.set(p.x-s.x,p.y-s.y,p.z-s.z);group.add(support);}
 }
 if(preview)for(const m of materials){m.transparent=true;m.opacity=.86;}
 root.userData.gmHouseMaterials=materials;return root;
}
export function disposeGmHouseMesh(root){if(!root)return;root.removeFromParent();
 if(root.bookstoreAsset){
  if(root.bookBurst){const b=root.bookBurst;b.geometry.dispose();b.material.dispose();b.dispose();delete root.bookBurst;}
  releaseWearable(root,()=>{bookstoreAssets.release('bookstore-v2',root.bookstoreAsset);root.clear();delete root.bookstoreAsset;});
  return;
 }
 root.traverse(o=>o.geometry?.dispose());for(const m of root.userData.gmHouseMaterials||[]){if(m.userData.ownedSignMap&&m.map){const t=m.map;t.dispose();if(t.isCanvasTexture&&t.image)t.image.width=t.image.height=0;}m.dispose();}}

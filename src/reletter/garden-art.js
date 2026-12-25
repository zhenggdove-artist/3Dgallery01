import {isManagedHeadwear,acquireRootTexture,releaseRootTextures,wingRenderKey,runtimeResource,registerRenderOwner,disposeOwnedVisual} from '../shared-render-resources.js';
import {disposeHeadgear} from './headgear-model.js';
import {createFlightVehicle} from './flight-vehicle.js';
import {disguiseFrame} from './outfit-model.js';
import {swallowtailCanvas,swallowtailModel} from './swallowtail-art.js';
// Cached botanical illustration atlases; two crossed cards per plant, no per-frame geometry.
const cache=new Map(),icons=new Map();
export function botanicalCanvas(species,color,stage=3){const key=species+':'+stage;if(cache.has(key))return cache.get(key);const c=document.createElement('canvas');c.width=256;c.height=384;const x=c.getContext('2d');let seed=species*137;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
const line=(a,b,w,col)=>{x.strokeStyle=col;x.lineWidth=w;x.beginPath();x.moveTo(...a);x.lineTo(...b);x.stroke();};
const leaf=(px,py,a,len)=>{x.save();x.translate(px,py);x.rotate(a);const g=x.createLinearGradient(-12,0,20,-len);g.addColorStop(0,'#365f4f');g.addColorStop(1,'#a6c897');x.fillStyle=g;x.beginPath();x.moveTo(0,0);x.bezierCurveTo(-len*.45,-len*.4,-len*.28,-len*.8,0,-len);x.bezierCurveTo(len*.4,-len*.8,len*.35,-len*.4,0,0);x.fill();line([0,0],[0,-len],1,'#d6dda088');for(let j=1;j<6;j++){const y=-len*j/6;line([0,y],[len*.19,y-len*.12],.7,'#d4dba777');line([0,y],[-len*.19,y-len*.12],.7,'#d4dba777');}x.restore();};
const flower=(px,py,r)=>{x.save();x.translate(px,py);const petals=[12,18,6,8,5,10][species%6];for(let layer=0;layer<(species%4===0?3:2);layer++)for(let j=0;j<petals;j++){x.save();x.rotate(j*Math.PI*2/petals+layer*.2);const g=x.createLinearGradient(0,0,0,-r);g.addColorStop(0,'#846087');g.addColorStop(.35,color);g.addColorStop(1,'#fff3ec');x.fillStyle=g;x.beginPath();x.ellipse(0,-r*.47*(1-layer*.2),r*(.16+species%3*.035),r*.51*(1-layer*.2),0,0,Math.PI*2);x.fill();line([0,-r*.15],[0,-r*.8],.65,'#ffffff66');x.restore();}x.fillStyle='#d1ac62';x.beginPath();x.arc(0,0,r*.2,0,7);x.fill();for(let j=0;j<28;j++){const a=rand()*7,d=rand()*r*.18;x.fillStyle=j%2?'#ece1a5':'#806341';x.fillRect(Math.cos(a)*d,Math.sin(a)*d,1.5,1.5);}x.restore();};
if(stage===3&&[3,4,11,20,23,24,25,26,27].includes(species)){
 if(species===3){for(let i=-2;i<=2;i++){const tip=128+i*23,top=80+Math.abs(i)*25;line([128,355],[tip,top],2,'#63886f');for(let j=0;j<12;j++){x.fillStyle=j%2?color:'#dfc9ee';x.beginPath();x.ellipse(tip+(j%2?5:-5),top+j*7,5,8,.3,0,7);x.fill();}leaf(128,300,i*.25,70);}}
 else if(species===4){for(let i=-1;i<=1;i++){const tip=128+i*45,top=95+Math.abs(i)*30;line([128,355],[tip,top],4,'#69946e');leaf(128,350,i*.6,160);for(let j=-1;j<=1;j++){x.fillStyle=j===0?color:'#d18aab';x.beginPath();x.moveTo(tip,top+45);x.bezierCurveTo(tip-42,top+20,tip-20+j*10,top-22,tip+j*18,top-22);x.bezierCurveTo(tip+20+j*10,top-22,tip+42,top+20,tip,top+45);x.fill();}}}
 else if(species===11||species===20){line([128,355],[128,160],4,'#7e755b');for(let i=0;i<25;i++){const a=i*2.4,r=Math.sqrt(i)*13,px=128+Math.cos(a)*r,py=120+Math.sin(a)*r*.65;line([128,220],[px,py],1.5,'#87906c');flower(px,py,13+species%3);}leaf(128,300,-.9,80);leaf(128,280,.9,80);}
 else if(species===24||species===23){for(let k=-2;k<=2;k++){x.save();x.translate(128,350);x.rotate(k*.27);line([0,0],[0,-230],2,'#789679');for(let j=1;j<15;j++){const len=(16-j)*2.2;leaf(0,-j*15,-1,len);leaf(0,-j*15,1,len);}x.restore();}}
 else if(species===26){for(let k=-1;k<=1;k++){const px=128+k*32;line([px,355],[px,60+Math.abs(k)*35],7,'#8fa576');for(let j=0;j<7;j++){line([px-5,90+j*38],[px+5,90+j*38],2,'#c4d3a0');leaf(px,100+j*38,j%2?1.2:-1.2,66);}}}
 else if(species===27){for(let k=-4;k<=4;k++){x.save();x.translate(128,350);x.rotate(k*.19);x.fillStyle=k%2?color:'#9bbfa6';x.beginPath();x.moveTo(-12,0);x.quadraticCurveTo(-25,-120,0,-240+Math.abs(k)*28);x.quadraticCurveTo(30,-100,12,0);x.fill();line([0,0],[0,-190],1,'#e0e9c4');for(let j=0;j<8;j++)line([-7,-j*20],[8,-j*20-6],1,'#dce6bb88');x.restore();}}
 else{for(let k=-2;k<=2;k++){const px=128+k*25,py=95+Math.abs(k)*50;line([128,355],[px,py+40],3,'#608e6e');x.save();x.translate(px,py);x.rotate(k*.3);x.fillStyle=color;x.beginPath();x.moveTo(0,70);x.bezierCurveTo(-100,20,-80,-70,0,-30);x.bezierCurveTo(80,-70,100,20,0,70);x.fill();x.globalCompositeOperation='destination-out';for(let j=0;j<4;j++)for(const sign of [-1,1]){x.beginPath();x.ellipse(sign*(25+j*5),-10+j*15,6,13,sign*.6,0,7);x.fill();}x.globalCompositeOperation='source-over';line([0,65],[0,-25],1,'#c8d8a4');x.restore();}}
}else if(stage===0){x.fillStyle='#917657';x.beginPath();x.ellipse(128,351,9,6,-.4,0,7);x.fill();}else{const top=stage===1?260:species>20?90:70,lineCount=species%3+1;for(let k=0;k<lineCount;k++){const tip=128+(k-(lineCount-1)/2)*45;line([128,355],[tip,top+k*25],3,'#658d6e');for(let j=0;j<(stage===1?2:6);j++){const y=335-j*35;leaf(128+(tip-128)*(355-y)/(355-top),y,(j%2?1:-1)*.85,stage===1?25:32+(species%5)*5);}if(stage===3){if(species<=20||species===30)flower(tip,top+k*25,26+species%5*4);else if(species>=28){for(let j=0;j<5;j++){x.fillStyle=color;x.beginPath();x.ellipse(tip+(j%2?15:-15),160+j*24,9,12,0,0,7);x.fill();}}}else if(stage===2){leaf(tip,top,0,18);}}}cache.set(key,c);return c;}
export function botanicalIcon(item){const key='crop-'+item.species;if(!icons.has(key))icons.set(key,botanicalCanvas(item.species,item.color,3).toDataURL('image/webp'));return icons.get(key);}
// A failed iOS canvas export can return "data:," rather than throwing.
const wingIconKey=item=>item.design==='painted-wing'?item.id+':'+String(item.updatedAt||item.createdAt||JSON.stringify(item.outline||[])):item.id;
const validWingIcon=url=>typeof url==='string'&&url.startsWith('data:image/png;base64,')&&url.length>40;
export function invalidateWingIcon(item,url){
 if(!item)return;
 const key=wingIconKey(item);
 if(url===undefined||icons.get(key)===url)icons.delete(key);
}
export function wingIcon(item){
 const key=wingIconKey(item),cached=icons.get(key);
 if(validWingIcon(cached))return cached;
 icons.delete(key);
 if(item.design==='painted-wing')for(const old of icons.keys())if(old!==key&&old.startsWith(item.id+':'))icons.delete(old);
 let canvas;
 try{
  canvas=wingCanvas(item,false);
  const url=canvas.toDataURL('image/png');
  if(validWingIcon(url)){icons.set(key,url);return url;}
 }catch{}
 finally{if(canvas)canvas.width=canvas.height=0;}
 // Don't cache a corrupted source or repeatedly retry in the same call.
 // The next ordinary preview open can recover.
 return null;
}
export function wingCanvas(item,retain=true){if(['swallowtail','painted-wing','crafted-wing'].includes(item?.design))return swallowtailCanvas(item,retain);if(retain&&cache.has(item.id))return cache.get(item.id);const c=document.createElement('canvas');c.width=512;c.height=384;const x=c.getContext('2d'),variant=Number(item.id.split('-')[1]),tier=item.tier;const path=(draw,fill=item.color)=>{x.beginPath();draw();x.fillStyle=fill;x.fill();x.strokeStyle='#f4ecddaa';x.lineWidth=1.3;x.stroke();};
 x.translate(30,325);x.scale(.87,.87);
 if(item.style===0){for(let row=0;row<3;row++)for(let i=0;i<13;i++){x.save();x.translate(20+i*25,-15-i*12-row*14);x.rotate(.65+i*.025);const length=65+i*4+row*12+tier*2;const grad=x.createLinearGradient(-12,0,15,-length);grad.addColorStop(0,'#827286');grad.addColorStop(.5,item.color);grad.addColorStop(1,'#fff6e7');path(()=>{x.moveTo(0,0);x.bezierCurveTo(22,-20,20,-length*.8,0,-length);x.bezierCurveTo(-16,-length*.7,-18,-20,0,0);},grad);x.strokeStyle='#655c7b66';x.lineWidth=.7;for(let j=1;j<10;j++){x.beginPath();x.moveTo(-10,-j*length/11+5);x.lineTo(0,-j*length/11);x.lineTo(11,-j*length/11-7);x.stroke();}x.restore();}}
 else{const shapes=item.style===1?[[190,-260,450,-270,380,-80],[180,-10,400,-20,285,50]]:item.style===2?[[140,-290,310,-325,270,-85],[210,-220,440,-180,355,-30],[150,-40,330,35,210,35]]:[[145,-250,360,-320,425,-205],[160,-110,370,-185,345,-65],[100,-40,280,-75,245,35]];for(let i=0;i<shapes.length;i++){const [a,b,d,e,f,h]=shapes[i],gradient=x.createLinearGradient(0,0,f,h);gradient.addColorStop(0,'#6e5c7b');gradient.addColorStop(.5,item.color);gradient.addColorStop(1,'#ece6f4');path(()=>{x.moveTo(0,0);x.bezierCurveTo(a,b,d,e,f,h);if(item.style===3){x.quadraticCurveTo(f*.65,h-35,f*.6,h+55);x.quadraticCurveTo(110,-15,0,0);}else x.bezierCurveTo(f*.85,h+90,90,55,0,0);},gradient);for(let j=0;j<10+tier;j++){x.beginPath();x.moveTo(0,0);x.quadraticCurveTo(a*.6,b*.4+j*5,f*(.45+j*.035),h+j*3);x.strokeStyle='#fff1db55';x.lineWidth=.8;x.stroke();}if(item.style===1){for(let j=0;j<5;j++){x.fillStyle='#675672';x.beginPath();x.ellipse(f*.67-j*22,h*.6-j*5,15-j,21-j,variant*.08,0,7);x.fill();x.fillStyle=item.color;x.beginPath();x.ellipse(f*.67-j*22,h*.6-j*5,9-j*.5,14-j*.5,variant*.08,0,7);x.fill();}}}}
 x.fillStyle='#fff9db';for(let j=0;j<tier*9;j++){const a=j*2.399,r=20+Math.sqrt(j)*20;x.beginPath();x.arc(150+Math.cos(a)*r,-90+Math.sin(a)*r*.6,1+j%2,0,7);x.fill();}if(retain)cache.set(item.id,c);return c;}
function buildWings(T,item){if(item?.design==='flight-vehicle')return createFlightVehicle(T,item);if(['swallowtail','painted-wing','crafted-wing'].includes(item?.design))return swallowtailModel(T,item);const root=new T.Group();root.userData.wingId=item.id;const tex=acquireRootTexture(root,wingRenderKey(item),()=>{const t=new T.CanvasTexture(wingCanvas(item,false));t.colorSpace=T.SRGBColorSpace;return t;});const mat=new T.MeshStandardMaterial({map:tex,transparent:true,alphaTest:.08,side:T.DoubleSide,roughness:.75,emissive:item.color,emissiveIntensity:.08+item.tier*.018,depthWrite:true});for(const side of [-1,1]){const hinge=new T.Group();const mesh=new T.Mesh(new T.PlaneGeometry(1.35,1.02,1,1),mat);mesh.position.set(side*.62,.3,0);mesh.scale.x=side;hinge.add(mesh);root.add(hinge);}runtimeResource(root,'texture',tex);return root;}
export function createWings(T,item){return registerRenderOwner(buildWings(T,item),'wing');}
export function attachWings(T,model,item){if(!item)return null;if(item.design==='flight-vehicle'){
 const bones=new Map();model.traverse(o=>{if(o.isBone)bones.set(o.name.replace(/^mixamorig/,''),o);});const head=bones.get('Head');if(!head)return null;
 model.updateMatrixWorld(true);const top=bones.get('HeadTop_End'),h=top?head.getWorldPosition(new T.Vector3()).distanceTo(top.getWorldPosition(new T.Vector3())):.28;
 const frame=disguiseFrame(T,model,bones,h),root=createWings(T,item);const bamboo=item.motif==='bamboo-copter';root.scale.setScalar(frame.height*(bamboo?.52:.83));root.quaternion.copy(frame.rotation);root.position.copy(frame.base).addScaledVector(frame.up,bamboo?frame.height*1.08:-frame.height*.04);model.add(root);return root;
 }let bone;model.traverse(o=>{if(o.isBone&&/Spine2$/i.test(o.name))bone=o;});if(!bone)return null;model.updateMatrixWorld(true);const scale=bone.getWorldScale(new T.Vector3()),root=createWings(T,item);root.scale.set(1/scale.x,1/scale.y,1/scale.z);root.position.z=-.18/scale.z;bone.add(root);return root;}
export function disposeGardenModel(root){
 if(!root)return;if(isManagedHeadwear(root)){disposeHeadgear(root);return;}
 const headwear=[];root.traverse(o=>{if(isManagedHeadwear(o))headwear.push(o);});for(const o of headwear)disposeHeadgear(o);
 return disposeOwnedVisual(root,{disposeMaps:true});
}

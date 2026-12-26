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
// Offline-baked 128×128 luminance: irregular soot/damp deposits, chipped
// masonry traces and short directionally scuffed scratches. One shared tile.
// No procedural generation, canvas or per-instance image at runtime.
const ruinLuminance='V3Jnd2mPlIehorGsta62v62cpaqbpoydt6+XlIqElo1pb3h0fYqGho2MoXeVsqOto7KnpaiblnZpZ15JT0s1TD9DRFJYf46PuLK0uLzp+KS/r52lg3xzY3lxc2lgVFJWLzhASyxTa3qin6uqvMbO1MW6w7OWnZCVoJyFhoNyeXl2fo+Sk6qsq56yq6iqsba4xcO9vLe9usCvp5idmJCIeEyMjJeXnZ2ucLKrgb6/vL/Avr2Ms3iokYeJg3N5aHFiU2FBeoyVoK60gL+6yMC8pMfLxLO3qJ2VeXVva19iXlVVYkhwdXyGi5Wbo6q2vsDK5enh2MO6uqyilYeEhIB4dF98W4CIpLCkpKGtr629xMTCvbGsrbW+iqCbkZmTh3d5gkKBi5OPkJituMOttLerudCZwr21tKOiiI2RenCRh49YX2SHjZKeoberusGCyszBt7GnqLCejoZxdYFpHGFhU1dnbWloc5GOjZSed+Tyz9bZ6d7Hz5qmq62qmZuSf3F2dZqVlpantrKzq62ztbW5t7exvay0sX+wnaGckZmLg4ZOgE6CjY2ZpqOzqqyquq/Aw8PBwsS7rqG7w6+zgXtfXTtqc4mMmZSar66wt6yzs7O2ua2JoqJRhHxPeGpnZ2JhY2Zwb36Ei5GbzK/gu6Sl0tXLtMfAvKOzsaNyo2yRgo1/tK6imYCwq7artrKrrbmzrK+zuLKtpZyilo6NioaNkH+Pj4SEjKOqoaOos727tLzKv825x7vJwKuAb2pxkIiHcouMgoWSmpybpqqkma+qqbOyq6Sjm5WGen97c2tra29xcjt/hIuYjqWZfYmjtbi8ur7Ewbi8pba+raqgn5Wbl4O1rKOoq728uLCys6+5uLGiqrWmqZyho5ubmI+RjoyHgYiMfoOOn5SYnKumsbq/rsbCt7W4wLCYm6mqp5mcqpmDjouQm46Qn5qipKWXpJWYm5+nmpeZlYh6fEJ+R29ybHRpT3qKpLKZh6qdmLe/r7TBtb29w5O+ura4pZ+hoJaojKuhsq+8s7ezsr2wq62nraOxpqmgm6WXn5eUn5uIhoiPjYdFh5eZjoyfrKK1tqydtbG1ucO9u7iuq62tpqOjoXiVlGWgnKCUkKimoIeRhY16ao2DioCCg3qCc2p0dX54Zm93eXaLb3ydm56pwL11sKq7w8G9v7q+uqelr6+msquZta+zuLSwrq+usaypsaSyq6asramdn5iMl5yYh5OGYFaPgY2Kjp+gk4Ohn6HEq7OxqKi2u8O7tMC7s7KqqKWpjJ6prLKolJ+fmJCEiXptb2Rob2p5fIF7dXN9dnyFe3p5g3yJjY6Pj6WZqa2wsqGuqaK3ra+7t7i5vrK0vLGxoaa0sLavr7y5urGyq7Kzpc6xsluIn52Zm5WWnYiKhl2Hh4OUkYyRmp6TlqOjuKSFm6mssLm2ur3DwcTEtLq2oqOzprKztbOlo56TfoZtZWRfXllXZWN5b3x5d4x8RId7foaEh5CPi5uQnJiqnq6no5yaqKRut7CvvL3BuL26rrKttK2otbm1wbN2wbu2vrfNqZSon6yve5ajmpaZmZSSkImKkJySlpKjnpCemseZc5qcpJ2to6uwsrDBvMXCw7y5tb60ubK3l6ick4l2c2hoWFA/Q0dYUjNtd3d2YIKLfH+Lj4OJj5CVio+TnKKeppCcno6dk6mopqWpvH67wLW3rrS+qa65tb25wba3wrq4wMCbq7CKsLGgp6iUn46eqJejkoeRpZuJg5WQkI+Yl3OXlqSfnJaqrqKvsLrDusW9tcPGzsW3rKKrpJiLf3qMZUtAPywrPT1QUllkRnV2eoetfoaKh42Dh4mNmImZm5OUlISCl5CUmqGhp6+srrS0ubSrtq+wsq25wbzCvLu6vbbivLu3srSqpqijrZ6Vma+vrKuhjaWRnpiXrqaax7eRkpCUk5+ToKamram4srbFxsXFxsPGzs64rKOhl4WGSVVGQTI6NCk3Q0dUW1Rjb3eBp192i4OIjY6IhZSQmY2XmJKLgYaJjImUoZ6inrW1s7G5qKuvrni3sLWyt7W/vbO2tcqmuLi4qrS4sa2vuaimnpqQnJmWtGGZmr6Neam+cGWeioaOkpqgk5uWq6u+vsjHzcXIycnKxs/ErZ+RkGxbWUs8NicoJC9AQUpGUF5YXo9QU3ODhJCHg4ySiI+Khn+FgHl6YmV2epKQkpGjp6Gvo7CxrrCxvrG1uLO9urO5xrS46cjDxcCwqqiztbmkk62lrqGkpaWkqsK8n5ip2JI2l5iHjoJ+gYeRppuqrKq0yb/GydHPztnVwLGssJh7YFlJSjkpIyksJjc1NktMWFVaY1J4cHiAgnqEiIWOk4+MfXhxaFdaWGNfeHyBlpmmqHyqrbm0t7+xqKu+sL27tcTPvOaVr8LSvcXEt8OynJmhoKypqZ+ttMSwa5aHrqmmd5GIimWDhnl9homipqiqsbbDy8rF2MnR39q+vLibcWhxZE9EPzEtJycqMCk+RUVKHFFrZ3tvbWFzdXV8iYGSlUuBeF5YREVUQEReZXSRmK+epq+6va6ur7eruLjCure1tcTDv6rAv8vCwLOtqJmwsamxrLestKuruaqvsaOhnqagjo6LjHt5cHlzhJuXrqa7wr+9wtDf38/Vz8PEu4iEcTxNQTw0KiUzLBwcIBw8OEJWWVpxbXBSZ2lIc4CMhX96gH1vT0Q0ODg6SUxob4WcnqCejrOyvq+flaq2w7u0rrK3z+e8wNbOyca8t8O7q7WptKmuurO+tq62lqqrmtCnn5uOkpCBem9leVR9gZqtrLjAv8nG29Xdu9nMz6hzl4F6Y0lFQTQtNzYiMhwmJjQ5N09bXF1oZnBpc2V2hoKMiHJ/d2VVRDw5O0E9Ul9wk5KPoqy5u7e2wJ61rLTAtMe6uMXEzK3R1tPEzsDBvLusqaqtqa+5ua6yxMCpsrKuyUWrm5WXjoh8QnR7fpGGkKqxubm5x8nEzdSz08zCx6CQg29WRUI7LzElJDA+HCkiLDU9Slpkam5nc3dnfYKCiouIgYR7cVlROTtBQFJacXiPkpCkrLWzrLm3mrO0rbLEwbeRvL7ludrV1crJvL66sLu4dKuzqru8ucXAvcG4ttWsi6SQiZGQgHJ7en6MlZGRpWS3sqy7wsLGx7fWzbekjJh/bFpMQDw/My05OBwmNzI9QFdTZGdib3R8fn94iXx+foGKekN2ZEpDO0ZUYmFziIqckYOuqLa3sr2qi66pt8DMxbKLt7nFzc7O0cTAycK9mbCzqqWqvL2+wOC1t7S+lpyompmFj5aQh42DjYmdnZuorLKnq77KxL3RutfKwq6mlIF1XV9TVE09PkpdRUI3HENSXWh1bWp5enZ6iICLipKEhn6BfoFpM1JKUVVdanmKl5uhra20sLKts57Fta671KrEyLuttb+Ux73J1dTFwraor7uyrLLJyc/I2MCzrqqwqpmWk4uXoZyaj42HkZ2bonCdnaSwwsLBy8Gt0sPHp6qcj0x5Z1tXWldabUNaT0xZY2Zhc3eDdXV2e4uQmIyZlpiCg4mDeHAwXFRaaGZ5h4WKlqiptreupra8eru7urrUkcLDuLK8yc7GysfBxaC+vbWyubCztb7CxtbVvrrHuKysm4mSkZOZoZyakpuOoqOpmqWrsLG5w76ayqHY07Wxq551iXZtZWdsa2ppTVldZ2RsY3R3goWEioOBipKHko+Wio6CeHV2bnBpampudXyGjpelori1sbq5u6x/rbe5ttqEubvFucfH0dHJwb/Jwc/Ju7e8vLrHyszHxs7Hysq/rqGekYqHmKOmoKiVoJCkrpeho6Oos8LKlM3IrsnOurqpm42MhYJ+a2RiZnhwZXV8eXdse4CDjYqHi5OOh4KUhpSMjINQcnN8dXpwbXt9jpdvlZ+xwcG6v7Wwtpm0srO57YvBw7Szvru/x8HBxMi+zL2xu723tsbMyNPb4NbOy8C1sJ6cjpJ5qqerpbSrmauvmpinn6Osfr3Fu8m4zsDBuq+gmo2VlIGCgHh9SX18dH9xdnSAVoSMkI+Tk5CNiI2LlYuPj32Bg3hwdW16d3iKkZGZqbS1s7mwubmouKmsrcDoirLDvKuxucjHwMrKrsbHvKe6trK6vczO3dzf59TP0ra1hKieoaCKtrSzvbamqq+llJylsLO6wbm4xHzNwr+zuaichneTipCKgoSJgI2FfXt/goKOgpKSk56hjZNijYaTmYyUhX9neXlJd25zcoGQkZ2ntq6wsry0wK+4ubzD9JC2tLm1srewtLzEvsCshrS2qa7CtLW1vcmf49bVys3StKivoKOsra6yvrnBq6qns5+ln66tp7qvu8PDysS/urSwo5yRjpickWOCioVblYSEhYyFW4eQiZOfmpqZjpGQiomRjIiLiHt6dHd6bXxue5mWma2+tKrAorvAv7jGzLboj4u2qrGpp7Gsq7G2paOsgrSkt7/CvsLF09jb39HGytLAsaamraq1rr/Jxra9s7WvpaulsKqys5O8w728ycTIu6GXl4qMk5qdmZeUipKXiI6bjo2ImJiPno2Kj5qeno+BiIWBgIeIgnh4d2lscXqIkpmbqayvs73LvLXDyLvAx/eZvbuxpKGkrpyogrOypLSxsLS6vbmQxNPd097a2NjHyci5pq+nvbK3xMvBysDAtrW4p6yzsLmuvL3Gs7q8vcSxrrC4n6Kccqubo6Kmo7WIoJaUj52Wm5Scm5aakJWFio2NhXmCfnJwcmZuaWZycoOAlZairsO+z9LGx8fHu7rR+JvBwrSso6mdhpumrKixrJ2ru663vcbK3tXn3NnX087Px7C0tq6vusW/zsfSxcHDtLqytra+v8C9xMy9jbTBu7q5q5OlppOksaWurbGrxJWinJymlY2Mk56ZoYWMi4OEhIt3fnl0amplaXBkUGBdcnh/kp2/w5ie0dbUxsDGxdTvpcK+v62rlpaYla2al5SFpKGsvLW3xI7L0drY3N3S1tTCwL66s7bHz5jc3dHVysu0xsm1urrIuLC2vrKnr8G+ta3blaeysbKnta6asa+bpaixtaahX5yZj4iZdIyLiYOGeYVvamdjXlJiWVxcVGhwc4uaqqq9wNHa0dDSwtrgyOSjycCvq7CTrYimclVrhI6TpKe5t8PPxsrZ0djf5N/bys28tb21x8rN4NfS0pzVxsi9zbu4vci9qKy6p7WtsI6tureVqLa8t7a4r7i6xairprOvq6GjlZOWhpdtfYSBh4Z8cXRnYV0vS1RUUkNWZGpvimCduLrGst3NwsHc1szRo8i/tbanubF/a15pcHB4kZukusG0yMzM2NXY093f5d3YxLDEwMO+0Mrg2tfW0NrVvMLtvrjMw8K8uLaypK+0sq2bvLGtrLS6q66qscXSqLOvua6kmqWinJV9lFBnaW1yanVqYmVXU0pPQEZOR1RZY3t5l6e1xNDY4tHQ1dOytr6vtJ2ww72kfWdzcG9BbHJ3iJ2Qpqqmnbe2t8CGwMnKzLeVt7G1try8y9PX4MnEuIit1c2TqKSlXZiQm4m0ur29sLW5tKCToKOOnJSXsbyKlamNooGJjIV5dWF+PFhZTEZQUERHV0pIHEw5Rz44OVNFYGd1jqOZuLnSy8zT497g1cnX49+0i5WOfU9vZG16hY2frrLEysnC0tzk4+TN1+Pf08/Sw7e3vszPzNTY2dTQ1Pj4ttDDzMPKucGsgrCotrm7st27sLTAucC5uMr0poq8w7uwsq6qq5mTqmJ6YnJqcHJyZnFaSkRIRUpDUE9YcnOGjaGns8TG5Orc1d3N2tDT09yTrpmsn46Og2+AhIWEjKOqwcCUsrTN19fYjcXTzc/XzsK0v8fSwcbL4eLU0MfxoqDOzLq7ubWvs6WwrK+sqq6v2pCqs6qqfLbAwNGDuae0qKiopYunlIywWm5Ye3N4c3ZkaFxSYk9OSkxVI1tbdIGTkau5vb7R2tnSxdnd1MnWy7W4qKGYnI+Le4RhkIqVna+mq628sr/Iw7zIutHRzcnCusnAz9jIxdPT3d347bucwsvKyr64t8K8tqKsqp5wrLGRp7GppLGuuY/CkautraCmeKKorp6ghrRcejuDS3lzen1tX2RcWl5VTF5mYGpxfY2Zm3Cst87T1dfR1Nzb0bHKv7Oso6qQiJCFjmiKiJ2epJyprrGw09C6u8al1M3PrrzOxL7O2N7Q2Znn9Mlxnr7N3M3XxcbNwrm6qqafnKmezKKouKacqbi5s8mUsq+qrKmrmqGgqKKSqGKNeop+fYF/i2xhaGNibF9ba29ranBrfoKToKyrtcDG2tbQz8bQv8e4tqKinZqhmJCYlJKUoKebnZ+erM+qs7+yr4PEycTLxsDH1cvT09PXx8Osm7a5y8bZ4ajEw7a2uLWipKirr6XPirS1n6eprqOtuJymp6uaoqqll5ybn7Nqfopsm419eX+CdG5taGBhWl1rZFx3gIJ8e5OprKq0v8fGx7rLx8zOx7iurayjp7Cmm5eYk4yaqJqnqKenwlK5urirlcK7tcvHys7a1dTV1czDwLG8uLvS5tDEvrG4v5KloaSjjq+st6iJqbavlZ+gq6ynn6GQmZ+YpKKfmJ+Qt2CJjHyVk46IiId+bGtrb2tjW2xva290g4Rxj52mrqy1xs++vc3Eybu+urWhq6hhnp2Zl6CekJKaj46Xk5KDmJadpqOTsLC7wMzIyt7Sys/GyL/AvMHE29aywL7CuK65sKSmpqakrJ+gw6qqsptdoaWUo7mfmZKel5Oblnubo42xaIyRcZSOkIKNjHyEdm5zdWZzb3h6e4KHfHZ2j5alqrvHwcbMxMC+rrK/u7OoqJigpZ2gnpKflp6NhoSQk2GMk5SgmJGfnrXBv9bO187SzMrFtby8tbusq8jMyb67uay9d6Wfm52ilI+4kqGkpKqenqGfjJ6jn5uLlKial5Waka1rj5Vklp2Qlo+Eh42Adm15eoF5d4OKd3F/gHN+iq2ntr27v7nKwryzurepn5+hoZ6WoJ+aoZGeloWJibSSjJOYjZOakpuppcG7xMnWycfOwcW5tcLMvsa9k8LEuLXAvbm0rJqYpqSTkZKroZ+klqGZmqyMl5WRj4aZUI+gn5CVbpyQl3iXhY+ahpNYiHqEgm9/cnt8gHuGTIKAdHiHqq+qtb29vL7JtbmvvnKTlp6jn6SgmIqSm5l8kGuwlG2RmJiej4yUmZuzqq6yvoPAysvFytm9vq+zpsbBwbnEtra2j6OsnpicoZacmaGYkJOPj5qJooCBjYSTiImOkY+XlLOjl42NbI2Fjo6NmZqJjn52cG9vdoSIe393hX17kZWborG6sre7tMWvtqiyo6mcn5miqZuSn5KMT5WblLVzoJChnqSWk5+Unqqsure1usF0ubq2w7izxMO/x73Ivbuxs66ttKirnpienZGZn3uYlZOVb5F8g4qNk4aKg4hYnZakvHSNjpJyjoeMlptblJCKjHt2eHB3gH6FfIJ+i5WRqKiqra7CwMapwbW0sKmtsKaXoqqsqpyklpKRopm9eKOko6WvmqSXk5eLmLKobbe2tbm5vLuyta2zwL27use2urayqamusaanp62ajpyamZqRkIuViXaQkY6KhoyRjouXn6G6g5COmHeTfImGUpuVlY1Hj3yBcHNvgnWFjJGWk6OcsrO1wLW9p7SsqqyvqLKmq2qkm5yVk5ySi5WerX+SmFyboKeonqKZl5+WnKewn6KvqLa8t7y7ssO4wb/IxMGsrKemsIOloKWnnaaoqJ6hmY6LlZaHhZGHi4qLhYeNkJCOja15kI+Oe5iHkJCOjIWIgY6Hhnd2fXeBdoaUkZagorGxsa+/s7u3sK22u7axtKalpKeTkp6blZCPjZ+OgY2ftYicnqOnlpGWqpqTo5Wfl5ywqrO0vMC2vrvCxsG+u6+8u6SanKCgsat9na6ZmXSZmZqclo2AiYmLl42Hj5KJmo+MoHmTd4Ruh4OJnJmHh4qFi32PfnB5eoVzgpycZqCwq7mysomyrLeup7O8rLK6s62lqpubkpacmJKMlZiamp2ch5ucnZKikZeYdZOTfI6Gipayrny/yMHDxLq4xbuyrLassqeytYO0rKyos6OdkI+WhIZ9jomNgZGEioCBipWTmp99gZeHXWiZkZmUiJCQYomMiHt5cnWEcnqOoKGAoq63t663t7K8w7qyrbywraezsbOonJqtnZSPkpiUnqK9sH2gl5qVnmiUm5uKho2AiI2QlqW9wsvOz9TIvb3GubqqrrmyurSevqi6s7C0qZ+aloKJiZWNmIaIiZCKUJOEkJWXnpCMiZCFd52NlJOSkJmdlFp7e3d7b3h6hoqRkaGdhLqyuLautXm+t6u4r7C6r6ivuKmgp5ulmaCVmpmbmY5qcqSYi5OVlX2LlJmVg4SAgYiPo7S7vMTB0tOluMHCsbCwsbmuu7e9vLm0taiooZuPhZOYi5eShZCFhIyVh5mBkp+Ym5qam4l1nZCOkZCMjZOXlmx5f3pxgXuFjJWopaWuurHFrresrb20rbW9sbCxuau6ra6om5SUmZ9sm6DXYoubn46Cg35+iImRinWPhYWOjpqap6mzxLm/ys+/xMKvuLrTssq1tr7AvrCyo5idjY6HlLCHj4uMjouHiYWXlJmdlJalo56hmnmWkI6TTJlSipOWk4x6f3+Lho6Wlq2lrbLBxqzFs6SwtrqtsLu6vLq1xLuioqacoJSdnJWVj8NrXJiUiY2ElISHgY2UlpKam5Oap6Owr8G9vr/OxL++vdfdubiYs7S4wbvCtq2vqqSfkIuKsIJSnZyPipGKi4uRmYuXnpeXlJ2UhZ+Nk5CQi4uEh4mJhHN5b4N8lYycqJ20xbOiobaoq7i6tK2wr7e4wdPLoaOeoKmbjoydkJzIlnJnmY6GiJKWh4l8i46jmI6XZKi5pqe6wr++x5ba0dniroyRr7e2vrm1wL+9saGlsZmRho9wU5OfooyLkp2WhIyQkZyTko+QlqCPqaOUmomPjoZ/f3ptb214gH6Ej5mdnKeslJ2yqbF0qcCvqLCsqLm2qoKtoaehkpqMYJqWnZtjlo2UjI2GfXZ4g3iAlpqhmpSkna6qqra8uK7R2rCekpOWsK+ytMOjs8S9w7/AtbGvn5yYl52Sh5yOi5GIkKGbipGamJulkpmdqYeknZ2LjZCHc39uenBufHmIg4yXj59eo52foKWqsqu1tbilra7OwqazqqexuayWipBojIyYl52Og4SJen9vLXJ9foOUkpOgopqbn6qorqSgo3mtn7auhq28sa2wx4e6wMzPwcjHt6KkdJO7cH1/kI6Ej4aVoZqan5KjcZiTe2WlfbCqnZKEg3Rpa3FNdHJ3do2GjZSSmqGgkpmkrpmmsrKqr6DRmMmGirexr6dwo6GZipCZm5WWlZSFhYaJfHljZ3dug5Gnp6KvnK+xq5idnKGYnqaorLKru7u3vMLIzc7GysbEzMOwrqGclrdoi4aAjYiHmJCXm3aei5WpmG6ks6NysKOliYZ7amtlYWRxfH6NRIyNkZOhpZyZmp6cp6qkoZ+oz6uJYrBsuLnCtK6wp5qPjozAo52ij42SlYiBf2ZpV4F2l5ihr7S0saWdmpqkpKWep62zsbivr8G5v9HX0tLEyMTNx7ucoJhdsGqVh4OKjJaYk4mSn42UkZ2pn52uo3qcsKiPinprbGFSY2p9ipGPkZaRopyro5qTkp+fqqiem5bMja+xsrG7wMC6bbORoJ+hwsWGppaRlo6Aj3mBe3hdf3+WnqiuqKqrrW2UlZ6Xn52Tnqqmsbu0v76+usXHmNDGv7/MtJWtopGxbI6Sko6MjpqLlZGdj5Sco5iVp7Okf6Gunp6LhW1ib2VwbneCgY93iomYXZmZm2CRnaBroZ6WmoWpq4i6ur+6wLW1urLAv6e8g4GqhZWXjYqLhoCMelFig51sn6CuhZmjlpyZlZminZ6fo6iywLm8osuzicLRy77Cyb22uLqyoYGgmpKXhoqGh5GTj5OdlqCpnqKpsqCSpaihm4x7eW1nZmNyZmh5gHyIkpaSi5qMWpOWmZaWk42RlqeptK+4x8DBur/t2cKXqq+XtK+hm5CWkIR9i4d9XY+Xo6eeoKGloKGZjZOTiY6UkJ99sai1vcPHys/B28/R087Ft7a+uL7AopyajI+NfouFjZWJj4+anqGno6WepoSfqqWdmHtydmJpY3FuR2+Bh4aJl46UmZqblKGblI6sX0iFm6OjpcXMysrK+MmhrtDFnb+0sKijl5qGkJOOiYJsp6CfppuOoZahoYuLiJOQjo6ZnrKxp7XJxsLD1tWnwtbf4t+6u7i22byiqZaZg4Fzf4+FkoiNkqirqJ6xm5qSfqSdop2SfXVscm91dXdrcXh+hpaekJacrJOWjJyYxIl2c4CYiLawx77A0+6nr9TK1MvFv7urs62XjImJkY6MkH6aoJidpaChmaafi4KPhXN8goeLlqmrtMzFg8XPyr7MysrLucPHwLnslLKyqZuDg3Z9hn+KnWKkqqykoqWXnZJ9l6GXiYF5dnNpbztoYGhwfHd+kIqTlJqakpGRkp9lV2ZKflSlsr3Ku9CuscnFyNnW1NrAtLmuoo+MgZeej6CjhaWdqJmZoamep5mMjIR+bXpzeoGSnrCzv8C6r8nP1s/U2s3V0821uMK+r6KtlYyHdWt0h4qdrKqmdaaFoJ+ZmoKYlY57hp6EcG1taGxVbnBkenx7jo+Tnp+hpamaYH9nY3J0jZyrwb3M0Nja0NTd4d3TysDAv6+qmJKMj46ilqWNr6+kraCgnJ+hpIyAjINzaX16jJWns8bZyMzKyM7V2dXI0sHDycS/o7a1rKaWinx0aniSnJuqqbKzraiajoqBcoCTi395o2hyk2FlYGRfPmJ8gH1WmJCPo7i4hG1odClQX2Jgjaqus8POtL7BwdaX0czKxcG3sKqdjqSXj5KUnpCWkJKfk3lkd5aEiHZxcGlUZx6Tka+Sj7q/wtTby8vLzcLNxLrN0sS+p5+pjpVtWmN/jpuboZWfl56VmWR+a1BuZ29Fc5pblKN6NWN2XltlQk5rfnVvfXmcyF53hHttXk96glunurjC2trc6ebo4tzc2sq/w7iloZ2cmpKJlJKYoq+5p7aup6KdqZyfiIaFgoiKg4yDpaq/v8zBv8bI05bNxc29j8LQ09HMy8i7r5N+c3xTi5CQl5h3trSxoaKVk3mKhJq1lWWHaWBldHllaF1yfYSRkaGgr86keYl9cnBoRGxuk6OjtrzC1dvP0NPL1dneysW8kKOjnY6SkZuVZ6CXm6efpKednpGQl4t9e2hgW1x1iJalobHEu8vJvMvayMvAwc/KycrT1Me7trmbinpveHqLjJ+bmJqqpbeUkbael4C4jnJWYYJ/f3x2XW96YmJwbziLmqfTmHiZiIB4bnZZdHGFsaitwcjHzMrVx9PO0M7PuLmuaZKAmJV9io6Yop2cnKipmpOQmJ6gkU9+bHJ9fXaUnKywv8vS1cTFl87Px72bws/Dys3N0c7BrKWWjjyDjZubppq4w8DKeamccV1ZfWNneXx+hH9xdnZ1Z3Rxbm6Ago6KnMiDm5WLfW5laU51boSvr77HwsfJws3R08Omv8m0tqafn4mOkpSPkqmgmoaam56cZJGFjJ+YjoNyfXyKko+rq8DHx8jX1L3N1szNybbOyNK9zr/Ry8fBppqGd4WYpK/DppSGfYmumH17bnp5bml4fHmCcnx4fGlja3h8f4CQjI+9mnyWjYt+dF9hTW5sgaS0rLu/yszJwszBvsO4vsG4sJ2TkJSWk5KSlJWcnZNmj4qZiIyQjZSPgXKGhpKYkqGzuM/Lx9CsxMnYzc7JzM3Ey8fHytPGz76xqZ+Vi6Slk3yso6+pobOChn9rZ2ZjZ3Brentyd357Znd4foGNkoxpisBrkJF/gHN2ZmVPcoCHa6K4xcbDwb3CyMK4wrO9sryrqJmQkYmMjIeLmKGck5eOjoyNjpWHf32AhHyKk5OdnrW/7NHPwMbH0NjKx8jMy8nRz9XLx9DJxb2ynZeYpp6noqymtKjDpEuSf25UVmhpZGVzcW1zg3N1hIeMh5Camo/HdouOgnl8c3x2Zkh6eYiVqLe7zMvHwbzGxriuqaSsqKalm4qIhX6Hg5CGlY+YlI2KlZKRjIN+fYp7ipKNi5iorbz3u8nQ0tLHxsDJvrrE0dja2cjE08zGu7SyrKWrpLGypbm8y6aGlYR1Y1NZaVhec3JubXaEg4KElYqIYJeQkcNhi4J/e3V4VGlqbImCl6CursLTz7u/u7u9uaujmqelm6SZkImKh3FTi4Z9g5CRioKNioyBdX+EfIqMjIiLjrGv9a7V1cDI0MvMx63VxtjUz9fN1srSmMPHw7ill6q6vbGntNDJaZqUcGVYXVxlYmBfcG5ugYCCfomWnZugj6GcaYOFiZOHgnJ4b2xwg46ZtLq0wdPCvpS5vLurp5uco6acl4+GgYCDVnR+g312inl8eIZ7h3V/d3R5fHlPe5Cbrrz1tNrUx8bQwozEsdLEztrM0dLZ1tPI0M6/ubS2vcHAuavGtniilIhtVVpWU1pUVmdvanZ9iIKQmJedoquZrL6Zio2RlJGKe21nUFuHiKi0v7nC1snTwcGBlp2bonSZnI2Jh5eKiXyGfGtwZm5+VWRndX99goiBcm9seHyCgY2ks/Ox0dDCysTPwcyx2cXK3dKm5Ofa2sPEy9HOvL20usy9t8qXrZyMh25mXU9WUmVsZGV7f4GNn6OtpaWmr6nkl6Wfmq6Nj4t8d3duboqLobe9t8nHxM/NwMHRuauvpamemY6Kio5+e3R0cWJoaWtlc3Jmam1vfGxxb2xfbHV2j6XilsvIzsnO0MvBzKfKxMvj3tHg5trk2M3GysHDu7vDzMW3q7WkjY52YWBUVlFXX257eImKmJierbSzvcXGwbOhsbazq6GSjYmCg35vnJmXoba3y8jN08bq3MKouLCtqKCgjJSRilltU19sNmFmYWVwY2BgbGVlZWpZVFhXaW2Kp+KIx8vK1cvIwr+9rMjI09zh39zp683bq9LMx8W6uZXFxsGypKWEfmpkUVdRUV5tfH2CmI+fqrS7ucnDxsfRv7q5x76wraiinZl/gnienqmss73Cy8Dt6rubkK68t6qNqZyemYGIcHJeaV9jWV1ZYFhbJVJlYl1SWFVVSVFiYnij05G7w9TOo9PH08W20M3a4t7T5ODe3dzi0crSwcHByL/CvrKUc4pxbmVmYlxgZmBreI2ZpmSqt7XD0MnR1cjJv7jMt8K5sKKhn46EYqGqq6y/0c7Ixr+lp7WntbCquLOsppWQiHhuLXJoUVc9R1VGPk5NUVJNUFNLS1dVSllYfMiJts7Q09LT0tHFyMPo0s3Q1djo7bba09XX0MDGxsG7t7Cvmo52f3JdZGdUUFMiaXF7gJSvsqW9v9bV0NXvzsrO0sbGxLzIsqqYoY91o6WotrbO0MjQwsbLt7i4sqypqaeqpJSMeHtwcmJebz42Qjs+QE4+QEpERzZDP0M6TF1xuoK+v8jRw97a2tfMsdjT2ePi4Ovx4+Td7fPq1t7RvsKIuaehg3RtZjhpX2hoSmNbR4OZnLWqrMXe3dTv1MTSzLGy0MHAwL65sKqQlk2cqauuu8fN1c/MzcXGwZ6wu7aypahzmox7bXN3aIxULhxBPTk/Qjo4O0k+NT06MjxBTXakk77Byc/DzODYzsm/zcvb29ni6+zf5NrazNG+1Ly4t8CxqZ2LfHhqWGFgZml0cXNyk5msp7WyycG4yrvZztnZ19LDybC0yb+mmI+ddKugsrq9y87Sy8DRwLy9rq+0qbKkdZ2PiX5hZl14QzJTRkRPOz1FNTxLREY2SUBDPEBVf3aiq8jAwdHb1NHVz7fW0eHo3OWt2+LY3dzf2tjYwsy9wbufnYx+cmomamhkbnN8eHePobSbtLfL1cXHy9jV0cnPx7m6wcK9ua+wp5F6q6apu8HOv8rJyc3Gnr+ooq2nqZ6el4+dnot8Ynk+YFteWFxQRTREUE5RS0dRUT8+T2KJlamxwMHQ29vO0tfNvNzV2enn2NTR1dbWyMjDvsPHzsq/spucpoWCbmhteXZscYSBg5Kkrry3xKmp1MHT1NXOx8K8ub/PvbmBwK6xm5K3qre2zMTJ4rzQw721tLCxp52omXGlqHxsb3hTNU9jY1xoY1wkUEhNW1NfVklFVk1idHmXrbiNvcfczNnNz9K32djf2dPS3dve28vQ0KDD083Hwsa/pLalnZOAeX52RnF5g4WNfqSvtMPEwcDHwsLOzsDGy8K7v8jIw7i2wbGppr22trrJz+Siu8DAsa2boqqgla+2rHZliXx5m0VgMFdkW2loWl9kV11tZ11sU1VNV2t7iaGtvMrRz9Ld0dHT0brm1s/KydfMxMzZ1cLEvsrDxs3HwrS2tsHHgpKHg0t/gHp9kJGaqa+vvLmwu4fDubabtrvPwb/Bwbm+wsu9ubegybXAucO4uqu9s6+5oZaVhaiwfVxqgqeDeZhfaG9cW2VqYmFoamlwdXB0dWhhaGo1cIaLpazwzNXI3NfWz9HUudW12M3QxsfR163NusTDxMK6vLuOtLK2utiTn5OIjHyIgIWQY66qv8G2lbe5v7Ktqra2tcS5vry/ys7KwcDJxaPFwMS9vcO4xbOvp62ljp2Eel55gpuucXl3lGR1cWVKcGNxaXx2e36BdHtwanZxbmc0kJXP39Cq2tDPyMPL1NjE2djT3ce9w87Ozre1vsC1sbmstrzGv7fogqmzp42Dg3+JjZWfsLnHwb24utetoqegp6e3wsC9wL3IxZfBw9bKldTBw8W/mbC7taamoY+Ffm5+hbCQdF9ofJZibHZseXJ2c3R7d4KIiXyFgoKAf3V+b32R1rWNpcnO09bM1tre2MbhztPLyrjIv8nJxbmqrKSqqLGvw7qzuvGmybuqqJ2KjpyimKS3xcnIycbZsIyrmZCbmrG4xcO6xLbCvsfHucynx7qpz723r6GsnqSTfnpzYGVvnDladnRzcFh8cYB/fHmDg0h6gIqLjYyUjoWEiIB3iMLTh8HMz8rd09vO08/S3dfT0tfLvsjDvL2sr6mtnYyTnKnDt6/ql73Iv6+qrqCin7CkpK7Dx7nP1uGkqKSNi4iUmbm7wL/Cr7a4y8fDvrHSxcjHt7SyoaOhhoZ9dXBdaV5lUGpzc3ZwfH9/e3+Cfo6LhYZRmZOHl5GRiomPmpmoZ36rxM3AztTa2tLQ2dDe2MjHwb/BvrLAtamjl5OUmZWfoK/AteeXuMW/uLi4opmraraus7vE27zBtpammoSHgZOWqLq7vMOyn8XFv8nMs8y8zcLGs62ol5J7d3NrbWBWZIJpYml8f3NxfYB9hIGEiYyKkZahoJCOnodsjIyHYG9jpHWht8a+zazS19LZzcfIx7u+uLy4rql6lY+Sk5WNkaGml7PA5ZC7vr2+urOpoKOHurq3v9vAo7KUsZaPhYWMjI+ssq26sr/Ex8XGvcevzMC3oLuzgqeOhXxiam5iUVBbiDhiaXFqe3V6hIKKgIWOkI2Ql6CgnpSOX4mUjo19jaGftLjDvsPMnsfC0NXGz8jCvcXDxMS+uKemkIOBiYCPmI2aoOCLt7+8wbS6sa6stLnEkLvAwaPNpqWel0mJiIOZnp2GsrK2u7y8wYrEiqTJtrKSo5GLioWLe1liYl5cUUd4MmFedol7fHhYeXiJloiRkKGVp6WtpJmXioyUkZqYop2krMC8u7/IwMPIxcPIzcnLvsLCvMSrrJuRhXx6fX19jEuW04++t7iwtrvCt8i+vcPDvq25rc6ZpqCLjoiFjZaWorG8vbjC0MW/tMe/nMOzt7OjmYiIhHeThn12SGVLS1pWZm5uTIF7hYCFgY+djoeZoJqfp6aspJiVmI5WoI2iqaa4tLusr7i6tb29xb/DycK4vb69u7Celp2DhIB5b3uBZIe+g7S0r7G2ksaBwcGxx6yosKu9iZ6cjJmQmYqXpp6gsLaQtLS7u7W7ureSqKuuvrScrXaUdGVDNiklQUyAOFBkMXx7d4OMgYWVjpGMhpyVm6GjtrWtppmXf36lhZaYqqKmqJ2hp7a2wrnGvbW9xMnCtraurp+Zj4aHcm93eH96p2KJobC1t6m4xL/HyriskaSil655fICGi6GckpqnrKCqsrSpurC+sr2vpIR5oZ2kjHiDZXBPZV1YTkFJQVUfU1hFbXCGe4SEjJaFg5CNkJeinrOssbCrpZuHoHSKkJyZmZqZlpmajry3sbm7u8jGwLa6ua6kqZONioU9bWtqdn+YXY+SnKyprL7DucbBpqKbpZSdd4luiouTnKKYo6iqqKOnrrKxu7C6u66dqaitpZmQjoBbUV1LQSw4PC8pViE4Qlhhalpge3x7hHBiZXiCfYmFjqCah5uDhHyRZWt+e3V8fHmKcn2UiqSSnI+xtKeaoJOctKOglIOKgXpfVHZ3dmh8gGRweJWOlqKls6uGiJSOnXGLe3x9mJqTnoabm5CKmpedoJiWcp2TlJOYqZmZko+FiYZ8bm5nVV1bS0VmQ18rYnF7goKYm5qLlXuIjZ1Xn2Sis7KxrZ+gpbOBk5WQop+ep66nsbSyuLzNxL3HurWxv8Cqs5mRgoqDc3J3e3N+g5GNipWcobKuu7Snv7+VsqOWilGBhYWFiJuVdqWltLGut8DJhcHIwry6r6Sbm5qUj4h8eC1hWFhWYElQUlBMZ2tvcXl1fYWMj4CXkYeZkaGUpaqbpp2PXZOXoXyVi5SPlZ6korS4u7W6urnFvcu8v8XFubO0nZaSaI6LhIeAcn2Ee4SempWwv7q6sZ/ItL2yrpWMkHmKhoOImKmvmp2gnaixt5a3u72yuZKts6ipnYaAeHNxa1taV1BiTFhRXF5gYm97h4uIg5uHkoWKlZWTn5aRlKaWlZCUl6h/lpShoaCotaa4tba6wJ67t7S5y8XFvc63u664qqqVkpaZxuKyjYGSk5KfprS4ubu9pdHDwraypp6ZiJGYnJ6loqhvn5uvsqazsnW6tLS2q7Wxq6uXkH+Ic2NTVltaX2dXXVVbZG52cIyThHiIj5KVhWpcno6WnZKQjpWWk42Xp4uVnaauo6rBtca0urPDx8S8tsi+y8nN08LCv6euuqSc2pyGdXZ2lpiOkainv8LQy9TD1szBx7exrJ2emKOvppO5vKqngqiroa2nqaq4rcHBu627spiEi35tVmBcU1laWVZYUlleMH9+fYqSjpeKi5aKQomNjZFwg42Hi4mBhYuVjJSZp62vs7DBuMHFvrq9yMu2yszDycfFy8C+n7O+3uGtfYapppmllp+fobK3y8vZvrvcz8DDvbCyqa2jqpq0t7Gzu7m44bKtr6ems6/HuKGps7mwlo+DbltaWFpdZlphW1ZOWl5vgoKNi5KYnImGg4tMioeNiIWCgoSDd354iK2gm6qoqqGso6+2uc6/m8rHv8XGz8TCwMvIzMC3tem2inuzs46rrbGjn7uhq7bQz9nOsNnOw8S/tq29qKyx5uTDsrbh6NCZnaujr6vHxLCdqWeoqa2ckoF4YGJdW1lpYWdaU1xgbXSFe4WTjY+HiIiMiH+RgH2BfHhsd2Z1eHN9kJKblJqkp6WtrLG9t8TCxbrEwMPFy73Ay8zMw8Xww5m1wLO+usC1s8i7b52yutPb4d7M39LJ0rvAsrq25/OcmbyboaWprISsp5masbuQlKCfopytp5WAdHBtZVlSWnNpal9fWzt7fIGEjZWThYZ9g4h3goeBeWB2XT1dbXd7end5jIxVmJ6ppKOnqqy3s7e7rbiuvMHFxczCxsfn3aHDqMTEwr/Gyrq7y4mdt8vIz9LS5srj1M3ZwuXZ1b6Umsq+xLPCwcrHyLynmIuagKifnKCPnpyRk4Z1eWBdXVtlfntpdnJrcYGFgH6Nj4eKhHt9enx+g4x0cWtlW11YNXZ4eH2DbpSOmJ2mpJimr7KxrLJztK+uwrO1u77A0KulwM/LycHFwMa74NyLo6a1xsTTzNHj1ubk2NfpwaehmsnFvcnIv8TRxczEkbOjnqKsl6OXnJW6tLmlno6La25wg4iAenOEi39jjoeQgIKTiJSCe3drfn2LenxraV5WTVJecGVzfoKKjouWmZacm5miorKwp6SepquwsaustbC4qLu3ycPKvce909CzmmCqt7fIpNHc0+HH7NjZ0bydwsTCwMG9wMTFzcnAtrK4v8i0p4qPlqOgsH2CcHFqgGt5homVkI6IjZCLiZCVjYV+inyFg4R6eXF6bn5eZW1iXE1PTlcwbG+AgHqMjY6NlZGTlKGhoY2fopSgpaWgnXSrqq2wtLvHy8PAx8Krqqa1uMC2t8TM29fgl73b5NDGyMPHy8m/ysXOzcfQzMXJus22payYpqR/t7l+lomJiJSOjYmglZiiq4aem5GWmpONi4GDe1iKcnx3bHZobFlfaV1gVE5OT2ZtfHV8eYWYlJSOm5ibnZ6nn6SOjJOMmZqrqqGuobm7usbMwJvBxbzEwLnLtbe9ytTa4N7nxuPrusLD1MLNuse2yL7Ewca7tsbTxb67qrvDopWCjpaTlJCPk5CWnKijrZ+lraaam5OaloqTkYJ+e3xsbFxgVHBcVlgtTk5HUUtQVWVwan6EhI2SX5aIkJqPnqGemoiBiYWKkJSVoJySp7a0vsXIx8vOvLvIwL/FxMi80cri4+TA4tvZw87QzMfSzMW4y9LOz8K3vsrIz7q3q5iimpWKk4SDkIiVmqeep6OurrCttKyloJWTjZONdHhxXmZSHEhQP09KS0pOTktQRlFfYXF3g4CJiYyGioqIlpaMm5ZNiHV8hoyNfIKOj4dlqbGvu8/Jz8y+gri7u8fNyrrCzdXa1b6x0NvIy8nEzr3SzLvAqsvEwMLN0trR0saDvamOkYSLgYONiJeUoHSkq7K1t7ewsKynpJCRj4Z1a2JpY1hPbUZJTkJFS0hGHEBBUSlcamdvg4J5f5GEjZGQjZeSl352d29zdXJ3enyFi46jqcG+z8nKxMHCxL3GxL/Px9XS4eXgytzf1NLK0crR0Ni/t8zLvLrFvs7GycnQycG2n5+XhH1zgZONgJusn5aftaqooq60oaKTm6KSc2JcX15dT0k+Hy84Qk1CRTo8PUtGTWRmb3FufnGAfo+bk6Scm45TgXx2eG55cXKHk4t6iJSqtbq/wsOmxry+xry+xcrS2J/e7OXr4dPfy9DczcrUyL6/fsK5vbSzysfFxL+2wbOtp5iUineKjpOMnJ2epqGrqqesrImvp5eZoIRtbGNbVF4cej5ASEhIT0tERUQ+P09UXmlsbW59fH2Fg46wnI+Shm59P3ZnaXNiMGx0boSLl5+nwHrAwcDGxce8v7+9wNKW4t7n4PHst93U1o/FwsrGvrW7wMW3xbzBycvDy72/qqKjk4iMeYeOj46KkKGlpJ6hnKWKqquIlZGcfnkvZmc7TH5HM0pLUVJFTkg/SEpUVV9tc2p1dX+RgpKQi6qDlIWGgnd6XVRUZVtra3Z9iI6Lo6yvt7axwcXJycS7wLO1xc3R1N/o+N3Q29fJwMXPzNLBvcPJysXHwMfNyMzOwbWsopqHh3hufXiFj2GRk6mspq2qpKurn56jlZqRdnRlXVhcjDRiWl9YXWRaYFhbYWJbZ3ZyY257fn6OjoJ8iHOHgI1XTGdqXFllZnR9eIiFmZensLu1xLPEtLKurqrC39i5wvPT9dvh0+DQ2tbHy8rCy8C7vMzEuL3Jyc/Hy429xHmjj492eGluZ2x3j4+TmJmiqKasoqegnKKYooBpampjVY4/ZWVucmphY2Rwem9nZ19ra3Vneol9hHuAhMSEjo5+kIJ4YmBhVV1fcnuKjpScpJyqrbe5wLGRqKqhpqqnoqrHz6/CuePk4NjKysrFuLnDw6zIucG1vszFx8bJw6G6q6CPfEpzV11nc2+GhZuVnKSqrqyjo56jppuKfXd0a1xqg1dvcW57aWdwa25tbG93fG95g3uCZoOEipSVhGOcloGJc3BTWEZYXmAndJCfmKCsqai2srW4tbartqWpr6q0tKy9usXO0M/Zy8jBvMO1v7u9u7nIusW+vcq/vZvGxLaumZKFbVlPUl1db3KJko2Rn5dxp7Cqqp+jkYOCR21vZGZMenZ9bGt9b3N/dHV1fYSAhoqFi4ePi5GPpJjJjJiUjX99UkooPkdWWmmGl5aeq6W2r7K6tsK6trm8tqmcoJ6an7CtvMTDwcTHv7+0u7bCsre+t7yNx6y9u7qpwrmwq6GdjX5mYUpPT1tvbnyHjpejpqOeprersKuglVd4b21kaXaCdHt4hYCAf4WDhHiNio+NjZaMmZWYipGQ0mGQkpZlg2xaHEg6Qk1ibIJmoqWiq660wsLBsryIqa+xpHWjlqamm6ayu7W7usO5tqi0ub6wssTCxLvGwMbPj9DEv7SwpGmcb2VaTUsdW2s3fIaHm3ifqqeprbq1o5mRjolzbGlib4CIi5GPcY5/goKMiHyEiIiTmZWbpJeOj5/bY5uTmoKDe1pYOzAwTE5sf5CXsK2xvbu8vMGqsKurtq11lml3oaGOqLe1taq2q66norGUs7Gyvrm8yMzI1cnD1dnEzbapp516Y0hWWlpidn14h5KZmZyqpa2xvrasoZWShoB2bHF5enuDhYeQjoKQj42VkY+Yk6Olo6SmraSgrNdyq6CZnY5yXUlGNjFEXG59l5yjfbW9tsTBwb/Ar6u2nZyUkZOfoJSUp6Gno6uip6SjprWqsq/Dxb7CwcWgxr/Py8bFta6pondjU1hdZW5qcFCGlJ6kqpqon6aru6uvoWeWhnZ3iYWLgH59fIKNgXuOmY+YnpGln6KysKG4u7DPiJ6jnJiTjX9dHjs7MUJefYKWopqrt7m8x7a/x73Au6Olqp2SUI6blZiWkpWal6Chl6Snp6SzvrbJwsPI6ua9xLzBwrqtn6afg19iXWNscnOEjouVp6ymq6i6s7K+vKWal5+JgYqCgZCLjYuEi4GMgZmVtJyamKiso7CttbXArseSrayfk5WEUFhKPTk+TmFwjY+eqa+yu7XCyMrJy8qwp6abjJCIfGiIgX+OjoWIjZGenpyarqq8vcrv7sDKqbPLw8q7kqujmJeIbGthX3FzhIueppulsbikkLq4s7i5o6Opp5tnioR9gJCPfXWHioaPqLeRqqmwtKqvuK60t661sZycpKaZkYJmXEc/PEZaZ3JckqipvLaPwMzQkvHMwqesqp6TfoN2hIN7eXh4d1d5gImKkJqhsbS1+MesqtbJocXMwry+qamgloR4Z2JicnyIk4GlrLC0sKitu7OVvbOos7CvnJ2Wk4ODXmuPeYGKj5yUhI2ztq+yq7TCsYTBsriyx6ajn4x9d2pXRUlNR15jcZKapq+pwMHByMfN+LnGr7GdoJSNenpoe3N0a3F1gYB3jI6LoKupq7akoNTY2cvSz7/Cr4uip5qLhXxnXl91eX1lqampp6assry0rreupLGztq2qoZOciZOGj1OFlJaFe3KZpq6yrbWxvsC+ube8vsXAb5yIjoV4Z1NKUU9QWGh8kJCgrLK9v8TOy9S1xb66ppyPjoR2dmFrXmRoaGVqZ2V/iGKZnqunsMra29nb0cTNvMKzpKCRh3p2cnRnc4KJkZejoamrsq+osrK+uK+xtcOwsK+uppiXj5GObIiAgY5qUpOZrbSntrW2yLvGv7TBv6alnW99amxeY1FOWFZccXqOm6ispq+6wtD41dDOuKqqo5mEhnFraGZcXVhPVGljYXh3YJSip7Ktx9XV3eTdxLu4q7KPoIOOe3Z9ag==';
export const PLAYER_RUIN_BAY=-.5;
let ruinSurface;
export function playerRuinTexture(){
 if(ruinSurface)return ruinSurface;
 const bytes=atob(ruinLuminance),rgba=new Uint8Array(128*128*4);
 for(let i=0;i<bytes.length;i++){
  const n=bytes.charCodeAt(i),j=i*4,w=n/255;
  rgba[j]=n;rgba[j+1]=Math.round(n*(.90+.10*w));rgba[j+2]=Math.round(n*(.77+.23*w));rgba[j+3]=255;
 }
 ruinSurface=new THREE.DataTexture(rgba,128,128,THREE.RGBAFormat,THREE.UnsignedByteType);
 ruinSurface.name='Shared player-house burnt rubble';ruinSurface.wrapS=ruinSurface.wrapT=THREE.RepeatWrapping;
 ruinSurface.colorSpace=THREE.NoColorSpace;ruinSurface.magFilter=THREE.LinearFilter;ruinSurface.minFilter=THREE.LinearMipmapLinearFilter;ruinSurface.generateMipmaps=true;ruinSurface.needsUpdate=true;
 registerRenderOwner(ruinSurface,'buildTexture');
 return ruinSurface;
}
// Reuse the existing bay attribute and single varying. Rest-pose tile
// counts preserve consistent scale across faces and damage deformation.
export function stuffMaterial(signSource=null){
 const m=houseWallMaterial();
 m.onBeforeCompile=shader=>{
  // Borrow the city atlas without owning or uploading it. A sign face
  // samples that atlas INSTEAD of the house surface, never both.
  shader.uniforms.uPlayerRuin={value:playerRuinTexture()};
  if(signSource){
   shader.uniforms.uStuffSigns={value:signSource.map};
   shader.uniforms.uStuffSignHeight={value:signSource.height};
  }
  const signVertex=signSource?`if(bay>=1024. && abs(normal.z)>.9){
    float blade=bay-1024.;
    vMapUv=vec2((mod(blade,32.)*96.+1.+94.*uv.x)/3072.,
      1.-(floor(blade/32.)+207.-206.*uv.y)/uStuffSignHeight);
    vStuffTone=3.+shade;
   }else if(bay>=4. && bay<1024. && normal.z>.9){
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
   }else if(bay> -1. && bay<0.){
    // Reuse static instance transform: consistent surface scale and offset
    // across separate fragments; no new varying or per-instance attribute.
    #ifdef USE_INSTANCING
    vec3 dimensions=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    vec2 faceSize=abs(normal.x)>.5?dimensions.zy:abs(normal.y)>.5?dimensions.xz:dimensions.xy;
    vec3 anchor=instanceMatrix[3].xyz;
    vMapUv=uv*max(vec2(.18),faceSize*.45)+vec2(anchor.x*.173+anchor.y*.137+normal.z*.32,anchor.z*.197-anchor.y*.091+normal.x*.29);
    #else
    vMapUv=uv;
    #endif
    vStuffTone=4.;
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
  shader.fragmentShader='uniform sampler2D uPlayerRuin;\n'+(signSource?'uniform sampler2D uStuffSigns;\n':'')+'varying float vStuffTone;\n'+shader.fragmentShader
   .replace('#include <map_fragment>','if(vStuffTone>=4.){diffuseColor.rgb*=texture2D(uPlayerRuin,vMapUv).rgb;}else{'+(signSource?
    'if(vStuffTone>3.){diffuseColor.rgb*=texture2D(uStuffSigns,vMapUv).rgb;}else{'+surfaceMap+'}':surfaceMap)+'}')
   .replace('#include <lights_fragment_begin>',`if(vStuffTone!=0.&&vStuffTone<4.){
    reflectedLight.indirectDiffuse=diffuseColor.rgb*fract(abs(vStuffTone));
   }else{
    #include <lights_fragment_begin>`)
   .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n}');
 };
 m.customProgramCacheKey=()=>signSource?'stuff-baked-facade-v9-ruin-signs':'stuff-baked-facade-v8-ruin';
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

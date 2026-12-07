import test from 'node:test';
import assert from 'node:assert/strict';
import {meadowGroundTexture} from '../src/grass-field.js';
function referenceGround(size=512){
 const bytes=new Uint8Array(size*size*4);
 const hash=(x,y)=>{let h=Math.imul(x+17,374761393)^Math.imul(y+91,668265263);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295;};
 const noise=(u,v,n)=>{const x=u*n,y=v*n,ix=Math.floor(x),iy=Math.floor(y);let a=x-ix,b=y-iy;a=a*a*(3-2*a);b=b*b*(3-2*b);const m=n-1,h0=hash(ix&m,iy&m),h1=hash((ix+1)&m,iy&m),h2=hash(ix&m,(iy+1)&m),h3=hash((ix+1)&m,(iy+1)&m);return (h0+(h1-h0)*a)*(1-b)+(h2+(h3-h2)*a)*b;};
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x/size,v=y/size,n=noise(u,v,8),clod=noise(u,v,32),grain=noise(u,v,128),speck=hash(x,y);
  const stone=grain>.68&&clod>.48?Math.min(1,(grain-.68)*4):0;
  const fibre=noise(u,v,64)>.70&&speck>.78?.16:0;
  const i=(y*size+x)*4;
  bytes[i]=Math.round(255*Math.min(1,.25+.28*n+.23*clod+.15*grain+.075*speck+.15*stone));
  bytes[i+1]=Math.round(255*Math.min(1,.18+.63*noise(u+.17,v+.31,16)+.15*grain));
  bytes[i+2]=Math.round(255*Math.min(1,stone+fibre));
  bytes[i+3]=255;
 }
 return bytes;
}

test('precomputed lattice reproduces every original ground texture byte',()=>{for(const size of [31,128,512]){const texture=meadowGroundTexture(size);try{assert.deepEqual(texture.image.data,referenceGround(size));}finally{texture.dispose();}}});

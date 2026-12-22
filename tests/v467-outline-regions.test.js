import assert from 'node:assert/strict';
import test from 'node:test';
import {outlineExterior,newlyClosedOutline,outlineNearMask} from '../src/shared/drawing-outline.js';
const w=30,h=20;
const pixels=()=>new Uint8ClampedArray(w*h*4);
function line(a,x,y,u,v){
 const d=Math.max(Math.abs(u-x),Math.abs(v-y));for(let i=0;i<=d;i++){
  const k=d?i/d:0;a[(Math.round(y+(v-y)*k)*w+Math.round(x+(u-x)*k))*4+3]=255;
 }
}
function path(a,points){for(let i=1;i<points.length;i++)line(a,...points[i-1],...points[i]);}
const filled=(r,x,y)=>r.inside[y*w+x];
test('two loops closed before the final point fill only the two faces',()=>{
 const a=pixels(),before=outlineExterior(a,w,h);
 path(a,[[2,2],[2,12],[10,12],[10,4],[2,4],[2,2],[18,2],[18,12],[26,12],[26,4],[18,4],[28,16]]);
 const r=newlyClosedOutline(before,a,w,h);
 assert.equal(filled(r,6,8),1);assert.equal(filled(r,22,8),1);assert.equal(filled(r,14,8),0);assert.equal(filled(r,28,15),0);
});
test('closing a previous stroke at any segment only fills new enclosure; a gap remains unfilled',()=>{
 const a=pixels();path(a,[[3,3],[3,14],[15,14]]);
 const before=outlineExterior(a,w,h);path(a,[[15,14],[15,6],[5,6]]);
 const gap=new Uint8ClampedArray(a);assert.equal(filled(newlyClosedOutline(before,gap,w,h),8,10),0);
 line(a,5,6,3,6);const r=newlyClosedOutline(before,a,w,h);
 assert.equal(filled(r,8,10),1);assert.equal(filled(r,8,4),0);
 const old=outlineExterior(a,w,h);line(a,20,2,28,2);
 assert.equal(newlyClosedOutline(old,a,w,h).count,0);
});
test('hidden-outline proximity does not remove distant open tails',()=>{
 const mask=new Uint8Array(w*h);mask[9*w+10]=1;
 const near=outlineNearMask(mask,w,h,2);
 assert.equal(near[7*w+8],1);assert.equal(near[9*w+7],0);assert.equal(near[12*w+10],0);
});

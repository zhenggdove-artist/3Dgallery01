import test from 'node:test';
import assert from 'node:assert/strict';
import {drawingOutlineEndsMeet,outlineExterior,newlyClosedOutline,SUBPIXEL_OUTLINE_ALPHA} from '../src/shared/drawing-outline.js';
import {normalizePaintedWing} from '../src/shared/custom-wings.js';

test('half-pixel edge alpha is eligible only in thin artwork and open gaps still leak',()=>{
 const w=16,h=16,rgba=new Uint8ClampedArray(w*h*4);
 const put=(x,y,a=64)=>rgba[(y*w+x)*4+3]=a;
 for(let i=3;i<=12;i++){put(i,3);put(i,12);put(3,i);put(12,i);}
 const center=8*w+8,blank=new Uint8ClampedArray(rgba.length);
 const normalBefore=outlineExterior(blank,w,h);
 assert.equal(newlyClosedOutline(normalBefore,rgba,w,h).inside[center],0,'older artwork keeps original alpha threshold');
 const before=outlineExterior(blank,w,h,SUBPIXEL_OUTLINE_ALPHA);
 assert.equal(newlyClosedOutline(before,rgba,w,h,SUBPIXEL_OUTLINE_ALPHA).inside[center],1);
 put(3,7,0);
 assert.equal(newlyClosedOutline(before,rgba,w,h,SUBPIXEL_OUTLINE_ALPHA).inside[center],0,'no artificially closed gap');
 assert.equal(drawingOutlineEndsMeet(.5,0,.5),true);
 assert.equal(drawingOutlineEndsMeet(.75,0,.5),false);
});
test('wing contour and texture half-pixel sizes survive exact server normalization',()=>{
 const points=[[.1,.1],[.7,.1],[.7,.7],[.1,.1]];
 const art={name:'half pixel',tier:3,color:'#ffff00',abilities:['glide'],shape:'freehand',scaleX:1,scaleY:1,impulse:10,gravity:.5,flapMs:300,contours:[{points,tracePoints:points,autoFill:true,color:'#000000',size:.5,closed:true}],strokes:[{tool:'brush',material:'ink',color:'#aabbcc',size:.5,opacity:1,points,afterContours:1}]};
 const saved=normalizePaintedWing(art,'half');
 assert.equal(saved.contours[0].size,.5);assert.equal(saved.strokes[0].size,.5);
 assert.equal(normalizePaintedWing({...art,contours:[{...art.contours[0],size:1}]},'ordinary').contours[0].size,1);
 assert.throws(()=>normalizePaintedWing({...art,contours:[{...art.contours[0],size:.49}]},'invalid'),/Invalid wing contour/);
});

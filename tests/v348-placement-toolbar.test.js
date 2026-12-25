import test from 'node:test';
import assert from 'node:assert/strict';
import {buildToolbarPosition,clampBuildToolbar} from '../src/operation-prompt-layout.js';

test('placement toolbar stays inside viewport and clears consumable slots',()=>{
 for(const [width,height,bw,bh] of [[320,568,304,76],[375,667,359,72],[844,390,390,38],[1280,720,390,38],[1920,1080,390,38]]){
  const box={width:bw,height:bh};
  for(const slot of [{left:width-160,right:width-8,top:height-155,bottom:height-100},{left:8,right:160,top:height-155,bottom:height-100},{left:width/2-76,right:width/2+76,top:height/2-25,bottom:height/2+25}]){
   const p=buildToolbarPosition({width,height},box,[slot]);
   assert.ok(p.x>=8&&p.y>=8&&p.x+bw<=width-8&&p.y+bh<=height-8);
   assert.ok(p.x+bw<=slot.left-8||p.x>=slot.right+8||p.y+bh<=slot.top-8||p.y>=slot.bottom+8);
  }
 }
});

test('manual placement stays reachable after device rotation and restoring expanded window',()=>{
 const v={width:320,height:568},mini={width:42,height:42},full={width:304,height:80};
 assert.deepEqual(clampBuildToolbar(v,mini,{x:900,y:-1}),{x:270,y:8});
 assert.deepEqual(clampBuildToolbar(v,full,{x:270,y:555}),{x:8,y:480});
 assert.deepEqual(clampBuildToolbar({width:844,height:390},mini,{x:20,y:480}),{x:20,y:340});
});

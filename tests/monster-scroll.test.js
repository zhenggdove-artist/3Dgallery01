import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeWingOrders,normalizeWingOrder,wingCheckoutApi,wingNotifyApi,ecpayCheckMac} from '../cloudflare/ecpay-wing-payments.js';
import {advanceIslandEnemy} from '../src/shared/island-combat.js';
import {GPUFrameQueue} from '../src/gpu-frame-queue.js';
import {readFileSync} from 'node:fs';

test('signed design orders preserve legacy credits and grant the selected reward once',async t=>{
 const {DatabaseSync}=await import('node:sqlite');
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const sql={exec:(q,...args)=>({rows:db.prepare(q).all(...args),toArray(){return this.rows;}})};
 initializeWingOrders(sql);initializeWingOrders(sql);
 assert.throws(()=>normalizeWingOrder({reward:'both'}));
 const session={profile_key:'firebase:test'},profile={wingDesignCredits:1};
 const w={profiles:{[session.profile_key]:profile},revision:0};
 const env={ECPAY_PRODUCTION_ENABLED:'true',ECPAY_MERCHANT_ID:'7654321',ECPAY_HASH_KEY:'fictional-key-01',ECPAY_HASH_IV:'fictional-iv-01'};
 const room={sql,env,world:()=>w,ctx:{storage:{transactionSync:f=>f()}},save(){},broadcastWorld(){}};
 for(const reward of [undefined,'monster']){
  const order=await (await wingCheckoutApi(room,new Request('https://example.org/checkout',{method:'POST',body:JSON.stringify({quantity:2,amount:90,reward})}),session)).json();
  assert.equal(order.reward,reward||'wing');
  assert.equal(order.fields.ItemName.includes('Monster'),!!reward);
  const fields={MerchantTradeNo:order.orderId,MerchantID:env.ECPAY_MERCHANT_ID,TradeAmt:'90',RtnCode:'1',TradeNo:'123456789',SimulatePaid:'0'};
  const notify=async()=>wingNotifyApi(room,new Request('https://example.org/notify',{method:'POST',body:new URLSearchParams(fields)}));
  assert.equal((await notify()).status,403);
  fields.CheckMacValue=await ecpayCheckMac(fields,env.ECPAY_HASH_KEY,env.ECPAY_HASH_IV);
  for(let i=0;i<2;i++)assert.equal(await (await notify()).text(),'1|OK');
 }
 assert.equal(profile.wingDesignCredits,3);assert.equal(profile.monsterScrolls,2);assert.equal(w.revision,2);
});
test('Art Master pursuit respects paper approach, detection range and speed',()=>{
 function run(path,drive,pace){
  const mob={position:[70,0,0],spawnedAt:0,paperBrain:{skills:['swipe'],cursor:0,path,drive,pace}};
  let moved;
  advanceIslandEnemy(mob,[{position:[100,0,0],key:'x'}],500,{move:(p,d)=>moved={p,d},hit:()=>{}});
  return moved;
 }
 assert.equal(run('direct',0,1),undefined);
 const a=run('direct',50,1),b=run('flank',100,1.5);
 assert.equal(a.p[2],0);assert.notEqual(b.p[2],0);assert.equal(b.d,a.d*1.5);
 assert.notEqual(run('weave',100,1).p[2],b.p[2]);
});
test('iPad entry releases input with the warm frame pending and still bounds GPU submissions',async()=>{
 const gl={isContextLost:()=>false,clientWaitSync:()=>1,TIMEOUT_EXPIRED:1,fenceSync:()=>({}),flush(){}};
 const gpu=new GPUFrameQueue(gl,true,2);
 const code=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 const warm=code.slice(code.indexOf('async function warmPlayableScene'),code.indexOf('function lowPeakGalleryEntry'));
 const run=Function('gpuFrames','vhs','arena','renderer',`const camera={},scene={},appleTouch=true,iphoneDiag=null,residencyView=()=>({}),lowPeakGalleryEntry=()=>true;
 ${warm}
 return warmPlayableScene();`);
 const fence=await run(gpu,{warm:async()=>{}},{prepareCoinVisibility(){}},{domElement:{}});
 assert.equal(fence,gpu.pending[0]);
 assert.ok(code.includes('if(entryWarmFence&&!gpuFrames.pending.includes(entryWarmFence))startEntryGallery()'));
 assert.equal(gpu.pending.length,1);assert.ok(gpu.canSubmit());gpu.submitted();assert.equal(gpu.canSubmit(),false);
});

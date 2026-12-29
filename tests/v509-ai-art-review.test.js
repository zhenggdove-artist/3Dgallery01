import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {AI_REVIEW_MODEL,reviewSubject,parseAiCritique,blendedDrawingReview} from '../src/shared/ai-art-review.js';
import {initializeAiReviews,validateReviewImage,reserveReview,reviewDailyLimit,aiReviewApi,verifiedActionCritique,criticPrompt} from '../cloudflare/ai-art-review.js';
const critique={score:88,zh:'色彩明快，輪廓的張力與留白控制漂亮得讓整面牆都安靜下來。',en:'The decisive silhouette and remarkable control of negative space give the colour extraordinary authority.'};
// Small syntactically shaped JPEG header for validator tests; real browsers
// encode the actual drawing. The provider is mocked, not billed.
const image='data:image/jpeg;base64,'+Buffer.from([255,216,255,224,0,16,...Array(14).fill(0),255,192,0,11,8,1,0,1,0,1,1,17,0,255,218,0,2,255,217]).toString('base64');
const uid=()=>crypto.randomUUID(),owner='guest:p',admin='guest:gm';
function fixture(preview=false){
 const db=new DatabaseSync(':memory:'),sql={exec:(q,...args)=>{if(q.includes(';')){db.exec(q);return {toArray:()=>[]};}const st=db.prepare(q);if(q.trim().startsWith('SELECT'))return {toArray:()=>st.all(...args)};st.run(...args);return {toArray:()=>[]};}};
 initializeAiReviews(sql);sql.exec('CREATE TABLE plant_media(id TEXT PRIMARY KEY,owner TEXT)');
 const calls=[],profiles={[owner]:{hp:100,monsterScrolls:3,bossScrolls:1,maskScrolls:3,wingDesignCredits:1},[admin]:{admin:true,hp:100,monsterScrolls:3}};
 const room={sql,ctx:{storage:{transactionSync:fn=>{db.exec('BEGIN');try{const v=fn();db.exec('COMMIT');return v;}catch(e){db.exec('ROLLBACK');throw e;}}}},env:{TEMPLE_PREVIEW:preview?'true':'false',AI:{run:async(model,body)=>{calls.push({model,body});return {response:JSON.stringify(critique)};}}},readWorld:()=>({profiles})};
 const sess=(who=owner)=>({profile_key:who,role:'fighter'});
 const req=body=>new Request('https://test/api/drawing-review',{method:'POST',body:JSON.stringify(body)});
 return {room,calls,profiles,sess,req};
}
test('strict bilingual JSON and constrained gameplay score; no client-only claim',()=>{
 assert.deepEqual(parseAiCritique(JSON.stringify(critique)),critique);
 for(const bad of [{...critique,score:101},{...critique,en:'<script>abusive</script>'},{...critique,zh:'only English here'},{...critique,en:'kill yourself immediately'}])assert.equal(parseAiCritique(JSON.stringify(bad)),null);
 assert.equal(blendedDrawingReview({score:20,comment:'wild'},critique).score,35);
 assert.equal(blendedDrawingReview({score:90,comment:'careful'},{...critique,score:10}).score,75);
 assert.equal(blendedDrawingReview({score:70,comment:'careful'},null).score,70);
 assert.match(criticPrompt('monster'),/never the person/);
 assert.match(criticPrompt('monster'),/unabashedly generous/);
});
test('image validation rejects remote input, oversized or wrong dimensions',()=>{
 assert.equal(validateReviewImage(image),true);assert.equal(validateReviewImage('https://test/foo.jpg'),false);
 const data=Buffer.from(image.slice(23),'base64');data[25]=2;
 assert.equal(validateReviewImage('data:image/jpeg;base64,'+data.toString('base64')),false);
 assert.equal(validateReviewImage('data:image/jpeg;base64,'+'A'.repeat(140000)),false);
});
test('GM-only activation, opt-in and stable exact receipt; real player stats unchanged by trial',async()=>{
 const {room,calls,profiles,sess,req}=fixture();const mask={name:'M',strokes:[{points:[[0,0],[1,1]]}]},subject=await reviewSubject('mask',mask),requestId=uid();
 const body={kind:'mask',image,subject,requestId,consent:true};
 assert.equal((await aiReviewApi(room,req(body),sess())).status,200);assert.equal(calls.length,0,'disabled by default');
 assert.equal((await aiReviewApi(room,req({action:'enable',acceptMetaLicense:true,requestId:uid()}),sess(),true)).status,403);
 assert.equal((await aiReviewApi(room,req({action:'enable',requestId:uid()}),sess(admin),true)).status,400);
 const activated=await (await aiReviewApi(room,req({action:'enable',acceptMetaLicense:true,requestId:uid()}),sess(admin),true)).json();
 assert.equal(activated.enabled,true);
 assert.equal((await aiReviewApi(room,req({...body,consent:false}),sess())).status,400);assert.equal(calls.length,1);
 const got=await (await aiReviewApi(room,req(body),sess())).json();assert.equal(got.source,'ai');assert.equal(got.score,88);assert.equal(calls.length,2);assert.equal(calls[1].model,AI_REVIEW_MODEL);assert.equal(calls[1].body.image,image);
 const retry=await (await aiReviewApi(room,req(body),sess())).json();assert.equal(retry.source,'ai');assert.equal(calls.length,2);
 assert.deepEqual(await verifiedActionCritique(room,sess(),{action:'create-preview-mask',requestId,mask}),critique);
 assert.equal(await verifiedActionCritique(room,sess(),{action:'create-preview-mask',requestId,mask:{...mask,name:'B'}}),null);
 assert.equal(await verifiedActionCritique(room,sess(admin),{action:'create-preview-mask',requestId,mask}),null);
 const d=await (await aiReviewApi(room,req({kind:'wing',image,requestId:uid(),consent:true}),sess(admin),true)).json();assert.equal(d.source,'ai');assert.equal(calls.length,3);assert.equal(profiles[owner].maskScrolls,3);assert.equal(profiles[admin].monsterScrolls,3);
});
test('quota reserves before inference, all retries and failures count once, preview isolated',async()=>{
 const {room,calls,sess,req}=fixture(true);const now=Date.now();
 assert.equal(reviewDailyLimit(room.env),10);assert.equal(reviewDailyLimit({}),80);
 for(let i=0;i<10;i++)assert.equal(reserveReview(room,'user'+i,uid(),'monster',uid(),now).reserved,true);
 assert.equal(reserveReview(room,'userX',uid(),'monster',uid(),now).reason,'quota');
 const r=await (await aiReviewApi(room,req({kind:'boss',image,requestId:uid(),consent:true}),sess(admin),true)).json();assert.equal(r.reason,'quota');assert.equal(calls.length,0);
 assert.equal(reserveReview(room,'userX',uid(),'monster',uid(),now+86400000).reserved,true);
});
test('only trusted server context changes monster and mask score; preserve original wing abilities',async()=>{
 const {createInitialWorld,ensureProfile,applyAction}=await import('../src/shared/temple-rules.js');
 const now=1700000000000,w=createInitialWorld(now),actor={key:'firebase:artist',name:'Artist',role:'fighter',color:'#ffffff',position:[70,0,0]};
 const p=ensureProfile(w,actor.key,actor.name,actor.color,now);p.monsterScrolls=2;p.maskScrolls=2;p.wingDesignCredits=2;
 const paper={name:'Ink',quad:true,wild:false,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1};
 const act=(action,body,verified=null)=>applyAction(w,actor,{action,...body,drawingReview:critique},{now,rng:()=>.5,actors:[actor],drawingReview:verified});
 const fake=act('redeem-monster-scroll',{paper,media:{id:uid(),type:'image/webp'}});assert.equal(fake.drawingScore,0);assert.notEqual(fake.drawingComment?.source,'ai');
 const real=act('redeem-monster-scroll',{paper,media:{id:uid(),type:'image/webp'}},critique);assert.equal(real.drawingScore,15);assert.equal(real.drawingComment.aiScore,88);assert.equal(real.drawingComment.source,'ai');
 const mask={name:'Mask',strokes:[{tool:'brush',color:'#ff0033',size:10,opacity:1,points:[[.2,.2],[.8,.8]]}]};
 const m=act('create-preview-mask',{mask},critique);assert.equal(m.savedWing.drawingScore,15);assert.equal(m.savedWing.drawingComment.source,'ai');assert.equal(m.savedWing.bonuses.attack,.018);
 const wing={name:'Wing',tier:1,color:'#ff0000',shape:'freehand',ability:'glide',outline:[[.1,.2],[.4,.1],[.8,.8],[.1,.2]],strokes:[],scaleX:1,scaleY:1,impulse:10,gravity:.5,flapMs:300};
 const v=act('redeem-wing-design',{wing},critique);assert.ok(v.savedWing,v.error);assert.equal(v.savedWing.drawingScore,88);assert.equal(v.savedWing.impulse,10.15);assert.equal(v.savedWing.gravity,.585);assert.equal(v.savedWing.tier,3);
 const local=act('redeem-wing-design',{wing:{...wing,name:'Local wing'}});assert.ok(local.savedWing,local.error);assert.ok(Number.isInteger(local.drawingScore));assert.equal(local.drawingScore,local.savedWing.drawingScore);assert.ok(local.drawingComment);assert.notEqual(local.drawingComment?.source,'ai');assert.equal(local.savedWing.impulse,v.savedWing.impulse);assert.equal(local.savedWing.gravity,v.savedWing.gravity);assert.equal(local.savedWing.tier,3);assert.equal(p.wingDesignCredits,0);
});
test('upstream failure and duplicate during inference never issue a second AI call',async()=>{
 const {room,calls,sess,req}=fixture();room.sql.exec('INSERT INTO ai_review_settings VALUES(1,1)');
 let complete;room.env.AI.run=async(model,body)=>{calls.push({model,body});return new Promise((_,reject)=>{complete=reject;});};
 const body={kind:'mask',subject:await reviewSubject('mask',{a:1}),requestId:uid(),image,consent:true};
 const pending=aiReviewApi(room,req(body),sess());while(!complete)await new Promise(r=>setTimeout(r,1));
 const retry=await (await aiReviewApi(room,req(body),sess())).json();assert.equal(retry.source,'local');assert.equal(retry.reason,'pending');
 complete(Error('simulated upstream failure'));assert.equal((await (await pending).json()).source,'local');
 assert.equal((await (await aiReviewApi(room,req(body),sess())).json()).source,'local');assert.equal(calls.length,1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {checkPreviewRelease,previewReleaseApi} from '../cloudflare/preview-release.js';
const repo='zhenggdove-artist/3Dgallery01',sha='a'.repeat(40),base='b'.repeat(40),pr={number:107,head:{sha,repo:{full_name:repo}},base:{sha:base,ref:'main',repo:{full_name:repo}},draft:false,mergeable:true};
const mock=({fail='',stale=false,diverged=false}={})=>async url=>{
 const path=url.split('/repos/'+repo)[1];
 let v;if(path.startsWith('/pulls?'))v=[pr];else if(path==='/pulls/107')v=pr;else if(path==='/branches/main')v={commit:{sha:base}};else if(path==='/branches/preview')v={commit:{sha:stale?base:sha}};else if(path.startsWith('/compare/'))v={merge_base_commit:{sha:diverged?sha:base},status:diverged?'diverged':'ahead'};else if(path.startsWith('/actions/runs?'))v={workflow_runs:['Deploy Temple Preview','Temple regression','GGTEMPLE Regression'].map((name,id)=>({id,name,head_sha:sha,status:'completed',conclusion:name===fail?'failure':'success'}))};else throw Error(path);
 return Response.json(v);
};
test('direct preview release checks exact SHA, PR, main ancestry and all required workflows',async()=>{
 const ok=await checkPreviewRelease('fixture-only',sha,mock());assert.equal(ok.pr,107);assert.equal(ok.base,base);
 await assert.rejects(checkPreviewRelease('fixture-only',sha,mock({stale:true})),/does not match/);
 await assert.rejects(checkPreviewRelease('fixture-only',sha,mock({diverged:true})),/not up to date/);
 await assert.rejects(checkPreviewRelease('fixture-only',sha,mock({fail:'Temple regression'})),/has not passed/);
});

test('authenticated direct release uses exact tested SHA and cannot merge without explicit confirmation',async()=>{
 const origin='https://preview.example',url=new URL(origin+'/api/preview-release');
 const room={env:{TEMPLE_PREVIEW:'true',PREVIEW_SHA:sha,TEMPLE_RELEASE_GITHUB_TOKEN:'server-only'},readWorld:()=>({profiles:{gm:{admin:true},guest:{admin:false}}}),consumeRate:()=>true};
 let writes=0;
 const github=async(path,options)=>{if(path.endsWith('/pulls/107/merge')){writes++;assert.equal(options.method,'PUT');assert.deepEqual(JSON.parse(options.body),{sha,merge_method:'merge'});return Response.json({merged:true,sha:'c'.repeat(40)});}return mock()(path);};
 const post=body=>new Request(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const call=(req,key='gm')=>previewReleaseApi(room,req,{profile_key:key},url,github);
 assert.equal((await call(post({sha,base,pr:107,confirm:true}),'guest')).status,403);
 assert.equal((await call(post({sha,base,pr:107,confirm:false}))).status,409);
 assert.equal((await call(post({sha,base:'d'.repeat(40),pr:107,confirm:true}))).status,409);
 const check=await (await call(new Request(url))).json();assert.equal(check.ready,true);assert.equal(check.sha,sha);assert.equal(JSON.stringify(check).includes('server-only'),false);assert.equal(writes,0);
 const result=await (await call(post({sha,base,pr:107,confirm:true}))).json();assert.equal(result.merged,true);assert.equal(writes,1);
});

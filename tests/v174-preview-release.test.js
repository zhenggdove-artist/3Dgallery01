import test from 'node:test';
import assert from 'node:assert/strict';
import {checkPreviewRelease} from '../cloudflare/preview-release.js';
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

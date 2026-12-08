import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const script=html.match(/<script id="iphone-crash-diagnostics">([\s\S]*?)<\/script>/)[1];
const key='temple-iphone-diag-v1';
function start({preview=false,hostname='example.test',pathname='/',search='?iphoneDiag=1',storage=new Map(),fail=false}={}){
 const handlers={};
 const doc={hidden:false,addEventListener:(name,fn)=>{handlers[name]=fn;}};
 const window={TEMPLE_CONFIG:{preview,previewSha:'a'.repeat(40)}};
 vm.runInNewContext(script,{window,document:doc,location:{hostname,pathname,search},URLSearchParams,Date,JSON,Set,Number,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>{if(fail)throw Error('quota');storage.set(k,v);}},addEventListener:(name,fn)=>{handlers[name]=fn;}});
 return {diag:window.templeIphoneDiag,handlers,doc,storage};
}
test('unrelated origin, production without opt-in and preview without opt-in are inert',()=>{
 for(const opts of [{},{preview:true,search:''},{hostname:'localhost',search:''},{hostname:'zhenggdove-artist.github.io',pathname:'/3Dgallery01/',search:''},{hostname:'zhenggdove-artist.github.io',pathname:'/other/'}]){
  const x=start(opts);assert.equal(x.diag,undefined);assert.equal(x.storage.size,0);assert.deepEqual(x.handlers,{});
 }
});
test('explicit production, preview and loopback record before module load',()=>{
 for(const opts of [{preview:true},{hostname:'127.0.0.1'},{hostname:'zhenggdove-artist.github.io',pathname:'/3Dgallery01/'}]){
  const x=start(opts);assert.ok(x.diag);assert.equal(JSON.parse(x.storage.get(key)).current.events[0][1],'html-config-ready');assert.equal(JSON.parse(x.storage.get(key)).current.version,'V307-diag-r431');
 }
});
test('bounded two-run record and privacy-safe numeric payload',()=>{
 const x=start({preview:true});for(let i=0;i<200;i++)x.diag.mark('health',i,'private-token');
 const y=start({preview:true,storage:x.storage});for(let i=0;i<200;i++)y.diag.mark('health',i);
 const raw=y.storage.get(key),data=JSON.parse(raw);assert.ok(raw.length<=4096);assert.ok(data.previous.events.length<=32);assert.ok(data.current.events.length<=32);assert.ok(!raw.includes('private-token'));assert.equal(data.previous.events.at(-1)[3],199);assert.equal(data.previous.started,JSON.parse(x.diag.snapshot('current')).session.started);
});
test('storage failure is nonfatal; main canvas only; visibility persisted flag',()=>{
 const x=start({preview:true,fail:true});x.handlers.webglcontextlost({target:{id:'portrait'}});x.handlers.webglcontextlost({target:{id:'game'}});x.handlers.pagehide({persisted:true});const data=JSON.parse(x.diag.snapshot('current'));assert.equal(data.storageOK,false);assert.deepEqual(data.session.events.map(e=>e[1]),['html-config-ready','main-context-lost','pagehide']);assert.equal(data.session.events.at(-1)[3],1);
});
test('rare and once prevent repeated writes',()=>{
 const x=start({preview:true});x.diag.rare('attack-input');x.diag.rare('attack-input');x.diag.once('first-walk');x.diag.once('first-walk');const e=JSON.parse(x.storage.get(key)).current.events;assert.equal(e.filter(v=>v[1]==='attack-input').length,1);assert.equal(e.filter(v=>v[1]==='first-walk').length,1);
});
test('previous V280/V281/V283/V284 diagnostic survives upgrade and is bounded',()=>{
 for(const version of ['V280-diag-r390','V281-diag-r392','V283-diag-r393','V284-diag-r395','V288-diag-r404','V289-diag-r405','V290-diag-r406','V291-diag-r407','V292-diag-r408','V293-diag-r409','V294-diag-r410','V295-diag-r411','V296-diag-r412','V297-diag-r413','V298-diag-r414','V299-diag-r415','V300-diag-r416','V301-diag-r417','V302-diag-r418','V303-diag-r419','V304-diag-r420','V305-diag-r421','V305-diag-r422','V305-diag-r423','V305-diag-r424','V305-diag-r425','V305-diag-r426','V306-diag-r427','V307-diag-r428','V307-diag-r429','V307-diag-r430']){
  const storage=new Map([[key,JSON.stringify({current:{version,sha:'production',started:1796467564000,events:[[20000,'art-video-timeout',0,1]]}})]]);
  const x=start({preview:true,storage});const previous=JSON.parse(x.diag.snapshot('previous')).session;
  assert.equal(previous.version,version);assert.equal(previous.events[0][1],'art-video-timeout');assert.equal(previous.started,1796467564000);assert.ok(storage.get(key).length<=4096);
 }
});

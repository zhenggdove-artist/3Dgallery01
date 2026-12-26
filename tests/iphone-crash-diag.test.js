import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const script=html.match(/<script id="iphone-crash-diagnostics">([\s\S]*?)<\/script>/)[1];
const key='temple-iphone-diag-v1';
// Independently derive the expected diagnostic revision from the module cache token.
const release=html.match(/const release = '\d{8}-v(\d+)-[^']+-r(\d+)';/);
assert.ok(release,'release token must identify the game and diagnostic revisions');
const expectedDiagnosticVersion='V'+release[1]+'-diag-r'+release[2];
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
  const x=start(opts);assert.ok(x.diag);assert.equal(JSON.parse(x.storage.get(key)).current.events[0][1],'html-config-ready');assert.equal(JSON.parse(x.storage.get(key)).current.version,expectedDiagnosticVersion);
 }
});
test('bounded current and prior record and privacy-safe numeric payload',()=>{
 const x=start({preview:true});for(let i=0;i<200;i++)x.diag.mark('health',i,'private-token');
 const y=start({preview:true,storage:x.storage});for(let i=0;i<200;i++)y.diag.mark('health',i);
 const raw=y.storage.get(key),data=JSON.parse(raw);assert.ok(raw.length<=10000);assert.ok(data.previous.events.length<=64);assert.ok(data.current.events.length<=64);assert.ok(!raw.includes('private-token'));assert.equal(data.previous.events.at(-1)[3],199);assert.equal(data.previous.started,JSON.parse(x.diag.snapshot('current')).session.started);
});
test('storage failure is nonfatal; main canvas only; visibility persisted flag',()=>{
 const x=start({preview:true,fail:true});x.handlers.webglcontextlost({target:{id:'portrait'}});x.handlers.webglcontextlost({target:{id:'game'}});x.handlers.pagehide({persisted:true});const data=JSON.parse(x.diag.snapshot('current'));assert.equal(data.storageOK,false);assert.deepEqual(data.session.events.map(e=>e[1]),['html-config-ready','main-context-lost','pagehide']);assert.equal(data.session.events.at(-1)[3],1);
});
test('rare and once prevent repeated writes',()=>{
 const x=start({preview:true});x.diag.rare('attack-input');x.diag.rare('attack-input');x.diag.once('first-walk');x.diag.once('first-walk');const e=JSON.parse(x.storage.get(key)).current.events;assert.equal(e.filter(v=>v[1]==='attack-input').length,1);assert.equal(e.filter(v=>v[1]==='first-walk').length,1);
});
test('previous V280/V281/V283/V284 diagnostic survives upgrade and is bounded',()=>{
 for(const version of ['V280-diag-r390','V281-diag-r392','V283-diag-r393','V284-diag-r395','V288-diag-r404','V289-diag-r405','V290-diag-r406','V291-diag-r407','V292-diag-r408','V293-diag-r409','V294-diag-r410','V295-diag-r411','V296-diag-r412','V297-diag-r413','V298-diag-r414','V299-diag-r415','V300-diag-r416','V301-diag-r417','V302-diag-r418','V303-diag-r419','V304-diag-r420','V305-diag-r421','V305-diag-r422','V305-diag-r423','V305-diag-r424','V305-diag-r425','V305-diag-r426']){
  const storage=new Map([[key,JSON.stringify({current:{version,sha:'production',started:1796467564000,events:[[20000,'art-video-timeout',0,1]]}})]]);
  const x=start({preview:true,storage});const previous=JSON.parse(x.diag.snapshot('previous')).session;
  assert.equal(previous.version,version);assert.equal(previous.events[0][1],'art-video-timeout');assert.equal(previous.started,1796467564000);assert.ok(storage.get(key).length<=10000);
 }
});

test('short Safari reloads do not erase either useful A/B run; archive is bounded',()=>{
 const storage=new Map(),origin={hostname:'zhenggdove-artist.github.io',pathname:'/3Dgallery01/',storage};
 const a=start(origin);a.diag.mark('room-entered');a.diag.mark('art-installed-size',4096,4096,0);
 // Distinct real session times even when VM runs within one millisecond.
 let record=JSON.parse(storage.get(key));record.current.started=100;storage.set(key,JSON.stringify(record));
 const b=start({...origin,search:'?iphoneDiag=1&artworkKtx=1'});b.diag.mark('room-entered');b.diag.mark('ktx-transcode-start',4096,4096);
 record=JSON.parse(storage.get(key));record.current.started=200;storage.set(key,JSON.stringify(record));
 for(let i=0;i<15;i++)start(origin);
 const x=start(origin),history=JSON.parse(x.diag.snapshot('history')).sessions;
 assert.deepEqual(history.map(s=>s.mode),['ktx','original']);assert.equal(history[0].events.at(-1)[1],'ktx-transcode-start');assert.equal(history[1].events.at(-1)[1],'art-installed-size');
 assert.ok(history.length<=10);assert.equal(JSON.parse(x.diag.snapshot('previous')).session.mode,'ktx');
});
test('standalone reader does not initialize game or write localStorage',()=>{
 const source=readFileSync(new URL('../iphone-diagnostics.html',import.meta.url),'utf8');assert.doesNotMatch(source,/localStorage\.setItem|src\/main\.js|three\.module|temple-config\.js/);
});

test('upload diagnostic boundaries and latest progress survive repeated scene samples within existing limits',()=>{
 const x=start({preview:true});x.diag.mark('art-upload-start',16000000,8388608);x.diag.mark('art-upload-video-start',16000000,8388608,1);x.diag.mark('art-upload-encode-progress',1,20);x.diag.mark('art-upload-encode-progress',1,55);
 for(let i=0;i<150;i++)x.diag.mark('geometry-accounting',1284,1276,1279,0,3,134789332,0);
 const data=JSON.parse(x.storage.get(key)),events=data.current.events;
 assert.ok(events.some(e=>e[1]==='art-upload-start'));assert.ok(events.some(e=>e[1]==='art-upload-video-start'));assert.ok(events.some(e=>e[1]==='art-upload-encode-progress'&&e[4]===55));assert.equal(events.at(-1)[1],'geometry-accounting');assert.ok(events.length<=64);assert.ok(JSON.stringify(data.current).length<=4800);
});


test('standalone reader includes pending V401+ capture without mutating storage',()=>{
 const source=readFileSync(new URL('../iphone-diagnostics.html',import.meta.url),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
 const storage=new Map([['temple-capture-pending-v1:test',JSON.stringify({version:'V401-diag-r556',started:123,mode:'original',events:[[1,[0,'room-entered',0]]]})]]),nodes=new Map();
 vm.runInNewContext(source,{localStorage:{get length(){return storage.size;},key:i=>[...storage.keys()][i],getItem:k=>storage.get(k)},document:{getElementById(id){if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);}}});
 const result=JSON.parse(nodes.get('output').value);assert.equal(result.pending.length,1);assert.equal(result.pending[0].version,'V401-diag-r556');assert.equal(storage.size,1);
});
test('local reader exports numeric health with independent version and bounded history',()=>{
 const source=readFileSync(new URL('../iphone-diagnostics.html',import.meta.url),'utf8').split('<script>')[1].split('</script>')[0];
 const nodes=new Map();
 const record={version:'V414',time:1000,contextLosses:2,contextRestores:1,renderFaults:3,gpuFenceFailures:4,runtime:{maxGapMs:350,lastError:'secret'},recent:Array(20).fill({textures:42,text:'secret'})};
 vm.runInNewContext(source,{localStorage:{length:0,getItem:k=>k==='temple-render-health-v032'?JSON.stringify(record):null},
 document:{getElementById(id){if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);}}});
 const {renderHealth:h}=JSON.parse(nodes.get('output').value);
 assert.deepEqual([h.contextLosses,h.contextRestores,h.renderFaults,h.gpuFenceFailures],[2,1,3,4]);
 assert.equal(h.stalls.maxGapMs,350);assert.equal(h.version,'V414');assert.equal(h.recent.length,8);
 assert.doesNotMatch(JSON.stringify(h),/secret/);
});

test('a native WebGL loss exposes recovery, and a failed optional atlas cannot trap the world when WebGL returns',()=>{
 const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 const start=main.indexOf("let gpuRecoveryWarmJob=null");
 const end=main.indexOf('function frame(now)',start);
 assert.ok(start>=0&&end>start);
 const handlers={},holds=[];let notice=null,prevented=false,restoreCalls=0,contextReads=0;
 const sandbox={
  canvas:{addEventListener:(name,callback)=>{handlers[name]=callback;}},contextLost:false,joined:false,roomSceneReady:false,appleTouch:false,geometryCapture:null,
  arena:{setGalleryRecoveryHold:value=>holds.push(value),largeArtworkUploads:{invalidate(){}},outerCity:{signs:{visible:true,userData:{}},restoreSignPixels(){throw Error('fixture: atlas allocation failed');}}},
  gpuFrames:{reset(){},restore(){restoreCalls++;}},
  renderDiagnostics:{contextLosses:0,contextRestores:0},
  showGpuRecovery:state=>{notice=state;},suspendGpuAuxiliary(){},localStorage:{setItem(){}},runtimeHealthKey:'fixture',
  gameReleaseVersion:'V456',gpuRecoveryState:'idle',
  renderer:{getContext(){contextReads++;return {};}},wallPainter:{space:{restoreSurfaceTextures(){}}},
  iphoneDiag:null,iphoneRecoveryFrame:false,performance:{now:()=>32},last:0,lastSuccessfulSubmissionAt:1,console,
 };
 vm.runInNewContext(main.slice(start,end),sandbox);
 handlers.webglcontextlost({preventDefault(){prevented=true;}});
 assert.equal(prevented,true);assert.equal(notice,'lost');assert.equal(sandbox.contextLost,true);
 assert.equal(sandbox.renderDiagnostics.contextLosses,1);assert.deepEqual(holds,[true]);
 handlers.webglcontextrestored();
 assert.equal(sandbox.contextLost,false);assert.equal(restoreCalls,1);assert.equal(contextReads,1);
 assert.equal(sandbox.renderDiagnostics.contextRestores,1);
 assert.equal(sandbox.arena.outerCity.signs.visible,false);assert.deepEqual(holds,[true],'native restoration alone must not release background admission');
 const drawStart=main.indexOf("if(renderer.getContext().isContextLost())throw Error('Context lost during world/compositor submission')"),drawEnd=main.indexOf('const submittedAt=',drawStart);
 assert.ok(drawStart>=0&&drawEnd>drawStart);
 const submit=main.slice(drawStart,drawEnd);let nativeLost=true,cleared=0;const suspended=[];
 Object.assign(sandbox,{renderer:{getContext:()=>({isContextLost:()=>nativeLost})},fpsFrames:0,gpuAuxSuspended:true,clearGpuRecovery:()=>cleared++,setItemPreviewGpuSuspended:value=>suspended.push(value)});
 assert.throws(()=>vm.runInNewContext(submit,sandbox),/Context lost during world\/compositor submission/);assert.deepEqual(holds,[true]);assert.equal(cleared,0);
 nativeLost=false;vm.runInNewContext(submit,sandbox);assert.deepEqual(holds,[true,false]);assert.equal(cleared,1);assert.equal(sandbox.gpuRecoveryState,'idle');assert.deepEqual(suspended,[false]);
 vm.runInNewContext(submit,sandbox);assert.deepEqual(holds,[true,false],'ordinary later frames do not repeatedly release the gallery queue');
 assert.match(main,/new GPUFrameQueue\(renderer\.getContext\(\),true,2/);
 assert.match(main,/fpsFrames\+\+;clearGpuRecovery\(\)/);
});

test('a backed-up mobile or desktop queue never forces a GPU context reset',()=>{
 const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 const src=main.slice(main.indexOf('const gpuFrames=new GPUFrameQueue'),main.indexOf('iphoneDiag?.setProbe'));
 assert.doesNotMatch(main,/WEBGL_lose_context|\.loseContext\(/);
 for(const mobile of [true,false]){
  let notice=null,stall=null,suspensions=0;
  const sandbox={renderer:{getContext:()=>({})},lowPeakGalleryEntry:()=>mobile,iphoneDiag:{mark:(...v)=>stall=v},
   gpuRecoveryState:'idle',showGpuRecovery:s=>notice=s,suspendGpuAuxiliary:()=>suspensions++,
   GPUFrameQueue:class{constructor(gl,enabled,n,clock,{onStall}){onStall({pending:2,oldestPendingMs:1250});}}};
  vm.runInNewContext(src,sandbox);
  assert.equal(notice,'stalled');assert.equal(suspensions,1);assert.deepEqual(stall,[mobile?'mobile-gpu-stall':'desktop-gpu-stall',2,1250]);
 }
});

test('loss recovery state and main fence resume survive failures in optional recovery stages',()=>{
 const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 const start=main.indexOf("let gpuRecoveryWarmJob=null");
 const end=main.indexOf('function frame(now)',start),handlers={},marks=[],steps=[],holds=[];
 const fail=label=>{steps.push(label);throw Error(label);};
 const sandbox={canvas:{addEventListener:(name,cb)=>handlers[name]=cb},contextLost:false,joined:false,roomSceneReady:false,appleTouch:false,
  gpuRecoveryState:'idle',renderDiagnostics:{contextLosses:0,contextRestores:0},
  geometryCapture:{reset:()=>fail('geometry')},arena:{setGalleryRecoveryHold:value=>holds.push(value),largeArtworkUploads:{invalidate:lost=>fail(lost?'lost':'restore')},
    outerCity:{signs:{visible:true,userData:{}},restoreSignPixels:()=>fail('signs')}},
  showGpuRecovery:state=>steps.push(state),suspendGpuAuxiliary:()=>fail('suspend'),
  gpuFrames:{pending:[1,2],reset(){steps.push('reset');this.pending.length=0;},restore(){steps.push('queue restore');}},
  renderer:{info:{memory:{textures:7,geometries:8},programs:[1]},getContext:()=>({})},
  wallPainter:{space:{restoreSurfaceTextures:()=>fail('paint')}},
  localStorage:{setItem(){steps.push('persist');}},runtimeHealthKey:'fixture',gameReleaseVersion:'V474',
  iphoneDiag:{mark:(...args)=>marks.push(args)},iphoneRecoveryFrame:false,performance:{now:()=>32},last:0,lastSuccessfulSubmissionAt:1,console:{warn(){}}
 };
 vm.runInNewContext(main.slice(start,end),sandbox);
 handlers.webglcontextlost({preventDefault(){}});handlers.webglcontextlost({preventDefault(){}});
 assert.equal(sandbox.contextLost,true);assert.equal(sandbox.gpuRecoveryState,'lost');
 assert.equal(sandbox.renderDiagnostics.contextLosses,1);
 assert.deepEqual(steps,['lost','geometry','lost','suspend','reset','persist']);assert.deepEqual(holds,[true],'duplicate native loss must not open a second hold');
 assert.deepEqual(marks.find(m=>m[0]==='main-loss-resources'),['main-loss-resources',7,8,2,1]);
 handlers.webglcontextrestored();
 assert.equal(sandbox.contextLost,false);assert.equal(sandbox.gpuRecoveryState,'restored');
 assert.equal(sandbox.renderDiagnostics.contextRestores,1);assert.equal(sandbox.iphoneRecoveryFrame,true);assert.deepEqual(holds,[true],'optional restore failures still preserve hold until first successful draw');
 assert.deepEqual(steps.slice(-4),['queue restore','restore','signs','paint']);
 assert.equal(sandbox.arena.outerCity.signs.visible,false);
 assert.deepEqual(marks.filter(m=>m[0]==='gpu-recovery-step-failed').map(m=>m[1]),[1,2,3,4,5]);
 assert.match(main,/fpsFrames\+\+;clearGpuRecovery\(\);if\(gpuAuxSuspended\)\{gpuAuxSuspended=false;setItemPreviewGpuSuspended\(false\);\}if\(gpuRecoveryState!=='idle'\)arena\.setGalleryRecoveryHold\(false\);gpuRecoveryState='idle'/);
 assert.match(main,/if\(graphicsResizePending\).*?applyGraphicsResolution\(true\)/);
});

test('uncached item GPU work waits for the actual world recovery event, not a timer',async()=>{
 const src=readFileSync(new URL('../src/item-preview.js',import.meta.url),'utf8');
 const start=src.indexOf('let previewGpuPause='),end=src.indexOf('export function setOutfitPreviewCharacter',start);
 const sandbox={};vm.runInNewContext(src.slice(start,end).replace('export function','function'),sandbox);
 sandbox.setItemPreviewGpuSuspended(true);
 let continued=0;const first=sandbox.waitForPreviewGpu().then(()=>continued++);
 await Promise.resolve();assert.equal(continued,0);
 sandbox.setItemPreviewGpuSuspended(true); // repeated loss must not replace waiter
 const second=sandbox.waitForPreviewGpu().then(()=>continued++);
 await Promise.resolve();assert.equal(continued,0);
 sandbox.setItemPreviewGpuSuspended(false);await Promise.all([first,second]);assert.equal(continued,2);
 await sandbox.waitForPreviewGpu();assert.equal(continued,2);
 assert.match(src,/async function renderPreview\(item\)\{\s*if\(previewGpuPause\)await waitForPreviewGpu\(\)/);
});

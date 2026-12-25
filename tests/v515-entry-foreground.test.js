import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.matchMedia??=()=>({matches:false});
const {TempleArena,waitForEntryForeground}=await import('../src/arena-view.js');
import {readFileSync} from 'node:fs';

class TestDocument extends EventTarget {
  hidden=false;
  listeners=0;
  addEventListener(...args){this.listeners++;super.addEventListener(...args);}
  removeEventListener(...args){this.listeners--;super.removeEventListener(...args);}
  setHidden(value){this.hidden=value;this.dispatchEvent(new Event('visibilitychange'));}
}
test('entry foreground gate allocates no listener/promise when already visible, and resolves once visible',async()=>{
  const doc=new TestDocument();
  assert.equal(waitForEntryForeground(doc),undefined);
  doc.setHidden(true);
  let resumed=false;
  const pause=waitForEntryForeground(doc).then(()=>{resumed=true;});
  doc.setHidden(true);await Promise.resolve();
  assert.equal(resumed,false);
  assert.equal(doc.listeners,1);
  doc.setHidden(false);await pause;
  assert.equal(resumed,true);
  assert.equal(doc.listeners,0);
});
test('actual built-in artwork entry queue waits before decode and again before GPU upload without skipping progress',async()=>{
  const previous=globalThis.document,doc=new TestDocument();globalThis.document=doc;
  try{
    doc.setHidden(true);
    const calls=[],rootA={},rootB={};
    let finishDecode;
    const state={
      pendingEntryImages:[{index:0,record:'A'},{index:1,record:'B'}],
      artworks:new Map(),
      loadBuiltinArtwork(record){calls.push('decode:'+record);return record==='A'?new Promise(resolve=>{finishDecode=resolve;}):rootB;},
      async warmArtworkTextures(roots){calls.push(roots[0]===rootA?'upload:A':'upload:B');return 1;}
    };
    const promise=TempleArena.prototype.prepareEntryImages.call(state,(n,total)=>calls.push('progress:'+n+'/'+total));
    assert.deepEqual(calls,[]);
    doc.setHidden(false);await Promise.resolve();assert.deepEqual(calls,['decode:A']);
    doc.setHidden(true);finishDecode(rootA);await Promise.resolve();
    assert.deepEqual(calls,['decode:A']);assert.equal(state.pendingEntryImages.length,2);
    doc.setHidden(false);await promise;
    assert.deepEqual(calls,['decode:A','upload:A','progress:1/2','decode:B','upload:B','progress:2/2']);
    assert.equal(state.pendingEntryImages.length,0);assert.equal(doc.listeners,0);
  }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});
test('boot guards compiled scene admission and previous warm passes on hidden document',()=>{
 const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 const boot=main.slice(main.indexOf('async function boot(){'),main.indexOf('async function completeFirebaseLogin'));
 assert.match(boot,/if\(document\.hidden\)\{iphoneDiag\?\.mark\('entry-foreground-wait'\);await waitForEntryForeground\(\);iphoneDiag\?\.mark\('entry-foreground-resumed'\);\}setBootProgress\(\.99,'Preparing scene shaders'\)/);
 for(const phase of ['assets-hud-start','hud-context-start','vfx-warm-start','item-preview-start','artwork-warm-start'])assert.ok(boot.includes("iphoneDiag?.mark('entry-foreground-resumed');}iphoneDiag?.mark('"+phase+"')"),phase);
});

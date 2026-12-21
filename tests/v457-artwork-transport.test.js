import test from 'node:test';
import assert from 'node:assert/strict';
import {TempleNetwork} from '../src/network.js';
import {readFileSync} from 'node:fs';
globalThis.WebSocket??={OPEN:1};
test('throw launch uses compact authenticated socket only when server confirms the new capability',async()=>{
 const network=new TempleNetwork({backendUrl:'https://example.invalid'}),sent=[],http=[];
 network.wireWorld={revision:10};
 network.socket={readyState:1,send:s=>sent.push(JSON.parse(s))};
 network.fastActionsV087=true;
 network.request=async(path,opts)=>{http.push(opts.body);return {ok:true};};
 await network.action('throw-artwork',{direction:[1,0,0],power:1});
 assert.equal(http.length,1);assert.equal(sent.length,0);
 network.artworkFastV457=true;
 const result=network.action('throw-artwork',{direction:[1,0,0],power:1});
 assert.equal(sent.length,1);assert.equal(sent[0].type,'combat-action');
 assert.equal(sent[0].data.fastActionV087,true);
 network.resolveCombatSocket(network.socket,{requestId:sent[0].data.requestId,status:200,result:{ok:true,worldRevision:10}});
 assert.equal((await result).ok,true);assert.equal(http.length,1);
});
test('Worker commits launch and early contact before publishing impact, without full world broadcast in the compact launch path',()=>{
 const source=readFileSync(new URL('../cloudflare/worker.js',import.meta.url),'utf8');
 const action=source.slice(source.indexOf('  async action('),source.indexOf('  async saveCode('));
 assert.match(action,/if\(result\.throwEvent\)tickArtworkFlights\(world,actors,Math\.max\(receivedAt,Date\.now\(\)\)\)/);
 assert.ok(action.indexOf('transactionSync')<action.indexOf("this.broadcast('artwork-impact'"));
 assert.ok(action.indexOf("this.broadcast('artwork-impact'")<action.indexOf('this.scheduleCombatTick()'));
 assert.match(action,/if\(\(body\.action==='attack'\|\|body\.action==='throw-artwork'\)&&compact&&!didRespawn\)this\.scheduleCombatWorld\(\)/);
});

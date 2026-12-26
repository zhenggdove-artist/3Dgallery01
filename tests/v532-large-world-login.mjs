import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {generateKeyPairSync,sign} from 'node:crypto';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

// Real Worker, real SQLite and signed Firebase identity; no production data.
// Seed only the fixture with a world close to the SQLite row-size limit.
const project='fixture-project';
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const jwk={...publicKey.export({format:'jwk'}),kid:'fixture-key',alg:'RS256'};
const keyset=JSON.stringify({keys:[jwk]});
function jwt(uid){const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),now=Math.floor(Date.now()/1000);
 const signed=b64({alg:'RS256',kid:jwk.kid})+'.'+b64({aud:project,iss:'https://securetoken.google.com/'+project,sub:uid,exp:now+3600,iat:now,auth_time:now,firebase:{sign_in_provider:'google.com'}});
 return signed+'.'+sign('RSA-SHA256',Buffer.from(signed),privateKey).toString('base64url');}
const bundle=await build({entryPoints:[fileURLToPath(new URL('../cloudflare/worker.js',import.meta.url))],bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers'],logLevel:'error',plugins:[{name:'large-world-fixture',setup(b){
 b.onLoad({filter:/firebase-auth\.js$/},async args=>{const src=await readFile(args.path,'utf8');return {contents:src.replace('const response=await fetch(CERT_URL);','const response=new Response('+JSON.stringify(keyset)+');'),loader:'js'};});
 b.onLoad({filter:/cloudflare[\\/]worker\.js$/},async args=>{const src=await readFile(args.path,'utf8'),needle="      if(path==='/api/firebase/profile'&&request.method==='POST'){";assert.ok(src.includes(needle));return {contents:src.replace(needle,`
      if(path==='/api/test/seed-near-limit'&&request.method==='POST'){
       const world=this.world(),now=Date.now(),target=ensureProfile(world,'firebase:fixture-project:returning','Returning','#123456',now);
       target.wallet=123456;target.level=37;
       const sample=ensureProfile(world,'fixture:sample','Artist','#123456',now);
       grantWelcomeRestoratives(sample);
       const size=()=>new TextEncoder().encode(JSON.stringify(world)).byteLength;
       const oneSize=new TextEncoder().encode(JSON.stringify(sample)).byteLength;
       const count=Math.floor((7900000-size())/(oneSize+100));
       for(let i=0;i<count;i++){
        const key='fixture:offline-'+i;world.profiles[key]={...structuredClone(sample),key,name:'Artist '+i};
       }
       // Fill with a legitimate large inventory ledger in synthetic profiles,
       // with extra copies to select the exact size just below the limit.
       let tail=world.profiles['fixture:sample'];
       while(size()<7980000){tail.inventory.push(...sample.inventory.slice(0,20));tail.inventoryInstances.push(...structuredClone(sample.inventoryInstances.slice(0,20)).map(p=>({...p,uid:crypto.randomUUID()})));}
       // Legacy checkpoint comes from before the repair; simulate its direct
       // row write, leaving enough space for the old record but not the pack.
       const base=externalPaintCheckpoint(world);
       const max=8388608;
       const n=max-22000-new TextEncoder().encode(base).byteLength;
       if(n>0)tail.fixturePadding='x'.repeat(n);
       const payload=externalPaintCheckpoint(world);
       this.ctx.storage.transactionSync(()=>{this.paintArchiveStore.write(world);this.sql.exec('INSERT OR REPLACE INTO world_state VALUES(1,?)',payload);this.sql.exec('DELETE FROM combat_world_overlay');});
       this.readSnapshot=null;this.committedPayload=null;return json({bytes:new TextEncoder().encode(payload).byteLength,profiles:Object.keys(world.profiles).length});
      }
      if(path==='/api/test/checkpoint'&&request.method==='GET'){
       const world=this.readWorld(),rows=this.sql.exec('SELECT key,payload FROM combat_world_overlay').toArray();
       return json({profiles:Object.keys(world.profiles).length,overlayProfiles:rows.filter(r=>r.key.startsWith('p:')&&r.payload!==null).length,baseBytes:new TextEncoder().encode(this.sql.exec('SELECT payload FROM world_state WHERE id=1').one().payload).byteLength});
      }
`+needle),loader:'js'};});
}}]});
const dir=await mkdtemp(join(tmpdir(),'temple-large-world-'));
const options=()=>convertV4MiniflareOptions({workers:[{name:'large-world-login',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',bindings:{FIREBASE_PROJECT_ID:project,SPACE_PAINT_SUSPENDED:'true'},durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],resourcePersistencePath:dir,host:'127.0.0.1',port:0});
let mf=new Miniflare(options());
try{
 let base=await mf.ready;
 const call=(path,body,token)=>fetch(new URL(path,base),{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(60000)});
 const checked=async r=>{const res=await r;const d=await res.json();assert.equal(res.status,200,JSON.stringify(d).slice(0,200));return d;};
 const seeded=await checked(call('/api/test/seed-near-limit',{}));console.log('Seeded bytes and accounts',seeded);
 const token=jwt('returning');const account=await checked(call('/api/firebase/profile',{},token));assert.equal(account.existing,true);
 const body={name:account.profile.name,color:account.profile.color,sessionCredentialsV527:true,chooseStarterAfterEntry:true};
 const result=await call('/api/join',body,token);const joined=await result.json();console.log('Returning login:',result.status,joined.error||'success');assert.equal(result.status,200,joined.error);
 assert.equal(joined.world.profile.wallet,123456);assert.equal(joined.world.profile.level,37);
 assert.equal(joined.world.profile.inventory.filter(x=>x==='comfort-health-50').length,50);
 const checkpoint=await checked(call('/api/test/checkpoint'));assert.equal(checkpoint.profiles,seeded.profiles);assert.equal(checkpoint.overlayProfiles,seeded.profiles);assert.ok(checkpoint.baseBytes<1000000);
 await mf.dispose();mf=new Miniflare(options());base=await mf.ready;
 const second=await checked(call('/api/join',body,token));assert.equal(second.world.profile.wallet,123456);assert.equal(second.world.profile.level,37);assert.deepEqual(second.world.profile.inventoryInstances,joined.world.profile.inventoryInstances);
 assert.equal((await checked(call('/api/test/checkpoint'))).profiles,seeded.profiles);
 const newUser=await checked(call('/api/join',{name:'New artist',color:'#123456',sessionCredentialsV527:true,chooseStarterAfterEntry:true},jwt('new')));
 assert.equal(newUser.authMode,'firebase');assert.equal((await checked(call('/api/test/checkpoint'))).profiles,seeded.profiles+1);
 console.log('Large world returning/new login and cold restart preserve every account and the existing inventory.');
}finally{await mf.dispose();await rm(dir,{recursive:true,force:true});}

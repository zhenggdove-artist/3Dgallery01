// Synthetic accounts only. This entry point is excluded from the production Worker.
import {DurableObject} from 'cloudflare:workers';
import {createSqlRoomAdmission} from '../../cloudflare/room-admission-sql.js';
import {createRoomAccountCommands} from '../../cloudflare/room-account-commands.js';
import {transferTempleRoom} from '../../cloudflare/room-transfer.js';

const clock=()=>Date.now();
const room=(env,id)=>env.FIXTURE_ROOM.getByName(String(id));
const central=env=>env.FIXTURE_DIRECTORY.getByName('coordinator');
export class RoomFixture extends DurableObject{
 constructor(ctx,env){
  super(ctx,env);this.sql=ctx.storage.sql;
  this.sql.exec('CREATE TABLE IF NOT EXISTS handoff(profile TEXT PRIMARY KEY, generation INTEGER NOT NULL, state TEXT NOT NULL)');
 }
 write(p,g,state){this.sql.exec('INSERT OR REPLACE INTO handoff VALUES(?,?,?)',p,g,state);}
 state(p){return this.sql.exec('SELECT generation,state FROM handoff WHERE profile=?',p).toArray()[0]??null;}
 prepare(p,r){this.write(p,r.generation,'prepared');}
 freeze(p,r){this.write(p,r.sourceGeneration,'frozen');return {generation:r.sourceGeneration};}
 thaw(p,r){this.sql.exec("UPDATE handoff SET state='active' WHERE profile=? AND generation=? AND state='frozen'",p,r.sourceGeneration);}
 discard(p,r){this.sql.exec("DELETE FROM handoff WHERE profile=? AND generation=? AND state='prepared'",p,r.generation);}
 async activate(p,l){
  const current=await central(this.env).current(p);
  if(current.lease?.generation!==l.generation||current.lease?.room!==l.room)throw Error('No committed lease');
  this.write(p,l.generation,'active');return {generation:l.generation};
 }
}

export class DirectoryFixture extends DurableObject{
 constructor(ctx,env){
  super(ctx,env);const {storage}=ctx,sql=storage.sql;
  this.admission=createSqlRoomAdmission(storage);
  sql.exec('CREATE TABLE IF NOT EXISTS coin_fixture(profile TEXT PRIMARY KEY, balance INTEGER NOT NULL);');
  this.apply=createRoomAccountCommands(storage,this.admission,{
   debit:{
    normalize(x){return Number.isSafeInteger(x.cost)&&x.cost>0&&x.cost<=100?{cost:x.cost}:null;},
    apply({profile},{cost}){
     sql.exec('INSERT OR IGNORE INTO coin_fixture VALUES(?,100)',profile);
     sql.exec('UPDATE coin_fixture SET balance=MAX(0,balance-?) WHERE profile=?',cost,profile);
     return {balance:sql.exec('SELECT balance FROM coin_fixture WHERE profile=?',profile).toArray()[0].balance};
    }
   }
  });
 }
 current(p){return this.admission.current(p,clock());}
 directory(){return this.admission.directory(clock());}
 command(issuer,body){return this.apply(issuer,body);}
 async move(body,dropAck=false){
  const {env}=this;
  return transferTempleRoom(body,{
   directory:{
    reserve:x=>this.admission.reserve({...x,now:clock()}),
    commit:(x,checkpoint)=>{
     const committed=this.admission.commit({...x,now:clock()},lease=>(checkpoint?.generation??null)===lease.sourceGeneration);
     if(committed.ok&&dropAck)throw Error('Synthetic network failure after commit');
     return committed;
    },
    current:p=>this.current(p),
    abort:x=>this.admission.abort({...x,now:clock()})
   },
   rooms:{
    prepare:(p,r)=>room(env,r.room).prepare(p,r),
    freezeAndFlush:(source,p,r)=>room(env,source).freeze(p,r),
    activate:(p,l)=>room(env,l.room).activate(p,l),
    thaw:(source,p,r)=>room(env,source).thaw(p,r),
    discard:(p,r)=>room(env,r.room).discard(p,r)
   }
  });
 }
}

// Test-only router. Not an authenticated production endpoint.
export default {async fetch(request,env){
 const body=await request.json(),d=central(env);
 switch(new URL(request.url).pathname){
  case '/move':return Response.json(await d.move(body.claim,body.dropAck));
  case '/directory':return Response.json(await d.directory());
  case '/state':return Response.json(await room(env,body.room).state(body.profile));
  case '/command':return Response.json(await d.command(body.issuer,body.body));
  default:return new Response(null,{status:404});
 }
}};

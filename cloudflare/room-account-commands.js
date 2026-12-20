// Canonical account mutations for the staged room coordinator. Internal only:
// caller identity comes from an authenticated room/session, not a request body.
// Each command is explicitly registered by the account owner. No generic state replacement.
import {TEMPLE_ROOM_COUNT} from './room-admission.js';

const bounded=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max;
const known=(table,key)=>Object.hasOwn(table,key)?table[key]:undefined;
const MAX_COMMAND_BYTES=4096,MAX_RECEIPT_BYTES=8192;
const boundedJson=(v,limit)=>{
 const raw=JSON.stringify(v);
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>limit)throw new TypeError('Invalid account operation data');
 return raw;
};

export function createRoomAccountCommands(storage,admission,commands,{clock=Date.now}={}){
 const sql=storage.sql;
 sql.exec(`CREATE TABLE IF NOT EXISTS room_account_receipts(
  profile TEXT NOT NULL, request_id TEXT NOT NULL, command TEXT NOT NULL,
  args TEXT NOT NULL, receipt TEXT NOT NULL, PRIMARY KEY(profile,request_id)
 ) WITHOUT ROWID;`);
 return function execute(issuer,{requestId,command,args}={}){
  const {profile,room,generation}=issuer??{};
  if(!bounded(profile,160)||!Number.isInteger(room)||room<1||room>TEMPLE_ROOM_COUNT||
     !Number.isSafeInteger(generation)||generation<=0||!bounded(requestId,160)||!bounded(command,64))
   return {ok:false,code:'invalid'};
  const handler=known(commands,command);
  if(!handler)return {ok:false,code:'unsupported'};
  let argsRaw;
  try{
   // Normalizers must return only the fixed, minimal typed arguments in a
   // stable field order. Validating is side-effect free; mutation is below.
   const input=JSON.parse(boundedJson(args,MAX_COMMAND_BYTES));
   const validated=handler.normalize(input);
   if(validated==null)return {ok:false,code:'invalid'};
   argsRaw=boundedJson(validated,MAX_COMMAND_BYTES);
  }catch{return {ok:false,code:'invalid'};}
  return storage.transactionSync(()=>{
   if(!admission.canWrite({profile,room,generation,now:clock()}))return {ok:false,code:'stale'};
   const existing=sql.exec('SELECT command,args,receipt FROM room_account_receipts WHERE profile=? AND request_id=?',profile,requestId).toArray()[0];
   if(existing){
    if(existing.command!==command||existing.args!==argsRaw)return {ok:false,code:'request-conflict'};
    return {ok:true,replayed:true,receipt:JSON.parse(existing.receipt)};
   }
   // Synchronous domain mutation and receipt are committed or rolled back
   // together. No remote calls here and no room snapshots accepted.
   const value=handler.apply({profile,requestId},JSON.parse(argsRaw));
   if(value&&typeof value.then==='function')throw new TypeError('Account command must be synchronous');
   const raw=boundedJson(value,MAX_RECEIPT_BYTES);
   sql.exec('INSERT INTO room_account_receipts VALUES(?,?,?,?,?)',profile,requestId,command,argsRaw,raw);
   return {ok:true,replayed:false,receipt:JSON.parse(raw)};
  });
 };
}


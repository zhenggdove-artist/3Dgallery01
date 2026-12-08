/* Diagnostic opt-in only. No ordinary game visits load this script.
   The fragment secrets never enter the HTTP request URL or public repository.
   The relay sees authenticated ciphertext, not gameplay diagnostics. */
(()=>{
 const PREFIX='temple-capture-pending-v1:',MAX_EVENTS=512,MAX_RUNS=10,BATCH=24;
 const hex=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
 const toHex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
 const b64=b=>{let s='';const bytes=new Uint8Array(b);for(let i=0;i<bytes.length;i+=4096)s+=String.fromCharCode(...bytes.subarray(i,i+4096));return btoa(s);};
 const status=s=>{window.templeCaptureStatus=s;document.dispatchEvent(new CustomEvent('temple-capture-status',{detail:s}));};
 window.templeCreateIphoneCapture=({version,mode,started,backend})=>{
  const fragment=new URLSearchParams(location.hash.slice(1)),write=fragment.get('dw'),keyHex=fragment.get('dk');
  if(!/^[0-9a-f]{64}$/.test(write||'')||!/^[0-9a-f]{64}$/.test(keyHex||'')||!crypto.subtle){status('診斷回傳未啟用：缺少專用連結或加密支援');return null;}
  // Keep fragment on reload so a Safari crash recovery can resend old events.
  const run=toHex(crypto.getRandomValues(new Uint8Array(16))),runs=new Map();
  let probe=null,inFlight=false,lastTry=0,acknowledged=0,failures=0,storageOK=true,stopped=false;
  const current={run,version,mode,started,next:0,events:[]};
  const settings=Promise.all([crypto.subtle.digest('SHA-256',hex(write)),crypto.subtle.importKey('raw',hex(keyHex),'AES-GCM',false,['encrypt'])]).then(([digest,key])=>({id:toHex(digest),key}));
  const storageKey=run=>PREFIX+run;
  function store(record){
   try{if(record!==current&&!record.events.length)localStorage.removeItem(storageKey(record.run));else localStorage.setItem(storageKey(record.run),JSON.stringify(record));}catch{storageOK=false;}
  }
  // Recover only this diagnostic channel's pending runs; secret ID isn't
  // stored, so filter by channel tag derived from the write credential.
  const channel=write.slice(0,16);current.channel=channel;
  try{
   const prior=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k?.startsWith(PREFIX))continue;try{const v=JSON.parse(localStorage.getItem(k));if(v?.channel===channel&&/^[a-f0-9]{32}$/.test(v.run)&&Array.isArray(v.events)&&v.events.length&&v.events.length<=MAX_EVENTS)prior.push(v);}catch{}}
   prior.sort((a,b)=>a.started-b.started);for(const r of prior.slice(-(MAX_RUNS-1)))runs.set(r.run,r);
   for(const r of prior.slice(0,Math.max(0,prior.length-(MAX_RUNS-1))))localStorage.removeItem(storageKey(r.run));
  }catch{storageOK=false;}
  runs.set(run,current);
  function mark(event){
   if(stopped||!Array.isArray(event))return;
   // Every event has an absolute sequence. Bound pending storage, retaining
   // first and latest events; any overflow is visible as a sequence gap.
   const sequence=current.next++;
   current.events.push([sequence,event]);
   if(current.events.length>MAX_EVENTS)current.events.splice(1,1);
   store(current);
   if(Date.now()-lastTry>=1200)void flush();
  }
  async function flush(){
   if(stopped||inFlight)return;
   const record=[...runs.values()].find(r=>r.events.length);
   if(!record)return;
   inFlight=true;lastTry=Date.now();
   const selected=record.events.slice(0,BATCH),first=selected[0][0],last=selected.at(-1)[0];
   let timer;
   try{
    const {id,key}=await settings,iv=crypto.getRandomValues(new Uint8Array(12)),aad=new TextEncoder().encode(id+':'+record.run+':'+first+':'+last);
    const payload=new TextEncoder().encode(JSON.stringify({version:record.version,mode:record.mode,started:record.started,events:selected}));
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,payload);
    const controller=new AbortController();timer=setTimeout(()=>controller.abort(),5000);
    const res=await fetch(backend.replace(/\/$/,'')+'/api/iphone-capture/'+id,{method:'POST',body:JSON.stringify({write,run:record.run,first,last,iv:b64(iv),data:b64(cipher)}),headers:{'Content-Type':'text/plain'},credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,signal:controller.signal});
    if(!res.ok)throw Error('HTTP '+res.status);
    const ack=await res.json();if(ack.ok!==true||!Number.isSafeInteger(ack.last)||ack.last<first||ack.last>last)throw Error('Invalid receipt');
    record.events=record.events.filter(([seq])=>seq>ack.last);store(record);if(record!==current&&!record.events.length)runs.delete(record.run);
    acknowledged+=selected.filter(([seq])=>seq<=ack.last).length;failures=0;
    status('診斷已收到 '+acknowledged+' 筆 · 待送 '+[...runs.values()].reduce((n,r)=>n+r.events.length,0)+(storageOK?'':' · 本機儲存失敗'));
   }catch{failures++;status('診斷連線待重試 '+failures+' 次 · 本機保留'+(storageOK?'':'失敗'));}
   finally{clearTimeout(timer);inFlight=false;}
  }
  // No per-frame telemetry. At most one request in flight, one heartbeat per
  // two seconds, even during loading. Background tabs do not emit heartbeats.
  const timer=setInterval(()=>{if(!document.hidden){try{mark([Date.now()-started,'capture-heartbeat',0,...(probe?.()||[]).slice(0,10).map(n=>Number.isFinite(n)?Math.max(-1,Math.min(1e15,Math.round(n))):-1)]);}catch{}}if(Date.now()-lastTry>=1200)void flush();},2000);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)void flush();});
  window.addEventListener('pagehide',e=>{void flush();if(!e.persisted){clearInterval(timer);}});
  status('診斷連線準備中');return {mark,setProbe(fn){probe=fn;}};
 };
})();

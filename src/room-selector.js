/** Gear menu adapter: no frame hooks, room polling, or automatic retry. */
export function mountRoomSelector(container,{loadDirectory,switchRoom,language='en'}={}){
 if(typeof loadDirectory!=='function'||typeof switchRoom!=='function')return null;
 const zh=language==='zh-Hant',words=zh?{
  title:'分流',open:'選擇分流',go:'前往指定分流',refresh:'重新整理人數',here:'目前分流',full:'已滿',closed:'暫未開放',no:'現在無法讀取分流。請稍後再試。',jump:'正在換線…',fail:'換線未完成，請重試。',loading:'正在讀取分流…',room:'分流 '
 }:{
  title:'Rooms',open:'Choose a room',go:'Join selected room',refresh:'Refresh counts',here:'Current room',full:'Full',closed:'Unavailable',no:'Could not load rooms. Try again shortly.',jump:'Switching rooms…',fail:'Could not switch rooms. Try again.',loading:'Loading rooms…',room:'Room '
 };
 const doc=container.ownerDocument,section=doc.createElement('section'),title=doc.createElement('h3'),
  open=doc.createElement('button'),select=doc.createElement('select'),join=doc.createElement('button'),status=doc.createElement('p');
 title.textContent=words.title;
 open.type=join.type='button';
 open.className=join.className='panel-button';
 open.textContent=words.open;join.textContent=words.go;
 select.className='panel-input';select.setAttribute('aria-label',words.title);
 select.hidden=join.hidden=true;join.disabled=true;
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 section.append(title,open,select,join,status);container.append(section);
 let disposed=false,busy=false,current=null,available=new Set();
 const usable=()=>!disposed&&section.isConnected;
 const sync=()=>{join.disabled=busy||!available.has(Number(select.value))||Number(select.value)===current;};
 function lock(on){busy=on;open.disabled=select.disabled=on;sync();}
 async function update(){
  if(busy||!usable())return;
  lock(true);status.textContent=words.loading;
  try{
   const state=await loadDirectory();
   if(!usable())return;
   if(!Array.isArray(state?.rooms)||!Number.isSafeInteger(state.currentRoom))throw Error(words.no);
   current=state.currentRoom;available=new Set();
   const rows=state.rooms.filter(r=>Number.isSafeInteger(r?.id)&&r.id>0&&r.id<=20&&Number.isSafeInteger(r.players)&&r.players>=0&&Number.isSafeInteger(r.capacity)&&r.capacity>0&&r.capacity<=25);
   if(!rows.length||!rows.some(r=>r.id===current))throw Error(words.no);
   const previous=select.value,options=[];
   for(const row of rows){
    const item=doc.createElement('option');item.value=String(row.id);
    const suffix=row.id===current?words.here:row.open===false?words.closed:row.players>=row.capacity?words.full:'';
    item.textContent=words.room+String(row.id).padStart(2,'0')+' · '+row.players+'/'+row.capacity+(suffix?' · '+suffix:'');
    item.disabled=row.id!==current&&(row.open===false||row.players>=row.capacity);
    if(!item.disabled)available.add(row.id);
    options.push(item);
   }
   select.replaceChildren(...options);select.value=available.has(Number(previous))?previous:String(current);
   open.textContent=words.refresh;select.hidden=join.hidden=false;status.textContent='';
  }catch{if(usable()){status.textContent=words.no;available.clear();}}
  finally{if(usable())lock(false);}
 }
 async function choose(){
  const room=Number(select.value);if(busy||!usable()||!available.has(room)||room===current)return;
  lock(true);status.textContent=words.jump;
  try{
   const state=await switchRoom(room);
   if(!usable())return;
   if(state?.currentRoom!==room)throw Error('switch failed');
   current=room;lock(false);await update();
  }catch{if(usable())status.textContent=words.fail;}
  finally{if(usable())lock(false);}
 }
 open.addEventListener('click',update);select.addEventListener('change',sync);join.addEventListener('click',choose);
 return {dispose(){disposed=true;section.remove();}};
}

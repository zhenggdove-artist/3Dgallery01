// The player's private guard list proves ownership; public monster views omit
// the owner key. Only a simultaneously equipped, living world monster belongs
// in this HUD (neither stored guards, wild monsters, nor other players' guards).
const MAX_GUARD_ROWS=3;
export function summonedGuardVitals(profile,monsters,language='en'){
 const guards=profile?.guards;
 if(!guards?.length||!monsters?.length)return [];
 const rows=[];
 for(const guard of guards){
  if(!guard?.equipped)continue;
  const m=monsters.find(value=>value?.id===guard.id&&value.active&&value.hp>0);
  if(!m||rows.some(row=>row.id===guard.id))continue;
  const max=Number(m.maxHp),hp=Number(m.hp);
  if(!Number.isFinite(max)||max<=0||!Number.isFinite(hp))continue;
  const name=guard.unnamed?(language==='zh-Hant'?'未命名 ':'Unnamed ')+guard.id.slice(0,5):String(guard.name||m.name||(language==='zh-Hant'?'守護怪物':'Guardian'));
  rows.push({id:guard.id,name,max,hp:Math.min(max,hp)});
  if(rows.length===MAX_GUARD_ROWS)break;
 }
 return rows;
}

const rowState=new WeakMap();
function setText(node,value){if(node.textContent!==value)node.textContent=value;}
function setAttribute(node,name,value){if(node.getAttribute(name)!==value)node.setAttribute(name,value);}
function createRow(root){
 const doc=root.ownerDocument,row=doc.createElement('div'),name=doc.createElement('strong'),meter=doc.createElement('progress'),score=doc.createElement('small');
 row.className='guardian-vital';name.className='guardian-vital-name';score.className='guardian-vital-score';
 row.append(name,score,meter);return {row,name,score,meter};
}

// Driven by existing authoritative HUD refreshes. Preserve row identity and
// swipe/touch geometry; ordinary movement packets cause no DOM writes.
export function renderSummonedGuardVitals(root,profile,monsters,language='en'){
 if(!root)return;
 const live=summonedGuardVitals(profile,monsters,language),visible=live.length>0;
 if(root.hidden===visible)root.hidden=!visible;
 setAttribute(root,'aria-label',language==='zh-Hant'?'已召喚守護怪物生命值':'Summoned guardian health');
 const commands=root.querySelector('.guardian-command-buttons');
 if(commands){
  const zh=language==='zh-Hant';
  setAttribute(commands,'aria-label',zh?'守護怪物指令':'Guardian controls');
  for(const button of commands.children){
   const attack=button.dataset.guardianCommand==='guard-command-attack';
   setText(button,attack?(zh?'攻擊':'ATTACK'):(zh?'撤退':'RETREAT'));
   setAttribute(button,'title',attack?(zh?'所有守護怪物進入攻擊模式':'All guardians: attack mode'):(zh?'所有守護怪物撤退':'All guardians: retreat'));
  }
 }
 let state=rowState.get(root);
 if(!state){if(!visible)return;state=new Map();rowState.set(root,state);}
 // Remove missing IDs first, so deleting a guard never remounts its peers.
 for(const [id,e] of state)if(!live.some(g=>g.id===id)){e.row.remove();state.delete(id);}
 for(let index=0;index<live.length;index++){
  const guard=live[index];let e=state.get(guard.id);
  if(!e){e=createRow(root);e.row.dataset.guardVital=guard.id;state.set(guard.id,e);}
  if(root.children[index]!==e.row)root.insertBefore(e.row,root.children[index]||null);
  setText(e.name,guard.name);
  setAttribute(e.name,'title',guard.name);
  setAttribute(e.meter,'aria-label',guard.name+(language==='zh-Hant'?' 生命值':' health'));
  setText(e.score,Math.ceil(guard.hp)+' / '+Math.ceil(guard.max));
  if(e.meter.max!==guard.max)e.meter.max=guard.max;
  if(e.meter.value!==guard.hp)e.meter.value=guard.hp;
  const critical=guard.hp/guard.max<.25;
  if(e.critical!==critical){e.meter.classList.toggle('critical',critical);e.critical=critical;}
 }
}

// One listener for both controls; no action is sent for an empty/hidden HUD.
export function bindGuardianCommands(root,{send,canUse=()=>true}){
 if(!root)return;
 root.addEventListener('click',event=>{
  const button=event.target.closest('[data-guardian-command]');
  const action=button?.dataset.guardianCommand;
  if(!['guard-command-attack','guard-command-back'].includes(action)||button.disabled||root.hidden||!canUse())return;
  event.stopPropagation();send(action);
 });
}

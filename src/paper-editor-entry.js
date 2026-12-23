// This editor is the only gameplay module loaded on first use. WebKit (and
// Chromium) retain a failed dynamic import in the document's module map.
// Retry a transient fetch once on a distinct URL belonging to THIS release;
// never rotate the whole boot graph or repeatedly fetch a successful module.
function recoveryUrl(attempt){
 const url=new URL('./paper-editor.js',import.meta.url);
 const release=new URL(import.meta.url).searchParams.get('temple-release');
 if(release)url.searchParams.set('temple-release',release);
 url.searchParams.set('paper-retry',String(attempt));
 return url.href;
}
const importFailureCode=e=>e?.name==='TypeError'?1:e?.name==='SyntaxError'?2:3;
export function createPaperEditorLoader({mark=()=>{},load=()=>import('./paper-editor.js'),retry=attempt=>import(recoveryUrl(attempt))}={}){
 let editor=null,flight=null,attempt=0,lastError=null;
 return function loadPaperEditor(){
  if(editor)return Promise.resolve(editor);
  if(flight)return flight;
  if(attempt>=3&&lastError)return Promise.reject(lastError);
  flight=(async()=>{
   let module;
   try{
    module=attempt?await retry(++attempt):await load();
   }catch(error){
    lastError=error;mark('paper-module-failed',attempt,importFailureCode(error));
    // Link/syntax exceptions are not transient network failures. Do not hide
    // them behind a retry or bypass release pinning.
    if(error?.name!=='TypeError'||attempt>=3)throw error;
    try{module=await retry(++attempt);}catch(second){lastError=second;mark('paper-module-failed',attempt,importFailureCode(second));throw second;}
   }
   if(typeof module?.openPaperEditor!=='function')throw Error('Paper editor export unavailable');
   editor=module.openPaperEditor;mark('paper-module-ready',attempt);
   return editor;
  })().finally(()=>{flight=null;});
  return flight;
 };
}
// Transactional entry for both scrolls and GM. The eligibility predicate is
// re-checked after the lazy request so a closed panel or changed account never
// opens (or spends) the wrong editor.
export function bindPaperEditorEntry(ui,{canOpen,options,mark=()=>{},loadEditor=createPaperEditorLoader({mark}),language=()=> 'en'}){
 let pending=false;
 const open=async({boss=false,redeem=true,rig=null}={})=>{
  const mode=rig?3:boss?2:redeem?1:0,panel=ui.panelName,owner=ui.self?.key;
  const request={boss,redeem,panel,owner,rig};
  if(pending||ui.paperEditorActive||!canOpen(request))return;
  pending=true;let stage=1;
  mark('paper-entry-attempt',mode);
  try{
   const openEditor=await loadEditor();
   stage=2;
   if(ui.panelName!==panel||ui.self?.key!==owner||!canOpen(request))return;
   openEditor({...options(),redeem,boss,...(rig?{rig}:{})});
   if(ui.paperEditorActive)mark('paper-editor-ready',mode);
  }catch(error){
   const zh=language()==='zh-Hant',canvas=error?.code==='PAPER_CANVAS_UNAVAILABLE';
   mark('paper-entry-failed',mode,stage,canvas?4:importFailureCode(error));
   console.warn('Paper editor open failed',error);
   ui.toast(zh
    ?(stage===1?'繪圖模組暫時無法載入，請再點一次繪製卷；若仍失敗，請重新進入遊戲。':canvas?'繪圖資源暫時不足，請稍候再點繪製卷。':'繪圖視窗開啟失敗，請再點一次繪製卷。')
    :(stage===1?'Drawing module could not load. Tap the scroll again; if it still fails, reopen the game.':canvas?'Drawing resources are temporarily unavailable. Wait a moment and tap the scroll again.':'Drawing window could not open. Tap the scroll again.'));
  }finally{pending=false;}
 };
 ui.addEventListener('use-monster-scroll',e=>{void open({boss:e.detail?.boss===true});});
 ui.addEventListener('gm-paper-enemy',()=>{void open({redeem:false});});
 return open;
}

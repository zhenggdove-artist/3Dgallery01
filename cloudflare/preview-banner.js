(() => {
 const cfg=window.TEMPLE_CONFIG;if(!cfg?.preview||!/^[a-f0-9]{40}$/.test(cfg.previewSha))return;
 const guest=document.getElementById('guest-form');
 if(guest){const label=document.createElement('label');label.textContent='Preview GM key (optional)';const input=document.createElement('input');input.type='password';input.id='preview-admin-key';input.autocomplete='off';label.append(input);guest.insertBefore(label,document.getElementById('guest-enter'));}
 const box=document.createElement('aside');box.style.cssText='position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:2147483000;max-width:96vw;background:#000080;color:white;border:2px outset #eee;padding:3px 6px;font:11px Tahoma,Arial,sans-serif;display:flex;align-items:center;gap:6px;white-space:nowrap';
 const label=document.createElement('span');label.textContent='PREVIEW · '+cfg.previewSha.slice(0,8);
 const button=document.createElement('button');button.type='button';button.textContent='確認發布 / Approve';button.style.cssText='font:11px Tahoma,Arial,sans-serif;color:#111;background:#c0c0c0;border:2px outset #eee;padding:2px 4px';
 box.append(label,button);document.body.append(box);
 async function release(method='GET',body){
  const token=sessionStorage.getItem('temple-session-token');if(!token)throw Error('請先登入預覽 GM');
  const r=await fetch('/api/preview-release',{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',signal:AbortSignal.timeout(45000)});
  const data=await r.json();if(!r.ok)throw Error(data.error||'Release not available');return data;
 }
 button.onclick=async()=>{
  button.disabled=true;try{
   const cap=await fetch('/api/social-capabilities',{cache:'no-store',signal:AbortSignal.timeout(8000)}),room=await cap.json();
   if(!cap.ok||room.preview!==true||room.commit!==cfg.previewSha||room.playerSocialV174!==true)throw Error('Preview room version mismatch');
   const checked=await release();if(checked.sha!==cfg.previewSha||!checked.ready)throw Error('Preview revision not approved for merge');
   if(!confirm('確認已驗收 '+checked.sha.slice(0,12)+'？此操作將直接合併 PR #'+checked.pr+' 至 main 並啟動正式部署。'))return;
   button.textContent='發布中…';const result=await release('POST',{sha:checked.sha,base:checked.base,pr:checked.pr,confirm:true});
   if(!result.merged)throw Error('GitHub did not confirm merge');
   button.textContent='已合併 · 部署中';label.textContent='MAIN · '+result.sha.slice(0,8);return;
  }catch(error){alert(error.message);button.textContent='確認發布 / Approve';}
  finally{if(button.textContent!=='已合併 · 部署中')button.disabled=false;}
 };
})();

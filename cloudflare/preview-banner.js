(() => {
 const cfg=window.TEMPLE_CONFIG;if(!cfg?.preview||!/^[a-f0-9]{40}$/.test(cfg.previewSha))return;
 const guest=document.getElementById('guest-form');
 if(guest){const label=document.createElement('label');label.textContent='Preview GM key (optional)';const input=document.createElement('input');input.type='password';input.id='preview-admin-key';input.autocomplete='off';label.append(input);guest.insertBefore(label,document.getElementById('guest-enter'));}
 const box=document.createElement('aside');box.style.cssText='position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:2147483000;max-width:96vw;background:#000080;color:white;border:2px outset #eee;padding:3px 6px;font:11px Tahoma,Arial,sans-serif;display:flex;align-items:center;gap:6px;white-space:nowrap';
 const label=document.createElement('span');label.textContent='PREVIEW · '+cfg.previewSha.slice(0,8);
 const button=document.createElement('button');button.type='button';button.textContent='Checking…';button.disabled=true;button.style.cssText='font:11px Tahoma,Arial,sans-serif;color:#111;background:#c0c0c0;border:2px outset #eee;padding:2px 4px';
 box.append(label,button);document.body.append(box);
 const compare='https://github.com/zhenggdove-artist/3Dgallery01/compare/main...preview?expand=1';
 async function verify(){
  const r=await fetch('/api/social-capabilities',{cache:'no-store',signal:AbortSignal.timeout(8000)}),s=await r.json();
  if(!r.ok||s.preview!==true||s.commit!==cfg.previewSha||s.socialWindowsV172!==true)throw Error('Preview room version mismatch');
  const api=await fetch('https://api.github.com/repos/zhenggdove-artist/3Dgallery01/pulls?state=open&head=zhenggdove-artist:preview&base=main',{cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!api.ok)throw Error('Cannot verify open PR');
  const list=await api.json(),pr=list.find(p=>p.head?.sha===cfg.previewSha&&p.base?.ref==='main');
  if(!pr)throw Error('Preview PR does not match this build');
  const runs=await fetch('https://api.github.com/repos/zhenggdove-artist/3Dgallery01/actions/runs?head_sha='+cfg.previewSha+'&per_page=20',{cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!runs.ok)throw Error('Cannot verify deployment checks');
  const checks=await runs.json(),deploy=checks.workflow_runs?.find(v=>v.name==='Deploy Temple Preview'&&v.head_sha===cfg.previewSha);
  if(deploy?.conclusion!=='success')throw Error('Preview deployment verification has not passed');
  return pr.html_url||compare;
 }
 async function ready(){try{await verify();button.textContent='確認發布 / Approve';button.disabled=false;}catch{button.textContent='重新驗證';button.disabled=false;}}
 button.onclick=async()=>{button.disabled=true;try{const link=await verify();if(confirm('確認已實測此預覽版本 '+cfg.previewSha.slice(0,12)+'？將前往 GitHub PR，檢查 CI 與 commit 後才能正式合併。'))location.href=link;}catch(error){alert(error.message);}finally{void ready();}};
 void ready();
})();

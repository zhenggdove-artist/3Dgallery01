(() => {
 const cfg=window.TEMPLE_CONFIG;if(!cfg?.preview||!/^[a-f0-9]{40}$/.test(cfg.previewSha))return;
 const guest=document.getElementById('guest-form');
 if(guest){const label=document.createElement('label');label.textContent='Preview GM key (optional)';const input=document.createElement('input');input.type='password';input.id='preview-admin-key';input.autocomplete='off';label.append(input);guest.insertBefore(label,document.getElementById('guest-enter'));}
 const box=document.createElement('aside');box.style.cssText='position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:2147483000;max-width:96vw;background:#000080;color:white;border:2px outset #eee;padding:3px 6px;font:11px Tahoma,Arial,sans-serif;display:flex;align-items:center;gap:6px;white-space:nowrap';
 const label=document.createElement('span');label.textContent='PREVIEW · '+cfg.previewSha.slice(0,8);
 box.append(label);document.body.append(box);
})();

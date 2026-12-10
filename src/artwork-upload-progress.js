// Single, upload-owned DOM indicator. No timers, global listeners or frame hooks.
// Percent means measured encoder progress for the current attempt, never an
// invented percentage of asynchronous network, image or model preparation.
const labels={
 connect:['Connecting…','連接伺服器…'],validate:['Validating artwork…','檢查作品…'],
 converter:['Loading video converter…','載入影片轉檔器…'],probe:['Reading video…','讀取影片…'],
 encode:['Converting / compressing video','影片轉檔／壓縮'],
 'check-video':['Verifying video…','驗證影片…'],'image-compress':['Compressing image','壓縮圖片'],
 prepare:['Preparing artwork…','處理作品…'],'image-preview':['Preparing image preview…','建立圖片預覽…'],
 'model-convert':['Converting 3D model…','轉換 3D 模型…'],upload:['Uploading artwork…','上傳作品…'],
 verify:['Verifying saved file…','驗證儲存檔案…'],'publish-preview':['Saving artwork preview…','儲存作品預覽…'],
 publish:['Publishing artwork…','發布作品…']
};
export function createArtworkUploadProgress(language='en',doc=document){
 const root=doc.createElement('div');root.id='artwork-upload-progress';
 const label=doc.createElement('div');label.className='artwork-upload-progress-label';label.setAttribute('role','status');
 const track=doc.createElement('div');track.className='artwork-upload-progress-track';track.setAttribute('role','progressbar');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');
 const fill=doc.createElement('div');fill.className='artwork-upload-progress-fill';track.append(fill);
 const count=doc.createElement('span');count.className='artwork-upload-progress-count';count.setAttribute('aria-hidden','true');
 root.append(label,track,count);doc.body.append(root);
 let closed=false,lastStage='',lastPercent=null;
 const update=({stage,attempt,percent}={})=>{
  if(closed||!labels[stage])return;
  const zh=language==='zh-Hant',name=labels[stage][Number(zh)]+(Number.isInteger(attempt)?(zh?' · 第 '+attempt+' 次':' · '+attempt):'');
  const value=stage==='encode'&&Number.isFinite(percent)?Math.max(0,Math.min(99,Math.floor(percent))):null;
  if(lastStage===name&&lastPercent===value)return;
  if(lastStage!==name){label.textContent=name;track.setAttribute('aria-label',name);}
  root.classList.toggle('indeterminate',value===null);
  if(value===null){track.removeAttribute('aria-valuenow');fill.style.removeProperty('--upload-progress');count.textContent='';}
  else{track.setAttribute('aria-valuenow',String(value));fill.style.setProperty('--upload-progress',String(value/100));count.textContent=value+'%';}
  lastStage=name;lastPercent=value;
 };
 update({stage:'connect'});
 return {update,close(){if(closed)return;closed=true;root.remove();}};
}

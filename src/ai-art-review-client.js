import {reviewSubject} from './shared/ai-art-review.js';
import {uiLanguage} from './ui-language.js';
export function reviewConsentMarkup(english){
 return '<label class="ai-review-consent" title="'+(english?'Cloudflare Workers AI':'克勞德弗萊爾雲端人工智慧服務')+'" style="display:block;font:12px/1.4 system-ui;margin:5px 0"><input type="checkbox" data-ai-review-consent> '+(english?'Let Cloudflare AI review my final drawing (a small copy is sent only when saving; no model training). Optional; otherwise use game scoring.':'同意儲存時將作品縮圖交由外部雲端人工智慧評論（不供模型訓練）。可不勾選，改用遊戲原有評分。')+'</label>';
}
export function reviewThumbnail(source,draw=null){
 const c=document.createElement('canvas');c.width=c.height=256;
 try{
  const ctx=c.getContext('2d');if(!ctx)return null;
  if(draw){const art=document.createElement('canvas');art.width=256;art.height=213;try{draw(art);ctx.fillStyle='#e6e6e6';ctx.fillRect(0,0,256,256);ctx.drawImage(art,0,21);}finally{art.width=art.height=0;}}
  else{
   const w=source?.width||source?.naturalWidth,h=source?.height||source?.naturalHeight;if(!w||!h)return null;
   ctx.fillStyle='#e6e6e6';ctx.fillRect(0,0,256,256);const scale=Math.min(256/w,256/h);ctx.drawImage(source,(256-w*scale)/2,(256-h*scale)/2,w*scale,h*scale);
  }
  return c.toDataURL('image/jpeg',.85);
 }catch{return null;}finally{c.width=c.height=0;}
}
// Only an explicit Save with consent calls the API; nothing on pointer
// movement, frame updates or login. A timeout must never stop a game save.
export async function requestDrawingReview(network,{kind,value,requestId,image,consent}){
 if(!consent||!image||!requestId)return null;
 try{
  const subject=await reviewSubject(kind,value);if(!subject)return null;
  return await network.request('/api/drawing-review',{method:'POST',body:{kind,subject,requestId,image,consent:true},timeoutMs:8500});
 }catch{return null;}
}
export function reviewScoreLabel(result,english){
 const ai=result?.drawingComment?.source==='ai';
 return (ai?(english?'Artistic rating (AI + game): ':'藝術性評分（AI＋遊戲）：'):(english?'Local artistic rating: ':'遊戲藝術性評分：'))+result.drawingScore+' / 100';
}
export function reviewSourceLabel(result,english){
 return result?.drawingComment?.source==='ai'?(english?'AI visual score: ':'AI 視覺評分：')+result.drawingComment.aiScore+' / 100':'';
}
export function showWingAiReview(result){
 if(result?.drawingComment?.source!=='ai')return;
 const zh=uiLanguage()==='zh-Hant',dialog=document.createElement('dialog'),title=document.createElement('strong'),copy=document.createElement('p'),note=document.createElement('small'),button=document.createElement('button');
 dialog.style.cssText='width:min(360px,85vw);padding:16px;background:#d0d0d0;color:#111;border:3px outset #fff;text-align:center;font:14px system-ui';title.style.cssText='display:block;color:#142fb8;font-size:20px';
 title.textContent=(zh?'AI 藝術性評分：':'AI artistic rating: ')+result.drawingScore+'/100';copy.textContent=zh?result.drawingComment.zh:result.drawingComment.en;
 note.textContent=zh?'翅膀原有能力與素質不變。':'Original wing abilities and attributes are unchanged.';note.style.display='block';button.textContent=zh?'確認':'OK';dialog.append(title,copy,note,button);document.body.append(dialog);dialog.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}
export async function thumbnailFromFile(file){
 if(!file||!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>8*1024*1024)throw Error('PNG / JPEG / WebP ≤ 8 MB');
 const image=new Image(),url=URL.createObjectURL(file);
 try{image.src=url;await image.decode();if(image.naturalWidth*image.naturalHeight>24000000)throw Error('Image too large');return reviewThumbnail(image);}
 finally{image.removeAttribute('src');URL.revokeObjectURL(url);}
}
export function mountGmAiReview(ui,network,host,active){
 const zh=uiLanguage()==='zh-Hant',t=(en,ch)=>zh?ch:en,root=document.createElement('section');
 root.className='entry-settings-form';root.innerHTML=`<h3>${t('Live AI art critic','真實 AI 藝術評論')}</h3>
 <p>${t('One final image per review, daily capped; game scoring is retained if AI is unavailable. GM tests do not create items or spend scrolls.','僅完稿時評價一次，設有每日額度硬上限；AI 不可用時保留遊戲評分。GM 試評不會建立物品或扣繪卷。')}</p>
 <small data-ai-state role="status"></small>
 <label><input type="checkbox" data-license> ${t('I accept the Meta Llama licence and acceptable use policy.','我同意 Meta Llama 授權及可接受使用政策。')} <a href="https://github.com/meta-llama/llama-models/blob/main/models/llama3_2/LICENSE" target="_blank" rel="noopener noreferrer">${t('Licence','授權')}</a> · <a href="https://github.com/meta-llama/llama-models/blob/main/models/llama3_2/USE_POLICY.md" target="_blank" rel="noopener noreferrer">${t('Use policy','使用政策')}</a></label>
 <div><button data-ai-enable type="button">${t('Enable live AI','啟用真實 AI')}</button> <button data-ai-disable type="button">${t('Disable live AI','停用真實 AI')}</button></div>
 <label>${t('Artwork type','作品類型')}<select data-ai-kind><option value="monster">${t('Monster','怪物')}</option><option value="boss">BOSS</option><option value="mask">${t('Headwear','頭飾')}</option><option value="wing">${t('Wings','翅膀')}</option></select></label>
 <label>${t('Your test image','你的測試作品')}<input data-ai-file type="file" accept="image/png,image/jpeg,image/webp"></label>
 <button data-ai-test type="button">${t('Test real AI critique','測試真實 AI 評語')}</button><p data-ai-result style="white-space:pre-wrap;overflow-wrap:anywhere" data-i18n-ignore role="status"></p>`;
 host.prepend(root);
 const $=q=>root.querySelector(q),state=$('[data-ai-state]'),result=$('[data-ai-result]'),path='/api/gm/drawing-review';
 let busy=false;
 const show=d=>{state.textContent=(d.enabled?t('Enabled','已啟用'):t('Disabled','尚未啟用'))+' · '+t('Today: ','今日：')+d.used+'/'+d.limit+' · '+(d.available?'Cloudflare AI':t('No AI binding','尚無 AI 連線'));};
 const run=async fn=>{if(busy||!active())return;busy=true;root.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{const d=await fn();if(!active())return;show(d);if(d.source==='ai')result.textContent=t('AI visual score: ','AI 視覺評分：')+d.score+'/100\n\n'+d.zh+'\n\n'+d.en;else if(d.reason)result.textContent=t('AI did not return a valid critique: ','AI 尚未返回有效評語：')+d.reason;else result.textContent='';}
  catch(e){if(active())result.textContent=e.message;}finally{busy=false;if(active())root.querySelectorAll('button').forEach(b=>b.disabled=false);}
 };
 $('[data-ai-enable]').onclick=()=>{if(!$('[data-license]').checked){result.textContent=t('Accept the licence first.','請先確認授權條款。');return;}void run(()=>network.request(path,{method:'POST',body:{action:'enable',acceptMetaLicense:true,requestId:crypto.randomUUID()},timeoutMs:9000}));};
 $('[data-ai-disable]').onclick=()=>void run(()=>network.request(path,{method:'POST',body:{action:'disable'},timeoutMs:9000}));
 $('[data-ai-test]').onclick=()=>void run(async()=>{const image=await thumbnailFromFile($('[data-ai-file]').files[0]);if(!image)throw Error(t('Unable to read the image','無法讀取圖片'));return network.request(path,{method:'POST',body:{kind:$('[data-ai-kind]').value,consent:true,requestId:crypto.randomUUID(),image},timeoutMs:9000});});
 void run(()=>network.request(path,{timeoutMs:6000}));
}

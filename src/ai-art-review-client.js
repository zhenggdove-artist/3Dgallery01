import {drawingComment} from './shared/monster-drawing-score.js';
import {reviewSubject} from './shared/ai-art-review.js';
import {uiLanguage} from './ui-language.js';
import {mountWantedFrame,stopWantedFrame} from './wanted-list.js';
// The artwork is evaluated automatically at explicit submission. Disclose
// external processing once per player; this is not a scoring option.
// Keep the notice separate from ordinary System rating UI and never upload
// an unfinished draft or use a player's name/account information as input.
const DISCLOSURE_KEY='temple-review-disclosure-v514';
let disclosedPlayer=null;
const reviewPlayer=ui=>ui?.self?.key??ui?.world?.profile?.key??null;
function reviewDisclosed(ui){
 const player=reviewPlayer(ui);
 if(!player)return false;
 if(disclosedPlayer===player)return true;
 try{return localStorage.getItem(DISCLOSURE_KEY)===player;}catch{return false;}
}
export function reviewPrivacyMarkup(english,ui){
 if(reviewDisclosed(ui))return '';
 return '<small data-review-disclosure data-i18n-ignore style="display:block;flex:0 0 auto;max-width:100%;overflow-wrap:anywhere;font:10px/1.25 system-ui;margin:2px 0">'+(english?'Privacy: when you save, only a 256px thumbnail of this submission may be processed by Cloudflare’s external service for evaluation. Account details and unfinished drafts are not sent; the image is not used for model training.':'隱私：儲存時，僅作品的256像素縮圖可能交由外部雲端服務處理。不傳帳戶資料或草稿，圖片不供模型訓練。')+'</small>';
}
export function submittedReviewThumbnail(ui,source,draw=null){
 const player=reviewPlayer(ui);
 if(player){disclosedPlayer=player;try{localStorage.setItem(DISCLOSURE_KEY,player);}catch{}}
 return reviewThumbnail(source,draw);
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
// Only an explicit Save following the privacy disclosure calls the API; nothing on pointer
// movement, frame updates or login. A timeout must never stop a game save.
export async function requestDrawingReview(network,{kind,value,requestId,image,consent}){
 if(!consent||!image||!requestId)return null;
 try{
  const subject=await reviewSubject(kind,value);if(!subject)return null;
  return await network.request('/api/drawing-review',{method:'POST',body:{kind,subject,requestId,image,consent:true},timeoutMs:8500});
 }catch{return null;}
}
export function reviewScoreLabel(result,english){
 return (english?'System rating: ':'系統評分：')+result.drawingScore+' / 100';
}
// Same continuous Wanted List perimeter, using its shared glyph atlas.
export function openDrawingReviewDialog(dialog,settings){
 dialog.classList.add('drawing-review-window');dialog.setAttribute('data-i18n-ignore','');
 const content=document.createElement('div');content.className='drawing-review-content';
 content.append(...dialog.childNodes);dialog.append(content);
 dialog.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{stopWantedFrame(dialog);dialog.remove();},{once:true});
 document.body.append(dialog);dialog.showModal();try{mountWantedFrame(dialog,settings);}catch(error){console.warn('Drawing review border unavailable',error);}
}
export function showWingAiReview(result,settings){
 if(!Number.isInteger(result?.drawingScore))return;
 const zh=uiLanguage()==='zh-Hant',dialog=document.createElement('dialog'),title=document.createElement('strong'),copy=document.createElement('p'),note=document.createElement('small'),button=document.createElement('button');
 dialog.id='wing-drawing-review';title.style.cssText='display:block;color:#142fb8;font-size:20px';
 title.textContent=reviewScoreLabel(result,!zh);copy.textContent=drawingComment(result.drawingComment,!zh,result.drawingScore);
 note.textContent=zh?'翅膀原有能力與素質不變。':'Original wing abilities and attributes are unchanged.';note.style.display='block';button.textContent=zh?'確認':'OK';dialog.append(title,copy,note,button);openDrawingReviewDialog(dialog,settings);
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
 <label><input type="checkbox" data-license> ${t('I accept the Meta Llama licence and acceptable use policy.','我同意 Meta Llama 授權及可接受使用政策。')}</label>
 <details data-license-documents><summary>${t('Read the licence and use policy (copy a link)','閱讀授權及使用政策（複製網址）')}</summary>
 <p>${t('Choose and copy a document URL to read it separately. These controls never leave the game or open a browser tab.','選取並複製文件網址後另行閱讀。這些按鈕不會跳離遊戲或開啟新分頁。')}</p>
 <label>${t('Licence','授權')}<input data-license-url readonly value="https://github.com/meta-llama/llama-models/blob/main/models/llama3_2/LICENSE"></label>
 <button data-license-copy="license" type="button">${t('Copy licence URL','複製授權網址')}</button>
 <label>${t('Use policy','使用政策')}<input data-use-policy-url readonly value="https://github.com/meta-llama/llama-models/blob/main/models/llama3_2/USE_POLICY.md"></label>
 <button data-license-copy="policy" type="button">${t('Copy use policy URL','複製使用政策網址')}</button>
 <small data-license-status role="status"></small></details>
 <div><button data-ai-enable type="button">${t('Enable live AI','啟用真實 AI')}</button> <button data-ai-disable type="button">${t('Disable live AI','停用真實 AI')}</button></div>
 <label>${t('Artwork type','作品類型')}<select data-ai-kind><option value="monster">${t('Monster','怪物')}</option><option value="boss">BOSS</option><option value="mask">${t('Headwear','頭飾')}</option><option value="wing">${t('Wings','翅膀')}</option></select></label>
 <label>${t('Your test image','你的測試作品')}<input data-ai-file type="file" accept="image/png,image/jpeg,image/webp"></label>
 <button data-ai-test type="button">${t('Test real AI critique','測試真實 AI 評語')}</button><p data-ai-result style="white-space:pre-wrap;overflow-wrap:anywhere" data-i18n-ignore role="status"></p>`;
 host.prepend(root);
 const $=q=>root.querySelector(q),state=$('[data-ai-state]'),result=$('[data-ai-result]'),path='/api/gm/drawing-review';
 // Keep third-party legal documents available without an anchor or popup sharing
 // the consent tap target. Clipboard access is optional; selecting the URL is
 // a fallback and neither path can navigate the game.
 for(const button of root.querySelectorAll('[data-license-copy]')){
  button.onclick=async()=>{
   if(!active())return;
   const input=$(button.dataset.licenseCopy==='license'?'[data-license-url]':'[data-use-policy-url]'),status=$('[data-license-status]');
   input.focus();input.select();
   try{await navigator.clipboard.writeText(input.value);if(active())status.textContent=t('URL copied.','已複製網址。');}
   catch{if(active())status.textContent=t('Select and copy the URL above.','請選取並複製上方網址。');}
  };
 }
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

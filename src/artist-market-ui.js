import {itemById} from './shared/catalog.js';
import {canListArtistWing,validArtistPrice} from './shared/artist-market.js';
import {uiLanguage} from './ui-language.js';
import {levelXpRequired} from './shared/player-stats.js';
import {drawingComment} from './shared/monster-drawing-score.js';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const t=(en,zh)=>uiLanguage()==='zh-Hant'?zh:en;
const fmt=n=>Number(n).toLocaleString('en-US');
const request=(ui,action,data)=>new Promise((resolve,reject)=>ui.emit('artist-market-action',{action,data,resolve,reject}));
function modal(title){
 const previous=document.getElementById('artist-market-dialog');previous?.close();previous?.remove();
 const dialog=document.createElement('dialog');dialog.id='artist-market-dialog';dialog.className='artist-market-dialog';
 const header=document.createElement('header'),heading=document.createElement('strong'),close=document.createElement('button');
 heading.textContent=title;close.type='button';close.textContent='×';close.setAttribute('aria-label',t('Close','關閉'));close.onclick=()=>dialog.close();
 header.append(heading,close);dialog.append(header);dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);return dialog;
}
// LIST ITEM uses BAG's normal grid and detail region, not a second dialog.
const skillNames={swipe:'揮拳／咬擊',stomp:'震地',beam:'光束',freeze:'冰凍',venom:'毒液'};
export function renderDrawnMonsterProgress(node,monster){
 const level=Math.max(1,Math.floor(Number(monster.level)||1)),required=levelXpRequired(level);
 const xp=Math.max(0,Math.min(required,Math.floor(Number(monster.xp)||0)));
 let bar=node.querySelector('progress'),label=node.querySelector('small');
 if(!bar||!label){
  bar=document.createElement('progress');bar.style.cssText='display:block;width:100%;height:9px';bar.setAttribute('aria-label','怪物經驗值');
  label=document.createElement('small');node.replaceChildren(label,bar);
 }
 const text='Lv '+level+' · XP '+fmt(xp)+' / '+fmt(required)+' · 距下級 '+fmt(required-xp);
 if(label.textContent!==text)label.textContent=text;
 if(bar.max!==required)bar.max=required;if(bar.value!==xp)bar.value=xp;
}
export function showGuardStats(ui,node,guard){
 if(!node||node.guardId===guard.id)return;
 node.guardId=guard.id;
 const progress=document.createElement('div'),details=document.createElement('div');
 renderDrawnMonsterProgress(progress,guard);details.textContent='讀取素質…';node.replaceChildren(progress,details);
 ui.emit('guard-detail',{id:guard.id,token:guard.token,resolve:stats=>{
  if(!node.isConnected||node.guardId!==guard.id)return;
  const {hp,maxHp,damage,skills,drive,path,pace}=stats;
  if(Number.isFinite(stats.level))renderDrawnMonsterProgress(progress,stats);
  const names=skills.map(s=>skillNames[s]||((itemById(s.replace(/^basic:/,''))?.name||s)+(s.startsWith('basic:')?'（普通）':'')));
  details.textContent='HP '+Math.ceil(hp)+' / '+maxHp+' · ATK '+damage+' · 減傷 '+(stats.defense||0)+'% · 移速 '+Math.round(100*pace)+'% · 積極度 '+drive+' · '+({direct:'直追',flank:'側翼包抄',weave:'蛇行'}[path]||path)+' · 技能 '+names.join('、');
  if(Number.isInteger(stats.drawingScore)){const rating=document.createElement('p');rating.style.margin='5px 0';rating.textContent=t('AI artistic rating: ','AI 藝術性評分：')+stats.drawingScore+'/100 · '+drawingComment(stats.drawingComment,uiLanguage()!=='zh-Hant');details.append(rating);}
 },reject:err=>{if(node.isConnected&&node.guardId===guard.id)details.textContent=err.message;}});
}
export function renderArtistListingDetail(ui,profile){
 const detail=ui.content.querySelector('#bag-detail');if(!detail)return;
 const guard=profile.guards?.find(g=>g.id===ui.artistListSelected);
 const wing=guard||(ui.world?.customWings||[]).find(w=>w.id===ui.artistListSelected&&canListArtistWing(profile,w));
 if(!wing){
  ui.artistListSelected=null;
  const eligible=profile.guards?.length||(ui.world?.customWings||[]).some(w=>canListArtistWing(profile,w));
  detail.innerHTML=eligible?esc(t('Select an item to set its price.','選擇物品以設定售價。')):'<p>'+esc(t('Draw a guardian or a wing.','請先繪製守護怪物或翅膀。'))+'</p><button type="button" data-artist-support>'+t('SUPPORT','贊助')+'</button>';
  const support=detail.querySelector('[data-artist-support]');if(support)support.onclick=()=>ui.openPanel('wing-shop');
  return;
 }
 const existing=detail.querySelector('form');
 const price=guard?.price||wing.artistListing?.price||0;
 if(existing?.dataset.artistWing===wing.id&&existing.dataset.price===String(price)&&(!guard||existing.dataset.live===String(guard.equipped)))return;
 detail.innerHTML='<form data-artist-wing="'+esc(wing.id)+'" class="artist-list-price"><strong>'+esc(wing.name)+'</strong><label>'+t('PRICE (COINS)','售價（金幣）')+' <input name="price" type="number" min="1" max="100000000" step="1" inputmode="numeric" required value="'+esc(guard?.price||wing.artistListing?.price||'')+'"></label><button type="submit">'+t('LIST FOR SALE','確認上架')+'</button><small role="status" data-market-error></small></form>';
 const form=detail.querySelector('form'),input=form.elements.price,button=form.querySelector('button'),status=form.querySelector('[data-market-error]');
 form.dataset.price=price;
 if(guard){
  form.dataset.live=guard.equipped;
  const title=form.querySelector('strong');
  title.textContent+=' · Lv '+guard.level;
  status.textContent=t('You keep your guardian after sale.','售出後仍保留自己的怪物。');
  const stats=document.createElement('div');form.before(stats);stats.before(title);
  showGuardStats(ui,stats,guard);
 }
 if(price){
  button.textContent=t('UPDATE PRICE','更新售價');
  const remove=document.createElement('button');remove.type='button';remove.dataset.artistWithdraw='';remove.textContent=t('UNLIST','下架');
  remove.onclick=async()=>{
   if(ui.artistListPending)return;
   ui.artistListPending=true;
   try{await request(ui,'artist-list',guard?{guardId:guard.id,withdraw:true}:{wingId:wing.id,withdraw:true});}
   catch(err){ui.toast(err.message);}
   finally{ui.artistListPending=false;if(ui.panelName==='bag')ui.renderPanel();}
  };
  button.after(remove);
 }
 form.onsubmit=async e=>{
  e.preventDefault();e.stopPropagation();if(ui.artistListPending)return;
  const value=input.valueAsNumber;if(!validArtistPrice(value)){status.textContent=t('Enter a valid whole-coin price.','請輸入有效的整數金幣售價。');return;}
  ui.artistListPending=true;button.disabled=true;input.disabled=true;status.textContent='';
  try{const result=await request(ui,'artist-list',guard?{guardId:guard.id,price:value}:{wingId:wing.id,price:value});if(!result?.artistListedWingId&&!result?.artistListedGuardId)throw Error('Listing not confirmed');if(form.isConnected)status.textContent=t('LISTED','已上架');}
  catch(err){if(form.isConnected)status.textContent=err.message;else ui.toast(err.message);}
  finally{ui.artistListPending=false;if(ui.panelName==='bag')ui.renderPanel();if(form.isConnected){button.disabled=false;input.disabled=false;}}
 };
}
export async function buyArtistItem(ui,button){
 if(ui.artistMarketPending)return;
 ui.artistMarketPending=true;button.disabled=true;
 try{const result=await request(ui,'artist-buy',{...(button.dataset.guardToken?{guardId:button.dataset.artistBuy,token:button.dataset.guardToken}:{wingId:button.dataset.artistBuy}),price:Number(button.dataset.artistPrice)});if(!result?.artistPurchasedWingId&&!result?.artistPurchasedGuardId)throw Error('Purchase not confirmed');}
 catch(err){ui.toast(err.message);}
 finally{ui.artistMarketPending=false;if(ui.panelName==='shop'&&ui.shopTab==='artist'){if(button.dataset.guardToken)ui.emit('guard-market-page',{page:ui.guardMarket?.page||0});ui.renderPanel();}}
}
export function updateArtistGift(ui,profile){
 const button=document.getElementById('artist-gift-button');if(!button)return;
 const gift=profile?.artistMarketGift,hidden=!gift?.coins;
 if(button.hidden!==hidden)button.hidden=hidden;
 if(!button.onclick)button.onclick=()=>void openArtistGift(ui);
}
async function openArtistGift(ui){
 const gift=ui.world?.profile?.artistMarketGift;if(!gift?.coins||ui.artistGiftClaimPending)return;
 ui.artistGiftClaimPending=true;
 const dialog=modal(t('ARTIST EARNINGS','藝術家交易收益')),summary=document.createElement('p'),status=document.createElement('p');
 const show=g=>{summary.textContent=t('Purchasing players: ','購買玩家人數：')+g.buyers+' · '+t('Earnings: ','收益：')+fmt(g.coins)+' COINS';};
 show(gift);status.setAttribute('role','status');status.textContent=t('Opening gift…','正在開啟禮物箱…');dialog.append(summary,status);dialog.show();
 try{
  const result=await request(ui,'artist-claim',{giftId:gift.id}),receipt=result?.artistClaim;
  if(!receipt)throw Error('Claim not confirmed');
  if(dialog.isConnected){show(receipt);status.textContent=t('CLAIMED','已領取')+' · +'+fmt(receipt.coins)+' COINS';}
  animateArtistWallet(ui,receipt);
 }catch(err){if(dialog.isConnected)status.textContent=err.message;else ui.toast(err.message);}
 finally{ui.artistGiftClaimPending=false;}
}
function animateArtistWallet(ui,receipt){
 const token={};ui.artistWalletAnimation=token;
 const node=document.getElementById('wallet');if(!node){ui.artistWalletAnimation=null;return;}
 const started=performance.now(),duration=950;
 node.textContent=String(receipt.before);
 const frame=now=>{
  if(ui.artistWalletAnimation!==token)return;
  const fraction=Math.min(1,Math.max(0,(now-started)/duration));
  node.textContent=String(receipt.before+Math.floor(receipt.coins*fraction));
  if(fraction<1){requestAnimationFrame(frame);return;}
  ui.artistWalletAnimation=null;node.textContent=String(ui.world?.profile?.wallet??receipt.after);
 };
 requestAnimationFrame(frame);
}

import {canListArtistWing,validArtistPrice} from './shared/artist-market.js';
import {uiLanguage} from './ui-language.js';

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
export function renderArtistListingDetail(ui,profile){
 const detail=ui.content.querySelector('#bag-detail');if(!detail)return;
 const guard=profile.guards?.find(g=>!g.equipped&&g.id===ui.artistListSelected);
 const wing=guard||(ui.world?.customWings||[]).find(w=>w.id===ui.artistListSelected&&canListArtistWing(profile,w));
 if(!wing){
  ui.artistListSelected=null;
  const eligible=profile.guards?.some(g=>!g.equipped)||(ui.world?.customWings||[]).some(w=>canListArtistWing(profile,w));
  detail.innerHTML=eligible?esc(t('Select an item to set its price.','選擇物品以設定售價。')):'<p>'+esc(t('Stow your monster to sell it or draw a wing.','請先收回守護怪物，或繪製翅膀。'))+'</p><button type="button" data-artist-support>'+t('SUPPORT','贊助')+'</button>';
  const support=detail.querySelector('[data-artist-support]');if(support)support.onclick=()=>ui.openPanel('wing-shop');
  return;
 }
 const existing=detail.querySelector('form');
 if(existing?.dataset.artistWing===wing.id&&(!guard||existing.dataset.price===String(guard.price)))return;
 detail.innerHTML='<form data-artist-wing="'+esc(wing.id)+'" class="artist-list-price"><strong>'+esc(wing.name)+'</strong><label>'+t('PRICE (COINS)','售價（金幣）')+' <input name="price" type="number" min="1" max="100000000" step="1" inputmode="numeric" required value="'+esc(guard?.price||wing.artistListing?.price||'')+'"></label><button type="submit">'+t('LIST FOR SALE','確認上架')+'</button><small role="status" data-market-error></small></form>';
 const form=detail.querySelector('form'),input=form.elements.price,button=form.querySelector('button'),status=form.querySelector('[data-market-error]');
 if(guard)form.dataset.price=guard.price;
 if(guard?.price){
  const remove=document.createElement('button');remove.type='button';remove.textContent=t('Unlist','下架');
  remove.onclick=async()=>{
   if(ui.artistListPending)return;
   ui.artistListPending=true;
   try{await request(ui,'artist-list',{guardId:guard.id,withdraw:true});}
   catch(err){ui.toast(err.message);}
   finally{ui.artistListPending=false;if(ui.panelName==='bag')ui.renderPanel();}
  };
  form.append(remove);
 }
 form.onsubmit=async e=>{
  e.preventDefault();e.stopPropagation();if(ui.artistListPending)return;
  const value=input.valueAsNumber;if(!validArtistPrice(value)){status.textContent=t('Enter a valid whole-coin price.','請輸入有效的整數金幣售價。');return;}
  ui.artistListPending=true;button.disabled=true;input.disabled=true;status.textContent='';
  try{const result=await request(ui,'artist-list',guard?{guardId:guard.id,price:value}:{wingId:wing.id,price:value});if(!result?.artistListedWingId&&!result?.artistListedGuardId)throw Error('Listing not confirmed');if(form.isConnected)status.textContent=t('LISTED','已上架');}
  catch(err){if(form.isConnected)status.textContent=err.message;else ui.toast(err.message);}
  finally{ui.artistListPending=false;if(guard&&ui.panelName==='bag')ui.renderPanel();if(form.isConnected){button.disabled=false;input.disabled=false;}}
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

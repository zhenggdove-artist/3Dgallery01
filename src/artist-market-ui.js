import {artistOwner,canListArtistWing,isArtistListing,validArtistPrice} from './shared/artist-market.js';
import {inventoryCapacity} from './shared/catalog.js';
import {previewMarkup,hydrateItemPreviews} from './item-preview.js';
import {patchShopContent} from './bag-dom.js';
import {uiLanguage} from './ui-language.js';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const t=(en,zh)=>uiLanguage()==='zh-Hant'?zh:en;
const fmt=n=>Number(n).toLocaleString('en-US');
const wallet=p=>p?.admin?p.artistMarketWallet:p?.wallet;
const request=(ui,action,data)=>new Promise((resolve,reject)=>ui.emit('artist-market-action',{action,data,resolve,reject}));
function modal(title){
 const previous=document.getElementById('artist-market-dialog');previous?.close();previous?.remove();
 const dialog=document.createElement('dialog');dialog.id='artist-market-dialog';dialog.className='artist-market-dialog';
 const header=document.createElement('header'),heading=document.createElement('strong'),close=document.createElement('button');
 heading.textContent=title;close.type='button';close.textContent='×';close.setAttribute('aria-label',t('Close','關閉'));close.onclick=()=>dialog.close();
 header.append(heading,close);dialog.append(header);dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);return dialog;
}
export function openArtistListing(ui){
 const profile=ui.world?.profile,items=(ui.world?.customWings||[]).filter(w=>canListArtistWing(profile,w));
 const dialog=modal(t('LIST ITEM','上架物品'));
 if(!items.length){
  const p=document.createElement('p');p.textContent=t('No eligible items to list. Visit Support to purchase a Wing Canvas and draw your own wings.','目前沒有可以上架的物品，可以先前往贊助購買翅膀畫布。');
  const button=document.createElement('button');button.type='button';button.textContent=t('SUPPORT','贊助');button.onclick=()=>{dialog.close();ui.openPanel('wing-shop');};
  dialog.append(p,button);dialog.showModal();return;
 }
 const form=document.createElement('form');
 form.innerHTML='<label>'+t('HAND-DRAWN WINGS','手繪翅膀')+'<select name="wing">'+items.map(w=>'<option value="'+esc(w.id)+'">'+esc(w.name)+'</option>').join('')+'</select></label><label>'+t('PRICE (COINS)','自訂售價（金幣）')+'<input name="price" type="number" min="1" max="100000000" step="1" inputmode="numeric" required></label><p data-market-error role="alert"></p><button class="artist-market-glow" type="submit">'+t('LIST FOR SALE','確認上架')+'</button>';
 const select=form.elements.wing,price=form.elements.price,button=form.querySelector('button'),error=form.querySelector('[data-market-error]');
 const update=()=>{const w=items.find(w=>w.id===select.value);price.value=String(w?.artistListing?.price??'');error.textContent='';};
 select.onchange=update;update();
 form.onsubmit=async e=>{
  e.preventDefault();if(button.disabled)return;
  const value=price.valueAsNumber;
  if(!validArtistPrice(value)){error.textContent=t('Enter a valid whole-coin price.','請輸入有效的整數金幣售價。');return;}
  button.disabled=true;select.disabled=true;price.disabled=true;error.textContent='';
  try{const result=await request(ui,'artist-list',{wingId:select.value,price:value});if(!result?.artistListedWingId)throw Error('Listing not confirmed');if(dialog.open)dialog.close();}
  catch(err){if(dialog.isConnected){error.textContent=err.message;button.disabled=false;select.disabled=false;price.disabled=false;}}
 };
 dialog.append(form);dialog.showModal();
}
const PAGE=12;
export function renderArtistMarket(ui,profile){
 const listings=(ui.world?.customWings||[]).filter(isArtistListing).sort((a,b)=>(b.updatedAt||b.createdAt||0)-(a.updatedAt||a.createdAt||0));
 const pages=Math.max(1,Math.ceil(listings.length/PAGE)),page=Math.max(0,Math.min(pages-1,ui.artistMarketPage||0));
 ui.artistMarketPage=page;
 const owned=new Set(profile.inventory||[]),selected=listings.find(w=>w.id===ui.shopSelectedKey);
 const current=wallet(profile);
 const pageItems=listings.slice(page*PAGE,(page+1)*PAGE);
 const detail=selected?'<section class="artist-market-detail"><strong>'+esc(selected.name)+'</strong><small>'+esc(selected.artistListing.seller)+'</small><b>'+fmt(selected.artistListing.price)+' COINS</b><button type="button" data-artist-buy="'+esc(selected.id)+'" data-artist-price="'+selected.artistListing.price+'" '+(owned.has(selected.id)||artistOwner(selected)===profile.key||Number(current)<selected.artistListing.price||(profile.inventory?.length||0)>=inventoryCapacity(profile)||ui.artistMarketPending?'disabled':'')+'>'+ (artistOwner(selected)===profile.key?t('YOUR WORK','你的作品'):owned.has(selected.id)?t('ALREADY OWNED','已持有'):Number(current)<selected.artistListing.price?t('NOT ENOUGH COINS','金幣不足'):(profile.inventory?.length||0)>=inventoryCapacity(profile)?t('BAG FULL','背包已滿'):t('BUY','購買'))+'</button></section>':'<p>'+t('Select an artist item.','選擇一件藝術家商品。')+'</p>';
 const markup='<div class="armory-balance"><span>ARTIST STUFF</span><b>'+fmt(current||0)+' COINS</b></div><nav class="shop-tabs"><div class="shop-tab-row"><button type="button" data-shop-tab="wings">'+t('WINGS','翅膀')+'</button><button type="button" class="artist-market-glow" aria-pressed="true">ARTIST STUFF</button></div></nav><div class="shop-layout '+(selected?'has-selection':'')+'"><div class="shop-grid" role="group" aria-label="Artist Stuff">'+(pageItems.map(w=>'<button type="button" class="bag-cell shop-cell '+(w===selected?'selected':'')+'" data-shop-select="'+esc(w.id)+'" aria-pressed="'+(w===selected)+'" title="'+esc(w.name)+'">'+previewMarkup(w,{defer:true})+'<span class="shop-cell-name">'+esc(w.name)+' · '+fmt(w.artistListing.price)+'</span></button>').join('')||'<p>'+t('No artist items listed yet.','目前沒有藝術家商品上架。')+'</p>')+'</div><div class="shop-detail">'+(selected?'<button type="button" class="shop-close-detail" data-close-shop-detail>BACK TO ITEMS</button>':'')+detail+'</div></div><nav class="artist-market-pages"><button type="button" data-artist-page="'+(page-1)+'" '+(page===0?'disabled':'')+'>‹</button><span>'+(page+1)+' / '+pages+'</span><button type="button" data-artist-page="'+(page+1)+'" '+(page+1>=pages?'disabled':'')+'>›</button></nav>';
 patchShopContent(ui.content,markup);
 void hydrateItemPreviews(ui.content);
}
export async function buyArtistItem(ui,button){
 if(ui.artistMarketPending)return;
 ui.artistMarketPending=true;button.disabled=true;
 try{const result=await request(ui,'artist-buy',{wingId:button.dataset.artistBuy,price:Number(button.dataset.artistPrice)});if(!result?.artistPurchasedWingId)throw Error('Purchase not confirmed');}
 catch(err){ui.toast(err.message);}
 finally{ui.artistMarketPending=false;if(ui.panelName==='shop'&&ui.shopTab==='artist')ui.renderPanel();}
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
 show(gift);status.setAttribute('role','status');status.textContent=t('Opening gift…','正在開啟禮物箱…');dialog.append(summary,status);dialog.showModal();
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

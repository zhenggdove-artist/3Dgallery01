import {itemById} from './shared/catalog.js';
import {canListArtistWing,validArtistPrice} from './shared/artist-market.js';
import {uiLanguage} from './ui-language.js';
import {levelXpRequired} from './shared/player-stats.js';
import {drawingComment} from './shared/monster-drawing-score.js';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const t=(en,zh)=>uiLanguage()==='zh-Hant'?zh:en;
// The creator is assigned by the server at drawing time. Never infer it from
// ownerKey or an offer's seller: a sold guardian may belong to someone else.
export function artistCredit(item){
 const name=typeof item?.artistName==='string'?item.artistName.trim():'';
 return name?t('Artist: ','作者：')+name:item&&(item.drawn===true||item.design==='painted-wing'||item.design==='painted-mask'||item.media&&Number.isFinite(item.level))?t('Artist: not recorded','作者：未記錄'):'';
}
export function artistCreditMarkup(item){
 const credit=artistCredit(item);
 return credit?'<div class="artist-credit" data-i18n-ignore>'+esc(credit)+'</div>':'';
}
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
function updateGuardDetailText(ui,node,guard,stats){
 const live=!guard.token&&guard.equipped&&ui.world?.monsters?.find(m=>m.id===guard.id&&m.active);
 const hp=live?.hp??stats.hp,maxHp=live?.maxHp??stats.maxHp,damage=live?.damage??stats.damage;
 const language=uiLanguage();
 if(node.guardTextStats===stats&&node.guardTextHp===hp&&node.guardTextMaxHp===maxHp&&node.guardTextDamage===damage&&node.guardTextLanguage===language)return;
 node.guardTextStats=stats;node.guardTextHp=hp;node.guardTextMaxHp=maxHp;node.guardTextDamage=damage;node.guardTextLanguage=language;
 const {drive,path,pace}=stats;
 const names=(stats.skills||[]).map(s=>skillNames[s]||((itemById(s.replace(/^basic:/,''))?.name||s)+(s.startsWith('basic:')?'（普通）':'')));
 const line='HP '+Math.ceil(hp)+' / '+maxHp+' · ATK '+damage+' · 減傷 '+(stats.defense||0)+'% · 移速 '+Math.round(100*pace)+'% · 積極度 '+drive+' · '+({direct:'直追',flank:'側翼包抄',weave:'蛇行'}[path]||path)+' · 技能 '+names.join('、');
 const rating=Number.isInteger(stats.drawingScore)?(stats.drawingComment?.source==='ai'?t('Artistic rating (AI + game): ','藝術性評分（AI＋遊戲）：'):t('Local artistic rating: ','遊戲藝術性評分：'))+stats.drawingScore+'/100 · '+drawingComment(stats.drawingComment,uiLanguage()!=='zh-Hant',stats.drawingScore):'';
 if(node.guardDetailLine.textContent!==line)node.guardDetailLine.textContent=line;
 if(node.guardRating.textContent!==rating)node.guardRating.textContent=rating;
 if(node.guardRating.hidden===!!rating)node.guardRating.hidden=!rating;
}
export function showGuardStats(ui,node,guard,{retry=false}={}){
 if(!node)return;
 const identity=guard.id+'|'+(guard.token||'');
 if(node.guardIdentity!==identity||!node.guardProgress){
  node.guardIdentity=identity;node.guardRequestKey=null;node.guardStats=null;node.guardTextStats=null;node.guardError=false;
  node.guardArtist=document.createElement('div');node.guardArtist.className='artist-credit';node.guardArtist.setAttribute('data-i18n-ignore','');node.guardArtist.hidden=true;
  node.guardProgress=document.createElement('div');node.guardDetailLine=document.createElement('div');
  node.guardRating=document.createElement('p');node.guardRating.setAttribute('data-i18n-ignore','');node.guardRating.style.margin='5px 0';node.guardRating.hidden=true;
  node.guardDetailLine.textContent='讀取素質…';
  node.replaceChildren(node.guardArtist,node.guardProgress,node.guardDetailLine,node.guardRating);
 }
 node.guardCurrent=guard;
 const credit=artistCredit(guard)||artistCredit(node.guardStats);if(node.guardArtist.textContent!==credit)node.guardArtist.textContent=credit;if(node.guardArtist.hidden===!!credit)node.guardArtist.hidden=!credit;
 // The BAG receipt is the freshest source of XP, even while the detail
 // request is in flight. Never let a delayed reply roll back the bar.
 renderDrawnMonsterProgress(node.guardProgress,Number.isFinite(guard.xp)||!node.guardStats?guard:node.guardStats);
 if(node.guardStats)updateGuardDetailText(ui,node,guard,node.guardStats);
 // Skills can change at level-up and packed/summoned stats may differ.
 // XP-only snapshots never trigger extra HTTP or replace the selected view.
 const key=identity+'|'+guard.level+'|'+(!!guard.equipped);
 if(node.guardRequestKey===key&&!(retry&&node.guardError))return;
 node.guardRequestKey=key;node.guardError=false;
 const request=Symbol('guard-detail');node.guardRequest=request;
 ui.emit('guard-detail',{id:guard.id,token:guard.token,resolve:stats=>{
  if(!node.isConnected||node.guardRequest!==request)return;
  const current=node.guardCurrent;node.guardStats=stats;
  const credit=artistCredit(current)||artistCredit(stats);if(node.guardArtist.textContent!==credit)node.guardArtist.textContent=credit;if(node.guardArtist.hidden===!!credit)node.guardArtist.hidden=!credit;
  if(Number.isFinite(stats.level)&&(!Number.isFinite(current.xp)||!Number.isFinite(current.level)||stats.level>current.level))renderDrawnMonsterProgress(node.guardProgress,stats);
  else renderDrawnMonsterProgress(node.guardProgress,current);
  updateGuardDetailText(ui,node,current,stats);
 },reject:err=>{
  if(node.isConnected&&node.guardRequest===request){node.guardError=true;node.guardDetailLine.textContent=err.message;}
 }});
}
export function renderArtistListingDetail(ui,profile){
 const detail=ui.content.querySelector('#bag-detail');if(!detail)return;
 const guard=profile.guards?.find(g=>g.id===ui.artistListSelected);
 const wing=guard||(ui.world?.customWings||[]).find(w=>w.id===ui.artistListSelected&&canListArtistWing(profile,w));
 if(!wing){
  ui.artistListSelected=null;
  const eligible=profile.guards?.length||(ui.world?.customWings||[]).some(w=>canListArtistWing(profile,w));
  detail.innerHTML=eligible?esc(t('Select an item to set its price.','選擇物品以設定售價。')):'<p>'+esc(t('Draw a guardian, wing or mask.','請先繪製守護怪物、翅膀或面具。'))+'</p><button type="button" data-artist-support>'+t('SUPPORT','贊助')+'</button>';
  const support=detail.querySelector('[data-artist-support]');if(support)support.onclick=()=>ui.openPanel('wing-shop');
  return;
 }
 const existing=detail.querySelector('form');
 const price=guard?.price||wing.artistListing?.price||0;
 if(existing?.dataset.artistWing===wing.id&&existing.dataset.price===String(price)&&(!guard||existing.dataset.live===String(guard.equipped))){
  const credit=existing.querySelector('.artist-credit');
  if(credit){const label=artistCredit(wing);if(credit.textContent!==label)credit.textContent=label;credit.hidden=!label;}
  if(guard)showGuardStats(ui,detail.querySelector('[data-list-guard-stats]'),guard);
  return;
 }
 detail.innerHTML='<form data-artist-wing="'+esc(wing.id)+'" class="artist-list-price"><strong>'+esc(wing.name)+'</strong>'+(guard?'':'<div class="artist-credit" data-i18n-ignore '+(artistCredit(wing)?'':'hidden')+'>'+esc(artistCredit(wing))+'</div>')+'<label>'+t('PRICE (COINS)','售價（金幣）')+' <input name="price" type="number" min="1" max="100000000" step="1" inputmode="numeric" required value="'+esc(guard?.price||wing.artistListing?.price||'')+'"></label><button type="submit">'+t('LIST FOR SALE','確認上架')+'</button><small role="status" data-market-error></small></form>';
 const form=detail.querySelector('form'),input=form.elements.price,button=form.querySelector('button'),status=form.querySelector('[data-market-error]');
 form.dataset.price=price;
 if(guard){
  form.dataset.live=guard.equipped;
  const title=form.querySelector('strong');
  title.textContent+=' · Lv '+guard.level;
  status.textContent=t('You keep your guardian after sale.','售出後仍保留自己的怪物。');
  const stats=document.createElement('div');stats.dataset.listGuardStats='';form.before(stats);stats.before(title);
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

// Shared, versioned settings for the public entry screens; no image bytes in world snapshots.
export const ENTRY_GUIDE_DEFAULT="《GGTEMPLE》 是一座自由的虛擬藝廊。\n在這裡您可以點選 BUILD 功能上傳您的作品自由參與展出，\n或透過點選PAINT在周邊建築物上塗鴉。\n您可以將地圖上其他人的作品盜賣給地圖上的藏家快速賺取金錢\n接著在右上的功能欄位點選SHOP 可購買各種商品\n如果您還喜歡這個空間可以點選SUPPORT贊助GGdove NT$30，\n贊助後您的帳號可獲得一雙能自由塗鴉造型的永久翅膀。\nＡ鍵：攻擊／長按蓄氣／拿起／投擲物品";
export const ENTRY_GUIDE_EN_DEFAULT="GGTEMPLE is an open virtual gallery.\nUse BUILD to upload your work and exhibit freely.\nUse PAINT to leave graffiti on surrounding buildings.\nYou can steal and sell other people's artworks to collectors on the map to earn money quickly.\nOpen SHOP from the menu at the top right to buy items.\nIf you enjoy this space, you can support GGdove with NT$30 through SUPPORT.\nYour account will receive a permanent pair of wings that you can customise by drawing.\nA button: Attack / Hold to charge / Pick up / Throw items";
export const ENTRY_DEVICES=Object.freeze(['desktop','mobile']);
export const ENTRY_IMAGE_MAX=5*1024*1024;
const bounded=(v,fallback,min,max)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,Math.round(v))):fallback;
const imageId=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/i.test(v)?v:null;
export function normalizeEntrySettings(value){
 const s=value||{},size=d=>({width:bounded(s.loadingSize?.[d]?.width,480,160,1000),height:bounded(s.loadingSize?.[d]?.height,0,0,700)});
 return {revision:bounded(s.revision,0,0,Number.MAX_SAFE_INTEGER),guide:typeof s.guide==='string'&&s.guide.length<=4000?s.guide:ENTRY_GUIDE_DEFAULT,
  guideEn:typeof s.guideEn==='string'&&s.guideEn.length<=4000&&s.guideEn.trim()?s.guideEn:ENTRY_GUIDE_EN_DEFAULT,
  loadingBackground:{desktop:imageId(s.loadingBackground?.desktop),mobile:imageId(s.loadingBackground?.mobile)},
  loadingSize:{desktop:size('desktop'),mobile:size('mobile')},
  loadingOpacity:bounded(s.loadingOpacity,100,10,100),loginOpacity:bounded(s.loginOpacity,100,10,100)};
}
export function updateEntrySettings(current,patch){
 const old=normalizeEntrySettings(current);
 if(typeof patch?.guide!=='string'||patch.guide.length>4000||!patch.guide.trim())throw Error('操作說明須為 1–4000 字');
 // Older GM clients omit guideEn; preserve the saved English text.
 const guideEn=Object.hasOwn(patch,'guideEn')?patch.guideEn:old.guideEn;
 if(typeof guideEn!=='string'||guideEn.length>4000||!guideEn.trim())throw Error('英文操作說明須為 1–4000 字');
 for(const d of ENTRY_DEVICES){const v=patch.loadingSize?.[d];if(!v||!Number.isInteger(v.width)||v.width<160||v.width>1000||!Number.isInteger(v.height)||v.height!==0&&(v.height<100||v.height>700))throw Error('Invalid loading window size');}
 for(const key of ['loadingOpacity','loginOpacity'])if(!Number.isInteger(patch[key])||patch[key]<10||patch[key]>100)throw Error('Invalid opacity');
 return normalizeEntrySettings({...old,guide:patch.guide.replace(/\r\n?/g,'\n'),guideEn:guideEn.replace(/\r\n?/g,'\n'),loadingSize:patch.loadingSize,loadingOpacity:patch.loadingOpacity,loginOpacity:patch.loginOpacity,revision:old.revision+1});
}
export const entryImageType=(type,b)=>b.length>=12&&(type==='image/png'?b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10:type==='image/jpeg'?b[0]===255&&b[1]===216&&b[2]===255:type==='image/webp'?String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP':false);

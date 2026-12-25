// Shared immutable request identity and bounded game score blending.
// AI output is advisory; only the Worker can supply a verified receipt.
export const AI_REVIEW_MODEL='@cf/meta/llama-3.2-11b-vision-instruct';
export const AI_REVIEW_KINDS=Object.freeze(['monster','boss','mask','wing']);
export function reviewKind(action){return ({'redeem-monster-scroll':'monster','redeem-boss-scroll':'boss','gm-enemy-spawn':'monster','create-preview-mask':'mask','redeem-wing-design':'wing'})[action]||null;}
export async function reviewSubject(kind,value){
 if(kind==='monster'||kind==='boss')return typeof value==='string'&&/^[0-9a-f-]{36}$/i.test(value)?value:null;
 if(!['mask','wing'].includes(kind)||!value||typeof value!=='object')return null;
 const bytes=new TextEncoder().encode(JSON.stringify(value));
 if(bytes.length>320000)return null;
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
}
export function parseAiCritique(raw){
 if(typeof raw!=='string'||raw.length>2000)return null;
 let data;try{data=JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,''));}catch{return null;}
 if(!Number.isInteger(data?.score)||data.score<0||data.score>100)return null;
 const valid=v=>typeof v==='string'&&v.trim().length>=12&&v.trim().length<=280&&!/[<>\x00-\x1f\x7f]/.test(v)&&!/(?:https?:\/\/|\b(?:kill yourself|go die|kys)\b|去死|自殺吧)/i.test(v);
 if(!valid(data.zh)||!valid(data.en)||!/[\u3400-\u9fff]/.test(data.zh)||!/[a-zA-Z]/.test(data.en))return null;
 return {score:data.score,zh:data.zh.trim(),en:data.en.trim()};
}
export function blendedDrawingReview(local,verified){
 if(!verified||!Number.isInteger(verified.score))return local;
 // Keep the rubric authoritative enough to prevent a lucky or manipulated
 // visual review from radically changing the established combat curve.
 const raw=Math.round(local.score*.7+verified.score*.3);
 const score=Math.min(100,Math.max(0,Math.min(local.score+15,Math.max(local.score-15,raw))));
 return {score:local.score<=30?Math.min(35,score):score,comment:aiComment(verified)};
}
export const aiComment=verified=>({zh:verified.zh,en:verified.en,aiScore:verified.score,source:'ai'});

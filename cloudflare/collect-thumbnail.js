import {collectLOD} from './art-media.js';
const LIMIT=8192;
const headers=mime=>({'Content-Type':mime,'X-Content-Type-Options':'nosniff','Cache-Control':'public,max-age=31536000,immutable'});
export function validCollectJpeg(b){
 if(!(b instanceof Uint8Array)||b.length<12||b.length>LIMIT||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)return false;
 let i=2;while(i+8<=b.length){if(b[i++]!==255)return false;while(b[i]===255)i++;const mark=b[i++],n=b[i]*256+b[i+1];if(n<2||i+n>b.length||mark===0xda)return false;
 if(mark===0xc0||mark===0xc2){const h=b[i+3]*256+b[i+4],w=b[i+5]*256+b[i+6];return n>=8&&b[i+2]===8&&w>0&&h>0&&w<=96&&h<=96;}i+=n;}return false;
}
function canPublishCollectThumbnail(room,session,id){
 const media=room.sql.exec('SELECT owner FROM art_media WHERE id=?',id).toArray()[0];
 return !!media&&(media.owner===session.profile_key||room.readWorld().profiles?.[session.profile_key]?.admin===true);
}
export async function uploadCollectThumbnail(room,request,session,id){
 if(!canPublishCollectThumbnail(room,session,id))return Response.json({error:'Artwork unavailable'},{status:403});
 if(room.sql.exec('SELECT 1 FROM collect_thumbnails WHERE media_id=?',id).toArray().length)return Response.json({ok:true});
 if(!room.consumeRate('collect-thumb:'+session.profile_key,24,60000))return Response.json({error:'Too many requests'},{status:429});
 const reader=request.body?.getReader();if(!reader)return Response.json({error:'Missing thumbnail'},{status:400});
 const out=new Uint8Array(LIMIT);let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(n+value.length>LIMIT){await reader.cancel();return Response.json({error:'Thumbnail too large'},{status:413});}out.set(value,n);n+=value.length;}}finally{reader.releaseLock();}
 const bytes=out.slice(0,n);if(!validCollectJpeg(bytes))return Response.json({error:'Invalid thumbnail'},{status:400});
 if(!canPublishCollectThumbnail(room,session,id))return Response.json({error:'Artwork unavailable'},{status:404});
 room.sql.exec('INSERT OR IGNORE INTO collect_thumbnails VALUES(?,?,?)',id,'image/jpeg',bytes);return Response.json({ok:true});
}
function u32(n){return new Uint8Array([n>>>24,n>>>16,n>>>8,n]);}
function concat(parts){const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let i=0;for(const p of parts){out.set(p,i);i+=p.length;}return out;}
function chunk(name,bytes){const body=concat([new TextEncoder().encode(name),bytes]);let crc=0xffffffff;for(const b of body){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return concat([u32(bytes.length),body,u32((crc^0xffffffff)>>>0)]);}
export async function encodeCollectPng({width,height,data}){
 const scan=new Uint8Array(height*(1+width*4));for(let y=0;y<height;y++)scan.set(data.subarray(y*width*4,(y+1)*width*4),y*(1+width*4)+1);
 const compressed=new Uint8Array(await new Response(new Blob([scan]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
 return concat([new Uint8Array([137,80,78,71,13,10,26,10]),chunk('IHDR',concat([u32(width),u32(height),new Uint8Array([8,6,0,0,0])])),chunk('IDAT',compressed),chunk('IEND',new Uint8Array())]);
}
export async function getCollectThumbnail(room,id){
 const found=room.sql.exec('SELECT mime,bytes FROM collect_thumbnails WHERE media_id=?',id).toArray()[0];
 if(found)return new Response(found.bytes,{headers:headers(found.mime)});
 const lod=collectLOD(room.sql,id);if(!lod)return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
 const png=await encodeCollectPng(lod);room.sql.exec('INSERT OR IGNORE INTO collect_thumbnails VALUES(?,?,?)',id,'image/png',png);
 return new Response(png,{headers:headers('image/png')});
}

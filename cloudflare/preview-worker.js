// The preview has a separate named Worker and a separate local DO namespace.
// No production URL, token, secret or database binding is used for API traffic.
import production,{TempleRoom as BaseTempleRoom} from './worker.js';
import {COLLECT_SNAPSHOT} from './preview-collect.generated.js';
import {seedPreviewCollect} from './preview-collect-seed.js';
import {LARGE_ASSETS,PREVIEW_SHA} from './preview-assets.generated.js';
export class TempleRoom extends BaseTempleRoom {constructor(ctx,env){super(ctx,env);seedPreviewCollect(this,COLLECT_SNAPSHOT);}}
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}});
const exhibits=new Map(COLLECT_SNAPSHOT.rows.map(a=>[a.key,a]));
async function exhibitionMedia(request,env,url,kind,key){
 const a=exhibits.get(key),lod=kind==='lod';
 if(!a||(lod&&!a.lodV1))return new Response(null,{status:404});
 const source=new URL('/exhibition/'+key+(lod?'.lod':'.bin'),url);
 const range=request.headers.get('Range');
 const asset=await env.ASSETS.fetch(new Request(source,{method:request.method,headers:range?{Range:range}:{}}));
 if(!asset.ok)return asset;
 const headers=new Headers(asset.headers);
 headers.set('Content-Type',lod?'application/octet-stream':a.mime);
 headers.set('Cache-Control','public,max-age=86400,immutable');
 headers.set('Accept-Ranges','bytes');
 headers.set('X-Content-Type-Options','nosniff');
 if(range&&asset.status===200&&request.method==='GET'&&!lod){
  const match=/^bytes=(\d*)-(\d*)$/.exec(range);
  if(match&&(match[1]||match[2])){
   const start=match[1]?Number(match[1]):Math.max(0,a.size-Number(match[2]));
   const end=match[1]&&match[2]?Math.min(Number(match[2]),a.size-1):a.size-1;
   if(start>end){await asset.body.cancel();return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+a.size}});}
   headers.set('Content-Range','bytes '+start+'-'+end+'/'+a.size);
   headers.set('Content-Length',String(end-start+1));
   return new Response((await asset.arrayBuffer()).slice(start,end+1),{status:206,headers});
  }
 }
 return new Response(asset.body,{status:asset.status,headers});
}
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(env.TEMPLE_PREVIEW!=='true'||env.PREVIEW_SHA!==PREVIEW_SHA||env.FIREBASE_PROJECT_ID)return json({error:'Preview isolation check failed'},503);
 if(url.pathname==='/__preview')return json({preview:true,sha:PREVIEW_SHA});
 const exhibit=/^\/api\/art-(media|lod)\/preview-collect-media-([a-f0-9]{32})$/.exec(url.pathname);
 if(exhibit&&['GET','HEAD'].includes(request.method))return exhibitionMedia(request,env,url,exhibit[1],exhibit[2]);
 if(url.pathname.startsWith('/api/wing-pay/'))return json({error:'Real payments are disabled in preview'},403);
 if(url.pathname.startsWith('/api/')||url.pathname==='/health')return production.fetch(request,env);
 let path;try{path=decodeURIComponent(url.pathname.slice(1));}catch{return json({error:'Invalid path'},400);}
 if(LARGE_ASSETS.includes(path)&&['GET','HEAD'].includes(request.method)){
  // Only tracked files above Workers Assets' per-file limit are fetched.
  // Pin to the reviewed Git commit, never fetch the live production client.
  const asset='https://raw.githubusercontent.com/zhenggdove-artist/3Dgallery01/'+PREVIEW_SHA+'/'+path.split('/').map(encodeURIComponent).join('/');
  const headers=new Headers();if(request.headers.has('Range'))headers.set('Range',request.headers.get('Range'));
  const upstream=await fetch(asset,{method:request.method,headers});
  if(!upstream.ok)return json({error:'Pinned preview asset unavailable'},upstream.status);
  const out=new Headers(upstream.headers);out.set('Cache-Control','public,max-age=86400');out.set('X-Robots-Tag','noindex, nofollow');
  return new Response(upstream.body,{status:upstream.status,headers:out});
 }
 const result=await env.ASSETS.fetch(request),headers=new Headers(result.headers);headers.set('X-Robots-Tag','noindex, nofollow');if(path===''||path==='index.html'||path==='temple-config.js'||path==='preview-banner.js')headers.set('Cache-Control','no-store');
 return new Response(result.body,{status:result.status,headers});
}};

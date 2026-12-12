// The preview has a separate named Worker and a separate local DO namespace.
// No production URL, token, secret or database binding is used for API traffic.
import production,{TempleRoom as BaseTempleRoom} from './worker.js';
import {COLLECT_SNAPSHOT} from './preview-collect.generated.js';
import {seedPreviewCollect} from './preview-collect-seed.js';
import {LARGE_ASSETS,PREVIEW_SHA} from './preview-assets.generated.js';
export class TempleRoom extends BaseTempleRoom {constructor(ctx,env){super(ctx,env);seedPreviewCollect(this,COLLECT_SNAPSHOT);}}
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}});
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(env.TEMPLE_PREVIEW!=='true'||env.PREVIEW_SHA!==PREVIEW_SHA||env.FIREBASE_PROJECT_ID)return json({error:'Preview isolation check failed'},503);
 if(url.pathname==='/__preview')return json({preview:true,sha:PREVIEW_SHA});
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

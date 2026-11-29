// Server-only release gateway. No GitHub credential is ever returned to a client.
// Merge the exact tested preview SHA; never push refs, force-push, or bypass CI.
const REPO='zhenggdove-artist/3Dgallery01',REQUIRED=['Deploy Temple Preview','Temple regression','GGTEMPLE Regression'];
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function checkPreviewRelease(token,sha,githubFetch=fetch){
 const api=async(path,options={})=>{
  const response=await githubFetch('https://api.github.com/repos/'+REPO+path,{...options,headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28','User-Agent':'GGTEMPLE-preview-release',...(options.headers||{})},signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('GitHub API rejected release check (HTTP '+response.status+')');
  return response.json();
 };
 const [pulls,main,preview,runs]=await Promise.all([api('/pulls?state=open&head=zhenggdove-artist:preview&base=main'),api('/branches/main'),api('/branches/preview'),api('/actions/runs?head_sha='+sha+'&per_page=100')]);
 const pr=pulls.find(p=>p.head?.sha===sha&&p.head?.repo?.full_name===REPO&&p.base?.ref==='main'&&p.base?.repo?.full_name===REPO);
 if(preview.commit?.sha!==sha)throw Error('Current preview does not match the latest revision (live '+sha.slice(0,8)+', GitHub '+String(preview.commit?.sha||'unknown').slice(0,8)+'). Deploy and test the latest preview before publishing.');
 if(!pr||pr.draft)throw Error('Current preview does not match an open non-draft PR to main');
 const detail=await api('/pulls/'+pr.number);
 if(detail.head?.sha!==sha||detail.base?.sha!==main.commit?.sha||detail.mergeable!==true)throw Error('PR changed or is not mergeable');
 const compare=await api('/compare/'+main.commit.sha+'...'+sha);
 if(compare.merge_base_commit?.sha!==main.commit.sha||compare.status!=='ahead')throw Error('Preview is not up to date with main');
 for(const name of REQUIRED){
  const latest=(runs.workflow_runs||[]).filter(r=>r.name===name&&r.head_sha===sha).sort((a,b)=>Number(b.id)-Number(a.id))[0];
  if(latest?.status!=='completed'||latest.conclusion!=='success')throw Error(name+' has not passed for this exact revision');
 }
 return {pr:pr.number,sha,base:main.commit.sha,api};
}
export async function previewReleaseApi(room,request,session,url,githubFetch=fetch){
 if(room.env.TEMPLE_PREVIEW!=='true'||!room.readWorld().profiles?.[session.profile_key]?.admin)return json({error:'Preview GM only'},403);
 if(request.headers.get('Origin')!==url.origin&&request.method==='POST')return json({error:'Same-origin release required'},403);
 if(!room.consumeRate('preview-release:'+session.profile_key,6,60000))return json({error:'Too many release requests'},429);
 const token=room.env.TEMPLE_RELEASE_GITHUB_TOKEN,sha=room.env.PREVIEW_SHA;
 if(!token)return json({error:'Configure TEMPLE_RELEASE_GITHUB_TOKEN in preview only'},503);
 if(!/^[a-f0-9]{40}$/.test(sha||''))return json({error:'Preview revision unavailable'},503);
 try{
  let body=null;if(request.method==='POST'){const text=await request.text();if(text.length>512)return json({error:'Invalid release request'},400);body=JSON.parse(text);if(body.sha!==sha||body.confirm!==true)return json({error:'Confirm the exact preview revision'},409);}
  const checked=await checkPreviewRelease(token,sha,githubFetch);
  if(request.method==='GET')return json({ready:true,sha,pr:checked.pr,base:checked.base});
  if(body.base!==checked.base||body.pr!==checked.pr)return json({error:'Release changed; review again'},409);
  const result=await checked.api('/pulls/'+checked.pr+'/merge',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({sha,merge_method:'merge'})});
  if(!result.merged)return json({error:'GitHub did not merge the PR'},409);
  return json({merged:true,sha:result.sha,pr:checked.pr});
 }catch(error){return json({error:String(error.message||'Release failed')},409);}
}

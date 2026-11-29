// CI only. Never print binding values, API response bodies or Wrangler raw output.
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const worker='temple-arena-preview',keys=['TEMPLE_ADMIN_KEY','TEMPLE_RELEASE_GITHUB_TOKEN'];
export function planPreviewCredentials(bindings,supplied={}){
 const upload={},sources={};
 for(const key of keys){
  const b=bindings.find(x=>x.name===key);
  if(b?.type==='secret_text'){sources[key]='existing encrypted binding';continue;}
  if(typeof supplied[key]==='string'&&supplied[key].length){upload[key]=supplied[key];sources[key]='repository encrypted credential';continue;}
  if(b?.type==='plain_text'&&typeof b.text==='string'&&b.text.length){upload[key]=b.text;sources[key]='convert existing plaintext binding in the same Worker';continue;}
  sources[key]='missing or unsupported binding type';
 }
 return {upload,sources,missing:keys.filter(k=>sources[k]==='missing or unsupported binding type')};
}
async function main(){
 const config=JSON.parse(readFileSync('wrangler.preview.jsonc','utf8'));
 if(config.name!==worker||config.vars.TEMPLE_PREVIEW!=='true'||config.keep_vars!==false||config.durable_objects.bindings.some(b=>b.script_name)||config.secrets?.required?.join(',')!==keys.join(','))throw Error('Unsafe Preview configuration');
 const account=process.env.CLOUDFLARE_ACCOUNT_ID,token=process.env.CLOUDFLARE_API_TOKEN,sha=process.env.GITHUB_SHA;
 if(!account||!token||!/^[a-f0-9]{40}$/.test(sha||''))throw Error('Missing deployment identity');
 const base='https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(account)+'/workers';
 async function get(path){
  const resp=await fetch(base+path,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});
  const data=await resp.json();
  if(!resp.ok||!data.success)throw Error('Cloudflare metadata request failed: HTTP '+resp.status);
  return data.result;
 }
 const scope='/scripts/'+worker;
 // Read only binding metadata on the already configured, isolated Worker.
 const settings=async()=>{const data=await get(scope+'/settings');if(!Array.isArray(data.bindings))throw Error('Worker binding metadata unavailable');return data.bindings;};
 const bindings=await settings();
 const supplied={TEMPLE_ADMIN_KEY:process.env.PREVIEW_ADMIN_KEY,TEMPLE_RELEASE_GITHUB_TOKEN:process.env.RELEASE_GITHUB_TOKEN};
 const plan=planPreviewCredentials(bindings,supplied);
 for(const key of keys)console.log(key+': '+plan.sources[key]);
 if(plan.missing.length)throw Error('Cannot safely deploy: missing '+plan.missing.join(', ')+'. Configure the repository Actions secrets or encrypted bindings on '+worker+'.');
 if(process.argv.includes('--check'))return;
 const dir=mkdtempSync(join(process.env.RUNNER_TEMP||tmpdir(),'temple-preview-'));
 try{
  const args=['wrangler','deploy','--config','wrangler.preview.jsonc','--var','TEMPLE_PREVIEW:true','--var','SPACE_PAINT_SUSPENDED:true','--var','PREVIEW_SHA:'+sha];
  if(Object.keys(plan.upload).length){const file=join(dir,'credentials.json');writeFileSync(file,JSON.stringify(plan.upload),{mode:0o600});args.push('--secrets-file',file);}
  // Wrangler's remote-variable diff can contain plaintext values. Capture it
  // privately and do not forward it to the Actions log, even on failure.
  const result=spawnSync('npx',args,{encoding:'utf8',maxBuffer:32*1024*1024,env:{...process.env,WRANGLER_LOG:'error'}});
  if(result.status!==0){const codes=[...String(result.stderr||'').matchAll(/\[code:\s*(\d+)\]/g)].map(m=>m[1]);throw Error('Wrangler deploy failed (exit '+String(result.status)+')'+(codes.length?' Cloudflare codes: '+codes.join(','):'')+'. Raw output suppressed to protect credentials.');}
  console.log('Wrangler deployment command succeeded for '+worker+' '+sha);
  const after=await settings();
  for(const key of keys){if(!after.some(b=>b.name===key&&b.type==='secret_text'))throw Error('Post-deploy encrypted binding verification failed: '+key);console.log(key+': encrypted binding verified');}
 }finally{rmSync(dir,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});

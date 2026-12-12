import {execFileSync} from 'node:child_process';
import {mkdir,rm,stat,copyFile,readFile,writeFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {buildCollectSnapshot} from './preview-collect-snapshot.mjs';
import {buildMixedCollectSnapshot,buildBuiltinCollectThumbnail} from './preview-collect-mixed.mjs';
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(!/^[a-f0-9]{40}$/.test(sha)||process.env.GITHUB_SHA&&process.env.GITHUB_SHA!==sha)throw Error('Invalid preview commit');
const root=resolve('dist-preview'),files=execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
await rm(root,{recursive:true,force:true});await mkdir(root,{recursive:true});
const dirs=new Set(['art','assets','models','processed_images','sound','src','temple-assets','vendor']);
const large=[];
for(const path of files){
 const parts=path.split('/');
 if(!(path==='Painting'||dirs.has(parts[0])||parts.length===1&&/\.(?:html|css|js|json|glb|png|jpe?g|webp)$/i.test(path)&&!/^package(?:-lock)?\.json$/.test(path)))continue;
 const info=await stat(path);if(!info.isFile())continue;
 if(info.size>25*1024*1024){large.push(path);continue;}
 const dest=resolve(root,path);if(!dest.startsWith(root+'/'))throw Error('Invalid asset path');await mkdir(dirname(dest),{recursive:true});await copyFile(path,dest);
}
const builtinThumb=await buildBuiltinCollectThumbnail();
await mkdir(resolve(root,'art'),{recursive:true});
await writeFile(resolve(root,'art/collect-builtin-platform-01.jpg'),builtinThumb);
console.log('SinTower Collect JPEG: '+builtinThumb.length+' bytes');
const collectSnapshot=[...await buildCollectSnapshot(),...await buildMixedCollectSnapshot()];
await writeFile('cloudflare/preview-collect.generated.js','export const COLLECT_SNAPSHOT='+JSON.stringify(collectSnapshot)+';\n');
await writeFile('cloudflare/preview-assets.generated.js','export const PREVIEW_SHA='+JSON.stringify(sha)+';\nexport const LARGE_ASSETS='+JSON.stringify(large)+';\n');
await writeFile(resolve(root,'temple-config.js'),"window.TEMPLE_CONFIG=Object.freeze({backendUrl:location.origin,roomId:'temple-preview-v1',protocolVersion:1,preview:true,previewSha:"+JSON.stringify(sha)+"});\n");
const banner=await readFile('cloudflare/preview-banner.js','utf8');await writeFile(resolve(root,'preview-banner.js'),banner);
const html=await readFile(resolve(root,'index.html'),'utf8');
if(!html.includes('</body>'))throw Error('Missing preview body');
await writeFile(resolve(root,'index.html'),html.replace('</body>','<script src="./preview-banner.js?v='+sha+'" defer></script></body>'));
await writeFile(resolve(root,'robots.txt'),'User-agent: *\nDisallow: /\n');
console.log('Preview SHA '+sha+'; oversized files pinned: '+large.join(', '));

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createInitialWorld,applyAction} from '../src/shared/temple-rules.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('chat unread badge is bounded at 9+ and clears on open and login',()=>{
 const chat=read('src/chat-layout.js'),ui=read('src/ui.js');
 assert.match(chat,/unread>=9\?'9\+'/);assert.match(chat,/unread=Math.min\(9,unread\+1\)/);assert.match(chat,/size!=='min'\)unread=0/);
 assert.match(ui,/this.chatLayout\?\.incoming\(\)/);assert.match(ui,/this.chatLayout\?\.clearUnread\(\)/);
});
test('plant reply preserves parent identity and branch growth',()=>{
 const now=90000000,w=createInitialWorld(now),actor={key:'reply',name:'Reply',color:'#abcdef',role:'fighter',position:[0,0,0]};
 const a=applyAction(w,actor,{action:'plant',text:'Root',position:[1,0,0]},{now:now+1000,actors:[actor]});assert.ok(a.plant,a.error);
 const b=applyAction(w,actor,{action:'plant',text:'Branch',position:[0,0,0],parentId:a.plant.id},{now:now+2000,actors:[actor]});assert.ok(b.plant,b.error);assert.equal(b.plant.parentId,a.plant.id);
 assert.ok(Math.hypot(b.plant.position[0]-a.plant.position[0],b.plant.position[2]-a.plant.position[2])>.5);
});
test('preview has independent DO and guarded production workflow',()=>{
 const config=JSON.parse(read('wrangler.preview.jsonc'));assert.equal(config.name,'temple-arena-preview');assert.equal(config.vars.TEMPLE_PREVIEW,'true');assert.ok(config.durable_objects.bindings.every(b=>!b.script_name));
 assert.match(read('cloudflare/preview-worker.js'),/Real payments are disabled in preview/);
 assert.match(read('.github/workflows/deploy-temple-worker.yml'),/github.ref == 'refs\/heads\/main'/);
 assert.match(read('cloudflare/preview-banner.js'),/checked.sha!==cfg.previewSha/);
 assert.match(read('cloudflare/preview-release.js'),/p.head\?\.sha===sha/);
});

test('preview deploy requires encrypted credentials and supports atomic CI secret upload',()=>{
 const c=JSON.parse(read('wrangler.preview.jsonc')),workflow=read('.github/workflows/deploy-temple-preview.yml');
 assert.deepEqual(c.secrets.required,['TEMPLE_ADMIN_KEY','TEMPLE_RELEASE_GITHUB_TOKEN']);
 for(const key of c.secrets.required)assert.ok(!Object.hasOwn(c.vars,key));
 assert.match(workflow,/wrangler secret list/);assert.match(workflow,/x\.type==="secret_text"/);assert.ok(!workflow.includes('wrangler secret put'));assert.match(workflow,/--secrets-file/);assert.match(workflow,/TEMPLE_PREVIEW_ADMIN_KEY/);assert.match(workflow,/umask 077/);assert.match(workflow,/gmProbe.status!==401/);
});

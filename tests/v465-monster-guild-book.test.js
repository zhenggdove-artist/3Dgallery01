import test from 'node:test';
import assert from 'node:assert/strict';
import {MONSTER_GUILD_BOOK_DEFAULT,MONSTER_GUILD_BOOK_MAX,normalizeEntrySettings,updateEntrySettings} from '../src/shared/entry-settings.js';
import {entrySettingsApi,publicEntrySettings} from '../cloudflare/entry-settings.js';
test('Guild Book defaults, partial save, legacy settings preservation',()=>{
 const old=normalizeEntrySettings({revision:12,guide:'Existing',guideEn:'English existing',loadingOpacity:72,loginOpacity:73});
 assert.deepEqual(old.monsterGuildBook,MONSTER_GUILD_BOOK_DEFAULT);
 assert.match(old.monsterGuildBook.zh,/血條方塊下方.*攻擊.*撤退/s);assert.match(old.monsterGuildBook.en,/below the guardian health bars.*ATTACK.*RETREAT/s);
 for(const lang of ['zh','en'])assert.doesNotMatch(old.monsterGuildBook[lang],/\/(?:attack|back)/i);
 const migrated=normalizeEntrySettings({monsterGuildBook:{zh:'【守護怪物指令】\n在 CHAT 輸入並送出：\n/attack — 攻擊模式\n/back — 返回\n保留自訂內容',en:'GUARDIAN COMMANDS\nEnter and send these commands in CHAT:\n/attack — Attack\n/back — Return\nKeep custom text'}});
 assert.match(migrated.monsterGuildBook.zh,/血條方塊下方.*攻擊.*撤退.*保留自訂內容/s);assert.match(migrated.monsterGuildBook.en,/below the guardian health bars.*ATTACK.*RETREAT.*Keep custom text/s);
 const next=updateEntrySettings(old,{monsterGuildBook:{zh:'中文\r\n<文字>',en:'English\r\n<text>'}});
 assert.deepEqual(next,{...old,revision:13,monsterGuildBook:{zh:'中文\n<文字>',en:'English\n<text>'}});
 const {monsterGuildBook,...legacy}=next;assert.deepEqual(updateEntrySettings(next,legacy).monsterGuildBook,next.monsterGuildBook);
 for(const book of [{zh:'',en:'x'},{zh:'x',en:'x'.repeat(MONSTER_GUILD_BOOK_MAX+1)},{zh:'\x00',en:'x'}])assert.throws(()=>updateEntrySettings(next,{monsterGuildBook:book}));
});
test('Guild Book admin-only save + room broadcast',async()=>{
 const world={entrySettings:normalizeEntrySettings({loadingOpacity:72,loginOpacity:73}),profiles:{gm:{admin:true},player:{admin:false}},revision:1};
 let saved=0,broadcast=0;const room={readWorld:()=>world,world:()=>world,consumeRate:()=>true,save:w=>{assert.equal(w,world);saved++;},broadcastWorld:w=>{assert.equal(w,world);broadcast++;}};
 const url='https://fixture.invalid/api/gm/entry-settings',payload={monsterGuildBook:{zh:'新手冊',en:'New book'}};
 const req=key=>entrySettingsApi(room,new Request(url,{method:'POST',body:JSON.stringify(payload)}),{profile_key:key},new URL(url));
 assert.equal((await req('player')).status,403);assert.equal(saved,0);
 const res=await req('gm');assert.equal(res.status,200);assert.deepEqual((await res.json()).monsterGuildBook,payload.monsterGuildBook);
 assert.deepEqual(publicEntrySettings(world).monsterGuildBook,payload.monsterGuildBook);
 assert.equal(world.entrySettings.loadingOpacity,72);assert.equal(world.entrySettings.loginOpacity,73);assert.equal(saved,1);assert.equal(broadcast,1);
});

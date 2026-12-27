import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const ui=read('src/ui.js'),wing=read('src/gm-wing-painter.js');
const gm=ui.slice(ui.indexOf('  renderGm(){'),ui.indexOf('  renderGmMonsterPanel('));
const manager=ui.slice(ui.indexOf('  renderWingManage('),ui.indexOf('  beginWingDraw('));
test('GM dashboard prioritizes the review button and groups related controls, with no duplicate actions',()=>{
 const groups=[...gm.matchAll(/data-gm-group="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(groups,['monsters','players','world','equipment','ui','audio','monitor','diagnostics','maintenance']);
 assert.match(gm,/class="gm-review-primary" type="button" data-gm-action="monster-drawing-reviews"/);
 assert.match(ui,/action==='monster-drawing-reviews'\)this.openPanel\('monster-drawing-reviews-gm'\)/);
 assert.match(ui,/if\(name==='monster-drawing-reviews-gm'&&\(!this.isGM\(\)\|\|this.self\?\.gmSpectatorPreview\)\)return/);
 assert.match(read('src/entry-presentation.js'),/mountGmAiReview\(ui,network,ui.content,active\)/);
 const actions=[...gm.matchAll(/data-gm-action="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(actions).size,actions.length);
 for(const a of ['self-level','player-level','player-canvas','player-all-canvas','player-monster','player-all-monster','player-mask','player-all-mask','player-boss','player-gift-coins','player-3d-grant','player-3d-revoke','player-3d-clear','player-mail-from','player-mail-send','player-mail-artists','copy-runtime','artworks','editor','wanted','entry-settings','monster-guild-book','monster-drawing-reviews','chat-position-edit','chat-position-save','control-layout-edit','spectator-test','mobile-preview','help','wing-painter','wing-player-preview','wing-manage','paper-enemy','bookstore','reset-buildings','clean-graffiti','reset-messages','refresh','operation-prompt-edit','gm-chat-refresh','gm-chat-older'])assert.ok(actions.includes(a),a);
 assert.match(gm,/data-gm-group="world"[\s\S]*?data-gm-platform-tool="place" data-gm-platform-kind="house"/);
 assert.match(gm,/data-gm-group="monsters"[\s\S]*?data-gm-monster-panel="gm-monster-list"/);
 assert.match(gm,/gm-respawn-primary[^>]+data-gm-monster-panel="gm-monster-respawn"/);
 assert.doesNotMatch(gm,/data-gm-wild-list|data-gm-monster-admin-list/);
 assert.match(ui,/renderGmMonsterPanel\(\)[\s\S]*?data-gm-monster-records[\s\S]*?data-gm-wild-controls/);
 assert.match(gm,/data-gm-group="maintenance"[\s\S]*?data-gm-action="clean-graffiti"/);
});
test('retired lottery controls are gone from GM surfaces while editing and retirement remain',()=>{
 assert.doesNotMatch(gm,/抽獎|中獎率/);
 assert.doesNotMatch(manager,/data-wing-rate|抽獎|中獎率/);
 assert.doesNotMatch(wing,/data-wing-field="drawRatePct"|單次中獎率|所有自訂翅膀機率/);
 assert.match(manager,/data-wing-edit/);assert.match(manager,/data-wing-remove/);
 assert.match(wing,/input.drawRatePct=isGm&&design.id\?Math.max\(0,Math.min\(100,Number\(design.drawRatePct\)\|\|0\)\):0/);
 assert.match(read('src/shared/temple-rules.js'),/gm-wing-set-rate/); // existing records and legacy API remain untouched.
});

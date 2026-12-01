import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {editorPanelMarkup,playerArtworkAppearanceMarkup} from '../src/art-editor-panel.js';
import {artworkAppearanceDefaults} from '../src/shared/artwork-library.js';
const han=/[\u3400-\u9fff]/u;
test('player and GM artwork editors use English controls, help and accessibility labels',()=>{
 for(const playerMode of [true,false]){
  const html=editorPanelMarkup(artworkAppearanceDefaults(),3,!playerMode,'Example','Artist',playerMode);
  assert.doesNotMatch(html,han);
  assert.match(html,/Artwork Title/);assert.match(html,/Artist Name/);
  assert.match(html,/data-action="label-resize"/);assert.match(html,/data-action="save"/);
  assert.equal(html.includes('data-axis="position-0"'),!playerMode);
 }
 assert.doesNotMatch(playerArtworkAppearanceMarkup({title:'Example',id:'id'},null,x=>x),han);
});
test('English interface preserves artist-provided Unicode titles and names',()=>{
 const html=editorPanelMarkup(artworkAppearanceDefaults(),3,false,'作品 & <art>','藝術家',true);
 assert.ok(html.includes('value="作品 &amp; &lt;art&gt;"'));
 assert.ok(html.includes('value="藝術家"'));
});
test('BUILD upload fields and artwork editor status strings are English',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const ui=read('src/ui.js'),build=ui.slice(ui.indexOf('  renderBuild(profile){'),ui.indexOf('    this.applyBuildTab();',ui.indexOf('  renderBuild(profile){')));
 assert.doesNotMatch(build,han);assert.match(build,/placeholder="Artist Name"/);
 assert.match(build,/name="author".*profile.wanted\?\.name/);
 for(const path of ['src/art-editor-panel.js','src/artwork-editor.js','src/artwork-upload.js','src/gm-floating-panel.js'])assert.doesNotMatch(read(path),han);
});

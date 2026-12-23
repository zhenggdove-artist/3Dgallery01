import test from 'node:test';
import assert from 'node:assert/strict';
import {translateUi,drawingUiMessage} from '../src/ui-language.js';
import {MASK_SCROLL_ITEM,itemById} from '../src/shared/catalog.js';
import {MASK_SCROLL_ITEM_ID} from '../src/shared/painted-headgear.js';

test('V486 drawing scroll labels and legacy receipts use the requested traditional Chinese names',()=>{
 const labels=[
  ['Wing drawing scroll','Wing canvas','翅膀繪卷'],
  ['Headwear drawing scroll','Mask drawing scroll','頭飾繪卷'],
  ['Monster drawing scroll','Monster scroll','怪物繪卷'],
  ['BOSS drawing scroll','BOSS scroll','BOSS繪卷']
 ];
 for(const [canonical,legacy,chinese] of labels){
  assert.equal(translateUi(canonical,'zh-Hant'),chinese);
  assert.equal(translateUi(legacy,'zh-Hant'),chinese);
  assert.equal(translateUi(canonical,'en'),canonical);
 }
 const grants=[['WING CANVAS','翅膀繪卷'],['MASK SCROLL','頭飾繪卷'],['MONSTER SCROLL','怪物繪卷'],['BOSS SCROLL','BOSS繪卷']];
 for(const [wire,label] of grants){
  assert.equal(translateUi(wire+' GRANTED · 怪物王','zh-Hant'),'已贈送'+label+' · 怪物王');
 }
 assert.equal(translateUi('Picked up Headwear drawing scroll','zh-Hant'),'已拾取頭飾繪卷');
 assert.equal(translateUi('Picked up Mask drawing scroll','zh-Hant'),'已拾取頭飾繪卷');
 assert.equal(drawingUiMessage('No monster scroll available','zh-Hant'),'沒有可用的怪物繪卷');
 assert.equal(drawingUiMessage('No mask drawing scroll available','zh-Hant'),'沒有可用的頭飾繪卷');
 assert.equal(drawingUiMessage('No paid wing design credit remains','zh-Hant'),'沒有剩餘的翅膀繪卷');
 assert.equal(drawingUiMessage('No monster scroll available','en'),'No monster scroll available');
 assert.equal(MASK_SCROLL_ITEM.id,MASK_SCROLL_ITEM_ID);
 assert.equal(itemById(MASK_SCROLL_ITEM_ID).name,'Headwear drawing scroll');
 assert.equal(translateUi(itemById(MASK_SCROLL_ITEM_ID).name,'zh-Hant'),'頭飾繪卷');
});

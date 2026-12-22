import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('SAVAGE DEBRIS share card points to the delivered March poster with its real JPEG dimensions',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const meta=name=>html.match(new RegExp('(?:property|name)="'+name+'" content="([^"]+)"'))?.[1];
 const url=meta('og:image');
 assert.ok(url);
 assert.equal(url,meta('twitter:image'));
 assert.equal(meta('og:image:type'),'image/jpeg');
 const path=new URL(url).pathname;
 assert.equal(path,'/3Dgallery01/assets/savage-debris-share-20270301.jpg');
 const jpg=readFileSync(new URL('..'+path.slice('/3Dgallery01'.length),import.meta.url));
 assert.equal(jpg.readUInt16BE(0),0xffd8);
 let size;
 for(let i=2;i+9<jpg.length;){
  assert.equal(jpg[i],0xff);
  const marker=jpg[i+1],len=jpg.readUInt16BE(i+2);
  if(marker===0xc0||marker===0xc2){size=[jpg.readUInt16BE(i+7),jpg.readUInt16BE(i+5)];break;}
  assert.ok(len>=2);i+=len+2;
 }
 assert.deepEqual(size,[Number(meta('og:image:width')),Number(meta('og:image:height'))]);
 assert.deepEqual(size,[1024,1536]);
});

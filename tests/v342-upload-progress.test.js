import test from 'node:test';
import assert from 'node:assert/strict';
import {createArtworkUploadProgress} from '../src/artwork-upload-progress.js';
function fixture(){
 const nodes=[];
 const doc={body:{append(n){nodes.push(n);}},createElement(){const attrs=new Map(),classes=new Set(),styles=new Map();return {children:[],textContent:'',attrs,classes,styles,style:{setProperty:(k,v)=>styles.set(k,v),removeProperty:k=>styles.delete(k)},classList:{toggle:(k,v)=>v?classes.add(k):classes.delete(k)},setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k),append(...children){this.children.push(...children);},remove(){nodes.splice(nodes.indexOf(this),1);}};}};
 return {doc,nodes};
}
test('upload indicator shows unknown stages honestly, real encode percentage and cleanup',()=>{
 const {doc,nodes}=fixture(),p=createArtworkUploadProgress('en',doc),root=nodes[0],[label,track,count]=root.children;
 assert.equal(label.textContent,'Connecting…');assert.ok(root.classes.has('indeterminate'));assert.equal(track.attrs.has('aria-valuenow'),false);
 p.update({stage:'encode',attempt:1,percent:37.9});assert.equal(count.textContent,'37%');assert.equal(track.attrs.get('aria-valuenow'),'37');assert.equal(root.classes.has('indeterminate'),false);
 p.update({stage:'encode',attempt:2,percent:0});assert.equal(count.textContent,'0%');assert.match(label.textContent,/2/);
 p.update({stage:'upload'});assert.ok(root.classes.has('indeterminate'));assert.equal(count.textContent,'');assert.equal(track.attrs.has('aria-valuenow'),false);
 p.close();p.close();p.update({stage:'verify'});assert.equal(nodes.length,0);
});
test('image compression stages and Chinese label are supported',()=>{const {doc,nodes}=fixture(),p=createArtworkUploadProgress('zh-Hant',doc);p.update({stage:'image-compress',attempt:2});assert.equal(nodes[0].children[0].textContent,'壓縮圖片 · 第 2 次');assert.ok(nodes[0].classes.has('indeterminate'));p.close();});

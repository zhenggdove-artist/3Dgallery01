import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reconcileBagGrid} from '../src/bag-dom.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
class Node {
 constructor(name,attrs={},children=[]){this.nodeName=name;this.nodeType=1;this.namespaceURI='html';this.attrs={...attrs};this.childNodes=[];for(const child of children)this.append(child);}
 get attributes(){return Object.entries(this.attrs).map(([name,value])=>({name,value}));}
 get children(){return this.childNodes;}get firstElementChild(){return this.children[0]||null;}
 get nextElementSibling(){return this.parent?.children[this.parent.children.indexOf(this)+1]||null;}
 getAttribute(k){return this.attrs[k]??null;}hasAttribute(k){return Object.hasOwn(this.attrs,k);}
 setAttribute(k,v){this.attrs[k]=v;this.writes=(this.writes||0)+1;}removeAttribute(k){delete this.attrs[k];this.writes=(this.writes||0)+1;}
 isEqualNode(n){return this.nodeName===n.nodeName&&JSON.stringify(this.attrs)===JSON.stringify(n.attrs)&&this.children.length===n.children.length&&this.children.every((c,i)=>c.isEqualNode(n.children[i]));}
 append(n){this.insertBefore(n,null);}insertBefore(n,ref){if(n===ref)return;n.remove();const i=ref?this.children.indexOf(ref):this.children.length;assert.ok(i>=0);this.children.splice(i,0,n);n.parent=this;this.moves=(this.moves||0)+1;}
 remove(){if(this.parent){const p=this.parent;p.children.splice(p.children.indexOf(this),1);this.parent=null;}}
 replaceWith(n){const p=this.parent;p.insertBefore(n,this);this.remove();}
}
const cell=(id,selected=false,active=false,url='blob:'+id)=>new Node('BUTTON',{'data-shop-select':id,class:selected?'selected':'shop-cell'},[new Node('IMG',{'data-preview':id,'data-preview-src':url,...(active?{src:url}:{})})]);
test('SHOP selection keeps every unchanged product image, active src and grid position',()=>{
 const grid=new Node('DIV',{},[cell('a',false,true),cell('b',false,true),cell('c',false,true)]);
 const images=grid.children.map(n=>n.children[0]),cells=[...grid.children],moves=grid.moves,key=n=>n.getAttribute('data-shop-select');
 for(let i=0;i<100;i++)reconcileBagGrid(grid,new Node('DIV',{},['a','b','c'].map((id,j)=>cell(id,j===i%3))),key);
 assert.deepEqual(grid.children,cells);assert.equal(grid.moves,moves);
 for(let i=0;i<images.length;i++){assert.equal(grid.children[i].children[0],images[i]);assert.equal(images[i].writes,undefined);assert.equal(images[i].getAttribute('src'),'blob:'+['a','b','c'][i]);}
 reconcileBagGrid(grid,new Node('DIV',{},[cell('a'),cell('b',true,false,'blob:new-b'),cell('c')]),key);
 assert.equal(grid.children[0].children[0],images[0]);assert.notEqual(grid.children[1].children[0],images[1]);assert.equal(grid.children[2].children[0],images[2]);
});
test('SHOP uses stable patch path and retains observer registrations',()=>{
 assert.match(read('src/ui.js'),/patchShopContent\(this.content,shopMarkup\)/);
 assert.match(read('src/item-preview.js'),/if\(state.images.has\(img\)\)continue/);
 assert.match(read('src/numbered-weapon-effects.js'),/depthBuffer:true,type:THREE.HalfFloatType/);
});

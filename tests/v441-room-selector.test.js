import test from 'node:test';
import assert from 'node:assert/strict';
import {mountRoomSelector} from '../src/room-selector.js';

class Node{
 constructor(tag,doc){this.tag=tag;this.ownerDocument=doc;this.children=[];this.events={};this.value='';this.disabled=false;}
 setAttribute(){}
 append(...children){for(const x of children){x.parent=this;this.children.push(x);}}
 replaceChildren(...children){this.children.length=0;this.append(...children);}
 addEventListener(type,fn){this.events[type]=fn;}
 get isConnected(){return this.tag==='root'||!!this.parent?.isConnected;}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}
}
const doc={createElement:tag=>new Node(tag,doc)};
const directory=currentRoom=>({currentRoom,rooms:Array.from({length:20},(_,i)=>({id:i+1,players:i===1?25:0,capacity:25,open:true}))});
test('the gear widget does not fetch until asked and switches only the explicitly selected room',async()=>{
 const root=new Node('root',doc),joined=[];let reads=0,current=1;
 mountRoomSelector(root,{loadDirectory:async()=>{reads++;return directory(current);},switchRoom:async room=>{joined.push(room);current=room;return {currentRoom:current};}});
 const [,open,select,join,status]=root.children[0].children;
 assert.equal(reads,0);
 await open.events.click();assert.equal(reads,1);
 assert.equal(select.children.length,20);assert.equal(select.value,'1');
 assert.equal(select.children[1].disabled,true);
 select.value='2';select.events.change();await join.events.click();assert.deepEqual(joined,[]);
 select.value='17';select.events.change();await join.events.click();
 assert.deepEqual(joined,[17]);assert.equal(reads,2);assert.equal(join.disabled,true);assert.equal(status.textContent,'');
});
test('a failed switch never routes to another room or hides failure',async()=>{
 const root=new Node('root',doc),joined=[];
 const controller=mountRoomSelector(root,{language:'zh-Hant',loadDirectory:async()=>directory(1),switchRoom:async room=>{joined.push(room);throw Error('destination changed');}});
 const [,open,select,join,status]=root.children[0].children;
 await open.events.click();select.value='3';select.events.change();await join.events.click();
 assert.deepEqual(joined,[3]);assert.match(status.textContent,/換線未完成/);assert.match(select.children[0].textContent,/目前分流/);
 controller.dispose();assert.equal(root.children.length,0);
});

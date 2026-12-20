import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Minimap} from '../src/minimap.js';
import {applyAction,createInitialWorld,ensureProfile,worldView} from '../src/shared/temple-rules.js';
import {guardFace,monsterScrollFaceAttributes,monsterScrollFacePath} from '../src/monster-scroll-icon.js';

const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

class FakeSvgElement{
 constructor(tag){this.tagName=tag;this.style={};this.attrs=new Map();this.children=[];this.parent=null;}
 setAttribute(name,value){this.attrs.set(name,String(value));}
 getAttribute(name){return this.attrs.get(name);}
 get lastElementChild(){return this.children.at(-1);}
 append(...nodes){
  for(const node of nodes){
   if(node.parent)node.parent.children=node.parent.children.filter(child=>child!==node);
   node.parent=this;this.children.push(node);
  }
 }
 remove(){
  if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);
  this.parent=null;
 }
}
test('minimap shows a heading triangle, distinct colored players, red enemies and purple collector',()=>{
 const elements=new Map([
  ['minimap',new FakeSvgElement('svg')],
  ['map-static',new FakeSvgElement('g')],
  ['map-dynamic',new FakeSvgElement('g')]
 ]);
 const previous=globalThis.document;
 globalThis.document={
  getElementById:id=>elements.get(id),
  createElementNS:(_ns,tag)=>new FakeSvgElement(tag)
 };
 try{
  const mini=new Minimap();
  const roots=new Map([
   ['me',{visible:true,position:{x:25,y:0,z:40},rotation:{y:Math.PI/2}}],
   ['p2',{visible:true,position:{x:30,y:0,z:42},rotation:{y:0}}],
   ['p3',{visible:true,position:{x:33,y:0,z:45},rotation:{y:0}}]
  ]);
  mini.update(1,roots,'me',{active:true,position:[20,0,20]},
   [{active:true,id:'old-man',position:[17,0,12]}],{active:true,position:[40,0,38]});
  assert.equal(elements.get('minimap').getAttribute('viewBox'),'-41 -26 132 132');
  assert.equal(mini.nodes.get('self').tagName,'path');
  assert.equal(mini.nodes.get('self').getAttribute('data-map-kind'),'self');
  assert.equal(mini.nodes.get('self').getAttribute('transform'),'translate(25 40) rotate(-90)');
  assert.equal(mini.nodes.get('player:p2').tagName,'circle');
  assert.notEqual(mini.nodes.get('player:p2').getAttribute('fill'),
   mini.nodes.get('player:p3').getAttribute('fill'));
  assert.equal(mini.nodes.get('boss').getAttribute('fill'),'#ed3048');
  assert.equal(mini.nodes.get('monster:old-man').getAttribute('fill'),'#ed3048');
  assert.equal(mini.nodes.get('collector').getAttribute('fill'),'#ac39e8');
  assert.equal(elements.get('map-dynamic').children.at(-1),mini.nodes.get('self'));
  // Disappeared NPCs must be removed, not left as stale markers.
  mini.update(2,roots,'me',{active:false},[],{active:false});
  assert.ok(!mini.nodes.has('boss')&&!mini.nodes.has('collector')&&!mini.nodes.has('monster:old-man'));
  assert.ok(mini.nodes.has('self'));
  const artworks=new Map([['art1',{position:{x:27,z:44}}]]),world={artworks:{art1:{}}};
  mini.update(3,roots,'me',null,[],null,new Set(['me','p2']),'#123456',artworks,world);
  assert.equal(mini.nodes.get('self').getAttribute('fill'),'#123456');assert.equal(mini.nodes.get('player:p2').getAttribute('fill'),'#123456');assert.ok(mini.nodes.has('halo:self')&&mini.nodes.has('halo:player:p2'));assert.equal(mini.nodes.get('art:art1').getAttribute('fill'),'#ffdd32');
  mini.update(4,roots,'me',null,[],null,null,null,artworks,{artworks:{}});assert.ok(!mini.nodes.has('halo:self')&&!mini.nodes.has('halo:player:p2')&&!mini.nodes.has('art:art1'));
 }finally{globalThis.document=previous;}
});

test('only live BOSS uses the exact red scroll head, true position and bounded outside bearing',()=>{
 const elements=new Map([['minimap',new FakeSvgElement('svg')],['map-static',new FakeSvgElement('g')],['map-dynamic',new FakeSvgElement('g')]]);
 const previous=globalThis.document;let created=0;
 globalThis.document={getElementById:id=>elements.get(id),createElementNS:(_ns,tag)=>{created++;return new FakeSvgElement(tag);}};
 try{
  const mini=new Minimap(),roots=new Map([['me',{visible:true,position:{x:20,z:-10},rotation:{y:0}}]]);
  const master={active:true,position:[20,0,30]},ordinary={id:'wild',active:true,wild:true,position:[31,0,-5]};
  const inactive={id:'dead',active:false,boss:true,position:[32,0,-5]},boss={id:'painted-boss',active:true,wild:true,boss:true,position:[28,0,-12]};
  const key='monster:'+boss.id;
  const update=time=>mini.update(time,roots,'me',master,[ordinary,inactive,boss],null,null,null,new Map(),{});
  update(1);
  const marker=mini.nodes.get(key),backing=marker.children[0],head=marker.children[1];
  assert.equal(marker.tagName,'svg');assert.equal(marker.getAttribute('data-map-kind'),'boss');assert.equal(marker.getAttribute('data-map-offscreen'),'false');
  assert.equal(head.getAttribute('d'),monsterScrollFacePath);
  assert.equal(backing.getAttribute('d'),monsterScrollFacePath);assert.equal(backing.getAttribute('stroke'),'#fffdf5');
  assert.ok(Number(head.getAttribute('stroke-width'))>Number(monsterScrollFaceAttributes['stroke-width']),'mobile-sized stroke is legible');
  for(const [attribute,value] of Object.entries(monsterScrollFaceAttributes))assert.equal(marker.getAttribute(attribute),value);
  assert.ok(guardFace.includes('d="'+head.getAttribute('d')+'"'));assert.ok(guardFace.includes('stroke="'+marker.getAttribute('stroke')+'"'));
  assert.equal(mini.nodes.get('boss').tagName,'circle');assert.equal(mini.nodes.get('monster:wild').tagName,'circle');assert.ok(!mini.nodes.has('monster:dead'));
  const center=()=>[Number(marker.getAttribute('x'))+Number(marker.getAttribute('width'))/2,Number(marker.getAttribute('y'))+Number(marker.getAttribute('height'))/2];
  assert.deepEqual(center(),[28,-12]);
  assert.equal(elements.get('map-dynamic').children.at(-1),mini.nodes.get('self'));
  const allocated=created;boss.position=[120,0,90];update(2);
  assert.equal(created,allocated,'movement must not allocate an SVG or image');
  assert.equal(mini.nodes.get(key),marker);assert.equal(marker.children[1],head);
  assert.equal(marker.getAttribute('data-map-offscreen'),'true');
  const [x,z]=center(),dx=x-20,dz=z+10;
  assert.ok(dx>0&&dz>0&&Math.abs(dx-dz)<1e-6,'edge marker points toward the true northeast/southeast map bearing');
  assert.ok(Math.hypot(dx,dz)+Math.hypot(Number(marker.getAttribute('width'))/2,Number(marker.getAttribute('height'))/2)<=132*.49+1e-6,'whole marker within circular clip');
  roots.get('me').position={x:120,z:80};update(3);
  assert.deepEqual(center(),[120,90]);assert.equal(marker.getAttribute('data-map-offscreen'),'false');
  boss.active=false;update(4);assert.ok(!mini.nodes.has(key)&&!marker.parent);
  boss.active=true;boss.id='respawned-boss';update(5);assert.ok(mini.nodes.has('monster:respawned-boss'));
  boss.active=false;update(6);assert.ok(!mini.nodes.has('monster:respawned-boss'));
 }finally{globalThis.document=previous;}
});

test('minimap uses the authoritative viewer-owned guard IDs, keeps other blue players round, and removes stowed or defeated markers',()=>{
 const elements=new Map([['minimap',new FakeSvgElement('svg')],['map-static',new FakeSvgElement('g')],['map-dynamic',new FakeSvgElement('g')]]);
 const previous=globalThis.document;let created=0;
 globalThis.document={getElementById:id=>elements.get(id),createElementNS:(_ns,tag)=>{created++;return new FakeSvgElement(tag);}};
 try{
  const now=20000000,world=createInitialWorld(now);
  const owner={key:'user:owner',name:'Owner',color:'#123456',role:'fighter',position:[0,0,0]};
  const friend={...owner,key:'user:friend',name:'Friend',position:[20,0,0]};
  for(const actor of [owner,friend])ensureProfile(world,actor.key,actor.name,actor.color,now).monsterScrolls=3;
  const actors=[owner,friend],draw=actor=>applyAction(world,actor,{action:'redeem-monster-scroll',media:{type:'image/webp',id:crypto.randomUUID()},paper:{name:'test guard',quad:false,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1,path:'direct'}},{now,actors,rng:()=>.5});
  const mine=draw(owner),theirs=draw(friend);
  assert.ok(mine.guardSummoned&&theirs.guardSummoned);
  const roots=new Map(actors.map(a=>[a.key,{visible:true,position:{x:a.position[0],z:a.position[2]},rotation:{y:0}}]));
  const mini=new Minimap(),id='monster:'+mine.monsterId,other='monster:'+theirs.monsterId;
  const update=(time,actor=owner,view=worldView(world,actor.key,now+1000*time))=>mini.update(time,roots,actor.key,view.monster,view.monsters,null,null,null,new Map(),view);
  const authoritative=worldView(world,owner.key,now);
  assert.ok(authoritative.profile.guards.some(g=>g.id===mine.monsterId&&g.equipped));
  assert.ok(!authoritative.profile.guards.some(g=>g.id===theirs.monsterId));
  assert.ok(authoritative.monsters.find(g=>g.id===mine.monsterId).drawn&&!authoritative.monsters.find(g=>g.id===mine.monsterId).paperBrain);
  update(1,owner,authoritative);
  const blue=mini.nodes.get(id),bluePlayer=mini.nodes.get('player:'+friend.key);
  assert.equal(blue.tagName,'path');assert.equal(blue.getAttribute('data-map-kind'),'guardian');assert.equal(blue.getAttribute('fill'),'#0089ff');
  assert.equal(blue.getAttribute('stroke'),'#12395e');assert.equal(bluePlayer.tagName,'circle');assert.equal(bluePlayer.getAttribute('fill'),'#1785dc');
  assert.equal(mini.nodes.get(other).getAttribute('fill'),'#ed3048');
  const allocated=created,before=blue.getAttribute('transform'),ids=mini.equippedGuardIds;
  authoritative.monsters.find(g=>g.id===mine.monsterId).position=[17,0,22];update(2,owner,authoritative);
  assert.equal(mini.nodes.get(id),blue);assert.equal(created,allocated);assert.equal(mini.equippedGuardIds,ids);assert.notEqual(blue.getAttribute('transform'),before);assert.equal(blue.getAttribute('transform'),'translate(17 22)');
  // Switching accounts cannot retain the previous player's blue marker.
  update(3,friend,authoritative);assert.equal(mini.nodes.get(id).getAttribute('data-map-kind'),'monster');
  update(4,friend);assert.equal(mini.nodes.get(other).getAttribute('data-map-kind'),'guardian');
  update(5,owner);assert.equal(mini.nodes.get(id).getAttribute('data-map-kind'),'guardian');
  const stow=applyAction(world,owner,{action:'guard-stow',guardId:mine.monsterId},{now:now+10000,actors});assert.equal(stow.guardId,mine.monsterId);
  update(11);assert.ok(!mini.nodes.has(id));
  const pack=worldView(world,owner.key,now+11000);assert.equal(pack.profile.guards.find(g=>g.id===mine.monsterId).equipped,false);
  const equip=applyAction(world,owner,{action:'guard-equip',guardId:mine.monsterId},{now:now+12000,actors});assert.equal(equip.guardId,mine.monsterId);
  update(13);assert.equal(mini.nodes.get(id).getAttribute('data-map-kind'),'guardian');
  const dead=worldView(world,owner.key,now+13000);dead.monsters.find(m=>m.id===mine.monsterId).hp=0;
  update(14,owner,dead);assert.ok(!mini.nodes.has(id),'zero-HP transient should not survive as a red dot');
  assert.equal(mini.nodes.get(other).getAttribute('fill'),'#ed3048');
 }finally{globalThis.document=previous;}
});

test('guest entry is explicit and never downgrades a failed Google login',()=>{
 const html=source('index.html'),ui=source('src/ui.js'),
  network=source('src/network.js'),worker=source('cloudflare/worker.js'),
  main=source('src/main.js');
 assert.match(html,/id="guest-form"/);
 assert.match(html,/id="guest-name"[^>]+maxlength="24"/);
 assert.match(html,/id="guest-color"/);
 assert.match(html,/id="guest-enter"/);
 assert.match(html,/Google 登入用於儲存及恢復角色進度/);
 assert.match(ui,/\$\('guest-form'\)\.addEventListener\('submit'/);
 assert.match(ui,/mode:'guest'/);
 assert.match(network,/mode==='guest'\?\{mode:'guest'\}/);
 assert.match(worker,/const guestRequested=body\.mode==='guest'/);
 assert.match(worker,/if\(presentedToken\)\{/);
 assert.match(worker,/if\(guestRequested&&!identity&&!this\.consumeRate/);
 assert.match(worker,/!firebaseEnabled&&body\.name==='Ely'/);
 assert.match(worker,/authMode:identity\?'firebase':firebaseEnabled\?'guest':'legacy'/);
 assert.match(main,/minimap\.update\([^;]+world\?\.collector,ui\.teamKeys,ui\.teamColor,arena\.artworks,world\)/);
});

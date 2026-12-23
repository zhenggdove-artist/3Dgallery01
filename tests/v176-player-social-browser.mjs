import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const base=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const viewport of [{width:390,height:844},{width:1280,height:800}]){
  const page=await browser.newPage({viewport});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  if(process.env.SOCIAL_ONLY==='1')await page.route(base+'/**',async route=>{
   const p=new URL(route.request().url()).pathname;
   if(!/^\/(?:src|vendor)\/|^\/fidelity-ui\.css$/.test(p))return route.abort();
   try{return route.fulfill({body:await readFile(new URL('..'+p,import.meta.url)),contentType:p.endsWith('.css')?'text/css':'application/javascript'});}
   catch{return route.abort();}
  });
  await page.route('**/__social-fixture',r=>r.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/fidelity-ui.css"><style>html,body{margin:0}#game{position:absolute;width:100%;height:100%;touch-action:none}</style><canvas id="game"></canvas><div id="hud"><div id="map-cluster" style="position:absolute;right:0;top:0;width:60px;height:100px"></div></div><button id="function-toggle" hidden></button><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script><script type="module">
import * as THREE from 'three';import {bindPlayerSocial} from '/src/player-social.js';import {bindArtworkComments} from '/src/artwork-comments.js';import {setUiLanguage} from '/src/ui-language.js';setUiLanguage('en');
const canvas=document.getElementById('game'),camera=new THREE.PerspectiveCamera(45,innerWidth/innerHeight,.1,100);camera.position.z=5;camera.updateMatrixWorld(true);
const root=new THREE.Group();root.add(new THREE.Mesh(new THREE.BoxGeometry(1,2,1),new THREE.MeshBasicMaterial()));root.updateMatrixWorld(true);
const other={key:'bob',name:'Bob',level:4,kills:2,deaths:1,online:true,wanted:{name:'Artist Bob',quote:'A public statement',website:'https://example.com',avatar:null},equip:{equipment:{},fusion:{},level:4,xp:20,stats:{maxHp:112,maxMana:112}}};
const makeMonster=(id,x,y,wild=false)=>{const root=new THREE.Group(),mesh=new THREE.Mesh(new THREE.PlaneGeometry(.36,.36),new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));root.add(mesh);root.userData.paperMesh=mesh;root.position.set(x,y,0);root.updateMatrixWorld(true);return {root,state:{id,name:id,artistName:'Author of '+id,drawn:true,active:true,wild,level:1,xp:0,hp:100,maxHp:100}};};
const monsters=[makeMonster('Other guard',.76,-.7),makeMonster('Own guard',-.76,-.7),makeMonster('Wild',.76,.7,true)];
const arena={artworks:new Map(),islandEnemies:{extraLive:monsters}};
const ui=new EventTarget();ui.self={key:'alice'};ui.world={wantedSettings:{zalgo:{speed:70}},profile:{guards:[{id:'Own guard',equipped:true}]},monsters:monsters.map(m=>m.state)};ui.emit=(type,detail)=>{actions.push({type,...detail});ui.dispatchEvent(new CustomEvent(type,{detail}));};ui.hud=document.querySelector('#hud');ui.toast=()=>{};
const network=new EventTarget();network.token='fixture';network.base=location.origin;let friends=[],incoming=null,mail=[{id:1,sender:'bob',recipient:'alice',senderName:'Artist Bob',recipientName:'Alice',body:'<b>Hello</b>',createdAt:Date.now(),read:false,gm:false}];window.actions=[];
let monsterComments=[];
network.request=async(path,opts={})=>{const a=opts.body;if(path.startsWith('/api/monster-comments')){if(a){actions.push({path,...a});monsterComments.push({author:'Alice',text:a.text,createdAt:Date.now()});}return {comments:monsterComments,count:monsterComments.length,more:false};}if(path.includes('?mail=')){if(a){actions.push(a);if(a.action==='read')mail=mail.map(m=>m.id===a.id?{...m,read:true}:m);if(a.action==='send')mail.unshift({id:mail.length+1,sender:'alice',recipient:a.target,senderName:'Alice',recipientName:'Artist Bob',body:a.body,createdAt:Date.now(),read:false,gm:false});}const unread=mail.some(m=>m.recipient==='alice'&&!m.read);return {unread,messages:path.includes('&unread=1')?mail.filter(m=>m.recipient==='alice'&&!m.read):mail,next:null};}if(a){actions.push(a);if(a.action==='friend-add')friends=[other];if(a.action==='team-reject')incoming=null;}
return {serverNow:Date.now(),friends,team:null,incoming,outgoing:[],character:other};};
bindPlayerSocial({canvas,camera,roots:new Map([['bob',root]]),arena,ui,network,canPick:()=>true});
const comments=bindArtworkComments({canvas,camera,arena,ui,network,canPick:()=>true});
window.monsterPoint=id=>{const v=monsters.find(m=>m.state.id===id).root.position.clone().project(camera);return [(v.x+1)*innerWidth/2,(1-v.y)*innerHeight/2];};
window.socialFixture={ui,network,invite(){incoming={id:'invite-1',sender:other,expiresAt:Date.now()+15000};network.dispatchEvent(new CustomEvent('player-social-changed'));}};
</script>`}));
  await page.goto(base+'/__social-fixture');await page.waitForFunction(()=>!!window.socialFixture);
  await page.mouse.click(viewport.width/2,viewport.height/2);
  const panel=page.locator('.player-social-window');await panel.getByText('Artist Bob',{exact:true}).waitFor();
  assert.ok(await panel.getByText('A public statement').isVisible());assert.ok(await panel.locator('.social-readonly-equip').isVisible());assert.equal(await panel.locator('.social-readonly-equip canvas').count(),1);assert.equal(await panel.locator('.social-readonly-equip button').count(),0);assert.ok(await panel.getByRole('link',{name:'https://example.com'}).isVisible());
  await panel.getByRole('button',{name:'+ FRIEND',exact:true}).click();await panel.getByRole('button',{name:'FRIEND ✓'}).waitFor();assert.ok(await panel.getByRole('button',{name:'FRIEND ✓'}).isDisabled());
  await panel.getByRole('button',{name:'SOCIAL',exact:true}).click();assert.equal(await panel.locator('.social-readonly-equip canvas').count(),0);await panel.getByRole('button',{name:'FRIENDS'}).waitFor();assert.ok(await panel.getByText('Artist Bob · Online').isVisible());
  await panel.getByRole('button',{name:'TEAM',exact:true}).click();assert.ok(await panel.getByText('No team. Select a character to invite.').isVisible());
  await page.evaluate(()=>socialFixture.network.dispatchEvent(new CustomEvent('welcome')));
  const envelope=page.locator('#player-mail-new');await envelope.waitFor({state:'visible'});assert.equal(await envelope.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(199, 25, 53)');assert.equal(await envelope.evaluate(el=>getComputedStyle(el).animationName),'player-mail-new-flash');await envelope.click();
  await panel.getByRole('button',{name:'OPEN',exact:true}).click();await panel.getByText('<b>Hello</b>',{exact:true}).waitFor();assert.equal(await panel.locator('.player-mail-text b').count(),0);await envelope.waitFor({state:'hidden'});
  await panel.getByRole('button',{name:'REPLY',exact:true}).click();await panel.locator('textarea').fill('Reply from Alice');await panel.getByRole('button',{name:'SEND',exact:true}).click();
  await panel.getByRole('button',{name:'OPEN',exact:true}).first().waitFor();assert.ok(await page.evaluate(()=>actions.some(a=>a.action==='send'&&a.target==='bob'&&a.body==='Reply from Alice')));
  await panel.getByRole('button',{name:'FRIENDS',exact:true}).click();await panel.getByRole('button',{name:'INFO',exact:true}).click();await panel.getByRole('button',{name:'MESSAGE',exact:true}).click();await panel.locator('textarea').fill('Second message');await panel.getByRole('button',{name:'SEND',exact:true}).click();await panel.getByRole('button',{name:'OPEN',exact:true}).first().waitFor();
  await panel.getByRole('button',{name:'TEAM',exact:true}).click();
  const old=await panel.boundingBox(),head=await panel.locator('header strong').boundingBox();await page.mouse.move(head.x+20,head.y+10);await page.mouse.down();await page.mouse.move(head.x+40,head.y+35,{steps:4});await page.mouse.up();const moved=await panel.boundingBox();assert.ok(moved.y>=old.y+20);
  const grip=await panel.getByRole('button',{name:'Resize'}).boundingBox();await page.mouse.move(grip.x+10,grip.y+10);await page.mouse.down();await page.mouse.move(grip.x+35,grip.y+35,{steps:4});await page.mouse.up();assert.ok((await panel.boundingBox()).height>moved.height);
  await panel.getByRole('button',{name:'Minimize'}).click();assert.ok((await panel.boundingBox()).height<=40);await panel.getByRole('button',{name:'Minimize'}).click();assert.ok((await panel.boundingBox()).height>100);
  await page.evaluate(()=>socialFixture.invite());const dialog=page.locator('.player-team-invite');await dialog.waitFor();assert.match(await dialog.innerText(),/Artist Bob invites you to a team. 1[45]s/);
  await dialog.getByRole('button',{name:'Reject invitation'}).click();await dialog.waitFor({state:'hidden'});assert.ok(await page.evaluate(()=>actions.some(a=>a.action==='team-reject'&&a.id==='invite-1')));
  await panel.getByRole('button',{name:'Close'}).click();await panel.waitFor({state:'hidden'});assert.deepEqual(errors,[]);
  // The exact same social raycast handles a pointer double-tap on a drawn
  // guardian. Own guardian healing and unowned wild monsters stay unchanged.
  const comments=page.locator('.art-comment-window');
  const double=async id=>{const [x,y]=await page.evaluate(id=>monsterPoint(id),id);await page.mouse.dblclick(x,y);};
  await double('Own guard');assert.match(await page.locator('aside[aria-label=怪物資訊] .artist-credit').innerText(),/Author of Own guard/);assert.ok(await page.evaluate(()=>actions.some(a=>a.type==='server-action'&&a.action==='guard-pet'&&a.guardId==='Own guard')));
  assert.equal(await comments.isVisible(),false);
  await double('Wild');assert.match(await page.locator('aside[aria-label=怪物資訊] .artist-credit').innerText(),/Author of Wild/);assert.equal(await comments.isVisible(),false);
  await double('Other guard');assert.match(await page.locator('aside[aria-label=怪物資訊] .artist-credit').innerText(),/Author of Other guard/);await comments.waitFor({state:'visible'});assert.match(await comments.locator('header strong').innerText(),/Other guard/);
  await comments.locator('textarea').fill('<em>Excellent creature</em>');
  await comments.getByRole('button',{name:'POST'}).click();
  await comments.getByText('<em>Excellent creature</em>',{exact:true}).waitFor();assert.equal(await comments.locator('.art-comment-list em').count(),0);
  assert.match(await comments.locator('[role=status]').innerText(),/\+10/);
  assert.ok(await page.evaluate(()=>actions.some(a=>a.path?.includes('/api/monster-comments')&&a.requestId&&a.text==='<em>Excellent creature</em>')));
  await comments.getByRole('button',{name:'Close'}).click();
  await page.evaluate(async()=>{const m=await import('/src/ui-language.js');m.initUiLanguage();window.localeFixture=m;const panel=document.createElement('aside');panel.id='panel';panel.innerHTML='<div class="item"><h3>White Cat SMG</h3><button>BUY</button></div><div class="wanted-info"><strong>Shop</strong><p>Collector</p></div><textarea placeholder="Leave a comment"></textarea>';document.body.append(panel);});
  await page.evaluate(()=>localeFixture.setUiLanguage('zh-Hant'));assert.equal(await page.locator('#panel h3').innerText(),'白貓衝鋒槍');assert.equal(await page.locator('#panel button').innerText(),'購買');assert.equal(await page.locator('#panel .wanted-info strong').innerText(),'Shop');assert.equal(await page.locator('#panel .wanted-info p').innerText(),'Collector');assert.equal(await page.locator('#panel textarea').getAttribute('placeholder'),'留下留言');
  await page.evaluate(()=>{const p=document.createElement('div');p.className='collector-angry-speech';p.textContent='Empty-handed? How embarrassingly predictable.';document.body.append(p);});await page.waitForFunction(()=>document.querySelector('.collector-angry-speech').textContent==='空手而來？真是令人難堪地毫無意外。');
  await page.evaluate(()=>localeFixture.setUiLanguage('en'));assert.equal(await page.locator('#panel h3').innerText(),'White Cat SMG');assert.equal(await page.locator('#panel textarea').getAttribute('placeholder'),'Leave a comment');assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('V176 player Social browser verified: actual raycast, Wanted information, friend action, tabs, dragging, resizing, minimizing invitation close, other guardian double-tap comments and preserved own-heal/wild behavior on desktop/mobile viewport.');
}finally{await browser.close();}

if(process.env.SOCIAL_ONLY!=='1')await import('./v385-artist-shop-browser.mjs');

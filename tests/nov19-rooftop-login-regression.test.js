import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CITY_LOTS,CITY_MAX_HP,cityRoofHeight,cityRoofHeightAtHp,cityGroundHeight,cityBlocked} from '../src/shared/city-layout.js';
import {validateState} from '../src/shared/temple-rules.js';

const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const lot=CITY_LOTS.find(h=>h.floors>=3);
const intact={};
const ruined={[lot.id]:{hp:0,maxHp:CITY_MAX_HP}};

test('undamaged and each partial-collapse roof remain solid and standable',()=>{
 for(const hp of [CITY_MAX_HP,CITY_MAX_HP*.9,CITY_MAX_HP*.5,CITY_MAX_HP*.2]){
  const roof=cityRoofHeightAtHp(lot,hp),damage={[lot.id]:{hp,maxHp:CITY_MAX_HP}};
  assert.equal(cityGroundHeight(lot.x,lot.z,roof,damage),roof);
  assert.equal(cityBlocked(lot.x,lot.z,roof,damage),false);
  assert.equal(cityBlocked(lot.x,lot.z,roof-1,damage),true);
  assert.equal(cityGroundHeight(lot.x,lot.z,0,damage),0,'no teleporting to roofs from ground');
 }
 assert.equal(cityRoofHeightAtHp(lot,CITY_MAX_HP),lot.height+.13);
});

test('fully destroyed houses retain a lower collision body and walkable roof',()=>{
 const height=cityRoofHeight(lot,3),oldHeight=cityRoofHeight(lot,0);
 assert.ok(height>1&&height<oldHeight);
 assert.equal(cityGroundHeight(lot.x,lot.z,height,ruined),height);
 assert.equal(cityBlocked(lot.x,lot.z,height,ruined),false);
 assert.equal(cityBlocked(lot.x,lot.z,height-1,ruined),true);
 assert.equal(cityGroundHeight(lot.x,lot.z,0,ruined),0);
 assert.equal(cityGroundHeight(lot.x,lot.z,oldHeight,ruined),height);
});

test('server permits walking on roofs but rejects entering the solid wall',()=>{
 const y=cityRoofHeight(lot,0);
 // Locate real open pavement: the dense city no longer guarantees a clear
 // spot at an arbitrary global-X offset from the selected house.
 let clear=null;
 for(let r=lot.width*.7;r<=24&&!clear;r+=.5)for(let k=0;k<64&&!clear;k++){
  const a=k*Math.PI*2/64,x=lot.x+Math.cos(a)*r,z=lot.z+Math.sin(a)*r;
  if(Math.hypot(x,z)<242&&!cityBlocked(x,z,0,intact)&&!cityBlocked(x,z,0,ruined))clear=[x,y,z];
 }
 assert.ok(clear,'a genuine unblocked street exists near the test lot');
 const prev={position:clear,rotation:0,animation:'idle'};
 const next={position:[lot.x,y,lot.z],rotation:0,animation:'walk'};
 const onTop=validateState(prev,next,3000,'fighter',null,null,3000,{cityDamage:intact,stats:{speed:1}});
 assert.equal(onTop.error,undefined,onTop.error);
 const below=validateState({...prev,position:[prev.position[0],0,prev.position[2]]},
  {...next,position:[lot.x,0,lot.z]},3000,'fighter',null,null,3000,{cityDamage:ruined,stats:{speed:1}});
 assert.equal(below.error,'Building collision');
});

test('client physics uses shared roof-height geometry including late destruction',()=>{
 const arena=source('src/arena-view.js'),player=source('src/player-controller.js');
 const city=source('src/outer-city.js');
 assert.match(arena,/damage=this\.world\?\.cityDamage/);assert.match(arena,/cityGroundHeight\(x,z,y,damage\)/);assert.match(arena,/c\.damage===damage/);
 assert.match(arena,/cityBlocked\(x,z,y,this\.world\?\.cityDamage/);
 assert.match(player,/Recheck support every tick/);
 assert.match(city,/buildCityDeformationBasis\(lot,/);
 assert.match(city,/applyCityDeformationBasis\(original,/); // Numerically checked against cityCollapsePosition in performance regression.
 const layout=source('src/shared/city-layout.js');
 assert.match(layout,/cityRoofHeightAtHp\(lot,/);
});

test('explicit Google chooser keeps legacy GM/profile join working without auto-login or auth-session migration',()=>{
 const auth=source('src/firebase-login.js'),main=source('src/main.js');
 const ui=source('src/ui.js'),html=source('index.html'),css=source('fidelity-ui.css');
 assert.match(auth,/prompt:'select_account'/);
 assert.match(auth,/await auth\.authStateReady\(\)/);
 assert.doesNotMatch(auth,/setPersistence\(auth/);
 assert.doesNotMatch(auth,/if\(auth\.currentUser\)await module\.signOut\(auth\)/);
 // A fresh Google token is allowed only for the explicit GM kick request,
 // not at bootstrap, on cached identity discovery, or elsewhere in entry.
 const kickStart=main.indexOf("ui.addEventListener('gm-player-kick'"),kickEnd=main.indexOf("ui.addEventListener('gm-presence-request'",kickStart);
 assert.ok(kickStart>=0&&kickEnd>kickStart);
 const kick=main.slice(kickStart,kickEnd);
 assert.match(kick,/if\(!gmEditingEnabled\(self\?\.profile\)\|\|ui\.gmPlayerActionPending\)return/);
 assert.match(kick,/await existingGoogleToken\(\)/);
 assert.match(kick,/await network\.gmKick\(event\.detail\.targetKey,event\.detail\.targetSessionId,gmIdentityToken\)/);
 assert.doesNotMatch(main.slice(0,kickStart)+main.slice(kickEnd),/existingGoogleToken\(/);
 assert.match(main,/if\(account\.existing&&account\.profile\)/);
 assert.match(main,/name:account\.profile\.name,color:account\.profile\.color/);
 assert.match(main,/firebaseIdToken,backendUrl:network\.base/);
 assert.match(main,/\}else ui\.selectFirebaseAccount\(firebaseIdToken\)/);
 assert.match(html,/id="entry-form" hidden/);
 assert.match(html,/Choose Google Account/);
 assert.doesNotMatch(html.slice(html.indexOf('<main id="entry"'),html.indexOf('<section id="hud"')),/多人線上互動藝術空間/);
 assert.match(html,/僅使用 Google 登入驗證所需的基本帳號資訊/);
 assert.match(css,/#entry #entry-form\[hidden\]\{display:none!important\}/);
 assert.match(ui,/if\(this\.googleLoginBusy\)return/);
 assert.doesNotMatch(ui,/button\.disabled=true; \/\/ Avoid duplicate Google popups/);
});

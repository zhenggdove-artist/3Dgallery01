import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {reuseHttpSceneFields,mergeWingCatalog,applyWorldPatch} from '../src/shared/world-patch.js';
import {updateArtworkTitleVisibility,titleOpacityByDistance} from '../src/artwork-surface.js';
test('V219 HTTP/WS interleaving retains equal scene and inventory references without changing patch baseline',()=>{
 const aliases=new WeakMap(),base={revision:1,customArtworks:[{id:'a'}],artworkLayout:{a:{title:'a'}},cityDamage:{},profile:{inventory:['x'],equipment:{weapon:'x'},hp:100}};
 const http=JSON.parse(JSON.stringify(base));http.revision=2;http.profile.hp=90;
 const rendered=reuseHttpSceneFields(base,http,aliases);
 const wire=JSON.parse(JSON.stringify(base));wire.revision=3;wire.profile.hp=85;
 let world=reuseHttpSceneFields(rendered,wire,aliases);
 assert.equal(world.customArtworks,base.customArtworks);assert.equal(world.artworkLayout,base.artworkLayout);assert.equal(world.profile.inventory,base.profile.inventory);assert.equal(world.profile.hp,85);
 assert.notEqual(wire.customArtworks,base.customArtworks);
 const next=applyWorldPatch(wire,{base:3,revision:4,serverTime:1,fields:{},profile:{hp:80}});
 world=reuseHttpSceneFields(world,next,aliases);assert.equal(world.customArtworks,base.customArtworks);assert.equal(world.profile.inventory,base.profile.inventory);assert.equal(world.profile.hp,80);
 const edit={...next,revision:5,artworkLayout:{a:{title:'changed'}},profile:{...next.profile,inventory:['y']}};
 world=reuseHttpSceneFields(world,edit,aliases);assert.equal(world.artworkLayout,edit.artworkLayout);assert.equal(world.profile.inventory,edit.profile.inventory);
 assert.equal(mergeWingCatalog(base.customArtworks,base.customArtworks),base.customArtworks);
});
test('V219 zero-opacity artwork labels do not draw and wake with exact opacity',()=>{
 const root=new T.Group(),plate=new T.Sprite(new T.SpriteMaterial()),text=new T.Sprite(new T.SpriteMaterial());plate.add(text);root.add(plate);root.userData.titlePlate=plate;plate.userData.textSprite=text;root.userData.appearance={labelRevealDistance:10,labelNearFadeDistance:0};
 assert.equal(updateArtworkTitleVisibility(root,new T.Vector3(20,0,0)),0);assert.equal(plate.visible,false);
 assert.equal(updateArtworkTitleVisibility(root,new T.Vector3(8,0,0)),titleOpacityByDistance(8,10,0));assert.equal(plate.visible,true);assert.equal(plate.material.opacity,text.material.opacity);
 assert.equal(updateArtworkTitleVisibility(root,new T.Vector3(20,0,0),true),1);assert.equal(plate.visible,true);
});

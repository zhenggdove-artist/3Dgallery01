import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as THREE from 'three';
import {PlayerController} from '../src/player-controller.js';
const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const start=source.indexOf('async function confirmBuildPlacement()'),end=source.indexOf('function followSpectator',start);
assert.ok(start>=0&&end>start);
test('actual PLACE handler excludes simultaneous inputs, retains one request ID on failure and resets only after confirmation',async()=>{
 const button={disabled:false},requests=[],releases=[],draft={valid:true,publishing:false,requestId:'upload-fixture-request',artwork:{mediaId:'media',title:'Fixture',size:2,labelBackground:'#aa00cc'},position:[12,0,16]};
 const ctx={artworkWork:null,buildPlacement:draft,controller:{},artBombUploading:false,document:{getElementById:()=>button},arena:{clearBuildPreview(){}},ui:{clearBuildMode(){},toast(){}},sendAction:(action,body)=>{requests.push({action,body});return new Promise(resolve=>releases.push(resolve));}};
 runInNewContext(source.slice(start,end),ctx);
 const first=ctx.confirmBuildPlacement();await ctx.confirmBuildPlacement();assert.equal(requests.length,1);assert.equal(button.disabled,true);
 ctx.cancelBuildPlacement();assert.equal(ctx.buildPlacement,draft);
 releases.shift()(null);await first;assert.equal(button.disabled,false);assert.equal(ctx.buildPlacement,draft);
 const retry=ctx.confirmBuildPlacement();assert.equal(requests.length,2);assert.equal(requests[0].body.requestId,requests[1].body.requestId);assert.equal(requests[1].body.artwork.appearance.labelBackground,'#aa00cc');
 releases.shift()({ok:true});await retry;assert.equal(ctx.buildPlacement,null);assert.equal(button.disabled,false);
});
test('navigation framing recovers from malformed player bounds without propagating NaN to camera',()=>{
 const root=new THREE.Group(),g=new THREE.BoxGeometry(1,2,1);g.boundingBox=new THREE.Box3(new THREE.Vector3(NaN,0,0),new THREE.Vector3(NaN,1,1));root.add(new THREE.Mesh(g));root.position.set(12,0,10);
 const camera=new THREE.PerspectiveCamera(50,1.5,.1,250),controller={root,camera};
 const bounds=new THREE.Box3(new THREE.Vector3(8,0,8),new THREE.Vector3(10,3,10));
 PlayerController.prototype.frameWantedArtwork.call(controller,bounds,0);
 assert.ok(controller.wantedArtworkView);assert.ok(controller.wantedArtworkView.position.toArray().every(Number.isFinite));assert.ok(controller.wantedArtworkView.center.toArray().every(Number.isFinite));
 g.dispose();root.children[0].material.dispose();
});

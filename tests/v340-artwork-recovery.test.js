import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {LargeArtworkUploads,prepareOriginalImageSource,registerOriginalImageMember,removeOriginalImageMember,releaseOriginalImageSource} from '../src/artwork-image-residency.js';
import {NativeArtworkLoadQueue} from '../src/native-artwork-load-queue.js';
test('V340 existing full GPU handle without LOD fence must be certified rather than stay on proxy',async()=>{
 const properties=new WeakMap(),renderer={properties:{get(o){if(!properties.has(o))properties.set(o,{});return properties.get(o);}},getContext:()=>({isContextLost:()=>false,NO_ERROR:0,getError:()=>0})};
 const owner=new LargeArtworkUploads(renderer,{wait:async()=>true}),source=new T.Source({width:512,height:512});
 const lod={width:512,height:512,mask:new Uint8Array(2048),levels:[],bytes:2096};
 await prepareOriginalImageSource(source,new Blob(['source'],{type:'image/png'}),'image/png',owner,lod);
 const texture=new T.Texture();texture.source=source;texture.needsUpdate=true;
 const member={texture,lod:true,liveLODNear:()=>true,liveVisibility:()=>2};registerOriginalImageMember(member);
 const p=renderer.properties.get(texture);p.__version=texture.version;p.__webglTexture={};renderer.properties.get(source).__version=source.version;
 const queue=new NativeArtworkLoadQueue();
 assert.equal(owner.ready(member),true);
 assert.equal(owner.observe(member,true,queue,{mipChecked:true,liveRank:()=>2}),false);
 assert.ok(member.restoreJob);await member.restoreJob;
 assert.equal(member.lodFullGeneration,owner.generation);
 removeOriginalImageMember(member);releaseOriginalImageSource(source);
});

test('V340 pressure yield protects visible originals, confirmed proxy and closer/equal owners',()=>{
 const properties=new WeakMap(),renderer={properties:{get(o){if(!properties.has(o))properties.set(o,{});return properties.get(o);}}};
 const owner=new LargeArtworkUploads(renderer,{wait:async()=>true}),proxy=new T.Texture();
 renderer.properties.get(proxy).__webglTexture={};
 let visible=false,distance=4;
 const target={lod:true,liveLODNear:()=>true,liveRegionalDistance:()=>1};
 const member={lod:true,nativeMipTail:{texture:proxy,confirmed:true,generation:owner.generation},liveLODVisible:()=>visible,liveRegionalDistance:()=>distance};
 assert.equal(owner.canYieldLOD(member,target),true);
 visible=true;assert.equal(owner.canYieldLOD(member,target),false);
 visible=false;distance=1.5;assert.equal(owner.canYieldLOD(member,target),false);
 distance=4;member.nativeMipTail.confirmed=false;assert.equal(owner.canYieldLOD(member,target),false);
 member.nativeMipTail.confirmed=true;member.nativeMipTail.generation=-1;assert.equal(owner.canYieldLOD(member,target),false);
 proxy.dispose();
});

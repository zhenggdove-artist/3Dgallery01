import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createFlatArtworkMaterial,applyArtworkAppearance} from '../src/artwork-surface.js';
test('flat artwork uses unlit original texture, preserves alpha and sidedness, and clones retain ownership marker',()=>{
 const map=new THREE.Texture();map.colorSpace=THREE.SRGBColorSpace;
 const m=createFlatArtworkMaterial(map,{alphaTest:.035,side:THREE.DoubleSide});
 assert.ok(m.isMeshBasicMaterial);assert.equal(m.map,map);assert.equal(m.toneMapped,false);assert.equal(m.fog,true);
 assert.equal(m.alphaTest,.035);assert.equal(m.side,THREE.DoubleSide);assert.equal(m.emissiveMap,undefined);
 assert.equal(m.clone().userData.flatArtwork,true);
});
test('flat artwork retains GM color adjustment and excludes unrelated basic materials',()=>{
 const root=new THREE.Group();const art=createFlatArtworkMaterial(new THREE.Texture());const unrelated=new THREE.MeshBasicMaterial();
 root.add(new THREE.Mesh(new THREE.PlaneGeometry(),art),new THREE.Mesh(new THREE.PlaneGeometry(),unrelated));
 applyArtworkAppearance(root,{brightness:1.2,contrast:.8,saturation:.9,blackPoint:.1,tint:'#abcdef'});
 assert.ok(art.userData.artAdjust);assert.equal(unrelated.userData.artAdjust,undefined);
 const shader={uniforms:{},vertexShader:THREE.ShaderLib.basic.vertexShader,fragmentShader:THREE.ShaderLib.basic.fragmentShader};art.onBeforeCompile(shader);
 assert.ok(shader.vertexShader.includes('vArtworkViewPosition=mvPosition.xyz'));assert.ok(shader.fragmentShader.includes('dot(vArtworkViewPosition,vArtworkViewPosition)'));assert.deepEqual(shader.uniforms.artworkNearFade.value.toArray(),[1,.1]);
 assert.ok(shader.fragmentShader.includes('outgoingLight'));assert.equal(shader.uniforms.artGain.value.x,1.2);
 assert.equal(shader.uniforms.artGain.value.w,.1);
});

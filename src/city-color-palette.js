import * as THREE from 'three';
// Exact Float32 RGB triples, not quantized sRGB or reduced color precision.
// Small dictionary fits the conservative uniform budget; otherwise use the
// original attribute untouched. No shader texture lookup or per-frame work.
export function packCityColors(attribute,maxColors=128){
 if(!attribute?.isBufferAttribute||attribute.itemSize!==3||attribute.normalized||!(attribute.array instanceof Float32Array)||!Number.isInteger(maxColors)||maxColors<1||maxColors>256)return null;
 const source=attribute.array;if(source.length!==attribute.count*3||source.byteOffset%4)return null;
 const bits=new Uint32Array(source.buffer,source.byteOffset,source.length),indices=new Uint8Array(attribute.count),palette=[],map=new Map();
 for(let i=0;i<attribute.count;i++){
  const p=i*3;
  if(!Number.isFinite(source[p])||!Number.isFinite(source[p+1])||!Number.isFinite(source[p+2]))return null;
  const key=bits[p]+':'+bits[p+1]+':'+bits[p+2];
  let j=map.get(key);
  if(j===undefined){j=palette.length/3;if(j>=maxColors)return null;map.set(key,j);palette.push(bits[p],bits[p+1],bits[p+2]);}
  indices[i]=j;
 }
 const colors=new Float32Array(new Uint32Array(palette).buffer);
 const bytes=indices.byteLength+colors.byteLength;
 if(bytes>=source.byteLength)return null;
 return {indices,colors,bytes,rawBytes:source.byteLength,count:colors.length/3};
}
export function installCityColorPalette(mesh,renderer){
 const geometry=mesh?.geometry,material=mesh?.material;
 if(!renderer?.capabilities?.isWebGL2||!geometry||!material?.isMeshStandardMaterial||!material.vertexColors||geometry.getAttribute('cityColorIndex'))return null;
 // Reserve vectors for standard matrices, lighting, fog and the existing
 // damage/deformation shaders. Never select a palette on unknown limits.
 const max=Math.min(128,Math.floor((renderer.capabilities.maxVertexUniforms||0)-96));
 if(max<1)return null;
 const packed=packCityColors(geometry.getAttribute('color'),max);if(!packed)return null;
 const {indices,colors,count,rawBytes,bytes}=packed;
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
 geometry.setAttribute('cityColorIndex',new THREE.BufferAttribute(indices,1));geometry.deleteAttribute('color');
 material.onBeforeCompile=function(shader,...args){
  previous?.call(this,shader,...args);
  shader.uniforms.uCityExactColors={value:colors};
  shader.vertexShader='attribute float cityColorIndex;\nuniform vec3 uCityExactColors['+count+'];\n'+shader.vertexShader;
  // Keep Three's original color multiplication and interpolation. Only
  // the input RGB triple is obtained from the exact original dictionary.
  shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>','#define color uCityExactColors[int(cityColorIndex)]\n#include <color_vertex>\n#undef color');
 };
 material.customProgramCacheKey=()=>key+'-exact-city-color-'+count;
 material.needsUpdate=true;
 // CPU accounting: the retained palette is a uniform, not a mesh attribute.
 const result={rawBytes,bytes,count,saved:rawBytes-bytes};mesh.userData.cityColorPalette=result;
 globalThis.templeIphoneDiag?.mark('city-exact-color-palette',rawBytes,bytes,count);
 return result;
}

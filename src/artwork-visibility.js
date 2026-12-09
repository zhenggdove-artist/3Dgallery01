import * as THREE from 'three';
export const ART_RANGE=1,ART_SURFACE=2,ART_LABEL=4;
const center=new THREE.Vector3();
// Camera distance is independent of fog; editing is exempt. Distance
// uses the exhibit root center, not mutable mesh bounds.
export function artworkWithinRange(root,eye,limit=60){
 if(root.userData.editing)return true;
 if(!eye||!Number.isFinite(limit))return true;
 root.getWorldPosition(center);return center.distanceToSquared(eye)<=limit*limit;
}
// For animated/model geometry retain Three's native per-mesh frustum
// tests; never guess static bounds for skinned animation.
export function artworkRenderClass(root,view,limit=60){
 if(!root.visible)return 0;if(root.userData.editing)return ART_RANGE|ART_SURFACE|ART_LABEL;
 if(!artworkWithinRange(root,view.eye,limit))return 0;
 const d=root.userData.depthParts;
 if(!d)return ART_RANGE|ART_SURFACE;
 let result=ART_RANGE;const frustum=view.frustum;
 for(let i=0;i<3;i++){const part=i===0?d.front:i===1?d.back:d.side;if(!part?.visible)continue;part.updateWorldMatrix(false,false);if(part.frustumCulled===false||frustum.intersectsObject(part)){result|=ART_SURFACE;break;}}
 const plate=root.userData.titlePlate;
 if(plate?.visible){plate.updateWorldMatrix(false,false);const text=plate.userData.textSprite;if(plate.frustumCulled===false||frustum.intersectsSprite(plate))result|=ART_LABEL;else if(text?.visible){text.updateWorldMatrix(false,false);if(text.frustumCulled===false||frustum.intersectsSprite(text))result|=ART_LABEL;}}
 return result;
}

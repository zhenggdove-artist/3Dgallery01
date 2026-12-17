// Data-only interpolation for the low-frequency synthetic actor stream.
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
function angleDelta(a,b){return Math.atan2(Math.sin(b-a),Math.cos(b-a));}
export function sampleAmbientMotion(m,now,out){
 const t=m.duration?clamp((now-m.start)/m.duration,0,1):1;
 out[0]=m.from[0]+(m.to[0]-m.from[0])*t;out[1]=m.from[1]+(m.to[1]-m.from[1])*t;out[2]=m.from[2]+(m.to[2]-m.from[2])*t;
 m.rotation=m.fromRotation+angleDelta(m.fromRotation,m.toRotation)*t;
 // Never keep walking in place while waiting for a new server sample.
 m.animation=t<1&&m.moving?'walk':m.requestedAnimation==='walk'?'idle':m.requestedAnimation;
 return t;
}
export function acceptAmbientSample(old,state,now){
 const to=state.position.slice(),rotation=Number(state.rotation)||0,animation=String(state.animation||'idle'),at=Number(state.sampleAt)||0,spawnAt=Number(state.spawnAt)||0;
 if(!old||spawnAt!==old.spawnAt||Math.hypot(...to.map((n,i)=>n-old.to[i]))>12)
  return {from:to.slice(),to,start:now,duration:0,fromRotation:rotation,toRotation:rotation,rotation,requestedAnimation:animation,animation,at,receivedAt:now,spawnAt,moving:false};
 // A duplicate sample must not restart an active movement segment.
 if(to.every((v,i)=>v===old.to[i])&&rotation===old.toRotation){old.at=at||old.at;old.requestedAnimation=animation;old.receivedAt=now;return old;}
 const from=[0,0,0];sampleAmbientMotion(old,now,from);
 const serverGap=at>old.at&&old.at?at-old.at:0,wireGap=now-old.receivedAt;
 const duration=clamp(serverGap||wireGap||500,250,1100);
 return {from,to,start:now,duration,fromRotation:old.rotation,toRotation:rotation,rotation:old.rotation,requestedAnimation:animation,animation,at,receivedAt:now,spawnAt,moving:Math.hypot(to[0]-from[0],to[2]-from[2])>.001};
}

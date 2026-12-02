// The authored particle trajectory is unchanged. Compute each beam basis
// once, then write the original interleaved particle slots directly.
export function writeWaterStreamParticles(a,count,ends,source,age,widthFactor){
 const n=ends.length,thetaTime=age*11,splashTime=age*8;
 for(let beam=0;beam<n;beam++){
  const end=ends[beam],span=Math.max(1,Math.ceil((count-beam)/n));
  const dx=end.x-source.x,dy=end.y-source.y,dz=end.z-source.z;
  const length=Math.max(.001,Math.hypot(dx,dz)),sx=dz/length,sz=-dx/length;
  for(let i=beam,ordinal=0;i<count;i+=n,ordinal++){
   const progress=(ordinal/span+age*(.48+.055*(i%7)))%1;
   const theta=i*2.399963+thetaTime;
   const radius=(.08+.20*progress)*widthFactor;
   const splash=progress>.88?(progress-.88)/.12:0;
   const curve=Math.sin(theta)*radius+Math.cos(splashTime+i)*splash*.5;
   a[i*3]=source.x+dx*progress+sx*curve;
   a[i*3+1]=source.y+dy*progress+Math.cos(theta)*radius*.75+splash*Math.sin(theta*3)*.38;
   a[i*3+2]=source.z+dz*progress+sz*curve;
  }
 }
}

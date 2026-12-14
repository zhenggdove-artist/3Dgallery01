// GGR1. Little endian. Each row is seed (uint32), signed centimetres X, Z
// and signed milliradians yaw (int16). Ground-level rows retain the original format.
// Raised rows use the previously unused yaw interval [4096, 55296) and
// the two spare seed bits for decimetres and 320 discrete orientations.
// Row order is also the persistent fracture variation. No account data.
export const RUIN_BYTES=10;
const pending=new WeakMap();
export function recordRuin(world,s){
 let list=pending.get(world);
 if(!list)pending.set(world,list=[]);
 let seed=s.seed;
 if(seed==null){seed=0;for(const c of s.id)seed=(seed*31+c.charCodeAt(0))%1000000000;}
 const row=new DataView(new ArrayBuffer(RUIN_BYTES));
 row.setUint32(0,seed,true);
 row.setInt16(4,Math.round(s.position[0]*100),true);
 row.setInt16(6,Math.round(s.position[2]*100),true);
 const yaw=s.rotation||0;
 const level=Math.round(s.position[1]*10);
 if(level>0){
  const angle=Math.round(yaw*160/Math.PI);
  const packed=(level-1)*320+((angle%320)+320)%320;
  row.setUint32(0,seed+(packed&3)*0x40000000,true);
  row.setUint16(8,4096+(packed>>>2),true);
 }else row.setInt16(8,Math.round(Math.atan2(Math.sin(yaw),Math.cos(yaw))*1000),true);
 list.push(new Uint8Array(row.buffer));
 world.ruinCount=(world.ruinCount||0)+1;
}
export function pendingRuins(world){return pending.get(world);}
export function finishRuins(world){pending.delete(world);}
export function readRuin(data,i,ordinal){
 const k=i*RUIN_BYTES,raw=data.getUint32(k,true),word=data.getUint16(k+8,true);
 const raised=word>=4096&&word<55296,seed=raised?raw&0x3fffffff:raw;
 const packed=raised?(word-4096)*4+(raw>>>30):0;
 return {seed,position:[data.getInt16(k+4,true)/100,raised?(1+Math.floor(packed/320))/10:0,data.getInt16(k+6,true)/100],
  rotation:raised?(packed%320)*Math.PI/160:data.getInt16(k+8,true)/1000,
  form:(seed+ordinal)%4,ordinal,ruin:true};
}

export function makeMPF(primary,auxiliary){
 const tiff=new Uint8Array(82),d=new DataView(tiff.buffer);tiff.set([77,77,0,42],0);d.setUint32(4,8);d.setUint16(8,3);
 const entry=(p,tag,type,count,value)=>{d.setUint16(p,tag);d.setUint16(p+2,type);d.setUint32(p+4,count);d.setUint32(p+8,value);};
 entry(10,0xb000,7,4,0x30313030);entry(22,0xb001,4,1,2);entry(34,0xb002,7,32,50);
 const app=new Uint8Array(90);app.set([255,226,0,88,77,80,70,0],0);
 const firstSize=primary.size+app.length;d.setUint32(50,0x030000);d.setUint32(54,firstSize);d.setUint32(70,auxiliary.size);d.setUint32(74,firstSize-10);
 app.set(tiff,8);return new Blob([primary.slice(0,2),app,primary.slice(2),auxiliary],{type:'image/jpeg'});
}

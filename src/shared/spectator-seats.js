// Explicit spectators retain their own capacity; fighters have no admission cap.
// Keep globally unique seat IDs and reserve the GM's original fighter seat.
export function availableRoleSeat(rows,role,maxFighters=Infinity,maxSpectators=100){
 if(role!=='fighter'&&role!=='spectator')return undefined;
 const occupied=new Set();
 let fighters=0,spectators=0;
 for(const row of rows||[]){
  if(Number.isInteger(row.seat))occupied.add(row.seat);
  if(row.role==='fighter')fighters++;
  if(row.role==='spectator'){
   spectators++;
   if(Number.isInteger(row.preview_seat)){occupied.add(row.preview_seat);fighters++;}
  }
 }
 if(role==='fighter'?fighters>=maxFighters:spectators>=maxSpectators)return undefined;
 // Retain the legacy spectator starting ID without reserving a fixed ID range.
 let seat=role==='fighter'?0:4;
 while(occupied.has(seat))seat++;
 return seat;
}

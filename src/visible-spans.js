// Reuse every immutable span already at the same offset, even after equal-size changes.
export function repackVisibleSpans(attribute,previous,next,stats=null){
 let j=0,oldOffset=0,end=0,low=Infinity,high=0,first=null,sourceEnd=0,dest=0,amount=0;
 const flush=()=>{
  if(!first)return;
  attribute.array.set(amount===first.length?first:new first.constructor(first.buffer,first.byteOffset,amount),dest);
  first=null;amount=0;
 };
 for(const span of next){
  while(j<previous.length&&oldOffset<end)oldOffset+=previous[j++].length;
  if(oldOffset!==end||previous[j]!==span){
   if(span.length){
    if(first&&(first.buffer!==span.buffer||sourceEnd!==span.byteOffset||dest+amount!==end||first.constructor!==span.constructor))flush();
    if(!first){first=span;dest=end;}
    amount+=span.length;sourceEnd=span.byteOffset+span.byteLength;
    if(stats)stats.copiedBytes+=span.byteLength;
    low=Math.min(low,end);high=Math.max(high,end+span.length);
   }
  }else if(span.length)flush();
  end+=span.length;
 }
 flush();
 if(high>low){
  if(stats)stats.dirtyBytes+=(high-low)*attribute.array.BYTES_PER_ELEMENT;
  // A second update before rendering must not discard the first pending upload.
  for(const r of attribute.updateRanges||[]){low=Math.min(low,r.start);high=Math.max(high,r.start+r.count);}
  attribute.clearUpdateRanges();attribute.addUpdateRange(low,high-low);attribute.needsUpdate=true;
 }
 return end;
}

// Dense range packing for opaque primitives. Retain the intersection of
// surviving spans with the next draw range; fill only holes and newly exposed
// tails. All writes read immutable source views, never overlapping GPU data.
// Near and far streams can grow from opposite ends of ONE buffer.
export class StableSpanStream{
 constructor(spans=[],start=0){
  this.segments=[];this.sources=new Set(spans);this.nextSources=new Set();this.kept=[];this.pending=[];this.nextSegments=[];this.start=start;let offset=start;
  for(const source of spans){if(source.length)this.segments.push({source,from:0,start:offset,length:source.length});offset+=source.length;}
 }
 pack(attribute,spans,start,dirty,stats=null){
  const sources=this.nextSources;sources.clear();let total=0,same=start===this.start;
  for(const source of spans){if(!sources.has(source)){sources.add(source);total+=source.length;if(!this.sources.has(source))same=false;}}
  if(same&&sources.size===this.sources.size){sources.clear();return total;}
  const end=start+total,kept=this.kept,pending=this.pending;kept.length=pending.length=0;
  // Fragment metadata is bounded by active tile count, not session length.
  if(this.segments.length>sources.size*4+128){
   this.segments.length=0;let offset=start;for(const source of spans){if(!source.length)continue;attribute.array.set(source,offset);dirty.push({start:offset,count:source.length});if(stats)stats.copiedBytes+=source.byteLength;this.segments.push({source,from:0,start:offset,length:source.length});offset+=source.length;}
   this.nextSources=this.sources;this.sources=sources;this.nextSources.clear();this.start=start;return total;
  }
  for(const r of this.segments){
   if(!sources.has(r.source))continue;
   const a=Math.max(start,r.start),b=Math.min(end,r.start+r.length);
   if(b<=a){pending.push({source:r.source,from:r.from,length:r.length});continue;}
   if(a>r.start)pending.push({source:r.source,from:r.from,length:a-r.start});
   kept.push(a===r.start&&b===r.start+r.length?r:{source:r.source,from:r.from+a-r.start,start:a,length:b-a});
   if(b<r.start+r.length)pending.push({source:r.source,from:r.from+b-r.start,length:r.start+r.length-b});
  }
  for(const source of sources)if(!this.sources.has(source)&&source.length)pending.push({source,from:0,length:source.length});
  const result=this.nextSegments;result.length=0;let pos=start,pi=0,used=0;
  const fill=limit=>{
   while(pos<limit){
    const p=pending[pi];if(!p)throw Error('Stable stream missing source data');
    const n=Math.min(limit-pos,p.length-used),from=p.from+used;
    attribute.array.set(from===0&&n===p.source.length?p.source:p.source.subarray(from,from+n),pos);
    dirty.push({start:pos,count:n});if(stats)stats.copiedBytes+=n*attribute.array.BYTES_PER_ELEMENT;
    result.push({source:p.source,from,start:pos,length:n});pos+=n;used+=n;
    if(used===p.length){pi++;used=0;}
   }
  };
  for(const r of kept){fill(r.start);result.push(r);pos=r.start+r.length;}
  fill(end);if(pi!==pending.length)throw Error('Stable stream unused source data');
  // Coalesce adjacent pieces to bound metadata growth during long sessions.
  let n=0;for(const r of result){const p=result[n-1];if(p&&p.source===r.source&&p.from+p.length===r.from&&p.start+p.length===r.start)p.length+=r.length;else result[n++]=r;}
  result.length=n;this.nextSegments=this.segments;this.segments=result;this.nextSegments.length=0;kept.length=pending.length=0;this.nextSources=this.sources;this.sources=sources;this.nextSources.clear();this.start=start;return total;
 }
}
// Merge overlapping dirty ranges, then merge the cheapest gaps to cap
// driver calls. Keep previous unsubmitted changes (e.g. skipped GPU frame).
export function flushStableRanges(attribute,dirty,stats=null,limit=8){
 if(!dirty.length)return;
 for(const r of attribute.updateRanges||[])dirty.push({start:r.start,count:r.count});
 dirty.sort((a,b)=>a.start-b.start);
 let n=0;for(const r of dirty){const p=dirty[n-1];if(p&&p.start+p.count>=r.start)p.count=Math.max(p.count,r.start+r.count-p.start);else dirty[n++]=r;}
 dirty.length=n;
 if(dirty.length>limit){
  // Keep the largest gaps, merging the others in one linear pass. Avoid a
  // quadratic search/splice loop during a full 360-degree camera turn.
  // Only the largest limit-1 gaps matter. Keep that small ordered
  // selection directly, rather than allocating and sorting every gap.
  // Equal gaps retain the earlier boundary, exactly as before.
  const indices=[],sizes=[],capacity=Math.max(0,limit-1);
  if(capacity)for(let i=1;i<dirty.length;i++){
   const size=dirty[i].start-dirty[i-1].start-dirty[i-1].count;
   if(indices.length===capacity&&size<=sizes[capacity-1])continue;
   let j=indices.length;while(j>0&&size>sizes[j-1])j--;
   indices.splice(j,0,i);sizes.splice(j,0,size);
   if(indices.length>capacity){indices.pop();sizes.pop();}
  }
  indices.sort((a,b)=>a-b);
  let j=1,k=0;for(let i=1;i<dirty.length;i++){const r=dirty[i],p=dirty[j-1];if(indices[k]===i){dirty[j++]=r;k++;}else p.count=r.start+r.count-p.start;}dirty.length=j;
 }
 attribute.clearUpdateRanges();for(const r of dirty){attribute.addUpdateRange(r.start,r.count);if(stats)stats.dirtyBytes+=r.count*attribute.array.BYTES_PER_ELEMENT;}
 attribute.needsUpdate=true;dirty.length=0;
}

// Repeated writes before the next GPU submission need only the union of
// their component ranges, not a new record for every simulation update.
// Keep the ranges sorted and disjoint without changing any uploaded values.
export function markMergedUpdateRange(attribute,start,count){
 if(count<=0)return;
 const ranges=attribute.updateRanges;
 if(!Array.isArray(ranges)){attribute.addUpdateRange?.(start,count);attribute.needsUpdate=true;return;}
 let end=start+count,i=0;
 while(i<ranges.length&&ranges[i].start+ranges[i].count<start)i++;
 let j=i;
 while(j<ranges.length&&ranges[j].start<=end){start=Math.min(start,ranges[j].start);end=Math.max(end,ranges[j].start+ranges[j].count);j++;}
 if(j===i)ranges.splice(i,0,{start,count:end-start});
 else{const r=ranges[i];r.start=start;r.count=end-start;if(j>i+1)ranges.splice(i+1,j-i-1);}
 attribute.needsUpdate=true;
}

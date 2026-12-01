// Reuse every immutable span already at the same offset, even after equal-size changes.
export function repackVisibleSpans(attribute,previous,next,stats=null){
 let j=0,oldOffset=0,end=0,low=Infinity,high=0;
 for(const span of next){
  while(j<previous.length&&oldOffset<end)oldOffset+=previous[j++].length;
  if(oldOffset!==end||previous[j]!==span){
   attribute.array.set(span,end);if(stats)stats.copiedBytes+=span.byteLength;
   if(span.length){low=Math.min(low,end);high=Math.max(high,end+span.length);}
  }
  end+=span.length;
 }
 if(high>low){
  if(stats)stats.dirtyBytes+=(high-low)*attribute.array.BYTES_PER_ELEMENT;
  // A second update before rendering must not discard the first pending upload.
  for(const r of attribute.updateRanges||[]){low=Math.min(low,r.start);high=Math.max(high,r.start+r.count);}
  attribute.clearUpdateRanges();attribute.addUpdateRange(low,high-low);attribute.needsUpdate=true;
 }
 return end;
}

// Evaluate in artwork pixels, independent of CSS zoom and device pixel ratio.
// Allow one pixel of sampling/rounding tolerance, never a visible bridge.
export function drawingOutlineEndsMeet(dx,dy,brushWidth){
 const tolerance=Math.min(1,brushWidth);
 return dx*dx+dy*dy<=tolerance*tolerance;
}

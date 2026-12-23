export const CONTROL_KEYS=Object.freeze(['stick','attack','jump','quickbar','guide','photo','graphics','wingGift','artistGift','maskGift','mail']);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function validControlLayout(value){
 return value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>CONTROL_KEYS.includes(k)&&validControlRect(value[k]));
}
export function validControlRect(r){return !!r&&Object.keys(r).length===4&&['x','y','w','h'].every(k=>Number.isFinite(r[k]))&&r.x>=0&&r.x<=1&&r.y>=0&&r.y<=1&&r.w>=.04&&r.w<=1&&r.h>=.04&&r.h<=1;}
export function controlPixels(rect,width,height){
 const unit=Math.max(1,Math.min(width,height)),w=Math.min(width,rect.w*unit),h=Math.min(height,rect.h*unit);
 return {x:rect.x*(width-w),y:rect.y*(height-h),w,h};
}
export function controlNormalized(rect,width,height){
 const unit=Math.max(1,Math.min(width,height)),w=clamp(rect.w,unit*.04,unit),h=clamp(rect.h,unit*.04,unit);
 return {x:clamp(rect.x/Math.max(1,width-w),0,1),y:clamp(rect.y/Math.max(1,height-h),0,1),w:w/unit,h:h/unit};
}
export function resizeControl(r,handle,dx,dy,width,height,min=24){
 const unit=Math.min(width,height),minW=Math.min(unit,Math.max(min,unit*.04)),minH=minW;
 if(handle==='move')return {...r,x:clamp(r.x+dx,0,width-r.w),y:clamp(r.y+dy,0,height-r.h)};
 const sx=handle.includes('w')?-1:handle.includes('e')?1:0,sy=handle.includes('n')?-1:handle.includes('s')?1:0;
 const maxW=Math.min(unit,sx<0?r.x+r.w:width-r.x),maxH=Math.min(unit,sy<0?r.y+r.h:height-r.y);
 let w=r.w,h=r.h;
 if(sx&&sy){
  const factor=(r.w*(r.w+sx*dx)+r.h*(r.h+sy*dy))/(r.w*r.w+r.h*r.h);
  const low=Math.min(Math.max(minW/r.w,minH/r.h),Math.min(maxW/r.w,maxH/r.h));
  const scale=clamp(factor,low,Math.min(maxW/r.w,maxH/r.h));w*=scale;h*=scale;
 }else if(sx)w=clamp(r.w+sx*dx,Math.min(minW,maxW),maxW);
 else if(sy)h=clamp(r.h+sy*dy,Math.min(minH,maxH),maxH);
 return {x:sx<0?r.x+r.w-w:r.x,y:sy<0?r.y+r.h-h:r.y,w,h};
}

export const CONTROL_DEVICES=Object.freeze(['mobile','tablet','desktop']);
// Legacy layouts were authored in the phone viewport. Never enlarge them onto tablets.
export function controlsForDevice(value,device){return value?.devices?.[device]??(device==='tablet'?{}:value?.controls??{});}
export function classifyControlDevice({width,height,screenWidth,screenHeight,coarse=false,ipad=false}){
 if(ipad||coarse&&Math.min(screenWidth||width,screenHeight||height)>=600)return 'tablet';
 return coarse||width<=720?'mobile':'desktop';
}

// SPDX-License-Identifier: GPL-2.0-or-later
export const PREFS_KEY='classic-tyrian21-mobile-v1';
export const defaults=Object.freeze({control:'joystick',size:112,deadzone:0.28,opacity:0.85,sensitivity:1,aspect:'original',filter:'pixel'});
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const finite=(v,fallback,min,max)=>typeof v==='number'&&Number.isFinite(v)?clamp(v,min,max):fallback;
export function normalizePrefs(raw={}){
  if(!raw||typeof raw!=='object')raw={};
  return {control:['joystick','floating','drag'].includes(raw.control)?raw.control:defaults.control,
    size:finite(raw.size,defaults.size,80,144),deadzone:finite(raw.deadzone,defaults.deadzone,0.12,0.44),
    opacity:finite(raw.opacity,defaults.opacity,0.35,1),sensitivity:finite(raw.sensitivity,defaults.sensitivity,0.5,1.8),
    aspect:raw.aspect==='crt43'?'crt43':'original',filter:['pixel','smooth','crt'].includes(raw.filter)?raw.filter:'pixel'};
}
export function fitLayout(w,h,ratio=1.6){
  w=Math.max(1,w);h=Math.max(1,h);ratio=ratio===4/3?4/3:1.6;
  const landscape=w>=h;
  const rect=(x,y,width,height)=>({x,y,width:Math.max(0,width),height:Math.max(0,height)});
  const fit=(x,y,width,height)=>{const fw=Math.max(0,Math.min(width,height*ratio)),fh=fw/ratio;return rect(x+(width-fw)/2,y+(height-fh)/2,fw,fh)};
  if(landscape){
    // Use surplus display width for controls; no control covers the frame.
    const side=Math.min(152,Math.max(92,w*0.16),w*0.28);
    return {orientation:'landscape',frame:fit(side,0,w-2*side,h),pad:rect(0,44,side,h-44),acts:rect(w-side,44,side,h-44),tools:rect(0,0,side,44),rightTools:rect(w-side,0,side,44)};
  }
  const header=Math.min(44,h*0.12),controls=Math.min(224,Math.max(132,h*0.34),h*0.53);
  const frame=fit(0,header,w,h-header-controls);
  return {orientation:'portrait',frame,pad:rect(0,h-controls,w/2,controls),acts:rect(w/2,h-controls,w/2,controls),tools:rect(0,0,w/2,header),rightTools:rect(w/2,0,w/2,header)};
}
export function gamePoint(rect,x,y){
  if(!rect||rect.width<=0||rect.height<=0||!Number.isFinite(x)||!Number.isFinite(y))return null;
  const dx=(x-rect.left)/rect.width,dy=(y-rect.top)/rect.height;
  if(dx<0||dy<0||dx>=1||dy>=1)return null;
  return {x:Math.min(319,Math.floor(dx*320)),y:Math.min(199,Math.floor(dy*200))};
}
// Native Tyrian mouse path clamps each axis to +/-30 before applying its
// original movement/acceleration. Queue bounded logical deltas, no teleport.
export function relativeDrag(){
  let x=0,y=0;
  return {add(dx,dy,rect,gain=1){
    if(!rect||rect.width<=0||rect.height<=0||!Number.isFinite(dx)||!Number.isFinite(dy))return;
    x=clamp(x+dx/rect.width*320*4*gain,-120,120);
    y=clamp(y+dy/rect.height*200*4*gain,-120,120);
  },take(){const a=Math.round(clamp(x,-30,30)),b=Math.round(clamp(y,-30,30));x-=a;y-=b;return (a&255)|((b&255)<<8)},clear(){x=0;y=0}};
}
export function loadPrefs(storage){try{return normalizePrefs(JSON.parse(storage.getItem(PREFS_KEY)||'{}'))}catch{return {...defaults}}}
export function savePrefs(storage,prefs){try{storage.setItem(PREFS_KEY,JSON.stringify(normalizePrefs(prefs)));return true}catch{return false}}

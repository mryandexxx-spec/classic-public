// SPDX-License-Identifier: GPL-2.0-or-later
export const UP=82,DOWN=81,LEFT=80,RIGHT=79;
export function directions(dx,dy,dead=0.28){
  if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.hypot(dx,dy)<dead)return [];
  const n=Math.hypot(dx,dy),x=dx/n,y=dy/n,keys=[];
  if(Math.abs(x)>=0.38)keys.push(x<0?LEFT:RIGHT);
  if(Math.abs(y)>=0.38)keys.push(y<0?UP:DOWN);
  return keys;
}
// Each pointer owns a set of keys. Release only keys no other pointer holds.
export function inputMixer(send){
  const pointers=new Map();
  const union=()=>new Set([...pointers.values()].flat());
  function update(id,keys){
    const before=union();
    if(keys.length)pointers.set(id,[...new Set(keys)]);else pointers.delete(id);
    const after=union();
    for(const k of before)if(!after.has(k))send(k,false);
    for(const k of after)if(!before.has(k))send(k,true);
  }
  return {update,release:id=>update(id,[]),releaseAll:()=>{for(const id of [...pointers.keys()])update(id,[])},held:()=>[...union()]};
}

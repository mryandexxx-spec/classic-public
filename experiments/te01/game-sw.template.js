// SPDX-License-Identifier: GPL-2.0-or-later
// Build step replaces both literals with the actual byte-hashed inventory.
const VERSION='__VERSION__', FILES=__FILES__;
const PREFIX='classic-tyrian21-enhanced-engine-', CACHE=PREFIX+VERSION;
const root=new URL(self.registration.scope);
const urls=new Map(FILES.map(f=>[new URL(f.name,root).href,f.sha256]));
const shell=new URL('play.html',root).href;
async function digest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')}
self.addEventListener('install',e=>e.waitUntil((async()=>{
  // The new cache is not used by the active worker until all bytes are verified.
  const c=await caches.open(CACHE);
  try{
    for(const [url,hash] of urls){
      const request=new URL(url);request.searchParams.set('package',VERSION);
      const response=await fetch(request.href,{cache:'no-store',redirect:'error'});
      if(!response.ok||await digest(await response.clone().arrayBuffer())!==hash)throw Error('package integrity: '+url);
      await c.put(url,response);
    }
  }catch(e){await caches.delete(CACHE);throw e}
})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
async function ready(verify=false){
  try{
    const c=await caches.open(CACHE);
    for(const [url,hash] of urls){
      const response=await c.match(url);
      if(!response||verify&&await digest(await response.arrayBuffer())!==hash)return false;
    }
    return true;
  }catch{return false}
}
function inScope(client){return client?.type==='window'&&typeof client.url==='string'&&client.url.startsWith(root.href)}
self.addEventListener('message',e=>{
  if(!e.ports[0])return;
  const reply=v=>e.ports[0].postMessage(v);
  if(e.data?.kind==='check'){
    e.waitUntil((async()=>reply({version:VERSION,ready:await ready(),activation:1}))());
    return;
  }
  if(e.data?.kind!=='activate')return;
  e.waitUntil((async()=>{
    if(e.data.version!==VERSION||!inScope(e.source)){reply({accepted:false,reason:'scope'});return}
    if(!await ready(true)){reply({accepted:false,reason:'integrity'});return}
    const windows=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(inScope);
    if(windows.length!==1||windows[0].id!==e.source.id){reply({accepted:false,reason:'clients'});return}
    // Only the single requesting window, with the engine locked at setup,
    // can explicitly activate a completely verified waiting package.
    await self.skipWaiting();
    reply({accepted:true,version:VERSION});
  })().catch(()=>reply({accepted:false,reason:'activation'})));
});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url), plain=u.origin+u.pathname;
  const target=e.request.mode==='navigate'&&(plain===root.href||plain===shell)?shell:urls.has(u.href)?u.href:null;
  if(!target)return;
  // Never mix versions on a partial installation or cache eviction.
  e.respondWith((async()=>{const c=await caches.open(CACHE);return (await c.match(target))||new Response('Game package incomplete. Reconnect and reopen.',{status:503})})());
});

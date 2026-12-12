// SPDX-License-Identifier: GPL-2.0-or-later
// Build step replaces both literals with the actual byte-hashed inventory.
const VERSION='__VERSION__', FILES=__FILES__;
const PREFIX='classic-tyrian21-engine-', CACHE=PREFIX+VERSION;
const root=new URL(self.registration.scope);
const urls=new Map(FILES.map(f=>[new URL(f.name,root).href,f.sha256]));
const shell=new URL('play.html',root).href;
async function digest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')}
self.addEventListener('install',e=>e.waitUntil((async()=>{
  // The new cache is not used by the active worker until all bytes are verified.
  const c=await caches.open(CACHE);
  try{
    for(const [url,hash] of urls){
      const response=await fetch(url,{cache:'reload',redirect:'error'});
      if(!response.ok||await digest(await response.clone().arrayBuffer())!==hash)throw Error('package integrity: '+url);
      await c.put(url,response);
    }
  }catch(e){await caches.delete(CACHE);throw e}
})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('message',e=>{
  if(e.data?.kind!=='check'||!e.ports[0])return;
  e.waitUntil((async()=>{
    let ready=false;
    try{const c=await caches.open(CACHE);ready=(await Promise.all([...urls.keys()].map(u=>c.match(u)))).every(Boolean)}catch{}
    e.ports[0].postMessage({version:VERSION,ready});
  })());
});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url), plain=u.origin+u.pathname;
  const target=e.request.mode==='navigate'&&(plain===root.href||plain===shell)?shell:urls.has(u.href)?u.href:null;
  if(!target)return;
  // Never mix versions on a partial installation or cache eviction.
  e.respondWith((async()=>{const c=await caches.open(CACHE);return (await c.match(target))||new Response('Game package incomplete. Reconnect and reopen.',{status:503})})());
});

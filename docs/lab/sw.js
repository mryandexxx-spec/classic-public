// Same-origin synthetic assets only; no external caching or forced activation.
const BUILD='L4.1-r3', CACHE='classic-device-lab-'+BUILD;
const paths=['./index.html','./style.css','./app.mjs','./core.mjs','./worker.mjs','./manifest.webmanifest','./icon.svg'];
const urls=paths.map(p=>new URL(p,self.registration.scope).href), shell=urls[0];
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(urls.map(url=>new Request(url,{cache:'reload'})))})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('classic-device-lab-')&&key!==CACHE)await caches.delete(key);await self.clients.claim()})()));
self.addEventListener('message',e=>{if(e.data?.kind==='version'&&e.ports[0])e.ports[0].postMessage(BUILD)});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const u=new URL(e.request.url), root=new URL(self.registration.scope);if(u.origin!==root.origin||u.searchParams.has('network_probe'))return;const path=u.origin+u.pathname;const target=e.request.mode==='navigate'&&(path===root.href||path===shell)?shell:urls.includes(path)?path:null;if(!target)return;e.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(target)||fetch(e.request)})())});

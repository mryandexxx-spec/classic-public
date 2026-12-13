// SPDX-License-Identifier: GPL-2.0-or-later
// One actual browser profile, two sibling PWA scopes, one active game at a time.
// The original ZIP is never served or uploaded.
import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join,extname} from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const enhanced=resolve(process.argv[2]),classic=resolve(process.argv[3]),archive=resolve(process.argv[4]);
const fullLocale=process.env.EXPECT_NATIVE_RU==='6',updateRepair=fullLocale||process.env.EXPECT_NATIVE_RU==='5',visualRepair=updateRepair||process.env.EXPECT_NATIVE_RU==='4',nativeExtended=visualRepair||process.env.EXPECT_NATIVE_RU==='3',nativeRU=nativeExtended||process.env.EXPECT_NATIVE_RU==='1', enhancedBuild=fullLocale?'TE01-l10n':updateRepair?'TE01-e1.3-r1-u1':visualRepair?'TE01-e1.3-r1':nativeExtended?'TE01-e1.3':nativeRU?'TE01-e1.1':'TE01-e1';
const previous=process.argv[5]?resolve(process.argv[5]):null;let enhancedRoot=enhanced,fixture=null;
const allowed=new Set(['/play.html','/play.mjs','/import.mjs','/engine.js','/engine.wasm','/save.mjs','/input.mjs','/offline.mjs','/game-sw.js','/game.webmanifest','/game-icon.svg','/package.json','/COPYING','/NOTICES.md','/LGPL-2.1.txt','/THIRD-PARTY-NOTICES.txt','/sources.html','/mobile-ui.mjs','/mobile.css','/enhanced.mjs','/enhanced.css','/edition.json','/localization.mjs']);
const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.json':'application/json','.css':'text/css'};
const server=createServer((req,res)=>{try{
 const path=new URL(req.url,'http://127.0.0.1').pathname,m=path.match(/^\/(tyrian|tyrian-enhanced)(\/.*)$/);
 if(!m||!allowed.has(m[2])){res.writeHead(404);res.end();return}
 const root=m[1]==='tyrian'?classic:enhancedRoot;
 res.writeHead(200,{'Content-Type':mime[extname(m[2])]||'text/plain','Cache-Control':'no-store'});res.end(m[1]==='tyrian-enhanced'&&fixture?.has(m[2])?fixture.get(m[2]):readFileSync(join(root,m[2].slice(1))));
}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
const profile=mkdtempSync(join(tmpdir(),'te01-'));let chrome,ws;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=20000){const t=Date.now()+ms;while(Date.now()<t){const x=await fn();if(x)return x;await sleep(100)}throw Error('timeout')}
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const url=e=>origin+'/'+e+'/play.html?smoke=1';
 chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-features=BackForwardCache','--mute-audio','--remote-debugging-port=0','--user-data-dir='+profile,'--window-size=852,500','about:blank'],{stdio:'ignore'});
 const port=await until(()=>{try{return readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]}catch{return null}});
 const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();ws=new WebSocket(pages.find(x=>x.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true})});
 let id=0;const waiting=new Map(),exceptions=[];
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&waiting.has(m.id)){const f=waiting.get(m.id);waiting.delete(m.id);m.error?f.no(Error(m.error.message)):f.ok(m.result)}if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails.text)});
 const send=(method,params={})=>new Promise((ok,no)=>{const n=++id;waiting.set(n,{ok,no});ws.send(JSON.stringify({id:n,method,params}))});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
 const get=()=>ev('globalThis.t01Game||null');
 const wait=async(label,check,ms=25000)=>{try{return await until(async()=>{const r=await get();if(r?.phase==='error'||r?.saveError)throw Error(JSON.stringify(r));return r&&check(r)?r:null},ms)}catch(e){throw Error(label+': '+e.message+'; '+JSON.stringify(await get()))}};
 const choose=async()=>{const {root}=await send('DOM.getDocument');const {nodeId}=await send('DOM.querySelector',{nodeId:root.nodeId,selector:'#archive'});await send('DOM.setFileInputFiles',{nodeId,files:[archive]})};
 const point=async(selector,dx=0,dy=0)=>ev('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');if(e.closest("#settingsPanel,#setup,#teMenu"))e.scrollIntoView({block:"center",inline:"nearest"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2+('+dx+')*r.width/2,y:r.y+r.height/2+('+dy+')*r.height/2}})()');
 const tapPoint=async p=>{await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...p,id:1,radiusX:2,radiusY:2}]});await sleep(70);await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})};
 const tap=async selector=>tapPoint(await point(selector));
 const gameTap=async(x,y)=>tapPoint(await point('#screenTouch',x/160-1,y/100-1));
 const menu=name=>wait('menu '+name,r=>r.menu===name);
 const nav=async(e,build)=>{await send('Page.navigate',{url:url(e)});await wait('new '+build,r=>r.build===build&&['ready','needs-data'].includes(r.phase))};
 const importGame=async()=>{await choose();return wait('ready original and SW',r=>r.phase==='ready'&&r.archive?.count===69&&r.offline==='ready')};
 const panel=screen=>wait('actual native '+screen,r=>r.enhanced?.nativeText?.panel===screen&&r.enhanced.nativeText.draws[screen]>0);
 const checkSettings=async()=>{
   await gameTap(160,162);await panel('settings');
   await gameTap(95,43);await panel('settings-graphics');
   await gameTap(95,64);await panel('settings');
   await gameTap(95,64);await panel('settings-sound');
   await gameTap(95,85);await panel('settings');
   const visits=(await get()).titleVisits;
   await gameTap(95,106);
   await wait('return to original title',r=>r.menu==='title'&&r.titleVisits>visits&&r.enhanced.nativeText.panel==='title');
   console.log('TE01 E1.3 native title settings / graphics / sound touch navigation PASS');
 };
 const play=async(russian)=>{
   await tap('#start');await menu('title');
   const nativeMenu=async name=>{await menu(name);if(russian&&nativeRU)await wait('actual Cyrillic glyph draw '+name,r=>r.menu===name&&r.enhanced.nativeText.language==='ru'&&r.enhanced.nativeText.draws[name]>0)};
   if(russian&&nativeRU){
     await wait('three original font tables extended',r=>r.enhanced.nativeText.language==='ru'&&[0,1,2].every(k=>r.enhanced.nativeText.fonts[k]===(fullLocale?66:33)));
     assert.equal(await ev('document.querySelector("#teMenu")===null'),true);
     if(visualRepair)await wait('all Cyrillic glyph rasters at eleven native brightness values in three fonts',r=>[0,1,2].every(k=>r.enhanced.nativeText.raster[k]?.count===(fullLocale?69:33)&&r.enhanced.nativeText.raster[k]?.shades===11));
     await nativeMenu('title');
     if(nativeExtended)await checkSettings();
   }else if(russian){await until(()=>ev('!document.querySelector("#teMenu").hidden'));assert.equal(await ev('document.querySelector("#teMenuTitle").textContent'),'Главное меню')}
   const select=async(i,x,y)=>russian&&!nativeRU?tap('#teMenu button[data-menu-index="'+i+'"]'):gameTap(x,y);
   await select(0,160,110);await nativeMenu('gameplay');await select(1,160,83);await nativeMenu('episode');await select(0,nativeRU&&russian?40:80,56);await nativeMenu('difficulty');await select(1,160,83);
   let live;
   for(let i=0;i<60;i++){const r=await get();if(r?.phase==='error'||r?.saveError)throw Error(JSON.stringify(r));if(r?.live&&r.levelTicks>=4){live=r;break}if(r?.menu==='intermission'||r?.menu==='shop')await tap('[data-key="40"]');await sleep(350)}
   assert.ok(live,'native level not reached '+JSON.stringify(await get()));
   return wait('native checkpoint',r=>r.live&&r.checkpoint.revision>0&&r.nativeSaved?.slot===11);
 };
 const backup=()=>ev("(async()=>{const m=await import('./save.mjs');const s=await m.readCheckpoints();return m.encodeBackup(s.files['tyrian.sav'])})()");
 const reject=async raw=>ev("(async()=>{const m=await import('./save.mjs');try{await m.decodeBackup("+JSON.stringify(raw)+");return false}catch(e){return /incompatible backup/.test(e.message)}})()");
 await send('Runtime.enable');await send('Page.enable');await send('DOM.enable');await send('Network.enable');
 await send('Emulation.setDeviceMetricsOverride',{width:852,height:393,deviceScaleFactor:1,mobile:true});await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await nav('tyrian','T01C-r4');await wait('Classic initially empty',r=>r.phase==='needs-data');await importGame();const classicLive=await play(false);const classicBackup=await backup();
 assert.equal(JSON.parse(classicBackup).edition,'classic');const classicRevision=classicLive.checkpoint.revision,classicDigest=classicLive.checkpoint.digest;
 await nav('tyrian-enhanced',enhancedBuild);await wait('Enhanced separately empty',r=>r.phase==='needs-data');await importGame();assert.equal((await get()).checkpoint.revision,0);
 if(fullLocale){const r=await get();assert.ok(r.localization?.catalogue?.entries>0,'exact original text catalogue missing '+JSON.stringify(r.localization));assert.equal(r.localization.packEntries,0);assert.deepEqual(r.localization.catalogue.counts,{hdt:346,cube:1953,story:269,item:143,level:55,credits:57});assert.equal(r.localization.catalogue.entries,2823);assert.equal(r.localization.catalogue.unclassified,0);assert.equal(r.localization.catalogue.inventory.secretCodes,9);assert.equal(r.localization.catalogue.inventory.scriptRows,567);assert.equal(r.localization.catalogue.inventory.credits,131);console.log('L10N actual original local text catalogue counts PASS',JSON.stringify(r.localization.catalogue));}
 if(fullLocale){
   // Generate the ordered test pack from the actual locally imported archive.
   // No actual translated narrative is included in the repository or artifacts.
   // Preserve unrelated original labels to keep existing native navigation tests.
   const before=await get();
   assert.equal(before.localization.catalogue.orderSHA256,'3fc11a32095c20cd67aab55955d77be791e42da5db390df625930fbfa7a8a9d8');
   const submit=async invalid=>ev(`(async()=>{
     const {restoreOriginal}=await import('./import.mjs');
     const m=await import('./localization.mjs');
     const d=await restoreOriginal(),c=m.buildCatalogue(d.files);
     const order=await m.catalogueOrderSHA256(c);
     const translations=c.entries.map(e=>{
       const s=e.sourceText;
       if(e.kind==='cube'||e.kind==='story'||e.refs.some(r=>r.startsWith('tyrian.hdt:shipInfo:'))){
         const t='я'+'~я~'.repeat((s.match(/~/g)||[]).length/2)+'%'.repeat((s.match(/%/g)||[]).length);
         if(t.length<=e.maxBytes)return t;
       }
       return s.replace(/[^ -~]/g,'*');
     });
     const pack={schema:2,locale:'ru',archiveSha256:d.digest,catalogueOrderSHA256:${invalid?'"0".repeat(64)':'order'},translations};
     const input=document.querySelector('#localeInput'),dt=new DataTransfer();
     dt.items.add(new File([JSON.stringify(pack)],'synthetic-order.json',{type:'application/json'}));
     input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));
     return true;
   })()`);
   await submit(false);
   const installed=await wait('actual ordered file import',r=>r.localization.packSchema===2&&r.localization.corpusComplete&&r.localization.matched===2823);
   await until(()=>ev('!document.querySelector("#start").disabled'));
   assert.deepEqual(installed.checkpoint,before.checkpoint);
   await submit(true);
   const refused=await wait('wrong ordered file refused',r=>r.localization.rejects>installed.localization.rejects);
   assert.equal(refused.localization.matched,2823);
   assert.equal(refused.localization.corpusComplete,true);
   assert.deepEqual(refused.checkpoint,before.checkpoint);
   await until(()=>ev('!document.querySelector("#start").disabled'));
   console.log('L10N ordered 2823-record local file import, wrong order rejection and old pack/checkpoint retention PASS');
 }
 assert.equal(await reject(classicBackup),true);
 await play(true);
 if(nativeExtended)await wait('actual initial native message glyphs',r=>r.enhanced.nativeText.draws.message>0);
 const h=await wait('real Enhanced cockpit',r=>r.live&&r.enhanced.hud?.active&&r.enhanced.equipment.ship&&r.enhanced.equipment.weapons[0]);
 assert.equal(h.enhanced.preferences.auto,false);assert.equal(h.enhanced.assistShots,0);assert.ok(h.enhanced.hud.shieldMax>0);assert.ok(h.enhanced.equipment.ship.armor>0);
 const w=h.enhanced.equipment.weapons[0];assert.ok(w.id>0&&w.level>0&&w.energy>=0&&w.intervalTicks>=1);assert.equal(await ev('document.querySelector("#teHud").hidden'),false);
 console.log('TE01 Russian native menus, live native HUD and equipped stats PASS',JSON.stringify({ship:h.enhanced.equipment.ship.id,weapon:w.id,level:w.level,energy:w.energy,interval:w.intervalTicks,shieldMax:h.enhanced.hud.shieldMax}));
 await tap('#optionsGame');await menu('pause');await until(()=>ev('!document.querySelector("#settingsPanel").hidden'));
 assert.equal(await ev('document.querySelector("#teAutofire").checked'),false);
 await tap('#teAutofire');await wait('autofire preference',r=>r.enhanced.preferences.auto===true);
 await tap('#closeOptions');await tap('[data-key="40"]');
 const shot=await wait('actual normal autofire',r=>r.live&&r.enhanced.assistShots>0&&r.shots>h.shots&&(r.nativeKeys&16)===0,5000);
 await tap('#optionsGame');await menu('pause');await until(()=>ev('!document.querySelector("#settingsPanel").hidden'));
 if(nativeExtended)await wait('actual native pause glyphs',r=>r.enhanced.nativeText.draws.pause>0);
 const stopped=await get();await sleep(500);assert.equal((await get()).enhanced.assistShots,stopped.enhanced.assistShots);
 assert.ok(stopped.enhanced.session.activeMs>0&&stopped.enhanced.stored);
 const records=await ev("(async()=>{const m=await import('./enhanced.mjs');return m.listFlights(localStorage)})()");assert.equal(records.filter(x=>x.id===stopped.launch).length,1);assert.ok(records.find(x=>x.id===stopped.launch).assistedVolleys>0);
 const enhancedBackup=await backup();assert.equal(JSON.parse(enhancedBackup).edition,'enhanced');
 console.log('TE01 native autofire, pause and idempotent local records PASS',JSON.stringify({shots:shot.enhanced.assistShots,activeMs:stopped.enhanced.session.activeMs}));
 if(nativeRU){
   assert.ok(stopped.enhanced.nativeText.draws.title>0&&stopped.enhanced.nativeText.draws.gameplay>0&&stopped.enhanced.nativeText.draws.episode>0&&stopped.enhanced.nativeText.draws.difficulty>0);
   await ev('(()=>{const e=document.querySelector("#teLanguage");e.value="original";e.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
   await wait('original preference stored',r=>r.enhanced.preferences.language==='original');
 }
 await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 await send('Page.reload');const cold=await wait('Enhanced cold offline',r=>r.build===enhancedBuild&&r.phase==='ready'&&r.archive?.restored&&r.offline==='ready'&&r.launch!==stopped.launch);
 assert.equal(cold.checkpoint.digest,stopped.checkpoint.digest);assert.equal(cold.enhanced.preferences.auto,true);
 if(fullLocale){assert.equal(cold.localization.packSchema,2);assert.equal(cold.localization.matched,2823);assert.equal(cold.localization.corpusComplete,true)}
 if(nativeRU){assert.equal(cold.enhanced.preferences.language,'original');await tap('#start');await menu('title');const english=await wait('original language after cold restart',r=>r.menu==='title'&&r.enhanced.nativeText.language==='original');assert.deepEqual(english.enhanced.nativeText.fonts,{});if(visualRepair)assert.deepEqual(english.enhanced.nativeText.raster,{});assert.deepEqual(english.enhanced.nativeText.draws,{});console.log('TE01 native Cyrillic glyph rendering, original touch menus and offline English fallback PASS')}
 if(nativeExtended){
   await ev('(()=>{const e=document.querySelector("#teLanguage");e.value="ru";e.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
   const from=await wait('Russian preference restored',r=>r.enhanced.preferences.language==='ru');
   await send('Page.reload');await wait('campaign offline relaunch',r=>r.build===enhancedBuild&&r.phase==='ready'&&r.archive?.restored&&r.offline==='ready'&&r.launch!==from.launch);
   await tap('#start');await menu('title');await panel('title');
   await gameTap(160,110);await menu('gameplay');
   await gameTap(160,60);await menu('episode');
   await gameTap(40,56);await menu('difficulty');
   await gameTap(160,83);
   // Original episode start may present intermission text before its shop.
   let hangar=false;
   for(let i=0;i<60;i++){
     const r=await get();if(r?.phase==='error'||r?.saveError)throw Error(JSON.stringify(r));
     if(r?.menu==='shop'&&r.enhanced.nativeText.panel==='hangar'){hangar=true;break}
     if(r?.menu==='intermission')await tap('[data-key="40"]');
     await sleep(350);
   }
   assert.ok(hangar,'native campaign hangar not reached '+JSON.stringify(await get()));
   const openShop=async(x,y,target)=>{
     for(let i=0;i<3;i++){await gameTap(x,y);await sleep(350);if((await get()).enhanced.nativeText.panel===target)break}
     await panel(target);
   };
   if(visualRepair){
     await openShop(210,58,'ship-info');
     if(fullLocale){
       const s=(await get()).enhanced.shipDescription;
       assert.ok(s.paragraphs===2&&s.localized===2&&s.lines>0&&s.drawn>0&&s.stats,'translated descriptions and stats missing');
       for(let i=0;i<s.pages;i++)await tap('[data-key="40"]');
       console.log('L10N restored original ship description plus factual stats PASS',JSON.stringify(s));
     }else await tap('[data-key="40"]');
     await panel('hangar');
   }
   if(fullLocale){
     const r=await get();assert.ok(r.localization.hits.cube>0,'native original cube loader did not apply local translations');
     await openShop(210,42,'cubes');
     await openShop(210,42,'cube-reader');
     await tap('[data-key="41"]');await panel('cubes');
     await tap('[data-key="41"]');await panel('hangar');
     console.log('L10N actual translated native cube reader and ship prose PASS');
   }
   await openShop(210,74,'upgrades');
   await openShop(210,58,'equipment');
   await tap('[data-key="41"]');await panel('upgrades');
   await tap('[data-key="41"]');await panel('hangar');
   await openShop(210,90,'shop-options');
   await tap('[data-key="41"]');await panel('hangar');
   await openShop(210,106,'navigation');
   await tap('[data-key="41"]');await panel('hangar');
   if(visualRepair){
     await tap('[data-key="41"]');await panel('quit-dialog');
     await gameTap(195,134);await panel('hangar');
     console.log('TE01 R1 native pixel palette, ship information, and quit dialog cancellation PASS');
   }
   console.log('TE01 E1.3 actual native campaign hangar, equipment preview/cancel, shop settings and navigation PASS');
 }
 const preRollback=await get();
 assert.ok(preRollback.checkpoint.revision>0&&preRollback.checkpoint.digest);
 await nav('tyrian','T01C-r4');const old=await wait('Classic separate cold offline',r=>r.phase==='ready'&&r.archive?.restored&&r.offline==='ready');
 assert.equal(old.checkpoint.revision,classicRevision);assert.equal(old.checkpoint.digest,classicDigest);assert.equal(await reject(enhancedBackup),true);
 const scopes=await ev("(async()=>{const r=await navigator.serviceWorker.getRegistrations();return r.map(x=>new URL(x.scope).pathname).sort()})()");
 assert.ok(scopes.includes('/tyrian/')&&scopes.includes('/tyrian-enhanced/'));
 const caches=await ev('caches.keys()');assert.ok(caches.some(x=>x.startsWith('classic-tyrian21-engine-'))&&caches.some(x=>x.startsWith('classic-tyrian21-enhanced-engine-')));
 if(previous){
   assert.equal(nativeRU,true);
   const v=root=>JSON.parse(readFileSync(join(root,'package.json'),'utf8')).version;
   assert.notEqual(v(previous),v(enhanced));
   await nav('tyrian-enhanced',enhancedBuild);
   const baseline=await wait('Enhanced rollback baseline',r=>r.phase==='ready'&&r.archive?.restored&&r.offline==='ready');
   assert.deepEqual(baseline.checkpoint,preRollback.checkpoint);
   assert.deepEqual(baseline.enhanced.preferences,preRollback.enhanced.preferences);
   assert.equal(baseline.enhanced.preferences.auto,true);
   assert.equal(baseline.enhanced.preferences.language,nativeExtended?'ru':'original');
   const online=()=>send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
   const offline=()=>send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
   async function changeVersion(nextRoot,nextBuild){
     const from=await get();await online();enhancedRoot=nextRoot;
     await ev("(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();return true})()");
     await until(()=>ev("(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting)()"),20000);
     assert.equal((await get()).build,from.build);
     let next;
     for(let i=0;i<4;i++){
       await send('Page.navigate',{url:'about:blank'});await sleep(650);
       await send('Page.navigate',{url:url('tyrian-enhanced')});
       next=await wait('version reopen',r=>r.phase==='ready'&&r.archive?.restored&&r.offline==='ready');
       if(next.build===nextBuild&&next.cacheVersion===v(nextRoot))break;
     }
     assert.equal(next.build,nextBuild);assert.equal(next.cacheVersion,v(nextRoot));assert.notEqual(next.launch,from.launch);
     assert.equal(next.checkpoint.revision,baseline.checkpoint.revision);assert.equal(next.checkpoint.digest,baseline.checkpoint.digest);
     assert.deepEqual(next.enhanced.preferences,baseline.enhanced.preferences);
     await offline();await send('Page.reload');
     const c=await wait('version cold offline',r=>r.phase==='ready'&&r.archive?.restored&&r.offline==='ready'&&r.launch!==next.launch);
     assert.equal(c.build,nextBuild);assert.equal(c.cacheVersion,v(nextRoot));assert.equal(c.checkpoint.revision,baseline.checkpoint.revision);assert.equal(c.checkpoint.digest,baseline.checkpoint.digest);
     assert.deepEqual(c.enhanced.preferences,baseline.enhanced.preferences);
     assert.equal(await ev('navigator.onLine'),false);
     return {build:c.build,cache:c.cacheVersion,revision:c.checkpoint.revision};
   }
   const priorBuild=fullLocale?'TE01-e1.3-r1-u1':updateRepair?'TE01-e1.3-r1':visualRepair?'TE01-e1.3':nativeExtended?'TE01-e1.1':'TE01-e1';
   const rollback=await changeVersion(previous,priorBuild),updated=await changeVersion(enhanced,enhancedBuild);
   console.log('TE01 actual Enhanced '+enhancedBuild+'→'+priorBuild+'→'+enhancedBuild+' rollback/update, cold offline and native checkpoint retention PASS',JSON.stringify({rollback,updated}));
 }
 if(updateRepair){
   // Test-only next shell version. The engine and data namespaces are exact.
   await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
   await nav('tyrian-enhanced',enhancedBuild);
   const from=await wait('update UI baseline',r=>r.phase==='ready'&&r.archive?.restored&&r.offline==='ready');
   await wait('initial updater settled',r=>['current','failed','idle'].includes(r.update?.state));
   const sha=b=>createHash('sha256').update(b).digest('hex');
   const manifest=JSON.parse(readFileSync(join(enhanced,'package.json'),'utf8'));
   const page=readFileSync(join(enhanced,'play.html'),'utf8').replace('</head>','<meta name="te-test-update" content="next"></head>');
   assert.notEqual(page,readFileSync(join(enhanced,'play.html'),'utf8'));
   const files=manifest.files.filter(x=>x.name!=='game-sw.js').map(x=>x.name==='play.html'?{name:x.name,size:Buffer.byteLength(page),sha256:sha(page)}:x);
   const version=sha(JSON.stringify(files)+'test-next').slice(0,24);
   const originalSW=readFileSync(join(enhanced,'game-sw.js'),'utf8');
   const swText=originalSW.replace(/const VERSION='[^']+', FILES=.*?;\n/,"const VERSION='"+version+"', FILES="+JSON.stringify(files)+";\n");
   assert.notEqual(swText,originalSW);
   fixture=new Map([['/game-sw.js',swText],['/play.html','corrupt response']]);
   await tap('#updateAction');
   const rejected=await wait('corrupt update rejected',r=>r.update?.state==='failed',30000);
   assert.equal(rejected.cacheVersion,from.cacheVersion);assert.equal(rejected.launch,from.launch);
   assert.equal(await ev('document.querySelector(\'meta[name="te-test-update"]\')===null'),true);
   fixture.set('/play.html',page);
   await tap('#updateAction');
   await wait('verified update offered through button',r=>r.update?.state==='ready'&&r.update.version===version,30000);
   assert.equal((await get()).launch,from.launch);
   const other=await send('Target.createTarget',{url:url('tyrian-enhanced')});
   await sleep(1200);await send('Page.bringToFront');
   await tap('#updateAction');
   await until(()=>ev('document.querySelector("#updateStatus").textContent.includes("другие окна")'),20000);
   assert.equal((await get()).launch,from.launch);
   await send('Target.closeTarget',{targetId:other.targetId});await sleep(700);
   await tap('#updateAction');
   const updated=await wait('explicit user update reload',r=>r.build===enhancedBuild&&r.phase==='ready'&&r.offline==='ready'&&r.cacheVersion===version&&r.launch!==from.launch,30000);
   assert.equal(await ev('document.querySelector(\'meta[name="te-test-update"]\')?.content'),'next');
   assert.deepEqual(updated.checkpoint,from.checkpoint);assert.deepEqual(updated.enhanced.preferences,from.enhanced.preferences);
   assert.equal(updated.archive.sha256,from.archive.sha256);
   await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
   await send('Page.reload');
   const retained=await wait('updated package cold offline',r=>r.phase==='ready'&&r.offline==='ready'&&r.cacheVersion===version&&r.launch!==updated.launch);
   assert.deepEqual(retained.checkpoint,from.checkpoint);
   assert.deepEqual(retained.enhanced.preferences,from.enhanced.preferences);
   assert.equal(retained.archive.sha256,from.archive.sha256);
   console.log('TE01 U1 actual button update, corrupt package refusal, second-window guard, restart and cold offline save retention PASS');
 }
 assert.equal(exceptions.length,0,exceptions.join('\n'));
 console.log('TE01 same-origin edition isolation, foreign backup refusal and both cold offline checkpoints PASS',JSON.stringify({classicRevision,enhancedRevision:cold.checkpoint.revision,scopes}));
}finally{ws?.close();chrome?.kill();server.close();await sleep(300);try{rmSync(profile,{recursive:true,force:true})}catch{}}

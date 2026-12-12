// SPDX-License-Identifier: GPL-2.0-or-later
// Original archive stays in the runner. Use the actual browser file input;
// never publish, serve, screenshot or attach the original bytes.
import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join,extname} from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const candidateRoot=resolve(process.argv[2]),archive=resolve(process.argv[3]),previousRoot=resolve(process.argv[4]);
let root=candidateRoot;
const allowed=new Set(['/play.html','/play.mjs','/import.mjs','/engine.js','/engine.wasm','/save.mjs','/input.mjs','/offline.mjs','/game-sw.js','/game.webmanifest','/game-icon.svg','/package.json','/COPYING','/NOTICES.md','/LGPL-2.1.txt','/THIRD-PARTY-NOTICES.txt','/sources.html','/mobile-ui.mjs','/mobile.css']);
const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.json':'application/json','.md':'text/plain','.txt':'text/plain','.css':'text/css'};
const server=createServer((req,res)=>{try{const p=new URL(req.url,'http://127.0.0.1').pathname;if(!allowed.has(p)){res.writeHead(404);res.end();return}const data=readFileSync(join(root,p.slice(1)));res.writeHead(200,{'Content-Type':mime[extname(p)]||'text/plain','Cache-Control':'no-store'});res.end(data)}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
const profile=mkdtempSync(join(tmpdir(),'classic-t01b-'));let chrome,ws;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=20000){const t=Date.now()+ms;while(Date.now()<t){const x=await fn();if(x)return x;await sleep(100)}throw Error('timeout')}
try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/play.html?smoke=1';
  chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-features=BackForwardCache','--mute-audio','--remote-debugging-port=0','--user-data-dir='+profile,'--window-size=850,500','about:blank'],{stdio:'ignore'});
  const port=await until(()=>{try{return readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]}catch{return null}});
  const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();ws=new WebSocket(pages.find(x=>x.type==='page').webSocketDebuggerUrl);
  await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true})});
  let id=0;const waiting=new Map(),exceptions=[];
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&waiting.has(m.id)){const f=waiting.get(m.id);waiting.delete(m.id);m.error?f.no(Error(m.error.message)):f.ok(m.result)}if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails.text)});
  const send=(method,params={})=>new Promise((ok,no)=>{const n=++id;waiting.set(n,{ok,no});ws.send(JSON.stringify({id:n,method,params}))});
  const evalJS=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error('eval failed');return r.result.value};
  const get=()=>evalJS('globalThis.t01Game||null');
  const waitPhase=async(phase,attempt=0)=>{try{return await until(async()=>{const r=await get();if(!r||r.importAttempt<attempt)return null;if(r.phase===phase)return r;if(r.phase==='error')throw Error('Unexpected game error: '+JSON.stringify(r));return null},25000)}catch(e){throw Error('Waiting for '+phase+' (attempt '+attempt+'): '+e.message+'; report='+JSON.stringify(await get()))}};
  const choose=async(path,selector='#archive')=>{const {root}=await send('DOM.getDocument');const {nodeId}=await send('DOM.querySelector',{nodeId:root.nodeId,selector});await send('DOM.setFileInputFiles',{nodeId,files:[path]})};
  const click=async selector=>{
    const point=await evalJS('(()=>{const r=document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
    await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});await sleep(80);
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
  };
  const touchPoint=async(selector,id=1,dx=0,dy=0)=>{
    const p=await evalJS('(()=>{const r=document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect();return {x:r.x+r.width/2+('+dx+')*r.width/2,y:r.y+r.height/2+('+dy+')*r.height/2}})()');
    return {...p,id,radiusX:2,radiusY:2};
  };
  const tap=async selector=>{
    await evalJS("(()=>{const e=document.querySelector("+JSON.stringify(selector)+");if(e.closest('#settingsPanel,#setup'))e.scrollIntoView({block:'center',inline:'nearest'});return true})()");
    const p=await touchPoint(selector);
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});
    await sleep(65);await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  const waitReport=async(label,check,ms=20000)=>{
    try{return await until(async()=>{const r=await get();if(r?.phase==='error'||r?.saveError)throw Error(JSON.stringify(r));return r&&check(r)?r:null},ms)}
    catch(e){throw Error(label+': '+e.message+'; report='+JSON.stringify(await get()))}
  };
  const menu=async(name,selected)=>waitReport('menu '+name,r=>r.menu===name&&(selected===undefined||r.selected===selected));
  const select=async name=>{await tap('[data-key="40"]');return menu(name)};
  await send('Runtime.enable');await send('Page.enable');await send('DOM.enable');await send('Network.enable');await send('Page.navigate',{url});
  await waitPhase('needs-data');
  const invalid=join(profile,'invalid.zip');writeFileSync(invalid,Buffer.alloc(64));await choose(invalid);const bad=await waitPhase('error',1);assert.match(bad.errors.at(-1),/SHA-256/);assert.equal(bad.archive,null);
  await choose(archive);let ready=await waitPhase('ready',2);assert.equal(ready.archive.restored,false);assert.ok(ready.archive.count>=20);assert.equal(ready.errors.length,1,'only deliberately rejected archive');
  await until(async()=>{const r=await get();return r?.offline==='ready'&&r.cacheVersion?r:null},25000);
  const onlineLaunch=ready.launch;
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await send('Page.reload');ready=await until(async()=>{const r=await get();if(r?.phase==='error')throw Error('Restore: '+JSON.stringify(r));return r?.phase==='ready'&&r.archive?.restored?r:null},25000);assert.equal(ready.errors.length,0);assert.notEqual(ready.launch,onlineLaunch);await until(async()=> (await get())?.offline==='ready',10000);assert.equal(await evalJS('navigator.onLine'),false);
  console.log('T01C original archive and data-free PWA cold offline reload PASS',ready.cacheVersion);
  console.log('T01B original local ZIP import and IndexedDB reload PASS',JSON.stringify(ready.archive));
  await click('#start');await until(async()=>{const r=await get();if(r?.phase==='error')throw Error(JSON.stringify(r));return r?.phase==='title'&&r.titleVisits>=1?r:null},45000);
  // Actual menu selection via five Down touches and OK, no C shortcut.
  for(let i=0;i<5;i++){
    const prev=(await get()).titleVisits;await click('[data-key="81"]');
    try{await until(async()=>{const r=await get();if(r?.phase==='error')throw Error(JSON.stringify(r));return r.titleVisits>prev?r:null},5000)}catch(e){throw Error('Menu Down '+(i+1)+': '+e.message+'; report='+JSON.stringify(await get()))}
  }
  await click('[data-key="40"]');
  const result=await until(async()=>{const r=await get();if(r?.phase==='error'||r?.errors.length)throw Error(JSON.stringify(r));return r?.loadedDemo&&r.levelTicks>=30&&r.gameFrames>=20&&r.distinctGameFrames>=3?r:null},35000);
  assert.equal(result.errors.length,0);assert.equal(exceptions.length,0,exceptions.join('\n'));
  console.log('T01B real title, demo loading, engine level loop and changing rendered frames PASS',JSON.stringify(result));
  // The same real demo has now run after a fresh offline document load.
  assert.equal(result.live,false);assert.equal(await evalJS('navigator.onLine'),false);assert.equal(result.offline,'ready');
  console.log('T01C offline original game loop PASS');
  // Exercise the real persistent-store module in the same browser, separate
  // from native-game saves. These synthetic bytes are NEVER fed to C.
  const saved=await evalJS("(async()=>{const m=await import('./save.mjs');const s=await m.readCheckpoints();const b=Uint8Array.from({length:m.SAVE_BYTES},(_,i)=>(i+7)&255);const c=await m.commitCheckpoint({'tyrian.sav':b},s.revision);const r=await m.readCheckpoints();const x=await m.decodeBackup(await m.encodeBackup(r.files['tyrian.sav']));let stale=false;try{await m.commitCheckpoint({'tyrian.sav':b},s.revision)}catch{stale=true}return {revision:c.revision,bytes:x.length,first:x[0],stale}})()");
  assert.equal(saved.bytes,2502);assert.equal(saved.first,7);assert.equal(saved.stale,true);assert.ok(saved.revision>0);
  console.log('T01C checkpoint transaction, backup codec and stale writer refusal PASS (synthetic only)',JSON.stringify(saved));
  await evalJS("(async()=>{const {SAVE_DB}=await import('./save.mjs');await new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(SAVE_DB);r.onsuccess=ok;r.onerror=()=>no(r.error);r.onblocked=()=>no(Error('synthetic test database blocked'))});return true})()");
  // A fresh offline document starts real one-player arcade through original
  // menus. No cheat flags, forced save, or write to the simulation state.
  await send('Page.reload');await waitReport('live fresh offline',r=>r.phase==='ready'&&r.archive?.restored&&r.offline==='ready'&&r.checkpoint.revision===0,25000);
  await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await tap('#start');await menu('title');
  // Direct touch coordinates enter original menus, not a synthetic shortcut.
  const gameTap=async(x,y)=>{
    const p=await touchPoint('#screenTouch',1,x/160-1,y/100-1);
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await sleep(65);
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  const measure=async(width,height)=>{
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
    const l=await waitReport('viewport layout',r=>r.layout&&r.layout.orientation===(width>=height?'landscape':'portrait')&&Math.abs(r.layout.frame.width/r.layout.frame.height-1.6)<.01,4000);
    const geometry=await evalJS("(()=>{const a=document.querySelector('#frame').getBoundingClientRect(),p=document.querySelector('#pad').getBoundingClientRect(),b=document.querySelector('#acts').getBoundingClientRect();const hit=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;return {w:a.width,h:a.height,overlap:hit(a,p)||hit(a,b),rootScroll:document.documentElement.scrollHeight>innerHeight}})()");
    assert.equal(geometry.overlap,false);assert.equal(geometry.rootScroll,false);assert.ok(geometry.w>160&&geometry.h>100);return geometry;
  };
  const portrait=await measure(393,852),landscape=await measure(852,393);
  console.log('R4 actual portrait and landscape non-overlap PASS',JSON.stringify({portrait,landscape}));
  await gameTap(160,110);await menu('gameplay');
  await gameTap(160,83);await menu('episode',0);
  await gameTap(80,56);await menu('difficulty',1);
  await gameTap(160,83);
  // Original intermissions can wait for input; acknowledge them normally.
  let live=null;
  for(let i=0;i<60;i++){
    const r=await get();if(r?.phase==='error'||r?.saveError)throw Error(JSON.stringify(r));
    if(r?.live&&r.levelTicks>=4){live=r;break}
    if(r?.menu==='intermission'||r?.menu==='shop')await tap('[data-key="40"]');
    await sleep(350);
  }
  assert.ok(live,'normal live level not reached: '+JSON.stringify(await get()));
  const checkpoint=await waitReport('native autosave committed',r=>r.live&&r.checkpoint.revision>0&&r.nativeSaved?.slot===11&&r.nativeSaved.episode===1&&r.nativeSaved.level>0,10000);
  const oldX=checkpoint.player.x,oldY=checkpoint.player.y,oldShots=checkpoint.shots;
  // Start at the neutral center, then drag while the second finger fires.
  // This is the ordinary mobile gesture, not a simultaneous artificial tap
  // near two control edges. Capture geometry and engine state on failure.
  const center=await touchPoint('#joy',1),joy=await touchPoint('#joy',1,0.65,-0.65),fire=await touchPoint('[data-key="44"]',2);
  assert.equal(await evalJS('!!document.pointerLockElement'),false,'mobile shell must not lock pointer coordinates');
  console.log('T01C R2 touch targets',JSON.stringify({center,joy,fire}));
  await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[center]});
  let moved;
  try{
    await waitReport('neutral joystick capture',r=>r.joy&&!r.joy.locked&&Math.abs(r.joy.dx)<0.28&&Math.abs(r.joy.dy)<0.28,1500);
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[center,fire]});
    await waitReport('second finger fire',r=>r.held.includes(44),1500);
    await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[joy,fire]});
    moved=await waitReport('actual diagonal and primary fire',r=>r.live&&r.player.x>oldX+3&&r.player.y<oldY-3&&r.shots>oldShots&&(r.nativeKeys&25)===25&&r.held.includes(79)&&r.held.includes(82)&&r.held.includes(44),3500);
    console.log('T01C R2 actual diagonal geometry',JSON.stringify(moved.joy));
  }finally{await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
  const released=await waitReport('native release',r=>r.live&&r.nativeKeys===0&&r.held.length===0&&r.levelTicks>moved.levelTicks,3000);
  console.log('T01C R2 live diagonal movement, actual weapon allocation and release PASS',JSON.stringify({before:{x:oldX,y:oldY,shots:oldShots},after:{player:moved.player,shots:moved.shots,nativeKeys:moved.nativeKeys},released:released.nativeKeys}));
  // Capture an actual user-triggered download through CDP. The file is
  // transient, no save content in CI logs or artifacts.
  const downloads=join(profile,'backups');await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
  // Open actual native pause, then settings; change to relative drag.
  await tap('#optionsGame');await menu('pause');
  await until(()=>evalJS("!document.querySelector('#settingsPanel').hidden"),5000);
  await evalJS("(()=>{const el=document.querySelector('#controlPref');el.value='drag';el.dispatchEvent(new Event('input',{bubbles:true}));return true})()");
  await tap('#closeOptions');await tap('[data-key="40"]');
  const dragStart=await waitReport('resumed with drag mode',r=>r.live&&r.prefs.control==='drag',5000);
  const d0=await touchPoint('#screenTouch',1,0,0),d1=await touchPoint('#screenTouch',1,-0.26,0.18),f2=await touchPoint('[data-key="44"]',2);
  await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[d0]});
  await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[d0,f2]});
  let dragged;
  try{
    await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[d1,f2]});
    dragged=await waitReport('native relative drag and fire',r=>r.live&&r.player.x<dragStart.player.x-3&&r.player.y>dragStart.player.y+3&&r.shots>dragStart.shots&&r.dragConsumed>0,3500);
  }finally{await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
  await waitReport('drag release',r=>r.live&&r.held.length===0&&r.nativeKeys===0,3000);
  console.log('R4 actual native relative drag/fire PASS',JSON.stringify({before:dragStart.player,after:dragged.player,consumed:dragged.dragConsumed}));
  await tap('#optionsGame');await menu('pause');await until(()=>evalJS("!document.querySelector('#settingsPanel').hidden"),5000);
  await tap('#exportSave');
  const backupPath=join(downloads,'tyrian21-classic-save.json');
  const backup=await until(()=>{try{const b=readFileSync(backupPath,'utf8');return b&&JSON.parse(b)?b:null}catch{return null}},10000);
  const nativeMeta=checkpoint.nativeSaved;
  const backupCheck=await evalJS("(async()=>{const m=await import('./save.mjs');const s=await m.readCheckpoints();const raw="+JSON.stringify(backup)+";const b=await m.decodeBackup(raw);return {same:b.every((v,i)=>v===s.files['tyrian.sav'][i]),length:b.length,revision:s.revision}})()");
  assert.equal(backupCheck.same,true);assert.equal(backupCheck.length,2502);
  // Reload first, prove native state retained, then reject a well-formed
  // backup with bad native checksum. Restore the exact generated backup.
  await send('Page.reload');const retained=await waitReport('native checkpoint retained',r=>r.phase==='ready'&&r.archive?.restored&&r.checkpoint.revision===backupCheck.revision&&r.offline==='ready',25000);
  const corrupt=await evalJS("(async()=>{const m=await import('./save.mjs');const b=await m.decodeBackup("+JSON.stringify(backup)+");b[0]^=1;return m.encodeBackup(b)})()");
  const corruptPath=join(profile,'corrupt-native.json');writeFileSync(corruptPath,corrupt);
  await evalJS("document.querySelector('#saveDetails').open=true;true");
  await choose(corruptPath,'#backupInput');
  const denied=await waitReport('native checksum rejection',r=>r.backupAttempt===1&&!!r.backupError);
  assert.match(denied.backupError,/Native Tyrian save checksum invalid/);assert.equal(denied.checkpoint.revision,retained.checkpoint.revision);assert.equal(denied.checkpoint.digest,retained.checkpoint.digest);
  await choose(backupPath,'#backupInput');
  const restored=await waitReport('real backup import',r=>r.backupAttempt===2&&r.importedSave===true);
  assert.equal(restored.checkpoint.digest,retained.checkpoint.digest);
  assert.equal(restored.prefs.control,'drag','mobile preference retained');
  await tap('#start');await menu('title');await gameTap(160,123);await menu('load',0);
  // Original load menu row 11 is the native LAST LEVEL slot.
  await gameTap(100,164);
  const loaded=await waitReport('native slot 11 loaded',r=>r.nativeLoaded?.slot===11,10000);
  assert.deepEqual(loaded.nativeLoaded,nativeMeta);
  assert.equal(exceptions.length,0,exceptions.join('\n'));
  console.log('T01C R2 original native checkpoint, download/import, corrupt refusal and native slot reload PASS',JSON.stringify({saved:nativeMeta,loaded:loaded.nativeLoaded,bytes:backupCheck.length,revision:restored.checkpoint.revision}));
  // Actual service-worker replacement in the same profile/scope, using the
  // exact prior qualified R3 bytes. No unregister, skipWaiting or DB reset.
  const baseline=await evalJS("(async()=>{const s=await (await import('./save.mjs')).readCheckpoints();return {revision:s.revision,digest:s.digest}})()");
  const oldVersion=JSON.parse(readFileSync(join(previousRoot,'package.json'),'utf8')).version;
  const newVersion=JSON.parse(readFileSync(join(candidateRoot,'package.json'),'utf8')).version;
  assert.notEqual(oldVersion,newVersion);
  const online=()=>send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  const offline=()=>send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  async function changeVersion(nextRoot,nextBuild,nextVersion){
    const from=await get();await online();root=nextRoot;
    await evalJS("(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();return true})()");
    await until(()=>evalJS("(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting)()"),20000);
    assert.equal((await get()).build,from.build,'active document must not switch in place');
    // Leaving the only controlled document permits the waiting worker to activate.
    let next;
    for(let i=0;i<4;i++){
      await send('Page.navigate',{url:'about:blank'});await sleep(650);
      await send('Page.navigate',{url});
      next=await waitReport('version reopen',r=>r.phase==='ready'&&r.archive?.restored&&r.offline==='ready',25000);
      if(next.build===nextBuild&&next.cacheVersion===nextVersion)break;
    }
    assert.equal(next.build,nextBuild);assert.equal(next.cacheVersion,nextVersion);assert.notEqual(next.launch,from.launch);
    assert.equal(next.checkpoint.revision,baseline.revision);assert.equal(next.checkpoint.digest,baseline.digest);
    await offline();await send('Page.reload');
    const cold=await waitReport('version cold offline',r=>r.phase==='ready'&&r.archive?.restored&&r.offline==='ready'&&r.launch!==next.launch,25000);
    assert.equal(cold.build,nextBuild);assert.equal(cold.cacheVersion,nextVersion);assert.equal(cold.checkpoint.digest,baseline.digest);assert.equal(cold.checkpoint.revision,baseline.revision);
    assert.equal(await evalJS('navigator.onLine'),false);
    return {build:cold.build,cache:cold.cacheVersion,revision:cold.checkpoint.revision};
  }
  const rollback=await changeVersion(previousRoot,'T01C-r3',oldVersion);
  const updated=await changeVersion(candidateRoot,'T01C-r4',newVersion);
  assert.equal((await get()).prefs.control,'drag','preferences survive rollback/update');
  console.log('R4 actual service-worker rollback R4→R3 and update R3→R4, cold offline and native checkpoint retention PASS',JSON.stringify({rollback,updated}));
  assert.equal(exceptions.length,0,exceptions.join('\n'));

}finally{ws?.close();chrome?.kill();server.close();await sleep(300);try{rmSync(profile,{recursive:true,force:true})}catch{}}

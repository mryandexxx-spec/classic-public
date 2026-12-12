// SPDX-License-Identifier: GPL-2.0-or-later
// Original archive stays in the runner. Use the actual browser file input;
// never publish, serve, screenshot or attach the original bytes.
import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join,extname} from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]),archive=resolve(process.argv[3]);
const allowed=new Set(['/play.html','/play.mjs','/import.mjs','/engine.js','/engine.wasm','/save.mjs','/input.mjs','/offline.mjs','/game-sw.js','/game.webmanifest','/game-icon.svg','/package.json']);
const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.json':'application/json'};
const server=createServer((req,res)=>{try{const p=new URL(req.url,'http://127.0.0.1').pathname;if(!allowed.has(p)){res.writeHead(404);res.end();return}const data=readFileSync(join(root,p.slice(1)));res.writeHead(200,{'Content-Type':mime[extname(p)],'Cache-Control':'no-store'});res.end(data)}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
const profile=mkdtempSync(join(tmpdir(),'classic-t01b-'));let chrome,ws;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=20000){const t=Date.now()+ms;while(Date.now()<t){const x=await fn();if(x)return x;await sleep(100)}throw Error('timeout')}
try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/play.html?smoke=1';
  chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--mute-audio','--remote-debugging-port=0','--user-data-dir='+profile,'--window-size=850,500','about:blank'],{stdio:'ignore'});
  const port=await until(()=>{try{return readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]}catch{return null}});
  const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();ws=new WebSocket(pages.find(x=>x.type==='page').webSocketDebuggerUrl);
  await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true})});
  let id=0;const waiting=new Map(),exceptions=[];
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&waiting.has(m.id)){const f=waiting.get(m.id);waiting.delete(m.id);m.error?f.no(Error(m.error.message)):f.ok(m.result)}if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails.text)});
  const send=(method,params={})=>new Promise((ok,no)=>{const n=++id;waiting.set(n,{ok,no});ws.send(JSON.stringify({id:n,method,params}))});
  const evalJS=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error('eval failed');return r.result.value};
  const get=()=>evalJS('globalThis.t01Game||null');
  const waitPhase=async(phase,attempt=0)=>{try{return await until(async()=>{const r=await get();if(!r||r.importAttempt<attempt)return null;if(r.phase===phase)return r;if(r.phase==='error')throw Error('Unexpected game error: '+JSON.stringify(r));return null},25000)}catch(e){throw Error('Waiting for '+phase+' (attempt '+attempt+'): '+e.message+'; report='+JSON.stringify(await get()))}};
  const choose=async path=>{const {root}=await send('DOM.getDocument');const {nodeId}=await send('DOM.querySelector',{nodeId:root.nodeId,selector:'#archive'});await send('DOM.setFileInputFiles',{nodeId,files:[path]})};
  const click=async selector=>{
    const point=await evalJS('(()=>{const r=document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
    await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});await sleep(80);
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
  };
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
}finally{ws?.close();chrome?.kill();server.close();await sleep(300);try{rmSync(profile,{recursive:true,force:true})}catch{}}

import {BUILD,CACHE,wasmBasic,wasmAsync,boundedMemory,workerCall,status,storageRoundTrip,networkProbe} from './core.mjs';
const $=id=>document.getElementById(id);
const results={}, events=[];let gl,ext,audio,running=false,lossTimer,lastRun=null;
const launch={id:globalThis.crypto?.randomUUID?.()||String(Date.now())+'-'+Math.random(),startedAt:new Date().toISOString()};
const mode=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches?'standalone':'browser';
function snapshot(){return {build:BUILD,mode:mode(),online:navigator.onLine,secure:isSecureContext,isolated:crossOriginIsolated,ua:navigator.userAgent,launch,lastRun,results,events:events.slice(-20)}}
function render(){const root=$('rows');root.replaceChildren();for(const [key,val] of Object.entries(results)){const row=document.createElement('div'), name=document.createElement('strong'), state=document.createElement('strong'), detail=document.createElement('small');name.textContent=key;state.textContent=val.status;state.className=val.status;detail.textContent=val.detail;row.append(name,state,detail);root.append(row)}$('report').value=JSON.stringify(snapshot(),null,2)}
function set(key,state,detail){results[key]={status:state,detail:String(detail)};render()}
function record(key,value){results[key]=value;render()}
function event(name){events.push({name,at:new Date().toISOString()});render()}
async function probe(key,fn){try{record(key,await fn())}catch(e){set(key,'FAIL',e.message||String(e))}}
const info=detail=>({status:'INFO',detail});
const unavailable=detail=>({status:'UNAVAILABLE',detail});
function draw(){if(!gl||gl.isContextLost())throw Error('WebGL context unavailable');gl.clearColor(0,1,0,1);gl.clear(gl.COLOR_BUFFER_BIT);const p=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);return status(p[1]===255&&p[0]===0&&p[2]===0&&p[3]===255,'RGBA '+Array.from(p).join(','))}
async function checkSW(){if(!('serviceWorker'in navigator))return unavailable('Service Worker unavailable');const r=await navigator.serviceWorker.register('./sw.js');const deadline=Date.now()+10000;while(!navigator.serviceWorker.controller&&Date.now()<deadline)await new Promise(r=>setTimeout(r,150));const c=navigator.serviceWorker.controller;if(!c)return {status:'PENDING',detail:'Not controlled; reopen and rerun'};const version=await new Promise((resolve,reject)=>{const ch=new MessageChannel(), t=setTimeout(()=>{ch.port1.close();reject(Error('SW timeout'))},3000);ch.port1.onmessage=e=>{clearTimeout(t);ch.port1.close();resolve(e.data)};c.postMessage({kind:'version'},[ch.port2])});const cache=await caches.open(CACHE), match=await cache.match(new URL('./index.html',location.href));return status(version===BUILD&&!!match,'worker='+version+'; cached shell='+!!match+'; waiting='+!!r.waiting+'; online='+navigator.onLine)}
async function run(){if(running)return;running=true;$('run').disabled=true;$('notice').textContent='Проверка…';delete document.body.dataset.done;lastRun={startedAt:new Date().toISOString(),onlineHintAtStart:navigator.onLine};
try{
set('Environment','INFO','mode='+mode()+'; online='+navigator.onLine+'; secure='+isSecureContext+'; isolated='+crossOriginIsolated);
await probe('WASM',async()=>status(await wasmBasic()===42,'executed 42'));
await probe('JSPI',async()=>{const r=await wasmAsync();return r===null?unavailable('Suspending/promising absent'):status(r===42,'async import resumed')});
await probe('Memory (16 MiB)',async()=>status(boundedMemory()===16*1024*1024,'allocated, grew, touched and verified 16 MiB; not device limit'));
await probe('WebGL2',async()=>{gl=gl||$('gl').getContext('webgl2');if(!gl)return unavailable('WebGL2 unavailable');ext=gl.getExtension('WEBGL_lose_context');return draw()});
await probe('Worker',async()=>{const w=new Worker('./worker.mjs',{type:'module'});try{const r=await workerCall(w,{kind:'basic'});return status(r.value===42,r.error||'WASM in dedicated module worker')}finally{w.terminate()}});
await probe('Shared memory / Atomics',async()=>{if(!crossOriginIsolated||typeof SharedArrayBuffer!=='function')return unavailable('host not isolated or SAB unavailable; not a device verdict');const mem=new WebAssembly.Memory({initial:1,maximum:1,shared:true});const v=new Int32Array(mem.buffer);v[0]=41;const w=new Worker('./worker.mjs',{type:'module'});try{const r=await workerCall(w,{kind:'shared',buffer:mem.buffer});return status(r.before===41&&Atomics.load(v,0)===42,r.error||'shared WASM memory + cross-worker Atomics; not full pthread engine')}finally{w.terminate()}});
await probe('IndexedDB',async()=>{const r=await storageRoundTrip();return status(true,r.existed?'read previous sentinel':'seed committed; reopen to verify retention')});
await probe('localStorage',async()=>{const key='classic-device-lab-v1', old=localStorage.getItem(key);if(old!==null&&old!=='sentinel')throw Error('unexpected sentinel');localStorage.setItem(key,'sentinel');return status(localStorage.getItem(key)==='sentinel',old===null?'seed written':'previous sentinel retained')});
await probe('Storage estimate',async()=>{if(!navigator.storage?.estimate)return unavailable('estimate unavailable');const e=await navigator.storage.estimate();return info('origin usage='+e.usage+'; quota='+e.quota+' bytes; estimate only; persisted='+(navigator.storage.persisted?await navigator.storage.persisted():'unknown'))});
await probe('Service Worker',checkSW);
await probe('Network reachability',()=>networkProbe(location.href));
set('Offline navigation','INFO',results['Network reachability']?.state==='reached'?'Server reached during run; offline launch not established':'Server not reached during run; confirm radios off, fresh launch and retained data. Browser online flag is only a hint.');
}finally{lastRun.finishedAt=new Date().toISOString();lastRun.onlineHintAtEnd=navigator.onLine;running=false;$('run').disabled=false;$('notice').textContent='Проверка завершена. Отдельно проверь звук, восстановление и сохранение после повторного запуска.';document.body.dataset.done='true';render()}}
$('run').onclick=run;
$('persist').onclick=()=>probe('Persistent storage',async()=>navigator.storage?.persist?info('persist returned '+await navigator.storage.persist()+'; not a guarantee against deletion'):unavailable('persist unavailable'));
$('audio').onclick=()=>probe('Audio',async()=>{const A=window.AudioContext||window.webkitAudioContext;if(!A)return unavailable('AudioContext unavailable');audio=audio||new A();await audio.resume();const o=audio.createOscillator(),g=audio.createGain();g.gain.value=.035;o.frequency.value=440;o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+.18);return status(audio.state==='running','tone scheduled; audibility requires owner')});
$('gl').addEventListener('webglcontextlost',e=>{e.preventDefault();event('webglcontextlost');if(ext)setTimeout(()=>{try{ext.restoreContext()}catch(e){set('WebGL recovery','FAIL',String(e))}},250)});
$('gl').addEventListener('webglcontextrestored',()=>{clearTimeout(lossTimer);event('webglcontextrestored');probe('WebGL recovery',async()=>draw())});
$('loss').onclick=()=>{if(!ext){set('WebGL recovery','UNAVAILABLE','Run WebGL first; extension may be absent');return}if(gl.isContextLost())return;set('WebGL recovery','PENDING','Waiting for context restore');lossTimer=setTimeout(()=>set('WebGL recovery','FAIL','restore timeout'),5000);ext.loseContext()};
document.addEventListener('visibilitychange',()=>event('visibility:'+document.visibilityState+'; audio:'+(audio?.state||'not started')));
window.addEventListener('pageshow',()=>event('pageshow'));window.addEventListener('pagehide',()=>event('pagehide'));window.addEventListener('online',()=>event('online'));window.addEventListener('offline',()=>event('offline'));
$('copy').onclick=async()=>{render();try{await navigator.clipboard.writeText($('report').value);$('notice').textContent='Отчёт скопирован'}catch{$('report').focus();$('report').select();$('notice').textContent='Выделен отчёт; скопируй вручную'}};
$('build').textContent=BUILD+' · '+mode();render();

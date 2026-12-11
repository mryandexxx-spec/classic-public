export const BUILD = 'L4.1-r3';
export const CACHE = 'classic-device-lab-' + BUILD;
export const ASSETS = ['./index.html','./style.css','./app.mjs','./core.mjs','./worker.mjs','./manifest.webmanifest','./icon.svg'];
// Original hand-encoded modules: () -> 42 and import env.f () -> i32.
export const BASIC = Uint8Array.of(0,97,115,109,1,0,0,0,1,5,1,96,0,1,127,3,2,1,0,7,7,1,3,114,117,110,0,0,10,6,1,4,0,65,42,11);
export const ASYNC = Uint8Array.of(0,97,115,109,1,0,0,0,1,5,1,96,0,1,127,2,9,1,3,101,110,118,1,102,0,0,3,2,1,0,7,7,1,3,114,117,110,0,1,10,6,1,4,0,16,0,11);
export async function wasmBasic(){const {instance}=await WebAssembly.instantiate(BASIC);if(instance.exports.run()!==42)throw Error('wrong WASM result');return 42}
export async function wasmAsync(){if(typeof WebAssembly.Suspending!=='function'||typeof WebAssembly.promising!=='function')return null;const {instance}=await WebAssembly.instantiate(ASYNC,{env:{f:new WebAssembly.Suspending(async()=>{await Promise.resolve();return 42})}});const n=await WebAssembly.promising(instance.exports.run)();if(n!==42)throw Error('wrong JSPI result');return n}
export function boundedMemory(){const memory=new WebAssembly.Memory({initial:1,maximum:256});memory.grow(255);const bytes=new Uint8Array(memory.buffer);for(let i=0;i<bytes.length;i+=4096)bytes[i]=173;for(let i=0;i<bytes.length;i+=4096)if(bytes[i]!==173)throw Error('memory mismatch');return bytes.length}
export function workerCall(worker,data,ms=5000){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>done(Error('worker timeout')),ms);function done(error,value){clearTimeout(timer);worker.removeEventListener('message',onMessage);worker.removeEventListener('error',onError);error?reject(error):resolve(value)}function onMessage(e){done(null,e.data)}function onError(e){done(Error(e.message||'worker error'))}worker.addEventListener('message',onMessage);worker.addEventListener('error',onError);try{worker.postMessage(data)}catch(e){done(e)}})}
export function status(ok,detail){return {status:ok?'PASS':'FAIL',detail:String(detail)}}
export function storageRoundTrip(idb=globalThis.indexedDB){return new Promise((resolve,reject)=>{if(!idb)return reject(Error('IndexedDB unavailable'));let db, finished=false;const timer=setTimeout(()=>finish(Error('IDB timeout')),5000);function finish(error,value){if(finished)return;finished=true;clearTimeout(timer);db?.close();error?reject(error):resolve(value)}const request=idb.open('classic-device-lab',1);request.onupgradeneeded=()=>request.result.createObjectStore('probe');request.onerror=()=>finish(request.error);request.onblocked=()=>finish(Error('IDB blocked'));request.onsuccess=()=>{db=request.result;if(finished){db.close();return}const tx=db.transaction('probe','readwrite'), store=tx.objectStore('probe');let existed=false,valid=false;const read=store.get('sentinel');read.onsuccess=()=>{existed=read.result!==undefined;if(existed&&read.result!=='classic-lab-v1'){tx.abort();return}if(!existed)store.put('classic-lab-v1','sentinel');const verify=store.get('sentinel');verify.onsuccess=()=>{valid=verify.result==='classic-lab-v1'}};tx.oncomplete=()=>finish(valid?null:Error('IDB verification failed'),{existed});tx.onabort=tx.onerror=()=>finish(tx.error||Error('IDB transaction aborted'))}})}

/** A same-origin network request intentionally outside the SW's cached routes.
 * A rejection is evidence of server unreachability, not proof of airplane mode.
 */
export async function networkProbe(base,fetcher=globalThis.fetch,timeoutMs=5000,nonce=globalThis.crypto?.randomUUID?.()||String(Date.now())+'-'+Math.random()){
  const url=new URL('./sw.js',base);
  url.searchParams.set('network_probe',nonce);
  const controller=new AbortController();
  const checkedAt=new Date().toISOString();
  try{
    const response=await withDeadline(()=>fetcher(url.href,{cache:'no-store',redirect:'error',signal:controller.signal}),timeoutMs,'Network');
    // Any actual HTTP response is evidence that the endpoint was reachable.
    const httpStatus=response.status;
    if(response.body)void response.body.cancel().catch(()=>{});
    return {status:'INFO',state:'reached',httpStatus,checkedAt,detail:'Server responded HTTP '+httpStatus+' (uncached request)'};
  }catch(error){
    const state=error?.name==='TimeoutError'?'timeout':'unreachable';
    return {status:'INFO',state,checkedAt,detail:state==='timeout'?'Server request timed out; confirm radios are off':'Server request failed; confirm radios are off ('+(error?.name||'error')+')'};
  }finally{controller.abort()}
}

/** A deadline also settles when a platform promise ignores abort. */
export async function withDeadline(operation,timeoutMs,label='probe'){
  let timer;
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{const e=Error(label+' timeout');e.name='TimeoutError';reject(e)},timeoutMs)});
  try{return await Promise.race([Promise.resolve().then(operation),deadline])}finally{clearTimeout(timer)}
}
/** Inspect an already controlled document locally; never await a network update.
 * An uncontrolled first installation may need network and has a finite deadline.
 */
export async function inspectServiceWorker({sw,networkState,readVersion,hasShell,installMs=10000,localMs=5000}){
  if(!sw)return {status:'UNAVAILABLE',detail:'Service Worker unavailable'};
  let controller=sw.controller;
  if(!controller){
    if(networkState!=='reached')return {status:'FAIL',detail:'No active controller; server not reached'};
    try{await withDeadline(()=>sw.register('./sw.js'),installMs,'SW registration')}
    catch(e){if(!sw.controller)throw e}
    const until=Date.now()+installMs;
    while(!sw.controller&&Date.now()<until)await new Promise(r=>setTimeout(r,Math.min(100,Math.max(1,until-Date.now()))));
    controller=sw.controller;
    if(!controller)return {status:'PENDING',detail:'Not controlled; reopen and rerun'};
  }
  const result=await withDeadline(async()=>{
    const version=await readVersion(controller);
    const cached=await hasShell();
    return status(version===BUILD&&cached,'worker='+version+'; cached shell='+cached+'; local controller verified');
  },localMs,'SW local verification');
  // A future update is optional for the current launch and only requested online.
  if(networkState==='reached')void withDeadline(async()=>{
    const reg=await sw.getRegistration();
    if(reg)await reg.update();
  },5000,'SW update').catch(()=>{});
  return result;
}

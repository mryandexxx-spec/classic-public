import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {BUILD,CACHE,ASSETS,BASIC,ASYNC,wasmBasic,wasmAsync,boundedMemory,status,networkProbe,withDeadline,inspectServiceWorker} from '../docs/lab/core.mjs';
const file=p=>readFileSync(new URL('../docs/lab/'+p,import.meta.url),'utf8');
test('synthetic wasm executes and async module imports correctly',async()=>{assert.equal(await wasmBasic(),42);const {instance}=await WebAssembly.instantiate(ASYNC,{env:{f:()=>42}});assert.equal(instance.exports.run(),42);const asyncResult=await wasmAsync();assert.ok(asyncResult===null||asyncResult===42);assert.equal(WebAssembly.validate(BASIC),true)});
test('bounded 16 MiB memory grows and touches each page',()=>assert.equal(boundedMemory(),16777216));
test('cache/version and manifest scope are consistent and complete',()=>{assert.equal(CACHE,'classic-device-lab-'+BUILD);const sw=file('sw.js');assert.ok(sw.includes("BUILD='"+BUILD+"'"));const list=sw.match(/const paths=\[(.*?)\]/)[1].split(',').map(x=>x.trim().slice(1,-1));assert.deepEqual(list,ASSETS);for(const path of ASSETS)assert.ok(existsSync(new URL('../docs/lab/'+path,import.meta.url)),path);const m=JSON.parse(file('manifest.webmanifest'));assert.equal(m.scope,'./');assert.equal(m.start_url,'./index.html');assert.equal(m.display,'standalone');assert.ok(!sw.includes('skipWaiting'))});
test('failed checks cannot become PASS',()=>{assert.equal(status(false,'bad').status,'FAIL');assert.equal(status(true,'good').status,'PASS')});

test('network probe uses a nonce, no-store, and a route outside the SW cache',async()=>{
  let called=false;
  const r=await networkProbe('https://example.test/classic/lab/',async(url,opts)=>{
    called=true;const u=new URL(url);assert.equal(u.pathname,'/classic/lab/sw.js');assert.equal(u.searchParams.get('network_probe'),'nonce');assert.equal(opts.cache,'no-store');assert.equal(opts.redirect,'error');assert.ok(opts.signal instanceof AbortSignal);
    return {status:200};
  },100,'nonce');
  assert.equal(called,true);assert.equal(r.state,'reached');assert.equal(r.httpStatus,200);
  assert.ok(!ASSETS.includes('./sw.js'));assert.ok(file('sw.js').includes("u.searchParams.has('network_probe')"));
});
test('network probe distinguishes HTTP errors from failed transport and timeout',async()=>{
  const base='https://example.test/lab/index.html';
  const http=await networkProbe(base,async()=>({status:503}),100,'http');
  assert.equal(http.state,'reached');assert.equal(http.httpStatus,503);
  const fail=await networkProbe(base,async()=>{throw new TypeError('network failed')},100,'fail');
  assert.equal(fail.state,'unreachable');assert.equal(fail.status,'INFO');
  const timeout=await networkProbe(base,async(url,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true})),10,'timeout');
  assert.equal(timeout.state,'timeout');
});

test('network probe completes even when fetch ignores abort',async()=>{
  const result=await networkProbe('https://example.test/lab/',()=>new Promise(()=>{}),10,'stuck');
  assert.equal(result.state,'timeout');
});
test('controlled offline worker uses local version/cache and does not register or update',async()=>{
  const controller={};let registers=0,updates=0;
  const result=await inspectServiceWorker({
    sw:{controller,register(){registers++;return new Promise(()=>{})},getRegistration(){updates++;return new Promise(()=>{})}},
    networkState:'timeout',readVersion:async(c)=>{assert.equal(c,controller);return BUILD},hasShell:async()=>true,installMs:10,localMs:30
  });
  assert.equal(result.status,'PASS');assert.equal(registers,0);assert.equal(updates,0);
});
test('controlled online check remains local even if update stalls',async()=>{
  let release,updateCalled=false;
  const pending=new Promise(resolve=>{release=resolve});
  try{
    const result=await withDeadline(()=>inspectServiceWorker({sw:{controller:{},getRegistration:async()=>({update:()=>{updateCalled=true;return pending}})},networkState:'reached',readVersion:async()=>BUILD,hasShell:async()=>true,localMs:30}),500,'local result must not await update');
    assert.equal(result.status,'PASS');assert.equal(updateCalled,true);
  }finally{release()}
});
test('uncontrolled or stale worker cannot report PASS; hung registration and local reads are bounded',async()=>{
  const cfg={networkState:'unreachable',readVersion:async()=>BUILD,hasShell:async()=>true,installMs:10,localMs:10};
  assert.equal((await inspectServiceWorker({...cfg,sw:{controller:null}})).status,'FAIL');
  assert.equal((await inspectServiceWorker({...cfg,sw:{controller:{}},readVersion:async()=> 'old'})).status,'FAIL');
  assert.equal((await inspectServiceWorker({...cfg,sw:{controller:{}},hasShell:async()=>false})).status,'FAIL');
  await assert.rejects(inspectServiceWorker({...cfg,sw:{controller:null,register:()=>new Promise(()=>{})},networkState:'reached'}),/SW registration timeout/);
  await assert.rejects(inspectServiceWorker({...cfg,sw:{controller:{}},hasShell:()=>new Promise(()=>{})}),/SW local verification timeout/);
  await assert.rejects(withDeadline(()=>new Promise(()=>{}),10,'probe'),/probe timeout/);
});

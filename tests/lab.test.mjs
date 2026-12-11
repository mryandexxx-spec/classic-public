import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {BUILD,CACHE,ASSETS,BASIC,ASYNC,wasmBasic,wasmAsync,boundedMemory,status} from '../docs/lab/core.mjs';
const file=p=>readFileSync(new URL('../docs/lab/'+p,import.meta.url),'utf8');
test('synthetic wasm executes and async module imports correctly',async()=>{assert.equal(await wasmBasic(),42);const {instance}=await WebAssembly.instantiate(ASYNC,{env:{f:()=>42}});assert.equal(instance.exports.run(),42);const asyncResult=await wasmAsync();assert.ok(asyncResult===null||asyncResult===42);assert.equal(WebAssembly.validate(BASIC),true)});
test('bounded 16 MiB memory grows and touches each page',()=>assert.equal(boundedMemory(),16777216));
test('cache/version and manifest scope are consistent and complete',()=>{assert.equal(CACHE,'classic-device-lab-'+BUILD);const sw=file('sw.js');assert.ok(sw.includes("BUILD='"+BUILD+"'"));const list=sw.match(/const paths=\[(.*?)\]/)[1].split(',').map(x=>x.trim().slice(1,-1));assert.deepEqual(list,ASSETS);for(const path of ASSETS)assert.ok(existsSync(new URL('../docs/lab/'+path,import.meta.url)),path);const m=JSON.parse(file('manifest.webmanifest'));assert.equal(m.scope,'./');assert.equal(m.start_url,'./index.html');assert.equal(m.display,'standalone');assert.ok(!sw.includes('skipWaiting'))});
test('failed checks cannot become PASS',()=>{assert.equal(status(false,'bad').status,'FAIL');assert.equal(status(true,'good').status,'PASS')});

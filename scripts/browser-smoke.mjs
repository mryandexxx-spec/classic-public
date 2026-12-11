// Real Chromium execution, no npm packages or browser downloads; not device/Safari evidence.
import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,extname} from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const root=resolve('docs'), profile=mkdtempSync(join(tmpdir(),'classic-chrome-'));
const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
const server=createServer((req,res)=>{try{let path=new URL(req.url,'http://localhost').pathname;if(path.endsWith('/'))path+='index.html';const file=resolve(root,'.'+path);if(!file.startsWith(root+'/'))throw Error('bad path');const data=readFileSync(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(data)}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/lab/';
assert.equal((await fetch(new URL('./absent.png',url))).status,404,'missing files must return 404 without crashing');
const chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});let ws;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=30000){const end=Date.now()+ms;while(Date.now()<end){try{const v=await fn();if(v)return v}catch{}await sleep(150)}throw Error('timeout')}
try{const port=await until(()=>readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();ws=new WebSocket(pages.find(x=>x.type==='page').webSocketDebuggerUrl);await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true})});let id=0;const waiting=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&waiting.has(m.id)){const f=waiting.get(m.id);waiting.delete(m.id);m.error?f.no(Error(m.error.message)):f.ok(m.result)}});
function send(method,params={}){return new Promise((ok,no)=>{const n=++id;waiting.set(n,{ok,no});ws.send(JSON.stringify({id:n,method,params}))})}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error('browser evaluation failed: '+JSON.stringify(r.exceptionDetails));return r.result.value}
async function run(){await until(()=>evaluate("!!document.querySelector('#run') && document.querySelector('#build').textContent.includes('L4.1')"));await evaluate("document.querySelector('#run').click()");await until(()=>evaluate("document.body.dataset.done==='true'"),45000);return JSON.parse(await evaluate("document.querySelector('#report').value"))}
await send('Page.enable');await send('Network.enable');await send('Page.navigate',{url});let report=await run();for(const key of ['WASM','Memory (16 MiB)','Worker','IndexedDB','localStorage','Service Worker','WebGL2'])assert.equal(report.results[key]?.status,'PASS',key+': '+JSON.stringify(report.results[key]));assert.equal(report.results['Shared memory / Atomics'].status,'UNAVAILABLE');console.log('online results',JSON.stringify(report.results));
// Offline network emulation AND reload; no server response can satisfy navigation.
await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});await send('Page.reload');await until(()=>evaluate("document.readyState==='complete' && document.body.dataset.done!=='true' && !navigator.onLine"));report=await run();assert.equal(report.online,false);for(const key of ['WASM','Worker','IndexedDB','localStorage','Service Worker'])assert.equal(report.results[key]?.status,'PASS',key);assert.match(report.results.IndexedDB.detail,/previous sentinel/);assert.match(report.results.localStorage.detail,/previous sentinel/);console.log('offline reload + retained storage PASS',report.build);
}finally{ws?.close();chrome.kill();server.close();await sleep(300);try{rmSync(profile,{recursive:true,force:true})}catch{}}

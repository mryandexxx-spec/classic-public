// SPDX-License-Identifier: GPL-2.0-or-later
import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join,extname} from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]||'build/t01/site');
const allowed=new Set(['/','/index.html','/probe.mjs','/engine.js','/engine.wasm']);
const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm'};
const server=createServer((req,res)=>{
  try{
    const path=new URL(req.url,'http://127.0.0.1').pathname;
    if(!allowed.has(path)){res.writeHead(404);res.end();return}
    const file=join(root,path==='/'?'index.html':path.slice(1));
    const data=readFileSync(file);
    res.writeHead(200,{'Content-Type':mime[extname(file)],'Cache-Control':'no-store'});res.end(data);
  }catch{if(!res.headersSent)res.writeHead(404);res.end()}
});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=mkdtempSync(join(tmpdir(),'classic-t01-'));
let ws,chrome;
async function until(fn,ms=20000){
  const deadline=Date.now()+ms;let last;
  while(Date.now()<deadline){try{const r=await fn();if(r)return r}catch(e){last=e}await delay(100)}
  throw Error('timeout '+(last||''));
}
try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:'+server.address().port+'/';
  chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--mute-audio','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
  const port=await until(()=>readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);
  const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  ws=new WebSocket(pages.find(x=>x.type==='page').webSocketDebuggerUrl);
  await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true})});
  let id=0;const waiting=new Map(),exceptions=[];
  ws.addEventListener('message',e=>{
    const m=JSON.parse(e.data);
    if(m.id&&waiting.has(m.id)){const f=waiting.get(m.id);waiting.delete(m.id);m.error?f.no(Error(m.error.message)):f.ok(m.result)}
    if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails.text);
  });
  const send=(method,params={})=>new Promise((ok,no)=>{const n=++id;waiting.set(n,{ok,no});ws.send(JSON.stringify({id:n,method,params}))});
  const evaluate=async(expression)=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error('evaluation exception');return r.result.value};
  await send('Runtime.enable');await send('Page.enable');await send('Page.navigate',{url});
  const report=await until(async()=>{const r=await evaluate('globalThis.t01Report||null');return r&&r.status!=='RUNNING'?r:null},45000);
  console.log('T01A browser report',JSON.stringify(report));
  assert.equal(report.status,'PASS',report.error);
  assert.deepEqual(report.framebuffer,{pixels:64000,checksum:1675,canvas:true});
  assert.equal(report.rng,3499211612);
  assert.equal(report.input,'PASS');
  assert.equal(report.syntheticEpisodes,9);
  assert.equal(report.missingData,'PASS');
  assert.equal(report.mainHelp,'PASS');
  if(process.env.EXPECT_RELINK==='1'){assert.equal(report.relinkMarker,2402);console.log('T01C actual modified OPL marker executed PASS')}else assert.equal(report.relinkMarker,undefined,'test-only OPL marker leaked into original binary');
  assert.equal(exceptions.length,0,exceptions.join('\n'));
  console.log('T01A real engine/browser integration PASS (synthetic only)');
}finally{
  ws?.close();chrome?.kill();server.close();await delay(300);
  try{rmSync(profile,{recursive:true,force:true})}catch{}
}

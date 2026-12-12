// SPDX-License-Identifier: GPL-2.0-or-later
import {importOriginal,persistOriginal,restoreOriginal} from './import.mjs';
const $=id=>document.getElementById(id);
const status=$('status'), start=$('start'), input=$('archive'), canvas=$('canvas');
const report=globalThis.t01Game={phase:'loading',titleVisits:0,levelTicks:0,frames:0,gameFrames:0,distinctGameFrames:0,errors:[],archive:null,importAttempt:0,stage:'initializing'};
const lines=[],seen=new Set();
let engine,valid=null,busy=false,started=false;
function fail(e){const msg=String(e?.message||e);report.errors.push(msg);report.phase='error';status.textContent=msg;$('error').textContent=msg;$('error').hidden=false}
function note(s){status.textContent=s}
function bounded(p,ms,label){let t;return Promise.race([p,new Promise((_,no)=>{t=setTimeout(()=>no(Error(label+' timeout')),ms)})]).finally(()=>clearTimeout(t))}
globalThis.OTGfx={
  init(c,w,h){
    this.ctx=c.getContext('2d',{alpha:false});
    if(!this.ctx)return false;
    this.tmp=document.createElement('canvas');this.tmp.width=w;this.tmp.height=h;
    this.tmpctx=this.tmp.getContext('2d',{alpha:false});this.img=new ImageData(w,h);
    return !!this.tmpctx;
  },
  present(heap,ptr,x,y,w,h){
    const rgba=heap.subarray(ptr,ptr+this.img.data.length);
    this.img.data.set(rgba);this.tmpctx.putImageData(this.img,0,0);
    this.ctx.imageSmoothingEnabled=false;this.ctx.fillStyle='#000';this.ctx.fillRect(0,0,canvas.width,canvas.height);this.ctx.drawImage(this.tmp,x,y,w,h);
    report.frames++;
    if(report.levelTicks){
      report.gameFrames++;let hash=2166136261;
      for(let i=0;i<rgba.length;i+=257)hash=Math.imul(hash^rgba[i],16777619)>>>0;
      if(seen.size<128)seen.add(hash);report.distinctGameFrames=seen.size;
    }
  }
};
async function prepare(data,restored){
  valid=data;
  report.archive={sha256:data.digest,count:data.files.size,bytes:[...data.files.values()].reduce((n,x)=>n+x.length,0),restored};
  if(!engine){
    note('Загрузка WASM…');
    engine=await bounded(globalThis.createT01Engine({noInitialRun:true,canvas,
      print:s=>{lines.push(String(s));report.loadedDemo=lines.some(l=>l.includes("loaded demo '"))},
      printErr:s=>{lines.push(String(s));if(/error: failed|Aborted\(/i.test(String(s)))report.errors.push(String(s))},
      locateFile:p=>new URL(p,location.href).href,
      t01TitleReady:()=>{report.titleVisits++;report.phase='title'},
      t01LevelTick:()=>{report.levelTicks++;report.phase='level'}
    }),20000,'engine init');
  }
  const fs=engine.FS;
  if(!fs.analyzePath('/data').exists)fs.mkdir('/data');
  for(const n of fs.readdir('/data'))if(n!=='.'&&n!=='..')fs.unlink('/data/'+n);
  for(const [name,bytes] of data.files)fs.writeFile('/data/'+name,bytes);
  report.phase='ready';start.disabled=false;note('Оригинал проверен. Можно играть.');
}
async function load(file){
  if(busy||started)return;busy=true;start.disabled=true;report.phase='importing';report.importAttempt++;report.stage='validating-zip';$('error').hidden=true;
  try{note('Проверка архива…');const data=await importOriginal(file);report.stage='persisting-archive';await persistOriginal(data);report.stage='preparing-engine';await prepare(data,false);report.stage='ready'}
  catch(e){fail(e);if(valid&&engine){report.phase='ready';start.disabled=false}}
  finally{busy=false}
}
input.addEventListener('change',()=>{if(input.files[0])void load(input.files[0])});
start.addEventListener('click',()=>{
  if(started||!valid||!engine||busy)return;started=true;report.phase='starting';$('setup').hidden=true;$('controls').hidden=false;
  const args=['--no-xmas','--no-joystick'];
  // CI only: disable audio to make rendering/gameplay smoke independent of
  // headless audio devices. Normal launch retains original audio.
  if(new URLSearchParams(location.search).get('smoke')==='1')args.push('--no-sound');
  try{Promise.resolve(engine.callMain(args)).catch(e=>{if(e!=='unwind')fail(e)})}catch(e){if(e!=='unwind')fail(e)}
});
const held=new Map();
function press(k,down){if(!engine||!started)return;try{engine._vpad_set_key(k,down?1:0)}catch(e){fail(e)}}
function release(id){const k=held.get(id);if(k!==undefined){held.delete(id);if(![...held.values()].includes(k))press(k,false)}}
for(const button of document.querySelectorAll('[data-key]')){
  button.addEventListener('pointerdown',e=>{e.preventDefault();const k=Number(button.dataset.key);if(!held.has(e.pointerId)){if(![...held.values()].includes(k))press(k,true);held.set(e.pointerId,k)}try{button.setPointerCapture(e.pointerId)}catch{}});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,e=>release(e.pointerId));
}
const releaseAll=()=>{for(const id of [...held.keys()])release(id)};
window.addEventListener('blur',releaseAll);window.addEventListener('pagehide',releaseAll);document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseAll()});
try{busy=true;const data=await restoreOriginal();if(data)await prepare(data,true);else{report.phase='needs-data';note('Выбери официальный архив Tyrian 2.1.')}}
catch(e){fail(e)}finally{busy=false}

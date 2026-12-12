// SPDX-License-Identifier: GPL-2.0-or-later
import {importOriginal,persistOriginal,restoreOriginal,sha256} from './import.mjs';
import {readCheckpoints,commitCheckpoint,readNative,writeNative,encodeBackup,decodeBackup} from './save.mjs';
import {inputMixer,directions} from './input.mjs';
import {setupOffline} from './offline.mjs';
const $=id=>document.getElementById(id);
const status=$('status'), start=$('start'), input=$('archive'), canvas=$('canvas');
const report=globalThis.t01Game={phase:'loading',titleVisits:0,levelTicks:0,frames:0,gameFrames:0,distinctGameFrames:0,errors:[],archive:null,importAttempt:0,stage:'initializing',build:'T01C-r3',offline:'checking',checkpoint:{revision:0},launch:crypto.randomUUID(),live:false,player:null,held:[],nativeKeys:0,shots:0,menu:null,menuVisits:0,backupAttempt:0};
const lines=[],seen=new Set();
let engine,valid=null,busy=false,started=false,prepared=false;
let revision=0,previous=null,savedFiles={},saveQueue=Promise.resolve(),saveBlocked=false;
const saveNote=s=>{ $('saveStatus').textContent=s;$('liveSave').textContent=s };
function backupButtons(){const enabled=!!savedFiles['tyrian.sav'];$('exportSave').disabled=!enabled;$('exportBefore').disabled=!enabled;$('backupInput').disabled=!prepared||started||saveBlocked;$('restorePrevious').disabled=!prepared||started||!previous?.['tyrian.sav']||saveBlocked}
function nativeValidate(bytes){if(bytes&&!engine.ccall('t01_save_valid','number',['array','number'],[bytes,bytes.length]))throw Error('Native Tyrian save checksum invalid');}
async function applySnapshot(files){if(!started)nativeValidate(files['tyrian.sav']);const next=await commitCheckpoint(files,revision);if(next.changed)previous=savedFiles;revision=next.revision;savedFiles=files;report.checkpoint={revision,digest:next.digest};backupButtons();}
function blockSave(e){saveBlocked=true;report.saveError=String(e?.message||e);backupButtons();saveNote('Сохранение заблокировано: '+report.saveError)}
function persistNative(){if(saveBlocked)return;let files;try{files=readNative(engine.FS)}catch(e){blockSave(e);return}saveNote('Сохранение…');saveQueue=saveQueue.then(async()=>{if(saveBlocked)return;await applySnapshot(files);saveNote('Сохранено')}).catch(blockSave)}
async function exportSave(){try{await saveQueue;if(!savedFiles['tyrian.sav'])throw Error('Нет подтверждённого сохранения');const raw=await encodeBackup(savedFiles['tyrian.sav']);const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='tyrian21-classic-save.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);report.exported=true;}catch(e){saveNote(e.message)}}
$('exportSave').onclick=exportSave;$('exportBefore').onclick=exportSave;
$('backupInput').onchange=async e=>{if(started||busy||saveBlocked||!prepared)return;const file=e.target.files[0];if(!file)return;report.backupAttempt++;report.importedSave=false;delete report.backupError;busy=true;start.disabled=true;try{if(file.size>10000)throw Error('Слишком большой файл');const bytes=await decodeBackup(await file.text());nativeValidate(bytes);await applySnapshot({...savedFiles,'tyrian.sav':bytes});writeNative(engine.FS,savedFiles);saveNote('Копия восстановлена');report.importedSave=true}catch(e){report.backupError=e.message;saveNote('Импорт отклонён: '+e.message)}finally{busy=false;start.disabled=false;e.target.value=''}};
$('restorePrevious').onclick=async()=>{if(started||busy||!previous?.['tyrian.sav']||saveBlocked||!prepared)return;busy=true;start.disabled=true;try{await applySnapshot(previous);writeNative(engine.FS,savedFiles);saveNote('Предыдущая копия восстановлена');report.rolledBackSave=true}catch(e){saveNote(e.message)}finally{busy=false;start.disabled=false}};
$('copyReport').onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(report,null,2));saveNote('Отчёт скопирован')}catch{saveNote('Не удалось скопировать отчёт')}};
void setupOffline(report,s=>$('offline').textContent=s).catch(e=>{report.offline='not-ready';$('offline').textContent=e.message});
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
  prepared=false;start.disabled=true;backupButtons();
  report.archive={sha256:data.digest,count:data.files.size,bytes:[...data.files.values()].reduce((n,x)=>n+x.length,0),restored};
  if(!engine){
    note('Загрузка WASM…');
    engine=await bounded(globalThis.createT01Engine({noInitialRun:true,canvas,
      print:s=>{lines.push(String(s));report.loadedDemo=lines.some(l=>l.includes("loaded demo '"))},
      printErr:s=>{lines.push(String(s));if(/error: failed|Aborted\(/i.test(String(s)))report.errors.push(String(s))},
      locateFile:p=>new URL(p,location.href).href,
      t01TouchControls:true,t01ManagedStorage:true,t01Persist:persistNative,t01SaveFailure:blockSave,
      showFatalOverlay:msg=>fail(Error(msg)),showQuitOverlay:()=>{report.phase='quit';releaseAll();$('setup').hidden=false;$('controls').hidden=true;note('Игра завершена. Закрой и открой приложение заново.');start.disabled=true},
      t01TitleReady:()=>{report.titleVisits++;setMenu('title',-1)},
      t01Menu:setMenu,t01Shot:p=>{if(p===1)report.shots++},
      t01NativeSaved:(slot,episode,level,score)=>{report.nativeSaved={slot,episode,level,score}},
      t01NativeLoaded:(slot,episode,level,score)=>{report.nativeLoaded={slot,episode,level,score}},
      t01LevelTick:(demo,x,y,mask)=>{report.levelTicks++;report.phase='level';report.menu=null;report.live=!demo;report.player={x,y};report.nativeKeys=mask;document.body.classList.toggle('live',!demo)}
    }),20000,'engine init');
  }
  const fs=engine.FS;
  const state=await readCheckpoints();revision=state.revision;savedFiles=state.files;previous=state.previous;nativeValidate(savedFiles['tyrian.sav']);writeNative(fs,savedFiles);report.checkpoint={revision,digest:state.digest};backupButtons();
  if(!fs.analyzePath('/data').exists)fs.mkdir('/data');
  for(const n of fs.readdir('/data'))if(n!=='.'&&n!=='..')fs.unlink('/data/'+n);
  for(const [name,bytes] of data.files)fs.writeFile('/data/'+name,bytes);
  valid=data;prepared=true;report.phase='ready';start.disabled=false;backupButtons();note('Оригинал проверен. Можно играть.');
}
async function load(file){
  if(busy||started)return;busy=true;start.disabled=true;report.phase='importing';report.importAttempt++;report.stage='validating-zip';$('error').hidden=true;
  try{note('Проверка архива…');const data=await importOriginal(file);report.stage='persisting-archive';await persistOriginal(data);report.stage='preparing-engine';await prepare(data,false);report.stage='ready'}
  catch(e){fail(e);start.disabled=!prepared;backupButtons()}
  finally{busy=false}
}
input.addEventListener('change',()=>{if(input.files[0])void load(input.files[0])});
start.addEventListener('click',()=>{
  if(started||!valid||!prepared||!engine||busy)return;started=true;backupButtons();report.phase='starting';$('setup').hidden=true;$('controls').hidden=false;
  const args=['--no-xmas','--no-joystick'];
  // CI only: disable audio to make rendering/gameplay smoke independent of
  // headless audio devices. Normal launch retains original audio.
  if(new URLSearchParams(location.search).get('smoke')==='1')args.push('--no-sound');
  try{Promise.resolve(engine.callMain(args)).catch(e=>{if(e!=='unwind')fail(e)})}catch(e){if(e!=='unwind')fail(e)}
});
function setMenu(name,selected){if(report.live)reset();report.live=false;report.phase=name==='title'?'title':'menu';report.menu=name;report.selected=selected;report.menuVisits++;document.body.classList.remove('live')}
function press(k,down){if(!engine||!started)return;try{engine._vpad_set_key(k,down?1:0)}catch(e){fail(e)}}
const mixer=inputMixer(press);
const update=(id,keys)=>{mixer.update(id,keys);report.held=mixer.held()};
const release=id=>update(id,[]);
const releaseAll=()=>{mixer.releaseAll();report.held=[];$('joy').style.setProperty('--jx','0px');$('joy').style.setProperty('--jy','0px')};
for(const button of document.querySelectorAll('[data-key]')){
  button.addEventListener('pointerdown',e=>{e.preventDefault();update(e.pointerId,[Number(button.dataset.key)]);try{button.setPointerCapture(e.pointerId)}catch{}});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,e=>release(e.pointerId));
}
const joy=$('joy');
let joyId=null,joyRect=null;
function moveJoy(e){
  const r=joyRect||joy.getBoundingClientRect(),dx=(e.clientX-r.left-r.width/2)/(r.width/2),dy=(e.clientY-r.top-r.height/2)/(r.height/2);
  report.joy={type:e.type,pointer:e.pointerId,x:e.clientX,y:e.clientY,dx,dy,left:r.left,top:r.top,width:r.width,height:r.height,locked:!!document.pointerLockElement};
  const n=Math.max(1,Math.hypot(dx,dy));joy.style.setProperty('--jx',(dx/n*28)+'px');joy.style.setProperty('--jy',(dy/n*28)+'px');
  update(e.pointerId,directions(dx,dy));
}
joy.addEventListener('pointerdown',e=>{if(joyId!==null)return;e.preventDefault();joyId=e.pointerId;joyRect=joy.getBoundingClientRect();try{joy.setPointerCapture(e.pointerId)}catch{}moveJoy(e)});
joy.addEventListener('pointermove',e=>{if(joyId===e.pointerId)moveJoy(e)});
for(const type of ['pointerup','pointercancel','lostpointercapture'])joy.addEventListener(type,e=>{if(joyId!==e.pointerId)return;joyId=null;joyRect=null;release(e.pointerId);joy.style.setProperty('--jx','0px');joy.style.setProperty('--jy','0px')});
const reset=()=>{joyId=null;joyRect=null;releaseAll()};
window.addEventListener('resize',reset);
window.addEventListener('blur',reset);window.addEventListener('pagehide',reset);document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()});
try{busy=true;const data=await restoreOriginal();if(data)await prepare(data,true);else{report.phase='needs-data';note('Выбери официальный архив Tyrian 2.1.')}}
catch(e){fail(e)}finally{busy=false}

// SPDX-License-Identifier: GPL-2.0-or-later
import {importOriginal,persistOriginal,restoreOriginal,sha256} from './import.mjs';
import {readCheckpoints,commitCheckpoint,readNative,writeNative,encodeBackup,decodeBackup} from './save.mjs';
import {inputMixer,directions} from './input.mjs';
import {setupOffline} from './offline.mjs';
import {fitLayout,gamePoint,relativeDrag,loadPrefs,savePrefs,normalizePrefs} from './mobile-ui.mjs';
const $=id=>document.getElementById(id);
const status=$('status'), start=$('start'), input=$('archive'), canvas=$('canvas');
const report=globalThis.t01Game={phase:'loading',titleVisits:0,levelTicks:0,frames:0,gameFrames:0,distinctGameFrames:0,errors:[],archive:null,importAttempt:0,stage:'initializing',build:'T01C-r4',offline:'checking',checkpoint:{revision:0},launch:crypto.randomUUID(),live:false,player:null,held:[],nativeKeys:0,shots:0,menu:null,menuVisits:0,backupAttempt:0};
const lines=[],seen=new Set();
let engine,valid=null,busy=false,started=false,prepared=false;
let prefs=loadPrefs(localStorage),pauseWanted=false,openAfterPause=false;
const drag=relativeDrag();let lastFrameAt=0,frameSamples=0,fpsFrom=0;
report.prefs={...prefs};
let revision=0,previous=null,savedFiles={},saveQueue=Promise.resolve(),saveBlocked=false;
const saveNote=s=>{ $('saveStatus').textContent=s;$('liveSave').textContent=s;$('optionsStatus').textContent=s };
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
    this.ctx.imageSmoothingEnabled=false;this.ctx.drawImage(this.tmp,0,0,canvas.width,canvas.height);
    const now=performance.now();if(!fpsFrom)fpsFrom=now;frameSamples++;if(now-fpsFrom>=1000){report.renderFPS=Math.round(frameSamples*1000/(now-fpsFrom)*10)/10;frameSamples=0;fpsFrom=now;}lastFrameAt=now;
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
      t01TouchControls:true,t01LogicalCanvas:true,t01TakeDrag:()=>{const v=report.live&&prefs.control==='drag'?drag.take():0;if(v)report.dragConsumed=(report.dragConsumed||0)+1;return v},t01ShouldPause:()=>pauseWanted,t01ManagedStorage:true,t01Persist:persistNative,t01SaveFailure:blockSave,
      showFatalOverlay:msg=>fail(Error(msg)),showQuitOverlay:()=>{report.phase='quit';releaseAll();$('setup').hidden=false;$('controls').hidden=true;note('Игра завершена. Закрой и открой приложение заново.');start.disabled=true},
      t01TitleReady:selected=>{report.titleVisits++;setMenu('title',selected)},
      t01Menu:setMenu,t01Shot:p=>{if(p===1)report.shots++},
      t01NativeSaved:(slot,episode,level,score)=>{report.nativeSaved={slot,episode,level,score}},
      t01NativeLoaded:(slot,episode,level,score)=>{report.nativeLoaded={slot,episode,level,score}},
      t01LevelTick:(demo,x,y,mask)=>{report.levelTicks++;report.phase='level';report.menu=null;const live=!demo;if(report.live!==live){report.live=live;document.body.classList.toggle('live',live);refreshActions();}report.player={x,y};report.nativeKeys=mask}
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
  if(started||!valid||!prepared||!engine||busy)return;started=true;backupButtons();report.phase='starting';$('setup').hidden=true;$('controls').hidden=false;layout();refreshActions();
  const args=['--no-xmas','--no-joystick'];
  // CI only: disable audio to make rendering/gameplay smoke independent of
  // headless audio devices. Normal launch retains original audio.
  if(new URLSearchParams(location.search).get('smoke')==='1')args.push('--no-sound');
  try{Promise.resolve(engine.callMain(args)).catch(e=>{if(e!=='unwind')fail(e)})}catch(e){if(e!=='unwind')fail(e)}
});
function setMenu(name,selected){if(report.live)reset();report.live=false;report.phase=name==='title'?'title':'menu';report.menu=name;report.selected=selected;report.menuVisits++;document.body.classList.remove('live');if(name==='pause'){pauseWanted=false;if(openAfterPause){openAfterPause=false;openOptions()}}refreshActions()}
const actualKeys=new Map(),actionKeys=[82,81,80,79,44,40,224,226];
function press(k,down){if(!engine||!started)return;try{if(down){const index=actionKeys.indexOf(k);const mapped=report.live&&index>=0?engine._t01_action_scancode(index):k;actualKeys.set(k,mapped);engine._vpad_set_key(mapped,1)}else{engine._vpad_set_key(actualKeys.get(k)??k,0);actualKeys.delete(k)}}catch(e){fail(e)}}
const mixer=inputMixer(press);
const update=(id,keys)=>{mixer.update(id,keys);report.held=mixer.held()};
const release=id=>update(id,[]);
const releaseAll=()=>{mixer.releaseAll();report.held=[];drag.clear();$('joy').style.setProperty('--jx','0px');$('joy').style.setProperty('--jy','0px')};
for(const button of document.querySelectorAll('[data-key]')){
  button.addEventListener('pointerdown',e=>{e.preventDefault();update(e.pointerId,[Number(button.dataset.key)]);try{button.setPointerCapture(e.pointerId)}catch{}});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,e=>release(e.pointerId));
}

const joy=$('joy'),pad=$('pad'),surface=$('screenTouch');
let joyId=null,joyRect=null,dragPointer=null,menuPointer=null;
function refreshActions(){
  $('confirmAction').textContent=report.live?'Оружие':report.menu==='pause'?'Продолжить':'OK';
  $('backAction').textContent=report.live?'Меню':'Назад';
  $('optionsGame').disabled=started&&!report.live&&report.menu!=='pause';
}
function setRect(node,r){Object.assign(node.style,{left:r.x+'px',top:r.y+'px',width:r.width+'px',height:r.height+'px'})}
function layout(){
  if($('controls').hidden)return;
  const r=$('layout').getBoundingClientRect(),l=fitLayout(r.width,r.height,prefs.aspect==='crt43'?4/3:1.6);
  for(const name of ['frame','pad','acts','tools','rightTools'])setRect($(name),l[name]);
  const size=Math.max(40,Math.min(prefs.size,l.pad.width-12,l.pad.height-12));
  joy.style.setProperty('--joy-size',size+'px');joy.style.height=size+'px';joy.style.width=size+'px';
  report.layout=l;
}
function applyPrefs(){
  prefs=normalizePrefs(prefs);document.body.dataset.control=prefs.control;document.body.dataset.filter=prefs.filter;
  document.body.style.setProperty('--control-opacity',prefs.opacity);report.prefs={...prefs};layout();
}
function reset(){
  joyId=null;joyRect=null;dragPointer=null;menuPointer=null;releaseAll();
  joy.style.position='relative';joy.style.left='';joy.style.top='';joy.style.marginBottom='';
}
function moveJoy(e){
  const r=joyRect||joy.getBoundingClientRect(),dx=(e.clientX-r.left-r.width/2)/(r.width/2),dy=(e.clientY-r.top-r.height/2)/(r.height/2);
  report.joy={type:e.type,pointer:e.pointerId,x:e.clientX,y:e.clientY,dx,dy,left:r.left,top:r.top,width:r.width,height:r.height,locked:!!document.pointerLockElement};
  const n=Math.max(1,Math.hypot(dx,dy)),radius=Math.min(r.width,r.height)*0.25;
  joy.style.setProperty('--jx',(dx/n*radius)+'px');joy.style.setProperty('--jy',(dy/n*radius)+'px');
  update(e.pointerId,directions(dx,dy,prefs.deadzone));
}
pad.addEventListener('pointerdown',e=>{
  if(!report.live||prefs.control==='drag'||joyId!==null||(!$('settingsPanel').hidden))return;
  if(prefs.control==='joystick'&&!joy.contains(e.target))return;
  e.preventDefault();joyId=e.pointerId;
  if(prefs.control==='floating'){
    const r=pad.getBoundingClientRect(),s=joy.getBoundingClientRect().width;
    joy.style.position='absolute';joy.style.left=Math.max(0,Math.min(r.width-s,e.clientX-r.left-s/2))+'px';joy.style.top=Math.max(0,Math.min(r.height-s,e.clientY-r.top-s/2))+'px';joy.style.marginBottom='0';
    // The logical center follows the actual first touch even when the visible
    // ring is clamped near an edge; the initial press is always neutral.
    joyRect={left:e.clientX-s/2,top:e.clientY-s/2,width:s,height:s};
  }else joyRect=joy.getBoundingClientRect();
  try{pad.setPointerCapture(e.pointerId)}catch{}moveJoy(e);
});
pad.addEventListener('pointermove',e=>{if(joyId===e.pointerId)moveJoy(e)});
for(const type of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(type,e=>{if(joyId!==e.pointerId)return;joyId=null;joyRect=null;release(e.pointerId);joy.style.setProperty('--jx','0px');joy.style.setProperty('--jy','0px');joy.style.position='relative';joy.style.left='';joy.style.top='';joy.style.marginBottom=''});
surface.addEventListener('pointerdown',e=>{
  if(!started||!$('settingsPanel').hidden)return;e.preventDefault();
  if(report.live){
    if(prefs.control!=='drag'||dragPointer)return;
    dragPointer={id:e.pointerId,x:e.clientX,y:e.clientY,rect:surface.getBoundingClientRect()};drag.clear();
  }else{if(menuPointer)return;menuPointer={id:e.pointerId,x:e.clientX,y:e.clientY,visits:report.menuVisits}}
  try{surface.setPointerCapture(e.pointerId)}catch{}
});
surface.addEventListener('pointermove',e=>{
  if(dragPointer?.id!==e.pointerId)return;
  drag.add(e.clientX-dragPointer.x,e.clientY-dragPointer.y,dragPointer.rect,prefs.sensitivity);
  dragPointer.x=e.clientX;dragPointer.y=e.clientY;
});
surface.addEventListener('pointerup',e=>{
  if(dragPointer?.id===e.pointerId){dragPointer=null;drag.clear();return}
  if(menuPointer?.id!==e.pointerId)return;
  const p=menuPointer;menuPointer=null;
  if(!report.live&&p.visits===report.menuVisits&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<14){
    const q=gamePoint(surface.getBoundingClientRect(),e.clientX,e.clientY);
    if(q){engine._t01_menu_tap(q.x,q.y);report.menuTap={...q,menu:report.menu};report.menuTaps=(report.menuTaps||0)+1}
  }
});
for(const type of ['pointercancel','lostpointercapture'])surface.addEventListener(type,e=>{if(dragPointer?.id===e.pointerId){dragPointer=null;drag.clear()}if(menuPointer?.id===e.pointerId)menuPointer=null});
const prefFields={controlPref:'control',sizePref:'size',deadzonePref:'deadzone',opacityPref:'opacity',sensitivityPref:'sensitivity',aspectPref:'aspect',filterPref:'filter'};
function openOptions(){reset();for(const [id,key] of Object.entries(prefFields))$(id).value=prefs[key];$('settingsPanel').hidden=false}
for(const [id,key] of Object.entries(prefFields))$(id).addEventListener('input',()=>{
  const el=$(id);reset();prefs={...prefs,[key]:el.type==='range'?Number(el.value):el.value};applyPrefs();
  $('optionsStatus').textContent=savePrefs(localStorage,prefs)?'Настройки сохранены':'Настройки действуют в этой сессии';
});
$('optionsBefore').onclick=openOptions;
$('optionsGame').onclick=()=>{if(report.live){openAfterPause=true;pauseWanted=true;reset()}else if(report.menu==='pause')openOptions()};
$('closeOptions').onclick=()=>{$('settingsPanel').hidden=true;reset();refreshActions()};
function resized(){reset();layout()}
window.addEventListener('resize',resized);window.visualViewport?.addEventListener('resize',resized);
window.addEventListener('blur',reset);window.addEventListener('pagehide',reset);
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(report.live)pauseWanted=true;reset();fpsFrom=0;frameSamples=0}});
applyPrefs();refreshActions();
try{busy=true;const data=await restoreOriginal();if(data)await prepare(data,true);else{report.phase='needs-data';note('Выбери официальный архив Tyrian 2.1.')}}
catch(e){fail(e)}finally{busy=false}

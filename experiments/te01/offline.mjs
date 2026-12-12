// SPDX-License-Identifier: GPL-2.0-or-later
// Enhanced only. Never block a known-good cached launch on the network.
function bounded(p,ms,label){
  let t;return Promise.race([p,new Promise((_,no)=>{t=setTimeout(()=>no(Error(label)),ms)})]).finally(()=>clearTimeout(t));
}
function ask(worker,message,ms=3000){
  if(!worker)return Promise.resolve(null);
  return new Promise(resolve=>{
    const ch=new MessageChannel(),done=v=>{clearTimeout(t);ch.port1.close();resolve(v)};
    const t=setTimeout(()=>done(null),ms);
    ch.port1.onmessage=e=>done(e.data);
    try{worker.postMessage(message,[ch.port2])}catch{done({accepted:false,reason:'message'})}
  });
}
export async function setupOffline(report,onStatus,{button,onUpdate,canApply,lock,flush,unlock,reload=()=>location.reload()}){
  const sw=navigator.serviceWorker;
  let reg=null,pending=null,checking=null,applying=false,lastCheck=0,failed=false;
  const observed=new WeakSet();
  function show(state,text,version=null){
    report.update={state,version};
    onUpdate(text);
    button.textContent=state==='ready'?'Установить обновление':state==='restart'?'Закрыть и открыть PWA':'Проверить обновления';
    button.disabled=applying||state==='checking'||state==='installing'||state==='restart';
  }
  if(!sw){report.offline='unavailable';onStatus('Офлайн-кэш недоступен');show('unavailable','Обновления недоступны');button.disabled=true;return}
  async function local(){
    const controller=sw.controller,info=await ask(controller,{kind:'check'});
    if(controller!==sw.controller||!info?.ready)return false;
    report.offline='ready';report.cacheVersion=info.version;onStatus('Офлайн-пакет готов');
    return true;
  }
  async function inspect(){
    if(applying)return;
    const candidate=reg?.waiting;
    if(candidate){
      const info=await ask(candidate,{kind:'check'});
      if(applying||reg.waiting!==candidate)return;
      if(info?.ready&&info.version!==report.cacheVersion){
        pending={worker:candidate,version:info.version,supports:info.activation===1};
        show(pending.supports?'ready':'legacy-waiting',pending.supports?'Новая версия загружена. Установи её до начала игры.':'Обновление готово. Закрой другие окна игры и открой PWA снова.',info.version);
        return;
      }
    }
    pending=null;
    if(reg?.installing)show('installing','Загрузка и проверка новой версии…');
    else if(failed)show('failed','Не удалось загрузить обновление. Старый пакет сохранён. Повтори проверку.');
    else if(!navigator.onLine)show('offline','Нет сети. Можно играть в установленную версию.');
    else if(report.offline==='ready')show('current','Установленная версия готова. Новых пакетов не найдено.');
    else show('idle','Офлайн-пакет ещё не подтверждён.');
  }
  function observe(worker){
    if(!worker||observed.has(worker))return;
    observed.add(worker);
    let installed=worker.state!=='installing';
    worker.addEventListener('statechange',()=>{
      if(worker.state==='installed'||worker.state==='activated')installed=true;
      if(worker.state==='redundant'&&!installed){failed=true}
      if(worker.state==='activated')void local().then(inspect).catch(()=>{});
      else void inspect().catch(()=>{});
    });
  }
  function attach(r){
    if(reg!==r){reg=r;reg.addEventListener('updatefound',()=>{failed=false;observe(reg.installing);void inspect().catch(()=>{})})}
    observe(reg.installing);observe(reg.waiting);
  }
  async function check(force=false){
    if(applying)return;
    if(checking)return checking;
    if(!navigator.onLine){await inspect();return}
    if(!force&&reg&&Date.now()-lastCheck<10000){await inspect();return}
    lastCheck=Date.now();failed=false;
    checking=(async()=>{
      show('checking','Проверка обновлений…');
      try{
        let r=await bounded(sw.getRegistration(),5000,'registration lookup timeout');
        if(!r||r.updateViaCache!=='none')r=await bounded(sw.register('./game-sw.js',{scope:'./',updateViaCache:'none'}),10000,'registration timeout');
        attach(r);
        if(!r.installing&&!r.waiting&&r.active)await bounded(r.update(),10000,'update timeout');
        observe(r.installing);observe(r.waiting);
        await local();await inspect();
      }catch{
        failed=true;
        if(report.offline!=='ready'){report.offline='not-ready';onStatus('Офлайн-пакет пока не подтверждён')}
        await inspect();
      }
    })().finally(()=>{checking=null});
    return checking;
  }
  async function apply(){
    if(applying||!pending?.supports)return;
    if(!canApply()||!lock()){onUpdate('Обновление можно установить только на стартовом экране, после завершения загрузки и сохранения.');return}
    const target=pending,initial=sw.controller;
    let sent=false,reloading=false;
    applying=true;show('applying','Установка проверенного обновления…',target.version);
    try{
      if(!await flush())throw Error('Сначала необходимо сохранить прогресс.');
      if(reg?.waiting!==target.worker)throw Error('Обновление изменилось. Повтори проверку.');
      sent=true;
      const response=await ask(target.worker,{kind:'activate',version:target.version},12000);
      if(response?.accepted===false){
        sent=false;
        if(response.reason==='clients')throw Error('Закрой другие окна Tyrian Enhanced и попробуй снова.');
        throw Error('Обновление не подтверждено. Повтори проверку.');
      }
      // Reply loss is possible during activation. Verify actual control.
      const end=Date.now()+15000;
      do{
        if(sw.controller&&sw.controller!==initial){
          const info=await ask(sw.controller,{kind:'check'});
          if(info?.ready&&info.version===target.version){reloading=true;reload();return}
        }
        await new Promise(r=>setTimeout(r,150));
      }while(Date.now()<end);
      throw Error('Новая версия ожидает завершения переключения. Полностью закрой и открой PWA.');
    }catch(e){
      if(sent){
        // Activation may still take effect. Never unlock the old engine
        // in an ambiguous state. No persistent data is deleted.
        show('restart',e.message,target.version);
      }else{
        applying=false;unlock();show('ready',e.message,target.version);
      }
    }
  }
  button.onclick=()=>void (pending?.supports?apply():check(true));
  sw.addEventListener('controllerchange',()=>{if(!applying)void local().then(inspect).catch(()=>{})});
  const resumed=()=>{if(!document.hidden)void check().catch(()=>{})};
  window.addEventListener('online',resumed);window.addEventListener('pageshow',resumed);
  window.addEventListener('focus',resumed);document.addEventListener('visibilitychange',resumed);
  if(!await local()){report.offline='installing';onStatus('Подготовка офлайн-пакета…')}
  // No network wait on a known-good cached launch.
  void check(true).catch(()=>{});
}

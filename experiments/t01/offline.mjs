// SPDX-License-Identifier: GPL-2.0-or-later
export async function setupOffline(report,onStatus){
  const sw=navigator.serviceWorker;
  if(!sw){report.offline='unavailable';onStatus('Офлайн-кэш недоступен');return}
  let timer;
  const local=async()=>{
    if(!sw.controller)return false;
    const version=await new Promise(resolve=>{
      const ch=new MessageChannel(), t=setTimeout(()=>{ch.port1.close();resolve(null)},2000);
      ch.port1.onmessage=e=>{clearTimeout(t);ch.port1.close();resolve(e.data)};
      try{sw.controller.postMessage({kind:'check'},[ch.port2])}catch{clearTimeout(t);ch.port1.close();resolve(null)}
    });
    if(!version?.ready)return false;
    report.offline='ready';report.cacheVersion=version.version;onStatus('Офлайн-пакет готов');return true;
  };
  const refresh=async()=>{
    if(await local())return;
    report.offline='installing';onStatus('Подготовка офлайн-пакета…');
    // A cached controlled launch must never await network registration.
    try{
      const result=await Promise.race([sw.register('./game-sw.js',{scope:'./'}),new Promise((_,no)=>timer=setTimeout(()=>no(Error('registration timeout')),10000))]);
      if(result.waiting){report.offline='update-waiting';onStatus('Обновление готово: закрой игру и открой снова')}
      const end=Date.now()+10000;
      while(Date.now()<end){if(await local())return;await new Promise(r=>setTimeout(r,150))}
      if(report.offline!=='update-waiting'){report.offline='not-ready';onStatus('Офлайн-пакет ещё не подтверждён')}
    }catch{report.offline='not-ready';onStatus('Офлайн-пакет не подтверждён; игру можно запустить')}
    finally{clearTimeout(timer)}
  };
  await refresh();
  sw.addEventListener('controllerchange',()=>{void local()});
  // Updates are optional and bounded; no skipWaiting/forced restart.
  if(report.offline==='ready'&&navigator.onLine)void Promise.race([sw.getRegistration().then(r=>r?.update()),new Promise(r=>setTimeout(r,5000))]).catch(()=>{});
}

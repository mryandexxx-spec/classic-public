// SPDX-License-Identifier: GPL-2.0-or-later
export const EDITION='enhanced', PREF_KEY='classic-tyrian21-enhanced-cockpit-v1';
export const RECORD_PREFIX='classic-tyrian21-enhanced-flight-v1:';
export function preferences(storage){
  try{const x=JSON.parse(storage.getItem(PREF_KEY)||'{}');return {auto:x.auto===true,language:x.language==='original'?'original':'ru'}}catch{return {auto:false,language:'ru'}}
}
// Native attack codes >=100 are not simple damage numbers. Do not rank
// a rotating, chain, infinite, guided or special shot by fictional DPS.
export function weaponInfo(id,name,level,mode,cost,energy,multi,repeat,min,max,complex,guided){
  if(!id)return null;
  return {id,name:String(name||'').trim(),level,mode,cost:cost>=0?cost:null,energy:energy>=0?energy:null,
    projectiles:multi>=0?multi:null,intervalTicks:repeat>=0?repeat+1:null,
    damage:!complex&&min>=0&&max>=min?{min,max}:null,guided:!!guided,complex:!!complex};
}
export function autoIntent(prefs,state){return prefs.auto===true&&state.active===true&&state.visible===true&&state.settings===false}
export function flightRecord(id,clock=()=>performance.now()){
  const data={schema:1,id,startedAt:Date.now(),activeMs:0,levelsAdvanced:0,kills:0,bestCash:0,assistedVolleys:0};
  let lastTime=null,lastKills=0,attempt=0,advanced=-1;
  function observe(kills,cash){
    if(Number.isInteger(kills)&&kills>=lastKills){data.kills+=kills-lastKills;lastKills=kills}
    if(Number.isFinite(cash)&&cash>=0)data.bestCash=Math.max(data.bestCash,cash);
  }
  return {data,start(){attempt++;lastTime=null;lastKills=0},sample(active,kills,cash){
    const t=clock();
    if(active){
      if(lastTime!==null)data.activeMs+=Math.min(250,Math.max(0,Math.round(t-lastTime)));
      observe(kills,cash);lastTime=t;
    }else lastTime=null;
  },pause(){lastTime=null},advance(kills,cash){if(attempt>0&&advanced!==attempt){observe(kills,cash);advanced=attempt;data.levelsAdvanced++}},assisted(){data.assistedVolleys++}};
}
export function saveFlight(storage,data){
  try{storage.setItem(RECORD_PREFIX+data.id,JSON.stringify(data));return true}catch{return false}
}
export function listFlights(storage){
  const found=[];try{for(let i=0;i<storage.length;i++){
    const k=storage.key(i);if(!k?.startsWith(RECORD_PREFIX))continue;
    try{const a=JSON.parse(storage.getItem(k));if(a?.schema===1&&k===RECORD_PREFIX+a.id&&Number.isFinite(a.startedAt))found.push(a)}catch{}
  }}catch{}
  return found.sort((a,b)=>b.startedAt-a.startedAt);
}
// The C renderer names the screen whose frame actually contained these blits.
export function recordNativeDraw(draws,screen,count){
  if(!['title','gameplay','episode','difficulty','setup','settings','settings-graphics','settings-sound','hangar','upgrades','equipment','shop-options','navigation','keys','shop-saves','shop','message','pause','quit-dialog','ship-info','cubes','cube-reader'].includes(screen)||!Number.isSafeInteger(count)||count<=0)return false;
  draws[screen]=(draws[screen]||0)+count;
  return true;
}
export function createCockpit({report,storage,isSettings,translateName=name=>name}){
  const $=id=>document.getElementById(id);
  let prefs=preferences(storage),nativeActive=false,lastPaint=0,lastSave=0,lastEquipment=0,menuName=null;
  const flight=flightRecord(report.launch),eq={ship:null,weapons:[null,null]};
  // Keep the latest 40 local flight snapshots. Never touch Classic keys.
  for(const old of listFlights(storage).slice(39)){try{storage.removeItem(RECORD_PREFIX+old.id)}catch{}}
  const te=report.enhanced={edition:EDITION,preferences:{...prefs},hud:null,equipment:eq,session:flight.data,assistShots:0,nativeText:{language:null,fonts:{},raster:{},draws:{},panel:null},stored:false};
  const flush=()=>{if(flight.data.activeMs>0||flight.data.levelsAdvanced||flight.data.assistedVolleys){te.stored=saveFlight(storage,flight.data);lastSave=performance.now()}};
  const text=(id,value)=>{$(id).textContent=value};
  const setBar=(id,v,max)=>{const p=$(id);p.max=Math.max(1,max);p.value=Math.min(p.max,Math.max(0,v))};
  const visible=()=>nativeActive&&report.live&&!document.hidden&&!isSettings();
  const isAuto=()=>autoIntent(prefs,{active:nativeActive&&report.live,visible:!document.hidden,settings:isSettings()});
  function paint(){
    const h=te.hud;if(!h)return;
    $('teHud').hidden=!visible();
    text('teShield',h.shield+' / '+h.shieldMax);setBar('teShieldBar',h.shield,h.shieldMax);
    text('teArmor',h.armor+' / '+h.armorMax);setBar('teArmorBar',h.armor,h.armorMax);
    text('tePower',String(h.power));setBar('tePowerBar',h.power,900);
    text('teCash',(h.arcade?'Очки: ':'Кредиты: ')+h.cash);
    text('teAutoState',isAuto()?'АВТООГОНЬ':'РУЧНОЙ ОГОНЬ');
    text('teSession',Math.floor(flight.data.activeMs/1000)+' с · уничтожено: '+flight.data.kills+' · переходов: '+flight.data.levelsAdvanced);
  }
  function cards(){
    const parent=$('teEquipment');parent.replaceChildren();
    function card(title,rows){const e=document.createElement('section'),h=document.createElement('strong');h.textContent=title;e.append(h);
      const dl=document.createElement('dl');for(const [k,v] of rows){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=String(v??'Нет данных');dl.append(dt,dd)}e.append(dl);parent.append(e)}
    if(eq.ship){const s=eq.ship;card(translateName(s.name)||'Корабль '+s.id,[['Базовая броня',s.armor],['Цена корпуса',s.cost],['Ёмкость щита',s.shieldMax],['Генерация энергии / такт (ном.)',s.generator]])}
    eq.weapons.forEach((w,i)=>{if(!w)return;card((i?'Заднее: ':'Переднее: ')+(translateName(w.name)||w.id),[
      ['Уровень / режим',w.level+' / '+w.mode],['Базовая цена',w.cost],['Энергия / запуск',w.energy],['Снарядов / запуск',w.projectiles],['Интервал, такты',w.intervalTicks],
      ['Прямой урон / снаряд',w.damage?(w.damage.min===w.damage.max?w.damage.min:w.damage.min+'–'+w.damage.max):'Особый эффект / не рассчитано'],
      ['Самонаведение',w.guided?'Есть':'Нет']])});
    if(!parent.children.length)parent.textContent='Характеристики появятся после начала одиночного уровня.';
    const rows=listFlights(storage);text('teRecords',rows.length?'Последние полёты: '+rows.slice(0,5).map(x=>Math.floor(x.activeMs/1000)+' с / '+x.kills+' уничтожено').join(' · '):'Пока нет записей');
  }
  function menu(name){
    if(nativeActive||menuName!==name){flight.pause();nativeActive=false;$('teHud').hidden=true;flush();cards()}
    menuName=name;
  }
  $('teAutofire').checked=prefs.auto;$('teLanguage').value=prefs.language;
  function change(){prefs={auto:$('teAutofire').checked,language:$('teLanguage').value==='original'?'original':'ru'};te.preferences={...prefs};try{storage.setItem(PREF_KEY,JSON.stringify(prefs))}catch{};paint()}
  $('teAutofire').onchange=change;$('teLanguage').onchange=change;
  document.addEventListener('visibilitychange',()=>{if(document.hidden){flight.pause();nativeActive=false;flush()}});
  window.addEventListener('pagehide',()=>{flight.pause();flush()});
  return {
    auto:isAuto,menu,cards,flush,
    nativeLanguage:()=>prefs.language==='ru',
    nativeLocale(value){te.nativeText.language=value?'ru':'original'},
    nativeFont(table,count){te.nativeText.fonts[table]=count},
    nativeRaster(table,count,shades){if([0,1,2].includes(table)&&count===69&&shades===11)te.nativeText.raster[table]={count,shades}},
    nativeShipDescription(paragraphs,lines,pages,drawn,stats,localized){te.shipDescription={paragraphs,lines,pages,drawn,stats:!!stats,localized}},
    nativeDraw(screen,count){if(recordNativeDraw(te.nativeText.draws,screen,count)&&screen!=='message')te.nativeText.panel=screen},
    levelStart(){flight.start();lastEquipment=0;eq.weapons=[null,null];eq.ship=null},
    advance(kills,cash){flight.advance(kills,cash>>>0);flush()},
    assisted(){flight.assisted();te.assistShots++},
    frame(active,episode,level,arcade,shield,shieldMax,armor,armorMax,power,cash,kills){
      if(menuName!==null)menuName=null;
      nativeActive=!!active;const now=performance.now();
      te.hud={active:!!active,episode,level,arcade:!!arcade,shield,shieldMax,armor,armorMax,power,cash:cash>>>0,kills};
      flight.sample(visible(),kills,cash>>>0);
      if(now-lastPaint>=150||!lastPaint){paint();lastPaint=now}
      if(visible()&&now-lastSave>=1200)flush();
      if(nativeActive&&(!lastEquipment||now-lastEquipment>=500)){lastEquipment=now;return 1}
      return 0;
    },
    ship(id,name,armor,cost,shieldMax,generator){eq.ship={id,name:String(name||'').trim(),armor,cost:cost>=0?cost:null,shieldMax,generator:generator>=0?generator:null}},
    weapon(slot,...args){if(slot===0||slot===1)eq.weapons[slot]=weaponInfo(...args)}
  };
}

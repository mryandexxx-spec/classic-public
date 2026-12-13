import {test} from 'node:test';
import assert from 'node:assert/strict';
import {preferences,weaponInfo,autoIntent,flightRecord,saveFlight,listFlights,RECORD_PREFIX,PREF_KEY,recordNativeDraw} from '../experiments/te01/enhanced.mjs';
function storage(){const m=new Map();return {get length(){return m.size},key:i=>[...m.keys()][i],getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}}
test('autofire off by default, only active visible non-settings intent',()=>{
 const s=storage();assert.equal(preferences(s).auto,false);
 for(const state of [{active:false,visible:true,settings:false},{active:true,visible:false,settings:false},{active:true,visible:true,settings:true}])assert.equal(autoIntent({auto:true},state),false);
 assert.equal(autoIntent({auto:true},{active:true,visible:true,settings:false}),true);
});
test('native equipment keeps encoded attacks unknown, reports tick interval not DPS',()=>{
 const w=weaponInfo(1,'local name',3,2,100,10,2,5,4,8,false,false);
 assert.deepEqual(w.damage,{min:4,max:8});assert.equal(w.intervalTicks,6);assert.equal(w.energy,10);
 assert.equal(weaponInfo(1,'special',1,1,0,10,1,5,100,240,true,true).damage,null);
 assert.equal(weaponInfo(0,'',0,0,0,0,0,0,0,0,true,false),null);
});
test('flight records are per-session and idempotent on repeat writes, pauses and advancement',()=>{
 let time=0;const r=flightRecord('a',()=>time),s=storage();s.setItem('classic-tyrian21-mobile-v1','keep');
 r.start();r.sample(true,0,10);time=100;r.sample(true,2,20);r.pause();time=100000;r.sample(true,2,20);time+=100;r.sample(true,3,20);
 r.advance(3,20);r.advance(3,20);r.start();r.sample(true,0,4);time+=100;r.sample(true,1,4);r.assisted();
 assert.equal(r.data.activeMs,300);assert.equal(r.data.kills,4);assert.equal(r.data.levelsAdvanced,1);
 assert.equal(saveFlight(s,r.data),true);saveFlight(s,r.data);assert.equal(listFlights(s).length,1);assert.equal(s.getItem('classic-tyrian21-mobile-v1'),'keep');assert.equal(s.getItem(RECORD_PREFIX+'a')!==undefined,true);
});
test('native language preference defaults to Russian and accepts original only explicitly',()=>{
 const s=storage();assert.equal(preferences(s).language,'ru');s.setItem(PREF_KEY,JSON.stringify({auto:true,language:'original'}));assert.deepEqual(preferences(s),{auto:true,language:'original'});s.setItem(PREF_KEY,JSON.stringify({language:'invalid'}));assert.equal(preferences(s).language,'ru');
});
test('native draw evidence is attributed by the renderer before input-ready, not by a stale menu',()=>{
 const draws={};
 assert.equal(recordNativeDraw(draws,'title',8),true);
 assert.equal(recordNativeDraw(draws,'gameplay',5),true);
 assert.equal(recordNativeDraw(draws,'title',2),true);
 for(const [screen,count] of [['episode',0],['difficulty',-1],['unknown',9],['setup',NaN],['__proto__',1]])assert.equal(recordNativeDraw(draws,screen,count),false);
 assert.deepEqual(draws,{title:10,gameplay:5});
});

test('expanded native panels and messages retain explicit positive glyph evidence',()=>{
 const draws={};for(const name of ['settings','settings-graphics','settings-sound','hangar','upgrades','equipment','shop-options','navigation','keys','shop-saves','message','pause'])assert.equal(recordNativeDraw(draws,name,3),true);
 assert.equal(Object.keys(draws).length,12);assert.equal(recordNativeDraw(draws,'equipment',0),false);assert.equal(draws.equipment,3);
});

test('ship information and quit dialog require actual positive raster evidence',()=>{
 const draws={};assert.equal(recordNativeDraw(draws,'ship-info',7),true);assert.equal(recordNativeDraw(draws,'quit-dialog',9),true);assert.equal(recordNativeDraw(draws,'quit-dialog',0),false);assert.deepEqual(draws,{'ship-info':7,'quit-dialog':9});
});

import {ARCHIVE_SHA,encodeRussian,parseLanguagePack,pascalRecord,parseLocalLanguagePack,catalogueOrderSHA256} from '../experiments/te01/localization.mjs';
test('all 66 native Cyrillic letters use unique reserved bytes',()=>{
 const s='АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯЁабвгдежзийклмнопрстуфхцчшщъыьэюяё',b=encodeRussian(s);
 assert.equal(b.length,66);assert.equal(new Set(b).size,66);assert.ok(b.every(x=>x>=169&&x<=234));assert.throws(()=>encodeRussian('😀'));
});
test('local pack is archive-bound, exact-source keyed and capacity/control checked',()=>{
 const entry={kind:'story',source:'48656c6c6f',translation:'Привет'};
 const raw=entries=>JSON.stringify({schema:1,archiveSha256:ARCHIVE_SHA,entries});
 assert.equal(parseLanguagePack(raw([entry])).get('story:48656c6c6f').encoded.length,6);
 assert.equal(parseLanguagePack(raw([{...entry,translation:''}])).size,0);
 assert.throws(()=>parseLanguagePack(raw([entry,entry])),/Повтор/);
 assert.throws(()=>parseLanguagePack(raw([{...entry,kind:'script'}])));
 assert.throws(()=>parseLanguagePack(raw([{...entry,translation:'Привет %s'}])),/управляющие/);
 assert.throws(()=>parseLanguagePack(raw([{...entry,kind:'level',translation:'Слишком длинно'}])),/помещается/);
 assert.throws(()=>parseLanguagePack(JSON.stringify({schema:1,archiveSha256:'wrong',entries:[entry]})));
 assert.throws(()=>parseLanguagePack(raw([entry]),{entries:[]}),/неизвестный/);
});
test('encrypted Pascal catalogue record reads exact bounded text',()=>{
 const key=[204,129,63,255,71,19,25,62,1,99],plain=new TextEncoder().encode('Synthetic'),encrypted=new Uint8Array(plain.length+1);encrypted[0]=plain.length;
 for(let i=0;i<plain.length;i++)encrypted[i+1]=plain[i]^key[i%10]^(i?encrypted[i]:0);
 const r=pascalRecord(encrypted,0);assert.deepEqual(r.value,plain);assert.equal(r.next,encrypted.length);
 assert.throws(()=>pascalRecord(encrypted.slice(0,-1),0));
});

test('local translation cannot alter secret keyboard codes, script inventory, or credit color controls',()=>{
 const make=(kind,source,translation)=>JSON.stringify({schema:1,archiveSha256:ARCHIVE_SHA,entries:[{kind,source:Buffer.from(source,'latin1').toString('hex'),translation}]});
 assert.throws(()=>parseLanguagePack(make('hdt','STEALTH','СКРЫТНОСТЬ')),/Служебная/);
 assert.throws(()=>parseLanguagePack(make('story',' Ship   1 2 3','Корабль')),/Служебная/);
 assert.throws(()=>parseLanguagePack(make('credits','.','Точка')),/Служебная/);
 assert.throws(()=>parseLanguagePack(make('credits','PProgramming','DПрограммирование')),/цветовая/);
 assert.equal(parseLanguagePack(make('credits','PProgramming','PПрограммирование')).size,1);
});

test('literal percentage text is not printf; explicit directives and counts stay protected',()=>{
 const make=(source,translation)=>JSON.stringify({schema:1,archiveSha256:ARCHIVE_SHA,entries:[{kind:'cube',source:Buffer.from(source,'latin1').toString('hex'),translation}]});
 assert.equal(parseLanguagePack(make('80% of total','80% всего')).size,1);
 assert.equal(parseLanguagePack(make('260% increase','рост на 260%')).size,1);
 assert.throws(()=>parseLanguagePack(make('80% of total','всего')),/управляющие/);
 assert.throws(()=>parseLanguagePack(make('Text %s','Текст %d')),/управляющие/);
});
test('ordered pack binds complete translations to exact catalogue order and capacity',async()=>{
 const entries=[{kind:'cube',source:'48656c6c6f',maxBytes:12},{kind:'story',source:'5761726e696e67',maxBytes:60}];
 const catalogue={archiveSha256:ARCHIVE_SHA,entries};
 const order=await catalogueOrderSHA256(catalogue);
 const pack={schema:2,locale:'ru',archiveSha256:ARCHIVE_SHA,catalogueOrderSHA256:order,translations:['Привет','Внимание']};
 const parse=(p=pack,c=catalogue)=>parseLocalLanguagePack(JSON.stringify(p),c);
 const valid=await parse();
 assert.equal(valid.size,2);assert.equal(valid.get('cube:48656c6c6f').text,'Привет');
 await assert.rejects(()=>parse({...pack,catalogueOrderSHA256:'0'.repeat(64)}),/порядок/);
 await assert.rejects(()=>parse(pack,{...catalogue,entries:[...entries].reverse()}),/порядок/);
 await assert.rejects(()=>parse({...pack,translations:['Привет']}),/каталогу/);
 await assert.rejects(()=>parse({...pack,translations:['Привет','']}),/Пропущена/);
 await assert.rejects(()=>parse({...pack,translations:['Слишком длинная строка','Внимание']}),/помещается/);
 await assert.rejects(()=>parse(pack,null),/каталога/);
 const legacy={schema:1,archiveSha256:ARCHIVE_SHA,entries:[{kind:'cube',source:entries[0].source,translation:'Привет'}]};
 assert.equal((await parse(legacy)).size,1);
});

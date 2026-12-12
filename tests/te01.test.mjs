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

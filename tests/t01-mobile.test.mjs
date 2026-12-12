import {test} from 'node:test';
import assert from 'node:assert/strict';
import {directions,inputMixer,UP,DOWN,LEFT,RIGHT} from '../experiments/t01/input.mjs';
import {encodeBackup,decodeBackup,normalizeFiles,SAVE_BYTES} from '../experiments/t01/save.mjs';
test('joystick dead zone, diagonals and four cardinal directions',()=>{
 assert.deepEqual(directions(.1,.1),[]);
 assert.deepEqual(directions(0,-1),[UP]);assert.deepEqual(directions(0,1),[DOWN]);
 assert.deepEqual(directions(-1,0),[LEFT]);assert.deepEqual(directions(1,0),[RIGHT]);
 assert.deepEqual(directions(-1,-1),[LEFT,UP]);assert.deepEqual(directions(1,1),[RIGHT,DOWN]);
});
test('multi-pointer input releases shared keys only after final owner',()=>{
 const sent=[],m=inputMixer((k,d)=>sent.push([k,d]));
 m.update(1,[LEFT,44]);m.update(2,[44]);m.update(1,[RIGHT]);m.release(2);m.releaseAll();
 assert.deepEqual(sent,[[LEFT,true],[44,true],[LEFT,false],[RIGHT,true],[44,false],[RIGHT,false]]);
 assert.deepEqual(m.held(),[]);
});
test('native backup round trip, foreign edition, corruption, and path refusal',async()=>{
 const b=Uint8Array.from({length:SAVE_BYTES},(_,i)=>i&255);
 const raw=await encodeBackup(b);assert.deepEqual(await decodeBackup(raw),b);
 const x=JSON.parse(raw);x.edition='enhanced';await assert.rejects(decodeBackup(JSON.stringify(x)),/incompatible/);
 const y=JSON.parse(raw);y.files['tyrian.sav']='A'+y.files['tyrian.sav'].slice(1);y.files['tyrian.sav']='B'+y.files['tyrian.sav'].slice(1);await assert.rejects(decodeBackup(JSON.stringify(y)),/checksum/);
 assert.throws(()=>normalizeFiles({'../tyrian.sav':b}),/unknown/);
 assert.throws(()=>normalizeFiles({'tyrian.sav':b.subarray(1)}),/size/);
 await assert.rejects(decodeBackup(' '.repeat(10001)),/size/);
});

import {fitLayout,gamePoint,relativeDrag,normalizePrefs,loadPrefs,savePrefs} from '../experiments/t01/mobile-ui.mjs';
test('phone layouts preserve aspect, avoid control overlap and fit safe viewport',()=>{
 const hit=(a,b)=>a.x<b.x+b.width-1e-8&&a.x+a.width>b.x+1e-8&&a.y<b.y+b.height-1e-8&&a.y+a.height>b.y+1e-8;
 for(const [w,h] of [[852,393],[393,852],[667,320],[320,568],[740,280],[1024,768]])for(const aspect of [1.6,4/3]){
  const l=fitLayout(w,h,aspect);assert.ok(Math.abs(l.frame.width/l.frame.height-aspect)<1e-9);
  for(const name of ['frame','pad','acts','tools','rightTools']){const r=l[name];assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=w+1e-8&&r.y+r.height<=h+1e-8)}
  for(const name of ['pad','acts','tools','rightTools'])assert.equal(hit(l.frame,l[name]),false,name);
 }
});
test('menu point mapping handles letterbox and alternate aspect without out-of-bounds click',()=>{
 for(const r of [{left:100,top:40,width:480,height:300},{left:20,top:10,width:400,height:300}]){
  assert.deepEqual(gamePoint(r,r.left+r.width/2,r.top+r.height/2),{x:160,y:100});
  assert.equal(gamePoint(r,r.left-1,r.top+1),null);assert.equal(gamePoint(r,r.left+r.width,r.top+1),null);
  assert.deepEqual(gamePoint(r,r.left+r.width-.01,r.top+r.height-.01),{x:319,y:199});
 }
});
test('relative drag is scaled, bounded at native mouse limits and reset on cancel',()=>{
 const d=relativeDrag(),r={width:320,height:200},unpack=v=>[(v<<24)>>24,(v<<16)>>24];
 d.add(10000,-10000,r,1);for(let i=0;i<4;i++)assert.deepEqual(unpack(d.take()),[30,-30]);assert.equal(d.take(),0);
 d.add(-5,4,r,1);assert.deepEqual(unpack(d.take()),[-20,16]);d.add(40,40,r,1);d.clear();assert.equal(d.take(),0);
});
test('preferences clamp invalid values and persist only normalized mobile settings',()=>{
 const m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
 const p=normalizePrefs({control:'drag',size:900,deadzone:-1,opacity:NaN,sensitivity:Infinity,aspect:'crt43',filter:'crt'});
 assert.equal(p.size,144);assert.equal(p.deadzone,.12);assert.equal(p.control,'drag');assert.equal(p.sensitivity,1);
 assert.equal(savePrefs(storage,p),true);assert.deepEqual(loadPrefs(storage),p);
 assert.equal(normalizePrefs({control:'bad'}).control,'joystick');
 assert.equal(savePrefs({setItem(){throw Error('denied')}},p),false);
});

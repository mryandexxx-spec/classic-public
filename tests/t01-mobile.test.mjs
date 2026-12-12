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

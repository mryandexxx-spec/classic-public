import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deflateRawSync} from 'node:zlib';
import {parseZip,importOriginal,crc32,ORIGINAL_SHA256} from '../experiments/t01/import.mjs';
const required=['palette.dat','tyrian.shp','tyrian.hdt','tyrian.pic','music.mus','tyrian.snd','voices.snd','demo.1',...Array.from({length:4},(_,i)=>['tyrian'+(i+1)+'.lvl','levels'+(i+1)+'.dat','cubetxt'+(i+1)+'.dat']).flat()];
function zip(names,{deflate=true}={}){
 const locals=[],central=[];let off=0;
 for(const n of names){
  const name=Buffer.from(n),data=Buffer.from('synthetic '+n),compressed=deflate?deflateRawSync(data):data,crc=crc32(data),method=deflate?8:0;
  const l=Buffer.alloc(30);l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt16LE(method,8);l.writeUInt32LE(crc,14);l.writeUInt32LE(compressed.length,18);l.writeUInt32LE(data.length,22);l.writeUInt16LE(name.length,26);
  const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(method,10);c.writeUInt32LE(crc,16);c.writeUInt32LE(compressed.length,20);c.writeUInt32LE(data.length,24);c.writeUInt16LE(name.length,28);c.writeUInt32LE(off,42);
  locals.push(l,name,compressed);central.push(c,name);off+=l.length+name.length+compressed.length;
 }
 const cd=Buffer.concat(central),e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50);e.writeUInt16LE(names.length,8);e.writeUInt16LE(names.length,10);e.writeUInt32LE(cd.length,12);e.writeUInt32LE(off,16);
 return new Uint8Array(Buffer.concat([...locals,cd,e]));
}
const names=required.map(n=>'TYRIAN21/'+n.toUpperCase());
test('bounded stored and deflated entries, case normalization, no DOS executable or episode five',async()=>{
 for(const deflate of [false,true]){const files=await parseZip(zip([...names,'TYRIAN21/TYRIAN.EXE','TYRIAN21/TYRIAN5.LVL'],{deflate}));assert.equal(files.size,required.length);assert.equal(files.has('tyrian.exe'),false);assert.equal(files.has('tyrian5.lvl'),false);assert.ok(files.get('tyrian1.lvl').length>0)}
});
test('reject traversal, duplicate case, missing file, mixed runtime roots',async()=>{
 for(const bad of [[...names,'../bad.dat'],[...names,'TYRIAN21/tyrian1.lvl'],names.slice(1),[...names,'other/newsh1.shp']])await assert.rejects(parseZip(zip(bad)));
});
test('reject malformed ZIP and corrupted payload',async()=>{
 await assert.rejects(parseZip(new Uint8Array(64)));
 const b=zip(names,{deflate:false});b[30+Buffer.byteLength(names[0])]^=1;await assert.rejects(parseZip(b),/integrity/);
});
test('production import rejects synthetic content regardless of valid ZIP structure',async()=>{
 assert.match(ORIGINAL_SHA256,/^[a-f0-9]{64}$/);await assert.rejects(importOriginal(new Blob([zip(names)])),/SHA-256/);
});

test('original DOS punctuation is allowed only in exact resource leaf names',async()=>{
 const special=['newsh#.shp','newsh^.shp','newsh~.shp','shapes).dat'];
 const files=await parseZip(zip([...names,...special.map(n=>'TYRIAN21/'+n.toUpperCase())]));
 for(const n of special)assert.ok(files.has(n),n);
 for(const bad of ['TYRIAN21/newsh#.exe','TYRIAN21/newsh%.shp','TYRIAN21/newsh#.shp/other.dat','TYRIAN21/../newsh#.shp','TYRIAN21\\newsh#.shp'])await assert.rejects(parseZip(zip([...names,bad])),/unsafe ZIP path/);
});

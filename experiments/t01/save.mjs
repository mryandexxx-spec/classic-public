// SPDX-License-Identifier: GPL-2.0-or-later
import {ORIGINAL_SHA256,sha256} from './import.mjs';
export const SAVE_DIR='/classic-tyrian21-classic-v1';
export const SAVE_BYTES=2502;
export const SAVE_DB='classic-tyrian21-classic-checkpoints-v1';
const names=['tyrian.sav','tyrian.cfg','opentyrian.cfg'];
const check=(v,m)=>{if(!v)throw Error(m)};
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const encode=bytes=>btoa(String.fromCharCode(...bytes));
function decode(value,limit){
  check(typeof value==='string'&&value.length<=Math.ceil(limit/3)*4&&/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value),'invalid base64');
  const bytes=Uint8Array.from(atob(value),c=>c.charCodeAt(0));
  check(bytes.length<=limit&&encode(bytes)===value,'noncanonical or oversized base64');
  return bytes;
}
export function normalizeFiles(files){
  check(plain(files),'invalid checkpoint files');
  const out={};
  for(const key of Object.keys(files)){
    check(names.includes(key),'unknown checkpoint path');
    const bytes=files[key];
    check(bytes instanceof Uint8Array,'invalid checkpoint bytes');
    check(key==='tyrian.sav'?bytes.length===SAVE_BYTES:key==='tyrian.cfg'?bytes.length===28:bytes.length>0&&bytes.length<=16384,'invalid native file size: '+key);
    out[key]=bytes.slice();
  }
  return out;
}
async function pack(files){
  const normalized=normalizeFiles(files), encoded={};
  for(const name of names)if(normalized[name])encoded[name]=encode(normalized[name]);
  return {files:encoded,digest:await sha256(new TextEncoder().encode(JSON.stringify(encoded)))};
}
async function unpack(snapshot){
  check(plain(snapshot)&&plain(snapshot.files)&&typeof snapshot.digest==='string','invalid stored checkpoint');
  check(/^[a-f0-9]{64}$/.test(snapshot.digest),'invalid checkpoint digest');
  const files={};
  for(const name of Object.keys(snapshot.files)){
    check(names.includes(name),'unknown stored path');
    files[name]=decode(snapshot.files[name],name==='tyrian.sav'?SAVE_BYTES:name==='tyrian.cfg'?28:16384);
  }
  const normalized=normalizeFiles(files);
  check((await pack(normalized)).digest===snapshot.digest,'checkpoint checksum mismatch');
  return normalized;
}
export async function encodeBackup(bytes){
  const {files,digest}=await pack({'tyrian.sav':bytes});
  return JSON.stringify({schema:1,game:'tyrian21',edition:'classic',dataSHA256:ORIGINAL_SHA256,files,digest});
}
export async function decodeBackup(raw){
  check(typeof raw==='string'&&raw.length<=10000,'backup size limit');
  const x=JSON.parse(raw);
  check(plain(x)&&Object.keys(x).sort().join(',')==='dataSHA256,digest,edition,files,game,schema'&&x.schema===1&&x.game==='tyrian21'&&x.edition==='classic'&&x.dataSHA256===ORIGINAL_SHA256,'incompatible backup');
  check(plain(x.files)&&Object.keys(x.files).join(',')==='tyrian.sav','backup must contain native progress only');
  return (await unpack(x))['tyrian.sav'];
}
async function openDB(){
  return new Promise((ok,no)=>{
    const req=indexedDB.open(SAVE_DB,1);let ended=false;
    const t=setTimeout(()=>{ended=true;no(Error('checkpoint database timeout'))},5000);
    req.onupgradeneeded=()=>req.result.createObjectStore('state');
    req.onerror=()=>{clearTimeout(t);ended=true;no(req.error)};
    req.onsuccess=()=>{clearTimeout(t);if(ended){req.result.close();return}ended=true;ok(req.result)};
  });
}
function txResult(db,mode,fn){
  return new Promise((ok,no)=>{
    const tx=db.transaction('state',mode);let value,reason;
    const t=setTimeout(()=>{reason=Error('checkpoint transaction timeout');try{tx.abort()}catch{}no(reason)},5000);
    tx.oncomplete=()=>{clearTimeout(t);ok(value)};
    tx.onabort=tx.onerror=()=>{clearTimeout(t);no(reason||tx.error||Error('checkpoint transaction failed'))};
    const abort=e=>{reason=e;try{tx.abort()}catch{}};
    try{fn(tx.objectStore('state'),v=>value=v,abort)}catch(e){abort(e)}
  });
}
export async function readCheckpoints(){
  const db=await openDB();let record;
  try{record=await txResult(db,'readonly',(s,done)=>{const r=s.get('checkpoint');r.onsuccess=()=>done(r.result)})}finally{db.close()}
  if(!record)return {revision:0,files:{},previous:null,digest:null};
  check(record.schema===1&&Number.isSafeInteger(record.revision)&&record.revision>0,'checkpoint schema mismatch');
  return {revision:record.revision,files:await unpack(record.active),digest:record.active.digest,previous:record.previous?await unpack(record.previous):null};
}
// Active and previous commit in ONE transaction. Reject a stale writer;
// a second tab cannot silently replace a newer checkpoint.
export async function commitCheckpoint(files,expectedRevision){
  const next=await pack(files), db=await openDB();
  try{return await txResult(db,'readwrite',(s,done,abort)=>{
    const r=s.get('checkpoint');
    r.onsuccess=()=>{
      const old=r.result,rev=old?.revision||0;
      if(rev!==expectedRevision){abort(Error('checkpoint changed in another session; reopen before saving'));return}
      if(old&&old.active.digest===next.digest){done({revision:rev,digest:next.digest,changed:false});return}
      const record={schema:1,revision:rev+1,active:next,previous:old?.active||null};
      s.put(record,'checkpoint');done({revision:record.revision,digest:next.digest,changed:true});
    };
  })}finally{db.close()}
}
export function readNative(fs){
  const out={};
  for(const name of names){const path=SAVE_DIR+'/'+name;if(fs.analyzePath(path).exists)out[name]=fs.readFile(path)}
  return normalizeFiles(out);
}
export function writeNative(fs,files){
  const checked=normalizeFiles(files);
  if(!fs.analyzePath(SAVE_DIR).exists)fs.mkdir(SAVE_DIR);
  for(const name of names){const path=SAVE_DIR+'/'+name;if(checked[name])fs.writeFile(path,checked[name]);else if(fs.analyzePath(path).exists)fs.unlink(path)}
}

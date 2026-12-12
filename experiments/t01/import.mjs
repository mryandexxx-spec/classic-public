// SPDX-License-Identifier: GPL-2.0-or-later
// User-owned freeware data, no upload. Exact archive pin from the official
// upstream-linked download, cross-checked against Grab3D's published manifest.
// The digest is an integrity pin, not a grant of redistribution rights.
export const ORIGINAL_URL='https://camanis.net/tyrian/tyrian21.zip';
export const ORIGINAL_SHA256='7790d09a2a3addcd33c66ef063d5900eb81cc9c342f4807eb8356364dd1d9277';
const MiB=1024*1024, MAX_ZIP=16*MiB, MAX_ENTRY=16*MiB, MAX_TOTAL=64*MiB, MAX_FILES=256;
const DB='classic-tyrian21-original-v1',STORE='archives',KEY='active';
const requireOk=(v,msg)=>{if(!v)throw Error(msg)};
const crcTable=Uint32Array.from({length:256},(_,i)=>{let n=i;for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
export function crc32(bytes){let n=0xffffffff;for(const b of bytes)n=crcTable[(n^b)&255]^(n>>>8);return (n^0xffffffff)>>>0}
export async function sha256(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')}
// The pinned DOS release uses literal punctuation in four resource names.
// Admit exactly those leaf names; do not broaden directory or path syntax.
const dosNames=new Set(['newsh#.shp','newsh^.shp','newsh~.shp','shapes).dat']);
const allowed=/^(?:cubetxt[1-4]\.dat|levels[1-4]\.dat|tyrian[1-4]\.lvl|demo\.[1-5]|newsh[a-z0-9]+\.shp|shapes[a-z0-9]+\.dat|estsc\.shp|tshp2\.pcx|music\.mus|palette\.dat|tyrend\.anm|tyrian\.(?:cdt|hdt|pic|shp|snd)|tyrianc\.shp|voicesc?\.snd)$/;
const required=['palette.dat','tyrian.shp','tyrian.hdt','tyrian.pic','music.mus','tyrian.snd','voices.snd','demo.1',...Array.from({length:4},(_,i)=>['tyrian'+(i+1)+'.lvl','levels'+(i+1)+'.dat','cubetxt'+(i+1)+'.dat']).flat()];
async function inflateBounded(input,expected){
  const reader=new Blob([input]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const out=new Uint8Array(expected);let pos=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;requireOk(pos+value.length<=expected,'ZIP output exceeds declared size');out.set(value,pos);pos+=value.length}requireOk(pos===expected,'ZIP output size mismatch');return out}
  finally{try{await reader.cancel()}catch{}}
}
// Generic bounded parser is exported for synthetic negative fixtures.
// Production callers MUST use importOriginal (fixed digest).
export async function parseZip(bytes){
  requireOk(bytes instanceof Uint8Array&&bytes.length>=22&&bytes.length<=MAX_ZIP,'ZIP size outside limit');
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u16=o=>v.getUint16(o,true),u32=o=>v.getUint32(o,true);
  let e=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){e=i;break}
  requireOk(e>=0,'ZIP directory missing');
  requireOk(u16(e+4)===0&&u16(e+6)===0&&u16(e+8)===u16(e+10),'multi-disk ZIP unsupported');
  const count=u16(e+10),cdSize=u32(e+12),cdOffset=u32(e+16);
  requireOk(count>0&&count<=MAX_FILES&&cdOffset+cdSize===e,'ZIP directory limits');
  const decode=(off,len)=>{const a=bytes.subarray(off,off+len);requireOk(a.length===len&&a.every(c=>c>=32&&c<=126),'ZIP non-ASCII path');return String.fromCharCode(...a)};
  const entries=[],seen=new Set(),ranges=[];let total=0,p=cdOffset;
  for(let i=0;i<count;i++){
    requireOk(p+46<=e&&u32(p)===0x02014b50,'ZIP central header invalid');
    const flags=u16(p+8),method=u16(p+10),crc=u32(p+16),compressed=u32(p+20),size=u32(p+24),nl=u16(p+28),xl=u16(p+30),cl=u16(p+32),disk=u16(p+34),attr=u32(p+38),loc=u32(p+42),next=p+46+nl+xl+cl;
    requireOk(next<=e&&nl>0&&nl<=160&&disk===0&&!(flags&~0x080e)&&(method===0||method===8),'unsupported ZIP entry');
    requireOk(size<=MAX_ENTRY&&compressed<=MAX_ZIP&&size!==0xffffffff&&compressed!==0xffffffff,'ZIP entry size limit');
    total+=size;requireOk(total<=MAX_TOTAL,'ZIP total output limit');
    const name=decode(p+46,nl).toLowerCase(),dir=name.endsWith('/'),parts=(dir?name.slice(0,-1):name).split('/');
    requireOk(parts.length<=4&&parts.every((x,j)=>((/^[a-z0-9][a-z0-9_. -]*$/.test(x)&&x!=='.'&&x!=='..'&&!x.endsWith('.')&&!x.endsWith(' '))||(!dir&&j===parts.length-1&&dosNames.has(x)))),'unsafe ZIP path');
    requireOk(!seen.has(name),'duplicate ZIP path');seen.add(name);
    requireOk(((attr>>>16)&0xf000)!==0xa000,'ZIP symlink forbidden');
    requireOk(!dir||size===0,'invalid ZIP directory');
    requireOk(loc+30<=cdOffset&&u32(loc)===0x04034b50,'invalid ZIP local header');
    const ln=u16(loc+26),lx=u16(loc+28),start=loc+30+ln+lx,end=start+compressed;
    requireOk(start<=cdOffset&&end<=cdOffset&&ln===nl&&u16(loc+6)===flags&&u16(loc+8)===method&&decode(loc+30,ln).toLowerCase()===name,'ZIP local header mismatch');
    if(!(flags&8))requireOk(u32(loc+14)===crc&&u32(loc+18)===compressed&&u32(loc+22)===size,'ZIP local size/CRC mismatch');
    ranges.push([loc,end]);entries.push({name,dir,parts,method,crc,size,start,end});p=next;
  }
  requireOk(p===e,'ZIP directory length mismatch');ranges.sort((a,b)=>a[0]-b[0]);for(let i=1;i<ranges.length;i++)requireOk(ranges[i-1][1]<=ranges[i][0],'overlapping ZIP entries');
  const out=new Map();let parent=null;
  for(const entry of entries){
    const base=entry.parts.at(-1);
    if(entry.dir||(!allowed.test(base)&&!dosNames.has(base)))continue;
    const prefix=entry.parts.slice(0,-1).join('/');
    if(parent===null)parent=prefix;
    requireOk(prefix===parent&&!out.has(base)&&entry.size>0,'ambiguous or empty game data');
    const payload=bytes.subarray(entry.start,entry.end);
    const data=entry.method===0?payload.slice():await inflateBounded(payload,entry.size);
    requireOk(data.length===entry.size&&crc32(data)===entry.crc,'ZIP entry integrity failure: '+base);
    out.set(base,data);
  }
  for(const name of required)requireOk(out.has(name),'required original file missing: '+name);
  return out;
}
export async function importOriginal(blob){
  requireOk(blob instanceof Blob&&blob.size>=22&&blob.size<=MAX_ZIP,'Select the original Tyrian 2.1 ZIP (size limit 16 MiB)');
  const bytes=new Uint8Array(await blob.arrayBuffer());
  const digest=await sha256(bytes);
  requireOk(digest===ORIGINAL_SHA256,'Archive SHA-256 differs from the verified Tyrian 2.1 release. No files imported.');
  const files=await parseZip(bytes);
  return {digest,files,archive:blob};
}
function openDB(){return new Promise((ok,no)=>{
  const req=indexedDB.open(DB,1);let settled=false;
  const timer=setTimeout(()=>{settled=true;no(Error('storage open timeout'))},5000);
  req.onupgradeneeded=()=>req.result.createObjectStore(STORE);
  req.onerror=()=>{clearTimeout(timer);settled=true;no(req.error)};
  req.onsuccess=()=>{clearTimeout(timer);if(settled){req.result.close();return}settled=true;ok(req.result)};
})}
async function storage(mode,operation){
  const db=await openDB();
  try{return await new Promise((ok,no)=>{
    const tx=db.transaction(STORE,mode),request=operation(tx.objectStore(STORE));
    const timer=setTimeout(()=>{try{tx.abort()}catch{}no(Error('storage transaction timeout'))},5000);
    tx.oncomplete=()=>{clearTimeout(timer);ok(request.result)};
    tx.onabort=tx.onerror=()=>{clearTimeout(timer);no(tx.error||Error('storage transaction failed'))};
  })}finally{db.close()}
}
export async function persistOriginal(validated){
  requireOk(validated.digest===ORIGINAL_SHA256&&validated.archive instanceof Blob,'not a validated archive');
  await storage('readwrite',s=>s.put({schema:1,digest:validated.digest,archive:validated.archive},KEY));
}
export async function restoreOriginal(){
  const item=await storage('readonly',s=>s.get(KEY));if(!item)return null;
  requireOk(item.schema===1&&item.digest===ORIGINAL_SHA256,'stored archive version mismatch');
  return importOriginal(item.archive);
}

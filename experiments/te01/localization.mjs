// SPDX-License-Identifier: GPL-2.0-or-later
// Local text packs for the exact imported Tyrian 2.1 release. No original
// texts or translations are bundled, sent to a service, or put in reports.
export const ARCHIVE_SHA='7790d09a2a3addcd33c66ef063d5900eb81cc9c342f4807eb8356364dd1d9277';
export const PACK_KEY='classic-tyrian21-enhanced-ru-text-v1', MAX_PACK=1024*1024;
const UPPER='АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯЁ';
const LOWER='абвгдежзийклмнопрстуфхцчшщъыьэюяё';
const codes=[...Array.from({length:33},(_,i)=>192+i),...Array.from({length:23},(_,i)=>169+i),...Array.from({length:10},(_,i)=>225+i)];
const letters=new Map(Array.from(UPPER+LOWER,(c,i)=>[c,codes[i]]));
const kinds=new Set(['hdt','cube','story','item','level','credits']);
const limits={hdt:255,cube:255,story:60,item:30,level:9,credits:65};
// Original script inventory and secret input tokens are not localizable.
const secretCodes=new Set(['STEALTH','STORMWIND','TECHNO','ENEMY','WEIRD','UNKNOWN','NORTSHIPZ','DESTRUCT','ENGAGE']);
const itemRecord=s=>/^\s*(?:Ship|WeapF|WeapR|Power|Engine|Opt1|Opt2|Armor|Shield)\s*(?:\d+\s*)*$/.test(s);
const requireOk=(v,msg)=>{if(!v)throw Error(msg)};
const hex=a=>Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');
const bytes=h=>Uint8Array.from(h.match(/../g)||[],x=>parseInt(x,16));
const ascii=a=>String.fromCharCode(...a);
const key=(kind,source)=>kind+':'+source;
export function encodeRussian(text){
  requireOk(typeof text==='string'&&text.length>0&&text.length<=255,'Недопустимая длина текста');
  const normalized=text.normalize('NFC').replace(/[«»“”]/g,'"').replace(/[’‘]/g,"'").replace(/[—–]/g,'-').replace(/…/g,'...').replace(/\u00a0/g,' ');
  const out=[];
  for(const c of normalized){
    if(letters.has(c)){out.push(letters.get(c));continue}
    const n=c.charCodeAt(0);
    requireOk(n>=32&&n<=126,'Неподдерживаемый символ перевода');
    out.push(n);
  }
  return Uint8Array.from(out);
}
// Resource strings are displayed as text, not printf format strings. Preserve
// literal percentages independently and recognize explicit compact directives;
// the natural prose "% of" / "% increase" is not a formatting instruction.
function formatTokens(s){
  const count=(s.match(/%/g)||[]).length;
  return count+':'+(s.match(/~|%%|%[-+#0]*\d*(?:\.\d+)?[hlLzjt]*[diuoxXfFeEgGaAcspn]/g)||[]).join('\n');
}
function readPack(raw){
  requireOk(typeof raw==='string'&&raw.length<=MAX_PACK&&new TextEncoder().encode(raw).length<=MAX_PACK,'Пакет перевода слишком большой');
  return JSON.parse(raw);
}
export async function catalogueOrderSHA256(catalogue){
  requireOk(catalogue?.archiveSha256===ARCHIVE_SHA&&Array.isArray(catalogue.entries),'Нет подтверждённого каталога оригинала');
  const bytes=new TextEncoder().encode(catalogue.entries.map(e=>key(e.kind,e.source)).join('\n'));
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
}
// Schema 2 carries only translated strings in exact archive-catalogue order.
// It must be resolved against the locally verified original; no source prose,
// executable code, external URL or original data is accepted from the pack.
export async function parseLocalLanguagePack(raw,catalogue){
  const p=readPack(raw);
  requireOk(catalogue?.archiveSha256===ARCHIVE_SHA&&Array.isArray(catalogue.entries),'Нет подтверждённого каталога оригинала');
  if(p?.schema===1)return parseLanguagePack(raw,catalogue);
  requireOk(p?.schema===2&&p.locale==='ru'&&p.archiveSha256===ARCHIVE_SHA&&Array.isArray(p.translations)&&p.translations.length===catalogue.entries.length&&p.translations.length<=12000,'Пакет не соответствует каталогу Tyrian 2.1');
  requireOk(typeof p.catalogueOrderSHA256==='string'&&/^[0-9a-f]{64}$/.test(p.catalogueOrderSHA256)&&p.catalogueOrderSHA256===await catalogueOrderSHA256(catalogue),'Неверный порядок текстов оригинала');
  requireOk(p.translations.every(s=>typeof s==='string'&&s.trim().length>0),'Пропущена строка полного перевода');
  return validateEntries(catalogue.entries.map((e,i)=>({kind:e.kind,source:e.source,translation:p.translations[i]})),catalogue);
}
export function parseLanguagePack(raw,catalogue=null){
  const p=readPack(raw);
  requireOk(p?.schema===1&&p.archiveSha256===ARCHIVE_SHA&&Array.isArray(p.entries)&&p.entries.length<=12000,'Пакет не для Tyrian 2.1');
  return validateEntries(p.entries,catalogue);
}
function validateEntries(entries,catalogue){
  const map=new Map(),seen=new Set(),allowed=catalogue?new Map(catalogue.entries.map(e=>[key(e.kind,e.source),e])):null;
  for(const e of entries){
    requireOk(e&&kinds.has(e.kind)&&typeof e.source==='string'&&/^(?:[0-9a-f]{2}){1,255}$/.test(e.source)&&typeof e.translation==='string','Некорректная запись перевода');
    const original=ascii(bytes(e.source));
    requireOk(!(e.kind==='hdt'&&secretCodes.has(original))&&!(e.kind==='story'&&itemRecord(original))&&!(e.kind==='credits'&&original==='.'),'Служебная запись не переводится');
    if(e.kind==='credits'&&e.translation)requireOk(e.translation[0]===original[0],'Изменена цветовая метка титров');
    const k=key(e.kind,e.source);
    requireOk(!seen.has(k)&&(!allowed||allowed.has(k)),'Повтор или неизвестный исходный текст');seen.add(k);
    if(!e.translation)continue;
    const enc=encodeRussian(e.translation),limit=Math.min(limits[e.kind],allowed?.get(k)?.maxBytes??255);
    requireOk(enc.length<=limit,'Перевод не помещается в исходное поле');
    requireOk(formatTokens(ascii(bytes(e.source)))===formatTokens(e.translation),'Изменены управляющие обозначения текста');
    map.set(k,{encoded:enc,text:e.translation});
  }
  return map;
}
// The original reader uses an encrypted Pascal string, with a byte count and
// a backwards XOR recurrence. Read only the verified local archive.
const CRYPT=[204,129,63,255,71,19,25,62,1,99];
export function pascalRecord(data,pos,end=data.length){
  requireOk(data instanceof Uint8Array&&Number.isInteger(pos)&&pos>=0&&pos<end&&end<=data.length,'Граница текстовой записи');
  const n=data[pos],next=pos+1+n;
  requireOk(next<=end,'Неполная текстовая запись');
  const value=data.slice(pos+1,next);
  for(let i=n-1;i>=0;i--){value[i]^=CRYPT[i%10];if(i>0)value[i]^=value[i-1]}
  return {value,next};
}
const groups=[
 ['help',39,230],['planet',21,15],['misc',68,41],['miscB',5,10],['key',11,17],
 ['title',7,20],['events',9,30],['topics',6,20],['menuHelp',34,65],['hangar',7,17],
 ['upgrade',9,17],['options',8,17],['pause',6,20],['detail',6,12],['speed',5,12],
 ['episode',6,30],['difficulty',7,20],['mode',5,25],['twoPlayer',6,17],
 ['devices',3,12],['network',4,21],['netMenu',4,17],['highScore',11,20],
 ['netOptions',6,17],['joystick',7,17],['joyButtons',5,20],['superShips',11,25],
 ['special',9,9],['destructHelp',25,21],['destructWeapons',17,16],['destructModes',5,12],
 ['shipInfo',26,255],['superMenu',5,17]
];
function allRecords(data){
  const out=[];
  for(let pos=0;pos<data.length;){
    const r=pascalRecord(data,pos);out.push({offset:pos,value:r.value});pos=r.next;
    requireOk(out.length<=20000,'Слишком много текстовых записей');
  }
  return out;
}
export function buildCatalogue(files){
  requireOk(files instanceof Map,'Оригинал не загружен');
  const entries=new Map(),counts={hdt:0,cube:0,story:0,item:0,level:0,credits:0},inventory={hdt:0,cubes:0,levels:0,itemTables:0,credits:0,secretCodes:0,scriptRows:0,creditSentinels:0};let unclassified=0;
  function add(kind,value,ref,maxBytes){
    if(!value.length||!ascii(value).trim())return;
    const source=hex(value),k=key(kind,source);
    let e=entries.get(k);
    if(!e){e={kind,source,sourceText:ascii(value),translation:'',maxBytes,refs:[]};entries.set(k,e);counts[kind]++}
    e.maxBytes=Math.min(e.maxBytes,maxBytes);e.refs.push(ref);
  }
  const file=name=>{const a=files.get(name);requireOk(a instanceof Uint8Array&&a.length>0,'Нет '+name);return a};
  const hdt=file('tyrian.hdt'),dv=new DataView(hdt.buffer,hdt.byteOffset,hdt.byteLength);
  const items=dv.getInt32(0,true);
  requireOk(items>=4&&items<=hdt.length,'Граница tyrian.hdt');
  let pos=4;
  for(let g=0;g<groups.length;g++){
    const [group,count,cap]=groups[g];
    pos=pascalRecord(hdt,pos,items).next;
    for(let i=0;i<count;i++){
      const r=pascalRecord(hdt,pos,items);pos=r.next;
      requireOk(r.value.length<=cap,'Ёмкость исходной таблицы '+group);
      if(group==='special'){inventory.secretCodes++;continue}
      add('hdt',r.value,'tyrian.hdt:'+group+':'+i,cap);inventory.hdt++;
    }
    if(g<groups.length-1)pos=pascalRecord(hdt,pos,items).next;
  }
  for(let ep=1;ep<=4;ep++){
    const name='cubetxt'+ep+'.dat',records=allRecords(file(name));
    let cube=0,field=0;
    for(const r of records){
      if(r.value[0]===42){cube++;field=0;continue}
      if(!cube)continue;
      const cap=field===0?80:field===1?12:255;
      add('cube',r.value,name+':'+cube+':'+field,cap);field++;inventory.cubes++;
    }
    const lname='levels'+ep+'.dat',script=allRecords(file(lname));
    let mode='',remainingHints=0;
    for(const r of script){
      const a=r.value,s=ascii(a);
      if(s.startsWith('*')){mode='';continue}
      if(s.startsWith(']')){
        mode=s[1]==='W'?'W':s[1]==='Q'?'Q':'';remainingHints=mode==='Q'?9:0;
        if(s[1]==='L'&&a.length>=22)add('level',a.slice(13,22),lname+':'+r.offset+':level',9);
        continue;
      }
      if(s.startsWith('#')){if(mode==='W'||mode==='Q'&&--remainingHints===0)mode='';continue}
      if(mode==='W'||mode==='Q'){add('story',a,lname+':'+r.offset,60);inventory.levels++}
      else if(itemRecord(s))inventory.scriptRows++;
      else if(s.trim()&&/[A-Za-z]/.test(s))unclassified++;
    }
  }
  // Exact pinned binary item layout from JE_loadItemDat; only the names
  // are read into the local catalogue. No item or level bytes are modified.
  function itemNames(a,offset,label){
    let p=offset+14+781*80;
    const tables=[['weapon',43,82],['special',47,37],['generator',7,37],['ship',14,41],['option',31,86],['shield',11,37]];
    for(const [kind,count,recordSize] of tables)for(let i=0;i<count;i++,p+=recordSize){
      requireOk(p>=0&&p+recordSize<=a.length,'Граница таблицы предметов');
      const n=Math.min(a[p],30),raw=a.slice(p+1,p+1+n);
      add('item',raw,label+':'+kind+':'+i,30);inventory.itemTables++;
    }
  }
  itemNames(hdt,items,'tyrian.hdt');
  const lvl=file('tyrian4.lvl'),lv=new DataView(lvl.buffer,lvl.byteOffset,lvl.byteLength),n=lv.getUint16(0,true);
  requireOk(n>0&&2+n*4<=lvl.length,'Граница таблицы уровней');
  itemNames(lvl,lv.getInt32(2+(n-1)*4,true),'tyrian4.lvl');
  for(const [i,r] of allRecords(file('tyrian.cdt')).entries()){
    inventory.credits++;
    if(ascii(r.value)==='.') {inventory.creditSentinels++;continue}
    add('credits',r.value,'tyrian.cdt:'+i,65);
  }
  return {schema:1,archiveSha256:ARCHIVE_SHA,entries:[...entries.values()],counts,inventory,unclassified};
}
export function createLocalizer({report,storage,lock,unlock,canEdit}){
  const $=id=>document.getElementById(id);
  let map=new Map(),catalogue=null,raw=null,nameAliases=new Map();
  const stats=report.localization={catalogue:null,packEntries:0,matched:0,hits:{},misses:{},rejects:0,corpusComplete:false,packSchema:null};
  const paint=()=>{
    nameAliases=new Map();
    for(const [k,v] of map)if(k.startsWith('item:')){
      const name=ascii(bytes(k.slice(5))).trim(),previous=nameAliases.get(name);
      if(previous===undefined)nameAliases.set(name,v.text);
      else if(previous!==v.text)nameAliases.set(name,null);
    }
    stats.packEntries=map.size;
    stats.matched=catalogue?catalogue.entries.filter(e=>map.has(key(e.kind,e.source))).length:0;
    stats.corpusComplete=!!catalogue&&stats.matched===catalogue.entries.length&&catalogue.unclassified===0;
    $('localeStatus').textContent=stats.packError?'Перевод не загружен: '+stats.packError:
      stats.corpusComplete?'Русский текстовый пакет установлен: '+stats.matched+' записей.':
      map.size?'Локальный перевод: '+stats.matched+' / '+(catalogue?.entries.length??'?')+' записей. Остальное — оригинал.':
      'Перевод сюжетных текстов не установлен. Оригинальные описания сохранены.';
    $('localeExport').disabled=!catalogue;
  };
  try{raw=storage.getItem(PACK_KEY)}catch{raw=null;stats.rejects++}
  async function setOriginal(data){
    catalogue=null;map=new Map();stats.catalogue=null;stats.packSchema=null;
    delete stats.catalogueError;delete stats.packError;
    try{
      requireOk(data.digest===ARCHIVE_SHA,'Не тот оригинал');
      const next=buildCatalogue(data.files),order=await catalogueOrderSHA256(next);
      catalogue=next;
      stats.catalogue={counts:next.counts,inventory:next.inventory,entries:next.entries.length,unclassified:next.unclassified,orderSHA256:order};
    }catch(e){stats.catalogueError=String(e.message);stats.rejects++}
    if(raw&&catalogue){
      try{map=await parseLocalLanguagePack(raw,catalogue);stats.packSchema=JSON.parse(raw).schema}
      catch(e){stats.packError=String(e.message);stats.rejects++}
    }
    paint();
  }
  $('localeInput').onchange=async e=>{
    const f=e.target.files[0];if(!f||!canEdit()||!lock()){e.target.value='';return}
    try{
      requireOk(catalogue&&f.size<=MAX_PACK,'Нет подтверждённого каталога или пакет слишком большой');
      const nextRaw=await f.text(),next=await parseLocalLanguagePack(nextRaw,catalogue),schema=JSON.parse(nextRaw).schema;
      // Commit only after full validation; failure retains the old valid pack.
      storage.setItem(PACK_KEY,nextRaw);raw=nextRaw;map=next;stats.packSchema=schema;delete stats.packError;paint();
    }catch(err){stats.rejects++;$('localeStatus').textContent='Перевод отклонён: '+err.message}
    finally{e.target.value='';unlock()}
  };
  $('localeExport').onclick=()=>{
    if(!catalogue||!canEdit())return;
    const out={...catalogue,entries:catalogue.entries.map(e=>({...e,translation:map.get(key(e.kind,e.source))?.text||''}))};
    const url=URL.createObjectURL(new Blob([JSON.stringify(out,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='tyrian21-local-text-catalogue.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  };
  $('localeReset').onclick=()=>{
    if(!canEdit())return;
    try{storage.removeItem(PACK_KEY);raw=null;map=new Map();stats.packSchema=null;delete stats.packError;paint()}catch{stats.rejects++}
  };
  paint();
  return {setOriginal,translate(kind,source,capacity){
    const value=map.get(key(kind,hex(source)));
    if(!value){stats.misses[kind]=(stats.misses[kind]||0)+1;return null}
    if(value.encoded.length>=capacity){stats.rejects++;return null}
    stats.hits[kind]=(stats.hits[kind]||0)+1;return value.encoded;
  },translateName(name){
    if(typeof name!=='string'||Array.from(name).some(c=>c.charCodeAt(0)>255))return name;
    return map.get(key('item',hex(Uint8Array.from(name,c=>c.charCodeAt(0)))))?.text||nameAliases.get(name.trim())||name;
  },reject(){stats.rejects++}};
}

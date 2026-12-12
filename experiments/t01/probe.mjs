// SPDX-License-Identifier: GPL-2.0-or-later
const assert=(ok,message)=>{if(!ok)throw new Error(message)};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const output=document.getElementById('report');
const lines=[];
const report={status:'RUNNING',build:'T01A'};
globalThis.t01Report=report;
try{
  const m=await globalThis.createT01Engine({
    noInitialRun:true,canvas:document.getElementById('engine-canvas'),
    print:s=>lines.push(String(s)),printErr:s=>lines.push(String(s)),
    locateFile:p=>new URL(p,location.href).href
  });
  assert(m.HEAPU8.byteLength>=64*1024*1024,'initial WASM memory');
  report.initialMemory=m.HEAPU8.byteLength;
  if(typeof m._classic_relink_marker==='function'){report.relinkMarker=m._classic_relink_marker();assert(report.relinkMarker===2402,'modified OPL marker mismatch')}
  assert(m._t01_render()===1,'engine render failed');
  const ptr=m._t01_frame(), frame=m.HEAPU8.slice(ptr,ptr+320*200);
  assert(frame.length===64000,'bad frame length');
  const image=new ImageData(320,200);
  let checksum=0;
  for(let y=0;y<200;y++)for(let x=0;x<320;x++){
    let expected=0;
    if(x>=10&&x<=30&&y>=10&&y<=30&&(x===10||x===30||y===10||y===30))expected=7;
    if(x>=50&&x<=59&&y>=40&&y<=49)expected=11;
    if(x===159&&y===99)expected=15;
    const i=y*320+x;
    assert(frame[i]===expected,'engine framebuffer mismatch '+x+','+y);
    checksum+=frame[i];
    image.data[i*4]=frame[i]*16;image.data[i*4+1]=frame[i]*8;
    image.data[i*4+2]=frame[i]*4;image.data[i*4+3]=255;
  }
  const ctx=document.getElementById('canvas').getContext('2d',{willReadFrequently:true});
  ctx.putImageData(image,0,0);
  assert(ctx.getImageData(159,99,1,1).data[0]===240,'canvas presentation failed');
  report.framebuffer={pixels:frame.length,checksum,canvas:true};
  const rng=m._t01_rng()>>>0;
  assert(rng===3499211612,'engine RNG mismatch');report.rng=rng;
  assert(m._t01_input()===1,'SDL virtual pad input/release failed');report.input='PASS';
  const FS=m.FS;
  if(!FS.analyzePath('/data').exists)FS.mkdir('/data');
  assert(FS.readdir('/data').filter(n=>n!=='.'&&n!=='..').length===0,'unexpected bundled game data');
  // Empty synthetic markers prove existence detection, not level validity.
  FS.writeFile('/data/tyrian1.lvl',new Uint8Array(0));
  FS.writeFile('/data/tyrian4.lvl',new Uint8Array(0));
  const mask=m._t01_episode_mask();
  assert(mask===9,'engine episode presence mismatch: '+mask);
  FS.unlink('/data/tyrian1.lvl');FS.unlink('/data/tyrian4.lvl');
  assert(m._t01_episode_mask()===0,'missing data must not report episodes');
  report.syntheticEpisodes=mask;report.missingData='PASS';
  // Real engine entry point. Help exits before graphics/data initialization.
  try{await Promise.resolve(m.callMain(['--help']))}
  catch(e){if(!(e&&e.name==='ExitStatus'&&e.status===0)&&e!=='unwind')throw e}
  const deadline=Date.now()+10000;
  while(Date.now()<deadline&&!lines.some(l=>l.includes('--data=DIR')))await delay(100);
  assert(lines.some(l=>l.includes('Welcome to...')&&l.includes('OpenTyrian')),'engine main banner missing');
  assert(lines.some(l=>l.includes('Usage:'))&&lines.some(l=>l.includes('--data=DIR')),'actual engine help missing');
  report.mainHelp='PASS';report.status='PASS';report.logs=lines.slice(-20);
}catch(e){report.status='FAIL';report.error=String(e?.stack||e);report.logs=lines.slice(-20)}
output.textContent=JSON.stringify(report,null,2);

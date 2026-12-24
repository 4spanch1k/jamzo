// Record actual Chromium compositor frames and the same graph feeding the speakers.
// No clock overrides, replay injection, substituted sounds, or interpolated frames.
import {chromium} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {mkdir, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
const origin=new URL(process.env.HOST_URL||'http://127.0.0.1:3001');
if(!['localhost','127.0.0.1','[::1]'].includes(origin.hostname)) throw Error('Use a local production server');
const out=resolve(process.env.OUT||'test-results/v7-audio'); await mkdir(join(out,'frames'),{recursive:true});
const b=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:process.env.SOFTWARE==='1'?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
try{
 const dpr=Number(process.env.DPR||1);const p=await b.newPage({viewport:{width:640,height:360},deviceScaleFactor:dpr});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{
  let node, start, recorder, meter;const chunks=[],telemetry=[];let last=-1;
  window.addEventListener('jamzo-audio-frame',({detail})=>{const c=detail.cars[0];if(!c||Math.abs(last-c.seconds)<.02&&!c.finished)return;last=c.seconds;
   telemetry.push({wall:Date.now()/1000,seconds:c.seconds,cars:detail.cars.map(({team,distance,speed,hits,lastBarrier,barrierEntrySpeed,barrierHitAt,turbo})=>({team,distance,speed,hits,lastBarrier,barrierEntrySpeed,barrierHitAt,turbo}))})});const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(target,...args){if(target===this.context.destination){
   node??=this.context.createMediaStreamDestination(); meter??=this.context.createAnalyser();
   connect.call(this,node);connect.call(this,meter);
  }return connect.call(this,target,...args)};
  window.captureAudio={rows:()=>telemetry,
   start(){if(!node) throw Error('Live audio not connected');recorder=new MediaRecorder(node.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:128000});
    recorder.ondataavailable=e=>chunks.push(e.data);start=Date.now()/1000;recorder.start(500);return start},
   async stop(){const done=new Promise(ok=>recorder.onstop=ok);recorder.stop();await done;
    const blob=new Blob(chunks,{type:'audio/webm'});return await new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result.split(',')[1]);f.readAsDataURL(blob)})}
  }
 });
 await p.goto(new URL('/rush?lang=en&audioinspect=1',origin).href,{waitUntil:'networkidle'});
 await p.locator('.rush-world-markers i:not([hidden])').nth(3).waitFor({timeout:120000});
 const audio=p.getByRole('button',{name:'Race audio',exact:true});await audio.click();await p.waitForFunction(()=>document.querySelector('.rush-audio')?.getAttribute('aria-pressed')==='true');
 const c=await p.context().newCDPSession(p); const frames=[];c.on('Page.screencastFrame',e=>{frames.push(e);void c.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(()=>{})});
 await c.send('Page.startScreencast',{format:'jpeg',quality:85,everyNthFrame:1});
 const start=await p.evaluate(()=>window.captureAudio.start());
 await p.getByRole('button',{name:'Start race',exact:true}).click();
 await p.locator('.rush-page[data-phase="racing"]').waitFor({timeout:60000});await p.keyboard.press('Space');
 await p.waitForTimeout(2500);await p.keyboard.press('ArrowLeft');await p.waitForTimeout(2000);await p.keyboard.press('ArrowRight');
 if(process.env.FULL==='1')await p.locator('.rush-page[data-phase=finished]').waitFor({timeout:225000});
 else await p.waitForTimeout(5200);
 const end=await p.evaluate(()=>Date.now()/1000); const wav=await p.evaluate(()=>window.captureAudio.stop());await c.send('Page.stopScreencast');
 const rows=await p.evaluate(()=>window.captureAudio.rows());
 await writeFile(join(out,"telemetry.json"),JSON.stringify({start,rows}));
 const source=frames.filter(f=>f.metadata.timestamp>=start&&f.metadata.timestamp<=end);if(source.length<4)throw Error('No compositor frames');
 await writeFile(join(out,'mix.webm'),Buffer.from(wav,'base64'));const lines=[];
 for(let i=0;i<source.length;i++){const name=String(i).padStart(5,'0')+'.jpg';await writeFile(join(out,'frames',name),Buffer.from(source[i].data,'base64'));lines.push("file '"+name+"'",'option framerate 1000','duration '+Math.max(.001,(source[i+1]?.metadata.timestamp??end)-source[i].metadata.timestamp).toFixed(6))}
 lines.push("file '"+String(source.length-1).padStart(5,'0')+".jpg'",'option framerate 1000');
 await writeFile(join(out,'frames','record.ffconcat'),lines.join('\n')+'\n');
 const lead=Math.max(0,source[0].metadata.timestamp-start);
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','concat','-safe','0','-i',join(out,'frames','record.ffconcat'),'-ss',String(lead),'-i',join(out,'mix.webm'),'-map','0:v','-map','1:a','-fps_mode','vfr','-c:v','libx264','-preset','fast','-pix_fmt','yuv420p','-c:a','aac','-b:a','144k','-movflags','+faststart',join(out,'race.mp4')]);
 const report={source:'Live production /rush with normal keyboard input. Compositor capture + simultaneous tap of final WebAudio speaker mix; no overdub.',hardware:await p.evaluate(()=>{const gl=document.querySelector('canvas')?.getContext('webgl2');const e=gl?.getExtension('WEBGL_debug_renderer_info');return e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):null}),viewport:[640,360],deviceScaleFactor:dpr,drawingBuffer:await p.evaluate(()=>{const gl=document.querySelector("canvas")?.getContext("webgl2");return gl?[gl.drawingBufferWidth,gl.drawingBufferHeight]:null}),phase:await p.locator('.rush-page').getAttribute('data-phase'),station:await p.locator('.rush-page').getAttribute('data-station'),wallSeconds:end-start,audioLeadTrim:lead,frames:source.length,telemetrySamples:rows.length,initialGap:source[0].metadata.timestamp-start,tailGap:end-source.at(-1).metadata.timestamp,maxFrameGap:Math.max(...source.slice(1).map((f,i)=>f.metadata.timestamp-source[i].metadata.timestamp)),errors};
 await writeFile(join(out,'frame-times.json'),JSON.stringify(source.map(f=>f.metadata.timestamp-start)));
 await writeFile(join(out,'capture.json'),JSON.stringify(report,null,2));console.log(report);if(errors.length)process.exitCode=1;
}finally{await b.close()}

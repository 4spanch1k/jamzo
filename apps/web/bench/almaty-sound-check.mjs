// Native browser/real production playback modules. Synthetic telemetry deliberately
// isolates gain, peaks and lifecycle; this is not an in-game recording or FPS benchmark.
import {chromium,webkit} from '@playwright/test';import {build} from 'esbuild';
import {createServer} from 'node:http';import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname,sep} from 'node:path';import assert from 'node:assert/strict';
const root=resolve('apps/web/public'), bundle=await build({stdin:{contents:'export * from "./apps/web/src/rush-live-mix"; export * from "./apps/web/src/rush-mix-levels"',resolveDir:process.cwd()},bundle:true,write:false,globalName:'rushProbe',format:'iife'});
const server=createServer(async(req,res)=>{const path=new URL(req.url,"http://localhost").pathname;if(path==="/"){res.setHeader('content-type','text/html');return res.end('<button>Enable sound</button>')}
 if(path==='/probe.js'){res.setHeader('content-type','text/javascript');return res.end(bundle.outputFiles[0].contents)}
 const file=resolve(root,'.'+path);if(!file.startsWith(root+sep)){res.writeHead(400);return res.end()}
 try{res.end(await readFile(file))}catch{res.writeHead(404);res.end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
try{const b=process.env.BROWSER==="webkit"?await webkit.launch({executablePath:process.env.WEBKIT||undefined}):await chromium.launch({executablePath:process.env.CHROMIUM||undefined});try{
 const p=await b.newPage();await p.goto('http://127.0.0.1:'+server.address().port);await p.addScriptTag({url:'/probe.js'});
 await p.evaluate(()=>{document.querySelector('button').onclick=async()=>{try{
  const ctx=new AudioContext();await ctx.resume();
  const responseCounts=new Map();const realFetch=window.fetch;window.fetch=(url,...args)=>{responseCounts.set(String(url),(responseCounts.get(String(url))??0)+1);return realFetch(url,...args)};
  const [banks]=await Promise.all([rushProbe.loadRaceMix(ctx),rushProbe.loadRaceMix(ctx)]);
  const native=AudioNode.prototype.connect;const monitor=ctx.createAnalyser();let sink=0,created=0,live=0,maxLive=0;
  AudioNode.prototype.connect=function(dest,...rest){if(dest===ctx.destination){native.call(this,monitor);sink++}return native.call(this,dest,...rest)};
  const mk=ctx.createBufferSource.bind(ctx);ctx.createBufferSource=()=>{const s=mk();created++;const start=s.start.bind(s);s.start=(...args)=>{live++;maxLive=Math.max(maxLive,live);s.addEventListener('ended',()=>live--,{once:true});return start(...args)};return s};
  const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));const settings=rushProbe.decodeMixSettings(null),mix=rushProbe.createRaceMix(ctx,banks,settings);
  const teams=['blue','red','yellow','green'];const fleet=teams.map((team,i)=>({team,x:i-.8,distance:i*4,speed:30,longAccel:1,turbo:0,scrub:0,hits:0,seconds:0,racing:false,focus:i===0,lap:1,finished:false,subject:i}));
  function update(set){for(const c of fleet)Object.assign(c,set);mix.drive({mode:'solo',cars:fleet})}
  const peak=()=>{const a=new Float32Array(monitor.fftSize);monitor.getFloatTimeDomainData(a);return Math.max(...a.map(Math.abs))};
  update({});await sleep(80);const idleSources=live,pre=peak();
  update({countdown:3});await sleep(100);
  update({seconds:.1,racing:true,countdown:0});await sleep(150);const runPeak=peak();
  for(let i=0;i<100;i++)update({seconds:.1,racing:true,countdown:0});
  const afterRepeats=created;for(let i=0;i<100;i++)update({seconds:.1,racing:true,countdown:0});const repeatsCreated=created-afterRepeats;
  update({seconds:.2,turbo:1.5,hits:1,barrierEntrySpeed:42,barrierHitAt:.2});await sleep(110);const boostImpactPeak=peak();
  settings.master.muted=true;mix.levels(settings);await sleep(320);const mutedPeak=peak();
  settings.master.muted=false;mix.levels(settings);update({seconds:1,racing:true});await sleep(170);const restoredPeak=peak();
  update({seconds:2,racing:false,finished:true,turbo:0});await sleep(2500);const afterFinish=live,finishedPeak=peak();
  update({seconds:0,countdown:3,racing:false,finished:false});await sleep(60);
  update({seconds:.1,countdown:0,racing:true});await sleep(140);const restartPeak=peak();
  mix.dispose();await sleep(220);const afterDispose=live,disposePeak=peak();await ctx.close();
  window.probeReport={sink,uniqueAssets:responseCounts.size,maxFetchPerAsset:Math.max(...responseCounts.values()),idleSources,pre,runPeak,boostImpactPeak,mutedPeak,restoredPeak,afterFinish,finishedPeak,restartPeak,afterDispose,disposePeak,created,maxLive,repeatsCreated};
 }catch(e){window.probeError=String(e)}}});
 await p.getByRole('button').click();await p.waitForFunction(()=>window.probeReport||window.probeError,{},{timeout:60000});
 const report=await p.evaluate(()=>window.probeReport||window.probeError);const file=resolve(process.env.OUT||'test-results/rush-sound.json');await mkdir(dirname(file),{recursive:true});await writeFile(file,JSON.stringify(report,null,2));console.log(report);
 assert.equal(report.sink,1);assert.equal(report.maxFetchPerAsset,1);assert.equal(report.idleSources,0);assert.equal(report.repeatsCreated,0);assert.ok(report.pre<.001);assert.ok(report.mutedPeak<.001);assert.ok(report.runPeak>.01);assert.ok(report.boostImpactPeak>.01&&report.boostImpactPeak<1);assert.ok(report.restoredPeak>.01&&report.restartPeak>.01);assert.equal(report.afterFinish,0);assert.equal(report.afterDispose,0);assert.ok(report.disposePeak<.001);
}finally{await b.close()}}finally{server.closeAllConnections();await new Promise(ok=>server.close(ok))}

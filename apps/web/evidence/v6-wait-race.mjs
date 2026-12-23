// Real-time V6 full-race acceptance. Adapted from v5-compositor-lap.mjs with an
// uninterrupted three-lap finish gate and a fresh production build at each invocation.
import { chromium } from "@playwright/test";
import { build, preview } from "vite";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync, writeFileSync, appendFileSync, mkdtempSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
const root=fileURLToPath(new URL("../",import.meta.url)),out=path.resolve(process.argv[2]),sha=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();
mkdirSync(out,{recursive:true});
const dir=mkdtempSync(path.join(out,"compositor-")),dist=path.join(root,"dist"),host=process.env.CHROMIUM||"/tmp/chromium";
await build({root,configFile:path.join(root,"vite.config.ts"),logLevel:"warn"});
const server=await preview({root,configFile:false,build:{outDir:dist},preview:{host:"127.0.0.1",port:0}}),browser=await chromium.launch({headless:true,executablePath:host,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const frames=[],telemetry=[],inputs=[],errors=[],dimensions=new Set(), viewport={width:960,height:540},dpr=Number(process.env.CAPTURE_DPR||0.5);
const journal=(file,v)=>appendFileSync(path.join(dir,file+".jsonl"),JSON.stringify(v)+"\n");
try {
const page=await browser.newPage({viewport,deviceScaleFactor:dpr});page.setDefaultTimeout(100000);
page.on("pageerror",e=>{errors.push(e.message);journal("errors",e.message)});
page.on("response",r=>{if(r.status()>=400){const x=r.status()+" "+new URL(r.url()).pathname;errors.push(x);journal("errors",x)}});
await page.goto(server.resolvedUrls.local[0]+"rush?lang=ru",{waitUntil:"networkidle"});
await page.locator(".rush-world-markers i:not([hidden])").nth(3).waitFor();
const cdp=await page.context().newCDPSession(page);
cdp.on("Page.screencastFrame",ev=>{
void cdp.send("Page.screencastFrameAck",{sessionId:ev.sessionId}).catch(()=>{});
const data=Buffer.from(ev.data,"base64"), id=String(frames.length).padStart(5,"0")+".jpg", t=ev.metadata.timestamp;
if(!(t>0)||frames.length&&t<=frames.at(-1).t)return;
writeFileSync(path.join(dir,id),data);const f={id,t,sha256:createHash("sha256").update(data).digest("hex")};frames.push(f);journal("frames",f);
});
await page.exposeFunction("readAlmatyForCapture",v=>{telemetry.push(v);dimensions.add(v.buffer.join("x"));journal("telemetry",v)});
await page.exposeFunction("inputAlmatyForCapture",v=>{inputs.push(v);journal("input",v)});
await page.evaluate(()=>{
  const row=document.querySelector('.rush-page'),canvas=document.querySelector(".rush-scene canvas"),gl=canvas.getContext("webgl2");
  const pose=()=>({t:Date.now()/1000,m:Number(row.dataset.station),lap:document.querySelector(".rush-stage b")?.textContent??null,phase:row.dataset.phase,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight]});
  window.__initialCapturePose=pose();window.readAlmatyForCapture(pose());
  const q=[[5,"ArrowLeft"],[16,"Space"],[75,"ArrowRight"],[91,"ArrowRight"],[126,"ArrowLeft"],[166,"ArrowRight"],[202,"Space"],[249,"ArrowLeft"],[350,"ArrowRight"],[420,"ArrowLeft"],[610,"Space"],[780,"ArrowRight"],[938,"ArrowLeft"]];
  new MutationObserver(()=>{const p=pose();window.readAlmatyForCapture(p);while(q.length&&p.m>=q[0][0]){const code=q.shift()[1];window.dispatchEvent(new KeyboardEvent("keydown",{code,key:code==="Space"?" ":code,bubbles:true}));window.inputAlmatyForCapture({t:Date.now()/1000,m:p.m,code})}}).observe(row,{attributes:true,attributeFilter:["data-station","data-phase"]});
});
const startPose=await page.evaluate(()=>window.__initialCapturePose);assert.equal(startPose.m,0);
const gpu=await (await browser.newBrowserCDPSession()).send("SystemInfo.getInfo");
const renderer=await page.evaluate(()=>{const gl=document.querySelector(".rush-scene canvas").getContext("webgl2");return gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL)});
await cdp.send("Page.startScreencast",{format:"jpeg",quality:90,everyNthFrame:1,maxWidth:Math.round(viewport.width*dpr),maxHeight:Math.round(viewport.height*dpr)});
for(let i=0;i<150&&!frames.length;i++)await delay(100);assert(frames.length,"no grid frame from compositor");
await page.getByRole("button",{name:"Начать заезд",exact:true}).dispatchEvent("click");await page.evaluate(()=>document.activeElement?.blur?.());
const started=Date.now();let finish;
while(Date.now()-started<360000){
  finish=telemetry.find(p=>p.m>=3162 || p.phase==="finished");
  if(finish && frames.some(f=>f.t>=finish.t) || finish && Date.now()/1000-finish.t>4)break;
  await delay(100);
}
await cdp.send("Page.stopScreencast");
assert(finish,"three laps not observed");
assert.equal(await page.locator(".rush-page").getAttribute("data-phase"),"finished");
assert(Number(await page.locator(".rush-page").getAttribute("data-station"))>=3162);
if(frames.at(-1).t<finish.t){
// A still podium may produce no further screencast callbacks. Add one real browser
// screenshot with its wall timestamp, never interpolating an intervening frame.
const data=await page.screenshot({type:"jpeg",quality:87}),id=String(frames.length).padStart(5,"0")+".jpg",t=Date.now()/1000;
writeFileSync(path.join(dir,id),data);const f={id,t,sha256:createHash("sha256").update(data).digest("hex")};frames.push(f);journal("frames",f);
}
const duration=frames.at(-1).t-frames[0].t,distinct=new Set(frames.map(f=>f.sha256)).size;
const gaps=frames.slice(1).map((f,i)=>f.t-frames[i].t);
assert(telemetry[0].m===0&&finish,"full race not completed");assert(frames.at(-1).t>=finish.t,"no confirmed presentation after finish");
assert.deepEqual(errors,[]);assert(distinct>=8,"too few unique compositor frames");assert(inputs.some(x=>x.code==="Space")&&inputs.some(x=>x.code==="ArrowLeft"));
const lines=["ffconcat version 1.0"];for(let i=0;i<frames.length;i++){
 assert.equal(frames[i].id,String(i).padStart(5,"0")+".jpg"); // only recorder-owned local names
 lines.push("file "+frames[i].id,"option framerate 1000","duration "+(gaps[i]||.015).toFixed(6));}
writeFileSync(path.join(dir,"frames.ffconcat"),lines.join("\n")+"\n");const video=path.join(out,"almaty-v6-full-race.mp4");
execFileSync("ffmpeg",["-v","error","-y","-f","concat","-safe","0","-i",path.join(dir,"frames.ffconcat"),"-fps_mode","vfr","-enc_time_base","1:1000","-video_track_timescale","1000","-bf","0","-c:v","libx264","-threads","2","-crf","18","-pix_fmt","yuv420p","-movflags","+faststart",video]);
const encoded=JSON.parse(execFileSync("ffprobe",["-v","error","-show_entries","stream=codec_name,width,height,duration,nb_frames","-of","json",video],{encoding:"utf8"})).streams[0];
assert(Math.abs(Number(encoded.duration)-duration)<.025,"encoded wall duration off");assert.equal(Number(encoded.nb_frames),frames.length,"mux dropped a compositor frame");
const packets=JSON.parse(execFileSync("ffprobe",["-v","error","-select_streams","v:0","-show_entries","packet=pts_time","-of","json",video],{encoding:"utf8"})).packets;assert(packets.every((p,i)=>Math.abs(Number(p.pts_time)-(frames[i].t-frames[0].t))<.0016),"wall PTS mismatch");
execFileSync("ffmpeg",["-v","error","-xerror","-i",video,"-fps_mode","passthrough","-enc_time_base","1:1000","-f","null","-"]);
const summary={revision:sha,mode:"Unmodified Vite production solo /rush; native Chromium compositor (Page.startScreencast) with original wall-clock timestamps. No simulated clock, cuts, interpolation or repeated frames to imply higher FPS. Browser clock and HUD distances logged separately; not an FPS benchmark. Silent screen recording.",renderer,browser:browser.version(),gpu:gpu.gpu.devices,viewport,deviceScaleFactor:dpr,drawingBuffers:[...dimensions],firstReady:startPose,firstCompleteRace:finish,start:0,end:telemetry.at(-1).m,elapsed:duration,unique:distinct,maxSampleGapSeconds:Math.max(...gaps),encoded,errors,inputs,frames,telemetry,mp4SHA256:createHash("sha256").update(readFileSync(video)).digest("hex")};writeFileSync(path.join(out,"full-race.json"),JSON.stringify(summary,null,2));console.log(JSON.stringify({out,start:0,end:summary.end,elapsed:duration,distinct,encoded,buffers:[...dimensions],maxGap:summary.maxSampleGapSeconds}));
}finally{await browser.close();await server.close()}

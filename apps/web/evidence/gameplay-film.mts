// Ordinary production URL. No clock override, renderer injection or simulated frames.
// pnpm exec tsx apps/web/evidence/gameplay-film.mts URL OUTPUT_DIR
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { gates, lapLength } from "../../../games/almaty-rush/src/race";
const [url,rawOut]=process.argv.slice(2);
const out=path.resolve(rawOut), temp=await mkdtemp(path.join(tmpdir(),"rush-live-"));
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true,
  args:process.env.SOFTWARE==="1"?["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]:[]});
try {
  const page=await browser.newPage({viewport:{width:768,height:432},deviceScaleFactor:1});
  const cdp=await page.context().newCDPSession(page);
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(url,{waitUntil:"networkidle"});
  const start=page.getByRole("button",{name:"Start race",exact:true});
  await start.waitFor();
  await page.locator(".rush-world-markers i:not([hidden])").nth(3).waitFor();
  await page.evaluate(()=>window.scrollTo(0,0));
  // The normal page puts the start button below the picture. A DOM click avoids Playwright
  // scrolling the spectator's camera view down to the dashboard before recording.
  const gl=await page.locator(".rush-scene canvas").evaluate(c=>{
    const g=(c as HTMLCanvasElement).getContext("webgl2")!;
    return {buffer:[g.drawingBufferWidth,g.drawingBufferHeight],renderer:g.getParameter(g.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL??g.RENDERER)};
  });
  const frames:{t:number;file:string}[]=[], writes:Promise<void>[]=[], actions:{m:number;key:string;t:number}[]=[];
  cdp.on("Page.screencastFrame",e=>{
    const t=e.metadata.timestamp;
    void cdp.send("Page.screencastFrameAck",{sessionId:e.sessionId}).catch(()=>{});
    if(!t||t<=(frames.at(-1)?.t??0)) return;
    const file=String(frames.length).padStart(5,"0")+".jpg";
    frames.push({t,file}); writes.push(writeFile(path.join(temp,file),Buffer.from(e.data,"base64")));
  });
  await cdp.send("Page.startScreencast",{format:"jpeg",quality:87,maxWidth:768,maxHeight:432,everyNthFrame:1});
  await page.waitForTimeout(350);
  await start.evaluate((b:HTMLElement)=>{b.click();b.blur();window.scrollTo(0,0);});
  const firstGate=gates.find(p=>p.lane===0)!.distance;
  const route:[number,string][]=[[firstGate+17,"ArrowLeft"],[firstGate+36,"ArrowRight"],[lapLength*.47,"ArrowRight"],[lapLength*.50,"Space"],[lapLength*.55,"ArrowLeft"]].sort((a,b)=>Number(a[0])-Number(b[0])) as [number,string][];
  let metres=0,hitAt=0,runStart=Date.now();
  const trace:{t:number;m:number;hit:number}[]=[];
  while(metres<lapLength && Date.now()-runStart<150000) {
    const s=await page.evaluate(()=>{
      const text=document.querySelector('.rush-leaderboard [data-driver="0"] b')?.textContent||"0";
      const collision=[...document.querySelectorAll('.rush-hud span')].find(i=>/damage|hits|collisions|impacts/i.test(i.textContent||""))?.querySelector("b")?.textContent||"0";
      return {m:parseInt(text),hit:parseInt(collision),phase:document.querySelector(".rush-page")?.getAttribute("data-phase")};
    });
    metres=s.m;trace.push({t:Date.now()/1000,m:s.m,hit:s.hit});
    if(s.hit>0 && !hitAt) hitAt=Date.now()/1000;
    if(s.phase==="wrecked") throw Error("Vehicle wrecked before requested lap");
    while(route.length && metres >=route[0][0]) {
      const [,key]=route.shift()!;await page.keyboard.press(key);
      actions.push({m:metres,key,t:Date.now()/1000});
    }
    if(metres<lapLength) await page.waitForTimeout(75);
  }
  await cdp.send("Page.stopScreencast");
  await Promise.all(writes);
  assert(metres>=lapLength && frames.length>=12 && errors.length===0);
  // Merge JPEG presentations at ORIGINAL compositor timestamps; the duplicate closing sample
  // makes ffmpeg honor the duration of the last interval. No interpolation or clock stepping.
  const lines=["ffconcat version 1.0"];
  const periods=frames.slice(1).map((f,i)=>f.t-frames[i].t);
  for(const [i,f] of frames.entries()) lines.push("file '"+f.file+"'","duration "+(periods[i]??.04).toFixed(6));
  lines.push("file '"+frames.at(-1)!.file+"'");
  const manifest=path.join(temp,"frames.ffconcat");await writeFile(manifest,lines.join("\n")+"\n");
  const ff=(args:string[])=>execFileSync("ffmpeg",["-hide_banner","-loglevel","error","-y",...args],{stdio:"pipe"});
  const lapFile=path.join(out,"full-lap.mp4");
  ff(["-f","concat","-safe","1","-i",manifest,"-fps_mode","vfr","-c:v","libx264","-threads","2","-crf","20","-pix_fmt","yuv420p","-movflags","+faststart",lapFile]);
  const begin=frames[0].t;
  if(hitAt) ff(["-ss",String(Math.max(0,hitAt-begin-2)),"-i",lapFile,"-t","5","-fps_mode","vfr","-c:v","libx264","-threads","2","-movflags","+faststart",path.join(out,"barrier-impact.mp4")]);
  if(actions.length) ff(["-ss",String(Math.max(0,actions[0].t-begin-1)),"-i",lapFile,"-t","7","-fps_mode","vfr","-c:v","libx264","-threads","2","-movflags","+faststart",path.join(out,"steering.mp4")]);
  const summary={url:new URL(url).pathname,revision:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),browser:browser.version(),gl,
    method:"Live Chromium compositor (production HTML and HUD), actual timestamps retained. No injected clocks, no frame generation. Recording overhead is not a benchmark.",lapLength,endingMetres:metres,
    firstObservedHitAt:hitAt?hitAt-begin:null,presentations:frames.length,wallSeconds:frames.at(-1)!.t-begin,maxPresentationGap:Math.max(...periods),actions:actions.map(a=>({...a,t:a.t-begin})),errors,trace:trace.map(s=>({...s,t:s.t-begin}))};
  await writeFile(path.join(out,"live-film.json"),JSON.stringify(summary,null,2));
  console.log(JSON.stringify({...summary,trace:undefined}));
} finally {await browser.close();await rm(temp,{recursive:true,force:true});}

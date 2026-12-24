// Inspect a real production race without modifying its simulation, renderer or voice selection.
import {chromium} from "@playwright/test";
import {writeFile} from "node:fs/promises";
const [url,output]=process.argv.slice(2);
if(!url||!output)throw Error("Usage: node game-smoke.mjs http://localhost:3001/rush?lang=en result.json");
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,headless:true,args:["--no-sandbox","--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
try {
 const p=await b.newPage({viewport:{width:380,height:240},deviceScaleFactor:1});
 await p.addInitScript(()=>{
  const raw=new WeakMap(),decoded=new WeakMap(),events=[];
  const arrayBuffer=Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer=async function(){const a=await arrayBuffer.call(this);raw.set(a,this.url);return a;};
  const decode=BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData=async function(a,...args){const result=await decode.call(this,a,...args);const url=raw.get(a);
    if(url)decoded.set(result,url);return result;};
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){const file=decoded.get(this.buffer);
    if(file?.includes("/almaty-v7/sfx/"))events.push({sample:file.split("/").pop(),t:+this.context.currentTime.toFixed(3),loop:this.loop});
    return start.apply(this,args);};
  window.recordedRaceSfx=events;
 });
 const errors=[];p.on("pageerror",e=>errors.push(String(e)));
 const urls=new Set();p.on("response",r=>{if(r.url().includes("/almaty-v7/sfx/")&&r.status()===200)urls.add(r.url().split("/").pop());});
 await p.goto(url,{waitUntil:"domcontentloaded"});
 await p.getByRole("button",{name:"Race audio"}).click();
 await p.waitForFunction(()=>performance.getEntriesByType("resource").filter(e=>e.name.includes("/almaty-v7/sfx/")).length>=25,null,{timeout:30000});
 await p.getByRole("button",{name:"Start race"}).click();
 await p.waitForFunction(()=>window.recordedRaceSfx.some(e=>e.sample==="go.mp3"),null,{timeout:50000});
 await p.waitForFunction(()=>window.recordedRaceSfx.some(e=>/^plastic-[ab]/.test(e.sample)),null,{timeout:60000});
 const events=await p.evaluate(()=>window.recordedRaceSfx);
 const sound=p.getByRole("button",{name:"Race audio"});await sound.click();
 const report={url:new URL(url).pathname,transport:"Real production race, real-time browser audio calls (not a frame-rate benchmark).",chromium:await b.version(),decodedAssetsRequested:urls.size,
  realStarts:events.length,assetNames:[...new Set(events.map(e=>e.sample))],events:events.slice(0,40),muted:await sound.getAttribute("aria-pressed")==="false",pageErrors:errors};
 await writeFile(output,JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report));
 if(errors.length||!report.muted||!events.find(e=>e.sample==="tick.mp3"))throw Error("Race smoke failed");
}finally{await b.close();}

// Separate evidence build: same renderer and authoritative fixed-step implementation. This is
// paced physics footage with original sim times, never a presentation FPS measurement.
import { chromium } from "@playwright/test";
import { build, preview } from "vite";
import { mkdirSync,writeFileSync,mkdtempSync } from "node:fs";
import path from "node:path";import os from "node:os";import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";import {execFileSync} from "node:child_process";
const root=fileURLToPath(new URL("../../",import.meta.url)),out=path.resolve(process.argv[2]), modes=process.argv.slice(3);
mkdirSync(out,{recursive:true});const dir=mkdtempSync(path.join(os.tmpdir(),"jamzo-contact-"));
await build({root,configFile:path.join(root,"vite.config.ts"),build:{outDir:dir,rollupOptions:{input:path.join(root,"evidence/contact-v6/index.html")}},logLevel:"warn"});
const server=await preview({root,configFile:false,build:{outDir:dir},preview:{host:"127.0.0.1",port:0}}),browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
try{
for(const kind of modes.length?modes:["rear","corner","rub","jets"]){
 const dest=path.join(out,kind);mkdirSync(dest,{recursive:true});const p=await browser.newPage({viewport:{width:720,height:405},deviceScaleFactor:1});p.setDefaultTimeout(60000);
 const errors=[];p.on("pageerror",e=>errors.push(e.message));
 await p.addInitScript(()=>{window.contactDraws=0;const orig=WebGL2RenderingContext.prototype.drawElements;WebGL2RenderingContext.prototype.drawElements=function(...a){window.contactDraws++;return orig.apply(this,a)}});
 await p.goto(server.resolvedUrls.local[0]+"evidence/contact-v6/index.html?kind="+kind,{waitUntil:"networkidle"});await p.waitForFunction(()=>window.setContactTick&&window.contactDraws>20);
 const meta=await p.evaluate(()=>{const c=document.querySelector("canvas"),g=c.getContext("webgl2"),e=g.getExtension("WEBGL_debug_renderer_info");return {renderer:g.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER),buffer:[c.width,c.height]}});
 const rows=[],step=kind==="rub"?5:3,count=kind==="rub"?42:29;
 for(let i=0;i<count;i++){const tick=i*step,draw=await p.evaluate(()=>window.contactDraws),pose=await p.evaluate(t=>window.setContactTick(t),tick);
  await p.waitForFunction(t=>document.querySelector("main").dataset.tick===String(t),tick);
  if(i>0)await p.waitForFunction(n=>window.contactDraws>n,draw);
  const file=String(i).padStart(4,"0")+".jpg";await p.screenshot({path:path.join(dest,file),type:"jpeg",quality:90});rows.push({file,tick,pose});}
 assert(!errors.length,errors.join(";"));if(kind!=="jets")assert(rows.some(r=>r.pose.slice(0,2).some(c=>c.contact)),kind+" lacked contact");else assert(rows.some(r=>r.pose.every(c=>c.turbo>0)),"no four-way boost");
 writeFileSync(path.join(dest,"measurements.json"),JSON.stringify({kind,...meta,scope:"Controlled game render. Synthetic initial positions and real production tickFleet. Captured at held sim times; output slowed to ~one quarter sim speed, not a renderer performance measurement. No audio.",rows},null,2));
 execFileSync("ffmpeg",["-y","-v","error","-framerate",String(60/step/4),"-i",path.join(dest,"%04d.jpg"),"-vf","pad=ceil(iw/2)*2:ceil(ih/2)*2","-c:v","libx264","-threads","1","-pix_fmt","yuv420p","-movflags","+faststart",path.join(out,kind+".mp4")]);await p.close();console.log("recorded",kind,meta,count);
}}finally{await browser.close();await server.close()}

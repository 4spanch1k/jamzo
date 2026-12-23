// All four real controller pages and the projector connect to ONE real local production room.
// Observe actual WebGL uniforms and server broadcasts, never change a render/physics value.
// Diagnostic only (reads a framebuffer once); not a performance benchmark.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
const base=new URL(process.env.HOST_URL??"http://127.0.0.1:3001");
if(!["localhost","127.0.0.1","[::1]"].includes(base.hostname))throw Error("Local QA only");
const out=resolve(process.env.OUT??"art/reports/almaty-v6/nitro/four-team");await mkdir(out,{recursive:true});
const br=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||undefined,args:process.env.SOFTWARE==="1"?["--no-sandbox","--disable-background-timer-throttling","--disable-renderer-backgrounding","--disable-backgrounding-occluded-windows","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]:[]});
try {
 const host=await br.newPage({viewport:{width:650,height:650},deviceScaleFactor:Number(process.env.QA_DPR??1)});
 const errors=[];host.on("pageerror",e=>{errors.push(e.message);console.log("page error",e.message);});host.on("console",e=>{if(e.type()==="error"){errors.push(e.text());console.log("console",e.text());}});
 await host.addInitScript(({recordClip, strict})=>{
	 const seen=new Map(), watched=new WeakMap(), programs=new Map(), locations=new WeakMap();
	 let packet=null, allSince=0;
	 const Native=window.WebSocket;
	 window.WebSocket=class extends Native{constructor(...args){super(...args);this.addEventListener("message",e=>{
		if(typeof e.data!=="string" || !e.data.startsWith("42["))return;
		const [evt,msg]=JSON.parse(e.data.slice(2)), s=evt==="game"?msg.state:evt==="room"?msg.game?.state:null;
		if(s?.kind==="almaty-rush"){packet={elapsedMs:s.elapsedMs,cars:s.cars.map(c=>[c.team,c.turbo])};if(packet.cars.length===4&&packet.cars.every(c=>c[1]>0))allSince++;window.__fourStats={allSince,packet};}
	 });}};
	 const p=WebGL2RenderingContext.prototype, originalUse=p.useProgram, originalLoc=p.getUniformLocation, originalDraw=p.drawElements;
	 p.useProgram=function(program){programs.set(this,program);return originalUse.call(this,program);};
	 p.getUniformLocation=function(program,name){const loc=originalLoc.call(this,program,name);if(name==="rushSill"||name==="rushExhaust"){
		let u=watched.get(program);if(!u){u={};watched.set(program,u);}u[name]=loc;if(loc)locations.set(loc,[u,name]);}return loc;};
	 const old1=p.uniform1f, old3=p.uniform3f, oldArray=p.uniform3fv;
	 p.uniform1f=function(loc,v){const item=locations.get(loc);if(item?.[1]==="rushExhaust")item[0].on=v;return old1.call(this,loc,v);};
	 p.uniform3f=function(loc,x,y,z){const item=locations.get(loc);if(item?.[1]==="rushSill")item[0].col=[x,y,z];return old3.call(this,loc,x,y,z);};
	 p.uniform3fv=function(loc,a,...rest){const item=locations.get(loc);if(item?.[1]==="rushSill")item[0].col=Array.from(a).slice(0,3);return oldArray.call(this,loc,a,...rest);};
	 let canvas=null, renderer=null, matchedAt=Infinity, lastCapture=-Infinity;
	 const frames=[], small=document.createElement("canvas");small.width=480;
	 let ctx=null;
	 function capture(time) {
		if(!recordClip||!canvas||!packet||packet.elapsedMs<0||time-lastCapture<100||window.__fourClip)return;
		if(!ctx) {small.height=Math.max(2,2*Math.round(240*canvas.height/canvas.width));ctx=small.getContext("2d",{alpha:false});}
		ctx.drawImage(canvas,0,0,small.width,small.height);
		frames.push({time,data:small.toDataURL("image/jpeg",.83).split(",")[1]});lastCapture=time;
		const cutoff=(Number.isFinite(matchedAt)?matchedAt:time)-2200;
		while(frames.length>1 && frames[1].time<cutoff)frames.shift();
		if(time>matchedAt+1500&&frames.length>=2)window.__fourClip={frames,boostTime:matchedAt,width:small.width,height:small.height};
	 }
	 p.drawElements=function(...args){const prog=programs.get(this),u=watched.get(prog);
		if(!canvas){canvas=this.canvas;const info=this.getExtension("WEBGL_debug_renderer_info");renderer=info?this.getParameter(info.UNMASKED_RENDERER_WEBGL):this.getParameter(this.RENDERER);}
		if(!window.__fourFrame&&u?.col && u.on>.5){
			 const col=u.col.map(x=>Math.round(1000*x)/1000);seen.set(col.join(","),col);canvas=this.canvas;
		}
		return originalDraw.apply(this,args);
	 };
	 const originalRAF=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=callback=>originalRAF(time=>{
		seen.clear();const value=callback(time);window.__fourDrawMax=Math.max(window.__fourDrawMax??0,seen.size);if(!window.__fourFrame&&canvas&&(strict ? seen.size===4 : seen.size>0)&&packet?.cars.length===4&&(strict ? packet.cars.every(c=>c[1]>0) : allSince>0 && packet.cars.some(c=>c[1]>0))){
			matchedAt=time;window.__fourFrame={renderer,rgba:[...seen.values()], data:canvas.toDataURL("image/png"), packet,buffer:[canvas.width,canvas.height], allSince};
		}
		capture(time);return value;
	 });
 }, {recordClip:process.env.RECORD_CLIP==="1", strict:process.env.LIVE_SAMPLE!=="1"});
 await host.goto(base.href);await host.getByLabel("Language").selectOption("en");await host.getByRole("button",{name:"Create room"}).click();await host.waitForURL(/\/host\//);
 await host.getByLabel("Room game").selectOption("almaty-rush");
 const url=host.url().replace("/host/","/join/");
 const phones=[];
 for(const name of ["Aru","Dias","Sana","Nuri"]){
   const ctx=await br.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const phone=await ctx.newPage();phones.push(phone);
   await phone.addInitScript(()=>{
     const Native=window.WebSocket, times=[250,8500,21000,36500,51500];let next=0;window.__boosts=[];
     window.WebSocket=class extends Native {constructor(...args){super(...args);this.addEventListener("message",e=>{
       if(typeof e.data!=="string"||!e.data.startsWith("42["))return;
       const [evt,msg]=JSON.parse(e.data.slice(2)),s=evt==="game"?msg.state:evt==="room"?msg.game?.state:null;
       if(s?.kind!=="almaty-rush")return;
       if(s.cars.filter(c=>c.crew>0&&c.turbo>0).length===4)window.__boosts.push({ms:s.elapsedMs,values:s.cars.map(c=>c.turbo)});
       if(next<times.length && !s.countdown && s.elapsedMs>=times[next] && s.cars.every(c=>c.crew>0 && c.turbo<=0 && c.charges>0 && c.impact<=0)){const btn=[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Nitro");if(btn&&!btn.disabled){next++;btn.click();}}
     });}};
   });
   await phone.goto(url);await phone.getByLabel("Language").selectOption("en");await phone.getByLabel("Your name").fill(name);await phone.getByRole("button",{name:"Join",exact:true}).tap();
 }
 await host.getByRole("heading",{name:"Players · 4"}).waitFor();await host.bringToFront();await host.getByRole("button",{name:"Start round"}).dispatchEvent("click");
 console.log("Room started");
 try{await host.locator(".rush-room canvas").waitFor({state:"attached",timeout:60000});}catch(err){console.log("BOOT",await host.evaluate(()=>({text:document.body.innerText.slice(-1100),stats:window.__fourStats,canvas:document.querySelectorAll("canvas").length})),errors);throw err;}
 console.log("Host state",await host.evaluate(()=>({txt:document.body.innerText.slice(-650),markers:document.querySelectorAll(".rush-world-markers i:not([hidden])").length,packet:window.__fourStats,errors:window.__fourErr})));
 console.log("Four cars visible");
 // Four independent pages activate their official boost control on the same published
 // server ticks, without stealing the foreground from the projector. No private room input or clock edits.
 try{await host.waitForFunction(()=>!!window.__fourFrame,undefined,{polling:100,timeout:65000});}catch{}
 const phonesSeen=await Promise.all(phones.map(p=>p.evaluate(()=>window.__boosts)));
 console.log("Phone observed four boosted snapshots",phonesSeen.map(x=>x.length));
 assert(phonesSeen.every(rows=>rows.length>0),"one or more controllers never saw the four-way overlap");
 const stem=process.env.LIVE_SAMPLE==="1"?"projector-live-sample":"projector-four-boost";
 const frame=await host.evaluate(()=>window.__fourFrame??null);const stats=await host.evaluate(()=>window.__fourStats??null);
 assert.ok(frame,"No projector frame with four simultaneously powered tint uniforms. "+JSON.stringify({stats,firstFour:phonesSeen[0][0],maxDraw:await host.evaluate(()=>window.__fourDrawMax)}));
 const {data,...record}=frame;
 if(process.env.RECORD_CLIP==="1") {
  await host.waitForFunction(()=>!!window.__fourClip,undefined,{polling:200,timeout:45000});
  const {frames,boostTime,width,height}=await host.evaluate(()=>window.__fourClip);
  const scratch=await mkdtemp(join(tmpdir(),"rush-four-boost-"));
  try{
   const lines=[];
   for(let i=0;i<frames.length;i++) {
    const name=String(i).padStart(4,"0")+".jpg";await writeFile(join(scratch,name),Buffer.from(frames[i].data,"base64"));
    lines.push("file '"+name+"'", "option framerate 1000");
    if(i+1<frames.length)lines.push("duration "+((frames[i+1].time-frames[i].time)/1000).toFixed(6));
   }
   await writeFile(join(scratch,"frames.txt"),lines.join("\n")+"\n");
   execFileSync("ffmpeg",["-hide_banner","-loglevel","error","-y","-f","concat","-safe","0","-i",join(scratch,"frames.txt"),"-fps_mode","vfr","-c:v","libx264","-bf","0","-enc_time_base","1:1000","-pix_fmt","yuv420p","-movflags","+faststart",join(out,stem+".mp4")]);
   record.clip={mode:"Live WebGL; original wall clock, no simulation stepping/interpolation; diagnostics capture overhead excluded from benchmarks",width,height,frames:frames.length,elapsedMs:frames.at(-1).time-frames[0].time,boostAtMs:boostTime-frames[0].time,wallMs:frames.map(f=>f.time-frames[0].time)};
  }finally{await rm(scratch,{recursive:true,force:true});}
 }
 await writeFile(join(out,stem+".png"),Buffer.from(data.split(",")[1],"base64"));
 await writeFile(join(out,"observation.json"),JSON.stringify({...record,phoneObservedAll:phonesSeen.map(s=>s.length),firstSimultaneous:phonesSeen[0][0],errors,description:"Real venue WebGL frame before compositing HTML HUD; four official phones, real server packet and observed tint uniforms. Off-camera cars need not be submitted in the LIVE_SAMPLE mode; only the rgba entries shown were observed in this frame."},null,2));
 assert.equal(errors.length,0,JSON.stringify(errors));console.log(JSON.stringify(record));
}finally{await br.close();}

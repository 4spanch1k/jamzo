// All four real controller pages and the projector connect to ONE real local production room.
// Observe actual WebGL uniforms and server broadcasts, never change a render/physics value.
// Diagnostic only (reads a framebuffer once); not a performance benchmark.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
const base=new URL(process.env.HOST_URL??"http://127.0.0.1:3001");
if(!["localhost","127.0.0.1","[::1]"].includes(base.hostname))throw Error("Local QA only");
const out=resolve(process.env.OUT??"art/reports/v5-vfx/four-team");await mkdir(out,{recursive:true});
const br=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||undefined,args:process.env.SOFTWARE==="1"?["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]:[]});
try {
 const host=await br.newPage({viewport:{width:984,height:820},deviceScaleFactor:1});
 const errors=[];host.on("pageerror",e=>errors.push(e.message));host.on("console",e=>{if(e.type()==="error")errors.push(e.text());});
 await host.addInitScript(()=>{
	 const seen=new Map(), watched=new WeakMap(), programs=new Map();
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
		let u=watched.get(program);if(!u){u={};watched.set(program,u);}u[name]=loc;}return loc;};
	 let canvas=null;
	 p.drawElements=function(...args){const prog=programs.get(this),u=watched.get(prog);
		if(!window.__fourFrame&&u?.rushSill && u?.rushExhaust && this.getUniform(prog,u.rushExhaust)>.5){
			 const col=Array.from(this.getUniform(prog,u.rushSill)).map(x=>Math.round(1000*x)/1000);seen.set(col.join(","),col);canvas=this.canvas;
		}
		return originalDraw.apply(this,args);
	 };
	 const originalRAF=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=callback=>originalRAF(time=>{
		seen.clear();const value=callback(time);if(!window.__fourFrame&&canvas&&seen.size===4&&packet?.cars.length===4&&packet.cars.every(c=>c[1]>0)){
			window.__fourFrame={rgba:[...seen.values()], data:canvas.toDataURL("image/png"), packet,buffer:[canvas.width,canvas.height], allSince};
		}
		return value;
	 });
 });
 await host.goto(base.href);await host.getByLabel("Language").selectOption("en");await host.getByRole("button",{name:"Create room"}).click();await host.waitForURL(/\/host\//);
 await host.getByLabel("Room game").selectOption("almaty-rush");
 const url=host.url().replace("/host/","/join/");
 const phones=[];
 for(const name of ["Aru","Dias","Sana","Nuri"]){
   const ctx=await br.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const phone=await ctx.newPage();phones.push(phone);
   await phone.goto(url);await phone.getByLabel("Language").selectOption("en");await phone.getByLabel("Your name").fill(name);await phone.getByRole("button",{name:"Join",exact:true}).tap();
 }
 await host.getByRole("heading",{name:"Players · 4"}).waitFor();await host.bringToFront();await host.getByRole("button",{name:"Start round"}).click();
 await host.locator(".rush-world-markers i:not([hidden])").nth(3).waitFor({timeout:45000});
 // Get past initial asset and shader loading; use the official buttons. Several taps are
 // allowed for dropped/stale input but cannot manufacture an extra charge or longer boost.
 await new Promise(r=>setTimeout(r,1800));
 for(let i=0;i<3;i++){
  await Promise.all(phones.map(page=>page.getByRole("button",{name:"Nitro",exact:true}).tap({timeout:10000})));
  try {await host.waitForFunction(()=>!!window.__fourFrame,undefined,{polling:100,timeout:4400});break;}catch{if(i===2)break;}
 }
 const frame=await host.evaluate(()=>window.__fourFrame??null);const stats=await host.evaluate(()=>window.__fourStats??null);
 assert.ok(frame,"No projector frame with four simultaneously powered tint uniforms. "+JSON.stringify(stats));
 const {data,...record}=frame;
 await writeFile(join(out,"projector-four-boost.png"),Buffer.from(data.split(",")[1],"base64"));
 await writeFile(join(out,"observation.json"),JSON.stringify({...record,errors,description:"Real venue WebGL frame before compositing HTML HUD; four official phones, real server packet and renderer uniforms."},null,2));
 assert.equal(errors.length,0,JSON.stringify(errors));console.log(JSON.stringify(record));
}finally{await br.close();}

// Read-only scoreboard observations; join and boost through four real touch UIs.
// Compact headless venue capture to keep this a functional test, not a GPU/FPS claim.
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
const url = new URL(process.env.HOST_URL ?? "http://127.0.0.1:3001");
assert.ok(["127.0.0.1","localhost","[::1]"].includes(url.hostname));
const out = process.env.OUT ?? "art/reports/almaty-v6/feedback";
await mkdir(out,{recursive:true});
const br=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||undefined,args:[
	"--disable-background-timer-throttling","--disable-renderer-backgrounding","--disable-backgrounding-occluded-windows",
	...(process.env.SOFTWARE==="1"?["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]:[])
]});
try{
	const host=await br.newPage({viewport:{width:870,height:650}});const errors=[];
	host.on("pageerror",e=>errors.push(e.message));
	await host.addInitScript(()=>{
		const ids=["blue","red","yellow","green"];
		let packets=[];const hits={boost:null,places:null,orderSamples:0,overlaps:0,teams:[]};window.__feedbackHits=hits;
		const WebSocket0=window.WebSocket;
		window.WebSocket=class extends WebSocket0{constructor(...args){super(...args);this.addEventListener("message",({data})=>{
			if(typeof data!=="string"||!data.startsWith("42["))return;
			const [event,message]=JSON.parse(data.slice(2));
			const s=event==="game"?message.state:event==="room"?message.game?.state:null;
			if(s?.kind!=="almaty-rush"||s.cars.filter(c=>c.crew>0).length!==4)return;
			const cars=s.cars.filter(c=>c.crew>0).sort((a,b)=>(a.place??99)-(b.place??99)||b.distance-a.distance);
			const packet={ms:s.elapsedMs,order:cars.map(c=>ids.indexOf(c.team)),boost:cars.filter(c=>c.turbo>0).map(c=>ids.indexOf(c.team)).sort()};
			packets=[...packets.slice(-30),packet];
		})}};
		const inspect=()=>{
			const rows=[...document.querySelectorAll(".rush-timing li[data-driver]")];
			if(rows.length!==4||!packets.length)return;
			const rank=rows.map(r=>Number(r.dataset.driver));
			const boost=rows.filter(r=>r.querySelector(".rush-nitro-stamp")).map(r=>Number(r.dataset.driver)).sort();
			const rects=rows.map(r=>r.getBoundingClientRect());
			hits.orderSamples++; if(rects.some((r,i)=>i>0 && r.top<rects[i-1].bottom-.5))hits.overlaps++;
			const order=rank.join(",");
			const candidates=packets.filter(p=>p.order.join(",")===order);
			const same=candidates.at(-1);if(!same)return;
			const powered=candidates.findLast(p=>p.boost.join(",")===boost.join(",")&&same.ms-p.ms<=250);
			if(powered){for(const id of boost)if(!hits.teams.includes(id))hits.teams.push(id);
				if(!hits.boost&&boost.length===4)hits.boost={...powered,domBoost:boost};}
			if(!hits.places){
				const deltas=rows.map(r=>Number(r.dataset.rankDelta??0));
				if(deltas.some(x=>x>0)&&deltas.some(x=>x<0)){
					const before=packets.find(p=>p.order.join(",")!==order&&p.ms<same.ms&&same.ms-p.ms<=1800&&rank.every((id,i)=>p.order.indexOf(id)-i===deltas[i]));
					if(before)hits.places={before,after:same,rank,deltas};
				}
			}
		};
		const install=()=>{new MutationObserver(inspect).observe(document.body,{childList:true,subtree:true,attributes:true});};
		document.addEventListener("DOMContentLoaded",install,{once:true});
	});
	await host.goto(url.href);await host.getByLabel("Language").selectOption("en");
	await host.getByRole("button",{name:"Create room"}).click();await host.waitForURL(/\/host\//);
	await host.getByLabel("Room game").selectOption("almaty-rush");
	for(const [i,name] of ["Aru","Dana","Mara","Nuri"].entries()){
		const ctx=await br.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const p=await ctx.newPage();
		await p.addInitScript((slot)=>{
			const ws=window.WebSocket;let next=0;
			const presses=slot===3?[400,6800,23000]:[400,23000]; // common launch + later staggered pass.
			window.WebSocket=class extends ws{constructor(...a){super(...a);this.addEventListener("message",({data})=>{
				if(typeof data!=="string"||!data.startsWith("42["))return;
				const [event,msg]=JSON.parse(data.slice(2)),s=event==="game"?msg.state:event==="room"?msg.game?.state:null;
				if(s?.kind!=="almaty-rush"||s.countdown||next>=presses.length||s.elapsedMs<presses[next])return;
				const b=[...document.querySelectorAll("button")].find(e=>e.textContent.trim()==="Nitro");
				if(b&&!b.disabled){next++;b.click()}
			})}};
		},i);
		await p.goto(host.url().replace("/host/","/join/"));await p.getByLabel("Language").selectOption("en");await p.getByLabel("Your name").fill(name);await p.getByRole("button",{name:"Join",exact:true}).tap();
	}
	await host.getByRole("heading",{name:"Players · 4"}).waitFor();await host.bringToFront();
	await host.getByRole("button",{name:"Start round"}).dispatchEvent("click");console.log("Race started");
	await host.waitForFunction(()=>window.__feedbackHits?.places,null,{timeout:80000,polling:100});
	console.log("Matched rank change");
	const clip=await host.locator(".rush-room").evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}});
	const cdp=await host.context().newCDPSession(host);
	const {data}=await cdp.send("Page.captureScreenshot",{format:"png",clip,captureBeyondViewport:true});
	await writeFile(join(out,"venue-race.png"),Buffer.from(data,"base64"));
	await host.waitForFunction(()=>window.__feedbackHits.boost,null,{timeout:70000,polling:100});
	const observations=await host.evaluate(()=>window.__feedbackHits);assert.deepEqual(errors,[]);assert.equal(observations.overlaps,0);assert.ok(observations.orderSamples>4);
	await writeFile(join(out,"live-feedback.json"),JSON.stringify({description:"Real production venue and four independent Chromium touch controllers. HUD sampled on DOM mutation against native room packets. Screenshot is an actual later venue frame, not a synchronised event freeze.",browser:br.version(),errors,...observations},null,2)+"\n");
	console.log(JSON.stringify(observations));
}finally{await br.close()}

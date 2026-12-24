// Run from repository root: CHROMIUM=/path/to/chrome node apps/web/bench/almaty-audio-cost.mjs
// Compares the current checkout with V7 using identical production simulation and licensed recordings.
// OfflineAudioContext time is deterministic. Timings are JS mixer submission cost, NOT live FPS.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";
import { chromium } from "@playwright/test";
import { build } from "esbuild";

const baseline = process.env.BASELINE ?? "f4f85cfe6cc56d6fd17345a00f469f4d2cdf0d9d";
const bundles = {};
for (const variant of ["baseline", "candidate"]) {
	const plugins = variant === "candidate" ? [] : [{name:"baseline", setup(b) {
		b.onLoad({filter:/\/apps\/web\/src\/rush-[^/]+\.ts$/}, ({path}) => ({
			contents:execFileSync("git",["show",baseline+":"+relative(process.cwd(),path)],{encoding:"utf8"}),
			resolveDir:dirname(path), loader:"ts",
		}));
	}}];
	const result = await build({stdin:{contents:`
		export {loadRaceMix,createRaceMix} from "./apps/web/src/rush-live-mix";
		export {decodeMixSettings} from "./apps/web/src/rush-mix-levels";
		export {heardPose} from "./apps/web/src/rush-room-audio";
		export {startRace,steer,boost,tick} from "./games/almaty-rush/src/race";
	`,resolveDir:process.cwd()},bundle:true,write:false,globalName:variant,plugins,format:"iife"});
	bundles["/"+variant+".js"] = result.outputFiles[0].contents;
}
const assetRoot = resolve("apps/web/public");
const server=createServer(async(req,res)=>{
	res.setHeader("Cross-Origin-Opener-Policy","same-origin");
	res.setHeader("Cross-Origin-Embedder-Policy","require-corp");
	const url=new URL(req.url,"http://localhost").pathname;
	if(url==="/") return res.end("<!doctype html><title>Almaty audio control benchmark</title>");
	if(Object.hasOwn(bundles,url)) {
		res.setHeader("Content-Type","text/javascript");return res.end(bundles[url]);
	}
	const file=resolve(assetRoot,"."+url);
	if(!file.startsWith(assetRoot+sep))return res.writeHead(403).end();
	try{res.end(await readFile(file));}catch{res.writeHead(404).end();}
});
await new Promise(ok=>server.listen(0,"127.0.0.1",ok));
let b;
try{
	b=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
	const page=await b.newPage();
	await page.goto("http://127.0.0.1:"+server.address().port);
	for(const v of ["baseline","candidate"])await page.addScriptTag({url:"/"+v+".js"});
	const report=await page.evaluate(async()=>{
		const frames=720, sampleRate=48000, quantum=800, teams=["blue","red","yellow","green"];
		const tape=[], race=baseline.startRace();
		for(let i=0;i<frames;i++){
			if([36,215,480].includes(i))baseline.steer(race,-1);
			if([115,145,520].includes(i))baseline.steer(race,1);
			if([48,345].includes(i))baseline.boost(race);
			baseline.tick(race);
			tape.push({mode:"solo",cars:[race,...race.rivals].map((c,id)=>({
				...baseline.heardPose(c,race.seconds),team:teams[id],subject:id,focus:id===0,
				lap:1,racing:true,contact:c.lastContact?{...c.lastContact}:null,
			}))});
		}
		const proto=AudioParam.prototype, src=AudioBufferSourceNode.prototype;
		let counts, starts;
		for(const method of ["cancelScheduledValues","setTargetAtTime"]){
			const native=proto[method];proto[method]=function(...args){counts[method]++;return native.apply(this,args);};
		}
		const nativeStart=src.start;src.start=function(...args){starts.push([this.context.currentTime,args[0]??0,this.buffer?.length??0]);return nativeStart.apply(this,args);};
		const runs=[],signals={};
		for(const name of ["baseline","candidate","candidate","baseline"]){
			const ctx=new OfflineAudioContext(2,(frames+12)*quantum,sampleRate), api=window[name];
			const bank=await api.loadRaceMix(ctx), mix=api.createRaceMix(ctx,bank,api.decodeMixSettings(null));
			counts={cancelScheduledValues:0,setTargetAtTime:0};starts=[];
			const times=[];let rendered;
			for(let i=0;i<frames;i++){
				const t=performance.now();mix.drive(tape[i]);times.push(performance.now()-t);
				const barrier=i===frames-1?null:ctx.suspend((i+1)*quantum/sampleRate);
				if(i===0)rendered=ctx.startRendering();else await ctx.resume();
				if(barrier)await barrier;
			}
			const audio=await rendered;mix.dispose();
			signals[name]=[audio.getChannelData(0),audio.getChannelData(1)];
			const warm=times.slice(60).sort((a,b)=>a-b);
			runs.push({name,calls:{...counts},starts:JSON.stringify(starts),meanMs:warm.reduce((x,y)=>x+y,0)/warm.length,p50Ms:warm[Math.floor(warm.length*.5)],p95Ms:warm[Math.floor(warm.length*.95)]});
		}
		let sq=0,diff=0,pk=0,n=0;
		for(let ch=0;ch<2;ch++){
			const a=signals.baseline[ch],b=signals.candidate[ch];
			for(let i=0;i<a.length;i++){sq+=a[i]**2;diff+=(a[i]-b[i])**2;pk=Math.max(pk,Math.abs(a[i]-b[i]));n++;}
		}
		const startsIdentical=runs.every(r=>r.starts===runs[0].starts);
		const sourceStarts=JSON.parse(runs[0].starts).length;
		for(const r of runs)delete r.starts;
		return {userAgent:navigator.userAgent,tapeFrames:frames,sampleRate,sourceStarts,startsIdentical,peakAbsoluteDifference:pk,deltaRms:Math.sqrt(diff/n),referenceRms:Math.sqrt(sq/n),runs};
	});
	console.log(JSON.stringify(report,null,2));
	assert(report.startsIdentical,"voice onsets changed");
	assert(report.referenceRms>0.01,"unexpected silence");
	assert(report.deltaRms<1e-6 && report.peakAbsoluteDifference<1e-4,"stereo waveform changed");
	const total=r=>Object.values(r.calls).reduce((a,b)=>a+b,0);
	assert(total(report.runs[1])<0.75*total(report.runs[0]),"native scheduling did not improve by 25%");
}finally{await b?.close();server.closeAllConnections();await new Promise(done=>server.close(done));}

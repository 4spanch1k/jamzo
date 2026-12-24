// Browser WebAudio sample verification. This is a controlled effects audition, not live game capture.
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { spawnSync } from "node:child_process";
const out=process.argv[2] ?? "/tmp/almaty-sfx-audition";
const root=process.cwd();
const pack=await build({entryPoints:["apps/web/src/rush-sfx.ts"],bundle:true,format:"iife",globalName:"RushSfx",write:false});
const server=createServer(async (req,res)=>{
	const u=new URL(req.url,"http://localhost");
	if(u.pathname==="/")return res.end('<script src="/probe.js"></script>');
	if(u.pathname==="/probe.js")return res.end(pack.outputFiles[0].text);
	const match=u.pathname.match(/^\/assets\/almaty-v7\/sfx\/([a-z-]+\.mp3)$/);
	if(!match){res.statusCode=404;return res.end();}
	try{res.setHeader("Content-Type","audio/mpeg");res.end(await readFile(path.join(root,"apps/web/public/assets/almaty-v7/sfx",match[1])));}
	catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",headless:true,args:["--no-sandbox"]});
try {
	const page=await browser.newPage();await page.goto("http://127.0.0.1:"+server.address().port);
	const probe=await page.evaluate(async ()=>{
		const {loadRushSfx,createRushSfx,rushSfxEvents}=window.RushSfx;
		const sr=24000,ctx=new OfflineAudioContext(1,sr*8,sr);
		const [bank,bank2]=await Promise.all([loadRushSfx(ctx),loadRushSfx(ctx)]);
		const buses=Object.fromEntries(["collisions","environment","nitro","interface"].map(n=>[n,ctx.createGain().connect(ctx.destination)]));
		const mixer=createRushSfx(ctx,buses,bank);
		const events=[];let previous=null;
		const frames=Array.from({length:80},(_,i)=>{
			const turbo=i>=27&&i<36?1.5-(i-27)*.15:0;
			return {speed:i<13?0:34,distance:i<63?i*3:3162,scrub:i>=40&&i<50?.85:0,seconds:i*.1+.005,
				team:"blue",subject:1,focus:true,racing:i<63,finished:i>=63,won:i>=63,hits:Number(i>=7)+Number(i>=17),
				barrierEntrySpeed:i<17?9:40,turbo,lastPad:-1,pickupCount:Number(i>=54)};
		});
		const scheduled=frames.map((frame,i)=>ctx.suspend(i*.1).then(()=>{
			events.push(...rushSfxEvents(previous,frame).map(e=>[i/10,e.sample]));
			mixer.drive(frame);previous=frame;return ctx.resume();
		}));
		const rendered=await ctx.startRendering();await Promise.all(scheduled);
		const data=rendered.getChannelData(0),stats=(a,b)=>{
			let peak=0,sq=0;const begin=Math.floor(sr*a),end=Math.floor(sr*b);
			for(let i=begin;i<end;i++){const v=data[i];peak=Math.max(peak,Math.abs(v));sq+=v*v;}
			return {peak:+peak.toFixed(5),rms:+Math.sqrt(sq/(end-begin)).toFixed(5)};
		};
		const pcm=new Int16Array(data.length);for(let i=0;i<pcm.length;i++)pcm[i]=Math.round(Math.max(-1,Math.min(1,data[i]))*32767);
		const bytes=new Uint8Array(pcm.buffer);let char="";for(let i=0;i<bytes.length;i+=8192)char+=String.fromCharCode(...bytes.subarray(i,i+8192));
		async function pairContact(numberOfCars) {
			const test=new OfflineAudioContext(1,sr*.6,sr);
			const tx=Object.fromEntries(["collisions","environment","nitro","interface"].map(k=>[k,test.destination]));
			const cars=["blue","red"].slice(0,numberOfCars).map((team,i)=>({unit:createRushSfx(test,tx,bank),
				base:{team,speed:0,scrub:0,turbo:0,distance:50,racing:true,seconds:1,hits:0,subject:i}}));
			for(const {unit,base} of cars) unit.drive(base);
			const at=test.suspend(.1).then(()=>{
				for(const {unit,base} of cars)unit.drive({...base,seconds:1.1,
					contact:{id:"shared-pair-66",kind:"side",seconds:1.1,strength:.66}});
				return test.resume();
			});
			const output=await test.startRendering();await at;
			return output.getChannelData(0);
		}
		const one=await pairContact(1),two=await pairContact(2);
		let pairDiff=0,pairPeak=0;
		for(let i=0;i<one.length;i++){pairDiff=Math.max(pairDiff,Math.abs(one[i]-two[i]));pairPeak=Math.max(pairPeak,Math.abs(one[i]));}
		if(!pairPeak||pairDiff>1e-5)throw Error("Shared contact duplicated or silent: "+pairDiff);
		return {report:{sampleRate:sr,duration:8,decoder:"Chromium WebAudio",sharedContact:{singlePeak:pairPeak,twoCarsMaxDelta:pairDiff},cacheShared:bank===bank2,decoded:Object.keys(bank).length,
			audioBufferBytes:Object.values(bank).reduce((a,b)=>a+b.length*4*b.numberOfChannels,0),events,
			all:stats(0,8),weak:stats(.7,1.05),hard:stats(1.7,2.05),nitro:stats(2.7,3.7),tyres:stats(4,5),crowd:stats(6.7,8)},pcm:btoa(char)};
	});
	await mkdir(out,{recursive:true});await writeFile(path.join(out,"report.json"),JSON.stringify(probe.report,null,2)+"\n");
	const ff=spawnSync("ffmpeg",["-y","-v","error","-f","s16le","-ar","24000","-ac","1","-i","-","-b:a","80k",path.join(out,"audition.mp3")],{input:Buffer.from(probe.pcm,"base64")});if(ff.status!==0)throw Error(ff.stderr.toString());
	console.log(JSON.stringify(probe.report));
} finally {await browser.close();server.close();}

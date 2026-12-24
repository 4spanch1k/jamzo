// Isolate contact audio with matched engine/input/noise. Synthetic telemetry is
// intentional here; native room + controller evidence is collected separately.
import { execFileSync } from "node:child_process";
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import assert from "node:assert/strict";
import { writeFile, mkdir } from "node:fs/promises";
const out=process.env.OUT??"art/reports/almaty-v6/feedback";await mkdir(out,{recursive:true});
const source=await build({stdin:{contents:execFileSync("git",["show","1b1f2ac:apps/web/src/rush-audio.tsx"],{encoding:"utf8"}),loader:"tsx",resolveDir:process.cwd()+"/apps/web/src"},bundle:true,format:"iife",globalName:"probe",write:false,define:{"process.env.NODE_ENV":'"production"'}});
const br=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||undefined});
try{
	const p=await br.newPage();await p.addScriptTag({content:source.outputFiles[0].text});
	const result=await p.evaluate(async()=>{
		const rate=24000;
		async function render(kind){
			const ctx=new OfflineAudioContext(1,rate*1.1,rate);
			const orig=Math.random;let seed=123456789;
			let m;
			try{Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);m=probe.createRushMixer(ctx)}finally{Math.random=orig}
			const base={team:"blue",subject:0,racing:true,speed:30,turbo:0,hits:0,seconds:0,distance:50,scrub:0};
			m.drive(base);
			const times=[.12,.19,.26,.33,.40,.47,.54,.61];
			const holds=times.map(t=>ctx.suspend(t)),rendered=ctx.startRendering();
			for (const [i,t] of times.entries()){
				await holds[i];
				const contact=kind==="dry"?undefined:{
					id:kind==="chatter"&&i===1?"B":"A",kind:kind==="rail"?"rail":kind==="hit"||kind==="chatter"?"rear":"side",
					seconds:kind==="chatter"&&i===1?t:.12,strength:kind==="hit"||kind==="chatter"?.9:.02,
					touchSeconds:t,tangentSpeed:kind==="quiet"?0:5};
				m.drive({...base,seconds:t,contact});await ctx.resume();
			}
			return (await rendered).getChannelData(0);
		}
		const [dry,side,rail,quiet,hit,chatter]=await Promise.all(["dry","side","rail","quiet","hit","chatter"].map(render));
		const rms=(a,b,lo,hi)=>{let n=0,v=0;for(let i=Math.floor(rate*lo);i<Math.floor(rate*hi);i++){v+=(a[i]-b[i])**2;n++}return Math.sqrt(v/n)};
		return {rate,samples:dry.length,sideDuring:rms(side,dry,.33,.58),railDuring:rms(rail,dry,.33,.58),
			quietTouch:rms(quiet,dry,.13,.58),autoRelease:rms(side,dry,1.0,1.09),singleImpact:rms(hit,dry,.135,.20),
			chatterVsSingle:rms(chatter,hit,.196,.248),surfaceSeparation:rms(side,rail,.34,.55)};
	});
	assert.ok(result.sideDuring>.005&&result.railDuring>.005&&result.surfaceSeparation>.005);
	assert.ok(result.quietTouch<.00001&&result.autoRelease<result.sideDuring*.03&&result.singleImpact>.005&&result.chatterVsSingle<.0001);
	await writeFile(out+"/scrape-audio.json",JSON.stringify({mode:"Native Chromium OfflineAudioContext with paired equal-noise engines; differential linear PCM RMS, not physical listening",...result},null,2)+"\n");
	console.log(result);
}finally{await br.close()}

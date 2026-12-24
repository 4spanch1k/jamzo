// Browser component check, separate from full-game acceptance. Only replays
// decoded, credited recordings. No oscillator or synthesized test impulse.
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve, basename } from "node:path";
const bank = "apps/web/public/rush/audio/v7/profiles";
const files = JSON.parse(await readFile(bank+"/licenses.json","utf8")).map(x=>x.file);
const bundle=await build({entryPoints:["apps/web/src/rush-spatial-profiles.ts"],bundle:true,format:"iife",globalName:"space",write:false});
const server=createServer(async(req,res)=>{
  const id=basename(req.url);
  if(req.url==="/"){res.setHeader("Content-Type","text/html");res.end("<!doctype html><title>Almaty acoustic probe</title>");}
  else if(files.includes(id)){res.setHeader("Content-Type","audio/wav");res.end(await readFile(resolve(bank,id)));}
  else {res.statusCode=404;res.end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
let browser;
try {
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN || undefined,args:["--no-sandbox"]});
 const p=await browser.newPage(); await p.goto("http://127.0.0.1:"+server.address().port+"/");
 await p.addScriptTag({content:bundle.outputFiles[0].text});
 const report=await p.evaluate(async files=>{
  const clips = new Map();
  for(const f of files) {
    const ctx=new OfflineAudioContext(1,1,24000);
    const b=await ctx.decodeAudioData(await (await fetch("/"+f)).arrayBuffer());
    clips.set(f,b);
  }
  const loopLevels={};
  for(const [name,b] of clips){
    const v=b.getChannelData(0), e=v.reduce((a,x)=>a+x*x,0)/v.length;
    loopLevels[name]={seconds:b.duration,rms:Math.sqrt(e),peak:v.reduce((a,x)=>Math.max(a,Math.abs(x)),0),wrapStep:Math.abs(v[0]-v.at(-1))};
  }
  const pos=(m, x, team, speed=28)=>({distance:m,x,team,speed});
  async function hear(ear,car,mode){
    const ctx=new OfflineAudioContext(2,24000,24000), returns=space.createRaceReflections(ctx,ctx.destination);
    const src=ctx.createBufferSource(), voice=space.createVehicleSpace(ctx,ctx.destination,returns);
    const f=space.spatialMix(ear,car,mode); src.buffer=clips.get("red-mid.wav");
    src.loop=true;src.playbackRate.value=f.doppler;src.connect(voice.input);voice.apply(f);src.start();
    const out=await ctx.startRendering();voice.dispose();returns.dispose();
    let energy=Array.from({length:2},(_,ch)=>Math.sqrt(out.getChannelData(ch).subarray(6000).reduce((a,x)=>a+x*x,0)/18000));
    return {left:energy[0], right:energy[1], energy:Math.hypot(...energy), ...f};
  }
  const ear=pos(30,0,"blue"), posL=pos(30,-1,"red"), posR=pos(30,1,"red");
  const positions={};
  for (const [id,listen,source,mode] of [
    ["own",ear, ear,"solo"], ["left",ear,posL,"solo"], ["right",ear,posR,"solo"],
    ["distant",ear,pos(88,0,"red"),"solo"], ["grid-event",ear,posL,"event"],
    ["tunnel-own",pos(595,0,"red"),pos(595,0,"red"),"solo"]])
    positions[id]=await hear(listen,source,mode);
  return {browser:navigator.userAgent, kind:"OfflineAudioContext; recorded mono WAVs at 24 kHz",loopLevels,positions};
 },files);
 console.log(JSON.stringify(report,null,2));
 const r=report.positions;
 if(!(r.left.left>r.left.right*1.6 && r.right.right>r.right.left*1.6 &&
    r.own.energy>r.left.energy*2.5 && r.distant.energy<r.left.energy*.6 &&
    r["grid-event"].energy>r.left.energy && r["tunnel-own"].tunnel>.2 &&
    Object.values(report.loopLevels).every(v=>v.rms>.08&&v.peak<.85&&v.wrapStep<.005))) throw Error(JSON.stringify(report));
} finally {await browser?.close(); await new Promise(resolve=>server.close(resolve));}

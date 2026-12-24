// Isolates the projector's React work from WebGL, audio DSP, paint and network.
// Compare with a baseline before attributing frame time to the HUD.
// JAMZO_CHROMIUM=/path/to/chrome node apps/web/bench/almaty-venue-cpu.mjs <baseline>
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const baseline = process.argv[2];
if (!baseline) throw Error("Pass a baseline commit.");
const entry = `
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import Room from "./new-games/almaty-rush";
import { almatyRush, almatyTeams } from "../../../games/almaty-rush/src/room-game";
window.replay = function () {
 const root=createRoot(document.querySelector("main"));
 const game=almatyRush.create(almatyTeams.map(team=>({team,id:team})),0);
 let id=0; const frames=new Map(), times=[], samples=[];
 window.requestAnimationFrame=fn=>{frames.set(++id,fn);return id};
 window.cancelAnimationFrame=id=>frames.delete(id);
 window.counters={tower:0,stage:0,pose:0};
 for(let i=0;i<720;i++){
   window.poseClock=i*1000/60;
   let room;
   if(i%6===0){
     game.tick(3000+window.poseClock);
     if(i%60===0)game.input("blue",{type:"steer",direction:i%120===0?1:-1},3000+window.poseClock);
     room={phase:"playing",game:game.view()};
   }
   const t=performance.now();
   if(room) flushSync(()=>root.render(<Room room={room} language="en"/>));
   const pending=[...frames.values()];frames.clear();
   flushSync(()=>pending.forEach(cb=>cb(window.poseClock)));
   times.push(performance.now()-t);
   if(i%23===0)samples.push(document.querySelector("main").innerHTML+"|"+JSON.stringify(window.poseCheck));
 }
 flushSync(()=>root.unmount());
 const counts={...window.counters};
 return {times,counts,samples:samples.join("\\n")};
};
`;
const compile = async (before) => (await build({
  stdin:{contents:entry,resolveDir:path.join(root,"apps/web/src"),loader:"tsx"},
  bundle:true,write:false,minify:true,jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'},
  loader:{".css":"empty"},
  plugins:[{name:"cpu-fixture",setup(b){
    b.onResolve({filter:/^\.\.\/rush-scene$/},()=>({path:"3d",namespace:"stub"}));
    b.onLoad({filter:/.*/,namespace:"stub"},()=>({contents:`export function Circuit({race:r}) {window.counters.pose++;window.poseCheck=[r.seconds,r.distance,...r.rivals.map(v=>v.distance)];return null}`}));
    b.onLoad({filter:/[/\\]new-games[/\\]almaty-rush\.tsx$/},async a=>{
      const original=before?execFileSync("git",["show",baseline+":"+path.relative(root,a.path)],{cwd:root,encoding:"utf8"}):await readFile(a.path,"utf8");
      return {contents:original.replaceAll("start: performance.now()", "start: window.poseClock"),loader:"tsx"};
    });
    b.onLoad({filter:/[/\\]rush-race-desk\.tsx$/},async a=>({contents:(await readFile(a.path,"utf8")).replace("const leader = cars[0]","window.counters.tower++;const leader = cars[0]"),loader:"tsx"}));
    b.onLoad({filter:/[/\\]race\.ts$/},async a=>({contents:(await readFile(a.path,"utf8")).replace("const race = newRacer(driftEnabled);","window.counters.stage++;const race = newRacer(driftEnabled);"),loader:"ts"}));
  }}],
})).outputFiles[0].text;
const bundles={before:await compile(true),after:await compile(false)};
const browser=await chromium.launch({executablePath:process.env.JAMZO_CHROMIUM,headless:true});
try{
 const rows=[], pages={};
 for(const key of ["before","after"]){
   pages[key]=await browser.newPage({viewport:{width:1280,height:720}});
   await pages[key].goto("about:blank");
   await pages[key].setContent("<main></main>");
   await pages[key].addScriptTag({content:bundles[key]});
 }
 async function run(key){
   await pages[key].bringToFront();
   return await pages[key].evaluate(async()=>{
     const {times,counts,samples}=window.replay();
     // Stable FNV-1a over sampled markup + exact camera state, outside measured JS.
     let hash=2166136261; for(let i=0;i<samples.length;i++)hash=Math.imul(hash^samples.charCodeAt(i),16777619);
     const ordered=[...times].sort((a,b)=>a-b);
     return {checks:32,digest:(hash>>>0).toString(16),...counts,
       totalMs:times.reduce((a,b)=>a+b,0),p95Ms:ordered[Math.floor(times.length*.95)],worstMs:ordered.at(-1)};
   });
 }
 for(const side of ["before","after","after","before"]) await run(side);
 for(let i=0;i<6;i++)for(const side of i%2?["after","before"]:["before","after"])rows.push({pair:i+1,side,...await run(side)});
 console.log(JSON.stringify({browser:browser.version(),frames:720,packets:120,rows},null,2));
 if(new Set(rows.map(r=>r.digest)).size!==1)throw Error("Pose / HUD parity failed");
}finally{await browser.close()}

// Independent visual acceptance. Run with node --import tsx from the repository root. Nothing is
// injected into the production client/server. A temporary entry renders the shipping
// venue directly from real authority ticks and is discarded afterwards.
import {createServer} from 'node:http';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {join,resolve,extname} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from '@playwright/test';
import {build} from 'vite';
import assert from 'node:assert/strict';
import {almatyRush,almatyTeams} from '../../../games/almaty-rush/src/room-game';
const out=resolve(process.env.OUT??'art/reports/almaty-v6/nitro/replay');
await mkdir(out,{recursive:true});
const dir=await mkdtemp(join(tmpdir(),'rush-jet-replay-'));
const web=resolve('apps/web'), entry=await mkdtemp(join(web,'nitro-qa-'));
const start=1700000000000, go=start+3000, g=almatyRush.create(almatyTeams.map(team=>({id:team,team})),start);
const tape=[];for(let i=0;i<=114;i++){
 const at=go+i*1000/60;
 if(i===6) for(const team of almatyTeams)assert.equal(g.input(team,{type:'boost'},at),null);
 g.tick(at);tape.push(structuredClone(g.view().state));
}
assert(tape[26].cars.every(c=>c.turbo>0));assert(tape[1].cars.every(c=>c.turbo===0));
const mime:Record<string,string>={'.html':'text/html','.js':'application/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.glb':'model/gltf-binary','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{try{const name=decodeURIComponent(new URL(req.url??'','http://localhost').pathname);
 if(name==='/tape.json'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(tape));return;}
 const file=join(dir,name==='/'?'index.html':name);
 if(!file.startsWith(dir+'/')){res.writeHead(403).end();return;}
 res.setHeader('Content-Type',mime[extname(file)]??'application/octet-stream');res.end(await readFile(file));
}catch{res.writeHead(404).end();}});
let b;
try{
 await writeFile(join(entry,'index.html'),'<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0"><div id="app"></div><script type="module" src="./render.tsx"></script></body></html>');
 await writeFile(join(entry,'render.tsx'),`import {createRoot} from 'react-dom/client';import React from 'react';
 import Room from '../src/new-games/almaty-rush';import '../src/rush-race-desk.css';
 const root=createRoot(document.querySelector('#app'));const tape=await (await fetch('/tape.json')).json();
 window.showRace=i=>root.render(<Room room={{phase:'playing',game:{state:tape[i]}}} language="en"/>);
 window.showRace(0);`);
 await build({configFile:join(web,'vite.config.ts'),root:entry,publicDir:join(web,'public'),build:{outDir:dir,target:'esnext',emptyOutDir:false}});
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const address=server.address();if(!address||typeof address==='string')throw Error('no listener');
 b=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,headless:true,args:process.env.SOFTWARE==='1'?['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
 const p=await b.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
 const errors:string[]=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await p.addInitScript(()=>{
  const ctx=window as any;ctx.jetDraws=[];const p=WebGL2RenderingContext.prototype;
  const targets=new WeakMap(),locs=new WeakMap();let active:any=null,seen=new Set<string>();
  const origLoc=p.getUniformLocation,origUse=p.useProgram,origDraw=p.drawElements,origRaf=window.requestAnimationFrame.bind(window);
  p.getUniformLocation=function(prog,name){const loc=origLoc.call(this,prog,name);if(loc&&['uJetState','uJetShape','diffuse'].includes(name)){
   let u=targets.get(prog);if(!u){u={};targets.set(prog,u);}locs.set(loc,[u,name]);}return loc;};
  for(const [fn,len] of [['uniform2f',2],['uniform3f',3],['uniform2fv',2],['uniform3fv',3]] as const){
   const old=(p as any)[fn];(p as any)[fn]=function(loc:WebGLUniformLocation,...args:any[]){const key=locs.get(loc);if(key)key[0][key[1]]=fn.endsWith('v')?Array.from(args[0]).slice(0,len):args;return old.call(this,loc,...args);};
  }
  p.useProgram=function(pr){active=pr;return origUse.call(this,pr);};
  p.drawElements=function(...args){const q=targets.get(active);if((q?.uJetState?.[0]>.5||q?.uJetShape)&&q.diffuse)seen.add(q.diffuse.map((x:number)=>Math.round(x*1000)/1000).join(','));return origDraw.apply(this,args);};
  window.requestAnimationFrame=fn=>origRaf(t=>{seen.clear();const val=fn(t);if(seen.size){ctx.jetDraws=[...seen];ctx.maxJets=Math.max(ctx.maxJets??0,seen.size);}return val;});
 });
 await p.goto('http://127.0.0.1:'+address.port,{waitUntil:'networkidle'});
 await p.locator('canvas').waitFor();await p.locator('.rush-world-markers i:not([hidden])').nth(3).waitFor({timeout:90000});
 const states=[];
 for(const [i,label] of [[0,'coast'],[6,'ignite'],[12,'charge'],[20,'mid'],[26,'four-team-nitro'],[38,'late']] as const){
  await p.evaluate(i=>(window as any).showRace(i),i);
  await p.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))));
  if(label==='four-team-nitro')await p.waitForFunction(()=>(window as any).maxJets===4,undefined,{timeout:30000});
  if(label==='coast'||label==='four-team-nitro') await p.locator('.rush-circuit').screenshot({path:join(out,label+'.jpg'),type:'jpeg',quality:91,timeout:90000});
  states.push({i,elapsedMs:tape[i].elapsedMs,carTurbo:tape[i].cars.map(c=>c.turbo),...await p.evaluate(()=>{const c=document.querySelector('canvas')!,gl=c.getContext('webgl2')!,info=gl.getExtension('WEBGL_debug_renderer_info');return {renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),drawBuffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],renderedJetDiffuse:(window as any).jetDraws};})});
 }
 assert.equal(errors.length,0,errors.join('\n'));await writeFile(join(out,'proof.json'),JSON.stringify({scope:'Held real 60Hz server room snapshots; production projector renderer; visual replay only, not live or an FPS measurement.',states,errors},null,2));console.log(JSON.stringify(states.at(-2)));
}finally{await b?.close();server.close();await rm(entry,{recursive:true,force:true});await rm(dir,{recursive:true,force:true});}

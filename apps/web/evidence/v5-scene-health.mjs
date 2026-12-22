// Real production /rush at wall clock. Distinct from the deterministic per-pose FPS benchmark.
// Usage: HOST_URL=http://127.0.0.1:3001 CHROMIUM=/path/to/chrome SOFTWARE=1 node apps/web/evidence/v5-scene-health.mjs
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";

const base=new URL(process.env.HOST_URL || "http://127.0.0.1:3001");
assert(["127.0.0.1","localhost","[::1]"].includes(base.hostname));
const repeats=Number(process.env.RACE_REPEATS ?? 3);
assert(Number.isInteger(repeats) && repeats>=0 && repeats<=15);
const b=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM,
  args:process.env.SOFTWARE==="1"?["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]:[]});
try{
  const p=await b.newPage({viewport:{width:640,height:360},deviceScaleFactor:1});
  const errors=[];p.on("pageerror",e=>errors.push(e.message));
  const cdp=await p.context().newCDPSession(p);
  await cdp.send("Network.enable");await cdp.send("Network.setCacheDisabled",{cacheDisabled:true});
  // Keep only numeric totals: no strong references to WebGL objects, contexts or DOM nodes.
  await p.addInitScript(()=>{
    const stats={resources:{},firstColorDrawAtMs:null,lastColorDrawAtMs:null,colorDraws:0};
    window.rushHealth=stats;
    const proto=WebGL2RenderingContext.prototype;
    for(const type of ["Buffer","Texture","Program","Shader","Framebuffer","Renderbuffer","VertexArray","Sampler","Query"]){
      const count=stats.resources[type]={created:0,deleted:0};
      for(const [prefix,key] of [["create","created"],["delete","deleted"]]){
        const op=prefix+type,original=proto[op]; if(!original)continue;
        proto[op]=function(...args){const result=original.apply(this,args);if(prefix==="create"?result:args[0])count[key]++;return result;};
      }
    }
    const fb=new WeakMap(),bind=proto.bindFramebuffer;
    proto.bindFramebuffer=function(target,value){if(target===this.FRAMEBUFFER||target===this.DRAW_FRAMEBUFFER)fb.set(this,value);return bind.apply(this,arguments);};
    for(const op of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){
      const original=proto[op];proto[op]=function(...args){const result=original.apply(this,args);if(!fb.get(this)){
        const now=performance.now();stats.colorDraws++;if(stats.firstColorDrawAtMs===null)stats.firstColorDrawAtMs=now;stats.lastColorDrawAtMs=now;
      }return result;};
    }
  });
  await p.goto(new URL("/rush?lang=en",base).href,{waitUntil:"domcontentloaded",timeout:120000});
  await p.waitForFunction(()=>window.rushHealth.firstColorDrawAtMs!==null,null,{timeout:90000});
  await p.waitForLoadState("networkidle",{timeout:90000});
  const init=await p.evaluate(()=>{
    const nav=performance.getEntriesByType("navigation")[0],resources=performance.getEntriesByType("resource");
    const gl=document.querySelector("canvas").getContext("webgl2"),dbg=gl.getExtension("WEBGL_debug_renderer_info");
    return {renderer:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):null,drawingBuffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],domContentLoadedMs:nav.domContentLoadedEventEnd,loadEventMs:nav.loadEventEnd,firstDefaultFramebufferDrawSubmittedMs:window.rushHealth.firstColorDrawAtMs,lastResourceResponseEndMs:Math.max(...resources.map(r=>r.responseEnd)),resourceCount:resources.length,encodedBodyBytes:resources.reduce((s,r)=>s+r.encodedBodySize,0),transferBytes:resources.reduce((s,r)=>s+r.transferSize,0)};
  });
  async function checkpoint(name){
    await cdp.send("HeapProfiler.collectGarbage");
    const heap=await cdp.send("Runtime.getHeapUsage");
    const dom=await cdp.send("Memory.getDOMCounters");
    const counts=await p.evaluate(()=>{const s=window.rushHealth;return {draws:s.colorDraws,resourceBalances:Object.fromEntries(Object.entries(s.resources).map(([k,v])=>[k,v.created-v.deleted])),canvases:document.querySelectorAll("canvas").length};});
    return {name,postGcHeap:heap,dom,...counts};
  }
  const samples=[await checkpoint("start menu")];
  for(let i=0;i<repeats;i++){
    const action=p.getByRole("button",{name:i===0?/^(start race|race)$/i:/^(race again|play again|race)$/i});
    await action.click({timeout:30000});
    const again=p.getByRole("button",{name:/^(race again|play again|race)$/i});
    await again.waitFor({state:"hidden",timeout:20000}); // no stale winner popup from prior run
    await again.waitFor({state:"visible",timeout:165000});
    samples.push(await checkpoint("real three-lap finish "+(i+1)));
  }
  assert.equal(errors.length,0,errors.join("\n"));
  console.log(JSON.stringify({scope:"cold-context localhost load; first default framebuffer draw submission is not compositor first paint. Unsteered real-time solo; DOM & post-GC heap and explicit WebGL create/delete balances are a leak smoke, not physical VRAM or proof against all leaks.",browser:b.version(),init,samples,errors},null,2));
}finally{await b.close();}

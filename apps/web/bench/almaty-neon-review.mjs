// Node-only inspection of public solo controls. No render or state overrides. Clock-stepped,
// equal-duration captures, not an FPS benchmark. Serve two production builds on localhost.
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
import {preview} from "vite";
const out=resolve(process.env.OUT ?? "art/reports/v5-vfx");
const host=await preview({root:resolve("apps/web"),configFile:false,build:{outDir:resolve(process.env.DIST ?? "apps/web/dist")},preview:{host:"127.0.0.1",port:0,open:false}});
const port=host.httpServer.address().port;
const label=process.env.LABEL ?? "candidate";
if (!/^[a-z0-9-]+$/.test(label)||!Number.isInteger(port)||port<1||port>65535) throw Error("Invalid QA arguments");
await mkdir(out,{recursive:true});
const br=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM || undefined,
  args:process.env.SOFTWARE==="1"?["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--no-sandbox"]:[]});
try{
  const page=await br.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
  const errors=[],frames=[],assets=new Set();
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  page.on("pageerror",e=>errors.push(e.message));
  page.on("response",r=>{if(r.status()>=400)errors.push(r.status()+" "+r.url()); else if(r.url().includes("/rush-art/"))assets.add(new URL(r.url()).pathname);});
  await page.clock.install({time:new Date("2026-01-01T00:00:00Z")});
  await page.clock.pauseAt(new Date("2026-01-01T00:00:02Z"));
  await page.goto("http://127.0.0.1:"+port+"/rush?lang=en",{waitUntil:"networkidle",timeout:120000});
  for(let i=0;i<5;i++)await page.clock.fastForward(32);
  const start=page.getByRole("button",{name:"Start race",exact:true});
  await start.waitFor();
  assert.equal(await page.locator(".rush-world-markers i:not([hidden])").count(),4);
  async function capture(id){
    const data=await page.evaluate(()=>{
      const gl=document.querySelector("canvas").getContext("webgl2"), info=gl.getExtension("WEBGL_debug_renderer_info");
      return {buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],renderer:gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),
        phase:document.querySelector(".rush-page").dataset.phase,metres:document.querySelector('.rush-leaderboard [data-driver="0"] b')?.textContent,
        nitro:!!document.querySelector("[data-turbo=true]")};
    });
    await page.screenshot({type:"jpeg",quality:90,path:join(out,label+"-"+id+".jpg"),timeout:120000});
    frames.push({id,...data}); console.log(label,id,JSON.stringify(data));
  }
  await start.dispatchEvent("click");await page.clock.fastForward(16);await page.keyboard.press("Space");
  for(let i=0;i<8;i++) await page.clock.fastForward(54);
  await capture("nitro");
  assert.ok(frames[0].nitro,"solo turbo active");
  for(let i=0;i<85;i++){
    const distance=parseInt(await page.locator('.rush-leaderboard [data-driver="0"] b').innerText(),10);
    if(distance>=53)break;
    await page.clock.fastForward(80);
  }
  await capture("barricade");
  assert.ok(parseInt(frames[1].metres,10)>=53);
  assert.equal(errors.length,0,errors.join("\n"));assert.ok(assets.has("/rush-art/feel-contact.webp"));
  await writeFile(join(out,label+".json"),JSON.stringify({label,viewport:[960,540],clockStepped:true,errors,frames},null,2)+"\n");
}finally{await br.close();await host.close();}

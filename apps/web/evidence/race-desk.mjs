// Browser captures from normal solo code. The alternative changes only CSS on a paused race.
import {chromium} from "@playwright/test";
import {mkdir,writeFile} from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
const out=path.resolve(process.env.OUT??"test-results/race-desk");
const base=new URL(process.env.HOST_URL??"http://127.0.0.1:3826");
if(!["127.0.0.1","localhost","[::1]"].includes(base.hostname))throw Error("Local builds only");
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:process.env.SOFTWARE==="1"?["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-dev-shm-usage"]:[]});
try {
const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
page.setDefaultTimeout(100000);
const errors=[];page.on("pageerror",e=>errors.push(e.message));
await page.clock.install({time:new Date("2026-01-01T00:00:00Z")});
await page.goto(new URL("/rush?lang=ru",base).href,{waitUntil:"networkidle"});
await page.locator(".rush-world-markers i:not([hidden])").nth(3).waitFor();
await page.clock.pauseAt(new Date("2026-01-01T02:00:00Z"));
const facts=[];
async function shot(name) {
  facts.push(await page.evaluate(name=>{
  const gl=document.querySelector(".rush-scene canvas").getContext("webgl2"), ext=gl.getExtension("WEBGL_debug_renderer_info");
  return {name,viewport:[innerWidth,innerHeight],buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),station:document.querySelector(".rush-page").dataset.station,phase:document.querySelector(".rush-page").dataset.phase,visibleCars:document.querySelectorAll(".rush-world-markers i:not([hidden])").length,has3d:!document.querySelector(".rush-no-gl")};
  }, name));
  assert(facts.at(-1).has3d);
  await page.screenshot({type:"jpeg",quality:85,path:path.join(out,name+".jpg"),timeout:60000});
}
await page.getByRole("button",{name:"Начать заезд"}).dispatchEvent("click");
await page.locator('.rush-page[data-phase="countdown"]').waitFor();
assert.equal(await page.locator(".rush-start-signal strong").innerText(),"3");
await page.clock.fastForward(1050);assert.equal(await page.locator(".rush-start-signal strong").innerText(),"2");
await shot("01-lights");await page.clock.fastForward(1000);assert.equal(await page.locator(".rush-start-signal strong").innerText(),"1");
await page.clock.fastForward(1000);await page.locator('.rush-page[data-phase="racing"]').waitFor();
await page.clock.fastForward(1100);await page.clock.runFor(32);await page.keyboard.press("Space");
await page.clock.fastForward(300);await page.clock.runFor(32);
assert.equal(await page.locator(".rush-timing li[aria-current] .rush-nitro-stamp").count(),1);
assert.equal(await page.locator(".rush-timing li").count(),4);
await shot("02-pitwall");
const alt=await page.addStyleTag({content:`
.ar-signature{background:#f1eee3;clip-path:none;color:#192329}.ar-signature small{color:#343a3a}.ar-signature strong span{color:#b93f23}.ar-signature svg path:first-child{fill:#242a28}
.rush-timing{background:#f1eee3;color:#192329;border-left-color:#223032}.rush-timing-head{background:#e5c259;color:#191d1c}.rush-timing .rush-leaderboard li{background:#edece3;color:#1a2324;border-bottom:1px solid #cccfc7}.rush-timing .rush-leaderboard li[aria-current]{background:#bfd5d3}.rush-timing .rush-place,.rush-timing .rush-leaderboard li:first-child .rush-place,.rush-timing .rush-leaderboard b,.rush-you{color:#233536}
.rush-page .rush-metrics{background:#e9e7d7;color:#1b2526}.rush-metrics .rush-hud b,.rush-metrics .rush-hud>span,.rush-gear span,.rush-speed span{color:#35423c}.rush-gear b{color:#973b24}.ar-course{color:#142025;background:#ece9db}
`});
await shot("03-scrutineering-alternative");await alt.evaluate(e=>e.remove());
await page.clock.fastForward(179000);await page.clock.runFor(32);
await page.locator(".rush-podium").waitFor();assert.equal(await page.locator(".rush-podium-car").count(),3);
await page.locator(".rush-podium-car").evaluateAll(async nodes=>{await Promise.all(nodes.map(n=>n.decode())); if(nodes.some(n=>n.naturalWidth!==360))throw Error("Invalid podium fleet asset")});
await shot("04-classification");
await page.setViewportSize({width:390,height:844});
await page.goto(new URL("/rush?lang=kk",base).href,{waitUntil:"networkidle"});
await page.locator(".rush-world-markers i:not([hidden])").nth(3).waitFor();
await page.clock.runFor(160);await shot("05-kk-phone");
const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(overflow,false);
assert.deepEqual(errors,[]);await writeFile(path.join(out,"facts.json"),JSON.stringify({facts,errors,clock:"controlled solo snapshots; not FPS"},null,2));
} finally {await browser.close()}

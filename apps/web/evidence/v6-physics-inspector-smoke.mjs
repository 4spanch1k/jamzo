// Production WebGL page, not mocked DOM. Chrome executable optional.
import {chromium} from "@playwright/test";import {build,preview} from "vite";
import {mkdtempSync,mkdirSync} from "node:fs";import os from "node:os";import path from "node:path";import {fileURLToPath} from "node:url";import assert from "node:assert/strict";
const root=fileURLToPath(new URL("../",import.meta.url)),dist=mkdtempSync(path.join(os.tmpdir(),"jamzo-debug-")),out=path.resolve(process.argv[2]??"artifacts/physics-debug");mkdirSync(out,{recursive:true});
await build({root,configFile:path.join(root,"vite.config.ts"),build:{outDir:dist},logLevel:"error"});
const server=await preview({root,configFile:false,build:{outDir:dist},preview:{host:"127.0.0.1",port:0}}),browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
try{const page=await browser.newPage({viewport:{width:900,height:540},deviceScaleFactor:.8});const failures=[];page.on("pageerror",e=>failures.push(e.message));const base=server.resolvedUrls.local[0]+"rush?lang=en";
await page.goto(base);assert.equal(await page.locator(".rush-physics-inspector").count(),0);
await page.goto(base+"&physics=1");const panel=page.getByRole("complementary",{name:"Live contact physics inspector"});await panel.waitFor();
assert.equal(await panel.locator("svg polygon").count(),4);assert.equal(await panel.locator("svg circle").count(),4);
await panel.getByTitle("Inspect car 3").click();assert.equal(await panel.getByTitle("Inspect car 3").getAttribute("aria-pressed"),"true");
await page.getByRole("button",{name:"Start race",exact:true}).dispatchEvent("click");await page.waitForFunction(()=>Number(document.querySelector(".rush-page")?.dataset.station)>12,null,{timeout:120000});
await page.screenshot({path:path.join(out,"contact-inspector.png")});assert.deepEqual(failures,[]);console.log(await panel.innerText());
}finally{await browser.close();await server.close()}

// Four close inspection views of the actual /rush starting grid, not offline model renders.
import { chromium } from "@playwright/test";
import { build, preview } from "vite";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const web = fileURLToPath(new URL("../", import.meta.url));
const out = path.resolve(process.argv[2] || "artifacts/vehicles-v5");
await mkdir(out, { recursive: true });
const stage = await mkdtemp(path.join(tmpdir(), "v5-grid-"));
const plugin = {
	name: "rush-vehicle-model-inspection",
	enforce: "pre",
	transform(code, id) {
		if (!id.endsWith("/evidence/observe-frame.ts")) return;
		const marker = "window.jamzoEvidence = {";
		if (!code.includes(marker)) throw Error("Review the native capture hook");
		return code.replace(
			marker,
			`
    Object.assign(window,{vehicleQaWarm:()=>!!scene.getObjectByName("Almaty world horizon")?.visible && !!scene.getObjectByName("rush-body-lod-green"),inspectTeamCar:(team,side)=>{
      const rig=scene.getObjectByName("rush-body-lod-"+team);
      if(!rig)throw Error("Missing original loaded vehicle "+team);
      const centre=rig.getWorldPosition(new T.Vector3());
      const rotation=rig.getWorldQuaternion(new T.Quaternion());
      const lens=camera.clone();
      lens.fov=34; lens.position.set(side*3.75,1.80,5.05).applyQuaternion(rotation).add(centre);
      lens.lookAt(centre.clone().add(new T.Vector3(0,.61,0)));lens.updateProjectionMatrix();
      renderer.render(scene,lens);
      return {team,body:rig.getObjectByName("rush-coupe").children.filter(m=>m.visible).length,
       width:renderer.domElement.width,height:renderer.domElement.height,
       calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
    }, bakeTeamIcon:(team)=>{
      // Exact production geometries/materials in an isolated studio. These are UI assets, not evidence frames.
      const studio=new T.Scene(); studio.environment=scene.environment;
      const body=scene.getObjectByName("rush-body-lod-"+team).levels[0].object.clone(true);
      const wheels=scene.getObjectByName("rush-axle-lod-"+team).levels[0].object.clone(true);
      studio.add(body,wheels,new T.HemisphereLight(0xe2eaff,0x786f69,1.8));
      const key=new T.DirectionalLight(0xffebc4,3.2);key.position.set(-3.2,6.4,4.6);studio.add(key);
      const rim=new T.DirectionalLight(0xb8dbff,1.85);rim.position.set(3.4,2,-3);studio.add(rim);
      const w=720,h=288,target=new T.WebGLRenderTarget(w,h,{depthBuffer:true});target.texture.colorSpace=T.SRGBColorSpace;
      const lens=new T.OrthographicCamera(-2.57,2.57,1.028,-1.028,.1,50);
      lens.position.set(-7,2.55,3.3);lens.lookAt(0,.63,0);
      const oldClear=renderer.getClearColor(new T.Color()),oldAlpha=renderer.getClearAlpha(),previous=renderer.getRenderTarget();
      renderer.setClearColor(0x000000,0);renderer.setRenderTarget(target);renderer.clear();renderer.render(studio,lens);
      const px=new Uint8Array(w*h*4);renderer.readRenderTargetPixels(target,0,0,w,h,px);
      renderer.setRenderTarget(previous);renderer.setClearColor(oldClear,oldAlpha);target.dispose();
      const cv=document.createElement("canvas");cv.width=w;cv.height=h;
      const c=cv.getContext("2d"),img=c.createImageData(w,h);
      for(let y=0;y<h;y++)img.data.set(px.subarray((h-y-1)*w*4,(h-y)*w*4),y*w*4);
      c.putImageData(img,0,0);const small=document.createElement("canvas");small.width=360;small.height=144;
      const ctx=small.getContext("2d");ctx.imageSmoothingQuality="high";ctx.drawImage(cv,0,0,360,144);
      return small.toDataURL("image/webp",.93).split(",")[1];
    }});\n${marker}`,
		);
	},
};
const opts = {
	root: web,
	configFile: path.join(web, "vite.capture.config.ts"),
	plugins: [plugin],
	build: { outDir: path.join(stage, "dist") },
	logLevel: "warn",
};
await build(opts);
const server = await preview({
	...opts,
	configFile: false,
	preview: { host: "127.0.0.1", port: 0 },
});
let browser;
try {
	browser = await chromium.launch({
		headless: true,
		executablePath: process.env.CHROMIUM || undefined,
		args:
			process.env.SOFTWARE === "1"
				? [
						"--use-gl=angle",
						"--use-angle=swiftshader",
						"--enable-unsafe-swiftshader",
					]
				: [],
	});
	const page = await browser.newPage({
		viewport: { width: 768, height: 432 },
		deviceScaleFactor: 1,
	});
	const errors = [],
		results = [];
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text());
	});
	await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
	await page.goto(`${server.resolvedUrls.local[0]}rush?lang=en`, {
		waitUntil: "networkidle",
		timeout: 90000,
	});
	await page.waitForFunction(
		() =>
			window.vehicleQaWarm?.() &&
			window.inspectTeamCar &&
			window.jamzoEvidence?.read().geometryCount > 30,
		undefined,
		{ timeout: 120000 },
	);
	await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
	await page.clock.runFor(32);
	const client = await page.context().newCDPSession(page);
	async function shot(name) {
		const { data } = await client.send("Page.captureScreenshot", {
			format: "jpeg",
			quality: 92,
			fromSurface: true,
			captureBeyondViewport: false,
		});
		await writeFile(path.join(out, `${name}.jpg`), Buffer.from(data, "base64"));
	}
	await shot("grid");
	await page.addStyleTag({
		content: `.rush-overlay,.rush-world-markers,.rush-dash,.rush-start{visibility:hidden!important} .rush-page *:not(:has(canvas)):not(canvas){visibility:hidden!important} .rush-page canvas{visibility:visible!important}`,
	});
	for (const [team, side] of [
		["gt", -1],
		["red", 1],
		["yellow", -1],
		["green", 1],
	]) {
		const r = await page.evaluate(
			([team, side]) => window.inspectTeamCar(team, side),
			[team, side],
		);
		assert.equal(r.width, 768);
		assert.equal(r.height, 432);
		assert.ok(r.body > 2);
		results.push(r);
		await shot(team);
		if (process.env.BAKE_ICONS === "1") {
			const icon = await page.evaluate(
				(team) => window.bakeTeamIcon(team),
				team,
			);
			const dst = path.join(web, "public/rush-art/fleet-v5");
			await mkdir(dst, { recursive: true });
			await writeFile(
				path.join(dst, `podium-${team}.webp`),
				Buffer.from(icon, "base64"),
			);
		}
	}
	assert.deepEqual(errors, []);
	await writeFile(
		path.join(out, "facts.json"),
		`${JSON.stringify(
			{
				source:
					"/rush, real starting grid, inspection cameras; not a performance benchmark",
				browser: browser.version(),
				errors,
				results,
			},
			null,
			2,
		)}\n`,
	);
} finally {
	await browser?.close();
	await server.close();
}

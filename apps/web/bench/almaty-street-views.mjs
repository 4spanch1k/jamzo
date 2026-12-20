// Local QA-only camera, not part of the shipped application. Captures an actual
// frozen solo tick and a separately labelled street-level inspection of that scene.
import { build, preview } from "vite";
import { chromium } from "@playwright/test";
import { tmpdir } from "node:os";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
const web = resolve("apps/web"),
	out = process.argv[2];
if (!out)
	throw Error("node apps/web/bench/almaty-street-views.mjs OUTPUT_DIRECTORY");
await mkdir(out, { recursive: true });
const buildDir = await mkdtemp(join(tmpdir(), "rush-street-view-"));
const guard = (s, a, b) => {
	if (s.split(a).length !== 2) throw Error("Changed QA anchor: " + a);
	return s.replace(a, b);
};
const plug = {
	name: "street-inspection",
	enforce: "pre",
	transform(s, id) {
		if (id.endsWith("/rush.tsx")) {
			s =
				'import {tick as advanceReview} from "../../../games/almaty-rush/src/race";\n' +
				guard(
					s,
					"useState(startRace)",
					"useState(() => {const r=startRace();for(let i=0;i<40;i++)advanceReview(r);return r;})",
				);
			return guard(
				s,
				"const [run, setRun] = useState(0);",
				"const [run, setRun] = useState(1);",
			);
		}
		if (!id.endsWith("/rush-scene.tsx")) return;
		s = guard(
			s,
			"function render(now: number) {",
			"window.redrawStreet = () => { needsDraw = true; }; function render(now: number) {now=1666.666666667;",
		);
		s = guard(
			s,
			"const sampleQuality = renderQuality(baseRatio);",
			"const sampleQuality = () => undefined;",
		);
		s = guard(
			s,
			"updatePromenade(camera.position, r.seconds);",
			`
 if(new URL(location.href).searchParams.has("street")){
 const eye=new T.Object3D(), aim=new T.Object3D();
 place(eye,15,7.84,2.38); place(aim,27,18.1,.05);
 camera.position.copy(eye.position);camera.lookAt(aim.position);camera.fov=61;camera.updateProjectionMatrix();camera.updateMatrixWorld();
 }
 updatePromenade(camera.position, r.seconds);`,
		);
		s = guard(
			s,
			"gl.render(scene, camera);",
			`gl.render(scene, camera);
 window.__streetQA={camera:camera.position.toArray(),pose:r.distance,buffer:[gl.getContext().drawingBufferWidth,gl.getContext().drawingBufferHeight],
 calls:gl.info.render.calls,triangles:gl.info.render.triangles,loaded:!!scene.children.find(o=>o.name.startsWith("ArqaAtrium:"))};`,
		);
		return s;
	},
};
await build({
	root: web,
	configFile: join(web, "vite.config.ts"),
	plugins: [plug],
	build: { outDir: buildDir, emptyOutDir: false },
});
const server = await preview({
	root: web,
	configFile: false,
	build: { outDir: buildDir },
	preview: { host: "127.0.0.1", port: 0, open: false },
});
const br = await chromium.launch({
	headless: true,
	executablePath: process.env.CHROMIUM || undefined,
	args: [
		"--use-gl=angle",
		"--use-angle=swiftshader",
		"--enable-unsafe-swiftshader",
	],
});
try {
	const report = {};
	for (const k of ["race", "street"]) {
		const page = await br.newPage({
			viewport: { width: 1920, height: 1080 },
			deviceScaleFactor: 1,
		});
		const errors = [],
			failed = [];
		page.on("pageerror", (e) => errors.push(e.message));
		page.on("response", (r) => {
			if (r.status() >= 400 && r.url().includes("rush-art"))
				failed.push(r.url());
		});
		await page.goto(
			"http://127.0.0.1:" +
				server.httpServer.address().port +
				"/rush?lang=ru" +
				(k === "street" ? "&street=1" : ""),
			{ waitUntil: "networkidle", timeout: 90000 },
		);
		await page.waitForFunction(
			() =>
				window.__streetQA?.loaded &&
				window.__streetQA.buffer.join("x") === "1920x1080",
			{},
			{ timeout: 90000 },
		);
		if (k === "street")
			await page.addStyleTag({
				content:
					".rush-page :is(button, header, aside, footer, .rush-leaderboard,.rush-speedo,.rush-progress,.rush-logo,.rush-world-markers,.rush-overlay){visibility:hidden;}",
			});
		// The last asset callback may render the cached district shadow once.
		// Measure settled display passes, not a randomly selected shadow update.
		await page.evaluate(async () => {
			for (let i = 0; i < 3; i++) {
				window.redrawStreet();
				await new Promise((resolve) =>
					requestAnimationFrame(() => requestAnimationFrame(resolve)),
				);
			}
		});
		await page.screenshot({ path: join(out, k + ".png"), timeout: 120000 });
		report[k] = {
			...(await page.evaluate(() => window.__streetQA)),
			errors,
			failed,
		};
		if (errors.length || failed.length) throw Error(JSON.stringify(report[k]));
		await page.close();
	}
	await writeFile(
		join(out, "diagnostics.json"),
		JSON.stringify(report, null, 2),
	);
	console.log(report);
} finally {
	await br.close();
	await server.close();
	await rm(buildDir, { recursive: true, force: true });
}

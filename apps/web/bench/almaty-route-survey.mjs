// Fixed-station geometry inspection only. Camera, distance and car positions are
// staged; the resulting PNGs are not a recording, a live-input test or FPS data.
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { build, preview } from "vite";

const [output, beforeRef] = process.argv.slice(2);
if (!output || !beforeRef || !/^[0-9a-f]{7,40}$/.test(beforeRef)) {
	throw Error(
		"Usage: node apps/web/bench/almaty-route-survey.mjs OUTPUT_DIR VERIFIED_BEFORE_SHA",
	);
}
await mkdir(output, { recursive: true });
const temp = await mkdtemp(join(tmpdir(), "almaty-survey-"));
const frames = {};
const browser = await chromium.launch({
	executablePath: process.env.ALMATY_CHROME,
	args:
		process.env.ALMATY_SOFTWARE === "1"
			? [
					"--use-gl=angle",
					"--use-angle=swiftshader",
					"--enable-unsafe-swiftshader",
				]
			: [],
});

function replaceOnce(src, needle, replacement) {
	if (src.split(needle).length !== 2)
		throw Error("Survey anchor changed: " + needle);
	return src.replace(needle, replacement);
}
try {
	for (const version of ["before", "after"]) {
		const root = resolve("apps/web"),
			buildDir = join(temp, version);
		const survey = {
			name: "almaty-track-geometry-survey",
			enforce: "pre",
			transform(s, id) {
				if (!id.endsWith("/rush-scene.tsx")) return;
				if (version === "before") {
					s = execFileSync(
						"git",
						["show", beforeRef + ":apps/web/src/rush-scene.tsx"],
						{ encoding: "utf8" },
					);
				}
				s = replaceOnce(
					s,
					"const sampleQuality = renderQuality(baseRatio);",
					"const sampleQuality = () => undefined;",
				);
				s = replaceOnce(
					s,
					"const r = liveRace?.current ?? live.current;",
					`const original = liveRace?.current ?? live.current;
const m = Number(new URL(location.href).searchParams.get("station"));
const r = window.__surveyPose ??= {...original, distance:m, seconds:m/30,
	rivals:original.rivals.map((q,i)=>({...q, distance:m+6+i*3}))};`,
				);
				s = replaceOnce(
					s,
					"function render(now: number) {",
					"window.__surveyRedraw=()=>{needsDraw=true}; function render(now: number) {",
				);
				return replaceOnce(
					s,
					"gl.render(scene, camera);",
					`gl.render(scene, camera);
window.__surveyResult = {ready:scene.children.some(c=>c.name.startsWith("ArqaAtrium:"))
	&& !!scene.getObjectByName("Almaty world horizon")?.visible,
	m:r.distance,eye:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov,
	calls:gl.info.render.calls,triangles:gl.info.render.triangles,
	buffer:[gl.getContext().drawingBufferWidth,gl.getContext().drawingBufferHeight]};`,
				);
			},
		};
		await build({
			root,
			configFile: join(root, "vite.config.ts"),
			plugins: [survey],
			build: { outDir: buildDir },
		});
		const server = await preview({
			root,
			configFile: false,
			build: { outDir: buildDir },
			preview: { host: "127.0.0.1", port: 0 },
		});
		try {
			for (const m of version === "before" ? [308] : [308, 589, 492, 934]) {
				const page = await browser.newPage({
					viewport: { width: 854, height: 480 },
					deviceScaleFactor: 1,
					reducedMotion: "reduce",
				});
				try {
					await page.goto(
						`http://127.0.0.1:${server.httpServer.address().port}/rush?lang=ru&station=${m}`,
					);
					await page.waitForFunction(
						(m) =>
							window.__surveyResult?.ready && window.__surveyResult.m === m,
						m,
						{ timeout: 180000 },
					);
					await page.addStyleTag({
						content:
							".rush-scene > :not(.rush-circuit),.rush-world-markers,.rush-scene .rush-sky{visibility:hidden!important}",
					});
					await page.evaluate(async () => {
						for (let i = 0; i < 4; i++) {
							window.__surveyRedraw();
							await new Promise((r) =>
								requestAnimationFrame(() => requestAnimationFrame(r)),
							);
						}
					});
					const name = version + "-" + m;
					await page.screenshot({
						path: join(output, name + ".png"),
						timeout: 180000,
					});
					frames[name] = await page.evaluate(() => window.__surveyResult);
					await writeFile(
						join(output, "proof.json"),
						JSON.stringify(frames, null, 2),
					);
				} finally {
					await page.close();
				}
			}
		} finally {
			await server.close();
		}
	}
} finally {
	await browser.close();
	await rm(temp, { recursive: true, force: true });
}

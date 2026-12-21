// A real, uninterrupted live-framebuffer movie with wall timestamps, not an offline replay.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { build, preview } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url)),
	out = path.resolve(process.argv[2] || "artifacts/almaty-presented"),
	temp = await mkdtemp(path.join(os.tmpdir(), "almaty-present-")),
	dist = path.join(temp, "dist");
await mkdir(out, { recursive: true });
const width = Number(process.env.LAP_WIDTH || 768),
	height = Number(process.env.LAP_HEIGHT || 432),
	revision = execFileSync("git", ["rev-parse", "HEAD"], {
		cwd: root,
		encoding: "utf8",
	}).trim();
assert(
	[width, height].every((x) => Number.isInteger(x) && x >= 240 && x <= 1920),
);
await build({
	root,
	configFile: path.join(root, "vite.capture.config.ts"),
	build: { outDir: dist, emptyOutDir: true },
	logLevel: "warn",
});
const server = await preview({
	root,
	configFile: false,
	build: { outDir: dist },
	preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
	executablePath: process.env.CHROMIUM || undefined,
	headless: true,
	args:
		process.env.SOFTWARE === "1"
			? [
					"--use-gl=angle",
					"--use-angle=swiftshader",
					"--enable-unsafe-swiftshader",
				]
			: [],
});
try {
	const page = await browser.newPage({
			viewport: { width, height, impactOnly:process.env.IMPACT_ONLY==="1" },
			deviceScaleFactor: 1,
		}),
		errors = [];
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text());
	});
	page.on("response", (r) => {
		if (r.status() >= 400)
			errors.push(`${r.status()} ${new URL(r.url()).pathname}`);
	});
	await page.goto(`${server.resolvedUrls.local[0]}rush?lang=ru`, {
		waitUntil: "networkidle",
	});
	await page.waitForFunction(() => window.jamzoEvidence?.read().rivalDistances.length === 3, null, {timeout:120000});
	// A compact capture viewport still needs a 16:9 playfield; the phone stylesheet
	// would otherwise reserve part of it for separate touch buttons underneath.
	await page.addStyleTag({content:".rush-scene {width:100vw!important;height:100vh!important;min-height:0!important}"});
	await page.waitForFunction(([w,h])=>{
		const c=document.querySelector(".rush-scene canvas");return c?.width===w && c?.height===h;
	},[width,height]);
	// Let the idle grid upload its materials before starting the real wall-clock take.
	// This does not skip or pause any part of the race.
	await page.waitForTimeout(3500);
	const data = await page.evaluate(
		async ({ width, height, impactOnly, curveReview }) => {
			const canvas = document.querySelector(".rush-scene canvas"),
				gl = canvas.getContext("webgl2"),
				api = window.jamzoEvidence;
			const { lapLength, firstCentreGate } = api.read();
			const events = impactOnly ? [] : [
				[firstCentreGate+25, "ArrowLeft"], [firstCentreGate+45, "ArrowRight"],
				...(curveReview && lapLength>1000 ? [[350, "ArrowRight"], [418,"Space"], [455,"ArrowLeft"]] : [[lapLength*.47, "ArrowRight"], [lapLength*.5, "Space"], [lapLength*.56, "ArrowLeft"]]),
			].sort((a,b)=>a[0]-b[0]), inputs = [], frames = [];
			let firstImpactSeconds = null;
			let when = performance.now();
			let lastMetres = -1;
			const capture = (canvas, metres, seconds, turbo, hits, impact) => {
				if (canvas.width !== width || canvas.height !== height)
					throw Error("live capture buffer resized");
				if (frames.length > 4000) throw Error("record length limit");
				if (metres === lastMetres && frames.length > 0) return;
				lastMetres = metres;
				const t = performance.now() - when,
					frame = canvas.toDataURL("image/jpeg", 0.89).split(",")[1];
				frames.push({ t, metres, seconds, turbo, hits, impact, frame });
			};
			api.inspect("gameplay");
			const seed = api.read();
			if (seed.metres !== 0) throw Error("not on the starting grid");
			capture(canvas, 0, 0, 0, 0, 0);
			// The first synchronous readback can compile shaders for seconds on SwiftShader.
			// This is the still grid BEFORE Start is pressed, not racing time.
			// Begin wall timestamps only once that actual grid JPEG is ready.
			when=performance.now(); frames[0].t=0;
			await new Promise((resolve, reject) => {
				const timeout = setTimeout(
					() => reject(Error("wall clock race timeout")),
					180000,
				);
				window.jamzoPresented = (surface, m, s, turbo, hits, impact) => {
					try {
						capture(surface, m, s, turbo, hits, impact);
						if(hits>0 && firstImpactSeconds===null) firstImpactSeconds=s;
						if (impactOnly ? firstImpactSeconds!==null && s-firstImpactSeconds>=2 : m>=lapLength) {
							window.jamzoPresented = undefined;
							clearTimeout(timeout);
							resolve(true);
							return;
						}
						while (events.length && m >= events[0][0]) {
							const [, code] = events.shift();
							inputs.push({ m, code, t:performance.now()-when });
							queueMicrotask(() =>
								window.dispatchEvent(
									new KeyboardEvent("keydown", {
										code,
										key: code === "Space" ? " " : code,
										bubbles: true,
									}),
								),
							);
						}
					} catch (e) {
						window.jamzoPresented = undefined;
						clearTimeout(timeout);
						reject(e);
					}
				};
				document.querySelector(".rush-start button").click();
				document.activeElement?.blur?.();
			});
			return {
				frames,
				lapLength,
				inputs,
				renderer: gl.getParameter(
					gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL,
				),
			};
		},
		{ width, height, impactOnly:process.env.IMPACT_ONLY==="1", curveReview:process.env.CURVE_REVIEW==="1" },
	);
	const { frames, inputs, renderer } = data;
	assert.deepEqual(errors, []);
	const impactOnly = process.env.IMPACT_ONLY==="1";
	assert(frames[0].metres===0 && (impactOnly?frames.at(-1).hits>0:frames.at(-1).metres>=data.lapLength));
	assert(frames.length >= (impactOnly ? 5 : 12), "insufficient real rendered frames");
	if (!impactOnly) assert(inputs.some(x => x.code==="Space"));
	const durations = [],
		records = [],
		lines = ["ffconcat version 1.0"];
	for (let i = 0; i < frames.length; i++) {
		const { t, metres, seconds, turbo, hits, impact, frame } = frames[i],
			bytes = Buffer.from(frame, "base64"),
			id = `${String(i).padStart(4, "0")}.jpg`;
		const delta = i + 1 < frames.length ? (frames[i + 1].t - t) / 1000 : 0.04;
		if (i + 1 < frames.length) durations.push(delta);
		assert(delta > 0);
		await writeFile(path.join(temp, id), bytes);
		lines.push(`file '${id}'`, `duration ${delta.toFixed(6)}`);
		records.push({
			t,
			metres,
			seconds,
			turbo, hits, impact,
			sha256: createHash("sha256").update(bytes).digest("hex"),
		});
	}
	assert(
		new Set(records.map((f) => f.sha256)).size / records.length > 0.95,
		"duplicate framebuffer images",
	);
	const maxGap = Math.max(...durations);
	// Preserve the uncut diagnostic instead of removing slow periods or blending
	// images. A stalled take is NOT eligible to be presented as a smooth demo.
	const smoothCapture = maxGap < 2;
	console.log("Actual capture gap:", maxGap, "frames:", records.length);
	lines.push(`file '${String(frames.length - 1).padStart(4, "0")}.jpg'`);
	const ff = path.join(temp, "frames.ffconcat"),
		mp4 = path.join(temp, "real.mp4");
	await writeFile(ff, `${lines.join("\n")}\n`);
	execFileSync("ffmpeg", [
		"-v",
		"error",
		"-y",
		"-f",
		"concat",
		"-safe",
		"1",
		"-i",
		ff,
		"-fps_mode",
		"vfr",
		"-threads",
		"2",
		"-pix_fmt",
		"yuv420p",
		"-c:v",
		"libx264",
		"-crf",
		"18",
		"-movflags",
		"+faststart",
		mp4,
	]);
	const stream = JSON.parse(
		execFileSync(
			"ffprobe",
			[
				"-v",
				"error",
				"-show_entries",
				"stream=width,height,nb_frames,duration",
				"-of",
				"json",
				mp4,
			],
			{ encoding: "utf8" },
		),
	).streams[0];
	const wallSeconds = (frames.at(-1).t - frames[0].t) / 1000;
	assert(Math.abs(Number(stream.duration) - wallSeconds) < 0.18);
	assert(stream.width === width && stream.height === height);
	await copyFile(mp4, path.join(out, impactOnly ? "almaty-impact-take-live.mp4" : "almaty-entire-lap-live.mp4"));

	const clip = (at,duration,name) => {
		const start=Math.max(0,(at-records[0].t)/1000-1.25);
		execFileSync("ffmpeg",["-loglevel","error","-y","-ss",String(start),"-i",mp4,"-t",String(duration),"-c:v","libx264","-threads","2","-fps_mode","vfr","-movflags","+faststart",path.join(out,name)]);
	};
	const visibleImpact=records.filter(f=>f.impact>0 && f.hits>0).sort((a,b)=>b.impact-a.impact)[0];
	if(visibleImpact) clip(visibleImpact.t,7,"barrier-impact.mp4");
	const turn=inputs.find((x,i)=>x.code?.startsWith("Arrow") && inputs[i+1] && inputs[i+1].t-x.t>400 && inputs[i+1].code!==x.code);
	if(turn) clip(turn.t,8,"steering.mp4");
	if (!impactOnly && data.lapLength>1000 && process.env.CURVE_REVIEW==="1") {
		// Export actual presentations, not a nearest official tick projected after the take.
		const sectors = [["viaduct",308],["serpentine",423],["tunnel",624]];
		const stills = [];
		for (const [label, targetM] of sectors) {
			const selected = frames.reduce((best,frame)=>Math.abs(frame.metres-targetM)<Math.abs(best.metres-targetM)?frame:best);
			await writeFile(path.join(out,label+".jpg"),Buffer.from(selected.frame,"base64"));
			stills.push({label,targetM,actualM:selected.metres,wallMs:selected.t});
		}
		const start = records.filter(f=>f.metres<=345).at(-1) || records[0];
		const end = records.find(f=>f.metres>=492) || records.at(-1);
		const startS = Math.max(0, start.t/1000-0.05);
		const duration = (end.t-start.t)/1000 + 0.15;
		execFileSync("ffmpeg",["-loglevel","error","-y","-ss",String(startS),"-i",mp4,"-t",String(duration),"-c:v","libx264","-threads","2","-fps_mode","vfr","-movflags","+faststart",path.join(out,"serpentine-live.mp4")]);
		await writeFile(path.join(out,"review-sectors.json"),JSON.stringify({stills,turn:{firstM:start.metres,lastM:end.metres,startS,duration,observedInputs:inputs.filter(a=>a.t>=start.t&&a.t<=end.t),presentations:records.filter(f=>f.t>=start.t&&f.t<=end.t).length}},null,2));
	}
	await writeFile(
		path.join(out, "live-lap.json"),
		JSON.stringify(
			{
				revision,
				lapLength:data.lapLength, impactOnly,
				browser: browser.version(),
				renderer,
				width,
				height,
				method:
					"Uninterrupted real-time gameplay, native WebGL buffer captured immediately after actual renderer submissions using an opt-in QA build with adaptive resolution disabled. Gameplay/HUD logic unchanged; DOM HUD is not present in the framebuffer. Original intervals, no fake clock or interpolation. Readback overhead and software GPU preclude FPS conclusions.",
				wallSeconds,
				maxGapSeconds: maxGap,
				smoothCapture,
				frameCount: records.length,
				firstMetres: records[0].metres,
				lastMetres: records.at(-1).metres,
				inputs,
				stream,
				errors,
				records,
			},
			null,
			2,
		),
	);
	console.log(
		"Live lap:",
		records.length,
		"frames,",
		wallSeconds,
		"s,",
		records.at(-1).metres,
		"m, max gap",
		Math.max(...durations),
	);
} finally {
	await browser.close();
	await server.close();
	await rm(temp, { recursive: true, force: true });
}

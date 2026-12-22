// Runs an opt-in production build; never loads a public room or starts a game server.
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import { build, preview } from "vite";
import {
	features,
	ordered,
	displaySize,
	validate,
	summary,
	costs,
	interaction,
	html,
} from "./almaty-results.mjs";

const { values: o } = parseArgs({
	args: process.argv.slice(2).filter((x) => x !== "--"),
	options: {
		help: { type: "boolean" },
		software: { type: "boolean" },
		smoke: { type: "boolean" },
		"all-on": { type: "boolean" },
		"through-lap": { type: "boolean" },
		chrome: { type: "string" },
		modes: { type: "string" },
		components: { type: "string" },
		"pose-tape": { type: "string" },
		repeats: { type: "string" },
		frames: { type: "string" },
		warmup: { type: "string" },
		out: { type: "string" },
		"cpu-trace": { type: "boolean" },
		"quick-matrix": { type: "boolean" },
	},
});
if (o.help) {
	console.log(`pnpm benchmark:almaty
  Full run: installed Chrome (hardware required), 720p / 1080p / primary display native;
  three counterbalanced repetitions, eight independent switches and a 2×2 top-pair check.
  JSON, HTML, PNGs and a separately timed CPU/GC trace under artifacts/almaty-benchmark/.
  --modes=720p,1080p,1440p,native --repeats=3 --frames=120 --warmup=24 --out=DIR
  --through-lap Sample the deterministic race from tick 30 through the first actual lap crossing
  --pose-tape=FILE  Replay poses exported from another revision for matched visual profiling
  --all-on      Full-quality only, for comparing two game revisions at identical settings
  --components=vehicleDetails,postprocessing   Only these single holdouts and a matching all-on control
  --smoke       Only all-on and shadows-off, short single-repeat single-resolution run (not a release test)
  --quick-matrix Short cloud diagnostic matrix including all eight switches and pair; not a release test
  --software    Explicit headless SwiftShader diagnostic only: never labeled hardware
  --chrome=/path/to/chrome  override installed stable Chrome executable
  --cpu-trace   Include separate CPU/GC replay even in smoke/quick mode`);
	process.exit(0);
}
const subset = o.components?.split(",");
if (subset && (new Set(subset).size !== subset.length || subset.some(f => !features.includes(f)))) throw Error("Unknown or duplicate --components");
if ([o.smoke, o["quick-matrix"], o["all-on"], subset].filter(Boolean).length > 1)
	throw Error("Choose only one of --smoke, --quick-matrix, --components and --all-on.");
function integer(name, def, min, max) {
	const n = Number(o[name] ?? def);
	if (!Number.isInteger(n) || n < min || n > max)
		throw Error("Invalid --" + name + " (expected " + min + ".." + max + ")");
	return n;
}
const short = o.smoke || o["quick-matrix"],
	repeats = integer("repeats", short ? 1 : 3, 1, 50),
	frames = integer("frames", short ? 8 : 120, 2, 3600),
	warmup = integer("warmup", short ? 4 : 24, 1, 2400);
const modes = (o.modes ?? (short ? "720p" : "720p,1080p,native")).split(",");
if (
	new Set(modes).size !== modes.length ||
	modes.some((x) => !["720p", "1080p", "1440p", "native"].includes(x))
)
	throw Error("Unknown or duplicate --modes.");
let fixedTape;
if(o["pose-tape"]){
  fixedTape=JSON.parse(await readFile(o["pose-tape"],"utf8"));
  if(fixedTape.version!==1 || fixedTape.warmupFrames!==warmup || fixedTape.sampleFrames!==frames || fixedTape.throughLap!==!!o["through-lap"] || fixedTape.poses?.length!==warmup+frames || !/^[0-9a-f]{40}$/.test(fixedTape.revision)) throw Error("Pose tape format, revision, or sampling options mismatch");
  if(!fixedTape.poses.every((p,i)=>Number.isFinite(p.now) && (i===0 || p.now>fixedTape.poses[i-1].now) && Number.isFinite(p.race?.distance) && p.race?.rivals?.length===3)) throw Error("Invalid or unordered pose tape");
}
const web = fileURLToPath(new URL("../", import.meta.url)),
	root = path.resolve(web, "../..");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const out = path.resolve(
	o.out ?? path.join(root, "artifacts/almaty-benchmark", stamp),
);
await mkdir(out, { recursive: true });
const temp = await mkdtemp(path.join(os.tmpdir(), "jamzo-almaty-"));
const git = (...args) =>
	execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const report = {
	status: "incomplete",
	revision: git("rev-parse", "HEAD"),
	trackedDirty: !!git("status", "--porcelain", "--untracked-files=no"),
	date: new Date().toISOString(),
	os: [os.platform(), os.release(), os.arch()].join(" "),
	cpu: os.cpus()[0]?.model,
	availableCores: os.availableParallelism(),
	flags: {
		components: subset ?? null,
		poseTapeSource: fixedTape?.revision ?? null,
		neonUnderlightHoldout: process.env.JAMZO_ALMATY_NEON_HOLDOUT === "1",
		reflectionHoldout: process.env.JAMZO_RUSH_REFLECTION_HOLDOUT || null,
		software: !!o.software,
		smoke: !!o.smoke,
		allOn: !!o["all-on"],
		throughLap: !!o["through-lap"],
		quickMatrix: !!o["quick-matrix"],
		repeats,
		frames,
		warmup,
		modes,
	},
	resolutions: {},
	trials: [],
	cpuTraces: [],
};
async function save() {
	await writeFile(
		path.join(out, "results.json"),
		JSON.stringify(report, null, 2),
	);
	await writeFile(path.join(out, "index.html"), html(report));
}
let server, browser;
let screenshotSerial = 0;
const recordedShots = new Set();
try {
	await build({
		root: web,
		configFile: path.join(web, "vite.benchmark.config.ts"),
		mode: "production",
		build: { outDir: temp, emptyOutDir: false },
	});
	server = await preview({
		root: web,
		configFile: false,
		build: { outDir: temp },
		preview: { host: "127.0.0.1", port: 0, strictPort: true, open: false },
	});
	const port = server.httpServer.address().port;
	browser = await chromium.launch({
		headless: !!o.software,
		...(o.chrome ? { executablePath: o.chrome } : { channel: "chrome" }),
		args: o.software
			? [
					"--use-gl=angle",
					"--use-angle=swiftshader",
					"--enable-unsafe-swiftshader",
				]
			: [],
	});
	report.browser = browser.version();
	const browserSession = await browser.newBrowserCDPSession();
	const { gpu } = await browserSession.send("SystemInfo.getInfo");
	report.gpu = {
		webgl2: gpu.featureStatus?.webgl2,
		webgl: gpu.featureStatus?.webgl,
		devices: gpu.devices.map(
			({ vendorString, deviceString, driverVersion }) => ({
				vendorString,
				deviceString,
				driverVersion,
			}),
		),
	};
	await browserSession.detach();
	for (const [modeIndex, mode] of modes.entries()) {
		let size;
		let dpr = 1;
		if (mode === "native" && process.platform === "darwin") {
			size = displaySize(
				JSON.parse(
					execFileSync(
						"/usr/sbin/system_profiler",
						["SPDisplaysDataType", "-json"],
						{ encoding: "utf8", timeout: 60000 },
					),
				),
			);
			const actual = await browser.newPage({ viewport: null });
			const screen = await actual.evaluate(() => ({
				width: window.screen.width,
				height: window.screen.height,
				dpr: window.devicePixelRatio,
			}));
			await actual.close();
			// Preserve the host UI scale for native as well as matching the actual panel pixel count.
			dpr = screen.dpr;
			size.browserDesktop = screen;
		} else if (mode === "native") {
			const page = await browser.newPage({ viewport: null });
			size = await page.evaluate(() => ({
				width: Math.round(screen.width * devicePixelRatio),
				height: Math.round(screen.height * devicePixelRatio),
				source:
					"Browser-reported display; includes devicePixelRatio, not verified physical Mac panel.",
			}));
			await page.close();
		} else
			size = {
				width: mode === "720p" ? 1280 : mode === "1440p" ? 2560 : 1920,
				height: mode === "720p" ? 720 : mode === "1440p" ? 1440 : 1080,
				source:
					"Fixed drawing buffer, verified per frame; browser viewport uses device scale factor 1.",
			};
		const { width, height } = size;
		const viewport = {
			width: Math.round(width / dpr),
			height: Math.round(height / dpr),
		};
		if (
			Math.round(viewport.width * dpr) !== width ||
			Math.round(viewport.height * dpr) !== height
		)
			throw Error(
				"Cannot represent the native pixel dimensions exactly at active display DPR " +
					dpr,
			);
		size.viewport = viewport;
		size.deviceScaleFactor = dpr;
		report.resolutions[mode] = size;
		let fingerprint;
		async function trial(off, repeat, stage) {
			const page = await browser.newPage({
				viewport,
				deviceScaleFactor: dpr,
				reducedMotion: "no-preference",
			});
			const errors = [];
			page.on("pageerror", (e) => errors.push(e.message));
			try {
				const url = new URL("http://127.0.0.1:" + port + "/rush");
				url.searchParams.set("lang", "en");
				url.searchParams.set("rushOff", off.join(","));
				await page.bringToFront();
				await page.goto(url.href, {
					waitUntil: "networkidle",
					timeout: 120000,
				});
				await page.waitForFunction(
					() => typeof window.__almatyBenchmark?.run === "function",
					null,
					{ timeout: 90000 },
				);
				const cdp = await page.context().newCDPSession(page);
				await cdp.send("Performance.enable");
				const counters = async () =>
					Object.fromEntries(
						(await cdp.send("Performance.getMetrics")).metrics.map((m) => [
							m.name,
							m.value,
						]),
					);
				if (stage === "cpu-trace")
					await cdp.send("Tracing.start", {
						categories: "devtools.timeline,toplevel,v8,blink.user_timing",
						transferMode: "ReturnAsStream",
					});
				const before = await counters();
				const raw = await page.evaluate(
					(params) => window.__almatyBenchmark.run(params),
					{
						warmupFrames: warmup,
						fixedPoses: fixedTape?.poses,
						sampleFrames: frames,
						throughLap: !!o["through-lap"],
					},
				);
				const after = await counters();
				if (errors.length) throw Error("Browser errors: " + errors.join("; "));
				const kind = validate(raw, {
					width,
					height,
					off,
					frames,
					fingerprint,
					allowSoftware: o.software,
					webgl2Status: report.gpu.webgl2 ?? report.gpu.webgl,
				});
				fingerprint = raw.replayFingerprint;
				if (report.renderer && raw.renderer !== report.renderer)
					throw Error("Renderer changed between trials.");
				report.renderer = raw.renderer;
				report.rendererKind = kind;
				size.replayFingerprint = fingerprint;
				if (stage === "cpu-trace") {
					const finished = new Promise((resolve) =>
						cdp.once("Tracing.tracingComplete", resolve),
					);
					await cdp.send("Tracing.end");
					const { stream } = await finished;
					const chunks = [];
					for (;;) {
						const { eof, data, base64Encoded } = await cdp.send("IO.read", {
							handle: stream,
						});
						chunks.push(Buffer.from(data, base64Encoded ? "base64" : "utf8"));
						if (eof) break;
					}
					await cdp.send("IO.close", { handle: stream });
					const events = JSON.parse(
						Buffer.concat(chunks).toString("utf8"),
					).traceEvents;
					const start = events.find((e) => e.name === "almaty-sample-start");
					const end = events.find(
						(e) =>
							e.name === "almaty-sample-end" && (!start || e.pid === start.pid),
					);
					if (!start || !end || end.ts <= start.ts)
						throw Error(
							"CPU trace lacks the exact gameplay sampling interval.",
						);
					const inWindow = events.filter(
						(e) =>
							e.pid === start.pid &&
							e.tid === start.tid &&
							e.ph === "X" &&
							e.ts < end.ts &&
							e.ts + e.dur > start.ts,
					);
					const intervals = (names) => {
						const found = inWindow
							.filter((e) => names.includes(e.name))
							.map((e) => [
								Math.max(e.ts, start.ts),
								Math.min(e.ts + e.dur, end.ts),
							])
							.sort((a, b) => a[0] - b[0]);
						let total = 0,
							last = -Infinity;
						for (const [from, to] of found) {
							total += Math.max(0, to - Math.max(last, from));
							last = Math.max(last, to);
						}
						return {
							count: found.length,
							unionMs: total / 1000,
							maxMs: found.length
								? Math.max(...found.map(([a, b]) => (b - a) / 1000))
								: 0,
						};
					};
					const trace = {
						mode,
						scope:
							"Separate traced full-quality replay, main renderer thread only; GC categories are not CPU samples. Not part of timing matrix.",
						sampledMs: (end.ts - start.ts) / 1000,
						gc: intervals(["MajorGC", "MinorGC"]),
						minorGC: intervals(["MinorGC"]),
						majorGC: intervals(["MajorGC"]),
						runTask: intervals(["RunTask"]),
						script: intervals([
							"FunctionCall",
							"EvaluateScript",
							"RunMicrotasks",
						]),
					};
					const filename = "cpu-" + mode + ".json";
					await writeFile(
						path.join(out, filename),
						JSON.stringify({
							trace,
							events: inWindow
								.filter((e) =>
									[
										"MinorGC",
										"MajorGC",
										"RunTask",
										"FunctionCall",
										"EvaluateScript",
										"RunMicrotasks",
									].includes(e.name),
								)
								.map(({ name, ts, dur }) => ({
									name,
									timeMs: (ts - start.ts) / 1000,
									durationMs: dur / 1000,
								})),
						}),
					);
					report.cpuTraces.push({ ...trace, file: filename });
					return;
				}
				const shotKey = mode + "-" + (off.join("-") || "all-on");
				let png;
				if (!recordedShots.has(shotKey)) {
					png =
						String(++screenshotSerial).padStart(2, "0") +
						"-" +
						shotKey +
						".png";
					await page.screenshot({
						path: path.join(out, png),
						timeout: 120000,
						animations: "allow",
						scale: "device",
					});
					recordedShots.add(shotKey);
				}
				const cdpWindow = {
					scope:
						"Whole run incl. warmup and GPU result collection; not equivalent to render CPU.",
					heapUsedDeltaBytes: after.JSHeapUsedSize - before.JSHeapUsedSize,
					taskMs: (after.TaskDuration - before.TaskDuration) * 1000,
					scriptMs: (after.ScriptDuration - before.ScriptDuration) * 1000,
					layoutMs: (after.LayoutDuration - before.LayoutDuration) * 1000,
				};
				const row = {
					mode,
					stage,
					repeat,
					off,
					stats: summary(raw.samples),
					cdpWindow,
					png,
					raw,
				};
				report.trials.push(row);
				console.log(
					mode,
					stage,
					repeat,
					off.join("+") || "all on",
					row.stats.fps.toFixed(2) + " FPS",
					row.stats.meanMs.toFixed(2) + " ms",
				);
			} finally {
				await page.close();
			}
			await save();
		}
		const singles = subset ?? (o["all-on"] ? [] : o.smoke ? ["shadows"] : features);
		for (let n = 1; n <= repeats; n++) {
			for (const off of ordered(
				[[], ...singles.map((f) => [f])],
				0x43507 + n * 71 + modeIndex,
			))
				await trial(off, n, "singles");
		}
		const modeRows = () => report.trials.filter((x) => x.mode === mode);
		size.costs = costs(modeRows(), singles);
		if (!subset && !o.smoke && !o["all-on"]) {
			const pair = size.costs.slice(0, 2).map((x) => x.feature);
			for (let n = 1; n <= repeats; n++)
				for (const off of ordered(
					[[], [pair[0]], [pair[1]], pair],
					0x523415 + n * 97 + modeIndex,
				))
					await trial(off, n, "interaction");
			size.interaction = interaction(modeRows(), pair);
		}
		if (o["cpu-trace"] || (!short && !subset && !o["all-on"]))
			await trial([], 1, "cpu-trace");
		await save();
	}
	report.status = "complete";
	await save();
} catch (error) {
	report.status = "failed";
	report.error = String(error?.stack ?? error);
	await save();
	console.error(report.error);
	process.exitCode = 1;
} finally {
	await browser?.close();
	if (server) await server.close();
	await rm(temp, { recursive: true, force: true });
	console.log("Report:", path.join(out, "index.html"));
}

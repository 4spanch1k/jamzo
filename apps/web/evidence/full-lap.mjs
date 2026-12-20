// Uncut single-take capture. Does not use a clock shim, replay adapter or scene overrides.
import { chromium } from "@playwright/test";
import { build, preview } from "vite";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, rename, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const root = fileURLToPath(new URL("../", import.meta.url)),
	out = path.resolve(process.argv[2] || "artifacts/almaty-full-lap");
const run = await mkdtemp(path.join(os.tmpdir(), "almaty-lap-")),
	dist = path.join(run, "dist");
await mkdir(out, { recursive: true });
const viewport = {
	width: Number(process.env.LAP_WIDTH || 960),
	height: Number(process.env.LAP_HEIGHT || 540),
};
assert(
	Object.values(viewport).every(
		(v) => Number.isInteger(v) && v >= 320 && v <= 3840,
	),
);
const revision = execFileSync("git", ["rev-parse", "HEAD"], {
	cwd: root,
	encoding: "utf8",
}).trim();
const getHash = (s) => createHash("sha256").update(s).digest("hex");
await build({
	root,
	configFile: path.join(root, "vite.config.ts"),
	logLevel: "warn",
	build: { outDir: dist, emptyOutDir: true },
});
const server = await preview({
	root,
	configFile: false,
	build: { outDir: dist },
	preview: { host: "127.0.0.1", port: 0, open: false },
});
const browser = await chromium.launch({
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
try {
	const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
	const errors = [];
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text());
	});
	page.on("response", (r) => {
		if (r.status() >= 400)
			errors.push(r.status() + " " + new URL(r.url()).pathname);
	});
	await page.goto(server.resolvedUrls.local[0] + "rush?lang=ru", {
		waitUntil: "networkidle",
	});
	await page.locator(".rush-world-markers i:not([hidden])").nth(3).waitFor();
	const pose = () =>
		page.evaluate(() => {
			const canvas = document.querySelector(".rush-scene canvas"),
				gl = canvas.getContext("webgl2");
			return {
				m: parseInt(
					document.querySelector('.rush-leaderboard [data-driver="0"] b')
						.textContent,
					10,
				),
				phase: document.querySelector(".rush-page").dataset.phase,
				lap: document.querySelector(".rush-stage b").textContent,
				buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
			};
		});
	const first = await pose();
	assert(first.m === 0 && first.phase === "ready");
	// Capture the production WebGL canvas on its own presentation path. The
	// DOM HUD is intentionally excluded and documented; no copying of CSS/HUD.
	const stream = await page.evaluate(() => {
		const source = document.querySelector(".rush-scene canvas"),
			stream = source.captureStream(30);
		const mimeType = [
			"video/webm;codecs=vp8",
			"video/webm;codecs=vp9",
			"video/webm",
		].find((v) => MediaRecorder.isTypeSupported(v));
		if (!mimeType) throw Error("No native WebM video encoder");
		const rec = new MediaRecorder(stream, {
			mimeType,
			videoBitsPerSecond: 4500000,
		});
		const chunks = [];
		rec.ondataavailable = (event) => {
			if (event.data.size) chunks.push(event.data);
		};
		window.__stopMovie = () =>
			new Promise((resolve, reject) => {
				rec.onerror = (e) => reject(Error(e.message));
				rec.onstop = async () => {
					try {
						const blob = new Blob(chunks, { type: mimeType });
						const reader = new FileReader();
						reader.onload = () => resolve(String(reader.result).split(",")[1]);
						reader.onerror = reject;
						reader.readAsDataURL(blob);
					} catch (e) {
						reject(e);
					} finally {
						for (const t of stream.getTracks()) t.stop();
					}
				};
				rec.stop();
			});
		rec.start(500);
		return {
			mimeType,
			source: [source.width, source.height],
			track: {
				width: stream.getVideoTracks()[0].getSettings().width,
				height: stream.getVideoTracks()[0].getSettings().height,
				requestedMaxFPS: 30,
			},
		};
	});
	// Exercise production input handlers using the actual HUD, without setting race state.
	await page.evaluate(() => {
		const meter = () =>
			parseInt(
				document.querySelector('.rush-leaderboard [data-driver="0"] b')
					.textContent,
				10,
			);
		const events = [
			[5, "ArrowLeft"],
			[16, "Space"],
			[75, "ArrowRight"],
			[91, "ArrowRight"],
			[126, "ArrowLeft"],
			[166, "ArrowRight"],
			[202, "Space"],
		];
		window.__lapInputs = [];
		window.__lapHistory = [];
		function step() {
			const m = meter();
			const canvas = document.querySelector(".rush-scene canvas"),
				gl = canvas.getContext("webgl2");
			window.__lapHistory.push({
				time: Date.now() / 1000,
				m,
				phase: document.querySelector(".rush-page").dataset.phase,
				lap: document.querySelector(".rush-stage b").textContent,
				buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
			});
			while (events.length && m >= events[0][0]) {
				const [, code] = events.shift();
				window.dispatchEvent(
					new KeyboardEvent("keydown", {
						code,
						key: code === "Space" ? " " : code,
						bubbles: true,
					}),
				);
				window.__lapInputs.push({ metres: m, code });
			}
			if (m < 290) requestAnimationFrame(step);
		}
		requestAnimationFrame(step);
	});
	await page
		.getByRole("button", { name: "Начать заезд", exact: true })
		.dispatchEvent("click");
	await page.evaluate(() => document.activeElement?.blur?.());
	const begin = performance.now();
	await page.waitForFunction(
		() =>
			parseInt(
				document.querySelector('.rush-leaderboard [data-driver="0"] b')
					.textContent,
				10,
			) >= 253,
		{},
		{ timeout: 60000 },
	);
	const last = await pose();
	const bytes = Buffer.from(
			await page.evaluate(() => window.__stopMovie()),
			"base64",
		),
		elapsed = (performance.now() - begin) / 1000;
	const history = await page.evaluate(() => window.__lapHistory);
	assert(
		first.m === 0 &&
			last.m >= 240 &&
			history.some((x) => x.lap.startsWith("2")),
		"full race lap not covered",
	);
	console.log(
		"Source",
		stream,
		"HUD metres:",
		first.m,
		last.m,
		"wall recording:",
		elapsed,
	);
	const inputs = await page.evaluate(() => window.__lapInputs);
	assert(
		inputs.some((i) => i.code === "Space") &&
			inputs.some((i) => i.code === "ArrowLeft"),
	);
	assert.deepEqual(errors, []);
	const raw = path.join(run, "source.webm"),
		video = path.join(run, "almaty-full-lap.mp4");
	await writeFile(raw, bytes);
	execFileSync("ffmpeg", [
		"-v",
		"error",
		"-y",
		"-i",
		raw,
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
		video,
	]);
	const encoded = JSON.parse(
		execFileSync(
			"ffprobe",
			[
				"-v",
				"error",
				"-show_entries",
				"stream=codec_name,width,height,duration,nb_frames",
				"-of",
				"json",
				video,
			],
			{ encoding: "utf8" },
		),
	).streams[0];
	const signatures = execFileSync(
		"ffmpeg",
		["-v", "error", "-i", video, "-map", "0:v:0", "-f", "framemd5", "-"],
		{ encoding: "utf8" },
	)
		.split("\n")
		.filter((l) => l && !l.startsWith("#"))
		.map((l) => l.split(",").at(-1).trim());
	const distinct = new Set(signatures).size;
	const pts = JSON.parse(
		execFileSync(
			"ffprobe",
			[
				"-v",
				"error",
				"-show_entries",
				"frame=best_effort_timestamp_time",
				"-of",
				"json",
				video,
			],
			{ encoding: "utf8" },
		),
	).frames.map((x) => Number(x.best_effort_timestamp_time));
	const gaps = pts.slice(1).map((v, i) => v - pts[i]);
	console.log(
		"encoded",
		encoded,
		distinct,
		"unique frames; max gap",
		Math.max(...gaps),
	);
	assert(
		distinct >= 12 && encoded.duration >= 6,
		"not enough real time/pictures for a full lap",
	);
	assert(
		Math.abs(Number(encoded.duration) - elapsed) < 2.5,
		"encoder did not cover actual race",
	);
	await rename(video, path.join(out, "almaty-full-lap.mp4"));
	const gpu = await (await browser.newBrowserCDPSession()).send(
		"SystemInfo.getInfo",
	);
	const summary = {
		revision,
		mode: "Uncut, wall-clock capture directly from the real WebGL canvas of the unmodified production game; original presentation timestamps, no fake clock or interpolation. The HTML HUD is not in this video. HUD progress and inputs are logged, not composited. Not a speed benchmark.",
		viewport,
		browser: browser.version(),
		gpu: gpu.gpu.devices?.map((x) => x.deviceString),
		start: first.m,
		end: last.m,
		elapsed,
		unique: distinct,
		maxSampleGapSeconds: Math.max(...gaps),
		encoded,
		errors,
		inputs,
		stream,
		sourceFrames: Number(encoded.nb_frames),
		sourceSha256: getHash(bytes),
		hud: history.map((h) => ({ ...h, time: h.time - history[0].time })),
	};
	await writeFile(
		path.join(out, "full-lap.json"),
		JSON.stringify(summary, null, 2),
	);
	console.log(
		JSON.stringify({
			elapsed,
			frames: Number(encoded.nb_frames),
			distinct,
			start: first.m,
			end: last.m,
			maxGap: Math.max(...gaps),
			encoded,
		}),
	);
} finally {
	await browser.close();
	await server.close();
	await rm(run, { recursive: true, force: true });
}

// Uncut single-take capture. Does not use a clock shim, replay adapter or scene overrides.
import { chromium } from "@playwright/test";
import { build, preview } from "vite";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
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
const lapEnd = 1055; // first complete lap of the current 1054.160 m route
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
	page.setDefaultTimeout(90000);
	const errors = [],
		frames = [];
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
					document.querySelector('.rush-leaderboard [data-driver="0"]')
						.dataset.distance,
					10,
				),
				phase: document.querySelector(".rush-page").dataset.phase,
				lap: document.querySelector(".rush-stage b").textContent,
				buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
			};
		});
	const first = await pose();
	assert(first.m === 0 && first.phase === "ready");
	const capture = async () => {
		const start = performance.now();
		const bytes = await page.screenshot({
			type: "jpeg",
			quality: 92,
			timeout: 20000,
		});
		const end = performance.now(),
			sample = await pose(),
			id = String(frames.length).padStart(4, "0") + ".jpg";
		await writeFile(path.join(run, id), bytes);
		frames.push({
			id,
			t: (end + start) / 2000,
			uncertaintySeconds: (end - start) / 2000,
			sha256: getHash(bytes),
			...sample,
		});
		return sample;
	};
	await capture();
	// Exercise production input handlers using the actual HUD, without setting race state.
	await page.evaluate((lapEnd) => {
		const meter = () =>
			parseInt(
				document.querySelector('.rush-leaderboard [data-driver="0"]')
					.dataset.distance,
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
			[249, "ArrowLeft"],
			[350, "ArrowRight"],
			[420, "ArrowLeft"],
			[610, "Space"],
			[780, "ArrowRight"],
			[938, "ArrowLeft"],
		];
		window.__lapInputs = [];
		function step() {
			const m = meter();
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
			if (m < lapEnd) requestAnimationFrame(step);
		}
		requestAnimationFrame(step);
	}, lapEnd);
	await page
		.getByRole("button", { name: "Начать заезд", exact: true })
		.dispatchEvent("click");
	await page.evaluate(() => document.activeElement?.blur?.());
	const begin = performance.now();
	for (;;) {
		const s = await capture();
		if (s.m >= lapEnd) break;
		assert(
			s.phase !== "wrecked" && s.phase !== "finished",
			"round stopped early",
		);
		assert(performance.now() - begin < 180000, "lap timeout");
	}
	const inputs = await page.evaluate(() => window.__lapInputs);
	assert(
		inputs.some((i) => i.code === "Space") &&
			inputs.some((i) => i.code === "ArrowLeft"),
	);
	assert.deepEqual(errors, []);
	assert(frames.length >= 12, "too few actual presentations for footage");
	const gaps = frames.slice(1).map((f, i) => f.t - frames[i].t);
	assert(gaps.every((g) => g > 0));
	assert(frames.every((f, i) => !i || f.m >= frames[i - 1].m));
	const distinct = new Set(frames.map((f) => f.sha256)).size;
	assert(distinct >= 12);
	const elapsed = frames.at(-1).t - frames[0].t;
	const lines = ["ffconcat version 1.0"];
	for (let i = 0; i < frames.length; i++)
		lines.push(
			"file '" + frames[i].id + "'",
			"duration " + (gaps[i] || 0.04).toFixed(6),
		);
	lines.push("file '" + frames.at(-1).id + "'");
	const manifest = path.join(run, "frames.ffconcat");
	await writeFile(manifest, lines.join("\n") + "\n");
	const video = path.join(out, "almaty-full-lap.mp4");
	execFileSync("ffmpeg", [
		"-v",
		"error",
		"-y",
		"-f",
		"concat",
		"-safe",
		"1",
		"-i",
		manifest,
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
	assert.equal(encoded.width, viewport.width);
	assert.equal(encoded.height, viewport.height);
	assert(Math.abs(Number(encoded.duration) - elapsed) < 0.22);
	const gpu = await (await browser.newBrowserCDPSession()).send(
		"SystemInfo.getInfo",
	);
	const summary = {
		revision: execFileSync("git", ["rev-parse", "HEAD"], {
			cwd: root,
			encoding: "utf8",
		}).trim(),
		mode: "Unmodified production solo /rush. One continuous wall-clock take. No fake clock, no cuts, no interpolation, no scene overrides; each JPEG is a real browser screenshot. This is not a benchmark. Approximate screenshot time is the midpoint of each capture; metres read from HUD immediately after.",
		viewport,
		browser: browser.version(),
		gpu: gpu.gpu.devices?.map((x) => x.deviceString),
		start: first.m,
		end: frames.at(-1).m,
		elapsed,
		unique: distinct,
		maxSampleGapSeconds: Math.max(...gaps),
		encoded,
		errors,
		inputs,
		frames: frames.map((f) => ({ ...f, t: f.t - frames[0].t })),
	};
	await writeFile(
		path.join(out, "full-lap.json"),
		JSON.stringify(summary, null, 2),
	);
	console.log(
		JSON.stringify({
			elapsed,
			frames: frames.length,
			distinct,
			start: first.m,
			end: frames.at(-1).m,
			maxGap: Math.max(...gaps),
			encoded,
		}),
	);
} finally {
	await browser.close();
	await server.close();
	await rm(run, { recursive: true, force: true });
}

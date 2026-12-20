// Offline frame export of contiguous production solo gameplay. This is never a wall-time FPS test.
import { chromium } from "@playwright/test";
import { build, preview } from "vite";
import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
const web = fileURLToPath(new URL("../", import.meta.url)),
	out = path.resolve(process.argv[2] || "artifacts/stepped-lap");
const rev = execFileSync("git", ["rev-parse", "HEAD"], {
	cwd: web,
	encoding: "utf8",
}).trim();
const temp = await mkdtemp(path.join(os.tmpdir(), "almaty-frames-")),
	dist = path.join(temp, "dist");
await mkdir(out, { recursive: true });
const width = Number(process.env.LAP_WIDTH || 960),
	height = Number(process.env.LAP_HEIGHT || 540),
	fps = 15;
assert([width, height].every((i) => Number.isInteger(i) && i > 100));
const opts = {
	root: web,
	build: { outDir: dist, emptyOutDir: true },
	configFile: path.join(web, "vite.capture.config.ts"),
	logLevel: "warn",
};
await build(opts);
const server = await preview({
	...opts,
	configFile: false,
	preview: { host: "127.0.0.1", port: 0 },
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
	const page = await browser.newPage({
		viewport: { width, height },
		deviceScaleFactor: 1,
	});
	const errors = [],
		frames = [];
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("response", (r) => {
		if (r.status() >= 400)
			errors.push(r.status() + " " + new URL(r.url()).pathname);
	});
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text());
	});
	await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
	await page.goto(server.resolvedUrls.local[0] + "rush?lang=ru", {
		waitUntil: "networkidle",
	});
	await page.locator(".rush-world-markers i:not([hidden])").nth(3).waitFor();
	await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
	await page.clock.runFor(48);
	const sample = () => page.evaluate(() => window.jamzoEvidence.read());
	await page
		.getByRole("button", { name: "Начать заезд", exact: true })
		.dispatchEvent("click");
	await page.evaluate(() => document.activeElement?.blur?.());
	const cdp = await page.context().newCDPSession(page);
	const input = new Map([
		[9, "ArrowLeft"],
		[12, "Space"],
		[29, "ArrowRight"],
		[36, "ArrowRight"],
		[54, "ArrowLeft"],
	]);
	let clock = 0,
		prev = -1;
	for (let i = 0; i < 200; i++) {
		if (i) {
			const to = Math.round((i * 1000) / fps),
				delta = to - clock;
			await page.clock.fastForward(delta - 32);
			await page.clock.runFor(32);
			clock = to;
		}
		if (input.has(i)) await page.keyboard.press(input.get(i));
		const s = await sample();
		assert.deepEqual(s.drawingBuffer, [width, height]);
		assert.equal(s.view, "gameplay");
		assert(s.metres > prev || i === 0);
		prev = s.metres;
		const { data } = await cdp.send("Page.captureScreenshot", {
			format: "jpeg",
			quality: 91,
			fromSurface: true,
			optimizeForSpeed: true,
			captureBeyondViewport: false,
		});
		assert.deepEqual(s, await sample());
		const bytes = Buffer.from(data, "base64"),
			id = String(i).padStart(4, "0") + ".jpg";
		await writeFile(path.join(temp, id), bytes);
		frames.push({
			i,
			metres: s.metres,
			seconds: s.seconds,
			turbo: s.turbo,
			buffer: s.drawingBuffer,
			hash: createHash("sha256").update(bytes).digest("hex"),
		});
		if (i % 15 === 0) console.log("Export", i, s.metres);
		if (s.metres >= 242) break;
	}
	assert.equal(frames[0].metres, 0);
	assert(frames.at(-1).metres >= 240);
	assert(new Set(frames.map((f) => f.hash)).size > frames.length * 0.95);
	assert.deepEqual(errors, []);
	const dest = path.join(out, "almaty-full-lap-frame-export.mp4");
	execFileSync("ffmpeg", [
		"-v",
		"error",
		"-y",
		"-framerate",
		String(fps),
		"-i",
		path.join(temp, "%04d.jpg"),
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
		dest,
	]);
	const stream = JSON.parse(
		execFileSync(
			"ffprobe",
			[
				"-v",
				"error",
				"-show_entries",
				"stream=width,height,duration,nb_frames",
				"-of",
				"json",
				dest,
			],
			{ encoding: "utf8" },
		),
	).streams[0];
	assert.equal(Number(stream.nb_frames), frames.length);
	assert.equal(stream.width, width);
	assert.equal(stream.height, height);
	const report = {
		revision: rev,
		method:
			"Controlled-clock export of an uninterrupted real 240 m solo lap: production 60 Hz physics, standard HUD and inputs, no camera overrides, no cuts/interpolation. This is an offline frame export, NOT wall-clock performance.",
		browser: browser.version(),
		fps,
		stream,
		frames,
		errors,
	};
	await writeFile(
		path.join(out, "stepped-lap.json"),
		JSON.stringify(report, null, 2),
	);
	console.log(stream, frames.at(-1));
} finally {
	await browser.close();
	await server.close();
	await rm(temp, { recursive: true, force: true });
}

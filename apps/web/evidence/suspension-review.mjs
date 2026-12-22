// Controlled-time slow motion, not a framerate recording. Source frames are
// sampled from the live /rush entry with real keyboard input and the inspection lens.
import { chromium } from "@playwright/test";
import { build, preview } from "vite";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";
const web = fileURLToPath(new URL("../", import.meta.url)),
	out = path.resolve(process.argv[2] || "artifacts/suspension");
await mkdir(out, { recursive: true });
const dir = await mkdtemp(path.join(tmpdir(), "rush-wheel-film-")),
	width = 768,
	height = 432;
const opts = {
	root: web,
	configFile: path.join(web, "vite.capture.config.ts"),
	build: { outDir: path.join(dir, "dist") },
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
		viewport: { width, height },
		deviceScaleFactor: 1,
	});
	const errors = [];
	page.on("pageerror", (e) => {
		errors.push(e.message);
		console.error(e.message);
	});
	page.on("console", (m) => {
		if (m.type() === "error") { errors.push(m.text()); console.error(m.text()); }
	});
	await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
	await page.goto(server.resolvedUrls.local[0] + "rush?lang=en", {
		waitUntil: "networkidle",
	});
	await page.waitForFunction(
		() => window.jamzoEvidence?.read().geometryCount > 30,
		undefined,
		{ timeout: 120_000 },
	);
	await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
	await page.clock.runFor(48);
	await page
		.getByRole("button", { name: "Start race", exact: true })
		.dispatchEvent("click");
	if(await page.locator(".rush-page").getAttribute("data-phase")==="countdown") await page.clock.fastForward(3010);
	await page.evaluate(() => document.activeElement?.blur());
	// These markers are projected with the race camera, not the close-up lens.
	await page.addStyleTag({
		content: ".rush-world-markers { visibility: hidden }",
	});
	const client = await page.context().newCDPSession(page),
		samples = [];
	for (let i = 0; i < 49; i++) {
		if (i === 3) await page.keyboard.press("ArrowLeft");
		if (i === 7) await page.keyboard.press("Space");
		if (i === 27) await page.keyboard.press("ArrowRight");
		if (i)
			await page.clock.runFor(
				Math.round((i * 1000) / 30) - Math.round(((i - 1) * 1000) / 30),
			);
		const state = await page.evaluate(() => {
			window.jamzoEvidence.inspect("inspection-car");
			return window.jamzoEvidence.read();
		});
		assert.equal(state.view, "inspection-car");
		assert.deepEqual(state.drawingBuffer, [width, height]);
		if (i) assert(state.seconds > samples.at(-1).seconds);
		const { data } = await client.send("Page.captureScreenshot", {
			format: "jpeg",
			quality: 92,
			fromSurface: true,
			captureBeyondViewport: false,
		});
		await writeFile(
			path.join(dir, `${String(i).padStart(3, "0")}.jpg`),
			Buffer.from(data, "base64"),
		);
		samples.push({
			seconds: state.seconds,
			metres: state.metres,
			x: state.playerX,
			turbo: state.turbo,
			...state.suspension,
		});
		if ([0, 8, 16, 32, 48].includes(i))
			await writeFile(
				path.join(out, `frame-${String(i).padStart(2, "0")}.jpg`),
				Buffer.from(data, "base64"),
			);
	}
	assert(samples.some((s) => s.x < -0.2));
	assert(samples.some((s) => s.turbo > 0));
	assert.deepEqual(errors, []);
	execFileSync("ffmpeg", [
		"-v",
		"error",
		"-y",
		"-framerate",
		"10",
		"-i",
		path.join(dir, "%03d.jpg"),
		"-c:v",
		"libx264",
		"-pix_fmt",
		"yuv420p",
		"-crf",
		"17",
		"-movflags",
		"+faststart",
		path.join(out, "suspension-slow-motion.mp4"),
	]);
	await writeFile(
		path.join(out, "suspension-capture.json"),
		JSON.stringify(
			{
				kind: "contiguous simulation-clock /rush inspection view (3x slow motion); not wall-clock or FPS evidence",
				width,
				height,
				errors,
				samples,
			},
			null,
			2,
		),
	);
	console.log(
		"Captured " +
			samples.length +
			" real frames, " +
			samples[0].seconds +
			"–" +
			samples.at(-1).seconds +
			" simulated seconds.",
	);
} finally {
	await browser?.close();
	await server.close();
}

// Record frames Chromium really presented. No fake clock, frame interpolation or scene overrides.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
const base = new URL(process.env.HOST_URL || "http://127.0.0.1:3001");
if (!["127.0.0.1", "localhost", "[::1]"].includes(base.hostname))
	throw Error("Local QA server only");
const out = path.resolve(process.env.OUT || "test-results/almaty-clip");
await mkdir(out, { recursive: true });
const dir = await mkdtemp(path.join(out, "frames-"));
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
		viewport: { width: 768, height: 432 },
		deviceScaleFactor: 1,
	});
	const errors = [];
	page.on("pageerror", (e) => errors.push(e.message));
	await page.goto(new URL("/rush?lang=en", base).href, {
		waitUntil: "networkidle",
	});
	await page.locator(".rush-world-markers i:not([hidden])").nth(3).waitFor();
	const cdp = await page.context().newCDPSession(page);
	const frames = [];
	cdp.on("Page.screencastFrame", (event) => {
		frames.push({ data: event.data, time: event.metadata.timestamp });
		void cdp
			.send("Page.screencastFrameAck", { sessionId: event.sessionId })
			.catch((e) => errors.push(e.message));
	});
	await cdp.send("Page.startScreencast", {
		format: "jpeg",
		quality: 90,
		everyNthFrame: 1,
	});
	// Warm up the capture transport on the lobby frame; discard it before racing footage.
	await page.getByRole("button", { name: "Start race", exact: true }).click();
	await page.locator(".rush-page[data-phase=racing]").waitFor();
	await page.keyboard.press("ArrowLeft");
	await page.keyboard.press("Space");
	const distance = page.locator('.rush-leaderboard [data-driver="0"]');
	const startMetres = parseInt(await distance.getAttribute("data-distance"), 10);
	frames.length = 0;
	await delay(2200);
	await page.keyboard.press("ArrowRight");
	await delay(4600);
	await cdp.send("Page.stopScreencast");
	const racing = await page.locator(".rush-page").getAttribute("data-phase");
	const endMetres = parseInt(await distance.getAttribute("data-distance"), 10);
	if (
		racing !== "racing" ||
		endMetres <= startMetres + 20 ||
		errors.length ||
		frames.length < 2
	) {
		throw Error(
			JSON.stringify({
				racing,
				startMetres,
				endMetres,
				errors,
				frames: frames.length,
			}),
		);
	}
	const durations = frames.slice(1).map((f, i) => f.time - frames[i].time);
	const elapsed = frames.at(-1).time - frames[0].time;
	const gaps = durations.filter((t) => t > 0).sort((a, b) => a - b);
	// Keep exactly one uninterrupted portion with original timestamps, not a montage.
	const spans = [];
	let start = 0;
	for (let next = 1; next <= frames.length; next++) {
		if (next !== frames.length && durations[next - 1] <= 1.25) continue;
		spans.push({
			start,
			end: next,
			seconds: frames[next - 1].time - frames[start].time,
		});
		start = next;
	}
	const chosen = spans
		.filter((s) => s.end - s.start >= 12 && s.seconds >= 3)
		.sort((a, b) => b.seconds - a.seconds)[0];
	const report = {
		realTime: true,
		mode: "solo production /rush",
		viewport: [768, 432],
		startMetres,
		endMetres,
		elapsedSeconds: elapsed,
		presentedFrames: frames.length,
		excerpt: chosen
			? {
					startSeconds: frames[chosen.start].time - frames[0].time,
					endSeconds: frames[chosen.end - 1].time - frames[0].time,
					frames: chosen.end - chosen.start,
				}
			: null,
		maxGapSeconds: Math.max(...gaps),
		browser: browser.version(),
		softwareRequested: process.env.SOFTWARE === "1",
	};
	await writeFile(path.join(out, "clip.json"), JSON.stringify(report, null, 2));
	console.log(report);
	if (!chosen)
		throw Error(
			"No continuous usable three-second segment; see full capture statistics",
		);
	const selected = frames.slice(chosen.start, chosen.end);
	const lines = [];
	for (const [i, f] of selected.entries()) {
		const name = `${String(i).padStart(4, "0")}.jpg`;
		await writeFile(path.join(dir, name), Buffer.from(f.data, "base64"));
		lines.push(
			`file '${name}'`,
			`duration ${Math.max(0.001, i + 1 < selected.length ? durations[chosen.start + i] : gaps[Math.floor(gaps.length / 2)]).toFixed(6)}`,
		);
	}
	lines.push(`file '${String(selected.length - 1).padStart(4, "0")}.jpg'`);
	await writeFile(path.join(dir, "frames.ffconcat"), `${lines.join("\n")}\n`);
	execFileSync(
		"ffmpeg",
		[
			"-hide_banner",
			"-loglevel",
			"error",
			"-y",
			"-f",
			"concat",
			"-safe",
			"1",
			"-i",
			path.join(dir, "frames.ffconcat"),
			"-fps_mode",
			"vfr",
			"-pix_fmt",
			"yuv420p",
			"-c:v",
			"libx264",
			"-crf",
			"18",
			"-movflags",
			"+faststart",
			path.join(out, "almaty-rush.mp4"),
		],
		{ stdio: "inherit" },
	);
} finally {
	await browser.close();
}

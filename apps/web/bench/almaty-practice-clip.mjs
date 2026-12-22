// Run only against a local production-mode build using vite.drift-qa.config.ts.
// Captures immediately after the real renderer paints; does not advance or slow the race clock.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
const base = new URL(process.env.HOST_URL || "http://127.0.0.1:3001");
if (!["127.0.0.1", "localhost", "[::1]"].includes(base.hostname))
	throw Error("Local only");
const out = resolve(process.env.OUT || "test-results/almaty-drift-practice");
await mkdir(out, { recursive: true });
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
		viewport: { width: 640, height: 360 },
		deviceScaleFactor: 0.5,
	});
	const errors = [];
	page.on("pageerror", (e) => errors.push(e.message));
	await page.addInitScript(() => {
		let cap,
			ctx,
			rec,
			packets = [],
			rows = [],
			poster,
			started = 0,
			ended = false,
			last = -1,
			positive = 0;
		window.addEventListener("jamzo-live-corner", ({ detail: d }) => {
			if (
				ended ||
				document.querySelector(".rush-page")?.dataset.phase !== "racing" ||
				d.seconds === last
			)
				return;
			if (!rec) {
				cap = document.createElement("canvas");
				cap.width = 640;
				cap.height = 388;
				ctx = cap.getContext("2d");
				rec = new VideoEncoder({
					output(chunk) {
						const buf = new Uint8Array(chunk.byteLength);
						chunk.copyTo(buf);
						packets.push({
							ms: Math.round(chunk.timestamp / 1000),
							data: Array.from(buf),
						});
					},
					error(e) {
						throw e;
					},
				});
				rec.configure({
					codec: "vp8",
					width: 640,
					height: 388,
					framerate: 30,
					bitrate: 1200000,
					latencyMode: "realtime",
				});
				started = performance.now();
			}
			last = d.seconds;
			ctx.drawImage(d.canvas, 0, 0, 640, 360);
			ctx.fillStyle = "#111820";
			ctx.fillRect(0, 360, 640, 28);
			ctx.fillStyle = d.active ? "#ffd365" : "#eaf4ff";
			ctx.font = "bold 14px monospace";
			ctx.fillText(
				"QA ROLLING START  |  " +
					d.s.toFixed(0) +
					" m   " +
					(d.active ? "DRIFT" : "GRIP") +
					"   exit bonus " +
					d.reward,
				12,
				380,
			);
			const frame = new VideoFrame(cap, {
				timestamp: Math.round((performance.now() - started) * 1000),
			});
			rec.encode(frame, { keyFrame: rows.length % 16 === 0 });
			frame.close();
			rows.push({
				t: (performance.now() - started) / 1000,
				sim: d.seconds,
				s: d.s,
				active: d.active,
				reward: d.reward,
				slip: d.slip,
				rack: d.rack,
			});
			if (d.active && (!poster || Math.abs(d.slip) > Math.abs(poster.slip)))
				poster = {
					slip: d.slip,
					station: d.s,
					image: cap.toDataURL("image/jpeg", 0.9),
				};
			if (d.reward > 0) positive++;
			if (positive >= 3 || d.s > 650) {
				ended = true;
				void rec.flush().then(() => {
					rec.close();
					window.__verifiedCorner = {
						rows,
						poster,
						packets,
						buffer: [d.canvas.width, d.canvas.height],
					};
				});
			}
		});
	});
	await page.goto(new URL("/rush?lang=en", base).href, {
		waitUntil: "networkidle",
	});
	await page
		.locator(".rush-world-markers i:not([hidden])")
		.nth(3)
		.waitFor({ timeout: 90000 });
	await page.waitForTimeout(5000);
	await page.getByRole("button", { name: "Start race", exact: true }).click();
	await page.waitForFunction(
		() => !!window.__verifiedCorner,
		{},
		{ timeout: 70000, polling: 500 },
	);
	const { packets, poster, rows, buffer } = await page.evaluate(
		() => window.__verifiedCorner,
	);
	if (
		packets.length !== rows.length ||
		packets.length < 3 ||
		!poster ||
		!rows.some((d) => d.reward === 1) ||
		errors.length
	)
		throw Error(JSON.stringify({ rows, errors }));
	const ivf = Buffer.alloc(32);
	ivf.write("DKIF");
	ivf.writeUInt16LE(32, 6);
	ivf.write("VP80", 8);
	ivf.writeUInt16LE(640, 12);
	ivf.writeUInt16LE(388, 14);
	ivf.writeUInt32LE(1000, 16);
	ivf.writeUInt32LE(1, 20);
	ivf.writeUInt32LE(packets.length, 24);
	const parts = [ivf];
	for (const p of packets) {
		const h = Buffer.alloc(12);
		h.writeUInt32LE(p.data.length);
		h.writeBigUInt64LE(BigInt(p.ms), 4);
		parts.push(h, Buffer.from(p.data));
	}
	execFileSync(
		"ffmpeg",
		[
			"-y",
			"-loglevel",
			"error",
			"-f",
			"ivf",
			"-i",
			"pipe:0",
			"-c:v",
			"copy",
			join(out, "drift.webm"),
		],
		{ input: Buffer.concat(parts) },
	);
	const decoded = Number(
		execFileSync(
			"ffprobe",
			[
				"-v",
				"error",
				"-select_streams",
				"v:0",
				"-count_frames",
				"-show_entries",
				"stream=nb_read_frames",
				"-of",
				"csv=p=0",
				join(out, "drift.webm"),
			],
			{ encoding: "utf8" },
		).trim(),
	);
	if (decoded !== rows.length)
		throw Error("Rendered / decoded evidence count mismatch");
	await writeFile(
		join(out, "drift.jpg"),
		Buffer.from(poster.image.split(",")[1], "base64"),
	);
	const report = {
		mode: "QA rolling start at 322 m with one standard left steer and 10 normal authority ticks; then actual solo clock, production renderer and original VP8 wall-clock capture. No hardware FPS claim.",
		browser: browser.version(),
		softwareRequested: process.env.SOFTWARE === "1",
		buffer,
		decoded,
		rows,
		posterStation: poster.station,
		errors,
	};
	await writeFile(join(out, "drift.json"), JSON.stringify(report, null, 2));
	console.log(JSON.stringify(report));
} finally {
	await browser.close();
}

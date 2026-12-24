import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
const out = process.env.OUT || "test-results/v7-barrier-overtake";
const origin = new URL(process.env.HOST_URL || "http://127.0.0.1:3001");
if (!["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname))
	throw new Error("Local production server required");
await mkdir(out, { recursive: true });
const b = await chromium.launch({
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
	const p = await b.newPage({
		viewport: { width: 640, height: 360 },
		deviceScaleFactor: 0.85,
	});
	await p.addInitScript(() => {
		const rows = [],
			keys = [];
		let aud;
		const original = AudioNode.prototype.connect;
		AudioNode.prototype.connect = function (node, ...args) {
			if (node === this.context.destination) {
				aud ??= this.context.createMediaStreamDestination();
				original.call(this, aud);
			}
			return original.call(this, node, ...args);
		};
		window.addEventListener("jamzo-audio-frame", ({ detail }) => {
			const at = performance.now();
			if (
				rows.length &&
				Math.abs(rows.at(-1).s - detail.cars[0].seconds) < 0.018
			)
				return;
			rows.push({
				at,
				s: detail.cars[0].seconds,
				c: detail.cars.map((c) => [
					c.team,
					c.distance,
					c.hits,
					c.lastBarrier,
					c.barrierEntrySpeed,
					c.speed,
				]),
			});
		});
		let zero, s, g;
		const chunks = [],
			source = [];
		window.realCapture = {
			armed: false,
			rows,
			keys,
			source,
			ready: () => !!aud,
			start() {
				this.armed = true;
				rows.length = 0;
				const cv = document.querySelector(".rush-scene canvas");
				s = cv.captureStream(30);
				// Record actual production 3D pixels and speaker mix. No replay/sample injection and no secondary drawing.
				const stream = new MediaStream([
					...s.getVideoTracks(),
					...aud.stream.getAudioTracks(),
				]);
				const watcher = document.createElement("video");
				watcher.srcObject = s;
				watcher.muted = true;
				watcher.playsInline = true;
				watcher.play();
				const watch = (now, m) => {
					source.push([now, m.mediaTime, m.presentedFrames]);
					watcher.requestVideoFrameCallback(watch);
				};
				watcher.requestVideoFrameCallback(watch);
				g = new MediaRecorder(stream, {
					mimeType: "video/webm;codecs=vp8,opus",
					videoBitsPerSecond: 1300000,
				});
				g.ondataavailable = (e) => chunks.push(e.data);
				zero = performance.now();
				g.start(500);
			},
			async stop() {
				const end = performance.now();
				const done = new Promise((ok) => (g.onstop = ok));
				g.stop();
				await done;
				s.getTracks().forEach((t) => t.stop());
				const blob = new Blob(chunks, { type: g.mimeType });
				const data = await new Promise((ok) => {
					let f = new FileReader();
					f.onload = () => ok(f.result.slice(f.result.lastIndexOf(",") + 1));
					f.readAsDataURL(blob);
				});
				return { zero, end, rows, keys, source, data };
			},
		};
		let used = false;
		new MutationObserver(() => {
			if (
				used ||
				!window.realCapture.armed ||
				!document.querySelector(".rush-page[data-phase=racing]")
			)
				return;
			used = true;
			for (const [ms, key] of [
				[180, "ArrowLeft"],
				[450, " "],
				[3400, "ArrowRight"],
				[5400, " "],
				[6800, "ArrowRight"],
				[8600, "ArrowLeft"],
				[11200, " "],
				[14800, "ArrowLeft"],
				[16400, "ArrowRight"],
				[20200, " "],
				[21600, "ArrowRight"],
				[23900, "ArrowLeft"],
			])
				setTimeout(() => {
					keys.push([performance.now(), key]);
					for (const t of ["keydown", "keyup"])
						window.dispatchEvent(
							new KeyboardEvent(t, {
								key,
								code: key === " " ? "Space" : key,
								bubbles: true,
							}),
						);
				}, ms);
		}).observe(document, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ["data-phase"],
		});
	});
	await p.goto(new URL("/rush?lang=en&audioinspect=1", origin).href, {
		waitUntil: "networkidle",
	});
	await p
		.locator(".rush-world-markers i:not([hidden])")
		.nth(3)
		.waitFor({ timeout: 120000 });
	await p.getByRole("button", { name: "Start race", exact: true }).click();
	await p
		.locator(".rush-page[data-phase=finished]")
		.waitFor({ timeout: 220000 });
	console.log("Warm-up full race finished");

	await p.getByRole("button", { name: "Race audio", exact: true }).click();
	await p.waitForFunction(() => window.realCapture.ready(), null, {
		timeout: 30000,
	});
	await p.evaluate(() => window.realCapture.start());
	await p
		.getByRole("button", { name: /race again|play again|race once more/i })
		.click();
	await p.waitForFunction(() => window.realCapture.rows.at(-1)?.s > 14, null, {
		timeout: 90000,
	});
	const { data, ...r } = await p.evaluate(() => window.realCapture.stop());
	const bytes = Buffer.from(data, "base64");
	if (bytes.length < 4096 || bytes.readUInt32BE(0) !== 0x1a45dfa3)
		throw Error("Missing WebM capture");
	await writeFile(out + "/capture.webm", bytes);
	await writeFile(out + "/witness.json", JSON.stringify(r));
	console.log({
		wall: (r.end - r.zero) / 1000,
		records: r.rows.length,
		frames: r.source.length,
		keys: r.keys.length,
		bytes: Buffer.from(data, "base64").length,
	});
} finally {
	await b.close();
}

// Frame export at the simulated model rate (15 Hz). Explicitly not a realtime recording.
import { encodeInspection } from "./almaty-drift-film.mjs";
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
const base = new URL(process.env.HOST_URL || "http://127.0.0.1:3001");
if (!["127.0.0.1", "localhost", "[::1]"].includes(base.hostname))
	throw Error("Local inspection only");
const out = resolve(process.env.OUT || "test-results/drift-inspect"),
	dir = await mkdtemp(join(tmpdir(), "drift-inspect-"));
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
	const p = await browser.newPage({
		viewport: { width: 640, height: 360 },
		deviceScaleFactor: 1,
	});
	const errors = [];
	p.on("pageerror", (e) => errors.push(e.message));
	await p.goto(new URL("/rush?lang=en", base).href, {
		waitUntil: "networkidle",
	});
	await p.waitForFunction(
		() => window.__driftInspect?.total > 20,
		{},
		{ timeout: 60000 },
	);
	const n = await p.evaluate(() => window.__driftInspect.total);
	// Dispose the early pre-asset capture; recapture zero after all asset requests settle.
	await p.evaluate(() => window.__driftRequest(1));
	await p.waitForFunction(
		() => window.__driftInspect?.idx === 1,
		{},
		{ timeout: 45000, polling: 65 },
	);
	const rows = [];
	for (let idx = 0; idx < n; idx++) {
		await p.evaluate((i) => window.__driftRequest(i), idx);
		await p.waitForFunction((i) => window.__driftInspect?.idx === i, idx, {
			timeout: 45000,
			polling: 65,
		});
		const { still, ...row } = await p.evaluate(() => window.__driftInspect);
		if (row.buffer[0] !== 640 || row.buffer[1] !== 360)
			throw Error("Wrong drawingBuffer " + row.buffer);
		rows.push(row);
		await writeFile(
			join(dir, String(idx).padStart(4, "0") + ".jpg"),
			Buffer.from(still.split(",")[1], "base64"),
		);
		if (idx % 10 === 0) console.log("frame", idx, "station", row.s);
	}
	if (
		errors.length ||
		!rows.some((r) => r.active) ||
		!rows.some((r) => r.rewards === 1)
	)
		throw Error(JSON.stringify({ errors, rows }));
	await encodeInspection(dir, out, rows);
	const count = Number(JSON.parse(
		execFileSync(
			"ffprobe",
			[
				"-v",
				"error",
				"-count_frames",
				"-select_streams",
				"v",
				"-show_entries",
				"stream=nb_read_frames",
				"-of",
				"json",
				join(out, "model-inspection.mp4"),
			],
			{ encoding: "utf8" },
		).trim()).streams[0].nb_read_frames);
	if (count !== rows.length) throw Error("Video frame mismatch");
	const report = {
		mode: "Deterministic diagnostic 15 Hz model inspection. Same production Three scene/camera and actual 60 Hz race ticks. Frames exported and paced, not realtime or a performance claim.",
		source: process.env.SOURCE || null,
		software: process.env.SOFTWARE === "1",
		browser: browser.version(),
		count,
		rows,
		errors,
	};
	await writeFile(
		join(out, "model-inspection.json"),
		JSON.stringify(report, null, 2),
	);
	console.log("decoded", count, "errors", errors);
} finally {
	await browser.close();
}

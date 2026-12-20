// Opt-in capture of the real solo game; changes neither released game nor physics.
import { chromium } from "@playwright/test";
import { build, preview } from "vite";
import { mkdir, writeFile, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
const web = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const out = path.resolve(process.argv[2] || "artifacts/recovery-gallery");
const dist = await mkdtemp(path.join(os.tmpdir(), "almaty-gallery-"));
await mkdir(out, { recursive: true });
const opts = {
	root: web,
	configFile: path.join(web, "vite.capture.config.ts"),
	logLevel: "warn",
	build: { outDir: dist, emptyOutDir: true },
};
const revision = execFileSync("git", ["rev-parse", "HEAD"], {
	cwd: web,
	encoding: "utf8",
}).trim();
await build(opts);
const server = await preview({
	...opts,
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
		viewport: { width: 1920, height: 1080 },
		deviceScaleFactor: 1,
		reducedMotion: "no-preference",
	});
	const keep = process.env.JAMZO_QA_SHOTS?.split(",");
	const errors = [],
		assets = new Set();
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text());
	});
	page.on("response", (r) => {
		const p = new URL(r.url()).pathname;
		if (r.status() >= 400) errors.push(p + " " + r.status());
		else if (p.startsWith("/rush-art/")) assets.add(p);
	});
	await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
	await page.goto(server.resolvedUrls.local[0] + "rush?lang=en", {
		waitUntil: "networkidle",
	});
	await page.locator(".rush-world-markers i:not([hidden])").nth(3).waitFor();
	await page.evaluate(() => document.fonts.ready.then(() => true));
	await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
	await page.clock.runFor(48);
	const samples = {},
		observed = {};
	const collect = () => page.evaluate(() => window.jamzoEvidence.read());
	const hash = (b) => createHash("sha256").update(b).digest("hex");
	const grab = async (name, view = "gameplay") => {
		if (keep && !keep.includes(name)) {
			if (view === "gameplay") observed[name] = await collect();
			return;
		}
		let style;
		if (view !== "gameplay") {
			style = await page.addStyleTag({
				content:
					".rush-overlay,.rush-world-markers,.rush-dash,.rush-start{visibility:hidden!important}",
			});
			await page.evaluate((v) => window.jamzoEvidence.inspect(v), view);
		}
		const before = await collect();
		observed[name] = before;
		assert.equal(before.view, view);
		for (const dim of ["drawingBuffer", "canvas", "css"])
			assert.deepEqual(before[dim], [1920, 1080], dim);
		assert.equal(before.dpr, 1);
		assert(before.calls > 0 && before.triangles > 0);
		const png = await page.screenshot({
			path: path.join(out, name + ".png"),
			timeout: 120000,
		});
		assert.deepEqual(
			[png.readUInt32BE(16), png.readUInt32BE(20)],
			[1920, 1080],
		);
		assert.deepEqual(
			await collect(),
			before,
			"simulation moved during capture",
		);
		samples[name] = { ...before, sha256: hash(png) };
		console.log(name, before.metres.toFixed(3), before.calls, before.triangles);
		if (style) {
			await page.evaluate(() => window.jamzoEvidence.inspect("gameplay"));
			await style.evaluate((el) => el.remove());
		}
	};
	const start = await collect();
	assert.equal(start.metres, 0);
	const circuit = process.env.JAMZO_QA_CIRCUIT === "1";
	if (circuit) await grab("m000");
	await page
		.getByRole("button", { name: "Start race", exact: true })
		.dispatchEvent("click");
	await page.evaluate(() => document.activeElement?.blur?.());
	let ms = 0;
	const advance = async (t) => {
		if (ms === t) return;
		assert(t - ms >= 32);
		await page.clock.fastForward(t - ms - 32);
		await page.clock.runFor(32);
		ms = t;
	};
	// Input timings independent of machine speed, continue over the line at 240 m.
	const tape = [
		[400, "01-grid"],
		[600, "@ArrowLeft"],
		[800, "@Space"],
		[1050, "02-retail-straight"],
		[1500, "03-active-nitro"],
		[1917, "@ArrowRight"],
		[2267, "04-panorama"],
		[2417, "@ArrowRight"],
		[2900, "05-turn"],
		[3583, "@ArrowLeft"],
		[4350, "06-distant-quarter"],
		[5230, "07-before-seam"],
		[5460, "08-after-seam"],
		[6900, "09-return-straight"],
		[7050, "14-bend-7.05s"],
		[7550, "15-bend-7.55s"],
		[7990, "16-bend-7.99s"],
		[8520, "10-lap-line"],
	];
	if (circuit) {
		// Nearest fixed 60 Hz race tick to each requested distance on this
		// existing input tape. Capture a true live front buffer, never teleport.
		const goals = [
			[30, 68, 29.8675502988],
			[60, 123, 60.0348404805],
			[90, 177, 89.8031351463],
			[120, 237, 119.8031351463],
			[150, 297, 149.8031351463],
			[180, 357, 179.9975795907],
			[210, 440, 210.0309129241],
			[243, 509, 242.8045240352],
		];
		const events = [
			...tape.filter(([, action]) => action[0] === "@"),
			...goals.map((goal) => [Math.floor(((goal[1] - 3) * 1000) / 60), goal]),
		].sort((a, b) => a[0] - b[0]);
		for (const [t, action] of events) {
			await advance(t);
			if (typeof action === "string") {
				await page.keyboard.press(action.slice(1));
				continue;
			}
			const [target, tick, distance] = action;
			let facts = await collect();
			while (Math.round(facts.seconds * 60) < tick) {
				assert(ms - t < 160, "render did not reach target");
				await page.clock.runFor(8);
				ms += 8;
				facts = await collect();
			}
			assert.equal(Math.round(facts.seconds * 60), tick);
			assert(
				Math.abs(facts.metres - distance) < 0.00001,
				`target ${target} actual ${facts.metres} expected ${distance}`,
			);
			const name = "m" + String(target).padStart(3, "0");
			await grab(name);
			if (!samples[name]) continue;
			samples[name].requestedMetres = target;
			if (
				(target === 60 || target === 210) &&
				process.env.JAMZO_QA_PICK === "1"
			)
				samples[name].nearObjects = await page.evaluate((target) => {
					const p =
						target === 210
							? [
									[0.72, 0.85],
									[0.75, 0.87],
									[0.78, 0.89],
									[0.8, 0.85],
								]
							: [
									[0.38, 0.5],
									[0.38, 0.35],
									[0.37, 0.7],
									[0.365, 0.8],
									[0.2, 0.5],
									[0.5, 0.5],
								];
					return p.map(([x, y]) => ({
						x,
						y,
						hits: window.jamzoEvidence.traceAt(x, y),
					}));
				}, target);
			if (keep?.every((n) => n in samples)) break;
		}
		if (samples.m000) samples.m000.requestedMetres = 0;
	} else {
		for (const [t, action] of tape) {
			await advance(t);
			if (action[0] === "@") await page.keyboard.press(action.slice(1));
			else {
				await grab(action);
				if (action === "02-retail-straight") {
					await grab("11-car", "inspection-car");
					await grab("12-architecture", "inspection-architecture");
				}
				if (action === "04-panorama")
					await grab("13-reverse-panorama", "inspection-reverse");
				if (keep?.every((n) => n in samples)) break;
			}
		}
		if (!keep) assert(observed["03-active-nitro"].turbo > 0, "no real nitro");
		if (!keep)
			assert(
				observed["07-before-seam"].metres < 160.5 &&
					observed["08-after-seam"].metres > 160.5,
				"seam not bracketed",
			);
		if (!keep) assert(observed["10-lap-line"].metres >= 240, "lap not crossed");
	}
	assert.deepEqual(errors, []);
	const inspect = await page.evaluate(() => {
		const gl = document
				.querySelector(".rush-scene canvas")
				.getContext("webgl2"),
			x = gl.getExtension("WEBGL_debug_renderer_info");
		return {
			renderer: x
				? gl.getParameter(x.UNMASKED_RENDERER_WEBGL)
				: gl.getParameter(gl.RENDERER),
			textures: window.jamzoEvidence.textureInventory(),
		};
	});
	await writeFile(
		path.join(out, "gallery.json"),
		JSON.stringify(
			{
				revision,
				method:
					"Frozen solo gameplay with real inputs. 11/12/13 alternate inspection cameras, HUD hidden only for inspections. Native 1920×1080, adaptive off. Not a performance benchmark.",
				browser: browser.version(),
				...inspect,
				samples,
				assets: [...assets].sort(),
				errors,
			},
			null,
			2,
		),
	);
} finally {
	await browser.close();
	await server.close();
	await rm(dist, { recursive: true, force: true });
}

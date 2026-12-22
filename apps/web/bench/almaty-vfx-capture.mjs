import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const base = new URL(process.env.HOST_URL || "http://127.0.0.1:3001");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(base.hostname));
const out = path.resolve(process.env.OUT || "test-results/vfx-recovery");
await mkdir(out, { recursive: true });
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
	const errors = [],
		assets = new Set(),
		frames = [];
	const page = await browser.newPage({
		viewport: { width: 960, height: 540 },
		deviceScaleFactor: 1,
	});
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text());
	});
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("response", (r) => {
		if (r.status() >= 400) errors.push(r.url());
		if (r.ok() && r.url().includes("/rush-art/feel-"))
			assets.add(new URL(r.url()).pathname);
	});
	await page.addInitScript(() => {
		// Observe the submitted event sprites, not scene state or a forced diagnostic effect.
		const p = WebGL2RenderingContext.prototype,
			shaders = new WeakSet(),
			programs = new WeakSet();
		const source = p.shaderSource,
			attach = p.attachShader,
			use = p.useProgram,
			draw = p.drawElementsInstanced;
		let active = false;
		window.contactDraws = [];
		p.shaderSource = function (s, text) {
			if (text.includes("varying float rushFxAlpha")) shaders.add(s);
			return source.call(this, s, text);
		};
		p.attachShader = function (pr, s) {
			if (shaders.has(s)) programs.add(pr);
			return attach.call(this, pr, s);
		};
		p.useProgram = function (pr) {
			active = pr != null && programs.has(pr);
			return use.call(this, pr);
		};
		p.drawElementsInstanced = function (...args) {
			if (active) window.contactDraws.push(args[4]);
			return draw.apply(this, args);
		};
	});
	await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
	await page.goto(new URL("/rush?lang=en", base).href, {
		waitUntil: "networkidle",
	});
	await page.locator(".rush-world-markers i:not([hidden])").nth(3).waitFor();
	await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
	const metres = page.locator('.rush-leaderboard [data-driver="0"]');
	async function advance(to) {
		for (
			let i = 0;
			i < 240 && parseInt(await metres.getAttribute("data-distance"), 10) < to;
			i++
		) {
			await page.clock.fastForward(64);
			await page.clock.runFor(17);
		}
		assert.ok(
			parseInt(await metres.getAttribute("data-distance"), 10) >= to,
			"race must reach " + to,
		);
	}
	async function capture(name) {
		const meta = await page.evaluate(() => {
			const gl = document.querySelector("canvas").getContext("webgl2"),
				e = gl.getExtension("WEBGL_debug_renderer_info");
			return {
				buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
				renderer: gl.getParameter(e?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
				events: window.contactDraws.splice(0),
			};
		});
		await page.screenshot({
			type: "jpeg",
			quality: 90,
			path: path.join(out, name + ".jpg"),
		});
		frames.push({ name, distance: await metres.getAttribute("data-distance"), ...meta });
		return meta;
	}
	await page
		.getByRole("button", { name: "Start race", exact: true })
		.dispatchEvent("click");
	await page.clock.fastForward(3010);
	await page.keyboard.press("ArrowLeft");
	await page.keyboard.press("Space");
	await advance(12);
	await capture("boost");
	await advance(33);
	assert.equal(await page.locator(".rush-pickup").count(), 1);
	assert.ok((await capture("pickup")).events.some((n) => n === 4));
	await page.keyboard.press("ArrowRight");
	await advance(53);
	assert.equal(
		await page.locator(".rush-hud span").nth(1).locator("b").innerText(),
		"1/3",
	);
	assert.ok((await capture("impact")).events.some((n) => n >= 3));
	await page.keyboard.press("ArrowLeft");
	await advance(65);
	await capture("pad-approach");
	await advance(73);
	await capture("pad-crossing");
	assert.equal(await page.locator(".rush-hud [data-turbo=true]").count(), 1);
	assert.deepEqual(errors, []);
	assert.equal(assets.size, 3);
	await writeFile(
		path.join(out, "capture.json"),
		JSON.stringify(
			{
				kind: "solo gameplay, clock-stepped via production controls; not a performance measurement",
				assets: [...assets],
				errors,
				frames,
			},
			null,
			2,
		),
	);
	console.log(
		JSON.stringify(
			frames.map((f) => ({
				name: f.name,
				distance: f.distance,
				buffer: f.buffer,
				draws: f.events.length,
			})),
		),
	);
} finally {
	await browser.close();
}

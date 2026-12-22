// QA-only matched real gameplay. For a V2 comparison, optionally supply that
// revision's city-horizon.ktx.gz and WebP as the two browser responses.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";
const [url, out, override] = process.argv.slice(2);
if (!out || !["127.0.0.1", "localhost"].includes(new URL(url).hostname))
	throw Error(
		"physics-panorama.mjs LOCAL_CAPTURE_BUILD_URL OUTPUT [V2_ASSET_DIR]",
	);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
	executablePath: process.env.CHROMIUM,
	args:
		process.env.SOFTWARE === "1"
			? [
					"--use-gl=angle",
					"--use-angle=swiftshader",
					"--enable-unsafe-swiftshader",
				]
			: [],
});
const results = [];
try {
	for (const [width, height] of [
		[960, 540],
		[390, 844],
		[1050, 450],
	]) {
		const page = await browser.newPage({
			viewport: { width, height },
			deviceScaleFactor: 1,
		});
		const errors = [],
			assets = [];
		page.on("pageerror", (e) => errors.push(e.message));
		page.on("response", (r) => {
			if (r.status() >= 400) errors.push(r.url() + " " + r.status());
			if (/city-horizon\.(webp|ktx\.gz)$/.test(r.url()) && r.ok())
				assets.push(path.basename(r.url()));
		});
		if (override)
			await page.route(/\/rush-art\/city-horizon\.(webp|ktx\.gz)$/, (route) =>
				route.fulfill({
					path: path.join(override, path.basename(route.request().url())),
				}),
			);
		await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
		await page.goto(url + "/rush?lang=en", {
			waitUntil: "networkidle",
			timeout: 90000,
		});
		await page
			.locator(".rush-world-markers i:not([hidden])")
			.nth(3)
			.waitFor({ timeout: 90000 });
		await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
		await page.clock.runFor(48);
		await page
			.getByRole("button", { name: "Start race", exact: true })
			.dispatchEvent("click");
	if(await page.locator(".rush-page").getAttribute("data-phase")==="countdown") await page.clock.fastForward(3010);
		await page.evaluate(() => document.activeElement?.blur?.());
		let last = 0;
		const sample = async (view) => {
			const meta = await page.evaluate(() => window.jamzoEvidence.read());
			assert.deepEqual(meta.drawingBuffer, meta.css.map(Math.round));
			assert.deepEqual(meta.drawingBuffer, meta.canvas);
			assert.equal(meta.drawingBuffer[0], width);
			assert.equal(meta.view, view);
			const filename =
				width +
				"-" +
				String(Math.round(meta.metres)).padStart(4, "0") +
				"-" +
				view +
				".jpg";
			await page.screenshot({
				path: path.join(out, filename),
				type: "jpeg",
				quality: 93,
				timeout: 60000,
			});
			assert.deepEqual(
				await page.evaluate(() => window.jamzoEvidence.read()),
				meta,
			);
			results.push({
				filename,
				...meta,
				viewport: [width, height],
				assets: [...assets],
			});
			await writeFile(
				path.join(out, "poses.json"),
				JSON.stringify(results, null, 2),
			);
		};
		for (const ms of width === 960
			? [32, 4400, 8350, 13050, 17500, 21500, 25500, 30500, 35700, 38900]
			: [32]) {
			if (ms - last > 32) await page.clock.fastForward(ms - last - 32);
			await page.clock.runFor(32);
			last = ms;
			await sample("gameplay");
			if (ms === 17500) {
				await page.evaluate(() =>
					window.jamzoEvidence.inspect("inspection-reverse"),
				);
				await sample("inspection-reverse");
				await page.evaluate(() => window.jamzoEvidence.inspect("gameplay"));
			}
		}
		if (width === 960)
			assert(
				results.filter((r) => r.view === "gameplay").at(-1).metres >= 1054,
			);
		assert.deepEqual(errors, []);
		assert(assets.length > 0);
		console.log("completed", width, height);
		await page.close();
	}
	await writeFile(
		path.join(out, "poses.json"),
		JSON.stringify(results, null, 2),
	);
} finally {
	await browser.close();
}

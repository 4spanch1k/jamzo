import { expect, test } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import type { EvidenceView, FrameFacts } from "../evidence/observe-frame";

test("native WebGL evidence: genuine gameplay and labelled 3D inspections", async ({
	browser,
	baseURL,
}, info) => {
	test.skip(
		process.env.JAMZO_NATIVE_CAPTURE !== "1",
		"Only run in dedicated capture build",
	);
	test.setTimeout(240_000);
	const page = await browser.newPage({
		baseURL,
		viewport: { width: 1920, height: 1080 },
		deviceScaleFactor: 1,
	});
	const errors: string[] = [];
	const assets = new Set<string>();
	const facts: Record<string, FrameFacts> = {};
	page.on("pageerror", (e) => errors.push(String(e)));
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text());
	});
	page.on("response", (r) => {
		const p = new URL(r.url()).pathname;
		if (r.status() >= 400) errors.push(p + " " + r.status());
		if (p.startsWith("/rush-art/") && r.ok()) assets.add(p);
	});
	const grab = async (name: string, view: EvidenceView = "gameplay") => {
		if (view !== "gameplay") {
			await page.addStyleTag({
				content:
					".rush-overlay,.rush-world-markers,.rush-dash,.rush-start { visibility:hidden !important; }",
			});
			await page.evaluate((view) => window.jamzoEvidence?.inspect(view), view);
		}
		const shot = info.outputPath(name + ".png");
		const before = await page.evaluate(() => window.jamzoEvidence?.read());
		expect(before).toMatchObject({
			view,
			drawingBuffer: [1920, 1080],
			canvas: [1920, 1080],
			css: [1920, 1080],
			dpr: 1,
		});
		if (!before || before.calls < 1 || before.triangles < 1)
			throw Error("Expected a real rendered scene.");
		const png = await page.screenshot({ path: shot });
		const after = await page.evaluate(() => window.jamzoEvidence?.read());
		expect(after).toEqual(before);
		expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1920, 1080]);
		facts[name] = before;
		await info.attach(name, { path: shot, contentType: "image/png" });
	};
	try {
		await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
		await page.goto("/rush?lang=en", { waitUntil: "networkidle" });
		await expect(
			page.locator(".rush-world-markers i:not([hidden])"),
		).toHaveCount(4);
		await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
		await expect(page.locator(".rush-no-gl")).toHaveCount(0);
		for (const path of [
			"/rush-art/coupe.glb",
			"/rush-art/hero-city.glb",
			"/rush-art/hero-tarmac.webp",
		])
			expect(assets.has(path)).toBe(true);
		await grab("01-grid");
		await page
			.getByRole("button", { name: "Start race" })
			.dispatchEvent("click");
		await page.clock.fastForward(3010);
		await page.clock.fastForward(360);
		await page.clock.runFor(32);
		await expect(page.locator(".rush-page")).toHaveAttribute(
			"data-phase",
			"racing",
		);
		await grab("02-opening");
		const estimatedMemoryAtOpening = await page.evaluate(() =>
			window.jamzoEvidence?.textureInventory(),
		);
		expect(Math.floor(facts["02-opening"].metres)).toBe(7);
		await page.clock.fastForward(550);
		await page.clock.runFor(32);
		await page.keyboard.press("Space");
		await page.clock.fastForward(280);
		await page.clock.runFor(32);
		await grab("03-active-nitro");
		expect(facts["03-active-nitro"].turbo).toBeGreaterThan(0);
		await page.keyboard.press("ArrowLeft");
		await page.clock.fastForward(1750);
		await page.clock.runFor(32);
		await grab("04-turn");
		await grab("05-car-detail", "inspection-car");
		await grab("06-architecture", "inspection-architecture");
		expect(errors).toEqual([]);
		const out = info.outputPath("native-proof.json");
		await writeFile(
			out,
			JSON.stringify(
				{
					buildRevision: process.env.BUILD_REV || "unspecified",
					browser: browser.version(),
					timing: "Controlled solo clock, not a performance benchmark",
					inspection:
						"Two alternate examination cameras; same loaded meshes, lighting and materials. HUD hidden only for inspections.",
					estimatedMemoryAtOpening,
					samples: facts,
					assets: [...assets].sort(),
					errors,
				},
				null,
				2,
			),
		);
		await info.attach("proof", { path: out, contentType: "application/json" });
	} finally {
		await page.close();
	}
});

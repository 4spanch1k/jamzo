import { expect, test } from "@playwright/test";

// A controlled solo animation clock makes image comparisons repeatable. This is NOT an FPS benchmark.
test("capture the actual four-car opening on a 1920 x 1080 screen", async ({
	browser,
}, info) => {
	test.skip(process.env.JAMZO_HERO_CAPTURE !== "1", "Opt-in visual evidence");
	test.setTimeout(100_000);
	const page = await browser.newPage({
		viewport: { width: 1920, height: 1080 },
		deviceScaleFactor: 1,
	});
	const errors: string[] = [];
	page.on("pageerror", (e) => errors.push(e.message));
	const assets = new Set<string>();
	page.on("console", (message) => {
		if (message.type() === "error") errors.push(message.text());
	});
	page.on("response", (response) => {
		const path = new URL(response.url()).pathname;
		if (path.startsWith("/rush-art/") && response.ok()) assets.add(path);
		if (response.status() >= 400) errors.push(`${response.status()} ${path}`);
	});
	try {
		await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
		await page.goto("/rush?lang=en", { waitUntil: "networkidle" });
		await expect(
			page.locator(".rush-world-markers i:not([hidden])"),
		).toHaveCount(4);
		await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
		expect(assets.has("/rush-art/coupe.glb")).toBe(true);
		const idle = info.outputPath("grid.png");
		await page.screenshot({ path: idle });
		await info.attach("grid", { path: idle, contentType: "image/png" });
		// Start through the real button; the solo simulation advances its normal fixed physics steps.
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
		await expect(
			page.locator(".rush-world-markers i:not([hidden])"),
		).toHaveCount(4);
		await expect(page.locator(".rush-no-gl")).toHaveCount(0);
		const metres = (await page
			.locator('.rush-leaderboard [data-driver="0"]')
			.getAttribute("data-distance")) ?? "0";
		expect(parseInt(metres, 10)).toBeGreaterThan(0);
		const frame = page.locator(".rush-scene");
		expect(await frame.boundingBox()).toMatchObject({
			width: 1920,
			height: 1080,
		});
		await frame.scrollIntoViewIfNeeded();
		const screenshot = info.outputPath("opening.png");
		await page.screenshot({ path: screenshot });
		await info.attach("opening", {
			path: screenshot,
			contentType: "image/png",
		});
		await info.attach("pose", {
			body: JSON.stringify(
				{
					metres,
					assets: [...assets].sort(),
					markers: await page
						.locator(".rush-world-markers i")
						.evaluateAll((elements) =>
							elements.map((element) => {
								const box = element.getBoundingClientRect();
								return [
									Math.round(box.left + box.width / 2),
									Math.round(box.bottom),
								];
							}),
						),
					viewport: [1920, 1080],
					clock: "controlled solo",
				},
				null,
				2,
			),
			contentType: "application/json",
		});
		expect(errors).toEqual([]);
	} finally {
		await page.close();
	}
});

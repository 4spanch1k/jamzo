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
	try {
		await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
		await page.goto("/rush?lang=en", { waitUntil: "networkidle" });
		await expect(
			page.locator(".rush-world-markers i:not([hidden])"),
		).toHaveCount(4);
		await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
		// Start through the real button; the solo simulation advances its normal fixed physics steps.
		await page
			.getByRole("button", { name: "Start race" })
			.dispatchEvent("click");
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
		const metres = await page
			.locator('.rush-leaderboard [data-driver="0"] b')
			.innerText();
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
					visibleCars: 4,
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

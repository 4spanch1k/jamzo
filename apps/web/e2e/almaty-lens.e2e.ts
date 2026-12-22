import { expect, test } from "@playwright/test";

test("solo nitro eases the actual WebGL projection and a portrait resize keeps the four markers", async ({
	browser,
}) => {
	test.skip(process.env.JAMZO_LENS_CAPTURE !== "1", "Opt-in GPU camera check");
	const page = await browser.newPage({
		viewport: { width: 960, height: 540 },
		reducedMotion: "no-preference",
	});
	try {
		// Observe the uploaded perspective matrix, not the overlay or a production debug hook.
		await page.addInitScript(() => {
			const gl = WebGL2RenderingContext.prototype;
			const locations = new WeakSet<WebGLUniformLocation>();
			const locate = gl.getUniformLocation,
				upload = gl.uniformMatrix4fv;
			gl.getUniformLocation = function (program, name) {
				const loc = locate.call(this, program, name);
				if (loc && name === "projectionMatrix") locations.add(loc);
				return loc;
			};
			gl.uniformMatrix4fv = function (
				loc,
				transpose,
				data,
				srcOffset = 0,
				srcLength,
			) {
				if (
					loc &&
					locations.has(loc) &&
					(data instanceof Float32Array || Array.isArray(data)) &&
					data[srcOffset + 11] === -1
				)
					document.documentElement.dataset.cameraFov = String(
						(2 * Math.atan(1 / data[srcOffset + 5]) * 180) / Math.PI,
					);
				return upload.call(this, loc, transpose, data, srcOffset, srcLength);
			};
		});
		await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
		await page.goto("/rush?lang=en", { waitUntil: "networkidle" });
		await expect(
			page.locator(".rush-world-markers i:not([hidden])"),
		).toHaveCount(4);
		await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
		const fov = () =>
			page.evaluate(() => Number(document.documentElement.dataset.cameraFov));
		const initial = await fov();
		expect(initial).toBeCloseTo(45, 1);
		await page
			.getByRole("button", { name: "Start race" })
			.dispatchEvent("click");
		await page.clock.fastForward(3010);
		await page.clock.runFor(96);
		await page.evaluate(() => {
			if (document.activeElement instanceof HTMLElement)
				document.activeElement.blur();
		});
		await page.keyboard.press("Space");
		await page.clock.runFor(320);
		const wide = await fov();
		expect(wide).toBeGreaterThan(initial + 3);
		for (let i = 0; i < 10; i++) {
			await page.clock.fastForward(180);
			await page.clock.runFor(16);
		}
		const settled = await fov();
		expect(settled).toBeLessThan(wide);
		await page.setViewportSize({ width: 390, height: 844 });
		const portraitBase = await page.locator(".rush-scene canvas").evaluate((canvas) => {
			const rect = canvas.getBoundingClientRect();
			return (2 * Math.atan(Math.tan(Math.PI / 5) * rect.height / rect.width) * 180) / Math.PI;
		});
		expect(portraitBase).toBeGreaterThan(70);
		await expect.poll(async () => {
			await page.clock.runFor(32);
			return Math.abs(await fov() - portraitBase);
		}).toBeLessThan(1);
		await test.info().attach("actual-projection-fov", {
			contentType: "application/json",
			body: JSON.stringify({ initial, nitro: wide, settled, portrait: await fov() }),
		});
		await expect(
			page.locator(".rush-world-markers i:not([hidden])"),
		).toHaveCount(4);
	} finally {
		await page.close();
	}
});

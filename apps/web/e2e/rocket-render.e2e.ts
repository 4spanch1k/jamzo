import { expect, test } from "@playwright/test";

// Run against the real JAMZO host; do not measure a prerender or synthetic game loop.
// JAMZO_ROCKET_BENCH=1 pnpm exec playwright test rocket-render.e2e.ts
test("Rocket Rush | four independent controllers, rendered frames and pacing", async ({
	browser,
}, info) => {
	test.skip(
		!process.env.JAMZO_ROCKET_BENCH,
		"Opt-in graphics benchmark; record the actual GPU with the result.",
	);
	test.setTimeout(150_000);
	const host = await browser.newPage({
		viewport: { width: 1440, height: 900 },
		deviceScaleFactor: 1,
	});
	const clients = [host];
	try {
		await host.goto("/");
		await host.getByLabel("Language").selectOption("en");
		await host.getByRole("button", { name: "Create room" }).click();
		await expect(host).toHaveURL(/\/host\/[A-Z2-9]{6}$/);
		await expect(host.locator(".qr svg")).toBeVisible();
		const code = host.url().split("/").at(-1);
		for (const name of ["Petra", "Dia", "Eli", "Max"]) {
			const phone = await browser.newPage({
				viewport: { width: 390, height: 844 },
				isMobile: true,
				hasTouch: true,
			});
			clients.push(phone);
			await phone.goto(`/join/${code}`);
			await phone.getByLabel("Language").selectOption("en");
			await phone.getByLabel("Your name").fill(name);
			await phone.getByRole("button", { name: "Join", exact: true }).tap();
		}
		await expect(
			host.getByRole("heading", { name: "Players · 4", exact: true }),
		).toBeVisible();
		await host.getByLabel("Room game").selectOption("rocket-rush");
		await host.getByRole("button", { name: "Start round" }).click();
		const scene = host.locator(".jamzo-rocket");
		await expect(scene.locator("canvas")).toBeVisible();
		await info.attach("pad", {
			body: await scene.screenshot(),
			contentType: "image/png",
		});
		await Promise.all(
			clients.slice(1).map(async (phone, i) => {
				const control = phone.getByRole("button", {
					name: "Thrust",
					exact: true,
				});
				await expect(control).toBeEnabled();
				await control.evaluate(
					(button, ms) => {
						const id = window.setInterval(() => {
							if (
								!button.isConnected ||
								(button as HTMLButtonElement).disabled
							) {
								clearInterval(id);
								return;
							}
							(button as HTMLButtonElement).click();
						}, ms);
					},
					205 + 25 * i,
				);
			}),
		);
		await expect(scene.locator("canvas")).toHaveAttribute(
			"aria-label",
			"Cloud deck",
			{ timeout: 22_000 },
		);
		await info.attach("cloud-deck", {
			body: await scene.screenshot(),
			contentType: "image/png",
		});
		const pacing = await scene.locator("canvas").evaluate(async (element) => {
			if (!(element instanceof HTMLCanvasElement))
				throw new Error("Host canvas missing");
			const canvas = element;
			const gl = canvas.getContext("webgl2");
			if (!gl) throw new Error("No active WebGL 2 renderer");
			const ext = gl.getExtension("WEBGL_debug_renderer_info");
			const gpu = ext
				? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
				: "unreported";
			return new Promise<object>((resolve) => {
				let start: number | undefined, previous: number | undefined;
				const interval: number[] = [];
				function frame(now: number) {
					start ??= now;
					if (previous !== undefined) interval.push(now - previous);
					previous = now;
					if (now - start < 6000) {
						requestAnimationFrame(frame);
						return;
					}
					const sorted = [...interval].sort((a, b) => a - b);
					resolve({
						gpu,
						count: interval.length,
						viewport: [innerWidth, innerHeight],
						backbuffer: [canvas.width, canvas.height],
						meanFps: (1000 * interval.length) / (now - start),
						p50Ms: sorted[Math.floor(sorted.length * 0.5)],
						p95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1],
						framesOver20Ms: interval.filter((ms) => ms > 20).length,
					});
				}
				requestAnimationFrame(frame);
			});
		});
		await info.attach("frame-pacing", {
			body: JSON.stringify(pacing, null, 2),
			contentType: "application/json",
		});
		await expect(scene.locator("canvas")).toHaveAttribute(
			"aria-label",
			"Outer space",
			{ timeout: 25_000 },
		);
		await info.attach("orbit", {
			body: await scene.screenshot(),
			contentType: "image/png",
		});
		await expect(scene.locator("canvas")).toHaveAttribute(
			"aria-label",
			"Flight complete",
			{ timeout: 35_000 },
		);
	} finally {
		await Promise.all(clients.map((p) => p.close()));
	}
});

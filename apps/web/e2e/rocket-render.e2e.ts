import { expect, test, type Page } from "@playwright/test";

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
		// Parked frames are cached. Check both CSS AND the adaptive WebGL
		// buffer rather than mistaking a resized/misaligned bitmap for a redraw.
		const canvas = scene.locator("canvas");
		const frameSize = () =>
			canvas.evaluate((c: HTMLCanvasElement) => {
				const { width, height } = c.getBoundingClientRect();
				const scale = c.width / width;
				return {
					width: Math.round(width),
					height: Math.round(height),
					ready:
						scale >= 0.69 &&
						scale <= 1.01 &&
						Math.abs(scale - c.height / height) < 0.01,
				};
			});
		await expect.poll(async () => (await frameSize()).ready).toBe(true);
		const wide = await frameSize();
		await host.setViewportSize({ width: 390, height: 844 });
		await expect
			.poll(
				async () => {
					const { width, height, ready } = await frameSize();
					return (
						ready && width < wide.width && width <= 390 && width / height >= 1.3
					);
				},
				{ timeout: 10_000 },
			)
			.toBe(true);
		await expect(canvas).toHaveAttribute("aria-label", "Launchpad");
		await info.attach("pad-narrow", {
			body: await scene.screenshot(),
			contentType: "image/png",
		});
		await host.setViewportSize({ width: 1440, height: 900 });
		await expect.poll(frameSize, { timeout: 10_000 }).toEqual(wide);
		const crew = ["Blue", "Red", "Yellow", "Green"];
		const phones = clients.slice(1);
		const crewOf = async (phone: Page) =>
			(
				await phone.locator(".catalog-controller > p").first().innerText()
			).split(" · ")[0];
		const assigned = await Promise.all(phones.map(crewOf));
		expect([...assigned].sort()).toEqual([...crew].sort());
		async function fly(phone: Page, i: number) {
			const control = phone.getByRole("button", {
				name: "Thrust",
				exact: true,
			});
			await expect(control).toBeEnabled();
			// Cover a real pointer/touch gesture before automating sustained taps.
			await control.tap();
			await control.evaluate(
				(button, ms) => {
					const id = window.setInterval(() => {
						if (!button.isConnected || (button as HTMLButtonElement).disabled) {
							clearInterval(id);
							return;
						}
						(button as HTMLButtonElement).click();
					}, ms);
				},
				205 + 25 * i,
			);
		}
		await canvas.evaluate((element) => {
			const phase = () => element.getAttribute("aria-label") ?? "";
			const seen = [phase()];
			const tracker = new MutationObserver(() => {
				if (seen.at(-1) !== phase()) seen.push(phase());
				element.setAttribute("data-qa-flight-stages", JSON.stringify(seen));
				if (phase() === "Flight complete") tracker.disconnect();
			});
			tracker.observe(element, {
				attributes: true,
				attributeFilter: ["aria-label"],
			});
		});
		// Start watching both stages BEFORE the first thrust. Neither screenshot
		// nor the six-second pacing window is allowed to postpone the orbit watcher.
		async function capture(label: string, tag: string) {
			const atStage = scene.locator(`canvas[aria-label="${label}"]`);
			await atStage.waitFor({ timeout: 58_000 });
			const before = await canvas.getAttribute("aria-label");
			// Both live backdrops must cover the complete broadcast aperture:
			// a single stretched edge row previously streaked across the cloud sky.
			expect(
				await scene.evaluate((el) => {
					const frame = el.getBoundingClientRect();
					return [...el.querySelectorAll(".jr-photo")].every((photo) => {
						const sky = photo.getBoundingClientRect();
						return (
							sky.top <= frame.top + 1 &&
							sky.bottom >= frame.bottom - 1 &&
							sky.left <= frame.left + 1 &&
							sky.right >= frame.right - 1
						);
					});
				}),
			).toBe(true);
			const image = await scene.screenshot();
			const after = await canvas.getAttribute("aria-label");
			// A busy software GPU can advance across a transition during readback.
			// Preserve the real image and its window; do not label it a pure phase.
			const name =
				before === label && after === label ? tag : `${tag}-transition`;
			await info.attach(name, { body: image, contentType: "image/png" });
			await info.attach(`${tag}-window`, {
				body: JSON.stringify({ before, after }),
				contentType: "application/json",
			});
		}
		const captures = Promise.allSettled([
			capture("Cloud deck", "cloud-deck"),
			capture("Outer space", "orbit"),
		]);
		await Promise.all(phones.map(fly));
		await expect(canvas).toHaveAttribute("aria-label", "Cloud deck", {
			timeout: 25_000,
		});
		// Recreate the mobile document/socket mid-flight; no new join or extra pilot.
		await phones[0].reload();
		await phones[0].getByLabel("Language").selectOption("en");
		await fly(phones[0], 0);
		expect(await crewOf(phones[0])).toBe(assigned[0]);
		await expect(
			host.getByRole("heading", { name: "Players · 4", exact: true }),
		).toBeVisible();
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
		await expect(canvas).toHaveAttribute("aria-label", "Flight complete", {
			timeout: 50_000,
		});
		const phases = JSON.parse(
			(await canvas.getAttribute("data-qa-flight-stages")) ?? "[]",
		);
		await info.attach("observed-stages", {
			body: JSON.stringify(phases),
			contentType: "application/json",
		});
		expect(phases).toEqual([
			"Launchpad",
			"Liftoff",
			"Cloud deck",
			"Upper sky",
			"Outer space",
			"Flight complete",
		]);
		for (const captureResult of await captures) {
			if (captureResult.status === "rejected") throw captureResult.reason;
		}
		// Compare every independent controller with the final server-backed host lane.
		const lanes = scene.locator(".jr-lane");
		for (const [i, phone] of phones.entries()) {
			const lane = lanes.nth(crew.indexOf(assigned[i]));
			const finalMeters = (
				await lane.locator(".jr-readout > span").innerText()
			).trim();
			expect(Number(finalMeters.replace(/[^\d]/g, ""))).toBeGreaterThan(0);
			const result = phone.locator(".rocket-controller-result");
			await expect(result).toContainText(finalMeters);
			const won = (await lane.locator(".jr-readout b").innerText()).includes(
				"★",
			);
			await expect(result.locator("strong")).toHaveText(
				won ? /^(Your crew won|Joint first place)$/ : "Flight complete",
			);
			await expect(
				phone.getByText("Watch this round", { exact: true }),
			).toHaveCount(0);
			await expect(
				phone.getByRole("button", { name: "Thrust", exact: true }),
			).toBeDisabled();
		}
		await info.attach("controller-result", {
			body: await phones[0].screenshot(),
			contentType: "image/png",
		});
	} finally {
		await Promise.all(clients.map((p) => p.close()));
	}
});

import { expect, test } from "@playwright/test";

declare global {
	interface Window { __rushAudioProbe(): { state: string; peak: number }; }
}

test("race audio starts only on request, outputs real samples during the race, and closes when muted", async ({
	page,
}, info) => {
	test.setTimeout(90_000);
	await page.setViewportSize({ width: 850, height: 520 });
	await page.addInitScript(() => {
		const Native = window.AudioContext;
		let meter: AnalyserNode | undefined;
		let current: AudioContext | undefined;
		Object.defineProperty(window, "AudioContext", {
			value: class extends Native {
				constructor() {
					super();
					current = this;
					meter = undefined;
				}
				override createGain() {
					const gain = super.createGain();
					if (!meter) {
						meter = this.createAnalyser();
						gain.connect(meter);
					}
					return gain;
				}
			},
		});
		Object.defineProperty(window, "__rushAudioProbe", {
			value: () => {
				const data = new Float32Array(2048);
				meter?.getFloatTimeDomainData(data);
				return {
					state: current?.state ?? "none",
					peak: data.reduce((p, x) => Math.max(p, Math.abs(x)), 0),
				};
			},
		});
	});
	const meter = () => page.evaluate(() => window.__rushAudioProbe());
	await page.goto("/rush?lang=en");
	const sound = page.getByRole("button", { name: "Race audio" });
	await expect(sound).toHaveAttribute("aria-pressed", "false");
	expect(await meter()).toEqual({ state: "none", peak: 0 });
	await sound.click();
	await expect.poll(async () => (await meter()).state).toBe("running");
	expect((await meter()).peak).toBe(0);
	await page.getByRole("button", { name: "Start race" }).click();
	await expect.poll(async () => (await meter()).peak).toBeGreaterThan(0.01);
	await page.getByRole("button", { name: "Boost", exact: true }).click();
	await expect(page.locator("[data-turbo=true]")).toBeVisible();
	await page.getByRole("button", { name: "Steer left" }).click();
	await info.attach("solo-steer-with-audio", {
		body: await page.screenshot(),
		contentType: "image/png",
	});
	await sound.click();
	await expect(sound).toHaveAttribute("aria-pressed", "false");
	await expect.poll(async () => (await meter()).state).toBe("closed");
});

import { expect, test } from "@playwright/test";

declare global {
	interface Window {
		__rushAudioProbe(): { state: string; peak: number };
	}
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
		const nativeConnect = AudioNode.prototype.connect;
		AudioNode.prototype.connect = function (
			this: AudioNode,
			...args: unknown[]
		) {
			if (args[0] === this.context.destination) {
				current = this.context as AudioContext;
				meter = current.createAnalyser();
				Reflect.apply(nativeConnect, this, [meter]);
			}
			return Reflect.apply(nativeConnect, this, args);
		} as typeof nativeConnect;
		Object.defineProperty(window, "AudioContext", {
			value: class extends Native {
				constructor(options?: AudioContextOptions) {
					super(options);
					current = this;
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
	await info.attach("running-audio-monitor", {
		body: JSON.stringify(await meter()),
		contentType: "application/json",
	});
	await page.getByRole("button", { name: "Audio mix" }).click();
	await page
		.getByRole("checkbox", { name: "Mute: Master", exact: true })
		.check();
	await expect.poll(async () => (await meter()).peak).toBeLessThan(0.001);
	await page
		.getByRole("checkbox", { name: "Mute: Master", exact: true })
		.uncheck();
	await expect.poll(async () => (await meter()).peak).toBeGreaterThan(0.01);
	await page
		.getByRole("slider", { name: "Environment", exact: true })
		.fill("27");
	await page.getByRole("button", { name: "Audio mix" }).click();
	await sound.click();
	await expect(sound).toHaveAttribute("aria-pressed", "false");
	await expect.poll(async () => (await meter()).state).toBe("closed");
	await page.reload();
	await page.getByRole("button", { name: "Audio mix" }).click();
	await expect(
		page.getByRole("slider", { name: "Environment", exact: true }),
	).toHaveValue("27");
	expect((await meter()).state).toBe("none");
});

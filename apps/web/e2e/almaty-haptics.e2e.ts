import { expect, test } from "@playwright/test";

test("phone haptics are opt-in, depend on the team's real turbo and impact, and stop when disabled", async ({ browser, baseURL }) => {
	test.setTimeout(80_000);
	const host = await browser.newPage();
	const phone = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
	const rival = await browser.newPage();
	const pulses: (number | number[])[] = [];
	await phone.exposeFunction("recordPulse", (value: number | number[]) => pulses.push(value));
	await phone.addInitScript(() => {
		const record = (window as typeof window & { recordPulse(v: VibratePattern): void }).recordPulse;
		Object.defineProperty(navigator, "vibrate", { value: (p: VibratePattern) => { record(p); return true; } });
	});
	try {
		await host.goto(baseURL ?? "/");
		await host.getByLabel("Language").selectOption("en");
		await host.getByRole("button", { name: "Create room" }).click();
		await expect(host).toHaveURL(/\/host\/[A-Z2-9]{6}$/);
		await host.getByLabel("Room game").selectOption("almaty-rush");
		const join = host.url().replace("/host/", "/join/");
		for (const [page, name] of [[phone, "Almaty driver"], [rival, "Almaty rival"]] as const) {
			await page.goto(join);
			await page.getByLabel("Language").selectOption("en");
			await page.getByLabel("Your name").fill(name);
			await page.getByRole("button", { name: "Join", exact: true }).click();
			await expect(page.locator(".catalog-controller > p").first()).toContainText(join.slice(-6));
		}
		await phone.bringToFront();
		const button = phone.getByRole("button", { name: "Vibration" });
		await expect(button).toHaveAttribute("aria-pressed", "false");
		expect(pulses).toEqual([]);
		await button.tap();
		await expect(button).toHaveAttribute("aria-pressed", "true");
		await host.getByRole("button", { name: "Start round" }).click();
		const nitro = phone.getByRole("button", { name: "Nitro", exact: true });
		await expect(nitro).toBeEnabled();
		await expect(phone.locator(".catalog-controller > p").first()).toContainText(/ · [1-9]\d*$/);
		await nitro.tap();
		await expect.poll(() => pulses.filter(p => p === 19).length).toBe(1);
		// Leave the car in its initial lane. Every lane has a server-authored barrier.
		await expect.poll(() => pulses.some(p => Array.isArray(p) && p.join(",") === "30,18,20"), { timeout: 20_000 }).toBe(true);
		await button.tap();
		await expect(button).toHaveAttribute("aria-pressed", "false");
		await expect.poll(() => pulses.at(-1)).toBe(0);
	} finally {
		await Promise.all([host.close(), phone.close(), rival.close()]);
	}
});

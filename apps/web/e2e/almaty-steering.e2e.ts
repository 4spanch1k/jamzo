import { expect, test } from "@playwright/test";

test("a held steering button acts on press and release cannot apply a second lane", async ({ page }) => {
	await page.goto("/rush?lang=en");
	await page.getByRole("button", { name: "Start race" }).click();
	await expect(page.locator(".rush-page")).toHaveAttribute("data-phase","racing");
	await page.keyboard.press("ArrowLeft");
	const lane = page.locator(".rush-lane");
	await expect(lane).toHaveText("Lane 1/3");
	const right = page.getByRole("button", { name: "Steer right" });
	await right.hover();
	await page.mouse.down();
	await expect(lane).toHaveText("Lane 2/3");
	await page.mouse.up();
	await expect(lane).toHaveText("Lane 2/3");
	await right.focus();
	await page.keyboard.press("Enter");
	await expect(lane).toHaveText("Lane 3/3");
});

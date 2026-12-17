import { expect, test } from "@playwright/test";

test("host runs a round with two phone controllers", async ({ browser, page }) => {
  await page.goto("/");
  await page.getByLabel("Language").selectOption("en");
  await page.getByRole("button", { name: "Create room" }).click();
  await expect(page).toHaveURL(/\/host\/[A-Z2-9]{6}$/);
  const code = page.url().split("/").pop();
  await expect(page.getByText("Scan the QR code")).toBeVisible();

  const blueContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const redContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const blue = await blueContext.newPage();
    const red = await redContext.newPage();
    for (const [phone, name] of [[blue, "Alex"], [red, "Sam"]] as const) {
      await phone.goto(`/join/${code}`);
      await phone.getByLabel("Language").selectOption("en");
      await phone.getByLabel("Your name").fill(name);
      await phone.getByRole("button", { name: "Join" }).click();
      await expect(phone.getByText("Wait for the round to start")).toBeVisible();
    }
    const adminPromise = page.waitForEvent("popup");
    await page.getByRole("link", { name: "Open host dashboard" }).click();
    const admin = await adminPromise;
    await admin.getByLabel("Language").selectOption("en");
    await admin.getByRole("button", { name: "Start round" }).click();
    await expect(blue.getByRole("button", { name: "PUSH!" })).toBeVisible();
    await blue.getByRole("button", { name: "PUSH!" }).click();
    await expect(page.locator(".scores .blue b")).toHaveText("1.0");
    await blue.reload();
    await blue.getByLabel("Language").selectOption("en");
    await expect(blue.getByRole("button", { name: "PUSH!" })).toBeVisible();
    await admin.getByRole("button", { name: "Back to lobby" }).click();
    await expect(red.getByText("Wait for the round to start")).toBeVisible();
  } finally {
    await blueContext.close();
    await redContext.close();
  }
});

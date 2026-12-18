import { expect, test } from "@playwright/test";

test("Almaty Rush opens from the lobby and responds to the keyboard", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Language").selectOption("en");
  await page.getByRole("link", { name: "Almaty Rush · solo time trial" }).click();
  await expect(page).toHaveURL(/\/rush\/?\?lang=en$/);
  await expect(page.getByRole("img", { name: "Almaty race circuit" }).locator("canvas")).toBeVisible();

  await page.getByRole("button", { name: "Start race" }).click();
  await expect(page.getByText("Lane 2/3", { exact: true })).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText("Lane 1/3", { exact: true })).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText("Lane 1/3", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Boost" })).toBeEnabled();
  await page.keyboard.press("Space");
  await expect(page.getByText(/^Boosts left\s*2\/3$/)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("Lane 2/3", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Back to lobby" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: /Создать комнату|Create room/ })).toBeVisible();
});

test.describe("Almaty Rush on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("touch steering works without the room server and a crash can be replayed", async ({ page }) => {
    test.setTimeout(60_000);
    const roomRequests: string[] = [];
    const socketEndpoint = /\/socket\.io\//;
    await page.route(socketEndpoint, route => {
      roomRequests.push(route.request().url());
      return route.abort();
    });
    page.on("websocket", socket => {
      if (socketEndpoint.test(socket.url())) roomRequests.push(socket.url());
    });

    await page.goto("/rush?lang=en");
    await expect(page.getByRole("img", { name: "Almaty race circuit" }).locator("canvas")).toBeVisible();
    await page.getByRole("button", { name: "Start race" }).tap();
    // Spend the first boost before steering through any pickup that could refill it.
    await page.getByRole("button", { name: "Boost" }).tap();
    await expect(page.getByText(/^Boosts left\s*2\/3$/)).toBeVisible();
    await page.getByRole("button", { name: "Steer right" }).tap();
    await expect(page.getByText("Lane 3/3", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Steer left" }).tap();
    await expect(page.getByText("Lane 2/3", { exact: true })).toBeVisible();

    // Wait for the live simulation, without forcing the software GPU to render every virtual frame.
    const raceOver = page.getByRole("heading", { name: "Race over" });
    await expect(raceOver).toBeVisible({ timeout: 45_000 });
    await expect(page.getByText(/^Damage\s*3\/3$/)).toBeVisible();
    await page.getByRole("button", { name: "Race again" }).tap();
    await expect(page.getByText("Lane 2/3", { exact: true })).toBeVisible();
    await expect(page.getByText(/^Boosts left\s*3\/3$/)).toBeVisible();
    await expect(raceOver).toHaveCount(0);
    expect(roomRequests).toEqual([]);
  });
});

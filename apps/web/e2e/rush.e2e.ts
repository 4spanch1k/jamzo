import { expect, test } from "@playwright/test";

test("Almaty Rush opens from the lobby and responds to the keyboard", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Language").selectOption("en");
  await page.getByRole("link", { name: "Almaty Rush · solo time trial" }).click();
  await expect(page).toHaveURL(/\/rush\/?\?lang=en$/);
  await expect(page.getByRole("img", { name: "Almaty race circuit" }).locator("canvas")).toBeVisible({ timeout: 30_000 });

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

  test("touch steering, recoverable hits and a full replay work without the room server", async ({ page }) => {
    test.setTimeout(180_000);
    const roomRequests: string[] = [];
    const socketEndpoint = /\/socket\.io\//;
    await page.route(socketEndpoint, route => {
      roomRequests.push(route.request().url());
      return route.abort();
    });
    page.on("websocket", socket => {
      if (socketEndpoint.test(socket.url())) roomRequests.push(socket.url());
    });

    await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
    await page.goto("/rush?lang=en");
    await expect(page.getByRole("img", { name: "Almaty race circuit" }).locator("canvas")).toBeVisible({ timeout: 30_000 });
    await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
    await page.getByRole("button", { name: "Start race" }).tap({ force: true });
    await page.clock.fastForward(3010);
    // Spend the first boost before steering through any pickup that could refill it.
    await page.getByRole("button", { name: "Boost" }).tap({ force: true });
    await expect(page.getByText(/^Boosts left\s*2\/3$/)).toBeVisible();
    await page.getByRole("button", { name: "Steer right" }).tap({ force: true });
    await expect(page.getByText("Lane 3/3", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Steer left" }).tap({ force: true });
    await expect(page.getByText("Lane 2/3", { exact: true })).toBeVisible();

    // Advance the real solo physics clock, not the renderer or a fake game state.
    // The same check runs on both the old short circuit and the expanded route.
    const hits = page.locator(".rush-hud > span").filter({ hasText: /Hits|Damage/ }).locator("b");
    let survived = false;
    for (let i = 0; i < 40; i++) {
      await page.clock.fastForward(3_000);
      if (Number.parseInt(await hits.innerText(), 10) >= 3) {
        survived = await page.locator(".rush-page").getAttribute("data-phase") === "racing";
        break;
      }
    }
    expect(survived).toBe(true);
    await expect(page.getByRole("button", { name: "Steer left" })).toBeEnabled();
    const ownDistance = page.locator('.rush-leaderboard li[aria-current="true"]');
    const atImpact = Number.parseInt((await ownDistance.getAttribute("data-distance")) ?? "0", 10);
    await page.clock.fastForward(600);
    expect(Number.parseInt((await ownDistance.getAttribute("data-distance")) ?? "0", 10)).toBeGreaterThan(atImpact);
    await page.clock.fastForward(180_000);
    const finish = page.getByRole("heading", { name: "Finish!" });
    await expect(finish).toBeVisible();
    await page.getByRole("button", { name: "Race again" }).tap({ force: true });
    await page.clock.fastForward(3010);
    await expect(page.getByText("Lane 2/3", { exact: true })).toBeVisible();
    await expect(page.getByText(/^Boosts left\s*3\/3$/)).toBeVisible();
    await expect(finish).toHaveCount(0);
    expect(roomRequests).toEqual([]);
  });
});

import { writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { captureBombStage } from "./bomb-fixture";

type DrawProbe = { copies: number; draws: number; lastWidth: number };
type ProbeWindow = Window & { __bombProbe: DrawProbe };

test("Bomb projector reuses the scenery between animated draws and rebakes it on resize", async ({ page }, info) => {
  test.setTimeout(70_000);
  await page.setViewportSize({ width: 960, height: 760 });
  await page.addInitScript(() => {
    const counts: DrawProbe = { copies: 0, draws: 0, lastWidth: 0 };
    (window as unknown as ProbeWindow).__bombProbe = counts;
    const gl = WebGL2RenderingContext.prototype;
    const copy = gl.copyTexSubImage2D;
    gl.copyTexSubImage2D = function (...args) {
      counts.copies++;
      counts.lastWidth = args[6];
      return copy.apply(this, args);
    };
    const draw = gl.drawElements;
    gl.drawElements = function (...args) {
      counts.draws++;
      return draw.apply(this, args);
    };
  });
  await page.goto("/");
  await page.getByLabel("Language").selectOption("en");
  await page.getByRole("button", { name: "Create room" }).click();
  const art = page.waitForResponse(r => new URL(r.url()).pathname === "/bomb-party/midway.webp");
  await page.getByLabel("Room game").selectOption("bomb-party");
  expect((await art).ok()).toBe(true);
  const read = () => page.evaluate(() => ({ ...(window as unknown as ProbeWindow).__bombProbe }));
  const stage = page.locator(".bp-broadcast");
  const steady = async () => {
    // Observe real GPU submissions instead of wall-clock sleeps or estimates.
    const before = await read();
    await expect.poll(async () => (await read()).draws).toBeGreaterThan(before.draws + 80);
    return read();
  };
  await expect.poll(async () => (await read()).copies).toBeGreaterThan(0);
  const warm = await steady(), unchanged = await steady();
  expect(unchanged.copies).toBe(warm.copies);
  const wide = info.outputPath("projector-wide.jpg");
  await captureBombStage(page, stage, wide);
  await info.attach("wide", { path: wide, contentType: "image/jpeg" });
  await page.setViewportSize({ width: 580, height: 760 });
  await expect.poll(async () => (await read()).lastWidth).toBeLessThan(warm.lastWidth);
  const resized = await steady();
  expect(resized.copies).toBeGreaterThan(warm.copies);
  const narrow = info.outputPath("projector-narrow.jpg");
  await captureBombStage(page, stage, narrow);
  await info.attach("narrow", { path: narrow, contentType: "image/jpeg" });
  const records = info.outputPath("scenery-cache.json");
  await writeFile(records, JSON.stringify({ warm, unchanged, resized }, null, 2));
  await info.attach("cache-observations", { path: records, contentType: "application/json" });
});

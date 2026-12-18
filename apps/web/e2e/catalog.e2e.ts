import { expect, test, type Page } from "@playwright/test";

const modes = [
  { id: "almaty-rush", label: "Almaty Rush", control: "Left" },
  { id: "rocket-rush", label: "Rocket Rush", control: "Thrust" },
  { id: "bomb-party", label: "Bomb Party", control: /^Pass:/ },
  { id: "tower-rush", label: "Tower Rush", control: "Drop block" },
  { id: "color-war", label: "Color War", control: "Forward" },
] as const;

async function english(page: Page) {
  await page.getByLabel("Language").selectOption("en");
}

test("one JAMZO room switches five games with separate phone controllers", async ({ browser }, info) => {
  // Software WebGL in CI also needs time for scene creation and shader compilation.
  test.setTimeout(240_000);
  const check = expect.configure({ timeout: 20_000 });
  const host = await browser.newPage({ viewport: { width: 960, height: 720 } });
  const phoneOptions = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
  // newPage on Browser creates an independent browser context and cookie/storage jar.
  const a = await browser.newPage(phoneOptions);
  const b = await browser.newPage(phoneOptions);
  const errors: string[] = [];
  for (const client of [host, a, b]) client.on("pageerror", error => errors.push(error.message));
  try {
    await host.goto("/");
    await english(host);
    await host.getByRole("button", { name: "Create room" }).click();
    await check(host).toHaveURL(/\/host\/[A-Z2-9]{6}$/);
    const code = host.url().split("/").at(-1)!;
    await check(host.locator(".qr svg")).toBeVisible();
    for (const [phone, name] of [[a, "Blue phone"], [b, "Red phone"]] as const) {
      await phone.goto(`/join/${code}`);
      await english(phone);
      await phone.getByLabel("Your name").fill(name);
      await phone.getByRole("button", { name: "Join", exact: true }).tap();
      await check(phone.getByText(new RegExp(` · ${code}`))).toBeVisible();
    }
    const bothConnected = host.getByRole("heading", { name: "Players · 2", exact: true });
    await check(bothConnected).toBeVisible();

    for (const mode of modes) await test.step(mode.label, async () => {
      await host.getByLabel("Room game").selectOption(mode.id);
      for (const phone of [a, b]) await check(phone.getByRole("heading", { name: mode.label, exact: true })).toBeVisible();
      await host.getByRole("button", { name: "Start round" }).click();
      await check(host.getByRole("heading", { name: "Round in progress" })).toBeVisible();
      const canvas = host.locator(".stage canvas").first();
      await check(canvas).toBeVisible();
      if (mode.id === "bomb-party") {
        const passFromA = a.getByRole("button", { name: "Pass: Red phone", exact: true });
        const passFromB = b.getByRole("button", { name: "Pass: Blue phone", exact: true });
        await check.poll(async () => await passFromA.isVisible() || await passFromB.isVisible()).toBeTruthy();
        const [current, other] = await passFromA.isVisible() ? [passFromA, passFromB] : [passFromB, passFromA];
        await current.tap();
        await check(other).toBeEnabled();
        await check(current).toHaveCount(0);
      } else {
        const control = a.getByRole("button", { name: mode.control, exact: true });
        await check(control).toBeEnabled();
        await control.tap();
      }
      if (mode.id === "rocket-rush") {
        for (const [phone, team] of [[a, "Blue"], [b, "Red"]] as const) {
          await phone.reload();
          await english(phone);
          await check(phone.getByText(new RegExp(`^${team} · ${code}`))).toBeVisible();
          await check(phone.getByRole("button", { name: "Thrust", exact: true })).toBeEnabled();
        }
        await check(bothConnected).toBeVisible();
      }
      await canvas.scrollIntoViewIfNeeded();
      await info.attach(mode.id, {
        body: await host.screenshot({ type: "jpeg", quality: 82, timeout: 20_000 }),
        contentType: "image/jpeg",
      });
      await host.getByRole("button", { name: "Back to lobby" }).click();
      await check(host.getByRole("heading", { name: "Waiting for players" })).toBeVisible();
      await check(host).toHaveURL(new RegExp(`/host/${code}$`));
    });
    expect(errors).toEqual([]);
  } finally {
    await Promise.all([host.close(), a.close(), b.close()]);
  }
});

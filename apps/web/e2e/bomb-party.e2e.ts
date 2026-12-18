import { expect, test } from "@playwright/test";

test("Bomb Party reconnects with the star, eliminates the right phone and finishes on server scores", async ({ browser }, info) => {
  test.setTimeout(75_000);
  const host = await browser.newPage({ viewport: { width: 960, height: 720 } });
  const names = ["Mira", "Aya", "Noor"];
  const phones = await Promise.all(names.map(() => browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  })));
  const pageErrors: string[] = [];
  for (const client of [host, ...phones]) client.on("pageerror", e => pageErrors.push(e.message));
  // Inspect only public game snapshots, not join acknowledgements or reconnect credentials.
  const stateKeys = new Set<string>();
  let scores: Record<string, number> | undefined;
  host.on("websocket", ws => ws.on("framereceived", ({ payload }) => {
    if (typeof payload !== "string" || !payload.startsWith("42[")) return;
    const [event, packet] = JSON.parse(payload.slice(2));
    const game = event === "game" ? packet : event === "room" ? packet.game : null;
    if (!game?.state?.players || typeof game.state.passCount !== "number") return;
    for (const key of Object.keys(game.state)) stateKeys.add(key);
    if (game.state.phase === "finished") scores = game.scores;
  }));
  try {
    await host.goto("/");
    await host.getByLabel("Language").selectOption("en");
    await host.getByRole("button", { name: "Create room" }).click();
    await expect(host).toHaveURL(/\/host\/[A-Z2-9]{6}$/);
    const code = host.url().slice(-6);
    await expect(host.locator(".qr svg")).toBeVisible();
    await host.getByLabel("Room game").selectOption("bomb-party");
    await Promise.all(phones.map(async (phone, i) => {
      await phone.goto(`/join/${code}`);
      await phone.getByLabel("Language").selectOption("en");
      await phone.getByLabel("Your name").fill(names[i]);
      await phone.getByRole("button", { name: "Join", exact: true }).tap();
      await expect(phone.getByText(new RegExp(` · ${code}`))).toBeVisible();
    }));
    await expect(host.getByRole("heading", { name: "Players · 3" })).toBeVisible();
    await host.getByRole("button", { name: "Start round" }).click();
    const stage = host.locator(".bp-broadcast");
    const owner = stage.locator(".bp-state p").nth(1);
    await expect(owner).toHaveText(/^(Mira|Aya|Noor)$/);
    const from = names.indexOf(await owner.innerText());
    const to = (from + 1) % phones.length;
    await phones[from].getByRole("button", { name: `Pass: ${names[to]}`, exact: true }).tap();
    await expect(owner).toHaveText(names[to]);
    await expect(host.locator(".clock")).toHaveText(code);
    // Ordinary page reload restores the same phone/identity in the existing round.
    await phones[to].reload();
    await phones[to].getByLabel("Language").selectOption("en");
    await expect(phones[to].getByRole("button", { name: `Pass: ${names[from]}`, exact: true })).toBeEnabled();
    await expect(host.getByRole("heading", { name: "Players · 3" })).toBeVisible();
    const screenshot = info.outputPath("star-handoff.jpg");
    await stage.screenshot({ path: screenshot, type: "jpeg", quality: 78 });
    await info.attach("star-handoff", { path: screenshot, contentType: "image/jpeg" });

    // Do not pass again before the secret fuse fires. The next holder may pass only to the other survivor.
    await expect(stage.locator(".bp-round")).toHaveText("Round 2 / 2", { timeout: 13_000 });
    await expect(owner).toHaveText(new RegExp(`^(${names.filter((_, i) => i !== to).join("|")})$`));
    const holder = names.indexOf(await owner.innerText());
    const survivor = names.findIndex((_, i) => i !== holder && i !== to);
    await expect(phones[holder].getByRole("button", { name: /^Pass:/ })).toHaveCount(1);
    await expect(phones[to].getByText("Watch this round", { exact: true })).toBeVisible();
    await phones[holder].getByRole("button", { name: `Pass: ${names[survivor]}`, exact: true }).tap();
    await expect(owner).toHaveText(names[survivor]);
    await expect(host.getByRole("heading", { name: "Round finished", exact: true })).toBeVisible({ timeout: 14_000 });
    expect(Object.values(scores ?? {}).sort((a, b) => a - b)).toEqual([0, 0, 0, 1000]);
    expect([...stateKeys].sort()).toEqual(["holderId", "lastEvent", "maxRounds", "passCount", "phase", "players", "round", "winningTeams"]);
    expect(pageErrors).toEqual([]);
  } finally {
    await Promise.all([host, ...phones].map(page => page.close()));
  }
});

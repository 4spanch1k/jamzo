import { expect, test, type Page } from "@playwright/test";
import type { RoomView } from "../../../packages/protocol/src/index";

test("four Color War phones paint, reconnect, survive display GPU loss and finish the same round", async ({
  browser,
}, info) => {
  test.setTimeout(150_000);
  const host = await browser.newPage({
    viewport: { width: 1100, height: 760 },
  });
  const phoneOptions = {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  };
  const phones = await Promise.all(Array.from({ length: 4 }, () => browser.newPage(phoneOptions)));
  // Read the finished server packet on a different client, not the host DOM.
  let finalScores: RoomView["game"] = null;
  phones[1].on("websocket", (socket) => {
    socket.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string" || !payload.startsWith('42["room",')) return;
      const [, room]: [string, RoomView] = JSON.parse(payload.slice(2));
      if (room.phase === "finished") finalScores = room.game;
    });
  });
  const errors: string[] = [];
  for (const page of [host, ...phones]) page.on("pageerror", (e) => errors.push(e.message));
  try {
    await host.goto("/");
    await host.getByLabel("Language").selectOption("en");
    await host.getByRole("button", { name: "Create room" }).click();
    await host.waitForURL(/\/host\//);
    const code = host.url().split("/").at(-1);
    if (!code) throw Error("Room URL has no code");
    await expect(host.locator(".qr svg")).toBeVisible();
    await host.getByLabel("Room game").selectOption("color-war");
    const colors = ["Blue", "Red", "Yellow", "Green"];
    for (const [i, phone] of phones.entries()) {
      await phone.goto(`/join/${code}`);
      await phone.getByLabel("Language").selectOption("en");
      await phone.getByLabel("Your name").fill(`Skater ${i + 1}`);
      await phone.getByRole("button", { name: "Join", exact: true }).tap();
      await expect(phone.getByText(`${colors[i]} · ${code}`, { exact: true })).toBeVisible();
    }
    await host.getByRole("button", { name: "Start round" }).click();
    const arena = host.locator(".jam-color");
    const canvas = arena.locator("canvas");
    await expect(canvas).toBeVisible();
    const capture = async (name: string) => {
      const path = info.outputPath(`${name}.jpg`);
      await arena.screenshot({ path, type: "jpeg", quality: 88 });
      await info.attach(name, { path, contentType: "image/jpeg" });
    };
    const press = async (page: Page, label: string) => {
      const button = page.getByRole("button", { name: label, exact: true });
      await expect(button).toBeEnabled();
      const box = await button.boundingBox();
      if (!box) throw Error(`Missing touch target: ${label}`);
      const client = await page.context().newCDPSession(page);
      await client.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
      });
      return async () => {
        await client.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
        await client.detach();
      };
    };
    const releases = await Promise.all(
      phones.map((phone, i) => press(phone, ["Right", "Left", "Back", "Forward"][i])),
    );
    const scores = () => arena.locator(".jam-color__team b").allTextContents();
    await expect
      .poll(async () => (await scores()).length === 4 && (await scores()).every((x) => Number(x) >= 7))
      .toBe(true);
    await Promise.all(releases.map((release) => release()));
    await capture("four-teams-painting");

    // A real context loss can happen on a wall display. The round must not stop
    // or silently switch to a static map without the live skaters and pickup.
    const lost = await canvas.evaluate((el) => {
      const ext = (el as HTMLCanvasElement).getContext("webgl2")?.getExtension("WEBGL_lose_context");
      if (!ext) return false;
      Object.assign(el, { restoreTestContext: () => ext.restoreContext() });
      ext.loseContext();
      return true;
    });
    expect(lost).toBe(true);
    const map = arena.getByRole("img", { name: "Territory map" });
    await expect(map).toBeVisible();
    await expect(canvas).toBeHidden();
    await host.setViewportSize({ width: 390, height: 844 });
    const glyphs = await map.locator("i").evaluateAll((cells) => {
      const visible = new Map<string, string>();
      for (const cell of cells) {
        const ink = cell.getAttribute("data-ink");
        if (!ink || ink === "0" || visible.has(ink)) continue;
        const mark = getComputedStyle(cell, "::before");
        if (mark.content !== "none" && parseFloat(mark.width) > 0)
          visible.set(ink, mark.transform + mark.borderRadius);
      }
      return [...visible.values()];
    });
    expect(new Set(glyphs).size).toBe(4);
    const markers = map.locator("[data-skater]");
    await expect(markers).toHaveCount(4);
    await expect(map.locator("[data-pickup]")).toHaveCount(1);
    const marker = markers.first();
    const id = await marker.getAttribute("data-skater");
    const pos = () => marker.getAttribute("style");
    const initial = await pos();
    const release = await press(phones[0], "Back");
    await expect.poll(pos).not.toBe(initial);
    await release();
    await host.waitForTimeout(900);
    const stopped = await pos();
    await host.waitForTimeout(400);
    expect(await pos()).toBe(stopped);
    // Close a held controller's transport, then rejoin with its persisted identity.
    const inward = await marker.evaluate((el) =>
      Number.parseFloat((el as HTMLElement).style.left) > 50 ? "Left" : "Right",
    );
    await press(phones[0], inward);
    await expect.poll(pos).not.toBe(stopped);
    await phones[0].goto("about:blank");
    await host.waitForTimeout(900);
    const offline = await pos();
    await host.waitForTimeout(400);
    expect(await pos()).toBe(offline);
    await phones[0].goto(`/join/${code}`);
    await phones[0].getByLabel("Language").selectOption("en");
    await expect(phones[0].getByText(new RegExp(`^Blue · ${code}`))).toBeVisible();
    expect(await marker.getAttribute("data-skater")).toBe(id);
    await expect(markers).toHaveCount(4);
    await capture("territory-during-gpu-loss");
    await canvas.evaluate((el) =>
      (el as HTMLCanvasElement & { restoreTestContext(): void }).restoreTestContext(),
    );
    await expect(map).toHaveCount(0);
    await expect(canvas).toBeVisible();
    await capture("recovered-portrait-court");
    await host.setViewportSize({ width: 1100, height: 760 });
    const display = await canvas.evaluate(async (element) => {
      const c = element as HTMLCanvasElement;
      const gl = c.getContext("webgl2");
      if (!gl || gl.isContextLost()) throw Error("3D context did not recover");
      const debug = gl.getExtension("WEBGL_debug_renderer_info");
      const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      const frames: number[] = [];
      await new Promise<void>((resolve) => {
        requestAnimationFrame((start) => {
          let last = start;
          requestAnimationFrame(function next(t) {
            frames.push(t - last);
            last = t;
            if (t - start < 3500) requestAnimationFrame(next);
            else resolve();
          });
        });
      });
      const sorted = [...frames].sort((a, b) => a - b);
      return {
        renderer,
        framebuffer: [c.width, c.height],
        frames: frames.length,
        fps: (1000 * frames.length) / frames.reduce((a, b) => a + b, 0),
        p95FrameMs: sorted[Math.floor(0.95 * sorted.length)],
      };
    });
    await info.attach("display-frame-timing", {
      body: JSON.stringify(display),
      contentType: "application/json",
    });
    console.log("Color War host after GPU recovery", JSON.stringify(display));
    await expect(host.getByRole("heading", { name: "Round finished" })).toBeVisible({ timeout: 75_000 });
    const totals = (await scores()).map(Number);
    await expect.poll(() => finalScores?.scores).toEqual(Object.fromEntries(
      colors.map((color, i) => [color.toLowerCase(), totals[i]]),
    ));
    const leaders = colors.filter((_, i) => totals[i] === Math.max(...totals));
    await expect(arena.locator(".jam-color__caption")).toHaveText(
      `${leaders.length === 1 ? "Winner" : "Draw"} · ${leaders.join(" / ")}`,
    );
    expect(errors).toEqual([]);
    await capture("finished-round");
  } finally {
    await Promise.all([host.close(), ...phones.map((phone) => phone.close())]);
  }
});

import { expect, type Locator, type Page } from "@playwright/test";

export async function joinBombLobby(phone: Page, code: string, name: string) {
  await phone.goto(`/join/${code}`);
  await phone.getByLabel("Language").selectOption("en");
  await phone.getByLabel("Your name").fill(name);
  await phone.getByRole("button", { name: "Join", exact: true }).tap();
  // The join *form* already prints the code. A team caption only exists once
  // our acknowledged playerId also exists in the server's broadcast roster.
  const controller = phone.getByRole("region", { name: "Bomb Party" });
  await expect(controller.getByText(new RegExp(`^(Blue|Red|Yellow|Green) · ${code}$`))).toBeVisible();
}

export async function captureBombStage(host: Page, stage: Locator, path: string) {
  await host.bringToFront();
  await stage.scrollIntoViewIfNeeded();
  await expect(stage.locator("canvas")).toBeVisible();
  await expect(stage.locator(".bp-fallback")).toHaveCount(0);
  const bounds = await stage.evaluate(el => {
    el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    const rect = el.getBoundingClientRect();
    if (rect.left < -1 || rect.top < -1 || rect.right > innerWidth + 1 || rect.bottom > innerHeight + 1) {
      throw new Error("Entire projector stage must fit inside the evidence viewport");
    }
    return { x: Math.max(0, rect.left), y: Math.max(0, rect.top), width: rect.width, height: rect.height };
  });
  // Use the projector surface. No off-screen element capture, QR or admin URL
  // in the evidence. Full-page defaults are intentionally avoided.
  return host.screenshot({ path, type: "jpeg", quality: 86, clip: bounds });
}

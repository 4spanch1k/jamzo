import { expect, test } from "@playwright/test";

import { captureBombStage, joinBombLobby } from "./bomb-fixture";

test("four controllers broadcast who passed and who was eliminated without a visible fuse", async ({
	browser,
}, info) => {
	test.setTimeout(85_000);
	const names = ["Mira", "Aya", "Noor", "Omar"];
	const host = await browser.newPage({
		viewport: { width: 1240, height: 840 },
	});
	const phones = await Promise.all(
		names.map(() =>
			browser.newPage({
				viewport: { width: 390, height: 844 },
				isMobile: true,
				hasTouch: true,
			}),
		),
	);
	const errors: string[] = [];
	const results: number[][] = [];
	for (const p of [host, ...phones])
		p.on("pageerror", (e) => errors.push(e.message));
	host.on("websocket", (ws) =>
		ws.on("framereceived", ({ payload }) => {
			if (typeof payload !== "string" || !payload.startsWith("42[")) return;
			const [kind, packet] = JSON.parse(payload.slice(2));
			const game =
				kind === "game" ? packet : kind === "room" ? packet.game : null;
			if (game?.state?.phase === "finished")
				results.push(Object.values(game.scores));
		}),
	);
	try {
		await host.goto("/");
		await host.getByLabel("Language").selectOption("en");
		await host.getByRole("button", { name: "Create room" }).click();
		await expect(host).toHaveURL(/\/host\/[A-Z2-9]{6}$/);
		const code = host.url().slice(-6);
		await host.getByLabel("Room game").selectOption("bomb-party");
		await Promise.all(phones.map((phone, i) => joinBombLobby(phone, code, names[i])));
		await host.bringToFront();
		await expect(
			host.getByRole("heading", { name: "Players · 4" }),
		).toBeVisible();
		await host.getByRole("button", { name: "Start round" }).click();
		const stage = host.locator(".bp-broadcast"),
			cue = stage.getByRole("status");
		const current = cue.locator(".bp-copy p").nth(1);
		await expect(current).toHaveText(/^(Mira|Aya|Noor|Omar)$/);
		const from = names.indexOf(await current.innerText()),
			to = (from + 1) % 4;
		// Capture the public DOM cue when it changes, before screenshot encoding.
		// A low-end projector may spend most of the 1.6s celebration rendering.
		const nextPop = host.evaluate(
			() =>
				new Promise<string[]>((resolve) => {
					const status = document.querySelector(".bp-state");
					if (!status) throw new Error("Missing projector status");
					const observer = new MutationObserver(() => {
						if (status.getAttribute("data-event") !== "pop") return;
						observer.disconnect();
						resolve(
							[...status.querySelectorAll("p")].map((p) => p.textContent ?? ""),
						);
					});
					observer.observe(status, {
						attributes: true,
						childList: true,
						characterData: true,
						subtree: true,
					});
				}),
		);
		await phones[from]
			.getByRole("button", { name: `Pass: ${names[to]}`, exact: true })
			.tap();
		await host.bringToFront();
		await expect(cue).toHaveAttribute("data-event", "pass");
		await expect(cue.locator(".bp-copy p").first()).toHaveText(
			`Pass from ${names[from]}`,
		);
		await expect(current).toHaveText(names[to]);
		await expect(host.locator(".clock")).toHaveText(code);
		const handoff = info.outputPath("handoff.jpg");
		await captureBombStage(host, stage, handoff);
		await info.attach("handoff", { path: handoff, contentType: "image/jpeg" });
		expect(await nextPop).toEqual(["Pop! Out this round", names[to]]);
		await expect(
			phones[to].getByText("Watch this round", { exact: true }),
		).toBeVisible();
		const phoneCapture = info.outputPath("spectator-phone.png");
		await phones[to].bringToFront();
		await phones[to].screenshot({ path: phoneCapture, style: ".catalog-controller > p:not([role]) { visibility: hidden !important }" });
		await info.attach("eliminated-phone", { path: phoneCapture, contentType: "image/png" });
		await host.bringToFront();
		await expect(
			host.getByRole("heading", { name: "Round finished", exact: true }),
		).toBeVisible({ timeout: 34_000 });
		expect(
			results.some((s) => s.sort((a, b) => a - b).join(",") === "0,0,0,1000"),
		).toBe(true);
		expect(errors).toEqual([]);
	} finally {
		await Promise.all([host, ...phones].map((p) => p.close()));
	}
});

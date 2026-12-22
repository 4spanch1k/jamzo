import { writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import type { AlmatyRoomState } from "../../../games/almaty-rush/src/room-game";

// Real production host, unmodified phone UIs and read-only observation of official
// snapshots. No synthetic velocities, impact events or test-only simulation routes.
test("a phone's nitro shunts another team and independent clients receive the same impact", async ({
	browser,
	baseURL,
}, info) => {
	test.skip(
		process.env.JAMZO_CONTACT_PROOF !== "1",
		"Opt-in timed live network evidence; run on an idle renderer.",
	);
	test.setTimeout(90000);
	const host = await browser.newPage({
		baseURL,
		viewport: { width: 800, height: 450 },
	});
	const phones = await Promise.all(
		Array.from({ length: 4 }, () =>
			browser.newPage({
				baseURL,
				hasTouch: true,
				isMobile: true,
				viewport: { width: 390, height: 844 },
			}),
		),
	);
	const clients = [host, ...phones],
		seen = clients.map(() => new Map<string, AlmatyRoomState>());
	let race: AlmatyRoomState | undefined;
	const errors: string[] = [];

	try {
		for (const [i, page] of clients.entries()) {
			page.on("pageerror", (e) => errors.push(e.message));

			page.on("websocket", (sock) =>
				sock.on("framereceived", ({ payload }) => {
					if (typeof payload !== "string" || !payload.startsWith("42[")) return;
					const [event, data] = JSON.parse(payload.slice(2));
					const state =
						event === "game"
							? data.state
							: event === "room"
								? data.game?.state
								: undefined;
					if (state?.kind !== "almaty-rush") return;
					if (i === 4) race = state;
					const hit = state.cars[3].lastContact;
					if (hit?.kind === "rear" && hit.nitro && hit.otherSlot === 1)
						seen[i].set(hit.id, state);
				}),
			);
		}
		await host.goto("/");
		await host.getByLabel("Language").selectOption("en");
		await host.getByRole("button", { name: "Create room" }).click();
		await expect(host).toHaveURL(/\/host\/[A-Z2-9]{6}$/);
		const join = host.url().replace("/host/", "/join/");
		await host.getByLabel("Room game").selectOption("almaty-rush");
		for (const [i, phone] of phones.entries()) {
			await phone.goto(join);
			await phone.getByLabel("Language").selectOption("en");
			await phone
				.getByLabel("Your name")
				.fill(["Ali", "Dana", "Mira", "Eldar"][i]);
			await phone.getByRole("button", { name: "Join", exact: true }).tap();
			await expect(
				phone.locator(".catalog-controller > p").first(),
			).toContainText(join.slice(-6));
		}
		await Promise.all([
			host.getByRole("button", { name: "Start round" }).click(),
			(async () => {
				await expect
					.poll(() => race?.cars[1].distance ?? -1, { timeout: 25000 })
					.toBeGreaterThan(0);
				await phones[3].bringToFront();
				await phones[3]
					.getByRole("button", { name: "Nitro", exact: true })
					.tap();
			})(),
		]);
		// Pressing Nitro sends a real green crew command. A stock front red car is in
		// the same lane. All four independent phones must agree on the ID AND partner slots.
		await expect
			.poll(
				() =>
					[...seen[4].keys()].some((id) =>
						seen.slice(1).every((client) => client.has(id)),
					),
				{ timeout: 15000 },
			)
			.toBe(true);
		const id = [...seen[4].keys()].find((id) =>
			seen.slice(1).every((client) => client.has(id)),
		);
		if (!id) throw new Error("Missing replicated shunt");
		const observations = [1, 2, 3, 4].map((i) => {
			const s = seen[i].get(id);
			if (!s) throw new Error("Missing subscriber");
			const red = s.cars[1].lastContact,
				green = s.cars[3].lastContact;
			expect(red?.id).toBe(id);
			expect(green?.id).toBe(id);
			expect(red?.otherSlot).toBe(3);
			expect(red?.normalZ).toBeGreaterThan(0.85);
			expect(green?.normalZ).toBeLessThan(-0.85);
			return {
				client: ["host", "blue", "red", "yellow", "green"][i],
				red,
				green,
			};
		});
		expect(errors).toEqual([]);
		await writeFile(
			info.outputPath("observed-authoritative-contacts.json"),
			JSON.stringify(observations, null, 2),
		);
		await info.attach("observed-authoritative-contacts", {
			body: JSON.stringify(observations, null, 2),
			contentType: "application/json",
		});
	} finally {
		await Promise.all(clients.map((p) => p.close()));
	}
});

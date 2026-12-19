import { expect, test } from "@playwright/test";
import type { RoomView } from "@partyverse/protocol";
import type { AlmatyRoomState } from "../../../games/almaty-rush/src/room-game";

test("four touch crews race, rejoin with the same identity and receive the server scores", async ({
	browser,
}, info) => {
	test.setTimeout(105_000);
	const capture = process.env.JAMZO_HERO_CAPTURE === "1";
	const host = await browser.newPage({
		viewport: capture
			? { width: 2146, height: 1640 }
			: { width: 1280, height: 800 },
		deviceScaleFactor: 1,
	});
	const phones = await Promise.all(
		Array.from({ length: 4 }, () =>
			browser.newPage({
				viewport: { width: 390, height: 844 },
				isMobile: true,
				hasTouch: true,
			}),
		),
	);
	const errors: string[] = [];
	const snapshots: AlmatyRoomState[] = [];
	let room: RoomView | undefined;
	const disconnected = new Set<string>();
	for (const page of [host, ...phones])
		page.on("pageerror", (error) => errors.push(error.message));
	// Observe only the official host's public broadcasts, never supply a simulated race state.
	host.on("websocket", (ws) =>
		ws.on("framereceived", ({ payload }) => {
			if (typeof payload !== "string" || !payload.startsWith("42[")) return;
			const [event, data] = JSON.parse(payload.slice(2));
			if (event === "room") {
				room = data as RoomView;
				for (const player of room.players)
					if (!player.connected) disconnected.add(player.id);
			}
			const state =
				event === "game"
					? data.state
					: event === "room"
						? data.game?.state
						: null;
			if (state?.kind === "almaty-rush") snapshots.push(state);
		}),
	);
	try {
		await host.goto("/");
		await host.getByLabel("Language").selectOption("en");
		await host.getByRole("button", { name: "Create room" }).click();
		await expect(host).toHaveURL(/\/host\/[A-Z2-9]{6}$/);
		const joinPath = host.url().replace("/host/", "/join/");
		const code = joinPath.slice(-6);
		await expect(host.locator(".qr svg")).toBeVisible();
		if (capture) {
			const qr = info.outputPath("projector-qr.png");
			await host.locator(".qr svg").screenshot({ path: qr });
			await info.attach("projector-qr", { path: qr, contentType: "image/png" });
		}
		await host.getByLabel("Room game").selectOption("almaty-rush");
		const names = ["Aru", "Dias", "Sana", "Nuri"];
		for (const [i, phone] of phones.entries()) {
			await phone.goto(joinPath);
			await phone.getByLabel("Language").selectOption("en");
			await phone.getByLabel("Your name").fill(names[i]);
			await phone.getByRole("button", { name: "Join", exact: true }).tap();
			await expect(
				phone.locator(".catalog-controller > p").first(),
			).toContainText(code);
		}
		await expect(
			host.getByRole("heading", { name: "Players · 4" }),
		).toBeVisible();
		await expect.poll(() => room?.players.length).toBe(4);
		const roster = names.map((name) =>
			room?.players.find((player) => player.name === name),
		);
		expect(new Set(roster.map((player) => player?.team))).toEqual(
			new Set(["blue", "red", "yellow", "green"]),
		);
		const blue = phones[roster.findIndex((player) => player?.team === "blue")];
		const returnIndex = roster.findIndex((player) => player?.team === "green");
		const returnId = roster[returnIndex]?.id;
		if (!returnId) throw Error("Missing official green crew ID");
		await host.getByRole("button", { name: "Start round" }).click();
		await Promise.all([
			(async () => {
				await blue.getByRole("button", { name: "Right", exact: true }).tap();
				await blue.getByRole("button", { name: "Nitro", exact: true }).tap();
			})(),
			(async () => {
				if (!capture) return;
				const stage = host.locator(".rush-room > div").first();
				await expect(
					stage.locator(".rush-world-markers i:not([hidden])"),
				).toHaveCount(4);
				await stage.scrollIntoViewIfNeeded();
				const bounds = await stage.boundingBox();
				if (
					!bounds ||
					Math.round(bounds.width) !== 1920 ||
					Math.round(bounds.height) !== 1080
				)
					throw Error("Expected a full 1920×1080 host broadcast");
				const atStart = snapshots.at(-1)?.elapsedMs;
				const shot = info.outputPath("live-host.png");
				await host.screenshot({ path: shot, clip: bounds });
				const atEnd = snapshots.at(-1)?.elapsedMs;
				await info.attach("live-host", {
					path: shot,
					contentType: "image/png",
				});
				await info.attach("live-host-window", {
					body: JSON.stringify({
						atStart,
						atEnd,
						clock: "wall time; four separate touch browsers",
					}),
					contentType: "application/json",
				});
			})(),
		]);
		await expect
			.poll(() =>
				snapshots.some((s) =>
					s.cars.some((c) => c.team === "blue" && c.lane === 0),
				),
			)
			.toBe(true);
		await expect
			.poll(() =>
				snapshots.some((s) =>
					s.cars.some((c) => c.team === "blue" && c.turbo > 0),
				),
			)
			.toBe(true);
		const green = phones[returnIndex];
		await green.goto("about:blank");
		await expect.poll(() => disconnected.has(returnId)).toBe(true);
		await green.goto(joinPath);
		await green.getByLabel("Language").selectOption("en");
		await expect(green.getByRole("button", { name: "Right" })).toBeEnabled();
		await expect
			.poll(() => room?.players.find((p) => p.id === returnId)?.connected)
			.toBe(true);
		await expect(
			green.locator(".catalog-controller > p").first(),
		).toContainText("Green · ");
		await host.bringToFront();
		await expect(
			host.getByRole("heading", { name: "Round finished", exact: true }),
		).toBeVisible({ timeout: 60_000 });
		await expect.poll(() => room?.phase).toBe("finished");
		expect(room?.players).toHaveLength(4);
		const final = snapshots.at(-1);
		if (!final?.complete || !room?.game)
			throw Error("Server did not broadcast a finished race");
		const scores = room.game.scores;
		for (const [i, phone] of phones.entries()) {
			const team = roster[i]?.team;
			if (!team) throw Error("Missing team");
			const car = final.cars.find((c) => c.team === team);
			if (!car) throw Error(`Missing final car for ${team}`);
			expect(scores[team]).toBe(Math.max(0, Math.floor(car.distance)));
			await expect(phone.locator(".catalog-controller > p").first()).toHaveText(
				new RegExp(` · ${code} · ${scores[team]}$`),
			);
			await expect(phone.getByRole("button", { name: "Nitro" })).toBeDisabled();
		}
		await expect(host.locator(".rush-room canvas")).toBeVisible();
		await expect(host.locator(".rush-no-gl")).toHaveCount(0);
		expect(errors).toEqual([]);
		await info.attach("round", {
			body: JSON.stringify(
				{
					joinPath,
					snapshots: snapshots.length,
					roundElapsedMs: final.elapsedMs,
					scores,
					rejoinedSamePlayer: true,
					touchSteeringAndNitro: true,
					cars: final.cars.map(({ team, distance, lap, status }) => ({
						team,
						distance,
						lap,
						status,
					})),
				},
				null,
				2,
			),
			contentType: "application/json",
		});
	} finally {
		await Promise.all([host, ...phones].map((page) => page.close()));
	}
});

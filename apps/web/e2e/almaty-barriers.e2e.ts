import { expect, test, type Page } from "@playwright/test";
import type { AlmatyRoomState } from "../../../games/almaty-rush/src/room-game";

test("the projector and four real phone clients observe the same authoritative barrier hits", async ({
	browser,
	baseURL,
}, info) => {
	test.setTimeout(75_000);
	const host = await browser.newPage({
			baseURL,
			viewport: { width: 640, height: 450 },
		}),
		contexts = await Promise.all(
			Array.from({ length: 4 }, () =>
				browser.newContext({
					baseURL,
					viewport: { width: 390, height: 844 },
					isMobile: true,
					hasTouch: true,
				}),
			),
		);
	const phones = await Promise.all(contexts.map((c) => c.newPage()));
	const clients = [host, ...phones];
	type Mark = Pick<
		AlmatyRoomState["cars"][number],
		"team" | "hits" | "lastBarrier" | "barrierHitAt" | "barrierEntrySpeed"
	>;
	const seen = clients.map(() => new Map<string, Mark>());
	const errors: string[] = [];
	function observe(p: Page, i: number) {
		p.on("pageerror", (err) => errors.push(err.message));
		p.on("websocket", (ws) =>
			ws.on("framereceived", ({ payload }) => {
				if (typeof payload !== "string" || !payload.startsWith("42[")) return;
				const [event, data] = JSON.parse(payload.slice(2));
				const snap =
					event === "game"
						? data.state
						: event === "room"
							? data.game?.state
							: null;
				if (snap?.kind !== "almaty-rush") return;
				for (const {
					team,
					hits,
					lastBarrier,
					barrierHitAt,
					barrierEntrySpeed,
				} of (snap as AlmatyRoomState).cars) {
					if (hits > 0)
						seen[i].set(`${team}:${hits}`, {
							team,
							hits,
							lastBarrier,
							barrierHitAt,
							barrierEntrySpeed,
						});
				}
			}),
		);
	}
	try {
		clients.forEach(observe);
		await host.goto("/");
		await host.getByLabel("Language").selectOption("en");
		await host.getByRole("button", { name: "Create room" }).click();
		await expect(host).toHaveURL(/\/host\/[A-Z2-9]{6}$/);
		const join = host.url().replace("/host/", "/join/");
		await expect(host.locator(".qr svg")).toBeVisible();
		await host.getByLabel("Room game").selectOption("almaty-rush");
		for (const [i, p] of phones.entries()) {
			await p.goto(join);
			await p.getByLabel("Language").selectOption("en");
			await p.getByLabel("Your name").fill(`Crew ${i}`);
			await p.getByRole("button", { name: "Join", exact: true }).tap();
			await expect(p.locator(".catalog-controller > p").first()).toContainText(
				join.slice(-6),
			);
		}
		await host.getByRole("button", { name: "Start round" }).click();
		const teams = ["blue", "red", "yellow", "green"];
		await expect
			.poll(() => seen.every((s) => teams.every((t) => s.has(`${t}:1`))), {
				timeout: 40_000,
			})
			.toBe(true);
		const marks = teams.map((t) => {
			const mark = seen[0].get(`${t}:1`);
			if (!mark) throw Error("Missing projector impact");
			return mark;
		});
		for (const mark of marks) {
			expect(mark.barrierEntrySpeed).toBeGreaterThan(15);
			expect(mark.barrierHitAt).toBeGreaterThan(0);
			for (const receiver of seen)
				expect(receiver.get(`${mark.team}:1`)).toEqual(mark);
		}
		await expect(host.locator(".rush-room canvas")).toBeVisible();
		await info.attach("projector-after-barrier", {
			body: await host.locator(".rush-room canvas").screenshot(),
			contentType: "image/png",
		});
		const old = seen[4].get("green:1");
		if (!old) throw Error("Missing original green impact");
		await phones[3].close();
		const rejoined = await contexts[3].newPage();
		seen[4].clear();
		observe(rejoined, 4);
		await rejoined.goto(join);
		await rejoined.getByLabel("Language").selectOption("en");
		await expect(
			rejoined.locator(".catalog-controller > p").first(),
		).toContainText("Green");
		await expect
			.poll(
				() =>
					Array.from(seen[4].values()).filter((x) => x.team === "green").length,
				{ timeout: 10000 },
			)
			.toBeGreaterThan(0);
		const returned = [...seen[4].values()].find((x) => x.team === "green");
		if (!returned) throw Error("Missing reconnected green impact");
		expect(returned.hits).toBeGreaterThanOrEqual(old.hits);
		await expect
			.poll(() => seen[0].get(`green:${returned.hits}`))
			.toEqual(returned);
		expect(errors).toEqual([]);
		await info.attach("barrier-authority", {
			body: JSON.stringify(
				{ subscriberCount: 5, observed: marks, reconnected: returned },
				null,
				2,
			),
			contentType: "application/json",
		});
	} finally {
		await Promise.all([host.close(), ...contexts.map((c) => c.close())]);
	}
});

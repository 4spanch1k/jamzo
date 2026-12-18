import { expect, test, type Page } from "@playwright/test";
import type { RoomView } from "@partyverse/protocol";
import type { TowerState } from "../../../games/tower-rush/src/index";

type GameView = NonNullable<RoomView["game"]>;

const teams = ["blue", "red", "yellow", "green"] as const;
type Team = (typeof teams)[number];
const sleep = (ms: number) =>
	new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, ms)));

/** Observe the ordinary public Socket.IO broadcasts. The test never injects inputs or scores. */
function observe(page: Page) {
	const seen: { room?: RoomView; state?: TowerState } = {};
	page.on("websocket", (ws) =>
		ws.on("framereceived", ({ payload }) => {
			if (typeof payload !== "string" || !payload.startsWith("42[")) return;
			const [event, data] = JSON.parse(payload.slice(2));
			if (event === "room") seen.room = data as RoomView;
			const g: GameView | undefined =
				event === "room" ? data.game : event === "game" ? data : undefined;
			if ((g?.state as TowerState | undefined)?.kind === "tower-rush")
				seen.state = g?.state as TowerState;
		}),
	);
	return seen;
}

test("Tower: four touch controllers finish a real round and recover a tall tower after disconnect", async ({
	browser,
}, info) => {
	test.setTimeout(150_000);
	const check = expect.configure({ timeout: 12_000 });
	const host = await browser.newPage({
		viewport: { width: 1100, height: 760 },
	});
	const contexts = await Promise.all(
		teams.map(() =>
			browser.newContext({
				viewport: { width: 390, height: 844 },
				isMobile: true,
				hasTouch: true,
			}),
		),
	);
	const phones = await Promise.all(
		contexts.map((context) => context.newPage()),
	);
	const observed = observe(phones[1]);
	const errors: string[] = [];
	const monitor = (p: Page) => {
		p.on("pageerror", (e) => errors.push(e.message));
		p.on("console", (m) => {
			if (
				/Shader Error|VALIDATE_STATUS false|CONTEXT_LOST_WEBGL/i.test(m.text())
			)
				errors.push(m.text());
		});
	};
	for (const page of [host, ...phones]) monitor(page);
	try {
		await host.goto("/");
		await host.getByLabel("Language").selectOption("en");
		await host.getByRole("button", { name: "Create room" }).click();
		await check(host).toHaveURL(/\/host\/[A-Z2-9]{6}$/);
		const code = host.url().split("/").at(-1);
		if (!code) throw new Error("Room has no join code");
		await check(host.locator(".qr svg")).toBeVisible();
		await host.getByLabel("Room game").selectOption("tower-rush");
		const control = (p: Page) =>
			p.getByRole("button", { name: "Drop block", exact: true });
		const counts = [0, 0, 0, 0];
		for (const [i, p] of phones.entries()) {
			await p.goto(`/join/${code}`);
			await p.getByLabel("Language").selectOption("en");
			await p.getByLabel("Your name").fill(`Crane ${i + 1}`);
			await p.getByRole("button", { name: "Join", exact: true }).tap();
			await check(
				host.getByRole("heading", { name: `Players · ${i + 1}`, exact: true }),
			).toBeVisible();
			await check(p.locator(".catalog-controller")).toContainText(
				new RegExp(teams[i], "i"),
			);
		}
		await host.getByRole("button", { name: "Start round" }).click();
		await check.poll(() => observed.state?.phase).toBe("playing");
		await check(host.locator(".tower-world canvas")).toBeVisible();
		const id = observed.room?.players.find((p) => p.team === "blue")?.id;
		expect(id).toBeTruthy();
		async function build(i: number, target: number) {
			const p = phones[i],
				team: Team = teams[i],
				button = control(p);
			await check(button).toBeEnabled();
			await button.scrollIntoViewIfNeeded();
			const box = await button.boundingBox();
			if (!box) throw new Error("Drop button has no touch target");
			let previous = -1;
			while (
				observed.state?.phase === "playing" &&
				observed.state.towers[team].floors.length - 1 < target
			) {
				const tower = observed.state.towers[team];
				if (tower.dropAt !== null || tower.spawnAt === previous) {
					await sleep(25);
					continue;
				}
				// Aim for the next centered swing. Only a normal browser touchscreen tap actuates the crane.
				const first = tower.spawnAt + tower.periodMs / 4,
					step = tower.periodMs / 2;
				const due =
					first +
					Math.max(0, Math.ceil((Date.now() + 35 - first) / step)) * step;
				await sleep(due - Date.now());
				if (observed.state?.phase !== "playing") break;
				await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
				previous = tower.spawnAt;
				counts[i]++;
			}
		}
		await Promise.all(teams.map((_, i) => build(i, 6)));
		const midState = observed.state;
		if (!midState) throw new Error("No Tower snapshot after building");
		expect(teams.every((c) => midState.towers[c].floors.length >= 7)).toBe(
			true,
		);
		const atDisconnect = midState.towers.blue.floors.length - 1;
		const blueContext = phones[0].context();
		// Disconnect the actual tab while retaining its browser storage, then return using the QR join route.
		const returned = await blueContext.newPage();
		monitor(returned);
		await phones[0].close();
		phones[0] = returned;
		await check
			.poll(() => observed.room?.players.find((p) => p.id === id)?.connected)
			.toBe(false);
		await returned.goto(`/join/${code}`);
		await returned.getByLabel("Language").selectOption("en");
		await check(control(returned)).toBeEnabled();
		await check
			.poll(() => observed.room?.players.find((p) => p.id === id)?.connected)
			.toBe(true);
		expect(observed.room?.players).toHaveLength(4);
		await check(returned.locator(".catalog-controller")).toContainText(
			`Blue · ${code} · ${atDisconnect}`,
		);
		const stage = host.locator(".tower-rush");
		await stage.scrollIntoViewIfNeeded();
		const mid = info.outputPath("midround.png");
		await stage.screenshot({ path: mid, timeout: 20_000 });
		await info.attach("tower-midround-four-sites", {
			path: mid,
			contentType: "image/png",
		});
		await Promise.all(teams.map((_, i) => build(i, [12, 8, 9, 10][i])));
		await check(
			host.getByRole("heading", { name: "Round finished" }),
		).toBeVisible();
		await check.poll(() => observed.room?.phase).toBe("finished");
		const final = observed.room?.game;
		if (!final)
			throw new Error("Finished room has no authoritative game result");
		const score = Object.fromEntries(
			teams.map((c) => [
				c,
				(final.state as TowerState).towers[c].floors.length - 1,
			]),
		);
		expect(final.scores).toMatchObject(score);
		const endState = final.state as TowerState;
		// Both winning by height and exhausting the real server clock are valid complete rounds.
		expect(endState.phase).toBe("finished");
		expect(
			Math.max(...Object.values(score)) === endState.targetFloors ||
				endState.now >= endState.endsAt,
		).toBe(true);
		expect(score.blue).toBeGreaterThan(atDisconnect);
		const winningTeams = teams.filter(
			(c) => score[c] === Math.max(...Object.values(score)),
		);
		for (const [i, c] of teams.entries()) {
			const card = host.locator(`.tower-score [data-team=${c}]`);
			await check(card).toHaveAttribute(
				"data-result",
				winningTeams.includes(c)
					? winningTeams.length === 1
						? "winner"
						: "tie"
					: "idle",
			);
			await check(host.locator(`.tower-score [data-team=${c}] b`)).toHaveText(
				String(score[c]),
			);
			await check(phones[i].locator(".catalog-controller")).toContainText(
				` · ${code} · ${score[c]}`,
			);
			await check(control(phones[i])).toBeDisabled();
		}
		const end = info.outputPath("final.png");
		await stage.screenshot({ path: end, timeout: 20_000 });
		await info.attach("tower-final-four-sites", {
			path: end,
			contentType: "image/png",
		});
		await info.attach("tower-observed", {
			body: JSON.stringify({
				score,
				taps: counts,
				atDisconnect,
				finishedBy: endState.now >= endState.endsAt ? "clock" : "height",
				errors,
			}),
			contentType: "application/json",
		});
		expect(errors).toEqual([]);
	} finally {
		await Promise.all(
			[host, ...phones]
				.filter((p) => !p.isClosed())
				.map((p) => p.context().close()),
		);
	}
});

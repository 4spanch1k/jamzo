// Real rendered game; the controlled clock is for repeatability, not performance.
import { chromium } from "@playwright/test";
import fs from "node:fs/promises";
import { dirname } from "node:path";
(async () => {
	const target = new URL(process.env.HOST_URL || "http://127.0.0.1:3001");
	if (!["127.0.0.1", "localhost", "[::1]"].includes(target.hostname))
		throw Error("Local game QA only");
	const output = process.env.OUT || "test-results/almaty-opponents/four-boosts";
	await fs.mkdir(dirname(output), { recursive: true });
	const br = await chromium.launch({
		headless: true,
		executablePath: process.env.CHROMIUM || undefined,
		args:
			process.env.SOFTWARE === "1"
				? [
						"--use-gl=angle",
						"--use-angle=swiftshader",
						"--enable-unsafe-swiftshader",
					]
				: [],
	});
	try {
		const p = await br.newPage({
			viewport: { width: 960, height: 640 },
			deviceScaleFactor: 1,
		});
		const errs = [];
		p.on("pageerror", (e) => errs.push(String(e)));
		await p.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
		await p.goto(new URL("/rush?lang=en", target).href, {
			waitUntil: "networkidle",
		});
		await p.clock.pauseAt(new Date("2026-01-01T00:05:00Z"));
		await p.getByRole("button", { name: "Start race" }).dispatchEvent("click");
		await p.clock.fastForward(3010);
		const samples = [];
		for (const ms of [
			200, 1000, 1000, 1000, 1000, 140, 140, 140, 140, 140, 140, 140, 140, 140,
			140,
		]) {
			await p.clock.fastForward(ms);
			const rows = () =>
				p
					.locator("ol.rush-leaderboard li")
					.evaluateAll((list) =>
						list.map((n) => ({
							id: Number(n.dataset.driver),
							d: Number(n.dataset.distance),
							active: !!n.querySelector(".rush-nitro-stamp"),
						})),
					);
			const b = await rows();
			samples.push(b);
			if (
				b.filter((c) => c.active && c.id !== 0).length === 3 &&
				!b.find((c) => c.id === 0).active
			) {
				await p
					.getByRole("button", { name: "Boost", exact: true })
					.dispatchEvent("click");
				await p.clock.fastForward(125);
				const now = await rows();
				if (now.length === 4 && now.every((c) => c.active)) {
					await p.screenshot({
						path: output + ".jpg",
						type: "jpeg",
						quality: 85,
					});
					await fs.writeFile(
						output + ".json",
						JSON.stringify(
							{
								url: "/rush?lang=en",
								viewport: [960, 640],
								description:
									"Production solo, simulated browser clock for a repeatable snapshot; native rendered frame, not FPS. Three AI cars chose their boosts/rewards; fourth boost pressed through normal player control. Four HUD stamps read from actual state.",
								rows: now,
								prior: b,
								errors: errs,
							},
							null,
							2,
						),
					);
					console.log(JSON.stringify(now));
					return;
				}
			}
		}
		throw Error(
			"Missing four active solo boost stamps with real AI choices: " +
				JSON.stringify(samples),
		);
	} finally {
		await br.close();
	}
})().catch((e) => {
	console.error(e);
	process.exitCode = 1;
});

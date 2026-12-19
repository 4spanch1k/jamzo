import { chromium } from "@playwright/test";
import { io } from "socket.io-client";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { installProbe, summarize, profileSummary } from "./frame-probe.mjs";

const env = process.env;
const games = [
	"almaty-rush",
	"rocket-rush",
	"bomb-party",
	"tower-rush",
	"color-war",
];
const selected = env.GAMES ? env.GAMES.split(",") : games;
const base = new URL(env.HOST_URL || "http://127.0.0.1:3001");
if (!["localhost", "127.0.0.1", "[::1]"].includes(base.hostname))
	throw Error("Use a dedicated local host, not a live room.");
if (selected.some((id) => !games.includes(id))) throw Error("Unknown game");
function int(name, def, min) {
	const n = Number(env[name] ?? def);
	if (!Number.isInteger(n) || n < min) throw Error(name);
	return n;
}
const width = int("WIDTH", 1920, 320),
	height = int("HEIGHT", 1080, 180);
const almatyProfile = env.ALMATY_PROFILE === "1";
const fullscreen = env.ALMATY_FULLSCREEN === "1";
if (fullscreen && !almatyProfile)
	throw Error("ALMATY_FULLSCREEN requires ALMATY_PROFILE");
if (almatyProfile && (selected.length !== 1 || selected[0] !== "almaty-rush"))
	throw Error("Set GAMES=almaty-rush for ALMATY_PROFILE");
const warmupMs = int("WARMUP_MS", 3000, 0),
	windowMs = int("SAMPLE_MS", 0, 0),
	repeats = int("REPEATS", 3, 1);
const headless = env.HEADLESS === "1",
	software = env.SOFTWARE === "1";
const out = path.resolve(env.OUT || "artifacts/host-fps");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
	headless,
	executablePath: env.CHROMIUM || undefined,
	args: software
		? [
				"--use-gl=angle",
				"--use-angle=swiftshader",
				"--enable-unsafe-swiftshader",
			]
		: [],
});
const report = {
	revision: env.BUILD_REV || "unverified",
	harnessRevision: execFileSync("git", ["rev-parse", "--short", "HEAD"], {
		encoding: "utf8",
	}).trim(),
	browser: browser.version(),
	almatyProfile,
	fullscreen,
	width,
	height,
	warmupMs,
	windowMs,
	repeats,
	headless,
	software,
	started: new Date().toISOString(),
	inputs: "4 Socket.IO test controllers; one input cadence per 400ms",
	trials: [],
};
const command = (socket, cmd) =>
	socket.timeout(5000).emitWithAck("command", cmd);
async function run(id, trial) {
	const page = await browser.newPage({
		viewport: { width, height },
		deviceScaleFactor: 1,
	});
	const errors = [],
		players = [];
	let timer,
		phase = "lobby",
		state,
		accepted = 0,
		updates = 0,
		n = 0;
	page.on("pageerror", (e) => errors.push(e.message));
	try {
		await page.addInitScript(installProbe);
		await page.goto(base.origin);
		await page.getByLabel("Language").selectOption("en");
		await page.getByRole("button", { name: "Create room" }).click();
		await page.waitForURL(/\/host\/[A-Z2-9]{6}$/);
		const code = page.url().split("/").at(-1);
		await page.getByLabel("Room game").selectOption(id);
		for (let i = 0; i < 4; i++) {
			const s = io(base.origin, {
				transports: ["websocket"],
				forceNew: true,
				reconnection: false,
			});
			const player = { s, id: null };
			players.push(player);
			if (!i) {
				s.on("room", (r) => {
					phase = r.phase;
					state = r.game?.state;
				});
				s.on("game", (g) => {
					state = g.state;
					updates++;
				});
			}
			const reply = await command(s, {
				type: "join",
				code,
				name: `Bench ${i + 1}`,
			});
			if (!reply.ok) throw Error(`Join: ${reply.error}`);
			player.id = reply.playerId;
		}
		await page.getByRole("heading", { name: "Players · 4" }).waitFor();
		await page.getByRole("button", { name: "Start round" }).click();
		await page.getByRole("heading", { name: "Round in progress" }).waitFor();
		timer = setInterval(() => {
			const seq = n++;
			for (const [i, p] of players.entries()) {
				let input;
				if (id === "almaty-rush")
					input =
						seq % 5
							? { type: "steer", direction: (seq + i) % 2 ? 1 : -1 }
							: { type: "boost" };
				if (id === "rocket-rush") input = { type: "thrust" };
				if (id === "tower-rush" && seq % 3 === 0) input = { type: "drop" };
				if (id === "color-war")
					input = {
						type: "move",
						x: Math.cos(seq / 6 + i),
						y: Math.sin(seq / 6 + i),
					};
				if (id === "bomb-party" && state?.holderId === p.id) {
					const target = state.players.find(
						(other) => other.alive && other.id !== p.id,
					);
					if (target) input = { type: "pass", targetId: target.id };
				}
				if (input)
					void command(p.s, { type: "input", input }).then(
						(r) => {
							if (r.ok) accepted++;
						},
						(e) => errors.push(e.message),
					);
			}
		}, 400);
		const canvas = page.locator(".stage canvas").first();
		await canvas.waitFor({ state: "visible" });
		await canvas.scrollIntoViewIfNeeded();
		if (fullscreen) {
			// Project only the original game surface + HUD. No CSS, DPR or scene override.
			await page.evaluate(() => {
				const surface = document.querySelector(".stage .rush-room > div");
				if (!surface) throw Error("Race surface not found");
				window.addEventListener(
					"keydown",
					() => {
						window.raceFullscreenRequest = surface.requestFullscreen();
					},
					{ once: true },
				);
			});
			await page.keyboard.press("F8");
			await page.evaluate(() => window.raceFullscreenRequest);
			await page.waitForFunction(() => document.fullscreenElement !== null);
		}
		if (almatyProfile)
			await page.evaluate(() => window.jamzoPerf.prepareProfile());
		await delay(warmupMs);
		if (phase !== "playing") throw Error("Round ended before measurement");
		await page.evaluate(
			(profile) => window.jamzoPerf.start(profile),
			almatyProfile,
		);
		const start = performance.now(),
			priorAccepted = accepted,
			priorUpdates = updates;
		while (
			phase === "playing" &&
			performance.now() - start < (windowMs || 100_000)
		)
			await delay(30);
		const raw = await page.evaluate(() => window.jamzoPerf.stop());
		const inputs = accepted - priorAccepted,
			gameUpdates = updates - priorUpdates,
			endPhase = phase;
		// Screenshot after the timing window; readback would distort the measured intervals.
		const shot = `${id}-${trial}.jpg`;
		await canvas.screenshot({
			path: path.join(out, shot),
			type: "jpeg",
			quality: 84,
			timeout: 15_000,
		});
		const metrics = summarize(raw);
		const gpu = !raw.renderer
			? "unknown"
			: /swiftshader|llvmpipe|lavapipe|softpipe|software|warp|basic render/i.test(
						raw.renderer,
					)
				? "software"
				: "unverified-gpu";
		const valid =
			(!fullscreen ||
				(Math.abs(raw.rect[0] - width) <= 1 &&
					Math.abs(raw.rect[1] - height) <= 1)) &&
			!raw.hidden &&
			!raw.contextLost &&
			!errors.length &&
			inputs > 0 &&
			gameUpdates > 0 &&
			metrics.frames > 1 &&
			(windowMs ? raw.durationMs >= windowMs - 100 : endPhase === "finished");
		const minScale = raw.buffers.length
			? Math.min(
					...raw.buffers.map((b) =>
						Math.min(b.w / raw.rect[0], b.h / raw.rect[1]),
					),
				)
			: 0;
		return {
			id,
			trial,
			gpu,
			valid,
			minScale,
			inputs,
			gameUpdates,
			errors,
			metrics,
			...(raw.detail && { profile: profileSummary(raw.detail) }),
			shot,
			raw,
		};
	} finally {
		clearInterval(timer);
		for (const p of players) p.s.disconnect();
		await page.close();
	}
}
try {
	for (let trial = 1; trial <= repeats; trial++)
		for (const id of selected) {
			let result;
			try {
				result = await run(id, trial);
			} catch (e) {
				result = { id, trial, valid: false, error: String(e) };
			}
			report.trials.push(result);
			console.log(id, trial, result.metrics || result.error);
			await writeFile(
				path.join(out, "results.json"),
				JSON.stringify(report, null, 2),
			);
		}
	// This is a candidate gate, not a measurement of physical screen scan-out.
	const eligible =
		!headless &&
		!software &&
		!windowMs &&
		repeats >= 3 &&
		warmupMs >= 1500 &&
		warmupMs <= 4000 &&
		selected.length === 5 &&
		new Set(selected).size === 5 &&
		report.revision !== "unverified";
	report.hardwareCandidate =
		eligible &&
		report.trials.every(
			(r) =>
				r.valid &&
				r.gpu === "unverified-gpu" &&
				!/headless/i.test(r.raw.ua) &&
				r.minScale >= 0.7 &&
				r.metrics.pacePass,
		);
	await writeFile(
		path.join(out, "results.json"),
		JSON.stringify(report, null, 2),
	);
	console.log("Hardware candidate:", report.hardwareCandidate);
	if (
		report.trials.some((t) => !t.valid) ||
		(env.REQUIRE_60 === "1" && !report.hardwareCandidate)
	)
		process.exitCode = 1;
} finally {
	await browser.close();
}

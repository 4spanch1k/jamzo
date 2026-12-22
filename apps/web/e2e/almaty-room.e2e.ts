import { execFileSync } from "node:child_process";
import path from "node:path";
import type { RoomView } from "@partyverse/protocol";
import { expect, test } from "@playwright/test";
import type { AlmatyRoomState } from "../../../games/almaty-rush/src/room-game";

test("four touch crews race, rejoin with the same identity and receive the server scores", async ({
	browser,
	baseURL,
}, info) => {
	test.setTimeout(210_000);
	const capture = process.env.JAMZO_HERO_CAPTURE === "1";
	const host = await browser.newPage({
		viewport: capture
			? { width: 2146, height: 1640 }
			: { width: 960, height: 600 },
		deviceScaleFactor: 1,
	});
	const phoneContexts = await Promise.all(
		Array.from({ length: 4 }, () =>
			browser.newContext({
				baseURL,
				viewport: { width: 390, height: 844 },
				isMobile: true,
				hasTouch: true,
			}),
		),
	);
	const phones = await Promise.all(phoneContexts.map((c) => c.newPage()));
	// Observe (never replace or manufacture) this controller's authoritative packets.
	// The projector renderer can deliver DevTools events many seconds behind a phone.
	for (const phone of phones) await phone.addInitScript(() => {
		const states: AlmatyRoomState[] = [];
		const disconnected: string[] = [];
		Object.defineProperty(window, "__qaDisconnected", {value:disconnected});
		Object.defineProperty(window, "__qaPhoneStates", {value:states});
		const NativeSocket = window.WebSocket;
		window.WebSocket = class extends NativeSocket {
			constructor(...args:ConstructorParameters<typeof WebSocket>) {
				super(...args);
				this.addEventListener("message", e => {
					if(typeof e.data!=="string" || !e.data.startsWith("42[")) return;
					const [type,data]=JSON.parse(e.data.slice(2));
					if(type==="room" && Array.isArray(data.players)) for(const p of data.players) { if(!p.connected && !disconnected.includes(p.id)) disconnected.push(p.id); }
					const snap=type==="room"?data.game?.state:type==="game"?data.state:null;
					if(snap?.kind==="almaty-rush") { states.push(snap); if(states.length>32) states.shift(); }
				});
			}
		};
	});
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
		let joinPath = host.url().replace("/host/", "/join/");
		const code = joinPath.slice(-6);
		await expect(host.locator(".qr svg")).toBeVisible();
		const decodeQR = process.env.JAMZO_QR_PROOF === "1";
		if (capture || decodeQR) {
			const qr = info.outputPath("projector-qr.png");
			await host.locator(".qr svg").screenshot({ path: qr });
			await info.attach("projector-qr", { path: qr, contentType: "image/png" });
			if (decodeQR) {
				const decoded = execFileSync(
					"python3",
					[path.resolve("apps/web/evidence/decode-projector-qr.py"), qr],
					{ encoding: "utf8" },
				).trim();
				expect(decoded).toBe(joinPath);
				joinPath = decoded; // Use the decoded projector pixels for all four joins and the reconnect.
			}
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
		await host.bringToFront();
		// A slow software projector may deliver DevTools observations in one late
		// batch. Record the real DOM moment all four projected markers exist,
		// even if the cars later diverge. No game state or visibility is changed.
		await host.evaluate(() => {
			const began=performance.now();
			const observer=new MutationObserver(() => {
				const marks=Array.from(document.querySelectorAll<HTMLElement>(".rush-room .rush-world-markers i:not([hidden])"));
				if(marks.length===4 && marks.every(m=>m.style.transform.includes("translate("))) {
					document.documentElement.dataset.qaFourProjectedMs=String(performance.now()-began);
					observer.disconnect();
				}
			});
			observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["style","hidden"]});
		});
		await host.getByRole("button", { name: "Start round" }).click();
		await Promise.all([
			(async () => {
				await Promise.all(phones.map(phone=>phone.waitForFunction(()=>{
					const states=(window as Window & {__qaPhoneStates?:AlmatyRoomState[]}).__qaPhoneStates;
					return (states?.at(-1)?.elapsedMs??0)>0;
				},null,{timeout:20000})));
				await blue.bringToFront();
				await blue.getByRole("button", { name: "Right", exact: true }).tap();
				for (const phone of phones) {
					await phone.bringToFront();
					await phone.getByRole("button", { name: "Nitro", exact: true }).tap();
				}
				await host.bringToFront();
			})(),
			(async () => {
				const stage = host.locator(".rush-room > div").first();
				await host.waitForFunction(()=>document.documentElement.dataset.qaFourProjectedMs!==undefined,null,{timeout:45000});
				if (!capture) return;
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
				const mobile = info.outputPath("live-controller.png");
				const drawingBuffer = await stage.locator("canvas").evaluate((canvas) => {
					const gl = (canvas as HTMLCanvasElement).getContext("webgl2");
					return gl ? [gl.drawingBufferWidth, gl.drawingBufferHeight] : null;
				});
				expect(drawingBuffer?.every((v) => v > 0)).toBe(true);
				await Promise.all([
					host.screenshot({ path: shot, clip: bounds }),
					blue.screenshot({ path: mobile }),
				]);
				await info.attach("live-controller", { path: mobile, contentType: "image/png" });
				const atEnd = snapshots.at(-1)?.elapsedMs;
				await info.attach("live-host", {
					path: shot,
					contentType: "image/png",
				});
				await info.attach("live-host-window", {
					body: JSON.stringify({
						atStart,
						atEnd,
						drawingBuffer,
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
				roster.every((player) =>
					snapshots.some((s) =>
						s.cars.some((c) => c.team === player?.team && c.turbo > 0),
					),
				),
			)
			.toBe(true);
		const venueMap = host.locator('.rush-minimap[data-layout="venue"]');
		await expect(venueMap.locator('g[data-team]')).toHaveCount(4);
		await expect(venueMap.locator('[data-own="true"]')).toHaveCount(0);
		await expect(venueMap.locator('[data-start-finish]')).toBeVisible();
		for (const [i, phone] of phones.entries()) {
			const map = phone.locator('.rush-minimap[data-layout="controller"]');
			await expect(map.locator('g[data-team]')).toHaveCount(4);
			await expect(map.locator('[data-own="true"]')).toHaveAttribute('data-team', roster[i]?.team ?? 'missing');
		}
		// Independent oracle: walk the displayed SVG centreline by authoritative lap
		// fraction. True cartographic anchors (not separated arrow glyphs) additionally
		// include a lane offset. Compare time-coherent snapshots, not four best-ofs.
		const observed = await blue.locator('.rush-minimap svg').evaluate(svg => {
			const road = svg.querySelector('path')!, len = road.getTotalLength();
			const n = 512;
			return {
				states:(window as Window & {__qaPhoneStates?:AlmatyRoomState[]}).__qaPhoneStates ?? [],
				road: Array.from({length:n},(_,i)=>{
					const p=road.getPointAtLength(i*len/n); return [p.x,p.y];
				}),
				teams:Array.from(svg.querySelectorAll('g[data-team]'),g=>{
					const point=g.querySelector('circle')!;
					return {team:g.getAttribute('data-team'),x:Number(point.getAttribute('cx')),y:Number(point.getAttribute('cy'))};
				})
			};
		});
		const mapError = (s: AlmatyRoomState) => Math.max(...observed.teams.map(p => {
			const c=s.cars.find(c=>c.team===p.team)!;
			const fraction=((c.distance%s.lapLength)+s.lapLength)%s.lapLength/s.lapLength;
			const q=observed.road[Math.round(fraction*observed.road.length)%observed.road.length];
			return Math.hypot(p.x-q[0],p.y-q[1]);
		}));
		expect(observed.states.length).toBeGreaterThan(0);
		const best = observed.states.map(s=>({at:s.elapsedMs, error:mapError(s)})).sort((a,b)=>a.error-b.error)[0];
		const mapWorstError = best.error;
		expect(mapWorstError, JSON.stringify({best,poses:observed.teams, last:observed.states.at(-1)?.cars.map(c=>c.distance)})).toBeLessThan(5);
		// Navigating to a blank page can preserve a live socket in a retained
		// document. Closing the actual controller tab simulates a real transport
		// loss; reopening the same browser context keeps the phone identity.
		await phones[returnIndex].close();
		await expect
			.poll(async () => disconnected.has(returnId) || await blue.evaluate(id => ((window as Window & { __qaDisconnected?: string[] }).__qaDisconnected ?? []).includes(id), returnId), { timeout: 35000 })
			.toBe(true);
		const green = await phoneContexts[returnIndex].newPage();
		// Verify the authority's room snapshot on the returning controller as
		// well as the projector. On software WebGL its DevTools event delivery
		// can lag a successful resume (the green phone already has controls).
		let mobileRoom: RoomView | undefined;
		function readRoomPacket(frame: string) {
			for (const piece of frame.split("\x1e")) {
				if (!piece.startsWith("42[")) continue;
				const [type, payload] = JSON.parse(piece.slice(2));
				if (type === "room") mobileRoom = payload as RoomView;
			}
		}
		green.on("websocket", (ws) =>
			ws.on("framereceived", ({ payload }) => {
				if (typeof payload === "string") readRoomPacket(payload);
			}),
		);
		green.on("response", async (res) => {
			if (
				res.url().includes("transport=polling") &&
				res.request().method() === "GET"
			) {
				try {
					readRoomPacket(await res.text());
				} catch {
					/* Poll may upgrade to WebSocket or close. */
				}
			}
		});

		phones[returnIndex] = green;
		green.on("pageerror", (err) => errors.push(err.message));
		await green.goto(joinPath);
		await green.getByLabel("Language").selectOption("en");
		await expect(green.getByRole("button", { name: "Right" })).toBeEnabled();
		await expect
			.poll(
				() =>
					[room, mobileRoom].some(
						(v) => v?.players.find((p) => p.id === returnId)?.connected,
					),
				{ timeout: 15000 },
			)
			.toBe(true);
		await expect(
			green.locator(".catalog-controller > p").first(),
		).toContainText("Green · ");
		await host.bringToFront();
		await expect(
			host.getByRole("heading", { name: "Round finished", exact: true }),
		).toBeVisible({ timeout: 145_000 });
		await expect.poll(() => room?.phase).toBe("finished");
		expect(room?.players).toHaveLength(4);
		const final = snapshots.at(-1);
		if (!final?.complete || !room?.game)
			throw Error("Server did not broadcast a finished race");
		expect(final.cars.filter(c=>c.crew>0).every(c=>c.lapTimes.length===3 && c.status==="finished")).toBe(true);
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
					decodedProjectorQR: decodeQR,
					mapVenueMarkers:4, mapOwnMarkerVerifiedOnAllPhones:true, mapWorstAnchorErrorSvgPx:mapWorstError, mapMatchingAuthoritativeMs:best.at,
					reconnectVerifiedOn: mobileRoom?.players.some(
						(p) => p.id === returnId && p.connected,
					)
						? "returned-controller"
						: "projector",
					touchSteeringAndNitro: true,
					boostObservedFromAllFourPhones: true,
					fourProjectedTeamMarkers: true,
					fourProjectedAfterStartMs: await host.evaluate(()=>Number(document.documentElement.dataset.qaFourProjectedMs)),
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
	} catch (err) {
		console.error("Host render check",await host.evaluate(()=>({
			status:document.readyState, hidden:document.hidden, stage:!!document.querySelector(".rush-room"),
			noGl:document.querySelector(".rush-no-gl")?.textContent,
			canvas:Array.from(document.querySelectorAll(".rush-room canvas"),e=>[(e as HTMLCanvasElement).width,(e as HTMLCanvasElement).height]),
			markers:Array.from(document.querySelectorAll(".rush-world-markers i"),e=>({hidden:(e as HTMLElement).hidden, transform:(e as HTMLElement).style.transform})),
			headings:Array.from(document.querySelectorAll("h1,h2"),e=>e.textContent)
		})), "pageerrors",errors, "lastRace", snapshots.at(-1)?.elapsedMs);
		throw err;
	} finally {
		await Promise.all([host.close(), ...phoneContexts.map((c) => c.close())]);
	}
});

// Run from a repo with V6 contact + control integrated:
// node --import tsx art/reports/almaty-v6/control/recovery-sweep.mjs
import * as api from "../../../../games/almaty-rush/src/race.ts";
import * as roomApi from "../../../../games/almaty-rush/src/room-game.ts";
const { almatyRush } = roomApi.default ?? roomApi;
const { startRace, steer, tickFleet } = api.default ?? api;
const stations = [0, 60, 130, 190, 205, 260, 440, 580, 660, 730, 880];
const car = (d, x, v) =>
	Object.assign(startRace(false), {
		distance: d,
		velocity: v,
		x,
		lane: Math.round(x),
	});
function run({
	station,
	longitudinal,
	lane,
	offset = -1,
	sideSpeed = 0,
	dv = 1,
	release = true,
	gentle = false,
}) {
	const p = car(station + longitudinal, lane + offset, 30 + (gentle ? dv : 0));
	const q = car(station, lane, gentle ? 30 : 29);
	p.sideSpeed = sideSpeed;
	steer(p, 1);
	let contact = false,
		rail = false,
		metres = 0,
		yaw = 0;
	for (let i = 0; i < (gentle ? 100 : 130); i++) {
		tickFleet([p, q]);
		if (!contact && q.lastContact?.kind === "side") {
			if (gentle && q.lastContact.strength > 0.15) return null;
			contact = true;
			if (release) steer(p, -1);
		}
		if (contact) {
			metres = Math.max(metres, Math.abs(q.x - lane) * 4.3);
			yaw = Math.max(yaw, (Math.abs(q.bodyYaw) * 180) / Math.PI);
			rail ||= q.lastContact?.kind === "rail";
		}
	}
	return contact ? { rail, metres, yaw } : null;
}
function summarize(results) {
	const contacts = results.filter(Boolean);
	const sorted = contacts.map((row) => row.metres).sort((a, b) => a - b);
	const quantile = (q) =>
		sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? null;
	return {
		trials: results.length,
		contacts: contacts.length,
		rail: contacts.filter((r) => r.rail).length,
		p50m: quantile(0.5),
		p95m: quantile(0.95),
		maxm: quantile(1),
		maxDegrees: Math.max(0, ...contacts.map((r) => r.yaw)),
	};
}
const report = {};
for (const release of [true, false])
	for (const lane of [0, 1]) {
		const results = [];
		for (const station of stations)
			for (const longitudinal of [-6, -4, -3.5, -2, 0, 1, 2, 3, 4])
				results.push(run({ station, longitudinal, lane, release }));
		report[`${release ? "release" : "hold"}-target-lane-${lane}`] =
			summarize(results);
	}
const gentle = [];
for (const station of [60, 130, 205, 440, 680, 880])
	for (const longitudinal of [-1.5, -0.5, 0, 0.5, 1.5])
		for (const sideSpeed of [0.05, 0.2, 0.4])
			for (const dv of [-1, 0, 1])
				gentle.push(
					run({
						station,
						longitudinal,
						lane: 0,
						offset: -0.51,
						sideSpeed,
						dv,
						gentle: true,
					}),
				);
report.gentle = summarize(gentle);
// No private room-state mutations: both players start on the production grid.
const room = almatyRush.create(
	[
		{ id: "a", team: "blue" },
		{ id: "b", team: "red" },
	],
	-3000,
);
let runLength = 0;
let longest = { ticks: 0, firstTick: 0, lastTick: 0, id: null };
let previousId = null;
for (let frame = 0; frame < 860; frame++) {
	const ms = frame * (1000 / 60);
	if (frame === 480) {
		room.input("a", { type: "steer", direction: 1 }, ms);
		room.input("b", { type: "steer", direction: -1 }, ms);
	}
	room.tick(ms);
	const c = room.view().state.cars[0].lastContact;
	const rubbing =
		c?.kind === "side" &&
		c.otherSlot === 1 &&
		Math.abs(c.touchSeconds - frame / 60) < 0.00005 &&
		c.tangentSpeed > 0.42;
	runLength = rubbing ? (c.id === previousId ? runLength + 1 : 1) : 0;
	previousId = c?.id;
	if (runLength > longest.ticks)
		longest = {
			ticks: runLength,
			firstTick: frame - runLength + 1,
			lastTick: frame,
			id: c.id,
		};
}
report.roomSustainedRub = longest;
console.log(JSON.stringify(report, null, 2));

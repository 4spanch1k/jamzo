import { describe, expect, it } from "vitest";
import { barrierSweep } from "./barrier";
import { interpolateRace } from "./presentation";
import {
	boost,
	gates,
	impactSeconds,
	newRacer,
	startRace,
	tickFleet,
} from "./race";
import { almatyRush, almatyTeams } from "./room-game";

describe("the same physical gate for every Almaty crew", () => {
	it("charges all four slots the same once across 1,152 ordinary/nitro entries", () => {
		let cases = 0;
		for (let g = 0; g < gates.length; g++) {
			const gate = gates[g];
			for (const initial of [12, 21, 30, 43])
				for (const offset of [-0.16, 0.16]) {
					const applied = [];
					for (let slot = 0; slot < 4; slot++) {
						const cars = Array.from({ length: 4 }, (_, i) =>
							Object.assign(newRacer(), {
								distance: gate.distance + (i + 1) * 10,
								contactSlot: i,
							}),
						);
						const d = cars[slot];
						Object.assign(d, {
							distance: gate.distance - 2.55,
							x: gate.lane + offset,
							lane: gate.lane,
							velocity: initial,
						});
						if (initial === 43) boost(d);
						tickFleet(cars);
						expect(d.hits).toBe(1);
						expect(d.lastBarrier).toBe(g);
						expect(d.barrierEntrySpeed).toBeGreaterThan(0);
						expect(d.velocity).toBeCloseTo(d.barrierEntrySpeed * 0.65, 10);
						expect(d.turbo).toBe(0);
						const result = [
							d.velocity,
							d.impactSide,
							d.sideSpeed,
							d.recovery,
							d.impact,
						];
						applied.push(result);
						for (let t = 0; t < 16; t++) tickFleet(cars);
						expect(d.hits).toBe(1);
						cases++;
					}
					expect(applied.slice(1)).toEqual([
						applied[0],
						applied[0],
						applied[0],
					]);
				}
		}
		expect(cases).toBe(1152);
	});
	it("sweeps intersections inside one tick, but not an early lane escape or a corner near-miss", () => {
		const gate = { lane: 0, distance: 0 };
		// Both endpoints clear. Moving transversely and longitudinally through the board.
		expect(barrierSweep(gate, -12, 12, -1, 1, 0, 0)).not.toBeNull();
		expect(barrierSweep(gate, -12, 12, -1, 1, 0.4, 0.42)).not.toBeNull();
		expect(barrierSweep(gate, -12, 12, 1, 1, 0, 0)).toBeNull();
		expect(barrierSweep(gate, -12, 12, 0, 1.8, 0, 0)).toBeNull();
		expect(barrierSweep(gate, -2.6, -2.59, 0, 0, 0, 0)).toBeNull();
		expect(barrierSweep(gate, -2.6, -2.49, 0, 0, 0, 0)).toBeCloseTo(
			(2.6 - 2.261 - 0.26) / 0.11,
			6,
		);
		// At this z only the nose (narrower than the shoulders) could hit.
		expect(barrierSweep(gate, -2.5, -2.49, 0.52, 0.52, 0, 0)).toBeNull();
	});
	it("handles two cars clipping opposite ends simultaneously without ordering privileges", () => {
		for (const reverse of [false, true]) {
			const fleet = [-0.34, 0.34].map((x, i) =>
				Object.assign(newRacer(), {
					x,
					lane: x,
					velocity: 30,
					distance: gates[0].distance - 2.55,
					contactSlot: i,
				}),
			);
			if (reverse) fleet.reverse();
			tickFleet(fleet);
			for (const car of fleet) {
				expect(car.lastBarrier).toBe(0);
				expect(car.hits).toBe(1);
				expect(car.velocity).toBeCloseTo(19.5, 8);
			}
		}
	});
	it("an unhit overtaking car gets no phantom hit; the same barrier still works for a later follower", () => {
		const lead = Object.assign(newRacer(), { distance: 49.4, velocity: 30 });
		const pass = Object.assign(newRacer(), {
			distance: 46,
			velocity: 43,
			x: 1,
			lane: 1,
		});
		const tail = Object.assign(newRacer(), { distance: 40, velocity: 30 });
		boost(pass);
		for (let t = 0; t < 52; t++) tickFleet([lead, pass, tail]);
		expect([lead.hits, pass.hits, tail.hits]).toEqual([1, 0, 1]);
		expect(pass.distance).toBeGreaterThan(lead.distance);
	});
	it("sparse snapshots on any colour don't play early effects or an early 35% speed loss", () => {
		const a = startRace(),
			b = structuredClone(a);
		a.seconds = 8;
		b.seconds = 8.2;
		for (const d of [a, ...a.rivals]) d.velocity = 30;
		for (const d of [b, ...b.rivals])
			Object.assign(d, {
				hits: 1,
				lastBarrier: 0,
				barrierHitAt: 8.1,
				barrierEntrySpeed: 30,
				impact: impactSeconds - 0.1,
				velocity: 20.1,
			});
		const early = interpolateRace(a, b, 0.25),
			late = interpolateRace(a, b, 0.75);
		for (const d of [early, ...early.rivals]) {
			expect(d.impact).toBe(0);
			expect(d.hits).toBe(0);
			expect(d.velocity).toBe(30);
		}
		for (const d of [late, ...late.rivals]) {
			expect(d.hits).toBe(1);
			expect(d.impact).toBeCloseTo(impactSeconds - 0.05);
			expect(d.velocity).toBeCloseTo(19.8);
		}
	});
	it("publishes stable hit IDs and real pre-impact speed for all four room teams", () => {
		const game = almatyRush.create(
			almatyTeams.map((team) => ({ team, id: team })),
			0,
		);
		const events = new Map<string, number>();
		for (let step = 1; step <= 3600; step++) {
			game.tick(3000 + (step * 1000) / 60);
			const snap = game.view().state;
			for (const car of snap.cars) {
				if (car.hits === (events.get(car.team) ?? 0)) continue;
				expect(car.hits).toBe((events.get(car.team) ?? 0) + 1);
				expect(car.speed).toBeCloseTo(car.barrierEntrySpeed * 0.65, 8);
				expect(car.barrierHitAt).toBeCloseTo(step / 60, 5);
				expect(car.lastBarrier).toBeGreaterThanOrEqual(0);
				events.set(car.team, car.hits);
			}
		}
		expect([...events.keys()].sort()).toEqual([...almatyTeams].sort());
		// Reading again (like a new subscriber) does not replay or modify hits.
		expect(game.view()).toEqual(game.view());
	});
});

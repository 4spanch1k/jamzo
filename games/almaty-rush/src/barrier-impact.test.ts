import { chassisPenetration } from "./contact";
import { describe, expect, it } from "vitest";
import {
	boost,
	gates,
	lapLength,
	startRace,
	status,
	tick,
	tickFleet,
} from "./race";

function approach(speed: number, index = 0) {
	const race = startRace();
	race.rivals = [];
	race.x = race.lane = gates[index].lane;
	race.distance = gates[index].distance - 0.01;
	race.velocity = speed;
	if (speed > 30) boost(race);
	return race;
}

describe("authoritative barrier impacts", () => {
	it.each([12, 22, 30, 43])(
		"loses 35%% once at %i m/s, and recovers cruise in 1.8 s",
		(speed) => {
			const r = approach(speed);
			const control = structuredClone(r);
			control.x = control.lane = r.lane === 1 ? -1 : 1;
			tickFleet([control]);
			tickFleet([r]);
			expect(r.velocity / control.velocity).toBeCloseTo(0.65, 8);
			expect(r.hits).toBe(1);
			expect(r.lastBarrier).toBe(0);
			expect(r.turbo).toBe(0); // The spent charge is not refunded.
			const exit = r.velocity;
			let previous = r.distance;
			let peakDeflection = 0;
			for (let frame = 0; frame < 108; frame++) {
				tickFleet([r]);
				expect(r.distance).toBeGreaterThan(previous);
				expect(r.velocity).toBeGreaterThanOrEqual(exit - 1e-8);
				if (frame === 88) expect(r.velocity).toBeLessThan(29.99);
				previous = r.distance;
				peakDeflection = Math.max(peakDeflection, Math.abs(r.x - r.lane));
			}
			expect(peakDeflection).toBeGreaterThan(0.01);
			expect(peakDeflection).toBeLessThan(0.16);
			expect(r.x).toBeCloseTo(r.lane, 6);
			expect(r.sideSpeed).toBeCloseTo(0, 6);
			expect(r.velocity).toBeCloseTo(30, 5);
			expect(r.hits).toBe(1);
		},
	);
	it("doesn't replay the same barrier but allows its next physical lap", () => {
		const r = approach(30);
		tick(r);
		r.distance = gates[0].distance - 0.02;
		tick(r);
		expect(r.hits).toBe(1);
		r.distance = gates[0].distance + lapLength - 0.02;
		tick(r);
		expect(r.hits).toBe(2);
	});
	it("does not delete the shared barrier for the following crew or pin it behind the leader", () => {
		const lead = approach(30),
			tail = approach(30);
		tail.distance -= 8;
		let maxOverlap = 0;
		for (let frame = 0; frame < 100; frame++) {
			const previous = tail.distance;
			tickFleet([lead, tail]);
			expect(tail.distance).toBeGreaterThan(previous);
			maxOverlap = Math.max(maxOverlap, chassisPenetration(lead, tail));
		}
		expect(maxOverlap).toBeLessThan(0.005);
		expect(lead.hits).toBe(1);
		expect(tail.hits).toBe(1);
		expect(tail.lastBarrier).toBe(lead.lastBarrier);
	});
	it("keeps outer-lane contacts inside the roadway and the third contact playable", () => {
		const r = approach(30);
		for (const [index, gate] of gates.slice(0, 4).entries()) {
			r.distance = gate.distance - 0.01;
			r.lane = r.x = gate.lane;
			r.sideSpeed = 0;
			tickFleet([r]);
			expect(r.hits).toBe(index + 1);
			expect(status(r)).toBe("racing");
			const after = r.distance;
			for (let i = 0; i < 16; i++) {
				tickFleet([r]);
				expect(Math.abs(r.x)).toBeLessThanOrEqual(1);
			}
			expect(r.distance).toBeGreaterThan(after);
		}
	});
});

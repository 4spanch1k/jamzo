import { chassisPenetration } from "./contact";
import { describe, expect, it } from "vitest";
import {
	boost,
	finish,
	gates,
	lap,
	lapCount,
	lapLength,
	lapProgress,
	pads,
	pickups,
	rank,
	speed,
	startRace,
	status,
	steer,
	tick,
	trafficGap,
} from "./race";

function steps(race: ReturnType<typeof startRace>, count: number) {
	for (let i = 0; i < count; i++) tick(race);
}

describe("Almaty Rush closed circuit", () => {
	it("launches a compact diamond with room to follow and pass", () => {
		const race = startRace();
		const [red, yellow, green] = race.rivals;
		expect([red.lane, race.lane, yellow.lane, green.lane]).toEqual([
			-1, 0, 1, 0,
		]);
		expect(red.distance).toBe(yellow.distance);
		expect(red.distance - race.distance).toBeGreaterThan(trafficGap);
		expect(green.distance - red.distance).toBeGreaterThan(trafficGap);
		expect(green.distance - race.distance).toBeLessThanOrEqual(16);
	});
	it("clamps steering to the track and moves progressively", () => {
		const r = startRace();
		steer(r, -1);
		steer(r, -1);
		tick(r);
		expect(r.lane).toBe(-1);
		expect(r.x).toBeLessThan(0);
		expect(r.x).toBeGreaterThan(-1);
		steps(r, 45);
		expect(r.x).toBe(-1);
		steer(r, 1);
		steer(r, 1);
		steer(r, 1);
		expect(r.lane).toBe(1);
		const xBefore = r.x;
		tick(r);
		expect(r.x - xBefore).toBeLessThan(0.05);
	});

	it("spends one nitro charge at a time and accelerates and coasts smoothly", () => {
		const boosted = startRace();
		const normal = startRace();
		// Measure unobstructed acceleration; the compact grid otherwise triggers following-distance braking.
		boosted.rivals = [];
		normal.rivals = [];
		boosted.x = boosted.lane = normal.x = normal.lane = 1;
		boost(boosted);
		boost(boosted);
		expect(boosted.charges).toBe(2);
		const initial = speed(boosted);
		tick(boosted);
		expect(speed(boosted)).toBeGreaterThan(initial);
		expect(speed(boosted)).toBeLessThan(initial + 1);
		steps(boosted, 80);
		steps(normal, 81);
		expect(speed(boosted)).toBeGreaterThan(39);
		expect(boosted.distance).toBeGreaterThan(normal.distance);
		steps(boosted, 17);
		expect(boosted.turbo).toBe(0);
		expect(speed(boosted)).toBeGreaterThan(30);
		const fast = speed(boosted);
		tick(boosted);
		expect(speed(boosted)).toBeLessThan(fast);
		expect(speed(boosted)).toBeGreaterThan(fast - 2);
		boosted.charges = 0;
		boost(boosted);
		expect(boosted.turbo).toBe(0);
	});

	it("activates a free track pad only in its lane, including after a lap", () => {
		const hit = startRace();
		const miss = startRace();
		const secondPad = pads.find((pad) => pad.distance > lapLength);
		if (!secondPad) throw new Error("Missing second-lap pad");
		hit.distance = miss.distance = secondPad.distance - 0.08;
		hit.x = hit.lane = secondPad.lane;
		tick(hit);
		tick(miss);
		expect(hit.turbo).toBeGreaterThan(0);
		expect(hit.charges).toBe(3);
		expect(miss.turbo).toBe(0);
	});

	it("collects once per crossing, grants a charge or brief surplus boost, and respawns on the loop", () => {
		const race = startRace();
		race.charges = 1;
		race.distance = pickups[0].distance - 0.08;
		race.x = race.lane = pickups[0].lane;
		tick(race);
		steps(race, 6);
		expect(race.collected).toEqual([0]);
		expect(race.charges).toBe(2);
		expect(race.pickupFlash).toBeGreaterThan(0);
		const nextLapIndex = pickups.findIndex(
			(item) => item.distance === pickups[0].distance + lapLength,
		);
		expect(nextLapIndex).toBeGreaterThan(0);
		race.charges = 3;
		race.distance = pickups[nextLapIndex].distance - 0.08;
		tick(race);
		expect(race.collected).toEqual([0, nextLapIndex]);
		expect(race.charges).toBe(3);
		expect(race.turbo).toBeGreaterThan(0);
	});

	it("brakes after a barrier but no number of hits eliminates a driver", () => {
		const r = startRace();
		steps(r, 140);
		expect(r.hits).toBe(1);
		expect(r.impact).toBeGreaterThan(0);
		expect(speed(r)).toBeLessThan(29);
		const used = r.charges;
		boost(r);
		expect(r.charges).toBe(used);
		steps(r, Math.ceil(finish * 5));
		expect(r.hits).toBeGreaterThanOrEqual(3);
		expect(status(r)).toBe("finished");
		const end = structuredClone(r);
		steer(r, -1);
		boost(r);
		tick(r);
		expect(r).toEqual(end);
	});

	it("keeps a follower behind a rival over the start-line wrap and allows a clean overtake", () => {
		const r = startRace();
		const lead = r.rivals[0];
		r.rivals = [lead];
		r.distance = lapLength - (trafficGap + 0.4);
		r.velocity = 40;
		lead.distance = 0.3;
		lead.lane = lead.x = 0;
		// A human or rival can be slowed by the same post-barrier recovery.
		lead.velocity = lead.exitSpeed = 16;
		lead.recovery = 1.8;
		lead.nextDecision = Infinity;
		let maxOverlap = 0;
		const advance = () => {
			tick(r);
			maxOverlap = Math.max(maxOverlap, chassisPenetration(r, lead));
		};
		for (let n = 0; n < 15; n++) {
			advance();
			expect(r.distance - lapLength).toBeLessThan(lead.distance);
		}
		expect(r.lastContact?.kind).toBe("rear");
		expect(speed(r)).toBeLessThan(32);
		steer(r, 1);
		for (let n = 0; n < 75 && r.x < 0.75; n++) advance();
		expect(r.x).toBeGreaterThanOrEqual(0.75);
		expect(r.distance - lapLength).toBeLessThan(lead.distance);
		// Once the rear impact transfers momentum both have the same cruise target.
		// Give the follower a real, paid speed advantage, not a weaker AI engine
		// or a pass earned by the leader running into the next barrier.
		const before = r.charges;
		boost(r);
		expect(r.charges).toBe(before - 1);
		for (let n = 0; n < 75 && r.distance - lapLength <= lead.distance; n++) advance();
		expect(r.distance - lapLength).toBeGreaterThan(lead.distance);
		expect(r.x - lead.x).toBeGreaterThan(0.75);
		expect([r.hits, lead.hits]).toEqual([0, 0]);
		expect(maxOverlap).toBeLessThan(0.005);
	});

	it("avoids overlapping any of four cars while steering and boosting, and records all three laps", () => {
		const r = startRace();
		let maxPenetration = 0,
			contacts = 0,
			lastId = "";
		// Fork the driver's pre-impact state without opponents and replay the exact
		// same button presses. A blocked merge must not mask an ordinary missed gate.
		let clear: ReturnType<typeof startRace> | undefined;
		for (let i = 0; i < Math.ceil(finish * 3) && status(r) === "racing"; i++) {
			const next = gates.find((g) => g.distance >= r.distance);
			if (next && next.distance - r.distance < 40) {
				const safe = next.lane === -1 ? 0 : -1;
				if (r.lane !== safe) {
					const direction = r.lane < safe ? 1 : -1;
					steer(r, direction);
					if (clear) steer(clear, direction);
				}
			}
			if (i % 112 === 25) {
				boost(r);
				if (clear) boost(clear);
			}
			const before = structuredClone({ ...r, rivals: [] });
			const oldHits = r.hits;
			tick(r);
			if (r.lastContact && r.lastContact.id !== lastId) {
				lastId = r.lastContact.id;
				contacts++;
				if (r.lastContact.kind === "side") clear = before;
			}
			if (clear) tick(clear);
			// A genuine incoming shove may put the driver into a barrier even
			// though its requested lane was clear; ordinary unopposed steering must not.
			if (r.hits !== oldHits) {
				expect(r.lastContact?.kind).toBe("side");
				const gate = gates[r.lastBarrier];
				const towardGate = Math.sign(gate.lane - r.lane);
				expect(towardGate).not.toBe(0);
				// Grip and the decaying external slide are distinct server quantities.
				expect(
					(r.contactGripUntil ?? 0) > r.seconds ||
						(r.contactSlide ?? 0) * towardGate > 0.5,
				).toBe(true);
				if (!clear) throw new Error("Barrier hit without a prior side impact");
				const crossing = structuredClone(clear);
				// Impact changes forward speed too. Compare at the gate, not the same frame.
				for (let j = 0; j < 60 && crossing.distance < gate.distance; j++)
					tick(crossing);
				expect(crossing.distance).toBeGreaterThanOrEqual(gate.distance);
				expect(crossing.lastBarrier).not.toBe(r.lastBarrier);
			}
			const cars = [r, ...r.rivals];
			for (let a = 0; a < cars.length; a++) {
				for (let b = a + 1; b < cars.length; b++) {
					if (cars[a].distance < finish && cars[b].distance < finish)
						maxPenetration = Math.max(
							maxPenetration,
							chassisPenetration(cars[a], cars[b]),
						);
				}
			}
		}
		expect(maxPenetration).toBeLessThan(0.005);
		expect(contacts).toBeGreaterThan(0);
		expect(r.distance).toBe(finish);
		expect(status(r)).toBe("finished");
		expect(lap(r)).toBe(lapCount);
		expect(lapProgress(r)).toBe(1);
		expect(r.lapTimes).toHaveLength(3);
		expect(r.lapTimes.reduce((sum, split) => sum + split, 0)).toBeCloseTo(
			r.seconds,
			8,
		);
		expect(startRace()).toMatchObject({
			distance: 0,
			hits: 0,
			charges: 3,
			lapTimes: [],
			collected: [],
		});
	});

	it("ranks by actual progress and finish timestamps, not by clamped displayed distance", () => {
		const r = startRace();
		expect(rank(r)).toBe(4);
		r.distance = lapLength + 12;
		expect(lap(r)).toBe(2);
		expect(lapProgress(r)).toBeCloseTo(12 / lapLength, 9);
		expect(rank(r)).toBe(1);
		r.distance = finish;
		r.seconds = 25;
		r.rivals[0].distance = finish + 17;
		r.rivals[0].finishTime = 24.5;
		r.rivals[1].finishTime = 25.5;
		expect(rank(r)).toBe(2);
	});
});

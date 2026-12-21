import { expect, it } from "vitest";
import { boost, finish, startRace, steer } from "./race";
import { soloClock } from "./solo-clock";

// Input is timestamped independently of presentation, including between frames.
// Compare every whole second, not just the finish where distance is clamped.
function drive(hz: number) {
	const race = startRace();
	const clock = soloClock(race, 0);
	const inputs: [number, -1 | 0 | 1][] = [
		[512, -1], [555, 1], [612, -1], [830, 1], [1165, 0],
		[12460, 1], [12730, -1], [13180, 0], [16710, 1], [16963, -1],
	];
	const ledger = [];
	let input = 0;
	for (let i = 1; i <= 120 * hz; i++) {
		const now = 1000 * i / hz;
		while (input < inputs.length && inputs[input][0] <= now) {
			const [at, key] = inputs[input++];
			clock.advance(at);
			if (key === 0) boost(race);
			else steer(race, key);
		}
		clock.advance(now);
		if (i % hz === 0) ledger.push(structuredClone(race));
	}
	return ledger;
}

it("the same timestamped inputs produce the same full race at 15, 30, 60 and 120 render Hz", () => {
	const reference = drive(60);
	expect(reference.at(-1)?.distance).toBe(finish);
	expect(reference.at(-1)?.hits).toBeGreaterThan(0);
	expect(reference.some(s => s.turbo > 0)).toBe(true);
	expect(reference.some(s => s.distance > 377 && s.distance < 480)).toBe(true);
	for (const hz of [15, 30, 120]) {
		const sampled = drive(hz);
		for (const [second, expected] of reference.entries()) {
			expect(sampled[second], `state at ${second + 1} s / ${hz} Hz`).toEqual(expected);
		}
	}
});

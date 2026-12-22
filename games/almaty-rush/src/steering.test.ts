import { describe, expect, it } from "vitest";
import { startRace, steer, tickFleet } from "./race";
import { almatyRush } from "./room-game";

describe("Almaty lane commands", () => {
	it.each([-1, 1] as const)("reverses an unfinished move immediately (%i)", (direction) => {
		const race = startRace();
		steer(race, direction);
		for (let i = 0; i < 5; i++) tickFleet([race]);
		const oldX = race.x;
		expect(oldX * direction).toBeGreaterThan(0);
		steer(race, direction === 1 ? -1 : 1);
		tickFleet([race]);
		expect((race.x - oldX) * direction).toBeLessThan(0);
		expect(race.lane).toBe(0);
	});

	it("cancels a queued second lane rather than driving toward it on reversal", () => {
		const race = startRace();
		race.x = race.lane = -1;
		steer(race, 1);
		steer(race, 1);
		for (let i = 0; i < 5; i++) tickFleet([race]);
		expect(race.lane).toBe(1);
		const oldX = race.x;
		steer(race, -1);
		tickFleet([race]);
		expect(race.lane).toBe(-1);
		expect(race.x).toBeLessThan(oldX);
	});

	it.each([50, 100, 200])("applies solo crew taps in order on arrival with %i ms in transit", (delay) => {
		const round = almatyRush.create([{ id: "phone", team: "blue" }], -3000);
		const car = () => round.view().state.cars[0];
		const input = (direction: -1 | 1, when: number) =>
			expect(round.input("phone", { type: "steer", direction }, when)).toBeNull();
		expect(car().lane).toBe(-1);
		input(1, delay);
		expect(car().lane).toBe(0);
		input(1, delay + 18);
		expect(car().lane).toBe(1);
		round.tick(delay + 50);
		const oldX = car().x;
		input(-1, delay + 50);
		round.tick(delay + 68);
		expect(car().x).toBeLessThan(oldX);
	});
});

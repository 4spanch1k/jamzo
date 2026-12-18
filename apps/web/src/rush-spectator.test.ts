import {
	almatyRush,
	almatyTeams,
} from "../../../games/almaty-rush/src/room-game";
import { describe, expect, it } from "vitest";
import { chaseSlot } from "./rush-spectator";

describe("Almaty broadcast camera", () => {
	const live = { crew: 1, status: "racing", place: null } as const;
	const wreck = { ...live, status: "wrecked" } as const;
	it("retains the blue framing while blue can race, regardless of ranking", () => {
		expect(
			chaseSlot(
				[
					{ ...live, place: 3 },
					{ ...live, place: 1 },
				],
				false,
			),
		).toBe(0);
	});
	it("cuts from an invisible or unoccupied car to a live crew, not a phantom car", () => {
		expect(
			chaseSlot([wreck, undefined, { ...live, crew: 0 }, live], false),
		).toBe(3);
	});
	it("frames the authoritative winner after the finish instead of a retired blue team", () => {
		expect(
			chaseSlot(
				[
					{ ...wreck, place: 2 },
					undefined,
					{ ...live, status: "finished", place: 1 },
				],
				true,
			),
		).toBe(2);
	});
});

it("hands off the chase camera as real server crews wreck, then frames the winner", () => {
	const round = almatyRush.create(
		almatyTeams.map((team) => ({ id: team, team })),
		0,
	);
	let observedHandoff = false;
	let observedFinish = false;
	for (let ms = 0; ms <= almatyRush.durationMs; ms += 100) {
		if (ms === 200) {
			round.input("blue", { type: "steer", direction: 1 }, ms);
			round.input("green", { type: "boost" }, ms);
		}
		round.tick(ms);
		const s = round.view().state;
		const car = s.cars[chaseSlot(s.cars, s.complete)];
		if (s.complete) {
			expect(car.place).toBe(1);
			observedFinish = true;
			break;
		}
		if (s.cars[0].status === "wrecked") {
			expect(car.status).toBe("racing");
			expect(car.team).not.toBe("blue");
			observedHandoff = true;
		}
	}
	expect(observedHandoff && observedFinish).toBe(true);
});

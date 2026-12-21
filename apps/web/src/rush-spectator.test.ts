import {
	almatyRush,
	almatyTeams,
} from "../../../games/almaty-rush/src/room-game";
import { describe, expect, it } from "vitest";
import { chaseSlot, finishGrid } from "./rush-spectator";

describe("Almaty broadcast camera", () => {
	const live = { crew: 1, status: "racing", place: null } as const;
	const finished = { ...live, status: "finished" } as const;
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
			chaseSlot([finished, undefined, { ...live, crew: 0 }, live], false),
		).toBe(3);
	});
	it("frames the authoritative winner after the finish instead of a retired blue team", () => {
		expect(
			chaseSlot(
				[
					{ ...finished, place: 2 },
					undefined,
					{ ...live, status: "finished", place: 1 },
				],
				true,
			),
		).toBe(2);
	});
});

it("keeps a racing crew in view after its third hit, then frames the winner", () => {
	const round = almatyRush.create(
		almatyTeams.map((team) => ({ id: team, team })),
		0,
	);
	let observedRecovery = false;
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
		if (s.cars[0].hits >= 3 && s.cars[0].status === "racing") {
			expect(car.status).toBe("racing");
			expect(car.team).toBe("blue");
			observedRecovery = true;
		}
	}
	expect(observedRecovery && observedFinish).toBe(true);
});

it("does not paint two team liveries onto the same stopped car at the finish", () => {
	// Two stopped cars near a lap boundary can occupy the same projected road footprint.
	const blue = { x: -1, distance: 578.27639 },
		yellow = { x: -1, distance: 578.07346 },
		previousLap = { x: -1, distance: 338.5 },
		oppositeLane = { x: 1, distance: 578.1 },
		separateCar = { x: -1, distance: 571 };
	expect(
		finishGrid([blue, yellow, previousLap, oppositeLane, separateCar], 240),
	).toEqual([blue, oppositeLane, separateCar]);
	expect(
		finishGrid(
			[
				{ x: 0, distance: 239 },
				{ x: 0, distance: 1 },
			],
			240,
		),
	).toHaveLength(1);
});

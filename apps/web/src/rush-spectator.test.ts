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

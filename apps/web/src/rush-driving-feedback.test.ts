import { describe, expect, it } from "vitest";
import { gearbox, tunnelMix, tyreScrub } from "./rush-driving-feedback";
import { hapticCue } from "./rush-controller-haptics";

describe("continuous feedback grounded in authoritative motion", () => {
	it("a change of lane at full grip leaves no marks; slip scales with lateral tyre speed", () => {
		expect(tyreScrub({ velocity: 32, sideSpeed: 2.4, slipAngle: 0.01 })).toBe(0);
		expect(tyreScrub({ velocity: 32, sideSpeed: 0.4, slipAngle: 0.1 })).toBeGreaterThan(0.5);
		expect(tyreScrub({ velocity: 32, sideSpeed: 0.4, slipAngle: -0.1 })).toBe(tyreScrub({ velocity: 32, sideSpeed: -0.4, slipAngle: 0.1 }));
		expect(tyreScrub({ velocity: 0, sideSpeed: 0, slipAngle: 0.2 })).toBe(0);
	});
	it("revs drop on the upshift; speed jitter cannot downshift again", () => {
		const before = gearbox(28.9), after = gearbox(29.1, before.gear);
		expect(after.gear).toBe(before.gear + 1);
		expect(after.rpm).toBeLessThan(before.rpm);
		expect(gearbox(28.6, after.gear).gear).toBe(after.gear);
		expect(gearbox(26, after.gear).gear).toBe(before.gear);
		expect(gearbox(0, after.gear)).toEqual({ gear: 0, rpm: 850 });
	});
	it("places early reflections inside surveyed tunnel portals every lap", () => {
		for (const offset of [0, 1054, 2108]) {
			for (const [m, expected] of [[560, 0], [565.5, 0.5], [600, 1], [634.5, 0.5], [640, 0]])
				expect(tunnelMix(m + offset)).toBeCloseTo(expected);
		}
	});
	it("only pulses on a new local team hit or accepted nitro, not reconnect, duplicate or holding turbo", () => {
		const first = { team: "blue" as const, hits: 1, turbo: 0, ms: 100 };
		const boost = { ...first, turbo: 2, ms: 200 };
		expect(hapticCue(null, first)).toBeNull();
		expect(hapticCue(first, { ...boost, team: "red" })).toBeNull();
		expect(hapticCue(first, boost)).toBe(19);
		expect(hapticCue(boost, { ...boost, turbo: 1.9, ms: 300 })).toBeNull();
		expect(hapticCue(first, { ...boost, hits: 2 })).toEqual([30, 18, 20]);
		expect(hapticCue(first, { ...boost, hits: 2, ms: 900 })).toBeNull();
		expect(hapticCue(first, { ...boost, hits: 2, ms: 0 })).toBeNull();
	});
});

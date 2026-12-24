import { describe, expect, it } from "vitest";
import {
	spatialMix,
	vehicleVoicing,
	type AcousticCar,
} from "./rush-spatial-profiles";
import { routeLength } from "../../../games/almaty-rush/src/route";
const car = (
	distance: number,
	x = 0,
	speed = 28,
	team: AcousticCar["team"] = "blue",
): AcousticCar => ({ distance, x, speed, team });
const opp = (m: number, x = 0, speed = 28) => car(m, x, speed, "red");

describe("four recorded cars in track-relative space", () => {
	it("keeps the listener centered, unmodulated and ahead of all three near rivals combined", () => {
		const ear = car(40),
			own = spatialMix(ear, ear);
		expect(own.pan).toBe(0);
		expect(own.doppler).toBe(1);
		expect(own.gain).toBeGreaterThan(3 * spatialMix(ear, opp(40, 0.5)).gain);
		expect(spatialMix(ear, opp(40, 0.5), "event").gain).toBeGreaterThan(
			spatialMix(ear, opp(40, 0.5)).gain,
		);
		expect(new Set(Object.values(vehicleVoicing).map((p) => p.name)).size).toBe(
			4,
		);
	});
	it("places neighbours on the correct side all around the full spline including across the seam", () => {
		for (let d = 0; d <= routeLength; d += 12.3) {
			const ear = car(d);
			const left = spatialMix(ear, opp(d, -1)),
				right = spatialMix(ear, opp(d + routeLength, 1));
			expect(left.pan).toBeLessThan(-0.5);
			expect(right.pan).toBeGreaterThan(0.5);
			expect(-left.pan).toBeCloseTo(right.pan, 7);
			expect(left.distance).toBeCloseTo(4.3, 7);
		}
	});
	it("muffles distance, softens simultaneous portal crossings and removes echoes in the open", () => {
		const ear = car(80),
			near = spatialMix(ear, opp(83, -1)),
			far = spatialMix(ear, opp(125, -1));
		expect(far.gain).toBeLessThan(near.gain);
		expect(far.cutoff).toBeLessThan(near.cutoff);
		expect(far.city).toBeGreaterThan(0);
		expect(spatialMix(car(597), car(597)).tunnel).toBeGreaterThan(0.28);
		expect(spatialMix(car(579), opp(555)).tunnel).toBe(0);
		expect(spatialMix(car(400), car(400)).city).toBe(0);
	});
	it("approaching/receding sources bend gently in opposite directions, without pitch spikes", () => {
		const ear = car(20, -0.5, 27);
		expect(spatialMix(ear, opp(26, 0.5, 12)).doppler).toBeGreaterThan(1);
		expect(spatialMix(ear, opp(26, 0.5, 37)).doppler).toBeLessThan(1);
		for (const speed of [0, 10, 40, 180]) {
			const mix = spatialMix(ear, opp(26, 0.5, speed));
			expect(mix.doppler).toBeGreaterThan(0.93);
			expect(mix.doppler).toBeLessThan(1.08);
		}
	});
});

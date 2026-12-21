import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { circuit, sampleCircuit } from "./rush-circuit";
import {
	lapLength,
	gates,
	pickups,
	pads,
} from "../../../games/almaty-rush/src/race";
import { routeSectors } from "../../../games/almaty-rush/src/route";

describe("expanded Almaty circuit", () => {
	it("uses physical metres, a continuous wrap and eight ordered districts", () => {
		expect(Math.abs(circuit.getLength() - lapLength)).toBeLessThan(0.2);
		expect(routeSectors).toHaveLength(8);
		expect(routeSectors[0].start).toBe(0);
		for (let i = 1; i < routeSectors.length; i++) {
			expect(routeSectors[i].start - routeSectors[i - 1].start).toBeGreaterThan(
				55,
			);
		}
		for (const offset of [-4.3, 0, 4.3]) {
			const end = sampleCircuit(lapLength - 0.01, offset, new Vector3());
			const start = sampleCircuit(0.01, offset, new Vector3());
			expect(end.distanceTo(start)).toBeLessThan(0.04);
		}
	});
	it("keeps the three lanes facing forward, with clearance, including at each hairpin", () => {
		const left = new Vector3(),
			right = new Vector3(),
			t = new Vector3(),
			next = new Vector3();
		for (let m = 0; m < lapLength; m++) {
			sampleCircuit(m, -4.3, left);
			sampleCircuit(m, 4.3, right);
			expect(left.distanceTo(right)).toBeCloseTo(8.6, 5);
			circuit.getTangentAt(m / lapLength, t);
			circuit.getTangentAt((m + 1) / lapLength, next);
			expect(t.angleTo(next)).toBeLessThan(1 / 11);
			expect(Math.abs(t.y)).toBeLessThan(0.15);
			for (const [offset, p] of [
				[-4.3, left],
				[4.3, right],
			] as const) {
				expect(
					sampleCircuit(m + 1, offset, new Vector3())
						.sub(p)
						.dot(t),
				).toBeGreaterThan(0.58);
			}
		}
	});
	it("places real race objects along all eight districts, without stacking hazards", () => {
		const all = [...gates, ...pickups, ...pads]
			.filter((p) => p.distance < lapLength)
			.sort((a, b) => a.distance - b.distance);
		for (let i = 1; i < all.length; i++)
			expect(all[i].distance - all[i - 1].distance).toBeGreaterThan(8);
		for (const [i, s] of routeSectors.entries()) {
			expect(
				all.some(
					(p) =>
						p.distance >= s.start &&
						p.distance < (routeSectors[i + 1]?.start ?? lapLength),
				),
			).toBe(true);
		}
	});
});

import { expect, it } from "vitest";
import { districtLightMix } from "../src/rush-district-light";

it("lights the start and its wrap, fading out without changing the far district", () => {
	for (const m of [-7, 0, 30, 149 - 1, 240, 480]) expect(districtLightMix(m)).toBe(1);
	for (const m of [161, 185, 220, -18, 222, 461]) expect(districtLightMix(m)).toBe(0);
	for (const m of [-14, 155]) {
		expect(districtLightMix(m)).toBeGreaterThan(0);
		expect(districtLightMix(m)).toBeLessThan(1);
		expect(districtLightMix(m + 240)).toBeCloseTo(districtLightMix(m));
	}
});

import { describe, it, expect } from "vitest";
import { renderQuality } from "./rush-render-quality";
describe("Almaty 3D framebuffer quality", () => {
	it("recovers from sustained visible frames above one second", () => {
		const sample = renderQuality(1);
		const scales = Array.from({ length: 18 }, () => sample(1150)).filter(
			(x) => x !== undefined,
		);
		expect(scales).toEqual([0.83, 0.67]);
	});
	it("does not downsample on a single suspended or hidden frame", () => {
		const sample = renderQuality(1.5);
		expect(sample(9400)).toBeUndefined();
		sample(0);
		expect(
			Array.from({ length: 180 }, () => sample(16)).every(
				(x) => x === undefined,
			),
		).toBe(true);
	});
	it("retains the ability to reduce sustained repeated multi-second work", () => {
		const sample = renderQuality(1);
		expect(
			Array.from({ length: 16 }, () => sample(3000)).filter(
				(x) => x !== undefined,
			),
		).toEqual([0.83, 0.67]);
	});
});

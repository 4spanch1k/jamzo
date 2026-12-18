import { describe, expect, it } from "vitest";
import { renderQuality } from "./rush-render-quality";

describe("Almaty 3D framebuffer quality", () => {
	it("uses the existing floor after two severely late visible frames", () => {
		const sample = renderQuality(1);
		expect(sample(3900)).toBeUndefined();
		expect(sample(315)).toBe(0.67);
		expect(sample(3900)).toBeUndefined();
		expect(sample(315)).toBeUndefined();
	});

	it("does not downgrade on a single long suspension or across a hidden frame", () => {
		const sample = renderQuality(1.5);
		for (const ms of [9400, 16, 1200, 0, 1200, 16, 1200, NaN, 1200, 16])
			expect(sample(ms)).toBeUndefined();
	});

	it("leaves a steady 60 Hz host at native quality; regular overload still steps down", () => {
		const sample = renderQuality(1.5);
		for (let frame = 0; frame < 240; frame++)
			expect(sample(16.67)).toBeUndefined();
		const changes = Array.from({ length: 120 }, () => sample(42)).filter(
			(x) => x !== undefined,
		);
		expect(changes).toEqual([1.5 * 0.83, 1.5 * 0.67]);
	});

	it("recovers one tier per four healthy windows, not immediately after the stall", () => {
		const sample = renderQuality(1);
		sample(200);
		expect(sample(250)).toBe(0.67);
		const changes = Array.from({ length: 480 }, () => sample(16)).flatMap(
			(v, i) => (v === undefined ? [] : [[i + 1, v]]),
		);
		expect(changes).toEqual([
			[240, 0.83],
			[480, 1],
		]);
	});
});

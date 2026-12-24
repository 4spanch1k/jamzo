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

	it("recovers one tier per eight healthy windows, not immediately after the stall", () => {
		const sample = renderQuality(1);
		sample(200);
		expect(sample(250)).toBe(0.67);
		const changes = Array.from({ length: 960 }, () => sample(16)).flatMap(
			(v, i) => (v === undefined ? [] : [[i + 1, v]]),
		);
		expect(changes).toEqual([
			[480, 0.83],
			[960, 1],
		]);
	});
	it.each([20, 25])("reacts to sustained %d ms frames without disabling shadows", (ms) => {
		const sample = renderQuality(1.6);
		const outcomes = Array.from({ length: 400 }, (_, i) => [i + 1, sample(ms)])
			.filter(([, ratio]) => ratio !== undefined);
		expect(outcomes).toEqual([[2 * Math.ceil(950 / ms), 1.6 * 0.83]]);
	});

	it("keeps full quality for sporadic hitches and resets unconfirmed pressure when hidden", () => {
		const sample = renderQuality(1);
		for (let i = 0; i < 360; i++) expect(sample(i % 60 === 0 ? 240 : 16.67)).toBeUndefined();
		const fresh = renderQuality(1);
		for (let i = 0; i < 47; i++) expect(fresh(20)).toBeUndefined();
		expect(fresh(0)).toBeUndefined();
		for (let i = 0; i < 95; i++) expect(fresh(20)).toBeUndefined();
		expect(fresh(20)).toBe(0.83);
	});

	it("backs off unsuccessful recovery probes rather than periodically pulsing resolution", () => {
		const sample = renderQuality(1);
		const run = (count: number, ms: number) =>
			Array.from({ length: count }, () => sample(ms)).filter(x => x !== undefined);
		expect(run(96,20)).toEqual([0.83]);
		expect(run(480,16)).toEqual([1]);
		expect(run(96,20)).toEqual([0.83]);
		expect(run(480,16)).toEqual([]);
		expect(run(480,16)).toEqual([1]);
	});
});

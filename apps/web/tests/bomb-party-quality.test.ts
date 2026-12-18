import { describe, expect, it } from "vitest";
import { bombStageQuality } from "../src/new-games/bomb-party-quality";

describe("Bomb stage resolution", () => {
	it("adapts before a short round ends at four frames per second", () => {
		const step = bombStageQuality(1);
		expect(step(250)).toBe(1);
		for (let i = 0; i < 12; i++) step(250);
		expect(step(250)).toBe(0.72);
	});

	it("keeps isolated stalls from reducing resolution and recovers slowly", () => {
		const step = bombStageQuality(1);
		expect(step(5_000)).toBe(1);
		for (let i = 0; i < 100; i++) step(16.67);
		expect(step(16.67)).toBe(1);
		for (let i = 0; i < 100; i++) step(45);
		expect(step(16.67)).toBe(0.72);
		for (let i = 0; i < 100; i++) step(16.67);
		expect(step(16.67)).toBe(0.72);
		for (let i = 0; i < 1600; i++) step(16.67);
		expect(step(16.67)).toBe(1);
	});

	it("never renders above native density on zoomed-out displays", () => {
		const step = bombStageQuality(0.6);
		for (let i = 0; i < 100; i++) expect(step(80)).toBe(0.6);
	});
});

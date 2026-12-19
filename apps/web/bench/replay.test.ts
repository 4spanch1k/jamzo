import { describe, expect, it } from "vitest";
import { createTape } from "./replay";
describe("deterministic Almaty benchmark", () => {
	it("runs the same inputs across real physics independent of output sample rate", () => {
		const finish = (w: number, s: number) => {
			const tape = createTape(w, s);
			let frame = tape(0);
			for (let i = 1; i < w + s; i++) frame = tape(i);
			return frame;
		};
		const a = finish(3, 4),
			b = finish(60, 240);
		expect(a).toEqual(b);
		expect(a.race.rivals.length).toBe(3);
		expect(a.race.distance).toBeGreaterThan(60);
		expect(a.race.collected.length).toBeGreaterThan(0);
		const tape = createTape(2, 241);
		for (let i = 0; i < 22; i++) tape(i);
		expect(tape(22).race.turbo).toBeGreaterThan(0);
	});
});

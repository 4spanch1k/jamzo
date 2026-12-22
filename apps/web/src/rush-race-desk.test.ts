import { describe, expect, it } from "vitest";
import { formatRaceTime, gapLabel } from "./rush-race-desk";
describe("race desk uses classification and clock, not inferred time gaps", () => {
	const a = { id: 0, distance: 1064, finishTime: null };
	it("keeps overall metres across the lap wrap in all languages", () => {
		expect(
			gapLabel(a, { id: 1, distance: 1043.6, finishTime: null }, "ru"),
		).toBe("+20 м");
		expect(gapLabel(a, a, "kk")).toBe("Көшбасшы");
		expect(
			gapLabel(a, { id: 1, distance: 1063.8, finishTime: null }, "en"),
		).toBe("+0 m");
	});
	it("uses the two finish stamps, never inferred seconds, in classification", () => {
		expect(
			gapLabel(
				{ ...a, finishTime: 103.1 },
				{ ...a, id: 1, finishTime: 103.452 },
				"en",
			),
		).toBe("+0.35 s");
		expect(
			gapLabel(
				{ ...a, finishTime: 103.1 },
				{ ...a, id: 1, finishTime: null },
				"ru",
			),
		).toBe("+0 м");
	});
	it("avoids crossing a minute early or losing leading zeros", () => {
		expect(formatRaceTime(59.9996)).toBe("0:59.999");
		expect(formatRaceTime(61.005)).toBe("1:01.005");
	});
});

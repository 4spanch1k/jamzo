import { describe, expect, it } from "vitest";
import {
	hasBakedLamp,
	hasBakedMarking,
	roadEnd,
	roadStart,
} from "../src/rush-hero-road";
import { circuit } from "../src/rush-circuit";
import { lapLength } from "../../../games/almaty-rush/src/race";

describe("Almaty hero pavement", () => {
	it("keeps the authored section under 200 world metres and wraps the start grid", () => {
		const length = (circuit.getLength() * (roadEnd - roadStart)) / lapLength;
		expect(length).toBeGreaterThan(150);
		expect(length).toBeLessThanOrEqual(200);
		expect(circuit.closed).toBe(true);
		expect(circuit.arcLengthDivisions).toBe(768);
	});
	it("preserves geometry for markings crossing the atlas boundaries", () => {
		expect(hasBakedMarking(0)).toBe(true);
		expect(hasBakedMarking(152)).toBe(true);
		expect(hasBakedMarking(160)).toBe(false);
		expect(hasBakedMarking(216)).toBe(true);
		expect(hasBakedMarking(224)).toBe(true);
	});
	it("never doubles baked lamp pools and keeps boundary objects on the geometry path", () => {
		expect(hasBakedLamp(7)).toBe(true);
		expect(hasBakedLamp(154)).toBe(true);
		expect(hasBakedLamp(175)).toBe(true);
		expect(hasBakedLamp(217)).toBe(true);
		expect(hasBakedLamp(238)).toBe(true);
		expect(hasBakedLamp(160.5)).toBe(false);
		expect(hasBakedLamp(222)).toBe(false);
	});
});

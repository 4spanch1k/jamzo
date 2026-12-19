import { describe, expect, it } from "vitest";
import {
	parseRushDisabled,
	rushDiagnosticComponents,
	rushDiagnosticEnabled,
} from "./rush-diagnostics";

describe("Almaty cost gates", () => {
	it("ships with every component enabled and doesn't read location in the normal build", () => {
		expect(rushDiagnosticComponents.every(rushDiagnosticEnabled)).toBe(true);
	});
	it("isolates requested gates, deduplicates and refuses misspellings", () => {
		expect([...parseRushDisabled("?rushOff=glass,shadows,glass")]).toEqual([
			"glass",
			"shadows",
		]);
		expect([...parseRushDisabled("?lang=en")]).toEqual([]);
		expect(() => parseRushDisabled("?rushOff=shadow")).toThrow(
			"Unknown rushOff component",
		);
	});
});

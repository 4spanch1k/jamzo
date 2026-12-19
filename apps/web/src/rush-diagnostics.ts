// Only the dedicated production-mode benchmark build defines this token.
// Normal builds cannot enable overrides through a URL, environment or window hook.
declare const __JAMZO_RUSH_DIAGNOSTIC_BUILD__: boolean;
export const rushDiagnosticComponents = [
	"shadows",
	"glass",
	"reflections",
	"vegetation",
	"buildings",
	"vehicleDetails",
	"postprocessing",
	"roadMaterials",
] as const;
export type RushDiagnosticComponent = (typeof rushDiagnosticComponents)[number];

export function parseRushDisabled(query: string): Set<RushDiagnosticComponent> {
	const raw = new URLSearchParams(query).get("rushOff") ?? "";
	const off = new Set<RushDiagnosticComponent>();
	for (const token of raw.split(",").filter(Boolean)) {
		const found = rushDiagnosticComponents.find((name) => name === token);
		if (!found) throw new Error("Unknown rushOff component: " + token);
		off.add(found);
	}
	return off;
}

let disabled: Set<RushDiagnosticComponent> | undefined;
export function rushDiagnosticEnabled(name: RushDiagnosticComponent): boolean {
	if (
		typeof __JAMZO_RUSH_DIAGNOSTIC_BUILD__ === "undefined" ||
		!__JAMZO_RUSH_DIAGNOSTIC_BUILD__
	)
		return true;
	disabled ??= parseRushDisabled(location.search);
	return !disabled.has(name);
}

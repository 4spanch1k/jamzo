import { expect, it } from "vitest";
import { motors, newCues, type Sounds } from "./rush-sound-design";
const t: Sounds = {
	team: "red",
	distance: 2,
	speed: 27,
	turbo: 0,
	racing: true,
	seconds: 2,
	scrub: 0,
	hits: 0,
	pickupCount: 0,
};
it("emits contact once per real fresh event, never for a replay seek, duplicate or focus switch", () => {
	const hit = {
		...t,
		seconds: 2.12,
		contact: { id: "ab", kind: "side" as const, strength: 0.4, seconds: 2.04 },
	};
	expect(newCues(t, hit)).toEqual(["side"]);
	expect(newCues(hit, { ...hit, seconds: 2.2 })).toEqual([]);
	expect(newCues(t, { ...hit, team: "green" })).toEqual([]);
	expect(newCues(t, { ...hit, seconds: 2.75 })).toEqual([]);
	expect(newCues(hit, t)).toEqual([]);
});
it("sounds only genuine phase, nitro and pickup edges", () => {
	const staged = { ...t, racing: false, seconds: 0, countdown: 2 };
	expect(newCues(null, staged)).toEqual(["countdown"]);
	expect(newCues(staged, staged)).toEqual([]);
	expect(newCues(staged, { ...t, seconds: 0 })).toEqual(["go"]);
	expect(newCues(t, { ...t, seconds: 2.1, pickupCount: 1, turbo: 1 })).toEqual([
		"pickup",
		"launch",
	]);
	expect(
		newCues(t, { ...t, seconds: 2.1, finished: true, racing: false }),
	).toEqual(["finish"]);
	expect(newCues(null, { ...t, finished: true, racing: false })).toEqual([]);
	expect(
		new Set(Object.values(motors).map((m) => JSON.stringify(m.partials))).size,
	).toBe(4);
});

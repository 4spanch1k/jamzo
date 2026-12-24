import { describe, expect, it } from "vitest";
import { lapLength } from "../../../games/almaty-rush/src/race";
import { rushSfxEvents, type SfxCar } from "./rush-sfx";
const start: SfxCar = {
	distance: 40,
	seconds: 5,
	hits: 0,
	speed: 32,
	turbo: 0,
	scrub: 0,
	subject: 1,
	team: "red",
	racing: true,
	focus: true,
	lastPad: -1,
};
const next = { ...start, seconds: 5.1 };
describe("recorded race sound events", () => {
	it("uses pre-impact speed for barriers, including opponents; only a hard hit scatters pieces", () => {
		const hit = { ...next, hits: 1, speed: 5, focus: false };
		const weak = rushSfxEvents(start, { ...hit, barrierEntrySpeed: 9 });
		const hard = rushSfxEvents(start, { ...hit, barrierEntrySpeed: 40 });
		expect(weak.map((s) => s.sample)).toEqual(["plastic-a"]);
		expect(hard[0].level).toBeGreaterThan(weak[0].level * 1.7);
		expect(hard.slice(1).map((s) => s.sample)).toEqual(["rattle", "barrier-c"]);
		expect(rushSfxEvents(hit, { ...hit, seconds: 5.13 })).toEqual([]);
	});
	it("uses multiple real barrier cuts and body samples, not merely pitch", () => {
		const bodies = new Set<string>(),
			barriers = new Set<string>();
		for (let n = 0; n < 12; n++) {
			const t = 5.01 + n / 60;
			bodies.add(
				rushSfxEvents(start, {
					...next,
					seconds: t,
					contact: { id: String(n), kind: "rear", seconds: t, strength: 0.25 },
				})[0].sample,
			);
			barriers.add(
				rushSfxEvents({ ...start, hits: n }, { ...next, hits: n + 1 })[0]
					.sample,
			);
		}
		expect(bodies.size).toBe(3);
		expect(barriers.size).toBe(2);
	});
	it("does not re-hit a scrape which stays in contact or sound stale snapshots", () => {
		const contact = {
			id: "pair-rb-7",
			kind: "side" as const,
			seconds: 5.06,
			strength: 0.58,
		};
		const hit = { ...next, contact };
		expect(rushSfxEvents(start, hit)).toHaveLength(1);
		expect(rushSfxEvents(hit, { ...hit, seconds: 5.2 })).toHaveLength(0);
		expect(
			rushSfxEvents(start, { ...hit, hits: 2, seconds: 6.2 }),
		).toHaveLength(0);
	});
	it("distinguishes a paid trigger, overlapping pad and release; never doubles pad and launch", () => {
		const paid = { ...next, turbo: 1.4 };
		expect(rushSfxEvents(start, paid).map((s) => s.sample)).toEqual(["nitro"]);
		expect(
			rushSfxEvents(start, { ...paid, lastPad: 1 }).map((s) => s.sample),
		).toEqual(["pad"]);
		expect(
			rushSfxEvents({ ...start, turbo: 1 }, { ...paid, lastPad: 1 }).map(
				(s) => s.sample,
			),
		).toEqual(["pad"]);
		expect(
			rushSfxEvents({ ...start, turbo: 0.01 }, next).map((s) => s.sample),
		).toEqual(["nitro-tail"]);
	});
	it("reserves race signals and applause for the focus, but not opponent nitro", () => {
		expect(
			rushSfxEvents(start, {
				...next,
				racing: false,
				finished: true,
				won: true,
			}).map((s) => s.sample),
		).toEqual(["finish", "crowd"]);
		expect(
			rushSfxEvents(start, {
				...next,
				focus: false,
				racing: false,
				finished: true,
				won: true,
			}),
		).toEqual([]);
		expect(
			rushSfxEvents(start, { ...next, focus: false, turbo: 1 }).map(
				(s) => s.sample,
			),
		).toEqual(["nitro"]);
	});
	it("does not announce victory on a loss or unconfirmed result", () => {
		for (const won of [false, undefined])
			expect(
				rushSfxEvents(start, {
					...next,
					racing: false,
					finished: true,
					won,
				}).map((e) => e.sample),
			).toEqual(["finish"]);
	});
	it("announces checkpoint, last lap and actual pickup only on new edges", () => {
		const cross = (m: number) =>
			rushSfxEvents(
				{ ...start, distance: m - 0.2 },
				{ ...next, distance: m + 0.3 },
			).map((s) => s.sample);
		expect(cross(lapLength / 2)).toEqual(["checkpoint"]);
		expect(cross(lapLength * 2)).toEqual(["final-lap"]);
		expect(cross(lapLength * 3)).toEqual([]);
		expect(
			rushSfxEvents(start, { ...next, pickupCount: 1 }).map((s) => s.sample),
		).toEqual(["pickup"]);
	});
});

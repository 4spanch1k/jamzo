import { expect, it } from "vitest";
import { startRace } from "../../../games/almaty-rush/src/race";
import { interpolateRace } from "../../../games/almaty-rush/src/presentation";
import { heardPose } from "./rush-room-audio";
import { rushSfxEvents } from "./rush-sfx";
it("does not sound an opponent gate before the projected body reaches it, or again on the next drawn frame", () => {
	const first = startRace(),
		next = structuredClone(first);
	first.seconds = 8;
	next.seconds = 8.2;
	const a = first.rivals[0],
		b = next.rivals[0];
	a.velocity = 30;
	Object.assign(b, {
		hits: 1,
		lastBarrier: 0,
		barrierEntrySpeed: 30,
		barrierHitAt: 8.1,
		velocity: 20,
	});
	const sample = (n: number) => {
		const r = interpolateRace(first, next, n);
		return {
			...heardPose(r.rivals[0], r.seconds),
			racing: true,
			team: "red" as const,
			focus: false,
		};
	};
	const e = sample(0.25),
		f = sample(0.75);
	expect(e.hits).toBe(0);
	expect(f.hits).toBe(1);
	const impacts = (a: typeof e, b: typeof e) =>
		rushSfxEvents(a, b).filter((i) => i.bus === "collisions");
	expect(impacts(sample(0), e)).toHaveLength(0);
	expect(impacts(e, f).length).toBeGreaterThan(0);
	expect(impacts(f, sample(0.9))).toHaveLength(0);
});

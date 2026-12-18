import { expect, it } from "vitest";
import { boost, startRace, status, steer, tick } from "./race";
import { soloClock } from "./solo-clock";

it("a delayed foreground frame preserves exact physics ticks, rivals and barrier hits", () => {
	const fast = startRace(),
		slow = startRace();
	const clock = soloClock(slow, 100);
	steer(fast, 1);
	steer(slow, 1);
	boost(fast);
	boost(slow);
	for (let i = 0; i < 240; i++) tick(fast);
	for (const time of [108, 333, 1200, 1210, 3850, 4100]) clock.advance(time);
	expect(slow).toEqual(fast);
	expect(slow.distance).toBeGreaterThan(100);
});

it("a suspended tab does not spend its seconds, turbo or safety margin while away", () => {
	const r = startRace(),
		equivalent = startRace();
	const clock = soloClock(r, 0);
	boost(r);
	boost(equivalent);
	clock.advance(500);
	clock.resume(80_500);
	clock.advance(81_000);
	for (let i = 0; i < 60; i++) tick(equivalent);
	expect(r).toEqual(equivalent);
});

it("a long visible stall stops exactly at the collision that ends the race", () => {
	const r = startRace(),
		equivalent = startRace();
	for (let i = 0; i < 60 * 60; i++) tick(equivalent);
	const clock = soloClock(r, 0);
	clock.advance(60_000);
	expect(status(r)).toBe("wrecked");
	expect(r).toEqual(equivalent);
});

it("a stale display timestamp after an input never double-counts elapsed time", () => {
	const race = startRace(),
		equivalent = startRace();
	const clock = soloClock(race, 0);
	clock.advance(100);
	clock.advance(80);
	clock.advance(200);
	for (let i = 0; i < 12; i++) tick(equivalent);
	expect(race).toEqual(equivalent);
});

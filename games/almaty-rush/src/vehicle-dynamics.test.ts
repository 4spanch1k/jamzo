import { chassisPenetration } from "./contact";
import { describe, expect, it } from "vitest";
import { boost, startRace, steer, tickFleet } from "./race";
import { almatyRush } from "./room-game";
import { soloClock } from "./solo-clock";
import {
	laneWidth,
	neutralMotion,
	resolveAxle,
	steerAxle,
} from "./vehicle-dynamics";

it("brakes before centring at recovery, cruising and boost speeds", () => {
	for (const velocity of [10, 16, 20, 30, 43]) {
		for (const lane of [-1, 1]) {
			const car = { ...neutralMotion(), lane, velocity, x: 0 };
			for (let i = 0; i < 100 && car.x !== lane; i++) {
				const next = steerAxle(car);
				expect((next - car.x) * lane).toBeGreaterThanOrEqual(0);
				if (next === lane)
					expect(Math.abs(car.sideSpeed) * laneWidth).toBeLessThan(1.2);
				resolveAxle(car, next, next);
			}
			expect(car.x).toBe(lane);
		}
	}
});

it("finishes a reversal even when the new target is only a millimetre away", () => {
	const car = { ...neutralMotion(), lane: 1, velocity: 17, x: 0 };
	const first = steerAxle(car);
	resolveAxle(car, first, first);
	car.lane = 0;
	car.sideSpeed = 0;
	for (let i = 0; i < 6; i++) {
		const next = steerAxle(car);
		resolveAxle(car, next, next);
	}
	expect(car.x).toBe(0);
	expect(car.sideSpeed).toBe(0);
});

function cruising(speed: number, direction: -1 | 1 = 1) {
	const car = startRace();
	car.rivals = [];
	car.distance = 201;
	car.velocity = speed;
	if (speed > 30) boost(car);
	steer(car, direction);
	return car;
}

describe("single-track arcade chassis", () => {
	it("turns the front axle into the manoeuvre, countersteers, then settles at rest", () => {
		const car = cruising(30);
		const poses = [];
		for (let i = 0; i < 100; i++) {
			const previous = car.x;
			tickFleet([car]);
			expect(car.x).toBeGreaterThanOrEqual(previous);
			poses.push({
				x: car.x,
				rack: car.steerAngle,
				yaw: car.bodyYaw,
				slip: car.slipAngle,
			});
		}
		expect(poses[0].x).toBeGreaterThan(0);
		expect(poses[0].rack).toBeGreaterThan(0);
		expect(poses.findIndex((p) => p.x >= 0.9) / 60).toBeGreaterThan(0.4);
		expect(poses.findIndex((p) => p.x >= 0.9) / 60).toBeLessThan(0.7);
		expect(Math.max(...poses.map((p) => p.yaw))).toBeGreaterThan(0.2);
		expect(poses.some((p) => p.rack < -0.03 && p.yaw > 0.08)).toBe(true);
		expect(Math.max(...poses.map((p) => Math.abs(p.slip)))).toBeLessThan(0.08);
		expect(car.x).toBe(1);
		expect(car.sideSpeed).toBe(0);
		expect(Math.abs(car.bodyYaw)).toBeLessThan(0.005);
	});

	it("reduces steering lock at nitro speed and mirrors left/right", () => {
		const cars = [cruising(30), cruising(43), cruising(30, -1)];
		// Straight isolates intrinsic axle symmetry from direction-specific corner slip.
		for (const c of cars) c.distance = 680;
		const peaks = [0, 0];
		for (let i = 0; i < 40; i++) {
			for (const car of cars) tickFleet([car]);
			expect(cars[2].x).toBeCloseTo(-cars[0].x, 10);
			expect(cars[2].bodyYaw).toBeCloseTo(-cars[0].bodyYaw, 10);
			for (const [j, c] of cars.slice(0, 2).entries())
				peaks[j] = Math.max(peaks[j], c.steerAngle);
		}
		expect(peaks[1]).toBeLessThan(peaks[0] * 0.7);
	});

	it("reverses on the first tick without flipping the chassis or rack instantly", () => {
		const c = cruising(30);
		for (let i = 0; i < 14; i++) tickFleet([c]);
		const x = c.x,
			yaw = c.bodyYaw,
			rack = c.steerAngle;
		steer(c, -1);
		tickFleet([c]);
		expect(c.x).toBeLessThan(x);
		expect(c.bodyYaw).toBeGreaterThan(0);
		expect(Math.abs(c.bodyYaw - yaw)).toBeLessThan(0.025);
		expect(Math.abs(c.steerAngle - rack)).toBeLessThan(0.04);
		expect(c.slipAngle).toBeLessThan(-0.1);
		for (let i = 0; i < 100; i++) tickFleet([c]);
		expect(c.x).toBe(0);
		expect(Math.abs(c.slipAngle)).toBeLessThan(0.005);
	});

	it("exports genuine signed axle, slip and acceleration states in authoritative room snapshots", () => {
		const room = almatyRush.create([{ id: "a", team: "blue" }], -3000);
		room.input("a", { type: "steer", direction: 1 }, 0);
		room.tick(100);
		const car = room.view().state.cars[0];
		for (const key of [
			"bodyYaw",
			"sideSpeed",
			"yawRate",
			"steerAngle",
			"slipAngle",
			"longAccel",
		] as const)
			expect(car[key]).toBeGreaterThan(0);
	});

	it("aligns with the road when another car denies entry into its lane", () => {
		const follower = startRace(),
			neighbour = startRace();
		follower.distance = neighbour.distance = 201;
		follower.velocity = neighbour.velocity = 30;
		follower.x = follower.lane = -1;
		steer(follower, 1);
		for (let t = 0; t < 90; t++) tickFleet([follower, neighbour]);
		expect(follower.lastContact?.kind).toBe("side");
		expect(chassisPenetration(follower, neighbour)).toBeLessThan(0.005);
		expect(Math.abs(follower.bodyYaw)).toBeLessThanOrEqual(0.48);
		expect(Math.abs(follower.slipAngle)).toBeLessThan(0.18);
		expect(follower.lane).toBe(0); // Resume the originally requested merge when clear.
		neighbour.distance += 100;
		for (let t = 0; t < 90; t++) tickFleet([follower, neighbour]);
		expect(follower.x).toBeCloseTo(0, 3);
		expect(Math.abs(follower.bodyYaw)).toBeLessThan(0.003);
	});

	it("samples between authoritative ticks without mutating the physical state", () => {
		const car = cruising(30);
		const clock = soloClock(car, 0);
		clock.advance(25); // 1.5 steps: show the midpoint rather than repeating one pose.
		const saved = structuredClone(car);
		const p = clock.sample();
		expect(p.distance).toBeCloseTo((201 + car.distance) / 2, 10);
		expect(p.bodyYaw).toBeCloseTo(car.bodyYaw / 2, 10);
		expect(p.x).toBeCloseTo(car.x / 2, 10);
		expect(car).toEqual(saved);
	});
});

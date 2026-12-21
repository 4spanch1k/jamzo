import { describe, expect, it } from "vitest";
import { lapLength } from "../../../games/almaty-rush/src/race";
import { createSuspension, roadContact } from "./rush-suspension";

const driver = { distance: 190, x: 0, sideSpeed: 0, velocity: 16 };
describe("presentation suspension", () => {
	it("continues to take load on a slow renderer instead of resetting normal driving", () => {
		const solve = createSuspension();
		solve(driver, 0, 0);
		const p = solve({ ...driver, distance: 197, velocity: 20 }, 0.32, 0);
		expect(p.pitch).toBeGreaterThan(0.025);
	});
	it("lifts the nose on acceleration, dives on braking and settles when the load is removed", () => {
		const solve = createSuspension();
		let p = solve(driver, 0, 0);
		for (let i = 1; i <= 60; i++)
			p = solve({ ...driver, velocity: 16 + i / 3 }, i / 60, 0);
		expect(p.pitch).toBeGreaterThan(0.04);
		for (let i = 61; i <= 120; i++)
			p = solve({ ...driver, velocity: 36 - (i - 60) / 3 }, i / 60, 0);
		expect(p.pitch).toBeLessThan(-0.04);
		for (let i = 121; i <= 240; i++) p = solve(driver, i / 60, 0);
		expect(Math.abs(p.pitch)).toBeLessThan(0.0001);
	});
	it("leans outward under lateral load but never rotates the tire contact patch with the body", () => {
		const solve = createSuspension();
		solve(driver, 0, 0);
		let p = solve(driver, 0, 0);
		for (let i = 1; i <= 15; i++)
			p = solve({ ...driver, x: 0.5 * (i / 15) ** 2 }, i / 60, 0);
		expect(p.roll).toBeGreaterThan(0.03);
		expect(p.fl).toBeCloseTo(0, 10);
		expect(p.rr).toBeCloseTo(0, 10);
	});
	it("loads the front and rear axle at different times on the same joint and safely resets on teleport", () => {
		const s = createSuspension();
		const p = s({ ...driver, distance: 17.1 }, 0, 0);
		expect(p.fl + p.fr).toBeGreaterThan(p.rl + p.rr + 0.02);
		expect(roadContact(18.5 + lapLength, 0)).toBeCloseTo(
			roadContact(18.5, 0),
			10,
		);
		const reset = s({ ...driver, distance: 196 }, 8, 1.2);
		expect(reset.pitch).toBeCloseTo(0, 10);
		expect(reset.roll).toBeCloseTo(0, 10);
	});
});

it("bumps the sprung body on contact without lifting tyres or accumulating a sideways tilt", () => {
	const solve = createSuspension();
	const moving = { ...driver, distance: 195 };
	solve(moving, 0, 0);
	const hit = solve(moving, 0.08, 0, 0.74);
	expect(hit.heave).toBeGreaterThan(0.05);
	expect(hit.fl + hit.fr + hit.rl + hit.rr).toBe(0);
	const recovered = solve(moving, 0.45, 0, 0.37);
	expect(recovered.heave).toBe(0);
	expect(recovered.roll).toBe(0);
});

it("keeps the four measured contacts under the tyres, including after the old 160m section", () => {
	const solve = createSuspension();
	const bumps = { x: 0.034, y: -0.003, z: -0.012, w: 0.006 };
	const p = solve(driver, 0, 0, 0, bumps);
	expect([p.fl, p.fr, p.rl, p.rr]).toEqual([
		bumps.x,
		bumps.y,
		bumps.z,
		bumps.w,
	]);
});
it("uses the actual front steering angle and does not spin the wheels backwards", () => {
	const solve = createSuspension();
	const first = solve({ ...driver, steerAngle: 0.12 }, 0, 0).spin;
	const p = solve({ ...driver, distance: 190.05, steerAngle: 0.12 }, 1 / 60, 0);
	expect(p.steer).toBeCloseTo(-0.12, 6);
	expect(Math.sin(p.spin - first)).toBeLessThan(0);
});

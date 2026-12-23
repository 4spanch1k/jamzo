import { describe, expect, it } from "vitest";
import { advanceDrift } from "./drift";
import { startRace, steer, tickFleet } from "./race";
import { almatyRush } from "./room-game";
import { contactGrip, laneWidth } from "./vehicle-dynamics";

const dt = 1 / 60;

// Start exactly one tick after a known contact impulse, on a prop-free straight.
// The fixture does not simulate collisions: it isolates whether the real fleet
// integrator consumes the solver's velocities exactly once, symmetrically.
function impulse(sign: number, yawRate = 1.8, sideSpeed = 0.6) {
	const car = startRace(false);
	Object.assign(car, {
		distance: 680,
		velocity: 30,
		contactGripUntil: 0.52,
		yawRate: yawRate * sign,
		sideSpeed: sideSpeed * sign,
	});
	return car;
}

describe("tyre recovery from a contact impulse", () => {
	it("retains off-centre angular momentum without adding yaw to a centred longitudinal shove", () => {
		const off = impulse(1, 2, 0),
			central = impulse(1, 0, 0);
		off.velocity = central.velocity = 34;
		tickFleet([off]);
		tickFleet([central]);
		expect(off.yawRate).toBeGreaterThan(1.65);
		expect(off.bodyYaw).toBeCloseTo(off.yawRate * dt, 10);
		expect(central.bodyYaw).toBe(0);
		expect(central.x).toBe(0);
	});
	it("accepts a countersteer command without deleting physical movement on input or snapping position on tick", () => {
		const car = impulse(1);
		steer(car, -1);
		expect(car.lane).toBe(-1);
		expect(car.x).toBe(0);
		expect(car.sideSpeed).toBe(0.6);
		for (let i = 0; i < 3; i++) {
			const old = car.sideSpeed;
			tickFleet([car]);
			expect((Math.abs(car.sideSpeed - old) * laneWidth) / dt).toBeLessThan(38);
			expect(car.sideSpeed).toBeGreaterThan(0);
			expect(car.steerAngle).toBeLessThan(0);
		}
		for (let i = 0; i < 180; i++) tickFleet([car]);
		expect(car.x).toBe(-1);
		expect(Math.abs(car.bodyYaw)).toBeLessThan(0.002);
		expect(car.sideSpeed).toBe(0);
	});
	it("mirrors offsets, yaw and slip; restores grip smoothly and settles without input", () => {
		const left = impulse(-1),
			right = impulse(1);
		let peakYaw = 0,
			previousGrip = contactGrip(0.52, 0);
		for (let i = 1; i < 150; i++) {
			const x = right.x,
				yaw = right.bodyYaw;
			tickFleet([left]);
			tickFleet([right]);
			const grip = contactGrip(0.52, i * dt);
			expect(grip).toBeGreaterThanOrEqual(previousGrip);
			expect(grip - previousGrip).toBeLessThan(0.04);
			previousGrip = grip;
			expect(right.x).toBeCloseTo(-left.x, 9);
			expect(right.yawRate).toBeCloseTo(-left.yawRate, 9);
			expect(right.slipAngle).toBeCloseTo(-left.slipAngle, 9);
			expect(Math.abs(right.bodyYaw - yaw)).toBeLessThan(0.04);
			expect(Math.abs(right.x - x) * laneWidth).toBeLessThan(0.12);
			peakYaw = Math.max(peakYaw, Math.abs(right.bodyYaw));
		}
		expect(peakYaw).toBeGreaterThan(0.1);
		expect(right.x).toBeCloseTo(0, 6);
		expect(Math.abs(right.bodyYaw)).toBeLessThan(0.002);
		expect(previousGrip).toBe(1);
	});
	it("a sustained side rub preserves steering momentum but cannot restart a drift reward", () => {
		const r = startRace();
		Object.assign(r, {
			distance: 80,
			seconds: 3,
			x: 0,
			lane: 1,
			sideSpeed: 1,
			velocity: 25,
			contactGripUntil: 1.5,
			contactSeen: [3],
		});
		advanceDrift(r, dt);
		expect(r.drift?.active).toBe(false);
		expect(contactGrip(r.contactGripUntil, r.seconds)).toBe(1);
		steer(r, -1);
		expect(r.sideSpeed).toBe(1);
		tickFleet([r]);
		expect(r.sideSpeed).toBeGreaterThan(0.8);
		expect(r.x).toBeGreaterThan(0);
		r.seconds += 0.4;
		steer(r, -1);
		expect(r.sideSpeed).toBe(0);
	});
	it("keeps contact state and steering live through ordinary two-controller room inputs", () => {
		const players = [
			{ id: "p", team: "blue" },
			{ id: "q", team: "red" },
		] as const;
		const game = almatyRush.create(players, -3000);
		expect(game.input("p", { type: "steer", direction: 1 }, 0)).toBeNull();
		expect(game.input("q", { type: "steer", direction: -1 }, 0)).toBeNull();
		let contact = false;
		for (let i = 1; i <= 90; i++) {
			const t = (i * 1000) / 60;
			game.tick(t);
			if (game.view().state.cars[0].lastContact && !contact) {
				contact = true;
				expect(game.input("p", { type: "steer", direction: -1 }, t)).toBeNull();
				expect(game.input("q", { type: "steer", direction: 1 }, t)).toBeNull();
			}
		}
		expect(contact).toBe(true);
		const [blue, red] = game.view().state.cars;
		expect(blue.lane).toBe(-1);
		expect(red.lane).toBe(1);
		expect(blue.x).toBeLessThan(-0.8);
		expect(red.x).toBeGreaterThan(0.8);
		expect(blue.speed).toBeGreaterThan(16);
		expect(red.speed).toBeGreaterThan(16);
	});
});

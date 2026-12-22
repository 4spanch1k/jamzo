import { almatyRush } from "./room-game";
import { describe, expect, it } from "vitest";
import { advanceDrift, driftBonusSeconds, driftCorners } from "./drift";
import { startRace, tickFleet, steer, lapLength } from "./race";
import { circuit, circuitPhase } from "../../../apps/web/src/rush-circuit";
function drive(on: boolean, input = true) {
	const r = startRace(on);
	r.distance = 319;
	r.velocity = 30;
	r.charges = 1;
	if (input) steer(r, -1);
	let slip = 0,
		counter = false,
		moving = false,
		spike = 0,
		lastSpeed = r.velocity;
	for (let n = 0; n < 260 && r.distance < 428; n++) {
		tickFleet([r]);
		if (r.distance > 335 && r.distance < 350) {
			slip = Math.max(slip, Math.abs(r.slipAngle));
			counter ||= r.steerAngle > 0.015;
		}
		moving ||= !!r.drift?.active;
		spike = Math.max(spike, r.velocity - lastSpeed);
		lastSpeed = r.velocity;
	}
	return { r, slip, counter, moving, spike };
}
describe("controlled drift", () => {
	it("scores only a clean manually initiated bend, with real slip and countersteer", () => {
		const yes = drive(true),
			no = drive(false),
			coast = drive(true, false);
		expect(yes.moving && yes.counter).toBe(true);
		expect(yes.slip).toBeGreaterThan(no.slip + 0.04);
		expect(yes.r.drift?.rewards).toBe(1);
		expect(coast.r.drift?.rewards).toBe(0);
		expect(no.r.drift).toBeUndefined();
		expect(yes.r.charges).toBe(1);
		expect(yes.spike).toBeLessThan(0.43);
		expect(Math.abs(yes.r.slipAngle)).toBeLessThan(0.05);
	});
	it("uses corners with the actual spline direction; right is positive in track coordinates", () => {
		for (const c of driftCorners) {
			const a = circuit.getTangentAt(circuitPhase(c.from)),
				b = circuit.getTangentAt(circuitPhase(c.to));
			expect((a.x * b.z - a.z * b.x) * c.turn).toBeGreaterThan(0.24);
		}
	});
	it("cancels impact, blocks repeated taps/reward on a corner; permits new lap", () => {
		const r = startRace();
		Object.assign(r, {
			distance: 80,
			seconds: 3,
			velocity: 25,
			lane: 1,
			x: 0,
			sideSpeed: 1,
		});
		advanceDrift(r, 1 / 60);
		expect(r.drift?.active).toBe(true);
		r.impact = 0.5;
		advanceDrift(r, 1 / 60);
		r.impact = 0;
		advanceDrift(r, 1 / 60);
		expect(r.drift?.active).toBe(false);
		expect(r.drift?.rewards).toBe(0);
		r.distance += lapLength;
		advanceDrift(r, 1 / 60);
		expect(r.drift?.active).toBe(true);
		r.distance = lapLength + 121;
		r.seconds += 1;
		r.turbo = 0.43;
		advanceDrift(r, 1 / 60);
		expect(r.turbo).toBeCloseTo(0.43 + driftBonusSeconds);
		expect(r.drift?.rewards).toBe(1);
	});
});

it("the existing one-tap room input triggers a server-only reward, never a client-claimed boost", () => {
	for (const enabled of [false, true]) {
		const room = almatyRush.create(
			[{ id: "driver", team: "blue" }],
			0,
			enabled,
		);
		let steered = false,
			active = false,
			rewards = 0;
		for (let now = 0; now <= 15000; now += 40) {
			room.tick(now);
			const car = room.view().state.cars[0];
			if (!steered && car.distance >= 66) {
				expect(room.input("driver", { type: "steer", direction: 1 }, now)).toBe(
					null,
				);
				steered = true;
			}
			active ||= !!car.drifting;
			rewards = car.driftRewards ?? 0;
			if (car.distance >= 126) break;
		}
		expect(steered).toBe(true);
		expect(active).toBe(enabled);
		expect(rewards).toBe(enabled ? 1 : 0);
	}
});

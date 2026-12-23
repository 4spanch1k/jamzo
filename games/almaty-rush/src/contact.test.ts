import { describe, it, expect } from "vitest";
import { boost, lapLength, startRace, steer, tickFleet } from "./race";
import { almatyRush } from "./room-game";
import {
	chassisPenetration,
	contactRail,
	halfChassisWidth,
	contactStep,
	contactMassKg,
	contactInertiaKgM2,
	contactHullMeters,
} from "./contact";
import { roadFrame, sampleRoadFrame } from "./contact-road";
import { laneWidth } from "./vehicle-dynamics";

const car = (s: number, lane = 0, speed = 30) =>
	Object.assign(startRace(), {
		distance: s,
		lane,
		x: lane,
		velocity: speed,
		rivals: [],
	});
describe("authoritative contact", () => {
	it("allows sloped front corners to approach without the old invisible rectangular shoulder", () => {
		const left = car(15, -0.422),
			right = car(15, 0.422);
		left.bodyYaw = 0.35;
		right.bodyYaw = -0.35;
		expect(chassisPenetration(left, right)).toBe(0);
		left.x = -0.33;
		right.x = 0.33;
		expect(chassisPenetration(left, right)).toBeGreaterThan(0);
	});

	it("exchanges momentum across the starting line; nitro increases the impulse and both sides see one ID", () => {
		function shunt(nitro: boolean) {
			const a = car(lapLength - 3.9, 0, 36),
				b = car(0.7, 0, 22);
			if (nitro) boost(a);
			for (let i = 0; i < 6 && !a.lastContact; i++) tickFleet([a, b]);
			expect(a.lastContact?.kind).toBe("rear");
			expect(b.lastContact?.id).toBe(a.lastContact?.id);
			expect(a.lastContact?.normalZ).toBeLessThan(-0.9);
			expect(b.lastContact?.normalZ).toBeGreaterThan(0.9);
			expect(a.lastContact?.nitro).toBe(nitro);
			expect(a.hits + b.hits).toBe(0);
			expect(b.velocity).toBeGreaterThan(25);
			const speed = b.velocity;
			const id = a.lastContact?.id;
			for (let j = 0; j < 18; j++) tickFleet([a, b]);
			expect(a.lastContact?.id).toBe(id);
			return speed;
		}
		expect(shunt(true)).toBeGreaterThan(shunt(false));
	});
	it("side swipes apply a real lateral impulse and steer back without disabling control", () => {
		const a = car(200, -1),
			b = car(200, 0);
		steer(a, 1);
		for (let i = 0; i < 55 && !b.lastContact; i++) tickFleet([a, b]);
		expect(b.lastContact?.kind).toBe("side");
		expect(b.sideSpeed).toBeGreaterThan(0.2);
		expect(b.lastContact?.otherSlot).toBe(0);
		expect(b.lastContact?.normalX).toBeGreaterThan(0.85);
		expect(chassisPenetration(a, b)).toBeLessThan(0.003);
		steer(a, -1);
		for (let i = 0; i < 120; i++) tickFleet([a, b]);
		expect(b.x).toBeCloseTo(0, 3);
	});
	it("arrests the contacting corner at the visible rail without rebounding the chassis", () => {
		const a = car(210, 1);
		a.x = (contactRail - halfChassisWidth - 0.01) / laneWidth;
		a.sideSpeed = 1.4;
		a.contactSlide = 1.4 * laneWidth;
		tickFleet([a]);
		expect(a.lastContact?.kind).toBe("rail");
		expect(a.lastContact?.otherSlot).toBeNull();
		expect(a.lastContact?.normalX).toBe(-1);
		// A rotated bumper corner can separate while the COM still moves right.
		// Test non-penetrating patch velocity, not an artificial reversed COM.
		const frame = roadFrame();
		sampleRoadFrame(a.distance, a.x * laneWidth, frame);
		const rz = ((a.lastContact?.distance ?? 0) - a.distance) * frame.metric;
		expect(a.sideSpeed * laneWidth + a.yawRate * rz).toBeLessThan(0.03);
		expect(Math.abs(a.sideSpeed)).toBeLessThan(0.16);
		expect(a.x * laneWidth + halfChassisWidth).toBeLessThanOrEqual(
			contactRail + 0.001,
		);
		const id = a.lastContact?.id;
		for (let i = 0; i < 90; i++) tickFleet([a]);
		expect(a.lastContact?.id).toBe(id);
		expect(a.x).toBeCloseTo(1, 3);
	});
	it("resolves a chain of three cars without jitter, penetration or progress resets", () => {
		const setup = () => [car(200, 0, 42), car(204.6, 0, 26), car(209.2, 0, 18)];
		const a = setup(),
			b = setup();
		for (let i = 0; i < 180; i++) {
			tickFleet(a);
			tickFleet(b);
			for (let n = 1; n < a.length; n++)
				expect(chassisPenetration(a[n - 1], a[n])).toBeLessThan(0.004);
			expect(a.every((x) => x.velocity > 6)).toBe(true);
		}
		expect(a).toEqual(b);
		expect(a.every((x) => x.lastContact)).toBe(true);
	});

	it("can push a car from its legal starting lane into the fence using real steering", () => {
		const inside = car(0, 0, 30),
			outside = car(0, 1, 29);
		steer(inside, 1);
		let hit = false,
			rail = false;
		for (let i = 0; i < 125; i++) {
			tickFleet([inside, outside]);
			hit ||= inside.lastContact?.kind === "side";
			rail ||= outside.lastContact?.kind === "rail";
			if (rail) {
				expect(outside.velocity).toBeGreaterThan(4);
				break;
			}
		}
		expect(hit && rail).toBe(true);
	});
	it("remains forward and separable through a four-body squeeze; rubbing cannot farm repeated hard impacts", () => {
		const cars = [
			car(180, -1, 40),
			car(180, 0, 25),
			car(180, 1, 25),
			car(175.4, 0, 43),
		];
		boost(cars[3]);
		steer(cars[0], 1);
		steer(cars[2], -1);
		const events = new Set<string>();
		let peak = 0;
		for (let frame = 0; frame < 280; frame++) {
			if (frame === 90) {
				steer(cars[0], -1);
				steer(cars[2], 1);
			}
			tickFleet(cars);
			for (let i = 0; i < 4; i++) {
				const c = cars[i];
				if (c.lastContact) events.add(c.lastContact.id);
				expect(c.velocity).toBeGreaterThan(4);
				for (let j = i + 1; j < 4; j++)
					peak = Math.max(peak, chassisPenetration(c, cars[j]));
			}
		}
		expect(events.size).toBeGreaterThanOrEqual(3);
		expect(events.size).toBeLessThan(35);
		expect(peak).toBeLessThan(0.006);
		expect(cars.every((c) => c.distance > 300)).toBe(true);
	});
	it("publishes stable team slot IDs even when only red and green are playing", () => {
		const game = almatyRush.create(
			[
				{ id: "r", team: "red" },
				{ id: "g", team: "green" },
			],
			-3000,
		);
		expect(game.input("g", { type: "boost" }, 0)).toBeNull();
		game.tick(1350);
		const cars = game.view().state.cars;
		expect(cars[1].lastContact?.otherSlot).toBe(3);
		expect(cars[3].lastContact?.otherSlot).toBe(1);
		expect(cars[1].lastContact?.id).toBe(cars[3].lastContact?.id);
	});
});

// Solve at the production entry point. Station 871 is a surveyed, almost
// straight section, not a replacement world with different collision rules.
describe("dissipative patch physics", () => {
	function rear(offset: number, turbo = 0) {
		const rear = car(871, offset / laneWidth, 36),
			front = car(875.7, 0, 22);
		rear.turbo = turbo;
		const out = contactStep([rear, front], [36, 22], 1, [0, 1]);
		return { rear, front, out };
	}
	it("shares a centred shove, mirrors clipped bumper yaw, and does not make boosted material bouncier", () => {
		const center = rear(0),
			left = rear(-1.2),
			right = rear(1.2),
			boosted = rear(0, 1);
		expect(center.front.lastContact?.normalImpulse).toBeGreaterThan(8500);
		expect(center.front.lastContact?.normalImpulse).toBe(
			boosted.front.lastContact?.normalImpulse,
		);
		expect(boosted.front.lastContact?.nitro).toBe(true);
		expect(Math.abs(center.front.yawRate)).toBeLessThan(0.035);
		expect(center.out[1].speed - center.out[0].speed).toBeGreaterThan(0);
		expect(center.out[1].speed - center.out[0].speed).toBeLessThan(
			0.08 * (36 - 22),
		);
		expect(left.front.yawRate).toBeGreaterThan(0.25);
		expect(right.front.yawRate).toBeLessThan(-0.25);
		expect(Math.abs(left.front.yawRate + right.front.yawRate)).toBeLessThan(
			0.08,
		);
		expect(left.front.contactGripUntil).toBeGreaterThan(1.3);
		expect(right.front.lastContact?.x).toBeGreaterThan(0);
		expect(left.front.lastContact?.x).toBeLessThan(0);
		expect(center.front.contactGripUntil).toBeUndefined();
	});
	it("a broad centred bumper hit on a bend does not apply an isolated corner's lever arm", () => {
		// These two chassis follow different road tangents across the same impact.
		const a = car(800, 0, 40),
			b = car(804.8, 0, 21);
		contactStep([a, b], [40, 21], 1, [0, 1]);
		expect(b.lastContact?.normalImpulse).toBeGreaterThan(11000);
		expect(Math.abs(b.yawRate)).toBeLessThan(0.3);
	});
	it("zero relative speed and penetration correction alone do not inject velocity", () => {
		const a = car(871, 0, 0),
			b = car(872.3, 0, 0);
		const out = contactStep([a, b], [0, 0], 1, [0, 1]);
		expect(out.map((s) => s.speed)).toEqual([0, 0]);
		for (const c of [a, b]) {
			expect(c.yawRate).toBe(0);
			expect(c.sideSpeed).toBe(0);
			expect(c.lastContact?.normalImpulse).toBe(0);
			expect(c.lastContact?.strength).toBe(0);
		}
	});
	it("separates stopped overlapping bumpers without reversing progress or giving either body energy", () => {
		for (const gap of [2.5, 3, 3.8, 4.3, 4.5]) {
			const a = car(871, 0, 0),
				b = car(871 + gap, 0, 0);
			const out = contactStep([a, b], [0, 0], 1, [0, 1]);
			for (const [i, c] of [a, b].entries()) {
				expect(out[i].movement).toBeGreaterThanOrEqual(0);
				c.distance += out[i].movement;
				expect(out[i].speed).toBe(0);
				expect(c.yawRate).toBe(0);
				expect(c.sideSpeed).toBe(0);
			}
			expect(chassisPenetration(a, b)).toBeLessThan(0.004);
		}
	});
	it("a sustained rub is one onset; publishes slip and a live patch without rearming recovery", () => {
		const wall = car(871, 1, 28);
		const touches = [];
		for (let i = 0; i < 20; i++) {
			// Reproduce a steady steering load on the wall, not a new impact.
			wall.x = (contactRail - halfChassisWidth + 0.001) / laneWidth;
			wall.sideSpeed = (i === 0 ? 2 : 0.4) / laneWidth;
			wall.bodyYaw = 0;
			wall.yawRate = 0;
			const [v] = contactStep([wall], [28], 1 + i / 60, [0]);
			expect(v.speed).toBeGreaterThan(26.5);
			touches.push([
				wall.lastContact?.id,
				wall.lastContact?.seconds,
				wall.contactGripUntil,
			]);
			wall.distance += v.movement;
		}
		expect(new Set(touches.map((s) => s.join(","))).size).toBe(1);
		expect(wall.lastContact?.touchSeconds).toBeCloseTo(1 + 19 / 60);
		expect(wall.lastContact?.tangentSpeed).toBeGreaterThan(20);
	});
	it("keeps one audible onset for a real two-car door rub while steering remains live", () => {
		const a = car(0, -1),
			b = car(1.5, 1);
		a.drift = undefined;
		b.drift = undefined;
		steer(a, 1);
		steer(a, 1);
		steer(b, -1);
		steer(b, -1);
		const ids = new Set<string>();
		let first = -1,
			last = -1,
			count = 0,
			maxDry = 0,
			slip = 0;
		for (let i = 0; i < 200; i++) {
			tickFleet([a, b]);
			expect(chassisPenetration(a, b)).toBeLessThan(0.005);
			const e = b.lastContact;
			if (e?.kind === "side" && e.touchSeconds === b.seconds) {
				ids.add(e.id);
				if (first < 0) first = i;
				else maxDry = Math.max(maxDry, i - last - 1);
				last = i;
				count++;
				slip += e.tangentSpeed ?? 0;
			}
		}
		expect(ids.size).toBe(1);
		expect(last - first).toBeGreaterThan(120);
		expect(count).toBeGreaterThan(115);
		expect(maxDry).toBeLessThan(12);
		expect(slip / count).toBeGreaterThan(0.5);
	});
	it("1000 seed-stable blended contacts cannot create kinetic energy; impulses obey Coulomb friction", () => {
		let state = 5117;
		const rand = () => {
			state = (1664525 * state + 1013904223) >>> 0;
			return state / 4294967296;
		};
		let hits = 0;
		const m = contactMassKg,
			I = contactInertiaKgM2;
		for (let k = 0; k < 1000; k++) {
			const s = 15 + rand() * 1000,
				x = (rand() - 0.5) * 0.5;
			const v = [5 + rand() * 39, 5 + rand() * 39];
			const cars = [
				car(s, x, v[0]),
				car(s + 3.4 + rand() * 0.9, x + (rand() - 0.5) * 0.5, v[1]),
			];
			const axes = cars.map((c, i) => {
				c.bodyYaw = (rand() - 0.5) * 0.36;
				c.yawRate = (rand() - 0.5) * 1.4;
				c.sideSpeed = (rand() - 0.5) * 1.5;
				const f = roadFrame();
				sampleRoadFrame(c.distance + v[i] / 60, c.x * laneWidth, f);
				return f;
			});
			const energy = (speeds: number[]) =>
				cars.reduce(
					(sum, c, i) =>
						sum +
						0.5 *
							m *
							((laneWidth * c.sideSpeed) ** 2 +
								(speeds[i] * axes[i].metric) ** 2) +
						0.5 * I * c.yawRate ** 2,
					0,
				);
			const pre = energy(v),
				out = contactStep(cars, v, 2, [0, 1]);
			const post = energy(out.map((c) => c.speed));
			expect(post).toBeLessThanOrEqual(pre + pre * 1e-10);
			const e = cars[0].lastContact;
			if ((e?.normalImpulse ?? 0) > 0) {
				hits++;
				expect(Math.abs(e?.tangentImpulse ?? 0)).toBeLessThanOrEqual(
					0.3 * (e?.normalImpulse ?? 0) + 1e-8,
				);
			}
		}
		expect(hits).toBeGreaterThan(380);
		expect(contactHullMeters).toHaveLength(12);
	});
});

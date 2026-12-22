import { describe, it, expect } from "vitest";
import { boost, lapLength, startRace, steer, tickFleet } from "./race";
import { almatyRush } from "./room-game";
import { chassisPenetration, contactRail, halfChassisWidth } from "./contact";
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
	it("rebounds at the visible road rail and stabilizes while staying inside the fence", () => {
		const a = car(210, 1);
		a.x = (contactRail - halfChassisWidth - 0.01) / laneWidth;
		a.sideSpeed = 1.4;
		a.contactSlide = 1.4 * laneWidth;
		tickFleet([a]);
		expect(a.lastContact?.kind).toBe("rail");
		expect(a.lastContact?.otherSlot).toBeNull();
		expect(a.lastContact?.normalX).toBe(-1);
		expect(a.sideSpeed).toBeLessThan(0);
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
		const inside = car(-3.5, 0, 30),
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

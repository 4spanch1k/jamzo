import { describe, expect, it } from "vitest";
import {
	opponentInput,
	type Brain,
	type OpponentCourse,
	type Profile,
} from "./opponent";
import {
	boost,
	finish,
	gates,
	lapLength,
	newRacer,
	pickups,
	startRace,
	tick,
	tickFleet,
} from "./race";

const road: OpponentCourse = {
	lapLength,
	finish,
	gates: [],
	pads: [],
	pickups: [],
};
function brain(profile: Profile): Brain {
	return { profile, seed: 1, nextDecision: 0 };
}
const carAt = (distance: number, lane = 0, velocity = 30) =>
	Object.assign(newRacer(), { distance, lane, x: lane, velocity, seconds: 8 });
function press(
	...[car, mind, drivers, course]: Parameters<typeof opponentInput>
) {
	const start = car.seconds;
	expect(opponentInput(car, mind, drivers, course)).toBeNull();
	if (!mind.pending) return null;
	car.seconds = mind.pending.at;
	const result = opponentInput(car, mind, drivers, course);
	car.seconds = start;
	return result;
}
describe("Almaty opponent controller", () => {
	it("takes the open side to pass a slower car, not the side with a faster approaching neighbour", () => {
		const car = carAt(102, 0, 32),
			lead = carAt(115, 0, 20),
			fast = carAt(92, -1, 43);
		for (const style of ["aggressive", "balanced", "defensive"] as const) {
			expect(press(car, brain(style), [car, lead, fast], road)).toEqual({
				steer: 1,
				boost: false,
			});
		}
		// The same situation projected across the start/finish line is still physical traffic.
		car.distance = lapLength - 2;
		lead.distance = 11;
		fast.distance = lapLength - 12;
		expect(press(car, brain("balanced"), [lead, car, fast], road)?.steer).toBe(
			1,
		);
	});
	it("values a reachable cube and a pad, but rejects either in an obstructed or occupied lane", () => {
		const car = carAt(212);
		car.charges = 0;
		for (const type of ["pickups", "pads"] as const) {
			const rewards = { ...road, [type]: [{ lane: 1, distance: 230 }] };
			expect(press(car, brain("balanced"), [car], rewards)?.steer).toBe(1);
			expect(
				press(car, brain("balanced"), [car], {
					...rewards,
					gates: [{ lane: 1, distance: 235 }],
				})?.steer,
			).toBe(0);
			expect(
				press(car, brain("balanced"), [car, carAt(212, 1)], rewards)?.steer,
			).toBe(0);
		}
	});
	it("exposes differences in spending and holding a defended line without cheating the physics", () => {
		const car = carAt(200);
		car.charges = 1;
		expect(press(car, brain("aggressive"), [car], road)?.boost).toBe(true);
		expect(press(car, brain("defensive"), [car], road)?.boost).toBe(false);
		const contest = carAt(186, 0, 36),
			bait = { ...road, pads: [{ distance: 223, lane: 1 }] };
		expect(press(car, brain("balanced"), [car, contest], bait)?.steer).toBe(1);
		expect(press(car, brain("defensive"), [car, contest], bait)?.steer).toBe(0);
		car.charges = 0;
		expect(press(car, brain("aggressive"), [car], road)?.boost).toBe(false);
		car.charges = 3;
		car.impact = 0.6;
		expect(press(car, brain("aggressive"), [car], road)?.boost).toBe(false);
		// No action ever directly changes spatial state or resources.
		expect(car).toMatchObject({
			x: 0,
			lane: 0,
			velocity: 30,
			distance: 200,
			turbo: 0,
			charges: 3,
		});
	});
	it("delays occasional decisions deterministically; cannot spam steering or create nitro during a miss", () => {
		const car = carAt(100),
			a = brain("aggressive"),
			b = brain("aggressive");
		let missed = 0,
			reacted = 0;
		for (let i = 0; i < 180; i++) {
			car.seconds = 10 + i;
			const decision = press(car, a, [car], road);
			expect(press(car, b, [car], road)).toEqual(decision);
			if (decision) reacted++;
			else missed++;
			expect(opponentInput(car, a, [car], road)).toBeNull();
		}
		expect(missed).toBeGreaterThan(2);
		expect(reacted).toBeGreaterThan(140);
	});
	it("samples the visible road first, then applies the earlier decision after a bounded reaction delay", () => {
		const car = carAt(100);
		const mind = brain("balanced");
		const blocked = { ...road, gates: [{ lane: 0, distance: 115 }] };
		expect(opponentInput(car, mind, [car], road)).toBeNull();
		const due = mind.pending?.at ?? NaN;
		expect(due - car.seconds).toBeGreaterThan(0.15);
		expect(due - car.seconds).toBeLessThan(0.23);
		car.seconds = due - 0.001;
		expect(opponentInput(car, mind, [car], blocked)).toBeNull();
		car.seconds = due;
		expect(opponentInput(car, mind, [car], blocked)?.steer).toBe(0);
		car.seconds = mind.nextDecision;
		expect(press(car, mind, [car], blocked)?.steer).not.toBe(0);
	});
	it("cannot read a hidden steering target or plan a refill it cannot see", () => {
		const car = carAt(200),
			other = carAt(203, -1);
		other.x = -0.78;
		const bait = { ...road, pickups: [{ lane: 0, distance: 258 }] };
		car.charges = 1;
		expect(press(car, brain("balanced"), [car, other], bait)?.boost).toBe(
			false,
		);
		const before = press(car, brain("aggressive"), [car, other], road);
		other.lane = 0; // Same physical motion; a private tap is not yet visible.
		expect(press(car, brain("aggressive"), [car, other], road)).toEqual(before);
	});
	it("remembers a previously seen station after both cars move and a lead car hides it again", () => {
		const car = carAt(100),
			lead = carAt(120),
			mind = brain("balanced");
		const station = 132.24999999999997;
		const blocked = { ...road, gates: [{ lane: 0, distance: station }] };
		press(car, mind, [car, lead], blocked);
		expect(mind.seenGate?.[1]).toBe(-1);
		car.seconds++;
		car.distance = 103.23;
		press(car, mind, [car], blocked);
		expect(mind.seenGate?.[1]).toBe(station);
		car.seconds++;
		car.distance = 107.123456789;
		lead.distance = car.distance + 21;
		// Same visible scene, different legitimate memory. The lead car alone isn't a reason to swerve.
		expect(press(car, brain("balanced"), [car, lead], blocked)?.steer).toBe(0);
		expect(press(car, mind, [car, lead], blocked)?.steer).toBe(-1);
	});
	it("a human can pass a real bot because of a barrier, not a catch-up multiplier", () => {
		// Same cars, velocities and input timing. Only the target barrier changes lane.
		const gate = gates[0];
		const originalLane = gate.lane;
		function run(barrierLane: number) {
			gate.lane = barrierLane;
			const game = startRace();
			const bot = game.rivals[0];
			game.rivals = [bot];
			Object.assign(bot, {
				distance: gate.distance - 4,
				lane: 0,
				x: 0,
				velocity: 30,
				seconds: 8,
				nextDecision: 8,
			});
			Object.assign(game, {
				distance: gate.distance - 8,
				lane: 1,
				x: 1,
				velocity: 30,
				seconds: 8,
			});
			let hitSpeed = 0,
				passAfterHit = false;
			for (let frame = 0; frame < 48; frame++) {
				const hits = bot.hits;
				tick(game);
				if (bot.hits > hits) hitSpeed = bot.velocity;
				if (game.distance > bot.distance && bot.recovery > 0)
					passAfterHit = true;
			}
			return {
				hitSpeed,
				passAfterHit,
				ahead: game.distance > bot.distance,
				blueBoosted: game.charges !== 3,
			};
		}
		try {
			const exposed = run(0),
				clear = run(-1);
			expect(exposed.hitSpeed).toBeCloseTo(19.5);
			expect(exposed).toMatchObject({
				passAfterHit: true,
				ahead: true,
				blueBoosted: false,
			});
			expect(clear).toEqual({
				hitSpeed: 0,
				passAfterHit: false,
				ahead: false,
				blueBoosted: false,
			});
		} finally {
			gate.lane = originalLane;
		}
	});
	it("has identical boost, acceleration, gate response, pickup credit and recovery for a bot and a human", () => {
		const game = startRace(),
			bot = game.rivals[0],
			human = newRacer();
		const same = () => {
			for (const k of [
				"distance",
				"velocity",
				"x",
				"hits",
				"turbo",
				"impact",
				"charges",
				"exitSpeed",
				"recovery",
				"lastBarrier",
				"collected",
			] as const)
				expect(bot[k], k).toEqual(human[k]);
		};
		bot.distance = human.distance = 0;
		bot.x = human.x = bot.lane = human.lane = 0;
		bot.nextDecision = Infinity;
		boost(bot);
		boost(human);
		for (let i = 0; i < 130; i++) {
			tickFleet([bot]);
			tickFleet([human]);
			same();
		}
		expect(bot.lastBarrier).toBe(gates.findIndex((g) => g.lane === 0));
		bot.distance = human.distance = pickups[1].distance - 0.05;
		bot.x = human.x = bot.lane = human.lane = pickups[1].lane;
		tickFleet([bot]);
		tickFleet([human]);
		same();
		expect(bot.collected).toContain(1);
	});
	it("completes a three-lap race with paid boosts, physical pickups and fair overtakes; old rivals had none", () => {
		const game = startRace(),
			fleet = [game, ...game.rivals];
		const count = game.rivals.map(() => ({
			paid: 0,
			passes: 0,
			vmax: 0,
			changes: 0,
		}));
		for (let i = 0; i < 60 * 125 && game.distance < finish; i++) {
			const before = fleet.map((c) => ({
				d: c.distance,
				q: c.charges,
				lane: c.lane,
			}));
			tick(game);
			for (const [j, b] of game.rivals.entries()) {
				const prev = before[j + 1],
					c = count[j];
				c.paid += Math.max(0, prev.q - b.charges);
				c.changes += Number(prev.lane !== b.lane);
				c.vmax = Math.max(c.vmax, b.velocity);
				expect(b.charges).toBeGreaterThanOrEqual(0);
				expect(b.charges).toBeLessThanOrEqual(3);
				for (const [k, other] of fleet.entries())
					if (
						other !== b &&
						before[k].d > prev.d &&
						b.distance > other.distance
					)
						c.passes++;
			}
		}
		expect(game.distance).toBe(finish);
		for (const [j, bot] of game.rivals.entries()) {
			expect(bot.lapTimes).toHaveLength(3);
			expect(bot.collected.length).toBeGreaterThan(7);
			expect(count[j].paid).toBeGreaterThan(5);
			expect(count[j].changes).toBeGreaterThan(5);
			expect(count[j].vmax).toBeGreaterThan(40);
			expect(count[j].vmax).toBeLessThanOrEqual(43.01);
		}
		expect(count.reduce((sum, c) => sum + c.passes, 0)).toBeGreaterThan(0);
	});
});

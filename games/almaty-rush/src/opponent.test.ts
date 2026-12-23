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
describe("Almaty opponent controller", () => {
	it("takes the open side to pass a slower car, not the side with a faster approaching neighbour", () => {
		const car = carAt(102, 0, 32),
			lead = carAt(115, 0, 20),
			fast = carAt(92, -1, 43);
		for (const style of ["aggressive", "balanced", "defensive"] as const) {
			expect(opponentInput(car, brain(style), [car, lead, fast], road)).toEqual(
				{ steer: 1, boost: false },
			);
		}
		// The same situation projected across the start/finish line is still physical traffic.
		car.distance = lapLength - 2;
		lead.distance = 11;
		fast.distance = lapLength - 12;
		expect(
			opponentInput(car, brain("balanced"), [lead, car, fast], road)?.steer,
		).toBe(1);
	});
	it("values a reachable cube and a pad, but rejects either in an obstructed or occupied lane", () => {
		const car = carAt(212);
		car.charges = 0;
		for (const type of ["pickups", "pads"] as const) {
			const rewards = { ...road, [type]: [{ lane: 1, distance: 230 }] };
			expect(opponentInput(car, brain("balanced"), [car], rewards)?.steer).toBe(
				1,
			);
			expect(
				opponentInput(car, brain("balanced"), [car], {
					...rewards,
					gates: [{ lane: 1, distance: 235 }],
				})?.steer,
			).toBe(0);
			expect(
				opponentInput(car, brain("balanced"), [car, carAt(212, 1)], rewards)
					?.steer,
			).toBe(0);
		}
	});
	it("exposes differences in spending and holding a defended line without cheating the physics", () => {
		const car = carAt(200);
		car.charges = 1;
		expect(opponentInput(car, brain("aggressive"), [car], road)?.boost).toBe(
			true,
		);
		expect(opponentInput(car, brain("defensive"), [car], road)?.boost).toBe(
			false,
		);
		const contest = carAt(186, 0, 36),
			bait = { ...road, pads: [{ distance: 223, lane: 1 }] };
		expect(
			opponentInput(car, brain("balanced"), [car, contest], bait)?.steer,
		).toBe(1);
		expect(
			opponentInput(car, brain("defensive"), [car, contest], bait)?.steer,
		).toBe(0);
		car.charges = 0;
		expect(opponentInput(car, brain("aggressive"), [car], road)?.boost).toBe(
			false,
		);
		car.charges = 3;
		car.impact = 0.6;
		expect(opponentInput(car, brain("aggressive"), [car], road)?.boost).toBe(
			false,
		);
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
			const decision = opponentInput(car, a, [car], road);
			expect(opponentInput(car, b, [car], road)).toEqual(decision);
			if (decision) reacted++;
			else missed++;
			expect(opponentInput(car, a, [car], road)).toBeNull();
		}
		expect(missed).toBeGreaterThan(2);
		expect(reacted).toBeGreaterThan(140);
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

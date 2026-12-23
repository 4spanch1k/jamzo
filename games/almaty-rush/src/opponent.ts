// A controller, not a second physics engine. Opponents can only request the
// same one-step steering and charge-consuming boost buttons as a human.
export type Profile = "aggressive" | "balanced" | "defensive";
type Point = { lane: number; distance: number };
type Traffic = { distance: number; x: number; lane: number; velocity: number };
type Driver = Traffic & {
	charges: number;
	turbo: number;
	impact: number;
	seconds: number;
};
export type OpponentCourse = {
	lapLength: number;
	finish: number;
	gates: readonly Point[];
	pads: readonly Point[];
	pickups: readonly Point[];
};
const traits = {
	aggressive: {
		reaction: 0.23,
		gap: 6.2,
		traffic: 1.16,
		pass: 1.24,
		reserve: 0,
		miss: 0.065,
	},
	balanced: {
		reaction: 0.29,
		gap: 7.5,
		traffic: 1.44,
		pass: 1,
		reserve: 1,
		miss: 0.046,
	},
	defensive: {
		reaction: 0.35,
		gap: 9,
		traffic: 1.72,
		pass: 0.8,
		reserve: 1,
		miss: 0.035,
	},
} as const;
export interface Brain {
	profile: Profile;
	seed: number;
	nextDecision: number;
}
const lanes = [-1, 0, 1] as const;
const bound = (n: number, lo: number, hi: number) =>
	Math.max(lo, Math.min(hi, n));

// 32-bit deterministic by construction; no wall clock or host Math.random.
// A delayed observation (not a fake loss of grip) provides occasional errors.
function sample(brain: Brain) {
	brain.seed = (Math.imul(brain.seed, 1664525) + 1013904223) >>> 0;
	return brain.seed / 0x100000000;
}
function nearest(
	points: readonly Point[],
	lane: number,
	d: number,
	horizon: number,
) {
	for (const p of points) {
		const ahead = p.distance - d;
		if (ahead > horizon) break;
		if (ahead > 0 && p.lane === lane) return ahead;
	}
	return Infinity;
}
export function opponentInput(
	car: Driver,
	brain: Brain,
	drivers: readonly Traffic[],
	course: OpponentCourse,
): { steer: -1 | 0 | 1; boost: boolean } | null {
	if (car.seconds < brain.nextDecision || car.distance >= course.finish)
		return null;
	const t = traits[brain.profile];
	const jitter = sample(brain);
	brain.nextDecision = car.seconds + t.reaction * (0.85 + 0.3 * jitter);
	if (sample(brain) < t.miss) {
		brain.nextDecision += t.reaction * 0.55;
		return null;
	}
	const sight = bound(car.velocity * 1.47, 32, 62);
	let best = car.lane,
		bestCost = Infinity,
		boostGap = 0;
	let usefulPass = false;
	for (const lane of lanes) {
		if (Math.abs(lane - car.lane) > 1) continue; // One real button press per decision.
		const changing = lane !== car.lane;
		let cost = Math.abs(car.x - lane) * 3 + (changing ? 2.5 : 0);
		const gate = nearest(course.gates, lane, car.distance, sight);
		const pad = nearest(course.pads, lane, car.distance, sight);
		const cube = nearest(course.pickups, lane, car.distance, sight);
		const near = (d: number) => Math.max(0, 1 - d / sight);
		// Don't turn at the last moment for an already unreachable item.
		const reach = Math.abs(car.x - lane) * car.velocity * 0.31;
		if (gate !== Infinity) cost += 6 + 49 * near(gate);
		if (pad > reach) cost -= (car.turbo > 0.7 ? 3 : 17) * near(pad);
		if (cube > reach) cost -= (car.charges < 3 ? 21 : 7) * near(cube);

		let clear = gate;
		for (const other of drivers) {
			if (other === car || other.distance >= course.finish) continue;
			const delta = other.distance - car.distance;
			const gap =
				delta - Math.round(delta / course.lapLength) * course.lapLength;
			if (Math.abs(gap) > 75) continue;
			const closing = car.velocity - other.velocity;
			const predicted = gap - 0.7 * closing;
			if (
				gap >= -2 &&
				gap < 38 &&
				closing > 0.7 &&
				Math.abs(other.x - car.x) < 1.55
			)
				usefulPass = true;
			if (
				!changing &&
				Math.abs(gap) < 4 &&
				Math.abs(other.x - car.x) > 0.38 &&
				Math.abs(other.x - car.x) < 0.85 &&
				brain.profile === "aggressive"
			)
				cost -= 5; // Hold a contested shoulder on the same line; contact is resolved by the solver, never injected.
			const inPath = Math.abs(other.x - lane) < 0.63;
			const entering = other.lane === lane && Math.abs(other.x - lane) < 1.05;
			if (!inPath && !entering) continue;
			if (
				changing &&
				(Math.abs(gap) < t.gap ||
					Math.abs(predicted) < t.gap ||
					gap * predicted < 0)
			) {
				cost += 140; // Don't cut across alongside or closing traffic even for a reward.
			}
			if (gap >= 0) {
				const margin = Math.min(gap, predicted);
				cost += Math.max(0, 22 - margin) * t.traffic;
				clear = Math.min(clear, Math.max(0, margin));
			} else if (!changing && gap < -t.gap && gap > -23 && closing < -1) {
				// Defend an occupied line, not a last-moment blocking swerve.
				cost -= brain.profile === "defensive" ? 4.5 : 1;
			}
		}
		if (cost < bestCost) {
			best = lane;
			bestCost = cost;
			boostGap = clear;
		}
	}
	const direction = Math.sign(best - car.lane) as -1 | 0 | 1;
	const committed = !direction && Math.abs(car.x - best) < 0.35;
	const lastStraight = course.finish - car.distance < 84;
	const refillSoon = nearest(course.pickups, best, car.distance, 65) < 65;
	const canSpend =
		car.charges > t.reserve || usefulPass || lastStraight || refillSoon;
	// Wait for the pass to open: never gain boost by a velocity write.
	return {
		steer: direction,
		boost:
			car.charges > 0 &&
			car.turbo <= 0 &&
			car.impact <= 0 &&
			committed &&
			canSpend &&
			boostGap > 32 / t.pass,
	};
}

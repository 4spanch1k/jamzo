import { touchedRecently } from "./vehicle-dynamics";
// Curated sustained high-curvature intervals of the production spline. Positive turn is
// rightward in the same road-relative coordinates as the steering rack. See spline test.
import { routeLength } from "./route";
export const driftCorners = [
	{ from: 65, to: 119, turn: 1 },
	{ from: 203, to: 228, turn: -1 },
	{ from: 320, to: 411, turn: -1 },
	{ from: 447, to: 471, turn: 1 },
	{ from: 937, to: 1018, turn: -1 },
] as const;
export function newDrift() {
	return { slipTarget: 0, active: false, entry: -1, key: -1, rewards: 0 };
}
export type Drift = ReturnType<typeof newDrift>;
type Car = {
	drift?: Drift;
	x: number;
	lane: number;
	sideSpeed: number;
	slipAngle: number;
	impact: number;
	recovery: number;
	seconds: number;
	distance: number;
	velocity: number;
	turbo: number;
	lastContact?: { seconds: number };
	contactSeen?: number[];
};
const approach = (v: number, t: number, step: number) =>
	v + Math.sign(t - v) * Math.min(Math.abs(t - v), step);
export const driftBonusSeconds = 0.32;
export function advanceDrift(car: Car, elapsed: number) {
	const d = car.drift;
	if (!d) return;
	const lap = Math.floor(car.distance / routeLength),
		m = car.distance - lap * routeLength;
	const i = driftCorners.findIndex((c) => m >= c.from && m < c.to);
	const bend = i < 0 ? null : driftCorners[i],
		key = lap * driftCorners.length + i;
	const clean =
		car.velocity >= 19 &&
		car.impact <= 0 &&
		car.recovery <= 0 &&
		(!car.lastContact || car.seconds - car.lastContact.seconds > 0.35) &&
		!touchedRecently(car, car.seconds, 0.35);
	// Need real lateral movement into the turn. A parked wheel at lock, external
	// shove with no lane request, or a player who never steers cannot initiate.
	if (
		bend &&
		clean &&
		!d.active &&
		d.key !== key &&
		m < bend.to - 8 &&
		(car.lane - car.x) * bend.turn > 0.14 &&
		car.sideSpeed * bend.turn > 0.45
	) {
		d.active = true;
		d.key = key;
		d.entry = car.seconds;
	}
	if (d.active && (!clean || i < 0 || d.key !== key)) {
		if (
			clean &&
			car.seconds - d.entry >= 0.38 &&
			Math.abs(car.slipAngle) <= 0.26
		) {
			d.rewards++;
			car.turbo = Math.min(1.87, car.turbo + driftBonusSeconds);
		}
		d.active = false;
	}
	const shape =
		d.active && bend ? Math.min(1, Math.max(0, (bend.to - m) / 8)) : 0;
	const target =
		bend && d.active
			? bend.turn *
				shape *
				(0.095 + Math.min(0.04, Math.max(0, car.velocity - 20) * 0.002))
			: 0;
	d.slipTarget = approach(
		d.slipTarget,
		target,
		(target === 0 ? 0.72 : 0.48) * elapsed,
	);
}

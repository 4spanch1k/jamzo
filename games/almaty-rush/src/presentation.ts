import type { Race } from "./race";

type Driver = Pick<
	Race,
	| "x"
	| "distance"
	| "velocity"
	| "sideSpeed"
	| "bodyYaw"
	| "yawRate"
	| "steerAngle"
	| "slipAngle"
	| "longAccel"
>;
function blendDriver<T extends Driver>(a: Driver, b: T, fraction: number): T {
	const mix = (v: number, w: number) => v + (w - v) * fraction;
	return {
		...b,
		x: mix(a.x, b.x),
		distance: mix(a.distance, b.distance),
		velocity: mix(a.velocity, b.velocity),
		sideSpeed: mix(a.sideSpeed, b.sideSpeed),
		bodyYaw: mix(a.bodyYaw, b.bodyYaw),
		yawRate: mix(a.yawRate, b.yawRate),
		steerAngle: mix(a.steerAngle, b.steerAngle),
		slipAngle: mix(a.slipAngle, b.slipAngle),
		longAccel: mix(a.longAccel, b.longAccel),
	};
}

// Never feed a display sample into the server, input, finish timing, or next physics tick.
export function interpolateRace(a: Race, b: Race, fraction: number): Race {
	if (fraction >= 1) return b;
	return {
		...blendDriver(a, b, fraction),
		seconds: a.seconds + (b.seconds - a.seconds) * fraction,
		rivals: b.rivals.map((bot, i) =>
			blendDriver(a.rivals[i] ?? bot, bot, fraction),
		),
	};
}

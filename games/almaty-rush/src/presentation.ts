import { impactSeconds, type Race } from "./race";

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
	| "hits"
	| "impact"
	| "lastBarrier"
	| "impactSide"
	| "barrierEntrySpeed"
	| "barrierHitAt"
>;
function blendDriver<T extends Driver>(
	a: Driver,
	b: T,
	fraction: number,
	seconds: number,
	start: number,
	end: number,
): T {
	const mix = (v: number, w: number) => v + (w - v) * fraction;
	// New authoritative packets can arrive before their displayed positions.
	// Do not fire FX or slow down a rival until the visible simulation clock
	// actually reaches its hit. Late joiners see only a still-active impact.
	const changed = b.hits > a.hits;
	const mark = changed && seconds < b.barrierHitAt ? a : b;
	let velocity = mix(a.velocity, b.velocity);
	if (changed) {
		if (seconds < b.barrierHitAt && b.barrierHitAt > start) {
			velocity =
				a.velocity +
				((b.barrierEntrySpeed - a.velocity) * (seconds - start)) /
					(b.barrierHitAt - start);
		} else if (end > b.barrierHitAt) {
			const exit = b.barrierEntrySpeed * 0.65;
			velocity =
				exit +
				((b.velocity - exit) * (seconds - b.barrierHitAt)) /
					(end - b.barrierHitAt);
		} else velocity = b.velocity;
	}
	return {
		...b,
		hits: mark.hits,
		lastBarrier: mark.lastBarrier,
		impactSide: mark.impactSide,
		barrierEntrySpeed: mark.barrierEntrySpeed,
		barrierHitAt: mark.barrierHitAt,
		impact: mark.hits
			? Math.max(
					0,
					Math.min(
						impactSeconds,
						impactSeconds - (seconds - mark.barrierHitAt),
					),
				)
			: 0,
		x: mix(a.x, b.x),
		distance: mix(a.distance, b.distance),
		velocity,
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
	const seconds = a.seconds + (b.seconds - a.seconds) * fraction;
	return {
		...blendDriver(a, b, fraction, seconds, a.seconds, b.seconds),
		seconds,
		rivals: b.rivals.map((bot, i) =>
			blendDriver(
				a.rivals[i] ?? bot,
				bot,
				fraction,
				seconds,
				a.seconds,
				b.seconds,
			),
		),
	};
}

import { interpolateRace } from "./presentation";
import { type Race, status, tick } from "./race";

// Keep the solo world's 60 Hz physics independent from the display's refresh rate.
export function soloClock(race: Race, startMs: number) {
	let origin = startMs,
		previous = startMs,
		frame = 0,
		fraction = 0;
	let prior: Race | null = null;
	return {
		advance(nowMs: number) {
			previous = Math.max(previous, nowMs);
			// Count from the origin, not from summed RAF deltas. At an exact second
			// 15, 30, 60 and 120 Hz hosts must agree which tick has completed.
			const target = (previous - origin) * 0.06;
			const limit = Math.floor(target + 1e-9);
			const steps = limit - frame;
			frame = limit;
			fraction = Math.max(0, target - limit);
			for (let i = 0; i < steps && status(race) === "racing"; i++) {
				if (i === steps - 1)
					prior = { ...race, rivals: race.rivals.map((bot) => ({ ...bot })) };
				tick(race);
			}
			return steps > 0;
		},
		sample(): Race {
			if (!prior || status(race) === "finished") return race;
			return interpolateRace(prior, race, fraction);
		},
		resume(nowMs: number) {
			origin += Math.max(0, nowMs - previous);
			previous = Math.max(previous, nowMs);
		},
	};
}

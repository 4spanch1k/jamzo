import { type Race, status, tick } from "./race";

// Keep the solo world's 60 Hz physics independent from the display's refresh rate.
export function soloClock(race: Race, startMs: number) {
	let previous = startMs,
		accumulated = 0;
	return {
		advance(nowMs: number) {
			accumulated += Math.max(0, nowMs - previous) * 60;
			previous = Math.max(previous, nowMs);
			const steps = Math.floor(accumulated / 1000);
			accumulated -= steps * 1000;
			for (let i = 0; i < steps && status(race) === "racing"; i++) tick(race);
			return steps > 0;
		},
		resume(nowMs: number) {
			previous = nowMs;
		},
	};
}

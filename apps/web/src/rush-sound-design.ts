import { impactFloor, type SurfaceContact } from "./rush-contact-feel";

// Original procedural sound palette; no recordings or remote playback dependencies.
export const motors = {
	blue: {
		pulses: 2,
		partials: [0, 0.85, 0.2, 0.4, 0.09, 0.16, 0.07],
		intake: 1.1,
	},
	red: {
		pulses: 3,
		partials: [0, 0.75, 0.47, 0.18, 0.26, 0.04, 0.1],
		intake: 0.9,
	},
	yellow: {
		pulses: 4,
		partials: [0, 1.0, 0.11, 0.19, 0.42, 0.11, 0.04],
		intake: 0.8,
	},
	green: {
		pulses: 2.5,
		partials: [0, 0.63, 0.47, 0.12, 0.11, 0.33, 0.14],
		intake: 1.25,
	},
} as const;
export type MotorTeam = keyof typeof motors;
export type Sounds = {
	distance: number;
	scrub: number;
	subject?: number;
	speed: number;
	turbo: number;
	hits: number;
	seconds: number;
	racing: boolean;
	team?: MotorTeam;
	pickupCount?: number;
	contact?: SurfaceContact & {
		id: string;
		kind: "side" | "rear" | "rail";
		strength: number;
		seconds: number;
	} | null;
	countdown?: number;
	finished?: boolean;
};
export type Cue =
	| "side"
	| "rear"
	| "rail"
	| "barrier"
	| "pickup"
	| "launch"
	| "finish"
	| "countdown"
	| "go";
export function newCues(before: Sounds | null, car: Sounds): Cue[] {
	const cue: Cue[] = [];
	const same =
		!!before && before.subject === car.subject && before.team === car.team;
	if (car.countdown && car.countdown !== before?.countdown && (!before || same))
		cue.push("countdown");
	if (!before || !same) return cue;
	if (
		(before.countdown || !before.racing) &&
		car.racing &&
		!before.finished &&
		car.seconds < 1
	)
		cue.push("go");
	if (!before.finished && car.finished && before.racing) cue.push("finish");
	const delta = car.seconds - before.seconds;
	if (!car.racing || !before.racing || delta <= 0 || delta > 0.8) return cue;
	if (car.hits > before.hits) cue.push("barrier");
	if (
		car.contact &&
		car.contact.id !== before.contact?.id &&
		car.contact.strength >= impactFloor &&
		Math.abs(car.seconds - car.contact.seconds) < 0.35
	)
		cue.push(car.contact.kind);
	if ((car.pickupCount ?? 0) > (before.pickupCount ?? 0)) cue.push("pickup");
	if (car.turbo > 0.12 && before.turbo <= 0) cue.push("launch");
	return cue;
}

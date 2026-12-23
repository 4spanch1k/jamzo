// Present only what the solver reports. The onset clock drives one-shot feedback;
// the most recent touching sample, not the onset, drives continuous metal rub.
export type SurfaceContact = {
	kind: string;
	seconds: number;
	strength: number;
	touchSeconds?: number;
	tangentSpeed?: number;
};
const unit = (x: number) => Math.min(1, Math.max(0, x));
export const impactFloor = 0.10;
export function scrapeLevel(contact: SurfaceContact | null | undefined, seconds: number) {
	if (!contact || contact.kind === "rear" || contact.touchSeconds === undefined) return 0;
	const age = seconds - contact.touchSeconds, duration = contact.touchSeconds - contact.seconds;
	if (age < -0.001 || age >= .15 || duration <= 0) return 0;
	return unit((contact.tangentSpeed ?? 0) / 6 - .07) * unit(duration / .10) * unit(1 - Math.max(0, age - .04) / .11);
}
// A shallow, non-oscillating bump for car contacts; regular suspension still
// handles the actual yaw and slip. No new kick on continued rubbing.
export function bodyNudge(contact: SurfaceContact | undefined, seconds: number) {
	if (!contact || contact.strength < impactFloor) return 0;
	const t = (seconds - contact.seconds) / .28;
	return t > 0 && t < 1 ? Math.sin(Math.PI*t)*(1-t)**2 * unit(contact.strength) : 0;
}

// Presentation only: trust server landing/height, including during reconnect.
type Outcome = "perfect" | "trim" | "miss";
export const landingReadMs = 2600;
export function towerFeedback(
	tower:
		| {
				active: boolean;
				floors: readonly unknown[];
				dropAt: number | null;
				last: { at: number; kind: Outcome } | null;
		  }
		| undefined,
	now: number,
	target: number,
) {
	const height = Math.max(0, (tower?.floors.length || 1) - 1);
	const progress = Math.min(1, height / Math.max(1, target));
	const age = tower?.last ? now - tower.last.at : -1;
	const cue = !tower?.active
		? "inactive"
		: tower.dropAt !== null
			? "dropping"
			: tower.last && age >= 0 && age < landingReadMs
				? tower.last.kind
				: "idle";
	return { cue, height, progress } as const;
}

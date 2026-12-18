// Keep the HTML HUD and photographic skyline at display resolution. Only the 3D
// backing buffer trades pixels for sustained frame time on weaker projectors.
export function renderQuality(baseRatio: number) {
	const tiers = [1, 0.83, 0.67];
	let tier = 0,
		samples = 0,
		elapsed = 0,
		fastWindows = 0,
		longGapStreak = 0;
	return (frameMs: number): number | undefined => {
		// A hidden tab or a single long suspension is not a GPU benchmark.
		if (frameMs <= 0 || !Number.isFinite(frameMs)) {
			samples = elapsed = fastWindows = longGapStreak = 0;
			return;
		}
		// One suspended frame must not lower quality. Repeated multi-second frames
		// on a visible software renderer are sustained load, not tab suspension.
		if (frameMs > 2000) {
			longGapStreak++;
			if (longGapStreak === 1) {
				fastWindows = 0;
				return;
			}
		} else longGapStreak = 0;
		samples++;
		elapsed += Math.min(frameMs, 200);
		if (elapsed < 950 || samples < 6) return;
		const mean = elapsed / samples;
		samples = elapsed = 0;
		fastWindows = mean < 19 ? fastWindows + 1 : 0;
		const next =
			mean > 36
				? Math.min(tier + 1, tiers.length - 1)
				: fastWindows >= 4
					? Math.max(0, tier - 1)
					: tier;
		if (next === tier) return;
		tier = next;
		fastWindows = 0;
		return baseRatio * tiers[tier];
	};
}

// Keep the HTML HUD and photographic skyline at display resolution. Only the 3D
// backing buffer trades pixels for sustained frame time on weaker projectors.
export function renderQuality(baseRatio: number) {
	const tiers = [1, 0.83, 0.67];
	let tier = 0,
		samples = 0,
		elapsed = 0,
		fastWindows = 0,
		slowWindows = 0,
		recoveryWindows = 8,
		probeAge = Infinity,
		severeFrames = 0;
	return (frameMs: number): number | undefined => {
		// A hidden tab or a single long suspension is not a GPU benchmark.
		if (frameMs <= 0 || !Number.isFinite(frameMs)) {
			samples = elapsed = fastWindows = slowWindows = severeFrames = 0;
			return;
		}
		// Do not spend an entire race accumulating average windows at 2–8 FPS.
		// Two consecutive very late frames distinguish sustained load from a hitch.
		severeFrames = frameMs >= 120 ? severeFrames + 1 : 0;
		if (severeFrames >= 2) {
			samples = elapsed = fastWindows = slowWindows = 0;
			const floor = tiers.length - 1;
			if (tier === floor) return;
			tier = floor;
			return baseRatio * tiers[tier];
		}
		if (frameMs > 2000) {
			fastWindows = 0;
			return;
		}
		samples++;
		elapsed += Math.min(frameMs, 50); // don't let an isolated GC/resume hitch set the tier
		if (elapsed < 950 || samples < 6) return;
		const mean = elapsed / samples;
		samples = elapsed = 0;
		probeAge++;
		fastWindows = mean < 17.5 ? fastWindows + 1 : 0;
		slowWindows = mean >= 19.5 ? slowWindows + 1 : 0;
		const next =
			mean > 36
				? Math.min(tier + 1, tiers.length - 1)
				: slowWindows >= 2 && tier === 0
					? 1 // preserve live shadows at ordinary 40–50 FPS; floor is for heavy overload
					: fastWindows >= recoveryWindows
					? Math.max(0, tier - 1)
					: tier;
		if (next === tier) return;
		if (next < tier) probeAge = 0;
		else if (probeAge <= 3) {
			// Fixed-refresh RAF can't tell whether a 60-Hz frame has GPU headroom.
			// An unsuccessful upward probe backs off rather than cycling during a race.
			recoveryWindows = Math.min(64, recoveryWindows * 2);
			probeAge = Infinity;
		}
		tier = next;
		fastWindows = slowWindows = 0;
		return baseRatio * tiers[tier];
	};
}

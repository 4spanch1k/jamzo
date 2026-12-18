// Scale only the 3D buffer; captions and controls remain at native resolution.
export function bombStageQuality(nativeScale: number) {
	let scale = nativeScale;
	let averageMs = 16.7;
	let slowMs = 0;
	let fastMs = 0;
	return (elapsed: number) => {
		// One debugger stall or backgrounded tab is not a performance sample.
		const frameMs = Math.min(100, elapsed);
		averageMs += (frameMs - averageMs) * 0.07;
		slowMs = averageMs > 21 ? slowMs + Math.min(250, elapsed) : 0;
		fastMs = averageMs < 17.5 ? fastMs + frameMs : 0;
		if (slowMs >= 650 || fastMs >= 4000) {
			scale =
				slowMs >= 650
					? Math.max(Math.min(0.72, nativeScale), scale * 0.86)
					: Math.min(nativeScale, scale * 1.08);
			slowMs = fastMs = 0;
		}
		return scale;
	};
}

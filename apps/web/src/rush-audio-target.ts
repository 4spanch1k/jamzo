// Repeating the same native exponential target does not change its curve.
// Only use for parameters with no future events; timed envelopes need cancellation.
export function audioTarget(param: AudioParam, smoothing: number) {
	let previous = NaN;
	let lastSmoothing = smoothing;
	return (value: number, at: number, slew = smoothing) => {
		const target = Math.fround(value); // AudioParam.setTargetAtTime takes a float.
		if (target === previous && slew === lastSmoothing) return;
		param.setTargetAtTime(target, at, slew);
		previous = target;
		lastSmoothing = slew;
	};
}

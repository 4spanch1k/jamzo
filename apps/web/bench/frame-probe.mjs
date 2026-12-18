// Installed by Playwright on the host test page only; never imported by the game.
export function installProbe() {
	let sample = null;
	let rafStamp = -1;
	let lastStamp = -1;
	const raf = window.requestAnimationFrame.bind(window);
	window.requestAnimationFrame = (callback) =>
		raf((t) => {
			rafStamp = t;
			try {
				callback(t);
			} finally {
				rafStamp = -1;
			}
		});

	// Count actual draw-submitting animation frames, not an independent rAF loop.
	const proto = WebGL2RenderingContext.prototype;
	for (const name of [
		"drawElements",
		"drawArrays",
		"drawElementsInstanced",
		"drawArraysInstanced",
	]) {
		const original = proto[name];
		proto[name] = function (...args) {
			if (
				sample &&
				this.canvas === sample.canvas &&
				rafStamp >= 0 &&
				rafStamp !== lastStamp
			) {
				lastStamp = rafStamp;
				const t = performance.now() - sample.started;
				sample.submits.push(t);
				const w = this.drawingBufferWidth,
					h = this.drawingBufferHeight;
				const prev = sample.buffers.at(-1);
				if (!prev || prev.w !== w || prev.h !== h)
					sample.buffers.push({ t, w, h });
			}
			return original.apply(this, args);
		};
	}
	document.addEventListener("visibilitychange", () => {
		if (sample) sample.hidden ||= document.hidden;
	});
	window.jamzoPerf = {
		start() {
			const canvas = document.querySelector(".stage canvas");
			const gl = canvas?.getContext("webgl2");
			if (!gl || gl.isContextLost())
				throw new Error("No active host WebGL2 context");
			const dbg = gl.getExtension("WEBGL_debug_renderer_info");
			const rect = canvas.getBoundingClientRect();
			lastStamp = -1;
			sample = {
				canvas,
				hidden: document.hidden,
				started: performance.now(),
				submits: [],
				buffers: [],
				renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null,
				rect: [rect.width, rect.height],
				dpr: devicePixelRatio,
				ua: navigator.userAgent,
			};
		},
		stop() {
			if (!sample) throw new Error("No sample");
			const { canvas, started, ...report } = sample;
			sample = null;
			return {
				...report,
				contextLost: canvas.getContext("webgl2").isContextLost(),
				durationMs: performance.now() - started,
			};
		},
	};
}

export function summarize(raw) {
	const round = (n) => Math.round(n * 100) / 100;
	const d = raw.submits.slice(1).map((v, i) => v - raw.submits[i]);
	const sorted = [...d].sort((a, b) => a - b);
	const quantile = (p) =>
		sorted.length ? round(sorted[Math.ceil(p * sorted.length) - 1]) : null;
	const first = raw.submits[0] ?? raw.durationMs;
	const tail = raw.durationMs - (raw.submits.at(-1) ?? 0);
	const gaps = raw.submits.length ? [first, ...d, tail] : [raw.durationMs];
	const lost = raw.submits.length
		? gaps.reduce((n, v) => n + Math.max(0, Math.round(v / (1000 / 60)) - 1), 0)
		: Math.round(raw.durationMs / (1000 / 60));
	const frameCount = raw.submits.length,
		fps = (1000 * frameCount) / raw.durationMs;
	const missedPercent = (100 * lost) / Math.max(1, frameCount + lost);
	return {
		frames: frameCount,
		fps: round(fps),
		p50: quantile(0.5),
		p95: quantile(0.95),
		p99: quantile(0.99),
		worstGapMs: round(Math.max(...gaps)),
		overBudget17ms: d.filter((v) => v > 17).length,
		estimatedMissed60HzSlots: lost,
		estimatedMissedPercent: round(missedPercent),
		pacePass:
			frameCount > 1 &&
			fps >= 59 &&
			quantile(0.95) <= 18 &&
			quantile(0.99) <= 25 &&
			Math.max(...gaps) <= 50 &&
			missedPercent <= 1,
	};
}

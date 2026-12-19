// Installed by Playwright on the host test page only; never imported by the game.
export function installProbe() {
	let sample = null;
	let rafStamp = -1;
	let lastStamp = -1;
	let activeFrame = null;
	let observer;
	let longTasks;
	let timerExt;
	let gl;
	const raf = window.requestAnimationFrame.bind(window);
	window.requestAnimationFrame = (callback) =>
		raf((t) => {
			rafStamp = t;
			const callbackStart = sample?.profile ? performance.now() : 0;
			try {
				callback(t);
			} finally {
				if (activeFrame) {
					activeFrame.cpu += performance.now() - callbackStart;
					if (activeFrame.queryActive) {
						gl.endQuery(timerExt.TIME_ELAPSED_EXT);
						activeFrame.queryActive = false;
					}
					activeFrame = null;
				}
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
			if (sample && this.canvas === sample.canvas && rafStamp >= 0) {
				if (lastStamp !== rafStamp) {
					lastStamp = rafStamp;
					const t = performance.now() - sample.started;
					sample.submits.push(t);
					const w = this.drawingBufferWidth,
						h = this.drawingBufferHeight;
					const prev = sample.buffers.at(-1);
					if (!prev || prev.w !== w || prev.h !== h)
						sample.buffers.push({ t, w, h });
					if (sample.profile) {
						const frame = { calls: 0, tris: 0, cpu: 0 };
						sample.frames.push(frame);
						// Scope one out of 16 frames, from first draw until callback returns.
						// No query result, metadata read or GPU wait in the measured window.
						if (
							timerExt &&
							sample.frames.length % 16 === 1 &&
							sample.queries.length < 96
						) {
							const query = gl.createQuery();
							if (query) {
								gl.beginQuery(timerExt.TIME_ELAPSED_EXT, query);
								frame.queryActive = true;
								sample.queries.push({ index: sample.frames.length - 1, query });
							}
						}
					}
				}
				if (sample.profile) {
					activeFrame = sample.frames.at(-1);
					activeFrame.calls++;
					const count = name.startsWith("drawElements") ? args[1] : args[2];
					const instances = name.endsWith("Instanced") ? args.at(-1) : 1;
					if (args[0] === 4)
						activeFrame.tris += Math.floor(count / 3) * instances;
					if (args[0] === 5 || args[0] === 6)
						activeFrame.tris += Math.max(0, count - 2) * instances;
				}
			}
			return original.apply(this, args);
		};
	}
	document.addEventListener("visibilitychange", () => {
		if (sample) sample.hidden ||= document.hidden;
	});
	window.jamzoPerf = {
		prepareProfile() {
			gl = document.querySelector(".stage canvas")?.getContext("webgl2");
			if (!gl) throw new Error("Cannot profile without WebGL2");
			timerExt = gl.getExtension("EXT_disjoint_timer_query_webgl2");
			if (PerformanceObserver.supportedEntryTypes.includes("longtask")) {
				longTasks = [];
				observer = new PerformanceObserver((list) =>
					longTasks.push(...list.getEntries()),
				);
				observer.observe({ type: "longtask" });
			}
		},
		start(profile = false) {
			const canvas = document.querySelector(".stage canvas");
			const gl = canvas?.getContext("webgl2");
			if (!gl || gl.isContextLost())
				throw new Error("No active host WebGL2 context");

			const rect = canvas.getBoundingClientRect();
			lastStamp = -1;
			sample = {
				canvas,
				hidden: document.hidden,
				profile,
				frames: [],
				queries: [],
				submits: [],
				buffers: [],

				rect: [rect.width, rect.height],
				dpr: devicePixelRatio,
				ua: navigator.userAgent,
				started: performance.now(),
			};
		},
		stop() {
			if (!sample) throw new Error("No sample");
			const ended = performance.now();
			const { canvas, started, profile, frames, queries, ...report } = sample;
			sample = null;
			const ctx = canvas.getContext("webgl2");
			const dbg = ctx.getExtension("WEBGL_debug_renderer_info");
			const renderer = dbg
				? ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
				: null;
			const detail = profile
				? {
						frames,
						gpuSamplesMs: [],
						gpuStatus: timerExt ? "supported" : "unsupported",
						longTasks: null,
					}
				: null;
			if (observer) {
				longTasks.push(...observer.takeRecords());
				observer.disconnect();
				detail.longTasks = longTasks
					.filter(
						(e) => e.startTime < ended && e.startTime + e.duration > started,
					)
					.map((e) => ({
						startMs: Math.max(0, e.startTime - started),
						durationMs:
							Math.min(ended, e.startTime + e.duration) -
							Math.max(started, e.startTime),
					}));
			}
			if (detail && timerExt) {
				const disjoint = ctx.getParameter(timerExt.GPU_DISJOINT_EXT);
				if (disjoint) detail.gpuStatus = "disjoint";
				for (const { index, query } of queries) {
					if (
						!disjoint &&
						ctx.getQueryParameter(query, ctx.QUERY_RESULT_AVAILABLE)
					) {
						detail.gpuSamplesMs.push({
							frame: index,
							ms: ctx.getQueryParameter(query, ctx.QUERY_RESULT) / 1e6,
						});
					}
					ctx.deleteQuery(query);
				}
			}
			return {
				...(detail && { detail }),
				renderer,
				...report,
				contextLost: ctx.isContextLost(),
				durationMs: ended - started,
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

export function profileSummary(detail) {
	const distribution = (values) => {
		if (!values?.length) return null;
		const sorted = [...values].sort((a, b) => a - b);
		const at = (p) =>
			Math.round(sorted[Math.ceil(sorted.length * p) - 1] * 100) / 100;
		return {
			samples: sorted.length,
			p50: at(0.5),
			p95: at(0.95),
			p99: at(0.99),
			max: at(1),
		};
	};
	return {
		drawCalls: distribution(detail.frames.map((f) => f.calls)),
		submittedTriangles: distribution(detail.frames.map((f) => f.tris)),
		renderCallbackCpuMs: distribution(detail.frames.map((f) => f.cpu)),
		sampledGpuDrawMs: distribution(detail.gpuSamplesMs.map((f) => f.ms)),
		longTasks:
			detail.longTasks === null
				? null
				: {
						count: detail.longTasks.length,
						durationsMs: distribution(
							detail.longTasks.map((t) => t.durationMs),
						),
					},
	};
}

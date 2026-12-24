export const features = [
	"shadows",
	"glass",
	"reflections",
	"vegetation",
	"buildings",
	"vehicleDetails",
	"postprocessing",
	"roadMaterials",
];
export const median = (values) => percentile(values, 0.5);
function percentile(values, q) {
	const v = values.filter(Number.isFinite).sort((a, b) => a - b);
	if (!v.length) return null;
	const p = (v.length - 1) * q,
		i = Math.floor(p);
	return v[i] + (v[Math.ceil(p)] - v[i]) * (p - i);
}

export function displaySize(systemProfiler) {
	const screens = (systemProfiler.SPDisplaysDataType ?? []).flatMap(
		(gpu) => gpu.spdisplays_ndrvs ?? [],
	);
	const main =
		screens.find((display) => display.spdisplays_main === "spdisplays_yes") ??
		(screens.length === 1 ? screens[0] : null);
	// Newer macOS reports three different sizes: panel, compositor backing and scaled UI.
	// A desktop mode containing a refresh rate or paired backing size isn't proof of native pixels.
	const legacy = main?._spdisplays_resolution ?? main?.spdisplays_resolution;
	const panel = main?.spdisplays_pixelresolution ?? main?._spdisplays_pixelresolution;
	const ambiguousLegacy = /@|looks like/i.test(legacy ?? "") || (main?._spdisplays_pixels && !/retina/i.test(legacy ?? ""));
	const field = panel ?? (ambiguousLegacy ? undefined : legacy);
	const match = typeof field === "string" && /([0-9]+)[ ]*[x×][ ]*([0-9]+)/i.exec(field);
	if (!match)
		throw Error(
			"Cannot identify the main panel’s native pixel dimensions from system_profiler SPDisplaysDataType. Choose --modes=720p,1080p instead.",
		);
	return {
		width: Number(match[1]),
		height: Number(match[2]),
		source: "macOS primary display / system_profiler",
		raw: field,
	};
}

export function rendererClass(renderer, status) {
	if (
		!renderer ||
		/^(unknown|unavailable|masked|webkit webgl)$/i.test(renderer)
	)
		return "unknown";
	if (
		/swiftshader|llvmpipe|lavapipe|software|softpipe|\bwarp\b|basic render/i.test(
			renderer,
		)
	)
		return "software";
	if (/software|unavailable|disabled/i.test(status ?? "")) return "software";
	return /apple|nvidia|radeon|geforce|intel|adreno|mali|amd|powervr/i.test(
		renderer,
	) && /^enabled/i.test(status ?? "")
		? "hardware"
		: "unknown";
}

// Stable Fisher–Yates shuffle varies measurement order between blocks; never changes the replay seed.
export function ordered(list, seed) {
	const items = list.slice();
	let s = seed >>> 0;
	for (let i = items.length - 1; i > 0; i--) {
		s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
		const j = Math.floor((s / 0x100000000) * (i + 1));
		[items[i], items[j]] = [items[j], items[i]];
	}
	return items;
}

export function validate(r, options) {
	const {
		width,
		height,
		off,
		frames,
		fingerprint,
		allowSoftware,
		webgl2Status,
	} = options;
	if (!r || r.schema !== 1 || r.valid !== true || r.errors?.length)
		throw Error("Invalid replay: " + JSON.stringify(r?.errors));
	if (!r.adaptiveDisabled || r.hidden || r.contextLost)
		throw Error(
			"Adaptive resolution, hidden tab or lost WebGL context invalidates this trial.",
		);
	if (
		!Array.isArray(r.buffers) ||
		!r.buffers.length ||
		[r.drawingBuffer, ...r.buffers].some(
			(size) => size[0] !== width || size[1] !== height,
		)
	)
		throw Error(
			"Drawing buffer must remain " +
				width +
				"×" +
				height +
				" throughout: " +
				JSON.stringify(r.buffers),
		);
	if (
		!Array.isArray(r.css) ||
		r.dpr <= 0 ||
		!Number.isFinite(r.dpr) ||
		Math.round(r.css[0] * r.dpr) !== width ||
		Math.round(r.css[1] * r.dpr) !== height ||
		r.canvas?.[0] !== width ||
		r.canvas?.[1] !== height
	)
		throw Error("CSS × DPR, canvas and drawing buffer disagree.");
	if (
		!r.replayFingerprint ||
		(fingerprint && fingerprint !== r.replayFingerprint)
	)
		throw Error("Replay or camera fingerprint mismatch.");
	for (const feature of features)
		if (r.features?.[feature] !== !off.includes(feature))
			throw Error("Feature switch mismatch: " + feature);
	const kind = rendererClass(r.renderer, webgl2Status);
	if (kind !== "hardware" && !(allowSoftware && kind === "software"))
		throw Error(
			"Hardware WebGL2 not verified: " +
				r.renderer +
				" (" +
				webgl2Status +
				"). Enable Chrome graphics acceleration. Software is only permitted explicitly via --software.",
		);
	if (
		r.samples?.length !== frames ||
		r.samples.some(
			(f) =>
				!(f.frameMs > 0 && Number.isFinite(f.frameMs)) ||
				!Number.isFinite(f.cpuMs) ||
				f.cpuMs < 0 ||
				!Number.isInteger(f.calls) ||
				f.calls < 1 ||
				!Number.isInteger(f.triangles) ||
				f.triangles < 1 ||
				(f.gpuMs !== null && (!Number.isFinite(f.gpuMs) || f.gpuMs < 0)),
		)
	)
		throw Error("Missing or invalid frame samples.");
	return kind;
}

export function summary(samples) {
	const frame = samples.map((f) => f.frameMs);
	const meanMs = frame.reduce((a, b) => a + b, 0) / frame.length;
	return {
		fps: 1000 / meanMs,
		meanMs,
		stdMs: Math.sqrt(
			frame.reduce((a, n) => a + (n - meanMs) ** 2, 0) / frame.length,
		),
		p50: median(frame),
		p95: percentile(frame, 0.95),
		p99: percentile(frame, 0.99),
		maxMs: Math.max(...frame),
		cpu: median(samples.map((f) => f.cpuMs)),
		gpu: median(samples.map((f) => f.gpuMs)),
		gpuSamples: samples.filter((f) => f.gpuMs !== null).length,
		calls: median(samples.map((f) => f.calls)),
		triangles: median(samples.map((f) => f.triangles)),
	};
}

// Compare within each randomized repetition before aggregating; do not add single-effect savings.
export function costs(rows, switches) {
	const single = rows.filter((t) => t.stage === "singles");
	return switches
		.map((feature) => {
			const values = single
				.filter((t) => t.off.length === 1 && t.off[0] === feature)
				.map((t) => {
					const base = single.find(
						(x) => !x.off.length && x.repeat === t.repeat,
					);
					return base ? base.stats.meanMs - t.stats.meanMs : null;
				})
				.filter(Number.isFinite);
			return { feature, savedMs: median(values), pairedMs: values };
		})
		.filter((x) => x.pairedMs.length)
		.sort((a, b) => b.savedMs - a.savedMs);
}

export function interaction(rows, pair) {
	const blocks = rows.filter((r) => r.stage === "interaction");
	const values = blocks
		.filter((r) => !r.off.length)
		.map((base) => {
			const ms = (off) =>
				blocks.find(
					(r) => r.repeat === base.repeat && r.off.join(",") === off.join(","),
				)?.stats.meanMs;
			return base.stats.meanMs - ms([pair[0]]) - ms([pair[1]]) + ms(pair);
		})
		.filter(Number.isFinite);
	return { pair, interactionMs: median(values), pairedMs: values };
}

const esc = (s) =>
	String(s).replace(
		/[&<>"']/g,
		(c) =>
			({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
				c
			],
	);
const num = (v) => (Number.isFinite(v) ? v.toFixed(2) : "—");
export function html(report) {
	const rows = report.trials
		.map(
			(t) =>
				`<tr><td>${esc(t.mode)}</td><td>${esc(t.stage)} #${t.repeat}</td><td>${esc(t.off.join(" + ") || "all on")}</td><td>${num(t.stats.fps)}</td><td>${num(t.stats.meanMs)} ± ${num(t.stats.stdMs)}</td><td>${num(t.stats.p50)} / ${num(t.stats.p95)} / ${num(t.stats.p99)}</td><td>${num(t.stats.cpu)} / ${num(t.stats.gpu)} (${t.stats.gpuSamples})</td><td>${t.stats.calls} / ${t.stats.triangles}</td><td>${t.png ? `<a href="${esc(t.png)}">PNG</a>` : ""}</td></tr>`,
		)
		.join("");
	const groups = Object.entries(report.resolutions)
		.map(
			([mode, r]) =>
				`<section><h2>${esc(mode)} · ${r.width} × ${r.height}</h2><p>${esc(r.source)}</p><table><tr><th>Disabled</th><th>Saved frame time (median paired ms)</th><th>Each repeat, ms</th></tr>${(r.costs || []).map((c) => `<tr><td>${esc(c.feature)}</td><td>${num(c.savedMs)}</td><td>${c.pairedMs.map(num).join(", ")}</td></tr>`).join("")}</table>${r.interaction ? `<p>Interaction (${esc(r.interaction.pair.join(" × "))}): ${num(r.interaction.interactionMs)} ms. Blocks: ${r.interaction.pairedMs.map(num).join(", ")}.</p>` : ""}</section>`,
		)
		.join("");
	const traces = report.cpuTraces
		.map(
			(t) =>
				`<li>${esc(t.mode)}: ${num(t.sampledMs)} ms sampled; main-thread GC ${num(t.gc.unionMs)} ms (${t.gc.count} events); JS ${num(t.script.unionMs)} ms; <a href="${esc(t.file)}">timed events</a>.</li>`,
		)
		.join("");
	return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Almaty Rush · performance</title><style>body{font:15px system-ui;background:#0c1421;color:#e8edf3;max-width:1180px;margin:3rem auto;padding:0 1rem}a{color:#8cddff}section{margin:2rem 0}table{border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:.85rem}th,td{text-align:left;padding:.5rem;border-bottom:1px solid #384352}td{white-space:nowrap}small,p{max-width:85ch;line-height:1.55}code{color:#a3e3ca}.warn{color:#ffc887}</style><h1>Almaty Rush · performance</h1><p class="warn">${esc(report.status)} · ${esc(report.rendererKind ?? "not yet verified")} · ${esc(report.renderer ?? "unknown")}</p><p>Commit <code>${esc(report.revision)}</code> · ${esc(report.browser ?? "browser not started")} · ${esc(report.os)} · <a href="results.json">Raw JSON</a></p><p>Frame time measures rAF-paced completed render throughput, with at most two frames in flight and the GPU drained before and after; not physical display presentation. CPU is wall-clock time in the game render callback, not whole-machine utilization; GPU is sampled disjoint timer time when available. Dashes mean unavailable, not zero. Each ranking compares full quality with one feature disabled in the same block. Negative savings can arise from noise or pacing; interaction = on − A-off − B-off + both-off. No graphics features are disabled in the shipping game by this benchmark.</p>${report.error ? `<p class="warn">${esc(report.error)}</p>` : ""}${groups}${traces ? `<h2>Independent CPU trace</h2><p>Separate full-quality replay, excluded from performance rankings. GC and script times may overlap.</p><ul>${traces}</ul>` : ""}<h2>Trials</h2><div style="overflow:auto"><table><tr><th>Mode</th><th>Block</th><th>Disabled</th><th>FPS</th><th>Mean ± SD ms</th><th>p50 / p95 / p99</th><th>CPU / GPU ms (n)</th><th>Calls / triangles</th><th>Image</th></tr>${rows}</table></div></html>`;
}

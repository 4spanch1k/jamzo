import { test } from "vitest";
import assert from "node:assert/strict";
import { summarize } from "./frame-probe.mjs";

test("60 draw-submitting frames in 1 second is a 60 Hz pace pass", () => {
	const result = summarize({
		durationMs: 1000,
		submits: Array.from({ length: 60 }, (_, i) => ((i + 1) * 1000) / 60),
	});
	assert.equal(result.fps, 60);
	assert.equal(result.pacePass, true);
	assert.equal(result.estimatedMissed60HzSlots, 0);
});
test("30 rendered frames over 1 second do not pass", () => {
	const result = summarize({
		durationMs: 1000,
		submits: Array.from({ length: 30 }, (_, i) => ((i + 1) * 1000) / 30),
	});
	assert.equal(result.estimatedMissed60HzSlots, 30);
	assert.equal(result.pacePass, false);
});
test("lost rendering at the end cannot pass with smooth early intervals", () => {
	const r = summarize({ durationMs: 1000, submits: [16.7, 33.4, 50.1] });
	assert.equal(r.fps, 3);
	assert.equal(r.worstGapMs, 949.9);
	assert.equal(r.pacePass, false);
	const empty = summarize({ durationMs: 1000, submits: [] });
	assert.equal(empty.p50, null);
	assert.equal(empty.estimatedMissed60HzSlots, 60);
	assert.equal(empty.pacePass, false);
});

test("the probe counts real draw geometry and excludes renderer identification from timing", async () => {
	const { runInNewContext } = await import("node:vm");
	const { installProbe, profileSummary } = await import("./frame-probe.mjs");
	let clock = 0,
		metadataReads = 0;
	class GL {
		drawingBufferWidth = 1920;
		drawingBufferHeight = 1080;
		drawElements() {
			clock++;
		}
		drawArrays() {
			clock++;
		}
		drawElementsInstanced() {
			clock++;
		}
		drawArraysInstanced() {
			clock++;
		}
		isContextLost() {
			return false;
		}
		getExtension(name) {
			return name === "WEBGL_debug_renderer_info"
				? { UNMASKED_RENDERER_WEBGL: 99 }
				: null;
		}
		getParameter() {
			metadataReads++;
			clock += 2400;
			return "test-renderer";
		}
	}
	const ctx = new GL();
	const canvas = {
		getContext: () => ctx,
		getBoundingClientRect: () => ({ width: 1920, height: 1080 }),
	};
	ctx.canvas = canvas;
	let callback;
	const win = {
		requestAnimationFrame: (fn) => {
			callback = fn;
		},
	};
	runInNewContext(`(${installProbe.toString()})()`, {
		window: win,
		WebGL2RenderingContext: GL,
		document: {
			querySelector: () => canvas,
			addEventListener() {},
			hidden: false,
		},
		navigator: { userAgent: "bench-test" },
		devicePixelRatio: 1,
		PerformanceObserver: { supportedEntryTypes: [] },
		performance: { now: () => clock },
	});
	win.jamzoPerf.prepareProfile();
	win.jamzoPerf.start(true);
	clock = 2;
	win.requestAnimationFrame(() => {
		ctx.drawElements(4, 12, 0, 0);
		ctx.drawElementsInstanced(4, 9, 0, 0, 8);
		ctx.drawArraysInstanced(5, 0, 6, 3);
		ctx.drawArrays(1, 0, 22); // lines are calls but not triangles
	});
	callback(2);
	assert.equal(metadataReads, 0);
	clock = 12;
	const raw = win.jamzoPerf.stop();
	assert.equal(raw.durationMs, 12);
	assert.equal(metadataReads, 1);
	assert.equal(raw.submits.length, 1);
	const result = profileSummary(raw.detail);
	assert.equal(result.drawCalls.p50, 4);
	assert.equal(result.submittedTriangles.max, 40);
	assert.equal(result.renderCallbackCpuMs.max, 4);
	assert.equal(result.longTasks, null);
	assert.equal(result.sampledGpuDrawMs, null);
});

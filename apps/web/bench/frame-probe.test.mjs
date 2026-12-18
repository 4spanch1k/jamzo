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

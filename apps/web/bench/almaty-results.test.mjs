import { test } from "vitest";
import assert from "node:assert/strict";
import {
	features,
	displaySize,
	ordered,
	validate,
	summary,
	costs,
	interaction,
	rendererClass,
} from "./almaty-results.mjs";

test("macOS primary native resolution is not the HiDPI UI mode or second display", () => {
	const displays = {
		SPDisplaysDataType: [
			{
				spdisplays_ndrvs: [
					{ _spdisplays_resolution: "1920 x 1080" },
					{
						spdisplays_main: "spdisplays_yes",
						_spdisplays_resolution: "2560 x 1664 Retina",
						_spdisplays_pixels: "1470 x 956",
					},
				],
			},
		],
	};
	const retina = {
		spdisplays_main: "spdisplays_yes",
		_spdisplays_pixels: "2940 x 1912",
		_spdisplays_resolution: "1470 x 956 @ 60.00Hz",
		spdisplays_pixelresolution: "spdisplays_2560x1664Retina",
	};
	const profile = { SPDisplaysDataType: [{ spdisplays_ndrvs: [retina] }] };
	assert.deepEqual([displaySize(profile).width, displaySize(profile).height], [2560, 1664]);
	delete retina.spdisplays_pixelresolution;
	assert.throws(() => displaySize(profile), /native pixel/);
	assert.equal(displaySize(displays).width, 2560);
	assert.equal(displaySize(displays).height, 1664);
	delete displays.SPDisplaysDataType[0].spdisplays_ndrvs[1].spdisplays_main;
	assert.throws(() => displaySize(displays), /native pixel/);
});
test("requires verified WebGL2 renderer; software or masked never passes as hardware", () => {
	assert.equal(
		rendererClass("ANGLE (Apple, Apple M3, Metal)", "enabled"),
		"hardware",
	);
	assert.equal(
		rendererClass("ANGLE (Google, SwiftShader Device)", "enabled"),
		"software",
	);
	assert.equal(rendererClass("WebKit WebGL", "enabled"), "unknown");
	assert.notEqual(rendererClass("ANGLE (Apple, Metal)", undefined), "hardware");
});
test("replay rejects similarity based only on screenshot dimensions", () => {
	const r = {
		schema: 1,
		valid: true,
		errors: [],
		adaptiveDisabled: true,
		dpr: 2,
		css: [960, 540],
		canvas: [1920, 1080],
		drawingBuffer: [1920, 1080],
		buffers: [[1920, 1080]],
		replayFingerprint: "pose1",
		features: Object.fromEntries(features.map((f) => [f, true])),
		renderer: "Apple M3",
		samples: [
			{ frameMs: 17, cpuMs: 2, calls: 92, triangles: 1024, gpuMs: null },
		],
	};
	const opts = {
		width: 1920,
		height: 1080,
		off: [],
		frames: 1,
		fingerprint: "pose1",
		webgl2Status: "enabled",
	};
	assert.equal(validate(r, opts), "hardware");
	assert.throws(
		() =>
			validate(
				{
					...r,
					buffers: [
						[1920, 1080],
						[1286, 723],
					],
				},
				opts,
			),
		/Drawing buffer/,
	);
	assert.throws(() => validate({ ...r, css: [960, 450] }, opts), /disagree/);
	assert.throws(
		() => validate({ ...r, replayFingerprint: "pose2" }, opts),
		/fingerprint/,
	);
	assert.throws(
		() => validate(r, { ...opts, off: ["glass"] }),
		/switch mismatch/,
	);
	assert.throws(
		() => validate({ ...r, renderer: "SwiftShader" }, opts),
		/not verified/,
	);
	assert.equal(
		validate(
			{ ...r, renderer: "SwiftShader" },
			{ ...opts, allowSoftware: true },
		),
		"software",
	);
});
test("paired effects and factorial subtract actual matched repetitions", () => {
	const row = (stage, repeat, off, meanMs) => ({
		stage,
		repeat,
		off,
		stats: { meanMs },
	});
	const singles = [
		row("singles", 1, [], 20),
		row("singles", 1, ["glass"], 12),
		row("singles", 2, ["glass"], 24),
		row("singles", 2, [], 30),
	];
	assert.deepEqual(costs(singles, ["glass"]), [
		{ feature: "glass", savedMs: 7, pairedMs: [8, 6] },
	]);
	const slots = [[], ["glass"], ["shadows"], ["glass", "shadows"]].map(
		(off, i) => row("interaction", 1, off, [20, 12, 15, 10][i]),
	);
	assert.equal(interaction(slots, ["glass", "shadows"]).interactionMs, 3);
});
test("FPS uses elapsed time; unavailable GPU does not become zero; sweeps repeat", () => {
	const samples = [10, 30].map((frameMs) => ({
		frameMs,
		cpuMs: 1,
		gpuMs: null,
		calls: 3,
		triangles: 4,
	}));
	const s = summary(samples);
	assert.equal(s.fps, 50);
	assert.equal(s.stdMs, 10);
	assert.equal(s.gpu, null);
	assert.equal(s.gpuSamples, 0);
	assert.deepEqual(ordered(features, 5), ordered(features, 5));
	assert.notDeepEqual(ordered(features, 5), ordered(features, 6));
});

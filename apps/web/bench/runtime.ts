import {
	DefaultLoadingManager,
	type Object3D,
	type Scene,
	type Mesh,
	type InstancedMesh,
	type PerspectiveCamera,
	type WebGLRenderer,
} from "three";
import {
	rushDiagnosticComponents,
	rushDiagnosticEnabled,
} from "../src/rush-diagnostics";
import { createTape } from "./replay";

const manager = DefaultLoadingManager;
let loading = false,
	activity = 0;
const failures = new Set<string>();
manager.onStart = () => {
	loading = true;
	activity++;
};
manager.onLoad = () => {
	loading = false;
	activity++;
};
manager.onError = (url) => {
	failures.add(url);
};
type TapeStep = ReturnType<ReturnType<typeof createTape>>;
type Options = {
	fixedPoses?: TapeStep[];
	warmupFrames: number;
	sampleFrames: number;
	throughLap?: boolean;
};
interface Sample {
	contactParticles?: number;
	barrierFragments?: number;
	frameMs: number;
	cpuMs: number;
	gpuMs: number | null;
	calls: number;
	triangles: number;
}
interface Result {
	schema: 1;
	valid: boolean;
	errors: string[];
	drawingBuffer: number[];
	canvas: number[];
	css: number[];
	dpr: number;
	renderer: string;
	vendor: string;
	replayFingerprint: string;
	features: Record<string, boolean>;
	samples: Sample[];
	gpuStatus: string;
	buffers: number[][];
	adaptiveDisabled: true;
	replay: string;
	cpuDefinition: string;
	gpuDefinition: string;
	frameDefinition: string;
	endingMetres: number;
	textureCount: number;
	geometryCount: number;
	finalScene: ReturnType<typeof finalSceneCensus>;
}
declare global {
	interface Window {
		__almatyBenchmark?: { run: (options: Options) => Promise<Result> };
	}
}
// Inspect Three's actual last render list after timing, not a guessed frustum test.
function finalSceneCensus(renderer: WebGLRenderer, scene: Scene) {
	const list = renderer.renderLists.get(scene, 0);
	const submitted = [...list.opaque, ...list.transparent, ...list.transmissive];
	const draws = new Set(submitted.map(item => item.object.id));
	const materials = new Set(submitted.map(item => item.material.uuid));
	let meshes = 0, hierarchyVisibleMeshes = 0, listedMeshes = 0, listedInstances = 0;
	scene.traverse(object => { if ((object as Mesh).isMesh) meshes++; });
	scene.traverseVisible(object => {
		if (!(object as Mesh).isMesh) return;
		hierarchyVisibleMeshes++;
		if (!draws.has(object.id)) return;
		listedMeshes++;
		const instanced = object as InstancedMesh;
		if (instanced.isInstancedMesh) listedInstances += instanced.count;
	});
	return { meshes, hierarchyVisibleMeshes, listedMeshes, listedInstances, listedMaterials: materials.size,
		opaqueItems: list.opaque.length, transparentItems: list.transparent.length, transmissiveItems: list.transmissive.length };
}
type Timer = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export function createPerfReplay(
	renderer: WebGLRenderer,
	camera: PerspectiveCamera,
	scene: Scene,
) {
	const gl = renderer.getContext() as WebGL2RenderingContext;
	// Include shadow and nested passes, not just the last visible-color pass.
	renderer.info.autoReset = false;
	// Extension/identity queries can synchronize the GPU. Never issue an identity
	// query until after the last measured RAF. Allocate timer handles beforehand.
	const ext = gl.getExtension(
		"EXT_disjoint_timer_query_webgl2",
	) as Timer | null;
	const canvas = renderer.domElement,
		errors = new Set<string>();
	const buffers = new Set<string>();
	const inFlight: { sync: WebGLSync; issued: number }[] = [];
	function fail(message: string) {
		running = false;
		reject?.(Error(message));
	}
	function gpuQueueReady(drain: boolean) {
		while (inFlight.length && (drain || inFlight.length >= 2)) {
			const head = inFlight[0];
			const state = gl.clientWaitSync(head.sync, 0, 0);
			if (state === gl.WAIT_FAILED || performance.now() - head.issued > 60000) {
				fail("GPU completion fence failed or timed out");
				return false;
			}
			if (state === gl.TIMEOUT_EXPIRED) return false;
			gl.deleteSync(head.sync);
			inFlight.shift();
		}
		return true;
	}
	let running = false,
		used = false,
		disposed = false,
		frame = 0,
		warm = 0,
		total = 0,
		start = 0,
		priorStart = 0;
	// Existing instanced pools, counted after CPU submission; no new lights, draws or objects.
  let fxPools: (InstancedMesh | undefined)[] | undefined;
  let throughLap = false, pinnedPoses = false;
	let raceMetres = 0,
		priorHud = -Infinity,
		startActivity = 0;
	let tape: ReturnType<typeof createTape>;
	let resolve: ((result: Result) => void) | undefined,
		reject: ((error: Error) => void) | undefined;
	let poses: Float64Array;
	let queryHandles: (WebGLQuery | null)[] = [];
	let samples: Sample[] = [];
	const changedVisibility = () => {
		if (running && document.hidden) errors.add("Document hidden during trial");
	};
	const contextLost = () => {
		errors.add("WebGL context lost");
		if (running) reject?.(Error("WebGL context lost during trial"));
	};
	document.addEventListener("visibilitychange", changedVisibility);
	canvas.addEventListener("webglcontextlost", contextLost);
	async function finish() {
		running = false;
		let gpuStatus = ext ? "available" : "unsupported";
		if (ext && !gl.isContextLost() && queryHandles.every((q) => q !== null)) {
			// Poll asynchronously after the final interval, never gl.finish() or an
			// unavailable QUERY_RESULT in the timed run. A disjoint invalidates ALL GPU samples.
			const until = performance.now() + 5000;
			const last = queryHandles.at(-1)!;
			while (
				!gl.getQueryParameter(last, gl.QUERY_RESULT_AVAILABLE) &&
				performance.now() < until
			)
				await sleep(20);
			if (!gl.getQueryParameter(last, gl.QUERY_RESULT_AVAILABLE))
				gpuStatus = "unavailable-timeout";
			else if (gl.getParameter(ext.GPU_DISJOINT_EXT)) gpuStatus = "disjoint";
			else {
				for (let i = 0; i < queryHandles.length; i++) {
					const q = queryHandles[i]!;
					const ns = gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)
						? Number(gl.getQueryParameter(q, gl.QUERY_RESULT))
						: NaN;
					samples[i].gpuMs = Number.isFinite(ns) && ns > 0 ? ns / 1e6 : null;
				}
				if (samples.some((s) => s.gpuMs === null))
					gpuStatus = "partial-unavailable";
			}
		} else if (ext) gpuStatus = "unavailable";
		for (const q of queryHandles) if (q) gl.deleteQuery(q);
		if (gl.isContextLost()) errors.add("WebGL context lost");
		if (loading || activity !== startActivity || failures.size)
			errors.add("Asset loading changed/failed: " + [...failures].join(","));
		if (buffers.size !== 1) errors.add("Drawing buffer changed during trial");
		if (
			samples.some((s) => s.calls <= 0 || s.triangles <= 0 || !(s.frameMs > 0))
		)
			errors.add("Missing actual render or frame interval");
		let hash = 2166136261;
		// Non-security checksum of every submitted camera pose, lens and all four
		// car translations/orientations. Computed after timing, from preallocated storage.
		for (const x of new Uint8Array(poses.buffer))
			hash = Math.imul(hash ^ x, 16777619);
		const unmasked = gl.getExtension("WEBGL_debug_renderer_info");
		const rect = canvas.getBoundingClientRect();
		resolve?.({
			schema: 1,
			valid: !errors.size,
			errors: [...errors],
			drawingBuffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
			canvas: [canvas.width, canvas.height],
			css: [rect.width, rect.height],
			dpr: devicePixelRatio,
			renderer: String(
				gl.getParameter(unmasked?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
			),
			vendor: String(
				gl.getParameter(unmasked?.UNMASKED_VENDOR_WEBGL ?? gl.VENDOR),
			),
			replayFingerprint: (hash >>> 0).toString(16).padStart(8, "0"),
			features: Object.fromEntries(
				rushDiagnosticComponents.map((k) => [k, rushDiagnosticEnabled(k)]),
			),
			samples,
			gpuStatus,
			buffers: [...buffers].map((s) => s.split("x").map(Number)),
			adaptiveDisabled: true,
			replay: pinnedPoses ? "frozen-poses-from-disclosed-baseline-not-candidate-physics" : throughLap ? "solo-v2-first-lap-by-authoritative-distance" : "solo-v1-ticks-30..270",
			frameDefinition:
				"Completed-render throughput with at most two frames in flight; 0-timeout completion fences polled at RAF cadence. GPU drained before and after measured block. Not display presentation timestamps.",
			cpuDefinition:
				"Main-thread elapsed time: physics, camera, scene update, draw submission and markers; may include driver back-pressure. Not CPU busy time.",
			gpuDefinition:
				"EXT_disjoint_timer_query_webgl2 around WebGLRenderer.render only; null when unavailable. Not display/compositor time.",
			endingMetres: raceMetres,
			textureCount: renderer.info.memory.textures,
			geometryCount: renderer.info.memory.geometries,
			finalScene: finalSceneCensus(renderer, scene),
		});
	}
	const bridge = {
		async run({
			warmupFrames,
			sampleFrames,
			throughLap: lap = false,
			fixedPoses,
		}: Options) {
			throughLap = lap;
			if (used || disposed)
				throw Error("Each trial requires a fresh document/context");
			if (
				!Number.isInteger(warmupFrames) ||
				warmupFrames < 1 ||
				warmupFrames > 2400 ||
				!Number.isInteger(sampleFrames) ||
				sampleFrames < 2 ||
				sampleFrames > 3600
			)
				throw Error("Invalid warmup/sample frame count");
			used = true;
			const deadline = performance.now() + 30000;
			// A GLTF callback can start another texture after the manager first becomes idle.
			// Require two consecutive idle observations with a quiet interval before timing.
			let quietActivity = -1, quietSince = performance.now();
			while (performance.now() < deadline) {
				if (loading || activity !== quietActivity) {
					quietSince = performance.now(); quietActivity = activity;
				} else if (activity > 0 && performance.now()-quietSince >= 1600) break;
				await sleep(50);
			}
			if (
				loading ||
				!activity ||
				failures.size ||
				document.hidden ||
				gl.isContextLost()
			)
				throw Error("Assets/context/visibility not ready: " + [...failures]);
			startActivity = activity;
			warm = warmupFrames;
			total = warm + sampleFrames;
			poses = new Float64Array(sampleFrames * 36);
			samples = Array.from({ length: sampleFrames }, () => ({
				frameMs: 0,
				cpuMs: 0,
				gpuMs: null,
				calls: 0,
				triangles: 0,
			}));
			queryHandles = Array.from({ length: sampleFrames }, () =>
				ext ? gl.createQuery() : null,
			);
			if (ext) gl.getParameter(ext.GPU_DISJOINT_EXT);
			pinnedPoses = !!fixedPoses;
      if (fixedPoses && fixedPoses.length !== total) throw Error("Frozen tape length mismatch");
      tape = fixedPoses ? (i => fixedPoses[i]) : createTape(warm, sampleFrames, throughLap);
			return new Promise<Result>((ok, bad) => {
				resolve = ok;
				reject = bad;
				running = true;
			});
		},
	};
	window.__almatyBenchmark = bridge;
	return {
		begin() {
			if (!running) return;
			// Don't let a short SwiftShader trace masquerade as 60 FPS by queuing
			// work and stopping the wall clock while the GPU is still rendering it.
			if (!gpuQueueReady(frame === warm || frame === total)) return;
			if (frame === warm) performance.mark("almaty-sample-start");
			start = performance.now();
			if (frame > warm) samples[frame - warm - 1].frameMs = start - priorStart;
			if (frame === total) {
				performance.mark("almaty-sample-end");
				void finish().catch((e) => reject?.(e));
				return;
			}
			priorStart = start;
			const step = tape(frame);
			raceMetres = step.race.distance;
			if (step.now - priorHud >= 100) {
				priorHud = step.now;
				window.dispatchEvent(
					new CustomEvent("almaty-benchmark-hud", { detail: step.race }),
				);
			}
			return step;
		},
		draw(draw: () => void) {
			renderer.info.reset();
			const q = queryHandles[frame - warm];
			if (ext && q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
			try {
				draw();
			} finally {
				if (ext && q) gl.endQuery(ext.TIME_ELAPSED_EXT);
			}
		},
		end(cars: Object3D[]) {
			if (frame >= warm) {
				const row = samples[frame - warm];
        fxPools ??= ["rush-contact-bursts","rush-barrier-fragments"].map(name => scene.getObjectByName(name) as InstancedMesh | undefined);
        row.contactParticles = fxPools[0]?.visible ? fxPools[0].count : 0;
        row.barrierFragments = fxPools[1]?.visible ? fxPools[1].count : 0;
				row.cpuMs = performance.now() - start;
				row.calls = renderer.info.render.calls;
				row.triangles = renderer.info.render.triangles;
				buffers.add(gl.drawingBufferWidth + "x" + gl.drawingBufferHeight);
				let at = (frame - warm) * 36;
				const record = (o: Object3D) => {
					poses[at++] = o.position.x;
					poses[at++] = o.position.y;
					poses[at++] = o.position.z;
					poses[at++] = o.quaternion.x;
					poses[at++] = o.quaternion.y;
					poses[at++] = o.quaternion.z;
					poses[at++] = o.quaternion.w;
				};
				record(camera);
				poses[at++] = camera.fov;
				for (const car of cars) record(car);
			}
			const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
			if (!sync) {
				fail("Missing GPU completion fence");
				return;
			}
			inFlight.push({ sync, issued: performance.now() });
			gl.flush();
			frame++;
		},
		dispose() {
			disposed = true;
			running = false;
			reject?.(Error("Benchmark disposed"));
			for (const { sync } of inFlight) gl.deleteSync(sync);
			document.removeEventListener("visibilitychange", changedVisibility);
			canvas.removeEventListener("webglcontextlost", contextLost);
			if (window.__almatyBenchmark === bridge) delete window.__almatyBenchmark;
		},
	};
}

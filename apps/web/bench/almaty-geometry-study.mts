// CPU-only broad-phase study; no GL or timing data. Run: node --import tsx apps/web/bench/almaty-geometry-study.mts
import { readFile } from "node:fs/promises";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
	lapLength,
	startRace,
	tick,
} from "../../../games/almaty-rush/src/race";
import { createRaceCamera, cameraFov } from "../src/rush-camera";
import { circuit } from "../src/rush-circuit";
import { heroCitySites } from "../src/rush-hero-city";

const bytes = await readFile(
	new URL("../public/rush-art/hero-city.glb", import.meta.url),
);
const { scene } = await new GLTFLoader().parseAsync(
	Uint8Array.from(bytes).buffer,
	"",
);
scene.updateMatrixWorld(true);
function place(o: T.Object3D, meters: number, x: number, y: number) {
	const u = T.MathUtils.euclideanModulo(meters, lapLength) / lapLength;
	const p = circuit.getPointAt(u),
		d = circuit.getTangentAt(u);
	o.rotation.y = Math.atan2(-d.x, -d.z);
	o.position.set(
		p.x + Math.cos(o.rotation.y) * x,
		p.y + y,
		p.z - Math.sin(o.rotation.y) * x,
	);
}
type Batch = { bounds: T.Sphere; triangles: number };
function batches(sectorMetres: number, targeted = false) {
	const out: Batch[] = [];
	for (const model of scene.children) {
		model.traverse((part) => {
			if (!(part instanceof T.Mesh) || Array.isArray(part.material)) return;
			// Keep transparent panes in their original draw order for the targeted trial.
			const split =
				!targeted ||
				(part.material.name !== "Low iron shopfront" &&
					(model.name === "ArbatArcade" || model.name === "BronzeTerraces"));
			const groups = new Map<number, T.Matrix4[]>();
			for (const [name, meter, x, base, yaw, scale] of heroCitySites) {
				if (name !== model.name) continue;
				const id = split ? Math.floor(meter / sectorMetres) : 0;
				const matrices = groups.get(id) ?? [];
				groups.set(id, matrices);
				const o = new T.Object3D();
				place(o, meter, x, base);
				o.rotateY(yaw);
				o.scale.setScalar(scale);
				o.updateMatrix();
				matrices.push(o.matrix.multiply(part.matrixWorld));
			}
			for (const matrices of groups.values()) {
				const batch = new T.InstancedMesh(
					part.geometry,
					part.material,
					matrices.length,
				);
				for (const [i, m] of matrices.entries()) batch.setMatrixAt(i, m);
				batch.computeBoundingSphere();
				const bounds = batch.boundingSphere;
				if (!bounds || !part.geometry.index)
					throw Error(
						"Expected indexed instanced city geometry with computed bounds",
					);
				out.push({
					bounds,
					triangles: (matrices.length * part.geometry.index.count) / 3,
				});
				batch.dispose();
			}
		});
	}
	return out;
}
const full = batches(Infinity);
const partitions = [
	Infinity,
	96,
	48,
	24,
	1,
	"two opaque clusters" as const,
].map((m) => ({
	mode: m === Infinity ? "current" : m,
	batches:
		m === Infinity
			? full
			: typeof m === "string"
				? batches(48, true)
				: batches(m),
	calls: 0,
	triangles: 0,
}));
const camera = new T.PerspectiveCamera(cameraFov(16 / 9), 16 / 9, 0.1, 260);
const chase = createRaceCamera(place);
const race = startRace();
const view = new T.Frustum();
let samples = 0;
for (let frame = 0; race.distance <= 160 && frame < 3600; frame++) {
	chase(camera, race, 0, undefined, (frame * 1000) / 60);
	camera.updateMatrixWorld();
	if (frame % 6 === 0) {
		view.setFromProjectionMatrix(
			new T.Matrix4().multiplyMatrices(
				camera.projectionMatrix,
				camera.matrixWorldInverse,
			),
		);
		for (const option of partitions)
			for (const b of option.batches) {
				if (!view.intersectsSphere(b.bounds)) continue;
				option.calls++;
				option.triangles += b.triangles;
			}
		samples++;
	}
	tick(race);
}
if (race.distance < 160)
	throw Error("Race integration stopped before the complete hero district.");
console.log(
	JSON.stringify(
		{
			description:
				"Hero-city GLB only; primary camera frustum, not depth/shadow passes or measured FPS",
			samples,
			totalUnculledTriangles: full.reduce((a, b) => a + b.triangles, 0),
			options: partitions.map(({ mode, batches, calls, triangles }) => ({
				mode,
				batches: batches.length,
				meanSubmittedBatches: +(calls / samples).toFixed(2),
				meanSubmittedTriangles: Math.round(triangles / samples),
			})),
		},
		null,
		2,
	),
);

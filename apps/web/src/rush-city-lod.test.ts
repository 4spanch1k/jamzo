import { lapLength } from "../../../games/almaty-rush/src/race";
import * as T from "three";
import { describe, expect, it } from "vitest";
import { cityBatches, prepareWindowLod } from "./rush-city-lod";

const camera = new T.PerspectiveCamera(45, 16 / 9, 0.1, 260);
function testBatch(x: number[]) {
	const geometry = new T.BoxGeometry(2, 2, 2);
	const batch = new T.InstancedMesh(
		geometry,
		new T.MeshBasicMaterial(),
		x.length,
	);
	for (const [i, v] of x.entries())
		batch.setMatrixAt(i, new T.Matrix4().makeTranslation(v, 0, -10));
	batch.computeBoundingSphere();
	return batch;
}
describe("city submission", () => {
	it("culls individual instances, preserving original transforms and their order for shadow recaptures", () => {
		const batch = testBatch([-100, 0, 100]);
		const original = Float32Array.from(batch.instanceMatrix.array);
		const update = cityBatches();
		update.add(batch);
		update.frame(camera, 1080, false);
		expect(batch.count).toBe(1);
		expect(batch.instanceMatrix.array[12]).toBe(0);
		const version = batch.instanceMatrix.version;
		update.frame(camera, 1080, false);
		expect(batch.instanceMatrix.version).toBe(version);
		update.frame(camera, 1080, true);
		expect(batch.count).toBe(3);
		expect(batch.instanceMatrix.array).toEqual(original);
	});
	it("never drops a building whose bounds intersect a frustum edge", () => {
		const batch = testBatch([0, 8, 100]);
		const update = cityBatches();
		update.add(batch);
		update.frame(camera, 1080, false);
		expect(batch.count).toBe(2);
	});
	it("strips only subpixel window returns at far LOD and restores full depth for the shadow camera", () => {
		const geometry = new T.BoxGeometry(2, 1, 0.18);
		geometry.translate(0, 0, 4);
		const lod = prepareWindowLod(geometry);
		expect(lod).toBeDefined();
		if (!lod) throw Error("missing lod");
		const batch = new T.InstancedMesh(geometry, new T.MeshBasicMaterial(), 1);
		batch.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0, -200));
		batch.computeBoundingSphere();
		const update = cityBatches();
		update.add(batch, lod);
		update.frame(camera, 420, false);
		expect(geometry.drawRange.count).toBe(6);
		update.frame(camera, 720, true);
		expect(geometry.drawRange.count).toBe(36);
		update.frame(camera, 2160, false);
		expect(geometry.drawRange.count).toBe(30);
	});
});

it("uses unique window primitives and bounds from every shipped site on the benchmark replay", async () => {
	const { readFile } = await import("node:fs/promises");
	const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
	const { vi } = await import("vitest");
	const { createTape } = await import("../bench/replay");
	const { createRaceCamera } = await import("./rush-camera");
	const { circuit } = await import("./rush-circuit");
	const { addRushHeroCity } = await import("./rush-hero-city");
	const data = await readFile(
		new URL("../public/rush-art/hero-city.glb", import.meta.url),
	);
	const gltf = await new GLTFLoader().parseAsync(
		Uint8Array.from(data).buffer,
		"",
	);
	const geometries: T.BufferGeometry[] = [];
	gltf.scene.traverse((o) => {
		if (o instanceof T.Mesh) geometries.push(o.geometry);
	});
	expect(geometries.length).toBeGreaterThan(0);
	expect(new Set(geometries).size).toBe(geometries.length);
	const place = (o: T.Object3D, metres: number, x: number, y = 0) => {
		const u = T.MathUtils.euclideanModulo(metres, lapLength) / lapLength,
			d = circuit.getTangentAt(u),
			p = circuit.getPointAt(u);
		o.rotation.y = Math.atan2(-d.x, -d.z);
		o.position.set(
			p.x + Math.cos(o.rotation.y) * x,
			p.y + y,
			p.z - Math.sin(o.rotation.y) * x,
		);
	};
	const scene = new T.Scene();
	const meshLoad = vi
		.spyOn(GLTFLoader.prototype, "load")
		.mockImplementation((_url, done) => done(gltf));
	const mapLoad = vi
		.spyOn(T.TextureLoader.prototype, "load")
		.mockImplementation(() => new T.Texture());
	const city = (() => {
		try {
			return addRushHeroCity(scene, place, () => {});
		} finally {
			meshLoad.mockRestore();
			mapLoad.mockRestore();
		}
	})();
	const batches = scene.children.filter(
		(o): o is T.InstancedMesh => o instanceof T.InstancedMesh,
	);
	const full = batches.map((b) => {
		if (!b.geometry.index || !b.boundingSphere)
			throw Error("Expected an indexed city primitive with bounds");
		return {
			count: b.count,
			range: b.geometry.index.count,
			bounds: b.boundingSphere.clone(),
		};
	});
	const replay = createTape(12, 120),
		chase = createRaceCamera(place);
	const raceCamera = new T.PerspectiveCamera(45, 16 / 9, 0.1, 260);
	const view = new T.Frustum();
	let beforeDraws = 0,
		afterDraws = 0,
		beforeTriangles = 0,
		afterTriangles = 0,
		reducedWindowFrames = 0;
	for (let frame = 0; frame < 132; frame++) {
		const { race, now } = replay(frame);
		chase(raceCamera, race, 0, undefined, now, race.turbo > 0);
		city.update(raceCamera, 1080, false);
		view.setFromProjectionMatrix(
			new T.Matrix4().multiplyMatrices(
				raceCamera.projectionMatrix,
				raceCamera.matrixWorldInverse,
			),
		);
		if (frame < 12) continue;
		let reduced = false;
		for (const [i, batch] of batches.entries()) {
			if (!view.intersectsSphere(full[i].bounds)) continue;
			beforeDraws++;
			beforeTriangles += (full[i].count * full[i].range) / 3;
			if (!batch.visible) continue;
			afterDraws++;
			afterTriangles +=
				(batch.count *
					Math.min(full[i].range, batch.geometry.drawRange.count)) /
				3;
			reduced ||= batch.geometry.drawRange.count < full[i].range;
		}
		reducedWindowFrames += Number(reduced);
	}
	expect(afterDraws).toBeLessThan(beforeDraws);
	expect(afterTriangles).toBeLessThan(beforeTriangles * 0.8);
	expect(reducedWindowFrames).toBeGreaterThan(0);
	city.update(raceCamera, 1080, true);
	for (const [i, b] of batches.entries()) {
		expect(b.count).toBe(full[i].count);
		expect(b.visible).toBe(true);
		expect(b.boundingSphere?.equals(full[i].bounds)).toBe(true);
		expect(Math.min(b.geometry.drawRange.count, full[i].range)).toBe(
			full[i].range,
		);
	}
	console.info({
		poses: 120,
		beforeDraws,
		afterDraws,
		beforeTriangles,
		afterTriangles,
		reducedWindowFrames,
	});
	city.dispose();
});
